import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold} from '../src/household.js';
import {createFurnitureEditor} from '../src/furniture-editor.js';
import {buyMarketItem,newFurnitureShop} from '../src/furniture-shop.js';
import {supportPlacementAtRay,turnSupportPlacement,surfacePlacementCandidates} from '../src/furniture-support-picking.js';
const dresser={instanceId:'shop-dresser-100',prefabId:'dresser',itemDefinitionId:'dresser.arch',purchasePriceCredits:340,x:8,z:0,yaw:0,location:'home'};
const world=()=>({schema:1,revision:0,instances:[{...dresser}]});
const child={prefabId:'meshsmall',itemDefinitionId:'mesh.bedside_lamp'},options={readySupportInstanceIds:[dresser.instanceId]};
test('B1.5 real surface ray and cardinal draft turn share the saved parent-local frame',()=>{
 for(const yaw of [0,90,180,270]){
  const w=world();w.instances[0].yaw=yaw;
  const pose=supportPlacementAtRay(w,child,{x:8,y:4,z:0},{x:8,y:-1,z:0},90);
  assert.equal(pose.support.parentInstanceId,dresser.instanceId);assert.equal(pose.support.surfaceId,'top');
  assert.equal(pose.support.yaw,(90-yaw+360)%360);
  const turn=turnSupportPlacement(pose);assert.equal(turn.yaw,180);assert.equal(turn.support.yaw,(pose.support.yaw+90)%360);
 }
 assert.equal(supportPlacementAtRay(world(),{prefabId:'chair',itemDefinitionId:'chair.cross'},{x:8,y:4,z:0},{x:8,y:-1,z:0},0),null);
 assert.equal(supportPlacementAtRay(world(),child,{x:8,y:4,z:0},{x:8,y:-1,z:0},0,dresser.instanceId),null);
});
test('B1.5 rejected/throwing persistence leaves world, wallet, revision and history unchanged; retry charges once',()=>{
 const w=world(),shop=newFurnitureShop(),editor=createFurnitureEditor(w,shop),snapshot=editor.state();
 const pose=surfacePlacementCandidates(w,dresser.instanceId,'top',0)[0];
 const tx=buyMarketItem(w,shop,child.itemDefinitionId,pose,options);assert.ok(tx.ok,tx.reason);
 for(const beforeCommit of [()=>false,()=>{throw Error('quota');}]){
  assert.equal(editor.transactMarket(tx,{beforeCommit}).reason,'save-failed');assert.deepEqual(editor.state(),snapshot);
 }
 let written;const result=editor.transactMarket(tx,{beforeCommit:(world,shop)=>{written=structuredClone({world,shop});return true;}});
 assert.ok(result.ok);assert.deepEqual({world:result.world,shop:result.shop},written);
 assert.equal(result.shop.credits,4880);assert.equal(result.world.instances.length,2);
 const beforeUndo=editor.state();assert.equal(editor.undo({beforeCommit:()=>false}).reason,'save-failed');assert.deepEqual(editor.state(),beforeUndo);
 assert.ok(editor.undo({beforeCommit:()=>true}).ok);assert.equal(editor.state().shop.credits,5000);
});
test('B1.5 household restore honors actual room height and recomputes damaged cached child coordinates',()=>{
 const w=world(),shop=newFurnitureShop(),pose=surfacePlacementCandidates(w,dresser.instanceId,'top',0)[0];
 const tx=buyMarketItem(w,shop,'plant.palm',pose,{...options,ceilingY:3.4});assert.ok(tx.ok,tx.reason);
 const root=newHousehold();root.world.furniture=tx.world;root.world.construction.wallHeightClass='tall';root.shop=tx.shop;
 const tall=loadHousehold(JSON.parse(JSON.stringify(root)));assert.equal(tall.world.furniture.instances[1].location,'home');
 const oldPrice=tall.world.furniture.instances[1].purchasePriceCredits;
 root.world.furniture.instances[1].x=NaN;
 const cached=loadHousehold(root);assert.equal(cached.world.furniture.instances[1].x,8);assert.equal(cached.world.furniture.instances[1].location,'home');
 root.world.construction.wallHeightClass='normal';const low=loadHousehold(root);
 assert.equal(low.world.furniture.instances[1].location,'storage');assert.equal(low.world.furniture.instances[1].purchasePriceCredits,oldPrice);assert.equal(low.shop.credits,tx.shop.credits);
});
test('B1.5 production adapters use shared plane draft, derived Y, and persistence before adoption',()=>{
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(game,/supportPlacementAtRay\(game\.world\.furniture/);
 assert.match(game,/furnitureSupportModel\.preview\(game\.world\.furniture/);
 assert.match(game,/node\.setPosition\(mounted\?\.x\?\?pose\.x,mounted\?\.y\?\?pose\.y\?\?0/);
 const market=game.slice(game.indexOf('const applyMarketTransaction='),game.indexOf("$('furnish-buy').addEventListener"));
 const persist=game.slice(game.indexOf('  function persistFurnitureEconomy('),game.indexOf('  const applyMarketTransaction='));
 assert.match(market,/editSession\.transactMarket\(transaction,candidate=>persistFurnitureEconomy\(candidate,finance,transaction\)\)/);
 assert.ok(persist.indexOf('writeGameCandidate(game)')>persist.indexOf('game.world.furniture=candidate.world'));
 assert.match(persist,/if\(!result.ok\)\{restore\(\);return false;\}/);
 assert.match(market,/if\(!result.ok\)\{editorFeedback\(editorMessage\(result.reason\),true\);return false;\}/);
 const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 assert.match(pages,/cp src\/furniture-attachments\.js src\/furniture-placeables\.js src\/furniture-support-picking\.js site\/src\//);
});
