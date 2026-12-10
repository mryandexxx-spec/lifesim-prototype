import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Session} from 'node:inspector';
import {performance} from 'node:perf_hooks';
import {restoreCityOwnerState,projectCityOwnerLayouts,projectCity3OrdinarySocialStep,deriveCity3ControlledAccess,qualifyCity3OrdinarySocialPredecessor} from '../src/city/city3-owner-state.js';
import {restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {advanceHouseholdRuntime} from '../src/household.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {tickIndependentSoloHousehold,residentCollisionFree,residentSegmentClear} from '../src/resident-activity-runtime.js';
import {queueAddressedSocial,restoreIndependentSavedSocial} from '../src/resident-social-runtime.js';
import {isClearLine} from '../src/navigation.js';
import {nativeSocialOracle,topology} from './world-04-social-lineage-fixture.mjs';

const copy=x=>JSON.parse(JSON.stringify(x)),hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const checkpoint=l=>JSON.stringify({kind:'mob-independent-checkpoint',schema:l.schema,layout:l});
const receipts=l=>Object.values(l.shared.socialGraph.pairs).flatMap(p=>p.events).sort((a,b)=>a.seq-b.seq);
const originalText=readFileSync(new URL('./fixtures/world-04-social-lineage-recorded.json',import.meta.url),'utf8');
const continuationText=readFileSync(new URL('./fixtures/world-04-native-social-continuation-recorded.json',import.meta.url),'utf8');
const data=JSON.parse(originalText),saved=JSON.parse(continuationText);
const report={qualification:'N0B_SAMPLED_TRANSITIONS_ONLY',goldQuanta:0,candidateQuanta:0,goldAdvancingContexts:0,candidateAdvancingContexts:0,
 explicitCityFacades:0,accessDerivations:0,predecessorQualifiers:0,initialControlledReads:0,initialCompactGoldRoots:0,
 nonAdvancingProbeRoots:0,savedSessionRestores:0,operations:[],cases:[],samples:[],goldRounds:[],probes:[],failures:[]};
const save=()=>{if(process.env.WORLD_N0B_RECEIPTS)writeFileSync(process.env.WORLD_N0B_RECEIPTS,JSON.stringify(report,null,2));};
function city(fn){report.explicitCityFacades++;return ok(fn());}
function restoredSession(root,session){report.savedSessionRestores++;return restoreIndependentSavedSocial(root,copy(session));}
function compactRoot(id,layout,probe=false){
 const f=data.owners.find(x=>x.address.householdId===id);assert.ok(f);
 const detached=copy(layout),session=detached.shared.additionalSocial;detached.shared.additionalSocial=null;
 if(probe)report.nonAdvancingProbeRoots++;else report.initialCompactGoldRoots++;
 const root=nativeSocialOracle({...f,layout:detached});
 if(session)assert.equal(restoredSession(root,session),true,'actual saved-session native bootstrap');
 assert.deepEqual(snapshotIndependentHousehold(root),layout);return root;
}
function makeGold(label,stateBytes,{firstCompactOnly=false}={}){
 assert.equal(hash(originalText),'3daad7a749965b72d11f2677e85a42ac1526ed2fe2421e0145ee8008619e00f3');
 assert.equal(hash(continuationText),'6319f19892417465dcac1940065779219e0ca8e82e1a326d41f30733f947f2b3');
 const initial=city(()=>restoreCityOwnerState(data.selected,stateBytes,topology)),controlled=initial.state.control.householdId;
 const others=Object.keys(initial.layouts).filter(id=>id!==controlled).sort(),all=[controlled,...others],ids=firstCompactOnly?all.slice(0,2):all;
 assert.equal(others.length,2);report.accessDerivations++;
 const access=ok(deriveCity3ControlledAccess(initial.state,initial.layouts[controlled],topology));report.initialControlledReads++;
 const roots={[controlled]:ok(restoreIndependentCheckpointBytes(checkpoint(initial.layouts[controlled]),{spatial:access.spatial})).root};
 for(const id of ids.slice(1))roots[id]=compactRoot(id,initial.layouts[id]);
 for(const id of ids)assert.deepEqual(snapshotIndependentHousehold(roots[id]),initial.layouts[id]);
 const row={label,initialStateBytes:stateBytes,initialLayouts:initial.layouts,ownerOrder:all,advancingGoldOwners:ids};report.cases.push(row);save();
 return {label,initial,controlled,others,all,ids,roots,row,next:initial.state.systems.socialGraph.nextSeq,advanced:new Set()};
}
const layouts=ctx=>Object.fromEntries(ctx.all.map(id=>[id,ctx.roots[id]?snapshotIndependentHousehold(ctx.roots[id]):copy(ctx.initial.layouts[id])]));
function invite(ctx,id,round,actionId,reverse=false){
 const people=Object.keys(ctx.initial.layouts[id].people);if(reverse)people.reverse();
 const task=queueAddressedSocial(ctx.roots[id],people[0],people[1],actionId);
 report.operations.push({branch:ctx.label,round,householdId:id,initiator:people[0],partner:people[1],actionId,task});save();return task;
}
function advanceGold(ctx,round,before,{exhaustion=false}={}){
 const nativeEvents={},intervals={},seedBefore=ctx.next;
 for(const id of ctx.ids){
  const root=ctx.roots[id],seed=ctx.next;root.socialGraph.nextSeq=seed;
  if(!ctx.advanced.has(id)){ctx.advanced.add(id);report.goldAdvancingContexts++;}
  report.goldQuanta++;assert.ok(report.goldQuanta<=380);const events=[];
  if(id===ctx.controlled)events.push(...advanceHouseholdRuntime(root,.3,null,captureNativeEffectOwner(root,topology)));
  else assert.equal(tickIndependentSoloHousehold(root,.3,events),true);
  ctx.next=root.socialGraph.nextSeq;assert.ok(Number.isSafeInteger(ctx.next)&&ctx.next>=seed&&ctx.next<=(exhaustion?1e9+1:1e9));
  nativeEvents[id]=events;const after=snapshotIndependentHousehold(root),old=new Set(receipts(before[id]).map(e=>e.seq));
  intervals[id]={start:seed,end:ctx.next,retainedNewSequences:receipts(after).filter(e=>!old.has(e.seq)).map(e=>e.seq).sort((a,b)=>a-b)};
  assert.equal(after.clock.minutes,before[id].clock.minutes+.3);
  if(id!==ctx.controlled)for(const pid of Object.keys(after.people)){
   const a=before[id].people[pid].actor.position,b=after.people[pid].actor.position;
   assert.ok(Math.hypot(b.x-a.x,b.z-a.z)<=.165+1e-8);
   assert.ok(isClearLine(a,b,root.world)&&residentCollisionFree(root,pid,b)&&residentSegmentClear(root,pid,a,b));
  }
 }
 const after=layouts(ctx);
 for(const id of ctx.ids.slice(1))assert.deepEqual(after[id].shared.sportsWorld,after[ctx.controlled].shared.sportsWorld);
 report.goldRounds.push({branch:ctx.label,round,seedBefore,next:ctx.next,intervals,events:nativeEvents,
  outputHashes:Object.fromEntries(ctx.ids.map(id=>[id,hash(after[id])])),sessions:Object.fromEntries(ctx.ids.slice(1).map(id=>[id,after[id].shared.additionalSocial]))});
 if(round%25===0)save();return {after,events:nativeEvents,intervals};
}
const targets=[['sports-league.js','advanceSportsWorld',1],['household-clock.js','settleHouseholdSportsTime',1],
 ['resident-activity-runtime.js','tickIndependentSoloHousehold',1],['resident-activity-runtime.js','tickDetachedCompactOrdinarySocialAtClock',2],
 ['resident-activity-runtime.js','runDetachedCompactPhases',2]]
 .map(([file,name,count])=>({url:new URL('../src/'+file,import.meta.url).href,name,count,source:readFileSync(new URL('../src/'+file,import.meta.url),'utf8')}));
async function observed(ctx,round,bytes,observer,partial=false){
 const sample={branch:ctx.label,round,preStateBytes:bytes,preStateHash:hash(bytes)};report.samples.push(sample);save();
 const post=observer.post;
 await post('Profiler.startPreciseCoverage',{callCount:true,detailed:true});const start=performance.now();let result;
 try{report.explicitCityFacades++;result=projectCity3OrdinarySocialStep(data.selected,bytes,topology);}
 finally{
  sample.candidateMilliseconds=performance.now()-start;sample.candidate=result;
  sample.coverage=await post('Profiler.takePreciseCoverage');await post('Profiler.stopPreciseCoverage');save();
 }
 sample.phaseCounts=targets.map(t=>{
  const script=sample.coverage.result.find(s=>s.url===t.url);assert.ok(script,t.url);
  const fs=script.functions.filter(f=>f.functionName===t.name);assert.equal(fs.length,1,t.name);
  const entry=fs[0].ranges[0];assert.ok(entry.endOffset>entry.startOffset);
  assert.ok(new RegExp('^function\\s+'+t.name+'\\(').test(t.source.slice(entry.startOffset,entry.endOffset)),t.name+' exact function entry');
  return {url:t.url,name:t.name,scriptId:script.scriptId,entry,sourceSha256:hash(t.source),expected:partial&&t.count===2?1:t.count};
 });
 const quanta=sample.phaseCounts.filter(c=>['tickIndependentSoloHousehold','tickDetachedCompactOrdinarySocialAtClock'].includes(c.name)).reduce((a,c)=>a+c.entry.count,0);
 report.candidateQuanta+=quanta;report.candidateAdvancingContexts+=quanta;save();
 for(const c of sample.phaseCounts)assert.equal(c.entry.count,c.expected,c.name+' actual native count');
 assert.equal(hash(bytes),sample.preStateHash);return sample;
}
async function compareSample(ctx,round,before,observer,previousSample=null){
 const start=performance.now(),pre=city(()=>projectCityOwnerLayouts(data.selected,JSON.stringify(data.previousState),before,topology));
 const preMs=performance.now()-start;assert.deepEqual(pre.layouts,before);assert.equal(pre.state.systems.socialGraph.nextSeq,ctx.next);
 if(previousSample)assert.equal(pre.bytes,previousSample.candidate.bytes,'independent gold exactly reproduces previous candidate coldnext bytes');
 const s=await observed(ctx,round,pre.bytes,observer);s.preparationMilliseconds=preMs;s.beforeLayouts=before;ok(s.candidate);
 const gold=advanceGold(ctx,round,before);s.goldLayouts=gold.after;s.goldEvents=gold.events;s.goldIntervals=gold.intervals;s.goldCounter=ctx.next;save();
 assert.deepEqual(s.candidate.layouts,gold.after);assert.deepEqual(s.candidate.eventsByOwner,gold.events);
 assert.deepEqual(s.candidate.summary.allocationIntervals,gold.intervals);assert.equal(s.candidate.state.systems.socialGraph.nextSeq,ctx.next);
 assert.equal(s.candidate.summary.steps,1);assert.equal(s.candidate.summary.minutes,.3);assert.deepEqual(s.candidate.summary.ownerOrder,ctx.all);
 const coldStart=performance.now();s.cold=city(()=>restoreCityOwnerState(data.selected,s.candidate.bytes,topology));
 assert.deepEqual(s.cold.layouts,gold.after);assert.deepEqual(s.cold.state,s.candidate.state);
 s.expected=city(()=>projectCityOwnerLayouts(data.selected,JSON.stringify(data.previousState),gold.after,topology));
 assert.deepEqual(s.expected.state,s.candidate.state);s.coldAndExpectedMilliseconds=performance.now()-coldStart;
 s.wholeNativeEqual=true;s.coldEqual=true;save();return s;
}
async function guarded(label,body){
 const session=new Session(),post=(method,params={})=>new Promise((resolve,reject)=>session.post(method,params,(e,r)=>e?reject(e):resolve(r)));
 let ctx=null,enabled=false,primary=null;
 try{
  session.connect();await post('Profiler.enable');enabled=true;
  await body({post},c=>{ctx=c;return c;});
 }catch(e){
  primary={branch:label,message:e.message,stack:e.stack};report.failure??=primary;report.failures.push(primary);save();
  primary.nativeObserved=ctx?Object.fromEntries(Object.entries(ctx.roots).map(([id,r])=>{
   try{return [id,{layout:snapshotIndependentHousehold(r)}];}catch(x){return [id,{snapshotError:x.message}];}
  })):null;save();throw e;
 }finally{
  if(ctx)ctx.roots=null;let secondary=null;
  try{if(enabled)await post('Profiler.disable');}catch(e){secondary=e;}
  try{session.disconnect();}catch(e){secondary??=e;}
  if(secondary){
   report.observerCleanupErrors??=[];report.observerCleanupErrors.push({branch:label,message:secondary.message});
   if(!primary){const f={branch:label,stage:'observer-cleanup',message:secondary.message};report.failure??=f;report.failures.push(f);save();throw secondary;}
  }
  save();
 }
}

test('WORLD-04 N0b actual reverse argument preserves prior talks and global allocations across sampled cold steps',()=>guarded('reverse',async(observer,retain)=>{
 const ctx=retain(makeGold('reverse',saved.settled.stateBytes));assert.deepEqual(ctx.initial.layouts,saved.settled.layouts);assert.equal(ctx.next,102);
 for(const id of ctx.others)assert.equal(invite(ctx,id,66,'argue',true)?.seq,2);
 let last=null;
 for(let round=66;round<=127;round++){
  const before=layouts(ctx);
  if([66,126,127].includes(round)){
   const s=await compareSample(ctx,round,before,observer,round===127?last:null);last=s;
   for(const id of ctx.others){
    const l=s.goldLayouts[id],es=receipts(l);
    if(round===66){
     assert.equal(l.shared.additionalSocial?.phase,'using');assert.equal(l.shared.additionalSocial.elapsed,0);assert.equal(es.length,1);
     for(const pid of Object.keys(l.people))assert.deepEqual(l.people[pid].actor.position,before[id].people[pid].actor.position);
    }else{
     assert.equal(l.shared.additionalSocial,null);assert.deepEqual(es.map(e=>[e.seq,e.type,e.token]),
      [[id===ctx.others[0]?100:101,'talk','cas-social:1'],[id===ctx.others[0]?102:103,'argue','cas-social:2']]);
    }
   }
   assert.equal(ctx.next,round===66?102:104);s.accepted=true;save();
  }else advanceGold(ctx,round,before);
 }
 ctx.row.accepted=true;save();
}));

test('WORLD-04 N0b delayed same local token remains active in its own cold view after foreign completion',()=>guarded('delayed',async(observer,retain)=>{
 const ctx=retain(makeGold('delayed',JSON.stringify(data.previousState))),[first,second]=ctx.others;
 assert.equal(ctx.next,100);assert.equal(invite(ctx,first,1,'talk')?.seq,1);let last=null;
 for(let round=1;round<=64;round++){
  const before=layouts(ctx);
  if(round===63||round===64){
   const s=await compareSample(ctx,round,before,observer,round===64?last:null);last=s;
   assert.equal(s.goldLayouts[first].shared.additionalSocial,null);assert.equal(receipts(s.goldLayouts[first]).length,1);
   assert.equal(receipts(s.goldLayouts[first])[0].seq,100);assert.equal(receipts(s.goldLayouts[first])[0].token,'cas-social:1');
   const own=s.cold.layouts[second],active=copy(own.shared.additionalSocial);
   assert.equal(active.phase,'using');assert.equal(active.seq,1);assert.equal(receipts(own).length,0);assert.equal(ctx.next,101);
   if(round===63){
    const positive=compactRoot(second,own,true),negative=compactRoot(second,own,true);
    positive.additionalSocial=null;const positiveResult=restoredSession(positive,active);
    const p={ownLayout:own,active,positiveResult,positiveAfter:snapshotIndependentHousehold(positive)};report.probes.push(p);save();
    assert.equal(positiveResult,true);assert.deepEqual(p.positiveAfter,own);
    negative.additionalSocial=null;Object.assign(negative.socialGraph.pairs,copy(s.goldLayouts[first].shared.socialGraph.pairs));
    p.negativeBefore=snapshotIndependentHousehold(negative);p.negativeResult=restoredSession(negative,active);p.negativeAfter=snapshotIndependentHousehold(negative);save();
    assert.equal(p.negativeResult,false);assert.deepEqual(p.negativeAfter,p.negativeBefore);p.accepted=true;
   }
   s.accepted=true;save();
  }else advanceGold(ctx,round,before);
  if(round===33){
   assert.equal(ctx.roots[first].additionalSocial?.phase,'using');assert.ok(ctx.roots[first].additionalSocial.elapsed>=9);
   assert.equal(invite(ctx,second,34,'talk')?.seq,1);
  }
 }
 ctx.row.accepted=true;save();
}));

test('WORLD-04 N0b real allocator exhaustion retains bad native output and refuses the entire candidate',()=>guarded('exhaustion',async(observer,retain)=>{
 const input=copy(saved.preCompletion.layouts);
 for(const l of Object.values(input))l.shared.socialGraph.nextSeq=1e9;
 const made=city(()=>projectCityOwnerLayouts(data.selected,JSON.stringify(data.previousState),input,topology));
 assert.deepEqual(made.layouts,input);assert.equal(made.state.systems.socialGraph.nextSeq,1e9);
 report.predecessorQualifiers++;const eligible=ok(qualifyCity3OrdinarySocialPredecessor(data.selected,made.bytes,topology));
 assert.equal(eligible.originFloor,100);assert.equal(eligible.currentCounter,1e9);
 const ctx=retain(makeGold('exhaustion',made.bytes,{firstCompactOnly:true}));assert.deepEqual(ctx.initial.layouts,input);
 ctx.row.syntheticAllocatorOnly=true;ctx.row.prepared=made;ctx.row.eligible=eligible;save();
 const sealed=hash(made.bytes),originalSeal=hash(data),continuationSeal=hash(saved),before=layouts(ctx);
 const s=await observed(ctx,64,made.bytes,observer,true);s.beforeLayouts=before;save();
 assert.equal(s.candidate.ok,false);assert.equal(s.candidate.phase.householdId,ctx.others[0]);
 assert.equal(s.candidate.reason,'checkpoint-invalid-socialGraph');
 assert.equal(s.candidate.nativeFailure.eventsCompleteness,'native-phase-returned');
 const gold=advanceGold(ctx,64,before,{exhaustion:true});s.goldLayouts=gold.after;s.goldEvents=gold.events;s.goldIntervals=gold.intervals;save();
 assert.equal(ctx.next,1e9+1);assert.equal(receipts(gold.after[ctx.others[0]]).at(-1).seq,1e9);
 assert.deepEqual(s.candidate.phase.observed,gold.after[ctx.others[0]]);
 assert.deepEqual(s.candidate.nativeFailure.observed,gold.after[ctx.others[0]]);
 assert.deepEqual(s.candidate.phase.events,gold.events[ctx.others[0]]);
 assert.deepEqual(gold.after[ctx.others[1]],before[ctx.others[1]],'third owner never executes');
 assert.equal(hash(made.bytes),sealed);assert.equal(hash(data),originalSeal);assert.equal(hash(saved),continuationSeal);
 s.accepted=true;ctx.row.accepted=true;
 assert.equal(report.goldQuanta,380);assert.equal(report.candidateQuanta,17);
 assert.equal(report.goldAdvancingContexts,8);assert.equal(report.candidateAdvancingContexts,17);
 assert.equal(report.explicitCityFacades,25);assert.equal(report.accessDerivations,3);assert.equal(report.predecessorQualifiers,1);
 assert.equal(report.initialControlledReads,3);assert.equal(report.initialCompactGoldRoots,5);
 assert.equal(report.nonAdvancingProbeRoots,2);assert.equal(report.savedSessionRestores,5);
 assert.equal(report.operations.length,4);assert.equal(report.goldRounds.length,127);assert.equal(report.samples.length,6);assert.equal(report.probes.length,1);
 report.result='N0B_PASS_ONLY';save();
}));
