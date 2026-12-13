import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {acquireSaveLease,releaseSaveLease,openCity3StorageSession} from '../src/city/persistence-session.js';
import {parseCity3Envelope} from '../src/city/city3-envelope.js';
import {topology,ok,copy,hash} from './world-04-social-lineage-fixture.mjs';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';

const load=(name,seal)=>{
 const text=readFileSync(new URL('./fixtures/world-04-native-social-'+name+'-recorded.json',import.meta.url),'utf8');
 assert.equal(hash(text),seal);return JSON.parse(text);
};
const base=load('default','8b19c23346576979d4a33fcfc782a25466cf6365a30f283c4b0883017383da59').packet;
const expected=load('chain','d6c4d7f1e0e94af053e7d41750666561575b3448073749434edb4ac4717592e3');
// Only the old native inputs are shared. Always preserve this session's own lineage.
const originalText=readFileSync(new URL('./fixtures/world-04-social-lineage-recorded.json',import.meta.url),'utf8');
assert.equal(hash(originalText),'3daad7a749965b72d11f2677e85a42ac1526ed2fe2421e0145ee8008619e00f3');
const original=JSON.parse(originalText);
assert.equal(base.source,original.source);
assert.equal(hash(base.state),expected.initialStateHash);
assert.equal(hash(base.layouts),expected.initialLayoutsHash);
const {meta:a,...left}=JSON.parse(base.selected),{meta:b,...right}=JSON.parse(original.selected);
assert.deepEqual(left,right);assert.equal(a.generation,b.generation);
assert.deepEqual(Object.keys(a).sort(),['epoch','generation','lineageId']);
assert.deepEqual(Object.keys(b).sort(),['epoch','generation','lineageId']);
const bank=process.env.WORLD_BANK,path=process.env.WORLD_BANK_REPORT;
const ranges=[[1, 8], [9, 20], [21, 32], [33, 44], [45, 56], [57, 65]];
const index=ranges.findIndex(([a,b])=>bank===a+'-'+b);
assert.ok(index>=0);
const [first,last]=ranges[index];
const inventory=JSON.parse(process.env.WORLD_CHAIN_IDENTITIES);
assert.deepEqual(Object.keys(inventory).sort(),ranges.map(([a,b])=>a+'-'+b).sort());
let next=1;
for(const [a,b] of ranges){
 assert.equal(a,next);assert.ok(Number.isInteger(b)&&b>=a);next=b+1;
}
assert.equal(next,66);
const r={bank,steps:0,enqueues:0,parses:0,rows:[]};
function save(){
 writeFileSync(path+'.tmp',JSON.stringify(r));renameSync(path+'.tmp',path);
}
function predecessor(){
 let bound=base.predecessor;
 for(let i=0;i<index;i++){
  const [a,b]=ranges[i],id=a+'-'+b,prefix=join(dirname(path),'L1b-chain-'+id);
  const bytes=readFileSync(prefix+'.json','utf8');
  const previous=JSON.parse(bytes),run=JSON.parse(readFileSync(prefix+'-process.json','utf8'));
  assert.deepEqual(run.freeze,inventory[id]);
  assert.equal(run.status,'completed');
  assert.equal(run.qualification,'CHAIN_'+id);assert.equal(run.exitCode,0);
  assert.equal(run.files['L1b-chain-'+id+'.json'][1],hash(bytes));
  assert.equal(run.files['L1b-chain-'+id+'.tap'][1],hash(readFileSync(prefix+'.tap','utf8')));
  assert.equal(previous.result,run.qualification);assert.equal(previous.bank,id);assert.equal(previous.start,bound);
  assert.equal(previous.steps,b-a+1);assert.equal(previous.rows.length,previous.steps+previous.enqueues);
  const sequence=[];
  for(let n=a;n<=b;n++){
   if(n===2)sequence.push([2,'Enqueue'],[2,'Enqueue']);
   sequence.push([n,'Step']);
  }
  assert.deepEqual(previous.rows.map(row=>[row.round,row.kind]),sequence);
  for(const row of previous.rows){
   assert.equal(row.accepted,true);assert.equal(row.before.bound,bound);assert.equal(row.before.source,base.source);
   assert.deepEqual(row.writes,[{key:BOUND_KEY,value:row.bound}]);
   assert.deepEqual(row.after,{source:base.source,bound:row.bound});
   assert.equal(row.commit.writeState,'confirmed');
   assert.equal(JSON.parse(row.bound).meta.generation,JSON.parse(bound).meta.generation+1);
   bound=row.bound;
  }
 }
 return bound;
}
test('WORLD-04 durable ordinary chain '+bank,async t=>{
 const source=base.source;
 r.start=predecessor();save();
 const storage=memory({source,bound:r.start});
 const grant=await acquireSaveLease(lockProvider(),BOUND_KEY);assert.equal(grant.status,'held');
 const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
 const s=openCity3StorageSession(storage,{...topology,key:BOUND_KEY,sourceKey:SOURCE_KEY,lease});
 assert.equal(s.status,'ready',s.reason);
 function change(round,op){
  const before=s.state,g=s.meta.generation,n=storage.calls.length,kind=op?'Enqueue':'Step';
  assert.equal(ok(s.exportBound()).text,r.rows.at(-1)?.bound??r.start);
  const row={round,kind,before:storage.pair(),generation:g,started:performance.now()};r.rows.push(row);
  row.assignments=[];save();
  storage.afterWrite((key,value)=>{row.assignments.push({key,valueHash:hash(value)});save();});
  let committed=false;
  try{
  if(op){
   const {householdId,initiator,partner,actionId}=op;r.enqueues++;
   row.prepared=s.prepareSocialEnqueue(before,{householdId,initiator,partner,actionId});
  }else{r.steps++;row.prepared=s.prepareSocialStep(before);}
  const p=ok(row.prepared);assert.equal(s.state,before);assert.equal(s.meta.generation,g);assert.deepEqual(storage.pair(),row.before);assert.equal(storage.calls.length,n);
  row.commit=s['commitSocial'+kind](p.preview);committed=true;
  }finally{
   storage.afterWrite(null);
   row.after=storage.pair();row.bound=row.after.bound;row.writes=copy(storage.calls.slice(n));
   row.endGeneration=s.meta.generation;row.elapsedMs=performance.now()-row.started;save();
  }
  assert.equal(committed,true);const p=row.prepared;
  assert.deepEqual(row.assignments,[{key:BOUND_KEY,valueHash:hash(row.bound)}]);
  ok(row.commit);assert.equal(row.commit.writeState,'confirmed');assert.equal(s.meta.generation,g+1);
  assert.equal(storage.calls.length,n+1);assert.equal(storage.sourceWrites(),0);assert.equal(storage.pair().source,source);
  assert.deepEqual(storage.calls[n],{key:BOUND_KEY,value:row.bound});assert.equal(ok(s.exportBound()).text,row.bound);
  r.parses++;const cold=ok(parseCity3Envelope(row.bound,topology));
  assert.equal(cold.envelope.recovery.bytes,base.selected);assert.equal(cold.source,source);
  assert.deepEqual(cold.envelope.state,s.state);assert.deepEqual(cold.envelope.meta,s.meta);
  if(op){
   assert.deepEqual(p.summary.task,op.task);assert.deepEqual(before.clock,s.state.clock);
   assert.deepEqual(s.state.systems.socialGraph,before.systems.socialGraph);
   assert.deepEqual(cold.layouts[op.householdId].shared.actionQueues.byResident[op.initiator],[op.task]);
  }else{
   const gold=expected.rounds[round-1];assert.equal(round,gold.round);
   assert.equal(s.state.clock.minutes,before.clock.minutes+.3);
   assert.equal(before.systems.socialGraph.nextSeq,gold.seedBefore);
   assert.equal(s.state.systems.socialGraph.nextSeq,gold.next);
   assert.deepEqual(p.summary.allocationIntervals,gold.intervals);
   assert.deepEqual(Object.keys(cold.layouts).sort(),Object.keys(gold.outputHashes).sort());
   for(const [id,l] of Object.entries(cold.layouts)){
    assert.equal(p.summary.eventCounts[id],gold.events[id].length);
    if(round<64)assert.equal(hash(l),gold.outputHashes[id],id+' @ '+round);
    else assert.deepEqual(l,expected.final[round].layouts[id]);
    if(id!==s.state.control.householdId)assert.deepEqual(l.shared.additionalSocial,gold.sessions[id]);
   }
   if(round>=64)assert.deepEqual(s.state,expected.final[round].state);
  }
  row.coldHashes=Object.fromEntries(Object.entries(cold.layouts).map(([hid,l])=>[hid,hash(l)]));
  row.accepted=true;save();
 }
 try{
  for(let round=first;round<=last;round++){
   for(const op of expected.operations.filter(x=>x.round===round))change(round,op);
   change(round);
  }
  assert.equal(s.meta.generation,JSON.parse(base.predecessor).meta.generation+last+(last>=2?2:0));
  assert.equal(s.retire(),true);r.result='CHAIN_'+bank;save();
 }catch(e){r.failure=e.stack;save();s.retire();throw e;}
});
