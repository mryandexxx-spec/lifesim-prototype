import {MESHY_SOFA_CLIP} from './meshy-sofa-pose.js';
/** Pure, engine-independent Meshy appearance policy. Never mutates simulation/save. */

// Legacy PlayCanvas 2.24.1 adapter: play() removes evaluator clips but can
// retain an interrupted transition's previous-state list. A subsequent
// crossfade then looks up a removed clip and corrupts the AnimController.
// Reset through the layer API, settle its zero-duration transition with one
// positive micro-step, then restore exact t=0. No simulation clock or
// authored animation/rig changes. Called only on an immediate clip switch.
export function playLegacyClipImmediately(layer,clip){
  layer.reset();
  layer.play(clip);
  layer.update(1e-6);
  layer.activeStateCurrentTime=0;
  layer.update(0);
}

export const MESHY_ASSET_URL = './assets/characters/meshy-casual-v1.glb';
// Audited from the GLB POSITION accessor, NOT the dynamically animated skinned AABB.
// The 0.7b runtime bound can vary with the loaded pose and shrink Alex on Safari.
export const MESHY_SOURCE_BOUNDS = Object.freeze({
  min:Object.freeze({x:-.4431179464,y:0,z:-.1300967932}),
  max:Object.freeze({x:.4431178868,y:1.7000000477,z:.1300968230})
});
export const MESHY_IDLE_FOOT_LOCAL_Y = -.02791073;
export const MESHY_DISPLAY_HEIGHT = 2.05;

/** Stable asset-specific fit. The idle skinned feet are grounded at world y=0.
 * This changes only Alex's visual mesh: navigation, collisions and saves are
 * still driven by the existing original avatar.
 */
export function meshPlacement(targetHeight=MESHY_DISPLAY_HEIGHT){
  if(!Number.isFinite(targetHeight)||targetHeight<=0)throw new RangeError('Invalid height');
  const {min,max}=MESHY_SOURCE_BOUNDS;
  const scale=targetHeight/(max.y-min.y);
  return {
    scale,
    x:-(min.x+max.x)*scale/2,
    y:-MESHY_IDLE_FOOT_LOCAL_Y*scale,
    z:-(min.z+max.z)*scale/2
  };
}

/** One contact profile per RIG, not per sofa. All positions in imported GLB units.
 * The pelvis point is below mixamorig:Hips and represents the lower rear cloth
 * surface in the seated pose; a small cushion clearance avoids mesh overlap.
 */
export const MESHY_SEAT_RIG_PROFILE=Object.freeze({
  pelvisBone:'mixamorig:Hips',
  contact:Object.freeze({x:0,y:-.20,z:0}),
  clearance:.020,
  halfStance:.16,
  footForward:.46,
  footSideSigns:Object.freeze([1,-1]), // Mixamo Left has local +X, Right has -X
  ankleHeight:.073, // retained for explicit experimental full-XYZ mode
  // Audited from skinned t=0 Sit_to_Stand_Transition_M GLB: sole minima lie
  // 0.1504/0.1467 model units below respective animated ankle origins.
  soleDrops:Object.freeze([.15041,.14668]),
  frontClearance:.09, // shoe anchor just beyond front edge of seat, not under cushion
  groundClearance:.066, // top of the finished room floor
  kneePoleForward:.60,
  kneePoleDown:Object.freeze([.33,.355]), // calibrated left/right knee bend from Mixamo bone lengths
  legs:Object.freeze([
    Object.freeze({thigh:'mixamorig:LeftUpLeg',shin:'mixamorig:LeftLeg',
      ankle:'mixamorig:LeftFoot'}),
    Object.freeze({thigh:'mixamorig:RightUpLeg',shin:'mixamorig:RightLeg',
      ankle:'mixamorig:RightFoot'})
  ])
});

/** 0.7c Safari regression guard. Unsafe XYZ/IK remains explicit QA opt-in. */
export function meshSeatRuntimeSettings(seatParam=null,ikParam=null,legsParam=null){
  if(seatParam==='legacy')
    return {enabled:false,mode:'vertical',footIK:false,footPlant:false};
  if(seatParam==='full')
    return {enabled:true,mode:'full',footIK:ikParam==='on',footPlant:false};
  // This foot-plant modifies only the thighs/shins near FULL seating.
  // Unlike the unsafe experimental full XYZ IK, it never moves the avatar.
  return {enabled:true,mode:'vertical',footIK:false,footPlant:legsParam!=='off'};
}

export const MESHY_VISUAL_KEY = 'lifesim.meshyVisual.v1';
export const REQUIRED_MESHY_CLIPS = Object.freeze([
  'Idle_3','Walking','Listening_Gesture','Stand_Talking_Angry',MESHY_SOFA_CLIP
]);

/** Optional query override is useful if a device cannot render the new skin. */
export function meshVisualPreference(stored, query = '') {
  if (query === 'legacy') return false;
  if (query === 'meshy') return true;
  return stored !== 'legacy';
}

export function meshClipFor({walking = false, social = null} = {}) {
  if (walking) return 'Walking';
  if (social === 'argue') return 'Stand_Talking_Angry';
  if (social === 'talk') return 'Listening_Gesture';
  return 'Idle_3';
}

/**
 * Optional original Idle_4 clip, used only while Alex is truly free.
 * Small time windows depend on SIMULATION minutes, not per-render frames.
 * A snapshot/load or x3 changes neither the chosen clip nor save schema.
 * Since Idle_4 has no verified "sad" or "tired" semantic, mood/energy only
 * adjust HOW OFTEN the variant appears, not what emotion it portrays.
 */
export const ALEX_ALTERNATE_IDLE_CLIP='Idle_4';
export const ALEX_IDLE_CYCLE_MINUTES=30;
export function alexIdleClipFor({minutes=null,mood=70,energy=70,walking=false,
  social=null,actionId=null,sofaBusy=false,bedBusy=false,
  showerBusy=false,fridgeBusy=false,available=false}={}){
  if(!available||!Number.isFinite(minutes)||minutes<0||walking||social||
    actionId!==null||sofaBusy||bedBusy||showerBusy||fridgeBusy)
    return 'Idle_3';
  const period=ALEX_IDLE_CYCLE_MINUTES;
  const phase=((minutes%period)+period)%period;
  const window=Number.isFinite(energy)&&energy<35?10:
    Number.isFinite(mood)&&mood<45?8:5;
  return phase>=3&&phase<3+window?ALEX_ALTERNATE_IDLE_CLIP:'Idle_3';
}

/** Start a real GLB greeting only for the initiator of a friendly conversation.
 * Time is derived from the simulation (not Date.now), so it freezes on pause
 * and resumes from the exact same state after reload or a speed change.
 */
export const ALEX_GREETING_CLIP='Wave_One_Hand';
export const ALEX_GREETING_WINDOW_MINUTES=3.6;
export function alexGreetingClipTime({social=null,initiator=false,elapsed=null,duration=0}={}){
  if(social!=='talk'||!initiator||!Number.isFinite(elapsed)||
     elapsed<0||elapsed>=ALEX_GREETING_WINDOW_MINUTES||
     !Number.isFinite(duration)||duration<=0)return null;
  return duration*elapsed/ALEX_GREETING_WINDOW_MINUTES;
}

/** Cosmetic appearance gate: the gameplay avatar and opaque shower privacy
 * remain authoritative even when the skinned rig is selected.
 */
export function canShowMeshy({
  preferred = false, ready = false, actionId = null,
  sofaBusy = false, bedBusy = false, showerBusy = false,
  fridgeBusy = false, fridgeReady = false, readingReady = false, musicBusy = false, musicReady = false, outdoorReady = false, kitchenReady = false, paintingReady = false, bedReady = false,
  showerReady = false, toiletBusy = false, toiletReady = false
} = {}) {
  const eligible=actionId===null||actionId==='sofa'||actionId==='tv'||
    ['lamp','mirror','dresser','wardrobe','cook','prep','wash'].includes(actionId)||
    (actionId==='music'&&(!musicBusy||musicReady))||
    (actionId==='hobby'&&readingReady)||
    (['swim','garden'].includes(actionId)&&outdoorReady)||
    (actionId==='paint'&&paintingReady)||(actionId==='grill'&&kitchenReady)||
    (actionId==='fridge'&&fridgeReady)||(actionId==='bed'&&bedReady)||
    (actionId==='shower'&&showerReady)||(actionId==='toilet'&&toiletReady);
  return Boolean(preferred&&ready&&eligible&&
    (!bedBusy||bedReady)&&(!showerBusy||showerReady)&&
    (!fridgeBusy||fridgeReady)&&(!toiletBusy||toiletReady));
}

export function availableMeshClips(names) {
  const found = new Set(names);
  return REQUIRED_MESHY_CLIPS.every(name => found.has(name));
}

/** Anim and script postUpdate run before the game moves the display root.
 * Evaluate this frame's distance now, then restore any carried hand pose.
 * Only the entry crossfade consumes time. Never let wall time step the walk. */
export function sampleLegacyWalk(state,walk){
  const anim=state.model.anim,layer=anim.baseLayer;
  anim.speed=0;
  anim.playing=true;
  if(layer.transitioning&&walk.elapsed>0)layer.update(walk.elapsed);
  layer.activeStateCurrentTime=walk.cycle*state.walkDuration;
  layer.update(0);
  state.fridgeRuntime?.apply();
  state.readingRuntime?.apply();
}
