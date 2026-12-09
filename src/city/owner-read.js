/** WORLD-02 READ-P1. Detached observation, NOT an authority or a save schema.
 * Caller must already own the loaded native root and supply its actual references.
 * V1 has no adoption brand; this is not a trusted-boot or lifecycle proof.
 * No live callers until the separate adoption/revocation gate is qualified.
 */
import {createPopulationDirectory} from '../population-directory.js';
import {validPersonId} from '../social-graph.js';
import {currentResidenceId,isIndependentIntegratedHousehold,savedResidentActor} from '../resident-registry.js';
import {residentIdsForSimulation} from '../resident-activity-runtime.js';
import {resolveLegacyLot,getDistrict,getLot,getPortal} from './catalog.js';

const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>record(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(v);
const fail=reason=>Object.freeze({ok:false,reason});
const same=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));

/** POPULATION: a detached structural index over already validated identity
 * directory rows, explicit homes and explicit locations. Family is not an
 * economic household; current physical presence is not permanent residence.
 * The caller supplies reference metadata, never an additional live actor,
 * writer, scheduler or authorization to visit a foreign lot.
 */
export function indexCityPopulationOwners(catalog,directory,homes,locations,control){
 try{
  if(!Array.isArray(homes)||!Array.isArray(locations)||
    !exact(control,['householdId','selectedId'])||!id(control.householdId)||!validPersonId(control.selectedId))
   return fail('invalid-population-context');
  const byDwelling=new Map(),households=new Map(),lotIds=new Set(),counts=new Map();
  for(const h of homes){
   if(!exact(h,['householdId','dwellingId','lotId'])||!id(h.householdId)||!id(h.dwellingId)||!id(h.lotId)||
      byDwelling.has(h.dwellingId)||households.has(h.householdId)||lotIds.has(h.lotId))
    return fail('duplicate-or-invalid-home');
   const lot=getLot(catalog,h.lotId);
   if(!lot?.available||lot.kind!=='residential'||!getDistrict(catalog,lot.districtId)?.available)
    return fail('unavailable-residence');
   const home=Object.freeze({...h});
   byDwelling.set(h.dwellingId,home);households.set(h.householdId,home);lotIds.add(h.lotId);
  }
  const controlled=households.get(control.householdId);
  if(!controlled||directory.activeDwellingId!==controlled.dwellingId)return fail('foreign-control');
  const byPerson=new Map();
  for(const l of locations){
   if(!record(l)||!validPersonId(l.personId)||byPerson.has(l.personId))return fail('invalid-location');
   let position;
   if(['unknown','work'].includes(l.kind)&&exact(l,['personId','kind']))position={kind:l.kind};
   else if(l.kind==='lot'&&exact(l,['personId','kind','lotId'])){
    const lot=getLot(catalog,l.lotId);
    if(!lot?.available||!getDistrict(catalog,lot.districtId)?.available)return fail('invalid-location');
    position={kind:l.kind,lotId:l.lotId};
   }else if(l.kind==='street'&&exact(l,['personId','kind','districtId'])){
    if(!getDistrict(catalog,l.districtId)?.available)return fail('invalid-location');
    position={kind:l.kind,districtId:l.districtId};
   }else if(l.kind==='transit'&&exact(l,['personId','kind','portalId'])){
    const portal=getPortal(catalog,l.portalId),lot=portal?.lotId?getLot(catalog,portal.lotId):null;
    if(!portal||!getDistrict(catalog,portal.districtId??lot?.districtId)?.available||
      (portal.lotId&&!lot?.available))return fail('invalid-location');
    position={kind:l.kind,portalId:l.portalId};
   }else return fail('invalid-location');
   byPerson.set(l.personId,Object.freeze(position));
  }
  const people=[],seen=new Set();let selected=false;
  for(const p of directory.list()){
   if(!validPersonId(p.id)||seen.has(p.id))return fail('duplicate-person');
   seen.add(p.id);
   const housed=p.status==='resident'||p.status==='neighbor';
   const home=housed?byDwelling.get(p.dwellingId):null;
   if(housed&&!home||!housed&&(p.dwellingId!==null||!['unassigned','unhoused','deleted'].includes(p.status)))
    return fail('unmapped-residence');
   const location=byPerson.get(p.id)??null;
   if(housed!==Boolean(location))return fail('missing-or-inactive-location');
   const controlMember=Boolean(home&&home.householdId===control.householdId);
   if(controlMember!==(p.status==='resident'))return fail('foreign-control');
   if(home){
    const count=(counts.get(home.dwellingId)??0)+1;
    if(count>4)return fail('dwelling-capacity');
    counts.set(home.dwellingId,count);
   }
   if(controlMember&&p.id===control.selectedId)selected=true;
   people.push(Object.freeze({id:p.id,displayName:p.displayName,status:p.status,source:p.source,
    familyId:p.familyId,dwellingId:p.dwellingId,householdId:home?.householdId??null,
    homeLotId:home?.lotId??null,controlled:controlMember,location}));
  }
  if([...byPerson.keys()].some(who=>!seen.has(who)))return fail('unknown-location-person');
  if(!selected)return fail('foreign-control');
  return Object.freeze({ok:true,people:Object.freeze(people)});
 }catch{return fail('invalid-population-context');}
}

/** One observation per explicit request. No retained root, actor, world,
 * catalog or directory references; no callbacks or methods in the result.
 * Mapping is caller-supplied local metadata, not persisted economic ownership.
 * Presence is unknown: residence and simulation eligibility are not location.
 */
export function readLocalOwners(context){
 try{
  if(!exact(context,['root','catalog','expectedRevision','mapping','worldRef','localActorRefs','hudId','queueActorId']))return fail('invalid-context');
  const {root,catalog,expectedRevision,mapping:m,worldRef,localActorRefs,hudId,queueActorId}=context;
  if(!exact(m,['sourceSchema','dwellingId','householdId','lotId'])||m.sourceSchema!==1||
    !id(m.dwellingId)||!id(m.householdId)||!id(m.lotId))return fail('invalid-mapping');
  const mapped=resolveLegacyLot(catalog,m.sourceSchema);
  if(!mapped.ok)return fail('unmapped-catalog');
  if(expectedRevision!==catalog.revision)return fail('stale-catalog');
  if(mapped.lot.id!==m.lotId||mapped.lot.kind!=='residential'||!mapped.lot.available||
    !getDistrict(catalog,mapped.lot.districtId)?.available)return fail('unavailable-or-unmapped-lot');
  const integrated=isIndependentIntegratedHousehold(root);
  if(!integrated&&(!record(root)||root.version!==1||root.otherSim?.version!==1||Object.hasOwn(root,'kind')))return fail('invalid-native-root');
  if(!record(worldRef)||root.world!==worldRef)return fail('foreign-world-reference');
  const directory=createPopulationDirectory(root),local=residentIdsForSimulation(root);
  if(currentResidenceId(root)!==m.dwellingId||directory.activeDwellingId!==m.dwellingId)return fail('dwelling-mismatch');
  if(local.length<1||local.length>4||!same(local,directory.getDwellingResidents(m.dwellingId)))return fail('local-membership');
  if(!Array.isArray(localActorRefs)||localActorRefs.length!==local.length)return fail('actor-reference-mismatch');
  const refs=new Map(),actors=new Set();
  for(const entry of localActorRefs){
   if(!exact(entry,['id','actor'])||!local.includes(entry.id)||refs.has(entry.id)||
     !record(entry.actor)||savedResidentActor(root,entry.id)!==entry.actor||actors.has(entry.actor))
    return fail('actor-reference-mismatch');
   refs.set(entry.id,entry.actor);actors.add(entry.actor);
  }
  if(!local.includes(root.selectedSim)||!local.includes(hudId)||
    (queueActorId!==null&&!local.includes(queueActorId)))return fail('foreign-view');
  // This native session has one admitted home only; never manufacture a
  // second household or infer a physical location from residence.
  for(const p of directory.list()){
   const active=p.status==='resident';
   if(active!==refs.has(p.id))return fail('local-membership');
   if(!active&&!['unassigned','unhoused','deleted'].includes(p.status))return fail('unsupported-remote-residence');
  }
  const indexed=indexCityPopulationOwners(catalog,directory,[{dwellingId:m.dwellingId,householdId:m.householdId,lotId:m.lotId}],
   local.map(personId=>({personId,kind:'unknown'})),{householdId:m.householdId,selectedId:root.selectedSim});
  if(!indexed.ok)return indexed;
  const people=indexed.people.map(p=>Object.freeze({id:p.id,displayName:p.displayName,status:p.status,source:p.source,
   familyId:p.familyId,dwellingId:p.dwellingId,mappedHouseholdId:p.householdId,
   lotId:p.homeLotId,localSimulation:refs.has(p.id),presence:p.location?.kind??null}));
  const view=Object.freeze({mode:integrated?'integrated-native':'legacy-v1',
   mapping:Object.freeze({sourceSchema:1,cityId:catalog.cityId,catalogRevision:catalog.revision,
    householdId:m.householdId,dwellingId:m.dwellingId,lotId:m.lotId}),
   nativeSelectedId:root.selectedSim,hudId,queueActorId,localIds:Object.freeze([...local]),
   people:Object.freeze(people),referenceOnlyIds:Object.freeze([...directory.referenceOnlyIds])});
  return Object.freeze({ok:true,view});
 }catch{return fail('invalid-native-context');}
}

/** Admission at a native registry intent, not another lifecycle executor.
 * Keep the native proposal, capacity, confirmation, archive, safe-position
 * and persistence checks authoritative. Called only on explicit commands.
 */
export function qualifyNativePopulationIntent(root,topology,command){
 try{
  if(!topology?.ok||!record(command)||!['admit','move-out','readmit'].includes(command.type)||!validPersonId(command.id))
   return fail('invalid-residence-command');
  const {catalog,mapping}=topology;
  const local=residentIdsForSimulation(root);
  const observed=readLocalOwners({root,catalog,mapping,expectedRevision:catalog.revision,
   worldRef:root.world,localActorRefs:local.map(id=>({id,actor:savedResidentActor(root,id)})),
   hudId:root.selectedSim,queueActorId:null});
  if(!observed.ok)return fail('foreign-residence-owner');
  const person=observed.view.people.find(p=>p.id===command.id);
  if(command.type==='admit'){
   if(!person||person.source!=='library'||!['unassigned','unhoused'].includes(person.status))
    return fail('unknown-profile');
  }else if(command.type==='move-out'){
   if(!person?.localSimulation||person.mappedHouseholdId!==mapping.householdId)
    return fail('not-active-resident');
  }else if(person?.status!=='unhoused'||!savedResidentActor(root,command.id))
   return fail('not-independent-former-resident');
  return Object.freeze({ok:true,id:command.id,householdId:mapping.householdId,dwellingId:mapping.dwellingId,lotId:mapping.lotId});
 }catch{return fail('foreign-residence-owner');}
}
