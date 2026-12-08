/** WORLD-04 P1: bounded synthetic diagnostic only, never merge/activate.
 * Canonical committed city partitions C/H/L/P, then one detached transaction
 * window. Native facades exist only inside that window and are never saved.
 * No general city writer, travel, admission, cross-home graph writes or NPC
 * disposition policy. This is not a production scheduler.
 */
import {createCityCatalog,catalogSnapshot,getLot,getDistrict} from './catalog.js';
import {spatialContext} from './spatial-context.js';
import {spatialHomeLotId,spatialCatalogSnapshot} from './spatial.js';
import {BUILD_STEP,BUILD_LOT} from '../construction.js';
import {createOwnedEffect,readOwnedEffect,ownedEffectKey,sameOwnedDestination} from './effect-address.js';
import {currentResidenceId,activeResidenceIds,savedResidentActor,snapshotIndependentHousehold,isIndependentIntegratedHousehold} from '../resident-registry.js';
import {createPopulationDirectory,indexPopulationIdentities} from '../population-directory.js';
import {restoreIndependentCheckpointBytes,prepareIndependentCheckpointWrite} from '../independent-migration-stage.js';
import {openP1NativePhases,setIndependentHouseholdControls} from '../resident-activity-runtime.js';
import {settleHouseholdSportsReactions} from '../household-clock.js';
import {advanceSportsWorld} from '../sports-league.js';
import {listRelationsFor} from '../social-graph.js';
import {historyOnlyPerson} from '../romance.js';
import {captureNativeFinanceCursor,scopeNativeFinanceSince,requireNativeEffectOwner} from './native-effect-owner.js';

const DT=.30,MAX_STEPS=80;
const own=(o,k)=>Object.hasOwn(o??{},k),record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const copy=o=>JSON.parse(JSON.stringify(o));
const eq=(a,b)=>a===b||a!==null&&b!==null&&typeof a===typeof b&&typeof a==='object'&&
 (Array.isArray(a)||Array.isArray(b)?Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>eq(v,b[i])):
 Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&eq(a[k],b[k])));
const need=(v,reason)=>{if(!v)throw Error(reason);};
const same=(a,b,reason)=>need(eq(a,b),reason);
const ok=r=>{need(r?.ok===true,r?.reason??'p1-native-refusal');return r;};
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o);}return o;};
const sorted=a=>[...a].sort();
const validStamp=s=>record(s)&&Number.isSafeInteger(s.draws)&&s.draws>=0&&Number.isInteger(s.state)&&s.state>=0&&s.state<=0xffffffff;
const GLOBAL=new Set(['calendar','sportsWorld','socialGraph','characterLibrary']);
const MUTABLE=new Set(['world','shop','financialHistory','homeMarket','kitchen','careerSystem','recurringTasks','gardenRoutine','poolAutoRoutine','gardenMilestones','lifeAspirations','householdBills']);
const SHARED=new Set(['calendar','careerSystem','recruitmentSystem','relationship','socialGraph','inventory','actionQueues','world','shop','financialHistory','homeMarket','kitchen','gardenRewards','gardenRoutine','gardenMilestones','poolAutoRoutine','householdBills','socialAction','additionalSocial','phoneCalls','notificationHistory','sportsWorld','sportsSharedWatch','artMarket','lifeAspirations','lifeBiography','lifeStories','lifeChains','lifeOpportunities','recurringTasks','familyPlans','characterLibrary','deletedCharacters','dormantKinship','travelGroups']);
const stageRoots=new WeakMap(),stageTokens=new WeakMap();
export const isP1StagedRoot=root=>stageRoots.has(root);
export const isP1StageToken=token=>stageTokens.has(token);
function ownerAddress(catalog,a){
 need(record(a)&&Object.keys(a).length===3&&['householdId','dwellingId','lotId'].every(k=>own(a,k)),'p1-address-shape');
 const descriptor={schema:1,cityId:catalog.cityId,...a};
 createOwnedEffect(descriptor,'finance','address-check');
 const lot=getLot(catalog,a.lotId);
 need(lot?.kind==='residential'&&lot.available&&getDistrict(catalog,lot.districtId)?.available,'p1-unavailable-lot');
 same(lot.bounds,BUILD_LOT,'p1-native-footprint');need(lot.step===BUILD_STEP,'p1-native-step');
 return freeze(descriptor);
}
function queues(shared){return [['finance',shared.financialHistory.entries],['delivery.home',shared.homeMarket.orders],
 ['delivery.pantry',shared.kitchen.pantryDeliveries],['delivery.ready',shared.kitchen.deliveries]];}
function checkTags(shared,address,localIds,globalKeys=new Set()){
 for(const [domain,rows] of queues(shared)){
  need(Array.isArray(rows),'p1-queue-shape');
  for(const row of rows){
   const tag=readOwnedEffect(row,domain);
   need(tag&&sameOwnedDestination(tag,address),'p1-foreign-or-untagged-effect');
   const key=ownedEffectKey(tag);need(!globalKeys.has(key),'p1-duplicate-effect');globalKeys.add(key);
   if(row.actorId!==undefined&&row.actorId!==null)need(localIds.includes(row.actorId),'p1-foreign-effect-actor');
  }
 }
}
function checkScope(layout,address){
 const s=layout.shared,ids=Object.keys(layout.people),active=ids.filter(id=>layout.linksByResident[id]?.dwellingId===address.dwellingId);
 need(layout.activeDwellingId===address.dwellingId&&active.length>=1&&active.length<=4&&active.includes(layout.selectedId),'p1-residence');
 same(sorted(Object.keys(layout.linksByResident)),sorted(ids),'p1-missing-residence');
 same(sorted(Object.keys(layout.runtimeClockByResident)),sorted(ids),'p1-missing-clock');
 need(ids.every(id=>[null,address.dwellingId].includes(layout.linksByResident[id].dwellingId)),'p1-foreign-residence');
 need(active.every(id=>eq(layout.runtimeClockByResident[id],layout.clock)),'p1-active-clock');
 need(!layout.autonomyEnabled&&!s.socialAction&&!s.additionalSocial&&!s.phoneCalls?.active&&!s.sportsSharedWatch?.active,'p1-unsupported-session');
 need(!s.familyPlans&&!s.artMarket&&!s.lifeStories&&!s.lifeChains&&!s.lifeOpportunities&&!s.lifeBiography&&!s.deletedCharacters&&!s.dormantKinship,'p1-unsupported-domain');
 need(!layout.kinship.length&&(!s.travelGroups||!Object.keys(s.travelGroups.byId).length),'p1-unsupported-transfer');
 need(Object.keys(s).every(k=>SHARED.has(k)),'p1-unclassified-field');
 need(!s.calendar.events.length&&!s.calendar.occurrenceOverrides.length&&!s.calendar.reminderReceipts.length,'p1-calendar-events');
 need(Object.values(s.actionQueues.byResident).every(r=>!r.length)&&Object.values(s.actionQueues.blockedByResident).every(r=>!r.length),'p1-fifo-not-empty');
 need(ids.every(id=>!s.recruitmentSystem.byResident[id]&&!s.recruitmentSystem.history[id].length&&!Object.keys(s.recruitmentSystem.cooldowns[id]).length),'p1-recruitment-outside-scope');
 need(ids.every(id=>!s.careerSystem.endedContracts[id].length&&!s.careerSystem.byResident[id]?.discipline?.pendingDismissal),'p1-career-policy-outside-scope');
 for(const id of ids){
  const a=layout.people[id].actor;
  need(!a.activitySession&&(!a.action||active.includes(id)&&a.action.id==='tv'&&a.action.phase==='using'&&!a.action.automatic),'p1-unsupported-action');
 }
 for(const map of [s.careerSystem.byResident,s.careerSystem.incidentHistory,s.careerSystem.endedContracts,s.careerSystem.portableLeave,s.careerSystem.professionalGoals.byResident,s.recruitmentSystem.byResident,s.recruitmentSystem.history,s.recruitmentSystem.cooldowns,s.gardenRoutine.byResident,s.gardenMilestones.byResident,s.poolAutoRoutine.byResident,s.recurringTasks.byResident,s.inventory,s.lifeAspirations?.byResident]){
  if(map)need(Object.keys(map).every(id=>ids.includes(id)),'p1-foreign-domain-row');
 }
 return {ids,active};
}
function inactiveProjection(layout){
 const ids=Object.keys(layout.people).filter(id=>layout.linksByResident[id].dwellingId===null);
 const rows={};
 function walk(v,path=[]){
  if(!v||typeof v!=='object')return;
  for(const [k,value] of Object.entries(v)){
   const next=[...path,k];
   if(ids.includes(k))rows[JSON.stringify(next)]=copy(value);
   else walk(value,next);
  }
 }
 walk(layout.shared);
 return {people:Object.fromEntries(ids.map(id=>[id,layout.people[id]])),
  links:Object.fromEntries(ids.map(id=>[id,layout.linksByResident[id]])),
  clocks:Object.fromEntries(ids.map(id=>[id,layout.runtimeClockByResident[id]])),
  rows,library:layout.shared.characterLibrary??null};
}
// The canonical registry is one graph/library and disjoint actual person rows.
// Per-H shape metadata is only the exact old transport projection; it is not
// an allocator, extra graph authority or independently writable clock.
function graphProjection(city,h){
 return {schema:1,persons:h.graphPersons.slice(),nextSeq:city.registry.graph.nextSeq,
  pairs:Object.fromEntries(h.pairKeys.map(k=>[k,city.registry.graph.pairs[k]])),
  lifeStages:Object.fromEntries(h.stageKeys.map(k=>[k,city.registry.graph.lifeStages[k]])),
  familyLinks:city.registry.graph.familyLinks.filter(e=>h.graphPersons.includes(e.from)&&h.graphPersons.includes(e.to))};
}
function libraryProjection(city,h){
 return h.library===null?undefined:{schema:h.library.schema,nextResidentSerial:h.transportSerial,
  profilesById:Object.fromEntries(h.library.ids.map(k=>[k,city.registry.profiles[k].profile]))};
}
function project(city,hid){
 const h=city.households[hid];need(h,'p1-unknown-household');
 const shared={};
 for(const k of h.sharedKeys){
  if(k==='calendar')shared[k]=city.calendar;
  else if(k==='sportsWorld')shared[k]=city.league;
  else if(k==='socialGraph')shared[k]=graphProjection(city,h);
  else if(k==='characterLibrary')shared[k]=libraryProjection(city,h);
  else if(k==='world')shared[k]=city.lots[h.address.lotId].world;
  else if(k==='careerSystem')shared[k]={...h.local[k],nextEmploymentId:h.employmentProjection};
  else if(k==='recruitmentSystem')shared[k]={...h.local[k],nextApplicationId:h.applicationProjection};
  else shared[k]=h.local[k];
 }
 return copy({kind:h.kind,schema:h.schema,clock:city.clock,autonomyEnabled:false,selectedId:h.selectedId,activeDwellingId:h.address.dwellingId,
  nextResidentSerial:h.transportSerial,linksByResident:Object.fromEntries(h.personIds.map(id=>[id,city.people[id].link])),
  kinship:[],people:Object.fromEntries(h.personIds.map(id=>[id,city.people[id].row])),
  shared,runtimeClockByResident:Object.fromEntries(h.personIds.map(id=>[id,city.people[id].clock]))});
}
function unpack(entries,catalog,controlled){
 need(entries.length>=1&&entries.length<=2,'p1-household-count');
 const city={kind:'p1-diagnostic-city',schema:1,cityId:catalog.cityId,catalogRevision:catalog.revision,
  controlledHouseholdId:controlled,clock:copy(entries[0].layout.clock),calendar:copy(entries[0].layout.shared.calendar),
  league:copy(entries[0].layout.shared.sportsWorld),households:{},lots:{},people:{},
  registry:{nextResidentSerial:0,nextEmploymentId:0,nextApplicationId:0,profiles:{},
   graph:{schema:1,persons:[],pairs:{},lifeStages:{},familyLinks:[],nextSeq:entries[0].layout.shared.socialGraph.nextSeq}},rng:{}};
 const known=new Set(),dwellings=new Set(),employment=new Map(),effectKeys=new Set(),directoryRows=[];
 for(const entry of [...entries].sort((a,b)=>a.address.householdId.localeCompare(b.address.householdId))){
  const l=entry.layout,s=l.shared,a=ownerAddress(catalog,entry.address),hid=a.householdId;
  need(!own(city.households,hid),'p1-duplicate-household');need(!dwellings.has(a.dwellingId),'p1-duplicate-dwelling');dwellings.add(a.dwellingId);
  need(!own(city.lots,a.lotId),'p1-duplicate-lot');
  same(l.clock,city.clock,'p1-common-clock');same(s.calendar,city.calendar,'p1-common-calendar');same(s.sportsWorld,city.league,'p1-common-league');
  const {ids,active}=checkScope(l,a);
  const localKnown=[...ids,...Object.keys(s.characterLibrary?.profilesById??{})];
  for(const id of localKnown){need(!known.has(id),'p1-duplicate-known-person');known.add(id);}
  need(validStamp(entry.rng),'p1-invalid-rng');
  checkTags(s,a,ids,effectKeys);
  const graph=s.socialGraph;
  need(graph.schema===1&&graph.nextSeq===city.registry.graph.nextSeq&&!graph.familyLinks.length,'p1-global-graph-scope');
  need(graph.persons.every(id=>ids.includes(id))&&ids.every(id=>graph.persons.includes(id))&&new Set(graph.persons).size===ids.length,'p1-graph-owners');
  for(const id of graph.persons){need(!city.registry.graph.persons.includes(id),'p1-duplicate-graph-person');city.registry.graph.persons.push(id);}
  for(const [k,v] of Object.entries(graph.pairs)){need(!own(city.registry.graph.pairs,k)&&v.ids.every(id=>ids.includes(id)),'p1-graph-pair');city.registry.graph.pairs[k]=copy(v);}
  for(const [k,v] of Object.entries(graph.lifeStages)){need(ids.includes(k)&&!own(city.registry.graph.lifeStages,k),'p1-graph-stage');city.registry.graph.lifeStages[k]=v;}
  for(const id of ids){
   city.people[id]={householdId:hid,row:copy(l.people[id]),link:copy(l.linksByResident[id]),clock:copy(l.runtimeClockByResident[id])};
   const c=s.careerSystem.byResident[id];if(c){need(!employment.has(c.employmentId),'p1-employment-collision');employment.set(c.employmentId,{id,hid});}
  }
  for(const [id,profile] of Object.entries(s.characterLibrary?.profilesById??{})){
   need(!profile.lifeArchive,'p1-archive-outside-scope');city.registry.profiles[id]={householdId:hid,profile:copy(profile)};
  }
  for(const receipt of [...s.careerSystem.settlementIds,...s.careerSystem.incidentIds]){
   need(Object.values(s.careerSystem.byResident).some(c=>c&&receipt.startsWith(c.employmentId+'@')),'p1-unattributed-employment-proof');
  }
  const local={};
  for(const [k,v] of Object.entries(s)){
   if(GLOBAL.has(k)||k==='world')continue;
   local[k]=copy(v);
   if(k==='careerSystem')delete local[k].nextEmploymentId;
   if(k==='recruitmentSystem')delete local[k].nextApplicationId;
  }
  city.households[hid]={address:copy(entry.address),kind:l.kind,schema:l.schema,selectedId:l.selectedId,personIds:ids,active,
   transportSerial:l.nextResidentSerial,employmentProjection:s.careerSystem.nextEmploymentId,applicationProjection:s.recruitmentSystem.nextApplicationId,
   graphPersons:[...graph.persons],pairKeys:Object.keys(graph.pairs),stageKeys:Object.keys(graph.lifeStages),
   library:s.characterLibrary?{schema:s.characterLibrary.schema,ids:Object.keys(s.characterLibrary.profilesById)}:null,sharedKeys:Object.keys(s),local};
  city.lots[a.lotId]={householdId:hid,world:copy(s.world)};
  city.registry.nextResidentSerial=Math.max(city.registry.nextResidentSerial,l.nextResidentSerial);
  city.registry.nextEmploymentId=Math.max(city.registry.nextEmploymentId,s.careerSystem.nextEmploymentId);
  city.registry.nextApplicationId=Math.max(city.registry.nextApplicationId,s.recruitmentSystem.nextApplicationId);
  city.rng[hid]=copy(entry.rng);
  directoryRows.push(...entry.directoryRows);
 }
 need(own(city.households,controlled),'p1-unknown-controlled');
 const directory=indexPopulationIdentities(directoryRows,{activeDwellingId:city.households[controlled].address.dwellingId,referenceIds:city.registry.graph.persons,kinship:[]});
 same(sorted(directory.ids),sorted(known),'p1-common-directory');
 same(directory.referenceOnlyIds,[],'p1-unknown-graph-owner');
 for(const [hid,h] of Object.entries(city.households))same(sorted(directory.getDwellingResidents(h.address.dwellingId)),sorted(h.active),'p1-directory-membership');
 for(const entry of entries)same(project(city,entry.address.householdId),entry.layout,'p1-projection-inverse');
 return freeze(city);
}
function actualDirectory(root){
 const d=createPopulationDirectory(root);
 same(d.referenceOnlyIds,[],'p1-reference-only-id');
 return d.list().map(r=>({id:r.id,firstName:r.firstName,lastName:r.lastName,origin:r.origin,source:r.source,
  familyId:r.familyId,dwellingId:r.dwellingId,hasLived:r.hasLived,...(r.status==='deleted'?{deletedAt:r.deletedAt}:{})}));
}
function restore(layout,spatial){
 const root=ok(restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout}),{spatial})).root;
 same(snapshotIndependentHousehold(root),layout,'p1-strict-input-inverse');return root;
}
function readOnlyGetter(root,key,get){
 Object.defineProperty(root,key,{enumerable:true,configurable:false,get,set(){throw Error('p1-read-only:'+key);}});
}
function readonlyView(value,cache=new WeakMap()){
 if(!value||typeof value!=='object')return value;
 if(cache.has(value))return cache.get(value);
 const denied=()=>{throw Error('p1-global-write');};
 const proxy=new Proxy(value,{get:(o,k)=>readonlyView(Reflect.get(o,k),cache),set:denied,deleteProperty:denied,defineProperty:denied,setPrototypeOf:denied,preventExtensions:denied});
 cache.set(value,proxy);return proxy;
}
// The strict native restore owns the non-enumerable graph metadata. Materialize
// its lazy adjacency with the native reader before sealing, not by reconstructing
// a graph from the JSON transport. Native Map/Set reads remain valid; no mutable
// collection or callback receiver escapes these scoped views.
function readOnlyCollection(collection){
 const denied=()=>{throw Error('p1-global-write');};
 let proxy;
 proxy=new Proxy(collection,{
  get(target,key){
   if(key==='size')return target.size;
   if(['set','add','delete','clear'].includes(key))return denied;
   if(key==='forEach')return (fn,thisArg)=>target.forEach((value,k)=>fn.call(thisArg,value,k,proxy));
   if(key===Symbol.iterator||['get','has','keys','values','entries'].includes(key)){
    const method=target[key];return typeof method==='function'?method.bind(target):undefined;
   }
   return Reflect.get(target,key,proxy);
  },
  set:denied,deleteProperty:denied,defineProperty:denied,setPrototypeOf:denied,preventExtensions:denied
 });
 return proxy;
}
function graphReads(graph){
 return graph.persons.map(id=>({id,historyOnly:historyOnlyPerson(graph,id),relations:listRelationsFor(graph,id)}));
}
function sealNativeGraph(root,canonical,inactiveIds){
 const graph=root.socialGraph;
 same(graph,canonical,'p1-native-graph-projection');
 const before=copy(graphReads(graph));
 need(graph._historyOnly instanceof Set&&graph._links instanceof Map,'p1-native-graph-metadata');
 same(sorted(graph._historyOnly),sorted(inactiveIds),'p1-native-history-only');
 // Native adjacency is already built. Wrap every nested Set before the Map;
 // neither a frozen Map alone nor a shallow read-only graph protects its entries.
 const links=new Map([...graph._links].map(([id,keys])=>{
  need(keys instanceof Set,'p1-native-graph-index');
  return [id,readOnlyCollection(new Set(keys))];
 }));
 Object.defineProperty(graph,'_historyOnly',{value:readOnlyCollection(new Set(graph._historyOnly)),enumerable:false,configurable:true});
 Object.defineProperty(graph,'_links',{value:readOnlyCollection(links),enumerable:false,configurable:true});
 freeze(graph);
 same(graphReads(graph),before,'p1-native-graph-read-parity');
 same(graph,canonical,'p1-native-graph-transport-parity');
 return graph;
}
function probeNativeGraph(root,active,inactive){
 const graph=root.socialGraph,before=copy(graphReads(graph)),bytes=JSON.stringify(graph);
 need(inactive.length>0&&active.length>0,'p1-graph-probe-owner');
 need(inactive.every(id=>historyOnlyPerson(graph,id))&&active.every(id=>!historyOnlyPerson(graph,id)),'p1-graph-probe-history');
 need(Object.isFrozen(graph)&&!Object.keys(graph).includes('_links')&&!Object.keys(graph).includes('_historyOnly'),'p1-graph-probe-descriptors');
 const id=inactive[0],activeId=active[0],denied=[];
 const attempts=[
  ['persons',()=>graph.persons.push(activeId)],
  ['pairs',()=>{graph.pairs['p1-probe']=null;}],
  ['history-add',()=>graph._historyOnly.add(activeId)],
  ['history-delete',()=>graph._historyOnly.delete(id)],
  ['history-clear',()=>graph._historyOnly.clear()],
  ['index-set',()=>graph._links.set(id,new Set())],
  ['index-delete',()=>graph._links.delete(id)],
  ['index-clear',()=>graph._links.clear()],
  ['index-entry-add',()=>graph._links.get(id).add('p1-probe')],
  ['index-entry-clear',()=>graph._links.get(id).clear()],
  ['index-replace',()=>Object.defineProperty(graph,'_links',{value:new Map()})],
  ['history-replace',()=>Object.defineProperty(graph,'_historyOnly',{value:new Set()})],
  ['index-callback',()=>graph._links.forEach((keys,k,map)=>map.clear())],
  ['history-callback',()=>graph._historyOnly.forEach((value,k,set)=>set.clear())],
  ['native-map-set',()=>Map.prototype.set.call(graph._links,id,new Set())],
  ['native-set-add',()=>Set.prototype.add.call(graph._historyOnly,activeId)]
 ];
 for(const [name,attempt] of attempts){
  let refused=false;try{attempt();}catch(e){refused=e instanceof TypeError||e.message==='p1-global-write';}
  need(refused,'p1-graph-write-accepted:'+name);denied.push(name);
 }
 same(graphReads(graph),before,'p1-graph-probe-read-changed');
 need(JSON.stringify(graph)===bytes,'p1-graph-probe-transport-changed');
 return {nativeReadParity:true,inactiveHistoryOnly:inactive.length,activeNotHistoryOnly:active.length,denied};
}
function openStage(base,catalog,spatials,generation){
 const s={live:true,catalog,base,generation,clock:copy(base.clock),global:{sportsWorld:copy(base.league)},
  owners:new Map(),people:new Map(),lots:new Map(),rng:copy(base.rng),interval:null,trace:[],sink:[],counts:[],cache:new WeakMap(),witness:null};
 Object.defineProperties(s.global,{minutes:{get:()=>s.clock.minutes},paused:{get:()=>s.clock.paused},calendar:{get:()=>base.calendar}});
 for(const hid of sorted(Object.keys(base.households))){
  const h=base.households[hid],layout=project(base,hid),spatial=spatials[hid]??null,root=restore(layout,spatial);
  if(spatial){
   need(spatialContext(root)===spatial&&spatialHomeLotId(spatial)===h.address.lotId,'p1-spatial-home');
   const local=ok(spatialCatalogSnapshot(spatial)).value,lot=local.lots.find(x=>x.id===h.address.lotId);
   same(lot,ok(catalogSnapshot(catalog)).value.lots.find(x=>x.id===h.address.lotId),'p1-spatial-catalog-lot');
  }
  const address=ownerAddress(catalog,h.address),owner={root,hid,address,spatial,world:root.world,people:root.people,links:root.linksByResident,
   initial:layout,inactive:copy(inactiveProjection(layout)),active:[...h.active],directoryRows:actualDirectory(root)};
  for(const id of h.personIds){need(!s.people.has(id),'p1-stage-person');s.people.set(id,root.people[id]);}
  s.lots.set(address.lotId,root.world);s.owners.set(hid,owner);stageRoots.set(root,{stage:s,owner});
  for(const k of ['minutes','speed','paused'])readOnlyGetter(root,k,()=>s.clock[k]);
  // Native allocators are not enabled in P1. Keep only the exact old transport
  // watermark projection; any attempt to allocate or replace the system aborts.
  const career=root.careerSystem,recruitment=root.recruitmentSystem;
  readOnlyGetter(career,'nextEmploymentId',()=>h.employmentProjection);
  readOnlyGetter(recruitment,'nextApplicationId',()=>h.applicationProjection);
  readOnlyGetter(root,'careerSystem',()=>career);readOnlyGetter(root,'recruitmentSystem',()=>recruitment);
  readOnlyGetter(root,'calendar',()=>base.calendar);
  readOnlyGetter(root,'sportsWorld',()=>readonlyView(s.global.sportsWorld,s.cache));
  const graph=sealNativeGraph(root,graphProjection(base,h),h.personIds.filter(id=>!h.active.includes(id)));readOnlyGetter(root,'socialGraph',()=>graph);
  if(h.library){const library=freeze(libraryProjection(base,h));readOnlyGetter(root,'characterLibrary',()=>library);}
 }
 return s;
}
export function requireP1StagedOwner(root,token,mapping){
 const binding=stageRoots.get(root),t=stageTokens.get(token);
 need(mapping===undefined&&binding&&t&&t.root===root&&t.stage===binding.stage&&t.owner===binding.owner,'p1-foreign-or-missing-token');
 const {stage:s,owner:o}=binding;
 need(s.live&&s.interval===t.interval&&t.generation===s.generation&&t.catalog===s.catalog&&t.revision===s.catalog.revision,'p1-stale-token');
 need(t.interval.tokens.get(o.hid)===token&&s.owners.get(o.hid)===o&&s.lots.get(o.address.lotId)===root.world&&root.world===o.world&&root.people===o.people&&root.linksByResident===o.links,'p1-stale-owner');
 need(isIndependentIntegratedHousehold(root)&&currentResidenceId(root)===o.address.dwellingId&&getLot(s.catalog,o.address.lotId)?.available,'p1-invalid-owner');
 same(activeResidenceIds(root),o.active,'p1-active-owner-set');
 for(const id of Object.keys(root.people))need(s.people.get(id)===root.people[id]&&savedResidentActor(root,id)===o.people[id].actor,'p1-person-reference');
 need(root.minutes===t.interval.before||root.minutes===t.interval.after,'p1-interval-clock');
 return o.address;
}
export function claimP1NativeIterator(root,token){
 requireP1StagedOwner(root,token);
 const t=stageTokens.get(token);
 need(t.phase==='pre'&&!t.iteratorOpened&&root.minutes===t.interval.before,'p1-duplicate-native-iterator');
 t.iteratorOpened=true;
}
export function claimP1Actor(root,id,token){
 requireP1StagedOwner(root,token);
 const t=stageTokens.get(token);
 need(t.phase==='post'&&t.owner.active.includes(id),'p1-actor-phase');
 need(!t.actors.has(id),'p1-duplicate-actor');t.actors.add(id);
}
function tokenFor(s,o,i){
 const token=Object.freeze({});
 stageTokens.set(token,{stage:s,owner:o,root:o.root,interval:i,generation:s.generation,catalog:s.catalog,revision:s.catalog.revision,phase:'new',actors:new Set(),iteratorOpened:false});
 i.tokens.set(o.hid,token);return token;
}
function phase(root,token,from,to){
 requireP1StagedOwner(root,token);const t=stageTokens.get(token);
 need(t.phase===from,'p1-duplicate-or-out-of-order-phase');
 need(root.minutes===(to==='pre'?t.interval.before:t.interval.after),'p1-phase-clock');t.phase=to;
}
function stream(s,hid,fn){
 const stamp=s.rng[hid],old=Math.random;
 Math.random=()=>{stamp.state=(Math.imul(stamp.state,1664525)+1013904223)>>>0;stamp.draws++;return stamp.state/4294967296;};
 try{return fn();}finally{Math.random=old;}
}
function checkLocal(s,o){
 const l=snapshotIndependentHousehold(o.root),h=s.base.households[o.hid];
 same(l.clock,s.clock,'p1-clock-projection');
 same(inactiveProjection(l),o.inactive,'p1-inactive-mutation');
 for(const k of new Set([...Object.keys(l.shared),...h.sharedKeys])){
  if(!MUTABLE.has(k)&&k!=='sportsWorld')same(l.shared[k],o.initial.shared[k],'p1-unsupported-write:'+k);
 }
 need(l.shared.careerSystem.nextEmploymentId===h.employmentProjection&&l.shared.recruitmentSystem.nextApplicationId===h.applicationProjection,'p1-allocator-write');
 same(Object.keys(l.shared.careerSystem.byResident),Object.keys(o.initial.shared.careerSystem.byResident),'p1-career-owner-change');
 for(const id of h.personIds){
  const a=o.initial.shared.careerSystem.byResident[id],b=l.shared.careerSystem.byResident[id];
  same(a?.employmentId??null,b?.employmentId??null,'p1-employment-disposition');
  need(!b?.discipline?.pendingDismissal,'p1-dismissal-outside-scope');
 }
 checkScope(l,o.address);return l;
}
function receipts(o,cursor){
 const history=o.root.financialHistory,n=history.nextId-cursor.nextId;
 need(Number.isSafeInteger(n)&&n>=0&&n<=history.entries.length,'p1-finance-count');
 return copy(n?history.entries.slice(-n):[]);
}
function arrived(old,now){return old.filter(x=>!now.some(y=>y.id===x.id));}
function actualStep(s,index,fault){
 const before=s.clock.minutes,after=before+DT,i={index,before,after,tokens:new Map(),clockCalls:0,leagueCalls:0},work=new Map();
 s.interval=i;s.witness={step:index,phase:'preflight'};
 const allKeys=new Set();
 // Validate every owner and every existing destination before any native mutation.
 for(const o of s.owners.values()){
  const token=tokenFor(s,o,i);requireP1StagedOwner(o.root,token);
  checkTags(o.root,o.address,Object.keys(o.root.people),allKeys);
  work.set(o.hid,{o,token,events:[],cursor:captureNativeFinanceCursor(o.root),home:copy(o.root.homeMarket.orders),pantry:copy(o.root.kitchen.pantryDeliveries)});
 }
 const rows=[...work.values()];
 if(fault?.kind==='foreign-token'){need(rows.length===2,'p1-probe-two-owners');requireP1StagedOwner(rows[0].o.root,rows[1].token);}
 if(fault?.kind==='missing-token')requireNativeEffectOwner(rows[0].o.root,undefined);
 if(fault?.kind==='graph-readonly'){
  const w=rows.find(x=>Object.keys(x.o.root.people).some(id=>!x.o.active.includes(id)));
  need(w,'p1-graph-probe-inactive-owner');
  const inactive=Object.keys(w.o.root.people).filter(id=>!w.o.active.includes(id));
  s.witness={step:index,phase:'graph-readonly',...probeNativeGraph(w.o.root,w.o.active,inactive)};
  throw Error('p1-graph-readonly-probe-complete');
 }
 for(const w of rows){
  s.witness={step:index,phase:'pre',owner:w.o.hid};
  phase(w.o.root,w.token,'new','pre');
  w.iterator=openP1NativePhases(w.o.root,DT,w.events,w.token);
  if(fault?.kind==='duplicate-iterator')openP1NativePhases(w.o.root,DT,w.events,w.token);
  const first=stream(s,w.o.hid,()=>w.iterator.next());
  need(!first.done&&first.value.phase==='clock'&&first.value.before===before&&first.value.after===after,'p1-native-pre-clock');
  if(fault?.kind==='duplicate-phase')phase(w.o.root,w.token,'new','pre');
 }
 need(i.clockCalls===0&&s.clock.minutes===before,'p1-duplicate-city-clock');i.clockCalls++;s.clock.minutes=after;
 for(let k=0;k<rows.length;k++){
  const w=rows[k];s.witness={step:index,phase:'post',owner:w.o.hid};
  phase(w.o.root,w.token,'pre','post');
  const next=stream(s,w.o.hid,()=>w.iterator.next());
  need(!next.done&&next.value.phase==='sports'&&next.value.before===before&&next.value.minutes===DT,'p1-native-post-clock');
  same(next.value.ids,w.o.active,'p1-native-sampled-ids');w.sample=next.value;
  same(sorted(stageTokens.get(w.token).actors),sorted(w.o.active),'p1-actor-count');
  if(fault?.kind==='duplicate-actor')claimP1Actor(w.o.root,w.o.active[0],w.token);
  if(fault?.kind==='after-first-due'&&fault.step===index&&k===0){
   need(rows.length===2,'p1-fault-two-owners');
   const wage=receipts(w.o,w.cursor).filter(x=>x.kind==='salary'&&x.delta>0);
   const home=arrived(w.home,w.o.root.homeMarket.orders),pantry=arrived(w.pantry,w.o.root.kitchen.pantryDeliveries);
   need(wage.length===1&&home.length===1&&pantry.length===1,'p1-fault-not-at-real-settlement');
   const second=rows[1];need(second.home.length===1&&second.pantry.length===1&&second.o.root.homeMarket.orders.some(x=>x.id===second.home[0].id)&&second.o.root.kitchen.pantryDeliveries.some(x=>x.id===second.pantry[0].id),'p1-fault-second-delivery-already-settled');
   // Both pre-clock salaries can already be staged. Neither is committed.
   s.witness={step:index,phase:'fault-after-first-due',owner:w.o.hid,stagedSalary:wage,arrivedHome:home,arrivedPantry:pantry,secondPostNotStarted:true};
   throw Error('p1-injected-after-first-due');
  }
 }
 const leagueBefore=copy(s.global.sportsWorld);
 function globalSports(){
  need(i.leagueCalls===0,'p1-duplicate-global-phase');i.leagueCalls++;
  return advanceSportsWorld(s.global);
 }
 s.witness={step:index,phase:'league'};
 const completed=fault?.kind==='omit-league'?[]:globalSports();
 if(fault?.kind==='duplicate-league')globalSports();
 need(i.leagueCalls===1,'p1-missing-global-phase');
 const leagueAfter=copy(s.global.sportsWorld);
 need(leagueAfter.seasonId===leagueBefore.seasonId,'p1-rollover-outside-scope');
 const prior=new Map(leagueBefore.results.map(x=>[x.id,x]));
 for(const [id,row] of prior)same(leagueAfter.results.find(x=>x.id===id),row,'p1-prior-league-mutated');
 const appended=leagueAfter.results.filter(x=>!prior.has(x.id));
 same(completed,appended.map(x=>x.id),'p1-global-witness');need(appended.every(x=>x.at>before&&x.at<=after),'p1-league-interval');
 const completion=freeze([...completed]),trace={};
 for(const w of rows){
  const {root}=w.o,sample=w.sample;
  s.witness={step:index,phase:'reaction-tail',owner:w.o.hid};
  phase(root,w.token,'post','reaction');
  stream(s,w.o.hid,()=>settleHouseholdSportsReactions(root,before,DT,sample.watching,sample.ids,completion));
  phase(root,w.token,'reaction','tail');
  const done=stream(s,w.o.hid,()=>w.iterator.next());
  need(done.done&&done.value===true,'p1-native-tail');
  scopeNativeFinanceSince(root,w.cursor,requireP1StagedOwner(root,w.token));
  phase(root,w.token,'tail','done');
  const l=checkLocal(s,w.o);checkTags(l.shared,w.o.address,Object.keys(l.people));
  const fresh=receipts(w.o,w.cursor),home=arrived(w.home,root.homeMarket.orders),pantry=arrived(w.pantry,root.kitchen.pantryDeliveries);
  for(const [domain,items] of [['finance',fresh],['delivery.home',home],['delivery.pantry',pantry]])for(const item of items)need(sameOwnedDestination(readOwnedEffect(item,domain),w.o.address),'p1-effect-destination');
  const item={step:index,before,after,events:copy(w.events),receipts:fresh,arrivedHome:home,arrivedPantry:pantry,
   layout:JSON.stringify(l),leagueBefore,leagueAfter,completed:copy(appended),rng:copy(s.rng[w.o.hid])};
  trace[w.o.hid]=item;
  for(const [kind,values] of [['event',item.events],['finance',fresh],['delivery.home',home],['delivery.pantry',pantry]])
   for(const value of values)s.sink.push({step:index,owner:copy(w.o.address),kind,value});
 }
 need(i.clockCalls===1&&i.leagueCalls===1,'p1-global-count');
 for(const w of rows)need(stageTokens.get(w.token).phase==='done'&&stageTokens.get(w.token).iteratorOpened,'p1-incomplete-owner-phase');
 s.counts.push({step:index,clockCalls:i.clockCalls,leagueCalls:i.leagueCalls,actors:Object.fromEntries(rows.map(w=>[w.o.hid,[...stageTokens.get(w.token).actors]]))});
 s.trace.push(trace);s.interval=null; // all this interval's tokens become stale immediately
 return i;
}
function finalizeStage(s,spatials,controlled){
 const entries=[];
 for(const o of s.owners.values()){
  const l=checkLocal(s,o);
  const checkpoint=ok(prepareIndependentCheckpointWrite(o.root));
  same(JSON.parse(checkpoint.bytes).layout,l,'p1-final-native-bytes');
  same(snapshotIndependentHousehold(ok(restoreIndependentCheckpointBytes(checkpoint.bytes,{spatial:spatials[o.hid]??null})).root),l,'p1-final-strict-inverse');
  entries.push({address:s.base.households[o.hid].address,layout:l,rng:s.rng[o.hid],directoryRows:actualDirectory(o.root)});
 }
 const city=unpack(entries,s.catalog,controlled);
 same(city.registry,s.base.registry,'p1-registry-unchanged');
 return city;
}
export function createP1Machine({catalogRaw,expectedRevision,controlledHouseholdId,inputs,spatials={}}){
 const catalog=ok(createCityCatalog(catalogRaw)).catalog;
 need(catalog.revision===expectedRevision,'p1-stale-catalog');
 need(Array.isArray(inputs)&&inputs.length>=1&&inputs.length<=2,'p1-input-count');
 const entries=[];
 for(const input of inputs){
  const envelope=JSON.parse(input.bytes);
  need(envelope.kind==='mob-independent-checkpoint'&&envelope.schema===envelope.layout?.schema,'p1-input-envelope');
  const root=ok(restoreIndependentCheckpointBytes(input.bytes,{spatial:spatials[input.address.householdId]??null})).root;
  const layout=snapshotIndependentHousehold(root);
  same(layout,envelope.layout,'p1-input-native-tree');
  entries.push({address:copy(input.address),layout,rng:copy(input.rng),directoryRows:actualDirectory(root)});
 }
 let committed=freeze({generation:0,state:unpack(entries,catalog,controlledHouseholdId),sink:[]});
 const stateBytes=()=>JSON.stringify(committed);
 const api={
  inspect:()=>copy(committed),bytes:stateBytes,
  projection:hid=>project(committed.state,hid),
  controls(controls){
   need(record(controls)&&Object.keys(controls).every(k=>['paused','speed'].includes(k)),'p1-controls');
   const expected=committed,rows=[];
   for(const [hid,h] of Object.entries(expected.state.households)){
    const root=restore(project(expected.state,hid),spatials[hid]??null);
    need(setIndependentHouseholdControls(root,controls),'p1-native-controls');
    rows.push({address:h.address,layout:snapshotIndependentHousehold(root),rng:expected.state.rng[hid],directoryRows:actualDirectory(root)});
   }
   const state=unpack(rows,catalog,expected.state.controlledHouseholdId);
   need(committed===expected,'p1-control-cas');committed=freeze({generation:expected.generation+1,state,sink:expected.sink});
  },
  execute({steps,driver='normal',fault=null}){
   need(Number.isInteger(steps)&&steps>=1&&steps<=MAX_STEPS&&['normal','x3','explicit'].includes(driver),'p1-window-size');
   if(driver!=='normal')need(steps===3&&committed.state.clock.speed===3,'p1-x3-window');
   const expected=committed,initialBytes=stateBytes();
   if(expected.state.clock.paused)return {ok:true,paused:true,trace:[],counts:[],sink:[],unchanged:stateBytes()===initialBytes};
   let s,last=null,staleRejected=false;
   try{
    s=openStage(expected.state,catalog,spatials,expected.generation+1);
    const step=k=>{last=actualStep(s,k,fault);};
    if(driver==='explicit'){step(0);step(1);step(2);}else for(let k=0;k<steps;k++)step(k);
    if(fault?.kind==='after-first-due')throw Error('p1-fault-not-reached');
    const final=finalizeStage(s,spatials,expected.state.controlledHouseholdId);
    if(last){const token=last.tokens.values().next().value,root=stageTokens.get(token).root;
     try{requireP1StagedOwner(root,token);}catch(e){staleRejected=e.message==='p1-stale-token';}
     need(staleRejected,'p1-stale-token-accepted');
    }
    const result={ok:true,trace:copy(s.trace),counts:copy(s.counts),sink:copy(s.sink),staleRejected};
    need(committed===expected,'p1-commit-cas');
    const next=freeze({generation:expected.generation+1,state:final,sink:[...expected.sink,...result.sink]});
    s.live=false;s.interval=null;committed=next;
    return result;
   }catch(error){
    let rejected=false;const witness=s?.witness??null;
    const token=s?.interval?.tokens.values().next().value??last?.tokens.values().next().value;
    if(s){s.live=false;s.interval=null;}
    if(token){try{requireP1StagedOwner(stageTokens.get(token).root,token);}catch(e){rejected=e.message==='p1-stale-token';}}
    need(committed===expected&&stateBytes()===initialBytes,'p1-failed-stage-published');
    return {ok:false,reason:String(error?.message??error),stack:String(error?.stack??''),witness:copy(witness),unchanged:true,staleRejected:rejected};
   }finally{if(s){s.live=false;s.interval=null;}}
  }
 };
 return Object.freeze(api);
}
