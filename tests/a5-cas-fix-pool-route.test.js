import test from 'node:test';
import assert from 'node:assert/strict';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor,tickHousehold,loadHousehold} from '../src/household.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {poolCellBounds,poolWaterNear,poolWaterAlongSegment} from '../src/pool-topology.js';
import {ACTOR_RADIUS,findPath,isWalkable,isClearLine} from '../src/navigation.js';
import {enqueueAction} from '../src/action-queue.js';

function poolHome(){
 const root=withPopulation(),cell=outdoorCellAt(18.25,8.25);
 root.world.outdoors={...root.world.outdoors,revision:root.world.outdoors.revision+1,
  pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>cell+Math.floor(i/4)*64+i%4)}],
  poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}],
  nextPoolId:2,nextFixtureId:2,poolTxnSeq:1};
 return {root,cell};
}
test('CAS-FIX-01: short pool-corner chord cannot disappear between land path samples',()=>{
 const {root,cell}=poolHome(),world=root.world,b=poolCellBounds(cell);
 const m={x:b.minX-.259/Math.SQRT2,z:b.minZ-.259/Math.SQRT2},d=.030/Math.SQRT2;
 const a={x:m.x-d,z:m.z+d},c={x:m.x+d,z:m.z-d};
 assert.equal(poolWaterNear(world,a.x,a.z,ACTOR_RADIUS),null);
 assert.equal(poolWaterNear(world,c.x,c.z,ACTOR_RADIUS),null);
 assert.equal(poolWaterNear(world,m.x,m.z,ACTOR_RADIUS),'pool-1');
 assert.ok(isWalkable(a.x,a.z,world)&&isWalkable(c.x,c.z,world));
 assert.ok(Math.hypot(a.x-c.x,a.z-c.z)<.075);
 assert.equal(poolWaterAlongSegment(world,a,c,ACTOR_RADIUS),'pool-1');
 assert.equal(isClearLine(a,c,world),false);
 assert.equal(isClearLine(c,a,world),false);
 const outside={x:m.x-.1,z:m.z-.1};
 assert.equal(poolWaterAlongSegment(world,outside,a,ACTOR_RADIUS),null);
 const route=findPath(a,c,world)||findPath(a,c,world,()=>true);
 assert.ok(route?.length>1,'A* must route around the corner');
 let prev=a;
 for(const next of route){
  assert.ok(isClearLine(prev,next,world));
  for(let i=0;i<=30;i++){
   const p={x:prev.x+(next.x-prev.x)*i/30,z:prev.z+(next.z-prev.z)*i/30};
   assert.equal(poolWaterNear(world,p.x,p.z,ACTOR_RADIUS),null);
   assert.ok(isClearLine(prev,p,world),'all movement prefixes must remain safe');
  }
  prev=next;
 }
 assert.deepEqual(prev,c);
});
test('CAS-FIX-01: actual queued resident walks around pool, then reloads and reaches goal',()=>{
 let {root,cell}=poolHome(),id='resident_3',a=getActor(root,id),b=poolCellBounds(cell);
 const start={x:b.minX-.4,z:b.minZ+.8},goal={x:b.minX+.8,z:b.minZ-.4};
 assert.ok(isWalkable(start.x,start.z,root.world)&&isWalkable(goal.x,goal.z,root.world));
 assert.equal(isClearLine(start,goal,root.world),false);
 a.position={...start};
 assert.ok(enqueueAction(root.actionQueues,id,{type:'move',x:goal.x,z:goal.z}));
 let moved=false;
 for(let i=0;i<100;i++){
   const prev={...a.position};tickHousehold(root,.30);
   assert.ok(isClearLine(prev,a.position,root.world),'native move crossed a pool/obstacle');
   if(Math.hypot(a.position.x-prev.x,a.position.z-prev.z)>1e-6)moved=true;
   if(i===4){root=loadHousehold(structuredClone(root));a=getActor(root,id);}
   if(moved&&!a.action&&Math.hypot(a.position.x-goal.x,a.position.z-goal.z)<.065)break;
 }
 assert.ok(moved);
 assert.equal(a.action,null);
 assert.ok(Math.hypot(a.position.x-goal.x,a.position.z-goal.z)<.065,'must arrive, not merely park the command');
 assert.equal(root.actionQueues.byResident[id].length,0);
});
