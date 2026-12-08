import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {fourResidentFixture} from './world-03-four-fixture.mjs';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,acquireSaveLease,releaseSaveLease} from '../src/city/persistence-session.js';
import {parseCityEnvelope,readCitySourceFence} from '../src/city/persisted-state.js';
import {prepareCityOwnerMigration,verifyCityOwnerMigration} from '../src/city/city3-owner-state.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {captureEconomyIntent} from '../src/city/economy-owner.js';
import {homeMarketListing} from '../src/marketplace-home.js';
import {enqueueAction} from '../src/action-queue.js';

const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const top=ok(createNeighborhoodTopology());
async function fixture(t,root){
 const original=JSON.stringify(root),map=new Map([['source',original]]);
 let writes=0;
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>{assert.equal(k,'bound');writes++;map.set(k,v);}};
 const grant=await acquireSaveLease({request:(_n,_o,fn)=>fn({name:'bound'})},'bound');
 assert.equal(grant.status,'held');const lease=grant.lease;assert.ok(lease);
 t.after(()=>releaseSaveLease(lease));
 const native=openIndependentStorageSession(storage,'source','bound');
 assert.equal(native.status,'ready',native.reason);
 const capture=ok(captureCityMigration(storage,{...top,sourceKey:'source',key:'bound',lease,expectedRuntimeRoot:native.root})).capture;
 const proposal=ok(prepareCityMigration(capture)).proposal;
 ok(commitCityMigration(proposal,{expectedRuntimeRoot:native.root}));
 const session=openIndependentStorageSession(storage,'source','bound',{...top,lease});
 assert.equal(session.status,'ready',session.reason);
 return {session,storage,original,writes:()=>writes};
}
function fresh(){
 const r=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(r,false);return r;
}
function check(f){
 const bytes=f.storage.getItem('bound'),writes=f.writes(),source=f.storage.getItem('source');
 const before=ok(parseCityEnvelope(bytes,top.catalog,top.mapping,undefined,top.spatial));
 const {state,bytes:image}=ok(prepareCityOwnerMigration(bytes,top));
 const verified=ok(verifyCityOwnerMigration(bytes,image,top));
 assert.deepEqual(verified.layout,before.layout);
 assert.deepEqual(verified.state,state);
 assert.equal(state.schema,3);assert.ok(Object.isFrozen(state)&&Object.isFrozen(state.registry));
 const hid=top.mapping.householdId,h=state.households[hid];
 assert.deepEqual(h.domains,before.envelope.state.households[hid]);
 assert.deepEqual(state.people,before.envelope.state.people);
 assert.deepEqual(state.personRows,before.envelope.state.personRows);
 assert.deepEqual(state.lots,before.envelope.state.lots);
 assert.deepEqual(state.clock,before.envelope.state.clock);
 assert.deepEqual(state.systems.sportsWorld,before.envelope.state.systems.sportsWorld);
 assert.deepEqual(state.systems.socialGraph,before.envelope.state.systems.socialGraph);
 assert.equal(h.systems.career.nextEmploymentId,undefined);
 assert.equal(state.registry.allocators.nextEmploymentId,before.envelope.state.systems.career.nextEmploymentId);
 assert.equal(state.registry.allocators.nextApplicationId,before.envelope.state.systems.recruitment.nextApplicationId);
 assert.deepEqual(h.systems.career.settlementIds,before.envelope.state.systems.career.settlementIds);
 assert.equal(ok(readCitySourceFence(before.envelope)).source,source);
 assert.equal(f.storage.getItem('bound'),bytes);assert.equal(f.storage.getItem('source'),f.original);assert.equal(f.writes(),writes);
 return {before,state,bytes,image};
}
test('WORLD-04 B1 initial owner partition uses real selected city2 and full native inverse without storage mutation',async t=>{
 const f=await fixture(t,fresh());check(f);
});
test('WORLD-04 B1 retains actual paid destination, FIFO, CAS history and waiting identity',async t=>{
 const four=fourResidentFixture(),created=ok(proposeCharacterCreation(four.root,{
  identity:{firstName:'Waiting',lastName:'Fixture',lifeStage:'adult'},
  personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
  appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
 const f=await fixture(t,created.root),s=f.session;
 ok(s.residence({type:'move-out',id:four.extras[0],confirmed:true}));
 const root=s.root,offer=homeMarketListing().find(x=>x.price<=root.shop.credits);
 assert.ok(offer);
 const token=captureNativeEffectOwner(root,top);assert.ok(token);
 ok(s.checkoutEconomy(root,captureEconomyIntent(root,'alex',top.mapping,{type:'home',itemId:offer.itemId},token),top.mapping));
 assert.ok(enqueueAction(s.root.actionQueues,'mira',{type:'object',actionId:'sofa'}));ok(s.write());
 const {state,before}=check(f),h=state.households[top.mapping.householdId];
 assert.equal(state.registry.linksByResident[four.extras[0]].dwellingId,null);
 assert.equal(state.people[four.extras[0]].clock.kind,'frozen');
 assert.ok(state.registry.characterLibrary.profilesById[created.id]);
 assert.equal(state.registry.identityHistoryOwner[created.id],top.mapping.householdId);
 assert.equal(h.domains.homeMarket.orders.length,1);
 assert.deepEqual(h.domains.homeMarket.orders[0].address,before.layout.shared.homeMarket.orders[0].ownedEffect);
 assert.ok(state.personRows.actionQueue.mira.length>0);
});
test('WORLD-04 B1 migration image rejects changes, additional owner and unsupported sources',async t=>{
 const f=await fixture(t,fresh()),{state,bytes,image}=check(f),hid=top.mapping.householdId,writeCount=f.writes();
 for(const edit of [
  x=>{x.households[hid].domains.shop.credits+=1;},
  x=>{x.households.other=copy(x.households[hid]);},
  x=>{x.registry.identityHistoryOwner.alex='other';},
  x=>{x.registry.allocators.nextEmploymentId+=1;},
  x=>{x.households[hid].systems.career.nextEmploymentId=99;},
  x=>{x.people.alex.actor.needs.hunger-=1;},
  x=>{delete x.personRows;},
  x=>{x.households[hid].nativePersonOrder.reverse();},
  x=>{x.systems.unknown={};}
 ]){
  const bad=copy(state);edit(bad);
  assert.equal(verifyCityOwnerMigration(bytes,JSON.stringify(bad),top).ok,false);
 }
 assert.equal(verifyCityOwnerMigration(bytes,'{',top).ok,false);
 assert.equal(prepareCityOwnerMigration(f.original,top).ok,false);
 assert.equal(prepareCityOwnerMigration(bytes,{...top,spatial:null}).ok,false);
 assert.equal(verifyCityOwnerMigration(bytes,image,{...top,mapping:{...top.mapping,householdId:'other'}}).ok,false);
 assert.equal(f.storage.getItem('bound'),bytes);assert.equal(f.writes(),writeCount);
});
