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
// Fingers and wrist settle at a hand-sized clear waypoint. Only the
// calibrated hand shape docks near the shaft; release reverses that path.
export function storageHandMotionWeights(phase,weight){
 if(!['reach','opening','inspect','closing','release'].includes(phase)||
    !Number.isFinite(weight)||weight<0||weight>1)return null;
 const preparation=smooth(weight/.8),docking=smooth((weight-.8)/.2);
 return {preparation,docking,wrist:preparation,digits:preparation,
  stage:phase==='release'?(weight>.8?'withdraw':'retreat'):(weight>.8?'dock':'prepare')};
}
export function validStorageDockingPath(path){
 return path?.version===1&&path.kind==='normal-dock'&&[-1,0,1].includes(path.bow);
}
export function storageHandDockingPoint({source,target,outward,forward,clearance,sectionHeight,path,motion}={}){
 if(![source,target].every(triple)||!unit(outward)||!unit(forward)||Math.abs(dot(outward,forward))>1e-5||
    !Number.isFinite(clearance)||clearance<.02||clearance>1||!Number.isFinite(sectionHeight)||sectionHeight<.008||sectionHeight>.05||
    !validStorageDockingPath(path)||!motion||![motion.preparation,motion.docking].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return null;
 const waypoint=target.map((v,i)=>v+outward[i]*clearance);
 if(motion.preparation<1)return source.map((v,i)=>v+(waypoint[i]-v)*motion.preparation);
 const u=1-motion.docking,bow=path.bow*sectionHeight*u*(1-u);
 return target.map((v,i)=>v+outward[i]*clearance*u+forward[i]*bow);
}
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
// Explicit UI safe exit reuses the native zero-benefit action owner and saved
// elapsed. No detached pose tail or clock advancement. Inverse only the fixed
// scalar timing curve; never fit a character or search contact geometry.
export function storageExitElapsed(action,instanceId,profile){
 const state=storageInspectionState(action,instanceId,profile);
 if(!state||state.phase==='idle'||!profile.parts?.some(p=>p.handles?.some(h=>['grasp-preview','grasp-qualified'].includes(h.status))))return null;
 if(['closing','release'].includes(state.phase))return action.elapsed;
 const inverse=value=>{let lo=0,hi=1;for(let i=0;i<52;i++){const m=(lo+hi)/2;if(smooth(m)<value)lo=m;else hi=m;}return (lo+hi)/2;};
 const p=STORAGE_CONTACT_TIMING,duration=UTILITY_FURNITURE[action.id].duration;
 const progress=state.phase==='reach'?p.closeEnd+(1-p.closeEnd)*inverse(1-state.reachWeight):
  p.closeStart+(p.closeEnd-p.closeStart)*inverse(1-state.amount);
 return Math.max(action.elapsed,progress*duration);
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

// A source idle arm may naturally be straighter than the contact safety
// envelope. A blended intermediate waypoint is not a grip target: project it
// onto a physical reach circle which blends source bend to the contact
// envelope, with a bounded 40mm intermediate path correction.
// This helper cannot admit full contact; that always uses solveStorageArm.
export function solveStorageArmTransition({shoulder,elbow,wrist,target,pole,reachWeight}={}){
 if(!Number.isFinite(reachWeight)||reachWeight<=0||reachWeight>=.9999||![shoulder,elbow,wrist,target,pole].every(triple))return null;
 const vec=a=>({x:a[0],y:a[1],z:a[2]}),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const upper=distance(vec(shoulder),vec(elbow)),lower=distance(vec(elbow),vec(wrist)),sourceRadius=distance(vec(shoulder),vec(wrist));
 if(upper<.02||lower<.02||sourceRadius<=Math.abs(upper-lower)+.001)return null;
 const sourceStretch=Math.min(1,sourceRadius/(upper+lower)),eased=reachWeight*reachWeight*(3-2*reachWeight),maxStretch=sourceStretch+(.985-sourceStretch)*eased,blendedPole=elbow.map((v,i)=>v+(pole[i]-v)*reachWeight);
 const result=solveTwoBoneTargets({hip:vec(shoulder),knee:vec(elbow),ankle:vec(wrist),target:vec(target),pole:vec(blendedPole),maxStretch});
 const pathResidual=distance(result.ankle,vec(target));
 return pathResidual<=.04?{...result,projected:!result.reachable,pathResidual}:null;
}

// Render-only conservative body envelope checks. A box is authored from
// actual fixture geometry, not an actor-dependent correction. Optional yaw
// describes an upright oriented box; min/max are in its rotated frame about
// the fixture origin. Omitted yaw retains the original axis-aligned contract.
// This keeps a hinged sweep conservative without filling its empty corners.
// Segment
// proxies are sampled at <=20 mm with half-step padding, so the gap
// calculation cannot miss an intervening point of the centreline.
// This is a conservative proxy check, not a skinned collision solver.
export function storageBodyProxyClearance(boxes,segments){
 if(!Array.isArray(boxes)||!boxes.length||boxes.length>16||
    boxes.some(b=>!triple(b?.min)||!triple(b?.max)||b.min.some((v,i)=>v>=b.max[i])||
      (b.yaw!==undefined&&(!Number.isFinite(b.yaw)||Math.abs(b.yaw)>180)))||
    !Array.isArray(segments)||!segments.length||
    segments.some(s=>!triple(s?.a)||!triple(s?.b)||!Number.isFinite(s.radius)||s.radius<=0||s.radius>.3))return null;
 const frames=boxes.map(b=>{const a=(b.yaw??0)*Math.PI/180;return {b,c:Math.cos(a),q:Math.sin(a)};});
 let gap=Infinity,limiting=null;
 for(const s of segments){
  const length=Math.hypot(...s.a.map((v,i)=>v-s.b[i])),steps=Math.max(1,Math.ceil(length/.020)),padding=length/(2*steps);
  for(let i=0;i<=steps;i++){
   const p=s.a.map((v,j)=>v+(s.b[j]-v)*i/steps);
   for(let j=0;j<boxes.length;j++){
    const {b,c,q}=frames[j],local=[c*p[0]-q*p[2],p[1],q*p[0]+c*p[2]];
    const d=Math.hypot(...local.map((v,k)=>Math.max(b.min[k]-v,0,v-b.max[k])))-s.radius-padding;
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


// Same measured-section/absolute joint direction principle as the existing
// cooking grip. Storage uses the actual declared rectangular bar, not the
// spoon's hardcoded section or a per-resident curl. Metres in handle axes:
// [across the bar, palm-forward, inward]. This is a bone-centreline proxy;
// skinned pads and the terminal CAS skin surface still need qualification.
export const STORAGE_FINGER_PAD=.006;
const add3=(a,b)=>a.map((v,i)=>v+b[i]),sub3=(a,b)=>a.map((v,i)=>v-b[i]),mul3=(a,s)=>a.map(v=>v*s);
const len3=a=>Math.hypot(...a),unit3=a=>{const l=len3(a);return l>1e-9?mul3(a,1/l):null;};
const angle3=(a,b)=>{const u=unit3(a),v=unit3(b);return u&&v?Math.acos(Math.max(-1,Math.min(1,dot(u,v))))*180/Math.PI:NaN;};
const rad=d=>d*Math.PI/180;
// Exact minimum over the piecewise quadratic point-to-box distance along a
// segment, including crossings between sampled endpoints. No sparse ray
// approximation and no missed intersection between bone joints.
export function storageSegmentBoxGap(a,b,half){
 if(![a,b,half].every(triple)||half.some(x=>x<=0))return null;
 const d=sub3(b,a),cuts=[0,1];
 for(let k=0;k<3;k++)if(Math.abs(d[k])>1e-12)for(const edge of [-half[k],half[k]]){
  const t=(edge-a[k])/d[k];if(t>0&&t<1)cuts.push(t);
 }
 cuts.sort((x,y)=>x-y);
 const dist=t=>Math.hypot(...a.map((v,i)=>Math.max(0,Math.abs(v+t*d[i])-half[i])));
 let result=Math.min(dist(0),dist(1));
 for(let j=1;j<cuts.length;j++){
  const lo=cuts[j-1],hi=cuts[j],mid=(lo+hi)/2;let aa=0,bb=0;
  for(let k=0;k<3;k++){
   const x=a[k]+mid*d[k];
   if(Math.abs(x)>half[k]){const e=a[k]-Math.sign(x)*half[k];aa+=d[k]*d[k];bb+=e*d[k];}
  }
  result=Math.min(result,dist(lo),dist(hi),aa>1e-16?dist(Math.max(lo,Math.min(hi,-bb/aa))):dist(mid));
 }
 return result;
}
function gripHalf(section,span,back){
 if(!Array.isArray(section)||section.length!==2||section.some(v=>!Number.isFinite(v)||v<.008||v>.05)||
   !Number.isFinite(span)||span<.08||span>.8||!Number.isFinite(back)||back<.035||back>.5)return null;
 return [span/2,section[0]/2,section[1]/2];
}
export function storageDigitEvidence(points,section,span,back,thumb=false){
 const half=gripHalf(section,span,back),pad=STORAGE_FINGER_PAD;
 if(!half||!Array.isArray(points)||points.length<3||points.length>4||!points.every(triple))return null;
 let gap=Infinity,spanSafe=true,backSafe=true;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],d=sub3(b,a);gap=Math.min(gap,storageSegmentBoxGap(a,b,half));
  // The declared clear span excludes the end supports. Beyond the front
  // face, no digit segment may enter their envelope or the backing panel.
  const relevant=[a,b].filter(p=>p[2]>=-half[2]-pad);
  if(Math.abs(d[2])>1e-12){const t=(-half[2]-pad-a[2])/d[2];if(t>0&&t<1)relevant.push(add3(a,mul3(d,t)));}
  if(relevant.some(p=>Math.abs(p[0])>half[0]-pad+1e-7))spanSafe=false;
  if(Math.max(a[2],b[2])>half[2]+back-pad+1e-7)backSafe=false;
 }
 const lengths=points.slice(1).map((p,i)=>len3(sub3(p,points[i]))),bend=angle3(sub3(points[1],points[0]),sub3(points[2],points[1]));
 const opposed=thumb?points.slice(1).some(p=>p[1]<=-half[1]-pad+1e-7):
   points.slice(1).some(p=>p[2]>=half[2]+pad-1e-7);
 return {gap,spanSafe,backSafe,opposed,bend,lengths,
  ready:lengths.every(v=>v>=.004&&v<=.15)&&Number.isFinite(bend)&&bend>=(thumb?15:25)&&bend<=130&&gap>=pad-1e-7&&gap<=.014&&spanSafe&&backSafe&&opposed};
}
// A bounded, geometry-parameterized fit. Keep the two real phalanx lengths
// and (when present) the actual third child length. CAS terminal guide is a
// direction only, reconstructed from its skin bind axis by the adapter.
export function fitStorageDigit({base,lengths,section,span,back,thumb=false}={}){
 const half=gripHalf(section,span,back),pad=STORAGE_FINGER_PAD;
 if(!half||!triple(base)||!Array.isArray(lengths)||![2,3].includes(lengths.length)||
    lengths.some(v=>!Number.isFinite(v)||v<.004||v>.15))return null;
 let best=null,score=Infinity;
 function evaluate(middle,end,direction){
  const points=[base,middle,end];if(lengths.length===3)points.push(add3(end,mul3(direction,lengths[2])));
  const e=storageDigitEvidence(points,section,span,back,thumb);if(!e?.ready)return;
  const terminalBend=angle3(sub3(end,middle),direction);
  if(!Number.isFinite(terminalBend)||terminalBend<15||terminalBend>110)return;
  const cost=Math.abs(e.gap-.008)*100+Math.abs(e.bend-75)/200+Math.abs(terminalBend-55)/300+
   Math.abs(end[0]-base[0])*.4;
  if(cost<score){score=cost;best={middle,end,direction,points,evidence:e,terminalBend};}
 }
 if(!thumb){
  // Absolute flexion directions around the bar, rather than cumulative
  // Euler offsets. A small abduction range accommodates the true knuckles.
  for(const side of [0,-.15,.15]){
   const dir=a=>[side,Math.sqrt(1-side*side)*Math.cos(rad(a)),Math.sqrt(1-side*side)*Math.sin(rad(a))];
   for(let first=40;first<=110;first+=10)for(let bend=30;bend<=120;bend+=10){
    const second=first+bend,middle=add3(base,mul3(dir(first),lengths[0])),end=add3(middle,mul3(dir(second),lengths[1]));
    for(let terminal=25;terminal<=95;terminal+=10)evaluate(middle,end,dir(second+terminal));
   }
  }
 }else{
  // Oppose the curled digits on the upper side of the bar. The same
  // measured two-bone circle construction as the existing reach solver,
  // with a bounded 3D pole set for thumb abduction, never a fixed thumb
  // length or a rig-specific Euler angle.
  const bound=half[0]-pad,clampA=x=>Math.max(-bound,Math.min(bound,x));
  const across=[clampA(base[0]),clampA(base[0]*.6),clampA(base[0]*.2),0];
  const dirs=[[1,0,0],[-1,0,0],[0,-1,0],[0,0,-1],[0,0,1],[0,-1,-1],[1,-1,0],[-1,-1,0]];
  for(const a of across)for(const f of [-half[1]-pad,-half[1]-pad-.004,-half[1]-pad-.009])
   for(const n of [-half[2]-pad,-half[2]-pad-.005,0,half[2]+pad]){
    const end=[a,f,n],delta=sub3(end,base),distance=len3(delta),u=unit3(delta);
    if(!u||distance<=Math.abs(lengths[0]-lengths[1])+1e-6||distance>=(lengths[0]+lengths[1])*.995)continue;
    const along=(lengths[0]**2-lengths[1]**2+distance**2)/(2*distance),height=Math.sqrt(Math.max(0,lengths[0]**2-along**2));
    for(const pole of dirs){
     const perpendicular=unit3(sub3(pole,mul3(u,dot(pole,u))));if(!perpendicular)continue;
     const middle=add3(add3(base,mul3(u,along)),mul3(perpendicular,height));
     for(const raw of [[-Math.sign(a)||1,0,0],[-Math.sign(a)||1,0,-.6],[-Math.sign(a)||1,-.4,.4],[0,-1,0],[0,0,-1],[0,0,1],[0,-1,-1]]){
      const direction=unit3(raw);evaluate(middle,end,direction);
     }
    }
   }
 }
 return best;
}
