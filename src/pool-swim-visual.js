import {holdYaw,stationary} from './pool-activities.js';
import {courseAt,vertex,entryDirection} from './pool-course.js';
/** LOT-D2c: read-only water-pose projection of D2b's canonical saved action.
 * No separate swimmer clock, world motion, physics, or save fields.
 * The visible avatar root is feet-origin; both procedural rigs share that
 * origin and the two imported GLBs are individually normalized to it.
 */
import {poolCellBounds} from './pool-topology.js';
import {poolLaneCircuit,poolEntryMinutes} from './pool-navigation.js';

export const POOL_WATER_LEVEL=-.475; // Same constant as D1c pool-visual.js.
const LAND_LEVEL=-.53;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const point=cell=>{
  const b=poolCellBounds(cell);
  return b?{x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2}:null;
};
const mix=(a,b,t)=>a+(b-a)*t;
const toward=(a,b,t)=>({x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)});
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
function section(path,index,progress=0){
  if(!Array.isArray(path)||!path.length)return null;
  const a=point(path[Math.min(path.length-1,Math.max(0,index))]);
  const b=point(path[Math.min(path.length-1,Math.max(0,index+1))])||a;
  return a&&b?toward(a,b,clamp(progress)):null;
}
function heading(a,b,previous=0){
  if(!valid(a)||!valid(b)||Math.hypot(b.x-a.x,b.z-a.z)<.001)
    return previous;
  return Math.atan2(b.x-a.x,b.z-a.z)*180/Math.PI;
}
const blendYaw=(a,b,t)=>a+((b-a+540)%360-180)*t;
const ease=t=>t*t*(3-2*t);
function waterPose(stage,p,yaw,pitch,stroke,mode,depth=1){
  const radians=pitch*Math.PI/180,offset=.9*Math.sin(radians);
  return {stage,x:p.x-offset*Math.sin(yaw*Math.PI/180),
    z:p.z-offset*Math.cos(yaw*Math.PI/180),
    y:mix(LAND_LEVEL,POOL_WATER_LEVEL-1.42*Math.cos(radians)-.02,depth),
    yaw,pitch,stroke,immersed:depth>.015,mode,center:{x:p.x,z:p.z}};
}
function runPose(a,pool){
  const frame=courseAt(a);
  if(stationary(a)){
    const blend=ease(clamp(a.waterElapsed/1.6));
    const yaw=blendYaw(frame.yaw,holdYaw(pool,a),blend);
    const pitch=mix(frame.pitch,a.poolMode==='float'?-83:1,blend);
    const phase=a.waterElapsed+(a.waterPair&&a.runId!==a.waterPair.session?Math.PI:0);
    const pose=waterPose('swimming',frame,yaw,pitch,phase,a.poolMode);
    pose.y+=blend*((a.poolMode==='float'?.115:0)+.012*Math.sin(phase*1.6));
    pose.blend=blend;
    return pose;
  }
  if(a.poolMode==='train')return waterPose('swimming',frame,frame.yaw,frame.pitch,a.waterElapsed*1.35,
    a.waitElapsed>0?'hold':frame.phase);
  return waterPose('swimming',frame,frame.yaw,frame.pitch,a.waterElapsed,
    a.waitElapsed>0?'hold':frame.phase);
}
const output=(stage,xz,yaw,pitch,stroke,waterFraction)=>{
  // Rotation occurs around the shared foot-origin. Pull the ankle root back
  // along the heading by half a body, keeping the chest on its water cell.
  const lean=clamp(pitch/70);
  const radians=yaw*Math.PI/180;
  return {stage,x:xz.x-Math.sin(radians)*.43*lean,
    z:xz.z-Math.cos(radians)*.43*lean,
    y:mix(LAND_LEVEL,POOL_WATER_LEVEL-1.22*(1-lean)-.22*lean,waterFraction),
    yaw,pitch,stroke,immersed:waterFraction>.015};
};

/** Null for land, walking, or corrupted/removed pool references. */
export function poolSwimVisualFrame(world,action){
  if(action?.id!=='swim'||!['entering','swimming','exiting','recovering'].includes(action.stage))
    return null;
  const pool=world?.outdoors?.pools?.find(p=>p.poolId===action.poolId);
  if(!pool||!Array.isArray(pool.cells)||!pool.cells.includes(action.waterCell))
    return null;
  const water=point(action.waterCell),dry=action.dryApproach;
  if(!water||!valid(dry))return null;
  const idx=Number.isSafeInteger(action.wetPathIndex)?action.wetPathIndex:0;
  const progress=clamp(Number.isFinite(action.wetProgress)?action.wetProgress:0);
  const duration=poolEntryMinutes(action.entryKind);
  if(action.stage==='entering'){
    // The D2b ladder token is exclusive only during this transition.
    // Before the wet route advances, lower and tip the body into the water.
    const t=clamp((action.elapsed||0)/duration);
    const first=point(action.entryWetPath?.[0])||water;
    const path=action.entryWetPath||[action.waterCell],end=path.length-1;
    const at=i=>i>=end?vertex(action.slotAnchor)||first:point(path[i]);
    const wetRoute=toward(at(idx),at(idx+1),progress);
    const approach=heading(dry,at(0));
    const pitch=Math.asin(.13/1.07)*180/Math.PI;
    if(action.entryKind==='board'&&t<1){
      const flight=clamp((t-.36)/.43),submerge=clamp((t-.79)/.21);
      const run=clamp(t/.36);
      const boardTop=.478;
      const stand=boardTop*clamp(run*2)-.10*Math.sin(Math.PI*run);
      const arc=(1-flight)*boardTop+2.25*flight*(1-flight);
      const frame=waterPose('entering',toward(dry,at(0),.55*run+.45*flight),
        approach,(end?70:pitch)*submerge,t*4,'dip',submerge);
      frame.y+=t<.36?stand:arc;
      frame.jump={bend:Math.sin(Math.PI*run),lift:Math.sin(Math.PI*flight)};
      return frame;
    }
    const board=action.entryKind==='board';
    if(t<1)return waterPose('entering',toward(dry,at(0),t),approach,pitch*t,t*2,'dip',t);
    const yawAt=i=>i<=0?approach:heading(at(i-1),at(i),entryDirection(action));
    const yaw=blendYaw(yawAt(idx),yawAt(idx+1),ease(progress));
    const bend=board&&end?1-ease(clamp(idx+progress)):0;
    return waterPose('entering',wetRoute,yaw,pitch+(70-pitch)*bend,(action.elapsed||0)*2,'transit');
  }
  if(action.stage==='swimming'){
    if(action.course)return runPose(action,pool);
    const lane=poolLaneCircuit(action.slotCells);
    const index=lane?.indexOf(action.waterCell)??-1;
    if(index<0)return null;
    // A quadratic through the two edge midpoints rounds each tile corner.
    // Its tangent is shared by the next segment, including the lap seam.
    const i=index+(progress>=.5?1:0),t=(progress+.5)%1;
    const cell=offset=>point(lane[(i+offset+lane.length)%lane.length]);
    const center=cell(0);
    const incoming=toward(toward(cell(-1),center,.5),center,t);
    const outgoing=toward(center,toward(center,cell(1),.5),t);
    const pos=toward(incoming,outgoing,t);
    const direction=heading(incoming,outgoing);
    return output('swimming',pos,direction,70,
      Number.isFinite(action.waterElapsed)?action.waterElapsed:0,1);
  }
  const exitPath=Array.isArray(action.exitWetPath)?action.exitWetPath:null;
  if(action.course||action.entryCut!=null){
    const dry=action.exitDryApproach;
    let from;
    if(action.course)from=runPose(action,pool);
    else{
      const steps=Math.max(0,(action.entryCut-duration)/.6),index=Math.floor(steps+1e-9);
      from=poolSwimVisualFrame(world,{...action,stage:'entering',elapsed:action.entryCut,
        wetPathIndex:index,wetProgress:steps-index,waterCell:action.entryWetPath[index]});
      if(!from)return null;
      if(action.entryCut<duration)return {...from,stage:action.stage};
    }
    if(!exitPath?.length||!valid(dry))return {...from,stage:action.stage,mode:'hold'};
    const last=exitPath.length-1;
    const at=i=>i<=0?from.center:i>last?dry:point(exitPath[i]);
    const yawAt=i=>i<=0?from.yaw:heading(at(i-1),at(i),from.yaw);
    const climbing=idx>=last;
    const t=climbing?clamp(action.elapsed/2):progress;
    const yaw=blendYaw(yawAt(idx),yawAt(idx+1),ease(t));
    const lean=idx===0?from.pitch*(1-ease(t)):0;
    const p=toward(at(idx),at(idx+1),t);
    return waterPose(action.stage,p,yaw,lean,action.waterElapsed+idx+t,
      climbing?'climb':'transit',climbing?1-t:1);
  }
  const wetPos=exitPath?section(exitPath,idx,progress)||water:water;
  const toDry=valid(action.exitDryApproach)?action.exitDryApproach:null;
  const previous=exitPath?.length>1?point(exitPath[Math.max(0,idx-1)]):null;
  const next=exitPath?.length>1?point(exitPath[Math.min(exitPath.length-1,idx+1)]):null;
  const direction=heading(wetPos,next||toDry,heading(previous,wetPos));
  const atShore=exitPath&&idx>=exitPath.length-1;
  const climb=atShore&&toDry?clamp((action.elapsed||0)/2):0;
  const pos=toDry?toward(wetPos,toDry,climb):wetPos;
  const pitch=70*(1-climb);
  return output(action.stage,pos,direction,pitch,
    (action.waterElapsed||0)+(action.elapsed||0),1-climb);
}
