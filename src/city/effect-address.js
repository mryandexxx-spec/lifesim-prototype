/** Additive address for native effects; no new balance, sequence or receipt ledger. */
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=['schema','cityId','householdId','dwellingId','lotId','domain','effectId'];
const domains=new Set(['finance','delivery.home','delivery.pantry','delivery.ready']);
const ownerId=x=>typeof x==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(x);
const dwellingId=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(x);
const effectId=x=>typeof x==='string'&&x.length>0&&x.length<=160&&!/[\u0000-\u001f]/.test(x);
export function invalidOwnedEffect(){throw new TypeError('invalid-owned-effect');}
export const hasOwnedEffect=row=>row!==null&&typeof row==='object'&&Object.hasOwn(row,'ownedEffect');
export function hasOwnedRows(rows){
 if(rows===null||typeof rows!=='object')return false;
 if(Object.hasOwn(rows,'ownedEffect'))invalidOwnedEffect();
 return Object.values(rows).some(hasOwnedEffect);
}
function valid(value,domain,id){
 return record(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))&&
  value.schema===1&&ownerId(value.cityId)&&ownerId(value.householdId)&&dwellingId(value.dwellingId)&&
  ownerId(value.lotId)&&domains.has(domain)&&value.domain===domain&&effectId(id)&&value.effectId===id;
}
export function createOwnedEffect(owner,domain,id){
 const value={schema:1,cityId:owner?.cityId,householdId:owner?.householdId,
  dwellingId:owner?.dwellingId,lotId:owner?.lotId,domain,effectId:id};
 if(!valid(value,domain,id))invalidOwnedEffect();
 return value;
}
/** Only absence is legacy. Present-invalid never downgrades to an unscoped row. */
export function readOwnedEffect(row,domain){
 if(!hasOwnedEffect(row))return null;
 const value=row.ownedEffect;
 if(!record(row)||!valid(value,domain,row.id))invalidOwnedEffect();
 return {...value};
}
export function ownedEffectKey(value){
 if(!valid(value,value?.domain,value?.effectId))invalidOwnedEffect();
 return JSON.stringify([1,value.cityId,'household',value.householdId,value.domain,value.effectId]);
}
export function sameOwnedDestination(value,owner){
 return Boolean(owner&&['cityId','householdId','dwellingId','lotId'].every(k=>value[k]===owner[k]));
}
