/** First quiescent move-out slice. No UI, no forced interruption.
 * All unsupported live references block the whole proposal before any mutation.
 * Later lifecycle stages settle them through their canonical owners.
 */
import {loadHousehold} from './household.js';
import {captureDormantLife,dormantOwnerPaths,dormantOwnerEntries,restoreDormantLife,restorePopulation,commitPopulationSave} from './resident-population.js';
import {normalizeLibrarySchema,restoreCharacterLibrary} from './character-library.js';
import {findResidentAdmissionPoint} from './a5-admission.mjs';
import {qualifiedRuntimeAppearance} from './cas-runtime-catalog.mjs';
import {DEFAULT_FAMILY_ID,DEFAULT_DWELLING_ID} from './resident-membership.js';
import {isWalkable} from './navigation.js';
import {restoreGardenRoutine} from './garden-autonomy.js';
import {restorePoolAutoRoutine} from './pool-autonomy.js';
import {taskPeriod} from './recurring-tasks.js';
import {reconcileDormantCareerLeave} from './career-timeoff.js';
import {residentIdsForSimulation,residentCollisionFree} from './resident-activity-runtime.js';
import {createPopulationDirectory} from './population-directory.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>Object.hasOwn(o||{},k);
const fail=reason=>({ok:false,reason});
const canonical=v=>v&&typeof v==='object'?(Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]))):v;
const eq=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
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
function removePersonal(root,id,paths){
 for(const path of paths){const map=mapAt(root,path);if(own(map,id))delete map[id];}
}
function withoutTarget(root,id,paths){
 const copy=clone(root);
 removePersonal(copy,id,paths);
 // Both snapshots retain the shared root; only the identity ownership moves.
 delete copy.population;delete copy.characterLibrary;
 // Some owner modules omit empty optional stores rather than emitting them.
 for(const k of ['lifeBiography','lifeAspirations'])if(copy[k]&&Object.keys(copy[k].byResident||{}).length===0&&Object.keys(copy[k].household||{}).length===0)delete copy[k];
 return copy;
}
export function proposeResidentEviction(root,id){
 if(root?.version!==1||typeof id!=='string')return fail('invalid-root');
 if(id==='alex'||id==='mira')return fail('legacy-migration-required');
 try{
  const actor=root.population?.residentsById?.[id]?.actor;
  if(!actor||!residentIdsForSimulation(root).includes(id))return fail('not-active-resident');
  if(busy(root,id,actor))return fail('resident-busy');
  // Explicit kinship is currently owned by bounded active population.
  // Never delete it or silently collapse it into a former address.
  if(root.population.kinship.some(e=>e.fromId===id||e.toId===id))return fail('kinship-migration-required');
  const base=JSON.stringify(root);if(!base||base.length>8_000_000)return fail('snapshot-too-large');
  const next=JSON.parse(base),profile=captureDormantLife(next,id);
  const old=loadHousehold(JSON.parse(base));
  const paths=[...dormantOwnerPaths(profile.lifeArchive.schema),['actionQueues','byResident'],['actionQueues','blockedByResident']];
  const lib=own(next,'characterLibrary')?restoreCharacterLibrary(next.characterLibrary,next.population):{schema:1,nextResidentSerial:next.population.nextResidentSerial,profilesById:{}};
  if(own(lib.profilesById,id))return fail('duplicate-owner');
  delete next.population.residentsById[id];delete next.population.linksByResident[id];
  removePersonal(next,id,paths);
  lib.profilesById[id]=profile;normalizeLibrarySchema(lib);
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
  if(!eq(withoutTarget(old,id,paths),withoutTarget(restored,id,paths)))return fail('shared-state-changed');
  return Object.freeze({ok:true,id,base,serialized,root:restored});
 }catch(e){return fail('preflight-failed');}
}
export const commitResidentEviction=(root,proposal,write)=>commitPopulationSave(root,proposal,write);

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
  if(archive.schema!==2)return fail('archive-upgrade-required');
  if(root.minutes<archive.evictedAt)return fail('invalid-archive-clock');
  const gap=root.minutes>archive.evictedAt,oldDay=Math.floor(archive.evictedAt/1440),newDay=Math.floor(root.minutes/1440);
  const expectedRows=clone(archive.rows);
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
  const old=loadHousehold(JSON.parse(base));
  const rows=dormantOwnerEntries(archive.schema),paths=[...dormantOwnerPaths(archive.schema),['actionQueues','byResident'],['actionQueues','blockedByResident']];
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
  next.population=restorePopulation(population);next.characterLibrary=restoreCharacterLibrary(lib,next.population);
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
