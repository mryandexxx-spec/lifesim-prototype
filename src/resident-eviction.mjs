/** Atomic move-out. Busy-state cancellation requires explicit consent.
 * All unsupported live references block the detached proposal. No UI yet.
 */
import {loadHousehold} from './household.js';
import {captureDormantLife,dormantOwnerPaths,dormantOwnerEntries,restoreDormantLife,restorePopulation,residenceKinshipEdges,partitionResidenceKinship,commitPopulationSave} from './resident-population.js';
import {normalizeLibrarySchema,restoreCharacterLibrary,restoreDeletedCharacters,proposeCharacterCreation} from './character-library.js';
import {findResidentAdmissionPoint,proposeResidentAdmission} from './a5-admission.mjs';
import {qualifiedRuntimeAppearance} from './cas-runtime-catalog.mjs';
import {DEFAULT_FAMILY_ID,DEFAULT_DWELLING_ID} from './resident-membership.js';
import {isWalkable} from './navigation.js';
import {requestPoolExit} from './pool-swim-runtime.js';
import {retireRomanceForDeletion} from './romance.js';
import {restoreGardenRoutine} from './garden-autonomy.js';
import {restorePoolAutoRoutine} from './pool-autonomy.js';
import {taskPeriod} from './recurring-tasks.js';
import {reconcileDormantCareerLeave} from './career-timeoff.js';
import {cancelPhoneCall} from './phone-calls.js';
import {cancelAddressedSocial} from './resident-social-runtime.js';
import {cancelFamilyPlansForResidence,FAMILY_HISTORY_LIMIT} from './family-plans.js';
import {removeQueuedAction,removeBlockedAction} from './action-queue.js';
import {cancelAdditionalResidentAction,residentIdsForSimulation,residentCollisionFree} from './resident-activity-runtime.js';
import {createPopulationDirectory} from './population-directory.js';
import {isIndependentIntegratedHousehold,savedResidentActor} from './resident-registry.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>Object.hasOwn(o||{},k);
const fail=reason=>({ok:false,reason});
const canonical=v=>v&&typeof v==='object'?(Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]))):v;
const eq=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const kinshipKey=e=>[e.type,e.fromId,e.toId].join('|');
const sameKinship=(a,b)=>eq(residenceKinshipEdges(a).map(kinshipKey).sort(),residenceKinshipEdges(b).map(kinshipKey).sort());
const mapAt=(root,path)=>path.reduce((v,k)=>v?.[k],root);
const contains=(record,id)=>record!==null&&typeof record==='object'&&(Array.isArray(record)?record.some(v=>contains(v,id)):Object.values(record).some(v=>contains(v,id)))||record===id;
function busy(root,id,actor){
 if(actor.action||actor.activitySession||root.careerSystem?.byResident?.[id]?.currentShift||root.artMarket?.byResident?.[id]?.active)return true;
 for(const store of [root.actionQueues?.byResident,root.actionQueues?.blockedByResident]){
  for(const [owner,rows] of Object.entries(store||{}))if(rows?.length&&(owner===id||rows.some(r=>r.targetId===id)))return true;
 }
 for(const s of [root.additionalSocial,root.socialAction,root.phoneCalls?.active,root.sportsSharedWatch?.active,root.familyPlans?.plans,root.familyPlans?.mealTracks]){
  if(contains(s,id))return true;
 }
 return false;
}
/** Only native cancellation transitions, never completion, replay or payroll.
 * Swim requires an actual exit; work and a tracked shared meal require their
 * normal settlement boundaries. Do not silently drop earned partial evidence.
 */
function cancelEvictionIntents(root,id){
 const actor=isIndependentIntegratedHousehold(root)?savedResidentActor(root,id):root.population?.residentsById?.[id]?.actor;
 if(!actor)return fail('not-active-resident');
 if(actor.action?.id==='swim')return fail('swim-exit-required');
 if(root.careerSystem?.byResident?.[id]?.currentShift)return fail('career-settlement-required');
 if(contains(root.familyPlans?.mealTracks,id))return fail('family-meal-settlement-required');
 if(contains(root.socialAction,id))return fail('legacy-session-required');
 const affectedPlans=(root.familyPlans?.plans||[]).filter(p=>p.participants.includes(id));
 if(root.familyPlans?.mealTracks?.some(t=>affectedPlans.some(p=>p.id===t.planId&&p.revision===t.revision)))
  return fail('family-meal-settlement-required');
 const cancelled={action:null,queued:[],phone:false,social:false,plans:[]};
 if(actor.action){
  cancelled.action=actor.action.id;
  if(!cancelAdditionalResidentAction(root,id)||actor.action||actor.activitySession)return fail('action-cancel-failed');
 }
 if(root.artMarket?.byResident?.[id]?.active||actor.activitySession)return fail('activity-cancel-failed');
 if(contains(root.additionalSocial,id)){
  if(!cancelAddressedSocial(root,id))return fail('social-cancel-failed');
  cancelled.social=true;
 }
 if(contains(root.phoneCalls?.active,id)){
  if(!cancelPhoneCall(root,'residence-change').ok)return fail('phone-cancel-failed');
  cancelled.phone=true;
 }
 for(const [field,remove] of [['byResident',removeQueuedAction],['blockedByResident',removeBlockedAction]]){
  for(const [owner,items] of Object.entries(root.actionQueues?.[field]||{})){
   for(const task of [...items])if(owner===id||task.targetId===id){
    if(!remove(root.actionQueues,owner,task.seq))return fail('queue-cancel-failed');
    cancelled.queued.push({owner,seq:task.seq,blocked:field==='blockedByResident'});
   }
  }
 }
 const plans=cancelFamilyPlansForResidence(root,id);
 if(!plans.ok)return fail(plans.reason);
 cancelled.plans=plans.ids;
 if(busy(root,id,actor))return fail('resident-busy');
 return {ok:true,cancelled};
}
/** Validate the entire detached cancellation delta. Only the addressed
 * actor's action/session/event, its paid art order, exact addressed queues,
 * calls, conversation, matching TV witness and native plan closure may differ.
 */
function cancellationScopePreserved(before,after,id,summary){
 if(!summary)return eq(before,after);
 const expected=clone(before),actual=clone(after);
 const actor=expected.people?.[id]?.actor??expected.population.residentsById[id].actor;
 if(summary.action){
  actor.action=null;actor.activitySession=null;
  actor.event='Действие прервано по команде игрока';
  const art=expected.artMarket?.byResident?.[id];
  if(art?.active){
   if(art.active.mode==='commission')art.order={...art.order,status:'cancelled'};
   art.active=null;
  }
 }
 if(summary.social){
  const pair=[expected.additionalSocial.initiator,expected.additionalSocial.partner];
  const tv=expected.sportsSharedWatch?.active?.pairIds;
  if(Array.isArray(tv)&&tv.length===2&&tv.every(x=>pair.includes(x)))expected.sportsSharedWatch.active=null;
  expected.additionalSocial=null;
 }
 if(summary.phone)expected.phoneCalls.active=null;
 for(const field of ['byResident','blockedByResident']){
  for(const [owner,items] of Object.entries(expected.actionQueues?.[field]||{}))
   expected.actionQueues[field][owner]=items.filter(task=>owner!==id&&task.targetId!==id);
 }
 if(expected.familyPlans){
  const affected=expected.familyPlans.plans.filter(p=>p.participants.includes(id));
  expected.familyPlans.plans=expected.familyPlans.plans.filter(p=>!p.participants.includes(id));
  expected.familyPlans.history=[...expected.familyPlans.history,...affected.map(p=>({...p,status:'cancelled',closedAt:expected.minutes,proof:null,attended:[]}))].slice(-FAMILY_HISTORY_LIMIT);
 }
 // Native cancellation may create a previously absent optional session key.
 // expected.action/session/event explicitly mirror the owning transition.
 return eq(expected,actual);
}
/** Candidate only: run the very same native R3 cancellation and whole-root
 * delta check on a detached, branded independent owner. This is not a storage
 * commit and never mutates the caller's live root in a residence proposal. */
export function cancelIndependentResidenceIntents(root,id){
 if(!isIndependentIntegratedHousehold(root)||!residentIdsForSimulation(root).includes(id))return fail('not-active-resident');
 if(root.recruitmentSystem?.byResident?.[id]?.phase==='interview_active')return fail('interview-decision-required');
 const before=clone(root),result=cancelEvictionIntents(root,id);
 if(!result.ok)return result;
 return cancellationScopePreserved(before,root,id,result.cancelled)?result:fail('cancellation-side-effect');
}
function removePersonal(root,id,paths){
 for(const path of paths){const map=mapAt(root,path);if(own(map,id))delete map[id];}
}
function withoutTarget(root,id,paths){
 const copy=clone(root);
 removePersonal(copy,id,paths);
 // Both snapshots retain the shared root; only the identity ownership moves.
 delete copy.population;delete copy.characterLibrary;delete copy.dormantKinship;
 // Some owner modules omit empty optional stores rather than emitting them.
 for(const k of ['lifeBiography','lifeAspirations'])if(copy[k]&&Object.keys(copy[k].byResident||{}).length===0&&Object.keys(copy[k].household||{}).length===0)delete copy[k];
 return copy;
}
export function proposeResidentEviction(root,id,{cancelPending=false}={}){
 if(root?.version!==1||typeof id!=='string')return fail('invalid-root');
 if(id==='alex'||id==='mira')return fail('legacy-migration-required');
 try{
  const actor=root.population?.residentsById?.[id]?.actor;
  if(!actor||!residentIdsForSimulation(root).includes(id))return fail('not-active-resident');
  if(root.recruitmentSystem?.byResident?.[id]?.phase==='interview_active')return fail('interview-decision-required');
  if(busy(root,id,actor)&&!cancelPending)return fail('resident-busy');
  const base=JSON.stringify(root);if(!base||base.length>8_000_000)return fail('snapshot-too-large');
  const next=JSON.parse(base);
  const cancellation=cancelPending?cancelEvictionIntents(next,id):{ok:true,cancelled:null};
  if(!cancellation.ok)return cancellation;
  // A positive allowlist of native changes, not a partial list of unrelated
  // stores: future root owners are protected automatically.
  if(!cancellationScopePreserved(JSON.parse(base),next,id,cancellation.cancelled))
   return fail('cancellation-side-effect');
  const profile=captureDormantLife(next,id);
  const old=loadHousehold(clone(next)),edges=residenceKinshipEdges(old);
  const paths=[...dormantOwnerPaths(profile.lifeArchive.schema),['actionQueues','byResident'],['actionQueues','blockedByResident']];
  const lib=own(next,'characterLibrary')?restoreCharacterLibrary(next.characterLibrary,next.population):{schema:1,nextResidentSerial:next.population.nextResidentSerial,profilesById:{}};
  if(own(lib.profilesById,id))return fail('duplicate-owner');
  delete next.population.residentsById[id];delete next.population.linksByResident[id];
  removePersonal(next,id,paths);
  lib.profilesById[id]=profile;normalizeLibrarySchema(lib);
  partitionResidenceKinship(next,edges);
  next.population=restorePopulation(next.population);next.characterLibrary=restoreCharacterLibrary(lib,next.population);
  // Current selectedSim is legacy-only. Keep valid current selection; no forced actor swap.
  if(next.selectedSim===id)next.selectedSim='alex';
  const serialized=JSON.stringify(next);if(serialized.length>8_000_000)return fail('snapshot-too-large');
  const restored=loadHousehold(JSON.parse(serialized)),d=createPopulationDirectory(restored);
  if(!eq(restored.characterLibrary,lib)||!eq(restored.population,next.population)||
    d.get(id)?.status!=='unhoused'||residentIdsForSimulation(restored).includes(id)||
    paths.some(path=>own(mapAt(restored,path),id)))return fail('preflight-mismatch');
  // Reject any unclassified change, including loss of shared receipts, unrelated
  // actors, global time/money/sequence or still-live peer sessions.
  if(!sameKinship(old,restored)||!eq(withoutTarget(old,id,paths),withoutTarget(restored,id,paths)))return fail('shared-state-changed');
  return Object.freeze({ok:true,id,base,serialized,root:restored,cancelled:cancellation.cancelled});
 }catch(e){return fail('preflight-failed');}
}
export const commitResidentEviction=(root,proposal,write)=>commitPopulationSave(root,proposal,write);

/** First phase of an explicitly confirmed wet move-out. Only the canonical
 * pool cancellation is requested and persisted; time is NOT advanced.
 * The resident stays admitted until a real tick reaches dry land. Caller
 * re-proposes eviction afterwards, never commits an outdated snapshot.
 * Repeated requests must not reset an already planned exit route.
 */
export function proposeEvictionPoolExit(root,id,{confirmed=false}={}){
 if(root?.version!==1||typeof id!=='string')return fail('invalid-root');
 if(confirmed!==true)return fail('confirmation-required');
 if(id==='alex'||id==='mira')return fail('legacy-migration-required');
 try{
  const actor=root.population?.residentsById?.[id]?.actor;
  if(!actor||!residentIdsForSimulation(root).includes(id))return fail('not-active-resident');
  if(actor.action?.id!=='swim')return fail('no-swim');
  if(['exiting','recovering'].includes(actor.action.stage))return fail('pool-exit-in-progress');
  const base=JSON.stringify(root);if(!base||base.length>8_000_000)return fail('snapshot-too-large');
  const next=JSON.parse(base),old=loadHousehold(JSON.parse(base));
  if(!requestPoolExit(next,id,'player'))return fail('pool-exit-failed');
  const serialized=JSON.stringify(next),restored=loadHousehold(JSON.parse(serialized));
  const result=restored.population?.residentsById?.[id]?.actor;
  if(!result||!eq(result.needs,actor.needs)||!eq(result.position,actor.position)||
    (result.action!==null&&(result.action.id!=='swim'||result.action.stage!=='exiting'||result.action.exitRequested!=='player'||
      result.action.waterElapsed!==actor.action.waterElapsed||result.action.runId!==actor.action.runId)))
    return fail('pool-exit-mismatch');
  // No hidden advancement, payments, rewards or other actors' changes.
  const before=clone(old),after=clone(restored);
  delete before.population.residentsById[id].actor;
  delete after.population.residentsById[id].actor;
  if(!eq(before,after))return fail('shared-state-changed');
  return Object.freeze({ok:true,id,base,serialized,root:restored,stage:result.action?'waiting-for-dry-exit':'ready'});
 }catch{return fail('preflight-failed');}
}
export const commitEvictionPoolExit=(root,proposal,write)=>commitPopulationSave(root,proposal,write);


/** Inverse transfer uses the existing clock and owner-specific rollover rules.
 * Archived schema1 lacks pool cooldown evidence; refuse it rather than silently
 * fabricate a fresh routine. No UI wiring yet.
 */
export function proposeResidentReadmission(root,id){
 if(root?.version!==1||typeof id!=='string')return fail('invalid-root');
 try{
  const base=JSON.stringify(root);if(!base||base.length>8_000_000)return fail('snapshot-too-large');
  const next=JSON.parse(base),lib=restoreCharacterLibrary(next.characterLibrary,next.population);
  if(!own(lib.profilesById,id)||!own(lib.profilesById[id],'lifeArchive'))return fail('not-archived-resident');
  const profile=lib.profilesById[id],archive=restoreDormantLife(profile.lifeArchive,profile);
  if(![2,3].includes(archive.schema))return fail('archive-upgrade-required');
  if(root.minutes<archive.evictedAt)return fail('invalid-archive-clock');
  const gap=root.minutes>archive.evictedAt,oldDay=Math.floor(archive.evictedAt/1440),newDay=Math.floor(root.minutes/1440);
  const expectedRows=clone(archive.rows);
  // Before R4 CAS recruitment was impossible. v2 archives therefore have
  // no earlier applications; migrate to empty native rows, never invent history.
  if(archive.schema===2)Object.assign(expectedRows,{recruitmentApplication:null,recruitmentHistory:[],recruitmentCooldowns:{}});
  if(gap&&expectedRows.careerContract){
   const resumed=reconcileDormantCareerLeave(expectedRows.careerContract,expectedRows.careerLeave,root.minutes,root.financialHistory);
   if(!resumed.ok)return fail(resumed.reason);
   expectedRows.careerContract=resumed.contract;expectedRows.careerLeave=resumed.portableLeave;
  }
  // Project only this person's routine through native day rollover; never
  // replace the shared household counters with the old archived day's state.
  if(oldDay!==newDay){
   for(const [key,restore] of [['gardenRoutine',restoreGardenRoutine],['poolRoutine',restorePoolAutoRoutine]]){
    if(expectedRows[key]===null)return fail('incomplete-archive');
    expectedRows[key]=restore({schema:1,dayIndex:oldDay,byResident:{[id]:expectedRows[key]}},root.minutes,[id]).byResident[id];
   }
  }
  if(!qualifiedRuntimeAppearance(profile.appearance))return fail('unsupported-appearance');
  if(residentIdsForSimulation(root).length>=4||Object.keys(next.population?.residentsById||{}).length>=2)return fail('house-full');
  const point=findResidentAdmissionPoint(root,id);if(!point)return fail('no-safe-start');
  const old=loadHousehold(JSON.parse(base)),edges=residenceKinshipEdges(old);
  const rows=dormantOwnerEntries(3),paths=[...dormantOwnerPaths(3),['actionQueues','byResident'],['actionQueues','blockedByResident']];
  // Do not overwrite duplicate owner records, even if the native loader would
  // silently discard them. Archive must remain the sole personal owner.
  if(paths.some(path=>own(mapAt(next,path),id)))return fail('duplicate-owner');
  const population=next.population||{schema:1,nextResidentSerial:3,residentsById:{},linksByResident:{},kinship:[]};
  const link=population.linksByResident.alex||{familyId:DEFAULT_FAMILY_ID,dwellingId:DEFAULT_DWELLING_ID};
  for(const key of ['alex','mira'])if(!own(population.linksByResident,key))population.linksByResident[key]={...link};
  population.linksByResident[id]={familyId:archive.membership.familyId,dwellingId:link.dwellingId};
  const actor=clone(archive.actor);
  actor.minutes=root.minutes;actor.paused=root.paused;actor.speed=root.speed;
  actor.position={x:point.x,z:point.z};
  // Keep the resident's autonomy choice, and do not resurrect an expired retry.
  actor.autonomy.nextAt=Math.max(root.minutes,actor.autonomy.nextAt);
  population.residentsById[id]={id,identity:clone(profile.identity),appearance:clone(profile.appearance),actor};
  population.nextResidentSerial=Math.max(population.nextResidentSerial,lib.nextResidentSerial);
  delete lib.profilesById[id];normalizeLibrarySchema(lib);
  next.population=population;partitionResidenceKinship(next,edges);
  next.population=restorePopulation(next.population);next.characterLibrary=restoreCharacterLibrary(lib,next.population);
  for(const [key,path] of rows){
   const value=expectedRows[key];if(value===null)continue;
   // Native loaders omit empty optional personal stores. Recreate only the
   // canonical container, never a new goal/fact or an unknown owner store.
   if(path[0]==='lifeBiography'&&!own(next,'lifeBiography'))next.lifeBiography={schema:1,byResident:{},household:{}};
   if(path[0]==='lifeAspirations'&&!own(next,'lifeAspirations'))next.lifeAspirations={schema:1,byResident:{}};
   const map=mapAt(next,path);if(!map)return {...fail('missing-owner-store'),owner:key};
   map[id]=clone(value);
  }
  // Employment ID and receipts must not alias another person's contract.
  const employment=archive.rows.careerContract?.employmentId;
  if(employment&&Object.entries(next.careerSystem?.byResident||{}).some(([owner,c])=>owner!==id&&c?.employmentId===employment))return fail('employment-collision');
  const serialized=JSON.stringify(next);if(serialized.length>8_000_000)return fail('snapshot-too-large');
  const restored=loadHousehold(JSON.parse(serialized)),entry=restored.population?.residentsById?.[id],directory=createPopulationDirectory(restored);
  if(!entry||!eq(entry.identity,profile.identity)||!eq(entry.appearance,profile.appearance)||!eq(entry.actor,actor)||
    !eq(restored.population,next.population)||!eq(restored.characterLibrary,lib)||directory.get(id)?.status!=='resident'||
    !residentCollisionFree(restored,id,entry.actor.position)||!isWalkable(entry.actor.position.x,entry.actor.position.z,restored.world))
    return fail('preflight-mismatch');
  for(const [key,path] of rows){
   const value=expectedRows[key],actual=mapAt(restored,path)?.[id];
   if(key==='recurringTasks'&&value!==null&&gap){
    // Preserve current-window proofs exactly. An expired window is generated
    // by the native task owner at the return time, with no imported proof.
    for(const period of ['day','week']){
     const window=taskPeriod(restored.calendar,restored.minutes,period),prior=value[period],slot=actual?.[period];
     if(prior?.key===window.key){if(!eq(prior,slot))return {...fail('owner-restore-mismatch'),owner:key+':'+period};}
     else if(!slot||slot.key!==window.key||slot.startedAt!==restored.minutes||slot.proofs.length||slot.dismissed)return {...fail('owner-restore-mismatch'),owner:key+':'+period};
    }
    continue;
   }
   // Missing optional rows may receive only native empty defaults. Required
   // daily/weekly rows must be captured, not recreated in this slice.
   if(value===null){
    if(['gardenRoutine','poolRoutine','recurringTasks','aspiration'].includes(key))return fail('incomplete-archive');
    if(actual!==undefined&&actual!==null&&!eq(actual,[])&&!eq(actual,{})&&actual!==0)return fail('owner-restore-mismatch');
   }else if(!eq(actual,value))return {...fail('owner-restore-mismatch'),owner:key};
  }
  if(restored.actionQueues?.byResident?.[id]?.length!==0||restored.actionQueues?.blockedByResident?.[id]?.length!==0)return fail('queue-restore-mismatch');
  if(!eq(withoutTarget(old,id,paths),withoutTarget(restored,id,paths)))return fail('shared-state-changed');
  return Object.freeze({ok:true,id,base,serialized,root:restored});
 }catch(e){return fail('preflight-failed');}
}
export const commitResidentReadmission=(root,proposal,write)=>commitPopulationSave(root,proposal,write);

/** Explicit irreversible registry deletion of an unassigned or former CAS
 * character. Historical identity survives, but personal life is discarded.
 * No synthetic divorce, no financial or relationship replay. Historical
 * commitments move to the native relationship archive without fake events.
 */
export function proposeRegistryDeletion(root,id,{confirmed=false}={}){
 if(root?.version!==1||typeof id!=='string')return fail('invalid-root');
 if(confirmed!==true)return fail('confirmation-required');
 if(id==='alex'||id==='mira'||own(root.population?.residentsById,id))return fail('resident-must-move-out');
 try{
  const base=JSON.stringify(root);if(!base||base.length>8_000_000)return fail('snapshot-too-large');
  const next=JSON.parse(base),lib=restoreCharacterLibrary(next.characterLibrary,next.population);
  if(!own(lib.profilesById,id))return fail('unknown-profile');
  const p=lib.profilesById[id],archive=p.lifeArchive;
  if(!archive&&next.socialGraph?.persons?.includes(id))return fail('identity-history-collision');
  const paths=[...dormantOwnerPaths(3),['actionQueues','byResident'],['actionQueues','blockedByResident']];
  if(paths.some(path=>own(mapAt(next,path),id)))return fail('duplicate-owner');
  if(busy(next,id,{}))return fail('resident-busy');
  const old=loadHousehold(JSON.parse(base));
  const retired=retireRomanceForDeletion(next.socialGraph,id,next.minutes);
  if(!retired.ok)return retired;
  const expectedGraph=clone(old.socialGraph),expectedRetirement=retireRomanceForDeletion(expectedGraph,id,next.minutes);
  if(!expectedRetirement.ok||!eq(expectedGraph,next.socialGraph))return fail('relationship-settlement-mismatch');
  const deleted=own(next,'deletedCharacters')?restoreDeletedCharacters(next.deletedCharacters,next.population,lib,next.minutes):{schema:1,byId:{}};
  deleted.byId[id]={id,identity:clone(p.identity),familyId:archive?.membership.familyId??null,hasLived:Boolean(archive),deletedAt:next.minutes};
  delete lib.profilesById[id];normalizeLibrarySchema(lib);
  next.characterLibrary=restoreCharacterLibrary(lib,next.population);
  next.deletedCharacters=restoreDeletedCharacters(deleted,next.population,next.characterLibrary,next.minutes);
  const serialized=JSON.stringify(next);if(serialized.length>8_000_000)return fail('snapshot-too-large');
  const restored=loadHousehold(JSON.parse(serialized)),d=createPopulationDirectory(restored);
  if(d.get(id)?.status!=='deleted'||residentIdsForSimulation(restored).includes(id)||own(restored.characterLibrary.profilesById,id)||
    !eq(restored.deletedCharacters,deleted)||!eq(restored.characterLibrary,lib)||!eq(restored.population,old.population)||
    !sameKinship(old,restored))return fail('preflight-mismatch');
  // No hidden cleanup of shared histories or other actors on deletion.
  const before=clone(old),after=clone(restored);
  before.socialGraph=expectedGraph;
  for(const x of [before,after]){delete x.characterLibrary;delete x.deletedCharacters;}
  if(!eq(before,after))return fail('shared-state-changed');
  return Object.freeze({ok:true,id,base,serialized,root:restored});
 }catch{return fail('preflight-failed');}
}
export const commitRegistryDeletion=(root,proposal,write)=>commitPopulationSave(root,proposal,write);


/** Single headless command boundary for the future registry UI. Return an
 * atomic proposal, an explicit native wait condition, or rejection. No hidden
 * clock changes, retries, auto-confirmation or writing inside this function.
 * A wait is not a transaction. The caller must re-evaluate the live root and
 * the user's outstanding intent after real ticks; stale commits are rejected.
 */
export function prepareRegistryCommand(root,command){
 if(root?.version!==1||!command||typeof command!=='object')return fail('invalid-command');
 const {type,id,confirmed=false,draft}=command;
 let p;
 if(type==='create')p=proposeCharacterCreation(root,draft,loadHousehold);
 else if(type==='admit'){
  if(typeof id!=='string')return fail('invalid-command');
  p=own(root.characterLibrary?.profilesById?.[id],'lifeArchive')
   ?proposeResidentReadmission(root,id):proposeResidentAdmission(root,id);
 }else if(type==='delete')p=proposeRegistryDeletion(root,id,{confirmed});
 else if(type==='move-out'){
  if(confirmed!==true)return fail('confirmation-required');
  p=proposeResidentEviction(root,id,{cancelPending:true});
  if(!p.ok&&p.reason==='swim-exit-required'){
   const exit=proposeEvictionPoolExit(root,id,{confirmed:true});
   if(exit.ok)return {ok:true,stage:'prepare',reason:'swim-exit-required',id,proposal:exit};
   if(exit.reason==='pool-exit-in-progress')return {ok:true,stage:'waiting',reason:exit.reason,id};
   return exit;
  }
  if(!p.ok&&['career-settlement-required','family-meal-settlement-required'].includes(p.reason))
   return {ok:true,stage:'waiting',reason:p.reason,id};
 }else return fail('invalid-command');
 return p.ok?{ok:true,stage:'commit',id:p.id,proposal:p}:p;
}
export function commitRegistryCommand(root,prepared,write){
 if(!prepared?.ok||!['commit','prepare'].includes(prepared.stage)||!prepared.proposal?.ok)
  return fail('no-committable-command');
 return commitPopulationSave(root,prepared.proposal,write);
}
