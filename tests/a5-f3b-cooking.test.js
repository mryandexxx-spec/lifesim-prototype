import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor,tickHousehold,loadHousehold,furnitureAvailable} from '../src/household.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {enqueueAction} from '../src/action-queue.js';
import {cancelAdditionalResidentAction,validAdditionalAction,residentCollisionFree} from '../src/resident-activity-runtime.js';
import {grillAvailable,grillApproach,grillBusy} from '../src/grill-r1.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {kitchenRecipe,preparedKitchenMeals} from '../src/kitchen.js';
const id='resident_3';
const clone=x=>JSON.parse(JSON.stringify(x));
function home(){
 let r=withPopulation();
 r.world.furniture.instances.push(
 {instanceId:'shop-prep-901',prefabId:'prep',itemDefinitionId:'prep.oak',x:9.2,z:1.5,yaw:0,location:'home'},
 {instanceId:'shop-stove-902',prefabId:'stove',itemDefinitionId:'stove.copper',x:11.3,z:1.5,yaw:0,location:'home'});
 return r;
}
function stage(root,actor,kind,goal,expected){
 // Stage isolation: start at the genuine approach; native arrival still runs.
 assert.ok(goal);
 assert.ok(residentCollisionFree(root,id,goal));
 actor.position={x:goal.x,z:goal.z};
 tickHousehold(root,.1);
 assert.equal(actor.action?.phase,'using');
 assert.equal(actor.action[kind+'Stage'],expected);
}
test('F3B cook: real FIFO admission, phases, shared stock, save/reload, one batch',()=>{
 let r=home(),a=getActor(r,id);
 const stove='shop-stove-902',recipe='cook.soup',before=r.kitchen.pantry.vegetables;
 const fridge=furnitureActionApproach(r.world,'fridge');
 assert.ok(residentCollisionFree(r,id,fridge));a.position={...fridge};
 assert.ok(enqueueAction(r.actionQueues,id,{type:'object',actionId:'cook',targetInstanceId:stove,recipeId:recipe}));
 tickHousehold(r,.1);
 assert.equal(a.action?.cookStage,'toFridge');
 assert.equal(furnitureAvailable(r,'fridge','alex'),false);
 assert.equal(furnitureAvailable(r,'cook','mira',stove),false);
 stage(r,a,'cook',fridge,'taking');tickHousehold(r,5);
 assert.equal(a.action?.cookStage,'toPrep');
 stage(r,a,'cook',furnitureActionApproach(r.world,'prep',a.action.prepInstanceId),'preparing');tickHousehold(r,8);
 stage(r,a,'cook',furnitureActionApproach(r.world,'cook',stove),'cooking');
 tickHousehold(r,5);
 assert.ok(a.skills.xpById.cooking>0);
 r=loadHousehold(clone(r));a=getActor(r,id);
 assert.equal(a.action?.cookStage,'cooking');
 tickHousehold(r,kitchenRecipe(recipe).cookMinutes);
 assert.equal(a.action?.cookStage,'toFridgeStore');
 assert.equal(r.kitchen.pantry.vegetables,before);
 stage(r,a,'cook',furnitureActionApproach(r.world,'fridge'),'storing');
 tickHousehold(r,6);
 assert.equal(a.action,null);
 assert.equal(r.kitchen.pantry.vegetables,before-2);
 assert.equal(preparedKitchenMeals(r.kitchen).find(x=>x.recipeId===recipe)?.portions,3);
 tickHousehold(r,10);
 assert.equal(r.kitchen.pantry.vegetables,before-2);
});
test('F3B grill: placed grill, shared reservation, cancellation and no duplicate stock',()=>{
 let r=home();
 const proposed=previewOutdoorFeatureEdit(r,{operation:'place',itemId:'garden.grill',pose:{x:19,z:8,yaw:0}});
 assert.ok(proposed.ok,proposed.reason);
 const committed=commitOutdoorFeatureEdit(r,proposed);assert.ok(committed.ok,committed.reason);
 r=committed.root;
 const grill=r.world.outdoors.features.find(x=>x.itemId==='garden.grill').instanceId;
 const a=getActor(r,id),goal=grillApproach(r.world,grill),before=r.kitchen.pantry.vegetables;
 assert.ok(goal);a.position={...goal};
 const command={type:'grill',instanceId:grill,recipeId:'grill.vegetables'};
 assert.ok(enqueueAction(r.actionQueues,id,command));tickHousehold(r,.1);
 assert.equal(a.action?.id,'grill');
 assert.equal(grillAvailable(r,'alex',grill),false);
 assert.equal(grillBusy(r,grill),true);
 assert.equal(furnitureAvailable(r,'fridge','mira'),false);
 stage(r,a,'grill',goal,'cooking');
 assert.ok(cancelAdditionalResidentAction(r,id));
 assert.equal(r.kitchen.pantry.vegetables,before);
 assert.ok(enqueueAction(r.actionQueues,id,command));tickHousehold(r,.1);
 stage(r,a,'grill',goal,'cooking');tickHousehold(r,30);
 assert.equal(a.action?.grillStage,'toFridgeStore');
 stage(r,a,'grill',furnitureActionApproach(r.world,'fridge'),'storing');tickHousehold(r,6);
 assert.equal(a.action,null);
 assert.equal(r.kitchen.pantry.vegetables,before-2);
 assert.equal(preparedKitchenMeals(r.kitchen).find(x=>x.recipeId==='grill.vegetables')?.portions,3);
});
test('F3B cooking stages reject forged phase/recipe and use live game UI',()=>{
 assert.equal(validAdditionalAction({id:'cook',phase:'using',elapsed:0,automatic:false,targetInstanceId:'x',prepInstanceId:'y',recipeId:'cook.soup',cookStage:'toFridge'}),false);
 assert.equal(validAdditionalAction({id:'grill',phase:'using',elapsed:0,automatic:false,targetInstanceId:'out-1',recipeId:'cook.soup',grillStage:'cooking'}),false);
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 // The common object sheet now handles every resident, with native stock,
 // skill, fixture and recipient checks rather than the removed CAS picker.
 assert.ok(s.includes("actionId:'cook',recipeId:$('cooking-recipe-select').value"));
 assert.ok(s.includes("const recipes=Object.values(GRILL_RECIPES).map(recipe=>"));
 assert.ok(s.includes("command:{type:'grill',instanceId:feature.instanceId,"));
 assert.ok(s.includes("recipeId:recipe.id}"));
 assert.ok(s.includes("canGrillRecipe(game.kitchen,command.recipeId,level)"));
 assert.ok(s.includes("scheduleCommand(command,offer.residentId)"));
 assert.ok(s.includes("function scheduleCommand(command,residentId=activeHudResident())"));
});

import {residentMealSequence,setHouseholdAutonomy} from '../src/household.js';
import {startAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
test('CAS LP09 chooses stocked recipe using existing kitchen policy, never spends on admission',()=>{
 let r=home(),a=getActor(r,id);setHouseholdAutonomy(r,true);
 r.world.furniture.instances.push(
 {instanceId:'shop-diningtable-904',prefabId:'diningtable',itemDefinitionId:'diningtable.farm',x:6.8,z:-1.5,yaw:0,location:'home'},
 {instanceId:'shop-chair-905',prefabId:'chair',itemDefinitionId:'chair.loft',x:6.8,z:.75,yaw:0,location:'home'});
 r.minutes=10*60;
 for(const who of ['alex','mira','resident_4'])getActor(r,who).autonomy.nextAt=r.minutes+999;
 Object.assign(a.needs,{hunger:42,energy:90,bladder:90,hygiene:90,fun:90,social:90});
 a.mind.wish=null;a.autonomy.nextAt=0;a.position=furnitureActionApproach(r.world,'fridge');
 const before=clone(r.kitchen.pantry),intent=residentMealSequence(r,id,'fridge');
 assert.equal(intent?.actionId,'cook');
 assert.ok(startAdditionalResidentAutonomy(r,id,residentMealSequence));assert.equal(a.action?.id,'cook');assert.equal(a.action.automatic,true);
 assert.deepEqual(r.kitchen.pantry,before);
 r=loadHousehold(clone(r));a=getActor(r,id);assert.equal(a.action?.automatic,true);assert.equal(a.action?.recipeId,intent.recipeId);
 // Real stage arrivals and time credit; no automatic purchase or settlement on admission.
 stage(r,a,'cook',furnitureActionApproach(r.world,'fridge'),'taking');tickHousehold(r,5);
 stage(r,a,'cook',furnitureActionApproach(r.world,'prep',a.action.prepInstanceId),'preparing');tickHousehold(r,8);
 stage(r,a,'cook',furnitureActionApproach(r.world,'cook',a.action.targetInstanceId),'cooking');
 tickHousehold(r,kitchenRecipe(intent.recipeId).cookMinutes);
 assert.equal(a.action?.cookStage,'toFridgeStore');assert.deepEqual(r.kitchen.pantry,before);
 stage(r,a,'cook',furnitureActionApproach(r.world,'fridge'),'storing');tickHousehold(r,6);
 assert.equal(a.action,null);
 for(const [key,amount] of Object.entries(kitchenRecipe(intent.recipeId).requires))assert.equal(r.kitchen.pantry[key],before[key]-amount);
 assert.equal(preparedKitchenMeals(r.kitchen).find(x=>x.recipeId===intent.recipeId)?.portions,kitchenRecipe(intent.recipeId).portions);
 const after=clone(r.kitchen.pantry);tickHousehold(r,1);assert.deepEqual(r.kitchen.pantry,after);
});
