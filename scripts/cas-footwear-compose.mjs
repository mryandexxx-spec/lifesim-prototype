/** Shared footwear layer on the existing I2 body/outfit. No rig or motion edits. */
import {parseGlb,dense,configure,weights} from './editor-configure-avatar.mjs?mob=2e-r13-skin1';
const check=(v,m)=>{if(!v)throw Error('footwear: '+m)};
const clone=v=>JSON.parse(JSON.stringify(v));
function walk(o,key,f){if(!o||typeof o!=='object')return;for(const [k,v] of Object.entries(o)){if(k===key)o[k]=f(v);else walk(v,key,f)}}
export function intersectCoverage(body,outfit,shoe){
 check(outfit.sex===shoe.sex&&outfit.indices.length===body.j.meshes[0].primitives.length&&shoe.indices.length===outfit.indices.length,'coverage identity');
 const indices=outfit.indices.map((a,i)=>{
  const original=dense(body,body.j.meshes[0].primitives[i].indices),triangles=new Set();
  for(let n=0;n<original.length;n+=3)triangles.add(original.slice(n,n+3).join(','));
  const allowed=new Set();for(let n=0;n<shoe.indices[i].length;n+=3){const key=shoe.indices[i].slice(n,n+3).join(',');check(triangles.has(key),'shoe mask original triangle');allowed.add(key)}
  const kept=[];for(let n=0;n<a.length;n+=3){const tri=a.slice(n,n+3),key=tri.join(',');check(triangles.has(key),'outfit mask original triangle');if(allowed.has(key))kept.push(...tri)}
  check(kept.length>0&&kept.length%3===0,'empty coverage');return kept;
 });return {...outfit,indices};
}
export function composeFootwear(inputs,shoe,coverage){
 check(coverage.sex===inputs.sex&&coverage.asset===shoe.j.meshes[0].name.split('.')[0],'shoe manifest');
 const bytes=configure({...inputs,coverage:intersectCoverage(inputs.body,inputs.coverage,coverage)}),out=parseGlb(bytes),j=out.j,g=shoe.j;
 check(g.skins.length===1&&g.meshes.length===1&&g.meshes[0].extras.targetNames.length===26,'shoe source');
 const names=j.skins[0].joints.map(i=>j.nodes[i].name),gn=g.skins[0].joints.map(i=>g.nodes[i].name);
 check(gn.length===104&&new Set(gn).size===104&&gn.every(n=>names.includes(n)),'joint names');
 const chunks=[out.b];let size=out.b.length;
 const push=b=>{const pad=(-size)&3;if(pad){chunks.push(new Uint8Array(pad));size+=pad}const off=size;chunks.push(b);size+=b.length;return off};
 const addJoints=a=>{const raw=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),off=push(raw),view=j.bufferViews.push({buffer:0,byteOffset:off,byteLength:raw.length})-1;return j.accessors.push({bufferView:view,componentType:5123,count:a.length/4,type:'VEC4'})-1};
 const offsets=Object.fromEntries(['bufferViews','accessors','images','samplers','textures','materials'].map(k=>{j[k]??=[];return[k,j[k].length]})),start=push(shoe.b);
 for(const v of clone(g.bufferViews)){check(!v.buffer,'buffer');v.byteOffset=start+(v.byteOffset||0);j.bufferViews.push(v)}
 for(const a of clone(g.accessors)){walk(a,'bufferView',i=>i+offsets.bufferViews);j.accessors.push(a)}
 for(const a of clone(g.images??[])){a.bufferView+=offsets.bufferViews;j.images.push(a)}j.samplers.push(...clone(g.samplers??[]));
 for(const t of clone(g.textures??[])){t.source+=offsets.images;if(t.sampler!==undefined)t.sampler+=offsets.samplers;j.textures.push(t)}
 for(const m of clone(g.materials)){walk(m,'index',i=>i+offsets.textures);check((m.alphaMode??'OPAQUE')==='OPAQUE','opaque material');j.materials.push(m)}
 const gm=clone(g.meshes[0]),w=weights(inputs.axes);gm.weights=gm.extras.targetNames.map(n=>w[n]??0);
 for(const [i,p] of gm.primitives.entries()){
  const orig=g.meshes[0].primitives[i];
  for(const a of [p.attributes,...p.targets])for(const k of Object.keys(a))a[k]+=offsets.accessors;
  p.indices+=offsets.accessors;p.material+=offsets.materials;
  p.attributes.JOINTS_0=addJoints(Uint16Array.from(dense(shoe,orig.attributes.JOINTS_0),x=>names.indexOf(gn[x])));
 }
 const mesh=j.meshes.push(gm)-1;j.nodes.push({name:'Ready_footwear',mesh,skin:0});j.scenes[j.scene].nodes.push(j.nodes.length-1);
 const len=(size+3)&~3;j.buffers[0].byteLength=len;const raw=new TextEncoder().encode(JSON.stringify(j)),n=(raw.length+3)&~3,result=new Uint8Array(28+n+len),d=new DataView(result.buffer);
 [0x46546c67,2,result.length,n,0x4e4f534a].forEach((v,i)=>d.setUint32(i*4,v,true));result.fill(32,20,20+n);result.set(raw,20);d.setUint32(20+n,len,true);d.setUint32(24+n,0x004e4942,true);let at=28+n;for(const b of chunks){result.set(b,at);at+=b.length}return result;
}
