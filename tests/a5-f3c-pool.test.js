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
 assert.ok(s.includes("scheduleCommand({type:'pool',poolId:poolPicker.value,actionId:'swim'},id)"));
 assert.ok(s.includes('poolSwimVisualFrame(game.world,getActor(game,id)?.action)'));
});
