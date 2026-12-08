/** WORLD-03: pure travel plan and one bounded physical transition.
 * No global clock, needs, queue, storage, renderer, or independent scheduler.
 * The native caller owns local A*, swept clearance and confirmed adoption.
 */
import {spatialPortal,spatialLotPortals,spatialEdge,spatialEdgeOpen,spatialPortalPoint,
  canEnterSpatialLot,positionInSpatialPlace,spatialPositionToCity,planSpatialRoute} from './spatial.js';
import {normalizePoint} from './lot-grid.js';

const EPS=1e-8,ANCHOR_EPS=1e-5,MAX_EDGES=256;
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,ks)=>record(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const ok=v=>({ok:true,...v}),fail=reason=>({ok:false,reason});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=p=>normalizePoint(p);
const at=(a,b)=>dist(a,b)<=EPS;
const lotPlace=lotId=>({kind:'lot',lotId});
const streetPlace=(edgeId,segmentIndex)=>({kind:'street',edgeId,segmentIndex});
const copy=v=>JSON.parse(JSON.stringify(v));
const seq=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000000;
const validNav=n=>typeof n?.localPath==='function'&&typeof n.localClear==='function'&&typeof n.cityClear==='function';
const actionKeys=['id','phase','elapsed','automatic','travelId','stage','fromPortalId','toPortalId','edgeIds','edgeIndex','catalogRevision','arrivalPoint'];

export function validateTravelAction(spatial,actor){
  const a=actor?.action,p=actor?.place;
  if(!positionInSpatialPlace(spatial,p,actor?.position)||!exact(a,actionKeys)||
    a.id!=='travel'||a.phase!=='walking'||a.elapsed!==0||a.automatic!==false||
    !seq(a.travelId)||a.catalogRevision!==spatial.revision||
    !Array.isArray(a.edgeIds)||a.edgeIds.length>MAX_EDGES||
    new Set(a.edgeIds).size!==a.edgeIds.length||
    !Number.isSafeInteger(a.edgeIndex)||a.edgeIndex<0||a.edgeIndex>a.edgeIds.length)return false;
  const from=spatialPortal(spatial,a.fromPortalId),to=spatialPortal(spatial,a.toPortalId);
  if(!from||!to?.lotId||!positionInSpatialPlace(spatial,lotPlace(to.lotId),a.arrivalPoint))return false;
  let previous=from.id;
  for(const id of a.edgeIds){
    const row=spatialEdge(spatial,id);
    if(!row||row.edge.from!==previous)return false;
    previous=row.edge.to;
  }
  if(previous!==to.id||!canEnterSpatialLot(spatial,to.lotId))return false;
  // A traveler can leave an already occupied disabled edge, but the remaining
  // itinerary must never authorize entry onto a newly closed edge.
  const firstFuture=a.stage==='exit'?0:a.stage==='street'?a.edgeIndex+1:a.edgeIds.length;
  if(a.edgeIds.slice(firstFuture).some(id=>!spatialEdgeOpen(spatial,id)))return false;
  if(a.stage==='exit')return Boolean(from.lotId&&p.kind==='lot'&&p.lotId===from.lotId&&a.edgeIndex===0);
  if(a.stage==='arrival')return p.kind==='lot'&&p.lotId===to.lotId&&a.edgeIndex===a.edgeIds.length;
  return a.stage==='street'&&p.kind==='street'&&a.edgeIndex<a.edgeIds.length&&
    p.edgeId===a.edgeIds[a.edgeIndex]&&spatialEdge(spatial,p.edgeId)?.corridor.kind==='walk';
}
/** A genuine local route must end at the requested point. Clearance is
 * checked for each actual movement prefix again, even if a path was planned. */
function localPath(nav,lotId,from,to){
  if(at(from,to))return nav.localClear(lotId,from,to)?[]:null;
  const path=nav.localPath(lotId,from,to);
  if(!Array.isArray(path)||!path.length||path.length>4096||!path.every(p=>point(p))||!at(path.at(-1),to))return null;
  let last=from;
  for(const p of path){if(!nav.localClear(lotId,last,p))return null;last=p;}
  return path;
}
export function planTravelAction(spatial,actor,request,nav){
  try{
    if(!validNav(nav)||actor?.action!==null||!positionInSpatialPlace(spatial,actor.place,actor.position)||
      !exact(request,['travelId','toPortalId','arrivalPoint'])||!seq(request.travelId))return fail('invalid-travel-request');
    const to=spatialPortal(spatial,request.toPortalId),arrival=point(request.arrivalPoint);
    if(!to?.lotId||!canEnterSpatialLot(spatial,to.lotId)||
      !positionInSpatialPlace(spatial,lotPlace(to.lotId),arrival)||
      !localPath(nav,to.lotId,to.point,arrival))return fail('destination-unavailable');
    const routeFrom=from=>planSpatialRoute(spatial,{from,to:to.id,expectedRevision:spatial.revision});
    let from,edgeIds,stage;
    if(actor.place.kind==='lot'){
      if(!canEnterSpatialLot(spatial,actor.place.lotId))return fail('source-closed');
      const candidates=[];
      for(const p of spatialLotPortals(spatial,actor.place.lotId)){
        if(!localPath(nav,p.lotId,actor.position,p.point))continue;
        const r=routeFrom(p.id);if(r.ok)candidates.push({id:p.id,route:r});
      }
      candidates.sort((a,b)=>a.route.cost-b.route.cost||(a.id<b.id?-1:a.id>b.id?1:0));
      if(!candidates.length)return fail('unreachable');
      from=candidates[0].id;edgeIds=[...candidates[0].route.edgeIds];stage='exit';
    }else{
      // Continue along the currently occupied directed edge from the ACTUAL
      // point. Disabled existing edge can be exited, never newly entered.
      const current=spatialEdge(spatial,actor.place.edgeId);
      if(current?.corridor.kind!=='walk')return fail('invalid-street');
      const r=routeFrom(current.edge.to);
      if(!r.ok)return fail('unreachable');
      from=current.edge.from;edgeIds=[current.edge.id,...r.edgeIds];stage='street';
    }
    const action={id:'travel',phase:'walking',elapsed:0,automatic:false,travelId:request.travelId,
      stage,fromPortalId:from,toPortalId:to.id,edgeIds,edgeIndex:0,catalogRevision:spatial.revision,
      arrivalPoint:{...arrival}};
    return validateTravelAction(spatial,{...actor,action})?ok({action}):fail('invalid-travel-plan');
  }catch{return fail('travel-plan-failed');}
}
function result(actor,status,position=actor.position,place=actor.place,action=actor.action,meters=0){
  return ok({status,position:copy(position),place:copy(place),action:copy(action),meters});
}
function cityPoint(spatial,place,p){const r=spatialPositionToCity(spatial,place,p);return r.ok?r.point:null;}
function clearCity(spatial,nav,fromPlace,from,toPlace,to){
  const a=cityPoint(spatial,fromPlace,from),b=cityPoint(spatial,toPlace,to);
  return Boolean(a&&b&&nav.cityClear(a,b));
}
/** One zero-distance portal transition may consume multiple coincident
 * thresholds. Nothing is adopted until the complete handoff is valid. */
function atPortal(spatial,actor,nav,portalId,index){
  const a=actor.action,anchor=cityPoint(spatial,actor.place,actor.position);
  if(!anchor)return fail('invalid-anchor');
  for(let n=0;n<=MAX_EDGES;n++){
    const p=spatialPortal(spatial,portalId),world=spatialPortalPoint(spatial,portalId);
    if(!p||!world.ok||dist(anchor,world.point)>ANCHOR_EPS||!nav.cityClear(anchor,world.point))
      return result(actor,'blocked');
    if(p.lotId&&!nav.localClear(p.lotId,p.point,p.point))return result(actor,'blocked');
    if(index===a.edgeIds.length){
      if(portalId!==a.toPortalId||!p.lotId||!canEnterSpatialLot(spatial,p.lotId)||
        !localPath(nav,p.lotId,p.point,a.arrivalPoint))return result(actor,'blocked');
      const place=lotPlace(p.lotId);
      if(at(p.point,a.arrivalPoint))return result(actor,'arrived',p.point,place,null);
      return result(actor,'handoff',p.point,place,{...a,stage:'arrival',edgeIndex:index});
    }
    const id=a.edgeIds[index],row=spatialEdge(spatial,id);
    if(!row||row.edge.from!==portalId||!spatialEdgeOpen(spatial,id))return result(actor,'blocked');
    if(row.corridor.kind==='threshold'){portalId=row.edge.to;index++;continue;}
    const place=streetPlace(id,0),position=row.corridor.points[0];
    if(dist(anchor,position)>ANCHOR_EPS||!nav.cityClear(anchor,position))return result(actor,'blocked');
    return result(actor,'handoff',position,place,{...a,stage:'street',edgeIndex:index});
  }
  return fail('threshold-limit');
}
function moveToward(from,to,budget){
  const d=dist(from,to),meters=Math.min(d,budget);
  if(d<=budget)return {position:{...to},meters};
  return {position:{x:from.x+(to.x-from.x)*meters/d,z:from.z+(to.z-from.z)*meters/d},meters};
}
function moveLocal(spatial,actor,nav,target,budget){
  const lotId=actor.place.lotId,path=localPath(nav,lotId,actor.position,target);
  if(!path)return result(actor,'blocked');
  const next=path.find(p=>!at(p,actor.position));
  if(!next)return result(actor,'blocked');
  const m=moveToward(actor.position,next,budget);
  if(!positionInSpatialPlace(spatial,actor.place,m.position)||
    !nav.localClear(lotId,actor.position,m.position)||
    !clearCity(spatial,nav,actor.place,actor.position,actor.place,m.position))return result(actor,'blocked');
  return result(actor,'moving',m.position,actor.place,actor.action,m.meters);
}
function computeTravelStep(spatial,actor,metersBudget,nav){
  try{
    if(!validNav(nav)||!Number.isFinite(metersBudget)||metersBudget<=0||metersBudget>2||
      !validateTravelAction(spatial,actor))return fail('invalid-travel-step');
    const a=actor.action;
    if(a.stage==='exit'){
      const p=spatialPortal(spatial,a.fromPortalId);
      if(!at(actor.position,p.point))return moveLocal(spatial,actor,nav,p.point,metersBudget);
      return atPortal(spatial,actor,nav,p.id,0);
    }
    if(a.stage==='arrival'){
      if(!at(actor.position,a.arrivalPoint))return moveLocal(spatial,actor,nav,a.arrivalPoint,metersBudget);
      if(!nav.localClear(actor.place.lotId,actor.position,a.arrivalPoint)||
        !clearCity(spatial,nav,actor.place,actor.position,actor.place,a.arrivalPoint))return result(actor,'blocked');
      return result(actor,'arrived',a.arrivalPoint,actor.place,null,dist(actor.position,a.arrivalPoint));
    }
    const {edge,corridor}=spatialEdge(spatial,actor.place.edgeId),i=actor.place.segmentIndex,next=corridor.points[i+1];
    if(!at(actor.position,next)){
      const m=moveToward(actor.position,next,metersBudget);
      if(!positionInSpatialPlace(spatial,actor.place,m.position)||!nav.cityClear(actor.position,m.position))return result(actor,'blocked');
      return result(actor,'moving',m.position,actor.place,a,m.meters);
    }
    if(i<corridor.points.length-2){
      return result(actor,'handoff',actor.position,streetPlace(edge.id,i+1),a);
    }
    return atPortal(spatial,actor,nav,edge.to,a.edgeIndex+1);
  }catch{return fail('travel-step-failed');}
}
/** Stop at the actual current location; no home rewrite, reward or receipt. */
export function stopTravel(spatial,actor){
  return validateTravelAction(spatial,actor)?result(actor,'stopped',actor.position,actor.place,null):fail('invalid-travel-stop');
}

/** A step result is an ephemeral capability, not a caller-supplied actor patch.
 * It remains valid only for the actual unmodified actor/location/action and
 * the same immutable geometry. The storage session still owns commit. */
const steps=new WeakMap();
const actorStamp=a=>JSON.stringify([a.position,a.place,a.action]);
export function stepTravel(spatial,actor,metersBudget,nav){
  try{
    const before=actorStamp(actor),value=computeTravelStep(spatial,actor,metersBudget,nav);
    if(value.ok&&actorStamp(actor)===before)steps.set(value,{spatial,actor,before,output:JSON.stringify(value)});
    return value;
  }catch{return fail('travel-step-failed');}
}
export function authenticTravelStep(spatial,actor,transition){
  const entry=steps.get(transition);
  return Boolean(entry&&entry.spatial===spatial&&entry.actor===actor&&
    entry.before===actorStamp(actor)&&entry.output===JSON.stringify(transition));
}
