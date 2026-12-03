import '../../src/household.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {prepareFixture,adoptFixture,fixtureHarness} from './host.mjs';
import {enqueueAction,parkQueuedHead,retryBlockedAction,removeQueuedAction,removeBlockedAction,pendingActions,blockedActions} from '../../src/action-queue.js';
import {hireCareer} from '../../src/career-state.js';
import {progressCareerWork,arriveCareerPortal,residentWorkPhase,socialCommandBlockedByWork} from '../../src/career-work.js';
import {nextCareerShift} from '../../src/career-scheduler.js';
import {residentIdsForSimulation} from '../../src/resident-activity-runtime.js';
const ok=r=>{assert.equal(r?.ok,true,r?.reason??'expected ok');return r;};
const copy=x=>JSON.parse(JSON.stringify(x)),bytes=x=>JSON.stringify(x);
const digest=x=>createHash('sha256').update(x).digest('hex');
const log=(kind,x)=>console.log(JSON.stringify({kind,...x}));
function setup(opts={}){
 const f=ok(prepareFixture(opts)),h=ok(adoptFixture(f.ticket)),t=ok(fixtureHarness(f.ticket)).test;
 return {...f,...h,t};
}
const view=s=>ok(s.renderer.read()).view;
const select=(s,actor,hud=view(s).hudId)=>ok(s.renderer.view(hud,actor));
const display=(s,kind,lane,seq)=>ok(s.renderer.display(kind,lane,seq)).handle;
const execute=(s,h)=>s.commandPort.execute(h);
function enqueue(s,actor,cmd={type:'object',actionId:'bed'},park=false){
 let task;
 ok(s.t.transition(r=>{
  task=enqueueAction(r.actionQueues,actor,cmd);assert.ok(task);
  if(park)assert.equal(parkQueuedHead(r.actionQueues,actor,task.seq,'unreachable-route',r.minutes),true);
 }));
 return task;
}
function peer(s){const v=view(s);return v.localIds.find(x=>x!==v.nativeSelectedId);}
test('adopted actual V1 2/3/4, source hashes and immutable local peer view',()=>{
 const expected={2:'78fb514f785e3d89e7bcba1aaf0e89f4ad7a88b61e20b941b7366b0e1c87719e',3:'ed6bb3420a9012d3d3611980bfd2143a957ae83ed0965646a5b5d3819d40712f',4:'f599dff8210e9e49ef9f3a121b42fbb35a75584057a3450d8a47b2c9e86d8d03'};
 for(const n of [2,3,4]){
  const s=setup({n,waiting:true}),before=s.t.snapshot();assert.equal(s.sourceHash,expected[n]);
  const v=view(s),p=peer(s);assert.equal(v.localIds.length,n);assert.equal(v.householdId,'house-explicit');assert.equal(v.lotId,'lot-z');
  select(s,p);const w=view(s);assert.notEqual(w.nativeSelectedId,w.queueActorId);assert.equal(w.hudId,v.hudId);
  assert.throws(()=>w.people[0].householdId='other');assert.throws(()=>w.localIds.push('bad'));
  const waiting=w.people.find(x=>x.status==='waiting');assert.ok(waiting);assert.equal(waiting.householdId,null);
  assert.equal(s.renderer.view(w.hudId,waiting.id).ok,false);assert.equal(s.renderer.view(w.hudId,'foreign').ok,false);
  assert.equal(s.t.snapshot(),before);
 }
});
test('adoption authority: structural copies, fake session, duplicate claim, closed district, bad mapping',()=>{
 const s=setup();
 for(const x of [s.t.root(),copy(s.t.root()),{status:'ready',root:s.t.root(),verify:()=>true},{}])assert.equal(adoptFixture(x).reason,'untrusted-adoption');
 assert.equal(adoptFixture(s.ticket).reason,'duplicate-authority');
 const closed=ok(prepareFixture({closedDistrict:true}));assert.equal(adoptFixture(closed.ticket).ok,false);
 const bad=ok(prepareFixture({mapping:{sourceSchema:1,dwellingId:'dwelling_1',householdId:'house-explicit',lotId:'lot-a'}}));assert.equal(adoptFixture(bad.ticket).ok,false);
 const missing=ok(prepareFixture({mapping:{sourceSchema:2,dwellingId:'dwelling_1',householdId:'house-explicit',lotId:'lot-z'}}));assert.equal(adoptFixture(missing.ticket).ok,false);
 const extra=view(s).localIds.find(x=>x.startsWith('resident_'));
 ok(s.t.transition(r=>r.population.linksByResident[extra].dwellingId='foreign-home'));
 assert.equal(s.renderer.read().ok,false);assert.equal(s.t.state().locked,true);
});
test('whole-root native differential for peer remove active, remove blocked and retry',()=>{
 for(const [kind,lane] of [['remove','active'],['remove','blocked'],['retry','blocked']]){
  const s=setup(),a=peer(s),b=view(s).nativeSelectedId;select(s,a);
  const x=enqueue(s,a,{type:'object',actionId:'bed'},lane==='blocked'),y=enqueue(s,b,{type:'object',actionId:'shower'});
  const before=s.t.snapshot(),ref=copy(s.t.root()),h=display(s,kind,lane,x.seq);
  log('active-fixture',{kind,lane,sha256:digest(before),bytes:Buffer.byteLength(before)});
  const expected=kind==='retry'?retryBlockedAction(ref.actionQueues,a,x.seq,ref.minutes):lane==='active'?removeQueuedAction(ref.actionQueues,a,x.seq):removeBlockedAction(ref.actionQueues,a,x.seq);
  assert.ok(expected);assert.equal(ok(execute(s,h)).outcome,'logical-only');
  assert.equal(s.t.snapshot(),bytes(ref));assert.equal(execute(s,h).ok,false);
  assert.equal(pendingActions(s.t.root().actionQueues,b)[0].seq,y.seq);
  if(kind==='retry')assert.ok(expected.seq>y.seq);
 }
});
test('opaque display handles cannot be transplanted, forged or used after root reload',()=>{
 const s=setup(),a=view(s).queueActorId,x=enqueue(s,a),h=display(s,'remove','active',x.seq);
 const other=setup(),z=enqueue(other,view(other).queueActorId);
 assert.equal(z.seq,x.seq);
 assert.equal(execute(other,h).ok,false);assert.equal(execute(s,{}).ok,false);
 assert.equal(execute(s,copy(h)).ok,false);
 const old=s.t.root();ok(s.t.reload());assert.notEqual(s.t.root(),old);
 assert.equal(pendingActions(s.t.root().actionQueues,a)[0].seq,x.seq);
 const before=s.t.snapshot();assert.equal(execute(s,h).ok,false);assert.equal(s.t.snapshot(),before);
 assert.equal(ok(execute(s,display(s,'remove','active',x.seq))).outcome,'logical-only');
});
test('view, selection ABA and tracked queue lane/entry ABA retire old handles',()=>{
 for(const kind of ['view','selection','lane','entry','noop']){
  const s=setup(),v=view(s),a=v.queueActorId,b=peer(s),x=enqueue(s,a),h=display(s,'remove','active',x.seq);
  if(kind==='view'){select(s,b);select(s,a);}
  if(kind==='selection')ok(s.t.transition(r=>{const before=r.selectedSim;r.selectedSim=b;r.selectedSim=before;}));
  if(kind==='lane')ok(s.t.transition(r=>{const q=r.actionQueues,row=q.byResident[a].shift();q.blockedByResident[a].push(row);q.blockedByResident[a].pop();q.byResident[a].unshift(row);}));
  if(kind==='entry')ok(s.t.transition(r=>{const row=r.actionQueues.byResident[a][0];row.actionId='shower';row.actionId='bed';}));
  if(kind==='noop')ok(s.t.transition(()=>{}));
  const before=s.t.snapshot();assert.equal(s.t.state().pending,0);assert.equal(execute(s,h).ok,false);assert.equal(s.t.snapshot(),before);
 }
});
test('same reference modified payload or replacement queue rejects by actual secondary proof',()=>{
 for(const kind of ['payload','queue','entry']){
  const s=setup(),a=view(s).queueActorId,x=enqueue(s,a),h=display(s,'remove','active',x.seq),r=s.t.root();
  if(kind==='payload')r.actionQueues.byResident[a][0].actionId='shower';
  else if(kind==='queue')r.actionQueues=copy(r.actionQueues);
  else r.actionQueues.byResident[a][0]={...x};
  const before=s.t.snapshot();assert.equal(execute(s,h).reason,kind==='queue'?'stale-authority':'stale-entry');assert.equal(s.t.snapshot(),before);
 }
});
test('NEGATIVE CONTROL disabled hook: same-ref ABA is invisible to snapshot and executes',()=>{
 const s=setup(),a=view(s).queueActorId,x=enqueue(s,a),h=display(s,'remove','active',x.seq),r=s.t.root();
 const row=r.actionQueues.byResident[a][0];row.actionId='shower';row.actionId='bed'; // deliberate bypass
 assert.equal(execute(s,h).ok,true);assert.equal(pendingActions(r.actionQueues,a).length,0);
 log('expected-counterexample',{unhookedABA:true,notProductionProof:true});
});
test('actual capacity 64 and monotonic expiry; retire replaced view and all strong pending records',()=>{
 const s=setup(),a=view(s).queueActorId,x=enqueue(s,a),handles=[];
 for(let i=0;i<64;i++)handles.push(display(s,'remove','active',x.seq));
 assert.equal(s.t.state().pending,64);assert.equal(s.renderer.display('remove','active',x.seq).reason,'capacity');
 s.t.time(30000);assert.equal(execute(s,handles[0]).ok,false);assert.equal(s.t.state().pending,0);
 const h=display(s,'remove','active',x.seq);ok(s.renderer.view(a,a,false));assert.equal(s.t.state().pending,0);assert.equal(execute(s,h).ok,false);
 select(s,a);assert.equal(execute(s,display(s,'remove','active',x.seq)).ok,true);
});
function working(r,who){
 r.careerSystem=hireCareer(r.careerSystem,who,'editorial',r.minutes);
 const planned=nextCareerShift(r.calendar,r.careerSystem.byResident[who],r.minutes);
 assert.ok(planned);
 const at=planned.start;
 progressCareerWork(r,Math.max(0,at-1),at);
 if(residentWorkPhase(r,who)==='departing')assert.equal(arriveCareerPortal(r,who,at),true);
 assert.equal(residentWorkPhase(r,who),'working');
}
test('real native work phase preserves existing retry guard for either participant and all three command kinds',()=>{
 for(const type of ['social','conversation','branch'])for(const worker of ['actor','target']){
  const s=setup({n:2}),a=peer(s),b=view(s).nativeSelectedId;select(s,a);
  const req=type==='social'?{type,targetId:b,actionId:'talk'}:type==='conversation'?{type,targetId:b,topicId:'daily'}:{type,targetId:b,actionId:'acquaint.introduce'};
  const x=enqueue(s,a,req,true);
  ok(s.t.transition(r=>working(r,worker==='actor'?a:b)));
  const r=s.t.root(),row=blockedActions(r.actionQueues,a)[0];
  assert.ok(row&&socialCommandBlockedByWork(r,a,row));
  const before=s.t.snapshot(),h=display(s,'retry','blocked',x.seq);
  assert.equal(execute(s,h).reason,'work-blocked');assert.equal(s.t.snapshot(),before);
  // Negative control: omitting actual UI work guard lets bare native retry succeed.
  const mutant=copy(r);assert.ok(retryBlockedAction(mutant.actionQueues,a,x.seq,mutant.minutes));
  assert.notEqual(bytes(mutant),before);
 }
});
test('actual eligible social retry matches full native projection',()=>{
 const s=setup({n:2}),a=peer(s),b=view(s).nativeSelectedId;select(s,a);
 const x=enqueue(s,a,{type:'conversation',targetId:b,topicId:'daily'},true),ref=copy(s.t.root());
 assert.ok(retryBlockedAction(ref.actionQueues,a,x.seq,ref.minutes));
 assert.equal(execute(s,display(s,'retry','blocked',x.seq)).ok,true);assert.equal(s.t.snapshot(),bytes(ref));
});
test('bound CAS-only native save and reopen, stale handle after actual readmission',()=>{
 const s=setup({mode:'bound'}),v=view(s);assert.deepEqual(v.localIds,['resident_3','resident_4']);assert.equal(v.people.find(x=>x.id==='alex').status,'archived');
 const a=peer(s);select(s,a);
 const x=enqueue(s,a),h=display(s,'remove','active',x.seq);ok(s.t.autosave());const original=s.t.source();
 assert.equal(ok(execute(s,h)).outcome,'native-confirmed');assert.equal(s.t.reopenSnapshot(),s.t.snapshot());
 const y=enqueue(s,a),old=display(s,'remove','active',y.seq);ok(s.t.autosave());ok(s.t.readmit('mira'));
 assert.equal(execute(s,old).ok,false);assert.equal(s.t.source(),original);assert.ok(residentIdsForSimulation(s.t.root()).includes('mira'));
});
test('bound quota and after-write fault fence all fixture ingress and actual session',()=>{
 for(const fault of ['quota','after-write']){
  const s=setup({mode:'bound'}),a=view(s).queueActorId,x=enqueue(s,a),y=enqueue(s,a,{type:'object',actionId:'shower'}),original=s.t.source();
  ok(s.t.autosave());const before=s.t.durable(),h=display(s,'remove','active',x.seq),j=display(s,'remove','active',y.seq);
  s.t.inject(fault);assert.equal(execute(s,h).reason,'unknown-outcome');
  assert.equal(s.t.durable()!==before,fault==='after-write');assert.equal(s.t.state().nativeVerified,false);assert.equal(s.t.state().pending,0);
  const live=s.t.snapshot(),durable=s.t.durable();
  assert.equal(execute(s,j).ok,false);assert.equal(s.renderer.display('remove','active',y.seq).ok,false);assert.equal(s.t.autosave().ok,false);
  let called=0;assert.equal(s.t.transition(()=>called++).ok,false);assert.equal(called,0);
  assert.equal(s.t.reload().ok,false);assert.equal(s.t.snapshot(),live);assert.equal(s.t.durable(),durable);assert.equal(s.t.source(),original);
  assert.equal(pendingActions(s.t.root().actionQueues,a)[0].seq,y.seq);
 }
});
test('internal fixture transition throw fences host and native session',()=>{
 const s=setup({mode:'bound'}),a=view(s).queueActorId,x=enqueue(s,a),h=display(s,'remove','active',x.seq);
 assert.equal(s.t.transition(()=>{throw Error('fixture transition exception');}).reason,'unknown-outcome');
 assert.equal(s.t.state().nativeVerified,false);assert.equal(execute(s,h).ok,false);assert.equal(s.t.autosave().ok,false);
});
test('prototype overhead measurement only, not a production threshold',()=>{
 for(const mode of ['v1','bound']){
  const s=setup({mode}),a=view(s).queueActorId,x=enqueue(s,a);
  const samples=[];for(let i=0;i<120;i++){const t=performance.now();view(s);samples.push(performance.now()-t);}
  samples.sort((a,b)=>a-b);
  const t=performance.now();for(let i=0;i<64;i++)display(s,'remove','active',x.seq);
  const display64Ms=performance.now()-t;assert.equal(s.t.state().pending,64);
  ok(s.renderer.view(a,a));assert.equal(s.t.state().pending,0);
  log('prototype-overhead',{mode,active:view(s).localIds.length,medianReadMs:samples[60],p95ReadMs:samples[114],display64Ms,heapUsed:process.memoryUsage().heapUsed,rss:process.memoryUsage().rss});
 }
});
