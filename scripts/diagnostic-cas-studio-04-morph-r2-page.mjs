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
