import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,tickHousehold} from '../src/household.js';
import {enqueueAction,restoreActionQueues,dispatchActionQueues} from '../src/action-queue.js';
import {chooseAction} from '../src/simulation.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {isWalkable} from '../src/navigation.js';
import {beginPoolSwim,canBeginPoolSwim,arrivePoolApproach,requestPoolExit,
  SWIM_MINUTES,SWIM_EFFECTS,SWIM_MAX_WAIT_MINUTES} from '../src/pool-swim-runtime.js';

const cell=outdoorCellAt(18.25,8.25);
const shape=(width=4,height=4)=>Array.from({length:width*height},(_,i)=>
  cell+Math.floor(i/width)*64+i%width).sort((a,b)=>a-b);
const fixture=(kind,edgeCell=cell,side='west',n=1)=>({
  fixtureId:'fixture-'+n,poolId:'pool-1',kind,edgeCell,side,
  purchasePriceCredits:kind==='ladder'?120:kind==='steps'?180:400
});
function home({width=4,height=4,equipment=[fixture('ladder')]}={}){
  const root=newHousehold();
  root.world.outdoors={...root.world.outdoors,
    revision:root.world.outdoors.revision+1,
    pools:[{poolId:'pool-1',cells:shape(width,height)}],
    poolFixtures:equipment};
  return root;
}
function begin(root,id='alex',command={poolId:'pool-1',actionId:'swim'}){
  const plan=beginPoolSwim(root,id,command);
  assert.ok(plan, 'must have dry path and a valid D2a pool slot');
  const actor=id==='alex'?root:root.otherSim;
  // Headless arrival mirrors the existing game.js land A* follower.
  assert.ok(plan.landPath.length>0);
  actor.position={...plan.action.dryApproach};
  assert.equal(arrivePoolApproach(root,id),true);
  return plan;
}
function reach(root,id='alex',stage='swimming',limit=100){
  const actor=id==='alex'?root:root.otherSim;
  for(let i=0;i<limit&&actor.action?.stage!==stage;i++)tickHousehold(root,1);
  assert.equal(actor.action?.stage,stage);
  return actor.action;
}
function finish(root,id='alex',limit=160){
  const actor=id==='alex'?root:root.otherSim;
  for(let i=0;i<limit&&actor.action;i++)tickHousehold(root,1);
  assert.equal(actor.action,null);
}
const copy=o=>JSON.parse(JSON.stringify(o));

test('D2b full lifecycle: real D2a land/wet route, 45 credited water minutes, safe dry exit',()=>{
  const s=home(),start=begin(s);
  assert.equal(start.action.stage,'waiting');
  assert.equal(start.action.phase,'using');
  const a=reach(s);
  assert.equal(a.waterCell,a.slotAnchor);
  assert.ok(a.entryWetPath.length>1);
  assert.equal(a.waterElapsed,0);
  const before=copy(s),control=copy(s);
  control.action=null;
  tickHousehold(control,SWIM_MINUTES);
  tickHousehold(s,SWIM_MINUTES);
  assert.equal(s.action.stage,'exiting');
  assert.equal(s.action.waterElapsed,SWIM_MINUTES);
  for(const [need,delta] of Object.entries(SWIM_EFFECTS))
    assert.ok(Math.abs((s.needs[need]-control.needs[need])-delta)<.02,
      need+' effect only during verified swim');
  assert.ok(s.action.waterCell!==undefined);
  finish(s);
  assert.ok(isWalkable(s.position.x,s.position.z,s.world));
  assert.equal(s.version,1);
  assert.equal(s.shop.credits,before.shop.credits);
});

test('D2b one ladder serializes transitions, but two non-overlapping slots permit concurrency',()=>{
  const s=home();
  begin(s,'alex');
  tickHousehold(s,1); // first actor has entered the exclusive transition
  assert.equal(s.action.stage,'entering');
  assert.equal(canBeginPoolSwim(s,'mira',{poolId:'pool-1',actionId:'swim'}),false);
  reach(s);
  const b=begin(s,'mira');
  assert.ok(!s.action.slotCells.some(c=>b.action.slotCells.includes(c)));
  assert.notEqual(s.action.slotId,b.action.slotId);
  reach(s,'mira');
  assert.equal(s.action.stage,'swimming');
  assert.equal(s.otherSim.action.stage,'swimming');
  tickHousehold(s,4);
  assert.ok(s.action.waterElapsed>0&&s.otherSim.action.waterElapsed>0);
});

test('D2b minimum footprint has one slot, second resident remains queued without overtaking',()=>{
  const s=home({width:2,height:4});
  begin(s);
  reach(s);
  assert.equal(canBeginPoolSwim(s,'mira',{poolId:'pool-1',actionId:'swim'}),false);
  const queued=enqueueAction(s.actionQueues,'mira',{
    type:'pool',poolId:'pool-1',actionId:'swim',queuedAt:s.minutes});
  assert.ok(queued);
  assert.equal(s.actionQueues.byResident.mira.length,1);
  assert.equal(s.otherSim.action,null);
  finish(s);
  assert.ok(canBeginPoolSwim(s,'mira',{poolId:'pool-1',actionId:'swim'}));
});

test('D2b rejects tired or toilet-critical swimmers without touching needs',()=>{
  const s=home(),before=copy(s);
  s.needs.energy=29;
  assert.equal(canBeginPoolSwim(s,'alex',{poolId:'pool-1',actionId:'swim'}),false);
  s.needs.energy=85;s.needs.bladder=24;
  assert.equal(beginPoolSwim(s,'alex',{poolId:'pool-1',actionId:'swim'}),null);
  assert.equal(s.action,null);
  assert.deepEqual(s.world,before.world);
});

test('D2b emergency energy and bladder requests exit instead of clearing actor underwater',()=>{
  for(const need of ['energy','bladder']){
    const s=home();
    begin(s);reach(s);
    s.needs[need]=need==='energy'?11:9;
    tickHousehold(s,1);
    assert.equal(s.action?.stage,'exiting');
    assert.equal(s.action?.exitRequested,'urgent-needs');
    finish(s);
    assert.ok(isWalkable(s.position.x,s.position.z,s.world));
  }
});

test('D2b player cancellation before entry and during water does not award future benefits',()=>{
  const waiting=home();
  begin(waiting);
  assert.equal(requestPoolExit(waiting,'alex','cancelled'),true);
  assert.equal(waiting.action,null);
  const s=home();begin(s);reach(s);
  const before=s.needs.fun;
  assert.equal(requestPoolExit(s,'alex','cancelled'),true);
  assert.equal(s.action.stage,'exiting');
  finish(s);
  assert.ok(s.needs.fun<=before,'no extra fun granted after cancellation');
});

test('D2b removal of pool or ladder during swim recovers to safe dry ground without reward',()=>{
  const s=home();begin(s);reach(s);
  const before=s.needs.fun;
  s.world.outdoors.pools=[];
  s.world.outdoors.poolFixtures=[];
  s.world.outdoors.revision++;
  tickHousehold(s,1);
  assert.equal(s.action,null);
  assert.ok(isWalkable(s.position.x,s.position.z,s.world));
  assert.ok(s.needs.fun<=before);
  const t=home();begin(t);reach(t);
  t.world.outdoors.poolFixtures=[];
  tickHousehold(t,1);
  assert.equal(t.action.stage,'recovering');
  for(let i=0;i<SWIM_MAX_WAIT_MINUTES+20&&t.action;i++)tickHousehold(t,1);
  assert.equal(t.action,null);
  assert.ok(isWalkable(t.position.x,t.position.z,t.world));
});

test('D2b pause freezes all actors, elapsed water rewards and clock',()=>{
  const s=home();begin(s);reach(s);
  s.paused=true;
  const snap=copy(s);
  tickHousehold(s,50);
  assert.deepEqual(s,snap);
  s.paused=false;
  tickHousehold(s,3);
  assert.equal(s.action.waterElapsed,3);
});

test('D2b fixed simulation time is invariant under x3 frame budgets',()=>{
  const s=home();begin(s);reach(s);
  const t=copy(s);
  tickHousehold(s,3);
  for(let i=0;i<3;i++)tickHousehold(t,1);
  assert.ok(Math.abs(s.action.waterElapsed-t.action.waterElapsed)<1e-6);
  for(const key of ['fun','energy','hygiene','bladder'])
    assert.ok(Math.abs(s.needs[key]-t.needs[key])<1e-5,key);
});

test('D2b v1 reload resumes validated wet position and rejects conflicting/corrupt saved slots',()=>{
  const s=home();begin(s);reach(s);tickHousehold(s,7);
  const restored=loadHousehold(copy(s));
  assert.equal(restored.version,1);
  assert.equal(restored.action?.id,'swim');
  assert.equal(restored.action.waterElapsed,7);
  assert.equal(restored.action.waterCell,s.action.waterCell);
  tickHousehold(restored,1);
  assert.equal(restored.action.waterElapsed,8);
  assert.deepEqual(restored.shop,s.shop);
  const corrupt=copy(s);
  corrupt.action.slotCells=[-1,-2];
  const repaired=loadHousehold(corrupt);
  assert.equal(repaired.action,null);
  assert.ok(isWalkable(repaired.position.x,repaired.position.z,repaired.world));
  assert.equal(repaired.otherSim.needs.energy,s.otherSim.needs.energy);
});

test('D2b older saves, existing queues and ordinary furniture action remain functional',()=>{
  const old=newHousehold();
  const r=loadHousehold(copy(old));
  assert.equal(r.action,null);
  assert.equal((r.world.outdoors.pools||[]).length,0);
  const item=enqueueAction(r.actionQueues,'alex',{type:'object',actionId:'sofa'});
  assert.equal(item.type,'object');
  assert.equal(enqueueAction(r.actionQueues,'alex',{type:'object',actionId:'swim'}),null);
  assert.equal(chooseAction(r,'swim'),false,'generic action constructor must not bypass the pool planner');
  assert.equal(restoreActionQueues(copy(r.actionQueues),['alex','mira']).byResident.alex[0].seq,item.seq);
  tickHousehold(r,1);
  assert.equal(r.version,1);
  assert.equal(r.otherSim.minutes,r.minutes);
});

test('D2b pool FIFO persisted timestamp and cancellation during approach are bounded',()=>{
  const s=home();
  const item=enqueueAction(s.actionQueues,'alex',{type:'pool',poolId:'pool-1',
    actionId:'swim',queuedAt:s.minutes});
  const next=enqueueAction(s.actionQueues,'mira',{type:'pool',poolId:'pool-1',
    actionId:'swim',queuedAt:s.minutes});
  assert.ok(next.seq>item.seq);
  assert.deepEqual(restoreActionQueues(copy(s.actionQueues),['alex','mira']),s.actionQueues);
  const begun=beginPoolSwim(s,'alex',item);
  assert.ok(begun);
  assert.equal(s.action.stage,'approaching');
  assert.equal(requestPoolExit(s,'alex','player'),true);
  assert.equal(s.action,null);
  assert.equal(s.otherSim.action,null);
});


test('D2b walking and queued swimmer become too exhausted before entering: never jump into pool',()=>{
  const s=home();
  const plan=beginPoolSwim(s,'alex',{poolId:'pool-1',actionId:'swim'});
  assert.ok(plan);
  s.needs.energy=29;
  tickHousehold(s,1);
  assert.equal(s.action,null);
  assert.ok(isWalkable(s.position.x,s.position.z,s.world));
  const t=home();begin(t);
  t.needs.bladder=24;
  tickHousehold(t,1);
  assert.equal(t.action,null);
  assert.ok(isWalkable(t.position.x,t.position.z,t.world));
});

test('D2b missing pool and fixture commands are pruned on reload; D2a queue gains finite timestamp',()=>{
  const s=home();
  enqueueAction(s.actionQueues,'alex',{type:'pool',poolId:'pool-1',actionId:'swim'});
  const r=loadHousehold(copy(s));
  assert.equal(r.actionQueues.byResident.alex.length,1);
  assert.equal(r.actionQueues.byResident.alex[0].queuedAt,r.minutes);
  const removed=copy(s);removed.world.outdoors.poolFixtures=[];
  assert.equal(loadHousehold(removed).actionQueues.byResident.alex.length,0);
  removed.world.outdoors.pools=[];
  assert.equal(loadHousehold(removed).actionQueues.byResident.alex.length,0);
});

import {playerPoolStopAllowed,applyPlayerPoolStop,prepareV1PlayerPoolStop,commitV1PlayerPoolStop,createPlayerPoolStopIntent} from '../src/resident-activity-runtime.js';
import {writeV1Save} from '../src/qsk-09-save-safety.js';

test('WORLD STOP-POOL A: genuine dry and wet player exits are detached, exact native owner edits',()=>{
 for(const id of ['alex','mira'])for(const stage of ['approaching','waiting','swimming']){
  const root=home(),actor=id==='alex'?root:root.otherSim;
  if(stage==='approaching')assert.ok(beginPoolSwim(root,id,{poolId:'pool-1',actionId:'swim'}));
  else{begin(root,id);if(stage==='swimming')reach(root,id);}
  const action=actor.action,old=copy(root),expected=copy(root);
  assert.equal(action.stage,stage);
  assert.equal(playerPoolStopAllowed(root,id,action),true);
  assert.equal(playerPoolStopAllowed(root,id==='alex'?'mira':'alex',action),false);
  assert.equal(playerPoolStopAllowed(root,id,{...action}),false);
  assert.equal(playerPoolStopAllowed(root,'resident_999',action),false);
  assert.equal(requestPoolExit(expected,id,'cancelled'),true);
  const proposed=prepareV1PlayerPoolStop(root,id,action);
  assert.equal(proposed.ok,true,proposed.reason);
  assert.deepEqual(proposed.next,expected);assert.deepEqual(copy(root),old);
  assert.equal(applyPlayerPoolStop(root,id,action),true);
  assert.deepEqual(copy(root),expected);
  assert.equal(applyPlayerPoolStop(root,id,action),false);
  if(stage==='swimming'){
   assert.equal(actor.action.stage,'exiting');assert.equal(actor.action.exitRequested,'cancelled');
   assert.equal(actor.action.waterCell,action.waterCell);
   const reloaded=loadHousehold(copy(root)),reloadedActor=id==='alex'?reloaded:reloaded.otherSim;
   assert.equal(reloadedActor.action.stage,'exiting');
   assert.equal(reloadedActor.action.exitRequested,'cancelled');
   const fun=reloadedActor.needs.fun;finish(reloaded,id);
   assert.ok(isWalkable(reloadedActor.position.x,reloadedActor.position.z,reloaded.world));
   assert.ok(reloadedActor.needs.fun<=fun);
  }else assert.equal(actor.action,null);
 }
});
test('WORLD STOP-POOL A: confirmed V1 write precedes adoption; quota and stale identity cannot mutate the live root',()=>{
 for(const fault of ['none','quota','after-throw','adopt']){
  const root=home();begin(root);reach(root);
  const action=root.action,old=copy(root),candidate=prepareV1PlayerPoolStop(root,'alex',action);
  assert.equal(candidate.ok,true,candidate.reason);
  let bytes=JSON.stringify(root),writes=0,fences=0;
  const adapter={getItem:()=>bytes,setItem(k,v){
   writes++;if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
   bytes=v;if(fault==='after-throw')throw Error('after write');
  }};
  const commit=next=>{
   const saved=writeV1Save(adapter,'source',next);
   if(saved.ok&&fault==='adopt')root.action={...action};
   return saved;
  };
  assert.equal(commitV1PlayerPoolStop(root,'mira',action,commit,()=>fences++).ok,false);
  assert.equal(writes,0);assert.deepEqual(copy(root),old);
  const result=commitV1PlayerPoolStop(root,'alex',action,commit,()=>fences++);
  assert.equal(writes,1);
  if(fault==='quota'){
   assert.equal(result.reason,'quota');assert.deepEqual(JSON.parse(bytes),old);assert.deepEqual(copy(root),old);
  }else{
   assert.deepEqual(JSON.parse(bytes),candidate.next);
   if(fault==='none'){assert.equal(result.ok,true);assert.deepEqual(copy(root),candidate.next);}
   else{assert.equal(result.reason,'uncertain-write');assert.deepEqual(copy(root),old);}
   const reopened=loadHousehold(JSON.parse(bytes));
   assert.equal(reopened.action.stage,'exiting');assert.equal(reopened.action.exitRequested,'cancelled');
  }
  assert.equal(fences,fault==='adopt'?1:0);
 }
});
test('WORLD STOP-POOL A: natural safe exit is not restarted by a player cancellation',()=>{
 const root=home();begin(root);reach(root);tickHousehold(root,SWIM_MINUTES);
 const a=root.action;assert.equal(a.stage,'exiting');assert.equal(a.exitRequested,null);
 const expected=copy(root);expected.action.exitRequested='cancelled';
 const p=prepareV1PlayerPoolStop(root,'alex',a);
 assert.equal(p.ok,true,p.reason);assert.deepEqual(p.next,expected);
 assert.equal(applyPlayerPoolStop(root,'alex',a),true);
 assert.deepEqual(copy(root),expected);
 assert.equal(applyPlayerPoolStop(root,'alex',a),false);
});

import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {snapshotIndependentHousehold,activeResidentActor} from '../src/resident-registry.js';
import {setHouseholdAutonomy} from '../src/household.js';
import {setIndependentHouseholdControls,tickIndependentSoloHousehold} from '../src/resident-activity-runtime.js';
function boundPoolFixture(id,stage){
 const seed=loadHousehold(copy(home()));setHouseholdAutonomy(seed,false);
 const source=JSON.stringify(seed),map=new Map([['source',source]]);
 let fault='none',writes=0;
 const st={getItem:k=>map.get(k)??null,setItem(k,v){
  assert.equal(k,'bound');writes++;
  if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
  map.set(k,v);if(fault==='after-throw')throw Error('after write');
 }};
 const s=openIndependentStorageSession(st,'source','bound');assert.equal(s.status,'ready',s.reason);
 assert.equal(s.write().ok,true);
 const root=s.root;assert.ok(setIndependentHouseholdControls(root,{paused:false,autonomy:false}));
 const actor=activeResidentActor(root,id),plan=beginPoolSwim(root,id,{poolId:'pool-1',actionId:'swim'});
 assert.ok(plan);
 if(stage!=='approaching'){
  actor.position={...plan.action.dryApproach};assert.ok(arrivePoolApproach(root,id));
  for(let i=0;i<100&&actor.action?.stage!==stage;i++)assert.equal(tickIndependentSoloHousehold(root,1),true);
 }
 assert.equal(actor.action?.stage,stage);
 assert.ok(setIndependentHouseholdControls(root,{paused:true}));
 const saved=s.write();assert.equal(saved.ok,true,saved.reason);
 return {s,st,root,actor,map,source,arm(f){fault=f;writes=0;},writes:()=>writes};
}
test('WORLD STOP-POOL B: exact native bound owner delta and safe reload in dry and wet phases',()=>{
 for(const id of ['alex','mira'])for(const stage of ['approaching','waiting','swimming']){
  const f=boundPoolFixture(id,stage),{s,root,actor,st}=f,a=actor.action;
  const before=snapshotIndependentHousehold(root),expected=copy(before),row=expected.people[id].actor;
  if(stage==='swimming'){
   Object.assign(row.action,{exitRequested:'cancelled',stage:'exiting',waitElapsed:0,exitWetPath:null,phase:'using'});
  }else{
   row.action=null;row.event='Плавание отменено до входа';row.autonomy.nextAt=Math.max(row.autonomy.nextAt||0,root.minutes+7);
  }
  f.arm('none');
  assert.equal(s.stopPlayerPoolAction(root,id==='alex'?'mira':'alex',a).ok,false);
  assert.equal(s.stopPlayerPoolAction(root,id,{...a}).ok,false);
  assert.equal(f.writes(),0);assert.deepEqual(snapshotIndependentHousehold(root),before);
  const saved=s.stopPlayerPoolAction(root,id,a);assert.equal(saved.ok,true,saved.reason);
  assert.equal(f.writes(),1);assert.deepEqual(snapshotIndependentHousehold(root),expected);
  assert.equal(s.stopPlayerPoolAction(root,id,a).ok,false);assert.equal(f.writes(),1);
  assert.equal(st.getItem('source'),f.source);
  const reopened=openIndependentStorageSession(st,'source','bound');assert.equal(reopened.status,'ready',reopened.reason);
  assert.deepEqual(snapshotIndependentHousehold(reopened.root),expected);
  if(stage==='swimming'){
   const restored=activeResidentActor(reopened.root,id);
   assert.ok(setIndependentHouseholdControls(reopened.root,{paused:false,autonomy:false}));
   const fun=restored.needs.fun;
   for(let i=0;i<160&&restored.action;i++)assert.equal(tickIndependentSoloHousehold(reopened.root,1),true);
   assert.equal(restored.action,null);assert.ok(isWalkable(restored.position.x,restored.position.z,reopened.root.world));assert.ok(restored.needs.fun<=fun);
  }
 }
});
test('WORLD STOP-POOL B: bound quota and uncertain write retain live swimmer, fence and reopen',()=>{
 for(const fault of ['quota','after-throw']){
  const f=boundPoolFixture('alex','swimming'),{s,root,actor,st}=f;
  const before=snapshotIndependentHousehold(root),prior=st.getItem('bound'),a=actor.action;
  f.arm(fault);const result=s.stopPlayerPoolAction(root,'alex',a);
  assert.equal(result.ok,false);assert.equal(f.writes(),1);assert.deepEqual(snapshotIndependentHousehold(root),before);
  assert.equal(st.getItem('source'),f.source);
  if(fault==='quota'){
   assert.equal(result.reason,'quota');assert.equal(s.locked,false);assert.equal(st.getItem('bound'),prior);
   f.arm('none');const retry=s.stopPlayerPoolAction(root,'alex',a);assert.equal(retry.ok,true,retry.reason);assert.equal(f.writes(),1);
  }else{
   assert.equal(result.reason,'uncertain-write');assert.equal(s.locked,true);assert.equal(s.uncertain,true);
   f.arm('none');assert.equal(s.stopPlayerPoolAction(root,'alex',a).ok,false);assert.equal(s.write().ok,false);assert.equal(f.writes(),0);
  }
  const reopened=openIndependentStorageSession(st,'source','bound');assert.equal(reopened.status,'ready',reopened.reason);
  const expected=copy(before);
  Object.assign(expected.people.alex.actor.action,{exitRequested:'cancelled',stage:'exiting',waitElapsed:0,exitWetPath:null,phase:'using'});
  assert.deepEqual(snapshotIndependentHousehold(reopened.root),expected);
 }
});

import {readFileSync} from 'node:fs';
test('WORLD STOP-POOL C: rendered single-use swim intent refuses replaced run, owner, root, surface, expiry and replay',()=>{
 const r=home();begin(r);reach(r);
 let c={root:r,residentId:'alex',actor:r,surface:'queue',ready:true},clock=0;
 const issue=()=>{const f=createPlayerPoolStopIntent(c,()=>clock);assert.ok(f);return f;};
 let f=issue();assert.equal(f({...c,surface:'profile'}).ok,false);assert.equal(f(c).ok,false);
 f=issue();assert.equal(f({...c,residentId:'mira'}).ok,false);
 f=issue();assert.equal(f({...c,ready:false}).ok,false);
 f=issue();assert.equal(f({...c,root:copy(r)}).ok,false);
 f=issue();const a=r.action;r.action={...a};assert.equal(f(c).ok,false);r.action=a;
 f=issue();a.runId+='x';assert.equal(f(c).ok,false);a.runId=a.runId.slice(0,-1);
 f=issue();clock=30001;assert.equal(f(c).ok,false);clock=0;
 f=issue();assert.equal(f(c).action,a);assert.equal(f(c).ok,false);
 assert.equal(createPlayerPoolStopIntent({...c,ready:false}),null);
});
test('WORLD STOP-POOL C: native queue/profile/ground use common confirmed transaction, not direct exit and save',()=>{
 const g=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 for(const surface of ['queue','profile','ground']){
  assert.ok(g.includes("createPlayerPoolStopIntent(stopContext('"+surface+"'))"));
  assert.ok(g.includes("executePlayerPoolStop(poolIntent,'"+surface+"',"));
 }
 assert.match(g,/independentStorageSession\.stopPlayerPoolAction\(game,id,action\)/);
 assert.match(g,/commitV1PlayerPoolStop\(game,id,action,next=>writeGameCandidate\(next\),fenceUncertainV1Write\)/);
 assert.doesNotMatch(g,/requestPoolExit\(game,/);
 assert.match(g,/groundWalkOffer!==renderedOffer/);
});
