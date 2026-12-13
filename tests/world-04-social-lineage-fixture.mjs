import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {openIndependentStorageSession,validateCompactOwnerCheckpointBytes} from '../src/independent-migration-stage.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,prepareCity3InitialMigration,commitCity3InitialMigration,
 acquireSaveLease,releaseSaveLease,openCity3StorageSession} from '../src/city/persistence-session.js';
import {parseCity3Envelope} from '../src/city/city3-envelope.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {createProspectiveResidentialGeometry,restoreCompactResidentialWorld} from '../src/city/native-lot.js';
import {createIndependentSoloHousehold,snapshotIndependentHousehold} from '../src/resident-registry.js';
import {enableIndependentIntegratedRuntime} from '../src/resident-activity-runtime.js';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';
export const copy=x=>JSON.parse(JSON.stringify(x));
export const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
export const raw=layout=>JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout});
export const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
export const topology=ok(createNeighborhoodTopology());

// Separate genuine zero-CAS City2 source for external import controls. Its
// IDs are disjoint from the compact owners; no demo removal or simulation.
export async function initialLineageSource(t){
 const root=loadHousehold(copy(newHousehold('2026-11-23')));setHouseholdAutonomy(root,false);
 const source=JSON.stringify(root),storage=memory({source,bound:null});
 const grant=await acquireSaveLease(lockProvider(),BOUND_KEY);assert.equal(grant.status,'held');t.after(()=>releaseSaveLease(grant.lease));
 const options={...topology,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease:grant.lease};
 const native=openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY);assert.equal(native.status,'ready',native.reason);
 const capture=ok(captureCityMigration(storage,{...options,expectedRuntimeRoot:native.root}));
 ok(commitCityMigration(ok(prepareCityMigration(capture.capture)).proposal,{expectedRuntimeRoot:native.root}));
 return {source,selected:storage.pair().bound};
}

// Genuine profile/migration/residence commands, ZERO simulation ticks.
// Optional originCounter is explicitly synthetic selected-City2 allocator metadata.
// It does not add receipts/proofs, alter poses/needs or claim evicted history.
export async function citySocialLineageFixture(t,{originCounter=1,startMinutes=480,mixed=false}={},progress=null){
 // Test-only fresh initial clock, before native normalization or profiles.
 // No played-save clock jump; the default480 recipe remains byte-exact.
 assert.ok(startMinutes===480||startMinutes===1421||startMinutes===1439.9);
 const seed=copy(newHousehold('2026-11-23'));seed.minutes=startMinutes;
 let root=loadHousehold(seed);
 setHouseholdAutonomy(root,false);
 const ids=[];
 for(let i=0;i<5;i++){
  const created=ok(proposeCharacterCreation(root,{
   identity:{firstName:'Social'+i,lastName:'Fixture',lifeStage:'adult'},
   personality:createProfile(i===0||i===2?['social.outgoing','habits.neat']:['temperament.calm','habits.neat']),
   aspirationId:'home',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}
  },loadHousehold));
  root=created.root;ids.push(created.id);progress?.({ids:[...ids]});
 }
 assert.deepEqual(ids,['resident_3','resident_4','resident_5','resident_6','resident_7']);
 // Disclosed synthetic allocator-only metadata, never a claim that omitted
 // events occurred. The immutable V1 source intentionally stays at1.
 assert.ok(Number.isSafeInteger(originCounter)&&originCounter>=1&&originCounter<=1e9);
 const original=JSON.stringify(root),storage=memory({source:original,bound:null});
 const grant=await acquireSaveLease(lockProvider(),BOUND_KEY);assert.equal(grant.status,'held');
 if(progress)storage.afterWrite(()=>progress({calls:copy(storage.calls)}));
 const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
 const options={...topology,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease};
 const native=openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY);assert.equal(native.status,'ready',native.reason);
 const capture=ok(captureCityMigration(storage,{...options,expectedRuntimeRoot:native.root}));
 ok(commitCityMigration(ok(prepareCityMigration(capture.capture)).proposal,{expectedRuntimeRoot:native.root}));
 const city2=openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY,options);assert.equal(city2.status,'ready',city2.reason);
 if(originCounter!==1){
  city2.root.socialGraph.nextSeq=originCounter;
  ok(city2.write());
 }
 const selected=storage.pair().bound;
 ok(commitCity3InitialMigration(ok(prepareCity3InitialMigration(ok(city2.captureCity3InitialMigration()).capture)).proposal,{expectedRuntimeRoot:city2.root}));
 const session=openCity3StorageSession(storage,options);assert.equal(session.status,'ready',session.reason);
 const addresses=[];
 const roster=mixed?[['sage-cottage',ids.slice(0,2)],['birch-court',[ids[2]]],['sun-court',[ids[3]]]]:
  [['sage-cottage',ids.slice(0,2)],['birch-court',ids.slice(2,4)]];
 for(const [lotId,pair] of roster){
  const first=ok(session.prepareResidence(session.state,{id:pair[0],lotId}));
  ok(session.commitResidence(first.preview,{confirmed:true}));
  const address={householdId:first.summary.householdId,dwellingId:first.summary.dwellingId,lotId};
  if(pair.length===2){
   const join=ok(session.prepareJoinResidence(session.state,{id:pair[1],lotId}));
   ok(session.commitJoinResidence(join.preview,{confirmed:true}));
  }
  addresses.push(address);
 }
 if(progress)storage.afterWrite(null);
 const state=session.state,predecessor=storage.pair().bound;
 session.retire();const cold=openCity3StorageSession(storage,options);assert.equal(cold.status,'ready',cold.reason);
 assert.deepEqual(cold.state,state);
 const parsed=ok(parseCity3Envelope(predecessor,topology));
 assert.equal(parsed.envelope.recovery.bytes,selected);assert.equal(storage.pair().source,original);
 assert.ok(cold.state.registry.characterLibrary.profilesById[ids[4]]);
 const owners=addresses.map(address=>{
  const layout=parsed.layouts[address.householdId],bytes=raw(layout);
  assert.deepEqual(ok(validateCompactOwnerCheckpointBytes(bytes,{topology,address})).layout,layout);
  assert.deepEqual(Object.keys(layout.people),roster.find(([lot])=>lot===address.lotId)[1]);assert.equal(layout.shared.socialGraph.nextSeq,1);
  assert.equal(Object.keys(layout.shared.world.outdoors.gardens??{}).length,0);
  return {address,layout,bytes,ids:Object.keys(layout.people),inputHash:hash(bytes)};
 });
 const preparationStorage={calls:copy(storage.calls),boundWrites:storage.boundWrites(),sourceWrites:storage.sourceWrites()};
 storage.arm();
 return {owners,ids,predecessor,source:original,selected,cityState:state,storage,options,session:cold,layouts:parsed.layouts,preparationStorage,
  unchanged(){
   assert.equal(storage.pair().source,original);assert.equal(storage.pair().bound,predecessor);
   assert.equal(storage.boundWrites(),0);assert.equal(storage.sourceWrites(),0);
   assert.deepEqual(cold.state,state);
  }
 };
}

// Independent retained native reference starts only from the exact strict
// quiescent M1 layout. It never imports a candidate workset's live root.
export function nativeSocialOracle(fixture){
 const layout=copy(fixture.layout);
 assert.equal(layout.shared.additionalSocial,null);
 const root=createIndependentSoloHousehold(layout);
 const geometry=ok(createProspectiveResidentialGeometry(topology,fixture.address.lotId)).geometry;
 root.world=ok(restoreCompactResidentialWorld(copy(layout.shared.world),geometry)).world;
 enableIndependentIntegratedRuntime(root,{autonomy:false});
 assert.deepEqual(snapshotIndependentHousehold(root),layout);
 return root;
}
