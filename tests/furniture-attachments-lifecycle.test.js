import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold} from '../src/household.js';
import {FURNITURE_PLACEABLES} from '../src/furniture-placeables.js';
import {FURNITURE_SUPPORT_SURFACES} from '../src/furniture-support-surfaces.js';
import {furnitureSupportModel,createFurnitureSupportModel} from '../src/furniture-attachments.js';
import {surfacePlacementCandidates} from '../src/furniture-support-picking.js';
import {buyMarketItem,newFurnitureShop,sellMarketItem,storeMarketItem,restoreMarketItem} from '../src/furniture-shop.js';
import {proposeFurnitureMove} from '../src/furniture-layout.js';
import {proposeConstructionEdit} from '../src/construction.js';
import {proposeFurnishedRoomMove} from '../src/furnished-room.js';
import {romanticEveningVignette} from '../src/romantic-evening-scene.js';
const parent={instanceId:'shop-dresser-100',prefabId:'dresser',itemDefinitionId:'dresser.arch',purchasePriceCredits:340,x:8,z:0,yaw:0,location:'home'};
const world=()=>({schema:1,revision:0,instances:[{...parent}]}),opts={readySupportInstanceIds:[parent.instanceId],ceilingY:3.4};
function buy(world,shop,sku,parentId=parent.instanceId,surfaceId='top',extraOpts={}){
 const d=FURNITURE_PLACEABLES[sku];
 for(const yaw of [0,90,180,270])for(const pose of surfacePlacementCandidates(world,parentId,surfaceId,yaw,{prefabId:d.prefabId,itemDefinitionId:sku})){
  const tx=buyMarketItem(world,shop,sku,pose,{...opts,readySupportInstanceIds:[parentId],...extraOpts});if(tx.ok)return tx;
 }
 assert.fail('No admitted placement for '+sku);
}
test('B1.5 every admitted placeable retains SKU, price, identity and contact through four turns, storage, sale and v1 restore',()=>{
 for(const d of Object.values(FURNITURE_PLACEABLES)){
  const tx=buy(world(),newFurnitureShop(),d.sku),id=tx.instanceId,local=tx.world.instances[1].support;
  for(const yaw of [0,90,180,270]){
   const turned=proposeFurnitureMove(tx.world,parent.instanceId,{x:8,z:0,yaw},opts);assert.ok(turned.ok,d.sku+': '+turned.reason);
   assert.deepEqual(turned.world.instances[1].support,local);assert.equal(turned.world.instances[1].yaw,(local.yaw+yaw)%360);
  }
  const stored=storeMarketItem(tx.world,tx.shop,parent.instanceId);assert.ok(stored.ok);assert.ok(stored.world.instances.every(i=>i.location==='storage'));
  const restored=restoreMarketItem(stored.world,stored.shop,parent.instanceId,{x:8,z:0,yaw:90},opts);assert.ok(restored.ok,d.sku+': '+restored.reason);
  const root=newHousehold();root.world.furniture=restored.world;root.world.construction.wallHeightClass='tall';root.shop=restored.shop;
  const roundtrip=loadHousehold(JSON.parse(JSON.stringify(root)));assert.deepEqual(roundtrip.world.furniture,restored.world);assert.equal(roundtrip.shop.credits,tx.shop.credits);
  const sold=sellMarketItem(restored.world,restored.shop,parent.instanceId);assert.ok(sold.ok);assert.equal(sold.shop.credits,tx.shop.credits+238);
  const child=sold.world.instances.find(i=>i.instanceId===id);assert.equal(child.location,'storage');assert.equal(child.itemDefinitionId,d.sku);assert.equal(child.support,undefined);assert.equal(child.purchasePriceCredits,tx.world.instances[1].purchasePriceCredits);
 }
});
test('B1.5 genuine dresser → table → lamp nesting preserves branches when the root or middle is sold',()=>{
 const table=buy(world(),newFurnitureShop(),'legacy.table'),lamp=buy(table.world,table.shop,'mesh.bedside_lamp',table.instanceId,'tabletop');
 const frame=furnitureSupportModel.resolve(lamp.world);assert.ok(frame.ok);assert.equal(frame.poses.get(lamp.instanceId).y,1.097499966621399+.46);
 assert.equal(proposeFurnitureMove(lamp.world,table.instanceId,{...lamp.world.instances[1],yaw:90,support:{...lamp.world.instances[1].support,yaw:90}},{...opts,readySupportInstanceIds:[parent.instanceId]}).ok,false,'the long table cannot turn sideways on the narrower dresser');
 const mid=sellMarketItem(lamp.world,lamp.shop,table.instanceId);assert.ok(mid.ok);assert.equal(mid.amount,175);assert.equal(mid.world.instances.find(i=>i.instanceId===parent.instanceId).location,'home');assert.equal(mid.world.instances.find(i=>i.instanceId===lamp.instanceId).support,undefined);
 const root=sellMarketItem(lamp.world,lamp.shop,parent.instanceId);assert.ok(root.ok);assert.equal(root.amount,238);assert.equal(root.world.instances.length,2);assert.ok(root.world.instances.every(i=>i.location==='storage'));
 assert.equal(root.world.instances.find(i=>i.instanceId===table.instanceId).support,undefined);assert.equal(root.world.instances.find(i=>i.instanceId===lamp.instanceId).support.parentInstanceId,table.instanceId);assert.ok(furnitureSupportModel.resolve(root.world).ok);
});
test('B1.5 nested overhang cannot enter an ancestor interaction envelope',()=>{
 const cap={bottomY:0,contact:{min:[-.05,0,-.05],max:[.05,.01,.05]},sections:[{min:[-.3,0,-.1],max:[.3,.15,.1]}]};
 const region={id:'top',planeY:.2,edgeInset:0,maxHeight:3.4,region:[-.5,.5,-.5,.5],reserved:[]};
 const model=createFurnitureSupportModel({placeable:()=>cap,surfacesFor:row=>[{...region,reserved:row.instanceId==='base-item-0'?[{id:'working',rect:[.35,.5,-.5,.5]}]:[]}]});
 const rows=[0,1,2].map(n=>({instanceId:'base-item-'+n,prefabId:'meshsmall',x:0,z:0,yaw:0,location:'home',...(n?{support:{version:1,parentInstanceId:'base-item-'+(n-1),surfaceId:'top',x:n===2?.2:0,z:0,yaw:0}}:{})}));
 assert.equal(model.resolve({instances:rows}).ok,false);rows[2].support.x=0;assert.ok(model.resolve({instances:rows}).ok);
});
test('B1.5 an elevated coffee table is unavailable to the existing floor-height romantic tableware adapter',()=>{
 const social={phase:'using',elapsed:10,branchAction:{id:'romance.evening',eveningConsent:true}},positions={alex:{x:0,z:0},mira:{x:.5,z:0}},table={instanceId:'shop-table-1',prefabId:'table',x:0,z:0,location:'home'};
 assert.equal(romanticEveningVignette(social,{instances:[table]},positions).tableInstanceId,table.instanceId);
 assert.equal(romanticEveningVignette(social,{instances:[{...table,support:{parentInstanceId:'some-base'}}]},positions).tableInstanceId,null);
});
test('B1.5 furnished room relocation carries a whole attachment component at each rotation',()=>{
 for(const rotation of [0,90,180,270]){
  const root=newHousehold(),room=proposeConstructionEdit(root.world.construction,{type:'room',from:{x:15,z:-3},to:{x:19,z:1}});assert.ok(room.ok);
  const initial=world();Object.assign(initial.instances[0],{x:16.5,z:-1});
  const tx=buy(initial,newFurnitureShop(),'mesh.bedside_lamp',parent.instanceId,'top',{construction:room.world});root.world.furniture=tx.world;root.world.construction=room.world;
  const moved=proposeFurnishedRoomMove(root.world,{type:'room-relocate',source:{x:16,z:-2},at:{x:20,z:6},rotation});assert.ok(moved.ok,moved.reason);
  const frame=furnitureSupportModel.resolve(moved.furniture);assert.ok(frame.ok);assert.deepEqual(moved.furniture.instances[1].support,tx.world.instances[1].support);assert.equal(moved.furniture.instances[1].yaw,rotation);assert.equal(frame.poses.get(tx.instanceId).y,1.097499966621399);
 }
});
test('B1.5 protected prep worktop rejects the existing oversized microwave without moving actors or charging money',()=>{
 const s=FURNITURE_SUPPORT_SURFACES['prep.oak'][0],w=world();Object.assign(w.instances[0],{prefabId:s.prefabId,itemDefinitionId:s.sku});const shop=newFurnitureShop(),before=JSON.stringify({w,shop});
 const d=FURNITURE_PLACEABLES['mesh.counter_microwave'];let count=0;
 for(const p of surfacePlacementCandidates(w,parent.instanceId,s.id,0,{prefabId:d.prefabId,itemDefinitionId:d.sku})) {assert.equal(buyMarketItem(w,shop,d.sku,p,opts).ok,false);count++;}
 assert.ok(count>0);assert.equal(JSON.stringify({w,shop}),before);
});
