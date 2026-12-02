import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold} from '../src/household.js';
import {newGame} from '../src/simulation.js';
import {poolFixtureSite} from '../src/pool-equipment.js';
import {isWalkable,ACTOR_RADIUS} from '../src/navigation.js';
import {beginPoolSwim,arrivePoolApproach,advancePoolSwim,requestPoolExit,poolOccupiesDryPosition,validateCheckpointPoolSwim} from '../src/pool-swim-runtime.js';
import {residentCollisionFree,residentSegmentClear,advanceExtraPosition} from '../src/resident-activity-runtime.js';

const id='resident_3';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function fixture(){
  const root=newHousehold(),actor=newGame();
  root.paused=false;
  root.position={x:20,z:10};root.otherSim.position={x:21,z:10};
  const cell=36*64+50;
  const pool={poolId:'pool-1',cells:Array.from({length:36},(_,i)=>cell+Math.floor(i/6)*64+i%6)};
  const ladder={fixtureId:'fixture-1',poolId:pool.poolId,kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120};
  root.world.outdoors={...root.world.outdoors,revision:1,pools:[pool],poolFixtures:[ladder]};
  root.population={residentsById:{[id]:{id,actor}},linksByResident:{alex:{dwellingId:'test-house'},[id]:{dwellingId:'test-house'}}};
  const landing=poolFixtureSite(pool,cell,ladder.side,ladder.kind).dryApproach;
  const start={x:landing.x-1,z:landing.z};
  actor.position={...start};
  assert.ok(isWalkable(landing.x,landing.z,root.world));
  assert.ok(isWalkable(start.x,start.z,root.world));
  return {root,actor,pool,landing,start};
}
function enter(root,resident,who,pool){
  resident.needs.energy=100;resident.needs.bladder=100;
  const result=beginPoolSwim(root,who,{poolId:pool.poolId,actionId:'swim'});
  assert.ok(result,'real pool admission');
  resident.position={...result.action.dryApproach};
  assert.equal(arrivePoolApproach(root,who),true);
  for(let n=0;n<40&&resident.action?.stage!=='swimming';n++)advancePoolSwim(root,who,1);
  assert.equal(resident.action?.stage,'swimming');
}
function walk(root,actor,goal){
  for(let n=0;n<30&&distance(actor.position,goal)>.01;n++){
    assert.ok(advanceExtraPosition(root,id,actor,goal,1),'native addressed A* step');
    assert.ok(isWalkable(actor.position.x,actor.position.z,root.world));
  }
  assert.ok(distance(actor.position,goal)<.01,'reached destination without manual relocation');
}

test('pool: a submerged resident no longer blocks land A* at the retained entry anchor',()=>{
  const {root,actor,pool,landing,start}=fixture();
  root.position={...start};
  enter(root,root,'alex',pool);
  assert.deepEqual(root.position,landing,'the canonical dry anchor remains unchanged');
  assert.equal(poolOccupiesDryPosition(root),false);
  assert.ok(residentCollisionFree(root,id,landing));
  assert.ok(residentSegmentClear(root,id,actor.position,landing));
  walk(root,actor,landing);
  // A genuine dry occupant still blocks the same point/segment.
  root.action=null;
  assert.equal(residentCollisionFree(root,id,landing),false);
  assert.equal(residentSegmentClear(root,id,start,landing),false);
});

test('pool: CAS swimmer rechecks occupied ladder landing, then exits and immediately walks',()=>{
  const {root,actor,pool,landing,start}=fixture();
  enter(root,actor,id,pool);
  assert.ok(requestPoolExit(root,id,'player'));
  advancePoolSwim(root,id,.1);
  assert.equal(actor.action?.stage,'exiting');
  assert.ok(Array.isArray(actor.action.exitWetPath),'exit already planned');
  root.position={...landing};
  for(let n=0;n<15;n++)advancePoolSwim(root,id,1);
  assert.equal(actor.action?.stage,'exiting','do not finish on an occupied shore');
  root.position={x:20,z:10};
  for(let n=0;n<40&&actor.action;n++)advancePoolSwim(root,id,1);
  assert.equal(actor.action,null);
  assert.deepEqual(actor.position,landing);
  assert.ok(residentCollisionFree(root,id,actor.position));
  walk(root,actor,start);
});

test('pool: bounded occupied-exit wait selects a different safe recovery shore',()=>{
  const {root,actor,pool,landing}=fixture();
  enter(root,actor,id,pool);
  root.position={...landing};
  requestPoolExit(root,id,'player');
  for(let n=0;n<60;n++)advancePoolSwim(root,id,1);
  assert.equal(actor.action?.stage,'recovering');
  assert.ok(distance(actor.action.exitDryApproach,landing)>=ACTOR_RADIUS*2-.015);
  assert.ok(validateCheckpointPoolSwim(root,id),'alternative shore is valid checkpoint geometry');
  const shore={...actor.action.exitDryApproach};
  for(let n=0;n<40&&actor.action;n++)advancePoolSwim(root,id,1);
  assert.equal(actor.action,null);
  assert.deepEqual(actor.position,shore);
  assert.ok(residentCollisionFree(root,id,actor.position));
});

test('pool: fully completed swim keeps normal settlement on occupied-ladder recovery, but cancelled swim does not',()=>{
  for(const cancel of [false,true]){
    const {root,actor,pool,landing}=fixture();
    enter(root,actor,id,pool);
    advancePoolSwim(root,id,45);
    assert.equal(actor.action?.stage,'exiting');
    if(cancel)requestPoolExit(root,id,'player');
    root.position={...landing};
    for(let n=0;n<100&&actor.action;n++)advancePoolSwim(root,id,1);
    assert.equal(actor.action,null,'safe dry exit is bounded');
    assert.ok(residentCollisionFree(root,id,actor.position));
    assert.ok(isWalkable(actor.position.x,actor.position.z,root.world));
    assert.equal(actor.event,cancel?'Безопасно покинул бассейн':'Завершил плавание');
  }
});
