import {rimYaw,slotFootprint} from './pool-activities.js';
import {claimedWater,chooseRun,clearRun,vertex} from './pool-course.js';
import {activeResidentActor,activeResidentEntries} from './resident-registry.js';
/** LOT-D2a: pure, bounded aquatic navigation and admission planning.
 * Land A* is intentionally never reused *inside* water. No PlayCanvas,
 * clocks, character models, saved cache or rewards belong in this module.
 */
import {POOL_GRID_WIDTH,POOL_GRID_HEIGHT,POOL_MAX_CELLS,
  canonicalPoolCells,poolCellBounds,poolBoundaryEdges,validPoolId} from './pool-topology.js';
import {poolFixtureSite,validPoolFixture,poolHasExit} from './pool-equipment.js';
import {findPath,isWalkable,nearestWalkable} from './navigation.js';

const SIDES=Object.freeze({west:[-1,0],east:[1,0],north:[0,-1],south:[0,1]});
const validCell=n=>Number.isSafeInteger(n)&&n>=0&&n<POOL_GRID_WIDTH*POOL_GRID_HEIGHT;
const pointOf=cell=>{
  const b=poolCellBounds(cell);
  return b?{x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2}:null;
};
const neighbours=cell=>{
  const col=cell%POOL_GRID_WIDTH,row=Math.floor(cell/POOL_GRID_WIDTH);
  return [col>0?cell-1:null,col<POOL_GRID_WIDTH-1?cell+1:null,
    row>0?cell-POOL_GRID_WIDTH:null,row<POOL_GRID_HEIGHT-1?cell+POOL_GRID_WIDTH:null]
    .filter(n=>n!==null);
};
const outdoorsOf=world=>world?.outdoors||world;
function poolOf(world,id){
  if(!validPoolId(id))return null;
  const p=outdoorsOf(world)?.pools?.find(p=>p?.poolId===id);
  return p&&canonicalPoolCells(p.cells)?p:null;
}
function excluded(raw){
  return new Set(Array.isArray(raw)?raw.filter(validCell):[]);
}
function routeLength(points,start){
  let len=0,previous=start;
  for(const point of points){
    len+=Math.hypot(point.x-previous.x,point.z-previous.z);
    previous=point;
  }
  return len;
}

/** Exact four-connected tile route, with reserved cells removed.
 * Never passes through a diagonally touching basin, dry ground or pool wall.
 * A cell index is used instead of a world float so revising the pool will
 * invalidate the route at the next planning boundary.
 */
export function findPoolWaterPath(world,poolId,startCell,goalCell,{blockedCells=[]}={}){
  const pool=poolOf(world,poolId);
  if(!pool||!validCell(startCell)||!validCell(goalCell))return null;
  const cells=new Set(pool.cells),blocked=excluded(blockedCells);
  if(!cells.has(startCell)||!cells.has(goalCell)||
    blocked.has(startCell)||blocked.has(goalCell))return null;
  const parent=new Map([[startCell,null]]),queue=[startCell];
  for(let i=0;i<queue.length&&i<POOL_MAX_CELLS;i++){
    const cell=queue[i];
    if(cell===goalCell){
      const result=[];
      for(let step=goalCell;step!==null;step=parent.get(step))result.push(step);
      return result.reverse();
    }
    for(const next of neighbours(cell)){
      if(cells.has(next)&&!blocked.has(next)&&!parent.has(next)){
        parent.set(next,cell);queue.push(next);
      }
    }
  }
  return null;
}

/** A slot needs an actual 1x2m (2x4 cells) unobstructed aquatic corridor.
 * Occupancy never assumes two slots per pool; anchors remain inside the
 * supplied geometry. 0.5m cell centres provide 0.25m wall clearance for
 * the streamlined swimming body, independent of dry ACTOR_RADIUS=.26.
 */
export function poolSwimSlots(world,poolId,{reservedCells=[],all=false}={}){
  const pool=poolOf(world,poolId);
  if(!pool)return [];
  const wet=new Set(pool.cells),reserved=excluded(reservedCells),candidates=[];
  for(const cell of pool.cells){
    const col=cell%POOL_GRID_WIDTH,row=Math.floor(cell/POOL_GRID_WIDTH);
    for(const [width,height] of [[2,4],[4,2]]){
      if(col+width>POOL_GRID_WIDTH||row+height>POOL_GRID_HEIGHT)continue;
      const footprint=[];
      for(let dz=0;dz<height;dz++)for(let dx=0;dx<width;dx++)
        footprint.push(cell+dz*POOL_GRID_WIDTH+dx);
      if(!footprint.every(c=>wet.has(c)&&!reserved.has(c)))continue;
      const anchor=cell+Math.floor(height/2)*POOL_GRID_WIDTH+Math.floor(width/2);
      candidates.push({poolId,slotId:poolId+':'+anchor,
        anchorCell:anchor,cells:footprint,position:pointOf(anchor)});
    }
  }
  // Non-overlapping footprints: reserve whole corridors, not just a point.
  candidates.sort((a,b)=>a.cells[0]-b.cells[0]||a.anchorCell-b.anchorCell);
  if(all)return candidates;
  const used=new Set(),slots=[];
  for(const slot of candidates){
    if(slot.cells.some(c=>used.has(c)))continue;
    slots.push(slot);
    for(const cell of slot.cells)used.add(cell);
  }
  return slots;
}

/** Canonical existing equipment only. The builder's site is NOT proof that
 * the path is still open after later furniture/construction changes.
 */
export function poolAccessPoints(world,poolId,{from=null,board=false,blockedFixtureIds=[]}={}){
  const pool=poolOf(world,poolId),outdoors=outdoorsOf(world);
  if(!pool)return [];
  const blocked=new Set(blockedFixtureIds),result=[];
  for(const fixture of outdoors?.poolFixtures||[]){
    if(fixture.poolId!==poolId||blocked.has(fixture.fixtureId)||
      !validPoolFixture(fixture,outdoors.pools))continue;
    if(board?fixture.kind!=='board':fixture.kind==='board')continue;
    const site=poolFixtureSite(pool,fixture.edgeCell,fixture.side,fixture.kind);
    if(!site||!isWalkable(site.dryApproach.x,site.dryApproach.z,world))continue;
    const path=from?findPath(from,site.dryApproach,world):[];
    if(!path)continue;
    result.push({fixtureId:fixture.fixtureId,kind:fixture.kind,
      waterCell:site.waterCell,dryApproach:site.dryApproach,landPath:path});
  }
  return result.sort((a,b)=>a.fixtureId.localeCompare(b.fixtureId));
}

/** A planned swim requires both an independently usable EXIT and a land
 * approach to its entrance. The board never counts as an exit.
 */
export function planPoolEntry(world,from,poolId,{jump=false,fixtureId=null,
  reservedCells=[],blockedFixtureIds=[]}={}){
  if(!from||!Number.isFinite(from.x)||!Number.isFinite(from.z)||
    !poolHasExit(outdoorsOf(world),poolId)||
    !poolAccessPoints(world,poolId,{from}).length)return null;
  const slots=poolSwimSlots(world,poolId,{reservedCells});
  if(!slots.length)return null;
  const points=poolAccessPoints(world,poolId,{
    from,board:jump,blockedFixtureIds}).filter(access=>
    !fixtureId||access.fixtureId===fixtureId);
  const blocked=excluded(reservedCells);
  let choice=null,score=Infinity;
  for(const entry of points)for(const slot of slots){
    const wetPath=findPoolWaterPath(world,poolId,entry.waterCell,slot.anchorCell,
      {blockedCells:[...blocked].filter(c=>!slot.cells.includes(c))});
    if(!wetPath)continue;
    // Prefer a farther available lane on the same accessible entrance:
    // the near-entry corridor remains free for a second swimmer.
    const length=routeLength(entry.landPath,from)-wetPath.length*.2;
    if(length<score){
      score=length;
      choice={poolId,fixtureId:entry.fixtureId,kind:entry.kind,
        dryApproach:entry.dryApproach,landPath:entry.landPath,
        wetPath,slot,revision:outdoorsOf(world)?.revision??0};
    }
  }
  return choice;
}

/** Route to an actual exit, not a springboard. A conflicting fixture can be
 * temporarily reserved by a different resident in the entering/exiting stage.
 */
export function planPoolExit(world,poolId,fromCell,{blockedFixtureIds=[],
  blockedCells=[],dryAvailable=()=>true}={}){
  if(!validCell(fromCell))return null;
  let best=null,score=Infinity;
  for(const access of poolAccessPoints(world,poolId,{blockedFixtureIds})){
    if(!dryAvailable(access.dryApproach))continue;
    const path=findPoolWaterPath(world,poolId,fromCell,access.waterCell,
      {blockedCells});
    if(!path)continue;
    if(path.length<score){
      best={poolId,fixtureId:access.fixtureId,kind:access.kind,
        waterPath:path,dryApproach:access.dryApproach,
        revision:outdoorsOf(world)?.revision??0};
      score=path.length;
    }
  }
  return best;
}

/** Exceptional evacuation planner for deleted exits/invalid restored routes.
 * Try a reachable shoreline without rewards; only if NONE exists expose a
 * verified nearest dry fallback for a controlled rescue in D2b.
 * This function never changes actor position or any save by itself.
 */
export function planPoolRecovery(world,poolId,fromCell,{dryAvailable=()=>true,blockedCells=[]}={}){
  const pool=poolOf(world,poolId);
  if(!pool||!validCell(fromCell)||!pool.cells.includes(fromCell))return null;
  let best=null,shortest=Infinity;
  for(const {cell,side} of poolBoundaryEdges(pool.cells)){
    const route=findPoolWaterPath(world,poolId,fromCell,cell,{blockedCells});
    if(!route)continue;
    const vec=SIDES[side],center=pointOf(cell);
    const dryApproach={x:center.x+vec[0]*.54,z:center.z+vec[1]*.54};
    if(!isWalkable(dryApproach.x,dryApproach.z,world)||!dryAvailable(dryApproach))continue;
    if(route.length<shortest){
      shortest=route.length;
      best={kind:'assisted-shore',waterPath:route,dryApproach};
    }
  }
  if(best)return best;
  // A transient lease must never turn a valid assisted route into rescue.
  if(blockedCells.length&&planPoolRecovery(world,poolId,fromCell)?.waterPath.length)return null;
  const fallback=nearestWalkable(pointOf(fromCell),world);
  return fallback&&isWalkable(fallback.x,fallback.z,world)&&dryAvailable(fallback)
    ?{kind:'emergency-rescue',waterPath:[],dryApproach:fallback}:null;
}

/** Only transient active swimmers occupy slots/anchors; no saved parallel
 * occupancy table is introduced. Queue command sequence retains FIFO order.
 */
export function poolHouseholdActors(root){return activeResidentEntries(root).filter(([,actor])=>actor.position);}
export function poolResident(root,id){const actor=activeResidentActor(root,id);return actor?.position?actor:undefined;}
export function planPoolAdmission(root,residentId,poolId,{jump=false,fixtureId=null,mode=null,targetId=null,preview=false,handoff=false}={}){
  if(!root?.world)return null;
  const actor=poolResident(root,residentId);
  if(!actor?.position||actor.action&&!preview&&!handoff)return null;
  const others=poolHouseholdActors(root).filter(([id])=>id!==residentId).map(([,a])=>a);
  const blockedFixtureIds=[],reservedCells=[];
  for(const other of others){
    const action=other.action;
    if(action?.id!=='swim'||action.poolId!==poolId)continue;
    if(['entering','exiting'].includes(action.stage)&&action.fixtureId)
      blockedFixtureIds.push(action.fixtureId);
    if(Array.isArray(action.slotCells))reservedCells.push(...slotFootprint(action.slotCells,action.poolMode),...claimedWater(action));
  }
  // No second actor may overtake an older HEAD command for the same pool.
  const own=root.actionQueues?.byResident?.[residentId]?.[0];
  if(!preview&&own?.type==='pool'&&own.poolId===poolId&&poolHouseholdActors(root).some(([id])=>{
    if(id===residentId)return false;
    const earlier=root.actionQueues?.byResident?.[id]?.[0];
    return earlier?.type==='pool'&&earlier.poolId===poolId&&Number.isSafeInteger(earlier.seq)&&earlier.seq<own.seq;
  }))return null;
  if(mode)return planActivity(root.world,poolId,actor.position,mode,reservedCells,blockedFixtureIds,
    targetId?poolResident(root,targetId)?.position:null,handoff?actor.action.slotAnchor:null);
  return planPoolEntry(root.world,actor.position,poolId,{jump,fixtureId,
    blockedFixtureIds,reservedCells});
}

// Each admitted 2×4 (or 4×2) slot has two lengths joined at both ends.
// Cache the circuit by the saved slot array; it never extends into a neighbour's slot.
const circuits=new WeakMap();
export function poolLaneCircuit(cells){
  if(!Array.isArray(cells)||cells.length!==8)return null;
  if(circuits.has(cells))return circuits.get(cells);
  const sorted=[...cells].sort((a,b)=>a-b);
  const width=sorted.filter(c=>Math.floor(c/POOL_GRID_WIDTH)===Math.floor(sorted[0]/POOL_GRID_WIDTH)).length;
  if(width!==2&&width!==4)return null;
  if(!sorted.every((c,i)=>c===sorted[0]+Math.floor(i/width)*POOL_GRID_WIDTH+i%width))return null;
  const height=8/width;
  const loop=sorted.slice(0,width);
  for(let row=1;row<height;row++)loop.push(sorted[(row+1)*width-1]);
  for(let col=width-2;col>=0;col--)loop.push(sorted[8-width+col]);
  for(let row=height-2;row>0;row--)loop.push(sorted[row*width]);
  circuits.set(cells,loop);
  return loop;
}

export const poolEntryMinutes=kind=>kind==='board'?4.5:kind==='steps'?3:2;

// A stationary swimmer cannot occupy a ladder, steps or a board landing.
// Keep the full head/foot margin even while the resident is walking there.
function activityObstacles(world,pool){
 const avoid=new Set();
 for(const f of outdoorsOf(world).poolFixtures||[]){
  if(f.poolId!==pool.poolId)continue;
  avoid.add(f.edgeCell);
  if(f.kind==='board'){
   const [x,z]=SIDES[f.side];
   for(let i=0;i<4;i++)for(let j=-1;j<=2;j++)
    avoid.add(f.edgeCell-i*(x+z*POOL_GRID_WIDTH)+j*(z-x*POOL_GRID_WIDTH));
  }
 }
 return avoid;
}
export function activitySlotAllowed(world,pool,cells,anchor,mode,blocked=new Set()){
 const wet=new Set(pool.cells),avoid=activityObstacles(world,pool),axis=cells[2]===cells[0]+2?1:POOL_GRID_WIDTH;
 if(anchor!==cells[0]+axis+(1+POOL_GRID_WIDTH))return false;
 if(mode==='rest'&&rimYaw(wet,anchor)===null)return false;
 return slotFootprint(cells,mode).every(c=>wet.has(c)&&!blocked.has(c)&&(mode==='train'||!avoid.has(c)));
}
const gap=(a,b)=>Math.hypot(vertex(a).x-vertex(b).x,vertex(a).z-vertex(b).z);
function planActivity(world,poolId,from,mode,reserved,locked,partner,fixed){
 const pool=poolOf(world,poolId);
 if(!pool||mode==='chat'&&!partner)return null;
 const access=poolAccessPoints(world,poolId,{from,blockedFixtureIds:locked});
 if(!access.length)return null;
 const wet=new Set(pool.cells),blocked=new Set(reserved);
 if(mode!=='train')for(const c of activityObstacles(world,pool))blocked.add(c);
 const slots=poolSwimSlots(world,poolId,{reservedCells:[...blocked],all:true}).filter(s=>
  (mode!=='rest'||rimYaw(wet,s.anchorCell)!==null)&&
  slotFootprint(s.cells,mode).every(c=>!blocked.has(c)&&wet.has(c)));
 const pairs=new Map();
 if(partner)for(const slot of slots){
  if(!pairs.has(slot.anchorCell))pairs.set(slot.anchorCell,[]);
  pairs.get(slot.anchorCell).push(slot);
 }
 const W=POOL_GRID_WIDTH,offsets=[2,-2,2*W,-2*W,2*W-1,2*W+1,-2*W-1,-2*W+1,W+2,W-2,-W+2,-W-2];
 for(const entry of access){
  if(reserved.includes(entry.waterCell))continue;
  const peerRoute=partner&&findPath(partner,entry.dryApproach,world);
  if(partner&&!peerRoute)continue;
  const make=(slot,path,landPath)=>({poolId,fixtureId:entry.fixtureId,kind:entry.kind,
   dryApproach:entry.dryApproach,landPath,wetPath:path,slot,revision:outdoorsOf(world).revision??0});
  const route=(slot,other)=>findPoolWaterPath(world,poolId,entry.waterCell,slot.anchorCell,
   {blockedCells:other?[...reserved,...other.cells]:reserved});
  slots.sort((a,b)=>gap(a.anchorCell,entry.waterCell)-gap(b.anchorCell,entry.waterCell));
  for(const s of slots){
   const a=s.anchorCell;
   if(fixed!=null&&a!==fixed)continue;
   if(mode==='train'&&!chooseRun(pool,a,null,0,blocked,3))continue;
   if(!partner){
    const path=route(s);
    if(path)return make(s,path,entry.landPath);
    continue;
   }
   for(const offset of offsets)for(const t of pairs.get(a+offset)||[]){
    if(t.cells.some(k=>s.cells.includes(k))||gap(a,t.anchorCell)>1.4||!clearRun(pool,a,t.anchorCell,blocked))continue;
    const one=route(s,t),two=one&&route(t,s);
    if(two)return {...make(s,one,entry.landPath),peer:make(t,two,peerRoute)};
   }
  }
 }
 return null;
}
