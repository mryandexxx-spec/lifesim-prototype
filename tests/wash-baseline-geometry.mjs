// Read-only baseline using existing actual GLB geometry helper.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {furnitureTriangles,topAt} from '../scripts/furniture-support-geometry.mjs';
import {dirtyDishVisualPlan} from '../src/dirty-dishes-visual.js';
import {meshyFurnitureSpec,meshyFurnitureFit} from '../src/meshy-furniture-policy.js';
const sku='sink.farm',scene=furnitureTriangles(sku),spec=meshyFurnitureSpec(sku);
assert.equal(scene.assetSHA256,'9f8cce9851aeb28afaf69939bc1187b715fb61f5b5a5f94edc46e364bc3322fe');
assert.equal(scene.triangles.length,4283);
const plan=dirtyDishVisualPlan({dirtyDishes:32},{furniture:{instances:[{instanceId:'baseline',prefabId:'sink',itemDefinitionId:sku,x:0,z:0,yaw:0,location:'home'}]}});
assert.equal(plan.visible.length,32);
const stacks=plan.visible.filter(p=>p.height===0).map(p=>{
 const rows=[];
 for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
  const dx=i*.025,dz=j*.025;if(Math.hypot(dx,dz)>.125+1e-8)continue;
  const y=topAt(scene.triangles,p.x+dx,p.z+dz);
  rows.push({x:p.x+dx,z:p.z+dz,y:Number.isFinite(y)?y:null,gap:Number.isFinite(y)?p.y-.0125-y:null});
 }
 const gaps=rows.map(r=>r.gap).filter(Number.isFinite);
 return {stack:p.stack,center:[p.x,p.y,p.z],centerTop:topAt(scene.triangles,p.x,p.z),rays:rows.length,unsupported:rows.length-gaps.length,minGap:Math.min(...gaps),maxGap:Math.max(...gaps),rows};
});
assert.equal(stacks.length,4);
const grid=[];
for(let z=-.4;z<=.4001;z+=.04)for(let x=-.54;x<=.5401;x+=.04){
 const y=topAt(scene.triangles,x,z);grid.push({x,z,top:Number.isFinite(y)?y:null});
}
const report={scope:'source geometry and actual existing dish plan, not dynamic qualification',sku,hash:scene.assetSHA256,triangles:scene.triangles.length,spec,fit:meshyFurnitureFit(sku),stacks,grid};
writeFileSync('../evidence/wash-geometry.json',JSON.stringify(report,null,2));
console.log('WASH_BASELINE_GEOMETRY',JSON.stringify({hash:report.hash,triangles:report.triangles,stacks:stacks.map(({rows,...r})=>r)}));
