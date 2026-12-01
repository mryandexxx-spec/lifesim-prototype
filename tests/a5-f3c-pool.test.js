import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor,tickHousehold,loadHousehold} from '../src/household.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {enqueueAction} from '../src/action-queue.js';
import {canBeginPoolSwim,beginPoolSwim,arrivePoolApproach} from '../src/pool-swim-runtime.js';
import {poolActionStatus} from '../src/pool-touch-policy.js';
import {poolSwimVisualFrame} from '../src/pool-swim-visual.js';
import {isWalkable} from '../src/navigation.js';
import {cancelAdditionalResidentAction,residentCollisionFree} from '../src/resident-activity-runtime.js';
const id='resident_3',cell=outdoorCellAt(18.25,8.25),request={type:'pool',poolId:'pool-1',actionId:'swim'};
function home(width=4){
 const r=withPopulation();
 r.world.outdoors={...r.world.outdoors,revision:r.world.outdoors.revision+1,
  pools:[{poolId:'pool-1',cells:Array.from({length:width*4},(_,i)=>cell+Math.floor(i/width)*64+i%width)}],
  poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}]};
 return r;
}
function reach(r,id,stage){
 for(let i=0;i<100&&getActor(r,id).action?.stage!==stage;i++)tickHousehold(r,1);
 assert.equal(getActor(r,id).action?.stage,stage);
}
test('CAS pool FIFO, actual dry arrival, native wet path, reload and safe cancellation',()=>{
 let r=home(),a=getActor(r,id);
 assert.equal(poolActionStatus(r,id,'pool-1').available,true);
 assert.ok(enqueueAction(r.actionQueues,id,{...request,queuedAt:r.minutes}));
 tickHousehold(r,.1);assert.equal(a.action?.stage,'approaching');
 const goal=a.action.dryApproach;assert.ok(residentCollisionFree(r,id,goal));a.position={...goal};
 reach(r,id,'swimming');assert.ok(poolSwimVisualFrame(r.world,a.action));
 tickHousehold(r,7);assert.equal(a.action.waterElapsed,7);
 r=loadHousehold(structuredClone(r));a=getActor(r,id);
 assert.equal(a.action?.waterElapsed,7);
 tickHousehold(r,1);assert.equal(a.action.waterElapsed,8);
 assert.ok(cancelAdditionalResidentAction(r,id));assert.equal(a.action.stage,'exiting');
 const fun=a.needs.fun;
 for(let i=0;i<160&&a.action;i++)tickHousehold(r,1);
 assert.equal(a.action,null);assert.ok(isWalkable(a.position.x,a.position.z,r.world));assert.ok(a.needs.fun<=fun);
});
test('CAS pool reserves shared lane and ladder against legacy and other new residents',()=>{
 const r=home(2),a=getActor(r,id),plan=beginPoolSwim(r,id,request);
 assert.ok(plan);a.position={...plan.action.dryApproach};assert.ok(arrivePoolApproach(r,id));reach(r,id,'swimming');
 assert.equal(canBeginPoolSwim(r,'alex',request),false);
 assert.equal(canBeginPoolSwim(r,'resident_4',request),false);
});
test('pool UI uses actual native requests and visual frame',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 // The common 3D water/fixture menu binds the selected resident and exact
 // pool/fixture IDs, and sends the native typed command on confirmation.
 const menu=s.slice(s.indexOf('const openPoolActionMenu='),s.indexOf('const openGroundWalkMenu='));
 const offer=s.slice(s.indexOf('const offerWorldAction='),s.indexOf('const openPoolActionMenu='));
 const confirm=s.slice(s.indexOf('const confirmWorldOffer='),s.indexOf('const offerWorldAction='));
 for(const fragment of ["const residentId=activeHudResident(),actionId=kind==='board'?'jump':'swim'","poolActionStatus(game,residentId,poolId,{actionId,fixtureId})","const command={type:'pool',poolId,actionId,...(fixtureId?{fixtureId}:{})}","command,null,{","primaryAvailable:status.available","primaryReason:status.reason"])assert.ok(menu.includes(fragment),fragment);
 assert.ok(offer.includes("groundWalkOffer={residentId:activeHudResident(),command,instanceId,"));
 assert.ok(confirm.includes("if(offer.residentId!==activeHudResident())"));
 assert.ok(confirm.includes("scheduleCommand(command,offer.residentId)"));
 assert.ok(s.includes("confirmWorldOffer(groundWalkOffer,groundWalkOffer?.command)"));
 assert.ok(s.includes("openPoolActionMenu(point,poolId)"));
 assert.ok(s.includes("openPoolActionMenu(pos,target.poolId,{"));
 assert.ok(s.includes("poolActionStatus(game,residentId,command.poolId,"));
 assert.ok(s.includes('poolSwimVisualFrame(game.world,getActor(game,id)?.action)'));
});

import {poolAutoDraw,poolAutoChance} from '../src/pool-autonomy.js';
import {setHouseholdAutonomy} from '../src/household.js';
import {startAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
for(const mode of ['disable','manual'])test('CAS autonomous swim: '+mode+' requests safe wet exit, survives reload and consumes one daily slot',()=>{
 let r=home(),a=getActor(r,id);setHouseholdAutonomy(r,true);
 let now=null;
 for(let d=0;d<40&&now===null;d++)for(let hour=9;hour<19;hour+=3){
   const t=d*1440+hour*60;
   if(poolAutoDraw(id,Math.floor(t/180),'pool-1')<poolAutoChance(a.personality)){now=t;break;}
 }
 assert.notEqual(now,null);r.minutes=now;
 for(const who of ['alex','mira','resident_4'])getActor(r,who).autonomy.nextAt=now+999;
 Object.assign(a.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:95,social:95});
 a.mind.wish=null;a.mind.mood.value=90;a.autonomy.nextAt=0;
 assert.ok(startAdditionalResidentAutonomy(r,id));assert.equal(a.action?.id,'swim');assert.equal(a.action.automatic,true);
 assert.equal(r.poolAutoRoutine.byResident[id].count,1);
 a.position={...a.action.dryApproach};reach(r,id,'swimming');tickHousehold(r,2);
 r=loadHousehold(structuredClone(r));a=getActor(r,id);
 assert.equal(a.action?.automatic,true);assert.equal(r.poolAutoRoutine.byResident[id].count,1);
 if(mode==='disable')setHouseholdAutonomy(r,false);
 else assert.ok(enqueueAction(r.actionQueues,id,{type:'move',x:a.position.x,z:a.position.z}));
 tickHousehold(r,.1);assert.ok(['exiting','recovering'].includes(a.action?.stage));assert.ok(a.action.exitRequested);
 r=loadHousehold(structuredClone(r));a=getActor(r,id);assert.ok(a.action?.exitRequested);
 for(let i=0;i<160&&a.action?.id==='swim';i++)tickHousehold(r,1);
 assert.notEqual(a.action?.id,'swim');assert.ok(isWalkable(a.position.x,a.position.z,r.world));
 assert.equal(r.poolAutoRoutine.byResident[id].count,1);
});


import {poolWishCommand} from '../src/pool-touch-policy.js';
test('CAS pool wish and first-swim memory settle only after a complete safe dry exit and persist',()=>{
 let r=home(),a=getActor(r,id);
 Object.assign(a.needs,{energy:95,bladder:95,hunger:95,fun:50});
 a.mind.wish={id:'pool.swim',since:r.minutes,until:r.minutes+480};
 const snapshot=JSON.stringify(r),cmd=poolWishCommand(r,id);
 assert.deepEqual(cmd,request);assert.equal(JSON.stringify(r),snapshot);
 assert.ok(enqueueAction(r.actionQueues,id,cmd));tickHousehold(r,.1);
 a.position={...a.action.dryApproach};reach(r,id,'swimming');
 tickHousehold(r,20);assert.equal(a.mind.wish.id,'pool.swim');assert.ok(!Number.isFinite(a.poolFirstSwimAt));
 r=loadHousehold(structuredClone(r));a=getActor(r,id);assert.equal(a.mind.wish.id,'pool.swim');
 for(let i=0;i<160&&a.action;i++)tickHousehold(r,1);
 assert.equal(a.action,null);assert.ok(isWalkable(a.position.x,a.position.z,r.world));
 assert.notEqual(a.mind.wish.id,'pool.swim');assert.equal(a.poolFirstSwimAt,r.minutes);
 assert.equal(a.mind.poolRecallAt,r.minutes);assert.equal(a.mind.memories.filter(m=>m.id==='pool.firstSwim').length,1);
 assert.ok(!Number.isFinite(r.poolFirstSwimAt));assert.ok(!Number.isFinite(getActor(r,'resident_4').poolFirstSwimAt));
 r=loadHousehold(structuredClone(r));a=getActor(r,id);assert.equal(a.poolFirstSwimAt,r.minutes);
 assert.equal(a.mind.poolRecallAt,r.minutes);tickHousehold(r,1);
 assert.equal(a.mind.memories.filter(m=>m.id==='pool.firstSwim').length,1);
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.ok(source.includes('const live=poolWishCommand(game,id)'));
});
