/** Measure the original canonical composer; no browser, assets or production edits. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const dir=process.argv[2];
const {configure,weights,parseGlb}=await import(pathToFileURL(join(dir,'configure-avatar.mjs')).href);
assert.equal(typeof configure,'function');assert.equal(typeof weights,'function');
assert.equal(typeof parseGlb,'function');
// Match the original body-worker input contract exactly.
const raw=n=>parseGlb(new Uint8Array(readFileSync(join(dir,'i2',n))));
const json=n=>JSON.parse(readFileSync(join(dir,'i2',n),'utf8'));
const rig=json('rig.json');
const digest=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
function parse(bytes){
 const b=Buffer.from(bytes instanceof ArrayBuffer?new Uint8Array(bytes):bytes);
 assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 const size=b.readUInt32LE(12);assert.equal(b.readUInt32LE(16),0x4e4f534a);
 const j=JSON.parse(b.subarray(20,20+size).toString('utf8'));const off=20+size;
 assert.equal(b.readUInt32LE(off+4),0x004e4942);
 return {j,bin:b.subarray(off+8,off+8+b.readUInt32LE(off))};
}
const comps={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const sizes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
function read(b,o,t){
 switch(t){case 5120:return b.readInt8(o);case 5121:return b.readUInt8(o);case 5122:return b.readInt16LE(o);case 5123:return b.readUInt16LE(o);case 5125:return b.readUInt32LE(o);case 5126:return b.readFloatLE(o);default:throw Error('component '+t)}
}
function decode(g,id){
 const a=g.j.accessors[id],n=comps[a.type],s=sizes[a.componentType];assert.ok(n&&s);
 const out=new Float64Array(a.count*n);
 if(a.bufferView!==undefined){
  const v=g.j.bufferViews[a.bufferView];assert.equal(v.buffer,0);
  const start=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||n*s;
  for(let i=0;i<a.count;i++)for(let k=0;k<n;k++)out[i*n+k]=read(g.bin,start+i*stride+k*s,a.componentType);
 }
 if(a.sparse){
  const p=a.sparse,ix=p.indices,val=p.values,iv=g.j.bufferViews[ix.bufferView],vv=g.j.bufferViews[val.bufferView];
  const io=(iv.byteOffset||0)+(ix.byteOffset||0),vo=(vv.byteOffset||0)+(val.byteOffset||0);
  for(let i=0;i<p.count;i++){
   const index=read(g.bin,io+i*sizes[ix.componentType],ix.componentType);assert.ok(index>=0&&index<a.count);
   for(let k=0;k<n;k++)out[index*n+k]=read(g.bin,vo+(i*n+k)*s,a.componentType);
  }
 }
 assert.ok(out.every(Number.isFinite),'nonfinite accessor '+id);return out;
}
function inspect(g){
 const {j}=g,meshes=[];
 for(let mi=0;mi<j.meshes.length;mi++){
  const m=j.meshes[mi],names=m.extras?.targetNames||[];
  for(let pi=0;pi<m.primitives.length;pi++){
   const p=m.primitives[pi],pos=decode(g,p.attributes.POSITION),effective=pos.slice();
   const targets=(p.targets||[]).map((t,i)=>{
    const name=names[i]??String(i),a=t.POSITION===undefined?null:decode(g,t.POSITION);
    const weight=mi===1?(m.weights?.[i]??0):name==='body_baked'?1:({jaw_pos:.5,eyes_neg:.65,smile:.4,neck_pos:.3}[name]??0);
    assert.ok(Number.isFinite(weight));
    if(a){assert.equal(a.length,pos.length);if(weight!==0)for(let k=0;k<a.length;k++)effective[k]+=a[k]*weight}
    return {name,weight,count:a?.length/3||0,sparse:t.POSITION===undefined?null:j.accessors[t.POSITION].sparse?.count??null,hash:a?digest(a):null,normal:t.NORMAL!==undefined};
   });
   const attributes={};for(const [k,id] of Object.entries(p.attributes)){
    const a=j.accessors[id];attributes[k]={count:a.count,type:a.type,component:a.componentType};
    if(k!=='POSITION'&&k!=='NORMAL'&&k!=='TANGENT')attributes[k].hash=digest(decode(g,id));
   }
   meshes.push({id:mi+':'+pi,name:m.name||'',material:j.materials?.[p.material]?.name||'',vertices:pos.length/3,indices:p.indices===undefined?null:digest(decode(g,p.indices)),attributes,targets,declaredWeights:m.weights??null,extraKeys:Object.keys(m.extras||{}),position:effective});
  }
 }
 const skin=JSON.stringify((j.skins||[]).map(s=>({joints:s.joints,skeleton:s.skeleton,bind:s.inverseBindMatrices===undefined?null:digest(decode(g,s.inverseBindMatrices)),nodes:s.joints.map(i=>{const n=j.nodes[i];return [n.name,n.translation,n.rotation,n.scale,n.matrix,n.children]})})));
 const jointNodes=j.skins.flatMap(s=>s.joints.map(i=>j.nodes[i]));
 const rigLayoutHash=createHash('sha256').update(JSON.stringify(jointNodes.map(n=>[n.name,n.rotation,n.scale,n.children]))).digest('hex');
 const translations=Float64Array.from(jointNodes.flatMap(n=>n.translation??[0,0,0]));
 return {meshes,skinHash:createHash('sha256').update(skin).digest('hex'),rigLayoutHash,translations};
}
function difference(a,b){
 assert.equal(a.length,b.length);let max=0,sum=0;
 for(let i=0;i<a.length;i+=3){const d=Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2]);max=Math.max(max,d);sum+=d*d}
 return {max,rms:Math.sqrt(sum/(a.length/3))};
}
const samples=[[0,0,0],[-1,0,0],[1,0,0],[.5,0,0],[0,1,0],[0,0,1],[.35,-.4,.65]];
const signature=m=>JSON.stringify([m.id,m.vertices,m.indices,m.attributes,m.targets.map(t=>[t.name,t.count,t.normal])]);
for(const sex of ['male','female']){
 const body=raw(sex+'-d1.glb'),lattice=raw(sex+'-c.glb');
 for(const outfit of sex==='male'?['male_casualsuit02','male_worksuit01']:['female_casualsuit02','female_sportsuit01']){
  const garment=raw(outfit+'-opaque.glb'),coverage=json(outfit+'-coverage.json'),results=[];
  for(const axes of samples){
   const t=performance.now(),bytes=configure({body,lattice,garment,coverage,rig,sex,axes}),ms=performance.now()-t;
   const g=parse(bytes),summary=inspect(g);
   assert.equal(g.j.skins.length,1);assert.equal(g.j.skins[0].joints.length,104);
   assert.equal(g.j.meshes.length,2);const gm=g.j.meshes[1],w=weights(axes);
   assert.equal(gm.weights.length,26);assert.ok(gm.extras.targetNames.every((n,i)=>Math.abs(gm.weights[i]-(w[n]||0))<1e-10));
   results.push({axes,ms,bytes:bytes.byteLength??bytes.length,summary});
   console.log('MORPH_R1_SAMPLE',JSON.stringify({sex,outfit,axes,ms,bytes:bytes.byteLength??bytes.length,skinHash:summary.skinHash,meshes:summary.meshes.map(({position,...m})=>({...m,positionHash:digest(position)}))}));
  }
  const base=results[0].summary,positive=results[2].summary,half=results[3].summary;
  const comparisons=results.slice(1).map(r=>({axes:r.axes,skinSame:r.summary.skinHash===base.skinHash,rigLayoutSame:r.summary.rigLayoutHash===base.rigLayoutHash,jointTranslationDifference:difference(base.translations,r.summary.translations),meshes:r.summary.meshes.map(m=>{const b=base.meshes.find(x=>x.id===m.id);return {id:m.id,topologyAndStaticStreamsSame:!!b&&signature(m)===signature(b),effectivePreSkinDifference:b&&b.position.length===m.position.length?difference(b.position,m.position):null}})}));
  const interpolation=half.meshes.map(m=>{
   const a=base.meshes.find(x=>x.id===m.id),b=positive.meshes.find(x=>x.id===m.id);
   if(!a||!b||a.position.length!==m.position.length||b.position.length!==m.position.length)return {id:m.id,comparable:false};
   return {id:m.id,comparable:true,neutralToHalfPositiveAxis0Error:difference(m.position,a.position.map((v,i)=>(v+b.position[i])/2))};
  });
  // Body uses body_baked=1 and existing fixed face weights; garment uses
  // canonical mesh weights. This is pre-skin geometry, not animated output.
  // Normals, bind-pose update, attachments, rendering and device remain unqualified.
  console.log('MORPH_R1_COMPARISON',JSON.stringify({sex,outfit,comparisons,interpolation,composerMs:results.map(r=>r.ms)}));
 }
}
console.log('MORPH_R1_PROBE_COMPLETE',{recipes:28,qualification:'CPU source/geometry only'});
