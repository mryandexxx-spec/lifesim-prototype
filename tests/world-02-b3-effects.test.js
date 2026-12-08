// WORLD-02 B3: actual native ownership, paid delivery and journal boundaries.
// One native root is executed at a time; these fixtures do not activate CityState.
import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {savedResidentActor,activeResidentActor,currentResidenceId} from '../src/resident-registry.js';
import {DEFAULT_DWELLING_ID} from '../src/resident-membership.js';
import {BUILD_LOT,BUILD_STEP} from '../src/construction.js';
import {createCityCatalog,getLot,localToCity,cityToLocal,planPortalRoute,catalogSnapshot} from '../src/city/catalog.js';
import {captureNativeEffectOwner,requireNativeEffectOwner,captureNativeFinanceCursor,scopeNativeFinanceSince} from '../src/city/native-effect-owner.js';
import {createOwnedEffect,readOwnedEffect,ownedEffectKey,hasOwnedEffect} from '../src/city/effect-address.js';
import {captureEconomyIntent,projectEconomyIntent,commitV1EconomyIntent} from '../src/city/economy-owner.js';
import {homeMarketListing,settleHomeDeliveries,restoreHomeMarket,HOME_MARKET_ORDER_LIMIT} from '../src/marketplace-home.js';
import {settlePantryDeliveries,KITCHEN_RESTOCK_LABELS} from '../src/kitchen-market.js';
import {settleReadyMealDeliveries} from '../src/ready-food.js';
import {READY_MEAL_IDS} from '../src/ready-meal-catalog.js';
import {restoreKitchen,KITCHEN_PREPARED_LIMIT,KITCHEN_PANTRY_DELIVERY_LIMIT} from '../src/kitchen.js';
import {recordFinanceChange,restoreFinancialHistory,FINANCE_HISTORY_LIMIT} from '../src/finance-ledger.js';
import {openIndependentStorageSession,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {progressCareerWork,arriveCareerPortal,residentWorkPhase} from '../src/career-work.js';
import {boundFixture,copy,ok} from './world-02-disjoint-sessions-fixture.mjs';

const bytes=JSON.stringify,types=['home','pantry','ready'];
const domain=type=>'delivery.'+type;
const queues={home:r=>r.homeMarket.orders,pantry:r=>r.kitchen.pantryDeliveries,ready:r=>r.kitchen.deliveries};
const settlers={home:settleHomeDeliveries,pantry:settlePantryDeliveries,ready:settleReadyMealDeliveries};
const slots={home:'orders',pantry:'pantryDeliveries',ready:'deliveries'};
const invalidOwned={message:'invalid-owned-effect'},stale={message:'stale-native-effect-owner'};
const countReady=(r,id)=>r.kitchen.prepared.filter(x=>x.recipeId===id).reduce((n,x)=>n+x.portions,0);
function fixture(mode='v1'){
 if(mode==='bound'){const f=boundFixture('phone-only');ok(f.s.write());f.st.arm('none');return {...f,mode};}
 let root=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(root,false);
 root.paused=false;root.otherSim.paused=false;root=loadHousehold(copy(root));
 assert.equal(root.paused,false);return {mode,root,persisted:bytes(root)};
}
function clocks(root,at){root.minutes=at;for(const id of residentIdsForSimulation(root))savedResidentActor(root,id).minutes=at;}
function sourceUntouched(f){if(f.mode==='bound')assert.equal(f.st.map.get(f.key),f.source);}
function reopen(f){
 if(f.mode==='bound'){
  ok(f.s.write());sourceUntouched(f);
  const s=openIndependentStorageSession(f.st,f.key,f.bound);assert.equal(s.status,'ready',s.reason);
  f.s=s;f.root=s.root;sourceUntouched(f);
 }else {f.persisted=bytes(f.root);f.root=loadHousehold(JSON.parse(f.persisted));}
 return f.root;
}
function rawCatalog(n=3,{cityId='b3-city',targetId,revision=1,reorder=false,closed=false}={}){
 const raw={schema:1,cityId,revision,districts:[],lots:[],portals:[],edges:[],legacyMappings:[]};
 for(let i=0;i<n;i++){
  const d='district-'+i;raw.districts.push({id:d,nameKey:'label.'+i,available:true,
   transform:{x:i*150,z:i*17,yaw:i*.017}});
  for(let j=0;j<4;j++){
   const k=i*4+j,id=k===n*4-1&&targetId?targetId:'lot-'+i+'-'+j,portal='door-'+k;
   raw.lots.push({id,districtId:d,addressKey:'address.'+j,kind:'residential',
    transform:{x:j*40,z:j*3,yaw:j*.11},bounds:{...BUILD_LOT},step:BUILD_STEP,
    available:!(closed&&k===n*4-1),manifestId:'native-home'});
   raw.portals.push({id:portal,lotId:id,point:{x:0,z:0}});
   if(k)raw.edges.push({id:'edge-'+k,from:'door-'+(k-1),to:portal,cost:1,enabled:true});
  }
 }
 raw.legacyMappings=[{sourceSchema:1,lotId:raw.lots.at(-1).id}];
 if(reorder){for(const key of ['districts','lots','portals','edges'])raw[key].reverse();raw.districts.forEach((d,i)=>d.nameKey='renamed.'+i);}
 return raw;
}
function topology({householdId='household-third',...options}={}){
 const raw=rawCatalog(3,options),catalog=ok(createCityCatalog(raw)).catalog;
 return {ok:true,catalog,mapping:{sourceSchema:1,dwellingId:DEFAULT_DWELLING_ID,
  householdId,lotId:raw.legacyMappings[0].lotId}};
}
function command(root,type){
 if(type==='home'){
  const offer=homeMarketListing().filter(x=>x.price<=root.shop.credits).sort((a,b)=>a.price-b.price)[0];
  assert.ok(offer,'actual affordable home catalogue offer');return {type,itemId:offer.itemId};
 }
 if(type==='pantry')return {type,itemId:Object.keys(KITCHEN_RESTOCK_LABELS)[0]};
 return {type,itemId:READY_MEAL_IDS[0],channel:'phone'};
}
function buy(f,type,top,ownerToken,override){
 const root=f.root,actorId=residentIdsForSimulation(root).at(-1),cmd=override??command(root,type);
 const intent=captureEconomyIntent(root,actorId,top.mapping,cmd,ownerToken);assert.ok(intent);
 const plan=ok(projectEconomyIntent(intent,root,top.mapping));
 const tx=f.mode==='bound'?ok(f.s.checkoutEconomy(root,intent,top.mapping)):
  ok(commitV1EconomyIntent(intent,root,top.mapping,next=>{f.persisted=bytes(next);return {ok:true};},()=>assert.fail('unexpected uncertain adoption')));
 sourceUntouched(f);return {tx,plan,cmd,actorId,order:copy(queues[type](root).at(-1))};
}
function quantity(root,type,order){
 if(type==='home')return root.world.furniture.instances.filter(x=>x.instanceId===order.instanceId).length;
 if(type==='pantry')return root.kitchen.pantry[order.ingredientId];
 return countReady(root,order.recipeId);
}
const deliveredUnits=(type,order)=>type==='pantry'?order.units:1;
function verifyAddress(row,type,owner){
 const annotation=readOwnedEffect(row,type);assert.ok(annotation);
 assert.deepEqual(annotation,createOwnedEffect(owner,type,row.id));return annotation;
}
function domainInput(root,type){return copy(type==='home'?root.homeMarket:root.kitchen);}
function restoreDomain(type,input){return type==='home'?restoreHomeMarket(input):restoreKitchen(input);}
function armNativeSalary(f,lead=3.15){
 if(f.mode==='v1'){
  const made=ok(proposeCharacterCreation(f.root,{identity:{firstName:'Worker',lastName:'B3',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
   appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
  f.root=ok(proposeResidentAdmission(made.root,made.id)).root;
  setHouseholdAutonomy(f.root,false);f.root=loadHousehold(copy(f.root));
 }
 const root=f.root,id=residentIdsForSimulation(root).at(-1);
 root.careerSystem=ok(acceptCareerOffer(root,id,'editorial')).careerSystem;
 const shift=nextCareerShift(root.calendar,root.careerSystem.byResident[id],root.minutes);assert.ok(shift);
 clocks(root,shift.start);progressCareerWork(root,Math.max(0,shift.start-1),shift.start);
 if(residentWorkPhase(root,id)==='departing')assert.ok(arriveCareerPortal(root,id,shift.start));
 assert.equal(residentWorkPhase(root,id),'working');clocks(root,shift.end-lead);
 return {root,id,shift};
}

test('B3 actual game checkout and .30 ingress supply the native owner through both writers',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const start=source.indexOf('function executeLocalEconomy('),end=source.indexOf('function buyReadyMeal(',start);
 assert.ok(start>=0&&end>start,'actual economy ingress');
 const checkout=source.slice(start,end);
 const qStart=source.indexOf('function advanceWorld03Quantum(receipts){'),qEnd=source.indexOf('// User may view the entire lot',qStart);
 assert.ok(qStart>=0&&qEnd>qStart,'actual native quantum wrapper');
 const quantum=source.slice(qStart,qEnd);
 const call=source.match(/const careerEvents=advanceWorld03Quantum\(automaticMealReceipts\);/)?.[0];
 assert.ok(call,'actual fixed-step runtime ingress');
 assert.equal((quantum.match(/advanceHouseholdRuntime\(/g)||[]).length,1,'one native sweep in the actual wrapper');
 assert.equal((source.match(/advanceHouseholdRuntime\(/g)||[]).length,1,'no second native sweep outside wrapper');
 for(const mode of ['v1','bound'])for(const type of types){
  const f=fixture(mode),root=f.root,top=topology(),actorId=residentIdsForSimulation(root).at(-1);
  let writes=0,canWrite=true;
  const context=createContext({
   game:root,legacyOwnerTopology:top,captureNativeEffectOwner,captureEconomyIntent,commitV1EconomyIntent,advanceHouseholdRuntime,
   neighborhoodScene:null, // Both pre-spatial native modes have no city renderer.
   economyWriting:false,careerApplicationWriting:false,queueEditWriting:false,buildMode:false,furnishMode:false,outdoorMode:false,
   canWriteGameSave:()=>canWrite,activeHudResident:()=>actorId,dialogueNeedsDecision:()=>false,mobR4QA:mode==='bound',
   independentStorageSession:mode==='bound'?f.s:null,writeGameCandidate:next=>{writes++;f.persisted=bytes(next);return {ok:true};},
   fenceUncertainV1Write:()=>assert.fail('unexpected uncertain adoption'),propagateIndependentStorageLock:()=>assert.fail('unexpected lock'),
   updateFamilyBalance:()=>{},saveFailureNotified:true,console,actorId,command:command(root,type),automaticMealReceipts:[]
  });
  const balance=root.shop.credits,tx=ok(runInContext(checkout+'\nexecuteLocalEconomy(actorId,command);',context));
  const order=copy(queues[type](root)[0]),owner=requireNativeEffectOwner(root,captureNativeEffectOwner(root,top));
  verifyAddress(order,domain(type),owner);verifyAddress(root.financialHistory.entries.at(-1),'finance',owner);
  assert.equal(root.shop.credits,balance-tx.price);assert.equal(context.economyWriting,false);
  assert.equal(mode==='bound'?f.st.writes():writes,1);
  if(mode==='v1')assert.equal(bytes(root),f.persisted);
  clocks(root,order.dueAt-.15);const at=root.minutes,before=quantity(root,type,order),paid=bytes(root.financialHistory);
  runInContext(quantum+'\n'+call+'\ncareerEvents;',context);
  assert.ok(Math.abs(root.minutes-at-.30)<1e-8);assert.equal(queues[type](root).length,0);
  assert.equal(quantity(root,type,order),before+deliveredUnits(type,order));assert.equal(bytes(root.financialHistory),paid);
  canWrite=false;const stopped=bytes(root);
  assert.equal(runInContext('executeLocalEconomy(actorId,command);',context).reason,'economy-unavailable');
  assert.equal(bytes(root),stopped);assert.equal(mode==='bound'?f.st.writes():writes,1);sourceUntouched(f);
 }
});

test('B3 canonical namespace keeps local IDs, long owners and destination separate from retry identity',()=>{
 const f=fixture(),top=topology({cityId:'c'+'x'.repeat(95),householdId:'h'+'y'.repeat(95),targetId:'l'+'z'.repeat(95)});
 const token=captureNativeEffectOwner(f.root,top),owner=requireNativeEffectOwner(f.root,token);
 assert.ok(Object.isFrozen(owner));assert.equal(owner.dwellingId,'dwelling_1');
 assert.throws(()=>requireNativeEffectOwner(f.root,owner),stale);
 const a=createOwnedEffect(owner,'finance','effect:"a|b"'),key=ownedEffectKey(a);
 assert.ok(key.length>160);assert.equal(ownedEffectKey({...a,lotId:'another-lot'}),key,'destination is not a new transaction identity');
 assert.notEqual(ownedEffectKey({...a,householdId:'another-household'}),key);
 assert.notEqual(ownedEffectKey({...a,domain:'delivery.home'}),key);
 const x=createOwnedEffect({...owner,cityId:'a',householdId:'b.c'},'finance','same');
 const y=createOwnedEffect({...owner,cityId:'a.b',householdId:'c'},'finance','same');
 assert.notEqual(ownedEffectKey(x),ownedEffectKey(y),'tuple, not delimiter concatenation');
 assert.equal(ownedEffectKey(Object.fromEntries(Object.entries(a).reverse())),key);
 const purchased=buy(f,'pantry',top,token),entry=f.root.financialHistory.entries.at(-1);
 assert.ok(entry.id.length<=160);verifyAddress(entry,'finance',owner);
 verifyAddress(purchased.order,'delivery.pantry',owner);
 reopen(f);verifyAddress(f.root.financialHistory.entries.at(-1),'finance',owner);
});

test('B3 owner tokens use actual catalog, root, world, mapping and revision; invalid advance is a no-op',()=>{
 for(const mode of ['v1','bound']){
  const f=fixture(mode),r=f.root,top=topology(),token=captureNativeEffectOwner(r,top);
  assert.equal(requireNativeEffectOwner(r,undefined),undefined);
  for(const forged of [null,false,{},copy(token)]){
   const before=bytes(r);assert.throws(()=>advanceHouseholdRuntime(r,.30,null,forged),stale);assert.equal(bytes(r),before);
  }
  assert.throws(()=>requireNativeEffectOwner(r,token,{...top.mapping}),stale);
  assert.throws(()=>requireNativeEffectOwner(fixture().root,token),stale);
  r.shop={...r.shop};assert.ok(requireNativeEffectOwner(r,token),'native wallet replacement is allowed');
  const before=bytes(r);r.paused=true;const stopped=bytes(r);
  advanceHouseholdRuntime(r,.30,null,token);assert.equal(bytes(r),stopped);r.paused=false;
  const idle=bytes(r);advanceHouseholdRuntime(r,0,null,token);assert.equal(bytes(r),idle);
  const world=r.world;r.world={...world};assert.throws(()=>requireNativeEffectOwner(r,token),stale);r.world=world;
  const mapping=top.mapping;top.mapping={...mapping};assert.throws(()=>requireNativeEffectOwner(r,token),stale);top.mapping=mapping;
  const catalog=top.catalog;top.catalog=ok(createCityCatalog({...ok(catalogSnapshot(catalog)).value,revision:2})).catalog;
  assert.throws(()=>requireNativeEffectOwner(r,token),stale);top.catalog=catalog;
  assert.equal(bytes(r),before);
  for(const broken of [
   {...top,catalog:copy(top.catalog)},
   {...top,mapping:{...mapping,lotId:'missing'}},
   {...top,mapping:{...mapping,dwellingId:'dwelling.bad'}},
   topology({closed:true})
  ])assert.throws(()=>captureNativeEffectOwner(r,broken),{message:'invalid-native-effect-owner'});
  assert.equal(currentResidenceId(r),DEFAULT_DWELLING_ID);sourceUntouched(f);
 }
});

test('B3 all three actual paid queues: V1 and bound checkout, reopen before due, one .30 clock and one arrival',()=>{
 for(const mode of ['v1','bound'])for(const type of types){
  const f=fixture(mode),top=topology(),token=captureNativeEffectOwner(f.root,top),owner=requireNativeEffectOwner(f.root,token);
  const balance=f.root.shop.credits,{tx,order}=buy(f,type,top,token);
  assert.equal(f.root.shop.credits,balance-tx.price);
  verifyAddress(order,domain(type),owner);verifyAddress(f.root.financialHistory.entries.at(-1),'finance',owner);
  const paid=bytes(f.root.financialHistory),paidBalance=f.root.shop.credits;
  reopen(f);assert.throws(()=>requireNativeEffectOwner(f.root,token),stale);
  const fresh=captureNativeEffectOwner(f.root,top),initialQuantity=quantity(f.root,type,order);
  assert.equal(bytes(f.root.financialHistory),paid);
  clocks(f.root,order.dueAt-.15);const at=f.root.minutes;
  advanceHouseholdRuntime(f.root,.30,null,fresh);
  assert.ok(Math.abs(f.root.minutes-at-.30)<1e-8,'one clock');
  for(const id of residentIdsForSimulation(f.root))assert.ok(Math.abs(savedResidentActor(f.root,id).minutes-f.root.minutes)<1e-8);
  assert.equal(queues[type](f.root).length,0);
  assert.equal(quantity(f.root,type,order),initialQuantity+deliveredUnits(type,order));
  assert.equal(f.root.shop.credits,paidBalance);assert.equal(bytes(f.root.financialHistory),paid);
  advanceHouseholdRuntime(f.root,.30,null,fresh);
  assert.equal(quantity(f.root,type,order),initialQuantity+deliveredUnits(type,order));
  reopen(f);const restored=captureNativeEffectOwner(f.root,top);
  assert.deepEqual(settlers[type](f.root,restored),[]);
  assert.equal(quantity(f.root,type,order),initialQuantity+deliveredUnits(type,order));
  assert.equal(f.root.shop.credits,paidBalance);assert.equal(bytes(f.root.financialHistory),paid);sourceUntouched(f);
 }
});

test('B3 legacy absence and mixed queues preserve native effects while tagged orders await their destination',()=>{
 for(const type of types){
  const f=fixture(),top=topology(),token=captureNativeEffectOwner(f.root,top);
  const legacy=buy(f,type,top,undefined).order,owned=buy(f,type,top,token).order;
  assert.equal(hasOwnedEffect(legacy),false);assert.equal(hasOwnedEffect(owned),true);
  const initial=quantity(f.root,type,legacy),paid=f.root.shop.credits,history=bytes(f.root.financialHistory);
  clocks(f.root,Math.max(legacy.dueAt,owned.dueAt));
  assert.equal(settlers[type](f.root).length,1,'legacy order alone settles without context');
  assert.equal(queues[type](f.root).length,1);assert.equal(queues[type](f.root)[0].id,owned.id);
  assert.equal(quantity(f.root,type,legacy),initial+deliveredUnits(type,legacy));
  const pending=bytes(f.root);assert.deepEqual(settlers[type](f.root),[]);assert.equal(bytes(f.root),pending);
  assert.equal(settlers[type](f.root,token).length,1);
  assert.equal(f.root.shop.credits,paid);assert.equal(bytes(f.root.financialHistory),history);
  assert.equal(queues[type](f.root).length,0);
 }
});

test('B3 two native owners with colliding order/receipt/instance IDs reject cross-root and switched destinations',()=>{
 for(const mode of ['v1','bound'])for(const type of types){
  const a=fixture(mode),b=fixture(mode);b.root.shop.credits+=37;if(mode==='bound')ok(b.s.write());
  const ta=topology({householdId:'household-a'}),tb=topology({householdId:'household-b',targetId:'other-lot'});
  const ca=captureNativeEffectOwner(a.root,ta),cb=captureNativeEffectOwner(b.root,tb);
  const pa=buy(a,type,ta,ca),pb=buy(b,type,tb,cb);
  assert.equal(pa.order.id,pb.order.id);if(type==='home')assert.equal(pa.order.instanceId,pb.order.instanceId);
  const ea=a.root.financialHistory.entries.at(-1),eb=b.root.financialHistory.entries.at(-1);
  assert.equal(ea.id,eb.id);assert.notEqual(ownedEffectKey(ea.ownedEffect),ownedEffectKey(eb.ownedEffect));
  clocks(a.root,pa.order.dueAt);clocks(b.root,pb.order.dueAt);
  const aa=bytes(a.root),bb=bytes(b.root),qa=quantity(a.root,type,pa.order),qb=quantity(b.root,type,pb.order);
  assert.throws(()=>settlers[type](a.root,cb),stale);assert.equal(bytes(a.root),aa);assert.equal(bytes(b.root),bb);
  const switched=captureNativeEffectOwner(a.root,tb);
  assert.deepEqual(settlers[type](a.root,switched),[]);assert.equal(bytes(a.root),aa,'do not use current scene as destination');
  assert.equal(settlers[type](a.root,ca).length,1);assert.equal(bytes(b.root),bb,'other native owner stays frozen');
  assert.equal(settlers[type](b.root,cb).length,1);
  assert.equal(quantity(a.root,type,pa.order),qa+deliveredUnits(type,pa.order));
  assert.equal(quantity(b.root,type,pb.order),qb+deliveredUnits(type,pb.order));
  assert.equal(a.root.shop.credits,JSON.parse(aa).shop.credits);assert.equal(b.root.shop.credits,JSON.parse(bb).shop.credits);
  assert.equal(bytes(a.root.financialHistory),JSON.stringify(JSON.parse(aa).financialHistory));
  assert.equal(bytes(b.root.financialHistory),JSON.stringify(JSON.parse(bb).financialHistory));
  sourceUntouched(a);sourceUntouched(b);
 }
});

test('B3 paid household delivery survives actual buyer move-out; buyer membership is only a checkout gate',()=>{
 for(const type of types){
  const f=fixture('bound'),top=topology(),token=captureNativeEffectOwner(f.root,top);
  const {order,actorId}=buy(f,type,top,token),balance=f.root.shop.credits;
  ok(f.s.residence({type:'move-out',id:actorId,confirmed:true}));f.root=f.s.root;
  assert.equal(activeResidentActor(f.root,actorId),null);assert.ok(savedResidentActor(f.root,actorId));
  const fresh=captureNativeEffectOwner(f.root,top),before=quantity(f.root,type,order);
  assert.equal(captureEconomyIntent(f.root,actorId,top.mapping,command(f.root,type),fresh),null);
  clocks(f.root,order.dueAt);
  assert.equal(settlers[type](f.root,fresh).length,1);
  assert.equal(quantity(f.root,type,order),before+deliveredUnits(type,order));assert.equal(f.root.shop.credits,balance);sourceUntouched(f);
 }
});

test('B3 paid pantry order survives native restock filling capacity, restore and delayed arrival',()=>{
 for(const mode of ['v1','bound']){
  const f=fixture(mode);f.root.kitchen.pantry.grains=25;assert.ok(f.root.shop.credits>=30);
  if(mode==='bound')ok(f.s.write());
  const top=topology(),token=captureNativeEffectOwner(f.root,top);
  const purchased=buy(f,'pantry',top,token,{type:'pantry',itemId:'grains'});
  const actorId=residentIdsForSimulation(f.root).at(-1);
  const intent=captureEconomyIntent(f.root,actorId,top.mapping,{type:'restock',itemId:'grains'},token);
  assert.ok(intent);ok(projectEconomyIntent(intent,f.root,top.mapping));
  if(mode==='bound')ok(f.s.checkoutEconomy(f.root,intent,top.mapping));
  else ok(commitV1EconomyIntent(intent,f.root,top.mapping,next=>{f.persisted=bytes(next);return {ok:true};},()=>assert.fail()));
  assert.equal(f.root.kitchen.pantry.grains,30);assert.equal(f.root.kitchen.pantryDeliveries.length,1);
  const balance=f.root.shop.credits,history=bytes(f.root.financialHistory);
  reopen(f);let fresh=captureNativeEffectOwner(f.root,top);
  clocks(f.root,purchased.order.dueAt-.15);advanceHouseholdRuntime(f.root,.30,null,fresh);
  assert.equal(f.root.kitchen.pantry.grains,30);assert.equal(f.root.kitchen.pantryDeliveries.length,1);
  reopen(f);fresh=captureNativeEffectOwner(f.root,top);
  assert.equal(f.root.kitchen.pantry.grains,30);assert.equal(f.root.kitchen.pantryDeliveries[0].id,purchased.order.id);
  f.root.kitchen.pantry.grains-=5; // Release capacity; do not claim a new cooking path.
  assert.equal(settlePantryDeliveries(f.root,fresh).length,1);assert.equal(f.root.kitchen.pantry.grains,30);
  assert.deepEqual(settlePantryDeliveries(f.root,fresh),[]);assert.equal(f.root.kitchen.pantryDeliveries.length,0);
  assert.equal(f.root.shop.credits,balance);assert.equal(bytes(f.root.financialHistory),history);sourceUntouched(f);
 }
});

test('B3 invalid tagged queue is rejected before a due native salary, stock or clock can mutate',()=>{
 for(const mode of ['v1','bound']){
  const f=fixture(mode),top=topology(),initial=captureNativeEffectOwner(f.root,top);
  buy(f,'pantry',top,initial);
  const {root:r,id,shift}=armNativeSalary(f,.15),token=captureNativeEffectOwner(r,top);
  assert.equal(residentWorkPhase(r,id),'working');assert.ok(r.minutes<shift.end&&r.minutes+.30>shift.end);
  r.kitchen.pantryDeliveries[0].ownedEffect=null;const before=bytes(r);
  assert.throws(()=>advanceHouseholdRuntime(r,.30,null,token),invalidOwned);
  assert.equal(bytes(r),before,'preflight before salary, stock and clock');sourceUntouched(f);
 }
});

test('B3 malformed owned metadata and duplicate/over-limit/native-corrupt containers never become legacy',()=>{
 const f=fixture(),top=topology(),token=captureNativeEffectOwner(f.root,top);
 for(const type of types)buy(f,type,top,token);
 const corruptTags=[
  row=>row.ownedEffect=null,
  row=>row.ownedEffect.schema=2,
  row=>delete row.ownedEffect.lotId,
  row=>row.ownedEffect.extra=true,
  row=>row.ownedEffect.effectId='different-effect',
  row=>row.ownedEffect.domain='unknown',
  row=>row.ownedEffect.householdId='wrong owner'
 ];
 for(const type of types){
  const valid=domainInput(f.root,type),key=slots[type];
  assert.deepEqual(restoreDomain(type,valid),valid,'valid owned rows retain metadata');
  for(const mutate of corruptTags){
   const bad=copy(valid);mutate(bad[key][0]);assert.throws(()=>restoreDomain(type,bad),invalidOwned);
  }
  for(const mutate of [
   v=>v[key].push(copy(v[key][0])),
   v=>v[key][0].dueAt=-1,
   v=>v.schema=2,
   v=>v[key]={first:v[key][0]},
   v=>v[key].ownedEffect={schema:1},
   v=>v[key]=Array.from({length:({home:HOME_MARKET_ORDER_LIMIT,pantry:KITCHEN_PANTRY_DELIVERY_LIMIT,ready:KITCHEN_PREPARED_LIMIT})[type]+1},()=>copy(v[key][0]))
  ]){const bad=copy(valid);mutate(bad);assert.throws(()=>restoreDomain(type,bad),invalidOwned);}
  const badRoot=copy(f.root);queues[type](badRoot)[0].ownedEffect=null;
  assert.throws(()=>loadHousehold(badRoot),invalidOwned);
  const duplicateRoot=copy(f.root);queues[type](duplicateRoot).push(copy(queues[type](duplicateRoot)[0]));
  const duplicateToken=captureNativeEffectOwner(duplicateRoot,top);
  clocks(duplicateRoot,Math.max(...queues[type](duplicateRoot).map(row=>row.dueAt)));
  const before=bytes(duplicateRoot);
  assert.throws(()=>settlers[type](duplicateRoot,duplicateToken),invalidOwned);assert.equal(bytes(duplicateRoot),before);

 }
 const history=copy(f.root.financialHistory);assert.deepEqual(restoreFinancialHistory(history),history);
 for(const mutate of [
  h=>h.entries[0].ownedEffect=null,h=>h.entries.push(copy(h.entries[0])),
  h=>h.entries[0].delta=0,h=>h.nextId=0,h=>h.schema=2,
  h=>h.entries={first:h.entries[0]},
  h=>h.entries=Array.from({length:FINANCE_HISTORY_LIMIT+1},()=>copy(h.entries[0]))
 ]){const bad=copy(history);mutate(bad);assert.throws(()=>restoreFinancialHistory(bad),invalidOwned);}
});

test('B3 scoped checkout remains one-write: V1 quota and bound quota/uncertainty preserve source and old live state',()=>{
 for(const type of types){
  const v=fixture(),vt=topology(),vo=captureNativeEffectOwner(v.root,vt);
  const vi=captureEconomyIntent(v.root,'mira',vt.mapping,command(v.root,type),vo),vbefore=bytes(v.root);
  assert.ok(vi);assert.equal(commitV1EconomyIntent(vi,v.root,vt.mapping,()=>({ok:false,reason:'quota'}),()=>assert.fail()).reason,'quota');
  assert.equal(bytes(v.root),vbefore);let writes=0;
  ok(commitV1EconomyIntent(vi,v.root,vt.mapping,next=>{writes++;v.persisted=bytes(next);return {ok:true};},()=>assert.fail()));
  assert.equal(writes,1);assert.equal(bytes(v.root),v.persisted);
  assert.equal(commitV1EconomyIntent(vi,v.root,vt.mapping,()=>assert.fail(),()=>assert.fail()).ok,false);
  for(const fault of ['quota','after-throw']){
   const f=fixture('bound'),top=topology(),owner=captureNativeEffectOwner(f.root,top);
   const intent=captureEconomyIntent(f.root,'resident_4',top.mapping,command(f.root,type),owner),before=bytes(f.root),previous=f.st.map.get(f.bound);
   assert.ok(intent);f.st.arm(fault);const result=f.s.checkoutEconomy(f.root,intent,top.mapping);
   assert.equal(result.reason,fault==='quota'?'quota':'uncertain-write');
   assert.equal(bytes(f.root),before);sourceUntouched(f);
   if(fault==='quota'){
    assert.equal(f.st.map.get(f.bound),previous);f.st.arm('none');ok(f.s.checkoutEconomy(f.root,intent,top.mapping));assert.equal(f.st.writes(),1);
   }else{
    assert.equal(f.s.locked,true);assert.equal(f.s.uncertain,true);assert.notEqual(f.st.map.get(f.bound),previous);
    f.st.arm('none');assert.equal(f.s.checkoutEconomy(f.root,intent,top.mapping).ok,false);assert.equal(f.st.writes(),0);
   }
   const reopened=openIndependentStorageSession(f.st,f.key,f.bound);assert.equal(reopened.status,'ready',reopened.reason);
   const own=requireNativeEffectOwner(reopened.root,captureNativeEffectOwner(reopened.root,top));
   verifyAddress(queues[type](reopened.root)[0],domain(type),own);
   verifyAddress(reopened.root.financialHistory.entries.at(-1),'finance',own);sourceUntouched(f);
  }
 }
});

test('B3 corrupted owned backup/checkpoint rejects without writing or overwriting V1 source',()=>{
 const f=fixture('bound'),top=topology(),token=captureNativeEffectOwner(f.root,top);buy(f,'home',top,token);
 const valid=f.st.map.get(f.bound),outer=JSON.parse(valid),checkpoint=JSON.parse(outer.checkpoint),before=bytes(f.root);
 checkpoint.layout.shared.homeMarket.orders[0].ownedEffect=null;
 const damagedCheckpoint=JSON.stringify(checkpoint),damaged=JSON.stringify({...outer,checkpoint:damagedCheckpoint});
 f.st.arm('none');assert.equal(restoreIndependentCheckpointBytes(damagedCheckpoint).ok,false);
 assert.equal(f.s.previewBound(damaged).ok,false);assert.equal(f.st.writes(),0);
 assert.equal(bytes(f.root),before);assert.equal(f.st.map.get(f.bound),valid);sourceUntouched(f);
 const preview=ok(f.s.previewBound(valid));ok(f.s.restoreBound(preview));
 assert.equal(bytes(f.s.root.homeMarket),JSON.stringify(JSON.parse(before).homeMarket));sourceUntouched(f);
 f.st.map.set(f.bound,damaged);f.st.arm('none');
 const blocked=openIndependentStorageSession(f.st,f.key,f.bound);assert.equal(blocked.status,'locked');
 assert.equal(f.st.writes(),0);assert.equal(f.st.map.get(f.bound),damaged);sourceUntouched(f);
});

test('B3 scoped actual career settlement annotates its one native salary without a second clock or payment',()=>{
 for(const mode of ['v1','bound']){
  const f=fixture(mode);
  const {root:r,id,shift}=armNativeSalary(f);
  for(let i=0;r.financialHistory.entries.length<FINANCE_HISTORY_LIMIT;i++){
   const seeded=ok(recordFinanceChange(r,{...r.shop,credits:r.shop.credits-1},{
    kind:'purchase',sourceId:'b3-salary-trim',actorId:id,atGameMinute:Math.floor(r.minutes),receiptId:'salary-seed-'+i}));
   r.shop=seeded.shop;r.financialHistory=seeded.financialHistory;
  }
  const historyBefore=copy(r.financialHistory);
  const top=topology(),token=captureNativeEffectOwner(r,top),owner=requireNativeEffectOwner(r,token),balance=r.shop.credits;
  for(let i=0;i<24;i++){const at=r.minutes;advanceHouseholdRuntime(r,.30,null,token);assert.ok(Math.abs(r.minutes-at-.30)<1e-8);}
  const salary=r.financialHistory.entries.filter(e=>e.kind==='salary'&&e.actorId===id);
  assert.equal(salary.length,1);assert.equal(salary[0].id,'salary:'+shift.id);assert.ok(salary[0].delta>0);
  verifyAddress(salary[0],'finance',owner);assert.equal(r.shop.credits,balance+salary[0].delta);
  assert.equal(r.financialHistory.entries.length,FINANCE_HISTORY_LIMIT);
  assert.equal(r.financialHistory.nextId,historyBefore.nextId+1);
  assert.deepEqual(r.financialHistory.entries.slice(0,-1),historyBefore.entries.slice(1),'old retained journal rows unchanged');
  assert.equal(r.financialHistory.entries.at(-1).id,salary[0].id);
  for(let i=0;i<20;i++)advanceHouseholdRuntime(r,.30,null,token);
  assert.equal(r.financialHistory.entries.filter(e=>e.id===salary[0].id).length,1);
  assert.equal(r.shop.credits,balance+salary[0].delta);sourceUntouched(f);
 }
});

test('B3 native finance cursor preserves old entries, bounded trimming and native IDs',()=>{
 const f=fixture(),r=f.root,top=topology(),owner=requireNativeEffectOwner(r,captureNativeEffectOwner(r,top));
 const append=id=>{const p=ok(recordFinanceChange(r,{...r.shop,credits:r.shop.credits-1},{
  kind:'purchase',sourceId:'b3-cursor',actorId:'mira',atGameMinute:Math.floor(r.minutes),receiptId:id}));
  r.shop=p.shop;r.financialHistory=p.financialHistory;};
 for(let i=0;i<FINANCE_HISTORY_LIMIT-1;i++)append('cursor-'+i);
 const retained=r.financialHistory.entries[30];
 retained.ownedEffect=createOwnedEffect(owner,'finance',retained.id);
 const oldRows=copy(r.financialHistory.entries),cursor=captureNativeFinanceCursor(r);
 append('cursor-new-a');append('cursor-new-b');scopeNativeFinanceSince(r,cursor,owner);
 assert.equal(r.financialHistory.entries.length,FINANCE_HISTORY_LIMIT);
 assert.deepEqual(r.financialHistory.entries.slice(0,-2),oldRows.slice(1),'119 + 2 retains the previous 118 exactly');
 verifyAddress(r.financialHistory.entries.at(-2),'finance',owner);
 verifyAddress(r.financialHistory.entries.at(-1),'finance',owner);
 const idle=captureNativeFinanceCursor(r),same=bytes(r.financialHistory);scopeNativeFinanceSince(r,idle,owner);
 assert.equal(bytes(r.financialHistory),same);
 const broken=captureNativeFinanceCursor(r);r.financialHistory.nextId--;
 assert.throws(()=>scopeNativeFinanceSince(r,broken,owner),{message:'invalid-native-finance-append'});
});

test('B3 discriminator catches shared wallet, first-index fallback, second clock and missing lot mutants',()=>{
 function probe(fault=null){
  const a=fixture(),b=fixture();b.root.shop.credits+=37;
  const ta=topology({householdId:'household-a'}),tb=topology({householdId:'household-b',targetId:'heldout-b'});
  const before=[a.root.shop.credits,b.root.shop.credits];
  let checkoutA=ta;
  if(fault==='shared-wallet')b.root.shop=a.root.shop;
  if(fault==='first-index-owner'){
   const raw=ok(catalogSnapshot(ta.catalog)).value,first=ta.catalog.lots[0].id;
   raw.legacyMappings=[{sourceSchema:1,lotId:first}];
   checkoutA={ok:true,catalog:ok(createCityCatalog(raw)).catalog,mapping:{...ta.mapping,lotId:first}};
  }
  const oa=captureNativeEffectOwner(a.root,checkoutA),ob=captureNativeEffectOwner(b.root,tb);
  const pa=buy(a,'home',checkoutA,oa),pb=buy(b,'home',tb,ob);
  if(fault==='missing-lot')delete a.root.homeMarket.orders[0].ownedEffect.lotId;
  clocks(a.root,pa.order.dueAt-.15);clocks(b.root,pb.order.dueAt-.15);
  const at=a.root.minutes;
  advanceHouseholdRuntime(a.root,.30,null,oa);advanceHouseholdRuntime(b.root,.30,null,ob);
  if(fault==='second-clock')advanceHouseholdRuntime(a.root,.30,null,oa);
  assert.deepEqual([a.root.shop.credits,b.root.shop.credits],[before[0]-pa.tx.price,before[1]-pb.tx.price]);
  assert.ok(Math.abs(a.root.minutes-at-.30)<1e-8);
  assert.deepEqual([quantity(a.root,'home',pa.order),quantity(b.root,'home',pb.order)],[1,1]);
  assert.equal(pa.order.ownedEffect.householdId,ta.mapping.householdId);
  assert.equal(pa.order.ownedEffect.lotId,ta.mapping.lotId);
 }
 probe();
 const faults=['shared-wallet','first-index-owner','second-clock','missing-lot'];
 for(const fault of faults)assert.throws(()=>probe(fault),fault==='missing-lot'?invalidOwned:assert.AssertionError,fault);
 console.log('WORLD_B3_NEGATIVE_CONTROLS_PASS '+JSON.stringify(faults));
});

test('B3 new native context uses held-out/reordered topology and measures 10/50/100 districts with frozen budgets',()=>{
 const r=fixture().root,raw=rawCatalog(3),reordered=copy(raw);
 for(const key of ['districts','lots','portals','edges'])reordered[key].reverse();
 reordered.districts.forEach((d,i)=>d.nameKey='different.'+i);
 const top=topology(),c=ok(createCityCatalog(reordered)).catalog,altered={...top,catalog:c};
 const a=requireNativeEffectOwner(r,captureNativeEffectOwner(r,top)),b=requireNativeEffectOwner(r,captureNativeEffectOwner(r,altered));
 assert.deepEqual(a,b);assert.equal(a.lotId,'lot-2-3');assert.notEqual(a.lotId,c.lots[0].id);
 const p={x:1.75,z:2.25},world=ok(localToCity(c,a.lotId,p)).point,back=ok(cityToLocal(c,a.lotId,world)).point;
 assert.ok(Math.hypot(back.x-p.x,back.z-p.z)<=1e-8);
 assert.equal(planPortalRoute(c,{from:'door-11',to:'door-0',expectedRevision:1}).reason,'unreachable');
 assert.equal(planPortalRoute(c,{from:'door-0',to:'door-11',expectedRevision:2}).reason,'stale-catalog');
 assert.equal(getLot(c,'missing'),null);
 const closed=ok(createCityCatalog(rawCatalog(3,{closed:true}))).catalog;
 assert.equal(planPortalRoute(closed,{from:'door-0',to:'door-11',expectedRevision:1}).reason,'closed-portal');
 const median=values=>[...values].sort((x,y)=>x-y)[Math.floor(values.length/2)];
 for(const n of [10,50,100]){
  const input=rawCatalog(n),builds=[],resolutions=[];ok(createCityCatalog(input));
  for(let run=0;run<5;run++){
   const start=performance.now(),catalog=ok(createCityCatalog(input)).catalog;builds.push(performance.now()-start);
   const t={ok:true,catalog,mapping:{sourceSchema:1,dwellingId:DEFAULT_DWELLING_ID,householdId:'scale-household',lotId:input.legacyMappings[0].lotId}};
   const token=captureNativeEffectOwner(r,t),begin=performance.now();
   for(let i=0;i<1000;i++)assert.equal(requireNativeEffectOwner(r,token).lotId,t.mapping.lotId);
   resolutions.push(performance.now()-begin);
  }
  const report={districts:n,lots:n*4,nativeContexts:1,resolutions:1000,warmRuns:5,node:process.version,
   buildMedianMs:median(builds),buildMaxMs:Math.max(...builds),resolutionMedianMs:median(resolutions),resolutionMaxMs:Math.max(...resolutions)};
  console.log('WORLD_B3_CONTEXT_SCALE '+JSON.stringify(report));
  if(n===100){assert.ok(report.buildMedianMs<=100,'frozen 400-lot build median <=100ms');assert.ok(report.resolutionMedianMs<=50,'frozen 1000 native context resolutions median <=50ms');}
 }
});
