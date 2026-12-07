/** Shared food.clean workspace; no product or actor-specific pose choices.
 * Exact geometry admission remains separate from the standing-action lifecycle.
 */
import {meshyFurnitureSpec} from './meshy-furniture-policy.js';
export const WASH_WORKSPACE=Object.freeze({
 id:'food.clean.workspace.v1',center:Object.freeze([0,1.18,-.17]),
 radius:.125,thickness:.025,period:2.4,stance:.30,
 // A common basin-safe working volume; choose the smallest feasible
 // displacement from the nominal center using measured arm spheres.
 centerYMax:1.30,centerZMin:-.20,centerStep:.01,planningMargin:.010,
 leanCandidates:Object.freeze([25,30,35]),reachFactor:.985,reachMargin:.003,
 wristLimit:.025,palmLimit:.002
});
export const WASH_ASSETS=Object.freeze({
 '72ded944669c15f70a64624b0820805766f4a0e83f08fe03e9660d426478aae8':Object.freeze({assetFile:'sink.farm.q-a1-72ded944.glb',bytes:35132}),
 '2348a4ee9a11007dca5cced777c45a8c1565609e34082edbbbc0100e8cd08694':Object.freeze({assetFile:'sink.steel.q-s1-2348a4ee.glb',bytes:35168})
});
export function washProfileForSpec(spec,assets=WASH_ASSETS){
 if(!spec||spec.prefabId!=='sink'||spec.authoredSpace!=='instance-local'||
   spec.mount!=='floor'||spec.orientation!=='upright'||spec.rotationY!==0||
   typeof spec.sha256!=='string'||!Object.hasOwn(assets,spec.sha256))return null;
 const pin=assets[spec.sha256];
 return spec.assetFile===pin.assetFile&&spec.bytes===pin.bytes?WASH_WORKSPACE:null;
}
export function washProfileForSku(sku){return washProfileForSpec(meshyFurnitureSpec(sku));}

export function washCenterAllowed(center){
 const p=WASH_WORKSPACE;
 return Array.isArray(center)&&center.length===3&&center.every(Number.isFinite)&&
  center[0]===p.center[0]&&center[1]>=p.center[1]-1e-8&&center[1]<=p.centerYMax+1e-8&&
  center[2]>=p.centerZMin-1e-8&&center[2]<=p.center[2]+1e-8;
}
export function washPalmTarget(side,elapsed,width,length,center=WASH_WORKSPACE.center){
 if(!['R','L'].includes(side)||![elapsed,width,length].every(Number.isFinite)||elapsed<0||width<.015||length<.02||!washCenterAllowed(center))return null;
 const p=WASH_WORKSPACE,t=elapsed*2*Math.PI/p.period,r=side==='R';
 const x=r?-.075:.045+.025*Math.sin(t),z=r?-.075:-.025+.025*Math.cos(t);
 const fx=r?.22:-.22,fz=Math.sqrt(1-fx*fx);
 const anchor=[center[0]+x,center[1]+(r?-1:1)*p.thickness/2,center[2]+z];
 const forward=[fx,0,fz],across=[-fz,0,fx],normal=[0,-1,0];
 const palmar=[0,r?1:-1,0],depth=width*.16;
 const wrist=anchor.map((v,i)=>v-forward[i]*length*.72-palmar[i]*depth);
 return {side,anchor,forward,across,normal,palmar,wrist};
}

// Whole-stroke admission: .003 bounds unsampled ellipse arc travel with
// 32 phases. Arm length is read from the actual current skeleton.
export function washReachBudget(arms,center=WASH_WORKSPACE.center){
 if(!Array.isArray(arms)||arms.length!==2||!washCenterAllowed(center))return null;
 let margin=Infinity;
 for(const arm of arms){
  if(!arm||!['R','L'].includes(arm.side)||!Array.isArray(arm.shoulder)||arm.shoulder.length!==3||
   ![...arm.shoulder,arm.length,arm.width,arm.palmLength].every(Number.isFinite)||arm.length<=0)return null;
  for(let i=0;i<32;i++){
   const target=washPalmTarget(arm.side,i*WASH_WORKSPACE.period/32,arm.width,arm.palmLength,center);
   if(!target)return null;
   const d=Math.hypot(...target.wrist.map((v,k)=>v-arm.shoulder[k]));
   margin=Math.min(margin,WASH_WORKSPACE.reachFactor*arm.length-d);
  }
 }
 return {margin,reachable:margin>=WASH_WORKSPACE.reachMargin};
}

// Intersect the actual two-arm reach spheres over the complete stroke.
// For each permitted depth solve the interval of possible plate heights;
// choose the nearest nominal position on a 10mm grid. This replaces
// waiting for a social-gesture frame to happen to be reachable. Geometry
// and both hands use this same center, with extra planning headroom.
export function chooseWashCenter(arms){
 const p=WASH_WORKSPACE,initial=washReachBudget(arms);
 if(!initial)return null;
 if(initial.margin>=p.planningMargin)return {center:[...p.center],budget:initial,displacement:0};
 let best=null;
 const count=Math.round((p.center[2]-p.centerZMin)/p.centerStep);
 for(let j=0;j<=count;j++){
  const z=Math.round((p.center[2]-j*p.centerStep)*100)/100;
  const nominal=[p.center[0],p.center[1],z];
  let lo=p.center[1],hi=p.centerYMax,valid=true;
  for(const a of arms)for(let i=0;i<32;i++){
   const t=washPalmTarget(a.side,i*p.period/32,a.width,a.palmLength,nominal);
   const maxReach=p.reachFactor*a.length-p.planningMargin;
   const h2=maxReach*maxReach-(t.wrist[0]-a.shoulder[0])**2-(t.wrist[2]-a.shoulder[2])**2;
   if(h2<0||maxReach<=0){valid=false;break;}
   const dy=t.wrist[1]-nominal[1],r=Math.sqrt(h2);
   lo=Math.max(lo,a.shoulder[1]-dy-r);hi=Math.min(hi,a.shoulder[1]-dy+r);
   if(lo>hi){valid=false;break;}
  }
  if(!valid)continue;
  const y=Math.round((p.center[1]+Math.ceil((lo-p.center[1]-1e-10)/p.centerStep)*p.centerStep)*100)/100;
  if(y>hi+1e-8)continue;
  const center=[p.center[0],y,z],budget=washReachBudget(arms,center);
  if(!budget||budget.margin<p.planningMargin-1e-8)continue;
  const displacement=Math.hypot(y-p.center[1],z-p.center[2]);
  if(!best||displacement<best.displacement-1e-8)
   best={center,budget,displacement};
 }
 return best;
}

// A standing contact may start only after the presentation reaches its
// canonical instance-local approach. Preserve the existing visual easing;
// finish only its last centimetre/two degrees, not the domain position.
export function settledWashDisplayPose(display,target){
 const next=target&&{x:target.x,y:target.y,z:target.z,pitch:target.pitch,yaw:target.yaw,roll:target.roll??0};
 if(!display||!next||!Object.values(next).every(Number.isFinite)||
    !Object.keys(next).every(k=>Number.isFinite(display[k])))return null;
 const angle=(a,b)=>Math.abs((((b-a+540)%360)+360)%360-180);
 if(Math.hypot(display.x-next.x,display.y-next.y,display.z-next.z)>.01||
    ['pitch','yaw','roll'].some(k=>angle(display[k],next[k])>2))return null;
 return next;
}

// Own the plan for one actual action and render-entity lifetime. It is not
// a save field: cold admission recomputes from the same settled source.
// Re-evaluate the reach gate on every stroke, not the selected center.
export function createWashPlanLock(){
 let held=null;
 function read(key,elapsed){
  if(held&&(elapsed<held.elapsed||held.key.length!==key.length||held.key.some((v,i)=>v!==key[i])))held=null;
  return held?.plan??null;
 }
 function commit(key,elapsed,plan){
  const before=read(key,elapsed);
  if(before){held.elapsed=elapsed;return before;}
  held={key:[...key],elapsed,plan:Object.freeze({lean:plan.lean,center:Object.freeze([...plan.center])})};
  return held.plan;
 }
 return {read,commit,clear(){held=null;}};
}

// Resolve the real base joints for the existing Mixamo and CAS schemas.
// No guessed fallback to a similarly named bone.
export function washHandKnuckles(nativeModel,names,side){
 if(!['R','L'].includes(side))return null;
 const bones=['Index','Middle','Ring','Pinky'].map((label,i)=>nativeModel?
  nativeModel.findByName('mixamorig:'+(side==='R'?'Right':'Left')+'Hand'+label+'1'):
  names.get('finger'+(i+2)+'-1.'+side));
 return bones.every(Boolean)?bones:null;
}

// Existing two-bone solver and common owned stance; no domain writes.
export function createWashWorkspace({pc,a,names,reach,applyStance,releaseStance}){
 let writes=null;
 const planLock=createWashPlanLock();
 const qdot=(x,y)=>Math.abs(x.x*y.x+x.y*y.y+x.z*y.z+x.w*y.w);
 const xyz=v=>[v.x,v.y,v.z],V=v=>new pc.Vec3(...v);
 const getBone=(side,part)=>names.get(part+'.'+side);
 function palm(side){
  const wrist=getBone(side,'wrist');
  const knuckles=washHandKnuckles(a.prepVisualRoot,names,side);
  if(!wrist||!knuckles)return null;
  const w=wrist.getPosition().clone(),points=knuckles.map(b=>b.getPosition().clone());
  const across=points[0].clone().sub(points[3]),width=across.length();
  const forward=points.reduce((sum,p)=>sum.add(p),new pc.Vec3()).mulScalar(.25).sub(w);
  across.normalize();forward.sub(across.clone().mulScalar(forward.dot(across)));
  const length=forward.length();forward.normalize();
  if(!Number.isFinite(width+length)||width<.015||length<.02)return null;
  const normal=new pc.Vec3().cross(forward,across).normalize();
  return {wrist,w,across,forward,normal,width,length};
 }
 function clear(preservePlan=false){
  if(!preservePlan)planLock.clear();
  if(!writes)return;
  for(const [bone,record] of writes)if(record.after&&qdot(bone.getLocalRotation(),record.after)>.999999)
   bone.setLocalRotation(record.before);
  writes=null;
 }
 function finish(){if(writes)for(const [bone,r] of writes)r.after=bone.getLocalRotation().clone();}
 function apply(f,fixture,root){
  const profile=washProfileForSku(f.sku),model=fixture?.findByName('Meshy furniture '+f.sku);
  const spine=a.prepVisualRoot?.findByName('mixamorig:Spine')||names.get('spine05');
  const feet=['R','L'].map(s=>a.prepVisualRoot?.findByName('mixamorig:'+(s==='R'?'Right':'Left')+'Foot')||names.get('foot.'+s));
  const armBones=['R','L'].flatMap(s=>['upperarm01','lowerarm01','wrist'].map(b=>getBone(s,b)));
  const fail=(reason,detail={})=>{
   finish();clear(true);releaseStance();root.enabled=false;
   return {prop:null,targetError:null,leftError:null,washTrial:{phase:'waiting',reason,targetId:f.targetId,elapsed:f.elapsed,...detail}};
  };
  if(!profile||!fixture?.parent||!fixture.enabled||!model?.parent||!model.enabled||
   !spine||feet.some(b=>!b)||armBones.some(b=>!b)||root.parent!==a.wrapper)return fail('owner-or-geometry-not-ready');
  const world=fixture.getWorldTransform(),inv=new pc.Mat4().copy(world).invert();
  const local=v=>inv.transformPoint(v),toWorld=v=>world.transformPoint(V(v));
  // The legacy adapter's body heading is still easing when the broad
  // shoulder-direction check first passes. Planning in that transient frame
  // caused grid-cell changes and different cold-reload choices. The CAS
  // adapter already presents a settled source; legacy must actually finish.
  const sourcePos=local(a.wrapper.getPosition());
  const sourceAxis=v=>inv.transformVector(a.wrapper.getWorldTransform().transformVector(V(v))).normalize();
  const sourceFront=sourceAxis([0,0,1]),sourceUp=sourceAxis([0,1,0]);
  const sourceFrame={position:xyz(sourcePos),forward:xyz(sourceFront),up:xyz(sourceUp)};
  // All rigs require the actual supported floor, not merely reachable wrists.
  // A yard-side stance was formerly admitted for CAS at y=-.53m.
  if(Math.abs(sourcePos.y)>.0001)return fail('standing-floor-mismatch',{sourceFrame});
  if(a.prepVisualRoot&&(
   Math.hypot(sourcePos.x,sourcePos.y,sourcePos.z+1.05)>.0001||
   sourceFront.distance(V([0,0,1]))>.0001||sourceUp.distance(V([0,1,0]))>.0001))
   return fail('source-aligning',{sourceFrame});
  const shoulder=s=>getBone(s,'upperarm01').getPosition().clone();
  const shoulders=()=>['R','L'].map(s=>local(shoulder(s)));
  const [r0,l0]=shoulders();
  if(l0.x-r0.x<.20||Math.abs(l0.z-r0.z)>.15)return fail('turning');
  const visual=a.prepVisualRoot||a.wrapper,baseLocal=local(visual.getPosition());
  if(Math.abs(baseLocal.x)>.12||Math.abs(baseLocal.z+1.05)>.15)return fail('stance-settling');
  const key=[f.targetId,f.sku,fixture,fixture.parent,model,model.parent,visual,visual.parent,root,root.parent];
  const locked=planLock.read(key,f.elapsed);
  writes=new Map([spine,...armBones].map(b=>[b,{before:b.getLocalRotation().clone(),after:null}]));
  applyStance(visual,fixture,world.transformVector(new pc.Vec3(0,0,profile.stance)));
  const footBefore=feet.map(b=>local(b.getPosition()));
  const pitchAxis=world.transformVector(new pc.Vec3(1,0,0)).normalize();
  const yawAxis=world.transformVector(new pc.Vec3(0,1,0)).normalize();
  const rotate=(axis,deg)=>spine.setRotation(new pc.Quat().setFromAxisAngle(axis,deg).mul(spine.getRotation()));
  const lean=()=>{
   const [r,l]=shoulders(),p=local(spine.getPosition());
   return Math.atan2((r.z+l.z)/2-p.z,(r.y+l.y)/2-p.y)*180/Math.PI;
  };
  const measure=()=>['R','L'].map(side=>{
   const p=palm(side),s=shoulder(side),e=getBone(side,'lowerarm01').getPosition(),h=getBone(side,'wrist').getPosition();
   return p?{side,shoulder:xyz(local(s)),length:s.distance(e)+e.distance(h),width:p.width,palmLength:p.length}:null;
  });
  let choice=null,budget=null,arms=null;
  const attempts=[];
  for(const targetLean of locked?[locked.lean]:profile.leanCandidates){
   spine.setLocalRotation(writes.get(spine).before);
   rotate(pitchAxis,Math.max(-45,Math.min(45,targetLean-lean())));
   const [r,l]=shoulders();
   rotate(yawAxis,Math.max(-18,Math.min(18,Math.atan2(l.z-r.z,l.x-r.x)*180/Math.PI)));
   rotate(pitchAxis,Math.max(-3,Math.min(3,targetLean-lean())));
   arms=measure();
   if(arms.some(arm=>!arm))return fail('hand-frame-not-ready',{arms});
   budget=washReachBudget(arms);
   const fixedBudget=locked?washReachBudget(arms,locked.center):null;
   const plan=locked?(fixedBudget?.reachable?{center:locked.center,budget:fixedBudget,displacement:0}:null):chooseWashCenter(arms);
   attempts.push({lean:targetLean,budget,plan});
   if(plan&&(!choice||plan.displacement<choice.plan.displacement-1e-8))
    choice={lean:targetLean,plan,rotation:spine.getLocalRotation().clone()};
   if(choice?.plan.displacement===0)break;
  }
  if(!choice)return fail(locked?'locked-workspace-unreachable':'whole-stroke-unreachable',{budget,arms,attempts,sourceFrame,locked});
  spine.setLocalRotation(choice.rotation);
  const chosen=choice.lean,center=choice.plan.center;
  arms=measure();budget=washReachBudget(arms,center);
  if(!budget?.reachable)return fail('selected-workspace-unreachable',{budget,arms,center,attempts});
  const footResidual=Math.max(...feet.map((b,i)=>local(b.getPosition()).distance(footBefore[i])));
  if(footResidual>.001)return fail('torso-moved-feet',{footResidual});
  const parentWorld=a.wrapper.getWorldTransform();
  const scales=[[1,0,0],[0,1,0],[0,0,1]].map(axis=>parentWorld.transformVector(V(axis)).length());
  if(scales.some(x=>!Number.isFinite(x)||x<=0)||Math.max(...scales)-Math.min(...scales)>.0001)
   return fail('nonuniform-tool-parent',{scales});
  root.setLocalScale(...scales.map(v=>1/v));
  root.setPosition(toWorld(center));root.setRotation(fixture.getRotation());
  const contacts=[];
  for(const arm of arms){
   const side=arm.side,plan=washPalmTarget(side,f.elapsed,arm.width,arm.palmLength,center);
   const target=toWorld(plan.wrist),error=reach(side,{x:target.x,y:target.y,z:target.z});
   const actual=palm(side);if(!actual)return fail('hand-not-ready');
   const across=world.transformVector(V(plan.across)).normalize(),forward=world.transformVector(V(plan.forward)).normalize();
   const first=new pc.Quat().setFromDirections(actual.across,across);
   const second=new pc.Quat().setFromDirections(first.transformVector(actual.forward),forward);
   actual.wrist.setRotation(new pc.Quat().mul2(second,first).mul(actual.wrist.getRotation()));
   const after=palm(side);if(!after)return fail('hand-degenerate');
   const palmar=after.normal.clone().mulScalar(side==='R'?-1:1);
   const contact=after.w.clone().add(after.forward.clone().mulScalar(after.length*.72)).add(palmar.mulScalar(after.width*.16));
   const residual=contact.distance(toWorld(plan.anchor));
   const fore=after.w.clone().sub(getBone(side,'lowerarm01').getPosition()).normalize();
   const wristAngle=Math.acos(Math.max(-1,Math.min(1,fore.dot(after.forward))))*180/Math.PI;
   contacts.push({side,error,residual,wristAngle,anchor:plan.anchor,actual:xyz(local(contact)),wrist:xyz(local(after.w)),
    forward:xyz(inv.transformVector(after.forward).normalize()),normal:xyz(inv.transformVector(after.normal).normalize())});
  }
  if(contacts.some(c=>!Number.isFinite(c.error+c.residual)||c.error>profile.wristLimit||c.residual>profile.palmLimit))
   return fail('contact-residual',{contacts,budget,arms,chosen});
  finish();root.enabled=true;
  planLock.commit(key,f.elapsed,{lean:chosen,center});
  return {prop:root,targetError:contacts[0].error,leftError:contacts[1].error,palmGripDistance:contacts[0].residual,
   washTrial:{phase:'working',targetId:f.targetId,elapsed:f.elapsed,contacts,arms,budget,chosen,actualLean:lean(),footResidual,
    sourceFrame,planRetained:!!locked,stance:xyz(local(visual.getPosition())),center,plate:xyz(local(root.getPosition()))}};
 }
 return {apply,clear};
}
