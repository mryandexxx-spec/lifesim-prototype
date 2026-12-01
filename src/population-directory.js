/** Immutable read projection only. Does not own actors, save data or simulation.
 * The current root-v1 adapter is intentionally separate from future world sources.
 */
import {validPersonId} from './social-graph.js';
import {MAX_HOUSE_RESIDENTS} from './resident-registry.js';
import {savedPopulationMembership} from './resident-population.js';
import {characterDirectory} from './character-library.js';
import {residentIdsForSimulation} from './resident-activity-runtime.js';
import {RESIDENT_NAMES} from './household.js';

const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const link=v=>v===null||(typeof v==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(v));
const name=(v,empty=false)=>typeof v==='string'&&(empty||v.length>0)&&v.length<=40&&v===v.trim()&&!/[\u0000-\u001f\u007f<>]/.test(v);
const origins=new Set(['legacy','created','world','unknown']);
const sources=new Set(['legacy','population','library','world']);
const empty=Object.freeze([]);
const invalid=reason=>{throw new TypeError('Population directory: '+reason);};

/** Accept ONLY explicit canonical identity descriptors, not social graph records.
 * Per-dwelling occupancy is independent of total known identities. Future
 * sources must pass the same contract; this does not implement their persistence.
 */
export function indexPopulationIdentities(rows,{activeDwellingId,referenceIds=[]}={}){
 if(!Array.isArray(rows)||!link(activeDwellingId)||activeDwellingId===null||!Array.isArray(referenceIds))invalid('inputs');
 const index=new Map(),dwellings=new Map(),families=new Map();
 for(const r of rows){
  if(!record(r)||!validPersonId(r.id)||index.has(r.id)||!name(r.firstName)||!name(r.lastName,true)||
    !origins.has(r.origin)||!sources.has(r.source)||!link(r.familyId)||!link(r.dwellingId)||typeof r.hasLived!=='boolean')invalid('identity or duplicate owner');
  if(r.dwellingId!==null&&!r.hasLived)invalid('residence without admission');
  const status=r.dwellingId!==null?(r.dwellingId===activeDwellingId?'resident':'neighbor'):(r.hasLived?'unhoused':'unassigned');
  const item=Object.freeze({id:r.id,firstName:r.firstName,lastName:r.lastName,
    displayName:[r.firstName,r.lastName].filter(Boolean).join(' '),
    origin:r.origin,source:r.source,familyId:r.familyId,dwellingId:r.dwellingId,hasLived:r.hasLived,status});
  index.set(item.id,item);
  if(item.dwellingId!==null){
   const members=dwellings.get(item.dwellingId)||[];
   members.push(item.id);if(members.length>MAX_HOUSE_RESIDENTS)invalid('dwelling capacity');dwellings.set(item.dwellingId,members);
  }
  if(item.familyId!==null){const members=families.get(item.familyId)||[];members.push(item.id);families.set(item.familyId,members);}
 }
 for(const ids of [...dwellings.values(),...families.values()])Object.freeze(ids);
 const refs=new Set();for(const id of referenceIds){if(!validPersonId(id))invalid('invalid historical reference');if(!index.has(id))refs.add(id);}
 const all=Object.freeze([...index.values()]),ids=Object.freeze([...index.keys()]);
 return Object.freeze({ids,activeDwellingId,referenceOnlyIds:Object.freeze([...refs]),
  get:id=>index.get(id)??null,
  list:()=>all,
  getDwellingResidents:id=>dwellings.get(id)??empty,
  getFamilyResidents:id=>families.get(id)??empty});
}

/** Current loaded root-v1 sources only. Does not create neighbors/NPCs,
 * archive life or mutate storage. Raw missing legacy actors need the existing
 * restore boundary; universal households are a separate migration.
 */
export function createPopulationDirectory(root){
 if(!record(root)||root.version!==1||!record(root.otherSim)||root.otherSim.version!==1)invalid('requires loaded household');
 const membership=savedPopulationMembership(root),directory=characterDirectory(root);
 const activeDwellingId=membership.getDwellingId('alex'),rows=[];
 for(const id of directory.ids){
  if(id==='alex'||id==='mira'){
   rows.push({id,firstName:RESIDENT_NAMES[id],lastName:'',origin:'legacy',source:'legacy',
    familyId:membership.getFamilyId(id),dwellingId:membership.getDwellingId(id),hasLived:true});
   continue;
  }
  const saved=root.population?.residentsById;
  if(Object.hasOwn(saved||{},id)){
   const r=saved[id];rows.push({id,firstName:r.identity.firstName,lastName:r.identity.lastName,
    origin:'unknown',source:'population',familyId:membership.getFamilyId(id),dwellingId:membership.getDwellingId(id),hasLived:true});
   continue;
  }
  const p=directory.getUnassignedProfile(id);if(!p)invalid('missing source');
  // Schema1/2 have no former-residence state; archive restoration is R3.
  rows.push({id,firstName:p.identity.firstName,lastName:p.identity.lastName,
   origin:'created',source:'library',familyId:null,dwellingId:null,hasLived:false});
 }
 const result=indexPopulationIdentities(rows,{activeDwellingId,referenceIds:root.socialGraph?.persons??[]});
 const active=result.getDwellingResidents(activeDwellingId);
 const simulated=residentIdsForSimulation(root);
 if(active.length!==simulated.length||simulated.some(id=>!active.includes(id)))invalid('legacy active membership mismatch');
 return result;
}
