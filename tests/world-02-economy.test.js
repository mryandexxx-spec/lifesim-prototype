import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {activeResidentActor,savedResidentActor} from '../src/resident-registry.js';
import {recordFinanceChange,restoreFinancialHistory} from '../src/finance-ledger.js';
import {boundFixture,copy,ok} from './world-02-disjoint-sessions-fixture.mjs';

const seed=()=>loadHousehold(copy(newHousehold('2026-11-21')));
const payment=(r,id)=>recordFinanceChange(r,{...r.shop,credits:r.shop.credits-1},{
 kind:'purchase',sourceId:'world-economy-test',actorId:id,atGameMinute:Math.floor(r.minutes)
});
test('ECONOMY native finance projection permits only current resident or household-owned effect',()=>{
 for(const r of [seed(),boundFixture('phone-only').root]){
  const before=copy(r);
  for(const id of ['alex','mira',null]){
   const tx=ok(payment(r,id));assert.equal(tx.entry.actorId,id);
   assert.equal(tx.shop.credits,r.shop.credits-1);
  }
  assert.equal(payment(r,'resident_999').ok,false);
  assert.deepEqual(copy(r),before);
 }
 const malformed=seed();delete malformed.otherSim;
 assert.equal(payment(malformed,'mira').ok,false);
});
test('ECONOMY v1 stored actor in another dwelling cannot debit active wallet; old journal still readable',()=>{
 let r=seed();
 const p=ok(proposeCharacterCreation(r,{identity:{firstName:'Test',lastName:'Resident',lifeStage:'adult'},
  personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
  appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
 r=ok(proposeResidentAdmission(p.root,p.id)).root;
 assert.ok(activeResidentActor(r,p.id));
 const tx=ok(payment(r,p.id));r.shop=tx.shop;r.financialHistory=tx.financialHistory;
 r.population.linksByResident[p.id]={...r.population.linksByResident[p.id],dwellingId:'dwelling_2'};
 assert.ok(savedResidentActor(r,p.id));assert.equal(activeResidentActor(r,p.id),null);
 const before=copy(r);
 assert.equal(payment(r,p.id).reason,'invalid-finance');
 assert.deepEqual(copy(r),before);
 assert.deepEqual(restoreFinancialHistory(r.financialHistory),r.financialHistory);
});

import {createLegacyLocalOwnerTopology} from '../src/city/live-owner-read.js';
import {captureEconomyIntent,projectEconomyIntent,commitV1EconomyIntent} from '../src/city/economy-owner.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {homeMarketListing,settleHomeDeliveries} from '../src/marketplace-home.js';
import {settlePantryDeliveries} from '../src/kitchen-market.js';
import {settleReadyMealDeliveries} from '../src/ready-food.js';
import {READY_MEAL_IDS} from '../src/ready-meal-catalog.js';
import {householdBillView} from '../src/household-bills.js';
const mapping=createLegacyLocalOwnerTopology().mapping;
const intentsFor=r=>[
 {type:'restock',itemId:'vegetables'},
 {type:'pantry',itemId:'grains'},
 {type:'ready',itemId:READY_MEAL_IDS[0],channel:'fridge'},
 {type:'ready',itemId:READY_MEAL_IDS[0],channel:'phone'},
 {type:'home',itemId:homeMarketListing().find(x=>x.price<=r.shop.credits)?.itemId}
];
test('ECONOMY local checkout: native exact delta, V1 quota, single-use intent and durable reload',()=>{
 for(const cmd of intentsFor(seed())){
  const r=seed(),token=captureEconomyIntent(r,'mira',mapping,cmd),before=copy(r);
  const plan=ok(projectEconomyIntent(token,r,mapping));
  assert.equal(projectEconomyIntent(token,r,{...mapping}).ok,false);
  assert.equal(projectEconomyIntent(token,seed(),mapping).ok,false);
  assert.equal(commitV1EconomyIntent(token,r,mapping,()=>({ok:false,reason:'quota'}),()=>assert.fail()).reason,'quota');
  assert.deepEqual(copy(r),before);
  let persisted;
  const tx=ok(commitV1EconomyIntent(token,r,mapping,x=>{persisted=copy(x);return {ok:true};},()=>assert.fail()));
  assert.deepEqual(copy(r),persisted);
  assert.equal(r.shop.credits,before.shop.credits-tx.price);
  assert.deepEqual(loadHousehold(persisted).financialHistory,r.financialHistory);
  assert.equal(commitV1EconomyIntent(token,r,mapping,()=>assert.fail(),()=>assert.fail()).ok,false);
 }
});
test('ECONOMY bound checkout preserves non-economic actors and sessions, exact quota and reopen',()=>{
 for(const cmd of intentsFor(seed())){
  const f=boundFixture('phone-only'),r=f.root;
  ok(f.s.write());const before=copy(r),bytes=f.st.map.get(f.bound);
  const token=captureEconomyIntent(r,'resident_4',mapping,cmd);
  const plan=ok(projectEconomyIntent(token,r,mapping));
  f.st.arm('quota');assert.equal(f.s.checkoutEconomy(r,token,mapping).reason,'quota');
  assert.deepEqual(copy(r),before);assert.equal(f.st.map.get(f.bound),bytes);
  f.st.arm('none');ok(f.s.checkoutEconomy(r,token,mapping));
  assert.equal(f.st.writes(),1);
  assert.deepEqual(copy(r),copy({...before,...plan.changes}));
  const reopened=openIndependentStorageSession(f.st,f.key,f.bound);
  assert.equal(reopened.status,'ready',reopened.reason);
  assert.deepEqual(copy(reopened.root),copy(r));
  f.st.arm('none');assert.equal(f.s.checkoutEconomy(r,token,mapping).ok,false);assert.equal(f.st.writes(),0);
 }
});
test('ECONOMY bill projection uses native cycle and anchor, rejects stale invoice',()=>{
 const r=seed();r.minutes+=8*1440;
 const bill=householdBillView(r);assert.ok(bill.unpaidCount>0);
 const command={type:'bill',cycle:bill.oldestCycle,anchor:r.householdBills.activatedDayIndex};
 const stale=captureEconomyIntent(r,'mira',mapping,{...command,cycle:command.cycle+1});
 assert.equal(projectEconomyIntent(stale,r,mapping).reason,'stale-invoice');
 const token=captureEconomyIntent(r,'mira',mapping,command);
 const tx=ok(commitV1EconomyIntent(token,r,mapping,()=>({ok:true}),()=>assert.fail()));
 assert.equal(tx.cycle,bill.oldestCycle);assert.equal(r.householdBills.lastPaidCycle,bill.oldestCycle);
});

test('ECONOMY paid deliveries settle once at destination without a second debit or receipt',()=>{
 const r=seed();
 for(const cmd of intentsFor(r).filter(c=>c.type==='pantry'||c.type==='home'||c.type==='ready'&&c.channel==='phone')){
  const token=captureEconomyIntent(r,'mira',mapping,cmd);
  ok(commitV1EconomyIntent(token,r,mapping,()=>({ok:true}),()=>assert.fail()));
 }
 const money=copy(r.shop),history=copy(r.financialHistory);
 r.minutes+=30;
 assert.equal(settlePantryDeliveries(r).length,1);
 assert.equal(settleReadyMealDeliveries(r).length,1);
 assert.equal(settleHomeDeliveries(r).length,1);
 assert.deepEqual(r.shop,money);assert.deepEqual(r.financialHistory,history);
 const restored=loadHousehold(copy(r));
 for(const settle of [settlePantryDeliveries,settleReadyMealDeliveries,settleHomeDeliveries]){
  assert.equal(settle(r).length,0);assert.equal(settle(restored).length,0);
 }
 assert.deepEqual(restored.shop,money);assert.deepEqual(restored.financialHistory,history);
});
test('ECONOMY bound checkout uncertainty fences retry; reopen uses durable authoritative purchase',()=>{
 const f=boundFixture('phone-only'),r=f.root;
 ok(f.s.write());const before=copy(r),cmd={type:'pantry',itemId:'grains'};
 const token=captureEconomyIntent(r,'resident_4',mapping,cmd);
 const plan=ok(projectEconomyIntent(token,r,mapping));
 f.st.arm('after-throw');
 assert.equal(f.s.checkoutEconomy(r,token,mapping).reason,'uncertain-write');
 assert.equal(f.s.uncertain,true);assert.equal(f.s.locked,true);
 assert.deepEqual(copy(r),before);
 f.st.arm('none');assert.equal(f.s.checkoutEconomy(r,token,mapping).ok,false);assert.equal(f.st.writes(),0);
 const reopened=openIndependentStorageSession(f.st,f.key,f.bound);
 assert.equal(reopened.status,'ready',reopened.reason);
 assert.deepEqual(copy(reopened.root),copy({...before,...plan.changes}));
});

import {createFurnitureEditor} from '../src/furniture-editor.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {settleCareerTimeOff} from '../src/career-timeoff.js';
test('ECONOMY furniture timeline changes only after confirmation and refuses stale wallet',()=>{
 const r=seed(),editor=createFurnitureEditor(r.world.furniture,r.shop),before=editor.state();
 assert.ok(editor.matches(r.world.furniture,r.shop));
 assert.equal(editor.matches(r.world.furniture,{...r.shop,credits:r.shop.credits+10}),false);
 const pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');
 assert.ok(pose);const buy=ok(buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose));
 assert.equal(editor.transactMarket(buy,()=>false).reason,'save-failed');
 assert.deepEqual(editor.state(),before);
 let saved;const done=ok(editor.transactMarket(buy,next=>{saved=copy(next);return true;}));
 assert.deepEqual(done.world,saved.world);assert.deepEqual(done.shop,saved.shop);
 const after=editor.state();
 assert.equal(editor.undo(()=>false).reason,'save-failed');assert.deepEqual(editor.state(),after);
 const undo=ok(editor.undo(()=>true));assert.deepEqual(undo.shop,before.shop);
 const undone=editor.state();assert.equal(editor.redo(()=>false).reason,'save-failed');assert.deepEqual(editor.state(),undone);
 assert.deepEqual(ok(editor.redo(()=>true)).shop,after.shop);
});
test('ECONOMY leave settlement cannot change another dwelling or absent owner',()=>{
 const r=seed(),id='resident_999';
 r.careerSystem.byResident[id]={timeOff:{bookings:[{id:'foreign',type:'unpaid',start:0,end:60,settled:false}]}};
 const before=copy(r);
 assert.deepEqual(settleCareerTimeOff(r,id,100),[]);assert.deepEqual(copy(r),before);
});
