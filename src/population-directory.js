/** Immutable read projection only. Does not own actors, save data or simulation.
 * The current root-v1 adapter is intentionally separate from future world sources.
 */
import {validPersonId} from './social-graph.js';
import {traitLabels,interestLabels} from './trait-catalog.js';
import {ASPIRATIONS} from './life-aspirations.js';
import {BIOGRAPHY_DEFINITIONS} from './life-biography.js';
import {careerRankForContract} from './career-specializations.js';
import {savedResidentActor,qualifiedOffsiteResidence} from './resident-registry.js';
import {createPopulationMembership} from './resident-membership.js';
import {savedPopulationMembership,restoreDormantKinship} from './resident-population.js';
import {characterDirectory,restoreCharacterLibrary,restoreDeletedCharacters} from './character-library.js';
import {isIndependentSoloHousehold,residentMembership,residentStorageIdentity,independentResidentSerial,currentResidenceId} from './resident-registry.js';
import {residentIdsForSimulation} from './resident-activity-runtime.js';
import {RESIDENT_NAMES} from './household.js';

const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const link=v=>v===null||(typeof v==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(v));
const name=(v,empty=false)=>typeof v==='string'&&(empty||v.length>0)&&v.length<=40&&v===v.trim()&&!/[\u0000-\u001f\u007f<>]/.test(v);
const origins=new Set(['legacy','created','world','unknown']);
const sources=new Set(['legacy','population','library','world','deleted']);
const invalid=reason=>{throw new TypeError('Population directory: '+reason);};

/** Accept ONLY explicit canonical identity descriptors, not social graph records.
 * Per-dwelling occupancy is independent of total known identities. Future
 * sources must pass the same contract; this does not implement their persistence.
 */
export function indexPopulationIdentities(rows,{activeDwellingId,referenceIds=[],kinship=[]}={}){
 if(!Array.isArray(rows)||!link(activeDwellingId)||activeDwellingId===null||!Array.isArray(referenceIds))invalid('inputs');
 const index=new Map();
 for(const r of rows){
  if(!record(r)||!validPersonId(r.id)||index.has(r.id)||!name(r.firstName)||!name(r.lastName,true)||
    !origins.has(r.origin)||!sources.has(r.source)||!link(r.familyId)||!link(r.dwellingId)||typeof r.hasLived!=='boolean')invalid('identity or duplicate owner');
  if(r.dwellingId!==null&&!r.hasLived)invalid('residence without admission');
  if(r.source==='deleted'&&(r.dwellingId!==null||!Number.isFinite(r.deletedAt)||r.deletedAt<0))invalid('deleted identity');
  const status=r.source==='deleted'?'deleted':r.dwellingId!==null?(r.dwellingId===activeDwellingId?'resident':'neighbor'):(r.hasLived?'unhoused':'unassigned');
  const item=Object.freeze({id:r.id,firstName:r.firstName,lastName:r.lastName,
    displayName:[r.firstName,r.lastName].filter(Boolean).join(' '),
    origin:r.origin,source:r.source,familyId:r.familyId,dwellingId:r.dwellingId,hasLived:r.hasLived,status,...(status==='deleted'?{deletedAt:r.deletedAt}:{})});
  index.set(item.id,item);
 }
 const membership=createPopulationMembership([...index.keys()],Object.fromEntries([...index.values()].map(item=>[item.id,{familyId:item.familyId,dwellingId:item.dwellingId}])),kinship);
 const refs=new Set();for(const id of referenceIds){if(!validPersonId(id))invalid('invalid historical reference');if(!index.has(id))refs.add(id);}
 const all=Object.freeze([...index.values()]),ids=Object.freeze([...index.keys()]);
 return Object.freeze({ids,activeDwellingId,referenceOnlyIds:Object.freeze([...refs]),
  get:id=>index.get(id)??null,
  list:()=>all,
  getDwellingResidents:membership.getDwellingResidents,
  getFamilyResidents:membership.getFamilyResidents,
  kinship:membership.kinship,kinshipBetween:membership.kinshipBetween});
}

/** Current loaded root-v1 sources only. Does not create neighbors/NPCs,
 * archive life or mutate storage. Raw missing legacy actors need the existing
 * restore boundary; universal households are a separate migration.
 */
export function createPopulationDirectory(root){
 if(isIndependentSoloHousehold(root))return independentDirectory(root);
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
  // Archived membership is historical: retain family, never restore old occupancy by reading.
  const former=p.lifeArchive?.membership;
  rows.push({id,firstName:p.identity.firstName,lastName:p.identity.lastName,
   origin:former?'unknown':'created',source:'library',familyId:former?.familyId??null,dwellingId:null,hasLived:Boolean(former)});
 }
 const deleted=Object.hasOwn(root,'deletedCharacters')?restoreDeletedCharacters(root.deletedCharacters,root.population,root.characterLibrary,root.minutes):null;
 for(const p of Object.values(deleted?.byId||{}))rows.push({id:p.id,firstName:p.identity.firstName,lastName:p.identity.lastName,origin:p.hasLived?'unknown':'created',source:'deleted',familyId:p.familyId,dwellingId:null,hasLived:p.hasLived,deletedAt:p.deletedAt});
 const dormant=Object.hasOwn(root,'dormantKinship')?restoreDormantKinship(root.dormantKinship,root.population,root.characterLibrary,deleted).edges:[];
 const result=indexPopulationIdentities(rows,{activeDwellingId,referenceIds:root.socialGraph?.persons??[],kinship:[...membership.kinship,...dormant]});
 const active=result.getDwellingResidents(activeDwellingId);
 const simulated=residentIdsForSimulation(root);
 if(active.length!==simulated.length||simulated.some(id=>!active.includes(id)))invalid('legacy active membership mismatch');
 return result;
}

/** Same directory contract over actual independent owners. The old library
 * validators receive only their collision/serial view, never fabricated
 * actor slots. Remote and unhoused actors remain known but not simulated. */
function independentDirectory(root){
 const membership=residentMembership(root),activeDwellingId=currentResidenceId(root),rows=[];
 const ownerView={nextResidentSerial:independentResidentSerial(root),residentsById:root.people};
 const library=Object.hasOwn(root,'characterLibrary')?restoreCharacterLibrary(root.characterLibrary,ownerView):null;
 if(library&&library.nextResidentSerial!==ownerView.nextResidentSerial)invalid('independent serial mismatch');
 for(const id of membership.ids){
  const identity=residentStorageIdentity(root,id),legacy=id==='alex'||id==='mira';
  if(!identity)invalid('missing independent owner');
  rows.push({id,firstName:identity.firstName,lastName:identity.lastName,
   origin:legacy?'legacy':'unknown',source:legacy?'legacy':'population',
   familyId:membership.getFamilyId(id),dwellingId:membership.getDwellingId(id),hasLived:true});
 }
 for(const p of Object.values(library?.profilesById||{})){
  const former=p.lifeArchive?.membership;
  rows.push({id:p.id,firstName:p.identity.firstName,lastName:p.identity.lastName,
   origin:former?'unknown':'created',source:'library',familyId:former?.familyId??null,dwellingId:null,hasLived:Boolean(former)});
 }
 const deleted=Object.hasOwn(root,'deletedCharacters')?restoreDeletedCharacters(root.deletedCharacters,ownerView,library,root.minutes):null;
 for(const p of Object.values(deleted?.byId||{}))rows.push({id:p.id,firstName:p.identity.firstName,lastName:p.identity.lastName,origin:p.hasLived?'unknown':'created',source:'deleted',familyId:p.familyId,dwellingId:null,hasLived:p.hasLived,deletedAt:p.deletedAt});
 const dormant=Object.hasOwn(root,'dormantKinship')?restoreDormantKinship(root.dormantKinship,null,library,deleted,membership).edges:[];
 const result=indexPopulationIdentities(rows,{activeDwellingId,referenceIds:root.socialGraph?.persons??[],kinship:[...membership.kinship,...dormant]});
 const local=result.getDwellingResidents(activeDwellingId),simulated=residentIdsForSimulation(root);
 if(local.length!==simulated.length||simulated.some(id=>!local.includes(id)))invalid('independent active membership mismatch');
 return result;
}

/** On-demand scalar read projection of the SAME saved identity. No actor
 * ownership, live tick, receipt, GLB, or guessed NPC from a reference ID.
 * Archived and inactive owners use their real stored personal data. Deleted
 * identities expose historical relations only, never resurrect personal data. */
export function readPopulationProfile(root,id){
 const directory=createPopulationDirectory(root),entry=directory.get(id);
 if(!entry)return null;
 const archived=root.characterLibrary?.profilesById?.[id];
 const archive=archived?.lifeArchive,actor=savedResidentActor(root,id)??archive?.actor;
 const personality=actor?.personality??archived?.personality;
 const aspiration=root.lifeAspirations?.byResident?.[id]??archive?.rows.aspiration;
 const goal=aspiration?.definitionId??archived?.aspirationId;
 const career=root.careerSystem?.byResident?.[id]??archive?.rows.careerContract;
 const rank=careerRankForContract(career);
 const personalFacts=root.lifeBiography?.byResident?.[id]??archive?.rows.biography;
 const biography=Object.freeze(Object.entries(personalFacts||{}).filter(([key,f])=>key!=='home'&&Object.hasOwn(BIOGRAPHY_DEFINITIONS,key)&&typeof f?.date==='string'&&Number.isFinite(f.at))
   .map(([key,f])=>Object.freeze({key,title:BIOGRAPHY_DEFINITIONS[key],date:f.date,at:f.at}))
   .sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key)));
 const family=Object.freeze(directory.getFamilyResidents(entry.familyId).filter(who=>who!==id).map(who=>Object.freeze({id:who,name:directory.get(who).displayName,status:directory.get(who).status,kinship:directory.kinshipBetween(id,who)})));
 const related=new Map();
 for(const edge of directory.kinship){
  const who=edge.fromId===id?edge.toId:edge.toId===id?edge.fromId:null;
  if(who)related.set(who,{kinship:directory.kinshipBetween(id,who)});
 }
 for(const pair of Object.values(root.socialGraph?.pairs||{})){
  if(!pair.ids?.includes(id))continue;
  const who=pair.ids.find(x=>x!==id);
  if(!directory.get(who))continue;
  const v=pair.views?.[id],r=related.get(who)||{};
  related.set(who,{...r,friendship:Number.isFinite(v?.friendship)?v.friendship:null,trust:Number.isFinite(v?.trust)?v.trust:null,tension:Number.isFinite(v?.tension)?v.tension:null});
 }
 const relations=Object.freeze([...related].map(([who,row])=>Object.freeze({id:who,name:directory.get(who).displayName,status:directory.get(who).status,kinship:row.kinship??null,
   friendship:row.friendship??null,trust:row.trust??null,tension:row.tension??null})).sort((a,b)=>a.name.localeCompare(b.name,'ru')));
 const background=entry.status==='neighbor'&&qualifiedOffsiteResidence(root,id);
 return Object.freeze({entry,mode:entry.status==='resident'?'active':entry.status==='deleted'?'history':background?'background':'suspended',
  ...(background?{lastPersonalUpdate:actor.minutes,mood:actor.mind?.mood?.label??null}:{}),
  traits:Object.freeze(traitLabels(personality)),likes:Object.freeze(interestLabels(personality,'likes')),dislikes:Object.freeze(interestLabels(personality,'dislikes')),
  aspiration:typeof goal==='string'&&Object.hasOwn(ASPIRATIONS,goal)?ASPIRATIONS[goal].title:null,career:rank?.title??null,
  biography,family,relations});
}
