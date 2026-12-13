import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {beginAggregateZeroObservation} from './world-04-zero-phase-observer.mjs';
let restoreCityOwnerState,projectCityOwnerLayouts,projectCity3OrdinarySocialStep,deriveCity3ControlledAccess,qualifyCity3OrdinarySocialPredecessor,
 restoreIndependentCheckpointBytes,snapshotIndependentHousehold,applySocialEvent,parseCity3Envelope,citySocialLineageFixture,topology;

const copy=x=>JSON.parse(JSON.stringify(x)),hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const recordedText=readFileSync(new URL('./fixtures/world-04-social-lineage-recorded.json',import.meta.url),'utf8'),recorded=JSON.parse(recordedText);
const defaultText=readFileSync(new URL('./fixtures/world-04-native-social-default-recorded.json',import.meta.url),'utf8'),defaultData=JSON.parse(defaultText);
const report={qualification:'N0G_REVISED_AGGREGATE_ZERO_ONLY',nativeQuanta:null,candidateCalls:0,explicitCityFacades:0,explicitEnvelopeParses:0,
 accessDerivations:0,predecessorQualifiers:0,explicitNativeCheckpointReads:0,directGraphIssues:0,fixtures:[],cases:[]};
const save=()=>{if(process.env.WORLD_N0G_RECEIPTS)writeFileSync(process.env.WORLD_N0G_RECEIPTS,JSON.stringify(report,null,2));};
function city(fn){report.explicitCityFacades++;return fn();}
function pauseLayouts(input,paused=true){
 const layouts=copy(input);
 for(const l of Object.values(layouts)){
  l.clock.paused=paused;
  for(const [id,clock] of Object.entries(l.runtimeClockByResident??{}))
   if(Object.hasOwn(l.people,id)&&l.linksByResident[id]?.dwellingId===l.activeDwellingId)clock.paused=paused;
 }
 return layouts;
}
test('WORLD-04 N0g recorded default and genuine late inputs enforce scope floor pause midnight with aggregate zero phases',async t=>{
 const fixtures=[],retired=new Set();let observer=null;
 async function candidate(label,selected,bytes,preflight={}){
  const row={label,selectedBytes:selected,inputBytes:bytes,inputHash:hash(bytes),...preflight};report.cases.push(row);save();
  report.candidateCalls++;row.result=city(()=>projectCity3OrdinarySocialStep(selected,bytes,topology));save();
  assert.equal(hash(bytes),row.inputHash);return row;
 }
 async function build(options){
  const f=await citySocialLineageFixture(t,options);fixtures.push(f);
  const packet={options,source:f.source,selected:f.selected,predecessor:f.predecessor,state:f.cityState,layouts:f.layouts,
   owners:f.owners,ids:f.ids,preparationStorage:f.preparationStorage};report.fixtures.push(packet);save();
  assert.equal(packet.ids.length,5);assert.equal(packet.preparationStorage.boundWrites,7);assert.equal(packet.preparationStorage.sourceWrites,0);
  assert.equal(packet.preparationStorage.calls.length,7);return f;
 }
 async function control(label,selected,state,layout,spatial){
  report.explicitNativeCheckpointReads++;
  let native=restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:2,layout}),{spatial});
  const nativePreflight=native.ok?{ok:true,layout:snapshotIndependentHousehold(native.root)}:native;
  if(native.ok)assert.deepEqual(nativePreflight.layout,layout);native=null;
  const bytes=JSON.stringify(state),current=city(()=>restoreCityOwnerState(selected,bytes,topology));
  const row=await candidate(label,selected,bytes,{nativeInputLayout:layout,nativePreflight,currentPreflight:current});save();
  assert.equal(row.result.ok,false);
  if(current.ok){assert.equal(nativePreflight.ok,true);assert.equal(row.result.reason,'city3-social-step-scope');row.rejectionStage='ordinary-host-scope';}
  else{assert.equal(row.result.reason,current.reason);row.rejectionStage=nativePreflight.ok?'city3-structural-preflight':'native-preflight';}
  row.accepted=true;save();return row;
 }
 try{
  assert.equal(hash(recordedText),'3daad7a749965b72d11f2677e85a42ac1526ed2fe2421e0145ee8008619e00f3');
  assert.equal(hash(defaultText),'8b19c23346576979d4a33fcfc782a25466cf6365a30f283c4b0883017383da59');
  report.recordedDefault=defaultData;save();
  observer=await beginAggregateZeroObservation();report.observer=observer.evidence;save();
  const owner=await import('../src/city/city3-owner-state.js'),stage=await import('../src/independent-migration-stage.js'),registry=await import('../src/resident-registry.js'),
   graph=await import('../src/social-graph.js'),envelope=await import('../src/city/city3-envelope.js'),fixture=await import('./world-04-social-lineage-fixture.mjs');
  ({restoreCityOwnerState,projectCityOwnerLayouts,projectCity3OrdinarySocialStep,deriveCity3ControlledAccess,qualifyCity3OrdinarySocialPredecessor}=owner);
  ({restoreIndependentCheckpointBytes}=stage);({snapshotIndependentHousehold}=registry);({applySocialEvent}=graph);({parseCity3Envelope}=envelope);
  ({citySocialLineageFixture,topology}=fixture);await observer.compile();save();
  const base={...defaultData.packet,cityState:defaultData.packet.state},defaultSeal=hash(defaultData);
  assert.equal(hash(base.source),recorded.inputSeal.highSourceHash);assert.equal(hash(base.cityState),recorded.inputSeal.highCityStateHash);
  for(const f of base.owners)assert.equal(f.inputHash,recorded.inputSeal.owners.find(x=>x.lotId===f.address.lotId).inputHash);
  report.explicitEnvelopeParses++;const parsed=ok(parseCity3Envelope(base.predecessor,topology));
  report.recordedDefaultCold={source:parsed.source,state:parsed.envelope.state,layouts:parsed.layouts,recoveryBytes:parsed.envelope.recovery.bytes,meta:parsed.envelope.meta};save();
  assert.equal(parsed.source,base.source);assert.equal(parsed.envelope.recovery.bytes,base.selected);
  assert.deepEqual(parsed.envelope.state,base.cityState);assert.deepEqual(parsed.layouts,base.layouts);
  const origin=base.cityState.control.householdId;report.accessDerivations++;
  const access=ok(deriveCity3ControlledAccess(base.cityState,base.layouts[origin],topology));
  for(const id of ['alex','mira'])for(const mode of ['personal-autonomy','idle-away']){
   const state=copy(base.cityState),layout=copy(base.layouts[origin]);
   for(const actor of [state.people[id].actor,layout.people[id].actor]){
    if(mode==='personal-autonomy')actor.autonomy.enabled=true;
    else{actor.place={kind:'lot',lotId:'sun-court'};actor.position={x:0,z:-4};}
   }
   await control(id+'-'+mode,base.selected,state,layout,access.spatial);
  }
  const late=await build({originCounter:100,startMinutes:1439.9});
  assert.equal(JSON.parse(late.source).minutes,1439.9);assert.equal(JSON.parse(late.source).socialGraph.nextSeq,1);
  for(const l of Object.values(late.layouts))assert.equal(l.clock.minutes,1439.9);
  // Each candidate uses its corresponding actual selected City2 recovery.
  const lateBytes=JSON.stringify(late.cityState);
  const active=await candidate('late-active',late.selected,lateBytes);assert.equal(active.result.ok,false);assert.equal(active.result.reason,'city3-social-step-scope');active.accepted=true;
  const pausedLayouts=pauseLayouts(late.layouts);assert.deepEqual(pauseLayouts(pausedLayouts,false),late.layouts);
  const paused=ok(city(()=>projectCityOwnerLayouts(late.selected,lateBytes,pausedLayouts,topology)));
  const exactPausedBytes=' \n'+paused.bytes+'\n';
  const cold=ok(city(()=>restoreCityOwnerState(late.selected,exactPausedBytes,topology)));assert.deepEqual(cold.layouts,pausedLayouts);
  const p=await candidate('late-paused',late.selected,exactPausedBytes,{currentPreflight:cold});save();ok(p.result);
  assert.equal(p.result.bytes,exactPausedBytes);assert.deepEqual(p.result.state,paused.state);assert.deepEqual(p.result.layouts,pausedLayouts);
  assert.equal(p.result.summary.steps,0);assert.equal(p.result.summary.minutes,0);assert.deepEqual(p.result.summary.allocationIntervals,{});
  assert.ok(Object.values(p.result.eventsByOwner).every(x=>Array.isArray(x)&&x.length===0));p.accepted=true;
  const basePausedLayouts=pauseLayouts(base.layouts);assert.deepEqual(pauseLayouts(basePausedLayouts,false),base.layouts);
  const basePaused=ok(city(()=>projectCityOwnerLayouts(base.selected,JSON.stringify(base.cityState),basePausedLayouts,topology)));
  const floorLayouts=copy(basePaused.layouts),hid=base.owners[0].address.householdId,ids=Object.keys(floorLayouts[hid].people);
  const graphBefore=copy(floorLayouts[hid].shared.socialGraph);report.directGraphIssues++;
  const receipt=applySocialEvent(floorLayouts[hid].shared.socialGraph,{actorId:ids[0],targetId:ids[1],type:'gift.accepted',at:480});
  report.graphOnlyFixture={householdId:hid,receipt,before:graphBefore,after:copy(floorLayouts[hid].shared.socialGraph)};save();
  assert.equal(receipt?.seq,1);assert.equal(floorLayouts[hid].shared.socialGraph.nextSeq,2);
  const floor=ok(city(()=>projectCityOwnerLayouts(base.selected,basePaused.bytes,floorLayouts,topology)));
  const floorCold=ok(city(()=>restoreCityOwnerState(base.selected,floor.bytes,topology)));assert.deepEqual(floorCold.layouts,floorLayouts);
  report.predecessorQualifiers++;const qualifier=qualifyCity3OrdinarySocialPredecessor(base.selected,floor.bytes,topology);
  assert.equal(qualifier.ok,false);assert.equal(qualifier.reason,'city3-social-origin-floor');
  const f=await candidate('paused-origin-floor',base.selected,floor.bytes,{currentPreflight:floorCold,qualifier});save();
  assert.equal(f.result.ok,false);assert.equal(f.result.reason,'city3-social-origin-floor');f.accepted=true;
  const badState=copy(basePaused.state),badLayout=copy(basePaused.layouts[origin]);
  badState.people.alex.actor.autonomy.enabled=true;badLayout.people.alex.actor.autonomy.enabled=true;
  await control('paused-invalid-personal-autonomy',base.selected,badState,badLayout,access.spatial);
  assert.equal(hash(defaultData),defaultSeal);
  for(const f of fixtures){f.unchanged();report.fixtures[fixtures.indexOf(f)].finalStorage={boundWrites:f.storage.boundWrites(),sourceWrites:f.storage.sourceWrites(),sourceHash:hash(f.storage.pair().source),boundHash:hash(f.storage.pair().bound)};}
  for(const f of fixtures){assert.equal(f.session.retire(),true);retired.add(f);}
  report.cleanupBoundary={explicitSessionRetirementsBeforeCoverage:1,leaseHooks:'Genuine fixture test-runner after-hook runs after coverage; not claimed as observed cleanup.'};save();
  await observer.finish();save();
  report.nativeQuanta=report.observer.observed.filter(c=>['tickIndependentSoloHousehold','tickDetachedCompactOrdinarySocialAtClock'].includes(c.name)).reduce((a,c)=>a+c.entry.count,0);
  assert.equal(report.fixtures.length,1);assert.equal(report.fixtures.reduce((n,f)=>n+f.ids.length,0),5);
  assert.equal(report.fixtures.reduce((n,f)=>n+f.preparationStorage.boundWrites,0),7);
  assert.equal(report.candidateCalls,8);assert.equal(report.nativeQuanta,0);assert.equal(report.directGraphIssues,1);
  assert.equal(report.explicitCityFacades,18);assert.equal(report.explicitEnvelopeParses,1);assert.equal(report.accessDerivations,1);assert.equal(report.predecessorQualifiers,1);assert.equal(report.explicitNativeCheckpointReads,5);
  report.result='N0G_R2_PASS_ONLY';save();
 }catch(e){report.failure??={message:e.message,stack:e.stack};save();if(observer)await observer.failureSnapshot();save();throw e;}
 finally{
  let secondary=null;
  for(const f of fixtures)if(!retired.has(f))try{assert.equal(f.session.retire(),true);}catch(e){report.cleanupErrors??=[];report.cleanupErrors.push(e.message);secondary??=e;}
  try{if(observer)await observer.close();}catch(e){secondary??=e;}
  if(secondary){report.observerCleanupError={message:secondary.message};if(!report.failure){report.failure={stage:'observer-cleanup',message:secondary.message};save();throw secondary;}}
  save();
 }
});
