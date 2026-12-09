import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,chooseResidentAction} from '../src/household.js';
import {activeResidentActor} from '../src/resident-registry.js';
import {enqueueAction} from '../src/action-queue.js';
import {ordinaryPersonalStopAllowed,applyOrdinaryPersonalStop,prepareV1OrdinaryPersonalStop,commitV1OrdinaryPersonalStop,createOrdinaryStopGate,dispatchAdditionalResidentQueues,setIndependentHouseholdControls} from '../src/resident-activity-runtime.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {writeV1Save} from '../src/qsk-09-save-safety.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const seed=()=>{const r=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(r,false);return r;};
const object=actionId=>({type:'object',actionId,targetInstanceId:'home-'+actionId+'-1'});
const event='Действие прервано по команде игрока';
function activeV1(){
 const r=seed();assert.ok(chooseResidentAction(r,'bed',false,'mira','home-bed-1'));
 assert.ok(enqueueAction(r.actionQueues,'alex',object('shower')));
 assert.ok(enqueueAction(r.actionQueues,'mira',object('sofa')));
 return r;
}
function boundFixture(){
 const source=JSON.stringify(seed()),map=new Map([['source',source]]);
 let fault='none',writes=0;
 const adapter={getItem:k=>map.get(k)??null,setItem(k,v){
  assert.equal(k,'bound');writes++;
  if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
  map.set(k,v);if(fault==='after-throw')throw Error('after write');
 }};
 const s=openIndependentStorageSession(adapter,'source','bound');assert.equal(s.status,'ready',s.reason);ok(s.write());
 const r=s.root;assert.ok(setIndependentHouseholdControls(r,{paused:false,autonomy:false}));
 assert.ok(enqueueAction(r.actionQueues,'mira',object('bed')));
 dispatchAdditionalResidentQueues(r);
 assert.equal(activeResidentActor(r,'mira').action?.id,'bed');
 assert.ok(enqueueAction(r.actionQueues,'alex',object('shower')));
 assert.ok(enqueueAction(r.actionQueues,'mira',object('sofa')));
 assert.ok(setIndependentHouseholdControls(r,{paused:true}));ok(s.write());
 return {s,r,map,adapter,source,arm(f){fault=f;writes=0;},writes:()=>writes};
}
test('ordinary personal stop gate rejects wrong view, same-kind replacement, stale actor/root, expiry and replay',()=>{
 const r=activeV1(),m=activeResidentActor(r,'mira');let root=r,id='mira',surface='queue',ready=true,clock=0;
 const g=createOrdinaryStopGate(()=>({root,residentId:id,actor:activeResidentActor(root,id),ready,surface}),()=>clock);
 const take=()=>{const t=g.issue();assert.ok(t);return t;};
 let t=take();m.action.elapsed+=1;assert.equal(ok(g.take(t)).action,m.action);assert.equal(g.take(t).ok,false);
 t=take();surface='profile';assert.equal(g.take(t).ok,false);surface='queue';
 t=take();id='alex';assert.equal(g.take(t).ok,false);id='mira';
 t=take();m.action={...m.action};assert.equal(g.take(t).ok,false);
 t=take();m.action.targetInstanceId='another-bed';assert.equal(g.take(t).ok,false);m.action.targetInstanceId='home-bed-1';
 t=take();g.clear();assert.equal(g.take(t).ok,false);
 t=take();clock=30001;assert.equal(g.take(t).ok,false);
 t=take();root=loadHousehold(copy(r));assert.equal(g.take(t).ok,false);root=r;
 t=take();ready=false;assert.equal(g.take(t).ok,false);assert.equal(g.issue(),null);
});
test('V1 ordinary personal stop is a detached exact owner-only edit; quota and uncertain writes do not publish it',()=>{
 for(const fault of ['none','quota','after-throw']){
  const r=activeV1(),m=activeResidentActor(r,'mira'),a=m.action,old=copy(r),expected=copy(r);
  expected.otherSim.action=null;expected.otherSim.activitySession=null;expected.otherSim.event=event;
  const next=ok(prepareV1OrdinaryPersonalStop(r,'mira',a)).next;
  assert.deepEqual(next,expected);assert.deepEqual(copy(r),old);
  let bytes=JSON.stringify(r),writes=0;
  const storage={getItem:()=>bytes,setItem(k,v){writes++;if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});bytes=v;if(fault==='after-throw')throw Error('after write');}};
  const result=writeV1Save(storage,'source',next);assert.equal(writes,1);
  assert.deepEqual(copy(r),old);assert.equal(result.ok,fault==='none');
  if(fault==='quota'){assert.equal(result.reason,'quota');assert.deepEqual(JSON.parse(bytes),old);}
  else{assert.deepEqual(JSON.parse(bytes),expected);if(fault==='after-throw')assert.equal(result.reason,'uncertain-write');}
  if(result.ok){assert.ok(applyOrdinaryPersonalStop(r,'mira',a));assert.deepEqual(copy(r),expected);assert.equal(applyOrdinaryPersonalStop(r,'mira',a),false);}
 }
});
test('ordinary stop refuses unsupported special actions, other owners, shared sessions and stale identity without effects',()=>{
 const r=activeV1(),m=activeResidentActor(r,'mira'),a=m.action;
 assert.equal(ordinaryPersonalStopAllowed(r,'alex',a),false);
 assert.equal(ordinaryPersonalStopAllowed(r,'resident_999',a),false);
 assert.equal(ordinaryPersonalStopAllowed(r,'mira',{...a}),false);
 for(const id of ['swim','paint','hobby','music','dining','cook','grill','garden']){
  m.action={...a,id};const before=copy(r);assert.equal(applyOrdinaryPersonalStop(r,'mira',m.action),false);assert.deepEqual(copy(r),before);
 }
 m.action=a;r.additionalSocial={initiator:'mira',partner:'alex'};
 const before=copy(r);assert.equal(prepareV1OrdinaryPersonalStop(r,'mira',a).ok,false);assert.deepEqual(copy(r),before);
});
test('actual bound ordinary stop has one durable write, exact owner delta, retry and uncertainty fence',()=>{
 for(const fault of ['none','quota','after-throw']){
  const f=boundFixture(),{s,r,map,adapter}=f,m=activeResidentActor(r,'mira'),a=m.action,old=copy(r),prior=map.get('bound'),expected=copy(r);
  expected.people.mira.actor.action=null;expected.people.mira.actor.activitySession=null;expected.people.mira.actor.event=event;
  f.arm(fault);assert.equal(s.stopOrdinaryPersonalAction(r,'alex',a).ok,false);assert.equal(s.stopOrdinaryPersonalAction(r,'mira',{...a}).ok,false);assert.equal(f.writes(),0);
  const result=s.stopOrdinaryPersonalAction(r,'mira',a);assert.equal(f.writes(),1);
  if(fault==='quota'){
   assert.equal(result.reason,'quota');assert.equal(s.locked,false);assert.deepEqual(copy(r),old);assert.equal(map.get('bound'),prior);
   f.arm('none');ok(s.stopOrdinaryPersonalAction(r,'mira',a));assert.equal(f.writes(),1);assert.deepEqual(copy(r),expected);
  }else if(fault==='after-throw'){
   assert.equal(result.reason,'uncertain-write');assert.equal(s.locked,true);assert.equal(s.uncertain,true);assert.deepEqual(copy(r),old);
   f.arm('none');assert.equal(s.stopOrdinaryPersonalAction(r,'mira',a).ok,false);assert.equal(s.write().ok,false);assert.equal(f.writes(),0);
  }else{ok(result);assert.equal(s.root,r);assert.deepEqual(copy(r),expected);assert.equal(s.stopOrdinaryPersonalAction(r,'mira',a).ok,false);assert.equal(f.writes(),1);}
  const reopened=openIndependentStorageSession(adapter,'source','bound');assert.equal(reopened.status,'ready',reopened.reason);
  assert.deepEqual(copy(reopened.root),expected);assert.equal(map.get('source'),f.source);
 }
});

import {readFileSync} from 'node:fs';
test('native ordinary stop ingress uses both scoped gates and one confirmed persistence operation',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.ok(s.includes("executeOrdinaryStop(queueStopGate,stopToken,'queue')"));
 assert.ok(s.includes("executeOrdinaryStop(profileStopGate,stopToken,'profile')"));
 assert.match(s,/independentStorageSession\.stopOrdinaryPersonalAction\(game,id,action\)/);
 assert.match(s,/result=commitV1OrdinaryPersonalStop\(game,id,action,next=>writeGameCandidate\(next,queueEditWriteToken\),fenceUncertainV1Write\)/);
 assert.match(s,/function fenceUncertainV1Write\(\)\{\s*if\(v1WriteUncertain\)return;\s*v1WriteUncertain=true;markOwnerStorageLocked\(\);showSaveUncertainty\(\);/);
 assert.match(s,/function markOwnerStorageLocked\(\)\{saveStorageLocked=true;queueGate\.clear\(\);clearStopGates\(\);ownerReader\.revoke\(\);\}/);
 assert.match(s,/const canWriteGameSave=\(\)=>bootReadyToSave&&!graphicsRestartRequired&&!saveStorageLocked&&!restoreReloadPending&&saveWriteLease&&!portablePreviewPaused;/);
 assert.match(s,/function clearStopGates\(\)\{queueStopGate\.clear\(\);profileStopGate\.clear\(\);\}/);
});

// Faults are injected only by this test's writer wrapper AFTER real confirmed
// V1 persistence. Production uses the native adoption, not a QA mutation API.
test('confirmed V1 stop fences both false and throwing native live adoption, preserving exact durable candidate',()=>{
 for(const fault of ['none','false','throw','quota']){
  const root=activeV1(),actor=activeResidentActor(root,'mira'),action=actor.action,original=copy(root);
  const desired=ok(prepareV1OrdinaryPersonalStop(root,'mira',action)).next;
  let bytes=JSON.stringify(root),writes=0,locked=false,fences=0,adoptionFaults=0;
  const store={getItem:()=>bytes,setItem(k,v){writes++;if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});bytes=v;}};
  const guardedWrite=next=>locked?{ok:false,reason:'storage-locked'}:writeV1Save(store,'source',next);
  const result=commitV1OrdinaryPersonalStop(root,'mira',action,next=>{
   const saved=guardedWrite(next);
   if(saved.ok&&fault==='false'){actor.action={...action};adoptionFaults++;}
   if(saved.ok&&fault==='throw'){
    Object.defineProperty(actor,'action',{configurable:true,enumerable:true,get:()=>action,set(){adoptionFaults++;throw Error('live adoption fault');}});
   }
   return saved;
  },()=>{fences++;locked=true;});
  assert.equal(writes,1);
  if(fault==='quota'){
   assert.equal(result.reason,'quota');assert.equal(fences,0);assert.equal(adoptionFaults,0);assert.deepEqual(JSON.parse(bytes),original);assert.deepEqual(copy(root),original);
  }else if(fault==='none'){
   ok(result);assert.equal(fences,0);assert.deepEqual(copy(root),desired);assert.deepEqual(JSON.parse(bytes),desired);
  }else{
   assert.equal(result.ok,false);assert.equal(result.reason,'uncertain-write');assert.equal(fences,1);assert.equal(adoptionFaults,1);assert.equal(locked,true);
   assert.deepEqual(copy(root),original);const confirmed=bytes;assert.deepEqual(JSON.parse(confirmed),desired);
   // Both subsequent caller intents share this guarded writer; neither can
   // overwrite the already confirmed candidate from the unchanged live root.
   assert.equal(guardedWrite(root).reason,'storage-locked');
   assert.equal(guardedWrite({...root}).reason,'storage-locked');
   assert.equal(writes,1);assert.equal(bytes,confirmed);
   const reloaded=loadHousehold(JSON.parse(confirmed));
   assert.equal(activeResidentActor(reloaded,'mira').action,null);
   assert.deepEqual(reloaded.actionQueues,desired.actionQueues);
  }
 }
});
