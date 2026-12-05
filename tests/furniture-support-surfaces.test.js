import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {FURNITURE_SUPPORT_SURFACES,supportSurfacesFor,supportSurfaceFor,supportWorldPose,supportFootprintRect,querySupportPlacement} from '../src/furniture-support-surfaces.js';
import {FURNITURE_CATALOG,furnitureActionApproach,restoreFurnitureWorld} from '../src/furniture-catalog.js';
import {PREP_BOARD} from '../src/prep-board-visual.mjs';
import {PREP_BOWL} from '../src/prep-bowl-visual.mjs';
import {INGREDIENT_PROPS} from '../src/prep-ingredients-visual.mjs';
import {meshyFurnitureSpec,meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureThumbnailUrl,meshyStarterFurnitureSku,meshyFurnitureDisplaySku} from '../src/meshy-furniture-policy.js';
import {buyMarketItem,storeMarketItem,restoreMarketItem,sellMarketItem,newFurnitureShop} from '../src/furniture-shop.js';
const oak=Object.freeze({instanceId:'shop-prep-901',prefabId:'prep',itemDefinitionId:'prep.oak',x:3,z:-2,yaw:0,location:'home'});
const surface=supportSurfaceFor(oak,'worktop'),pos=Object.freeze({x:-.39,z:.14,yaw:0}),small=Object.freeze({width:.13,depth:.25,height:.20});
const query=(p=pos,f=small,occupied=[],i=oak,y=0)=>querySupportPlacement(i,'worktop',p,f,occupied,y);
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol,[a,b]);
test('B1.5 only compatible, qualified, live home SKU exposes immutable support',()=>{
 assert.equal(surface.id,'worktop');assert.equal(surface.planeY,.945);
 assert.ok(Object.isFrozen(FURNITURE_SUPPORT_SURFACES)&&Object.isFrozen(surface)&&Object.isFrozen(surface.region)&&Object.isFrozen(surface.reserved)&&surface.reserved.every(z=>Object.isFrozen(z)&&Object.isFrozen(z.rect)));
 for(const patch of [{location:'storage'},{itemDefinitionId:'prep.stone'},{itemDefinitionId:undefined},{itemDefinitionId:'__proto__'},{prefabId:'table'},{yaw:45},{x:NaN},{instanceId:'x'}])assert.deepEqual(supportSurfacesFor({...oak,...patch}),[]);
 assert.equal(supportSurfaceFor(oak,'unknown'),null);
});
test('B1.5 geometry-only query admits genuinely small rear-left footprint',()=>{
 const q=query();assert.ok(q.ok,q);assert.equal(q.supportInstanceId,oak.instanceId);assert.equal(q.surfaceId,'worktop');
 close(q.rect[0],-.455);close(q.rect[1],-.325);close(q.rect[2],.015);close(q.rect[3],.265);
 close(q.worldPose.x,2.61);close(q.worldPose.y,.945);close(q.worldPose.z,-1.86);
});
test('B1.5 cardinal rotations follow existing world furniture transform and explicit floor height',()=>{
 for(const yaw of [0,90,180,270]){
  const i={...oak,yaw},a=furnitureActionApproach({instances:[i]},'prep',i.instanceId);
  assert.ok(a);
  const anchor=FURNITURE_CATALOG.prep.approach,ap=supportWorldPose(i,'worktop',{...anchor,yaw:0},.2);
  close(ap.x,a.x);close(ap.z,a.z);close(ap.y,1.145);
  const q=query(pos,small,[],i,.2);assert.ok(q.ok);
  const expected=[[2.61,-1.86],[2.86,-2.39],[3.39,-2.14],[3.14,-1.61]][yaw/90];
  close(q.worldPose.x,expected[0]);close(q.worldPose.z,expected[1]);assert.equal(q.worldPose.yaw,yaw);
  assert.equal(supportWorldPose(i,'worktop',{...pos,yaw:270},.2).yaw,(yaw+270)%360);
 }
 assert.equal(supportWorldPose(oak,'worktop',pos,undefined),null);
});
test('B1.5 asymmetric footprint cardinal rotation and edge inset',()=>{
 const q=supportFootprintRect({x:0,z:0,yaw:90},{width:.1,depth:.3,height:.2});
 assert.deepEqual(q,[-.15,.15,-.05,.05]);
 assert.equal(query({...pos,yaw:90}).reason,'outside-support');
 assert.equal(query({...pos,x:-.42}).reason,'outside-support');
 assert.equal(query(pos,{...small,height:surface.maxHeight+.001}).reason,'height-limit');
});
test('B1.5 every existing prep role remains permanently protected',()=>{
 const f={width:.02,depth:.02,height:.05};
 for(const [x,z,id] of [[-.17,-.269,'prep-front'],[-.17,.16,'prep-grains'],[.07,.16,'prep-herbs'],[.3,.16,'prep-dairy']]){
  assert.deepEqual(query({x,z,yaw:0},f),{ok:false,reason:'reserved-zone',detail:id});
 }
 // Edge contact does not permit placement.
 assert.equal(query({x:-.35,z:.16,yaw:0},{...f,width:.08}).reason,'reserved-zone');
 // The existing prep workspace does not promise a full-size microwave.
 assert.equal(query({x:0,z:.14,yaw:0},{width:.45,depth:.35,height:.28}).ok,false);
});
test('B1.5 explicit complete occupancy, touching peers, invalid or duplicate records fail closed',()=>{
 const peer={id:'shop-prop-001',localPose:pos,footprint:small};
 assert.deepEqual(query(pos,small,[peer]),{ok:false,reason:'occupied',detail:peer.id});
 const other={x:.42,z:.13,yaw:0},tiny={width:.06,depth:.10,height:.12};
 assert.ok(query(other,tiny,[peer]).ok);
 const left={id:'shop-prop-002',localPose:{x:-.395,z:.09,yaw:0},footprint:{width:.06,depth:.10,height:.12}};
 assert.equal(query({...left.localPose,z:.19},left.footprint,[left]).reason,'occupied');
 for(const list of [[peer,peer],[{...peer,id:oak.instanceId}],[{...peer,footprint:{...small,width:NaN}}],[{...peer,localPose:{x:0,z:-.2,yaw:0}}]])assert.equal(query(other,tiny,list).reason,'invalid-occupancy');
 assert.equal(querySupportPlacement(oak,'worktop',pos,small,undefined,0).reason,'invalid-context');
});
test('B1.5 malformed geometry and missing floor or storage are rejected',()=>{
 for(const patch of [{width:0},{depth:-1},{height:Infinity},{width:'0.1'}])assert.equal(query(pos,{...small,...patch}).reason,'invalid-footprint-or-pose');
 for(const patch of [{x:Infinity},{z:NaN},{yaw:45},{yaw:'90'}])assert.equal(query({...pos,...patch}).reason,'invalid-footprint-or-pose');
 assert.equal(query(pos,small,[],oak,NaN).reason,'invalid-context');
 assert.equal(query(pos,small,[],{...oak,location:'storage'}).reason,'unsupported-surface');
});
test('B1.5 read-only capability leaves v1 furniture saves and input objects untouched',()=>{
 const raw={schema:1,instances:[oak]},before=JSON.stringify(raw);
 const restored=restoreFurnitureWorld(raw);
 assert.ok(supportSurfaceFor(restored.instances[0],'worktop'));
 const snapshot=JSON.stringify(restored),req=JSON.stringify({pos,small});
 query(pos,small,Object.freeze([]),restored.instances[0],0);
 assert.equal(JSON.stringify(raw),before);assert.equal(JSON.stringify(restored),snapshot);assert.equal(JSON.stringify({pos,small}),req);
});
function glb(path){
 const b=readFileSync(new URL('../'+path,import.meta.url));
 assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 const n=b.readUInt32LE(12);assert.equal(b.readUInt32LE(16),0x4e4f534a);
 const j=JSON.parse(b.subarray(20,20+n).toString());assert.equal(b.readUInt32LE(24+n),0x004e4942);
 return {b,j,buf:b.subarray(28+n)};
}
function readAccessor(g,i,components){
 const a=g.j.accessors[i],v=g.j.bufferViews[a.bufferView],width=a.componentType===5123?2:4;
 assert.ok([5123,5125,5126].includes(a.componentType)&&!a.sparse&&!a.normalized);
 const off=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||components*width;
 return Array.from({length:a.count},(_,k)=>Array.from({length:components},(_,c)=>{
  const p=off+k*stride+c*width;
  return a.componentType===5126?g.buf.readFloatLE(p):a.componentType===5125?g.buf.readUInt32LE(p):g.buf.readUInt16LE(p);
 }));
}
for(const spec of [
 {sku:'prep.oak',id:'worktop',prefabId:'prep',script:'stage-prep-oak.py',vertices:1289,triangles:1046,nx:100,nz:68},
 {sku:'legacy.table',id:'tabletop',prefabId:'table',script:'stage-coffee-table-s2.py',vertices:1406,triangles:1023,nx:130,nz:64}
])test('B1.5 exact staged '+spec.sku+' triangles support entire declared patch at 10mm spacing',()=>{
 const surface=supportSurfaceFor({...oak,prefabId:spec.prefabId,itemDefinitionId:spec.sku},spec.id);
 const path=new URL('../'+surface.assetPath,import.meta.url);
 if(!existsSync(path))execFileSync('python3',[fileURLToPath(new URL('../scripts/'+spec.script,import.meta.url))],{stdio:'pipe'});
 const g=glb(surface.assetPath);
 assert.equal(createHash('sha256').update(g.b).digest('hex'),surface.assetSHA256);
 assert.deepEqual(g.j.nodes,[{name:'geometry_0',mesh:0}]);
 const p=g.j.meshes[0].primitives[0],vertices=readAccessor(g,p.attributes.POSITION,3),ids=readAccessor(g,p.indices,1).flat();
 assert.equal(vertices.length,spec.vertices);assert.equal(ids.length/3,spec.triangles);
 const tris=[];
 for(let i=0;i<ids.length;i+=3){
  const [a,b,c]=ids.slice(i,i+3).map(id=>vertices[id]);
  const ux=b[0]-a[0],uz=b[2]-a[2],vx=c[0]-a[0],vz=c[2]-a[2],d=ux*vz-uz*vx;
  if(Math.abs(d)<1e-10)continue;
  tris.push({a,b,c,ux,uz,vx,vz,d,xmin:Math.min(a[0],b[0],c[0]),xmax:Math.max(a[0],b[0],c[0]),zmin:Math.min(a[2],b[2],c[2]),zmax:Math.max(a[2],b[2],c[2])});
 }
 let low=Infinity,high=-Infinity,count=0;
 const [x0,x1,z0,z1]=surface.region;
 for(let ix=0;ix<=spec.nx;ix++)for(let iz=0;iz<=spec.nz;iz++){
  const x=x0+(x1-x0)*ix/spec.nx,z=z0+(z1-z0)*iz/spec.nz;
  let top=-Infinity;
  for(const t of tris){
   if(x<t.xmin-1e-7||x>t.xmax+1e-7||z<t.zmin-1e-7||z>t.zmax+1e-7)continue;
   const dx=x-t.a[0],dz=z-t.a[2],u=(dx*t.vz-dz*t.vx)/t.d,v=(t.ux*dz-t.uz*dx)/t.d;
   if(u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7)top=Math.max(top,t.a[1]+u*(t.b[1]-t.a[1])+v*(t.c[1]-t.a[1]));
  }
  assert.ok(Number.isFinite(top)&&top<=surface.planeY+1e-6&&surface.planeY-top<=surface.supportTolerance,{x,z,top});
  low=Math.min(low,top);high=Math.max(high,top);count++;
 }
 assert.equal(count,(spec.nx+1)*(spec.nz+1));
 // No part of the actual base mesh protrudes above the declared plane.
 assert.ok(vertices.every(v=>v[1]<=surface.planeY+1e-6));
 console.log('SUPPORT_GEOMETRY_PASS',JSON.stringify({sku:spec.sku,sha256:surface.assetSHA256,rays:count,minY:low,maxY:high,maxGap:surface.planeY-low}));
});
test('B1.5 reservations contain actual accepted kitchen prop projections, not only recipe names',()=>{
 const zone=id=>surface.reserved.find(z=>z.id===id).rect;
 function protectedRect(center,bounds,id,padding=.025){
  const r=[center[0]+bounds[0]-padding,center[0]+bounds[3]+padding,center[2]+bounds[2]-padding,center[2]+bounds[5]+padding];
  // Clip only to measured support region: objects cannot be placed outside it.
  const [a,b,c,d]=surface.region,clipped=[Math.max(a,r[0]),Math.min(b,r[1]),Math.max(c,r[2]),Math.min(d,r[3])];
  const q=zone(id);assert.ok(clipped[0]>=q[0]-1e-7&&clipped[1]<=q[1]+1e-7&&clipped[2]>=q[2]-1e-7&&clipped[3]<=q[3]+1e-7,{id,clipped,q});
 }
 protectedRect(PREP_BOARD.center,[-.21,0,-.13,.21,.018,.13],'prep-front');
 protectedRect(PREP_BOWL.center,PREP_BOWL.bounds,'prep-front');
 for(const [key,s] of Object.entries(INGREDIENT_PROPS)){
  const id=key==='vegetables'?'prep-front':['flour','rice','spaghetti'].includes(key)?'prep-grains':key==='herbs'?'prep-herbs':'prep-dairy';
  protectedRect(s.center,s.bounds,id);
  const g=glb(s.url.slice(2));assert.equal(createHash('sha256').update(g.b).digest('hex'),s.sha256);
 }
});
test('B1.5 module included in normal Pages inventory, no active placement wiring',()=>{
 const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(pages,/^\s*cp src\/furniture-support-surfaces\.js site\/src\/\s*$/m);
 assert.ok(!game.includes('querySupportPlacement'));
});
test('S2 original v1 table and purchased legacy SKU resolve the same exact A2 without mutating saves',()=>{
 const starter={instanceId:'home-table-1',prefabId:'table',x:1.34,z:-.26,yaw:0,location:'home'};
 const original=structuredClone(starter),s=supportSurfaceFor(starter,'tabletop');
 assert.ok(s);assert.equal(meshyStarterFurnitureSku('table'),'legacy.table');
 assert.equal(meshyFurnitureDisplaySku('legacy.table'),'legacy.table');
 assert.equal(s.assetSHA256,meshyFurnitureSpec('legacy.table').sha256);
 assert.deepEqual(meshyFurnitureFit('legacy.table').scale,{x:1,y:1,z:1});
 assert.equal(meshyFurnitureUrl('legacy.table'),'./'+s.assetPath);
 const thumbnail=readFileSync(new URL('../'+meshyFurnitureThumbnailUrl('legacy.table'),import.meta.url));
 assert.equal(createHash('sha256').update(thumbnail).digest('hex'),meshyFurnitureSpec('legacy.table').thumbnailSha256);
 assert.deepEqual(starter,original);
 for(const patch of [{instanceId:'shop-table-42'},{itemDefinitionId:'table.round'},{itemDefinitionId:'__proto__'},{location:'storage'},{prefabId:'prep'}])
  assert.equal(supportSurfaceFor({...starter,...patch},'tabletop'),null);
});
test('S2 tableware stays protected at every rotation and explicit occupant context is required',()=>{
 const tiny={width:.08,depth:.08,height:.15};
 for(const yaw of [0,90,180,270]){
  const table={instanceId:'shop-table-901',prefabId:'table',itemDefinitionId:'legacy.table',x:3,z:-2,yaw,location:'home'};
  const query=(pose,occupants=[])=>querySupportPlacement(table,'tabletop',pose,tiny,occupants,0);
  for(const [x,z] of [[0,0],[-.35,.09],[.35,.09],[0,-.19]])assert.equal(query({x,z,yaw:0}).reason,'reserved-zone');
  const pose={x:.55,z:0,yaw:90},q=query(pose);assert.ok(q.ok,JSON.stringify(q));
  assert.equal(q.worldPose.y,.46);assert.equal(q.worldPose.yaw,(yaw+90)%360);
  const peer={id:'shop-prop-911',localPose:pose,footprint:tiny};
  assert.equal(query(pose,[peer]).reason,'occupied');
  assert.equal(query({...pose,x:.64}).reason,'outside-support');
  assert.equal(querySupportPlacement(table,'tabletop',pose,tiny,undefined,0).reason,'invalid-context');
 }
});
test('S2 native buy, rotate, store, restore, v1 reload and sale retain ownership and exact geometry identity',()=>{
 let world={schema:1,revision:0,instances:[]},shop=newFurnitureShop();
 const bought=buyMarketItem(world,shop,'legacy.table',{x:0,z:0,yaw:90});
 assert.ok(bought.ok,bought.reason);const id=bought.instanceId;
 world=bought.world;shop=bought.shop;
 const source=world.instances[0];assert.equal(source.purchasePriceCredits,250);
 assert.ok(supportSurfaceFor(source,'tabletop'));
 const stored=storeMarketItem(world,shop,id);assert.ok(stored.ok);
 assert.equal(supportSurfaceFor(stored.world.instances[0],'tabletop'),null);
 const restored=restoreMarketItem(stored.world,stored.shop,id,{x:1,z:1,yaw:270});assert.ok(restored.ok,restored.reason);
 const reload=restoreFurnitureWorld(JSON.parse(JSON.stringify(restored.world)));
 assert.deepEqual(reload,restored.world);assert.equal(reload.instances[0].instanceId,id);
 assert.equal(reload.instances[0].itemDefinitionId,source.itemDefinitionId);
 assert.equal(reload.instances[0].purchasePriceCredits,source.purchasePriceCredits);
 assert.ok(supportSurfaceFor(reload.instances[0],'tabletop'));
 const sold=sellMarketItem(reload,restored.shop,id);assert.ok(sold.ok);
 assert.equal(sold.amount,175);assert.equal(sold.world.instances.length,0);
 assert.equal(restored.shop.credits,4750);
});
