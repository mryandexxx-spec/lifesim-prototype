/** A5F2: select only existing rights-qualified full-body motions from real native
 * action phases. Render-only: never change the clock, action, actor or save.
 * Unsupported contact/bed/wet/privacy actions deliberately remain unsupported.
 */
import {readingStage,readingSeatId} from './reading-journey.js';
import {wateringFrame} from './outdoor-character-motion.js';
import {poolSwimVisualFrame} from './pool-swim-visual.js';
import {kitchenMotionFrame} from './a5-kitchen-motion.mjs';
import {MUSIC_DANCE_ACTIVITY_ID,MUSIC_LISTEN_ACTIVITY_ID,musicMovementFrame} from './music-movement.js';
export const A5_MOTION_CLIPS=Object.freeze({
 idle:'Toyxyz_Idle_relaxed',walk:'Toyxyz_Walk_forwards',
 dance:'Toyxyz_Action_dance',talk:'Toyxyz_Idle_talking',
 interact:'Toyxyz_Action_interact',carry:'Toyxyz_Walk_carrying'
});
const inspection=new Set(['prep','dresser','wardrobe','mirror','lamp']);
const point=(root,id)=>id==='alex'?root?.position:id==='mira'?root?.otherSim?.position:root?.population?.residentsById?.[id]?.actor?.position;
const yaw=(from,to)=>from&&to&&[from.x,from.z,to.x,to.z].every(Number.isFinite)&&Math.hypot(to.x-from.x,to.z-from.z)>.001
 ?Math.atan2(to.x-from.x,to.z-from.z)*180/Math.PI:null;
const facing=(root,actor,target)=>yaw(actor?.position,root?.world?.furniture?.instances?.find(i=>i.instanceId===target&&i.location==='home'));
const carryKind=a=>a?.phase==='walking'?
 a.id==='hobby'&&['toSeat','returnShelf'].includes(readingStage(a))?'book':
 a.id==='dining'&&a.diningStage==='toSeat'?'meal':
 a.id==='cook'&&['toPrep','toStove','toFridgeStore'].includes(a.cookStage)||a.id==='grill'&&a.grillStage==='toFridgeStore'?'meal':null:null;
export function a5WorldMotion(root,id,actor){
 if(!actor)return null;
 const a=actor.action,carry=carryKind(a);
 const swim=poolSwimVisualFrame(root?.world,a);
 if(swim)return {clip:A5_MOTION_CLIPS.idle,yaw:0,special:{kind:'swim',frame:swim}};
 const water=a?.id==='garden'&&root?.world?.outdoors?wateringFrame(root.world,actor):null;
 if(water)return {clip:A5_MOTION_CLIPS.idle,yaw:water.yaw,special:{kind:'water',frame:water}};
 const reading=readingStage(a);
 if(readingSeatId(a)&&['sitting','opening','reading','closing','standing'].includes(reading))
  return {clip:A5_MOTION_CLIPS.idle,special:{kind:'reading',frame:{active:true,stage:reading,elapsed:a.elapsed??0,stepElapsed:a.readingStepElapsed??0}}};
 const kitchen=kitchenMotionFrame(root?.world,actor);
 if(kitchen)return {clip:A5_MOTION_CLIPS.idle,yaw:kitchen.yaw,special:kitchen};
 if(carry)return {clip:A5_MOTION_CLIPS.carry,prop:carry,locomotion:true};
 if(a){
  if(a.phase!=='using')return null;
  if(a.id==='music'&&a.activityId===MUSIC_DANCE_ACTIVITY_ID)
   return {clip:A5_MOTION_CLIPS.dance,yaw:facing(root,actor,a.targetInstanceId)};
  if(a.id==='music'&&a.activityId===MUSIC_LISTEN_ACTIVITY_ID)
   return {clip:A5_MOTION_CLIPS.idle,yaw:facing(root,actor,a.targetInstanceId),sway:musicMovementFrame(a)};
  // Body gesture for an existing inspection/utility action, not proof of
  // a hand-to-object contact. Never substitute this for cooking, eating,
  // washing, bathing, sleeping, painting, gardening or swimming.
  if(inspection.has(a.id))return {clip:A5_MOTION_CLIPS.interact,yaw:facing(root,actor,a.targetInstanceId)};
  return null;
 }
 const s=root?.additionalSocial;
 if(s?.phase!=='using'||![s.initiator,s.partner].includes(id))return null;
 const peer=id===s.initiator?s.partner:s.initiator,heading=yaw(actor.position,point(root,peer));
 if(s.shared?.mode==='leisure'&&s.shared.choiceId==='music')
  return {clip:A5_MOTION_CLIPS.idle,yaw:heading,sway:musicMovementFrame({phase:'using',activityId:MUSIC_LISTEN_ACTIVITY_ID,elapsed:s.elapsed})};
 if(s.shared)return null;
 // Explicit-choice dialogue waits at a facing idle; timed verbal actions
 // alternate speaker and listener using the one existing session clock.
 const speaker=s.conversation?null:Math.floor(s.elapsed/3)%2===0?s.initiator:s.partner;
 return {clip:id===speaker?A5_MOTION_CLIPS.talk:A5_MOTION_CLIPS.idle,yaw:heading};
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
