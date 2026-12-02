// Diagnostic adapter only; do not import from production. One actual native authority.
import {createOwnerIndex,createIssuer} from './owner-seam.mjs';
import {resolveLegacyLot} from '../../src/city/catalog.js';
import {createPopulationDirectory} from '../../src/population-directory.js';
import {isIndependentIntegratedHousehold,savedResidentActor,currentResidenceId} from '../../src/resident-registry.js';
import {residentIdsForSimulation} from '../../src/resident-activity-runtime.js';
import {householdBillView,payHouseholdBill} from '../../src/household-bills.js';
import {pendingActions,blockedActions,retryBlockedAction,removeQueuedAction,removeBlockedAction} from '../../src/action-queue.js';

const fail=reason=>Object.freeze({ok:false,reason});
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const assert=(x,msg)=>{if(!x)throw Error(msg);};
const sameSet=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
function describe(root,catalog,mapping,mode){
 assert(exact(mapping,['sourceSchema','dwellingId','householdId','lotId'])&&mapping.sourceSchema===1,'invalid-mapping');
 const mapped=resolveLegacyLot(catalog,mapping.sourceSchema);
 assert(mapped.ok&&mapped.lot.id===mapping.lotId&&mapped.lot.available,'lot-mapping-mismatch');
 assert(mode==='branded-bound'?isIndependentIntegratedHousehold(root):root?.version===1&&root.otherSim?.version===1&&!Object.hasOwn(root,'kind'),'invalid-native-authority');
 const d=createPopulationDirectory(root),local=residentIdsForSimulation(root);
 assert(d.activeDwellingId===mapping.dwellingId&&currentResidenceId(root)===mapping.dwellingId,'dwelling-mapping-mismatch');
 assert(sameSet(local,d.getDwellingResidents(d.activeDwellingId)),'local-membership-mismatch');
 const refs=local.map(id=>savedResidentActor(root,id));
 assert(refs.every(Boolean)&&new Set(refs).size===local.length,'actor-reference-mismatch');
 const people=d.list().map(p=>{
  const active=p.status==='resident';
  assert(active||['unassigned','unhoused','deleted'].includes(p.status),'unsupported-remote-residence');
  const status=active?'housed':p.status==='unassigned'?'waiting':p.status==='unhoused'?'archived':'deleted';
  return {id:p.id,status,familyId:p.familyId,householdId:active?mapping.householdId:null,dwellingId:active?mapping.dwellingId:null,presence:active?'unknown':null};
 });
 const control={householdId:mapping.householdId,dwellingId:mapping.dwellingId,lotId:mapping.lotId,selectedId:root.selectedSim};
 const result=createOwnerIndex({schema:1,catalogRevision:catalog.revision,lots:catalog.lots.map(l=>l.id),households:[{id:mapping.householdId}],dwellings:[{id:mapping.dwellingId,householdId:mapping.householdId,lotId:mapping.lotId}],people,control},{mode,catalogRevision:catalog.revision,dwellingId:d.activeDwellingId,members:local});
 assert(result.ok,result.reason);
 return {index:result.index,refs,stamp:JSON.stringify([control,people.map(p=>[p.id,p.status,p.familyId,p.dwellingId])])};
}
export function createNativeSeam({getRoot,session=null,catalog,mapping,clock}){
 try{
  assert(typeof getRoot==='function'&&typeof clock==='function','invalid-adapter');
  const mode=session?'branded-bound':'legacy-v1',fixed=Object.freeze({...mapping});
  const current=()=>session?session.root:getRoot();
  assert(!session||session.status==='ready'&&session.verify()&&getRoot()===session.root,'invalid-session');
  const initial=current(),first=describe(initial,catalog,fixed,mode);
  let generation=1,revoked=false;
  const observe=()=>{
   const r=current();
   if(revoked||r!==initial||session&&(!session.verify()||getRoot()!==r))return null;
   const now=describe(r,catalog,fixed,mode);
   if(now.stamp!==first.stamp||now.refs.length!==first.refs.length||now.refs.some((x,i)=>x!==first.refs[i])){revoked=true;generation++;return null;}
   return {authority:r,epoch:1,generation,index:now.index};
  };
  // Reference identities, never serialized IDs, are the proof of current native
  // queue entry; state object + cycle/activation proof of displayed bill.
  let serial=0;
  const identity=new WeakMap(),queues=new WeakMap();
  function refProof(obj,key){
   if(!obj||typeof obj!=='object')return null;
   let m=identity.get(obj);if(!m){m=new Map();identity.set(obj,m);}
   if(!m.has(key))m.set(key,++serial);return m.get(key);
  }
  function queueEntry(root,i){
   const q=root.actionQueues,items=i.lane==='active'?pendingActions(q,i.actorId):blockedActions(q,i.actorId);
   if(!Array.isArray(items))return null;
   return items.find(x=>x.seq===i.seq)??null;
  }
  const probe=i=>{
   const r=current();
   if(i.kind==='bill.pay'){
    const view=householdBillView(r);
    return view.ok&&view.canPay&&view.oldestCycle===i.cycle?refProof(r.householdBills,'bill:'+r.householdBills.activatedDayIndex+':'+i.cycle):null;
   }
   if(!['queue.remove','queue.retry'].includes(i.kind))return null;
   const row=queueEntry(r,i);
   if(!row)return null;
   let owner=queues.get(r.actionQueues);if(!owner){owner=new WeakMap();queues.set(r.actionQueues,owner);}
   let entries=owner.get(row);if(!entries){entries=new Map();owner.set(row,entries);}
   const key=JSON.stringify([i.actorId,i.lane,i.seq]);
   if(!entries.has(key))entries.set(key,++serial);
   const p=entries.get(key);
   // UI incarnation is the exact reference-derived proof shown at render.
   return i.incarnation===p?p:null;
  };
  function outcome(mutated){
   if(!mutated)return 'rejected-before-effects';
   if(!session)return 'confirmed'; // V1 isolated in-memory logical outcome ONLY.
   try{if(session.write(initial).ok)return 'confirmed';}catch{}
   session.lock();return 'unknown';
  }
  const handler=i=>{
   const r=current();
   if(i.kind==='bill.pay'){
    const p=payHouseholdBill(r);
    if(!p.ok||p.cycle!==i.cycle)return 'rejected-before-effects';
    Object.assign(r,{shop:p.shop,financialHistory:p.financialHistory,householdBills:p.householdBills});
    return outcome(true);
   }
   const q=r.actionQueues;
   return outcome(i.kind==='queue.retry'?retryBlockedAction(q,i.actorId,i.seq,r.minutes):
    i.lane==='active'?removeQueuedAction(q,i.actorId,i.seq):removeBlockedAction(q,i.actorId,i.seq));
  };
  const issuer=createIssuer({observe,probe,handlers:{'bill.pay':handler,'queue.remove':handler,'queue.retry':handler},clock});
  // Build command at display time from actual entry reference, not a caller
  // chosen incarnation. This diagnostic port returns only a detached intent.
  function queueIntent(kind,actorId,lane,seq){
   try{
    if(!observe()||!['queue.remove','queue.retry'].includes(kind)||!['active','blocked'].includes(lane)||kind==='queue.retry'&&lane!=='blocked')return fail('invalid-display');
    const r=current(),i={kind,actorId,lane,seq,householdId:fixed.householdId,lotId:fixed.lotId};
    if(actorId!==r.selectedSim)return fail('not-controlled');
    const row=queueEntry(r,i);if(!row)return fail('missing-entry');
    let owner=queues.get(r.actionQueues);if(!owner){owner=new WeakMap();queues.set(r.actionQueues,owner);}
    let entries=owner.get(row);if(!entries){entries=new Map();owner.set(row,entries);}
    const key=JSON.stringify([actorId,lane,seq]);if(!entries.has(key))entries.set(key,++serial);
    return Object.freeze({ok:true,intent:Object.freeze({...i,incarnation:entries.get(key)})});
   }catch{return fail('invalid-display');}
  }
  const read=()=>{try{const o=observe();return o?Object.freeze({ok:true,index:o.index}):fail('stale-authority');}catch{return fail('invalid-authority');}};
  return Object.freeze({ok:true,read,queueIntent,issue:issuer.issue,execute:issuer.execute,invalidate(){revoked=true;generation++;}});
 }catch(e){return fail(e.message);}
}
