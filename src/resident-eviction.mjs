/** First quiescent move-out slice. No UI, no forced interruption.
 * All unsupported live references block the whole proposal before any mutation.
 * Later lifecycle stages settle them through their canonical owners.
 */
import {loadHousehold} from './household.js';
import {captureDormantLife,dormantOwnerPaths,restorePopulation,commitPopulationSave} from './resident-population.js';
import {normalizeLibrarySchema,restoreCharacterLibrary} from './character-library.js';
import {residentIdsForSimulation} from './resident-activity-runtime.js';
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
