import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,selectResident} from '../src/household.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {createProfile} from '../src/trait-catalog.js';
import {createPopulationDirectory} from '../src/population-directory.js';
import {sellMarketItem} from '../src/furniture-shop.js';
import {recordFinanceChange} from '../src/finance-ledger.js';
const sourceKey='v1',key='bound',ok=r=>{assert.equal(r?.ok,true,r?.reason);return r;};
const draft={identity:{firstName:'Проверка',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
function setup(initial=false,rich=false){
 const r=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));setHouseholdAutonomy(r,false);
 if(rich)r.shop.credits=20000;
 const source=JSON.stringify(r),map=new Map([[sourceKey,source]]);
 let fault='none',writes=0,attempted=false,keyReads=0,afterWriteReads=0,readTrace=[];
 const storage={getItem(k){
  if(k===key){
   keyReads++;
   if(attempted){
    afterWriteReads++;
    // The transport rechecks after strict validation; session acceptance follows it.
    const denied=fault==='denied'||fault==='recheck-denied'&&afterWriteReads===2||
      fault==='final-denied'&&afterWriteReads===3;
    readTrace.push(denied?{status:'denied'}:{status:'returned',bytes:map.get(k)??null});
    if(denied)throw Error('readback denied');
   }
   if(fault==='no-write-final-denied'&&keyReads===4)throw Error('final readback denied without a write');
  }
  return map.get(k)??null;
 },setItem(k,v){
  assert.equal(k,key);writes++;attempted=true;
  if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
  if(fault==='noop')return;
  map.set(k,v);
  if(fault==='source-changed')map.set(sourceKey,source+' ');
  if(fault==='after-throw')throw Error('wrapper after storage write');
 }};
 const s=openIndependentStorageSession(storage,sourceKey,key,{allowPortableBackup:true});assert.equal(s.status,'ready',s.reason);
 if(!initial)ok(s.write());
 return {s,map,storage,source,arm(f){fault=f;attempted=false;writes=0;keyReads=0;afterWriteReads=0;readTrace=[];},writes:()=>writes,afterWriteReads:()=>afterWriteReads,keyReads:()=>keyReads,readTrace:()=>readTrace.map(x=>({...x}))};
}
function assertFenced(f,oldRoot,oldBytes,expectedSource=f.source){
 const {s,map}=f;
 assert.equal(s.locked,true);assert.equal(s.uncertain,true);assert.equal(s.root,oldRoot);
 assert.equal(JSON.stringify(s.root),oldBytes);
 const saved=map.get(key),writes=f.writes();
 f.arm('none');
 assert.equal(s.verify(),false);
 for(const call of [()=>s.write(),()=>s.profile({type:'create',draft}),()=>s.residence({type:'move-out',id:'alex',confirmed:true}),()=>s.reset({confirmed:true}),()=>s.writeSharedEdit(s.root,s.root)])assert.equal(call().ok,false);
 assert.equal(f.writes(),0);assert.equal(map.get(key),saved);assert.equal(map.get(sourceKey),expectedSource);assert.equal(writes,1);
}
test('initial native activation distinguishes unchanged refusal from uncertain actual outer write',()=>{
 for(const fault of ['quota','after-throw','noop','denied','source-changed']){
  const f=setup(true),old=f.s.root,before=JSON.stringify(old);f.arm(fault);
  const r=f.s.write();
  if(fault==='quota'){
   assert.equal(r.reason,'quota');assert.equal(f.s.locked,false);assert.equal(f.s.uncertain,false);assert.equal(f.map.has(key),false);
   f.arm('none');ok(f.s.write());assert.equal(f.writes(),1);
  }else{
   assert.equal(r.reason,'uncertain-write',fault);
   assertFenced(f,old,before,fault==='source-changed'?f.source+' ':f.source);
   const reopened=openIndependentStorageSession(f.storage,sourceKey,key);
   if(fault==='source-changed')assert.equal(reopened.status,'locked');
   else {assert.equal(reopened.status,'ready',reopened.reason);assert.equal(reopened.initial,fault==='noop');}
  }
 }
});
test('existing native save: quota is retryable; ambiguous result cannot reissue any bound operation',()=>{
 for(const fault of ['quota','after-throw','noop','denied','source-changed']){
  const f=setup(),old=f.s.root;selectResident(old,'mira');const before=JSON.stringify(old),previous=f.map.get(key);f.arm(fault);
  const r=f.s.write();
  if(fault==='quota'){
   assert.equal(r.reason,'quota');assert.equal(f.s.locked,false);assert.equal(f.s.uncertain,false);assert.equal(f.map.get(key),previous);
   f.arm('none');ok(f.s.write());assert.equal(f.writes(),1);
  }else{
   assert.equal(r.reason,'uncertain-write',fault);assertFenced(f,old,before,fault==='source-changed'?f.source+' ':f.source);
   if(fault==='noop')assert.equal(f.map.get(key),previous);else assert.notEqual(f.map.get(key),previous);
   if(fault!=='source-changed'){const next=openIndependentStorageSession(f.storage,sourceKey,key);assert.equal(next.status,'ready',next.reason);assert.equal(next.root.selectedSim,fault==='noop'?'alex':'mira');}
  }
 }
});
test('candidate-first native profile, residence, reset, restore share exact outer outcome fence',()=>{
 for(const op of ['profile','residence','reset','restore']){
  const f=setup(),s=f.s;
  if(op==='reset'){selectResident(s.root,'mira');ok(s.write());}
  const old=s.root,before=JSON.stringify(old),previous=f.map.get(key);
  const shifted=JSON.parse(f.source);shifted.minutes+=60;
  // The actual strict migration expects a native canonical V1 snapshot,
  // including aligned clocks and all time-dependent normalized fields.
  const next=loadHousehold(shifted);
  const preview=op==='restore'?ok(s.previewBound(JSON.stringify(next))):null;
  f.arm('after-throw');
  const r=op==='profile'?s.profile({type:'create',draft}):op==='residence'?s.residence({type:'move-out',id:'alex',confirmed:true}):op==='reset'?s.reset({confirmed:true}):s.restoreBound(preview);
  assert.equal(r.reason,'uncertain-write',op);assert.notEqual(f.map.get(key),previous);assertFenced(f,old,before);
  const reopened=openIndependentStorageSession(f.storage,sourceKey,key);assert.equal(reopened.status,'ready',reopened.reason);
  if(op==='profile')assert.ok(createPopulationDirectory(reopened.root).list().some(p=>p.status==='unassigned'));
  if(op==='residence')assert.equal(createPopulationDirectory(reopened.root).get('alex').status,'unhoused');
  if(op==='reset')assert.equal(reopened.root.selectedSim,'alex');
  if(op==='restore')assert.equal(reopened.root.minutes,next.minutes);
 }
});
test('unchanged no-write and preflight failure do not fabricate uncertainty',()=>{
 const f=setup();f.arm('none');ok(f.s.write());assert.equal(f.writes(),0);assert.equal(f.s.uncertain,false);
 f.map.set(sourceKey,f.source+' ');assert.equal(f.s.write().reason,'stale-bound-save');assert.equal(f.s.locked,true);assert.equal(f.s.uncertain,false);assert.equal(f.writes(),0);
});

function sharedFurnitureCandidate(root){
 // The pool editor currently accepts only version 1 roots; use the actual
 // native-compatible market/finance transaction APIs rather than a V1 shim.
 const instanceId='home-plant-1';
 assert.ok(root.world.furniture.instances.some(i=>i.instanceId===instanceId));
 const sale=ok(sellMarketItem(root.world.furniture,root.shop,instanceId));
 assert.equal(sale.amount,39);
 const receipt=ok(recordFinanceChange(root,sale.shop,{kind:'sale',sourceId:instanceId,atGameMinute:Math.floor(root.minutes)}));
 const next={...root,world:{...root.world,furniture:sale.world},shop:receipt.shop,financialHistory:receipt.financialHistory};
 assert.equal(next.shop.credits,root.shop.credits+39);
 assert.equal(next.world.furniture.instances.length,root.world.furniture.instances.length-1);
 assert.equal(next.financialHistory.entries.at(-1).delta,39);
 return next;
}
test('real detached furniture edit reaches outer storage; ambiguity cannot adopt the world, wallet or receipt',()=>{
 const control=setup(false,true),valid=sharedFurnitureCandidate(control.s.root);
 control.arm('none');ok(control.s.writeSharedEdit(control.s.root,valid));assert.equal(control.writes(),1);
 assert.deepEqual(control.s.root.world,valid.world);assert.deepEqual(control.s.root.financialHistory,valid.financialHistory);
 for(const fault of ['after-throw','recheck-denied','final-denied']){
  const f=setup(false,true),old=f.s.root,before=JSON.stringify(old),previous=f.map.get(key);
  const next=sharedFurnitureCandidate(old);f.arm(fault);
  const r=f.s.writeSharedEdit(old,next);assert.equal(r.reason,'uncertain-write',fault);
  const durable=f.map.get(key);
  assert.equal(f.writes(),1,'one physical bound write even when confirmation is denied');
  if(fault==='recheck-denied'||fault==='final-denied'){
   const trace=f.readTrace();
   assert.deepEqual(trace.map(x=>x.status),fault==='recheck-denied'
     ?['returned','denied','returned']:['returned','returned','denied'],fault);
   for(const read of trace)if(read.status==='returned')assert.equal(read.bytes,durable);
   // A recovery observation after a failed transport check must never confirm
   // the write. A final session refusal must also leave live ownership intact.
   if(fault==='recheck-denied')assert.ok(f.s.recoveryWitness);
  }
  assert.notEqual(durable,previous);assertFenced(f,old,before);
  const reopened=openIndependentStorageSession(f.storage,sourceKey,key);assert.equal(reopened.status,'ready',reopened.reason);
  assert.deepEqual(reopened.root.world,next.world);assert.deepEqual(reopened.root.shop,next.shop);
  assert.deepEqual(reopened.root.financialHistory,next.financialHistory);
 }
});
test('failed final outer accept with no set attempt is an ordinary sticky stale lock',()=>{
 const f=setup(),before=JSON.stringify(f.s.root),previous=f.map.get(key);
 f.arm('no-write-final-denied');const result=f.s.write();
 assert.equal(result.reason,'bound-readback');assert.equal(f.keyReads(),4);assert.equal(f.writes(),0);
 assert.equal(f.s.locked,true);assert.equal(f.s.uncertain,false);assert.equal(JSON.stringify(f.s.root),before);
 f.arm('none');assert.equal(f.s.write().ok,false);assert.equal(f.writes(),0);assert.equal(f.map.get(key),previous);
});
