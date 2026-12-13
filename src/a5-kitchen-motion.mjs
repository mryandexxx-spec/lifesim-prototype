import {fittedCookProfile} from './cook-workspace-profile.mjs';
/** Render-only kitchen choreography. Real native actions and installed
 * furniture geometry own all targets; the shared two-bone solver owns reach.
 * No kitchen stock, time, XP, movement or persisted fields are changed.
 */
import {ACTIONS} from './simulation.js';
import {resolveActionFurniture,rotateLocal,furnitureActionApproach} from './furniture-catalog.js';
import {fixtureContactLayout} from './furniture-transform.js';
import {FRIDGE_LAYOUT,fridgeActionFrame} from './fridge-interaction.js';
import {outdoorGrill} from './grill-r1.js';
import {diningPlatePosition} from './dining.js';
import {solveTwoBoneTargets} from './interaction-anchors.js';
import {hasFittedPrep,beginPrepBoardStroke,prepStrokePoint,prepBoardReceipt} from './prep-board-visual.mjs';
import {washProfileForSku,createWashWorkspace} from './wash-workspace.mjs';
// One immutable catalog resource per application; per-actor instances share it.

/** B2.1 cookware and bounded render-only cooking pose/grip repair.
 * Navigation roots, fixture dimensions and native action timing stay
 * authoritative. Per-app GLBs and per-owner transient visual instances.
 */
export const COPPER_COOKWARE=Object.freeze({
 pot:Object.freeze({url:'./assets/props/copper-pot-a1-f8886e25.glb',vertices:328,triangles:228,
  center:Object.freeze([.256038538104774,.985,-.10038538609]),scale:Object.freeze([.60,.50,.60])}),
 spoon:Object.freeze({url:'./assets/props/copper-spoon-a1-73510947.glb',vertices:100,triangles:56,
  scale:Object.freeze([1.10,.70,.55]),handle:Object.freeze([.28,.0144,0]),bowl:Object.freeze([-.19288,.0144,0]),
  target:Object.freeze([.25,1.165,-.14]),handleRadius:.008})
});
// Both measured stove surfaces use this exact accepted pot and grasp.
// Other cookers retain their existing presentation until separately qualified.
export function hasFittedCookware(sku){
 return fittedCookProfile(sku)!==null;
}
// Cooking-only contact section in metres after the immutable spoon scale.
// The source shaft is bounded by these half extents; retain a 6 mm bone
// centre clearance for the finger pad. This is a geometric proxy, not a
// claim that every skinned hand vertex has been collision-qualified.
const COOK_HANDLE_SECTION=Object.freeze({width:.01787,thickness:.007,pad:.006});
function cookPointSegmentDistance(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;
 const t=den>1e-16?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;
 return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
}
function cookSegmentSectionDistance(a,b,width,thickness){
 // Exact distance between a 2D bone segment and the solid shaft rectangle.
 // First reject intersection by clipping, then compare the endpoint and
 // corner distances; no sparse point samples can miss a crossing.
 const half=[width,thickness];let low=0,high=1,intersects=true;
 for(let i=0;i<2;i++){
  const d=b[i]-a[i];
  if(Math.abs(d)<1e-12){if(a[i]<-half[i]||a[i]>half[i]){intersects=false;break;}}
  else{
   const first=(-half[i]-a[i])/d,last=(half[i]-a[i])/d;
   low=Math.max(low,Math.min(first,last));high=Math.min(high,Math.max(first,last));
   if(low>high){intersects=false;break;}
  }
 }
 if(intersects)return 0;
 const point=p=>Math.hypot(Math.max(0,Math.abs(p[0])-width),Math.max(0,Math.abs(p[1])-thickness));
 let result=Math.min(point(a),point(b));
 for(const x of [-width,width])for(const y of [-thickness,thickness])
  result=Math.min(result,cookPointSegmentDistance([x,y],a,b));
 return result;
}
function fitCookFingerSection(base,upper,lower,tipLength=null){
 const {width:w,thickness:h,pad}=COOK_HANDLE_SECTION;
 if(![...base,upper,lower].every(Number.isFinite)||upper<.005||lower<.005)return null;
 // Longer fingers reach the top. Shorter fingers close around the front
 // corner. These few bounded geometric candidates are cached per finger.
 const candidates=[
  [w*.45,h+pad],[w*.60,h+1.6*pad],[w+.70*pad,h+1.2*pad],
  [w*.25,h+1.5*pad],[w*.85,h+1.5*pad],[w+1.25*pad,h+1.5*pad],
  [w*.45,h+2*pad],[w+1.25*pad,h+2*pad],
  // Candidate 9 retains its qualified planar contact. A shorter native
  // finger uses the separate three-dimensional fallback below.
  [w+2.5*pad,h+pad+.0005]
 ];
 for(let i=0;i<candidates.length;i++){
  const end=candidates[i],dx=end[0]-base[0],dy=end[1]-base[1],d=Math.hypot(dx,dy);
  if(d<=Math.abs(upper-lower)+1e-6||d>=(upper+lower)*.995)continue;
  const ux=dx/d,uy=dy/d,along=(upper*upper-lower*lower+d*d)/(2*d);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  const options=[1,-1].map(sign=>[base[0]+ux*along+sign*uy*height,base[1]+uy*along-sign*ux*height]);
  const middle=options[0][0]>=options[1][0]?options[0]:options[1];
  const first=Math.atan2(middle[1]-base[1],middle[0]-base[0])*180/Math.PI;
  const second=Math.atan2(end[1]-middle[1],end[0]-middle[0])*180/Math.PI;
  const bend=Math.abs(((second-first+540)%360)-180);
  if(first<-5||first>105||bend<35||bend>130)continue;
  let clearance=Math.min(cookSegmentSectionDistance(base,middle,w,h),cookSegmentSectionDistance(middle,end,w,h));
  const terminal=180;
  if(i>=8&&Number.isFinite(tipLength)&&tipLength>=.005){
   const angle=terminal*Math.PI/180;
   const tip=[end[0]+Math.cos(angle)*tipLength,end[1]+Math.sin(angle)*tipLength];
   clearance=Math.min(clearance,cookSegmentSectionDistance(end,tip,w,h));
  }
  if(clearance<pad-1e-7)continue;
  // These qualified candidates keep the terminal segment across the top.
  return {middle,end,candidate:i+1,clearance,angles:[first,second,terminal],bend};
 }
 return null;
}

// Cooking-only fallback for the actual outer finger after the planar fits
// fail. The second depth follows one measured proximal length from its MCP
// when the calibrated palm offset makes the first shaft-relative depth unreachable.
function fitCookShortFinger(base,upper,lower,tipLength){
 const {width:w,thickness:h,pad}=COOK_HANDLE_SECTION;
 if(base.length!==3||![...base,upper,lower,tipLength].every(Number.isFinite)||
  upper<.005||lower<.005||tipLength<.005)return null;
 const sideShift=Math.min(.004,upper*.3,lower*.3);
 const depths=[-.008,base[2]+upper];
 for(let variant=0;variant<depths.length;variant++){
  const end=[base[0]-sideShift,.034,depths[variant]];
  const delta=end.map((v,k)=>v-base[k]),distance=Math.hypot(...delta);
  if(distance<=Math.abs(upper-lower)+1e-6||distance>=(upper+lower)*.995)continue;
  const direction=delta.map(v=>v/distance);
  const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  const pole=direction.map((v,k)=>(k===1?1:0)-v*direction[1]),poleLength=Math.hypot(...pole);
  if(poleLength<1e-6)continue;
  const middle=base.map((v,k)=>v+direction[k]*along+pole[k]*height/poleLength);
  const terminalLength=Math.hypot(.4,.85,.3),terminalDirection=[-.4,-.85,-.3].map(v=>v/terminalLength);
  const first=middle.map((v,k)=>(v-base[k])/upper),second=end.map((v,k)=>(v-middle[k])/lower);
  const degrees=dot=>Math.acos(Math.max(-1,Math.min(1,dot)))*180/Math.PI;
  const bend=degrees(first.reduce((sum,v,k)=>sum+v*second[k],0));
  const terminalBend=degrees(second.reduce((sum,v,k)=>sum+v*terminalDirection[k],0));
  const firstAngle=Math.atan2(first[2],first[1])*180/Math.PI;
  const abduction=Math.asin(Math.min(1,Math.abs(first[0])))*180/Math.PI;
  if(firstAngle<-5||firstAngle>105||bend<35||bend>130||terminalBend>85||abduction>25)continue;
  const tip=end.map((v,k)=>v+terminalDirection[k]*tipLength);
  // Retain the same 6 mm conservative infinite-section clearance, now for
  // all three measured segments. The source skin is checked independently.
  const clearance=Math.min(cookSegmentSectionDistance(base.slice(1),middle.slice(1),w,h),
   cookSegmentSectionDistance(middle.slice(1),end.slice(1),w,h),
   cookSegmentSectionDistance(end.slice(1),tip.slice(1),w,h));
  if(clearance<pad-1e-7)continue;
  return {middle,end,candidate:10+variant,clearance,bend,terminalBend,abduction,sideShift,
   angles:[firstAngle,Math.atan2(second[2],second[1])*180/Math.PI,
    Math.atan2(terminalDirection[2],terminalDirection[1])*180/Math.PI],
   terminalDirection,padDirection:[1,0,0],tailCurl:true};
 }
 return null;
}

// Cooking-only Pinky corner after the nine qualified planar fits fail. A real terminal child completes the turn over the corner.
function fitCookFingerCorner(base,upper,lower,tipLength){
 const {width:w,thickness:h,pad}=COOK_HANDLE_SECTION;
 if(base.length!==3||![...base,upper,lower,tipLength].every(Number.isFinite)||
  upper<.005||lower<.005||tipLength<.005)return null;
 const end=[base[0],.034,.008],dx=end[1]-base[1],dy=end[2]-base[2],distance=Math.hypot(dx,dy);
 if(distance<=Math.abs(upper-lower)+1e-6||distance>=(upper+lower)*.995)return null;
 const ux=dx/distance,uy=dy/distance;
 const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
 const height=Math.sqrt(Math.max(0,upper*upper-along*along));
 const options=[1,-1].map(sign=>[base[0],base[1]+ux*along+sign*uy*height,
  base[2]+uy*along-sign*ux*height]);
 const middle=options[0][1]>=options[1][1]?options[0]:options[1];
 const first=Math.atan2(middle[2]-base[2],middle[1]-base[1])*180/Math.PI;
 const second=Math.atan2(end[2]-middle[2],end[1]-middle[1])*180/Math.PI;
 const terminal=160,radians=terminal*Math.PI/180;
 const bend=Math.abs(((second-first+540)%360)-180);
 const terminalBend=Math.abs(((terminal-second+540)%360)-180);
 if(first<-5||first>105||bend<35||bend>130||terminalBend>85)return null;
 const terminalDirection=[0,Math.cos(radians),Math.sin(radians)];
 const tip=end.map((v,k)=>v+terminalDirection[k]*tipLength);
 const clearance=Math.min(cookSegmentSectionDistance(base.slice(1),middle.slice(1),w,h),
  cookSegmentSectionDistance(middle.slice(1),end.slice(1),w,h),
  cookSegmentSectionDistance(end.slice(1),tip.slice(1),w,h));
 if(clearance<pad-1e-7)return null;
 // The diagonal pad points toward the side/top of the finite shaft. The
 // source proof retains all weights and checks the qualified Pinky skin region.
 // tailCurl currently selects the shared spatial-target code path; cornerWrap
 // distinguishes this corner fit from the separate Pinky tail pose.
 return {middle,end,candidate:12,clearance,bend,terminalBend,abduction:0,sideShift:0,
  angles:[first,second,terminal],terminalDirection,padDirection:[-1,0,-1],tailCurl:true,cornerWrap:true};
}

// Source-qualified Index, Middle and Ring wraps for the admitted native skins
// after their outward palm correction. A real terminal child completes the
// corner; longer fingers use the higher target and the calibrated pad direction.
function fitCookNativeCorner(base,upper,lower,tipLength,topPadDirection){
 const {width:w,thickness:h,pad}=COOK_HANDLE_SECTION;
 if(!Array.isArray(topPadDirection)||topPadDirection.length!==3||!topPadDirection.every(Number.isFinite)||
  Math.hypot(...topPadDirection)<1e-6)return null;
 if(base.length!==3||![...base,upper,lower,tipLength].every(Number.isFinite)||
  upper<.005||lower<.005||tipLength<.005)return null;
 const candidates=[{normal:h+pad,terminal:165,candidate:13},{normal:.008,terminal:160,candidate:12}];
 for(const candidate of candidates){
 const end=[base[0],.034,candidate.normal],dx=end[1]-base[1],dy=end[2]-base[2],distance=Math.hypot(dx,dy);
 if(distance<=Math.abs(upper-lower)+1e-6||distance>=(upper+lower)*.995)continue;
 const ux=dx/distance,uy=dy/distance;
 const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
 const height=Math.sqrt(Math.max(0,upper*upper-along*along));
 const options=[1,-1].map(sign=>[base[0],base[1]+ux*along+sign*uy*height,
  base[2]+uy*along-sign*ux*height]);
 const middle=options[0][1]>=options[1][1]?options[0]:options[1];
 const first=Math.atan2(middle[2]-base[2],middle[1]-base[1])*180/Math.PI;
 const second=Math.atan2(end[2]-middle[2],end[1]-middle[1])*180/Math.PI;
 const terminal=candidate.terminal,radians=terminal*Math.PI/180;
 const bend=Math.abs(((second-first+540)%360)-180);
 const terminalBend=Math.abs(((terminal-second+540)%360)-180);
 if(first<-5||first>105||bend<35||bend>130||terminalBend>85)continue;
 const terminalDirection=[0,Math.cos(radians),Math.sin(radians)];
 const tip=end.map((v,k)=>v+terminalDirection[k]*tipLength);
 const clearance=Math.min(cookSegmentSectionDistance(base.slice(1),middle.slice(1),w,h),
  cookSegmentSectionDistance(middle.slice(1),end.slice(1),w,h),
  cookSegmentSectionDistance(end.slice(1),tip.slice(1),w,h));
 if(clearance<pad-1e-7)continue;
 // The diagonal pad points toward the side/top of the finite shaft. The
 // source proof retains all weights and checks all three top-finger regions.
 // tailCurl selects the shared spatial-target path; nativeTopWrap marks this
 // calibrated policy separately from the Pinky corner and tail fits.
 return {middle,end,candidate:candidate.candidate,clearance,bend,terminalBend,abduction:0,sideShift:0,
  angles:[first,second,terminal],terminalDirection,padDirection:candidate.candidate===13?topPadDirection:[-1,0,-1],
  tailCurl:true,nativeTopWrap:true,cornerWrap:true};
 }
 return null;
}

// The admitted short-thumb native hand needs its actual Ring terminal skin
// to close toward the shaft. Its measured proximal links use an outer
// bend so the distal source pad can approach without embedding the skin.
// This source-qualified Ring-only fit keeps the same bone clearance and
// joint limits as the other native wraps, with no change to palm or tool.
function fitCookShortRing(base,upper,lower,tipLength){
 const {width:w,thickness:h,pad}=COOK_HANDLE_SECTION;
 if(base.length!==3||![...base,upper,lower,tipLength].every(Number.isFinite)||
  upper<.005||lower<.005||tipLength<.005)return null;
 const end=[base[0],.055,-.009],dx=end[1]-base[1],dy=end[2]-base[2],distance=Math.hypot(dx,dy);
 if(distance<=Math.abs(upper-lower)+1e-6||distance>=(upper+lower)*.995)return null;
 const ux=dx/distance,uy=dy/distance;
 const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
 const height=Math.sqrt(Math.max(0,upper*upper-along*along));
 const options=[1,-1].map(sign=>[base[0],base[1]+ux*along+sign*uy*height,
  base[2]+uy*along-sign*ux*height]);
 const middle=options[0][1]>=options[1][1]?options[0]:options[1];
 const first=Math.atan2(middle[2]-base[2],middle[1]-base[1])*180/Math.PI;
 const second=Math.atan2(end[2]-middle[2],end[1]-middle[1])*180/Math.PI;
 const terminal=155,radians=terminal*Math.PI/180;
 const bend=Math.abs(((second-first+540)%360)-180);
 const terminalBend=Math.abs(((terminal-second+540)%360)-180);
 if(first<-5||first>105||bend<35||bend>130||terminalBend>85)return null;
 const terminalDirection=[0,Math.cos(radians),Math.sin(radians)];
 const tip=end.map((v,k)=>v+terminalDirection[k]*tipLength);
 const clearance=Math.min(cookSegmentSectionDistance(base.slice(1),middle.slice(1),w,h),
  cookSegmentSectionDistance(middle.slice(1),end.slice(1),w,h),
  cookSegmentSectionDistance(end.slice(1),tip.slice(1),w,h));
 if(clearance<pad-1e-7)return null;
 return {middle,end,candidate:14,clearance,bend,terminalBend,abduction:0,sideShift:0,
  angles:[first,second,terminal],terminalDirection,padDirection:[-.5,0,-1],
  tailCurl:true,nativeTopWrap:true,cornerWrap:true};
}

function fitCookThumbSection(base,upper,lower,tipLength=null){
 const {width:w,thickness:h,pad}=COOK_HANDLE_SECTION;
 if(base.length!==3||![...base,upper,lower].every(Number.isFinite)||upper<.005||lower<.005)return null;
 // Oppose the four fingers at the back/top corner of the actual shaft.
 // A is along the handle toward its bowl; F/N span its cross-section.
 // Short native thumbs cannot reach the top corner. The third candidate
 // opposes the back/lower corner while keeping the same clearance gate.
 // A short native thumb whose base is farther behind the handle than its
 // two proximal links can span needs its actual distal skin to oppose the
 // fingers. Its long terminal mesh must fold across the underside, not run
 // out along the tapered butt. Existing longer/CAS fits keep their branch.
 const oppose=Number.isFinite(tipLength)&&tipLength>=.005&&-base[1]>upper+lower;
 const candidates=[[-.010,-.020,h+pad],[0,-.020,h+pad],[.005,-.024,-.010]];
 if(oppose)candidates.unshift([.005,-.026,-.020]);
 for(let i=0;i<candidates.length;i++){
  const end=candidates[i],delta=end.map((v,k)=>v-base[k]),distance=Math.hypot(...delta);
  if(distance<=Math.abs(upper-lower)+1e-6||distance>=(upper+lower)*.985)continue;
  const direction=delta.map(v=>v/distance);
  const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  // The positive palm normal chooses the outside knee, independently of
  // an idle clip's thumb orientation. No cumulative Euler curl is used.
  const pole=direction.map((v,k)=>(k===2?1:0)-v*direction[2]),poleLength=Math.hypot(...pole);
  if(poleLength<1e-6)continue;
  const middle=base.map((v,k)=>v+direction[k]*along+pole[k]*height/poleLength);
  const first=middle.map((v,k)=>(v-base[k])/upper),second=end.map((v,k)=>(v-middle[k])/lower);
  const degrees=dot=>Math.acos(Math.max(-1,Math.min(1,dot)))*180/Math.PI;
  const opposed=oppose&&i===0;
  const terminalDirection=opposed?[-Math.SQRT1_2,Math.SQRT1_2,0]:null;
  const bend=degrees(first.reduce((sum,v,k)=>sum+v*second[k],0));
  const terminalBend=opposed?degrees(second.reduce((sum,v,k)=>sum+v*terminalDirection[k],0)):degrees(-second[0]);
  if(bend<25||bend>110||terminalBend>75)continue;
  let clearance=Math.min(cookSegmentSectionDistance(base.slice(1),middle.slice(1),w,h),
   cookSegmentSectionDistance(middle.slice(1),end.slice(1),w,h));
  if(opposed){
   const tip=end.map((v,k)=>v+tipLength*terminalDirection[k]);
   clearance=Math.min(clearance,cookSegmentSectionDistance(end.slice(1),tip.slice(1),w,h));
  }
  if(clearance<pad-1e-7)continue;
  // The unchanged branch continues across the back face along -A. The
  // short-thumb branch folds the real distal segment toward +F and fixes
  // its source bind palm-normal roll so the visible pad faces the handle.
  return {middle,end,candidate:opposed?4:i+1-(oppose?1:0),clearance,bend,terminalBend,
   terminalDirection,padOpposition:opposed,reachRatio:distance/(upper+lower)};
 }
 return null;
}

const copperResources=new WeakMap(),copperPots=new WeakMap(),copperSpoons=new WeakMap();
function copperResource(pc,app,spec){
 let bank=copperResources.get(app);
 if(!bank){bank=new Map();copperResources.set(app,bank);}
 if(bank.has(spec.url))return bank.get(spec.url);
 const asset=new pc.Asset(spec.url,'container',{url:spec.url}),r={asset,failed:false};
 bank.set(spec.url,r);asset.once('error',()=>{r.failed=true;});
 app.assets.add(asset);app.assets.load(asset);return r;
}
function copperVisual(pc,app,owner,name,spec,mark=null){
 const root=new pc.Entity(name);owner.addChild(mark?mark(root):root);root.enabled=false;
 const record={root,model:null,disposed:false};root.once('destroy',()=>{record.disposed=true;});
 const res=copperResource(pc,app,spec);
 res.asset.ready(()=>{
  if(record.disposed||record.model||res.failed||!root.parent)return;
  let model;
  try{
   model=res.asset.resource.instantiateRenderEntity();
   const mi=model.findComponents('render').flatMap(c=>c.meshInstances||[]);
   if(mi.length!==1)throw Error('cookware mesh count');
   const p=[],indices=[];mi[0].mesh.getPositions(p);mi[0].mesh.getIndices(indices);
   if(p.length!==spec.vertices*3||indices.length!==spec.triangles*3||p.some(x=>!Number.isFinite(x)))throw Error('cookware geometry');
   root.addChild(model);record.model=model;
  }catch(e){model?.destroy();console.warn('Copper cookware admission failed',e);}
 });
 return record;
}
export function attachCopperPot(pc,app,fixture,fallback,mark){
 if(copperPots.has(fixture))return;
 const r=copperVisual(pc,app,fixture,'LifeSim copper cooking pot',COPPER_COOKWARE.pot,mark);
 r.root.setLocalPosition(...COPPER_COOKWARE.pot.center);
 r.root.setLocalScale(...COPPER_COOKWARE.pot.scale);
 r.root.setLocalEulerAngles(0,90,0);
 r.fallback=fallback;copperPots.set(fixture,r);
}
export function syncCopperPot(fixture,fallback,active,useA2){
 const r=copperPots.get(fixture),selected=!!(active&&useA2&&r?.model&&!r.disposed);
 if(r)r.root.enabled=selected;
 if(fallback)fallback.enabled=!!active&&!selected;
 return selected;
}
function ensureCopperSpoon(pc,root){
 if(copperSpoons.has(root))return;
 const app=pc.Application?.getApplication?.();if(!app?.assets||!pc.Asset)return;
 const fallback=[...root.children];
 const r=copperVisual(pc,app,root,'LifeSim copper cooking spoon',COPPER_COOKWARE.spoon);
 r.fallback=fallback;copperSpoons.set(root,r);
}
function syncCopperSpoon(pc,root,fixture,grip,poseRotation=null){
 const r=copperSpoons.get(root);if(!r)return false;
 const pot=fixture&&copperPots.get(fixture),spec=COPPER_COOKWARE.spoon;
 let selected=false;
 if(grip&&pot?.root.enabled&&r.model&&!r.disposed){
  const ws=root.getWorldTransform().getScale(),target=fixture.getWorldTransform().transformPoint(new pc.Vec3(...spec.target));
  const d=target.sub(grip);
  // Fixed utensil dimensions and handle anchor. Only its prop orientation
  // follows the measured palm toward the pot; no IK or per-frame stretching.
  if([ws.x,ws.y,ws.z].every(v=>Number.isFinite(v)&&v>0)&&Math.max(ws.x,ws.y,ws.z)-Math.min(ws.x,ws.y,ws.z)<.005&&d.length()>.05){
   d.normalize();
   const yaw=Math.atan2(d.x,d.z)*180/Math.PI,pitch=-Math.asin(Math.max(-1,Math.min(1,d.y)))*180/Math.PI;
   const q=poseRotation?.clone()||new pc.Quat().setFromEulerAngles(pitch,yaw,0).mul(new pc.Quat().setFromEulerAngles(0,90,0));
   const offset=q.transformVector(new pc.Vec3(...spec.handle.map((v,i)=>v*spec.scale[i])));
   r.root.setLocalScale(spec.scale[0]/ws.x,spec.scale[1]/ws.y,spec.scale[2]/ws.z);
   r.root.setRotation(q);r.root.setPosition(grip.clone().sub(offset));
   selected=true;
  }
 }
 r.root.enabled=selected;
 for(const child of r.fallback)child.enabled=!selected;
 return selected;
}

const KNIFE_URL='./assets/props/chef-knife-a2-b7ca78a3.glb';
const knifeAssets=new WeakMap();
function chefKnifeAsset(pc){
 const app=pc.Application?.getApplication?.();
 if(!app?.assets||!pc.Asset)return null;
 if(knifeAssets.has(app))return knifeAssets.get(app);
 const asset=new pc.Asset('LifeSim chef knife A1','container',{url:KNIFE_URL});
 const record={asset,failed:false};
 knifeAssets.set(app,record);
 asset.once('error',()=>{record.failed=true;});
 app.assets.add(asset);app.assets.load(asset);
 return record;
}
// Actual adapted handle midpoint, in the unchanged A2 knife root frame.
const KNIFE_HANDLE_CENTER=Object.freeze([0,.0064,-.018]);
const PREP_STROKE_SAMPLES=Object.freeze(Array.from({length:48},(_,i)=>Object.freeze([Math.sin(i*2*Math.PI/48),Math.cos(i*2*Math.PI/48)])));
const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const point=(item,x,y,z)=>{const v=rotateLocal(x,z,item.yaw);return {x:item.x+v.x,y,z:item.z+v.z}};
const angle=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z)*180/Math.PI;
export function kitchenMotionFrame(world,actor){
 const a=actor?.action;
 if(a?.phase!=='using'||!Number.isFinite(a.elapsed)||a.elapsed<0||!actor.position)return null;
 const fridge=a.id==='fridge'||a.id==='cook'&&['taking','storing'].includes(a.cookStage)||
 a.id==='grill'&&a.grillStage==='storing'||a.id==='dining'&&a.diningStage==='taking';
 if(fridge){
  if(!resolveActionFurniture(world,'fridge'))return null;
  const layout=fixtureContactLayout(world,'fridge',FRIDGE_LAYOUT);
  if(!layout?.handle||!valid(layout.shelfTarget))return null;
  return {kind:'fridge',yaw:angle(actor.position,layout.handle),frame:fridgeActionFrame(a,ACTIONS.fridge.duration),layout};
 }
 if(a.id==='dining'&&a.diningStage==='eating'&&a.portionTaken){
  if(!a.targetInstanceId||!a.diningSeatInstanceId)return null;
  const plate=diningPlatePosition(world,a.targetInstanceId,a.diningSeatInstanceId);
  return valid(plate)?{kind:'meal',frame:{elapsed:a.elapsed,plate,targetId:a.targetInstanceId,seatId:a.diningSeatInstanceId}}:null;
 }
 const kind=a.id==='cook'&&a.cookStage==='preparing'?'prep':a.id==='cook'&&a.cookStage==='cooking'?'cook':
 a.id==='grill'&&a.grillStage==='cooking'?'grill':a.id==='wash'?'wash':a.id==='prep'?'prep':null;
 if(!kind)return null;
 const item=kind==='grill'?outdoorGrill(world,a.targetInstanceId):
 resolveActionFurniture(world,kind,kind==='prep'&&a.id==='cook'?a.prepInstanceId:a.targetInstanceId);
 if(!item||!Number.isFinite(item.x)||!Number.isFinite(item.z))return null;
 if(kind!=='grill'&&!furnitureActionApproach(world,kind,item.instanceId))return null;
 const t=a.elapsed*2*Math.PI/(kind==='prep'?1.5:kind==='cook'?3.2:kind==='grill'?3.8:2.4);
 // Markers correspond to the existing front rim/work surface; utensils extend
 // from the grip into the worktop rather than forcing unreachable wrists.
 const y=kind==='grill'?-.53+1.115:kind==='prep'?.98:kind==='wash'?1.00:1.04;
 const right=point(item,.13+(kind==='prep'?.045:.085)*Math.sin(t),y+.11+(kind==='prep'?.075:.03)*Math.cos(t),-.49+.045*Math.cos(t));
 const left=point(item,-.19,y+.09,-.48+.025*Math.sin(t));
 return {kind,yaw:angle(actor.position,item),frame:{elapsed:a.elapsed,right,left,targetId:item.instanceId,sku:item.itemDefinitionId,yaw:angle(actor.position,item)}};
}
// The native late-write/complete-ancestry hold is an action capability,
 // not a furniture SKU-specific correction. Prep retains its existing admitted
 // geometry gate. Wash is still a legacy geometry baseline until food.clean
 // contact qualification, but its owned visual pose has the same lifecycle.
export function nativeStandingKitchenPrefab(s){
 if(s?.kind==='prep'&&hasFittedPrep(s.frame?.sku))return 'prep';
 if(s?.kind==='wash'&&typeof s.frame?.targetId==='string'&&s.frame.targetId)return 'sink';
 return null;
}
export function createKitchenOverlay(pc,a,names){
 const from=new pc.Vec3(),to=new pc.Vec3(),swing=new pc.Quat(),rotation=new pc.Quat();
 const mat=new pc.StandardMaterial();mat.diffuse=new pc.Color(.32,.23,.14);mat.update();
 const metal=new pc.StandardMaterial();metal.diffuse=new pc.Color(.67,.70,.70);metal.update();
 const ceramic=new pc.StandardMaterial();ceramic.diffuse=new pc.Color(.93,.92,.84);ceramic.update();
 const tools=new Map();
 const knifeAsset=chefKnifeAsset(pc),knifeRecords=new WeakMap();
 const qa=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('furniture')==='qa';
 const reportPrep=record=>{if(qa){window.__PrepTrial=record;window.__PrepTrialSequence=(window.__PrepTrialSequence||0)+1;}};
 let prepFixture=null,prepFixtureId=null,copperFixture=null,copperFixtureId=null;
 const legacyDigits=['Thumb','Index','Middle','Ring','Pinky'];
 const digits=legacyDigits.map((label,i)=>Array.from({length:a.prepVisualRoot?4:3},(_,j)=>
  a.prepVisualRoot?a.prepVisualRoot.findByName('mixamorig:RightHand'+label+(j+1)):names.get('finger'+(i+1)+'-'+(j+1)+'.R')));
 const hand=names.get('wrist.R'),gripBones=[hand,...digits.flatMap(d=>d.slice(0,3))].filter(Boolean);
 let gripWrites=null,cookLean=null,cookPose=null,cookArmWrites=null;
 let cookStance=null,prepStance=null,washWorkspace=null;
 const cookFingerFits=new WeakMap();
 const cookThumbFits=new WeakMap(),cookBindPadAxes=new WeakMap();
 const cookLeafAxes=new WeakMap();
 const qdot=(a,b)=>Math.abs(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w);
 function releaseGrip(){
  if(!gripWrites)return;
  // Do not overwrite a new animation sample that already owns the joint.
  for(const [bone,{before,after}] of gripWrites)if(after&&qdot(bone.getLocalRotation(),after)>.999999)bone.setLocalRotation(before);
  gripWrites=null;
 }
 function palmFrame(){
  if(!hand||digits.some(d=>d.slice(0,3).some(b=>!b)))throw Error('prep grip: missing real finger chain');
  const wrist=hand.getPosition().clone(),knuckles=digits.slice(1).map(d=>d[0].getPosition().clone());
  const across=new pc.Vec3().sub2(knuckles[0],knuckles[3]),width=across.length();
  const center=knuckles.reduce((sum,p)=>sum.add(p),new pc.Vec3()).mulScalar(.25);
  const forward=center.sub(wrist);across.normalize();
  forward.sub(across.clone().mulScalar(forward.dot(across)));
  const length=forward.length();forward.normalize();
  if(width<.015||length<.02||!Number.isFinite(width+length))throw Error('prep grip: degenerate actual palm');
  const normal=new pc.Vec3().cross(forward,across).normalize();
  return {wrist,across,forward,normal,width,length};
 }
 function palmCenter(frame,handleRadius=.01173){
  // Palm surface plus the actual handle half thickness; size follows the rig.
  return frame.wrist.clone().add(frame.forward.clone().mulScalar(frame.length*.72))
   .add(frame.normal.clone().mulScalar(frame.width*.16+handleRadius));
 }
 // The two admitted native skins use source-qualified clearance profiles.
 // This is a calibrated asset choice selected by real thumb geometry, not
 // a universal palm anatomy formula. CAS retains its original anchor.
 const cookPalmCalibrations=new WeakMap();
 function copperPalmCalibration(frame){
  if(!a.prepVisualRoot)return {outward:0,profile:'cas-original'};
  const cached=cookPalmCalibrations.get(hand);
  if(cached&&Math.abs(cached.width-frame.width)<1e-4&&Math.abs(cached.length-frame.length)<1e-4)
   return cached.profile;
  const thumb=digits[0];
  if(thumb.slice(0,4).length!==4||thumb.slice(0,4).some(b=>!b))return null;
  const points=thumb.map(b=>b.getPosition().clone());
  const upper=points[0].distance(points[1]),lower=points[1].distance(points[2]),terminal=points[2].distance(points[3]);
  const baseForward=points[0].sub(frame.wrist).dot(frame.forward)-frame.length*.72;
  if(![upper,lower,terminal,baseForward].every(Number.isFinite)||Math.min(upper,lower,terminal)<.005)return null;
  const shortThumb=-baseForward>upper+lower;
  const profile={outward:shortThumb?.009:.003,profile:shortThumb?'native-short-thumb':'native-regular-thumb',
   shortThumb,topPad:shortThumb?[-1.2,0,-1]:[0,0,-1],baseForward,upper,lower,terminal};
  cookPalmCalibrations.set(hand,{width:frame.width,length:frame.length,profile});return profile;
 }
 // Copper has one shared wrist-to-shaft offset. A measured positive
 // outward distance increases the palm-normal offset, moving the wrist
 // away from the unchanged shaft by that distance along -N.
 function copperPalmOffset(frame,palmOutward=0){
  return frame.forward.clone().mulScalar(frame.length*.72)
   .add(frame.normal.clone().mulScalar(frame.width*.16+COPPER_COOKWARE.spoon.handleRadius+palmOutward));
 }
 function copperPalmCenter(frame,palmOutward=0){
  return frame.wrist.clone().add(copperPalmOffset(frame,palmOutward));
 }

 // This uses the actual spoon instance transform and source handle point.
 // The existing knife receipt remains a separate, unchanged branch.
 function copperGripReceipt(root,details=true){
  const record=copperSpoons.get(root),palm=palmFrame();
  const palmOutward=cookPose?.palmOutward??0;
  const center=copperPalmCenter(palm,palmOutward);
  if(!record?.model||!record.root.enabled)return {available:false,palmGripDistance:null,palmOutward};
  const matrix=record.root.getWorldTransform();
  const handle=matrix.transformPoint(new pc.Vec3(...COPPER_COOKWARE.spoon.handle));
  if(!details)return {available:true,palmGripDistance:center.distance(handle),palmOutward};
  const axis=matrix.transformVector(new pc.Vec3(-1,0,0)).normalize();
  const curls=digits.slice(1).map(d=>new pc.Vec3().sub2(d[1].getPosition(),d[0].getPosition()).normalize().dot(palm.normal));
  return {available:true,palmGripDistance:center.distance(handle),palmOutward,
   wristSeparation:record.root.getPosition().distance(palm.wrist),palmAlignment:palm.across.dot(axis),
   fingerCurls:curls,palmWidth:palm.width,palmLength:palm.length,
   handleWorld:handle.toArray(),palmWorld:center.toArray(),fingerJoints:digits.map(d=>d.filter(Boolean).map(b=>b.getPosition().toArray()))};
 }

 function gripPlan(knifeRoot){
  const palm=palmFrame(),matrix=knifeRoot.getWorldTransform();
  // The actual knife's long axis (source +Y transformed in A1/A2).
  const across=matrix.transformVector(new pc.Vec3(0,-.3428114,.9394039)).normalize();
  // Forward along the working hand, perpendicular to the handle axis. The
  // qualified fixed knife pitch makes this point up/forward, not backwards.
  const forward=matrix.transformVector(new pc.Vec3(0,.9394039,.3428114)).normalize();
  const normal=new pc.Vec3().cross(forward,across).normalize();
  const first=new pc.Quat().setFromDirections(palm.across,across);
  const second=new pc.Quat().setFromDirections(first.transformVector(palm.forward),forward);
  const orientation=new pc.Quat().mul2(second,first).mul(hand.getRotation());
  const desired={...palm,across,forward,normal};
  const handleOffset=matrix.transformVector(new pc.Vec3(...KNIFE_HANDLE_CENTER));
  const rootOffset=palmCenter(desired).sub(palm.wrist).sub(handleOffset);
  return {orientation,rootOffset,across,forward,normal};
 }
 function cookLeafBindAxis(leaf,parent){
  const cached=cookLeafAxes.get(leaf);
  if(cached?.parent===parent)return cached.axis;
  for(const render of (a.prepVisualRoot||a.wrapper).findComponents('render'))for(const instance of render.meshInstances||[]){
   const skin=instance.skinInstance,bones=skin?.bones,binds=skin?.skin?.inverseBindPose;
   if(!bones||!binds)continue;
   const leafIndex=bones.indexOf(leaf),parentIndex=bones.indexOf(parent);
   if(leafIndex<0||parentIndex<0||!binds[leafIndex]||!binds[parentIndex])continue;
   const leafBind=new pc.Mat4().copy(binds[leafIndex]).invert();
   const parentBind=new pc.Mat4().copy(binds[parentIndex]).invert();
   const direction=leafBind.getTranslation(new pc.Vec3()).sub(parentBind.getTranslation(new pc.Vec3()));
   const axis=binds[leafIndex].transformVector(direction,new pc.Vec3());
   if(![axis.x,axis.y,axis.z].every(Number.isFinite)||axis.length()<1e-8)continue;
   axis.normalize();cookLeafAxes.set(leaf,{parent,axis});return axis;
  }
  // Do not cache absence: a render skin may still be arriving. A hand
  // without a matching actual skin/bind chain cannot qualify this fit.
  return null;
 }
 function closeCookFinger(chain,plan){
  if(chain.length<3||chain.slice(0,3).some(b=>!b))return {applied:false,reason:'missing-chain'};
  const handle=copperPalmCenter(palmFrame(),plan.palmOutward??0);
  const points=chain.slice(0,3).map(b=>b.getPosition().clone());
  const offset=points[0].clone().sub(handle),base=[offset.dot(plan.forward),offset.dot(plan.normal)];
  const along=offset.dot(plan.across),upper=points[0].distance(points[1]),lower=points[1].distance(points[2]);
  const tipLength=chain[3]?points[2].distance(chain[3].getPosition()):null;
  const signature=[...base,upper,lower,tipLength??0,along];let cached=cookFingerFits.get(chain[0]);
  if(!cached||signature.some((v,i)=>Math.abs(v-cached.signature[i])>1e-4)){
   // These source-qualified native top wraps replace the former flat
   // terminal pose after the measured outward palm correction.
   const nativeTop=a.prepVisualRoot&&plan.palmOutward>0&&(chain===digits[1]||chain===digits[2]||chain===digits[3]);
   const shortRing=nativeTop&&chain===digits[3]&&plan.palmCalibration?.shortThumb;
   let fit=nativeTop?(chain[3]?(shortRing?fitCookShortRing([along,...base],upper,lower,tipLength):
    fitCookNativeCorner([along,...base],upper,lower,tipLength,plan.palmCalibration?.topPad)):null):
    fitCookFingerSection(base,upper,lower,tipLength);
   if(!fit&&chain===digits[4]&&chain[3])fit=fitCookFingerCorner([along,...base],upper,lower,tipLength);
   if(!fit&&chain===digits[4])fit=fitCookShortFinger([along,...base],upper,lower,tipLength);
   cached={signature,fit};cookFingerFits.set(chain[0],cached);
  }
  const fit=cached.fit;
  if(!fit)return {applied:false,reason:'no-safe-contact',base,upper,lower};
  const leaf=chain[2],leafLocalAxis=chain[3]?null:cookLeafBindAxis(leaf,chain[1]);
  if(!chain[3]&&!leafLocalAxis)return {applied:false,reason:'missing-bind-axis'};
  const padAxis=fit.padDirection?cookBindPadAxis(leaf):null;
  if(fit.padDirection&&!padAxis)return {applied:false,reason:'missing-finger-bind-pad'};
  const world=p=>handle.clone().add(plan.across.clone().mulScalar(fit.tailCurl?p[0]:along))
   .add(plan.forward.clone().mulScalar(fit.tailCurl?p[1]:p[0])).add(plan.normal.clone().mulScalar(fit.tailCurl?p[2]:p[1]));
  turn(chain[0],chain[1],world(fit.middle));turn(chain[1],chain[2],world(fit.end));
  const terminalAngle=fit.angles[2]*Math.PI/180;
  const direction=fit.tailCurl?plan.across.clone().mulScalar(fit.terminalDirection[0])
   .add(plan.forward.clone().mulScalar(fit.terminalDirection[1])).add(plan.normal.clone().mulScalar(fit.terminalDirection[2])).normalize():
   fit.angles[2]===180?plan.forward.clone().mulScalar(-1):
   plan.forward.clone().mulScalar(Math.cos(terminalAngle)).add(plan.normal.clone().mulScalar(Math.sin(terminalAngle)));
  if(chain[3])turn(leaf,chain[3],leaf.getPosition().clone().add(direction));
  else{
   // CAS has no terminal child. Its incoming segment is reconstructed
   // from the actual skin's inverse-bind matrices, then continued through
   // the leaf. This defines a bind-axis guide, not a measured skin tip.
   const current=leaf.getWorldTransform().transformVector(leafLocalAxis,new pc.Vec3()).normalize();
   swing.setFromDirections(current,direction);rotation.mul2(swing,leaf.getRotation());leaf.setRotation(rotation);
  }
  if(padAxis){
   const current=leaf.getWorldTransform().transformVector(padAxis,new pc.Vec3());
   current.sub(direction.clone().mulScalar(current.dot(direction))).normalize();
   const desired=plan.across.clone().mulScalar(fit.padDirection[0])
    .add(plan.forward.clone().mulScalar(fit.padDirection[1])).add(plan.normal.clone().mulScalar(fit.padDirection[2]));
   desired.sub(direction.clone().mulScalar(desired.dot(direction))).normalize();
   const angle=Math.atan2(direction.dot(new pc.Vec3().cross(current,desired)),current.dot(desired))*180/Math.PI;
   swing.setFromAxisAngle(direction,angle);rotation.mul2(swing,leaf.getRotation());leaf.setRotation(rotation);
  }
  const result={applied:true,candidate:fit.candidate,clearance:fit.clearance,angles:fit.angles,bend:fit.bend,
   terminal:chain[3]?'actual-tip':'bind-segment-axis'};
  if(fit.tailCurl)Object.assign(result,{tailCurl:true,cornerWrap:!!fit.cornerWrap,nativeTopWrap:!!fit.nativeTopWrap,
   terminalDirection:fit.terminalDirection,terminalBend:fit.terminalBend,abduction:fit.abduction,sideShift:fit.sideShift});
  if(fit.padDirection)result.padDirection=fit.padDirection;
  if(qa&&(fit.candidate>=9||fit.padDirection)){
   const actual=chain.filter(Boolean).map(b=>b.getPosition().clone());
   const projected=actual.map(p=>{const v=p.clone().sub(handle);return [v.dot(plan.across),v.dot(plan.forward),v.dot(plan.normal)];});
   const sections=projected.slice(1).map((p,i)=>cookSegmentSectionDistance(projected[i].slice(1),p.slice(1),
    COOK_HANDLE_SECTION.width,COOK_HANDLE_SECTION.thickness));
   const target=world(fit.end),terminalTarget=tipLength===null?null:target.clone().add(direction.clone().mulScalar(tipLength));
   result.after={joints:actual.map(p=>p.toArray()),handleCoordinates:projected,
    lengths:actual.slice(1).map((p,i)=>p.distance(actual[i])),targetError:actual[2].distance(target),
    tipError:terminalTarget?actual[3].distance(terminalTarget):null,sectionClearance:Math.min(...sections)};
   result.ready=Number.isFinite(result.after.targetError)&&Number.isFinite(result.after.sectionClearance)&&
    result.after.targetError<.001&&result.after.sectionClearance>=COOK_HANDLE_SECTION.pad-1e-7&&
    (result.after.tipError===null||Number.isFinite(result.after.tipError)&&result.after.tipError<.001);
  }
  return result;
 }
 function cookBindPadAxis(leaf){
  const cached=cookBindPadAxes.get(leaf);if(cached)return cached;
  // Reconstruct the actual source palm plane from inverse bind matrices.
  // This is a cached bone frame, not an inferred terminal child or a skin
  // contact claim. The independent probe reads weighted live skin caps.
  const required=[leaf,hand,...digits.slice(1).map(d=>d[0])];
  for(const render of (a.prepVisualRoot||a.wrapper).findComponents('render'))for(const instance of render.meshInstances||[]){
   const skin=instance.skinInstance,bones=skin?.bones,binds=skin?.skin?.inverseBindPose;
   if(!bones||!binds)continue;
   const indices=required.map(b=>bones.indexOf(b));
   if(indices.some(i=>i<0||!binds[i]))continue;
   const positions=indices.slice(1).map(i=>new pc.Mat4().copy(binds[i]).invert().getTranslation(new pc.Vec3()));
   const [wrist,index,middle,ring,pinky]=positions;
   const across=index.clone().sub(pinky).normalize();
   const forward=index.clone().add(middle).add(ring).add(pinky).mulScalar(.25).sub(wrist);
   forward.sub(across.clone().mulScalar(forward.dot(across))).normalize();
   const normal=new pc.Vec3().cross(forward,across);
   const local=binds[indices[0]].transformVector(normal,new pc.Vec3());
   if(![local.x,local.y,local.z].every(Number.isFinite)||local.length()<1e-8)continue;
   local.normalize();cookBindPadAxes.set(leaf,local);return local;
  }
  return null;
 }
 function closeCookThumb(chain,plan){
  if(chain.length<3||chain.slice(0,3).some(b=>!b))return {applied:false,ready:false,reason:'missing-chain'};
  const handle=copperPalmCenter(palmFrame(),plan.palmOutward??0);
  const points=chain.slice(0,3).map(b=>b.getPosition().clone());
  const offset=points[0].clone().sub(handle);
  const base=[offset.dot(plan.across),offset.dot(plan.forward),offset.dot(plan.normal)];
  const upper=points[0].distance(points[1]),lower=points[1].distance(points[2]);
  const tipLength=chain[3]?points[2].distance(chain[3].getPosition()):null;
  const signature=[...base,upper,lower,tipLength??0];
  let cached=cookThumbFits.get(chain[0]);
  if(!cached||signature.some((v,i)=>Math.abs(v-cached.signature[i])>1e-4)){
   cached={signature,fit:fitCookThumbSection(base,upper,lower,tipLength)};cookThumbFits.set(chain[0],cached);
  }
  const fit=cached.fit;
  if(!fit)return {applied:false,ready:false,reason:'no-safe-contact',base,upper,lower};
  const leaf=chain[2],leafLocalAxis=chain[3]?null:cookLeafBindAxis(leaf,chain[1]);
  if(!chain[3]&&!leafLocalAxis)return {applied:false,ready:false,reason:'missing-bind-axis'};
  const padAxis=fit.padOpposition?cookBindPadAxis(leaf):null;
  if(fit.padOpposition&&!padAxis)return {applied:false,ready:false,reason:'missing-thumb-bind-pad'};
  const world=p=>handle.clone().add(plan.across.clone().mulScalar(p[0]))
   .add(plan.forward.clone().mulScalar(p[1])).add(plan.normal.clone().mulScalar(p[2]));
  const target=world(fit.end);
  turn(chain[0],chain[1],world(fit.middle));turn(chain[1],chain[2],target);
  const direction=fit.terminalDirection?plan.across.clone().mulScalar(fit.terminalDirection[0])
   .add(plan.forward.clone().mulScalar(fit.terminalDirection[1])).add(plan.normal.clone().mulScalar(fit.terminalDirection[2])).normalize():
   plan.across.clone().mulScalar(-1);
  if(chain[3])turn(leaf,chain[3],leaf.getPosition().clone().add(direction));
  else{
   const current=leaf.getWorldTransform().transformVector(leafLocalAxis,new pc.Vec3()).normalize();
   swing.setFromDirections(current,direction);rotation.mul2(swing,leaf.getRotation());leaf.setRotation(rotation);
  }
  if(padAxis){
   const current=leaf.getWorldTransform().transformVector(padAxis,new pc.Vec3());
   current.sub(direction.clone().mulScalar(current.dot(direction))).normalize();
   const desired=plan.normal.clone().sub(direction.clone().mulScalar(plan.normal.dot(direction))).normalize();
   const angle=Math.atan2(direction.dot(new pc.Vec3().cross(current,desired)),current.dot(desired))*180/Math.PI;
   swing.setFromAxisAngle(direction,angle);rotation.mul2(swing,leaf.getRotation());leaf.setRotation(rotation);
  }
  // These are actual post-write joint positions, not the fit's target
  // coordinates. The live scene probe remains the independent QA witness.
  const actual=chain.filter(Boolean).map(b=>b.getPosition().clone());
  const projected=actual.map(p=>{const v=p.clone().sub(handle);return [v.dot(plan.across),v.dot(plan.forward),v.dot(plan.normal)];});
  const sections=projected.slice(1).map((p,i)=>cookSegmentSectionDistance(projected[i].slice(1),p.slice(1),
   COOK_HANDLE_SECTION.width,COOK_HANDLE_SECTION.thickness));
  const first=actual[1].clone().sub(actual[0]).normalize(),second=actual[2].clone().sub(actual[1]).normalize();
  const terminal=chain[3]?actual[3].clone().sub(actual[2]).normalize():
   leaf.getWorldTransform().transformVector(leafLocalAxis,new pc.Vec3()).normalize();
  let padAlignment=null;
  if(padAxis){
   const actualPad=leaf.getWorldTransform().transformVector(padAxis,new pc.Vec3());
   actualPad.sub(direction.clone().mulScalar(actualPad.dot(direction))).normalize();
   padAlignment=actualPad.dot(plan.normal);
  }
  const after={joints:actual.map(p=>p.toArray()),handleCoordinates:projected,
   lengths:actual.slice(1).map((p,i)=>p.distance(actual[i])),targetError:actual[2].distance(target),
   sectionClearance:Math.min(...sections),bend:Math.acos(Math.max(-1,Math.min(1,first.dot(second))))*180/Math.PI,
   terminalAlignment:terminal.dot(direction),padAlignment};
  const ready=[after.targetError,after.sectionClearance,after.bend,after.terminalAlignment].every(Number.isFinite)&&
   after.targetError<.001&&after.sectionClearance>=COOK_HANDLE_SECTION.pad-1e-7&&after.terminalAlignment>.999&&
   (!fit.padOpposition||Number.isFinite(after.padAlignment)&&after.padAlignment>.999);
  return {applied:true,ready,candidate:fit.candidate,clearance:fit.clearance,bend:fit.bend,terminalBend:fit.terminalBend,
   reachRatio:fit.reachRatio,terminal:chain[3]?'actual-tip':'bind-segment-axis',
   terminalDirection:fit.terminalDirection,padOpposition:fit.padOpposition,after};
 }
 function closeGrip(plan){
  const baseline=new Map(gripBones.map(b=>[b,{before:b.getLocalRotation().clone(),after:null}]));
  hand.setRotation(plan.orientation);
  if(plan.cook)plan.fingerFits=[];
  // Bend around the handle, not along its length. Each target is an absolute
  // world direction in the measured palm frame; no cumulative Euler offsets.
  for(let i=1;i<digits.length;i++){
   const chain=digits[i],angles=[52,112,155];
   if(plan.cook){const result=closeCookFinger(chain,plan);plan.fingerFits.push(result);if(result.applied)continue;}
   // A degenerate/unsupported hand keeps the prior bounded pose; the
   // explicit fit receipt prevents QA from accepting that fallback.
   for(let j=0;j<3&&chain[j+1];j++){
    const t=angles[j]*Math.PI/180;
    const direction=plan.forward.clone().mulScalar(Math.cos(t)).add(plan.normal.clone().mulScalar(Math.sin(t)));
    turn(chain[j],chain[j+1],chain[j].getPosition().clone().add(direction));
   }
  }
  const thumb=digits[0];
  if(plan.cook)plan.thumbFit=closeCookThumb(thumb,plan);
  if(!plan.cook||!plan.thumbFit.applied){
   const thumbDirs=[
    plan.forward.clone().mulScalar(.35).add(plan.normal.clone().mulScalar(.65)).sub(plan.across.clone().mulScalar(.55)),
    plan.normal.clone().mulScalar(.7).sub(plan.across.clone().mulScalar(.7)),
    plan.forward.clone().mulScalar(-.55).sub(plan.across.clone().mulScalar(.65))
   ];
   for(let j=0;j<3&&thumb[j+1];j++)turn(thumb[j],thumb[j+1],thumb[j].getPosition().clone().add(thumbDirs[j]));
  }
  for(const [bone,record] of baseline)record.after=bone.getLocalRotation().clone();
  gripWrites=baseline;
 }
 function gripReceipt(root,details=true){
  if(root===tools.get('cook')&&cookPose)return copperGripReceipt(root,details);
  const palm=palmFrame(),center=palmCenter(palm),matrix=root.getWorldTransform();
  const handle=matrix.transformPoint(new pc.Vec3(...KNIFE_HANDLE_CENTER));
  if(!details)return {palmGripDistance:center.distance(handle)};
  const axis=matrix.transformVector(new pc.Vec3(0,-.3428114,.9394039)).normalize();
  const curls=digits.slice(1).map(d=>new pc.Vec3().sub2(d[1].getPosition(),d[0].getPosition()).normalize().dot(palm.normal));
  return {palmGripDistance:center.distance(handle),wristSeparation:root.getPosition().distance(palm.wrist),
   palmAlignment:palm.across.dot(axis),fingerCurls:curls,palmWidth:palm.width,palmLength:palm.length,
   handleWorld:handle.toArray(),palmWorld:center.toArray(),fingerJoints:digits.map(d=>d.filter(Boolean).map(b=>b.getPosition().toArray()))};
 }
 function prop(kind){
  if(tools.has(kind))return tools.get(kind);
  const root=new pc.Entity('CAS kitchen '+kind);a.wrapper.addChild(root);
  function piece(type,material,pos,scale){const e=new pc.Entity(kind+' piece');root.addChild(e);e.addComponent('render',{type,material});e.setLocalPosition(...pos);e.setLocalScale(...scale);}
  if(kind==='wash'){piece('cylinder',ceramic,[0,0,0],[.25,.025,.25]);}
  else if(kind==='meal'){piece('box',metal,[0,0,.07],[.022,.025,.19]);piece('sphere',ceramic,[0,0,.18],[.065,.026,.10]);}
  else if(kind==='prep'){
   piece('box',mat,[0,0,-.045],[.035,.035,.12]);piece('box',metal,[0,-.028,.105],[.028,.065,.19]);
   const fallback=[...root.children],record={model:null,meshNode:null,positions:null,tip:null,disposed:false,failed:false};
   knifeRecords.set(root,record);root.once('destroy',()=>{record.disposed=true;});
   const admit=()=>{
    if(record.disposed||record.model||knifeAsset?.failed||!root.parent)return;
    let model=null;
    try{
     model=knifeAsset.asset.resource.instantiateRenderEntity();
     const renders=model.findComponents('render'),instances=renders.flatMap(c=>c.meshInstances||[]);
     if(instances.length!==1)throw Error('chef knife mesh count');
     const positions=[];instances[0].mesh.getPositions(positions);
     if(positions.length!==369||positions.some(v=>!Number.isFinite(v)))throw Error('chef knife vertex stream');
     let tip=0;
     for(let i=3;i<positions.length;i+=3)if(positions[i+2]>positions[tip+2])tip=i;
     record.positions=positions;record.tip=positions.slice(tip,tip+3);record.meshNode=instances[0].node;
     model.name='LifeSim chef knife A1 mesh';root.addChild(model);
     record.model=model;for(const child of fallback)child.enabled=false;
    }catch(error){record.failed=true;model?.destroy();console.warn('Chef knife admission failed',error);}
   };
   if(knifeAsset&&!knifeAsset.failed)knifeAsset.asset.ready(admit);
  }
  else{piece('box',mat,[0,0,.07],[.035,.035,.24]);piece('box',metal,[0,-.025,.22],[.055,.035,.13]);}
  root.enabled=false;tools.set(kind,root);return root;
 }
 // Fitted prep may freeze a pose only after its real held tool has been
 // admitted. In particular a cold paused solve must not capture the
 // temporary procedural knife and retain its contact receipt forever.
 function admittedPrepKnife(root){
  const r=root&&knifeRecords.get(root);
  if(!r||r.disposed||r.failed||knifeAsset?.failed||root.parent!==a.wrapper||
   !r.model||r.model.parent!==root||!r.meshNode||r.positions?.length!==369||!r.tip)return null;
  return {knifeRoot:root,knifeModel:r.model,knifeMesh:r.meshNode,knifeMeshParent:r.meshNode.parent};
 }
 const vec=v=>({x:v.x,y:v.y,z:v.z});
 function turn(bone,tip,goal){
  from.sub2(tip.getPosition(),bone.getPosition());to.set(goal.x,goal.y,goal.z).sub(bone.getPosition());
  if(from.length()<1e-5||to.length()<1e-5)return;
  swing.setFromDirections(from.normalize(),to.normalize());rotation.mul2(swing,bone.getRotation());bone.setRotation(rotation);
 }
 function reach(side,target,cookPole=null){
  const upper=names.get('upperarm01.'+side),fore=names.get('lowerarm01.'+side),hand=names.get('wrist.'+side);
  if(!valid(target)||!upper||!fore||!hand)throw Error('CAS kitchen target/joints');
  const shoulder=vec(upper.getPosition()),elbow=vec(fore.getPosition()),wrist=vec(hand.getPosition());
  const pole=cookPole||a.wrapper.getWorldTransform().transformVector(new pc.Vec3(side==='L'?.5:-.5,-.4,.15));
  const result=solveTwoBoneTargets({hip:shoulder,knee:elbow,ankle:wrist,target,pole:{x:shoulder.x+pole.x,y:shoulder.y+pole.y,z:shoulder.z+pole.z},maxStretch:.985});
  if(cookPole&&cookPose){
   const sourceUpper=fore.getPosition().clone().sub(upper.getPosition()),sourceLower=hand.getPosition().clone().sub(fore.getPosition());
   const sourceNormal=new pc.Vec3().cross(sourceUpper,sourceLower),sourceSin=sourceNormal.length()/(sourceUpper.length()*sourceLower.length());
   cookPose.armSource={scope:'pre-overlay actual joints and upper bone world frame',shoulder:[shoulder.x,shoulder.y,shoulder.z],
    elbow:[elbow.x,elbow.y,elbow.z],wrist:[wrist.x,wrist.y,wrist.z],upperWorldRotation:upper.getRotation().toArray(),sourceSinFlexion:sourceSin,hingeFallback:null};
   if(sourceSin<1e-4){
    cookPose.armSource.hingeFallback='unresolved-straight-source';
    turn(upper,fore,result.knee);
   }else{
    sourceNormal.normalize();
    const upperBefore=upper.getRotation().clone(),goalUpper=new pc.Vec3(result.knee.x-shoulder.x,result.knee.y-shoulder.y,result.knee.z-shoulder.z).normalize();
    const goalLower=new pc.Vec3(result.ankle.x-result.knee.x,result.ankle.y-result.knee.y,result.ankle.z-result.knee.z).normalize();
    const goalNormal=new pc.Vec3().cross(goalUpper,goalLower).normalize();
    const align=new pc.Quat().setFromDirections(sourceUpper.normalize(),goalUpper),alignedNormal=align.transformVector(sourceNormal);
    const roll=Math.atan2(goalUpper.dot(new pc.Vec3().cross(alignedNormal,goalNormal)),alignedNormal.dot(goalNormal))*180/Math.PI;
    const twist=new pc.Quat().setFromAxisAngle(goalUpper,roll);
    upper.setRotation(twist.mul(align).mul(upperBefore));
   }
   turn(fore,hand,result.ankle);
  }else{turn(upper,fore,result.knee);turn(fore,hand,result.ankle);}
  const pos=hand.getPosition();return Math.hypot(pos.x-target.x,pos.y-target.y,pos.z-target.z);
 }

 // Cooking is an explicitly approved repair of the old crossed-arm/open-hand
 // pose. Navigation roots, fixtures and native actions stay authoritative;
 // the native skin owns a bounded horizontal working stance during cooking.
 function findCopperFixture(f){
  if(copperFixtureId!==f.targetId||!copperFixture?.parent||!copperFixture.enabled){
   copperFixture=pc.Application.getApplication()?.root.findByName('F2 purchased / '+f.targetId)||null;
   copperFixtureId=f.targetId;
  }
  return copperFixture;
 }
 // Solve the whole working arm before orienting the accepted rigid hand/tool
 // assembly. The elbow stays at the shoulder's outer plane; hand placement
 // follows the measured forearm/tool lengths around the unchanged bowl target.
 // This is a bounded geometric workspace, not a skin-clearance/ART assertion.
 function copperArmWorkspace(shoulder,otherShoulder,bowl,upper,lower,coefficients){
  const fail=reason=>({reachable:false,opennessFailure:reason});
  if(![upper,lower,...coefficients].every(Number.isFinite)||upper<1e-8||lower<1e-8)return fail('invalid-arm-workspace');
  const lateral=shoulder.clone().sub(otherShoulder);lateral.y=0;
  if(lateral.lengthSq()<1e-12)return fail('degenerate-shoulder-frame');
  lateral.normalize();const bodyForward=new pc.Vec3().cross(lateral.clone().mulScalar(-1),new pc.Vec3(0,1,0));
  const middle=shoulder.clone().add(otherShoulder).mulScalar(.5),toBowl=bowl.clone().sub(shoulder);
  const sagittal=toBowl.clone().sub(lateral.clone().mulScalar(toBowl.dot(lateral)));
  if(sagittal.lengthSq()<1e-12)return fail('degenerate-elbow-workspace');
  // 0.5% of the measured upper arm keeps numerical transforms outside the
  // shoulder plane. Do not recover reach by folding the elbow across the torso.
  const outer=upper*.005;
  const elbow=shoulder.clone().add(lateral.clone().mulScalar(outer))
   .add(sagittal.normalize().mulScalar(Math.sqrt(upper*upper-outer*outer)));
  const gripVector=new pc.Vec3(...coefficients),gripLength=gripVector.length();
  const axis=bowl.clone().sub(elbow),distance=axis.length();
  if(gripLength<1e-8||distance<1e-8)return fail('degenerate-wrist-workspace');
  axis.mulScalar(1/distance);
  const along=(lower*lower-gripLength*gripLength+distance*distance)/(2*distance);
  const radiusSquared=lower*lower-along*along;
  if(radiusSquared<1e-12)return fail('empty-wrist-circle');
  const radius=Math.sqrt(radiusSquared),center=elbow.clone().add(axis.clone().mulScalar(along));
  const u=elbow.clone().add(bodyForward.clone().mulScalar(lower)).sub(center);
  u.sub(axis.clone().mulScalar(u.dot(axis)));
  if(u.lengthSq()<1e-12)return fail('degenerate-wrist-pole');
  u.normalize();const v=new pc.Vec3().cross(axis,u).normalize();
  const armLimit=.982*(upper+lower),upperDirection=elbow.clone().sub(shoulder).mulScalar(1/upper);
  const planes=[
   {normal:lateral,origin:middle,minimum:.0255},
   {normal:upperDirection.clone().mulScalar(-1),origin:elbow,minimum:(upper*upper+lower*lower-armLimit*armLimit)/(2*upper)}
  ];
  const phases=[0];
  for(const {normal,origin,minimum} of planes){
   const a=radius*u.dot(normal),b=radius*v.dot(normal),c=minimum-center.clone().sub(origin).dot(normal),amplitude=Math.hypot(a,b);
   if(amplitude<1e-10){if(c>1e-10)return fail('empty-wrist-plane');continue;}
   const required=c/amplitude;
   if(required>1+1e-10)return fail('empty-wrist-plane');
   if(required< -1-1e-10)continue;
   const phase=Math.atan2(b,a),delta=Math.acos(Math.max(-1,Math.min(1,required)));
   phases.push(phase+delta,phase-delta);
  }
  let choice=null;
  for(const phase of phases){
   const wrist=center.clone().add(u.clone().mulScalar(radius*Math.cos(phase))).add(v.clone().mulScalar(radius*Math.sin(phase)));
   if(planes.some(p=>wrist.clone().sub(p.origin).dot(p.normal)<p.minimum-1e-9))continue;
   const cost=1-Math.cos(phase);if(!choice||cost<choice.cost)choice={wrist,cost};
  }
  if(!choice)return fail('empty-wrist-intersection');
  const wrist=choice.wrist,forearm=wrist.clone().sub(elbow).normalize(),towardBowl=bowl.clone().sub(wrist).normalize();
  const forearmSide=forearm.clone().sub(towardBowl.clone().mulScalar(forearm.dot(towardBowl)));
  const sourceBowl=gripVector.clone().mulScalar(-1/gripLength),sourceForward=new pc.Vec3(0,1,0);
  sourceForward.sub(sourceBowl.clone().mulScalar(sourceBowl.y));
  if(forearmSide.lengthSq()<1e-12||sourceForward.lengthSq()<1e-12)return fail('degenerate-grip-frame');
  forearmSide.normalize();sourceForward.normalize();
  const sourceTangent=new pc.Vec3().cross(sourceBowl,sourceForward).normalize();
  // (across,forward,normal=cross(forward,across)) is left-handed. Preserve
  // that handedness here; a mirrored frame would change the accepted grasp.
  const targetTangent=new pc.Vec3().cross(towardBowl,forearmSide).normalize().mulScalar(-1);
  const map=(x,y,z)=>towardBowl.clone().mulScalar(sourceBowl.x*x+sourceBowl.y*y+sourceBowl.z*z)
   .add(forearmSide.clone().mulScalar(sourceForward.x*x+sourceForward.y*y+sourceForward.z*z))
   .add(targetTangent.clone().mulScalar(sourceTangent.x*x+sourceTangent.y*y+sourceTangent.z*z));
  const across=map(1,0,0),forward=map(0,1,0),normal=map(0,0,1);
  const wristAngle=Math.acos(Math.max(-1,Math.min(1,forearm.dot(forward))))*180/Math.PI;
  const delta=elbow.clone().sub(shoulder),reachDistance=wrist.distance(shoulder);
  if(wristAngle>53+1e-8)return fail('wrist-budget');
  if(delta.dot(bodyForward)<=0||delta.y>=0)return fail('elbow-workspace-direction');
  const reachMargin=.985*(upper+lower)-reachDistance;
  if(reachMargin<0)return fail('arm-reach-budget');
  return {reachable:true,opennessFailure:null,elbow,wrist,across,forward,normal,pole:delta.clone(),wristAngle,
   elbowSide:elbow.clone().sub(middle).dot(lateral),wristSide:wrist.clone().sub(middle).dot(lateral),
   upper,lower,distance:reachDistance,reachMargin,upperForward:delta.dot(bodyForward),upperInward:-delta.dot(lateral),
   openingAngle:Math.atan2(-delta.dot(lateral),delta.dot(bodyForward))*180/Math.PI,
   workspace:'outer-shoulder-bowl-spheres',candidateCount:phases.length};
 }

 function copperCookingPose(f,root){
  ensureCopperSpoon(pc,root);
  const fixture=findCopperFixture(f),native=!!a.prepVisualRoot;
  const spine=a.prepVisualRoot?.findByName('mixamorig:Spine')||names.get('spine05');
  if(!fixture?.enabled||!copperPots.has(fixture)||!spine||!hand||digits.some(d=>d.slice(0,3).some(b=>!b)))return null;
  const world=fixture.getWorldTransform(),inv=new pc.Mat4().copy(world).invert();
  const shoulders=()=>['R','L'].map(side=>names.get('upperarm01.'+side).getPosition().clone());
  let [r,l]=shoulders();
  let localR=inv.transformPoint(r),localL=inv.transformPoint(l);
  if(localL.x-localR.x<.20||Math.abs(localR.z-localL.z)>.15)return {waiting:true};
  const palmCalibration=copperPalmCalibration(palmFrame());
  if(!palmCalibration)return {waiting:true};
  const palmOutward=palmCalibration.outward;

  // A constant 12cm render-only stance covers the full stirring orbit of both
  // native source rigs with the unchanged .985 arm bound. It is not keyed by
  // actor ID or the instantaneous bowl phase; domain/navigation roots stay put.
  // CAS retains its current stance. applyCookStance owns/restores model.position.
  const stance=native?applyCookStance(fixture,.12):null;
  [r,l]=shoulders();localR=inv.transformPoint(r);localL=inv.transformPoint(l);
  const pivot=inv.transformPoint(spine.getPosition());
  const measureLean=()=>{
   const [right,left]=shoulders().map(p=>inv.transformPoint(p));
   const center=right.add(left).mulScalar(.5);
   return Math.atan2(center.z-pivot.z,center.y-pivot.y)*180/Math.PI;
  };
  const current=measureLean(),targetLean=25;
  const delta=Math.max(-45,Math.min(45,targetLean-current));
  const before=spine.getLocalRotation().clone();
  const pitchAxis=world.transformVector(new pc.Vec3(1,0,0)).normalize();
  const yawAxis=world.transformVector(new pc.Vec3(0,1,0)).normalize();
  const rotateSpine=(axis,angle)=>spine.setRotation(new pc.Quat().setFromAxisAngle(axis,angle).mul(spine.getRotation()));
  rotateSpine(pitchAxis,delta);
  let torsoYaw=0,leanTrim=0;
  if(native){
   // Align the already-pitched shoulder line with the hob. Correcting yaw
   // before pitch leaves Idle_7's shoulder tilt as a false crossing midline.
   const [right,left]=shoulders().map(p=>inv.transformPoint(p));
   torsoYaw=Math.max(-18,Math.min(18,Math.atan2(left.z-right.z,left.x-right.x)*180/Math.PI));
   rotateSpine(yawAxis,torsoYaw);
   leanTrim=Math.max(-3,Math.min(3,targetLean-measureLean()));
   rotateSpine(pitchAxis,leanTrim);
  }
  const lean=measureLean();
  cookLean={spine,before,after:spine.getLocalRotation().clone()};
  [r,l]=shoulders();
  const lateral=r.clone().sub(l);lateral.y=0;const width=lateral.length();lateral.normalize();
  const spec=COPPER_COOKWARE.spoon,t=f.elapsed*2*Math.PI/3.2;
  const bowl=world.transformPoint(new pc.Vec3(COPPER_COOKWARE.pot.center[0]+.018*Math.sin(t),1.13,COPPER_COOKWARE.pot.center[2]-.035+.018*Math.cos(t)));
  const shaftLength=Math.hypot(...spec.bowl.map((v,i)=>(v-spec.handle[i])*spec.scale[i]));
  // Keep the accepted relative hand/tool frame and bowl orbit. Solve the
  // complete arm workspace before choosing their common world orientation.
  const palm=palmFrame(),fore=names.get('lowerarm01.R').getPosition(),actualWrist=hand.getPosition();
  const upper=r.distance(fore),lower=fore.distance(actualWrist),referenceGripRoll=-75;
  const orientAt=aimOffset=>{
   const aim=r.clone().add(lateral.clone().mulScalar(aimOffset));
   const across=bowl.clone().sub(aim).normalize();
   const down=world.transformVector(new pc.Vec3(0,-1,0));
   down.sub(across.clone().mulScalar(down.dot(across))).normalize();
   const forward=new pc.Quat().setFromAxisAngle(across,referenceGripRoll).transformVector(down).normalize();
   const normal=new pc.Vec3().cross(forward,across).normalize();
   const first=new pc.Quat().setFromDirections(new pc.Vec3(-1,0,0),across);
   const second=new pc.Quat().setFromDirections(first.transformVector(new pc.Vec3(0,0,-1)),forward);
   const utensilRotation=new pc.Quat().mul2(second,first);
   const handFirst=new pc.Quat().setFromDirections(palm.across,across);
   const handSecond=new pc.Quat().setFromDirections(handFirst.transformVector(palm.forward),forward);
   const orientation=new pc.Quat().mul2(handSecond,handFirst).mul(hand.getRotation());
   const handleToBowl=utensilRotation.transformVector(new pc.Vec3(...spec.bowl.map((v,i)=>(v-spec.handle[i])*spec.scale[i])));
   const handle=bowl.clone().sub(handleToBowl);
   const offset=copperPalmOffset({...palm,forward,normal},palmOutward);
   return {across,forward,normal,utensilRotation,orientation,wrist:handle.clone().sub(offset)};
  };
  const aimOffset=Math.max(width*1.1,shaftLength*.8),reference=orientAt(aimOffset);
  const referenceOffset=reference.wrist.clone().sub(bowl);
  const coefficients=[referenceOffset.dot(reference.across),referenceOffset.dot(reference.forward),referenceOffset.dot(reference.normal)];
  const elbowPlan=copperArmWorkspace(r,l,bowl,upper,lower,coefficients);
  if(!elbowPlan.reachable){
   if(qa)window.__CopperCookWorkspaceFailure={targetId:f.targetId,elapsed:f.elapsed,reason:elbowPlan.opennessFailure};
   return {waiting:true};
  }
  const {across,forward,normal,wrist}=elbowPlan;
  const first=new pc.Quat().setFromDirections(new pc.Vec3(-1,0,0),across);
  const second=new pc.Quat().setFromDirections(first.transformVector(new pc.Vec3(0,0,-1)),forward);
  const utensilRotation=new pc.Quat().mul2(second,first);
  const handFirst=new pc.Quat().setFromDirections(palm.across,across);
  const handSecond=new pc.Quat().setFromDirections(handFirst.transformVector(palm.forward),forward);
  const orientation=new pc.Quat().mul2(handSecond,handFirst).mul(hand.getRotation());
  const down=world.transformVector(new pc.Vec3(0,-1,0));down.sub(across.clone().mulScalar(down.dot(across))).normalize();
  const gripRoll=Math.atan2(across.dot(new pc.Vec3().cross(down,forward)),down.dot(forward))*180/Math.PI;
  return {fixture,bowl,wrist,utensilRotation,pole:elbowPlan.pole,lean,leanBefore:current,leanDelta:delta,
   leanTrim,torsoYaw,spinePivotLocal:pivot,stance,gripRoll,aimOffset,elbowPlan,palmOutward,palmCalibration,shoulders:[r,l],
   grip:{orientation,rootOffset:new pc.Vec3(),across,forward,normal,cook:true,palmOutward,palmCalibration}};
 }
 function refreshCookProps(f){
  const root=tools.get('cook');if(!root?.enabled)return;
  const copper=hasFittedCookware(f.sku);
  if(copper)ensureCopperSpoon(pc,root);
  const fixture=copper?findCopperFixture(f):null;
  let contact=null;
  if(fixture&&hand&&digits.every(d=>d.slice(0,3).every(Boolean))){
   try{contact=copperPalmCenter(palmFrame(),cookPose?.palmOutward??0);}catch{/* original fallback until the actual palm is ready */}
  }
  syncCopperSpoon(pc,root,fixture,contact,cookPose?.utensilRotation);
 }
 function releasePrepStance(){
  const owned=prepStance;prepStance=null;
  if(!owned||owned.model.parent!==owned.parent)return;
  // Only release our last translation. A late base reset or another writer
  // may already own the position; parent changes also invalidate local space.
  if(owned.model.getLocalPosition().distance(owned.afterLocal)<=1e-6)
   owned.model.setLocalPosition(owned.beforeLocal);
 }
 function applyPrepStance(model,fixture,delta){
  releasePrepStance();
  const parent=model.parent,beforeLocal=model.getLocalPosition().clone();
  model.setPosition(model.getPosition().clone().add(delta));
  prepStance={model,parent,fixture,beforeLocal,afterLocal:model.getLocalPosition().clone()};
 }
 function releaseCookStance(){
  const owned=cookStance;cookStance=null;
  if(!owned||owned.model.parent!==owned.parent)return;
  // A base-position writer or another controller may already own this node.
  // Local coordinates stay comparable when the authoritative avatar moves.
  if(owned.model.getLocalPosition().distance(owned.afterLocal)<=1e-6)
   owned.model.setLocalPosition(owned.beforeLocal);
 }
 function restoreCookStance(f){
  const owned=cookStance;
  if(!owned||!cookPose||!hasFittedCookware(f?.sku)||f.targetId!==copperFixtureId||
   owned.fixture!==cookPose.fixture||owned.fixture!==copperFixture||
   !owned.fixture.parent||!owned.fixture.enabled||
   owned.model!==a.prepVisualRoot||owned.model.parent!==owned.parent||
   !tools.get('cook')?.enabled)return false;
  const current=owned.model.getLocalPosition();
  if(current.distance(owned.afterLocal)<=1e-6)return true;
  // The late native adapter has reset only this model to its recorded base.
  // Restore that owned translation without replaying joints, props or IK.
  if(current.distance(owned.beforeLocal)>1e-6)return false;
  owned.model.setLocalPosition(owned.afterLocal);
  return true;
 }
 function applyCookStance(fixture,shift){
  const model=a.prepVisualRoot;
  if(!model?.parent)return {applied:false,reason:'native-model-required'};
  if(!Number.isFinite(shift)||shift<0||shift>.20)
   return {applied:false,reason:'invalid-stance-shift',shift};
  if(!fixture?.getWorldTransform)return {applied:false,reason:'fixture-unavailable'};
  const forward=fixture.getWorldTransform().transformVector(new pc.Vec3(0,0,1));
  forward.y=0;
  if(![forward.x,forward.z].every(Number.isFinite)||forward.length()<1e-6)
   return {applied:false,reason:'invalid-fixture-forward'};
  forward.normalize();
  // Applying another candidate in the same frame starts from the same
  // owned baseline, never from the previous candidate's displaced model.
  releaseCookStance();
  const parent=model.parent,beforeLocal=model.getLocalPosition().clone(),beforeWorld=model.getPosition().clone();
  if(![beforeWorld.x,beforeWorld.y,beforeWorld.z].every(Number.isFinite))
   return {applied:false,reason:'invalid-model-position'};
  const target=beforeWorld.clone().add(forward.mulScalar(shift));
  model.setPosition(target);
  const afterLocal=model.getLocalPosition().clone(),afterWorld=model.getPosition().clone();
  cookStance={model,parent,beforeLocal,afterLocal,fixture};
  const delta=afterWorld.clone().sub(beforeWorld);
  return {applied:true,shift,beforeLocal:beforeLocal.toArray(),afterLocal:afterLocal.toArray(),
   beforeWorld:beforeWorld.toArray(),afterWorld:afterWorld.toArray(),
   worldDelta:delta.toArray(),worldShift:delta.length()};
 }
 let serving=null;
 function eat(frame){
  const rig=a.prepVisualRoot?{native:true,model:a.prepVisualRoot,base:a.wrapper}:
   {native:false,model:a.model,base:a.wrapper,bones:a.bones};
  serving??=mealArms(pc,rig);
  const none={prop:null,targetError:null,leftError:null};
  if(!serving||digits.some(d=>d.slice(0,3).some(b=>!b)))return none;
  const plate=serving.dining(frame.plate);
  if(!plate)return none;
  const {front,right}=serving.basis(),shoulder=names.get('upperarm01.R').getPosition();
  const path=spoonPath(pc,plate,names.get('head').getPosition(),shoulder,front,right,frame.elapsed);
  const {across,normal,forward,bowl}=path;
  const palm=palmFrame();
  const align=new pc.Quat().setFromDirections(palm.across,across);
  const aligned=align.transformVector(palm.forward);
  const roll=Math.atan2(across.dot(new pc.Vec3().cross(aligned,forward)),aligned.dot(forward))*180/Math.PI;
  const orientation=new pc.Quat().setFromAxisAngle(across,roll).mul(align).mul(hand.getRotation());
  const offset=palmCenter({...palm,across,forward,normal},.0125).sub(palm.wrist);
  // Handle runs from -.025 to .165, with the grip at .025 along it.
  const goal=bowl.clone().sub(across.clone().mulScalar(.155)).sub(offset);
  const pole=right.clone().mulScalar(.45);pole.y=-.6;
  reach('R',goal,pole);
  closeGrip({orientation,across,normal,forward});
  const root=prop('meal'),wrist=hand.getPosition().clone();
  const actual=palmCenter(palmFrame(),.0125);
  root.setPosition(wrist);
  root.setRotation(new pc.Quat().setFromDirections(new pc.Vec3(0,0,1),across));
  const inverse=root.getWorldTransform().clone().invert();
  for(const [index,distance] of [[0,.045],[1,.155]]){
   const center=actual.clone().add(across.clone().mulScalar(distance));
   root.children[index].setLocalPosition(inverse.transformPoint(center));
  }
  root.enabled=true;
  frame.present?.(plate);
  const handle=root.children[0].getPosition().clone().sub(across.clone().mulScalar(.045));
  return {prop:root,targetError:root.children[1].getPosition().distance(bowl),leftError:null,
   palmGripDistance:handle.distance(actual)};
 }
 function clear(preserveWashPlan=false){
  serving?.release();
  washWorkspace?.clear(preserveWashPlan===true);
  releaseGrip();
  if(cookArmWrites)for(const [bone,record] of cookArmWrites)if(record.after&&qdot(bone.getLocalRotation(),record.after)>.999999)bone.setLocalRotation(record.before);
  cookArmWrites=null;
  if(cookLean&&qdot(cookLean.spine.getLocalRotation(),cookLean.after)>.999999)cookLean.spine.setLocalRotation(cookLean.before);
  cookLean=null;cookPose=null;
  releaseCookStance();
  releasePrepStance();
  for(const root of tools.values())root.enabled=false;
 }

 function apply(s){
  const kind=s.kind,f=s.frame;
  clear(kind==='wash'&&Boolean(washProfileForSku(f.sku)));
  let right=f.right,left=f.left,yaw=f.yaw;
  if(kind==='meal')return eat(f);
  let trial=null,grip=null;
  if(nativeStandingKitchenPrefab(s)){
   // Common addressed fixture ownership for the two standing actions.
   // Preserve the existing prep model/board/tool admission below.
   if(prepFixtureId!==f.targetId||!prepFixture?.parent||!prepFixture.enabled){
    prepFixture=pc.Application.getApplication().root.findByName('F2 purchased / '+f.targetId);
    prepFixtureId=f.targetId;
   }
   if(!prepFixture?.enabled)return {prop:null,targetError:null,leftError:null};
  }
  if(kind==='wash'&&washProfileForSku(f.sku)){
   washWorkspace??=createWashWorkspace({pc,a,names,reach,applyStance:applyPrepStance,releaseStance:releasePrepStance});
   const result=washWorkspace.apply(f,prepFixture,prop(kind));
   if(qa)window.__WashTrial=result.washTrial;
   return result;
  }
  if(kind==='prep'&&hasFittedPrep(f.sku)){
   const item=prepFixture;
   if(!item?.enabled||!item.findByName('Meshy furniture '+f.sku)?.enabled)
    return {prop:null,targetError:null,leftError:null};
   const board=beginPrepBoardStroke(item);
   if(board.waiting){reportPrep({phase:'settling',elapsed:f.elapsed,reason:'board-loading'});return {prop:null,targetError:null,leftError:null};}
   // Allocate/subscribe while hidden; do not write stance, fingers, IK or a
   // held pose until the exact geometry exists. The existing render hook
   // retries admission on subsequent frames, including a paused cold load.
   const knifeRoot=prop(kind);
   if(!admittedPrepKnife(knifeRoot)){
    reportPrep({phase:'settling',elapsed:f.elapsed,reason:knifeAsset?.failed||knifeRecords.get(knifeRoot)?.failed?'knife-unavailable':'knife-loading'});
    return {prop:null,targetError:null,leftError:null};
   }
   const world=item.getWorldTransform(),inv=new pc.Mat4().copy(world).invert();
   const local=p=>{const v=inv.transformPoint(p);return {x:v.x,y:v.y,z:v.z};};
   const toWorld=p=>world.transformPoint(new pc.Vec3(p.x,p.y,p.z));
   const readLegs=()=>['R','L'].map(side=>{
    const shoulder=names.get('upperarm01.'+side).getPosition().clone(),elbow=names.get('lowerarm01.'+side).getPosition().clone(),wrist=names.get('wrist.'+side).getPosition().clone();
    return {side,shoulder,elbow,wrist,length:shoulder.distance(elbow)+elbow.distance(wrist)};
   });
   const snapshot=()=>readLegs().map(l=>({side:l.side,shoulder:local(l.shoulder),elbow:local(l.elbow),wrist:local(l.wrist),length:l.length}));
   const initial=snapshot(),legacy=!!a.prepVisualRoot;
   const shoulderDx=initial[1].shoulder.x-initial[0].shoulder.x,shoulderDz=initial[1].shoulder.z-initial[0].shoulder.z;
   // Do not display a cutting stroke while the original avatar is still turning.
   if(legacy&&(shoulderDx<.20||Math.abs(shoulderDz)>.12)){
    reportPrep({phase:'turning',elapsed:f.elapsed,legacy:true,shoulderDx,shoulderDz});
    return {prop:null,targetError:null,leftError:null};
   }
   let lean=null;
   if(legacy){
    const spine=a.prepVisualRoot.findByName('mixamorig:Spine');
    const feet=['Left','Right'].map(side=>a.prepVisualRoot.findByName('mixamorig:'+side+'Foot'));
    if(!spine||feet.some(x=>!x))throw Error('legacy prep spine/foot joints absent');
    const footBefore=feet.map(x=>local(x.getPosition())),pivot=local(spine.getPosition());
    const center=k=>(initial[0].shoulder[k]+initial[1].shoulder[k])*.5;
    const angle=Math.atan2(center('z')-pivot.z,center('y')-pivot.y)*180/Math.PI;
    const delta=Math.max(-18,Math.min(18,20-angle));
    const axis=world.transformVector(new pc.Vec3(1,0,0)).normalize();
    const q=new pc.Quat().setFromAxisAngle(axis,delta),rot=new pc.Quat().mul2(q,spine.getRotation());
    spine.setRotation(rot);
    const footAfter=feet.map(x=>local(x.getPosition()));
    lean={angle,delta,footResidual:Math.max(...footBefore.map((p,i)=>Math.hypot(p.x-footAfter[i].x,p.y-footAfter[i].y,p.z-footAfter[i].z)))};
   }
   const before=snapshot();
   const sign=before[0].shoulder.x>=before[1].shoulder.x?1:-1;
   const t=f.elapsed*2*Math.PI/1.5;
   const facing=world.transformVector(new pc.Vec3(0,0,1));
   yaw=Math.atan2(facing.x,facing.z)*180/Math.PI;
   knifeRoot.setEulerAngles(45,yaw,0);
   // Qualified knife tip shares the existing grip-space witness, including inherited scale.
   const knifeOffset=knifeRoot.getWorldTransform().transformVector(new pc.Vec3(0,-.0605,.20));
   grip=gripPlan(knifeRoot);
   const wristOffset=knifeOffset.clone().add(grip.rootOffset);
   const tipAt=t=>prepStrokePoint(sign,Math.sin(t),Math.cos(t),legacy,board.layout);
   const tip=tipAt(t);
   const gripAt=t=>local(toWorld(tipAt(t)).sub(wristOffset));
   const targets=[gripAt(t),{x:-sign*.13,y:legacy?1.19:1.155,z:legacy?-.51:-.47}];
   // Find the least additional visual stance displacement for both arms,
   // keeping a 2.5% reach margin. Bound it to .30m; if unreachable, report.
   const gaps=d=>before.map((l,i)=>Math.hypot(targets[i].x-l.shoulder.x,targets[i].y-l.shoulder.y,targets[i].z-l.shoulder.z-d)-.96*l.length);
   let shift=legacy?.30:0;while(shift<.30-1e-8&&Math.max(...gaps(shift))>0)shift=Math.min(.30,shift+.005);
   const visual=a.prepVisualRoot||a.wrapper;
   const base=visual.getPosition().clone(),delta=world.transformVector(new pc.Vec3(0,0,shift));
   if(legacy)applyPrepStance(visual,item,delta);
   else visual.setPosition(base.add(delta));
   // During arrival the shoulders can be aligned while the display root is
   // still settling. Keep the tool hidden until the actual grip is reachable.
   // Preserve the certified .30m shift cap and do not stretch the arm.
   const reachGaps=gaps(shift);
   // Admission uses the whole stroke, not the current phase. The actual
   // shared solver caps arm extension at .985 of measured arm length.
   // 48 samples of the .025/.0325m ellipse bound unsampled travel by .003m.
   // Convert the shared knife offset once. A rigid fixture frame preserves
   // the ellipse; no per-phase engine matrix allocation in the envelope.
   const offset=inv.transformVector(wristOffset),s=before[0].shoulder;
   let envelope=null;
   if(legacy){
    envelope=Math.hypot(targets[1].x-before[1].shoulder.x,targets[1].y-before[1].shoulder.y,targets[1].z-before[1].shoulder.z-shift)-.985*before[1].length;
    for(const [sin,cos] of PREP_STROKE_SAMPLES){
     const p=prepStrokePoint(sign,sin,cos,true,board.layout);
     const x=p.x-offset.x,y=p.y-offset.y,z=p.z-offset.z;
     envelope=Math.max(envelope,Math.hypot(x-s.x,y-s.y,z-s.z-shift)-.985*before[0].length);
    }
   }
   if(legacy&&envelope>.018){
    reportPrep({phase:'settling',elapsed:f.elapsed,legacy,reachGaps,envelope,shift,lean,stance:local(visual.getPosition())});
    return {prop:null,targetError:null,leftError:null};
   }
   right=toWorld(targets[0]);left=toWorld(targets[1]);
   trial={phase:'working',before,initial,lean,shoulderDx,shoulderDz,targets,tip,shift,reachGaps,envelope,sign,boardTop:board.layout?.top??null,stance:local(visual.getPosition()),elapsed:f.elapsed,legacy,rig:a.wrapper.name};
  }
  if(kind==='cook'&&hasFittedCookware(f.sku)){
   cookPose=copperCookingPose(f,prop(kind));
   if(cookPose?.waiting){cookPose=null;return {prop:null,targetError:null,leftError:null,cookingReady:false};}
   if(cookPose){
    right=cookPose.wrist;left=null;grip=cookPose.grip;
    cookArmWrites=new Map(['upperarm01.R','lowerarm01.R'].map(name=>{const bone=names.get(name);return [bone,{before:bone.getLocalRotation().clone(),after:null}];}));
   }
  }
  const rightError=reach('R',right,cookPose?.pole);
  const leftError=left?reach('L',left):null;
  const root=prop(kind),wrist=names.get('wrist.R').getPosition();
  if(kind==='wash')root.setLocalScale(1,1,1);
  if(grip)closeGrip(grip);
  if(cookArmWrites)for(const [bone,record] of cookArmWrites)record.after=bone.getLocalRotation().clone();
  root.setPosition(grip?wrist.clone().add(grip.rootOffset):wrist);root.setEulerAngles(trial?45:kind==='prep'?15:kind==='wash'?12:25,yaw||0,0);root.enabled=true;
  if(kind==='cook'){
   refreshCookProps(f);
   if(qa&&cookPose){
    const fixture=cookPose.fixture;
    const planned={fingerFits:cookPose.grip.fingerFits,thumbFit:cookPose.grip.thumbFit,stance:cookPose.stance,palmOutward:cookPose.palmOutward,palmCalibration:cookPose.palmCalibration,
     bowl:cookPose.bowl.toArray(),wrist:cookPose.wrist.toArray(),rightError,
     lean:cookPose.lean,leanBefore:cookPose.leanBefore,leanDelta:cookPose.leanDelta,
     spinePivotLocal:cookPose.spinePivotLocal.toArray(),torsoYaw:cookPose.torsoYaw,leanTrim:cookPose.leanTrim,
     gripRoll:cookPose.gripRoll,aimOffset:cookPose.aimOffset,elbow:cookPose.elbowPlan.elbow.toArray(),
     predictedWristAngle:cookPose.elbowPlan.wristAngle,predictedWristSide:cookPose.elbowPlan.wristSide,
     predictedElbowSide:cookPose.elbowPlan.elbowSide,armLengths:[cookPose.elbowPlan.upper,cookPose.elbowPlan.lower],
     upperForward:cookPose.elbowPlan.upperForward,upperInward:cookPose.elbowPlan.upperInward,
     upperOpeningAngle:cookPose.elbowPlan.openingAngle,workspace:cookPose.elbowPlan.workspace,armSource:cookPose.armSource,
     opennessFailure:cookPose.elbowPlan.opennessFailure,
     reachMargin:cookPose.elbowPlan.reachMargin,armReachable:cookPose.elbowPlan.reachable};
    window.__CopperCookLive=()=>{
     if(!root.enabled||!fixture?.parent||!fixture.enabled)return null;
     const actualFrame=palmFrame();
     const actualForearm=hand.getPosition().clone().sub(names.get('lowerarm01.R').getPosition()).normalize();
     const actualWristAngle=Math.acos(Math.max(-1,Math.min(1,actualForearm.dot(actualFrame.forward))))*180/Math.PI;
     return {targetId:f.targetId,elapsed:f.elapsed,legacy:!!a.prepVisualRoot,planned,actualWristAngle,
      actualWrist:hand.getPosition().toArray(),actualPalm:copperPalmCenter(actualFrame,planned.palmOutward).toArray(),
      shoulders:['R','L'].map(side=>names.get('upperarm01.'+side).getPosition().toArray()),
      fingers:digits.map(d=>d.filter(Boolean).map(b=>b.getPosition().toArray()))};
    };
   }
  }
  const palmGripDistance=grip&&!cookPose?gripReceipt(root,false).palmGripDistance:null;
  if(qa&&trial){
   const inv=new pc.Mat4().copy(prepFixture.getWorldTransform()).invert();
   const local=p=>{const v=inv.transformPoint(p);return {x:v.x,y:v.y,z:v.z};};
   const knife=root.children[1],record=knifeRecords.get(root);
   const actual=!!record?.model?.enabled&&!!record.meshNode;
   const tipWorld=()=>actual?record.meshNode.getWorldTransform().transformPoint(new pc.Vec3(...record.tip)):
    root.getWorldTransform().transformPoint(new pc.Vec3(0,-.0605,.20));
   const geometry=()=>{
    if(actual){
     const result=[],matrix=record.meshNode.getWorldTransform(),point=new pc.Vec3();
     for(let i=0;i<record.positions.length;i+=3)result.push(matrix.transformPoint(point.set(record.positions[i],record.positions[i+1],record.positions[i+2]),new pc.Vec3()));
     return result;
    }
    const result=[];
    if(knife)for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])result.push(knife.getWorldTransform().transformPoint(new pc.Vec3(x,y,z)));
    return result;
   };
   trial.knifeModel=actual?'A1':'fallback';
   trial.knifeVertices=actual?record.positions.length/3:0;
   trial.grip=gripReceipt(root);
   trial.wrists=['R','L'].map(side=>local(names.get('wrist.'+side).getPosition()));
   trial.errors=[rightError,leftError];
   trial.actualTip=local(tipWorld());
   trial.tipResidual=Math.hypot(trial.actualTip.x-trial.tip.x,trial.actualTip.y-trial.tip.y,trial.actualTip.z-trial.tip.z);
   trial.bladeCorners=geometry().map(local);
   reportPrep(trial);
   // Read the live scene after rendering/pausing, not the last IK receipt.
   const fixture=prepFixture;
   window.__PrepLiveContact=()=>{
    if(!root.enabled||!fixture?.parent||!fixture.enabled)return null;
    const inverse=new pc.Mat4().copy(fixture.getWorldTransform()).invert();
    const local=p=>{const v=inverse.transformPoint(p);return [v.x,v.y,v.z];};
    const distance=(p,q)=>Math.hypot(p[0]-q.x,p[1]-q.y,p[2]-q.z);
    const wrists=['R','L'].map(side=>local(names.get('wrist.'+side).getPosition()));
    const tip=local(tipWorld()),corners=geometry().map(local);
    return {board:prepBoardReceipt(pc,fixture),knifeModel:actual?'A1':'fallback',knifeVertices:actual?record.positions.length/3:0,targetId:f.targetId,wrists,tip,wristError:Math.max(...wrists.map((p,i)=>distance(p,trial.targets[i]))),tipError:distance(tip,trial.tip),gripDistance:gripReceipt(root).palmGripDistance,grip:gripReceipt(root),bladeMin:Math.min(...corners.map(p=>p[1]))};
   };
  }
  return {prop:root,targetError:rightError,leftError,palmGripDistance,cookingReady:kind!=='cook'||!!cookPose};
 }
 function destroy(){clear();for(const root of tools.values())root.destroy();tools.clear();mat.destroy();metal.destroy();ceramic.destroy();}
 function prepHoldIdentity(f){
  if(f?.targetId!==prepFixtureId||!prepFixture?.parent||!prepFixture.enabled)return null;
  const model=prepFixture.findByName('Meshy furniture '+f.sku);
  if(!model?.parent||!model.enabled)return null;
  const tool=admittedPrepKnife(tools.get('prep'));
  if(!tool)return null;
  return {fixture:prepFixture,fixtureParent:prepFixture.parent,model,modelParent:model.parent,...tool};
 }
 function washHoldIdentity(f){
  if(f?.targetId!==prepFixtureId||!prepFixture?.parent||!prepFixture.enabled)return null;
  const root=tools.get('wash'),plate=root?.children[0];
  if(root?.parent!==a.wrapper||plate?.parent!==root||!plate?.enabled)return null;
  // Wash currently has its existing synchronous cylinder, not an async GLB
  // tool. Geometry qualification is deliberately a separate food.clean gate.
  // A later actual furniture model replacing the loading fallback invalidates
  // the previous hold; a detached or disabled owner can never be replayed.
  const selected=prepFixture.findByName('Meshy furniture '+f.sku);
  const model=selected?.parent&&selected.enabled?selected:null;
  if(washProfileForSku(f.sku)&&!model)return null;
  return {fixture:prepFixture,fixtureParent:prepFixture.parent,model,modelParent:model?.parent??null,
   tool:root,toolParent:root.parent,plate,plateParent:plate.parent};
 }
 return {apply,clear,destroy,gripBones,refreshCookProps,restoreCookStance,prepHoldIdentity,washHoldIdentity};
}

/** The same choreography on the immutable Alex/Mira Mixamo skins. */
export function createNativeKitchenMotion(pc,model,avatar){
 const names=new Map();
 for(const [side,suffix] of [['Left','L'],['Right','R']])for(const [part,key] of [['Arm','upperarm01'],['ForeArm','lowerarm01'],['Hand','wrist']])
  names.set(key+'.'+suffix,model.findByName('mixamorig:'+side+part));
 names.set('head',model.findByName('mixamorig:Head'));names.set('root',model.findByName('mixamorig:Hips'));
 if([...names.values()].some(b=>!b))return {ready:false,setFrame(){},apply(){}};
 const overlay=createKitchenOverlay(pc,{wrapper:avatar,prepVisualRoot:model},names);let frame=null,paused=false,held=null;
 const nativeParent=model.parent;let prepProp=null;
 const joints=[...new Set([model.findByName('mixamorig:Spine'),...['R','L'].flatMap(side=>['upperarm01','lowerarm01','wrist'].map(b=>names.get(b+'.'+side))),...overlay.gripBones].filter(Boolean))];
 // Prep inherits animated Hips/Spine/Shoulder transforms. The first paused
 // Anim update precedes the adapter disabling playback, so hold the complete
 // last-solved local chain, not only the IK rotations beneath those parents.
 function ancestorClosure(input){
  const nodes=[],seen=new Set();let ready=true;
  for(const joint of input){
   const chain=[],visiting=new Set();let node=joint;
   while(node&&node!==model&&!visiting.has(node)){chain.push(node);visiting.add(node);node=node.parent;}
   if(node!==model){ready=false;break;}
   for(const node of chain)if(!seen.has(node)){seen.add(node);nodes.push({node,parent:node.parent});}
  }
  return {nodes,ready};
 }
 const prepHierarchy=ancestorClosure(joints);
 // Only wash needs both complete hand chains. Preserve prep/cook scopes.
 const washHierarchy=ancestorClosure([...joints,...['Right','Left'].flatMap(side=>
  ['Thumb','Index','Middle','Ring','Pinky'].flatMap(d=>[1,2,3].map(i=>model.findByName('mixamorig:'+side+'Hand'+d+i)))).filter(Boolean)]);
 const standingHierarchy=s=>s?.kind==='wash'?washHierarchy:prepHierarchy;
 const isStanding=s=>nativeStandingKitchenPrefab(s)!==null;
 const standingOwner=s=>s.kind==='prep'?overlay.prepHoldIdentity(s.frame):overlay.washHoldIdentity(s.frame);
 const isHeld=s=>isStanding(s)||s?.kind==='cook'&&hasFittedCookware(s.frame?.sku);
 const isCopper=s=>s?.kind==='cook'&&hasFittedCookware(s.frame?.sku);
 function capture(prop){
  return {targetId:frame.frame.targetId,kind:frame.kind,position:model.getLocalPosition().clone(),
   rotations:isStanding(frame)?null:joints.map(b=>b.getLocalRotation().clone()),
   prepPose:isStanding(frame)?standingHierarchy(frame).nodes.map(({node})=>({node,position:node.getLocalPosition().clone(),
    rotation:node.getLocalRotation().clone(),scale:node.getLocalScale().clone()})):null,
   prop,propPosition:prop.getLocalPosition().clone(),propRotation:prop.getLocalRotation().clone(),
   propScale:frame.kind==='wash'?prop.getLocalScale().clone():null,
   prepOwner:isStanding(frame)?standingOwner(frame):null};
 }
 function restore(){
  // Native adapters write their base pose even on pause. Reapply the last
  // solved visual pose in local space, with no simulation or IK time advance.
  model.setLocalPosition(held.position);
  if(held.prepPose)for(const p of held.prepPose){
   p.node.setLocalPosition(p.position);p.node.setLocalRotation(p.rotation);p.node.setLocalScale(p.scale);
  }
  else joints.forEach((b,i)=>b.setLocalRotation(held.rotations[i]));
  held.prop.setLocalPosition(held.propPosition);held.prop.setLocalRotation(held.propRotation);
  if(held.propScale)held.prop.setLocalScale(held.propScale);
  held.prop.enabled=true;
  if(frame?.kind==='cook')overlay.refreshCookProps(frame.frame);
 }
 function applyCurrent(){
  if(!frame)return;
  if(isStanding(frame)&&(model.parent!==nativeParent||!nativeParent||prepProp&&prepProp.parent!==avatar||
   !standingHierarchy(frame).ready||standingHierarchy(frame).nodes.some(p=>p.node.parent!==p.parent))){
   held=null;overlay.clear();return;
  }
  if(!isHeld(frame)){if(!paused)overlay.apply(frame);return;}
  if(paused&&held&&isStanding(frame)){
   const owner=standingOwner(frame),before=held.prepOwner;
   if(!owner||!before||Object.keys(before).some(key=>owner[key]!==before[key])){
    held=null;overlay.clear();
   }
  }
  if(paused&&held){restore();return;}
  const result=overlay.apply(frame);
  if(isStanding(frame)&&result?.prop)prepProp=result.prop;
  held=result?.prop?.enabled&&(frame.kind!=='cook'||result.cookingReady)?capture(result.prop):null;
  if(isStanding(frame)&&held&&!held.prepOwner){held=null;overlay.clear();}
 }
 return {ready:true,setFrame(s,freeze=false){
  const previous=frame;
  frame=s&&['prep','cook','grill','wash','meal'].includes(s.kind)?s:null;paused=freeze;
  const prepChanged=isStanding(previous)&&(!isStanding(frame)||previous.kind!==frame.kind||previous.frame.targetId!==frame.frame.targetId||previous.frame.sku!==frame.frame.sku);
  if(!isHeld(frame)||held?.targetId!==frame.frame.targetId||held?.kind!==frame.kind||prepChanged)held=null;
  // Leaving copper also releases its owned stance on a non-null paused
  // kitchen frame, whose normal apply path intentionally does not advance.
  const copperChanged=isCopper(previous)&&(!isCopper(frame)||previous.frame.targetId!==frame.frame.targetId);
  if(!frame||copperChanged||prepChanged||previous?.kind==='meal'&&frame.kind!=='meal')overlay.clear();
 },
 restorePaused(){
  if(frame?.kind==='meal'){
   if(frame.frame?.seatId&&frame.frame?.targetId&&frame.frame?.plate)overlay.apply(frame);
   else overlay.clear();
   return;
  }
  if(isStanding(frame)){
   // Both native adapters call this after the final avatar/base-position
   // writers. Solve prep once here on the current frame; cold pause can
   // capture once, and an existing paused hold only restores its pose.
   applyCurrent();return;
  }
  if(paused&&isHeld(frame)&&held)restore();
  else if(!paused&&isCopper(frame)&&held?.kind==='cook'&&held.targetId===frame.frame.targetId){
   // Both adapters call this hook after their late base-position writer.
   // elapsed may already advance; the constant stance belongs to this target.
   overlay.restoreCookStance(frame.frame);
  }
 },
 apply(){
  // Script postUpdate precedes the game/native adapter's final root writers.
  // Native standing contact belongs exclusively to their late hook above.
  if(isStanding(frame)||frame?.kind==='meal')return;
  applyCurrent();
 },destroy(){frame=null;held=null;overlay.destroy();}};
}


/** Final, presentation-only hand contacts. Metres, PlayCanvas world space.
 * Sampling the real chain keeps the same targets usable on both body families. */
const ease=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
export function cookedTransfer(action){
 const stage=action?.id==='cook'?action.cookStage:action?.id==='grill'?action.grillStage:null;
 if(!action?.targetInstanceId||!Number.isFinite(action.elapsed)||action.elapsed<0)return null;
 if(stage==='toFridgeStore'&&action.phase==='walking')return {progress:0,placement:0};
 if(stage!=='storing'||action.phase!=='using')return null;
 return fridgeActionFrame(action);
}

export function mealArms(pc,rig){
 if(!rig?.base||!rig.model)return null;
 const {model,native}=rig;
 const names=native?null:new Map((rig.bones||[]).map(b=>[b.name,b]));
 const V=(...x)=>new pc.Vec3(...x);
 function arm(side){
  const prefix=side==='L'?'Left':'Right';
  const joint=(mix,cas)=>native?model.findByName('mixamorig:'+prefix+mix):names.get(cas+'.'+side);
  const upper=joint('Arm','upperarm01'),lower=joint('ForeArm','lowerarm01'),hand=joint('Hand','wrist');
  const fingers=['Index','Middle','Ring','Pinky'].map((name,i)=>joint('Hand'+name+'1','finger'+(i+2)+'-1'));
  if(!upper||!lower||!hand||fingers.some(b=>!b))return null;
  return {upper,lower,hand,fingers,side};
 }
 const R=arm('R'),L=arm('L');
 const head=native?model.findByName('mixamorig:Head'):names.get('head');
 const spine=native?model.findByName('mixamorig:Spine'):names.get('spine05');
 if(!R||!L||!head)return null;
 const up=V(0,1,0);
 const writes=new Map();
 function release(){
  for(const [bone,{before,after}] of writes){
   const q=bone.getLocalRotation();
   if(after&&Math.abs(q.x*after.x+q.y*after.y+q.z*after.z+q.w*after.w)>.9999999)bone.setLocalRotation(before);
  }
  writes.clear();
 }
 function rotate(bone,q){
  const before=bone.getLocalRotation().clone();
  bone.setRotation(q);
  writes.set(bone,{before,after:bone.getLocalRotation().clone()});
 }
 function turn(bone,child,goal){
  const pos=bone.getPosition();
  const from=child.getPosition().clone().sub(pos).normalize(),to=V().copy(goal).sub(pos).normalize();
  rotate(bone,new pc.Quat().setFromDirections(from,to).mul(bone.getRotation()));
 }
 function palm({hand,fingers,side}){
  const wrist=hand.getPosition().clone(),points=fingers.map(b=>b.getPosition().clone());
  const across=points[0].clone().sub(points[3]),width=across.length();across.normalize();
  const forward=points.reduce((s,p)=>s.add(p),V()).mulScalar(.25).sub(wrist);
  forward.sub(across.clone().mulScalar(forward.dot(across)));
  const length=forward.length();forward.normalize();
  const face=V().cross(forward,across).mulScalar(side==='L'?-1:1).normalize();
  if(!(length>.02&&width>.015&&valid(wrist)&&valid(face)))return null;
  return {forward,across,face,length,width,wrist};
 }
 function contact(p){
  return p.wrist.clone().add(p.forward.clone().mulScalar(p.length*.72)).add(p.face.clone().mulScalar(p.width*.16));
 }
 function basis(){
  const right=R.upper.getPosition().clone().sub(L.upper.getPosition());right.y=0;right.normalize();
  const front=V().cross(up,right).normalize();
  const mid=V().lerp(L.upper.getPosition(),R.upper.getPosition(),.5);
  return {right,front,mid};
 }
 function support(chain,goal,front,side){
  const p=palm(chain),{upper,lower,hand}=chain;
  const axis=front.clone().sub(side.clone().mulScalar(.34)).normalize();
  const wrist=goal.clone().sub(axis.clone().mulScalar(.72*p.length)).sub(up.clone().mulScalar(.16*p.width));
  const hip=upper.getPosition().clone();
  const pole=hip.clone().add(side.clone().mulScalar(.36)).sub(up.clone().mulScalar(.6));
  const plan=solveTwoBoneTargets({hip,knee:lower.getPosition(),ankle:hand.getPosition(),target:wrist,pole,maxStretch:.99});
  turn(upper,lower,plan.knee);turn(lower,hand,plan.ankle);
  const current=palm(chain),align=new pc.Quat().setFromDirections(current.forward,axis);
  const face=align.transformVector(current.face);
  const angle=Math.atan2(axis.dot(V().cross(face,up)),face.dot(up))*180/Math.PI;
  rotate(hand,new pc.Quat().setFromAxisAngle(axis,angle).mul(align).mul(hand.getRotation()));
  return contact(palm(chain));
 }
 function ready(){
  return [L,R].every(c=>[c.upper,c.lower,c.hand,...c.fingers].every(b=>b.parent&&valid(b.getPosition()))&&
   c.upper.getPosition().distance(c.lower.getPosition())>.02&&c.lower.getPosition().distance(c.hand.getPosition())>.02&&palm(c));
 }
 function dining(plate){
  release();
  if(!valid(plate)||!ready())return null;
  const {mid,right,front}=basis();
  const food=V().copy(plate).add(up.clone().mulScalar(.065));
  const reach=R.upper.getPosition().distance(R.lower.getPosition())+R.lower.getPosition().distance(R.hand.getPosition());
  // A distant legal pairing cannot be reached by extending the forearm.
  // Bring the one visible dish to the free palm while seated.
  if(food.distance(R.upper.getPosition())<reach+.12&&food.clone().sub(mid).dot(front)>.08)return V().copy(plate);
  const left=right.clone().mulScalar(-1);
  const goal=mid.add(front.clone().mulScalar(.32)).add(left.clone().mulScalar(.105));
  goal.y=Math.max(plate.y+.055,goal.y-.32);
  const supported=support(L,goal,front,left);
  return supported.add(right.mulScalar(.09)).add(up.clone().mulScalar(.012));
 }
 function carry(prop,transfer,shelf){
  release();
  if(!ready()||!transfer||!valid(shelf))return false;
  const {mid,right,front}=basis(),{placement:t,progress}=transfer;
  const scale=prop.tray.getLocalScale(),radius=scale.x*.5,halfHeight=scale.y*.5;
  const center=mid.add(front.clone().mulScalar(.36));
  center.y-=.34;
  center.lerp(center.clone(),shelf,t);
  center.y+=.065*Math.sin(Math.PI*t);
  // The door hand is reserved during opening. After placement the shelf
  // owns the dish, while the arms and door finish their native sequence.
  const extension=t*(1-ease((progress-.47)/.2));
  if(spine&&extension>0){
   const tilt=new pc.Quat().setFromAxisAngle(right,-(native?39:24)*extension);
   rotate(spine,tilt.mul(spine.getRotation()));
  }
  if(progress<=.47){
   // Slide from the sides to the near rim as the dish enters the fridge.
   const angle=t*Math.PI*.35;
   for(const chain of [L,R]){
    if(chain===R&&progress>.035&&progress<.24)continue;
    const side=right.clone().mulScalar(chain===R?1:-1);
    const socket=center.clone().add(side.clone().mulScalar((radius-.008)*Math.cos(angle)))
     .sub(front.clone().mulScalar((scale.z*.5-.008)*Math.sin(angle)));
    socket.y-=halfHeight;
    support(chain,socket,front,side);
   }
  }
  prop.tray.setPosition(center);
  prop.tray.setEulerAngles(0,Math.atan2(front.x,front.z)*180/Math.PI,0);
  prop.food.setPosition(center.x,center.y+halfHeight+.043,center.z);
  return true;
 }
 return {release,dining,carry,basis};
}

export function spoonPath(pc,plate,head,shoulder,front,right,elapsed){
 const up=new pc.Vec3(0,1,0),bite=(1-Math.cos(elapsed*2*Math.PI/3.1))*.5;
 const scoop=plate.clone().add(up.clone().mulScalar(.066)).add(right.clone().mulScalar(.025));
 const mouth=head.clone().add(front.clone().mulScalar(.135)).sub(up.clone().mulScalar(.10));
 const bowl=new pc.Vec3().lerp(scoop,mouth,bite);
 bowl.y+=.07*Math.sin(Math.PI*bite);
 const across=scoop.clone().sub(shoulder);across.y*=.44;across.normalize();
 const towardMouth=right.clone().mulScalar(-.74).sub(front.clone().mulScalar(.67)).normalize();
 across.lerp(across.clone(),towardMouth,ease(bite)).normalize();
 const forward=up.clone().sub(across.clone().mulScalar(up.dot(across))).normalize();
 const normal=new pc.Vec3().cross(forward,across).normalize();
 return {bowl,forward,normal,across};
}
