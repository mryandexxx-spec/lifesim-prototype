import {compactOrdinarySocialScope} from './city/ordinary-social-scope.js';
/** Strict native checkpoint validation and guarded storage sessions.
 * Native diagnostics and production city envelopes share the physical write
 * boundary; explicit staging APIs retain their isolated diagnostic contract. */
import {prepareCareerApplication,prepareCareerDeparture,prepareRecruitmentStep} from './career-application-command.js';
import {commitNativeStorageCapability,readStoragePair,saveLeaseHeld,saveLeaseGeneration,saveLeaseMatches,retireSaveLeaseSessions,retireCityRuntimeRoot,nativeBackupSummary,prepareCityPortableReplacement,prepareCityReset,captureCity3InitialMigration} from './city/persistence-session.js';
import {createCityBinding,parseCityEnvelope,encodeCityEnvelope,readCitySourceFence} from './city/persisted-state.js';
import {captureNativeFinanceCursor,scopeNativeFinanceSince,captureNativeEffectOwner,requireNativeEffectOwner} from './city/native-effect-owner.js';
import {projectEconomyIntent,adoptEconomyIntent} from './city/economy-owner.js';
import {inspectV1Save} from './qsk-09-save-safety.js';
import {loadHousehold,newHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from './household.js';
import {detachLoadedV1Household,reassembleLoadedV1Household,createIndependentSoloHousehold,createDetachedHouseholdIndex,savedResidentActor,snapshotIndependentHousehold,isIndependentIntegratedHousehold} from './resident-registry.js';
import {residentIdsForSimulation,cancelAdditionalResidentAction,extraRouteTravelBudget,residentCollisionFree,residentSegmentClear,enableIndependentIntegratedRuntime,validateIndependentLiveActions,validateIndependentCheckpointActions,ordinaryPersonalStopAllowed,ordinaryPersonalStopRelease,applyOrdinaryPersonalStop,playerPoolStopAllowed,applyPlayerPoolStop,dispatchAdditionalResidentQueues,tickAdditionalResidents,checkCompactOwnerPhase,tickDetachedCompactCareAtClock,tickDetachedCompactOrdinarySocialAtClock,tickDetachedCompactOrdinarySocialDayRolloverAtClock,tickDetachedCompactCareerAtClock,tickDetachedCompactCareerDayRolloverAtClock,tickDetachedCompactCareDayRolloverAtClock,tickIndependentSoloHousehold} from './resident-activity-runtime.js';
import {sanitizeQueueCommand,retryBlockedAction,newActionQueues,restoreActionQueues,prepareQueueEdit,blockedActions,upgradeActionQueuesForTravel,restoreTravelActionQueues,enqueueAction} from './action-queue.js';
import {spatialContext,residentAtHome} from './city/spatial-context.js';
import {enqueueNativeTravel,cancelNativeTravel,parkAwayHomeHead,applyNativeTravelHandoff} from './city/spatial-runtime.js';
import {spatialHomeLotId} from './city/spatial.js';
import {newTravelGroups} from './city/travel-groups.js';
import {activeResidentActor} from './resident-registry.js';
import {socialCommandBlockedByWork} from './career-work.js';
import {captureLocalCommandOwner,localSpecialStopKind,localSpecialStopTarget,applyLocalSpecialStop} from './city/command-owner.js';
import {restoreIndependentOrdinarySocial,restoreIndependentSavedSocial,queueAddressedSocial,cancelAddressedSocial} from './resident-social-runtime.js';
import {newPhoneCalls,restorePhoneCalls,phoneContactStatus} from './phone-calls.js';
import {residentHistoryIds,archivedResidentIds,deletedResidentIds} from './resident-history-ids.js';
import {createPopulationDirectory} from './population-directory.js';
import {restoreCharacterLibrary,restoreDeletedCharacters,allocateIndependentProfile,normalizeLibrarySchema} from './character-library.js';
import {restoreDormantKinship,restoreDormantLife,dormantOwnerEntries} from './resident-population.js';
import {restoreRecipe,migrateLegacy,SCHEMA as APPEARANCE_SCHEMA} from './appearance-recipe.mjs';
import {restoreProfile} from './trait-catalog.js';
import {restoreMind,restorePoolFirstSwimAt,createMind,refreshMind} from './psychology.js';
import {newGame} from './simulation.js';
import {newSocialGraph,registerPerson,setLifeStage,MAX_PEOPLE,MAX_PAIRS} from './social-graph.js';
import {restorePoolRecall} from './life-memory.js';
import {restoreHobbyHabits} from './hobby-habits.js';
import {restoreSkillProgress} from './skills-engine.js';
import {HOBBY_SKILLS} from './hobby-reading.js';
import {restoreCreatedWorks} from './painting.js';
import {restoreObjectOnceLedger} from './object-once-ledger.js';
import {restoreSportsFan} from './sports-fandom.js';
import {restoreCalendar} from './calendar-core.js';
import {restoreEventRecords} from './calendar-events.js';
import {holidayDefinitions,restoreWeekendDays} from './calendar-holidays.js';
import {restoreReminderReceipts} from './calendar-reminders.js';
import {restoreConstructionWorld,BUILD_WALL_HEIGHTS} from './construction.js';
import {createProspectiveResidentialGeometry,createCompactResidentialWorld,restoreCompactResidentialWorld,compactNativeLotView} from './city/native-lot.js';
import {createNeighborhoodTopology} from './city/neighborhood-content.js';
import {restoreFurnitureWorld,resolveActionFurniture,furnitureActionApproach} from './furniture-catalog.js';
import {BED_SLOTS} from './bed-layout.js';
import {furniturePoint} from './furniture-transform.js';
import {migrateWindowMounts} from './window-mount.js';
import {restoreOutdoorsWorld} from './lot-surface.js';
import {newKitchen,restoreKitchen} from './kitchen.js';
import {newFurnitureShop,restoreFurnitureShop} from './furniture-shop.js';
import {newFinancialHistory,restoreFinancialHistory} from './finance-ledger.js';
import {newHomeMarket,restoreHomeMarket} from './marketplace-home.js';
import {restoreGardenRewards} from './gardening.js';
import {restoreGardenRoutineForHousehold,restoreGardenRoutine} from './garden-autonomy.js';
import {restoreGardenMilestones} from './garden-psychology.js';
import {restorePoolRoutineForHousehold,restorePoolAutoRoutine} from './pool-autonomy.js';
import {newHouseholdBills,restoreHouseholdBills} from './household-bills.js';
import {newNotificationHistory,restoreNotificationHistory} from './notification-history.js';
import {restoreSportsWorld} from './sports-league.js';
import {newSportsSharedWatch,restoreSportsSharedWatch} from './sports-shared-watch.js';
import {restoreInventory} from './gifts-leisure.js';
import {restoreArtMarket,newArtMarket,projectArtCancellation} from './art-market.js';
import {restoreSocialGraph} from './social-graph.js';
import {loadRelationship} from './relationships.js';
import {setHistoryOnlyPeople,validateRetiredRomance,retireRomanceForDeletion} from './romance.js';
import {newRecruitmentSystem,assertRecruitmentArchiveOwnership} from './career-recruitment.js';
import {newCareerSystem} from './career-state.js';
import {restoreLifeAspirations,chooseAspiration} from './life-aspirations.js';
import {restoreLifeBiography} from './life-biography.js';
import {restoreLifeStories} from './life-stories.js';
import {restoreLifeChains} from './life-chains.js';
import {restoreLifeOpportunities} from './life-opportunities.js';
import {restoreRecurringTasks} from './recurring-tasks.js';
import {restoreFamilyPlans} from './family-plans.js';
import {isWalkable,findPath,isClearLine} from './navigation.js';
import {findResidentAdmissionPoint,restoreResidentAppearance} from './a5-admission.mjs';
import {qualifiedRuntimeAppearance} from './cas-runtime-catalog.mjs';
import {cancelIndependentResidenceIntents} from './resident-eviction.mjs';
import {reconcileDormantCareerLeave,careerTimeOffForShift} from './career-timeoff.js';
import {plannedCareerShift} from './career-scheduler.js';
const KIND='mob-independent-migration-stage',LIMIT=8_000_000;
const own=(x,k)=>Object.hasOwn(x||{},k);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const copy=x=>JSON.parse(JSON.stringify(x));
const equal=(a,b)=>{
 if(a===b)return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equal(x,b[i]));
 return record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k]));
};
const proposals=new WeakMap();
const fail=reason=>({ok:false,reason});
function validatedLayout(raw){
 if(typeof raw!=='string'||raw.length>LIMIT)throw new TypeError('Invalid source bytes');
 const parsed=JSON.parse(raw);
 if(!inspectV1Save(parsed).ok)throw new TypeError('Invalid legacy save');
 const loaded=loadHousehold(parsed),layout=detachLoadedV1Household(loaded);
 if(!equal(reassembleLoadedV1Household(layout),loaded))throw new Error('Legacy inverse mismatch');
 return layout;
}
export function prepareIndependentMigration(raw){
 try{
  const layout=validatedLayout(raw),serialized=JSON.stringify({kind:KIND,schema:1,layout});
  if(serialized.length>LIMIT)return fail('candidate-too-large');
  const proposal=Object.freeze({ok:true,serialized});
  proposals.set(proposal,raw);
  return proposal;
 }catch{return fail('invalid-or-unrepresentable-source');}
}
function validKeys(sourceKey,stageKey){
 return typeof sourceKey==='string'&&sourceKey.length>0&&typeof stageKey==='string'&&stageKey.length>0&&sourceKey!==stageKey;
}
/** Re-read actual source before writing and after readback. A quota error,
 * stale source, occupied stage or failed readback cannot authorize a switch.
 * Never remove an existing key, including somebody else's migration stage. */
export function commitIndependentMigrationStage(storage,sourceKey,stageKey,proposal){
 if(!validKeys(sourceKey,stageKey)||!proposal?.ok||!proposals.has(proposal))return fail('invalid-proposal');
 const raw=proposals.get(proposal);
 try{
  if(storage.getItem(sourceKey)!==raw)return fail('stale-source');
  const prior=storage.getItem(stageKey);
  if(prior!==null&&prior!==proposal.serialized)return fail('stage-occupied');
  if(prior===null)storage.setItem(stageKey,proposal.serialized);
  if(storage.getItem(stageKey)!==proposal.serialized)return fail('stage-readback');
  if(storage.getItem(sourceKey)!==raw)return fail('stale-source');
  return {ok:true,staged:true};
 }catch(e){return fail(e?.name==='QuotaExceededError'?'quota':'storage-failed');}
}
/** Resume a stage only while it matches the native source. The stored stage
 * alone is NOT authority to resurrect actors or invent a new save. */
export function readIndependentMigrationStage(storage,sourceKey,stageKey){
 if(!validKeys(sourceKey,stageKey))return fail('invalid-keys');
 try{
  const original=storage.getItem(sourceKey),raw=storage.getItem(stageKey);
  if(raw===null)return fail('missing-stage');
  if(typeof raw!=='string'||raw.length>LIMIT)return fail('invalid-stage');
  const data=JSON.parse(raw);
  if(data?.kind!==KIND||data.schema!==1||Object.keys(data).length!==3)return fail('invalid-stage');
  createDetachedHouseholdIndex(data.layout);
  if(!equal(data.layout,validatedLayout(original)))return fail('stale-or-corrupt-stage');
  return {ok:true,layout:data.layout};
 }catch{return fail('invalid-stage');}
}
/** Actual independent simulation from an existing, canonical v1 household.
 * Active actions/queues and ongoing sessions remain a deliberately blocked
 * activation case until native live-session migration is completed. This
 * function neither changes storage nor removes the original residents. */
export function prepareIndependentRuntimeFromV1(raw){
 try{
  const layout=validatedLayout(raw),candidate=copy(layout),autonomy=candidate.autonomyEnabled;
  const legacy=reassembleLoadedV1Household(layout);
  candidate.runtimeClockByResident=Object.fromEntries(Object.keys(candidate.people).map(id=>{
   const actor=savedResidentActor(legacy,id);
   return [id,Object.fromEntries(['version','minutes','speed','paused'].map(key=>[key,actor[key]]))];
  }));
  candidate.autonomyEnabled=false;
  const root=createIndependentSoloHousehold(candidate);
  enableIndependentIntegratedRuntime(root,{autonomy});
  return {ok:true,root,layout};
 }catch{return fail('migration-not-quiescent-or-unqualified');}
}

/** Isolated live candidate from native v1 bytes. Pending FIFO and review tray
 * are preserved exactly, not replayed. The old quiescent entry remains strict.
 * This is NOT a generic persisted-save loader; it requires the original v1
 * source and intentionally refuses every unqualified session/owner shape. */
export function prepareIndependentLiveRuntimeFromV1(raw){
 try{
  const layout=validatedLayout(raw),source=JSON.parse(raw),candidate=copy(layout);
  const index=createDetachedHouseholdIndex(layout),ids=index.activeIds;
  const legacy=reassembleLoadedV1Household(layout);
  // A native sanitizer may remove malformed or stale intent. That is not
  // permission for this migration to discard it or replace it with a default.
  if(source.actionQueues&&!equal(source.actionQueues,layout.shared.actionQueues))return fail('queue-normalization-required');
  for(const id of index.ids){
   const input=id==='alex'?source:id==='mira'?source.otherSim:source.population?.residentsById?.[id]?.actor;
   if(!input||!equal(input.action??null,layout.people[id].actor.action??null)||
      !equal(input.activitySession??null,layout.people[id].actor.activitySession??null))return fail('action-normalization-required');
  }
  for(const key of ['socialAction','additionalSocial','phoneCalls']){
   if(!equal(source[key]??null,legacy[key]??null))return fail('session-normalization-required');
  }
  if(layout.shared.socialAction||layout.shared.additionalSocial&&layout.shared.phoneCalls?.active||
     ids.some(id=>layout.people[id].actor.activitySession||layout.shared.careerSystem?.byResident?.[id]?.currentShift))
   return fail('unsupported-live-session');
  const queues=layout.shared.actionQueues;
  if(!equal(restoreActionQueues(queues,ids),queues))return fail('invalid-live-queue');
  const social=layout.shared.additionalSocial,phone=layout.shared.phoneCalls;
  const autonomy=candidate.autonomyEnabled;
  candidate.runtimeClockByResident=Object.fromEntries(index.ids.map(id=>{
   const actor=savedResidentActor(legacy,id);
   return [id,Object.fromEntries(['version','minutes','speed','paused'].map(key=>[key,actor[key]]))];
  }));
  candidate.autonomyEnabled=false;
  candidate.shared.actionQueues=newActionQueues(ids);
  candidate.shared.additionalSocial=null;
  if(candidate.shared.phoneCalls)candidate.shared.phoneCalls.active=null;
  for(const id of ids)candidate.people[id].actor.action=null;
  const root=createIndependentSoloHousehold(candidate);
  enableIndependentIntegratedRuntime(root,{autonomy});
  // Scope binding must not alter any meaningful career or recruitment data.
  if(!equal(root.careerSystem,layout.shared.careerSystem)||
     !equal(root.recruitmentSystem,layout.shared.recruitmentSystem))return fail('career-owner-normalization-required');
  root.actionQueues=copy(queues);
  for(const id of ids)savedResidentActor(root,id).action=copy(layout.people[id].actor.action);
  if(!validateIndependentLiveActions(root))return fail('unsupported-live-action');
  if(social&&(!restoreIndependentOrdinarySocial(root,copy(social))||!equal(root.additionalSocial,social)))
   return fail('unsupported-addressed-session');
  if(phone?.active){
   const restored=restorePhoneCalls(phone,root.minutes,residentHistoryIds(root),ids);
   if(!equal(restored,phone)||![phone.active.from,phone.active.to].every(id=>phoneContactStatus(root,id).ok))
    return fail('unsupported-phone-session');
   root.phoneCalls=restored;
  }
  return {ok:true,root,layout};
 }catch{return fail('live-migration-not-qualified');}
}


/** Independent storage candidate: deliberately separate from both the original
 * v1 key and the v1 migration staging envelope. A read never silently repairs
 * data, generates a household, replays a transaction or activates the browser.
 * The current bounded live-action/session gate remains explicit. */
const CHECKPOINT_KIND='mob-independent-checkpoint',CHECKPOINT_SCHEMA=1;
const checkpointProposals=new WeakMap(),checkpointLineage=new WeakMap();
function freezeCheckpointLayout(value){
 if(value!==null&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const item of Object.values(value))freezeCheckpointLayout(item);
  Object.freeze(value);
 }
 return value;
}
/** Consumed codec proof, not a storage capability. Only the exact prepared
 * native snapshot may avoid a second native restore. The immutable snapshot
 * never aliases the caller's root or the private detached write candidate. */
export function takeIndependentCheckpointEncodingProof(proposal,root,layout){
 const meta=checkpointProposals.get(proposal);
 if(!meta?.encodingAvailable)return fail('checkpoint-unbranded-city-encoding');
 meta.encodingAvailable=false;
 const encodingRoot=meta.encodingRoot;meta.encodingRoot=null;
 if(root!==meta.root&&root!==encodingRoot)return fail('checkpoint-city-encoding-root');
 try{
  const bytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:layout.schema,layout});
  // A changed but still potentially valid state gets the full strict reader.
  // It can never borrow the earlier snapshot's qualification.
  if(bytes!==meta.verifiedBytes)return {ok:true,layout:null};
  // Keep the already validated immutable bytes, not another retained object
  // graph. Materialize a frozen, non-aliased snapshot only on consumption.
  const verifiedLayout=freezeCheckpointLayout(JSON.parse(meta.verifiedBytes).layout);
  assert(JSON.stringify({kind:CHECKPOINT_KIND,schema:verifiedLayout.schema,layout:verifiedLayout})===meta.verifiedBytes,
   'checkpoint-proof-bytes');
  return {ok:true,layout:verifiedLayout};
 }catch{return fail('checkpoint-city-encoding-state');}
}
const nativeStorageWriteCapabilities=new WeakMap();
const city3MigrationAuthorities=new WeakMap();
/** Consumed only by the City3 initial-migration factory. Callers cannot
 * mint a session identity by supplying an independently restored root. */
export function takeCity3MigrationAuthority(capability){
 const value=city3MigrationAuthorities.get(capability);
 if(value)city3MigrationAuthorities.delete(capability);
 return value??null;
}
/** Internal one-shot handoff to the physical writer, never caller supplied bytes. */
export function takeIndependentStorageWriteCapability(capability){
 const value=nativeStorageWriteCapabilities.get(capability);
 if(value)nativeStorageWriteCapabilities.delete(capability);
 return value??null;
}
const exact=(value,keys)=>record(value)&&Object.keys(value).length===keys.length&&keys.every(k=>own(value,k));
const assert=(condition,reason)=>{if(!condition)throw new TypeError(reason);};
function assertJsonTree(value,depth=0,budget={nodes:0},stack=new Set()){
 assert(++budget.nodes<=500000&&depth<=40,'checkpoint-json-bounds');
 if(value===null||typeof value==='boolean')return;
 if(typeof value==='number'){assert(Number.isFinite(value),'checkpoint-nonfinite');return;}
 if(typeof value==='string'){assert(value.length<=100000,'checkpoint-string-bounds');return;}
 assert(typeof value==='object'&&!stack.has(value),'checkpoint-non-json');
 assert(Array.isArray(value)?Object.getPrototypeOf(value)===Array.prototype:[Object.prototype,null].includes(Object.getPrototypeOf(value)),'checkpoint-nonplain');
 stack.add(value);
 if(Array.isArray(value))assert(Object.keys(value).length===value.length,'checkpoint-array');
 for(const [key,item] of Object.entries(value)){
  assert(!['__proto__','constructor','prototype'].includes(key)&&key.length<=300,'checkpoint-property');
  assertJsonTree(item,depth+1,budget,stack);
 }
 stack.delete(value);
}
function nativeEqual(value,safe,label){assert(equal(value,safe),'checkpoint-invalid-'+label);}
const timeAt=(at,max)=>Number.isFinite(at)&&at>=0&&at<=max;
function validatePersonalOwner(root,id,row,clock){
 const a=savedResidentActor(root,id),raw=row.actor;
 assert(exact(raw.needs,['hunger','energy','hygiene','fun','social','bladder'])&&
   exact(raw.position,['x','z'])&&exact(raw.autonomy,['nextAt','enabled'])&&
   timeAt(raw.autonomy.nextAt,1e7)&&typeof raw.event==='string'&&raw.event.length<=600,'checkpoint-personal-shape');
 nativeEqual(raw.personality,restoreProfile(raw.personality),'personality');
 if(row.visual.kind==='cas'){
  const appearance=row.visual.appearance;
  if(appearance.schema===APPEARANCE_SCHEMA)nativeEqual(appearance,restoreRecipe(appearance),'appearance');
  else migrateLegacy(appearance); // strict legacy input, no visual conversion
 }
 const mind=raw.mind;
 assert(Object.keys(mind).every(k=>['memories','emotions','wish','mood','poolRecallAt'].includes(k))&&
   exact(mind.mood,['value','label'])&&Number.isFinite(mind.mood.value)&&mind.mood.value>=0&&mind.mood.value<=100&&
   typeof mind.mood.label==='string'&&mind.mood.label.length<=100,'checkpoint-mind');
 // Mood is derived from environment/work and may legitimately differ in a
 // saved frame. Validate memory, wish, emotion and recall through native
 // restorers on a copy; do not overwrite the actual saved mood or history.
 const shadow=copy(a);
 restoreMind(mind,shadow);
 for(const key of ['memories','emotions','wish'])nativeEqual(mind[key],shadow.mind[key],'mind-'+key);
 if(own(raw,'poolFirstSwimAt'))nativeEqual(raw.poolFirstSwimAt,restorePoolFirstSwimAt(raw,shadow),'pool-first');
 restorePoolRecall(shadow,raw,clock.minutes);
 nativeEqual(mind.poolRecallAt,shadow.mind.poolRecallAt,'pool-recall');
 if(own(raw,'skills'))nativeEqual(raw.skills,restoreSkillProgress(raw.skills,HOBBY_SKILLS),'skills');
 if(own(raw,'createdWorks'))nativeEqual(raw.createdWorks,restoreCreatedWorks(raw.createdWorks,id),'works');
 if(own(raw,'objectOnceLedger'))nativeEqual(raw.objectOnceLedger,restoreObjectOnceLedger(raw.objectOnceLedger),'object-receipts');
 if(own(raw,'sportsFan'))nativeEqual(raw.sportsFan,restoreSportsFan(raw.sportsFan,clock.minutes),'sports-fan');
 if(own(raw,'hobbyHabits'))nativeEqual(raw.hobbyHabits,restoreHobbyHabits(raw.hobbyHabits,id,clock.minutes),'hobby-habits');
 if(own(raw,'workMoodContext'))assert(Number.isInteger(raw.workMoodContext)&&Math.abs(raw.workMoodContext)<=5,'checkpoint-work-mood');
 if(raw.workRecovery!=null)assert(exact(raw.workRecovery,['until','strain'])&&timeAt(raw.workRecovery.until,clock.minutes+180)&&
   Number.isFinite(raw.workRecovery.strain)&&raw.workRecovery.strain>=0,'checkpoint-work-recovery');
}
function validateSharedOwners(root,layout,index,compactWorld=null){
 const s=layout.shared,at=root.minutes,ids=index.ids;
 const compare=(key,safe)=>nativeEqual(s[key],safe,key);
 const ownerView={nextResidentSerial:layout.nextResidentSerial,residentsById:layout.people};
 if(own(s,'characterLibrary'))compare('characterLibrary',restoreCharacterLibrary(s.characterLibrary,ownerView));
 if(own(s,'deletedCharacters'))compare('deletedCharacters',restoreDeletedCharacters(s.deletedCharacters,ownerView,s.characterLibrary,at));
 if(own(s,'dormantKinship'))compare('dormantKinship',restoreDormantKinship(s.dormantKinship,null,s.characterLibrary,s.deletedCharacters,index.membership));
 createPopulationDirectory(root);
 const known=residentHistoryIds(root);
 const graph=restoreSocialGraph(s.socialGraph,ids,null,{now:at,allowed:known});
 compare('socialGraph',graph);
 validateRetiredRomance(graph,root.deletedCharacters);
 setHistoryOnlyPeople(graph,[...archivedResidentIds(root),...deletedResidentIds(root),...ids.filter(id=>index.membership.getDwellingId(id)===null)]);
 root.socialGraph=graph;
 // Legacy relationship is retained only as historical transport. It does
 // not create a resident or own active social progress.
 if(own(s,'relationship'))compare('relationship',loadRelationship(s.relationship,at));
 const c=s.calendar;
 compare('calendar',{...restoreCalendar(c,at),...restoreEventRecords(c),
  holidays:Array.isArray(c?.holidays)?holidayDefinitions({holidays:c.holidays}).filter(h=>c.holidays.some(saved=>saved?.id===h.id)):[],
  reminderReceipts:restoreReminderReceipts(c?.reminderReceipts),weekendDays:restoreWeekendDays(c?.weekendDays)});
 if(compactWorld){
  // The trusted compact restorer already performed the exact native
  // floor/furniture/route inverse; never feed schema2 into the v1 sanitizer.
  compare('world',compactWorld);
  assert(root.world===compactWorld,'checkpoint-compact-world-context');
 }else{
  const construction=restoreConstructionWorld(s.world?.construction);
  compare('world',{construction,furniture:migrateWindowMounts(construction,restoreFurnitureWorld(s.world?.furniture,{ceilingY:BUILD_WALL_HEIGHTS[construction.wallHeightClass||'normal'].value})),
   outdoors:restoreOutdoorsWorld(s.world?.outdoors,construction,at)});
 }
 compare('shop',restoreFurnitureShop(s.shop));
 compare('financialHistory',restoreFinancialHistory(s.financialHistory));
 compare('homeMarket',restoreHomeMarket(s.homeMarket));
 compare('kitchen',restoreKitchen(s.kitchen));
 compare('gardenRewards',restoreGardenRewards(s.gardenRewards));
 compare('gardenRoutine',restoreGardenRoutineForHousehold(root,s.gardenRoutine));
 const milestoneIds=Object.keys(s.gardenMilestones?.byResident||{});
 assert(milestoneIds.every(id=>ids.includes(id)),'checkpoint-garden-owner');
 compare('gardenMilestones',restoreGardenMilestones(s.gardenMilestones,at,milestoneIds));
 compare('poolAutoRoutine',restorePoolRoutineForHousehold(root,s.poolAutoRoutine));
 compare('householdBills',restoreHouseholdBills(s.householdBills,at));
 compare('inventory',restoreInventory(s.inventory,[],ids));
 compare('notificationHistory',restoreNotificationHistory(s.notificationHistory,at));
 compare('sportsWorld',restoreSportsWorld(s.sportsWorld,root));
 if(own(s,'artMarket')){
  compare('artMarket',restoreArtMarket(s.artMarket,at,ids));
  // Active paid rows are checked against the exact actor/session/material
  // receipt after the native actions have been rebound.
 }
 // Career/recruitment scopes are rebound by integrated runtime below.
}
/** Validate restored active work against the existing calendar and durable
 * settlement/needs receipts. No shift is started, paid or auto-resolved
 * by restoration. An inactive person cannot own a live shift. */
function validateCheckpointWork(root,index){
 const state=root.careerSystem,at=root.minutes;
 for(const id of index.ids){
  const c=state.byResident[id],s=c?.currentShift;
  if(!s)continue;
  const planned=plannedCareerShift(root.calendar,c,Math.floor(s.start/1440));
  assert(index.activeIds.includes(id)&&planned&&['id','employmentId','careerId','start','end','hourlyCredits'].every(k=>planned[k]===s[k])&&
   !careerTimeOffForShift(c,s.id),'checkpoint-work-schedule');
  const settled=state.settlementIds.includes(s.id),salary=root.financialHistory?.entries?.find(e=>e.id==='salary:'+s.id);
  if(s.phase==='returning'){
   assert(settled&&c.lastShift?.id===s.id&&c.lastShift.outcome==='worked'&&s.end<=at&&
    c.lastShift.finishedAt===s.end&&(!c.lastShift.salary||salary?.actorId===id&&salary.delta===c.lastShift.salary&&salary.kind==='salary'),'checkpoint-work-settled');
  }else assert(!settled&&!salary&&c.lastShift?.id!==s.id&&at<s.end,'checkpoint-work-replayed');
  if(['waiting','working','returning'].includes(s.phase))
   assert(Number.isFinite(s.departedAt)&&s.departedAt<=at,'checkpoint-work-arrival');
  if(s.phase==='waiting')assert(at<s.start,'checkpoint-work-waiting');
  if(['working','returning'].includes(s.phase)){
   assert(at>=s.start&&s.workNeeds&&s.workNeeds.appliedThrough<=Math.floor(Math.min(at,s.end))&&
     s.workNeeds.appliedThrough>=Math.floor(s.departedAt),'checkpoint-work-watermark');
  }
  if(s.phase!=='pending')assert(!savedResidentActor(root,id).action&&!savedResidentActor(root,id).activitySession,'checkpoint-work-home-action');
  if(s.incident)assert(s.incident.createdAt<=at&&(s.incident.resolvedAt===null||s.incident.resolvedAt<=at),'checkpoint-work-incident');
 }
}
function restoreNativeCheckpoint(layout,returningId=null,newAspiration=null,spatial=null,compactWorld=null){
 assertJsonTree(layout);
 assert(exact(layout,['kind','schema','clock','autonomyEnabled','selectedId','activeDwellingId','nextResidentSerial','linksByResident','kinship','people','shared','runtimeClockByResident']),'checkpoint-layout');
 const index=createDetachedHouseholdIndex(layout,spatial),ids=index.activeIds,s=layout.shared;
 assert(exact(layout.runtimeClockByResident,index.ids),'checkpoint-clocks');
 // A native addressed session and a native call may coexist only for
 // four distinct, currently admitted residents. Each session still passes
 // its own strict native restorer, receipt checks and exact roundtrip below.
 // Legacy socialAction is not admitted by this checkpoint.
 const social=s.additionalSocial,call=s.phoneCalls?.active;
 if(social&&call){
  const endpoints=[social.initiator,social.partner,call.from,call.to];
  assert(new Set(endpoints).size===4&&endpoints.every(id=>ids.includes(id)),'checkpoint-unsupported-session');
 }
 assert(!s.socialAction&&
   index.ids.every(id=>ids.includes(id)||!s.careerSystem?.byResident?.[id]?.currentShift)&&
   index.ids.every(id=>ids.includes(id)||
     (layout.people[id].actor.action===null&&!layout.people[id].actor.activitySession)),'checkpoint-unsupported-session');
 nativeEqual(s.actionQueues,spatial?restoreTravelActionQueues(s.actionQueues,ids,spatialHomeLotId(spatial)):restoreActionQueues(s.actionQueues,ids),'queues');
 // Bootstrap changes only the active actors and a handful of shared
 // session fields. The sole deep ownership copy belongs to
 // createIndependentSoloHousehold, after its complete structural validation.
 // Do not clone the entire dormant registry twice on every strict read.
 const detached={...layout,autonomyEnabled:false,shared:{...s},people:{...layout.people}};
 detached.shared.actionQueues=spatial?upgradeActionQueuesForTravel(newActionQueues(ids),ids,spatialHomeLotId(spatial)):newActionQueues(ids);
 if(spatial)detached.shared.travelGroups=newTravelGroups();
 detached.shared.additionalSocial=null;
 if(s.phoneCalls)detached.shared.phoneCalls={...s.phoneCalls,active:null};
 if(s.careerSystem?.byResident)detached.shared.careerSystem={...s.careerSystem,byResident:{...s.careerSystem.byResident}};
 for(const id of ids){
  const row=layout.people[id],actor={...row.actor,action:null};
  if(own(actor,'activitySession'))actor.activitySession=null;
  detached.people[id]={...row,actor};
  if(s.careerSystem?.byResident?.[id])
   detached.shared.careerSystem.byResident[id]={...s.careerSystem.byResident[id],currentShift:null};
 }
 const root=createIndependentSoloHousehold(detached,spatial);
 // The native constructor performs its usual detached JSON copy. Restore
 // the qualified world brand only inside this transient strict inverse.
 if(compactWorld){
  assert(!spatial&&equal(root.world,compactWorld),'checkpoint-compact-world-context');
  root.world=compactWorld;
 }
 for(const id of index.ids){
  const c=layout.runtimeClockByResident[id];
  assert(c.minutes<=root.minutes&&(!ids.includes(id)||equal(c,layout.clock)),'checkpoint-clock-scope');
  validatePersonalOwner(root,id,layout.people[id],c);
 }
 validateSharedOwners(root,layout,index,compactWorld);
 // Restore the original career owner map BEFORE the native scope binding;
 // only the detached bootstrap copy was stripped of current shift state.
 root.careerSystem=copy(s.careerSystem);
 enableIndependentIntegratedRuntime(root,{autonomy:layout.autonomyEnabled});
 nativeEqual(s.careerSystem,root.careerSystem,'career');
 nativeEqual(s.recruitmentSystem,root.recruitmentSystem,'recruitment');
 assertRecruitmentArchiveOwnership(root);
 root.actionQueues=copy(s.actionQueues);
 if(spatial)root.travelGroups=copy(s.travelGroups);
 for(const id of ids){
  const actor=savedResidentActor(root,id),saved=layout.people[id].actor;
  actor.action=copy(saved.action);
  if(own(saved,'activitySession'))actor.activitySession=copy(saved.activitySession);
 }
 if(s.additionalSocial){
  assert(restoreIndependentSavedSocial(root,copy(s.additionalSocial)),'checkpoint-unsupported-social');
  nativeEqual(s.additionalSocial,root.additionalSocial,'social-session');
 }
 validateCheckpointWork(root,index);
 assert(validateIndependentCheckpointActions(root),'checkpoint-unsupported-action');
 if(s.artMarket)for(const [id,row] of Object.entries(s.artMarket.byResident)){
  if(!row.active)continue;
  const actor=savedResidentActor(root,id);
  assert(ids.includes(id)&&actor?.action?.id==='paint'&&actor.action.paintMode!=='practice'&&
   actor.activitySession?.sessionId===row.active.sessionId,'checkpoint-orphan-art');
 }
 const phone=restorePhoneCalls(s.phoneCalls,root.minutes,residentHistoryIds(root),ids);
 nativeEqual(s.phoneCalls,phone,'phone');
 if(phone.active)assert([phone.active.from,phone.active.to].every(id=>phoneContactStatus(root,id).ok),'checkpoint-phone-endpoints');
 root.phoneCalls=phone;
 nativeEqual(s.sportsSharedWatch,restoreSportsSharedWatch(s.sportsSharedWatch,root),'sports-watch');
 // Reuse the canonical LS/GC restore functions. Expired, unsupported or
 // unrecognized rows lock this checkpoint rather than dropping evidence.
 for(const [key,restore] of [['lifeAspirations',restoreLifeAspirations],['lifeBiography',restoreLifeBiography],
  ['lifeStories',restoreLifeStories],['lifeChains',restoreLifeChains],['lifeOpportunities',restoreLifeOpportunities],
  ['recurringTasks',restoreRecurringTasks],['familyPlans',restoreFamilyPlans]]){
  restore(root,own(s,key)?copy(s[key]):undefined);
  if(key==='lifeAspirations'&&newAspiration!==null){
   nativeEqual(s[key],root[key],key);
   assert(chooseAspiration(root,returningId,newAspiration),'checkpoint-new-aspiration');
   s[key]=copy(root[key]);
  }
  // A return is an explicit lifecycle transition, not a save repair.
  // Native recurring periods may advance for the returning resident ONLY.
  if(key==='recurringTasks'&&returningId!==null){
   const before=copy(s[key]),after=copy(root[key]);
   assert(record(before?.byResident)&&record(after?.byResident)&&own(after.byResident,returningId),'checkpoint-return-tasks');
   delete before.byResident[returningId];delete after.byResident[returningId];
   nativeEqual(before,after,'other-resident-tasks');
   s[key]=copy(root[key]);
  }else nativeEqual(s[key],root[key],key);
 }
 nativeEqual(layout,snapshotIndependentHousehold(root),'roundtrip');
 return root;
}
/** Strict native checkpoint reader; valid means reconstructable in this
 * isolated runtime, not that the production browser supports the format. */
export function restoreIndependentCheckpointBytes(raw,{spatial=null}={}){
 try{
  assert(typeof raw==='string'&&raw.length<=LIMIT,'checkpoint-size');
  const envelope=JSON.parse(raw);
  assert(exact(envelope,['kind','schema','layout'])&&envelope.kind===CHECKPOINT_KIND&&envelope.schema===(spatial?2:CHECKPOINT_SCHEMA)&&envelope.layout?.schema===envelope.schema,'checkpoint-envelope');
  return {ok:true,root:restoreNativeCheckpoint(envelope.layout,null,null,spatial)};
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-unqualified');}
}
/** WORLD-04 B2c.3. Strict compact native checkpoint qualification.
 * This is a detached, narrowly admitted owner slice, not a second live game.
 * The legacy native reader still rejects compact construction. Trusted
 * current topology selects the plan; JSON never grants geometry or a lease.
 * The temporary integrated native root does not escape this function.
 */
const COMPACT_MANUAL_ACTIONS=new Set(['move','bed','fridge','shower','toilet','sofa']);
function compactQueuesEmpty(q){
 return record(q?.byResident)&&record(q?.blockedByResident)&&
  [...Object.values(q.byResident),...Object.values(q.blockedByResident)].every(rows=>Array.isArray(rows)&&!rows.length);
}
function compactManualCommand(command){
 return record(command)&&!own(command,'showerSinging')&&
  (command.type==='move'||command.type==='object'&&command.actionId!=='move'&&COMPACT_MANUAL_ACTIONS.has(command.actionId));
}
function compactCommandWorld(root,id,command){
 if(!compactManualCommand(command))return false;
 const actor=savedResidentActor(root,id);
 if(!actor)return false;
 if(command.type==='move')return isWalkable(command.x,command.z,root.world)&&Boolean(findPath(actor.position,{x:command.x,z:command.z},root.world));
 const item=resolveActionFurniture(root.world,command.actionId,command.targetInstanceId??null);
 if(!item)return false;
 const goals=command.actionId==='bed'?Object.values(BED_SLOTS).map(slot=>furniturePoint(root.world,'bed',slot.approach,item.instanceId)):
  [furnitureActionApproach(root.world,command.actionId,item.instanceId)];
 return goals.some(p=>p&&isWalkable(p.x,p.z,root.world)&&findPath(actor.position,p,root.world));
}
// Preserve the original single-care transport contract at its old executors.
// A broader read-only manual transport proof is not new tick authority.
function legacyCompactCareIntent(layout){
 const ids=Object.keys(layout.people),active=ids.filter(id=>layout.people[id].actor.action!==null),s=layout.shared;
 if(!active.length)return true;
 const id=active[0],a=layout.people[id].actor.action;
 return active.length===1&&ids.length===1&&layout.linksByResident[id].dwellingId===layout.activeDwellingId&&
  !layout.autonomyEnabled&&s.careerSystem?.byResident?.[id]===null&&!s.recruitmentSystem?.byResident?.[id]&&record(a)&&
  ['shower','toilet','sofa'].includes(a.id)&&a.automatic===false&&typeof a.targetInstanceId==='string'&&
  exact(a,['id','phase','elapsed','automatic','targetInstanceId',
   ...(a.phase==='using'&&a.id==='sofa'?['manualFullLeisure']:a.phase==='using'&&own(a,'shortSelfCare')?['shortSelfCare']:[])])&&
  (a.phase!=='using'||a.id!=='sofa'||a.manualFullLeisure===true)&&s.actionQueues?.nextSeq>1;
}
// M3 is a separate ordinary social cohort, never a manual-object action.
function readCompactOwnerCheckpoint(raw,{topology,address}={}){
 try{
  assert(typeof raw==='string'&&raw.length<=LIMIT,'checkpoint-size');
  const envelope=JSON.parse(raw);
  assert(exact(envelope,['kind','schema','layout'])&&envelope.kind===CHECKPOINT_KIND&&envelope.schema===1&&
   envelope.layout?.schema===1,'checkpoint-compact-envelope');
  const trusted=createNeighborhoodTopology();
  assert(trusted.ok&&topology?.ok===true&&topology.catalog===trusted.catalog&&topology.spatial===trusted.spatial&&
   equal(topology.mapping,trusted.mapping),'checkpoint-compact-context');
  assert(exact(address,['householdId','dwellingId','lotId'])&&
   /^[a-z][a-z0-9._-]{0,95}$/.test(address.householdId)&&typeof address.householdId==='string'&&
   /^[a-z][a-z0-9_-]{0,47}$/.test(address.dwellingId)&&typeof address.dwellingId==='string'&&
   typeof address.lotId==='string'&&address.householdId!==trusted.mapping.householdId&&
   address.dwellingId!==trusted.mapping.dwellingId&&address.lotId!==trusted.mapping.lotId,'checkpoint-compact-address');
  const layout=envelope.layout,s=layout.shared;
  assertJsonTree(layout);
  const index=createDetachedHouseholdIndex(layout);
  assert(layout.activeDwellingId===address.dwellingId&&index.ids.every(id=>
   layout.linksByResident[id].dwellingId===null||layout.linksByResident[id].dwellingId===address.dwellingId),
   'checkpoint-compact-residence');
  assert(index.activeIds.every(id=>layout.people[id].visual.kind==='cas'),'checkpoint-compact-cas-required');
  const active=index.ids.filter(id=>layout.people[id].actor.action!==null),emptyQueues=compactQueuesEmpty(s.actionQueues);
  const social=Boolean(s.additionalSocial)||[s.actionQueues?.byResident,s.actionQueues?.blockedByResident]
   .some(lane=>record(lane)&&Object.values(lane).some(rows=>Array.isArray(rows)&&rows.some(c=>c?.type==='social')));
  const manual=!social&&(active.length>0||!emptyQueues);
  if(social)assert(compactOrdinarySocialScope(layout),'checkpoint-compact-social-scope');
  else if(manual){
   assert(index.activeIds.length>=1&&index.activeIds.length<=4&&!layout.autonomyEnabled&&
    index.activeIds.every(id=>layout.people[id].actor.autonomy?.enabled===false&&s.careerSystem?.byResident?.[id]===null&&!s.recruitmentSystem?.byResident?.[id])&&
    active.every(id=>index.activeIds.includes(id)&&record(layout.people[id].actor.action)&&
     layout.people[id].actor.action.automatic===false&&COMPACT_MANUAL_ACTIONS.has(layout.people[id].actor.action.id)&&
     !own(layout.people[id].actor.action,'showerSinging'))&&
    record(s.actionQueues?.byResident)&&record(s.actionQueues?.blockedByResident)&&
    [...Object.values(s.actionQueues.byResident),...Object.values(s.actionQueues.blockedByResident)]
     .every(rows=>Array.isArray(rows)&&rows.every(compactManualCommand)),
    'checkpoint-compact-manual-scope');
  }
  // Keep the earlier single employed cohort exactly separate from manual
  // queues/actions. Quiescent owner data still gets the full native inverse.
  const careerOnly=index.ids.length===1&&index.activeIds.length===1&&active.length===0&&emptyQueues&&
   !layout.autonomyEnabled&&s.careerSystem?.byResident?.[index.activeIds[0]]&&
   !s.recruitmentSystem?.byResident?.[index.activeIds[0]];
  assert(index.ids.every(id=>!layout.people[id].actor.activitySession&&
   (!s.careerSystem?.byResident?.[id]?.currentShift||careerOnly))&&
   !s.socialAction&&(!s.additionalSocial||social)&&!s.phoneCalls?.active&&!s.sportsSharedWatch?.active&&
   !(s.familyPlans?.mealTracks?.length),'checkpoint-compact-active-intent-pending');
  const context=createProspectiveResidentialGeometry(topology,address.lotId);
  assert(context.ok,'checkpoint-compact-context');
  const world=restoreCompactResidentialWorld(s.world,context.geometry);
  assert(world.ok,'checkpoint-compact-'+(world.reason||'world'));
  const root=restoreNativeCheckpoint(layout,null,null,null,world.world);
  if(manual)for(const lane of [s.actionQueues.byResident,s.actionQueues.blockedByResident])
   for(const [id,rows] of Object.entries(lane))for(const command of rows)
    assert(index.activeIds.includes(id)&&compactCommandWorld(root,id,command),'checkpoint-compact-queue-world');
  const directory=createPopulationDirectory(root),restored=snapshotIndependentHousehold(root);
  nativeEqual(layout,restored,'compact-inverse');
  const proof=Object.freeze({ok:true,layout:freezeCheckpointLayout(restored),
   identities:freezeCheckpointLayout(copy(directory.list())),referenceOnlyIds:freezeCheckpointLayout([...directory.referenceOnlyIds])});
  return {ok:true,proof,root,geometry:context.geometry};
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-compact-unqualified');}
}
/** Public transport proof never exposes the executable detached root. */
export function validateCompactOwnerCheckpointBytes(raw,options={}){
 const read=readCompactOwnerCheckpoint(raw,options);
 return read.ok?read.proof:read;
}
/** M2 bounded actor-kernel qualification, never city time/save authority.
 * Typed manual inputs are explicit diagnostic user operations. Nothing here
 * automatically retries, runs a timer, exposes a root, or adopts city state.
 */
export function beginCompactManualQualification(raw,{topology,address,maximumSteps=800}={}){
 try{
  assert(Number.isSafeInteger(maximumSteps)&&maximumSteps>=1&&maximumSteps<=800,'checkpoint-compact-manual-budget');
  const context=Object.freeze({...topology,mapping:freezeCheckpointLayout(copy(topology.mapping))}),owner=freezeCheckpointLayout(copy(address));
  let read=readCompactOwnerCheckpoint(raw,{topology:context,address:owner});
  if(!read.ok)return read;
  let root=read.root;
  const before=read.proof.layout,ids=residentIdsForSimulation(root),s=before.shared;
  assert(!s.additionalSocial&&[s.actionQueues.byResident,s.actionQueues.blockedByResident].every(lane=>Object.values(lane).every(rows=>rows.every(compactManualCommand)))&&
   !before.clock.paused&&!before.autonomyEnabled&&ids.length>=1&&ids.length<=4&&
   ids.every(id=>root.people[id].actor.autonomy.enabled===false&&s.careerSystem.byResident[id]===null&&!s.recruitmentSystem.byResident[id])&&
   !s.familyPlans?.plans?.length&&s.homeMarket?.orders?.length===0&&s.kitchen?.deliveries?.length===0&&s.kitchen?.pantryDeliveries?.length===0&&
   Math.floor(before.clock.minutes/1440)===Math.floor((before.clock.minutes+maximumSteps*.3)/1440)&&before.clock.minutes+maximumSteps*.3<=10000000,
   'checkpoint-compact-manual-qualification-scope');
  const dormant=Object.keys(before.people).filter(id=>!ids.includes(id));
  read=null; // The retained workset has one root reference, released on retirement.
  let steps=0,busy=false;
  function dispose(){root=null;}
  function run(fn){
   if(!root||busy)return fail('checkpoint-compact-manual-retired-or-busy');
   busy=true;
   try{return fn();}catch(e){dispose();return fail(/^checkpoint-/.test(e?.message??'')?e.message:'checkpoint-compact-manual-unqualified');}
   finally{busy=false;}
  }
  function observe(){return ids.map(id=>{
   const a=savedResidentActor(root,id);
   return {id,position:copy(a.position),action:copy(a.action),needs:copy(a.needs),event:a.event,
    pending:copy(root.actionQueues.byResident[id]),blocked:copy(root.actionQueues.blockedByResident[id])};
  });}
  function snapshot(){
   const layout=snapshotIndependentHousehold(root),bytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:1,layout});
   const checked=validateCompactOwnerCheckpointBytes(bytes,{topology:context,address:owner});
   assert(checked.ok,checked.reason||'checkpoint-compact-manual-output');
   nativeEqual(layout,checked.layout,'compact-manual-inverse');
   for(const key of new Set([...Object.keys(s),...Object.keys(layout.shared)]))
    if(!['actionQueues','kitchen','recurringTasks'].includes(key))nativeEqual(s[key],layout.shared[key],'compact-manual-fixed-'+key);
   for(const key of ['selectedId','activeDwellingId','nextResidentSerial','linksByResident','kinship','autonomyEnabled'])
    nativeEqual(before[key],layout[key],'compact-manual-fixed-'+key);
   for(const id of Object.keys(before.people)){
    nativeEqual(before.people[id].identity,layout.people[id].identity,'compact-manual-identity');
    nativeEqual(before.people[id].visual,layout.people[id].visual,'compact-manual-visual');
   }
   for(const id of dormant){
    nativeEqual(before.people[id],layout.people[id],'compact-manual-frozen-person');
    nativeEqual(before.runtimeClockByResident[id],layout.runtimeClockByResident[id],'compact-manual-frozen-clock');
    nativeEqual(s.recurringTasks?.byResident?.[id],layout.shared.recurringTasks?.byResident?.[id],'compact-manual-frozen-task');
   }
   return freezeCheckpointLayout({ok:true,qualificationOnly:true,layout:checked.layout,bytes,steps,observed:observe()});
  }
  const workset=Object.freeze({
   enqueue(residentId,command){
    if(arguments.length!==2)return fail('checkpoint-compact-manual-request');
    return run(()=>{
     if(!ids.includes(residentId)||!compactManualCommand(command))return fail('checkpoint-compact-manual-command');
     const safe=sanitizeQueueCommand(residentId,command,ids);
     if(!safe||!exact(command,Object.keys(safe))||!compactCommandWorld(root,residentId,safe))return fail('checkpoint-compact-manual-command');
     const task=enqueueAction(root.actionQueues,residentId,safe);
     return task?freezeCheckpointLayout({ok:true,task:copy(task)}):fail('checkpoint-compact-manual-queue-full');
    });
   },
   retry(residentId,seq){
    if(arguments.length!==2)return fail('checkpoint-compact-manual-request');
    return run(()=>{
     if(!ids.includes(residentId))return fail('checkpoint-compact-manual-actor');
     const task=retryBlockedAction(root.actionQueues,residentId,seq,root.minutes);
     return task?freezeCheckpointLayout({ok:true,task:copy(task),previousSeq:seq}):fail('checkpoint-compact-manual-no-blocked');
    });
   },
   cancelActor(residentId){
    if(arguments.length!==1)return fail('checkpoint-compact-manual-request');
    return run(()=>ids.includes(residentId)?Object.freeze({ok:true,cancelled:cancelAdditionalResidentAction(root,residentId)}):fail('checkpoint-compact-manual-actor'));
   },
   step(){
    if(arguments.length!==0)return fail('checkpoint-compact-manual-request');
    return run(()=>{
     if(steps>=maximumSteps)return fail('checkpoint-compact-manual-budget');
     const prior=observe();root.minutes+=.3;tickAdditionalResidents(root,.3);steps++;
     const observed=observe();
     for(let i=0;i<ids.length;i++){
      const a=observed[i],b=prior[i],distance=Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z);
      const budget=extraRouteTravelBudget(b.action??a.action,.3)+.065+1e-8,
       staticClear=isClearLine(b.position,a.position,root.world),peerClear=residentCollisionFree(root,a.id,a.position);
      if(!(distance<=budget&&staticClear&&peerClear)){
       dispose();
       return freezeCheckpointLayout({ok:false,reason:'checkpoint-compact-manual-physical',steps,prior,observed,
        failedResidentId:a.id,physical:{distance,budget,staticClear,peerClear}});
      }
     }
     nativeEqual(root.shop,s.shop,'compact-manual-finance');nativeEqual(root.financialHistory,s.financialHistory,'compact-manual-ledger');
     nativeEqual(root.socialGraph,s.socialGraph,'compact-manual-graph');
     return freezeCheckpointLayout({ok:true,qualificationOnly:true,steps,minutes:root.minutes,prior,observed});
    });
   },
   snapshot(){if(arguments.length!==0)return fail('checkpoint-compact-manual-request');return run(snapshot);},
   close(){if(arguments.length!==0)return fail('checkpoint-compact-manual-request');return run(()=>{const result=snapshot();dispose();return result;});},
   dispose(){if(busy||!root)return false;dispose();return true;}
  });
  return Object.freeze({ok:true,qualificationOnly:true,maximumSteps,workset});
 }catch(e){return fail(/^checkpoint-/.test(e?.message??'')?e.message:'checkpoint-compact-manual-unqualified');}
}

/** M3 local native compatibility only. This retained two-adult timeline
 * owns its own native clock/league; it is not a City3 phase or writer.
 * Ordinary social uses the complete native generator and saved restorer.
 */
export function beginCompactSocialQualification(raw,{topology,address,maximumSteps=500}={}){
 try{
  assert(Number.isSafeInteger(maximumSteps)&&maximumSteps>=1&&maximumSteps<=500,'checkpoint-compact-social-budget');
  const context=Object.freeze({...topology,mapping:freezeCheckpointLayout(copy(topology.mapping))}),owner=freezeCheckpointLayout(copy(address));
  let read=readCompactOwnerCheckpoint(raw,{topology:context,address:owner});
  if(!read.ok)return read;
  let root=read.root,geometry=read.geometry;
  const before=read.proof.layout,s=before.shared,ids=Object.keys(before.people);
  // Garden growth belongs to a later local-domain qualification. The
  // disclosed fresh compact fixture has no garden records to advance.
  assert(compactOrdinarySocialScope(before)&&!before.clock.paused&&
   Object.keys(root.world.outdoors?.gardens??{}).length===0&&
   Math.floor(before.clock.minutes/1440)===Math.floor((before.clock.minutes+maximumSteps*.3)/1440)&&
   before.clock.minutes+maximumSteps*.3<=10000000,'checkpoint-compact-social-qualification-scope');
  read=null;
  let steps=0,busy=false;
  function dispose(){root=null;geometry=null;}
  function run(fn){
   if(!root||busy)return fail('checkpoint-compact-social-retired-or-busy');
   busy=true;
   try{return fn();}catch(e){dispose();return fail(/^checkpoint-/.test(e?.message??'')?e.message:'checkpoint-compact-social-unqualified');}
   finally{busy=false;}
  }
  function observe(){return {minutes:root.minutes,social:copy(root.additionalSocial),actors:ids.map(id=>{
   const a=savedResidentActor(root,id);
   return {id,position:copy(a.position),action:copy(a.action),needs:copy(a.needs),event:a.event,
    pending:copy(root.actionQueues.byResident[id]),blocked:copy(root.actionQueues.blockedByResident[id])};
  })};}
  function snapshot(){
   const layout=snapshotIndependentHousehold(root),bytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:1,layout});
   assert(bytes.length<=LIMIT,'checkpoint-size');
   assert(compactOrdinarySocialScope(layout),'checkpoint-compact-social-output-scope');
   for(const key of ['selectedId','activeDwellingId','nextResidentSerial','linksByResident','kinship','autonomyEnabled'])
    nativeEqual(before[key],layout[key],'compact-social-fixed-'+key);
   for(const key of ['world','shop','financialHistory','inventory','careerSystem','recruitmentSystem'])
    nativeEqual(s[key],layout.shared[key],'compact-social-fixed-'+key);
   for(const id of ids){
    nativeEqual(before.people[id].identity,layout.people[id].identity,'compact-social-identity');
    nativeEqual(before.people[id].visual,layout.people[id].visual,'compact-social-visual');
   }
   // Ingress already proved the complete static world and its native
   // routes. Reuse only that exact world/geometry pair; every personal,
   // graph, queue and session field still gets the full native inverse.
   nativeEqual(s.world,root.world,'compact-social-fixed-world');
   assert(compactNativeLotView(geometry,root.world),'checkpoint-compact-world-context');
   const restored=snapshotIndependentHousehold(restoreNativeCheckpoint(layout,null,null,null,root.world));
   nativeEqual(layout,restored,'compact-social-inverse');
   return freezeCheckpointLayout({ok:true,qualificationOnly:true,layout:freezeCheckpointLayout(restored),bytes,steps,observed:observe()});
  }
  const workset=Object.freeze({
   enqueue(initiator,partner,actionId){
    if(arguments.length!==3)return fail('checkpoint-compact-social-request');
    return run(()=>{
     if(steps>=maximumSteps)return fail('checkpoint-compact-social-budget');
     if(!ids.includes(initiator)||!ids.includes(partner)||initiator===partner||!['talk','argue'].includes(actionId)||
      root.additionalSocial||!compactQueuesEmpty(root.actionQueues))return fail('checkpoint-compact-social-command');
     const task=queueAddressedSocial(root,initiator,partner,actionId);
     return task?freezeCheckpointLayout({ok:true,task:copy(task)}):fail('checkpoint-compact-social-command');
    });
   },
   cancel(residentId){
    if(arguments.length!==1)return fail('checkpoint-compact-social-request');
    return run(()=>{
     if(!ids.includes(residentId)||![root.additionalSocial?.initiator,root.additionalSocial?.partner].includes(residentId))
      return fail('checkpoint-compact-social-no-session');
     return Object.freeze({ok:true,cancelled:cancelAddressedSocial(root,residentId)});
    });
   },
   step(){
    if(arguments.length!==0)return fail('checkpoint-compact-social-request');
    return run(()=>{
     if(steps>=maximumSteps)return fail('checkpoint-compact-social-budget');
     const prior=observe(),events=[];
     let observed=null,physical=null;
     steps++;
     try{
      assert(tickIndependentSoloHousehold(root,.3,events)===true,'checkpoint-compact-social-native-step');
      observed=observe();
      for(let i=0;i<ids.length;i++){
       const a=observed.actors[i],b=prior.actors[i],distance=Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z);
       const budget=extraRouteTravelBudget(null,.3)+1e-8,
        staticClear=isClearLine(b.position,a.position,root.world),peerClear=residentCollisionFree(root,a.id,a.position),
        sweptPeerClear=residentSegmentClear(root,a.id,b.position,a.position);
       if(!(distance<=budget&&staticClear&&peerClear&&sweptPeerClear)){
        physical={failedResidentId:a.id,distance,budget,staticClear,peerClear,sweptPeerClear};
        throw Error('checkpoint-compact-social-physical');
       }
      }
      return freezeCheckpointLayout({ok:true,qualificationOnly:true,steps,minutes:root.minutes,prior,observed,events:copy(events)});
     }catch(e){
      if(!observed)try{observed=observe();}catch{}
      dispose();
      return freezeCheckpointLayout({ok:false,reason:/^checkpoint-/.test(e?.message??'')?e.message:'checkpoint-compact-social-native-failure',
       steps,prior,observed,events:copy(events),physical});
     }
    });
   },
   snapshot(){if(arguments.length!==0)return fail('checkpoint-compact-social-request');return run(snapshot);},
   close(){if(arguments.length!==0)return fail('checkpoint-compact-social-request');return run(()=>{const result=snapshot();dispose();return result;});},
   dispose(){if(busy||!root)return false;dispose();return true;}
  });
  return Object.freeze({ok:true,qualificationOnly:true,maximumSteps,workset});
 }catch(e){return fail(/^checkpoint-/.test(e?.message??'')?e.message:'checkpoint-compact-social-unqualified');}
}

/** Detached native command only. No clock, graph allocation or storage authority. */
export function applyCompactOrdinarySocialCommand(raw,{topology,address},kind,actor,partner,actionId){
 let root=null,geometry=null,prior=null,observed=null;
 try{
  const read=readCompactOwnerCheckpoint(raw,{topology,address});if(!read.ok)return read;
  root=read.root;geometry=read.geometry;prior=read.proof.layout;
  const ids=Object.keys(prior.people),expected=copy(prior),q=expected.shared.actionQueues;
  assert(compactOrdinarySocialScope(prior)&&!prior.clock.paused&&ids.includes(actor),'checkpoint-compact-social-command');
  let task=null;
  if(kind==='enqueue'){
   assert(ids.includes(partner)&&actor!==partner&&['talk','argue'].includes(actionId)&&
    !root.additionalSocial&&compactQueuesEmpty(root.actionQueues),'checkpoint-compact-social-command');
   task=queueAddressedSocial(root,actor,partner,actionId);
   assert(task,'checkpoint-compact-social-command');
   nativeEqual(task,{seq:q.nextSeq++,type:'social',targetId:partner,actionId},'compact-social-task');
   q.byResident[actor].push(copy(task));
  }else{
   assert(kind==='cancel'&&partner===undefined&&actionId===undefined&&
    [root.additionalSocial?.initiator,root.additionalSocial?.partner].includes(actor)&&
    cancelAddressedSocial(root,actor)===true,'checkpoint-compact-social-no-session');
   expected.shared.additionalSocial=null;
  }
  observed=snapshotIndependentHousehold(root);
  nativeEqual(observed,expected,'compact-social-command-effects');
  assert(compactOrdinarySocialScope(observed)&&compactNativeLotView(geometry,root.world),'checkpoint-compact-social-output-scope');
  nativeEqual(prior.shared.world,root.world,'compact-social-fixed-world');
  assert(JSON.stringify({kind:CHECKPOINT_KIND,schema:1,layout:observed}).length<=LIMIT,'checkpoint-size');
  const layout=snapshotIndependentHousehold(restoreNativeCheckpoint(observed,null,null,null,root.world));
  nativeEqual(observed,layout,'compact-social-command-inverse');
  return freezeCheckpointLayout({ok:true,layout,task:task?copy(task):null});
 }catch(e){
  if(root&&!observed)try{observed=snapshotIndependentHousehold(root);}catch{}
  return freezeCheckpointLayout({ok:false,reason:e?.message?.startsWith('checkpoint-')?e.message:'checkpoint-compact-social-command',
   nativeReason:e?.message??null,prior,observed});
 }finally{root=null;geometry=null;}
}

/** One detached ordinary social phase at a caller-derived common clock and
 * league. Pure native transport, not a selected predecessor or write token.
 * All personal/shared fields still pass the full native inverse. */
export function advanceCompactOrdinarySocialAtCityClock(raw,options={}){
 return advanceCompactSocial(raw,options,false);
}
export function advanceCompactOrdinarySocialDayRolloverAtCityClock(raw,options={}){
 return advanceCompactSocial(raw,options,true);
}
function advanceCompactSocial(raw,{topology,address,after,sportsWorld},rollover){
 let root=null,geometry=null,prior=null,observed=null,nativeCompleted=false;const events=[];
 try{
  const read=readCompactOwnerCheckpoint(raw,{topology,address});if(!read.ok)return read;
  root=read.root;geometry=read.geometry;const before=read.proof.layout,s=before.shared,ids=Object.keys(before.people);
  assert(compactOrdinarySocialScope(before)&&!before.clock.paused&&after===before.clock.minutes+.3&&
   Math.floor(before.clock.minutes/1440)+(rollover?1:0)===Math.floor(after/1440),'checkpoint-compact-social-step-scope');
  prior=copy(before);
  const advance=rollover?tickDetachedCompactOrdinarySocialDayRolloverAtClock:tickDetachedCompactOrdinarySocialAtClock;
  assert(advance(root,geometry,after,sportsWorld,events)===true,'checkpoint-compact-social-native-step');
  nativeCompleted=true;
  observed=snapshotIndependentHousehold(root);
  assert(compactOrdinarySocialScope(observed),'checkpoint-compact-social-output-scope');
  nativeEqual({...before.clock,minutes:after},observed.clock,'compact-social-clock');
  for(const key of ['selectedId','activeDwellingId','nextResidentSerial','linksByResident','kinship','autonomyEnabled'])
   nativeEqual(before[key],observed[key],'compact-social-fixed-'+key);
  for(const key of ['world','shop','financialHistory','inventory','careerSystem','recruitmentSystem'])
   nativeEqual(s[key],observed.shared[key],'compact-social-fixed-'+key);
  nativeEqual(sportsWorld,observed.shared.sportsWorld,'compact-social-sports');
  for(const id of ids){
   nativeEqual(before.people[id].identity,observed.people[id].identity,'compact-social-identity');
   nativeEqual(before.people[id].visual,observed.people[id].visual,'compact-social-visual');
   const a=before.people[id].actor.position,b=observed.people[id].actor.position;
   assert(Math.hypot(b.x-a.x,b.z-a.z)<=extraRouteTravelBudget(null,.3)+1e-8&&isClearLine(a,b,root.world)&&
    residentCollisionFree(root,id,b)&&residentSegmentClear(root,id,a,b),'checkpoint-compact-social-physical');
  }
  nativeEqual(s.world,root.world,'compact-social-fixed-world');
  assert(compactNativeLotView(geometry,root.world),'checkpoint-compact-world-context');
  const bytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:1,layout:observed});assert(bytes.length<=LIMIT,'checkpoint-size');
  const layout=snapshotIndependentHousehold(restoreNativeCheckpoint(observed,null,null,null,root.world));
  nativeEqual(observed,layout,'compact-social-inverse');
  return freezeCheckpointLayout({ok:true,qualificationOnly:true,layout,events:copy(events),eventCount:events.length});
 }catch(e){
  if(root&&observed===null)try{observed=snapshotIndependentHousehold(root);}catch{}
  return freezeCheckpointLayout({ok:false,reason:/^(checkpoint-|city3-)/.test(e?.message??'')?e.message:'checkpoint-compact-social-step-unqualified',
   nativeReason:typeof e?.message==='string'?e.message:null,prior,observed,events:copy(events),
   eventsCompleteness:nativeCompleted?'native-phase-returned':'native-phase-not-confirmed'});
 }
 finally{root=null;geometry=null;}
}

/** B2c.7: a bounded, non-persistable compact local-phase witness.
 * Both paths run the existing native FIFO/actor executor. The intermediate
 * checkpoint is restored by the SAME strict inverse. B2c.8 admits the
 * qualified care states as transport, not independent city time.
 * The temporary clock represents a test interval, NOT city time authority.
 * Do not call this from the installed game, UI or scheduler.
 */
export function qualifyCompactLocalAction(raw,{topology,address,residentId,target}={}){
 try{
  const verified=validateCompactOwnerCheckpointBytes(raw,{topology,address});
  if(!verified.ok)return verified;
  const before=verified.layout,s=before.shared,id=residentId;
  assert(exact(target,['lotId','kind','id','actionId','slot'])&&target.lotId===address.lotId&&
   target.kind==='furniture'&&typeof target.id==='string'&&target.slot===null&&
   ['shower','toilet','sofa'].includes(target.actionId),'checkpoint-compact-local-target');
  assert(typeof id==='string'&&own(before.people,id)&&before.linksByResident[id]?.dwellingId===address.dwellingId&&
   Object.keys(before.people).length===1&&before.people[id].actor.action===null&&compactQueuesEmpty(s.actionQueues)&&!before.autonomyEnabled&&!before.clock.paused&&
   s.careerSystem?.byResident?.[id]===null&&!s.recruitmentSystem?.byResident?.[id]&&
   Math.floor(before.clock.minutes/1440)===Math.floor((before.clock.minutes+120)/1440),
   'checkpoint-compact-local-scope');
  const g=createProspectiveResidentialGeometry(topology,address.lotId);
  assert(g.ok,'checkpoint-compact-context');
  const actionId=target.actionId,needKey={shower:'hygiene',toilet:'bladder',sofa:'fun'}[actionId];
  const worldFor=layout=>{
   const w=restoreCompactResidentialWorld(layout.shared.world,g.geometry);
   assert(w.ok,'checkpoint-compact-local-world');return w.world;
  };
  const makeRoot=layout=>restoreNativeCheckpoint(copy(layout),null,null,null,worldFor(layout));
  function run(reload){
   let root=makeRoot(before),actor=savedResidentActor(root,id),midpoint=null,walking=0,using=0,steps=0;
   assert(enqueueAction(root.actionQueues,id,{type:'object',actionId,targetInstanceId:target.id}),
    'checkpoint-compact-local-queue');
   const started=dispatchAdditionalResidentQueues(root);
   assert(started.length===1&&started[0].residentId===id&&actor.action?.id===actionId&&
    actor.action.targetInstanceId===target.id&&actor.action.phase==='walking','checkpoint-compact-local-start');
   const start=copy(actor.position),initialNeed=actor.needs[needKey];
   const walkingSnapshot=snapshotIndependentHousehold(root);let midpointSteps=0;
   // Fixed native reference step; no alternate need or walking formula.
   for(;steps<400&&actor.action;steps++){
    const prior=actor.action;
    if(prior.phase==='walking')walking++;
    if(prior.phase==='using')using++;
    root.minutes+=.3;
    tickAdditionalResidents(root,.3);
    assert(root.minutes<=before.clock.minutes+120.000001,'checkpoint-compact-local-budget');
    assert(actor.action===null||actor.action.id===actionId&&actor.action.targetInstanceId===target.id,
     'checkpoint-compact-local-action');
    if(!midpoint&&actor.action?.phase==='using'&&actor.action.elapsed>=.6){
     midpoint=snapshotIndependentHousehold(root);
     midpointSteps=steps+1;
     // A real active native snapshot; it is not standalone city time authority.
     const rebuilt=makeRoot(midpoint);
     nativeEqual(midpoint,snapshotIndependentHousehold(rebuilt),'compact-local-midpoint');
     if(reload){root=rebuilt;actor=savedResidentActor(root,id);}
    }
   }
   assert(!actor.action&&walking>0&&using>0&&midpoint&&steps<400&&
    actor.event.endsWith(' — готово'),'checkpoint-compact-local-completion');
   assert(!equal(start,actor.position)&&actor.needs[needKey]>initialNeed&&
    (actionId!=='toilet'||actor.needs.bladder===100),'checkpoint-compact-local-benefit');
   const after=snapshotIndependentHousehold(root),bytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:1,layout:after});
   const checked=validateCompactOwnerCheckpointBytes(bytes,{topology,address});
   assert(checked.ok,checked.reason||'checkpoint-compact-local-inverse');
   const expected=copy(s);
   // Native leisure may settle a recurring task. No other shared/global
   // subsystem may mutate during this local-only qualification interval.
   expected.actionQueues=copy(after.shared.actionQueues);
   if(actionId==='sofa')expected.recurringTasks=copy(after.shared.recurringTasks);
   nativeEqual(expected,after.shared,'compact-local-shared-scope');
   assert(after.shared.actionQueues.nextSeq===s.actionQueues.nextSeq+1&&
    after.shared.actionQueues.byResident[id].length===0&&
    after.shared.actionQueues.blockedByResident[id].length===0,'checkpoint-compact-local-fifo');
   nativeEqual(before.people[id].identity,after.people[id].identity,'compact-local-identity');
   nativeEqual(before.people[id].visual,after.people[id].visual,'compact-local-visual');
   nativeEqual(before.linksByResident,after.linksByResident,'compact-local-membership');
   return {layout:checked.layout,walkingSnapshot:freezeCheckpointLayout(walkingSnapshot),midpoint:freezeCheckpointLayout(midpoint),midpointSteps,steps,walking,using,
    initialNeed,finalNeed:actor.needs[needKey],start,end:copy(actor.position),event:actor.event};
  }
  const uninterrupted=run(false),resumed=run(true);
  nativeEqual(uninterrupted,resumed,'compact-local-resume-parity');
  // Independent ordinary-native one-step oracle for the later city phase
  // adapter. This root is detached and never becomes a city authority.
  const oracle=makeRoot(uninterrupted.walkingSnapshot);
  advanceHouseholdRuntime(oracle,.3);
  const referenceNext=snapshotIndependentHousehold(oracle);
  return freezeCheckpointLayout({ok:true,qualificationOnly:true,...uninterrupted,referenceNext});
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-compact-local-unqualified');}
}
/** B2c.9: one narrow compact owner phase on the common city interval.
 * Strict detached input/output only. The caller must derive after and the
 * league image from the same controlled native predecessor transaction.
 * No general effect owner, independent save, clock setter or runtime root
 * is returned; the city projector must still validate ALL owner layouts.
 */
function requireCompactCareStepScope(before,address,after,rollover=false){
 const s=before.shared,id=before.selectedId;
 assert(Object.keys(before.people).length===1&&before.linksByResident[id]?.dwellingId===address.dwellingId&&
  compactQueuesEmpty(s.actionQueues)&&legacyCompactCareIntent(before)&&
  !before.autonomyEnabled&&!before.clock.paused&&after===before.clock.minutes+.3&&
  Math.floor(before.clock.minutes/1440)+(rollover?1:0)===Math.floor(after/1440)&&
  s.careerSystem?.byResident?.[id]===null&&!s.recruitmentSystem?.byResident?.[id]&&
  s.homeMarket?.orders?.length===0&&s.kitchen?.deliveries?.length===0&&s.kitchen?.pantryDeliveries?.length===0,
  'checkpoint-compact-step-scope');
}
// B2c.15: one-use, read-only transport proof from the same strict native
// output inverse. No executable root, lease or write authority is retained.
const compactCareOutputProofs=new WeakMap();
export function takeVerifiedCompactCareOutput(result,raw,{topology,address}={}){
 const meta=compactCareOutputProofs.get(result);
 if(!meta)return null;
 compactCareOutputProofs.delete(result);
 if(typeof raw!=='string'||raw!==meta.raw||topology?.ok!==true||
  topology.catalog!==meta.catalog||topology.spatial!==meta.spatial||
  !equal(topology.mapping,meta.mapping)||!equal(address,meta.address))return null;
 return meta.proof;
}
function stepCompactCareRoot(root,geometry,before,{topology,address,after,sportsWorld},retainProof=false,referenceRoot=null,trace=null){
 const s=before.shared,id=before.selectedId,events=trace?.events??[];
 if(referenceRoot===null)tickDetachedCompactCareAtClock(root,geometry,after,sportsWorld,events);
 else tickDetachedCompactCareDayRolloverAtClock(root,geometry,after,sportsWorld,events);
 if(trace)trace.completed=true;
 const layout=snapshotIndependentHousehold(root);
 if(referenceRoot!==null){
  // The fresh independent native root runs its own clock and league driver.
  // Never reuse the candidate league image or any mutable candidate root.
  const referenceEvents=[];
  assert(tickIndependentSoloHousehold(referenceRoot,.3,referenceEvents)===true,'checkpoint-compact-rollover-reference');
  const reference=snapshotIndependentHousehold(referenceRoot);
  assert(JSON.stringify(reference)===JSON.stringify(layout),'checkpoint-compact-rollover-reference-bytes');
  nativeEqual(events,referenceEvents,'compact-rollover-reference-events');
 }
 assert(layout.clock.minutes===after,'checkpoint-compact-step-clock');
 nativeEqual({...before.clock,minutes:after},layout.clock,'compact-step-clock');
 for(const key of ['world','shop','financialHistory','homeMarket','careerSystem','recruitmentSystem',
   'characterLibrary','deletedCharacters','dormantKinship','socialGraph','calendar','artMarket','actionQueues'])
  nativeEqual(s[key],layout.shared[key],'compact-step-'+key);
 nativeEqual(sportsWorld,layout.shared.sportsWorld,'compact-step-sports');
 nativeEqual(before.people[id].identity,layout.people[id].identity,'compact-step-identity');
 nativeEqual(before.people[id].visual,layout.people[id].visual,'compact-step-visual');
 for(const key of ['kind','schema','autonomyEnabled','selectedId','activeDwellingId','nextResidentSerial','linksByResident','kinship'])
  nativeEqual(before[key],layout[key],'compact-step-'+key);
 const raw=JSON.stringify({kind:CHECKPOINT_KIND,schema:1,layout});
 const checked=validateCompactOwnerCheckpointBytes(raw,{topology,address});
 assert(checked.ok,checked.reason||'checkpoint-compact-step-inverse');
 const result=freezeCheckpointLayout({ok:true,layout:checked.layout,eventCount:events.length});
 if(retainProof)compactCareOutputProofs.set(result,Object.freeze({raw,proof:checked,
  catalog:topology.catalog,spatial:topology.spatial,mapping:freezeCheckpointLayout(copy(topology.mapping)),
  address:freezeCheckpointLayout(copy(address))}));
 return result;
}
export function advanceCompactCareOwnerAtCityClock(raw,options={}){
 return advanceCompactCareOwnerAtCityClockImpl(raw,options,false);
}
/** B2c.17 qualification-only cold rollover. Two independently restored
 * native roots must agree; no working root, save or time authority escapes. */
export function advanceCompactCareOwnerDayRolloverAtCityClock(raw,options={}){
 return advanceCompactCareOwnerAtCityClockImpl(raw,options,true);
}
function advanceCompactCareOwnerAtCityClockImpl(raw,{topology,address,after,sportsWorld},rollover){
 try{
  const verified=validateCompactOwnerCheckpointBytes(raw,{topology,address});
  if(!verified.ok)return verified;
  const before=verified.layout;
  requireCompactCareStepScope(before,address,after,rollover);
  const s=before.shared;
  const g=createProspectiveResidentialGeometry(topology,address.lotId);
  assert(g.ok,'checkpoint-compact-context');
  const w=restoreCompactResidentialWorld(s.world,g.geometry);
  assert(w.ok,'checkpoint-compact-world');
  const root=restoreNativeCheckpoint(copy(before),null,null,null,w.world);
  let referenceRoot=null;
  if(rollover){
   const reference=readCompactOwnerCheckpoint(raw,{topology,address});
   assert(reference.ok,'checkpoint-compact-rollover-reference');
   referenceRoot=reference.root;
   nativeEqual(snapshotIndependentHousehold(referenceRoot),before,'compact-rollover-reference-ingress');
  }
  return stepCompactCareRoot(root,g.geometry,before,{topology,address,after,sportsWorld},false,referenceRoot);
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-compact-step-unqualified');}
}

/** B2c.13: bounded transient compact native workset. Its root exists
 * only in this closure; no session, storage authority, arbitrary actor
 * input or executable root is exposed. The existing strict inverse is
 * required for ingress and for EVERY produced snapshot. */
export function beginDetachedCompactCareWorkset(raw,{topology,address}={}){
 try{
  const context=Object.freeze({...topology,mapping:freezeCheckpointLayout(copy(topology.mapping))});
  const owner=freezeCheckpointLayout(copy(address));
  let read=readCompactOwnerCheckpoint(raw,{topology:context,address:owner});
  if(!read.ok)return read;
  assert(!read.proof.layout.shared.additionalSocial&&compactQueuesEmpty(read.proof.layout.shared.actionQueues)&&legacyCompactCareIntent(read.proof.layout),'checkpoint-compact-workset-scope');
  let root=read.root,geometry=read.geometry,before=read.proof.layout,remaining=3,busy=false;
  read=null;
  function close(){root=null;geometry=null;before=null;remaining=0;}
  return Object.freeze({ok:true,next(after,sportsWorld){
   if(arguments.length!==2||remaining===0||busy)return fail('checkpoint-compact-workset-request');
   busy=true;
   try{
    requireCompactCareStepScope(before,owner,after);
    nativeEqual(before,snapshotIndependentHousehold(root),'compact-workset-predecessor');
    const next=stepCompactCareRoot(root,geometry,before,{topology:context,address:owner,after,sportsWorld},true);
    before=next.layout;remaining--;
    if(remaining===0)close();
    return next;
   }catch(e){
    close();
    return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-compact-step-unqualified');
   }finally{busy=false;}
  },close(){if(busy)return false;close();return true;}});
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-compact-step-unqualified');}
}
function prepareCheckpointWrite(root,retainCityCandidate=false){
 try{
  assert(isIndependentIntegratedHousehold(root),'checkpoint-unbranded');
  assertJsonTree(root);
  const layout=snapshotIndependentHousehold(root);
  const bytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:layout.schema,layout});
  const checked=restoreIndependentCheckpointBytes(bytes,{spatial:spatialContext(root)});
  if(!checked.ok)return checked;
  const proposal=Object.freeze({ok:true,bytes});
  checkpointProposals.set(proposal,{root,lineage:checkpointLineage.get(root)??null,
   verifiedBytes:bytes,encodingAvailable:true,
   // Only the synchronous ordinary City write retains this unexposed detached
   // root. Taking it does not consume proposal authority or change retry rules.
   cityCandidate:retainCityCandidate?checked.root:null,
   encodingRoot:retainCityCandidate?checked.root:null});
  return proposal;
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-unqualified');}
}
export function prepareIndependentCheckpointWrite(root){
 return prepareCheckpointWrite(root);
}
/** Versioned pure conversion from the actual strict schema1 owner. The
 * selected-save/lease authority remains the storage session. */
export function upgradeIndependentCheckpointForTravel(root,spatial){
 try{
  assert(!spatialContext(root)&&spatialHomeLotId(spatial),'checkpoint-spatial-upgrade');
  const base=prepareIndependentCheckpointWrite(root);if(!base.ok)return base;
  const layout=JSON.parse(base.bytes).layout,index=createDetachedHouseholdIndex(layout);
  layout.schema=2;
  layout.shared.actionQueues=upgradeActionQueuesForTravel(layout.shared.actionQueues,index.activeIds,spatialHomeLotId(spatial));
  assert(layout.shared.actionQueues,'checkpoint-spatial-queues');
  layout.shared.travelGroups=newTravelGroups();
  for(const id of index.activeIds)layout.people[id].actor.place={kind:'lot',lotId:spatialHomeLotId(spatial)};
  const next=restoreNativeCheckpoint(layout,null,null,spatial);
  nativeEqual(snapshotIndependentHousehold(next),layout,'spatial-upgrade');
  return {ok:true,root:next,layout};
 }catch(e){return fail(e?.message?.startsWith('checkpoint-')?e.message:'checkpoint-spatial-upgrade');}
}
/** Missing top-level fields from earlier feature generations may be supplied
 * only by the existing v1 loader. Never accept a change to any saved value,
 * an unclassified property, an absent actor or a repaired/dropped live intent.
 * No general load-and-discard migration. Original bytes remain the lineage. */
const ADDITIVE_V1_FIELDS=Object.freeze(['notificationHistory','poolAutoRoutine','gardenMilestones','recruitmentSystem',
 'homeMarket','gardenRewards','sportsSharedWatch','phoneCalls']);
function qualifiedAdditiveV1(source,normalized){
 if(!record(source.otherSim))return false;
 const comparable=copy(normalized);
 for(const key of ADDITIVE_V1_FIELDS)if(!own(source,key))delete comparable[key];
 return equal(source,comparable);
}
export function prepareIndependentCheckpointMigration(raw){
 try{
  const layout=validatedLayout(raw),source=JSON.parse(raw),normalized=reassembleLoadedV1Household(layout);
  const canonical=equal(source,normalized);
  if(!canonical&&!qualifiedAdditiveV1(source,normalized))
   return fail('checkpoint-v1-normalization-required');
  // The strict native checkpoint reader can already restore more actions
  // than the earlier live-migration pilot (work, hobby receipts, automatic
  // care and qualified addressed sessions). Reuse it, not another executor.
  const native=copy(layout);
  delete native.v1Transport;
  native.runtimeClockByResident=Object.fromEntries(Object.keys(native.people).map(id=>{
   const a=savedResidentActor(normalized,id);
   return [id,Object.fromEntries(['version','minutes','speed','paused'].map(k=>[k,a[k]]))];
  }));
  let root;
  try{root=restoreNativeCheckpoint(native);}
  catch(e){
   // Previously qualified canonical live migration aligns legacy active actor
   // clocks using the original household clock contract. Preserve that path;
   // it still refuses every unsupported action/session and must pass the new
   // exact checkpoint reader before a write is authorized.
   const prior=canonical?prepareIndependentLiveRuntimeFromV1(raw):null;
   if(!prior?.ok)return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-v1-unqualified');
   root=prior.root;
  }
  checkpointLineage.set(root,{source:raw,previous:null});
  const proposal=prepareIndependentCheckpointWrite(root);
  return proposal.ok?{ok:true,root,proposal}:proposal;
 }catch{return fail('checkpoint-v1-unqualified');}
}
/** Write only the separate candidate key. Original v1 bytes and a prior valid
 * candidate are never removed. On quota, stale source or readback failure the
 * caller must keep its old live root. Single-key localStorage atomicity is not
 * a cross-tab compare-and-swap; do not activate in multiple tabs. */
export function commitIndependentCheckpoint(storage,sourceKey,key,expectedV1,expectedPrevious,proposal){
 const meta=checkpointProposals.get(proposal);
 if(!validKeys(sourceKey,key)||typeof expectedV1!=='string'||
   !(expectedPrevious===null||typeof expectedPrevious==='string')||!meta?.lineage||
   meta.lineage.source!==expectedV1||meta.lineage.previous!==expectedPrevious||
   checkpointLineage.get(meta.root)!==meta.lineage)return fail('invalid-checkpoint-proposal');
 try{
  assertJsonTree(meta.root);
  const current=JSON.stringify({kind:CHECKPOINT_KIND,schema:CHECKPOINT_SCHEMA,layout:snapshotIndependentHousehold(meta.root)});
  if(current!==proposal.bytes)return fail('stale-runtime');
  if(storage.getItem(sourceKey)!==expectedV1)return fail('stale-source');
  if(storage.getItem(key)!==expectedPrevious)return fail('stale-checkpoint');
  if(expectedPrevious!==null&&!restoreIndependentCheckpointBytes(expectedPrevious).ok)return fail('checkpoint-locked');
  if(expectedPrevious!==proposal.bytes)storage.setItem(key,proposal.bytes);
  if(storage.getItem(key)!==proposal.bytes)return fail('checkpoint-readback');
  if(storage.getItem(sourceKey)!==expectedV1)return fail('stale-source');
  checkpointLineage.set(meta.root,{source:expectedV1,previous:proposal.bytes});
  return {ok:true,bytes:proposal.bytes};
 }catch(e){return fail(e?.name==='QuotaExceededError'||e?.code===22||e?.code===1014?'quota':'storage-failed');}
}
/** Continuation requires the independently retained original v1 bytes.
 * This is not a startup selector or an automatic fallback to an old save. */
export function readIndependentCheckpoint(storage,sourceKey,key,expectedV1){
 if(!validKeys(sourceKey,key)||typeof expectedV1!=='string')return {status:'locked',reason:'invalid-source'};
 try{
  if(!inspectV1Save(JSON.parse(expectedV1)).ok||storage.getItem(sourceKey)!==expectedV1)return {status:'locked',reason:'stale-source'};
  const raw=storage.getItem(key);
  if(raw===null)return {status:'missing'};
  const checked=restoreIndependentCheckpointBytes(raw);
  if(!checked.ok)return {status:'locked',reason:checked.reason};
  if(storage.getItem(sourceKey)!==expectedV1||storage.getItem(key)!==raw)return {status:'locked',reason:'stale-checkpoint'};
  checkpointLineage.set(checked.root,{source:expectedV1,previous:raw});
  return {status:'valid',root:checked.root,bytes:raw};
 }catch{return {status:'locked',reason:'unreadable-checkpoint'};}
}


/** Residence transactions retain the same saved actor/identity/history owner.
 * An unhoused owner is not a runtime participant and is NOT a second library
 * profile. No global limit, no actor recreation, no default legacy resident.
 * Only the active dwelling is supported here; zero residents and switching
 * to another lot are deliberately separate release gates. */
const residenceProposals=new WeakMap();
function resumeSavedPerson(layout,id,point){
 const actor=layout.people[id].actor,at=layout.clock.minutes,old=layout.runtimeClockByResident[id].minutes;
 assert(old<=at,'checkpoint-return-clock');
 if(old<at){
  const career=layout.shared.careerSystem,contract=career.byResident[id];
  if(contract){
   const resumed=reconcileDormantCareerLeave(contract,career.portableLeave[id],at,layout.shared.financialHistory);
   assert(resumed.ok,'checkpoint-return-career-'+resumed.reason);
   career.byResident[id]=resumed.contract;career.portableLeave[id]=resumed.portableLeave;
  }
  // Existing native expiry policy applies on return, never while absent.
  // Needs, durable memories, skills, created works, employment identity and
  // completed receipts are not simulated/replayed during this gap.
  const projected={...copy(actor),...layout.clock},previous=copy(actor);
  restoreMind(previous.mind,projected);
  if(own(previous,'poolFirstSwimAt'))restorePoolFirstSwimAt(previous,projected);
  restorePoolRecall(projected,previous,at);
  actor.mind=projected.mind;
  if(own(actor,'hobbyHabits')){
   const habits=restoreHobbyHabits(actor.hobbyHabits,id,at);
   if(habits)actor.hobbyHabits=habits;else delete actor.hobbyHabits;
  }
  if(own(actor,'sportsFan'))actor.sportsFan=restoreSportsFan(actor.sportsFan,at);
  if(actor.workRecovery?.until<at)actor.workRecovery=null;
 }
 for(const [key,restore] of [['gardenRoutine',restoreGardenRoutine],['poolAutoRoutine',restorePoolAutoRoutine]]){
  const routine=layout.shared[key];
  assert(record(routine?.byResident)&&own(routine.byResident,id),'checkpoint-return-routine');
  routine.byResident[id]=restore({...routine,dayIndex:Math.floor(old/1440)},at,[id]).byResident[id];
 }
 actor.position={x:point.x,z:point.z};
 actor.autonomy.enabled=layout.autonomyEnabled;
 actor.autonomy.nextAt=Math.max(at,actor.autonomy.nextAt);
 layout.runtimeClockByResident[id]=copy(layout.clock);
 layout.linksByResident[id].dwellingId=layout.activeDwellingId;
 layout.shared.actionQueues.byResident[id]=[];
 layout.shared.actionQueues.blockedByResident[id]=[];
}
export function prepareIndependentResidenceCommand(root,command){
 if(!isIndependentIntegratedHousehold(root)||!record(command)||!['move-out','readmit'].includes(command.type)||
   typeof command.id!=='string')return fail('invalid-residence-command');
 const {id,type}=command;
 if(type==='move-out'&&command.confirmed!==true)return fail('confirmation-required');
 try{
  const base=prepareIndependentCheckpointWrite(root);
  if(!base.ok)return base;
  const spatial=spatialContext(root);
  if(spatial&&type==='move-out'&&(!residentAtHome(root,id)||Object.values(root.travelGroups.byId).some(g=>g.participants.some(p=>p.residentId===id))))return fail('spatial-residence-busy');
  const restored=restoreIndependentCheckpointBytes(base.bytes,{spatial});
  if(!restored.ok)return restored;
  const candidate=restored.root,directory=createPopulationDirectory(candidate),entry=directory.get(id);
  const local=directory.getDwellingResidents(candidate.activeDwellingId);
  let layout,returningId=null,cancelled=null;
  if(type==='move-out'){
   if(entry?.status!=='resident'||!own(candidate.people,id))return fail('not-active-resident');
   if(local.length===1)return fail('last-resident');
   const result=cancelIndependentResidenceIntents(candidate,id);
   if(!result.ok)return result;
   cancelled=result.cancelled;
   layout=snapshotIndependentHousehold(candidate);
   layout.linksByResident[id].dwellingId=null;
   if(spatial)delete layout.people[id].actor.place;
   delete layout.shared.actionQueues.byResident[id];delete layout.shared.actionQueues.blockedByResident[id];
   if(layout.selectedId===id)layout.selectedId=local.find(who=>who!==id);
  }else{
   if(entry?.status!=='unhoused'||!own(candidate.people,id))return fail('not-independent-former-resident');
   if(local.length>=4)return fail('house-full');
   const visual=candidate.people[id].visual;
   if(visual.kind!=='legacy'&&(visual.kind!=='cas'||!qualifiedRuntimeAppearance(visual.appearance)))return fail('unsupported-appearance');
   const point=findResidentAdmissionPoint(candidate,id);
   if(!point)return fail('no-safe-start');
   layout=snapshotIndependentHousehold(candidate);
   resumeSavedPerson(layout,id,point);returningId=id;
   if(spatial)layout.people[id].actor.place={kind:'lot',lotId:spatialHomeLotId(spatial)};
  }
  const next=restoreNativeCheckpoint(layout,returningId,null,spatial);
  const nextDir=createPopulationDirectory(next);
  assert(nextDir.get(id)?.status===(type==='move-out'?'unhoused':'resident'),'checkpoint-residence-status');
  // The target stays the same actual person, and the unrelated shared world,
  // wallet, journal, roster identities and clocks are invariant.
  for(const key of ['shop','financialHistory','world','kitchen','socialGraph'])nativeEqual(root[key],next[key],'residence-'+key);
  for(const who of Object.keys(root.people)){
   nativeEqual(root.people[who].identity,next.people[who].identity,'residence-identity');
   nativeEqual(root.people[who].visual,next.people[who].visual,'residence-visual');
   if(who!==id)nativeEqual(root.people[who].actor,next.people[who].actor,'residence-other-actor');
  }
  const lineage=checkpointLineage.get(root);
  if(lineage)checkpointLineage.set(next,lineage);
  const proposal=prepareIndependentCheckpointWrite(next);
  if(!proposal.ok)return proposal;
  const prepared=Object.freeze({ok:true,id,type,cancelled,proposal});
  residenceProposals.set(prepared,{root,base:base.bytes,next,lineage});
  return prepared;
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'residence-unqualified');}
}
/** A stale live snapshot or failed storage write does not replace the game.
 * The caller adopts the returned root only after exact candidate readback. */
export function commitIndependentResidenceCommand(root,prepared,storage,sourceKey,key){
 const meta=residenceProposals.get(prepared);
 if(!meta||meta.root!==root||!meta.lineage||checkpointLineage.get(root)!==meta.lineage)return fail('invalid-residence-proposal');
 const actual=prepareIndependentCheckpointWrite(root);
 if(!actual.ok||actual.bytes!==meta.base)return fail('stale-residence-state');
 const result=commitIndependentCheckpoint(storage,sourceKey,key,meta.lineage.source,meta.lineage.previous,prepared.proposal);
 if(!result.ok)return result;
 checkpointLineage.delete(root);residenceProposals.delete(prepared);
 return {ok:true,root:meta.next,bytes:result.bytes,id:prepared.id};
}



/** Create or first-admit a profile using the same immutable proposal/commit
 * discipline as a residence transaction. An archived life is NOT a first
 * admission: it must use the dedicated archive conversion path. */
function initializeNewOwner(layout,id,profile,point,familyId){
 const s=layout.shared,at=layout.clock.minutes;
 const actor=newGame(profile.personality);
 Object.assign(actor,layout.clock);
 actor.position={x:point.x,z:point.z};
 actor.autonomy={enabled:layout.autonomyEnabled,nextAt:at};
 actor.mind=createMind(at);refreshMind(actor,layout.shared.world);
 const personal=Object.fromEntries(Object.entries(actor).filter(([k])=>!['version','minutes','speed','paused'].includes(k)));
 layout.people[id]={id,identity:copy(profile.identity),visual:{kind:'cas',appearance:restoreResidentAppearance(profile.appearance)},actor:personal};
 layout.linksByResident[id]={familyId,dwellingId:layout.activeDwellingId};
 layout.runtimeClockByResident[id]=copy(layout.clock);
 s.actionQueues.byResident[id]=[];s.actionQueues.blockedByResident[id]=[];
 for(const [map,value] of [[s.careerSystem.byResident,null],[s.careerSystem.incidentHistory,[]],
   [s.careerSystem.endedContracts,[]],[s.careerSystem.portableLeave,0],[s.careerSystem.professionalGoals.byResident,{}],
   [s.recruitmentSystem.byResident,null],[s.recruitmentSystem.history,[]],[s.recruitmentSystem.cooldowns,{}]]){
  assert(record(map)&&!own(map,id),'checkpoint-new-owner-collision');map[id]=value;
 }
 assert(registerPerson(s.socialGraph,id)&&setLifeStage(s.socialGraph,id,'adult'),'checkpoint-new-graph');
 s.gardenRoutine.byResident[id]=restoreGardenRoutine(null,at,[id]).byResident[id];
 s.poolAutoRoutine.byResident[id]=restorePoolAutoRoutine(null,at,[id]).byResident[id];
 if(s.artMarket){
  const blank=newArtMarket(at,[id]);
  assert(blank&&!own(s.artMarket.byResident,id),'checkpoint-new-art');
  s.artMarket.byResident[id]=blank.byResident[id];
 }
}
/** Inactive WORLD-04 first residence initializer. No ID allocation, existing
 * resident transport, V1/demo actor scaffolding, or storage authority. Only
 * the ordinary native first-admission constructor may initialize this draft.
 * The economic seed is a deliberately bounded qualification policy, not the
 * production neighbor provisioning decision.
 */
function requireCompactFirstDraft(profile,nextResidentSerial){
  assert(exact(profile,['id','identity','personality','aspirationId','appearance'])&&
   typeof profile.id==='string'&&/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/.test(profile.id),'checkpoint-compact-draft-required');
  const id=profile.id;
  const library=normalizeLibrarySchema({schema:1,nextResidentSerial,profilesById:{[id]:copy(profile)}});
  nativeEqual(library,restoreCharacterLibrary(library,{nextResidentSerial,residentsById:{}}),'compact-draft');
  assert(qualifiedRuntimeAppearance(profile.appearance),'checkpoint-compact-appearance');
  return id;
}
export function prepareCompactDraftResidenceLayout({topology,address,profile,clock,nextResidentSerial,globals,allocators}={}){
 try{
  const id=requireCompactFirstDraft(profile,nextResidentSerial),at=clock?.minutes;
  assert(exact(address,['householdId','dwellingId','lotId'])&&Number.isFinite(at)&&
   exact(globals,Object.hasOwn(globals??{},'artMarket')?['calendar','sportsWorld','artMarket']:['calendar','sportsWorld']),
   'checkpoint-compact-provision');
  const g=createProspectiveResidentialGeometry(topology,address.lotId);
  assert(g.ok,'checkpoint-compact-context');
  const world=createCompactResidentialWorld(g.geometry);
  assert(world.ok,'checkpoint-compact-world');
  const point=compactNativeLotView(g.geometry,world.world).sites.find(s=>s.id==='interior').point;
  // Empty fresh owner maps, not removal of any existing player or demo
  // resident from an old save. Legacy career constructor defaults are not
  // the admitted owner scope; initializeNewOwner fills the actual maps.
  const career=newCareerSystem();
  for(const key of ['byResident','incidentHistory','endedContracts','portableLeave'])career[key]={};
  career.professionalGoals.byResident={};
  career.nextEmploymentId=allocators.nextEmploymentId;
  const recruitment=newRecruitmentSystem([]);
  recruitment.nextApplicationId=allocators.nextApplicationId;
  const kitchen=newKitchen();kitchen.lastPantryDay=Math.floor(at/1440);
  const shared={
   calendar:{...copy(globals.calendar),...restoreEventRecords(null),reminderReceipts:restoreReminderReceipts(null)},
   careerSystem:career,recruitmentSystem:recruitment,socialGraph:newSocialGraph([]),inventory:{},
   actionQueues:newActionQueues([]),world:copy(world.world),shop:{...newFurnitureShop(),credits:0},
   financialHistory:newFinancialHistory(),homeMarket:newHomeMarket(),kitchen,
   gardenRewards:restoreGardenRewards(null),gardenRoutine:restoreGardenRoutine(null,at,[]),
   gardenMilestones:restoreGardenMilestones(null,at,[id]),poolAutoRoutine:restorePoolAutoRoutine(null,at,[]),
   householdBills:newHouseholdBills(at),socialAction:null,additionalSocial:null,
   phoneCalls:newPhoneCalls(),notificationHistory:newNotificationHistory(),
   sportsWorld:copy(globals.sportsWorld),sportsSharedWatch:newSportsSharedWatch(),
   ...(own(globals,'artMarket')?{artMarket:{...copy(globals.artMarket),byResident:{}}}:{})
  };
  const layout={kind:'detached-household-candidate',schema:1,clock:copy(clock),autonomyEnabled:false,
   selectedId:id,activeDwellingId:address.dwellingId,nextResidentSerial,linksByResident:{},kinship:[],
   people:{},shared,runtimeClockByResident:{}};
  const familyId='family-'+address.dwellingId;
  initializeNewOwner(layout,id,profile,point,familyId);
  const root=createIndependentSoloHousehold(layout);
  root.world=world.world;
  enableIndependentIntegratedRuntime(root,{autonomy:false});
  assert(chooseAspiration(root,id,profile.aspirationId),'checkpoint-compact-aspiration');
  restoreRecurringTasks(root,undefined);
  const saved=snapshotIndependentHousehold(root),bytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:1,layout:saved});
  const verified=validateCompactOwnerCheckpointBytes(bytes,{topology,address});
  if(!verified.ok)return verified;
  assert(verified.identities.length===1&&verified.identities[0].id===id&&verified.identities[0].status==='resident',
   'checkpoint-compact-admission-result');
  return Object.freeze({ok:true,bytes,layout:verified.layout,identities:verified.identities});
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-compact-admission-unqualified');}
}
/** Explicit first admission into an existing compact home. This computes
 * detached native data only; the City3 caller owns source/target authority.
 * Existing lives/world/economy are copied, never provisioned a second time.
 */
export function prepareCompactDraftJoinLayout(raw,{topology,address,profile,nextResidentSerial}={}){
 try{
  const read=readCompactOwnerCheckpoint(raw,{topology,address});
  if(!read.ok)return read;
  const before=read.proof.layout,id=requireCompactFirstDraft(profile,nextResidentSerial),root=read.root;
  const ids=residentIdsForSimulation(root),s=before.shared;
  assert(ids.length>=1&&ids.length<4&&!before.autonomyEnabled&&compactQueuesEmpty(s.actionQueues)&&
   Object.values(before.people).every(p=>p.actor.action===null&&!p.actor.activitySession)&&
   Object.values(s.careerSystem.byResident).every(c=>!c?.currentShift)&&
   !s.socialAction&&!s.additionalSocial&&!s.phoneCalls?.active&&!s.sportsSharedWatch?.active,
   'checkpoint-compact-join-scope');
  assert(!own(before.people,id)&&!own(s.characterLibrary?.profilesById,id)&&
   !own(s.deletedCharacters?.byId,id)&&!s.socialGraph.persons.includes(id)&&
   s.socialGraph.persons.length<MAX_PEOPLE&&Object.keys(s.socialGraph.pairs).length<MAX_PAIRS&&
   Number.isSafeInteger(nextResidentSerial)&&nextResidentSerial>=before.nextResidentSerial,
   'checkpoint-compact-join-identity');
  const point=findResidentAdmissionPoint(root,id);
  assert(point,'checkpoint-compact-join-no-safe-start');
  const view=compactNativeLotView(read.geometry,root.world);
  assert(view&&isWalkable(point.x,point.z,root.world),'checkpoint-compact-join-position');
  const candidate=copy(before),familyId=before.linksByResident[before.selectedId]?.familyId;
  assert(typeof familyId==='string','checkpoint-compact-join-family');
  candidate.nextResidentSerial=nextResidentSerial;
  if(own(candidate.shared,'characterLibrary'))candidate.shared.characterLibrary.nextResidentSerial=nextResidentSerial;
  initializeNewOwner(candidate,id,profile,point,familyId);
  const next=restoreNativeCheckpoint(candidate,id,profile.aspirationId,null,root.world),saved=snapshotIndependentHousehold(next);
  for(const who of Object.keys(before.people)){
   nativeEqual(before.people[who],saved.people[who],'compact-join-existing-person');
   nativeEqual(before.linksByResident[who],saved.linksByResident[who],'compact-join-existing-link');
   nativeEqual(before.runtimeClockByResident[who],saved.runtimeClockByResident[who],'compact-join-existing-clock');
  }
  for(const key of ['clock','selectedId','activeDwellingId','autonomyEnabled','kinship'])
   nativeEqual(before[key],saved[key],'compact-join-existing-'+key);
  // Only native new-person keyed rows can extend these owner tables. All
  // old entries and every other shared domain must remain exact.
  const extended=new Set(['careerSystem','recruitmentSystem','actionQueues','gardenRoutine',
   'poolAutoRoutine','artMarket','lifeAspirations','recurringTasks']);
  function withoutNewRow(value){
   const v=copy(value);
   function walk(x){if(record(x)){delete x[id];for(const child of Object.values(x))walk(child);}}
   walk(v);return v;
  }
  const expectedGraph=copy(s.socialGraph);
  assert(registerPerson(expectedGraph,id)&&setLifeStage(expectedGraph,id,'adult'),'checkpoint-compact-join-graph');
  nativeEqual(expectedGraph,saved.shared.socialGraph,'compact-join-graph');
  for(const [key,value] of Object.entries(s))if(key!=='socialGraph')
   nativeEqual(key==='characterLibrary'?{...value,nextResidentSerial}:value,
    extended.has(key)?withoutNewRow(saved.shared[key]):saved.shared[key],'compact-join-'+key);
  assert(Object.keys(saved.shared).every(k=>own(s,k)),'checkpoint-compact-join-new-domain');
  const bytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:1,layout:saved});
  const verified=validateCompactOwnerCheckpointBytes(bytes,{topology,address});
  if(!verified.ok)return verified;
  nativeEqual(saved,verified.layout,'compact-join-inverse');
  assert(verified.identities.some(row=>row.id===id&&row.status==='resident'),'checkpoint-compact-join-result');
  return Object.freeze({ok:true,bytes,layout:verified.layout,identities:verified.identities});
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-compact-join-unqualified');}
}
/** Readmit a genuine v2/v3 dormant transport without re-creating its life.
 * Transfer the canonical archive owner map and repartition existing kinship;
 * never duplicate rows, replay employment, grant a new aspiration or erase
 * the former family. Schema 1 needs its separate explicit upgrade. */
function transferArchivedOwner(layout,id,profile,point){
 const s=layout.shared,archive=restoreDormantLife(profile.lifeArchive,profile),at=layout.clock.minutes;
 assert([1,2,3].includes(archive.schema),'checkpoint-archive-upgrade-required');
 assert(archive.actor.minutes<=archive.evictedAt&&archive.evictedAt<=at&&
   Math.floor(archive.actor.minutes/1440)===Math.floor(archive.evictedAt/1440),'checkpoint-archive-clock');
 assert(s.socialGraph.persons.includes(id)&&!own(layout.people,id)&&!own(s.deletedCharacters?.byId,id),'checkpoint-archive-identity');
 const old=archive.actor;
 layout.people[id]={id,identity:copy(profile.identity),visual:{kind:'cas',appearance:copy(profile.appearance)},
  actor:Object.fromEntries(Object.entries(old).filter(([k])=>!['version','minutes','speed','paused'].includes(k)))};
 layout.runtimeClockByResident[id]=Object.fromEntries(['version','minutes','speed','paused'].map(k=>[k,old[k]]));
 layout.linksByResident[id]={familyId:archive.membership.familyId,dwellingId:null};
 const rows=copy(archive.rows);
 // Schema 1 predates the archived pool routine row. Restore a native empty
 // row only if no saved first-swim/recall/memory evidence contradicts it.
 // An ambiguous prior swim remains locked rather than guessing a quota.
 if(archive.schema===1){
  assert(old.poolFirstSwimAt==null&&old.mind?.poolRecallAt==null&&
    !old.mind?.memories?.some(m=>typeof m.id==='string'&&m.id.startsWith('pool.')),'checkpoint-archive-pool-evidence');
  rows.poolRoutine=restorePoolAutoRoutine(null,archive.evictedAt,[id]).byResident[id];
 }
 if(archive.schema<3)Object.assign(rows,{recruitmentApplication:null,recruitmentHistory:[],recruitmentCooldowns:{}});
 for(const key of ['gardenRoutine','poolRoutine','recurringTasks','aspiration'])assert(rows[key]!=null,'checkpoint-archive-missing-'+key);
 const required={careerContract:null,careerHistory:[],careerLeave:0,careerIncidents:[],careerGoals:{},
  recruitmentApplication:null,recruitmentHistory:[],recruitmentCooldowns:{}};
 for(const [key,path] of dormantOwnerEntries(3)){
  if(key==='biography'&&rows[key]!=null&&!own(s,'lifeBiography'))s.lifeBiography={schema:1,byResident:{},household:{}};
  if(key==='aspiration'&&!own(s,'lifeAspirations'))s.lifeAspirations={schema:1,byResident:{}};
  const map=path.reduce((v,k)=>v?.[k],s);
  assert(!own(map,id),'checkpoint-archive-duplicate-'+key);
  const value=rows[key]??(own(required,key)?required[key]:null);
  if(value!==null||own(required,key)){
   assert(record(map),'checkpoint-archive-missing-store-'+key);
   map[id]=copy(value);
  }else if(key==='artMarket'&&s.artMarket){
   const blank=newArtMarket(at,[id]);assert(blank,'checkpoint-archive-art');
   s.artMarket.byResident[id]=blank.byResident[id];
  }
 }
 // The same edge may not be stored in both owner partitions. Move only
 // newly canonical edges; all other historical endpoints remain intact.
 const edges=[...layout.kinship,...(s.dormantKinship?.edges??[])];
 layout.kinship=edges.filter(e=>own(layout.people,e.fromId)&&own(layout.people,e.toId));
 const dormant=edges.filter(e=>!own(layout.people,e.fromId)||!own(layout.people,e.toId));
 if(dormant.length)s.dormantKinship={schema:1,edges:dormant};
 else delete s.dormantKinship;
 resumeSavedPerson(layout,id,point);
}
export function prepareIndependentProfileCommand(root,command){
 if(command?.type==='delete-former')return prepareIndependentFormerDeletion(root,command);
 if(!isIndependentIntegratedHousehold(root)||!record(command)||!['create','admit','delete-draft'].includes(command.type))return fail('invalid-profile-command');
 try{
  const base=prepareIndependentCheckpointWrite(root);
  if(!base.ok)return base;
  const spatial=spatialContext(root),layout=snapshotIndependentHousehold(root),s=layout.shared,ownerView={nextResidentSerial:layout.nextResidentSerial,residentsById:layout.people};
  let id=command.id,next,choice=null;
  if(command.type==='create'){
   const allocated=allocateIndependentProfile(layout,command.draft);
   if(!allocated.ok)return allocated;
   id=allocated.id;layout.nextResidentSerial=allocated.nextResidentSerial;s.characterLibrary=allocated.library;
   next=restoreNativeCheckpoint(layout,null,null,spatial);
  }else{
   const lib=restoreCharacterLibrary(s.characterLibrary,ownerView),profile=lib.profilesById[id];
   if(!own(lib.profilesById,id))return fail('unknown-profile');
   const archived=own(profile,'lifeArchive');
   if(command.type==='delete-draft'){
    if(archived)return fail('archived-life-requires-lifecycle');
    if(command.confirmed!==true)return fail('confirmation-required');
    if(s.socialGraph.persons.includes(id))return fail('identity-history-collision');
    delete lib.profilesById[id];normalizeLibrarySchema(lib);
    s.characterLibrary=lib;next=restoreNativeCheckpoint(layout,null,null,spatial);
   }else{
    const index=createDetachedHouseholdIndex(layout,spatial);
    if(index.activeIds.length>=4)return fail('house-full');
    if(own(s.deletedCharacters?.byId,id)||(!archived&&s.socialGraph.persons.includes(id)))return fail('identity-history-collision');
    if(!archived&&(s.socialGraph.persons.length>=MAX_PEOPLE||Object.keys(s.socialGraph.pairs).length>=MAX_PAIRS))return fail('history-capacity');
    if(!qualifiedRuntimeAppearance(profile.appearance))return fail('unsupported-appearance');
    const point=findResidentAdmissionPoint(root,id);
    if(!point)return fail('no-safe-start');
    // Keep the existing admission policy (join selected resident's family),
    // not the historical Alex slot.
    const familyId=layout.linksByResident[layout.selectedId].familyId;
    if(archived)transferArchivedOwner(layout,id,profile,point);
    else{initializeNewOwner(layout,id,profile,point,familyId);choice=profile.aspirationId;}
    delete lib.profilesById[id];normalizeLibrarySchema(lib);s.characterLibrary=lib;
    if(spatial)layout.people[id].actor.place={kind:'lot',lotId:spatialHomeLotId(spatial)};
    next=restoreNativeCheckpoint(layout,id,choice,spatial);
   }
  }
  for(const who of Object.keys(root.people)){
   nativeEqual(root.people[who],next.people[who],'profile-existing-owner');
   nativeEqual(root.linksByResident[who],next.linksByResident[who],'profile-existing-membership');
  }
  for(const key of ['world','shop','financialHistory','kitchen'])nativeEqual(root[key],next[key],'profile-'+key);
  const directory=createPopulationDirectory(next);
  assert(command.type==='create'?directory.get(id)?.status==='unassigned':command.type==='admit'?directory.get(id)?.status==='resident':!directory.get(id),'checkpoint-profile-result');
  const lineage=checkpointLineage.get(root);
  if(lineage)checkpointLineage.set(next,lineage);
  const proposal=prepareIndependentCheckpointWrite(next);
  if(!proposal.ok)return proposal;
  const prepared=Object.freeze({ok:true,id,type:command.type,proposal});
  residenceProposals.set(prepared,{root,base:base.bytes,next,lineage});
  return prepared;
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'profile-unqualified');}
}

/** Irreversible CAS former-owner deletion. No deletion of a resident or of
 * the protected original identities. Preserve the existing historical
 * tombstone schema and canonical graph/kinship/shared receipts. */
function prepareIndependentFormerDeletion(root,command){
 if(!isIndependentIntegratedHousehold(root)||!record(command)||typeof command.id!=='string')return fail('invalid-profile-command');
 if(command.confirmed!==true)return fail('confirmation-required');
 const id=command.id;
 if(id==='alex'||id==='mira')return fail('protected-original');
 try{
  const base=prepareIndependentCheckpointWrite(root);
  if(!base.ok)return base;
  const entry=createPopulationDirectory(root).get(id);
  if(entry?.status==='resident')return fail('resident-must-move-out');
  if(entry?.status!=='unhoused')return fail('not-archived-resident');
  const layout=snapshotIndependentHousehold(root),s=layout.shared;
  const owner=layout.people[id],archived=s.characterLibrary?.profilesById?.[id];
  assert(Boolean(owner)!==Boolean(archived?.lifeArchive),'checkpoint-deletion-owner');
  const references=v=>v===id||Boolean(v&&typeof v==='object'&&Object.values(v).some(references));
  if([s.additionalSocial,s.socialAction,s.phoneCalls?.active,s.sportsSharedWatch?.active,
    s.familyPlans?.plans,s.familyPlans?.mealTracks,s.actionQueues].some(references))
   return fail('resident-busy');
  if(owner&&(owner.actor.action||owner.actor.activitySession||s.careerSystem.byResident[id]?.currentShift||
    s.artMarket?.byResident?.[id]?.active||s.recruitmentSystem?.byResident?.[id]?.phase==='interview_active'))
   return fail('resident-busy');
  const identity=copy(owner?owner.identity:archived.identity);
  const oldView={nextResidentSerial:layout.nextResidentSerial,residentsById:layout.people};
  const lib=own(s,'characterLibrary')?restoreCharacterLibrary(s.characterLibrary,oldView):
    {schema:1,nextResidentSerial:layout.nextResidentSerial,profilesById:{}};
  const deleted=own(s,'deletedCharacters')?restoreDeletedCharacters(s.deletedCharacters,oldView,lib,layout.clock.minutes):{schema:1,byId:{}};
  assert(!own(deleted.byId,id)&&s.socialGraph.persons.includes(id),'checkpoint-deletion-identity');
  const retirement=retireRomanceForDeletion(s.socialGraph,id,layout.clock.minutes);
  if(!retirement.ok)return retirement;
  deleted.byId[id]={id,identity,familyId:entry.familyId,hasLived:true,deletedAt:layout.clock.minutes};
  if(owner){
   for(const [,path] of dormantOwnerEntries(3)){
    const map=path.reduce((v,k)=>v?.[k],s);
    if(own(map,id))delete map[id];
   }
   delete layout.people[id];delete layout.linksByResident[id];delete layout.runtimeClockByResident[id];
  }else delete lib.profilesById[id];
  if(s.lifeAspirations&&!Object.keys(s.lifeAspirations.byResident).length)delete s.lifeAspirations;
  if(s.lifeBiography&&!Object.keys(s.lifeBiography.byResident).length&&!Object.keys(s.lifeBiography.household).length)delete s.lifeBiography;
  // Repartition the same kinship edges. Never erase a historical relative.
  const edges=[...layout.kinship,...(s.dormantKinship?.edges??[])];
  layout.kinship=edges.filter(e=>own(layout.people,e.fromId)&&own(layout.people,e.toId));
  const dormant=edges.filter(e=>!own(layout.people,e.fromId)||!own(layout.people,e.toId));
  if(dormant.length)s.dormantKinship={schema:1,edges:dormant};else delete s.dormantKinship;
  normalizeLibrarySchema(lib);
  const view={nextResidentSerial:layout.nextResidentSerial,residentsById:layout.people};
  s.characterLibrary=restoreCharacterLibrary(lib,view);
  s.deletedCharacters=restoreDeletedCharacters(deleted,view,s.characterLibrary,layout.clock.minutes);
  const next=restoreNativeCheckpoint(layout,null,null,spatialContext(root));
  const dir=createPopulationDirectory(next);
  assert(dir.get(id)?.status==='deleted'&&!savedResidentActor(next,id)&&!own(next.characterLibrary.profilesById,id),'checkpoint-deletion-result');
  for(const who of Object.keys(next.people)){
   nativeEqual(root.people[who],next.people[who],'deletion-other-owner');
   nativeEqual(root.linksByResident[who],next.linksByResident[who],'deletion-other-membership');
  }
  for(const key of ['world','shop','financialHistory','kitchen','phoneCalls'])nativeEqual(root[key],next[key],'deletion-'+key);
  const lineage=checkpointLineage.get(root);
  if(lineage)checkpointLineage.set(next,lineage);
  const proposal=prepareIndependentCheckpointWrite(next);
  if(!proposal.ok)return proposal;
  const prepared=Object.freeze({ok:true,id,type:command.type,proposal});
  residenceProposals.set(prepared,{root,base:base.bytes,next,lineage});
  return prepared;
 }catch(e){return fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'deletion-unqualified');}
}

/** One durable candidate record binds the exact original v1 bytes to the
 * actual native checkpoint. No independent marker/key can get ahead of the
 * checkpoint, and a fresh page never guesses the source from current v1.
 * Keep the original key byte-for-byte; quota failure cannot switch format.
 * The browser must hold an exclusive Web Lock during the writable session;
 * the injected storage contract itself cannot guarantee multi-tab CAS. */
const STORAGE_KIND='mob-independent-bound-save';
const boundBytes=(source,checkpoint)=>JSON.stringify({kind:STORAGE_KIND,schema:1,source,checkpoint});
function decodeBoundSave(bytes){
 if(typeof bytes!=='string'||bytes.length>LIMIT*2+1024)return null;
 try{
  const x=JSON.parse(bytes);
  if(!exact(x,['kind','schema','source','checkpoint'])||x.kind!==STORAGE_KIND||x.schema!==1||
    typeof x.source!=='string'||x.source.length>LIMIT||typeof x.checkpoint!=='string'||x.checkpoint.length>LIMIT||
    boundBytes(x.source,x.checkpoint)!==bytes)return null;
  return x;
 }catch{return null;}
}
export function openIndependentStorageSession(storage,sourceKey,key,{allowPortableBackup=false,lease,catalog,mapping,spatial=null,legacyCatalog=null}={}){
 if(!validKeys(sourceKey,key))return {status:'locked',reason:'invalid-keys'};
 try{
  const first=readStoragePair(storage,sourceKey,key);
  if(!first.ok)return {status:'locked',reason:first.reason};
  const source=first.source;
  let outer=first.outer,previous=null,root,locked=false,uncertain=false,attempt=null,cityRecord=null;
  let recoveryWitness=null,pendingCommit=null,lastAccepted=null,operationGeneration=0,activeBackupPreview=null,writing=false,city3Transition=null;
  const sessionLeaseGeneration=lease===undefined?null:saveLeaseGeneration(lease);
  let kind=null;
  if(outer!==null){try{kind=JSON.parse(outer)?.kind;}catch{}}
  const format=kind==='lifesim-city-save'?'city':'native';
  if(lease!==undefined&&!saveLeaseMatches(lease,key,sessionLeaseGeneration))return {status:'locked',reason:'lease-unavailable'};
  if(format==='city'){
   if(!saveLeaseHeld(lease)||!catalog||!mapping)return {status:'locked',reason:'city-session-context-required'};
   const parsed=parseCityEnvelope(outer,catalog,mapping,undefined,spatial);
   if(!parsed.ok)return {status:'locked',reason:parsed.reason};
   const fence=readCitySourceFence(parsed.envelope);
   if(!fence.ok||fence.source!==source)return {status:'locked',reason:'city-source-fork'};
   cityRecord=parsed;root=parsed.root;
   const checkpoint=prepareIndependentCheckpointWrite(root);
   if(!checkpoint.ok)return {status:'locked',reason:checkpoint.reason};
   previous=checkpoint.bytes;
  }else{
   if(spatial)return {status:'locked',reason:'city-spatial-upgrade-required'};
   if(typeof source!=='string'||source.length>LIMIT)return {status:'locked',reason:'missing-or-invalid-v1-source'};
   if(outer!==null){
    const bound=decodeBoundSave(outer);
    if(!bound||bound.source!==source)return {status:'locked',reason:'bound-source-mismatch'};
    previous=bound.checkpoint;
    if(!inspectV1Save(JSON.parse(source)).ok)return {status:'locked',reason:'stale-source'};
    const loaded=restoreIndependentCheckpointBytes(previous);
    if(!loaded.ok)return {status:'locked',reason:loaded.reason};
    root=loaded.root;
   }else{
    const prepared=prepareIndependentCheckpointMigration(source);
    if(!prepared.ok)return {status:'locked',reason:prepared.reason};
    root=prepared.root;
   }
  }
  checkpointLineage.set(root,{source,previous});
  function contextCurrent(){
   if(lease!==undefined&&!saveLeaseMatches(lease,key,sessionLeaseGeneration))return false;
   if(format!=='city')return true;
   const binding=createCityBinding(catalog,mapping,spatial);
   return binding.ok&&equal(binding.binding,cityRecord.binding);
  }
  const verify=()=>{
   if(locked)return false;
   const pair=readStoragePair(storage,sourceKey,key);
   if(contextCurrent()&&pair.ok&&pair.source===source&&pair.outer===outer)return true;
   locked=true;activeBackupPreview=null;retireCityRuntimeRoot(root);return false;
  };
  const writable=()=>!writing&&city3Transition===null&&activeBackupPreview===null&&verify();
  const markUncertain=()=>{retireCityRuntimeRoot(root);uncertain=true;locked=true;attempt=null;pendingCommit=null;lastAccepted=null;activeBackupPreview=null;return {ok:false,reason:'uncertain-write',writeState:'uncertain',recoveryRequired:true,...(recoveryWitness?{witness:recoveryWitness}:{})};};
  const failed=result=>{
   if(result?.witness)recoveryWitness=result.witness;
   if(result?.writeState==='uncertain'||result?.reason==='uncertain-write'){markUncertain();return {...result,ok:false,reason:'uncertain-write'};}
   if(result?.recoveryRequired){locked=true;activeBackupPreview=null;retireCityRuntimeRoot(root);}
   attempt=null;pendingCommit=null;return result;
  };
  const readbackFailure=()=>attempt?markUncertain():fail('bound-readback');
  function commitCheckpoint(proposal,replacement=null){
   const meta=checkpointProposals.get(proposal);
   if(!meta?.lineage||meta.lineage.source!==source||meta.lineage.previous!==previous||
     checkpointLineage.get(meta.root)!==meta.lineage)return fail('invalid-checkpoint-proposal');
   if(!writable())return fail('stale-bound-save');
   writing=true;
   try{
    assertJsonTree(meta.root);
    const currentLayout=snapshotIndependentHousehold(meta.root);
    const current=JSON.stringify({kind:CHECKPOINT_KIND,schema:currentLayout.schema,layout:currentLayout});
    if(current!==proposal.bytes)return fail('stale-runtime');
    let bytes,nativeBytes=proposal.bytes,validate;
    if(format==='city'){
     if(replacement){
      const parsed=parseCityEnvelope(replacement.bytes,catalog,mapping,undefined,spatial);
      if(!parsed.ok||!equal(parsed.layout,snapshotIndependentHousehold(meta.root)))return fail('checkpoint-replacement-mismatch');
      const fence=readCitySourceFence(parsed.envelope);
      if(!fence.ok||fence.source!==source)return fail('checkpoint-replacement-source');
      bytes=replacement.bytes;
     }else{
      // Scope only a proved finance append on a detached native candidate.
      // No live owner changes until the durable city readback is confirmed.
      const retained=meta.cityCandidate;meta.cityCandidate=null;
      const candidate=retained?{ok:true,root:retained}:restoreIndependentCheckpointBytes(proposal.bytes,{spatial});
      if(!candidate.ok)return fail('checkpoint-city-native');
      // Key insertion order is not save semantics. Validate equality before
      // canonical ordering on this detached copy, then use the native cursor.
      const priorHistory=restoreFinancialHistory(cityRecord.layout.shared.financialHistory);
      nativeEqual(cityRecord.layout.shared.financialHistory,priorHistory,'city-finance-predecessor');
      const currentHistory=restoreFinancialHistory(candidate.root.financialHistory);
      nativeEqual(candidate.root.financialHistory,currentHistory,'city-finance-candidate');
      candidate.root.financialHistory=currentHistory;
      const cursor=captureNativeFinanceCursor({financialHistory:priorHistory});
      const topology={ok:true,catalog,mapping};
      const owner=requireNativeEffectOwner(candidate.root,captureNativeEffectOwner(candidate.root,topology),mapping);
      scopeNativeFinanceSince(candidate.root,cursor,owner);
      const unchanged=equal(snapshotIndependentHousehold(candidate.root),cityRecord.layout);
      if(unchanged)bytes=outer;
      else{
       if(cityRecord.envelope.meta.generation>=1_000_000_000)return fail('city-generation-exhausted');
       const encoded=encodeCityEnvelope({root:candidate.root,binding:cityRecord.binding,
        meta:{...cityRecord.envelope.meta,generation:cityRecord.envelope.meta.generation+1},
        recovery:cityRecord.envelope.recovery,sourceFence:cityRecord.envelope.sourceFence,
        intake:cityRecord.intake,previousState:cityRecord.envelope.state,
        nativeCheckpoint:retained?proposal:undefined});
       if(!encoded.ok)return encoded;
       bytes=encoded.bytes;
      }
     }
     // Ordinary writes retain the exact recovery and full selected binding.
     // Reuse only their branded immutable intake; both validations still
     // strictly restore the entire newly encoded/current city state.
     validate=value=>parseCityEnvelope(value,catalog,mapping,replacement?undefined:cityRecord.intake,spatial);
    }else{
     bytes=boundBytes(source,proposal.bytes);
     if(bytes.length>LIMIT*2+1024)return fail('bound-save-too-large');
     validate=value=>{
      const bound=decodeBoundSave(value);
      if(!bound||bound.source!==source)return fail('bound-source-mismatch');
      const restored=restoreIndependentCheckpointBytes(bound.checkpoint);
      return restored.ok?{...restored,checkpoint:bound.checkpoint}:restored;
     };
    }
    const capability=Object.freeze({});
    nativeStorageWriteCapabilities.set(capability,{storage,sourceKey,key,options:{source,previous:outer,bytes,lease,
     leaseGeneration:lease===undefined?undefined:sessionLeaseGeneration,validate}});
    let result;
    try{result=commitNativeStorageCapability(capability);}
    finally{nativeStorageWriteCapabilities.delete(capability);}
    if(!result.ok)return failed(result);
    attempt=result.changed?{threw:false}:null;
    if(format==='city')nativeBytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:result.validated.layout.schema,layout:result.validated.layout});
    pendingCommit={outer:bytes,bytes:nativeBytes,parsed:result.validated,candidate:meta.root,changed:result.changed};
    checkpointLineage.set(meta.root,{source,previous:nativeBytes});
    return {ok:true,bytes:nativeBytes,writeState:'confirmed',changed:result.changed};
   }catch(e){return attempt?markUncertain():fail(typeof e?.message==='string'?e.message:'checkpoint-write-unqualified');}
   finally{writing=false;}
  }
  const accept=bytes=>{
   const pending=pendingCommit;
   if(!pending||pending.bytes!==bytes)return false;
   const pair=readStoragePair(storage,sourceKey,key);
   if(!contextCurrent()||!pair.ok||pair.source!==source||pair.outer!==pending.outer){locked=true;return false;}
   outer=pending.outer;previous=pending.bytes;
   if(format==='city')cityRecord=pending.parsed;
   lastAccepted=pending;pendingCommit=null;attempt=null;
   if(pending.changed)operationGeneration++;
   return true;
  };
  function finishAdoption(target,candidate=target){
   const accepted=lastAccepted;
   if(!accepted)return false;
   try{
    if(format==='city'){
     const durable=accepted.parsed.root;
     if(own(durable,'financialHistory'))target.financialHistory=copy(durable.financialHistory);
     else delete target.financialHistory;
     if(!equal(snapshotIndependentHousehold(target),accepted.parsed.layout))return false;
    }
    checkpointLineage.set(target,{source,previous});
    if(candidate!==target)checkpointLineage.delete(candidate);
    lastAccepted=null;return true;
   }catch{return false;}
  }
  if(!verify())return {status:'locked',reason:'stale-bound-save'};
  const backupPreviews=new WeakMap();
  let applicationWriting=false;
  function replaceCheckpoint(candidate,replacement=null){
   if(applicationWriting||!writable()||previous===null)return fail('stale-bound-save');
   checkpointLineage.set(candidate,checkpointLineage.get(root));
   const proposal=prepareIndependentCheckpointWrite(candidate);
   if(!proposal.ok)return proposal;
   const saved=commitCheckpoint(proposal,replacement);
   if(!saved.ok)return failed(saved);
   if(!accept(saved.bytes))return readbackFailure();
   if(!finishAdoption(candidate))return markUncertain();
   retireCityRuntimeRoot(root);checkpointLineage.delete(root);root=candidate;
   if(format==='city'){
    locked=true;activeBackupPreview=null;retireSaveLeaseSessions(lease);
    return {ok:true,writeState:'confirmed',reloadRequired:true};
   }
   return {ok:true};
  }
  function commitResidence(prepared){
   const meta=residenceProposals.get(prepared);
   if(!meta||meta.root!==root||!meta.lineage||checkpointLineage.get(root)!==meta.lineage)return fail('invalid-residence-proposal');
   const actual=prepareIndependentCheckpointWrite(root);
   if(!actual.ok||actual.bytes!==meta.base)return fail('stale-residence-state');
   const saved=commitCheckpoint(prepared.proposal);
   if(!saved.ok)return saved;
   residenceProposals.delete(prepared);
   return {...saved,root:meta.next,id:prepared.id};
  }
  const session={
   status:'ready',get format(){return format;},get locked(){return locked;},get uncertain(){return uncertain;},
   get root(){return root;},get initial(){return previous===null;},get recoveryWitness(){return recoveryWitness;},
   get backupPreviewPending(){return activeBackupPreview!==null;},verify,
   lock(){locked=true;activeBackupPreview=null;operationGeneration++;retireCityRuntimeRoot(root);},
   retire(){locked=true;activeBackupPreview=null;operationGeneration++;retireCityRuntimeRoot(root);checkpointLineage.delete(root);},
   cancelBackupPreview(preview){backupPreviews.delete(preview);if(activeBackupPreview===preview)activeBackupPreview=null;return true;},
   /** Inactive WORLD-04 cutover seam. Only this live native session
    * can mint its exact current migration authority. */
   captureCity3InitialMigration(expectedRoot=root){
    if(format!=='city'||cityRecord.envelope.schema!==2||!spatial||expectedRoot!==root||
       previous===null||locked||writing||applicationWriting||city3Transition!==null||
       pendingCommit!==null||lastAccepted!==null||attempt!==null||activeBackupPreview!==null||
       !contextCurrent())return {...fail('city3-migration-session-unavailable'),writeState:'not-attempted'};
    const capability=Object.freeze({}),capturedRoot=root,capturedOuter=outer,capturedGeneration=operationGeneration;
    const current=()=>!locked&&!writing&&!applicationWriting&&
      (city3Transition===null||city3Transition===capability)&&pendingCommit===null&&lastAccepted===null&&attempt===null&&
      activeBackupPreview===null&&root===capturedRoot&&outer===capturedOuter&&operationGeneration===capturedGeneration&&contextCurrent();
    const begin=()=>{if(city3Transition!==null||!current())return false;city3Transition=capability;return true;};
    const end=()=>{if(city3Transition===capability)city3Transition=null;};
    city3MigrationAuthorities.set(capability,{storage,sourceKey,key,lease,leaseGeneration:sessionLeaseGeneration,
      catalog,mapping,spatial,source,previous:capturedOuter,runtimeRoot:capturedRoot,current,begin,end});
    try{return captureCity3InitialMigration(capability);}
    finally{city3MigrationAuthorities.delete(capability);}
   },
   write(expectedRoot=root){
    if(applicationWriting||expectedRoot!==root||!writable())return fail('stale-bound-save');
    const proposal=format==='city'?prepareCheckpointWrite(root,true):prepareIndependentCheckpointWrite(root);
    if(!proposal.ok)return proposal;
    const saved=commitCheckpoint(proposal);
    if(!saved.ok)return failed(saved);
    if(!accept(saved.bytes))return readbackFailure();
    return finishAdoption(root)?saved:markUncertain();
   },
   // Narrow career command; reuse the existing bound authority and readback.
   submitCareerApplication(expectedRoot,id,careerId,knownBiographyKeys){
    if(applicationWriting||expectedRoot!==root||!writable()||previous===null)return fail('stale-bound-save');
    applicationWriting=true;
    let committed=false;
    try{
     const base=prepareIndependentCheckpointWrite(root);
     if(!base.ok)return base;
     const restored=restoreIndependentCheckpointBytes(base.bytes,{spatial});
     if(!restored.ok)return restored;
     const candidate=restored.root;
     const plan=prepareCareerApplication(root,candidate,id,careerId,knownBiographyKeys);
     if(!plan.ok)return plan;
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);
     if(!proposal.ok)return proposal;
     const saved=commitCheckpoint(proposal);
     if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();
     committed=true;
     plan.adopt();
     if(!finishAdoption(root,candidate))return markUncertain();
     return {ok:true,messages:plan.messages,nextBiographyKeys:plan.nextBiographyKeys};
    }catch{
     return committed||attempt?markUncertain():fail('checkpoint-application-unqualified');
    }finally{applicationWriting=false;}
   },
   // WK01 shares the same exclusive native writer and verified adoption fence.
   requestCareerDeparture(expectedRoot,id,employmentId,shiftId,knownBiographyKeys){
    if(applicationWriting||expectedRoot!==root||!writable()||previous===null)return fail('stale-bound-save');
    applicationWriting=true;
    let committed=false;
    try{
     const base=prepareIndependentCheckpointWrite(root);
     if(!base.ok)return base;
     const restored=restoreIndependentCheckpointBytes(base.bytes,{spatial});
     if(!restored.ok)return restored;
     const candidate=restored.root;
     const plan=prepareCareerDeparture(root,candidate,id,employmentId,shiftId,knownBiographyKeys);
     if(!plan.ok)return plan;
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);
     if(!proposal.ok)return proposal;
     plan.validate();
     const saved=commitCheckpoint(proposal);
     if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();
     committed=true;
     plan.adopt();
     if(!finishAdoption(root,candidate))return markUncertain();
     return {ok:true,messages:plan.messages,nextBiographyKeys:plan.nextBiographyKeys,canceledSocial:plan.canceledSocial};
    }catch{
     return committed||attempt?markUncertain():fail('checkpoint-departure-unqualified');
    }finally{applicationWriting=false;}
   },
   recruitmentStep(expectedRoot,id,expectedApp,command,knownBiographyKeys){
    if(applicationWriting||expectedRoot!==root||!writable()||previous===null)return fail('stale-bound-save');
    applicationWriting=true;
    let committed=false;
    try{
     const base=prepareIndependentCheckpointWrite(root);
     if(!base.ok)return base;
     const restored=restoreIndependentCheckpointBytes(base.bytes,{spatial});
     if(!restored.ok)return restored;
     const candidate=restored.root;
     const plan=prepareRecruitmentStep(root,candidate,id,expectedApp,command,knownBiographyKeys);
     if(!plan.ok)return plan;
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);
     if(!proposal.ok)return proposal;
     plan.validate();
     const saved=commitCheckpoint(proposal);
     if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();
     committed=true;
     plan.adopt();
     if(!finishAdoption(root,candidate))return markUncertain();
     return {ok:true,messages:plan.messages,nextBiographyKeys:plan.nextBiographyKeys,feedback:plan.feedback};
    }catch{
     return committed||attempt?markUncertain():fail('checkpoint-recruitment-unqualified');
    }finally{applicationWriting=false;}
   },
   residence(command){
    if(applicationWriting||!writable()||previous===null)return fail('stale-bound-save');
    const archived=command?.type==='readmit'&&root.characterLibrary?.profilesById?.[command.id]?.lifeArchive;
    const prepared=archived?prepareIndependentProfileCommand(root,{type:'admit',id:command.id}):prepareIndependentResidenceCommand(root,command);
    if(!prepared.ok)return prepared;
    const saved=commitResidence(prepared);
    if(!saved.ok)return failed(saved);
    if(!accept(saved.bytes))return readbackFailure();
    if(!finishAdoption(saved.root))return markUncertain();
    checkpointLineage.delete(root);root=saved.root;return saved;
   },
   profile(command){
    if(applicationWriting||!writable()||previous===null)return fail('stale-bound-save');
    const prepared=prepareIndependentProfileCommand(root,command);
    if(!prepared.ok)return prepared;
    const saved=commitResidence(prepared);
    if(!saved.ok)return failed(saved);
    if(!accept(saved.bytes))return readbackFailure();
    if(!finishAdoption(saved.root))return markUncertain();
    checkpointLineage.delete(root);root=saved.root;return saved;
   },
   // WORLD-03: exact user travel operations share the existing exclusive
   // durable write boundary. A detached native candidate is adopted only after
   // confirmed readback; caller cannot supply a replacement actor or save.
   travelCommand(expectedRoot,command){
    if(!spatial||format!=='city'||applicationWriting||expectedRoot!==root||!writable()||previous===null)return fail('stale-travel-command');
    applicationWriting=true;let committed=false;
    try{
     const layout=snapshotIndependentHousehold(root),candidate=restoreNativeCheckpoint(layout,null,null,spatial);
     let result;
     if(exact(command,['type','request'])&&command.type==='enqueue')result=enqueueNativeTravel(candidate,command.request);
     else if(exact(command,['type','travelId'])&&command.type==='cancel')result=cancelNativeTravel(candidate,command.travelId);
     else if(exact(command,['type','residentId','seq'])&&command.type==='park-home-head')result=parkAwayHomeHead(candidate,command.residentId,command.seq)?{ok:true}:fail('travel-head-not-parked');
     else return fail('invalid-travel-command');
     if(!result.ok)return result;
     const expected=copy(layout);expected.shared.actionQueues=copy(candidate.actionQueues);expected.shared.travelGroups=copy(candidate.travelGroups);
     for(const id of Object.keys(expected.people)){
      expected.people[id].actor.action=copy(candidate.people[id].actor.action);
      expected.people[id].actor.event=candidate.people[id].actor.event;
     }
     nativeEqual(snapshotIndependentHousehold(candidate),expected,'travel-command-scope');
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);if(!proposal.ok)return proposal;
     const saved=commitCheckpoint(proposal);if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();committed=true;
     root.actionQueues=copy(candidate.actionQueues);root.travelGroups=copy(candidate.travelGroups);
     for(const id of Object.keys(root.people)){
      const a=savedResidentActor(root,id),b=savedResidentActor(candidate,id);
      if(!equal(a.action,b.action))a.action=copy(b.action);
      if(a.event!==b.event)a.event=b.event;
     }
     if(!finishAdoption(root,candidate))return markUncertain();
     return {...saved,...result};
    }catch(e){return committed||attempt?markUncertain():fail(e?.message?.startsWith('checkpoint-')?e.message:'travel-command-unqualified');}
    finally{applicationWriting=false;}
   },
   /** One confirmed zero-distance spatial frame change. Scene staging
    * precedes this operation in the composition root. The existing native
    * lease/readback is the only physical writer. */
   commitTravelHandoff(expectedRoot,token){
    if(!spatial||format!=='city'||applicationWriting||expectedRoot!==root||!writable()||previous===null)return fail('stale-travel-handoff');
    applicationWriting=true;let committed=false;
    try{
     const layout=snapshotIndependentHousehold(root),candidate=restoreNativeCheckpoint(layout,null,null,spatial);
     const result=applyNativeTravelHandoff(root,token,candidate);if(!result.ok)return result;
     const id=result.residentId,expected=copy(layout),row=expected.people[id].actor,next=candidate.people[id].actor;
     for(const k of ['position','place','action','event','autonomy'])row[k]=copy(next[k]);
     expected.shared.travelGroups=copy(candidate.travelGroups);
     nativeEqual(snapshotIndependentHousehold(candidate),expected,'travel-handoff-scope');
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);if(!proposal.ok)return proposal;
     const saved=commitCheckpoint(proposal);if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();committed=true;
     const actor=savedResidentActor(root,id);
     for(const k of ['position','place','action','event','autonomy'])actor[k]=copy(next[k]);
     root.travelGroups=copy(candidate.travelGroups);
     if(!finishAdoption(root,candidate))return markUncertain();
     return {...saved,...result};
    }catch(e){return committed||attempt?markUncertain():fail(e?.message?.startsWith('checkpoint-')?e.message:'travel-handoff-unqualified');}
    finally{applicationWriting=false;}
   },
   // COMMAND: exactly three existing queue operations, not a generic root edit.
   editQueue(expectedRoot,command){
    if(applicationWriting||expectedRoot!==root||!writable()||previous===null)return fail('stale-bound-save');
    if(!activeResidentActor(root,command?.residentId))return fail('foreign-queue-owner');
    if(command.type==='retry-blocked'){
     const row=blockedActions(root.actionQueues,command.residentId).find(x=>x.seq===command.seq);
     if(row&&socialCommandBlockedByWork(root,command.residentId,row))return fail('work-blocked');
    }
    applicationWriting=true;
    let committed=false;
    try{
     const edited=prepareQueueEdit(root.actionQueues,command,root.minutes);
     if(!edited.ok)return edited;
     const layout=snapshotIndependentHousehold(root);
     layout.shared.actionQueues=copy(edited.queues);
     const candidate=restoreNativeCheckpoint(layout,null,null,spatial);
     nativeEqual(candidate.actionQueues,edited.queues,'queue-edit');
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);
     if(!proposal.ok)return proposal;
     const saved=commitCheckpoint(proposal);
     if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();
     committed=true;
     root.actionQueues=edited.queues;
     if(!finishAdoption(root,candidate))return markUncertain();
     return {...saved,task:edited.task};
    }catch(e){return committed||attempt?markUncertain():fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-queue-edit-unqualified');}
    finally{applicationWriting=false;}
   },
   // COMMAND / STOP: one exact native personal action; no generic write
   // facade and no changes to queue, wallet, shared session or other actors.
   stopOrdinaryPersonalAction(expectedRoot,id,expectedAction){
    if(applicationWriting||expectedRoot!==root||!writable()||previous===null)return fail('stale-bound-save');
    if(!ordinaryPersonalStopAllowed(root,id,expectedAction))return fail('stale-or-unsupported-stop');
    applicationWriting=true;
    let committed=false;
    try{
     const layout=snapshotIndependentHousehold(root);
     const candidate=restoreNativeCheckpoint(layout,null,null,spatial);
     const actor=activeResidentActor(candidate,id);
     const release=ordinaryPersonalStopRelease(root,id,expectedAction);
     if(!applyOrdinaryPersonalStop(candidate,id,actor?.action))return fail('stop-unqualified');
     const expected=copy(layout),row=expected.people[id].actor;
     if(release!==null)row.action.elapsed=release;
     else {row.action=null;row.activitySession=null;row.event='Действие прервано по команде игрока';}
     nativeEqual(snapshotIndependentHousehold(candidate),expected,'ordinary-personal-stop');
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);
     if(!proposal.ok)return proposal;
     const saved=commitCheckpoint(proposal);
     if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();
     committed=true;
     // Both actions were prequalified; synchronous native adoption also
     // clears the live walking guard. An unexpected post-write failure fences.
     if(!applyOrdinaryPersonalStop(root,id,expectedAction))return markUncertain();
     if(!finishAdoption(root,candidate))return markUncertain();
     return saved;
    }catch(e){return committed||attempt?markUncertain():fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-stop-unqualified');}
    finally{applicationWriting=false;}
   },
   // STOP-POOL: native safe exit, never clear a wet actor or alter another owner.
   stopPlayerPoolAction(expectedRoot,id,expectedAction){
    if(expectedRoot!==root||!writable()||previous===null)return fail('stale-bound-save');
    if(!playerPoolStopAllowed(root,id,expectedAction))return fail('stale-or-unsupported-pool-stop');
    let committed=false;
    try{
     const layout=snapshotIndependentHousehold(root);
     const candidate=restoreNativeCheckpoint(layout,null,null,spatial);
     const actor=activeResidentActor(candidate,id);
     if(!applyPlayerPoolStop(candidate,id,actor?.action))return fail('pool-stop-unqualified');
     const expected=copy(layout),row=expected.people[id].actor,a=row.action;
     if(a.waterPair&&['approaching','waiting'].includes(a.stage)){
      a.exitRequested='cancelled';
     }else if(['approaching','waiting'].includes(a.stage)){
      row.action=null;
      row.event='Плавание отменено до входа';
      row.autonomy.nextAt=Math.max(row.autonomy.nextAt||0,root.minutes+7);
     }else{
      a.exitRequested='cancelled';
      if(a.stage==='entering')a.entryCut=a.elapsed;
      if(!['exiting','recovering'].includes(a.stage)){
       a.stage='exiting';a.waitElapsed=0;a.exitWetPath=null;a.phase='using';
      }
     }
     nativeEqual(snapshotIndependentHousehold(candidate),expected,'player-pool-stop');
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);
     if(!proposal.ok)return proposal;
     const saved=commitCheckpoint(proposal);
     if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();
     committed=true;
     if(!applyPlayerPoolStop(root,id,expectedAction))return markUncertain();
     nativeEqual(snapshotIndependentHousehold(root),expected,'player-pool-stop-adopt');
     if(!finishAdoption(root,candidate))return markUncertain();
     return saved;
    }catch(e){return committed?markUncertain():fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-pool-stop-unqualified');}
   },
   // COMMAND-FINAL: exact special personal/shared cancellation; no generic
   // writable-root API or additional storage authority.
   stopLocalSpecialAction(expectedRoot,token,mapping,expectedAction){
    if(expectedRoot!==root||!writable()||previous===null)return fail('stale-bound-save');
    const intent=localSpecialStopKind(token,root,mapping,expectedAction);
    if(!intent||intent.kind==='legacy')return fail('stale-local-stop');
    const {residentId:id,kind}=intent;
    let committed=false;
    try{
     const layout=snapshotIndependentHousehold(root),expected=copy(layout);
     const candidate=restoreNativeCheckpoint(layout,null,null,spatial);
     if(kind==='personal'){
      const row=expected.people[id].actor,active=expected.shared.artMarket?.byResident?.[id]?.active;
      if(row.action.id==='paint'&&active){
       const art=projectArtCancellation(root,id,active.sessionId);
       if(!art.ok)return fail('special-stop-unqualified');
       expected.shared.artMarket=art.artMarket;
      }
      row.action=null;row.activitySession=null;row.event='Действие прервано по команде игрока';
     }else{
      const session=expected.shared.additionalSocial,watch=expected.shared.sportsSharedWatch?.active?.pairIds;
      if(Array.isArray(watch)&&watch.length===2&&watch.every(who=>[session.initiator,session.partner].includes(who)))
       expected.shared.sportsSharedWatch.active=null;
      expected.shared.additionalSocial=null;
     }
     if(!applyLocalSpecialStop(captureLocalCommandOwner(candidate,id,mapping),candidate,mapping,
       localSpecialStopTarget(candidate,id,kind)).ok)return fail('special-stop-unqualified');
     nativeEqual(snapshotIndependentHousehold(candidate),expected,'local-special-stop');
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);
     if(!proposal.ok)return proposal;
     const saved=commitCheckpoint(proposal);
     if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();
     committed=true;
     if(!applyLocalSpecialStop(token,root,mapping,expectedAction).ok)return markUncertain();
     nativeEqual(snapshotIndependentHousehold(root),expected,'local-special-stop-adopt');
     if(!finishAdoption(root,candidate))return markUncertain();
     return saved;
    }catch(e){return committed?markUncertain():fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-special-stop-unqualified');}
   },
   // Native checkout only: callers cannot submit arbitrary shared fields.
   checkoutEconomy(expectedRoot,token,mapping){
    if(applicationWriting||expectedRoot!==root||!writable()||previous===null)return fail('stale-bound-save');
    let committed=false;
    try{
     const plan=projectEconomyIntent(token,root,mapping);
     if(!plan.ok)return plan;
     const expected=snapshotIndependentHousehold(root);
     for(const [k,v] of Object.entries(plan.changes))expected.shared[k]=copy(v);
     const candidate=restoreNativeCheckpoint(expected,null,null,spatial);
     nativeEqual(snapshotIndependentHousehold(candidate),expected,'economy-checkout');
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);
     if(!proposal.ok)return proposal;
     const saved=commitCheckpoint(proposal);
     if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();
     committed=true;
     if(!adoptEconomyIntent(token,root,mapping,plan))return markUncertain();
     nativeEqual(snapshotIndependentHousehold(root),expected,'economy-checkout-adopt');
     if(!finishAdoption(root,candidate))return markUncertain();
     return plan.tx;
    }catch(e){return committed?markUncertain():fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-economy-unqualified');}
   },
   // Editors already return a detached whole-root preview. Accept only the
   // exact world/wallet/ledger edit; do not make a shallow clone a branded
   // actor or allow a legacy transport to discard independent identities.
   writeSharedEdit(expectedRoot,next){
    if(format==='city')return fail('unbound-city-editor-candidate');
    if(applicationWriting||expectedRoot!==root||!writable()||!record(next)||previous===null)return fail('stale-bound-save');
    applicationWriting=true;
    let committed=false;
    try{
     const allowed=['world','shop','financialHistory'];
     assert(exact(next,Object.keys(root)),'checkpoint-edit-root-shape');
     for(const k of Object.keys(root))if(!allowed.includes(k))nativeEqual(root[k],next[k],'edit-'+k);
     const layout=snapshotIndependentHousehold(root);
     for(const k of allowed)layout.shared[k]=copy(next[k]);
     const candidate=restoreNativeCheckpoint(layout,null,null,spatial);
     checkpointLineage.set(candidate,checkpointLineage.get(root));
     const proposal=prepareIndependentCheckpointWrite(candidate);
     if(!proposal.ok)return proposal;
     const saved=commitCheckpoint(proposal);
     if(!saved.ok)return failed(saved);
     if(!accept(saved.bytes))return readbackFailure();
     committed=true;
     for(const k of allowed)root[k]=next[k];
     if(!finishAdoption(root,candidate))return markUncertain();
     return saved;
    }catch(e){return committed||attempt?markUncertain():fail(typeof e?.message==='string'&&e.message.startsWith('checkpoint-')?e.message:'checkpoint-edit-unqualified');}
    finally{applicationWriting=false;}
   },
   previewBound(text){
    if(!writable()||previous===null)return fail('stale-bound-save');
    if(format==='city'){
     const selected=prepareCityPortableReplacement(text,{source,catalog,mapping,spatial,legacyCatalog});
     if(!selected.ok)return selected;
     if(!verify())return fail('stale-bound-save');
     const preview=Object.freeze({ok:true,summary:selected.summary,currentSummary:nativeBackupSummary(restoreIndependentCheckpointBytes(previous,{spatial}).root)});
     backupPreviews.set(preview,{candidate:selected.root,replacement:selected,outer,source,generation:operationGeneration});
     activeBackupPreview=preview;return preview;
    }
    const bound=decodeBoundSave(text);
    let candidate,checkpoint;
    if(bound){
     if(!allowPortableBackup&&bound.source!==source)return fail('bound-source-mismatch');
     try{if(!inspectV1Save(JSON.parse(bound.source)).ok)return fail('invalid-backup-source');}
     catch{return fail('invalid-backup-source');}
     const checked=restoreIndependentCheckpointBytes(bound.checkpoint);
     if(!checked.ok)return checked;
     candidate=checked.root;checkpoint=bound.checkpoint;
    }else{
     if(!allowPortableBackup)return fail('bound-source-mismatch');
     const migrated=prepareIndependentCheckpointMigration(text);
     if(!migrated.ok)return migrated;
     candidate=migrated.root;checkpoint=migrated.proposal.bytes;
    }
    const roundtrip=prepareIndependentCheckpointWrite(candidate);
    if(!roundtrip.ok||!equal(JSON.parse(roundtrip.bytes),JSON.parse(checkpoint)))return fail('checkpoint-backup-lossy');
    const summary=nativeBackupSummary(candidate);
    const preview=Object.freeze({ok:true,summary});backupPreviews.set(preview,{candidate});return preview;
   },
   restoreBound(preview){
    const checked=backupPreviews.get(preview);
    if(!checked)return fail('not-validated');
    if(format==='city'){
     backupPreviews.delete(preview);
     const current=activeBackupPreview===preview&&checked.outer===outer&&checked.source===source&&
      checked.generation===operationGeneration&&verify();
     activeBackupPreview=null;
     if(!current)return fail('stale-backup-preview');
     return replaceCheckpoint(checked.candidate,checked.replacement);
    }
    const result=replaceCheckpoint(checked.candidate);
    if(result.ok)backupPreviews.delete(preview);
    return result;
   },
   reset({confirmed=false}={}){
    if(confirmed!==true)return fail('confirmation-required');
    if(!writable()||previous===null)return fail('stale-bound-save');
    try{
     const fresh=newHousehold();setHouseholdAutonomy(fresh,root.autonomy.enabled);
     const prepared=prepareIndependentCheckpointMigration(JSON.stringify(loadHousehold(copy(fresh))));
     if(!prepared.ok)return prepared;
     if(format==='city'){
      const replacement=prepareCityReset(prepared.root,{source,catalog,mapping,recovery:cityRecord.envelope.recovery,spatial});
      return replacement.ok?replaceCheckpoint(replacement.root,replacement):replacement;
     }
     return replaceCheckpoint(prepared.root);
    }catch{return fail('checkpoint-reset-unqualified');}
   },
   exportBound(){
    if(!verify()||previous===null)return fail('stale-bound-save');
    return {ok:true,text:outer};
   }
  };
  return Object.freeze(session);
 }catch{return {status:'locked',reason:'unreadable-bound-save'};}
}


/** Detached protected career computation; canonical city ownership and the
 * selected transaction must be proven separately by its caller. */
export function advanceCompactCareerOwnerAtCityClock(raw,options={}){
 return advanceCompactCareerOwnerAtCityClockImpl(raw,options,false);
}
export function advanceCompactCareerOwnerDayRolloverAtCityClock(raw,options={}){
 return advanceCompactCareerOwnerAtCityClockImpl(raw,options,true);
}
function advanceCompactCareerOwnerAtCityClockImpl(raw,{topology,address,after,sportsWorld},rollover){
 try{
  const read=readCompactOwnerCheckpoint(raw,{topology,address});assert(read.ok,read.reason||'checkpoint-compact-career-input');
  return stepCompactCareerRoot(read,{topology,address,after,sportsWorld},rollover);
 }catch(e){return fail(/^(checkpoint-|city3-)/.test(e?.message??'')?e.message:'checkpoint-compact-career-unqualified');}
}
function stepCompactCareerRoot(read,{topology,address,after,sportsWorld},rollover,trace=null){
  const {root,geometry}=read,before=read.proof.layout,id=before.selectedId;
  assert(Object.keys(before.people).length===1&&before.linksByResident[id]?.dwellingId===address.dwellingId&&compactQueuesEmpty(before.shared.actionQueues),
   'checkpoint-compact-career-scope');
  const cursor=captureNativeFinanceCursor(root),events=trace?.events??[];
  (rollover?tickDetachedCompactCareerDayRolloverAtClock:tickDetachedCompactCareerAtClock)(root,geometry,after,sportsWorld,events);
  if(trace)trace.completed=true;
  scopeNativeFinanceSince(root,cursor,{cityId:topology.catalog.cityId,...address});
  const layout=snapshotIndependentHousehold(root),bytes=JSON.stringify({kind:CHECKPOINT_KIND,schema:1,layout});
  const checked=validateCompactOwnerCheckpointBytes(bytes,{topology,address});assert(checked.ok,checked.reason||'checkpoint-compact-career-output');
  nativeEqual({...before.clock,minutes:after},layout.clock,'compact-career-clock');
  for(const key of ['world','homeMarket','characterLibrary','deletedCharacters','dormantKinship','socialGraph','calendar','artMarket','actionQueues'])
   nativeEqual(before.shared[key],layout.shared[key],'compact-career-'+key);
  nativeEqual(sportsWorld,layout.shared.sportsWorld,'compact-career-sports');
  nativeEqual(before.linksByResident,layout.linksByResident,'compact-career-links');
  nativeEqual(before.people[id].identity,layout.people[id].identity,'compact-career-identity');
  nativeEqual(before.people[id].visual,layout.people[id].visual,'compact-career-visual');
  return freezeCheckpointLayout({ok:true,layout:checked.layout,eventCount:events.length});
}

// The mixed route is deliberately narrower than transport. In particular,
// a readable manual FIFO is not permission to run a single-care phase.
function mixedOwnerDomain(read,address,after){
 const l=read.proof.layout,s=l.shared,ids=Object.keys(l.people),id=l.selectedId;
 assert(!s.familyPlans?.plans?.length&&!s.familyPlans?.mealTracks?.length&&!Object.keys(s.world.outdoors.gardens??{}).length&&
  !Object.keys(s.travelGroups?.byId??{}).length&&!s.phoneCalls?.active&&!s.sportsSharedWatch?.active&&
  s.homeMarket?.orders?.length===0&&s.kitchen?.deliveries?.length===0&&s.kitchen?.pantryDeliveries?.length===0&&
  ids.every(person=>l.people[person].actor.autonomy?.enabled===false&&
   l.linksByResident[person]?.dwellingId===address.dwellingId),'checkpoint-mixed-membership');
 let domain;
 if(compactOrdinarySocialScope(l))domain='social';
 else{
  assert(ids.length===1&&ids[0]===id&&compactQueuesEmpty(s.actionQueues),'checkpoint-mixed-scope');
  if(s.careerSystem?.byResident?.[id])domain='career';
  else{requireCompactCareStepScope(l,address,after);domain='care';}
 }
 checkCompactOwnerPhase(read.root,read.geometry,after,domain);
 return domain;
}
export function qualifyCompactMixedOwner(raw,{topology,address,after}={}){
 try{
  const read=readCompactOwnerCheckpoint(raw,{topology,address});
  if(!read.ok)return read;
  return Object.freeze({ok:true,domain:mixedOwnerDomain(read,address,after)});
 }catch(e){return fail(/^(checkpoint-|city3-)/.test(e?.message??'')?e.message:'checkpoint-mixed-scope');}
}
// Keep roles derived from the native input. No caller-supplied policy,
// executable root, session token or supplied owner output.
export function advanceCompactMixedOwner(raw,{topology,address,after,sportsWorld}={}){
 const trace={events:[],completed:false},context={topology,address,after,sportsWorld};
 let read=null;
 try{
  read=readCompactOwnerCheckpoint(raw,{topology,address});
  if(!read.ok)return read;
  const domain=mixedOwnerDomain(read,address,after);
  if(domain==='social'){
   const result=advanceCompactOrdinarySocialAtCityClock(raw,context);
   return Object.freeze({...result,domain});
  }
  const result=domain==='career'?stepCompactCareerRoot(read,context,false,trace):
   stepCompactCareRoot(read.root,read.geometry,read.proof.layout,context,false,null,trace);
  return freezeCheckpointLayout({...result,domain,events:copy(trace.events)});
 }catch(e){
  let observed=null;
  try{if(read?.ok)observed=snapshotIndependentHousehold(read.root);}catch{}
  return freezeCheckpointLayout({ok:false,reason:/^(checkpoint-|city3-)/.test(e?.message??'')?e.message:'checkpoint-mixed-unqualified',
   prior:read?.proof?.layout??null,observed,nativeReason:e?.message??null,events:copy(trace.events),
   eventsCompleteness:trace.completed?'native-phase-returned':'native-phase-not-confirmed'});
 }
}
