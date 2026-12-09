/** Diagnostic common storage palm-contact candidate. The existing action,
 * moving GLB part and actual measured skeleton are authoritative. No domain
 * mutation, bone scaling, navigation-root/foot shift, props or new animation assets.
 * Anatomical hand metadata covers only admitted source/handle pairs; actual
 * weighted-skin contact and full furniture qualification remain separate gates.
 */
import {solveStorageArm,solveStorageArmTransition,storageBodyProxyClearance,STORAGE_STANCE_CANDIDATES,storageSourceReadiness,storageHandMotionWeights,storageHandDockingPoint} from './storage-contact.mjs';
import {solveTwoBoneTargets} from './interaction-anchors.js';
import {createStorageHandCalibrationCache,storageHandCalibrationFits,applyStorageHandCalibration} from './storage-hand-calibration.mjs';
import {STORAGE_HAND_CALIBRATIONS} from './storage-hand-calibrations.mjs';
const qdot=(a,b)=>Math.abs(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w);
const xyz=v=>[v.x,v.y,v.z];
export function createStorageReachPreview(pc,{measure=false}={}){
 const timings=measure?[]:null;
 const owners=new Map(),rigCache=new WeakMap(),receipts=new Map(),handProfiles=createStorageHandCalibrationCache(pc,STORAGE_HAND_CALIBRATIONS);
 const V=p=>new pc.Vec3(...p),targetVec=p=>new pc.Vec3(p.x,p.y,p.z);
 const visible=n=>{for(let p=n;p;p=p.parent)if(!p.enabled)return false;return true};
 const ancestor=(node,root)=>{for(let n=node;n;n=n.parent)if(n===root)return true;return false};
 function release(r){
  if(!r?.writes)return;
  // Do not restore across a fresh animation or a different entity owner.
  if(r.pelvisWrite){
   const {bone,before,after}=r.pelvisWrite;
   if(after&&bone.getLocalPosition().distance(after)<1e-6)bone.setLocalPosition(before);
  }
  for(const [b,{before,after}] of r.writes)if(after&&qdot(b.getLocalRotation(),after)>.999999)b.setLocalRotation(before);
  r.writes=null;r.pelvisWrite=null;
 }
 function clear(id){release(owners.get(id));owners.delete(id);receipts.delete(id);}
 function resolve(rig){
  if(!rig?.model||!rig.base||!visible(rig.model)||!visible(rig.base))return null;
  let v=rigCache.get(rig.model);if(v&&v.base===rig.base&&v.native===rig.native)return v;
  const byName=rig.native?name=>rig.model.findByName(name):name=>rig.bones?.find(b=>b.name===name);
  const hands={};
  for(const side of ['R','L']){
   const l=side==='R'?'Right':'Left',n=(native,cas)=>byName(rig.native?'mixamorig:'+l+native:cas+'.'+side);
   hands[side]={upper:n('Arm','upperarm01'),fore:n('ForeArm','lowerarm01'),wrist:n('Hand','wrist'),thigh:n('UpLeg','upperleg01'),shin:n('Leg','lowerleg01'),foot:n('Foot','foot'),knuckles:['Index','Middle','Ring','Pinky'].map((d,i)=>n('Hand'+d+'1','finger'+(i+2)+'-1')),
    digits:['Thumb','Index','Middle','Ring','Pinky'].map((d,i)=>Array.from({length:rig.native?4:3},(_,j)=>n('Hand'+d+(j+1),'finger'+(i+1)+'-'+(j+1))).filter(Boolean))};
  }
  if(Object.values(hands).some(h=>!h.upper||!h.fore||!h.wrist||!h.thigh||!h.shin||!h.foot||h.knuckles.some(b=>!b)))return null;
  const head=byName(rig.native?'mixamorig:Head':'head');
  const spines=(rig.native?['mixamorig:Spine','mixamorig:Spine1','mixamorig:Spine2'].map(byName):(rig.bones||[]).filter(b=>/^spine\d+$/.test(b.name))).filter(b=>b&&Object.values(hands).every(h=>ancestor(h.upper,b)&&!ancestor(h.foot,b))).sort((a,b)=>a.getPosition().y-b.getPosition().y);
  const pelvis=byName(rig.native?'mixamorig:Hips':'root');
  if(!head||!spines.length||!pelvis||!ancestor(spines[0],pelvis)||
     Object.values(hands).some(h=>!ancestor(h.thigh,pelvis)||!ancestor(h.shin,h.thigh)||!ancestor(h.foot,h.shin)))return null;
  v={base:rig.base,model:rig.model,native:rig.native,head,spine:spines[0],pelvis,hands};
  rigCache.set(rig.model,v);return v;
 }
 function palm(h){
  const w=h.wrist.getPosition().clone(),knuckles=h.knuckles.map(b=>b.getPosition().clone()),across=knuckles[0].clone().sub(knuckles[3]),width=across.length();
  if(!(width>=.015&&width<=.14))return null;
  across.normalize();const forward=knuckles.reduce((s,p)=>s.add(p),new pc.Vec3()).mulScalar(.25).sub(w),acrossOffset=forward.dot(across);
  forward.sub(across.clone().mulScalar(acrossOffset));const length=forward.length();if(!(length>=.02&&length<=.16))return null;forward.normalize();
  return {w,across,forward,normal:new pc.Vec3().cross(forward,across).normalize(),width,length,acrossOffset};
 }
 function target(h,p,profile){
  if(!h?.section||!['R','L'].includes(h.side))return null;
  const across=V(h.axis).mulScalar(h.side==='R'?-1:1),palmar=V(h.outward).mulScalar(-1);
  const normal=palmar.clone().mulScalar(h.side==='R'?-1:1),forward=new pc.Vec3().cross(across,normal).normalize();
  const anchor=V(h.point).add(V(h.outward).mulScalar(h.section[1]/2));
  if(p.width>.9*h.clearSpan)return null;
  // Centre the measured knuckle row on the clear span and leave it one
  // section half-height + 10mm beyond the shaft for inward finger flexion.
  const gripForward=p.length-h.section[0]/2-.010;if(gripForward<.005)return null;
  const wrist=anchor.clone().sub(across.clone().mulScalar(p.acrossOffset)).sub(forward.clone().mulScalar(gripForward)).sub(palmar.clone().mulScalar(.16*p.width));
  if(profile)wrist.add(forward.clone().mulScalar(profile.parameters[0])).add(palmar.clone().mulScalar(profile.parameters[1]));
  return {across,palmar,forward,anchor,gripForward,wrist};
 }
 function turn(bone,tip,goal){
  const from=tip.getPosition().clone().sub(bone.getPosition()),to=goal.clone().sub(bone.getPosition());
  if(from.length()<1e-5||to.length()<1e-5)return;
  const swing=new pc.Quat().setFromDirections(from.normalize(),to.normalize());
  bone.setRotation(swing.mul(bone.getRotation()));
 }

 // The asset factory owns source-specific skin calibration data. The
 // interaction sees only the exact anonymous geometry key and a measured
 // handle class. Resolving a profile never writes a live actor or fixture.
 function handCalibration(bones,h,side,refresh=false){
  return handProfiles.get(bones.model,h,side,refresh);
 }
 function closeDigits(h,calibration,weight,writes){
  const lengths=h.digits.map(chain=>chain.slice(1).map((b,j)=>b.getPosition().distance(chain[j].getPosition())));
  const applied=applyStorageHandCalibration(pc,calibration.source,calibration.profile,weight,writes);
  const names=['Thumb','Index','Middle','Ring','Pinky'];
  const digits=h.digits.map((chain,i)=>{
   const actualLengths=chain.slice(1).map((b,j)=>b.getPosition().distance(chain[j].getPosition()));
   const drift=Math.max(...actualLengths.map((v,j)=>Math.abs(v-lengths[i][j])));
   return {name:names[i],sourceLengths:lengths[i],actualLengths,drift};
  });
  return {ready:applied&&digits.every(d=>d.drift<=.001),method:'source-calibrated-anatomical',key:calibration.key,digits,
   scope:'exact calibrated local rotations and preserved real joint lengths; live weighted skin contact is independently qualified'};
 }
 function apply(id,rig,fixture,phase,actual,predict,bodyBoxes,actorPosition){
  let r=owners.get(id);release(r);
  const fail=(reason,detail={})=>{release(r);const receipt={status:'waiting',reason,...detail};receipts.set(id,receipt);return receipt};
  if(!phase||phase.phase==='idle'||(phase.phase==='release'&&phase.reachWeight<=0)){clear(id);return null;}
  const bones=resolve(rig);
  if(!bones||!fixture?.parent||!visible(fixture)||!actual?.handles?.length)return fail('rig-or-parts-not-ready',{rig:!!rig,bones:!!bones,fixture:!!fixture,parts:!!actual});
  if(!r||r.model!==bones.model||r.fixture!==fixture||r.modelId!==actual.modelId||phase.progress<r.progress){r={model:bones.model,fixture,modelId:actual.modelId,writes:null,plan:null,frames:null,refreshSource:true};owners.set(id,r);}
  r.progress=phase.progress;
  if(r.sourceChangedDuringContact)return fail('hand-source-changed-during-contact');
  if(r.unsupportedInfo)return fail('hand-calibration-unavailable',{calibrations:r.unsupportedInfo});
  const world=fixture.getWorldTransform(),inv=new pc.Mat4().copy(world).invert(),local=p=>inv.transformPoint(p);
  const facing=inv.transformVector(bones.base.getWorldTransform().transformVector(V([0,0,1]))).normalize(),base=local(bones.base.getPosition());
  const {spine,pelvis,hands,head}=bones,root=bones.base.getPosition().clone();
  const values=Object.values(hands),pelvisBase=pelvis.getPosition().clone(),pelvisLocal=pelvis.getLocalPosition().clone();
  const layer=bones.model.anim?.baseLayer;
  const sourceBaseError=actorPosition&&Number.isFinite(actorPosition.x)&&Number.isFinite(actorPosition.z)?
   Math.hypot(root.x-actorPosition.x,root.z-actorPosition.z,base.y):Infinity;
  const sourceClip=layer?.activeState??null;
  const eligibleSource=sourceBaseError<=.001&&facing.z>=.999999&&Math.abs(facing.x)<=.0015&&
   typeof sourceClip==='string'&&!layer.transitioning&&layer.activeStateCurrentTime===0&&bones.model.anim.speed===0;
  const landmarks=[xyz(base),xyz(local(pelvisBase)),xyz(local(spine.getPosition())),xyz(local(head.getPosition())),
   ...values.flatMap(h=>[h.upper,h.fore,h.wrist,h.thigh,h.shin,h.foot,...h.knuckles].map(n=>xyz(local(n.getPosition()))))];
  r.sourceGate=storageSourceReadiness(r.sourceGate,landmarks,eligibleSource);
  const sourceReadyFrames=r.sourceGate.frames;
  if(!r.sourceGate.ready){
   // A plan built from a pre-arrival source must never survive into the
   // first real grasp. Once contact has actually begun, retain the chosen
   // handle/stance and fail closed instead of silently switching hands.
   if(!r.contactLocked){r.plan=null;r.planBasis=null;r.failedBasis=null;}
   return fail('source-not-settled',{sourceReadyFrames,sourceBaseError,sourceClip,facing:xyz(facing),base:xyz(base),contactLocked:!!r.contactLocked});
  }
  const calibrations=Object.fromEntries(Object.entries(hands).map(([side,h])=>[side,handCalibration(bones,h,side,r.refreshSource)]));
  r.refreshSource=false;
  if(r.calibrations&&Object.keys(calibrations).some(side=>calibrations[side]!==r.calibrations[side])){
   if(r.contactLocked)r.sourceChangedDuringContact=true;
   else{r.plan=null;r.planBasis=null;r.failedBasis=null;}
  }
  r.calibrations=calibrations;
  if(r.sourceChangedDuringContact)return fail('hand-source-changed-during-contact');
  const calibrationInfo=Object.fromEntries(Object.entries(calibrations).map(([side,c])=>[side,{status:c.status,key:c.key,error:c.error??null}]));
  if(Object.values(calibrations).some(c=>c.status==='pending'))return fail('hand-calibration-pending',{calibrations:calibrationInfo});
  if(!Object.values(calibrations).some(c=>c.status==='ready')){r.unsupportedInfo=calibrationInfo;return fail('hand-calibration-unavailable',{calibrations:calibrationInfo});}
  if(phase.reachWeight<=0)return fail('reach-not-started',{sourceReadyFrames,sourceBaseError,sourceClip});
  const legs=values.map(h=>({h,foot:h.foot.getPosition().clone(),rotation:h.foot.getRotation().clone(),
   upper:h.thigh.getPosition().distance(h.shin.getPosition()),lower:h.shin.getPosition().distance(h.foot.getPosition())}));
  const feet=legs.map(l=>l.foot),bodyBones=[spine,...values.flatMap(h=>[h.thigh,h.shin,h.foot])];
  const changed=[...new Set([...bodyBones,...values.flatMap(h=>[h.upper,h.fore,h.wrist,...h.digits.flatMap(d=>d.slice(0,3))])])];r.writes=new Map(changed.map(b=>[b,{before:b.getLocalRotation().clone(),after:null}]));
  r.pelvisWrite={bone:pelvis,before:pelvisLocal,after:null};
  const restoreBody=()=>{pelvis.setLocalPosition(pelvisLocal);for(const b of bodyBones)b.setLocalRotation(r.writes.get(b).before);};
  const finishWrites=()=>{for(const [b,v] of r.writes)v.after=b.getLocalRotation().clone();r.pelvisWrite.after=pelvis.getLocalPosition().clone();};
  const rollback=(reason,detail={})=>{finishWrites();return fail(reason,detail);};
  const pitchAxis=world.transformVector(V([1,0,0])).normalize();
  const lean=()=>{const p=local(spine.getPosition()),s=values.map(h=>local(h.upper.getPosition()));return Math.atan2((s[0].z+s[1].z)/2-p.z,(s[0].y+s[1].y)/2-p.y)*180/Math.PI;};
  const baseLean=lean();
  function setUpper(candidate,weight){
   restoreBody();
   const shift=world.transformVector(V([0,-candidate.down*weight,candidate.forward*weight]));
   pelvis.setPosition(pelvisBase.clone().add(shift));
   const targetLean=baseLean+(candidate.lean-baseLean)*weight,delta=targetLean-lean();
   if(Math.abs(delta)>65)return false;
   spine.setRotation(new pc.Quat().setFromAxisAngle(pitchAxis,delta).mul(spine.getRotation()));
   return true;
  }
  // Existing seat/leg solver, with actual source ankle/sole orientation
  // kept fixed instead of moving the visual actor towards the drawer.
  function plantLegs(candidate,weight){
   let legDrift=0,footDrift=0;
   if(Math.hypot(candidate.down,candidate.forward)*weight<1e-7)return {legDrift,footDrift};
   for(let i=0;i<legs.length;i++){
    const {h,foot,rotation,upper,lower}=legs[i];
    const hip=h.thigh.getPosition().clone(),knee=h.shin.getPosition().clone(),ankle=h.foot.getPosition().clone();
    const pole=hip.clone().add(world.transformVector(V([i===0?-.12:.12,0,.8])));
    const vec=v=>({x:v.x,y:v.y,z:v.z});
    const result=solveTwoBoneTargets({hip:vec(hip),knee:vec(knee),ankle:vec(ankle),target:vec(foot),pole:vec(pole),maxStretch:1});
    if(!result.reachable)return null;
    turn(h.thigh,h.shin,targetVec(result.knee));turn(h.shin,h.foot,targetVec(result.ankle));h.foot.setRotation(rotation);
    footDrift=Math.max(footDrift,h.foot.getPosition().distance(foot));
    legDrift=Math.max(legDrift,Math.abs(h.thigh.getPosition().distance(h.shin.getPosition())-upper),Math.abs(h.shin.getPosition().distance(h.foot.getPosition())-lower));
   }
   return footDrift<=.001&&legDrift<=.001?{legDrift,footDrift}:null;
  }
  function bodyClearance(){
   const p=n=>xyz(local(n.getPosition())),hips=p(pelvis),sp=p(spine),hh=p(head),sh=values.map(h=>p(h.upper)),centre=sh[0].map((v,i)=>(v+sh[1][i])/2);
   const shoulderWidth=Math.hypot(...sh[0].map((v,i)=>v-sh[1][i]));
   const radius=Math.min(.14,Math.max(.09,.30*shoulderWidth));
   const samples=[{name:'pelvis',a:hips,b:hips,radius:.13},{name:'trunk',a:hips,b:sp,radius},{name:'chest',a:sp,b:centre,radius},{name:'neck',a:centre,b:hh,radius:.09},{name:'head',a:hh,b:hh,radius:.12},
    ...values.flatMap((h,i)=>[{name:'shoulder-'+i,a:sh[i],b:sh[i],radius:.09},{name:'thigh-'+i,a:p(h.thigh),b:p(h.shin),radius:.09},{name:'shin-'+i,a:p(h.shin),b:p(h.foot),radius:.07},{name:'foot-'+i,a:p(h.foot),b:p(h.foot),radius:.075}])];
   return storageBodyProxyClearance(bodyBoxes,samples);
  }
  const signature=Array.from(world.data).join(',');
  if(!r.frames||r.signature!==signature){r.frames=Array.from({length:17},(_,i)=>predict(i/16));r.signature=signature;r.plan=null;r.failedBasis=null;}
  const frames=r.frames;if(frames.some(f=>!f))return rollback('part-prediction-unavailable');
  // Quantized solely to avoid repeating an already failed stable-source
  // search every render; a fresh actual geometry/rig/pose invalidates it.
  const basis=r.sourceGate.reference.flat().map(v=>Math.round(v*10000)).join(',');
  const attempt=[];let bestMargin=-Infinity,bestClearance=-Infinity;
  function budget(handle){
   const h=hands[handle.side],p=palm(h);if(!p)return null;
   const armLength=h.upper.getPosition().distance(h.fore.getPosition())+h.fore.getPosition().distance(h.wrist.getPosition());
   const shoulder=h.upper.getPosition();let margin=Infinity;
   for(const frame of frames){
    const t=target(frame.handles.find(v=>v.id===handle.id),p,calibrations[handle.side].profile);if(!t)return null;
    const dist=shoulder.distance(t.wrist),lower=h.fore.getPosition().distance(h.wrist.getPosition()),upper=shoulder.distance(h.fore.getPosition());
    margin=Math.min(margin,.985*armLength-dist,dist-Math.abs(upper-lower)-.001);
   }
   bestMargin=Math.max(bestMargin,margin);
   return margin>=.012?{id:handle.id,side:handle.side,margin}:null;
  }
  const eligible=actual.handles.filter(h=>['grasp-preview','grasp-qualified'].includes(h.status)&&calibrations[h.side]?.status==='ready'&&storageHandCalibrationFits(calibrations[h.side].profile,h)).sort((a,b)=>b.side.localeCompare(a.side));
  let plan=null;
  function evaluate(candidate,preferred=null){
   if(!setUpper(candidate,1))return null;
   const choices=(preferred?eligible.filter(h=>h.id===preferred):eligible).map(budget).filter(Boolean);
   if(!choices.length)return null;
   const planted=plantLegs(candidate,1),clearance=planted&&bodyClearance();
   if(clearance)bestClearance=Math.max(bestClearance,clearance.gap);
   if(attempt.length<24)attempt.push({down:candidate.down,forward:candidate.forward,lean:candidate.lean,margin:choices[0].margin,clearance,planted});
   if(!planted||!clearance||clearance.gap<.003)return null;
   return {...candidate,...choices[0],clearance:clearance.gap};
  }
  if(r.plan){
   // Never silently switch the hand or stance partway through a held action.
   plan=r.planBasis===basis?r.plan:evaluate(r.plan,r.plan.id);
   if(!plan)return rollback('retained-stance-unavailable',{plan:r.plan,bestMargin,bestClearance,attempt});
   r.plan={...plan};r.planBasis=basis;
  }else if(r.failedBasis===basis){
   return rollback('grounded-stance-unreachable',r.failure);
  }else{
   for(const candidate of STORAGE_STANCE_CANDIDATES){plan=evaluate(candidate);if(plan)break;}
   if(!plan){
    r.failedBasis=basis;r.failure={bestMargin:Number.isFinite(bestMargin)?bestMargin:null,bestClearance:Number.isFinite(bestClearance)?bestClearance:null,attempt,spine:spine.name,pelvis:pelvis.name,base:xyz(base)};
    return rollback('grounded-stance-unreachable',r.failure);
   }
   r.plan={id:plan.id,side:plan.side,lean:plan.lean,down:plan.down,forward:plan.forward,margin:plan.margin,clearance:plan.clearance};r.planBasis=basis;
  }
  const weight=phase.reachWeight;
  const motion=storageHandMotionWeights(phase.phase,weight);
  if(!motion)return rollback('invalid-hand-motion-stage');
  const armWeight=weight;
  const stanceT=Math.min(1,armWeight/.65),stanceWeight=stanceT*stanceT*(3-2*stanceT);
  // Prepare the supported body before the last reach, and keep it prepared
  // until the hand has retreated. Otherwise a short arm can lose its target
  // halfway through standing up during release.
  if(!setUpper(plan,stanceWeight))return rollback('stance-transition-unavailable',{plan:r.plan});
  const planted=plantLegs(plan,stanceWeight),clearance=planted&&bodyClearance();
  if(!planted||!clearance||clearance.gap<0)return rollback('stance-transition-clearance',{plan:r.plan,planted,clearance});
  const h=hands[plan.side],p=palm(h),handle=actual.handles.find(v=>v.id===plan.id),calibration=calibrations[plan.side],t=p&&target(handle,p,calibration.profile);
  if(!t)return rollback('palm-frame-unavailable',{plan:r.plan});
  const shoulder=h.upper.getPosition().clone(),elbow=h.fore.getPosition().clone(),wrist=h.wrist.getPosition().clone();
  const fingerReach=Math.max(...h.digits.map(chain=>chain.slice(1).reduce((sum,b,j)=>sum+b.getPosition().distance(chain[j].getPosition()),0)));
  const pathClearance=p.length+p.width+fingerReach+Math.max(...handle.section);
  const pathPoint=storageHandDockingPoint({source:xyz(wrist),target:xyz(t.wrist),outward:handle.outward,
   forward:xyz(t.forward),clearance:pathClearance,sectionHeight:handle.section[0],path:calibration.profile.path,motion});
  if(!pathPoint)return rollback('docking-path-unavailable',{plan:r.plan});
  const dest=V(pathPoint);
  const pole=shoulder.clone().add(world.transformVector(V([plan.side==='R'?-.5:.5,-.4,-.20])));
  const armInput={shoulder:xyz(shoulder),elbow:xyz(elbow),wrist:xyz(wrist),target:xyz(dest),pole:xyz(pole)};
  const arm=armWeight>=.9999?solveStorageArm(armInput):solveStorageArmTransition({...armInput,reachWeight:armWeight});
  if(!arm)return rollback('current-reach-unavailable',{phase,plan:r.plan,attempt});
  turn(h.upper,h.fore,targetVec(arm.knee));turn(h.fore,h.wrist,targetVec(arm.ankle));
  const pre=palm(h);if(!pre)return rollback('palm-frame-after-ik');
  const first=new pc.Quat().setFromDirections(pre.across,t.across),second=new pc.Quat().setFromDirections(first.transformVector(pre.forward),t.forward),rotation=new pc.Quat().mul2(second,first).mul(h.wrist.getRotation());
  h.wrist.setRotation(new pc.Quat().slerp(h.wrist.getRotation().clone(),rotation,motion.wrist));
  const after=palm(h);if(!after)return rollback('palm-frame-after-rotation');
  const palmar=after.normal.clone().mulScalar(plan.side==='R'?-1:1),contact=after.w.clone().add(after.across.clone().mulScalar(after.acrossOffset)).add(after.forward.clone().mulScalar(after.length-handle.section[0]/2-.010-calibration.profile.parameters[0])).add(palmar.clone().mulScalar(.16*after.width-calibration.profile.parameters[1]));
  const fingerContact=closeDigits(h,calibration,motion.digits,r.writes);
  const footDrift=Math.max(...Object.values(hands).map((h,i)=>h.foot.getPosition().distance(feet[i]))),rootDrift=bones.base.getPosition().distance(root);
  const limbDrift=Math.max(Math.abs(h.upper.getPosition().distance(h.fore.getPosition())-arm.lengthUpper),Math.abs(h.fore.getPosition().distance(h.wrist.getPosition())-arm.lengthLower)),error=after.w.distance(targetVec(arm.ankle)),residual=contact.distance(t.anchor);
  const detail={handCalibration:{key:calibration.key,side:plan.side,parameters:[...calibration.profile.parameters],sourceVertices:calibration.source.vertices,sourceFaces:calibration.source.faces},fingerContact,handMotion:{...motion,clearance:pathClearance,path:calibration.profile.path},sourceReadyFrames,sourceBaseError,sourceClip,phase:phase.phase,weight,transitionProjected:!!arm.projected,transitionGoalResidual:arm.pathResidual??0,amount:phase.amount,handle:plan.id,side:plan.side,lean:lean(),plannedLean:plan.lean,plannedDown:plan.down,plannedForward:plan.forward,bodyGap:clearance.gap,bodyProxy:clearance,legDrift:planted.legDrift,margin:plan.margin,footDrift,rootDrift,limbDrift,error,residual,palmAlignment:palmar.dot(t.palmar),spine:spine.name,pelvis:xyz(local(pelvis.getPosition())),base:xyz(base),facing:xyz(facing),anchor:xyz(local(t.anchor)),actual:xyz(local(contact)),head:xyz(local(head.getPosition())),shoulder:xyz(local(h.upper.getPosition())),elbow:xyz(local(h.fore.getPosition())),wrist:xyz(local(h.wrist.getPosition())),palmWidth:after.width,palmLength:after.length,attempt};
  if(footDrift>.001||rootDrift>.001||limbDrift>.001||planted.legDrift>.001||error>.025||weight>=.9999&&(residual>.002||detail.palmAlignment<.98))return rollback('actual-contact-residual',detail);
  finishWrites();if(weight>=.9999)r.contactLocked=true;
  const receipt={status:weight>=.9999?'palm-contact-preview':'preparing',...detail};receipts.set(id,receipt);return receipt;
 }
 // Independent completed-frame read of the actual rig, not a plan or
 // cached target. Only used by the native visual evidence observer.
 function observe(rig){
  const b=resolve(rig);if(!b)return null;
  const point=n=>xyz(n.getPosition());
  return {head:point(b.head),spine:point(b.spine),pelvis:point(b.pelvis),base:point(b.base),clip:b.model.anim?.baseLayer?.activeState??null,animationTime:b.model.anim?.baseLayer?.activeStateCurrentTime??null,hands:Object.fromEntries(Object.entries(b.hands).map(([side,h])=>[side,{shoulder:point(h.upper),elbow:point(h.fore),wrist:point(h.wrist),thigh:point(h.thigh),shin:point(h.shin),foot:point(h.foot),knuckles:h.knuckles.map(point),digits:h.digits.map(chain=>chain.map(point))}]))};
 }
 const measuredApply=(...args)=>{const start=performance.now();try{return apply(...args);}finally{if(timings.length===512)timings.shift();timings.push({id:args[0],ms:performance.now()-start,status:receipts.get(args[0])?.status??null});}};
 return {allowsSourcePose(id){const r=owners.get(id);return !r?.unsupportedInfo&&!r?.sourceChangedDuringContact;},apply:measure?measuredApply:apply,timings(reset=false){if(!timings)return null;const result=timings.map(v=>({...v}));if(reset)timings.length=0;return result;},clear,observe,prepare(rig){const b=resolve(rig);if(b)for(const [side,h] of Object.entries(b.hands))handCalibration(b,h,side);},beginFrame(){for(const r of owners.values())release(r);},receipt:id=>receipts.get(id)??null,retain(ids){for(const id of owners.keys())if(!ids.has(id))clear(id);for(const id of receipts.keys())if(!ids.has(id))receipts.delete(id);}};
}
