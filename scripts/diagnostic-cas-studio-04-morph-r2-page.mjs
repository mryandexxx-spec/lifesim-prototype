import * as pc from '/build/playcanvas.mjs';
import {configure,parseGlb,dense,weights} from '/configure-avatar.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const get=async path=>{const r=await fetch(path);check(r.ok,path);return r.arrayBuffer()};
const json=async path=>JSON.parse(new TextDecoder().decode(await get(path)));
const glb=async path=>parseGlb(await get(path));
const fixed={jaw_pos:.5,eyes_neg:.65,smile:.4,neck_pos:.3};
// Preserve canonical neutral body, outfit and face targets; append verified lattice streams.
function liveBytes(neutral,lattice){
 const {j,b}=parseGlb(neutral),chunks=[b];let size=b.length;
 function add(a){
  const pad=(-size)&3;if(pad){chunks.push(new Uint8Array(pad));size+=pad}
  const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),off=size;chunks.push(bytes);size+=bytes.length;
  const v=j.bufferViews.push({buffer:0,byteOffset:off,byteLength:bytes.length})-1;
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<a.length;i++){min[i%3]=Math.min(min[i%3],a[i]);max[i%3]=Math.max(max[i%3],a[i])}
  return j.accessors.push({bufferView:v,componentType:5126,count:a.length/3,type:'VEC3',min,max})-1;
 }
 const m=j.meshes[0],lm=lattice.j.meshes[0],names=lm.extras.targetNames,grids=names.filter(n=>/^grid_[012]{3}$/.test(n)&&n!=='grid_111');
 check(grids.length===26,'26 body grid targets');
 for(let i=0;i<m.primitives.length;i++){
  const p=m.primitives[i],l=lm.primitives[i];
  p.targets=p.targets.slice(0,15).concat(grids.map(n=>{const t=l.targets[names.indexOf(n)];return {POSITION:add(dense(lattice,t.POSITION)),NORMAL:add(dense(lattice,t.NORMAL))}}));
 }
 m.extras.targetNames=m.extras.targetNames.slice(0,15).concat(grids);m.weights=m.extras.targetNames.map(n=>fixed[n]??0);
 const len=(size+3)&~3;j.buffers[0].byteLength=len;const raw=new TextEncoder().encode(JSON.stringify(j)),n=(raw.length+3)&~3;
 const out=new Uint8Array(28+n+len),d=new DataView(out.buffer);
 [0x46546c67,2,out.length,n,0x4e4f534a].forEach((v,i)=>d.setUint32(i*4,v,true));out.fill(32,20,20+n);out.set(raw,20);
 d.setUint32(20+n,len,true);d.setUint32(24+n,0x004e4942,true);let at=28+n;for(const c of chunks){out.set(c,at);at+=c.length}
 return out;
}
let app,camera;
function setup(){
 if(app)return;
 const canvas=document.querySelector('#canvas');
 app=new pc.Application(canvas,{graphicsDeviceOptions:{preferWebGl2:true,preserveDrawingBuffer:true,antialias:false}});
 app.setCanvasResolution(pc.RESOLUTION_FIXED,360,480);app.scene.ambientLight=new pc.Color(.65,.65,.65);
 camera=new pc.Entity('camera');camera.addComponent('camera',{clearColor:new pc.Color(.12,.14,.18),fov:36,nearClip:.05,farClip:20});app.root.addChild(camera);
 const light=new pc.Entity('light');light.addComponent('light',{type:'directional',intensity:1.6});light.setEulerAngles(35,35,0);app.root.addChild(light);
 app.autoRender=false;app.start();
}
async function load(bytes,label){
 const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'})),asset=new pc.Asset(label,'container',{url,filename:label+'.glb'});
 app.assets.add(asset);
 try{
  await new Promise((ok,no)=>{asset.ready(ok);asset.once('error',no);app.assets.load(asset)});
  const model=asset.resource.instantiateRenderEntity();app.root.addChild(model);
  const meshes=model.findComponents('render').flatMap(c=>c.meshInstances),bones=meshes[0].skinInstance.bones;
  check(meshes.length===3&&bones.length===104&&meshes.every(m=>m.skinInstance.bones.every((b,i)=>b===bones[i])),'shared rig');
  const skins=meshes.map(m=>m.skinInstance);
  const a={model,meshes,bones,skins,asset,url};visibility(a,false);return a;
 }catch(e){app.assets.remove(asset);URL.revokeObjectURL(url);throw e}
}
// Disabling RenderComponent entities releases their SkinInstances. Hide only draws.
function visibility(a,visible){
 for(const m of a.meshes)m.visible=visible;
 check(a.meshes.every((m,i)=>m.skinInstance&&m.skinInstance===a.skins[i]),'skin instances preserved across visibility');
}
function dispose(a){a.model.destroy();a.asset.unload();app.assets.remove(a.asset);URL.revokeObjectURL(a.url)}
function morph(a,axes){
 const w=weights(axes);
 for(const m of a.meshes)for(let i=0;i<m.morphInstance.morph.targets.length;i++){
  const n=m.morphInstance.morph.targets[i].name;
  m.morphInstance.setWeight(i,n==='body_baked'?1:(fixed[n]??w[n]??0));
 }
}
function restFor(rig,sex,axes){
 const w=weights(axes),bank=rig.sexes[sex],neutral=bank.grid_111;
 const rest=neutral.map((m,i)=>m.map((r,k)=>r.map((v,l)=>l===3&&k<3?Object.entries(w).reduce((s,[key,a])=>s+a*bank[key][i][k][3],0):v)));
 const local=[],bind=[];
 for(let i=0;i<104;i++){
  const m=rest[i],p=i?rest[rig.parents[i]]:null,delta=m.slice(0,3).map((r,k)=>r[3]-(p?p[k][3]:0));
  local.push(p?[0,1,2].map(c=>delta.reduce((s,v,r)=>s+p[r][c]*v,0)):delta);
  const ib=new Float32Array(16);
  for(let col=0;col<4;col++)for(let row=0;row<4;row++)ib[col*4+row]=col===3?(row===3?1:-[0,1,2].reduce((s,k)=>s+m[k][row]*m[k][3],0)):row===3?0:m[col][row];
  bind.push(ib);
 }
 return {local,bind};
}
// Exact native idle bank, sampled at one time. Root translation uses the
// existing adapt() rule; no assertion of continuous animation playback yet.
function idlePose(meta,bytes,t){
 const track=meta.tracks.find(t=>t.name==='Toyxyz_Idle_relaxed');check(track,'native idle track');
 const data=ref=>new Float32Array(bytes,ref.offset,ref.count);
 return track.channels.map(c=>{
  const times=data(c.input),v=data(c.output),n=c.output.components;let i=0;while(i+1<times.length&&times[i+1]<t)i++;
  const k=Math.min(i+1,times.length-1),f=k===i?0:Math.min(1,Math.max(0,(t-times[i])/(times[k]-times[i])));
  const a=Array.from(v.subarray(i*n,(i+1)*n)),b=Array.from(v.subarray(k*n,(k+1)*n));
  const value=c.property==='rotation'?new pc.Quat().slerp(new pc.Quat(...a),new pc.Quat(...b),f).toArray():a.map((x,j)=>x+(b[j]-x)*f);
  return {bone:c.bone,property:c.property,value};
 });
}
function applyPose(a,pose,rootRest,local){
 const map=new Map(a.bones.map((b,i)=>[b.name,{b,i}]));
 for(const p of pose){const {b,i}=map.get(p.bone);if(p.property==='rotation')b.setLocalRotation(...p.value);else{check(p.bone==='root','only root translation');const r=local[i];b.setLocalPosition(r[0],p.value[1]+r[1]-rootRest[1],r[2])}}
}
function update(a,rest,axes,pose,rootRest){
 morph(a,axes);
 for(let i=0;i<104;i++)a.bones[i].setLocalPosition(...rest.local[i]);
 const skins=new Set(a.meshes.map(m=>m.skinInstance.skin));
 for(const skin of skins)for(let i=0;i<104;i++)skin.inverseBindPose[i].data.set(rest.bind[i]);
 applyPose(a,pose,rootRest,rest.local);
}
function capture(){
 app.render();const gl=app.graphicsDevice.gl,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,b=new Uint8Array(w*h*4);
 gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);check(gl.getError()===gl.NO_ERROR,'GL error');return b;
}
function shot(a){visibility(a,true);try{return capture()}finally{visibility(a,false)}}
function compare(a,b){
 let changed=0,sum=0;
 for(let i=0;i<a.length;i+=4){let d=0;for(let k=0;k<3;k++){const x=Math.abs(a[i+k]-b[i+k]);d=Math.max(d,x);sum+=x}if(d>4)changed++}
 return {differentPixelRatio:changed/(a.length/4),meanChannelError:sum/(a.length/4*3)};
}
export async function run(sex,outfit){
 setup();const [body,lattice,garment,coverage,rig,meta,motion]=await Promise.all([glb('/i2/'+sex+'-d1.glb'),glb('/i2/'+sex+'-c.glb'),glb('/i2/'+outfit+'-opaque.glb'),json('/i2/'+outfit+'-coverage.json'),json('/i2/rig.json'),json('/runtime/'+sex+'-g2-motion.json'),get('/runtime/'+sex+'-g2-motion.bin')]);
 const make=axes=>configure({body,lattice,garment,coverage,rig,sex,axes}),neutral=make([0,0,0]);
 const pose=idlePose(meta,motion,.37),a=await load(liveBytes(neutral,lattice),'live'),bones=a.bones.slice(),meshes=a.meshes.slice();
 const box=a.meshes[0].mesh.aabb,center=box.center,half=box.halfExtents;
 camera.setPosition(center.x,center.y,center.z+Math.max(half.y,half.x)*4.1);camera.lookAt(center);
 const blank=capture();let baseImage=null,results=[];
 try{
  update(a,restFor(rig,sex,[0,0,0]),[0,0,0],pose,meta.rootRest);baseImage=shot(a);check(compare(blank,baseImage).differentPixelRatio>.01,'neutral foreground missing');
  for(const axes of [[.5,0,0],[0,-.8,.7],[.35,-.4,.65],[-1,1,-1]]){
   const ref=await load(make(axes),'reference');
   try{
    check(a.meshes.every(m=>ref.meshes.every(r=>m.skinInstance.skin!==r.skinInstance.skin)),'reference skins must not share mutable live state');
    const rest=restFor(rig,sex,axes),local=ref.bones.map(b=>{const p=b.getLocalPosition();return [p.x,p.y,p.z]});
    morph(ref,axes);applyPose(ref,pose,meta.rootRest,local);
    const start=performance.now();update(a,rest,axes,pose,meta.rootRest);const updateMs=performance.now()-start;
    let maxJointError=0,maxBindError=0;
    for(let i=0;i<104;i++){
     maxJointError=Math.max(maxJointError,a.bones[i].getLocalPosition().distance(ref.bones[i].getLocalPosition()));
     const x=a.meshes[0].skinInstance.skin.inverseBindPose[i].data,y=ref.meshes[0].skinInstance.skin.inverseBindPose[i].data;
     for(let k=0;k<16;k++)maxBindError=Math.max(maxBindError,Math.abs(x[k]-y[k]));
    }
    const live=shot(a),expected=shot(ref);
    check(compare(blank,live).differentPixelRatio>.01&&compare(blank,expected).differentPixelRatio>.01,'nonempty live/reference frames');
    results.push({axes,updateMs,maxJointError,maxBindError,sameRig:a.meshes.every((m,i)=>m.skinInstance===a.skins[i]&&m.skinInstance.bones.every((b,j)=>b===bones[j])),sameMesh:a.model.findComponents('render').flatMap(c=>c.meshInstances).every((m,i)=>m===meshes[i]),changedFromNeutral:compare(live,baseImage).differentPixelRatio,...compare(live,expected)});
   }finally{dispose(ref)}
  }
  return {sex,outfit,engine:pc.version,samples:results,scope:'isolated body+outfit, sampled idle pose, no donors/production or physical phone'};
 }finally{dispose(a)}
}


// R3 uses the actual frozen native animation adapter, not synthetic joint poses.
export async function continuous(sex,outfit){
 setup();
 const [body,lattice,garment,coverage,rig,meta,motion,rawMeta]=await Promise.all([glb('/i2/'+sex+'-d1.glb'),glb('/i2/'+sex+'-c.glb'),glb('/i2/'+outfit+'-opaque.glb'),json('/i2/'+outfit+'-coverage.json'),json('/i2/rig.json'),json('/runtime/'+sex+'-g2-motion.json'),get('/runtime/'+sex+'-g2-motion.bin'),get('/runtime/'+sex+'-g2-motion.json')]);
 const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
 const {bankFor,adapt}=await import('/world-g2-motion.mjs');
 const bank=await bankFor(sex,{metadataSHA256:await sha(rawMeta),sha256:await sha(motion),bytes:motion.byteLength});
 const make=axes=>configure({body,lattice,garment,coverage,rig,sex,axes});
 const zero=[0,0,0],target=[.35,-.4,.65],neutral=make(zero),final=make(target),prepared=liveBytes(neutral,lattice);
 const j=parseGlb(neutral).j,parents=new Map(j.nodes.flatMap((n,i)=>(n.children||[]).map(c=>[c,i]))),path=i=>parents.has(i)?[...path(parents.get(i)),j.nodes[i].name]:[j.nodes[i].name];
 const paths=Object.fromEntries(j.skins[0].joints.map(i=>[j.nodes[i].name,path(i)]));
 const mapped={...bank,tracks:bank.tracks.map(t=>({...t,channels:t.channels.map(c=>({...c,path:paths[c.bone]}))}))};
 const name='Toyxyz_Idle_relaxed',source=mapped.tracks.find(t=>t.name===name),rootIndex=source.channels.findIndex(c=>c.property==='translation');
 check(rootIndex>=0&&source.channels[rootIndex].bone==='root','native root channel');
 const rawRoot=source.channels[rootIndex].outputData.data,rawRootCopy=rawRoot.slice();
 let live,ref;
 try{
  live=await load(prepared,'continuous-live');ref=await load(final,'continuous-reference');
  function animate(a){
   const track=adapt(mapped,a.bones).find(t=>t.name===name);check(track,'adapted idle');
   a.model.addComponent('anim',{activate:true});a.model.anim.assignAnimation(name,track,undefined,1,true);
   const layer=a.model.anim.baseLayer;layer.play(name);a.model.anim.playing=true;a.model.anim.speed=1;
   return {track,layer,rootData:track.outputs[rootIndex].data};
  }
  const a=animate(live),b=animate(ref),root=live.bones.findIndex(b=>b.name==='root');
  check(root>=0&&a.rootData!==b.rootData&&a.rootData!==rawRoot,'per-avatar root buffer');
  const box=live.meshes[0].mesh.aabb,center=box.center,half=box.halfExtents;
  camera.setPosition(center.x,center.y,center.z+Math.max(half.y,half.x)*4.1);camera.lookAt(center);
  const blank=capture();
  morph(ref,target);
  const skins=new Set(live.meshes.map(m=>m.skinInstance.skin)),baseLocal=restFor(rig,sex,zero).local[root],baseRoot=a.rootData.slice();
  const stableBones=live.bones.slice(),stableMeshes=live.meshes.slice();
  const samples=[],cost=[],poseSamples=[],frames=90,dt=1/60;
  let previous=a.layer.activeStateCurrentTime,travel=0,prevPose=null,rotationTravel=0;
  // Synchronous sequence advances the actual engine, not a sampled substitute.
  // Automatic RAF cannot interleave with this sequence. Both actors share dt.
  for(let i=1;i<=frames;i++){
   const k=i%30,phase=k<=15?k/15:(30-k)/15;
   // At steps 15,45,75 the live recipe exactly matches the held-out reference.
   const axes=target.map(x=>x*phase),start=performance.now(),rest=restFor(rig,sex,axes);
   morph(live,axes);
   for(let j=0;j<104;j++)if(j!==root)live.bones[j].setLocalPosition(...rest.local[j]);
   for(const skin of skins)for(let j=0;j<104;j++)skin.inverseBindPose[j].data.set(rest.bind[j]);
   for(let j=0;j<a.rootData.length;j+=3)for(let d=0;d<3;d++)a.rootData[j+d]=baseRoot[j+d]+rest.local[root][d]-baseLocal[d];
   cost.push(performance.now()-start);
   app.update(dt);
   const time=a.layer.activeStateCurrentTime;
   check(a.layer.activeState===name&&a.layer.playing&&live.model.anim.speed===1,'idle stopped or changed');
   let delta=time-previous;if(delta<0)delta+=a.layer.activeStateDuration;
   check(delta>0&&Math.abs(delta-dt)<1e-4,'idle time discontinuity '+delta);
   travel+=delta;previous=time;
   const q=live.bones.find(x=>x.name==='head').getLocalRotation(),values=[q.x,q.y,q.z,q.w];
   if(prevPose)rotationTravel+=Math.min(Math.hypot(...values.map((v,k)=>v-prevPose[k])),Math.hypot(...values.map((v,k)=>v+prevPose[k])));
   prevPose=values;
   check(live.meshes.every((m,j)=>m.skinInstance===live.skins[j]&&m.skinInstance.bones.every((b,k)=>b===stableBones[k])),'live rig changed');
   check(live.model.findComponents('render').flatMap(c=>c.meshInstances).every((m,j)=>m===stableMeshes[j]),'live mesh changed');
   if(k===15){
    let maxJointError=0,maxRotationError=0,maxBindError=0;
    for(let j=0;j<104;j++){
     const x=live.bones[j],y=ref.bones[j],q=x.getLocalRotation(),r=y.getLocalRotation();
     maxJointError=Math.max(maxJointError,x.getLocalPosition().distance(y.getLocalPosition()));
     maxRotationError=Math.max(maxRotationError,Math.min(Math.hypot(q.x-r.x,q.y-r.y,q.z-r.z,q.w-r.w),Math.hypot(q.x+r.x,q.y+r.y,q.z+r.z,q.w+r.w)));
     const ib=live.meshes[0].skinInstance.skin.inverseBindPose[j].data,rb=ref.meshes[0].skinInstance.skin.inverseBindPose[j].data;
     for(let k=0;k<16;k++)maxBindError=Math.max(maxBindError,Math.abs(ib[k]-rb[k]));
    }
    const l=shot(live),r=shot(ref);
    check(compare(blank,l).differentPixelRatio>.01&&compare(blank,r).differentPixelRatio>.01,'empty animated render');
    samples.push({frame:i,time,referenceTime:b.layer.activeStateCurrentTime,maxJointError,maxRotationError,maxBindError,...compare(l,r)});
   }else{visibility(live,true);try{app.render()}finally{visibility(live,false)}}
  }
  check(rawRoot.every((x,i)=>x===rawRootCopy[i]),'shared immutable bank mutated');
  check(Math.abs(travel-frames*dt)<1e-4&&rotationTravel>1e-5,'native animation not advancing');
  const sorted=cost.slice().sort((a,b)=>a-b);
  return {sex,outfit,frames,travel,rotationTravel,samples,updateMs:{median:sorted[Math.floor(sorted.length/2)],p95:sorted[Math.floor(sorted.length*.95)],max:sorted.at(-1)},glbBytes:{canonical:neutral.byteLength,live:prepared.byteLength},scope:'actual native idle track, manually advanced engine frames, no donors or physical device'};
 }finally{if(ref)dispose(ref);if(live)dispose(live)}
}
