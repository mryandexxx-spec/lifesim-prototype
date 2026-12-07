import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {furnitureTriangles,topAt} from '../scripts/furniture-support-geometry.mjs';
import {meshyFurnitureSpec,meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureThumbnailUrl} from '../src/meshy-furniture-policy.js';
import {WASH_WORKSPACE as P,washProfileForSku,washProfileForSpec} from '../src/wash-workspace.mjs';
import {dirtyDishVisualPlan} from '../src/dirty-dishes-visual.js';
import {MARKET_OFFERS} from '../src/furniture-shop.js';
const sku='sink.steel',digest=b=>createHash('sha256').update(b).digest('hex'),read=p=>readFileSync(new URL('../'+p,import.meta.url));
const s=meshyFurnitureSpec(sku),fit=meshyFurnitureFit(sku),asset=furnitureTriangles(sku);
assert.equal(MARKET_OFFERS.find(i=>i.itemId===sku).price,310);
assert.equal(s.sha256,'2348a4ee9a11007dca5cced777c45a8c1565609e34082edbbbc0100e8cd08694');assert.equal(s.assetFile,'sink.steel.q-s1-2348a4ee.glb');assert.equal(s.bytes,35168);
assert.equal(asset.assetSHA256,s.sha256);assert.equal(asset.triangles.length,444);
assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
assert.equal(fit.rotationY,0);assert.equal(digest(read(meshyFurnitureUrl(sku).slice(2))),s.sha256);
assert.equal(digest(read(meshyFurnitureThumbnailUrl(sku).slice(2))),s.thumbnailSha256);
assert.equal(washProfileForSku(sku),P);assert.equal(washProfileForSku('sink.farm'),P);
assert.equal(washProfileForSpec({...s,sha256:'1c746df92945965314c16f68c255a561890cfc24f191185074aab2a9436d8968'}),null);
const plan=dirtyDishVisualPlan({dirtyDishes:32},{furniture:{instances:[{instanceId:'steel',prefabId:'sink',itemDefinitionId:sku,x:0,z:0,yaw:0,location:'home'}]}});
assert.equal(plan.visible.length,32);assert.equal(plan.unplaced,0);
let supports=0,basin=0;
for(const p of plan.visible.filter(p=>p.height===0))for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){const dx=i*.025,dz=j*.025;if(Math.hypot(dx,dz)>.125+1e-8)continue;assert.ok(Math.abs(topAt(asset.triangles,p.x+dx,p.z+dz)-(p.y-.0125))<=.002);supports++}
for(let step=0;step<=Math.round((P.center[2]-P.centerZMin)/P.centerStep);step++){const z=Math.round((P.center[2]-step*P.centerStep)*100)/100;for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){if(Math.hypot(i*.01,j*.01)>.125)continue;assert.ok(Math.abs(topAt(asset.triangles,i*.01,z+j*.01)-.86)<1e-5);basin++}}
assert.equal(supports,324);assert.equal(basin,1956);
console.log('B25_EXACT_GEOMETRY_PASS',JSON.stringify({sha:s.sha256,supports,basin,triangles:asset.triangles.length}));
