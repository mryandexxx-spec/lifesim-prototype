import {isIndependentSoloHousehold,activeResidentActor} from './resident-registry.js';
/** F3c — two distinct viewing positions for a chosen real television.
 * One person per sofa on this iteration. A second can stand; NEVER pile two
 * people into the same F3b one-seat pose. No PlayCanvas, HUD or clock.
 */
import {furnitureActionApproach} from './furniture-catalog.js';
import {furniturePoint,furniturePose} from './furniture-transform.js';
import {findPath,isWalkable} from './navigation.js';
import {tvSofaView,restoredTvSeat} from './tv-seating.js';
import {TV_APPROACH,TV_WATCH_POSE} from './tv-interaction.js';
const legacyIds=['alex','mira'];
const actor=(root,id)=>isIndependentSoloHousehold(root)?activeResidentActor(root,id):id==='alex'?root:id==='mira'?root?.otherSim:root?.population?.residentsById?.[id]?.actor;
const pairIds=(initiator,partner)=>[initiator,partner??(initiator==='alex'?'mira':'alex')];
const magnitude=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&
  Math.abs(p.x)<=4.65&&Math.abs(p.z)<=4.01;
const routeCost=(from,to,world)=>{
  const path=findPath(from,to,world);
  if(!path)return Infinity;
  let cost=0,prev=from;
  for(const pt of path){cost+=magnitude(prev,pt);prev=pt;}
  return cost;
};
/** Two independent sofa candidates plus physically separated standing places.
 * The plan is computed before the session starts and committed atomically.
 */
export function planSharedTv(root,initiator,tvId,{partner=null,spotAvailable=()=>true,seatAvailable=()=>true}={}){
  const ids=pairIds(initiator,partner);
  if((partner===null&&!legacyIds.includes(initiator))||ids[0]===ids[1]||!root?.world||typeof tvId!=='string')return null;
  const world=root.world,items=world.furniture?.instances;
  if(!Array.isArray(items)||!items.some(i=>i.instanceId===tvId&&i.prefabId==='tv'&&i.location==='home'))
    return null;
  const peer=ids[1],positions=Object.fromEntries(ids.map(id=>[id,actor(root,id)?.position]));
  if(!ids.every(id=>validPoint(positions[id])))return null;
  const occupied=new Set();
  // Other ongoing object actions are ruled out by the normal social preflight.
  // Queued personal sofa actions still have the right to their named object.
  for(const id of ids)
    for(const task of root.actionQueues?.byResident?.[id]||[])
      if(task.type==='object'&&task.actionId==='sofa')
        occupied.add(task.targetInstanceId||'home-sofa-1');
  const seats=[];
  for(const item of items){
    if(item.prefabId!=='sofa'||item.location!=='home'||occupied.has(item.instanceId)||!seatAvailable(item.instanceId))continue;
    const view=tvSofaView(world,item.instanceId,tvId);
    const at=furnitureActionApproach(world,'sofa',item.instanceId);
    if(view&&at&&validPoint(at)){
      seats.push({seatId:item.instanceId,point:at,view,
        costs:Object.fromEntries(ids.map(id=>[id,routeCost(positions[id],at,world)]))});
    }
  }
  const sideOffsets=[
    [0,0],[-.55,0],[-1.05,0],[0,.55],[0,-.55],
    [-.45,.70],[-.45,-.70],[-1.05,.65],[-1.05,-.65],
    [-.80,1.05],[-.80,-1.05],[-1.45,0],[-1.45,.9],[-1.45,-.9],
    [.15,1.1],[.15,-1.1],[-1.8,1.2],[-1.8,-1.2]
  ];
  const stands=sideOffsets.map(([dx,dz])=>
    furniturePoint(world,'tv',{x:TV_APPROACH.x+dx,z:TV_APPROACH.z+dz},tvId))
    .filter(point=>validPoint(point)&&isWalkable(point.x,point.z,world));
  const candidates=Object.fromEntries(ids.map(id=>[id,[]]));
  for(const id of ids){
    for(const seat of seats){
      const cost=seat.costs[id];
      if(Number.isFinite(cost)&&spotAvailable(id,seat.point))candidates[id].push({seatId:seat.seatId,
        x:seat.point.x,z:seat.point.z,cost});
    }
    for(const point of stands){
      const cost=routeCost(positions[id],point,world);
      if(Number.isFinite(cost)&&spotAvailable(id,point))candidates[id].push({
        seatId:null,x:point.x,z:point.z,cost:cost+2.2});
    }
    candidates[id].sort((a,b)=>a.cost-b.cost||
      String(a.seatId).localeCompare(String(b.seatId)));
  }
  // Optimise both residents as a pair: never overlap, never share one couch,
  // and prefer 2 seated (when physically possible) to 1 seated to standing.
  let best=null,bestScore=Infinity;
  for(const a of candidates[initiator])for(const b of candidates[peer]){
    if((a.seatId&&a.seatId===b.seatId)||magnitude(a,b)<.82)continue;
    const seated=Number(Boolean(a.seatId))+Number(Boolean(b.seatId));
    const score=a.cost+b.cost+(2-seated)*3;
    if(score<bestScore){best={a,b};bestScore=score;}
  }
  if(!best)return null;
  return {tvId,places:{
    [initiator]:{x:best.a.x,z:best.a.z,seatId:best.a.seatId},
    [peer]:{x:best.b.x,z:best.b.z,seatId:best.b.seatId}
  }};
}
/** Validate existing v1 save, not just presence of IDs: never fabricate a
 * seat or route on reload, nor collect a receipt from vanished furniture.
 */
export function validSharedTvPlan(root,plan,initiator,{partner=null,requireRoutes=true}={}){
  const ids=pairIds(initiator,partner);
  if(!plan||typeof plan!=='object'||Array.isArray(plan)||
    (partner===null&&!legacyIds.includes(initiator))||ids[0]===ids[1]||typeof plan.tvId!=='string')return false;
  const world=root?.world,items=world?.furniture?.instances;
  if(!Array.isArray(items)||!items.some(i=>i.prefabId==='tv'&&
    i.instanceId===plan.tvId&&i.location==='home'))return false;
  if(Object.keys(plan.places||{}).length!==2)return false;
  const a=plan.places?.[ids[0]],b=plan.places?.[ids[1]];
  if(!validPoint(a)||!validPoint(b)||magnitude(a,b)<.82)return false;
  if(a.seatId&&a.seatId===b.seatId)return false;
  for(const [id,point] of [[ids[0],a],[ids[1],b]]){
    const origin=actor(root,id)?.position;
    if(!validPoint(origin))return false;
    if(point.seatId){
      if(typeof point.seatId!=='string'||!tvSofaView(world,point.seatId,plan.tvId))return false;
      const at=furnitureActionApproach(world,'sofa',point.seatId);
      if(!at||magnitude(at,point)>.08)return false;
    }else if(point.seatId!==null||!isWalkable(point.x,point.z,world))return false;
    if(requireRoutes&&!findPath(origin,point,world))return false;
  }
  return true;
}
/** Once shared TV is accepted, only a real paired session can activate a
 * particular screen; this is intentionally NOT a generic social event.
 */
export function liveSharedTv(root){
  const social=root?.socialAction,shared=social?.shared;
  return social?.phase==='using'&&shared?.mode==='leisure'&&
    shared.choiceId==='tv'&&shared.tvConsent===true&&
    shared.tvPlan?.places?.alex&&shared.tvPlan?.places?.mira
      ?shared.tvPlan:null;
}

/** Only a real, accepted addressed viewing session can activate the screen. */
export function liveAddressedTv(root){
 const s=root?.additionalSocial,p=s?.pairPlan;
 if(s?.phase!=='using'||s.shared?.mode!=='leisure'||s.shared.choiceId!=='tv'||p?.choiceId!=='tv'||p.instanceId!==s.shared.targetInstanceId)return null;
 const plan={tvId:p.instanceId,places:p.places};
 return validSharedTvPlan(root,plan,s.initiator,{partner:s.partner,requireRoutes:false})&&[s.initiator,s.partner].every(id=>magnitude(actor(root,id).position,p.places[id])<.35)?plan:null;
}

/** Read-only bootstrap projection of a live native shared viewing seat.
 * Does not start an action, claim another seat or persist a render phase.
 */
export function restoredSharedTvSeat(root,id){
 const plan=liveSharedTv(root)||liveAddressedTv(root),seatId=plan?.places?.[id]?.seatId;
 if(!seatId)return null;
 const s=root.socialAction||root.additionalSocial;
 if(!validSharedTvPlan(root,plan,s.initiator,{partner:s.partner??(s.initiator==='alex'?'mira':'alex'),requireRoutes:false}))return null;
 return restoredTvSeat(root.world,{id:'tv',phase:'using',watchSeatInstanceId:seatId,targetInstanceId:plan.tvId});
}

/** The paired standing watcher faces the same selected screen after reload.
 * This is render input only; the native plan still owns position and consent.
 */
export function sharedTvStandingPose(root,id){
 const plan=liveSharedTv(root)||liveAddressedTv(root),p=plan?.places?.[id];
 if(!p||p.seatId)return null;
 const s=root.socialAction||root.additionalSocial;
 if(!validSharedTvPlan(root,plan,s.initiator,{partner:s.partner??(s.initiator==='alex'?'mira':'alex'),requireRoutes:false}))return null;
 const facing=furniturePose(root.world,'tv',TV_WATCH_POSE,plan.tvId);
 return facing?{x:p.x,z:p.z,y:0,pitch:0,yaw:facing.yaw}:null;
}
