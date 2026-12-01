import {isIndependentSoloHousehold,activeResidentActor} from './resident-registry.js';
/** H3 — physical, two-person book/music leisure. Pure A* planner; no PlayCanvas. */
import {resolveActionFurniture,rotateLocal} from './furniture-catalog.js';
import {musicListeningSpots} from './music-listening.js';
import {findPath,isWalkable} from './navigation.js';
import {voluntaryMoodEfficiency} from './mood-action-policy.js';
import {HOBBY_SKILLS,READING_SKILL_ID} from './hobby-reading.js';
import {restoreSkillProgress,scaleSkillXP} from './skills-engine.js';
import {refreshMind} from './psychology.js';

const IDS=Object.freeze(['alex','mira']);
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const actionFor=choiceId=>choiceId==='music'?'music':choiceId==='books'?'hobby':null;
const person=(root,id)=>isIndependentSoloHousehold(root)?activeResidentActor(root,id):id==='alex'?root:id==='mira'?root?.otherSim:root?.population?.residentsById?.[id]?.actor;
const positions=(root,ids=IDS)=>Object.fromEntries(ids.map(id=>[id,person(root,id)?.position]));
const pairIds=(initiator,partner)=>[initiator,partner??(initiator==='alex'?'mira':'alex')];
const bookOffsets=Object.freeze([{x:0,z:.91},{x:0,z:-.91},{x:1.08,z:0},{x:-1.08,z:0}]);

export function pairedHobbySpots(world,choiceId,instanceId){
  const actionId=actionFor(choiceId);
  const instance=actionId&&resolveActionFurniture(world,actionId,instanceId);
  if(!instance)return [];
  if(choiceId==='music')return musicListeningSpots(world,instance.instanceId);
  return bookOffsets.map(local=>{
    const offset=rotateLocal(local.x,local.z,instance.yaw);
    return {x:instance.x+offset.x,z:instance.z+offset.z};
  }).filter(p=>isWalkable(p.x,p.z,world));
}
function routeCost(world,from,to){
  const path=finite(from)&&findPath(from,to,world);
  if(!path)return Infinity;
  let cost=0,prev=from;
  for(const point of path){cost+=distance(prev,point);prev=point;}
  return cost;
}
/** No teleport and no implicit new station when a saved target is removed. */
export function planPairedHobby(root,initiator,choiceId,instanceId=null,{partner=null,spotAvailable=()=>true}={}){
  const ids=pairIds(initiator,partner);
  if((partner===null&&!IDS.includes(initiator))||ids[0]===ids[1]||!ids.every(id=>finite(person(root,id)?.position))||!actionFor(choiceId))return null;
  const station=resolveActionFurniture(root.world,actionFor(choiceId),instanceId);
  if(!station)return null;
  const spots=pairedHobbySpots(root.world,choiceId,station.instanceId);
  const start=positions(root,ids),other=ids[1];
  let best=null,bestScore=Infinity;
  for(let i=0;i<spots.length;i++)for(let j=0;j<spots.length;j++){
    if(i===j||distance(spots[i],spots[j])<.82||!spotAvailable(initiator,spots[i])||!spotAvailable(other,spots[j]))continue;
    const a=routeCost(root.world,start[initiator],spots[i]);
    const b=routeCost(root.world,start[other],spots[j]);
    if(!Number.isFinite(a)||!Number.isFinite(b))continue;
    if(a+b<bestScore){best={a:spots[i],b:spots[j]};bestScore=a+b;}
  }
  if(!best)return null;
  return {choiceId,instanceId:station.instanceId,places:{
    [initiator]:{x:best.a.x,z:best.a.z},
    [other]:{x:best.b.x,z:best.b.z}
  }};
}
export function validPairedHobbyPlan(root,plan,initiator,{requireRoutes=true,partner=null}={}){
  const ids=pairIds(initiator,partner);
  if((partner===null&&!IDS.includes(initiator))||ids[0]===ids[1]||!ids.every(id=>finite(person(root,id)?.position))||!plan||typeof plan!=='object'||Array.isArray(plan)||
    !actionFor(plan.choiceId)||typeof plan.instanceId!=='string')return false;
  const spots=pairedHobbySpots(root?.world,plan.choiceId,plan.instanceId);
  if(spots.length<2)return false;
  if(Object.keys(plan.places||{}).length!==2)return false;
  const a=plan.places?.[ids[0]],b=plan.places?.[ids[1]];
  if(!finite(a)||!finite(b)||distance(a,b)<.82)return false;
  const starts=positions(root,ids);
  return ids.every(id=>{
    const p=plan.places[id];
    return spots.some(spot=>distance(spot,p)<.025)&&
      (!requireRoutes||Number.isFinite(routeCost(root.world,starts[id],p)));
  });
}
export function livePairedHobby(root){
  const social=root?.socialAction,shared=social?.shared;
  if(social?.phase!=='using'||shared?.mode!=='leisure'||
    !['books','music'].includes(shared.choiceId)||
    shared.pairConsent!==true||
    !validPairedHobbyPlan(root,shared.pairPlan,social.initiator,{requireRoutes:false})||
    shared.pairPlan.choiceId!==shared.choiceId)return null;
  const current=positions(root);
  return IDS.every(id=>distance(current[id],shared.pairPlan.places[id])<.35)
    ?shared.pairPlan:null;
}

/** The addressed session uses exactly the same physical station and two-place plan. */
export function liveAddressedPairedHobby(root){
 const s=root?.additionalSocial,p=s?.pairPlan;
 if(s?.phase!=='using'||!p||s.shared?.mode!=='leisure'||p.choiceId!==s.shared.choiceId||
   p.instanceId!==s.shared.targetInstanceId||!validPairedHobbyPlan(root,p,s.initiator,{partner:s.partner,requireRoutes:false}))return null;
 return [s.initiator,s.partner].every(id=>distance(person(root,id).position,p.places[id])<.35)?p:null;
}

/** Shared credit kernel for both legacy and addressed physical hobby sessions.
 * Callers cap minutes to their own live session's remaining duration. */
export function creditPairedHobbyMinutes(root,ids,choiceId,minutes){
 if(!['books','music'].includes(choiceId)||!Number.isFinite(minutes)||minutes<=0)return false;
 const actors=ids.map(id=>person(root,id));if(actors.some(a=>!a))return false;
 for(const actor of actors){
   const efficiency=voluntaryMoodEfficiency(actor,{type:'shared',mode:'leisure'});
   actor.needs.fun=Math.min(100,actor.needs.fun+minutes*(choiceId==='books'?1.05:.94)*efficiency);
   if(choiceId==='books'){
     actor.skills=restoreSkillProgress(actor.skills,HOBBY_SKILLS);
     const max=HOBBY_SKILLS.skills[READING_SKILL_ID].xpThresholds.at(-1);
     actor.skills.xpById[READING_SKILL_ID]=Math.min(max,Math.round(((actor.skills.xpById[READING_SKILL_ID]||0)+scaleSkillXP(minutes))*1e6)/1e6);
   }
   refreshMind(actor,root.world);
 }
 return true;
}
