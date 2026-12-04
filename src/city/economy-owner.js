/** WORLD ECONOMY: bounded local household checkout using native proposals.
 * No wallet copy, new receipt scheme or generic writable root capability.
 */
import {activeResidentActor,currentResidenceId,isIndependentSoloHousehold} from '../resident-registry.js';
import {proposeKitchenRestock,proposePantryDelivery} from '../kitchen-market.js';
import {proposeReadyMealPurchase} from '../ready-food.js';
import {proposeHomeDelivery} from '../marketplace-home.js';
import {payHouseholdBill} from '../household-bills.js';

const intents=new WeakMap(),fail=reason=>({ok:false,reason});
const fields=Object.freeze({
 restock:['kitchen'],pantry:['kitchen'],ready:['kitchen'],home:['homeMarket'],bill:['householdBills']
});
export function captureEconomyIntent(root,actorId,mapping,raw){
 const actor=activeResidentActor(root,actorId),type=raw?.type;
 if(!actor||!mapping||currentResidenceId(root)!==mapping.dwellingId||
    !mapping.householdId||!mapping.lotId||!root.world||!Object.hasOwn(fields,type))return null;
 if(type==='bill'){
  if(!Number.isSafeInteger(raw.cycle)||!Number.isSafeInteger(raw.anchor))return null;
 }else if(typeof raw.itemId!=='string'||!raw.itemId)return null;
 if(type==='ready'&&!['phone','fridge'].includes(raw.channel))return null;
 const keys=['shop','financialHistory',...fields[type]],cmd=Object.freeze({type,itemId:raw.itemId,channel:raw.channel,cycle:raw.cycle,anchor:raw.anchor});
 const token=Object.freeze({});
 intents.set(token,{root,actorId,actor,mapping,dwellingId:mapping.dwellingId,householdId:mapping.householdId,
   lotId:mapping.lotId,world:root.world,keys,cmd,refs:keys.map(k=>root[k]),bytes:JSON.stringify(keys.map(k=>root[k]))});
 return token;
}
function currentIntent(token,root,mapping){
 const s=intents.get(token);
 if(!s||s.root!==root||s.mapping!==mapping||s.world!==root.world||
    s.actor!==activeResidentActor(root,s.actorId)||s.dwellingId!==currentResidenceId(root)||
    s.dwellingId!==mapping.dwellingId||s.householdId!==mapping.householdId||s.lotId!==mapping.lotId||
    s.keys.some((k,i)=>root[k]!==s.refs[i])||JSON.stringify(s.keys.map(k=>root[k]))!==s.bytes)return null;
 return s;
}
export function projectEconomyIntent(token,root,mapping){
 const s=currentIntent(token,root,mapping);
 if(!s)return fail('stale-economy-intent');
 const {type,itemId,channel,cycle,anchor}=s.cmd;
 let tx;
 switch(type){
  case 'restock':tx=proposeKitchenRestock(root,itemId,s.actorId);break;
  case 'pantry':tx=proposePantryDelivery(root,itemId,s.actorId);break;
  case 'ready':tx=proposeReadyMealPurchase(root,itemId,channel,s.actorId);break;
  case 'home':tx=proposeHomeDelivery(root,itemId,s.actorId);break;
  case 'bill':
   if(root.householdBills?.activatedDayIndex!==anchor)return fail('stale-invoice');
   tx=payHouseholdBill(root);
   if(tx.ok&&tx.cycle!==cycle)return fail('stale-invoice');
   break;
 }
 if(!tx?.ok)return tx??fail('invalid-economy-intent');
 const changes=Object.fromEntries(s.keys.map(k=>[k,tx[k]]));
 if(s.keys.some(k=>!changes[k]))return fail('invalid-economy-projection');
 return {ok:true,tx,changes};
}
export function adoptEconomyIntent(token,root,mapping,plan){
 if(!currentIntent(token,root,mapping)||!plan?.ok)return false;
 intents.delete(token);
 Object.assign(root,plan.changes);
 return true;
}
export function commitV1EconomyIntent(token,root,mapping,write,fence){
 if(root?.version!==1||isIndependentSoloHousehold(root))return fail('invalid-economy-root');
 const plan=projectEconomyIntent(token,root,mapping);
 if(!plan.ok)return plan;
 const candidate={...root,...plan.changes},expected=JSON.stringify(candidate);
 const saved=write(candidate);
 if(!saved.ok)return saved;
 try{
  if(adoptEconomyIntent(token,root,mapping,plan)&&JSON.stringify(root)===expected)return plan.tx;
 }catch{}
 fence();return fail('uncertain-write');
}
