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

// Generic GLB numeric accessor decoder; preserves sparse and strided geometry.
function access(g,id){
 const a=g.j.accessors[id],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],s={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a.componentType];
 check(n&&s,'accessor');const d=new DataView(g.b.buffer,g.b.byteOffset,g.b.byteLength),o=new Float64Array(a.count*n);
 const read=(p,t)=>t===5120?d.getInt8(p):t===5121?d.getUint8(p):t===5122?d.getInt16(p,true):t===5123?d.getUint16(p,true):t===5125?d.getUint32(p,true):d.getFloat32(p,true);
 if(a.bufferView!==undefined){const v=g.j.bufferViews[a.bufferView],off=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||n*s;for(let i=0;i<a.count;i++)for(let k=0;k<n;k++)o[i*n+k]=read(off+i*stride+k*s,a.componentType)}
 if(a.sparse){const p=a.sparse,ix=p.indices,val=p.values,io=(g.j.bufferViews[ix.bufferView].byteOffset||0)+(ix.byteOffset||0),vo=(g.j.bufferViews[val.bufferView].byteOffset||0)+(val.byteOffset||0),step={5121:1,5123:2,5125:4}[ix.componentType];for(let i=0;i<p.count;i++){const j=read(io+i*step,ix.componentType);for(let k=0;k<n;k++)o[j*n+k]=read(vo+(i*n+k)*s,a.componentType)}}
 check(o.every(Number.isFinite),'finite geometry');return o;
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

const axesNames=['jaw','cheeks','nose','mouth','eyes'];
const original=[.5,0,0,0,-.65];
function faceWeights(values,expression={}){
 check(values.length===5&&values.every(v=>Number.isFinite(v)&&v>=-1&&v<=1),'face axes');
 const w={smile:.4,neck_pos:.3,...expression};
 values.forEach((v,i)=>{w[axesNames[i]+'_neg']=Math.max(0,-v);w[axesNames[i]+'_pos']=Math.max(0,v)});
 return w;
}
function setFace(a,body,values,expression={}){
 const w=faceWeights(values,expression),grid=weights(body);
 for(const m of a.meshes)for(let i=0;i<m.morphInstance.morph.targets.length;i++){
  const n=m.morphInstance.morph.targets[i].name,v=n==='body_baked'?1:w[n]??grid[n]??0;
  m.morphInstance.setWeight(i,v);check(Math.abs(m.morphInstance.getWeight(i)-v)<1e-6,'face weight '+n);
 }
}
function faceGeometry(g,values,expression={}){
 const w=faceWeights(values,expression),m=g.j.meshes[0];
 return m.primitives.map((p,primitive)=>{
  const pos=access(g,p.attributes.POSITION);
  for(const [i,n] of m.extras.targetNames.entries()){
   const v=n==='body_baked'?1:w[n]??0;if(!v||p.targets[i].POSITION===undefined)continue;
   const d=access(g,p.targets[i].POSITION);check(d.length===pos.length,'face position');
   for(let j=0;j<pos.length;j++)pos[j]+=v*d[j];
  }
  return {mesh:0,primitive,pos,indices:access(g,p.indices)};
 });
}
function deltaStats(a,b){
 return a.map((r,i)=>{
  let max=0,sum=0,moved=0;
  for(let j=0;j<r.pos.length;j+=3){const d=Math.hypot(...[0,1,2].map(k=>r.pos[j+k]-b[i].pos[j+k]));max=Math.max(max,d);sum+=d*d;if(d>1e-5)moved++}
  return {primitive:i,max,rms:Math.sqrt(sum/(r.pos.length/3)),moved};
 });
}

function flags(rows,ref){
 const found=new Set();
 for(const [i,r] of rows.entries()){
  const q=ref[i];
  for(let j=0;j<r.indices.length;j+=3){
   const ids=r.indices.subarray(j,j+3),a=cross(q.pos,...ids),b=cross(r.pos,...ids),an=Math.hypot(...a),bn=Math.hypot(...b);
   if(an<1e-10)continue;
   if(bn/an<.25)found.add(i+':'+j+':small');
   if(bn/an>4)found.add(i+':'+j+':large');
   if(a.reduce((s,x,k)=>s+x*b[k],0)<0)found.add(i+':'+j+':opposed');
  }
 }
 return found;
}

const expressionCases=[{}, {blink:.5},{blink:1},{jawopen:.3},{jawopen:.6},{blink:.5,jawopen:.3},{blink:1,jawopen:.6}];
// Fixed hierarchy, chosen from R2 isolated-axis evidence, not fitted to R3.
// Each smaller contract freezes unsupported coordinates at their old value.
const candidates=[
 {id:'four',ranges:[[-1,1],[-.7,.6],[-.2,1],[-1,0],[-.65,-.65]]},
 {id:'three',ranges:[[-1,1],[-.5,.6],[0,1],[0,0],[-.65,-.65]]},
 {id:'two',ranges:[[-1,1],[-.5,.6],[0,0],[0,0],[-.65,-.65]]}
];
export async function run(sex,outfit){
 setup();
 const [body,lattice,garment,coverage,rig,meta,motion]=await Promise.all([glb('/i2/'+sex+'-d1.glb'),glb('/i2/'+sex+'-c.glb'),glb('/i2/'+outfit+'-opaque.glb'),json('/i2/'+outfit+'-coverage.json'),json('/i2/rig.json'),json('/runtime/'+sex+'-g2-motion.json'),get('/runtime/'+sex+'-g2-motion.bin')]);
 const bodyAxes=outfit.includes('casual')?[0,0,0]:[.5,-.4,.35];
 const bytes=configure({body,lattice,garment,coverage,rig,sex,axes:bodyAxes}),g=parseGlb(bytes);
 const a=await load(bytes,'face-r2-'+outfit),pose=idlePose(meta,motion,.37);
 try{
  morph(a,bodyAxes);applyPose(a,pose,meta.rootRest,restFor(rig,sex,bodyAxes).local);
  const oldWeights=a.meshes.map(m=>m.morphInstance.morph.targets.map((_,i)=>m.morphInstance.getWeight(i)));
  setFace(a,bodyAxes,original);
  check(a.meshes.every((m,j)=>m.morphInstance.morph.targets.every((_,i)=>m.morphInstance.getWeight(i)===oldWeights[j][i])),'legacy appearance exact weights');
  const head=a.bones.find(b=>b.name==='head');check(head,'head');
  const scale=a.meshes[0].mesh.aabb.halfExtents.y*2,target=head.getPosition().clone();target.y+=scale*.045;
  const distance=scale*.36;
  const frames=()=>[0,65].map(yaw=>{const r=yaw*Math.PI/180;camera.setPosition(target.x+Math.sin(r)*distance,target.y,target.z+Math.cos(r)*distance);camera.lookAt(target);const blank=capture(),p=shot(a);check(compare(blank,p).differentPixelRatio>.01,'visible face');return p});
  const baseline=frames(),ref=faceGeometry(g,original),refs=expressionCases.map(e=>faceGeometry(g,original,e)),baseFlags=refs.map(x=>flags(x,ref));
  const baselineExpr=refs.map(x=>flags(x,ref).size);

  // Match native donor selection and joint-name rebinding; do not include donor skin/eyes.
  const catalog=await json('/donor-catalog.json'),basePaths=catalog.filter(p=>p.startsWith('models/'+sex+'_')&&p.endsWith('-base.glb'));
  check(basePaths.length>0,'base donors');
  const byName=new Map(a.bones.map(b=>[b.name,b]));
  const attached=[];
  async function attach(path,kind){
    const bytes=await get('/'+path),url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'})),asset=new pc.Asset(path,'container',{url,filename:path.split('/').at(-1)});
    app.assets.add(asset);let model;
    try{
      await new Promise((ok,no)=>{asset.ready(ok);asset.once('error',no);app.assets.load(asset)});
      model=asset.resource.instantiateRenderEntity();app.root.addChild(model);
      const all=model.findComponents('render').flatMap(c=>c.meshInstances);
      const selected=all.filter(m=>kind==='base'?!['skin','eyes'].includes(m.material.name):kind==='facial'?/beard_viking|faun_beard|moustache_viking/.test(m.material.name):true);
      check(selected.length===(kind==='base'?3:2),'selected donor count '+path+' '+selected.length);
      for(const m of all){m.visible=false;if(selected.includes(m)){const old=m.skinInstance?.bones;check(old?.length===104&&old.every(b=>byName.has(b.name)),'donor joints '+path);m.skinInstance.bones=old.map(b=>byName.get(b.name));}}
      const d={path,kind,asset,url,model,selected};attached.push(d);return d;
    }catch(e){model?.destroy();asset.unload();app.assets.remove(asset);URL.revokeObjectURL(url);throw e}
  }
  function release(d){d.model.destroy();d.asset.unload();app.assets.remove(d.asset);URL.revokeObjectURL(d.url);attached.splice(attached.indexOf(d),1);}
  function donorWeights(ds,values,expression,wear){
    const w=faceWeights(values,expression);
    for(const d of ds)for(const m of d.selected){
      check(m.morphInstance,'native donor morph '+d.path);
      for(const [i,t] of m.morphInstance.morph.targets.entries()){
        const v=t.name==='UMA diagnostic hat fit'?(wear?1:0):w[t.name]??0;
        m.morphInstance.setWeight(i,v);check(Math.abs(m.morphInstance.getWeight(i)-v)<1e-6,'donor weight '+t.name);
      }
    }
  }
  const profiles=[],visual=[],cases=[original,[-1,-.5,0,0,-.65],[1,.6,1,0,-.65],[-1,-.5,1,0,-.65],[1,-.5,0,0,-.65]];
  const expressions=[{}, {blink:.5},{blink:1},{jawopen:.6},{blink:1,jawopen:.6}];
  const facialPaths=sex==='male'?catalog.filter(p=>/^models\/facial-.*\.glb$/.test(p)):[];
  // Render each hair profile, its hat if supplied, and every male facial donor at least once.
  const combinations=basePaths.flatMap((p,i)=>{
    const hat=p.replace(/-base\.glb$/,'-hat.glb'),face=facialPaths[i%Math.max(1,facialPaths.length)]??null;
    return [{base:p,hat:null,face},{base:p,hat:catalog.includes(hat)?hat:null,face}].filter((c,j)=>j===0||c.hat);
  });
  for(const face of facialPaths)if(!combinations.some(c=>c.face===face))combinations.push({base:basePaths[0],hat:null,face});
  const sheet=document.createElement('canvas');sheet.width=1440;sheet.height=48+combinations.length*3*344;
  const ctx=sheet.getContext('2d');ctx.fillStyle='#19212a';ctx.fillRect(0,0,sheet.width,sheet.height);ctx.fillStyle='#fff';ctx.font='20px sans-serif';ctx.fillText(sex+' / actual attached donors: original | low | high',12,26);
  for(const [ci,c] of combinations.entries()){
    const ds=[];
    try{
      ds.push(await attach(c.base,'base'));
      if(c.hat)ds.push(await attach(c.hat,'hat'));
      if(c.face)ds.push(await attach(c.face,'facial'));
      const wear=!!c.hat;
      const draws=ds.flatMap(d=>d.selected.map(m=>({path:d.path,material:m.material.name,targets:m.morphInstance.morph.targets.map(t=>t.name)})));
      const baseHair=ds[0].selected.find(m=>!/(brow|lash)/i.test(m.material.name));
      check(baseHair&&ds[0].selected.filter(m=>/(brow|lash)/i.test(m.material.name)).length===2,'base donor hair selection '+c.base+' '+draws.map(x=>x.material));
      for(const d of ds)for(const m of d.selected)m.visible=!(wear&&d.kind==='base'&&m===baseHair);
      function pose(values,e){setFace(a,bodyAxes,values,e);donorWeights(ds,values,e,wear)}
      pose(original,{});const initial=frames();
      for(const [ei,e] of expressions.entries()){
        pose(original,e);const reference=frames();
        for(const [vi,values] of cases.entries()){
          pose(values,e);const current=frames();
          visual.push({combination:ci,expression:ei,values,pixels:current.map((p,j)=>compare(p,reference[j]))});
          if([0,2,4].includes(ei)&&vi<=2){
            const row=[0,2,4].indexOf(ei),y=48+(ci*3+row)*344;ctx.fillStyle='#fff';ctx.font='16px sans-serif';if(vi===0)ctx.fillText(c.base.split('/').at(-1)+' '+(wear?'hat ':'')+(c.face??'')+' '+JSON.stringify(e),12,y+18);
            current.forEach((p,j)=>frameTo(ctx,p,vi*480+j*240,y+24,240,320));
          }
        }
      }
      pose(original,{});const rollback=frames().map((p,j)=>compare(p,initial[j]));check(rollback.every(x=>x.differentPixelRatio===0),'donor exact rollback');
      check(ds.every(d=>d.selected.every(m=>m.skinInstance.bones.every(b=>byName.get(b.name)===b))),'donor shared joints');
      profiles.push({combination:c,draws,rollback});
    }finally{for(const d of ds.reverse())release(d)}
  }
  setFace(a,bodyAxes,original);const restored=frames().map((p,i)=>compare(p,baseline[i]));
  check(restored.every(r=>r.differentPixelRatio===0),'base exact visual rollback');
  return {report:{sex,outfit,profiles,visual,restored,scope:'matched native donor selection/rebinding and actual rendered sampled combinations; visual inspection required, not exhaustive contact admission'},png:sheet.toDataURL('image/png').split(',')[1]};
 }finally{dispose(a)}
}
