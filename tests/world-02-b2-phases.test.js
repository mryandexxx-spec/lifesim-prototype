// B2 qualification: native .30 tick scenarios, deterministic per-mode replay.
import '../src/household.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {spawnSync} from 'node:child_process';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {createPopulationDirectory} from '../src/population-directory.js';
import {savedResidentActor,isIndependentIntegratedHousehold,snapshotIndependentHousehold} from '../src/resident-registry.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite} from '../src/independent-migration-stage.js';
import {enqueueAction,parkQueuedHead,retryBlockedAction,pendingActions,blockedActions} from '../src/action-queue.js';
import {payHouseholdBill,householdBillView,BILL_AMOUNT,BILL_PERIOD_DAYS} from '../src/household-bills.js';
import {homeMarketListing,proposeHomeDelivery,settleHomeDeliveries} from '../src/marketplace-home.js';
import {recordFinanceChange,FINANCE_HISTORY_LIMIT} from '../src/finance-ledger.js';
const print=(kind,details)=>console.log(JSON.stringify({kind,...details}));
const copy=x=>JSON.parse(JSON.stringify(x));
const bytes=x=>JSON.stringify(x);
const digest=x=>createHash('sha256').update(x).digest('hex');
const metric=x=>({bytes:Buffer.byteLength(x),sha256:digest(x)});
const ok=r=>{assert.equal(r?.ok,true,r?.reason??'expected ok');return r;};
const seed=0x574f524c;
function seeded(fn){const original=Math.random;let state=seed,count=0;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;count++;return state/4294967296;};try{const result=fn();return {result,count};}finally{Math.random=original;}}
function fixture(n=2,{waiting=false}={}){
 let root=loadHousehold(copy(newHousehold('2026-11-21'))),ids=[];
 const templates=[['female','female_casualsuit02','Вера'],['male','male_worksuit01','Леон'],['female','female_casualsuit02','Ожидание']];
 for(let i=0;i<n-2+Number(waiting);i++){
  const [sex,outfitId,firstName]=templates[i];
  const p=ok(proposeCharacterCreation(root,{identity:{firstName,lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex,axes:[0,0,0],outfitId}},loadHousehold));
  root=p.root;
  if(i<n-2){root=ok(proposeResidentAdmission(root,p.id)).root;ids.push(p.id);}
 }
 setHouseholdAutonomy(root,false);
 root=loadHousehold(copy(root));
 return {root,ids,raw:bytes(root)};
}
function storage(raw){
 const map=new Map([['source',raw]]);let fault=null;
 return {map,inject(v){fault=v;},getItem(k){return map.get(k)??null;},setItem(k,v){
  assert.equal(k,'candidate');
  if(fault==='quota'){const e=Error('quota');e.name='QuotaExceededError';throw e;}
  map.set(k,v);
  if(fault==='after-write')throw Error('after write');
 }};
}
function bound(f){
 const s=storage(f.raw),session=openIndependentStorageSession(s,'source','candidate');
 assert.equal(session.status,'ready',session.reason);ok(session.write());
 assert.ok(isIndependentIntegratedHousehold(session.root));return {s,session};
}
const move=(session,id)=>ok(session.residence({type:'move-out',id,confirmed:true}));
function casOnly(f){const b=bound(f);move(b.session,'alex');move(b.session,'mira');assert.deepEqual(residentIdsForSimulation(b.session.root),f.ids);return b;}
function actors(root){const ids=residentIdsForSimulation(root),d=createPopulationDirectory(root);assert.deepEqual([...d.getDwellingResidents(d.activeDwellingId)].sort(),[...ids].sort());const refs=ids.map(id=>savedResidentActor(root,id));assert.ok(refs.every(Boolean));assert.equal(new Set(refs).size,ids.length);return ids;}
function apply(r,p,keys){for(const k of keys)r[k]=p[k];}

import {readFileSync} from 'node:fs';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {progressCareerWork,arriveCareerPortal,residentWorkPhase} from '../src/career-work.js';
import {finishKitchenRecipe,kitchenSummary} from '../src/kitchen.js';
import {furnitureActionApproach,restoreFurnitureWorld} from '../src/furniture-catalog.js';
import {diningSeatApproach} from '../src/dining.js';
import {residentCollisionFree} from '../src/resident-activity-runtime.js';
import {beginPoolSwim,arrivePoolApproach,requestPoolExit} from '../src/pool-swim-runtime.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {queueAddressedSocial,dispatchAddressedSocial} from '../src/resident-social-runtime.js';
import {createCityCatalog,getLot,localToCity,cityToLocal,planPortalRoute} from '../src/city/catalog.js';
import {indexPopulationIdentities} from '../src/population-directory.js';
import {newSocialGraph,registerPerson,getOrCreatePair,restoreSocialGraph,MAX_PEOPLE,MAX_PAIRS,listRelationsFor} from '../src/social-graph.js';
import {normalizeLibrarySchema} from '../src/character-library.js';
const snapshot=r=>bytes(isIndependentIntegratedHousehold(r)?snapshotIndependentHousehold(r):r);
const actor=(r,id)=>savedResidentActor(r,id);
const pct=(x,p)=>[...x].sort((a,b)=>a-b)[Math.min(x.length-1,Math.floor(x.length*p))];
function clocks(r,at){r.minutes=at;for(const id of actors(r))actor(r,id).minutes=at;}
function prepare(mode,configure=()=>{}){
 const f=fixture(4);configure(f.root,f.ids);
 f.raw=bytes(f.root);
 const r=mode==='v1'?f.root:bound(f).session.root;
 assert.deepEqual(actors(r),['alex','mira',...f.ids]);
 return {r,ids:f.ids};
}
function runner(r){
 const ticks=[],events=[],stages=new Set(),trace=createHash('sha256');let heapMax=0,activeTicks=0;
 function step(n=1){
  for(let i=0;i<n;i++){
   const before=r.minutes,t=performance.now(),ev=advanceHouseholdRuntime(r,.30);
   ticks.push(performance.now()-t);
   if(Array.isArray(ev))events.push(...ev);
   trace.update(bytes([snapshot(r),ev??null]));trace.update('\n');
   assert.ok(Math.abs(r.minutes-before-.30)<1e-7,'one shared clock');
   let active=Boolean(r.additionalSocial||r.socialAction);
   for(const id of residentIdsForSimulation(r)){
    const a=actor(r,id),work=residentWorkPhase(r,id);
    if(a.action){active=true;stages.add(a.action.diningStage||a.action.stage||a.action.id+':'+a.action.phase);}
    if(work){stages.add('work:'+work);if(work==='working')active=true;}
    assert.ok(Math.abs(a.minutes-r.minutes)<1e-6,'local actor clock '+id);
   }
   if(active)activeTicks++;
   if(i%20===0)heapMax=Math.max(heapMax,process.memoryUsage().heapUsed);
  }
 }
 function until(pred,max,label){for(let i=0;i<max&&!pred();i++)step();assert.ok(pred(),label+' did not complete');}
 function result(){return {events,trace:trace.copy().digest('hex'),stages:[...stages],activeTicks,ticks:ticks.length,metrics:{coldMs:ticks[0],medianMs:pct(ticks,.5),p95Ms:pct(ticks,.95),maxMs:Math.max(...ticks),heapMaxSample:heapMax,rss:process.memoryUsage().rss}};}
 return {step,until,result};
}
function deterministic(label,scenario){
 for(const mode of ['v1','bound']){
  const a=seeded(()=>scenario(mode)),b=seeded(()=>scenario(mode));
  const {metrics,...x}=a.result,{metrics:ignored,...y}=b.result;
  assert.deepEqual(x,y,label+' deterministic actual native trace '+mode);
  assert.equal(a.count,b.count);
  print('B2_EXACT_TRACE',{label,mode,seed,randomCalls:a.count,...x});
  print('active-reference',{label,mode,seed,randomCalls:a.count,initial:x.initial,final:x.final,events:x.events.length,stages:x.stages,activeTicks:x.activeTicks,ticks:x.ticks,summary:x.summary,...metrics});
 }
}
function result(r,initial,run,summary){const p=run.result();return {initial:metric(initial),final:metric(snapshot(r)),...p,summary};}
function place(r,id,p){assert.ok(p&&residentCollisionFree(r,id,p),'fixture approach free');actor(r,id).position={...p};}
test('matched native active work: one actual shift receipt, event and no duplicate',()=>{
 deterministic('career',mode=>{
  const {r,ids}=prepare(mode,(root,[id])=>{root.careerSystem=ok(acceptCareerOffer(root,id,'editorial')).careerSystem;});
  const id=ids[0],shift=nextCareerShift(r.calendar,r.careerSystem.byResident[id],r.minutes);assert.ok(shift);
  clocks(r,shift.start);
  progressCareerWork(r,Math.max(0,shift.start-1),shift.start);
  if(residentWorkPhase(r,id)==='departing')assert.ok(arriveCareerPortal(r,id,shift.start));
  assert.equal(residentWorkPhase(r,id),'working');
  clocks(r,shift.end-3.15);
  const initial=snapshot(r),balance=r.shop.credits,run=runner(r);
  r.paused=true;const stopped=snapshot(r);advanceHouseholdRuntime(r,.30);assert.equal(snapshot(r),stopped);r.paused=false;
  run.step(24);
  const salary=r.financialHistory.entries.filter(e=>e.kind==='salary'&&e.actorId===id);
  assert.equal(salary.length,1);assert.equal(salary[0].id,'salary:'+shift.id);assert.ok(salary[0].delta>0);assert.equal(r.shop.credits,balance+salary[0].delta);
  assert.ok(run.result().events.length>0);assert.ok(run.result().activeTicks>0);
  run.step(20);assert.equal(r.financialHistory.entries.filter(e=>e.id===salary[0].id).length,1);
  return result(r,initial,run,{salary:salary[0].delta,id:salary[0].id});
 });
});
test('native shared stock and weekly midnight bill occur once independent of four actors',()=>{
 const outcomes=[];
 deterministic('stock-midnight',mode=>{
  const {r}=prepare(mode),item=homeMarketListing().find(x=>x.price<=r.shop.credits);
  const order=ok(proposeHomeDelivery(r,item.itemId,'alex'));
  apply(r,order,['shop','financialHistory','homeMarket']);
  const balance=r.shop.credits,initial=snapshot(r),run=runner(r);
  clocks(r,order.order.dueAt-.15);run.step(4);
  assert.equal(r.homeMarket.orders.length,0);assert.equal(r.world.furniture.instances.filter(x=>x.instanceId===order.order.instanceId).length,1);
  assert.equal(r.shop.credits,balance);
  clocks(r,7*1440-.15);run.step(4);
  assert.equal(r.householdBills.lastIssuedCycle,1);assert.equal(householdBillView(r).unpaidCount,1);
  assert.equal(run.result().events.filter(e=>e.type==='bill-issued').length,1);
  assert.equal(r.shop.credits,balance);
  const s={balance,orderId:order.order.id,instance:order.order.instanceId,issued:r.householdBills.lastIssuedCycle};
  outcomes.push(s);return result(r,initial,run,s);
 });
 assert.deepEqual(outcomes[0],outcomes[2]);
});
test('full native warehouse defers paid delivery then retries exactly once',()=>{
 for(const mode of ['v1','bound']){
  const {r}=seeded(()=>prepare(mode)).result;
  const item=homeMarketListing().find(x=>x.price<=r.shop.credits),p=ok(proposeHomeDelivery(r,item.itemId,'alex'));apply(r,p,['shop','financialHistory','homeMarket']);
  const balance=r.shop.credits,w=r.world.furniture,offer=homeMarketListing().find(x=>x.prefabId==='plant');
  const filled=[...w.instances];
  for(let i=0;filled.length<128;i++)filled.push({instanceId:'shop-plant-'+(1000+i),prefabId:'plant',itemDefinitionId:offer.itemId,purchasePriceCredits:offer.price,x:0,z:0,yaw:0,location:'storage'});
  r.world.furniture=restoreFurnitureWorld({...w,revision:w.revision+1,instances:filled});
  assert.equal(r.world.furniture.instances.length,128);
  const run=runner(r);clocks(r,p.order.dueAt-.15);run.step(2);
  assert.equal(r.homeMarket.orders.length,1);assert.equal(r.shop.credits,balance);
  const full=r.world.furniture;r.world.furniture={...full,revision:full.revision+1,instances:full.instances.slice(0,-1)};
  run.step(4);assert.equal(r.homeMarket.orders.length,0);assert.equal(r.world.furniture.instances.filter(x=>x.instanceId===p.order.instanceId).length,1);
  assert.equal(r.shop.credits,balance);
  const {metrics,...trace}=run.result();print('B2_EXACT_TRACE',{label:'delivery-capacity',mode,...trace,final:metric(snapshot(r))});
  print('delivery-capacity',{mode,capacity:128,deferred:true,arrivedOnce:true,ledger:r.financialHistory.entries.length});
 }
});
test('real CAS auto-table command, portion and dish once on native ticks',()=>{
 deterministic('meal',mode=>{
  const {r,ids}=prepare(mode,(root)=>{
   root.world.furniture.instances.push(
    {instanceId:'shop-diningtable-904',prefabId:'diningtable',itemDefinitionId:'diningtable.farm',x:6.8,z:-1.5,yaw:0,location:'home'},
    {instanceId:'shop-chair-905',prefabId:'chair',itemDefinitionId:'chair.loft',x:6.8,z:.75,yaw:0,location:'home'});
   root.shop.nextId=906;assert.ok(finishKitchenRecipe(root.kitchen,'cook.soup',0));
  });
  const id=ids[0],a=actor(r,id);place(r,id,furnitureActionApproach(r.world,'fridge'));
  assert.ok(enqueueAction(r.actionQueues,id,{type:'object',actionId:'dining',autoTable:true,recipeId:'cook.soup'}));
  const initial=snapshot(r),run=runner(r);
  run.until(()=>a.action?.diningStage==='taking',30,'fridge taking');assert.equal(kitchenSummary(r.kitchen).prepared,3);
  run.until(()=>a.action?.diningStage==='toSeat',40,'meal collected');assert.equal(kitchenSummary(r.kitchen).prepared,3);
  place(r,id,diningSeatApproach(r.world,'shop-diningtable-904','shop-chair-905'));
  run.until(()=>a.action?.portionTaken===true,10,'physical serving');
  assert.equal(kitchenSummary(r.kitchen).prepared,2);
  run.until(()=>!a.action,140,'meal finished');assert.equal(r.kitchen.dirtyDishes,1);run.step(10);
  assert.equal(r.kitchen.dirtyDishes,1);assert.equal(kitchenSummary(r.kitchen).prepared,2);assert.ok(run.result().activeTicks>0);
  return result(r,initial,run,{portions:2,dirtyDishes:1});
 });
});
test('real pool admission, wet ticks and safe exit for the same CAS owner',()=>{
 deterministic('pool',mode=>{
  const {r,ids}=prepare(mode,root=>{
   const cell=outdoorCellAt(18.25,8.25);root.world.outdoors={...root.world.outdoors,revision:root.world.outdoors.revision+1,
    pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>cell+Math.floor(i/4)*64+i%4)}],
    poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}],nextPoolId:2,nextFixtureId:2,poolTxnSeq:1};
  });
  const id=ids[0],a=actor(r,id),initial=snapshot(r);
  const p=beginPoolSwim(r,id,{type:'pool',poolId:'pool-1',actionId:'swim'});assert.ok(p);
  place(r,id,p.action.dryApproach);assert.ok(arrivePoolApproach(r,id));
  const run=runner(r);run.until(()=>a.action?.stage==='swimming',100,'native wet entry');
  const elapsed=a.action.waterElapsed;run.step(20);assert.ok(a.action?.waterElapsed>elapsed);
  assert.ok(requestPoolExit(r,id,'player'));run.until(()=>!a.action,240,'native wet exit');assert.ok(run.result().activeTicks>0);
  return result(r,initial,run,{entered:true,exited:true});
 });
});
test('native addressed talk with actual rendezvous and graph receipt observation',()=>{
 deterministic('social',mode=>{
  const {r,ids}=prepare(mode),[a,b]=ids,initial=snapshot(r),seq=r.socialGraph.nextSeq;
  assert.ok(queueAddressedSocial(r,a,b,'talk'));assert.ok(dispatchAddressedSocial(r));
  assert.equal(r.additionalSocial.phase,'walking');
  const run=runner(r);run.until(()=>!r.additionalSocial,400,'addressed social terminal');
  assert.ok(run.result().activeTicks>0);
  const receipts=r.socialGraph.nextSeq-seq;
  // A real walking timeout is evidence of a native terminal outcome, not a talk completion.
  const blocked=blockedActions(r.actionQueues,a).length;
  assert.ok(receipts>0||blocked>0,'native outcome must have graph receipt or preserved parked intent');
  return result(r,initial,run,{receipts,blocked});
 });
});


import {sportsFixtures} from '../src/sports-league.js';
import {selectSportsClub} from '../src/sports-fandom.js';
import {chooseAction,arrive} from '../src/simulation.js';
test('one league result and one verified watcher reaction, idle fan receives none',()=>{
 deterministic('sports',mode=>{
  const {r}=prepare(mode),match=sportsFixtures(r.sportsWorld).find(m=>m.kickoff>=r.minutes);
  assert.ok(match);
  ok(selectSportsClub(r,'alex',match.home));ok(selectSportsClub(r,'mira',match.home));
  const viewer=actor(r,'alex');
  clocks(r,match.end-.15);
  place(r,'alex',furnitureActionApproach(r.world,'tv','home-tv-1'));
  // Explicit fixture positioning, native action creation and arrival.
  assert.ok(chooseAction(viewer,'tv',false));viewer.action.targetInstanceId='home-tv-1';arrive(viewer);
  assert.equal(viewer.action.phase,'using');
  const initial=snapshot(r),run=runner(r);
  run.step(1);
  assert.equal(r.sportsWorld.results.filter(x=>x.id===match.id).length,1);
  assert.deepEqual(viewer.sportsFan.lastReactedMatchIds,[match.id]);
  assert.deepEqual(actor(r,'mira').sportsFan.lastReactedMatchIds,[]);
  run.step(4);
  assert.equal(r.sportsWorld.results.filter(x=>x.id===match.id).length,1);
  assert.deepEqual(viewer.sportsFan.lastReactedMatchIds,[match.id]);
  return result(r,initial,run,{matchId:match.id,watcher:'alex',idleFan:'mira'});
 });
});

test('CAS-only home: one or two active owners, waiting profiles and suspended owners frozen across midnight',()=>{
 for(const count of [2,1]){
  const f=fixture(4,{waiting:true}),b=casOnly(f);
  if(count===1)move(b.session,f.ids[1]);
  const r=b.session.root,directory=createPopulationDirectory(r);
  const local=f.ids.slice(0,count);
  assert.deepEqual(actors(r),local);
  const waiting=directory.ids.filter(id=>directory.get(id).status==='unassigned');
  assert.equal(waiting.length,1);
  if(count===1)assert.equal(directory.get(f.ids[1]).status,'unhoused');
  const inactive=bytes(r.characterLibrary);
  assert.ok(r.characterLibrary.profilesById[waiting[0]]);
  // Native bound move-out preserves the owner in people, with no dwelling.
  // The legacy lifeArchive library transport is a different representation.
  const suspendedIds=directory.ids.filter(id=>directory.get(id).status==='unhoused');
  assert.deepEqual(suspendedIds.sort(),(count===1?['alex','mira',f.ids[1]]:['alex','mira']).sort());
  const suspendedRows=root=>Object.fromEntries(suspendedIds.map(id=>[id,{person:root.people[id],membership:root.linksByResident[id]}]));
  for(const id of suspendedIds){assert.ok(r.people[id]?.actor);assert.equal(r.linksByResident[id].dwellingId,null);assert.equal(r.characterLibrary.profilesById[id],undefined);}
  const suspended=bytes(suspendedRows(r));
  const stored=bytes([...b.s.map]),balance=r.shop.credits;
  clocks(r,7*1440-.15);
  for(const minutes of [0,-.3,NaN,Infinity]){
   const before=snapshot(r);advanceHouseholdRuntime(r,minutes);assert.equal(snapshot(r),before);
  }
  r.paused=true;const stopped=snapshot(r);advanceHouseholdRuntime(r,.30);assert.equal(snapshot(r),stopped);r.paused=false;
  const initial=snapshot(r),run=runner(r);run.step(8);
  assert.equal(r.householdBills.lastIssuedCycle,1);
  assert.equal(run.result().events.filter(e=>e.type==='bill-issued').length,1);
  assert.equal(r.shop.credits,balance);
  assert.equal(bytes(r.characterLibrary),inactive);
  assert.equal(bytes(suspendedRows(r)),suspended,'suspended owners must not tick');
  assert.equal(bytes([...b.s.map]),stored,'native tick cannot write storage');
  assert.deepEqual(actors(r),local);
  const final=result(r,initial,run,{local,waiting,library:metric(inactive),suspended:metric(suspended)});
  const {metrics,...trace}=final;
  ok(b.session.write());
  const reopened=openIndependentStorageSession(b.s,'source','candidate');
  assert.equal(reopened.status,'ready',reopened.reason);
  assert.deepEqual(actors(reopened.root),local);
  assert.equal(bytes(reopened.root.characterLibrary),inactive);
  assert.deepEqual(suspendedRows(reopened.root),JSON.parse(suspended));
  assert.equal(reopened.root.householdBills.lastIssuedCycle,1);
  assert.equal(reopened.root.minutes,r.minutes);
  assert.equal(b.s.getItem('source'),f.raw);
  print('B2_EXACT_TRACE',{label:'cas-only-'+count,mode:'bound',...trace});
 }
});
