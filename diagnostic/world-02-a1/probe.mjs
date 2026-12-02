import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime,getActor} from '../../src/household.js';
import {detachLoadedV1Household,reassembleLoadedV1Household,snapshotIndependentHousehold,activeResidenceIds} from '../../src/resident-registry.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes} from '../../src/independent-migration-stage.js';
import {createProfile} from '../../src/trait-catalog.js';
import {setIndependentHouseholdControls} from '../../src/resident-activity-runtime.js';
import {recordFinanceChange} from '../../src/finance-ledger.js';
import {readV1Save,writeV1Save} from '../../src/qsk-09-save-safety.js';
import {createPopulationDirectory} from '../../src/population-directory.js';

const hash=s=>createHash('sha256').update(s).digest('hex');
const specRaw=readFileSync(new URL('./fixture.json',import.meta.url));
assert.equal(hash(specRaw),'237a393d9ce9d3709935f2b31ca11247de6cc002269239994b3a71138ba4e8a6');
const spec=JSON.parse(specRaw);
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.ok(x?.ok,x?.reason);return x;};
const print=(kind,details)=>console.log(JSON.stringify({kind,...details}));
const V1='lifesim.room01.v1',BOUND=V1+'.population-v1';
function storage(raw){
 const data=new Map([[V1,raw]]);
 return {data,quota:false,writes:0,getItem(k){return data.get(k)??null;},setItem(k,v){
  this.writes++;if(this.quota)throw Object.assign(Error('quota'),{name:'QuotaExceededError'});data.set(k,v);
 }};
}
function open(s){
 const x=openIndependentStorageSession(s,V1,BOUND,{allowPortableBackup:true});
 assert.equal(x.status,'ready',x.reason);return x;
}
function randomSeed(seed){
 let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
}
Math.random=randomSeed(spec.seed);
const fresh=newHousehold(spec.date);setHouseholdAutonomy(fresh,false);
const legacy=loadHousehold(copy(fresh),spec.date),raw=JSON.stringify(legacy);
const detached=detachLoadedV1Household(legacy);
assert.deepEqual(reassembleLoadedV1Household(detached),legacy);
print('native-v1',{sha256:hash(raw),bytes:Buffer.byteLength(raw),fields:Object.keys(detached.shared).sort()});
const s=storage(raw),session=open(s);
ok(session.write());
const draft={identity:{firstName:'Test',lastName:'Resident',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
const created=ok(session.profile({type:'create',draft})),id=created.id;
ok(session.profile({type:'admit',id}));
const cases=[];
function capture(name){
 const bytes=s.getItem(BOUND),source=s.getItem(V1),native=open(s).root;
 const proposal=ok(prepareIndependentCheckpointWrite(native));
 const layout=snapshotIndependentHousehold(native);
 cases.push({name,bytes,source,proposal:proposal.bytes,layout});
 print('fixture',{name,bytes:Buffer.byteLength(bytes),sha256:hash(bytes),nativeSha256:hash(proposal.bytes),active:activeResidenceIds(native),people:Object.keys(layout.people),minute:layout.clock.minutes});
}
capture('native-bound-newer');
ok(session.residence({type:'move-out',id,confirmed:true}));
capture('native-bound-archived');
ok(session.residence({type:'readmit',id}));
ok(session.residence({type:'move-out',id:'alex',confirmed:true}));
ok(session.residence({type:'move-out',id:'mira',confirmed:true}));
capture(spec.heldOut);
assert.deepEqual(activeResidenceIds(session.root),[id]);
assert.equal(s.getItem(V1),raw);
assert.notDeepEqual(snapshotIndependentHousehold(open(s).root),detached);
const fallback=readV1Save(s,V1);
assert.equal(fallback.status,'valid');assert.equal(getActor(fallback.value,id),null);
print('wrong-source-fallback',{detected:true,legacyHasCAS:false,boundHasCAS:true});

// A1 is a reversible top-level projection, not a production city model.
// Mixed nested owners deliberately remain opaque in the city bucket for this diagnostic.
const lotFields=new Set(['world']);
const hhFields=new Set(['shop','financialHistory','homeMarket','kitchen','householdBills']);
const otherFields=new Set(['calendar','careerSystem','recruitmentSystem','relationship','socialGraph','inventory','actionQueues','gardenRewards','gardenRoutine','gardenMilestones','poolAutoRoutine','socialAction','additionalSocial','phoneCalls','notificationHistory','sportsWorld','sportsSharedWatch','artMarket','lifeAspirations','lifeBiography','lifeStories','lifeChains','lifeOpportunities','recurringTasks','familyPlans','characterLibrary','deletedCharacters','dormantKinship']);
function split(layout,hhId,lotId){
 const {shared,...rest}=copy(layout),city={},hh={},lot={};
 for(const [k,v] of Object.entries(shared)){
  const bucket=lotFields.has(k)?lot:hhFields.has(k)?hh:otherFields.has(k)?city:null;
  assert.ok(bucket,'unclassified shared owner: '+k);bucket[k]=v;
 }
 return {rest,city,households:{[hhId]:hh},lots:{[lotId]:lot},control:{hhId,lotId}};
}
function join(x){
 const hh=x.households[x.control.hhId],lot=x.lots[x.control.lotId];
 assert.ok(hh&&lot,'missing explicit owner');
 const shared={};
 for(const bucket of [x.city,hh,lot])for(const [k,v] of Object.entries(bucket)){
  assert.ok(!Object.hasOwn(shared,k),'duplicate owner: '+k);shared[k]=copy(v);
 }
 return {...copy(x.rest),shared};
}
function rootFrom(proposal,layout){
 const envelope=JSON.parse(proposal);envelope.layout=layout;
 return ok(restoreIndependentCheckpointBytes(JSON.stringify(envelope))).root;
}
let parity=0;
for(const f of cases){
 const initial=copy(f.layout),p=split(initial,spec.households[0],spec.lots[0]);
 assert.deepEqual(join(p),initial);
 assert.deepEqual(f.layout,initial);
 const bad=copy(initial);bad.shared.unknownCityProbe=true;
 assert.throws(()=>split(bad,'hh-z','lot-z'),/unclassified shared owner/);
 const dup=copy(p);dup.city.shop=copy(dup.households['hh-z'].shop);
 assert.throws(()=>join(dup),/duplicate owner/);
 const a=rootFrom(f.proposal,initial),b=rootFrom(f.proposal,join(p));
 assert.deepEqual(snapshotIndependentHousehold(a),snapshotIndependentHousehold(b));
 const frozen=Object.entries(initial.linksByResident).filter(([,link])=>link.dwellingId===null).map(([who])=>[who,copy(initial.people[who].actor),copy(initial.runtimeClockByResident[who])]);
 const t=performance.now();
 for(let i=0;i<spec.steps;i++){
  Math.random=randomSeed(spec.seed+i);
  const aEvents=advanceHouseholdRuntime(a,spec.stepMinutes,[]);
  Math.random=randomSeed(spec.seed+i);
  const bEvents=advanceHouseholdRuntime(b,spec.stepMinutes,[]);
  assert.deepEqual(aEvents,bEvents);
  assert.deepEqual(snapshotIndependentHousehold(a),snapshotIndependentHousehold(b),f.name+' tick '+i);
  parity++;
 }
 const last=snapshotIndependentHousehold(b);
 for(const [who,actor,clock] of frozen){
  assert.deepEqual(last.people[who].actor,actor);assert.deepEqual(last.runtimeClockByResident[who],clock);
 }
 const saved=ok(prepareIndependentCheckpointWrite(b));
 assert.deepEqual(snapshotIndependentHousehold(ok(restoreIndependentCheckpointBytes(saved.bytes)).root),last);
 print('parity',{name:f.name,steps:spec.steps,elapsedMs:performance.now()-t,frozen:frozen.length,fields:{city:Object.keys(p.city).sort(),household:Object.keys(p.households['hh-z']).sort(),lot:Object.keys(p.lots['lot-z']).sort()}});
}
// Native financial writer with two distinct explicit wallet contexts.
// No fake second fully simulated household or duplicate actor records.
const left=copy(cases[0].layout.shared.shop),right=copy(left);
right.credits+=200;
const empty=()=>({schema:1,nextId:1,entries:[]});
const contexts={'hh-z':{shop:left,financialHistory:empty(),minutes:0},'hh-a':{shop:right,financialHistory:empty(),minutes:0}};
const initialOther=copy(contexts['hh-a']);
function debit(ctx){
 const result=ok(recordFinanceChange(ctx,{...ctx.shop,credits:ctx.shop.credits-1},{kind:'purchase',sourceId:'diagnostic'}));
 ctx.shop=result.shop;ctx.financialHistory=result.financialHistory;return result.entry;
}
const one=debit(contexts['hh-z']);assert.deepEqual(contexts['hh-a'],initialOther);
const two=debit(contexts['hh-a']);assert.equal(one.id,two.id);
const receipts=new Set([JSON.stringify(['hh-z',one.id]),JSON.stringify(['hh-a',two.id])]);assert.equal(receipts.size,2);
assert.equal(new Set([one.id,two.id]).size,1);
const same=copy(contexts['hh-z']);const aliases={a:same,b:same},old=copy(aliases.b);
debit(aliases.a);assert.notDeepEqual(aliases.b,old);
print('finance',{receipt:one.id,scoped:receipts.size,unscopedCollision:true,sharedWalletNegative:true,balances:Object.values(contexts).map(x=>x.shop.credits)});

const current=s.getItem(BOUND),stale=open(s),writer=open(s);
const sourceBefore=s.getItem(V1);
assert.ok(setIndependentHouseholdControls(writer.root,{paused:!writer.root.paused}));
s.quota=true;assert.equal(writer.write().ok,false);assert.equal(s.getItem(BOUND),current);assert.equal(s.getItem(V1),sourceBefore);s.quota=false;
s.data.set(V1,sourceBefore+' ');
assert.equal(openIndependentStorageSession(s,V1,BOUND).status,'locked');
assert.equal(stale.write().ok,false);assert.equal(s.getItem(BOUND),current);
s.data.set(V1,sourceBefore);
const bare=storage(raw);bare.data.set('future-city',current);
assert.ok(writeV1Save(bare,V1,legacy).ok); // generic v1 writer ignores unknown keys; not a browser race.
print('storage',{quotaPreserved:true,staleSourceLocked:true,unknownNewKeyIgnoredByGenericV1Writer:true,crossTabAtomicity:'OPEN'});
print('result',{paritySteps:parity,scope:'reversible-top-level-projection-only',multiHouseholdTick:'OPEN',nestedOwnerAudit:'OPEN',browserWriterGuard:'OPEN'});
