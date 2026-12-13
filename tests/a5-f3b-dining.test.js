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

import {kitchenMotionFrame,mealArms,spoonPath,cookedTransfer} from '../src/a5-kitchen-motion.mjs';
import * as pc from 'playcanvas';

test('spoon follows one verified dining pair and one taken portion',()=>{
 const r=fixture(),a=getActor(r,id);
 a.action={id:'dining',phase:'using',diningStage:'eating',portionTaken:true,
  targetInstanceId:table,diningSeatInstanceId:chair,elapsed:3.1};
 const snapshot=JSON.stringify(r),s=kitchenMotionFrame(r.world,a);
 assert.equal(s.frame.seatId,chair);assert.equal(s.frame.targetId,table);
 for(const bad of [{phase:'walking'},{diningSeatInstanceId:table},{portionTaken:false},{targetInstanceId:null},{diningSeatInstanceId:null},{targetInstanceId:'missing'}]){
  assert.equal(kitchenMotionFrame(r.world,{...a,action:{...a.action,...bad}}),null);
 }
 assert.equal(JSON.stringify(r),snapshot);
 assert.equal(mealArms(pc,{base:{},model:{},bones:[]}),null);
});

test('scoop and bite are phase locked to actual dish and face at all four headings',()=>{
 const v=(x,y,z)=>new pc.Vec3(x,y,z);
 for(const yaw of [0,90,180,270]){
  const turn=new pc.Quat().setFromEulerAngles(0,yaw,0);
  const rotate=(...args)=>turn.transformVector(v(...args));
  const plate=rotate(0,.873,.38),head=rotate(0,1.39,.015),shoulder=rotate(-.19,1.2,0);
  const front=rotate(0,0,1),right=rotate(-1,0,0);
  const at=t=>spoonPath(pc,plate,head,shoulder,front,right,t);
  assert.ok(at(0).bowl.distance(plate)<.075);
  assert.ok(at(1.55).bowl.distance(rotate(0,1.29,.15))<1e-6);
  assert.ok(at(0).bowl.distance(at(3.1).bowl)<1e-6);
  for(let i=0;i<94;i++){
   const {forward,normal,across}=at(i/30);
   for(const axis of [forward,normal,across])assert.ok(Math.abs(axis.length()-1)<1e-6);
   assert.ok(Math.abs(forward.dot(across))<1e-6);
  }
 }
});

test('cooking and grilling transfer one dish, only through their own active phase',()=>{
 for(const id of ['cook','grill']){
  const key=id+'Stage',action={id,phase:'walking',elapsed:0,targetInstanceId:'station',[key]:'toFridgeStore'};
  assert.equal(cookedTransfer(action).placement,0);
  assert.equal(cookedTransfer({...action,targetInstanceId:null}),null);
  assert.equal(cookedTransfer({...action,phase:'using'}),null);
  action[key]='storing';assert.equal(cookedTransfer(action),null);
  action.phase='using';
  let last=0;
  for(let i=0;i<=60;i++){
   const copy={...action,elapsed:i/10},snapshot=JSON.stringify(copy);
   const {placement}=cookedTransfer(copy);assert.ok(placement>=last&&placement<=1);
   assert.equal(JSON.stringify(copy),snapshot);last=placement;
  }
  assert.equal(last,1);
 }
 for(const a of [null,{id:'cook',phase:'walking',cookStage:'toPrep'},{id:'grill',phase:'using',cookStage:'storing'}])assert.equal(cookedTransfer(a),null);
});

test('both measured palms support a level tray, release and restore without drift',()=>{
 const base=new pc.GraphNode('rig'),bones=[];
 const add=(parent,name,x,y,z)=>{
  const n=new pc.GraphNode(name);parent.addChild(n);n.setLocalPosition(x,y,z);bones.push(n);return n;
 };
 add(base,'head',0,1.77,0);
 const palms=[];
 for(const suffix of ['L','R']){
  const sign=suffix==='L'?1:-1;
  const upper=add(base,'upperarm01.'+suffix,.18*sign,1.5,0);
  const lower=add(upper,'lowerarm01.'+suffix,0,-.28,0);
  const hand=add(lower,'wrist.'+suffix,0,-.26,.04);
  const fingers=[2,3,4,5].map(i=>add(hand,'finger'+i+'-1.'+suffix,sign*(i-3.5)*.021,0,.082));
  palms.push(()=>{
   const wrist=hand.getPosition(),pts=fingers.map(b=>b.getPosition());
   const fwd=pts.reduce((s,p)=>s.add(p),new pc.Vec3()).mulScalar(.25).sub(wrist);
   const normal=new pc.Vec3().cross(fwd,pts[0].clone().sub(pts[3])).normalize().mulScalar(-sign);
   return normal.mulScalar(.063*.16).add(wrist).add(fwd.mulScalar(.72));
  });
 }
 const solver=mealArms(pc,{model:base,base,bones}),tray=new pc.GraphNode('tray'),food=new pc.GraphNode('food');
 tray.setLocalScale(.37,.045,.30);
 const shelf={x:.12,y:1.26,z:.46};
 const rotations=()=>bones.map(b=>b.getLocalRotation().toArray());
 for(const yaw of [0,90,180,270]){
  base.setEulerAngles(0,yaw,0);
  const before=rotations();
  for(let i=0;i<4;i++){
   assert.ok(solver.carry({tray,food},{progress:0,placement:0},shelf));
   for(const palm of palms){
    const p=tray.getWorldTransform().clone().invert().transformPoint(palm());
    assert.ok(Math.abs(Math.abs(p.x)-.5)<.023&&Math.abs(p.y+.5)<.001&&Math.abs(p.z)<.001,p.toString());
   }
  }
  solver.release();assert.deepEqual(rotations(),before);
  assert.ok(solver.carry({tray,food},{progress:.6,placement:1},shelf));
  assert.ok(tray.getPosition().distance(shelf)<1e-6);
  assert.deepEqual(rotations(),before);
 }
 assert.equal(solver.carry({tray,food},null,shelf),false);
 assert.equal(solver.carry({tray,food},{placement:0},null),false);
 base.removeChild(base.findByName('upperarm01.L'));
 assert.equal(solver.carry({tray,food},{placement:0},shelf),false);
});
