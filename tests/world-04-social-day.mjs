import test from 'node:test';
import assert from 'node:assert/strict';
import {Session} from 'node:inspector';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {deriveCity3ControlledAccess,projectCity3OrdinarySocialDayRollover} from '../src/city/city3-owner-state.js';
import {restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {advanceHouseholdRuntime} from '../src/household.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {tickIndependentSoloHousehold} from '../src/resident-activity-runtime.js';
import {queueAddressedSocial} from '../src/resident-social-runtime.js';
import {acquireSaveLease,releaseSaveLease,openCity3StorageSession} from '../src/city/persistence-session.js';
import {parseCity3Envelope} from '../src/city/city3-envelope.js';
import {nativeSocialOracle,topology,ok,copy,hash} from './world-04-social-lineage-fixture.mjs';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';

const read=name=>readFileSync(new URL('./fixtures/world-04-native-social-'+name+'.json',import.meta.url),'utf8');
const late=read('late-recorded');
assert.equal(hash(late),'565de5ba8b7bb4b5d7b8247458eebb79db03849a2146b6587e9975490d5082db');
const {packet:b}=JSON.parse(late),origin=b.state.control.householdId;
const ids=[origin,...Object.keys(b.layouts).filter(id=>id!==origin).sort()];
const bank=process.env.WORLD_BANK??'midnight',path=process.env.WORLD_BANK_REPORT;
const r={bank,records:[],gold:0,writes:0,opens:0,cold:0,windows:[]};
function save(){
 if(path){writeFileSync(path+'.tmp',JSON.stringify(r));renameSync(path+'.tmp',path);}
}
function record(label,value){r.records.push({label,value});save();return value;}
function reference(){
 const l=b.layouts[origin],access=ok(deriveCity3ControlledAccess(b.state,l,topology));
 const bytes=JSON.stringify({kind:'mob-independent-checkpoint',schema:2,layout:l});
 const roots={[origin]:ok(restoreIndependentCheckpointBytes(bytes,{spatial:access.spatial})).root};
 for(const f of b.owners)roots[f.address.householdId]=nativeSocialOracle(f);
 const layouts=()=>Object.fromEntries(ids.map(id=>[id,snapshotIndependentHousehold(roots[id])]));
 assert.equal(ids.length,3);assert.deepEqual(layouts(),b.layouts);
 const seq=b.state.systems.socialGraph.nextSeq;
 function step(){
  const events={},before=layouts();
  for(const id of ids){
   const root=roots[id];root.socialGraph.nextSeq=seq;events[id]=[];r.gold++;
   if(id===origin)events[id]=advanceHouseholdRuntime(root,.3,null,captureNativeEffectOwner(root,topology));
   else assert.equal(tickIndependentSoloHousehold(root,.3,events[id]),true);
   assert.equal(root.socialGraph.nextSeq,seq);
  }
  const after=layouts();record('native',{before,after,events});
  for(const id of ids){
   assert.equal(after[id].clock.minutes,before[id].clock.minutes+.3);
   const shared=after[id].shared;
   assert.equal(shared.kitchen.lastPantryDay,1);
   assert.equal(shared.gardenRoutine.dayIndex,1);assert.equal(shared.poolAutoRoutine.dayIndex,1);
   assert.deepEqual(shared.householdBills,b.layouts[id].shared.householdBills);
   if(id!==origin&&bank==='queued'){
    assert.equal(shared.additionalSocial.seq,1);assert.equal(shared.additionalSocial.actionId,'talk');
    assert.equal(shared.additionalSocial.phase,'walking');
   }
   assert.deepEqual(after[id].shared.sportsWorld,after[origin].shared.sportsWorld);
  }
  return {after,events};
 }
 return {roots,step,layouts};
}
async function measure(fn){
 const profiler=new Session();
 const send=(name,params={})=>new Promise((resolve,reject)=>profiler.post(name,params,(e,x)=>e?reject(e):resolve(x)));
 const row={observed:[]};r.windows.push(row);
 profiler.connect();
 try{
  await send('Profiler.enable');await send('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
  row.value=fn();row.coverage=await send('Profiler.takePreciseCoverage');await send('Profiler.stopPreciseCoverage');
  await send('Profiler.disable');save();
  const targets=JSON.parse(read('phase-targets')).rollover;
  const counts={advanceSportsWorld:1,settleHouseholdSportsTime:1,tickIndependentSoloHousehold:1,
   tickDetachedCompactOrdinarySocialDayRolloverAtClock:2,runDetachedCompactPhases:2};
  assert.deepEqual(targets.map(t=>t.name),Object.keys(counts));
  for(const t of targets){
   const url=new URL('../'+t.file,import.meta.url);
   assert.equal(hash(readFileSync(url,'utf8')),t.sourceSha256);
   const scripts=row.coverage.result.filter(s=>s.url===url.href);assert.equal(scripts.length,1);
   const entries=scripts[0].functions.filter(f=>f.functionName===t.name);assert.equal(entries.length,1,t.name);
   const entry=entries[0].ranges[0];row.observed.push({name:t.name,entry});save();
   assert.deepEqual(entry,{...t.entry,count:counts[t.name]});
  }
  return ok(row.value);
 }finally{profiler.disconnect();}
}
function compare(summary,gold){
 assert.equal(summary.steps,1);assert.equal(summary.minutes,.3);assert.deepEqual(summary.ownerOrder,ids);
 assert.deepEqual(summary.eventCounts,Object.fromEntries(ids.map(id=>[id,gold.events[id].length])));
 for(const id of ids)assert.deepEqual(summary.allocationIntervals[id],{start:100,end:100,retainedNewSequences:[]});
}
async function queued(t,ref){
 const storage=memory({source:b.source,bound:b.predecessor});
 const grant=await acquireSaveLease(lockProvider(),BOUND_KEY);assert.equal(grant.status,'held');
 const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
 function open(){
  r.opens++;const session=openCity3StorageSession(storage,{...topology,key:BOUND_KEY,sourceKey:SOURCE_KEY,lease});
  assert.equal(session.status,'ready',session.reason);return session;
 }
 let s=open();
 assert.deepEqual(s.state,b.state);
 function reject(value,reason){
  record('reject',value);assert.equal(value.ok,false);assert.equal(value.reason,reason);assert.equal(value.writeState,'not-attempted');
 }
 function commit(kind,p,expected){
  const n=storage.calls.length,g=s.meta.generation;
  assert.equal(n,r.writes);assert.ok(p.preview);assert.equal(p.changed,true);
  const c=ok(record(kind,s['commitSocial'+kind](p.preview)));
  assert.equal(c.writeState,'confirmed');assert.deepEqual(c.summary,p.summary);
  assert.equal(s.meta.generation,g+1);assert.equal(storage.calls.length,n+1);
  const pair=record('pair',storage.pair());r.writes++;
  assert.equal(pair.source,b.source);assert.deepEqual(storage.calls[n],{key:BOUND_KEY,value:pair.bound});
  assert.equal(storage.sourceWrites(),0);assert.equal(ok(s.exportBound()).text,pair.bound);
  r.cold++;const cold=ok(record('cold',parseCity3Envelope(pair.bound,topology)));
  assert.equal(cold.source,b.source);assert.equal(cold.envelope.recovery.bytes,b.selected);
  assert.deepEqual(cold.envelope.meta,s.meta);assert.deepEqual(cold.envelope.state,s.state);
  assert.deepEqual(cold.layouts,expected);
  reject(s['commitSocial'+kind](p.preview),'invalid-city3-command-preview');
 }
 try{
  for(const f of b.owners){
   const householdId=f.address.householdId,[initiator,partner]=f.ids;
   const task=queueAddressedSocial(ref.roots[householdId],initiator,partner,'talk');
   assert.equal(task.seq,1);
   const p=ok(record('enqueue',s.prepareSocialEnqueue(s.state,{householdId,initiator,partner,actionId:'talk'})));
   assert.deepEqual(p.summary.task,task);
   commit('Enqueue',p,ref.layouts());
  }
  const old=s.state,meta=s.meta,pair=storage.pair();
  reject(s.prepareSocialStep(old),'city3-social-step-scope');
  reject(s.prepareSocialDayRollover(old,.3),'city3-social-request');
  const gone=ok(record('discard',s.prepareSocialDayRollover(old)));
  assert.equal(s.discardSocialStep(gone.preview),false);
  assert.equal(s.discardSocialDayRollover(gone.preview),true);
  reject(s.commitSocialDayRollover(gone.preview),'invalid-city3-command-preview');
  const gold=ref.step(),p=await measure(()=>s.prepareSocialDayRollover(old));
  compare(p.summary,gold);assert.deepEqual(gone.summary,p.summary);
  reject(s.commitSocialStep(p.preview),'invalid-city3-command-preview');
  assert.equal(s.state,old);assert.equal(s.meta,meta);assert.deepEqual(storage.pair(),pair);
  commit('DayRollover',p,gold.after);
  assert.ok(s.retire());s=open();assert.equal(s.state.clock.minutes,1439.9+.3);
  reject(s.prepareSocialDayRollover(s.state),'city3-social-step-scope');
  const next=ref.step(),step=ok(record('ordinary',s.prepareSocialStep(s.state)));
  compare(step.summary,next);commit('Step',step,next.after);
  assert.equal(storage.calls.length,4);assert.equal(s.state.clock.minutes,1439.9+.3+.3);
 }finally{s.retire();}
}
test('WORLD-04 ordinary social day boundary '+bank,async t=>{
 try{
  const seal=hash(b),ref=reference();
  if(bank==='midnight'){
   const gold=ref.step(),bytes=JSON.stringify(b.state);
   const p=await measure(()=>projectCity3OrdinarySocialDayRollover(b.selected,bytes,topology));
   compare(p.summary,gold);assert.deepEqual(p.layouts,gold.after);assert.deepEqual(p.eventsByOwner,gold.events);
   assert.equal(p.state.clock.minutes,1439.9+.3);assert.equal(p.state.systems.socialGraph.nextSeq,100);
   assert.deepEqual(JSON.parse(p.bytes),p.state);
  }else{
   assert.equal(bank,'queued');await queued(t,ref);
  }
  assert.equal(hash(b),seal);assert.equal(r.windows.length,1);
  assert.deepEqual([r.gold,r.writes,r.opens,r.cold],bank==='midnight'?[3,0,0,0]:[6,4,2,4]);
  r.result='DAY_'+bank;save();
 }catch(e){r.failure=e.stack;save();throw e;}
});
