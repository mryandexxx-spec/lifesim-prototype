/** WORLD-03 travel intents: detached atomic proposals over the existing FIFO.
 * The caller owns root/lease/predecessor validation and confirmed adoption.
 * No persistent actor copy is kept here. No timer or storage writes. */
import {restoreTravelActionQueues,appendTravelGroupReferences,consumeTravelGroupReferences} from '../action-queue.js';
import {ACTOR_RADIUS} from '../navigation.js';
import {spatialHomeLotId,spatialPortal,canEnterSpatialLot,positionInSpatialPlace} from './spatial.js';
import {planTravelAction,validateTravelAction,stopTravel,authenticTravelStep} from './travel.js';

const MAX_GROUPS=48;
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,ks)=>record(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const copy=v=>JSON.parse(JSON.stringify(v));
const ok=v=>({ok:true,...v}),fail=reason=>({ok:false,reason});
const seq=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000000;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const samePoint=(a,b)=>a?.x===b?.x&&a?.z===b?.z;
const uniqueIds=ids=>ids.length>=1&&ids.length<=4&&new Set(ids).size===ids.length;
const home=(spatial,actor)=>actor?.place?.kind==='lot'&&actor.place.lotId===spatialHomeLotId(spatial);
const actorEntries=actors=>Object.entries(actors||{});
export const newTravelGroups=()=>({schema:1,byId:{}});
function validGroup(spatial,g,key,ids,nextSeq){
  if(!exact(g,['id','revision','toPortalId','participants'])||!seq(g.id)||String(g.id)!==key||
    g.revision!==spatial.revision||!Array.isArray(g.participants)||
    !uniqueIds(g.participants.map(p=>p?.residentId)))return false;
  const to=spatialPortal(spatial,g.toPortalId);
  if(!to?.lotId)return false;
  return g.participants.every((p,i)=>exact(p,['residentId','seq','arrivalPoint'])&&ids.includes(p.residentId)&&
    p.seq===g.id+i&&seq(p.seq)&&p.seq<nextSeq&&
    positionInSpatialPlace(spatial,{kind:'lot',lotId:to.lotId},p.arrivalPoint)&&
    (g.participants.length===1||dist(p.arrivalPoint,to.point)>=ACTOR_RADIUS*2)&&
    g.participants.slice(0,i).every(other=>dist(p.arrivalPoint,other.arrivalPoint)>=ACTOR_RADIUS*2));
}
/** Strict cross-reference inverse. Old native action validation remains a
 * separate requirement for home actors; this checks only new spatial data. */
export function validateTravelLedger(spatial,queues,groups,actors){
  try{
    const homeLotId=spatialHomeLotId(spatial),ids=Object.keys(actors||{});
    if(!homeLotId||!uniqueIds(ids)||!restoreTravelActionQueues(queues,ids,homeLotId)||
      !exact(groups,['schema','byId'])||groups.schema!==1||!record(groups.byId)||
      Object.keys(groups.byId).length>MAX_GROUPS)return false;
    const refs=new Map(),active=new Map(),reserved=new Set();
    for(const [key,g] of Object.entries(groups.byId)){
      if(!validGroup(spatial,g,key,ids,queues.nextSeq))return false;
      for(const p of g.participants){
        if(reserved.has(p.seq))return false;
        reserved.add(p.seq);
      }
    }
    for(const [id,a] of actorEntries(actors)){
      if(!positionInSpatialPlace(spatial,a?.place,a?.position)||!Object.hasOwn(a,'action'))return false;
      if(a.action?.id==='travel'){
        if(!validateTravelAction(spatial,a)||a.activitySession!=null)return false;
        const group=groups.byId[a.action.travelId],member=group?.participants.find(p=>p.residentId===id);
        if(!member||group.toPortalId!==a.action.toPortalId||
          !samePoint(member.arrivalPoint,a.action.arrivalPoint))return false;
        const list=active.get(group.id)||[];list.push(id);active.set(group.id,list);
      }else if(!home(spatial,a)&&(a.action!==null||a.activitySession!=null))return false;
      for(const row of queues.byResident[id]){
        if(row.type!=='travel'){if(reserved.has(row.seq))return false;continue;}
        const g=groups.byId[row.travelId],p=g?.participants.find(m=>m.residentId===id);
        if(!p||p.seq!==row.seq)return false;
        const list=refs.get(g.id)||[];list.push(id);refs.set(g.id,list);
      }
      if(queues.blockedByResident[id].some(row=>reserved.has(row.seq)))return false;
    }
    for(const g of Object.values(groups.byId)){
      const waiting=refs.get(g.id)||[],running=active.get(g.id)||[];
      if(waiting.length?waiting.length!==g.participants.length||running.length!==0:running.length===0)return false;
    }
    return true;
  }catch{return false;}
}
const ready=(spatial,a)=>Boolean(a?.action===null&&a.activitySession==null&&positionInSpatialPlace(spatial,a.place,a.position));
const refsFor=g=>g.participants.map(({residentId,seq})=>({residentId,seq}));
const validateInput=(s,q,g,a)=>validateTravelLedger(s,q,g,a);
export function projectTravelEnqueue(spatial,queues,groups,actors,request){
  if(!validateInput(spatial,queues,groups,actors)||!exact(request,['toPortalId','participants'])||
    !Array.isArray(request.participants)||!uniqueIds(request.participants.map(p=>p?.residentId))||
    request.participants.some(p=>!exact(p,['residentId','arrivalPoint']))||
    Object.keys(groups.byId).length>=MAX_GROUPS)return fail('invalid-group-request');
  const to=spatialPortal(spatial,request.toPortalId);
  if(!to?.lotId||!canEnterSpatialLot(spatial,to.lotId))return fail('destination-unavailable');
  const q=copy(queues),g=copy(groups),added=appendTravelGroupReferences(q,request.participants.map(p=>p.residentId));
  if(!added)return fail('group-queue-capacity');
  g.byId[added.travelId]={id:added.travelId,revision:spatial.revision,toPortalId:to.id,
    participants:request.participants.map((p,i)=>({...copy(p),seq:added.refs[i].seq}))};
  return validateInput(spatial,q,g,actors)?ok({queues:q,groups:g,travelId:added.travelId}):fail('invalid-group-goals');
}
/** Only the trusted native adapter supplies readiness (work, phone, shared
 * activity, physical access) and per-resident swept-clear nav. No caller
 * arbitrary actor replacement; returned actions are new proposals only. */
export function projectTravelDispatch(spatial,queues,groups,actors,travelId,{canStart,navFor}={}){
  if(!seq(travelId)||!validateInput(spatial,queues,groups,actors)||
    typeof canStart!=='function'||typeof navFor!=='function')return fail('invalid-group-dispatch');
  const group=groups.byId[travelId],q=copy(queues);
  if(!group||!consumeTravelGroupReferences(q,travelId,refsFor(group)))return fail('group-heads-not-ready');
  const actions={};
  for(const p of group.participants){
    const id=p.residentId,a=actors[id];
    if(!ready(spatial,a)||!canStart(id))return fail('group-member-not-ready');
    const planned=planTravelAction(spatial,a,{travelId,toPortalId:group.toPortalId,arrivalPoint:p.arrivalPoint},navFor(id));
    if(!planned.ok)return fail(planned.reason);
    actions[id]=planned.action;
  }
  const projected=Object.fromEntries(actorEntries(actors).map(([id,a])=>[id,Object.hasOwn(actions,id)?{...a,action:actions[id]}:a]));
  return validateInput(spatial,q,groups,projected)?ok({queues:q,groups:copy(groups),actions}):fail('invalid-group-projection');
}
/** Cancels a pending group atomically, or stops its remaining active members.
 * Already arrived members stay where they are. */
export function projectTravelCancel(spatial,queues,groups,actors,travelId){
  if(!seq(travelId)||!validateInput(spatial,queues,groups,actors))return fail('invalid-group-cancel');
  const group=groups.byId[travelId];if(!group)return fail('unknown-group');
  const q=copy(queues),g=copy(groups),actions={};
  const removed=consumeTravelGroupReferences(q,travelId,refsFor(group),{requireHeads:false});
  if(!removed){
    for(const p of group.participants){
      const a=actors[p.residentId];if(a.action?.id!=='travel'||a.action.travelId!==travelId)continue;
      if(!stopTravel(spatial,a).ok)return fail('invalid-group-stop');
      actions[p.residentId]=null;
    }
    if(!Object.keys(actions).length)return fail('unknown-active-group');
  }
  delete g.byId[travelId];
  const projected=Object.fromEntries(actorEntries(actors).map(([id,a])=>[id,Object.hasOwn(actions,id)?{...a,action:null}:a]));
  return validateInput(spatial,q,g,projected)?ok({queues:q,groups:g,actions}):fail('invalid-cancel-projection');
}
/** Adopt a completed single travel step in a DETACHED proposal; remove the
 * group only after its last active reference. Recheck the whole ledger.
 * Native writer must validate original step/proposal identity at commit. */
export function projectTravelStepResult(spatial,queues,groups,actors,id,transition){
  if(!validateInput(spatial,queues,groups,actors)||actors[id]?.action?.id!=='travel'||
    !transition?.ok||!authenticTravelStep(spatial,actors[id],transition)||
    !['moving','handoff','arrived','blocked'].includes(transition.status))
    return fail('invalid-group-step');
  const old=actors[id],travelId=old.action.travelId;
  if(transition.action!==null&&transition.action?.travelId!==travelId||
    (transition.action===null)!==(transition.status==='arrived'))return fail('invalid-group-step-action');
  const patch={position:copy(transition.position),place:copy(transition.place),action:copy(transition.action)};
  const projected={...actors,[id]:{...old,...patch}},g=copy(groups);
  if(!actorEntries(projected).some(([,a])=>a.action?.id==='travel'&&a.action.travelId===travelId))delete g.byId[travelId];
  return validateInput(spatial,queues,g,projected)?ok({groups:g,actorPatch:patch}):fail('invalid-step-projection');
}
