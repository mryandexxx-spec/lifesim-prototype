import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor,tickHousehold,loadHousehold,furnitureAvailable,nearestAvailableDiningTable} from '../src/household.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {diningSeatApproach} from '../src/dining.js';
import {enqueueAction} from '../src/action-queue.js';
import {cancelAdditionalResidentAction,validAdditionalAction,residentCollisionFree} from '../src/resident-activity-runtime.js';
import {finishKitchenRecipe,kitchenSummary} from '../src/kitchen.js';
const id='resident_3',table='shop-diningtable-904',chair='shop-chair-905';
function fixture(){
 const r=withPopulation();
 r.world.furniture.instances.push(
 {instanceId:table,prefabId:'diningtable',itemDefinitionId:'diningtable.farm',x:6.8,z:-1.5,yaw:0,location:'home'},
 {instanceId:chair,prefabId:'chair',itemDefinitionId:'chair.loft',x:6.8,z:.75,yaw:0,location:'home'});
 assert.ok(finishKitchenRecipe(r.kitchen,'cook.soup',0));
 return r;
}
function position(r,a,p){assert.ok(p);assert.ok(residentCollisionFree(r,id,p));a.position={x:p.x,z:p.z};}
test('CAS dining: exact seat reservation, portions only on arrival, reload and dirty dish once',()=>{
 let r=fixture(),a=getActor(r,id);
 const fridge=furnitureActionApproach(r.world,'fridge');
 position(r,a,fridge);
 assert.equal(nearestAvailableDiningTable(r,id)?.instanceId,table);
 assert.ok(enqueueAction(r.actionQueues,id,{type:'object',actionId:'dining',autoTable:true,recipeId:'cook.soup'}));
 tickHousehold(r,.1);
 assert.equal(a.action?.diningStage,'toFridge');
 assert.equal(a.action.diningSeatInstanceId,chair);
 assert.equal(furnitureAvailable(r,'seat','alex',chair),false);
 assert.equal(furnitureAvailable(r,'fridge','mira'),false);
 tickHousehold(r,.1);
 assert.equal(a.action?.diningStage,'taking');
 tickHousehold(r,10);
 assert.equal(a.action?.diningStage,'toSeat');
 assert.equal(kitchenSummary(r.kitchen).prepared,3);
 position(r,a,diningSeatApproach(r.world,table,chair));
 tickHousehold(r,.1);
 assert.equal(a.action?.diningStage,'eating');
 assert.equal(a.action.portionTaken,true);
 assert.equal(kitchenSummary(r.kitchen).prepared,2);
 r=loadHousehold(structuredClone(r));a=getActor(r,id);
 assert.equal(a.action?.portionTaken,true);
 tickHousehold(r,60);
 assert.equal(a.action,null);
 assert.equal(kitchenSummary(r.kitchen).prepared,2);
 assert.equal(r.kitchen.dirtyDishes,1);
 tickHousehold(r,10);assert.equal(r.kitchen.dirtyDishes,1);
});
test('CAS dining cancel before arrival does not spend portion',()=>{
 const r=fixture(),a=getActor(r,id);position(r,a,furnitureActionApproach(r.world,'fridge'));
 assert.ok(enqueueAction(r.actionQueues,id,{type:'object',actionId:'dining',autoTable:true,recipeId:'cook.soup'}));
 tickHousehold(r,.1);assert.ok(cancelAdditionalResidentAction(r,id));
 assert.equal(kitchenSummary(r.kitchen).prepared,3);
 assert.equal(furnitureAvailable(r,'seat','alex',chair),true);
 assert.equal(validAdditionalAction({id:'dining',phase:'walking',automatic:false,elapsed:0,targetInstanceId:table,diningSeatInstanceId:chair,diningStage:'eating'}),false);
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.ok(s.includes("scheduleCommand({type:'object',actionId:'dining',autoTable:true,recipeId})"));
 assert.ok(s.includes('nearestAvailableDiningTable(game,residentId)'));
 assert.ok(s.includes('function scheduleCommand(command,residentId=activeHudResident())'));
 assert.ok(s.includes('targetId:target,elapsed:action.elapsed'));
});

import {residentMealSequence,setHouseholdAutonomy} from '../src/household.js';
import {startAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
test('CAS LP09 autonomous prepared meal uses real serving, survives v1 and settles once',()=>{
 let r=fixture(),a=getActor(r,id);setHouseholdAutonomy(r,true);
 for(const who of ['alex','mira','resident_4']){const p=getActor(r,who);p.autonomy.nextAt=r.minutes+999;Object.assign(p.needs,{hunger:90,energy:90,bladder:90,hygiene:90,fun:90,social:90});}
 Object.assign(a.needs,{hunger:18,energy:90,bladder:90,hygiene:90,fun:90,social:90});
 a.autonomy.nextAt=0;a.mind.wish=null;position(r,a,furnitureActionApproach(r.world,'fridge'));
 assert.equal(residentMealSequence(r,id,'fridge')?.actionId,'dining');
 assert.ok(startAdditionalResidentAutonomy(r,id,residentMealSequence));
 assert.equal(a.action?.id,'dining');assert.equal(a.action.automatic,true);
 assert.equal(kitchenSummary(r.kitchen).prepared,3);
 tickHousehold(r,.1);tickHousehold(r,10);
 position(r,a,diningSeatApproach(r.world,table,chair));tickHousehold(r,.1);
 assert.equal(a.action?.portionTaken,true);assert.equal(kitchenSummary(r.kitchen).prepared,2);
 r=loadHousehold(structuredClone(r));a=getActor(r,id);
 assert.equal(a.action?.automatic,true);assert.equal(a.action?.portionTaken,true);
 tickHousehold(r,31);assert.equal(r.kitchen.dirtyDishes,1);assert.equal(kitchenSummary(r.kitchen).prepared,2);
});
