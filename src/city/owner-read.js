/** WORLD-02 READ-P1. Detached observation, NOT an authority or a save schema.
 * Caller must already own the loaded native root and supply its actual references.
 * V1 has no adoption brand; this is not a trusted-boot or lifecycle proof.
 * No live callers until the separate adoption/revocation gate is qualified.
 */
import {createPopulationDirectory} from '../population-directory.js';
import {currentResidenceId,isIndependentIntegratedHousehold,savedResidentActor} from '../resident-registry.js';
import {residentIdsForSimulation} from '../resident-activity-runtime.js';
import {resolveLegacyLot,getDistrict} from './catalog.js';

const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>record(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(v);
const fail=reason=>Object.freeze({ok:false,reason});
const same=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));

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
  const people=[];
  for(const p of directory.list()){
   const active=p.status==='resident';
   if(active!==refs.has(p.id))return fail('local-membership');
   if(!active&&!['unassigned','unhoused','deleted'].includes(p.status))return fail('unsupported-remote-residence');
   people.push(Object.freeze({id:p.id,displayName:p.displayName,status:p.status,source:p.source,
    familyId:p.familyId,dwellingId:p.dwellingId,mappedHouseholdId:active?m.householdId:null,
    lotId:active?m.lotId:null,localSimulation:active,presence:active?'unknown':null}));
  }
  const view=Object.freeze({mode:integrated?'integrated-native':'legacy-v1',
   mapping:Object.freeze({sourceSchema:1,cityId:catalog.cityId,catalogRevision:catalog.revision,
    householdId:m.householdId,dwellingId:m.dwellingId,lotId:m.lotId}),
   nativeSelectedId:root.selectedSim,hudId,queueActorId,localIds:Object.freeze([...local]),
   people:Object.freeze(people),referenceOnlyIds:Object.freeze([...directory.referenceOnlyIds])});
  return Object.freeze({ok:true,view});
 }catch{return fail('invalid-native-context');}
}
