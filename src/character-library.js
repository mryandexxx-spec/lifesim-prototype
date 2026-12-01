/** CF-04 G3A — created adult profiles, not active household actors.
 * The existing population remains the simulation's admitted residents.
 * No global gameplay quota; practical storage/ID bounds are separate.
 * Do not enumerate this library in simulation, queues, career, social or 3D.
 */
import {qualifiedRuntimeAppearance} from './cas-runtime-catalog.mjs';
import {createProfile,PROFILE_RULES} from './trait-catalog.js';
import {ASPIRATIONS} from './life-aspirations.js';
import {commitPopulationSave,restoreDormantLife} from './resident-population.js';
import {restoreRecipe,project,SCHEMA as APPEARANCE_SCHEMA} from './appearance-recipe.mjs';
import {isIndependentSoloHousehold,independentResidentSerial,admittedResidentIds} from './resident-registry.js';
export const CHARACTER_LIBRARY_SCHEMA=1;
export const EXTENDED_CHARACTER_LIBRARY_SCHEMA=2;
export const DORMANT_LIFE_LIBRARY_SCHEMA=3;
const own=(o,k)=>Object.hasOwn(o||{},k);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&
 (Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const idPattern=/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/;
const maxSerial=100000000; // Existing resident ID namespace, not household capacity.
const serial=id=>Number(id.slice('resident_'.length));
const name=(x,empty=false)=>typeof x==='string'&&x.length<=40&&
 (empty||x.length>0)&&x===x.trim()&&!/[\u0000-\u001f\u007f<>]/.test(x);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const clone=x=>JSON.parse(JSON.stringify(x));
export class CharacterLibraryError extends Error{
 constructor(reason){super('Character library invalid: '+reason);this.name='CharacterLibraryError';}
}
const invalid=reason=>{throw new CharacterLibraryError(reason);};
function validateDraft(d,{allowV2=false,creation=false}={}){
 if(!exact(d,['identity','personality','aspirationId','appearance']))invalid('draft fields');
 const i=d.identity,p=d.personality,a=d.appearance;
 if(!exact(i,['firstName','lastName','lifeStage'])||!name(i.firstName)||!name(i.lastName,true)||i.lifeStage!=='adult')invalid('adult identity');
 if(!exact(p,['schema','traitIds','preferences'])||p.schema!==PROFILE_RULES.schema||
    !exact(p.preferences,['likes','dislikes']))invalid('personality');
 let personality;try{personality=createProfile(p.traitIds,p.preferences);}catch{invalid('personality selection');}
 if(!own(ASPIRATIONS,d.aspirationId))invalid('explicit aspiration');
 // G3A only stores recipe inputs; does not qualify any new visual asset.
 // Three continuous axes are the existing CF lattice. Additional appearance
 // fields are a future versioned contract, not silently discarded.
 let appearance;
 if(record(a)&&own(a,'schema')){
  if(!allowV2||a.schema!==APPEARANCE_SCHEMA)invalid('appearance schema');
  try{
   appearance=restoreRecipe(a);
   // Lab-only creation gate. Restore retains unknown valid IDs without rendering
   // them. Expanded appearance is gated by the preview catalog.
   if(creation&&project(appearance,{mode:'lab'}).issues.length)invalid('appearance selection');
  }catch{invalid('appearance recipe');}
 }else{
  if(!exact(a,['sex','axes','outfitId'])||!['female','male'].includes(a.sex)||
     !Array.isArray(a.axes)||a.axes.length!==3||Object.keys(a.axes).length!==3||
     !a.axes.every(v=>Number.isFinite(v)&&v>=-1&&v<=1)||
     typeof a.outfitId!=='string'||!a.outfitId.startsWith(a.sex+'_')||
     !/^[a-z][a-z0-9_]{2,63}$/.test(a.outfitId))invalid('appearance recipe');
  appearance={sex:a.sex,axes:[...a.axes],outfitId:a.outfitId};
 }
 if(creation&&!qualifiedRuntimeAppearance(appearance))invalid('appearance runtime unavailable');
 return {identity:{...i},personality,aspirationId:d.aspirationId,appearance};
}
function populationNext(population){
 if(!population)return 3;
 const n=population.nextResidentSerial;
 if(!Number.isSafeInteger(n)||n<3||n>maxSerial)invalid('population serial');
 return n;
}
/** Choose the minimal schema without discarding archives or unknown appearance slots. */
export function normalizeLibrarySchema(lib){
 const profiles=Object.values(lib.profilesById);
 lib.schema=profiles.some(p=>own(p,'lifeArchive'))?DORMANT_LIFE_LIBRARY_SCHEMA:
  profiles.some(p=>p.appearance.schema===APPEARANCE_SCHEMA)?EXTENDED_CHARACTER_LIBRARY_SCHEMA:CHARACTER_LIBRARY_SCHEMA;
 return lib;
}
/** Strict optional extension. Existing actor IDs cannot also be dormant. */
export function restoreCharacterLibrary(raw,population=null){
 if(!exact(raw,['schema','nextResidentSerial','profilesById'])||![CHARACTER_LIBRARY_SCHEMA,EXTENDED_CHARACTER_LIBRARY_SCHEMA,DORMANT_LIFE_LIBRARY_SCHEMA].includes(raw.schema)||
    !Number.isSafeInteger(raw.nextResidentSerial)||raw.nextResidentSerial<3||
    raw.nextResidentSerial>maxSerial||!record(raw.profilesById))invalid('schema');
 const entries=[];
 const extended=raw.schema>=EXTENDED_CHARACTER_LIBRARY_SCHEMA;
 for(const [id,p] of Object.entries(raw.profilesById)){
  if(!idPattern.test(id)||serial(id)>=raw.nextResidentSerial||own(population?.residentsById,id)||
     !exact(p,['id','identity','personality','aspirationId','appearance',...(own(p,'lifeArchive')&&raw.schema===DORMANT_LIFE_LIBRARY_SCHEMA?['lifeArchive']:[])])||p.id!==id)
    invalid('profile identity or collision');
  const {id:_,lifeArchive,...draft}=p,profile={id,...validateDraft(draft,{allowV2:extended})};
  if(own(p,'lifeArchive')){
   try{profile.lifeArchive=restoreDormantLife(lifeArchive,profile);}catch{invalid('dormant life archive');}
  }
  entries.push([id,profile]);
 }
 if(raw.schema===DORMANT_LIFE_LIBRARY_SCHEMA&&!entries.some(([,p])=>own(p,'lifeArchive')))invalid('empty dormant schema');
 if(raw.schema===EXTENDED_CHARACTER_LIBRARY_SCHEMA&&!entries.some(([,p])=>p.appearance.schema===APPEARANCE_SCHEMA))invalid('empty extended schema');
 return {schema:raw.schema,
  nextResidentSerial:Math.max(raw.nextResidentSerial,populationNext(population)),
  profilesById:Object.fromEntries(entries)};
}
/** Read-only projection of independent IDs. Does not fabricate actors. */
export function characterDirectory(root){
 const independent=isIndependentSoloHousehold(root);
 const pop=independent?{nextResidentSerial:independentResidentSerial(root),residentsById:root.people}:root?.population;
 const lib=own(root,'characterLibrary')?restoreCharacterLibrary(root.characterLibrary,pop):null;
 const ids=[...admittedResidentIds(root),...Object.keys(lib?.profilesById||{})];
 return Object.freeze({ids:Object.freeze(ids),getUnassignedProfile:id=>
   own(lib?.profilesById,id)?clone(lib.profilesById[id]):null});
}
/** Shared profile allocation on a detached independent owner layout.
 * No active actor is created here. The runtime transaction owns validation,
 * serial publication and storage commit. The same strict draft validator
 * used by the original CAS flow remains the only source of new profiles. */
export function allocateIndependentProfile(layout,draft){
 try{
  const ownerView={nextResidentSerial:layout.nextResidentSerial,residentsById:layout.people};
  const lib=own(layout.shared,'characterLibrary')?restoreCharacterLibrary(layout.shared.characterLibrary,ownerView):
   {schema:CHARACTER_LIBRARY_SCHEMA,nextResidentSerial:populationNext(ownerView),profilesById:{}};
  if(own(layout.shared,'deletedCharacters'))restoreDeletedCharacters(layout.shared.deletedCharacters,ownerView,lib,layout.clock.minutes);
  const profile=validateDraft(draft,{allowV2:true,creation:true}),n=lib.nextResidentSerial;
  if(n>=maxSerial)return {ok:false,reason:'id-space-exhausted'};
  const id='resident_'+n;
  if(own(layout.people,id)||own(lib.profilesById,id)||layout.shared.socialGraph?.persons?.includes(id)||
     own(layout.shared.deletedCharacters?.byId,id))return {ok:false,reason:'identity-history-collision'};
  lib.profilesById[id]={id,...profile};lib.nextResidentSerial=n+1;
  normalizeLibrarySchema(lib);
  return {ok:true,id,library:lib,nextResidentSerial:n+1};
 }catch(e){return {ok:false,reason:e instanceof CharacterLibraryError?'invalid-profile':'preflight-failed'};}
}
/** Build a detached full root-v1 candidate using the existing restore boundary.
 * New profiles never enter population or active subsystems. Failed persistence
 * never consumes a serial. Caller publishes only commit's returned root.
 */
export function proposeCharacterCreation(root,draft,restoreSnapshot){
 if(!record(root)||root.version!==1||typeof restoreSnapshot!=='function')return {ok:false,reason:'invalid-root'};
 try{
  const profile=validateDraft(draft,{allowV2:true,creation:true}),base=JSON.stringify(root);
  if(!base||base.length>8_000_000)return {ok:false,reason:'snapshot-too-large'};
  const next=JSON.parse(base),pop=next.population;
  const lib=own(next,'characterLibrary')?restoreCharacterLibrary(next.characterLibrary,pop):
   {schema:CHARACTER_LIBRARY_SCHEMA,nextResidentSerial:populationNext(pop),profilesById:{}};
  if(own(next,'deletedCharacters'))restoreDeletedCharacters(next.deletedCharacters,pop,lib,next.minutes);
  const n=lib.nextResidentSerial;
  if(n>=maxSerial)return {ok:false,reason:'id-space-exhausted'};
  const id='resident_'+n;
  if(own(pop?.residentsById,id)||own(lib.profilesById,id))invalid('serial collision');
  lib.profilesById[id]={id,...profile};lib.nextResidentSerial=n+1;
  normalizeLibrarySchema(lib);
  next.characterLibrary=lib;
  const serialized=JSON.stringify(next);
  if(serialized.length>8_000_000)return {ok:false,reason:'snapshot-too-large'};
  const restored=restoreSnapshot(JSON.parse(serialized));
  if(!restored||restored.version!==1||JSON.stringify(restored.characterLibrary)!==JSON.stringify(lib)||
     JSON.stringify(restored.population)!==JSON.stringify(next.population))
   return {ok:false,reason:'preflight-mismatch'};
  return Object.freeze({ok:true,id,base,serialized,root:restored});
 }catch(e){return {ok:false,reason:e instanceof CharacterLibraryError?'invalid-profile':'preflight-failed'};}
}
export function commitCharacterCreation(root,proposal,write){
 return commitPopulationSave(root,proposal,write);
}

/** Delete a dormant profile only. Active actors and monotonically allocated IDs are untouched. */
export function proposeCharacterDeletion(root,id,restoreSnapshot){
 if(root?.version!==1||typeof restoreSnapshot!=='function'||typeof id!=='string')return {ok:false,reason:'invalid-root'};
 try{
  const base=JSON.stringify(root);if(base.length>8_000_000)return {ok:false,reason:'snapshot-too-large'};
  const next=JSON.parse(base),lib=restoreCharacterLibrary(next.characterLibrary,next.population);
  if(!own(lib.profilesById,id))return {ok:false,reason:'unknown-profile'};
  if(own(lib.profilesById[id],'lifeArchive'))return {ok:false,reason:'archived-life-requires-lifecycle'};
  delete lib.profilesById[id];normalizeLibrarySchema(lib);
  next.characterLibrary=lib;const serialized=JSON.stringify(next),restored=restoreSnapshot(JSON.parse(serialized));
  if(!restored||JSON.stringify(restored.characterLibrary)!==JSON.stringify(lib)||JSON.stringify(restored.population)!==JSON.stringify(next.population))return {ok:false,reason:'preflight-mismatch'};
  return Object.freeze({ok:true,id,base,serialized,root:restored});
 }catch{return {ok:false,reason:'preflight-failed'}}
}

/** Minimal historical identity only. No recipe, actor, goals or owner rows.
 * Strictly below the canonical allocation watermark; never resurrectable.
 * The existing draft-only deletion API is retained until registry UI wiring.
 */
export function restoreDeletedCharacters(raw,population,library,now){
 if(!exact(raw,['schema','byId'])||raw.schema!==1||!record(raw.byId)||!Object.keys(raw.byId).length||
   !Number.isFinite(now)||!library)invalid('deleted character schema');
 const watermark=Math.max(populationNext(population),library.nextResidentSerial);
 const entries=[];
 for(const [id,p] of Object.entries(raw.byId)){
  if(!idPattern.test(id)||serial(id)>=watermark||own(population?.residentsById,id)||own(library.profilesById,id)||
    !exact(p,['id','identity','familyId','hasLived','deletedAt'])||p.id!==id||
    !exact(p.identity,['firstName','lastName','lifeStage'])||!name(p.identity.firstName)||!name(p.identity.lastName,true)||p.identity.lifeStage!=='adult'||
    typeof p.hasLived!=='boolean'||(p.hasLived?!/^[a-z][a-z0-9_-]{0,47}$/.test(p.familyId)||typeof p.familyId!=='string':p.familyId!==null)||
    !Number.isFinite(p.deletedAt)||p.deletedAt<0||p.deletedAt>now)invalid('deleted character identity');
  entries.push([id,{id,identity:{...p.identity},familyId:p.familyId,hasLived:p.hasLived,deletedAt:p.deletedAt}]);
 }
 return {schema:1,byId:Object.fromEntries(entries)};
}
