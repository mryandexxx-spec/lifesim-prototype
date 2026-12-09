/** Native travel adapter. Called only by the existing independent actor sweep;
 * the root, household clock, actionQueues and actors remain native owners.
 * No storage write or independent timer. */
import {spatialContext,residentAtHome} from './spatial-context.js';
import {spatialHomeLotId,spatialLotBounds,spatialEdge,spatialPortal,spatialLotPortals,spatialCatalogSnapshot,canEnterSpatialLot,spatialPositionToCity,positionInSpatialPlace,spatialCityToLocal} from './spatial.js';
import {activeResidenceIds,activeResidentActor,isIndependentIntegratedHousehold} from '../resident-registry.js';
import {ACTOR_RADIUS,findPath,isWalkable,isClearLine} from '../navigation.js';
import {poolOccupiesDryPosition} from '../pool-swim-runtime.js';
import {phoneCallEngaged} from '../phone-calls.js';
import {pendingWorkIncident} from '../career-incidents.js';
import {dialogueNeedsDecision} from '../dialogue-decision.js';
import {mealRouteMetersPerSecond} from '../fridge-interaction.js';
import {tickSpatialNeeds} from '../simulation.js';
import {pendingActions,queueHeads,parkQueuedHead} from '../action-queue.js';
import {stepTravel,planTravelAction} from './travel.js';
import {validateTravelLedger,projectTravelEnqueue,projectTravelDispatch,projectTravelCancel,projectTravelStepResult} from './travel-groups.js';
const gap=ACTOR_RADIUS*2-.015,EPS=1e-8;
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=value=>({ok:true,...value}),fail=reason=>({ok:false,reason});
const actors=root=>Object.fromEntries(activeResidenceIds(root).map(id=>[id,activeResidentActor(root,id)]));
const workBound=(root,id)=>['departing','waiting','working','returning'].includes(root.careerSystem?.byResident?.[id]?.currentShift?.phase);
const physicalPeer=(root,id,a)=>!['waiting','working'].includes(root.careerSystem?.byResident?.[id]?.currentShift?.phase)&&poolOccupiesDryPosition(a);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const segmentDistance=(p,a,b)=>{
 const dx=b.x-a.x,dz=b.z-a.z,scale=dx*dx+dz*dz;
 const t=scale<EPS?0:Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/scale));
 return distance(p,{x:a.x+dx*t,z:a.z+dz*t});
};
function cityPoint(spatial,place,p){
 const r=spatialPositionToCity(spatial,place,p);return r.ok?r.point:null;
}
function emptyLotClear(spatial,lotId,p){
 const b=spatialLotBounds(spatial,lotId);
 return !!b&&p.x>=b.minX+ACTOR_RADIUS-EPS&&p.x<=b.maxX-ACTOR_RADIUS+EPS&&
  p.z>=b.minZ+ACTOR_RADIUS-EPS&&p.z<=b.maxZ-ACTOR_RADIUS+EPS;
}
function spatialPositionClear(root,spatial,actor){
 const p=actor.position,place=actor.place;
 if(!positionInSpatialPlace(spatial,place,p))return false;
 if(place.kind==='lot')return place.lotId===spatialHomeLotId(spatial)?
  isWalkable(p.x,p.z,root.world):emptyLotClear(spatial,place.lotId,p);
 const row=spatialEdge(spatial,place.edgeId)?.corridor;
 if(!row||row.kind!=='walk')return false;
 const a=row.points[place.segmentIndex],b=row.points[place.segmentIndex+1];
 return segmentDistance(p,a,b)<=row.halfWidth-ACTOR_RADIUS+EPS;
}
export function validateSpatialRuntime(root,{physical=false}={}){
 const spatial=spatialContext(root);if(!spatial)return false;
 const people=actors(root);
 if(root.additionalSocial&&Object.values(root.travelGroups?.byId||{}).some(g=>g.participants.some(p=>p.seq===root.additionalSocial.seq)))return false;
 if(!validateTravelLedger(spatial,root.actionQueues,root.travelGroups,people))return false;
 for(const [id,a] of Object.entries(people)){
  if(a.action?.id==='travel'&&(workBound(root,id)||phoneCallEngaged(root,id)||
    [root.additionalSocial?.initiator,root.additionalSocial?.partner].includes(id)))return false;
  if(!residentAtHome(root,id)&&[root.additionalSocial?.initiator,root.additionalSocial?.partner].includes(id))return false;
  if(physical&&(!residentAtHome(root,id)||a.action?.id==='travel')&&!spatialPositionClear(root,spatial,a))return false;
 }
 if(physical){
  const entries=Object.entries(people).filter(([id,a])=>physicalPeer(root,id,a));
  for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){
   const [id,a]=entries[i],[peer,b]=entries[j];
   if(residentAtHome(root,id)&&residentAtHome(root,peer))continue; // existing native home inverse handles this pair
   const x=cityPoint(spatial,a.place,a.position),y=cityPoint(spatial,b.place,b.position);
   if(!x||!y||distance(x,y)<gap-EPS)return false;
  }
 }
 return true;
}
function navigation(root,id,spatial,motion){
 const home=spatialHomeLotId(spatial);
 const peerPoints=motion?Object.entries(actors(root)).filter(([peer,a])=>peer!==id&&physicalPeer(root,peer,a))
  .map(([,a])=>cityPoint(spatial,a.place,a.position)).filter(Boolean):[];
 const cityClear=(from,to)=>peerPoints.every(p=>segmentDistance(p,from,to)>=gap-EPS);
 const lotClear=(lot,a,b)=>lot===home?isClearLine(a,b,root.world):
  emptyLotClear(spatial,lot,a)&&emptyLotClear(spatial,lot,b);
 const localPath=(lot,from,to)=>{

   if(lot!==home){
    if(!lotClear(lot,from,to))return null;
    if(!motion)return [to];
    const place={kind:'lot',lotId:lot},safe=(a,b)=>{const x=cityPoint(spatial,place,a),y=cityPoint(spatial,place,b);return Boolean(x&&y&&cityClear(x,y)&&lotClear(lot,a,b));};
    if(safe(from,to))return [to];
    // Convex empty preview area: a bounded visibility graph around actual
    // peer discs. No change to native home A*, no new collider.
    const nodes=[from,to];
    for(const worldPoint of peerPoints){
     const p=spatialCityToLocal(spatial,lot,worldPoint);
     if(!p.ok)continue;
     for(let k=0;k<8;k++){
      const angle=k*Math.PI/4,q={x:p.point.x+Math.cos(angle)*(gap+.16),z:p.point.z+Math.sin(angle)*(gap+.16)};
      if(lotClear(lot,q,q)&&safe(q,q))nodes.push(q);
     }
    }
    const d=Array(nodes.length).fill(Infinity),prev=Array(nodes.length).fill(-1),done=new Set();d[0]=0;
    for(let n=0;n<nodes.length;n++){
     let i=-1;for(let j=0;j<nodes.length;j++)if(!done.has(j)&&(i<0||d[j]<d[i]))i=j;
     if(i<0||!Number.isFinite(d[i]))break;
     if(i===1){const path=[];for(let j=1;j!==0;j=prev[j])path.unshift(nodes[j]);return path;}
     done.add(i);
     for(let j=0;j<nodes.length;j++)if(!done.has(j)&&safe(nodes[i],nodes[j])){
      const cost=d[i]+distance(nodes[i],nodes[j]);if(cost<d[j]){d[j]=cost;prev[j]=i;}
     }
    }
    return [to]; // motion step rechecks actual swept clearance and waits.
   }
  if(!lotClear(lot,from,from)||!lotClear(lot,to,to))return null;
  let path=findPath(from,to,root.world);
  if(motion&&path){
   let last=from;
   const safe=(a,b)=>{const x=cityPoint(spatial,{kind:'lot',lotId:lot},a),y=cityPoint(spatial,{kind:'lot',lotId:lot},b);return !!x&&!!y&&cityClear(x,y);};
   if(path.some(p=>{const blocked=!safe(last,p);last=p;return blocked;}))path=findPath(from,to,root.world,safe)||path;
  }
  return path;
 };
 return {localPath,localClear:lotClear,cityClear};
}
function ready(root,id){
 return !workBound(root,id)&&!phoneCallEngaged(root,id)&&!pendingWorkIncident(root,id)&&
  root.recruitmentSystem?.byResident?.[id]?.phase!=='interview_active'&&
  !root.socialAction&&![root.additionalSocial?.initiator,root.additionalSocial?.partner].includes(id);
}
function earlierInvitation(root,id,seq){
 return residentAtHome(root,id)&&queueHeads(root.actionQueues).some(({residentId,command})=>
  residentId!==id&&residentAtHome(root,residentId)&&command.type==='conversation'&&command.targetId===id&&
  command.seq<seq&&ready(root,residentId)&&!activeResidentActor(root,residentId)?.action);
}
function adoptGroup(root,result){
 root.actionQueues=result.queues;root.travelGroups=result.groups;
 for(const [id,action] of Object.entries(result.actions||{})){
  const a=activeResidentActor(root,id);a.action=action;a.event=action?'Идёт к выбранному месту':'Маршрут остановлен';
 }
}
export function enqueueNativeTravel(root,request){
 const s=spatialContext(root);
 if(!s||!isIndependentIntegratedHousehold(root)||dialogueNeedsDecision(root))return fail('travel-unavailable');
 const r=projectTravelEnqueue(s,root.actionQueues,root.travelGroups,actors(root),request);
 if(r.ok){
  const portal=spatialPortal(s,request.toPortalId);
  for(const p of request.participants){
   const nav=navigation(root,p.residentId,s,false);
   if(!nav.localClear(portal.lotId,p.arrivalPoint,p.arrivalPoint)||!nav.localPath(portal.lotId,portal.point,p.arrivalPoint))return fail('travel-arrival-unreachable');
  }
  adoptGroup(root,r);
 }
 return r.ok?ok({travelId:r.travelId}):r;
}
export function cancelNativeTravel(root,travelId){
 const s=spatialContext(root);
 if(!s||!isIndependentIntegratedHousehold(root)||dialogueNeedsDecision(root))return fail('travel-unavailable');
 const r=projectTravelCancel(s,root.actionQueues,root.travelGroups,actors(root),travelId);
 if(r.ok)adoptGroup(root,r);
 return r.ok?ok({travelId}):r;
}
export function parkAwayHomeHead(root,id,seq){
 if(!spatialContext(root)||residentAtHome(root,id)||!activeResidentActor(root,id)||dialogueNeedsDecision(root)||
  pendingActions(root.actionQueues,id)[0]?.type==='travel')return false;
 return parkQueuedHead(root.actionQueues,id,seq,'invalid-destination',root.minutes);
}
/** Career retains its own phase priority. If the single new intent cannot
 * fit, do not erase the existing action: native late-work policy applies. */
export function deferNativeTravelForWork(root,id){
 const s=spatialContext(root),a=activeResidentActor(root,id);
 if(!s||a?.action?.id!=='travel'||!validateSpatialRuntime(root))return false;
 const groupId=a.action.travelId,request={toPortalId:a.action.toPortalId,participants:[{residentId:id,arrivalPoint:copy(a.action.arrivalPoint)}]};
 const nextActors=actors(root),groups=copy(root.travelGroups);
 nextActors[id]={...a,action:null};
 if(!Object.values(nextActors).some(p=>p.action?.id==='travel'&&p.action.travelId===groupId))delete groups.byId[groupId];
 const r=projectTravelEnqueue(s,root.actionQueues,groups,nextActors,request);
 if(!r.ok)return false;
 adoptGroup(root,r);a.action=null;a.event='Маршрут отложен до окончания работы';
 return true;
}
export function dispatchNativeTravel(root){
 const s=spatialContext(root);
 if(!s||root.paused||dialogueNeedsDecision(root))return 0;
 let started=0;
 for(const g of Object.values(root.travelGroups.byId).sort((a,b)=>a.id-b.id)){
  if(!g.participants.every(p=>pendingActions(root.actionQueues,p.residentId)[0]?.seq===p.seq))continue;
  const r=projectTravelDispatch(s,root.actionQueues,root.travelGroups,actors(root),g.id,{
   canStart:id=>ready(root,id)&&!earlierInvitation(root,id,pendingActions(root.actionQueues,id)[0].seq),
   navFor:id=>navigation(root,id,s,false)});
  if(r.ok){adoptGroup(root,r);started++;}
 }
 return started;
}
/** Called once after native career/clock phases, instead of ordinary home
 * tick, for a traveler or an offsite idle resident. */
export function tickNativeSpatialResident(root,id,actor,minutes){
 const s=spatialContext(root);
 if(!s)return false;
 if(actor.action?.id!=='travel'&&residentAtHome(root,id))return false;
 if(actor.action?.id==='travel'){
  const budget=Math.min(2,Math.max(0,minutes*mealRouteMetersPerSecond(actor.action)/3));
  const result=stepTravel(s,actor,budget,navigation(root,id,s,true));
  if(!result.ok)throw Error('Unsupported native travel step: '+result.reason);
  const projected=projectTravelStepResult(s,root.actionQueues,root.travelGroups,actors(root),id,result);
  if(!projected.ok)throw Error('Unsupported native travel projection: '+projected.reason);
  if(!spatialPositionClear(root,s,{...actor,...projected.actorPatch}))throw Error('Unsupported spatial clearance');
  if(durableHandoffRoots.has(root)&&sceneKey(actor.place)!==sceneKey(projected.actorPatch.place)){
   actor.event='Ожидает подтверждения перехода';
  }else adoptStep(root,actor,projected,result.status);
 }
 const context=residentAtHome(root,id)?{kind:'home',world:root.world}:{kind:'empty'};
 if(!tickSpatialNeeds(actor,minutes,context))throw Error('Unsupported spatial needs state');
 actor.minutes=root.minutes;
 return true;
}

/** Compare outside peers only in the common city frame; never compare a
 * neighbor's local X/Z with the home actor's local X/Z. */
export function outsidePeersClearForHome(root,id,from,to){
 const s=spatialContext(root);if(!s)return true;
 // Native approaches may carry seat/resource metadata. The strict spatial
 // codec owns positions only; project their coordinates without altering
 // the original plan or relaxing finite/bounds/collision validation.
 const place={kind:'lot',lotId:spatialHomeLotId(s)},a=cityPoint(s,place,{x:from?.x,z:from?.z}),b=cityPoint(s,place,{x:to?.x,z:to?.z});
 if(!a||!b)return false;
 return Object.entries(actors(root)).every(([peer,p])=>{
  if(peer===id||residentAtHome(root,peer)||!physicalPeer(root,peer,p))return true;
  const point=cityPoint(s,p.place,p.position);return point&&segmentDistance(point,a,b)>=gap-EPS;
 });
}

/** A read-only native route/arrival preview. Candidates use the actual
 * admitted owner and same local navigation, never an approximate teleport.
 * A queued command must still be re-planned by the native FIFO at admission. */
export function previewNativeDestination(root,lotId,participantIds){
 const s=spatialContext(root);
 if(!s||!Array.isArray(participantIds)||participantIds.length<1||participantIds.length>4||
  new Set(participantIds).size!==participantIds.length||!canEnterSpatialLot(s,lotId))return fail('destination-unavailable');
 const people=actors(root);
 if(participantIds.some(id=>!Object.hasOwn(people,id)))return fail('foreign-participant');
 const bounds=spatialLotBounds(s,lotId),snap=spatialCatalogSnapshot(s);
 if(!bounds||!snap.ok)return fail('destination-unavailable');
 const incoming=new Set(snap.value.edges.filter(e=>e.enabled).map(e=>e.to));
 const portals=spatialLotPortals(s,lotId).filter(p=>incoming.has(p.id));
 const avoid=Object.entries(people).filter(([id,a])=>!participantIds.includes(id)&&a.place.kind==='lot'&&a.place.lotId===lotId&&physicalPeer(root,id,a)).map(([,a])=>a.position);
 for(const portal of portals){
  const points=[];
  // Bounded search near the entry, separated from every authored gateway.
  const gates=spatialLotPortals(s,lotId).map(p=>p.point);
  for(let radius=1.1;radius<=8.01;radius+=.65)for(let k=0;k<16;k++){
   const angle=k*Math.PI/8,p={x:portal.point.x+Math.cos(angle)*radius,z:portal.point.z+Math.sin(angle)*radius};
   if(p.x<bounds.minX+ACTOR_RADIUS||p.x>bounds.maxX-ACTOR_RADIUS||p.z<bounds.minZ+ACTOR_RADIUS||p.z>bounds.maxZ-ACTOR_RADIUS||
      gates.some(g=>distance(g,p)<ACTOR_RADIUS*2+.45)||avoid.some(g=>distance(g,p)<ACTOR_RADIUS*2+.1))continue;
   points.push(p);
  }
  const participants=[],routes=[];
  for(const id of participantIds){
   const nav=navigation(root,id,s,false),actor={...people[id],action:null};
   let chosen=null;
   for(const p of points){
    if(participants.some(other=>distance(other.arrivalPoint,p)<ACTOR_RADIUS*2+.2))continue;
    const planned=planTravelAction(s,actor,{travelId:1,toPortalId:portal.id,arrivalPoint:p},nav);
    if(planned.ok){chosen={p,planned};break;}
   }
   if(!chosen)break;
   participants.push({residentId:id,arrivalPoint:chosen.p});routes.push({residentId:id,edgeIds:chosen.planned.action.edgeIds});
  }
  if(participants.length===participantIds.length)return ok({request:{toPortalId:portal.id,participants},routes});
 }
 return fail('unreachable-destination');
}

const durableHandoffRoots=new WeakSet(),handoffTokens=new WeakMap();
const sceneKey=p=>p?.kind==='street'?'street':p?.kind==='lot'?'lot:'+p.lotId:null;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function adoptStep(root,actor,projected,status){
 Object.assign(actor,projected.actorPatch);root.travelGroups=projected.groups;
 actor.event=status==='arrived'?'Пришёл в выбранное место':status==='blocked'?'Маршрут заблокирован':'Идёт к выбранному месту';
 if(status==='arrived')actor.autonomy.nextAt=Math.max(actor.autonomy.nextAt||0,root.minutes+7);
}
/** Browser composition opts in only when it owns a qualified renderer and
 * the guarded city2 session. A native tick stops at the physical anchor,
 * before changing scene frame. The same sweep still advances needs once. */
export function requireDurableTravelHandoffs(root){
 if(!spatialContext(root)||!isIndependentIntegratedHousehold(root))return false;
 durableHandoffRoots.add(root);return true;
}
function handoff(root,id){
 const s=spatialContext(root),actor=activeResidentActor(root,id);
 if(!s||actor?.action?.id!=='travel'||root.paused||dialogueNeedsDecision(root)||workBound(root,id))return null;
 const result=stepTravel(s,actor,.001,navigation(root,id,s,true));
 if(!result.ok||!['handoff','arrived'].includes(result.status)||result.meters>1e-5||
  sceneKey(actor.place)===sceneKey(result.place))return null;
 const projected=projectTravelStepResult(s,root.actionQueues,root.travelGroups,actors(root),id,result);
 if(!projected.ok||!spatialPositionClear(root,s,{...actor,...projected.actorPatch}))return null;
 return {actor,result,projected};
}
export function prepareNativeTravelHandoff(root,id){
 if(!durableHandoffRoots.has(root))return fail('handoff-not-enabled');
 const h=handoff(root,id);if(!h)return fail('not-at-boundary');
 const token=Object.freeze({});
 handoffTokens.set(token,{root,id,actor:h.actor,action:h.actor.action,
  stamp:copy([h.actor.position,h.actor.place,h.actor.action]),target:copy(h.result.place),spatial:spatialContext(root)});
 return ok({token,residentId:id,place:copy(h.result.place)});
}
/** Consume the exact live proposal once and rederive against the strict
 * detached candidate. Cannot be used to apply caller supplied coordinates. */
export function applyNativeTravelHandoff(root,token,candidate){
 const p=handoffTokens.get(token);handoffTokens.delete(token);
 const a=p&&activeResidentActor(root,p.id);
 if(!p||p.root!==root||p.actor!==a||p.action!==a.action||
  p.spatial!==spatialContext(root)||p.spatial!==spatialContext(candidate)||
  !same(p.stamp,[a.position,a.place,a.action]))return fail('stale-travel-handoff');
 const current=handoff(root,p.id),next=handoff(candidate,p.id);
 if(!current||!next||!same(current.result,next.result)||!same(next.result.place,p.target))return fail('stale-travel-handoff');
 adoptStep(candidate,next.actor,next.projected,next.result.status);
 return ok({residentId:p.id,place:copy(next.actor.place)});
}
