import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {proposeCharacterCreation,proposeCharacterDeletion,restoreCharacterLibrary} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {proposeResidentEviction,commitResidentEviction} from '../src/resident-eviction.mjs';
import {createPopulationDirectory} from '../src/population-directory.js';
import {captureDormantLife,restoreDormantLife,dormantOwnerPaths} from '../src/resident-population.js';
import {createProfile} from '../src/trait-catalog.js';
import {applySocialEvent} from '../src/social-graph.js';
import {reputationContext} from '../src/reputation.js';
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
