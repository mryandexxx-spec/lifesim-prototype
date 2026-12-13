/**
 * WORLD-04 B1: canonical detached city owner partition and closed native inverse.
 * NOT an installed save reader or authorization to mutate storage or simulate.
 * Origin remains selected city2; neighbor slices are strict native schema1 and
 * native-sized geometry only. All native projection metadata is read-only
 * transport, never an allocator or an independent gameplay root.
 */
import {parseCityEnvelope,restoreCityPartition,partitionNativeCheckpoint,partitionDetachedOwnerSlice,restoreDetachedOwnerSlice,sameCityPartitionNativeInput,sameDetachedOwnerSliceNativeInput,city3ProjectionPartitionInput,partitionDetachedOwnerSliceForCity3Projection} from './persisted-state.js';
import {catalogSnapshot} from './catalog.js';
import {createSpatialGeometry,spatialPortal,spatialEdge,canEnterSpatialLot} from './spatial.js';
import {createPopulationDirectory} from '../population-directory.js';
import {indexPopulationIdentities} from '../population-directory.js';
import {MAX_PEOPLE,MAX_PAIRS} from '../social-graph.js';
import {archivedResidentIds,deletedResidentIds} from '../resident-history-ids.js';
import {assertNativeSocialOriginFloor} from './social-lineage.js';
import {qualifyCompactMixedOwner,advanceCompactMixedOwner,applyCompactOrdinarySocialCommand,prepareCompactDraftJoinLayout,prepareCompactDraftResidenceLayout,qualifyCompactLocalAction,restoreIndependentCheckpointBytes,advanceCompactOrdinarySocialAtCityClock,advanceCompactOrdinarySocialDayRolloverAtCityClock,advanceCompactCareOwnerAtCityClock,advanceCompactCareerOwnerAtCityClock,advanceCompactCareerOwnerDayRolloverAtCityClock,advanceCompactCareOwnerDayRolloverAtCityClock,beginDetachedCompactCareWorkset} from '../independent-migration-stage.js';
import {compactOrdinarySocialScope} from './ordinary-social-scope.js';
import {assertCanonicalSocialGraph} from './social-graph-inverse.js';
import {advanceHouseholdRuntime} from '../household.js';
import {snapshotIndependentHousehold} from '../resident-registry.js';
import {captureNativeEffectOwner} from './native-effect-owner.js';
import {normalizeLibrarySchema} from '../character-library.js';
import {createProspectiveResidentialGeometry,restoreCompactResidentialWorld,compactNativeLotView} from './native-lot.js';
import {furnitureActionApproach,resolveActionFurniture} from '../furniture-catalog.js';
import {BED_SLOTS} from '../bed-layout.js';
import {furniturePoint} from '../furniture-transform.js';

const own=(o,k)=>Object.hasOwn(o,k);
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const copy=o=>JSON.parse(JSON.stringify(o));
const need=(v,why)=>{if(!v)throw Error(why);};
const equal=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equal(x,b[i]))||
 record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k]));
const same=(a,b,why)=>need(equal(a,b),why);
const ok=r=>{need(r?.ok===true,r?.reason??'city3-unqualified');return r;};
const sorted=a=>[...a].sort();
function freeze(o){
 if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o);}
 return o;
}
const guarded=fn=>{try{return fn();}catch(e){return Object.freeze({ok:false,reason:/^(city3-|city-|checkpoint-)/.test(e?.message??'')?e.message:'city3-unqualified'});}};
const GLOBAL_SYSTEMS=['calendar','sportsWorld','socialGraph','artMarket'];
const LOCAL_SYSTEMS=['career','recruitment','actionQueues','travelGroups'];
const ALLOC=[['career','nextEmploymentId'],['recruitment','nextApplicationId']];
const STATE_LIMIT=8_000_000;
// Detached snapshot provenance only; not a current storage lease or command capability.
const checkedOwnerStates=new WeakMap();
function jsonTree(o,depth=0,budget={nodes:0}){
 need(++budget.nodes<=500000&&depth<=40,'city3-json-bounds');
 if(o===null||typeof o==='boolean')return;
 if(typeof o==='string'){need(o.length<=100000,'city3-string-bounds');return;}
 if(typeof o==='number'){need(Number.isFinite(o),'city3-nonfinite');return;}
 need(Array.isArray(o)||record(o),'city3-json-tree');
 for(const [k,v] of Object.entries(o)){need(k.length<=300&&!['__proto__','constructor','prototype'].includes(k),'city3-property');jsonTree(v,depth+1,budget);}
}
function insert(map,key,value,reason){need(!own(map,key)&&!['__proto__','constructor','prototype'].includes(key),reason);map[key]=value;}
const merge=(dst,src,why)=>{for(const [k,v] of Object.entries(src))insert(dst,k,v,why);};
const pick=(map,keys)=>Object.fromEntries(keys.map(k=>{need(own(map,k),'city3-missing-row');return [k,map[k]];}));
const select=(map,predicate)=>Object.fromEntries(Object.entries(map).filter(([k])=>predicate(k)));
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
function selected(bytes,topology){
 need(topology?.spatial,'city3-selected-spatial-required');
 const parsed=parseCityEnvelope(bytes,topology.catalog,topology.mapping,undefined,topology.spatial);
 need(parsed.ok&&parsed.envelope.schema===2&&parsed.envelope.state.schema===2,'city3-selected-city2-required');
 return parsed;
}
function commonCatalog(parsed,catalog){
 const old=parsed.binding.catalog,next=ok(catalogSnapshot(catalog)).value;
 need(old.cityId===next.cityId&&next.revision>=old.revision,'city3-catalog-revision');
 same(next.legacyMappings,old.legacyMappings,'city3-legacy-mapping');
 for(const k of ['districts','lots','portals','edges'])for(const row of old[k])
  same(next[k].find(x=>x.id===row.id),row,'city3-origin-catalog-changed');
 if(next.revision===old.revision)same(next,old,'city3-unversioned-catalog-change');
 return {cityId:next.cityId,revision:next.revision};
}
function addressOf(state,hid){
 const ds=Object.entries(state.dwellings).filter(([,d])=>d.householdId===hid);
 need(ds.length===1,'city3-dwelling-owner');
 const [dwellingId,d]=ds[0];return {householdId:hid,dwellingId,lotId:d.lotId};
}
function originSlice(parsed,state=parsed.envelope.state){
 const restored=ok(restoreCityPartition(state,parsed.binding,parsed.intake)),d=createPopulationDirectory(restored.root);
 return {address:{householdId:parsed.binding.mapping.householdId,dwellingId:parsed.binding.mapping.dwellingId,lotId:parsed.binding.mapping.lotId},
  state:copy(state),layout:restored.layout,identities:copy(d.list()),referenceOnlyIds:[...d.referenceOnlyIds]};
}
function edgeOwned(edge,owner,lookup,keys){
 return keys.every(k=>lookup[edge[k]]===owner);
}
// Scan actual retained employment/application identifiers including archived
// rows and historical proof-only IDs; local counters are never city authority.
function proofIds(s,kind){
 const ids=new Set(),re=kind==='employment'?/^e([1-9]\d{0,8})(?:@\d+@\d+(?:#work)?)?$/:/^a([1-9]\d{0,8})$/;
 function walk(v){
  if(typeof v==='string'){const m=re.exec(v);if(m)ids.add(Number(m[1]));return;}
  if(v&&typeof v==='object')for(const [k,x] of Object.entries(v)){walk(k);walk(x);}
 }
 const p=s.personRows;
 if(kind==='employment'){
  for(const key of ['careerContract','careerHistory','careerIncidents','careerGoals'])walk(p[key]);
  walk(s.systems.career?.settlementIds);walk(s.systems.career?.incidentIds);
  for(const h of Object.values(s.households))for(const x of h.financialHistory?.entries??[]){
   if(['salary','paid-leave'].includes(x.payload.kind)){walk(x.payload.sourceId);walk(x.payload.id.replace(/^salary:/,''));}
  }
 }else{walk(p.recruitmentApplication);walk(p.recruitmentHistory);}
 for(const profile of Object.values(s.registry.characterLibrary?.profilesById??{})){
  const a=profile.lifeArchive?.rows;if(!a)continue;
  if(kind==='employment')for(const key of ['careerContract','careerHistory','careerIncidents','careerGoals'])walk(a[key]);
  else{walk(a.recruitmentApplication);walk(a.recruitmentHistory);}
 }
 return ids;
}
function compose(slices,parsed,catalog){
 const origin=parsed.binding.mapping.householdId,scope=commonCatalog(parsed,catalog);
 need(slices.length>=1,'city3-no-owners');
 const ordered=[...slices].sort((a,b)=>a.address.householdId<b.address.householdId?-1:1);
 const first=ordered[0].state;
 const state={schema:3,catalog:scope,clock:copy(first.clock),control:{householdId:origin},
  registry:{nextResidentSerial:3,linksByResident:{},kinship:[],allocators:{},identityHistoryOwner:{},referenceOwner:{}},
  people:{},personRows:{},households:{},dwellings:{},lots:{},systems:{}};
 const R=state.registry,identities=[],employment=new Map(),application=new Map(),graph={schema:1,persons:[],nextSeq:1,pairs:{},lifeStages:{},familyLinks:[]};
 const families=new Map();
 for(const slice of ordered){
  const old=copy(slice.state),{householdId:hid,dwellingId:did,lotId:lid}=slice.address;
  need(!own(state.households,hid),'city3-duplicate-household');
  need(!own(state.dwellings,did),'city3-duplicate-dwelling');
  need(!own(state.lots,lid),'city3-duplicate-lot');
  need(exact(old.households,[hid])&&exact(old.dwellings,[did])&&exact(old.lots,[lid])&&old.dwellings[did].householdId===hid&&old.dwellings[did].lotId===lid&&old.control.householdId===hid,'city3-owner-link');
  same(old.clock,state.clock,'city3-common-clock');
  for(const row of slice.identities){
   need(!own(R.referenceOwner,row.id),'city3-known-reference-collision');
   insert(R.identityHistoryOwner,row.id,hid,'city3-duplicate-known-person');
   if(row.familyId!==null){need(!families.has(row.familyId)||families.get(row.familyId)===hid,'city3-cross-household-family-pending');families.set(row.familyId,hid);}
   need(row.dwellingId===null||row.dwellingId===did,'city3-foreign-residence');
   const serial=/^resident_(\d+)$/.exec(row.id);
   if(serial)R.nextResidentSerial=Math.max(R.nextResidentSerial,Number(serial[1])+1);
   identities.push(row);
  }
  for(const id of slice.referenceOnlyIds){
   need(!own(R.identityHistoryOwner,id),'city3-known-reference-collision');
   insert(R.referenceOwner,id,hid,'city3-duplicate-reference');
   const serial=/^resident_(\d+)$/.exec(id);
   if(serial)R.nextResidentSerial=Math.max(R.nextResidentSerial,Number(serial[1])+1);
  }
  const lookup={...R.identityHistoryOwner,...R.referenceOwner},belongs=id=>lookup[id]===hid;
  const r=old.registry;
  R.nextResidentSerial=Math.max(R.nextResidentSerial,r.nextResidentSerial);
  merge(state.people,old.people,'city3-duplicate-person');merge(R.linksByResident,r.linksByResident,'city3-duplicate-link');
  need(r.kinship.every(e=>edgeOwned(e,hid,lookup,['fromId','toId'])),'city3-cross-household-kinship-pending');R.kinship.push(...r.kinship);
  for(const [key,rows] of Object.entries(old.personRows)){
   need(Object.keys(rows).every(belongs),'city3-person-table-owner');
   if(!own(state.personRows,key))state.personRows[key]={};
   merge(state.personRows[key],rows,'city3-duplicate-person-row');
  }
  for(const [key,field] of [['characterLibrary','profilesById'],['deletedCharacters','byId']]){
   if(!own(r,key))continue;
   if(!own(R,key))R[key]={schema:r[key].schema,[field]:{}};
   R[key].schema=Math.max(R[key].schema,r[key].schema);
   need(Object.keys(r[key][field]).every(belongs),'city3-registry-row-owner');
   merge(R[key][field],r[key][field],'city3-duplicate-registry-row');
  }
  if(own(r,'dormantKinship')){
   need(r.dormantKinship.edges.every(e=>edgeOwned(e,hid,lookup,['fromId','toId'])),'city3-cross-household-kinship-pending');
   if(!own(R,'dormantKinship'))R.dormantKinship={schema:1,edges:[]};
   R.dormantKinship.edges.push(...r.dormantKinship.edges);
  }
  const local={},globalFields=[],allocators={};
  for(const [key,value] of Object.entries(old.systems)){
   if(GLOBAL_SYSTEMS.includes(key)){
    globalFields.push(key);
    if(key!=='socialGraph'){
     if(own(state.systems,key))same(state.systems[key],value,'city3-common-'+key);
     else state.systems[key]=value;
    }
   }else if(LOCAL_SYSTEMS.includes(key))local[key]=value;
   else throw Error('city3-unclassified-system');
  }
  const g=old.systems.socialGraph;
  need(g?.schema===1&&g.persons.every(belongs)&&Object.keys(g.lifeStages).every(belongs)&&Object.values(g.pairs).every(p=>p.ids.every(belongs))&&g.familyLinks.every(e=>edgeOwned(e,hid,lookup,['from','to'])),'city3-graph-owner');
  graph.nextSeq=Math.max(graph.nextSeq,g.nextSeq);graph.persons.push(...g.persons);graph.familyLinks.push(...g.familyLinks);
  merge(graph.pairs,g.pairs,'city3-duplicate-pair');merge(graph.lifeStages,g.lifeStages,'city3-duplicate-life-stage');
  if(own(g,'reputation')){
   need(exact(g.reputation,['schema','byPair'])&&g.reputation.schema===1&&record(g.reputation.byPair),
    'city3-reputation-shape');
   if(!own(graph,'reputation'))graph.reputation={schema:1,byPair:{}};
   for(const [key,rows] of Object.entries(g.reputation.byPair)){
    let pair;try{pair=JSON.parse(key);}catch{throw Error('city3-reputation-owner');}
    need(Array.isArray(pair)&&pair.length===2&&pair[0]!==pair[1]&&JSON.stringify(pair)===key&&pair.every(belongs)&&
     Array.isArray(rows)&&rows.length>0&&rows.every(row=>Array.isArray(row)&&
      (row.length===3||row.length===7&&belongs(row[3])&&belongs(row[4]))),'city3-reputation-owner');
    insert(graph.reputation.byPair,key,rows,'city3-reputation-duplicate');
   }
  }
  for(const [system,field] of ALLOC){
   if(!own(local,system))continue;
   const n=local[system][field];need(Number.isSafeInteger(n)&&n>=1,'city3-allocator-missing');
   allocators[field]=n;delete local[system][field];
   const proofs=proofIds(old,system==='career'?'employment':'application'),seen=system==='career'?employment:application;
   let next=n;
   for(const id of proofs){need(!seen.has(id)||seen.get(id)===hid,'city3-'+(system==='career'?'employment':'application')+'-collision');seen.set(id,hid);next=Math.max(next,id+1);}
   R.allocators[field]=Math.max(R.allocators[field]??1,next);
  }
  const {householdId:_,...nativeControl}=old.control;
  state.households[hid]={nativeSchema:old.schema,nativeFields:old.nativeFields,nativePersonOrder:Object.keys(old.people),
   nativeControl,domains:old.households[hid],systems:local,histories:old.histories,
   // Field inventories represent key sets, not native execution order. Lowering may rebuild objects in another insertion order.
   projection:{nextResidentSerial:r.nextResidentSerial,allocators,globalFields:sorted(globalFields),personTables:sorted(Object.keys(old.personRows)),
    graph:{persons:g.persons,pairKeys:Object.keys(g.pairs),stageKeys:Object.keys(g.lifeStages),nextSeq:g.nextSeq},
    librarySchema:r.characterLibrary?.schema??null}};
  state.dwellings[did]=old.dwellings[did];state.lots[lid]=old.lots[lid];
 }
 need(own(state.households,origin),'city3-origin-owner');
 need(R.nextResidentSerial<=100000000&&Object.values(R.allocators).every(n=>n<=999999999),'city3-allocator-exhausted');
 need(new Set(graph.persons).size===graph.persons.length&&graph.persons.length<=MAX_PEOPLE&&Object.keys(graph.pairs).length<=MAX_PAIRS&&graph.familyLinks.length<=2048,'city3-graph-bounds');
 state.systems.socialGraph=graph;
 // Each owner has already passed its complete native inverse. The combined
 // graph needs its own inverse too: foreign retained sequence collisions or
 // aggregate reputation limits must never be hidden by per-owner validity.
 const allowed=new Set();
 for(const slice of slices){
  const layout=slice.layout,history={characterLibrary:layout.shared.characterLibrary,deletedCharacters:layout.shared.deletedCharacters};
  for(const id of [...Object.keys(layout.people),...archivedResidentIds(history),...deletedResidentIds(history)])allowed.add(id);
 }
 assertCanonicalSocialGraph(graph,state.clock.minutes,[...allowed]);
 const directory=indexPopulationIdentities(identities,{activeDwellingId:parsed.binding.mapping.dwellingId,referenceIds:graph.persons,
  kinship:[...R.kinship,...(R.dormantKinship?.edges??[])]});
 same(sorted(directory.referenceOnlyIds),sorted(Object.keys(R.referenceOwner)),'city3-directory-references');
 for(const [hid,h] of Object.entries(state.households)){
  const {dwellingId}=addressOf(state,hid);
  const localIds=directory.getDwellingResidents(dwellingId);
  need(localIds.length>=1&&localIds.length<=4&&localIds.includes(h.nativeControl.selectedId),'city3-household-membership');
 }
 jsonTree(state);need(JSON.stringify(state).length<=STATE_LIMIT,'city3-state-size');
 return state;
}
// External assembly keeps the historical import restriction. Current cold
// composition is structural validation, never evidence of native execution.
function assembleInitial(slices,parsed,catalog){
 need(slices.filter(s=>s.state.systems.socialGraph.nextSeq>1).length<=1,'city3-social-history-collision');
 return compose(slices,parsed,catalog);
}
function lower(state,hid){
 const h=state.households[hid],a=addressOf(state,hid),R=state.registry,p=h.projection;
 const belongs=id=>R.identityHistoryOwner[id]===hid,graphOwner=id=>belongs(id)||R.referenceOwner[id]===hid;
 need(exact(h,['nativeSchema','nativeFields','nativePersonOrder','nativeControl','domains','systems','histories','projection']),'city3-household-shape');
 const people=pick(state.people,h.nativePersonOrder);
 need(Object.keys(people).every(belongs),'city3-person-owner');
 const registry={nextResidentSerial:p.nextResidentSerial,linksByResident:pick(R.linksByResident,h.nativePersonOrder),
  kinship:R.kinship.filter(e=>belongs(e.fromId)&&belongs(e.toId))};
 if(h.nativeFields.includes('characterLibrary'))registry.characterLibrary={schema:p.librarySchema,profilesById:select(R.characterLibrary.profilesById,belongs)};
 if(h.nativeFields.includes('deletedCharacters'))registry.deletedCharacters={schema:1,byId:select(R.deletedCharacters.byId,belongs)};
 if(h.nativeFields.includes('dormantKinship'))registry.dormantKinship={schema:1,edges:R.dormantKinship.edges.filter(e=>belongs(e.fromId)&&belongs(e.toId))};
 const personRows={};for(const k of p.personTables)personRows[k]=select(state.personRows[k],belongs);
 const systems=copy({...pick(state.systems,p.globalFields.filter(k=>k!=='socialGraph')),...h.systems});
 const g=state.systems.socialGraph;
 systems.socialGraph={schema:1,persons:p.graph.persons,nextSeq:p.graph.nextSeq,pairs:pick(g.pairs,p.graph.pairKeys),
  lifeStages:pick(g.lifeStages,p.graph.stageKeys),familyLinks:g.familyLinks.filter(e=>graphOwner(e.from)&&graphOwner(e.to))};
 if(own(g,'reputation')){
  const rows=select(g.reputation.byPair,key=>{
   let pair;try{pair=JSON.parse(key);}catch{throw Error('city3-reputation-owner');}
   return Array.isArray(pair)&&pair.length===2&&pair.every(graphOwner);
  });
  if(Object.keys(rows).length)systems.socialGraph.reputation={schema:1,byPair:rows};
 }
 for(const [system,field] of ALLOC){
  if(own(systems,system)){
   need(own(p.allocators,field)&&!own(systems[system],field),'city3-allocator-scope');systems[system][field]=p.allocators[field];
  }else need(!own(p.allocators,field),'city3-orphan-allocator');
 }
 return {schema:h.nativeSchema,nativeFields:h.nativeFields,clock:state.clock,control:{householdId:hid,...h.nativeControl},registry,
  people,personRows,households:{[hid]:h.domains},dwellings:{[a.dwellingId]:state.dwellings[a.dwellingId]},
  lots:{[a.lotId]:state.lots[a.lotId]},systems,histories:h.histories};
}
/** Residence and physical presence are distinct. An old WORLD03 preview
 * is not a permanent invitation into an occupied private parcel. Only
 * actual current native actor/queue/travel records are examined here.
 * Historical route edges are conservatively retained as reservations
 * until their active travel action completes; nothing is cancelled.
 */
function foreignOccupiedLots(state){
 return new Set(Object.values(state.dwellings).filter(d=>d.householdId!==state.control.householdId).map(d=>d.lotId));
}
function controlledLotConflict(layout,spatial,closed){
 const portalTouches=id=>closed.has(spatialPortal(spatial,id)?.lotId);
 const edgeTouches=id=>{
  const edge=spatialEdge(spatial,id)?.edge;
  return Boolean(edge&&(portalTouches(edge.from)||portalTouches(edge.to)));
 };
 for(const [id,row] of Object.entries(layout.people)){
  if(layout.linksByResident[id].dwellingId!==layout.activeDwellingId)continue;
  const a=row.actor,p=a.place;
  if(p?.kind==='lot'&&closed.has(p.lotId)||p?.kind==='street'&&edgeTouches(p.edgeId))return true;
  if(a.action?.id==='travel'&&(portalTouches(a.action.fromPortalId)||portalTouches(a.action.toPortalId)||
     a.action.edgeIds.some(edgeTouches)))return true;
 }
 return Object.values(layout.shared.travelGroups?.byId??{}).some(g=>portalTouches(g.toPortalId));
}
/** Internal derived planning geometry for the exact controlled owner.
 * This only narrows the existing preview access; it does not mint a write
 * token, expose private native worlds, or allow control of a neighbor.
 * The City2 recovery binding and original topology are never changed.
 */
export function deriveCity3ControlledAccess(state,layout,topology){
 return guarded(()=>{
  need(state?.control?.householdId===topology?.mapping?.householdId&&
   layout?.activeDwellingId===topology.mapping.dwellingId&&layout.schema===2,
   'city3-access-context');
  const occupied=new Set(Object.values(state.dwellings).map(d=>d.lotId)),closed=foreignOccupiedLots(state);
  need(!controlledLotConflict(layout,topology.spatial,closed),'city3-private-lot-conflict');
  const raw=copy(topology.spatial);
  raw.lotAccess=raw.lotAccess.map(row=>closed.has(row.lotId)?{lotId:row.lotId,access:'closed'}:row);
  const spatial=ok(createSpatialGeometry(topology.catalog,raw)).spatial;
  // Only public parcel-level metadata is exposed to the UI-facing reader.
  const lots=raw.lotAccess.map(row=>({lotId:row.lotId,
   occupancy:occupied.has(row.lotId)?'occupied':'vacant',
   access:closed.has(row.lotId)?'private':row.access,
   canEnter:canEnterSpatialLot(spatial,row.lotId)}));
  return Object.freeze({ok:true,spatial,lots:freeze(lots)});
 });
}
function checkState(state,parsed,catalog,topology,reuse=null){
 jsonTree(state);
 need(state.schema===3&&state.control.householdId===parsed.binding.mapping.householdId,'city3-control-owner');
 same(state.catalog,commonCatalog(parsed,catalog),'city3-catalog-pin');
 const origin=state.control.householdId,slices=[];
 for(const hid of sorted(Object.keys(state.households))){
  const address=addressOf(state,hid),old=lower(state,hid);
  // Only private callers pass freshly, strictly restored slices from this
  // same projection. Prove exact lowered value AND native input byte order
  // before skipping a duplicate restore. A mismatch takes the cold path.
  const prior=reuse?.slices.get(hid);
  if(prior&&equal(address,prior.address)&&equal(old,prior.state)){
   const match=hid===origin?sameCityPartitionNativeInput(old,prior.state,parsed.binding,parsed.intake):
    sameDetachedOwnerSliceNativeInput(old,prior.state,catalog,address,topology);
   if(match.ok&&match.same===true){
    slices.push(prior);reuse.reused++;continue;
   }
  }
  if(reuse)reuse.cold++;
  if(hid===origin)slices.push(originSlice(parsed,old));
  else slices.push({address,...ok(restoreDetachedOwnerSlice(old,catalog,address,topology))});
 }
 const canonical=compose(slices,parsed,catalog);
 same(state,canonical,'city3-partition-inverse');
 // Structural validity alone cannot admit a visitor or reserved route
 // through another household's private lot.
 need(!controlledLotConflict(slices.find(s=>s.address.householdId===origin).layout,
  topology.spatial,foreignOccupiedLots(canonical)),'city3-private-lot-conflict');
 const result=Object.freeze({ok:true,state:freeze(copy(state)),layouts:freeze(Object.fromEntries(slices.map(s=>[s.address.householdId,copy(s.layout)])))});
 checkedOwnerStates.set(result,{topology,catalog});
 return result;
}
function decode(bytes){need(typeof bytes==='string'&&bytes.length<=STATE_LIMIT,'city3-state-size');let x;try{x=JSON.parse(bytes);}catch{throw Error('city3-state-json');}return x;}
/** Pure assembly from strict native data, not a population or save command. */
export function assembleCityOwnerState(sourceBytes,topology,{catalog=topology?.catalog,neighbors=[]}={}){
 return guarded(()=>{
  const parsed=selected(sourceBytes,topology),first=originSlice(parsed);
  need(Array.isArray(neighbors),'city3-neighbors');
  const slices=[first,...neighbors.map(n=>{need(exact(n,['address','bytes']),'city3-neighbor-shape');return {address:copy(n.address),...ok(partitionDetachedOwnerSlice(n.bytes,catalog,n.address,topology))};})];
  const state=assembleInitial(slices,parsed,catalog),checked=checkState(state,parsed,catalog,topology);
  for(const slice of slices)same(checked.layouts[slice.address.householdId],slice.layout,'city3-native-inverse');
  return Object.freeze({ok:true,state:checked.state,bytes:JSON.stringify(checked.state)});
 });
}
/** The selected origin is used only for the existing immutable legacy intake
 * and trusted spatial inverse. Structural validity is NOT save provenance. */
export function restoreCityOwnerState(sourceBytes,candidateBytes,topology,catalog=topology?.catalog){
 return guarded(()=>checkState(decode(candidateBytes),selected(sourceBytes,topology),catalog,topology));
}
function oneOriginSocialPredecessor(previous,parsed){
 const floor=parsed.envelope.state.systems.socialGraph.nextSeq,current=previous.state.systems.socialGraph.nextSeq;
 need(Number.isSafeInteger(floor)&&floor>=1&&current>=floor,'city3-social-origin-floor');
 for(const [hid,layout] of Object.entries(previous.layouts))if(hid!==previous.state.control.householdId){
  const counter=layout.shared.socialGraph.nextSeq;
  need((counter===1||counter>=floor)&&counter<=current,'city3-social-origin-floor');
  assertNativeSocialOriginFloor(layout,floor);
 }
 return freeze({ok:true,originFloor:floor,currentCounter:current});
}
/** Read-only eligibility discriminator. Its data result grants no preview,
 * native-output provenance, selected session, root or write authority. */
export function qualifyCity3OrdinarySocialPredecessor(sourceBytes,previousStateBytes,topology,catalog=topology?.catalog){
 return guarded(()=>{
  const parsed=selected(sourceBytes,topology),previous=checkState(decode(previousStateBytes),parsed,catalog,topology);
  return oneOriginSocialPredecessor(previous,parsed);
 });
}
function controlledOrdinarySocialHost(layout,lotId){
 const s=layout.shared,ids=Object.keys(layout.people),q=s.actionQueues;
 return layout.schema===2&&!layout.autonomyEnabled&&ids.length===2&&ids.every(id=>['alex','mira'].includes(id)&&
  layout.linksByResident[id]?.dwellingId===layout.activeDwellingId&&layout.people[id].visual.kind==='legacy'&&
  layout.people[id].actor.place?.kind==='lot'&&layout.people[id].actor.place.lotId===lotId&&
  layout.people[id].actor.autonomy?.enabled===false&&!layout.people[id].actor.action&&!layout.people[id].actor.activitySession&&s.careerSystem?.byResident?.[id]===null&&
  !s.recruitmentSystem?.byResident?.[id])&&
  !s.socialAction&&!s.additionalSocial&&!s.phoneCalls?.active&&!s.sportsSharedWatch?.active&&
  !s.familyPlans?.plans?.length&&!s.familyPlans?.mealTracks?.length&&!Object.keys(s.travelGroups?.byId??{}).length&&
  Object.keys(s.world.outdoors?.gardens??{}).length===0&&
  s.homeMarket?.orders?.length===0&&s.kitchen?.deliveries?.length===0&&s.kitchen?.pantryDeliveries?.length===0&&
  Object.values(q.byResident).every(rows=>!rows.length)&&Object.values(q.blockedByResident).every(rows=>!rows.length);
}
function socialAllocationInterval(before,after,seed){
 need(Number.isSafeInteger(after.nextSeq)&&after.nextSeq>=seed&&after.nextSeq<=1e9,'city3-social-allocation-counter');
 const old=new Map(Object.values(before.pairs).flatMap(p=>p.events).map(e=>[e.seq,e])),allocated=[];
 for(const pair of Object.values(after.pairs))for(const e of pair.events){
  if(old.has(e.seq))same(e,old.get(e.seq),'city3-social-retained-event-changed');
  else{need(e.seq>=seed&&e.seq<after.nextSeq,'city3-social-allocation-interval');allocated.push(e.seq);}
 }
 return {start:seed,end:after.nextSeq,retainedNewSequences:allocated.sort((a,b)=>a-b)};
}
function ordinarySocialOwners(sourceBytes,previousStateBytes,topology,catalog,mixed=false){
  need(catalog===topology?.catalog,'city3-social-step-catalog');
  const parsed=selected(sourceBytes,topology),previous=checkState(decode(previousStateBytes),parsed,catalog,topology);
  oneOriginSocialPredecessor(previous,parsed);
  const old=previous.state,hid=old.control.householdId,others=sorted(Object.keys(old.households).filter(id=>id!==hid));
  const layout=previous.layouts[hid];
  need(controlledOrdinarySocialHost(layout,topology.mapping.lotId)&&
   (mixed||others.length===2&&others.every(id=>compactOrdinarySocialScope(previous.layouts[id]))),
   'city3-social-step-scope');
  return {parsed,previous,old,hid,others,layout};
}
function readSocialCommand(kind,value){
 const keys=kind==='enqueue'?['householdId','initiator','partner','actionId']:['householdId','residentId'];
 const reason='city3-social-command-request';
 need((kind==='enqueue'||kind==='cancel')&&record(value),reason);
 const fields=Object.getOwnPropertyDescriptors(value);
 need(Reflect.ownKeys(fields).length===keys.length,reason);
 const command={};
 for(const k of keys){
  const d=fields[k];
  need(own(fields,k)&&d.enumerable&&own(d,'value')&&typeof d.value==='string',reason);
  command[k]=d.value;
 }
 return command;
}
export function projectCity3OrdinarySocialCommand(sourceBytes,previousStateBytes,topology,kind,value,catalog=topology?.catalog){
 return guarded(()=>{
  const cmd=readSocialCommand(kind,value),id=cmd.householdId;
  const {parsed,previous,old,others}=ordinarySocialOwners(sourceBytes,previousStateBytes,topology,catalog);
  need(!old.clock.paused&&others.includes(id),'city3-social-command-scope');
  const raw=JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout:previous.layouts[id]});
  const native=applyCompactOrdinarySocialCommand(raw,{topology,address:addressOf(old,id)},kind,
   kind==='enqueue'?cmd.initiator:cmd.residentId,cmd.partner,cmd.actionId);
  if(!native.ok)return freeze({ok:false,reason:native.reason,nativeFailure:native,householdId:id});
  const layouts={...previous.layouts,[id]:native.layout};
  const made=projectCheckedOwnerLayouts(parsed,previous,layouts,topology,catalog);
  same(made.layouts,layouts,'city3-social-command-inverse');
  same(made.state.systems.socialGraph,old.systems.socialGraph,'city3-social-command-graph');
  return freeze({ok:true,state:made.state,bytes:JSON.stringify(made.state),layouts:made.layouts,
   summary:{qualificationOnly:true,steps:0,minutes:0,kind,householdId:id,task:native.task}});
 });
}
/** One pure detached all-owner ordinary phase. Inputs are structural data,
 * not write authority. The actual selected session must invoke this itself
 * and mint its own private preview; callers cannot submit this result. */
export function projectCity3OrdinarySocialStep(sourceBytes,previousStateBytes,topology,catalog=topology?.catalog){
 return projectSocialPhase(sourceBytes,previousStateBytes,topology,catalog,false);
}
export function projectCity3OrdinarySocialDayRollover(sourceBytes,previousStateBytes,topology,catalog=topology?.catalog){
 return projectSocialPhase(sourceBytes,previousStateBytes,topology,catalog,true);
}
// Detached same-day dispatch. Preserve the narrower ordinary and career
// contracts and select all roles from this exact checked predecessor.
export function projectCity3MixedStep(sourceBytes,previousStateBytes,topology,catalog=topology?.catalog){
 return projectSocialPhase(sourceBytes,previousStateBytes,topology,catalog,false,true);
}
function mixedDomains(previous,topology,others,after){
 const old=previous.state,origin=old.control.householdId,domains=new Map();
 need(!old.clock.paused&&others.length>=2&&after<=10000000&&
  Math.floor(old.clock.minutes/1440)===Math.floor(after/1440),'city3-mixed-step-scope');
 for(const id of [origin,...others]){
  const address=addressOf(old,id),made=ok(captureCity3CareerPolicy(previous,{householdId:id,...address}));
  const policy=ok(readCity3CareerPolicy(previous,made.policy)).summary;
  need(policy.disposition===(id===origin?'ordinary':'protected')&&policy.after===after,'city3-mixed-policy');
  if(id===origin)continue;
  const layout=previous.layouts[id],raw=JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout});
  const proof=ok(qualifyCompactMixedOwner(raw,{topology,address,after}));
  domains.set(id,proof.domain);
 }
 need(new Set(domains.values()).size>=2,'city3-mixed-step-scope');
 return domains;
}
function projectSocialPhase(sourceBytes,previousStateBytes,topology,catalog,rollover,mixed=false){
 let phase=null;
 const result=guarded(()=>{
  const {parsed,previous,old,hid,others,layout}=ordinarySocialOwners(sourceBytes,previousStateBytes,topology,catalog,mixed);
  const after=old.clock.minutes+.3;
  const domains=mixed?mixedDomains(previous,topology,others,after):null;
  if(old.clock.paused)return freeze({ok:true,state:previous.state,bytes:previousStateBytes,layouts:previous.layouts,
   eventsByOwner:Object.fromEntries([hid,...others].map(id=>[id,[]])),
   summary:{qualificationOnly:true,steps:0,minutes:0,ownerOrder:[hid,...others],allocationIntervals:{}}});
  need(Math.floor(old.clock.minutes/1440)+(rollover?1:0)===Math.floor(after/1440),'city3-social-step-scope');
  let next=old.systems.socialGraph.nextSeq;
  const access=ok(deriveCity3ControlledAccess(old,layout,topology)),seeded=copy(layout);
  seeded.shared.socialGraph.nextSeq=next;
  const root=ok(restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:2,layout:seeded}),{spatial:access.spatial})).root;
  same(snapshotIndependentHousehold(root),seeded,'city3-social-controlled-inverse');
  phase={householdId:hid,prior:seeded,observed:null,events:[]};
  let events;
  try{events=advanceHouseholdRuntime(root,.3,null,captureNativeEffectOwner(root,topology));}
  catch(e){
   try{phase.observed=snapshotIndependentHousehold(root);}catch{}
   phase.nativeReason=typeof e?.message==='string'?e.message:null;phase.eventsCompleteness='native-driver-threw-before-return';throw e;
  }
  const controlled=snapshotIndependentHousehold(root),layouts={[hid]:controlled},counts={[hid]:events.length},outputs={[hid]:copy(events)};
  phase.observed=controlled;phase.events=copy(events);
  if(mixed)phase.eventsCompleteness='native-phase-returned';
  same(controlled.clock,{...old.clock,minutes:after},'city3-social-clock');
  same(controlled.shared.socialGraph,seeded.shared.socialGraph,'city3-social-controlled-graph');
  for(const key of ['calendar','artMarket'])same(controlled.shared[key],layout.shared[key],'city3-social-controlled-global');
  const intervals={[hid]:socialAllocationInterval(layout.shared.socialGraph,controlled.shared.socialGraph,next)};
  next=controlled.shared.socialGraph.nextSeq;
  for(const id of others){
   const local=previous.layouts[id],input=copy(local);input.shared.socialGraph.nextSeq=next;
   if(mixed)phase={householdId:id,prior:input,observed:null,events:[],eventsCompleteness:'native-phase-not-confirmed',
    completed:{layouts,eventsByOwner:outputs}};
   const advance=mixed?advanceCompactMixedOwner:rollover?advanceCompactOrdinarySocialDayRolloverAtCityClock:advanceCompactOrdinarySocialAtCityClock;
   const stepped=advance(JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout:input}),
    {topology,address:addressOf(old,id),after,sportsWorld:controlled.shared.sportsWorld});
   phase={...(mixed?{completed:phase.completed}:{}),householdId:id,prior:input,observed:stepped.layout??stepped.observed??null,events:stepped.events??[],
    eventsCompleteness:stepped.ok?'native-phase-returned':stepped.eventsCompleteness??'native-phase-not-confirmed'};
   if(!stepped.ok)return freeze({ok:false,reason:stepped.reason,nativeFailure:stepped,phase});
   if(mixed){
    need(stepped.domain===domains.get(id)&&stepped.events.length===stepped.eventCount,'city3-mixed-phase');
    if(stepped.domain!=='social')same(stepped.layout.shared.socialGraph,input.shared.socialGraph,'city3-mixed-graph');
   }
   same(stepped.layout.clock,controlled.clock,'city3-social-clock');
   intervals[id]=socialAllocationInterval(local.shared.socialGraph,stepped.layout.shared.socialGraph,next);
   next=stepped.layout.shared.socialGraph.nextSeq;layouts[id]=stepped.layout;counts[id]=stepped.eventCount;outputs[id]=copy(stepped.events);
  }
  phase={stage:'all-owner-inverse',layouts,eventsByOwner:outputs};
  const made=projectCheckedOwnerLayouts(parsed,previous,layouts,topology,catalog);
  same(made.layouts,layouts,'city3-social-native-output-inverse');
  need(made.state.systems.socialGraph.nextSeq===next,'city3-social-canonical-counter');
  return freeze({ok:true,state:made.state,bytes:JSON.stringify(made.state),layouts:made.layouts,eventsByOwner:outputs,
   summary:{qualificationOnly:true,steps:1,minutes:.3,ownerOrder:[hid,...others],eventCounts:counts,allocationIntervals:intervals,
    ...(mixed?{domains:Object.fromEntries(domains)}:{})}});
 });
 return result.ok?result:freeze({...result,...(phase?{phase}:{} )});
}
export function prepareCityOwnerMigration(sourceBytes,topology){
 return assembleCityOwnerState(sourceBytes,topology);
}
export function verifyCityOwnerMigration(sourceBytes,candidateBytes,topology){
 return guarded(()=>{
  const expected=ok(prepareCityOwnerMigration(sourceBytes,topology)),candidate=decode(candidateBytes);
  same(candidate,expected.state,'city3-initial-image-mismatch');
  const checked=ok(restoreCityOwnerState(sourceBytes,candidateBytes,topology));
  return Object.freeze({ok:true,state:checked.state,layout:checked.layouts[topology.mapping.householdId]});
 });
}

/** B2b.2: reconstruct a candidate from exact per-owner native layouts.
 * Fixed owner address set only. No admission, live root adoption, tick, or
 * storage capability is granted by this structural projection. */
export function projectCityOwnerLayouts(sourceBytes,previousStateBytes,layouts,topology,catalog=topology?.catalog){
 return guarded(()=>{
  const parsed=selected(sourceBytes,topology),previous=checkState(decode(previousStateBytes),parsed,catalog,topology);
  const validated=projectCheckedOwnerLayouts(parsed,previous,layouts,topology,catalog);
  return Object.freeze({ok:true,state:validated.state,bytes:JSON.stringify(validated.state),layouts:validated.layouts});
 });
}

/** Only called with the exact checked predecessor from this module's
 * current detached computation; caller-supplied layouts still get the
 * entire new-state partition/native inverse and bounds checks. */
function projectCheckedOwnerLayouts(parsed,previous,layouts,topology,catalog,stats=null,careResults=null){
 const trusted=checkedOwnerStates.get(previous);
 need(trusted?.topology===topology&&trusted.catalog===catalog,'city3-checked-predecessor');
 const old=previous.state,ids=sorted(Object.keys(old.households));
 need(exact(layouts,ids),'city3-layout-owner-set');
 const slices=[];
 for(const hid of ids){
  const address=addressOf(old,hid),layout=layouts[hid];
  jsonTree(layout);
  let slice;
  if(hid===old.control.householdId){
   const made=ok(partitionNativeCheckpoint(layout,parsed.binding,parsed.intake));
   slice=originSlice(parsed,stats?city3ProjectionPartitionInput(made.state):made.state);
  }else{
   const bytes=JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout});
   if(stats){
    const result=ok(partitionDetachedOwnerSliceForCity3Projection(bytes,catalog,address,topology,careResults?.get(hid)??null));
    if(result.verifiedCompactInputReused===true)stats.careReused++;
    else stats.careCold++;
    const {verifiedCompactInputReused:_,...transport}=result;
    slice={address,...transport};
   }else slice={address,...ok(partitionDetachedOwnerSlice(bytes,catalog,address,topology))};
  }
  same(slice.layout,layout,'city3-projected-native-inverse');
  slices.push(slice);
 }
 const state=compose(slices,parsed,catalog);
 const reuse=stats?{slices:new Map(slices.map(s=>[s.address.householdId,s])),reused:0,cold:0}:null;
 const validated=checkState(state,parsed,catalog,topology,reuse);
 for(const hid of ids)same(validated.layouts[hid],layouts[hid],'city3-projected-native-inverse');
 if(reuse){stats.reused+=reuse.reused;stats.cold+=reuse.cold;}
 return validated;
}

/** Separate exact lifecycle transition; never used to bypass fixed-owner
 * continuation. Read the actual selected current draft and preserve all
 * existing native owner layouts apart from removal of that one profile.
 * New residence provisioning remains qualification-only and inactive.
 */
export function projectCity3DraftResidence(sourceBytes,previousStateBytes,topology,command,catalog=topology?.catalog){
 return guarded(()=>{
  need(exact(command,['id','lotId'])&&typeof command.id==='string'&&typeof command.lotId==='string','city3-residence-command');
  need(catalog===topology.catalog,'city3-residence-catalog-pending');
  const parsed=selected(sourceBytes,topology),previous=checkState(decode(previousStateBytes),parsed,catalog,topology);
  const old=previous.state,R=old.registry,origin=old.control.householdId,{id,lotId}=command;
  need(!own(old.lots,lotId)&&lotId!==topology.mapping.lotId,'city3-residence-lot-occupied');
  need(!controlledLotConflict(previous.layouts[origin],topology.spatial,new Set([lotId])),
   'city3-residence-lot-in-use');
  const profile=R.characterLibrary?.profilesById?.[id];
  need(profile&&R.identityHistoryOwner[id]===origin&&!own(profile,'lifeArchive')&&!own(old.people,id)&&
   !own(R.deletedCharacters?.byId??{},id)&&!own(R.referenceOwner,id),'city3-residence-unassigned-required');
  need(!old.systems.socialGraph.persons.includes(id)&&
   ![...R.kinship,...(R.dormantKinship?.edges??[])].some(e=>e.fromId===id||e.toId===id),
   'city3-residence-history-pending');
  const address={householdId:'residence-'+lotId,dwellingId:'home-'+lotId,lotId};
  need(!own(old.households,address.householdId)&&!own(old.dwellings,address.dwellingId),'city3-residence-address-collision');
  const layout=copy(previous.layouts[origin]),lib=layout.shared.characterLibrary;
  same(lib.profilesById[id],profile,'city3-residence-source-profile');
  delete lib.profilesById[id];normalizeLibrarySchema(lib);
  const globals=pick(old.systems,['calendar','sportsWorld',...(own(old.systems,'artMarket')?['artMarket']:[])]);
  const built=ok(prepareCompactDraftResidenceLayout({topology,address,profile,clock:old.clock,
   nextResidentSerial:R.nextResidentSerial,globals,allocators:R.allocators}));
  const made=ok(partitionNativeCheckpoint(layout,parsed.binding,parsed.intake));
  const slices=[originSlice(parsed,made.state)];
  for(const hid of sorted(Object.keys(old.households))){
   if(hid===origin)continue;
   const existing=addressOf(old,hid);
   slices.push({address:existing,...ok(restoreDetachedOwnerSlice(lower(old,hid),catalog,existing,topology))});
  }
  slices.push({address,...ok(partitionDetachedOwnerSlice(built.bytes,catalog,address,topology))});
  const checked=checkState(compose(slices,parsed,catalog),parsed,catalog,topology);
  for(const hid of Object.keys(old.households))same(checked.layouts[hid],hid===origin?layout:previous.layouts[hid],'city3-residence-existing-owner-changed');
  same(checked.layouts[address.householdId],built.layout,'city3-residence-new-owner-inverse');
  const next=checked.state;
  same(next.clock,old.clock,'city3-residence-clock');
  same(next.control,old.control,'city3-residence-control');
  same(next.registry.identityHistoryOwner,{...R.identityHistoryOwner,[id]:address.householdId},'city3-residence-identity-conservation');
  same(next.registry.referenceOwner,R.referenceOwner,'city3-residence-reference-conservation');
  same(next.registry.nextResidentSerial,R.nextResidentSerial,'city3-residence-id-allocation');
  same(next.registry.allocators,R.allocators,'city3-residence-allocator');
  same(next.people[id].identity,profile.identity,'city3-residence-identity');
  same(next.people[id].actor.personality,profile.personality,'city3-residence-personality');
  need(!own(next.registry.characterLibrary?.profilesById??{},id),'city3-residence-duplicate-profile');
  return Object.freeze({ok:true,state:next,bytes:JSON.stringify(next),layouts:checked.layouts,
   summary:freeze({id,...address,qualificationOnly:true,credits:0})});
 });
}

/** Separate never-lived draft join; fixed-owner continuation cannot move
 * provenance or change a native roster. No social namespace is opened here.
 */
export function projectCity3CompactDraftJoin(sourceBytes,previousStateBytes,topology,command,catalog=topology?.catalog){
 return guarded(()=>{
  need(exact(command,['id','lotId'])&&typeof command.id==='string'&&typeof command.lotId==='string','city3-join-command');
  need(catalog===topology.catalog,'city3-join-catalog-pending');
  const parsed=selected(sourceBytes,topology),previous=checkState(decode(previousStateBytes),parsed,catalog,topology);
  const old=previous.state,R=old.registry,origin=old.control.householdId,{id,lotId}=command;
  const occupied=Object.values(old.dwellings).filter(d=>d.lotId===lotId);
  need(occupied.length===1&&occupied[0].householdId!==origin,'city3-join-occupied-foreign-required');
  const target=occupied[0].householdId,address=addressOf(old,target);
  const profile=R.characterLibrary?.profilesById?.[id];
  need(profile&&!own(profile,'lifeArchive')&&R.identityHistoryOwner[id]===origin&&!own(old.people,id)&&
   !own(R.deletedCharacters?.byId??{},id)&&!own(R.referenceOwner,id),'city3-join-unassigned-required');
  need(!old.systems.socialGraph.persons.includes(id)&&
   ![...R.kinship,...(R.dormantKinship?.edges??[])].some(e=>e.fromId===id||e.toId===id),'city3-join-history-pending');
  const source=copy(previous.layouts[origin]),lib=source.shared.characterLibrary;
  same(lib.profilesById[id],profile,'city3-join-source-profile');
  delete lib.profilesById[id];normalizeLibrarySchema(lib);
  const local=previous.layouts[target],raw=JSON.stringify({kind:'mob-independent-checkpoint',schema:local.schema,layout:local});
  const built=ok(prepareCompactDraftJoinLayout(raw,{topology,address,profile,nextResidentSerial:R.nextResidentSerial}));
  const slices=[];
  for(const hid of sorted(Object.keys(old.households))){
   const a=addressOf(old,hid);
   if(hid===origin)slices.push(originSlice(parsed,ok(partitionNativeCheckpoint(source,parsed.binding,parsed.intake)).state));
   else if(hid===target)slices.push({address:a,...ok(partitionDetachedOwnerSlice(built.bytes,catalog,a,topology))});
   else slices.push({address:a,...ok(restoreDetachedOwnerSlice(lower(old,hid),catalog,a,topology))});
  }
  const checked=checkState(compose(slices,parsed,catalog),parsed,catalog,topology),next=checked.state;
  for(const hid of Object.keys(old.households))same(checked.layouts[hid],hid===origin?source:hid===target?built.layout:previous.layouts[hid],'city3-join-native-inverse');
  for(const key of ['clock','control','catalog','dwellings','lots'])same(old[key],next[key],'city3-join-fixed-'+key);
  same(sorted(Object.keys(old.households)),sorted(Object.keys(next.households)),'city3-join-owner-set');
  same(next.registry.identityHistoryOwner,{...R.identityHistoryOwner,[id]:target},'city3-join-identity-conservation');
  same(next.registry.referenceOwner,R.referenceOwner,'city3-join-reference-conservation');
  same(next.registry.nextResidentSerial,R.nextResidentSerial,'city3-join-id-allocation');
  same(next.registry.allocators,R.allocators,'city3-join-allocator');
  same(next.systems.socialGraph.nextSeq,old.systems.socialGraph.nextSeq,'city3-join-history-allocation');
  for(const key of ['calendar','sportsWorld','artMarket'])same(old.systems[key],next.systems[key],'city3-join-global-'+key);
  for(const [who,person] of Object.entries(old.people))same(person,next.people[who],'city3-join-existing-person');
  for(const [key,rows] of Object.entries(old.personRows))for(const [who,row] of Object.entries(rows))
   same(row,next.personRows[key]?.[who],'city3-join-existing-row');
  for(const hid of Object.keys(old.households))same(next.households[hid].nativePersonOrder,
   hid===target?[...old.households[hid].nativePersonOrder,id]:old.households[hid].nativePersonOrder,'city3-join-person-order');
  same(next.people[id].identity,profile.identity,'city3-join-identity');
  same(next.people[id].actor.personality,profile.personality,'city3-join-personality');
  need(!own(next.registry.characterLibrary?.profilesById??{},id),'city3-join-duplicate-profile');
  return Object.freeze({ok:true,state:next,bytes:JSON.stringify(next),layouts:checked.layouts,
   summary:freeze({id,...address,qualificationOnly:true,residents:Object.values(built.layout.linksByResident).filter(l=>l.dwellingId===address.dwellingId).length})});
 });
}

/** B2c.6: internal detached own-home planning context for a validated compact
 * resident. No executable root, current-storage authority, player command,
 * save capability or private map/UI projection. The scheduler must later
 * bind this snapshot to its actual selected transaction before executing.
 * The three-part address and resident identity are checked against canonical
 * ownership, not the public preview or a fabricated legacy mapping.
 */
export function captureCity3CompactHome(verified,request){
 return guarded(()=>{
  const trusted=checkedOwnerStates.get(verified);
  need(trusted&&exact(request,['householdId','dwellingId','lotId','residentId'])&&
   Object.values(request).every(v=>typeof v==='string'&&v.length>0),'city3-compact-home-context');
  const {state,layouts}=verified,{householdId:hid,dwellingId:did,lotId:lid,residentId:id}=request;
  need(hid!==state.control.householdId&&own(state.households,hid),'city3-compact-home-owner');
  const address=addressOf(state,hid),layout=layouts[hid];
  need(address.dwellingId===did&&address.lotId===lid&&layout?.activeDwellingId===did&&layout.schema===1,
   'city3-compact-home-address');
  need(own(state.registry.identityHistoryOwner,id)&&state.registry.identityHistoryOwner[id]===hid&&
   own(layout.people,id)&&layout.linksByResident[id]?.dwellingId===did&&
   state.registry.linksByResident[id]?.dwellingId===did&&state.people[id]?.clock?.kind==='shared',
   'city3-compact-home-resident');
  const made=ok(createProspectiveResidentialGeometry(trusted.topology,lid));
  const world=ok(restoreCompactResidentialWorld(layout.shared.world,made.geometry)).world;
  const local=compactNativeLotView(made.geometry,world),position=layout.people[id].actor.position;
  need(local&&local.localRoute(position,position)!==null,'city3-compact-home-position');
  const owner=freeze({schema:1,cityId:trusted.catalog.cityId,...address});
  const planFurniture=target=>guarded(()=>{
   need(exact(target,['lotId','kind','id','actionId','slot'])&&target.lotId===lid&&target.kind==='furniture'&&
    typeof target.id==='string'&&typeof target.actionId==='string','city3-compact-home-target');
   const item=resolveActionFurniture(world,target.actionId,target.id);
   need(item&&local.target({lotId:lid,kind:'furniture',id:target.id}),'city3-compact-home-target');
   let approach;
   if(target.actionId==='bed'){
    need(typeof target.slot==='string'&&own(BED_SLOTS,target.slot),'city3-compact-home-slot');
    const p=furniturePoint(world,'bed',BED_SLOTS[target.slot].approach,target.id);
    approach=p&&{x:p.x,z:p.z};
   }else{
    need(target.slot===null,'city3-compact-home-slot');
    approach=furnitureActionApproach(world,target.actionId,target.id);
   }
   const route=approach&&local.localRoute(position,approach);
   need(route,'city3-compact-home-route');
   return freeze({ok:true,residentId:id,owner,target:copy(target),approach,route});
  });
  return Object.freeze({ok:true,residentId:id,owner,planFurniture});
 });
}

/** B2c.7: internal, detached qualification only. No command/save authority
 * is acquired from this proof. The actual compact actor phase is exercised
 * without committing a new city image or advancing any other owner.
 */
export function qualifyCity3CompactHomeAction(verified,request,target){
 return guarded(()=>{
  const context=ok(captureCity3CompactHome(verified,request));
  const plan=ok(context.planFurniture(target));
  const trusted=checkedOwnerStates.get(verified);
  const layout=verified.layouts[context.owner.householdId];
  const address={householdId:context.owner.householdId,dwellingId:context.owner.dwellingId,lotId:context.owner.lotId};
  const bytes=JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout});
  const result=qualifyCompactLocalAction(bytes,{topology:trusted.topology,address,residentId:context.residentId,target:plan.target});
  need(result.ok,'city3-compact-local-'+(result.reason??'unqualified'));
  return result;
 });
}

/** B2c.9: one bounded common-time multi-owner step, derived from the exact
 * validated predecessor. Native roots are ephemeral inside this projection,
 * never simultaneously installed and never a second storage authority.
 * The controlled native driver advances the clock and league once. Compact
 * care consumes that clock/league through the qualified shared phase seam.
 * No general scheduler, NPC autonomy, player command or write capability.
 */
export function projectCity3CompactCareStep(sourceBytes,previousStateBytes,topology,catalog=topology?.catalog){
 return projectCity3CompactCareStepImpl(sourceBytes,previousStateBytes,topology,catalog,false);
}
/** B2c.17 qualification-only single day rollover. This deliberately does
 * not change the existing session operations or finite same-day sequence. */
export function projectCity3CompactCareDayRolloverStep(sourceBytes,previousStateBytes,topology,catalog=topology?.catalog){
 return projectCity3CompactCareStepImpl(sourceBytes,previousStateBytes,topology,catalog,true);
}
function projectCity3CompactCareStepImpl(sourceBytes,previousStateBytes,topology,catalog,rollover){
 return guarded(()=>{
  need(catalog===topology?.catalog,'city3-care-step-catalog');
  const parsed=selected(sourceBytes,topology),previous=checkState(decode(previousStateBytes),parsed,catalog,topology);
  // Preserve the qualified strict one-step path as an independent
  // composition reference for the optimized fixed-length sequence.
  const {made,summary}=advanceCheckedCareStep(previous,topology,layouts=>
   ok(projectCityOwnerLayouts(sourceBytes,previousStateBytes,layouts,topology,catalog)),null,rollover);
  return Object.freeze({ok:true,state:made.state,bytes:made.bytes,layouts:made.layouts,summary});
 });
}

function advanceCheckedCareStep(previous,topology,projectLayouts,working=null,rollover=false){
 const old=previous.state,ids=sorted(Object.keys(old.households)),hid=old.control.householdId;
 const before=old.clock.minutes,after=before+.3;
 need(!old.clock.paused&&ids.length>=2&&ids.length<=4&&
  (!rollover||working===null)&&Math.floor(before/1440)+(rollover?1:0)===Math.floor(after/1440),'city3-care-step-scope');
 const layout=previous.layouts[hid],s=layout.shared;
 const active=Object.keys(layout.people).filter(id=>layout.linksByResident[id]?.dwellingId===layout.activeDwellingId);
 const care=id=>['sofa','shower','toilet'].includes(id);
 need(layout.schema===2&&!layout.autonomyEnabled&&!s.socialAction&&!s.additionalSocial&&
  !s.phoneCalls?.active&&!s.sportsSharedWatch?.active&&!s.familyPlans?.mealTracks?.length&&
  !Object.keys(s.travelGroups?.byId??{}).length&&
  active.every(id=>{
   const a=layout.people[id].actor;
   return a.place?.kind==='lot'&&a.place.lotId===topology.mapping.lotId&&
    !a.activitySession&&(!a.action||!a.action.automatic&&care(a.action.id))&&
    s.careerSystem?.byResident?.[id]===null&&!s.recruitmentSystem?.byResident?.[id];
  })&&Object.values(s.actionQueues.byResident).every(rows=>rows.every(q=>q.type==='object'&&care(q.actionId)))&&
  Object.values(s.actionQueues.blockedByResident).every(rows=>!rows.length),'city3-care-step-controlled-scope');
 // A retained root is confined to the bounded detached sequence. No
 // residence/topology change can borrow its access context or owner token.
 if(working)same(working.dwellings,old.dwellings,'city3-care-workset-dwellings');
 const access=ok(deriveCity3ControlledAccess(old,layout,topology));
 let root=working?.controlled;
 if(!root){
  root=ok(restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout}),{spatial:access.spatial})).root;
  if(working)working.controlled=root;
 }
 const owner=captureNativeEffectOwner(root,topology);
 same(snapshotIndependentHousehold(root),layout,'city3-care-step-controlled-inverse');
 const events=advanceHouseholdRuntime(root,.3,null,owner);
 const controlled=snapshotIndependentHousehold(root);
 same(controlled.clock,{...old.clock,minutes:after},'city3-care-step-clock');
 for(const key of ['calendar','socialGraph','artMarket'])
  same(controlled.shared[key],s[key],'city3-care-step-global-domain');
 const layouts={[hid]:controlled},counts={[hid]:events?.length??0},careResults=working?new Map():null;
 for(const id of ids){
  if(id===hid)continue;
  const address=addressOf(old,id),local=previous.layouts[id];
  let stepped;
  if(working){
   let entry=working.neighbors.get(id);
   if(!entry){
    const made=beginDetachedCompactCareWorkset(JSON.stringify({kind:'mob-independent-checkpoint',schema:local.schema,layout:local}),{topology,address});
    need(made.ok,'city3-care-step-'+(made.reason??'neighbor-unqualified'));
    entry={address,layout:local,workset:made};working.neighbors.set(id,entry);
   }
   same(entry.address,address,'city3-care-workset-address');
   same(entry.layout,local,'city3-care-workset-predecessor');
   stepped=entry.workset.next(after,controlled.shared.sportsWorld);
   if(stepped.ok)entry.layout=stepped.layout;
  }else{
   const advance=rollover?advanceCompactCareOwnerDayRolloverAtCityClock:advanceCompactCareOwnerAtCityClock;
   stepped=advance(JSON.stringify({kind:'mob-independent-checkpoint',schema:local.schema,layout:local}),
    {topology,address,after,sportsWorld:controlled.shared.sportsWorld});
  }
  need(stepped.ok,'city3-care-step-'+(stepped.reason??'neighbor-unqualified'));
  same(stepped.layout.clock,controlled.clock,'city3-care-step-clock');
  layouts[id]=stepped.layout;counts[id]=stepped.eventCount;
  if(careResults)careResults.set(id,stepped);
 }
 const made=projectLayouts(layouts,careResults);
 same(made.layouts,layouts,'city3-care-step-inverse');
 same(made.state.clock,controlled.clock,'city3-care-step-clock');
 return {made,summary:freeze({qualificationOnly:true,steps:1,owners:ids.length,minutes:.3,eventCounts:counts})};
}

/** B2c.12/B2c.13: finite detached computation, not a save or runtime lease.
 * Ingress and all newly produced images remain fully checked.
 * The selected City2 origin, checked immutable predecessor and transient
 * native working set are confined to this bounded closure. No caller-supplied
 * next state, time, root or validation bypass. The envelope caller checks
 * continuation after each next() before requesting the next native step.
 * Discard every working root on completion, failure or explicit close. */
export const CITY3_CARE_BATCH_STEPS=3;
export function beginCity3CompactCareSequence(sourceBytes,previousStateBytes,topology,catalog=topology?.catalog){
 return guarded(()=>{
  need(catalog===topology?.catalog,'city3-care-step-catalog');
  // Keep the validated topology inputs fixed across the detached calls.
  // Catalog and spatial identities are the original trusted values;
  // the caller's mapping and container are not retained as mutable inputs.
  const context=Object.freeze({...topology,mapping:freeze(copy(topology.mapping))});
  const parsed=selected(sourceBytes,context);
  let previous=checkState(decode(previousStateBytes),parsed,catalog,context),remaining=CITY3_CARE_BATCH_STEPS,busy=false;
  const working={controlled:null,neighbors:new Map(),dwellings:previous.state.dwellings};
  function release(){
   working.controlled=null;
   for(const entry of working.neighbors.values())entry.workset.close();
   working.neighbors.clear();working.dwellings=null;previous=null;remaining=0;
  }
  return Object.freeze({ok:true,next(){
   if(arguments.length!==0||remaining===0||busy)return Object.freeze({ok:false,reason:'city3-care-sequence-request'});
   busy=true;
   try{
    const result=guarded(()=>{
     const stats={reused:0,cold:0,careReused:0,careCold:0};
     const {made,summary}=advanceCheckedCareStep(previous,context,(layouts,careResults)=>
      projectCheckedOwnerLayouts(parsed,previous,layouts,context,catalog,stats,careResults),working);
     previous=made;remaining--;
     if(remaining===0)release();
     return Object.freeze({ok:true,state:made.state,layouts:made.layouts,summary,
      diagnostics:Object.freeze({verifiedSlicesReused:stats.reused,coldSlicesRestored:stats.cold,
       verifiedCompactInputsReused:stats.careReused,coldCompactInputsRestored:stats.careCold})});
    });
    if(!result.ok)release();
    return result;
   }finally{busy=false;}
  },close(){if(busy)return false;release();return true;}});
 });
}


// Snapshot policy provenance only; never city/session/write authority.
const careerPolicies=new WeakMap();
export function captureCity3CareerPolicy(verified,request){
 return guarded(()=>{
  const trusted=checkedOwnerStates.get(verified);
  need(trusted&&exact(request,['householdId','dwellingId','lotId']),'city3-career-policy-context');
  const {state,layouts}=verified,hid=request.householdId;
  need(own(state.households,hid),'city3-career-policy-owner');
  const address=addressOf(state,hid);same(request,{householdId:hid,...address},'city3-career-policy-address');
  const layout=layouts[hid],ids=Object.keys(layout.people).filter(id=>layout.linksByResident[id]?.dwellingId===address.dwellingId);
  need(ids.length>0&&ids.every(id=>state.registry.identityHistoryOwner[id]===hid&&state.people[id]?.clock.kind==='shared'),
   'city3-career-policy-membership');
  const summary=freeze({householdId:hid,...address,residentIds:ids,
   disposition:hid===state.control.householdId?'ordinary':'protected',before:state.clock.minutes,after:state.clock.minutes+.3});
  const policy=Object.freeze({});careerPolicies.set(policy,{verified,...trusted,summary});
  return Object.freeze({ok:true,policy,summary});
 });
}
export function readCity3CareerPolicy(verified,policy){
 return guarded(()=>{
  const trusted=checkedOwnerStates.get(verified),saved=careerPolicies.get(policy);
  need(trusted&&saved?.verified===verified&&saved.topology===trusted.topology&&saved.catalog===trusted.catalog,
   'city3-career-policy-stale');
  return Object.freeze({ok:true,summary:saved.summary});
 });
}
/** Closed exact all-owner career step. No caller-supplied time, root, owner
 * subset, policy or replacement layout; every role comes from canonical state.
 * No installed timer or enrollment. One native city clock/league invocation. */
export function projectCity3CareerStep(sourceBytes,previousStateBytes,topology,catalog=topology?.catalog){
 return projectCity3CareerStepImpl(sourceBytes,previousStateBytes,topology,catalog,false);
}
export function projectCity3CareerDayRollover(sourceBytes,previousStateBytes,topology,catalog=topology?.catalog){
 return projectCity3CareerStepImpl(sourceBytes,previousStateBytes,topology,catalog,true);
}
function projectCity3CareerStepImpl(sourceBytes,previousStateBytes,topology,catalog,rollover){
 return guarded(()=>{
  const parsed=selected(sourceBytes,topology),previous=checkState(decode(previousStateBytes),parsed,catalog,topology);
  need(catalog===topology.catalog,'city3-career-catalog');
  const old=previous.state,ids=sorted(Object.keys(old.households)),hid=old.control.householdId;
  const before=old.clock.minutes,after=before+.3;
  need(!old.clock.paused&&ids.length>=2&&ids.length<=4&&Math.floor(before/1440)+(rollover?1:0)===Math.floor(after/1440),
   'city3-career-step-scope');
  const policies=new Map(ids.map(id=>{
   const request={householdId:id,...addressOf(old,id)},made=ok(captureCity3CareerPolicy(previous,request));
   return [id,ok(readCity3CareerPolicy(previous,made.policy)).summary];
  }));
  const layout=previous.layouts[hid],s=layout.shared,active=policies.get(hid).residentIds;
  need(layout.schema===2&&!layout.autonomyEnabled&&!s.socialAction&&!s.additionalSocial&&!s.phoneCalls?.active&&
   !s.sportsSharedWatch?.active&&!s.familyPlans?.mealTracks?.length&&!Object.keys(s.travelGroups?.byId??{}).length&&
   active.every(id=>!layout.people[id].actor.action&&!layout.people[id].actor.activitySession&&!s.recruitmentSystem?.byResident?.[id])&&
   Object.values(s.actionQueues.byResident).every(rows=>!rows.length)&&Object.values(s.actionQueues.blockedByResident).every(rows=>!rows.length),
   'city3-career-controlled-scope');
  const access=ok(deriveCity3ControlledAccess(old,layout,topology));
  const root=ok(restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout}),{spatial:access.spatial})).root;
  const events=advanceHouseholdRuntime(root,.3,null,captureNativeEffectOwner(root,topology));
  const controlled=snapshotIndependentHousehold(root),layouts={[hid]:controlled},counts={[hid]:events.length};
  same(controlled.clock,{...old.clock,minutes:after},'city3-career-clock');
  for(const key of ['calendar','socialGraph','artMarket'])same(controlled.shared[key],s[key],'city3-career-global-domain');
  for(const id of ids){
   if(id===hid)continue;
   need(policies.get(id).disposition==='protected','city3-career-policy-owner');
   const local=previous.layouts[id],address=addressOf(old,id);
   const stepped=ok((rollover?advanceCompactCareerOwnerDayRolloverAtCityClock:advanceCompactCareerOwnerAtCityClock)(JSON.stringify({kind:'mob-independent-checkpoint',schema:local.schema,layout:local}),
    {topology,address,after,sportsWorld:controlled.shared.sportsWorld}));
   layouts[id]=stepped.layout;counts[id]=stepped.eventCount;
  }
  const made=projectCheckedOwnerLayouts(parsed,previous,layouts,topology,catalog);
  same(made.layouts,layouts,'city3-career-native-inverse');
  return Object.freeze({ok:true,state:made.state,bytes:JSON.stringify(made.state),layouts:made.layouts,
   summary:freeze({qualificationOnly:true,steps:1,owners:ids.length,minutes:.3,eventCounts:counts})});
 });
}
