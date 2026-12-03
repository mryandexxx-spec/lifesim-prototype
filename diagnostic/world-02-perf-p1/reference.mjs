// Native reference only: no production changes and no candidate adapter.
import '../../src/household.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {spawnSync} from 'node:child_process';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../../src/household.js';
import {createProfile} from '../../src/trait-catalog.js';
import {proposeCharacterCreation} from '../../src/character-library.js';
import {proposeResidentAdmission} from '../../src/a5-admission.mjs';
import {createPopulationDirectory} from '../../src/population-directory.js';
import {savedResidentActor,isIndependentIntegratedHousehold,snapshotIndependentHousehold} from '../../src/resident-registry.js';
import {residentIdsForSimulation} from '../../src/resident-activity-runtime.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite} from '../../src/independent-migration-stage.js';
import {enqueueAction,parkQueuedHead,retryBlockedAction,pendingActions,blockedActions} from '../../src/action-queue.js';
import {payHouseholdBill,householdBillView,BILL_AMOUNT,BILL_PERIOD_DAYS} from '../../src/household-bills.js';
import {homeMarketListing,proposeHomeDelivery,settleHomeDeliveries} from '../../src/marketplace-home.js';
import {recordFinanceChange,FINANCE_HISTORY_LIMIT} from '../../src/finance-ledger.js';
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
import {acceptCareerOffer} from '../../src/career-job-board.js';
import {nextCareerShift} from '../../src/career-scheduler.js';
import {progressCareerWork,arriveCareerPortal,residentWorkPhase} from '../../src/career-work.js';
import {finishKitchenRecipe,kitchenSummary} from '../../src/kitchen.js';
import {furnitureActionApproach,restoreFurnitureWorld} from '../../src/furniture-catalog.js';
import {diningSeatApproach} from '../../src/dining.js';
import {residentCollisionFree} from '../../src/resident-activity-runtime.js';
import {beginPoolSwim,arrivePoolApproach,requestPoolExit} from '../../src/pool-swim-runtime.js';
import {outdoorCellAt} from '../../src/lot-surface.js';
import {queueAddressedSocial,dispatchAddressedSocial} from '../../src/resident-social-runtime.js';
import {createCityCatalog,getLot,localToCity,cityToLocal,planPortalRoute} from '../../src/city/catalog.js';
import {indexPopulationIdentities} from '../../src/population-directory.js';
import {newSocialGraph,registerPerson,getOrCreatePair,restoreSocialGraph,MAX_PEOPLE,MAX_PAIRS,listRelationsFor} from '../../src/social-graph.js';
import {normalizeLibrarySchema} from '../../src/character-library.js';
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
 const ticks=[],events=[],stages=new Set();let heapMax=0,activeTicks=0;
 function step(n=1){
  for(let i=0;i<n;i++){
   const before=r.minutes,t=performance.now(),ev=advanceHouseholdRuntime(r,.30);
   ticks.push(performance.now()-t);
   if(Array.isArray(ev))events.push(...ev);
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
 function result(){return {events,stages:[...stages],activeTicks,ticks:ticks.length,metrics:{coldMs:ticks[0],medianMs:pct(ticks,.5),p95Ms:pct(ticks,.95),maxMs:Math.max(...ticks),heapMaxSample:heapMax,rss:process.memoryUsage().rss}};}
 return {step,until,result};
}
function deterministic(label,scenario){
 for(const mode of ['v1','bound']){
  const a=seeded(()=>scenario(mode)),b=seeded(()=>scenario(mode));
  const {metrics,...x}=a.result,{metrics:ignored,...y}=b.result;
  assert.deepEqual(x,y,label+' deterministic actual native trace '+mode);
  assert.equal(a.count,b.count);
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
const template=readFileSync(new URL('../../tests/fixtures/world-02-b0-r4.json',import.meta.url));
assert.equal(digest(template),'7afae295207eb0ffcc29c19c2c579795af1bb26addb142cdde2154e67f092b4a');
test('B0 structural catalog and directory reads at 10/50/100 districts; no remote ticks',()=>{
 const tpl=JSON.parse(template),lot=tpl.lots.find(x=>x.id==='lot-third');
 for(const n of [10,50,100]){
  const raw={schema:1,cityId:'scale-city',revision:1,districts:[],lots:[],portals:[],edges:[],legacyMappings:[]},rows=[];
  for(let i=0;i<n;i++){
   const districtId='district-'+i;raw.districts.push({id:districtId,nameKey:'name.'+districtId,transform:{x:i*80,z:i%3*70,yaw:(i%4)*Math.PI/2},available:true});
   for(let j=0;j<2;j++){
    const id='lot-'+i+'-'+j,home='dwelling_'+i+'_'+j;
    raw.lots.push({...copy(lot),id,districtId,addressKey:'address.'+id,transform:{x:j*25,z:0,yaw:0}});
    raw.portals.push({id:'portal-'+i+'-'+j,lotId:id,point:{x:lot.bounds.minX,z:lot.bounds.minZ}});
    for(let k=0;k<2;k++)rows.push({id:'person_'+i+'_'+j+'_'+k,firstName:'Person '+i+' '+j+' '+k,lastName:'Test',origin:'world',source:'world',familyId:'family_'+i+'_'+j,dwellingId:home,hasLived:true});
   }
   if(i)raw.edges.push({id:'edge-'+i,from:'portal-'+(i-1)+'-0',to:'portal-'+i+'-0',cost:1,enabled:true});
  }
  for(const [id,hasLived] of [['waiting',false],['archived',true]])rows.push({id,firstName:id,lastName:'',origin:'created',source:'library',familyId:null,dwellingId:null,hasLived});
  const t=performance.now(),c=ok(createCityCatalog(raw)).catalog,buildMs=performance.now()-t;
  const a=performance.now(),d=indexPopulationIdentities(rows,{activeDwellingId:'dwelling_0_0'}),directoryMs=performance.now()-a;
  assert.equal(d.ids.length,n*4+2);assert.equal(d.getDwellingResidents('dwelling_0_0').length,2);
  assert.equal(d.get('waiting').status,'unassigned');assert.equal(d.get('archived').status,'unhoused');
  const route=ok(planPortalRoute(c,{from:'portal-0-0',to:'portal-'+(n-1)+'-0',expectedRevision:1}));assert.equal(route.cost,n-1);
  const last=getLot(c,'lot-'+(n-1)+'-1'),p={x:last.bounds.minX,z:last.bounds.maxZ};
  const back=ok(cityToLocal(c,last.id,ok(localToCity(c,last.id,p)).point)).point;
  assert.ok(Math.abs(back.x-p.x)<1e-8&&Math.abs(back.z-p.z)<1e-8);
  const reads=[];for(let i=0;i<100;i++){const t=performance.now();assert.equal(d.getDwellingResidents('dwelling_'+(i%n)+'_1').length,2);getLot(c,'lot-'+(i%n)+'-1');reads.push(performance.now()-t);}
  const five=rows.slice(0,5).map(x=>({...x,dwellingId:'dwelling_0_0'}));assert.throws(()=>indexPopulationIdentities(five,{activeDwellingId:'dwelling_0_0'}),/capacity/i);
  print('structural-scale',{districts:n,lots:c.lots.length,people:d.ids.length,buildMs,directoryMs,readMedianMs:pct(reads,.5),readP95Ms:pct(reads,.95),heapUsed:process.memoryUsage().heapUsed,rss:process.memoryUsage().rss});
 }
});
test('actual native waiting-library growth, archived bound CAS and read-only directory projection',()=>{
 for(const n of [0,50,200]){
  const f=seeded(()=>fixture(4,{waiting:true})).result,r=f.root,lib=r.characterLibrary,profile=Object.values(lib.profilesById)[0];assert.ok(profile);
  const entries={};for(let i=0;i<n;i++){const id='resident_'+(10+i);entries[id]={...copy(profile),id};}
  r.characterLibrary={...lib,nextResidentSerial:Math.max(10+n,lib.nextResidentSerial),profilesById:entries};normalizeLibrarySchema(r.characterLibrary);
  r.population.nextResidentSerial=r.characterLibrary.nextResidentSerial;
  const loaded=loadHousehold(copy(r)),raw=bytes(loaded),samples=[];
  for(let i=0;i<12;i++){const a=performance.now(),d=createPopulationDirectory(loaded);assert.equal(d.list().filter(x=>x.status==='unassigned').length,n);assert.equal(d.getDwellingResidents(d.activeDwellingId).length,4);samples.push(performance.now()-a);}
  assert.equal(bytes(loaded),raw);
  const {session}=bound({raw}),id=f.ids[0];ok(session.residence({type:'move-out',id,confirmed:true}));
  const archived=actor(session.root,id),before=snapshot(session.root),s=[];
  for(let i=0;i<12;i++){const a=performance.now(),d=createPopulationDirectory(session.root);assert.equal(d.get(id).status,'unhoused');assert.equal(d.list().filter(x=>x.status==='unassigned').length,n);s.push(performance.now()-a);}
  assert.equal(snapshot(session.root),before);assert.ok(archived||session.root.characterLibrary.profilesById[id]);
  print('native-library-scale',{waiting:n,archived:1,v1MedianMs:pct(samples,.5),v1P95Ms:pct(samples,.95),boundMedianMs:pct(s,.5),boundP95Ms:pct(s,.95),v1Bytes:Buffer.byteLength(raw),boundBytes:Buffer.byteLength(before),heapUsed:process.memoryUsage().heapUsed,rss:process.memoryUsage().rss});
 }
});
test('native social graph capacity: reject 513th person and 8193rd pair, observe legacy truncation',()=>{
 const ids=Array.from({length:MAX_PEOPLE},(_,i)=>'person_'+i),g=newSocialGraph(ids);assert.equal(MAX_PEOPLE,512);assert.equal(MAX_PAIRS,8192);
 assert.equal(registerPerson(g,'overflow'),false);assert.throws(()=>newSocialGraph([...ids,'overflow']));
 let count=0,extra;
 const t=performance.now();
 outer:for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
  if(count===MAX_PAIRS){extra=[ids[i],ids[j]];break outer;}
  assert.ok(getOrCreatePair(g,ids[i],ids[j]));count++;
 }
 const fillMs=performance.now()-t;assert.equal(Object.keys(g.pairs).length,8192);assert.ok(extra);assert.equal(getOrCreatePair(g,...extra),null);
 assert.ok(getOrCreatePair(g,ids[0],ids[1]));assert.equal(Object.keys(g.pairs).length,8192);
 const start=performance.now();const rel=listRelationsFor(g,ids[0]),readMs=performance.now()-start;assert.equal(rel.length,511);
 const over={...g,persons:[...ids,'overflow'],pairs:{...g.pairs,[bytes([...extra].sort())]:{ids:[...extra].sort()}}};
 const restored=restoreSocialGraph(over);assert.equal(restored.persons.length,512);assert.equal(Object.keys(restored.pairs).length,8192);
 print('social-capacity',{people:512,pairs:8192,fillMs,firstReadMs:readMs,serializedBytes:Buffer.byteLength(bytes(g)),nativeAdmissionReject:true,legacyRestoreTruncates:true,heapUsed:process.memoryUsage().heapUsed,rss:process.memoryUsage().rss});
});
test('actual source phase order witness, not dynamic transitive proof',()=>{
 const s=readFileSync(new URL('../../src/resident-activity-runtime.js',import.meta.url),'utf8');
 const body=s.slice(s.indexOf('export function tickIndependentSoloHousehold('),s.indexOf('/** Narrow live migration admission:'));
 const order=['progressWorkNeeds(root,before,before+minutes)','progressCareerWork(root,before,before+minutes)','beginHouseholdStockTime(root)','root.minutes+=minutes','settleHouseholdStockTime(root)','settleHouseholdGardenTime(root)','tickAdditionalResidents(root,minutes','dispatchAddressedSocial(root)','tickAddressedSocial(root,minutes)','settleFamilyMeals(root,meals','progressPhoneCalls(root,root.minutes)','advanceSportsWorld(root)','refreshGardenWishes(root)','syncRecurringTasks(root)','recordBiographySkills(root,biography','applyWorkMoodContext(root,{additional:true})','settleHouseholdBillTime(root,before)'];
 let previous=-1;for(const x of order){const at=body.indexOf(x);assert.ok(at>previous,x);previous=at;assert.equal(body.split(x).length,2,x+' exact single source anchor');}
 const clock=readFileSync(new URL('../../src/household-clock.js',import.meta.url),'utf8');
 assert.ok(clock.indexOf('settleReadyMealDeliveries(root);')<clock.indexOf('settlePantryDeliveries(root);'));assert.ok(clock.indexOf('settlePantryDeliveries(root);')<clock.indexOf('settleHomeDeliveries(root);'));
 print('static-phase-witness',{anchors:order.length,dynamicClosure:false});
});
