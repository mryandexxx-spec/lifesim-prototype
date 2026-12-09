/**
 * Focused reproduction in a complete checked-out candidate with npm ci:
 *   node --test tests/modern-stove-contact.test.js
 * Loads both exact GLBs; no runtime/fixture mutation or browser is needed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Mat4,Quat,Vec3} from 'playcanvas';
import {furnitureTriangles,topAt} from '../scripts/furniture-support-geometry.mjs';
import {meshyFurnitureFit,meshyFurnitureSpec,meshyFurnitureThumbnailUrl} from '../src/meshy-furniture-policy.js';
import {COPPER_COOKWARE} from '../src/a5-kitchen-motion.mjs';
import {measureModernStoveContact,MODERN_STOVE_CONTACT_LIMITS} from './modern-stove-contact-geometry.mjs';

const source=furnitureTriangles('stove.modern');
const fit=meshyFurnitureFit('stove.modern');
const stove=source.triangles.map(f=>f.map(p=>[p.x,p.y,p.z]));
const spec=COPPER_COOKWARE.pot;
const bytes=readFileSync(new URL('../'+spec.url.replace(/^\.\//,''),import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'),'f8886e25bce9406dcc2d1144fde9453fca5c324e105f4d2d5533383ca17c1065');
assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
const jsonLength=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+jsonLength)),bin=28+jsonLength;
assert.deepEqual(doc.nodes,[{mesh:0,name:'pot'}]);assert.equal(doc.meshes.length,1);assert.equal(doc.meshes[0].primitives.length,1);
function accessor(index){
 const a=doc.accessors[index],v=doc.bufferViews[a.bufferView];
 const width={5123:2,5126:4}[a.componentType],components={SCALAR:1,VEC3:3}[a.type];
 assert.ok(width&&components&&!a.sparse&&!a.normalized,'exact supported source accessor');
 return Array.from({length:a.count},(_,i)=>Array.from({length:components},(_,k)=>{
  const at=bin+(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||width*components)+k*width;
  return a.componentType===5126?bytes.readFloatLE(at):bytes.readUInt16LE(at);
 }));
}
const primitive=doc.meshes[0].primitives[0],raw=accessor(primitive.attributes.POSITION),indices=accessor(primitive.indices).flat();
assert.equal(raw.length,328);assert.equal(indices.length,684);assert.equal(primitive.mode??4,4);
const potMatrix=new Mat4().setTRS(new Vec3(...spec.center),new Quat().setFromEulerAngles(0,90,0),new Vec3(...spec.scale));
const positions=raw.map(p=>potMatrix.transformPoint(new Vec3(...p)));
const pot=[];for(let i=0;i<indices.length;i+=3)pot.push(indices.slice(i,i+3).map(k=>{const p=positions[k];return [p.x,p.y,p.z];}));
const move=(faces,matrix)=>faces.map(f=>f.map(p=>{const q=matrix.transformPoint(new Vec3(...p));return [q.x,q.y,q.z];}));
const atHeight=height=>stove.map(f=>f.map(([x,y,z])=>[x,y*height/fit.footprint.height,z]));
const result=measureModernStoveContact(stove,pot,spec.center);

test('modern preserves source proportions in the exact authored asset and unchanged cookware',()=>{
 assert.equal(source.assetPath,'assets/furniture/meshy-room-v2/stove.modern.b2-proportions-f6ce72bd.glb');
 assert.equal(source.assetSHA256,'f6ce72bdcca97c7187b073ec49c38b22f2ae1c4965968adb90315ea18d858b59');
 const modern=meshyFurnitureSpec('stove.modern');
 assert.equal(modern.height,.987191409816742);
 assert.equal(modern.authoredSpace,'instance-local');
 assert.equal(modern.bytes,302048);
 const thumbnail=meshyFurnitureThumbnailUrl('stove.modern');
 assert.equal(thumbnail,'./assets/furniture/meshy-room-v2/thumbnails/stove.modern.b2-proportions-23838b5e.png');
 const thumb=readFileSync(new URL('../'+thumbnail.replace(/^\.\//,''),import.meta.url));
 assert.equal(createHash('sha256').update(thumb).digest('hex'),modern.thumbnailSha256);
 assert.equal(modern.thumbnailSha256,'23838b5ebd78a3bf8912542dae624b4582ad99137e9a7635103c4dd85b03a799');
 assert.equal(thumb.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(thumb.readUInt32BE(16),384);assert.equal(thumb.readUInt32BE(20),384);
 assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
 assert.deepEqual(fit.footprint,{width:.6529600844383239,depth:.8763840923309326,height:.987191409816742});
 assert.equal(fit.rotationX,0);assert.equal(fit.rotationY,0);
 assert.deepEqual(spec.center,[.256038538104774,.985,-.10038538609]);
 assert.deepEqual(spec.scale,[.60,.50,.60]);
 assert.equal(source.triangles.length,2794);assert.equal(pot.length,228);
});

test('authored body keeps original mesh, materials, UVs and BIN bytes with only a uniform node fit',()=>{
 const load=file=>{const b=readFileSync(new URL('../assets/furniture/meshy-room-v2/'+file,import.meta.url));
  const size=b.readUInt32LE(12);return {bytes:b,doc:JSON.parse(b.toString('utf8',20,20+size)),bin:b.subarray(28+size)};};
 const original=load('kitchen_stove.glb'),authored=load('stove.modern.b2-proportions-f6ce72bd.glb');
 assert.equal(createHash('sha256').update(original.bytes).digest('hex'),'c50e1b125b3a6c44bc1b4466ba8194324ce401e1ec7fc007960a65314973477c');
 assert.deepEqual(authored.bin.subarray(0,original.bin.length),original.bin);
 assert.deepEqual(authored.doc.meshes[0],original.doc.meshes[0]);
 assert.deepEqual(authored.doc.accessors.slice(0,original.doc.accessors.length),original.doc.accessors);
 assert.deepEqual(authored.doc.bufferViews.slice(0,original.doc.bufferViews.length),original.doc.bufferViews);
 assert.deepEqual(authored.doc.materials[0],original.doc.materials[0]);
 assert.deepEqual(authored.doc.images,original.doc.images);assert.deepEqual(authored.doc.textures,original.doc.textures);
 assert.deepEqual(authored.doc.nodes[0].scale,[.944,.944,.944]);
 assert.deepEqual(authored.doc.nodes[0].rotation,[0,1,0,0]);
 assert.equal(authored.doc.meshes.length,2);assert.equal(authored.doc.nodes.length,5);
 const feet=authored.doc.nodes.slice(1);assert.equal(feet.length,4);
 for(const foot of feet){assert.equal(foot.mesh,1);assert.ok(Math.abs(foot.translation[1]-foot.scale[1]/2)<1e-10);}
});

test('actual whole pot and stove clear each other and surround the axis with near supports',()=>{
 assert.equal(result.ok,true,JSON.stringify(result));
 assert.equal(result.crossings.total,0);assert.equal(result.ordering.penetrating,0);
 assert.ok(result.ordering.pairs>1000&&result.ordering.vertices>4000,'whole actual geometry was compared');
 assert.equal(result.support.bottomTriangles,8);
 assert.ok(result.support.minGap>=-MODERN_STOVE_CONTACT_LIMITS.numericalClearance);
 assert.ok(result.support.nearCount>=3&&result.support.maxNearGap<=.001);
 assert.equal(result.support.axisInside,true);assert.equal(result.support.distributed,true);
 assert.ok(result.support.coverage>.30,'measured contacts are distributed across the real bottom');
 assert.ok(result.support.maxGap>.015,'burner recesses must not demand full-area flat support');
 // Independent existing vertical-ray helper checks each reported support.
 for(const p of result.support.points){
  const actual=topAt(source.triangles,p.x,p.z);
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-p.y)<2e-7);
  assert.ok(Math.abs((result.support.bottomY-actual)-p.gap)<2e-7);
 }
});

test('old and slightly raised furniture heights are real penetration negative controls at every cardinal yaw',()=>{
 for(const yaw of [0,90,180,270]){
  const transform=new Mat4().setTRS(new Vec3(11.3,0,1.5),new Quat().setFromEulerAngles(0,yaw,0),new Vec3(1,1,1));
  const center=transform.transformPoint(new Vec3(...spec.center));
  const visiblePot=move(pot,transform);
  const pass=measureModernStoveContact(move(stove,transform),visiblePot,center);
  assert.equal(pass.ok,true,JSON.stringify({yaw,pass}));
  assert.equal(pass.crossings.total,0);assert.equal(pass.support.axisInside,true);
  for(const height of [1.17,.9900]){
   const bad=measureModernStoveContact(move(atHeight(height),transform),visiblePot,center);
   assert.equal(bad.ok,false,JSON.stringify({yaw,height,bad}));
   assert.ok(bad.crossings.total>0,'actual surfaces must cross '+yaw+' '+height);
   assert.ok(bad.ordering.penetrating>0,'actual ordering must reject '+yaw+' '+height);
  }
 }
});

test('isolated contact and an offset axis cannot masquerade as distributed support',()=>{
 // Keep genuine near contacts, but put the whole source into a tiny patch.
 // Cap its other burner peaks below the bottom to isolate distribution from
 // penetration; the previous test already exercises real penetrating meshes.
 const tiny=stove.map(f=>f.map(([x,y,z])=>[spec.center[0]+(x-spec.center[0])*.08,
  Math.min(y,spec.center[1]-.0001),spec.center[2]+(z-spec.center[2])*.08]));
 const isolated=measureModernStoveContact(tiny,pot,spec.center);
 assert.equal(isolated.ok,false,JSON.stringify(isolated));
 assert.equal(isolated.crossings.total,0);
 assert.equal(isolated.ordering.penetrating,0);assert.equal(isolated.support.axisInside,true);
 assert.ok(isolated.support.nearCount>=3,'negative control still has real close contact points');
 assert.equal(isolated.support.distributed,false);assert.ok(isolated.support.coverage<.10);
 assert.ok(isolated.reasons.includes('support-not-distributed'));
 const shifted=measureModernStoveContact(stove,pot,[spec.center[0]-.13,spec.center[1],spec.center[2]+.02]);
 assert.equal(shifted.ok,false,JSON.stringify(shifted));
 assert.ok(shifted.reasons.includes('pot-axis-outside-support'));
});

test('missing, partial and nonfinite actual geometry fail closed without throwing',()=>{
 for(const [a,b,c] of [[null,pot,spec.center],[[],pot,spec.center],[stove,null,spec.center],
  [stove,pot.slice(1),spec.center],[stove.slice(1),pot,spec.center],[stove,pot,null],
  [stove,pot,[spec.center[0],NaN,spec.center[2]]],[stove,pot,[0,0]],
  [stove,pot,[spec.center[0],spec.center[1]+.01,spec.center[2]]]]){
  const invalid=measureModernStoveContact(a,b,c);assert.equal(invalid.ok,false);assert.ok(invalid.reasons.length);
 }
 for(const value of [NaN,Infinity,-Infinity,'0',undefined]){
  const malformed=structuredClone(stove);malformed[0][0][0]=value;
  const invalid=measureModernStoveContact(malformed,pot,spec.center);
  assert.equal(invalid.ok,false);assert.equal(invalid.validInput,false);
 }
 for(const mutate of [a=>{delete a[0];},a=>{delete a[0][0];},a=>{delete a[0][0][0];},
  a=>{a[0]=null;},a=>{a[0][0]=null;}]){
  const malformed=structuredClone(stove);mutate(malformed);
  const invalid=measureModernStoveContact(malformed,pot,spec.center);
  assert.equal(invalid.ok,false);assert.equal(invalid.validInput,false);
 }
 const degenerate=stove.map(()=>[[0,0,0],[0,0,0],[0,0,0]]);
 assert.equal(measureModernStoveContact(degenerate,pot,spec.center).ok,false);
});
