import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {meshyFurnitureSpec,meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureThumbnailUrl} from '../src/meshy-furniture-policy.js';
import {furnitureTriangles,topAt} from '../scripts/furniture-support-geometry.mjs';
import {dirtyDishVisualPlan} from '../src/dirty-dishes-visual.js';
import {WASH_WORKSPACE as P,washProfileForSku,washProfileForSpec} from '../src/wash-workspace.mjs';
import {FURNITURE_CATALOG} from '../src/furniture-catalog.js';
import {MARKET_OFFERS} from '../src/furniture-shop.js';
const sku='sink.farm',asset='sink.farm.q-a1-72ded944.glb',thumb='sink.farm.q-a1-72ded944.png';
const sha='72ded944669c15f70a64624b0820805766f4a0e83f08fe03e9660d426478aae8',thumbnailSha='bee87ee8c4efa0dabb785c7cb13d3ba29b2563f42d46d8d30a53bfa9df58e760';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const digest=b=>createHash('sha256').update(b).digest('hex');
test('B2.4 real farm SKU retains price, prefab, exact asset and native thumbnail',()=>{
 const s=meshyFurnitureSpec(sku),fit=meshyFurnitureFit(sku),product=MARKET_OFFERS.find(i=>i.itemId===sku);
 assert.equal(product.price,250);assert.equal(product.prefabId,'sink');
 assert.ok(FURNITURE_CATALOG.sink);
 assert.equal(s.assetFile,asset);assert.equal(s.sha256,sha);assert.equal(s.bytes,35132);
 assert.equal(s.thumbnailFile,thumb);assert.equal(s.thumbnailSha256,thumbnailSha);
 assert.equal(s.authoredSpace,'instance-local');assert.equal(s.boundsSpace,'scene');
 assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
 assert.equal(fit.rotationX,0);assert.equal(fit.rotationY,0);
 const folder='assets/furniture/meshy-room-v2/',raw=read(folder+asset),png=read(folder+'thumbnails/'+thumb);
 assert.equal(meshyFurnitureUrl(sku),'./'+folder+asset);
 assert.equal(meshyFurnitureThumbnailUrl(sku),'./'+folder+'thumbnails/'+thumb);
 assert.equal(raw.length,35132);assert.equal(digest(raw),sha);assert.equal(png.length,4058);assert.equal(digest(png),thumbnailSha);
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(png.readUInt32BE(16),300);assert.equal(png.readUInt32BE(20),225);
 const j=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)));
 assert.equal(j.meshes[0].primitives.length,5);assert.equal(j.materials.length,5);
 assert.equal(j.meshes[0].primitives.reduce((n,p)=>n+j.accessors[p.attributes.POSITION].count,0),1332);
 assert.ok(!j.skins&&!j.animations&&!j.images&&!j.textures);
 assert.equal(washProfileForSku(sku),P);assert.equal(washProfileForSku('sink.steel'),null);
 assert.equal(washProfileForSpec({...s,sha256:'f'.repeat(64)}),null);
 const notice=read(folder+'sink.farm.q-a1-72ded944.NOTICE.txt').toString('utf8');
 assert.ok(notice.includes('Quaternius')&&notice.includes('CC0 1.0 Universal')&&notice.includes(sha));
 assert.ok(read('.github/workflows/pages.yml').toString('utf8').includes(folder+'sink.farm.q-a1-72ded944.NOTICE.txt'));
 assert.ok(read('sw.js').toString('utf8').includes(folder+asset));
});
test('B2.4 actual derived geometry supports every existing stack and leaves complete basin workspace open',()=>{
 const scene=furnitureTriangles(sku);assert.equal(scene.assetSHA256,sha);assert.equal(scene.triangles.length,444);
 const plan=dirtyDishVisualPlan({dirtyDishes:32},{furniture:{instances:[{instanceId:'farm',prefabId:'sink',itemDefinitionId:sku,x:0,z:0,yaw:0,location:'home'}]}});
 assert.equal(plan.visible.length,32);assert.equal(plan.unplaced,0);
 let stackRays=0,workRays=0;
 for(const p of plan.visible.filter(p=>p.height===0))
  for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
   const dx=i*.025,dz=j*.025;if(Math.hypot(dx,dz)>.125+1e-8)continue;
   const y=topAt(scene.triangles,p.x+dx,p.z+dz);
   assert.ok(Number.isFinite(y)&&Math.abs(p.y-.0125-y)<=.002,JSON.stringify({p,dx,dz,y}));stackRays++;
  }
 for(let step=0;step<=Math.round((P.center[2]-P.centerZMin)/P.centerStep);step++){
  const z=Math.round((P.center[2]-step*P.centerStep)*100)/100;
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
   const dx=i*.01,dz=j*.01;if(Math.hypot(dx,dz)>.125)continue;
   const y=topAt(scene.triangles,P.center[0]+dx,z+dz);
   assert.ok(Number.isFinite(y)&&Math.abs(y-.86)<1e-5);workRays++;
  }
 }
 assert.equal(stackRays,324);assert.equal(workRays,1956);
});
