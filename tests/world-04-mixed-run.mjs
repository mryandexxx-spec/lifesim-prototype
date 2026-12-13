import test from 'node:test';
import assert from 'node:assert/strict';
import {Session} from 'node:inspector';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {nativeSocialOracle,ok,copy,hash,topology} from './world-04-social-lineage-fixture.mjs';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {queueAddressedSocial} from '../src/resident-social-runtime.js';
import {enqueueAction} from '../src/action-queue.js';
import {dispatchAdditionalResidentQueues} from '../src/resident-activity-runtime.js';
import {advanceHouseholdRuntime} from '../src/household.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {captureNativeEffectOwner,captureNativeFinanceCursor,scopeNativeFinanceSince} from '../src/city/native-effect-owner.js';
import {parseCity3Envelope,prepareCity3CurrentEnvelope} from '../src/city/city3-envelope.js';
import {projectCityOwnerLayouts,deriveCity3ControlledAccess,projectCity3MixedStep} from '../src/city/city3-owner-state.js';
import {acquireSaveLease,releaseSaveLease,openCity3StorageSession} from '../src/city/persistence-session.js';

const bank=process.env.WORLD_BANK,path=process.env.WORLD_BANK_REPORT;
const data=JSON.parse(readFileSync(process.env.WORLD_MIXED_INPUT,'utf8'));
const {initial:b,packets:{active},roles}=data,origin=b.cityState.control.householdId;
const ids=[origin,...Object.keys(roles).sort()],order=[origin,...Object.keys(roles)];
const r={bank,history:[],gold:0,writes:0,opens:0,records:[]};
function save(){writeFileSync(path+'.tmp',JSON.stringify(r));renameSync(path+'.tmp',path);}
function record(label,value){r.records.push({label,value});save();return value;}
function reference(){
 const l=active.input[origin],access=ok(deriveCity3ControlledAccess(active.made.state,l,topology));
 const bytes=JSON.stringify({kind:'mob-independent-checkpoint',schema:2,layout:l});
 const roots={[origin]:ok(restoreIndependentCheckpointBytes(bytes,{spatial:access.spatial})).root};
 const addresses={};
 for(const f of b.owners){
  const id=f.address.householdId;addresses[id]=f.address;
  roots[id]=nativeSocialOracle(f);
 }
 // Bootstrap only from the actual quiescent roots. Rebuild the saved
 // active input through the original commands, with no simulation ticks.
 const employed=roots[ids[1]],social=roots[ids[2]],care=roots[ids[3]];
 employed.careerSystem.nextEmploymentId=b.cityState.registry.allocators.nextEmploymentId;
 const offer=ok(record('offer',acceptCareerOffer(employed,'resident_5','editorial')));
 assert.deepEqual(offer,data.offer);employed.careerSystem=offer.careerSystem;
 assert.deepEqual(record('invite',queueAddressedSocial(social,'resident_3','resident_4','talk')),data.invite);
 assert.deepEqual(record('task',enqueueAction(care.actionQueues,'resident_6',
  {type:'object',actionId:'shower',targetInstanceId:'compact-shower-1'})),data.task);
 assert.deepEqual(record('dispatch',dispatchAdditionalResidentQueues(care)),data.dispatch);
 const layouts=()=>Object.fromEntries(ids.map(id=>[id,snapshotIndependentHousehold(roots[id])]));
 assert.deepEqual(order,ids);assert.deepEqual(Object.values(roles),['career','social','care']);
 assert.deepEqual(record('initial reference',layouts()),active.input);
 let seq=100;
 function step(last=3){
  const row={seq,events:{},hashes:{}};r.history.push(row);
  for(const id of ids.slice(0,last+1)){
   const root=roots[id];root.socialGraph.nextSeq=seq;
   row.inFlight=id;save();r.gold++;
   const cursor=roles[id]==='career'?captureNativeFinanceCursor(root):null;
   row.events[id]=id===origin?advanceHouseholdRuntime(root,.3,null,captureNativeEffectOwner(root,topology)):advanceHouseholdRuntime(root,.3);
   if(cursor)scopeNativeFinanceSince(root,cursor,{cityId:topology.catalog.cityId,...addresses[id]});
   seq=root.socialGraph.nextSeq;row.hashes[id]=hash(snapshotIndependentHousehold(root));delete row.inFlight;save();
  }
  row.next=seq;save();
  return {layouts:layouts(),events:row.events};
 }
 return {step,layouts,exhaust(){seq=1e9;for(const id of ids)roots[id].socialGraph.nextSeq=seq;}};
}
async function measure(fn){
 const profiler=new Session();
 const send=(name,params={})=>new Promise((resolve,reject)=>profiler.post(name,params,(e,x)=>e?reject(e):resolve(x)));
 profiler.connect();
 try{
  await send('Profiler.enable');await send('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
  r.candidate=fn();r.coverage=await send('Profiler.takePreciseCoverage');await send('Profiler.stopPreciseCoverage');
  await send('Profiler.disable');save();
  const targets=JSON.parse(readFileSync(new URL('./fixtures/world-04-native-social-phase-targets.json',import.meta.url),'utf8')).mixed;
  const counts={advanceSportsWorld:1,settleHouseholdSportsTime:1,tickIndependentSoloHousehold:1,
   tickDetachedCompactOrdinarySocialAtClock:1,runDetachedCompactPhases:3,tickDetachedCompactCareAtClock:1,tickDetachedCompactCareerAtClock:1};
  assert.deepEqual(targets.map(t=>t.name),Object.keys(counts));r.observed=[];
  for(const t of targets){
   const url=new URL('../'+t.file,import.meta.url);
   assert.equal(hash(readFileSync(url,'utf8')),t.sourceSha256);
   const scripts=r.coverage.result.filter(s=>s.url===url.href);assert.equal(scripts.length,1);
   const entries=scripts[0].functions.filter(f=>f.functionName===t.name);assert.equal(entries.length,1,t.name);
   const entry=entries[0].ranges[0];r.observed.push({name:t.name,entry});save();
   assert.deepEqual(entry,{...t.entry,count:counts[t.name]});
  }
  return ok(r.candidate);
 }finally{profiler.disconnect();}
}
async function selected(t,initial){
 const storage=memory({source:b.source,bound:initial}),grant=await acquireSaveLease(lockProvider(),BOUND_KEY);
 assert.equal(grant.status,'held');const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
 const open=()=>{
  r.opens++;const s=openCity3StorageSession(storage,{...topology,key:BOUND_KEY,sourceKey:SOURCE_KEY,lease});
  assert.equal(s.status,'ready',s.reason);return s;
 };
 return {storage,open};
}
function reject(x,reason){
 record(reason,x);assert.equal(x.ok,false);assert.equal(x.reason,reason);assert.equal(x.writeState,'not-attempted');
}
async function parity(t,ref){
 const gold=record('gold',ref.step());
 const p=await measure(()=>projectCity3MixedStep(b.selected,active.made.bytes,topology));
 assert.deepEqual(p.layouts,gold.layouts);assert.deepEqual(p.eventsByOwner,gold.events);
 assert.deepEqual(p.summary.domains,roles);assert.deepEqual(p.summary.ownerOrder,ids);
 assert.equal(p.state.systems.socialGraph.nextSeq,100);
 assert.equal(p.layouts[ids[2]].shared.additionalSocial.phase,'walking');
 assert.equal(p.layouts[ids[3]].people.resident_6.actor.action.id,'shower');
 assert.equal(p.layouts[ids[1]].shared.careerSystem.byResident.resident_5.currentShift,null);
 const {storage,open}=await selected(t,active.bound);
 for(let i=0;i<2;i++){
  const s=open();
  try{
   const state=s.state,meta=s.meta,pair=storage.pair();
   assert.deepEqual(state,i?p.state:active.made.state);
   if(!i){
    reject(s.prepareMixedStep(state,.3),'city3-social-request');
    reject(s.prepareMixedStep(copy(state)),'stale-city3-state');
    const gone=ok(record('discard',s.prepareMixedStep(state)));
    assert.equal(s.discardSocialStep(gone.preview),false);assert.equal(s.discardMixedStep(gone.preview),true);
    reject(s.commitMixedStep(gone.preview),'invalid-city3-command-preview');
   }
   const expected=i?record('gold-next',ref.step()):gold;
   const proposal=ok(record('prepare',s.prepareMixedStep(state)));
   assert.deepEqual(proposal.summary.domains,roles);
   if(!i)assert.deepEqual(proposal.summary,p.summary);
   assert.deepEqual(proposal.summary.eventCounts,Object.fromEntries(ids.map(id=>[id,expected.events[id].length])));
   reject(s.commitSocialStep(proposal.preview),'invalid-city3-command-preview');
   assert.equal(s.state,state);assert.equal(s.meta,meta);assert.deepEqual(storage.pair(),pair);
   assert.equal(storage.calls.length,i);
   const c=ok(record('commit',s.commitMixedStep(proposal.preview)));
   const after=record('pair',storage.pair());
   assert.equal(c.writeState,'confirmed');assert.deepEqual(c.summary,proposal.summary);
   assert.equal(s.meta.generation,meta.generation+1);assert.equal(after.source,b.source);
   assert.equal(storage.calls.length,++r.writes);assert.deepEqual(record('write',storage.calls[i]),{key:BOUND_KEY,value:after.bound});
   const parsed=ok(record('cold',parseCity3Envelope(after.bound,topology)));
   assert.equal(parsed.source,b.source);assert.equal(parsed.envelope.recovery.bytes,b.selected);
   assert.deepEqual(parsed.layouts,expected.layouts);assert.deepEqual(parsed.envelope.state,s.state);
   assert.deepEqual(s.state.registry.characterLibrary,b.cityState.registry.characterLibrary);
   assert.equal(s.state.systems.socialGraph.nextSeq,100);
   reject(s.commitMixedStep(proposal.preview),'invalid-city3-command-preview');
  }finally{s.retire();}
 }
 assert.equal(storage.sourceWrites(),0);assert.deepEqual([r.gold,r.opens,r.writes],[8,2,2]);
}
async function exhaustion(t,ref){
 // Queue already exists at round 1. No time, actor, or conversation edit.
 for(let round=1;round<=62;round++)ref.step();
 const natural=record('using',ref.layouts());
 assert.equal(natural[ids[2]].shared.additionalSocial.phase,'using');
 assert.equal(r.history.at(-1).next,100);
 // Disclosed allocator-only boundary, no fictional receipts.
 ref.exhaust();const before=record('seeded',ref.layouts());
 const pre=ok(record('pre',projectCityOwnerLayouts(b.selected,active.made.bytes,before,topology)));
 assert.deepEqual(pre.layouts,before);
 const envelope=ok(record('selected',prepareCity3CurrentEnvelope(active.bound,pre.bytes,topology)));
 const {storage,open}=await selected(t,envelope.bytes),s=open();
 try{
  const state=s.state,meta=s.meta,pair=storage.pair();
  const actual=record('exhaustion',s.prepareMixedStep(state));
  assert.equal(actual.ok,false);assert.equal(actual.reason,'checkpoint-invalid-socialGraph');
  assert.equal(actual.preview,undefined);assert.equal(actual.writeState,'not-attempted');
  assert.equal(actual.phase.householdId,ids[2]);assert.equal(actual.phase.eventsCompleteness,'native-phase-returned');
  const expected=record('reference through failing owner',ref.step(2));
  assert.deepEqual(Object.keys(actual.phase.completed.layouts),ids.slice(0,2));
  for(const id of ids.slice(0,2)){
   assert.deepEqual(actual.phase.completed.layouts[id],expected.layouts[id]);
   assert.deepEqual(actual.phase.completed.eventsByOwner[id],expected.events[id]);
  }
  assert.deepEqual(actual.phase.prior,before[ids[2]]);
  assert.deepEqual(actual.phase.observed,expected.layouts[ids[2]]);
  assert.deepEqual(actual.phase.events,expected.events[ids[2]]);
  assert.equal(expected.layouts[ids[2]].shared.socialGraph.nextSeq,1e9+1);
  assert.deepEqual(expected.layouts[ids[3]],before[ids[3]]);
  assert.equal(s.state,state);assert.equal(s.meta,meta);assert.deepEqual(storage.pair(),pair);
  assert.equal(storage.calls.length,0);assert.equal(ok(s.exportBound()).text,pair.bound);
  assert.deepEqual([r.gold,r.opens,r.writes],[251,1,0]);
 }finally{s.retire();}
}
test('WORLD-04 mixed owners '+bank,async t=>{
 try{
  assert.equal(hash(active.bound),active.seal);const seal=hash(data);
  const ref=reference();
  if(bank==='parity')await parity(t,ref);
  else{assert.equal(bank,'exhaustion');await exhaustion(t,ref);}
  assert.equal(hash(data),seal);r.result='MIXED_'+bank;save();
 }catch(e){r.failure=e.stack;save();throw e;}
});
