import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {acquireSaveLease,releaseSaveLease,openCity3StorageSession,captureCity3Recovery,exportRecoveryBranch,
 recordRecoveryExport,previewCity3RecoveryRestore,commitCity3RecoveryRestore} from '../src/city/persistence-session.js';
import {parseCity3Envelope,prepareCity3CurrentEnvelope} from '../src/city/city3-envelope.js';
import {topology,ok,copy,hash} from './world-04-social-lineage-fixture.mjs';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';

const load=(name,seal)=>{
 const text=readFileSync(new URL('./fixtures/world-04-native-social-'+name+'-recorded.json',import.meta.url),'utf8');
 assert.equal(hash(text),seal);return JSON.parse(text);
};
const base=load('default','8b19c23346576979d4a33fcfc782a25466cf6365a30f283c4b0883017383da59').packet;
const continuation=load('continuation','6319f19892417465dcac1940065779219e0ca8e82e1a326d41f30733f947f2b3');
const [own,other]=base.owners,hid=own.address.householdId,[initiator,partner]=own.ids;
const invite={householdId:hid,initiator,partner,actionId:'talk'},cancel={householdId:hid,residentId:partner};
const bank=process.env.WORLD_BANK??'all',path=process.env.WORLD_BANK_REPORT;
const storageBySession=new WeakMap();
const report={bank,records:[],opens:0,parses:0,steps:0};
function save(){
 if(path){writeFileSync(path+'.tmp',JSON.stringify(report));renameSync(path+'.tmp',path);}
}
function record(label,value){
 report.records.push({label,value});save();return value;
}
function refused(r,reason){
 record(reason,r);assert.equal(r.ok,false);assert.equal(r.reason,reason);assert.equal(r.preview,undefined);
}
function cold(bytes){
 report.parses++;const parsed=ok(parseCity3Envelope(bytes,topology));
 assert.equal(parsed.source,base.source);assert.equal(parsed.envelope.recovery.bytes,base.selected);
 return record('cold',parsed);
}
async function open(t,bound=base.predecessor){
 const storage=memory({source:base.source,bound}),grant=await acquireSaveLease(lockProvider(),BOUND_KEY);
 assert.equal(grant.status,'held');const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
 const options={...topology,key:BOUND_KEY,sourceKey:SOURCE_KEY,lease};
 const reopen=()=>{
  report.opens++;const session=openCity3StorageSession(storage,options);
  if(session.status==='ready')storageBySession.set(session,storage);
  return session;
 };
 const audit={initialHash:hash(bound),writes:[]};report.records.push({label:'storage',value:audit});
 storage.afterWrite((key,value)=>{audit.writes.push({key,value});save();});
 const s=reopen();assert.equal(s.status,'ready',s.reason);
 record('opened',{bound,state:s.state,meta:s.meta});
 return {storage,options,lease,s,reopen};
}
function prepare(s,kind,command){
 const old=s.state,meta=s.meta,storage=storageBySession.get(s),pair=storage.pair(),calls=storage.calls.length;
 if(kind==='Step')report.steps++;
 const r=ok(record('prepare'+kind,kind==='Step'?s.prepareSocialStep(old):s['prepareSocial'+kind](old,command)));
 assert.ok(r.preview&&r.changed);assert.equal(s.state,old);assert.equal(s.meta,meta);
 assert.deepEqual(storage.pair(),pair);assert.equal(storage.calls.length,calls);
 for(const key of ['bytes','layouts','state','root'])assert.equal(r[key],undefined);
 return r;
}
function commit(x,kind,p){
 const {storage,s}=x,n=storage.calls.length,g=s.meta.generation,old=s.state;
 const r=ok(record('commit'+kind,s['commitSocial'+kind](p.preview)));
 assert.equal(r.writeState,'confirmed');assert.equal(r.changed,true);assert.deepEqual(r.summary,p.summary);
 assert.equal(s.meta.generation,g+1);assert.notEqual(s.state,old);
 assert.equal(storage.calls.length,n+1);assert.equal(storage.sourceWrites(),0);
 assert.equal(storage.pair().source,base.source);
 const bytes=ok(s.exportBound()).text;
 assert.deepEqual(record('write',storage.calls[n]),{key:BOUND_KEY,value:bytes});assert.equal(bytes,storage.pair().bound);
 const parsed=cold(bytes);assert.deepEqual(s.state,parsed.envelope.state);
 assert.deepEqual(s.meta,parsed.envelope.meta);
 refused(s['commitSocial'+kind](p.preview),'invalid-city3-command-preview');
 return parsed;
}
async function commands(t){
 const x=await open(t),{s,storage}=x,before=s.state;
 refused(s.prepareSocialEnqueue(copy(before),invite),'stale-city3-state');
 refused(s.prepareSocialStep(before,.3),'city3-social-request');
 const discard=prepare(s,'Enqueue',invite);
 assert.equal(s.discardSocialCancel(discard.preview),false);assert.equal(s.discardSocialEnqueue(discard.preview),true);
 refused(s.commitSocialEnqueue(discard.preview),'invalid-city3-command-preview');
 const p=prepare(s,'Enqueue',invite),duplicate=prepare(s,'Enqueue',invite);
 assert.deepEqual(p.summary.task,{type:'social',actionId:'talk',seq:1,targetId:partner});
 refused(s.commitSocialEnqueue({...p.preview}),'invalid-city3-command-preview');
 refused(s.commitSocialStep(p.preview),'invalid-city3-command-preview');
 refused(s.commitSocialEnqueue(p.summary),'invalid-city3-command-preview');
 let nested;
 storage.onWrite(()=>{nested=[s.prepareSocialStep(before),s.commitSocialEnqueue(duplicate.preview)];});
 assert.equal(storage.calls.length,0);
 const queued=commit(x,'Enqueue',p);storage.onWrite(null);
 assert.equal(nested.length,2);for(const r of nested)refused(r,'city3-session-busy');
 refused(s.commitSocialEnqueue(duplicate.preview),'stale-city3-command-preview');
 const layouts=copy(base.layouts),q=layouts[hid].shared.actionQueues;
 q.byResident[initiator].push(copy(p.summary.task));q.nextSeq=2;
 assert.deepEqual(queued.layouts,layouts);
 refused(s.prepareSocialCancel(s.state,cancel),'checkpoint-compact-social-no-session');
 assert.equal(storage.calls.length,1);
 const unusedStep=prepare(s,'Step');
 assert.ok(s.discardSocialStep(unusedStep.preview));
 refused(s.commitSocialStep(unusedStep.preview),'invalid-city3-command-preview');
 assert.equal(storage.calls.length,1);assert.deepEqual(s.state,queued.envelope.state);
 const walking=commit(x,'Step',prepare(s,'Step'));
 const active=walking.layouts[hid].shared.additionalSocial;
 assert.equal(active.phase,'walking');assert.equal(active.seq,1);assert.equal(active.partner,partner);
 assert.equal(walking.envelope.state.clock.minutes,480.3);
 const unusedCancel=prepare(s,'Cancel',cancel);
 assert.ok(s.discardSocialCancel(unusedCancel.preview));
 refused(s.commitSocialCancel(unusedCancel.preview),'invalid-city3-command-preview');
 assert.equal(storage.calls.length,2);assert.deepEqual(s.state,walking.envelope.state);
 const cancelled=commit(x,'Cancel',prepare(s,'Cancel',cancel));
 const expected=copy(walking.layouts);expected[hid].shared.additionalSocial=null;
 assert.deepEqual(cancelled.layouts,expected);
 const next=prepare(s,'Enqueue',{...invite,actionId:'argue'});assert.equal(next.summary.task.seq,2);
 const again=commit(x,'Enqueue',next);
 expected[hid].shared.actionQueues.byResident[initiator].push(copy(next.summary.task));
 expected[hid].shared.actionQueues.nextSeq=3;
 assert.deepEqual(again.layouts,expected);assert.equal(s.state.systems.socialGraph.nextSeq,100);
 assert.equal(storage.calls.length,4);assert.equal(s.retire(),true);
}
async function authority(t){
 const x=await open(t),{s,storage}=x;let reads=0;
 const hostile={...invite,get initiator(){reads++;throw Error('getter executed');}};
 for(const cmd of [hostile,{...invite,[Symbol()]:true},Object.defineProperty({...invite},'elapsed',{value:1}),{...invite,callback:()=>{}}])
  refused(s.prepareSocialEnqueue(s.state,cmd),'city3-social-command-request');
 assert.equal(reads,0);
 for(const cmd of [{...invite,partner:other.ids[0]},{...invite,actionId:'kiss'}])
  refused(s.prepareSocialEnqueue(s.state,cmd),'checkpoint-compact-social-command');
 refused(s.prepareSocialEnqueue(s.state,{...invite,householdId:s.state.control.householdId}),'city3-social-command-scope');
 let nested;
 const proxy=new Proxy(invite,{ownKeys(target){
  nested=s.prepareSocialStep(s.state);storage.values.set(SOURCE_KEY,base.source+' ');
  return Reflect.ownKeys(target);
 }});
 refused(s.prepareSocialEnqueue(s.state,proxy),'stale-predecessor');refused(nested,'city3-session-busy');
 assert.ok(s.locked);assert.equal(storage.calls.length,0);
 const y=await open(t),q=prepare(y.s,'Enqueue',invite);
 y.storage.values.set(BOUND_KEY,' '+base.predecessor);
 refused(y.s.commitSocialEnqueue(q.preview),'stale-predecessor');assert.equal(y.storage.calls.length,0);
 const z=await open(t),p=prepare(z.s,'Enqueue',invite);
 releaseSaveLease(z.lease);
 refused(z.s.commitSocialEnqueue(p.preview),'stale-city3-session');assert.equal(z.storage.calls.length,0);
 const next=await open(t);refused(next.s.commitSocialEnqueue(p.preview),'invalid-city3-command-preview');
 const token=prepare(next.s,'Enqueue',invite);
 assert.ok(next.s.retire());const fresh=next.reopen();assert.equal(fresh.status,'ready');
 refused(fresh.commitSocialEnqueue(token.preview),'invalid-city3-command-preview');
 assert.equal(next.storage.calls.length,0);assert.ok(fresh.retire());
}
function envelope(stateBytes){
 const made=ok(prepareCity3CurrentEnvelope(base.predecessor,stateBytes,topology));
 assert.deepEqual(made.parsed.envelope.state,JSON.parse(stateBytes));
 return record('saved continuation',made.bytes);
}
async function faults(t){
 const previous=envelope(continuation.preCompletion.stateBytes);
 const x=await open(t,previous),{storage,s,options}=x,old=s.state,g=s.meta.generation;
 const p=prepare(s,'Step');assert.deepEqual(p.summary,oracle.settlement.summary);
 assert.equal(storage.calls.length,0);assert.deepEqual(storage.pair(),{source:base.source,bound:previous});
 storage.arm('quota');
 const quota=s.commitSocialStep(p.preview);refused(quota,'quota');assert.equal(quota.writeState,'unchanged');
 assert.equal(s.state,old);assert.equal(s.meta.generation,g);assert.ok(s.verify());
 assert.equal(storage.calls.length,1);assert.equal(storage.sourceWrites(),0);assert.equal(storage.pair().bound,previous);
 const attempted=record('quota attempt',storage.calls[0].value);
 const expected=cold(attempted);assert.equal(expected.envelope.meta.generation,g+1);
 assert.deepEqual(expected.envelope.state,oracle.settlement.state);assert.deepEqual(expected.layouts,oracle.settlement.layouts);
 refused(s.commitSocialStep(p.preview),'invalid-city3-command-preview');
 assert.equal(storage.calls.length,1);assert.deepEqual(storage.pair(),{source:base.source,bound:previous});
 storage.arm('after-throw');
 const second=prepare(s,'Step');assert.deepEqual(second.summary,p.summary);
 const failure=s.commitSocialStep(second.preview);refused(failure,'uncertain-write');
 assert.equal(failure.writeState,'uncertain');assert.ok(s.uncertain&&s.locked);assert.equal(s.state,old);
 assert.equal(s.recoveryWitness,failure.witness);assert.equal(storage.calls.length,1);assert.equal(storage.sourceWrites(),0);
 assert.equal(record('after throw',storage.calls[0].value),attempted);assert.equal(storage.pair().bound,attempted);
 assert.equal(x.reopen().reason,'city3-recovery-required');
 const inspection=ok(captureCity3Recovery(storage,{...options,witness:failure.witness}));
 record('recovery packet',inspection.text);
 record('recovery branches',inspection.summary);
 const branches=inspection.summary.branches.filter(b=>b.format==='city3-current')
  .map(b=>record('export',ok(exportRecoveryBranch(inspection.capture,b.id)).text));
 assert.ok(branches.includes(previous)&&branches.includes(attempted));
 assert.equal(ok(exportRecoveryBranch(inspection.capture,'bound-0')).text,attempted);
 const receipt=ok(recordRecoveryExport(inspection.capture)).receipt;
 const recovery=ok(previewCity3RecoveryRestore(storage,{...options,exportReceipt:receipt,branchId:'bound-0'})).preview;
 refused(commitCity3RecoveryRestore(recovery),'export-confirmation-required');
 assert.equal(storage.calls.length,1);assert.equal(storage.pair().bound,attempted);
 storage.arm();
 ok(record('restore',commitCity3RecoveryRestore(recovery,{savedExportConfirmed:true})));
 assert.equal(storage.calls.length,0);assert.equal(storage.pair().bound,attempted);
 const reopened=x.reopen();assert.equal(reopened.status,'ready',reopened.reason);
 assert.deepEqual(reopened.state,oracle.settlement.state);assert.equal(reopened.meta.generation,g+1);
 refused(s.prepareSocialStep(old),'stale-city3-session');
 const after=commit({...x,s:reopened},'Step',prepare(reopened,'Step'));
 assert.deepEqual(after.layouts,continuation.settled.layouts);
 assert.deepEqual(after.envelope.state,JSON.parse(continuation.settled.stateBytes));
 assert.equal(after.envelope.state.systems.socialGraph.nextSeq,102);
 assert.equal(storage.calls.length,1);assert.equal(storage.sourceWrites(),0);assert.ok(reopened.retire());
}
async function gates(t){
 const invalid=await open(t,envelope(oracle.exhaustedBytes));
 const old=invalid.s.state;
 report.steps++;
 const bad=invalid.s.prepareSocialStep(old);refused(bad,'checkpoint-invalid-socialGraph');
 assert.deepEqual(bad,{...oracle.failure,writeState:'not-attempted'});assert.equal(invalid.s.state,old);
 assert.equal(invalid.storage.calls.length,0);assert.ok(invalid.s.retire());
 for(const key of ['paused','floor','flag']){
  // Undo only the isolated Alex flag on the coherently paused default input.
  const input=JSON.parse(key==='paused'?oracle.flag:oracle[key]);
  if(key==='paused')input.people.alex.actor.autonomy.enabled=false;
  const bytes=' '+envelope(JSON.stringify(input))+'\n',x=await open(t,bytes),{s,storage}=x,prev=s.state,g=s.meta.generation;
  const r=record(key,s.prepareSocialStep(prev));
  if(key==='paused'){
   ok(r);assert.equal(r.changed,false);assert.equal(r.preview,null);assert.equal(r.summary.steps,0);
   refused(s.prepareSocialEnqueue(prev,invite),'city3-social-command-scope');
   refused(s.prepareSocialCancel(prev,cancel),'city3-social-command-scope');
  }else refused(r,key==='floor'?'city3-social-origin-floor':'city3-social-step-scope');
  assert.equal(s.state,prev);assert.equal(s.meta.generation,g);assert.equal(ok(s.exportBound()).text,bytes);
  assert.equal(storage.calls.length,0);assert.ok(s.retire());
 }
}
const oracle=load('writer','e5965e748de564a2b4cf5967a2ee4c2b5d364faef734c574bbfbe3584b221d83');
test('WORLD-04 selected social '+bank,async t=>{
 const groups={commands,authority,faults,gates};
 try{
  if(bank==='all'){for(const run of Object.values(groups))await run(t);}
  else{assert.ok(Object.hasOwn(groups,bank));await groups[bank](t);}
  const writes=report.records.filter(r=>r.label==='storage').flatMap(r=>r.value.writes);
  assert.equal(writes.length,({commands:4,authority:0,faults:2,gates:0,all:6})[bank]);
  assert.ok(writes.every(w=>w.key===BOUND_KEY));
  assert.deepEqual(writes,report.records.filter(r=>['write','after throw'].includes(r.label))
   .map(r=>r.label==='write'?r.value:{key:BOUND_KEY,value:r.value}));
  report.result='WRITER_'+bank;save();
 }catch(e){report.failure=e.stack;save();throw e;}
});
