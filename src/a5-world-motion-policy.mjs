/** A5F2: select only existing rights-qualified full-body motions from real native
 * action phases. Render-only: never change the clock, action, actor or save.
 * Unqualified contact actions remain explicit; care uses original timelines.
 */
import {physicalPairFrame} from './a5-physical-social.mjs';
import {a5MixamoVerbal} from './a5-mixamo-policy.mjs';
import {activeResidentActor} from './resident-registry.js';
import {readingStage,readingSeatId} from './reading-journey.js';
import {gardenMotionFrame} from './outdoor-character-motion.js';
import {poolSwimVisualFrame} from './pool-swim-visual.js';
import {easelPaintingPose} from './painting-visual.js';
import {kitchenMotionFrame} from './a5-kitchen-motion.mjs';
import {MUSIC_DANCE_ACTIVITY_ID,MUSIC_LISTEN_ACTIVITY_ID,musicMovementFrame} from './music-movement.js';
export const A5_MOTION_CLIPS=Object.freeze({
 idle:'Toyxyz_Idle_relaxed',walk:'Toyxyz_Walk_forwards',
 dance:'Toyxyz_Action_dance',talk:'Toyxyz_Idle_talking',
 interact:'Toyxyz_Action_interact',carry:'Toyxyz_Walk_carrying'
});
const inspection=new Set(['prep','dresser','wardrobe','mirror','lamp']);
const point=(root,id)=>activeResidentActor(root,id)?.position;
const yaw=(from,to)=>from&&to&&[from.x,from.z,to.x,to.z].every(Number.isFinite)&&Math.hypot(to.x-from.x,to.z-from.z)>.001
 ?Math.atan2(to.x-from.x,to.z-from.z)*180/Math.PI:null;
const facing=(root,actor,target)=>yaw(actor?.position,root?.world?.furniture?.instances?.find(i=>i.instanceId===target&&i.location==='home'));
// Standing sessions only; paired furniture and authored contact own their yaw.
export function standingSocialYaw(root,id){
 const s=[root?.socialAction,root?.additionalSocial].find(s=>s?.phase==='using'&&[s.initiator,s.partner].includes(id));
 if(!s||s.physicalPlan||s.branchAction?.id?.startsWith('romance.')||
   s.actionId?.startsWith('romance.')||s.pairPlan||
   (s.shared?.mode==='leisure'&&['music','books','tv'].includes(s.shared.choiceId)))return null;
 return yaw(point(root,id),point(root,id===s.initiator?s.partner:s.initiator));
}
export function easeStandingYaw(previous,target,dt,paused=false){
 if(!Number.isFinite(target))return Number.isFinite(previous)?previous:null;
 if(!Number.isFinite(previous))return target;
 if(paused)return previous;
 const delta=((((target-previous+540)%360)+360)%360)-180;
 return Math.abs(delta)<.05?target:previous+delta*(1-Math.exp(-12*Math.max(0,Math.min(.06,Number.isFinite(dt)?dt:0))));
}
const carryKind=a=>a?.phase==='walking'?
 a.id==='hobby'&&['toSeat','returnShelf'].includes(readingStage(a))?'book':
 a.id==='dining'&&a.diningStage==='toSeat'?'meal':
 a.id==='cook'&&['toPrep','toStove','toFridgeStore'].includes(a.cookStage)||a.id==='grill'&&a.grillStage==='toFridgeStore'?'meal':null:null;
import {actionDuration} from './simulation.js';
import {bedTransitionPose,BED_ENTER_SECONDS} from './bed-transition.js';
import {validBedSlot} from './bed-layout.js';
import {showerSequence} from './shower-interaction.js';
import {toiletSequence} from './toilet-interaction.js';
import {furniturePose} from './furniture-transform.js';
// Authoritative native elapsed, no independent visual timer or saved fields.
// A held bed frame is static: preserve the exact legacy pose without
// recalculating the ankle IK each time a render consumer reads it.
const heldBedFrames=Object.fromEntries(['left','right'].map(slot=>[slot,bedTransitionPose({slot,progress:1})]));
export function a5CareMotion(world,a){
 if(a?.phase!=='using'||!['bed','shower','toilet'].includes(a.id))return null;
 const privateKind=a.id!=='bed';
 if(!Number.isFinite(a.elapsed)||a.elapsed<0||typeof a.targetInstanceId!=='string')return privateKind?{private:true,kind:a.id}:null;
 if(!world?.furniture?.instances?.some(i=>i.instanceId===a.targetInstanceId&&i.prefabId===a.id&&i.location==='home'))return privateKind?{private:true,kind:a.id}:null;
 if(a.id==='bed'){
  if(!validBedSlot(a.bedSlot))return null;
  const progress=Math.min(1,a.elapsed/BED_ENTER_SECONDS);
  const local=progress===1?heldBedFrames[a.bedSlot]:bedTransitionPose({slot:a.bedSlot,progress});
  const frame=furniturePose(world,'bed',local,a.targetInstanceId);
  // The simulation advances .30 game minutes per .10 real second at x1.
  // Read only the native action clock; pause, speed and reload follow it.
  const sleepSeconds=Math.max(0,(a.elapsed-BED_ENTER_SECONDS)/3);
  return frame?{kind:'bed',pose:frame,frame,progress,sleeping:progress===1,sleepSeconds,targetId:a.targetInstanceId}:null;
 }
 const duration=actionDuration(a);
 const frame=(a.id==='shower'?showerSequence:toiletSequence)(a.elapsed,duration);
 const pose=furniturePose(world,a.id,frame.pose,a.targetInstanceId);
 return {kind:a.id,pose,frame,private:!pose||frame.privacy,walk:(frame.stepWeight??frame.walkWeight??0)>.015,targetId:a.targetInstanceId};
}
export function a5WorldMotion(root,id,actor){
 if(!actor)return null;
 const a=actor.action,carry=carryKind(a),care=a5CareMotion(root?.world,a);
 if(care)return {clip:care.walk?A5_MOTION_CLIPS.walk:A5_MOTION_CLIPS.idle,yaw:care.pose?.yaw,care,...(care.kind==='bed'?{special:{kind:'bed',frame:care.frame,sleeping:care.sleeping,sleepSeconds:care.sleepSeconds,progress:care.progress,exitFromSleep:care.exitFromSleep===true}}:{})};
 const swim=poolSwimVisualFrame(root?.world,a);
 if(swim)return {clip:A5_MOTION_CLIPS.idle,yaw:0,special:{kind:'swim',frame:swim}};
 const water=a?.id==='garden'&&root?.world?.outdoors?gardenMotionFrame(root.world,actor):null;
 if(water)return {clip:A5_MOTION_CLIPS.idle,yaw:water.yaw,special:{kind:water.kind,frame:water}};
 const paint=a?.id==='paint'&&a.phase==='using'&&easelPaintingPose(root?.world,a.targetInstanceId,actor.position);
 if(paint)return {clip:A5_MOTION_CLIPS.idle,yaw:paint.yaw,special:{kind:'paint',frame:{phase:'using',elapsed:a.elapsed}}};
 const reading=readingStage(a);
 if(reading&&a?.phase==='using'&&['taking','returning','sitting','opening','reading','closing','standing'].includes(reading))
  return {clip:A5_MOTION_CLIPS.idle,special:{kind:'reading',frame:{active:true,stage:reading,elapsed:a.elapsed??0,stepElapsed:a.readingStepElapsed??0}}};
 const kitchen=kitchenMotionFrame(root?.world,actor);
 if(kitchen)return {clip:A5_MOTION_CLIPS.idle,yaw:kitchen.yaw,special:kitchen};
 if(carry)return {clip:A5_MOTION_CLIPS.carry,prop:carry,locomotion:true};
 if(a){
  if(a.phase!=='using')return null;
  if(a.id==='tv')return {clip:A5_MOTION_CLIPS.idle,yaw:facing(root,actor,a.targetInstanceId)};
  if(a.id==='music'&&a.activityId===MUSIC_DANCE_ACTIVITY_ID)
   return {clip:A5_MOTION_CLIPS.dance,yaw:facing(root,actor,a.targetInstanceId),dance:{id:a.id,phase:a.phase,activityId:a.activityId,contentId:a.contentId,elapsed:a.elapsed}};
  if(a.id==='music'&&a.activityId===MUSIC_LISTEN_ACTIVITY_ID)
   return {clip:A5_MOTION_CLIPS.idle,yaw:facing(root,actor,a.targetInstanceId),sway:musicMovementFrame(a),gesture:'Mixamo_Listening_To_Music'};
  // Body gesture for an existing inspection/utility action, not proof of
  // a hand-to-object contact. Never substitute this for cooking, eating,
  // washing, bathing, sleeping, painting, gardening or swimming.
  if(inspection.has(a.id))return {clip:A5_MOTION_CLIPS.interact,yaw:facing(root,actor,a.targetInstanceId)};
  return null;
 }
 const physical=physicalPairFrame(root,id);
 if(physical)return {clip:A5_MOTION_CLIPS.idle,yaw:physical.pose.yaw,special:physical};
 const s=root?.additionalSocial;
 if(s?.phase!=='using'||![s.initiator,s.partner].includes(id))return null;
 const peer=id===s.initiator?s.partner:s.initiator,heading=yaw(actor.position,point(root,peer));
 if(s.shared?.mode==='leisure'&&s.shared.choiceId==='music')
  return {clip:A5_MOTION_CLIPS.idle,yaw:heading,sway:musicMovementFrame({phase:'using',activityId:MUSIC_LISTEN_ACTIVITY_ID,elapsed:s.elapsed}),gesture:'Mixamo_Listening_To_Music'};
 if(s.shared?.mode==='leisure'&&s.shared.choiceId==='books')return {clip:A5_MOTION_CLIPS.idle,yaw:heading,special:{kind:'reading',frame:{active:true,stage:'reading',elapsed:s.elapsed,stepElapsed:s.elapsed}}};
 if(s.shared)return {clip:s.shared.mode==='gift'||s.shared.choiceId==='games'?A5_MOTION_CLIPS.interact:A5_MOTION_CLIPS.idle,yaw:heading};
 // Explicit-choice dialogue waits at a facing idle; timed verbal actions
 // alternate speaker and listener using the one existing session clock.
 const speaker=s.conversation?null:Math.floor(s.elapsed/3)%2===0?s.initiator:s.partner;
 const standing=Number.isFinite(standingSocialYaw(root,id));
 return {clip:id===speaker?A5_MOTION_CLIPS.talk:A5_MOTION_CLIPS.idle,yaw:heading,socialFacing:standing,gesture:standing?a5MixamoVerbal(s,id,speaker):null};
}
/** A held prop is anchored in world space to BOTH actual skinned wrists.
 * Refuse degenerate/over-wide positions; no floating proxy on fallback bodies.
 */
export function a5CarryAnchor(left,right,forward){
 if(![left,right,forward].every(v=>v&&[v.x,v.y,v.z].every(Number.isFinite)))return null;
 const span=Math.hypot(left.x-right.x,left.y-right.y,left.z-right.z),length=Math.hypot(forward.x,forward.z);
 if(span<.06||span>.72||length<1e-6)return null;
 return {x:(left.x+right.x)/2+forward.x/length*.025,
  y:(left.y+right.y)/2+.035,z:(left.z+right.z)/2+forward.z/length*.025,
  yaw:Math.atan2(forward.x,forward.z)*180/Math.PI,span};
}

// CAS mobile locomotion: presentation only. Queue the native, verified
// tick segments, not a straight shortcut between two ends of a bent path.
// No saved position, navigation, collision or activity is owned here.
const dryPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)?{x:p.x,z:p.z}:null;
const dryDistance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const A5_WALK_REFERENCE_MPS=1.28; // measured low-toe stance, D1 female walk; provisional common rate
export function a5TravelPlaybackRate(distance,elapsed){
 return Number.isFinite(distance)&&distance>0&&Number.isFinite(elapsed)&&elapsed>0?distance/(elapsed*A5_WALK_REFERENCE_MPS):0;
}
export function createA5DryTravel(){
 let latest=null,display=null,segments=[],wasWalking=false,moving=false,still=0,heading=null;
 function reset(p,walking=false){
  latest=dryPoint(p);display=latest&&{...latest};segments=[];wasWalking=walking;moving=false;still=0;
 }
 function record(p,walking,seconds){
  const next=dryPoint(p);
  if(!next||!latest){reset(next,walking);return;}
  const length=dryDistance(latest,next);
  if(length>1e-6){
   // .22 m brisk dining + .065 m legal native arrival tolerance.
   // Larger corrections/returns are discontinuities, not strides.
   if(!(walking||wasWalking)||length>.30||segments.length>=8||!Number.isFinite(seconds)||seconds<=0){reset(next,walking);return;}
   segments.push({from:latest,to:next,length,duration:seconds,elapsed:0});
   latest=next;
  }
  wasWalking=walking;
 }
 function sample(p,walking,dt,paused,rawDt=dt){
  const next=dryPoint(p);
  if(!next||!latest||dryDistance(latest,next)>1e-6)reset(next,walking);
  if(!display)return null;
  let distance=0;
  if(!paused){
   let remaining=Math.max(0,Math.min(.06,Number.isFinite(dt)?dt:0));
   while(remaining>1e-8&&segments.length){
    const s=segments[0],step=Math.min(remaining,s.duration-s.elapsed);
    if(step<=0){segments.shift();continue;}
    s.elapsed+=step;remaining-=step;
    const q=Math.min(1,s.elapsed/s.duration),p={x:s.from.x+(s.to.x-s.from.x)*q,z:s.from.z+(s.to.z-s.from.z)*q};
    distance+=dryDistance(display,p);display=p;
    const target=Math.atan2(s.to.x-s.from.x,s.to.z-s.from.z)*180/Math.PI;
    heading=heading===null?target:heading+((((target-heading+540)%360)+360)%360-180)*(1-Math.exp(-18*step));
    if(q>=1-1e-8){display={...s.to};segments.shift();}
   }
   still=distance>1e-6?0:still+Math.max(0,dt);
   // A momentary blocked/native tick gap freezes the step, then settles idle.
   moving=distance>1e-6||Boolean(walking&&moving&&still<.15);
  }
  return {...display,distance,moving,yaw:heading,elapsed:rawDt,remaining:segments.length};
 }
 return {reset,record,sample};
}
