import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {furnitureSupportModel,createFurnitureSupportModel,supportDescendants,supportResourceLocked,furnitureSupportPoses} from '../src/furniture-attachments.js';
import {FURNITURE_PLACEABLES} from '../src/furniture-placeables.js';
import {FURNITURE_SUPPORT_SURFACES} from '../src/furniture-support-surfaces.js';
import {restoreFurnitureWorld,newFurnitureWorld} from '../src/furniture-catalog.js';
import {proposeFurnitureMove} from '../src/furniture-layout.js';
import {newFurnitureShop,storeMarketItem,restoreMarketItem,sellMarketItem,buyMarketItem} from '../src/furniture-shop.js';
import {createFurnitureEditor} from '../src/furniture-editor.js';
import {furnitureTriangles,topAt,clippedBand} from '../scripts/furniture-support-geometry.mjs';
const dresser={instanceId:'shop-dresser-100',prefabId:'dresser',itemDefinitionId:'dresser.arch',purchasePriceCredits:340,x:8,z:0,yaw:0,location:'home'};
const lamp={instanceId:'shop-meshsmall-101',prefabId:'meshsmall',itemDefinitionId:'mesh.bedside_lamp',purchasePriceCredits:95,x:10,z:0,yaw:0,location:'home'};
const world=()=>({schema:1,revision:0,instances:[{...dresser},{...lamp}]});
const options={readySupportInstanceIds:[dresser.instanceId],ceilingY:2.9};
const pose=(x=0,z=0,yaw=0)=>({x:dresser.x+x,z,yaw,support:{version:1,parentInstanceId:dresser.instanceId,surfaceId:'top',x,z,yaw}});
function attached(){const r=proposeFurnitureMove(world(),lamp.instanceId,pose(),options);assert.ok(r.ok,JSON.stringify(r));return r.world;}
test('B1.5 attach: measured bottom, pure transforms and v1 exact roundtrip',()=>{
 const original=world(),snapshot=structuredClone(original),r=proposeFurnitureMove(original,lamp.instanceId,pose(),options);
 assert.ok(r.ok,JSON.stringify(r));assert.deepEqual(original,snapshot);
 assert.equal(furnitureSupportPoses(r.world).poses.get(lamp.instanceId).y,1.097499966621399);
 assert.deepEqual(restoreFurnitureWorld(JSON.parse(JSON.stringify(r.world))),r.world);
 assert.equal(r.world.instances[1].purchasePriceCredits,95);
});
test('B1.5 parent movement and all quarter turns preserve local relation',()=>{
 for(const yaw of [0,90,180,270]){
  const g=attached(),local=structuredClone(g.instances[1].support),moved=proposeFurnitureMove(g,dresser.instanceId,{x:7,z:2,yaw},options);
  assert.ok(moved.ok,JSON.stringify(moved));assert.deepEqual(moved.world.instances[1].support,local);
  assert.equal(moved.world.instances[1].x,7);assert.equal(moved.world.instances[1].z,2);assert.equal(moved.world.instances[1].yaw,yaw);
 }
});
test('B1.5 overlap, unknown surface, missing admission, ceiling and subtree reservation fail atomically',()=>{
 const original=world(),snapshot=structuredClone(original);
 for(const [p,o] of [[pose(),{}],[pose(),{...options,ceilingY:1.6}],[{...pose(),support:{...pose().support,surfaceId:'missing'}},options],
  [pose(),{...options,lockedInstanceIds:[dresser.instanceId]}]])assert.equal(proposeFurnitureMove(original,lamp.instanceId,p,o).ok,false);
 assert.deepEqual(original,snapshot);
 const g=attached();assert.equal(proposeFurnitureMove(g,dresser.instanceId,{x:7,z:2,yaw:90},{lockedInstanceIds:[lamp.instanceId]}).reason,'reserved');
 const peer={...lamp,instanceId:'shop-meshsmall-102',x:10,z:2};g.instances.push(peer);
 assert.equal(proposeFurnitureMove(g,peer.instanceId,pose(),options).ok,false);
});
test('B1.5 storage carries composition; sale credits only selected object',()=>{
 const g=attached(),shop=newFurnitureShop(),stored=storeMarketItem(g,shop,dresser.instanceId);
 assert.ok(stored.ok);assert.ok(stored.world.instances.every(i=>i.location==='storage'));assert.equal(stored.shop.credits,5000);
 const restored=restoreMarketItem(stored.world,shop,dresser.instanceId,{x:7,z:2,yaw:90},options);
 assert.ok(restored.ok,JSON.stringify(restored));assert.ok(restored.world.instances.every(i=>i.location==='home'));
 assert.equal(restored.world.instances[1].x,7);assert.equal(restored.world.instances[1].z,2);
 const sold=sellMarketItem(restored.world,shop,dresser.instanceId);assert.ok(sold.ok);
 assert.equal(sold.amount,238);assert.equal(sold.shop.credits,5238);assert.equal(sold.world.instances.length,1);
 const child=sold.world.instances[0];assert.equal(child.location,'storage');assert.equal(child.instanceId,lamp.instanceId);assert.equal(child.purchasePriceCredits,95);assert.equal(child.support,undefined);
 assert.equal(sellMarketItem(sold.world,sold.shop,dresser.instanceId).ok,false);
});
test('B1.5 detach, undo/redo and legacy root-v1 data',()=>{
 const g=attached(),editor=createFurnitureEditor(g,newFurnitureShop());
 const result=editor.commit(lamp.instanceId,{x:10,z:0,yaw:90},options);assert.ok(result.ok,result.reason);
 assert.equal(result.world.instances[1].support,undefined);assert.deepEqual(editor.undo().world.instances,g.instances);
 assert.equal(editor.redo().world.instances[1].support,undefined);assert.deepEqual(restoreFurnitureWorld(newFurnitureWorld()),newFurnitureWorld());
});
test('B1.5 corrupt relation stores only affected owned component without home reset',()=>{
 for(const patch of [{parentInstanceId:'missing-parent'},{version:2},{x:NaN},{surfaceId:'missing'}]){
  const g=attached();Object.assign(g.instances[1].support,patch);const r=restoreFurnitureWorld(g);
  assert.equal(r.instances.length,2);assert.deepEqual(r.instances[0],g.instances[0]);assert.equal(r.instances[1].location,'storage');
  assert.equal(r.instances[1].purchasePriceCredits,95);assert.equal(r.instances[1].support,undefined);
 }
});
test('B1.5 multilevel order, cycles and deep-child resource ownership',()=>{
 const box={min:[-.1,0,-.1],max:[.1,.2,.1]},cap={bottomY:0,contact:box,sections:[box]};
 const region={id:'top',planeY:.2,edgeInset:.001,maxHeight:3.4,region:[-.2,.2,-.2,.2],reserved:[]};
 const model=createFurnitureSupportModel({placeable:()=>cap,surfacesFor:()=>[region]});
 const rows=Array.from({length:12},(_,i)=>({instanceId:'nested-item-'+i,prefabId:'meshsmall',x:0,z:0,yaw:0,location:'home',
  ...(i?{support:{version:1,parentInstanceId:'nested-item-'+(i-1),surfaceId:'top',x:0,z:0,yaw:0}}:{})}));
 const g={instances:rows},ok=model.resolve(g);assert.ok(ok.ok,JSON.stringify(ok));assert.ok(Math.abs(ok.poses.get('nested-item-11').y-2.2)<1e-12);
 assert.equal(supportDescendants(g,'nested-item-0').size,12);assert.ok(supportResourceLocked(g,'nested-item-0',['nested-item-11']));
 rows[0].support={version:1,parentInstanceId:'nested-item-11',surfaceId:'top',x:0,z:0,yaw:0};
 assert.equal(model.resolve(g).ok,false);const recovered=model.resolve(g,{recover:true});
 assert.ok(recovered.ok);assert.equal(recovered.world.instances.length,12);assert.ok(recovered.world.instances.every(i=>i.location==='storage'&&!i.support));
});
for(const sku of ['diningtable.farm','diningtable.oval','dresser.arch'])test('B1.5 actual complete support region: '+sku,()=>{
 const mesh=furnitureTriangles(sku),s=FURNITURE_SUPPORT_SURFACES[sku][0];assert.equal(mesh.assetSHA256,s.assetSHA256);
 let rays=0,min=Infinity,max=-Infinity;
 for(const [x0,x1,z0,z1] of s.regions||[s.region]){
  const nx=Math.ceil((x1-x0)/.01),nz=Math.ceil((z1-z0)/.01);
  for(let ix=0;ix<=nx;ix++)for(let iz=0;iz<=nz;iz++){
   const y=topAt(mesh.triangles,x0+(x1-x0)*ix/nx,z0+(z1-z0)*iz/nz);
   assert.ok(Number.isFinite(y)&&y<=s.planeY+1e-6&&s.planeY-y<=s.supportTolerance,JSON.stringify({sku,y}));
   rays++;min=Math.min(min,y);max=Math.max(max,y);
  }
 }
 assert.ok(mesh.triangles.flat().every(p=>p.y<=s.planeY+1e-6),'no obstruction above admitted top');
 console.log('SUPPORT_REGION_PASS',JSON.stringify({sku,rays,min,max}));
});
test('B1.5 actual placeable contact and every clipped triangle band match pinned asset',()=>{
 for(const d of Object.values(FURNITURE_PLACEABLES)){
  const m=furnitureTriangles(d.sku);assert.equal(m.assetSHA256,d.assetSHA256);
  for(const band of d.sections){const actual=clippedBand(m.triangles,...band.range);
   for(let k=0;k<3;k++)assert.ok(actual.min[k]>=band.min[k]&&actual.max[k]<=band.max[k]);
  }
  const c=clippedBand(m.triangles,d.bottomY,d.bottomY+.01);
  for(const k of [0,2])assert.ok(c.min[k]>=d.contact.min[k]&&c.max[k]<=d.contact.max[k]);
  assert.ok(Object.isFrozen(d)&&Object.isFrozen(d.sections));
 }
 assert.doesNotMatch(readFileSync(new URL('../src/furniture-attachments.js',import.meta.url),'utf8'),/localStorage|document\.|window\.|from ['"]playcanvas/);
});
