// Isolated native reference output. No user save, no renderer.
import '../../src/household.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {newHousehold} from '../../src/household.js';
import {ACTIONS,newGame} from '../../src/simulation.js';
import {ROOM,FURNITURE,isWalkable,isClearLine,findPath,nearestWalkable} from '../../src/navigation.js';
import {BUILD_LOT,BUILD_STEP,newConstructionWorld,proposeConstructionEdit} from '../../src/construction.js';
import {newFurnitureWorld} from '../../src/furniture-catalog.js';
import {outdoorCellAt,outdoorCellCenter,OUTDOOR_GRID_WIDTH,OUTDOOR_GRID_HEIGHT} from '../../src/lot-surface.js';
import {createCityCatalog,resolveLegacyLot,lotCellAt,lotCellCenter} from '../../src/city/catalog.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../../src/outdoor-proposals.js';
import {gardenApproach} from '../../src/gardening.js';
import {outdoorBenchApproach} from '../../src/outdoor-interactions.js';
import {poolAccessPoints} from '../../src/pool-navigation.js';
const json=x=>JSON.stringify(x),hash=x=>createHash('sha256').update(x).digest('hex');
const ok=r=>{assert.equal(r?.ok,true,r?.reason);return r;};
const out={},times=[];
const route=(from,to,world=null,predicate=null,expect=true)=>{
 const started=performance.now(),p=findPath(from,to,world,predicate);
 times.push(performance.now()-started);
 if(expect){assert.ok(p?.length,'missing route '+json([from,to]));let prev=nearestWalkable(from,world);
  for(const next of p){assert.ok(isClearLine(prev,next,world),'unsafe waypoint');if(predicate)assert.ok(predicate(prev,next));prev=next;}
  assert.deepEqual(p.at(-1),to);
 }else assert.equal(p,null);
 return p;
};
const dest=Object.entries(ACTIONS).filter(([id])=>id!=='hobby'&&id!=='music').map(([id,a])=>[id,{x:a.location[0],z:a.location[1]}]);
out.dest=dest;
out.legacyRoutes=[];
for(const [id,p] of dest){assert.ok(isWalkable(p.x,p.z));out.legacyRoutes.push(['initial',id,route(newGame().position,p)]);
 for(const [toId,to] of dest)if(id!==toId)out.legacyRoutes.push([id,toId,route(p,to)]);
}
out.repair=nearestWalkable({x:1.35,z:.15});assert.ok(isWalkable(out.repair.x,out.repair.z));
out.invalid=route({x:0,z:0},{x:-2.62,z:-1.42},null,null,false);
out.corner=[isClearLine({x:-.4,z:-1.45},{x:-4.3,z:-1.45}),isClearLine({x:-.5,z:0},{x:3.4,z:0})];assert.deepEqual(out.corner,[false,false]);
for(const name of ['bed','table','sofa','shower','fridge']){const r=FURNITURE.find(x=>x.id===name);assert.equal(isWalkable((r.minX+r.maxX)/2,(r.minZ+r.maxZ)/2),false);}
function grid(bounds,world){const nx=Math.floor((bounds.maxX-bounds.minX)/.22)+1,nz=Math.floor((bounds.maxZ-bounds.minZ)/.22)+1,walk=[];
 for(let z=0;z<nz;z++)for(let x=0;x<nx;x++)walk.push(Number(isWalkable(bounds.minX+x*.22,bounds.minZ+z*.22,world)));
 assert.ok(walk.includes(0)&&walk.includes(1));return {nx,nz,hash:hash(json(walk)),walkable:walk.reduce((a,b)=>a+b,0)};
}
let root=newHousehold('2026-11-21');
const original=json(root);
out.legacyGrid=grid(ROOM,null);out.dynamicGrid=grid(BUILD_LOT,root.world);assert.equal(out.dynamicGrid.nx*out.dynamicGrid.nz,16060);
out.starterRoute=route(root.position,{x:19,z:6},root.world);
out.returnRoute=route({x:19,z:6},root.position,root.world);
out.offLot=route(root.position,{x:23,z:2},root.world,null,false);
const fixture=readFileSync(new URL('../../tests/fixtures/world-02-b0.json',import.meta.url));
assert.equal(hash(fixture),'dfcf7d7d49b0a35658b8a2e632f2d539aa1fb14ede71f653ccb012f66df539ce');
const c=ok(createCityCatalog(JSON.parse(fixture))).catalog,l=ok(resolveLegacyLot(c,1)).lot;
assert.deepEqual(l.bounds,BUILD_LOT);assert.equal(l.step,BUILD_STEP);
assert.equal(OUTDOOR_GRID_WIDTH*OUTDOOR_GRID_HEIGHT,3072);
const centers=[];
for(let i=0;i<3072;i++){const p=outdoorCellCenter(i);assert.deepEqual(lotCellCenter(c,l.id,i),p);assert.equal(outdoorCellAt(p.x,p.z),i);assert.equal(lotCellAt(c,l.id,p.x,p.z),i);centers.push(p);}
out.centersHash=hash(json(centers));out.boundaries=[];
for(const x of [-9.00001,-9,-8.5,0,22.99999,23,23.00001,NaN])for(const z of [-12.00001,-12,-11.5,0,11.99999,12,12.00001,Infinity]){
 const cell=outdoorCellAt(x,z);assert.equal(lotCellAt(c,l.id,x,z),cell);out.boundaries.push([x,z,cell,isWalkable(x,z,root.world)]);
}
for(const i of [-1,3072,1.5,NaN])assert.equal(lotCellCenter(c,l.id,i),outdoorCellCenter(i));
const built=ok(proposeConstructionEdit(newConstructionWorld(),{type:'room',from:{x:14,z:-2},to:{x:18,z:2}})).world;
const before={furniture:newFurnitureWorld(),construction:built};
assert.equal(isWalkable(15.7,0,before),true);assert.equal(isWalkable(14.01,.2,before),false);
out.wall=route({x:13.5,z:0},{x:16,z:0},before,null,false);
const wall=built.wallEdges.find(e=>e.axis==='v'&&e.i===28&&e.j===0);assert.ok(wall);
const door=ok(proposeConstructionEdit(built,{type:'door',edgeId:wall.id})).world;
out.door=route({x:13.5,z:0},{x:16,z:0},{furniture:newFurnitureWorld(),construction:door});
assert.equal(json(root),original);
root.shop.credits=30000;root.autonomy.enabled=false;root.otherSim.autonomy.enabled=false;
const base=outdoorCellAt(18.25,8.25);
root.world.outdoors={...root.world.outdoors,revision:1,pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>base+Math.floor(i/4)*64+i%4).sort((a,b)=>a-b)}],
 poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:base,side:'west',purchasePriceCredits:120}],nextPoolId:2,nextFixtureId:2,poolTxnSeq:1};
for(const [itemId,x,z] of [['garden.herb.mint',19,11],['garden.bench',18,-8]]){
 const p=ok(previewOutdoorFeatureEdit(root,{operation:'place',itemId,pose:{x,z,yaw:0}}));root=ok(commitOutdoorFeatureEdit(root,p)).root;
}
const mixed=json(root);
const garden=root.world.outdoors.features.find(f=>f.itemId==='garden.herb.mint'),bench=root.world.outdoors.features.find(f=>f.itemId==='garden.bench');
assert.ok(garden&&bench);
const gardenGoal=gardenApproach(root.world,garden.instanceId,root.otherSim.position)?.goal,benchGoal=outdoorBenchApproach(root.world,bench.instanceId),
 poolGoal=poolAccessPoints(root.world,'pool-1',{from:root.position})[0]?.dryApproach;
assert.ok(gardenGoal&&benchGoal&&poolGoal);
out.mixedFixtureHash=hash(mixed);out.mixedRoutes=[];
const scenarios=[[root.position,poolGoal],[root.otherSim.position,gardenGoal],[root.position,benchGoal],[poolGoal,gardenGoal],[gardenGoal,root.position],[root.otherSim.position,{x:21,z:5}]];
for(const [from,to] of scenarios)out.mixedRoutes.push(route(from,to,root.world));
const [from,to]=scenarios[0];out.occupied=route(from,to,root.world,(a,b)=>!(b.x===to.x&&b.z===to.z),false);
assert.deepEqual(route(from,to,root.world),out.mixedRoutes[0]);assert.equal(json(root),mixed);
const measure=(world,from,to)=>{const a=performance.now();assert.ok(findPath(from,to,world)?.length);return performance.now()-a;};
const cold=[],warm=[];
for(const [a,b] of scenarios)cold.push(measure({...root.world,construction:{...root.world.construction}},a,b));
for(let i=0;i<3;i++)for(const [a,b] of scenarios)warm.push(measure(root.world,a,b));
assert.equal(json(root),mixed);
console.log(json(out));
console.error(json({kind:'route-observation',routeCount:times.length,coldMs:cold,warmMs:warm,heapUsed:process.memoryUsage().heapUsed,rss:process.memoryUsage().rss}));
