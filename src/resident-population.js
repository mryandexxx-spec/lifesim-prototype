/**
 * CAS-01.3: optional root-v1 population payload. This is durable data for
 * future CAS residents, NOT activation in ticks, UI, work or economy.
 * Invalid/future data fails closed: never substitute an empty population.
 */
import {createResidentMembership,createPopulationMembership} from './resident-membership.js';
import {isIndependentSoloHousehold,residentMembership} from './resident-registry.js';
import {validArchivedRecruitment} from './career-recruitment.js';
import {validAdditionalAction} from './resident-activity-runtime.js';
import {PROFILE_RULES,validateSelection,validatePreferences} from './trait-catalog.js';

import {restoreRecipe,migrateLegacy,SCHEMA as APPEARANCE_SCHEMA} from './appearance-recipe.mjs';
export const POPULATION_SCHEMA=1;
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
const EXTRA_ID=/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/;
const NEEDS=['hunger','energy','hygiene','fun','social','bladder'];
const FORBIDDEN_ACTOR_FIELDS=['shop','financialHistory','careerSystem','recruitmentSystem',
  'otherSim','population','world','actionQueues','socialGraph','householdBills','homeMarket',
  'calendar','inventory','phoneCalls','sportsWorld'];
export class PopulationSaveError extends Error {
  constructor(reason){super('CAS population save invalid: '+reason);this.name='PopulationSaveError';}
}
const invalid=reason=>{throw new PopulationSaveError(reason);};

/** Reject objects that would be truncated/coerced by JSON.stringify, cycles,
 * nonfinite numbers, dangerous keys and oversized structures.
 */
function assertJson(value,depth=0,budget={nodes:0},visited=new Set()){
  if(++budget.nodes>30000||depth>18)invalid('payload exceeds bounds');
  if(value===null||typeof value==='boolean')return;
  if(typeof value==='number'){if(!Number.isFinite(value))invalid('nonfinite value');return;}
  if(typeof value==='string'){if(value.length>512)invalid('oversized string');return;}
  if(typeof value!=='object'||visited.has(value))invalid('non-JSON or cyclic value');
  if(!Array.isArray(value)&&!isRecord(value))invalid('invalid object');
  const proto=Object.getPrototypeOf(value);
  if(proto!==Object.prototype&&proto!==null&&!Array.isArray(value))
    invalid('nonplain object');
  visited.add(value);
  if(Array.isArray(value)){
    if(value.length>2000||Object.keys(value).length!==value.length)invalid('invalid array');
    for(const item of value)assertJson(item,depth+1,budget,visited);
  }else{
    const keys=Object.keys(value);
    if(keys.length>300)invalid('oversized record');
    for(const key of keys){
      if(key==='__proto__'||key==='constructor'||key==='prototype'||key.length>80)
        invalid('unsafe JSON property');
      assertJson(value[key],depth+1,budget,visited);
    }
  }
  visited.delete(value);
}

function validName(x,{allowEmpty=false}={}){
  return typeof x==='string'&&(allowEmpty?x.length<=40:x.length>=1&&x.length<=40)&&
    x===x.trim()&&!/[\u0000-\u001f\u007f<>]/.test(x);
}
function validPersonality(profile){
  return isRecord(profile)&&profile.schema===PROFILE_RULES.schema&&
    validateSelection(profile.traitIds).valid&&validatePreferences(profile.preferences).valid;
}
function validateResident(id,entry){
  if(!EXTRA_ID.test(id)||!isRecord(entry)||entry.id!==id||!isRecord(entry.identity))
    invalid('invalid additional resident ID or identity');
  if(own(entry,'appearance')){try{entry.appearance?.schema===APPEARANCE_SCHEMA?restoreRecipe(entry.appearance):migrateLegacy(entry.appearance)}catch{invalid('invalid resident appearance')}}
  const identity=entry.identity;
  if(!validName(identity.firstName)||!validName(identity.lastName,{allowEmpty:true})||
    identity.lifeStage!=='adult')invalid('invalid adult identity');
  const actor=entry.actor;
  if(!isRecord(actor)||actor.version!==1||!Number.isFinite(actor.minutes)||
    actor.minutes<0||actor.minutes>10000000||
    !isRecord(actor.position)||!Number.isFinite(actor.position.x)||
    !Number.isFinite(actor.position.z)||!isRecord(actor.needs)||
    NEEDS.some(k=>!Number.isFinite(actor.needs[k])||actor.needs[k]<0||actor.needs[k]>100)||
    !isRecord(actor.autonomy)||typeof actor.autonomy.enabled!=='boolean'||
    !validAdditionalAction(actor.action))invalid('invalid additional resident actor snapshot');
  // Historical extra snapshots could omit personality (or contain name-only metadata).
  // Preserve those bytes; explicit profile data must be valid, never silently rewritten.
  if(isRecord(actor.personality)&&['schema','traitIds','preferences'].some(k=>own(actor.personality,k))&&
    !validPersonality(actor.personality))invalid('invalid explicit personality profile');
  if(FORBIDDEN_ACTOR_FIELDS.some(key=>own(actor,key)))
    invalid('additional resident cannot own household state');
}

/** Returns detached JSON-safe population. Without population, return null:
 * old one/two-person v1 saves keep their exact root layout.
 */
export function restorePopulation(raw){
  if(!isRecord(raw)||raw.schema!==POPULATION_SCHEMA||
    !isRecord(raw.residentsById)||!isRecord(raw.linksByResident)||
    !Array.isArray(raw.kinship)||!Number.isSafeInteger(raw.nextResidentSerial)||
    raw.nextResidentSerial<3||raw.nextResidentSerial>100000000)
    invalid('unsupported or truncated schema');
  if(Object.keys(raw).some(k=>!['schema','nextResidentSerial','residentsById',
    'linksByResident','kinship'].includes(k)))invalid('unrecognized population fields');
  assertJson(raw);
  const extras=Object.keys(raw.residentsById);
  if(extras.length>2)invalid('dwelling exceeds four residents');
  for(const id of extras){
    if(!own(raw.linksByResident,id))invalid('additional resident missing membership');
    validateResident(id,raw.residentsById[id]);
    if(Number(id.slice('resident_'.length))>=raw.nextResidentSerial)
      invalid('resident serial may not be reused');
  }
  try{
    createResidentMembership(['alex','mira',...extras],raw.linksByResident,raw.kinship);
  }catch(e){invalid('invalid residence, family or kinship: '+e.message);}
  return JSON.parse(JSON.stringify(raw));
}

/** Read-only membership projection, independent of active simulation state. */
export function savedPopulationMembership(root){
  const pop=own(root??{},'population')?restorePopulation(root.population):null;
  return createResidentMembership(['alex','mira',...Object.keys(pop?.residentsById||{})],
    pop?.linksByResident??{},pop?.kinship??[]);
}

/** Build and preflight one full root-v1 snapshot without touching current root. */
export function proposePopulationSave(root,population,restoreSnapshot){
  if(!isRecord(root)||root.version!==1||typeof restoreSnapshot!=='function')
    return {ok:false,reason:'invalid-root'};
  try{
    const base=JSON.stringify(root);
    if(!base||base.length>8_000_000)return {ok:false,reason:'snapshot-too-large'};
    const next=JSON.parse(base);
    next.population=restorePopulation(population);
    for(const [id,entry] of Object.entries(next.population.residentsById)){
      const prior=root.population?.residentsById?.[id];
      if(!prior&&!validPersonality(entry.actor.personality))return {ok:false,reason:'invalid-personality'};
      // Membership transactions cannot rewrite an existing character's personality.
      if(prior&&JSON.stringify(prior.actor.personality)!==JSON.stringify(entry.actor.personality))
        return {ok:false,reason:'existing-personality-locked'};
    }
    const serialized=JSON.stringify(next);
    if(serialized.length>8_000_000)return {ok:false,reason:'snapshot-too-large'};
    const restored=restoreSnapshot(JSON.parse(serialized));
    if(!restored||restored.version!==1||
      JSON.stringify(restored.population)!==JSON.stringify(next.population))
      return {ok:false,reason:'preflight-mismatch'};
    return Object.freeze({ok:true,base,serialized,root:restored});
  }catch(e){return {ok:false,reason:e instanceof PopulationSaveError
    ?'invalid-population':'preflight-failed'};}
}

/** Writer must perform exactly one setItem to the existing SAVE_KEY. If it
 * throws/returns false, original storage and live root remain untouched.
 */
export function commitPopulationSave(liveRoot,proposal,write){
  if(!proposal?.ok||typeof write!=='function')
    return {ok:false,reason:'invalid-proposal'};
  try{
    if(JSON.stringify(liveRoot)!==proposal.base)
      return {ok:false,reason:'stale-state'};
  }catch{return {ok:false,reason:'stale-state'};}
  try{
    if(write(proposal.serialized)===false)
      return {ok:false,reason:'storage-failed'};
  }catch{return {ok:false,reason:'storage-failed'};}
  return {ok:true,root:proposal.root};
}


// MOB-03A: a dormant snapshot is not a second simulated actor. Store only
// owner-specific durable records. Shared history remains in its native stores.
const ARCHIVE_ROWS=Object.freeze({
  careerContract:['careerSystem','byResident'],
  careerHistory:['careerSystem','endedContracts'],
  careerLeave:['careerSystem','portableLeave'],
  careerIncidents:['careerSystem','incidentHistory'],
  careerGoals:['careerSystem','professionalGoals','byResident'],
  aspiration:['lifeAspirations','byResident'],
  biography:['lifeBiography','byResident'],
  inventory:['inventory'],
  gardenRoutine:['gardenRoutine','byResident'],
  gardenMilestones:['gardenMilestones','byResident'],
  artMarket:['artMarket','byResident'],
  recurringTasks:['recurringTasks','byResident']
});
const ARCHIVE_ROWS_V2=Object.freeze({...ARCHIVE_ROWS,poolRoutine:['poolAutoRoutine','byResident']});
const ARCHIVE_ROWS_V3=Object.freeze({...ARCHIVE_ROWS_V2,
  recruitmentApplication:['recruitmentSystem','byResident'],
  recruitmentHistory:['recruitmentSystem','history'],
  recruitmentCooldowns:['recruitmentSystem','cooldowns']});
const archiveRows=schema=>schema===3?ARCHIVE_ROWS_V3:schema===2?ARCHIVE_ROWS_V2:ARCHIVE_ROWS;
export const dormantOwnerPaths=schema=>Object.freeze(Object.values(archiveRows(schema)).map(p=>Object.freeze([...p])));
/** The archive row map is canonical for both directions of transfer. */
export const dormantOwnerEntries=schema=>Object.freeze(Object.entries(archiveRows(schema)).map(([key,path])=>Object.freeze([key,Object.freeze([...path])])));
const exactKeys=(v,ks)=>isRecord(v)&&Object.keys(v).length===ks.length&&ks.every(k=>own(v,k));
const copyJson=v=>JSON.parse(JSON.stringify(v));
function ownerRow(root,path,id){
  const map=path.reduce((v,k)=>v?.[k],root);
  return map&&own(map,id)?copyJson(map[id]):null;
}
export function restoreDormantLife(raw,profile){
  if(!exactKeys(raw,['schema','evictedAt','actor','membership','rows'])||![1,2,3].includes(raw.schema)||
    !Number.isFinite(raw.evictedAt)||raw.evictedAt<0||raw.evictedAt>10000000||
    !profile||!EXTRA_ID.test(profile.id)||!exactKeys(raw.rows,Object.keys(archiveRows(raw.schema))))
    invalid('dormant life schema');
  assertJson(raw);
  validateResident(profile.id,{id:profile.id,identity:profile.identity,appearance:profile.appearance,actor:raw.actor});
  if(!validPersonality(raw.actor.personality)||JSON.stringify(raw.actor.personality)!==JSON.stringify(profile.personality)||
    raw.actor.minutes>raw.evictedAt||raw.actor.action!==null||raw.actor.activitySession!=null)
    invalid('dormant actor identity or live action');
  try{createResidentMembership(['alex','mira',profile.id],{alex:raw.membership,mira:raw.membership,[profile.id]:raw.membership},[]);}catch{invalid('dormant membership');}
  const rows=raw.rows;
  if(raw.schema>=2&&rows.poolRoutine!==null){
    const p=rows.poolRoutine;
    if(!exactKeys(p,['lastSlot','lastStart','count'])||!Number.isSafeInteger(p.lastSlot)||p.lastSlot< -1||
      p.lastSlot>Math.floor(raw.evictedAt/180)||(p.lastStart!==null&&(!Number.isFinite(p.lastStart)||p.lastStart<0||p.lastStart>raw.evictedAt))||
      !Number.isSafeInteger(p.count)||p.count<0||p.count>1)invalid('dormant pool routine');
  }
  if(!exactKeys(raw.membership,['familyId','dwellingId'])||!isRecord(rows.aspiration)||rows.aspiration.definitionId!==profile.aspirationId||
    (rows.careerContract!==null&&(!isRecord(rows.careerContract)||rows.careerContract.residentId!==profile.id||
     rows.careerContract.currentShift!=null))||
    (rows.careerLeave!==null&&(!Number.isSafeInteger(rows.careerLeave)||rows.careerLeave<0||rows.careerLeave>64))||
    ['careerHistory','careerIncidents','inventory'].some(k=>rows[k]!==null&&!Array.isArray(rows[k]))||
    ['careerGoals','biography','gardenRoutine','gardenMilestones','artMarket','recurringTasks'].some(k=>rows[k]!==null&&!isRecord(rows[k]))||
    rows.artMarket?.active!=null)
    invalid('dormant owner records');
  if(raw.schema===3&&!validArchivedRecruitment(rows,profile.id,raw.evictedAt))invalid('dormant recruitment records');
  return copyJson(raw);
}
/** Capture a quiescent resident without mutating any root field. Runtime
 * eviction must first settle/cancel actions and release live references.
 * This intentionally does NOT perform eviction or re-admission. */
export function captureDormantLife(root,id){
  if(root?.version!==1||!EXTRA_ID.test(id)||!own(root.population?.residentsById||{},id))
    invalid('dormant source resident');
  const entry=root.population.residentsById[id],actor=entry.actor,rows=Object.fromEntries(
    Object.entries(ARCHIVE_ROWS_V3).map(([k,path])=>[k,ownerRow(root,path,id)]));
  const profile={id,identity:copyJson(entry.identity),personality:copyJson(actor.personality),
    appearance:copyJson(entry.appearance),aspirationId:rows.aspiration?.definitionId};
  return {...profile,lifeArchive:restoreDormantLife({schema:3,evictedAt:root.minutes,
    actor:copyJson(actor),membership:copyJson(root.population.linksByResident[id]),rows},profile)};
}

/** Optional root-v1 extension: explicit kinship edges not wholly owned by
 * the admitted population. Edges have exactly one owner; only validated
 * former residents (not drafts or graph-only IDs) may be dormant endpoints.
 * Residence remains absent; the historical family ID is not occupancy.
 */
export function restoreDormantKinship(raw,population,library,deleted=null,explicitMembership=null){
 if(!isRecord(raw)||!exactKeys(raw,['schema','edges'])||raw.schema!==1||
   !Array.isArray(raw.edges)||!raw.edges.length||raw.edges.length>2048)
   invalid('dormant kinship schema');
 const membership=explicitMembership??createResidentMembership(['alex','mira',...Object.keys(population?.residentsById||{})],population?.linksByResident??{},population?.kinship??[]);
 const active=membership.ids;
 const activeSet=new Set(active),links={...membership.linksByResident};
 const dormant=new Set();
 for(const [id,p] of Object.entries(library?.profilesById||{}))if(p.lifeArchive){
  dormant.add(id);links[id]={familyId:p.lifeArchive.membership.familyId,dwellingId:null};
 }
 for(const [id,p] of Object.entries(deleted?.byId||{}))if(p.hasLived){
  dormant.add(id);links[id]={familyId:p.familyId,dwellingId:null};
 }
 for(const edge of raw.edges){
  if(!exactKeys(edge,['fromId','toId','type'])||
    !(dormant.has(edge.fromId)||dormant.has(edge.toId))||
    ![edge.fromId,edge.toId].every(id=>activeSet.has(id)||dormant.has(id)))
    invalid('dormant kinship endpoint');
 }
 // Validate the union, including cross-partition ancestor cycles.
 try{createPopulationMembership([...active,...dormant],links,[...membership.kinship,...raw.edges]);}
 catch(e){invalid('dormant kinship: '+e.message);}
 return {schema:1,edges:raw.edges.map(e=>({fromId:e.fromId,toId:e.toId,type:e.type}))};
}
export function residenceKinshipEdges(root){
 return [...(isIndependentSoloHousehold(root)?residentMembership(root).kinship:root.population?.kinship??[]),...(root.dormantKinship?.edges??[])];
}
/** Detached lifecycle command only; repartition without creating or removing
 * a relation. Loader then validates the complete graph against identities. */
export function partitionResidenceKinship(root,edges){
 const active=new Set(['alex','mira',...Object.keys(root.population?.residentsById||{})]),live=[],dormant=[];
 for(const e of edges)(active.has(e.fromId)&&active.has(e.toId)?live:dormant).push(e);
 root.population.kinship=live;
 if(dormant.length)root.dormantKinship={schema:1,edges:dormant};
 else delete root.dormantKinship;
}
