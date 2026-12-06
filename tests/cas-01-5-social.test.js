import test from 'node:test';
import assert from 'node:assert/strict';
import {SAVE_KEY,newGame} from '../src/simulation.js';
import {visibleEmotions,EMOTION_DURATION,emotionMoodImpact} from '../src/emotion-engine.js';
import {moodActionPolicy} from '../src/mood-action-policy.js';
import {newHousehold,loadHousehold,tickHousehold,getActor,setHouseholdAutonomy} from '../src/household.js';
import {isWalkable,findPath} from '../src/navigation.js';
import {enqueueAction,pendingActions} from '../src/action-queue.js';
import {getPair,applySocialEvent,romanceSafety,relationSummary} from '../src/social-graph.js';
import {ADDRESSED_BRANCHES,addressedSocialPeers,queueAddressedSocial,
  dispatchAddressedSocial,cancelAddressedSocial,restoreAddressedSocial,addressedBranchChoices,queueAddressedShared,
  additionalSocialEngaged} from '../src/resident-social-runtime.js';

const clone=value=>JSON.parse(JSON.stringify(value));
function makeExtra(id,name){
  const actor=newGame();actor.personality.name=name;
  return {id,identity:{firstName:name,lastName:'Тестовый',lifeStage:'adult'},actor};
}
function household({away=false,kinship=[]}={}){
  const root=newHousehold();
  root.population={schema:1,nextResidentSerial:5,
    residentsById:{resident_3:makeExtra('resident_3','Вера'),
      resident_4:makeExtra('resident_4','Игорь')},
    linksByResident:{
      alex:{familyId:'family_1',dwellingId:'dwelling_1'},
      mira:{familyId:'family_1',dwellingId:'dwelling_1'},
      resident_3:{familyId:'family_1',dwellingId:'dwelling_1'},
      resident_4:{familyId:'family_2',dwellingId:away?'dwelling_2':'dwelling_1'}},
    kinship};
  const restored=loadHousehold(clone(root));
  setHouseholdAutonomy(restored,false);
  return restored;
}
/** Find genuine walkable social spacing on the furnished lot, not a teleport. */
function placePair(root,idA,idB){
  const a=getActor(root,idA),b=getActor(root,idB);
  for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
    const p={x,z},q={x:x+1.05,z};
    const other=['alex','mira','resident_3','resident_4'].filter(id=>
      id!==idA&&id!==idB&&getActor(root,id));
    if(!isWalkable(p.x,p.z,root.world)||!isWalkable(q.x,q.z,root.world)||
      !findPath(p,q,root.world)||other.some(id=>
        [p,q].some(point=>Math.hypot(point.x-getActor(root,id).position.x,
          point.z-getActor(root,id).position.z)<1.2)))continue;
    a.position=p;b.position=q;
    return;
  }
  assert.fail('A physical social spot must exist');
}
test('CAS-01.5-social migrates N-person graph without changing legacy root v1 or family inference',()=>{
  const root=household();
  assert.equal(root.version,1);
  assert.equal(SAVE_KEY,'lifesim.room01.v1');
  assert.deepEqual(root.socialGraph.persons,['alex','mira','resident_3','resident_4']);
  assert.equal(root.socialGraph.lifeStages.resident_3,'adult');
  assert.equal(root.socialGraph.lifeStages.resident_4,'adult');
  assert.equal(getPair(root.socialGraph,'resident_3','resident_4'),null);
  assert.deepEqual(addressedSocialPeers(root,'resident_3').map(x=>x.id),
    ['alex','mira','resident_4']);
  assert.equal(addressedSocialPeers(root,'not-real').length,0);
  assert.equal(root.relationship.affinity,50,'legacy affinity remains owned by Alex/Mira');
  const old=loadHousehold(clone(newHousehold()));
  assert.equal(old.population,undefined);
  assert.equal(old.additionalSocial,null);
  assert.deepEqual(old.socialGraph.persons,['alex','mira']);
});
test('CAS-01.5-social chooses only co-resident peers by ID and blocks distant dwellings',()=>{
  const root=household({away:true});
  assert.deepEqual(addressedSocialPeers(root,'resident_3').map(x=>x.id),['alex','mira']);
  assert.equal(queueAddressedSocial(root,'resident_3','resident_4'),null);
  assert.equal(queueAddressedSocial(root,'resident_4','resident_3'),null);
  assert.equal(queueAddressedSocial(root,'resident_3','resident_3'),null);
  assert.equal(queueAddressedSocial(root,'resident_3','does-not-exist'),null);
  assert.equal(root.additionalSocial,null);
  assert.equal(root.socialGraph.nextSeq,1);
});
test('CAS-01.5-social physical rendezvous creates one addressed pair receipt and need gain',()=>{
  const root=household();placePair(root,'resident_3','resident_4');
  const a=getActor(root,'resident_3'),b=getActor(root,'resident_4');
  const startA=a.needs.social=30,startB=b.needs.social=30;
  const queued=queueAddressedSocial(root,'resident_3','resident_4','talk');
  assert.ok(queued);
  assert.equal(getPair(root.socialGraph,'resident_3','resident_4'),null);
  tickHousehold(root,.1);
  assert.equal(root.additionalSocial?.phase,'using');
  assert.equal(additionalSocialEngaged(root,'resident_3'),true);
  assert.equal(pendingActions(root.actionQueues,'resident_3').length,0);
  assert.ok(a.needs.social<=startA);
  assert.ok(b.needs.social<=startB);
  assert.equal(getPair(root.socialGraph,'resident_3','resident_4'),null);
  tickHousehold(root,9);
  assert.equal(getPair(root.socialGraph,'resident_3','resident_4'),null);
  tickHousehold(root,9);
  const pair=getPair(root.socialGraph,'resident_3','resident_4');
  assert.equal(pair.events.length,1);
  assert.equal(pair.events[0].type,'talk');
  assert.equal(pair.events[0].actorId,'resident_3');
  assert.equal(pair.events[0].targetId,'resident_4');
  assert.ok(a.needs.social>startA&&b.needs.social>startB,
    'positive receipt raises each social need once');
  assert.equal(root.additionalSocial,null);
  const after=pair.events.length;
  tickHousehold(root,.1);
  assert.equal(pair.events.length,after,'no replay after completion');
  assert.equal(root.socialGraph.nextSeq,2);
  assert.equal(relationSummary(root.socialGraph,'resident_3','resident_4').met,true);
  assert.equal(root.relationship.affinity,50,'legacy pair is untouched');
  assert.ok(a.mind.memories.some(m=>m.id==='talk'));
  assert.ok(b.mind.memories.some(m=>m.id==='talk'));
});
test('CAS-01.5-social persists in-progress session, never credits paused or cancelled action',()=>{
  const root=household();placePair(root,'resident_3','resident_4');
  queueAddressedSocial(root,'resident_3','resident_4','talk');
  tickHousehold(root,.1);
  tickHousehold(root,4);
  const saved=clone(root);
  const resumed=loadHousehold(saved);
  assert.equal(resumed.additionalSocial?.phase,'using');
  assert.equal(resumed.additionalSocial?.elapsed,4);
  assert.equal(resumed.socialGraph.nextSeq,1);
  resumed.paused=true;
  tickHousehold(resumed,20);
  assert.equal(resumed.additionalSocial?.elapsed,4);
  assert.equal(resumed.socialGraph.nextSeq,1);
  resumed.paused=false;
  assert.equal(cancelAddressedSocial(resumed,'resident_4'),true);
  tickHousehold(resumed,20);
  assert.equal(resumed.additionalSocial,null);
  assert.equal(resumed.socialGraph.nextSeq,1);
  assert.equal(getPair(resumed.socialGraph,'resident_3','resident_4'),null);
  assert.equal(restoreAddressedSocial({...saved.additionalSocial,elapsed:9999},resumed),null);
  assert.equal(restoreAddressedSocial({...saved.additionalSocial,partner:'ghost'},resumed),null);
});
test('CAS-01.5-social keeps blocked FIFO head and does not interrupt manual work',()=>{
  const root=household();placePair(root,'resident_3','resident_4');
  const person=getActor(root,'resident_3');
  const goal={x:person.position.x+.4,z:person.position.z};
  person.action={id:'move',phase:'walking',elapsed:0,automatic:false,goal};
  const task=queueAddressedSocial(root,'resident_3','resident_4','talk');
  assert.ok(task);
  assert.equal(dispatchAddressedSocial(root),false);
  assert.equal(pendingActions(root.actionQueues,'resident_3')[0].seq,task.seq);
  person.action=null;
  assert.equal(dispatchAddressedSocial(root),true);
  assert.equal(root.additionalSocial?.seq,task.seq);
  assert.equal(pendingActions(root.actionQueues,'resident_3').length,0);
  assert.equal(queueAddressedSocial(root,'resident_3','resident_3'),null);
});
test('CAS-01.5-social explicit parent/sibling kinship disallows romance; name/family alone does not',()=>{
  const sibling=household({kinship:[{fromId:'resident_3',toId:'resident_4',type:'sibling'}]});
  const graph=sibling.socialGraph;
  assert.ok(ADDRESSED_BRANCHES.includes('romance.flirt'));
  assert.ok(ADDRESSED_BRANCHES.includes('romance.intimacy'));
  assert.equal(queueAddressedSocial(sibling,'resident_3','resident_4','romance.intimacy'),null,'kinship still blocks physical romance');
  applySocialEvent(graph,{type:'introduced',actorId:'resident_3',
    targetId:'resident_4',at:sibling.minutes});
  assert.equal(romanceSafety(graph,'resident_3','resident_4').allowed,false);
  assert.equal(queueAddressedSocial(sibling,'resident_3','resident_4','romance.flirt'),null);
  const root=household();
  applySocialEvent(root.socialGraph,{type:'introduced',actorId:'resident_3',
    targetId:'resident_4',at:root.minutes});
  assert.equal(romanceSafety(root.socialGraph,'resident_3','resident_4').allowed,true,
    'different family labels, and same family labels, are not kinship proof');
});
test('CAS-01.5-social acquaintance uses graph branch and is not an instant social reward',()=>{
  const root=household();placePair(root,'resident_3','alex');
  const a=getActor(root,'resident_3');a.needs.social=32;
  assert.ok(queueAddressedSocial(root,'resident_3','alex','acquaint.introduce'));
  assert.equal(getPair(root.socialGraph,'resident_3','alex'),null);
  tickHousehold(root,.1);
  assert.equal(root.additionalSocial?.phase,'using');
  assert.equal(getPair(root.socialGraph,'resident_3','alex'),null);
  tickHousehold(root,18);
  const pair=getPair(root.socialGraph,'resident_3','alex');
  assert.equal(pair.events.length,1);
  assert.equal(pair.events[0].type,'introduced');
  assert.equal(pair.metAt,root.minutes);
  assert.ok(a.needs.social<32,'introduction does not grant a positive receipt reward');
});
test('CAS-01.5-social old 1- and 2-person saves remain valid after a normal tick',()=>{
  const root=loadHousehold(clone(newHousehold()));
  tickHousehold(root,1);
  assert.equal(root.population,undefined);
  assert.equal(root.additionalSocial,null);
  assert.deepEqual(Object.keys(root.actionQueues.byResident),['alex','mira']);
  assert.equal(root.version,1);
});

test('CAS-01.5-social a new manual plan for either peer cancels session without reward',()=>{
  const root=household();placePair(root,'resident_3','resident_4');
  assert.ok(queueAddressedSocial(root,'resident_3','resident_4','talk'));
  tickHousehold(root,.1);
  assert.equal(root.additionalSocial?.phase,'using');
  const command=enqueueAction(root.actionQueues,'resident_4',
    {type:'object',actionId:'sofa'});
  assert.ok(command,'a manual peer request remains a queue head');
  tickHousehold(root,.1);
  assert.equal(root.additionalSocial,null);
  assert.equal(root.socialGraph.nextSeq,1);
  assert.equal(getPair(root.socialGraph,'resident_3','resident_4'),null);
});
test('CAS-01.5-social forged save session age, seq and physical presence are rejected',()=>{
  const root=household();placePair(root,'resident_3','resident_4');
  queueAddressedSocial(root,'resident_3','resident_4','talk');
  tickHousehold(root,.1);
  tickHousehold(root,3);
  const session=clone(root.additionalSocial);
  assert.equal(session.phase,'using');
  assert.equal(restoreAddressedSocial({...session,seq:root.actionQueues.nextSeq},root),null);
  assert.equal(restoreAddressedSocial({...session,createdAt:root.minutes+1},root),null);
  const original={...getActor(root,'resident_4').position};
  getActor(root,'resident_4').position={x:-4,z:-3};
  assert.equal(restoreAddressedSocial(session,root),null,'no remote conversation restore');
  getActor(root,'resident_4').position=original;
  assert.equal(restoreAddressedSocial(session,root)?.seq,session.seq);
});
test('CAS-01.5-social a queued invitation preempts only involved automatic tasks',()=>{
  const root=household();placePair(root,'resident_3','resident_4');
  const a=getActor(root,'resident_3'),b=getActor(root,'resident_4');
  a.action={id:'bed',phase:'walking',elapsed:0,automatic:true};
  b.action={id:'sofa',phase:'walking',elapsed:0,automatic:true};
  assert.ok(queueAddressedSocial(root,'resident_3','resident_4','talk'));
  assert.equal(a.action,null);
  assert.equal(b.action,null);
  assert.ok(pendingActions(root.actionQueues,'resident_3').length);
  assert.equal(root.relationship.affinity,50);
});

test('LP07: real addressed completion creates one actor-owned appraisal; cancellation and reload do not replay',()=>{
  const root=household();placePair(root,'resident_3','resident_4');
  const ids=['resident_3','resident_4'];
  const actors=ids.map(id=>getActor(root,id));
  const others=[root,root.otherSim].map(a=>JSON.stringify(a.mind.memories));
  assert.ok(queueAddressedSocial(root,...ids,'talk'));
  tickHousehold(root,.1);tickHousehold(root,4);
  for(const actor of actors){
    assert.equal(actor.mind.memories.length,0);
    assert.equal(actor.mind.emotions.length,0);
  }
  const canceled=loadHousehold(clone(root));
  assert.equal(cancelAddressedSocial(canceled,ids[0]),true);
  tickHousehold(canceled,20);
  assert.equal(canceled.socialGraph.nextSeq,1);
  for(const id of ids){
    assert.equal(getActor(canceled,id).mind.memories.length,0);
    assert.equal(getActor(canceled,id).mind.emotions.length,0);
  }
  tickHousehold(root,15);
  const event=getPair(root.socialGraph,...ids).events.at(-1);
  assert.equal(event.type,'talk');
  assert.equal(root.socialGraph.nextSeq,2);
  assert.deepEqual([root,root.otherSim].map(a=>JSON.stringify(a.mind.memories)),others);
  for(const actor of actors){
    assert.equal(actor.mind.memories.length,1);
    assert.equal(actor.mind.emotions.length,1);
    assert.equal(actor.mind.emotions[0].at,event.at);
    assert.equal(actor.mind.emotions[0].source,'talk');
    assert.equal(visibleEmotions(actor.mind,root.minutes,actor.personality).length,1);
    assert.ok(emotionMoodImpact(actor.mind,root.minutes).delta>0);
    const full=clone(actor),noEvent=clone(actor),legacy=clone(actor);
    for(const arm of [full,noEvent,legacy]){
      for(const key of Object.keys(arm.needs))arm.needs[key]=55;
    }
    noEvent.mind.memories=[];noEvent.mind.emotions=[];
    legacy.mind.emotions=[];
    const cmd={type:'object',actionId:'sofa'};
    assert.ok(moodActionPolicy(full,cmd).mood>moodActionPolicy(noEvent,cmd).mood);
    assert.ok(moodActionPolicy(legacy,cmd).mood>moodActionPolicy(noEvent,cmd).mood);
    assert.equal(emotionMoodImpact(full.mind,event.at+EMOTION_DURATION).delta,0);
  }
  const restored=loadHousehold(clone(root));
  for(const id of ids)assert.deepEqual(getActor(restored,id).mind.emotions,getActor(root,id).mind.emotions);
  tickHousehold(restored,.1);
  assert.equal(restored.socialGraph.nextSeq,2);
  for(const id of ids)assert.equal(getActor(restored,id).mind.emotions.length,1);
});

// A5F3E: real addressed verbal commitments, independent of the legacy pair.
import {observePairViews,availableSocialActions} from '../src/social-graph.js';
import {currentDatingPartner,setRomancePreference} from '../src/romance.js';
import {readFileSync} from 'node:fs';
function courtship(){
 const root=household(),a='resident_3',b='resident_4';
 placePair(root,a,b);root.minutes=4500;
 assert.ok(applySocialEvent(root.socialGraph,{type:'introduced',actorId:a,targetId:b,at:480}));
 assert.ok(observePairViews(root.socialGraph,a,b,{[a]:{friendship:85,trust:86,tension:0},[b]:{friendship:86,trust:87,tension:0}}));
 for(const [actor,target,type,at] of [[a,b,'romance.flirt',900],[b,a,'romance.flirt',2400],[a,b,'romance.flirt',3900],[a,b,'romance.confess',4200]])
   assert.ok(applySocialEvent(root.socialGraph,{actorId:actor,targetId:target,type,at}));
 for(const id of [a,b]){const person=getActor(root,id);person.minutes=root.minutes;
   Object.assign(person.needs,{energy:95,hunger:95,hygiene:95,fun:95,social:95,bladder:95});person.mind.mood.value=90;}
 return {root,a,b};
}
test('A5F3E real addressed date and unilateral separation after reload; no physical branch shortcuts',()=>{
 let {root,a,b}=courtship();
 assert.ok(addressedBranchChoices(root,a,b).find(x=>x.id==='romance.date')?.enabled);
 assert.equal(addressedBranchChoices(root,a,b).find(x=>x.id==='romance.kiss')?.enabled,false,'a verbal confession does not yet permit a kiss');
 assert.equal(queueAddressedSocial(root,a,b,'romance.kiss'),null);
 assert.ok(queueAddressedSocial(root,a,b,'romance.date'));
 tickHousehold(root,.1);assert.equal(root.additionalSocial?.phase,'using');
 assert.equal(currentDatingPartner(root.socialGraph,a),null);
 tickHousehold(root,5);root=loadHousehold(clone(root));
 assert.equal(root.additionalSocial?.elapsed,5);
 tickHousehold(root,13);assert.equal(currentDatingPartner(root.socialGraph,a),b);
 assert.equal(root.relationship.affinity,50);
 assert.ok(setRomancePreference(root.socialGraph,b,a,'boundary','closed'));
 assert.ok(queueAddressedSocial(root,a,b,'romance.breakup'));
 tickHousehold(root,.1);tickHousehold(root,18);
 assert.equal(currentDatingPartner(root.socialGraph,a),null);
 const pair=getPair(root.socialGraph,a,b);assert.equal(pair.events.filter(e=>e.type==='romance.breakup').length,1);
 assert.equal(currentDatingPartner(loadHousehold(clone(root)).socialGraph,b),null);
});
test('A5F3E canonical picker blocks closed boundaries and invalid targets; both interfaces use it',()=>{
 const {root,a,b}=courtship();
 assert.ok(setRomancePreference(root.socialGraph,b,a,'boundary','closed'));
 assert.equal(addressedBranchChoices(root,a,b).find(x=>x.id==='romance.date').enabled,false);
 assert.equal(queueAddressedSocial(root,a,b,'romance.date'),null);
 assert.deepEqual(addressedBranchChoices(root,a,'ghost'),[]);
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 // CAS no longer owns a duplicate always-open action picker. The common
 // relationship card rechecks the exact selected target before dispatch.
 const card=source.slice(source.indexOf('function renderRelationshipCard('),source.indexOf('function showSocialCategory('));
 assert.match(card,/const target=relationshipPeer,legacy=!independentRuntime\(\)&&HOUSEHOLD_IDS.includes\(id\)&&HOUSEHOLD_IDS.includes\(target\)/);
 assert.ok(card.includes('addressedBranchChoices(game,id,target)'));
 assert.ok(card.includes('if(!live.some(x=>x.id===request.actionId&&x.enabled))return false;'));
 assert.ok(card.includes('queueLocalSocial(id,target,request.actionId)'));
 const gate=source.slice(source.indexOf('function queueLocalSocial('),source.indexOf('function queueLocalConversation('));
 assert.ok(gate.includes("const request={type:['talk','argue'].includes(actionId)?'social':'branch',targetId:target,actionId}"));
 assert.ok(gate.includes('qualifiedLocalCommand(id,request).ok?queueAddressedSocial(game,id,target,actionId):null'));
 assert.ok(source.includes('return qualifyLocalInteraction(localCommandOwner(id),game,legacyOwnerTopology.mapping,command)'));
 assert.ok(source.includes('appendAddressedBranchPicker(options,game.selectedSim,addressedSocialPeers'));
});

import {inventoryFor,restoreInventory} from '../src/gifts-leisure.js';
test('A5F3E gift keeps exact identity across extra-resident transfer, save and second transfer',()=>{
 let root=household();const a='alex',b='resident_3';placePair(root,a,b);
 const gift=inventoryFor(root,a)[0];assert.ok(gift);
 for(const id of [a,b]){const p=getActor(root,id);Object.assign(p.needs,{energy:95,hunger:95,hygiene:95,fun:95,social:95,bladder:95});p.mind.mood.value=90;}
 assert.ok(queueAddressedShared(root,a,b,'gift',gift.id));
 assert.equal(queueAddressedShared(root,a,b,'gift',gift.id),null);
 tickHousehold(root,.1);assert.equal(root.additionalSocial?.phase,'using');
 tickHousehold(root,4);root=loadHousehold(clone(root));assert.equal(root.additionalSocial?.elapsed,4);
 assert.ok(inventoryFor(root,a).some(x=>x.id===gift.id));assert.equal(inventoryFor(root,b).length,0);
 tickHousehold(root,8);assert.ok(inventoryFor(root,b).some(x=>x.id===gift.id));
 assert.ok(!inventoryFor(root,a).some(x=>x.id===gift.id));
 assert.equal(getPair(root.socialGraph,a,b).events.at(-1).type,'gift.accepted');
 assert.equal(root.relationship.affinity,50);
 root=loadHousehold(clone(root));assert.deepEqual(inventoryFor(root,b),[gift]);
 assert.equal(queueAddressedShared(root,a,b,'gift',gift.id),null);
 assert.ok(queueAddressedShared(root,b,a,'gift',gift.id));
 tickHousehold(root,.1);tickHousehold(root,12);
 assert.ok(inventoryFor(root,a).some(x=>x.id===gift.id));assert.equal(inventoryFor(root,b).length,0);
 assert.equal(getPair(root.socialGraph,a,b).events.filter(x=>x.type==='gift.accepted').length,2);
});
test('A5F3E gift cancellation cannot transfer; duplicate saved item is never cloned',()=>{
 const root=household();placePair(root,'mira','resident_3');const gift=inventoryFor(root,'mira')[0];
 assert.ok(queueAddressedShared(root,'mira','resident_3','gift',gift.id));tickHousehold(root,.1);
 assert.ok(cancelAddressedSocial(root,'resident_3'));tickHousehold(root,20);
 assert.ok(inventoryFor(root,'mira').some(x=>x.id===gift.id));assert.equal(inventoryFor(root,'resident_3').length,0);
 const restored=restoreInventory({...root.inventory,resident_3:[gift]},['resident_3']);
 assert.deepEqual(restored.resident_3,[]);
});
test('A5F3E shared games run full native leisure duration and one receipt',()=>{
 let root=household();const a='resident_3',b='resident_4';placePair(root,a,b);
 for(const id of [a,b]){const p=getActor(root,id);Object.assign(p.needs,{energy:95,hunger:95,hygiene:95,fun:50,social:30,bladder:95});p.mind.mood.value=90;}
 assert.ok(queueAddressedShared(root,a,b,'leisure','games'));tickHousehold(root,.1);
 tickHousehold(root,20);root=loadHousehold(clone(root));assert.equal(root.additionalSocial?.elapsed,20);
 assert.equal(getPair(root.socialGraph,a,b),null);
 tickHousehold(root,16);assert.equal(getPair(root.socialGraph,a,b).events.at(-1).type,'leisure.accepted');
 assert.ok(getActor(root,a).needs.fun>50);assert.equal(root.additionalSocial,null);
 tickHousehold(root,.1);assert.equal(getPair(root.socialGraph,a,b).events.length,1);
});
test('A5F3E legacy and CAS shared UI use actual addressed recipient',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const card=source.slice(source.indexOf('function renderRelationshipCard('),source.indexOf('function showSocialCategory('));
 assert.ok(card.includes('relationshipPeer!==target'));
 assert.ok(card.includes('queueLocalShared(id,target,request.mode,request.choiceId,request.targetInstanceId)'));
 const gate=source.slice(source.indexOf('function queueLocalShared('),source.indexOf('function scheduleCommand('));
 assert.ok(gate.includes("const request={type:'shared',targetId:target,mode,choiceId,...(targetInstanceId?{targetInstanceId}:{})}"));
 assert.ok(gate.includes('qualifiedLocalCommand(id,request).ok?queueAddressedShared(game,id,target,mode,choiceId,targetInstanceId):null'));
 assert.ok(source.includes('return qualifyLocalInteraction(localCommandOwner(id),game,legacyOwnerTopology.mapping,command)'));
 assert.ok(card.includes('if(legacy)return scheduleCommand({targetId:target,...request},id)'));
 assert.ok(card.includes('for(const item of gifts)add('));
 assert.ok(card.includes('for(const targetInstanceId of stations[choiceId])add('));
 assert.ok(source.includes('appendAddressedSharedPicker(options,game.selectedSim,addressedSocialPeers'));
});

import {d2Seed} from './lp-03-d2-fixture.mjs';
import {resolveActionFurniture} from '../src/furniture-catalog.js';
import {liveAddressedPairedHobby} from '../src/paired-hobby.js';
import {READING_SKILL_ID} from '../src/hobby-reading.js';
import {extraReservesFurniture} from '../src/resident-activity-runtime.js';
for(const choice of ['books','music'])test('CAS addressed '+choice+' uses actual two-person station and timed credit',()=>{
 let root=loadHousehold(d2Seed(4)),a='resident_3',b='resident_4';
 setHouseholdAutonomy(root,false);
 const action=choice==='books'?'hobby':'music',target=resolveActionFurniture(root.world,action).instanceId;
 for(const id of [a,b]){
  const p=getActor(root,id);Object.assign(p.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:50,social:95});
  p.mind.mood.value=90;
 }
 assert.ok(queueAddressedShared(root,a,b,'leisure',choice,target));
 assert.ok(dispatchAddressedSocial(root));
 const plan=root.additionalSocial.pairPlan;
 assert.equal(plan.instanceId,target);assert.deepEqual(Object.keys(plan.places),[a,b]);
 assert.ok(extraReservesFurniture(root,action,target));
 // Isolate actual arrival phase; no claim of continuous routing.
 for(const id of [a,b])getActor(root,id).position={...plan.places[id]};
 tickHousehold(root,.1);assert.equal(root.additionalSocial?.phase,'using');
 assert.equal(liveAddressedPairedHobby(root)?.instanceId,target);
 tickHousehold(root,5);
 const before=getActor(root,a).skills?.xpById?.[READING_SKILL_ID]||0;
 if(choice==='books')assert.ok(before>0);else assert.equal(before,0);
 root=loadHousehold(clone(root));assert.equal(root.additionalSocial?.elapsed,5);
 assert.equal(getActor(root,a).skills?.xpById?.[READING_SKILL_ID]||0,before);
 assert.equal(getPair(root.socialGraph,a,b),null);
 tickHousehold(root,choice==='books'?25:23);
 assert.equal(root.additionalSocial,null);assert.equal(getPair(root.socialGraph,a,b).events.at(-1).type,'leisure.accepted');
 assert.equal(extraReservesFurniture(root,action,target),false);
 const after=getActor(root,a).skills?.xpById?.[READING_SKILL_ID]||0;
 if(choice==='books')assert.ok(after>before);
 tickHousehold(root,1);assert.equal(getPair(root.socialGraph,a,b).events.length,1);
 assert.equal(getActor(root,a).skills?.xpById?.[READING_SKILL_ID]||0,after);
});

import {liveAddressedTv} from '../src/tv-together.js';
import {tvScreenFrame} from '../src/tv-interaction.js';
test('CAS shared TV reserves actual screen and unique seats, resumes and grants one receipt',()=>{
 let root=household(),a='resident_3',b='resident_4';
 const tv=resolveActionFurniture(root.world,'tv').instanceId;
 for(const id of [a,b]){
   const p=getActor(root,id);Object.assign(p.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:50,social:95});
   p.mind.mood.value=90;
 }
 assert.ok(queueAddressedShared(root,a,b,'leisure','tv',tv));
 assert.ok(dispatchAddressedSocial(root));
 const plan=root.additionalSocial.pairPlan;
 assert.equal(plan.instanceId,tv);
 assert.equal(liveAddressedTv(root),null);
 assert.ok(extraReservesFurniture(root,'tv',tv));
 const seats=Object.values(plan.places).map(p=>p.seatId).filter(Boolean);
 assert.equal(new Set(seats).size,seats.length);
 for(const seat of seats)assert.ok(extraReservesFurniture(root,'sofa',seat));
 // Isolate actual arrival/settlement at verified geometry, not a continuous route witness.
 for(const id of [a,b])getActor(root,id).position={x:plan.places[id].x,z:plan.places[id].z};
 tickHousehold(root,.1);assert.equal(root.additionalSocial?.phase,'using');
 const live=liveAddressedTv(root);assert.equal(live?.tvId,tv);
 assert.equal(tvScreenFrame([],tv,0,{phase:'using',shared:{mode:'leisure',choiceId:'tv',tvConsent:true,tvPlan:live}}).on,true);
 tickHousehold(root,5);root=loadHousehold(clone(root));assert.equal(root.additionalSocial?.elapsed,5);
 assert.equal(getPair(root.socialGraph,a,b),null);
 tickHousehold(root,27);
 assert.equal(root.additionalSocial,null);assert.equal(liveAddressedTv(root),null);
 assert.equal(extraReservesFurniture(root,'tv',tv),false);
 for(const seat of seats)assert.equal(extraReservesFurniture(root,'sofa',seat),false);
 assert.equal(getPair(root.socialGraph,a,b).events.at(-1).type,'leisure.accepted');
 tickHousehold(root,1);assert.equal(getPair(root.socialGraph,a,b).events.length,1);
});

import {sportsFixtures} from '../src/sports-league.js';
import {sharedSportsMemoriesFor} from '../src/sports-shared-watch.js';
import {sportsPhoneView} from '../src/sports-phone-model.js';
test('CAS shared live match: native consent, partial v1 restore, distinct pair receipt and no leakage',()=>{
 let root=household(),a='resident_3',b='resident_4',m=sportsFixtures(root.sportsWorld)[0];
 const tv=resolveActionFurniture(root.world,'tv').instanceId;
 root.minutes=m.kickoff+25;
 // A historical legacy pair watched this same match; it must not suppress a different pair.
 root.sportsSharedWatch.memories=[{matchId:m.id,seasonId:root.sportsWorld.seasonId,tvId:tv,at:m.kickoff+20,watchedMinutes:20}];
 for(const id of [a,b]){
   const p=getActor(root,id);Object.assign(p.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:50,social:95});
   p.mind.mood.value=90;
 }
 assert.ok(enqueueAction(root.actionQueues,a,{type:'shared',targetId:b,mode:'leisure',choiceId:'tv',targetInstanceId:tv,sportsMatchId:m.id}));
 assert.ok(dispatchAddressedSocial(root));const plan=root.additionalSocial.pairPlan;
 assert.equal(sharedSportsMemoriesFor(root,a).length,0);
 for(const id of [a,b])getActor(root,id).position={x:plan.places[id].x,z:plan.places[id].z};
 tickHousehold(root,.1);assert.equal(root.additionalSocial?.phase,'using');
 tickHousehold(root,8);assert.equal(root.sportsSharedWatch.active?.watchedMinutes,8);
 root=loadHousehold(clone(root));assert.equal(root.sportsSharedWatch.active?.watchedMinutes,8);
 tickHousehold(root,8);
 assert.equal(root.sportsSharedWatch.memories.length,2);
 const record=sharedSportsMemoriesFor(root,a)[0];
 assert.deepEqual(record.pairIds,[a,b]);assert.equal(record.matchId,m.id);
 assert.deepEqual(sharedSportsMemoriesFor(root,b),[record]);
 assert.equal(sharedSportsMemoriesFor(root,'alex').length,1);assert.equal(sharedSportsMemoriesFor(root,'alex')[0].pairIds,undefined);
 assert.equal(sportsPhoneView(root,a).sharedMemories[0].partnerName,'Игорь');
 tickHousehold(root,16);assert.equal(root.additionalSocial,null);assert.equal(getPair(root.socialGraph,a,b).events.length,1);
 root=loadHousehold(clone(root));assert.equal(root.sportsSharedWatch.memories.length,2);
});
test('CAS shared match expired before dispatch or cancelled short viewing never creates a receipt',()=>{
 let root=household(),a='resident_3',b='resident_4',m=sportsFixtures(root.sportsWorld)[0],tv=resolveActionFurniture(root.world,'tv').instanceId;
 root.minutes=m.end+1;
 assert.ok(enqueueAction(root.actionQueues,a,{type:'shared',targetId:b,mode:'leisure',choiceId:'tv',targetInstanceId:tv,sportsMatchId:m.id}));
 assert.equal(dispatchAddressedSocial(root),false);assert.equal(root.additionalSocial,null);
 root=household();root.minutes=m.kickoff+7;
 for(const id of [a,b]){let p=getActor(root,id);Object.assign(p.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:50,social:95});p.mind.mood.value=90;}
 assert.ok(queueAddressedShared(root,a,b,'leisure','tv',tv));assert.ok(dispatchAddressedSocial(root));
 for(const id of [a,b])getActor(root,id).position={x:root.additionalSocial.pairPlan.places[id].x,z:root.additionalSocial.pairPlan.places[id].z};
 tickHousehold(root,.1);assert.equal(root.additionalSocial?.phase,'using');
 tickHousehold(root,8);assert.equal(root.sportsSharedWatch.active?.watchedMinutes,8);
 assert.ok(cancelAddressedSocial(root,a));tickHousehold(root,20);
 root=loadHousehold(clone(root));assert.equal(root.sportsSharedWatch.active,null);assert.deepEqual(root.sportsSharedWatch.memories,[]);
});
