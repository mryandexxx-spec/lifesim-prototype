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

function scaleKey(g,key,gain,copy={j:g.j,b:g.b.slice()}){
 const m=g.j.meshes[0],ix=m.extras.targetNames.indexOf(key);check(ix>=0,'source key '+key);
 for(const p of m.primitives)for(const kind of ['POSITION','NORMAL']){
  const a=g.j.accessors[p.targets[ix][kind]],v=g.j.bufferViews[a.bufferView];
  check(a.componentType===5126&&a.type==='VEC3'&&!a.sparse&&!v.byteStride&&!a.normalized,'dense float morph');
  const off=(v.byteOffset||0)+(a.byteOffset||0),d=new DataView(copy.b.buffer,copy.b.byteOffset+off,a.count*12);
  for(let i=0;i<a.count*3;i++)d.setFloat32(i*4,d.getFloat32(i*4,true)*gain,true);
 }
 return copy;
}
function scaleRig(rig,sex,key,gain){
 const bank=rig.sexes[sex],neutral=bank.grid_111;
 return {...rig,sexes:{...rig.sexes,[sex]:{...bank,[key]:bank[key].map((m,i)=>m.map((r,k)=>r.map((v,l)=>k<3&&l===3?neutral[i][k][3]+gain*(v-neutral[i][k][3]):v)))}}};
}
// Generic GLB numeric accessor decoder; preserves sparse and strided geometry.
function access(g,id){
 const a=g.j.accessors[id],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],s={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a.componentType];
 check(n&&s,'accessor');const d=new DataView(g.b.buffer,g.b.byteOffset,g.b.byteLength),o=new Float64Array(a.count*n);
 const read=(p,t)=>t===5120?d.getInt8(p):t===5121?d.getUint8(p):t===5122?d.getInt16(p,true):t===5123?d.getUint16(p,true):t===5125?d.getUint32(p,true):d.getFloat32(p,true);
 if(a.bufferView!==undefined){const v=g.j.bufferViews[a.bufferView],off=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||n*s;for(let i=0;i<a.count;i++)for(let k=0;k<n;k++)o[i*n+k]=read(off+i*stride+k*s,a.componentType)}
 if(a.sparse){const p=a.sparse,ix=p.indices,val=p.values,io=(g.j.bufferViews[ix.bufferView].byteOffset||0)+(ix.byteOffset||0),vo=(g.j.bufferViews[val.bufferView].byteOffset||0)+(val.byteOffset||0),step={5121:1,5123:2,5125:4}[ix.componentType];for(let i=0;i<p.count;i++){const j=read(io+i*step,ix.componentType);for(let k=0;k<n;k++)o[j*n+k]=read(vo+(i*n+k)*s,a.componentType)}}
 check(o.every(Number.isFinite),'finite geometry');return o;
}
function geometry(bytes){
 const g=parseGlb(bytes),rows=[];
 for(let mi=0;mi<g.j.meshes.length;mi++){
  const m=g.j.meshes[mi];
  for(let pi=0;pi<m.primitives.length;pi++){
   const p=m.primitives[pi],pos=access(g,p.attributes.POSITION),names=m.extras.targetNames;
   for(let i=0;i<names.length;i++){const n=names[i],w=mi===1?(m.weights?.[i]??0):n==='body_baked'?1:fixed[n]??0;if(!w||p.targets[i].POSITION===undefined)continue;const d=access(g,p.targets[i].POSITION);check(d.length===pos.length,'position length');for(let k=0;k<pos.length;k++)pos[k]+=w*d[k]}
   rows.push({mesh:mi,primitive:pi,pos,indices:access(g,p.indices)});
  }
 }
 return rows;
}
function bounds(rows){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const r of rows)for(const i of new Set(r.indices))for(let k=0;k<3;k++){const x=r.pos[i*3+k];min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x)}
 return {min,max,size:max.map((x,i)=>x-min[i])};
}
function cross(p,a,b,c){
 a*=3;b*=3;c*=3;const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
 return [y*w-z*v,z*u-x*w,x*v-y*u];
}
function stress(rows,ref){
 return rows.map((r,i)=>{
  const q=ref[i],counts={triangles:0,smallArea:0,largeArea:0,opposed:0,skippedTiny:0};let maxDelta=0,maxRatio=0,minRatio=Infinity;
  check(r.indices.length===q.indices.length&&r.pos.length===q.pos.length,'topology');
  for(let j=0;j<r.pos.length;j+=3)maxDelta=Math.max(maxDelta,Math.hypot(...[0,1,2].map(k=>r.pos[j+k]-q.pos[j+k])));
  for(let j=0;j<r.indices.length;j+=3){
   const ids=r.indices.subarray(j,j+3),a=cross(q.pos,...ids),b=cross(r.pos,...ids),an=Math.hypot(...a),bn=Math.hypot(...b);
   if(an<1e-10){counts.skippedTiny++;continue}
   const ratio=bn/an;counts.triangles++;minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);
   if(ratio<.25)counts.smallArea++;if(ratio>4)counts.largeArea++;if(a.reduce((s,x,k)=>s+x*b[k],0)<0)counts.opposed++;
  }
  return {mesh:r.mesh,primitive:r.primitive,maxDelta,minRatio:Number.isFinite(minRatio)?minRatio:null,maxRatio,...counts};
 });
}
function frameTo(ctx,pixels,x,y,w,h){
 const c=document.createElement('canvas');c.width=360;c.height=480;const g=c.getContext('2d'),im=g.createImageData(360,480);
 for(let i=0;i<480;i++)im.data.set(pixels.subarray((479-i)*360*4,(480-i)*360*4),i*360*4);
 g.putImageData(im,0,0);ctx.drawImage(c,x,y,w,h);
}
export async function run(sex,outfit){
 setup();
 const [body,lattice,garment,coverage,rig,meta,motion]=await Promise.all([glb('/i2/'+sex+'-d1.glb'),glb('/i2/'+sex+'-c.glb'),glb('/i2/'+outfit+'-opaque.glb'),json('/i2/'+outfit+'-coverage.json'),json('/i2/rig.json'),json('/runtime/'+sex+'-g2-motion.json'),get('/runtime/'+sex+'-g2-motion.bin')]);
 const make=(axes,l=lattice,g=garment,r=rig)=>configure({body,lattice:l,garment:g,coverage,rig:r,sex,axes});
 const zero=[0,0,0],neutral=make(zero),neutralGeometry=geometry(neutral),pose=idlePose(meta,motion,.37);
 const n=await load(neutral,'neutral'),box=n.meshes[0].mesh.aabb,center=box.center.clone(),half=box.halfExtents.clone(),distance=Math.max(half.y,half.x)*4.6;
 const views=[0,90],aim=yaw=>{const angle=yaw*Math.PI/180;camera.setPosition(center.x+Math.sin(angle)*distance,center.y,center.z+Math.cos(angle)*distance);camera.lookAt(center)};
 function frames(a){return views.map(y=>{aim(y);const blank=capture(),p=shot(a);check(compare(blank,p).differentPixelRatio>.01,'visible render');return p})}
 let baseline;try{morph(n,zero);applyPose(n,pose,meta.rootRest,restFor(rig,sex,zero).local);baseline=frames(n)}finally{dispose(n)}
 const sheet=document.createElement('canvas');sheet.width=1440;sheet.height=6*344+368;
 const ctx=sheet.getContext('2d');ctx.fillStyle='#19212a';ctx.fillRect(0,0,sheet.width,sheet.height);ctx.fillStyle='#fff';ctx.font='20px sans-serif';ctx.fillText(sex+' / '+outfit+' — neutral and original / 1.5x / 2x',12,26);
 frameTo(ctx,baseline[0],480,36,240,320);frameTo(ctx,baseline[1],720,36,240,320);
 const samples=[];
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  const axes=zero.slice();axes[axis]=sign;const key=Object.keys(weights(axes))[0];
  const canonical=make(axes),ref=geometry(canonical),row=axis*2+(sign>0?1:0);let originalFrames;
  for(const [col,gain] of [1,1.5,2].entries()){
   const rr=gain===1?rig:scaleRig(rig,sex,key,gain);
   const bytes=gain===1?canonical:make(axes,scaleKey(lattice,key,gain),scaleKey(garment,key,gain),rr);
   const geo=geometry(bytes),a=await load(bytes,'axis'+axis+'-'+sign+'-'+gain);let imgs;
   try{morph(a,axes);applyPose(a,pose,meta.rootRest,restFor(rr,sex,axes).local);imgs=frames(a)}finally{dispose(a)}
   if(gain===1)originalFrames=imgs;
   const y=368+row*344;
   ctx.fillStyle='#fff';ctx.font='16px sans-serif';ctx.fillText('Axis '+(axis+1)+' '+(sign>0?'+':'-')+' / '+gain+'x',col*480+8,y+18);
   for(let j=0;j<2;j++)frameTo(ctx,imgs[j],col*480+j*240,y+24,240,320);
   const rest=restFor(rr,sex,axes),rest0=restFor(rig,sex,zero);
   let maxJointDelta=0;for(let i=0;i<104;i++)maxJointDelta=Math.max(maxJointDelta,Math.hypot(...rest.local[i].map((x,k)=>x-rest0.local[i][k])));
   samples.push({axis,sign,gain,bounds:bounds(geo),maxJointDelta,neutralDifference:imgs.map((p,i)=>compare(p,baseline[i])),endpointDifference:imgs.map((p,i)=>compare(p,originalFrames[i])),geometryVsOriginal:stress(geo,ref),geometryVsNeutral:stress(geo,neutralGeometry)});
  }
 }
 return {report:{sex,outfit,engine:pc.version,neutralBounds:bounds(neutralGeometry),samples,scope:'fixed native idle pose, original source scaled at one endpoint, visible mesh pre-skin stress and fixed front/side pixels; not clipping/collision or device admission'},png:sheet.toDataURL('image/png').split(',')[1]};
}


// Select common per-sex limits across both outfits, including all 26 knots.
// This screen is deliberately conservative, not a garment collision proof.
const knots=[];for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1])if(x||y||z)knots.push([x,y,z]);
const keyFor=a=>Object.keys(weights(a))[0];
const failures=rows=>rows.reduce((s,m)=>s+m.smallArea+m.largeArea+m.opposed,0);
function scaleAll(g,table){
 const copy={j:g.j,b:g.b.slice()};
 for(const [key,gain] of Object.entries(table))if(gain!==1)scaleKey(g,key,gain,copy);
 return copy;
}
function rigAll(rig,sex,table){
 let r=rig;for(const [key,gain] of Object.entries(table))if(gain!==1)r=scaleRig(r,sex,key,gain);return r;
}
export async function mixed(sex){
 setup();
 const [body,lattice,rig,meta,motion]=await Promise.all([glb('/i2/'+sex+'-d1.glb'),glb('/i2/'+sex+'-c.glb'),json('/i2/rig.json'),json('/runtime/'+sex+'-g2-motion.json'),get('/runtime/'+sex+'-g2-motion.bin')]);
 const outfits=sex==='male'?['male_casualsuit02','male_worksuit01']:['female_casualsuit02','female_sportsuit01'];
 const inputs=await Promise.all(outfits.map(async outfit=>({outfit,garment:await glb('/i2/'+outfit+'-opaque.glb'),coverage:await json('/i2/'+outfit+'-coverage.json')})));
 const make=(input,axes,l=lattice,g=input.garment,r=rig)=>configure({body,lattice:l,garment:g,coverage:input.coverage,rig:r,sex,axes});
 const limits={},knotReports=[];
 for(const axes of knots){
  const key=keyFor(axes),ref=inputs.map(o=>geometry(make(o,axes))),attempts=[];
  // Larger limits admitted only if both outfits meet identical pre-skin stress gate.
  for(const gain of [2,1.75,1.5,1.25,1.125,1]){
   const l=gain===1?lattice:scaleKey(lattice,key,gain),rr=gain===1?rig:scaleRig(rig,sex,key,gain);
   const report=inputs.map((o,i)=>({outfit:o.outfit,stress:stress(geometry(make(o,axes,l,gain===1?o.garment:scaleKey(o.garment,key,gain),rr)),ref[i])}));
   const bad=report.reduce((s,x)=>s+failures(x.stress),0);
   attempts.push({gain,bad,report});
   if(bad===0){limits[key]=gain;break}
  }
  check(limits[key]>=1,'canonical fallback');
  knotReports.push({key,axes,gain:limits[key],attempts:attempts.map(({gain,bad,report})=>({gain,bad,outfits:report.map(x=>({outfit:x.outfit,stress:x.stress}))}))});
 }
 // Probe off-grid midpoints, cell centers, and asymmetric held-out interior.
 const held=[];
 for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])held.push([x,y,z]);
 held.push([-1,.5,-.5],[1,-.5,.5],[-.5,1,-1],[.5,-1,1],[.25,-.75,.9],[-.9,.15,-.45],[.8,.65,-.2],[-.25,-.6,.85],[.5,-.4,.35],[-1,1,.5],[1,-1,-.5],[.6,0,-.8],[0,-.7,.3],[-.45,.8,0]);
 const probes=[...knots,...held,[0,0,0]];
 const validation=[];
 // Independent off-grid points, four per cell. Do not tune against these.
 for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])
 for(const [a,b,c] of [[.25,.25,.25],[.75,.25,.75],[.25,.75,.75],[.75,.75,.25]])
 validation.push([x*a,y*b,z*c]);
 const refs=inputs.map(o=>probes.map(a=>geometry(make(o,a))));
 const attempts=[];let selected,table={...limits};
 function evaluate(table,points,refs){
  const l=scaleAll(lattice,table),rr=rigAll(rig,sex,table),garments=inputs.map(o=>scaleAll(o.garment,table));
  const results=inputs.flatMap((o,i)=>points.map((axes,j)=>({outfit:o.outfit,axes,stress:stress(geometry(make(o,axes,l,garments[i],rr)),refs[i][j])})));
  const bad=results.reduce((s,r)=>s+failures(r.stress),0);
  return {table:{...table},l,rr,garments,results,bad,failed:results.filter(x=>failures(x.stress)>0).map(x=>({outfit:x.outfit,axes:x.axes,bad:failures(x.stress)}))};
 }
 // Freeze only the support of failing interpolation cells, rather than reducing
 // the whole lattice. Each repair removes at least one enhanced knot.
 for(let iteration=0;iteration<=26;iteration++){
  const result=evaluate(table,probes,refs);
  attempts.push({iteration,bad:result.bad,cases:result.results.length,enhanced:Object.values(table).filter(v=>v>1).length,failures:result.failed});
  if(!result.bad){selected=result;break}
  const keys=new Set(result.failed.flatMap(r=>Object.keys(weights(r.axes))).filter(k=>k!=='grid_111'&&table[k]>1));
  check(keys.size>0,'unamplified cell differs from canonical');
  for(const key of keys)table[key]=1;
 }
 check(selected,'bounded local repair failed');
 const validationRefs=inputs.map(o=>validation.map(a=>geometry(make(o,a))));
 const blind=evaluate(selected.table,validation,validationRefs);
 const heldValidation={cases:blind.results.length,bad:blind.bad,failures:blind.failed};
 const enhanced=Object.values(selected.table).filter(v=>v>1).length;
 // Render a concise sheet of all six isolated endpoints and four mixed corners.
 const viewAxes=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1],[-1,-1,-1],[1,1,1],[-1,1,-1],[1,-1,1]];
 const sheets=[],pose=idlePose(meta,motion,.37),neutral=[0,0,0];
 for(const [i,o] of inputs.entries()){
  const n=await load(make(o,neutral),'neutral'),box=n.meshes[0].mesh.aabb,center=box.center.clone(),half=box.halfExtents.clone(),distance=Math.max(half.y,half.x)*3.9;
  dispose(n);
  const sheet=document.createElement('canvas');sheet.width=960;sheet.height=48+viewAxes.length*344;
  const ctx=sheet.getContext('2d');ctx.fillStyle='#19212a';ctx.fillRect(0,0,sheet.width,sheet.height);ctx.fillStyle='#fff';ctx.font='20px sans-serif';ctx.fillText(sex+' / '+o.outfit+' — original left / selected right',12,25);
  const visual=[];
  for(const [row,axes] of viewAxes.entries()){
   const variants=[{bytes:make(o,axes),rig},{bytes:make(o,axes,selected.l,selected.garments[i],selected.rr),rig:selected.rr}],frames=[];
   for(const [col,v] of variants.entries()){
    const a=await load(v.bytes,'mixed-'+row+'-'+col),imgs=[];
    try{
     morph(a,axes);applyPose(a,pose,meta.rootRest,restFor(v.rig,sex,axes).local);
     for(const [view,yaw] of [0,90].entries()){
      const angle=yaw*Math.PI/180;camera.setPosition(center.x+Math.sin(angle)*distance,center.y,center.z+Math.cos(angle)*distance);camera.lookAt(center);
      const blank=capture(),p=shot(a);check(compare(blank,p).differentPixelRatio>.01,'visible render');imgs.push(p);
      frameTo(ctx,p,col*480+view*240,48+row*344+24,240,320);
     }
    }finally{dispose(a)}
    frames.push(imgs);
   }
   ctx.fillStyle='#fff';ctx.font='16px sans-serif';ctx.fillText(axes.join(', ')+' / '+selected.table[keyFor(axes)]+'x',12,48+row*344+18);
   visual.push({axes,gain:selected.table[keyFor(axes)],difference:frames[0].map((p,j)=>compare(p,frames[1][j]))});
  }
  sheets.push({outfit:o.outfit,png:sheet.toDataURL('image/png').split(',')[1],visual});
 }
 return {report:{sex,limits,selectedTable:selected.table,enhanced,knotReports,attempts,heldValidation,heldOut:held.length,probes:probes.length,qualifiedGeometryCases:selected.results.length,visual:sheets.map(({png,...s})=>s),scope:'pre-skin stress vs original, both outfits, mixed axes; visual review and physical fit/animation/save contract remain open'},sheets:sheets.map(({outfit,png})=>({outfit,png}))};
}
