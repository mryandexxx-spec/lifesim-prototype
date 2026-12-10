import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {fourResidentFixture} from './world-03-four-fixture.mjs';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,prepareCity3InitialMigration,commitCity3InitialMigration,acquireSaveLease,releaseSaveLease,saveLeaseGeneration,
 openCity3StorageSession,captureCity3Recovery,captureRecovery,recordRecoveryExport,exportRecoveryBranch,
 previewCity3RecoveryRestore,commitCity3RecoveryRestore,cancelCity3RecoveryRestore,previewRecoveryRestore,
 previewCity3InitialRecoveryRestore,commitCity3InitialRecoveryRestore} from '../src/city/persistence-session.js';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';
import {parseCityEnvelope,readCitySourceFence} from '../src/city/persisted-state.js';
import {prepareCityOwnerMigration,verifyCityOwnerMigration,assembleCityOwnerState,restoreCityOwnerState,projectCityOwnerLayouts,captureCity3CompactHome,qualifyCity3CompactHomeAction,projectCity3CompactCareStep,projectCity3CompactCareDayRolloverStep,beginCity3CompactCareSequence} from '../src/city/city3-owner-state.js';
import {catalogSnapshot,createCityCatalog} from '../src/city/catalog.js';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {residentIdsForSimulation,setIndependentHouseholdControls,enableIndependentIntegratedRuntime,dispatchAdditionalResidentQueues} from '../src/resident-activity-runtime.js';
import {snapshotIndependentHousehold,savedResidentActor,createIndependentSoloHousehold} from '../src/resident-registry.js';
import {prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes,validateCompactOwnerCheckpointBytes,beginDetachedCompactCareWorkset,takeVerifiedCompactCareOutput} from '../src/independent-migration-stage.js';
import {partitionDetachedOwnerSlice,restoreDetachedOwnerSlice,partitionNativeCheckpoint,sameDetachedOwnerSliceNativeInput,sameCityPartitionNativeInput,city3ProjectionPartitionInput,partitionDetachedOwnerSliceForCity3Projection} from '../src/city/persisted-state.js';
import {previewNativeDestination,enqueueNativeTravel,dispatchNativeTravel} from '../src/city/spatial-runtime.js';
import {spatialEdge,spatialPortal,canEnterSpatialLot} from '../src/city/spatial.js';
import {createProspectiveResidentialGeometry,createCompactResidentialWorld,compactNativeLotView,restoreCompactResidentialWorld} from '../src/city/native-lot.js';
import {ownedEffectKey} from '../src/city/effect-address.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {captureEconomyIntent,projectEconomyIntent,adoptEconomyIntent} from '../src/city/economy-owner.js';
import {homeMarketListing,proposeHomeDelivery} from '../src/marketplace-home.js';
import {prepareCity3InitialEnvelope,parseCity3InitialEnvelope,parseCity3Envelope,prepareCity3CurrentEnvelope,prepareCity3DraftResidenceEnvelope,prepareCity3CompactCareStep,prepareCity3CompactCareDayRolloverStep} from '../src/city/city3-envelope.js';
import {enqueueAction} from '../src/action-queue.js';
import {calendarAt} from '../src/calendar-core.js';
import {advanceSportsWorld} from '../src/sports-league.js';
import {SPORTS_SEASON_DAYS} from '../src/sports-catalog.js';
import {newHouseholdBills,progressHouseholdBills,BILL_PERIOD_DAYS} from '../src/household-bills.js';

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
 return {session,storage,original,lease,writes:()=>writes};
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
function syntheticNeighborRoot(address){
 const four=fourResidentFixture(),created=ok(proposeCharacterCreation(four.root,{
  identity:{firstName:'Waiting',lastName:'Fixture',lifeStage:'adult'},
  personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
  appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
 assert.deepEqual(four.extras,['resident_3','resident_4']);assert.equal(created.id,'resident_5');
 const raw=JSON.stringify(created.root),map=new Map([['source',raw]]);
 const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>{assert.equal(k,'candidate');map.set(k,v);}};
 const session=openIndependentStorageSession(store,'source','candidate');assert.equal(session.status,'ready',session.reason);ok(session.write());
 for(const id of ['alex','mira','resident_4'])ok(session.residence({type:'move-out',id,confirmed:true}));
 const root=cleanSyntheticB(session.root,address);
 assert.equal(map.get('source'),raw);return root;
}
function nativeB(oracle,n=2){
 const root=syntheticNeighborRoot(B);hire(root,'resident_3',n);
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


// B2b.2 qualification: this synthetic already-admitted two-owner image is
// ONLY a pure codec fixture. No production admission command exists yet.
function currentFixture(x){
 const initial=ok(prepareCity3InitialEnvelope(x.source,top)),state=ok(assembleCityOwnerState(x.source,top,{catalog:x.catalog,neighbors:[{address:x.b.address,bytes:x.b.bytes}]})).state;
 const envelope={...copy(initial.envelope),phase:'current',meta:{...initial.envelope.meta,generation:initial.envelope.meta.generation+1},
  currentCatalog:copy(ok(catalogSnapshot(x.catalog)).value),state};
 return {initial,bytes:JSON.stringify(envelope),state};
}
function nativeFromLayout(layout,spatial=null){
 return ok(restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout}),{spatial})).root;
}
function refused(result,reason){assert.equal(result.ok,false);if(reason)assert.equal(result.reason,reason);}
test('WORLD-04 B2b.2 current City3 envelope roundtrip after actual purchases in two existing native households',async t=>{
 const x=await two(t),f=currentFixture(x),before=x.f.writes(),hid=top.mapping.householdId;
 const prior=ok(parseCity3Envelope(f.bytes,top,x.catalog));
 assert.equal(prior.phase,'current');assert.deepEqual(prior.state,undefined);
 assert.deepEqual(prior.layouts[hid],x.a.layout);
 assert.deepEqual(prior.layouts[B.householdId],snapshotIndependentHousehold(x.bNative.root));
 assert.equal(prior.envelope.recovery.bytes,x.source);assert.equal(prior.source,x.f.original);
 refused(parseCity3InitialEnvelope(f.bytes,top));
 refused(parseCity3Envelope(f.bytes,top));
 const a=nativeFromLayout(prior.layouts[hid],top.spatial),b=nativeFromLayout(prior.layouts[B.householdId]);
 const oldA=a.shop.credits,oldB=b.shop.credits;
 buyNative(a,top,'alex','home','legacy.plant');buyNative(b,x.oracle,'resident_3','home','legacy.plant');
 assert.ok(a.shop.credits<oldA&&b.shop.credits<oldB);
 const layouts={[hid]:snapshotIndependentHousehold(a),[B.householdId]:snapshotIndependentHousehold(b)};
 const projected=ok(projectCityOwnerLayouts(x.source,JSON.stringify(f.state),layouts,top,x.catalog));
 assert.deepEqual(projected.layouts,layouts);
 const saved=ok(prepareCity3CurrentEnvelope(f.bytes,projected.bytes,top,x.catalog));
 assert.equal(saved.changed,true);assert.equal(saved.parsed.envelope.meta.generation,prior.envelope.meta.generation+1);
 assert.equal(saved.parsed.envelope.recovery.bytes,x.source);
 assert.deepEqual(saved.parsed.envelope.sourceFence,prior.envelope.sourceFence);
 const cold=ok(parseCity3Envelope(saved.bytes,top,x.catalog));assert.deepEqual(cold.layouts,layouts);
 const aRows=cold.envelope.state.households[hid].domains.homeMarket.orders,bRows=cold.envelope.state.households[B.householdId].domains.homeMarket.orders;
 assert.equal(aRows.length,2);assert.equal(bRows.length,2);
 assert.equal(aRows[1].payload.id,bRows[1].payload.id);
 assert.notEqual(ownedEffectKey(aRows[1].address),ownedEffectKey(bRows[1].address));
 assert.deepEqual(aRows[0],f.state.households[hid].domains.homeMarket.orders[0]);
 assert.deepEqual(bRows[0],f.state.households[B.householdId].domains.homeMarket.orders[0]);
 const noop=ok(prepareCity3CurrentEnvelope(saved.bytes,projected.bytes,top,x.catalog));
 assert.equal(noop.changed,false);assert.equal(noop.bytes,saved.bytes);
 assert.equal(x.f.storage.getItem('bound'),x.source);assert.equal(x.f.writes(),before);
});
test('WORLD-04 B2b.2 initial and current formats cannot masquerade, and the complete catalog is pinned',async t=>{
 const x=await two(t),f=currentFixture(x),raw=JSON.parse(f.bytes);
 for(const edit of [
  y=>{y.phase='unknown';},y=>{delete y.phase;},y=>{y.meta.generation--;},y=>{y.meta.epoch='0'.repeat(32);},
  y=>{y.meta.lineageId='1'.repeat(32);},y=>{y.recovery.bytes=f.bytes;},y=>{y.binding.catalog.revision++;},
  y=>{y.currentCatalog.lots.find(z=>z.id===B.lotId).transform.x+=1;},y=>{y.sourceFence={kind:'missing'};},
  y=>{y.state.households[B.householdId].projection.extra=true;}
 ]){
  const bad=copy(raw);edit(bad);refused(parseCity3Envelope(JSON.stringify(bad),top,x.catalog));
 }
 const different=copy(x.raw);different.lots.find(z=>z.id===B.lotId).transform.x+=1;
 refused(parseCity3Envelope(f.bytes,top,ok(createCityCatalog(different)).catalog),'city3-current-catalog-mismatch');
 refused(parseCity3Envelope(f.initial.bytes,top,x.catalog),'city3-initial-catalog-mismatch');
 const single=ok(parseCity3Envelope(f.initial.bytes,top));assert.equal(single.phase,'initial');assert.deepEqual(single.layout,x.a.layout);
 // The ordinary continuation factory never admits a second owner/catalog
 // simply because the input is a valid multi-owner structural image.
 refused(prepareCity3CurrentEnvelope(f.initial.bytes,JSON.stringify(f.state),top,x.catalog));
 assert.equal(x.f.storage.getItem('bound'),x.source);
});
test('WORLD-04 B2b.2 exact continuity rejects structurally valid receipt rewrites and counter rollback for either owner',async t=>{
 const x=await two(t),f=currentFixture(x),hid=top.mapping.householdId;
 for(const owner of [hid,B.householdId]){
  const altered=copy(f.state),row=altered.households[owner].domains.homeMarket.orders[0];
  row.payload.dueAt+=1;
  const candidate=JSON.stringify(altered);ok(restoreCityOwnerState(x.source,candidate,top,x.catalog));
  refused(prepareCity3CurrentEnvelope(f.bytes,candidate,top,x.catalog),'city3-retained-effect-changed');
 }
 // Native shop allocation may advance beyond retained rows; a second
 // structurally valid checkpoint may not roll its durable watermark back.
 const raised=copy(f.state);raised.households[B.householdId].domains.shop.nextId+=10;
 const advanced=ok(prepareCity3CurrentEnvelope(f.bytes,JSON.stringify(raised),top,x.catalog));
 refused(prepareCity3CurrentEnvelope(advanced.bytes,JSON.stringify(f.state),top,x.catalog),'city3-watermark-regressed');
 // Use a freshly built single-owner projection for the extended catalog,
 // rather than mutating frozen state or faking a native neighbor mapping.
 const reduced=ok(assembleCityOwnerState(x.source,top,{catalog:x.catalog})).state;
 refused(prepareCity3CurrentEnvelope(f.bytes,JSON.stringify(reduced),top,x.catalog),'city3-owner-set-changed');
 const incomplete=copy(ok(parseCity3Envelope(f.bytes,top,x.catalog)).layouts);delete incomplete[B.householdId];
 refused(projectCityOwnerLayouts(x.source,JSON.stringify(f.state),incomplete,top,x.catalog),'city3-layout-owner-set');
});
test('WORLD-04 B2b.2 legacy intake can be retired but cannot be resurrected by a current-state continuation',async t=>{
 const root=fresh(),paid=ok(proposeHomeDelivery(root,'legacy.plant','alex'));
 root.shop=paid.shop;root.financialHistory=paid.financialHistory;root.homeMarket=paid.homeMarket;
 const f=await fixture(t,root),source=f.storage.getItem('bound'),hid=top.mapping.householdId;
 const initial=ok(prepareCity3InitialEnvelope(source,top)),state=initial.envelope.state,old=state.households[hid].domains.homeMarket.orders[0];
 assert.equal(old.nativeTag,'legacy-intake');
 // Synthetic structural retirement control only: no claim of an actual
 // delivery settlement or authorization to mutate a user's save.
 const retired=copy(state);retired.households[hid].domains.homeMarket.orders=[];
 ok(restoreCityOwnerState(source,JSON.stringify(retired),top));
 const next=ok(prepareCity3CurrentEnvelope(initial.bytes,JSON.stringify(retired),top));
 assert.equal(next.changed,true);
 refused(prepareCity3CurrentEnvelope(next.bytes,JSON.stringify(state),top),'city3-legacy-effect-resurrected');
 assert.equal(ok(parseCity3Envelope(next.bytes,top)).envelope.state.households[hid].domains.homeMarket.orders.length,0);
 assert.equal(f.storage.getItem('bound'),source);
});


// B2b.3: actual same-key storage/session tests with the existing fault/lock
// adapter. The already-admitted two-owner setup remains a synthetic fixture.
async function city3SessionFixture(t,{multi=true,compact=false}={}){
 let source,bytes,catalog,fixtureRecord;
 if(multi){
  const x=compact?await compactTwo(t):await two(t),f=currentFixture(x);
  source=x.f.original;bytes=f.bytes;catalog=x.catalog;fixtureRecord=x;
 }else{
  const f=await fixture(t,fresh());
  source=f.original;bytes=ok(prepareCity3InitialEnvelope(f.storage.getItem('bound'),top)).bytes;catalog=top.catalog;
 }
 const storage=memory({source,bound:bytes}),locks=lockProvider();
 const grant=await acquireSaveLease(locks,BOUND_KEY);assert.equal(grant.status,'held');
 const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
 const options={...top,currentCatalog:catalog,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease};
 const open=()=>openCity3StorageSession(storage,options),session=open();
 assert.equal(session.status,'ready',session.reason);
 const before=ok(parseCity3Envelope(bytes,top,catalog)),generation=saveLeaseGeneration(lease);
 storage.arm();
 return {storage,locks,lease,options,open,session,before,bytes,source,catalog,generation,fixtureRecord};
}
const purchase=(session,type='home',itemId='legacy.plant',actorId='alex')=>
 ok(session.prepareEconomy(session.state,actorId,{type,itemId})).preview;
test('WORLD-04 B2b.3 real City3 session commits native controlled-family purchase and preserves every other owner',async t=>{
 const x=await city3SessionFixture(t),s=x.session,hid=top.mapping.householdId,old=s.state;
 assert.ok(Object.isFrozen(old)&&Object.isFrozen(old.households[hid].domains));
 assert.equal(s.root,undefined);assert.equal(s.write,undefined);
 assert.equal(x.open().reason,'city3-session-already-open');
 const oracle=nativeFromLayout(x.before.layouts[hid],top.spatial);
 buyNative(oracle,top,'alex','home','legacy.plant');
 const preview=ok(s.prepareEconomy(old,'alex',{type:'home',itemId:'legacy.plant'}));
 assert.equal(preview.summary.householdId,hid);
 assert.equal(s.state,old);assert.equal(x.storage.boundWrites(),0);
 assert.equal(ok(s.exportBound()).text,x.bytes);
 refused(s.commitEconomy({...preview.preview}),'invalid-city3-command-preview');
 const saved=ok(s.commitEconomy(preview.preview));assert.equal(saved.writeState,'confirmed');
 assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);
 assert.notEqual(s.state,old);assert.equal(s.meta.generation,x.before.envelope.meta.generation+1);
 const cold=ok(parseCity3Envelope(x.storage.pair().bound,top,x.catalog));
 assert.deepEqual(cold.layouts[hid],snapshotIndependentHousehold(oracle));
 assert.deepEqual(cold.layouts[B.householdId],x.before.layouts[B.householdId]);
 assert.deepEqual(cold.envelope.state.households[B.householdId],old.households[B.householdId]);
 assert.deepEqual(cold.envelope.state.clock,old.clock);
 assert.equal(cold.envelope.recovery.bytes,x.before.envelope.recovery.bytes);
 assert.equal(x.storage.pair().source,x.source);
 assert.equal(ok(s.exportBound()).text,x.storage.pair().bound);
 refused(s.commitEconomy(preview.preview),'invalid-city3-command-preview');
 assert.equal(s.retire(),true);
 const reloaded=x.open();assert.equal(reloaded.status,'ready',reloaded.reason);
 assert.deepEqual(reloaded.state,cold.envelope.state);assert.equal(reloaded.meta.generation,cold.envelope.meta.generation);
 assert.equal(openIndependentStorageSession(x.storage,SOURCE_KEY,BOUND_KEY,{...top,lease:x.lease}).status,'locked');
 assert.equal(x.storage.boundWrites(),1);
});
test('WORLD-04 B2b.3 initial session first command advances only once, stale previews and foreign residents refuse',async t=>{
 const x=await city3SessionFixture(t,{multi:false}),s=x.session,old=s.state;
 const oracle=nativeFromLayout(x.before.layout,top.spatial);buyNative(oracle,top,'alex','pantry','grains');
 const p1=purchase(s,'pantry','grains'),p2=purchase(s,'pantry','grains');
 const cancelled=purchase(s);assert.equal(s.cancelEconomy(cancelled),true);
 refused(s.commitEconomy(cancelled),'invalid-city3-command-preview');
 refused(s.prepareEconomy(copy(old),'alex',{type:'home',itemId:'legacy.plant'}),'stale-city3-state');
 refused(s.prepareEconomy(old,'resident_3',{type:'home',itemId:'legacy.plant'}),'city3-foreign-or-inactive-actor');
 refused(s.prepareEconomy(old,'alex',{type:'home',itemId:'legacy.plant',credits:0}),'city3-command-unqualified');
 refused(s.prepareEconomy(old,'alex',{type:'restock',itemId:'grains'}),'city3-command-unqualified');
 let nested=null,nestedOpen=null,nestedPrepare=null;
 x.storage.onWrite(()=>{nested=s.commitEconomy(p2);nestedOpen=x.open();nestedPrepare=s.prepareEconomy(old,'alex',{type:'home',itemId:'legacy.plant'});});
 ok(s.commitEconomy(p1));
 refused(nested,'city3-session-busy');assert.equal(nestedOpen.status,'locked');refused(nestedPrepare,'city3-session-busy');
 refused(s.commitEconomy(p2),'stale-city3-command-preview');
 refused(s.prepareEconomy(old,'alex',{type:'home',itemId:'legacy.plant'}),'stale-city3-state');
 assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);
 const cold=ok(parseCity3Envelope(x.storage.pair().bound,top));assert.equal(cold.phase,'current');
 assert.deepEqual(cold.layouts[top.mapping.householdId],snapshotIndependentHousehold(oracle));
 assert.equal(cold.envelope.meta.generation,x.before.envelope.meta.generation+1);
});
test('WORLD-04 B2b.3 quota refusal retains exact city and permits fresh single commit',async t=>{
 const x=await city3SessionFixture(t),s=x.session,old=s.state,p=purchase(s);
 for(const id of ['resident_3','resident_4','resident_5'])
  refused(s.prepareEconomy(old,id,{type:'home',itemId:'legacy.plant'}),'city3-foreign-or-inactive-actor');
 x.storage.arm('quota');const refusedWrite=s.commitEconomy(p);
 refused(refusedWrite,'quota');assert.equal(refusedWrite.writeState,'unchanged');
 assert.equal(x.storage.pair().bound,x.bytes);assert.equal(s.state,old);assert.equal(s.verify(),true);
 assert.equal(saveLeaseGeneration(x.lease),x.generation);assert.equal(x.storage.boundWrites(),1);
 refused(s.commitEconomy(p),'invalid-city3-command-preview');
 x.storage.arm();ok(s.commitEconomy(purchase(s)));
 assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);
 assert.equal(s.meta.generation,x.before.envelope.meta.generation+1);
});
test('WORLD-04 B2b.3 stale predecessor, stale lease and source fork fail closed',async t=>{
 const x=await city3SessionFixture(t),s=x.session,old=s.state,p=purchase(s);
 x.storage.values.set(SOURCE_KEY,x.source+' ');
 const current=x.storage.pair();refused(s.commitEconomy(p),'stale-predecessor');
 assert.deepEqual(x.storage.pair(),current);assert.equal(x.storage.boundWrites(),0);assert.equal(s.state,old);assert.equal(s.locked,true);
 assert.equal(x.open().reason,'city3-recovery-required');
 const fork=ok(captureCity3Recovery(x.storage,x.options));assert.equal(fork.summary.reason,'source-fork');
 const branch=fork.summary.branches.find(b=>b.format==='city3-current');assert.ok(branch);
 const receipt=ok(recordRecoveryExport(fork.capture)).receipt;
 refused(previewCity3RecoveryRestore(x.storage,{...x.options,exportReceipt:receipt,branchId:branch.id}),'city3-source-fork');
 const y=await city3SessionFixture(t,{multi:false}),pending=purchase(y.session);
 releaseSaveLease(y.lease);refused(y.session.commitEconomy(pending),'stale-city3-session');
 assert.equal(y.storage.boundWrites(),0);assert.equal(y.storage.pair().bound,y.bytes);
});
test('WORLD-04 B2b.3 uncertain actual current write preserves both branches and explicit recovery restores exact selected image',async t=>{
 const x=await city3SessionFixture(t),s=x.session,old=s.state,p=purchase(s);
 x.storage.arm('after-throw');const failure=s.commitEconomy(p);
 refused(failure,'uncertain-write');assert.equal(failure.writeState,'uncertain');
 assert.equal(s.state,old);assert.equal(s.locked,true);assert.equal(s.uncertain,true);assert.equal(s.recoveryWitness,failure.witness);
 assert.equal(x.open().reason,'city3-recovery-required');assert.equal(x.storage.boundWrites(),1);
 const attempted=x.storage.pair().bound;
 assert.notEqual(attempted,x.bytes);const actual=ok(parseCity3Envelope(attempted,top,x.catalog));
 x.storage.values.set(BOUND_KEY,'{damaged');x.storage.arm();
 const inspected=ok(captureCity3Recovery(x.storage,{...x.options,witness:failure.witness}));
 assert.equal(inspected.summary.reason,'unsupported-or-damaged-bound');
 const raw=JSON.parse(inspected.text);
 assert.equal(raw.witness.before.bound.bytes,x.bytes);assert.equal(raw.witness.attemptedBoundBytes,attempted);
 const branches=inspected.summary.branches;
 assert.equal(ok(exportRecoveryBranch(inspected.capture,'attempt')).text,attempted);
 assert.equal(ok(exportRecoveryBranch(inspected.capture,'before-bound')).text,x.bytes);
 assert.equal(ok(exportRecoveryBranch(inspected.capture,'attempt-city2')).text,x.before.envelope.recovery.bytes);
 assert.equal(branches.find(b=>b.id==='attempt').format,'city3-current');
 const receipt=ok(recordRecoveryExport(inspected.capture)).receipt;
 const options={...x.options,exportReceipt:receipt,branchId:'attempt'};
 refused(previewRecoveryRestore(x.storage,{...options,text:x.before.envelope.recovery.bytes}),'recovery-export-required');
 refused(previewCity3InitialRecoveryRestore(x.storage,options),'city3-recovery-branch-required');
 const cancelled=ok(previewCity3RecoveryRestore(x.storage,options)).preview;
 assert.equal(cancelCity3RecoveryRestore(cancelled),true);
 refused(commitCity3RecoveryRestore(cancelled,{savedExportConfirmed:true}),'invalid-city3-recovery-preview');
 const preview=ok(previewCity3RecoveryRestore(x.storage,options)).preview;
 refused(commitCity3InitialRecoveryRestore(preview,{savedExportConfirmed:true}),'invalid-city3-recovery-preview');
 refused(commitCity3RecoveryRestore(preview),'export-confirmation-required');
 assert.equal(x.storage.boundWrites(),0);ok(commitCity3RecoveryRestore(preview,{savedExportConfirmed:true}));
 assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);assert.equal(x.storage.pair().bound,attempted);
 const next=x.open();assert.equal(next.status,'ready',next.reason);assert.deepEqual(next.state,actual.envelope.state);
 assert.equal(s.verify(),false);
});
test('WORLD-04 B2b.3 uncertain no-op write and stale recovery selection never adopt or overwrite',async t=>{
 const x=await city3SessionFixture(t),s=x.session,old=s.state,p=purchase(s);
 x.storage.arm('noop');const failure=s.commitEconomy(p);refused(failure,'uncertain-write');
 assert.equal(s.state,old);assert.equal(s.locked,true);assert.equal(x.storage.pair().bound,x.bytes);
 x.storage.arm();const inspected=ok(captureCity3Recovery(x.storage,{...x.options,witness:failure.witness}));
 assert.equal(inspected.summary.reason,'current-city3-current');assert.equal(inspected.summary.currentSummary.households,2);
 const receipt=ok(recordRecoveryExport(inspected.capture)).receipt;
 const preview=ok(previewCity3RecoveryRestore(x.storage,{...x.options,exportReceipt:receipt,branchId:'attempt'})).preview;
 x.storage.values.set(BOUND_KEY,'{external-drift');const current=x.storage.pair();
 refused(commitCity3RecoveryRestore(preview,{savedExportConfirmed:true}),'stale-predecessor');
 assert.deepEqual(x.storage.pair(),current);assert.equal(x.storage.boundWrites(),0);
 assert.equal(s.state,old);assert.equal(x.open().reason,'city3-recovery-required');
});

test('WORLD-04 B2b.3 lease lost during final predecessor read refuses physical write',async t=>{
 const x=await city3SessionFixture(t),s=x.session,old=s.state,p=purchase(s);
 let boundReads=0;
 x.storage.onRead(key=>{
  if(key===BOUND_KEY&&++boundReads===2)releaseSaveLease(x.lease);
 });
 const failure=s.commitEconomy(p);
 refused(failure,'lease-retired');assert.equal(failure.writeState,'not-attempted');
 assert.equal(boundReads,2);assert.equal(x.storage.boundWrites(),0);assert.equal(x.storage.sourceWrites(),0);
 assert.equal(s.state,old);assert.equal(s.locked,true);assert.equal(x.storage.pair().bound,x.bytes);
});


// B2c.3: synthetic already-admitted CAS owner at a real compact lot.
// All identities come from the actual CAS/lifecycle fixture. This is NOT a
// new family admission operation, and no existing user's identity is moved.
const compactAddress=lotId=>({...B,lotId});
function compactNeighbor(lotId,{legacyPaid=false}={}){
 const address=compactAddress(lotId),root=syntheticNeighborRoot(address);
 hire(root,'resident_3',2);
 if(legacyPaid){
  const paid=ok(proposeHomeDelivery(root,'legacy.plant','resident_3'));
  root.shop=paid.shop;root.financialHistory=paid.financialHistory;root.homeMarket=paid.homeMarket;
 }
 const source=snapshotIndependentHousehold(root),layout=copy(source);
 const geometry=ok(createProspectiveResidentialGeometry(top,lotId)).geometry;
 const world=ok(createCompactResidentialWorld(geometry)).world,view=compactNativeLotView(geometry,world);
 layout.shared.world=copy(world);
 layout.people.resident_3.actor.position=copy(view.sites.find(s=>s.id==='interior').point);
 const bytes=JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout});
 return {address,bytes,layout,source};
}
async function compactTwo(t){
 const root=fresh();root.careerSystem=ok(acceptCareerOffer(root,'alex','editorial')).careerSystem;
 const f=await fixture(t,root),s=f.session,r=s.root;
 const owner=captureNativeEffectOwner(r,top);
 ok(s.checkoutEconomy(r,captureEconomyIntent(r,'alex',top.mapping,{type:'home',itemId:'legacy.plant'},owner),top.mapping));
 const source=f.storage.getItem('bound'),a=ok(parseCityEnvelope(source,top.catalog,top.mapping,undefined,top.spatial));
 const b=compactNeighbor('sage-cottage');
 assert.deepEqual(a.layout.clock,b.layout.clock);
 return {f,source,a,b,catalog:top.catalog};
}
test('WORLD-04 B2c.3 real compact parcels restore exact native CAS identities, clocks, history and waiting profile without exposing roots',()=>{
 for(const lotId of ['birch-court','sage-cottage','sun-court']){
  const b=compactNeighbor(lotId),options={topology:top,address:b.address};
  const native=ok(validateCompactOwnerCheckpointBytes(b.bytes,options));
  assert.equal(native.root,undefined);
  assert.deepEqual(native.layout,b.layout);assert.deepEqual(native.layout.people.resident_4,b.source.people.resident_4);
  assert.deepEqual(native.layout.runtimeClockByResident,b.source.runtimeClockByResident);
  assert.deepEqual(native.layout.shared.characterLibrary,b.source.shared.characterLibrary);
  assert.deepEqual(native.layout.people.resident_3.identity,b.source.people.resident_3.identity);
  assert.deepEqual(native.layout.people.resident_3.visual,b.source.people.resident_3.visual);
  assert.ok(Object.isFrozen(native.layout)&&Object.isFrozen(native.identities));
  assert.ok(native.identities.some(row=>row.id==='resident_5'));
  refused(restoreIndependentCheckpointBytes(b.bytes));
  refused(partitionDetachedOwnerSlice(b.bytes,top.catalog,b.address),'city-owner-slice-native-lot');
  const partition=ok(partitionDetachedOwnerSlice(b.bytes,top.catalog,b.address,top));
  assert.equal(partition.root,undefined);assert.deepEqual(partition.layout,b.layout);
  assert.equal(partition.state.lots[lotId].construction.schema,2);
  assert.deepEqual(partition.state.people.resident_4.clock,{kind:'frozen',value:b.layout.runtimeClockByResident.resident_4});
  const restored=ok(restoreDetachedOwnerSlice(copy(partition.state),top.catalog,b.address,top));
  assert.deepEqual(restored.layout,b.layout);assert.deepEqual(restored.identities,native.identities);
 }
});
test('WORLD-04 B2c.3 compact owner inverse rejects foreign context, invalid physical actor and unsupported active intent',()=>{
 const b=compactNeighbor('sage-cottage'),options={topology:top,address:b.address};
 refused(validateCompactOwnerCheckpointBytes(b.bytes,{...options,topology:{...top,spatial:copy(top.spatial)}}),'checkpoint-compact-context');
 refused(validateCompactOwnerCheckpointBytes(b.bytes,{...options,topology:{...top,mapping:{...top.mapping,householdId:'foreign-house'}}}),'checkpoint-compact-context');
 refused(validateCompactOwnerCheckpointBytes(b.bytes,{...options,address:{...b.address,dwellingId:'wrong-dwelling'}}),'checkpoint-compact-residence');
 refused(validateCompactOwnerCheckpointBytes(b.bytes,{...options,address:{...b.address,lotId:'sun-court'}}));
 refused(validateCompactOwnerCheckpointBytes(b.bytes,{...options,address:{...b.address,lotId:top.mapping.lotId}}),'checkpoint-compact-address');
 for(const edit of [
  l=>{l.people.resident_3.actor.position={x:12,z:0};},
  l=>{l.people.resident_3.actor.position={x:-3.8,z:-2.1};},
  l=>{l.people.resident_3.actor.action={id:'move',phase:'walking',elapsed:0,automatic:false,goal:{x:0,z:0}};},
  l=>{assert.ok(enqueueAction(l.shared.actionQueues,'resident_3',{type:'object',actionId:'sofa'}));},
  l=>{l.shared.world.construction.lot.maxX=23;},
  l=>{l.shared.world.furniture.instances=l.shared.world.furniture.instances.filter(i=>i.prefabId!=='toilet');}
 ]){
  const bad=JSON.parse(b.bytes);edit(bad.layout);
  refused(validateCompactOwnerCheckpointBytes(JSON.stringify(bad),options));
  refused(partitionDetachedOwnerSlice(JSON.stringify(bad),top.catalog,b.address,top));
 }
 const legacy=compactNeighbor('sage-cottage',{legacyPaid:true});
 // Native structural validity alone cannot admit new untagged legacy
 // receipt rows into a non-origin compact household.
 ok(validateCompactOwnerCheckpointBytes(legacy.bytes,{topology:top,address:legacy.address}));
 refused(partitionDetachedOwnerSlice(legacy.bytes,top.catalog,legacy.address,top));
});
test('WORLD-04 B2c.3 actual compact owner and original City2 owner invert together and survive real City3 purchase/reopen',async t=>{
 const x=await city3SessionFixture(t,{compact:true}),s=x.session,old=s.state,hid=top.mapping.householdId;
 const b=x.fixtureRecord.b,address=b.address;
 assert.equal(old.dwellings[address.dwellingId].lotId,address.lotId);
 assert.equal(old.households[address.householdId].nativeSchema,1);
 assert.equal(old.lots[address.lotId].construction.schema,2);
 assert.deepEqual(x.before.layouts[address.householdId],b.layout);
 assert.equal(old.registry.identityHistoryOwner.resident_5,address.householdId);
 assert.equal(old.registry.linksByResident.resident_4.dwellingId,null);
 assert.equal(old.registry.allocators.nextEmploymentId,3);
 const oracle=nativeFromLayout(x.before.layouts[hid],top.spatial);
 buyNative(oracle,top,'alex','pantry','grains');
 refused(s.prepareEconomy(old,'resident_3',{type:'home',itemId:'legacy.plant'}),'city3-foreign-or-inactive-actor');
 ok(s.commitEconomy(purchase(s,'pantry','grains')));
 const saved=x.storage.pair().bound,read=ok(parseCity3Envelope(saved,top));
 assert.deepEqual(read.layouts[address.householdId],b.layout);
 assert.deepEqual(read.layouts[hid],snapshotIndependentHousehold(oracle));
 assert.deepEqual(read.envelope.state.lots[address.lotId],old.lots[address.lotId]);
 assert.deepEqual(read.envelope.state.households[address.householdId],old.households[address.householdId]);
 assert.deepEqual(read.envelope.state.people.resident_4,old.people.resident_4);
 assert.equal(read.envelope.recovery.bytes,x.before.envelope.recovery.bytes);
 assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);assert.equal(x.storage.pair().source,x.source);
 assert.equal(s.retire(),true);
 const again=x.open();assert.equal(again.status,'ready',again.reason);assert.deepEqual(again.state,read.envelope.state);
 assert.equal(openIndependentStorageSession(x.storage,SOURCE_KEY,BOUND_KEY,{...top,lease:x.lease}).status,'locked');
 assert.equal(x.storage.boundWrites(),1);
});


// B2c.4: real existing CAS drafts in the selected original household. No
// synthetic pre-admitted neighbor, duplicated profile, or new person ID.
function waitingDraft(root,name){
 return ok(proposeCharacterCreation(root,{
  identity:{firstName:name,lastName:'Fixture',lifeStage:'adult'},
  personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
  appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
}
async function draftResidenceFixture(t,root=fresh()){
 const first=waitingDraft(root,'Existing'),second=waitingDraft(first.root,'Waiting'),third=waitingDraft(second.root,'StillWaiting');
 const f=await fixture(t,third.root),r=f.session.root;
 const owner=captureNativeEffectOwner(r,top);
 ok(f.session.checkoutEconomy(r,captureEconomyIntent(r,'alex',top.mapping,{type:'home',itemId:'legacy.plant'},owner),top.mapping));
 assert.ok(enqueueAction(f.session.root.actionQueues,'mira',{type:'object',actionId:'sofa'}));ok(f.session.write());
 const source=f.storage.getItem('bound');
 const capture=ok(f.session.captureCity3InitialMigration()).capture;
 const proposed=ok(prepareCity3InitialMigration(capture)).proposal;
 ok(commitCity3InitialMigration(proposed,{expectedRuntimeRoot:f.session.root}));
 const initial=f.storage.getItem('bound'),prior=ok(parseCity3Envelope(initial,top));
 const options={...top,sourceKey:'source',key:'bound',lease:f.lease};
 const open=()=>openCity3StorageSession(f.storage,options);
 const session=open();assert.equal(session.status,'ready',session.reason);
 return {f,source,initial,prior,session,open,ids:[first.id,second.id,third.id],options};
}
test('WORLD-04 B2c.4 actual selected waiting CAS draft admits to empty compact house with exact same-key readback and ID conservation',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,old=s.state,id=x.ids[0],hid=top.mapping.householdId,profile=old.registry.characterLibrary.profilesById[id];
 const before=x.f.writes(),cmd={id,lotId:'sage-cottage'},p=ok(s.prepareResidence(old,cmd));
 assert.equal(p.summary.qualificationOnly,true);assert.equal(p.summary.credits,0);
 assert.equal(p.summary.id,id);assert.equal(s.state,old);assert.equal(x.f.writes(),before);
 refused(s.commitResidence(p.preview),'confirmation-required');
 refused(s.commitEconomy(p.preview),'invalid-city3-command-preview');
 assert.equal(s.cancelEconomy(p.preview),false);
 ok(s.commitResidence(p.preview,{confirmed:true}));
 assert.equal(x.f.writes(),before+1);
 const bytes=x.f.storage.getItem('bound'),read=ok(parseCity3Envelope(bytes,top));
 const a=read.layouts[hid],b=read.layouts[p.summary.householdId],expected=copy(x.prior.layouts[hid]);
 delete expected.shared.characterLibrary.profilesById[id];
 assert.deepEqual(a,expected);
 assert.deepEqual(Object.keys(b.people),[id]);
 assert.deepEqual(b.people[id].identity,profile.identity);assert.deepEqual(b.people[id].actor.personality,profile.personality);
 assert.deepEqual(b.people[id].visual.appearance,profile.appearance);
 assert.equal(b.linksByResident[id].dwellingId,p.summary.dwellingId);
 assert.equal(b.shared.lifeAspirations.byResident[id].definitionId,profile.aspirationId);
 assert.equal(b.shared.shop.credits,0);assert.equal(b.shared.financialHistory.entries.length,0);
 assert.equal(b.shared.world.construction.schema,2);assert.equal(b.shared.world.furniture.instances.length,5);
 assert.deepEqual(b.clock,a.clock);assert.equal(b.autonomyEnabled,false);
 assert.equal(read.envelope.state.registry.identityHistoryOwner[id],p.summary.householdId);
 assert.equal(read.envelope.state.registry.nextResidentSerial,old.registry.nextResidentSerial);
 assert.deepEqual(read.envelope.state.registry.allocators,old.registry.allocators);
 assert.deepEqual(read.envelope.state.registry.characterLibrary.profilesById[x.ids[1]],old.registry.characterLibrary.profilesById[x.ids[1]]);
 assert.equal(read.envelope.recovery.bytes,x.source);assert.equal(x.f.storage.getItem('source'),x.f.original);
 refused(prepareCity3CurrentEnvelope(x.initial,JSON.stringify(read.envelope.state),top),'city3-owner-set-changed');
 refused(s.commitResidence(p.preview,{confirmed:true}),'invalid-city3-command-preview');
 assert.equal(s.retire(),true);
 const next=x.open();assert.equal(next.status,'ready',next.reason);assert.deepEqual(next.state,read.envelope.state);
 assert.equal(x.f.writes(),before+1);
});
test('WORLD-04 B2c.4 second explicit admission preserves first owner and rejects occupied, foreign and stale assignment',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,old=s.state,[id,second,third]=x.ids;
 const invalid=cmd=>s.prepareResidence(s.state,cmd);
 refused(invalid({id:'alex',lotId:'sage-cottage'}),'city3-residence-unassigned-required');
 refused(invalid({id:'resident_999',lotId:'sage-cottage'}),'city3-residence-unassigned-required');
 refused(invalid({id,lotId:top.mapping.lotId}),'city3-residence-lot-occupied');
 refused(invalid({id,lotId:'not-a-lot'}));
 refused(invalid({id,lotId:'sage-cottage',credits:9999}),'city3-residence-command');
 refused(s.prepareResidence(copy(old),{id,lotId:'sage-cottage'}),'stale-city3-state');
 const first=ok(s.prepareResidence(old,{id,lotId:'sage-cottage'}));
 const stale=ok(s.prepareResidence(old,{id:second,lotId:'birch-court'}));
 const cancelled=ok(s.prepareResidence(old,{id,lotId:'sun-court'}));
 assert.equal(s.cancelResidence(cancelled.preview),true);
 refused(s.commitResidence(cancelled.preview,{confirmed:true}),'invalid-city3-command-preview');
 refused(s.commitResidence({...first.preview},{confirmed:true}),'invalid-city3-command-preview');
 ok(s.commitResidence(first.preview,{confirmed:true}));
 const firstState=s.state,firstBytes=ok(s.exportBound()).text;
 refused(s.commitResidence(stale.preview,{confirmed:true}),'stale-city3-command-preview');
 refused(invalid({id:second,lotId:'sage-cottage'}),'city3-residence-lot-occupied');
 refused(invalid({id,lotId:'sun-court'}),'city3-residence-unassigned-required');
 const next=ok(s.prepareResidence(s.state,{id:second,lotId:'birch-court'}));
 ok(s.commitResidence(next.preview,{confirmed:true}));
 const read=ok(parseCity3Envelope(ok(s.exportBound()).text,top)),prior=ok(parseCity3Envelope(firstBytes,top));
 assert.deepEqual(read.layouts[first.summary.householdId],prior.layouts[first.summary.householdId]);
 assert.deepEqual(read.envelope.state.people[id],firstState.people[id]);
 assert.equal(Object.keys(read.envelope.state.households).length,3);
 assert.deepEqual(Object.keys(read.envelope.state.registry.characterLibrary.profilesById),[third]);
 assert.equal(read.envelope.state.registry.nextResidentSerial,old.registry.nextResidentSerial);
 assert.equal(read.envelope.recovery.bytes,x.source);
 assert.equal(x.f.storage.getItem('source'),x.f.original);
});
test('WORLD-04 B2c.4 explicit first residence refuses already-lived identities without discarding history',async t=>{
 const four=fourResidentFixture(),created=waitingDraft(four.root,'Waiting'),f=await fixture(t,created.root),s=f.session;
 ok(s.residence({type:'move-out',id:four.extras[0],confirmed:true}));
 const prior=f.storage.getItem('bound'),initial=ok(prepareCity3InitialEnvelope(prior,top));
 refused(prepareCity3DraftResidenceEnvelope(initial.bytes,{id:four.extras[0],lotId:'sage-cottage'},top),'city3-residence-unassigned-required');
 refused(prepareCity3DraftResidenceEnvelope(initial.bytes,{id:four.extras[1],lotId:'sage-cottage'},top),'city3-residence-unassigned-required');
 const result=ok(prepareCity3DraftResidenceEnvelope(initial.bytes,{id:created.id,lotId:'sage-cottage'},top));
 assert.deepEqual(result.parsed.envelope.state.people[four.extras[0]],initial.envelope.state.people[four.extras[0]]);
 assert.equal(f.storage.getItem('bound'),prior);assert.equal(f.storage.getItem('source'),f.original);
});
async function faultResidenceFixture(t){
 const first=waitingDraft(fresh(),'Existing'),second=waitingDraft(first.root,'Waiting'),f=await fixture(t,second.root);
 const selected=f.storage.getItem('bound'),initial=ok(prepareCity3InitialEnvelope(selected,top));
 const storage=memory({source:f.original,bound:initial.bytes}),grant=await acquireSaveLease(lockProvider(),BOUND_KEY);
 assert.equal(grant.status,'held');const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
 const options={...top,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease};
 const open=()=>openCity3StorageSession(storage,options),session=open();
 assert.equal(session.status,'ready',session.reason);storage.arm();
 return {storage,options,open,session,initial,selected,original:f.original,id:first.id};
}
test('WORLD-04 B2c.4 quota, reentry and ambiguous assignment preserve both exact timelines and explicit recovery',async t=>{
 const x=await faultResidenceFixture(t),s=x.session,old=s.state,cmd={id:x.id,lotId:'sage-cottage'};
 const p=ok(s.prepareResidence(old,cmd));
 x.storage.arm('quota');refused(s.commitResidence(p.preview,{confirmed:true}),'quota');
 assert.equal(s.state,old);assert.equal(x.storage.pair().bound,x.initial.bytes);assert.equal(s.verify(),true);
 refused(s.commitResidence(p.preview,{confirmed:true}),'invalid-city3-command-preview');
 x.storage.arm('after-throw');const again=ok(s.prepareResidence(old,cmd));let nested=null;
 x.storage.onWrite(()=>{nested=s.prepareResidence(old,cmd);});
 const failure=s.commitResidence(again.preview,{confirmed:true});refused(failure,'uncertain-write');
 refused(nested,'city3-session-busy');assert.equal(s.state,old);assert.equal(s.locked,true);
 assert.equal(x.open().reason,'city3-recovery-required');
 const attempted=x.storage.pair().bound,parsed=ok(parseCity3Envelope(attempted,top));
 assert.ok(parsed.envelope.state.people[x.id]);
 const inspected=ok(captureCity3Recovery(x.storage,{...x.options,witness:failure.witness}));
 assert.equal(ok(exportRecoveryBranch(inspected.capture,'bound-0')).text,attempted);
 assert.ok(inspected.summary.branches.some(b=>b.format==='city3-initial'));
 const receipt=ok(recordRecoveryExport(inspected.capture)).receipt;
 const preview=ok(previewCity3RecoveryRestore(x.storage,{...x.options,exportReceipt:receipt,branchId:'bound-0'})).preview;
 refused(commitCity3RecoveryRestore(preview),'export-confirmation-required');
 ok(commitCity3RecoveryRestore(preview,{savedExportConfirmed:true}));
 assert.equal(x.storage.pair().source,x.original);assert.equal(x.storage.sourceWrites(),0);
 const next=x.open();assert.equal(next.status,'ready',next.reason);assert.deepEqual(next.state,parsed.envelope.state);
});


// B2c.5: a public WORLD03 preview ceases to authorize entry when its actual
// parcel is occupied. These are native route previews, not live travel/UI.
test('WORLD-04 B2c.5 actual occupancy closes only foreign homes and read-only route previews use current controlled actors',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,old=s.state,id=x.ids[0],before=x.f.writes();
 const empty=ok(s.readLotAccess(old));
 assert.deepEqual(empty.lots.find(l=>l.lotId==='sage-cottage'),{lotId:'sage-cottage',occupancy:'vacant',access:'preview',canEnter:true});
 assert.ok(ok(s.previewDestination(old,'sage-cottage',['alex'])).routes.length===1);
 assert.equal(x.f.writes(),before);assert.equal(s.state,old);
 const proposal=ok(s.prepareResidence(old,{id,lotId:'sage-cottage'}));
 ok(s.commitResidence(proposal.preview,{confirmed:true}));
 const current=s.state,writes=x.f.writes(),bytes=ok(s.exportBound()).text;
 refused(s.readLotAccess(old),'stale-city3-state');
 refused(s.previewDestination(old,'sun-court',['alex']),'stale-city3-state');
 refused(s.readLotAccess(copy(current)),'stale-city3-state');
 const view=ok(s.readLotAccess(current));
 assert.deepEqual(view.lots.find(l=>l.lotId==='sage-cottage'),{lotId:'sage-cottage',occupancy:'occupied',access:'private',canEnter:false});
 assert.deepEqual(view.lots.find(l=>l.lotId===top.mapping.lotId),{lotId:top.mapping.lotId,occupancy:'occupied',access:'home',canEnter:true});
 assert.deepEqual(view.lots.find(l=>l.lotId==='sun-court'),{lotId:'sun-court',occupancy:'vacant',access:'preview',canEnter:true});
 assert.ok(Object.isFrozen(view.lots)&&view.lots.every(l=>Object.isFrozen(l)&&Object.keys(l).length===4));
 assert.equal(view.spatial,undefined);
 assert.ok(canEnterSpatialLot(top.spatial,'sage-cottage'),'original migration topology remains unchanged');
 refused(s.previewDestination(current,'sage-cottage',['alex']),'destination-unavailable');
 refused(s.previewDestination(current,'sun-court',[id]),'city3-foreign-participant');
 refused(s.previewDestination(current,'sun-court',[x.ids[1]]),'city3-foreign-participant');
 refused(s.previewDestination(current,'sun-court',['alex','alex']),'city3-destination-request');
 for(const lotId of ['sun-court','birch-court',top.mapping.lotId]){
  const preview=ok(s.previewDestination(current,lotId,['alex','mira']));
  assert.equal(preview.routes.length,2);
  for(const route of preview.routes)for(const edgeId of route.edgeIds){
   const edge=spatialEdge(top.spatial,edgeId).edge;
   assert.ok([edge.from,edge.to].every(portal=>spatialPortal(top.spatial,portal).lotId!=='sage-cottage'));
  }
  assert.equal(preview.preview,undefined,'route preview is not a write capability');
 }
 assert.equal(s.state,current);assert.equal(ok(s.exportBound()).text,bytes);assert.equal(x.f.writes(),writes);
 assert.equal(s.retire(),true);
 const next=x.open();assert.equal(next.status,'ready',next.reason);
 assert.deepEqual(ok(next.readLotAccess(next.state)),view);
 refused(next.previewDestination(next.state,'sage-cottage',['alex']),'destination-unavailable');
});
test('WORLD-04 B2c.5 real native queued, active and completed visit block assignment until the actual lot is vacated',async t=>{
 const draft=waitingDraft(fresh(),'Waiting'),f=await fixture(t,draft.root),s=f.session,lotId='sage-cottage';
 const cmd={id:draft.id,lotId},r=s.root,owner=captureNativeEffectOwner(r,top);
 const enqueue=destination=>{
  const preview=ok(previewNativeDestination(s.root,destination,['alex']));
  return ok(s.travelCommand(s.root,{type:'enqueue',request:preview.request}));
 };
 const deny=()=>{
  const selected=f.storage.getItem('bound'),prior=ok(prepareCity3InitialEnvelope(selected,top)),count=f.writes();
  refused(prepareCity3DraftResidenceEnvelope(prior.bytes,cmd,top),'city3-residence-lot-in-use');
  assert.equal(f.storage.getItem('bound'),selected);assert.equal(f.writes(),count);
 };
 enqueue(lotId);deny();
 assert.ok(dispatchNativeTravel(r)>0);assert.equal(savedResidentActor(r,'alex').action.id,'travel');
 ok(s.write());deny();
 function walk(destination){
  for(let i=0;i<2600;i++){
   const a=savedResidentActor(r,'alex');
   if(a.place?.lotId===destination&&!a.action&&!Object.keys(r.travelGroups.byId).length)return;
   advanceHouseholdRuntime(r,.3,null,owner);
  }
  assert.fail('native route did not finish');
 }
 walk(lotId);ok(s.write());assert.equal(savedResidentActor(r,'alex').place.lotId,lotId);deny();
 enqueue(top.mapping.lotId);deny(); // still physically on that lot
 walk(top.mapping.lotId);ok(s.write());
 const selected=f.storage.getItem('bound'),prior=ok(prepareCity3InitialEnvelope(selected,top)),count=f.writes();
 const admitted=ok(prepareCity3DraftResidenceEnvelope(prior.bytes,cmd,top));
 assert.equal(admitted.parsed.envelope.state.people[draft.id].clock.kind,'shared');
 assert.equal(f.storage.getItem('bound'),selected);assert.equal(f.writes(),count);
});
test('WORLD-04 B2c.5 cold inverse rejects an otherwise valid native preview route to a now occupied neighbor',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,id=x.ids[0],hid=top.mapping.householdId,lotId='sage-cottage';
 ok(s.commitResidence(ok(s.prepareResidence(s.state,{id,lotId})).preview,{confirmed:true}));
 const bytes=ok(s.exportBound()).text,read=ok(parseCity3Envelope(bytes,top));
 // Construct a strict old WORLD03 native route; the original topology is
 // still valid recovery data but cannot authorize a private-home visit.
 const root=nativeFromLayout(read.layouts[hid],top.spatial);
 ok(enqueueNativeTravel(root,ok(previewNativeDestination(root,lotId,['alex'])).request));
 const layout=snapshotIndependentHousehold(root);
 ok(restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout}),{spatial:top.spatial}));
 refused(projectCityOwnerLayouts(x.source,JSON.stringify(read.envelope.state),{...read.layouts,[hid]:layout},top),'city3-private-lot-conflict');
 const city2=ok(parseCityEnvelope(x.source,top.catalog,top.mapping,undefined,top.spatial));
 const partition=ok(partitionNativeCheckpoint(layout,city2.binding,city2.intake)).state;
 const altered=JSON.parse(bytes);
 altered.state.households[hid].systems.actionQueues=copy(partition.systems.actionQueues);
 altered.state.households[hid].systems.travelGroups=copy(partition.systems.travelGroups);
 for(const key of ['actionQueue','blockedQueue'])
  for(const personId of Object.keys(partition.personRows[key]))altered.state.personRows[key][personId]=copy(partition.personRows[key][personId]);
 refused(parseCity3Envelope(JSON.stringify(altered),top),'city3-private-lot-conflict');
 assert.equal(ok(s.exportBound()).text,bytes);
});
test('WORLD-04 B2c.5 access reads refuse stale storage and lease, with no route or physical write',async t=>{
 const x=await faultResidenceFixture(t),s=x.session,old=s.state;
 assert.ok(ok(s.readLotAccess(old)).lots.length);
 x.storage.values.set(SOURCE_KEY,x.original+' ');
 const drift=x.storage.pair();
 refused(s.previewDestination(old,'sage-cottage',['alex']),'stale-predecessor');
 assert.equal(s.locked,true);assert.equal(x.open().reason,'city3-recovery-required');
 assert.deepEqual(x.storage.pair(),drift);assert.equal(x.storage.boundWrites(),0);assert.equal(x.storage.sourceWrites(),0);
 const y=await faultResidenceFixture(t);releaseSaveLease(y.options.lease);
 refused(y.session.readLotAccess(y.session.state),'stale-city3-session');
 assert.equal(y.storage.boundWrites(),0);assert.equal(y.storage.sourceWrites(),0);
});


// B2c.6: read-only scheduler building block, not player/scene or storage authority.
test('WORLD-04 B2c.6 compact own-home plans resolve identical local furniture IDs only under their actual residence',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,[id,second]=x.ids;
 const a=ok(s.prepareResidence(s.state,{id,lotId:'sage-cottage'}));
 ok(s.commitResidence(a.preview,{confirmed:true}));
 const b=ok(s.prepareResidence(s.state,{id:second,lotId:'birch-court'}));
 ok(s.commitResidence(b.preview,{confirmed:true}));
 const bytes=ok(s.exportBound()).text,read=ok(parseCity3Envelope(bytes,top)),count=x.f.writes(),state=s.state;
 const proof=ok(restoreCityOwnerState(x.source,JSON.stringify(read.envelope.state),top));
 const address=(p,residentId)=>({householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId:p.summary.lotId,residentId});
 const aa=address(a,id),bb=address(b,second);
 const ca=ok(captureCity3CompactHome(proof,aa)),cb=ok(captureCity3CompactHome(proof,bb));
 assert.equal(ca.owner.lotId,'sage-cottage');assert.equal(cb.owner.lotId,'birch-court');
 assert.notEqual(ca.owner.householdId,cb.owner.householdId);
 assert.ok(Object.isFrozen(ca)&&Object.isFrozen(ca.owner));
 assert.deepEqual(Object.keys(ca).sort(),['ok','owner','planFurniture','residentId']);
 for(const actionId of ['fridge','shower','toilet','sofa']){
  const target={lotId:aa.lotId,kind:'furniture',id:'compact-'+actionId+'-1',actionId,slot:null};
  const ra=ok(ca.planFurniture(target)),rb=ok(cb.planFurniture({...target,lotId:bb.lotId}));
  assert.equal(ra.target.id,rb.target.id);assert.notDeepEqual(ra.approach,rb.approach);
  assert.deepEqual(ra.route.at(-1),ra.approach);assert.deepEqual(rb.route.at(-1),rb.approach);
  assert.ok(Object.isFrozen(ra.route)&&Object.isFrozen(ra.target));
  refused(ca.planFurniture({...target,lotId:bb.lotId}),'city3-compact-home-target');
  refused(cb.planFurniture(target),'city3-compact-home-target');
 }
 const {BED_SLOTS}=await import('../src/bed-layout.js');
 for(const slot of Object.keys(BED_SLOTS)){
  const target={lotId:aa.lotId,kind:'furniture',id:'compact-bed-1',actionId:'bed',slot};
  const plan=ok(ca.planFurniture(target));assert.deepEqual(plan.route.at(-1),plan.approach);
 }
 refused(ca.planFurniture({lotId:aa.lotId,kind:'furniture',id:'compact-bed-1',actionId:'bed',slot:null}),'city3-compact-home-slot');
 assert.equal(s.state,state);assert.equal(x.f.writes(),count);assert.equal(ok(s.exportBound()).text,bytes);
 assert.equal(x.f.storage.getItem('source'),x.f.original);
 refused(s.previewDestination(state,aa.lotId,['alex']),'destination-unavailable');
});
test('WORLD-04 B2c.6 own-home planner rejects copied proofs, mismatched household, vacant/foreign/dormant identities and invalid target namespaces',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,[id,waiting]=x.ids;
 const p=ok(s.prepareResidence(s.state,{id,lotId:'sage-cottage'}));ok(s.commitResidence(p.preview,{confirmed:true}));
 const bytes=ok(s.exportBound()).text,read=ok(parseCity3Envelope(bytes,top)),count=x.f.writes();
 const proof=ok(restoreCityOwnerState(x.source,JSON.stringify(read.envelope.state),top));
 const req={householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId:'sage-cottage',residentId:id};
 const ctx=ok(captureCity3CompactHome(proof,req));
 for(const fake of [{...proof},copy(proof),read,s.state,null])refused(captureCity3CompactHome(fake,req),'city3-compact-home-context');
 refused(captureCity3CompactHome(proof,{...req,householdId:top.mapping.householdId}),'city3-compact-home-owner');
 refused(captureCity3CompactHome(proof,{...req,lotId:'birch-court'}),'city3-compact-home-address');
 refused(captureCity3CompactHome(proof,{...req,dwellingId:top.mapping.dwellingId}),'city3-compact-home-address');
 for(const residentId of ['alex',waiting,'resident_999'])refused(captureCity3CompactHome(proof,{...req,residentId}),'city3-compact-home-resident');
 refused(captureCity3CompactHome(proof,{...req,extra:true}),'city3-compact-home-context');
 const target={lotId:req.lotId,kind:'furniture',id:'compact-fridge-1',actionId:'fridge',slot:null};
 for(const bad of [{...target,kind:'garden'},{...target,id:'home-fridge-1'},{...target,actionId:'sofa'},{...target,id:'missing'}])
  refused(ctx.planFurniture(bad),'city3-compact-home-target');
 refused(ctx.planFurniture({...target,slot:'left'}),'city3-compact-home-slot');
 assert.equal(x.f.writes(),count);assert.equal(ok(s.exportBound()).text,bytes);
 const changed=copy(read.envelope.state);changed.registry.identityHistoryOwner[id]=top.mapping.householdId;
 const badProof=restoreCityOwnerState(x.source,JSON.stringify(changed),top);assert.equal(badProof.ok,false);
 refused(captureCity3CompactHome(badProof,req),'city3-compact-home-context');
});


// B2c.7: actual native FIFO, walk, use, completion, mid-use inverse and
// resumed parity; the detached interval cannot become a city save.
test('WORLD-04 B2c.7 native compact care lifecycle and resumed parity without advancing the selected city',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,[id,second]=x.ids;
 const a=ok(s.prepareResidence(s.state,{id,lotId:'sage-cottage'}));ok(s.commitResidence(a.preview,{confirmed:true}));
 const b=ok(s.prepareResidence(s.state,{id:second,lotId:'birch-court'}));ok(s.commitResidence(b.preview,{confirmed:true}));
 const state=s.state,bytes=ok(s.exportBound()).text,count=x.f.writes(),read=ok(parseCity3Envelope(bytes,top));
 const proof=ok(restoreCityOwnerState(x.source,JSON.stringify(state),top));
 for(const [p,residentId,actionId] of [[a,id,'shower'],[a,id,'toilet'],[b,second,'sofa']]){
  const req={householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId:p.summary.lotId,residentId};
  const target={lotId:req.lotId,kind:'furniture',id:'compact-'+actionId+'-1',actionId,slot:null};
  const before=read.layouts[req.householdId];
  const result=ok(qualifyCity3CompactHomeAction(proof,req,target));
  assert.equal(result.qualificationOnly,true);assert.ok(Object.isFrozen(result.layout));
  assert.ok(result.walking>0&&result.using>0&&result.steps<400&&result.finalNeed>result.initialNeed);
  assert.notDeepEqual(result.start,result.end);
  assert.ok(result.event.endsWith(' — готово'));
  assert.equal(result.midpoint.people[residentId].actor.action.id,actionId);
  assert.equal(result.midpoint.people[residentId].actor.action.phase,'using');
  assert.equal(result.midpoint.people[residentId].actor.action.targetInstanceId,target.id);
  assert.equal(result.layout.people[residentId].actor.action,null);
  assert.equal(result.layout.shared.actionQueues.nextSeq,before.shared.actionQueues.nextSeq+1);
  assert.deepEqual(result.layout.shared.world,before.shared.world);
  assert.deepEqual(result.layout.shared.financialHistory,before.shared.financialHistory);
  assert.deepEqual(result.layout.shared.sportsWorld,before.shared.sportsWorld);
  const address={householdId:req.householdId,dwellingId:req.dwellingId,lotId:req.lotId};
  const nativeBytes=l=>JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout:l});
  ok(validateCompactOwnerCheckpointBytes(nativeBytes(result.layout),{topology:top,address}));
  // B2c.8: the narrow care transport is now admitted, but its independent
  // clock still cannot become a city save.
  assert.deepEqual(ok(validateCompactOwnerCheckpointBytes(nativeBytes(result.midpoint),{topology:top,address})).layout,result.midpoint);
  refused(projectCityOwnerLayouts(x.source,JSON.stringify(state),{...read.layouts,[req.householdId]:result.midpoint},top),'city3-common-clock');
  refused(projectCityOwnerLayouts(x.source,JSON.stringify(state),{...read.layouts,[req.householdId]:result.layout},top),'city3-common-clock');
 }
 assert.equal(s.state,state);assert.equal(x.f.writes(),count);assert.equal(ok(s.exportBound()).text,bytes);
 assert.equal(x.f.storage.getItem('source'),x.f.original);
});
test('WORLD-04 B2c.7 local action witness refuses forged and foreign contexts and unqualified action domains',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,[id,waiting]=x.ids;
 const p=ok(s.prepareResidence(s.state,{id,lotId:'sage-cottage'}));ok(s.commitResidence(p.preview,{confirmed:true}));
 const state=s.state,bytes=ok(s.exportBound()).text,count=x.f.writes();
 const proof=ok(restoreCityOwnerState(x.source,JSON.stringify(state),top));
 const req={householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId:p.summary.lotId,residentId:id};
 const target={lotId:req.lotId,kind:'furniture',id:'compact-toilet-1',actionId:'toilet',slot:null};
 refused(qualifyCity3CompactHomeAction({...proof},req,target),'city3-compact-home-context');
 refused(qualifyCity3CompactHomeAction(proof,{...req,residentId:waiting},target),'city3-compact-home-resident');
 refused(qualifyCity3CompactHomeAction(proof,req,{...target,lotId:'sun-court'}),'city3-compact-home-target');
 refused(qualifyCity3CompactHomeAction(proof,req,{...target,id:'compact-fridge-1',actionId:'fridge'}),'city3-compact-local-checkpoint-compact-local-target');
 assert.equal(s.state,state);assert.equal(x.f.writes(),count);assert.equal(ok(s.exportBound()).text,bytes);
});


// B2c.8: real care snapshots at a single common time, no new writer.
test('WORLD-04 B2c.8 common-clock City3 envelope preserves native walking, using and completed compact care',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,id=x.ids[0],hid=top.mapping.householdId;
 const p=ok(s.prepareResidence(s.state,{id,lotId:'sage-cottage'}));ok(s.commitResidence(p.preview,{confirmed:true}));
 const state=s.state,bytes=ok(s.exportBound()).text,count=x.f.writes(),read=ok(parseCity3Envelope(bytes,top));
 const proof=ok(restoreCityOwnerState(x.source,JSON.stringify(state),top));
 const req={householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId:p.summary.lotId,residentId:id};
 const target={lotId:req.lotId,kind:'furniture',id:'compact-shower-1',actionId:'shower',slot:null};
 const local=ok(qualifyCity3CompactHomeAction(proof,req,target)),address={householdId:req.householdId,dwellingId:req.dwellingId,lotId:req.lotId};
 const root=nativeFromLayout(read.layouts[hid],top.spatial),owner=captureNativeEffectOwner(root,top);
 let previous=bytes,previousState=state,at=0,generation=read.envelope.meta.generation;
 for(const [layout,steps,phase] of [[local.walkingSnapshot,0,'walking'],[local.midpoint,local.midpointSteps,'using'],[local.layout,local.steps,null]]){
  while(at<steps){advanceHouseholdRuntime(root,.3,null,owner);at++;}
  const layouts={[hid]:snapshotIndependentHousehold(root),[req.householdId]:layout};
  assert.deepEqual(layouts[hid].clock,layout.clock);
  const projected=ok(projectCityOwnerLayouts(x.source,JSON.stringify(previousState),layouts,top));
  assert.deepEqual(projected.layouts,layouts);
  const next=ok(prepareCity3CurrentEnvelope(previous,projected.bytes,top));
  assert.equal(next.changed,true);
  assert.equal(next.parsed.envelope.meta.generation,++generation);
  const cold=ok(parseCity3Envelope(next.bytes,top));
  assert.deepEqual(cold.layouts,layouts);
  assert.equal(cold.layouts[req.householdId].people[id].actor.action?.phase??null,phase);
  assert.equal(cold.envelope.recovery.bytes,x.source);
  assert.deepEqual(cold.envelope.sourceFence,read.envelope.sourceFence);
  assert.deepEqual(cold.envelope.state.registry.identityHistoryOwner,state.registry.identityHistoryOwner);
  assert.deepEqual(cold.envelope.state.registry.linksByResident,state.registry.linksByResident);
  assert.deepEqual(cold.envelope.state.people[id].identity,state.people[id].identity);
  refused(restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout})));
  assert.deepEqual(ok(validateCompactOwnerCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout}),{topology:top,address})).layout,layout);
  previous=next.bytes;previousState=cold.envelope.state;
 }
 assert.equal(s.state,state);assert.equal(x.f.writes(),count);assert.equal(ok(s.exportBound()).text,bytes);
 assert.equal(x.f.storage.getItem('source'),x.f.original);
});
test('WORLD-04 B2c.8 active compact transport refuses unsupported intents and corrupt native physical state',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,id=x.ids[0],p=ok(s.prepareResidence(s.state,{id,lotId:'sage-cottage'}));
 ok(s.commitResidence(p.preview,{confirmed:true}));
 const bytes=ok(s.exportBound()).text,count=x.f.writes(),state=s.state;
 const proof=ok(restoreCityOwnerState(x.source,JSON.stringify(state),top));
 const req={householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId:p.summary.lotId,residentId:id};
 const target={lotId:req.lotId,kind:'furniture',id:'compact-toilet-1',actionId:'toilet',slot:null};
 const witness=ok(qualifyCity3CompactHomeAction(proof,req,target));
 const address={householdId:req.householdId,dwellingId:req.dwellingId,lotId:req.lotId};
 const encode=layout=>JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout});
 const validate=layout=>validateCompactOwnerCheckpointBytes(encode(layout),{topology:top,address});
 assert.deepEqual(ok(validate(witness.midpoint)).layout,witness.midpoint);
 // Shape validity alone has no known-predecessor watermark authority.
 const minimum=copy(witness.midpoint);minimum.shared.actionQueues.nextSeq=1;
 assert.deepEqual(ok(validate(minimum)).layout,minimum);
 assert.deepEqual(ok(partitionDetachedOwnerSlice(encode(minimum),top.catalog,address,top)).layout,minimum);
 const queued=copy(witness.midpoint),counter=queued.shared.actionQueues.nextSeq;
 const sofa=queued.shared.world.furniture.instances.find(item=>item.prefabId==='sofa').instanceId;
 const task=enqueueAction(queued.shared.actionQueues,id,{type:'object',actionId:'sofa',targetInstanceId:sofa});
 assert.deepEqual(task,{seq:counter,type:'object',actionId:'sofa',targetInstanceId:sofa});
 assert.equal(queued.shared.actionQueues.nextSeq,counter+1);
 assert.deepEqual(queued.people[id].actor.action,witness.midpoint.people[id].actor.action);
 assert.deepEqual(ok(validate(queued)).layout,queued);
 assert.deepEqual(ok(partitionDetachedOwnerSlice(encode(queued),top.catalog,address,top)).layout,queued);
 console.log('WORLD_B2C8_LEGAL_TRANSPORT '+JSON.stringify({minimumBytes:encode(minimum),queuedBytes:encode(queued)}));
 for(const [name,edit] of [
  ['wrong-action-target',l=>{l.people[id].actor.action.id='fridge';}],
  ['automatic-action',l=>{l.people[id].actor.action.automatic=true;}],
  ['foreign-target',l=>{l.people[id].actor.action.targetInstanceId='home-toilet-1';}],
  ['elapsed',l=>{l.people[id].actor.action.elapsed=999;}],
  ['unknown-action-field',l=>{l.people[id].actor.action.foreign=true;}],
  ['outside-lot',l=>{l.people[id].actor.position={x:12,z:0};}],
  ['away-from-using-contact',l=>{l.people[id].actor.position=copy(witness.start);}],
  ['walking-with-using-elapsed',l=>{l.people[id].actor.action.phase='walking';}],
  ['invalid-counter-zero',l=>{l.shared.actionQueues.nextSeq=0;}],
  ['unsupported-tv-domain',l=>{assert.ok(enqueueAction(l.shared.actionQueues,id,{type:'object',actionId:'tv'}));}]
 ]){
  const corrupt=copy(witness.midpoint);edit(corrupt);
  const validation=validate(corrupt),partition=partitionDetachedOwnerSlice(encode(corrupt),top.catalog,address,top);
  console.log('WORLD_B2C8_REFUSAL '+JSON.stringify({name,validation,partition}));
  assert.equal(validation.ok,false,name);assert.equal(partition.ok,false,name);
  if(name==='unsupported-tv-domain'){
   assert.equal(validation.reason,'checkpoint-compact-manual-scope');
   assert.equal(partition.reason,'checkpoint-compact-manual-scope');
  }
 }
 // A structurally valid local queue watermark may rise in this pure codec;
 // the known predecessor then refuses a lower watermark without any write.
 const raised=copy(state);raised.households[address.householdId].systems.actionQueues.nextSeq++;
 const advanced=ok(prepareCity3CurrentEnvelope(bytes,JSON.stringify(raised),top));
 refused(prepareCity3CurrentEnvelope(advanced.bytes,JSON.stringify(state),top),'city3-watermark-regressed');
 const paused=copy(witness.midpoint);paused.clock.paused=true;paused.runtimeClockByResident[id].paused=true;
 assert.deepEqual(ok(validate(paused)).layout,paused);
 assert.equal(s.state,state);assert.equal(x.f.writes(),count);assert.equal(ok(s.exportBound()).text,bytes);
});


// B2c.9: one common city step from an actual predecessor, including the
// native controlled FIFO and two real admitted compact household actions.
test('WORLD-04 B2c.9 common care step advances all three owners once and matches independent native references',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,[id,second]=x.ids,hid=top.mapping.householdId;
 const a=ok(s.prepareResidence(s.state,{id,lotId:'sage-cottage'}));ok(s.commitResidence(a.preview,{confirmed:true}));
 const b=ok(s.prepareResidence(s.state,{id:second,lotId:'birch-court'}));ok(s.commitResidence(b.preview,{confirmed:true}));
 const state=s.state,bytes=ok(s.exportBound()).text,count=x.f.writes(),read=ok(parseCity3Envelope(bytes,top));
 const proof=ok(restoreCityOwnerState(x.source,JSON.stringify(state),top));
 const layouts={...read.layouts},references={};
 for(const [p,residentId,actionId] of [[a,id,'shower'],[b,second,'sofa']]){
  const req={householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId:p.summary.lotId,residentId};
  const target={lotId:req.lotId,kind:'furniture',id:'compact-'+actionId+'-1',actionId,slot:null};
  const witness=ok(qualifyCity3CompactHomeAction(proof,req,target));
  layouts[req.householdId]=witness.walkingSnapshot;references[req.householdId]=witness.referenceNext;
 }
 const built=ok(projectCityOwnerLayouts(x.source,JSON.stringify(state),layouts,top));
 const start=ok(prepareCity3CurrentEnvelope(bytes,built.bytes,top));
 const oracle=nativeFromLayout(layouts[hid],top.spatial),owner=captureNativeEffectOwner(oracle,top);
 advanceHouseholdRuntime(oracle,.3,null,owner);
 references[hid]=snapshotIndependentHousehold(oracle);
 const next=ok(prepareCity3CompactCareStep(start.bytes,top));
 assert.equal(next.changed,true);assert.equal(next.summary.steps,1);assert.equal(next.summary.owners,3);
 assert.deepEqual(next.parsed.layouts,references);
 const after=next.parsed.envelope.state,prior=start.parsed.envelope.state;
 assert.equal(after.clock.minutes,prior.clock.minutes+.3);
 assert.equal(next.parsed.envelope.meta.generation,start.parsed.envelope.meta.generation+1);
 assert.equal(next.parsed.envelope.recovery.bytes,x.source);
 assert.deepEqual(next.parsed.envelope.sourceFence,read.envelope.sourceFence);
 assert.deepEqual(after.registry,prior.registry);
 assert.deepEqual(after.systems.sportsWorld,references[hid].shared.sportsWorld);
 for(const l of Object.values(next.parsed.layouts)){
  assert.deepEqual(l.clock,after.clock);assert.deepEqual(l.shared.sportsWorld,after.systems.sportsWorld);
 }
 const cold=ok(parseCity3Envelope(next.bytes,top));assert.deepEqual(cold.layouts,references);
 const retry=ok(prepareCity3CompactCareStep(start.bytes,top));assert.equal(retry.bytes,next.bytes);
 const secondStep=ok(prepareCity3CompactCareStep(next.bytes,top));
 assert.equal(secondStep.parsed.envelope.state.clock.minutes,after.clock.minutes+.3);
 assert.equal(secondStep.parsed.envelope.meta.generation,next.parsed.envelope.meta.generation+1);
 assert.equal(s.state,state);assert.equal(ok(s.exportBound()).text,bytes);assert.equal(x.f.writes(),count);
 assert.equal(x.f.storage.getItem('source'),x.f.original);
});
test('WORLD-04 B2c.9 paused city is an exact no-op and unsupported second compact owner refuses the whole proposal',async t=>{
 const x=await draftResidenceFixture(t),s=x.session,[id,second]=x.ids;
 const a=ok(s.prepareResidence(s.state,{id,lotId:'birch-court'}));ok(s.commitResidence(a.preview,{confirmed:true}));
 const b=ok(s.prepareResidence(s.state,{id:second,lotId:'sage-cottage'}));ok(s.commitResidence(b.preview,{confirmed:true}));
 const bytes=ok(s.exportBound()).text,count=x.f.writes(),state=s.state,read=ok(parseCity3Envelope(bytes,top));
 const proof=ok(restoreCityOwnerState(x.source,JSON.stringify(state),top));
 const req={householdId:a.summary.householdId,dwellingId:a.summary.dwellingId,lotId:a.summary.lotId,residentId:id};
 const target={lotId:req.lotId,kind:'furniture',id:'compact-toilet-1',actionId:'toilet',slot:null};
 const witness=ok(qualifyCity3CompactHomeAction(proof,req,target));
 const layouts={...read.layouts,[req.householdId]:witness.walkingSnapshot};
 const build=rows=>ok(prepareCity3CurrentEnvelope(bytes,ok(projectCityOwnerLayouts(x.source,JSON.stringify(state),rows,top)).bytes,top));
 const paused=copy(layouts);
 for(const l of Object.values(paused)){
  l.clock.paused=true;
  for(const [person,link] of Object.entries(l.linksByResident))
   if(link.dwellingId===l.activeDwellingId)l.runtimeClockByResident[person].paused=true;
 }
 const pause=build(paused),noop=ok(prepareCity3CompactCareStep(pause.bytes,top));
 assert.equal(noop.changed,false);assert.equal(noop.bytes,pause.bytes);assert.equal(noop.summary.steps,0);
 assert.deepEqual(noop.parsed.layouts,paused);
 const unsupported=copy(layouts),late=unsupported[b.summary.householdId];
 // Strictly valid quiescent transport, but autonomy is not yet a qualified
 // execution domain. Birch is visited first in stable owner order.
 late.autonomyEnabled=true;late.people[second].actor.autonomy.enabled=true;
 const bad=build(unsupported),frozen=ok(parseCity3Envelope(bad.bytes,top));
 refused(prepareCity3CompactCareStep(bad.bytes,top),'city3-care-step-checkpoint-compact-step-scope');
 assert.deepEqual(ok(parseCity3Envelope(bad.bytes,top)).layouts,frozen.layouts);
 assert.equal(s.state,state);assert.equal(ok(s.exportBound()).text,bytes);assert.equal(x.f.writes(),count);
 assert.equal(x.f.storage.getItem('source'),x.f.original);
});


// B2c.10: active compact transport is a fixture built from real admission
// and actual native care dispatch. Only the session performs physical writes.
async function careStepSessionFixture(t,{twoNeighbors=false}={}){
 const x=await draftResidenceFixture(t),s=x.session,id=x.ids[0];
 const p=ok(s.prepareResidence(s.state,{id,lotId:'sage-cottage'}));
 ok(s.commitResidence(p.preview,{confirmed:true}));
 const req={householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId:p.summary.lotId,residentId:id};
 const requests=[{req,actionId:'shower'}];
 if(twoNeighbors){
  const second=ok(s.prepareResidence(s.state,{id:x.ids[1],lotId:'birch-court'}));
  ok(s.commitResidence(second.preview,{confirmed:true}));
  requests.push({req:{householdId:second.summary.householdId,dwellingId:second.summary.dwellingId,
   lotId:second.summary.lotId,residentId:x.ids[1]},actionId:'sofa'});
 }
 const bytes=ok(s.exportBound()).text,read=ok(parseCity3Envelope(bytes,top));
 const proof=ok(restoreCityOwnerState(x.source,JSON.stringify(s.state),top));
 const layouts={...read.layouts};
 for(const {req,actionId} of requests){
  const target={lotId:req.lotId,kind:'furniture',id:'compact-'+actionId+'-1',actionId,slot:null};
  layouts[req.householdId]=ok(qualifyCity3CompactHomeAction(proof,req,target)).walkingSnapshot;
 }
 const build=rows=>ok(prepareCity3CurrentEnvelope(bytes,ok(projectCityOwnerLayouts(x.source,JSON.stringify(s.state),rows,top)).bytes,top));
 const start=build(layouts);
 async function openFixture(bound){
  const storage=memory({source:x.f.original,bound}),grant=await acquireSaveLease(lockProvider(),BOUND_KEY);
  assert.equal(grant.status,'held');const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
  const options={...top,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease};
  const open=()=>openCity3StorageSession(storage,options),session=open();
  assert.equal(session.status,'ready',session.reason);storage.arm();
  return {storage,options,open,session,lease};
 }
 return {x,req,start,layouts,build,openFixture};
}
test('WORLD-04 B2c.10 same-key care step adopts exact all-owner image once and reopens without clock or FIFO replay',async t=>{
 const f=await careStepSessionFixture(t),x=await f.openFixture(f.start.bytes),s=x.session,old=s.state;
 const expected=ok(prepareCity3CompactCareStep(f.start.bytes,top));
 const p=ok(s.prepareCareStep(old)),stale=ok(s.prepareCareStep(old));
 assert.equal(p.changed,true);assert.equal(p.summary.steps,1);assert.equal(p.summary.owners,2);
 assert.equal(p.bytes,undefined);assert.equal(p.layouts,undefined);assert.equal(s.root,undefined);
 assert.equal(s.state,old);assert.equal(x.storage.boundWrites(),0);assert.equal(ok(s.exportBound()).text,f.start.bytes);
 refused(s.prepareCareStep(copy(old)),'stale-city3-state');
 refused(s.prepareCareStep(old,{minutes:50}),'city3-care-step-request');
 refused(s.commitCareStep({...p.preview}),'invalid-city3-command-preview');
 refused(s.commitEconomy(p.preview),'invalid-city3-command-preview');
 refused(s.commitResidence(p.preview,{confirmed:true}),'invalid-city3-command-preview');
 assert.equal(s.cancelEconomy(p.preview),false);
 const cancelled=ok(s.prepareCareStep(old));assert.equal(s.cancelCareStep(cancelled.preview),true);
 refused(s.commitCareStep(cancelled.preview),'invalid-city3-command-preview');
 let nested=null,nestedPrepare=null;
 x.storage.onWrite(()=>{nested=s.commitCareStep(stale.preview);nestedPrepare=s.prepareCareStep(old);});
 const committed=ok(s.commitCareStep(p.preview));assert.equal(committed.changed,true);assert.equal(committed.writeState,'confirmed');
 refused(nested,'city3-session-busy');refused(nestedPrepare,'city3-session-busy');
 assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);
 assert.equal(x.storage.pair().bound,expected.bytes);assert.equal(s.meta.generation,f.start.parsed.envelope.meta.generation+1);
 assert.deepEqual(s.state,expected.parsed.envelope.state);
 assert.deepEqual(ok(parseCity3Envelope(x.storage.pair().bound,top)).layouts,expected.parsed.layouts);
 assert.equal(s.state.clock.minutes,old.clock.minutes+.3);
 refused(s.commitCareStep(p.preview),'invalid-city3-command-preview');
 refused(s.commitCareStep(stale.preview),'stale-city3-command-preview');
 refused(s.prepareCareStep(old),'stale-city3-state');
 assert.equal(s.retire(),true);
 const cold=x.open();assert.equal(cold.status,'ready',cold.reason);assert.deepEqual(cold.state,s.state);
 assert.equal(cold.meta.generation,s.meta.generation);
 assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.pair().source,f.x.f.original);
});
test('WORLD-04 B2c.10 paused and unsupported care steps are exact no-write refusals or no-ops; retired lease refuses',async t=>{
 const f=await careStepSessionFixture(t),paused=copy(f.layouts);
 for(const l of Object.values(paused)){
  l.clock.paused=true;
  for(const [person,link] of Object.entries(l.linksByResident))
   if(link.dwellingId===l.activeDwellingId)l.runtimeClockByResident[person].paused=true;
 }
 const stop=f.build(paused),x=await f.openFixture(stop.bytes),s=x.session,old=s.state,meta=s.meta;
 const p=ok(s.prepareCareStep(old));
 assert.equal(p.changed,false);assert.equal(p.preview,null);assert.equal(p.summary.steps,0);
 assert.equal(s.state,old);assert.equal(s.meta,meta);assert.equal(x.storage.pair().bound,stop.bytes);
 refused(s.commitCareStep(p.preview),'invalid-city3-command-preview');assert.equal(x.storage.boundWrites(),0);
 const unsupported=copy(f.layouts),neighbor=unsupported[f.req.householdId];
 neighbor.people[f.req.residentId].actor.action=null;neighbor.autonomyEnabled=true;
 neighbor.people[f.req.residentId].actor.autonomy.enabled=true;
 const bad=f.build(unsupported),y=await f.openFixture(bad.bytes),before=y.session.state;
 refused(y.session.prepareCareStep(before),'city3-care-step-checkpoint-compact-step-scope');
 assert.equal(y.session.state,before);assert.equal(y.storage.pair().bound,bad.bytes);assert.equal(y.storage.boundWrites(),0);
 const z=await f.openFixture(f.start.bytes),q=ok(z.session.prepareCareStep(z.session.state));
 releaseSaveLease(z.lease);
 refused(z.session.commitCareStep(q.preview),'stale-city3-session');
 assert.equal(z.storage.boundWrites(),0);assert.equal(z.storage.pair().bound,f.start.bytes);
});
test('WORLD-04 B2c.10 quota, stale predecessor and uncertain physical write keep exact recovery branches',async t=>{
 const f=await careStepSessionFixture(t),x=await f.openFixture(f.start.bytes),s=x.session,old=s.state;
 const expected=ok(prepareCity3CompactCareStep(f.start.bytes,top)),p=ok(s.prepareCareStep(old));
 x.storage.arm('quota');
 const quota=s.commitCareStep(p.preview);refused(quota,'quota');assert.equal(quota.writeState,'unchanged');
 assert.equal(s.state,old);assert.equal(s.verify(),true);assert.equal(x.storage.pair().bound,f.start.bytes);
 refused(s.commitCareStep(p.preview),'invalid-city3-command-preview');
 x.storage.arm('after-throw');
 const fresh=ok(s.prepareCareStep(old)),failure=s.commitCareStep(fresh.preview);refused(failure,'uncertain-write');
 assert.equal(failure.writeState,'uncertain');assert.equal(s.state,old);assert.equal(s.locked,true);
 assert.equal(x.storage.pair().bound,expected.bytes);assert.equal(x.storage.sourceWrites(),0);
 assert.equal(x.open().reason,'city3-recovery-required');
 const inspected=ok(captureCity3Recovery(x.storage,{...x.options,witness:failure.witness}));
 assert.equal(ok(exportRecoveryBranch(inspected.capture,'bound-0')).text,expected.bytes);
 assert.ok(inspected.summary.branches.filter(b=>b.format==='city3-current').length>=2);
 const receipt=ok(recordRecoveryExport(inspected.capture)).receipt;
 const recovery=ok(previewCity3RecoveryRestore(x.storage,{...x.options,exportReceipt:receipt,branchId:'bound-0'})).preview;
 refused(commitCity3RecoveryRestore(recovery),'export-confirmation-required');
 ok(commitCity3RecoveryRestore(recovery,{savedExportConfirmed:true}));
 const cold=x.open();assert.equal(cold.status,'ready',cold.reason);
 assert.deepEqual(cold.state,expected.parsed.envelope.state);
 assert.equal(cold.meta.generation,expected.parsed.envelope.meta.generation);
 assert.equal(x.storage.pair().source,f.x.f.original);assert.equal(x.storage.sourceWrites(),0);
 const y=await f.openFixture(f.start.bytes),token=ok(y.session.prepareCareStep(y.session.state));
 y.storage.values.set(BOUND_KEY,expected.bytes);
 refused(y.session.commitCareStep(token.preview),'stale-predecessor');
 assert.equal(y.storage.boundWrites(),0);assert.equal(y.storage.pair().bound,expected.bytes);
});

test('WORLD-04 B2c.11 three exact care steps equal serial commits with one durable write and one generation',async t=>{
 const f=await careStepSessionFixture(t),serial=await f.openFixture(f.start.bytes),batch=await f.openFixture(f.start.bytes);
 const startGeneration=f.start.parsed.envelope.meta.generation,old=batch.session.state;
 const now=performance.now(),events={};
 for(let i=0;i<3;i++){
  const p=ok(serial.session.prepareCareStep(serial.session.state));
  const result=ok(serial.session.commitCareStep(p.preview));assert.equal(result.summary.steps,1);
  for(const [owner,count] of Object.entries(result.summary.eventCounts))events[owner]=(events[owner]??0)+count;
 }
 const serialMs=performance.now()-now;
 refused(batch.session.prepareCareBatch(copy(old)),'stale-city3-state');
 refused(batch.session.prepareCareBatch(old,3),'city3-care-step-request');
 const begin=performance.now(),p=ok(batch.session.prepareCareBatch(old));
 assert.equal(p.summary.steps,3);assert.equal(p.summary.owners,2);assert.deepEqual(p.summary.eventCounts,events);
 assert.equal(p.bytes,undefined);assert.equal(p.layouts,undefined);assert.equal(batch.session.state,old);
 assert.equal(batch.storage.boundWrites(),0);assert.equal(batch.storage.pair().bound,f.start.bytes);
 refused(batch.session.commitCareStep(p.preview),'invalid-city3-command-preview');
 assert.equal(batch.session.cancelCareStep(p.preview),false);
 refused(batch.session.commitCareBatch({...p.preview}),'invalid-city3-command-preview');
 let nested;
 batch.storage.onWrite(()=>{nested=batch.session.prepareCareBatch(old);});
 const committed=ok(batch.session.commitCareBatch(p.preview)),batchMs=performance.now()-begin;
 refused(nested,'city3-session-busy');assert.equal(committed.summary.steps,3);
 assert.equal(batch.storage.boundWrites(),1);assert.equal(serial.storage.boundWrites(),3);
 assert.equal(batch.storage.sourceWrites(),0);assert.equal(serial.storage.sourceWrites(),0);
 assert.equal(batch.session.meta.generation,startGeneration+1);
 assert.equal(serial.session.meta.generation,startGeneration+3);
 assert.deepEqual(batch.session.state,serial.session.state);
 assert.equal(batch.session.state.clock.minutes,old.clock.minutes+.3+.3+.3);
 const a=ok(parseCity3Envelope(batch.storage.pair().bound,top)),b=ok(parseCity3Envelope(serial.storage.pair().bound,top));
 assert.deepEqual(a.layouts,b.layouts);assert.equal(a.source,b.source);
 assert.equal(batch.storage.pair().source,f.x.f.original);
 refused(batch.session.commitCareBatch(p.preview),'invalid-city3-command-preview');
 refused(batch.session.prepareCareBatch(old),'stale-city3-state');
 const size=x=>x.storage.calls.filter(c=>c.key===BOUND_KEY).reduce((n,c)=>n+Buffer.byteLength(c.value,'utf8'),0);
 const serialBytes=size(serial),batchBytes=size(batch);assert.ok(batchBytes<serialBytes);
 console.log('WORLD_B2C11_BATCH '+JSON.stringify({steps:3,serialWrites:3,batchWrites:1,serialBytes,batchBytes,serialMs,batchMs}));
 assert.equal(batch.session.retire(),true);
 const cold=batch.open();assert.equal(cold.status,'ready',cold.reason);
 assert.deepEqual(cold.state,serial.session.state);assert.equal(cold.meta.generation,startGeneration+1);
 assert.equal(batch.storage.boundWrites(),1);
});
test('WORLD-04 B2c.11 batch pause, refusal, cancellation and write faults preserve transaction boundaries',async t=>{
 const f=await careStepSessionFixture(t),paused=copy(f.layouts);
 for(const l of Object.values(paused)){
  l.clock.paused=true;
  for(const [person,link] of Object.entries(l.linksByResident))
   if(link.dwellingId===l.activeDwellingId)l.runtimeClockByResident[person].paused=true;
 }
 const stop=f.build(paused),x=await f.openFixture(stop.bytes),old=x.session.state,meta=x.session.meta;
 const noOp=ok(x.session.prepareCareBatch(old));
 assert.equal(noOp.changed,false);assert.equal(noOp.preview,null);assert.equal(noOp.summary.steps,0);
 assert.equal(x.session.state,old);assert.equal(x.session.meta,meta);assert.equal(x.storage.boundWrites(),0);
 assert.equal(x.storage.pair().bound,stop.bytes);
 const unsupported=copy(f.layouts),neighbor=unsupported[f.req.householdId];
 neighbor.people[f.req.residentId].actor.action=null;neighbor.autonomyEnabled=true;
 neighbor.people[f.req.residentId].actor.autonomy.enabled=true;
 const bad=f.build(unsupported),y=await f.openFixture(bad.bytes),before=y.session.state;
 refused(y.session.prepareCareBatch(before),'city3-care-step-checkpoint-compact-step-scope');
 assert.equal(y.session.state,before);assert.equal(y.storage.boundWrites(),0);assert.equal(y.storage.pair().bound,bad.bytes);
 const z=await f.openFixture(f.start.bytes),s=z.session,initial=s.state;
 const cancelled=ok(s.prepareCareBatch(initial));assert.equal(s.cancelCareBatch(cancelled.preview),true);
 refused(s.commitCareBatch(cancelled.preview),'invalid-city3-command-preview');assert.equal(z.storage.boundWrites(),0);
 const prepared=ok(s.prepareCareBatch(initial));z.storage.arm('quota');
 const quota=s.commitCareBatch(prepared.preview);refused(quota,'quota');assert.equal(quota.writeState,'unchanged');
 assert.equal(s.state,initial);assert.equal(s.verify(),true);assert.equal(z.storage.pair().bound,f.start.bytes);
 refused(s.commitCareBatch(prepared.preview),'invalid-city3-command-preview');
 z.storage.arm('after-throw');
 const fresh=ok(s.prepareCareBatch(initial)),failure=s.commitCareBatch(fresh.preview);
 refused(failure,'uncertain-write');assert.equal(failure.writeState,'uncertain');
 assert.equal(s.state,initial);assert.equal(s.locked,true);assert.equal(z.storage.boundWrites(),1);assert.equal(z.storage.sourceWrites(),0);
 const actual=z.storage.pair().bound,parsed=ok(parseCity3Envelope(actual,top));
 assert.equal(parsed.envelope.meta.generation,f.start.parsed.envelope.meta.generation+1);
 assert.equal(parsed.envelope.state.clock.minutes,initial.clock.minutes+.3+.3+.3);
 const inspected=ok(captureCity3Recovery(z.storage,{...z.options,witness:failure.witness}));
 assert.equal(ok(exportRecoveryBranch(inspected.capture,'bound-0')).text,actual);
 assert.ok(inspected.summary.branches.filter(b=>b.format==='city3-current').length>=2);
 const receipt=ok(recordRecoveryExport(inspected.capture)).receipt;
 const recovery=ok(previewCity3RecoveryRestore(z.storage,{...z.options,exportReceipt:receipt,branchId:'bound-0'})).preview;
 refused(commitCity3RecoveryRestore(recovery),'export-confirmation-required');
 ok(commitCity3RecoveryRestore(recovery,{savedExportConfirmed:true}));
 const cold=z.open();assert.equal(cold.status,'ready',cold.reason);
 assert.deepEqual(cold.state,parsed.envelope.state);assert.equal(z.storage.pair().source,f.x.f.original);
});

test('WORLD-04 B2c.12 finite checked sequence equals every strict native step without caller state or time injection',async t=>{
 const f=await careStepSessionFixture(t),initial=f.start.parsed.envelope.state,source=f.start.parsed.envelope.recovery.bytes;
 const expected=[];let state=initial;
 const start=performance.now();
 for(let i=0;i<3;i++){
  const n=ok(projectCity3CompactCareStep(source,JSON.stringify(state),top));
  expected.push(n);state=n.state;
 }
 const strictProjectionMs=performance.now()-start;
 const caller={...top,mapping:copy(top.mapping)};
 const begin=performance.now(),sequence=ok(beginCity3CompactCareSequence(source,JSON.stringify(initial),caller));
 assert.equal(Object.isFrozen(sequence),true);
 refused(sequence.next({minutes:10}),'city3-care-sequence-request');
 caller.mapping.lotId='untrusted-replacement';
 caller.spatial=null;
 const actual=[];
 for(let i=0;i<3;i++)actual.push(ok(sequence.next()));
 const reusedProjectionMs=performance.now()-begin;
 refused(sequence.next(),'city3-care-sequence-request');
 for(let i=0;i<3;i++){
  assert.deepEqual(actual[i].state,expected[i].state);
  assert.deepEqual(actual[i].layouts,expected[i].layouts);
  assert.deepEqual(actual[i].summary,expected[i].summary);
  assert.equal(Object.isFrozen(actual[i].state),true);
  assert.equal(Object.isFrozen(actual[i].layouts),true);
  assert.equal(Object.isFrozen(actual[i].state.households),true);
  assert.equal(actual[i].bytes,undefined);
 }
 assert.equal(beginCity3CompactCareSequence(source,JSON.stringify({...initial,schema:99}),top).ok,false);
 assert.equal(beginCity3CompactCareSequence('invalid',JSON.stringify(initial),top).ok,false);
 const paused=copy(f.layouts);
 for(const l of Object.values(paused)){
  l.clock.paused=true;
  for(const [person,link] of Object.entries(l.linksByResident))
   if(link.dwellingId===l.activeDwellingId)l.runtimeClockByResident[person].paused=true;
 }
 const stopped=ok(beginCity3CompactCareSequence(source,JSON.stringify(f.build(paused).parsed.envelope.state),top));
 refused(stopped.next(),'city3-care-step-scope');
 refused(stopped.next(),'city3-care-sequence-request');
 console.log('WORLD_B2C12_SEQUENCE '+JSON.stringify({steps:3,strictProjectionMs,reusedProjectionMs}));
});

test('WORLD-04 B2c.13 transient native workset matches every cold step for three owners and closes after failure or cancellation',async t=>{
 const f=await careStepSessionFixture(t,{twoNeighbors:true}),initial=f.start.parsed.envelope.state,source=f.start.parsed.envelope.recovery.bytes;
 const selected=f.x.f.storage.getItem('bound'),writes=f.x.f.writes(),expected=[];
 let state=initial;
 const start=performance.now();
 for(let i=0;i<3;i++){
  const n=ok(projectCity3CompactCareStep(source,JSON.stringify(state),top));
  expected.push(n);state=n.state;
 }
 const coldProjectionMs=performance.now()-start;
 const begin=performance.now(),sequence=ok(beginCity3CompactCareSequence(source,JSON.stringify(initial),top)),actual=[];
 for(let i=0;i<3;i++)actual.push(ok(sequence.next()));
 const worksetProjectionMs=performance.now()-begin;
 refused(sequence.next(),'city3-care-sequence-request');
 for(let i=0;i<3;i++){
  assert.equal(actual[i].summary.owners,3);
  assert.deepEqual(actual[i].state,expected[i].state);
  assert.deepEqual(actual[i].layouts,expected[i].layouts);
  assert.deepEqual(actual[i].summary,expected[i].summary);
  assert.equal(actual[i].root,undefined);
 }
 const cancelled=ok(beginCity3CompactCareSequence(source,JSON.stringify(initial),top));
 const first=ok(cancelled.next());assert.deepEqual(first.layouts,expected[0].layouts);
 assert.equal(cancelled.close(),true);refused(cancelled.next(),'city3-care-sequence-request');
 const {householdId,dwellingId,lotId}=f.req,address={householdId,dwellingId,lotId};
 const local=f.start.parsed.layouts[householdId],raw=JSON.stringify({kind:'mob-independent-checkpoint',schema:local.schema,layout:local});
 const direct=ok(beginDetachedCompactCareWorkset(raw,{topology:top,address}));
 assert.equal(direct.root,undefined);
 const stepped=ok(direct.next(expected[0].state.clock.minutes,expected[0].state.systems.sportsWorld));
 assert.deepEqual(stepped.layout,expected[0].layouts[householdId]);
 assert.equal(stepped.root,undefined);
 const saved=JSON.stringify(stepped.layout);
 refused(direct.next(stepped.layout.clock.minutes+.6,expected[1].state.systems.sportsWorld),'checkpoint-compact-step-scope');
 refused(direct.next(expected[1].state.clock.minutes,expected[1].state.systems.sportsWorld),'checkpoint-compact-workset-request');
 assert.equal(JSON.stringify(stepped.layout),saved);
 assert.equal(f.x.f.storage.getItem('bound'),selected);assert.equal(f.x.f.writes(),writes);
 const verifiedSlicesReused=actual.reduce((n,x)=>n+x.diagnostics.verifiedSlicesReused,0);
 const coldSlicesRestored=actual.reduce((n,x)=>n+x.diagnostics.coldSlicesRestored,0);
 assert.equal(verifiedSlicesReused+coldSlicesRestored,9);
 for(let i=0;i<3;i++){
  assert.equal(JSON.stringify(actual[i].layouts),JSON.stringify(expected[i].layouts));
  assert.equal(Object.isFrozen(actual[i].diagnostics),true);
 }
 console.log('WORLD_B2C13_WORKSET '+JSON.stringify({steps:3,owners:3,coldProjectionMs,worksetProjectionMs}));
 console.log('WORLD_B2C14_REUSE '+JSON.stringify({steps:3,owners:3,verifiedSlicesReused,coldSlicesRestored,coldProjectionMs,worksetProjectionMs}));
 assert.ok(verifiedSlicesReused>0,'must demonstrate actual redundant inverse elimination');
 const verifiedCompactInputsReused=actual.reduce((n,x)=>n+x.diagnostics.verifiedCompactInputsReused,0);
 const coldCompactInputsRestored=actual.reduce((n,x)=>n+x.diagnostics.coldCompactInputsRestored,0);
 assert.equal(verifiedCompactInputsReused+coldCompactInputsRestored,6);
 console.log('WORLD_B2C15_REUSE '+JSON.stringify({steps:3,compactOwners:2,verifiedCompactInputsReused,coldCompactInputsRestored,coldProjectionMs,worksetProjectionMs}));
 assert.ok(verifiedCompactInputsReused>0,'must demonstrate actual compact output inverse reuse');
});

test('WORLD-04 B2c.14 exact partition input comparator refuses value and native order changes without minting a root',async t=>{
 const x=await careStepSessionFixture(t),{householdId,dwellingId,lotId,residentId}=x.req;
 const address={householdId,dwellingId,lotId},layout=x.start.parsed.layouts[householdId];
 const raw=JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout});
 const slice=ok(partitionDetachedOwnerSlice(raw,top.catalog,address,top)),state=slice.state;
 const compare=(a,b)=>sameDetachedOwnerSliceNativeInput(a,b,top.catalog,address,top);
 const match=ok(compare(state,copy(state)));assert.equal(match.same,true);
 assert.equal(match.root,undefined);assert.equal(match.layout,undefined);
 const aligned=city3ProjectionPartitionInput(state);
 assert.deepEqual(aligned,state);
 assert.notEqual(JSON.stringify(aligned.systems.career),JSON.stringify(state.systems.career));
 assert.equal(ok(compare(state,aligned)).same,false);
 assert.equal(ok(compare(aligned,city3ProjectionPartitionInput(aligned))).same,true);
 const projected=ok(partitionDetachedOwnerSliceForCity3Projection(raw,top.catalog,address,top));
 assert.deepEqual(projected.state,state);
 assert.equal(JSON.stringify(projected.state),JSON.stringify(aligned));
 assert.equal(JSON.stringify(projected.layout),JSON.stringify(slice.layout));
 assert.deepEqual(projected.identities,slice.identities);
 const changed=copy(state);changed.clock.minutes+=.3;
 assert.equal(ok(compare(state,changed)).same,false);
 // Reordering the outer partition fields is harmless because the inverse
 // has a defined top-level order. Reordering an actor record survives the
 // inverse and must not silently borrow byte-order qualification.
 const outer=Object.fromEntries(Object.entries(copy(state)).reverse());
 assert.equal(ok(compare(state,outer)).same,true);
 const reordered=copy(state),actor=reordered.people[residentId].actor;
 assert.ok(Object.keys(actor.needs).length>1);
 actor.needs=Object.fromEntries(Object.entries(actor.needs).reverse());
 assert.deepEqual(reordered,state);
 assert.equal(ok(compare(state,reordered)).same,false);
 assert.equal(compare({},{}).ok,false);
 const origin=ok(parseCityEnvelope(x.x.source,top.catalog,top.mapping,undefined,top.spatial));
 const old=origin.envelope.state,origCompare=(a,b)=>sameCityPartitionNativeInput(a,b,origin.binding,origin.intake);
 assert.equal(ok(origCompare(old,copy(old))).same,true);
 assert.equal(origCompare({},{}).ok,false);
 const changedOrigin=copy(old);changedOrigin.clock.minutes+=.3;
 assert.equal(ok(origCompare(old,changedOrigin)).same,false);
});

test('WORLD-04 B2c.15 exact native output proof is one-use and wrong bytes, identity or address fall back to strict inverse',async t=>{
 const f=await careStepSessionFixture(t),{householdId,dwellingId,lotId}=f.req,address={householdId,dwellingId,lotId};
 const initial=f.start.parsed.layouts[householdId];
 const serialize=layout=>JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout});
 const raw=serialize(initial),after=initial.clock.minutes+.3;
 const expected=ok(projectCity3CompactCareStep(f.start.parsed.envelope.recovery.bytes,JSON.stringify(f.start.parsed.envelope.state),top));
 const sports=expected.state.systems.sportsWorld;
 const make=()=>{
  const workset=ok(beginDetachedCompactCareWorkset(raw,{topology:top,address}));
  try{return ok(workset.next(after,sports));}finally{workset.close();}
 };
 const stepped=make(),bytes=serialize(stepped.layout),context={topology:top,address};
 assert.equal(stepped.root,undefined);
 assert.equal(takeVerifiedCompactCareOutput({...stepped},bytes,context),null);
 const wrong=make();
 assert.equal(takeVerifiedCompactCareOutput(wrong,bytes,{topology:top,address:{...address,lotId:'birch-court'}}),null);
 assert.equal(takeVerifiedCompactCareOutput(wrong,bytes,context),null);
 const reordered=make(),changed=copy(reordered.layout);
 changed.people[changed.selectedId].actor.needs=Object.fromEntries(Object.entries(changed.people[changed.selectedId].actor.needs).reverse());
 assert.deepEqual(changed,reordered.layout);
 assert.notEqual(serialize(changed),serialize(reordered.layout));
 assert.equal(takeVerifiedCompactCareOutput(reordered,serialize(changed),context),null);
 assert.equal(takeVerifiedCompactCareOutput(reordered,serialize(reordered.layout),context),null);
 const cold=ok(partitionDetachedOwnerSliceForCity3Projection(bytes,top.catalog,address,top));
 const reused=ok(partitionDetachedOwnerSliceForCity3Projection(bytes,top.catalog,address,top,stepped));
 assert.equal(reused.verifiedCompactInputReused,true);
 assert.equal(reused.root,undefined);
 const {verifiedCompactInputReused:flag,...transport}=reused;
 assert.equal(JSON.stringify(transport),JSON.stringify(cold));
 assert.equal(takeVerifiedCompactCareOutput(stepped,bytes,context),null);
 const fallback=ok(partitionDetachedOwnerSliceForCity3Projection(bytes,top.catalog,address,top,stepped));
 assert.equal(fallback.verifiedCompactInputReused,false);
 assert.equal(JSON.stringify(fallback.layout),JSON.stringify(cold.layout));
});

test('WORLD-04 B2c.16 full City3 batch refuses second or third step at the day boundary without adopting any earlier progress',async t=>{
 // Construct two legitimate late-day synthetic V1 seeds through the native
 // loader before creating/admitting actual CAS identities. No test hooks in
 // the runtime, no clock edits to City3, and no fabricated failing callback.
 for(const [at,successfulSteps] of [[1439.55,1],[1439.25,2]]){
  const seed=copy(newHousehold('2026-11-21'));seed.minutes=at;
  const root=loadHousehold(seed);setHouseholdAutonomy(root,false);
  assert.equal(root.minutes,at);assert.equal(root.otherSim.minutes,at);
  const x=await draftResidenceFixture(t,root),s=x.session;
  for(const [id,lotId] of [[x.ids[0],'sage-cottage'],[x.ids[1],'birch-court']]){
   const p=ok(s.prepareResidence(s.state,{id,lotId}));ok(s.commitResidence(p.preview,{confirmed:true}));
  }
  const old=s.state,meta=s.meta,bytes=ok(s.exportBound()).text,source=x.f.storage.getItem('source'),writes=x.f.writes();
  assert.equal(old.clock.minutes,at);assert.equal(Object.keys(old.households).length,3);
  assert.equal(ok(parseCity3Envelope(bytes,top)).envelope.state.clock.minutes,at);
  const seq=ok(beginCity3CompactCareSequence(x.source,JSON.stringify(old),top));
  let prior=old,first=null;
  try{
   for(let i=0;i<successfulSteps;i++){
    const expected=ok(projectCity3CompactCareStep(x.source,JSON.stringify(prior),top));
    const actual=ok(seq.next());
    assert.equal(JSON.stringify(actual.state),JSON.stringify(expected.state));
    assert.equal(JSON.stringify(actual.layouts),JSON.stringify(expected.layouts));
    assert.deepEqual(actual.summary,expected.summary);
    assert.equal(actual.state.clock.minutes,prior.clock.minutes+.3);
    assert.equal(actual.summary.owners,3);
    if(i===0)first=expected;
    prior=actual.state;
   }
   assert.equal(Math.floor(prior.clock.minutes/1440),0);
   assert.equal(Math.floor((prior.clock.minutes+.3)/1440),1);
   refused(projectCity3CompactCareStep(x.source,JSON.stringify(prior),top),'city3-care-step-scope');
   refused(seq.next(),'city3-care-step-scope');
   refused(seq.next(),'city3-care-sequence-request');
  }finally{seq.close();}
  assert.notEqual(prior.clock.minutes,old.clock.minutes);
  for(let attempt=0;attempt<2;attempt++){
   const denied=s.prepareCareBatch(old);
   refused(denied,'city3-care-step-scope');
   assert.equal(denied.writeState,'not-attempted');
   assert.equal(denied.preview,undefined);assert.equal(denied.bytes,undefined);
   assert.equal(s.cancelCareBatch(denied.preview),false);
   refused(s.commitCareBatch(denied.preview),'invalid-city3-command-preview');
   assert.equal(s.state,old);assert.equal(s.meta,meta);
   assert.equal(s.locked,false);assert.equal(s.uncertain,false);assert.equal(s.verify(),true);
   assert.equal(ok(s.exportBound()).text,bytes);
   assert.equal(x.f.storage.getItem('source'),source);
   assert.equal(x.f.storage.getItem('bound'),bytes);assert.equal(x.f.writes(),writes);
  }
  assert.equal(s.retire(),true);
  const cold=x.open();assert.equal(cold.status,'ready',cold.reason);
  assert.deepEqual(cold.state,old);assert.deepEqual(cold.meta,meta);
  assert.equal(ok(cold.exportBound()).text,bytes);
  assert.equal(x.f.writes(),writes);
  // A separately requested valid single step still works exactly once
  // from the original predecessor, not from either discarded partial result.
  const p=ok(cold.prepareCareStep(cold.state)),committed=ok(cold.commitCareStep(p.preview));
  assert.equal(committed.writeState,'confirmed');
  assert.deepEqual(cold.state,first.state);
  assert.equal(cold.meta.generation,meta.generation+1);
  assert.equal(x.f.writes(),writes+1);assert.equal(x.f.storage.getItem('source'),source);
  refused(cold.commitCareStep(p.preview),'invalid-city3-command-preview');
  assert.equal(x.f.writes(),writes+1);
  console.log('WORLD_B2C16_ATOMIC '+JSON.stringify({start:at,successfulDetachedSteps:successfulSteps,
   refusedStep:successfulSteps+1,partialWrites:0,partialAdoptions:0,explicitRetryWrites:1}));
 }
});

test('WORLD-04 B2c.17 detached native day rollover advances three owners once while same-day session still refuses',async t=>{
 const at=1439.85,seed=copy(newHousehold('2026-11-21'));seed.minutes=at;
 const root=loadHousehold(seed);setHouseholdAutonomy(root,false);
 const x=await draftResidenceFixture(t,root),s=x.session,hid=top.mapping.householdId;
 for(const [id,lotId] of [[x.ids[0],'sage-cottage'],[x.ids[1],'birch-court']]){
  const p=ok(s.prepareResidence(s.state,{id,lotId}));ok(s.commitResidence(p.preview,{confirmed:true}));
 }
 const old=s.state,meta=s.meta,bytes=ok(s.exportBound()).text,source=x.f.storage.getItem('source'),writes=x.f.writes();
 const read=ok(parseCity3Envelope(bytes,top));
 assert.equal(old.clock.minutes,at);assert.equal(Object.keys(read.layouts).length,3);
 const oracle=nativeFromLayout(read.layouts[hid],top.spatial),owner=captureNativeEffectOwner(oracle,top);
 const events=advanceHouseholdRuntime(oracle,.3,null,owner);
 const expected=snapshotIndependentHousehold(oracle);
 const run=()=>ok(projectCity3CompactCareDayRolloverStep(x.source,JSON.stringify(old),top));
 const result=run(),next=result.state;
 assert.equal(result.summary.qualificationOnly,true);assert.equal(result.summary.steps,1);assert.equal(result.summary.owners,3);
 assert.equal(next.clock.minutes,at+.3);assert.equal(Math.floor(next.clock.minutes/1440),1);
 assert.deepEqual(result.layouts[hid],expected);assert.equal(result.summary.eventCounts[hid],events?.length??0);
 assert.deepEqual(next.systems.sportsWorld,expected.shared.sportsWorld);
 for(const key of ['calendar','socialGraph','artMarket'])assert.deepEqual(next.systems[key],old.systems[key]);
 assert.deepEqual(next.registry,old.registry);assert.deepEqual(next.dwellings,old.dwellings);
 for(const [id,l] of Object.entries(result.layouts)){
  assert.deepEqual(l.clock,next.clock);assert.deepEqual(l.shared.sportsWorld,next.systems.sportsWorld);
  const before=read.layouts[id];
  assert.equal(before.shared.gardenRoutine.dayIndex,0);assert.equal(l.shared.gardenRoutine.dayIndex,1);
  assert.equal(before.shared.poolAutoRoutine.dayIndex,0);assert.equal(l.shared.poolAutoRoutine.dayIndex,1);
  assert.equal(before.shared.kitchen.lastPantryDay,0);assert.equal(l.shared.kitchen.lastPantryDay,1);
  assert.deepEqual(l.shared.financialHistory,before.shared.financialHistory);
  for(const [person,row] of Object.entries(l.people)){
   assert.deepEqual(row.identity,before.people[person].identity);
   if(l.linksByResident[person]?.dwellingId===l.activeDwellingId){
    assert.deepEqual(l.runtimeClockByResident[person],next.clock);
   }
  }
 }
 const image=ok(prepareCity3CurrentEnvelope(bytes,result.bytes,top));
 const cold=ok(parseCity3Envelope(image.bytes,top));
 assert.equal(image.changed,true);assert.equal(cold.envelope.meta.generation,meta.generation+1);
 assert.deepEqual(cold.layouts,result.layouts);assert.deepEqual(cold.envelope.state,next);
 assert.equal(run().bytes,result.bytes);
 refused(projectCity3CompactCareDayRolloverStep(x.source,result.bytes,top),'city3-care-step-scope');
 refused(projectCity3CompactCareStep(x.source,JSON.stringify(old),top),'city3-care-step-scope');
 refused(s.prepareCareStep(old),'city3-care-step-scope');refused(s.prepareCareBatch(old),'city3-care-step-scope');
 assert.equal(s.state,old);assert.equal(s.meta,meta);assert.equal(ok(s.exportBound()).text,bytes);
 assert.equal(x.f.storage.getItem('source'),source);assert.equal(x.f.storage.getItem('bound'),bytes);assert.equal(x.f.writes(),writes);
 console.log('WORLD_B2C17_ROLLOVER '+JSON.stringify({before:at,after:next.clock.minutes,owners:3,compactReferenceMatches:2,localDayIndex:1,physicalWrites:0,sessionStillRefuses:true}));
});

test('WORLD-04 B2c.18 native manual care survives weekly bill and league season boundary without retroactive neighbor bills',async t=>{
 // Deliberately synthetic late native V1 ingress, not a claim that six
 // weeks of complete gameplay were simulated. Only native bill/league
 // functions materialize the predecessor receipts; no fabricated results.
 const day=SPORTS_SEASON_DAYS,at=day*1440-.15;
 assert.equal(day,42);assert.equal(day%BILL_PERIOD_DAYS,0);
 const seed=copy(newHousehold('2026-04-20'));seed.minutes=at;
 const root=loadHousehold(seed);setHouseholdAutonomy(root,false);
 assert.equal(root.sportsWorld.seasonStartDay,0);
 advanceSportsWorld(root);progressHouseholdBills(root,at-.3,at);
 assert.equal(root.sportsWorld.seasonId,0);
 assert.ok(root.sportsWorld.results.length>0);
 assert.equal(root.householdBills.lastIssuedCycle,day/BILL_PERIOD_DAYS-1);
 const x=await draftResidenceFixture(t,root),s=x.session,hid=top.mapping.householdId,requests=[];
 for(const [id,lotId,actionId] of [[x.ids[0],'sage-cottage','shower'],[x.ids[1],'birch-court','sofa']]){
  const p=ok(s.prepareResidence(s.state,{id,lotId}));ok(s.commitResidence(p.preview,{confirmed:true}));
  requests.push({address:{householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId},id,actionId});
 }
 const selected=s.state,meta=s.meta,bytes=ok(s.exportBound()).text,source=x.f.storage.getItem('source'),writes=x.f.writes();
 const read=ok(parseCity3Envelope(bytes,top)),layouts={...read.layouts},references={},counts={};
 // Start real native FIFO actions without advancing time or bypassing the
 // compact checkpoint reader. Bootstrap only a validated quiescent slice;
 // the existing strict compact inverse must admit each resulting action.
 for(const {address,id,actionId} of requests){
  const before=layouts[address.householdId],geometry=ok(createProspectiveResidentialGeometry(top,address.lotId)).geometry;
  const native=createIndependentSoloHousehold(before);
  native.world=ok(restoreCompactResidentialWorld(before.shared.world,geometry)).world;
  assert.equal(enableIndependentIntegratedRuntime(native,{autonomy:false}),true);
  assert.deepEqual(snapshotIndependentHousehold(native),before);
  assert.ok(enqueueAction(native.actionQueues,id,{type:'object',actionId,targetInstanceId:'compact-'+actionId+'-1'}));
  const started=dispatchAdditionalResidentQueues(native),actor=savedResidentActor(native,id);
  assert.equal(started.length,1);assert.equal(started[0].residentId,id);
  assert.equal(actor.action?.id,actionId);assert.equal(actor.action.phase,'walking');
  const active=snapshotIndependentHousehold(native);
  const checked=ok(validateCompactOwnerCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout:active}),{topology:top,address}));
  assert.deepEqual(checked.layout,active);
  layouts[address.householdId]=checked.layout;
  const events=advanceHouseholdRuntime(native,.3);
  references[address.householdId]=snapshotIndependentHousehold(native);
  counts[address.householdId]=events?.length??0;
  assert.equal(references[address.householdId].clock.minutes,at+.3);
 }
 const started=ok(projectCityOwnerLayouts(x.source,JSON.stringify(selected),layouts,top));
 const image=ok(prepareCity3CurrentEnvelope(bytes,started.bytes,top));
 const before=ok(parseCity3Envelope(image.bytes,top)),old=before.envelope.state;
 assert.deepEqual(before.layouts,layouts);
 const oracle=nativeFromLayout(before.layouts[hid],top.spatial);
 const events=advanceHouseholdRuntime(oracle,.3,null,captureNativeEffectOwner(oracle,top));
 references[hid]=snapshotIndependentHousehold(oracle);counts[hid]=events?.length??0;
 assert.equal(events.filter(e=>e.type==='bill-issued').length,1);
 const run=()=>ok(projectCity3CompactCareDayRolloverStep(x.source,JSON.stringify(old),top));
 const actual=run(),next=actual.state;
 assert.equal(actual.summary.qualificationOnly,true);assert.equal(actual.summary.owners,3);
 assert.deepEqual(actual.summary.eventCounts,counts);assert.equal(next.clock.minutes,at+.3);
 assert.deepEqual(actual.layouts,references);
 assert.equal(calendarAt(old.systems.calendar,at).iso,'2026-05-31');
 const civil=calendarAt(next.systems.calendar,next.clock.minutes);
 assert.equal(civil.iso,'2026-06-01');assert.equal(civil.weekday,0);
 assert.equal(next.systems.sportsWorld.seasonId,old.systems.sportsWorld.seasonId+1);
 assert.equal(next.systems.sportsWorld.seasonStartDay,day);
 assert.equal(next.systems.sportsWorld.history.length,old.systems.sportsWorld.history.length+1);
 assert.equal(next.systems.sportsWorld.history.at(-1).seasonId,old.systems.sportsWorld.seasonId);
 assert.equal(next.systems.sportsWorld.history.at(-1).matches,old.systems.sportsWorld.results.length);
 assert.equal(actual.layouts[hid].shared.householdBills.lastIssuedCycle,day/BILL_PERIOD_DAYS);
 for(const [id,l] of Object.entries(actual.layouts)){
  assert.deepEqual(l.shared.sportsWorld,next.systems.sportsWorld);
  const p=before.layouts[id];
  assert.deepEqual(l.shared.shop,p.shared.shop);
  assert.deepEqual(l.shared.financialHistory,p.shared.financialHistory);
  assert.equal(l.shared.householdBills.lastPaidCycle,p.shared.householdBills.lastPaidCycle);
  assert.equal(l.shared.kitchen.lastPantryDay,day);
  assert.equal(l.shared.gardenRoutine.dayIndex,day);
  assert.equal(l.shared.poolAutoRoutine.dayIndex,day);
  if(id!==hid){
   assert.equal(p.shared.householdBills.activatedDayIndex,day-1);
   assert.deepEqual(l.shared.householdBills,p.shared.householdBills);
   const person=l.selectedId,a=l.people[person].actor,b=p.people[person].actor;
   assert.equal(a.action?.id,b.action.id);assert.equal(a.action.targetInstanceId,b.action.targetInstanceId);
   assert.equal(a.action.automatic,false);
   assert.ok(a.action.phase!==b.action.phase||a.action.elapsed!==b.action.elapsed||JSON.stringify(a.position)!==JSON.stringify(b.position));
   assert.deepEqual(l.shared.actionQueues,p.shared.actionQueues);
  }
 }
 for(const key of ['calendar','socialGraph','artMarket'])assert.deepEqual(next.systems[key],old.systems[key]);
 assert.deepEqual(next.registry,old.registry);assert.deepEqual(next.dwellings,old.dwellings);
 const output=ok(prepareCity3CurrentEnvelope(image.bytes,actual.bytes,top)),cold=ok(parseCity3Envelope(output.bytes,top));
 assert.equal(output.changed,true);assert.equal(cold.envelope.meta.generation,meta.generation+2);
 assert.deepEqual(cold.envelope.state,next);assert.deepEqual(cold.layouts,actual.layouts);
 assert.equal(run().bytes,actual.bytes);
 refused(projectCity3CompactCareStep(x.source,JSON.stringify(old),top),'city3-care-step-scope');
 refused(projectCity3CompactCareDayRolloverStep(x.source,actual.bytes,top),'city3-care-step-scope');
 refused(s.prepareCareStep(selected),'city3-care-step-scope');refused(s.prepareCareBatch(selected),'city3-care-step-scope');
 assert.equal(s.state,selected);assert.equal(s.meta,meta);assert.equal(ok(s.exportBound()).text,bytes);
 assert.equal(x.f.storage.getItem('source'),source);assert.equal(x.f.storage.getItem('bound'),bytes);assert.equal(x.f.writes(),writes);
 console.log('WORLD_B2C18_BOUNDARY '+JSON.stringify({before:at,after:next.clock.minutes,date:civil.iso,owners:3,activeManualNeighbors:2,controlledBillsIssued:1,neighborBillsIssued:0,seasonAdvance:1,physicalWrites:0}));
});

async function midnightCompletionFixture(t){
 // Calibrate real native action length; choose the synthetic V1 ingress
 // clock so the final native care tick crosses midnight. No action elapsed
 // override, teleport, changed need or coarse tick. The older bill epoch is
 // a separately authored synthetic native predecessor, not a claim that the
 // compact family actually lived seven simulated days.
 const boundary=BILL_PERIOD_DAYS*1440;
 async function make(at,both){
  const seed=copy(newHousehold('2026-04-20'));seed.minutes=at;
  const root=loadHousehold(seed);setHouseholdAutonomy(root,false);
  advanceSportsWorld(root);progressHouseholdBills(root,at-.3,at);
  const x=await draftResidenceFixture(t,root),s=x.session,reqs=[];
  const selected=[[x.ids[0],'sage-cottage','toilet'],[x.ids[1],'birch-court','sofa']];
  for(const [id,lotId,actionId] of selected.slice(0,both?2:1)){
   const p=ok(s.prepareResidence(s.state,{id,lotId}));ok(s.commitResidence(p.preview,{confirmed:true}));
   reqs.push({address:{householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId},id,actionId});
  }
  const bytes=ok(s.exportBound()).text,read=ok(parseCity3Envelope(bytes,top));
  const neighbors=reqs.map(req=>{
   const {address,id,actionId}=req,before=read.layouts[address.householdId];
   const geometry=ok(createProspectiveResidentialGeometry(top,address.lotId)).geometry;
   const native=createIndependentSoloHousehold(before);
   native.world=ok(restoreCompactResidentialWorld(before.shared.world,geometry)).world;
   assert.equal(enableIndependentIntegratedRuntime(native,{autonomy:false}),true);
   assert.deepEqual(snapshotIndependentHousehold(native),before);
   if(actionId==='toilet'){
    native.householdBills=newHouseholdBills(0);
    progressHouseholdBills(native,at-.3,at);
    assert.equal(native.householdBills.lastIssuedCycle,0);
    assert.equal(native.householdBills.lastReminderCycle,1);
   }
   assert.ok(enqueueAction(native.actionQueues,id,{type:'object',actionId,targetInstanceId:'compact-'+actionId+'-1'}));
   const starts=dispatchAdditionalResidentQueues(native),actor=savedResidentActor(native,id);
   assert.equal(starts.length,1);assert.equal(starts[0].residentId,id);
   assert.equal(actor.action?.id,actionId);assert.equal(actor.action.phase,'walking');
   return {...req,native,actor};
  });
  return {x,s,bytes,read,neighbors};
 }
 const calibration=await make(boundary-120-.15,false);
 const sample=calibration.neighbors[0];let steps=0,used=false;
 for(;steps<400&&sample.actor.action;steps++){
  advanceHouseholdRuntime(sample.native,.3);
  if(sample.actor.action?.phase==='using')used=true;
 }
 assert.ok(used&&steps>1&&steps<400);
 assert.equal(sample.actor.action,null);assert.ok(sample.actor.event.endsWith(' — готово'));
 const at=boundary-(steps-.5)*.3,f=await make(at,true),{x,s,bytes,read,neighbors}=f;
 const hid=top.mapping.householdId,selected=s.state,meta=s.meta,source=x.f.storage.getItem('source'),writes=x.f.writes();
 const controlled=nativeFromLayout(read.layouts[hid],top.spatial),owner=captureNativeEffectOwner(controlled,top);
 const [due,notDue]=neighbors;
 const firstSeq=due.native.actionQueues.nextSeq,secondSeq=notDue.native.actionQueues.nextSeq;
 for(let i=1;i<steps;i++){
  advanceHouseholdRuntime(controlled,.3,null,owner);
  for(const n of neighbors)advanceHouseholdRuntime(n.native,.3);
  assert.ok(due.actor.action,'toilet must remain active until calibrated last tick');
 }
 assert.ok(controlled.minutes<boundary&&controlled.minutes+.3>=boundary);
 assert.equal(due.actor.action?.phase,'using');assert.equal(notDue.actor.action?.phase,'using');
 assert.equal(due.native.householdBills.activatedDayIndex,0);
 assert.equal(notDue.native.householdBills.activatedDayIndex,BILL_PERIOD_DAYS-1);
 const layouts={[hid]:snapshotIndependentHousehold(controlled)};
 for(const n of neighbors){
  const layout=snapshotIndependentHousehold(n.native);
  assert.equal(layout.clock.minutes,controlled.minutes);
  layouts[n.address.householdId]=ok(validateCompactOwnerCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout}),{topology:top,address:n.address})).layout;
 }
 const built=ok(projectCityOwnerLayouts(x.source,JSON.stringify(selected),layouts,top));
 const image=ok(prepareCity3CurrentEnvelope(bytes,built.bytes,top));
 const predecessor=ok(parseCity3Envelope(image.bytes,top)),old=predecessor.envelope.state;
 assert.deepEqual(predecessor.layouts,layouts);
 return {x,s,bytes,selected,meta,source,writes,hid,controlled,owner,neighbors,due,notDue,firstSeq,secondSeq,layouts,image,old,steps};
}
test('WORLD-04 B2c.19 native completion and continuing use at midnight issue only the due owner bills',async t=>{
 const {x,s,bytes,selected,meta,source,writes,hid,controlled,owner,neighbors,due,notDue,firstSeq,secondSeq,layouts,image,old,steps}=await midnightCompletionFixture(t);
 const expected={},counts={},billCounts={};
 for(const [id,native,token] of [[hid,controlled,owner],...neighbors.map(n=>[n.address.householdId,n.native,undefined])]){
  const events=advanceHouseholdRuntime(native,.3,null,token);
  expected[id]=snapshotIndependentHousehold(native);counts[id]=events?.length??0;
  billCounts[id]=events.filter(e=>e.type==='bill-issued').length;
 }
 assert.equal(billCounts[hid],1);
 assert.equal(billCounts[due.address.householdId],1);
 assert.equal(billCounts[notDue.address.householdId],0);
 assert.equal(due.actor.action,null);assert.ok(due.actor.event.endsWith(' — готово'));
 assert.equal(due.actor.needs.bladder,100);
 assert.equal(notDue.actor.action?.phase,'using');
 const run=()=>ok(projectCity3CompactCareDayRolloverStep(x.source,JSON.stringify(old),top));
 const result=run(),next=result.state;
 assert.deepEqual(result.layouts,expected);assert.deepEqual(result.summary.eventCounts,counts);
 assert.equal(result.summary.owners,3);assert.equal(next.clock.minutes,old.clock.minutes+.3);
 assert.equal(Math.floor(next.clock.minutes/1440),BILL_PERIOD_DAYS);
 for(const [id,l] of Object.entries(result.layouts)){
  assert.deepEqual(l.shared.shop,layouts[id].shared.shop);
  assert.deepEqual(l.shared.financialHistory,layouts[id].shared.financialHistory);
  assert.equal(l.shared.householdBills.lastIssuedCycle,layouts[id].shared.householdBills.lastIssuedCycle+billCounts[id]);
  assert.equal(l.shared.householdBills.lastPaidCycle,layouts[id].shared.householdBills.lastPaidCycle);
  assert.deepEqual(l.shared.sportsWorld,next.systems.sportsWorld);
 }
 const done=result.layouts[due.address.householdId],ongoing=result.layouts[notDue.address.householdId];
 assert.equal(done.people[due.id].actor.action,null);
 assert.equal(ongoing.people[notDue.id].actor.action.phase,'using');
 assert.ok(ongoing.people[notDue.id].actor.action.elapsed>layouts[notDue.address.householdId].people[notDue.id].actor.action.elapsed);
 assert.equal(done.shared.actionQueues.nextSeq,firstSeq);assert.equal(ongoing.shared.actionQueues.nextSeq,secondSeq);
 const encoded=ok(prepareCity3CurrentEnvelope(image.bytes,result.bytes,top)),cold=ok(parseCity3Envelope(encoded.bytes,top));
 assert.deepEqual(cold.layouts,result.layouts);assert.deepEqual(cold.envelope.state,next);
 assert.equal(run().bytes,result.bytes);
 // A normal subsequent same-day tick cannot replay the completed toilet
 // or either bill receipt; the original selected session is still untouched.
 const after=ok(projectCity3CompactCareStep(x.source,result.bytes,top));
 assert.equal(after.layouts[due.address.householdId].people[due.id].actor.action,null);
 for(const id of Object.keys(result.layouts)){
  assert.deepEqual(after.layouts[id].shared.householdBills,result.layouts[id].shared.householdBills);
  assert.deepEqual(after.layouts[id].shared.financialHistory,result.layouts[id].shared.financialHistory);
 }
 assert.equal(s.state,selected);assert.equal(s.meta,meta);assert.equal(ok(s.exportBound()).text,bytes);
 assert.equal(x.f.storage.getItem('source'),source);assert.equal(x.f.storage.getItem('bound'),bytes);assert.equal(x.f.writes(),writes);
 console.log('WORLD_B2C19_COMPLETION '+JSON.stringify({calibratedSteps:steps,before:old.clock.minutes,after:next.clock.minutes,owners:3,completedManualNeighbors:1,continuingManualNeighbors:1,controlledBillsIssued:1,establishedNeighborBillsIssued:1,newNeighborBillsIssued:0,physicalWrites:0,syntheticBillEpoch:true}));
});

test('WORLD-04 B2c.20 exact durable midnight rollover is a distinct atomic command with cold inverse and fault recovery',async t=>{
 const f=await midnightCompletionFixture(t),initial=f.image.bytes,origin=f.old;
 const projected=ok(projectCity3CompactCareDayRolloverStep(f.x.source,JSON.stringify(origin),top));
 const expected=ok(prepareCity3CurrentEnvelope(initial,projected.bytes,top));
 const pure=ok(prepareCity3CompactCareDayRolloverStep(initial,top));
 assert.equal(pure.bytes,expected.bytes);assert.deepEqual(pure.summary,projected.summary);
 const dueId=f.due.address.householdId,newId=f.notDue.address.householdId;
 for(const id of Object.keys(projected.layouts)){
  const a=f.layouts[id],b=projected.layouts[id],delta=id===newId?0:1;
  assert.equal(b.shared.householdBills.lastIssuedCycle,a.shared.householdBills.lastIssuedCycle+delta);
  assert.deepEqual(b.shared.financialHistory,a.shared.financialHistory);
  assert.deepEqual(b.shared.shop,a.shared.shop);
 }
 assert.equal(projected.layouts[dueId].people[f.due.id].actor.action,null);
 assert.equal(projected.layouts[newId].people[f.notDue.id].actor.action.phase,'using');
 async function openFixture(bytes=initial){
  const storage=memory({source:f.source,bound:bytes}),grant=await acquireSaveLease(lockProvider(),BOUND_KEY);
  assert.equal(grant.status,'held');const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
  const options={...top,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease};
  const open=()=>openCity3StorageSession(storage,options),session=open();
  assert.equal(session.status,'ready',session.reason);storage.arm();
  return {storage,options,open,session,lease};
 }
 const x=await openFixture(),s=x.session,old=s.state,meta=s.meta;
 refused(s.prepareCareStep(old),'city3-care-step-scope');
 refused(s.prepareCareBatch(old),'city3-care-step-scope');
 refused(s.prepareCareDayRollover(copy(old)),'stale-city3-state');
 refused(s.prepareCareDayRollover(old,.6),'city3-care-step-request');
 const cancelled=ok(s.prepareCareDayRollover(old));
 assert.equal(s.cancelCareDayRollover(cancelled.preview),true);
 refused(s.commitCareDayRollover(cancelled.preview),'invalid-city3-command-preview');
 const p=ok(s.prepareCareDayRollover(old)),stale=ok(s.prepareCareDayRollover(old));
 assert.equal(p.changed,true);assert.deepEqual(p.summary,projected.summary);
 assert.equal(p.bytes,undefined);assert.equal(p.layouts,undefined);
 refused(s.commitCareStep(p.preview),'invalid-city3-command-preview');
 refused(s.commitCareBatch(p.preview),'invalid-city3-command-preview');
 refused(s.commitEconomy(p.preview),'invalid-city3-command-preview');
 refused(s.commitCareDayRollover({...p.preview}),'invalid-city3-command-preview');
 refused(s.commitCareDayRollover(p.preview,{}),'city3-care-step-request');
 assert.equal(s.cancelCareStep(p.preview),false);assert.equal(s.cancelCareBatch(p.preview),false);
 assert.equal(s.state,old);assert.equal(s.meta,meta);
 assert.equal(x.storage.boundWrites(),0);assert.equal(ok(s.exportBound()).text,initial);
 let nested,nestedCommit;
 x.storage.onWrite(()=>{nested=s.prepareCareDayRollover(old);nestedCommit=s.commitCareDayRollover(stale.preview);});
 const committed=ok(s.commitCareDayRollover(p.preview));
 refused(nested,'city3-session-busy');refused(nestedCommit,'city3-session-busy');
 assert.equal(committed.writeState,'confirmed');assert.equal(committed.changed,true);
 assert.deepEqual(committed.summary,projected.summary);
 assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);
 assert.equal(x.storage.pair().bound,expected.bytes);
 assert.equal(s.meta.generation,meta.generation+1);assert.deepEqual(s.state,projected.state);
 refused(s.commitCareDayRollover(p.preview),'invalid-city3-command-preview');
 refused(s.commitCareDayRollover(stale.preview),'stale-city3-command-preview');
 refused(s.prepareCareDayRollover(old),'stale-city3-state');
 refused(s.prepareCareDayRollover(s.state),'city3-care-step-scope');
 assert.equal(x.storage.boundWrites(),1);assert.equal(s.retire(),true);
 x.storage.clear();
 const cold=x.open();assert.equal(cold.status,'ready',cold.reason);
 assert.deepEqual(cold.state,projected.state);assert.equal(cold.meta.generation,meta.generation+1);
 assert.deepEqual(ok(parseCity3Envelope(ok(cold.exportBound()).text,top)).layouts,projected.layouts);
 const follow=ok(cold.prepareCareStep(cold.state));ok(cold.commitCareStep(follow.preview));
 const subsequent=ok(parseCity3Envelope(x.storage.pair().bound,top));
 assert.equal(subsequent.layouts[dueId].people[f.due.id].actor.action,null);
 for(const id of Object.keys(projected.layouts)){
  assert.deepEqual(subsequent.layouts[id].shared.householdBills,projected.layouts[id].shared.householdBills);
  assert.deepEqual(subsequent.layouts[id].shared.financialHistory,projected.layouts[id].shared.financialHistory);
 }
 assert.equal(x.storage.boundWrites(),2);assert.equal(x.storage.sourceWrites(),0);
 // A paused boundary cannot issue a rollover preview or write.
 const paused=copy(f.layouts);
 for(const l of Object.values(paused)){
  l.clock.paused=true;
  for(const [id,link] of Object.entries(l.linksByResident))
   if(link.dwellingId===l.activeDwellingId)l.runtimeClockByResident[id].paused=true;
 }
 const stop=ok(prepareCity3CurrentEnvelope(initial,ok(projectCityOwnerLayouts(f.x.source,JSON.stringify(origin),paused,top)).bytes,top));
 const y=await openFixture(stop.bytes),ys=y.session,yst=ys.state;
 refused(ys.prepareCareDayRollover(yst),'city3-care-step-scope');
 assert.equal(ys.state,yst);assert.equal(y.storage.boundWrites(),0);assert.equal(y.storage.pair().bound,stop.bytes);
 // Actual writer fault paths: quota unchanged, write-then-throw uncertain,
 // explicit recovery of exact selected image, never retry the transition.
 const z=await openFixture(),zs=z.session,zold=zs.state;
 const quotaToken=ok(zs.prepareCareDayRollover(zold));z.storage.arm('quota');
 const quota=zs.commitCareDayRollover(quotaToken.preview);refused(quota,'quota');assert.equal(quota.writeState,'unchanged');
 assert.equal(zs.state,zold);assert.equal(zs.verify(),true);assert.equal(z.storage.pair().bound,initial);
 refused(zs.commitCareDayRollover(quotaToken.preview),'invalid-city3-command-preview');
 z.storage.arm('after-throw');
 const q=ok(zs.prepareCareDayRollover(zold)),fault=zs.commitCareDayRollover(q.preview);
 refused(fault,'uncertain-write');assert.equal(fault.writeState,'uncertain');
 assert.equal(zs.state,zold);assert.equal(zs.locked,true);assert.equal(z.storage.boundWrites(),1);
 assert.equal(z.storage.pair().bound,expected.bytes);assert.equal(z.storage.sourceWrites(),0);
 const captured=ok(captureCity3Recovery(z.storage,{...z.options,witness:fault.witness}));
 assert.equal(ok(exportRecoveryBranch(captured.capture,'bound-0')).text,expected.bytes);
 const receipt=ok(recordRecoveryExport(captured.capture)).receipt;
 const recovery=ok(previewCity3RecoveryRestore(z.storage,{...z.options,exportReceipt:receipt,branchId:'bound-0'})).preview;
 refused(commitCity3RecoveryRestore(recovery),'export-confirmation-required');
 ok(commitCity3RecoveryRestore(recovery,{savedExportConfirmed:true}));
 const reopened=z.open();assert.equal(reopened.status,'ready',reopened.reason);
 assert.deepEqual(reopened.state,projected.state);assert.equal(reopened.meta.generation,meta.generation+1);
 refused(reopened.prepareCareDayRollover(reopened.state),'city3-care-step-scope');
 assert.equal(z.storage.pair().source,f.source);assert.equal(z.storage.sourceWrites(),0);
 // Stale storage and retired lease cannot adopt the prepared image.
 const a=await openFixture(),ap=ok(a.session.prepareCareDayRollover(a.session.state));
 a.storage.values.set(BOUND_KEY,expected.bytes);
 refused(a.session.commitCareDayRollover(ap.preview),'stale-predecessor');
 assert.equal(a.storage.boundWrites(),0);assert.equal(a.storage.pair().bound,expected.bytes);
 const b=await openFixture(),bp=ok(b.session.prepareCareDayRollover(b.session.state));
 releaseSaveLease(b.lease);
 refused(b.session.commitCareDayRollover(bp.preview),'stale-city3-session');
 assert.equal(b.storage.boundWrites(),0);assert.equal(b.storage.pair().bound,initial);
 console.log('WORLD_B2C20_DURABLE '+JSON.stringify({owners:3,steps:1,generationDelta:1,rolloverWrites:1,followingSameDayWrites:1,
  completedManualNeighbors:1,controlledBillsIssued:1,establishedNeighborBillsIssued:1,newNeighborBillsIssued:0,
  wrongScopeWrites:0,staleWrites:0,quotaUnchanged:true,uncertainExactImage:true,recoveredWithoutReplay:true,sourceWrites:0}));
});


test('WORLD-04 B2c.21 durable midnight and same-day batches retain exact native continuity through repeated cold reopen',async t=>{
 // A command-chain integration witness, not a scheduler: seven exact native
 // .30 steps, with a durable/cold boundary after 1, 4 and 7 steps. The
 // separately restored owner roots below are only the independent oracle.
 const f=await midnightCompletionFixture(t),initial=f.image.bytes;
 const storage=memory({source:f.source,bound:initial});
 const grant=await acquireSaveLease(lockProvider(),BOUND_KEY);
 assert.equal(grant.status,'held');const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
 const options={...top,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease};
 const open=()=>{
  const s=openCity3StorageSession(storage,options);assert.equal(s.status,'ready',s.reason);return s;
 };
 let session=open();storage.arm();
 const startGeneration=session.meta.generation,origin=session.state;
 const references=[[f.hid,f.controlled,f.owner],...f.neighbors.map(n=>[n.address.householdId,n.native,undefined])];
 const dueId=f.due.address.householdId,newId=f.notDue.address.householdId;
 let totalSteps=0,totalBills=0,retiredPreview,retiredSession,firstBills;
 for(const [index,steps] of [1,3,3].entries()){
  const before=session.state,bytes=ok(session.exportBound()).text;
  const prepare=index===0?'prepareCareDayRollover':'prepareCareBatch';
  const commit=index===0?'commitCareDayRollover':'commitCareBatch';
  const generation=session.meta.generation,writes=storage.boundWrites();
  if(index===0){
   refused(session.prepareCareBatch(before),'city3-care-step-scope');
   retiredPreview=ok(session.prepareCareDayRollover(before)).preview;retiredSession=session;
  }
  if(index===1){
   // Cancellation discards detached work, including any completion progress.
   const cancelled=ok(session.prepareCareBatch(before));
   assert.equal(session.cancelCareBatch(cancelled.preview),true);
   refused(session.commitCareBatch(cancelled.preview),'invalid-city3-command-preview');
   assert.equal(session.state,before);assert.equal(storage.pair().bound,bytes);
   assert.equal(storage.boundWrites(),writes);
  }
  const prepared=ok(session[prepare](before));
  assert.equal(prepared.summary.steps,steps);assert.equal(prepared.summary.owners,3);
  assert.equal(session.state,before);assert.equal(storage.boundWrites(),writes);
  const expected={},counts={},bills={};
  for(const [id,native,owner] of references){
   counts[id]=0;bills[id]=0;
   for(let i=0;i<steps;i++){
    const events=advanceHouseholdRuntime(native,.3,null,owner);
    counts[id]+=events.length;bills[id]+=events.filter(e=>e.type==='bill-issued').length;
   }
   expected[id]=snapshotIndependentHousehold(native);
  }
  assert.equal(bills[f.hid],index===0?1:0);
  assert.equal(bills[dueId],index===0?1:0);assert.equal(bills[newId],0);
  totalBills+=Object.values(bills).reduce((a,b)=>a+b,0);
  assert.deepEqual(prepared.summary.eventCounts,counts);
  const stateImage=ok(projectCityOwnerLayouts(f.x.source,JSON.stringify(before),expected,top));
  const expectedImage=ok(prepareCity3CurrentEnvelope(bytes,stateImage.bytes,top));
  const committed=ok(session[commit](prepared.preview));
  totalSteps+=steps;
  assert.equal(committed.writeState,'confirmed');assert.equal(committed.changed,true);
  assert.deepEqual(committed.summary,prepared.summary);
  assert.equal(storage.boundWrites(),writes+1);assert.equal(storage.sourceWrites(),0);
  assert.equal(session.meta.generation,generation+1);
  assert.equal(storage.pair().bound,expectedImage.bytes);
  const coldImage=ok(parseCity3Envelope(storage.pair().bound,top));
  assert.deepEqual(coldImage.layouts,expected);assert.deepEqual(session.state,stateImage.state);
  for(const [id,p] of Object.entries(origin.people))if(p.clock.kind==='frozen'){
   assert.deepEqual(session.state.people[id],p);
   for(const [table,rows] of Object.entries(origin.personRows))
    assert.deepEqual(session.state.personRows[table]?.[id],rows[id]);
  }
  assert.equal(expected[dueId].people[f.due.id].actor.action,null);
  assert.equal(expected[newId].people[f.notDue.id].actor.action.phase,'using');
  if(index===0)firstBills=Object.fromEntries(Object.entries(expected).map(([id,l])=>[id,copy(l.shared.householdBills)]));
  for(const [id,l] of Object.entries(expected)){
   assert.deepEqual(l.shared.householdBills,firstBills[id]);
   assert.deepEqual(l.shared.financialHistory,f.layouts[id].shared.financialHistory);
   assert.deepEqual(l.shared.shop,f.layouts[id].shared.shop);
  }
  assert.equal(session.retire(),true);
  // Reopening never advances the clock, reissues bills, finishes another
  // action or rewrites storage. Old brands cannot cross a session boundary.
  const saved=storage.pair().bound,prior=session;session=open();
  assert.equal(storage.pair().bound,saved);assert.equal(storage.boundWrites(),writes+1);
  assert.deepEqual(session.state,coldImage.envelope.state);
  assert.equal(session.meta.generation,startGeneration+index+1);
  refused(session.commitCareDayRollover(retiredPreview),'invalid-city3-command-preview');
  // The first retired attempt consumes the brand before checking freshness;
  // every later attempt is therefore invalid, still with zero writes.
  refused(retiredSession.commitCareDayRollover(retiredPreview),index===0?'stale-city3-session':'invalid-city3-command-preview');
  refused(prior[commit](prepared.preview),'invalid-city3-command-preview');
  refused(session.prepareCareDayRollover(session.state),'city3-care-step-scope');
  assert.equal(storage.boundWrites(),writes+1);
 }
 assert.equal(totalSteps,7);assert.equal(totalBills,2);
 assert.equal(storage.boundWrites(),3);assert.equal(storage.sourceWrites(),0);
 assert.equal(storage.pair().source,f.source);assert.equal(session.meta.generation,startGeneration+3);
 assert.equal(session.state.clock.minutes,f.controlled.minutes);
 assert.equal(f.x.f.storage.getItem('source'),f.source);
 assert.equal(f.x.f.storage.getItem('bound'),f.bytes);assert.equal(f.x.f.writes(),f.writes);
 console.log('WORLD_B2C21_CONTINUITY '+JSON.stringify({owners:3,nativeSteps:totalSteps,commits:3,coldReopens:3,
  generationDelta:3,boundWrites:3,sourceWrites:0,billReceipts:totalBills,completedManualNeighbors:1,
  canceledWrites:0,retiredPreviewWrites:0,exactNativeBoundaries:3,syntheticBillEpoch:true}));
});
