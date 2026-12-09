import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {applySocialEvent,markAcquainted} from '../src/social-graph.js';
import {openIndependentStorageSession,restoreIndependentCheckpointBytes,prepareIndependentCheckpointWrite} from '../src/independent-migration-stage.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,acquireSaveLease,releaseSaveLease} from '../src/city/persistence-session.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {prepareCityOwnerMigration,verifyCityOwnerMigration,assembleCityOwnerState,restoreCityOwnerState} from '../src/city/city3-owner-state.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {fourResidentFixture} from './world-03-four-fixture.mjs';
import {proposeCharacterCreation} from '../src/character-library.js';
import {createProfile} from '../src/trait-catalog.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {catalogSnapshot,createCityCatalog} from '../src/city/catalog.js';
const copy=x=>JSON.parse(JSON.stringify(x));
import {settleReputationReports} from '../src/reputation.js';
const ok=r=>{assert.equal(r?.ok,true,r?.reason);return r;};
const top=ok(createNeighborhoodTopology());
async function source(t,initial=newHousehold('2026-11-21')){
 const root=loadHousehold(JSON.parse(JSON.stringify(initial)));setHouseholdAutonomy(root,false);
 const values=new Map([['source',JSON.stringify(root)]]),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const lease=(await acquireSaveLease({request:(_n,_o,f)=>f({name:'bound'})},'bound')).lease;t.after(()=>releaseSaveLease(lease));
 const s=openIndependentStorageSession(storage,'source','bound');assert.equal(s.status,'ready');
 const capture=ok(captureCityMigration(storage,{...top,sourceKey:'source',key:'bound',lease,expectedRuntimeRoot:s.root}));
 ok(commitCityMigration(ok(prepareCityMigration(capture.capture)).proposal,{expectedRuntimeRoot:s.root}));
 const session=openIndependentStorageSession(storage,'source','bound',{...top,lease});assert.equal(session.status,'ready',session.reason);
 return {session,storage};
}
test('WORLD-04 S2 actual native directional reputation survives City3 owner partition and exact inverse',async t=>{
 const {session:s,storage}=await source(t),r=s.root;
 const receipt=applySocialEvent(r.socialGraph,{type:'gift.accepted',actorId:'alex',targetId:'mira',at:r.minutes});assert.ok(receipt);
 assert.ok(r.socialGraph.reputation);ok(s.write());const before=snapshotIndependentHousehold(r),bytes=storage.getItem('bound');
 const migration=ok(prepareCityOwnerMigration(bytes,top)),inverse=ok(verifyCityOwnerMigration(bytes,migration.bytes,top));
 assert.deepEqual(inverse.layout,before);
 assert.deepEqual(migration.state.systems.socialGraph.reputation,before.shared.socialGraph.reputation);
 assert.ok(migration.state.systems.socialGraph.reputation.byPair[JSON.stringify(['mira','alex'])]);
 assert.equal(migration.state.systems.socialGraph.reputation.byPair[JSON.stringify(['alex','mira'])],undefined);
});

// Reuse the qualified synthetic-only B preparation recipe; no real user data.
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
function syntheticNeighborRoot(address){
 const four=fourResidentFixture(),created=ok(proposeCharacterCreation(four.root,{
  identity:{firstName:'Waiting',lastName:'Fixture',lifeStage:'adult'},
  personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
  appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
 assert.deepEqual(four.extras,['resident_3','resident_4']);assert.equal(created.id,'resident_5');
 const raw=JSON.stringify(created.root),map=new Map([['source',raw]]);
 const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>{assert.equal(k,'candidate');map.set(k,v);}};
 const session=openIndependentStorageSession(store,'source','candidate');assert.equal(session.status,'ready',session.reason);ok(session.write());
 const receipt=applySocialEvent(session.root.socialGraph,{type:'gift.accepted',actorId:'resident_3',targetId:'resident_4',at:session.root.minutes});assert.ok(receipt);ok(session.write());
 for(const id of ['alex','mira','resident_4'])ok(session.residence({type:'move-out',id,confirmed:true}));
 const root=cleanSyntheticB(session.root,address);
 assert.equal(map.get('source'),raw);return root;
}

test('WORLD-04 S2 optional reputation follows its actual historical neighbor owner rather than controlled household',async t=>{
 const {storage}=await source(t),bytes=storage.getItem('bound');
 const address={householdId:'fixture-house-b',dwellingId:'fixture-dwelling-b',lotId:'fixture-lot-b'};
 const raw=copy(ok(catalogSnapshot(top.catalog)).value),home=raw.lots.find(l=>l.id===top.mapping.lotId);raw.revision++;
 raw.lots.push({...copy(home),id:address.lotId,addressKey:address.lotId,manifestId:'fixture-native-lot',transform:{...home.transform,x:80}});
 const catalog=ok(createCityCatalog(raw)).catalog,b=syntheticNeighborRoot(address),layout=snapshotIndependentHousehold(b);
 const before=JSON.stringify(layout),image=ok(assembleCityOwnerState(bytes,top,{catalog,neighbors:[{address,bytes:ok(prepareIndependentCheckpointWrite(b)).bytes}]}));
 const cold=ok(restoreCityOwnerState(bytes,image.bytes,top,catalog));
 assert.deepEqual(cold.layouts[address.householdId],layout);assert.equal(JSON.stringify(layout),before);
 assert.equal(cold.layouts[top.mapping.householdId].shared.socialGraph.reputation,undefined);
 assert.deepEqual(image.state.systems.socialGraph.reputation,layout.shared.socialGraph.reputation);
});


test('WORLD-04 S2 native indirect reputation tuples and annotations retain exact identity and direction',async t=>{
 const {session:s,storage}=await source(t,fourResidentFixture().root),r=s.root,g=r.socialGraph;
 const origin=applySocialEvent(g,{type:'gift.accepted',actorId:'alex',targetId:'resident_3',at:r.minutes});assert.ok(origin);
 markAcquainted(g,'resident_4','alex',r.minutes);
 const delivery=applySocialEvent(g,{type:'conversation.talk',actorId:'resident_3',targetId:'resident_4',at:r.minutes});assert.ok(delivery);
 assert.equal(settleReputationReports(g,delivery,[{id:'gossip.rep.alex.'+origin.seq+'.gift.accepted',accepted:true}]),true);
 ok(s.write());const before=snapshotIndependentHousehold(r),bytes=storage.getItem('bound');
 const image=ok(prepareCityOwnerMigration(bytes,top)),inverse=ok(verifyCityOwnerMigration(bytes,image.bytes,top));
 assert.deepEqual(inverse.layout,before);
 const row=image.state.systems.socialGraph.reputation.byPair[JSON.stringify(['resident_4','alex'])][0];
 assert.equal(row.length,7);assert.equal(row[0],origin.seq);assert.equal(row[5],delivery.seq);
 assert.deepEqual(image.state.systems.socialGraph.reputation,before.shared.socialGraph.reputation);
 const changed=copy(image.state);delete changed.systems.socialGraph.reputation;
 assert.equal(verifyCityOwnerMigration(bytes,JSON.stringify(changed),top).ok,false,'negative source equivalence detects omitted optional field');
});

test('WORLD-04 S2 absent reputation remains absent and invalid direction is not normalized into a valid migration',async t=>{
 const {session:s,storage}=await source(t),plain=ok(prepareCityOwnerMigration(storage.getItem('bound'),top));
 assert.equal(Object.hasOwn(plain.state.systems.socialGraph,'reputation'),false);
 applySocialEvent(s.root.socialGraph,{type:'gift.accepted',actorId:'alex',targetId:'mira',at:s.root.minutes});ok(s.write());
 const bytes=storage.getItem('bound'),image=ok(prepareCityOwnerMigration(bytes,top)),bad=copy(image.state);
 const rows=bad.systems.socialGraph.reputation.byPair;rows[JSON.stringify(['alex','mira'])]=rows[JSON.stringify(['mira','alex'])];delete rows[JSON.stringify(['mira','alex'])];
 assert.equal(verifyCityOwnerMigration(bytes,JSON.stringify(bad),top).ok,false);
});
