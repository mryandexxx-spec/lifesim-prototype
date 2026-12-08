// F1. Transfer an existing dormant ID, never create a second actor.
import {qualifiedRuntimeAppearance} from './cas-runtime-catalog.mjs';
import {restoreCharacterLibrary,normalizeLibrarySchema} from './character-library.js';
import {restorePopulation,commitPopulationSave} from './resident-population.js';
import {newGame} from './simulation.js';
import {createMind,refreshMind} from './psychology.js';
import {MAX_PEOPLE,MAX_PAIRS} from './social-graph.js';
import {loadHousehold} from './household.js';
import {prepareNewResidentAspiration} from './life-aspirations.js';
import {nearestWalkable,isWalkable,findPath} from './navigation.js';
import {residentCollisionFree,residentIdsForSimulation} from './resident-activity-runtime.js';
import {DEFAULT_FAMILY_ID,DEFAULT_DWELLING_ID} from './resident-membership.js';
import {restoreRecipe,migrateLegacy,SCHEMA} from './appearance-recipe.mjs';
import {isIndependentSoloHousehold,activeResidentEntries} from './resident-registry.js';
import {residentAtHome,spatialContext} from './city/spatial-context.js';
import {spatialHomeLotId,spatialLotPortals} from './city/spatial.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function restoreResidentAppearance(a){
 return a?.schema===SCHEMA?restoreRecipe(a):migrateLegacy(a).base;
}
export function findResidentAdmissionPoint(root,id){
 const spatial=spatialContext(root),home=spatial&&spatialHomeLotId(spatial);
 const entries=isIndependentSoloHousehold(root)?activeResidentEntries(root).filter(([who])=>residentAtHome(root,who)):[];
 const anchor=isIndependentSoloHousehold(root)
   ?entries.find(([who])=>who===root.selectedSim)?.[1]?.position??entries[0]?.[1]?.position??(spatial?spatialLotPortals(spatial,home)[0]?.point:null)
   :root.position;
 if(!anchor)return null;
 const start=nearestWalkable(anchor,root.world);
 if(!start||!isWalkable(start.x,start.z,root.world))return null;
 const choices=[start];
 for(let rad=.55;rad<=4.4;rad+=.55)for(let k=0;k<16;k++){
  const t=k*Math.PI/8;choices.push({x:start.x+rad*Math.cos(t),z:start.z+rad*Math.sin(t)});
 }
 return choices.find(p=>isWalkable(p.x,p.z,root.world)&&residentCollisionFree(root,id,p)&&findPath(start,p,root.world))||null;
}
export function proposeResidentAdmission(root,id){
 if(root?.version!==1||typeof id!=='string')return {ok:false,reason:'invalid-root'};
 try{
  const base=JSON.stringify(root);
  if(!base||base.length>8_000_000)return {ok:false,reason:'snapshot-too-large'};
  const next=JSON.parse(base),lib=restoreCharacterLibrary(next.characterLibrary,next.population),profile=lib.profilesById[id];
  if(!Object.hasOwn(lib.profilesById,id)||!profile)return {ok:false,reason:'unknown-profile'};
  // Until the inverse transfer is wired, never reset an archived actor via newGame.
  if(Object.hasOwn(profile,'lifeArchive'))return {ok:false,reason:'archived-life-requires-lifecycle'};
  // Never bind a new life to an existing historical person; never evict a
  // historical graph entry to make room. Capacity is a technical save limit,
  // not a character-library or world gameplay quota.
  if(root.socialGraph?.persons?.includes(id))return {ok:false,reason:'identity-history-collision'};
  if((root.socialGraph?.persons?.length??0)>=MAX_PEOPLE||Object.keys(root.socialGraph?.pairs||{}).length>=MAX_PAIRS)
   return {ok:false,reason:'history-capacity'};
  if(!qualifiedRuntimeAppearance(profile.appearance))return {ok:false,reason:'unsupported-appearance'};
  if(residentIdsForSimulation(root).length>=4||Object.keys(next.population?.residentsById||{}).length>=2)return {ok:false,reason:'house-full'};
  const point=findResidentAdmissionPoint(root,id);if(!point)return {ok:false,reason:'no-safe-start'};
  const pop=next.population||{schema:1,nextResidentSerial:3,residentsById:{},linksByResident:{},kinship:[]};
  const link=pop.linksByResident.alex||{familyId:DEFAULT_FAMILY_ID,dwellingId:DEFAULT_DWELLING_ID};
  for(const key of ['alex','mira'])if(!Object.hasOwn(pop.linksByResident,key))pop.linksByResident[key]={...link};
  pop.linksByResident[id]={...link};
  const actor=newGame(profile.personality);actor.minutes=root.minutes;actor.paused=root.paused;actor.speed=root.speed;
  actor.position={x:point.x,z:point.z};actor.autonomy={enabled:root.autonomy.enabled,nextAt:root.minutes};
 // A new resident starts at the actual admission time, not newGame's demo
 // 08:00 clock. Match independent first admission; never reset an old life.
 actor.mind=createMind(root.minutes);refreshMind(actor,root.world);
  pop.residentsById[id]={id,identity:clone(profile.identity),appearance:restoreResidentAppearance(profile.appearance),actor};
  pop.nextResidentSerial=Math.max(pop.nextResidentSerial,lib.nextResidentSerial);
  delete lib.profilesById[id];
  normalizeLibrarySchema(lib);
  next.population=restorePopulation(pop);next.characterLibrary=restoreCharacterLibrary(lib,next.population);
  // Existing native loader creates queue, career and social records; do not implement parallel systems.
  const loaded=loadHousehold(next);
  const aspiration=prepareNewResidentAspiration(root,loaded,id,profile.aspirationId);
  if(!aspiration.ok)return {ok:false,reason:'unsupported-aspiration'};
  // Persist the original root, changing only the membership boundary and native
  // new-resident records. Do not write normalized unrelated legacy state.
  next.actionQueues=loaded.actionQueues;next.careerSystem=loaded.careerSystem;
  next.socialGraph=loaded.socialGraph;next.lifeAspirations=aspiration.lifeAspirations;
  const serialized=JSON.stringify(next);
  if(serialized.length>8_000_000)return {ok:false,reason:'snapshot-too-large'};
  const restored=loadHousehold(JSON.parse(serialized)),entry=restored.population?.residentsById?.[id];
  if(!entry||!eq(entry.identity,profile.identity)||!eq(entry.appearance,profile.appearance)||!eq(entry.actor.personality,profile.personality)||
   !eq(restored.characterLibrary,lib)||!residentIdsForSimulation(restored).includes(id)||
   !Object.hasOwn(restored.actionQueues.byResident,id)||!Object.hasOwn(restored.careerSystem.byResident,id)||
   !restored.socialGraph.persons.includes(id)||restored.lifeAspirations?.byResident?.[id]?.definitionId!==profile.aspirationId||
   !residentCollisionFree(restored,id,entry.actor.position)||!isWalkable(entry.actor.position.x,entry.actor.position.z,restored.world))
    return {ok:false,reason:'preflight-mismatch'};
  for(const [oldId,prior] of Object.entries(root.population?.residentsById||{}))if(!eq(prior,restored.population.residentsById[oldId]))return {ok:false,reason:'existing-resident-changed'};
  return Object.freeze({ok:true,id,base,serialized,root:restored});
 }catch(e){return {ok:false,reason:'preflight-failed'};}
}
export const commitResidentAdmission=(root,proposal,write)=>commitPopulationSave(root,proposal,write);
