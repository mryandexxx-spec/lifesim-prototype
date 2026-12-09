/** Source-owned hand calibration. No resident/SKU lookup or pose search in
 * the render loop. Unknown geometry has no admitted grip profile. */
const xyz=v=>[v.x,v.y,v.z];
const visible=n=>{for(let p=n;p;p=p.parent)if(!p.enabled)return false;return true;};
const within=(n,p)=>{for(let b=n;b;b=b.parent)if(b===p)return true;return false;};
const quant=v=>{if(!Number.isFinite(v))throw Error('Nonfinite hand source');return Math.round(v*1e6)||0;};
export function readStorageHandCalibrationSource(pc,model,hand,side){
 if(!['R','L'].includes(side)||!hand?.wrist||hand.digits?.length!==5||hand.digits.some(c=>c.length<3))return null;
 const meshes=model.findComponents('render').filter(r=>r.enabled&&visible(r.entity)).flatMap(r=>r.meshInstances||[])
  .filter(mi=>mi.visible!==false&&mi.skinInstance?.bones?.includes(hand.wrist));
 if(!meshes.length)return null;
 const bindings=new Map(),vertices=new Set(),faces=new Set();
 let sourceFaces=0;
 for(const mi of meshes){
  const skin=mi.skinInstance,bones=skin.bones,binds=skin.skin?.inverseBindPose,w=bones.indexOf(hand.wrist);
  if(!binds||binds.length!==bones.length||w<0)return null;
  
  const positions=[],indices=[],weights=[],ids=[];mi.mesh.getPositions(positions);
  mi.mesh.getVertexStream(pc.SEMANTIC_BLENDINDICES,indices);mi.mesh.getVertexStream(pc.SEMANTIC_BLENDWEIGHT,weights);
  const count=positions.length/3,pr=mi.mesh.primitive?.[0];
  if(!Number.isInteger(count)||indices.length!==count*4||weights.length!==count*4||pr?.type!==pc.PRIMITIVE_TRIANGLES||pr.count%3)return null;
  if(pr.indexed)mi.mesh.getIndices(ids);
  const triangles=pr.indexed?ids.slice(pr.base,pr.base+pr.count):Array.from({length:pr.count},(_,i)=>pr.base+i);
  if(triangles.some(i=>!Number.isInteger(i)||i<0||i>=count))return null;
  const selected=new Set();
  for(let i=0;i<count;i++)for(let k=0;k<4;k++)if(weights[4*i+k]>1e-6&&within(bones[indices[4*i+k]],hand.wrist))selected.add(i);
  if(!selected.size)continue;
  for(let i=0;i<bones.length;i++)if(!bindings.has(bones[i])&&(within(bones[i],hand.wrist)||bones[i]===hand.wrist.parent))bindings.set(bones[i],binds[i]);
  const active=(mi.morphInstance?.morph?.targets||[]).map((t,i)=>({weight:mi.morphInstance.getWeight(i),positions:t.morphPositions,deltas:t.deltaPositions}));
  if(active.some(t=>!Number.isFinite(t.weight)||Math.abs(t.weight)>1e-5&&t.positions&&t.deltas?.length!==positions.length))return null;
  const keys=new Map();
  const vertexKey=id=>{
   if(keys.has(id))return keys.get(id);
   const point=new pc.Vec3(...positions.slice(id*3,id*3+3));
   for(const t of active)if(Math.abs(t.weight)>1e-5&&t.positions)point.add(new pc.Vec3(...t.deltas.slice(id*3,id*3+3)).mulScalar(t.weight));
   const p=binds[w].transformPoint(point),influences=[];let total=0;
   for(let k=0;k<4;k++){
    const j=indices[4*id+k],weight=weights[4*id+k];
    if(!Number.isInteger(j)||!bones[j]||!Number.isFinite(weight)||weight<0)throw Error('Invalid hand skin weight');
    total+=weight;if(weight>0)influences.push([bones[j].name,quant(weight)]);
   }
   if(Math.abs(total-1)>1e-4)throw Error('Unnormalised hand source');
   influences.sort((a,b)=>a[0].localeCompare(b[0]));
   const key=JSON.stringify([xyz(p).map(quant),influences]);keys.set(id,key);vertices.add(key);return key;
  };
  for(let i=0;i<triangles.length;i+=3){
   const ids=triangles.slice(i,i+3);if(!ids.some(id=>selected.has(id)))continue;
   const keys=ids.map(vertexKey),cycle=[keys,keys.slice(1).concat(keys[0]),[keys[2],keys[0],keys[1]]].map(a=>JSON.stringify(a)).sort()[0];
   faces.add(cycle);sourceFaces++;
  }
 }
 if(!vertices.size||!sourceFaces)return null;
 const wristBind=bindings.get(hand.wrist);if(!wristBind)return null;
 const required=[hand.wrist,...hand.digits.flatMap(c=>c.slice(0,3)),...hand.knuckles];
 if(required.some(b=>!bindings.has(b)))return null;
 const scale=hand.wrist.getWorldTransform().getScale(new pc.Vec3()),s=xyz(scale);
 if(s.some(v=>!Number.isFinite(v)||v<=0)||Math.max(...s)-Math.min(...s)>1e-4)return null;
 const record={version:1,side,scale:Math.round(s.reduce((a,b)=>a+b)/3*1e4),
  joints:[...new Set(required)].map(b=>{const parent=bindings.get(b.parent),local=parent&&new pc.Mat4().mul2(parent,new pc.Mat4().copy(bindings.get(b)).invert());return [b.name,xyz(local?local.getTranslation(new pc.Vec3()):b.getLocalPosition()).map(quant)];}).sort((a,b)=>a[0].localeCompare(b[0])),
  bindings:[...bindings].filter(([b])=>within(b,hand.wrist)).map(([b,m])=>[b.name,Array.from(new pc.Mat4().mul2(m,new pc.Mat4().copy(wristBind).invert()).data).map(quant)]).sort((a,b)=>a[0].localeCompare(b[0])),
  vertices:[...vertices].sort(),faces:[...faces].sort()};
 const bindPoint=b=>new pc.Mat4().copy(bindings.get(b)).invert().getTranslation(new pc.Vec3());
 const [w,a,b,c,p]=[hand.wrist,...hand.knuckles].map(bindPoint),across=a.clone().sub(p).normalize(),forward=a.clone().add(b).add(c).add(p).mulScalar(.25).sub(w);
 forward.sub(across.clone().mulScalar(forward.dot(across))).normalize();
 const normal=new pc.Vec3().cross(forward,across).normalize().mulScalar(side==='R'?-1:1);
 const joints=hand.digits.map(chain=>chain.slice(0,3).map((bone,j)=>{
  const inverse=bindings.get(bone),B=new pc.Mat4().copy(inverse).invert(),parentInverse=bindings.get(bone.parent);
  if(!parentInverse)return null;
  const direction=j<2||chain[3]?bindPoint(chain[j+1]).sub(bindPoint(bone)).normalize():bindPoint(bone).sub(bindPoint(chain[j-1])).normalize();
  const hinge=new pc.Vec3().cross(direction,normal).normalize();if(hinge.length()<1e-5)hinge.copy(across);
  return {bone,rest:new pc.Quat().setFromMat4(new pc.Mat4().mul2(parentInverse,B)),
   hinge:inverse.transformVector(hinge,new pc.Vec3()).normalize(),opposition:inverse.transformVector(normal,new pc.Vec3()).normalize(),abduction:inverse.transformVector(across,new pc.Vec3()).normalize()};
 }));
 if(joints.some(c=>c.some(j=>!j)))return null;
 return {record,joints,vertices:vertices.size,faces:faces.size};
}
export async function storageHandSourceKey(source){
 if(!source?.record)return null;
 const bytes=new TextEncoder().encode(JSON.stringify(source.record)),hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
}
// Cheap revision reads contain no vertex/triangle extraction or hashing. Static
// source buffers are immutable within an action; in-place CPU edits require
// explicit invalidation. Every new action also re-reads the complete source.
function visitStorageHandRevision(pc,model,hand,side,visit){
 if(!model||!hand?.wrist||!['R','L'].includes(side))return false;
 visit(model);visit(side);visit(hand.wrist);visit(hand.wrist.parent);
 for(const chain of hand.digits||[])for(const bone of chain){visit(bone);visit(bone.parent);}
 for(const bone of hand.knuckles||[])visit(bone);
 const scale=hand.wrist.getWorldTransform().getScale(new pc.Vec3()),s=xyz(scale);
 if(s.some(v=>!Number.isFinite(v)||v<=0)||Math.max(...s)-Math.min(...s)>1e-4)return false;
 visit(Math.round((s[0]+s[1]+s[2])/3*1e4));
 for(const render of model.findComponents('render')){
  if(!render.enabled||!visible(render.entity))continue;
  for(const mi of render.meshInstances||[]){
   const skin=mi.skinInstance,bones=skin?.bones;
   if(mi.visible===false||!bones?.includes(hand.wrist))continue;
   const mesh=mi.mesh,binds=skin.skin?.inverseBindPose,morph=mi.morphInstance;
   visit(render);visit(mi);visit(mesh);visit(skin);visit(skin.skin);
   const vb=mesh?.vertexBuffer;visit(vb);visit(vb?.storage);visit(vb?.format);visit(vb?.numVertices);
   for(const ib of mesh?.indexBuffer||[]){visit(ib);visit(ib?.storage);visit(ib?.format);}
   const pr=mesh?.primitive?.[0];visit(pr?.type);visit(pr?.base);visit(pr?.count);visit(pr?.indexed);
   visit(bones.length);visit(binds?.length);
   for(let i=0;i<bones.length;i++){
    const bone=bones[i];visit(bone);visit(bone?.name);visit(bone?.parent);
    if(bone&&(within(bone,hand.wrist)||bone===hand.wrist.parent)){
     if(!binds?.[i]?.data)return false;
     for(const value of binds[i].data){if(!Number.isFinite(value))return false;visit(value);}
    }
   }
   visit(morph);visit(morph?.morph);
   const targets=morph?.morph?.targets||[];visit(targets.length);
   for(let i=0;i<targets.length;i++){
    const target=targets[i],weight=morph.getWeight(i);
    if(!Number.isFinite(weight))return false;
    visit(target);visit(target.morphPositions);visit(target.deltaPositions);visit(weight);
   }
  }
 }
 return true;
}
export function createStorageHandCalibrationCache(pc,profiles,hash=storageHandSourceKey){
 const states=new WeakMap();
 function current(state,model,hand,side){
  let at=0,same=true;
  const valid=visitStorageHandRevision(pc,model,hand,side,value=>{if(!Object.is(state.revision[at++],value))same=false;});
  return valid&&same&&at===state.revision.length;
 }
 function get(model,hand,side,refresh=false){
  const cached=states.get(hand.wrist);
  if(!refresh&&cached&&current(cached,model,hand,side))return cached;
  const state={model,status:'pending',key:null,source:null,profile:null,revision:[]};states.set(hand.wrist,state);
  try{
   if(!visitStorageHandRevision(pc,model,hand,side,value=>state.revision.push(value))){state.status='invalid-source';return state;}
   state.source=readStorageHandCalibrationSource(pc,model,hand,side);
   if(!state.source){state.status='invalid-source';return state;}
   state.completion=Promise.resolve(hash(state.source)).then(key=>{
    if(states.get(hand.wrist)!==state)return;
    if(!current(state,model,hand,side)){state.status='stale-source';return;}
    state.key=key;state.profile=profiles.find(p=>p.key===key&&p.side===side)??null;
    state.status=state.profile?'ready':'unsupported-source';
   }).catch(error=>{state.status='invalid-source';state.error=String(error);});
  }catch(error){state.status='invalid-source';state.error=String(error);}
  return state;
 }
 return {get,invalidate(wrist){states.delete(wrist);}};
}
export function validStorageHandCalibration(profile){
 return profile?.version===1&&/^[a-f0-9]{64}$/.test(profile.key||'')&&['R','L'].includes(profile.side)&&
  Array.isArray(profile.section)&&profile.section.length===2&&profile.section.every(v=>Number.isFinite(v)&&v>=.008&&v<=.05)&&
  Number.isFinite(profile.span)&&profile.span>=.08&&Number.isFinite(profile.back)&&profile.back>=.035&&
  Array.isArray(profile.parameters)&&profile.parameters.length===19&&profile.parameters.every(Number.isFinite)&&
  profile.parameters[0]>=-.032&&profile.parameters[0]<=.06&&profile.parameters[1]>=-.048&&profile.parameters[1]<=.024&&
  Math.abs(profile.parameters[2])<=100&&Math.abs(profile.parameters[18])<=90&&profile.parameters.slice(3,18).every(a=>a>=-10&&a<=120);
}
export function storageHandCalibrationFits(profile,handle){
 return validStorageHandCalibration(profile)&&profile.side===handle?.side&&Array.isArray(handle.section)&&handle.section.length===2&&handle.section.every((v,i)=>Math.abs(v-profile.section[i])<=1e-6)&&
  handle.clearSpan>=profile.span-1e-6&&handle.backClearance>=profile.back-1e-6;
}
export function applyStorageHandCalibration(pc,source,profile,weight,writes){
 if(!source||!validStorageHandCalibration(profile)||!Number.isFinite(weight)||weight<0||weight>1)return false;
 if(source.joints.length!==5||source.joints.some(c=>c.length!==3||c.some(p=>!writes.get(p.bone)?.before)))return false;
 let at=3;const blend=weight*weight*(3-2*weight);
 for(let digit=0;digit<5;digit++)for(let joint=0;joint<3;joint++){
  const p=source.joints[digit][joint],before=writes.get(p.bone)?.before;
  if(!before)return false;
  const rotation=p.rest.clone().mul(new pc.Quat().setFromAxisAngle(p.hinge,profile.parameters[at++]));
  if(digit===0&&joint===0)rotation.mul(new pc.Quat().setFromAxisAngle(p.opposition,profile.parameters[2])).mul(new pc.Quat().setFromAxisAngle(p.abduction,profile.parameters[18]));
  p.bone.setLocalRotation(new pc.Quat().slerp(before,rotation,blend));
 }
 return true;
}
