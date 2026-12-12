/** A goal is the shared vertex of four wet tiles. This also resolves the
 * half-cell bias of the historical 2 x 4 admission slot's anchor. No course
 * or renderer clocks: only the native action's credited water minutes. */
import {poolCellBounds,poolCellIndex,POOL_GRID_WIDTH as W} from './pool-topology.js';
import {stationary,slotFootprint} from './pool-activities.js';
const terrain=new WeakMap();
const R=.48,rad=Math.PI/180,metresPerMinute=.52;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
export function vertex(id){
 const b=poolCellBounds(id);
 return b?{x:b.minX,z:b.minZ}:null;
}
const point=c=>({x:c%W,z:Math.floor(c/W)});
const angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z)/rad;
const diff=(a,b)=>((b-a+540)%360)-180;
const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const around=c=>[c-W-1,c-W,c-1,c];
function mapFor(pool){
 let map=terrain.get(pool.cells);
 if(!map){
  const wet=new Set(pool.cells);
  const nodes=pool.cells.filter(c=>c%W&&around(c).every(n=>wet.has(n)));
  map={wet,nodes};terrain.set(pool.cells,map);
 }
 return map;
}
// Conservative swept square contains the clearance disk at every point
// of the run. Even tiny corner slivers count, without a sampling interval.
function touches(a,b,x,z,r=R*2){
 let lo=0,hi=1;
 for(const [u,v,w] of [[a.x,b.x,x],[a.z,b.z,z]]){
  const step=v-u;
  if(!step){if(u<w-r||u>w+1+r)return false;continue;}
  const t=(w-r-u)/step,s=(w+1+r-u)/step;
  lo=Math.max(lo,Math.min(t,s));hi=Math.min(hi,Math.max(t,s));
  if(lo>hi)return false;
 }
 return true;
}
export function clearRun(pool,from,to,blocked=null){
 const {wet}=mapFor(pool),a=point(from),b=point(to);
 for(let z=Math.min(a.z,b.z)-1;z<=Math.max(a.z,b.z);z++)
  for(let x=Math.min(a.x,b.x)-1;x<=Math.max(a.x,b.x);x++){
   const k=z*W+x;
   if((x<0||x>=W||!wet.has(k)||blocked?.has(k))&&touches(a,b,x,z))return false;
  }
 return true;
}
export function corridor(course){
 const a=point(course.from),b=point(course.to),cells=[];
 for(let z=Math.min(a.z,b.z)-1;z<=Math.max(a.z,b.z);z++)
  for(let x=Math.min(a.x,b.x)-1;x<=Math.max(a.x,b.x);x++)
   if(touches(a,b,x,z))cells.push(z*W+x);
 return cells;
}
export function chooseRun(pool,from,previous,since,blocked=new Set(),minimum=0){
 const {nodes}=mapFor(pool),p=point(from);
 const inYaw=previous==null?null:angle(point(previous),p);
 const options=[];
 for(const to of nodes){
  if(to===from||around(to).some(c=>blocked.has(c)))continue;
  const q=point(to),length=d(p,q)/2;
  if(length<minimum)continue;
  const turn=inYaw===null?0:Math.abs(diff(inYaw,angle(p,q)));
  // A meaningful change of goal beats a near-identical return chord.
  // On one-dimensional water the far endpoint still wins every turn.
  const alignment=Math.cos(turn*rad);
  const score=length*(1+.14*alignment-.38*Math.max(0,(turn-145)/35))-
   (to===previous && turn>175 ? .02 : 0);
  options.push({to,score});
 }
 options.sort((a,b)=>b.score-a.score||a.to-b.to);
 for(const {to} of options)if(clearRun(pool,from,to,blocked))return {from,to,previous,since};
 return null;
}
export function courseFrame(course,minutes,entryYaw){
 const a=vertex(course.from),b=vertex(course.to),length=d(a,b);
 const startYaw=course.previous==null?entryYaw:angle(vertex(course.previous),a);
 const turn=length?diff(startYaw,angle(a,b)):0;
 const rotate=Math.abs(turn)/110,travel=length/metresPerMinute;
 const dt=Math.max(0,minutes-course.since),duration=rotate+travel;
 const t=travel?clamp((dt-rotate)/travel):0;
 const yaw=startYaw+turn*(rotate?ease(clamp(dt/rotate)):1);
 const margin=Math.min(t,1-t)*length;
 // Rise into a compact turn. Reach stays within the already tested capsule.
 const pitch=Math.asin(Math.min(Math.sin(70*rad),(.13+margin)/1.07))/rad;
 return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw,pitch,t,
  phase:dt<rotate?'turn':length?'travel':'hold',duration,length};
}

export function entryDirection(a){
 const p=a.entryWetPath,prev=poolCellBounds(p.at(-2));
 const from=prev?{x:prev.minX+.25,z:prev.minZ+.25}:a.dryApproach;
 return angle(from,vertex(a.slotAnchor));
}
export function courseAt(a){
 return courseFrame(a.course,a.waterElapsed,entryDirection(a));
}
export function startCourse(a){
 a.course={from:a.slotAnchor,to:a.slotAnchor,previous:null,since:0};
}
export function claimedWater(a){
 if(a?.id!=='swim')return [];
 if(a.stage==='swimming'&&stationary(a))return slotFootprint(a.slotCells,a.poolMode);
 if(a.stage==='swimming'&&a.course)return corridor(a.course);
 if(['approaching','waiting','entering'].includes(a.stage))return a.entryWetPath||a.slotCells;
 if(a.stage==='exiting'||a.stage==='recovering'){
  const route=a.exitWetPath?.slice(a.wetPathIndex)||[a.waterCell];
  if(a.course&&(!a.exitWetPath||a.wetPathIndex===0)){
   const f=courseAt(a);
   for(const dx of [-R,0,R])for(const dz of [-R,0,R])
    route.push(poolCellIndex(f.x+dx,f.z+dz));
  }
  return route;
 }
 return a.slotCells;
}
const wetCell=f=>poolCellIndex(Math.round(f.x*1e9)/1e9,Math.round(f.z*1e9)/1e9);
export function validCourse(pool,a){
 const c=a.course;
 if(!c||Object.keys(c).length!==4||!Number.isSafeInteger(c.from)||!Number.isSafeInteger(c.to)||
   !(c.previous===null||Number.isSafeInteger(c.previous)&&c.previous!==c.from&&pool.cells.includes(c.previous))||
   !Number.isFinite(c.since)||c.since<0||c.since>a.waterElapsed||
   (c.previous===null&&(c.from!==a.slotAnchor||c.since!==0))||
   !pool.cells.includes(c.from)||!pool.cells.includes(c.to)||!clearRun(pool,c.from,c.to)||
   (c.previous!==null&&!clearRun(pool,c.previous,c.from)))return false;
 const f=courseAt(a);
 if(c.previous===null?a.laneIndex!==Number(c.from!==c.to):
    a.laneIndex<2||c.since+1e-8<(d(vertex(c.previous),vertex(c.from))+.5*(a.laneIndex-2))/metresPerMinute)return false;
 if(stationary(a))return c.from===c.to&&c.previous===null&&a.laneIndex===0&&
   (a.stage==='swimming'?a.waterCell===a.slotAnchor&&a.wetProgress===0&&a.elapsed===0&&a.exitWetPath==null&&a.wetPathIndex===a.entryWetPath.length-1:
   (a.stage==='recovering'||a.slotAnchor===(a.exitWetPath?.[0]??a.waterCell)));
 if(a.poolMode==='train'&&c.from!==c.to&&f.length<3)return false;
 if(c.from===c.to&&(c.previous!==null||a.waterElapsed!==0))return false;
 if(a.waterElapsed-c.since>f.duration+1e-7)return false;
 if(a.stage==='swimming')return wetCell(f)===a.waterCell&&Math.abs(f.t-a.wetProgress)<1e-7&&
    a.elapsed===0&&a.wetPathIndex===a.entryWetPath.length-1&&a.exitWetPath==null;
 return a.stage==='recovering'&&!a.exitWetPath?.length||wetCell(f)===(a.exitWetPath?.[0]??a.waterCell);
}
export function advanceCourse(pool,a,delta,others){
 const until=a.waterElapsed+delta;
 let now=a.waterElapsed;
 const yaw=entryDirection(a);
 while(now<until-1e-9){
  const c=a.course,f=courseFrame(c,now,yaw);
  const end=c.since+f.duration;
  if(end>now+1e-9){
   now=Math.min(until,end);
   const p=courseFrame(c,now,yaw);
   a.waterCell=wetCell(p);a.wetProgress=Math.min(1-1e-12,p.t);
   continue;
  }
  const peers=others.filter(o=>o?.id==='swim'&&o.poolId===a.poolId);
  const blocked=new Set(peers.flatMap(o=>[...slotFootprint(o.slotCells,o.poolMode),...claimedWater(o)]));
  // In a near-full small basin keep the last free lane and access open.
  // A single swimmer still uses the entire reachable pool.
  if(a.poolMode!=='train'&&peers.length&&pool.cells.length<=32&&around(c.to).every(k=>a.slotCells.includes(k))){
   for(const cell of pool.cells)if(!a.slotCells.includes(cell))blocked.add(cell);
  }
  const next=chooseRun(pool,c.to,c.to===c.from?null:c.from,now,blocked,a.poolMode==='train'?3:0);
  // A new entrant can reserve a future lane under a committed destination.
  // Leave our own current square, but never enter another swimmer's lease.
  if(!next)return now-a.waterElapsed;
  a.course=next;
  a.laneIndex++;a.wetProgress=0;
 }
 return delta;
}
