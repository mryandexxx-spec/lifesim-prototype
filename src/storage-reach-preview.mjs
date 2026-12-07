/** Diagnostic common storage palm-contact candidate. The existing action,
 * moving GLB part and actual measured skeleton are authoritative. No domain
 * mutation, bone scaling, root/foot shift, props or new animation assets.
 * This is not a finger grasp or full skin-clearance qualification.
 */
import {solveStorageArm} from './storage-contact.mjs';
const qdot=(a,b)=>Math.abs(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w);
const xyz=v=>[v.x,v.y,v.z];
export function createStorageReachPreview(pc){
 const owners=new Map(),rigCache=new WeakMap(),receipts=new Map();
 const V=p=>new pc.Vec3(...p),targetVec=p=>new pc.Vec3(p.x,p.y,p.z);
 const visible=n=>{for(let p=n;p;p=p.parent)if(!p.enabled)return false;return true};
 const ancestor=(node,root)=>{for(let n=node;n;n=n.parent)if(n===root)return true;return false};
 function release(r){
  if(!r?.writes)return;
  for(const [b,{before,after}] of r.writes)if(after&&qdot(b.getLocalRotation(),after)>.999999)b.setLocalRotation(before);
  r.writes=null;
 }
 function clear(id){release(owners.get(id));owners.delete(id);receipts.delete(id);}
 function resolve(rig){
  if(!rig?.model||!rig.base||!visible(rig.model)||!visible(rig.base))return null;
  let v=rigCache.get(rig.model);if(v&&v.base===rig.base&&v.native===rig.native)return v;
  const byName=rig.native?name=>rig.model.findByName(name):name=>rig.bones?.find(b=>b.name===name);
  const hands={};
  for(const side of ['R','L']){
   const l=side==='R'?'Right':'Left',n=(native,cas)=>byName(rig.native?'mixamorig:'+l+native:cas+'.'+side);
   hands[side]={upper:n('Arm','upperarm01'),fore:n('ForeArm','lowerarm01'),wrist:n('Hand','wrist'),foot:n('Foot','foot'),knuckles:['Index','Middle','Ring','Pinky'].map((d,i)=>n('Hand'+d+'1','finger'+(i+2)+'-1'))};
  }
  if(Object.values(hands).some(h=>!h.upper||!h.fore||!h.wrist||!h.foot||h.knuckles.some(b=>!b)))return null;
  const head=byName(rig.native?'mixamorig:Head':'head');
  const spines=(rig.native?['mixamorig:Spine','mixamorig:Spine1','mixamorig:Spine2'].map(byName):(rig.bones||[]).filter(b=>/^spine\d+$/.test(b.name))).filter(b=>b&&Object.values(hands).every(h=>ancestor(h.upper,b)&&!ancestor(h.foot,b))).sort((a,b)=>a.getPosition().y-b.getPosition().y);
  if(!head||!spines.length)return null;
  v={base:rig.base,model:rig.model,native:rig.native,head,spine:spines[0],hands};
  rigCache.set(rig.model,v);return v;
 }
 function palm(h){
  const w=h.wrist.getPosition().clone(),knuckles=h.knuckles.map(b=>b.getPosition().clone()),across=knuckles[0].clone().sub(knuckles[3]),width=across.length();
  if(!(width>=.015&&width<=.14))return null;
  across.normalize();const forward=knuckles.reduce((s,p)=>s.add(p),new pc.Vec3()).mulScalar(.25).sub(w);
  forward.sub(across.clone().mulScalar(forward.dot(across)));const length=forward.length();if(!(length>=.02&&length<=.16))return null;forward.normalize();
  return {w,across,forward,normal:new pc.Vec3().cross(forward,across).normalize(),width,length};
 }
 function target(h,p){
  if(!h?.section||!['R','L'].includes(h.side))return null;
  const across=V(h.axis).mulScalar(h.side==='R'?-1:1),palmar=V(h.outward).mulScalar(-1);
  const normal=palmar.clone().mulScalar(h.side==='R'?-1:1),forward=new pc.Vec3().cross(across,normal).normalize();
  const anchor=V(h.point).add(V(h.outward).mulScalar(h.section[1]/2));
  if(p.width>.9*h.clearSpan)return null;
  return {across,palmar,forward,anchor,wrist:anchor.clone().sub(forward.clone().mulScalar(.72*p.length)).sub(palmar.clone().mulScalar(.16*p.width))};
 }
 function turn(bone,tip,goal){
  const from=tip.getPosition().clone().sub(bone.getPosition()),to=goal.clone().sub(bone.getPosition());
  if(from.length()<1e-5||to.length()<1e-5)return;
  const swing=new pc.Quat().setFromDirections(from.normalize(),to.normalize());
  bone.setRotation(swing.mul(bone.getRotation()));
 }
 function apply(id,rig,fixture,phase,actual,predict){
  let r=owners.get(id);release(r);
  const fail=(reason,detail={})=>{release(r);const receipt={status:'waiting',reason,...detail};receipts.set(id,receipt);return receipt};
  if(!phase||phase.phase==='idle'||phase.reachWeight<=0){clear(id);return null;}
  const bones=resolve(rig);
  if(!bones||!fixture?.parent||!visible(fixture)||!actual?.handles?.length)return fail('rig-or-parts-not-ready',{rig:!!rig,bones:!!bones,fixture:!!fixture,parts:!!actual});
  if(!r||r.model!==bones.model||r.fixture!==fixture||r.modelId!==actual.modelId||phase.progress<r.progress){r={model:bones.model,fixture,modelId:actual.modelId,writes:null,plan:null,frames:null};owners.set(id,r);}
  r.progress=phase.progress;
  const world=fixture.getWorldTransform(),inv=new pc.Mat4().copy(world).invert(),local=p=>inv.transformPoint(p);
  const facing=inv.transformVector(bones.base.getWorldTransform().transformVector(V([0,0,1]))).normalize(),base=local(bones.base.getPosition());
  if(facing.z<.999||Math.abs(base.y)>.025)return fail('source-facing-or-floor',{facing:xyz(facing),base:xyz(base)});
  const {spine,hands,head}=bones,feet=Object.values(hands).map(h=>h.foot.getPosition().clone()),root=bones.base.getPosition().clone();
  const changed=[spine,...Object.values(hands).flatMap(h=>[h.upper,h.fore,h.wrist])];r.writes=new Map(changed.map(b=>[b,{before:b.getLocalRotation().clone(),after:null}]));
  const restoreSpine=()=>spine.setLocalRotation(r.writes.get(spine).before);
  const finishWrites=()=>{for(const [b,v] of r.writes)v.after=b.getLocalRotation().clone();};
  const rollback=(reason,detail={})=>{finishWrites();return fail(reason,detail);};
  const pitchAxis=world.transformVector(V([1,0,0])).normalize();
  const lean=()=>{const p=local(spine.getPosition()),s=Object.values(hands).map(h=>local(h.upper.getPosition()));return Math.atan2((s[0].z+s[1].z)/2-p.z,(s[0].y+s[1].y)/2-p.y)*180/Math.PI;};
  const tilt=deg=>{restoreSpine();const delta=deg-lean();if(Math.abs(delta)>75)return false;spine.setRotation(new pc.Quat().setFromAxisAngle(pitchAxis,delta).mul(spine.getRotation()));return true;};
  const signature=Array.from(world.data).join(',');
  if(!r.frames||r.signature!==signature){r.frames=Array.from({length:17},(_,i)=>predict(i/16));r.signature=signature;r.plan=null;}
  const frames=r.frames;if(frames.some(f=>!f))return rollback('part-prediction-unavailable');
  const attempt=[];
  function budget(handle,deg){
   if(!tilt(deg))return null;
   const h=hands[handle.side],p=palm(h);if(!p)return null;
   const armLength=h.upper.getPosition().distance(h.fore.getPosition())+h.fore.getPosition().distance(h.wrist.getPosition());
   const shoulder=h.upper.getPosition();let margin=Infinity;
   for(const frame of frames){const targetHandle=frame.handles.find(v=>v.id===handle.id),t=target(targetHandle,p);if(!t)return null;margin=Math.min(margin,.985*armLength-shoulder.distance(t.wrist));}
   attempt.push({id:handle.id,side:handle.side,lean:deg,margin,armLength,spine:xyz(local(spine.getPosition())),head:xyz(local(head.getPosition()))});
   return margin>=.012?{id:handle.id,side:handle.side,lean:deg,margin,rotation:spine.getLocalRotation().clone()}:null;
  }
  const eligible=actual.handles.filter(h=>['grasp-preview','grasp-qualified'].includes(h.status)).sort((a,b)=>b.side.localeCompare(a.side));
  let plan=null;
  if(r.plan){const h=eligible.find(h=>h.id===r.plan.id);if(h)plan=budget(h,r.plan.lean);}
  if(!plan){
   for(const deg of [30,35,40,45,50,55,60,65,70]){
    for(const h of eligible){plan=budget(h,deg);if(plan)break;}
    if(plan)break;
   }
  }
  if(!plan)return rollback('whole-travel-unreachable',{attempt,spine:spine.name});
  r.plan={id:plan.id,lean:plan.lean};
  const weight=phase.reachWeight;spine.setLocalRotation(new pc.Quat().slerp(r.writes.get(spine).before,plan.rotation,weight));
  const h=hands[plan.side],p=palm(h),handle=actual.handles.find(v=>v.id===plan.id),t=p&&target(handle,p);
  if(!t)return rollback('palm-frame-unavailable',{plan:r.plan});
  const shoulder=h.upper.getPosition().clone(),elbow=h.fore.getPosition().clone(),wrist=h.wrist.getPosition().clone();
  const dest=wrist.clone().lerp(wrist,t.wrist,weight),pole=shoulder.clone().add(world.transformVector(V([plan.side==='R'?-.5:.5,-.4,-.20])));
  const arm=solveStorageArm({shoulder:xyz(shoulder),elbow:xyz(elbow),wrist:xyz(wrist),target:xyz(dest),pole:xyz(pole)});
  if(!arm)return rollback('current-reach-unavailable',{phase,plan:r.plan,attempt});
  turn(h.upper,h.fore,targetVec(arm.knee));turn(h.fore,h.wrist,targetVec(arm.ankle));
  const pre=palm(h);if(!pre)return rollback('palm-frame-after-ik');
  const first=new pc.Quat().setFromDirections(pre.across,t.across),second=new pc.Quat().setFromDirections(first.transformVector(pre.forward),t.forward),rotation=new pc.Quat().mul2(second,first).mul(h.wrist.getRotation());
  h.wrist.setRotation(new pc.Quat().slerp(h.wrist.getRotation().clone(),rotation,weight));
  const after=palm(h);if(!after)return rollback('palm-frame-after-rotation');
  const palmar=after.normal.clone().mulScalar(plan.side==='R'?-1:1),contact=after.w.clone().add(after.forward.clone().mulScalar(.72*after.length)).add(palmar.clone().mulScalar(.16*after.width));
  const footDrift=Math.max(...Object.values(hands).map((h,i)=>h.foot.getPosition().distance(feet[i]))),rootDrift=bones.base.getPosition().distance(root);
  const limbDrift=Math.max(Math.abs(h.upper.getPosition().distance(h.fore.getPosition())-arm.lengthUpper),Math.abs(h.fore.getPosition().distance(h.wrist.getPosition())-arm.lengthLower)),error=after.w.distance(dest),residual=contact.distance(t.anchor);
  const detail={phase:phase.phase,weight,amount:phase.amount,handle:plan.id,side:plan.side,lean:lean(),plannedLean:plan.lean,margin:plan.margin,footDrift,rootDrift,limbDrift,error,residual,palmAlignment:palmar.dot(t.palmar),spine:spine.name,base:xyz(base),facing:xyz(facing),anchor:xyz(local(t.anchor)),actual:xyz(local(contact)),head:xyz(local(head.getPosition())),shoulder:xyz(local(h.upper.getPosition())),elbow:xyz(local(h.fore.getPosition())),wrist:xyz(local(h.wrist.getPosition())),palmWidth:after.width,palmLength:after.length,attempt};
  if(footDrift>.001||rootDrift>.001||limbDrift>.001||error>.025||weight>=.9999&&(residual>.002||detail.palmAlignment<.98))return rollback('actual-contact-residual',detail);
  finishWrites();const receipt={status:weight>=.9999?'palm-contact-preview':'preparing',...detail};receipts.set(id,receipt);return receipt;
 }
 // Independent completed-frame read of the actual rig, not a plan or
 // cached target. Only used by the native visual evidence observer.
 function observe(rig){
  const b=resolve(rig);if(!b)return null;
  const point=n=>xyz(n.getPosition());
  return {head:point(b.head),spine:point(b.spine),base:point(b.base),hands:Object.fromEntries(Object.entries(b.hands).map(([side,h])=>[side,{shoulder:point(h.upper),elbow:point(h.fore),wrist:point(h.wrist),foot:point(h.foot),knuckles:h.knuckles.map(point)}]))};
 }
 return {apply,clear,observe,receipt:id=>receipts.get(id)??null,retain(ids){for(const id of owners.keys())if(!ids.has(id))clear(id);for(const id of receipts.keys())if(!ids.has(id))receipts.delete(id);}};
}
