/**
 * WORLD-04 B1: initial owner-partition migration, not an installed save reader.
 * Accept the existing strict city2 reader and its original recovery/intake.
 * No storage write, root adoption, scheduler, assignment or authorization.
 * Only the initial single-owner image of the selected city2 source is admitted
 * here. Multi-owner restore and the guarded writer must be qualified separately.
 */
import {parseCityEnvelope,restoreCityPartition} from './persisted-state.js';
import {createPopulationDirectory} from '../population-directory.js';

const own=(o,k)=>Object.hasOwn(o,k);
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const copy=o=>JSON.parse(JSON.stringify(o));
const need=(v,why)=>{if(!v)throw Error(why);};
const equal=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equal(x,b[i]))||
 record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k]));
function freeze(o){
 if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o);}
 return o;
}
const guarded=fn=>{try{return fn();}catch(e){return Object.freeze({ok:false,reason:/^city3-/.test(e?.message??'')?e.message:'city3-unqualified'});}};
const GLOBAL_SYSTEMS=['calendar','sportsWorld','socialGraph','artMarket'];
const LOCAL_SYSTEMS=['career','recruitment','actionQueues','travelGroups'];
const STATE_LIMIT=8_000_000;
function selected(bytes,topology){
 need(topology?.spatial,'city3-selected-spatial-required');
 const parsed=parseCityEnvelope(bytes,topology.catalog,topology.mapping,undefined,topology.spatial);
 need(parsed.ok&&parsed.envelope.schema===2&&parsed.envelope.state.schema===2,'city3-selected-city2-required');
 return parsed;
}
function lift(parsed){
 const old=copy(parsed.envelope.state),{householdId,dwellingId,lotId}=parsed.binding.mapping;
 need(Object.keys(old.households).length===1&&own(old.households,householdId)&&Object.keys(old.dwellings).length===1&&own(old.dwellings,dwellingId)&&Object.keys(old.lots).length===1&&own(old.lots,lotId),'city3-initial-owner-count');
 const directory=createPopulationDirectory(parsed.root),global={},local={},allocators={};
 for(const [key,value] of Object.entries(old.systems)){
  if(GLOBAL_SYSTEMS.includes(key))global[key]=value;
  else if(LOCAL_SYSTEMS.includes(key))local[key]=value;
  else throw Error('city3-unclassified-system');
 }
 // Native proofs and sequences must not share a household-local ledger.
 // Only the allocation watermark moves to city scope; the old native inverse
 // puts it back without renumbering a single contract, receipt or application.
 for(const [system,field] of [['career','nextEmploymentId'],['recruitment','nextApplicationId']]){
  if(own(local,system)){
   need(own(local[system],field),'city3-allocator-missing');
   allocators[field]=local[system][field];delete local[system][field];
  }
 }
 const {householdId:controlled,...nativeControl}=old.control;
 need(controlled===householdId,'city3-control-owner');
 const identityHistoryOwner=Object.fromEntries(directory.ids.map(id=>[id,householdId]));
 // History provenance is not occupancy or tick eligibility. References with
 // no identity row remain historical references in the original graph only.
 const state={schema:3,clock:old.clock,control:{householdId},
  registry:{...old.registry,allocators,identityHistoryOwner},
  people:old.people,personRows:old.personRows,
  households:{[householdId]:{nativeSchema:old.schema,nativeFields:old.nativeFields,
   nativePersonOrder:Object.keys(old.people),nativeControl,domains:old.households[householdId],
   systems:local,histories:old.histories}},
  dwellings:old.dwellings,lots:old.lots,systems:global};
 return state;
}
function lowerInitial(state,parsed){
 const {householdId,dwellingId,lotId}=parsed.binding.mapping;
 need(state.schema===3&&state.control.householdId===householdId&&Object.keys(state.households).length===1&&Object.keys(state.dwellings).length===1&&Object.keys(state.lots).length===1,'city3-initial-only');
 const h=state.households[householdId],d=state.dwellings[dwellingId];
 need(h?.nativeSchema===2&&d?.householdId===householdId&&d.lotId===lotId&&own(state.lots,lotId),'city3-owner-link');
 need(equal(h.nativePersonOrder,Object.keys(state.people)),'city3-native-person-order');
 const {allocators,identityHistoryOwner,...registry}=state.registry;
 const expectedOwners=Object.fromEntries(createPopulationDirectory(parsed.root).ids.map(id=>[id,householdId]));
 need(equal(identityHistoryOwner,expectedOwners),'city3-history-owner');
 const systems=copy({...state.systems,...h.systems});
 for(const [system,field] of [['career','nextEmploymentId'],['recruitment','nextApplicationId']]){
  if(own(systems,system)){
   need(own(allocators,field)&&!own(systems[system],field),'city3-allocator-scope');
   systems[system][field]=allocators[field];
  }else need(!own(allocators,field),'city3-orphan-allocator');
 }
 return {schema:2,nativeFields:h.nativeFields,clock:state.clock,control:{householdId,...h.nativeControl},
  registry,people:state.people,personRows:state.personRows,households:{[householdId]:h.domains},
  dwellings:state.dwellings,lots:state.lots,systems,histories:h.histories};
}
function prove(state,parsed){
 const old=lowerInitial(state,parsed);
 need(equal(old,parsed.envelope.state),'city3-lossy-partition');
 const restored=restoreCityPartition(old,parsed.binding,parsed.intake);
 need(restored.ok&&equal(restored.layout,parsed.layout),'city3-native-inverse');
 // Reuse the validated native inverse. No second stored native root.
 return restored.layout;
}
export function prepareCityOwnerMigration(sourceBytes,topology){
 return guarded(()=>{
  const parsed=selected(sourceBytes,topology),state=lift(parsed);
  prove(state,parsed);
  const bytes=JSON.stringify(state);
  need(bytes.length<=STATE_LIMIT,'city3-state-size');
  return Object.freeze({ok:true,state:freeze(state),bytes});
 });
}
/** Pure verification of the initial migration image, NOT a general city3
 * reader. A caller cannot choose a different valid household as a migration.
 * Selection/lease/predecessor authorization belongs to the later writer.
 */
export function verifyCityOwnerMigration(sourceBytes,candidateBytes,topology){
 return guarded(()=>{
  need(typeof candidateBytes==='string'&&candidateBytes.length<=STATE_LIMIT,'city3-state-size');
  const parsed=selected(sourceBytes,topology);
  let candidate;try{candidate=JSON.parse(candidateBytes);}catch{throw Error('city3-state-json');}
  const expected=lift(parsed);
  need(equal(candidate,expected),'city3-initial-image-mismatch');
  const layout=prove(candidate,parsed);
  return Object.freeze({ok:true,state:freeze(candidate),layout:freeze(layout)});
 });
}
