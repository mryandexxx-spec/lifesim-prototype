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
