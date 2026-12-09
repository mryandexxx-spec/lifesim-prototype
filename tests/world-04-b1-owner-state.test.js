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
import {prepareCityOwnerMigration,verifyCityOwnerMigration,assembleCityOwnerState,restoreCityOwnerState} from '../src/city/city3-owner-state.js';
import {catalogSnapshot,createCityCatalog} from '../src/city/catalog.js';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {residentIdsForSimulation,setIndependentHouseholdControls} from '../src/resident-activity-runtime.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {partitionDetachedOwnerSlice} from '../src/city/persisted-state.js';
import {ownedEffectKey} from '../src/city/effect-address.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {captureEconomyIntent,projectEconomyIntent,adoptEconomyIntent} from '../src/city/economy-owner.js';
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
 const metadata=state.households[top.mapping.householdId].projection;
 assert.deepEqual(metadata.globalFields,[...metadata.globalFields].sort());
 assert.deepEqual(metadata.personTables,[...metadata.personTables].sort());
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


// Reuse the already qualified synthetic-only fresh CAS preparation recipe from
// reference R6 (blob 1e98924d). No sealed heldout values, native replay or
// removal of real user records. Only the freshly created demo scaffolding.
function cleanSyntheticB(r,address){
 // This is a new synthetic oracle only: remove freshly constructed demo scaffolding
 // before any simulation or hire/paid order. Not a migration or user-data deletion.
 const l=copy(snapshotIndependentHousehold(r)),s=l.shared;
 assert.deepEqual(Object.keys(l.people).sort(),['alex','mira','resident_3','resident_4']);
 assert.ok(l.linksByResident.alex.dwellingId===null&&l.linksByResident.mira.dwellingId===null);
 assert.equal(s.financialHistory.entries.length,0);
 assert.equal(s.homeMarket.orders.length,0);
 assert.equal(s.careerSystem.settlementIds.length,0);
 assert.equal(s.careerSystem.incidentIds.length,0);
 assert.ok(!s.careerSystem.byResident.alex&&!s.careerSystem.byResident.mira);
 assert.ok(!s.recruitmentSystem.byResident.alex&&!s.recruitmentSystem.byResident.mira);
 const old=['alex','mira'],remove=m=>{if(m)for(const id of old)delete m[id];};
 for(const id of old){delete l.people[id];delete l.linksByResident[id];delete l.runtimeClockByResident[id];}
 l.activeDwellingId=address.dwellingId;
 l.linksByResident.resident_3={familyId:'fixture-family-b',dwellingId:address.dwellingId};
 l.linksByResident.resident_4={familyId:'fixture-family-b',dwellingId:null};
 assert.equal(l.kinship.length,0);
 for(const map of [s.careerSystem.byResident,s.careerSystem.incidentHistory,s.careerSystem.endedContracts,s.careerSystem.portableLeave,s.careerSystem.professionalGoals?.byResident,s.recruitmentSystem.byResident,s.recruitmentSystem.history,s.recruitmentSystem.cooldowns,s.inventory,s.gardenRoutine?.byResident,s.gardenMilestones?.byResident,s.poolAutoRoutine?.byResident,s.recurringTasks?.byResident,s.lifeAspirations?.byResident,s.lifeBiography?.byResident,s.artMarket?.byResident])remove(map);
 const g=s.socialGraph;
 assert.ok(g.familyLinks.every(e=>!old.includes(e.from)&&!old.includes(e.to)),'unexpected synthetic kinship');
 for(const [k,v] of Object.entries(g.pairs)){
  if(v.ids.some(id=>old.includes(id))){assert.ok(v.ids.every(id=>old.includes(id)),'mixed reference; do not strip');delete g.pairs[k];}
 }
 g.persons=g.persons.filter(id=>!old.includes(id));remove(g.lifeStages);
 delete s.relationship; // native optional legacy transport; no genuine B history
 for(const id of old){
  for(const kind of ['Admire','Talk']){const k=id+'Last'+kind+'At';if(Object.hasOwn(s.gardenRewards??{},k))assert.equal(s.gardenRewards[k],null,'unexpected demo reward');}
 }
 // No blanket recursive deletion. Refuse all residual old identity references,
 // except existing codec's null garden markers, before strict native restoration.
 function inspect(value,path=[]){
  if(typeof value==='string')assert.ok(!old.includes(value),'residual demo identity '+path.join('.'));
  if(value&&typeof value==='object')for(const [k,v] of Object.entries(value)){
   assert.ok(!old.includes(k),'residual demo key '+[...path,k].join('.'));inspect(v,[...path,k]);
  }
 }
 inspect(l);
 const b=JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout:l});
 const clean=ok(restoreIndependentCheckpointBytes(b)).root;
 assert.deepEqual(Object.keys(clean.people).sort(),['resident_3','resident_4']);
 assert.deepEqual(residentIdsForSimulation(clean),['resident_3']);
 assert.ok(clean.characterLibrary.profilesById.resident_5);
 assert.equal(clean.linksByResident.resident_4.dwellingId,null);
 return clean;
 }
const B={householdId:'fixture-house-b',dwellingId:'fixture-dwelling-b',lotId:'fixture-lot-b'};
const C={householdId:'fixture-house-c',dwellingId:'fixture-dwelling-c',lotId:'fixture-lot-c'};
function expanded(){
 const raw=copy(ok(catalogSnapshot(top.catalog)).value),home=raw.lots.find(x=>x.id===top.mapping.lotId);
 raw.revision++;
 for(const [a,i] of [[B,1],[C,2]]){
  const districtId='fixture-district-'+i;
  raw.districts.push({id:districtId,nameKey:districtId,transform:{x:120*i,z:45,yaw:Math.PI/2},available:true});
  raw.lots.push({...copy(home),id:a.lotId,districtId,addressKey:a.lotId,manifestId:'fixture-native-lot'});
 }
 const catalog=ok(createCityCatalog(raw)).catalog;
 assert.deepEqual(raw.legacyMappings,[{sourceSchema:1,lotId:top.mapping.lotId}]);
 // This compatibility mapping is ONLY for the standalone native oracle
 // producing actual paid orders, never an input to the candidate codec.
 const oracleRaw=copy(raw);oracleRaw.legacyMappings=[{sourceSchema:1,lotId:B.lotId}];
 const oracle={ok:true,catalog:ok(createCityCatalog(oracleRaw)).catalog,mapping:{sourceSchema:1,...B}};
 return {raw,catalog,oracle};
}
function buyNative(r,oracle,id,type,itemId){
 const owner=captureNativeEffectOwner(r,oracle),intent=captureEconomyIntent(r,id,oracle.mapping,{type,itemId},owner);
 assert.ok(owner&&intent);
 const plan=ok(projectEconomyIntent(intent,r,oracle.mapping));assert.ok(adoptEconomyIntent(intent,r,oracle.mapping,plan));
 return plan.tx.order;
}
function hire(r,id,n){
 r.careerSystem.nextEmploymentId=n;
 const offer=ok(acceptCareerOffer(r,id,'editorial'));r.careerSystem=offer.careerSystem;
 assert.equal(r.careerSystem.byResident[id].employmentId,'e'+n);
}
function nativeB(oracle,n=2){
 const four=fourResidentFixture(),created=ok(proposeCharacterCreation(four.root,{
  identity:{firstName:'Waiting',lastName:'Fixture',lifeStage:'adult'},
  personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
  appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
 assert.deepEqual(four.extras,['resident_3','resident_4']);assert.equal(created.id,'resident_5');
 const raw=JSON.stringify(created.root),map=new Map([['source',raw]]);
 const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>{assert.equal(k,'candidate');map.set(k,v);}};
 const session=openIndependentStorageSession(store,'source','candidate');assert.equal(session.status,'ready',session.reason);ok(session.write());
 for(const id of ['alex','mira','resident_4'])ok(session.residence({type:'move-out',id,confirmed:true}));
 const root=cleanSyntheticB(session.root,B);
 assert.equal(map.get('source'),raw);hire(root,'resident_3',n);
 buyNative(root,oracle,'resident_3','home','legacy.plant');
 buyNative(root,oracle,'resident_3','pantry','grains');
 return {address:copy(B),bytes:ok(prepareIndependentCheckpointWrite(root)).bytes};
}
async function two(t){
 const config=expanded(),root=fresh();root.careerSystem=ok(acceptCareerOffer(root,'alex','editorial')).careerSystem;
 const f=await fixture(t,root),s=f.session,r=s.root;
 for(const [type,itemId] of [['home','legacy.plant'],['pantry','grains']]){
  const owner=captureNativeEffectOwner(r,top);
  ok(s.checkoutEconomy(r,captureEconomyIntent(r,'alex',top.mapping,{type,itemId},owner),top.mapping));
 }
 const source=f.storage.getItem('bound'),a=ok(parseCityEnvelope(source,top.catalog,top.mapping,undefined,top.spatial));
 const b=nativeB(config.oracle),bNative=ok(restoreIndependentCheckpointBytes(b.bytes));
 assert.deepEqual(a.layout.clock,JSON.parse(b.bytes).layout.clock);
 assert.deepEqual(a.layout.shared.sportsWorld,bNative.root.sportsWorld);
 return {f,source,a,b,bNative,...config};
}
test('WORLD-04 B1 two actual native households, disjoint CAS identities, one canonical city and exact inverse',async t=>{
 const x=await two(t),before=x.f.writes(),hid=top.mapping.householdId;
 const input={catalog:x.catalog,neighbors:[x.b]},built=ok(assembleCityOwnerState(x.source,top,input)),state=built.state;
 const restored=ok(restoreCityOwnerState(x.source,built.bytes,top,x.catalog));
 assert.deepEqual(restored.layouts[hid],x.a.layout);
 assert.deepEqual(restored.layouts[B.householdId],snapshotIndependentHousehold(x.bNative.root));
 assert.deepEqual(restored.state,state);assert.ok(Object.isFrozen(state.registry));
 assert.equal(Object.keys(state.households).length,2);assert.equal(Object.keys(state.dwellings).length,2);assert.equal(Object.keys(state.lots).length,2);
 assert.equal(state.registry.nextResidentSerial,6);assert.equal(state.registry.allocators.nextEmploymentId,3);
 assert.deepEqual(Object.keys(state.people).sort(),['alex','mira','resident_3','resident_4']);
 assert.equal(state.registry.linksByResident.resident_4.dwellingId,null);assert.equal(state.people.resident_4.clock.kind,'frozen');
 assert.ok(state.registry.characterLibrary.profilesById.resident_5);
 assert.equal(state.registry.identityHistoryOwner.resident_5,B.householdId);
 assert.ok(!Object.hasOwn(restored.layouts[hid].shared,'characterLibrary'));
 assert.equal(state.households[hid].projection.nextResidentSerial,3);
 assert.equal(state.households[B.householdId].projection.nextResidentSerial,6);
 assert.deepEqual(state.systems.socialGraph.persons.slice().sort(),['alex','mira','resident_3','resident_4']);
 assert.deepEqual(state.systems.sportsWorld,x.a.layout.shared.sportsWorld);
 const a=state.households[hid].domains,b=state.households[B.householdId].domains;
 assert.equal(a.homeMarket.orders[0].payload.id,b.homeMarket.orders[0].payload.id);
 assert.equal(a.homeMarket.orders[0].payload.instanceId,b.homeMarket.orders[0].payload.instanceId);
 assert.equal(a.kitchen.pantryDeliveries[0].payload.id,b.kitchen.pantryDeliveries[0].payload.id);
 assert.notEqual(ownedEffectKey(a.homeMarket.orders[0].address),ownedEffectKey(b.homeMarket.orders[0].address));
 assert.equal(a.financialHistory.entries[0].payload.id,b.financialHistory.entries[0].payload.id);
 assert.notEqual(ownedEffectKey(a.financialHistory.entries[0].address),ownedEffectKey(b.financialHistory.entries[0].address));
 // Exercise the existing native allocator against the city high-water mark;
 // NOT a committed city hire command (B2/B3).
 const next=ok(restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:2,layout:restored.layouts[hid]}),{spatial:top.spatial})).root;
 hire(next,'mira',state.registry.allocators.nextEmploymentId);assert.equal(next.careerSystem.byResident.mira.employmentId,'e3');
 assert.equal(state.registry.allocators.nextEmploymentId,3);
 const reordered=copy(x.raw);for(const k of ['districts','lots','portals','edges'])reordered[k].reverse();
 assert.equal(ok(assembleCityOwnerState(x.source,top,{catalog:ok(createCityCatalog(reordered)).catalog,neighbors:[x.b]})).bytes,built.bytes);
 assert.equal(x.f.storage.getItem('bound'),x.source);assert.equal(x.f.writes(),before);
});
test('WORLD-04 B1 duplicate owner, employment collision, foreign effect and missing legacy intake refuse',async t=>{
 const x=await two(t),opts=neighbors=>({catalog:x.catalog,neighbors});
 const reject=(neighbors,reason)=>{const r=assembleCityOwnerState(x.source,top,opts(neighbors));assert.equal(r.ok,false);if(reason)assert.equal(r.reason,reason);};
 reject([x.b,x.b],'city3-duplicate-household');
 reject([nativeB(x.oracle,1)],'city3-employment-collision');
 function alter(input,edit){
  const env=JSON.parse(input.bytes),address=copy(input.address);edit(env.layout,address);
  return {address,bytes:JSON.stringify(env)};
 }
 const second=alter(x.b,(l,a)=>{
  const old=a.dwellingId;Object.assign(a,C);l.activeDwellingId=a.dwellingId;
  for(const v of Object.values(l.linksByResident)){if(v.dwellingId===old)v.dwellingId=a.dwellingId;v.familyId='fixture-family-c';}
  for(const rows of [l.shared.financialHistory.entries,l.shared.homeMarket.orders,l.shared.kitchen.pantryDeliveries])
   for(const row of rows)Object.assign(row.ownedEffect,a);
 });
 // Native-valid negative: both detached owners independently invert, but
 // their real known identities (including dormant) cannot coexist twice.
 ok(partitionDetachedOwnerSlice(second.bytes,x.catalog,second.address));
 reject([x.b,second],'city3-duplicate-known-person');
 const wrong=alter(x.b,l=>{l.shared.homeMarket.orders[0].ownedEffect.householdId=top.mapping.householdId;});
 reject([wrong],'city-effect-destination');
 const legacy=alter(x.b,l=>{delete l.shared.homeMarket.orders[0].ownedEffect;});
 reject([legacy]);
 const paused=x.bNative.root;assert.ok(setIndependentHouseholdControls(paused,{paused:true}));
 reject([{address:B,bytes:ok(prepareIndependentCheckpointWrite(paused)).bytes}],'city3-common-clock');
 assert.equal(x.f.storage.getItem('bound'),x.source);
});
test('WORLD-04 B1 closed multi-owner inverse rejects dropped/orphaned or readdressed state',async t=>{
 const x=await two(t),built=ok(assembleCityOwnerState(x.source,top,{catalog:x.catalog,neighbors:[x.b]}));
 const reject=edit=>{const bad=copy(built.state);edit(bad);const r=restoreCityOwnerState(x.source,JSON.stringify(bad),top,x.catalog);assert.equal(r.ok,false);};
 for(const edit of [
  s=>{s.registry.identityHistoryOwner.resident_4=top.mapping.householdId;},
  s=>{s.registry.allocators.nextEmploymentId=2;},
  s=>{delete s.registry.characterLibrary.profilesById.resident_5;},
  s=>{s.people.resident_4.clock={kind:'shared'};},
  s=>{s.dwellings[C.dwellingId]={householdId:B.householdId,lotId:C.lotId};},
  s=>{s.lots[C.lotId]=copy(s.lots[B.lotId]);},
  s=>{s.households[B.householdId].domains.financialHistory.entries[0].address.householdId=top.mapping.householdId;},
  s=>{s.households[B.householdId].projection.nativeGraph='fake';},
  s=>{s.households[B.householdId].nativePersonOrder.push('resident_3');},
  s=>{s.systems.socialGraph.persons.push('resident_3');}
 ])reject(edit);
 assert.equal(verifyCityOwnerMigration(x.source,built.bytes,top).ok,false,'initial migration cannot smuggle a new family');
 assert.equal(restoreCityOwnerState(x.source,built.bytes,top,top.catalog).ok,false,'wrong catalog');
});
