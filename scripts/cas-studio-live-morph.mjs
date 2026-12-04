/** Studio-only single-axis GPU preview. The canonical composer still owns commits.
 * Nine basis deltas (three knots per axis); exact within each interval of
 * the existing trilinear lattice when the other two axes remain fixed.
 * No global mutable skin or animation cache; each row owns its GPU asset.
 */
import {parseGlb,dense,weights} from './editor-configure-avatar.mjs?mob=2e-r13-skin1';
import {bodyIndex} from './editor-mobile-body-index.mjs?mob=2e';
import {assembleLattice} from './editor-mobile-lattice.mjs?mob=2e';
const check=(x,m)=>{if(!x)throw Error(m)};
const name=(axis,k)=>'studio_axis'+axis+'_'+k;
export function axisBlend(origin,axes){
 const w=weights(axes); // validates all values; also used for garment/rig
 const changed=axes.map((v,i)=>v!==origin[i]?i:-1).filter(i=>i>=0);
 check(changed.length<=1,'single axis draft required');
 const body={};
 if(changed.length){
  const i=changed[0],x=axes[i],lo=x<0?0:1,f=x<0?x+1:x;
  body[name(i,lo)]=1-f;body[name(i,lo+1)]=f;
 }
 return {body,garment:w};
}
function pack(j,b,arrays){
 const chunks=[b];let size=b.length;
 function add(a){
  const pad=(-size)&3;if(pad){chunks.push(new Uint8Array(pad));size+=pad}
  const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),off=size;chunks.push(bytes);size+=bytes.length;
  const v=j.bufferViews.push({buffer:0,byteOffset:off,byteLength:bytes.length})-1;
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<a.length;i++){min[i%3]=Math.min(min[i%3],a[i]);max[i%3]=Math.max(max[i%3],a[i])}
  return j.accessors.push({bufferView:v,componentType:5126,count:a.length/3,type:'VEC3',min,max})-1;
 }
 const m=j.meshes[0];
 for(let i=0;i<m.primitives.length;i++)for(const sample of arrays){
  const {POSITION,NORMAL}=sample.fields[i];
  m.primitives[i].targets.push({POSITION:add(POSITION),NORMAL:add(NORMAL)});
 }
 m.extras.targetNames.push(...arrays.map(s=>s.name));if(m.weights)m.weights.push(...arrays.map(()=>0));
 for(const node of j.nodes)if(node.mesh===0&&node.weights)node.weights.push(...arrays.map(()=>0));
 const len=(size+3)&~3;j.buffers[0].byteLength=len;const raw=new TextEncoder().encode(JSON.stringify(j)),n=(raw.length+3)&~3;
 const out=new Uint8Array(28+n+len),d=new DataView(out.buffer);
 [0x46546c67,2,out.length,n,0x4e4f534a].forEach((v,i)=>d.setUint32(i*4,v,true));out.fill(32,20,20+n);out.set(raw,20);
 d.setUint32(20+n,len,true);d.setUint32(24+n,0x004e4942,true);let at=28+n;for(const c of chunks){out.set(c,at);at+=c.length}
 return out;
}
export async function prepare(q,base,verifiedFetch){
 const meta=bodyIndex.lattice[base.sex],parsed=parseGlb(q.bytes),m=parsed.j.meshes[0];
 const baked=m.extras.targetNames.indexOf('body_baked');
 check(baked>=0&&m.primitives.length===meta.counts.length,'canonical body');
 const prior=m.primitives.map(p=>Object.fromEntries(['POSITION','NORMAL'].map(k=>[k,dense(parsed,p.targets[baked][k])])));
 const samples=[];
 for(let i=0;i<3;i++)for(let k=0;k<3;k++){
  const axes=base.axes.slice();axes[i]=k-1;
  samples.push({name:name(i,k),w:weights(axes),fields:prior.map(p=>({POSITION:new Float64Array(p.POSITION.length),NORMAL:new Float64Array(p.NORMAL.length)}))});
 }
 const keys=[...new Set(samples.flatMap(s=>Object.keys(s.w)))].filter(k=>k!=='grid_111');
 let downloaded=0;
 // Stream one verified field at a time; don't retain the complete lattice.
 for(const key of keys){
  const path=meta.paths[key];check(path,'grid key '+key);
  const r=await verifiedFetch('./'+path);check(r.ok,'field '+key);const raw=new Uint8Array(await r.arrayBuffer());downloaded+=raw.byteLength;
  const field=assembleLattice(meta,new Map([[key,raw]])),ix=meta.names.indexOf(key);
  for(let i=0;i<m.primitives.length;i++)for(const k of ['POSITION','NORMAL']){
   const v=dense(field,field.j.meshes[0].primitives[i].targets[ix][k]);
   for(const s of samples){const factor=s.w[key]??0;if(!factor)continue;const a=s.fields[i][k];check(a.length===v.length,'field length');for(let j=0;j<a.length;j++)a[j]+=v[j]*factor}
  }
 }
 for(const s of samples)s.fields=s.fields.map((p,i)=>Object.fromEntries(['POSITION','NORMAL'].map(k=>[k,Float32Array.from(p[k],(v,j)=>Math.fround(v)-prior[i][k][j])])));
 const response=await verifiedFetch('./i2/rig.json');check(response.ok,'rig');const rig=await response.json();
 const bytes=pack(parsed.j,parsed.b,samples),extraBytes=bytes.byteLength-q.bytes.byteLength;
 check(extraBytes>0&&extraBytes<3500000,'bounded studio morph geometry '+extraBytes);
 return {bytes,rig,budget:{extraBytes,fields:keys.length,fieldBytes:downloaded,targets:9}};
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


export function attach(a,mapped,tracks,rig,budget){
 const origin=a.p.axes.slice(),root=a.bones.findIndex(b=>b.name==='root');check(root>=0&&a.bones.length===104,'root');
 const local=restFor(rig,a.p.sex,origin).local[root],buffers=[];
 for(const t of tracks){
  const source=mapped.tracks.find(x=>x.name===t.name),i=source.channels.findIndex(c=>c.property==='translation');
  check(i>=0&&source.channels[i].bone==='root','root channel '+t.name);
  const data=t.outputs[i].data;check(data!==source.channels[i].outputData.data&&data.length%3===0,'owned root track');buffers.push({data,base:data.slice()});
 }
 const meshes=a.baseMeshes.slice(),bones=a.bones.slice(),extras=a.extra.slice();
 let count=0,current=origin.slice(),lastMs=0;
 function set(axes){
  const start=performance.now(),w=axisBlend(origin,axes),rest=restFor(rig,a.p.sex,axes);
  const skins=new Set(meshes.map(m=>m.skinInstance?.skin));
  check(!skins.has(undefined)&&!skins.has(null),'active base skin');
  check(extras.every(m=>!skins.has(m.skinInstance?.skin)),'donor skin isolation');
  for(const m of meshes){
   check(m.skinInstance.bones.every((b,i)=>b===bones[i]),'shared live joints');
   for(let i=0;i<m.morphInstance.morph.targets.length;i++){
    const n=m.morphInstance.morph.targets[i].name;
    if(n.startsWith('studio_axis'))m.morphInstance.setWeight(i,w.body[n]??0);
    else if(/^grid_/.test(n))m.morphInstance.setWeight(i,w.garment[n]??0);
   }
  }
  for(let i=0;i<104;i++)if(i!==root)bones[i].setLocalPosition(...rest.local[i]);
  for(const s of skins)for(let i=0;i<104;i++)s.inverseBindPose[i].data.set(rest.bind[i]);
  for(const {data,base} of buffers)for(let i=0;i<data.length;i+=3)for(let d=0;d<3;d++)data[i+d]=base[i+d]+rest.local[root][d]-local[d];
  current=[...axes];count++;lastMs=performance.now()-start;
  return state();
 }
 function state(){return {axes:current.slice(),updates:count,ms:lastMs,bodyDraws:meshes.length,donorDraws:extras.length,bones:bones.length,stable:a.baseMeshes.every((m,i)=>m===meshes[i])&&a.bones.every((b,i)=>b===bones[i]),rootTracks:buffers.length,donorShared:extras.filter(m=>m.visible).every(m=>m.skinInstance?.bones.every(b=>bones.includes(b))),budget:{...budget}}}
 return {set,state};
}
