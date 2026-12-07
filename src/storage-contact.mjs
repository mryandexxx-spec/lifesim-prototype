/** Render-only common storage contact contract, driven by native action elapsed.
 * The domain and save own action/target/duration. Geometry owns moving parts
 * and their local contact frames. No SKU or resident-specific choreography.
 * Surface-preview is not authorization to write the actor pose.
 */
import {UTILITY_FURNITURE} from './furniture-interactions.js';
import {solveTwoBoneTargets} from './interaction-anchors.js';
export const STORAGE_CONTACT_CYCLE='storage.contact.v1';
export const STORAGE_CONTACT_TIMING=Object.freeze({reachEnd:.12,openEnd:.32,closeStart:.68,closeEnd:.88});
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const triple=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=a=>Math.hypot(...a);
const unit=a=>triple(a)&&Math.abs(norm(a)-1)<=1e-5;
const capAction=Object.freeze({'storage.inspect':'dresser','clothing.organize':'wardrobe'});
const idle=()=>({phase:'idle',amount:0,reachWeight:0,progress:0});
export function storageInspectionState(action,instanceId,profile){
 if(profile?.contactCycle!==STORAGE_CONTACT_CYCLE)return null;
 const id=capAction[profile.capability],duration=UTILITY_FURNITURE[id]?.duration;
 if(!duration||typeof instanceId!=='string'||action?.id!==id||action.phase!=='using'||action.targetInstanceId!==instanceId||!Number.isFinite(action.elapsed)||action.elapsed<0)return idle();
 const t=clamp(action.elapsed/duration),p=STORAGE_CONTACT_TIMING;
 if(t>=1)return {phase:'idle',amount:0,reachWeight:0,progress:1};
 if(t<p.reachEnd)return {phase:'reach',amount:0,reachWeight:smooth(t/p.reachEnd),progress:t};
 if(t<p.openEnd)return {phase:'opening',amount:smooth((t-p.reachEnd)/(p.openEnd-p.reachEnd)),reachWeight:1,progress:t};
 if(t<p.closeStart)return {phase:'inspect',amount:1,reachWeight:1,progress:t};
 if(t<p.closeEnd)return {phase:'closing',amount:1-smooth((t-p.closeStart)/(p.closeEnd-p.closeStart)),reachWeight:1,progress:t};
 return {phase:'release',amount:0,reachWeight:1-smooth((t-p.closeEnd)/(1-p.closeEnd)),progress:t};
}
// Coordinates belong to the moving node, NOT the cabinet root or an actor.
// Geometry qualification (actual surface, clearance and contact) is separate.
export function validStorageHandle(handle){
 return !!handle&&typeof handle.id==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(handle.id)&&
  triple(handle.point)&&norm(handle.point)<=4&&unit(handle.axis)&&unit(handle.outward)&&Math.abs(dot(handle.axis,handle.outward))<=1e-5&&
  (handle.status==='surface-preview'||(['grasp-preview','grasp-qualified'].includes(handle.status)&&
   ['R','L'].includes(handle.side)&&Array.isArray(handle.section)&&handle.section.length===2&&handle.section.every(v=>Number.isFinite(v)&&v>=.008&&v<=.05)&&
   Number.isFinite(handle.clearSpan)&&handle.clearSpan>=.08&&Number.isFinite(handle.backClearance)&&handle.backClearance>=.035));
}
export function storageHandleFrame(handle,transformPoint,transformVector){
 if(!validStorageHandle(handle)||typeof transformPoint!=='function'||typeof transformVector!=='function')return null;
 const point=transformPoint(handle.point),axis=transformVector(handle.axis),outward=transformVector(handle.outward);
 if(!triple(point)||!triple(axis)||!triple(outward)||norm(axis)<1e-8||norm(outward)<1e-8)return null;
 const a=axis.map(v=>v/norm(axis)||0),n=outward.map(v=>v/norm(outward)||0);
 if(Math.abs(dot(a,n))>1e-5)return null;
 return {id:handle.id,status:handle.status,point,axis:a,outward:n,...(handle.section?{side:handle.side,section:[...handle.section],clearSpan:handle.clearSpan,backClearance:handle.backClearance}:{})};
}
// Once a qualified grip supplies a calibrated wrist target, use the existing
// arm/leg two-bone solver; never accept its clamped unreachable endpoint.
// A 3 mm margin remains inside the existing .985 reach envelope.
export function solveStorageArm({shoulder,elbow,wrist,target,pole}={}){
 if(![shoulder,elbow,wrist,target,pole].every(triple))return null;
 const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),upper=distance(shoulder,elbow),lower=distance(elbow,wrist);
 if(upper<.02||lower<.02)return null;
 const margin=.985*(upper+lower)-distance(shoulder,target);
 if(margin<.003)return null;
 const vec=a=>({x:a[0],y:a[1],z:a[2]});
 const result=solveTwoBoneTargets({hip:vec(shoulder),knee:vec(elbow),ankle:vec(wrist),target:vec(target),pole:vec(pole),maxStretch:.985});
 return result.reachable?{...result,margin}:null;
}

// Render-only conservative body envelope checks. A box is authored from
// actual fixture geometry, not an actor-dependent correction. Segment
// proxies are sampled at <=20 mm with half-step padding, so the gap
// calculation cannot miss an intervening point of the centreline.
// This is a conservative proxy check, not a skinned collision solver.
export function storageBodyProxyClearance(boxes,segments){
 if(!Array.isArray(boxes)||!boxes.length||boxes.length>16||
    boxes.some(b=>!triple(b?.min)||!triple(b?.max)||b.min.some((v,i)=>v>=b.max[i]))||
    !Array.isArray(segments)||!segments.length||
    segments.some(s=>!triple(s?.a)||!triple(s?.b)||!Number.isFinite(s.radius)||s.radius<=0||s.radius>.3))return null;
 let gap=Infinity,limiting=null;
 for(const s of segments){
  const length=Math.hypot(...s.a.map((v,i)=>v-s.b[i])),steps=Math.max(1,Math.ceil(length/.020)),padding=length/(2*steps);
  for(let i=0;i<=steps;i++){
   const p=s.a.map((v,j)=>v+(s.b[j]-v)*i/steps);
   for(let j=0;j<boxes.length;j++){
    const b=boxes[j],d=Math.hypot(...p.map((v,k)=>Math.max(b.min[k]-v,0,v-b.max[k])))-s.radius-padding;
    if(d<gap){gap=d;limiting={segment:s.name??null,box:j,point:p};}
   }
  }
 }
 return {gap,limiting};
}
// One bounded search shared by the actual Mixamo and CAS rigs. Neither
// actor identity nor SKU selects an offset. Rank modest torso bend and
// pelvis displacement ahead of more extreme candidates.
export const STORAGE_STANCE_CANDIDATES=Object.freeze(
 [0,.08,.12,.16,.20,.24,.28,.32].flatMap(down=>[0,.04,.08,.12,.16].flatMap(forward=>[15,25,35,40,45,50].map(lean=>
  Object.freeze({down,forward,lean,cost:2*down+2*forward+lean/100})
 ))).sort((a,b)=>a.cost-b.cost||a.lean-b.lean||a.down-b.down||a.forward-b.forward)
);

// Storage pose selection starts only after the actual source landmarks
// have settled relative to the furniture. Animation state/time alone is
// insufficient: the render root can still be catching up to native arrival.
// Compare to the first sample, not the previous one (no cumulative drift).
export const STORAGE_SOURCE_FRAMES=3;
export const STORAGE_SOURCE_TOLERANCE=.0001;
export function storageSourceReadiness(previous,landmarks,eligible){
 const reset=()=>({reference:null,frames:0,ready:false});
 if(!eligible||!Array.isArray(landmarks)||!landmarks.length||!landmarks.every(triple))return reset();
 const same=previous?.reference?.length===landmarks.length&&
  landmarks.every((p,i)=>Math.hypot(...p.map((v,k)=>v-previous.reference[i][k]))<=STORAGE_SOURCE_TOLERANCE);
 const reference=same?previous.reference:landmarks.map(p=>[...p]);
 const frames=same?Math.min(STORAGE_SOURCE_FRAMES,previous.frames+1):1;
 return {reference,frames,ready:frames===STORAGE_SOURCE_FRAMES};
}
