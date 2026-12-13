import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {beginAggregateZeroObservation} from './world-04-zero-phase-observer.mjs';
let restoreCityOwnerState,projectCityOwnerLayouts,projectCity3OrdinarySocialStep,deriveCity3ControlledAccess,qualifyCity3OrdinarySocialPredecessor,
 restoreIndependentCheckpointBytes,snapshotIndependentHousehold,applySocialEvent,parseCity3Envelope,topology;

const copy=x=>JSON.parse(JSON.stringify(x)),hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const recordedText=readFileSync(new URL('./fixtures/world-04-social-lineage-recorded.json',import.meta.url),'utf8'),recorded=JSON.parse(recordedText);
const defaultText=readFileSync(new URL('./fixtures/world-04-native-social-default-recorded.json',import.meta.url),'utf8'),defaultData=JSON.parse(defaultText);
const bank=process.env.WORLD_BANK??'all';
const lateText=readFileSync(new URL('./fixtures/world-04-native-social-late-recorded.json',import.meta.url),'utf8');
assert.equal(hash(lateText),'565de5ba8b7bb4b5d7b8247458eebb79db03849a2146b6587e9975490d5082db');
const lateData=JSON.parse(lateText);
const report={bank,defaultHash:hash(defaultText),lateHash:hash(lateText),nativeQuanta:null,candidateCalls:0,explicitCityFacades:0,explicitEnvelopeParses:0,
 accessDerivations:0,predecessorQualifiers:0,explicitNativeCheckpointReads:0,directGraphIssues:0,cases:[]};
const save=()=>{
 const path=process.env.WORLD_BANK_REPORT;
 if(path){writeFileSync(path+'.tmp',JSON.stringify(report));renameSync(path+'.tmp',path);}
};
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
test('WORLD-04 measured ordinary guards '+bank,async()=>{
 let observer=null;
 const counts={flags:[2,4,0,1,0,2,0],away:[2,4,0,1,0,2,0],clock:[2,4,1,0,0,0,0],floor:[2,6,0,1,1,1,1],all:[8,18,1,1,1,5,1]};
 assert.ok(Object.hasOwn(counts,bank));
 async function candidate(label,selected,bytes,preflight={}){
  const row={label,selectedBytes:selected,inputBytes:bytes,inputHash:hash(bytes),...preflight};report.cases.push(row);save();
  report.candidateCalls++;row.result=city(()=>projectCity3OrdinarySocialStep(selected,bytes,topology));save();
  assert.equal(hash(bytes),row.inputHash);return row;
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
  save();
  observer=await beginAggregateZeroObservation();report.observer=observer.evidence;save();
  const owner=await import('../src/city/city3-owner-state.js'),stage=await import('../src/independent-migration-stage.js'),registry=await import('../src/resident-registry.js'),
   graph=await import('../src/social-graph.js'),envelope=await import('../src/city/city3-envelope.js'),fixture=await import('./world-04-social-lineage-fixture.mjs');
  ({restoreCityOwnerState,projectCityOwnerLayouts,projectCity3OrdinarySocialStep,deriveCity3ControlledAccess,qualifyCity3OrdinarySocialPredecessor}=owner);
  ({restoreIndependentCheckpointBytes}=stage);({snapshotIndependentHousehold}=registry);({applySocialEvent}=graph);({parseCity3Envelope}=envelope);
  ({topology}=fixture);await observer.compile();save();
  const base={...defaultData.packet,cityState:defaultData.packet.state},defaultSeal=hash(defaultData);
  assert.equal(hash(base.source),recorded.inputSeal.highSourceHash);assert.equal(hash(base.cityState),recorded.inputSeal.highCityStateHash);
  for(const f of base.owners)assert.equal(f.inputHash,recorded.inputSeal.owners.find(x=>x.lotId===f.address.lotId).inputHash);
  const late={...lateData.packet,cityState:lateData.packet.state},lateSeal=hash(lateData);
  const origin=base.cityState.control.householdId;let access;
  if(bank!=='clock'){report.accessDerivations++;
  access=ok(deriveCity3ControlledAccess(base.cityState,base.layouts[origin],topology));}
  for(const id of ['alex','mira'])for(const mode of ['personal-autonomy','idle-away']){
   if(bank!=='all'&&bank!==(mode==='personal-autonomy'?'flags':'away'))continue;
   const state=copy(base.cityState),layout=copy(base.layouts[origin]);
   for(const actor of [state.people[id].actor,layout.people[id].actor]){
    if(mode==='personal-autonomy')actor.autonomy.enabled=true;
    else{actor.place={kind:'lot',lotId:'sun-court'};actor.position={x:0,z:-4};}
   }
   await control(id+'-'+mode,base.selected,state,layout,access.spatial);
  }
  if(bank==='clock'||bank==='all'){
  report.explicitEnvelopeParses++;
  const parsed=ok(parseCity3Envelope(late.predecessor,topology));report.lateCold=parsed;save();
  assert.equal(parsed.source,late.source);assert.equal(parsed.envelope.recovery.bytes,late.selected);
  assert.deepEqual(parsed.envelope.state,late.cityState);assert.deepEqual(parsed.layouts,late.layouts);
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
  }
  if(bank==='floor'||bank==='all'){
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
  }
  assert.equal(hash(defaultData),defaultSeal);assert.equal(hash(lateData),lateSeal);save();
  await observer.finish();save();
  report.nativeQuanta=report.observer.observed.filter(c=>['tickIndependentSoloHousehold','tickDetachedCompactOrdinarySocialAtClock'].includes(c.name)).reduce((a,c)=>a+c.entry.count,0);
  assert.deepEqual([report.candidateCalls,report.explicitCityFacades,report.explicitEnvelopeParses,report.accessDerivations,
   report.predecessorQualifiers,report.explicitNativeCheckpointReads,report.directGraphIssues],counts[bank]);
  assert.equal(report.nativeQuanta,0);assert.ok(report.cases.every(c=>c.accepted));
  report.result='GUARD_'+bank;save();
 }catch(e){report.failure??={message:e.message,stack:e.stack};save();if(observer)await observer.failureSnapshot();save();throw e;}
 finally{
  let secondary=null;
  try{if(observer)await observer.close();}catch(e){secondary??=e;}
  if(secondary){report.observerCleanupError={message:secondary.message};if(!report.failure){report.failure={stage:'observer-cleanup',message:secondary.message};save();throw secondary;}}
  save();
 }
});
