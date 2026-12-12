/** QSK-01: lock the production social/FIFO/save/cache contracts without changing gameplay. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold} from '../src/household.js';
import {newGame,SAVE_KEY} from '../src/simulation.js';
import {enqueueAction,pendingActions,queueHeads,dispatchActionQueues} from '../src/action-queue.js';

const snapshot=x=>JSON.parse(JSON.stringify(x));
function household(residents){
  const root=newHousehold('2026-11-23');
  root.autonomy.enabled=false;
  if(residents===4){
    const extra=(id,name,x)=>{
      const actor=newGame();
      actor.position={x,z:1.2};
      return {id,identity:{firstName:name,lastName:'Тест',lifeStage:'adult'},actor};
    };
    root.population={schema:1,nextResidentSerial:5,
      residentsById:{resident_3:extra('resident_3','Вера',1.2),
        resident_4:extra('resident_4','Игорь',2.1)},
      linksByResident:{
        alex:{familyId:'family_1',dwellingId:'dwelling_1'},
        mira:{familyId:'family_1',dwellingId:'dwelling_1'},
        resident_3:{familyId:'family_2',dwellingId:'dwelling_1'},
        resident_4:{familyId:'family_3',dwellingId:'dwelling_1'}},kinship:[]};
  }
  return loadHousehold(snapshot(root));
}
for(const people of [2,4])test('QSK-01 '+people+' residents: directional social confirmations stay in independent FIFO after v1 restore',()=>{
  const root=household(people);
  const q=root.actionQueues;
  const alex=enqueueAction(q,'alex',{type:'social',targetId:'mira',actionId:'talk'});
  const alexTail=enqueueAction(q,'alex',{type:'object',actionId:'bed'});
  const mira=enqueueAction(q,'mira',{type:'social',targetId:'alex',actionId:'talk'});
  const miraTail=enqueueAction(q,'mira',{type:'object',actionId:'fridge'});
  assert.ok(alex&&alexTail&&mira&&miraTail);
  assert.ok(alex.seq<alexTail.seq&&alexTail.seq<mira.seq&&mira.seq<miraTail.seq);
  if(people===4){
    assert.ok(enqueueAction(q,'resident_3',{type:'object',actionId:'bed'}));
    assert.ok(enqueueAction(q,'resident_4',{type:'object',actionId:'fridge'}));
  }
  assert.equal(SAVE_KEY,'lifesim.room01.v1');
  const saved=snapshot(root);
  assert.equal(saved.version,1);
  const restored=loadHousehold(saved);
  const expected=['alex','mira',...(people===4?['resident_3','resident_4']:[])];
  assert.deepEqual(Object.keys(restored.actionQueues.byResident).sort(),expected.sort());
  for(const id of expected){
    // Restore may resolve a generic bed/fridge request to its canonical
    // instance ID. Intent, personal ordering, identity and seq must survive.
    const intent=task=>({seq:task.seq,type:task.type,
      actionId:task.actionId,targetId:task.targetId});
    assert.deepEqual(pendingActions(restored.actionQueues,id).map(intent),
      pendingActions(q,id).map(intent),
      'personal order, seq and social target survive save-v1 for '+id);
  }
  assert.deepEqual(queueHeads(restored.actionQueues).map(x=>x.residentId),
    expected,'only the head of each personal FIFO may dispatch');
  assert.equal(pendingActions(restored.actionQueues,'alex')[0].targetId,'mira');
  assert.equal(pendingActions(restored.actionQueues,'mira')[0].targetId,'alex');
  assert.equal(pendingActions(restored.actionQueues,'mira').length,2,
    'one Alex invitation does not append to Mira\'s personal queue');
  const first=dispatchActionQueues(restored.actionQueues,{
    canStart:id=>id==='alex',
    start:()=>false
  });
  assert.deepEqual(first,[],'declined dispatch must not consume an action');
  assert.equal(pendingActions(restored.actionQueues,'alex')[0].seq,alex.seq);
  const started=dispatchActionQueues(restored.actionQueues,{
    canStart:id=>id==='alex',
    start:()=>true
  });
  assert.deepEqual(started.map(x=>x.command.seq),[alex.seq]);
  assert.equal(pendingActions(restored.actionQueues,'alex')[0].seq,alexTail.seq);
  assert.equal(pendingActions(restored.actionQueues,'mira')[0].seq,mira.seq);
  assert.deepEqual(dispatchActionQueues(restored.actionQueues,{
    canStart:()=>false,start:()=>true
  }),[],'busy participants cannot have FIFO entries silently dropped');
});

test('QSK-01 Safari stale-import guard keeps both social and queue modules versioned',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const match=html.match(/<script\s+type="importmap">([\s\S]*?)<\/script>/);
  assert.ok(match,'explicit import map must exist');
  const imports=JSON.parse(match[1]).imports;
  for(const name of ['household','action-queue','resident-social-runtime','resident-hud']){
    const key='./src/'+name+'.js';
    assert.ok(imports[key]?.startsWith(key+'?v='),name+' must have a Safari-busting import URL');
  }
  const entry=html.match(/<script\s+type="module"\s+src="([^"]*game\.js\?[^"]+)"/);
  assert.ok(entry,'main game module needs a versioned URL');
  assert.match(entry[1],/social-queue-r1/,
    'cannot restore pre-social hotfix Safari cached game module');
});

import {tickHousehold,setHouseholdAutonomy,chooseResidentAction} from '../src/household.js';
import {stepPartnerWaits,partnerWaitReason,dispatchAddressedSocial,queueAddressedSocial} from '../src/resident-social-runtime.js';
import {PARTNER_WAIT_MINUTES,queueMutationRevision,removeQueuedAction,parkQueuedHead,retryBlockedAction,
  restoreActionQueues,upgradeActionQueuesForTravel,restoreTravelActionQueues} from '../src/action-queue.js';

function waitingPair(size=2){
 const r=household(size);setHouseholdAutonomy(r,false);r.paused=r.otherSim.paused=false;
 r.otherSim.needs.energy=12;
 const from=size===2?'alex':'resident_3';
 assert.ok(chooseResidentAction(r,'bed',false,'mira'));
 const head=size===2?enqueueAction(r.actionQueues,from,{type:'social',actionId:'talk',targetId:'mira'}):
  queueAddressedSocial(r,from,'mira');
 assert.ok(head);
 return {r,from,head};
}
for(const size of [2,4])test('busy invitation expires at its own deadline without touching partner, rewards or next command '+size,()=>{
 const {r,from,head}=waitingPair(size),q=r.actionQueues;
 const next=enqueueAction(q,from,{type:'object',actionId:'fridge'}),before=snapshot(r);
 const start=r.minutes;
 assert.equal(PARTNER_WAIT_MINUTES,10);
 stepPartnerWaits(r);
 assert.equal(head.partnerWait.since,start);
 const rev=queueMutationRevision(q,from);
 r.minutes=start+9.999;stepPartnerWaits(r);
 assert.equal(queueMutationRevision(q,from),rev);
 assert.equal(pendingActions(q,from)[0].seq,head.seq);
 r.minutes=start+10;stepPartnerWaits(r);
 assert.deepEqual(pendingActions(q,from),[next]);
 assert.deepEqual(q.blockedByResident[from],[]);
 assert.deepEqual(snapshot(r.otherSim),before.otherSim);
 assert.deepEqual(snapshot(r.socialGraph),before.socialGraph);
 assert.deepEqual(snapshot(r.actionQueues.byResident.mira),before.actionQueues.byResident.mira);
 assert.equal(queueMutationRevision(q,from),rev+1);
});
for(const size of [2,4])test('actual clock and cold pause preserve elapsed wait without resetting on load '+size,()=>{
 const {r,from}=waitingPair(size);
 tickHousehold(r,4);
 const timer=pendingActions(r.actionQueues,from)[0].partnerWait;
 assert.ok(timer);r.paused=true;
 const restored=loadHousehold(snapshot(r)),frozen=JSON.stringify(restored.actionQueues);
 assert.deepEqual(pendingActions(restored.actionQueues,from)[0].partnerWait,timer);
 restored.paused=true;tickHousehold(restored,20);assert.equal(JSON.stringify(restored.actionQueues),frozen);
 restored.paused=false;tickHousehold(restored,5.9);assert.equal(pendingActions(restored.actionQueues,from).length,1);
 tickHousehold(restored,.1);assert.equal(pendingActions(restored.actionQueues,from).length,0);
 assert.equal(restored.otherSim.action.id,'bed');assert.equal(restored.otherSim.action.automatic,false);
});
test('sender activity suspends only remaining budget, while a change of busy partner state does not reset it',()=>{
 const {r,from,head}=waitingPair();
 const host={transition:id=>id==='alex',expire:()=>assert.fail()};
 stepPartnerWaits(r,host);assert.equal(head.partnerWait,undefined);
 stepPartnerWaits(r);r.minutes+=6;stepPartnerWaits(r,host);
 assert.equal(head.partnerWait.since,null);assert.equal(head.partnerWait.left,4);
 r.minutes+=40;stepPartnerWaits(r,host);stepPartnerWaits(r);
 r.otherSim.action=null;r.phoneCalls.active={from:'mira',to:'resident_3'};
 r.minutes+=3.9;stepPartnerWaits(r);assert.equal(head.partnerWait.left,4);
 r.minutes+=.1;stepPartnerWaits(r);assert.equal(pendingActions(r.actionQueues,from).length,0);
});
test('available at deadline wins, newer opposing invitation yields to older and stays queued',()=>{
 const {r,from,head}=waitingPair(4);
 r.population.residentsById.resident_3.actor.position={x:7,z:1};r.otherSim.position={x:8,z:1};
 stepPartnerWaits(r);r.minutes+=10;r.otherSim.action=null;
 const later=enqueueAction(r.actionQueues,'mira',{type:'social',actionId:'talk',targetId:from});
 stepPartnerWaits(r);assert.equal(head.partnerWait,undefined);
 assert.ok(dispatchAddressedSocial(r));assert.equal(r.additionalSocial.seq,head.seq);
 assert.equal(pendingActions(r.actionQueues,'mira')[0].seq,later.seq);
 assert.equal(dispatchAddressedSocial(r),false);
});
test('only eligible pair heads wait and refused persistence never consumes or parks them',()=>{
 const {r,from,head}=waitingPair();
 const later=enqueueAction(r.actionQueues,from,{type:'conversation',topicId:'daily',targetId:'mira'});assert.ok(later);
 assert.equal(partnerWaitReason(r,from,later),null);
 stepPartnerWaits(r);r.minutes+=10;
 const saved=JSON.stringify(r.actionQueues);
 let writes=0;
 const host={expire(id,task){writes++;assert.equal(id,from);assert.equal(task,head);return false;}};
 assert.equal(stepPartnerWaits(r,host),false);assert.equal(writes,1);
 assert.equal(JSON.stringify(r.actionQueues),saved);
 assert.ok(parkQueuedHead(r.actionQueues,from,head.seq,'unreachable-route',r.minutes));
 assert.ok(!r.actionQueues.blockedByResident[from][0].partnerWait);
 const retry=retryBlockedAction(r.actionQueues,from,head.seq,r.minutes);
 assert.ok(retry.seq>head.seq);assert.equal(retry.partnerWait,undefined);
});
test('wait metadata is bounded, bound to owner and sequence, accepted only on an actual head in both schemas',()=>{
 const {r,from,head}=waitingPair(),q=r.actionQueues,ids=Object.keys(q.byResident);
 const copy=snapshot(q);stepPartnerWaits(r);const timer=snapshot(head.partnerWait);
 assert.deepEqual(restoreActionQueues(snapshot(q),ids),q);
 assert.deepEqual(restoreActionQueues(copy,ids),copy);
 const travel=upgradeActionQueuesForTravel(q,ids,'home');
 assert.deepEqual(restoreTravelActionQueues(snapshot(travel),ids,'home'),travel);
 for(const invalid of [{owner:'mira'},{seq:head.seq+1},{since:-1},{since:1e8},{left:-1},{left:11},{left:null},{extra:true}]){
  const bad=snapshot(travel);Object.assign(bad.byResident[from][0].partnerWait,invalid);
  assert.equal(restoreTravelActionQueues(bad,ids,'home'),null);
 }
 const second=enqueueAction(q,from,{...head,partnerWait:timer});
 assert.equal(second.partnerWait,undefined);
 second.partnerWait={...timer,seq:second.seq};
 assert.equal(restoreActionQueues(q,ids).byResident[from][1].partnerWait,undefined);
 delete second.partnerWait;removeQueuedAction(q,from,head.seq);
 assert.equal(second.partnerWait,undefined);
});
test('a later reciprocal request survives the admitted invitation, while a new manual task still interrupts it',()=>{
 const {r,from,head}=waitingPair(4);
 r.population.residentsById.resident_3.actor.position={x:7,z:1};r.otherSim.position={x:8,z:1};
 r.otherSim.action=null;
 const later=enqueueAction(r.actionQueues,'mira',{type:'social',actionId:'talk',targetId:from});
 tickHousehold(r,.1);
 assert.equal(r.additionalSocial?.seq,head.seq);
 const saved=loadHousehold(snapshot(r));tickHousehold(saved,.1);
 assert.equal(saved.additionalSocial?.seq,head.seq);
 assert.equal(pendingActions(saved.actionQueues,'mira')[0].seq,later.seq);
 const forged=snapshot(saved);forged.additionalSocial.queuedThrough=forged.actionQueues.nextSeq;
 assert.equal(loadHousehold(forged).additionalSocial,null);
 enqueueAction(saved.actionQueues,'mira',{type:'object',actionId:'fridge'});
 tickHousehold(saved,.1);assert.equal(saved.additionalSocial,null);
});
test('all supported pair heads share the busy budget, invalid inventory and activities do not',()=>{
 for(const request of [{type:'conversation',topicId:'daily'},{type:'shared',mode:'leisure',choiceId:'games'},
  {type:'social',actionId:'argue'},{type:'shared',mode:'gift',choiceId:'a1'},
  {type:'branch',actionId:'acquaint.chat'}]){
  const {r,head,from}=waitingPair();
  removeQueuedAction(r.actionQueues,from,head.seq);
  r.inventory.alex=[{id:'a1',type:'book'}];
  const next=enqueueAction(r.actionQueues,from,{...request,targetId:'mira'});
  assert.ok(next);
  assert.equal(partnerWaitReason(r,from,next),'busy',JSON.stringify(request));
  stepPartnerWaits(r);r.minutes+=10;stepPartnerWaits(r);
  assert.deepEqual(pendingActions(r.actionQueues,from),[]);
  assert.deepEqual(r.inventory.alex,[{id:'a1',type:'book'}]);
 }
 const {r,head,from}=waitingPair();removeQueuedAction(r.actionQueues,from,head.seq);
 const missing=enqueueAction(r.actionQueues,from,{type:'shared',mode:'gift',choiceId:'a999',targetId:'mira'});
 assert.equal(partnerWaitReason(r,from,missing),null);
});
test('two blocked senders expire independently even when one transaction replaces every queue',()=>{
 const {r,from,head}=waitingPair(4);
 const other=enqueueAction(r.actionQueues,'alex',{type:'conversation',topicId:'daily',targetId:'mira'});
 stepPartnerWaits(r);r.minutes+=10;
 const expired=[];
 stepPartnerWaits(r,{expire(id,task){
   expired.push(task.seq);removeQueuedAction(r.actionQueues,id,task.seq);
   r.actionQueues=snapshot(r.actionQueues);return true;
 }});
 assert.deepEqual(expired,[head.seq,other.seq]);
 assert.deepEqual(pendingActions(r.actionQueues,from),[]);
});

import {queueAddressedShared} from '../src/resident-social-runtime.js';
for(const reachable of [false,true])test('only an admissible older invitation takes precedence over the partner’s own FIFO '+reachable,()=>{
 const r=household(4),a='resident_3',b='resident_4';
 setHouseholdAutonomy(r,false);r.paused=r.otherSim.paused=false;
 const first=r.population.residentsById[a].actor,second=r.population.residentsById[b].actor;
 first.position={x:7,z:1};second.position={x:8,z:1};
 const invite=reachable?queueAddressedSocial(r,a,b,'talk'):queueAddressedShared(r,a,b,'leisure','tv');
 assert.ok(invite);
 const meal=enqueueAction(r.actionQueues,b,{type:'object',actionId:'fridge'});
 assert.ok(meal.seq>invite.seq);
 for(let i=0;i<5;i++)tickHousehold(r,.3);
 if(reachable){
  assert.equal(r.additionalSocial?.seq,invite.seq);
  assert.equal(pendingActions(r.actionQueues,b)[0]?.seq,meal.seq);
  assert.equal(second.action,null);
 }else{
  assert.equal(r.additionalSocial,null);
  assert.equal(second.action?.id,'fridge');
  assert.equal(pendingActions(r.actionQueues,b).length,0);
  assert.equal(pendingActions(r.actionQueues,a)[0]?.seq,invite.seq);
 }
});
