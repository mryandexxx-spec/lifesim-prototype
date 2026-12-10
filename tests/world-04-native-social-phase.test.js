import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Session} from 'node:inspector';
import {performance} from 'node:perf_hooks';
import {restoreCityOwnerState,projectCityOwnerLayouts,projectCity3OrdinarySocialStep,deriveCity3ControlledAccess} from '../src/city/city3-owner-state.js';
import {restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {advanceHouseholdRuntime} from '../src/household.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {tickIndependentSoloHousehold,residentCollisionFree,residentSegmentClear} from '../src/resident-activity-runtime.js';
import {queueAddressedSocial} from '../src/resident-social-runtime.js';
import {isClearLine} from '../src/navigation.js';
import {nativeSocialOracle,topology} from './world-04-social-lineage-fixture.mjs';

// Recorded PUBLIC-generated synthetic inputs only. Candidate output never
// enters the retained gold roots, scalar allocator or reference league.
const dataPath=new URL('./fixtures/world-04-social-lineage-recorded.json',import.meta.url);
const dataText=readFileSync(dataPath,'utf8'),data=JSON.parse(dataText);
const copy=x=>JSON.parse(JSON.stringify(x));
const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const checkpoint=l=>JSON.stringify({kind:'mob-independent-checkpoint',schema:l.schema,layout:l});
const receipts=l=>Object.values(l.shared.socialGraph.pairs).flatMap(p=>p.events).sort((a,b)=>a.seq-b.seq);
const report={qualification:'N0A_SAMPLED_NATIVE_COMPATIBILITY_ONLY',goldQuanta:0,candidateQuanta:0,advancingContexts:0,
 explicitCityFacades:0,initialControlledRootReads:0,initialCompactOracleRoots:0,explicitColdPostReads:0,
 fixtures:[],operations:[],goldRounds:[],samples:[]};
function save(){if(process.env.WORLD_N0A_RECEIPTS)writeFileSync(process.env.WORLD_N0A_RECEIPTS,JSON.stringify(report,null,2));}
function city(call){report.explicitCityFacades++;return ok(call());}
const targets=[
 ['sports-league.js','advanceSportsWorld',1],['household-clock.js','settleHouseholdSportsTime',1],
 ['resident-activity-runtime.js','tickIndependentSoloHousehold',1],
 ['resident-activity-runtime.js','tickDetachedCompactOrdinarySocialAtClock',2],
 ['resident-activity-runtime.js','runDetachedCompactPhases',2]
].map(([file,name,expected])=>({url:new URL('../src/'+file,import.meta.url).href,name,expected,
 source:readFileSync(new URL('../src/'+file,import.meta.url),'utf8')}));
function inspectCounts(coverage){
 return targets.map(t=>{
  const script=coverage.find(s=>s.url===t.url);assert.ok(script,'exact coverage script '+t.url);
  const matches=script.functions.filter(f=>f.functionName===t.name);assert.equal(matches.length,1,t.name+' unique function');
  const f=matches[0],entry=f.ranges[0];assert.ok(entry&&entry.endOffset>entry.startOffset);
  const span=t.source.slice(entry.startOffset,entry.endOffset);
  assert.ok(new RegExp('^function\\s+'+t.name+'\\(').test(span),t.name+' exact function entry offset');
  return {url:t.url,scriptId:script.scriptId,name:t.name,expected:t.expected,entry,sourceSha256:hash(t.source)};
 });
}

test('WORLD-04 N0a five critical all-owner steps match retained native outputs with one city clock and league',async()=>{
 const observer=new Session();let profiler=false;
 const post=(method,params={})=>new Promise((resolve,reject)=>observer.post(method,params,(e,r)=>e?reject(e):resolve(r)));
 let gold=null,activeSample=null;
 try{
  assert.equal(hash(dataText),'3daad7a749965b72d11f2677e85a42ac1526ed2fe2421e0145ee8008619e00f3');
  assert.equal(hash(data.source),data.inputSeal.highSourceHash);assert.equal(hash(data.previousState),data.inputSeal.highCityStateHash);
  const sourceSeal=hash(data.source),selectedSeal=hash(data.selected),predecessorSeal=hash(data.previousState);
  report.fixtures.push({provenance:data.provenance,recordedHash:hash(dataText),source:data.source,selected:data.selected,
   previousState:data.previousState,inputSeal:data.inputSeal});save();
  const initial=city(()=>restoreCityOwnerState(data.selected,JSON.stringify(data.previousState),topology));
  const controlled=initial.state.control.householdId,otherIds=Object.keys(initial.layouts).filter(id=>id!==controlled).sort(),order=[controlled,...otherIds];
  assert.equal(otherIds.length,2);assert.equal(initial.state.clock.minutes,480);assert.equal(initial.state.systems.socialGraph.nextSeq,100);
  for(const f of data.owners)assert.deepEqual(initial.layouts[f.address.householdId],f.layout);
  const access=ok(deriveCity3ControlledAccess(initial.state,initial.layouts[controlled],topology));
  report.initialControlledRootReads++;
  gold={[controlled]:ok(restoreIndependentCheckpointBytes(checkpoint(initial.layouts[controlled]),{spatial:access.spatial})).root};
  for(const id of otherIds){
   const f=data.owners.find(x=>x.address.householdId===id);assert.ok(f);
   report.initialCompactOracleRoots++;gold[id]=nativeSocialOracle(f);
  }
  report.advancingContexts=3;
  for(const id of order)assert.deepEqual(snapshotIndependentHousehold(gold[id]),initial.layouts[id]);
  let next=100;const samples=new Set([1,2,4,64,65]);
  observer.connect();await post('Profiler.enable');profiler=true;
  for(let round=1;round<=65;round++){
   if(round===2)for(const id of otherIds){
    const ids=Object.keys(initial.layouts[id].people),task=queueAddressedSocial(gold[id],ids[0],ids[1],'talk');
    report.operations.push({round,householdId:id,initiator:ids[0],partner:ids[1],actionId:'talk',task});save();
    assert.equal(task?.seq,1);
   }
   const before=Object.fromEntries(order.map(id=>[id,snapshotIndependentHousehold(gold[id])])),seedBefore=next;
   let candidate=null,sample=null;
   if(samples.has(round)){
    sample={round,seedBefore,beforeLayouts:before};report.samples.push(sample);activeSample=sample;save();
    const preStart=performance.now();
    const pre=city(()=>projectCityOwnerLayouts(data.selected,JSON.stringify(data.previousState),before,topology));
    sample.preparationMilliseconds=performance.now()-preStart;sample.preStateBytes=pre.bytes;sample.preStateHash=hash(pre.bytes);save();
    assert.deepEqual(pre.layouts,before);assert.equal(pre.state.systems.socialGraph.nextSeq,next);
    if(round===65)assert.equal(pre.bytes,report.samples.find(x=>x.round===64).candidate.bytes,
     'settled coldnext uses the exact previous candidate bytes, independently reproduced by gold');
    await post('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
    const started=performance.now();
    try{report.explicitCityFacades++;candidate=projectCity3OrdinarySocialStep(data.selected,pre.bytes,topology);}
    finally{
     sample.candidateMilliseconds=performance.now()-started;
     sample.coverage=await post('Profiler.takePreciseCoverage');await post('Profiler.stopPreciseCoverage');
     sample.candidate=candidate;save();
    }
    sample.phaseCounts=inspectCounts(sample.coverage.result);
    const ticks=sample.phaseCounts.find(x=>x.name==='tickIndependentSoloHousehold').entry.count+
     sample.phaseCounts.find(x=>x.name==='tickDetachedCompactOrdinarySocialAtClock').entry.count;
    report.candidateQuanta+=ticks;report.advancingContexts+=ticks;save();
    for(const c of sample.phaseCounts)assert.equal(c.entry.count,c.expected,c.name+' actual native call count');
    ok(candidate);
    assert.equal(candidate.summary.steps,1);assert.equal(candidate.summary.minutes,.3);assert.deepEqual(candidate.summary.ownerOrder,order);
    assert.equal(hash(pre.bytes),sample.preStateHash,'candidate never mutates prepared input bytes');
   }
   const nativeEvents={},intervals={};
   for(const id of order){
    const root=gold[id],seed=next;root.socialGraph.nextSeq=seed;
    const output=[];report.goldQuanta++;assert.ok(report.goldQuanta<=195);
    if(id===controlled)output.push(...advanceHouseholdRuntime(root,.3,null,captureNativeEffectOwner(root,topology)));
    else assert.equal(tickIndependentSoloHousehold(root,.3,output),true);
    next=root.socialGraph.nextSeq;assert.ok(Number.isSafeInteger(next)&&next>=seed&&next<=1e9);
    nativeEvents[id]=output;
    const l=snapshotIndependentHousehold(root),old=new Set(receipts(before[id]).map(e=>e.seq));
    intervals[id]={start:seed,end:next,retainedNewSequences:receipts(l).filter(e=>!old.has(e.seq)).map(e=>e.seq).sort((a,b)=>a-b)};
    assert.equal(l.clock.minutes,before[id].clock.minutes+.3);
    if(id!==controlled)for(const pid of Object.keys(l.people)){
     const a=before[id].people[pid].actor.position,b=l.people[pid].actor.position;
     assert.ok(Math.hypot(b.x-a.x,b.z-a.z)<=.165+1e-8);
     assert.ok(isClearLine(a,b,root.world)&&residentCollisionFree(root,pid,b)&&residentSegmentClear(root,pid,a,b));
    }
   }
   const after=Object.fromEntries(order.map(id=>[id,snapshotIndependentHousehold(gold[id])]));
   for(const id of otherIds)assert.deepEqual(after[id].shared.sportsWorld,after[controlled].shared.sportsWorld,'independent native gold leagues agree');
   report.goldRounds.push({round,seedBefore,next,outputHashes:Object.fromEntries(order.map(id=>[id,hash(after[id])])),intervals,
    sessions:Object.fromEntries(otherIds.map(id=>[id,after[id].shared.additionalSocial])),events:nativeEvents});
   if(sample){
    sample.goldLayouts=after;sample.goldEvents=nativeEvents;sample.goldAllocationIntervals=intervals;sample.goldCounter=next;save();
    assert.deepEqual(candidate.layouts,after,'complete per-owner actual native outputs');
    assert.deepEqual(candidate.eventsByOwner,nativeEvents,'ordered complete actual native events');
    assert.deepEqual(candidate.summary.allocationIntervals,intervals,'actual post-callback allocator intervals');
    assert.equal(candidate.state.systems.socialGraph.nextSeq,next);
    const coldStart=performance.now();report.explicitColdPostReads++;
    const cold=city(()=>restoreCityOwnerState(data.selected,candidate.bytes,topology));
    assert.deepEqual(cold.layouts,after);assert.deepEqual(cold.state,candidate.state);
    const expected=city(()=>projectCityOwnerLayouts(data.selected,JSON.stringify(data.previousState),after,topology));
    assert.deepEqual(candidate.state,expected.state,'whole canonical projection of independent actual native output');
    sample.coldAndExpectedMilliseconds=performance.now()-coldStart;
    sample.wholeNativeEqual=true;sample.coldEqual=true;
    for(const id of otherIds){
     const l=after[id],session=l.shared.additionalSocial,es=receipts(l);
     if(round===1){assert.equal(session,null);assert.equal(es.length,0);assert.equal(l.shared.socialGraph.nextSeq,100);}
     if(round===2)assert.equal(session?.phase,'walking');
     if(round===4){assert.equal(session?.phase,'using');assert.equal(session.elapsed,0);assert.equal(es.length,0);}
     if(round===64||round===65){
      assert.equal(session,null);assert.equal(es.length,1);assert.equal(es[0].type,'talk');assert.equal(es[0].token,'cas-social:1');
      assert.equal(es[0].seq,id===otherIds[0]?100:101);
     }
    }
    assert.equal(next,round<64?100:102);sample.accepted=true;activeSample=null;save();
   }
   assert.equal(hash(data.source),sourceSeal);assert.equal(hash(data.selected),selectedSeal);assert.equal(hash(data.previousState),predecessorSeal);
   if(round%25===0)save();
  }
  assert.equal(report.goldQuanta,195);assert.equal(report.candidateQuanta,15);assert.equal(report.advancingContexts,18);
  assert.equal(report.explicitCityFacades,21);assert.equal(report.initialControlledRootReads,1);assert.equal(report.initialCompactOracleRoots,2);
  assert.equal(report.explicitColdPostReads,5);assert.equal(report.samples.length,5);assert.equal(report.operations.length,2);
  report.result='N0A_PASS_ONLY';save();
 }catch(e){
  report.failure??={message:e.message,stack:e.stack,round:activeSample?.round??report.goldRounds.at(-1)?.round??0};save();
  report.failure.nativeObserved=gold?Object.fromEntries(Object.entries(gold).map(([id,r])=>{
   try{return [id,{layout:snapshotIndependentHousehold(r)}];}
   catch(snapshotError){return [id,{snapshotError:snapshotError.message}];}
  })):null;save();throw e;
 }finally{
  gold=null;let cleanupError=null;
  try{if(profiler)await post('Profiler.disable');}catch(e){cleanupError=e;}
  try{observer.disconnect();}catch(e){cleanupError??=e;}
  if(cleanupError){
   report.observerCleanupError={message:cleanupError.message,stack:cleanupError.stack};
   if(!report.failure){report.failure={stage:'observer-cleanup',message:cleanupError.message};save();throw cleanupError;}
  }
  save();
 }
});
