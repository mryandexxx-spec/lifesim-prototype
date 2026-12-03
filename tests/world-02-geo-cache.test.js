import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold} from '../src/household.js';
import {isWalkable,isClearLine,findPath,nearestWalkable} from '../src/navigation.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {newConstructionWorld,proposeConstructionEdit} from '../src/construction.js';

const world=()=>newHousehold('2026-11-21').world;
const cold=w=>({...w,construction:{...w.construction}});
const point={x:18.75,z:8.75},outside={x:24,z:8};
const from={x:17.5,z:8.75},to={x:20.75,z:8.75};
const pool=()=>{const base=outdoorCellAt(18.25,8.25);return {poolId:'pool-1',cells:Array.from({length:16},(_,i)=>base+Math.floor(i/4)*64+i%4)};};
const wet=w=>({...w,outdoors:{...w.outdoors,pools:[pool()]}});
const warm=w=>nearestWalkable(outside,w);
function repaired(w,p){
 const actual=nearestWalkable(p,w);
 assert.ok(isWalkable(actual.x,actual.z,w),'repaired node must be dry and free');
 assert.deepEqual(actual,nearestWalkable(p,cold(w)),'warm grid must match a fresh native grid');
 return actual;
}
function route(w,a=from,b=to){
 const path=findPath(a,b,w);assert.ok(path?.length);
 let prev=a;for(const p of path){assert.ok(isClearLine(prev,p,w));prev=p;}
 assert.deepEqual(path.at(-1),b);assert.deepEqual(path,findPath(a,b,cold(w)));
 return path;
}
test('equal-revision outdoor replacement cannot reuse stale dry or wet cells',()=>{
 const dry=world(),water=wet(dry),before=JSON.stringify(dry);
 assert.equal(dry.construction,water.construction);assert.equal(dry.outdoors.revision,water.outdoors.revision);
 assert.ok(isWalkable(point.x,point.z,dry));assert.equal(isWalkable(point.x,point.z,water),false);
 warm(dry);repaired(water,point);const detour=route(water);assert.ok(detour.length>1);
 warm(water);assert.deepEqual(route(dry),[to]);warm(dry);assert.deepEqual(route(water),detour);
 assert.equal(JSON.stringify(dry),before);
});
test('equal-revision furniture replacement cannot reuse stale walkability; reverse replacement stays native',()=>{
 const empty=world(),original=empty.furniture.instances.find(x=>x.prefabId==='plant');
 assert.ok(original);
 const furnished={...empty,furniture:{...empty.furniture,instances:[...empty.furniture.instances,{...original,instanceId:'shop-plant-999',x:point.x,z:point.z}]}};
 assert.equal(empty.furniture.revision,furnished.furniture.revision);assert.equal(empty.construction,furnished.construction);
 assert.ok(isWalkable(point.x,point.z,empty));assert.equal(isWalkable(point.x,point.z,furnished),false);
 const before=JSON.stringify(furnished);warm(empty);repaired(furnished,point);
 warm(furnished);assert.deepEqual(route(empty),[to]);warm(empty);route(furnished);
 assert.equal(JSON.stringify(furnished),before);
});
test('same object revision bumps invalidate both mutable component caches',()=>{
 const w=world();warm(w);const outdoors=w.outdoors;
 outdoors.pools=[pool()];outdoors.revision++;
 assert.equal(w.outdoors,outdoors);assert.equal(isWalkable(point.x,point.z,w),false);repaired(w,point);route(w);
 outdoors.pools=[];outdoors.revision++;warm(w);assert.deepEqual(route(w),[to]);
 const f=w.furniture,p=f.instances.find(x=>x.prefabId==='plant');assert.ok(p);
 f.instances.push({...p,instanceId:'shop-plant-999',x:point.x,z:point.z});f.revision++;
 assert.equal(w.furniture,f);assert.equal(isWalkable(point.x,point.z,w),false);repaired(w,point);route(w);
 f.instances.pop();f.revision++;warm(w);assert.deepEqual(route(w),[to]);
});
test('native immutable construction replacement isolates same-revision closed and open room',()=>{
 const w=world(),built=proposeConstructionEdit(newConstructionWorld(),{type:'room',from:{x:14,z:-2},to:{x:18,z:2}});
 assert.ok(built.ok);const closed={...w,construction:built.world};
 const wall=built.world.wallEdges.find(e=>e.axis==='v'&&e.i===28&&e.j===0);assert.ok(wall);
 const opened=proposeConstructionEdit(built.world,{type:'door',edgeId:wall.id});assert.ok(opened.ok);
 const open={...w,construction:{...opened.world,revision:built.world.revision}};
 const a={x:13.5,z:0},b={x:16,z:0};assert.equal(closed.construction.revision,open.construction.revision);
 warm(closed);assert.equal(findPath(a,b,closed),null);route(open,a,b);assert.equal(findPath(a,b,closed),null);
});
test('single-entry rebuild witness and transient occupancy stays query-local',()=>{
 const dry=world(),water=wet(dry);
 // Count pool-array reads in native water lookup. Stable identity/revision
 // performs only the point check; a grid rebuild touches all 16060 nodes.
 let reads=0;const pools=water.outdoors.pools;
 Object.defineProperty(water.outdoors,'pools',{get(){reads++;return pools;},enumerable:true,configurable:true});
 // Prime the native pool index independently of the navigation grid: the first
 // waterMap miss reads the pool array differently from a later index hit.
 assert.equal(isWalkable(point.x,point.z,water),false);
 warm(dry);reads=0;const first=nearestWalkable(point,water);assert.ok(reads>=16060);
 const build=reads;reads=0;assert.deepEqual(nearestWalkable(point,water),first);assert.ok(reads<20);
 warm(dry);reads=0;assert.deepEqual(nearestWalkable(point,water),first);assert.equal(reads,build,'single most recent entry rebuilt after replacement');
 const expected=route(water);assert.equal(findPath(from,to,water,(_a,b)=>b.x!==to.x||b.z!==to.z),null);
 assert.deepEqual(findPath(from,to,water),expected);
 const t=performance.now();for(let i=0;i<5;i++)assert.deepEqual(findPath(from,to,water),expected);
 console.log(JSON.stringify({kind:'native-cache-observation',gridNodes:16060,buildReads:build,warmFiveRoutesMs:performance.now()-t}));
});
