import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {meshyFurnitureSpec,meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureThumbnailUrl} from '../src/meshy-furniture-policy.js';
import {furnitureTriangles,topAt} from '../scripts/furniture-support-geometry.mjs';
import {dirtyDishVisualPlan} from '../src/dirty-dishes-visual.js';
import {WASH_WORKSPACE as P,washProfileForSku,washProfileForSpec} from '../src/wash-workspace.mjs';
import {FURNITURE_CATALOG,furnitureActionApproach,requiresKitchenStandingFloor,kitchenStandingFloorSupported,resolveActionFurniture} from '../src/furniture-catalog.js';
import {MARKET_OFFERS,buyMarketItem,storeMarketItem,restoreMarketItem} from '../src/furniture-shop.js';
import {proposeFurnitureMove} from '../src/furniture-layout.js';
import {newHousehold,loadHousehold,getActor,chooseResidentAction,tickHousehold,furnitureAvailable} from '../src/household.js';
import {constructionContains} from '../src/construction.js';
import {lotActorHeight} from '../src/lot-surface.js';
import {isWalkable} from '../src/navigation.js';
import {kitchenMotionFrame} from '../src/a5-kitchen-motion.mjs';
import {settlePhysicalDishWash} from '../src/kitchen.js';
import {ACTIONS} from '../src/simulation.js';
import {enqueueAction,pendingActions} from '../src/action-queue.js';
import {withPopulation} from './lp-03-d2-fixture.mjs';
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
 assert.equal(washProfileForSku(sku),P);assert.equal(washProfileForSku('sink.steel'),P);
 assert.equal(washProfileForSku('sink.future'),null);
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


test('B2.5 exact accepted steel SKU retains price, prefab, native mesh and thumbnail, with rollback source',()=>{
 const sku='sink.steel',s=meshyFurnitureSpec(sku),fit=meshyFurnitureFit(sku),product=MARKET_OFFERS.find(i=>i.itemId===sku);
 const sha='2348a4ee9a11007dca5cced777c45a8c1565609e34082edbbbc0100e8cd08694',file='sink.steel.q-s1-2348a4ee.glb',thumb='sink.steel.q-s1-2348a4ee.png',folder='assets/furniture/meshy-room-v3/';
 assert.equal(product.price,310);assert.equal(product.prefabId,'sink');
 assert.equal(s.assetFile,file);assert.equal(s.sha256,sha);assert.equal(s.bytes,35168);
 assert.equal(s.thumbnailFile,thumb);assert.equal(s.thumbnailSha256,'eff5244bbdd790bf21fa2fdb59b32ad6cb30d0b1482de3ebb6bf7764ffb13b03');
 assert.equal(s.authoredSpace,'instance-local');assert.equal(s.boundsSpace,'scene');
 assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
 assert.equal(fit.rotationX,0);assert.equal(fit.rotationY,0);
 assert.equal(meshyFurnitureUrl(sku),'./'+folder+file);
 assert.equal(meshyFurnitureThumbnailUrl(sku),'./'+folder+'thumbnails/'+thumb);
 const raw=read(folder+file),png=read(folder+'thumbnails/'+thumb),notice=read(folder+s.noticeFile);
 assert.equal(raw.length,35168);assert.equal(digest(raw),sha);assert.equal(png.length,4548);assert.equal(digest(png),s.thumbnailSha256);
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),300);assert.equal(png.readUInt32BE(20),225);
 assert.equal(digest(notice),'9a0ae0ce1ebd2650a54208839d3359f14a1819644148a9a81814094685db3e50');assert.equal(s.noticeSha256,digest(notice));
 assert.ok(notice.toString('utf8').includes('Quaternius')&&notice.toString('utf8').includes('CC0 1.0 Universal')&&notice.toString('utf8').includes(sha));
 assert.equal(digest(read(folder+'sink.steel.glb')),'1c746df92945965314c16f68c255a561890cfc24f191185074aab2a9436d8968');
 const glb=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)));
 assert.equal(glb.meshes[0].primitives.length,5);assert.equal(glb.materials.length,5);
 assert.equal(glb.meshes[0].primitives.reduce((n,p)=>n+glb.accessors[p.attributes.POSITION].count,0),1332);
 assert.ok(!glb.skins&&!glb.animations&&!glb.images&&!glb.textures);
 assert.equal(washProfileForSku(sku),P);assert.equal(washProfileForSku('sink.farm'),P);
 for(const patch of [{sha256:'1c746df92945965314c16f68c255a561890cfc24f191185074aab2a9436d8968'},{bytes:35167},{assetFile:'sink.steel.glb'}])
  assert.equal(washProfileForSpec({...s,...patch}),null);
 assert.ok(read('.github/workflows/pages.yml').toString('utf8').includes(folder+s.noticeFile));
 assert.ok(read('sw.js').toString('utf8').includes(folder+file));
});
test('B2.5 steel exact GLB supports every plate and preserves the entire qualified basin workspace',()=>{
 const sku='sink.steel',scene=furnitureTriangles(sku);assert.equal(scene.assetSHA256,'2348a4ee9a11007dca5cced777c45a8c1565609e34082edbbbc0100e8cd08694');assert.equal(scene.triangles.length,444);
 const plan=dirtyDishVisualPlan({dirtyDishes:32},{furniture:{instances:[{instanceId:'steel',prefabId:'sink',itemDefinitionId:sku,x:0,z:0,yaw:0,location:'home'}]}});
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

const floorOptions=root=>({construction:root.world.construction,outdoors:root.world.outdoors});
const kitchenProducts=[['sink.farm','sink','wash'],['sink.steel','sink','wash'],['prep.oak','prep','prep'],['prep.stone','prep','prep'],['stove.copper','stove','cook'],['stove.modern','stove','cook']];
const edgePose={x:13,z:1.5,yaw:90};
test('standing kitchen floor contract rejects the observed cross-level purchase for every compatible product, not just farm',()=>{
 for(const [sku,prefab,action] of kitchenProducts){
  const root=newHousehold(),opts=floorOptions(root),before=JSON.stringify(root);
  assert.equal(root.world.construction.schema,1);
  assert.ok(requiresKitchenStandingFloor(action));
  assert.ok(constructionContains(root.world,edgePose.x,edgePose.z));
  const item={instanceId:'shop-edge-1',itemDefinitionId:sku,prefabId:prefab,...edgePose,location:'home'};
  const world=structuredClone(root.world);world.furniture.instances.push(item);
  const old=furnitureActionApproach(world.furniture,action,item.instanceId);
  assert.ok(old&&!constructionContains(world,old.x,old.z),sku);
  assert.equal(kitchenStandingFloorSupported(world,action,item),false);
  assert.equal(furnitureActionApproach(world,action,item.instanceId),null);
  const refused=buyMarketItem(root.world.furniture,root.shop,sku,edgePose,opts);
  assert.deepEqual(refused,{ok:false,reason:'kitchen-floor-support'},sku);
  assert.equal(JSON.stringify(root),before,'failed placement must preserve wallet and entire save');
  for(const yaw of [0,90,180,270]){
   const pose={x:10,z:1.5,yaw},buy=buyMarketItem(root.world.furniture,root.shop,sku,pose,opts);
   assert.ok(buy.ok,JSON.stringify({sku,yaw,buy}));
   const actual={...root.world,furniture:buy.world};
   const goal=furnitureActionApproach(actual,action,buy.instanceId);
   assert.ok(goal&&constructionContains(actual,goal.x,goal.z),sku);
   assert.equal(lotActorHeight(actual,goal),0);
   assert.deepEqual(proposeFurnitureMove(buy.world,buy.instanceId,edgePose,opts),{ok:false,reason:'kitchen-floor-support'});
   const stored=storeMarketItem(buy.world,buy.shop,buy.instanceId,opts);assert.ok(stored.ok,stored);
   const frozen=JSON.stringify(stored);
   assert.deepEqual(restoreMarketItem(stored.world,stored.shop,buy.instanceId,edgePose,opts),{ok:false,reason:'kitchen-floor-support'});
   assert.equal(JSON.stringify(stored),frozen);
   const restored=restoreMarketItem(stored.world,stored.shop,buy.instanceId,pose,opts);
   assert.ok(restored.ok,restored);assert.equal(restored.shop.credits,stored.shop.credits);
  }
 }
 assert.equal(requiresKitchenStandingFloor('grill'),false);
 assert.equal(requiresKitchenStandingFloor('seat'),false);
});
function oldEdgeHousehold(withCas=false){
 const h=withCas?withPopulation():newHousehold();
 h.autonomy.enabled=false;h.otherSim.autonomy.enabled=false;h.kitchen.dirtyDishes=7;
 // This was an actual legal retail purchase in the preceding exact CI.
 const item={instanceId:'shop-sink-901',prefabId:'sink',itemDefinitionId:'sink.farm',location:'home',purchasePriceCredits:250,...edgePose};
 h.world.furniture.instances.push(item);h.world.furniture.revision++;
 h.shop.credits-=250;h.shop.nextId=902;
 return {h,item};
}
test('legacy saved edge sink remains owned but cannot authorize a phantom wash or settlement',()=>{
 for(const who of ['alex','mira']){
  const {h,item}=oldEdgeHousehold();h.paused=true;
  const a=getActor(h,who),goal=furnitureActionApproach(h.world.furniture,'wash',item.instanceId);
  assert.deepEqual(goal,{x:14.05,z:1.5});
  assert.equal(lotActorHeight(h.world,goal),-.53);assert.ok(isWalkable(goal.x,goal.z,h.world),'real yard still walkable');
  a.position={...goal};
  const snapshot=JSON.stringify(h);
  assert.equal(furnitureAvailable(h,'wash',who,item.instanceId),false);
  assert.equal(chooseResidentAction(h,'wash',false,who,item.instanceId),false);
  assert.equal(JSON.stringify(h),snapshot);
  a.action={id:'wash',phase:'using',elapsed:2,automatic:false,targetInstanceId:item.instanceId};
  assert.equal(kitchenMotionFrame(h.world,a),null);
  const restored=loadHousehold(JSON.parse(JSON.stringify(h))),actor=getActor(restored,who);
  assert.equal(actor.action,null);assert.equal(restored.kitchen.dirtyDishes,7);
  assert.deepEqual(restored.world.furniture.instances.find(i=>i.instanceId===item.instanceId),item);
  assert.equal(restored.shop.credits,h.shop.credits);assert.equal(restored.version,1);
  actor.event=ACTIONS.wash.label+' — готово';
  assert.equal(settlePhysicalDishWash(restored,actor,{id:'wash',phase:'using',elapsed:ACTIONS.wash.duration,targetInstanceId:item.instanceId},ACTIONS.wash),0);
  assert.equal(restored.kitchen.dirtyDishes,7);
 }
});
test('CAS manual FIFO preserves the old addressed sink while refusing unsupported floor admission',()=>{
 const {h,item}=oldEdgeHousehold(true);const who='resident_4',a=getActor(h,who);
 a.position=furnitureActionApproach(h.world.furniture,'wash',item.instanceId);
 assert.ok(enqueueAction(h.actionQueues,who,{type:'object',actionId:'wash',targetInstanceId:item.instanceId}));
 const credits=h.shop.credits;h.paused=false;
 for(let i=0;i<10;i++)tickHousehold(h,.1);
 assert.equal(getActor(h,who).action,null);
 assert.equal(h.kitchen.dirtyDishes,7);assert.equal(h.shop.credits,credits);
 assert.ok(pendingActions(h.actionQueues,who).some(c=>c.actionId==='wash'&&c.targetInstanceId===item.instanceId));
 assert.deepEqual(resolveActionFurniture(h.world,'wash',item.instanceId),item);
 const restored=loadHousehold(JSON.parse(JSON.stringify(h)));
 assert.equal(restored.shop.credits,credits);assert.equal(restored.kitchen.dirtyDishes,7);
 assert.deepEqual(resolveActionFurniture(restored.world,'wash',item.instanceId),item);
 assert.ok(pendingActions(restored.actionQueues,who).some(c=>c.targetInstanceId===item.instanceId));
});
