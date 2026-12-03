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
const fresh=()=>{const r=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(r,false);return r;};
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
function bound(count=2){
 const source=JSON.stringify(fresh()),st=storage(source);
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
