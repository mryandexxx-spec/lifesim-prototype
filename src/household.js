import {prepareHouseholdEffectStep} from './household-clock.js';
import {requireNativeEffectOwner,captureNativeFinanceCursor,scopeNativeFinanceSince} from './city/native-effect-owner.js';
import {restoreFamilyPlans,reconcileFamilySocial,captureFamilyMeal,collectFamilyMeal,settleFamilyMeals,familyMealCandidates} from './family-plans.js';
import {restorePoolRecall,recordManualPoolRecall,memoryOptionalOrder} from './life-memory.js';
import {restoreLifeChains} from './life-chains.js';
import {restoreLifeOpportunities} from './life-opportunities.js';
import {restoreLifeStories,recordStoryDrawing} from './life-stories.js';
import {careReason} from './autonomy-reason.js';
import {restoreHobbyHabits,rankResidentHobbies,recordCompletedHobby,residentHobbyAffinity} from './hobby-habits.js';
import {restoreLifeBiography,recordBiographyArtwork,biographySkillBefore,recordBiographySkills} from './life-biography.js';
/** Two-person household without importing PlayCanvas, DOM or browser APIs.
 * Legacy root fields remain Alex's exact v1 state; otherSim is an optional extension.
 */
import { newGame, loadGame, tick, chooseAction, autonomousChoice, evaluateAutonomy, rankEligibleCare, createCareContext, setAutonomyEnabled,ACTIONS,mirrorActionLabel } from './simulation.js';
import {DEFAULT_CIVIL_DATE,createCalendar,restoreCalendar,gameDayIndex} from './calendar-core.js';
import {syncRecurringTasks,restoreRecurringTasks,recordTaskOutcome,captureTaskLeisure,settleTaskLeisure} from './recurring-tasks.js';
import {restoreLifeAspirations,recordAspirationArtwork,aspirationHobbyMotive} from './life-aspirations.js';
import {restoreEventRecords} from './calendar-events.js';
import {holidayDefinitions,restoreWeekendDays} from './calendar-holidays.js';
import {restoreReminderReceipts} from './calendar-reminders.js';
import {newCareerSystem,restoreCareerSystem} from './career-state.js';
import {migrateLegacyCareerSchedules} from './career-rank-schedules.js';
import {newRecruitmentSystem,restoreRecruitmentSystem,assertRecruitmentArchiveOwnership} from './career-recruitment.js';
import {residentUnavailableForHome,residentAwayAtWork,cancelUnavailableSocialCommands} from './career-work.js';
import {applyWorkMoodContext} from './career-worklife.js';
import {DISH_AUTO_WASH_THRESHOLD,COOKING_SKILL_ID,kitchenRecipe,newKitchen,restoreKitchen,
  KITCHEN_RECIPES,preparedKitchenMeals,canCookRecipe,chooseKitchenPlan,cookingSourceValid,finishKitchenRecipe,
  takeKitchenServingDetails,hasKitchenServing,shouldEatFreshKitchenMeal,
  recordDirtyDish,settlePhysicalDishWash} from './kitchen.js';
import {currentSkillLevel,scaleSkillXP} from './skills-engine.js';
import {creditGardenPractice} from './garden-skill.js';
import {beginHouseholdCareerTime,beginHouseholdStockTime,settleHouseholdStockTime,settleHouseholdGardenTime,settleHouseholdSportsTime,settleHouseholdBillTime} from './household-clock.js';
import {newHomeMarket,restoreHomeMarket} from './marketplace-home.js';
import {newNotificationHistory,restoreNotificationHistory} from './notification-history.js';
import {residentHistoryIds,archivedResidentIds} from './resident-history-ids.js';
import {newPhoneCalls,restorePhoneCalls,progressPhoneCalls} from './phone-calls.js';
import {newSportsWorld,restoreSportsWorld} from './sports-league.js';
import {newSportsFan,restoreSportsFan} from './sports-fandom.js';
import {sportsAutoIntent} from './sports-autonomy.js';
import {newSportsSharedWatch,restoreSportsSharedWatch,observeSharedSportsWatch} from './sports-shared-watch.js';
import {refreshMind,completePoolSwimMind,restorePoolFirstSwimAt} from './psychology.js';
import {restorePoolAutoRoutine,considerAutonomousPool,recordAutonomousPoolStart} from './pool-autonomy.js';
import {savedResidentActor,DETACHED_HOUSEHOLD_KIND,INDEPENDENT_SOLO_KIND,isIndependentSoloHousehold,isIndependentIntegratedHousehold,admittedResidentIds} from './resident-registry.js';
import {restorePopulation,restoreDormantKinship} from './resident-population.js';
import {restoreCharacterLibrary,restoreDeletedCharacters} from './character-library.js';
import {validateRetiredRomance,setHistoryOnlyPeople} from './romance.js';
import {dialogueNeedsDecision} from './dialogue-decision.js';
import {residentIdsForSimulation,savedAdditionalActor,extraReservesFurniture,
  tickAdditionalResidents,optionalResidentHobbyEligible,occupiedDiningSeats,additionalDiningPlan,tickIndependentSoloHousehold,setIndependentHouseholdControls} from './resident-activity-runtime.js';
import {reconcileAdditionalSocialGraph,restoreAddressedSocial,
  stepPartnerWaits,dispatchAddressedSocial,startFamilyAddressedSocial,startDiscretionaryAddressedSocial,tickAddressedSocial,additionalSocialEngaged,
  cancelAddressedSocial,waterHost} from './resident-social-runtime.js';
import {DEMO_PROFILES,preferenceAffinity} from './trait-catalog.js';
import {nextCareerShift} from './career-scheduler.js';
import {pendingWorkIncident} from './career-incidents.js';
import {starterInventory,restoreInventory,sharedDuration,inventoryFor} from './gifts-leisure.js';
import {voluntaryMoodEfficiency} from './mood-action-policy.js';
import {NEED_DECAY_PER_MINUTE} from './need-balance.js';
import {newActionQueues,restoreActionQueues,pendingActions,blockedActions} from './action-queue.js';
import {newOutdoorsWorld,restoreOutdoorsWorld} from './lot-surface.js';
import {validateRestoredPoolSwim,advancePoolSwim,requestPoolExit,
  interruptPoolSwimForWork} from './pool-swim-runtime.js';
import {poolHasExit} from './pool-equipment.js';
import {outdoorBench,outdoorBenchApproach,outdoorBenchAvailable} from './outdoor-interactions.js';
import {gardenFeature,gardenApproach,gardenActionAllowed,restoreGardenRewards,
  settleGardenAction,GARDEN_DURATION,
  gardenRequestStillValid,gardenView} from './gardening.js';
import {restoreGardenRoutine,considerAutonomousGarden,noteAutonomousGardenStart} from './garden-autonomy.js';
import {restoreGardenMilestones,completeGardenExperience,refreshGardenWishes} from './garden-psychology.js';
import {newSocialGraph,restoreSocialGraph,markAcquainted,observePairViews,setLifeStage} from './social-graph.js';
import {BED_SLOTS,BED_SLOT_IDS,availableBedSlot,validBedSlot} from './bed-layout.js';
import {findPath,nearestWalkable} from './navigation.js';
import {newConstructionWorld,restoreConstructionWorld,BUILD_WALL_HEIGHTS} from './construction.js';
import {migrateWindowMounts} from './window-mount.js';
import {newFurnitureWorld,restoreFurnitureWorld,resolveActionFurniture} from './furniture-catalog.js';
import {newFurnitureShop,restoreFurnitureShop} from './furniture-shop.js';
import {newFinancialHistory,restoreFinancialHistory} from './finance-ledger.js';
import {newHouseholdBills,restoreHouseholdBills} from './household-bills.js';
import {furniturePoint} from './furniture-transform.js';
import {chooseTvSofa,tvSofaView} from './tv-seating.js';
import {chooseReadingSeat,readingSeatId,readingStage,readingRouteId,
  beginReadingJourney,arriveReadingJourney,advanceReadingJourney,
  validReadingJourneyAction} from './reading-journey.js';
import {liveSharedTv} from './tv-together.js';
import {livePairedHobby,creditPairedHobbyMinutes} from './paired-hobby.js';
import {captureObjectUse,settleObjectUseStep} from './object-use-runtime.js';
import { newRelationship,loadRelationship,loadSocialAction,cancelSocial,
  tickSocial,canReconcile } from './relationships.js';
import {HOBBY_ACTIVITIES,HOBBY_CONTENT,HOBBY_SKILLS,READING_ACTIVITY_ID,READING_CONTENT_ID,
  MUSIC_ACTIVITY_ID,MUSIC_DANCE_ACTIVITY_ID,MUSIC_ACTIVITY_IDS,MUSIC_CONTENT_IDS,READING_SKILL_ID,
  canReadHobbyContent} from './hobby-reading.js';
import {getActivityDefinition,activityFitsItem} from './activity-registry.js';
import {createActivitySession,restoreActivitySession,arriveActivitySession,
  advanceActivitySession} from './activity-session.js';
import {newSkillProgress,restoreSkillProgress,creditActivityPractice} from './skills-engine.js';
import {getObjectItem} from './object-definition-registry.js';
import {newObjectOnceLedger,restoreObjectOnceLedger} from './object-once-ledger.js';
import {legacyObjectRegistry} from './object-legacy-adapter.js';
import {furnitureActionApproach,requiresKitchenStandingFloor} from './furniture-catalog.js';
import {chooseMusicListeningSpot,validMusicListeningSpot} from './music-listening.js';
import {switchLampAtArrival,MIRROR_SPEECH_DURATION,MIRROR_SPEECH_XP} from './furniture-interactions.js';
import {PAINT_ACTIVITY_ID,PAINT_CONTENT_IDS,PAINT_WORKS_LIMIT,canPaintContent,restoreCreatedWorks,finishPainting} from './painting.js';
import {newArtMarket,restoreArtMarket,artAdmissionQuote,projectArtAdmission,projectArtCancellation,projectArtCompletion} from './art-market.js';
import {chooseDiningSeat,diningSeatApproach} from './dining.js';
import {grillApproach,grillAvailable,canGrillRecipe,finishGrillRecipe,
  outdoorGrill} from './grill-r1.js';
import {grillRecipe} from './grill-catalog.js';

export const HOUSEHOLD_IDS = Object.freeze(['alex', 'mira']);
export const RESIDENT_NAMES = Object.freeze({ alex: 'Алекс', mira: 'Мира' });
export const RESIDENT_START = Object.freeze({ x: -0.80, z: 2.95 });

function newMira(minutes=480) {
  const mira=newGame(DEMO_PROFILES.second);
  mira.position={ ...RESIDENT_START };
  mira.needs={ hunger: 82, energy: 88, hygiene: 80, fun: 78, social:76, bladder:82 };
  mira.minutes=minutes;
  mira.autonomy.nextAt=minutes;
  mira.event='Свободное время';
  mira.skills=newSkillProgress();
  mira.createdWorks=[];
  mira.objectOnceLedger=newObjectOnceLedger();
  refreshMind(mira);
  return mira;
}

export function newHousehold(suggestedDate=DEFAULT_CIVIL_DATE) {
  const state=newGame(DEMO_PROFILES.first);
  // W1-A.1: one root-only Gregorian epoch; neither resident keeps a separate calendar.
  state.calendar=createCalendar(suggestedDate);
  state.careerSystem=newCareerSystem();
  state.recruitmentSystem=newRecruitmentSystem();
  state.otherSim=newMira(state.minutes);
  state.skills=newSkillProgress();
  state.createdWorks=[];
  state.kitchen=newKitchen();
  state.objectOnceLedger=newObjectOnceLedger();
  state.selectedSim='alex';
  state.relationship=newRelationship(state.minutes);
  state.socialGraph=newSocialGraph(HOUSEHOLD_IDS);
  // Both demonstrator residents are explicitly written as adults, no guess
  // from gender, name or 3D model. Unknown NPCs remain age-unverified.
  for(const id of HOUSEHOLD_IDS)setLifeStage(state.socialGraph,id,'adult');
  markAcquainted(state.socialGraph,HOUSEHOLD_IDS[0],HOUSEHOLD_IDS[1],state.minutes);
  observePairViews(state.socialGraph,HOUSEHOLD_IDS[0],HOUSEHOLD_IDS[1],state.relationship.views);
  state.inventory=starterInventory();
  state.actionQueues=newActionQueues(HOUSEHOLD_IDS);
  // F0 optional v1 extension; each piece has its own immutable instanceId.
  state.world={furniture:newFurnitureWorld(),construction:newConstructionWorld(),
    outdoors:newOutdoorsWorld()};
  // F2.1 optional root-v1 extension. Old households get test credits only once.
  state.shop=newFurnitureShop();
  state.financialHistory=newFinancialHistory();
  state.homeMarket=newHomeMarket();
  state.gardenRewards=restoreGardenRewards(null);
  state.gardenRoutine=restoreGardenRoutine(null,state.minutes);
  state.poolAutoRoutine=restorePoolAutoRoutine(null,state.minutes);
  state.gardenMilestones=restoreGardenMilestones(null,state.minutes);
  state.householdBills=newHouseholdBills(state.minutes);
  refreshMind(state,state.world);refreshMind(state.otherSim,state.world);
  state.socialAction=null;
  state.additionalSocial=null;
  state.phoneCalls=newPhoneCalls();
  state.notificationHistory=newNotificationHistory();
  state.sportsWorld=newSportsWorld(state);
  state.sportsSharedWatch=newSportsSharedWatch();
  state.sportsFan=newSportsFan();
  state.otherSim.sportsFan=newSportsFan();
  applyWorkMoodContext(state);
  syncRecurringTasks(state);
  return state;
}

/** Do not change save key or version: parse and sanitize each resident using v1 loader. */
export function loadHousehold(raw,suggestedDate=DEFAULT_CIVIL_DATE) {
  // The detached R4 format is not yet a production save. Never fall through
  // to a new household and accidentally overwrite an unsupported migration.
  if(raw?.kind===DETACHED_HOUSEHOLD_KIND||raw?.kind===INDEPENDENT_SOLO_KIND)throw new Error('Unsupported detached household runtime');
  if (!raw || raw.version!==1) return newHousehold(suggestedDate);
  // Validate optional population BEFORE any legacy restoration. A damaged
  // extension is an error, never a silently truncated two-person save.
  const population=Object.prototype.hasOwnProperty.call(raw,'population')
    ?restorePopulation(raw.population):null;
  const root=loadGame(raw,DEMO_PROFILES.first);
  if(population)root.population=population;
  if(Object.hasOwn(raw,'characterLibrary'))root.characterLibrary=restoreCharacterLibrary(raw.characterLibrary,population);
  if(Object.hasOwn(raw,'deletedCharacters'))root.deletedCharacters=restoreDeletedCharacters(raw.deletedCharacters,population,root.characterLibrary,root.minutes);
  if(Object.hasOwn(raw,'dormantKinship'))root.dormantKinship=restoreDormantKinship(raw.dormantKinship,population,root.characterLibrary,root.deletedCharacters);
  // Missing old v1 calendar: align the SUGGESTED date to the current game day.
  // This adds one optional field without touching minutes, money, people or possessions.
  root.calendar={...restoreCalendar(raw.calendar,root.minutes,suggestedDate),
    ...restoreEventRecords(raw.calendar),
    holidays:Array.isArray(raw.calendar?.holidays)
      ?holidayDefinitions({holidays:raw.calendar.holidays}).filter(h=>
        raw.calendar.holidays.some(saved=>saved?.id===h.id)):[],
    reminderReceipts:restoreReminderReceipts(raw.calendar?.reminderReceipts),
    weekendDays:restoreWeekendDays(raw.calendar?.weekendDays)};
  root.sportsWorld=restoreSportsWorld(raw.sportsWorld,root);
  const restoredConstruction=restoreConstructionWorld(raw.world?.construction);
  root.world={furniture:migrateWindowMounts(restoredConstruction,restoreFurnitureWorld(raw.world?.furniture,{ceilingY:BUILD_WALL_HEIGHTS[restoredConstruction.wallHeightClass||'normal'].value})),
    construction:restoredConstruction,
    outdoors:restoreOutdoorsWorld(raw.world?.outdoors,restoredConstruction,root.minutes)};
  root.kitchen=restoreKitchen(raw.kitchen);
  root.shop=restoreFurnitureShop(raw.shop);
  root.financialHistory=restoreFinancialHistory(raw.financialHistory);
  root.homeMarket=restoreHomeMarket(raw.homeMarket);
  root.gardenRewards=restoreGardenRewards(raw.gardenRewards);
  root.gardenRoutine=restoreGardenRoutine(raw.gardenRoutine,root.minutes,residentIdsForSimulation(root));
  root.gardenMilestones=restoreGardenMilestones(raw.gardenMilestones,root.minutes);
  root.householdBills=restoreHouseholdBills(raw.householdBills,root.minutes);
  root.careerSystem=restoreCareerSystem(raw.careerSystem,Object.keys(population?.residentsById||{}));
  // F: once-only epoch on genuine old saves; never reschedule booked leave or work.
  migrateLegacyCareerSchedules(root);
  root.recruitmentSystem=restoreRecruitmentSystem(raw.recruitmentSystem,root.careerSystem,root.minutes);
  root.objectOnceLedger=restoreObjectOnceLedger(raw.objectOnceLedger);
  const validMira=raw.otherSim && typeof raw.otherSim==='object' && !Array.isArray(raw.otherSim) &&
    raw.otherSim.version===1 && raw.otherSim.needs && raw.otherSim.position;
  // Ignore saved clock/speed/pause for Mira; the household has one shared clock.
  const mira=validMira
    ? loadGame({ ...raw.otherSim, minutes:root.minutes, paused:root.paused, speed:root.speed,
        autonomy:{ ...raw.otherSim.autonomy, enabled:root.autonomy.enabled } },
        DEMO_PROFILES.second)
    : newMira(root.minutes);
  mira.minutes=root.minutes;
  mira.paused=root.paused;
  mira.speed=root.speed;
  mira.autonomy.enabled=root.autonomy.enabled;
  if (!root.autonomy.enabled && mira.action?.automatic &&
      !(mira.action.id==='swim'&&mira.action.exitRequested)) mira.action=null;
  root.otherSim=mira;
  for(const [id,actor,saved] of [['alex',root,raw],['mira',mira,raw.otherSim]]){
    const habits=restoreHobbyHabits(saved?.hobbyHabits,id,root.minutes);
    if(habits)actor.hobbyHabits=habits;
  }
  root.sportsFan=restoreSportsFan(raw.sportsFan,root.minutes);
  mira.sportsFan=restoreSportsFan(raw.otherSim?.sportsFan,root.minutes);
  for(const entry of Object.values(root.population?.residentsById||{})){
    const sim=entry.actor;if(!sim?.sportsFan)continue;
    // Preserve discussion cooldown even for residents with no favorite club.
    sim.sportsFan=restoreSportsFan(sim.sportsFan,root.minutes);
  }
  root.poolAutoRoutine=restorePoolAutoRoutine(raw.poolAutoRoutine,root.minutes,residentIdsForSimulation(root));
  restorePoolFirstSwimAt(raw,root);
  restorePoolFirstSwimAt(raw.otherSim,mira);
  restorePoolRecall(root,raw,root.minutes);
  restorePoolRecall(mira,raw.otherSim,root.minutes);
  for(const [id,entry] of Object.entries(root.population?.residentsById||{})){
    const source=raw.population?.residentsById?.[id]?.actor;
    // Additional actor fields are optional: do not introduce a null marker on
    // untouched v1 population records (CAS atomic preflight requires exact roundtrip).
    if(Object.hasOwn(source??{},'poolFirstSwimAt')||source?.mind?.memories?.some(m=>m.id==='pool.firstSwim'))
      restorePoolFirstSwimAt(source,entry.actor);
    if(Object.hasOwn(source?.mind??{},'poolRecallAt'))
      restorePoolRecall(entry.actor,source,root.minutes);
  }
  applyWorkMoodContext(root);
  // Restored off-lot residents cannot resume a stale home action or grant
  // cooking/painting/social rewards after refreshing Safari midshift.
  for(const id of HOUSEHOLD_IDS){
    if(!residentUnavailableForHome(root,id))continue;
    const actor=getActor(root,id);
    actor.action=null;actor.activitySession=null;
  }
  mira.objectOnceLedger=restoreObjectOnceLedger(raw.otherSim?.objectOnceLedger);
  root.selectedSim=raw.selectedSim==='mira' ? 'mira' : 'alex';
  root.inventory=restoreInventory(raw.inventory,Object.keys(root.population?.residentsById||{}));
  root.actionQueues=restoreActionQueues(raw.actionQueues,
    [...HOUSEHOLD_IDS,...Object.keys(root.population?.residentsById||{})]);
  // Retain the exact object target in persistent commands. Old un-targeted
  // v1 commands migrate to deterministic original instance IDs once.
  for(const id of HOUSEHOLD_IDS){
    const sim=id==='alex'?root:mira;
    if(sim.action&&sim.action.id==='bench'){
      const target=outdoorBenchApproach(root.world,sim.action.targetInstanceId);
      const otherActor=getActor(root,id==='alex'?'mira':'alex');
      if(!target||!outdoorBenchAvailable(root,id,sim.action.targetInstanceId)||
        (sim.action.phase==='using'&&Math.hypot(
          sim.position.x-target.x,sim.position.z-target.z)>.5)||
        (sim.action.phase==='walking'&&!findPath(sim.position,target,root.world)))
        sim.action=null;
    }
    if(sim.action?.id==='grill'){
      const a=sim.action,point=a.grillStage==='toFridgeStore'||a.grillStage==='storing'
        ?furnitureActionApproach(root.world,'fridge')
        :grillApproach(root.world,a.targetInstanceId);
      if(!point||!grillAvailable(root,id,a.targetInstanceId)||
        !grillRecipe(a.recipeId)||
        (a.phase==='using'&&Math.hypot(sim.position.x-point.x,
          sim.position.z-point.z)>.6)||
        (a.phase==='walking'&&!findPath(sim.position,point,root.world)))
        sim.action=null;
    }
    if(sim.action?.id==='garden'){
      const a=sim.action,plan=gardenApproach(root.world,a.targetInstanceId,sim.position);
      const valid=plan&&gardenActionAllowed(root,id,a.targetInstanceId,
        a.gardenActionId,{ignoreReservation:true})&&
        (a.phase!=='using'||Math.hypot(sim.position.x-a.gardenGoal.x,
          sim.position.z-a.gardenGoal.z)<.45);
      if(!valid||(Number.isFinite(a.gardenPlantedAt)&&
        a.gardenPlantedAt!==root.world.outdoors.gardens[a.targetInstanceId]?.plantedAt))sim.action=null;
    }
    if(sim.action&&sim.action.id!=='move'&&sim.action.id!=='bench'&&
      sim.action.id!=='garden'&&sim.action.id!=='swim'&&sim.action.id!=='grill'&&
      !(sim.action.id==='dining'&&root.world.outdoors.features.some(x=>
        x.itemId==='garden.table'&&x.instanceId===sim.action.targetInstanceId))){
      const object=resolveActionFurniture(root.world,sim.action.id,sim.action.targetInstanceId);
      if(object)sim.action.targetInstanceId=object.instanceId;
      else sim.action=null; // no phantom action or silent rerouting to another item
    }
    // An old placement can have a yard-side standing approach. Keep the
    // furniture, money and queue; stop only the physically unsupported use.
    if(sim.action&&requiresKitchenStandingFloor(sim.action.id)&&
      (!furnitureActionApproach(root.world,sim.action.id,sim.action.targetInstanceId)||
       sim.action.id==='cook'&&sim.action.prepInstanceId&&!furnitureActionApproach(root.world,'prep',sim.action.prepInstanceId))){
      sim.action=null;sim.event='Кухонный предмет недоступен: нужно место на полу перед ним';
    }
    // Restored training still needs the exact real reachable mirror.
    if(sim.action?.id==='mirror'&&sim.action.mirrorPractice===true){
      const point=furnitureActionApproach(root.world,'mirror',sim.action.targetInstanceId);
      if(!point||(sim.action.phase==='using'&&
        Math.hypot(sim.position.x-point.x,sim.position.z-point.z)>.45)||
        (sim.action.phase==='walking'&&!findPath(sim.position,point,root.world)))
        sim.action=null;
    }
    // An invalid restored mirror must never leave a stale active-intent status.
    if(!sim.action&&(id==='alex'?raw.action:raw.otherSim?.action)?.id==='mirror')
      sim.event='Действие у зеркала прервано';
    root.actionQueues.byResident[id]=root.actionQueues.byResident[id].filter(task=>
      (task.type!=='outdoor'||Boolean(outdoorBench(root.world,task.instanceId)))&&
      (task.type!=='grill'||Boolean(outdoorGrill(root.world,task.instanceId)))&&
      (task.type!=='garden'||gardenRequestStillValid(root,id,task.instanceId,task.actionId))&&
      (task.type!=='pool'||((root.world.outdoors?.pools||[])
        .some(p=>p.poolId===task.poolId)&&poolHasExit(root.world.outdoors,task.poolId)&&
        (task.actionId!=='jump'||root.world.outdoors.poolFixtures
          .some(f=>f.fixtureId===task.fixtureId&&f.poolId===task.poolId&&f.kind==='board')))));
    // Legacy D2a commands have no queuedAt. Start a bounded 60-minute wait
    // at restored time rather than letting an impossible entry wait forever.
    for(const task of root.actionQueues.byResident[id])if(task.type==='pool'&&
      !Number.isFinite(task.queuedAt))task.queuedAt=root.minutes;
    for(const task of root.actionQueues.byResident[id]){
      if(task.type!=='object'||task.targetInstanceId)continue;
      const object=resolveActionFurniture(root.world,task.actionId);
      if(object)task.targetInstanceId=object.instanceId;
    }
  }
  // One v1 swimming action per resident; reject corrupt/overlapping water slots
  // only AFTER the canonical pools and both residents have been restored.
  for(const id of HOUSEHOLD_IDS)validateRestoredPoolSwim(root,id);
  // A saved manual walk must still have a real destination on this lot.
  for(const id of HOUSEHOLD_IDS){
    const resident=getActor(root,id);
    if(resident.action?.id==='move'&&
      !findPath(resident.position,resident.action.goal,root.world))resident.action=null;
  }
  // H1 optional per-resident skill progress in the existing v1 root;
  // malformed or absent fields never reset old household/furniture.
  for(const id of HOUSEHOLD_IDS){
    const actor=id==='alex'?root:mira;
    const saved=id==='alex'?raw:raw.otherSim;
    actor.skills=restoreSkillProgress(saved?.skills,HOBBY_SKILLS);
    actor.createdWorks=restoreCreatedWorks(saved?.createdWorks,id);
    actor.activitySession=null;
    if(actor.action?.id==='paint'){
      const session=restoreActivitySession(HOBBY_ACTIVITIES,saved?.activitySession,HOBBY_CONTENT);
      const target=furnitureActionApproach(root.world,'paint',actor.action.targetInstanceId);
      if(!session||session.actorId!==id||session.activityId!==PAINT_ACTIVITY_ID||
        session.targetInstanceId!==actor.action.targetInstanceId||
        session.contentId!==actor.action.contentId||
        !validPaintingSource(root,actor)||
        Math.abs(session.elapsed-actor.action.elapsed)>.00001||
        !((session.phase==='walking'&&actor.action.phase==='walking')||
          (session.phase==='walking'&&actor.action.phase==='using'&&actor.action.elapsed===0)||
          (session.phase==='using'&&actor.action.phase==='using'))||
        (actor.action.phase==='using'&&(!target||
          Math.hypot(actor.position.x-target.x,actor.position.z-target.z)>.35)))
        actor.action=null;
      else actor.activitySession=session;
      continue;
    }
    if(actor.action?.id==='music'){
      const listening=restoreActivitySession(HOBBY_ACTIVITIES,saved?.activitySession,HOBBY_CONTENT);
      // Older 1.2u saves did not persist a listening-side anchor. Upgrade
      // only this optional action field; never erase the apartment or queue.
      const storedSpot=actor.action.musicSpot;
      const point=validMusicListeningSpot(root.world,actor.action.targetInstanceId,storedSpot)
        ?storedSpot
        :chooseMusicListeningSpot(root.world,actor.position,actor.action.targetInstanceId)?.point;
      if(point)actor.action.musicSpot={x:point.x,z:point.z};
      // Movement reaches the station between two fixed simulation ticks. A
      // pagehide save in this interval has a 'using' action and a walking session.
      const justArrived=listening?.phase==='walking'&&actor.action.phase==='using'&&
        actor.action.elapsed===0;
      if(!point||!listening||listening.actorId!==id||!MUSIC_ACTIVITY_IDS.includes(listening.activityId)||
        listening.activityId!==actor.action.activityId||
        listening.targetInstanceId!==actor.action.targetInstanceId||
        listening.contentId!==actor.action.contentId||
        !validMusicSource(root,actor)||
        Math.abs(listening.elapsed-actor.action.elapsed)>.00001||
        !((listening.phase==='walking'&&actor.action.phase==='walking')||
          (listening.phase==='using'&&actor.action.phase==='using')||justArrived)||
        (actor.action.phase==='using'&&(!point||
          Math.hypot(actor.position.x-point.x,actor.position.z-point.z)>.35)))
        actor.action=null;
      else actor.activitySession=justArrived
        ?arriveActivitySession(listening,{authorized:true,resourceAvailable:true})
        :listening;
      continue;
    }
    if(actor.action?.id!=='hobby')continue;
    const restored=restoreActivitySession(HOBBY_ACTIVITIES,saved?.activitySession,HOBBY_CONTENT);
    if(!restored||restored.actorId!==id||
       restored.activityId!==actor.action.activityId||
       restored.targetInstanceId!==actor.action.targetInstanceId||
       restored.contentId!==actor.action.contentId||
       !((restored.phase==='walking'&&actor.action.phase==='walking'&&
            (!readingStage(actor.action)||!['closing','standing','returnShelf','returning']
              .includes(readingStage(actor.action))))||
          (restored.phase==='using'&&actor.action.phase==='using')||
          (restored.phase==='ready'&&
            ['closing','standing','returnShelf','returning'].includes(readingStage(actor.action))&&
            actor.action.phase==='walking')||
          (restored.phase==='walking'&&actor.action.phase==='using'&&
            (()=>{const point=readingStage(actor.action)
              ?furnitureActionApproach(root.world,'sofa',actor.action.readingSeatInstanceId)
              :furnitureActionApproach(root.world,'hobby',actor.action.targetInstanceId);
              return Boolean(point&&
              Math.hypot(actor.position.x-point.x,actor.position.z-point.z)<=.35);})()))||
       (readingStage(actor.action)&&
         (!validReadingJourneyAction(actor.action)||
           !chooseReadingSeat(root,id,actor.action.targetInstanceId,
             actor.action.readingSeatInstanceId)))||
       Math.abs(restored.elapsed-actor.action.elapsed)>.00001||
       !validReadingSource(root,actor)){
      actor.action=null;continue;
    }
    actor.activitySession=restored;
  }
  // H5b: malicious or partially restored saved walls cannot overlap.
  // The second claimant keeps the original painting in their own inventory.
  const usedWallSlots=new Set();
  for(const id of HOUSEHOLD_IDS){
    const person=getActor(root,id);
    person.createdWorks=person.createdWorks.map(work=>{
      if(work.location!=='wall')return work;
      if(usedWallSlots.has(work.wallSlot)){
        const fixed={...work,location:'inventory'};
        delete fixed.wallSlot;
        return fixed;
      }
      usedWallSlots.add(work.wallSlot);
      return work;
    });
  }
  root.phoneCalls=restorePhoneCalls(raw.phoneCalls,root.minutes,
    residentHistoryIds(root),residentIdsForSimulation(root));
  root.notificationHistory=restoreNotificationHistory(raw.notificationHistory,root.minutes);
  root.relationship=loadRelationship(raw.relationship,root.minutes,{
    alex:root.mind.memories,mira:mira.mind.memories
  });
  // The fixed two-resident household is only a legacy adapter for the N-person graph.
  root.socialGraph=restoreSocialGraph(raw.socialGraph,HOUSEHOLD_IDS,{
    ids:HOUSEHOLD_IDS,at:root.minutes,views:root.relationship.views
  });
  reconcileAdditionalSocialGraph(root);
  validateRetiredRomance(root.socialGraph,root.deletedCharacters);
  setHistoryOnlyPeople(root.socialGraph,[...archivedResidentIds(root),...Object.keys(root.deletedCharacters?.byId||{})]);
  // Legacy 1.0j and earlier saves had no life-stage registry at all.
  // Only the two known demo adults receive a migration default; an explicit
  // new registry missing/invalid age does not gain unearned adult eligibility.
  if(!raw.socialGraph||!Object.hasOwn(raw.socialGraph,'lifeStages'))
    for(const id of HOUSEHOLD_IDS)setLifeStage(root.socialGraph,id,'adult');
  root.socialAction=loadSocialAction(raw.socialAction,root);
  if(root.socialAction&&[root.socialAction.initiator,root.socialAction.partner].some(id=>residentUnavailableForHome(root,id)))
    cancelSocial(root);
  root.additionalSocial=restoreAddressedSocial(raw.additionalSocial,root);
  cancelUnavailableSocialCommands(root);
  // R2-C optional saved v1 co-watch receipt: after physical social restoration.
  root.sportsSharedWatch=restoreSportsSharedWatch(raw.sportsSharedWatch,root);
  // F4D: reject ambiguous/corrupt saved double-seat reservations before
  // either sim can resume the physical sitting action.
  const occupiedChairs=new Set();
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),action=actor?.action;
    if(action?.id!=='seat')continue;
    const seat=resolveActionFurniture(root.world,'seat',action.targetInstanceId);
    if(!seat||occupiedChairs.has(seat.instanceId)){
      actor.action=null;continue;
    }
    occupiedChairs.add(seat.instanceId);
  }
  // F4F: restore the exact chair/table reservation. Invalid, relocated or
  // duplicate seating never grants a meal or takes another saved chair.
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),a=actor?.action;
    if(a?.id!=='dining')continue;
    const seat=diningSeatApproach(root.world,a.targetInstanceId,a.diningSeatInstanceId);
    const fridge=furnitureActionApproach(root.world,'fridge');
    const spot=a.diningStage==='eating'?seat:fridge;
    if(!seat||!spot||occupiedChairs.has(a.diningSeatInstanceId)||
      (a.phase==='using'&&Math.hypot(actor.position.x-spot.x,actor.position.z-spot.z)>.36)){
      actor.action=null;continue;
    }
    occupiedChairs.add(a.diningSeatInstanceId);
  }
  // Restore F3b sofa reservations from optional v1 action data. A removed,
  // relocated or doubly booked seat cannot silently seize another sofa.
  const occupiedSofas=new Set();
  for(const id of HOUSEHOLD_IDS){
    const action=getActor(root,id)?.action;
    if(action?.id==='sofa')occupiedSofas.add(action.targetInstanceId||'home-sofa-1');
  }
  for(const id of HOUSEHOLD_IDS){
    const action=getActor(root,id)?.action;
    if(action?.id!=='tv'||!action.watchSeatInstanceId)continue;
    const seat=action.watchSeatInstanceId;
    if(occupiedSofas.has(seat)||!tvSofaView(root.world,seat,action.targetInstanceId))
      delete action.watchSeatInstanceId; // continue the valid TV action standing
    else occupiedSofas.add(seat);
  }
  // F0 committed furniture is now a first-class ambient mood input for both
  // residents; no ambient field or fabricated memory is persisted.
  refreshMind(root,root.world);refreshMind(mira,root.world);
  // Legacy v1 had no bedSlot. Keep valid reservations first, then assign
  // any remaining sleepers a distinct free half by actual route distance.
  // No preference or ownership of a bed side by Alex or Mira.
  // Bed halves are reserved PER INSTANCE. Two different beds may both use
  // their left halves; duplicate left claims on the SAME bed are repaired.
  const usedByBed=new Map();
  for(const id of HOUSEHOLD_IDS){
    const resident=getActor(root,id),action=resident.action;
    if(action?.id!=='bed'||!validBedSlot(action.bedSlot))continue;
    const bed=resolveActionFurniture(root.world,'bed',action.targetInstanceId);
    if(!bed){resident.action=null;continue;}
    const used=usedByBed.get(bed.instanceId)||[];
    if(!used.includes(action.bedSlot)){
      used.push(action.bedSlot);usedByBed.set(bed.instanceId,used);
    }else delete action.bedSlot;
  }
  for(const id of HOUSEHOLD_IDS){
    const resident=getActor(root,id),action=resident.action;
    if(action?.id!=='bed'||validBedSlot(action.bedSlot))continue;
    const bed=resolveActionFurniture(root.world,'bed',action.targetInstanceId);
    if(!bed){resident.action=null;continue;}
    const used=usedByBed.get(bed.instanceId)||[];
    const slot=chooseFreeBedSlot(resident.position,used,root.world,bed.instanceId);
    if(slot){
      action.bedSlot=slot;
      used.push(slot);usedByBed.set(bed.instanceId,used);
    }else resident.action=null;
  }
  refreshGardenWishes(root);
  if(Object.hasOwn(raw,'artMarket')){
    const restored=restoreArtMarket(raw.artMarket,root.minutes);
    if(!restored)throw new Error('Invalid saved art market');
    root.artMarket=restored;
    reconcileArtMarket(root);
  }
  restoreLifeAspirations(root,raw.lifeAspirations);
  restoreLifeBiography(root,raw.lifeBiography);
  restoreLifeStories(root,raw.lifeStories);
  restoreLifeChains(root,raw.lifeChains);
  restoreLifeOpportunities(root,raw.lifeOpportunities);
  restoreRecurringTasks(root,raw.recurringTasks);
  restoreFamilyPlans(root,raw.familyPlans);
  assertRecruitmentArchiveOwnership(root);
  return root;
}

/** Candidate is opt-in until the user-facing migration and queue UI are ready.
 * Existing unfinished/queued painting stays on the legacy route, not billed retroactively. */
export function enableArtMarketPilot(root){
  if(Object.hasOwn(root,'artMarket'))return Boolean(restoreArtMarket(root.artMarket,root.minutes,isIndependentSoloHousehold(root)?admittedResidentIds(root):null));
  if(residentIdsForSimulation(root).some(id=>getActor(root,id)?.action?.id==='paint'||
    [...pendingActions(root.actionQueues,id),...blockedActions(root.actionQueues,id)].some(c=>c.activityId===PAINT_ACTIVITY_ID||c.actionId==='paint')))return false;
  const market=isIndependentSoloHousehold(root)?newArtMarket(root.minutes,residentIdsForSimulation(root)):newArtMarket(root.minutes);if(!market)return false;
  root.artMarket=market;return true;
}
export function reconcileArtMarket(root){
  if(!Object.hasOwn(root,'artMarket'))return;
  for(const id of residentIdsForSimulation(root)){
    const actor=getActor(root,id),a=root.artMarket?.byResident?.[id]?.active;
    const matches=actor?.action?.id==='paint'&&actor.activitySession?.sessionId===a?.sessionId&&
      actor.activitySession?.contentId===a?.contentId&&a?.sessionId;
    if(a&&!matches){
      const cancelled=projectArtCancellation(root,id,a.sessionId);
      if(cancelled.ok)root.artMarket=cancelled.artMarket;
    }
    if(actor?.action?.id==='paint'&&!matches&&(HOUSEHOLD_IDS.includes(id)||actor.action.paintMode!=='practice')){
      actor.action=null;actor.activitySession=null;actor.event='Действие живописи отменено';
    }
  }
}
export function getActor(root,id='alex') {
  return savedResidentActor(root,id);
}
export function getActorName(id='alex') {
  return RESIDENT_NAMES[id] || RESIDENT_NAMES.alex;
}
export function selectResident(root,id) {
  if (!(isIndependentSoloHousehold(root)?residentIdsForSimulation(root):HOUSEHOLD_IDS).includes(id)) return false;
  root.selectedSim=id;
  return true;
}

/** Choose the nearest *reachable* unoccupied bed half. This is not tied to
 * identity; either resident can sleep on either side on different nights.
 */
export function chooseFreeBedSlot(position,occupied=[],world=null,targetInstanceId=null) {
  // An explicit target must not silently redirect to a different saved bed.
  if(targetInstanceId!==null&&!resolveActionFurniture(world,'bed',targetInstanceId))
    return null;
  const origin=nearestWalkable(position,world);
  let best=null,bestCost=Infinity;
  for(const id of BED_SLOT_IDS){
    if(occupied.includes(id))continue;
    const to=furniturePoint(world,'bed',BED_SLOTS[id].approach,targetInstanceId);
    if(!to)continue;
    const path=findPath(origin,to,world);
    if(!path)continue;
    let prev=origin,cost=0;
    for(const point of path){
      cost+=Math.hypot(point.x-prev.x,point.z-prev.z);
      prev=point;
    }
    if(cost<bestCost){best=id;bestCost=cost;}
  }
  return best;
}
/** Two independently reserved physical halves, no owner-specific defaults.
 * Occupancy is kept in the existing optional v1 action.bedSlot.
 */
/** A slot belongs to a specific saved bed ID, not to the global prefab.
 * Keep the optional target argument last for every existing v1 callsite.
 */
export function bedSlotFor(root,residentId='alex',targetInstanceId=null) {
  if(!residentIdsForSimulation(root).includes(residentId))return null;
  const bed=resolveActionFurniture(root.world,'bed',targetInstanceId);
  if(!bed)return null;
  const self=getActor(root,residentId);
  if(!self)return null;
  const ownBed=self.action?.id==='bed'
    ?resolveActionFurniture(root.world,'bed',self.action.targetInstanceId):null;
  if(ownBed?.instanceId===bed.instanceId&&validBedSlot(self.action.bedSlot))
    return self.action.bedSlot;
  const taken=residentIdsForSimulation(root).filter(id=>id!==residentId)
    .map(id=>getActor(root,id)?.action).filter(action=>{
      if(action?.id!=='bed'||!validBedSlot(action.bedSlot))return false;
      return resolveActionFurniture(root.world,'bed',action.targetInstanceId)?.instanceId===bed.instanceId;
    }).map(action=>action.bedSlot);
  return chooseFreeBedSlot(self.position,taken,root.world,bed.instanceId);
}
export function bedDestinationFor(root,residentId='alex',targetInstanceId=null){
  const self=getActor(root,residentId);
  const requested=targetInstanceId??(self?.action?.id==='bed'
    ?self.action.targetInstanceId??null:null);
  const bed=resolveActionFurniture(root.world,'bed',requested);
  if(!bed)return null;
  const slot=bedSlotFor(root,residentId,bed.instanceId);
  return slot?furniturePoint(root.world,'bed',BED_SLOTS[slot].approach,bed.instanceId):null;
}
/** Beds capacity=2; each of the other furniture actions remains exclusive. */
export function furnitureAvailable(root,itemId,residentId='alex',targetInstanceId=null) {
  const item=itemId==='dining'
    ?((root.world?.outdoors?.features||[]).find(x=>x.instanceId===targetInstanceId&&
      x.itemId==='garden.table')||resolveActionFurniture(root.world,itemId,targetInstanceId))
    :resolveActionFurniture(root.world,itemId,targetInstanceId);
  if(!item)return false;
  if(root.additionalSocial?.physicalPlan?.bedId===item.instanceId)return false;
  if(itemId==='bed')return bedSlotFor(root,residentId,item.instanceId)!==null;
  if(extraReservesFurniture(root,itemId,item.instanceId))return false;
  if(itemId==='wash'&&!(root.kitchen?.dirtyDishes>0))return false;
  if(requiresKitchenStandingFloor(itemId)&&!furnitureActionApproach(root.world,itemId,item.instanceId))return false;
  const other=getActor(root,residentId==='alex'?'mira':'alex');
  if(itemId==='cook'){
    // One cooking resident owns the shared fridge/prep pipeline at a time.
    if(['cook','fridge'].includes(other?.action?.id)||(
      other?.action?.id==='dining'&&
      ['toFridge','taking'].includes(other.action.diningStage)))return false;
    return Boolean(chooseKitchenPlan(root.world,getActor(root,residentId)?.position,item.instanceId));
  }
  if(itemId==='fridge'&&other?.action?.id==='cook'&&
    ['toFridge','taking','toFridgeStore','storing'].includes(other.action.cookStage))return false;
  if(itemId==='sofa'&&other?.action?.id==='tv'&&
     other.action.watchSeatInstanceId===item.instanceId)return false;
  if(itemId==='sofa'&&readingSeatId(other?.action)===item.instanceId)return false;
  if(itemId==='seat'&&other?.action?.id==='dining'&&
    other.action.diningSeatInstanceId===item.instanceId)return false;
  if(itemId==='fridge'&&other?.action?.id==='dining'&&
    ['toFridge','taking'].includes(other.action.diningStage))return false;
  if(itemId==='dining'){
    // Two residents can dine at the same table, but must have different
    // real chairs; collection at the single fridge happens one at a time.
    if(other?.action?.id==='fridge'||(other?.action?.id==='dining'&&
      ['toFridge','taking'].includes(other.action.diningStage))||
      (other?.action?.id==='cook'&&
        ['toFridge','taking','toFridgeStore','storing'].includes(other.action.cookStage)))return false;
    const occupied=occupiedDiningSeats(root,residentId);
    return Boolean(chooseDiningSeat(root.world,getActor(root,residentId)?.position,
      item.instanceId,occupied));
  }
  if(itemId==='tv'&&other?.action?.id==='hobby'&&readingSeatId(other.action))
    return true; // TV itself remains usable; seating selection excludes readers.
  // A queued reading action may start only when a physically reachable
  // supported sitting place is actually free.
  if(itemId==='hobby'&&!chooseReadingSeat(root,residentId,item.instanceId))return false;
  return other?.action?.targetInstanceId!==item.instanceId &&
    !(other?.action?.id===itemId&&!other.action.targetInstanceId);
}
/** PF-04/A: shortest reachable fridge-to-seat journey at dispatch.
 * Explicit table commands still keep their exact target ID.
 */
export function nearestAvailableDiningTable(root,residentId='alex'){
  if(isIndependentSoloHousehold(root)||!HOUSEHOLD_IDS.includes(residentId))return additionalDiningPlan(root,residentId);
  const actor=getActor(root,residentId);
  if(!actor||!resolveActionFurniture(root?.world,'fridge'))return null;
  const taken=occupiedDiningSeats(root,residentId);
  const candidates=[
    ...(root.world?.furniture?.instances??[]).filter(t=>t.prefabId==='diningtable'&&t.location==='home'),
    ...(root.world?.outdoors?.features??[]).filter(t=>t.itemId==='garden.table')
  ];
  let best=null;
  for(const table of candidates){
    if(!furnitureAvailable(root,'dining',residentId,table.instanceId))continue;
    const seat=chooseDiningSeat(root.world,actor.position,table.instanceId,taken);
    if(!seat)continue;
    const distance=seat.cost;
    if(!best||distance<best.distance-1e-6||
      (Math.abs(distance-best.distance)<=1e-6&&table.instanceId<best.instanceId))
      best={instanceId:table.instanceId,distance,...(table.itemId==='garden.table'?{outdoor:true}:{})};
  }
  return best;
}
const objectRegistry=legacyObjectRegistry();
function validReadingSource(root,actor){
  const action=actor?.action;
  const item=action?.id==='hobby'
    ?resolveActionFurniture(root.world,'hobby',action.targetInstanceId):null;
  const activity=getActivityDefinition(HOBBY_ACTIVITIES,action?.activityId);
  const id=actor===root?'alex':'mira';
  const owned=action?.inventoryItemId===undefined||inventoryFor(root,id)
    .some(gift=>gift.type==='book'&&gift.id===action.inventoryItemId);
  return Boolean(owned&&item&&activity&&canReadHobbyContent(actor.skills,action.contentId)&&
    activityFitsItem(activity,getObjectItem(objectRegistry,item.itemDefinitionId)));
}
function validPaintingSource(root,actor){
  const action=actor?.action;
  const item=action?.id==='paint'
    ?resolveActionFurniture(root.world,'paint',action.targetInstanceId):null;
  const activity=getActivityDefinition(HOBBY_ACTIVITIES,action?.activityId);
  return Boolean(item&&activity?.id===PAINT_ACTIVITY_ID&&
    canPaintContent(actor.skills,HOBBY_SKILLS,action.contentId)&&
    activityFitsItem(activity,getObjectItem(objectRegistry,item.itemDefinitionId)));
}
function validMusicSource(root,actor){
  const action=actor?.action;
  const item=action?.id==='music'
    ?resolveActionFurniture(root.world,'music',action.targetInstanceId):null;
  const activity=getActivityDefinition(HOBBY_ACTIVITIES,action?.activityId);
  return Boolean(item&&MUSIC_ACTIVITY_IDS.includes(activity?.id)&&
    MUSIC_CONTENT_IDS.includes(action.contentId)&&
    activityFitsItem(activity,getObjectItem(objectRegistry,item.itemDefinitionId)));
}
export function chooseResidentAction(root,itemId,automatic=false,residentId='alex',targetInstanceId=null,
  activityId=null,contentId=null,musicPlan=null,inventoryItemId=null,recipeId=null,
  mirrorPractice=false,tvTalk=false,paintMode=null,paintExpectedPrice=null,showerSinging=false) {
  const item=itemId==='dining'
    ?((root.world?.outdoors?.features||[]).find(x=>x.instanceId===targetInstanceId&&
      x.itemId==='garden.table')||resolveActionFurniture(root.world,itemId,targetInstanceId))
    :resolveActionFurniture(root.world,itemId,targetInstanceId);
  if(residentUnavailableForHome(root,residentId))return false;
  if(!item||!HOUSEHOLD_IDS.includes(residentId)||
    !furnitureAvailable(root,itemId,residentId,item.instanceId))return false;
  const resident=getActor(root,residentId);
  let readingSeat=null,plannedMusic=null,diningSeat=null,kitchenPlan=null;
  if(itemId==='cook'){
    const level=currentSkillLevel(resident.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
    if(!canCookRecipe(root.kitchen,recipeId,level))return false;
    kitchenPlan=chooseKitchenPlan(root.world,resident.position,item.instanceId);
    if(!kitchenPlan)return false;
  }
  if(itemId==='dining'){
    if(recipeId!==null&&!hasKitchenServing(root.kitchen,recipeId))return false;
    const taken=occupiedDiningSeats(root,residentId);
    diningSeat=chooseDiningSeat(root.world,resident.position,item.instanceId,taken);
    if(!diningSeat)return false;
  }
  if(inventoryItemId!==null&&(
    itemId!=='hobby'||activityId!==READING_ACTIVITY_ID||
    !inventoryFor(root,residentId).some(gift=>gift.type==='book'&&
      gift.id===inventoryItemId)))return false;
  if(itemId==='hobby'){
    const activity=getActivityDefinition(HOBBY_ACTIVITIES,activityId);
    if(!activity||!canReadHobbyContent(resident.skills,contentId)||
      !activityFitsItem(activity,getObjectItem(objectRegistry,item.itemDefinitionId)))return false;
    readingSeat=chooseReadingSeat(root,residentId,item.instanceId);
    if(!readingSeat)return false;
  }
  const marketPainting=itemId==='paint'&&Object.hasOwn(root,'artMarket');
  if(marketPainting){
    reconcileArtMarket(root);
    const quote=artAdmissionQuote(root,residentId,paintMode,contentId);
    if(!quote.ok||quote.price!==paintExpectedPrice||(automatic&&paintMode!=='practice'))return false;
  }else if(paintMode!==null||paintExpectedPrice!==null)return false;
  if(itemId==='paint'){
    // H5b: a full collection is NOT a ring buffer. Finished works, including
    // those on a wall or in inventory, must not disappear on a 25th painting.
    if(!(marketPainting&&paintMode==='practice')&&(resident.createdWorks?.length||0)>=PAINT_WORKS_LIMIT)return false;
    const activity=getActivityDefinition(HOBBY_ACTIVITIES,activityId);
    if(activity?.id!==PAINT_ACTIVITY_ID||!canPaintContent(resident.skills,HOBBY_SKILLS,contentId)||
      !activityFitsItem(activity,getObjectItem(objectRegistry,item.itemDefinitionId)))return false;
  }
  if(itemId==='music'){
    const activity=getActivityDefinition(HOBBY_ACTIVITIES,activityId);
    if(!MUSIC_ACTIVITY_IDS.includes(activity?.id)||
      !MUSIC_CONTENT_IDS.includes(contentId)||
      !activityFitsItem(activity,getObjectItem(objectRegistry,item.itemDefinitionId)))
      return false;
    plannedMusic=musicPlan||chooseMusicListeningSpot(root.world,resident.position,item.instanceId);
    if(!plannedMusic||!validMusicListeningSpot(root.world,item.instanceId,plannedMusic.point))
      return false;
  }
  // Explicit actions never supersede an ongoing action or interrupt a social.
  // Future manual commands are stored by action-queue.js and dispatched later.
  if (!resident || resident.action || root.socialAction ||
    additionalSocialEngaged(root,residentId) ||
    (automatic && (root.paused||pendingActions(root.actionQueues,residentId).length)))return false;
  const slot=itemId==='bed'?bedSlotFor(root,residentId,item.instanceId):null;
  const previousEvent=resident.event,previousSession=resident.activitySession;
  const chosen=chooseAction(resident,itemId,automatic);
  if(chosen)resident.action.targetInstanceId=item.instanceId;
  if(chosen&&itemId==='mirror'&&mirrorPractice===true&&!automatic){
    resident.action.mirrorPractice=true;
    resident.event=mirrorActionLabel(resident.action);
  }
  if(chosen&&itemId==='tv'&&tvTalk===true&&!automatic)
    resident.action.tvTalk=true;
  if(chosen&&itemId==='shower'&&showerSinging===true&&!automatic){
    resident.action.showerSinging=true;
    resident.event='Петь в душе';
  }
  if(chosen&&itemId==='hobby'){
    const session=createActivitySession(HOBBY_ACTIVITIES,{
      sessionId:'reading:'+residentId+':'+root.actionQueues.nextSeq+':'+Math.round(root.minutes*1000),
      activityId,actorId:residentId,targetInstanceId:item.instanceId,contentId
    },HOBBY_CONTENT);
    if(!session){resident.action=null;return false;}
    resident.action.activityId=activityId;
    resident.action.contentId=contentId;
    if(inventoryItemId)resident.action.inventoryItemId=inventoryItemId;
    if(!beginReadingJourney(resident.action,readingSeat)){
      resident.action=null;return false;
    }
    resident.activitySession=session;
  }
  if(chosen&&itemId==='paint'){
    const session=createActivitySession(HOBBY_ACTIVITIES,{
      sessionId:'painting:'+residentId+':'+root.actionQueues.nextSeq+':'+Math.round(root.minutes*1000),
      activityId,actorId:residentId,targetInstanceId:item.instanceId,contentId
    },HOBBY_CONTENT);
    if(!session){resident.action=null;return false;}
    resident.action.activityId=activityId;
    resident.action.contentId=contentId;
    resident.activitySession=session;
    if(marketPainting){
      const transaction=projectArtAdmission(root,residentId,paintMode,paintExpectedPrice);
      if(!transaction.ok){
        resident.action=null;resident.activitySession=previousSession;resident.event=previousEvent;
        return false;
      }
      root.artMarket=transaction.artMarket;root.shop=transaction.shop;
      root.financialHistory=transaction.financialHistory;
    }
  }
  if(chosen&&itemId==='music'){
    const session=createActivitySession(HOBBY_ACTIVITIES,{
      sessionId:'music:'+residentId+':'+root.actionQueues.nextSeq+':'+Math.round(root.minutes*1000),
      activityId,actorId:residentId,targetInstanceId:item.instanceId,contentId
    },HOBBY_CONTENT);
    if(!session){resident.action=null;return false;}
    resident.action.activityId=activityId;
    resident.action.contentId=contentId;
    resident.action.musicSpot={x:plannedMusic.point.x,z:plannedMusic.point.z};
    resident.activitySession=session;
  }
  if(chosen&&itemId==='cook'){
    resident.action.recipeId=recipeId;
    resident.action.prepInstanceId=kitchenPlan.prepInstanceId;
    resident.action.cookStage='toFridge';
  }
  if(chosen&&itemId==='bed')resident.action.bedSlot=slot;
  if(chosen&&itemId==='dining'){
    resident.action.diningSeatInstanceId=diningSeat.instanceId;
    resident.action.diningStage='toFridge';
    if(recipeId!==null)resident.action.selectedRecipeId=recipeId;
  }
  // Book the same physical sofa before walking, so an ordinary rest or a
  // second television viewer cannot sit in the occupied spot.
  if(chosen&&itemId==='tv'){
    const seat=chooseTvSofa(root,residentId,item.instanceId);
    if(seat)resident.action.watchSeatInstanceId=seat.sofaId;
  }
  return chosen;
}

/** One global autonomy preference, mirrored into both independent actor controllers. */
/** A successfully queued player task outranks the addressed resident's own
 * autonomous task. A spontaneous social task reserves BOTH participants:
 * either can release it by receiving a player instruction. Never touch an
 * ongoing MANUAL action or another resident's independent object work.
 * Call only after enqueueAction succeeded.
 */
export function preemptAutomaticForManual(root,residentId){
  if(!root?.actionQueues||!residentIdsForSimulation(root).includes(residentId))return null;
  const resident=getActor(root,residentId);
  const removed={residentId,objectId:null,objectPhase:null,socialInitiator:null};
  // A queued manual instruction outranks spontaneous work, not an already
  // admitted manual rendezvous. Addressed and legacy sessions obey one rule.
  const addressed=root.additionalSocial;
  if(addressed?.automatic===true&&
    [addressed.initiator,addressed.partner].includes(residentId)&&
    cancelAddressedSocial(root,residentId)){
    removed.socialInitiator=addressed.initiator;
    for(const id of [addressed.initiator,addressed.partner]){
      const actor=getActor(root,id);
      if(actor)actor.event=id===residentId?'Выполняет поручение игрока':'Свободное время';
    }
  }
  if(resident?.action?.automatic===true){
    removed.objectId=resident.action.id;
    removed.objectPhase=resident.action.phase;
    if(removed.objectId==='swim'){if(!resident.action.exitRequested)requestPoolExit(root,residentId,'manual-command');}
    else resident.action=null;
    resident.activitySession=null;
    resident.event='Выполняет поручение игрока';
  }
  const social=root.socialAction;
  if(social?.automatic===true &&
    (social.initiator===residentId||social.partner===residentId)){
    removed.socialInitiator=social.initiator;
    cancelSocial(root);
    for(const id of [social.initiator,social.partner]){
      const actor=getActor(root,id);
      if(actor)actor.event=id===residentId
        ?'Выполняет поручение игрока':'Свободное время';
    }
  }
  if(removed.objectId||removed.socialInitiator)
    resident.autonomy.nextAt=Math.max(resident.autonomy.nextAt,root.minutes+7);
  return removed;
}

export function setHouseholdAutonomy(root,enabled) {
  if(isIndependentIntegratedHousehold(root)){
    setIndependentHouseholdControls(root,{autonomy:enabled===true});return root.autonomy.enabled;
  }
  setAutonomyEnabled(root,enabled);
  if (root.otherSim) setAutonomyEnabled(root.otherSim,enabled);
  for(const id of residentIdsForSimulation(root).slice(2)){
    const actor=savedAdditionalActor(root,id);
    if(!actor)continue;
    actor.autonomy.enabled=root.autonomy.enabled;
    if(!root.autonomy.enabled&&actor.action?.automatic){
      if(actor.action.id==='swim'){if(!actor.action.exitRequested)requestPoolExit(root,id,'autonomy-disabled');}
      else {actor.action=null;actor.event='Ждёт указаний';}
    }
  }
  if(!root.autonomy.enabled&&root.socialAction?.automatic)cancelSocial(root);
  if(!root.autonomy.enabled&&root.additionalSocial?.automatic)cancelAddressedSocial(root);
  return root.autonomy.enabled;
}

/** H1 real-time book practice: source/geometry/occupancy validated by household.
 * The H0 kernel returns session+XP together, both committed in one actor update.
 * Never awards during walking, after cancellation, or to the wrong resident.
 */
function advanceReading(root,id,minutes){
  const actor=getActor(root,id),action=actor?.action;
  if(action?.id!=='hobby'){if(actor&&!['music','paint'].includes(action?.id))actor.activitySession=null;return;}
  const stage=readingStage(action);
  const seat=stage?chooseReadingSeat(root,id,action.targetInstanceId,
    action.readingSeatInstanceId):null;
  if(!validReadingSource(root,actor)||
    !furnitureAvailable(root,'hobby',id,action.targetInstanceId)||
    (stage&&!seat)){
    actor.action=null;actor.activitySession=null;actor.event='Книжный шкаф или место чтения недоступны';return;
  }
  let session=actor.activitySession;
  if(!session||session.actorId!==id||session.activityId!==action.activityId||
    session.targetInstanceId!==action.targetInstanceId){
    actor.action=null;actor.activitySession=null;return;
  }
  // Stage timers are stepped AFTER the simulation tick, so the transition
  // from opening to using never earns a phantom same-frame reading reward.
  if(action.phase!=='using')return;
  if(stage&&readingStage(action)!=='reading')return;
  const target=stage
    ?furnitureActionApproach(root.world,'sofa',action.readingSeatInstanceId)
    :furnitureActionApproach(root.world,'hobby',action.targetInstanceId);
  // Only the real seated arrival (or an old pre-H1n shelf save) grants
  // skill XP. Walking with a borrowed book has no credited time.
  if(!target||Math.hypot(actor.position.x-target.x,actor.position.z-target.z)>.35){
    actor.action=null;actor.activitySession=null;actor.event='Не удалось добраться до места чтения';return;
  }
  if(session.phase==='walking')
    session=arriveActivitySession(session,{authorized:true,resourceAvailable:true});
  if(!session){actor.action=null;actor.activitySession=null;return;}
  const advanced=advanceActivitySession(HOBBY_ACTIVITIES,session,minutes,
    {authorized:true,resourceAvailable:true,paused:root.paused});
  session=advanced.session;
  const xp=creditActivityPractice(actor.skills,HOBBY_SKILLS,HOBBY_ACTIVITIES,session,
    {authorized:true,resourceAvailable:true,content:HOBBY_CONTENT});
  if(xp){actor.skills=xp.progress;session=xp.session;}
  actor.activitySession=session;
}
/** H2: leisure only at the actual occupied, reachable playback station. */
function advanceMusic(root,id,minutes){
  const actor=getActor(root,id),action=actor?.action;
  if(action?.id!=='music')return;
  const point=action.musicSpot;
  let session=actor.activitySession;
  if(!validMusicSource(root,actor)||
    !validMusicListeningSpot(root.world,action.targetInstanceId,point)||
    !furnitureAvailable(root,'music',id,action.targetInstanceId)||
    !session||session.actorId!==id||!MUSIC_ACTIVITY_IDS.includes(session.activityId)||
    session.activityId!==action.activityId||
    session.contentId!==action.contentId||
    session.targetInstanceId!==action.targetInstanceId){
    actor.action=null;actor.activitySession=null;
    actor.event='Музыкальный центр недоступен';return;
  }
  if(action.phase!=='using')return;
  if(!point||Math.hypot(actor.position.x-point.x,actor.position.z-point.z)>.35){
    actor.action=null;actor.activitySession=null;
    actor.event='Не удалось добраться до музыки';return;
  }
  if(session.phase==='walking')
    session=arriveActivitySession(session,{authorized:true,resourceAvailable:true});
  if(!session){actor.action=null;actor.activitySession=null;return;}
  const advanced=advanceActivitySession(HOBBY_ACTIVITIES,session,minutes,
    {authorized:true,resourceAvailable:true,paused:root.paused});
  actor.activitySession=advanced.session;
}
/** H5: verified physical practice is the only source of painting XP. */
function advancePainting(root,id,minutes){
  const actor=getActor(root,id),action=actor?.action;
  if(action?.id!=='paint')return;
  const target=furnitureActionApproach(root.world,'paint',action.targetInstanceId);
  let session=actor.activitySession;
  if(!validPaintingSource(root,actor)||
    !furnitureAvailable(root,'paint',id,action.targetInstanceId)||
    !session||session.actorId!==id||session.activityId!==PAINT_ACTIVITY_ID||
    session.contentId!==action.contentId||
    session.targetInstanceId!==action.targetInstanceId){
    actor.action=null;actor.activitySession=null;actor.event='Мольберт недоступен';return;
  }
  if(action.phase!=='using')return;
  if(!target||Math.hypot(actor.position.x-target.x,actor.position.z-target.z)>.35){
    actor.action=null;actor.activitySession=null;actor.event='Нет подхода к мольберту';return;
  }
  if(session.phase==='walking')
    session=arriveActivitySession(session,{authorized:true,resourceAvailable:true});
  if(!session){actor.action=null;actor.activitySession=null;return;}
  const advanced=advanceActivitySession(HOBBY_ACTIVITIES,session,minutes,
    {authorized:true,resourceAvailable:true,paused:root.paused});
  session=advanced.session;
  const xp=creditActivityPractice(actor.skills,HOBBY_SKILLS,HOBBY_ACTIVITIES,session,
    {authorized:true,resourceAvailable:true,content:HOBBY_CONTENT});
  if(xp){actor.skills=xp.progress;session=xp.session;}
  actor.activitySession=session;
}
/** Runtime-facing common clock/event seam. Legacy remains the production
 * executor. The independent executor requires an explicitly integrated root;
 * a plain parsed layout or an incomplete candidate cannot enter this path. */
export function advanceHouseholdRuntime(root,minutes,automaticMealReceipts=null,ownerToken=undefined,waitHost=null){
 const owner=requireNativeEffectOwner(root,ownerToken);
 const cursor=owner?captureNativeFinanceCursor(root):null;
 let events;
 if(isIndependentIntegratedHousehold(root)){
  events=[];
  if(tickIndependentSoloHousehold(root,minutes,events,ownerToken,waitHost)===null)return null;
 }else events=tickHousehold(root,minutes,automaticMealReceipts,ownerToken,waitHost);
 if(owner)scopeNativeFinanceSince(root,cursor,owner);
 return events;
}
/** A single time step, applied to both actors without doubling the household clock. */
// Optional ephemeral receipt sink for the scene; never serialized or used to admit an action.
export function tickHousehold(root,minutes,automaticMealReceipts=null,ownerToken=undefined,waitHost=null) {
  prepareHouseholdEffectStep(root,ownerToken);
  if(root?.kind===INDEPENDENT_SOLO_KIND||root?.kind===DETACHED_HOUSEHOLD_KIND)
    throw new Error('Unsupported detached household runtime');
  // A paused or invalid tick must be completely side-effect free, including Mira's fields.
  if (root.paused || dialogueNeedsDecision(root) || !Number.isFinite(minutes) || minutes<=0) return;
  if(!stepPartnerWaits(root,waitHost))return null;
  const biographySkills=biographySkillBefore(root,HOBBY_SKILLS,currentSkillLevel);
  reconcileArtMarket(root);
  // Preserve the actual verified TV-use window BEFORE the simulation action
  // expires during this tick. A score itself never grants an unobserved reward.
  const previousSportMinute=root.minutes;
  const sportsViewing=Object.fromEntries(residentIdsForSimulation(root).map(id=>{
    const actor=getActor(root,id),act=actor?.action;
    const goal=act?.id==='tv'&&furnitureActionApproach(root.world,act.watchSeatInstanceId?'sofa':'tv',act.watchSeatInstanceId||act.targetInstanceId);
    const verified=HOUSEHOLD_IDS.includes(id)||Boolean(goal&&Math.hypot(actor.position.x-goal.x,actor.position.z-goal.z)<=.4&&!residentUnavailableForHome(root,id)&&resolveActionFurniture(root.world,'tv',act.targetInstanceId));
    return [id,verified&&act?.id==='tv'&&act.phase==='using'&&!act.tvTalk
      ?Math.max(0,(ACTIONS.tv?.duration||36)-(act.elapsed||0)):0];
  }));
  const other=root.otherSim;
  if (!other) return tick(root,minutes);
  // Care must run BEFORE settlement if this tick crosses the end of a shift.
  const careerEvents=beginHouseholdCareerTime(root,root.minutes,root.minutes+minutes);
  other.minutes=root.minutes;
  other.paused=root.paused;
  other.speed=root.speed;
  other.autonomy.enabled=root.autonomy.enabled;
  beginHouseholdStockTime(root);
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),a=actor?.action;
    if(a?.id!=='mirror'||a.mirrorPractice!==true)continue;
    const point=furnitureActionApproach(root.world,'mirror',a.targetInstanceId);
    if(!point||(a.phase==='using'&&
      Math.hypot(actor.position.x-point.x,actor.position.z-point.z)>.45)||
      (a.phase==='walking'&&!findPath(actor.position,point,root.world))){
      actor.action=null;actor.event='Практика речи прервана: зеркало недоступно';
    }
  }
  // Singing is a manual shower variant, not remotely trainable practice.
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),a=actor?.action;
    if(a?.id!=='shower'||a.showerSinging!==true)continue;
    const point=furnitureActionApproach(root.world,'shower',a.targetInstanceId);
    if(!point||!furnitureAvailable(root,'shower',id,a.targetInstanceId)||
      (a.phase==='using'&&Math.hypot(actor.position.x-point.x,actor.position.z-point.z)>.45)||
      (a.phase==='walking'&&!findPath(actor.position,point,root.world))){
      actor.action=null;actor.event='Пение прервано: душ недоступен';
    }
  }
  // A removed/moved/unsupported standing work fixture cannot finish an
  // action from afar or from a different floor level.
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),action=actor?.action;
    if(!['prep','wash'].includes(action?.id))continue;
    const target=furnitureActionApproach(root.world,action.id,action.targetInstanceId);
    if(!target||action.id==='wash'&&root.kitchen.dirtyDishes===0||
      (action.phase==='using'&&Math.hypot(
        actor.position.x-target.x,actor.position.z-target.z)>.5)){
      actor.action=null;
      actor.event=action.id==='wash'?'Мойка недоступна или посуды больше нет':'Столешница недоступна';
    }
  }
  // LOT-B3: only a physically valid, occupied bench can restore Fun.
  // A removed/broken item or a teleported/restored resident never gets credit.
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),action=actor?.action;
    if(action?.id!=='bench')continue;
    const target=outdoorBenchApproach(root.world,action.targetInstanceId);
    if(!target||!outdoorBenchAvailable(root,id,action.targetInstanceId)||
      (action.phase==='using'&&Math.hypot(
        actor.position.x-target.x,actor.position.z-target.z)>.5)||
      (action.phase==='walking'&&!findPath(actor.position,target,root.world))){
      actor.action=null;actor.event='Скамейка недоступна';
    }
  }
  // A second cook cannot borrow the same fixture or multiply a single batch.
  // All ingredients remain reserved notionally until validated actual storage.
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),a=actor?.action;
    if(a?.id!=='grill')continue;
    const goal=['toFridgeStore','storing'].includes(a.grillStage)
      ?furnitureActionApproach(root.world,'fridge')
      :grillApproach(root.world,a.targetInstanceId);
    const level=currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
    if(!goal||!grillAvailable(root,id,a.targetInstanceId)||
      !canGrillRecipe(root.kitchen,a.recipeId,level)||
      (a.phase==='using'&&Math.hypot(actor.position.x-goal.x,
        actor.position.z-goal.z)>.6)){
      actor.action=null;actor.event='Готовка на гриле прервана';
    }
  }
  // Kitchen preflight: a moved/stored source or an interrupted resident
  // cannot finish a ghost dish. Check on every active simulation step.
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),action=actor?.action;
    if(action?.id!=='cook')continue;
    const level=currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
    const lookup=['toFridge','taking','toFridgeStore','storing'].includes(action.cookStage)
      ?furnitureActionApproach(root.world,'fridge')
      :action.cookStage==='toPrep'||action.cookStage==='preparing'
        ?furnitureActionApproach(root.world,'prep',action.prepInstanceId)
        :furnitureActionApproach(root.world,'cook',action.targetInstanceId);
    if(!cookingSourceValid(root.world,action)||
      !canCookRecipe(root.kitchen,action.recipeId,level)||!lookup||
      (action.phase==='using'&&Math.hypot(
        actor.position.x-lookup.x,actor.position.z-lookup.z)>.6)){
      actor.action=null;actor.event='Готовка прервана: нет продуктов или кухонного оборудования';
    }
  }
  // Dining validates the real table, exact chair and serving spot before
  // any hunger reward. Invalid geometry stops the meal without a benefit.
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),a=actor?.action;
    if(a?.id!=='dining')continue;
    const point=diningSeatApproach(root.world,a.targetInstanceId,a.diningSeatInstanceId);
    const other=getActor(root,id==='alex'?'mira':'alex');
    if(!point||(other?.action?.id==='seat'&&
        other.action.targetInstanceId===a.diningSeatInstanceId)||
       (other?.action?.id==='dining'&&
        other.action.diningSeatInstanceId===a.diningSeatInstanceId)||
       (a.diningStage==='eating'&&a.phase==='using'&&
        Math.hypot(actor.position.x-point.x,actor.position.z-point.z)>.36)){
      actor.action=null;actor.event='Стол или обеденный стул недоступен';
    }
  }
  // Only physically arrived diners consume cooked portions; leaving before
  // eating keeps inventory intact. Old table meals remain available.
  for(const id of HOUSEHOLD_IDS){
    const action=getActor(root,id)?.action;
    if(action?.id==='dining'&&action.phase==='using'&&
      action.diningStage==='eating'&&!action.portionTaken){
      const serving=takeKitchenServingDetails(root.kitchen,action.selectedRecipeId??null);
      if(action.selectedRecipeId&&!serving){
        getActor(root,id).action=null;
        getActor(root,id).event='Выбранное готовое блюдо закончилось';
        continue;
      }
      action.cookedRecipeId=serving?.recipeId??null;
      if(serving?.quality&&serving.quality!=='normal')
        action.cookedQuality=serving.quality;
      action.portionTaken=true;
    }
  }
  // Refuse stale/removed/stored/occupied reading sources before simulation
  // can grant Fun, and account only physically performed game minutes.
  advanceReading(root,'alex',minutes);
  advanceReading(root,'mira',minutes);
  advanceMusic(root,'alex',minutes);
  advanceMusic(root,'mira',minutes);
  advancePainting(root,'alex',minutes);
  advancePainting(root,'mira',minutes);
  const readyMusic=Object.fromEntries(HOUSEHOLD_IDS.map(id=>{
    const actor=getActor(root,id);
    return [id,actor.action?.id==='music'&&actor.activitySession?.phase==='ready'
      ?{action:actor.action,session:actor.activitySession}:null];
  }));
  // Capture only genuinely finished sessions: a canceled/removed station
  // never yields a work, even if the saved timer was nearly complete.
  const readyPaint=Object.fromEntries(HOUSEHOLD_IDS.map(id=>{
    const actor=getActor(root,id);
    return [id,actor.action?.id==='paint'&&actor.activitySession?.phase==='ready'
      ?{action:actor.action,session:actor.activitySession}:null];
  }));
  // Capture timed garden sessions before generic tick() clears a completed action.
  // Completion and persistent watermarks are committed once per household, not per actor.
  const gardenBefore=Object.fromEntries(HOUSEHOLD_IDS.map(id=>{
    const a=getActor(root,id).action;
    return [id,a?.id==='garden'&&a.phase==='using'
      ?{instanceId:a.targetInstanceId,actionId:a.gardenActionId,
          plantedAt:a.gardenPlantedAt,elapsed:a.elapsed,
          automatic:a.automatic===true,
          goal:a.gardenGoal?{...a.gardenGoal}:null}:null];
  }));
  // Capture stages BEFORE the simulation. The completion tick may switch
  // reading→closing; it must not also consume a full closing interval.
  const stageBefore=Object.fromEntries(HOUSEHOLD_IDS.map(id=>
    [id,readingStage(getActor(root,id)?.action)]));
  const shared=liveSharedTv(root);
  const paired=livePairedHobby(root);
  const watchMinutes=shared?Math.min(minutes,Math.max(0,
    sharedDuration(root.socialAction.shared)-root.socialAction.elapsed)):0;
  const pairMinutes=paired?Math.min(minutes,Math.max(0,
    sharedDuration(root.socialAction.shared)-root.socialAction.elapsed)):0;
  // Only consenting, separated, arrived residents viewing a real live football
  // game can leave a bounded memory; no second Fun/Social/pay receipt.
  observeSharedSportsWatch(root,watchMinutes);
  // Toggle after the real A* arrival, never when walking/queued/paused.
  // Capture state before tick completion so short actions cannot miss it.
  switchLampAtArrival(root.world,root);
  switchLampAtArrival(root.world,other);
  const alexUse=captureObjectUse(root),miraUse=captureObjectUse(other);
  const alexLeisure=captureTaskLeisure(root,root),miraLeisure=captureTaskLeisure(root,other);
  const kitchenBefore=Object.fromEntries(HOUSEHOLD_IDS.map(id=>{
    const actor=getActor(root,id),a=actor.action;
    if(!a)return [id,null];
    const recipe=a.id==='cook'?kitchenRecipe(a.recipeId):
      a.id==='grill'?grillRecipe(a.recipeId):null;
    const cookingMinutes=recipe&&a.phase==='using'&&
      (a.cookStage==='cooking'||a.grillStage==='cooking')
      ?Math.min(minutes,Math.max(0,recipe.cookMinutes-a.elapsed)):0;
    return [id,{action:a,id:a.id,phase:a.phase,
      stage:a.diningStage,cookStage:a.cookStage,grillStage:a.grillStage,recipeId:recipe?.id,
      cookingMinutes}];
  }));
  // Away residents do not eat, cook, paint, socialize or run household AI.
  // Advance only the single canonical clock (once per resident in their v1
  // representation). The at-home partner still receives the full tick.
  const familyMealStart=root.minutes,familyMealSamples=[];
  const alexMeal=captureFamilyMeal(root,'alex',root,familyMealStart),miraMeal=captureFamilyMeal(root,'mira',other,familyMealStart);
  if(residentAwayAtWork(root,'alex'))root.minutes+=minutes;
  else tick(root,minutes,root.world);
  if(residentAwayAtWork(root,'mira'))other.minutes+=minutes;
  else tick(other,minutes,root.world);
  collectFamilyMeal(familyMealSamples,alexMeal,minutes);collectFamilyMeal(familyMealSamples,miraMeal,minutes);
  if(!residentAwayAtWork(root,'alex'))settleTaskLeisure(root,'alex',root,alexLeisure);
  if(!residentAwayAtWork(root,'mira'))settleTaskLeisure(root,'mira',other,miraLeisure);
  // Pool movement and rewards run exactly once after natural need decay,
  // never on UI frames, queue dispatch or inside the PlayCanvas renderer.
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),wasSwimming=actor.action?.id==='swim',wasManual=wasSwimming&&actor.action.automatic===false;
    if(wasSwimming&&residentAwayAtWork(root,id))
      interruptPoolSwimForWork(root,id);
    if(!residentAwayAtWork(root,id)){
      const swimResult=advancePoolSwim(root,id,minutes,waterHost);
      // Wet time alone is insufficient: the swimmer must safely exit.
      if(wasSwimming&&!actor.action&&swimResult?.completed&&swimResult.mode==='swim'){
        completePoolSwimMind(actor,root.world);
        recordManualPoolRecall(actor,root.minutes,wasManual);
      }
      if(actor.action?.id==='swim'||swimResult?.completed)
        refreshMind(actor,root.world);
    }
  }
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),before=kitchenBefore[id];
    if(!before)continue;
    if(before.id==='cook'){
      if(before.cookingMinutes>0){
        const max=HOBBY_SKILLS.skills[COOKING_SKILL_ID].xpThresholds.at(-1);
        actor.skills.xpById[COOKING_SKILL_ID]=Math.min(max,
          Math.round(((actor.skills.xpById[COOKING_SKILL_ID]||0)+
            scaleSkillXP(before.cookingMinutes*1.05))*1000000)/1000000);
      }
      if(before.phase==='using'&&before.cookStage==='storing'&&
        !actor.action&&before.recipeId){
        const level=currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
        if(finishKitchenRecipe(root.kitchen,before.recipeId,level)){
          actor.event='Убрал «'+kitchenRecipe(before.recipeId).label+'» в холодильник';
          // Freshly cooked food belongs to the shared fridge first. Hungry
          // cooks can then fetch ONE real serving via the existing dining route.
          const table=nearestAvailableDiningTable(root,id);
          // Only a committed automatic batch can shorten the scene's repeat
          // idle wait. The native seven-minute cooldown and ordinary admission
          // remain authoritative; manual cooking gets no receipt.
          if(before.action.automatic===true&&Array.isArray(automaticMealReceipts))
            automaticMealReceipts.push(id);
          if(before.action.automatic!==true&&
            shouldEatFreshKitchenMeal(actor.needs.hunger,Boolean(table))&&
            chooseResidentAction(root,'dining',false,id,table.instanceId,
              null,null,null,null,before.recipeId))
            actor.event='Проголодался · берёт одну порцию «'+
              kitchenRecipe(before.recipeId).label+'»';
        }
      }
    }
    if(before.id==='grill'){
      if(before.cookingMinutes>0){
        const max=HOBBY_SKILLS.skills[COOKING_SKILL_ID].xpThresholds.at(-1);
        actor.skills.xpById[COOKING_SKILL_ID]=Math.min(max,
          Math.round(((actor.skills.xpById[COOKING_SKILL_ID]||0)+
            scaleSkillXP(before.cookingMinutes*1.05))*1000000)/1000000);
      }
      if(before.phase==='using'&&before.grillStage==='storing'&&
        !actor.action&&before.recipeId){
        const level=currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
        if(finishGrillRecipe(root.kitchen,before.recipeId,level)){
          actor.event='Гриль: «'+grillRecipe(before.recipeId).label+'» готово';
          const table=nearestAvailableDiningTable(root,id);
          if(shouldEatFreshKitchenMeal(actor.needs.hunger,Boolean(table))&&
            chooseResidentAction(root,'dining',false,id,table.instanceId,
              null,null,null,null,before.recipeId))
            actor.event='Идёт поесть «'+grillRecipe(before.recipeId).label+'»';
        }
      }
    }
    if(before.id==='mirror'&&before.phase==='using'&&
      before.action.mirrorPractice===true&&!actor.action&&
      before.action.elapsed>=MIRROR_SPEECH_DURATION&&
      actor.event===mirrorActionLabel(before.action)+' — готово'){
      const point=furnitureActionApproach(root.world,'mirror',before.action.targetInstanceId);
      if(point&&Math.hypot(actor.position.x-point.x,actor.position.z-point.z)<=.45){
        const cap=HOBBY_SKILLS.skills.charisma.xpThresholds.at(-1);
        const previous=actor.skills.xpById.charisma||0;
        const next=Math.min(cap,previous+scaleSkillXP(MIRROR_SPEECH_XP));
        actor.skills.xpById.charisma=next;
        actor.event='Речь отрепетирована · харизма +'+(next-previous)+' XP';
        recordTaskOutcome(root,id,'speech','speech:'+before.action.targetInstanceId+':'+Math.round(root.minutes*1e6));
      }
    }
    if(before.id==='dining'&&before.phase==='using'&&
      before.stage==='eating'&&!actor.action)recordDirtyDish(root.kitchen);
    if(before.id==='wash')settlePhysicalDishWash(root,actor,before.action,ACTIONS.wash);
  }
  // FOOD-R1: only elapsed game time can fulfill a paid delivery, once.
  // The shared phase does not depend on how many residents occupy the home.
  settleHouseholdStockTime(root,ownerToken);
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),completed=readyPaint[id],music=readyMusic[id];
    if(music&&!residentAwayAtWork(root,id)&&!actor.action)
      recordCompletedHobby(actor,id,music.action,music.session,root.minutes);
    if(completed&&!actor.action&&actor.activitySession===completed.session){
      if(Object.hasOwn(root,'artMarket')){
        const result=projectArtCompletion(root,id);
        if(result.ok){
          root.artMarket=result.artMarket;actor.createdWorks=result.works;
          if(!result.work&&!residentAwayAtWork(root,id))
            recordCompletedHobby(actor,id,completed.action,completed.session,root.minutes,(tag,stamp)=>recordStoryDrawing(root,id,tag,stamp));
          if(result.work){recordAspirationArtwork(root,id,result.work);recordBiographyArtwork(root,id,result.work);}
          recordTaskOutcome(root,id,'paint',completed.session.sessionId);
          actor.event=result.work?'Готова картина «'+HOBBY_CONTENT.entries[result.work.contentId].label+'»':'Практика живописи завершена';
        }
      }else{
        const result=finishPainting({session:completed.session,actor,actorId:id,
          world:root.world,at:root.minutes,registry:HOBBY_ACTIVITIES,skills:HOBBY_SKILLS});
        if(result){actor.createdWorks=result.works;
          recordAspirationArtwork(root,id,result.work);
          recordBiographyArtwork(root,id,result.work);
          recordTaskOutcome(root,id,'paint',completed.session.sessionId);
          actor.event='Готова картина «'+HOBBY_CONTENT.entries[result.work.contentId].label+'»';}
      }
      actor.activitySession=null;
    }
  }
  for(const id of HOUSEHOLD_IDS){
    const actor=getActor(root,id),action=actor?.action;
    if(action?.id==='hobby'&&action.phase==='walking'&&
      readingStage(action)===stageBefore[id]){
      const progressed=advanceReadingJourney(action,minutes);
      if(progressed.done){
        const shelf=furnitureActionApproach(root.world,'hobby',action.targetInstanceId);
        if(shelf&&!residentAwayAtWork(root,id)&&
          Math.hypot(actor.position.x-shelf.x,actor.position.z-shelf.z)<=.35)
          recordCompletedHobby(actor,id,action,actor.activitySession,root.minutes);
        actor.action=null;actor.activitySession=null;
        actor.event='Книга возвращена в шкаф';
      }
    }
  }
  // Canonical F4b3 item-use receipts and H1 reading XP coexist.
  settleObjectUseStep({world:root.world,actor:root,before:alexUse});
  settleObjectUseStep({world:root.world,actor:other,before:miraUse});
  for(const id of HOUSEHOLD_IDS){
    const person=getActor(root,id);
    if(!['hobby','music','paint'].includes(person.action?.id))person.activitySession=null;
  }
  reconcileArtMarket(root);
  if(watchMinutes>0){
    // Fun reflects REAL time in front of a running screen. Only the final
    // canonically accepted leisure receipt later grants the SOCIAL benefit.
    for(const id of HOUSEHOLD_IDS){
      const actor=getActor(root,id),seat=shared.places[id]?.seatId;
      const efficiency=voluntaryMoodEfficiency(actor,{type:'shared',mode:'leisure'});
      actor.needs.fun=Math.min(100,actor.needs.fun+
        ACTIONS.tv.benefitPerMinute*efficiency*watchMinutes);
      if(seat)actor.needs.energy=Math.min(100,actor.needs.energy+
        NEED_DECAY_PER_MINUTE.energy*watchMinutes);
      refreshMind(actor,root.world);
    }
  }
  if(pairMinutes>0&&livePairedHobby(root)){
    const session=root.socialAction.shared;
    const credited=Math.min(pairMinutes,Math.max(0,
      sharedDuration(session)-Math.max(session.creditedMinutes,root.socialAction.elapsed)));
    if(credited>0){
      creditPairedHobbyMinutes(root,HOUSEHOLD_IDS,session.choiceId,credited);
      session.creditedMinutes=Math.min(sharedDuration(session),
        session.creditedMinutes+credited);
    }
  }
  // Use the ONE shared household clock for growth. Never credit dry or offline hours.
  settleHouseholdGardenTime(root);
  for(const id of HOUSEHOLD_IDS){
    const before=gardenBefore[id],actor=getActor(root,id);
    const currentGarden=gardenView(root.world.outdoors,before?.instanceId,root.minutes);
    if(before&&!actor.action&&currentGarden&&
      (!Number.isFinite(before.plantedAt)||before.plantedAt===currentGarden.plantedAt)&&
      before.goal&&Math.hypot(actor.position.x-before.goal.x,
        actor.position.z-before.goal.z)<=.45&&
      before.elapsed+minutes>=GARDEN_DURATION[before.actionId]){
      if(settleGardenAction(root,id,before.instanceId,before.actionId)){
        if(['water','inspect','admire'].includes(before.actionId))
          completeGardenExperience(root,id,before.instanceId,before.actionId);
        // The cleared action is the single completion receipt, preventing
        // walking/queued/paused/canceled/autonomous/reload XP duplication.
        const award=creditGardenPractice(actor.skills,HOBBY_SKILLS,before.actionId,
          {automatic:before.automatic});
        if(award){
          actor.skills=award.progress;
          if(award.gained>0)actor.event+=' · садоводство +'+award.gained+' XP';
        }
      }
    }
  }
  // Both clocks remain identical (including when paused).
  other.minutes=root.minutes;
  tickAdditionalResidents(root,minutes,residentMealSequence,residentOptionalDomainOrder,familyMealSamples);
  settleFamilyMeals(root,familyMealSamples,familyMealStart,root.minutes);
  if(!dispatchAddressedSocial(root)&&!startFamilyAddressedSocial(root))startDiscretionaryAddressedSocial(root);
  tickAddressedSocial(root,minutes);
  for(const id of HOUSEHOLD_IDS)if(residentAwayAtWork(root,id))
    refreshMind(getActor(root,id),root.world);
  tickSocial(root,minutes);
  reconcileFamilySocial(root);
  const phoneEvents=progressPhoneCalls(root,root.minutes);
  if(!waitHost)stepPartnerWaits(root);
  // One sports timeline for the whole household; UI and both residents only read it.
  settleHouseholdSportsTime(root,previousSportMinute,minutes,sportsViewing);
  applyWorkMoodContext(root,{additional:true});
  refreshGardenWishes(root);
  // One family calendar, one weekly bill cycle, never one charge per resident.
  const billEvents=settleHouseholdBillTime(root,root.minutes-minutes);
  if(gameDayIndex(previousSportMinute)!==gameDayIndex(root.minutes))syncRecurringTasks(root);
  recordBiographySkills(root,biographySkills,HOBBY_SKILLS,currentSkillLevel);
  return [...careerEvents,...phoneEvents,...billEvents];
}

/** Garden opportunity belongs to the SAME household brain, after social/self-care.
 * It never inserts an automatic task into the player's FIFO queue.
 */
// LP03-B1: a read-only optional intent, after the established care/social/
 // garden/pool dispatch. Only existing, free solo book and listening lanes.
export function residentHobbyOpportunity(root,id='alex',explicitOnly=false){
  if(!root||!HOUSEHOLD_IDS.includes(id)||root.paused||!root.autonomy?.enabled||
    root.socialAction||root.phoneCalls?.active||additionalSocialEngaged(root,id)||
    pendingActions(root.actionQueues,id).length||residentUnavailableForHome(root,id))return null;
  const actor=getActor(root,id);
  if(!optionalResidentHobbyEligible(root,id,actor))return null;
  const dance=actor.needs.energy>=85&&actor.needs.fun<=60;
  const lanes=[
    {tag:'books',actionId:'hobby',activityId:READING_ACTIVITY_ID,contentId:READING_CONTENT_ID},
    {tag:'music',actionId:'music',activityId:dance?MUSIC_DANCE_ACTIVITY_ID:MUSIC_ACTIVITY_ID,
      contentId:MUSIC_CONTENT_IDS[dance?1:0]},
    {tag:'drawing',actionId:'paint',activityId:PAINT_ACTIVITY_ID,contentId:PAINT_CONTENT_IDS[0]}
  ];
  // Habits only order liked lanes; the existing capability checks still
  // select the first actually reachable, available, free activity.
  for(const lane of rankResidentHobbies(actor,id,lanes.filter(l=>
    residentHobbyAffinity(actor,id,l.tag,root.minutes)>(explicitOnly ? .5 : 0)),root.minutes,aspirationHobbyMotive(root,id))){
    if(lane.actionId==='hobby'&&!canReadHobbyContent(actor.skills,lane.contentId))continue;
    // Never auto-produce saleable art or activate the optional market.
    if(lane.actionId==='paint'&&(!Object.hasOwn(root,'artMarket')||
      !canPaintContent(actor.skills,HOBBY_SKILLS,lane.contentId)||
      !(()=>{const q=artAdmissionQuote(root,id,'practice',lane.contentId);
        return q.ok&&q.price===0;})()))continue;
    const activity=getActivityDefinition(HOBBY_ACTIVITIES,lane.activityId);
    for(const entry of root.world?.furniture?.instances||[]){
      const item=resolveActionFurniture(root.world,lane.actionId,entry.instanceId);
      if(!item||item.instanceId!==entry.instanceId||
        !activityFitsItem(activity,getObjectItem(objectRegistry,item.itemDefinitionId))||
        !furnitureAvailable(root,lane.actionId,id,item.instanceId))continue;
      if(lane.actionId!=='music'){
        const point=furnitureActionApproach(root.world,lane.actionId,item.instanceId);
        if(!point||!findPath(actor.position,point,root.world))continue;
      }else if(!chooseMusicListeningSpot(root.world,actor.position,item.instanceId))continue;
      return {actionId:lane.actionId,activityId:lane.activityId,contentId:lane.contentId,
        targetInstanceId:item.instanceId,...(lane.actionId==='paint'?{paintMode:'practice',paintExpectedPrice:0}:{})};
    }
  }
  return null;
}
/** LP08B3: only an ordinary, discretionary conversation may yield to
 * a real liked solo hobby. The existing 65 social-urge boundary is shared
 * by both participants; preserve repairs, conflict and all richer invitations.
 * No outdoor sampling or social receipt is consumed by this projection.
 */
export function preferredSoloHobbyBeforeTalk(root,id,socialIdea){
  if(socialIdea!=='talk'||!root||!HOUSEHOLD_IDS.includes(id)||canReconcile(root))return null;
  const actor=getActor(root,id),peer=getActor(root,id==='alex'?'mira':'alex');
  if(!actor||!peer||[actor,peer].some(a=>!Number.isFinite(a.needs?.social)||a.needs.social<65)||
    preferenceAffinity(actor.personality,'socializing')>0||
    root.kitchen?.dirtyDishes>=3||sportsAutoIntent(root,id))return null;
  return residentHobbyOpportunity(root,id,true);
}
export function residentGardenOpportunity(root,id='alex'){
  if(!root||residentUnavailableForHome(root,id))return null;
  return considerAutonomousGarden(root,id);
}
export function recordResidentGardenStart(root,id,instanceId){
  return noteAutonomousGardenStart(root,id,instanceId);
}

export function residentPoolOpportunity(root,id='alex'){
  return considerAutonomousPool(root,id);
}
export function recordResidentPoolStart(root,id){
  return recordAutonomousPoolStart(root,id);
}
/** LP08B: explicit interests order only discretionary domain attempts.
 * Equal affinities preserve the historical garden/pool/hobby order.
 * Garden/pool consume their existing opportunity slots only when reached;
 * do not speculate by calling their stateful consideration functions early.
 * Within hobbies the existing LP04/05/06 rank remains authoritative.
 */
export function residentOptionalDomainOrder(profile){
  const affinity=tag=>preferenceAffinity(profile,tag);
  return [
    {id:'garden',affinity:affinity('gardening'),order:0},
    {id:'pool',affinity:affinity('games'),order:1},
    {id:'hobby',affinity:Math.max(...['books','music','drawing'].map(affinity)),order:2}
  ].sort((a,b)=>b.affinity-a.affinity||a.order-b.order).map(x=>x.id);
}

/** Only after the scene's existing social and ordinary-care dispatch.
 * Each domain retains its real eligibility check, resource plan, sample
 * accounting and native admission. This function owns no action/reward.
 */
export function tryResidentOptionalActivity(root,id,admit){
  if(!root||!HOUSEHOLD_IDS.includes(id)||typeof admit!=='function'||
    root.paused||!root.autonomy?.enabled||root.socialAction||root.phoneCalls?.active||
    additionalSocialEngaged(root,id)||pendingActions(root.actionQueues,id).length||
    residentUnavailableForHome(root,id))return null;
  const actor=getActor(root,id);
  if(!actor||actor.action||root.minutes<actor.autonomy.nextAt)return null;
  // Do not turn a blocked ordinary care option into spare-time leisure.
  if(autonomousChoice(createCareContext(actor,{residentId:id,minutes:root.minutes,
    paused:root.paused,enabled:root.autonomy.enabled})))return null;
  const opportunities={garden:residentGardenOpportunity,pool:residentPoolOpportunity,
    hobby:residentHobbyOpportunity};
  const baseline=residentOptionalDomainOrder(actor.personality),order=memoryOptionalOrder(actor,root.minutes,baseline);
  for(const domain of order){
    if(actor.action)break;
    const plan=opportunities[domain](root,id);
    if(plan&&admit(domain,plan,domain==='pool'&&order!==baseline?'memory-pool':null))return domain;
  }
  return null;
}
/** LP09: one freshly evaluated food intent, never a saved FIFO or a second
 * executor. A ready meal wins; cooking is a bounded alternative to a snack
 * only when there is time, existing stock and a real kitchen/table.
 * Native scene admission still rechecks the exact action and route. */
/** LS09: a mutually accepted meal is only a discretionary suggestion to LP09.
 * Existing food stock, route admission and single refrigerator remain authoritative.
 * Never enqueue peers or hold seats ahead of their own decisions. */
function familyMealIntent(root,id,ready){
  const now=root.minutes,actor=getActor(root,id);
  const hour=now%1440/60;
  if(hour<7||hour>=22||actor.needs.hunger<25||actor.needs.hunger>70)return null;
  const tables=[...(root.world?.furniture?.instances??[]).filter(t=>t.prefabId==='diningtable'&&t.location==='home'),
    ...(root.world?.outdoors?.features??[]).filter(t=>t.itemId==='garden.table')];
  for(const plan of familyMealCandidates(root,id)){
    const peers=plan.participants.map(who=>({id:who,actor:getActor(root,who)}));
    if(peers.some(({id:who,actor:p})=>{
      if(!p||residentUnavailableForHome(root,who)||additionalSocialEngaged(root,who)||
        pendingActions(root.actionQueues,who).length||p.workRecovery?.until>now||pendingWorkIncident(root,who))return true;
      if(p.action?.id==='dining')return false;
      if(p.action||now<p.autonomy.nextAt||p.needs.hunger<25||p.needs.hunger>70||
        ['energy','bladder','hygiene'].some(k=>!Number.isFinite(p.needs[k])||p.needs[k]<55))return true;
      const contract=root.careerSystem?.byResident?.[who];
      const shift=contract&&nextCareerShift(root.calendar,contract,Math.max(0,now-.001));
      return Boolean(shift&&shift.start-now<90||contract?.currentShift&&contract.currentShift.start-now<90);
    }))continue;
    const dining=peers.filter(p=>p.actor.action?.id==='dining');
    const fixed=[...new Set(dining.map(p=>p.actor.action.targetInstanceId))];
    if(fixed.length>1)continue;
    // Stock must cover unserved participants; this is a check, not a reservation.
    const unserved=peers.filter(p=>!p.actor.action?.portionTaken).length;
    if(ready.reduce((n,x)=>n+x.portions,0)<unserved)continue;
    let best=null;
    for(const table of tables){
      if(fixed.length&&table.instanceId!==fixed[0])continue;
      if(HOUSEHOLD_IDS.includes(id)?!furnitureAvailable(root,'dining',id,table.instanceId):!additionalDiningPlan(root,id,table.instanceId))continue;
      const taken=occupiedDiningSeats(root,id),seats=[...taken];
      let cost=0,valid=true;
      for(const p of [{id,actor},...peers.filter(p=>p.id!==id&&!p.actor.action)]){
        const seat=chooseDiningSeat(root.world,p.actor.position,table.instanceId,seats);
        if(!seat){valid=false;break;}seats.push(seat.instanceId);cost+=seat.cost;
      }
      if(valid&&(!best||cost<best.cost||cost===best.cost&&table.instanceId<best.id))best={id:table.instanceId,cost};
    }
    if(best)return {actionId:'dining',targetInstanceId:best.id,recipeId:ready[0].recipeId,reason:'family-meal'};
  }
  return null;
}

export function residentMealSequence(root,id,idea){
  if((idea!=='fridge'&&idea!==null)||!root?.autonomy?.enabled||!residentIdsForSimulation(root).includes(id)||
    root.paused||root.socialAction||root.phoneCalls?.active||
    additionalSocialEngaged(root,id)||residentUnavailableForHome(root,id)||
    pendingActions(root.actionQueues,id).length)return null;
  const actor=getActor(root,id),now=root.minutes;
  if(!actor||actor.action||!Number.isFinite(now)||!Number.isFinite(actor.autonomy?.nextAt)||
    now<actor.autonomy.nextAt)return null;
  const ready=preparedKitchenMeals(root.kitchen);
  const family=ready.length&&(!isIndependentSoloHousehold(root)||isIndependentIntegratedHousehold(root))?familyMealIntent(root,id,ready):null;
  if(family)return family;
  if(idea!=='fridge')return null;
  if(ready.length){
    const table=nearestAvailableDiningTable(root,id);
    return table?{actionId:'dining',targetInstanceId:table.instanceId,
      recipeId:ready[0].recipeId}:null;
  }
  // Preserve the immediate snack for urgent care, imminent work or a
  // competing physical deficit. These conservative bounds are provisional.
  const hour=now%1440/60;
  if(hour<7||hour>=20||!Number.isFinite(actor.needs?.hunger)||
    actor.needs.hunger<35||actor.needs.hunger>55||
    ['energy','bladder','hygiene'].some(key=>
      !Number.isFinite(actor.needs?.[key])||actor.needs[key]<45)||
    actor.workRecovery?.until>now||pendingWorkIncident(root,id))return null;
  const contract=root.careerSystem?.byResident?.[id];
  if(contract){
    const shift=nextCareerShift(root.calendar,contract,Math.max(0,now-.001));
    if((shift&&shift.start-now<120)||
      (contract.currentShift&&contract.currentShift.start-now<120))return null;
  }
  const level=currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
  const recipe=Object.values(KITCHEN_RECIPES)
    .filter(r=>canCookRecipe(root.kitchen,r.id,level))
    .sort((a,b)=>a.cookMinutes-b.cookMinutes||a.id.localeCompare(b.id))[0];
  if(!recipe||!nearestAvailableDiningTable(root,id))return null;
  const stove=(root.world?.furniture?.instances||[])
    .filter(item=>item.prefabId==='stove'&&item.location==='home')
    .sort((a,b)=>a.instanceId.localeCompare(b.instanceId))
    .find(item=>furnitureAvailable(root,'cook',id,item.instanceId));
  return stove?{actionId:'cook',targetInstanceId:stove.instanceId,recipeId:recipe.id}:null;
}

export function residentAutonomousChoice(root,id='alex',onReason=null) {
  const selected=(action,code)=>{onReason?.(code);return action;};
  if(residentUnavailableForHome(root,id))return null;
  if(root.socialAction||additionalSocialEngaged(root,id)||
    root.phoneCalls?.active||pendingActions(root.actionQueues,id).length)return null;
  const resident=getActor(root,id);
  if (!root.autonomy.enabled || !resident || root.paused) return null;
  resident.autonomy.enabled=root.autonomy.enabled;
  resident.paused=root.paused;
  resident.minutes=root.minutes;
  if(root.minutes<resident.autonomy.nextAt)return null;
  // Essential self-care always takes precedence over housekeeping.
  const urgent=Math.min(...['hunger','energy','bladder','hygiene'].map(
    key=>resident.needs?.[key]??100))<25;
  // Existing wash executor settles one batch of up to three real dishes.
  // Personality changes optional timing only; no new action or saved state.
  const dishes=root.kitchen?.dirtyDishes;
  const traits=Array.isArray(resident.personality?.traitIds)?resident.personality.traitIds:[];
  const idleLegacy=HOUSEHOLD_IDS.includes(id)&&!resident.action;
  const neat=idleLegacy&&traits.includes('habits.neat')&&!traits.includes('habits.untidy');
  const untidy=idleLegacy&&traits.includes('habits.untidy')&&!traits.includes('habits.neat');
  const standardWash=!urgent&&dishes>=DISH_AUTO_WASH_THRESHOLD&&
    furnitureAvailable(root,'wash',id);
  // One extra batch is a hard ceiling on discretionary postponement.
  const deferWash=standardWash&&untidy&&dishes<DISH_AUTO_WASH_THRESHOLD+3;
  if(standardWash&&!deferWash)return selected('wash','dirty-dishes');
  // Keep the normal sports priority when standard washing was not due.
  if(!standardWash&&!urgent&&sportsAutoIntent(root,id)&&furnitureAvailable(root,'tv',id))return selected('tv','sports');
  const evaluation=evaluateAutonomy(createCareContext(resident,{
    residentId:id,minutes:root.minutes,paused:root.paused,enabled:root.autonomy.enabled
  }));
  const proposal=evaluation.selected;
  for(const candidate of rankEligibleCare(evaluation)){
    if(furnitureAvailable(root,candidate.id,id))return selected(candidate.id,careReason(candidate));
  }
  if(standardWash)return selected('wash','dirty-dishes');
  // Early cleaning is spare-time initiative, not a new essential need.
  if(neat&&!urgent&&!proposal&&Number.isInteger(dishes)&&dishes>=3&&
    dishes<DISH_AUTO_WASH_THRESHOLD&&furnitureAvailable(root,'wash',id))return selected('wash','neat-dishes');
  return null;
}
