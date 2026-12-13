import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {activeResidentActor} from '../src/resident-registry.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {newActionQueues,enqueueAction,pendingActions,blockedActions,parkQueuedHead,
 removeQueuedAction,removeBlockedAction,retryBlockedAction,dispatchActionQueues,
 queueMutationRevision,createQueueEditGate,prepareQueueEdit} from '../src/action-queue.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {hireCareer} from '../src/career-state.js';
import {socialCommandBlockedByWork,requestCareerDeparture} from '../src/career-work.js';
import {plannedCareerShift} from '../src/career-scheduler.js';
import {dispatchAddressedSocial,queueAddressedSocial} from '../src/resident-social-runtime.js';
import {setIndependentHouseholdControls} from '../src/resident-activity-runtime.js';
import {isWalkable,isClearLine} from '../src/navigation.js';
import {writeV1Save} from '../src/qsk-09-save-safety.js';
const copy=x=>JSON.parse(JSON.stringify(x)),ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const object=actionId=>({type:'object',actionId,targetInstanceId:'home-'+actionId+'-1'});
const cmd=(type,residentId,seq)=>({type,residentId,seq});
const native=(date='2026-11-21')=>loadHousehold(copy(newHousehold(date)));
function seed(){
 const root=native();setHouseholdAutonomy(root,false);
 const q=root.actionQueues,alex=enqueueAction(q,'alex',object('bed'));
 const blocked=enqueueAction(q,'mira',object('shower'));assert.ok(parkQueuedHead(q,'mira',blocked.seq,'resource-busy',root.minutes));
 const pending=enqueueAction(q,'mira',object('sofa'));
 return {root,alex,blocked,pending};
}
function storage(root){
 const source=JSON.stringify(root),map=new Map([['source',source]]);
 let fault='none',writes=0,attempted=false,postReads=0;
 const adapter={getItem(k){if(k==='bound'&&attempted&&++postReads===2&&fault==='final-denied')throw Error('final readback');return map.get(k)??null;},
  setItem(k,v){assert.equal(k,'bound');writes++;attempted=true;if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});map.set(k,v);if(fault==='after-throw')throw Error('after write');}};
 const session=openIndependentStorageSession(adapter,'source','bound');assert.equal(session.status,'ready',session.reason);ok(session.write());
 return {session,map,source,adapter,arm(f){fault=f;writes=0;attempted=false;postReads=0;},writes:()=>writes};
}
test('detached peer queue operations exactly match the three existing native operations, no other root fields change',()=>{
 for(const type of ['remove-pending','remove-blocked','retry-blocked']){
  const {root,blocked,pending}=seed(),before=JSON.stringify(root),q=root.actionQueues,expected=copy(q);
  const seq=type==='remove-pending'?pending.seq:blocked.seq;
  if(type==='remove-pending')assert.ok(removeQueuedAction(expected,'mira',seq));
  else if(type==='remove-blocked')assert.ok(removeBlockedAction(expected,'mira',seq));
  else assert.ok(retryBlockedAction(expected,'mira',seq,root.minutes));
  const result=ok(prepareQueueEdit(q,cmd(type,'mira',seq),root.minutes));
  assert.deepEqual(result.queues,expected);assert.equal(JSON.stringify(root),before);assert.deepEqual(result.queues.byResident.alex,q.byResident.alex);
  if(type==='retry-blocked')assert.equal(result.task.seq,q.nextSeq);
  assert.equal(prepareQueueEdit(q,cmd(type,'alex',seq),root.minutes).ok,false);
  assert.equal(prepareQueueEdit(q,cmd(type,'resident_999',seq),root.minutes).ok,false);
 }
});
test('opaque rendered tokens are single-use, local-peer bound, expire and reject tracked ABA, replaced root and retired view',()=>{
 const {root,alex,pending}=seed();let id='mira',ready=true,now=0,currentRoot=root;
 const gate=createQueueEditGate(()=>({root:currentRoot,residentId:id,actor:activeResidentActor(currentRoot,id),ready}),()=>now);
 const q=root.actionQueues,row=pendingActions(q,'mira').find(x=>x.seq===pending.seq);
 assert.equal(gate.issue('remove-pending',alex),null);
 const token=gate.issue('remove-pending',row);assert.ok(token);assert.equal(gate.take({}).ok,false);
 assert.deepEqual(ok(gate.take(token)).command,cmd('remove-pending','mira',pending.seq));assert.equal(gate.take(token).ok,false);
 const foreign=gate.issue('remove-pending',row);id='alex';assert.equal(gate.take(foreign).ok,false);id='mira';
 const retired=gate.issue('remove-pending',row);gate.clear();assert.equal(gate.take(retired).ok,false);
 const sameRow=gate.issue('remove-pending',row),revision=queueMutationRevision(q,'mira');
 assert.ok(removeQueuedAction(q,'mira',row.seq));q.byResident.mira.push(row);
 assert.ok(queueMutationRevision(q,'mira')>revision);assert.equal(gate.take(sameRow).ok,false,'tracked removal and same-reference reinsert is stale');
 const unaffected=gate.issue('remove-pending',row);assert.ok(removeQueuedAction(q,'alex',alex.seq));assert.equal(gate.take(unaffected).ok,true,'foreign resident mutation does not invalidate this view');
 const changed=gate.issue('remove-pending',row);row.actionId='bed';assert.equal(gate.take(changed).ok,false);row.actionId='sofa';
 const late=gate.issue('remove-pending',row);now=30001;assert.equal(gate.take(late).ok,false);
 const replace=gate.issue('remove-pending',row);currentRoot=loadHousehold(copy(root));assert.equal(gate.take(replace).ok,false);currentRoot=root;
 const locked=gate.issue('remove-pending',row);ready=false;assert.equal(gate.take(locked).ok,false);assert.equal(gate.issue('remove-pending',row),null);
});
test('native queue mutation revision covers enqueue, both park forms, retry, both removes and dispatch',()=>{
 const q=newActionQueues(['alex','mira']);const revision=()=>queueMutationRevision(q,'alex');
 let prev=revision();const check=()=>{assert.equal(revision(),++prev);assert.equal(queueMutationRevision(q,'mira'),0);};
 let row=enqueueAction(q,'alex',object('bed'));check();assert.ok(parkQueuedHead(q,'alex',row.seq,'resource-busy',10));check();
 row=retryBlockedAction(q,'alex',row.seq,11);check();assert.ok(removeQueuedAction(q,'alex',row.seq));check();
 row=enqueueAction(q,'alex',object('bed'));check();assert.ok(parkQueuedHead(q,'alex',row.seq,'resource-busy',10));check();assert.ok(removeBlockedAction(q,'alex',row.seq));check();
 row=enqueueAction(q,'alex',object('bed'));check();dispatchActionQueues(q,{canStart:()=>true,start:()=>true});check();
 row=enqueueAction(q,'alex',object('bed'));check();dispatchActionQueues(q,{canStart:()=>true,start:()=>false,beforeStart:()=> 'refused'});check();
});
test('V1 candidate is persisted before adoption; quota refusal and ambiguous write do not mutate the source queue',()=>{
 for(const fault of ['none','quota','after-throw']){
  const {root,pending}=seed(),old=JSON.stringify(root),edit=ok(prepareQueueEdit(root.actionQueues,cmd('remove-pending','mira',pending.seq),root.minutes));let bytes=old,writes=0;
  const store={getItem:()=>bytes,setItem(k,v){writes++;if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});bytes=v;if(fault==='after-throw')throw Error('after write');}};
  const result=writeV1Save(store,'source',{...root,actionQueues:edit.queues});
  assert.equal(writes,1);assert.equal(JSON.stringify(root),old);
  if(fault==='quota'){assert.equal(result.reason,'quota');assert.equal(bytes,old);}
  else{assert.deepEqual(JSON.parse(bytes).actionQueues,edit.queues);assert.equal(result.ok,fault==='none');if(fault==='after-throw')assert.equal(result.reason,'uncertain-write');}
 }
});
test('actual bound queue edit retains native root, source bytes and all other state, rejects foreign and duplicate operation',()=>{
 for(const type of ['remove-pending','remove-blocked','retry-blocked']){
  const fixture=seed(),f=storage(fixture.root),s=f.session,root=s.root,seq=type==='remove-pending'?fixture.pending.seq:fixture.blocked.seq;
  const before=copy(root),expected=ok(prepareQueueEdit(root.actionQueues,cmd(type,'mira',seq),root.minutes));
  f.arm('none');assert.equal(s.editQueue(root,cmd(type,'alex',seq)).ok,false);assert.equal(s.editQueue(root,cmd(type,'resident_999',seq)).reason,'foreign-queue-owner');assert.equal(f.writes(),0);
  ok(s.editQueue(root,cmd(type,'mira',seq)));assert.equal(f.writes(),1);assert.equal(s.root,root);
  assert.deepEqual(copy(root),{...before,actionQueues:expected.queues});assert.equal(f.map.get('source'),f.source);
  assert.equal(s.editQueue(root,cmd(type,'mira',seq)).ok,false);assert.equal(f.writes(),1);
  const reopened=openIndependentStorageSession(f.adapter,'source','bound');assert.equal(reopened.status,'ready',reopened.reason);assert.deepEqual(reopened.root.actionQueues,expected.queues);
 }
});
test('bound candidate quota and uncertain outer write retain original live queue; exact durable recovery',()=>{
 for(const fault of ['quota','after-throw','final-denied']){
  const fixture=seed(),f=storage(fixture.root),s=f.session,root=s.root,before=JSON.stringify(root),previous=f.map.get('bound');
  const command=cmd('retry-blocked','mira',fixture.blocked.seq),expected=ok(prepareQueueEdit(root.actionQueues,command,root.minutes));
  f.arm(fault);const result=s.editQueue(root,command);assert.equal(f.writes(),1);assert.equal(s.root,root);assert.equal(JSON.stringify(root),before);
  if(fault==='quota'){assert.equal(result.reason,'quota');assert.equal(s.locked,false);assert.equal(f.map.get('bound'),previous);f.arm('none');ok(s.editQueue(root,command));assert.equal(f.writes(),1);}
  else{assert.equal(result.reason,'uncertain-write');assert.equal(s.locked,true);assert.equal(s.uncertain,true);f.arm('none');assert.equal(s.editQueue(root,command).ok,false);assert.equal(s.write().ok,false);assert.equal(f.writes(),0);}
  const reopened=openIndependentStorageSession(f.adapter,'source','bound');assert.equal(reopened.status,'ready',reopened.reason);assert.deepEqual(reopened.root.actionQueues,expected.queues);assert.equal(f.map.get('source'),f.source);
 }
});
test('CAS-only active residence can edit its queue; moved-out residents cannot',()=>{
 let root=native();const p=ok(proposeCharacterCreation(root,{identity:{firstName:'Вера',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
 root=ok(proposeResidentAdmission(p.root,p.id)).root;setHouseholdAutonomy(root,false);root=loadHousehold(copy(root));
 const f=storage(root),s=f.session;
 ok(s.residence({type:'move-out',id:'alex',confirmed:true}));ok(s.residence({type:'move-out',id:'mira',confirmed:true}));
 const row=enqueueAction(s.root.actionQueues,p.id,object('bed'));assert.ok(row);ok(s.write());
 f.arm('none');assert.equal(s.editQueue(s.root,cmd('remove-pending','alex',row.seq)).reason,'foreign-queue-owner');assert.equal(f.writes(),0);
 ok(s.editQueue(s.root,cmd('remove-pending',p.id,row.seq)));assert.equal(f.writes(),1);assert.equal(pendingActions(s.root.actionQueues,p.id).length,0);
});
test('production queue UI routes all three actions through one gate, and direct addressed FIFO shifts use native tracked removal',()=>{
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8'),social=readFileSync(new URL('../src/resident-social-runtime.js',import.meta.url),'utf8');
 for(const type of ['remove-pending','remove-blocked','retry-blocked'])assert.ok(game.includes("queueGate.issue('"+type+"',task)"));
 assert.match(game,/result=writeGameCandidate\(\{\.\.\.game,actionQueues:edited\.queues\},queueEditWriteToken\);\s*if\(result.ok\)\{game.actionQueues=edited.queues/);
 assert.match(game,/result=independentStorageSession\.editQueue\(game,command\)/);
 const rejection=game.slice(game.indexOf('function executeOwnerQueueEdit(token)'),game.indexOf('const intent=queueGate.take(token)'));
 assert.match(rejection,/\{record:false\}/,'rejected commands show transient feedback without adding a durable notice');
 assert.match(game,/queueGate\.clear\(\);\s*queueDisplayKey=key/);
 assert.doesNotMatch(social,/head\.shift\(\)/);
});

test('native bound editQueue denies blocked social retry for either working endpoint, then eligible retry commits once',()=>{
 for(const unavailable of ['mira','alex',null]){
  let root=native('2026-11-23');setHouseholdAutonomy(root,false);
  if(unavailable){
   root.careerSystem=hireCareer(root.careerSystem,unavailable,'city-services',0);
   const c=root.careerSystem.byResident[unavailable],shift=plannedCareerShift(root.calendar,c,0);
   assert.ok(shift,'native calendar must schedule the Monday shift');
   c.currentShift={...shift,phase:'pending',workMode:c.workMode};
   ok(requestCareerDeparture(root,unavailable));
  }
  const task=enqueueAction(root.actionQueues,'mira',{type:'social',actionId:'talk',targetId:'alex'});
  assert.ok(task);assert.ok(parkQueuedHead(root.actionQueues,'mira',task.seq,'resource-busy',root.minutes));
  root=loadHousehold(copy(root));const f=storage(root),s=f.session,r=s.root;
  const before=JSON.stringify(r),bytes=f.map.get('bound'),row=blockedActions(r.actionQueues,'mira')[0];
  assert.equal(socialCommandBlockedByWork(r,'mira',row),!!unavailable);
  f.arm('none');const command=cmd('retry-blocked','mira',task.seq),result=s.editQueue(r,command);
  if(unavailable){assert.equal(result.ok,false);assert.equal(result.reason,'work-blocked');assert.equal(f.writes(),0);assert.equal(JSON.stringify(r),before);assert.equal(f.map.get('bound'),bytes);}
  else{ok(result);assert.equal(f.writes(),1);assert.equal(pendingActions(r.actionQueues,'mira')[0].seq,JSON.parse(before).actionQueues.nextSeq);assert.equal(blockedActions(r.actionQueues,'mira').length,0);assert.equal(s.editQueue(r,command).ok,false);assert.equal(f.writes(),1);assert.deepEqual(copy(r),{...JSON.parse(before),actionQueues:ok(prepareQueueEdit(JSON.parse(before).actionQueues,command,r.minutes)).queues});}
 }
});
test('native addressed dispatch parks missing gift and invalidates an actual rendered pending handle without synthetic reinsert',()=>{
 let root=native();
 const p=ok(proposeCharacterCreation(root,{identity:{firstName:'Вера',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
 root=ok(proposeResidentAdmission(p.root,p.id)).root;setHouseholdAutonomy(root,false);root=loadHousehold(copy(root));
 root.paused=false;
 const q=root.actionQueues,task=enqueueAction(q,'mira',{type:'shared',mode:'gift',choiceId:'a99999999',targetId:p.id});assert.ok(task);
 const gate=createQueueEditGate(()=>({root,residentId:'mira',actor:activeResidentActor(root,'mira'),ready:true}));
 const token=gate.issue('remove-pending',pendingActions(q,'mira')[0]),before=queueMutationRevision(q,'mira');assert.ok(token);
 dispatchAddressedSocial(root);
 assert.equal(queueMutationRevision(q,'mira'),before+1);assert.equal(pendingActions(q,'mira').length,0);assert.equal(blockedActions(q,'mira')[0].seq,task.seq);assert.equal(gate.take(token).ok,false);
 const retry=gate.issue('retry-blocked',blockedActions(q,'mira')[0]);assert.ok(retry);
 const retried=retryBlockedAction(q,'mira',task.seq,root.minutes);assert.ok(retried);assert.notEqual(retried.seq,task.seq);assert.equal(gate.take(retry).ok,false);
 const old=gate.issue('remove-pending',pendingActions(q,'mira')[0]);assert.ok(old);
 dispatchAddressedSocial(root);assert.equal(blockedActions(q,'mira')[0].seq,retried.seq);assert.equal(gate.take(old).ok,false);
});

test('successful native addressed talk consumes its actual row and retires the issued owner token',()=>{
 const source=native();setHouseholdAutonomy(source,false);
 const {session}=storage(source),root=session.root;
 assert.ok(setIndependentHouseholdControls(root,{paused:false,autonomy:false}));
 const alex=activeResidentActor(root,'alex'),mira=activeResidentActor(root,'mira');
 // Deterministic unobstructed conversation fixture, using native navigation.
 const peer=Array.from({length:16},(_,i)=>({x:alex.position.x+Math.cos(i*Math.PI/8)*1.1,z:alex.position.z+Math.sin(i*Math.PI/8)*1.1}))
  .find(p=>isWalkable(p.x,p.z,root.world)&&isClearLine(p,alex.position,root.world));
 assert.ok(peer,'walkable conversation approach');mira.position=peer;
 const q=root.actionQueues,task=queueAddressedSocial(root,'mira','alex','talk');assert.ok(task);
 const gate=createQueueEditGate(()=>({root,residentId:'mira',actor:mira,ready:true}));
 const token=gate.issue('remove-pending',pendingActions(q,'mira')[0]);assert.ok(token);
 const before=queueMutationRevision(q,'mira'),other=queueMutationRevision(q,'alex');
 assert.equal(dispatchAddressedSocial(root),true);
 assert.equal(root.additionalSocial.seq,task.seq);assert.equal(root.additionalSocial.initiator,'mira');assert.equal(root.additionalSocial.partner,'alex');
 assert.equal(queueMutationRevision(q,'mira'),before+1);assert.equal(queueMutationRevision(q,'alex'),other);
 assert.equal(pendingActions(q,'mira').length,0);assert.equal(gate.take(token).ok,false);
 assert.equal(root.additionalSocial.seq,task.seq,'stale token cannot acknowledge or interrupt the active conversation');
});

import {stepPartnerWaits} from '../src/resident-social-runtime.js';
import {tickIndependentSoloHousehold} from '../src/resident-activity-runtime.js';
test('busy invitation uses the actual bound checkpoint before allowing the next head',()=>{
 const initial=native();setHouseholdAutonomy(initial,false);
 enqueueAction(initial.actionQueues,'mira',object('bed'));
 const invitation=enqueueAction(initial.actionQueues,'alex',{type:'social',actionId:'talk',targetId:'mira'});
 const follow=enqueueAction(initial.actionQueues,'alex',object('fridge'));
 const f=storage(initial),root=f.session.root;
 setIndependentHouseholdControls(root,{paused:false});
 tickIndependentSoloHousehold(root,.3);
 const timer=root.actionQueues.byResident.alex[0].partnerWait;
 assert.equal(timer.seq,invitation.seq);
 ok(f.session.write(root));
 const reopened=openIndependentStorageSession(f.adapter,'source','bound');
 assert.equal(reopened.status,'ready',reopened.reason);
 assert.deepEqual(reopened.root.actionQueues.byResident.alex[0].partnerWait,timer);
 const r=reopened.root;
 setIndependentHouseholdControls(r,{paused:false});
 for(let i=0;i<33;i++)tickIndependentSoloHousehold(r,.3,null,undefined,{expire(){assert.fail("early expiry")}});
 const current=copy(r.actionQueues),bytes=f.map.get('bound');
 const host={expire(id,task){return reopened.editQueue(r,cmd('remove-pending',id,task.seq)).ok;}};
 f.arm('quota');assert.equal(stepPartnerWaits(r,host),false);
 assert.equal(f.writes(),1);assert.deepEqual(r.actionQueues,current);assert.equal(f.map.get('bound'),bytes);
 // The public tick must forward the save owner's expiry decision into the
 // shared phase generator. A refused write stops before the clock yield.
 const before=copy(r),events=[];
 f.arm('quota');
 assert.equal(tickIndependentSoloHousehold(r,.3,events,undefined,host),null);
 assert.equal(f.writes(),1);assert.deepEqual(events,[]);
 assert.deepEqual(copy(r),before);assert.equal(f.map.get('bound'),bytes);
 f.arm('none');assert.ok(stepPartnerWaits(r,host));assert.equal(f.writes(),1);
 assert.deepEqual(r.actionQueues.byResident.alex,[follow]);
 assert.equal(f.map.get('source'),f.source);
 const final=openIndependentStorageSession(f.adapter,'source','bound');
 assert.equal(final.status,'ready');assert.deepEqual(final.root.actionQueues,r.actionQueues);
});

import {conversationActor,conversationOptions,createConversation} from '../src/conversation-engine.js';
test('the bound dialogue reads the addressed sender’s own charisma and excludes former residents',()=>{
 let root=native();const p=ok(proposeCharacterCreation(root,{identity:{firstName:'Вера',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
 root=ok(proposeResidentAdmission(p.root,p.id)).root;setHouseholdAutonomy(root,false);root=loadHousehold(copy(root));
 activeResidentActor(root,p.id).skills={schema:1,xpById:{charisma:485}};
 const f=storage(root),s=f.session,r=s.root;
 for(const id of ['alex','mira',p.id])assert.ok(conversationActor(r,id)===activeResidentActor(r,id),id);
 const c=createConversation('daily');
 r.additionalSocial={initiator:p.id,partner:'mira',conversation:c};
 const choices=conversationOptions(c,r);r.additionalSocial=null;
 assert.equal(choices.find(o=>o.id==='daily.reframe').locked,false);
 assert.equal(choices.find(o=>o.id==='daily.inspire').locked,true);
 ok(s.residence({type:'move-out',id:p.id,confirmed:true}));
 assert.equal(conversationActor(s.root,p.id),null);
});
