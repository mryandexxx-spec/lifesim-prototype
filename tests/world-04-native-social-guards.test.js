import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {Session} from 'node:inspector';
import {createHash} from 'node:crypto';
import {restoreCityOwnerState,projectCityOwnerLayouts,projectCity3OrdinarySocialStep,deriveCity3ControlledAccess,qualifyCity3OrdinarySocialPredecessor} from '../src/city/city3-owner-state.js';
import {restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {applySocialEvent} from '../src/social-graph.js';
import {citySocialLineageFixture,topology} from './world-04-social-lineage-fixture.mjs';

const copy=x=>JSON.parse(JSON.stringify(x)),hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const recordedText=readFileSync(new URL('./fixtures/world-04-social-lineage-recorded.json',import.meta.url),'utf8'),recorded=JSON.parse(recordedText);
const report={qualification:'N0G_ZERO_PHASE_GUARDS_ONLY',nativeQuanta:0,candidateCalls:0,explicitCityFacades:0,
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
const targets=[['sports-league.js','advanceSportsWorld'],['household-clock.js','settleHouseholdSportsTime'],
 ['resident-activity-runtime.js','tickIndependentSoloHousehold'],['resident-activity-runtime.js','tickDetachedCompactOrdinarySocialAtClock'],
 ['resident-activity-runtime.js','runDetachedCompactPhases']]
 .map(([file,name])=>({url:new URL('../src/'+file,import.meta.url).href,name,source:readFileSync(new URL('../src/'+file,import.meta.url),'utf8')}));

test('WORLD-04 N0g preserves default native inputs and enforces ordinary scope floor pause and midnight before all phases',async t=>{
 const observer=new Session(),post=(method,params={})=>new Promise((resolve,reject)=>observer.post(method,params,(e,r)=>e?reject(e):resolve(r)));
 const fixtures=[];let enabled=false;
 async function candidate(label,selected,bytes){
  const row={label,selectedBytes:selected,inputBytes:bytes,inputHash:hash(bytes)};report.cases.push(row);save();
  await post('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
  try{report.candidateCalls++;row.result=city(()=>projectCity3OrdinarySocialStep(selected,bytes,topology));}
  finally{row.coverage=await post('Profiler.takePreciseCoverage');await post('Profiler.stopPreciseCoverage');save();}
  row.counts=targets.map(target=>{
   const script=row.coverage.result.find(s=>s.url===target.url);assert.ok(script,'observed exact loaded script '+target.url);
   const fs=script.functions.filter(f=>f.functionName===target.name);assert.equal(fs.length,1,'observed exact function '+target.name);
   const entry=fs[0].ranges[0];assert.ok(entry.endOffset>entry.startOffset);
   assert.ok(new RegExp('^function\\s+'+target.name+'\\(').test(target.source.slice(entry.startOffset,entry.endOffset)));
   return {url:target.url,name:target.name,entry,sourceSha256:hash(target.source)};
  });
  report.nativeQuanta+=row.counts.filter(c=>['tickIndependentSoloHousehold','tickDetachedCompactOrdinarySocialAtClock'].includes(c.name)).reduce((a,c)=>a+c.entry.count,0);
  save();for(const c of row.counts)assert.equal(c.entry.count,0,c.name+' actually zero invocations');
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
  const row=await candidate(label,selected,bytes);row.nativePreflight=nativePreflight;row.currentPreflight=current;save();
  assert.equal(row.result.ok,false);
  if(current.ok){assert.equal(nativePreflight.ok,true);assert.equal(row.result.reason,'city3-social-step-scope');row.rejectionStage='ordinary-host-scope';}
  else{assert.equal(row.result.reason,current.reason);row.rejectionStage=nativePreflight.ok?'city3-structural-preflight':'native-preflight';}
  row.accepted=true;save();return row;
 }
 try{
  assert.equal(hash(recordedText),'3daad7a749965b72d11f2677e85a42ac1526ed2fe2421e0145ee8008619e00f3');
  observer.connect();await post('Profiler.enable');enabled=true;
  const base=await build({originCounter:100});
  assert.equal(hash(base.source),recorded.inputSeal.highSourceHash);assert.equal(hash(base.cityState),recorded.inputSeal.highCityStateHash);
  for(const f of base.owners)assert.equal(f.inputHash,recorded.inputSeal.owners.find(x=>x.lotId===f.address.lotId).inputHash);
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
  const p=await candidate('late-paused',late.selected,exactPausedBytes);p.currentPreflight=cold;save();ok(p.result);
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
  const f=await candidate('paused-origin-floor',base.selected,floor.bytes);f.currentPreflight=floorCold;f.qualifier=qualifier;save();
  assert.equal(f.result.ok,false);assert.equal(f.result.reason,'city3-social-origin-floor');f.accepted=true;
  const badState=copy(basePaused.state),badLayout=copy(basePaused.layouts[origin]);
  badState.people.alex.actor.autonomy.enabled=true;badLayout.people.alex.actor.autonomy.enabled=true;
  await control('paused-invalid-personal-autonomy',base.selected,badState,badLayout,access.spatial);
  for(const f of fixtures){f.unchanged();report.fixtures[fixtures.indexOf(f)].finalStorage={boundWrites:f.storage.boundWrites(),sourceWrites:f.storage.sourceWrites(),sourceHash:hash(f.storage.pair().source),boundHash:hash(f.storage.pair().bound)};}
  assert.equal(report.fixtures.length,2);assert.equal(report.fixtures.reduce((n,f)=>n+f.ids.length,0),10);
  assert.equal(report.fixtures.reduce((n,f)=>n+f.preparationStorage.boundWrites,0),14);
  assert.equal(report.candidateCalls,8);assert.equal(report.nativeQuanta,0);assert.equal(report.directGraphIssues,1);
  assert.equal(report.explicitCityFacades,18);assert.equal(report.accessDerivations,1);assert.equal(report.predecessorQualifiers,1);assert.equal(report.explicitNativeCheckpointReads,5);
  report.result='N0G_PASS_ONLY';save();
 }catch(e){report.failure??={message:e.message,stack:e.stack};save();throw e;}
 finally{
  let secondary=null;
  for(const f of fixtures)try{assert.equal(f.session.retire(),true);}catch(e){report.cleanupErrors??=[];report.cleanupErrors.push(e.message);secondary??=e;}
  try{if(enabled)await post('Profiler.disable');}catch(e){secondary??=e;}
  try{observer.disconnect();}catch(e){secondary??=e;}
  if(secondary){report.observerCleanupError={message:secondary.message};if(!report.failure){report.failure={stage:'observer-cleanup',message:secondary.message};save();throw secondary;}}
  save();
 }
});
