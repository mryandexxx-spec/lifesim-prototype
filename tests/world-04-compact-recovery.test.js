import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {beginCompactManualQualification} from '../src/independent-migration-stage.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
const output=process.env.WORLD_M2_RECOVERY_RECEIPTS;
const hash=x=>createHash('sha256').update(x).digest('hex'),copy=x=>JSON.parse(JSON.stringify(x));
const input=readFileSync(new URL('./fixtures/world-04-compact-bed-recovery.json',import.meta.url));
const origin=JSON.parse(input),initial=JSON.parse(origin.bytes).layout,target='resident_4',topology=createNeighborhoodTopology();
assert.equal(hash(origin.bytes),'42602a1a8178c88b678fb5f4f27f2794251ed7c9c23182a747b52108a399417f');
const report={qualification:'NATIVE_MANUAL_EXPLICIT_USER_RECOVERY',nativeQuanta:0,fullBranches:0,operations:[],branches:[]};
function save(){if(output)writeFileSync(output,JSON.stringify(report,null,2));}
function branch(retry){
 report.fullBranches++;const opened=beginCompactManualQualification(origin.bytes,{topology,address:origin.address,maximumSteps:175});assert.equal(opened.ok,true,opened.reason);const w=opened.workset;
 const row={kind:retry?'explicit-user-retry':'no-retry-control',snapshots:[],steps:[],arrivals:[]};report.branches.push(row);
 function snapshot(label){const s=w.snapshot();assert.equal(s.ok,true,s.reason);row.snapshots.push({label,steps:s.steps,bytes:s.bytes});return s;}
 try{
  let state=snapshot('exact-original625');assert.equal(state.bytes,origin.bytes);
  for(let step=1;step<=175;step++){
   if(step===75){
    state=snapshot('fixed-pre-retry-boundary');row.preRetryBytes=state.bytes;
    assert.deepEqual(state.observed.find(a=>a.id===target).blocked,[origin.expectedParked]);
    assert.ok(state.observed.filter(a=>a.id!==target).every(a=>!a.action&&!a.pending.length&&!a.blocked.length),'fixed boundary requires ordinary native vacating already completed');
    assert.equal(state.observed.find(a=>a.id===target).action,null);assert.equal(state.observed.find(a=>a.id===target).pending.length,0);
    if(retry){
     const before=state.layout.shared.actionQueues.nextSeq;assert.equal(before,15);
     const accepted=w.retry(target,origin.expectedParked.seq);assert.equal(accepted.ok,true,accepted.reason);
     assert.deepEqual(accepted.task,{seq:15,...origin.goal});assert.equal(accepted.previousSeq,11);
     report.operations.push({branch:row.kind,beforeLocalQuantum:75,sourceGlobalQuantum:700,result:accepted});
     const queued=snapshot('accepted-native-retry');assert.equal(queued.layout.shared.actionQueues.nextSeq,before+1);
     assert.equal(w.retry(target,11).ok,false);assert.equal(snapshot('duplicate-old-seq-refused').bytes,queued.bytes);
     assert.equal(queued.observed.find(a=>a.id===target).blocked.length,0);assert.deepEqual(queued.observed.find(a=>a.id===target).pending,[accepted.task]);
    }
   }
   assert.ok(++report.nativeQuanta<=350);const result=w.step();row.steps.push(result);assert.equal(result.ok,true,result.reason);
   const a=result.prior.find(a=>a.id===target),b=result.observed.find(a=>a.id===target);
   if(a.action?.id==='move'&&!b.action){
    assert.equal(b.event,'Пришёл в выбранное место');assert.deepEqual(b.position,{x:origin.goal.x,z:origin.goal.z});
    assert.ok(!b.pending.length&&!b.blocked.length);row.arrivals.push({localQuantum:step,sourceGlobalQuantum:625+step,minutes:result.minutes,position:b.position});snapshot('actual-native-arrival');
   }
   if(step%25===0)save();
  }
  const final=w.close();assert.equal(final.ok,true,final.reason);row.finalBytes=final.bytes;row.finalObserved=final.observed;
  if(retry){assert.equal(row.arrivals.length,1);assert.ok(final.observed.every(a=>!a.action&&!a.pending.length&&!a.blocked.length));}
  else{
   assert.equal(row.arrivals.length,0);assert.deepEqual(final.observed.find(a=>a.id===target).blocked,[origin.expectedParked]);
   assert.deepEqual(final.observed,origin.expectedControlObservedAt800,'only observed fields compared to the ACTUAL original continuous R2; no old final full layout exists');
  }
  return {row,final};
 }finally{w.dispose();save();}
}
test('WORLD-04 M2 explicit native retry recovers saved intent without replaying care',()=>{
 try{
  const control=branch(false),recovery=branch(true),a=control.final.layout,b=recovery.final.layout;
  assert.equal(control.row.preRetryBytes,recovery.row.preRetryBytes,'identical cold roots before the ONE different native user input');
  assert.deepEqual(a.clock,b.clock);assert.equal(a.clock.minutes,origin.expectedControlMinutesAt800);
  for(const id of origin.ids){
   if(id!==target)assert.deepEqual(b.people[id],a.people[id],'other complete native person unchanged '+id);
   assert.deepEqual(b.people[id].actor.mind.memories,a.people[id].actor.mind.memories,'no replayed bed completion '+id);
   assert.deepEqual(b.people[id].actor.mind.memories,initial.people[id].actor.mind.memories,'original completion history retained '+id);
   for(const key of ['objectOnceLedger','skills','createdWorks']){
    assert.equal(Object.hasOwn(b.people[id].actor,key),Object.hasOwn(initial.people[id].actor,key),'no synthetic optional progress field '+key);
    assert.deepEqual(b.people[id].actor[key],a.people[id].actor[key],'no extra receipt XP or work '+key);
   }
  }
  const left=copy(a.shared),right=copy(b.shared);delete left.actionQueues;delete right.actionQueues;assert.deepEqual(left,right,'no altered shared economy calendar graph or task state');
  assert.equal(b.shared.actionQueues.nextSeq,a.shared.actionQueues.nextSeq+1);assert.equal(b.shared.actionQueues.nextSeq,16);
  assert.deepEqual(b.people[target].identity,initial.people[target].identity);assert.deepEqual(b.people[target].visual,initial.people[target].visual);
  report.completed=true;report.controlMatchesPriorContinuousObserved=true;report.claimedContinuousVersusColdFullLayout=false;report.arrival=recovery.row.arrivals[0];
  console.log('BED_EXPLICIT_RECOVERY '+JSON.stringify({nativeQuanta:report.nativeQuanta,fullBranches:report.fullBranches,arrival:report.arrival,oldSeq:11,newSeq:15,automaticVacateClaim:false}));
 }finally{save();}
});
