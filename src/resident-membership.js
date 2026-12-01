/**
 * CAS-01.2. Residence, household membership and blood kinship are separate
 * concepts. Immutable in-memory index; no gameplay or save mutation.
 */
import {validPersonId} from './social-graph.js';

export const DEFAULT_FAMILY_ID='family_1';
export const DEFAULT_DWELLING_ID='dwelling_1';
export const MAX_HOUSE_RESIDENTS=4;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const membershipId=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(x);
const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);

/**
 * linksByResident: {id:{familyId,dwellingId}}, optional for old Alex/Mira.
 * kinship: explicit {fromId,toId,type:'parent'|'sibling'} only.
 * 'child' is a read-only reverse of 'parent'; same surname/family gives no kin.
 */
export function createResidentMembership(residentIds,linksByResident={},kinship=[]){
  return buildMembership(residentIds,linksByResident,kinship,false);
}

/** Explicit links for every known identity; absence is null, not a legacy default.
 * This read contract does not authorize or persist a move, or imply simulation. */
export function createPopulationMembership(residentIds,linksByResident,kinship=[]){
  return buildMembership(residentIds,linksByResident,kinship,true);
}
const absentOrId=v=>v===null||membershipId(v);
const empty=Object.freeze([]);
function buildMembership(residentIds,linksByResident,kinship,world){
  if(!Array.isArray(residentIds)||(!world&&(residentIds.length<1||residentIds.length>MAX_HOUSE_RESIDENTS))||
    new Set(residentIds).size!==residentIds.length||
    !residentIds.every(validPersonId)||!record(linksByResident)||
    !Array.isArray(kinship))throw new TypeError('Invalid CAS membership');
  const ids=Object.freeze([...residentIds]),people=new Set(ids);
  if(Object.keys(linksByResident).some(id=>!people.has(id)))
    throw new TypeError('Unknown CAS membership resident');
  const links=new Map(),dwellings=new Map(),families=new Map();
  const add=(map,key,id)=>{if(key===null)return;const group=map.get(key)||[];group.push(id);map.set(key,group);};
  for(const id of ids){
    const raw=own(linksByResident,id)?linksByResident[id]:null;
    if(world){
      if(!record(raw)||!own(raw,'familyId')||!own(raw,'dwellingId')||Object.keys(raw).length!==2||
        !absentOrId(raw.familyId)||!absentOrId(raw.dwellingId))throw new TypeError('Invalid explicit population family or dwelling');
    }else if(raw!==null&&(!record(raw)||!membershipId(raw.familyId)||
      !membershipId(raw.dwellingId)))throw new TypeError('Invalid CAS family or dwelling');
    const link=Object.freeze({familyId:world?raw.familyId:raw?.familyId??DEFAULT_FAMILY_ID,
      dwellingId:world?raw.dwellingId:raw?.dwellingId??DEFAULT_DWELLING_ID});
    links.set(id,link);add(dwellings,link.dwellingId,id);add(families,link.familyId,id);
    if(world&&link.dwellingId!==null&&dwellings.get(link.dwellingId).length>MAX_HOUSE_RESIDENTS)
      throw new TypeError('Population dwelling capacity');
  }
  const relatives=new Map(),parentEdges=new Map(),edges=[],used=new Set();
  const set=(a,b,type)=>relatives.set(a+'|'+b,type);
  for(const edge of kinship){
    if(!record(edge)||!people.has(edge.fromId)||!people.has(edge.toId)||
      edge.fromId===edge.toId||!['parent','sibling'].includes(edge.type))
      throw new TypeError('Invalid CAS kinship');
    const key=edge.type==='sibling'
      ?'sibling|'+[edge.fromId,edge.toId].sort().join('|')
      :'parent|'+edge.fromId+'|'+edge.toId;
    if(used.has(key)||relatives.has(edge.fromId+'|'+edge.toId)||
      relatives.has(edge.toId+'|'+edge.fromId))
      throw new TypeError('Duplicate or conflicting CAS kinship');
    used.add(key);
    set(edge.fromId,edge.toId,edge.type);
    set(edge.toId,edge.fromId,edge.type==='parent'?'child':'sibling');
    if(edge.type==='parent'){
      const children=parentEdges.get(edge.fromId)||[];
      children.push(edge.toId);parentEdges.set(edge.fromId,children);
    }
    edges.push(Object.freeze({fromId:edge.fromId,toId:edge.toId,type:edge.type}));
  }
  // Iterative topological walk also handles long family histories without recursion.
  const indegree=new Map(ids.map(id=>[id,0]));
  for(const children of parentEdges.values())for(const child of children)indegree.set(child,indegree.get(child)+1);
  const queue=ids.filter(id=>indegree.get(id)===0);
  for(let i=0;i<queue.length;i++)for(const child of parentEdges.get(queue[i])||[]){
    const remaining=indegree.get(child)-1;indegree.set(child,remaining);if(remaining===0)queue.push(child);
  }
  if(queue.length!==ids.length)throw new TypeError('Cyclic CAS parent kinship');
  for(const group of [...dwellings.values(),...families.values()])Object.freeze(group);
  const copyLinks=Object.freeze(Object.fromEntries(ids.map(id=>[id,links.get(id)])));
  return Object.freeze({
    ids,linksByResident:copyLinks,kinship:Object.freeze(edges),
    getFamilyId:id=>links.get(id)?.familyId??null,
    getDwellingId:id=>links.get(id)?.dwellingId??null,
    getFamilyResidents:familyId=>families.get(familyId)??empty,
    getDwellingResidents:dwellingId=>dwellings.get(dwellingId)??empty,
    kinshipBetween:(fromId,toId)=>relatives.get(fromId+'|'+toId)??null
  });
}
