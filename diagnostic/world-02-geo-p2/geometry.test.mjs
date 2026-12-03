import '../../src/household.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {newHousehold} from '../../src/household.js';
import {isWalkable,isClearLine,findPath,nearestWalkable} from '../../src/navigation.js';
import {outdoorCellAt} from '../../src/lot-surface.js';
import {proposeConstructionEdit,newConstructionWorld} from '../../src/construction.js';
import {createCityCatalog,getLot,localToCity,cityToLocal,lotCellAt,lotCellCenter} from '../../src/city/catalog.js';
import {geometryContext,createGeometryCache,MAX_NODES} from './geometry.mjs';
const ok=r=>{assert.equal(r?.ok,true,r?.reason??'expected ok');return r;};
const bytes=x=>JSON.stringify(x),hash=x=>createHash('sha256').update(x).digest('hex');
const log=(kind,x)=>console.log(JSON.stringify({kind,...x}));
const input=readFileSync(new URL('../../tests/fixtures/world-02-b0-r4.json',import.meta.url));
assert.equal(hash(input),'7afae295207eb0ffcc29c19c2c579795af1bb26addb142cdde2154e67f092b4a');
const raw=()=>JSON.parse(input),catalog=()=>ok(createCityCatalog(raw())).catalog;
const starter=readFileSync(new URL('../../tests/fixtures/world-02-b0.json',import.meta.url));
assert.equal(hash(starter),'dfcf7d7d49b0a35658b8a2e632f2d539aa1fb14ede71f653ccb012f66df539ce');
const originalCatalog=()=>ok(createCityCatalog(JSON.parse(starter))).catalog;
const ctx=(c,id,col)=>ok(geometryContext(c,id,col)).context;
const synthetic=(rects=[],revision=0)=>({kind:'synthetic-rects',rects,revision});
const native=(world,revision=0)=>({kind:'native-starter',world,revision});
const path=(cache,c,a,b,p=null)=>ok(cache.route(c,a,b,p)).path;
const near=(a,b)=>assert.ok(Math.abs(a-b)<=1e-8);
function verify(cache,c,a,b,p){
 assert.ok(p?.length);let from=a;
 for(const to of p){assert.ok(cache.clear(c,from,to));from=to;}
 assert.deepEqual(p.at(-1),b);
}
function poolWorld(w){
 const base=outdoorCellAt(18.25,8.25);
 return {...w,outdoors:{...w.outdoors,pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>base+Math.floor(i/4)*64+i%4)}]}};
}
test('native equal revision obstacle replacement counterexample; detached identity isolates grids',()=>{
 const w=newHousehold('2026-11-21').world,wet=poolWorld(w),p={x:18.75,z:8.75};
 assert.equal(w.construction,wet.construction);assert.equal(w.outdoors.revision,wet.outdoors.revision);
 assert.ok(isWalkable(p.x,p.z,w));assert.equal(isWalkable(p.x,p.z,wet),false);
 nearestWalkable({x:24,z:8},w); // force empty native grid
 const stale=nearestWalkable(p,wet);
 const cold=nearestWalkable(p,{...wet,construction:{...wet.construction}});
 assert.ok(isWalkable(cold.x,cold.z,wet));assert.equal(isWalkable(stale.x,stale.z,wet),false,'native alias must actually reproduce');
 log('expected-native-cache-counterexample',{stale,cold});
 const c=originalCatalog(),g=createGeometryCache(),dryCtx=ctx(c,'lot-z',native(w)),wetCtx=ctx(c,'lot-z',native(wet));
 g.gridSummary(dryCtx);const actual=g.nearest(wetCtx,p);
 assert.ok(g.walk(wetCtx,actual.x,actual.z));assert.deepEqual(actual,cold);
 assert.equal(g.stats().builds,2);assert.equal(g.stats().retained,2);
});
test('starter full native grid and actual dynamic route parity with obstacles and walls',()=>{
 const c=originalCatalog(),g=createGeometryCache(),r=newHousehold('2026-11-21'),w=r.world,before=bytes(r),s=ctx(c,'lot-z',native(w));
 const summary=ok(g.gridSummary(s));assert.equal(summary.nx*summary.nz,16060);
 assert.equal(hash(bytes(summary.walk)),'c192ab6a2a1fd4dd7da6b17f281d365c348a49a57a474dbdb9afa888f9ba4f99');
 const scenarios=[[r.position,{x:19,z:6}],[{x:19,z:6},r.position],[r.position,{x:23,z:2}],[r.position,{x:0,z:0}]];
 for(const [a,b] of scenarios)assert.deepEqual(path(g,s,a,b),findPath(a,b,w));
 assert.equal(bytes(r),before);
 const wet=poolWorld(newHousehold('2026-11-21').world),wc=ctx(c,'lot-z',native(wet)),a={x:17.5,z:8.75},b={x:20.75,z:8.75};
 const p=path(g,wc,a,b);verify(g,wc,a,b,p);assert.deepEqual(p,findPath(a,b,wet));
 const built=ok(proposeConstructionEdit(newConstructionWorld(),{type:'room',from:{x:14,z:-2},to:{x:18,z:2}})).world;
 const closed={...newHousehold('2026-11-21').world,construction:built};
 const cc=ctx(c,'lot-z',native(closed)),from={x:0,z:0},to={x:16,z:0};
 assert.equal(path(g,cc,from,to),null);assert.equal(findPath(from,to,closed),null);
 const wall=built.wallEdges.find(e=>e.axis==='v'&&e.i===28&&e.j===0);
 const opened={...closed,construction:ok(proposeConstructionEdit(built,{type:'door',edgeId:wall.id})).world};
 const oc=ctx(c,'lot-z',native(opened)),door=path(g,oc,from,to);verify(g,oc,from,to,door);assert.deepEqual(door,findPath(from,to,opened));
});
test('data-driven alternate lots and held-out non-square geometry with translated rotated route',()=>{
 const c=catalog(),g=createGeometryCache();
 for(const lotId of ['lot-a','lot-third']){
  const l=getLot(c,lotId),b=l.bounds,s=ctx(c,lotId,synthetic());
  assert.equal(s.landStep,l.step);assert.notEqual(s.landStep,s.step);assert.equal(s.nodes,s.nx*s.nz);
  assert.notEqual(s.nx,s.nz);assert.ok(b.minX+(s.nx-1)*s.step<=b.maxX+1e-10);
  for(let i=0;i<l.grid.cells;i++){const p=lotCellCenter(c,lotId,i);assert.equal(lotCellAt(c,lotId,p.x,p.z),i);}
  assert.equal(lotCellAt(c,lotId,b.maxX,b.minZ),null);assert.equal(lotCellAt(c,lotId,b.minX,b.maxZ),null);
  const a={x:b.minX+1,z:(b.minZ+b.maxZ)/2},z={x:b.maxX-1,z:a.z},mx=(b.minX+b.maxX)/2;
  const obstacle={minX:mx-.5,maxX:mx+.5,minZ:a.z-1,maxZ:a.z+1};
  const detour=ctx(c,lotId,synthetic([obstacle]));
  assert.equal(g.clear(detour,a,z),false);const p=path(g,detour,a,z);assert.ok(p.length>1);verify(g,detour,a,z,p);
  for(const q of [a,...p]){const city=ok(localToCity(c,lotId,q)).point,back=ok(cityToLocal(c,lotId,city)).point;near(back.x,q.x);near(back.z,q.z);}
  const cut=ctx(c,lotId,synthetic([{...obstacle,minZ:b.minZ,maxZ:b.maxZ}]));
  assert.equal(path(g,cut,a,z),null);
  const before=bytes(p);assert.equal(path(g,detour,a,z,(_a,end)=>end.x!==z.x||end.z!==z.z),null);
  assert.equal(bytes(path(g,detour,a,z)),before);
  log('alternate',{lotId,landCells:s.landCells,landStep:s.landStep,nx:s.nx,nz:s.nz,nodes:s.nodes,waypoints:p.length});
 }
});
test('cache identity, equal revisions, source replacement, LRU cap and stale context rejection',()=>{
 const c=catalog(),other=catalog(),g=createGeometryCache(),a=ctx(c,'lot-a',synthetic()),b=ctx(other,'lot-a',synthetic()),d=ctx(c,'lot-third',synthetic());
 const a0=ok(g.gridSummary(a)).walk;g.gridSummary(b);assert.equal(g.stats().builds,2);g.gridSummary(a);g.gridSummary(d);
 assert.equal(g.stats().retained,2);assert.equal(g.stats().evictions,1);g.gridSummary(b);assert.equal(g.stats().builds,4);
 assert.deepEqual(ok(g.gridSummary(a)).walk,a0);
 const l=getLot(c,'lot-a'),m={x:(l.bounds.minX+l.bounds.maxX)/2,z:(l.bounds.minZ+l.bounds.maxZ)/2};
 const col=synthetic([{minX:m.x-.5,maxX:m.x+.5,minZ:m.z-.5,maxZ:m.z+.5}]),s=ctx(c,'lot-a',col);
 assert.equal(g.walk(s,m.x,m.z),false);col.rects.length=0;assert.equal(g.walk(s,m.x,m.z),false,'detached immutable snapshot');
 const fresh=ctx(c,'lot-a',synthetic([],0));assert.equal(g.walk(fresh,m.x,m.z),true);
 col.revision++;assert.equal(g.route(s,m,m).reason,'stale-context');
 const w=newHousehold('2026-11-21').world,n=ctx(originalCatalog(),'lot-z',native(w));g.gridSummary(n);
 w.outdoors={...w.outdoors};assert.equal(g.route(n,{x:0,z:0},{x:19,z:6}).reason,'stale-context');
 assert.ok(g.stats().retainedBytes<=2*MAX_NODES);
});
test('unsupported geometry rejected before allocations, no starter fallback',()=>{
 const c=catalog(),g=createGeometryCache();
 assert.equal(geometryContext(c,'unknown',synthetic()).reason,'unavailable-lot');
 assert.equal(geometryContext(c,'lot-a',native(newHousehold().world)).reason,'unsupported-native-geometry');
 const closed=raw();closed.districts.find(d=>d.id===getLot(c,'lot-a').districtId).available=false;
 assert.equal(geometryContext(ok(createCityCatalog(closed)).catalog,'lot-a',synthetic()).reason,'unavailable-lot');
 const big=raw(),l=big.lots.find(x=>x.id==='lot-a');l.bounds={minX:-64,maxX:64,minZ:-64,maxZ:64};l.step=.5;
 assert.equal(geometryContext(ok(createCityCatalog(big)).catalog,'lot-a',synthetic()).reason,'navigation-budget');
 assert.equal(geometryContext(c,'lot-a',synthetic([{minX:Infinity,maxX:1,minZ:0,maxZ:1}])).reason,'invalid-rects');
 assert.equal(g.stats().builds,0);assert.equal(g.stats().retainedBytes,0);
});
test('max-node synthetic partition, cold/warm detour and retained typed array observations',()=>{
 const c=originalCatalog(),g=createGeometryCache(),b=getLot(c,'lot-z').bounds,a={x:-7,z:0},z={x:21,z:0};
 const detour=ctx(c,'lot-z',synthetic([{minX:5,maxX:6,minZ:-10,maxZ:8}]));
 const wall=ctx(c,'lot-z',synthetic([{minX:5,maxX:6,minZ:b.minZ,maxZ:b.maxZ}]));
 assert.equal(detour.nodes,MAX_NODES);
 const times=[];let t=performance.now();const p=path(g,detour,a,z);times.push(performance.now()-t);verify(g,detour,a,z,p);
 for(let i=0;i<3;i++){t=performance.now();assert.deepEqual(path(g,detour,a,z),p);times.push(performance.now()-t);}
 t=performance.now();assert.equal(path(g,wall,a,z),null);const partitionMs=performance.now()-t;
 const stats=g.stats();assert.equal(stats.retainedBytes,2*MAX_NODES);assert.equal(stats.maxSingleSearchTypedBytes,289080);
 log('budget-observation',{nodes:MAX_NODES,coldMs:times[0],warmMs:times.slice(1),partitionMs,...stats,heapUsed:process.memoryUsage().heapUsed,rss:process.memoryUsage().rss});
});
