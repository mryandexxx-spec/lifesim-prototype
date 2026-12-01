import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {proposeCharacterCreation,proposeCharacterDeletion,restoreCharacterLibrary} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {proposeResidentEviction,commitResidentEviction,proposeResidentReadmission,commitResidentReadmission} from '../src/resident-eviction.mjs';
import {createPopulationDirectory} from '../src/population-directory.js';
import {captureDormantLife,restoreDormantLife,dormantOwnerPaths} from '../src/resident-population.js';
import {createProfile} from '../src/trait-catalog.js';
import {applySocialEvent} from '../src/social-graph.js';
import {reputationContext} from '../src/reputation.js';
import {hireCareer} from '../src/career-state.js';
import {calendarAt} from '../src/calendar-core.js';
import {enqueueAction} from '../src/action-queue.js';
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const initial=loadHousehold(clone(newHousehold()));
 const p=proposeCharacterCreation(initial,{identity:{firstName:'Вера',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
 assert.ok(p.ok,p.reason);const a=proposeResidentAdmission(p.root,p.id);assert.ok(a.ok,a.reason);return [a.root,p.id];
}
test('quiescent actual move-out preserves exact archived actor, personal rows, shared call/reputation and transaction rollback',()=>{
 let [r,id]=fixture();const actor=getActor(r,id);actor.needs.fun=39;actor.autonomy.enabled=false;
 r.poolAutoRoutine.byResident[id]={lastSlot:Math.floor(r.minutes/180),lastStart:r.minutes,count:1};
 r.phoneCalls={schema:1,nextId:2,active:null,lastCompletedAt:r.minutes,receipts:[{id:1,at:r.minutes,from:id,to:'alex'}]};
 assert.ok(applySocialEvent(r.socialGraph,{actorId:id,targetId:'alex',type:'gift.accepted',at:r.minutes}));
 assert.equal(reputationContext(r.socialGraph,'alex',id,r.minutes).known,true);
 const before=JSON.stringify(r),arch=captureDormantLife(r,id),p=proposeResidentEviction(r,id);
 assert.ok(p.ok,p.reason);assert.equal(JSON.stringify(r),before);
 assert.deepEqual(p.root.characterLibrary.profilesById[id],arch);assert.equal(arch.lifeArchive.schema,2);assert.equal(arch.lifeArchive.rows.poolRoutine.count,1);
 assert.equal(getActor(p.root,id),null);assert.equal(createPopulationDirectory(p.root).get(id).status,'unhoused');
 assert.deepEqual(p.root.phoneCalls,r.phoneCalls);assert.equal(reputationContext(p.root.socialGraph,'alex',id,r.minutes).known,true);
 for(const path of dormantOwnerPaths(2)){const row=path.reduce((v,k)=>v?.[k],p.root);assert.ok(!Object.hasOwn(row||{},id),path.join('.'));}
 assert.equal(proposeResidentAdmission(p.root,id).reason,'archived-life-requires-lifecycle');assert.equal(proposeCharacterDeletion(p.root,id,loadHousehold).reason,'archived-life-requires-lifecycle');
 let writes=0,bytes=before;assert.equal(commitResidentEviction(r,p,()=>{writes++;throw Error('quota');}).reason,'storage-failed');assert.equal(writes,1);assert.equal(bytes,before);assert.equal(JSON.stringify(r),before);
 r.minutes+=1;assert.equal(commitResidentEviction(r,p,()=>{writes++;}).reason,'stale-state');assert.equal(writes,1);r.minutes-=1;
 const c=commitResidentEviction(r,p,x=>{writes++;bytes=x;return true;});assert.ok(c.ok);assert.equal(writes,2);
 const restored=loadHousehold(JSON.parse(bytes));assert.deepEqual(restored.characterLibrary.profilesById[id],arch);
 const frozen=JSON.stringify(restored.characterLibrary);tickHousehold(restored,.25);assert.equal(JSON.stringify(restored.characterLibrary),frozen);
});
test('busy, peer queue, explicit kinship and legacy move-out fail without mutation',()=>{
 for(const [mutate,reason] of [
  [(r,id)=>{getActor(r,id).action={id:'bed'};},'resident-busy'],
  [(r,id)=>{assert.ok(enqueueAction(r.actionQueues,'alex',{type:'social',actionId:'talk',targetId:id}));},'resident-busy'],
  [(r,id)=>{r.phoneCalls.active={from:'alex',to:id};},'resident-busy'],
  [(r,id)=>{r.familyPlans={plans:[{participants:['alex',id]}]};},'resident-busy'],
  [(r,id)=>{r.population.kinship=[{fromId:'alex',toId:id,type:'parent'}];},'kinship-migration-required']
 ]){const [r,id]=fixture();mutate(r,id);const before=JSON.stringify(r);assert.equal(proposeResidentEviction(r,id).reason,reason);assert.equal(JSON.stringify(r),before);}
 const [r]=fixture();assert.equal(proposeResidentEviction(r,'alex').reason,'legacy-migration-required');assert.equal(proposeResidentEviction(r,'unknown').reason,'not-active-resident');
});
test('archive v1 compatibility and strict v2 pool row',()=>{
 const [r,id]=fixture(),p=captureDormantLife(r,id),legacy=clone(p.lifeArchive);legacy.schema=1;delete legacy.rows.poolRoutine;assert.deepEqual(restoreDormantLife(legacy,p),legacy);
 const broken=clone(p.lifeArchive);broken.rows.poolRoutine={lastSlot:0,lastStart:0,count:2};assert.throws(()=>restoreDormantLife(broken,p));
});

test('native inverse transfer: same ID, actor and owner history, separate family, safe spawn, repeat and writer rollback',()=>{
 let [r,id]=fixture();const actor=getActor(r,id);actor.needs.fun=37;actor.autonomy.enabled=false;
 r.population.linksByResident[id].familyId='family_other';
 r.poolAutoRoutine.byResident[id]={lastSlot:Math.floor(r.minutes/180),lastStart:r.minutes,count:1};
 r.inventory[id]=[{id:'a9',type:'book'}];
 r.careerSystem=hireCareer(r.careerSystem,id,'city-services',r.minutes);
 r.careerSystem.byResident[id].performance=73;
 r.careerSystem.portableLeave[id]=2;
 r.lifeBiography={schema:1,byResident:{[id]:{hire:{at:r.minutes,date:calendarAt(r.calendar,r.minutes).iso,proof:'hire:'+r.careerSystem.byResident[id].employmentId,context:'city-services',detail:null}}},household:{}};
 r.phoneCalls={schema:1,nextId:2,active:null,lastCompletedAt:r.minutes,receipts:[{id:1,at:r.minutes,from:id,to:'alex'}]};
 assert.ok(applySocialEvent(r.socialGraph,{actorId:id,targetId:'alex',type:'gift.accepted',at:r.minutes}));
 // Normalize all native owners once so the evidence is the same shape as persisted saves.
 r=loadHousehold(clone(r));
 const original=captureDormantLife(r,id),money=r.shop.credits,sequence=r.careerSystem.nextEmploymentId;
 for(let i=0;i<2;i++){
  const out=proposeResidentEviction(r,id);assert.ok(out.ok,out.reason);
  const dormant=loadHousehold(JSON.parse(out.serialized)),bytes=JSON.stringify(dormant);
  assert.equal(Object.hasOwn(dormant,'lifeAspirations'),false,'native loader omits the last archived aspiration');
  assert.equal(Object.hasOwn(dormant,'lifeBiography'),false,'native loader omits the last archived biography');
  const back=proposeResidentReadmission(dormant,id);assert.ok(back.ok,[back.reason,back.owner].filter(Boolean).join(': '));
  assert.equal(JSON.stringify(dormant),bytes);
  let writes=0;assert.equal(commitResidentReadmission(dormant,back,()=>{writes++;return false;}).reason,'storage-failed');
  assert.equal(writes,1);assert.equal(JSON.stringify(dormant),bytes);
  const stale=clone(dormant);stale.minutes+=1;assert.equal(commitResidentReadmission(stale,back,()=>{writes++;}).reason,'stale-state');assert.equal(writes,1);
  let persisted;const c=commitResidentReadmission(dormant,back,x=>{writes++;persisted=x;return true;});assert.ok(c.ok);assert.equal(writes,2);
  r=loadHousehold(JSON.parse(persisted));const again=captureDormantLife(r,id);
  assert.equal(getActor(r,id).needs.fun,37);assert.equal(getActor(r,id).autonomy.enabled,false);
  assert.deepEqual(again.lifeArchive.rows,original.lifeArchive.rows);assert.deepEqual(again.personality,original.personality);
  assert.deepEqual(again.identity,original.identity);assert.deepEqual(again.appearance,original.appearance);
  assert.equal(r.population.linksByResident[id].familyId,'family_other');assert.equal(r.shop.credits,money);assert.equal(r.careerSystem.nextEmploymentId,sequence);
  assert.equal(r.careerSystem.byResident[id].employmentId,original.lifeArchive.rows.careerContract.employmentId);
  assert.equal(r.phoneCalls.receipts[0].from,id);assert.equal(reputationContext(r.socialGraph,'alex',id,r.minutes).known,true);
  assert.ok(!Object.hasOwn(r.characterLibrary.profilesById,id));assert.equal(proposeResidentReadmission(r,id).reason,'not-archived-resident');
 }
});
test('inverse transfer fails closed on full house, duplicate owner and unqualified elapsed time',()=>{
 const [r,id]=fixture(),out=proposeResidentEviction(r,id);assert.ok(out.ok,out.reason);const dormant=out.root;
 const bad=clone(dormant);bad.inventory[id]=[];assert.equal(proposeResidentReadmission(bad,id).reason,'duplicate-owner');
 const nextDay=clone(dormant);nextDay.minutes+=1440;assert.equal(proposeResidentReadmission(nextDay,id).reason,'elapsed-day-reconciliation-required');
 const old=clone(dormant);old.characterLibrary.profilesById[id].lifeArchive.schema=1;delete old.characterLibrary.profilesById[id].lifeArchive.rows.poolRoutine;
 assert.equal(proposeResidentReadmission(old,id).reason,'archive-upgrade-required');
 let full=dormant;for(let i=0;i<2;i++){const p=proposeCharacterCreation(full,{identity:{firstName:'Другой '+i,lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);assert.ok(p.ok,p.reason);const a=proposeResidentAdmission(p.root,p.id);assert.ok(a.ok,a.reason);full=a.root;}
 const before=JSON.stringify(full);assert.equal(proposeResidentReadmission(full,id).reason,'house-full');assert.equal(JSON.stringify(full),before);
});
