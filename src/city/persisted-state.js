/**
 * Canonical city save partition for the current single-house native adapter.
 * This module is a codec, not a writer or a second simulation. The native
 * checkpoint reader remains the authority for executable gameplay state.
 */
import {BUILD_LOT,BUILD_STEP} from '../construction.js';
import {restoreFinancialHistory} from '../finance-ledger.js';
import {snapshotIndependentHousehold,isIndependentIntegratedHousehold} from '../resident-registry.js';
import {restoreIndependentCheckpointBytes,validateCompactOwnerCheckpointBytes,takeVerifiedCompactCareOutput,prepareIndependentCheckpointMigration,takeIndependentCheckpointEncodingProof,upgradeIndependentCheckpointForTravel} from '../independent-migration-stage.js';
import {spatialCatalogSnapshot,spatialHomeLotId} from './spatial.js';
import {spatialContext} from './spatial-context.js';
import {createCityCatalog,catalogSnapshot,getDistrict,getLot,resolveLegacyLot} from './catalog.js';
import {createPopulationDirectory} from '../population-directory.js';
import {createOwnedEffect,readOwnedEffect,sameOwnedDestination} from './effect-address.js';

const KIND='lifesim-city-save';
const NATIVE_LIMIT=8_000_000;
const BOUND_LIMIT=16_001_024;
const CITY_LIMIT=32_000_000;
const CATALOG_LIMIT=1_000_000;
const GENERATION_LIMIT=1_000_000_000;
const SHARED_FIELDS=Object.freeze([
  'calendar','careerSystem','recruitmentSystem','relationship','socialGraph',
  'inventory','actionQueues','world','shop','financialHistory','homeMarket',
  'kitchen','gardenRewards','gardenRoutine','gardenMilestones','poolAutoRoutine',
  'householdBills','socialAction','additionalSocial','phoneCalls',
  'notificationHistory','sportsWorld','sportsSharedWatch','artMarket',
  'lifeAspirations','lifeBiography','lifeStories','lifeChains','lifeOpportunities',
  'recurringTasks','familyPlans','characterLibrary','deletedCharacters','dormantKinship'
]);
const ACTOR_FIELDS=Object.freeze([
  'needs','position','action','event','autonomy','personality','mind','skills',
  'createdWorks','activitySession','hobbyHabits','objectOnceLedger','sportsFan',
  'poolFirstSwimAt','workMoodContext','workRecovery'
]);
const PERSON_TABLES=Object.freeze([
  'careerContract','careerHistory','careerLeave','careerIncidents','careerGoals',
  'recruitmentApplication','recruitmentHistory','recruitmentCooldowns','inventory',
  'gardenRewards','gardenRoutine','gardenMilestones','poolRoutine','artMarket',
  'aspiration','biography','recurringTasks','actionQueue','blockedQueue'
]);
const STATE_KEYS=Object.freeze([
  'schema','nativeFields','clock','control','registry','people','personRows',
  'households','dwellings','lots','systems','histories'
]);
const LAYOUT_KEYS=Object.freeze([
  'kind','schema','clock','autonomyEnabled','selectedId','activeDwellingId',
  'nextResidentSerial','linksByResident','kinship','people','shared','runtimeClockByResident'
]);
const HOUSE_KEYS=Object.freeze([
  'calendar','storedFurnitureById','shop','financialHistory','homeMarket','kitchen',
  'gardenRoutine','poolAutoRoutine','householdBills','phoneCalls','notificationHistory',
  'biography','familyPlans'
]);
const SYSTEM_KEYS=Object.freeze([
  'calendar','career','recruitment','socialGraph','actionQueues','sportsWorld','artMarket'
]);
const HISTORY_KEYS=Object.freeze([
  'legacyRelationship','legacyGardenNulls','sportsWatch','lifeStories','lifeChains','lifeOpportunities'
]);
const SESSION_KEYS=Object.freeze([
  'socialAction','additionalSocial','sportsWatch','familyMealTracks'
]);
const own=(o,k)=>Object.hasOwn(o,k);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
  [Object.prototype,null].includes(Object.getPrototypeOf(v));
const fail=reason=>Object.freeze({ok:false,reason});
const success=value=>Object.freeze({ok:true,...value});
const bindingData=new WeakMap();
const intakeData=new WeakMap();
// Only successfully validated, privately captured frozen recovery records
// may reuse their exact origin source. Never cache caller-owned records.
const verifiedRecoverySources=new WeakMap();
const ownerId=v=>typeof v==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(v);
const dwellingId=v=>typeof v==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(v);
const residentId=v=>typeof v==='string'&&/^(?:alex|mira|resident_(?:[3-9]|[1-9][0-9]{1,7}))$/.test(v);
function requireValue(condition,reason){if(!condition)throw new Error(reason);}
function guarded(work){
  try{return work();}
  catch(e){return fail(e?.message==='invalid-owned-effect'?'city-invalid-owned-effect':
    typeof e?.message==='string'&&/^(?:city-|checkpoint-)/.test(e.message)?e.message:'city-unqualified');}
}
function exact(value,keys){
  return record(value)&&Object.keys(value).length===keys.length&&keys.every(k=>own(value,k));
}
function closed(value,allowed,required=[],label='shape'){
  requireValue(record(value)&&Object.keys(value).every(k=>allowed.includes(k))&&required.every(k=>own(value,k)),'city-'+label);
}
function equal(a,b){
  if(a===b)return true;
  if(Array.isArray(a)||Array.isArray(b))
    return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
  return record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&
    Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k]));
}
function jsonTree(value,depth=0,budget={nodes:0},stack=new Set()){
  requireValue(++budget.nodes<=500_000&&depth<=40,'city-json-bounds');
  if(value===null||typeof value==='boolean')return;
  if(typeof value==='number'){requireValue(Number.isFinite(value),'city-nonfinite');return;}
  if(typeof value==='string'){requireValue(value.length<=100_000,'city-string-bounds');return;}
  requireValue(typeof value==='object'&&!stack.has(value),'city-non-json');
  requireValue(Array.isArray(value)?Object.getPrototypeOf(value)===Array.prototype:record(value),'city-nonplain');
  stack.add(value);
  const keys=Object.keys(value);
  if(Array.isArray(value))requireValue(keys.length===value.length&&keys.every((k,i)=>k===String(i)),'city-array');
  for(const key of keys){
    requireValue(key.length<=300&&!['__proto__','constructor','prototype'].includes(key),'city-property');
    jsonTree(value[key],depth+1,budget,stack);
  }
  stack.delete(value);
}
function copy(value){return JSON.parse(JSON.stringify(value));}
function freeze(value){
  if(value!==null&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const child of Object.values(value))freeze(child);
    Object.freeze(value);
  }
  return value;
}
function encoded(value,limit,reason){
  const bytes=JSON.stringify(value);
  requireValue(typeof bytes==='string'&&bytes.length<=limit,reason);
  return bytes;
}
function pick(value,keys){
  const result={};
  for(const key of keys)if(own(value,key))result[key]=value[key];
  return result;
}
function omit(value,keys){
  const result={};
  for(const key of Object.keys(value))if(!keys.includes(key))result[key]=value[key];
  return result;
}
function readBinding(binding){
  const data=bindingData.get(binding);
  requireValue(Boolean(data),'city-unbranded-binding');
  return data;
}
/** The selected catalog and mapping come from the trusted game configuration.
 * Persisted catalog bytes never select their own destination. */
export function createCityBinding(catalog,mapping,spatial=null){
  return guarded(()=>{
    const snapshot=catalogSnapshot(catalog);
    requireValue(snapshot.ok,'city-catalog');
    jsonTree(snapshot.value);
    encoded(snapshot.value,CATALOG_LIMIT,'city-catalog-size');
    const rebuilt=createCityCatalog(snapshot.value);
    requireValue(rebuilt.ok&&equal(catalogSnapshot(rebuilt.catalog).value,snapshot.value),'city-catalog-roundtrip');
    requireValue(exact(mapping,['sourceSchema','householdId','dwellingId','lotId'])||
      exact(mapping,['schema','sourceSchema','householdId','dwellingId','lotId']),'city-mapping-shape');
    requireValue((!own(mapping,'schema')||mapping.schema===1)&&mapping.sourceSchema===1&&
      ownerId(mapping.householdId)&&dwellingId(mapping.dwellingId)&&ownerId(mapping.lotId),'city-mapping');
    const mapped=resolveLegacyLot(catalog,mapping.sourceSchema),lot=mapped.ok?mapped.lot:null;
    requireValue(lot&&lot.id===mapping.lotId&&lot.kind==='residential'&&lot.available&&
      getDistrict(catalog,lot.districtId)?.available&&lot.step===BUILD_STEP&&equal(lot.bounds,BUILD_LOT),'city-native-lot');
    const normalized={schema:1,sourceSchema:1,householdId:mapping.householdId,
      dwellingId:mapping.dwellingId,lotId:mapping.lotId};
    if(spatial){
      const geometryCatalog=spatialCatalogSnapshot(spatial);
      requireValue(geometryCatalog.ok&&equal(geometryCatalog.value,snapshot.value)&&spatialHomeLotId(spatial)===normalized.lotId,'city-spatial-binding');
      jsonTree(spatial);encoded(spatial,CATALOG_LIMIT,'city-spatial-size');
    }
    const binding=freeze({schema:spatial?2:1,catalog:copy(snapshot.value),mapping:normalized,...(spatial?{spatial:copy(spatial)}:{})});
    const owner=freeze({cityId:binding.catalog.cityId,householdId:normalized.householdId,
      dwellingId:normalized.dwellingId,lotId:normalized.lotId});
    bindingData.set(binding,{owner,spatial});
    return success({binding});
  });
}
function strictLayout(layout,binding,careResult=null,diagnostics=null){
  const {spatial,compactTopology}=readBinding(binding);
  jsonTree(layout);
  requireValue(exact(layout,LAYOUT_KEYS)&&layout.schema===binding.schema,'city-native-layout');
  const bytes=encoded({kind:'mob-independent-checkpoint',schema:layout.schema,layout},NATIVE_LIMIT,'city-native-size');
  if(compactTopology){
    const context={topology:compactTopology,address:binding.mapping};
    const proof=careResult===null?null:takeVerifiedCompactCareOutput(careResult,bytes,context);
    const checked=proof??validateCompactOwnerCheckpointBytes(bytes,context);
    requireValue(checked.ok,checked.reason||'city-compact-native-invalid');
    requireValue(equal(layout,checked.layout),'city-native-inverse');
    if(diagnostics)diagnostics.reused=proof!==null;
    return checked;
  }
  const checked=restoreIndependentCheckpointBytes(bytes,{spatial});
  requireValue(checked.ok,checked.reason||'city-native-invalid');
  // Native tick cursors compare canonical row serialization. Preserve values
  // while making every returned city adapter usable before its first tick.
  if(own(checked.root,'financialHistory')){
    const history=restoreFinancialHistory(checked.root.financialHistory);
    requireValue(equal(history,checked.root.financialHistory),'city-finance-native-inverse');
    checked.root.financialHistory=history;
  }
  const restored=snapshotIndependentHousehold(checked.root);
  requireValue(equal(layout,restored),'city-native-inverse');
  return {root:checked.root,layout:restored};
}
function rawRecovery(recovery){
  requireValue(record(recovery),'city-recovery-shape');
  if(exact(recovery,['kind'])&&recovery.kind==='new')
    return {source:null,bound:null,currentCheckpoint:null,sourceKind:'new'};
  requireValue(exact(recovery,['kind','bytes'])&&typeof recovery.bytes==='string','city-recovery-shape');
  if(recovery.kind==='native-v1'){
    requireValue(recovery.bytes.length<=NATIVE_LIMIT,'city-recovery-size');
    return {source:recovery.bytes,bound:null,currentCheckpoint:null,sourceKind:'native-v1'};
  }
  requireValue(recovery.kind==='native-bound'&&recovery.bytes.length<=BOUND_LIMIT,'city-recovery-size');
  let bound;
  try{bound=JSON.parse(recovery.bytes);}catch{throw new Error('city-recovery-bound');}
  requireValue(exact(bound,['kind','schema','source','checkpoint'])&&
    bound.kind==='mob-independent-bound-save'&&bound.schema===1&&
    typeof bound.source==='string'&&bound.source.length<=NATIVE_LIMIT&&
    typeof bound.checkpoint==='string'&&bound.checkpoint.length<=NATIVE_LIMIT&&
    JSON.stringify({kind:bound.kind,schema:bound.schema,source:bound.source,checkpoint:bound.checkpoint})===recovery.bytes,
    'city-recovery-bound');
  return {source:bound.source,bound:recovery.bytes,currentCheckpoint:bound.checkpoint,sourceKind:'native-bound'};
}
/** Extract exact recovery bytes without interpreting the frozen V1 as the
 * authority for a newer native bound checkpoint. */
export function nativeRecoveryMaterial(recovery){
  return guarded(()=>success(rawRecovery(recovery)));
}
function sourceFenceValue(envelope){
  const fence=envelope?.sourceFence;
  requireValue(record(fence),'city-source-fence');
  if(exact(fence,['kind'])&&fence.kind==='missing')return null;
  if(exact(fence,['kind'])&&fence.kind==='origin-source'){
    const recovery=envelope.recovery;
    const source=verifiedRecoverySources.has(recovery)?verifiedRecoverySources.get(recovery):rawRecovery(recovery).source;
    requireValue(typeof source==='string','city-source-fence-origin');
    return source;
  }
  requireValue(exact(fence,['kind','bytes'])&&fence.kind==='raw'&&
    typeof fence.bytes==='string'&&fence.bytes.length<=NATIVE_LIMIT,'city-source-fence');
  return fence.bytes;
}
export function readCitySourceFence(envelope){
  return guarded(()=>success({source:sourceFenceValue(envelope)}));
}
function effectGroups(shared){
  const groups=[];
  if(own(shared,'financialHistory'))groups.push(['finance',shared.financialHistory.entries,120]);
  if(own(shared,'homeMarket'))groups.push(['delivery.home',shared.homeMarket.orders,24]);
  if(own(shared,'kitchen')){
    groups.push(['delivery.ready',shared.kitchen.deliveries,12]);
    groups.push(['delivery.pantry',shared.kitchen.pantryDeliveries,12]);
  }
  return groups;
}
const effectKey=(domain,id)=>JSON.stringify([domain,id]);
function readIntake(intake,binding,recovery){
  const data=intakeData.get(intake);
  requireValue(data&&equal(data.binding,binding),'city-unbranded-intake');
  if(recovery!==undefined)requireValue(equal(data.recovery,recovery),'city-intake-recovery-mismatch');
  return data;
}
/** Only immutable, selected pre-cutover native authority admits legacy rows.
 * The token cannot be supplied as a mutable list of exceptions. */
export function createCityLegacyIntake(recovery,binding){
  return guarded(()=>{
    const {owner}=readBinding(binding);
    requireValue(record(recovery),'city-recovery-shape');
    // Capture once before validation so the branded cache can only describe
    // these exact immutable bytes, including for caller-provided accessors.
    const savedRecovery=Object.freeze({...recovery}),material=rawRecovery(savedRecovery),rows=new Map();
    let root=null;
    if(material.sourceKind==='native-v1'){
      const migrated=prepareIndependentCheckpointMigration(material.source);
      requireValue(migrated.ok,migrated.reason||'city-recovery-v1');
      root=migrated.root;
    }else if(material.sourceKind==='native-bound'){
      const restored=restoreIndependentCheckpointBytes(material.currentCheckpoint);
      requireValue(restored.ok,restored.reason||'city-recovery-checkpoint');
      root=restored.root;
    }
    if(root){
      const layout=snapshotIndependentHousehold(root);
      requireValue(layout.activeDwellingId===binding.mapping.dwellingId,'city-recovery-dwelling');
      for(const [domain,items,limit] of effectGroups(layout.shared)){
        requireValue(Array.isArray(items)&&items.length<=limit,'city-effect-limit');
        const seen=new Set();
        for(const row of items){
          requireValue(record(row),'city-effect-row');
          const address=readOwnedEffect(row,domain)||createOwnedEffect(owner,domain,row.id);
          requireValue(sameOwnedDestination(address,owner),'city-effect-destination');
          const key=effectKey(domain,row.id);
          requireValue(!seen.has(key),'city-effect-duplicate');seen.add(key);
          if(!own(row,'ownedEffect'))rows.set(key,freeze({address,nativeTag:'legacy-intake',payload:copy(row)}));
        }
      }
    }
    requireValue(rows.size<=168,'city-intake-limit');
    const intake=Object.freeze({kind:'city-legacy-intake'});
    // Only strings and a bounded derived index survive; no second native root.
    intakeData.set(intake,{binding,recovery:savedRecovery,rows});
    verifiedRecoverySources.set(savedRecovery,material.source);
    return success({intake});
  });
}
function wrapRows(rows,domain,limit,binding,intake){
  requireValue(Array.isArray(rows)&&rows.length<=limit,'city-effect-limit');
  const {owner}=readBinding(binding),admission=readIntake(intake,binding),seen=new Set();
  return rows.map(row=>{
    requireValue(record(row),'city-effect-row');
    const saved=readOwnedEffect(row,domain),address=saved||createOwnedEffect(owner,domain,row.id);
    requireValue(sameOwnedDestination(address,owner),'city-effect-destination');
    const key=effectKey(domain,row.id);
    requireValue(!seen.has(key),'city-effect-duplicate');seen.add(key);
    const wrapper={address,nativeTag:saved?'present':'legacy-intake',payload:omit(row,['ownedEffect'])};
    if(!saved)requireValue(equal(admission.rows.get(key),wrapper),'city-effect-without-intake');
    return wrapper;
  });
}
function unwrapRows(rows,domain,limit,binding,intake){
  requireValue(Array.isArray(rows)&&rows.length<=limit,'city-effect-limit');
  const {owner}=readBinding(binding),admission=readIntake(intake,binding),seen=new Set();
  return rows.map(wrapper=>{
    requireValue(exact(wrapper,['address','nativeTag','payload'])&&record(wrapper.payload)&&
      !own(wrapper.payload,'ownedEffect')&&['present','legacy-intake'].includes(wrapper.nativeTag),'city-effect-wrapper');
    const row=wrapper.payload,address=readOwnedEffect({...row,ownedEffect:wrapper.address},domain);
    requireValue(address&&sameOwnedDestination(address,owner),'city-effect-destination');
    const key=effectKey(domain,row.id);
    requireValue(!seen.has(key),'city-effect-duplicate');seen.add(key);
    if(wrapper.nativeTag==='legacy-intake'){
      requireValue(equal(admission.rows.get(key),wrapper),'city-effect-without-intake');
      return row;
    }
    return {...row,ownedEffect:address};
  });
}

function rewardOwners(people,registry){
  const ids=new Set(Object.keys(people));
  // Native lifecycle commands keep these historical watermarks when an
  // actor is archived or deleted. Such an owner never becomes a live actor.
  for(const [id,profile] of Object.entries(registry.characterLibrary?.profilesById||{}))
    if(profile?.lifeArchive)ids.add(id);
  for(const [id,entry] of Object.entries(registry.deletedCharacters?.byId||{}))
    if(entry?.hasLived===true)ids.add(id);
  return ids;
}
function ownerTables(tables,people,registry){
  closed(tables,PERSON_TABLES,[],'person-tables');
  const historicRewards=rewardOwners(people,registry);
  for(const [name,rows] of Object.entries(tables)){
    requireValue(record(rows)&&Object.keys(rows).every(id=>residentId(id)&&
      (name==='gardenRewards'?historicRewards.has(id):own(people,id))),'city-person-owner');
  }
}
function partitionLayout(layout,binding,intake){
  const {spatial}=readBinding(binding);readIntake(intake,binding);
  const m=binding.mapping,s=layout.shared,fields=spatial?[...SHARED_FIELDS,'travelGroups']:SHARED_FIELDS;
  requireValue(layout.activeDwellingId===m.dwellingId&&layout.schema===binding.schema,'city-active-dwelling');
  closed(s,fields,spatial?['travelGroups']:[],'native-fields');
  for(const [id,link] of Object.entries(layout.linksByResident)){
    requireValue(own(layout.people,id)&&(link.dwellingId===null||link.dwellingId===m.dwellingId),'city-unmapped-dwelling');
  }
  const P={},H={},S={},X={},L={sessions:{}},R={
    nextResidentSerial:layout.nextResidentSerial,linksByResident:layout.linksByResident,kinship:layout.kinship
  },control={householdId:m.householdId,selectedId:layout.selectedId,autonomyEnabled:layout.autonomyEnabled},people={};
  for(const [id,row] of Object.entries(layout.people)){
    closed(row,['id','identity','visual','actor'],['id','identity','visual','actor'],'native-person');
    closed(row.actor,spatial?[...ACTOR_FIELDS,'place']:ACTOR_FIELDS,[],'actor-fields');
    requireValue(own(layout.linksByResident,id)&&own(layout.runtimeClockByResident,id),'city-person-clock');
    const active=layout.linksByResident[id].dwellingId===m.dwellingId;
    if(active)requireValue(equal(layout.runtimeClockByResident[id],layout.clock),'city-active-clock');
    people[id]={id:row.id,identity:row.identity,visual:row.visual,actor:row.actor,
      clock:active?{kind:'shared'}:{kind:'frozen',value:layout.runtimeClockByResident[id]}};
  }
  for(const field of fields){
    if(!own(s,field))continue;
    const value=s[field];
    switch(field){
      case 'calendar':
        requireValue(exact(value,['schema','startCivilDate','anchorConfirmed','holidays','weekendDays',
          'events','occurrenceOverrides','eventSeq','reminderReceipts']),'city-calendar');
        S.calendar=pick(value,['schema','startCivilDate','anchorConfirmed','holidays','weekendDays']);
        H.calendar=pick(value,['events','occurrenceOverrides','eventSeq','reminderReceipts']);
        break;
      case 'careerSystem':
        requireValue(exact(value,['schema','nextEmploymentId','byResident','settlementIds','incidentIds',
          'incidentHistory','professionalGoals','endedContracts','portableLeave'])&&
          exact(value.professionalGoals,['schema','byResident']),'city-career');
        S.career={...pick(value,['schema','nextEmploymentId','settlementIds','incidentIds']),
          professionalGoalsSchema:value.professionalGoals.schema};
        P.careerContract=value.byResident;P.careerHistory=value.endedContracts;
        P.careerLeave=value.portableLeave;P.careerIncidents=value.incidentHistory;
        P.careerGoals=value.professionalGoals.byResident;
        break;
      case 'recruitmentSystem':
        requireValue(exact(value,['schema','nextApplicationId','byResident','history','cooldowns']),'city-recruitment');
        S.recruitment=pick(value,['schema','nextApplicationId']);
        P.recruitmentApplication=value.byResident;P.recruitmentHistory=value.history;
        P.recruitmentCooldowns=value.cooldowns;
        break;
      case 'relationship':X.legacyRelationship=value;break;
      case 'socialGraph':S.socialGraph=value;break;
      case 'inventory':P.inventory=value;break;
      case 'actionQueues':
        requireValue(exact(value,spatial?['schema','homeLotId','nextSeq','byResident','blockedByResident']:['schema','nextSeq','byResident','blockedByResident'])&&value.schema===binding.schema,'city-action-queues');
        S.actionQueues=pick(value,spatial?['schema','homeLotId','nextSeq']:['schema','nextSeq']);
        P.actionQueue=value.byResident;P.blockedQueue=value.blockedByResident;
        break;
      case 'travelGroups':S.travelGroups=value;break;
      case 'world':{
        requireValue(exact(value,['construction','furniture','outdoors'])&&
          exact(value.furniture,['schema','revision','instances'])&&
          Array.isArray(value.furniture.instances)&&value.furniture.instances.length<=128,'city-world');
        const placedById={},storedById={},order=[],seen=new Set();
        for(const row of value.furniture.instances){
          requireValue(record(row)&&typeof row.instanceId==='string'&&!seen.has(row.instanceId)&&
            ['home','storage'].includes(row.location),'city-furniture');
          seen.add(row.instanceId);
          const target=row.location==='home'?placedById:storedById;
          // JSON property safety is checked again on the completed city tree.
          Object.defineProperty(target,row.instanceId,{value:row,enumerable:true,writable:true,configurable:true});
          order.push({kind:row.location,instanceId:row.instanceId});
        }
        L.construction=value.construction;L.outdoors=value.outdoors;
        L.furniture={schema:value.furniture.schema,revision:value.furniture.revision,placedById,order};
        H.storedFurnitureById=storedById;
        break;
      }
      case 'shop':H.shop=value;break;
      case 'financialHistory':
        requireValue(exact(value,['schema','nextId','entries']),'city-finance');
        H.financialHistory={schema:value.schema,nextId:value.nextId,
          entries:wrapRows(value.entries,'finance',120,binding,intake)};
        break;
      case 'homeMarket':
        requireValue(exact(value,['schema','orders']),'city-home-market');
        H.homeMarket={schema:value.schema,orders:wrapRows(value.orders,'delivery.home',24,binding,intake)};
        break;
      case 'kitchen':
        requireValue(exact(value,['schema','pantry','prepared','deliveries','pantryDeliveries','dirtyDishes','lastPantryDay']),'city-kitchen');
        H.kitchen={...value,deliveries:wrapRows(value.deliveries,'delivery.ready',12,binding,intake),
          pantryDeliveries:wrapRows(value.pantryDeliveries,'delivery.pantry',12,binding,intake)};
        break;
      case 'gardenRewards':{
        requireValue(record(value)&&value.schema===1,'city-garden-rewards');
        P.gardenRewards={};X.legacyGardenNulls={};
        for(const [key,at] of Object.entries(value)){
          if(key==='schema')continue;
          const match=/^(alex|mira|resident_(?:[3-9]|[1-9][0-9]{1,7}))Last(Admire|Talk)At$/.exec(key);
          requireValue(match,'city-garden-reward-key');
          const [,id,kind]=match;
          if(rewardOwners(people,s).has(id)){
            const row=P.gardenRewards[id]||(P.gardenRewards[id]={});
            row[kind==='Admire'?'admire':'talk']=at;
          }else{
            requireValue(['alex','mira'].includes(id)&&kind==='Admire'&&at===null,'city-garden-reward-owner');
            X.legacyGardenNulls[id]=null;
          }
        }
        break;
      }
      case 'gardenRoutine':
        requireValue(exact(value,['schema','dayIndex','householdCount','lastHouseholdAt','byResident']),'city-garden-routine');
        H.gardenRoutine=omit(value,['byResident']);P.gardenRoutine=value.byResident;
        break;
      case 'gardenMilestones':
        requireValue(exact(value,['schema','byResident'])&&value.schema===1,'city-garden-milestones');
        P.gardenMilestones=value.byResident;break;
      case 'poolAutoRoutine':
        requireValue(exact(value,['schema','dayIndex','byResident']),'city-pool-routine');
        H.poolAutoRoutine=omit(value,['byResident']);P.poolRoutine=value.byResident;break;
      case 'householdBills':H.householdBills=value;break;
      case 'socialAction':L.sessions.socialAction=value;break;
      case 'additionalSocial':L.sessions.additionalSocial=value;break;
      case 'phoneCalls':H.phoneCalls=value;break;
      case 'notificationHistory':H.notificationHistory=value;break;
      case 'sportsWorld':S.sportsWorld=value;break;
      case 'sportsSharedWatch':
        requireValue(exact(value,['schema','active','memories']),'city-sports-watch');
        L.sessions.sportsWatch=value.active;X.sportsWatch=pick(value,['schema','memories']);break;
      case 'artMarket':
        requireValue(exact(value,['schema','activatedAt','demandAt','demandUnits','byResident']),'city-art-market');
        S.artMarket=omit(value,['byResident']);P.artMarket=value.byResident;break;
      case 'lifeAspirations':
        requireValue(exact(value,['schema','byResident'])&&value.schema===1,'city-aspirations');
        P.aspiration=value.byResident;break;
      case 'lifeBiography':
        requireValue(exact(value,['schema','byResident','household'])&&value.schema===1,'city-biography');
        P.biography=value.byResident;H.biography=value.household;break;
      case 'lifeStories':X.lifeStories=value;break;
      case 'lifeChains':X.lifeChains=value;break;
      case 'lifeOpportunities':
        closed(value,['schema','enabled','decisions','notices'],['schema','enabled','decisions'],'opportunities');
        control.opportunitiesEnabled=value.enabled;X.lifeOpportunities=omit(value,['enabled']);break;
      case 'recurringTasks':
        requireValue(exact(value,['schema','byResident'])&&value.schema===1,'city-recurring-tasks');
        P.recurringTasks=value.byResident;break;
      case 'familyPlans':
        closed(value,['schema','nextId','lastSocialSeq','nextMealSeq','mealTracks','plans','history','traditions'],
          ['schema','nextId','lastSocialSeq','plans','history','traditions'],'family-plans');
        H.familyPlans=omit(value,['mealTracks']);
        if(own(value,'mealTracks'))L.sessions.familyMealTracks=value.mealTracks;
        break;
      case 'characterLibrary':
        requireValue(exact(value,['schema','nextResidentSerial','profilesById'])&&
          value.nextResidentSerial===R.nextResidentSerial,'city-library-serial');
        R.characterLibrary=pick(value,['schema','profilesById']);break;
      case 'deletedCharacters':R.deletedCharacters=value;break;
      case 'dormantKinship':R.dormantKinship=value;break;
      default:throw new Error('city-unclassified-native-field');
    }
  }
  ownerTables(P,people,R);
  const state={schema:binding.schema,nativeFields:fields.filter(key=>own(s,key)),clock:layout.clock,
    control,registry:R,people,personRows:P,households:{[m.householdId]:H},
    dwellings:{[m.dwellingId]:{householdId:m.householdId,lotId:m.lotId}},
    lots:{[m.lotId]:L},systems:S,histories:X};
  jsonTree(state);encoded(state,NATIVE_LIMIT,'city-state-size');
  return state;
}
export function partitionNativeCheckpoint(layout,binding,intake){
  return guarded(()=>{
    const checked=strictLayout(layout,binding);
    return success({state:sealedState(partitionLayout(checked.layout,binding,intake),binding,intake)});
  });
}

function take(value,key){
  requireValue(record(value)&&own(value,key),'city-missing-domain');
  return value[key];
}
function stateLayout(state,binding,intake){
  const {spatial}=readBinding(binding);readIntake(intake,binding);
  const fields=spatial?[...SHARED_FIELDS,'travelGroups']:SHARED_FIELDS;
  jsonTree(state);encoded(state,NATIVE_LIMIT,'city-state-size');
  requireValue(exact(state,STATE_KEYS)&&state.schema===binding.schema,'city-state-shape');
  requireValue(Array.isArray(state.nativeFields)&&state.nativeFields.length<=(spatial?35:34)&&
    new Set(state.nativeFields).size===state.nativeFields.length&&
    state.nativeFields.every(field=>fields.includes(field))&&(!spatial||state.nativeFields.includes('travelGroups')),'city-native-fields');
  const m=binding.mapping,R=state.registry,P=state.personRows,S=state.systems,X=state.histories;
  closed(state.control,['householdId','selectedId','autonomyEnabled','opportunitiesEnabled'],
    ['householdId','selectedId','autonomyEnabled'],'control');
  requireValue(state.control.householdId===m.householdId,'city-household-control');
  closed(R,['nextResidentSerial','linksByResident','kinship','characterLibrary','deletedCharacters','dormantKinship'],
    ['nextResidentSerial','linksByResident','kinship'],'registry');
  requireValue(exact(state.households,[m.householdId])&&exact(state.dwellings,[m.dwellingId])&&
    exact(state.lots,[m.lotId])&&exact(state.dwellings[m.dwellingId],['householdId','lotId'])&&
    state.dwellings[m.dwellingId].householdId===m.householdId&&state.dwellings[m.dwellingId].lotId===m.lotId,
    'city-owner-map');
  const H=state.households[m.householdId],L=state.lots[m.lotId];
  closed(H,HOUSE_KEYS,[],'household-fields');
  closed(L,['construction','outdoors','furniture','sessions'],['sessions'],'lot-fields');
  closed(L.sessions,SESSION_KEYS,[],'lot-sessions');
  closed(S,spatial?[...SYSTEM_KEYS,'travelGroups']:SYSTEM_KEYS,spatial?['travelGroups']:[],'system-fields');closed(X,HISTORY_KEYS,[],'history-fields');
  requireValue(record(state.people)&&record(R.linksByResident),'city-people');
  ownerTables(P,state.people,R);
  const people={},runtimeClockByResident={};
  for(const [id,row] of Object.entries(state.people)){
    requireValue(residentId(id)&&exact(row,['id','identity','visual','actor','clock'])&&row.id===id,'city-person');
    closed(row.actor,spatial?[...ACTOR_FIELDS,'place']:ACTOR_FIELDS,[],'actor-fields');
    requireValue(own(R.linksByResident,id)&&record(R.linksByResident[id]),'city-person-membership');
    const active=R.linksByResident[id].dwellingId===m.dwellingId;
    requireValue(active?exact(row.clock,['kind'])&&row.clock.kind==='shared':
      exact(row.clock,['kind','value'])&&row.clock.kind==='frozen','city-person-clock');
    people[id]=pick(row,['id','identity','visual','actor']);
    runtimeClockByResident[id]=active?state.clock:row.clock.value;
  }
  const shared={},p=key=>take(P,key);
  for(const field of state.nativeFields){
    switch(field){
      case 'calendar':{
        const global=take(S,'calendar'),local=take(H,'calendar');
        requireValue(exact(global,['schema','startCivilDate','anchorConfirmed','holidays','weekendDays'])&&
          exact(local,['events','occurrenceOverrides','eventSeq','reminderReceipts']),'city-calendar');
        shared.calendar={...global,...local};break;
      }
      case 'careerSystem':{
        const global=take(S,'career');
        requireValue(exact(global,['schema','nextEmploymentId','settlementIds','incidentIds','professionalGoalsSchema']),'city-career');
        shared.careerSystem={...omit(global,['professionalGoalsSchema']),byResident:p('careerContract'),
          endedContracts:p('careerHistory'),portableLeave:p('careerLeave'),incidentHistory:p('careerIncidents'),
          professionalGoals:{schema:global.professionalGoalsSchema,byResident:p('careerGoals')}};
        break;
      }
      case 'recruitmentSystem':{
        const global=take(S,'recruitment');
        requireValue(exact(global,['schema','nextApplicationId']),'city-recruitment');
        shared.recruitmentSystem={...global,byResident:p('recruitmentApplication'),
          history:p('recruitmentHistory'),cooldowns:p('recruitmentCooldowns')};break;
      }
      case 'relationship':shared.relationship=take(X,'legacyRelationship');break;
      case 'socialGraph':shared.socialGraph=take(S,'socialGraph');break;
      case 'inventory':shared.inventory=p('inventory');break;
      case 'actionQueues':{
        const global=take(S,'actionQueues');
        requireValue(exact(global,spatial?['schema','homeLotId','nextSeq']:['schema','nextSeq'])&&global.schema===binding.schema,'city-action-queues');
        shared.actionQueues={...global,byResident:p('actionQueue'),blockedByResident:p('blockedQueue')};break;
      }
      case 'travelGroups':shared.travelGroups=take(S,'travelGroups');break;
      case 'world':{
        const furniture=take(L,'furniture'),storage=take(H,'storedFurnitureById');
        requireValue(exact(furniture,['schema','revision','placedById','order'])&&
          record(furniture.placedById)&&record(storage)&&Array.isArray(furniture.order)&&
          furniture.order.length<=128,'city-furniture');
        const seen=new Set(),instances=[];
        for(const ref of furniture.order){
          requireValue(exact(ref,['kind','instanceId'])&&['home','storage'].includes(ref.kind)&&
            typeof ref.instanceId==='string'&&!seen.has(ref.instanceId),'city-furniture-order');
          const source=ref.kind==='home'?furniture.placedById:storage;
          requireValue(own(source,ref.instanceId),'city-furniture-reference');
          const row=source[ref.instanceId];
          requireValue(record(row)&&row.instanceId===ref.instanceId&&row.location===ref.kind,'city-furniture-location');
          seen.add(ref.instanceId);instances.push(row);
        }
        requireValue(seen.size===Object.keys(furniture.placedById).length+Object.keys(storage).length,
          'city-unreferenced-furniture');
        shared.world={construction:take(L,'construction'),outdoors:take(L,'outdoors'),
          furniture:{schema:furniture.schema,revision:furniture.revision,instances}};
        break;
      }
      case 'shop':shared.shop=take(H,'shop');break;
      case 'financialHistory':{
        const value=take(H,'financialHistory');
        requireValue(exact(value,['schema','nextId','entries']),'city-finance');
        shared.financialHistory={schema:value.schema,nextId:value.nextId,
          entries:unwrapRows(value.entries,'finance',120,binding,intake)};break;
      }
      case 'homeMarket':{
        const value=take(H,'homeMarket');
        requireValue(exact(value,['schema','orders']),'city-home-market');
        shared.homeMarket={schema:value.schema,orders:unwrapRows(value.orders,'delivery.home',24,binding,intake)};break;
      }
      case 'kitchen':{
        const value=take(H,'kitchen');
        requireValue(exact(value,['schema','pantry','prepared','deliveries','pantryDeliveries','dirtyDishes','lastPantryDay']),'city-kitchen');
        shared.kitchen={...value,deliveries:unwrapRows(value.deliveries,'delivery.ready',12,binding,intake),
          pantryDeliveries:unwrapRows(value.pantryDeliveries,'delivery.pantry',12,binding,intake)};break;
      }
      case 'gardenRewards':{
        const byPerson=p('gardenRewards'),legacy=take(X,'legacyGardenNulls'),value={schema:1};
        closed(legacy,['alex','mira'],[],'legacy-garden-nulls');
        for(const [id,at] of Object.entries(legacy)){
          requireValue(at===null&&!rewardOwners(people,R).has(id),'city-legacy-garden-owner');
          value[id+'LastAdmireAt']=null;
        }
        for(const [id,row] of Object.entries(byPerson)){
          closed(row,['admire','talk'],[],'garden-reward-row');
          requireValue(Object.keys(row).length>0,'city-empty-garden-reward');
          if(own(row,'admire'))value[id+'LastAdmireAt']=row.admire;
          if(own(row,'talk'))value[id+'LastTalkAt']=row.talk;
        }
        shared.gardenRewards=value;break;
      }
      case 'gardenRoutine':{
        const value=take(H,'gardenRoutine');
        requireValue(exact(value,['schema','dayIndex','householdCount','lastHouseholdAt']),'city-garden-routine');
        shared.gardenRoutine={...value,byResident:p('gardenRoutine')};break;
      }
      case 'gardenMilestones':shared.gardenMilestones={schema:1,byResident:p('gardenMilestones')};break;
      case 'poolAutoRoutine':{
        const value=take(H,'poolAutoRoutine');
        requireValue(exact(value,['schema','dayIndex']),'city-pool-routine');
        shared.poolAutoRoutine={...value,byResident:p('poolRoutine')};break;
      }
      case 'householdBills':shared.householdBills=take(H,'householdBills');break;
      case 'socialAction':shared.socialAction=take(L.sessions,'socialAction');break;
      case 'additionalSocial':shared.additionalSocial=take(L.sessions,'additionalSocial');break;
      case 'phoneCalls':shared.phoneCalls=take(H,'phoneCalls');break;
      case 'notificationHistory':shared.notificationHistory=take(H,'notificationHistory');break;
      case 'sportsWorld':shared.sportsWorld=take(S,'sportsWorld');break;
      case 'sportsSharedWatch':{
        const value=take(X,'sportsWatch');
        requireValue(exact(value,['schema','memories']),'city-sports-watch');
        shared.sportsSharedWatch={...value,active:take(L.sessions,'sportsWatch')};break;
      }
      case 'artMarket':{
        const value=take(S,'artMarket');
        requireValue(exact(value,['schema','activatedAt','demandAt','demandUnits']),'city-art-market');
        shared.artMarket={...value,byResident:p('artMarket')};break;
      }
      case 'lifeAspirations':shared.lifeAspirations={schema:1,byResident:p('aspiration')};break;
      case 'lifeBiography':shared.lifeBiography={schema:1,byResident:p('biography'),household:take(H,'biography')};break;
      case 'lifeStories':shared.lifeStories=take(X,'lifeStories');break;
      case 'lifeChains':shared.lifeChains=take(X,'lifeChains');break;
      case 'lifeOpportunities':{
        const value=take(X,'lifeOpportunities');
        closed(value,['schema','decisions','notices'],['schema','decisions'],'opportunities');
        shared.lifeOpportunities={...value,enabled:take(state.control,'opportunitiesEnabled')};break;
      }
      case 'recurringTasks':shared.recurringTasks={schema:1,byResident:p('recurringTasks')};break;
      case 'familyPlans':{
        const value=take(H,'familyPlans');
        closed(value,['schema','nextId','lastSocialSeq','nextMealSeq','plans','history','traditions'],
          ['schema','nextId','lastSocialSeq','plans','history','traditions'],'family-plans');
        shared.familyPlans={...value,...(own(L.sessions,'familyMealTracks')?{mealTracks:L.sessions.familyMealTracks}:{})};
        break;
      }
      case 'characterLibrary':{
        const value=take(R,'characterLibrary');
        requireValue(exact(value,['schema','profilesById']),'city-character-library');
        shared.characterLibrary={...value,nextResidentSerial:R.nextResidentSerial};break;
      }
      case 'deletedCharacters':shared.deletedCharacters=take(R,'deletedCharacters');break;
      case 'dormantKinship':shared.dormantKinship=take(R,'dormantKinship');break;
      default:throw new Error('city-unclassified-native-field');
    }
  }
  return {kind:'detached-household-candidate',schema:binding.schema,clock:state.clock,
    autonomyEnabled:state.control.autonomyEnabled,selectedId:state.control.selectedId,
    activeDwellingId:m.dwellingId,nextResidentSerial:R.nextResidentSerial,
    linksByResident:R.linksByResident,kinship:R.kinship,people,shared,runtimeClockByResident};
}
const verifiedStates=new WeakMap();
function sealedState(state,binding,intake){
  freeze(state);
  verifiedStates.set(state,{binding,recovery:readIntake(intake,binding).recovery});
  return state;
}
function restorePartition(state,binding,intake){
  const checked=strictLayout(stateLayout(state,binding,intake),binding);
  const canonical=partitionLayout(checked.layout,binding,intake);
  // This equality closes every nested split and optional field. A field
  // omitted by the inverse can never be silently discarded or normalized.
  requireValue(equal(state,canonical),'city-partition-inverse');
  return checked;
}
export function restoreCityPartition(state,binding,intake){
  return guarded(()=>success(restorePartition(state,binding,intake)));
}
/** WORLD-04 B1: a detached native-sized owner slice, with no legacy mapping,
 * lease, gameplay root or writer capability returned. Non-origin slices cannot
 * introduce legacy-intake effects. Compact construction uses explicit trusted
 * prospective geometry and a quiescent native transport, not travel authority.
 * This reuses the actual strict city partition/inverse, not a second codec. */
function detachedOwnerSliceContext(catalog,address,topology=null){
  const snapshot=catalogSnapshot(catalog);
  requireValue(snapshot.ok&&exact(address,['householdId','dwellingId','lotId'])&&ownerId(address.householdId)&&dwellingId(address.dwellingId)&&ownerId(address.lotId),'city-owner-slice-address');
  jsonTree(snapshot.value);encoded(snapshot.value,CATALOG_LIMIT,'city-catalog-size');
  const lot=getLot(catalog,address.lotId);
  requireValue(lot?.kind==='residential'&&lot.available&&getDistrict(catalog,lot.districtId)?.available&&lot.step===BUILD_STEP,'city-owner-slice-native-lot');
  const compactTopology=!equal(lot.bounds,BUILD_LOT)?topology:null;
  // Bounded first compact slice: actual authored neighborhood catalog only.
  // Existing native-size test slices still use their original strict route.
  requireValue(equal(lot.bounds,BUILD_LOT)||compactTopology?.ok===true&&compactTopology.catalog===catalog&&
    compactTopology.spatial&&address.lotId!==compactTopology.mapping?.lotId,'city-owner-slice-native-lot');
  const binding=freeze({schema:1,catalog:copy(snapshot.value),mapping:copy(address)});
  const owner=freeze({cityId:catalog.cityId,...address}),recovery=Object.freeze({kind:'new'});
  bindingData.set(binding,{owner,spatial:null,compactTopology});
  const intake=Object.freeze({kind:'city-detached-owner-slice'});
  intakeData.set(intake,{binding,recovery,rows:new Map()});
  return {binding,intake};
}
function ownerSliceResult(state,checked){
  const directory=checked.root?createPopulationDirectory(checked.root):null;
  return success({state:freeze(copy(state)),layout:freeze(copy(checked.layout)),
    identities:freeze(copy(directory?directory.list():checked.identities)),
    referenceOnlyIds:freeze([...(directory?directory.referenceOnlyIds:checked.referenceOnlyIds)])});
}
/** B2c.14 R2: align the generated partition's allocator field order
 * with the existing City3 lower() reconstruction before its FIRST strict
 * inverse. This does not change any value, the durable city format or the
 * cold reader. No general key sorting; exact input comparison still applies. */
export function city3ProjectionPartitionInput(state){
  const next=copy(state);
  for(const [system,field] of [['career','nextEmploymentId'],['recruitment','nextApplicationId']]){
    const value=next.systems[system];
    if(!value||!own(value,field))continue;
    const allocator=value[field];delete value[field];value[field]=allocator;
  }
  return next;
}
export function partitionDetachedOwnerSlice(bytes,catalog,address,topology=null){
  return partitionDetachedOwnerSliceImpl(bytes,catalog,address,topology,false);
}
/** Produces a strictly restored slice. Only an exact, consumed, internally
 * minted care-output result can replace the FIRST redundant native inverse;
 * partition inverse, all scope checks and the cold fallback remain mandatory. */
export function partitionDetachedOwnerSliceForCity3Projection(bytes,catalog,address,topology=null,careResult=null){
  return partitionDetachedOwnerSliceImpl(bytes,catalog,address,topology,true,careResult);
}
function partitionDetachedOwnerSliceImpl(bytes,catalog,address,topology,projectionOrder,careResult=null){
  return guarded(()=>{
    const {binding,intake}=detachedOwnerSliceContext(catalog,address,topology);
    if(readBinding(binding).compactTopology){
      requireValue(typeof bytes==='string'&&bytes.length<=NATIVE_LIMIT,'city-native-size');
      const raw=JSON.parse(bytes);
      requireValue(exact(raw,['kind','schema','layout'])&&raw.kind==='mob-independent-checkpoint'&&raw.schema===1&&
        raw.layout?.schema===1,'city-owner-slice-inverse');
      const diagnostics={reused:false};
      const checked=strictLayout(raw.layout,binding,projectionOrder?careResult:null,diagnostics);
      const partition=partitionLayout(checked.layout,binding,intake);
      const state=projectionOrder?city3ProjectionPartitionInput(partition):partition;
      const result=ownerSliceResult(state,restorePartition(state,binding,intake));
      return projectionOrder&&careResult!==null?success({...result,verifiedCompactInputReused:diagnostics.reused}):result;
    }
    const decoded=restoreIndependentCheckpointBytes(bytes);
    requireValue(decoded.ok,decoded.reason||'city-owner-slice-native');
    const layout=snapshotIndependentHousehold(decoded.root);
    const raw=JSON.parse(bytes);
    requireValue(equal(raw.layout,layout)&&raw.schema===1,'city-owner-slice-inverse');
    const checked=strictLayout(layout,binding),partition=partitionLayout(checked.layout,binding,intake);
    const state=projectionOrder?city3ProjectionPartitionInput(partition):partition;
    return ownerSliceResult(state,restorePartition(state,binding,intake));
  });
}
export function restoreDetachedOwnerSlice(state,catalog,address,topology=null){
  return guarded(()=>{
    const {binding,intake}=detachedOwnerSliceContext(catalog,address,topology);
    return ownerSliceResult(state,restorePartition(state,binding,intake));
  });
}
/** B2c.14: comparison only, NOT a native proof or permission to write.
 * Both partition images must reconstruct the exact same serialized native
 * input (including insertion order). The caller must separately possess
 * a strictly restored slice in the same binding/intake. Unknown or invalid
 * inputs never report equality; callers retain the full cold fallback. */
export function sameCityPartitionNativeInput(a,b,binding,intake){
  return guarded(()=>{
    if(!equal(a,b))return success({same:false});
    const left=stateLayout(a,binding,intake),right=stateLayout(b,binding,intake);
    return success({same:JSON.stringify(left)===JSON.stringify(right)});
  });
}
export function sameDetachedOwnerSliceNativeInput(a,b,catalog,address,topology=null){
  return guarded(()=>{
    const {binding,intake}=detachedOwnerSliceContext(catalog,address,topology);
    return sameCityPartitionNativeInput(a,b,binding,intake);
  });
}

function stateEffects(state,binding){
  const h=state.households[binding.mapping.householdId],groups=[],result=new Map();
  if(own(h,'financialHistory'))groups.push(['finance',h.financialHistory.entries]);
  if(own(h,'homeMarket'))groups.push(['delivery.home',h.homeMarket.orders]);
  if(own(h,'kitchen')){
    groups.push(['delivery.ready',h.kitchen.deliveries],['delivery.pantry',h.kitchen.pantryDeliveries]);
  }
  for(const [domain,rows] of groups)for(const wrapper of rows)
    result.set(effectKey(domain,wrapper.payload.id),wrapper);
  return result;
}
function continuedEffects(previousState,state,binding,intake){
  const prior=verifiedStates.get(previousState),admission=readIntake(intake,binding);
  if(!prior||!equal(prior.binding,binding)||!equal(prior.recovery,admission.recovery))
    restorePartition(previousState,binding,intake);
  const before=stateEffects(previousState,binding),after=stateEffects(state,binding);
  for(const [key,row] of after){
    const previous=before.get(key);
    // Native pending delivery and retained finance rows are immutable.
    // Removal is allowed; reintroduction of a legacy row is not.
    if(previous)requireValue(equal(previous,row),'city-retained-effect-changed');
    else requireValue(row.nativeTag==='present','city-legacy-effect-resurrected');
  }
}
function metadata(meta){
  requireValue(exact(meta,['lineageId','epoch','generation'])&&
    typeof meta.lineageId==='string'&&/^[0-9a-f]{32}$/.test(meta.lineageId)&&
    typeof meta.epoch==='string'&&/^[0-9a-f]{32}$/.test(meta.epoch)&&
    Number.isSafeInteger(meta.generation)&&meta.generation>=1&&meta.generation<=GENERATION_LIMIT,'city-metadata');
}
/** Pure encoding. The session, not this codec, proves the storage pair,
 * lease, proposal identity and permitted timeline transition. */
export function encodeCityEnvelope({root,binding,meta,recovery,sourceFence,intake,previousState,nativeCheckpoint}={}){
  return guarded(()=>{
    readBinding(binding);
    requireValue(record(recovery),'city-recovery-shape');
    const admitted=readIntake(intake,binding,recovery);
    // The intake already proved these exact immutable recovery bytes. Use
    // only its captured record, not another read of a mutable caller value.
    metadata(meta);sourceFenceValue({sourceFence,recovery:admitted.recovery});
    requireValue(isIndependentIntegratedHousehold(root)&&spatialContext(root)===readBinding(binding).spatial,'city-unbranded-root');
    jsonTree(root);
    const layout=snapshotIndependentHousehold(root);
    let checked;
    if(nativeCheckpoint===undefined)checked=strictLayout(layout,binding);
    else{
      const proof=takeIndependentCheckpointEncodingProof(nativeCheckpoint,root,layout);
      requireValue(proof.ok,proof.reason||'checkpoint-unbranded-city-encoding');
      // Exact immutable native bytes were already strictly restored. Changed
      // finance annotations or any other changed value take the full reader.
      checked=proof.layout?{layout:proof.layout}:strictLayout(layout,binding);
    }
    const state=partitionLayout(checked.layout,binding,intake);
    if(previousState!==undefined)continuedEffects(previousState,state,binding,intake);
    const envelope={kind:KIND,schema:binding.schema,meta:copy(meta),binding,
      sourceFence:{...sourceFence},recovery:{...admitted.recovery},state};
    const bytes=encoded(envelope,CITY_LIMIT,'city-envelope-size');
    return success({bytes,state:sealedState(state,binding,intake)});
  });
}
/** A present city envelope always takes the closed city reader. No native
 * fallback or ownership-stripping compatibility path exists here. A branded
 * intake only caches immutable recovery for an exact matching full binding.
 * The current state still passes the complete strict native inverse. */
export function parseCityEnvelope(bytes,catalog,mapping,verifiedIntake,spatial=null){
  return guarded(()=>{
    requireValue(typeof bytes==='string'&&bytes.length<=CITY_LIMIT,'city-envelope-size');
    let envelope;
    try{envelope=JSON.parse(bytes);}catch{throw new Error('city-envelope-json');}
    requireValue(exact(envelope,['kind','schema','meta','binding','sourceFence','recovery','state'])&&
      envelope.kind===KIND&&envelope.schema===(spatial?2:1),'city-envelope-shape');
    metadata(envelope.meta);
    const selected=createCityBinding(catalog,mapping,spatial);
    requireValue(selected.ok,selected.reason||'city-binding');
    jsonTree(envelope.binding);
    requireValue(equal(envelope.binding,selected.binding),'city-binding-mismatch');
    const binding=selected.binding;
    let intake=verifiedIntake;
    if(intake===undefined){
      // A cold read still validates raw recovery and source fence before
      // building the intake; no untrusted envelope may supply a proof.
      rawRecovery(envelope.recovery);sourceFenceValue(envelope);
      const admitted=createCityLegacyIntake(envelope.recovery,binding);
      requireValue(admitted.ok,admitted.reason||'city-intake');
      intake=admitted.intake;
    }
    // Warm reads compare the complete recovery record and full binding to
    // the branded proof before using the already-validated frozen record.
    envelope.recovery=readIntake(intake,binding,envelope.recovery).recovery;
    sourceFenceValue(envelope);
    const checked=restorePartition(envelope.state,binding,intake);
    sealedState(envelope.state,binding,intake);freeze(envelope);
    return success({envelope,root:checked.root,layout:checked.layout,binding,intake});
  });
}

/** Explicit trusted schema1 -> schema2 catalog upgrade. Never infer the
 * source catalog from untrusted save bytes. The exact home lot, transform,
 * owner and existing paid effect rows are retained. No storage write here. */
export function upgradeCityEnvelopeForTravel(bytes,{legacyCatalog,catalog,mapping,spatial}={}){
 return guarded(()=>{
  requireValue(spatial&&legacyCatalog,'city-spatial-upgrade-context');
  const before=parseCityEnvelope(bytes,legacyCatalog,mapping);
  requireValue(before.ok,before.reason||'city-spatial-upgrade-source');
  const made=createCityBinding(catalog,mapping,spatial);
  requireValue(made.ok,made.reason||'city-spatial-upgrade-binding');
  const old=before.binding,next=made.binding,lotId=old.mapping.lotId;
  const oldLot=old.catalog.lots.find(x=>x.id===lotId),newLot=next.catalog.lots.find(x=>x.id===lotId);
  requireValue(equal(old.mapping,next.mapping)&&old.catalog.cityId===next.catalog.cityId&&
    next.catalog.revision>old.catalog.revision&&oldLot&&equal(oldLot,newLot)&&
    equal(old.catalog.districts.find(x=>x.id===oldLot.districtId),next.catalog.districts.find(x=>x.id===newLot.districtId)),
    'city-spatial-upgrade-home');
  const upgraded=upgradeIndependentCheckpointForTravel(before.root,spatial);
  requireValue(upgraded.ok,upgraded.reason||'city-spatial-upgrade-native');
  const intake=createCityLegacyIntake(before.envelope.recovery,next);
  requireValue(intake.ok,intake.reason||'city-spatial-upgrade-intake');
  const meta={...before.envelope.meta,generation:before.envelope.meta.generation+1};
  const encoded=encodeCityEnvelope({root:upgraded.root,binding:next,meta,
    recovery:before.envelope.recovery,sourceFence:before.envelope.sourceFence,intake:intake.intake});
  requireValue(encoded.ok,encoded.reason||'city-spatial-upgrade-encode');
  // The only partition changes allowed are the enumerated versioned fields.
  // Removing them must reconstruct the exact old selected partition,
  // including pending orders and retained finance effect addresses.
  const comparable=copy(encoded.state);
  comparable.schema=1;comparable.nativeFields=comparable.nativeFields.filter(x=>x!=='travelGroups');
  delete comparable.systems.travelGroups;
  comparable.systems.actionQueues.schema=1;delete comparable.systems.actionQueues.homeLotId;
  for(const row of Object.values(comparable.people))delete row.actor.place;
  requireValue(equal(comparable,before.envelope.state),'city-spatial-upgrade-lossy');
  const parsed=parseCityEnvelope(encoded.bytes,catalog,mapping,undefined,spatial);
  requireValue(parsed.ok&&equal(parsed.layout,upgraded.layout),'city-spatial-upgrade-inverse');
  return success({bytes:encoded.bytes,parsed,previous:before});
 });
}
