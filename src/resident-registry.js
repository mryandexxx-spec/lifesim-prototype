/**
 * CAS-01.1 foundational resident-addressing seam. Existing Alex/Mira live in
 * the exact original root/otherSim v1 locations. This module deliberately does
 * NOT make provisional actors playable, saved, ticked or rendered: that belongs
 * to later CAS-01 stages with explicit migration and resource reservations.
 */
import {validPersonId} from './social-graph.js';
import {spatialContext,bindSpatialContext} from './city/spatial-context.js';
import {spatialHomeLotId,positionInSpatialPlace} from './city/spatial.js';
import {createResidentMembership,createPopulationMembership,MAX_HOUSE_RESIDENTS,DEFAULT_DWELLING_ID,DEFAULT_FAMILY_ID} from './resident-membership.js';

export const LEGACY_RESIDENT_IDS=Object.freeze(['alex','mira']);
export {MAX_HOUSE_RESIDENTS};
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
/** In-memory qualification format; never a persisted household. */
export const INDEPENDENT_SOLO_KIND='independent-solo-household-candidate';
const independentRoots=new WeakSet();
const independentMetadata=new WeakMap(),integratedRoots=new WeakSet();
export const isIndependentIntegratedHousehold=root=>isIndependentSoloHousehold(root)&&integratedRoots.has(root);
export function markIndependentIntegratedHousehold(root){
 if(!isIndependentSoloHousehold(root))throw new TypeError('Expected independent household');
 integratedRoots.add(root);
}
export const isIndependentSoloHousehold=root=>isRecord(root)&&independentRoots.has(root);
const isCandidateFormat=root=>root?.kind===INDEPENDENT_SOLO_KIND||root?.kind===DETACHED_HOUSEHOLD_KIND;

/** No fallback: unrecognized IDs are not aliases for Alex. */
export function strictLegacyActor(root,id){
  if(!isRecord(root)||isCandidateFormat(root))return null;
  if(id==='alex')return root;
  if(id==='mira')return isRecord(root.otherSim)?root.otherSim:null;
  return null;
}

/** Read-only registry projection for current actors and optionally proposed
 * residents in pure tests/planning. Does not mutate/serialize root or extras.
 * Future save/population migration must validate those records separately.
 */
export function createResidentDirectory(root,proposed=[]){
  if(!isRecord(root)||root.version!==1||!Array.isArray(proposed))
    throw new TypeError('Invalid CAS resident directory inputs');
  const entries=new Map([['alex',root]]);
  if(isRecord(root.otherSim)&&root.otherSim.version===1)
    entries.set('mira',root.otherSim);
  if(entries.size+proposed.length>MAX_HOUSE_RESIDENTS)
    throw new RangeError('CAS resident limit is four per dwelling');
  const seenActors=new Set(entries.values());
  for(const item of proposed){
    const id=item?.id,actor=item?.actor;
    if(!validPersonId(id)||!/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/.test(id)||
      !isRecord(actor)||actor.version!==1)
      throw new TypeError('Invalid proposed CAS resident');
    if(entries.has(id)||seenActors.has(actor))
      throw new TypeError('Invalid duplicate CAS resident');
    entries.set(id,actor);
    seenActors.add(actor);
  }
  const ids=Object.freeze([...entries.keys()]);
  const links=Object.fromEntries(proposed.filter(item=>item.familyId!==undefined||
    item.dwellingId!==undefined).map(item=>[item.id,{
      familyId:item.familyId, dwellingId:item.dwellingId
    }]));
  const membership=createResidentMembership(ids,links);
  return Object.freeze({
    ids,membership,
    getActor(id){return entries.get(id)??null;}
  });
}


/** Single addressing adapter for admitted v1 actors. Physical storage slots
 * are an implementation detail; callers must separately check active residence.
 * The current root/otherSim layout is still mandatory until migration of all
 * legacy tick and rendering consumers is qualified.
 */
const EXTRA_ID=/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/;
export function savedResidentActor(root,id){
 if(isIndependentSoloHousehold(root))return Object.hasOwn(root.people,id)?root.people[id].actor:null;
 if(isCandidateFormat(root))return null;
 const legacy=strictLegacyActor(root,id);if(legacy)return legacy;
 if(!EXTRA_ID.test(id)||!Object.hasOwn(root?.population?.residentsById||{},id))return null;
 const entry=root.population.residentsById[id];
 return entry?.id===id&&entry.actor?.version===1?entry.actor:null;
}
export function residentStorageIdentity(root,id){
 if(isIndependentSoloHousehold(root))return Object.hasOwn(root.people,id)?root.people[id].identity:null;
 if(isCandidateFormat(root))return null;
 if(id==='alex'||id==='mira')return savedResidentActor(root,id)?{firstName:id==='alex'?'Алекс':'Мира',lastName:'',lifeStage:'adult'}:null;
 if(!savedResidentActor(root,id))return null;
 return root.population.residentsById[id].identity??null;
}
export function currentResidenceId(root){
 if(isIndependentSoloHousehold(root))return root.activeDwellingId;
 if(isCandidateFormat(root))return null;
 return root?.population?.linksByResident?.alex?.dwellingId??DEFAULT_DWELLING_ID;
}
export function admittedResidentIds(root){
 if(isIndependentSoloHousehold(root))return Object.keys(root.people);
 if(isCandidateFormat(root))return [];
 const extras=Object.keys(root?.population?.residentsById||{}).filter(id=>EXTRA_ID.test(id)&&savedResidentActor(root,id)).sort((a,b)=>Number(a.slice(9))-Number(b.slice(9)));
 // Compatibility transport: these two slots remain active in v1.
 return [...LEGACY_RESIDENT_IDS,...extras];
}
export function activeResidenceIds(root){
 const dwelling=currentResidenceId(root);
 if(isIndependentSoloHousehold(root))return admittedResidentIds(root).filter(id=>root.linksByResident[id].dwellingId===dwelling);
 return admittedResidentIds(root).filter(id=>LEGACY_RESIDENT_IDS.includes(id)||root.population.linksByResident?.[id]?.dwellingId===dwelling);
}
export function activeAdditionalIds(root){return activeResidenceIds(root).filter(id=>!LEGACY_RESIDENT_IDS.includes(id));}


/** Addressing a saved person does not imply active simulation eligibility. */
export function activeResidentActor(root,id){
 return activeResidenceIds(root).includes(id)?savedResidentActor(root,id):null;
}
export function activeResidentEntries(root){
 return activeResidenceIds(root).map(id=>[id,savedResidentActor(root,id)]).filter(([,actor])=>Boolean(actor));
}

/**
 * R4 detached owner-layout candidate.
 *
 * The v1 root is a mixed Alex actor/shared household transport. This explicit
 * partition is lossless for supported loaded v1 records; it is NOT a second
 * persisted save and NOT an executable household. Legacy transport is the
 * sole production save until every simulation/renderer consumer migrates.
 * Unknown keys fail closed: future actor properties must be classified by
 * their owner rather than silently moved into the household or discarded.
 */
export const DETACHED_HOUSEHOLD_KIND='detached-household-candidate';
const CLOCK_FIELDS=Object.freeze(['version','minutes','speed','paused']);
const ACTOR_FIELDS=new Set(['needs','position','action','event','autonomy','personality','mind',
 'skills','createdWorks','activitySession','hobbyHabits','objectOnceLedger','sportsFan','poolFirstSwimAt',
 'workMoodContext','workRecovery']);
const SHARED_FIELDS=new Set(['calendar','careerSystem','recruitmentSystem','relationship','socialGraph',
 'inventory','actionQueues','world','shop','financialHistory','homeMarket','kitchen','gardenRewards',
 'gardenRoutine','gardenMilestones','poolAutoRoutine','householdBills','socialAction','additionalSocial',
 'phoneCalls','notificationHistory','sportsWorld','sportsSharedWatch','artMarket','lifeAspirations',
 'lifeBiography','lifeStories','lifeChains','lifeOpportunities','recurringTasks','familyPlans',
 'characterLibrary','deletedCharacters','dormantKinship']);
const CONTROL_FIELDS=new Set(['otherSim','population','selectedSim']);
const own=(x,k)=>Object.hasOwn(x||{},k);
const copy=x=>JSON.parse(JSON.stringify(x));
const exactKeys=(x,keys)=>isRecord(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const candidateId=id=>typeof id==='string'&&(LEGACY_RESIDENT_IDS.includes(id)||EXTRA_ID.test(id));
const validClock=c=>exactKeys(c,CLOCK_FIELDS)&&c.version===1&&Number.isFinite(c.minutes)&&c.minutes>=0&&c.minutes<=10000000&&Number.isFinite(c.speed)&&c.speed>0&&typeof c.paused==='boolean';
const validName=(x,empty=false)=>typeof x==='string'&&(empty||x.length>0)&&x.length<=40&&x===x.trim()&&!/[\u0000-\u001f\u007f<>]/.test(x);
const invalidOwner=why=>{throw new TypeError('R4 detached household: '+why);};
function actorPart(actor,id,spatial=false){
 if(!isRecord(actor)||actor.version!==1)invalidOwner('actor '+id);
 for(const key of Object.keys(actor))if(!CLOCK_FIELDS.includes(key)&&!ACTOR_FIELDS.has(key)&&!(spatial&&key==='place'))
  invalidOwner('unclassified personal field '+id+'.'+key);
 return Object.fromEntries(Object.entries(actor).filter(([k])=>ACTOR_FIELDS.has(k)||spatial&&k==='place'));
}
function checkPersonal(actor,spatial=false){
 if(!isRecord(actor)||Object.keys(actor).some(k=>!ACTOR_FIELDS.has(k)&&!(spatial&&k==='place'))||
   !isRecord(actor.position)||!Number.isFinite(actor.position.x)||!Number.isFinite(actor.position.z)||
   !isRecord(actor.needs)||!['hunger','energy','hygiene','fun','social','bladder'].every(k=>Number.isFinite(actor.needs[k])&&actor.needs[k]>=0&&actor.needs[k]<=100)||
   !isRecord(actor.autonomy)||typeof actor.autonomy.enabled!=='boolean'||!Number.isFinite(actor.autonomy.nextAt)||
   !isRecord(actor.personality)||!isRecord(actor.mind)||!own(actor,'action'))
  invalidOwner('invalid personal owner');
}
function validateVisual(id,visual){
 if(!isRecord(visual))invalidOwner('visual owner');
 if(visual.kind==='legacy'){
  if(!LEGACY_RESIDENT_IDS.includes(id)||!exactKeys(visual,['kind','assetId'])||visual.assetId!==id)invalidOwner('legacy visual');
 }else if(visual.kind==='cas'){
  if(!EXTRA_ID.test(id)||!exactKeys(visual,['kind','appearance'])||!isRecord(visual.appearance))invalidOwner('CAS visual');
 }else if(visual.kind==='unqualified'){
  if(!EXTRA_ID.test(id)||!exactKeys(visual,['kind']))invalidOwner('unqualified visual');
 }else invalidOwner('unknown visual owner');
}
/** A generic read contract over independent actor owners and explicit homes.
 * It permits any combination of one through four current residents, without
 * requiring Alex, Mira or a positional slot. It does NOT tick or authorize
 * moving anyone; shared owner migration and renderer activation are later gates.
 */
export function createDetachedHouseholdIndex(candidate,spatial=null){
 const extended=Boolean(spatial&&spatialHomeLotId(spatial));
 if(!isRecord(candidate)||candidate.kind!==DETACHED_HOUSEHOLD_KIND||candidate.schema!==(extended?2:1)||
   !validClock(candidate.clock)||typeof candidate.autonomyEnabled!=='boolean'||
   !isRecord(candidate.people)||!isRecord(candidate.shared)||
   Object.keys(candidate.shared).some(k=>!SHARED_FIELDS.has(k)&&!(extended&&k==='travelGroups'))||
   (extended&&!isRecord(candidate.shared.travelGroups))||
   !Number.isSafeInteger(candidate.nextResidentSerial)||candidate.nextResidentSerial<3||candidate.nextResidentSerial>100000000)
  invalidOwner('layout or shared owner');
 const ids=Object.keys(candidate.people),actors=new Set();
 for(const id of ids){
  const row=candidate.people[id];
  if(!candidateId(id)||!exactKeys(row,['id','identity','visual','actor'])||row.id!==id||
    !exactKeys(row.identity,['firstName','lastName','lifeStage'])||!validName(row.identity.firstName)||
    !validName(row.identity.lastName,true)||row.identity.lifeStage!=='adult'||
    (EXTRA_ID.test(id)&&Number(id.slice(9))>=candidate.nextResidentSerial)||actors.has(row.actor))
   invalidOwner('identity or duplicate actor');
  checkPersonal(row.actor,extended);validateVisual(id,row.visual);actors.add(row.actor);
 }
 const membership=createPopulationMembership(ids,candidate.linksByResident,candidate.kinship);
 if(typeof candidate.activeDwellingId!=='string')invalidOwner('active dwelling');
 const active=membership.getDwellingResidents(candidate.activeDwellingId);
 if(active.length<1||active.length>MAX_HOUSE_RESIDENTS||!active.includes(candidate.selectedId))invalidOwner('active selection or occupancy');
 if(extended&&ids.some(id=>active.includes(id)?!positionInSpatialPlace(spatial,candidate.people[id].actor.place,candidate.people[id].actor.position):own(candidate.people[id].actor,'place')))invalidOwner('invalid spatial actor frame');
 return Object.freeze({ids:membership.ids,activeIds:active,activeDwellingId:candidate.activeDwellingId,
  selectedId:candidate.selectedId,membership,
  getActor:id=>own(candidate.people,id)?candidate.people[id].actor:null,
  getIdentity:id=>own(candidate.people,id)?candidate.people[id].identity:null,
  isActive:id=>active.includes(id)});
}
/** Partition a genuine loaded save without normalization, defaulting or mutation.
 * The migration metadata retains only legacy transport details (presence of
 * optional containers and per-actor clock discrepancies). The canonical
 * shared clock itself is not copied into every personal owner.
 */
export function detachLoadedV1Household(root){
 if(!isRecord(root)||root.version!==1||!isRecord(root.otherSim)||root.otherSim.version!==1)
  invalidOwner('requires loaded v1 household');
 const source=copy(root),clock=Object.fromEntries(CLOCK_FIELDS.map(k=>[k,source[k]]));
 if(!validClock(clock)||typeof source.autonomy?.enabled!=='boolean')invalidOwner('v1 clock');
 const shared={},primary={};
 for(const [k,v] of Object.entries(source)){
  if(CLOCK_FIELDS.includes(k)||CONTROL_FIELDS.has(k))continue;
  if(ACTOR_FIELDS.has(k))primary[k]=v;
  else if(SHARED_FIELDS.has(k))shared[k]=v;
  else invalidOwner('unclassified root field '+k);
 }
 const pop=source.population,ids=admittedResidentIds(source);
 if(pop&&(!exactKeys(pop,['schema','nextResidentSerial','residentsById','linksByResident','kinship'])||pop.schema!==1))
  invalidOwner('v1 population shape');
 if(pop&&Object.keys(pop.residentsById).some(id=>!ids.includes(id)))invalidOwner('unrecognized v1 actor');
 const membership=createResidentMembership(ids,pop?.linksByResident??{},pop?.kinship??[]);
 const people={},overrides={};
 for(const id of ids){
  const row=pop?.residentsById?.[id],actor=savedResidentActor(source,id);
  const personal=id==='alex'?primary:actorPart(actor,id);
  if(row&&Object.keys(row).some(k=>!['id','identity','appearance','actor'].includes(k)))invalidOwner('unclassified resident metadata '+id);
  const identity=residentStorageIdentity(source,id);
  const visual=LEGACY_RESIDENT_IDS.includes(id)?{kind:'legacy',assetId:id}:
    own(row,'appearance')?{kind:'cas',appearance:row.appearance}:{kind:'unqualified'};
  people[id]={id,identity,visual,actor:personal};
  const values={},missing=[];
  for(const key of CLOCK_FIELDS){
   if(!own(actor,key))missing.push(key);
   else if(actor[key]!==clock[key])values[key]=actor[key];
  }
  if(missing.length||Object.keys(values).length)overrides[id]={values,missing};
 }
 const candidate={kind:DETACHED_HOUSEHOLD_KIND,schema:1,clock,autonomyEnabled:source.autonomy.enabled,
  selectedId:source.selectedSim,activeDwellingId:currentResidenceId(source),
  nextResidentSerial:Math.max(pop?.nextResidentSerial??3,source.characterLibrary?.nextResidentSerial??3),
  linksByResident:copy(membership.linksByResident),kinship:copy(membership.kinship),people,shared,
  v1Transport:{populationPresent:own(source,'population'),populationNextSerial:pop?.nextResidentSerial??null,
   explicitLinkIds:Object.keys(pop?.linksByResident||{}),clockOverrides:overrides}};
 createDetachedHouseholdIndex(candidate);
 return candidate;
}
/** Exact inverse ONLY for layouts representable in v1. A universal one- or
 * four-CAS household cannot be coerced into legacy slots. Reject it instead
 * of manufacturing missing demo residents or overwriting another character.
 */
export function reassembleLoadedV1Household(candidate){
 const index=createDetachedHouseholdIndex(candidate),transport=candidate.v1Transport;
 if(!exactKeys(transport,['populationPresent','populationNextSerial','explicitLinkIds','clockOverrides'])||
   typeof transport.populationPresent!=='boolean'||!Array.isArray(transport.explicitLinkIds)||
   !isRecord(transport.clockOverrides)||!index.ids.includes('alex')||!index.ids.includes('mira')||
   index.ids.length>4||index.getActor('alex').autonomy.enabled!==candidate.autonomyEnabled||
   index.activeDwellingId!==index.membership.getDwellingId('alex'))
  invalidOwner('not representable in v1');
 for(const id of LEGACY_RESIDENT_IDS){
  const identity=index.getIdentity(id);
  if(identity.firstName!==(id==='alex'?'Алекс':'Мира')||identity.lastName!=='')invalidOwner('legacy identity not representable in v1');
  if(!transport.explicitLinkIds.includes(id)&&(candidate.linksByResident[id].familyId!==DEFAULT_FAMILY_ID||candidate.linksByResident[id].dwellingId!==DEFAULT_DWELLING_ID))invalidOwner('implicit legacy membership not representable in v1');
 }
 const extras=index.ids.filter(id=>!LEGACY_RESIDENT_IDS.includes(id));
 if(extras.length>2||(!transport.populationPresent&&(extras.length||candidate.kinship.length||transport.explicitLinkIds.length))||
   transport.explicitLinkIds.some(id=>!index.ids.includes(id))||
   new Set(transport.explicitLinkIds).size!==transport.explicitLinkIds.length||
   Object.keys(transport.clockOverrides).some(id=>!index.ids.includes(id)))
  invalidOwner('invalid v1 transport membership');
 const unpack=id=>{
  const actor={...copy(candidate.clock),...copy(index.getActor(id))},override=transport.clockOverrides[id];
  if(override){
   if(!exactKeys(override,['values','missing'])||!isRecord(override.values)||!Array.isArray(override.missing)||
     [...Object.keys(override.values),...override.missing].some(k=>!CLOCK_FIELDS.includes(k))||
     override.missing.some(k=>own(override.values,k))||id==='alex')invalidOwner('invalid v1 clock override');
   Object.assign(actor,copy(override.values));for(const key of override.missing)delete actor[key];
  }
  return actor;
 };
 const root={...unpack('alex'),...copy(candidate.shared),otherSim:unpack('mira'),selectedSim:candidate.selectedId};
 if(transport.populationPresent){
  if(!Number.isSafeInteger(transport.populationNextSerial)||transport.populationNextSerial<3||
    transport.populationNextSerial>candidate.nextResidentSerial||extras.some(id=>Number(id.slice(9))>=transport.populationNextSerial))
   invalidOwner('v1 serial watermark');
  const residentsById=Object.fromEntries(extras.map(id=>{
   const row=candidate.people[id];
   return [id,{id,identity:copy(row.identity),...(row.visual.kind==='cas'?{appearance:copy(row.visual.appearance)}:{}),actor:unpack(id)}];
  }));
  const linksByResident=Object.fromEntries(transport.explicitLinkIds.map(id=>[id,copy(candidate.linksByResident[id])]));
  if(extras.some(id=>!own(linksByResident,id)))invalidOwner('v1 extra membership');
  root.population={schema:1,nextResidentSerial:transport.populationNextSerial,residentsById,linksByResident,kinship:copy(candidate.kinship)};
 }
 return root;
}

/** First executable R4 seam: independent actors, one shared clock, no
 * compatibility actor occupying the root. Only a quiescent, explicitly scoped
 * manual-solo qualification is admitted. No production transport, social,
 * career, economy-clock or full household migration is implied. */
export function createIndependentSoloHousehold(candidate,spatial=null){
 const index=createDetachedHouseholdIndex(candidate,spatial),shared=candidate.shared,q=shared.actionQueues;
 if(candidate.autonomyEnabled||!isRecord(shared.world)||!isRecord(q)||q.schema!==(spatial?2:1)||
    (spatial&&(q.homeLotId!==spatialHomeLotId(spatial)||!exactKeys(shared.travelGroups,['schema','byId'])||shared.travelGroups.schema!==1||!isRecord(shared.travelGroups.byId)||Object.keys(shared.travelGroups.byId).length))||
    !Number.isSafeInteger(q.nextSeq)||q.nextSeq<1||q.nextSeq>1000000000||
    !exactKeys(q.byResident,index.activeIds)||!exactKeys(q.blockedByResident,index.activeIds)||
    [...Object.values(q.byResident),...Object.values(q.blockedByResident)].some(row=>!Array.isArray(row)||row.length)||
    shared.socialAction||shared.additionalSocial||shared.phoneCalls?.active||
    index.activeIds.some(id=>index.getActor(id).action||index.getActor(id).activitySession||
      shared.careerSystem?.byResident?.[id]?.currentShift))
  invalidOwner('solo qualification requires quiescent actors, disabled autonomy and exact empty local queues');
 // A runtime checkpoint may explicitly retain clocks of inactive people.
 // Local actors use the shared clock, while inactive owners must not age.
 const runtimeClocks=candidate.runtimeClockByResident;
 if(runtimeClocks!==undefined&&(!exactKeys(runtimeClocks,index.ids)||
   Object.values(runtimeClocks).some(c=>!validClock(c))))
  invalidOwner('invalid independent personal clock ownership');
 const detached=copy(candidate),{minutes,speed,paused}=detached.clock;
 const people=Object.fromEntries(index.ids.map(id=>{
  const row=detached.people[id];
  const actorClock=!index.isActive(id)&&runtimeClocks?detached.runtimeClockByResident[id]:detached.clock;
  return [id,Object.freeze({...row,identity:Object.freeze(row.identity),
   actor:{...actorClock,...row.actor}})];
 }));
 // Membership is fixed for this qualification; no lifecycle mutation in a
 // runtime witness. The real queue and personal actors remain mutable.
 const links=Object.freeze(Object.fromEntries(index.ids.map(id=>[id,Object.freeze(detached.linksByResident[id])])));
 const root={...detached.shared,kind:INDEPENDENT_SOLO_KIND,minutes,speed,paused,
  autonomy:{enabled:false},selectedSim:index.selectedId,activeDwellingId:index.activeDwellingId,
  people:Object.freeze(people),linksByResident:links};
 independentRoots.add(root);
 if(spatial&&!bindSpatialContext(root,spatial))invalidOwner('invalid spatial context');
 independentMetadata.set(root,{nextResidentSerial:detached.nextResidentSerial,kinship:detached.kinship});
 return root;
}

/** Common residence and visual projections, separate from actor storage slots. */
export function independentResidentSerial(root){
 if(!isIndependentSoloHousehold(root))invalidOwner('requires independent household');
 return independentMetadata.get(root).nextResidentSerial;
}
export function residentMembership(root){
 if(isIndependentSoloHousehold(root))return createPopulationMembership(admittedResidentIds(root),root.linksByResident,independentMetadata.get(root).kinship);
 return createResidentMembership(admittedResidentIds(root),root?.population?.linksByResident??{},root?.population?.kinship??[]);
}
export function residentVisualOwner(root,id){
 if(!savedResidentActor(root,id))return null;
 if(isIndependentSoloHousehold(root))return copy(root.people[id].visual);
 if(LEGACY_RESIDENT_IDS.includes(id))return {kind:'legacy',assetId:id};
 const appearance=root.population?.residentsById?.[id]?.appearance;
 return appearance?{kind:'cas',appearance:copy(appearance)}:{kind:'unqualified'};
}
export function residentCasSceneIds(root){
 return activeResidenceIds(root).filter(id=>!LEGACY_RESIDENT_IDS.includes(id));
}
export function residentCasAppearance(root,id){
 if(isIndependentSoloHousehold(root))return root.people[id]?.visual?.kind==='cas'?root.people[id].visual.appearance:null;
 return root?.population?.residentsById?.[id]?.appearance??null;
}
/** Detached checkpoint only; no storage key change or loader activation.
 * Personal clock discrepancies are preserved explicitly for remote owners.
 * Reject unclassified top-level or personal owner data rather than losing it. */
export function snapshotIndependentHousehold(root){
 if(!isIndependentSoloHousehold(root))invalidOwner('requires independent household');
 const meta=independentMetadata.get(root),spatial=spatialContext(root);
 const clock={version:1,minutes:root.minutes,speed:root.speed,paused:root.paused};
 const people={},clockByResident={},shared={};
 for(const [k,v] of Object.entries(root)){
  if(SHARED_FIELDS.has(k)||spatial&&k==='travelGroups')shared[k]=copy(v);
  else if(!['kind','minutes','speed','paused','autonomy','selectedSim','activeDwellingId','people','linksByResident'].includes(k))
   invalidOwner('unclassified independent root field '+k);
 }
 for(const id of admittedResidentIds(root)){
  const row=root.people[id],actor=row.actor;
  people[id]={id,identity:copy(row.identity),visual:copy(row.visual),actor:copy(actorPart(actor,id,Boolean(spatial)))};
  clockByResident[id]=Object.fromEntries(CLOCK_FIELDS.filter(k=>own(actor,k)).map(k=>[k,actor[k]]));
 }
 const checkpoint={kind:DETACHED_HOUSEHOLD_KIND,schema:spatial?2:1,clock,autonomyEnabled:root.autonomy.enabled,
  selectedId:root.selectedSim,activeDwellingId:root.activeDwellingId,nextResidentSerial:meta.nextResidentSerial,
  linksByResident:copy(root.linksByResident),kinship:copy(meta.kinship),people,shared,runtimeClockByResident:clockByResident};
 createDetachedHouseholdIndex(checkpoint,spatial);return checkpoint;
}
