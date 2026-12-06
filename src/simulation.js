/** Pure game rules: no PlayCanvas or browser imports. */
import { createMind, restoreMind, refreshMind, rememberAction, psychologyScore } from './psychology.js';
import {DEMO_PROFILES,restoreProfile} from './trait-catalog.js';
import {voluntaryMoodEfficiency} from './mood-action-policy.js';
import {SOCIAL_NEED_INITIAL,SOCIAL_NEED_LEGACY_DEFAULT,socialNeedDecayRate} from './social-need.js';
import {validBedSlot,BED_SLOTS} from './bed-layout.js';
import {FRIDGE_EAT_START,FRIDGE_LAYOUT,DINING_TAKE_MINUTES} from './fridge-interaction.js';
import {SHOWER_LAYOUT,SHOWER_WASH_START,SHOWER_WASH_END} from './shower-interaction.js';
import {TOILET_LAYOUT,TOILET_RELIEF_START,TOILET_RELIEF_END} from './toilet-interaction.js';
import {validFurnitureInstanceId} from './furniture-catalog.js';
import {validOutdoorId} from './outdoor-catalog.js';
import {NEED_DECAY_PER_MINUTE,SLEEP_MIN_MINUTES,SLEEP_MAX_MINUTES,SLEEP_WAKE_ENERGY,
  SLEEP_RECOVERY_PER_MINUTE,sleepBedProfile,adaptiveSleepRate,
  SELF_CARE_WISH_MAX_NEED,SELF_CARE_REPEAT_COOLDOWN_MINUTES} from './need-balance.js';
import {insideLot} from './lot-surface.js';
import {sanitizeSwimAction} from './pool-swim-runtime.js';
import {GARDEN_ACTIONS,GARDEN_DURATION} from './gardening.js';
import {TV_APPROACH,TV_WATCH_DURATION} from './tv-interaction.js';
import {HOBBY_ACTIVITIES,HOBBY_SKILLS,MUSIC_SKILL_ID} from './hobby-reading.js';
import {scaleSkillXP,restoreSkillProgress} from './skills-engine.js';
import {MIRROR_SPEECH_DURATION} from './furniture-interactions.js';
import {kitchenRecipe,kitchenQualityId,kitchenServingMultiplier,mealEnjoyment} from './kitchen.js';
import {grillRecipe} from './grill-catalog.js';
import {validReadingJourneyAction,finishReadingMinutes} from './reading-journey.js';
import {getActivityDefinition} from './activity-registry.js';
import {preferenceAffinity} from './trait-catalog.js';
export const PHYSICAL_NEEDS = Object.freeze(['hunger','energy','hygiene','fun','bladder']);
export const NEEDS = Object.freeze([...PHYSICAL_NEEDS,'social']);
export const ACTIONS = Object.freeze({
  swim: {label:'Плавать в бассейне',need:'fun',duration:45,
    benefitPerMinute:0,location:[0,0]},
  bed: { label: 'Поспать', need: 'energy', duration: SLEEP_MAX_MINUTES, benefitPerMinute: SLEEP_RECOVERY_PER_MINUTE, location: [BED_SLOTS.right.approach.x,BED_SLOTS.right.approach.z] },
  fridge: { label: 'Быстро перекусить', need: 'hunger', duration: 26, benefitPerMinute: 0.68, location: [FRIDGE_LAYOUT.approach.x, FRIDGE_LAYOUT.approach.z] },
  shower: { label: 'Принять душ', need: 'hygiene', duration: 32, benefitPerMinute: 1.27, location: [SHOWER_LAYOUT.approach.x,SHOWER_LAYOUT.approach.z] },
  sofa: { label: 'Отдохнуть', need: 'fun', duration: 42, benefitPerMinute: 1.16, location: [1.35, 0.52] },
  // F4D: sitting is a real physical activity, not an unearned skill or need bonus.
  seat: { label: 'Посидеть', need: 'fun', duration: 42, benefitPerMinute: 0, location: [0,-1.03] },
  // LOT-B3: real timed outdoors leisure, never a grant for merely owning furniture.
  garden: {label:'Уход за садом',need:'fun',duration:15,benefitPerMinute:0,location:[0,0]},
  bench: {label:'Отдохнуть на садовой скамейке',need:'fun',duration:42,
    benefitPerMinute:.74,location:[0,0]},
  // F4F: a real fridge-to-purchased-chair dining journey; hunger only during bites.
  dining: { label:'Пообедать за столом',need:'hunger',duration:31,
    benefitPerMinute:1.22,location:[0,-1.5] },
  // F4G: cooking never directly feeds or rewards skills in the generic tick.
  cook: {label:'Приготовить блюдо',need:'fun',duration:32,
    benefitPerMinute:0,location:[0,-1.08]},
  grill: {label:'Готовить на гриле',need:'fun',duration:50,
    benefitPerMinute:0,location:[0,0]},
  prep: {label:'Осмотреть рабочую поверхность',need:'fun',duration:12,
    benefitPerMinute:0,location:[0,-1.04]},
  wash: {label:'Вымыть посуду',need:'fun',duration:14,
    benefitPerMinute:0,location:[0,-1.05]},
  // F4E: actual nearby utility interactions, no fictional need/XP boosts.
  lamp: { label:'Переключить свет',need:'fun',duration:5,benefitPerMinute:0,location:[0,-.90] },
  mirror: { label:'Причесаться у зеркала',need:'fun',duration:17,benefitPerMinute:0,location:[0,-.88] },
  dresser: { label:'Осмотреть комод',need:'fun',duration:16,benefitPerMinute:0,location:[0,-1.06] },
  wardrobe: { label:'Разобрать гардероб',need:'fun',duration:22,benefitPerMinute:0,location:[0,-1.20] },
  tv: { label: 'Смотреть телевизор', need: 'fun', duration: TV_WATCH_DURATION,
    benefitPerMinute: 1.08, location: [TV_APPROACH.x,TV_APPROACH.z] },
  toilet: { label: 'Сходить в туалет', need: 'bladder', duration: 26,
    benefitPerMinute: 3.85, location: [TOILET_LAYOUT.approach.x,TOILET_LAYOUT.approach.z] },
  // One compatibility bridge for every future item-driven hobby: the true
  // activity, timing and effects are authored in the H0 activity registry.
  hobby: { label: 'Читать книгу', need: 'fun', duration: 36, benefitPerMinute: 1.05,
    location: [0,.92] },
  paint: { label:'Рисовать картину',need:'fun',duration:45,benefitPerMinute:.82,
    location:[0,-1.00] },
  music: { label: 'Слушать музыку', need: 'fun', duration: 35,
    benefitPerMinute: .94, location: [0,.84] }
});
// Keep consumption rates in one independent balance contract, not duplicated
// across simulation, social personality logic, the HUD or action handlers.
// PF-04/B: only a manual arrival selects the shortened physical care cycle.
// The saved flags are optional v1 data; old in-progress actions retain timing.
export const MANUAL_CARE_THRESHOLD=95;
export const MANUAL_SLEEP_MIN_MINUTES=30;
// PF-05: the mirror is one physical resource, with two distinct intents in v1.
export function mirrorActionLabel(action){
  return action?.id==='mirror'
    ?(action.mirrorPractice===true?'Репетировать речь':ACTIONS.mirror.label):null;
}
export const SHOWER_SINGING_XP_PER_MINUTE=.25;
export const SHOWER_SINGING_FUN=8;
export function showerActionLabel(action){
  return action?.id==='shower'&&action.showerSinging===true?'Петь в душе':null;
}
export function actionDuration(action){
  if(action?.id==='mirror'&&action.mirrorPractice===true)return MIRROR_SPEECH_DURATION;
  const definition=ACTIONS[action?.id];
  if(action?.automatic===false&&action.phase==='using'&&action.shortSelfCare===true){
    if(action.id==='shower')return 16;
    if(action.id==='toilet')return 18;
  }
  return definition?.duration??0;
}
export const BLADDER_LEGACY_DEFAULT=75;
export const SAVE_KEY = 'lifesim.room01.v1';
export const AUTONOMY_WAIT_SECONDS = 12; // Real active-time seconds; x3 never shortens the wait.
const clamp = value => Math.max(0, Math.min(100, value));

export function newGame(profile=DEMO_PROFILES.first) {
  const state = {
    version: 1, minutes: 8 * 60, speed: 1, paused: false,
    needs: { hunger: 82, energy: 85, hygiene: 80, fun: 76, social:SOCIAL_NEED_INITIAL, bladder:82 },
    position: { x: -0.25, z: 0.35 }, action: null, event: 'Свободное время',
    autonomy: { nextAt: 480, enabled: true },
    personality:restoreProfile(profile,DEMO_PROFILES.first),
    mind: createMind(480)
  };
  refreshMind(state);
  return state;
}

export function loadGame(data,profileFallback=DEMO_PROFILES.first) {
  if (!data || data.version !== 1 || !Number.isFinite(data.minutes) || !data.needs || !data.position) return newGame(profileFallback);
  const next = newGame(profileFallback);
  next.personality=restoreProfile(data.personality,profileFallback);
  next.minutes = Math.max(0, Math.min(data.minutes, 10000000));
  for (const key of NEEDS) if (Number.isFinite(data.needs[key])) next.needs[key] = clamp(data.needs[key]);
  // Missing field in a pre-M3 v1 save is neutral, never a fabricated
  // completed conversation, a reset of progress, or sudden isolation.
  if (!Number.isFinite(data.needs.social)) next.needs.social=SOCIAL_NEED_LEGACY_DEFAULT;
  // M4 is an optional v1 field; don't reset old progress or invent accidents.
  if (!Number.isFinite(data.needs.bladder)) next.needs.bladder=BLADDER_LEGACY_DEFAULT;
  if (Number.isFinite(data.position.x) && Number.isFinite(data.position.z)) {
    next.position.x = Math.max(-8.73, Math.min(22.73, data.position.x));
    next.position.z = Math.max(-11.73, Math.min(11.73, data.position.z));
  }
  if (Number.isFinite(data.autonomy?.nextAt)) next.autonomy.nextAt = Math.max(0, Math.min(data.autonomy.nextAt, 10000000));
  if (typeof data.autonomy?.enabled === 'boolean') next.autonomy.enabled = data.autonomy.enabled;
  restoreMind(data.mind, next);
  if(data.action?.id==='move'&&data.action.phase==='walking'&&
    data.action.automatic===false&&insideLot(data.action.goal?.x,data.action.goal?.z)){
    next.action={id:'move',phase:'walking',automatic:false,elapsed:0,
      goal:{x:data.action.goal.x,z:data.action.goal.z}};
  }else if (data.action && ACTIONS[data.action.id] && ['walking', 'using'].includes(data.action.phase) && (next.autonomy.enabled || !data.action.automatic)) {
    next.action = { id: data.action.id, phase: data.action.phase, elapsed: Math.max(0, Math.min(1000, Number(data.action.elapsed) || 0)), automatic: Boolean(data.action.automatic) };
    if(next.action.phase==='using'&&next.action.automatic===false){
      if(['shower','toilet'].includes(next.action.id)&&data.action.shortSelfCare===true&&
        next.action.elapsed<(next.action.id==='shower'?16:18))next.action.shortSelfCare=true;
      if(next.action.id==='bed'&&data.action.manualSleepMinimum===true)
        next.action.manualSleepMinimum=true;
      if(['sofa','tv'].includes(next.action.id)&&data.action.manualFullLeisure===true)
        next.action.manualFullLeisure=true;
    }
    if(data.action.id==='dining'){
      if(validFurnitureInstanceId(data.action.diningSeatInstanceId)&&
        ['toFridge','taking','toSeat','eating'].includes(data.action.diningStage)){
        next.action.diningSeatInstanceId=data.action.diningSeatInstanceId;
        next.action.diningStage=data.action.diningStage;
        if((next.action.phase==='using')!==['taking','eating'].includes(data.action.diningStage))
          next.action=null;
      }else next.action=null;
    }
    if(next.action&&data.action.id==='dining'&&kitchenRecipe(data.action.selectedRecipeId))
      next.action.selectedRecipeId=data.action.selectedRecipeId;
    if(next.action&&data.action.id==='dining'&&data.action.portionTaken===true&&
      (kitchenRecipe(data.action.cookedRecipeId)||
        (data.action.cookedRecipeId==null&&!data.action.selectedRecipeId))){
      // Preserve the single verified serving receipt, including legacy basic
      // table meals. Reload cannot consume a second portion or award free bites.
      next.action.portionTaken=true;
      if(kitchenRecipe(data.action.cookedRecipeId)){
        next.action.cookedRecipeId=data.action.cookedRecipeId;
        const quality=kitchenQualityId(data.action.cookedRecipeId,data.action.cookedQuality);
        if(quality!=='normal')next.action.cookedQuality=quality;
      }
    }
    // Kitchen journey is optional in the v1 save; malformed/stale state never
    // grants a dish, XP or phantom resources when restored.
    if(next.action&&data.action.id==='cook'){
      if(!kitchenRecipe(data.action.recipeId)||
        !validFurnitureInstanceId(data.action.prepInstanceId)||
        !['toFridge','taking','toPrep','preparing','toStove','cooking','toFridgeStore','storing']
          .includes(data.action.cookStage)||
        (data.action.phase==='using')!==
          ['taking','preparing','cooking','storing'].includes(data.action.cookStage))
        next.action=null;
      else{
        next.action.recipeId=data.action.recipeId;
        next.action.prepInstanceId=data.action.prepInstanceId;
        next.action.cookStage=data.action.cookStage;
      }
    }
    if(next.action&&data.action.id==='grill'){
      const stage=data.action.grillStage;
      if(!grillRecipe(data.action.recipeId)||
         !['cooking','toFridgeStore','storing'].includes(stage)||
         !((stage==='cooking'&&['walking','using'].includes(next.action.phase))||
           (stage==='toFridgeStore'&&next.action.phase==='walking')||
           (stage==='storing'&&next.action.phase==='using'))||
         !validOutdoorId(data.action.targetInstanceId))
        next.action=null;
      else{
        next.action.recipeId=data.action.recipeId;
        next.action.grillStage=stage;
      }
    }
    if(next.action&&data.action.id==='lamp'&&data.action.lampSwitched===true)
      next.action.lampSwitched=true;
    // Manual speech remains a verified physical mirror action in root v1.
    if(next.action&&data.action.id==='mirror'&&data.action.mirrorPractice===true){
      if(data.action.automatic===true||next.action.elapsed>=MIRROR_SPEECH_DURATION)
        next.action=null;
      else next.action.mirrorPractice=true;
    }
    if(data.action.id==='bed'&&validBedSlot(data.action.bedSlot))
      next.action.bedSlot=data.action.bedSlot;
    if(next.action&&data.action.id==='garden'){
      if(!validOutdoorId(data.action.targetInstanceId)||
         !GARDEN_ACTIONS.includes(data.action.gardenActionId)||
         !insideLot(data.action.gardenGoal?.x,data.action.gardenGoal?.z)||
         !Number.isFinite(data.action.elapsed)||
         data.action.elapsed<0||data.action.elapsed>=
           GARDEN_DURATION[data.action.gardenActionId])next.action=null;
      else{
        next.action.gardenActionId=data.action.gardenActionId;
        next.action.gardenGoal={x:data.action.gardenGoal.x,z:data.action.gardenGoal.z};
        if(Number.isFinite(data.action.gardenPlantedAt)&&
          data.action.gardenPlantedAt>=0&&data.action.gardenPlantedAt<=next.minutes)
          next.action.gardenPlantedAt=data.action.gardenPlantedAt;
      }
    }
    // A rejected action has no target: corrupt v1 mirror practice must not
    // crash household loading or revive its old object reservation.
    if(next.action&&(validFurnitureInstanceId(data.action.targetInstanceId)||
       (['bench','garden','grill'].includes(data.action.id)&&validOutdoorId(data.action.targetInstanceId))))
      next.action.targetInstanceId=data.action.targetInstanceId;
    if(['bench','garden','grill'].includes(data.action.id)&&!validOutdoorId(data.action.targetInstanceId))
      next.action=null;
    // Optional H1 activity metadata. Unknown activities are not restorable.
    if(['hobby','music','paint'].includes(data.action.id)){
      const activity=getActivityDefinition(HOBBY_ACTIVITIES,data.action.activityId);
      if(!activity||activity.source!=='item'||
         (data.action.id==='music')!==activity.requiredCapabilities.includes('music.playback')||
         (data.action.id==='paint')!==activity.requiredCapabilities.includes('art.paint'))next.action=null;
      else{
        next.action.activityId=activity.id;
        if(typeof data.action.contentId==='string')next.action.contentId=data.action.contentId;
        if(data.action.id==='hobby'&&
          typeof data.action.inventoryItemId==='string'&&
          /^[am][0-9]{1,8}$/.test(data.action.inventoryItemId))
          next.action.inventoryItemId=data.action.inventoryItemId;
      }
    }
    // H1n is additive to the old household-v1 activity. Legacy H1 saves
    // without these optional fields still finish their original standing read.
    if(next.action?.id==='hobby'&&(
      Object.hasOwn(data.action,'readingStage')||
      Object.hasOwn(data.action,'readingSeatInstanceId'))){
      next.action.readingStage=data.action.readingStage;
      next.action.readingSeatInstanceId=data.action.readingSeatInstanceId;
      next.action.readingStepElapsed=data.action.readingStepElapsed;
      if(!validReadingJourneyAction(next.action))next.action=null;
    }
    // Optional F3b reservation. Older v1 TV saves remain standing.
    if(data.action.id==='tv'&&validFurnitureInstanceId(data.action.watchSeatInstanceId))
      next.action.watchSeatInstanceId=data.action.watchSeatInstanceId;
    if(next.action&&data.action.id==='shower'&&data.action.showerSinging===true&&
      data.action.automatic===false&&next.action.elapsed<actionDuration(next.action))
      next.action.showerSinging=true;
    // Optional schema-v1 flag: continue only the remaining genuine TV response.
    if(next.action&&data.action.id==='tv'&&data.action.tvTalk===true&&
      data.action.automatic===false)next.action.tvTalk=true;
  }
  if(data.action?.id==='swim'&&(next.autonomy.enabled||data.action.automatic!==true||
    typeof data.action.exitRequested==='string'))
    next.action=sanitizeSwimAction(data.action);
  if(mirrorActionLabel(next.action))next.event=mirrorActionLabel(next.action);
  return next;
}

/**
 * Player preference is saved, but the visible wait after reopening is session-local.
 * Disabling autonomy cancels only tasks selected by the simulation, never manual work.
 */
export function setAutonomyEnabled(state, enabled) {
  state.autonomy.enabled = enabled === true;
  if (!state.autonomy.enabled && state.action?.automatic) {
    if(state.action.id==='swim'){
      state.action.exitRequested='autonomy-off';
      return state.autonomy.enabled;
    }
    state.action = null;
    state.event = 'Алекс ждёт указаний';
  }
  return state.autonomy.enabled;
}

/**
 * Pure idle timer. Call once each rendered frame; never accelerate with game.speed.
 * Pausing freezes elapsed time, while an action or disabled autonomy resets it.
 */
export function advanceAutonomyWait(elapsed, seconds, state) {
  const previous = Number.isFinite(elapsed) ? Math.max(0, Math.min(AUTONOMY_WAIT_SECONDS, elapsed)) : 0;
  if (state.paused) return previous;
  if (!state.autonomy?.enabled || state.action) return 0;
  if (!Number.isFinite(seconds) || seconds <= 0) return previous;
  return Math.min(AUTONOMY_WAIT_SECONDS, previous + seconds);
}

export function chooseAction(state, id, automatic = false) {
  if (id==='swim'||!ACTIONS[id] || state.action ||
    (automatic && (!state.autonomy.enabled || state.minutes < state.autonomy.nextAt))) return false;
  state.action = { id, phase: 'walking', elapsed: 0, automatic };
  state.event = automatic ? 'Алекс решил: ' + ACTIONS[id].label.toLowerCase() : ACTIONS[id].label;
  return true;
}

export function arrive(state) {
  if (state.action?.phase !== 'walking') return;
  state.action.phase = 'using';
  state.action.elapsed = 0;
  const action=state.action;
  if(action.automatic===false){
    if(['shower','toilet'].includes(action.id)&&
      state.needs[ACTIONS[action.id].need]>=MANUAL_CARE_THRESHOLD)
      action.shortSelfCare=true;
    if(action.id==='bed')action.manualSleepMinimum=true;
    if(['sofa','tv'].includes(action.id))action.manualFullLeisure=true;
  }
}

/** One native need/mind progression; action settlement remains in tick. */
function advanceActorNeedAndMind(state,minutes,world,{sofaRestMinutes=0,sleeping=false,sleepMinutes=0,recoveryRate=0}={}){
  for(const need of PHYSICAL_NEEDS){
    const elapsed=need==='energy'?Math.max(0,minutes-sofaRestMinutes-sleepMinutes):minutes;
    if(need==='energy'&&sleeping){
      // Credit sleep first, then spend ONLY genuinely awake leftover minutes.
      // Capping after the combined amount would create free Energy on big ticks.
      const restored=clamp(state.needs.energy+recoveryRate*sleepMinutes);
      state.needs.energy=clamp(restored-NEED_DECAY_PER_MINUTE.energy*elapsed);
    }else state.needs[need]=clamp(state.needs[need]-NEED_DECAY_PER_MINUTE[need]*elapsed);
  }
  // Social fulfilment changes only on a newly confirmed social receipt.
  const social=Number.isFinite(state.needs.social)?state.needs.social:SOCIAL_NEED_LEGACY_DEFAULT;
  state.needs.social=clamp(social-socialNeedDecayRate(state.personality)*minutes);
  refreshMind(state,world);
}
const emptySpatialWorld=Object.freeze({
  furniture:Object.freeze({instances:Object.freeze([])}),
  outdoors:Object.freeze({pools:Object.freeze([])})
});
/** Passive travel/empty-place needs only. The existing household sweep must
 * call this once per actor instead of (never in addition to) ordinary tick.
 * A null world means legacy furnished room, so outside uses an explicit empty
 * context. No movement, action completion, rewards or shared clock writes. */
export function tickSpatialNeeds(state,minutes,context){
  if(!state||state.paused!==false||!Number.isFinite(minutes)||minutes<=0||
    !Number.isFinite(state.minutes)||state.minutes<0||state.minutes+minutes>10000000||
    !state.needs||!NEEDS.every(k=>Number.isFinite(state.needs[k])&&state.needs[k]>=0&&state.needs[k]<=100)||
    !(state.action===null||state.action?.id==='travel'&&state.action.phase==='walking'&&state.action.automatic===false))return false;
  let world;
  if(context?.kind==='empty'&&Object.keys(context).length===1)world=emptySpatialWorld;
  else if(context?.kind==='home'&&Object.keys(context).length===2&&
    Object.hasOwn(context,'world')&&Array.isArray(context.world?.furniture?.instances))world=context.world;
  else return false;
  state.minutes+=minutes;
  advanceActorNeedAndMind(state,minutes,world);
  return true;
}

export function tick(state, minutes,world=state?.world??null) {
  if (state.paused || !Number.isFinite(minutes) || minutes <= 0) return;
  state.minutes += minutes;
  // Sitting at an actual occupied sofa (resting or watching television)
  // suspends Energy decay while using it; standing TV viewing does NOT.
  const sitting=state.action?.id==='sofa'||
    (state.action?.id==='bench'&&state.action.phase==='using')||
    (state.action?.id==='dining'&&state.action.phase==='using'&&state.action.diningStage==='eating')||
    (state.action?.id==='tv'&&Boolean(state.action.watchSeatInstanceId))||
    (state.action?.id==='hobby'&&state.action.readingStage==='reading'&&
      Boolean(state.action.readingSeatInstanceId));
  const sofaRestMinutes=sitting&&state.action?.phase==='using'
    ?Math.min(minutes,Math.max(0,ACTIONS[state.action.id].duration-state.action.elapsed))
    :0;
  // NEEDS-FIX-R1: real installed bed SKU determines a pure, bounded sleep
  // profile; the core clock, queue and save-v1 schema are unchanged.
  // Adaptive recovery preserves normal 9h/7.5h budgets and full wake.
  const sleeping=state.action?.id==='bed'&&state.action.phase==='using';
  const profile=sleeping?sleepBedProfile(world,state.action.targetInstanceId):null;
  const sleepElapsed=sleeping?state.action.elapsed:0;
  // IMPROVEMENTS-BATCH2: a full Energy reserve is a real wake-up trigger,
  // even when the former minimum bed duration has not elapsed.
  const manualSleepRemaining=sleeping&&state.action.automatic===false&&
    state.action.manualSleepMinimum===true?Math.max(0,MANUAL_SLEEP_MIN_MINUTES-sleepElapsed):0;
  const recoveryRate=sleeping?adaptiveSleepRate(profile,state.needs.energy,sleepElapsed):0;
  const untilWake=sleeping?Math.max(0,manualSleepRemaining,
    (SLEEP_WAKE_ENERGY-state.needs.energy)/recoveryRate):0;
  const sleepMinutes=Math.min(minutes,untilWake);
  advanceActorNeedAndMind(state,minutes,world,{sofaRestMinutes,sleeping,sleepMinutes,recoveryRate});
  // LOT-D2b swim stages and rewards are settled on the single household clock.
  if(state.action?.id==='swim')return;
  if (state.action?.phase === 'using') {
    const definition = ACTIONS[state.action.id];
    // F4G: three physical kitchen stages. No hunger rewards while cooking,
    // walking or preparing. Completion is committed atomically by household.
    if(state.action.id==='cook'){
      const stage=state.action.cookStage;
      const recipe=kitchenRecipe(state.action.recipeId);
      const budget=stage==='taking'?5:stage==='preparing'?8:
        stage==='cooking'?recipe?.cookMinutes:stage==='storing'?6:0;
      if(!budget){state.action=null;return;}
      state.action.elapsed+=Math.min(minutes,Math.max(0,budget-state.action.elapsed));
      if(state.action.elapsed>=budget){
        if(stage==='storing'){
          state.event='Убрал готовое блюдо в холодильник';
          rememberAction(state,'cook');
          state.autonomy.nextAt=state.minutes+7;
          state.action=null;
        }else{
          state.action.phase='walking';
          state.action.cookStage=stage==='taking'?'toPrep':
            stage==='preparing'?'toStove':'toFridgeStore';
          state.action.elapsed=0;
          state.event=stage==='taking'?'Несёт продукты к столешнице':
            stage==='preparing'?'Идёт к плите':'Несёт приготовленное в холодильник';
        }
      }
      return;
    }
    if(state.action.id==='grill'){
      const stage=state.action.grillStage,recipe=grillRecipe(state.action.recipeId);
      const budget=stage==='cooking'?recipe?.cookMinutes:stage==='storing'?6:0;
      if(!budget){state.action=null;return;}
      state.action.elapsed+=Math.min(minutes,Math.max(0,budget-state.action.elapsed));
      if(state.action.elapsed>=budget){
        if(stage==='storing'){
          state.event='Убрал блюдо с гриля в холодильник';
          rememberAction(state,'grill');
          state.autonomy.nextAt=state.minutes+7;
          state.action=null;
        }else{
          state.action.phase='walking';
          state.action.grillStage='toFridgeStore';
          state.action.elapsed=0;
          state.event='Несёт готовое с гриля в холодильник';
        }
      }
      return;
    }
    // F4F: collect a real portion at the fridge before walking to the chair.
    // No hunger reward during collection or transit.
    if(state.action.id==='dining'&&state.action.diningStage==='taking'){
      state.action.elapsed+=Math.min(minutes,Math.max(0,DINING_TAKE_MINUTES-state.action.elapsed));
      if(state.action.elapsed>=DINING_TAKE_MINUTES){
        state.action.phase='walking';state.action.diningStage='toSeat';
        state.action.elapsed=0;state.event='Несёт еду к обеденному столу';
      }
      return;
    }
    const hobby=['hobby','music','paint'].includes(state.action.id)
      ?getActivityDefinition(HOBBY_ACTIVITIES,state.action.activityId):null;
    if(['hobby','music'].includes(state.action.id)&&!hobby){state.action=null;return;}
    const duration=state.action.id==='mirror'&&state.action.mirrorPractice===true
      ?MIRROR_SPEECH_DURATION:state.action.id==='garden'
      ?(GARDEN_DURATION[state.action.gardenActionId]??definition.duration):hobby?.timeBudget.targetMinutes??actionDuration(state.action);
    const amount = state.action.id==='bed'?sleepMinutes:
      Math.min(minutes, Math.max(0, duration - state.action.elapsed));
    // Hunger rises only when eating, not before taking food from the shelf.
    // Preserve the previous total benefit by concentrating it in the bite phase.
    let gained=(state.action.id==='bed'?0:
      (hobby?.needEffects.find(effect=>effect.statId==='needs.fun')?.perMinute
        ??definition.benefitPerMinute))*amount;
    if(state.action.id==='tv'&&state.action.tvTalk===true)
      gained=amount*17/TV_WATCH_DURATION;
    if(state.action.id==='dining'){
      // No confirmed serving means NO calories: walking, taking and a
      // malformed/replayed eating state cannot manufacture food benefits.
      gained=0;
      if(state.action.portionTaken===true){
        const food=kitchenRecipe(state.action.cookedRecipeId);
        const factor=food?food.hungerFactor*
          kitchenServingMultiplier(food.id,state.action.cookedQuality):1;
        // A full portion is >2× the ordinary snack even for the lightest
        // ready meal. Better recipes and real cooking quality remain useful.
        const fullPortion=Math.min(50,definition.duration*definition.benefitPerMinute*factor);
        gained=fullPortion*amount/definition.duration;
        if(state.action.diningStage==='eating'&&food){
          state.needs.fun=clamp(state.needs.fun+
            mealEnjoyment(food.id,state.action.cookedQuality)*amount/definition.duration);
        }
      }
    }
    if(state.action.id==='fridge'){
      const eatFrom=definition.duration*FRIDGE_EAT_START;
      const before=Math.max(0,state.action.elapsed-eatFrom);
      const after=Math.max(0,state.action.elapsed+amount-eatFrom);
      gained=definition.benefitPerMinute*(after-before)/(1-FRIDGE_EAT_START);
    }else if(state.action.id==='shower'){
      // Hygiene rises only under the closed privacy mask with the water on.
      const from=duration*SHOWER_WASH_START;
      const to=duration*SHOWER_WASH_END;
      const overlap=Math.max(0,Math.min(state.action.elapsed+amount,to)
        -Math.max(state.action.elapsed,from));
      gained=definition.benefitPerMinute*overlap/(SHOWER_WASH_END-SHOWER_WASH_START);
      // Credit only the same active, privacy-enclosed washing interval. A short
      // shower gives proportionally less practice; no reward during entry/exit.
      if(state.action.showerSinging===true&&state.action.automatic===false&&overlap>0){
        state.needs.fun=clamp(state.needs.fun+SHOWER_SINGING_FUN*overlap/
          (ACTIONS.shower.duration*(SHOWER_WASH_END-SHOWER_WASH_START)));
        if(state.skills?.schema!==1||!state.skills.xpById)
          state.skills=restoreSkillProgress(state.skills,HOBBY_SKILLS);
        const cap=HOBBY_SKILLS.skills[MUSIC_SKILL_ID].xpThresholds.at(-1);
        const xp=state.skills.xpById[MUSIC_SKILL_ID]||0;
        state.skills.xpById[MUSIC_SKILL_ID]=Math.min(cap,
          Math.round((xp+scaleSkillXP(overlap*SHOWER_SINGING_XP_PER_MINUTE))*1e6)/1e6);
      }
    }else if(state.action.id==='toilet'){
      // Real relief only during the privacy-enclosed seated window.
      const from=duration*TOILET_RELIEF_START;
      const to=duration*TOILET_RELIEF_END;
      const overlap=Math.max(0,Math.min(state.action.elapsed+amount,to)
        -Math.max(state.action.elapsed,from));
      gained=definition.benefitPerMinute*overlap/(TOILET_RELIEF_END-TOILET_RELIEF_START);
      // Relief occurs only behind the privacy mask; any interruption,
      // including during flush/exit, remains below the completed 100.
      gained=Math.max(0,Math.min(gained,99-state.needs.bladder));
    }
    // M2 affects enjoyment of optional rest, not animation time, eating,
    // sleep, shower privacy, or promises of physical self-care.
    if(['sofa','tv','hobby','bench'].includes(state.action.id))gained*=voluntaryMoodEfficiency(state,
      {type:'object',actionId:state.action.id});
    // Enjoying books is a taste; literature XP is earned separately by work.
    if(hobby)gained*=1+preferenceAffinity(state.personality,
      state.action.id==='music'?'music':state.action.id==='paint'?'drawing':'books')*.12;
    state.needs[definition.need] = clamp(state.needs[definition.need] + gained);
    // MICRO-UX-R1: only minutes of verified physical speech or solo TV
    // reaction earn Social; no social event, relationship or bonus at arrival.
    if(state.action.id==='mirror'&&state.action.mirrorPractice===true){
      state.needs.social=clamp(state.needs.social+amount*5/MIRROR_SPEECH_DURATION);
      state.needs.fun=clamp(state.needs.fun+amount*3/MIRROR_SPEECH_DURATION);
    }
    if(state.action.id==='tv'&&state.action.tvTalk===true)
      state.needs.social=clamp(state.needs.social+amount*5/TV_WATCH_DURATION);
    // All registry-defined additional need deltas apply only in the verified
    // using window. Dancing consumes a little extra energy; passive listening
    // has no extra cost. Walking never runs this branch.
    if(hobby)for(const effect of hobby.needEffects){
      const key=effect.statId.slice('needs.'.length);
      if(key!==definition.need&&Object.hasOwn(state.needs,key))
        state.needs[key]=clamp(state.needs[key]+effect.perMinute*amount);
    }
    refreshMind(state,world);
    state.action.elapsed += amount;
    const sleepWoke=sleeping&&sleepMinutes>=untilWake-1e-8;
    if ((state.action.id!=='bed'&&state.action.elapsed >= duration) || sleepWoke ||
        (!(state.action.automatic===false&&state.action.manualFullLeisure===true&&
          ['sofa','tv'].includes(state.action.id))&&!['bed','seat','bench','dining','cook','prep','wash','lamp','mirror','dresser','wardrobe','fridge','shower','toilet','hobby','music','paint','garden'].includes(state.action.id) &&
          !(state.action.id==='tv'&&state.action.tvTalk===true)&&
          state.needs[definition.need] >= 99.9)) {
      if(state.action.id==='toilet'&&state.action.elapsed>=duration){
        // The verified completed use, not the relief sub-phase or a reload,
        // is the only step that reaches the exact 100% promise.
        state.needs.bladder=100;
        refreshMind(state,world);
      }
      // H1n does not complete at the final earned page: the reader still
      // closes the book, rises and returns it to the original shelf.
      const returning=state.action.id==='hobby'&&
        validReadingJourneyAction(state.action)&&finishReadingMinutes(state.action);
      state.event=returning?'Закрывает книгу':(hobby?.label||mirrorActionLabel(state.action)||showerActionLabel(state.action)||definition.label)+' — готово';
      rememberAction(state, state.action.id);
      state.autonomy.nextAt = state.minutes + 7;
      if(!returning)state.action=null;
    }
  }
}

/** Detached, read-only care inputs. No world, queues, inventory, renderer or
 * entire household clone. Adapters resolve the actual actor and supply the
 * canonical clock. Do not persist this temporary evaluation record. */
export function createCareContext(actor,{residentId,minutes,paused,enabled}){
  if(!actor||typeof residentId!=='string')return null;
  const freeze=Object.freeze;
  const profile=actor.personality;
  const prefs=profile?.preferences;
  const copyList=list=>Array.isArray(list)?freeze([...list]):undefined;
  const mind=actor.mind;
  return freeze({
    residentId,minutes,paused,
    action:actor.action?freeze({id:actor.action.id}):actor.action,
    autonomy:freeze({enabled,nextAt:actor.autonomy?.nextAt}),
    needs:freeze(Object.fromEntries(NEEDS.map(key=>[key,actor.needs?.[key]]))),
    personality:profile?freeze({traitIds:copyList(profile.traitIds),
      preferences:prefs?freeze({likes:copyList(prefs.likes),
        dislikes:copyList(prefs.dislikes)}):undefined}):profile,
    mind:mind?freeze({
      memories:Array.isArray(mind.memories)?freeze(mind.memories.map(m=>
        freeze({id:m.id,at:m.at}))):undefined,
      wish:mind.wish?freeze({id:mind.wish.id}):mind.wish,
      mood:mind.mood?freeze({value:mind.mood.value}):mind.mood
    }):mind,
    workRecovery:actor.workRecovery?freeze({until:actor.workRecovery.until}):actor.workRecovery
  });
}

/** QSK-06: explainable, pure utility scoring. Decisions contain no RNG,
 * wall clock, I/O or mutations; tie order follows the established action list.
 * Only an actual adapter can decide whether a ranked physical resource is free.
 */
export function evaluateAutonomy(state) {
  const blocked=!state?'missing-state':
    state.paused?'paused':
    state.action?'action-running':
    !state.autonomy?.enabled?'disabled':
    !Number.isFinite(state.minutes)||state.minutes<state.autonomy.nextAt?'cooldown':null;
  if(blocked)return {blocked,selected:null,candidates:[]};
  const hour=Math.floor(state.minutes%1440/60);
  const night=hour>=21||hour<6;
  const critical=Math.min(...PHYSICAL_NEEDS.map(id=>
    Number.isFinite(state.needs?.[id])?state.needs[id]:100))<24;
  const wishReady=!critical&&state.minutes>=540;
  const options=[
    {id:'fridge',need:'hunger',threshold:55,weight:1.25},
    {id:'bed',need:'energy',threshold:42,weight:1.12},
    {id:'shower',need:'hygiene',threshold:58,weight:.95},
    {id:'toilet',need:'bladder',threshold:50,weight:1.67},
    {id:'sofa',need:'fun',threshold:55,weight:.90}
  ];
  const candidates=options.map((option,order)=>{
    const value=Number.isFinite(state.needs?.[option.need])
      ?clamp(state.needs[option.need]):100;
    const deficit=Math.max(0,option.threshold-value)*option.weight;
    const nightRest=night&&option.id==='bed'&&value<70
      ?10+(70-value)*1.60:0;
    const exhaustion=option.id==='bed'&&value<16?12:0;
    const base=deficit+nightRest+exhaustion;
    const recovery=Boolean(state.workRecovery?.until>state.minutes&&
      ((option.id==='bed'&&value<45)||(option.id==='sofa'&&value<40)));
    const urgent=value<24||(option.id==='bed'&&night&&value<42);
    const recent=(state.mind?.memories||[]).some(memory=>
      memory.id===option.id&&state.minutes-memory.at>=0&&
      state.minutes-memory.at<SELF_CARE_REPEAT_COOLDOWN_MINUTES);
    const wish=wishReady&&value<SELF_CARE_WISH_MAX_NEED&&
      state.mind?.wish?.id===option.id;
    const eligible=(base>0||recovery||wish)&&(!recent||urgent);
    const personality=eligible?psychologyScore(state,option.id,wishReady):0;
    const score=eligible?base+personality:0;
    const reason=!eligible?(recent&&!urgent?'recent-action-cooldown':'need-satisfied'):
      urgent?'urgent-need':nightRest>0?'night-rest':
      deficit>0?'need-deficit':recovery?'work-recovery':'personal-wish';
    return {id:option.id,need:option.need,value,score,eligible,reason,
      factors:{deficit,nightRest,exhaustion,personality,recovery,wish,
        recent,urgent},order};
  }).sort((a,b)=>b.score-a.score||a.order-b.order)
    .map(({order,...candidate})=>candidate);
  return {blocked:null,
    selected:candidates[0]?.score>0?candidates[0].id:null,candidates};
}

/** LP08B2: preserve established Utility order among all genuine core
 * needs, including Fun. Hard priority belongs to admission gates for
 * discretionary activities, not a second score tier within core care.
 * The native adapter still owns availability, reservation and execution.
 */
export function rankEligibleCare(evaluation){
  if(evaluation?.blocked)return [];
  return (evaluation?.candidates||[]).filter(c=>c.eligible&&c.score>0);
}

/** Compatibility API for the existing Alex/Mira game decision callers. */
export function autonomousChoice(state) {
  return evaluateAutonomy(state).selected;
}

export function readableTime(minutes) {
  const whole = Math.floor(minutes);
  const day = Math.floor(whole / 1440) + 1;
  const hh = String(Math.floor(whole % 1440 / 60)).padStart(2, '0');
  const mm = String(whole % 60).padStart(2, '0');
  return { day: `День ${day}`, time: `${hh}:${mm}` };
}
