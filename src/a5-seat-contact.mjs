// Reuse the native solver and G2's support envelope. Recalibrate on the actual
// configured mesh because published CC0 motion differs from the earlier seat clip.
import * as pc from 'playcanvas';
import {parseGlb,dense} from '../a5-preview/configure-avatar.mjs';
import {createSkinnedSeatController} from './meshy-seat-runtime.js';
import {seatGroundedAnkleTargets,solveTwoBoneTargets} from './interaction-anchors.js';
import {SEAT_CLIPS,seatPhase,supportCandidates,floorSupportCandidates,HOLD_SAMPLES,anatomicalLegChain} from './a5-seat-contract.mjs';
const require=(ok,why)=>{if(!ok)throw Error('A5 seat: '+why)};
const xyz=v=>({x:v.x,y:v.y,z:v.z}),read=n=>xyz(n.getPosition());
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const finite=v=>[v.x,v.y,v.z].every(Number.isFinite);
function derive(a,bytes){
 const g=parseGlb(bytes),j=g.j,skin=j.skins[0],nodes=j.nodes;
 const parents=new Map(nodes.flatMap((n,i)=>(n.children||[]).map(c=>[c,i]))),rest=new Map();
 function world(i){
  if(rest.has(i))return rest.get(i);
  const n=nodes[i],p=parents.has(i)?world(parents.get(i)):null;
  require(!n.matrix&&(!n.scale||n.scale.every(v=>Math.abs(v-1)<1e-5)),'unit rest transforms');
  const rot=new pc.Quat(...(n.rotation||[0,0,0,1])),pos=new pc.Vec3(...(n.translation||[0,0,0]));
  if(p){p.rot.transformVector(pos,pos);pos.add(p.pos);rot.mul2(p.rot,rot.clone());}
  const v={rot,pos};rest.set(i,v);return v;
 }
 const byName=new Map(a.bones.map(b=>[b.name,b]));
 const index=new Map(skin.joints.map((n,i)=>[n,i])),inverse=dense(g,skin.inverseBindMatrices);
 const root=nodes.findIndex(n=>n.name==='root');require(index.has(root),'pelvis joint');const hip=world(root).pos;
 const feet=['L','R'].map(side=>{
  const chain=anatomicalLegChain(nodes,side),{ankle:id,shin,thigh}=chain;
  require(chain.segments.every(n=>index.has(n)),'anatomical skin leg chain');
  const upper=world(thigh).pos.distance(world(shin).pos),lower=world(shin).pos.distance(world(id).pos);
  require(upper>.18&&lower>.18&&upper+lower>.50,'anatomical rest reach');
  const desc=[id];for(const k of desc)desc.push(...(nodes[k].children||[]));
  const indices=new Set(desc.map(k=>index.get(k)));require(indices.size>5&&!indices.has(undefined),'toe joints');
  const names=chain.names;
  return {names,indices,restReach:{upper,lower},rot:world(id).rot,ankleY:world(id).pos.y,
   toes:desc.slice(1).map(k=>({node:byName.get(nodes[k].name),rotation:new pc.Quat(...(nodes[k].rotation||[0,0,0,1]))})),samples:[]};
 });
 const pelvis=[];
 for(const n of nodes){
  if(n.skin!==0||n.mesh===undefined)continue;
  const mesh=j.meshes[n.mesh];require(!n.translation&&!n.rotation&&!n.scale&&!n.matrix,'mesh coordinate frame');
  for(const p of mesh.primitives){
   const pos=Float32Array.from(dense(g,p.attributes.POSITION)),js=dense(g,p.attributes.JOINTS_0),ws=dense(g,p.attributes.WEIGHTS_0);
   const names=mesh.extras?.targetNames||[],weights=n.weights||mesh.weights||[];
   for(const [k,t] of (p.targets||[]).entries()){
    const name=names[k],w=name==='body_baked'?1:(a.p.garmentWeights[name]??weights[k]??0);
    if(w&&t.POSITION!==undefined){const d=dense(g,t.POSITION);require(d.length===pos.length,'morph dimensions');for(let i=0;i<pos.length;i++)pos[i]+=w*d[i];}
   }
   for(const i of new Set(dense(g,p.indices))){
    const point=[pos[i*3],pos[i*3+1],pos[i*3+2]],[x,y,z]=point;
    const links=Array.from({length:4},(_,k)=>({joint:js[i*4+k],weight:ws[i*4+k]})).filter(l=>l.weight>0);
    const matching=feet.filter(f=>links.reduce((s,l)=>s+(f.indices.has(l.joint)?l.weight:0),0)>=.98);
    const pelvic=Math.abs(x-hip.x)<.27&&y>=hip.y-.25&&y<=hip.y+.10&&z<hip.z+.04;
    if(!matching.length&&!pelvic)continue;
    const sample={point,links:links.map(l=>{const k=l.joint*16,node=byName.get(nodes[skin.joints[l.joint]].name);require(node,'skin mapping');
      return {node,weight:l.weight,local:new pc.Vec3(inverse[k]*x+inverse[k+4]*y+inverse[k+8]*z+inverse[k+12],
      inverse[k+1]*x+inverse[k+5]*y+inverse[k+9]*z+inverse[k+13],inverse[k+2]*x+inverse[k+6]*y+inverse[k+10]*z+inverse[k+14])};})};
    for(const f of matching)f.samples.push(sample);if(pelvic)pelvis.push(sample);
   }
  }
 }
 require(pelvis.length>=24,'visible pelvis patch');
 for(const f of feet){
  require(f.samples.length>=100,'visible foot geometry');
  const min=Math.min(...f.samples.map(s=>s.point[1])),zs=f.samples.map(s=>s.point[2]),lo=Math.min(...zs),hi=Math.max(...zs);
  require(hi-lo>.12&&Math.abs(min)<.03,'bind sole floor');
  const lowest=ss=>ss.sort((a,b)=>a.point[1]-b.point[1]).slice(0,12);
  f.heel=lowest(f.samples.filter(s=>s.point[2]<lo+(hi-lo)*.25));f.toe=lowest(f.samples.filter(s=>s.point[2]>hi-(hi-lo)*.25));
  f.drop=f.ankleY-min;require(f.heel.length===12&&f.toe.length===12&&f.drop>.03&&f.drop<.18,'sole patch');
  delete f.samples;f.leg=Object.fromEntries(Object.entries(f.names).map(([k,n])=>[k,byName.get(n)]));
 }
 return {pelvis,feet,root:byName.get('root')};
}
export function makeSeatContact(a,bytes){
 const refs=derive(a,bytes),wrapper=a.wrapper,layer=a.model.anim.baseLayer,tmp=new pc.Vec3(),sum=new pc.Vec3();
 const sample=s=>{sum.set(0,0,0);for(const l of s.links){l.node.getWorldTransform().transformPoint(l.local,tmp);tmp.mulScalar(l.weight);sum.add(tmp);}return sum.clone();};
 const profile={pelvisBone:'root',contact:null,clearance:.02,halfStance:.16,soleDrops:refs.feet.map(f=>f.drop),frontClearance:.09,groundClearance:.008,footSideSigns:[1,-1],legs:refs.feet.map(f=>f.names)};
 let controller=null,marker=null,active=false,info=null,supportCache=null,targets=[];
 function evaluate(clip,fraction){
  if(layer.activeState!==clip)layer.play(clip);
  layer.playing=false;
  require(Number.isFinite(layer.activeStateDuration)&&layer.activeStateDuration>0,'missing animation '+clip);
  layer.activeStateCurrentTime=layer.activeStateDuration*Math.min(.99999,Math.max(0,fraction));
 }
 function measure(leg,target,margin=0){
  const hip=read(leg.thigh),knee=read(leg.shin),ankle=read(leg.ankle);
  let sol=null;try{sol=solveTwoBoneTargets({hip,knee,ankle,target,pole:knee,maxStretch:.995});}catch{}
  return Math.hypot(target.x-ankle.x,target.z-ankle.z)<=.38-margin&&Math.abs(target.y-ankle.y)<=.34-margin&&!!sol?.reachable&&distance(hip,target)<=(sol.lengthUpper+sol.lengthLower)*.995-margin;
 }
 const nominal=seat=>seatGroundedAnkleTargets({seat,scale:1,halfStance:profile.halfStance,soleDrops:profile.soleDrops,frontClearance:profile.frontClearance,groundClearance:profile.groundClearance,sideSigns:profile.footSideSigns});
 function options(leg,stock,seat,margin=0){
  const hip=read(leg.thigh),knee=read(leg.shin),ankle=read(leg.ankle);
  return floorSupportCandidates({hip,ankle,stock,seat,reach:(distance(hip,knee)+distance(knee,ankle))*.995-margin-.001,clearance:profile.frontClearance});
 }
 function grounded({seat}){
  const stock=nominal(seat);targets=refs.feet.map((f,i)=>options(f.leg,stock[i],seat).find(t=>measure(f.leg,t))||stock[i]);return targets;
 }
 function prepare(seat){
  const yaw=seat.yaw*Math.PI/180,fx=Math.sin(yaw),fz=Math.cos(yaw),span=(seat.front.x-seat.contact.x)*fx+(seat.front.z-seat.contact.z)*fz;
  const {limit,candidates}=supportCandidates(span),diagnostics=[];
  for(const held of HOLD_SAMPLES){
   wrapper.setLocalPosition(0,0,0);wrapper.setLocalEulerAngles(0,seat.yaw,0);evaluate(held.clip,held.fraction);
   const patch=refs.pelvis.map(sample).sort((a,b)=>a.y-b.y).slice(0,12),contact=new pc.Vec3();
   for(const p of patch)contact.add(p);contact.mulScalar(1/patch.length);
   const local=new pc.Mat4().copy(refs.root.getWorldTransform()).invert().transformPoint(contact);require(finite(local),'pelvis marker');
   const delta={x:seat.contact.x-contact.x,y:seat.contact.y+profile.clearance-contact.y,z:seat.contact.z-contact.z};
   const raw=refs.feet.map(f=>({hip:read(f.leg.thigh),knee:read(f.leg.shin),ankle:read(f.leg.ankle),soleDrop:f.drop,chain:f.names,restReach:f.restReach}));
   const forward=raw.map(f=>(f.knee.x-f.hip.x)*fx+(f.knee.z-f.hip.z)*fz);
   const diag={...held,delta,forward,raw,first:null,last:null};diagnostics.push(diag);
   // A bent knee must point toward the real front; do not accept backward
   // sitting or a standing endpoint simply because the ankles can reach.
   if(forward.some(v=>v<.10)||Math.abs(delta.y)>.55)continue;
   for(const trial of candidates){
    if(Math.hypot(delta.x+fx*trial,delta.z+fz*trial)>1.8)continue;
    wrapper.setLocalPosition(delta.x+fx*trial,delta.y,delta.z+fz*trial);
    const stock=nominal(seat),margin=trial===0?0:.005;
    const evidence=refs.feet.map((f,i)=>{
     const hip=read(f.leg.thigh),ankle=read(f.leg.ankle),knee=read(f.leg.shin);
     const goals=options(f.leg,stock[i],seat,margin);
     return {ankle,hip,reach:(distance(hip,knee)+distance(knee,ankle))*.995,goals:goals.map(t=>({target:t,horizontal:Math.hypot(t.x-ankle.x,t.z-ankle.z),vertical:Math.abs(t.y-ankle.y),hipDistance:distance(t,hip),ok:measure(f.leg,t,margin)}))};
    });
    const record={trial,feet:evidence};if(!diag.first)diag.first=record;diag.last=record;
    if(!evidence.every(f=>f.goals.some(t=>t.ok)))continue;
    marker=local;profile.contact=xyz(marker);
    controller=createSkinnedSeatController({pc,model:wrapper,avatar:wrapper,profile,footIK:false,footPlant:true,groundedTargets:grounded});
    require(controller.validFootChains===2,'two leg chains');wrapper.setLocalPosition(0,0,0);
    return {seat:{...seat,contact:{...seat.contact,x:seat.contact.x+fx*trial,z:seat.contact.z+fz*trial}},shift:trial,limit,held};
   }
  }
  wrapper.setLocalPosition(0,0,0);
  throw Error('A5 seat: G2 support infeasible '+JSON.stringify({seat,limit,samples:diagnostics}));
 }
 function sole(seat,weight,chains){
  if(weight<=.62||chains!==2)return [];
  const t=(weight-.62)/.38,w=t*t*(3-2*t),yaw=new pc.Quat().setFromEulerAngles(0,seat.yaw,0);
  return refs.feet.map(f=>{
   const target=new pc.Quat().mul2(yaw,f.rot),authored=f.leg.ankle.getRotation().clone(),dot=Math.abs(authored.x*target.x+authored.y*target.y+authored.z*target.z+authored.w*target.w);
   require(Math.acos(Math.min(1,dot))*360/Math.PI<=85,'sole rotation guard');
   f.leg.ankle.setRotation(new pc.Quat().slerp(authored,target,w));
   for(const toe of f.toes)toe.node.setLocalRotation(new pc.Quat().slerp(toe.node.getLocalRotation(),toe.rotation,w));
   const heel=f.heel.map(s=>sample(s).y-seat.floorY),fore=f.toe.map(s=>sample(s).y-seat.floorY);
   return {heelMin:Math.min(...heel),toeMin:Math.min(...fore),finite:[...heel,...fore].every(Number.isFinite)};
  });
 }
 function reset(){wrapper.setLocalPosition(0,0,0);if(active){layer.playing=true;layer.play('Toyxyz_Idle_relaxed');}active=false;info=null;supportCache=null;}
 function update(contact){
  const phase=seatPhase(contact.elapsed,contact.duration);if(!phase){reset();return false;}
  active=true;const seat=contact.seat,key=JSON.stringify([contact.targetId,seat.contact,seat.front,seat.floorY,seat.yaw]);
  if(supportCache?.key!==key)supportCache={key,value:prepare(seat)};
  const support=supportCache.value,selected=support.seat;
  wrapper.setLocalPosition(0,0,0);wrapper.setLocalEulerAngles(0,selected.yaw,0);const held=phase.clip===SEAT_CLIPS.hold?support.held:phase;evaluate(held.clip,held.fraction);
  const c=refs.root.getWorldTransform().transformPoint(marker),dx=selected.contact.x-c.x,dz=selected.contact.z-c.z;
  require(Math.hypot(dx,dz)<=1.8,'horizontal reach');targets=[];
  const result=controller.placeVertical({seat:selected,weight:phase.weight,scale:1,base:{x:0,y:0,z:0},horizontalOffset:{x:dx*phase.weight,z:dz*phase.weight}});
  const soles=sole(selected,phase.weight,result.footChains),actual=refs.root.getWorldTransform().transformPoint(marker);
  info={targetId:contact.targetId,clip:held.clip,weight:phase.weight,support:{shift:support.shift,limit:support.limit,held:support.held},legGeometry:refs.feet.map(f=>({names:f.names,restReach:f.restReach})),footChains:result.footChains,
   feet:targets.map((target,i)=>({target,actual:read(refs.feet[i].leg.ankle),residual:distance(target,read(refs.feet[i].leg.ankle))})),soles,
   contact:actual.toArray(),target:[selected.contact.x,selected.contact.y+.02,selected.contact.z],finite:a.bones.every(b=>Array.from(b.getWorldTransform().data).every(Number.isFinite))};
  return true;
 }
 return {update,reset,get info(){return info}};
}
