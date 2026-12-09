import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {openIndependentStorageSession,restoreIndependentCheckpointBytes,validateCompactOwnerCheckpointBytes} from '../src/independent-migration-stage.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,prepareCity3InitialMigration,commitCity3InitialMigration,acquireSaveLease,releaseSaveLease,openCity3StorageSession,captureCity3Recovery,recordRecoveryExport,previewCity3RecoveryRestore,commitCity3RecoveryRestore} from '../src/city/persistence-session.js';
import {parseCity3Envelope,prepareCity3CurrentEnvelope,prepareCity3CareerStep,prepareCity3CareerDayRollover} from '../src/city/city3-envelope.js';
import {projectCityOwnerLayouts,projectCity3CareerStep,restoreCityOwnerState,captureCity3CareerPolicy,readCity3CareerPolicy} from '../src/city/city3-owner-state.js';
import {snapshotIndependentHousehold,createIndependentSoloHousehold} from '../src/resident-registry.js';
import {enableIndependentIntegratedRuntime} from '../src/resident-activity-runtime.js';
import {createProspectiveResidentialGeometry,restoreCompactResidentialWorld} from '../src/city/native-lot.js';
import {captureNativeEffectOwner,captureNativeFinanceCursor,scopeNativeFinanceSince} from '../src/city/native-effect-owner.js';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {progressCareerWork,skipCareerShift} from '../src/career-work.js';
import {enqueueAction} from '../src/action-queue.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {savedResidentActor} from '../src/resident-registry.js';
import {refreshMind} from '../src/psychology.js';
import {applyWorkMoodContext} from '../src/career-worklife.js';
import {restoreGardenRoutineForHousehold} from '../src/garden-autonomy.js';
import {restorePoolRoutineForHousehold} from '../src/pool-autonomy.js';
import {syncRecurringTasks} from '../src/recurring-tasks.js';
import {advanceSportsWorld} from '../src/sports-league.js';
import {progressHouseholdBills} from '../src/household-bills.js';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const no=(r,reason)=>{assert.equal(r.ok,false);if(reason)assert.equal(r.reason,reason);};
const top=ok(createNeighborhoodTopology()),hid=top.mapping.householdId;
function native(layout,spatial=null){return ok(restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout}),{spatial})).root;}
async function fixture(t,rollover=false){
 const seed=copy(newHousehold('2026-11-23'));seed.minutes=900.15;seed.otherSim.minutes=900.15;
 let r=loadHousehold(seed);setHouseholdAutonomy(r,false);const ids=[];
 for(const name of ['Employed','Waiting']){
  const c=ok(proposeCharacterCreation(r,{identity:{firstName:name,lastName:'Fixture',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
   appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));r=c.root;ids.push(c.id);
 }
 const original=JSON.stringify(r),values=new Map([['source',original]]);let writes=0;
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>{writes++;values.set(k,v);}};
 const lease=(await acquireSaveLease({request:(_n,_o,f)=>f({name:'bound'})},'bound')).lease;t.after(()=>releaseSaveLease(lease));
 const n=openIndependentStorageSession(storage,'source','bound');assert.equal(n.status,'ready');
 const migration=ok(captureCityMigration(storage,{...top,sourceKey:'source',key:'bound',lease,expectedRuntimeRoot:n.root}));
 ok(commitCityMigration(ok(prepareCityMigration(migration.capture)).proposal,{expectedRuntimeRoot:n.root}));
 const bound=openIndependentStorageSession(storage,'source','bound',{...top,lease});assert.equal(bound.status,'ready',bound.reason);
 const source=storage.getItem('bound'),c=ok(bound.captureCity3InitialMigration());
 ok(commitCity3InitialMigration(ok(prepareCity3InitialMigration(c.capture)).proposal,{expectedRuntimeRoot:bound.root}));
 const session=openCity3StorageSession(storage,{...top,sourceKey:'source',key:'bound',lease});assert.equal(session.status,'ready',session.reason);
 const residence=ok(session.prepareResidence(session.state,{id:ids[0],lotId:'sage-cottage'}));ok(session.commitResidence(residence.preview,{confirmed:true}));
 const address={householdId:residence.summary.householdId,dwellingId:residence.summary.dwellingId,lotId:residence.summary.lotId};
 const bytes=ok(session.exportBound()).text,read=ok(parseCity3Envelope(bytes,top));
 const a=native(read.layouts[hid],top.spatial),local=read.layouts[address.householdId];
 const geometry=ok(createProspectiveResidentialGeometry(top,address.lotId)).geometry;
 const b=createIndependentSoloHousehold(local);b.world=ok(restoreCompactResidentialWorld(local.shared.world,geometry)).world;
 assert.equal(enableIndependentIntegratedRuntime(b,{autonomy:false}),true);
 let next=read.envelope.state.registry.allocators.nextEmploymentId;
 for(const [root,id] of [[a,'alex'],[b,ids[0]]]){
  root.careerSystem.nextEmploymentId=next;
  root.careerSystem=ok(acceptCareerOffer(root,id,'editorial')).careerSystem;next=root.careerSystem.nextEmploymentId;
 }
 const end=nextCareerShift(a.calendar,a.careerSystem.byResident.alex,a.minutes).end;
 const stop=rollover?Math.ceil(a.minutes/1440)*1440:end;
 const owner=captureNativeEffectOwner(a,top);let steps=0;
 while(a.minutes<stop-.3){
  assert.ok(++steps<3000);advanceHouseholdRuntime(a,.3,null,owner);advanceHouseholdRuntime(b,.3);
 }
 assert.equal(a.careerSystem.byResident.alex.currentShift.phase,'working');assert.equal(b.careerSystem.byResident[ids[0]].currentShift.phase,'working');
 assert.ok(a.minutes<stop&&a.minutes+.3>=stop);
 const layouts={[hid]:snapshotIndependentHousehold(a),[address.householdId]:snapshotIndependentHousehold(b)};
 const built=ok(projectCityOwnerLayouts(source,JSON.stringify(session.state),layouts,top));
 const initial=ok(prepareCity3CurrentEnvelope(bytes,built.bytes,top));
 return {a,b,ids,source,original,session,address,bytes:initial.bytes,state:initial.parsed.envelope.state,layouts,storage,writes:()=>writes,owner};
}
async function open(t,f){
 const storage=memory({source:f.original,bound:f.bytes}),grant=await acquireSaveLease(lockProvider(),BOUND_KEY),lease=grant.lease;
 t.after(()=>releaseSaveLease(lease));const options={...top,sourceKey:SOURCE_KEY,key:BOUND_KEY,lease};
 const reopen=()=>openCity3StorageSession(storage,options),session=reopen();assert.equal(session.status,'ready',session.reason);storage.arm();
 return {session,storage,options,reopen,lease};
}

test('WORLD-04 B3.2 two actual native salaries remain owner-addressed under one city step and exact cold inverse',async t=>{
 const f=await fixture(t),before=f.state,raw=f.storage.getItem('bound'),writes=f.writes();
 const aEvents=advanceHouseholdRuntime(f.a,.3,null,f.owner),cursor=captureNativeFinanceCursor(f.b);
 const bEvents=advanceHouseholdRuntime(f.b,.3);scopeNativeFinanceSince(f.b,cursor,{cityId:top.catalog.cityId,...f.address});
 const result=ok(projectCity3CareerStep(f.source,JSON.stringify(before),top));
 assert.deepEqual(result.layouts,{[hid]:snapshotIndependentHousehold(f.a),[f.address.householdId]:snapshotIndependentHousehold(f.b)});
 assert.deepEqual(result.summary.eventCounts,{[hid]:aEvents.length,[f.address.householdId]:bEvents.length});
 const rows=[];
 for(const id of [hid,f.address.householdId]){
  const row=result.state.households[id].domains.financialHistory.entries.find(e=>e.payload.kind==='salary');assert.ok(row);
  assert.equal(row.address.householdId,id);assert.equal(row.nativeTag,'present');rows.push(row);
  assert.equal(result.layouts[id].shared.careerSystem.settlementIds.length,1);
 }
 assert.notEqual(rows[0].address.effectId,rows[1].address.effectId);assert.notEqual(rows[0].address.householdId,rows[1].address.householdId);
 const encoded=ok(prepareCity3CurrentEnvelope(f.bytes,result.bytes,top)),cold=ok(parseCity3Envelope(encoded.bytes,top));
 assert.deepEqual(cold.layouts,result.layouts);
 const again=ok(projectCity3CareerStep(f.source,JSON.stringify(cold.envelope.state),top));
 for(const id of [hid,f.address.householdId])assert.deepEqual(again.layouts[id].shared.financialHistory,result.layouts[id].shared.financialHistory);
 assert.deepEqual(again.state.registry.characterLibrary,before.registry.characterLibrary);
 assert.equal(f.storage.getItem('bound'),raw);assert.equal(f.writes(),writes);
 console.log('WORLD_B32_PAYROLL '+JSON.stringify({owners:2,salaries:2,leagueImages:1,coldMatches:true,replaySalaries:0,waitingUnchanged:true,sourceWrites:0}));
});

test('WORLD-04 B3.2 policy roles derive from canonical ownership and copied foreign or stale proofs never bind',async t=>{
 const f=await fixture(t),verified=ok(restoreCityOwnerState(f.source,JSON.stringify(f.state),top));
 const control={householdId:hid,dwellingId:top.mapping.dwellingId,lotId:top.mapping.lotId};
 const a=ok(captureCity3CareerPolicy(verified,control)),b=ok(captureCity3CareerPolicy(verified,f.address));
 assert.equal(a.summary.disposition,'ordinary');assert.equal(b.summary.disposition,'protected');
 assert.deepEqual(b.summary.residentIds,[f.ids[0]]);assert.ok(Object.isFrozen(b.summary));
 no(captureCity3CareerPolicy({...verified},f.address),'city3-career-policy-context');
 no(captureCity3CareerPolicy(verified,{...f.address,householdId:hid}),'city3-career-policy-address');
 no(captureCity3CareerPolicy(verified,{...f.address,disposition:'ordinary'}),'city3-career-policy-context');
 no(readCity3CareerPolicy(verified,{...b.policy}),'city3-career-policy-stale');
 const again=ok(restoreCityOwnerState(f.source,JSON.stringify(f.state),top));
 no(readCity3CareerPolicy(again,b.policy),'city3-career-policy-stale');
 const bad=copy(f.state);bad.control.householdId=f.address.householdId;
 no(restoreCityOwnerState(f.source,JSON.stringify(bad),top));
 assert.deepEqual(f.state.registry.characterLibrary,verified.state.registry.characterLibrary);
});

test('WORLD-04 B3.2 branded same-key career command writes once and cold reopen cannot repeat either salary',async t=>{
 const f=await fixture(t),x=await open(t,f),s=x.session,old=s.state,meta=s.meta;
 const pure=ok(prepareCity3CareerStep(f.bytes,top));
 no(s.prepareCareerStep(copy(old)),'stale-city3-state');no(s.prepareCareerStep(old,.6),'city3-care-step-request');
 const cancelled=ok(s.prepareCareerStep(old));assert.equal(s.cancelCareerStep(cancelled.preview),true);
 no(s.commitCareerStep(cancelled.preview),'invalid-city3-command-preview');
 const p=ok(s.prepareCareerStep(old)),stale=ok(s.prepareCareerStep(old));
 no(s.commitCareStep(p.preview),'invalid-city3-command-preview');no(s.commitCareerStep({...p.preview}),'invalid-city3-command-preview');
 no(s.commitCareerStep(p.preview,{}),'city3-care-step-request');assert.equal(x.storage.boundWrites(),0);assert.equal(s.state,old);
 const committed=ok(s.commitCareerStep(p.preview));assert.equal(committed.writeState,'confirmed');
 assert.equal(x.storage.pair().bound,pure.bytes);assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);
 assert.equal(s.meta.generation,meta.generation+1);no(s.commitCareerStep(stale.preview),'stale-city3-command-preview');
 no(s.commitCareerStep(p.preview),'invalid-city3-command-preview');assert.equal(s.retire(),true);
 const cold=x.reopen();assert.equal(cold.status,'ready',cold.reason);assert.deepEqual(cold.state,pure.parsed.envelope.state);
 const next=ok(cold.prepareCareerStep(cold.state));ok(cold.commitCareerStep(next.preview));
 const after=ok(parseCity3Envelope(x.storage.pair().bound,top));
 for(const id of [hid,f.address.householdId])assert.deepEqual(after.layouts[id].shared.financialHistory,pure.parsed.layouts[id].shared.financialHistory);
 assert.equal(x.storage.boundWrites(),2);assert.equal(x.storage.sourceWrites(),0);
});

test('WORLD-04 B3.2 quota uncertainty recovery stale storage and retired lease retain exact payroll branches',async t=>{
 const f=await fixture(t),expected=ok(prepareCity3CareerStep(f.bytes,top)),x=await open(t,f),s=x.session,old=s.state;
 const p=ok(s.prepareCareerStep(old));x.storage.arm('quota');
 const quota=s.commitCareerStep(p.preview);no(quota,'quota');assert.equal(quota.writeState,'unchanged');
 assert.equal(s.state,old);assert.equal(x.storage.pair().bound,f.bytes);assert.equal(s.verify(),true);
 x.storage.arm('after-throw');const q=ok(s.prepareCareerStep(old)),fault=s.commitCareerStep(q.preview);
 no(fault,'uncertain-write');assert.equal(s.state,old);assert.equal(s.locked,true);assert.equal(x.storage.pair().bound,expected.bytes);
 const captured=ok(captureCity3Recovery(x.storage,{...x.options,witness:fault.witness}));
 const receipt=ok(recordRecoveryExport(captured.capture)).receipt;
 const restore=ok(previewCity3RecoveryRestore(x.storage,{...x.options,exportReceipt:receipt,branchId:'bound-0'})).preview;
 ok(commitCity3RecoveryRestore(restore,{savedExportConfirmed:true}));x.storage.clear();
 const cold=x.reopen();assert.equal(cold.status,'ready',cold.reason);assert.deepEqual(cold.state,expected.parsed.envelope.state);
 const next=ok(cold.prepareCareerStep(cold.state));ok(cold.commitCareerStep(next.preview));
 const again=ok(parseCity3Envelope(x.storage.pair().bound,top));
 for(const id of [hid,f.address.householdId])assert.deepEqual(again.layouts[id].shared.financialHistory,expected.parsed.layouts[id].shared.financialHistory);
 assert.equal(x.storage.sourceWrites(),0);
 const y=await open(t,f),yp=ok(y.session.prepareCareerStep(y.session.state));y.storage.values.set(BOUND_KEY,expected.bytes);
 no(y.session.commitCareerStep(yp.preview),'stale-predecessor');assert.equal(y.storage.boundWrites(),0);
 const z=await open(t,f),zp=ok(z.session.prepareCareerStep(z.session.state));releaseSaveLease(z.lease);
 no(z.session.commitCareerStep(zp.preview),'stale-city3-session');assert.equal(z.storage.boundWrites(),0);
 console.log('WORLD_B32_ATOMIC '+JSON.stringify({quotaUnchanged:true,uncertainExactImage:true,recoveredWithoutReplay:true,staleWrites:0,leaseWrites:0,sourceWrites:0}));
});


function syntheticClock(root,minute){
 const before=root.minutes;root.minutes=minute;
 for(const id of residentIdsForSimulation(root))savedResidentActor(root,id).minutes=minute;
 syncRecurringTasks(root);root.gardenRoutine=restoreGardenRoutineForHousehold(root,root.gardenRoutine);
 root.poolAutoRoutine=restorePoolRoutineForHousehold(root,root.poolAutoRoutine);
 applyWorkMoodContext(root);for(const id of residentIdsForSimulation(root))refreshMind(savedResidentActor(root,id),root.world);
 advanceSportsWorld(root);progressHouseholdBills(root,before,minute);
}
test('WORLD-04 B3.2 actual pending histories select ordinary dismissal only for controlled owner and protect compact family',async t=>{
 const f=await fixture(t),id=f.ids[0],cursor=captureNativeFinanceCursor(f.b);
 advanceHouseholdRuntime(f.a,.3,null,f.owner);advanceHouseholdRuntime(f.b,.3);
 scopeNativeFinanceSince(f.b,cursor,{cityId:top.catalog.cityId,...f.address});
 advanceHouseholdRuntime(f.a,.3,null,f.owner);advanceHouseholdRuntime(f.b,.3);
 // Synthetic day jumps, six real explicit native skip commands for each
 // owner; native day/mind/bill/league refresh, not organic multi-day play.
 for(let i=0;i<6;i++){
  const shift=nextCareerShift(f.b.calendar,f.b.careerSystem.byResident[id],f.b.minutes);assert.ok(shift);
  for(const [root,actorId] of [[f.a,'alex'],[f.b,id]]){
   syntheticClock(root,shift.start-59.7);const actor=savedResidentActor(root,actorId);
   actor.action={id:'cook',phase:'using',automatic:false,elapsed:3};
   progressCareerWork(root,root.minutes,root.minutes+.3);assert.equal(skipCareerShift(root,actorId),true);actor.action=null;
   syntheticClock(root,shift.end+1);
  }
 }
 assert.equal(f.a.careerSystem.byResident.alex.discipline.pendingDismissal,true);
 assert.equal(f.b.careerSystem.byResident[id].discipline.pendingDismissal,true);
 const risk=copy(f.b.careerSystem.byResident[id].discipline),layouts={[hid]:snapshotIndependentHousehold(f.a),[f.address.householdId]:snapshotIndependentHousehold(f.b)};
 const start=ok(projectCityOwnerLayouts(f.source,JSON.stringify(f.state),layouts,top));
 const envelope=ok(prepareCity3CurrentEnvelope(f.bytes,start.bytes,top));
 const next=ok(prepareCity3CareerStep(envelope.bytes,top)),out=next.parsed.layouts;
 assert.equal(out[hid].shared.careerSystem.byResident.alex,null);
 assert.equal(out[hid].shared.careerSystem.endedContracts.alex.length,1);
 assert.ok(out[f.address.householdId].shared.careerSystem.byResident[id]);
 assert.deepEqual(out[f.address.householdId].shared.careerSystem.byResident[id].discipline,risk);
 assert.deepEqual(out[f.address.householdId].shared.careerSystem.endedContracts[id],[]);
 for(const h of [hid,f.address.householdId])assert.deepEqual(out[h].shared.financialHistory,layouts[h].shared.financialHistory);
 assert.deepEqual(ok(parseCity3Envelope(next.bytes,top)).layouts,out);
});


test('WORLD-04 B3.2 paused and queued controlled inputs refuse the career command without fallback or write',async t=>{
 const f=await fixture(t),paused=copy(f.layouts);
 for(const l of Object.values(paused)){
  l.clock.paused=true;
  for(const [id,link] of Object.entries(l.linksByResident))if(link.dwellingId===l.activeDwellingId)l.runtimeClockByResident[id].paused=true;
 }
 const pausedState=ok(projectCityOwnerLayouts(f.source,JSON.stringify(f.state),paused,top));
 const encoded=ok(prepareCity3CurrentEnvelope(f.bytes,pausedState.bytes,top));
 const x=await open(t,{...f,bytes:encoded.bytes}),old=x.session.state;
 no(x.session.prepareCareerStep(old),'city3-career-step-scope');assert.equal(x.session.state,old);
 assert.equal(x.storage.boundWrites(),0);assert.equal(x.storage.pair().bound,encoded.bytes);
 const controlled=native(f.layouts[hid],top.spatial);assert.ok(enqueueAction(controlled.actionQueues,'mira',{type:'object',actionId:'sofa'}));
 const rows={...f.layouts,[hid]:snapshotIndependentHousehold(controlled)};
 const queued=ok(prepareCity3CurrentEnvelope(f.bytes,ok(projectCityOwnerLayouts(f.source,JSON.stringify(f.state),rows,top)).bytes,top));
 const y=await open(t,{...f,bytes:queued.bytes}),previous=y.session.state;
 no(y.session.prepareCareerStep(previous),'city3-career-controlled-scope');assert.equal(y.session.state,previous);
 assert.equal(y.storage.boundWrites(),0);assert.equal(y.storage.pair().bound,queued.bytes);
});

test('WORLD-04 B3.2 two independently valid same-employment work proofs cannot enter the canonical city',async t=>{
 const f=await fixture(t),initial=ok(parseCity3Envelope(f.storage.getItem('bound'),top));
 const layout=initial.layouts[f.address.householdId],geometry=ok(createProspectiveResidentialGeometry(top,f.address.lotId)).geometry;
 const b=createIndependentSoloHousehold(layout);b.world=ok(restoreCompactResidentialWorld(layout.shared.world,geometry)).world;
 assert.equal(enableIndependentIntegratedRuntime(b,{autonomy:false}),true);
 b.careerSystem.nextEmploymentId=1;b.careerSystem=ok(acceptCareerOffer(b,f.ids[0],'editorial')).careerSystem;
 assert.equal(b.careerSystem.byResident[f.ids[0]].employmentId,f.a.careerSystem.byResident.alex.employmentId);
 while(b.minutes<f.b.minutes)advanceHouseholdRuntime(b,.3);
 assert.equal(b.minutes,f.b.minutes);
 const rows={...f.layouts,[f.address.householdId]:snapshotIndependentHousehold(b)};
 ok(validateCompactOwnerCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout:rows[f.address.householdId]}),{topology:top,address:f.address}));
 no(projectCityOwnerLayouts(f.source,JSON.stringify(f.state),rows,top),'city3-employment-collision');
});


test('WORLD-04 B3.3 working owners cross midnight through distinct durable command with exact native day and league parity',async t=>{
 const f=await fixture(t,true),old=f.state;
 assert.equal(Math.floor(old.clock.minutes/1440),0);
 const aEvents=advanceHouseholdRuntime(f.a,.3,null,f.owner),cursor=captureNativeFinanceCursor(f.b);
 const bEvents=advanceHouseholdRuntime(f.b,.3);scopeNativeFinanceSince(f.b,cursor,{cityId:top.catalog.cityId,...f.address});
 const expected=ok(prepareCity3CareerDayRollover(f.bytes,top));
 assert.deepEqual(expected.parsed.layouts,{[hid]:snapshotIndependentHousehold(f.a),[f.address.householdId]:snapshotIndependentHousehold(f.b)});
 assert.deepEqual(expected.summary.eventCounts,{[hid]:aEvents.length,[f.address.householdId]:bEvents.length});
 assert.equal(Math.floor(expected.parsed.envelope.state.clock.minutes/1440),1);
 no(prepareCity3CareerStep(f.bytes,top),'city3-career-step-scope');
 no(prepareCity3CareerDayRollover(expected.bytes,top),'city3-career-step-scope');
 for(const id of [hid,f.address.householdId]){
  const layout=expected.parsed.layouts[id];assert.equal(layout.shared.gardenRoutine.dayIndex,1);
  assert.deepEqual(layout.shared.financialHistory,f.layouts[id].shared.financialHistory);
 }
 const x=await open(t,f),s=x.session,meta=s.meta;
 const cancel=ok(s.prepareCareerDayRollover(s.state));assert.equal(s.cancelCareerDayRollover(cancel.preview),true);
 no(s.commitCareerDayRollover(cancel.preview),'invalid-city3-command-preview');
 const p=ok(s.prepareCareerDayRollover(s.state)),stale=ok(s.prepareCareerDayRollover(s.state));
 no(s.commitCareerStep(p.preview),'invalid-city3-command-preview');
 ok(s.commitCareerDayRollover(p.preview));assert.equal(x.storage.pair().bound,expected.bytes);
 no(s.commitCareerDayRollover(stale.preview),'stale-city3-command-preview');
 assert.equal(s.meta.generation,meta.generation+1);assert.equal(x.storage.boundWrites(),1);assert.equal(x.storage.sourceWrites(),0);
 assert.equal(s.retire(),true);const cold=x.reopen();assert.equal(cold.status,'ready',cold.reason);
 assert.deepEqual(cold.state,expected.parsed.envelope.state);
 const follow=ok(cold.prepareCareerStep(cold.state));ok(cold.commitCareerStep(follow.preview));
 const after=ok(parseCity3Envelope(x.storage.pair().bound,top));
 for(const id of [hid,f.address.householdId])assert.deepEqual(after.layouts[id].shared.financialHistory,expected.parsed.layouts[id].shared.financialHistory);
 const y=await open(t,f),ys=y.session,yst=ys.state;
 const quota=ok(ys.prepareCareerDayRollover(yst));y.storage.arm('quota');
 no(ys.commitCareerDayRollover(quota.preview),'quota');assert.equal(ys.state,yst);assert.equal(y.storage.pair().bound,f.bytes);
 y.storage.arm('after-throw');const uncertain=ok(ys.prepareCareerDayRollover(yst));
 const failure=ys.commitCareerDayRollover(uncertain.preview);no(failure,'uncertain-write');
 assert.equal(ys.state,yst);assert.equal(y.storage.pair().bound,expected.bytes);
 const captured=ok(captureCity3Recovery(y.storage,{...y.options,witness:failure.witness}));
 const receipt=ok(recordRecoveryExport(captured.capture)).receipt;
 const recovery=ok(previewCity3RecoveryRestore(y.storage,{...y.options,exportReceipt:receipt,branchId:'bound-0'})).preview;
 ok(commitCity3RecoveryRestore(recovery,{savedExportConfirmed:true}));y.storage.clear();
 const recovered=y.reopen();assert.equal(recovered.status,'ready',recovered.reason);assert.deepEqual(recovered.state,expected.parsed.envelope.state);
 assert.equal(y.storage.sourceWrites(),0);
 console.log('WORLD_B33_ROLLOVER '+JSON.stringify({owners:2,working:2,day:1,clockSteps:1,leagueImages:1,boundWrites:1,generationDelta:1,coldMatches:true}));
});
