// Diagnostic only. Exercises existing persistence interfaces with synthetic
// households. Backup restore is a probe of root replacement, NOT a proposed
// career command implementation. No game entry point imports this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {savedResidentActor,snapshotIndependentHousehold,activeResidenceIds} from '../src/resident-registry.js';
import {writeV1Save} from '../src/qsk-09-save-safety.js';
import {submitCareerApplication} from '../src/career-recruitment.js';
import {appendNotification} from '../src/notification-history.js';
import {enqueueAction,pendingActions} from '../src/action-queue.js';
import {createProfile} from '../src/trait-catalog.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=r=>{assert.equal(r?.ok,true,r?.reason);return r;};
const fresh=(date='2026-11-21')=>{const r=loadHousehold(copy(newHousehold(date)));setHouseholdAutonomy(r,false);return r;};
function storage(source){
 const map=new Map([['v1',source]]);
 let fault='none',writes=0,attempted=false;
 return {map,arm(f){fault=f;writes=0;attempted=false;},writes:()=>writes,
  getItem(k){if(attempted&&fault==='denied'&&k==='bound')throw Error('readback denied');return map.get(k)??null;},
  setItem(k,v){writes++;attempted=true;
   if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
   if(fault==='noop')return;
   map.set(k,v);
   if(fault==='after-throw')throw Error('after storage write');
  }};
}
function apply(root,id){
 ok(submitCareerApplication(root,id,'editorial'));
 assert.ok(appendNotification(root,'Diagnostic application submitted'));
}
function dirty(root,id){
 assert.ok(appendNotification(root,'Diagnostic unsaved notice'));
 const a=savedResidentActor(root,id);
 assert.ok(a);
 assert.ok(enqueueAction(root.actionQueues,id,{type:'move',x:a.position.x,z:a.position.z}));
}
function bound(count=2,date='2026-11-21'){
 const source=JSON.stringify(fresh(date)),st=storage(source);
 const s=openIndependentStorageSession(st,'v1','bound');
 assert.equal(s.status,'ready',s.reason);ok(s.write());
 const draft={identity:{firstName:'Test',lastName:'Resident',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
 while(activeResidenceIds(s.root).length<count){
  const created=ok(s.profile({type:'create',draft}));
  ok(s.profile({type:'admit',id:created.id}));
 }
 assert.equal(activeResidenceIds(s.root).length,count);
 return {s,st,source};
}
function preview(s,id){
 const old=s.root;
 const proposal=ok(prepareIndependentCheckpointWrite(old));
 const detached=ok(restoreIndependentCheckpointBytes(proposal.bytes)).root;
 assert.deepEqual(snapshotIndependentHousehold(detached),snapshotIndependentHousehold(old));
 apply(detached,id);
 const candidate=ok(prepareIndependentCheckpointWrite(detached));
 const envelope=JSON.parse(ok(s.exportBound()).text);
 envelope.checkpoint=candidate.bytes;
 const text=JSON.stringify(envelope);
 return {text,token:ok(s.previewBound(text)),expected:snapshotIndependentHousehold(detached)};
}
for(const fault of ['none','quota','noop','after-throw']){
 test('v1 detached command / '+fault,()=>{
  const live=fresh(),st=storage(JSON.stringify(live)),previous=st.map.get('v1');
  dirty(live,'mira');const before=JSON.stringify(live);
  const candidate=copy(live);
  assert.deepEqual(loadHousehold(copy(candidate)),candidate);
  apply(candidate,'alex');assert.equal(JSON.stringify(live),before);
  st.arm(fault);const result=writeV1Save(st,'v1',candidate);
  assert.equal(st.writes(),1);
  assert.equal(JSON.stringify(live),before);
  if(fault==='none'){ok(result);assert.equal(st.map.get('v1'),JSON.stringify(candidate));assert.deepEqual(loadHousehold(copy(candidate)),candidate);}
  else {assert.equal(result.ok,false);assert.equal(result.reason,fault==='quota'?'quota':'uncertain-write');
   assert.equal(st.map.get('v1'),fault==='after-throw'?JSON.stringify(candidate):previous);}
 });
}
for(const count of [2,4]){
 for(const fault of ['none','quota','noop','after-throw','denied']){
  test('bound '+count+' residents / '+fault,()=>{
   const {s,st,source}=bound(count),old=s.root,ids=activeResidenceIds(old),id=ids.at(-1),peer=ids[0];
   dirty(old,peer);const before=JSON.stringify(old),previous=st.map.get('bound');
   const actor=savedResidentActor(old,peer),queues=old.actionQueues;
   const candidate=preview(s,id);
   assert.equal(JSON.stringify(old),before);assert.equal(st.map.get('bound'),previous);
   st.arm(fault);const result=s.restoreBound(candidate.token);
   assert.equal(st.writes(),1);assert.equal(st.map.get('v1'),source);
   assert.equal(JSON.stringify(old),before);
   if(fault==='none'){
    ok(result);assert.notEqual(s.root,old);
    assert.notEqual(savedResidentActor(s.root,peer),actor);
    assert.notEqual(s.root.actionQueues,queues);
    assert.deepEqual(snapshotIndependentHousehold(s.root),candidate.expected);
    assert.equal(st.map.get('bound'),candidate.text);
    assert.equal(pendingActions(s.root.actionQueues,peer).length,1);
    // Negative identity evidence: old holders are stale after successful replacement.
    assert.equal(old.recruitmentSystem.byResident[id],null);
    assert.equal(s.root.recruitmentSystem.byResident[id].careerId,'editorial');
   }else{
    assert.equal(result.ok,false);assert.equal(result.reason,fault==='quota'?'quota':'uncertain-write');
    assert.equal(s.root,old);assert.equal(savedResidentActor(s.root,peer),actor);assert.equal(s.root.actionQueues,queues);
    assert.equal(st.map.get('bound'),['quota','noop'].includes(fault)?previous:candidate.text);
    assert.equal(s.uncertain,fault!=='quota');assert.equal(s.locked,fault!=='quota');
    if(fault!=='quota'){st.arm('none');assert.equal(s.write().ok,false);assert.equal(st.writes(),0);}
   }
   st.arm('none');const reopened=openIndependentStorageSession(st,'v1','bound');
   assert.equal(reopened.status,'ready',reopened.reason);
   const applied=['none','after-throw','denied'].includes(fault);
   assert.equal(reopened.root.recruitmentSystem.byResident[id]?.careerId??null,applied?'editorial':null);
   assert.equal(pendingActions(reopened.root.actionQueues,peer).length,applied?1:0);
  });
 }
}
test('bound stale source prevents adoption and any outer write',()=>{
 const {s,st}=bound(),old=s.root,candidate=preview(s,'alex');
 st.map.set('v1',st.map.get('v1')+' ');st.arm('none');
 assert.equal(s.restoreBound(candidate.token).ok,false);
 assert.equal(st.writes(),0);assert.equal(s.root,old);assert.equal(s.locked,true);
 assert.equal(s.uncertain,false);
});

import {tickIndependentSoloHousehold,residentCollisionFree} from '../src/resident-activity-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
for(const count of [2,4]){
 test('bound active native move and queued continuation / '+count,()=>{
  const {s,st,source}=bound(count),old=s.root,ids=activeResidenceIds(old),id=ids.at(-1),peer=ids[0];
  const actor=savedResidentActor(old,peer),start={...actor.position};
  const goal=[.4,-.4,.8,-.8,1,-1].flatMap(d=>[{x:start.x+d,z:start.z},{x:start.x,z:start.z+d}]).find(p=>
   isWalkable(p.x,p.z,old.world)&&isClearLine(start,p,old.world)&&findPath(start,p,old.world)&&residentCollisionFree(old,peer,p));
  assert.ok(goal,'reachable native move');
  assert.ok(enqueueAction(old.actionQueues,peer,{type:'move',...goal}));
  assert.equal(tickIndependentSoloHousehold(old,.1),true);
  assert.equal(actor.action?.id,'move');
  assert.ok(enqueueAction(old.actionQueues,peer,{type:'move',...start}));
  const action=actor.action,queues=old.actionQueues,before=JSON.stringify(old);
  const c=preview(s,id);
  assert.equal(JSON.stringify(old),before);
  st.arm('none');ok(s.restoreBound(c.token));
  assert.equal(st.writes(),1);assert.equal(st.map.get('v1'),source);
  const next=s.root,adopted=savedResidentActor(next,peer);
  assert.notEqual(adopted,actor);assert.notEqual(adopted.action,action);assert.notEqual(next.actionQueues,queues);
  // The original root is a no-replacement oracle with the same native command.
  apply(old,id);
  assert.deepEqual(snapshotIndependentHousehold(next),snapshotIndependentHousehold(old));
  let completed=false;
  for(let i=0;i<80;i++){
   assert.equal(tickIndependentSoloHousehold(old,1),true);
   assert.equal(tickIndependentSoloHousehold(next,1),true);
   assert.deepEqual(snapshotIndependentHousehold(next),snapshotIndependentHousehold(old),'native progression tick '+i);
   if(!adopted.action&&!pendingActions(next.actionQueues,peer).length){completed=true;break;}
  }
  assert.ok(completed,'native action and continuation finished');
  assert.ok(Math.hypot(adopted.position.x-start.x,adopted.position.z-start.z)<.1);
 });
}

/* F1-C: ephemeral, test-only injection at the existing session boundary.
 * No tracked runtime source changes. The prototype is deliberately restricted
 * to submission, and is not an API for arbitrary patches or backup restore. */
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
function planSubmitPatch(live,candidate,id){
 const ops=[];
 const set=(obj,key,value)=>{
  const d=Object.getOwnPropertyDescriptor(obj,key);
  if(!d||!Object.hasOwn(d,'value')||!d.writable)throw Error('nonwritable-target');
  ops.push(()=>Object.defineProperty(obj,key,{...d,value}));
 };
 const rs=live.recruitmentSystem,cs=candidate.recruitmentSystem;
 if(rs.byResident[id]!==null||!cs.byResident[id])throw Error('unexpected-application');
 const shadow=JSON.parse(JSON.stringify(live));
 shadow.recruitmentSystem.nextApplicationId=cs.nextApplicationId;
 shadow.recruitmentSystem.byResident[id]=cs.byResident[id];
 shadow.notificationHistory=candidate.notificationHistory;
 if(!isDeepStrictEqual(shadow,JSON.parse(JSON.stringify(candidate))))throw Error('unexpected-domain-diff');
 set(rs,'nextApplicationId',cs.nextApplicationId);
 set(rs.byResident,id,cs.byResident[id]);
 const hist=live.notificationHistory,ch=candidate.notificationHistory,rows=hist.entries;
 if(Object.getPrototypeOf(rows)!==Array.prototype||!Object.isExtensible(rows)||
    !Object.getOwnPropertyDescriptor(rows,'length').writable)throw Error('nonwritable-notices');
 // Preserve existing notice rows with equal data, and the array itself.
 const next=ch.entries.map(x=>rows.find(y=>y.id===x.id&&isDeepStrictEqual(y,x))??x);
 for(let i=0;i<rows.length;i++){
  const d=Object.getOwnPropertyDescriptor(rows,String(i));
  if(!d||!Object.hasOwn(d,'value')||!d.writable||!d.configurable)throw Error('nonwritable-notice-row');
 }
 set(hist,'nextId',ch.nextId);
 ops.push(()=>{for(let i=0;i<next.length;i++)Object.defineProperty(rows,String(i),{value:next[i],writable:true,enumerable:true,configurable:true});rows.length=next.length;});
 return ()=>{for(const op of ops)op();};
}
function submitProbeCandidate(candidate,id){
 const result=submitCareerApplication(candidate,id,'editorial');
 if(!result.ok)return result;
 appendNotification(candidate,'Diagnostic application submitted');
 return {ok:true};
}
const nativeSource=new URL('../src/independent-migration-stage.js',import.meta.url);
const tempSource=new URL('../src/.hunter-f1-test-only.mjs',import.meta.url);
const marker='   write(expectedRoot=root){';
const actual=readFileSync(nativeSource,'utf8');
assert.equal(actual.split(marker).length,2,'exact injection anchor');
const injected=actual.replace(marker,`   probeSubmit(expectedRoot,id){
    if(expectedRoot!==root||!verify()||previous===null)return fail('stale-bound-save');
    const base=prepareIndependentCheckpointWrite(root);
    if(!base.ok)return base;
    const restored=restoreIndependentCheckpointBytes(base.bytes);
    if(!restored.ok)return restored;
    const candidate=restored.root;
    const result=submitProbeCandidate(candidate,id);
    if(!result.ok)return result;
    let adopt;
    try{adopt=planSubmitPatch(root,candidate,id);}catch(e){return fail(e.message);}
    checkpointLineage.set(candidate,checkpointLineage.get(root));
    const proposal=prepareIndependentCheckpointWrite(candidate);
    if(!proposal.ok)return proposal;
    const saved=commitIndependentCheckpoint(adapter,sourceKey,key,source,previous,proposal);
    if(!saved.ok)return failed(saved);
    if(!accept(saved.bytes))return readbackFailure();
    adopt();
    checkpointLineage.set(root,checkpointLineage.get(candidate));
    checkpointLineage.delete(candidate);
    return {ok:true};
   },
`+marker);
let probeModule;
try{
 writeFileSync(tempSource,`import {isDeepStrictEqual} from 'node:util';
import {submitCareerApplication} from './career-recruitment.js';
import {appendNotification} from './notification-history.js';
`+planSubmitPatch.toString()+'\n'+submitProbeCandidate.toString()+'\n'+injected,{flag:'wx'});
 probeModule=await import(tempSource.href);
}finally{unlinkSync(tempSource);}
function probeBound(count){
 const f=bound(count);
 const s=probeModule.openIndependentStorageSession(f.st,'v1','bound');
 assert.equal(s.status,'ready',s.reason);
 return {...f,s};
}
function activePeer(root,id){
 const a=savedResidentActor(root,id),start={...a.position};
 const goal=[.4,-.4,.8,-.8,1,-1].flatMap(d=>[{x:start.x+d,z:start.z},{x:start.x,z:start.z+d}]).find(p=>
  isWalkable(p.x,p.z,root.world)&&isClearLine(start,p,root.world)&&findPath(start,p,root.world)&&residentCollisionFree(root,id,p));
 assert.ok(goal);
 assert.ok(enqueueAction(root.actionQueues,id,{type:'move',...goal}));
 assert.equal(tickIndependentSoloHousehold(root,.1),true);
 assert.equal(a.action?.id,'move');
 assert.ok(enqueueAction(root.actionQueues,id,{type:'move',...start}));
 return a;
}
for(const count of [2,4])for(const fault of ['none','quota','noop','after-throw','denied']){
 test('identity-preserving bound submission / '+count+' / '+fault,()=>{
  const {s,st,source}=probeBound(count),live=s.root,ids=activeResidenceIds(live),id=ids.at(-1),peer=ids[0];
  const actor=activePeer(live,peer),action=actor.action,queues=live.actionQueues;
  assert.ok(appendNotification(live,'Diagnostic unsaved notice'));
  const history=live.notificationHistory,rows=history.entries,notice=rows.at(-1),rs=live.recruitmentSystem,by=rs.byResident;
  const before=JSON.stringify(live),previous=st.map.get('bound');
  const expected=ok(probeModule.restoreIndependentCheckpointBytes(ok(probeModule.prepareIndependentCheckpointWrite(live)).bytes)).root;
  apply(expected,id);
  st.arm(fault);const result=s.probeSubmit(live,id);
  assert.equal(st.writes(),1);assert.equal(st.map.get('v1'),source);
  assert.equal(s.root,live);assert.equal(savedResidentActor(live,peer),actor);assert.equal(actor.action,action);
  assert.equal(live.actionQueues,queues);assert.equal(live.notificationHistory,history);assert.equal(history.entries,rows);
  assert.equal(rows.find(x=>x.id===notice.id),notice);assert.equal(live.recruitmentSystem,rs);assert.equal(rs.byResident,by);
  if(fault==='none'){
   ok(result);assert.deepEqual(snapshotIndependentHousehold(live),snapshotIndependentHousehold(expected));
   const bytes=ok(probeModule.prepareIndependentCheckpointWrite(expected)).bytes;
   assert.equal(JSON.parse(st.map.get('bound')).checkpoint,bytes);
   st.arm('none');assert.equal(s.probeSubmit(live,id).ok,false);assert.equal(st.writes(),0);
   let complete=false;
   for(let i=0;i<80;i++){
    assert.equal(tickIndependentSoloHousehold(live,1),true);assert.equal(tickIndependentSoloHousehold(expected,1),true);
    assert.deepEqual(snapshotIndependentHousehold(live),snapshotIndependentHousehold(expected));
    if(!actor.action&&!pendingActions(queues,peer).length){complete=true;break;}
   }
   assert.ok(complete);st.arm('none');ok(s.write());assert.equal(st.writes(),1,'lineage stays writable');
  }else{
   assert.equal(result.ok,false);assert.equal(result.reason,fault==='quota'?'quota':'uncertain-write');
   assert.equal(JSON.stringify(live),before);assert.equal(s.locked,fault!=='quota');assert.equal(s.uncertain,fault!=='quota');
   if(['quota','noop'].includes(fault))assert.equal(st.map.get('bound'),previous);
   else assert.equal(JSON.parse(st.map.get('bound')).checkpoint,ok(probeModule.prepareIndependentCheckpointWrite(expected)).bytes);
   st.arm('none');if(fault==='quota'){ok(s.probeSubmit(live,id));assert.equal(st.writes(),1);}
   else{assert.equal(s.probeSubmit(live,id).ok,false);assert.equal(st.writes(),0);}
  }
 });
}
test('identity-preserving preflight refuses frozen application slot before write',()=>{
 const {s,st}=probeBound(2),live=s.root,previous=st.map.get('bound');
 Object.freeze(live.recruitmentSystem.byResident);
 st.arm('none');const result=s.probeSubmit(live,'alex');
 assert.equal(result.ok,false);assert.equal(result.reason,'nonwritable-target');assert.equal(st.writes(),0);
 assert.equal(st.map.get('bound'),previous);assert.equal(live.recruitmentSystem.byResident.alex,null);
});
test('identity-preserving stale expected root / zero writes',()=>{
 const {s,st}=probeBound(2),live=s.root;
 st.arm('none');assert.equal(s.probeSubmit(copy(live),'alex').ok,false);assert.equal(st.writes(),0);
 assert.equal(live.recruitmentSystem.byResident.alex,null);
});
for(const fault of ['none','quota','noop','after-throw']){
 test('identity-preserving v1 submission / '+fault,()=>{
  const live=fresh(),st=storage(JSON.stringify(live)),previous=st.map.get('v1');
  dirty(live,'mira');const actor=savedResidentActor(live,'mira'),q=live.actionQueues,rs=live.recruitmentSystem,rows=live.notificationHistory.entries,before=JSON.stringify(live);
  const c=copy(live);apply(c,'alex');const adopt=planSubmitPatch(live,c,'alex');
  st.arm(fault);const result=writeV1Save(st,'v1',c);
  if(result.ok)adopt();
  assert.equal(savedResidentActor(live,'mira'),actor);assert.equal(live.actionQueues,q);
  assert.equal(live.recruitmentSystem,rs);assert.equal(live.notificationHistory.entries,rows);
  assert.equal(st.writes(),1);
  if(fault==='none'){ok(result);assert.deepEqual(live,c);assert.equal(st.map.get('v1'),JSON.stringify(c));}
  else{assert.equal(result.ok,false);assert.equal(JSON.stringify(live),before);assert.equal(st.map.get('v1'),fault==='after-throw'?JSON.stringify(c):previous);}
 });
}

/* F1-D: bounded native departure, including cross-resident FIFO cancellation.
 * The pending-shift fixture is constructed from the public schedule and
 * checked by the strict checkpoint reader; no claim about portal UI. */
import {hireCareer} from '../src/career-state.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {requestCareerDeparture} from '../src/career-work.js';
function planDeparturePatch(live,candidate,id){
 const ops=[],shadow=JSON.parse(JSON.stringify(live));
 const set=(obj,key,value)=>{
  const d=Object.getOwnPropertyDescriptor(obj,key);
  if(!d||!Object.hasOwn(d,'value')||!d.writable)throw Error('nonwritable-target');
  ops.push(()=>Object.defineProperty(obj,key,{...d,value}));
 };
 const oldShift=live.careerSystem.byResident[id].currentShift;
 const newShift=candidate.careerSystem.byResident[id].currentShift;
 if(oldShift.phase!=='pending'||newShift.phase!=='departing'||oldShift.id!==newShift.id)throw Error('unexpected-shift');
 shadow.careerSystem.byResident[id].currentShift.phase='departing';
 set(oldShift,'phase','departing');
 for(const [who,rows] of Object.entries(live.actionQueues.byResident)){
  const after=candidate.actionQueues.byResident[who];
  // Only remove social intents involving the departing resident. Retain all
  // other row references, order and sequence numbers, even for idle peers.
  const remaining=rows.filter(x=>!(['social','conversation','branch'].includes(x.type)&&(who===id||x.targetId===id)));
  if(!isDeepStrictEqual(remaining,after))throw Error('unexpected-queue-diff');
  if(remaining.length!==rows.length){
   if(Object.getPrototypeOf(rows)!==Array.prototype||!Object.isExtensible(rows)||
     !Object.getOwnPropertyDescriptor(rows,'length').writable)throw Error('nonwritable-queue');
   for(let i=0;i<rows.length;i++){
    const d=Object.getOwnPropertyDescriptor(rows,String(i));
    if(!d||!Object.hasOwn(d,'value')||!d.writable||!d.configurable)throw Error('nonwritable-queue-row');
   }
   shadow.actionQueues.byResident[who]=after;
   ops.push(()=>{for(let i=0;i<remaining.length;i++)Object.defineProperty(rows,String(i),{value:remaining[i],writable:true,enumerable:true,configurable:true});rows.length=remaining.length;});
  }
  const actor=savedResidentActor(live,who),next=savedResidentActor(candidate,who);
  if(actor.event!==next.event){
   if(who!==id&&remaining.length===rows.length)throw Error('unrelated-event');
   const target=shadow.people?shadow.people[who].actor:who==='alex'?shadow:shadow.otherSim;
   target.event=next.event;set(actor,'event',next.event);
  }
 }
 if(!isDeepStrictEqual(shadow,JSON.parse(JSON.stringify(candidate))))throw Error('unexpected-domain-diff');
 return ()=>{for(const op of ops)op();};
}
const departureTemp=new URL('../src/.hunter-f1-departure-test-only.mjs',import.meta.url);
const departureSource=actual.replace(marker,`   probeDepart(expectedRoot,id){
    if(expectedRoot!==root||!verify()||previous===null)return fail('stale-bound-save');
    const base=prepareIndependentCheckpointWrite(root);
    if(!base.ok)return base;
    const restored=restoreIndependentCheckpointBytes(base.bytes);
    if(!restored.ok)return restored;
    const candidate=restored.root;
    const result=requestCareerDeparture(candidate,id);
    if(!result.ok)return result;
    let adopt;
    try{adopt=planDeparturePatch(root,candidate,id);}catch(e){return fail(e.message);}
    checkpointLineage.set(candidate,checkpointLineage.get(root));
    const proposal=prepareIndependentCheckpointWrite(candidate);
    if(!proposal.ok)return proposal;
    const saved=commitIndependentCheckpoint(adapter,sourceKey,key,source,previous,proposal);
    if(!saved.ok)return failed(saved);
    if(!accept(saved.bytes))return readbackFailure();
    adopt();
    checkpointLineage.set(root,checkpointLineage.get(candidate));
    checkpointLineage.delete(candidate);
    return result;
   },
`+marker);
let departureModule;
try{
 writeFileSync(departureTemp,`import {isDeepStrictEqual} from 'node:util';
import {requestCareerDeparture} from './career-work.js';
`+planDeparturePatch.toString()+'\n'+departureSource,{flag:'wx'});
 departureModule=await import(departureTemp.href);
}finally{unlinkSync(departureTemp);}
function pendingDeparture(root,id,peers){
 root.careerSystem=hireCareer(root.careerSystem,id,'editorial',root.minutes);
 const c=root.careerSystem.byResident[id],p=nextCareerShift(root.calendar,c,root.minutes);
 assert.ok(p&&root.minutes>=p.start-60&&root.minutes<p.start,'pending time window');
 c.currentShift={id:p.id,employmentId:p.employmentId,careerId:p.careerId,start:p.start,end:p.end,hourlyCredits:p.hourlyCredits,
  phase:'pending',warn60:false,warn15:false,departedAt:null,readiness:null,workMode:c.workMode,incident:null};
 const keep=[];
 for(const who of peers){
  assert.ok(enqueueAction(root.actionQueues,who,{type:'conversation',targetId:id,topicId:'daily'}));
  const personal=enqueueAction(root.actionQueues,who,{type:'object',actionId:'fridge'});assert.ok(personal);
  keep.push([who,personal]);
  assert.ok(enqueueAction(root.actionQueues,who,{type:'social',targetId:id,actionId:'talk'}));
 }
 assert.ok(enqueueAction(root.actionQueues,id,{type:'conversation',targetId:peers[0],topicId:'daily'}));
 const personal=enqueueAction(root.actionQueues,id,{type:'object',actionId:'shower'});assert.ok(personal);keep.push([id,personal]);
 return keep;
}
for(const count of [2,4])for(const fault of ['none','quota','noop','after-throw','denied']){
 test('typed bound departure with peer FIFO / '+count+' / '+fault,()=>{
  const f=bound(count,'2026-11-16'),{st,source}=f;
  const s=departureModule.openIndependentStorageSession(st,'v1','bound');assert.equal(s.status,'ready',s.reason);
  const live=s.root,ids=activeResidenceIds(live),id=ids.at(-1),peers=ids.slice(0,-1);
  const active=count===4?activePeer(live,peers[0]):null,activeAction=active?.action;
  const keep=pendingDeparture(live,id,peers),before=JSON.stringify(live),previous=st.map.get('bound');
  const actors=ids.map(who=>savedResidentActor(live,who)),queues=live.actionQueues;
  const arrays=ids.map(who=>queues.byResident[who]),career=live.careerSystem,c=career.byResident[id],shift=c.currentShift;
  const detached=ok(departureModule.restoreIndependentCheckpointBytes(ok(departureModule.prepareIndependentCheckpointWrite(live)).bytes)).root;
  const expected=ok(requestCareerDeparture(detached,id));
  assert.equal(expected.canceledSocial,2*peers.length+1);
  const bytes=ok(departureModule.prepareIndependentCheckpointWrite(detached)).bytes;
  st.arm(fault);const result=s.probeDepart(live,id);
  assert.equal(st.writes(),1);assert.equal(st.map.get('v1'),source);
  assert.equal(s.root,live);assert.equal(live.actionQueues,queues);assert.equal(live.careerSystem,career);assert.equal(career.byResident[id],c);assert.equal(c.currentShift,shift);
  for(let i=0;i<ids.length;i++){assert.equal(savedResidentActor(live,ids[i]),actors[i]);assert.equal(queues.byResident[ids[i]],arrays[i]);}
  for(const [who,row] of keep)assert.equal(queues.byResident[who].find(x=>x.seq===row.seq),row);
  if(active)assert.equal(active.action,activeAction);
  if(fault==='none'){
   assert.deepEqual(result,expected);assert.deepEqual(snapshotIndependentHousehold(live),snapshotIndependentHousehold(detached));
   assert.equal(JSON.parse(st.map.get('bound')).checkpoint,bytes);
   assert.equal(shift.phase,'departing');
   const idle=peers.at(-1);assert.match(savedResidentActor(live,idle).event,/Общение отменено/);
   st.arm('none');assert.equal(s.probeDepart(live,id).ok,false);assert.equal(st.writes(),0);
   for(let i=0;i<8;i++){
    assert.equal(tickIndependentSoloHousehold(live,1),true);assert.equal(tickIndependentSoloHousehold(detached,1),true);
    assert.deepEqual(snapshotIndependentHousehold(live),snapshotIndependentHousehold(detached));
   }
   assert.notEqual(shift.phase,'pending');st.arm('none');ok(s.write());assert.equal(st.writes(),1);
  }else{
   assert.equal(result.ok,false);assert.equal(result.reason,fault==='quota'?'quota':'uncertain-write');
   assert.equal(JSON.stringify(live),before);assert.equal(s.locked,fault!=='quota');assert.equal(s.uncertain,fault!=='quota');
   if(['quota','noop'].includes(fault))assert.equal(st.map.get('bound'),previous);
   else assert.equal(JSON.parse(st.map.get('bound')).checkpoint,bytes);
   st.arm('none');if(fault==='quota'){ok(s.probeDepart(live,id));assert.equal(st.writes(),1);}
   else{assert.equal(s.probeDepart(live,id).ok,false);assert.equal(st.writes(),0);}
  }
 });
}
for(const fault of ['none','quota','noop','after-throw']){
 test('typed v1 departure with peer FIFO / '+fault,()=>{
  const live=fresh('2026-11-16'),st=storage(JSON.stringify(live)),previous=st.map.get('v1');
  const keep=pendingDeparture(live,'alex',['mira']),before=JSON.stringify(live);
  const actor=savedResidentActor(live,'mira'),q=live.actionQueues,rows=q.byResident.mira,shift=live.careerSystem.byResident.alex.currentShift;
  const c=copy(live);ok(requestCareerDeparture(c,'alex'));const adopt=planDeparturePatch(live,c,'alex');
  st.arm(fault);const result=writeV1Save(st,'v1',c);if(result.ok)adopt();
  assert.equal(savedResidentActor(live,'mira'),actor);assert.equal(live.actionQueues,q);assert.equal(q.byResident.mira,rows);assert.equal(live.careerSystem.byResident.alex.currentShift,shift);
  for(const [who,row] of keep)assert.equal(q.byResident[who].find(x=>x.seq===row.seq),row);
  assert.equal(st.writes(),1);
  if(fault==='none'){ok(result);assert.deepEqual(live,c);assert.equal(st.map.get('v1'),JSON.stringify(c));}
  else{assert.equal(result.ok,false);assert.equal(JSON.stringify(live),before);assert.equal(st.map.get('v1'),fault==='after-throw'?JSON.stringify(c):previous);}
 });
}
test('departure preflight rejects frozen peer FIFO without writing',()=>{
 const f=bound(2,'2026-11-16'),s=departureModule.openIndependentStorageSession(f.st,'v1','bound'),live=s.root;
 pendingDeparture(live,'alex',['mira']);const previous=f.st.map.get('bound'),before=JSON.stringify(live);
 Object.freeze(live.actionQueues.byResident.mira);f.st.arm('none');
 const result=s.probeDepart(live,'alex');assert.equal(result.ok,false);assert.equal(result.reason,'nonwritable-queue');
 assert.equal(f.st.writes(),0);assert.equal(f.st.map.get('bound'),previous);assert.equal(JSON.stringify(live),before);
});

/* F1-E: existing checkpoint capability versus actual admitted sessions.
 * The concurrent case is a negative baseline probe, never a request to
 * weaken the reader, cancel activities, or write a partial checkpoint. */
import {startPhoneCall} from '../src/phone-calls.js';
import {queueAddressedSocial,dispatchAddressedSocial} from '../src/resident-social-runtime.js';
import {withPopulation} from '../tests/lp-03-d2-fixture.mjs';
function startSocialPair(root,a,b,others){
 let spot;
 for(let x=14;x<=20&&!spot;x+=.5)for(let z=6;z<=11&&!spot;z+=.5){
  const p={x,z},q={x:x+1.05,z};
  if([p,q].every(v=>isWalkable(v.x,v.z,root.world)&&others.every(who=>{
   const w=savedResidentActor(root,who).position;return Math.hypot(w.x-v.x,w.z-v.z)>1.2;
  }))&&isClearLine(p,q,root.world)&&findPath(p,q,root.world))spot=[p,q];
 }
 assert.ok(spot,'reachable disjoint social pair');
 savedResidentActor(root,a).position=spot[0];savedResidentActor(root,b).position=spot[1];
 assert.ok(queueAddressedSocial(root,a,b,'talk'),'native queue admission');
 assert.equal(dispatchAddressedSocial(root),true,'native social dispatch');
 assert.equal(root.additionalSocial.initiator,a);assert.equal(root.additionalSocial.partner,b);
 return root.additionalSocial;
}
for(const type of ['social','phone']){
 test('bound single live '+type+' allows native save and typed submission',()=>{
  const {s,st,source}=probeBound(4),live=s.root,ids=activeResidenceIds(live),[a,b,c,d]=ids;
  const social=type==='social'?startSocialPair(live,c,d,[a,b]):null;
  if(type==='phone')ok(startPhoneCall(live,a,b));
  const call=live.phoneCalls.active,owner=type==='social'?a:c;
  st.arm('none');ok(s.write());assert.equal(st.writes(),1);
  const expected=ok(probeModule.restoreIndependentCheckpointBytes(ok(probeModule.prepareIndependentCheckpointWrite(live)).bytes)).root;
  apply(expected,owner);
  st.arm('none');ok(s.probeSubmit(live,owner));assert.equal(st.writes(),1);assert.equal(st.map.get('v1'),source);
  assert.equal(live.additionalSocial,social);assert.equal(live.phoneCalls.active,call);
  assert.deepEqual(snapshotIndependentHousehold(live),snapshotIndependentHousehold(expected));
  let finished=false;
  for(let i=0;i<60;i++){
   assert.equal(tickIndependentSoloHousehold(live,1),true);assert.equal(tickIndependentSoloHousehold(expected,1),true);
   assert.deepEqual(snapshotIndependentHousehold(live),snapshotIndependentHousehold(expected));
   if(!live.additionalSocial&&!live.phoneCalls.active){finished=true;break;}
  }
  assert.ok(finished);st.arm('none');ok(s.write());assert.equal(st.writes(),1);
 });
}
for(const order of ['social-first','phone-first']){
 test('bound disjoint concurrent sessions: existing unsupported checkpoint, zero writes / '+order,()=>{
  const {s,st,source}=probeBound(4),live=s.root,[a,b,c,d]=activeResidenceIds(live);
  if(order==='phone-first')ok(startPhoneCall(live,a,b));
  const social=startSocialPair(live,c,d,[a,b]);
  if(order==='social-first')ok(startPhoneCall(live,a,b));
  const call=live.phoneCalls.active,seq=live.socialGraph.nextSeq;
  assert.ok(call&&social);assert.equal(new Set([call.from,call.to,social.initiator,social.partner]).size,4);
  const before=JSON.stringify(live),previous=st.map.get('bound');
  const prepared=prepareIndependentCheckpointWrite(live);
  assert.equal(prepared.ok,false);assert.equal(prepared.reason,'checkpoint-unsupported-session');
  st.arm('none');const ordinary=s.write();assert.equal(ordinary.ok,false);assert.equal(ordinary.reason,prepared.reason);assert.equal(st.writes(),0);
  st.arm('none');const typed=s.probeSubmit(live,a);assert.equal(typed.ok,false);assert.equal(typed.reason,ordinary.reason);assert.equal(st.writes(),0);
  assert.equal(s.root,live);assert.equal(live.additionalSocial,social);assert.equal(live.phoneCalls.active,call);
  assert.equal(JSON.stringify(live),before);assert.equal(st.map.get('bound'),previous);assert.equal(st.map.get('v1'),source);
  assert.equal(s.locked,false);assert.equal(s.uncertain,false);
  let finished=false;
  for(let i=0;i<60;i++){
   assert.equal(tickIndependentSoloHousehold(live,1),true);
   if(!live.additionalSocial&&!live.phoneCalls.active){finished=true;break;}
  }
  assert.ok(finished,'both actual sessions naturally finish');
  assert.equal(live.phoneCalls.receipts.filter(row=>row.id===call.id).length,1);
  assert.equal(live.socialGraph.nextSeq,seq+2,'one receipt per session');
  st.arm('none');ok(s.write());assert.equal(st.writes(),1);
  st.arm('none');ok(s.probeSubmit(live,a));assert.equal(st.writes(),1);
  const reopened=probeModule.openIndependentStorageSession(st,'v1','bound');assert.equal(reopened.status,'ready',reopened.reason);
  assert.equal(reopened.root.phoneCalls.receipts.filter(row=>row.id===call.id).length,1);
  assert.equal(reopened.root.socialGraph.nextSeq,seq+2);
 });
}
test('legacy v1: native writer and bounded adoption retain concurrent session bytes and identities',()=>{
 const live=withPopulation();setHouseholdAutonomy(live,false);live.paused=false;
 const social=startSocialPair(live,'resident_3','resident_4',['alex','mira']);ok(startPhoneCall(live,'alex','mira'));
 const call=live.phoneCalls.active,st=storage(JSON.stringify(live));
 st.arm('none');ok(writeV1Save(st,'v1',live));assert.equal(st.writes(),1);
 const candidate=copy(live);apply(candidate,'alex');const adopt=planSubmitPatch(live,candidate,'alex');
 st.arm('none');ok(writeV1Save(st,'v1',candidate));adopt();
 assert.equal(st.writes(),1);assert.equal(live.additionalSocial,social);assert.equal(live.phoneCalls.active,call);
 assert.deepEqual(live,candidate);assert.equal(st.map.get('v1'),JSON.stringify(candidate));
 const restored=loadHousehold(JSON.parse(st.map.get('v1')));
 assert.deepEqual(restored.additionalSocial,candidate.additionalSocial);
 assert.deepEqual(restored.phoneCalls,candidate.phoneCalls);
 assert.deepEqual(restored.recruitmentSystem,candidate.recruitmentSystem);
});
