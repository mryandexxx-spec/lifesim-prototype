import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {openIndependentStorageSession,restoreIndependentCheckpointBytes,prepareIndependentCheckpointWrite} from '../src/independent-migration-stage.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {parseCityEnvelope,readCitySourceFence} from '../src/city/persisted-state.js';
import {prepareCity3InitialEnvelope,parseCity3InitialEnvelope} from '../src/city/city3-envelope.js';
import {acquireSaveLease,releaseSaveLease,saveLeaseGeneration,captureCityMigration,prepareCityMigration,commitCityMigration,
 captureCity3InitialMigration,prepareCity3InitialMigration,commitCity3InitialMigration,captureRecovery,readPortableCityBackup} from '../src/city/persistence-session.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {captureEconomyIntent} from '../src/city/economy-owner.js';
import {enqueueAction} from '../src/action-queue.js';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY,copy,ok} from './world-02-c-storage-fixture.mjs';

const top=ok(createNeighborhoodTopology());
const options=(lease,root)=>({...top,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease,expectedRuntimeRoot:root});
const reject=(result,reason)=>{assert.equal(result.ok,false);if(reason)assert.equal(result.reason,reason);return result;};
async function setup(t,{paid=false}={}){
 const root=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(root,false);
 const source=JSON.stringify(root),storage=memory({source,bound:null}),locks=lockProvider();
 const grant=await acquireSaveLease(locks,BOUND_KEY);assert.equal(grant.status,'held');const lease=grant.lease;
 t.after(()=>releaseSaveLease(lease));
 const native=openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY);assert.equal(native.status,'ready',native.reason);
 const cap=ok(captureCityMigration(storage,options(lease,native.root))).capture;
 ok(commitCityMigration(ok(prepareCityMigration(cap)).proposal,{expectedRuntimeRoot:native.root}));
 const old=openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY,{...top,lease});
 assert.equal(old.status,'ready',old.reason);
 if(paid){
  const r=old.root,owner=captureNativeEffectOwner(r,top);
  ok(old.checkoutEconomy(r,captureEconomyIntent(r,'alex',top.mapping,{type:'home',itemId:'legacy.plant'},owner),top.mapping));
  assert.ok(enqueueAction(old.root.actionQueues,'mira',{type:'object',actionId:'sofa'}));ok(old.write());
 }
 const prior=storage.pair(),layout=copy(snapshotIndependentHousehold(old.root)),generation=saveLeaseGeneration(lease);
 storage.arm();
 return {storage,locks,lease,old,prior,layout,generation,
  capture:()=>ok(captureCity3InitialMigration(storage,options(lease,old.root))).capture};
}
const prepare=f=>ok(prepareCity3InitialMigration(f.capture())).proposal;
const commit=(f,p)=>commitCity3InitialMigration(p,{expectedRuntimeRoot:f.old.root});
const samePrior=f=>{assert.deepEqual(f.storage.pair(),f.prior);assert.equal(f.storage.sourceWrites(),0);};

test('WORLD-04 B2a strict initial envelope preserves exact selected City2, lineage, native state and paid effects',async t=>{
 const f=await setup(t,{paid:true}),p=prepare(f),before=ok(parseCityEnvelope(f.prior.bound,top.catalog,top.mapping,undefined,top.spatial));
 const raw=ok(parseCity3InitialEnvelope(p.bytes,top));
 assert.equal(raw.envelope.schema,3);assert.equal(raw.envelope.recovery.kind,'city2-selected');
 assert.equal(raw.envelope.recovery.bytes,f.prior.bound);assert.deepEqual(raw.envelope.binding,before.envelope.binding);
 assert.deepEqual(raw.envelope.meta,{...before.envelope.meta,generation:before.envelope.meta.generation+1});
 assert.deepEqual(raw.envelope.sourceFence,before.envelope.sourceFence);
 assert.equal(raw.source,ok(readCitySourceFence(before.envelope)).source);
 assert.deepEqual(raw.layout,f.layout);assert.deepEqual(raw.layout.shared.homeMarket,before.layout.shared.homeMarket);
 assert.deepEqual(raw.layout.shared.actionQueues,before.layout.shared.actionQueues);
 assert.equal(ok(prepareCity3InitialEnvelope(f.prior.bound,top)).bytes,p.bytes);
 samePrior(f);assert.equal(f.storage.boundWrites(),0);
 const result=ok(commit(f,p));assert.equal(result.writeState,'confirmed');assert.equal(result.activationPending,true);
 assert.equal(f.storage.pair().bound,p.bytes);assert.equal(f.storage.pair().source,f.prior.source);
 assert.equal(f.storage.boundWrites(),1);assert.equal(f.storage.sourceWrites(),0);
 assert.equal(saveLeaseGeneration(f.lease),f.generation+1);
 assert.equal(f.old.verify(),false);assert.equal(f.old.write().ok,false);assert.equal(f.storage.boundWrites(),1);
 reject(commit(f,p),'invalid-city3-proposal');
 // Existing installed reader refuses future version rather than using V1.
 assert.equal(openIndependentStorageSession(f.storage,SOURCE_KEY,BOUND_KEY,{...top,lease:f.lease}).status,'locked');
 assert.equal(readPortableCityBackup(p.bytes,top).ok,false);
 assert.equal(parseCityEnvelope(p.bytes,top.catalog,top.mapping,undefined,top.spatial).ok,false);
 assert.equal(f.storage.boundWrites(),1);
});
test('WORLD-04 B2a initial parser refuses changed recovery, binding, meta, fence and native image',async t=>{
 const f=await setup(t),p=prepare(f),original=JSON.parse(p.bytes),hid=top.mapping.householdId;
 for(const edit of [
  x=>{x.schema=4;},x=>{x.extra=true;},x=>{x.meta.generation+=1;},x=>{x.meta.epoch='0'.repeat(32);},
  x=>{x.meta.lineageId='1'.repeat(32);},x=>{x.binding.catalog.revision++;},
  x=>{x.sourceFence={kind:'missing'};},x=>{x.recovery.kind='native-v1';},
  x=>{x.recovery.bytes=p.bytes;},x=>{x.state.households[hid].domains.shop.credits+=1;},
  x=>{x.state.registry.identityHistoryOwner.alex='foreign';},x=>{delete x.state.people.mira;}
 ]){
  const bad=copy(original);edit(bad);reject(parseCity3InitialEnvelope(JSON.stringify(bad),top));
 }
 reject(prepareCity3InitialEnvelope(p.bytes,top));reject(prepareCity3InitialEnvelope(f.prior.source,top));
 reject(parseCity3InitialEnvelope(p.bytes,{...top,mapping:{...top.mapping,lotId:'sage-cottage'}}));
 samePrior(f);assert.equal(f.storage.boundWrites(),0);
});
test('WORLD-04 B2a capture/proposal single-use, foreign root, stale runtime and lease refusal before write',async t=>{
 const f=await setup(t);
 const cap=f.capture(),p=ok(prepareCity3InitialMigration(cap)).proposal;
 reject(prepareCity3InitialMigration(cap),'invalid-city3-capture');
 reject(prepareCity3InitialMigration({...cap}),'invalid-city3-capture');
 reject(commit(f,{...p}),'invalid-city3-proposal');
 const foreign=ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(f.old.root)).bytes,{spatial:top.spatial})).root;
 reject(commitCity3InitialMigration(p,{expectedRuntimeRoot:foreign}),'stale-city3-runtime');
 reject(commit(f,p),'invalid-city3-proposal');
 const stale=prepare(f),r=f.old.root,at=r.minutes;r.minutes=at+.3;
 reject(commit(f,stale),'stale-city3-runtime');r.minutes=at;
 const late=prepare(f);releaseSaveLease(f.lease);
 reject(commit(f,late),'lease-retired');
 samePrior(f);assert.equal(f.storage.boundWrites(),0);
});
test('WORLD-04 B2a selected predecessor/source fork are checked before write, no legacy fallback',async t=>{
 const f=await setup(t),p=prepare(f);
 f.storage.values.set(SOURCE_KEY,f.prior.source+' ');
 const current=f.storage.pair();
 reject(commit(f,p),'stale-predecessor');assert.deepEqual(f.storage.pair(),current);assert.equal(f.storage.boundWrites(),0);
 reject(captureCity3InitialMigration(f.storage,options(f.lease,f.old.root)),'city3-source-fork');
 f.storage.values.set(SOURCE_KEY,f.prior.source);f.storage.values.set(BOUND_KEY,'{broken');
 reject(captureCity3InitialMigration(f.storage,options(f.lease,f.old.root)),'city3-selected-city2-required');
 f.storage.values.delete(BOUND_KEY);
 reject(captureCity3InitialMigration(f.storage,options(f.lease,f.old.root)),'city3-selected-city2-required');
 assert.equal(f.storage.boundWrites(),0);assert.equal(f.storage.sourceWrites(),0);
});
test('WORLD-04 B2a known quota refusal preserves old bytes and permits a fresh prepared retry',async t=>{
 const f=await setup(t),p=prepare(f);f.storage.arm('quota');
 const refused=reject(commit(f,p),'quota');assert.equal(refused.writeState,'unchanged');samePrior(f);
 assert.equal(saveLeaseGeneration(f.lease),f.generation);assert.equal(f.old.verify(),true);
 reject(commit(f,p),'invalid-city3-proposal');
 f.storage.arm();ok(commit(f,prepare(f)));
 assert.equal(f.storage.sourceWrites(),0);assert.equal(f.storage.boundWrites(),1);
});
test('WORLD-04 B2a uncertain write retains actual attempted and previous bytes in existing recovery witness',async t=>{
 const f=await setup(t),p=prepare(f);f.storage.arm('after-throw');
 const failed=reject(commit(f,p),'uncertain-write');
 assert.equal(failed.writeState,'uncertain');assert.equal(failed.recoveryRequired,true);assert.ok(failed.witness);
 assert.equal(f.storage.pair().bound,p.bytes);assert.equal(f.storage.pair().source,f.prior.source);
 assert.equal(saveLeaseGeneration(f.lease),f.generation+1);assert.equal(f.old.verify(),false);
 const recovery=ok(captureRecovery(f.storage,{...top,sourceKey:SOURCE_KEY,key:BOUND_KEY,witness:failed.witness}));
 const raw=JSON.parse(recovery.text);
 assert.equal(raw.witness.before.bound.bytes,f.prior.bound);
 assert.equal(raw.witness.before.source.bytes,f.prior.source);
 assert.equal(raw.witness.attemptedBoundBytes,p.bytes);
 assert.equal(raw.observations[0].bound.bytes,p.bytes);
 // Raw evidence is exported; schema3 is not yet a playable recovery branch.
 assert.equal(recovery.summary.reason,'unsupported-or-damaged-bound');
 assert.equal(f.storage.boundWrites(),1);assert.equal(f.storage.sourceWrites(),0);
 reject(commit(f,p),'invalid-city3-proposal');
});
