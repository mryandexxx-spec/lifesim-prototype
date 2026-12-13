import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {beginAggregateZeroObservation} from './world-04-zero-phase-observer.mjs';

test('WORLD-04 reject unsupported final mixed owner before any household advances',async t=>{
 const packet=JSON.parse(readFileSync(process.env.WORLD_MIXED_INPUT,'utf8'));
 const {initial:b,packets:{active,pending}}=packet,path=process.env.WORLD_BANK_REPORT;
 const r={cases:[]},observer=await beginAggregateZeroObservation('mixed');r.observer=observer.evidence;
 function save(){writeFileSync(path+'.tmp',JSON.stringify(r));renameSync(path+'.tmp',path);}
 function reject(label,value,reason){
  r.cases.push({label,value});save();
  assert.equal(value.ok,false);assert.equal(value.reason,reason);
  assert.equal(value.preview,undefined);assert.equal(value.phase,undefined);
 }
 try{
  const owner=await import('../src/city/city3-owner-state.js');
  const storageApi=await import('../src/city/persistence-session.js');
  const {topology,ok,copy,hash}=await import('./world-04-social-lineage-fixture.mjs');
  const {memory,lockProvider,SOURCE_KEY,BOUND_KEY}=await import('./world-02-c-storage-fixture.mjs');
  await observer.compile();save();
  assert.equal(hash(pending.bound),pending.seal);
  const grant=await storageApi.acquireSaveLease(lockProvider(),BOUND_KEY);assert.equal(grant.status,'held');
  const lease=grant.lease;t.after(()=>storageApi.releaseSaveLease(lease));
  const pair={source:b.source,bound:pending.bound},storage=memory(pair);
  const session=storageApi.openCity3StorageSession(storage,{...topology,key:BOUND_KEY,sourceKey:SOURCE_KEY,lease});
  assert.equal(session.status,'ready',session.reason);
  try{
   const state=session.state,meta=session.meta;assert.deepEqual(state,pending.made.state);
   const bad=session.prepareMixedStep(state);
   reject('last owner pending shower',bad,'checkpoint-mixed-scope');
   assert.equal(bad.writeState,'not-attempted');
   assert.equal(session.state,state);assert.equal(session.meta,meta);assert.deepEqual(storage.pair(),pair);
   assert.equal(storage.calls.length,0);r.storage={pair,calls:storage.calls};save();
  }finally{session.retire();}
  const career=Object.keys(packet.roles).find(id=>packet.roles[id]==='career');
  const layouts=copy(active.input);
  // Synthetic counter gap only, no event or history backfill.
  layouts[career].shared.socialGraph.nextSeq=2;
  const floor=ok(owner.projectCityOwnerLayouts(b.selected,active.made.bytes,layouts,topology));
  r.floor=floor;save();assert.deepEqual(floor.layouts,layouts);
  reject('pre-origin worker',owner.projectCity3MixedStep(b.selected,floor.bytes,topology),'city3-social-origin-floor');
  const checked=ok(owner.restoreCityOwnerState(b.selected,active.made.bytes,topology));
  const address=b.owners.find(x=>x.address.householdId===career).address;
  const policy=ok(owner.captureCity3CareerPolicy(checked,address));
  assert.equal(ok(owner.readCity3CareerPolicy(checked,policy.policy)).summary.disposition,'protected');
  reject('copy',owner.readCity3CareerPolicy(checked,{...policy.policy}),'city3-career-policy-stale');
  const fresh=ok(owner.restoreCityOwnerState(b.selected,active.made.bytes,topology));
  reject('new authority',owner.readCity3CareerPolicy(fresh,policy.policy),'city3-career-policy-stale');
  await observer.finish();assert.equal(r.observer.observed.length,7);
  r.result='MIXED_GUARDS';save();
 }catch(e){r.failure=e.stack;await observer.failureSnapshot();save();throw e;}
 finally{await observer.close();save();}
});
