/** Explicit native one-house context. This is not a CityState or save authority. */
import {currentResidenceId,isIndependentIntegratedHousehold} from '../resident-registry.js';
import {isP1StagedRoot,isP1StageToken,requireP1StagedOwner} from './p1-staged-city.js';
import {resolveLegacyLot,getLot,getDistrict} from './catalog.js';
import {restoreFinancialHistory,FINANCE_HISTORY_LIMIT} from '../finance-ledger.js';
import {hasOwnedRows,readOwnedEffect,createOwnedEffect,sameOwnedDestination,invalidOwnedEffect} from './effect-address.js';

const scopes=new WeakMap(),record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const ownerId=x=>typeof x==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(x);
const dwellingId=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(x);
function reject(reason){throw Object.assign(new TypeError(reason),{reason});}
function inspect(root,topology,reason){
 const catalog=topology?.catalog,mapping=topology?.mapping;
 const native=isIndependentIntegratedHousehold(root)||(record(root)&&root.version===1&&
  record(root.otherSim)&&root.otherSim.version===1&&!Object.hasOwn(root,'kind'));
 if(!native||!record(root.world)||topology?.ok!==true||
  !exact(mapping,['sourceSchema','dwellingId','householdId','lotId'])||mapping.sourceSchema!==1||
  !dwellingId(mapping.dwellingId)||!ownerId(mapping.householdId)||!ownerId(mapping.lotId)||
  currentResidenceId(root)!==mapping.dwellingId)reject(reason);
 const mapped=resolveLegacyLot(catalog,mapping.sourceSchema),lot=getLot(catalog,mapping.lotId);
 if(!mapped.ok||mapped.lot!==lot||lot.kind!=='residential'||!lot.available||
  !getDistrict(catalog,lot.districtId)?.available||!ownerId(catalog.cityId)||
  !Number.isSafeInteger(catalog.revision)||catalog.revision<1)reject(reason);
 return {root,world:root.world,topology,catalog,mapping,sourceSchema:mapping.sourceSchema,
  catalogRevision:catalog.revision,cityId:catalog.cityId,householdId:mapping.householdId,
  dwellingId:mapping.dwellingId,lotId:mapping.lotId};
}
export function captureNativeEffectOwner(root,topology){
 if(isP1StagedRoot(root))reject('p1-legacy-token-forbidden');
 const scope=inspect(root,topology,'invalid-native-effect-owner');
 const descriptor=Object.freeze({schema:1,cityId:scope.cityId,householdId:scope.householdId,
  dwellingId:scope.dwellingId,lotId:scope.lotId});
 const token=Object.freeze({});scopes.set(token,Object.freeze({...scope,descriptor}));return token;
}
export function requireNativeEffectOwner(root,token,mapping){
 if(isP1StagedRoot(root)||isP1StageToken(token))return requireP1StagedOwner(root,token,mapping);
 if(token===undefined){
  if(mapping!==undefined)reject('missing-native-effect-owner');
  return undefined;
 }
 const saved=scopes.get(token);
 if(!saved||saved.root!==root||(mapping!==undefined&&mapping!==saved.mapping))reject('stale-native-effect-owner');
 const current=inspect(root,saved.topology,'stale-native-effect-owner');
 for(const k of ['root','world','topology','catalog','mapping','sourceSchema','catalogRevision',
  'cityId','householdId','dwellingId','lotId'])if(current[k]!==saved[k])reject('stale-native-effect-owner');
 return saved.descriptor;
}
/** Validate the complete queue before its first stock/placement mutation.
 * Untagged orders retain their native path; tagged orders require a destination. */
export function ownedDeliveryTargets(root,rows,domain,token){
 const owner=requireNativeEffectOwner(root,token),strict=hasOwnedRows(rows),ids=new Set(),targets=new Set();
 for(const row of rows){
  const effect=readOwnedEffect(row,domain);
  if(strict){
   if(typeof row?.id!=='string'||ids.has(row.id))invalidOwnedEffect();
   ids.add(row.id);
  }
  if(!effect||sameOwnedDestination(effect,owner))targets.add(row);
 }
 return targets;
}
/** A bounded native journal cursor, not an idempotency store. No tick is run here. */
export function captureNativeFinanceCursor(root){
 const history=root.financialHistory,canonical=restoreFinancialHistory(history);
 if(JSON.stringify(canonical)!==JSON.stringify(history))reject('invalid-native-finance-cursor');
 return {nextId:history.nextId,rows:history.entries.map(row=>JSON.stringify(row))};
}
export function scopeNativeFinanceSince(root,cursor,owner){
 const history=root.financialHistory,delta=history.nextId-cursor.nextId;
 if(!Number.isSafeInteger(delta)||delta<0||!Array.isArray(history.entries)||
  history.entries.length!==Math.min(FINANCE_HISTORY_LIMIT,cursor.rows.length+delta))
  reject('invalid-native-finance-append');
 const oldCount=Math.max(0,history.entries.length-delta),oldRows=cursor.rows.slice(-oldCount);
 for(let i=0;i<oldCount;i++)if(JSON.stringify(history.entries[i])!==oldRows[i])
  reject('invalid-native-finance-append');
 if(delta===0)return;
 const entries=history.entries.map((entry,i)=>{
  if(i<oldCount)return entry;
  const previous=readOwnedEffect(entry,'finance');
  if(previous&&!sameOwnedDestination(previous,owner))invalidOwnedEffect();
  return {...entry,ownedEffect:createOwnedEffect(owner,'finance',entry.id)};
 });
 root.financialHistory={...history,entries};
}
