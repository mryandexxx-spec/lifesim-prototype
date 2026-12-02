// Native reference only: no production changes and no candidate adapter.
import '../../src/household.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {spawnSync} from 'node:child_process';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../../src/household.js';
import {createProfile} from '../../src/trait-catalog.js';
import {proposeCharacterCreation} from '../../src/character-library.js';
import {proposeResidentAdmission} from '../../src/a5-admission.mjs';
import {createPopulationDirectory} from '../../src/population-directory.js';
import {savedResidentActor,isIndependentIntegratedHousehold,snapshotIndependentHousehold} from '../../src/resident-registry.js';
import {residentIdsForSimulation} from '../../src/resident-activity-runtime.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite} from '../../src/independent-migration-stage.js';
import {enqueueAction,parkQueuedHead,retryBlockedAction,pendingActions,blockedActions} from '../../src/action-queue.js';
import {payHouseholdBill,householdBillView,BILL_AMOUNT,BILL_PERIOD_DAYS} from '../../src/household-bills.js';
import {homeMarketListing,proposeHomeDelivery,settleHomeDeliveries} from '../../src/marketplace-home.js';
import {recordFinanceChange,FINANCE_HISTORY_LIMIT} from '../../src/finance-ledger.js';
const print=(kind,details)=>console.log(JSON.stringify({kind,...details}));
const copy=x=>JSON.parse(JSON.stringify(x));
const bytes=x=>JSON.stringify(x);
const digest=x=>createHash('sha256').update(x).digest('hex');
const metric=x=>({bytes:Buffer.byteLength(x),sha256:digest(x)});
const ok=r=>{assert.equal(r?.ok,true,r?.reason??'expected ok');return r;};
const seed=0x574f524c;
function seeded(fn){const original=Math.random;let state=seed,count=0;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;count++;return state/4294967296;};try{const result=fn();return {result,count};}finally{Math.random=original;}}
function fixture(n=2,{waiting=false}={}){
 let root=loadHousehold(copy(newHousehold('2026-11-21'))),ids=[];
 const templates=[['female','female_casualsuit02','Вера'],['male','male_worksuit01','Леон'],['female','female_casualsuit02','Ожидание']];
 for(let i=0;i<n-2+Number(waiting);i++){
  const [sex,outfitId,firstName]=templates[i];
  const p=ok(proposeCharacterCreation(root,{identity:{firstName,lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex,axes:[0,0,0],outfitId}},loadHousehold));
  root=p.root;
  if(i<n-2){root=ok(proposeResidentAdmission(root,p.id)).root;ids.push(p.id);}
 }
 setHouseholdAutonomy(root,false);
 root=loadHousehold(copy(root));
 return {root,ids,raw:bytes(root)};
}
function storage(raw){
 const map=new Map([['source',raw]]);let fault=null;
 return {map,inject(v){fault=v;},getItem(k){return map.get(k)??null;},setItem(k,v){
  assert.equal(k,'candidate');
  if(fault==='quota'){const e=Error('quota');e.name='QuotaExceededError';throw e;}
  map.set(k,v);
  if(fault==='after-write')throw Error('after write');
 }};
}
function bound(f){
 const s=storage(f.raw),session=openIndependentStorageSession(s,'source','candidate');
 assert.equal(session.status,'ready',session.reason);ok(session.write());
 assert.ok(isIndependentIntegratedHousehold(session.root));return {s,session};
}
const move=(session,id)=>ok(session.residence({type:'move-out',id,confirmed:true}));
function casOnly(f){const b=bound(f);move(b.session,'alex');move(b.session,'mira');assert.deepEqual(residentIdsForSimulation(b.session.root),f.ids);return b;}
function actors(root){const ids=residentIdsForSimulation(root),d=createPopulationDirectory(root);assert.deepEqual([...d.getDwellingResidents(d.activeDwellingId)].sort(),[...ids].sort());const refs=ids.map(id=>savedResidentActor(root,id));assert.ok(refs.every(Boolean));assert.equal(new Set(refs).size,ids.length);return ids;}
function apply(r,p,keys){for(const k of keys)r[k]=p[k];}

import {readFileSync} from 'node:fs';
import {createCityCatalog} from '../../src/city/catalog.js';
import {createNativeSeam} from './native-seam.mjs';
const catalogBytes=readFileSync(new URL('../../tests/fixtures/world-02-b0.json',import.meta.url));
assert.equal(digest(catalogBytes),'dfcf7d7d49b0a35658b8a2e632f2d539aa1fb14ede71f653ccb012f66df539ce');
const catalog=ok(createCityCatalog(JSON.parse(catalogBytes))).catalog;
const mapping={sourceSchema:1,dwellingId:'dwelling_1',householdId:'house-explicit',lotId:'lot-z'};
function seam(getRoot,session=null,map=mapping){return createNativeSeam({getRoot,session,catalog,mapping:map,clock:()=>0});}
const bill=cycle=>({kind:'bill.pay',actorId:null,householdId:mapping.householdId,lotId:mapping.lotId,cycle});
const issue=(s,i)=>ok(s.issue(i)).token;
const command=(s,kind,id,lane,seq)=>ok(s.queueIntent(kind,id,lane,seq)).intent;
test('native V1 loaded 2/3/4, waiting and detached owner mapping; no fallback',()=>seeded(()=>{
 for(const n of [2,3,4]){
  const f=fixture(n,{waiting:true}),r=f.root,before=bytes(r),s=ok(seam(()=>r)),view=ok(s.read()).index;
  assert.equal(view.localIds.length,n);assert.equal(view.control.householdId,'house-explicit');assert.equal(view.control.lotId,'lot-z');
  const waiting=createPopulationDirectory(r).list().find(p=>p.status==='unassigned');assert.equal(view.person(waiting.id).status,'waiting');assert.equal(view.person(waiting.id).householdId,null);
  assert.throws(()=>view.control.lotId='lot-a');assert.equal(bytes(r),before);
  for(const map of [{...mapping,lotId:'lot-a'},{...mapping,dwellingId:'foreign'},{...mapping,sourceSchema:2}])assert.equal(seam(()=>r,null,map).ok,false);
  assert.equal(s.issue({...bill(1),lotId:'lot-a'}).ok,false);assert.equal(bytes(r),before);
 }
}));
test('V1 queue command exact native delta; wrong actor, foreign lot, stale incarnation and peer isolation',()=>seeded(()=>{
 const r=fixture(4).root,a=r.selectedSim,b=residentIdsForSimulation(r).find(id=>id!==a),s=ok(seam(()=>r)),q=r.actionQueues;
 const x=enqueueAction(q,a,{type:'object',actionId:'bed'}),y=enqueueAction(q,b,{type:'object',actionId:'shower'});assert.ok(x&&y);
 assert.equal(parkQueuedHead(q,a,x.seq,'unreachable-route',r.minutes),true);
 const i=command(s,'queue.retry',a,'blocked',x.seq),before=bytes(r);
 assert.equal(s.issue({...i,actorId:b}).ok,false);assert.equal(s.issue({...i,lotId:'lot-a'}).ok,false);assert.equal(s.issue({...i,incarnation:i.incarnation+1}).ok,false);assert.equal(bytes(r),before);
 const control=copy(q);assert.ok(retryBlockedAction(control,a,x.seq,r.minutes));
 const t=issue(s,i);assert.equal(s.execute(t,i).ok,true);assert.equal(bytes(q),bytes(control));assert.equal(s.execute(t,i).ok,false);
 assert.equal(pendingActions(q,b)[0].seq,y.seq);assert.equal(blockedActions(q,a).length,0);
}));
test('same queue seq replaced by different entry or queue root rejects before effect',()=>seeded(()=>{
 for(const replacement of ['entry','queue']){
  const r=fixture().root,a=r.selectedSim,x=enqueueAction(r.actionQueues,a,{type:'object',actionId:'bed'}),s=ok(seam(()=>r));
  const i=command(s,'queue.remove',a,'active',x.seq),t=issue(s,i);
  if(replacement==='entry')r.actionQueues.byResident[a][0]={...x};else r.actionQueues=copy(r.actionQueues);
  const before=bytes(r);assert.equal(s.execute(t,i).ok,false);assert.equal(bytes(r),before);
 }
}));
test('actual root replacement, selection change and explicit ABA hook revoke commands',()=>seeded(()=>{
 for(const change of ['root','selection','aba']){
  let r=fixture().root;const a=r.selectedSim,x=enqueueAction(r.actionQueues,a,{type:'object',actionId:'bed'}),s=ok(seam(()=>r)),i=command(s,'queue.remove',a,'active',x.seq),t=issue(s,i);
  if(change==='root')r=loadHousehold(copy(r));else if(change==='selection')r.selectedSim=a==='alex'?'mira':'alex';else {r.selectedSim='mira';s.invalidate();r.selectedSim=a;}
  const before=bytes(r);assert.equal(s.execute(t,i).ok,false);assert.equal(bytes(r),before);
 }
}));
test('V1 bill exact native projection, old intent cannot pay next cycle',()=>seeded(()=>{
 const r=fixture().root;r.minutes=BILL_PERIOD_DAYS*2*1440+480;r.otherSim.minutes=r.minutes;
 const s=ok(seam(()=>r)),i=bill(1),t=issue(s,i),duplicate=issue(s,i);
 const reference=copy(r),p=ok(payHouseholdBill(reference));apply(reference,p,['shop','financialHistory','householdBills']);
 assert.equal(s.execute(t,i).ok,true);assert.equal(bytes(r),bytes(reference));assert.equal(s.execute(t,i).ok,false);assert.equal(s.execute(duplicate,i).ok,false);
 const i2=bill(2),p2=ok(payHouseholdBill(reference));apply(reference,p2,['shop','financialHistory','householdBills']);assert.equal(s.execute(issue(s,i2),i2).ok,true);assert.equal(bytes(r),bytes(reference));assert.equal(householdBillView(r).unpaidCount,0);
}));
test('external native payment invalidates old bill capability',()=>seeded(()=>{
 const r=fixture().root;r.minutes=BILL_PERIOD_DAYS*2*1440+480;r.otherSim.minutes=r.minutes;
 const s=ok(seam(()=>r)),i=bill(1),t=issue(s,i);apply(r,ok(payHouseholdBill(r)),['shop','financialHistory','householdBills']);const before=bytes(r);
 assert.equal(s.execute(t,i).ok,false);assert.equal(bytes(r),before);
}));
test('branded CAS-only actual session, native durable queue operation, reopen and old root rejection',()=>seeded(()=>{
 const f=fixture(4),{s:store,session}=casOnly(f),r=session.root,old=session.root;
 const s=ok(seam(()=>session.root,session)),v=ok(s.read()).index;
 assert.deepEqual([...v.localIds].sort(),[...f.ids].sort());assert.equal(v.person('alex').status,'archived');
 assert.equal(seam(()=>copy(r)).ok,false);
 const a=r.selectedSim,x=enqueueAction(r.actionQueues,a,{type:'object',actionId:'bed'});assert.ok(x);ok(session.write());
 const i=command(s,'queue.remove',a,'active',x.seq),t=issue(s,i);assert.equal(s.execute(t,i).ok,true);assert.equal(pendingActions(r.actionQueues,a).length,0);
 const reopen=openIndependentStorageSession(store,'source','candidate');assert.equal(reopen.status,'ready');assert.equal(pendingActions(reopen.root.actionQueues,a).length,0);assert.equal(store.map.get('source'),f.raw);
 const y=enqueueAction(r.actionQueues,a,{type:'object',actionId:'shower'});assert.ok(y);ok(session.write());const i2=command(s,'queue.remove',a,'active',y.seq),t2=issue(s,i2);
 ok(session.residence({type:'readmit',id:'mira'}));assert.notEqual(session.root,old);const before=bytes(snapshotIndependentHousehold(session.root));assert.equal(s.execute(t2,i2).ok,false);assert.equal(bytes(snapshotIndependentHousehold(session.root)),before);
}));
test('bound native after-write ambiguity and quota conservatively fence all new commands',()=>seeded(()=>{
 for(const fault of ['after-write','quota']){
  const f=fixture(4),{s:store,session}=casOnly(f),r=session.root,a=r.selectedSim,q=r.actionQueues;
  const x=enqueueAction(q,a,{type:'object',actionId:'bed'}),y=enqueueAction(q,a,{type:'object',actionId:'shower'});assert.ok(x&&y);ok(session.write());
  const s=ok(seam(()=>session.root,session)),i=command(s,'queue.remove',a,'active',x.seq),j=command(s,'queue.remove',a,'active',y.seq),t=issue(s,i),u=issue(s,j),old=store.map.get('candidate');
  store.inject(fault);assert.equal(s.execute(t,i).reason,'unknown-outcome');
  assert.equal(store.map.get('candidate')!==old,fault==='after-write');assert.equal(session.verify(),false);
  const before=bytes(snapshotIndependentHousehold(r));assert.equal(s.execute(u,j).ok,false);assert.equal(s.issue(j).ok,false);assert.equal(bytes(snapshotIndependentHousehold(r)),before);
  assert.equal(pendingActions(q,a)[0].seq,y.seq);assert.equal(store.map.get('source'),f.raw);
 }
}));
