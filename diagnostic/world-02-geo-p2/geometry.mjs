// Detached geometry harness only. Alternate lots have synthetic obstacles,
// not native construction, pool, furniture or save-format authority.
import {getLot,getDistrict,resolveLegacyLot} from '../../src/city/catalog.js';
import {BUILD_LOT} from '../../src/construction.js';
import {isWalkable as nativeWalk,isClearLine as nativeClear,ACTOR_RADIUS} from '../../src/navigation.js';
import {bindNativeSolver,dynamicNearest,segmentHitsObstacle} from './native-solver.generated.mjs';
export const NAV_STEP=.22,MAX_NODES=16060,MAX_GRIDS=2;
const records=new WeakMap();
const finite=Number.isFinite,fail=reason=>Object.freeze({ok:false,reason}),good=x=>Object.freeze({ok:true,...x});
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const point=p=>finite(p?.x)&&finite(p?.z);
const safeRev=x=>Number.isSafeInteger(x)&&x>=0;
const validRect=(r,b)=>r&&Object.keys(r).length===4&&['minX','maxX','minZ','maxZ'].every(k=>finite(r[k]))&&r.minX<r.maxX&&r.minZ<r.maxZ&&r.minX>=b.minX&&r.maxX<=b.maxX&&r.minZ>=b.minZ&&r.maxZ<=b.maxZ;
function dims(b){
 const nx=Math.floor((b.maxX-b.minX)/NAV_STEP)+1,nz=Math.floor((b.maxZ-b.minZ)/NAV_STEP)+1,nodes=nx*nz;
 return Number.isSafeInteger(nodes)&&nx>=1&&nz>=1&&nodes<=MAX_NODES?{nx,nz,nodes}:null;
}
function inside(b,x,z){return finite(x)&&finite(z)&&x>=b.minX+ACTOR_RADIUS&&x<=b.maxX-ACTOR_RADIUS&&z>=b.minZ+ACTOR_RADIUS&&z<=b.maxZ-ACTOR_RADIUS;}
function synthWalk(b,rects,x,z){return inside(b,x,z)&&!rects.some(r=>x>=r.minX-ACTOR_RADIUS&&x<=r.maxX+ACTOR_RADIUS&&z>=r.minZ-ACTOR_RADIUS&&z<=r.maxZ+ACTOR_RADIUS);}
function synthClear(b,rects,a,z){return synthWalk(b,rects,a.x,a.z)&&synthWalk(b,rects,z.x,z.z)&&!rects.some(r=>segmentHitsObstacle(a,z,r));}
export function geometryContext(catalog,lotId,collision){
 const lot=getLot(catalog,lotId);
 if(!lot||!lot.available||!getDistrict(catalog,lot.districtId)?.available)return fail('unavailable-lot');
 const d=dims(lot.bounds);if(!d)return fail('navigation-budget');
 if(!collision||!safeRev(collision.revision))return fail('invalid-collision');
 let walk,clear,identity,refs;
 if(collision.kind==='native-starter'){
  const legacy=resolveLegacyLot(catalog,1),w=collision.world;
  if(!legacy.ok||legacy.lot!==lot||Object.keys(BUILD_LOT).some(k=>lot.bounds[k]!==BUILD_LOT[k])||lot.step!==.5||
    w?.construction?.schema!==1||w?.outdoors?.schema!==1||!w?.furniture?.instances||
    ![w.construction.revision,w.furniture.revision,w.outdoors.revision].every(safeRev))return fail('unsupported-native-geometry');
  // Capture component identity + revision, check before each query. Native
  // objects must obey their normal revision discipline; no arbitrary in-place
  // mutation without a revision is claimed safe.
  const key=[w.construction,w.construction.revision,w.furniture,w.furniture.revision,w.outdoors,w.outdoors.revision];
  refs=()=>[w.construction,w.construction.revision,w.furniture,w.furniture.revision,w.outdoors,w.outdoors.revision];
  walk=(x,z)=>nativeWalk(x,z,w);clear=(a,b)=>nativeClear(a,b,w);identity=[collision,w,...key];
 }else if(collision.kind==='synthetic-rects'){
  if(!Array.isArray(collision.rects)||collision.rects.length>96||!collision.rects.every(r=>validRect(r,lot.bounds)))return fail('invalid-rects');
  const rects=Object.freeze(collision.rects.map(r=>Object.freeze({...r})));
  walk=(x,z)=>synthWalk(lot.bounds,rects,x,z);clear=(a,b)=>synthClear(lot.bounds,rects,a,b);identity=[collision,rects];refs=()=>[];
 }else return fail('invalid-collision');
 const initialRefs=refs(),context=Object.freeze({lotId,revision:catalog.revision,collisionRevision:collision.revision,bounds:lot.bounds,step:NAV_STEP,
  landStep:lot.step,landCells:lot.grid.cells,...d});
 records.set(context,{catalog,lot,collision,identity,refs,initialRefs,revision:collision.revision,walk,clear});
 return good({context});
}
export function createGeometryCache(){
 const retained=new Map();let builds=0,evictions=0,peakRetained=0,peakBuildBytes=0,searchCalls=0;
 function record(ctx){
  const r=records.get(ctx);if(!r||r.collision.revision!==r.revision||!same(r.refs(),r.initialRefs))return null;
  return r;
 }
 function grid(ctx){
  const r=record(ctx);if(!r)throw Error('stale-context');
  if(retained.has(ctx)){const g=retained.get(ctx);retained.delete(ctx);retained.set(ctx,g);return g;}
  // Evict before allocating; only two grids retained in this cache.
  if(retained.size===MAX_GRIDS){retained.delete(retained.keys().next().value);evictions++;}
  const {nx,nz,nodes,bounds}=ctx;
  const point=index=>({x:bounds.minX+(index%nx)*NAV_STEP,z:bounds.minZ+Math.floor(index/nx)*NAV_STEP});
  const walk=new Uint8Array(nodes);
  for(let k=0;k<nodes;k++){const p=point(k);walk[k]=r.walk(p.x,p.z)?1:0;}
  const g={nx,nz,walk,point};retained.set(ctx,g);builds++;
  peakRetained=Math.max(peakRetained,[...retained.values()].reduce((s,x)=>s+x.walk.byteLength,0));
  peakBuildBytes=Math.max(peakBuildBytes,walk.byteLength);
  return g;
 }
 function nearest(ctx,p){
  const r=record(ctx);if(!r||!point(p))return null;
  if(r.walk(p.x,p.z))return {x:p.x,z:p.z};
  const g=grid(ctx),i=dynamicNearest(p,g);return i<0?null:g.point(i);
 }
 function route(ctx,from,to,canTraverse=null){
  const r=record(ctx);if(!r)return fail('stale-context');
  if(!point(from)||!point(to)||canTraverse!==null&&typeof canTraverse!=='function')return fail('invalid-route');
  if(!r.walk(to.x,to.z))return good({path:null});
  const start=nearest(ctx,from);if(!start)return good({path:null});
  const solve=bindNativeSolver({isClearLine:(a,b)=>r.clear(a,b),isWalkable:(x,z)=>r.walk(x,z),nearestWalkable:p=>nearest(ctx,p),
   dynamicGrid:()=>grid(ctx)});
  searchCalls++;let path=solve(from,to,ctx,canTraverse);
  if(!path&&!canTraverse&&r.walk(to.x,to.z)){searchCalls++;path=solve(from,to,ctx,null,true);}
  return good({path});
 }
 return Object.freeze({route,nearest,
  walk(ctx,x,z){const r=record(ctx);return r?r.walk(x,z):false;},
  clear(ctx,a,b){const r=record(ctx);return !!r&&r.clear(a,b);},
  gridSummary(ctx){if(!record(ctx))return fail('stale-context');const g=grid(ctx);return good({nx:g.nx,nz:g.nz,walk:Array.from(g.walk)});},
  stats:()=>Object.freeze({builds,evictions,retained:retained.size,retainedBytes:[...retained.values()].reduce((s,g)=>s+g.walk.byteLength,0),peakRetained,peakBuildBytes,searchCalls,maxSingleSearchTypedBytes:MAX_NODES*18})});
}
