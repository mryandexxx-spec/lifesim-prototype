/** R4 diagnostic only: same native studio rig with verified lattice targets. */
import {parseGlb,dense,weights} from './editor-configure-avatar.mjs?mob=2e-r13-skin1';
import {bodyIndex} from './editor-mobile-body-index.mjs?mob=2e';
import {assembleLattice} from './editor-mobile-lattice.mjs?mob=2e';
const check=(x,m)=>{if(!x)throw Error(m)};
const fixed={jaw_pos:.5,eyes_neg:.65,smile:.4,neck_pos:.3};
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

export async function prepare(q,base,verifiedFetch){
 const meta=bodyIndex.lattice[base.sex],chunks=new Map();
 for(const [key,path] of Object.entries(meta.paths)){
  const r=await verifiedFetch('./'+path);check(r.ok,'field '+key);chunks.set(key,new Uint8Array(await r.arrayBuffer()));
 }
 check(chunks.size===26,'complete grid');
 const response=await verifiedFetch('./i2/rig.json');check(response.ok,'rig');const rig=await response.json();
 const bytes=liveBytes(q.bytes,assembleLattice(meta,chunks));
 return {bytes,rig};
}
export function attach(a,mapped,tracks,rig){
 const root=a.bones.findIndex(b=>b.name==='root');check(root>=0&&a.bones.length===104,'root');
 const local=restFor(rig,a.p.sex,a.p.axes).local[root],buffers=[];
 for(const t of tracks){
  const source=mapped.tracks.find(x=>x.name===t.name),i=source.channels.findIndex(c=>c.property==='translation');
  check(i>=0&&source.channels[i].bone==='root','root channel '+t.name);
  const data=t.outputs[i].data;check(data!==source.channels[i].outputData.data&&data.length%3===0,'owned root track');buffers.push({data,base:data.slice()});
 }
 const meshes=a.baseMeshes.slice(),bones=a.bones.slice(),extras=a.extra.slice();
 let count=0,current=a.p.axes.slice(),lastMs=0;
 function set(axes){
  const start=performance.now(),w=weights(axes),rest=restFor(rig,a.p.sex,axes);
  const skins=new Set(meshes.map(m=>m.skinInstance?.skin));
  check(!skins.has(undefined)&&!skins.has(null),'active base skin');
  check(extras.every(m=>!skins.has(m.skinInstance?.skin)),'donor skin isolation');
  for(const m of meshes){
   check(m.skinInstance.bones.every((b,i)=>b===bones[i]),'shared live joints');
   for(let i=0;i<m.morphInstance.morph.targets.length;i++){
    const n=m.morphInstance.morph.targets[i].name;if(/^grid_/.test(n))m.morphInstance.setWeight(i,w[n]??0);
   }
  }
  for(let i=0;i<104;i++)if(i!==root)bones[i].setLocalPosition(...rest.local[i]);
  for(const s of skins)for(let i=0;i<104;i++)s.inverseBindPose[i].data.set(rest.bind[i]);
  for(const {data,base} of buffers)for(let i=0;i<data.length;i+=3)for(let d=0;d<3;d++)data[i+d]=base[i+d]+rest.local[root][d]-local[d];
  current=[...axes];count++;lastMs=performance.now()-start;
  return state();
 }
 function state(){return {axes:current.slice(),updates:count,ms:lastMs,bodyDraws:meshes.length,donorDraws:extras.length,bones:bones.length,stable:a.baseMeshes.every((m,i)=>m===meshes[i])&&a.bones.every((b,i)=>b===bones[i]),rootTracks:buffers.length,donorShared:extras.filter(m=>m.visible).every(m=>m.skinInstance?.bones.every(b=>bones.includes(b)))}}
 return {set,state};
}
