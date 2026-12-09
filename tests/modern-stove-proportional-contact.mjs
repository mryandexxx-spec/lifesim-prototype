/** Exact authored GLB qualification for the bounded proportional asset preview. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {Mat4,Quat,Vec3} from 'playcanvas';
import {COPPER_COOKWARE} from '../src/a5-kitchen-motion.mjs';
import {measureModernStoveContact,MODERN_STOVE_CONTACT_LIMITS} from './modern-stove-contact-geometry.mjs';

const root=resolve(import.meta.dirname,'..');
const manifestPath=resolve(root,process.argv[2]||'assets/furniture/meshy-room-v2/stove-modern-proportions-manifest.json');
const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
const assetPath=resolve(dirname(manifestPath),manifest.assetFile);
const bytes=readFileSync(assetPath);
assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.sha256);
assert.equal(bytes.length,manifest.bytes);
assert.equal(manifest.sourceSha256,'c50e1b125b3a6c44bc1b4466ba8194324ce401e1ec7fc007960a65314973477c');
assert.equal(MODERN_STOVE_CONTACT_LIMITS.stoveTriangles,2794);
assert.equal(MODERN_STOVE_CONTACT_LIMITS.minimumSupportCoverage,.10);
assert.equal(MODERN_STOVE_CONTACT_LIMITS.nearGap,.001);

function triangles(b,rootMatrix=new Mat4()){
 assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 const length=b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,20+length)),binary=28+length;
 const accessor=index=>{
  const a=doc.accessors[index],v=doc.bufferViews[a.bufferView];
  const width={5121:1,5123:2,5125:4,5126:4}[a.componentType],components={SCALAR:1,VEC3:3}[a.type];
  assert.ok(width&&components&&!a.sparse&&!a.normalized,'supported static accessor');
  return Array.from({length:a.count},(_,i)=>Array.from({length:components},(_,c)=>{
   const offset=binary+(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||width*components)+c*width;
   return a.componentType===5126?b.readFloatLE(offset):a.componentType===5125?b.readUInt32LE(offset):a.componentType===5123?b.readUInt16LE(offset):b.readUInt8(offset);
  }));
 };
 const result=[],parts=[];
 const walk=(index,parent,ancestors=new Set())=>{
  assert.ok(!ancestors.has(index),'acyclic scene');const next=new Set(ancestors).add(index),node=doc.nodes[index];
  assert.equal(node.skin,undefined);
  const local=node.matrix?new Mat4().set(node.matrix):new Mat4().setTRS(new Vec3(...(node.translation||[0,0,0])),new Quat(...(node.rotation||[0,0,0,1])),new Vec3(...(node.scale||[1,1,1])));
  const matrix=new Mat4().mul2(parent,local);
  if(node.mesh!==undefined)for(const p of doc.meshes[node.mesh].primitives){
   assert.equal(p.mode??4,4);
   const points=accessor(p.attributes.POSITION).map(v=>matrix.transformPoint(new Vec3(...v)).toArray());
   const indices=p.indices===undefined?points.map((_,i)=>i):accessor(p.indices).flat();
   assert.equal(indices.length%3,0);
   for(let i=0;i<indices.length;i+=3)result.push(indices.slice(i,i+3).map(k=>points[k]));
   parts.push({name:node.name,vertices:points.length,triangles:indices.length/3,scale:matrix.getScale().toArray(),bounds:{min:[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))),max:[0,1,2].map(k=>Math.max(...points.map(p=>p[k])))}});
  }
  for(const child of node.children||[])walk(child,matrix,next);
 };
 for(const index of doc.scenes[doc.scene||0].nodes)walk(index,rootMatrix);
 assert.ok(result.length&&result.flat(2).every(Number.isFinite));
 return {triangles:result,parts};
}
const stove=triangles(bytes),spec=COPPER_COOKWARE.pot;
assert.equal(stove.triangles.length,2794);assert.equal(stove.parts.length,5);
const body=stove.parts.find(p=>p.name==='geometry_0');
assert.equal(body.triangles,2746);assert.ok(body.scale.every(v=>Math.abs(v-.944)<2e-6));
for(const foot of stove.parts.filter(p=>p!==body)){assert.equal(foot.triangles,12);assert.ok(Math.abs(foot.bounds.min[1])<2e-7);}
const potBytes=readFileSync(resolve(root,spec.url.replace(/^\.\//,'')));
assert.equal(createHash('sha256').update(potBytes).digest('hex'),'f8886e25bce9406dcc2d1144fde9453fca5c324e105f4d2d5533383ca17c1065');
const potMatrix=new Mat4().setTRS(new Vec3(...spec.center),new Quat().setFromEulerAngles(0,90,0),new Vec3(...spec.scale));
const pot=triangles(potBytes,potMatrix).triangles;
const move=(faces,m)=>faces.map(face=>face.map(point=>m.transformPoint(new Vec3(...point)).toArray()));
const checks=[];
for(const yaw of [0,90,180,270]){
 const world=new Mat4().setTRS(new Vec3(11.3,0,1.5),new Quat().setFromEulerAngles(0,yaw,0),new Vec3(1,1,1));
 const center=world.transformPoint(new Vec3(...spec.center)).toArray();
 const actual=measureModernStoveContact(move(stove.triangles,world),move(pot,world),center);
 assert.equal(actual.ok,true,JSON.stringify({yaw,actual}));
 assert.equal(actual.crossings.total,0);assert.equal(actual.ordering.penetrating,0);
 assert.ok(actual.support.coverage>.30,'preserve the existing targeted distributed-support requirement');
 assert.ok(actual.support.nearCount>=3&&actual.support.maxNearGap<=.001);
 const raised=stove.triangles.map(face=>face.map(([x,y,z])=>[x,y+.003,z]));
 const negative=measureModernStoveContact(move(raised,world),move(pot,world),center);
 assert.equal(negative.ok,false);assert.ok(negative.crossings.total>0&&negative.ordering.penetrating>0,'real raised geometry must intersect');
 checks.push({yaw,actual,raisedNegative:{ok:negative.ok,crossings:negative.crossings.total,penetrating:negative.ordering.penetrating}});
}
const receipt={status:'PASS',sourceHead:process.env.GITHUB_SHA||null,assetFile:manifest.assetFile,assetSha256:manifest.sha256,bytes:bytes.length,
 sourceSha256:manifest.sourceSha256,parts:stove.parts,checks,limits:MODERN_STOVE_CONTACT_LIMITS,
 scope:'Exact derived body and four feet, pinned PlayCanvas matrices, unchanged pot, all cardinal world rotations; not full gameplay/ART qualification.'};
const out=resolve(root,'../evidence');mkdirSync(out,{recursive:true});
writeFileSync(resolve(out,'modern-stove-proportional-contact.json'),JSON.stringify(receipt,null,2)+'\n');
console.log('MODERN_STOVE_PROPORTIONAL_CONTACT',JSON.stringify({status:receipt.status,assetSha256:receipt.assetSha256,triangles:stove.triangles.length,checks:checks.map(({yaw,actual})=>({yaw,crossings:actual.crossings.total,coverage:actual.support.coverage,maxNearGap:actual.support.maxNearGap}))}));
