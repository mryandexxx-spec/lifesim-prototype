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
test('real loaded V1 2/3/4, owner identity and waiting view',()=>seeded(()=>{
 for(const n of [2,3,4]){
  const f=fixture(n,{waiting:true}),r=f.root,before=bytes(r),ids=actors(r),d=createPopulationDirectory(r);
  assert.equal(ids.length,n);assert.equal(savedResidentActor(r,'alex'),r);assert.equal(savedResidentActor(r,'mira'),r.otherSim);
  assert.equal(d.list().filter(x=>x.status==='unassigned').length,1);const waiting=d.list().find(x=>x.status==='unassigned');
  assert.equal(savedResidentActor(r,waiting.id),null);assert.equal(savedResidentActor(r,'unknown'),null);
  assert.equal(bytes(r),before);print('v1-fixture',{n,...metric(before)});
 }
 const {root}=fixture();delete root.otherSim;assert.throws(()=>createPopulationDirectory(root));
}));
test('actual bound lifecycle, old root rejected, CAS-only and frozen former actor, reload',()=>seeded(()=>{
 const f=fixture(4),{s,session}=bound(f),initial=session.root;
 assert.equal(actors(initial).length,4);move(session,'alex');assert.notEqual(session.root,initial);assert.equal(session.write(initial).ok,false);
 move(session,'mira');assert.deepEqual(actors(session.root),f.ids);
 const oldAlex=savedResidentActor(session.root,'alex'),frozen=bytes(oldAlex);
 advanceHouseholdRuntime(session.root,.30);
 assert.equal(bytes(savedResidentActor(session.root,'alex')),frozen);
 ok(session.write());const reopened=openIndependentStorageSession(s,'source','candidate');
 assert.equal(reopened.status,'ready',reopened.reason);assert.deepEqual(actors(reopened.root),f.ids);
 const prior=reopened.root;ok(reopened.residence({type:'readmit',id:'mira'}));assert.notEqual(reopened.root,prior);
 assert.ok(actors(reopened.root).includes('mira'));assert.equal(reopened.write(prior).ok,false);assert.equal(s.map.get('source'),f.raw);
 print('bound-fixture',{...metric(s.map.get('candidate')),active:actors(reopened.root)});
}));
test('native FIFO blocked retry creates new seq, does not alter peer',()=>seeded(()=>{
 for(const mode of ['v1','bound']){
  const f=fixture(4),r=mode==='v1'?f.root:casOnly(f).session.root,[a,b]=mode==='v1'?f.ids:f.ids;
  const q=r.actionQueues,x=enqueueAction(q,a,{type:'object',actionId:'bed'}),y=enqueueAction(q,b,{type:'object',actionId:'shower'});
  assert.ok(x&&y);const peer=bytes(pendingActions(q,b));
  assert.equal(parkQueuedHead(q,a,x.seq,'unreachable-route',r.minutes),true);
  assert.equal(blockedActions(q,a)[0].seq,x.seq);const retry=retryBlockedAction(q,a,x.seq,r.minutes);assert.ok(retry&&retry.seq>y.seq);
  assert.equal(blockedActions(q,a).length,0);assert.equal(bytes(pendingActions(q,b)),peer);assert.equal(retryBlockedAction(q,a,x.seq,r.minutes),null);
 }
}));
test('native bill projection pays oldest cycle; explicit second payment is different',()=>seeded(()=>{
 const r=fixture().root;r.minutes=BILL_PERIOD_DAYS*2*1440+480;r.otherSim.minutes=r.minutes;
 const before=bytes(r),balance=r.shop.credits,p=ok(payHouseholdBill(r));assert.equal(bytes(r),before);assert.equal(p.cycle,1);
 apply(r,p,['shop','financialHistory','householdBills']);assert.equal(r.shop.credits,balance-BILL_AMOUNT);
 const p2=ok(payHouseholdBill(r));assert.equal(p2.cycle,2);apply(r,p2,['shop','financialHistory','householdBills']);
 assert.equal(r.shop.credits,balance-2*BILL_AMOUNT);assert.equal(householdBillView(r).unpaidCount,0);assert.equal(payHouseholdBill(r).reason,'no-bill');
 assert.notEqual(p.entry.id,p2.entry.id);
}));
test('native furniture order and instance use separate serials, single arrival',()=>seeded(()=>{
 const r=fixture().root;r.shop.nextId=41;r.financialHistory.nextId=7;
 const item=homeMarketListing().find(x=>x.price<=r.shop.credits);assert.ok(item);
 const before=bytes(r),p=ok(proposeHomeDelivery(r,item.itemId,'alex'));assert.equal(bytes(r),before);
 assert.equal(p.order.id,'home-order-7');assert.equal(p.order.instanceId,'shop-'+item.prefabId+'-41');assert.equal(p.entry.id,'home-delivery-purchase-7');
 const balance=r.shop.credits;apply(r,p,['shop','financialHistory','homeMarket']);assert.equal(r.shop.credits,balance-p.order.price);
 r.minutes=p.order.dueAt-1;assert.equal(settleHomeDeliveries(r).length,0);r.minutes=p.order.dueAt;
 assert.equal(settleHomeDeliveries(r).length,1);assert.equal(settleHomeDeliveries(r).length,0);
 assert.equal(r.world.furniture.instances.filter(x=>x.instanceId===p.order.instanceId).length,1);assert.equal(r.shop.credits,balance-p.order.price);
}));
test('native retained finance journal is not a permanent replay guard',()=>seeded(()=>{
 const r=fixture().root;
 const tx=id=>recordFinanceChange(r,{...r.shop,credits:r.shop.credits+1},{kind:'sale',sourceId:'control',receiptId:id,atGameMinute:Math.floor(r.minutes)});
 const first=ok(tx('old-receipt'));apply(r,first,['shop','financialHistory']);assert.equal(tx('old-receipt').reason,'duplicate-transaction');
 const zero=ok(recordFinanceChange(r,{...r.shop},{kind:'sale',sourceId:'control',receiptId:'old-receipt',atGameMinute:Math.floor(r.minutes)}));assert.equal(zero.recorded,false);
 for(let i=0;i<FINANCE_HISTORY_LIMIT;i++)apply(r,ok(tx('control-'+i)),['shop','financialHistory']);
 assert.equal(r.financialHistory.entries.length,FINANCE_HISTORY_LIMIT);assert.ok(!r.financialHistory.entries.some(x=>x.id==='old-receipt'));
 assert.equal(ok(tx('old-receipt')).recorded,true);print('counterexample',{journalLimit:FINANCE_HISTORY_LIMIT,oldReceiptAcceptedAfterEviction:true});
}));
test('actual native bound storage: quota before write versus ambiguous failure after write',()=>seeded(()=>{
 const f=fixture(4),{s,session}=bound(f),old=s.map.get('candidate');
 session.root.shop.credits+=1;s.inject('quota');const q=session.write();assert.equal(q.ok,false);assert.equal(s.map.get('candidate'),old);assert.equal(session.verify(),true);
 s.inject('after-write');const a=session.write();assert.equal(a.ok,false);assert.notEqual(s.map.get('candidate'),old);assert.equal(session.verify(),false);
 assert.equal(session.write().ok,false);assert.equal(s.map.get('source'),f.raw);
 print('storage-counterexample',{quota:q.reason,afterWrite:a.reason,durableBytesChanged:true,sessionLocked:true});
}));
const percent=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.min(xs.length-1,Math.floor(xs.length*p))];
function tickReference(mode){
 const f=fixture(4),r=mode==='v1'?f.root:casOnly(f).session.root;
 const snapshot=()=>mode==='v1'?bytes(r):bytes(snapshotIndependentHousehold(r));
 const initial=snapshot(),start=r.minutes;const samples=[],lookup=[],events=[];
 r.paused=true;const paused=snapshot();advanceHouseholdRuntime(r,.30);assert.equal(snapshot(),paused);r.paused=false;
 for(let i=0;i<120;i++){
  const t=performance.now();const e=advanceHouseholdRuntime(r,.30);samples.push(performance.now()-t);
  if(Array.isArray(e))events.push(...e);
  const a=performance.now();actors(r);lookup.push(performance.now()-a);
 }
 assert.ok(Math.abs(r.minutes-start-36)<1e-6);
 const final=snapshot();
 const saved=mode==='v1'?final:ok(prepareIndependentCheckpointWrite(r)).bytes;
 return {initial,final,saved,events,metrics:{tickMedianMs:percent(samples,.5),tickP95Ms:percent(samples,.95),directoryMedianMs:percent(lookup,.5),directoryP95Ms:percent(lookup,.95),heapUsed:process.memoryUsage().heapUsed,rss:process.memoryUsage().rss}};
}
test('seeded per-mode native reference, pause, 120 ticks and actual output bytes',()=>{
 for(const mode of ['v1','bound']){
  const a=seeded(()=>tickReference(mode)),b=seeded(()=>tickReference(mode));
  assert.equal(a.count,b.count);assert.equal(a.result.initial,b.result.initial);assert.equal(a.result.final,b.result.final);assert.deepEqual(a.result.events,b.result.events);
  print('reference',{mode,seed,randomCalls:a.count,initial:metric(a.result.initial),final:metric(a.result.final),save:metric(a.result.saved),events:a.result.events.length,...a.result.metrics});
 }
});
test('direct-entry diagnostic records native import outcomes, no masking or fix',()=>{
 for(const file of ['household.js','navigation.js','construction.js','lot-surface.js']){
  const p=spawnSync(process.execPath,['--input-type=module','-e',"import('./src/"+file+"')"],{encoding:'utf8',timeout:15000});
  if(p.error)throw p.error;print('direct-entry',{file,status:p.status,error:p.stderr.slice(0,600)});
 }
});
