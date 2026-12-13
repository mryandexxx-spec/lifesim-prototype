import {compactOrdinarySocialScope} from './city/ordinary-social-scope.js';
import {prepareHouseholdEffectStep} from './household-clock.js';
import {compactNativeLotView} from './city/native-lot.js';
import {spatialContext,residentAtHome} from './city/spatial-context.js';
import {validateSpatialRuntime,dispatchNativeTravel,tickNativeSpatialResident,outsidePeersClearForHome} from './city/spatial-runtime.js';
import {progressPhoneCalls,phoneCallEngaged} from './phone-calls.js';
import {gameDayIndex} from './calendar-core.js';
import {dialogueNeedsDecision} from './dialogue-decision.js';
import {earlierReadyInvitation,stepPartnerWaits,independentSocialEnabled,independentSocialCommand,independentSocialStateSupported,dispatchAddressedSocial,tickAddressedSocial,enableIndependentAddressedSocial,startFamilyAddressedSocial,startDiscretionaryAddressedSocial,cancelAddressedSocial,waterHost} from './resident-social-runtime.js';
import {residentMealSequence} from './household.js';
import {bindIndependentCareerScope,independentCareerScopeMatches} from './career-state.js';
import {restoreRecruitmentSystem} from './career-recruitment.js';
import {residentUnavailableForHome,protectedCareerStepAllowed} from './career-work.js';
import {applyWorkMoodContext} from './career-worklife.js';
import {beginHouseholdCareerTime,beginProtectedHouseholdCareerTime,beginHouseholdStockTime,settleHouseholdStockTime,settleHouseholdGardenTime,settleHouseholdSportsTime,settleHouseholdBillTime} from './household-clock.js';
import {snapshotIndependentHousehold,savedResidentActor,activeResidenceIds,activeAdditionalIds,isIndependentSoloHousehold,isIndependentIntegratedHousehold,markIndependentIntegratedHousehold} from './resident-registry.js';
import {captureFamilyMeal,collectFamilyMeal,settleFamilyMeals,reconcileFamilySocial} from './family-plans.js';
import {recordStoryDrawing} from './life-stories.js';
import {inventoryFor} from './gifts-leisure.js';
import {mealRouteMetersPerSecond,DINING_TAKE_MINUTES} from './fridge-interaction.js';
import {sportsAutoIntent,recordSportsAutoStart} from './sports-autonomy.js';
import {careReason,rememberAutonomyReason} from './autonomy-reason.js';
/**
 * CAS-01.4: bounded headless simulation adapter for saved additional adults.
 * No renderer, career, inventory or household finance ownership is duplicated.
 * Alex/Mira keep their established visual/social pipelines; additional actors
 * use the same root clock, typed persistent FIFO and world A* geometry.
 */
import {rankResidentHobbies,recordCompletedHobby,residentHobbyAffinity,residentHobbyReason} from './hobby-habits.js';
import {aspirationHobbyMotive} from './life-aspirations.js';
import {ACTIONS,actionDuration,chooseAction,arrive,tick,evaluateAutonomy,rankEligibleCare,autonomousChoice,createCareContext,mirrorActionLabel} from './simulation.js';
import {recordTaskOutcome,captureTaskLeisure,settleTaskLeisure,syncRecurringTasks} from './recurring-tasks.js';
import {ACTOR_RADIUS,findPath,isWalkable,isClearLine,nearestWalkable} from './navigation.js';
import {resolveActionFurniture,furnitureActionApproach} from './furniture-catalog.js';
import {storageExitElapsed} from './storage-contact.mjs';
import {meshyFurnitureSpec} from './meshy-furniture-policy.js';
import {MIRROR_SPEECH_DURATION,MIRROR_SPEECH_XP,switchLampAtArrival} from './furniture-interactions.js';
import {DISH_AUTO_WASH_THRESHOLD,settlePhysicalDishWash,chooseKitchenPlan,cookingSourceValid,canCookRecipe,finishKitchenRecipe,kitchenRecipe,kitchenQualityId,COOKING_SKILL_ID,KITCHEN_RECIPES,hasKitchenServing,takeKitchenServingDetails,recordDirtyDish,shouldEatFreshKitchenMeal} from './kitchen.js';
import {chooseDiningSeat,diningSeatApproach} from './dining.js';
import {chooseTvSofa,tvSofaView} from './tv-seating.js';
import {outdoorBenchApproach,outdoorBenchAvailable} from './outdoor-interactions.js';
import {gardenApproach,gardenActionAllowed,gardenFeature,GARDEN_DURATION,GARDEN_ACTIONS,settleGardenAction} from './gardening.js';
import {considerAutonomousGarden,noteAutonomousGardenStart,restoreGardenRoutineForHousehold} from './garden-autonomy.js';
import {creditGardenPractice} from './garden-skill.js';
import {completeGardenExperience,refreshGardenWishes} from './garden-psychology.js';
import {completePoolSwimMind,refreshMind} from './psychology.js';
import {recordManualPoolRecall} from './life-memory.js';
import {considerAutonomousPool,recordAutonomousPoolStart,restorePoolRoutineForHousehold} from './pool-autonomy.js';
import {beginPoolSwim,canBeginPoolSwim,arrivePoolApproach,advancePoolSwim,requestPoolExit,interruptPoolSwimForWork,sanitizeSwimAction,validateRestoredPoolSwim,validateCheckpointPoolSwim,SWIM_MAX_WAIT_MINUTES,poolOccupiesDryPosition} from './pool-swim-runtime.js';
import {grillApproach,grillRecipe,canGrillRecipe,finishGrillRecipe} from './grill-r1.js';
import {captureObjectUse,settleObjectUseStep} from './object-use-runtime.js';
import {HOBBY_SKILLS,HOBBY_ACTIVITIES,HOBBY_CONTENT,MUSIC_ACTIVITY_ID,MUSIC_DANCE_ACTIVITY_ID,MUSIC_ACTIVITY_IDS,MUSIC_CONTENT_IDS,READING_ACTIVITY_ID,READING_CONTENT_ID,canReadHobbyContent} from './hobby-reading.js';
import {getActivityDefinition,activityFitsItem} from './activity-registry.js';
import {getObjectItem} from './object-definition-registry.js';
import {legacyObjectRegistry} from './object-legacy-adapter.js';
import {createActivitySession,restoreActivitySession,arriveActivitySession,advanceActivitySession} from './activity-session.js';
import {musicListeningSpots,validMusicListeningSpot} from './music-listening.js';
import {PAINT_ACTIVITY_ID,PAINT_CONTENT_IDS,canPaintContent} from './painting.js';
import {artAdmissionQuote,projectArtAdmission,projectArtCompletion,projectArtCancellation,ART_MARKET_PILOT} from './art-market.js';
import {recordAspirationArtwork} from './life-aspirations.js';
import {recordBiographyArtwork,biographySkillBefore,recordBiographySkills} from './life-biography.js';
import {nextCareerShift} from './career-scheduler.js';
import {pendingWorkIncident} from './career-incidents.js';
import {newSkillProgress,restoreSkillProgress,scaleSkillXP,creditActivityPractice,currentSkillLevel} from './skills-engine.js';
import {chooseReadingSeat,readingSeatId,readingStage,readingRouteId,beginReadingJourney,
  arriveReadingJourney,advanceReadingJourney,validReadingJourneyAction} from './reading-journey.js';
import {BED_SLOT_IDS,BED_SLOTS,validBedSlot} from './bed-layout.js';
import {BED_ENTER_SECONDS} from './bed-transition.js';
import {furniturePoint} from './furniture-transform.js';
import {dispatchActionQueues,pendingActions,queueHeads,parkQueuedHead,
  parkInterruptedAction} from './action-queue.js';
import {newQueuedHeadGuard,resetQueuedHeadGuard,inspectQueuedHead,
  newWalkGuard,resetWalkGuard,inspectWalkingAction,walkingRetryAllowed}
  from './qsk-07-fairness.js';

export const ADDITIONAL_OBJECT_ACTIONS=Object.freeze([
  'bed','sofa','fridge','shower','toilet','seat','tv','mirror','dresser','wardrobe','lamp','prep','wash'
]);
// CAS-01.5: only core, physically verified self-care runs autonomously.
// The remaining objects stay manual; career, social, food inventory and hobbies
// require their own N-resident household settlement stages.
export const ADDITIONAL_AUTONOMOUS_ACTIONS=Object.freeze([
  'fridge','bed','shower','toilet','sofa','tv','mirror','wash'
]);
const owned=(v,k)=>Object.prototype.hasOwnProperty.call(v||{},k);
const extraPattern=/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/;
const gap=ACTOR_RADIUS*2-.015;
const preparedRoots=new WeakSet();
// Retry counters are session-local, not new v1 save fields.
const fairnessGuards=new WeakMap();
function residentGuards(root,id){
  let byResident=fairnessGuards.get(root);
  if(!byResident){byResident=new Map();fairnessGuards.set(root,byResident);}
  if(!byResident.has(id))byResident.set(id,{
    head:newQueuedHeadGuard(),walk:newWalkGuard()
  });
  return byResident.get(id);
}
function interruptedManualCommand(action){
  if(!action||action.automatic)return null;
  if(action.id==='move'&&Number.isFinite(action.goal?.x)&&
    Number.isFinite(action.goal?.z))
    return {type:'move',x:action.goal.x,z:action.goal.z};
  if(action.id==='paint'&&action.paintMode!=='practice')return null; // paid materials must never be purchased again by automatic retry
  if(['music','hobby','paint'].includes(action.id))return {type:'activity',activityId:action.activityId,
    contentId:action.contentId,targetInstanceId:action.targetInstanceId,
    ...(action.id==='paint'?{paintMode:'practice',paintExpectedPrice:0}:{}),
    ...(action.id==='hobby'&&action.inventoryItemId?{inventoryItemId:action.inventoryItemId}:{})};
  if(action.id==='bench')return {type:'outdoor',instanceId:action.targetInstanceId};
  if(action.id==='garden')return {type:'garden',instanceId:action.targetInstanceId,actionId:action.gardenActionId};
  if(action.id==='dining')return action.portionTaken?null:{type:'object',actionId:'dining',autoTable:true,...(action.selectedRecipeId?{recipeId:action.selectedRecipeId}:{})};
  if(action.id==='cook')return {type:'object',actionId:'cook',targetInstanceId:action.targetInstanceId,recipeId:action.recipeId};
  if(action.id==='grill')return {type:'grill',instanceId:action.targetInstanceId,recipeId:action.recipeId};
  if(ADDITIONAL_OBJECT_ACTIONS.includes(action.id)&&
    typeof action.targetInstanceId==='string')
    return {type:'object',actionId:action.id,targetInstanceId:action.targetInstanceId,
      ...(action.id==='mirror'&&action.mirrorPractice===true?{mirrorPractice:true}:{}),
      ...(action.id==='shower'&&action.showerSinging===true?{showerSinging:true}:{})};
  return null;
}
/** Once accepted, player intent is parked in saved explicit-retry tray.
 * When the tray is full, refuse to erase the active intent.
 */
function cancelPaidPainting(root,id,actor){
  if(actor.action?.id!=='paint'||actor.action.paintMode==='practice')return false;
  const cancelled=projectArtCancellation(root,id,actor.activitySession?.sessionId);
  if(cancelled.ok)root.artMarket=cancelled.artMarket;
  return true;
}
function interruptAdditionalAction(root,id,actor,reason){
  const action=actor.action;
  if(!action)return false;
  if(!action.automatic){
    const intent=interruptedManualCommand(action);
    // A meal already consumed cannot be replayed as a new paid portion.
    if(!(action.id==='dining'&&action.portionTaken)&&!(action.id==='paint'&&action.paintMode!=='practice')&&
      (!intent||!parkInterruptedAction(root.actionQueues,id,intent,reason,root.minutes)))
      return false;
  }
  const paid=cancelPaidPainting(root,id,actor);
  actor.action=null;actor.activitySession=null;
  actor.event=paid?'Живопись прервана; материалы уже использованы':action.automatic?'Маршрут недоступен':
    'Маршрут недоступен; задание отложено';
  if(action.automatic)actor.autonomy.nextAt=Math.max(
    root.minutes+4,actor.autonomy.nextAt||0);
  resetWalkGuard(residentGuards(root,id).walk);
  return true;
}
/** Explicit player cancellation for one present additional resident only.
 * Live actor activity and its walk guard are cleared together; queued intent
 * and other residents, the single wallet and save-v1 remain untouched.
 */
export function cancelAdditionalResidentAction(root,id){
  if(!nativeSoloIds(root).includes(id))return false;
  const actor=savedAdditionalActor(root,id);
  if(!actor?.action||actor.action.id==='travel')return false;
  if(actor.action.id==='swim')return requestPoolExit(root,id,'player');
  cancelPaidPainting(root,id,actor);
  actor.action=null;actor.activitySession=null;
  actor.event='Действие прервано по команде игрока';
  resetWalkGuard(residentGuards(root,id).walk);
  return true;
}
// Remaining structured personal stops use the existing native semantics.
// Resolve paid-art cancellation before deleting the action: a mismatched
// market/session must not leave a ghost order or erase another owner's work.
const specialStopIds=new Set(['dining','cook','grill','garden','music','hobby','paint']);
export function playerSpecialPersonalStopAllowed(root,id,expectedAction){
 if(!root||!expectedAction||!activeResidenceIds(root).includes(id)||
   residentUnavailableForHome(root,id)||dialogueNeedsDecision(root))return false;
 const actor=savedResidentActor(root,id);
 if(!actor||actor.action!==expectedAction||!specialStopIds.has(expectedAction.id))return false;
 if(expectedAction.id==='paint'){
  const active=root.artMarket?.byResident?.[id]?.active;
  if(active)return actor.activitySession?.sessionId===active.sessionId&&
    actor.activitySession?.actorId===id&&projectArtCancellation(root,id,active.sessionId).ok;
  if(['speculative','commission'].includes(expectedAction.paintMode))return false;
 }
 return true;
}
export function applyPlayerSpecialPersonalStop(root,id,expectedAction){
 if(!playerSpecialPersonalStopAllowed(root,id,expectedAction))return false;
 const actor=savedResidentActor(root,id);
 const active=expectedAction.id==='paint'?root.artMarket?.byResident?.[id]?.active:null;
 if(active){
  const next=projectArtCancellation(root,id,active.sessionId);
  if(!next.ok)return false;
  root.artMarket=next.artMarket;
 }
 actor.action=null;actor.activitySession=null;
 actor.event='Действие прервано по команде игрока';
 if(nativeSoloIds(root).includes(id))resetWalkGuard(residentGuards(root,id).walk);
 return true;
}
// COMMAND / STOP: narrow ordinary personal stop. Shared sessions, water,
// paid/structured activities and their receipts need their own contracts.
const ordinaryStopIds=new Set([...ADDITIONAL_OBJECT_ACTIONS,'move','bench']);
export const ordinaryPersonalStopKind=action=>Boolean(action&&ordinaryStopIds.has(action.id));
function ordinaryStopOwner(root,id,expectedAction){
 if(!root||!expectedAction||!activeResidenceIds(root).includes(id)||
   residentUnavailableForHome(root,id)||dialogueNeedsDecision(root))return null;
 const actor=savedResidentActor(root,id);
 if(!actor||actor.action!==expectedAction||actor.activitySession!=null||
   !ordinaryStopIds.has(expectedAction.id)||!validAdditionalAction(expectedAction)||
   [root.socialAction,root.additionalSocial].some(s=>s&&[s.initiator,s.partner].includes(id)))return null;
 return actor;
}
export function ordinaryPersonalStopAllowed(root,id,expectedAction){
 return ordinaryStopOwner(root,id,expectedAction)!==null;
}
export function ordinaryPersonalStopRelease(root,id,expectedAction){
 if(!ordinaryStopOwner(root,id,expectedAction))return null;
 const fixture=resolveActionFurniture(root.world,expectedAction.id,expectedAction.targetInstanceId);
 return storageExitElapsed(expectedAction,fixture?.instanceId,
   fixture&&meshyFurnitureSpec(fixture.itemDefinitionId)?.articulation);
}
export function applyOrdinaryPersonalStop(root,id,expectedAction){
 const actor=ordinaryStopOwner(root,id,expectedAction);
 if(!actor)return false;
 // The confirmed owner command retains the furniture branch's safe hand/part
 // release. Plan and adopt the same elapsed-only change through the existing
 // V1/City writer; the UI must never mutate a live action before persistence.
 const release=ordinaryPersonalStopRelease(root,id,expectedAction);
 if(release!==null){actor.action.elapsed=release;return true;}
 if(nativeSoloIds(root).includes(id))return cancelAdditionalResidentAction(root,id);
 // Retain the established v1 Alex/Mira cancellation behavior.
 actor.action=null;actor.activitySession=null;
 actor.event='Действие прервано по команде игрока';
 return true;
}
export function prepareV1OrdinaryPersonalStop(root,id,expectedAction){
 if(root?.version!==1||isIndependentSoloHousehold(root)||
   !ordinaryPersonalStopAllowed(root,id,expectedAction))return {ok:false,reason:'stale-or-unsupported-stop'};
 try{
  const next=JSON.parse(JSON.stringify(root));
  if(!applyOrdinaryPersonalStop(next,id,savedResidentActor(next,id)?.action))return {ok:false,reason:'stop-unqualified'};
  return {ok:true,next};
 }catch{return {ok:false,reason:'stop-unqualified'};}
}
// V1 uses the existing confirmed writer. Once it reports success, neither
// a rejected nor a throwing live adoption may leave that writer authorized.
// Never roll the confirmed durable candidate back from the stale live root.
export function commitV1OrdinaryPersonalStop(root,id,expectedAction,write,fence){
 const candidate=prepareV1OrdinaryPersonalStop(root,id,expectedAction);
 if(!candidate.ok)return candidate;
 const saved=write(candidate.next);
 if(!saved.ok)return saved;
 try{
  if(applyOrdinaryPersonalStop(root,id,expectedAction))return saved;
 }catch{}
 fence();
 return {ok:false,reason:'uncertain-write'};
}
// COMMAND / STOP-POOL A: explicit player intent for one native swim.
// The dry cancel may clear the actor; a wet cancel must keep the native
// action and its resources until the existing safe-exit state machine ends.
export function playerPoolStopAllowed(root,id,expectedAction){
 const actor=savedResidentActor(root,id);
 return Boolean(root&&expectedAction&&activeResidenceIds(root).includes(id)&&
   !residentUnavailableForHome(root,id)&&!dialogueNeedsDecision(root)&&
   actor?.action===expectedAction&&expectedAction.id==='swim'&&
   expectedAction.exitRequested===null&&validateCheckpointPoolSwim(root,id));
}
// Single-use rendered intent. The caller supplies the current actual surface
// after confirmation; no lookup of a replacement swim by resident alone.
export function createPlayerPoolStopIntent(context,now=()=>performance.now()){
 const {root,residentId:id,actor,surface}=context||{},action=actor?.action;
 if(!context?.ready||!surface||actor!==savedResidentActor(root,id)||
    !playerPoolStopAllowed(root,id,action))return null;
 const run=action.runId,pool=action.poolId,at=now();let consumed=false;
 return current=>{
  if(consumed)return {ok:false,reason:'stale-or-unsupported-pool-stop'};
  consumed=true;
  if(!current?.ready||current.root!==root||current.residentId!==id||
     current.actor!==actor||current.surface!==surface||now()-at>30000||
     action.runId!==run||action.poolId!==pool||!playerPoolStopAllowed(root,id,action))
    return {ok:false,reason:'stale-or-unsupported-pool-stop'};
  return {ok:true,residentId:id,action};
 };
}
export function applyPlayerPoolStop(root,id,expectedAction){
 if(!playerPoolStopAllowed(root,id,expectedAction))return false;
 // An already planned natural exit needs no second path or wait reset.
 // Mark it as player cancellation, retaining the native route and progress.
 // Keep a linked dry cancellation visible to the other owner until the
 // next household tick. The stop transaction changes only its own row.
 if(expectedAction.waterPair&&['approaching','waiting'].includes(expectedAction.stage)||
    ['exiting','recovering'].includes(expectedAction.stage)){
  expectedAction.exitRequested='cancelled';
  return true;
 }
 return requestPoolExit(root,id,'cancelled');
}
export function prepareV1PlayerPoolStop(root,id,expectedAction){
 if(root?.version!==1||isIndependentSoloHousehold(root)||
   !playerPoolStopAllowed(root,id,expectedAction))return {ok:false,reason:'stale-or-unsupported-pool-stop'};
 try{
  const next=JSON.parse(JSON.stringify(root));
  if(!applyPlayerPoolStop(next,id,savedResidentActor(next,id)?.action))return {ok:false,reason:'pool-stop-unqualified'};
  const actor=savedResidentActor(next,id);
  if(actor.action!==null&&!validateCheckpointPoolSwim(next,id))return {ok:false,reason:'pool-stop-unqualified'};
  return {ok:true,next};
 }catch{return {ok:false,reason:'pool-stop-unqualified'};}
}
export function commitV1PlayerPoolStop(root,id,expectedAction,write,fence){
 const candidate=prepareV1PlayerPoolStop(root,id,expectedAction);
 if(!candidate.ok)return candidate;
 const saved=write(candidate.next);
 if(!saved.ok)return saved;
 try{
  if(applyPlayerPoolStop(root,id,expectedAction)&&
     JSON.stringify(root)===JSON.stringify(candidate.next))return saved;
 }catch{}
 fence();
 return {ok:false,reason:'uncertain-write'};
}
// A rendered handle is only usable on the same live action, local actor,
// root and currently admitted surface. Time/phase progression is not a new
// task; target or task replacement is. Clear when that surface is retired.
export function createOrdinaryStopGate(current,now=()=>performance.now()){
 const pending=new Map(),clear=()=>pending.clear();
 const fingerprint=a=>JSON.stringify([a.id,a.automatic,a.targetInstanceId,a.goal,a.bedSlot]);
 function issue(){
  const c=current(),actor=c?.actor,a=actor?.action;
  if(!c?.ready||!c.surface||pending.size>=4||
    actor!==savedResidentActor(c.root,c.residentId)||
    !ordinaryPersonalStopAllowed(c.root,c.residentId,a))return null;
  const token=Object.freeze({});
  pending.set(token,{root:c.root,id:c.residentId,actor,action:a,signature:fingerprint(a),surface:c.surface,at:now()});
  return token;
 }
 function take(token){
  const r=pending.get(token);pending.delete(token);
  const c=current();
  if(!r||!c?.ready||c.root!==r.root||c.residentId!==r.id||
    c.actor!==r.actor||c.surface!==r.surface||now()-r.at>30000||
    !ordinaryPersonalStopAllowed(r.root,r.id,r.action)||fingerprint(r.action)!==r.signature)
    return {ok:false,reason:'stale-or-unsupported-stop'};
  return {ok:true,residentId:r.id,action:r.action};
 }
 return Object.freeze({issue,take,clear});
}
function additionalHeadBlockReason(root,id,command){
  const actor=savedAdditionalActor(root,id);
  if(!actor||actor.action)return null;
  if(command.type==='move')
    return isWalkable(command.x,command.z,root.world)
      ?'unreachable-route':'invalid-destination';
  if(isPracticeCommand(command)){
    const easel=resolveActionFurniture(root.world,'paint',command.targetInstanceId);
    if(!easel)return 'missing-target';
    return furnitureFree(root,id,'paint',easel.instanceId)?'unreachable-route':'resource-busy';
  }
  if(isReadingCommand(command)){
    if(!readingBookOwned(root,id,command))return 'unavailable-gift';
    const shelf=resolveActionFurniture(root.world,'hobby',command.targetInstanceId);
    if(!shelf)return 'missing-target';
    return furnitureFree(root,id,'hobby',shelf.instanceId)&&chooseReadingSeat(root,id,shelf.instanceId)?'unreachable-route':'resource-busy';
  }
  if(isMusicCommand(command)){
    const station=resolveActionFurniture(root.world,'music',command.targetInstanceId);
    if(!station)return 'missing-target';
    return furnitureFree(root,id,'music',station.instanceId)?'unreachable-route':'resource-busy';
  }
  if(command.type==='pool')return !root.world.outdoors?.pools?.some(p=>p.poolId===command.poolId)?'missing-target':'resource-busy';
  if(command.type==='outdoor')return !outdoorBenchApproach(root.world,command.instanceId)?'missing-target':
    outdoorBenchAvailable(root,id,command.instanceId)?'unreachable-route':'resource-busy';
  if(command.type==='garden')return !gardenFeature(root.world,command.instanceId)?'missing-target':
    gardenActionAllowed(root,id,command.instanceId,command.actionId,{ignoreReservation:true})?'unreachable-route':'resource-busy';
  if(command.type==='object'&&command.actionId==='dining')return 'resource-busy';
  if(isCookingCommand(command)){
    const target=command.type==='grill'?grillApproach(root.world,command.instanceId):resolveActionFurniture(root.world,'cook',command.targetInstanceId);
    if(!target)return 'missing-target';
    return foodLaneFree(root,id)&&foodStockReady(root,actor,command.recipeId,command.type==='grill'?'grill':'cook')?'unreachable-route':'resource-busy';
  }
  if(command.type!=='object'||!ADDITIONAL_OBJECT_ACTIONS.includes(command.actionId))
    return null;
  const item=resolveActionFurniture(root.world,command.actionId,
    command.targetInstanceId||null);
  if(!item)return 'missing-target';
  if(command.actionId==='wash'&&!(root.kitchen?.dirtyDishes>0))return 'resource-busy';
  // A free but unreachable half is a route failure, never a busy bed.
  // Busy resources are polled immediately, whereas A* requires backoff.
  if(command.actionId==='bed')return addressedReservesFurniture(root,item.instanceId)||
    !freeAdditionalBedSlots(root,id,item.instanceId).length?'resource-busy':'unreachable-route';
  if(!furnitureFree(root,id,command.actionId,item.instanceId))
    return 'resource-busy';
  return 'unreachable-route';
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function residentIdsForSimulation(root){return activeResidenceIds(root);}
// v1 still delegates only the additional actors. Independent qualification
// uses the very same native executor for every admitted local identity.
const nativeSoloIds=root=>isIndependentSoloHousehold(root)?activeResidenceIds(root):activeAdditionalIds(root);
const hasSoloRuntime=root=>isIndependentSoloHousehold(root)||Boolean(root?.population);
export function savedAdditionalActor(root,id){return isIndependentSoloHousehold(root)||extraPattern.test(id)?savedResidentActor(root,id):null;}
const actors=root=>residentIdsForSimulation(root).filter(id=>residentAtHome(root,id)).map(id=>[
  id,savedResidentActor(root,id)
]).filter(([,actor])=>actor?.position);
const others=(root,id)=>actors(root).filter(([other])=>other!==id);
const segmentDistance=(p,a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z,scale=dx*dx+dz*dz;
  const t=scale<1e-12?0:Math.max(0,Math.min(1,
    ((p.x-a.x)*dx+(p.z-a.z)*dz)/scale));
  return distance(p,{x:a.x+dx*t,z:a.z+dz*t});
};
// A configured resident's native position deliberately remains at the side
// approach while the renderer places the fully reclined body on the mattress.
// It must no longer act as a standing collision disc in the corridor. Only a
// valid, fully entered bed action qualifies; walking/entry and wake still block.
function casSleeperInsideBed(root,id,actor){
  const a=actor?.action;
  if(!extraPattern.test(id)||a?.id!=='bed'||a.phase!=='using'||
    !Number.isFinite(a.elapsed)||a.elapsed<BED_ENTER_SECONDS||!validBedSlot(a.bedSlot)||
    typeof a.targetInstanceId!=='string')return false;
  const goal=furniturePoint(root.world,'bed',BED_SLOTS[a.bedSlot].approach,a.targetInstanceId);
  return !!goal&&distance(actor.position,goal)<=.4;
}
const peerPresent=(root,id,actor=savedResidentActor(root,id))=>!['working','waiting'].includes(
  root?.careerSystem?.byResident?.[id]?.currentShift?.phase)&&poolOccupiesDryPosition(actor)&&!casSleeperInsideBed(root,id,actor);
function snapshotPeerClear(root,id){
  const positions=others(root,id).filter(([other,actor])=>peerPresent(root,other,actor))
    .map(([,actor])=>({...actor.position}));
  return (from,to)=>positions.every(p=>segmentDistance(p,from,to)>=gap)&&outsidePeersClearForHome(root,id,from,to);
}
export function residentCollisionFree(root,id,point){
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.z))return false;
  return outsidePeersClearForHome(root,id,point,point)&&others(root,id).every(([other,actor])=>{
    return !peerPresent(root,other,actor)||distance(actor.position,point)>=gap;
  });
}
export function residentSegmentClear(root,id,from,to,{additionalOnly=false}={}){
  if(!Number.isFinite(from?.x)||!Number.isFinite(to?.x))return false;
  return outsidePeersClearForHome(root,id,from,to)&&others(root,id).every(([other,actor])=>{
    if(additionalOnly&&!isIndependentSoloHousehold(root)&&!extraPattern.test(other))return true;
    return !peerPresent(root,other,actor)||segmentDistance(actor.position,from,to)>=gap;
  });
}
/** A legacy action cannot steal an additional resident's occupied resource. */
export function addressedReservesFurniture(root,instanceId){
  const plan=root.additionalSocial?.pairPlan;
  return root.additionalSocial?.physicalPlan?.bedId===instanceId||Boolean(plan&&(plan.instanceId===instanceId||Object.values(plan.places||{}).some(p=>p.seatId===instanceId)));
}
export function extraReservesFurniture(root,itemId,instanceId){
  if(addressedReservesFurniture(root,instanceId))return true;
  for(const id of nativeSoloIds(root)){
    const a=savedAdditionalActor(root,id)?.action;
    if(!a)continue;
    if(['fridge','cook','dining'].includes(itemId)&&a.id==='fridge')return true;
    if(['fridge','cook','dining','prep'].includes(itemId)&&isCookingAction(a))return true;
    if(a.id==='dining'){
      if(['fridge','cook','dining'].includes(itemId)&&diningCollecting(a))return true;
      if(['seat','bench'].includes(itemId)&&a.diningSeatInstanceId===instanceId)return true;
      continue; // the table itself is shared, the chair is not
    }
    if(itemId==='sofa'&&readingSeatId(a)===instanceId)return true;
    if(itemId==='sofa'&&a.id==='tv'&&a.watchSeatInstanceId===instanceId)return true;
    if(a.id==='bed')continue; // bed halves have independent reservations
    if(a.targetInstanceId===instanceId)return true;
  }
  return false;
}
/** Physical reservations alone: no route query. */
export function freeAdditionalBedSlots(root,id,instanceId){
  if(!savedAdditionalActor(root,id))return [];
  const target=resolveActionFurniture(root.world,'bed',instanceId);
  if(!target)return [];
  const taken=new Set();
  for(const [other,peer] of others(root,id)){
    const action=peer.action;
    if(action?.id!=='bed'||!validBedSlot(action.bedSlot))continue;
    const bed=resolveActionFurniture(root.world,'bed',action.targetInstanceId);
    if(bed?.instanceId===target.instanceId)taken.add(action.bedSlot);
  }
  return BED_SLOT_IDS.filter(slot=>!taken.has(slot));
}
/** Lookup is independent of player selection; no assignment by list index. */
export function chosenAdditionalBedSlot(root,id,instanceId,{avoidOccupiedApproach=false}={}){
  const actor=savedAdditionalActor(root,id);
  if(!actor)return null;
  const free=freeAdditionalBedSlots(root,id,instanceId);
  if(actor.action?.id==='bed'&&actor.action.targetInstanceId===instanceId&&
    free.includes(actor.action.bedSlot))return actor.action.bedSlot;
  let winner=null,cost=Infinity;
  const origin=actor.position;
  for(const slot of free){
    const goal=furniturePoint(root.world,'bed',BED_SLOTS[slot].approach,instanceId);
    if(avoidOccupiedApproach&&goal&&!residentCollisionFree(root,id,goal))continue;
    const path=goal&&findPath(origin,goal,root.world);
    if(!path)continue;
    let length=0,last=origin;
    for(const next of path){length+=distance(last,next);last=next;}
    if(length<cost){winner=slot;cost=length;}
  }
  return winner;
}
const isCookingAction=a=>a?.id==='cook'||a?.id==='grill';
const isCookingCommand=c=>c?.type==='grill'||c?.type==='object'&&c.actionId==='cook';
// A CAS batch owns the shared food lane end to end until dining parity.
// Original two-resident behavior is unchanged.
const foodLaneFree=(root,id)=>others(root,id).every(([,a])=>!['cook','grill','fridge','dining','prep'].includes(a.action?.id));
const foodStockReady=(root,actor,recipeId,kind)=>{
  const level=currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
  return kind==='grill'?canGrillRecipe(root.kitchen,recipeId,level):canCookRecipe(root.kitchen,recipeId,level);
};
const cookArrival={toFridge:'taking',toPrep:'preparing',toStove:'cooking',toFridgeStore:'storing'};
const isFoodUsingStage=s=>['taking','preparing','cooking','storing'].includes(s);
const diningCollecting=a=>a?.id==='dining'&&['toFridge','taking'].includes(a.diningStage);
const fridgeLaneFree=(root,id)=>others(root,id).every(([,a])=>!['fridge','cook','grill'].includes(a.action?.id)&&!diningCollecting(a.action));
export function occupiedDiningSeats(root,id){
  return others(root,id).flatMap(([,a])=>a.action?.id==='dining'?[a.action.diningSeatInstanceId]:
    ['seat','bench'].includes(a.action?.id)?[a.action.targetInstanceId]:[]).filter(Boolean);
}
export function additionalDiningPlan(root,id,tableId=null){
  const actor=savedAdditionalActor(root,id);
  if(!actor||!fridgeLaneFree(root,id))return null;
  const taken=occupiedDiningSeats(root,id);
  const tables=[...(root.world.furniture?.instances||[]).filter(t=>t.prefabId==='diningtable'&&t.location==='home'),
    ...(root.world.outdoors?.features||[]).filter(t=>t.itemId==='garden.table')];
  let best=null;
  for(const table of tables){
    if(tableId&&table.instanceId!==tableId)continue;
    const seat=chooseDiningSeat(root.world,actor.position,table.instanceId,taken);
    if(seat&&(!best||seat.cost<best.distance||seat.cost===best.distance&&table.instanceId<best.instanceId))
      best={instanceId:table.instanceId,seatId:seat.instanceId,distance:seat.cost};
  }
  return best;
}
function prepareDining(root,id,command){
  if(command.recipeId&&!hasKitchenServing(root.kitchen,command.recipeId))return null;
  const plan=additionalDiningPlan(root,id,command.autoTable?null:command.targetInstanceId);
  return plan?{id:'dining',targetInstanceId:plan.instanceId,diningSeatInstanceId:plan.seatId,diningStage:'toFridge',
    ...(command.recipeId?{selectedRecipeId:command.recipeId}:{})}:null;
}
function diningSourceValid(root,id,a){
  return Boolean(diningSeatApproach(root.world,a.targetInstanceId,a.diningSeatInstanceId)&&
    !occupiedDiningSeats(root,id).includes(a.diningSeatInstanceId)&&
    (!diningCollecting(a)||fridgeLaneFree(root,id))&&
    (a.portionTaken||!a.selectedRecipeId||hasKitchenServing(root.kitchen,a.selectedRecipeId)));
}
function foodSourceValid(root,id,actor,a){
  return foodLaneFree(root,id)&&foodStockReady(root,actor,a.recipeId,a.id)&&
    (a.id==='cook'?cookingSourceValid(root.world,a):Boolean(grillApproach(root.world,a.targetInstanceId)&&furnitureActionApproach(root.world,'fridge')));
}
function prepareFood(root,id,actor,command){
  const grill=command.type==='grill',kind=grill?'grill':'cook';
  if(!foodLaneFree(root,id)||!foodStockReady(root,actor,command.recipeId,kind))return null;
  if(grill){
    const goal=grillApproach(root.world,command.instanceId),fridge=furnitureActionApproach(root.world,'fridge');
    if(!goal||!fridge||!findPath(actor.position,goal,root.world)||!findPath(goal,fridge,root.world))return null;
    return {id:kind,targetInstanceId:command.instanceId,recipeId:command.recipeId,grillStage:'cooking'};
  }
  const plan=chooseKitchenPlan(root.world,actor.position,command.targetInstanceId);
  if(!plan)return null;
  return {id:kind,targetInstanceId:command.targetInstanceId,recipeId:command.recipeId,prepInstanceId:plan.prepInstanceId,cookStage:'toFridge'};
}
function actionGoal(root,action){
  if(action.id==='move')return action.goal;
  if(action.id==='bench')return outdoorBenchApproach(root.world,action.targetInstanceId);
  if(action.id==='garden')return action.gardenGoal;
  if(action.id==='tv'&&action.watchSeatInstanceId)return furnitureActionApproach(root.world,'sofa',action.watchSeatInstanceId);
  if(action.id==='dining')return diningCollecting(action)?furnitureActionApproach(root.world,'fridge'):
    diningSeatApproach(root.world,action.targetInstanceId,action.diningSeatInstanceId);
  if(action.id==='cook'){
    if(['toFridge','taking','toFridgeStore','storing'].includes(action.cookStage))return furnitureActionApproach(root.world,'fridge');
    if(['toPrep','preparing'].includes(action.cookStage))return furnitureActionApproach(root.world,'prep',action.prepInstanceId);
    return furnitureActionApproach(root.world,'cook',action.targetInstanceId);
  }
  if(action.id==='grill')return ['toFridgeStore','storing'].includes(action.grillStage)
    ?furnitureActionApproach(root.world,'fridge'):grillApproach(root.world,action.targetInstanceId);
  if(action.id==='hobby')return furnitureActionApproach(root.world,
    ['toShelf','taking','returnShelf','returning'].includes(readingStage(action))?'hobby':'sofa',
    ['toShelf','taking','returnShelf','returning'].includes(readingStage(action))?action.targetInstanceId:action.readingSeatInstanceId);
  if(action.id==='music')return validMusicListeningSpot(root.world,action.targetInstanceId,action.musicSpot)
    ?action.musicSpot:null;
  if(action.id==='bed')return validBedSlot(action.bedSlot)
    ?furniturePoint(root.world,'bed',BED_SLOTS[action.bedSlot].approach,action.targetInstanceId)
    :null;
  return furnitureActionApproach(root.world,action.id,action.targetInstanceId);
}
export function validAdditionalAction(action){
  if(action===null)return true;
  if(action?.id==='swim')return Boolean(sanitizeSwimAction(action))&&(!action.automatic||action.entryKind!=='board')&&
    action.phase===(action.stage==='approaching'?'walking':'using');
  if(!action||typeof action!=='object'||Array.isArray(action)||
    !['walking','using'].includes(action.phase)||typeof action.automatic!=='boolean'||
    !Number.isFinite(action.elapsed)||action.elapsed<0||action.elapsed>1000)return false;
  if(action.id==='move')return action.automatic===false&&
    action.phase==='walking'&&
    Number.isFinite(action.goal?.x)&&Number.isFinite(action.goal?.z);
  if(action.id==='bench')return !action.automatic&&typeof action.targetInstanceId==='string'&&action.elapsed<ACTIONS.bench.duration;
  if(action.id==='garden')return (!action.automatic||action.gardenActionId==='water')&&typeof action.targetInstanceId==='string'&&
    GARDEN_ACTIONS.includes(action.gardenActionId)&&action.elapsed<GARDEN_DURATION[action.gardenActionId]&&
    Number.isFinite(action.gardenGoal?.x)&&Number.isFinite(action.gardenGoal?.z)&&Number.isFinite(action.gardenPlantedAt)&&action.gardenPlantedAt>=0;
  if(action.id==='dining'){
    const stage=action.diningStage;
    return (!action.automatic||Boolean(kitchenRecipe(action.selectedRecipeId)))&&typeof action.targetInstanceId==='string'&&typeof action.diningSeatInstanceId==='string'&&
      ['toFridge','taking','toSeat','eating'].includes(stage)&&
      (action.phase==='using')===['taking','eating'].includes(stage)&&
      (!action.selectedRecipeId||Boolean(kitchenRecipe(action.selectedRecipeId)))&&
      (action.portionTaken===undefined||action.portionTaken===true&&stage==='eating'&&
        (action.cookedRecipeId==null&&!action.selectedRecipeId||Boolean(kitchenRecipe(action.cookedRecipeId))));
  }
  if(isCookingAction(action)){
    if(action.automatic&&action.id==='grill'||typeof action.targetInstanceId!=='string')return false;
    const stage=action.id==='cook'?action.cookStage:action.grillStage;
    if(action.id==='cook')return Object.hasOwn(KITCHEN_RECIPES,action.recipeId)&&typeof action.prepInstanceId==='string'&&
      (Object.hasOwn(cookArrival,stage)||isFoodUsingStage(stage))&&
      (action.phase==='using')===isFoodUsingStage(stage);
    return Boolean(grillRecipe(action.recipeId)&&(
      stage==='cooking'||stage==='toFridgeStore'&&action.phase==='walking'||stage==='storing'&&action.phase==='using'));
  }
  if(action.id==='paint')return action.activityId===PAINT_ACTIVITY_ID&&
    PAINT_CONTENT_IDS.includes(action.contentId)&&typeof action.targetInstanceId==='string'&&
    (action.paintMode==='practice'?action.paintExpectedPrice===0:
      !action.automatic&&['speculative','commission'].includes(action.paintMode)&&action.paintExpectedPrice===ART_MARKET_PILOT.materials)&&
    action.elapsed<getActivityDefinition(HOBBY_ACTIVITIES,PAINT_ACTIVITY_ID).timeBudget.targetMinutes;
  if(action.id==='hobby')return action.activityId===READING_ACTIVITY_ID&&
    typeof action.contentId==='string'&&typeof action.targetInstanceId==='string'&&
    (action.inventoryItemId===undefined||!action.automatic&&validReadingGiftId(action.inventoryItemId))&&validReadingJourneyAction(action)&&
    action.elapsed<=getActivityDefinition(HOBBY_ACTIVITIES,READING_ACTIVITY_ID).timeBudget.targetMinutes;
  if(action.id==='music')return MUSIC_ACTIVITY_IDS.includes(action.activityId)&&
    MUSIC_CONTENT_IDS.includes(action.contentId)&&typeof action.targetInstanceId==='string'&&
    Number.isFinite(action.musicSpot?.x)&&Number.isFinite(action.musicSpot?.z)&&
    action.elapsed<getActivityDefinition(HOBBY_ACTIVITIES,action.activityId).timeBudget.targetMinutes;
  if(action.automatic&&(!ADDITIONAL_AUTONOMOUS_ACTIONS.includes(action.id)||
    (action.id==='mirror'&&action.mirrorPractice!==true)))return false;
  if(!ADDITIONAL_OBJECT_ACTIONS.includes(action.id)||
    typeof action.targetInstanceId!=='string')return false;
  if(action.id==='bed'&&!validBedSlot(action.bedSlot))return false;
  if(action.id==='tv'&&action.watchSeatInstanceId!==undefined&&typeof action.watchSeatInstanceId!=='string')return false;
  return true;
}
function furnitureFree(root,id,actionId,instanceId,bedSlot=null){
  if(addressedReservesFurniture(root,instanceId))return false;
  if(actionId==='bench')return outdoorBenchAvailable(root,id,instanceId);
  if(actionId==='garden')return others(root,id).every(([,a])=>a.action?.id!=='garden'||a.action.targetInstanceId!==instanceId);
  if(actionId==='dining')return true; // explicit chair/phase validation below
  if(['cook','grill'].includes(actionId))return foodLaneFree(root,id);
  if(['fridge','dining','prep'].includes(actionId)&&others(root,id).some(([,a])=>isCookingAction(a.action)))return false;
  for(const [other,actor] of others(root,id)){
    const action=actor.action;
    if(!action)continue;
    if(actionId==='bed'){
      if(action.id==='bed'&&action.bedSlot===bedSlot){
        const bed=resolveActionFurniture(root.world,'bed',action.targetInstanceId);
        if(bed?.instanceId===instanceId)return false;
      }
      continue;
    }
    if(actionId==='fridge'&&(
      ['fridge','cook'].includes(action.id)||
      action.id==='dining'&&['toFridge','taking'].includes(action.diningStage)))return false;
    if(actionId==='sofa'&&readingSeatId(action)===instanceId)return false;
    if(actionId==='sofa'&&action.id==='tv'&&
      action.watchSeatInstanceId===instanceId)return false;
    if(actionId==='seat'&&action.id==='dining'&&action.diningSeatInstanceId===instanceId)
      return false;
    if(actionId==='tv'&&action.id==='tv'&&action.targetInstanceId===instanceId)
      return false;
    const physical=resolveActionFurniture(root.world,action.id,action.targetInstanceId);
    if(physical?.instanceId===instanceId)return false;
    if(action.targetInstanceId===instanceId)return false;
  }
  return true;
}
function isPracticeCommand(command){
  return command?.type==='activity'&&command.activityId===PAINT_ACTIVITY_ID&&
    (command.paintMode==='practice'?command.paintExpectedPrice===0:
      ['speculative','commission'].includes(command.paintMode)&&command.paintExpectedPrice===ART_MARKET_PILOT.materials);
}
function practiceSource(root,id,actor,action){
  const item=resolveActionFurniture(root.world,'paint',action.targetInstanceId);
  // A started paid session is authorized by its canonical market receipt,
  // not by a fresh quote (which would incorrectly demand a second payment).
  const active=root.artMarket?.byResident?.[id]?.active;
  const paid=action.paintMode!=='practice'&&actor.action===action;
  const quote=paid?null:artAdmissionQuote(root,id,action.paintMode,action.contentId);
  const authorized=paid?active?.sessionId===actor.activitySession?.sessionId&&
    active?.mode===action.paintMode&&active.contentId===action.contentId:
    quote?.ok&&quote.price===action.paintExpectedPrice;
  return Boolean(authorized&&item&&item.instanceId===action.targetInstanceId&&
    action.activityId===PAINT_ACTIVITY_ID&&canPaintContent(actor.skills,HOBBY_SKILLS,action.contentId)&&
    activityFitsItem(getActivityDefinition(HOBBY_ACTIVITIES,PAINT_ACTIVITY_ID),
      getObjectItem(legacyObjectRegistry(),item.itemDefinitionId)));
}
function preparePractice(root,id,command){
  const actor=savedAdditionalActor(root,id);
  if(!actor||actor.action||!isPracticeCommand(command)||!practiceSource(root,id,actor,command)||
    !furnitureFree(root,id,'paint',command.targetInstanceId))return null;
  const goal=furnitureActionApproach(root.world,'paint',command.targetInstanceId);
  if(!goal||!residentCollisionFree(root,id,goal)||!findPath(actor.position,goal,root.world))return null;
  return {id:'paint',activityId:PAINT_ACTIVITY_ID,contentId:command.contentId,
    targetInstanceId:command.targetInstanceId,paintMode:command.paintMode,paintExpectedPrice:command.paintExpectedPrice};
}
function practiceSession(root,id,actor){
  const action=actor.action;
  if(action?.id!=='paint'||!validAdditionalAction(action)||!practiceSource(root,id,actor,action)||
    !furnitureFree(root,id,'paint',action.targetInstanceId))return null;
  const session=restoreActivitySession(HOBBY_ACTIVITIES,actor.activitySession,HOBBY_CONTENT);
  if(!session||session.actorId!==id||session.activityId!==action.activityId||
    session.contentId!==action.contentId||session.targetInstanceId!==action.targetInstanceId||
    Math.abs(session.elapsed-action.elapsed)>1e-5||
    !(session.phase===action.phase||(session.phase==='walking'&&action.phase==='using'&&action.elapsed===0)))return null;
  const goal=actionGoal(root,action);
  if(!goal||(action.phase==='using'&&distance(actor.position,goal)>.35))return null;
  return session;
}
function advanceExtraPractice(root,id,actor,minutes){
  let session=practiceSession(root,id,actor);
  if(!session)return interruptAdditionalAction(root,id,actor,'unreachable-route');
  if(actor.action.phase!=='using')return true;
  if(session.phase==='walking')session=arriveActivitySession(session,{authorized:true,resourceAvailable:true});
  if(!session)return false;
  session=advanceActivitySession(HOBBY_ACTIVITIES,session,minutes,{authorized:true,resourceAvailable:true,paused:root.paused}).session;
  // Old or newly admitted extra actors may not yet own skill progress.
  // Initialize only for verified actual use, with the native XP watermark.
  const xp=creditActivityPractice(actor.skills??newSkillProgress(),HOBBY_SKILLS,HOBBY_ACTIVITIES,session,
    {authorized:true,resourceAvailable:true,content:HOBBY_CONTENT});
  if(xp){actor.skills=xp.progress;session=xp.session;}
  actor.activitySession=session;return true;
}
const validReadingGiftId=id=>typeof id==='string'&&/^[am][0-9]{1,8}$/.test(id);
const readingBookOwned=(root,id,action)=>action.inventoryItemId==null||inventoryFor(root,id).some(item=>item.type==='book'&&item.id===action.inventoryItemId);
function isReadingCommand(command){
  return command?.type==='activity'&&command.activityId===READING_ACTIVITY_ID&&
    (command.inventoryItemId==null||validReadingGiftId(command.inventoryItemId));
}
function readingSource(root,id,actor,action){
  const item=resolveActionFurniture(root.world,'hobby',action.targetInstanceId);
  return Boolean(item&&item.instanceId===action.targetInstanceId&&
    action.activityId===READING_ACTIVITY_ID&&readingBookOwned(root,id,action)&&
    canReadHobbyContent(actor.skills,action.contentId)&&
    activityFitsItem(getActivityDefinition(HOBBY_ACTIVITIES,READING_ACTIVITY_ID),
      getObjectItem(legacyObjectRegistry(),item.itemDefinitionId)));
}
function prepareReading(root,id,command){
  const actor=savedAdditionalActor(root,id);
  if(!actor||actor.action||!isReadingCommand(command)||!readingSource(root,id,actor,command)||
    !furnitureFree(root,id,'hobby',command.targetInstanceId))return null;
  const shelf=furnitureActionApproach(root.world,'hobby',command.targetInstanceId);
  const seat=chooseReadingSeat(root,id,command.targetInstanceId);
  if(!seat||!shelf||!residentCollisionFree(root,id,shelf)||
    !residentCollisionFree(root,id,seat.approach)||!findPath(actor.position,shelf,root.world))return null;
  return {id:'hobby',activityId:command.activityId,contentId:command.contentId,
    targetInstanceId:command.targetInstanceId,seat,
    ...(command.inventoryItemId?{inventoryItemId:command.inventoryItemId}:{})};
}
function readingSession(root,id,actor){
  const a=actor.action,stage=readingStage(a);
  if(!validAdditionalAction(a)||a?.id!=='hobby'||!readingSource(root,id,actor,a)||
    !chooseReadingSeat(root,id,a.targetInstanceId,a.readingSeatInstanceId)||
    !furnitureFree(root,id,'hobby',a.targetInstanceId))return null;
  const session=restoreActivitySession(HOBBY_ACTIVITIES,actor.activitySession,HOBBY_CONTENT);
  if(!session||session.actorId!==id||session.activityId!==a.activityId||
    session.contentId!==a.contentId||session.targetInstanceId!==a.targetInstanceId||
    Math.abs(session.elapsed-a.elapsed)>1e-5)return null;
  const expected=['closing','standing','returnShelf','returning'].includes(stage)?'ready':
    stage==='reading'?'using':'walking';
  if(session.phase!==expected&&!(stage==='reading'&&session.phase==='walking'&&a.elapsed===0))return null;
  const goal=actionGoal(root,a);
  if(!goal||(!readingRouteId(a)&&distance(actor.position,goal)>.35))return null;
  return session;
}
function advanceExtraReading(root,id,actor,minutes){
  if(actor.action?.id!=='hobby')return;
  let session=readingSession(root,id,actor);
  if(!session){return interruptAdditionalAction(root,id,actor,readingBookOwned(root,id,actor.action)?'unreachable-route':'unavailable-gift');}
  if(actor.action.phase!=='using')return true;
  if(session.phase==='walking')session=arriveActivitySession(session,{authorized:true,resourceAvailable:true});
  if(!session)return;
  session=advanceActivitySession(HOBBY_ACTIVITIES,session,minutes,{authorized:true,resourceAvailable:true,paused:root.paused}).session;
  // Old or newly admitted extra actors may not yet own skill progress.
  // Initialize only for verified actual use, with the native XP watermark.
  const xp=creditActivityPractice(actor.skills??newSkillProgress(),HOBBY_SKILLS,HOBBY_ACTIVITIES,session,
    {authorized:true,resourceAvailable:true,content:HOBBY_CONTENT});
  if(xp){actor.skills=xp.progress;session=xp.session;}
  actor.activitySession=session;return true;
}
function isMusicCommand(command){
  return command?.type==='activity'&&MUSIC_ACTIVITY_IDS.includes(command.activityId)&&
    MUSIC_CONTENT_IDS.includes(command.contentId);
}
function musicSource(root,action){
  const item=resolveActionFurniture(root.world,'music',action.targetInstanceId);
  return Boolean(item&&item.instanceId===action.targetInstanceId&&
    MUSIC_ACTIVITY_IDS.includes(action.activityId)&&MUSIC_CONTENT_IDS.includes(action.contentId)&&
    activityFitsItem(getActivityDefinition(HOBBY_ACTIVITIES,action.activityId),
      getObjectItem(legacyObjectRegistry(),item.itemDefinitionId)));
}
function prepareMusic(root,id,command){
  const actor=savedAdditionalActor(root,id);
  if(!actor||actor.action||!isMusicCommand(command)||!musicSource(root,command)||
    !furnitureFree(root,id,'music',command.targetInstanceId))return null;
  const spots=musicListeningSpots(root.world,command.targetInstanceId)
    .sort((a,b)=>distance(actor.position,a)-distance(actor.position,b));
  const point=spots.find(p=>residentCollisionFree(root,id,p)&&findPath(actor.position,p,root.world));
  return point?{id:'music',activityId:command.activityId,contentId:command.contentId,
    targetInstanceId:command.targetInstanceId,musicSpot:point}:null;
}
function musicSession(root,id,actor){
  const action=actor.action;
  if(action?.id!=='music'||!musicSource(root,action)||!actionGoal(root,action))return null;
  const session=restoreActivitySession(HOBBY_ACTIVITIES,actor.activitySession,HOBBY_CONTENT);
  if(!session||session.actorId!==id||session.activityId!==action.activityId||
    session.contentId!==action.contentId||session.targetInstanceId!==action.targetInstanceId||
    Math.abs(session.elapsed-action.elapsed)>1e-5||
    !(session.phase===action.phase||(session.phase==='walking'&&action.phase==='using'&&action.elapsed===0)))return null;
  if(action.phase==='using'&&distance(actor.position,action.musicSpot)>.35)return null;
  return session;
}
function advanceMusic(root,id,actor,minutes){
  if(actor.action?.id!=='music')return;
  let session=musicSession(root,id,actor);
  if(!session){actor.action=null;actor.activitySession=null;actor.event='Музыка недоступна';return;}
  if(actor.action.phase==='walking')return;
  if(session.phase==='walking')session=arriveActivitySession(session,{authorized:true,resourceAvailable:true});
  if(!session){actor.action=null;actor.activitySession=null;return;}
  actor.activitySession=advanceActivitySession(HOBBY_ACTIVITIES,session,minutes,
    {authorized:true,resourceAvailable:true,paused:root.paused}).session;
}
function prepareCommand(root,id,command,{automatic=false}={}){
  if(!residentAtHome(root,id))return null;
  if(isIndependentSoloHousehold(root)&&(!independentSoloCommand(root,command)||automatic&&!independentAutonomyRoots.has(root)))return null;
  const actor=savedAdditionalActor(root,id);
  if(!actor||actor.action)return null;
  if(command.type==='pool')return !automatic&&canBeginPoolSwim(root,id,command)?{id:'swim',request:command}:null;
  if(command.type==='outdoor'){
    const point=outdoorBenchApproach(root.world,command.instanceId);
    return !automatic&&point&&outdoorBenchAvailable(root,id,command.instanceId)&&findPath(actor.position,point,root.world)
      ?{id:'bench',targetInstanceId:command.instanceId}:null;
  }
  if(command.type==='garden'){
    const approach=gardenApproach(root.world,command.instanceId,actor.position);
    return (!automatic||command.actionId==='water')&&approach&&gardenActionAllowed(root,id,command.instanceId,command.actionId,{ignoreReservation:!automatic})
      ?{id:'garden',targetInstanceId:command.instanceId,gardenActionId:command.actionId,
        gardenGoal:approach.goal,gardenPlantedAt:root.world.outdoors.gardens[command.instanceId].plantedAt}:null;
  }
  if(command.type==='object'&&command.actionId==='dining')return !automatic||command.recipeId?prepareDining(root,id,command):null;
  if(isCookingCommand(command))return automatic&&command.type==='grill'?null:prepareFood(root,id,actor,command);
  if(isPracticeCommand(command))return preparePractice(root,id,command);
  if(isReadingCommand(command))return prepareReading(root,id,command);
  if(isMusicCommand(command))return prepareMusic(root,id,command);
  if(command.type==='move'){
    const goal={x:command.x,z:command.z};
    return isWalkable(goal.x,goal.z,root.world)&&
      findPath(actor.position,goal,root.world)
      ?{id:'move',goal}:null;
  }
  if(command.type!=='object'||!ADDITIONAL_OBJECT_ACTIONS.includes(command.actionId))
    return null; // later CAS-01.5 handles social, hobbies, career and advanced objects
  const item=resolveActionFurniture(root.world,command.actionId,
    command.targetInstanceId||null);
  if(!item||command.actionId==='wash'&&!(root.kitchen?.dirtyDishes>0))return null;
  if(command.actionId==='bed'&&addressedReservesFurniture(root,item.instanceId))return null;
  const slot=command.actionId==='bed'
    ?chosenAdditionalBedSlot(root,id,item.instanceId,{avoidOccupiedApproach:automatic}):null;
  if(command.actionId==='bed'&&!slot)return null;
  if(!furnitureFree(root,id,command.actionId,item.instanceId,slot))return null;
  const watch=command.actionId==='tv'?chooseTvSofa(root,id,item.instanceId):null;
  const candidate={id:command.actionId,targetInstanceId:item.instanceId,
    ...(watch&&residentCollisionFree(root,id,furnitureActionApproach(root.world,'sofa',watch.sofaId))?{watchSeatInstanceId:watch.sofaId}:{}),
    ...(slot?{bedSlot:slot}:{}),
    ...(command.actionId==='mirror'&&command.mirrorPractice===true?{mirrorPractice:true}:{}),
    ...(command.actionId==='shower'&&command.showerSinging===true?{showerSinging:true}:{})};
  const goal=actionGoal(root,candidate);
  // A physically occupied approach is not a feasible autonomous intent.
  // Manual FIFO still uses its existing wait/park guard; never drop a command.
  if(automatic&&goal&&!residentCollisionFree(root,id,goal))return null;
  // The chosen bed half already passed A* from the exact actor position.
  return goal&&(command.actionId==='bed'||findPath(actor.position,goal,root.world))?candidate:null;
}
/** Manual FIFO always has priority. An automatic action never consumes a
 * queue entry or changes another resident's intent.
 */
function startPlannedObject(root,id,plan,automatic){
  const actor=savedAdditionalActor(root,id);
  if(!actor||actor.action||!furnitureFree(root,id,plan.id,
    plan.targetInstanceId,plan.bedSlot||null))return false;
  if(['bench','garden'].includes(plan.id)){
    if(automatic&&(plan.id!=='garden'||plan.gardenActionId!=='water'||!residentCollisionFree(root,id,plan.gardenGoal))||!chooseAction(actor,plan.id,automatic))return false;
    Object.assign(actor.action,plan);return true;
  }
  if(plan.id==='dining'){
    if(!diningSourceValid(root,id,plan)||!chooseAction(actor,'dining',automatic))return false;
    Object.assign(actor.action,plan);return true;
  }
  if(isCookingAction(plan)){
    if(automatic&&plan.id==='grill'||!foodSourceValid(root,id,actor,plan)||!chooseAction(actor,plan.id,automatic))return false;
    Object.assign(actor.action,plan);return true;
  }
  if(plan.id==='paint'){
    if(!practiceSource(root,id,actor,plan)||!residentCollisionFree(root,id,actionGoal(root,plan)))return false;
    const session=createActivitySession(HOBBY_ACTIVITIES,{
      sessionId:'painting:'+id+':'+root.actionQueues.nextSeq+':'+Math.round(root.minutes*1000),
      activityId:plan.activityId,actorId:id,targetInstanceId:plan.targetInstanceId,
      contentId:plan.contentId},HOBBY_CONTENT);
    if(!session||!chooseAction(actor,'paint',automatic))return false;
    Object.assign(actor.action,plan);actor.activitySession=session;
    if(plan.paintMode!=='practice'){
      const tx=projectArtAdmission(root,id,plan.paintMode,plan.paintExpectedPrice);
      if(!tx.ok){actor.action=null;actor.activitySession=null;return false;}
      root.artMarket=tx.artMarket;root.shop=tx.shop;root.financialHistory=tx.financialHistory;
    }
    actor.event=plan.paintMode==='practice'?'Практика живописи':'Работа над картиной';return true;
  }
  if(plan.id==='hobby'){
    const session=createActivitySession(HOBBY_ACTIVITIES,{
      sessionId:'reading:'+id+':'+root.actionQueues.nextSeq+':'+Math.round(root.minutes*1000),
      activityId:plan.activityId,actorId:id,targetInstanceId:plan.targetInstanceId,
      contentId:plan.contentId},HOBBY_CONTENT);
    if(!session||!chooseAction(actor,'hobby',automatic))return false;
    Object.assign(actor.action,{activityId:plan.activityId,contentId:plan.contentId,targetInstanceId:plan.targetInstanceId,
      ...(plan.inventoryItemId?{inventoryItemId:plan.inventoryItemId}:{})});
    if(!beginReadingJourney(actor.action,plan.seat)){actor.action=null;return false;}
    actor.activitySession=session;actor.event='Читать книгу';return true;
  }
  if(automatic&&!residentCollisionFree(root,id,actionGoal(root,plan)))return false;
  if(plan.id==='music'){
    const session=createActivitySession(HOBBY_ACTIVITIES,{
      sessionId:'music:'+id+':'+root.actionQueues.nextSeq+':'+Math.round(root.minutes*1000),
      activityId:plan.activityId,actorId:id,targetInstanceId:plan.targetInstanceId,
      contentId:plan.contentId},HOBBY_CONTENT);
    if(!session||!chooseAction(actor,'music',automatic))return false;
    Object.assign(actor.action,plan);actor.activitySession=session;
    actor.event=getActivityDefinition(HOBBY_ACTIVITIES,plan.activityId).label;return true;
  }
  if(!chooseAction(actor,plan.id,automatic))return false;
  Object.assign(actor.action,{targetInstanceId:plan.targetInstanceId,
    ...(plan.bedSlot?{bedSlot:plan.bedSlot}:{}),
    ...(plan.watchSeatInstanceId?{watchSeatInstanceId:plan.watchSeatInstanceId}:{}),
    ...(plan.id==='mirror'&&(automatic||plan.mirrorPractice===true)?{mirrorPractice:true}:{}),
    ...(plan.id==='shower'&&!automatic&&plan.showerSinging===true?{showerSinging:true}:{})});
  if(actor.action.showerSinging===true)actor.event='Петь в душе';
  if(mirrorActionLabel(actor.action))actor.event=mirrorActionLabel(actor.action);
  return true;
}
export function dispatchAdditionalResidentQueues(root){
  if(!hasSoloRuntime(root)||root.paused||!root.actionQueues)return [];
  const ids=new Set(nativeSoloIds(root));
  const prepared=new Map();
  return dispatchActionQueues(root.actionQueues,{
    canStart(id,command){
      if(!ids.has(id)||!residentAtHome(root,id)||isIndependentIntegratedHousehold(root)&&phoneCallEngaged(root,id)||['departing','waiting','working','returning'].includes(
        root.careerSystem?.byResident?.[id]?.currentShift?.phase)||root.socialAction||
        [root.additionalSocial?.initiator,root.additionalSocial?.partner].includes(id))return false;
      if(earlierReadyInvitation(root,id,command.seq))return false;
      if(command.type==='pool'&&Number.isFinite(command.queuedAt)&&root.minutes-command.queuedAt>=SWIM_MAX_WAIT_MINUTES){
        parkQueuedHead(root.actionQueues,id,command.seq,'resource-busy',root.minutes);return false;
      }
      const guard=residentGuards(root,id).head;
      // A* must not execute every render tick during deterministic backoff.
      // A busy item can be released at any time: inspect the cheap physical
      // reservation first so an existing manual command starts immediately.
      // Static A* failures alone are deferred between expensive route probes.
      if(guard.seq===command.seq&&guard.reason!=='resource-busy'&&
        root.minutes<guard.retryAt)return false;
      const plan=prepareCommand(root,id,command);
      if(!plan){
        const reason=additionalHeadBlockReason(root,id,command);
        if(reason&&inspectQueuedHead(guard,command.seq,reason,root.minutes)==='park'&&
          parkQueuedHead(root.actionQueues,id,command.seq,reason,root.minutes))
          resetQueuedHeadGuard(guard);
        return false;
      }
      resetQueuedHeadGuard(guard);
      prepared.set(id,plan);return true;
    },
    start(id,command){
      const actor=savedAdditionalActor(root,id),plan=prepared.get(id);
      // Synchronous dispatch; startPlannedObject rechecks live ownership.
      if(!actor||!plan||(plan.id!=='bed'&&!prepareCommand(root,id,command)))return false;
      resetWalkGuard(residentGuards(root,id).walk);
      if(plan.id==='swim')return Boolean(beginPoolSwim(root,id,command));
      if(plan.id==='move'){
        actor.action={id:'move',phase:'walking',elapsed:0,automatic:false,goal:plan.goal};
        actor.event='Идёт в выбранное место';
      }else{
        if(!startPlannedObject(root,id,plan,false))return false;
      }
      return true;
    }
  });
}
/** Coordinates are shared with legacy scene residents. No intersection with
 * furniture (static A*) or another actor's swept collision disc is accepted.
 */
// The browser advances .30 game minutes per .10 real seconds at x1.
// Reuse Alex/Mira's normal/brisk dining route pace, including headless
// ticks. The old 2.2 metres per game minute was 6.6 m/s at x1.
export function extraRouteTravelBudget(action,minutes){
  return Math.min(2,Math.max(0,minutes*mealRouteMetersPerSecond(action)/3));
}
export function advanceExtraPosition(root,id,actor,goal,minutes){
  if(!residentAtHome(root,id))return false;
  if(!isWalkable(goal?.x,goal?.z,root.world))return false;
  const peerClear=snapshotPeerClear(root,id);
  // A precise point between grid nodes may need the connected-start query
  // even with no peer on its route. Reuse the SAME A*, without teleporting.
  let path=findPath(actor.position,goal,root.world)||findPath(actor.position,goal,root.world,peerClear);
  if(!path)return false;
  // Use the ordinary static route unless a present peer intersects it.
  // A single query reuses existing A* and its static grid; no second planner,
  // saved path, forced peer movement or clearance reduction.
  let previous=actor.position;
  const obstructed=path.some(point=>{
    const blocked=!peerClear(previous,point);
    previous=point;return blocked;
  });
  if(obstructed&&peerClear(goal,goal)){
    const around=findPath(actor.position,goal,root.world,peerClear);
    if(around)path=around;
  }
  const budget=extraRouteTravelBudget(actor.action,minutes);
  for(const next of path){
    if(budget<=.0001)break;
    const d=distance(actor.position,next);
    if(d<.0001)continue;
    const step=Math.min(d,budget);
    const point={x:actor.position.x+(next.x-actor.position.x)*step/d,
      z:actor.position.z+(next.z-actor.position.z)*step/d};
    if(!isClearLine(actor.position,point,root.world))return false;
    // No collision-free bypass (including a blocked destination): wait at a
    // safe position and let the existing bounded walking guard recover.
    if(!peerClear(actor.position,point))break;
    actor.position=point;
    // Only one verified A* edge per simulation tick.
    break;
  }
  return true;
}
/** Migrate legacy inert snapshots to collision-free physical starts, without
 * changing their IDs, identities, budgets or clock. No new resident is created.
 */
export function prepareAdditionalResidents(root){
  if(!hasSoloRuntime(root))return;
  const ids=nativeSoloIds(root);
  for(const id of ids){
    const actor=savedAdditionalActor(root,id);
    actor.minutes=root.minutes;
    actor.paused=root.paused;
    actor.speed=root.speed;
    actor.autonomy.enabled=root.autonomy.enabled;
    if(spatialContext(root)&&(!residentAtHome(root,id)||actor.action?.id==='travel'))continue;
    if(!Number.isFinite(actor.autonomy.nextAt))
      actor.autonomy.nextAt=root.minutes;
    if(!root.autonomy.enabled&&actor.action?.automatic){
      if(actor.action.id==='swim'){if(!actor.action.exitRequested)requestPoolExit(root,id,'autonomy-disabled');}
      else {actor.action=null;actor.event='Ждёт указаний';}
    }
    if(!isWalkable(actor.position.x,actor.position.z,root.world)||
      (!casSleeperInsideBed(root,id,actor)&&!residentCollisionFree(root,id,actor.position))){
      const start=nearestWalkable(actor.position,root.world);
      const candidates=[start];
      for(let radius=.55;radius<=2.75;radius+=.55){
        for(let k=0;k<16;k++){
          const theta=k*Math.PI/8;
          candidates.push({x:start.x+Math.cos(theta)*radius,
            z:start.z+Math.sin(theta)*radius});
        }
      }
      const safe=candidates.find(p=>isWalkable(p.x,p.z,root.world)&&
        residentCollisionFree(root,id,p)&&findPath(start,p,root.world));
      if(safe)actor.position=safe;
      else {actor.action=null;actor.event='Нет безопасного места для жителя';}
    }
    if(actor.action?.id==='mirror'&&actor.action.mirrorPractice===true&&
      actor.action.automatic===false&&actor.action.elapsed>=MIRROR_SPEECH_DURATION){
      actor.action=null;actor.event='Действие у зеркала прервано';
    }
    if((actor.action?.id==='music'&&!musicSession(root,id,actor))||
       (actor.action?.id==='hobby'&&!readingSession(root,id,actor))||
       (actor.action?.id==='paint'&&!practiceSession(root,id,actor))){
      actor.action=null;actor.activitySession=null;actor.event='Некорректное сохранённое занятие';
    }
    if(!actor.action)actor.activitySession=null;
    if(actor.action?.id==='swim'){
      validateRestoredPoolSwim(root,id);
      continue;
    }
    if(actor.action){
      const goal=actionGoal(root,actor.action);
      if(!validAdditionalAction(actor.action)){
        actor.action=null;actor.event='Некорректное сохранённое действие';
      }else if(!goal||!findPath(actor.position,goal,root.world)||
        (actor.action.id!=='move'&&!furnitureFree(root,id,actor.action.id,
          actor.action.targetInstanceId,actor.action.bedSlot||null))){
        // An accepted manual action on a restored v1 snapshot is still
        // player intent; do not silently lose it before the first route tick.
        if(!interruptAdditionalAction(root,id,actor,'unreachable-route'))
          actor.event='Маршрут недоступен: освободи отложенные задания';
      }
    }
  }
}
/** CAS-01.5: use the SAME pure, personality-aware scoring kernel as the
 * original residents. No free needs, fabricated social rewards or hidden
 * purchases; each decision must obtain a real reachable resource first.
 * Failed reservations retry after a small game-time cooldown, so fast frame
 * loops cannot spin on a missing item.
 */
function additionalAutonomyBlock(root,id){
  if(isIndependentSoloHousehold(root)&&!independentAutonomyRoots.has(root))return 'disabled';
  if(!root?.autonomy?.enabled)return 'disabled';
  if(!residentAtHome(root,id))return 'outside-home';
  if(root.paused)return 'paused';
  if(!root.actionQueues||!hasSoloRuntime(root))return 'missing-household';
  if(root.socialAction||root.phoneCalls?.active||
    [root.additionalSocial?.initiator,root.additionalSocial?.partner].includes(id))
    return 'social-or-phone-busy';
  if(queueHeads(root.actionQueues).some(({residentId,command})=>
    residentAtHome(root,residentId)&&['social','branch','conversation',...(isIndependentIntegratedHousehold(root)?['shared']:[])].includes(command.type)&&command.targetId===id))
    return 'incoming-social-command';
  if(!nativeSoloIds(root).includes(id))return 'outside-household';
  if(['departing','waiting','working','returning'].includes(
    root.careerSystem?.byResident?.[id]?.currentShift?.phase))return 'working';
  if(pendingActions(root.actionQueues,id).length)return 'manual-fifo';
  if(savedAdditionalActor(root,id)?.action)return 'action-running';
  return null;
}

/** Capability of the existing additional-resident automatic care adapter.
 * A supported action is not necessarily currently possible. No new action is
 * admitted by this classification. Manual-only objects remain manual-only. */
function probeAdditionalCare(root,id,actionId,targetInstanceId=null){
  if(typeof actionId!=='string'||!Object.hasOwn(ACTIONS,actionId))
    return {status:'unknown',reason:'unknown-action',plan:null};
  if(!ADDITIONAL_AUTONOMOUS_ACTIONS.includes(actionId))
    return {status:ADDITIONAL_OBJECT_ACTIONS.includes(actionId)?'forbidden':'unsupported',
      reason:ADDITIONAL_OBJECT_ACTIONS.includes(actionId)?'manual-only':'no-automatic-care-adapter',
      plan:null};
  const plan=prepareCommand(root,id,{type:'object',actionId,
    ...(targetInstanceId!==null?{targetInstanceId}:{})},{automatic:true});
  return plan?{status:'supported',reason:null,plan}:
    {status:'blocked',reason:'unavailable-or-unreachable',plan:null};
}
export function additionalCareCapability(root,id,actionId){
  // Classify unsupported action independently of temporary actor blockers.
  if(typeof actionId!=='string'||!Object.hasOwn(ACTIONS,actionId)||
    !ADDITIONAL_AUTONOMOUS_ACTIONS.includes(actionId))
    return probeAdditionalCare(root,id,actionId);
  const blocked=additionalAutonomyBlock(root,id);
  if(blocked)return {status:'blocked',reason:blocked,plan:null};
  const actor=savedAdditionalActor(root,id);
  if(!actor||!Number.isFinite(root.minutes)||root.minutes<actor.autonomy.nextAt)
    return {status:'blocked',reason:'cooldown',plan:null};
  return probeAdditionalCare(root,id,actionId);
}

/** Read-only resource-aware explanation of a resident's *actual* feasible
 * next action. This is not serialized or shown as a reward. It uses precisely
 * the same exclusive furniture reservations and A* tests as action dispatch.
 */
export function explainAdditionalResidentAutonomy(root,id){
  const blocked=additionalAutonomyBlock(root,id);
  if(blocked)return {blocked,selected:null,plan:null,attempts:[]};
  const actor=savedAdditionalActor(root,id);
  const projected=createCareContext(actor,{
    residentId:id,minutes:root.minutes,paused:root.paused,enabled:root.autonomy.enabled
  });
  const evaluation=evaluateAutonomy(projected);
  if(evaluation.blocked)return {
    blocked:evaluation.blocked,selected:null,plan:null,attempts:[]};
  const attempts=[];
  const urgent=Math.min(...['hunger','energy','bladder','hygiene'].map(k=>actor.needs[k]??100))<25;
  const dishes=root.kitchen?.dirtyDishes,traits=actor.personality?.traitIds||[];
  const untidy=traits.includes('habits.untidy')&&!traits.includes('habits.neat');
  const neat=traits.includes('habits.neat')&&!traits.includes('habits.untidy');
  const standardWash=!urgent&&dishes>=DISH_AUTO_WASH_THRESHOLD;
  const wash=reason=>{
    const plan=probeAdditionalCare(root,id,'wash').plan;
    attempts.push({id:'wash',reason,availability:plan?'free-and-reachable':'unavailable-or-unreachable',plannedAction:plan?.id||null});
    return plan?{blocked:null,selected:'wash',plan,attempts}:null;
  };
  if(standardWash&&(!untidy||dishes>=DISH_AUTO_WASH_THRESHOLD+3)){
    const result=wash('dirty-dishes');if(result)return result;
  }
  if((!isIndependentSoloHousehold(root)||isIndependentIntegratedHousehold(root))&&!standardWash&&!urgent){
    const intent=sportsAutoIntent(root,id);
    if(intent){
      const plan=probeAdditionalCare(root,id,'tv',intent.tvId).plan;
      if(plan)return {blocked:null,selected:'tv',plan,attempts:[...attempts,{id:'tv',reason:'sports',availability:'free-and-reachable',plannedAction:'tv'}]};
    }
  }
  for(const candidate of rankEligibleCare(evaluation)){
    if(!ADDITIONAL_AUTONOMOUS_ACTIONS.includes(candidate.id))continue;
    let plan=probeAdditionalCare(root,id,candidate.id).plan;
    // Real TV is only an alternate reachable device for leisure.
    if(!plan&&candidate.id==='sofa')
      plan=probeAdditionalCare(root,id,'tv').plan;
    attempts.push({id:candidate.id,score:candidate.score,
      reason:candidate.reason,factors:candidate.factors,
      availability:plan?'free-and-reachable':'unavailable-or-unreachable',
      plannedAction:plan?.id||null});
    if(plan)return {blocked:null,selected:plan.id,plan,attempts};
  }
  if(standardWash&&!attempts.some(a=>a.id==='wash')){const result=wash('dirty-dishes');if(result)return result;}
  if(neat&&!urgent&&evaluation.selected===null&&dishes>=3&&dishes<DISH_AUTO_WASH_THRESHOLD){const result=wash('neat-dishes');if(result)return result;}
  if(evaluation.selected===null&&Number.isFinite(actor.needs.social)&&
    actor.needs.social<35){
    const mirror=probeAdditionalCare(root,id,'mirror').plan;
    attempts.push({id:'mirror',score:null,reason:'low-social-real-mirror',
      availability:mirror?'free-and-reachable':'unavailable-or-unreachable',
      plannedAction:mirror?.id||null});
    if(mirror)return {blocked:null,selected:'mirror',plan:mirror,attempts};
  }
  return {blocked:null,selected:null,plan:null,attempts};
}

/** Transient intent, not an accepted command, reservation or saved event. */
// Provenance is transient and weakly held; it cannot survive a saved-game
// reload, bind another household, or become a reusable admission ticket.
const careProposalOrigins=new WeakMap();
function careProposal(root,id,plan,attempt=null){
  if(!plan)return null;
  const proposal=Object.freeze({type:'additional-care',residentId:id,
    at:root.minutes,actionId:plan.id,targetInstanceId:plan.targetInstanceId,
    bedSlot:plan.bedSlot??null});
  careProposalOrigins.set(proposal,{root,reason:['dirty-dishes','neat-dishes','sports'].includes(attempt?.reason)?attempt.reason:careReason(attempt)});
  return proposal;
}
export function proposeAdditionalCare(root,id){
  const explanation=explainAdditionalResidentAutonomy(root,id);
  return careProposal(root,id,explanation.plan,explanation.attempts.at(-1));
}
/** Reuse the real care adapter at the current clock and exact target. The
 * returned result describes admission only; the existing tick owns effects.
 * No pending intent, result or reservation is serialized by this function. */
export function admitAdditionalCareProposal(root,id,proposal){
  const rejected=reason=>({status:'rejected',reason});
  if(!proposal||proposal.type!=='additional-care'||proposal.residentId!==id||
    typeof proposal.targetInstanceId!=='string'||
    !ADDITIONAL_AUTONOMOUS_ACTIONS.includes(proposal.actionId))
    return rejected('invalid-proposal');
  const origin=careProposalOrigins.get(proposal);
  if(origin?.root!==root)return rejected('foreign-or-used-proposal');
  careProposalOrigins.delete(proposal);
  if(!Number.isFinite(root?.minutes)||proposal.at!==root.minutes)
    return rejected('stale-clock');
  const blocked=additionalAutonomyBlock(root,id);
  if(blocked)return rejected(blocked);
  const actor=savedAdditionalActor(root,id);
  if(!actor||root.minutes<actor.autonomy.nextAt)return rejected('cooldown');
  const capability=probeAdditionalCare(root,id,proposal.actionId,proposal.targetInstanceId);
  if(capability.status!=='supported')return rejected(capability.reason);
  const plan=capability.plan;
  if(plan.targetInstanceId!==proposal.targetInstanceId||
    (plan.bedSlot??null)!==proposal.bedSlot)return rejected('changed-resource');
  actor.autonomy.enabled=root.autonomy.enabled;
  actor.minutes=root.minutes;
  if(!startPlannedObject(root,id,plan,true))return rejected('admission-failed');
  rememberAutonomyReason(root,id,actor.action,origin.reason);
  return {status:'admitted',residentId:id,actionId:actor.action.id,
    targetInstanceId:actor.action.targetInstanceId,phase:actor.action.phase};
}

// Same spare-time veto as the legacy preference selector: never displace care.
export function optionalResidentHobbyEligible(root,id,actor){
  const now=root.minutes;
  if(!residentAtHome(root,id)||!actor||actor.action||!Number.isFinite(now)||!Number.isFinite(actor.autonomy?.nextAt)||
    now<actor.autonomy.nextAt||actor.workRecovery?.until>now||pendingWorkIncident(root,id))return false;
  const hour=now%1440/60;
  if(hour<7||hour>=20||!Number.isFinite(actor.mind?.mood?.value)||actor.mind.mood.value<50||
    Object.entries({energy:65,hunger:55,bladder:60,hygiene:50,social:50,fun:55}).some(
      ([key,min])=>!Number.isFinite(actor.needs?.[key])||actor.needs[key]<min)||
    actor.needs.fun>75)return false;
  const contract=root.careerSystem?.byResident?.[id];
  if(contract){
    if(contract.currentShift&&contract.currentShift.phase!=='pending')return false;
    const upcoming=nextCareerShift(root.calendar,contract,Math.max(0,now-.001));
    if((upcoming&&upcoming.start-now<120)||
      (contract.currentShift&&contract.currentShift.start-now<120))return false;
  }
  return !autonomousChoice(createCareContext(actor,{residentId:id,minutes:now,
    paused:root.paused,enabled:root.autonomy.enabled}));
}
function additionalPracticeOpportunity(root,id,actor){
  if(!optionalResidentHobbyEligible(root,id,actor)||residentHobbyAffinity(actor,id,'drawing',root.minutes)<=0)return null;
  for(const entry of root.world?.furniture?.instances||[]){
    const plan=preparePractice(root,id,{type:'activity',activityId:PAINT_ACTIVITY_ID,
      contentId:PAINT_CONTENT_IDS[0],targetInstanceId:entry.instanceId,paintMode:'practice',paintExpectedPrice:0});
    if(plan)return plan;
  }
  return null;
}
function additionalReadingOpportunity(root,id,actor){
  if(!optionalResidentHobbyEligible(root,id,actor)||residentHobbyAffinity(actor,id,'books',root.minutes)<=0)return null;
  for(const entry of root.world?.furniture?.instances||[]){
    const plan=prepareReading(root,id,{type:'activity',activityId:READING_ACTIVITY_ID,
      contentId:READING_CONTENT_ID,targetInstanceId:entry.instanceId});
    if(plan)return plan;
  }
  return null;
}
function additionalMusicOpportunity(root,id,actor){
  if(!optionalResidentHobbyEligible(root,id,actor)||residentHobbyAffinity(actor,id,'music',root.minutes)<=0)return null;
  const dance=actor.needs.energy>=85&&actor.needs.fun<=60;
  for(const entry of root.world?.furniture?.instances||[]){
    const plan=prepareMusic(root,id,{type:'activity',activityId:dance?MUSIC_DANCE_ACTIVITY_ID:MUSIC_ACTIVITY_ID,
      contentId:MUSIC_CONTENT_IDS[dance?1:0],targetInstanceId:entry.instanceId});
    if(plan)return plan;
  }
  return null;
}
export function startAdditionalResidentAutonomy(root,id,mealSequence=null,optionalOrder=null){
  const explanation=explainAdditionalResidentAutonomy(root,id);
  if(explanation.blocked)return false;
  const actor=savedAdditionalActor(root,id);
  actor.autonomy.enabled=root.autonomy.enabled;
  actor.minutes=root.minutes;
  // LP09 supplies the same conditional meal policy used by Alex/Mira.
  // This adapter rechecks the native route, actual shared stock and reservations.
  if((explanation.selected==='fridge'||explanation.selected===null&&explanation.attempts.length===0)&&typeof mealSequence==='function'&&actor.minutes>=actor.autonomy.nextAt){
    const intent=mealSequence(root,id,explanation.selected);
    if(intent){
      const plan=prepareCommand(root,id,{type:'object',...intent},{automatic:true});
      const goal=plan&&actionGoal(root,plan);
      if(goal&&residentCollisionFree(root,id,goal)&&findPath(actor.position,goal,root.world)&&startPlannedObject(root,id,plan,true)){
        rememberAutonomyReason(root,id,actor.action,intent.reason||(plan.id==='dining'?'ready-meal':'cook-meal'));
        return true;
      }
    }
  }
  const fanIntent=explanation.selected==='tv'?sportsAutoIntent(root,id):null;
  const proposal=careProposal(root,id,explanation.plan,explanation.attempts.at(-1));
  if(proposal&&admitAdditionalCareProposal(root,id,proposal).status==='admitted'){
    if(fanIntent)recordSportsAutoStart(root,id,fanIntent.matchId,actor.action.targetInstanceId);
    return true;
  }
  // No eligible need: do not repeatedly postpone a future need merely
  // because this resident is presently healthy and content.
  if(explanation.attempts.length===0){
    // Optional hobbies, pool and garden have distinct owner settlements.
    if(isIndependentSoloHousehold(root)&&!isIndependentIntegratedHousehold(root))return false;
    const lanes=[{tag:'books',plan:additionalReadingOpportunity},
      {tag:'music',plan:additionalMusicOpportunity},{tag:'drawing',plan:additionalPracticeOpportunity}];
    const garden=()=>{
      const intent=considerAutonomousGarden(root,id);
      if(!intent)return false;
      const plan=prepareCommand(root,id,{type:'garden',...intent},{automatic:true});
      if(!plan||!startPlannedObject(root,id,plan,true))return false;
      if(!noteAutonomousGardenStart(root,id,intent.instanceId)){actor.action=null;return false;}
      rememberAutonomyReason(root,id,actor.action,'garden');return true;
    };
    const pool=()=>{
      const intent=considerAutonomousPool(root,id);
      if(!intent)return false;
      const result=beginPoolSwim(root,id,intent);
      if(!result?.action)return false;
      result.action.automatic=true;
      if(!recordAutonomousPoolStart(root,id)){requestPoolExit(root,id,'admission-failed');return false;}
      rememberAutonomyReason(root,id,result.action,'pool');return true;
    };
    const hobby=()=>{
    for(const lane of rankResidentHobbies(actor,id,lanes.filter(l=>
      residentHobbyAffinity(actor,id,l.tag,root.minutes)>0),root.minutes,aspirationHobbyMotive(root,id))){
      const hobby=lane.plan(root,id,actor);
      if(hobby){
        const started=Boolean(startPlannedObject(root,id,hobby,true));
        if(started)rememberAutonomyReason(root,id,actor.action,residentHobbyReason(actor,id,lane.tag,root.minutes));
        return started;
      }
    }
    return false;
    };
    const order=typeof optionalOrder==='function'?optionalOrder(actor.personality):['garden','pool','hobby'];
    const domains={garden,pool,hobby};
    for(const domain of order)if(domains[domain]?.())return true;
    return false;
  }
  // A bounded failure cooldown prevents tight frame retries if nothing
  // eligible is physically reachable, with no queue/money/need mutation.
  actor.autonomy.nextAt=Math.max(root.minutes+2,actor.autonomy.nextAt||0);
  return false;
}
/** Additional people share the canonical clock and core need tick. They
 * neither own nor settle household career, social, finance or inventory.
 */
export function tickAdditionalResidents(root,minutes,mealSequence=null,optionalOrder=null,familyMealSamples=null){
  if(!hasSoloRuntime(root)||root.paused||!Number.isFinite(minutes)||minutes<=0)return;
  if(!preparedRoots.has(root)){
    prepareAdditionalResidents(root);
    preparedRoots.add(root);
  }
  for(const id of nativeSoloIds(root)){
    const actor=savedAdditionalActor(root,id);
    actor.minutes=root.minutes-minutes;
    actor.paused=false;actor.speed=root.speed;
    actor.autonomy.enabled=root.autonomy.enabled;
    // Away workers never receive a second home-need tick, A* step or FIFO
    // action. Their work needs were advanced by the canonical career sweep.
    if(['departing','waiting','working','returning'].includes(
      root.careerSystem?.byResident?.[id]?.currentShift?.phase)){
      if(actor.action?.id==='swim')interruptPoolSwimForWork(root,id);
      cancelPaidPainting(root,id,actor);
      actor.action=null;actor.activitySession=null;
      actor.minutes=root.minutes;
      continue;
    }
    if(tickNativeSpatialResident(root,id,actor,minutes))continue;
    // Newly queued manual commands interrupt only this resident's automatic
    // routine. Blocked FIFO heads still suppress autonomous replacements.
    if(actor.action?.automatic&&
      (!root.autonomy.enabled||pendingActions(root.actionQueues,id).length)){
      if(actor.action.id==='swim'){if(!actor.action.exitRequested)requestPoolExit(root,id,root.autonomy.enabled?'manual-command':'autonomy-disabled');}
      else {actor.action=null;actor.activitySession=null;actor.event='Ждёт следующего действия';}
      actor.autonomy.nextAt=Math.max(root.minutes+7,actor.autonomy.nextAt||0);
    }
    const action=actor.action;
    const walkGuard=residentGuards(root,id).walk;
    if(action?.id==='swim'){
      // Reuse the native D2b state machine. Only the approaching stage is
      // moved by the land walker; all wet routes and benefits belong to D2b.
      if(action.stage==='approaching'){
        const goal=action.dryApproach;
        const mayRetry=walkingRetryAllowed(walkGuard,action,root.minutes);
        const routeValid=Boolean(goal&&(!mayRetry||advanceExtraPosition(root,id,actor,goal,minutes)));
        const outcome=inspectWalkingAction(walkGuard,action,actor.position,minutes,root.minutes,{routeValid});
        if(outcome==='exhausted'||outcome==='invalid-position')requestPoolExit(root,id,'unreachable-route');
        else if(routeValid&&goal&&distance(actor.position,goal)<.065&&
          isClearLine(actor.position,goal,root.world)&&residentSegmentClear(root,id,actor.position,goal)){
          actor.position={x:goal.x,z:goal.z};
          arrivePoolApproach(root,id);resetWalkGuard(walkGuard);
        }
      }
      tick(actor,minutes,root.world);
      const swimResult=advancePoolSwim(root,id,minutes,waterHost);
      actor.minutes=root.minutes;
      // Same successful dry-exit boundary as the legacy actors, never credit a cancelled swim.
      if(!actor.action&&swimResult?.completed&&swimResult.mode==='swim'){
        completePoolSwimMind(actor,root.world);
        recordManualPoolRecall(actor,root.minutes,action.automatic===false);
      }
      if(actor.action?.id==='swim'||swimResult?.completed)refreshMind(actor,root.world);
      continue;
    }
    if(action?.id==='garden'){
      const point=gardenApproach(root.world,action.targetInstanceId,action.gardenGoal)?.goal;
      if(!point||distance(point,action.gardenGoal)>.05||
        root.world.outdoors.gardens[action.targetInstanceId]?.plantedAt!==action.gardenPlantedAt||
        !gardenActionAllowed(root,id,action.targetInstanceId,action.gardenActionId,{ignoreReservation:true})){
        if(!interruptAdditionalAction(root,id,actor,'resource-busy')){
          actor.event='Грядка недоступна';actor.minutes=root.minutes;continue;
        }
      }
    }
    if(action?.id==='dining'&&!diningSourceValid(root,id,action)){
      if(!interruptAdditionalAction(root,id,actor,'resource-busy')){
        actor.event='Стол недоступен: освободи отложенные задания';actor.minutes=root.minutes;continue;
      }
    }
    if(isCookingAction(action)&&!foodSourceValid(root,id,actor,action)){
      if(!interruptAdditionalAction(root,id,actor,'resource-busy')){
        actor.event='Готовка недоступна: освободи отложенные задания';
        actor.minutes=root.minutes;continue;
      }
    }
    if(actor.action&&action.id!=='move'){
      const goal=actionGoal(root,action);
      const lostTvSeat=action.id==='tv'&&action.watchSeatInstanceId&&
        (!tvSofaView(root.world,action.watchSeatInstanceId,action.targetInstanceId)||
          !furnitureFree(root,id,'sofa',action.watchSeatInstanceId));
      if(!goal||lostTvSeat||!furnitureFree(root,id,action.id,action.targetInstanceId,
        action.bedSlot||null)||
        (action.phase==='using'&&distance(actor.position,goal)>.4)){
        if(!interruptAdditionalAction(root,id,actor,'unreachable-route')){
          actor.event='Предмет недоступен: освободи отложенные задания';
          if(isCookingAction(action)||['dining','bench','garden'].includes(action.id)||lostTvSeat){actor.minutes=root.minutes;continue;}
        }
      }
    }
    if(actor.action?.phase==='walking'&&(actor.action.id!=='hobby'||readingRouteId(actor.action))){
      const current=actor.action,goal=actionGoal(root,current);
      // A* can succeed while another person prevents every collision-safe step.
      const mayRetry=walkingRetryAllowed(walkGuard,current,root.minutes);
      const routeValid=Boolean(goal&&(!mayRetry||
        advanceExtraPosition(root,id,actor,goal,minutes)));
      const outcome=inspectWalkingAction(walkGuard,current,actor.position,
        minutes,root.minutes,{routeValid});
      if(outcome==='exhausted'||outcome==='invalid-position'){
        if(!interruptAdditionalAction(root,id,actor,'unreachable-route'))
          actor.event='Маршрут заблокирован: освободи отложенные задания';
      }else if(routeValid&&goal&&distance(actor.position,goal)<.065&&
        isClearLine(actor.position,goal,root.world)&&residentSegmentClear(root,id,actor.position,goal)){
        actor.position={x:goal.x,z:goal.z};
        if(current.id==='move'){actor.action=null;actor.event='Пришёл в выбранное место';}
        else if(current.id==='hobby')arriveReadingJourney(current);
        else if(current.id==='dining'){arrive(actor);current.diningStage=current.diningStage==='toFridge'?'taking':'eating';}
        else if(current.id==='cook'){arrive(actor);current.cookStage=cookArrival[current.cookStage];}
        else if(current.id==='grill'){arrive(actor);current.grillStage=current.grillStage==='toFridgeStore'?'storing':'cooking';}
        else arrive(actor);
        resetWalkGuard(walkGuard);
      }
    }else resetWalkGuard(walkGuard);
    advanceMusic(root,id,actor,minutes);
    if(actor.action?.id==='hobby'&&!advanceExtraReading(root,id,actor,minutes)){actor.minutes=root.minutes;continue;}
    if(actor.action?.id==='paint'&&!advanceExtraPractice(root,id,actor,minutes)){actor.minutes=root.minutes;continue;}
    const meal=actor.action;
    if(meal?.id==='dining'&&meal.phase==='using'&&meal.diningStage==='eating'&&!meal.portionTaken){
      const serving=takeKitchenServingDetails(root.kitchen,meal.selectedRecipeId??null);
      if(meal.selectedRecipeId&&!serving){
        if(!interruptAdditionalAction(root,id,actor,'resource-busy'))actor.event='Блюдо закончилось';
        actor.minutes=root.minutes;continue;
      }
      meal.cookedRecipeId=serving?.recipeId??null;
      if(serving?.quality&&serving.quality!=='normal')meal.cookedQuality=serving.quality;
      meal.portionTaken=true;
    }
    const practice=actor.action,stageBefore=readingStage(practice);
    const readyPractice=practice?.id==='paint'&&actor.activitySession?.phase==='ready'?actor.activitySession:null;
    const readyMusic=practice?.id==='music'&&actor.activitySession?.phase==='ready'?actor.activitySession:null;
    const manualSpeech=practice?.id==='mirror'&&practice.mirrorPractice===true&&
      practice.automatic===false&&practice.phase==='using'&&practice.elapsed<MIRROR_SPEECH_DURATION;
    // Use the same native one-shot lamp receipt and secondary object effects
    // as the original residents. No renderer or independent wallet writes.
    switchLampAtArrival(root.world,actor);
    const objectUse=captureObjectUse(actor);
    const leisure=captureTaskLeisure(root,actor);
    const recipe=isCookingAction(practice)?kitchenRecipe(practice.recipeId):null;
    const stage=practice?.id==='cook'?practice.cookStage:practice?.grillStage;
    const cookingMinutes=recipe&&practice.phase==='using'&&stage==='cooking'
      ?Math.min(minutes,Math.max(0,recipe.cookMinutes-practice.elapsed)):0;
    const familyMeal=Array.isArray(familyMealSamples)?captureFamilyMeal(root,id,actor,root.minutes-minutes):null;
    tick(actor,minutes,root.world);
    collectFamilyMeal(familyMealSamples,familyMeal,minutes);
    if(cookingMinutes>0){
      actor.skills=restoreSkillProgress(actor.skills,HOBBY_SKILLS);
      const cap=HOBBY_SKILLS.skills[COOKING_SKILL_ID].xpThresholds.at(-1);
      actor.skills.xpById[COOKING_SKILL_ID]=Math.min(cap,Math.round(((actor.skills.xpById[COOKING_SKILL_ID]||0)+scaleSkillXP(cookingMinutes*1.05))*1e6)/1e6);
    }
    if(recipe&&stage==='storing'&&practice.phase==='using'&&practice.elapsed>=6&&!actor.action){
      const level=currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
      const finish=practice.id==='grill'?finishGrillRecipe:finishKitchenRecipe;
      if(finish(root.kitchen,recipe.id,level)){
        actor.event='Убрал «'+recipe.label+'» в холодильник';
        const plan=prepareDining(root,id,{type:'object',actionId:'dining',autoTable:true,recipeId:recipe.id});
        if(!practice.automatic&&plan&&!pendingActions(root.actionQueues,id).length&&shouldEatFreshKitchenMeal(actor.needs.hunger,true))
          startPlannedObject(root,id,plan,false);
      }
    }
    if(practice?.id==='dining'&&practice.phase==='using'&&practice.diningStage==='eating'&&practice.portionTaken&&!actor.action)recordDirtyDish(root.kitchen);
    if(practice?.id==='garden'&&practice.phase==='using'&&!actor.action&&
      practice.elapsed>=GARDEN_DURATION[practice.gardenActionId]&&
      distance(actor.position,practice.gardenGoal)<=.4&&
      settleGardenAction(root,id,practice.targetInstanceId,practice.gardenActionId)){
      completeGardenExperience(root,id,practice.targetInstanceId,practice.gardenActionId);
      const award=creditGardenPractice(restoreSkillProgress(actor.skills,HOBBY_SKILLS),HOBBY_SKILLS,practice.gardenActionId,{automatic:practice.automatic});
      if(award){actor.skills=award.progress;if(award.gained>0)actor.event+=' · садоводство +'+award.gained+' XP';}
    }
    if(practice?.id==='wash')settlePhysicalDishWash(root,actor,practice,ACTIONS.wash);
    settleObjectUseStep({world:root.world,actor,before:objectUse});
    if(actor.action?.id==='hobby'&&actor.action.phase==='walking'&&readingStage(actor.action)===stageBefore){
      const progressed=advanceReadingJourney(actor.action,minutes);
      if(progressed.done){
        const shelf=furnitureActionApproach(root.world,'hobby',actor.action.targetInstanceId);
        if(shelf&&distance(actor.position,shelf)<=.35)
          recordCompletedHobby(actor,id,actor.action,actor.activitySession,root.minutes);
        actor.action=null;actor.activitySession=null;actor.event='Книга возвращена в шкаф';
      }
    }
    if(readyMusic&&!actor.action)
      recordCompletedHobby(actor,id,practice,readyMusic,root.minutes);
    if(readyPractice&&!actor.action&&actor.activitySession===readyPractice){
      if(practice.paintMode==='practice'){
        recordCompletedHobby(actor,id,practice,readyPractice,root.minutes,(tag,stamp)=>recordStoryDrawing(root,id,tag,stamp));
        actor.event='Практика живописи завершена';
        recordTaskOutcome(root,id,'paint',readyPractice.sessionId);
      }else{
        const result=projectArtCompletion(root,id);
        if(result.ok&&result.work){
          root.artMarket=result.artMarket;actor.createdWorks=result.works;
          recordAspirationArtwork(root,id,result.work);recordBiographyArtwork(root,id,result.work);
          recordTaskOutcome(root,id,'paint',readyPractice.sessionId);
          actor.event='Готова картина «'+HOBBY_CONTENT.entries[result.work.contentId].label+'»';
        }else{
          const cancelled=projectArtCancellation(root,id,readyPractice.sessionId);
          if(cancelled.ok)root.artMarket=cancelled.artMarket;
          actor.event='Картина не завершена';
        }
      }
    }
    if(!actor.action||!['music','hobby','paint'].includes(actor.action.id))actor.activitySession=null;
    settleTaskLeisure(root,id,actor,leisure);
    if(manualSpeech&&!actor.action&&practice.elapsed>=MIRROR_SPEECH_DURATION&&
      actor.event===mirrorActionLabel(practice)+' — готово'){
      // The exact reserved mirror and physical position were checked above.
      actor.skills=restoreSkillProgress(actor.skills,HOBBY_SKILLS);
      const cap=HOBBY_SKILLS.skills.charisma.xpThresholds.at(-1);
      const previous=actor.skills.xpById.charisma||0;
      const next=Math.min(cap,previous+scaleSkillXP(MIRROR_SPEECH_XP));
      actor.skills.xpById.charisma=next;
      actor.event='Речь отрепетирована · харизма +'+(next-previous)+' XP';
      recordTaskOutcome(root,id,'speech','speech:'+practice.targetInstanceId+':'+Math.round(root.minutes*1e6));
    }
    actor.minutes=root.minutes;
  }
  // Dispatch manual heads before considering a new autonomous action.
  // Both paths recheck reservation/physical A* access at actual start.
  dispatchAdditionalResidentQueues(root);
  if(spatialContext(root))dispatchNativeTravel(root);
  for(const id of nativeSoloIds(root))
    startAdditionalResidentAutonomy(root,id,mealSequence,optionalOrder);
}

/** Independent-household qualification now covers native manual cooking,
 * dining and washing in addition to movement and ordinary self-care.
 * Career, basic care autonomy and ordinary addressed talk/argue require
 * explicit opt-in. Optional leisure, complex dialogue and other settlement remain excluded. */
const INDEPENDENT_SOLO_ACTIONS=new Set(['bed','fridge','shower','toilet','prep','wash','cook','dining']);
const INDEPENDENT_CARE_ACTIONS=new Set([...INDEPENDENT_SOLO_ACTIONS,'sofa','mirror']);
const independentAutonomyRoots=new WeakSet();
function independentSoloCommand(root,command){
 if(isIndependentIntegratedHousehold(root))return ['move','object','activity','pool','garden','outdoor','grill'].includes(command?.type);
 return command?.type==='move'||command?.type==='object'&&
  (independentAutonomyRoots.has(root)?INDEPENDENT_CARE_ACTIONS:INDEPENDENT_SOLO_ACTIONS).has(command.actionId)&&command.showerSinging!==true&&command.mirrorPractice!==true;
}
export function setIndependentCareAutonomy(root,enabled){
 if(!isIndependentSoloHousehold(root)||typeof enabled!=='boolean')throw new TypeError('Expected independent care qualification');
 if(!isIndependentIntegratedHousehold(root)&&root.familyPlans?.plans?.length)throw new TypeError('Independent care requires quiescent family plans');
 independentAutonomyRoots.add(root);root.autonomy.enabled=enabled;return true;
}
const independentCareerRoots=new WeakSet();
/** Explicit opt-in; untouched independent manual fixtures keep their original
 * bounded behavior. No discarded meaningful owner rows or invented actors. */
export function enableIndependentCareerRuntime(root){
 if(!isIndependentSoloHousehold(root))throw new TypeError('Expected independent career qualification');
 if(independentCareerRoots.has(root))return independentCareerScopeMatches(root);
 const career=bindIndependentCareerScope(root);
 const recruitment=restoreRecruitmentSystem(root.recruitmentSystem,career,root.minutes);
 root.careerSystem=career;root.recruitmentSystem=recruitment;
 independentCareerRoots.add(root);
 return true;
}
/** Integrate native subsystems on a branded, already validated owner layout.
 * This is still an isolated candidate: not a saved-game migration or browser activation. */
export function enableIndependentIntegratedRuntime(root,{autonomy=false}={}){
 if(!isIndependentSoloHousehold(root)||typeof autonomy!=='boolean'||root.socialAction||root.additionalSocial||root.phoneCalls?.active||!nativeSoloIds(root).every(id=>root.socialGraph?.persons?.includes(id)))throw new TypeError('Independent integration requires canonical local graph and quiescent sessions');
 enableIndependentCareerRuntime(root);
 markIndependentIntegratedHousehold(root);
 enableIndependentAddressedSocial(root);
 setIndependentCareAutonomy(root,autonomy);
 return true;
}
/** Shared game controls, never a personal root alias. Active actors mirror
 * the control flags immediately (including a paused save before the next
 * frame); inactive clocks, intentions and needs are not rewritten. */
export function setIndependentHouseholdControls(root,controls){
 if(!isIndependentIntegratedHousehold(root)||!controls||typeof controls!=='object'||
   Object.keys(controls).some(k=>!['paused','speed','autonomy'].includes(k))||
   (Object.hasOwn(controls,'paused')&&typeof controls.paused!=='boolean')||
   (Object.hasOwn(controls,'speed')&&(!Number.isFinite(controls.speed)||controls.speed<=0))||
   (Object.hasOwn(controls,'autonomy')&&typeof controls.autonomy!=='boolean'))return false;
 if(Object.hasOwn(controls,'paused'))root.paused=controls.paused;
 if(Object.hasOwn(controls,'speed'))root.speed=controls.speed;
 if(Object.hasOwn(controls,'autonomy'))setIndependentCareAutonomy(root,controls.autonomy);
 for(const id of nativeSoloIds(root)){
  const a=savedAdditionalActor(root,id);
  a.paused=root.paused;a.speed=root.speed;a.autonomy.enabled=root.autonomy.enabled;
  if(controls.autonomy===false&&a.action?.automatic){
   if(a.action.id==='swim'){if(!a.action.exitRequested)requestPoolExit(root,id,'autonomy-disabled');}
   else cancelAdditionalResidentAction(root,id);
  }
 }
 if(controls.autonomy===false&&root.additionalSocial?.automatic)cancelAddressedSocial(root);
 return true;
}
function* independentHouseholdPhases(root,minutes,eventSink=null,ownerToken=undefined,protectCareer=false,waitHost=null){
 prepareHouseholdEffectStep(root,ownerToken);
 if(!isIndependentSoloHousehold(root))throw new TypeError('Expected independent solo qualification');
 if(eventSink!==null&&!Array.isArray(eventSink))throw new TypeError('Invalid independent event sink');
 if(root.paused||dialogueNeedsDecision(root)||!Number.isFinite(minutes)||minutes<=0)return false;
 const ids=nativeSoloIds(root),q=root.actionQueues,career=independentCareerRoots.has(root),spatial=spatialContext(root);
 if(spatial&&!validateSpatialRuntime(root))throw new Error('Unsupported spatial household state');
 if(career&&!independentCareerScopeMatches(root))throw new Error('Unsupported independent career scope');
 const social=independentSocialEnabled(root),autonomy=independentAutonomyRoots.has(root),integrated=isIndependentIntegratedHousehold(root);
 if(root.autonomy.enabled&&!autonomy||root.socialAction||!independentSocialStateSupported(root)||!integrated&&root.phoneCalls?.active||
    !integrated&&(social||autonomy)&&root.familyPlans?.plans?.length||
    !ids.length||ids.length>4||!ids.includes(root.selectedSim)||
    !Number.isFinite(root.minutes)||root.minutes+minutes>10000000||
    !q||Object.keys(q.byResident||{}).length!==ids.length||
    Object.keys(q.blockedByResident||{}).length!==ids.length||
    ids.some(id=>{
     const a=savedAdditionalActor(root,id),action=a?.action;
     return !a||!Array.isArray(q.byResident[id])||!Array.isArray(q.blockedByResident[id])||
       [...q.byResident[id],...q.blockedByResident[id]].some(cmd=>!(spatial&&cmd.type==='travel')&&!independentSoloCommand(root,cmd)&&!(social&&independentSocialCommand(cmd,root)&&ids.includes(cmd.targetId)&&cmd.targetId!==id))||
       (!career&&root.careerSystem?.byResident?.[id]?.currentShift)||
       (action&&(integrated?!(spatial&&action.id==='travel')&&!validAdditionalAction(action):action.automatic&&!autonomy||action.id!=='move'&&!(autonomy?INDEPENDENT_CARE_ACTIONS:INDEPENDENT_SOLO_ACTIONS).has(action.id)));
    }))throw new Error('Unsupported independent solo qualification state');
 if(social&&!stepPartnerWaits(root,waitHost))return null;
 // The same native shared clock phases used by v1; they run once for
 // the dwelling, never once per resident. Legacy production phase order
 // around the additional-resident executor is unchanged.
 const before=root.minutes;
 const biography=integrated?biographySkillBefore(root,HOBBY_SKILLS,currentSkillLevel):null;
 const meals=integrated?[]:null;
 const watching=integrated?Object.fromEntries(ids.map(id=>{
   const a=savedAdditionalActor(root,id),act=a?.action,goal=act?.id==='tv'&&furnitureActionApproach(root.world,act.watchSeatInstanceId?'sofa':'tv',act.watchSeatInstanceId||act.targetInstanceId);
   return [id,goal&&act.phase==='using'&&!act.tvTalk&&peerPresent(root,id)&&distance(a.position,goal)<=.4?Math.max(0,ACTIONS.tv.duration-act.elapsed):0];
 })):null;
 const events=[];
 if(career){
  events.push(...(protectCareer?beginProtectedHouseholdCareerTime:beginHouseholdCareerTime)(root,before,before+minutes));
 }
 beginHouseholdStockTime(root);
 yield {phase:'clock',before,after:before+minutes};
 settleHouseholdStockTime(root,ownerToken);
 settleHouseholdGardenTime(root);
 tickAdditionalResidents(root,minutes,autonomy?residentMealSequence:null,null,meals);
 if(social){dispatchAddressedSocial(root);tickAddressedSocial(root,minutes);}
 if(integrated){
   settleFamilyMeals(root,meals,before,root.minutes);
   reconcileFamilySocial(root);
   events.push(...progressPhoneCalls(root,root.minutes));
   yield {phase:'sports',before,minutes,watching,ids};
   refreshGardenWishes(root);
   if(gameDayIndex(before)!==gameDayIndex(root.minutes)){
    syncRecurringTasks(root);
    root.gardenRoutine=restoreGardenRoutineForHousehold(root,root.gardenRoutine);
    root.poolAutoRoutine=restorePoolRoutineForHousehold(root,root.poolAutoRoutine);
   }
   recordBiographySkills(root,biography,HOBBY_SKILLS,currentSkillLevel);
   if(root.autonomy.enabled&&!root.additionalSocial&&!startFamilyAddressedSocial(root))startDiscretionaryAddressedSocial(root);
 }
 if(social&&!waitHost)stepPartnerWaits(root);
 if(career)applyWorkMoodContext(root,{additional:true});
 events.push(...settleHouseholdBillTime(root,before));
 if(eventSink)eventSink.push(...events);
 return true;
}

// Same phase boundary proven by P1; the ordinary driver still advances its
// own native clock and league at the original points, in the original order.
export function tickIndependentSoloHousehold(root,minutes,eventSink=null,ownerToken=undefined,waitHost=null){
 const phases=independentHouseholdPhases(root,minutes,eventSink,ownerToken,false,waitHost);
 let result=phases.next();
 if(result.done)return result.value;
 if(result.value.phase!=='clock')throw Error('native-clock-phase');
 root.minutes+=minutes;
 result=phases.next();
 if(!result.done){
  const sample=result.value;
  if(sample.phase!=='sports')throw Error('native-sports-phase');
  settleHouseholdSportsTime(root,sample.before,sample.minutes,sample.watching,sample.ids);
  result=phases.next();
 }
 if(!result.done)throw Error('native-incomplete-phase');
 return result.value;
}

/** B2c.9 narrow detached compact phase driver. A qualified native compact
 * world is required. The caller supplies the common clock/league derived
 * from the controlled native phase, not an independent time progression.
 * No tagged/untagged delivery or monetary effects are admitted here.
 * No storage/lease or live city root is granted by this local adapter. */
export function tickDetachedCompactCareAtClock(root,geometry,after,sportsWorld,eventSink){
 return tickDetachedCompactCareAtClockImpl(root,geometry,after,sportsWorld,eventSink,false);
}
// B2c.17: explicit detached qualification of exactly one native step
// crossing a day boundary. The installed same-day path is unchanged.
export function tickDetachedCompactCareDayRolloverAtClock(root,geometry,after,sportsWorld,eventSink){
 return tickDetachedCompactCareAtClockImpl(root,geometry,after,sportsWorld,eventSink,true);
}
function requireCarePhase(root,geometry,after,sportsWorld,eventSink,rollover){
 const ids=nativeSoloIds(root),q=root.actionQueues,id=ids[0],actor=savedAdditionalActor(root,id);
 if(!isIndependentIntegratedHousehold(root)||spatialContext(root)||!compactNativeLotView(geometry,root.world)||
    ids.length!==1||!actor||root.paused||root.autonomy.enabled||
    after!==root.minutes+.3||gameDayIndex(root.minutes)+(rollover?1:0)!==gameDayIndex(after)||
    root.careerSystem?.byResident?.[id]!==null||root.recruitmentSystem?.byResident?.[id]||
    root.socialAction||root.additionalSocial||root.phoneCalls?.active||root.sportsSharedWatch?.active||
    root.familyPlans?.mealTracks?.length||q?.byResident?.[id]?.length||q?.blockedByResident?.[id]?.length||
    actor.activitySession||actor.action&&(actor.action.automatic||!['sofa','shower','toilet'].includes(actor.action.id))||
    !Array.isArray(root.homeMarket?.orders)||root.homeMarket.orders.length||
    !Array.isArray(root.kitchen?.deliveries)||root.kitchen.deliveries.length||
    !Array.isArray(root.kitchen?.pantryDeliveries)||root.kitchen.pantryDeliveries.length||
    !sportsWorld||!Array.isArray(eventSink))throw Error('city3-compact-step-scope');
}
function tickDetachedCompactCareAtClockImpl(root,geometry,after,sportsWorld,eventSink,rollover){
 requireCarePhase(root,geometry,after,sportsWorld,eventSink,rollover);
 return runDetachedCompactPhases(root,after,sportsWorld,eventSink,false);
}
/** Separate ordinary two-adult phase; the existing single-care/career
 * admission remains unchanged. The caller supplies a common clock/league;
 * this adapter never advances the league or grants City3/write authority. */
export function tickDetachedCompactOrdinarySocialAtClock(root,geometry,after,sportsWorld,eventSink){
 return tickCompactSocial(root,geometry,after,sportsWorld,eventSink,false);
}
export function tickDetachedCompactOrdinarySocialDayRolloverAtClock(root,geometry,after,sportsWorld,eventSink){
 return tickCompactSocial(root,geometry,after,sportsWorld,eventSink,true);
}
function requireSocialPhase(root,geometry,after,sportsWorld,eventSink,rollover){
 if(!isIndependentIntegratedHousehold(root)||spatialContext(root)||!compactNativeLotView(geometry,root.world)||
  root.paused||root.autonomy.enabled||after!==root.minutes+.3||
  gameDayIndex(root.minutes)+(rollover?1:0)!==gameDayIndex(after)||!sportsWorld||!Array.isArray(eventSink)||
  Object.keys(root.world.outdoors?.gardens??{}).length!==0||
  !compactOrdinarySocialScope(snapshotIndependentHousehold(root)))throw Error('city3-compact-social-step-scope');
}
function tickCompactSocial(root,geometry,after,sportsWorld,eventSink,rollover){
 requireSocialPhase(root,geometry,after,sportsWorld,eventSink,rollover);
 return runDetachedCompactPhases(root,after,sportsWorld,eventSink,false);
}
/** Closed career-only phase. The City3 caller binds its actual owner;
 * this function grants no city/session/write authority. */
export function tickDetachedCompactCareerAtClock(root,geometry,after,sportsWorld,eventSink){
 return tickDetachedCompactCareerAtClockImpl(root,geometry,after,sportsWorld,eventSink,false);
}
export function tickDetachedCompactCareerDayRolloverAtClock(root,geometry,after,sportsWorld,eventSink){
 return tickDetachedCompactCareerAtClockImpl(root,geometry,after,sportsWorld,eventSink,true);
}
function requireCareerPhase(root,geometry,after,sportsWorld,eventSink,rollover){
 const ids=nativeSoloIds(root),id=ids[0],actor=savedAdditionalActor(root,id),q=root.actionQueues;
 if(!isIndependentIntegratedHousehold(root)||spatialContext(root)||!compactNativeLotView(geometry,root.world)||
  ids.length!==1||!actor||actor.action||actor.activitySession||root.paused||root.autonomy.enabled||
  after!==root.minutes+.3||gameDayIndex(root.minutes)+(rollover?1:0)!==gameDayIndex(after)||
  !root.careerSystem?.byResident?.[id]||root.recruitmentSystem?.byResident?.[id]||
  root.socialAction||root.additionalSocial||root.phoneCalls?.active||root.sportsSharedWatch?.active||
  root.familyPlans?.mealTracks?.length||q?.byResident?.[id]?.length||q?.blockedByResident?.[id]?.length||
  root.homeMarket?.orders?.length!==0||root.kitchen?.deliveries?.length!==0||root.kitchen?.pantryDeliveries?.length!==0||
  !sportsWorld||!Array.isArray(eventSink))throw Error('city3-compact-career-scope');
}
function tickDetachedCompactCareerAtClockImpl(root,geometry,after,sportsWorld,eventSink,rollover){
 requireCareerPhase(root,geometry,after,sportsWorld,eventSink,rollover);
 return runDetachedCompactPhases(root,after,sportsWorld,eventSink,true);
}
// Read-only scope check on a strictly restored compact root. It does not
// reserve a queue, start the phase generator or consume the league.
export function checkCompactOwnerPhase(root,geometry,after,domain){
 if(dialogueNeedsDecision(root)||!independentCareerScopeMatches(root)||after>10000000)
  throw Error('city3-compact-phase-ineligible');
 const args=[root,geometry,after,root.sportsWorld,[],false];
 if(domain==='care')requireCarePhase(...args);
 else if(domain==='social')requireSocialPhase(...args);
 else if(domain==='career'&&protectedCareerStepAllowed(root,root.minutes,after))requireCareerPhase(...args);
 else throw Error('city3-compact-phase-ineligible');
 return true;
}
function runDetachedCompactPhases(root,after,sportsWorld,eventSink,protectCareer){
 const phases=independentHouseholdPhases(root,.3,eventSink,undefined,protectCareer);
 const clock=phases.next();
 if(clock.done||clock.value.phase!=='clock'||clock.value.after!==after)throw Error('city3-compact-step-clock');
 root.minutes=after;
 const sport=phases.next();
 if(sport.done||sport.value.phase!=='sports'||Object.values(sport.value.watching).some(v=>v!==0))
  throw Error('city3-compact-step-sports');
 // No second league invocation. These narrow cohorts have no TV watchers, so they
 // consume the canonical league image without an additional fan effect.
 root.sportsWorld=JSON.parse(JSON.stringify(sportsWorld));
 const done=phases.next();
 if(!done.done||done.value!==true)throw Error('city3-compact-step-incomplete');
 return true;
}

/** Narrow live migration admission: validate actual native movement and basic
 * care reservations without restarting progress or manufacturing an actor.
 * The detached bootstrap has already bound the integrated runtime. Complex
 * activities, work, swimming and legacy object timelines are separate gates. */
export function validateIndependentLiveActions(root){
 if(!isIndependentIntegratedHousehold(root))return false;
 const ids=nativeSoloIds(root);
 for(const id of ids){
  const actor=savedAdditionalActor(root,id),action=actor?.action;
  if(!actor||actor.activitySession||!isWalkable(actor.position.x,actor.position.z,root.world)||
     !residentCollisionFree(root,id,actor.position))return false;
  if(!action)continue;
  if(!validAdditionalAction(action)||action.automatic||
     (action.id!=='move'&&(!extraPattern.test(id)||!['bed','fridge','shower','toilet','sofa'].includes(action.id))))return false;
  const goal=actionGoal(root,action);
  if(!goal||!findPath(actor.position,goal,root.world))return false;
  if(action.id!=='move'&&(!furnitureFree(root,id,action.id,action.targetInstanceId,action.bedSlot||null)||
      action.phase==='using'&&distance(actor.position,goal)>.15))return false;
 }
 return true;
}

// Exact JSON comparison of native normalized activity sessions, ignoring
// object insertion order but never dropping unknown fields or XP watermarks.
const checkpointEqual=(a,b)=>a===b||Boolean(a&&b&&typeof a==='object'&&typeof b==='object'&&
 Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&
 Object.keys(a).every(k=>Object.hasOwn(b,k)&&checkpointEqual(a[k],b[k])));
function checkpointHobby(root,id,actor,a){
 const fields=['id','phase','elapsed','automatic','activityId','contentId','targetInstanceId'];
 const byKind={hobby:['inventoryItemId','readingSeatInstanceId','readingStage','readingStepElapsed'],
  music:['musicSpot'],paint:['paintMode','paintExpectedPrice']};
 if(!byKind[a.id]||Object.keys(a).some(k=>![...fields,...byKind[a.id]].includes(k)))return false;
 const s=a.id==='hobby'?readingSession(root,id,actor):a.id==='music'?musicSession(root,id,actor):practiceSession(root,id,actor);
 if(!s||!checkpointEqual(s,actor.activitySession)||!furnitureFree(root,id,a.id,a.targetInstanceId))return false;
 if(a.id==='music'&&(Object.keys(a.musicSpot).length!==2||s.awardedMinutes!==0))return false;
 if(a.id==='paint'&&a.paintMode!=='practice'){
  const paid=root.artMarket?.byResident?.[id]?.active;
  const receipt=root.financialHistory?.entries?.find(e=>e.id==='materials:'+s.sessionId);
  if(!paid||paid.sessionId!==s.sessionId||paid.mode!==a.paintMode||paid.contentId!==a.contentId||
     !receipt||receipt.kind!=='purchase'||receipt.sourceId!=='painting.materials'||
     receipt.actorId!==id||receipt.atGameMinute!==paid.startedAt||
     receipt.delta!==-ART_MARKET_PILOT.materials||
     actor.createdWorks?.some(w=>w.id==='work:'+s.sessionId))return false;
 }
 return true;
}
function checkpointKitchen(root,id,actor,a){
 const fields=['id','phase','elapsed','automatic','targetInstanceId'];
 if(a.id==='dining'){
  fields.push('diningSeatInstanceId','diningStage','selectedRecipeId','portionTaken','cookedRecipeId','cookedQuality');
  if(!diningSourceValid(root,id,a))return false;
  const eating=a.diningStage==='eating';
  if(a.portionTaken===true){
   if(!eating||!Object.hasOwn(a,'cookedRecipeId')||
      a.selectedRecipeId&&a.cookedRecipeId!==a.selectedRecipeId||
      a.cookedRecipeId!==null&&!kitchenRecipe(a.cookedRecipeId)||
      Object.hasOwn(a,'cookedQuality')&&(!a.cookedRecipeId||a.cookedQuality==='normal'||kitchenQualityId(a.cookedRecipeId,a.cookedQuality)!==a.cookedQuality))return false;
  }else if(Object.hasOwn(a,'portionTaken')||Object.hasOwn(a,'cookedRecipeId')||Object.hasOwn(a,'cookedQuality')||eating&&a.elapsed>0)return false;
  const budget=a.diningStage==='taking'?DINING_TAKE_MINUTES:ACTIONS.dining.duration;
  return Object.keys(a).every(k=>fields.includes(k))&&(a.phase==='walking'?a.elapsed===0:a.elapsed<budget);
 }
 fields.push('recipeId',...(a.id==='cook'?['prepInstanceId','cookStage']:['grillStage']));
 if(!foodSourceValid(root,id,actor,a)||Object.keys(a).some(k=>!fields.includes(k)))return false;
 const stage=a.id==='cook'?a.cookStage:a.grillStage;
 const recipe=a.id==='cook'?kitchenRecipe(a.recipeId):grillRecipe(a.recipeId);
 const budget=stage==='taking'?5:stage==='preparing'?8:stage==='cooking'?recipe?.cookMinutes:stage==='storing'?6:0;
 return a.phase==='walking'?a.elapsed===0:budget>0&&a.elapsed<budget;
}
/** Native independent checkpoint, not legacy action conversion. All identities
 * already use this executor. Preserve actual hobby phase, credited-minute and
 * kitchen portion watermarks; never start a second purchase or grant food. */
export function validateIndependentCheckpointActions(root){
 if(!isIndependentIntegratedHousehold(root))return false;
 const spatial=spatialContext(root);
 if(spatial&&!validateSpatialRuntime(root,{physical:true}))return false;
 for(const id of nativeSoloIds(root)){
  const actor=savedAdditionalActor(root,id),a=actor?.action;
  if(spatial&&actor&&(!residentAtHome(root,id)||a?.id==='travel')){
   if(residentAtHome(root,id)&&!residentCollisionFree(root,id,actor.position))return false;
   continue;
  }
  if(!actor||!isWalkable(actor.position.x,actor.position.z,root.world))return false;
  if(a?.id==='swim'){
   if(!validAdditionalAction(a)||a.automatic&&!root.autonomy.enabled&&!a.exitRequested||
     !validateCheckpointPoolSwim(root,id))return false;
   continue;
  }
  if(!residentCollisionFree(root,id,actor.position))return false;
  if(!a){if(actor.activitySession!=null)return false;continue;}
  if(!validAdditionalAction(a)||a.automatic&&!root.autonomy.enabled)return false;
  const goal=actionGoal(root,a);
  if(!goal||!findPath(actor.position,goal,root.world))return false;
  if(['hobby','music','paint'].includes(a.id)){
   if(!checkpointHobby(root,id,actor,a))return false;
   continue;
  }
  if(actor.activitySession!=null)return false;
  if(['dining','cook','grill'].includes(a.id)){
   if(!checkpointKitchen(root,id,actor,a)||a.phase==='using'&&distance(actor.position,goal)>.4)return false;
   continue;
  }
  if(a.id==='garden'||a.id==='bench'){
   const fields=['id','phase','elapsed','automatic','targetInstanceId',...(a.id==='garden'?['gardenActionId','gardenGoal','gardenPlantedAt']:[])];
   if(Object.keys(a).some(k=>!fields.includes(k))||
     !furnitureFree(root,id,a.id,a.targetInstanceId)||
     a.phase==='walking'&&a.elapsed!==0||a.phase==='using'&&distance(actor.position,goal)>.4)return false;
   if(a.id==='garden'){
    const target=gardenApproach(root.world,a.targetInstanceId,a.gardenGoal)?.goal;
    if(!target||Object.keys(a.gardenGoal).length!==2||distance(target,a.gardenGoal)>.05||
       root.world.outdoors.gardens[a.targetInstanceId]?.plantedAt!==a.gardenPlantedAt||
       !gardenActionAllowed(root,id,a.targetInstanceId,a.gardenActionId,{ignoreReservation:true}))return false;
   }
   continue;
  }
  const fields=['id','phase','elapsed','automatic'];
  if(a.id==='move'){
   if(a.elapsed!==0||Object.keys(a).some(k=>![...fields,'goal'].includes(k))||
      Object.keys(a.goal).length!==2)return false;
   continue;
  }
  if(!['bed','fridge','shower','toilet','sofa','seat','prep','dresser','wardrobe','wash','lamp','mirror','tv'].includes(a.id))return false;
  fields.push('targetInstanceId');
  if(a.id==='bed')fields.push('bedSlot','manualSleepMinimum');
  if(a.id==='shower'||a.id==='toilet')fields.push('shortSelfCare');
  if(a.id==='shower')fields.push('showerSinging');
  if(a.id==='mirror')fields.push('mirrorPractice');
  if(a.id==='sofa'||a.id==='tv')fields.push('manualFullLeisure');
  if(a.id==='tv'){
   fields.push('watchSeatInstanceId');
   if(a.watchSeatInstanceId&&(!tvSofaView(root.world,a.watchSeatInstanceId,a.targetInstanceId)||
     !furnitureFree(root,id,'sofa',a.watchSeatInstanceId)))return false;
  }
  if((Object.hasOwn(a,'showerSinging')&&(a.showerSinging!==true||a.automatic))||
    (Object.hasOwn(a,'mirrorPractice')&&a.mirrorPractice!==true))return false;
  if(Object.keys(a).some(k=>!fields.includes(k))||
    ['manualSleepMinimum','shortSelfCare','manualFullLeisure'].some(k=>Object.hasOwn(a,k)&&(a[k]!==true||a.automatic||a.phase!=='using'))||
    a.phase==='walking'&&a.elapsed!==0||a.phase==='using'&&a.elapsed>=actionDuration(a)||
    !resolveActionFurniture(root.world,a.id,a.targetInstanceId)||
    !furnitureFree(root,id,a.id,a.targetInstanceId,a.bedSlot||null)||
    a.phase==='using'&&distance(actor.position,goal)>.4||
    a.id==='wash'&&!(root.kitchen.dirtyDishes>0))return false;
 }
 return true;
}
