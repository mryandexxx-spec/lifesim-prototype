import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold} from '../src/household.js';
import {findMarketPlacement,buyMarketItem,storeMarketItem,restoreMarketItem} from '../src/furniture-shop.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {findPath} from '../src/navigation.js';
const copy=x=>JSON.parse(JSON.stringify(x));
function stored(){
 let root=newHousehold('2026-11-21');
 const opts={residents:[root.position,root.otherSim.position],construction:root.world.construction,outdoors:root.world.outdoors};
 const poses=[{x:0,z:-2.1,yaw:180},findMarketPlacement(root.world.furniture,root.shop,'sofa.classic',opts),...[[-2,0],[0,-2.1],[0,2.1],[2.5,-2.5],[8.4,-2.3],[11,2]].flatMap(([x,z])=>[0,90,180,270].map(yaw=>({x,z,yaw})))].filter(Boolean);
 let bought;
 for(const pose of poses){
  const tx=buyMarketItem(root.world.furniture,root.shop,'sofa.classic',pose,opts);if(!tx.ok)continue;
  const world={...root.world,furniture:tx.world},goal=furnitureActionApproach(world,'sofa',tx.instanceId);
  if(opts.residents.every(p=>findPath(p,goal,world)?.length)){bought=tx;break;}
 }
 assert.ok(bought,'ordinary full-world positive witness');root.world.furniture=bought.world;root.shop=bought.shop;
 const tx=storeMarketItem(root.world.furniture,root.shop,bought.instanceId,opts);assert.ok(tx.ok,tx.reason);root.world.furniture=tx.world;root.shop=tx.shop;root=loadHousehold(copy(root));
 return {root,id:bought.instanceId,opts:{residents:[root.position,root.otherSim.position],construction:root.world.construction,outdoors:root.world.outdoors},poses};
}
test('market restore rejects the historical reduced-world sofa false admission without losing owned state',()=>{
 const {root,id,opts}=stored(),before=copy(root),pose={x:.1,z:-1.45,yaw:0};
 const reduced=restoreMarketItem(root.world.furniture,root.shop,id,pose,{...opts,outdoors:undefined});assert.ok(reduced.ok,reduced.reason);
 const full={...root.world,furniture:reduced.world},goal=furnitureActionApproach(full,'sofa',id);
 assert.ok(opts.residents.every(p=>!findPath(p,goal,full)?.length),'first divergence: reduced admission vs exact full-world route');
 const tx=restoreMarketItem(root.world.furniture,root.shop,id,pose,opts);
 assert.equal(tx.ok,false,'unusable restore must be refused');assert.equal(tx.reason,'unreachable-sofa');assert.deepEqual(root,before,'refusal cannot delete, move or sell the owned item');
});
test('full-world restore keeps reachable rotations and exact ownership/wallet, including legacy callers',()=>{
 const {root,id,opts,poses}=stored();let positive;
 for(const pose of poses){const tx=restoreMarketItem(root.world.furniture,root.shop,id,pose,opts);if(!tx.ok)continue;const world={...root.world,furniture:tx.world},goal=furnitureActionApproach(world,'sofa',id);assert.ok(opts.residents.every(p=>findPath(p,goal,world)?.length));positive=tx;break;}
 assert.ok(positive);assert.equal(positive.shop.credits,root.shop.credits);
 const old=root.world.furniture.instances.find(x=>x.instanceId===id),item=positive.world.instances.find(x=>x.instanceId===id);assert.equal(item.purchasePriceCredits,old.purchasePriceCredits);assert.equal(item.itemDefinitionId,old.itemDefinitionId);assert.equal(item.instanceId,id);
 const legacy=restoreMarketItem(root.world.furniture,root.shop,id,{x:.1,z:-1.45,yaw:0},{...opts,outdoors:undefined});assert.ok(legacy.ok,legacy.reason,'unchanged no-outdoors caller retains its original room semantics');
});
