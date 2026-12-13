import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,prepareCity3InitialMigration,commitCity3InitialMigration,acquireSaveLease,releaseSaveLease,openCity3StorageSession} from '../src/city/persistence-session.js';
import {applySocialEvent,markAcquainted} from '../src/social-graph.js';
import {settleReputationReports} from '../src/reputation.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {residentHistoryIds} from '../src/resident-history-ids.js';
import {createPopulationDirectory} from '../src/population-directory.js';
import {parseCity3Envelope} from '../src/city/city3-envelope.js';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';
import {copy,ok,hash,topology} from './world-04-social-lineage-fixture.mjs';

// Genuine synthetic profile/admission/move-out/migration/residence preparation.
// Graph API gifts/report are structural native facts, NOT inventory transfer or
// physical conversation. No simulation tick, actor copy or completed LS fact.
export async function reputationTransportFixture(t,packet={stages:[],operations:[]}){
 let storage=null;
 const remember=(stage,session)=>{
  try{packet.stages.push({stage,layout:snapshotIndependentHousehold(session.root)});}
  catch(e){packet.stages.push({stage,snapshotError:e.message});}
 };
 const accepted=(stage,result,session)=>{
  packet.operations.push({stage,ok:result?.ok,reason:result?.reason??null,writeState:result?.writeState??null});
  if(storage)packet.lastPair=storage.pair();
  if(session)remember(stage,session);return ok(result);
 };
 let root=loadHousehold(copy(newHousehold('2026-11-23')));setHouseholdAutonomy(root,false);
 packet.createdSources=[JSON.stringify(root)];
 const ids=[];
 for(let i=0;i<3;i++){
  const made=accepted('create-'+i,proposeCharacterCreation(root,{
   identity:{firstName:'Reputation'+i,lastName:'Fixture',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'home',
   appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}
  },loadHousehold));root=made.root;ids.push(made.id);packet.createdSources.push(JSON.stringify(root));
 }
 packet.source=JSON.stringify(root);packet.ids=ids;assert.deepEqual(ids,['resident_3','resident_4','resident_5']);
 const source=packet.source;storage=memory({source,bound:null});
 const grant=await acquireSaveLease(lockProvider(),BOUND_KEY);assert.equal(grant.status,'held');const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
 const options={...topology,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease};
 const native=openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY);assert.equal(native.status,'ready',native.reason);
 accepted('initial-native-write',native.write(),native);
 accepted('actual-admit-3',native.profile({type:'admit',id:ids[0]}),native);
 root=native.root;packet.admitted=snapshotIndependentHousehold(root);assert.equal(root.socialGraph.nextSeq,1);
 const receipt=(actorId,targetId,type)=>{
  const event={actorId,targetId,type,at:root.minutes},r=applySocialEvent(root.socialGraph,event);
  packet.operations.push({stage:'graph-issue',event,receipt:copy(r)});remember('after-graph-issue',native);assert.ok(r);return r;
 };
 const origin=receipt('alex','mira','gift.accepted');assert.equal(origin.seq,1);
 const acquainted=markAcquainted(root.socialGraph,ids[0],'alex',root.minutes);
 packet.operations.push({stage:'native-acquaint',result:acquainted});remember('after-acquaint',native);assert.equal(acquainted,true);
 const via=receipt('mira',ids[0],'conversation.talk');assert.equal(via.seq,2);
 const reported=settleReputationReports(root.socialGraph,via,[{id:'gossip.rep.alex.'+origin.seq+'.gift.accepted',accepted:true}]);
 packet.operations.push({stage:'native-report-settlement',result:reported});remember('after-report',native);assert.equal(reported,true);
 const reverse=receipt('mira','alex','gift.accepted');assert.equal(reverse.seq,3);
 packet.afterGraph=snapshotIndependentHousehold(root);
 const expected=copy(packet.admitted);expected.shared.socialGraph=copy(packet.afterGraph.shared.socialGraph);
 assert.deepEqual(packet.afterGraph,expected);assert.equal(root.socialGraph.nextSeq,4);
 accepted('persist-native-graph',native.write(),native);
 accepted('actual-move-out-3',native.residence({type:'move-out',id:ids[0],confirmed:true}),native);
 root=native.root;packet.unhoused=snapshotIndependentHousehold(root);packet.nativeHistoryIds=residentHistoryIds(root);
 packet.directory=createPopulationDirectory(root).list();
 assert.equal(packet.directory.find(x=>x.id===ids[0]).status,'unhoused');assert.ok(packet.nativeHistoryIds.includes(ids[0]));
 assert.equal(packet.nativeHistoryIds.includes(ids[1]),false);assert.equal(packet.nativeHistoryIds.includes(ids[2]),false);
 assert.deepEqual(packet.unhoused.shared.socialGraph,packet.afterGraph.shared.socialGraph);
 assert.equal(packet.unhoused.linksByResident[ids[0]].dwellingId,null);
 assert.deepEqual(packet.unhoused.people[ids[0]].identity,packet.admitted.people[ids[0]].identity);
 const capture=accepted('capture-actual-current-native',captureCityMigration(storage,{...options,expectedRuntimeRoot:native.root}));
 accepted('commit-city2',commitCityMigration(accepted('prepare-city2',prepareCityMigration(capture.capture)).proposal,{expectedRuntimeRoot:native.root}));
 const city2=openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY,options);assert.equal(city2.status,'ready',city2.reason);
 packet.selected=storage.pair().bound;packet.selectedLayout=snapshotIndependentHousehold(city2.root);
 const initial=accepted('capture-city3',city2.captureCity3InitialMigration());
 accepted('commit-city3-initial',commitCity3InitialMigration(accepted('prepare-city3-initial',prepareCity3InitialMigration(initial.capture)).proposal,{expectedRuntimeRoot:city2.root}));
 const session=openCity3StorageSession(storage,options);assert.equal(session.status,'ready',session.reason);
 const first=accepted('prepare-real-residence-4',session.prepareResidence(session.state,{id:ids[1],lotId:'sage-cottage'}));
 accepted('commit-real-residence-4',session.commitResidence(first.preview,{confirmed:true}));
 const state=session.state,predecessor=storage.pair().bound;packet.predecessor=predecessor;packet.state=state;
 const address={householdId:first.summary.householdId,dwellingId:first.summary.dwellingId,lotId:'sage-cottage'};
 session.retire();const cold=openCity3StorageSession(storage,options);assert.equal(cold.status,'ready',cold.reason);
 assert.deepEqual(cold.state,state);const parsed=ok(parseCity3Envelope(predecessor,topology));
 packet.layouts=parsed.layouts;packet.address=address;
 assert.equal(parsed.envelope.recovery.bytes,packet.selected);assert.equal(storage.pair().source,source);
 const controlled=copy(packet.selectedLayout);delete controlled.shared.characterLibrary.profilesById[ids[1]];
 assert.deepEqual(parsed.layouts[topology.mapping.householdId],controlled);
 assert.equal(parsed.layouts[address.householdId].shared.socialGraph.nextSeq,1);
 assert.equal(parsed.layouts[address.householdId].shared.socialGraph.reputation,undefined);
 assert.deepEqual(cold.state.registry.characterLibrary.profilesById[ids[2]],JSON.parse(source).characterLibrary.profilesById[ids[2]]);
 packet.seals={sourceHash:hash(source),selectedStateHash:hash(JSON.parse(packet.selected).state),currentStateHash:hash(state),
  originLayoutHash:hash(parsed.layouts[topology.mapping.householdId]),neighborLayoutHash:hash(parsed.layouts[address.householdId])};
 packet.preparationStorage={calls:copy(storage.calls),boundWrites:storage.boundWrites(),sourceWrites:storage.sourceWrites()};
 assert.equal(packet.preparationStorage.boundWrites,7);assert.equal(packet.preparationStorage.sourceWrites,0);
 storage.arm();
 return {source,selected:packet.selected,predecessor,state,layouts:parsed.layouts,address,ids,storage,options,session:cold,packet,
  unchanged(){assert.equal(storage.pair().source,source);assert.equal(storage.pair().bound,predecessor);assert.equal(storage.boundWrites(),0);assert.equal(storage.sourceWrites(),0);assert.deepEqual(cold.state,state);}};
}
