/**
 * CAS-01.1 foundational resident-addressing seam. Existing Alex/Mira live in
 * the exact original root/otherSim v1 locations. This module deliberately does
 * NOT make provisional actors playable, saved, ticked or rendered: that belongs
 * to later CAS-01 stages with explicit migration and resource reservations.
 */
import {validPersonId} from './social-graph.js';
import {createResidentMembership,MAX_HOUSE_RESIDENTS,DEFAULT_DWELLING_ID} from './resident-membership.js';

export const LEGACY_RESIDENT_IDS=Object.freeze(['alex','mira']);
export {MAX_HOUSE_RESIDENTS};
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);

/** No fallback: unrecognized IDs are not aliases for Alex. */
export function strictLegacyActor(root,id){
  if(!isRecord(root))return null;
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
 const legacy=strictLegacyActor(root,id);if(legacy)return legacy;
 if(!EXTRA_ID.test(id)||!Object.hasOwn(root?.population?.residentsById||{},id))return null;
 const entry=root.population.residentsById[id];
 return entry?.id===id&&entry.actor?.version===1?entry.actor:null;
}
export function residentStorageIdentity(root,id){
 if(id==='alex'||id==='mira')return savedResidentActor(root,id)?{firstName:id==='alex'?'Алекс':'Мира',lastName:'',lifeStage:'adult'}:null;
 if(!savedResidentActor(root,id))return null;
 return root.population.residentsById[id].identity??null;
}
export function currentResidenceId(root){
 return root?.population?.linksByResident?.alex?.dwellingId??DEFAULT_DWELLING_ID;
}
export function admittedResidentIds(root){
 const extras=Object.keys(root?.population?.residentsById||{}).filter(id=>EXTRA_ID.test(id)&&savedResidentActor(root,id)).sort((a,b)=>Number(a.slice(9))-Number(b.slice(9)));
 // Compatibility transport: these two slots remain active in v1.
 return [...LEGACY_RESIDENT_IDS,...extras];
}
export function activeResidenceIds(root){
 const dwelling=currentResidenceId(root);
 return admittedResidentIds(root).filter(id=>LEGACY_RESIDENT_IDS.includes(id)||root.population.linksByResident?.[id]?.dwellingId===dwelling);
}
export function activeAdditionalIds(root){return activeResidenceIds(root).filter(id=>!LEGACY_RESIDENT_IDS.includes(id));}
