/** WORLD COMMAND-FINAL: local native owner boundary, no city save schema.
 * Context is an ephemeral capability of the actual live root, actor and lot.
 * Native availability/path, queue dispatch and persistence remain authorities.
 */
import {activeResidentActor,currentResidenceId,isIndependentSoloHousehold} from '../resident-registry.js';
import {sanitizeQueueCommand} from '../action-queue.js';
import {activeResidenceIds} from '../resident-registry.js';
import {residentUnavailableForHome} from '../career-work.js';
import {residentAtHome,spatialContext} from './spatial-context.js';
import {spatialHomeLotId} from './spatial.js';
import {dialogueNeedsDecision} from '../dialogue-decision.js';
import {resolveActionFurniture} from '../furniture-catalog.js';
import {scopedNativeLotTarget} from './native-lot.js';
import {getActivityDefinition} from '../activity-registry.js';
import {HOBBY_ACTIVITIES} from '../hobby-reading.js';
import {inventoryFor} from '../gifts-leisure.js';
import {cancelAddressedSocial} from '../resident-social-runtime.js';
import {cancelSocial} from '../relationships.js';
import {setHouseholdAutonomy} from '../household.js';
import {applyPlayerSpecialPersonalStop,playerSpecialPersonalStopAllowed} from '../resident-activity-runtime.js';
const scopes=new WeakMap();
const fail=reason=>({ok:false,reason});
const localActor=(root,id)=>root&&activeResidentActor(root,id);
export function captureLocalCommandOwner(root,id,mapping){
 const actor=localActor(root,id);
 if(!actor||!mapping||!residentAtHome(root,id)||spatialContext(root)&&mapping.lotId!==spatialHomeLotId(spatialContext(root))||typeof mapping.lotId!=='string'||!mapping.lotId||
    typeof mapping.householdId!=='string'||!mapping.householdId||
    currentResidenceId(root)!==mapping.dwellingId||!root.world)return null;
 const token=Object.freeze({});
 scopes.set(token,{root,id,actor,world:root.world,mapping,lotId:mapping.lotId,
   dwellingId:mapping.dwellingId,householdId:mapping.householdId});
 return token;
}
function scope(token,root,mapping){
 const s=scopes.get(token);
 if(!s||s.root!==root||s.mapping!==mapping||s.world!==root.world||!residentAtHome(root,s.id)||
    s.actor!==localActor(root,s.id)||s.dwellingId!==currentResidenceId(root)||
    s.dwellingId!==mapping.dwellingId||s.lotId!==mapping.lotId||
    s.householdId!==mapping.householdId)return null;
 return s;
}
export function qualifyLocalInteraction(token,root,mapping,raw){
 const s=scope(token,root,mapping);
 if(!s)return fail('stale-local-owner');
 if(dialogueNeedsDecision(root))return fail('decision-required');
 const task=sanitizeQueueCommand(s.id,raw,activeResidenceIds(root));
 if(!task)return fail('invalid-command');
 // A future personal object/hobby FIFO entry may be prepared while at work.
 // Immediate physical targets and face-to-face invitations still require home.
 if((task.targetId||['grill','garden','outdoor','pool','move'].includes(task.type))&&
    residentUnavailableForHome(root,s.id))return fail('owner-away');
 if(task.targetId&&(!localActor(root,task.targetId)||
    !residentAtHome(root,task.targetId)||residentUnavailableForHome(root,task.targetId)))return fail('target-away-or-foreign');
 const world=s.world;
 const target=(kind,id,extra={})=>scopedNativeLotTarget(world,s.lotId,{lotId:s.lotId,kind,id,...extra});
 if(task.type==='pool'){
  if(!target('pool',task.poolId)||
     task.fixtureId&&!target('poolFixture',task.fixtureId,{poolId:task.poolId}))
   return fail('foreign-pool-target');
 }
 if(['garden','outdoor','grill'].includes(task.type)&&
    !target(task.type==='garden'?'garden':'outdoor',task.instanceId))return fail('foreign-outdoor-target');
 let capability=null;
 if(task.type==='object'&&task.targetInstanceId)capability=task.actionId;
 if(task.type==='activity'){
  const def=getActivityDefinition(HOBBY_ACTIVITIES,task.activityId);
  if(!def)return fail('invalid-command');
  capability=def.requiredCapabilities.includes('music.playback')?'music':
    def.requiredCapabilities.includes('art.paint')?'paint':'hobby';
 }
 if(task.type==='shared'&&task.mode==='leisure'&&task.targetInstanceId)
  capability={tv:'tv',books:'hobby',music:'music'}[task.choiceId];
 if(capability&&!resolveActionFurniture(world,capability,task.targetInstanceId))
  return fail('foreign-object-target');
 if(task.inventoryItemId&&!inventoryFor(root,s.id).some(i=>i.type==='book'&&i.id===task.inventoryItemId))
  return fail('foreign-inventory-target');
 if(task.type==='shared'&&task.mode==='gift'&&!inventoryFor(root,s.id).some(i=>i.id===task.choiceId))
  return fail('foreign-gift-target');
 return {ok:true,residentId:s.id,command:task};
}
export function localSpecialStopKind(token,root,mapping,expected){
 const s=scope(token,root,mapping);
 if(!s||!expected||dialogueNeedsDecision(root)||residentUnavailableForHome(root,s.id))return null;
 const addressed=root.additionalSocial,legacy=root.socialAction;
 if(expected===addressed||expected===legacy){
  if(![expected.initiator,expected.partner].includes(s.id)||
     ![expected.initiator,expected.partner].every(id=>localActor(root,id)&&!residentUnavailableForHome(root,id)))return null;
  return {residentId:s.id,kind:expected===addressed?'addressed':'legacy'};
 }
 if([addressed,legacy].some(x=>x&&[x.initiator,x.partner].includes(s.id)))return null;
 return playerSpecialPersonalStopAllowed(root,s.id,expected)?{residentId:s.id,kind:'personal'}:null;
}
export function localSpecialStopTarget(root,id,kind){
 return kind==='addressed'?root.additionalSocial:kind==='legacy'?root.socialAction:localActor(root,id)?.action;
}
export function applyLocalSpecialStop(token,root,mapping,expected){
 const intent=localSpecialStopKind(token,root,mapping,expected);
 if(!intent)return fail('stale-local-stop');
 const {residentId:id,kind}=intent;
 const stopped=kind==='addressed'?cancelAddressedSocial(root,id):
   kind==='legacy'?cancelSocial(root):applyPlayerSpecialPersonalStop(root,id,expected);
 return stopped?{ok:true,residentId:id}:fail('stale-local-stop');
}
export function commitV1LocalSpecialStop(token,root,mapping,expected,write,fence){
 const intent=localSpecialStopKind(token,root,mapping,expected);
 if(!intent||root?.version!==1||isIndependentSoloHousehold(root))return fail('stale-local-stop');
 let next;
 try{
  next=JSON.parse(JSON.stringify(root));
  const {residentId:id,kind}=intent;
  if(!applyLocalSpecialStop(captureLocalCommandOwner(next,id,mapping),next,mapping,
    localSpecialStopTarget(next,id,kind)).ok)return fail('special-stop-unqualified');
 }catch{return fail('special-stop-unqualified');}
 const saved=write(next);if(!saved.ok)return saved;
 try{
  if(applyLocalSpecialStop(token,root,mapping,expected).ok&&JSON.stringify(root)===JSON.stringify(next))return saved;
 }catch{}
 fence();return fail('uncertain-write');
}
export function applyLocalAutonomy(token,root,mapping,enabled){
 if(!scope(token,root,mapping)||typeof enabled!=='boolean'||dialogueNeedsDecision(root))
  return fail('stale-local-control');
 return {ok:true,enabled:setHouseholdAutonomy(root,enabled)};
}
