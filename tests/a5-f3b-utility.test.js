import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor,tickHousehold,loadHousehold,furnitureAvailable} from '../src/household.js';
import {settlePhysicalDishWash} from '../src/kitchen.js';
import {ACTIONS} from '../src/simulation.js';
import {resolveActionFurniture,furnitureActionApproach} from '../src/furniture-catalog.js';
import {enqueueAction,pendingActions} from '../src/action-queue.js';
import {cancelAdditionalResidentAction,residentCollisionFree} from '../src/resident-activity-runtime.js';
import {switchLampAtArrival,lampIsOn} from '../src/furniture-interactions.js';
import {CAS_ACTIONS} from '../src/resident-hud.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const id='resident_3';
function home(){
 const root=withPopulation();
 root.world.furniture.instances.push(
 {instanceId:'shop-sink-903',prefabId:'sink',itemDefinitionId:'sink.farm',x:13,z:1.5,yaw:0,location:'home'},
 {instanceId:'shop-floorlamp-906',prefabId:'floorlamp',itemDefinitionId:'floorlamp.simple',x:9,z:1.5,yaw:0,location:'home'});
 return root;
}
test('F3B shared sink settlement requires a real completed use and consumes the completion once',()=>{
 const root=home(), actor=getActor(root,id), sink=resolveActionFurniture(root.world,'wash');
 assert.ok(sink);
 root.kitchen.dirtyDishes=7;
 actor.position=furnitureActionApproach(root.world,'wash',sink.instanceId);
 assert.ok(actor.position);
 const a={id:'wash',phase:'using',targetInstanceId:sink.instanceId,elapsed:ACTIONS.wash.duration};
 actor.action=null;actor.event=ACTIONS.wash.label+' — готово';
 assert.equal(settlePhysicalDishWash(root,actor,a,ACTIONS.wash),3);
 assert.equal(root.kitchen.dirtyDishes,4);
 assert.equal(settlePhysicalDishWash(root,actor,a,ACTIONS.wash),0);
 actor.event=ACTIONS.wash.label+' — готово';actor.position={x:0,z:0};
 assert.equal(settlePhysicalDishWash(root,actor,a,ACTIONS.wash),0);
 assert.equal(root.kitchen.dirtyDishes,4);
});
test('F3B actual extra-resident FIFO sink lifecycle: reservation, reload, cancellation and exactly one settlement',()=>{
 let root=home();const sink=resolveActionFurniture(root.world,'wash');assert.ok(sink);
 const goal=furnitureActionApproach(root.world,'wash',sink.instanceId);assert.ok(goal);
 root.kitchen.dirtyDishes=7;
 // Use the actual installed sink and a collision-safe starting approach.
 const actor=getActor(root,id);assert.ok(residentCollisionFree(root,id,goal));actor.position={...goal};
 const wallet=root.shop.credits;
 assert.ok(enqueueAction(root.actionQueues,id,{type:'object',actionId:'wash',targetInstanceId:sink.instanceId}));
 tickHousehold(root,.1);assert.equal(actor.action?.id,'wash');
 assert.equal(furnitureAvailable(root,'wash','alex',sink.instanceId),false);
 assert.equal(root.kitchen.dirtyDishes,7);
 for(let i=0;i<20&&actor.action?.phase!=='using';i++)tickHousehold(root,.2);
 assert.equal(actor.action?.phase,'using');
 assert.equal(root.kitchen.dirtyDishes,7);
 assert.ok(cancelAdditionalResidentAction(root,id));
 assert.equal(root.kitchen.dirtyDishes,7);
 assert.ok(enqueueAction(root.actionQueues,id,{type:'object',actionId:'wash',targetInstanceId:sink.instanceId}));
 tickHousehold(root,.1);tickHousehold(root,.2);
 root=loadHousehold(clone(root));const restored=getActor(root,id);
 assert.equal(restored.action?.id,'wash');
 for(let i=0;i<180&&restored.action;i++)tickHousehold(root,.2);
 assert.equal(restored.action,null);
 assert.equal(root.kitchen.dirtyDishes,4);
 assert.equal(root.shop.credits,wallet);
 assert.equal(pendingActions(root.actionQueues,id).length,0);
 tickHousehold(root,1);assert.equal(root.kitchen.dirtyDishes,4);
});
test('F2/F3 UI surfaces existing G2 chair and native utility commands',()=>{
 for(const id of ['seat','lamp','prep','wash','dresser','wardrobe'])assert.ok(CAS_ACTIONS.some(([key])=>key===id));
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 // The shared 3D object menu replaced the removed CAS-only action list.
 assert.match(source,/else if\(target\?\.kind==='object'\)select\(target\.id,target\.instanceId\)/);
 assert.match(source,/return \{kind:'object',id:p\.actionId,instanceId:item\.instanceId/);
 const button=source.slice(source.indexOf("$('action-button').addEventListener('click'"),source.indexOf('// F4G.2: fridge pop-up'));
 assert.match(button,/\{type:'object',actionId:selected,\s*\.\.\.\(selectedFurnitureInstanceId\?\{targetInstanceId:selectedFurnitureInstanceId\}:\{\}\)\}/);
 assert.match(button,/if \(scheduleCommand\(command\)\) \{\s*select\(null\)/);
 const dispatch=source.slice(source.indexOf('function scheduleCommand('),source.indexOf('// A manual task has authority over the addressed person'));
 assert.match(dispatch,/residentId=activeHudResident\(\)/);
 assert.match(dispatch,/resolveActionFurniture\(game.world,actionId,command.targetInstanceId\)/);
 assert.match(dispatch,/if\(!target\)\{toast/);
 assert.match(dispatch,/command=\{\.\.\.command,targetInstanceId:target.instanceId\}/);
 assert.match(dispatch,/command.type==='object'&&actionId==='wash'&&\!\(game.kitchen\?\.dirtyDishes>0\)/);
 // Owner qualification binds the native actor and target before the sole enqueue.
 const owner=source.slice(source.indexOf('function localCommandOwner('),source.indexOf('function queueLocalSocial('));
 assert.match(owner,/return captureLocalCommandOwner\(game,id,legacyOwnerTopology\.mapping\)/);
 assert.match(owner,/return qualifyLocalInteraction\(localCommandOwner\(id\),game,legacyOwnerTopology\.mapping,command\)/);
 assert.match(dispatch,/const admitted=qualifiedLocalCommand\(residentId,queued\);\s*if\(!admitted\.ok\)\{[^\n]*return false;\}\s*const task=enqueueAction\(game\.actionQueues,admitted\.residentId,admitted\.command\);/);
 assert.equal((dispatch.match(/\benqueueAction\(/g)||[]).length,1,'qualified payload is the sole queue ingress');
 assert.ok(source.includes("$('action-button').disabled=id==='wash'&&!(game.kitchen?.dirtyDishes>0)"));
 assert.match(source,/residentIdsForSimulation\(game\)\.map\(id=>getActor\(game,id\)\)/);
 assert.match(source,/const active=Boolean\(actor\)&&item\.location==='home'&&!furnishMode/);
});

import {setHouseholdAutonomy} from '../src/household.js';
import {startAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
test('CAS autonomous housekeeping uses one real sink and honors FIFO and urgent care',()=>{
 let r=home(),a=getActor(r,id);setHouseholdAutonomy(r,true);
 for(const who of ['alex','mira','resident_4'])getActor(r,who).autonomy.nextAt=r.minutes+999;
 Object.assign(a.needs,{hunger:90,energy:90,bladder:90,hygiene:90,fun:90,social:90});
 a.mind.wish=null;a.autonomy.nextAt=0;r.kitchen.dirtyDishes=7;
 a.position=furnitureActionApproach(r.world,'wash','shop-sink-903');
 assert.ok(startAdditionalResidentAutonomy(r,id));assert.equal(a.action?.id,'wash');assert.equal(a.action.automatic,true);
 assert.equal(r.kitchen.dirtyDishes,7);assert.equal(furnitureAvailable(r,'wash','alex','shop-sink-903'),false);
 tickHousehold(r,.1);r=loadHousehold(clone(r));a=getActor(r,id);
 assert.equal(a.action?.automatic,true);tickHousehold(r,14);
 assert.equal(r.kitchen.dirtyDishes,4);
 a.autonomy.nextAt=0;a.needs.hunger=8;r.kitchen.dirtyDishes=7;
 assert.ok(startAdditionalResidentAutonomy(r,id));assert.equal(a.action?.id,'fridge');
});
