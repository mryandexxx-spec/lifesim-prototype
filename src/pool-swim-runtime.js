import {POOL_ACTIVITIES,poolProfile,poolThreshold,newPoolMode,slotFootprint,stationary} from './pool-activities.js';
import {HOBBY_SKILLS,FITNESS_SKILL_ID} from './hobby-reading.js';
import {newSkillProgress,SKILL_XP_RATE,scaleSkillXP} from './skills-engine.js';
import {evaluatePoolLeisure} from './gifts-leisure.js';
import {residentAtHome} from './city/spatial-context.js';
import {startCourse,advanceCourse,validCourse,claimedWater} from './pool-course.js';
/** LOT-D2b: one deterministic, headless swim action on the existing household clock.
 * Dry travel is the existing game's land A*. Wet travel uses D2a four-neighbour paths.
 * All exclusive resources are derived from the two canonical resident actions.
 * No separate scheduler, renderer, wallet or save schema.
 */
import {activitySlotAllowed,planPoolAdmission,planPoolEntry,planPoolExit,planPoolRecovery,
  poolAccessPoints,poolLaneCircuit,poolEntryMinutes,poolHouseholdActors,poolResident} from './pool-navigation.js';
import {validPoolId,POOL_GRID_WIDTH} from './pool-topology.js';
import {ACTOR_RADIUS,isWalkable,nearestWalkable,findPath} from './navigation.js';

export const SWIM_MINUTES=POOL_ACTIVITIES.swim.minutes;
export const SWIM_EFFECTS=POOL_ACTIVITIES.swim.effects;
export const SWIM_START=Object.freeze({energy:30,bladder:25});
export const SWIM_EMERGENCY=Object.freeze({energy:12,bladder:10});
export const SWIM_MAX_WAIT_MINUTES=60;
// A former partner may be standing on the only landing after a cancellation.
const SHORE_RETRY_MINUTES=7;
const STAGES=['approaching','waiting','entering','swimming','exiting','recovering'];
const validCell=n=>Number.isSafeInteger(n)&&n>=0&&n<3072;
const validPoint=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
const clamp=n=>Math.max(0,Math.min(100,n));
// Resolve only when an action is called: simulation and navigation share an ESM cycle.
const actorFor=(root,id)=>poolResident(root,id);
const peers=(root,id)=>poolHouseholdActors(root).filter(([key])=>key!==id).map(([,a])=>a.action);
const active=a=>a?.id==='swim';
// A swimmer's saved position is a dry recovery anchor, not their physical
// occupancy. The entrance token covers wet transition exclusivity; after
// climbing, clearing the action makes the actual dry landing a land obstacle.
export function poolOccupiesDryPosition(actor){
  const a=actor?.action;
  return !active(a)||['approaching','waiting'].includes(a.stage)||
    (a.stage==='entering'&&a.elapsed<poolEntryMinutes(a.entryKind));
}
function poolLandingClear(root,id,point){
  const gap=ACTOR_RADIUS*2-.015;
  return poolHouseholdActors(root).every(([other,actor])=>other===id||
    ['working','waiting'].includes(root.careerSystem?.byResident?.[other]?.currentShift?.phase)||
    !poolOccupiesDryPosition(actor)||
    Math.hypot(actor.position.x-point.x,actor.position.z-point.z)>=gap);
}
const pool=(root,id)=>root?.world?.outdoors?.pools?.find(p=>p.poolId===id);
// Validate both endpoints before deriving any cell ranges from peer data.
// Old in-flight circuits keep their original, eight-cell exclusion area.
function separatedRuns(root,id,p,a){
  // A planned walk into or out of the water owns its remaining route
  // even when the actor is no longer in the swimming phase.
  const lease=new Set(claimedWater(a));
  for(const other of peers(root,id)){
    if(!active(other)||other.poolId!==a.poolId||
      !(a.course||other.course||a.entryCut!=null||other.entryCut!=null))continue;
    if(!validSwimShape(other)||other.course&&!validCourse(p,other))continue;
    if(a.waterPair&&a.waterPair.session===other.waterPair?.session&&
      (dryStage(a)||dryStage(other)))continue;
    if(claimedWater(other).some(k=>lease.has(k)))return false;
    if(other.poolMode==='float'&&slotFootprint(other.slotCells,'float').some(k=>lease.has(k)))return false;
  }
  return true;
}
const fixtures=root=>root?.world?.outdoors?.poolFixtures||[];
const inPool=(root,a)=>Boolean(pool(root,a.poolId)?.cells?.includes(a.waterCell));
const otherFixture=(root,id,fixtureId)=>{
  return peers(root,id).some(a=>active(a)&&a.fixtureId===fixtureId&&
    (a.stage==='entering'||(a.stage==='exiting'&&(Array.isArray(a.exitWetPath)||a.entryCut!=null))));
};
// A springboard is a legal *entry*, never an exit. The D2a planner
// deliberately excludes boards from ordinary access points, so keep the
// original entry kind when revalidating an already admitted jump.
const entryOpen=(root,a)=>poolAccessPoints(root.world,a.poolId,
  {board:a.entryKind==='board',blockedFixtureIds:[]})
  .some(p=>p.fixtureId===a.fixtureId);
const cleanup=(root,id,message,point=null)=>{
  const actor=actorFor(root,id);
  if(!actor)return;
  if(validPoint(point)&&isWalkable(point.x,point.z,root.world))
    actor.position={...point};
  else if(!isWalkable(actor.position.x,actor.position.z,root.world)){
    const fallback=nearestWalkable(actor.position,root.world);
    if(fallback)actor.position={...fallback};
  }
  const departing=actor.action;
  actor.action=null;
  // A work transition, blocked approach or a critical need can remove the
  // second participant after the first has already ticked. Detach this
  // exact session now so even an immediate save has no orphaned partner.
  if(departing?.waterPair){
    const peer=partnerOf(departing,id),other=actorFor(root,peer)?.action;
    if(other?.waterPair?.session===departing.waterPair.session&&
       !['exiting','recovering'].includes(other.stage))requestPoolExit(root,peer,'partner-left');
  }
  actor.event=message;
  actor.autonomy.nextAt=Math.max(actor.autonomy.nextAt||0,root.minutes+7);
};
const occupiedCells=(root,id)=>{
  return peers(root,id).flatMap(a=>active(a)?[...slotFootprint(a.slotCells,a.poolMode),...claimedWater(a)]:[]);
};
const otherBusyFixtures=(root,id)=>{
  return peers(root,id).flatMap(a=>active(a)&&(a.stage==='entering'||
    (a.stage==='exiting'&&(Array.isArray(a.exitWetPath)||a.entryCut!=null)))&&a.fixtureId?[a.fixtureId]:[]);
};

const dryStage=a=>['approaching','waiting'].includes(a?.stage);
const partnerOf=(a,id)=>a.waterPair.owner===id?a.waterPair.partner:a.waterPair.owner;
const residentUnavailableForHome=(root,id)=>['departing','waiting','working','returning'].includes(root.careerSystem?.byResident?.[id]?.currentShift?.phase);
const phoneCallEngaged=(root,id)=>[root.phoneCalls?.active?.from,root.phoneCalls?.active?.to].includes(id);
const freeForPool=(root,id)=>residentAtHome(root,id)&&!residentUnavailableForHome(root,id)&&
 !phoneCallEngaged(root,id)&&![root.additionalSocial?.initiator,root.additionalSocial?.partner].includes(id);
export function poolNeedsReady(actor,mode){
 const min=poolThreshold(mode);
 return actor?.needs?.energy>=min.energy&&actor.needs.bladder>=min.bladder;
}
export function activityAdmission(root,id,request,{preview=false,handoff=false}={}){
 const actor=actorFor(root,id),mode=request?.actionId,target=request?.targetId;
 if(!actor||!request||!newPoolMode(mode)&&!['swim','jump'].includes(mode)||
    (!preview&&(actor.action&&!handoff||root.paused||root.socialAction||!freeForPool(root,id)))||
    !poolNeedsReady(actor,mode)||!root.world)return null;
 if(mode==='chat'){
  const b=actorFor(root,target);
  if(!b||id===target||!freeForPool(root,target)||!poolNeedsReady(b,mode)||
   !preview&&(b.action||(root.actionQueues?.byResident?.[target]?.[0]?.seq??Infinity)<(request.seq??Infinity)))return null;
 }else if(target!=null)return null;
 return planPoolAdmission(root,id,request.poolId,{jump:mode==='jump',fixtureId:request.fixtureId||null,
  mode:newPoolMode(mode)?mode:null,targetId:target,preview,handoff});
}
export function canBeginPoolSwim(root,id,request){
 return Boolean(activityAdmission(root,id,request));
}
export function beginPoolSwim(root,id,request){
 const plan=activityAdmission(root,id,request);
 if(!plan)return null;
 if(plan.peer&&!evaluatePoolLeisure(root,id,request.targetId)?.accepted){
  actorFor(root,id).event='Приглашение в бассейн отклонено';
  return {refused:true};
 }
 return installPlan(root,id,request,plan);
}
function installPlan(root,id,request,plan){
 const mode=request.actionId;
 const action=makeSwimmer(root,id,mode,plan);
 if(plan.peer){
  const peer=request.targetId,other=makeSwimmer(root,peer,mode,plan.peer);
  const link={owner:id,partner:peer,session:action.runId};
  action.waterPair={...link,otherAnchor:other.slotAnchor};
  other.waterPair={...link,otherAnchor:action.slotAnchor};
 }
 return {landPath:plan.landPath,action};
}
function makeSwimmer(root,id,mode,plan){
  const actor=actorFor(root,id);
  // D2a already validates the real route, exit, slot, fixture and current FIFO.
  const a={id:'swim',phase:'walking',stage:'approaching',automatic:false,
    elapsed:0,waterElapsed:0,waitElapsed:0,poolId:plan.poolId,
    fixtureId:plan.fixtureId,entryKind:plan.kind,slotId:plan.slot.slotId,
    slotCells:[...plan.slot.cells],slotAnchor:plan.slot.anchorCell,
    dryApproach:{...plan.dryApproach},waterCell:plan.wetPath[0],
    entryWetPath:[...plan.wetPath],wetPathIndex:0,wetProgress:0,
    laneIndex:0,laneDirection:1,revision:plan.revision,
    exitRequested:null,runId:id+':'+(root.actionQueues?.nextSeq||1)+':'+Math.round(root.minutes*100)};
  if(newPoolMode(mode))a.poolMode=mode;
  actor.action=a;
  actor.event='Идёт к бассейну';
  return a;
}

/** Called only after the EXISTING dry A* walker reaches the actual ladder/steps. */
export function arrivePoolApproach(root,id){
  const actor=actorFor(root,id),a=actor?.action;
  if(!active(a)||a.stage!=='approaching'||!validPoint(a.dryApproach)||
    Math.hypot(actor.position.x-a.dryApproach.x,
      actor.position.z-a.dryApproach.z)>.15)return false;
  a.stage='waiting';a.phase='using';a.waitElapsed=0;
  actor.event='Ждёт свободного входа';
  return true;
}
const validSwimShape=a=>active(a)&&STAGES.includes(a.stage)&&
  (!Object.hasOwn(a,'poolMode')||newPoolMode(a.poolMode)&&a.entryKind!=='board'&&
    a.waterElapsed<=poolProfile(a).minutes&&(a.stage!=='swimming'||Boolean(a.course)))&&
  (a.poolMode==='chat'?Boolean(a.waterPair&&Object.keys(a.waterPair).length===4&&
    typeof a.waterPair.session==='string'&&typeof a.waterPair.owner==='string'&&typeof a.waterPair.partner==='string'&&
    a.waterPair.owner!==a.waterPair.partner&&validCell(a.waterPair.otherAnchor)):!Object.hasOwn(a,'waterPair'))&&
  (!Object.hasOwn(a,'course')||Boolean(a.course&&typeof a.course==='object'&&
    !Array.isArray(a.course)&&['swimming','exiting','recovering'].includes(a.stage)))&&
  (!Object.hasOwn(a,'entryCut')||!a.course&&a.waterElapsed===0&&
    ['exiting','recovering'].includes(a.stage)&&Number.isFinite(a.entryCut)&&a.entryCut>=0&&
    a.entryCut<=poolEntryMinutes(a.entryKind)+.6*(a.entryWetPath?.length-1)+1e-8)&&
  (a.exitWetPath==null||Array.isArray(a.exitWetPath)&&a.exitWetPath.length<=512&&a.exitWetPath.every(validCell))&&
  validPoolId(a.poolId)&&typeof a.fixtureId==='string'&&
  typeof a.slotId==='string'&&a.slotId.length<=64&&
  Array.isArray(a.slotCells)&&a.slotCells.length===8&&
  a.slotCells.every(validCell)&&new Set(a.slotCells).size===8&&
  validCell(a.slotAnchor)&&a.slotCells.includes(a.slotAnchor)&&
  validCell(a.waterCell)&&validPoint(a.dryApproach)&&
  Array.isArray(a.entryWetPath)&&a.entryWetPath.length>=1&&
  a.entryWetPath.length<=512&&a.entryWetPath.every(validCell)&&
  Number.isFinite(a.waterElapsed)&&a.waterElapsed>=0&&a.waterElapsed<=SWIM_MINUTES&&
  Number.isFinite(a.waitElapsed)&&a.waitElapsed>=0&&a.waitElapsed<=SWIM_MAX_WAIT_MINUTES&&
  Number.isFinite(a.elapsed)&&a.elapsed>=0&&a.elapsed<=1000&&
  Number.isSafeInteger(a.wetPathIndex)&&a.wetPathIndex>=0&&
  a.wetPathIndex<Math.max(1,Array.isArray(a.exitWetPath)&&['exiting','recovering'].includes(a.stage)?a.exitWetPath.length:a.entryWetPath.length)&&
  Number.isFinite(a.wetProgress)&&a.wetProgress>=0&&a.wetProgress<1&&
  Number.isSafeInteger(a.laneIndex)&&a.laneIndex>=0&&a.laneIndex<=512&&
  (a.laneDirection===1||a.laneDirection===-1)&&
  typeof a.runId==='string'&&a.runId.length<=96;

/** v1 optional data: structural restore only; topology is checked AFTER world load. */
export function sanitizeSwimAction(raw){
  if(!validSwimShape(raw)||(raw.automatic!==true&&raw.automatic!==false))return null;
  const a={...raw,automatic:raw.automatic===true,
    ...(raw.waterPair?{waterPair:{...raw.waterPair}}:{}),
    ...(raw.course?{course:{...raw.course}}:{}),
    phase:raw.stage==='approaching'?'walking':'using',
    slotCells:[...raw.slotCells],entryWetPath:[...raw.entryWetPath],
    dryApproach:{...raw.dryApproach}};
  a.exitRequested=typeof raw.exitRequested==='string'?raw.exitRequested:null;
  return a;
}

function activityValid(root,id,p,a){
 if(!a.poolMode)return true;
 if(!poolLaneCircuit(a.slotCells)||!activitySlotAllowed(root.world,p,a.slotCells,a.slotAnchor,a.poolMode))return false;
 const occupied=slotFootprint(a.slotCells,a.poolMode);
 if(peers(root,id).some(b=>active(b)&&b.poolId===a.poolId&&Array.isArray(b.slotCells)&&
    slotFootprint(b.slotCells,b.poolMode).some(c=>occupied.includes(c))))return false;
 if(!a.waterPair)return true;
 const x=a.waterPair,b=actorFor(root,partnerOf(a,id))?.action;
 if(![x.owner,x.partner].includes(id)||!x.session.startsWith(x.owner+':')||!p.cells.includes(x.otherAnchor))return false;
 const gap=Math.hypot(x.otherAnchor%64-a.slotAnchor%64,Math.floor(x.otherAnchor/64)-Math.floor(a.slotAnchor/64))*.5;
 if(gap<1||gap>1.4)return false;
 return ['exiting','recovering'].includes(a.stage)||pairedActions(a,b,id);
}

/** Restore validates against current topology, fixture and the other swimmer.
 * If impossible, actor remains on a verified dry anchor, never stranded in water.
 */
export function validateRestoredPoolSwim(root,id){
  const actor=actorFor(root,id),a=actor?.action;
  if(!active(a))return true;
  const p=pool(root,a.poolId);
  const others=peers(root,id);
  const valid=validSwimShape(a)&&p&&activityValid(root,id,p,a)&&
    (!a.course||validCourse(p,a))&&separatedRuns(root,id,p,a)&&a.slotCells.every(c=>p.cells.includes(c))&&
    p.cells.includes(a.waterCell)&&
    a.entryWetPath.every(c=>p.cells.includes(c))&&
    !a.slotCells.some(c=>others.some(other=>active(other)&&other.slotCells?.includes(c)))&&
    validPoint(a.dryApproach)&&isWalkable(a.dryApproach.x,a.dryApproach.z,root.world)&&
    (a.stage==='recovering'||entryOpen(root,a)||
      Boolean(planPoolExit(root.world,a.poolId,a.waterCell)));
  if(!valid){
    cleanup(root,id,'Плавание остановлено после загрузки: безопасное восстановление');
    return false;
  }
  // Keep the exact, checked transit fraction. Only replan broken historical paths.
  if(['exiting','recovering'].includes(a.stage)&&validateCheckpointPoolSwim(root,id))return true;
  // Saved exit routes are transient. Recompute against the RESTORED world,
  // rather than trusting unvalidated persisted waypoints or equipment tokens.
  if(a.stage==='exiting'){
    a.exitWetPath=null;a.wetPathIndex=0;a.wetProgress=0;
  }
  if(a.stage==='recovering'){
    const rescue=planPoolRecovery(root.world,a.poolId,a.waterCell);
    if(!rescue){cleanup(root,id,'Восстановление пути к суше');return false;}
    a.exitWetPath=rescue.waterPath;
    a.exitDryApproach=rescue.dryApproach;
    a.wetPathIndex=0;a.wetProgress=0;
  }
  if(a.stage==='approaching'&&!findPath(actor.position,a.dryApproach,root.world)){
    cleanup(root,id,'Подход к бассейну изменился');
    return false;
  }
  return true;
}

/** Work has an authoritative scene transition: no resident can swim while away.
 * Save the already credited need changes, release pool resources, keep dry anchor.
 */
export function interruptPoolSwimForWork(root,id){
  const actor=actorFor(root,id);
  if(!active(actor?.action))return false;
  cleanup(root,id,'Плавание прервано: пора на работу');
  return true;
}

/** Player abort, autonomy-mode switch or care request. A swimmer exits safely. */
export function requestPoolExit(root,id,reason='cancelled'){
  const a=actorFor(root,id)?.action;
  if(!active(a))return false;
  if(['approaching','waiting'].includes(a.stage)){
    cleanup(root,id,'Плавание отменено до входа');
  }else{
    a.exitRequested=reason;
    if(a.stage!=='recovering'&&a.stage!=='exiting'){
      if(a.stage==='entering')a.entryCut=a.elapsed;
      a.stage='exiting';a.waitElapsed=0;a.exitWetPath=null;
    }
    a.phase='using';
  }
  return true;
}

function recover(root,id,reason){
  const actor=actorFor(root,id),a=actor?.action;
  if(!active(a))return;
  // If a pool disappeared, the persisted actor is STILL dry; no phantom wet teleport.
  if(!pool(root,a.poolId)){
    cleanup(root,id,'Бассейн изменился — плавание прекращено');
    return;
  }
  const rescue=planPoolRecovery(root.world,a.poolId,a.waterCell,{
    blockedCells:occupiedCells(root,id),dryAvailable:point=>poolLandingClear(root,id,point)});
  if(!rescue){
    // A real person on the shore is not a geometry failure. Keep the
    // swimmer in water and retry; never stack two actors on the dry anchor.
    if(planPoolRecovery(root.world,a.poolId,a.waterCell))return;
    cleanup(root,id,'Экстренное восстановление на суше');
    return;
  }
  // A finished swim delayed only by dry congestion is still a finished
  // swim after a real assisted shoreline exit. Lost equipment, invalid
  // geometry, emergency teleport and any explicit cancellation stay uncredited.
  const completedCongestion=!a.exitRequested&&a.waterElapsed>=poolProfile(a).minutes-1e-9&&
    (reason==='occupied-landing'||reason==='occupied-recovery-landing')&&
    rescue.kind==='assisted-shore'&&poolAccessPoints(root.world,a.poolId).length>0;
  a.stage='recovering';a.phase='using';a.elapsed=0;
  if(!completedCongestion)a.exitRequested=reason;
  // Keep the traversed prefix, including the last heading. Only the
  // untraversed suffix is a lease. A new shore cannot rewind the swimmer.
  const prefix=rescue.waterPath.length?a.exitWetPath?.slice(0,a.wetPathIndex)??[]:[];
  a.exitWetPath=[...prefix,...rescue.waterPath];
  a.wetPathIndex=prefix.length;a.wetProgress=0;
  a.exitDryApproach={...rescue.dryApproach};
  actor.event='Безопасный выход из бассейна';
}
function waitForPoolExit(root,id,a,minutes,reason){
  a.waitElapsed=Math.min(SWIM_MAX_WAIT_MINUTES,a.waitElapsed+minutes);
  const exits=poolAccessPoints(root.world,a.poolId);
  const dryCongested=exits.length>0&&exits.every(p=>!poolLandingClear(root,id,p.dryApproach));
  const finished=!a.exitRequested&&a.waterElapsed>=poolProfile(a).minutes-1e-9;
  if(dryCongested&&(finished||a.waterPair)&&a.waitElapsed>=SHORE_RETRY_MINUTES)
    recover(root,id,'occupied-landing');
  else if(a.waitElapsed>=SWIM_MAX_WAIT_MINUTES)
    recover(root,id,dryCongested?'occupied-landing':reason);
}
function travelWet(a,path,minutes,rate=.6){
  if(!Array.isArray(path)||!path.length)return {done:true,unused:minutes};
  // Reserve the actual time spent crossing water tiles. The spare portion
  // of this tick may be used for a shore climb, but NOT the whole tick:
  // advancing x3 must equal three x1 steps at the same game-minute boundary.
  let budget=minutes;
  while(a.wetPathIndex<path.length-1&&budget>0){
    const remaining=(1-a.wetProgress)*rate;
    const step=Math.min(remaining,budget);
    budget-=step;a.wetProgress+=step/rate;
    if(a.wetProgress>=1-1e-9){
      a.wetPathIndex++;a.wetProgress=0;a.waterCell=path[a.wetPathIndex];
    }
  }
  const done=a.wetPathIndex>=path.length-1;
  return {done,unused:done?Math.max(0,budget):0};
}
function laneTravel(root,a,minutes){
  const path=poolLaneCircuit(a.slotCells);
  const index=path?.indexOf(a.waterCell)??-1;
  if(index<0)return false;
  // The saved water cell also locates pre-circuit saves on their new lap.
  const distance=a.wetProgress+minutes;
  const steps=Math.floor(distance);
  a.wetProgress=distance-steps;
  a.laneIndex=(index+steps)%path.length;
  a.laneDirection=1;
  a.waterCell=path[a.laneIndex];
  return true;
}

// Synchronize the two calls within one household tick. A swimmer who
// just arrived has no active interval yet. Only the second active sample
// can credit both residents, after both have undergone natural decay.
const jointSamples=new WeakMap();
function pairedActions(a,b,id){
 const x=a.waterPair,y=b?.waterPair;
 return Boolean(x&&y&&b.id==='swim'&&b.poolId===a.poolId&&b.poolMode==='chat'&&
  x.owner===y.owner&&x.partner===y.partner&&x.session===y.session&&
  x.session===(id===x.owner?a:b).runId&&x.otherAnchor===b.slotAnchor&&y.otherAnchor===a.slotAnchor&&
  a.waterElapsed===b.waterElapsed);
}
function creditWater(actor,a,minutes){
 const profile=poolProfile(a);
 a.waterElapsed=Math.min(profile.minutes,a.waterElapsed+minutes);a.waitElapsed=0;
 for(const [need,effect] of Object.entries(profile.effects))
  actor.needs[need]=clamp(actor.needs[need]+effect*minutes/profile.minutes);
 if(a.poolMode==='train'){
  actor.skills??=newSkillProgress();
  const xp=actor.skills.xpById,cap=HOBBY_SKILLS.skills[FITNESS_SKILL_ID].xpThresholds.at(-1);
  xp.fitness=Math.min(cap,Math.round(((xp.fitness||0)+scaleSkillXP(minutes/SKILL_XP_RATE))*1e6)/1e6);
 }
}
function finishWater(actor){
 const a=actor.action;
 a.stage='exiting';a.elapsed=0;a.waitElapsed=0;a.exitWetPath=null;
 actor.event='Возвращается к выходу';
}
// A completed hold has an exact safe vertex. Only transfer to an admitted
// next head at that vertex. Otherwise keep the normal dry exit and FIFO.
function tryHandoff(root,id,a,host){
 const next=root.actionQueues?.byResident?.[id]?.[0];
 if(!host?.removeQueuedAction||!stationary(a)||next?.type!=='pool'||next.poolId!==a.poolId||
    !newPoolMode(next.actionId))return false;
 const plan=activityAdmission(root,id,next,{handoff:true});
 if(!plan||plan.peer&&!evaluatePoolLeisure(root,id,next.targetId)?.accepted||
    !host.removeQueuedAction(root.actionQueues,id,next.seq))return false;
 const actor=actorFor(root,id),{action:b}=installPlan(root,id,next,plan);
 b.stage='swimming';b.phase='using';b.waterCell=b.slotAnchor;b.wetPathIndex=b.entryWetPath.length-1;
 startCourse(b);actor.event=poolProfile(b).active;
 return true;
}

/** Called by tickHousehold once per actual game-minute delta, after natural
 * need decay. Pause, x3 and reload all use the same source of elapsed minutes.
 */
export function advancePoolSwim(root,id,minutes,host=null){
  if(root?.paused||!Number.isFinite(minutes)||minutes<=0)return;
  const actor=actorFor(root,id),a=actor?.action;
  if(!active(a))return;
  const p=pool(root,a.poolId);
  if(!p||!a.slotCells.every(c=>p.cells.includes(c))){
    recover(root,id,'removed-pool');return;
  }
  // If needs become critical BEFORE entering water, remain safely dry.
  if(['approaching','waiting'].includes(a.stage)&&
    !poolNeedsReady(actor,a.poolMode)){
    cleanup(root,id,'Плавание отменено: сначала отдохнуть или в туалет');
    return;
  }
  if(a.waterPair&&!['exiting','recovering'].includes(a.stage)){
    const peer=partnerOf(a,id),b=actorFor(root,peer),other=b?.action;
    if(!pairedActions(a,other,id)||other.exitRequested||['exiting','recovering'].includes(other.stage)||
      !freeForPool(root,peer)||!freeForPool(root,id)||
      b.needs.energy<SWIM_EMERGENCY.energy||b.needs.bladder<SWIM_EMERGENCY.bladder){
      requestPoolExit(root,id,'partner-left');return;
    }
  }
  // Auto-off may arrive while still on dry land. Never reroute an already
  // cancelled, not-yet-entered person through a phantom wet exit.
  if(a.exitRequested&&['approaching','waiting'].includes(a.stage)){
    cleanup(root,id,'Плавание отменено до входа');
    return;
  }
  if(a.stage==='approaching'){
    if(!entryOpen(root,a)||!findPath(actor.position,a.dryApproach,root.world))
      cleanup(root,id,'Вход в бассейн стал недоступен');
    return;
  }
  if(actor.needs.energy<SWIM_EMERGENCY.energy||
    actor.needs.bladder<SWIM_EMERGENCY.bladder)
    a.exitRequested='urgent-needs';
  if(a.exitRequested&&!['exiting','recovering'].includes(a.stage)){
    if(a.stage==='entering')a.entryCut=a.elapsed;
    a.stage='exiting';a.waitElapsed=0;a.exitWetPath=null;
  }
  if(a.stage==='waiting'){
    if(!entryOpen(root,a)){cleanup(root,id,'Вход в бассейн удалён');return;}
    if(otherFixture(root,id,a.fixtureId)){
      a.waitElapsed+=minutes;
      if(a.waitElapsed>=SWIM_MAX_WAIT_MINUTES)
        cleanup(root,id,'Время ожидания лестницы истекло');
      return;
    }
    a.stage='entering';a.elapsed=0;a.waitElapsed=0;a.wetPathIndex=0;a.wetProgress=0;
    actor.event='Входит в бассейн';
    return;
  }
  if(a.stage==='entering'){
    if(!entryOpen(root,a)){recover(root,id,'lost-entry');return;}
    const before=a.elapsed;
    a.elapsed+=minutes;
    const entryDuration=poolEntryMinutes(a.entryKind);
    if(a.elapsed<entryDuration)return;
    const wetMinutes=Math.max(0,a.elapsed-entryDuration)-
      Math.max(0,before-entryDuration);
    if(travelWet(a,a.entryWetPath,wetMinutes).done){
      a.stage='swimming';a.elapsed=0;a.waitElapsed=0;a.wetProgress=0;a.laneIndex=0;
      a.waterCell=a.slotAnchor;startCourse(a);
      actor.event=poolProfile(a).active;
    }
    return;
  }
  if(a.stage==='swimming'){
    // Removed/sealed final exits never strand swimmers for another 45 minutes.
    // A temporarily reserved shared ladder remains a valid exit, however.
    if(!poolAccessPoints(root.world,a.poolId).length){
      recover(root,id,'no-safe-exit');return;
    }
    if(a.waterPair){
      const other=actorFor(root,partnerOf(a,id));
      if(other.action.stage!=='swimming'){
        a.waitElapsed=Math.min(SWIM_MAX_WAIT_MINUTES,a.waitElapsed+minutes);
        if(a.waitElapsed>=SWIM_MAX_WAIT_MINUTES)requestPoolExit(root,id,'partner-timeout');
        return;
      }
      if(!host?.settleWaterLeisure)return;
      const sample=jointSamples.get(other.action);
      if(!sample||sample.at!==root.minutes){
        jointSamples.set(a,{at:root.minutes,minutes});return;
      }
      jointSamples.delete(other.action);jointSamples.delete(a);
      const delta=Math.min(minutes,sample.minutes,poolProfile(a).minutes-a.waterElapsed);
      creditWater(actor,a,delta);creditWater(other,other.action,delta);
      if(a.waterElapsed>=poolProfile(a).minutes-1e-9){
        host.settleWaterLeisure(root,a.waterPair.owner,a.waterPair.partner,a.waterPair.session);
        for(const who of [actor,other])finishWater(who);
      }
      return;
    }
    const duration=poolProfile(a).minutes;
    let delta=Math.min(minutes,Math.max(0,duration-a.waterElapsed));
    if(delta>0){
      if(a.course&&!stationary(a)){
        if(a.waitElapsed>0&&Math.floor(a.waitElapsed)===Math.floor(a.waitElapsed+minutes)){
          a.waitElapsed+=minutes;return;
        }
        delta=advanceCourse(p,a,delta,peers(root,id));
        if(!delta){
          a.waitElapsed+=minutes;
          if(a.waitElapsed>=SWIM_MAX_WAIT_MINUTES)requestPoolExit(root,id,'water-busy');
          return;
        }
        a.waitElapsed=0;
      }else if(!a.course&&!laneTravel(root,a,delta)){recover(root,id,'lane-invalid');return;}
      creditWater(actor,a,delta);
    }
    if(a.waterElapsed>=poolProfile(a).minutes-1e-9){
      if(!tryHandoff(root,id,a,host))finishWater(actor);
    }
    return;
  }
  if(a.stage==='exiting'){
    if(a.entryCut!=null&&a.entryCut<poolEntryMinutes(a.entryKind)){
      // Finish the supported climb / feet-first landing, never teleport
      // from the board to the exit when STOP happens during the flight.
      a.entryCut=Math.min(poolEntryMinutes(a.entryKind),a.entryCut+minutes);
      return;
    }
    if(!Array.isArray(a.exitWetPath)){
      const plan=planPoolExit(root.world,a.poolId,a.waterCell,{
        blockedFixtureIds:otherBusyFixtures(root,id),
        blockedCells:occupiedCells(root,id),
        dryAvailable:point=>poolLandingClear(root,id,point)});
      if(!plan){
        waitForPoolExit(root,id,a,minutes,'unavailable-exit');
        return;
      }
      a.fixtureId=plan.fixtureId;
      a.exitWetPath=plan.waterPath;
      a.exitDryApproach=plan.dryApproach;
      a.wetPathIndex=0;a.wetProgress=0;a.elapsed=0;
    }
    if(otherFixture(root,id,a.fixtureId)){
      waitForPoolExit(root,id,a,minutes,'busy-exit');
      return;
    }
    const wet=travelWet(a,a.exitWetPath,minutes);
    if(!wet.done)return;
    // Recheck at the actual wet-to-dry boundary, not only when choosing an
    // exit. A peer can move onto the landing while the swimmer approaches.
    if(!poolLandingClear(root,id,a.exitDryApproach)){
      // Keep the reached shore and original path through a temporary
      // blockage. Losing the path would rewind the projection to open water.
      a.elapsed=Math.max(0,a.elapsed-minutes);
      if(a.elapsed>0)return;
      waitForPoolExit(root,id,a,wet.unused,'occupied-landing');
      return;
    }
    a.elapsed+=wet.unused;
    if(a.elapsed<2)return;
    cleanup(root,id,a.exitRequested?'Вышел из бассейна досрочно':
      a.poolMode?'Занятие в бассейне завершено':'Завершил плавание',a.exitDryApproach);
    return {completed:!a.exitRequested,mode:a.poolMode||'swim'};
  }
  if(a.stage==='recovering'){
    const wet=travelWet(a,a.exitWetPath,minutes);
    if(!wet.done)return;
    if(!poolLandingClear(root,id,a.exitDryApproach)){
      a.elapsed=Math.max(0,a.elapsed-minutes);
      if(!a.elapsed)recover(root,id,'occupied-recovery-landing');
      return;
    }
    if(a.exitWetPath.length){
      a.elapsed+=wet.unused;
      if(a.elapsed<2)return;
    }
    const completed=!a.exitRequested&&a.waterElapsed>=poolProfile(a).minutes-1e-9&&
      a.exitWetPath?.length>0&&poolAccessPoints(root.world,a.poolId).length>0;
    cleanup(root,id,completed?(a.poolMode?'Занятие в бассейне завершено':'Завершил плавание'):'Безопасно покинул бассейн',a.exitDryApproach);
    return {completed,mode:a.poolMode||'swim'};
  }
}


/** Exact native checkpoint validation, unlike v1 restore's intentionally
 * repairing exit reset. Every wet route is checked against actual topology.
 * Validation is read-only and never restarts a swim, changes needs or issues
 * a completion receipt. Actor position remains its native dry anchor. */
export function validateCheckpointPoolSwim(root,id){
 const actor=actorFor(root,id),a=actor?.action,p=pool(root,a?.poolId);
 if(!validSwimShape(a)||!p||!activityValid(root,id,p,a)||actor.activitySession!=null||!['ladder','steps','board'].includes(a.entryKind)||
   a.phase!==(a.stage==='approaching'?'walking':'using')||
   !Number.isSafeInteger(a.revision)||a.revision<0||a.revision>root.world.outdoors.revision||
   !a.runId.startsWith(id+':')||!/^\d+:\d+$/.test(a.runId.slice(id.length+1))||
   !(a.exitRequested===null||typeof a.exitRequested==='string'&&a.exitRequested.length<=80))return false;
 const allowed=['id','phase','stage','automatic','elapsed','waterElapsed','waitElapsed','poolId','fixtureId','entryKind','slotId',
  'slotCells','slotAnchor','dryApproach','waterCell','entryWetPath','wetPathIndex','wetProgress','laneIndex','laneDirection','revision','exitRequested','runId','exitWetPath','exitDryApproach','course','entryCut','poolMode','waterPair'];
 if(Object.keys(a).some(k=>!allowed.includes(k))||Object.keys(a.dryApproach).length!==2)return false;
 const cells=new Set(p.cells),lane=poolLaneCircuit(a.slotCells);
 const adjacent=(x,y)=>Math.abs(x%POOL_GRID_WIDTH-y%POOL_GRID_WIDTH)+Math.abs(Math.floor(x/POOL_GRID_WIDTH)-Math.floor(y/POOL_GRID_WIDTH))===1;
 const pathValid=path=>Array.isArray(path)&&path.length<=512&&path.every((c,i)=>cells.has(c)&&(!i||adjacent(path[i-1],c)));
 const samePoint=(x,y)=>validPoint(x)&&validPoint(y)&&Math.hypot(x.x-y.x,x.z-y.z)<1e-8;
 if(!lane||a.slotId!==a.poolId+':'+a.slotAnchor||!lane.includes(a.slotAnchor)||!cells.has(a.waterCell)||
   !a.slotCells.every(c=>cells.has(c))||!pathValid(a.entryWetPath)||a.entryWetPath.at(-1)!==a.slotAnchor||
   !isWalkable(a.dryApproach.x,a.dryApproach.z,root.world)||
   peers(root,id).some(other=>active(other)&&other.poolId===a.poolId&&other.slotCells.some(c=>a.slotCells.includes(c))))return false;
 if(Object.hasOwn(a,'course')&&(!['swimming','exiting','recovering'].includes(a.stage)||!validCourse(p,a)))return false;
 if(!separatedRuns(root,id,p,a))return false;
 if(a.entryCut!=null){
  const step=Math.floor(Math.max(0,a.entryCut-poolEntryMinutes(a.entryKind))/.6+1e-9);
  if((a.stage!=='recovering'||a.exitWetPath?.length)&&a.entryWetPath[step]!== (a.exitWetPath?.[0]??a.waterCell))return false;
  if(!a.exitRequested||a.entryCut<poolEntryMinutes(a.entryKind)&&a.exitWetPath!=null)return false;
 }
 if(['approaching','waiting','entering'].includes(a.stage)){
  const entry=poolAccessPoints(root.world,a.poolId,{board:a.entryKind==='board'}).find(x=>x.fixtureId===a.fixtureId&&x.kind===a.entryKind);
  if(!entry||!samePoint(entry.dryApproach,a.dryApproach)||entry.waterCell!==a.entryWetPath[0]||
    a.waterElapsed!==0||a.waterCell!==a.entryWetPath[a.wetPathIndex]||!poolAccessPoints(root.world,a.poolId).length)return false;
  if(a.stage==='approaching')return a.wetPathIndex===0&&a.wetProgress===0&&a.elapsed===0&&Boolean(findPath(actor.position,a.dryApproach,root.world));
  if(!samePoint(actor.position,a.dryApproach)&&Math.hypot(actor.position.x-a.dryApproach.x,actor.position.z-a.dryApproach.z)>.15)return false;
  return a.stage!=='waiting'||a.elapsed===0&&a.wetProgress===0&&a.wetPathIndex===0;
 }
 if(a.stage==='swimming')return (a.course||lane.includes(a.waterCell)&&
   (a.waterElapsed===0||lane[a.laneIndex]===a.waterCell))&&a.waterElapsed<poolProfile(a).minutes&&
   poolAccessPoints(root.world,a.poolId).length>0;
 if(a.stage==='exiting'&&a.exitWetPath==null)return Boolean(planPoolExit(root.world,a.poolId,a.waterCell)||planPoolRecovery(root.world,a.poolId,a.waterCell));
 const path=a.exitWetPath;
 if(!pathValid(path)||!validPoint(a.exitDryApproach)||Object.keys(a.exitDryApproach).length!==2||
   !isWalkable(a.exitDryApproach.x,a.exitDryApproach.z,root.world)||
   (path.length?path[a.wetPathIndex]!==a.waterCell:a.wetPathIndex!==0||a.wetProgress!==0))return false;
 if(a.stage==='exiting'){
  const exit=poolAccessPoints(root.world,a.poolId).find(x=>x.fixtureId===a.fixtureId);
  return Boolean(path.length&&exit&&exit.waterCell===path.at(-1)&&samePoint(exit.dryApproach,a.exitDryApproach)&&a.elapsed<2);
 }
 // A recovery shore may have been selected around an occupied landing.
 // Verify that exact geometry, not the current occupancy of unrelated peers.
 // The already walked part can contain a detour around a former
 // obstruction. Verify every step above and the exact terminal edge here.
 if(a.elapsed>=2||a.elapsed>0&&a.wetPathIndex!==path.length-1)return false;
 const recovery=planPoolRecovery(root.world,a.poolId,path.at(-1)??a.waterCell,{
  dryAvailable:point=>samePoint(point,a.exitDryApproach)});
 return Boolean(recovery&&samePoint(recovery.dryApproach,a.exitDryApproach)&&
   recovery.waterPath.length===(path.length?1:0)&&(!path.length||recovery.waterPath[0]===path.at(-1)));
}
