import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {openIndependentStorageSession,prepareCompactDraftResidenceLayout,prepareCompactDraftJoinLayout,qualifyCompactLocalAction,validateCompactOwnerCheckpointBytes} from '../src/independent-migration-stage.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,prepareCity3InitialMigration,commitCity3InitialMigration,acquireSaveLease,releaseSaveLease,openCity3StorageSession,captureCity3Recovery,recordRecoveryExport,previewCity3RecoveryRestore,commitCity3RecoveryRestore,exportRecoveryBranch} from '../src/city/persistence-session.js';
import {parseCity3Envelope,prepareCity3CurrentEnvelope,prepareCity3CompactDraftJoinEnvelope} from '../src/city/city3-envelope.js';
import {projectCity3CompactDraftJoin} from '../src/city/city3-owner-state.js';
import {createProspectiveResidentialGeometry,restoreCompactResidentialWorld,compactNativeLotView} from '../src/city/native-lot.js';
import {detachLoadedV1Household} from '../src/resident-registry.js';
import {isWalkable,findPath} from '../src/navigation.js';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=r=>{assert.equal(r?.ok,true,r?.reason);return r;};
const no=(r,reason)=>{assert.equal(r?.ok,false);if(reason)assert.equal(r.reason,reason);};
const top=ok(createNeighborhoodTopology()),origin=top.mapping.householdId;
const checkpoint=l=>JSON.stringify({kind:'mob-independent-checkpoint',schema:l.schema,layout:l});
async function setup(t,lotId='sage-cottage'){
 let r=loadHousehold(copy(newHousehold('2026-11-23')));setHouseholdAutonomy(r,false);const ids=[];
 for(let i=0;i<5;i++){
  const c=ok(proposeCharacterCreation(r,{identity:{firstName:'Join'+i,lastName:'Fixture',lifeStage:'adult'},
   personality:createProfile(i%2?['social.outgoing','habits.neat']:['temperament.calm','habits.neat']),aspirationId:i%2?'home':'career',
   appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));r=c.root;ids.push(c.id);
 }
 assert.deepEqual(ids,['resident_3','resident_4','resident_5','resident_6','resident_7']);
 const original=JSON.stringify(r),storage=memory({source:original,bound:null});
 const lease=(await acquireSaveLease(lockProvider(),BOUND_KEY)).lease;t.after(()=>releaseSaveLease(lease));
 const options={...top,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease};
 const n=openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY);assert.equal(n.status,'ready',n.reason);
 const cap=ok(captureCityMigration(storage,{...options,expectedRuntimeRoot:n.root}));
 ok(commitCityMigration(ok(prepareCityMigration(cap.capture)).proposal,{expectedRuntimeRoot:n.root}));
 const bound=openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY,options);assert.equal(bound.status,'ready',bound.reason);
 const selected=storage.pair().bound,initial=ok(prepareCity3InitialMigration(ok(bound.captureCity3InitialMigration()).capture));
 ok(commitCity3InitialMigration(initial.proposal,{expectedRuntimeRoot:bound.root}));
 const open=()=>openCity3StorageSession(storage,options),session=open();assert.equal(session.status,'ready',session.reason);
 const p=ok(session.prepareResidence(session.state,{id:ids[0],lotId}));ok(session.commitResidence(p.preview,{confirmed:true}));
 const address={householdId:p.summary.householdId,dwellingId:p.summary.dwellingId,lotId};
 const initialNeeds=copy(session.state.people[ids[0]].actor.needs);
 for(let i=0;i<3;i++)ok(session.commitCareStep(ok(session.prepareCareStep(session.state)).preview));
 assert.notDeepEqual(session.state.people[ids[0]].actor.needs,initialNeeds,'real existing life progressed before joining');
 storage.arm();return {storage,options,open,session,ids,address,selected,original};
}
function read(x){return ok(parseCity3Envelope(x.storage.pair().bound,top));}
function preserve(old,next,target,id){
 assert.deepEqual(next.clock,old.clock);assert.deepEqual(next.control,old.control);assert.deepEqual(next.dwellings,old.dwellings);assert.deepEqual(next.lots,old.lots);
 assert.equal(next.registry.nextResidentSerial,old.registry.nextResidentSerial);assert.deepEqual(next.registry.allocators,old.registry.allocators);
 assert.equal(next.systems.socialGraph.nextSeq,old.systems.socialGraph.nextSeq);
 for(const [who,p] of Object.entries(old.people))assert.deepEqual(next.people[who],p,'existing person '+who);
 for(const [key,rows] of Object.entries(old.personRows))for(const [who,row] of Object.entries(rows))assert.deepEqual(next.personRows[key][who],row,'existing row '+key+'/'+who);
 assert.deepEqual(next.registry.identityHistoryOwner,{...old.registry.identityHistoryOwner,[id]:target});
 assert.equal(Object.hasOwn(next.registry.characterLibrary.profilesById,id),false);
 assert.deepEqual(next.households[target].nativePersonOrder,[...old.households[target].nativePersonOrder,id]);
 for(const key of ['calendar','sportsWorld','artMarket'])assert.deepEqual(next.systems[key],old.systems[key]);
}
function geometry(layout,address){
 const g=ok(createProspectiveResidentialGeometry(top,address.lotId)).geometry,w=ok(restoreCompactResidentialWorld(layout.shared.world,g)).world,view=compactNativeLotView(g,w);
 const poses=Object.values(layout.people).map(p=>p.actor.position),anchor=view.sites.find(s=>s.id==='interior').point;
 for(const p of poses){assert.ok(isWalkable(p.x,p.z,w));assert.ok(findPath(anchor,p,w));}
 for(let i=0;i<poses.length;i++)for(let j=i+1;j<poses.length;j++)assert.ok(Math.hypot(poses[i].x-poses[j].x,poses[i].z-poses[j].z)>=.505,'native peer-clear spawn');
 return poses;
}
test('WORLD-04 M1 actual waiting drafts join compact household to two three and four with exact old-life preservation and cold inverse',async t=>{
 for(const lotId of ['sage-cottage','birch-court']){
  const x=await setup(t,lotId),s=x.session,target=x.address.householdId;let poses=[];
  for(const id of x.ids.slice(1,4)){
   const old=s.state,bytes=x.storage.pair().bound,prior=read(x),profile=old.registry.characterLibrary.profilesById[id],generation=prior.envelope.meta.generation;
   const pure=ok(prepareCity3CompactDraftJoinEnvelope(bytes,{id,lotId},top));assert.equal(x.storage.boundWrites(),s.state.households[target].nativePersonOrder.length-1);
   const p=ok(s.prepareJoinResidence(old,{id,lotId}));assert.equal(s.state,old);assert.equal(x.storage.pair().bound,bytes);
   const count=x.storage.boundWrites();ok(s.commitJoinResidence(p.preview,{confirmed:true}));assert.equal(x.storage.boundWrites(),count+1);
   const after=read(x);assert.deepEqual(after.envelope.state,pure.parsed.envelope.state);assert.equal(after.envelope.meta.generation,generation+1);preserve(old,s.state,target,id);
   const a=copy(prior.layouts[origin]);delete a.shared.characterLibrary.profilesById[id];assert.deepEqual(after.layouts[origin],a);
   const b=after.layouts[target];ok(validateCompactOwnerCheckpointBytes(checkpoint(b),{topology:top,address:x.address}));
   assert.deepEqual(b.people[id].identity,profile.identity);assert.deepEqual(b.people[id].visual.appearance,profile.appearance);assert.deepEqual(b.people[id].actor.personality,profile.personality);
   assert.equal(b.shared.lifeAspirations.byResident[id].definitionId,profile.aspirationId);
   assert.equal(b.linksByResident[id].familyId,prior.layouts[target].linksByResident[prior.layouts[target].selectedId].familyId);
   assert.deepEqual(b.shared.world,prior.layouts[target].shared.world);assert.deepEqual(b.shared.shop,prior.layouts[target].shared.shop);assert.deepEqual(b.shared.kitchen,prior.layouts[target].shared.kitchen);assert.deepEqual(b.shared.financialHistory,prior.layouts[target].shared.financialHistory);
   poses=geometry(b,x.address);assert.equal(poses.length,p.summary.residents);
   assert.equal(after.envelope.recovery.bytes,x.selected);assert.equal(x.storage.pair().source,x.original);assert.equal(x.storage.sourceWrites(),0);
   no(prepareCity3CurrentEnvelope(bytes,JSON.stringify(s.state),top));no(s.prepareCareStep(s.state));
  }
  const old=s.state,raw=x.storage.pair().bound,writes=x.storage.boundWrites();no(s.prepareJoinResidence(old,{id:x.ids[4],lotId}));assert.equal(s.state,old);assert.equal(x.storage.pair().bound,raw);assert.equal(x.storage.boundWrites(),writes);
  assert.ok(old.registry.characterLibrary.profilesById[x.ids[4]]);s.retire();const cold=x.open();assert.equal(cold.status,'ready',cold.reason);assert.deepEqual(cold.state,old);
  console.log('WORLD_M1_CAPACITY '+JSON.stringify({lotId,residents:4,poses,sourceUnchanged:true,globalGraphNext:old.systems.socialGraph.nextSeq,coldExact:true}));
 }
});
test('WORLD-04 M1 distinct join command refuses copied stale foreign and cross-kind previews without changing source draft',async t=>{
 const x=await setup(t),s=x.session,old=s.state,cmd={id:x.ids[1],lotId:x.address.lotId},bytes=x.storage.pair().bound;
 for(const bad of [{...cmd,extra:true},{...cmd,id:'alex'},{...cmd,id:x.ids[0]},{...cmd,id:'resident_999'},{...cmd,lotId:top.mapping.lotId},{...cmd,lotId:'sun-court'}])no(s.prepareJoinResidence(old,bad));
 no(s.prepareJoinResidence(copy(old),cmd),'stale-city3-state');no(s.prepareResidence(old,{id:x.ids[1],lotId:x.address.lotId}));
 const p=ok(s.prepareJoinResidence(old,cmd));no(s.commitJoinResidence(p.preview),'confirmation-required');no(s.commitResidence(p.preview,{confirmed:true}));assert.equal(s.cancelResidence(p.preview),false);
 assert.equal(s.cancelJoinResidence(p.preview),true);no(s.commitJoinResidence(p.preview,{confirmed:true}));
 assert.equal(x.storage.pair().bound,bytes);assert.equal(x.storage.boundWrites(),0);assert.ok(s.state.registry.characterLibrary.profilesById[cmd.id]);
 const join=ok(s.prepareJoinResidence(old,cmd)),other=ok(s.prepareResidence(old,{id:x.ids[2],lotId:'sun-court'}));
 no(s.commitJoinResidence(other.preview,{confirmed:true}));assert.ok(s.cancelResidence(other.preview));
 ok(s.commitJoinResidence(join.preview,{confirmed:true}));no(s.prepareJoinResidence(old,{id:x.ids[2],lotId:x.address.lotId}),'stale-city3-state');no(s.prepareJoinResidence(s.state,cmd));
 assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);
});
test('WORLD-04 M1 quota and actual post-write ambiguity preserve both owner timelines and recover without repeated admission',async t=>{
 const x=await setup(t),s=x.session,old=s.state,cmd={id:x.ids[1],lotId:x.address.lotId},bytes=x.storage.pair().bound;
 const p=ok(s.prepareJoinResidence(old,cmd));x.storage.arm('quota');no(s.commitJoinResidence(p.preview,{confirmed:true}),'quota');
 assert.equal(s.state,old);assert.equal(x.storage.pair().bound,bytes);assert.equal(s.verify(),true);assert.ok(old.registry.characterLibrary.profilesById[cmd.id]);
 x.storage.arm();ok(s.commitJoinResidence(ok(s.prepareJoinResidence(old,cmd)).preview,{confirmed:true}));assert.equal(x.storage.boundWrites(),1);
 const prior=s.state,second={id:x.ids[2],lotId:x.address.lotId},expected=ok(prepareCity3CompactDraftJoinEnvelope(x.storage.pair().bound,second,top)),preview=ok(s.prepareJoinResidence(prior,second));
 x.storage.arm('after-throw');let nested=null;x.storage.onWrite(()=>{nested=s.prepareJoinResidence(prior,second);});
 const failed=s.commitJoinResidence(preview.preview,{confirmed:true});no(failed,'uncertain-write');no(nested,'city3-session-busy');
 assert.equal(s.state,prior);assert.equal(s.locked,true);assert.equal(x.storage.pair().bound,expected.bytes);assert.equal(x.open().reason,'city3-recovery-required');
 x.storage.clear();const capture=ok(captureCity3Recovery(x.storage,{...x.options,witness:failed.witness}));
 assert.equal(ok(exportRecoveryBranch(capture.capture,'bound-0')).text,expected.bytes);
 const receipt=ok(recordRecoveryExport(capture.capture)).receipt,restore=ok(previewCity3RecoveryRestore(x.storage,{...x.options,exportReceipt:receipt,branchId:'bound-0'})).preview;
 ok(commitCity3RecoveryRestore(restore,{savedExportConfirmed:true}));const cold=x.open();assert.equal(cold.status,'ready',cold.reason);assert.deepEqual(cold.state,expected.parsed.envelope.state);
 no(cold.prepareJoinResidence(cold.state,second));assert.equal(x.storage.pair().source,x.original);assert.equal(x.storage.sourceWrites(),0);
 console.log('WORLD_M1_ATOMIC '+JSON.stringify({quotaUnchanged:true,confirmedWrites:1,uncertainExactImage:true,recoveredNoReplay:true,sourceWrites:0}));
});
test('WORLD-04 M1 native completed care life is preserved while live care lease drift and stale predecessor refuse before writing',async t=>{
 const x=await setup(t),before=read(x),b=before.layouts[x.address.householdId],raw=checkpoint(b),profile=x.session.state.registry.characterLibrary.profilesById[x.ids[1]],nextResidentSerial=x.session.state.registry.nextResidentSerial;
 const sofa=b.shared.world.furniture.instances.find(f=>f.prefabId==='sofa'),target={lotId:x.address.lotId,kind:'furniture',id:sofa.instanceId,actionId:'sofa',slot:null};
 const qualified=ok(qualifyCompactLocalAction(raw,{topology:top,address:x.address,residentId:x.ids[0],target}));
 no(prepareCompactDraftJoinLayout(checkpoint(qualified.walkingSnapshot),{topology:top,address:x.address,profile,nextResidentSerial}),'checkpoint-compact-join-scope');
 const completed=qualified.layout,native=ok(prepareCompactDraftJoinLayout(checkpoint(completed),{topology:top,address:x.address,profile,nextResidentSerial}));
 assert.deepEqual(native.layout.people[x.ids[0]],completed.people[x.ids[0]]);assert.deepEqual(native.layout.shared.recurringTasks.byResident[x.ids[0]],completed.shared.recurringTasks.byResident[x.ids[0]]);
 assert.deepEqual(native.layout.shared.shop,completed.shared.shop);assert.deepEqual(native.layout.shared.kitchen,completed.shared.kitchen);assert.deepEqual(native.layout.shared.householdBills,completed.shared.householdBills);assert.deepEqual(native.layout.shared.financialHistory,completed.shared.financialHistory);
 const cmd={id:x.ids[1],lotId:x.address.lotId},p=ok(x.session.prepareJoinResidence(x.session.state,cmd));releaseSaveLease(x.options.lease);no(x.session.commitJoinResidence(p.preview,{confirmed:true}));assert.equal(x.storage.boundWrites(),0);
 const y=await setup(t),request={id:y.ids[1],lotId:y.address.lotId},pending=ok(y.session.prepareJoinResidence(y.session.state,request));
 const external=ok(prepareCity3CompactDraftJoinEnvelope(y.storage.pair().bound,request,top));y.storage.values.set(BOUND_KEY,external.bytes);
 no(y.session.commitJoinResidence(pending.preview,{confirmed:true}),'stale-predecessor');assert.equal(y.storage.boundWrites(),0);assert.equal(y.storage.pair().bound,external.bytes);assert.equal(y.storage.pair().source,y.original);
});

test('WORLD-04 M1 native target library preserves its waiting draft when canonical resident watermark rises',()=>{
 let r=loadHousehold(copy(newHousehold('2026-11-23')));setHouseholdAutonomy(r,false);const profiles=[];
 for(let i=0;i<3;i++){
  const made=ok(proposeCharacterCreation(r,{identity:{firstName:'Serial'+i,lastName:'Fixture',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
  r=made.root;profiles.push(copy(r.characterLibrary.profilesById[made.id]));
 }
 assert.equal(r.characterLibrary.nextResidentSerial,6);
 const address={householdId:'residence-sage-cottage',dwellingId:'home-sage-cottage',lotId:'sage-cottage'},clock=detachLoadedV1Household(r).clock;
 const first=ok(prepareCompactDraftResidenceLayout({topology:top,address,profile:profiles[0],clock,nextResidentSerial:4,
  globals:{calendar:r.calendar,sportsWorld:r.sportsWorld,...(r.artMarket?{artMarket:r.artMarket}:{})},allocators:{nextEmploymentId:r.careerSystem.nextEmploymentId,nextApplicationId:r.recruitmentSystem.nextApplicationId}}));
 // Native transport fixture: genuine CAS profile4 is a waiting target draft.
 // This is a pure native computation edge, not City3 profile-create authority.
 const before=copy(first.layout);before.nextResidentSerial=5;
 before.shared.characterLibrary={schema:1,nextResidentSerial:5,profilesById:{[profiles[1].id]:profiles[1]}};
 ok(validateCompactOwnerCheckpointBytes(checkpoint(before),{topology:top,address}));
 const original=JSON.stringify(before),joined=ok(prepareCompactDraftJoinLayout(checkpoint(before),{topology:top,address,profile:profiles[2],nextResidentSerial:6}));
 assert.equal(JSON.stringify(before),original);assert.equal(joined.layout.nextResidentSerial,6);assert.equal(joined.layout.shared.characterLibrary.nextResidentSerial,6);
 assert.deepEqual(joined.layout.shared.characterLibrary.profilesById,before.shared.characterLibrary.profilesById);
 assert.deepEqual(joined.layout.people[profiles[0].id],before.people[profiles[0].id]);
 assert.deepEqual(Object.keys(joined.layout.people),[profiles[0].id,profiles[2].id]);
 ok(validateCompactOwnerCheckpointBytes(joined.bytes,{topology:top,address}));
});
