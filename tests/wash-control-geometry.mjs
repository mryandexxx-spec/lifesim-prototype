// Real triangles of the disposable control, not the declared bounds alone.
import assert from 'node:assert/strict';
import {writeFileSync,readFileSync} from 'node:fs';
import {furnitureTriangles,topAt} from '../scripts/furniture-support-geometry.mjs';
import {dirtyDishVisualPlan} from '../src/dirty-dishes-visual.js';
import {meshyFurnitureSpec,meshyFurnitureFit} from '../src/meshy-furniture-policy.js';
import {WASH_WORKSPACE as P,washProfileForSku} from '../src/wash-workspace.mjs';
const sku='sink.qa.control',receipt=JSON.parse(readFileSync('../evidence/wash-control-data.json','utf8')),scene=furnitureTriangles(sku),spec=meshyFurnitureSpec(sku);
assert.equal(scene.assetSHA256,receipt.spec.sha256);assert.equal(scene.triangles.length,receipt.triangles);
assert.equal(washProfileForSku(sku),P);
const fit=meshyFurnitureFit(sku);assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
assert.equal(fit.rotationX,0);assert.equal(fit.rotationY,0);
const plan=dirtyDishVisualPlan({dirtyDishes:32},{furniture:{instances:[{instanceId:'control',prefabId:'sink',itemDefinitionId:sku,x:0,z:0,yaw:0,location:'home'}]}});
assert.equal(plan.visible.length,32);assert.equal(plan.unplaced,0);
let stackRays=0,workRays=0,maxGap=0;
for(const p of plan.visible.filter(p=>p.height===0)){
 for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
  const dx=i*.025,dz=j*.025;if(Math.hypot(dx,dz)>.125+1e-8)continue;
  const y=topAt(scene.triangles,p.x+dx,p.z+dz),gap=Math.abs(p.y-.0125-y);
  assert.ok(Number.isFinite(y)&&gap<=.002,JSON.stringify({p,dx,dz,y,gap}));
  maxGap=Math.max(maxGap,gap);stackRays++;
 }
}
// Measure the entire allowed depth range, not only the nominal disk.
// Vertical motion above the rim is clear because the ray top remains .86.
for(let step=0;step<=Math.round((P.center[2]-P.centerZMin)/P.centerStep);step++){
 const z=Math.round((P.center[2]-step*P.centerStep)*100)/100;
 for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
  const dx=i*.01,dz=j*.01;if(Math.hypot(dx,dz)>.125)continue;
  const y=topAt(scene.triangles,P.center[0]+dx,z+dz);
  assert.ok(Number.isFinite(y)&&Math.abs(y-.86)<1e-5,'actual recessed working disk');
  workRays++;
 }
}
assert.equal(stackRays,324);assert.equal(workRays,4*489);
const report={sku,sha:scene.assetSHA256,triangles:scene.triangles.length,stackRays,workRays,maxGap,scope:'recessed control GLB + actual fixed plate support; no full skin collision claim'};
writeFileSync('../evidence/wash-control-geometry.json',JSON.stringify(report,null,2));
console.log('WASH_CONTROL_GEOMETRY_PASS',JSON.stringify(report));
