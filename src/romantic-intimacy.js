import {isIndependentSoloHousehold,activeResidentActor,activeResidenceIds} from './resident-registry.js';
/** R2a adult-only intimate privacy scene, rendered exclusively as fade-to-black.
 * No explicit animation, renderer dependency, DOM, or save schema mutation.
 */
import {BED_SLOTS} from './bed-layout.js';
import {furniturePoint} from './furniture-transform.js';
import {findPath} from './navigation.js';

export const INTIMACY_DURATION_MINUTES=30;
export const INTIMACY_REFUSAL_DURATION_MINUTES=3;

const distance=(from,route)=>{
  let total=0,prev=from;
  for(const step of route){total+=Math.hypot(step.x-prev.x,step.z-prev.z);prev=step;}
  return total;
};

/** Two distinct reachable halves of a present double bed are mandatory.
 * A furniture move/removal invalidates this plan; no room coordinates are
 * stored on the romance graph or conjured by the view layer.
 */
export function intimacyBedPlan(root,initiator='alex',partnerId=initiator==='alex'?'mira':'alex'){
  if(initiator===partnerId)return null;
  const person=id=>isIndependentSoloHousehold(root)?activeResidentActor(root,id):id==='alex'?root:id==='mira'?root.otherSim:root?.population?.linksByResident?.[id]?.dwellingId===root?.population?.linksByResident?.alex?.dwellingId?root.population.residentsById?.[id]?.actor:null;
  const instances=root?.world?.furniture?.instances;
  const bed=Array.isArray(instances)?instances.find(i=>i.prefabId==='bed'&&i.location==='home'):null;
  const actor=person(initiator),partner=person(partnerId);
  if(!bed||!actor?.position||!partner?.position)return null;
  const extra=isIndependentSoloHousehold(root)||![initiator,partnerId].every(id=>['alex','mira'].includes(id));
  if(extra){
   const ids=isIndependentSoloHousehold(root)?activeResidenceIds(root):['alex','mira',...Object.keys(root.population?.residentsById||{})];
   if(ids.some(id=>![initiator,partnerId].includes(id)&&(person(id)?.action?.targetInstanceId===bed.instanceId||root.actionQueues?.byResident?.[id]?.some(c=>c.targetInstanceId===bed.instanceId))))return null;
  }
  let chosen=null;
  for(const [mine,theirs] of [['left','right'],['right','left']]){
    const a=furniturePoint(root.world,'bed',BED_SLOTS[mine].approach,bed.instanceId);
    const b=furniturePoint(root.world,'bed',BED_SLOTS[theirs].approach,bed.instanceId);
    if(!a||!b)continue;
    const routeA=findPath(actor.position,a,root.world);
    const routeB=findPath(partner.position,b,root.world);
    if(!routeA||!routeB)continue;
    const cost=distance(actor.position,routeA)+distance(partner.position,routeB);
    if(!chosen||cost<chosen.cost)
      chosen={bedId:bed.instanceId,actor:{x:a.x,z:a.z},partner:{x:b.x,z:b.z},cost};
  }
  if(!chosen)return null;
  return {bedId:chosen.bedId,actor:chosen.actor,partner:chosen.partner};
}

/** The blackout is cosmetic: engine eligibility and canonical events live
 * in romance.js / relationships.js, never in the animation layer.
 */
export function intimacyFrame(social){
  const active=social?.phase==='using'&&
    social.branchAction?.id==='romance.intimacy'&&
    social.branchAction.intimacyConsent===true&&
    Number.isFinite(social.elapsed);
  return {active:Boolean(active),
    progress:active?Math.max(0,Math.min(1,social.elapsed/INTIMACY_DURATION_MINUTES)):0};
}

/** Saved private approaches must still be the two actual sides of that bed. */
export function validIntimacyPlan(world,plan){
 if(!plan||Object.keys(plan).some(k=>!['bedId','actor','partner'].includes(k)))return false;
 const bed=world?.furniture?.instances?.find(i=>i.instanceId===plan.bedId&&i.prefabId==='bed'&&i.location==='home');if(!bed)return false;
 const same=(p,q)=>p&&q&&['x','z'].every(k=>Number.isFinite(p[k])&&Math.abs(p[k]-q[k])<.012);
 return [['left','right'],['right','left']].some(([a,b])=>same(plan.actor,furniturePoint(world,'bed',BED_SLOTS[a].approach,bed.instanceId))&&same(plan.partner,furniturePoint(world,'bed',BED_SLOTS[b].approach,bed.instanceId)));
}
