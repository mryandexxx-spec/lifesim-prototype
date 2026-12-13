import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync,renameSync} from 'node:fs';
import {deriveCity3ControlledAccess,projectCityOwnerLayouts,projectCity3OrdinarySocialDayRollover} from '../src/city/city3-owner-state.js';
import {restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {advanceHouseholdRuntime} from '../src/household.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {tickIndependentSoloHousehold} from '../src/resident-activity-runtime.js';
import {queueAddressedSocial} from '../src/resident-social-runtime.js';
import {openCity3StorageSession} from '../src/city/persistence-session.js';
import {parseCity3Envelope,prepareCity3CurrentEnvelope} from '../src/city/city3-envelope.js';
import {citySocialLineageFixture,nativeSocialOracle,topology,ok,hash} from './world-04-social-lineage-fixture.mjs';
import {memory,BOUND_KEY} from './world-02-c-storage-fixture.mjs';
import {observeDayStep} from './world-04-social-day-observer.mjs';

const path=process.env.WORLD_BANK_REPORT;
const r={factory:{},history:[],referenceTicks:0,commands:[],operations:[],windows:[]};
function save(){
 if(path){writeFileSync(path+'.tmp',JSON.stringify(r));renameSync(path+'.tmp',path);}
}
const receipts=layout=>Object.values(layout.shared.socialGraph.pairs).flatMap(p=>p.events);
function reference(b){
 const hid=b.cityState.control.householdId,others=b.owners.map(o=>o.address.householdId).sort();
 const order=[hid,...others],layout=b.layouts[hid];
 const access=ok(deriveCity3ControlledAccess(b.cityState,layout,topology));
 const bytes=JSON.stringify({kind:'mob-independent-checkpoint',schema:2,layout});
 const roots={[hid]:ok(restoreIndependentCheckpointBytes(bytes,{spatial:access.spatial})).root};
 for(const f of b.owners)roots[f.address.householdId]=nativeSocialOracle(f);
 const layouts=()=>Object.fromEntries(order.map(id=>[id,snapshotIndependentHousehold(roots[id])]));
 assert.deepEqual(layouts(),b.layouts);assert.equal(order.length,3);
 let seq=b.cityState.systems.socialGraph.nextSeq;
 const snapshots=r.snapshots={};
 for(let round=1;round<=65;round++){
  if(round===2)for(const id of others){
   const [a,z]=Object.keys(b.layouts[id].people);
   const task=queueAddressedSocial(roots[id],a,z,'talk');
   r.commands.push({id,a,z,task});assert.equal(task.seq,1);
  }
  const events={},intervals={};
  for(const id of order){
   const root=roots[id],start=seq;root.socialGraph.nextSeq=start;
   const before=root.minutes;events[id]=[];
   const current=r.inFlight={round,id,start,before,events,intervals};
   if(round>=63)current.prior=snapshotIndependentHousehold(root);
   save();r.referenceTicks++;
   try{
    if(id===hid)events[id]=advanceHouseholdRuntime(root,.3,null,captureNativeEffectOwner(root,topology));
    else assert.equal(tickIndependentSoloHousehold(root,.3,events[id]),true);
   }catch(error){
    current.error=error.stack;
    try{current.observed=snapshotIndependentHousehold(root);}catch(e){current.snapshotError=e.message;}
    try{save();}catch(e){current.saveError=e.message;}
    throw error;
   }
   current.after=root.minutes;current.counter=root.socialGraph.nextSeq;
   if(round>=63)current.observed=snapshotIndependentHousehold(root);
   save();
   assert.equal(root.minutes,before+.3);seq=root.socialGraph.nextSeq;
   intervals[id]={start,end:seq,retainedNewSequences:seq===start?[]:[start]};
  }
  const after=layouts(),minutes=after[hid].clock.minutes;
  const row={round,minutes,events,intervals,seq,hashes:{},sessions:{}};
  r.history.push(row);
  if(round>=63)snapshots[round]=after;
  save();
  for(const id of order){
   const l=after[id];row.hashes[id]=hash(l);
   assert.equal(l.clock.minutes,minutes);
   assert.deepEqual(l.shared.sportsWorld,after[hid].shared.sportsWorld);
   if(id===hid)continue;
   row.sessions[id]=l.shared.additionalSocial;
   const es=receipts(l);
   if(round<64)assert.equal(es.length,0);
   if(round===63){assert.equal(row.sessions[id].phase,'using');assert.equal(row.sessions[id].seq,1);}
   if(round>=64){
    assert.equal(row.sessions[id],null);assert.equal(es.length,1);
    assert.equal(es[0].seq,100+others.indexOf(id));assert.equal(es[0].type,'talk');
    assert.equal(es[0].token,'cas-social:1');
    assert.equal(es[0].at,snapshots[64][id].clock.minutes);
    if(round===65)assert.deepEqual(es,receipts(snapshots[64][id]));
   }
  }
  assert.equal(Math.floor(minutes/1440),round<64?0:1);assert.equal(seq,round<64?100:102);
  delete r.inFlight;row.accepted=true;save();
 }
 return snapshots;
}
test('WORLD-04 two already running talks settle at midnight and stay settled after reopen',async t=>{
 let b,session;
 try{
  b=await citySocialLineageFixture(t,{startMinutes:1421,originCounter:100},update=>{
   Object.assign(r.factory,update);save();
  });
  assert.equal(b.preparationStorage.boundWrites,7);assert.equal(b.preparationStorage.sourceWrites,0);
  assert.equal(b.cityState.clock.minutes,1421);assert.equal(b.cityState.systems.socialGraph.nextSeq,100);
  assert.equal(b.session.retire(),true);
  r.input={source:b.source,selected:b.selected,predecessor:b.predecessor,layouts:b.layouts};save();
  const snapshots=reference(b);save();
  assert.equal(r.referenceTicks,195);assert.equal(r.commands.length,2);
  const pre=ok(projectCityOwnerLayouts(b.selected,JSON.stringify(b.cityState),snapshots[63],topology));
  assert.deepEqual(pre.layouts,snapshots[63]);r.pre=pre;save();
  const candidate=await observeDayStep(()=>projectCity3OrdinarySocialDayRollover(b.selected,pre.bytes,topology),r,save);
  assert.deepEqual(candidate.layouts,snapshots[64]);assert.deepEqual(candidate.eventsByOwner,r.history[63].events);
  assert.deepEqual(candidate.summary.allocationIntervals,r.history[63].intervals);
  const previous=ok(prepareCity3CurrentEnvelope(b.predecessor,pre.bytes,topology));
  assert.deepEqual(previous.parsed.layouts,snapshots[63]);r.previous=previous.bytes;save();
  const storage=memory({source:b.source,bound:previous.bytes});
  for(const round of [64,65]){
   session=openCity3StorageSession(storage,b.options);
   assert.equal(session.status,'ready',session.reason);
   const state=session.state,meta=session.meta,pair=storage.pair();
   assert.deepEqual(state,round===64?pre.state:candidate.state);
   const kind=round===64?'DayRollover':'Step';
   const row={round,pair,kind};r.operations.push(row);save();
   const p=row.prepared=session['prepareSocial'+kind](state);save();ok(p);
   assert.ok(p.preview);assert.equal(session.state,state);assert.equal(session.meta,meta);
   assert.deepEqual(storage.pair(),pair);assert.equal(storage.calls.length,round-64);
   assert.deepEqual(p.summary.allocationIntervals,r.history[round-1].intervals);
   if(round===64)assert.deepEqual(p.summary,candidate.summary);
   const committed=row.commit=session['commitSocial'+kind](p.preview);
   row.after=storage.pair();row.write=storage.calls.at(-1);save();
   assert.equal(ok(committed).writeState,'confirmed');assert.deepEqual(committed.summary,p.summary);
   assert.equal(session.meta.generation,meta.generation+1);
   assert.equal(storage.calls.length,round-63);assert.equal(storage.sourceWrites(),0);
   assert.equal(row.after.source,b.source);assert.deepEqual(row.write,{key:BOUND_KEY,value:row.after.bound});
   row.cold=parseCity3Envelope(row.after.bound,topology);save();ok(row.cold);
   assert.equal(row.cold.source,b.source);assert.equal(row.cold.envelope.recovery.bytes,b.selected);
   assert.deepEqual(row.cold.layouts,snapshots[round]);assert.deepEqual(row.cold.envelope.state,session.state);
   if(round===64)assert.deepEqual(session.state,candidate.state);
   assert.equal(session.state.systems.socialGraph.nextSeq,102);
   assert.ok(session.retire());session=null;
  }
  assert.equal(r.windows.length,1);r.result='DAY_SETTLED';save();
 }catch(e){r.failure=e.stack;try{save();}catch{}throw e;}
 finally{session?.retire();}
});
