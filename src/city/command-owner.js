/** WORLD COMMAND-FINAL: local native owner boundary, no city save schema.
 * Context is an ephemeral capability of the actual live root, actor and lot.
 * Native availability/path, queue dispatch and persistence remain authorities.
 */
import {activeResidentActor,currentResidenceId} from '../resident-registry.js';
import {sanitizeQueueCommand} from '../action-queue.js';
import {activeResidenceIds} from '../resident-registry.js';
import {residentUnavailableForHome} from '../career-work.js';
import {dialogueNeedsDecision} from '../dialogue-decision.js';
import {resolveActionFurniture} from '../furniture-catalog.js';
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
 if(!actor||!mapping||typeof mapping.lotId!=='string'||!mapping.lotId||
    typeof mapping.householdId!=='string'||!mapping.householdId||
    currentResidenceId(root)!==mapping.dwellingId||!root.world)return null;
 const token=Object.freeze({});
 scopes.set(token,{root,id,actor,world:root.world,mapping,lotId:mapping.lotId,
   dwellingId:mapping.dwellingId,householdId:mapping.householdId});
 return token;
}
function scope(token,root,mapping){
 const s=scopes.get(token);
 if(!s||s.root!==root||s.mapping!==mapping||s.world!==root.world||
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
 if(residentUnavailableForHome(root,s.id))return fail('owner-away');
 if(task.targetId&&(!localActor(root,task.targetId)||
    residentUnavailableForHome(root,task.targetId)))return fail('target-away-or-foreign');
 const world=s.world,out=world.outdoors;
 if(task.type==='pool'){
  if(!out?.pools?.some(p=>p.poolId===task.poolId)||
     task.fixtureId&&!out?.poolFixtures?.some(f=>f.fixtureId===task.fixtureId&&f.poolId===task.poolId))
   return fail('foreign-pool-target');
 }
 if(['garden','outdoor','grill'].includes(task.type)&&
    !out?.features?.some(f=>f.instanceId===task.instanceId))return fail('foreign-outdoor-target');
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
export function applyLocalSpecialStop(token,root,mapping,expected){
 const s=scope(token,root,mapping);
 if(!s||!expected||dialogueNeedsDecision(root)||residentUnavailableForHome(root,s.id))
  return fail('stale-local-stop');
 const addressed=root.additionalSocial,legacy=root.socialAction;
 if(expected===addressed||expected===legacy){
  if(![expected.initiator,expected.partner].includes(s.id)||
     ![expected.initiator,expected.partner].every(id=>localActor(root,id)&&!residentUnavailableForHome(root,id)))
   return fail('foreign-session');
  const stopped=expected===addressed?cancelAddressedSocial(root,s.id):cancelSocial(root);
  return stopped?{ok:true,residentId:s.id}:fail('stale-local-stop');
 }
 if(!playerSpecialPersonalStopAllowed(root,s.id,expected)||
    !applyPlayerSpecialPersonalStop(root,s.id,expected))return fail('stale-local-stop');
 return {ok:true,residentId:s.id};
}
export function applyLocalAutonomy(token,root,mapping,enabled){
 if(!scope(token,root,mapping)||typeof enabled!=='boolean'||dialogueNeedsDecision(root))
  return fail('stale-local-control');
 return {ok:true,enabled:setHouseholdAutonomy(root,enabled)};
}
