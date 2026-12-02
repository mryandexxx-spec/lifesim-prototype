import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {proposeCharacterCreation,proposeCharacterDeletion,restoreCharacterLibrary} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {proposeResidentEviction,commitResidentEviction,proposeResidentReadmission,commitResidentReadmission,proposeRegistryDeletion,commitRegistryDeletion,proposeEvictionPoolExit,commitEvictionPoolExit,prepareRegistryCommand,commitRegistryCommand} from '../src/resident-eviction.mjs';
import {createPopulationDirectory,readPopulationProfile} from '../src/population-directory.js';
import {captureDormantLife,restoreDormantLife,dormantOwnerPaths} from '../src/resident-population.js';
import {createProfile} from '../src/trait-catalog.js';
import {applySocialEvent,romanceSafety,markAcquainted,observePairViews,getPair,registerPerson,MAX_PEOPLE,availableSocialActions} from '../src/social-graph.js';
import {reputationContext} from '../src/reputation.js';
import {hireCareer} from '../src/career-state.js';
import {currentDatingPartner,romanceAvailability,romanceStatus,setRomancePreference} from '../src/romance.js';
import {calendarAt} from '../src/calendar-core.js';
import {nextCareerShift,plannedCareerShift} from '../src/career-scheduler.js';
import {progressCareerWork} from '../src/career-work.js';
import {bookCareerTimeOff} from '../src/career-timeoff.js';
import {taskPeriod} from '../src/recurring-tasks.js';
import {enqueueAction,parkQueuedHead} from '../src/action-queue.js';
import {startPhoneCall} from '../src/phone-calls.js';
import {queueAddressedSocial,startFamilyAddressedSocial} from '../src/resident-social-runtime.js';
import {proposeFamilyPlan,respondFamilyPlan,familySocialOptions} from '../src/family-plans.js';
import {refreshMind} from '../src/psychology.js';
import {proposeAutonomousSocial} from '../src/social-dynamics.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {setHouseholdAutonomy,furnitureAvailable,enableArtMarketPilot} from '../src/household.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {PAINT_ACTIVITY_ID,PAINT_CONTENT_IDS} from '../src/painting.js';
import {artAdmissionQuote} from '../src/art-market.js';
import {READING_ACTIVITY_ID,READING_CONTENT_ID} from '../src/hobby-reading.js';
import {readingStage} from '../src/reading-journey.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {beginPoolSwim,arrivePoolApproach} from '../src/pool-swim-runtime.js';
import {residentCollisionFree} from '../src/resident-activity-runtime.js';
import {diningSeatApproach} from '../src/dining.js';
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
 assert.deepEqual(p.root.characterLibrary.profilesById[id],arch);assert.equal(arch.lifeArchive.schema,3);assert.equal(arch.lifeArchive.rows.poolRoutine.count,1);
 assert.equal(getActor(p.root,id),null);assert.equal(createPopulationDirectory(p.root).get(id).status,'unhoused');
 assert.deepEqual(p.root.phoneCalls,r.phoneCalls);assert.equal(reputationContext(p.root.socialGraph,'alex',id,r.minutes).known,true);
 for(const path of dormantOwnerPaths(3)){const row=path.reduce((v,k)=>v?.[k],p.root);assert.ok(!Object.hasOwn(row||{},id),path.join('.'));}
 assert.equal(proposeResidentAdmission(p.root,id).reason,'archived-life-requires-lifecycle');assert.equal(proposeCharacterDeletion(p.root,id,loadHousehold).reason,'archived-life-requires-lifecycle');
 let writes=0,bytes=before;assert.equal(commitResidentEviction(r,p,()=>{writes++;throw Error('quota');}).reason,'storage-failed');assert.equal(writes,1);assert.equal(bytes,before);assert.equal(JSON.stringify(r),before);
 r.minutes+=1;assert.equal(commitResidentEviction(r,p,()=>{writes++;}).reason,'stale-state');assert.equal(writes,1);r.minutes-=1;
 const c=commitResidentEviction(r,p,x=>{writes++;bytes=x;return true;});assert.ok(c.ok);assert.equal(writes,2);
 const restored=loadHousehold(JSON.parse(bytes));assert.deepEqual(restored.characterLibrary.profilesById[id],arch);
 const frozen=JSON.stringify(restored.characterLibrary);tickHousehold(restored,.25);assert.equal(JSON.stringify(restored.characterLibrary),frozen);
});
test('busy, peer queue and legacy move-out fail without mutation',()=>{
 for(const [mutate,reason] of [
  [(r,id)=>{getActor(r,id).action={id:'bed'};},'resident-busy'],
  [(r,id)=>{assert.ok(enqueueAction(r.actionQueues,'alex',{type:'social',actionId:'talk',targetId:id}));},'resident-busy'],
  [(r,id)=>{r.phoneCalls.active={from:'alex',to:id};},'resident-busy'],
  [(r,id)=>{r.familyPlans={plans:[{participants:['alex',id]}]};},'resident-busy']
 ]){const [r,id]=fixture();mutate(r,id);const before=JSON.stringify(r);assert.equal(proposeResidentEviction(r,id).reason,reason);assert.equal(JSON.stringify(r),before);}
 const [r]=fixture();assert.equal(proposeResidentEviction(r,'alex').reason,'legacy-migration-required');assert.equal(proposeResidentEviction(r,'unknown').reason,'not-active-resident');
});
test('archive v1 and v2 compatibility, strict version-specific row sets and pool validation',()=>{
 const [r,id]=fixture(),p=captureDormantLife(r,id),v2=clone(p.lifeArchive);v2.schema=2;
 for(const key of ['recruitmentApplication','recruitmentHistory','recruitmentCooldowns'])delete v2.rows[key];
 assert.deepEqual(restoreDormantLife(v2,p),v2);
 const v1=clone(v2);v1.schema=1;delete v1.rows.poolRoutine;
 assert.deepEqual(restoreDormantLife(v1,p),v1);
 assert.deepEqual(restoreDormantLife(p.lifeArchive,p),p.lifeArchive);
 for(const archive of [v2,p.lifeArchive]){
  const broken=clone(archive);broken.rows.poolRoutine={lastSlot:0,lastStart:0,count:2};assert.throws(()=>restoreDormantLife(broken,p),/dormant pool routine/);
 }
 const mislabeled=clone(p.lifeArchive);mislabeled.schema=1;delete mislabeled.rows.poolRoutine;
 assert.throws(()=>restoreDormantLife(mislabeled,p),/dormant life schema/);
 mislabeled.schema=2;mislabeled.rows.poolRoutine=clone(v2.rows.poolRoutine);
 assert.throws(()=>restoreDormantLife(mislabeled,p),/dormant life schema/);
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
test('inverse transfer fails closed on full house, duplicate owner and unsupported old archive',()=>{
 const [r,id]=fixture(),out=proposeResidentEviction(r,id);assert.ok(out.ok,out.reason);const dormant=out.root;
 const bad=clone(dormant);bad.inventory[id]=[];assert.equal(proposeResidentReadmission(bad,id).reason,'duplicate-owner');
 const futureArchive=clone(dormant);futureArchive.characterLibrary.profilesById[id].lifeArchive.evictedAt+=1440;assert.equal(proposeResidentReadmission(futureArchive,id).reason,'invalid-archive-clock');
 const old=clone(dormant);old.characterLibrary.profilesById[id].lifeArchive.schema=1;delete old.characterLibrary.profilesById[id].lifeArchive.rows.poolRoutine;
 for(const key of ['recruitmentApplication','recruitmentHistory','recruitmentCooldowns'])delete old.characterLibrary.profilesById[id].lifeArchive.rows[key];
 assert.equal(proposeResidentReadmission(old,id).reason,'archive-upgrade-required');
 let full=dormant;for(let i=0;i<2;i++){const p=proposeCharacterCreation(full,{identity:{firstName:'Другой '+i,lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);assert.ok(p.ok,p.reason);const a=proposeResidentAdmission(p.root,p.id);assert.ok(a.ok,a.reason);full=a.root;}
 const before=JSON.stringify(full);assert.equal(proposeResidentReadmission(full,id).reason,'house-full');assert.equal(JSON.stringify(full),before);
});

test('native elapsed residence gap: no back-pay or missed shift, reserved leave returned, native periods and original career preserved',()=>{
 let [r,id]=fixture();getActor(r,id).needs.fun=41;getActor(r,id).autonomy.enabled=false;
 r.careerSystem=hireCareer(r.careerSystem,id,'city-services',r.minutes);
 const original=r.careerSystem.byResident[id];original.performance=79;original.timeOff.balance=3;
 const first=nextCareerShift(r.calendar,original,r.minutes);
 assert.ok(first&&first.start>r.minutes);
 assert.ok(bookCareerTimeOff(r,id,first.id,'paid').ok);
 const second=nextCareerShift(r.calendar,original,first.end);
 assert.ok(second&&second.start>first.end);
 const third=nextCareerShift(r.calendar,original,second.end);
 assert.ok(third&&third.start>second.end);
 assert.ok(bookCareerTimeOff(r,id,third.id,'paid').ok);
 r.poolAutoRoutine.byResident[id]={lastSlot:Math.floor(r.minutes/180),lastStart:r.minutes,count:1};
 r.gardenRoutine.byResident[id]={lastSlot:Math.floor(r.minutes/180),lastAutoAt:r.minutes,nextAt:r.minutes+180,count:2};
 r=loadHousehold(clone(r));const archived=captureDormantLife(r,id),out=proposeResidentEviction(r,id);assert.ok(out.ok,out.reason);
 // Model game time advanced by the other residents, with native rollover
 // restored from persisted bytes. No synthetic salary or shift completion.
 let away=clone(out.root);away.minutes=second.start+30;away=loadHousehold(away);
 const before=JSON.stringify(away),money=away.shop.credits,receipts=clone(away.financialHistory),sequence=away.careerSystem.nextEmploymentId;
 const back=proposeResidentReadmission(away,id);assert.ok(back.ok,[back.reason,back.owner].filter(Boolean).join(': '));
 assert.equal(JSON.stringify(away),before);
 let live=loadHousehold(JSON.parse(back.serialized)),contract=live.careerSystem.byResident[id];
 assert.equal(contract.employmentId,original.employmentId);assert.equal(contract.hiredAt,original.hiredAt);assert.equal(contract.performance,79);
 assert.equal(contract.residenceResumedAt,away.minutes);assert.equal(contract.timeOff.balance,2);
 assert.deepEqual(contract.timeOff.bookings.map(b=>b.id),[third.id]);assert.equal(contract.missedShifts,original.missedShifts);
 assert.equal(contract.workedShifts,original.workedShifts);assert.equal(live.careerSystem.nextEmploymentId,sequence);
 assert.equal(live.shop.credits,money);assert.deepEqual(live.financialHistory,receipts);
 assert.equal(nextCareerShift(live.calendar,contract,live.minutes).id,third.id);
 assert.equal(live.poolAutoRoutine.byResident[id].count,0);assert.equal(live.poolAutoRoutine.byResident[id].lastStart,archived.lifeArchive.rows.poolRoutine.lastStart);
 assert.equal(live.gardenRoutine.byResident[id].count,0);assert.equal(live.gardenRoutine.byResident[id].lastAutoAt,archived.lifeArchive.rows.gardenRoutine.lastAutoAt);
 assert.equal(getActor(live,id).needs.fun,41);assert.equal(getActor(live,id).autonomy.enabled,false);
 for(const period of ['day','week']){
  const old=archived.lifeArchive.rows.recurringTasks[period],slot=live.recurringTasks.byResident[id][period];
  if(old.key===taskPeriod(live.calendar,live.minutes,period).key)assert.deepEqual(slot,old);
  else{assert.equal(slot.startedAt,live.minutes);assert.deepEqual(slot.proofs,[]);}
 }
 live.paused=false;progressCareerWork(live,live.minutes,live.minutes+1);
 assert.equal(live.careerSystem.byResident[id].currentShift,null);assert.equal(live.shop.credits,money);assert.equal(live.careerSystem.byResident[id].missedShifts,original.missedShifts);
});
test('long elapsed gap across week: no task proof replay, durable actor and identity stay the same',()=>{
 const [r,id]=fixture();const archive=captureDormantLife(r,id),out=proposeResidentEviction(r,id);assert.ok(out.ok,out.reason);
 let away=clone(out.root);away.minutes+=14*1440;away=loadHousehold(away);
 const back=proposeResidentReadmission(away,id);assert.ok(back.ok,[back.reason,back.owner].filter(Boolean).join(': '));
 const live=loadHousehold(JSON.parse(back.serialized));assert.deepEqual(live.population.residentsById[id].identity,archive.identity);
 for(const period of ['day','week']){const slot=live.recurringTasks.byResident[id][period];assert.equal(slot.startedAt,away.minutes);assert.deepEqual(slot.proofs,[]);assert.notEqual(slot.key,archive.lifeArchive.rows.recurringTasks[period].key);}
});

test('explicit move-out cancels only target phone, FIFO and parked commands, and family plans atomically',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);
 assert.ok(startPhoneCall(r,'alex',id).ok);
 const pending=enqueueAction(r.actionQueues,id,{type:'move',x:0,z:0});assert.ok(pending);
 const parked=enqueueAction(r.actionQueues,'mira',{type:'social',actionId:'talk',targetId:id});assert.ok(parked);
 assert.ok(parkQueuedHead(r.actionQueues,'mira',parked.seq,'unreachable-route',r.minutes));
 const target=enqueueAction(r.actionQueues,'alex',{type:'social',actionId:'talk',targetId:id});assert.ok(target);
 const unrelated=enqueueAction(r.actionQueues,'mira',{type:'move',x:0,z:0});assert.ok(unrelated);
 const plan=proposeFamilyPlan(r,{initiator:id,participants:['mira',id],activity:'conversation',start:Math.ceil(r.minutes)+20,end:Math.ceil(r.minutes)+100});assert.ok(plan);
 assert.ok(respondFamilyPlan(r,plan.id,plan.revision,'mira','accept'));
 const other=proposeFamilyPlan(r,{initiator:'alex',participants:['alex','mira'],activity:'leisure',start:Math.ceil(r.minutes)+20,end:Math.ceil(r.minutes)+100});assert.ok(other);
 const before=JSON.stringify(r),graph=clone(r.socialGraph),wallet=r.shop.credits,seq=r.actionQueues.nextSeq;
 assert.equal(proposeResidentEviction(r,id).reason,'resident-busy');
 const out=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(out.ok,out.reason);
 assert.equal(JSON.stringify(r),before);assert.equal(out.cancelled.phone,true);assert.equal(out.cancelled.queued.length,3);assert.deepEqual(out.cancelled.plans,[plan.id]);
 const live=loadHousehold(JSON.parse(out.serialized));assert.equal(live.phoneCalls.active,null);assert.deepEqual(live.phoneCalls.receipts,[]);
 assert.deepEqual(live.actionQueues.byResident.mira,[unrelated]);assert.deepEqual(live.actionQueues.byResident.alex,[]);assert.deepEqual(live.actionQueues.blockedByResident.mira,[]);
 assert.equal(live.actionQueues.nextSeq,seq);assert.deepEqual(live.familyPlans.plans,[other]);assert.equal(live.familyPlans.history.at(-1).status,'cancelled');assert.equal(live.familyPlans.history.at(-1).proof,null);
 assert.deepEqual(live.socialGraph,graph);assert.equal(live.shop.credits,wallet);
 assert.equal(commitResidentEviction(r,out,()=>false).reason,'storage-failed');assert.equal(JSON.stringify(r),before);
});
test('explicit move-out cancels a real addressed social session without social receipt',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);let spot=null;
 for(let x=-4;x<=3&&!spot;x+=.5)for(let z=-3;z<=3&&!spot;z+=.5){const p={x,z},q={x:x+1.05,z};
  if(isWalkable(p.x,p.z,r.world)&&isWalkable(q.x,q.z,r.world)&&isClearLine(p,q,r.world)&&findPath(p,q,r.world)&&[p,q].every(v=>Math.hypot(v.x-r.otherSim.position.x,v.z-r.otherSim.position.z)>1.2))spot=[p,q];
 }
 assert.ok(spot);r.position=spot[0];getActor(r,id).position=spot[1];
 assert.ok(queueAddressedSocial(r,id,'alex','talk'));tickHousehold(r,.1);assert.equal(r.additionalSocial?.phase,'using');
 const graph=clone(r.socialGraph),before=JSON.stringify(r),p=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(p.ok,p.reason);
 assert.equal(p.cancelled.social,true);assert.equal(p.root.additionalSocial,null);assert.deepEqual(p.root.socialGraph,graph);assert.equal(JSON.stringify(r),before);
});
test('explicit move-out cancels real free painting practice, frees easel, preserves earned skill and no new work',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);
 const pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');assert.ok(pose);
 const bought=buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose);assert.ok(bought.ok);r.world.furniture=bought.world;r.shop=bought.shop;
 assert.ok(enableArtMarketPilot(r));
 assert.ok(enqueueAction(r.actionQueues,id,{type:'activity',activityId:PAINT_ACTIVITY_ID,contentId:PAINT_CONTENT_IDS[0],targetInstanceId:bought.instanceId,paintMode:'practice',paintExpectedPrice:0}));
 tickHousehold(r,.1);const actor=getActor(r,id);assert.equal(actor.action?.id,'paint');assert.equal(furnitureAvailable(r,'paint','alex',bought.instanceId),false);
 assert.equal(actor.skills,undefined,'native fresh CAS actor has not yet initialized skills');
 // Admission/walking does not allocate skill progress. Reach the real easel
 // and accrue a verified partial practice interval before testing retention.
 for(let i=0;i<200&&actor.action?.phase==='walking';i++)tickHousehold(r,.25);
 assert.equal(actor.action?.phase,'using');tickHousehold(r,5);
 assert.equal(actor.action?.id,'paint');assert.ok(actor.skills?.xpById?.painting>0,'real partial practice earned XP');
 const before=JSON.stringify(r),skills=clone(actor.skills),works=clone(actor.createdWorks??[]),money=r.shop.credits,finance=clone(r.financialHistory);
 const p=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(p.ok,p.reason);assert.equal(JSON.stringify(r),before);
 assert.equal(p.cancelled.action,'paint');const archived=p.root.characterLibrary.profilesById[id].lifeArchive.actor;
 assert.equal(archived.action,null);assert.equal(archived.activitySession,null);assert.deepEqual(archived.skills,skills);assert.deepEqual(archived.createdWorks??[],works);
 assert.equal(p.root.shop.credits,money);assert.deepEqual(p.root.financialHistory,finance);assert.equal(furnitureAvailable(p.root,'paint','alex',bought.instanceId),true);
});
test('explicit cancellation refuses unresolved swim/work/meal evidence without touching live state',()=>{
 for(const [mutate,reason] of [
  [(r,id)=>{getActor(r,id).action={id:'swim'};},'swim-exit-required'],
  [(r,id)=>{r.careerSystem.byResident[id]={currentShift:{phase:'working'}};},'career-settlement-required'],
  [(r,id)=>{r.familyPlans={mealTracks:[{ids:[id,'alex']}]};},'family-meal-settlement-required']
 ]){const [r,id]=fixture();mutate(r,id);const before=JSON.stringify(r);assert.equal(proposeResidentEviction(r,id,{cancelPending:true}).reason,reason);assert.equal(JSON.stringify(r),before);}
});

test('native fresh CAS reader earns initial skill progress without a seeded skills object',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);const actor=getActor(r,id);
 assert.equal(actor.skills,undefined);
 const pose=findMarketPlacement(r.world.furniture,r.shop,'bookcase.starter');assert.ok(pose);
 const bought=buyMarketItem(r.world.furniture,r.shop,'bookcase.starter',pose);assert.ok(bought.ok);r.world.furniture=bought.world;r.shop=bought.shop;
 assert.ok(enqueueAction(r.actionQueues,id,{type:'activity',activityId:READING_ACTIVITY_ID,contentId:READING_CONTENT_ID,targetInstanceId:bought.instanceId}));
 tickHousehold(r,.1);assert.equal(readingStage(actor.action),'toShelf');
 for(let i=0;i<2000&&actor.action&&!actor.skills?.xpById?.literature;i++)tickHousehold(r,.25);
 assert.ok(actor.skills?.xpById?.literature>0,'verified native reading initializes skill progress');
 const skills=clone(actor.skills),session=clone(actor.activitySession);
 assert.ok(session.awardedMinutes>0);r=loadHousehold(clone(r));
 assert.deepEqual(getActor(r,id).skills,skills);assert.deepEqual(getActor(r,id).activitySession,session);
});

test('native kinship survives two evictions, reloads and reverse admission without copying edges or changing romance safety',()=>{
 let [r,a]=fixture();
 const made=proposeCharacterCreation(r,{identity:{firstName:'Борис',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
 assert.ok(made.ok,made.reason);const b=made.id,added=proposeResidentAdmission(made.root,b);assert.ok(added.ok,added.reason);r=added.root;
 const edges=[{fromId:'alex',toId:a,type:'parent'},{fromId:a,toId:b,type:'parent'}];
 r.population.kinship=clone(edges);r=loadHousehold(clone(r));
 assert.ok(markAcquainted(r.socialGraph,'alex',b,r.minutes));
 assert.ok(markAcquainted(r.socialGraph,a,b,r.minutes));
 assert.equal(romanceSafety(r.socialGraph,'alex',b).allowed,false);
 const graph=clone(r.socialGraph),before=JSON.stringify(r);
 const out=proposeResidentEviction(r,a);assert.ok(out.ok,out.reason);assert.equal(JSON.stringify(r),before);
 assert.deepEqual(out.root.population.kinship,[]);assert.deepEqual(out.root.dormantKinship.edges,edges);
 assert.equal(createPopulationDirectory(out.root).kinshipBetween(a,b),'parent');
 assert.equal(createPopulationDirectory(out.root).kinshipBetween(a,'alex'),'child');
 assert.deepEqual(out.root.socialGraph,graph);
 const out2=proposeResidentEviction(loadHousehold(JSON.parse(out.serialized)),b);assert.ok(out2.ok,out2.reason);
 const both=loadHousehold(JSON.parse(out2.serialized));assert.equal(createPopulationDirectory(both).get(a).status,'unhoused');assert.equal(createPopulationDirectory(both).get(b).status,'unhoused');
 assert.deepEqual(both.dormantKinship.edges,edges);assert.deepEqual(both.socialGraph,graph);
 const backB=proposeResidentReadmission(both,b);assert.ok(backB.ok,backB.reason);
 assert.deepEqual(backB.root.dormantKinship.edges,edges);assert.deepEqual(backB.root.population.kinship,[]);
 const backA=proposeResidentReadmission(loadHousehold(JSON.parse(backB.serialized)),a);assert.ok(backA.ok,backA.reason);
 const final=loadHousehold(JSON.parse(backA.serialized));assert.deepEqual(final.population.kinship,edges);assert.equal(Object.hasOwn(final,'dormantKinship'),false);
 assert.deepEqual(final.socialGraph,graph);assert.equal(romanceSafety(final.socialGraph,'alex',b).allowed,false);assert.equal(createPopulationDirectory(final).kinshipBetween(b,a),'child');
 assert.equal(commitResidentEviction(r,out,()=>false).reason,'storage-failed');assert.equal(JSON.stringify(r),before);
});
test('dormant kinship strict load rejects duplicates, active-only edges, graph-only endpoints and cross-partition cycles',()=>{
 let [r,a]=fixture();r.population.kinship=[{fromId:'alex',toId:a,type:'parent'}];r=loadHousehold(clone(r));
 const out=proposeResidentEviction(r,a);assert.ok(out.ok,out.reason);const away=out.root;
 for(const mutate of [
  x=>x.dormantKinship.edges.push(clone(x.dormantKinship.edges[0])),
  x=>x.dormantKinship.edges.push({fromId:'alex',toId:'mira',type:'sibling'}),
  x=>x.dormantKinship.edges.push({fromId:a,toId:'historical_person',type:'parent'}),
  x=>{x.population.kinship=[{fromId:'mira',toId:'alex',type:'parent'}];x.dormantKinship.edges.push({fromId:a,toId:'mira',type:'parent'});},
  x=>{x.dormantKinship.edges[0].unexpected=true;}
 ]){const bad=clone(away);mutate(bad);assert.throws(()=>loadHousehold(bad),/dormant kinship/);}
 const made=proposeCharacterCreation(away,{identity:{firstName:'Новый',lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);assert.ok(made.ok,made.reason);
 const bad=clone(made.root);bad.dormantKinship.edges.push({fromId:a,toId:made.id,type:'parent'});assert.throws(()=>loadHousehold(bad),/endpoint/);
});

test('explicit former-character deletion preserves minimal identity, kinship and historical receipts, no resurrection or ID reuse',()=>{
 let [r,id]=fixture();r.population.kinship=[{fromId:'alex',toId:id,type:'parent'}];
 r.phoneCalls={schema:1,nextId:2,active:null,lastCompletedAt:r.minutes,receipts:[{id:1,at:r.minutes,from:id,to:'alex'}]};
 assert.ok(applySocialEvent(r.socialGraph,{actorId:id,targetId:'alex',type:'gift.accepted',at:r.minutes}));
 r=loadHousehold(clone(r));
 assert.equal(proposeRegistryDeletion(r,id,{confirmed:true}).reason,'resident-must-move-out');
 const out=proposeResidentEviction(r,id);assert.ok(out.ok,out.reason);
 const away=loadHousehold(JSON.parse(out.serialized)),before=JSON.stringify(away),graph=clone(away.socialGraph);
 assert.equal(proposeRegistryDeletion(away,id).reason,'confirmation-required');
 const gone=proposeRegistryDeletion(away,id,{confirmed:true});assert.ok(gone.ok,gone.reason);
 assert.equal(JSON.stringify(away),before);
 assert.equal(commitRegistryDeletion(away,gone,()=>false).reason,'storage-failed');
 let bytes;assert.ok(commitRegistryDeletion(away,gone,x=>{bytes=x;return true;}).ok);
 let live=loadHousehold(JSON.parse(bytes));const d=createPopulationDirectory(live),record=live.deletedCharacters.byId[id];
 assert.equal(d.get(id).status,'deleted');assert.equal(d.get(id).displayName,'Вера Тест');assert.equal(d.kinshipBetween(id,'alex'),'child');
 assert.deepEqual(Object.keys(record).sort(),['deletedAt','familyId','hasLived','id','identity']);
 assert.equal(record.deletedAt,away.minutes);assert.equal(getActor(live,id),null);assert.equal(Object.hasOwn(live.characterLibrary.profilesById,id),false);
 assert.deepEqual(live.phoneCalls,away.phoneCalls);assert.deepEqual(live.socialGraph,graph);assert.deepEqual(live.dormantKinship,away.dormantKinship);
 assert.equal(reputationContext(live.socialGraph,'alex',id,live.minutes).known,true);
 assert.equal(proposeResidentAdmission(live,id).reason,'unknown-profile');assert.equal(proposeResidentReadmission(live,id).reason,'not-archived-resident');
 assert.equal(proposeRegistryDeletion(live,id,{confirmed:true}).reason,'unknown-profile');
 const draft={identity:{firstName:'Новый',lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
 const made=proposeCharacterCreation(live,draft,loadHousehold);assert.ok(made.ok,made.reason);assert.notEqual(made.id,id);assert.ok(Number(made.id.slice(9))>Number(id.slice(9)));
 const bad=clone(made.root);bad.deletedCharacters.byId[made.id]={...clone(record),id:made.id};assert.throws(()=>loadHousehold(bad),/deleted character/);
 const corrupted=clone(live);corrupted.deletedCharacters.byId[id].deletedAt=live.minutes+1;assert.throws(()=>loadHousehold(corrupted),/deleted character/);
 const frozen=JSON.stringify(live.deletedCharacters);tickHousehold(live,.25);assert.equal(JSON.stringify(live.deletedCharacters),frozen);
});
test('explicit registry deletion of never-admitted profile keeps only minimal identity, not a graph person',()=>{
 let [r]=fixture();
 const made=proposeCharacterCreation(r,{identity:{firstName:'Черновик',lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
 assert.ok(made.ok,made.reason);const gone=proposeRegistryDeletion(made.root,made.id,{confirmed:true});assert.ok(gone.ok,gone.reason);
 const live=loadHousehold(JSON.parse(gone.serialized));assert.equal(createPopulationDirectory(live).get(made.id).status,'deleted');assert.equal(live.deletedCharacters.byId[made.id].hasLived,false);
 assert.equal(live.deletedCharacters.byId[made.id].familyId,null);assert.ok(!live.socialGraph.persons.includes(made.id));
 assert.deepEqual(live.socialGraph,made.root.socialGraph);
});

test('deleting a committed former resident releases surviving partner without synthetic breakup or lost relationship history',()=>{
 let [r,id]=fixture();r.minutes=4500;r=loadHousehold(clone(r));
 const a=id,b='alex',g=r.socialGraph;
 assert.ok(applySocialEvent(g,{type:'introduced',actorId:a,targetId:b,at:480}));
 assert.ok(observePairViews(g,a,b,{[a]:{friendship:85,trust:86,tension:0},[b]:{friendship:86,trust:87,tension:0}}));
 for(const [actorId,targetId,type,at] of [[a,b,'romance.flirt',900],[b,a,'romance.flirt',2400],[a,b,'romance.flirt',3900],[a,b,'romance.confess',4200],[a,b,'romance.date',4500]])
  assert.ok(applySocialEvent(g,{actorId,targetId,type,at}),type);
 r=loadHousehold(clone(r));assert.equal(currentDatingPartner(r.socialGraph,b),a);
 const out=proposeResidentEviction(r,a);assert.ok(out.ok,out.reason);
 const away=loadHousehold(JSON.parse(out.serialized)),before=JSON.stringify(away);
 assert.equal(currentDatingPartner(away.socialGraph,b),a,'eviction alone never ends commitment');
 const prior=clone(getPair(away.socialGraph,a,b)),seq=away.socialGraph.nextSeq;
 const gone=proposeRegistryDeletion(away,a,{confirmed:true});assert.ok(gone.ok,gone.reason);
 assert.equal(JSON.stringify(away),before);
 const live=loadHousehold(JSON.parse(gone.serialized)),pair=getPair(live.socialGraph,a,b);
 assert.equal(currentDatingPartner(live.socialGraph,b),null);assert.equal(currentDatingPartner(live.socialGraph,a),null);
 assert.equal(pair.romance.bond.status,'none');assert.equal(pair.romance.bond.ex,prior.romance.bond.ex);
 assert.deepEqual(pair.romance.retiredBond,{deletedId:a,at:away.minutes,bond:prior.romance.bond});
 assert.deepEqual(pair.events,prior.events);assert.deepEqual(pair.views,prior.views);assert.deepEqual(pair.romance.views,prior.romance.views);
 assert.equal(live.socialGraph.nextSeq,seq);
 assert.equal(romanceAvailability(live.socialGraph,b,a,'romance.date',live.minutes).enabled,false);
 assert.equal(applySocialEvent(live.socialGraph,{type:'romance.flirt',actorId:b,targetId:a,at:live.minutes}),null);
 assert.deepEqual(loadHousehold(clone(live)).socialGraph,live.socialGraph);
 const corrupt=clone(live);delete corrupt.deletedCharacters;assert.throws(()=>loadHousehold(corrupt),/retired romance/i);
 assert.equal(commitRegistryDeletion(away,gone,()=>false).reason,'storage-failed');assert.equal(JSON.stringify(away),before);
});

/** Use the established romance-marriage native receipt sequence, never a
 * hand-edited bond. Full marriage milestones and a new partner must remain
 * independently valid after the former spouse is permanently removed. */
for(const status of ['engaged','married'])test('registry deletion retires '+status+' milestones; another genuine commitment survives reload',()=>{
 let [r,a]=fixture();r.minutes=12000;r=loadHousehold(clone(r));
 const b='alex',g=r.socialGraph;
 function meet(graph,x,y,at){
  assert.ok(markAcquainted(graph,x,y,at));
  assert.ok(observePairViews(graph,x,y,{[x]:{friendship:88,trust:90,tension:0},[y]:{friendship:88,trust:90,tension:0}}));
 }
 function date(graph,x,y,offset=0){
  for(const [actorId,targetId,type,at] of [[x,y,'romance.flirt',900],[y,x,'romance.flirt',2400],[x,y,'romance.flirt',3900],[x,y,'romance.confess',4200],[x,y,'romance.date',4500]])
   assert.ok(applySocialEvent(graph,{actorId,targetId,type,at:offset+at}),type);
 }
 meet(g,a,b,480);date(g,a,b);
 for(const [actorId,targetId,at] of [[a,b,6000],[b,a,6050],[a,b,7500],[b,a,7550]])
  assert.ok(applySocialEvent(g,{actorId,targetId,type:'romance.tender',at}));
 assert.ok(applySocialEvent(g,{actorId:a,targetId:b,type:'romance.propose',at:9000}));
 if(status==='married')assert.ok(applySocialEvent(g,{actorId:b,targetId:a,type:'romance.marry',at:10500}));
 r=loadHousehold(clone(r));assert.equal(getPair(r.socialGraph,a,b).romance.bond.status,status);
 const out=proposeResidentEviction(r,a);assert.ok(out.ok,out.reason);
 const away=loadHousehold(JSON.parse(out.serialized)),prior=clone(getPair(away.socialGraph,a,b));
 assert.equal(currentDatingPartner(away.socialGraph,b),a);
 const gone=proposeRegistryDeletion(away,a,{confirmed:true});assert.ok(gone.ok,gone.reason);
 let live=loadHousehold(JSON.parse(gone.serialized));const retired=getPair(live.socialGraph,a,b);
 assert.deepEqual(retired.romance.retiredBond,{deletedId:a,at:12000,bond:prior.romance.bond});
 assert.deepEqual(retired.events,prior.events);assert.deepEqual(retired.romance.views,prior.romance.views);
 assert.match(romanceStatus(live.socialGraph,b,a),status==='married'?/Брак в истории/:/Помолвка в истории/);
 assert.equal(currentDatingPartner(live.socialGraph,b),null);
 const made=proposeCharacterCreation(live,{identity:{firstName:'Новый партнёр',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
 assert.ok(made.ok,made.reason);const c=made.id,added=proposeResidentAdmission(made.root,c);assert.ok(added.ok,added.reason);
 live=added.root;live.minutes=18000;live=loadHousehold(clone(live));
 meet(live.socialGraph,b,c,12480);date(live.socialGraph,b,c,12000);
 live=loadHousehold(clone(live));assert.equal(currentDatingPartner(live.socialGraph,b),c);
 assert.equal(currentDatingPartner(live.socialGraph,c),b);assert.equal(currentDatingPartner(live.socialGraph,a),null);
 assert.deepEqual(getPair(live.socialGraph,a,b),retired);
 const tampered=clone(live),oldPair=getPair(tampered.socialGraph,a,b);
 oldPair.romance.retiredBond.at+=1;assert.throws(()=>loadHousehold(tampered),/retired romance/i);
});

test('native wet move-out preparation persists real exit, never advances clock or rewinds exit, then evicts on dry land',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);
 const cell=outdoorCellAt(18.25,8.25);
 r.world.outdoors={...r.world.outdoors,revision:r.world.outdoors.revision+1,
  pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>cell+Math.floor(i/4)*64+i%4)}],
  poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}]};
 let a=getActor(r,id);Object.assign(a.needs,{energy:95,bladder:95,hunger:95,fun:50});
 const plan=beginPoolSwim(r,id,{type:'pool',poolId:'pool-1',actionId:'swim'});assert.ok(plan);
 assert.ok(residentCollisionFree(r,id,plan.action.dryApproach));a.position={...plan.action.dryApproach};assert.ok(arrivePoolApproach(r,id));
 for(let i=0;i<100&&a.action?.stage!=='swimming';i++)tickHousehold(r,1);
 assert.equal(a.action?.stage,'swimming');tickHousehold(r,7);assert.equal(a.action.waterElapsed,7);
 r=loadHousehold(clone(r));a=getActor(r,id);
 const before=JSON.stringify(r),money=r.shop.credits,finance=clone(r.financialHistory),needs=clone(a.needs),at=r.minutes;
 assert.equal(proposeResidentEviction(r,id,{cancelPending:true}).reason,'swim-exit-required');
 assert.equal(proposeEvictionPoolExit(r,id).reason,'confirmation-required');
 const p=proposeEvictionPoolExit(r,id,{confirmed:true});assert.ok(p.ok,p.reason);assert.equal(p.stage,'waiting-for-dry-exit');
 assert.equal(JSON.stringify(r),before);assert.equal(p.root.minutes,at);assert.deepEqual(getActor(p.root,id).needs,needs);
 assert.equal(commitEvictionPoolExit(r,p,()=>false).reason,'storage-failed');
 let bytes;assert.ok(commitEvictionPoolExit(r,p,x=>{bytes=x;return true;}).ok);
 r=loadHousehold(JSON.parse(bytes));a=getActor(r,id);
 assert.equal(a.action.stage,'exiting');assert.equal(a.action.waterElapsed,7);
 assert.equal(proposeEvictionPoolExit(r,id,{confirmed:true}).reason,'pool-exit-in-progress');
 for(let i=0;i<160&&a.action;i++)tickHousehold(r,1);
 assert.equal(a.action,null);assert.ok(isWalkable(a.position.x,a.position.z,r.world));assert.ok(!Number.isFinite(a.poolFirstSwimAt));
 assert.equal(r.shop.credits,money);assert.deepEqual(r.financialHistory,finance);
 const out=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(out.ok,out.reason);
 assert.equal(getActor(out.root,id),null);assert.equal(createPopulationDirectory(out.root).get(id).status,'unhoused');
});
test('native working resident waits for one real payroll settlement then evicts and returns with no duplicated salary',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);
 r.careerSystem=hireCareer(r.careerSystem,id,'city-services',r.minutes);
 const shift=nextCareerShift(r.calendar,r.careerSystem.byResident[id],r.minutes);assert.ok(shift);
 r.minutes=shift.start-5;r=loadHousehold(clone(r));
 const cash=r.shop.credits;
 tickHousehold(r,10);assert.equal(r.careerSystem.byResident[id].currentShift?.phase,'working');
 const before=JSON.stringify(r);assert.equal(proposeResidentEviction(r,id,{cancelPending:true}).reason,'career-settlement-required');assert.equal(JSON.stringify(r),before);
 tickHousehold(r,shift.end-r.minutes-1);assert.equal(r.shop.credits,cash);
 r=loadHousehold(clone(r));tickHousehold(r,1);const salary=r.careerSystem.byResident[id].lastShift.salary;
 assert.ok(salary>0);assert.equal(r.shop.credits,cash+salary);
 tickHousehold(r,2);assert.equal(r.careerSystem.byResident[id].currentShift,null);
 const receipt=r.financialHistory.entries.filter(e=>e.kind==='salary'&&e.sourceId===shift.id&&e.actorId===id);assert.equal(receipt.length,1);
 const out=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(out.ok,out.reason);
 const back=proposeResidentReadmission(loadHousehold(JSON.parse(out.serialized)),id);assert.ok(back.ok,back.reason);
 const live=loadHousehold(JSON.parse(back.serialized));tickHousehold(live,3);
 assert.equal(live.shop.credits,cash+salary);assert.deepEqual(live.financialHistory.entries.filter(e=>e.sourceId===shift.id),receipt);
 assert.equal(live.careerSystem.settlementIds.filter(x=>x===shift.id).length,1);
});
test('native shared meal evidence settles before move-out and is never replayed on readmission',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);const all=['alex','mira',id],table='shop-dining-ls09';
 r.world.furniture.instances.push({instanceId:table,prefabId:'diningtable',itemDefinitionId:'diningtable.farm',x:8,z:0,yaw:0,location:'home'});
 const points=[[-.95,2.25,0],[.95,-2.25,180],[.95,2.25,0]];
 for(let i=0;i<all.length;i++){const [x,z,yaw]=points[i],seat='shop-chair-ls09-'+i;
  r.world.furniture.instances.push({instanceId:seat,prefabId:'chair',itemDefinitionId:'chair.loft',x:8+x,z,yaw,location:'home'});
  const actor=getActor(r,all[i]),point=diningSeatApproach(r.world,table,seat);assert.ok(point);
  actor.position={x:point.x,z:point.z};actor.action={id:'dining',phase:'using',elapsed:0,automatic:false,targetInstanceId:table,diningSeatInstanceId:seat,diningStage:'eating'};
 }
 const now=Math.ceil(r.minutes)+1,plan=proposeFamilyPlan(r,{initiator:'alex',participants:all,activity:'meal',start:now,end:now+90});assert.ok(plan);
 for(const who of all.slice(1))assert.ok(respondFamilyPlan(r,plan.id,1,who,'accept'));
 r.minutes=now;r.otherSim.minutes=now;tickHousehold(r,4);
 assert.equal(r.familyPlans.plans[0].status,'running');
 const before=JSON.stringify(r);assert.equal(proposeResidentEviction(r,id,{cancelPending:true}).reason,'family-meal-settlement-required');assert.equal(JSON.stringify(r),before);
 tickHousehold(r,5);assert.equal(r.familyPlans.mealTracks[0].bestIds.length,3);
 tickHousehold(r,30);assert.equal(r.familyPlans.history[0].status,'fulfilled');assert.deepEqual(r.familyPlans.history[0].attended,all.slice().sort());
 assert.equal(r.familyPlans.mealTracks.length,0);const history=clone(r.familyPlans);
 const out=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(out.ok,out.reason);
 const back=proposeResidentReadmission(loadHousehold(JSON.parse(out.serialized)),id);assert.ok(back.ok,back.reason);
 const live=loadHousehold(JSON.parse(back.serialized));tickHousehold(live,3);assert.deepEqual(live.familyPlans,history);
});
test('paid CAS painting cancellation during move-out retains original materials receipt and cancelled order, never completes or refunds',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);
 const pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');assert.ok(pose);
 const bought=buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose);assert.ok(bought.ok);r.world.furniture=bought.world;r.shop=bought.shop;
 assert.ok(enableArtMarketPilot(r));
 const q=artAdmissionQuote(r,id,'commission','painting.hills');assert.ok(q.ok,q.reason);const cash=r.shop.credits;
 assert.ok(enqueueAction(r.actionQueues,id,{type:'activity',activityId:PAINT_ACTIVITY_ID,contentId:'painting.hills',targetInstanceId:bought.instanceId,paintMode:'commission',paintExpectedPrice:q.price}));
 tickHousehold(r,.1);const actor=getActor(r,id);assert.equal(actor.action?.id,'paint');assert.equal(r.shop.credits,cash-q.price);
 assert.equal(r.artMarket.byResident[id].order.status,'accepted');const finance=clone(r.financialHistory),works=clone(actor.createdWorks??[]);
 const p=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(p.ok,p.reason);
 const archive=p.root.characterLibrary.profilesById[id].lifeArchive;
 assert.equal(archive.rows.artMarket.active,null);assert.equal(archive.rows.artMarket.order.status,'cancelled');assert.deepEqual(archive.actor.createdWorks??[],works);
 assert.equal(p.root.shop.credits,cash-q.price);assert.deepEqual(p.root.financialHistory,finance);
 const back=proposeResidentReadmission(loadHousehold(JSON.parse(p.serialized)),id);assert.ok(back.ok,back.reason);
 const live=loadHousehold(JSON.parse(back.serialized));assert.equal(live.artMarket.byResident[id].order.status,'cancelled');assert.equal(live.artMarket.byResident[id].active,null);
 assert.equal(live.shop.credits,cash-q.price);assert.deepEqual(live.financialHistory,finance);assert.equal(furnitureAvailable(live,'paint','alex',bought.instanceId),true);
});


const finalDraft=(firstName='Сосед')=>({identity:{firstName,lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}});
function runCommand(root,command){
 const p=prepareRegistryCommand(root,command);assert.ok(p.ok,p.reason);assert.equal(p.stage,'commit');
 let writes=0,bytes;const result=commitRegistryCommand(root,p,x=>{writes++;bytes=x;return true;});
 assert.ok(result.ok,result.reason);assert.equal(writes,1);
 return {root:loadHousehold(JSON.parse(bytes)),id:p.id};
}
test('complete command contract: create, admit, move out, readmit, delete; exact writer, explicit confirmations and stale guard',()=>{
 let r=loadHousehold(clone(newHousehold()));
 const made=runCommand(r,{type:'create',draft:finalDraft('Команда')});r=made.root;const id=made.id;
 assert.equal(createPopulationDirectory(r).get(id).status,'unassigned');
 r=runCommand(r,{type:'admit',id}).root;assert.equal(createPopulationDirectory(r).get(id).status,'resident');
 assert.equal(prepareRegistryCommand(r,{type:'move-out',id}).reason,'confirmation-required');
 assert.equal(prepareRegistryCommand(r,{type:'delete',id,confirmed:true}).reason,'resident-must-move-out');
 const out=prepareRegistryCommand(r,{type:'move-out',id,confirmed:true});assert.ok(out.ok,out.reason);
 let count=0;assert.equal(commitRegistryCommand(r,out,()=>{count++;return false;}).reason,'storage-failed');assert.equal(count,1);
 const stale=clone(r);stale.minutes+=.25;assert.equal(commitRegistryCommand(stale,out,()=>{count++;}).reason,'stale-state');assert.equal(count,1);
 r=runCommand(r,{type:'move-out',id,confirmed:true}).root;assert.equal(createPopulationDirectory(r).get(id).status,'unhoused');
 r=runCommand(r,{type:'admit',id}).root;assert.equal(createPopulationDirectory(r).get(id).status,'resident');
 r=runCommand(r,{type:'move-out',id,confirmed:true}).root;
 assert.equal(prepareRegistryCommand(r,{type:'delete',id}).reason,'confirmation-required');
 r=runCommand(r,{type:'delete',id,confirmed:true}).root;assert.equal(createPopulationDirectory(r).get(id).status,'deleted');
 assert.equal(prepareRegistryCommand(r,{type:'admit',id}).reason,'unknown-profile');
 assert.equal(prepareRegistryCommand(r,{type:'fake',id}).reason,'invalid-command');
});
test('command wait is not a save transaction and neither payroll nor time is advanced',()=>{
 const [r,id]=fixture();r.careerSystem.byResident[id]={currentShift:{phase:'working'}};
 const before=JSON.stringify(r),wait=prepareRegistryCommand(r,{type:'move-out',id,confirmed:true});
 assert.deepEqual(wait,{ok:true,stage:'waiting',reason:'career-settlement-required',id});
 assert.equal(commitRegistryCommand(r,wait,()=>{assert.fail('must not write');}).reason,'no-committable-command');
 assert.equal(JSON.stringify(r),before);
});
test('technical graph saturation refuses a new admission without deleting any existing person; library still creates',()=>{
 let r=loadHousehold(clone(newHousehold()));
 while(r.socialGraph.persons.length<MAX_PEOPLE)assert.ok(registerPerson(r.socialGraph,'historical_'+r.socialGraph.persons.length));
 r=loadHousehold(clone(r));const history=clone(r.socialGraph),made=runCommand(r,{type:'create',draft:finalDraft('Не заселён')});
 r=made.root;assert.deepEqual(r.socialGraph,history);const before=JSON.stringify(r);
 assert.equal(prepareRegistryCommand(r,{type:'admit',id:made.id}).reason,'history-capacity');
 assert.equal(JSON.stringify(r),before);
 const another=runCommand(r,{type:'create',draft:finalDraft('Ещё один')});
 assert.equal(another.root.socialGraph.persons.length,MAX_PEOPLE);
 assert.ok(another.root.characterLibrary.profilesById[made.id]);
 const collision=fixture()[0];const draft=runCommand(collision,{type:'create',draft:finalDraft()});
 assert.ok(registerPerson(draft.root.socialGraph,draft.id));
 assert.equal(proposeResidentAdmission(draft.root,draft.id).reason,'identity-history-collision');
 assert.equal(proposeRegistryDeletion(draft.root,draft.id,{confirmed:true}).reason,'identity-history-collision');
});
test('historical-only social identity is readable, cannot receive new direct events or edits, and returns to active on readmission',()=>{
 let [r,id]=fixture();assert.ok(applySocialEvent(r.socialGraph,{actorId:id,targetId:'alex',type:'gift.accepted',at:r.minutes}));
 const original=clone(getPair(r.socialGraph,id,'alex'));
 r=runCommand(r,{type:'move-out',id,confirmed:true}).root;
 assert.deepEqual(getPair(r.socialGraph,id,'alex'),original);
 const before=JSON.stringify(r.socialGraph);
 assert.equal(applySocialEvent(r.socialGraph,{actorId:'mira',targetId:id,type:'talk',at:r.minutes}),null);
 assert.equal(markAcquainted(r.socialGraph,'mira',id,r.minutes),false);
 assert.equal(setRomancePreference(r.socialGraph,'alex',id,'boundary','closed'),false);
 assert.deepEqual(availableSocialActions(r.socialGraph,'alex',id,r.minutes),[]);
 assert.equal(JSON.stringify(r.socialGraph),before);
 r=runCommand(r,{type:'admit',id}).root;
 assert.ok(applySocialEvent(r.socialGraph,{actorId:'mira',targetId:id,type:'talk',at:r.minutes}));
 r=runCommand(r,{type:'move-out',id,confirmed:true}).root;
 r=runCommand(r,{type:'delete',id,confirmed:true}).root;
 const deletedGraph=JSON.stringify(r.socialGraph);
 assert.equal(applySocialEvent(r.socialGraph,{actorId:'mira',targetId:id,type:'talk',at:r.minutes}),null);
 assert.equal(registerPerson(r.socialGraph,id),false);
 assert.equal(JSON.stringify(r.socialGraph),deletedGraph);
});
test('three native game days while absent: immutable dormant archive, no wages, no actions, stable employment and reload/readmission',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);
 r.careerSystem=hireCareer(r.careerSystem,id,'city-services',r.minutes);
 r=loadHousehold(clone(r));const contract=clone(r.careerSystem.byResident[id]);
 const future=nextCareerShift(r.calendar,contract,r.minutes);assert.ok(future);
 r=runCommand(r,{type:'move-out',id,confirmed:true}).root;
 const archive=JSON.stringify(r.characterLibrary.profilesById[id]),at=r.minutes;
 for(let i=0;i<432;i++){
  tickHousehold(r,10);
  if(i===143||i===287)r=loadHousehold(clone(r));
  assert.equal(getActor(r,id),null);assert.equal(Object.hasOwn(r.careerSystem.byResident,id),false);
 }
 assert.equal(r.minutes,at+4320);assert.equal(JSON.stringify(r.characterLibrary.profilesById[id]),archive);
 assert.ok(!r.financialHistory.entries.some(e=>e.actorId===id&&['salary','paid-leave'].includes(e.kind)));
 const finance=clone(r.financialHistory),credits=r.shop.credits;
 r=runCommand(r,{type:'admit',id}).root;
 assert.equal(r.careerSystem.byResident[id].employmentId,contract.employmentId);
 assert.equal(r.careerSystem.byResident[id].workedShifts,contract.workedShifts);
 assert.equal(r.careerSystem.byResident[id].missedShifts,contract.missedShifts);
 assert.equal(r.careerSystem.byResident[id].residenceResumedAt,r.minutes);
 assert.deepEqual(r.financialHistory,finance);assert.equal(r.shop.credits,credits);
 assert.ok(nextCareerShift(r.calendar,r.careerSystem.byResident[id],r.minutes).start>=r.minutes);
});


// R4: qualification of the native recruitment owner across the full
// existing active household, including actual archive/return and v2 migration.
import {submitCareerApplication,progressCareerRecruitment,startCareerInterview,answerCareerInterview,finishRecruitmentApplication,EDITORIAL_QUESTIONS} from '../src/career-recruitment.js';
import {savedResidentActor,activeResidenceIds,currentResidenceId,residentStorageIdentity} from '../src/resident-registry.js';
test('R4 recruitment: two CAS residents, distinct native inboxes, offer, interview, decision, hire and reload',()=>{
 let [r,a]=fixture();setHouseholdAutonomy(r,false);
 const made=runCommand(r,{type:'create',draft:finalDraft('Игорь')});const b=made.id;
 r=runCommand(made.root,{type:'admit',id:b}).root;
 assert.deepEqual(activeResidenceIds(r),['alex','mira',a,b]);
 assert.equal(savedResidentActor(r,a),getActor(r,a));assert.equal(savedResidentActor(r,'missing'),null);
 assert.equal(currentResidenceId(r),'dwelling_1');assert.equal(residentStorageIdentity(r,b).firstName,'Игорь');
 assert.ok(submitCareerApplication(r,a,'city-services').ok);
 assert.ok(submitCareerApplication(r,b,'editorial').ok);
 assert.equal(r.recruitmentSystem.byResident.alex,null);assert.equal(r.recruitmentSystem.byResident.mira,null);
 const fast=r.recruitmentSystem.byResident[a].id,interview=r.recruitmentSystem.byResident[b].id;
 assert.notEqual(fast,interview);
 r=loadHousehold(clone(r));tickHousehold(r,180);
 assert.equal(r.recruitmentSystem.byResident[a].phase,'offer_ready');
 assert.equal(r.recruitmentSystem.byResident[b].phase,'waiting_reply');
 assert.ok(finishRecruitmentApplication(r,a,'accept').ok);
 assert.equal(r.careerSystem.byResident[a].residentId,a);assert.equal(r.recruitmentSystem.history[a][0].id,fast);
 tickHousehold(r,180);assert.equal(r.recruitmentSystem.byResident[b].phase,'interview_invited');
 assert.ok(startCareerInterview(r,b).ok);
 assert.equal(proposeResidentEviction(r,b,{cancelPending:true}).reason,'interview-decision-required');
 assert.ok(answerCareerInterview(r,b,EDITORIAL_QUESTIONS[0].answers[0].id).ok);
 r=loadHousehold(clone(r));
 assert.equal(r.recruitmentSystem.byResident[b].id,interview);
 assert.deepEqual(r.recruitmentSystem.byResident[b].interview.answers,['verify']);
 for(const q of EDITORIAL_QUESTIONS.slice(1))assert.ok(answerCareerInterview(r,b,q.answers[0].id).ok);
 tickHousehold(r,120);
 const phase=r.recruitmentSystem.byResident[b].phase;
 assert.ok(['offer_ready','rejected'].includes(phase));
 assert.ok(finishRecruitmentApplication(r,b,phase==='offer_ready'?'accept':'dismiss').ok);
 r=loadHousehold(clone(r));assert.equal(r.recruitmentSystem.history[b][0].id,interview);
 assert.equal(r.recruitmentSystem.history[a][0].id,fast);
 assert.equal(r.recruitmentSystem.nextApplicationId,3);
 assert.equal(submitCareerApplication(r,'resident_999','editorial').ok,false);
});
test('R4 recruitment: pending application and completed history follow resident, do not advance away, no duplicate ID on return',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);
 assert.ok(submitCareerApplication(r,id,'city-services').ok);
 tickHousehold(r,180);assert.equal(r.recruitmentSystem.byResident[id].phase,'offer_ready');
 assert.ok(finishRecruitmentApplication(r,id,'dismiss').ok);
 assert.ok(submitCareerApplication(r,id,'editorial').ok);
 const app=clone(r.recruitmentSystem.byResident[id]),history=clone(r.recruitmentSystem.history[id]);
 const out=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(out.ok,out.reason);
 let away=loadHousehold(JSON.parse(out.serialized));const profile=away.characterLibrary.profilesById[id],frozen=JSON.stringify(profile);
 assert.equal(profile.lifeArchive.schema,3);assert.deepEqual(profile.lifeArchive.rows.recruitmentApplication,app);
 assert.deepEqual(profile.lifeArchive.rows.recruitmentHistory,history);
 assert.equal(Object.hasOwn(away.recruitmentSystem.byResident,id),false);
 assert.equal(submitCareerApplication(away,id,'editorial').ok,false);
 tickHousehold(away,400);away=loadHousehold(clone(away));
 assert.equal(JSON.stringify(away.characterLibrary.profilesById[id]),frozen);
 assert.ok(submitCareerApplication(away,'alex','city-services').ok);
 assert.notEqual(away.recruitmentSystem.byResident.alex.id,app.id);
 const back=proposeResidentReadmission(away,id);assert.ok(back.ok,[back.reason,back.owner].filter(Boolean).join(':'));
 r=loadHousehold(JSON.parse(back.serialized));assert.deepEqual(r.recruitmentSystem.byResident[id],app);
 assert.deepEqual(r.recruitmentSystem.history[id],history);
 tickHousehold(r,1);assert.equal(r.recruitmentSystem.byResident[id].phase,'interview_invited');
 assert.equal(r.recruitmentSystem.nextApplicationId,4);
});
test('R4 recruitment: prior v2 archive readmits to empty native inbox; malformed archive and cross-owner ID collision reject',()=>{
 let [r,id]=fixture();const p=proposeResidentEviction(r,id);assert.ok(p.ok,p.reason);
 const old=clone(p.root),a=old.characterLibrary.profilesById[id].lifeArchive;
 a.schema=2;for(const k of ['recruitmentApplication','recruitmentHistory','recruitmentCooldowns'])delete a.rows[k];
 const restored=loadHousehold(old),back=proposeResidentReadmission(restored,id);assert.ok(back.ok,back.reason);
 assert.equal(back.root.recruitmentSystem.byResident[id],null);
 assert.deepEqual(back.root.recruitmentSystem.history[id],[]);
 assert.deepEqual(back.root.recruitmentSystem.cooldowns[id],{});
 assert.ok(submitCareerApplication(r,id,'city-services').ok);
 const gone=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(gone.ok,gone.reason);
 const bad=clone(gone.root);bad.characterLibrary.profilesById[id].lifeArchive.rows.recruitmentApplication.residentId='alex';
 assert.throws(()=>loadHousehold(bad),/dormant life archive/i);
 const collision=clone(gone.root);const app=clone(collision.characterLibrary.profilesById[id].lifeArchive.rows.recruitmentApplication);
 collision.recruitmentSystem.byResident.alex={...app,residentId:'alex'};
 assert.throws(()=>loadHousehold(collision),/archived recruitment identity/i);
});


import {detachLoadedV1Household,reassembleLoadedV1Household,createDetachedHouseholdIndex,activeResidentActor,activeResidentEntries} from '../src/resident-registry.js';
test('R4 detached ownership roundtrip: genuine 2/3/4-resident v1 saves, one shared wallet and clock, no alias or lost fields',()=>{
 let r=loadHousehold(clone(newHousehold()));
 for(let n=2;n<=4;n++){
  if(n>2){const made=runCommand(r,{type:'create',draft:finalDraft('Житель '+n)});r=runCommand(made.root,{type:'admit',id:made.id}).root;}
  setHouseholdAutonomy(r,false);tickHousehold(r,2);
  const before=clone(r),bytes=JSON.stringify(r),candidate=detachLoadedV1Household(r),idx=createDetachedHouseholdIndex(candidate);
  assert.equal(idx.activeIds.length,n);assert.equal(idx.getActor('missing'),null);
  assert.equal(candidate.clock.minutes,r.minutes);assert.equal(candidate.shared.shop.credits,r.shop.credits);
  assert.ok(!Object.hasOwn(candidate.people.alex.actor,'shop'));assert.ok(!Object.hasOwn(candidate.people.alex.actor,'world'));
  assert.ok(!Object.hasOwn(candidate.people.alex.actor,'minutes'));assert.ok(!Object.hasOwn(candidate.shared,'needs'));
  assert.deepEqual(reassembleLoadedV1Household(candidate),before);
  assert.equal(JSON.stringify(r),bytes);
  candidate.people.alex.actor.needs.fun=11;candidate.shared.shop.credits=0;
  assert.equal(r.needs.fun,before.needs.fun);assert.equal(r.shop.credits,before.shop.credits);
  assert.throws(()=>loadHousehold(candidate),/Unsupported detached household runtime/);
 }
});
test('R4 owner layout preserves an actual archived character, employment, history and independent old clock snapshots',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);
 assert.ok(submitCareerApplication(r,id,'city-services').ok);
 tickHousehold(r,180);assert.ok(finishRecruitmentApplication(r,id,'accept').ok);
 r=loadHousehold(clone(r));
 const actor=getActor(r,id);actor.minutes=r.minutes-1;actor.needs.energy=37;
 const active=detachLoadedV1Household(r);
 assert.deepEqual(reassembleLoadedV1Household(active),clone(r));
 assert.equal(active.v1Transport.clockOverrides[id].values.minutes,r.minutes-1);
 assert.equal(active.shared.careerSystem.byResident[id].residentId,id);
 assert.equal(active.shared.recruitmentSystem.history[id].length,1);
 const out=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(out.ok,out.reason);
 const away=loadHousehold(JSON.parse(out.serialized)),split=detachLoadedV1Household(away);
 assert.equal(createDetachedHouseholdIndex(split).getActor(id),null);
 assert.deepEqual(split.shared.characterLibrary.profilesById[id],away.characterLibrary.profilesById[id]);
 assert.deepEqual(reassembleLoadedV1Household(split),clone(away));
 const gone=runCommand(away,{type:'delete',id,confirmed:true}).root;
 assert.deepEqual(reassembleLoadedV1Household(detachLoadedV1Household(gone)),clone(gone));
});
test('R4 independent membership index accepts 1–4 arbitrary CAS owners and rejects fifth, duplicate actor, bad selection and v1 coercion',()=>{
 const [r,id]=fixture(),original=detachLoadedV1Household(r),template=original.people[id];
 for(let n=1;n<=4;n++){
  const c=clone(original);c.people={};c.linksByResident={};c.kinship=[];c.nextResidentSerial=100;
  for(let i=0;i<n;i++){const who='resident_'+(10+i);c.people[who]={...clone(template),id:who};c.linksByResident[who]={familyId:'family_'+i,dwellingId:'dwelling_other'};}
  c.activeDwellingId='dwelling_other';c.selectedId='resident_10';
  const idx=createDetachedHouseholdIndex(c);assert.equal(idx.activeIds.length,n);assert.equal(idx.getActor('alex'),null);assert.equal(idx.getActor('mira'),null);
  assert.ok(idx.isActive(c.selectedId));assert.throws(()=>reassembleLoadedV1Household(c),/not representable in v1/);
  const bad=clone(c);bad.selectedId='alex';assert.throws(()=>createDetachedHouseholdIndex(bad),/active selection/);
  if(n===4){
   const full=clone(c);full.people.resident_14={...clone(template),id:'resident_14'};full.linksByResident.resident_14={familyId:'family_5',dwellingId:'dwelling_other'};
   assert.throws(()=>createDetachedHouseholdIndex(full),/capacity/);
   full.linksByResident.resident_14.dwellingId='dwelling_remote';const withNeighbor=createDetachedHouseholdIndex(full);
   assert.equal(withNeighbor.ids.length,5);assert.equal(withNeighbor.activeIds.length,4);assert.equal(withNeighbor.isActive('resident_14'),false);
   const duplicate=clone(c);duplicate.people.resident_11.actor=duplicate.people.resident_10.actor;
   assert.throws(()=>createDetachedHouseholdIndex(duplicate),/duplicate actor/);
  }
 }
});
test('R4 migration refuses unclassified owners, leaked shared data and unqualified transport without mutating source',()=>{
 const [r,id]=fixture(),before=JSON.stringify(r);
 const bad=clone(r);bad.futureOwner={x:1};assert.throws(()=>detachLoadedV1Household(bad),/unclassified root field/);
 const personal=clone(r);personal.population.residentsById[id].actor.futurePersonal={x:1};
 assert.throws(()=>detachLoadedV1Household(personal),/unclassified personal field/);
 const candidate=detachLoadedV1Household(r),leak=clone(candidate);leak.people[id].actor.shop={credits:1};
 assert.throws(()=>createDetachedHouseholdIndex(leak),/invalid personal owner/);
 const shared=clone(candidate);shared.shared.needs={};assert.throws(()=>createDetachedHouseholdIndex(shared),/shared owner/);
 const renamed=clone(candidate);renamed.people.alex.identity.firstName='Другой';assert.throws(()=>reassembleLoadedV1Household(renamed),/legacy identity not representable/);
 const implicit=detachLoadedV1Household(loadHousehold(clone(newHousehold())));implicit.linksByResident.mira.familyId='family_other';assert.throws(()=>reassembleLoadedV1Household(implicit),/implicit legacy membership not representable/);
 assert.equal(JSON.stringify(r),before);
 assert.equal(activeResidentActor(r,id),getActor(r,id));assert.equal(activeResidentActor(r,'missing'),null);
 r.population.linksByResident[id].dwellingId='dwelling_remote';
 assert.equal(activeResidentActor(r,id),null);assert.ok(!activeResidentEntries(r).some(([who])=>who===id));
 assert.equal(savedResidentActor(r,id),getActor(r,id));
});


import {gardenResident,gardenHouseholdActors} from '../src/gardening.js';
import {poolResident,poolHouseholdActors} from '../src/pool-navigation.js';
import {restoreGardenRoutine,autonomousGardenQuota,considerAutonomousGarden} from '../src/garden-autonomy.js';
import {restorePoolAutoRoutine,considerAutonomousPool} from '../src/pool-autonomy.js';
import {selectSportsClub,sportsConversationReady} from '../src/sports-fandom.js';
import {sportsPhoneView} from '../src/sports-phone-model.js';
import {residentHistoryIdentity} from '../src/resident-history-ids.js';
test('R4 local domain addressing excludes other dwellings and absent identities without touching their owners',()=>{
 const [r,id]=fixture();r.paused=false;
 assert.equal(gardenResident(r,id),getActor(r,id));assert.equal(poolResident(r,id),getActor(r,id));
 assert.equal(selectSportsClub(r,id,'moon-foxes').ok,true);assert.equal(sportsPhoneView(r,id).residentName,'Вера');
 assert.ok(enableArtMarketPilot(r));
 assert.ok(artAdmissionQuote(r,id,'commission','painting.hills').ok);
 r.population.linksByResident[id].dwellingId='dwelling_other';
 const before=JSON.stringify(r);
 for(const absent of [id,'resident_999','historical_person','__proto__']){
  assert.equal(gardenResident(r,absent),undefined);assert.equal(poolResident(r,absent),undefined);
  assert.equal(autonomousGardenQuota(r,absent),false);
  assert.equal(considerAutonomousGarden(r,absent),null);assert.equal(considerAutonomousPool(r,absent),null);
  assert.equal(selectSportsClub(r,absent,'copper-gulls').ok,false);
  assert.equal(sportsConversationReady(r,'alex',absent),false);assert.equal(sportsPhoneView(r,absent),null);
  assert.equal(artAdmissionQuote(r,absent,'commission','painting.hills').ok,false);
 }
 assert.deepEqual(gardenHouseholdActors(r).map(([who])=>who),['alex','mira']);
 assert.deepEqual(poolHouseholdActors(r).map(([who])=>who),['alex','mira']);
 assert.deepEqual(sportsPhoneView(r,'alex').invitePartners.map(p=>p.id),['mira']);
 assert.equal(JSON.stringify(r),before);
 // Remote resident is known historically, but not a local executor.
 assert.equal(residentHistoryIdentity(r,id).firstName,'Вера');
 assert.equal(residentHistoryIdentity(r,'historical_person'),null);
});
test('R4 garden and pool explicit owner scopes need no original resident slots',()=>{
 const [r,id]=fixture();
 for(const restore of [restoreGardenRoutine,restorePoolAutoRoutine]){
  const old=restore(null,r.minutes);
  assert.deepEqual(Object.keys(old.byResident),['alex','mira']);
  const scoped=restore(old,r.minutes,[id,id,'bad','__proto__']);
  assert.deepEqual(Object.keys(scoped.byResident),[id]);
  assert.deepEqual(Object.keys(restore(scoped,r.minutes,[]).byResident),[]);
  assert.deepEqual(Object.keys(old.byResident),['alex','mira']);
 }
});
test('R4 historical name remains readable after real eviction and permanent deletion, never grants local access',()=>{
 const [r,id]=fixture();const initial=residentHistoryIdentity(r,id);
 const out=proposeResidentEviction(r,id);assert.ok(out.ok,out.reason);
 const away=loadHousehold(clone(out.root));
 assert.deepEqual(residentHistoryIdentity(away,id),initial);
 assert.equal(sportsPhoneView(away,id),null);assert.equal(gardenResident(away,id),undefined);
 const gone=proposeRegistryDeletion(away,id,{confirmed:true});assert.ok(gone.ok,gone.reason);
 const loaded=loadHousehold(clone(gone.root));
 assert.deepEqual(residentHistoryIdentity(loaded,id),initial);
 assert.equal(poolResident(loaded,id),undefined);assert.equal(sportsPhoneView(loaded,id),null);
 assert.equal(residentHistoryIdentity(loaded,'resident_999'),null);
 const draft=proposeCharacterCreation(loaded,{identity:{firstName:'Новый',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
 assert.ok(draft.ok,draft.reason);assert.equal(residentHistoryIdentity(draft.root,draft.id),null);
});
test('R4 market activation refuses an existing CAS painting command instead of billing it retroactively',()=>{
 const [r,id]=fixture();assert.equal(r.artMarket,undefined);
 const spot=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');assert.ok(spot);
 const buy=buyMarketItem(r.world.furniture,r.shop,'easel.starter',spot);assert.ok(buy.ok);
 r.world.furniture=buy.world;r.shop=buy.shop;
 assert.ok(enqueueAction(r.actionQueues,id,{type:'activity',activityId:PAINT_ACTIVITY_ID,contentId:'painting.hills',targetInstanceId:buy.instanceId}));
 const before=JSON.stringify(r);assert.equal(enableArtMarketPilot(r),false);assert.equal(JSON.stringify(r),before);
 r.actionQueues.byResident[id]=[];assert.equal(enableArtMarketPilot(r),true);
});


import {createIndependentSoloHousehold} from '../src/resident-registry.js';
import {tickIndependentSoloHousehold} from '../src/resident-activity-runtime.js';
import {newActionQueues} from '../src/action-queue.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
function independentSoloFixture(n,legacy=false){
 // Actual admitted actor snapshots, readdressed in an explicit qualification
 // fixture. This is not a production move-out/admission or save migration.
 const [r,id]=fixture(),source=detachLoadedV1Household(r),template=source.people[id];
 source.autonomyEnabled=false;source.clock.paused=false;
 source.people={};source.linksByResident={};source.kinship=[];source.nextResidentSerial=100;
 const points=[];
 for(let z=6;z<=12;z+=1)for(let x=14;x<=20;x+=1){
  const p={x,z};
  if(isWalkable(x,z,r.world)&&points.every(q=>Math.hypot(p.x-q.x,p.z-q.z)>1.5))points.push(p);
 }
 assert.ok(points.length>=n+1,'physical test start points');
 const ids=Array.from({length:n},(_,i)=>legacy&&i===0?'mira':'resident_'+(10+i));
 const legacyTemplate=detachLoadedV1Household(r).people.mira;
 for(let i=0;i<n;i++){
  const who=ids[i],row=clone(who==='mira'?legacyTemplate:template);
  row.id=who;row.actor.action=null;row.actor.activitySession=null;
  row.actor.position=points[i];row.actor.autonomy.enabled=false;
  row.actor.needs.hygiene=30;
  source.people[who]=row;source.linksByResident[who]={familyId:'family_'+i,dwellingId:'dwelling_1'};
 }
 const remote=clone(template);remote.id='resident_90';remote.actor.action=null;
 remote.actor.activitySession=null;remote.actor.position=points[n];
 source.people[remote.id]=remote;source.linksByResident[remote.id]={familyId:'family_remote',dwellingId:'dwelling_remote'};
 source.activeDwellingId='dwelling_1';source.selectedId=ids[0];source.shared.actionQueues=newActionQueues(ids);
 return {source,ids};
}
test('R4 executable independent solo household: one to four CAS residents, single clock, native FIFO/A* and no remote ticks',()=>{
 for(let n=1;n<=4;n++){
  const {source,ids}=independentSoloFixture(n),original=JSON.stringify(source),root=createIndependentSoloHousehold(source);
  const remote=JSON.stringify(getActor(root,'resident_90')),at=root.minutes;
  assert.deepEqual(activeResidenceIds(root),ids);assert.equal(getActor(root,'alex'),null);assert.equal(getActor(root,'mira'),null);
  assert.ok(!Object.hasOwn(root,'needs')&&!Object.hasOwn(root,'otherSim')&&!Object.hasOwn(root,'population'));
  const hunger=ids.map(id=>getActor(root,id).needs.hunger),a=getActor(root,ids[0]),start={...a.position};
  const goal=[.4,-.4,.8,-.8,1,-1].flatMap(d=>[{x:start.x+d,z:start.z},{x:start.x,z:start.z+d}]).find(p=>
   isWalkable(p.x,p.z,root.world)&&isClearLine(start,p,root.world)&&findPath(start,p,root.world)&&residentCollisionFree(root,ids[0],p));
  assert.ok(goal,'reachable independent move destination');assert.ok(enqueueAction(root.actionQueues,ids[0],{type:'move',...goal}));
  assert.equal(tickIndependentSoloHousehold(root,1),true);assert.equal(root.minutes,at+1);
  assert.equal(a.action?.id,'move');assert.deepEqual(a.position,start);
  for(let i=0;i<n;i++){
   const actor=getActor(root,ids[i]);assert.equal(actor.minutes,at+1);
   assert.ok(actor.needs.hunger<hunger[i]);assert.equal(actor.needs.hunger,getActor(root,ids[0]).needs.hunger);
  }
  for(let i=0;i<60&&a.action;i++)tickIndependentSoloHousehold(root,1);
  assert.equal(a.action,null);assert.ok(Math.hypot(a.position.x-goal.x,a.position.z-goal.z)<.07);
  assert.equal(JSON.stringify(getActor(root,'resident_90')),remote);assert.equal(JSON.stringify(source),original);
  assert.throws(()=>loadHousehold(clone(root)),/Unsupported detached/);
  const before=JSON.stringify(root);assert.throws(()=>tickHousehold(root,1),/Unsupported detached/);assert.equal(JSON.stringify(root),before);
  root.paused=true;const paused=JSON.stringify(root);assert.equal(tickIndependentSoloHousehold(root,1),false);assert.equal(JSON.stringify(root),paused);
 }
});
test('R4 the same independent executor serves a former legacy identity through real manual care, not root alias',()=>{
 const {source,ids}=independentSoloFixture(1,true),id=ids[0],root=createIndependentSoloHousehold(source),a=getActor(root,id);
 assert.equal(id,'mira');assert.equal(getActor(root,'alex'),null);
 const point=furnitureActionApproach(root.world,'shower');assert.ok(point);
 // Arrange a physically arrived actor at the real approach; normal queue,
 // reservation, native arrival and completion remain authoritative.
 a.position={...point};a.needs.hygiene=20;
 assert.ok(enqueueAction(root.actionQueues,id,{type:'object',actionId:'shower'}));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.id,'shower');
 for(let i=0;i<100&&a.action;i++)tickIndependentSoloHousehold(root,1);
 assert.equal(a.action,null);assert.ok(a.needs.hygiene>40);
 assert.equal(a.minutes,root.minutes);assert.ok(!Object.hasOwn(root,'needs'));
});
test('R4 independent runtime fails closed on unsupported state and cannot silently become a v1 save',()=>{
 const {source,ids}=independentSoloFixture(1);
 const bad=clone(source);bad.autonomyEnabled=true;
 assert.throws(()=>createIndependentSoloHousehold(bad),/solo qualification/);
 const nonempty=clone(source);assert.ok(enqueueAction(nonempty.shared.actionQueues,ids[0],{type:'move',x:0,z:0}));
 assert.throws(()=>createIndependentSoloHousehold(nonempty),/solo qualification/);
 const root=createIndependentSoloHousehold(source);
 assert.ok(enqueueAction(root.actionQueues,ids[0],{type:'object',actionId:'tv'}));
 const before=JSON.stringify(root);assert.throws(()=>tickIndependentSoloHousehold(root,1),/Unsupported independent/);
 assert.equal(JSON.stringify(root),before);
 assert.throws(()=>tickIndependentSoloHousehold(clone(root),1),/Expected independent/);
 assert.equal(getActor(clone(root),'alex'),null);
});


import {kitchenRecipe,preparedKitchenMeals,kitchenSummary} from '../src/kitchen.js';
import {proposeReadyMealPurchase} from '../src/ready-food.js';
import {proposePantryDelivery} from '../src/kitchen-market.js';
import {proposeHomeDelivery,homeMarketListing} from '../src/marketplace-home.js';
import {householdBillView,payHouseholdBill,BILL_AMOUNT} from '../src/household-bills.js';
import {recordFinanceChange} from '../src/finance-ledger.js';
function independentFoodFixture(n){
 const {source,ids}=independentSoloFixture(n);
 source.shared.world.furniture.instances.push(
  {instanceId:'shop-prep-901',prefabId:'prep',itemDefinitionId:'prep.oak',x:9.2,z:1.5,yaw:0,location:'home'},
  {instanceId:'shop-stove-902',prefabId:'stove',itemDefinitionId:'stove.copper',x:11.3,z:1.5,yaw:0,location:'home'},
  {instanceId:'shop-sink-903',prefabId:'sink',itemDefinitionId:'sink.farm',x:13,z:1.5,yaw:0,location:'home'},
  {instanceId:'shop-diningtable-904',prefabId:'diningtable',itemDefinitionId:'diningtable.farm',x:6.8,z:-1.5,yaw:0,location:'home'},
  {instanceId:'shop-chair-905',prefabId:'chair',itemDefinitionId:'chair.loft',x:6.8,z:.75,yaw:0,location:'home'});
 return {source,ids};
}
function independentPosition(root,id,point){
 assert.ok(point);assert.ok(residentCollisionFree(root,id,point));
 getActor(root,id).position={...point};
}
test('R4 independent native cook, dine and wash: shared batch, exact portion and no duplicate dirty dish',()=>{
 const {source,ids}=independentFoodFixture(2),root=createIndependentSoloHousehold(source),[id,peer]=ids;
 const a=getActor(root,id),fridge=furnitureActionApproach(root.world,'fridge'),stove='shop-stove-902',recipe='cook.soup';
 a.needs.hunger=100;
 const stock=root.kitchen.pantry.vegetables,remote=JSON.stringify(getActor(root,'resident_90'));
 independentPosition(root,id,fridge);
 assert.ok(enqueueAction(root.actionQueues,id,{type:'object',actionId:'cook',targetInstanceId:stove,recipeId:recipe}));
 // Explicit follow-on meal prevents the native optional immediate tasting
 // from starting a second action before the batch assertions.
 assert.ok(enqueueAction(root.actionQueues,id,{type:'object',actionId:'dining',autoTable:true,recipeId:recipe}));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.cookStage,'toFridge');
 assert.ok(enqueueAction(root.actionQueues,peer,{type:'object',actionId:'fridge'}));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.cookStage,'taking');
 assert.equal(getActor(root,peer).action,null);assert.equal(root.actionQueues.byResident[peer].length,1);
 // Remove the test's competing manual command after confirming reservation.
 root.actionQueues.byResident[peer]=[];
 tickIndependentSoloHousehold(root,5);assert.equal(a.action?.cookStage,'toPrep');
 independentPosition(root,id,furnitureActionApproach(root.world,'prep',a.action.prepInstanceId));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.cookStage,'preparing');
 tickIndependentSoloHousehold(root,8);assert.equal(a.action?.cookStage,'toStove');
 independentPosition(root,id,furnitureActionApproach(root.world,'cook',stove));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.cookStage,'cooking');
 tickIndependentSoloHousehold(root,kitchenRecipe(recipe).cookMinutes);
 assert.ok(a.skills.xpById.cooking>0);assert.equal(a.action?.cookStage,'toFridgeStore');
 assert.equal(root.kitchen.pantry.vegetables,stock);
 independentPosition(root,id,fridge);tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.cookStage,'storing');
 tickIndependentSoloHousehold(root,6);
 assert.equal(root.kitchen.pantry.vegetables,stock-2);
 assert.equal(preparedKitchenMeals(root.kitchen).find(x=>x.recipeId===recipe)?.portions,3);
 assert.equal(a.action?.diningStage,'toFridge');
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.diningStage,'taking');
 tickIndependentSoloHousehold(root,10);assert.equal(a.action?.diningStage,'toSeat');
 assert.equal(kitchenSummary(root.kitchen).prepared,3);
 independentPosition(root,id,diningSeatApproach(root.world,a.action.targetInstanceId,a.action.diningSeatInstanceId));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.portionTaken,true);
 assert.equal(kitchenSummary(root.kitchen).prepared,2);
 tickIndependentSoloHousehold(root,60);assert.equal(a.action,null);assert.equal(root.kitchen.dirtyDishes,1);
 tickIndependentSoloHousehold(root,1);assert.equal(root.kitchen.dirtyDishes,1);
 const sink=furnitureActionApproach(root.world,'wash','shop-sink-903');assert.ok(sink);
 independentPosition(root,id,sink);
 assert.ok(enqueueAction(root.actionQueues,id,{type:'object',actionId:'wash',targetInstanceId:'shop-sink-903'}));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.id,'wash');
 for(let i=0;i<60&&a.action;i++)tickIndependentSoloHousehold(root,1);
 assert.equal(a.action,null);assert.equal(root.kitchen.dirtyDishes,0);
 assert.equal(root.kitchen.pantry.vegetables,stock-2);
 assert.equal(kitchenSummary(root.kitchen).prepared,2);
 assert.equal(JSON.stringify(getActor(root,'resident_90')),remote);
 assert.equal(getActor(root,peer).minutes,root.minutes);
});
test('R4 one independent household clock settles paid orders and bills once for 1–4 residents',()=>{
 for(const n of [1,4]){
  const {source,ids}=independentSoloFixture(n);
  source.clock.minutes=7*1440-10;
  const root=createIndependentSoloHousehold(source),id=ids[0],remote=JSON.stringify(getActor(root,'resident_90'));
  const originalCredits=root.shop.credits,originalVeg=root.kitchen.pantry.vegetables;
  const commit=tx=>{assert.ok(tx.ok,tx.reason);for(const key of ['shop','financialHistory','kitchen','homeMarket'])if(tx[key])root[key]=tx[key];};
  const meal=proposeReadyMealPurchase(root,'ready.sunny-grains','phone',id);commit(meal);
  const pantry=proposePantryDelivery(root,'vegetables',id);commit(pantry);
  const offer=homeMarketListing().find(x=>x.price<=root.shop.credits);
  assert.ok(offer);const home=proposeHomeDelivery(root,offer.itemId,id);commit(home);
  assert.equal(root.financialHistory.entries.slice(-3).every(e=>e.actorId===id),true);
  const paid=root.shop.credits,history=JSON.stringify(root.financialHistory);
  assert.ok(paid<originalCredits);
  for(const absent of ['alex','mira','resident_90','resident_999']){
   const denied=recordFinanceChange(root,{...root.shop,credits:paid-1},{kind:'purchase',sourceId:'test-denial',actorId:absent,atGameMinute:root.minutes});
   assert.equal(denied.ok,false);
  }
  tickIndependentSoloHousehold(root,9);assert.equal(root.kitchen.deliveries.length,1);assert.equal(householdBillView(root).unpaidCount,0);
  root.paused=true;const paused=JSON.stringify(root);
  assert.equal(tickIndependentSoloHousehold(root,100),false);assert.equal(JSON.stringify(root),paused);root.paused=false;
  const due=Math.max(meal.dueAt,pantry.order.dueAt,home.order.dueAt,7*1440);
  for(let i=0;root.minutes<due&&i<200;i++)tickIndependentSoloHousehold(root,Math.min(1,due-root.minutes));
  assert.equal(root.minutes,due);assert.equal(root.kitchen.deliveries.length,0);assert.equal(root.kitchen.pantryDeliveries.length,0);assert.equal(root.homeMarket.orders.length,0);
  assert.equal(root.kitchen.pantry.vegetables,originalVeg+pantry.order.units);
  assert.equal(root.kitchen.prepared.find(x=>x.recipeId==='ready.sunny-grains')?.portions,1);
  assert.equal(root.world.furniture.instances.filter(x=>x.instanceId===home.order.instanceId&&x.location==='storage').length,1);
  assert.equal(root.shop.credits,paid);assert.equal(JSON.stringify(root.financialHistory),history);
  assert.equal(householdBillView(root).unpaidCount,1);assert.equal(root.householdBills.lastIssuedCycle,1);
  const payment=payHouseholdBill(root);assert.ok(payment.ok,payment.reason);Object.assign(root,{shop:payment.shop,financialHistory:payment.financialHistory,householdBills:payment.householdBills});
  assert.equal(root.shop.credits,paid-BILL_AMOUNT);assert.equal(householdBillView(root).unpaidCount,0);
  tickIndependentSoloHousehold(root,1);assert.equal(root.shop.credits,paid-BILL_AMOUNT);assert.equal(root.householdBills.lastIssuedCycle,1);
  assert.equal(root.kitchen.prepared.find(x=>x.recipeId==='ready.sunny-grains')?.portions,1);
  assert.equal(JSON.stringify(getActor(root,'resident_90')),remote);
  assert.ok(ids.every(who=>getActor(root,who).minutes===root.minutes));
 }
});


import {enableIndependentCareerRuntime} from '../src/resident-activity-runtime.js';
import {careerResidentIds,independentCareerScopeMatches,separateCareer} from '../src/career-state.js';
import {careerVacancies} from '../src/career-job-board.js';
import {residentWorkPhase,selectCareerWorkMode} from '../src/career-work.js';
test('R4 independent career scope retains four local and remote owners through genuine recruitment and native hire',()=>{
 const {source,ids}=independentSoloFixture(4),root=createIndependentSoloHousehold(source),remote='resident_90';
 assert.equal(enableIndependentCareerRuntime(root),true);
 assert.deepEqual(careerResidentIds(root.careerSystem),[...ids,remote]);
 assert.ok(independentCareerScopeMatches(root));
 assert.equal(careerVacancies(root,remote).length,0);
 assert.equal(submitCareerApplication(root,remote,'city-services').ok,false);
 assert.equal(submitCareerApplication(root,'alex','city-services').ok,false);
 for(const id of ids)assert.ok(submitCareerApplication(root,id,'city-services').ok);
 assert.equal(new Set(ids.map(id=>root.recruitmentSystem.byResident[id].id)).size,4);
 for(let i=0;i<180;i++)tickIndependentSoloHousehold(root,1);
 for(const id of ids){
  assert.equal(root.recruitmentSystem.byResident[id]?.phase,'offer_ready');
  assert.ok(finishRecruitmentApplication(root,id,'accept').ok);
  assert.ok(independentCareerScopeMatches(root));
 }
 assert.equal(new Set(ids.map(id=>root.careerSystem.byResident[id]?.employmentId)).size,4);
 assert.equal(root.careerSystem.byResident[remote],null);
 assert.equal(root.careerSystem.byResident.alex,undefined);
 assert.ok(ids.every(id=>root.recruitmentSystem.history[id].length===1));
 const departed=separateCareer(root.careerSystem,ids[3],'resigned',root.minutes);
 assert.ok(departed.ok,departed.reason);root.careerSystem=departed.careerSystem;
 assert.ok(independentCareerScopeMatches(root));
 assert.equal(root.careerSystem.endedContracts[ids[3]].length,1);
 assert.ok(ids.slice(0,3).every(id=>root.careerSystem.byResident[id]));
 assert.equal(root.careerSystem.byResident[ids[3]],null);
});
test('R4 headless former legacy and fourth CAS use one real shift, one salary and no remote work',()=>{
 // Two independently exercised layouts: a single former legacy identity,
 // then the fourth of four local CAS owners. The remote contract remains saved.
 for(const [n,legacy] of [[1,true],[4,false]]){
  const {source,ids}=independentSoloFixture(n,legacy),root=createIndependentSoloHousehold(source),id=ids.at(-1),remote='resident_90';
  assert.ok(enableIndependentCareerRuntime(root));
  root.careerSystem=hireCareer(root.careerSystem,id,'city-services',root.minutes);
  root.careerSystem=hireCareer(root.careerSystem,remote,'city-services',root.minutes);
  assert.ok(independentCareerScopeMatches(root));
  const remoteBytes=JSON.stringify([getActor(root,remote),root.careerSystem.byResident[remote]]),shift=nextCareerShift(root.calendar,root.careerSystem.byResident[id],root.minutes);
  assert.ok(shift);
  const a=getActor(root,id),balance=root.shop.credits;
  assert.equal(selectCareerWorkMode(root,remote,'effort').ok,false);
  for(let i=0;root.minutes<shift.start&&i<12000;i++)tickIndependentSoloHousehold(root,Math.min(1,shift.start-root.minutes));
  assert.equal(root.minutes,shift.start);assert.equal(residentWorkPhase(root,id),'working');
  const applied=root.careerSystem.byResident[id].currentShift.workNeeds.appliedThrough;
  const beforeEnergy=a.needs.energy;
  tickIndependentSoloHousehold(root,1);
  assert.equal(root.careerSystem.byResident[id].currentShift.workNeeds.appliedThrough,applied+1);
  assert.ok(a.needs.energy<=beforeEnergy);assert.equal(a.minutes,root.minutes);
  assert.ok(selectCareerWorkMode(root,id,'conserve').ok);
  root.paused=true;const paused=JSON.stringify(root);assert.equal(tickIndependentSoloHousehold(root,10),false);assert.equal(JSON.stringify(root),paused);root.paused=false;
  for(let i=0;root.minutes<shift.end&&i<720;i++)tickIndependentSoloHousehold(root,Math.min(1,shift.end-root.minutes));
  const contract=root.careerSystem.byResident[id],salary=Math.round((shift.end-shift.start)*shift.hourlyCredits/60);
  assert.equal(contract.lastShift?.outcome,'worked');assert.equal(contract.lastShift.salary,salary);
  assert.equal(root.shop.credits,balance+salary);
  assert.equal(root.financialHistory.entries.filter(e=>e.id==='salary:'+shift.id&&e.actorId===id).length,1);
  assert.equal(root.careerSystem.settlementIds.filter(x=>x===shift.id).length,1);
  tickIndependentSoloHousehold(root,1);assert.equal(residentWorkPhase(root,id),null);
  tickIndependentSoloHousehold(root,1);assert.equal(root.shop.credits,balance+salary);
  assert.equal(JSON.stringify([getActor(root,remote),root.careerSystem.byResident[remote]]),remoteBytes);
  assert.ok(!Object.hasOwn(root,'otherSim')&&!Object.hasOwn(root,'needs'));
 }
});
test('R4 independent career binding refuses nonempty unmatched history and unbranded clones',()=>{
 const {source}=independentSoloFixture(1),root=createIndependentSoloHousehold(source);
 root.careerSystem.portableLeave.alex=2;const before=JSON.stringify(root);
 assert.throws(()=>enableIndependentCareerRuntime(root),/Untransferred career owner/);
 assert.equal(JSON.stringify(root),before);
 assert.throws(()=>enableIndependentCareerRuntime(clone(root)),/Expected independent career/);
});


import {setIndependentCareAutonomy,explainAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
import {enableIndependentAddressedSocial,addressedSocialPeers,cancelAddressedSocial,queueAddressedConversation} from '../src/resident-social-runtime.js';
test('R4 independent native care autonomy: one to four local actors, urgent care and manual FIFO priority',()=>{
 for(const n of [1,4]){
  const {source,ids}=independentSoloFixture(n),root=createIndependentSoloHousehold(source),id=ids.at(-1),a=getActor(root,id),remote=JSON.stringify(getActor(root,'resident_90'));
  for(const who of ids){const actor=getActor(root,who);Object.assign(actor.needs,{hunger:95,energy:95,hygiene:95,fun:95,social:95,bladder:95});actor.autonomy.nextAt=root.minutes+1000;}
  a.autonomy.nextAt=0;a.needs.hygiene=8;a.mind.wish=null;
  independentPosition(root,id,furnitureActionApproach(root.world,'shower'));
  assert.ok(setIndependentCareAutonomy(root,true));
  assert.equal(explainAdditionalResidentAutonomy(root,id).selected,'shower');
  tickIndependentSoloHousehold(root,1);assert.equal(a.action?.id,'shower');assert.equal(a.action?.automatic,true);
  for(let i=0;i<100&&a.action;i++)tickIndependentSoloHousehold(root,1);
  assert.ok(a.needs.hygiene>40);
  assert.ok(ids.filter(who=>who!==id).every(who=>!getActor(root,who).action));
  a.action=null;a.autonomy.nextAt=0;a.needs.hygiene=5;
  assert.ok(enqueueAction(root.actionQueues,id,{type:'object',actionId:'toilet'}));
  tickIndependentSoloHousehold(root,1);assert.equal(a.action?.id,'toilet');assert.equal(a.action?.automatic,false);
  assert.ok(setIndependentCareAutonomy(root,false));
  assert.equal(JSON.stringify(getActor(root,'resident_90')),remote);
 }
});
test('R4 independent LP09 uses real prepared food rather than a snack for urgent hunger',()=>{
 const {source,ids}=independentFoodFixture(1),root=createIndependentSoloHousehold(source),id=ids[0],a=getActor(root,id);
 root.kitchen.prepared=[{recipeId:'cook.soup',portions:3}];
 Object.assign(a.needs,{hunger:18,energy:95,hygiene:95,fun:95,social:95,bladder:95});
 a.mind.wish=null;a.autonomy.nextAt=0;
 independentPosition(root,id,furnitureActionApproach(root.world,'fridge'));
 assert.ok(setIndependentCareAutonomy(root,true));tickIndependentSoloHousehold(root,.1);
 assert.equal(a.action?.id,'dining');assert.equal(a.action?.automatic,true);assert.equal(kitchenSummary(root.kitchen).prepared,3);
 tickIndependentSoloHousehold(root,.1);tickIndependentSoloHousehold(root,10);
 assert.equal(a.action?.diningStage,'toSeat');
 independentPosition(root,id,diningSeatApproach(root.world,a.action.targetInstanceId,a.action.diningSeatInstanceId));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.portionTaken,true);assert.equal(kitchenSummary(root.kitchen).prepared,2);
 tickIndependentSoloHousehold(root,31);
 assert.equal(root.kitchen.dirtyDishes,1);assert.equal(kitchenSummary(root.kitchen).prepared,2);
});
test('R4 independent addressed talk: physical admission, local identities, one pair receipt and no remote side effects',()=>{
 const {source,ids}=independentSoloFixture(4),root=createIndependentSoloHousehold(source),[id,peer]=ids;
 for(const who of [...ids,'resident_90'])assert.ok(registerPerson(root.socialGraph,who));
 assert.ok(markAcquainted(root.socialGraph,id,peer,root.minutes));
 assert.ok(observePairViews(root.socialGraph,id,peer,{[id]:{trust:80,friendship:70,tension:0},[peer]:{trust:80,friendship:70,tension:0}}));
 assert.ok(enableIndependentAddressedSocial(root));
 assert.deepEqual(addressedSocialPeers(root,id).map(p=>p.id),ids.slice(1));
 assert.equal(queueAddressedSocial(root,id,'resident_90','talk'),null);
 assert.equal(queueAddressedSocial(root,id,'alex','talk'),null);
 assert.equal(queueAddressedConversation(root,id,peer,'sports'),null);
 const a=getActor(root,id),b=getActor(root,peer),origin={...a.position};
 const goal=[1,-1,1.2,-1.2].flatMap(d=>[{x:origin.x+d,z:origin.z},{x:origin.x,z:origin.z+d}]).find(p=>isWalkable(p.x,p.z,root.world)&&isClearLine(origin,p,root.world)&&residentCollisionFree(root,peer,p));
 assert.ok(goal);b.position={...goal};
 Object.assign(a.needs,{social:45,energy:90,hunger:90,hygiene:90,bladder:90,fun:90});Object.assign(b.needs,a.needs);
 const remote=JSON.stringify(getActor(root,'resident_90')),seq=root.socialGraph.nextSeq;
 assert.ok(queueAddressedSocial(root,id,peer,'talk'));
 assert.equal(root.socialGraph.nextSeq,seq);
 tickIndependentSoloHousehold(root,1);assert.equal(root.additionalSocial?.phase,'using');assert.equal(root.socialGraph.nextSeq,seq);
 root.paused=true;const snapshot=JSON.stringify(root);assert.equal(tickIndependentSoloHousehold(root,10),false);assert.equal(JSON.stringify(root),snapshot);root.paused=false;
 for(let i=0;i<25&&root.additionalSocial;i++)tickIndependentSoloHousehold(root,1);
 assert.equal(root.additionalSocial,null);assert.equal(root.socialGraph.nextSeq,seq+1);
 assert.equal(getPair(root.socialGraph,id,peer).events.filter(e=>e.seq===seq&&e.type==='talk'&&e.actorId===id&&e.targetId===peer).length,1);
 assert.ok(a.needs.social>45&&b.needs.social>45);
 tickIndependentSoloHousehold(root,1);assert.equal(root.socialGraph.nextSeq,seq+1);
 assert.equal(JSON.stringify(getActor(root,'resident_90')),remote);
 assert.ok(queueAddressedSocial(root,id,peer,'talk'));tickIndependentSoloHousehold(root,1);
 assert.ok(cancelAddressedSocial(root,id));tickIndependentSoloHousehold(root,25);assert.equal(root.socialGraph.nextSeq,seq+1);
});
test('R4 independent addressed social accepts former legacy identities without root alias and refuses forged session',()=>{
 const {source,ids}=independentSoloFixture(2,true),root=createIndependentSoloHousehold(source),[id,peer]=ids;
 for(const who of ids)assert.ok(registerPerson(root.socialGraph,who));
 assert.ok(enableIndependentAddressedSocial(root));assert.equal(id,'mira');
 assert.equal(addressedSocialPeers(root,id)[0].id,peer);
 assert.equal(queueAddressedSocial(root,id,peer,'romance.kiss'),null);
 assert.equal(queueAddressedSocial(root,id,'alex','talk'),null);
 const forged={schema:1,seq:1,initiator:id,partner:peer,actionId:'talk',phase:'using',elapsed:0,createdAt:root.minutes};
 root.additionalSocial=forged;const before=JSON.stringify(root);
 assert.throws(()=>tickIndependentSoloHousehold(root,1),/Unsupported independent/);assert.equal(JSON.stringify(root),before);
});

import {residentMembership,residentVisualOwner,residentCasSceneIds,residentCasAppearance,snapshotIndependentHousehold} from '../src/resident-registry.js';
import {enableIndependentIntegratedRuntime} from '../src/resident-activity-runtime.js';
import {queueAddressedShared} from '../src/resident-social-runtime.js';
import {residentScenePose} from '../src/resident-hud.js';
import {inventoryFor,projectGiftTransfer} from '../src/gifts-leisure.js';
import {readingHouseholdActors} from '../src/reading-journey.js';
import {residentHistoryIds} from '../src/resident-history-ids.js';
test('R4 integrated owner adapters use actual membership, visual IDs and history instead of root actor or list slot',()=>{
 const {source,ids}=independentSoloFixture(4,true),root=createIndependentSoloHousehold(source),remote='resident_90';
 assert.deepEqual(residentMembership(root).getDwellingResidents('dwelling_1'),ids);
 assert.deepEqual(readingHouseholdActors(root).map(([id])=>id),ids);
 assert.deepEqual(residentCasSceneIds(root),ids.slice(1));
 assert.equal(residentVisualOwner(root,'alex'),null);
 assert.deepEqual(residentVisualOwner(root,'mira'),{kind:'legacy',assetId:'mira'});
 assert.deepEqual(residentCasAppearance(root,ids[1]),source.people[ids[1]].visual.appearance);
 assert.deepEqual(residentScenePose(root,'mira'),getActor(root,'mira').position);
 assert.equal(residentScenePose(root,remote),null);
 assert.ok(residentHistoryIds(root).includes(remote)&&!residentHistoryIds(root).includes('alex'));
 root.inventory={[ids[0]]:[{id:'m1',type:'book'}]};
 assert.equal(inventoryFor(root,ids[0]).length,1);
 assert.equal(projectGiftTransfer(root,ids[0],remote,'m1'),null);
 const transfer=projectGiftTransfer(root,ids[0],ids[1],'m1');
 assert.equal(transfer[ids[0]].length,0);assert.equal(transfer[ids[1]][0].id,'m1');
 const checkpoint=snapshotIndependentHousehold(root);
 assert.deepEqual(checkpoint.people[remote].actor,source.people[remote].actor);
 assert.deepEqual(checkpoint.linksByResident,source.linksByResident);
 assert.equal(checkpoint.runtimeClockByResident[remote].minutes,root.minutes);
 assert.throws(()=>loadHousehold(clone(checkpoint)),/Unsupported detached/);
});
test('R4 integrated native phone call advances once, preserves historical owners and freezes remote actor',()=>{
 const {source,ids}=independentSoloFixture(2,true),root=createIndependentSoloHousehold(source),[id,peer]=ids;
 for(const who of ids)assert.ok(registerPerson(root.socialGraph,who));
 assert.ok(markAcquainted(root.socialGraph,id,peer,root.minutes));
 assert.ok(enableIndependentIntegratedRuntime(root));
 const remote=JSON.stringify(getActor(root,'resident_90')),before=root.socialGraph.nextSeq;
 assert.ok(startPhoneCall(root,id,peer).ok);
 assert.equal(startPhoneCall(root,id,'resident_90').ok,false);
 for(let i=0;i<8;i++)tickIndependentSoloHousehold(root,1);
 assert.equal(root.phoneCalls.active,null);assert.equal(root.phoneCalls.receipts.length,1);
 assert.equal(root.socialGraph.nextSeq,before+1);
 assert.equal(getPair(root.socialGraph,id,peer).events.filter(x=>x.type==='phone.call').length,1);
 tickIndependentSoloHousehold(root,1);
 assert.equal(root.socialGraph.nextSeq,before+1);assert.equal(JSON.stringify(getActor(root,'resident_90')),remote);
 const snap=snapshotIndependentHousehold(root);
 assert.equal(snap.shared.phoneCalls.receipts[0].from,id);
 assert.equal(snap.runtimeClockByResident[id].minutes,root.minutes);
 assert.ok(snap.runtimeClockByResident.resident_90.minutes<root.minutes);
});

import {prepareIndependentMigration,commitIndependentMigrationStage,readIndependentMigrationStage,prepareIndependentRuntimeFromV1} from '../src/independent-migration-stage.js';
test('R4 migration stage uses a genuine v1 save, preserves original bytes and refuses stale/corrupt or occupied storage',()=>{
 const [root]=fixture(),raw=JSON.stringify(root),proposal=prepareIndependentMigration(raw);
 assert.ok(proposal.ok,proposal.reason);
 const data=new Map([['v1',raw]]);let writes=0,quota=false;
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{writes++;if(quota){const e=new Error('quota');e.name='QuotaExceededError';throw e;}data.set(k,v);}};
 assert.equal(commitIndependentMigrationStage(storage,'v1','v1',proposal).ok,false);
 assert.equal(writes,0);
 quota=true;assert.equal(commitIndependentMigrationStage(storage,'v1','stage',proposal).reason,'quota');assert.equal(data.get('v1'),raw);
 quota=false;assert.ok(commitIndependentMigrationStage(storage,'v1','stage',proposal).ok);
 assert.equal(data.get('v1'),raw);const valid=readIndependentMigrationStage(storage,'v1','stage');assert.ok(valid.ok,valid.reason);
 assert.deepEqual(reassembleLoadedV1Household(valid.layout),loadHousehold(JSON.parse(raw)));
 const before=writes;assert.ok(commitIndependentMigrationStage(storage,'v1','stage',proposal).ok);assert.equal(writes,before);
 const changed=clone(root);changed.shop.credits++;data.set('v1',JSON.stringify(changed));
 assert.equal(commitIndependentMigrationStage(storage,'v1','stage',proposal).reason,'stale-source');
 assert.equal(readIndependentMigrationStage(storage,'v1','stage').ok,false);
 assert.equal(writes,before);
 data.set('v1',raw);const bad=JSON.parse(data.get('stage'));bad.layout.shared.shop.credits++;
 data.set('stage',JSON.stringify(bad));
 assert.equal(readIndependentMigrationStage(storage,'v1','stage').ok,false);
 assert.equal(commitIndependentMigrationStage(storage,'v1','stage',proposal).reason,'stage-occupied');
 assert.equal(data.get('v1'),raw);assert.equal(writes,before);
});
test('R4 native v1 migration candidate retains real resident identity and refuses to discard pending work',()=>{
 const [r,id]=fixture();setHouseholdAutonomy(r,false);const raw=JSON.stringify(r);
 const candidate=prepareIndependentRuntimeFromV1(raw);assert.ok(candidate.ok,candidate.reason);
 assert.deepEqual(activeResidenceIds(candidate.root),['alex','mira',id]);
 assert.equal(candidate.root.shop.credits,r.shop.credits);
 assert.equal(getActor(candidate.root,id).needs.hunger,getActor(r,id).needs.hunger);
 assert.ok(!Object.hasOwn(candidate.root,'otherSim')&&!Object.hasOwn(candidate.root,'needs'));
 assert.ok(enqueueAction(r.actionQueues,id,{type:'move',x:15,z:8}));
 const busy=JSON.stringify(r);assert.equal(prepareIndependentRuntimeFromV1(busy).ok,false);
 assert.equal(JSON.stringify(r),busy);
});


test('R4 detached clock ownership preserves inactive clocks through a quiescent runtime checkpoint',()=>{
 const {source,ids}=independentSoloFixture(2),remote='resident_90';
 source.runtimeClockByResident=Object.fromEntries(Object.keys(source.people).map(id=>[id,{...source.clock}]));
 source.runtimeClockByResident[remote].minutes=Math.max(0,source.clock.minutes-10);
 source.runtimeClockByResident[remote].paused=true;
 const root=createIndependentSoloHousehold(source),before=JSON.stringify(getActor(root,remote));
 assert.equal(getActor(root,remote).minutes,source.runtimeClockByResident[remote].minutes);
 tickIndependentSoloHousehold(root,1);
 assert.equal(JSON.stringify(getActor(root,remote)),before);
 const checkpoint=snapshotIndependentHousehold(root);
 const resumed=createIndependentSoloHousehold(checkpoint);
 assert.equal(JSON.stringify(getActor(resumed,remote)),before);
 assert.equal(getActor(resumed,ids[0]).minutes,root.minutes);
 const bad=clone(checkpoint);bad.runtimeClockByResident[remote].minutes=-1;
 assert.throws(()=>createIndependentSoloHousehold(bad),/invalid independent personal clock/);
});

// Live migration is a distinct, explicit gate; the earlier quiescent API
// still refuses pending work. Both consume an actual native v1 save.
import {prepareIndependentLiveRuntimeFromV1} from '../src/independent-migration-stage.js';
test('R4 live migration preserves active native movement, queued and blocked intents, and the original bytes',()=>{
 const [r,id]=fixture();setHouseholdAutonomy(r,false);r.paused=false;
 const a=getActor(r,id),start={...a.position};
 const goal=[.4,-.4,.8,-.8,1,-1].flatMap(d=>[{x:start.x+d,z:start.z},{x:start.x,z:start.z+d}]).find(p=>
   isWalkable(p.x,p.z,r.world)&&isClearLine(start,p,r.world)&&findPath(start,p,r.world)&&residentCollisionFree(r,id,p));
 assert.ok(goal);
 assert.ok(enqueueAction(r.actionQueues,id,{type:'move',...goal}));
 tickHousehold(r,.1);assert.equal(a.action?.id,'move');
 assert.ok(enqueueAction(r.actionQueues,id,{type:'move',...goal}));
 assert.ok(enqueueAction(r.actionQueues,'mira',{type:'move',...goal}));
 const head=r.actionQueues.byResident.mira[0];assert.ok(parkQueuedHead(r.actionQueues,'mira',head.seq,'unreachable-route',r.minutes));
 const normalized=loadHousehold(clone(r)),raw=JSON.stringify(normalized);
 assert.equal(prepareIndependentRuntimeFromV1(raw).ok,false);
 const migrated=prepareIndependentLiveRuntimeFromV1(raw);assert.ok(migrated.ok,migrated.reason);
 assert.deepEqual(migrated.root.actionQueues,normalized.actionQueues);
 assert.deepEqual(getActor(migrated.root,id).action,getActor(normalized,id).action);
 assert.deepEqual(getActor(migrated.root,id).position,getActor(normalized,id).position);
 assert.equal(migrated.root.shop.credits,normalized.shop.credits);
 const startMinutes=migrated.root.minutes;
 for(let i=0;i<60&&(getActor(migrated.root,id).action||migrated.root.actionQueues.byResident[id].length);i++)tickIndependentSoloHousehold(migrated.root,1);
 assert.ok(migrated.root.minutes>startMinutes);
 assert.equal(getActor(migrated.root,id).action,null);
 assert.equal(migrated.root.actionQueues.byResident[id].length,0);
 assert.deepEqual(migrated.root.actionQueues.blockedByResident.mira,normalized.actionQueues.blockedByResident.mira);
 assert.equal(JSON.stringify(normalized),raw);
});
test('R4 live migration resumes an actual native phone call once with no replay on admission',()=>{
 const [r,id]=fixture();setHouseholdAutonomy(r,false);r.paused=false;
 assert.ok(startPhoneCall(r,id,'alex').ok);
 tickHousehold(r,2);assert.ok(r.phoneCalls.active);
 const saved=loadHousehold(clone(r)),raw=JSON.stringify(saved),seq=saved.socialGraph.nextSeq,call=saved.phoneCalls.active.id;
 const migrated=prepareIndependentLiveRuntimeFromV1(raw);assert.ok(migrated.ok,migrated.reason);
 assert.deepEqual(migrated.root.phoneCalls,saved.phoneCalls);
 assert.equal(migrated.root.socialGraph.nextSeq,seq);
 for(let i=0;i<10;i++)tickIndependentSoloHousehold(migrated.root,1);
 assert.equal(migrated.root.phoneCalls.active,null);
 assert.equal(migrated.root.phoneCalls.receipts.filter(row=>row.id===call).length,1);
 assert.equal(migrated.root.socialGraph.nextSeq,seq+1);
 assert.equal(JSON.stringify(saved),raw);
});
test('R4 live migration rejects damaged FIFO and unsupported active actions instead of dropping intent',()=>{
 const [r,id]=fixture();setHouseholdAutonomy(r,false);r.paused=false;
 assert.ok(enqueueAction(r.actionQueues,id,{type:'move',x:15,z:8}));
 const broken=clone(r);broken.actionQueues.byResident[id][0].x=10000;
 const raw=JSON.stringify(broken);
 assert.equal(prepareIndependentLiveRuntimeFromV1(raw).ok,false);
 assert.equal(JSON.stringify(broken),raw);
 const busy=clone(r);busy.action={id:'shower',phase:'walking',elapsed:0,automatic:false,targetInstanceId:'home-shower-1'};
 const input=JSON.stringify(busy);assert.equal(prepareIndependentLiveRuntimeFromV1(input).ok,false);
 assert.equal(JSON.stringify(busy),input);
});

test('R4 live migration restores actual addressed rendezvous progress and credits only one completed pair event',()=>{
 const [r,id]=fixture();setHouseholdAutonomy(r,false);r.paused=false;
 let spot=null;
 for(let z=6;z<=12&&!spot;z++)for(let x=14;x<=20&&!spot;x++){
  const p={x,z},q={x:x+1,z};
  if(isWalkable(p.x,p.z,r.world)&&isWalkable(q.x,q.z,r.world)&&isClearLine(p,q,r.world)&&findPath(p,q,r.world)&&[p,q].every(v=>Math.hypot(v.x-r.otherSim.position.x,v.z-r.otherSim.position.z)>1.2))spot=[p,q];
 }
 assert.ok(spot);r.position=spot[0];getActor(r,id).position=spot[1];
 assert.ok(markAcquainted(r.socialGraph,id,'alex',r.minutes));
 assert.ok(queueAddressedSocial(r,id,'alex','talk'));tickHousehold(r,.1);
 assert.equal(r.additionalSocial?.phase,'using');tickHousehold(r,2);
 const saved=loadHousehold(clone(r)),raw=JSON.stringify(saved),seq=saved.socialGraph.nextSeq;
 assert.ok(saved.additionalSocial?.elapsed>0);
 const migrated=prepareIndependentLiveRuntimeFromV1(raw);assert.ok(migrated.ok,migrated.reason);
 assert.deepEqual(migrated.root.additionalSocial,saved.additionalSocial);
 assert.equal(migrated.root.socialGraph.nextSeq,seq);
 for(let i=0;i<30&&migrated.root.additionalSocial;i++)tickIndependentSoloHousehold(migrated.root,1);
 assert.equal(migrated.root.additionalSocial,null);
 assert.equal(migrated.root.socialGraph.nextSeq,seq+1);
 assert.equal(getPair(migrated.root.socialGraph,id,'alex').events.filter(e=>e.seq===seq&&e.type==='talk').length,1);
 tickIndependentSoloHousehold(migrated.root,1);
 assert.equal(migrated.root.socialGraph.nextSeq,seq+1);
 assert.equal(JSON.stringify(saved),raw);
});
test('R4 live migration resumes a native CAS shower without resetting elapsed care',()=>{
 const [r,id]=fixture();setHouseholdAutonomy(r,false);r.paused=false;
 const a=getActor(r,id),point=furnitureActionApproach(r.world,'shower');
 assert.ok(point);assert.ok(residentCollisionFree(r,id,point));a.position={...point};a.needs.hygiene=20;
 assert.ok(enqueueAction(r.actionQueues,id,{type:'object',actionId:'shower'}));
 tickHousehold(r,.1);assert.equal(a.action?.id,'shower');
 for(let i=0;i<5&&a.action?.phase!=='using';i++)tickHousehold(r,.5);
 assert.equal(a.action?.phase,'using');tickHousehold(r,2);
 const saved=loadHousehold(clone(r)),raw=JSON.stringify(saved);
 assert.ok(getActor(saved,id).action?.elapsed>0);
 const migrated=prepareIndependentLiveRuntimeFromV1(raw);assert.ok(migrated.ok,migrated.reason);
 assert.deepEqual(getActor(migrated.root,id).action,getActor(saved,id).action);
 assert.equal(getActor(migrated.root,id).needs.hygiene,getActor(saved,id).needs.hygiene);
 for(let i=0;i<100&&getActor(migrated.root,id).action;i++)tickIndependentSoloHousehold(migrated.root,1);
 assert.equal(getActor(migrated.root,id).action,null);
 assert.ok(getActor(migrated.root,id).needs.hygiene>40);
 assert.equal(JSON.stringify(saved),raw);
});

import {restoreLifeAspirations,chooseAspiration} from '../src/life-aspirations.js';
import {restoreLifeBiography,recordBiographyCareer,biographyRows} from '../src/life-biography.js';
import {restoreRecurringTasks,syncRecurringTasks} from '../src/recurring-tasks.js';
import {restoreInventory} from '../src/gifts-leisure.js';
import {restoreArtMarket} from '../src/art-market.js';
import {selectResident} from '../src/household.js';
import {restoreGardenRoutineForHousehold} from '../src/garden-autonomy.js';
import {restorePoolRoutineForHousehold} from '../src/pool-autonomy.js';
function actualRemoteOwnerFixture(){
 const [initial,id]=fixture();setHouseholdAutonomy(initial,false);
 assert.ok(chooseAspiration(initial,'mira','career'));
 initial.careerSystem=hireCareer(initial.careerSystem,'mira','city-services',initial.minutes);
 assert.ok(recordBiographyCareer(initial,'mira','hire'));
 const r=loadHousehold(clone(initial)),layout=detachLoadedV1Household(r);
 // This is a genuine set of admitted identities and actor records, but a
 // structural residence transfer fixture, not the future lifecycle command.
 layout.linksByResident.alex.dwellingId='dwelling_remote';
 layout.linksByResident.mira.dwellingId='dwelling_remote';
 layout.activeDwellingId=layout.linksByResident[id].dwellingId;
 layout.selectedId=id;layout.shared.actionQueues=newActionQueues([id]);
 layout.runtimeClockByResident=Object.fromEntries(Object.keys(layout.people).map(who=>[who,{...layout.clock}]));
 return {r,id,layout,root:createIndependentSoloHousehold(layout)};
}
test('R4 independent population directory reads real admitted, remote, created and graph-only identities without legacy slot synthesis',()=>{
 const {r,id,layout}=actualRemoteOwnerFixture();
 const created=runCommand(r,{type:'create',draft:finalDraft('Вне дома')});
 const draftId=created.id;
 layout.shared.characterLibrary=clone(created.root.characterLibrary);
 layout.nextResidentSerial=layout.shared.characterLibrary.nextResidentSerial;
 const root=createIndependentSoloHousehold(layout);
 assert.ok(registerPerson(root.socialGraph,'historical_person'));
 const before=JSON.stringify(root),dir=createPopulationDirectory(root);
 assert.deepEqual(dir.getDwellingResidents(root.activeDwellingId),[id]);
 assert.equal(dir.get('alex').status,'neighbor');assert.equal(dir.get('mira').status,'neighbor');
 assert.equal(dir.get(id).status,'resident');assert.equal(dir.get(draftId).status,'unassigned');
 assert.equal(dir.get('historical_person'),null);assert.ok(dir.referenceOnlyIds.includes('historical_person'));
 assert.equal(selectResident(root,'alex'),false);assert.equal(root.selectedSim,id);
 assert.equal(JSON.stringify(root),before);
 // The absent legacy IDs are not synthesized in a truly one-person layout.
 const single=clone(layout);
 for(const who of ['alex','mira']){delete single.people[who];delete single.linksByResident[who];delete single.runtimeClockByResident[who];}
 single.kinship=[];delete single.shared.dormantKinship;
 const alone=createIndependentSoloHousehold(single),index=createPopulationDirectory(alone);
 assert.equal(index.get('alex'),null);assert.equal(index.get('mira'),null);
 assert.deepEqual(index.getDwellingResidents(alone.activeDwellingId),[id]);
});
test('R4 independent owner restore retains remote biography, aspiration and calendar proof rows across local midnight',()=>{
 const {r,id,root}=actualRemoteOwnerFixture(),remote='mira';
 const asp=clone(r.lifeAspirations),bio=clone(r.lifeBiography),tasks=clone(r.recurringTasks);
 restoreLifeAspirations(root,asp);restoreLifeBiography(root,bio);restoreRecurringTasks(root,tasks);
 assert.deepEqual(root.lifeAspirations.byResident[remote],asp.byResident[remote]);
 assert.deepEqual(root.lifeBiography.byResident[remote],bio.byResident[remote]);
 assert.deepEqual(root.recurringTasks.byResident[remote],tasks.byResident[remote]);
 assert.deepEqual(biographyRows(root,remote),[]);
 assert.equal(chooseAspiration(root,remote,'wealth'),false);
 const old=clone(root.recurringTasks.byResident[remote]);
 const next=Math.floor(root.minutes/1440)*1440+1441;root.minutes=next;
 syncRecurringTasks(root,next);
 assert.deepEqual(root.recurringTasks.byResident[remote],old);
 assert.notEqual(root.recurringTasks.byResident[id].day.key,tasks.byResident[id].day.key);
 restoreRecurringTasks(root,clone(root.recurringTasks));
 assert.deepEqual(root.recurringTasks.byResident[remote],old);
});
test('R4 native scoped inventory and art market restore never create absent original owners or accept remote actions',()=>{
 const {root,id}=actualRemoteOwnerFixture();
 assert.deepEqual(restoreInventory({[id]:[{id:'m1',type:'book'}]},[],[id]),{[id]:[{id:'m1',type:'book'}]});
 assert.deepEqual(restoreInventory(undefined,[],[id]),{});
 assert.deepEqual(restoreInventory({alex:[{id:'m1',type:'book'}],[id]:[{id:'a1',type:'sketch'}]},[],[id]),{[id]:[{id:'a1',type:'sketch'}]});
 assert.ok(enableArtMarketPilot(root));
 assert.deepEqual(Object.keys(root.artMarket.byResident),[id]);
 assert.deepEqual(restoreArtMarket(root.artMarket,root.minutes,['alex','mira',id]),root.artMarket);
 assert.equal(restoreArtMarket(root.artMarket,root.minutes,['mira']),null);
 assert.equal(artAdmissionQuote(root,'mira','commission','painting.hills').ok,false);
 assert.equal(artAdmissionQuote(root,id,'commission','painting.hills').ok,true);
});
test('R4 inactive garden and pool routine counters survive local day rollover without authorizing remote actions',()=>{
 const {root,id}=actualRemoteOwnerFixture(),remote='mira',at=root.minutes;
 root.gardenRoutine.byResident[remote]={lastSlot:Math.floor(at/180),nextAt:at+10,lastAutoAt:at,count:1};
 root.poolAutoRoutine.byResident[remote]={lastSlot:Math.floor(at/180),lastStart:at,count:1};
 const garden=clone(root.gardenRoutine.byResident[remote]),pool=clone(root.poolAutoRoutine.byResident[remote]);
 root.minutes=Math.floor(at/1440)*1440+1441;
 root.gardenRoutine=restoreGardenRoutineForHousehold(root,root.gardenRoutine);
 root.poolAutoRoutine=restorePoolRoutineForHousehold(root,root.poolAutoRoutine);
 assert.deepEqual(root.gardenRoutine.byResident[remote],garden);
 assert.deepEqual(root.poolAutoRoutine.byResident[remote],pool);
 assert.equal(root.gardenRoutine.byResident[id].count,0);
 assert.equal(root.poolAutoRoutine.byResident[id].count,0);
 assert.equal(autonomousGardenQuota(root,remote),false);
 assert.equal(considerAutonomousPool(root,remote),null);
});


import {prepareIndependentCheckpointMigration,prepareIndependentCheckpointWrite,commitIndependentCheckpoint,readIndependentCheckpoint,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {setIndependentHouseholdControls,validateIndependentCheckpointActions} from '../src/resident-activity-runtime.js';
import {advanceHouseholdRuntime} from '../src/household.js';
function canonicalCheckpointFixture(){
 const [initial,id]=fixture();setHouseholdAutonomy(initial,false);
 const normalized=loadHousehold(clone(initial)),raw=JSON.stringify(normalized);
 const prepared=prepareIndependentCheckpointMigration(raw);
 assert.ok(prepared.ok,prepared.reason);
 return {raw,id,...prepared};
}
test('R4 independent native checkpoint writes exact candidate separately, restores active FIFO and rejects stale source, runtime and quota',()=>{
 const {raw,id,root,proposal}=canonicalCheckpointFixture();
 const data=new Map([['v1',raw]]);let writes=0,quota=false;
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{writes++;if(quota){const e=new Error('quota');e.name='QuotaExceededError';throw e;}data.set(k,v);}};
 assert.equal(readIndependentCheckpoint(storage,'v1','candidate',raw).status,'missing');
 assert.equal(commitIndependentCheckpoint(storage,'v1','v1',raw,null,proposal).ok,false);
 assert.equal(writes,0);
 quota=true;assert.equal(commitIndependentCheckpoint(storage,'v1','candidate',raw,null,proposal).reason,'quota');
 assert.equal(data.get('v1'),raw);assert.equal(data.has('candidate'),false);
 quota=false;assert.ok(commitIndependentCheckpoint(storage,'v1','candidate',raw,null,proposal).ok);
 assert.equal(data.get('v1'),raw);
 const first=data.get('candidate'),loaded=readIndependentCheckpoint(storage,'v1','candidate',raw);
 assert.equal(loaded.status,'valid',loaded.reason);
 assert.deepEqual(snapshotIndependentHousehold(loaded.root),snapshotIndependentHousehold(root));
 const a=getActor(loaded.root,id),start={...a.position};
 const goal=[.4,-.4,.8,-.8,1,-1].flatMap(d=>[{x:start.x+d,z:start.z},{x:start.x,z:start.z+d}]).find(p=>isWalkable(p.x,p.z,loaded.root.world)&&findPath(start,p,loaded.root.world)&&residentCollisionFree(loaded.root,id,p));
 assert.ok(goal);
 assert.ok(enqueueAction(loaded.root.actionQueues,id,{type:'move',...goal}));
 advanceHouseholdRuntime(loaded.root,.1);assert.equal(a.action?.id,'move');
 assert.ok(enqueueAction(loaded.root.actionQueues,id,{type:'move',...goal}));
 assert.ok(setIndependentHouseholdControls(loaded.root,{paused:true,speed:3}));
 const next=prepareIndependentCheckpointWrite(loaded.root);assert.ok(next.ok,next.reason);
 assert.ok(setIndependentHouseholdControls(loaded.root,{paused:false}));
 assert.equal(commitIndependentCheckpoint(storage,'v1','candidate',raw,first,next).reason,'stale-runtime');
 assert.equal(data.get('candidate'),first);
 assert.ok(setIndependentHouseholdControls(loaded.root,{paused:true}));
 const ready=prepareIndependentCheckpointWrite(loaded.root);assert.ok(ready.ok,ready.reason);
 data.set('v1',raw+' ');assert.equal(commitIndependentCheckpoint(storage,'v1','candidate',raw,first,ready).reason,'stale-source');
 data.set('v1',raw);quota=true;assert.equal(commitIndependentCheckpoint(storage,'v1','candidate',raw,first,ready).reason,'quota');
 assert.equal(data.get('candidate'),first);quota=false;
 assert.ok(commitIndependentCheckpoint(storage,'v1','candidate',raw,first,ready).ok);
 const restored=readIndependentCheckpoint(storage,'v1','candidate',raw);
 assert.equal(restored.status,'valid',restored.reason);
 assert.deepEqual(snapshotIndependentHousehold(restored.root),snapshotIndependentHousehold(loaded.root));
 assert.equal(restored.root.paused,true);assert.equal(getActor(restored.root,id).speed,3);
 assert.deepEqual(getActor(restored.root,id).action,a.action);
 assert.deepEqual(restored.root.actionQueues,loaded.root.actionQueues);
 assert.deepEqual(advanceHouseholdRuntime(restored.root,10),[]);
 assert.ok(setIndependentHouseholdControls(restored.root,{paused:false}));
 for(let i=0;i<60&&(getActor(restored.root,id).action||restored.root.actionQueues.byResident[id].length);i++)advanceHouseholdRuntime(restored.root,1);
 assert.equal(getActor(restored.root,id).action,null);
 assert.equal(restored.root.actionQueues.byResident[id].length,0);
 assert.equal(data.get('v1'),raw);
});
test('R4 independent checkpoint locks corrupt native owner fields instead of granting defaults or resetting the source',()=>{
 const {raw,id,root,proposal}=canonicalCheckpointFixture();
 for(const corrupt of [
  x=>{x.layout.shared.shop.credits=-1;},
  x=>{x.layout.shared.actionQueues.nextSeq=0;},
  x=>{x.layout.people[id].actor.personality.traitIds=['forged'];},
  x=>{x.layout.people[id].actor.needs.hunger=101;},
  x=>{x.layout.people[id].actor.mind.memories.push({id:'invalid',at:1,fulfilled:true});},
  x=>{x.layout.shared.inventory.unknown=[{id:'m1',type:'book'}];},
  x=>{x.layout.runtimeClockByResident[id].minutes+=1;},
  x=>{x.layout.shared.unknownOwner={};},
  x=>{x.layout.people[id].actor.action={id:'paint',phase:'using'};}
 ]){
  const payload=JSON.parse(proposal.bytes);corrupt(payload);
  const bytes=JSON.stringify(payload);assert.equal(restoreIndependentCheckpointBytes(bytes).ok,false);
  const storage={getItem:k=>k==='v1'?raw:bytes,setItem:()=>assert.fail('read must not write')};
  assert.equal(readIndependentCheckpoint(storage,'v1','candidate',raw).status,'locked');
 }
 assert.ok(restoreIndependentCheckpointBytes(proposal.bytes).ok);
 const unbranded=restoreIndependentCheckpointBytes(proposal.bytes);assert.ok(unbranded.ok);
 const unbound=prepareIndependentCheckpointWrite(unbranded.root);assert.ok(unbound.ok,unbound.reason);
 assert.equal(commitIndependentCheckpoint({getItem:()=>null,setItem:()=>assert.fail('unbound write')},'v1','candidate',raw,null,unbound).ok,false);
 assert.equal(JSON.stringify(loadHousehold(JSON.parse(raw))),raw);
 assert.equal(root.shop.credits,JSON.parse(raw).shop.credits);
});
test('R4 common runtime step delivers native phone completion notification once and keeps old tick rejection intact',()=>{
 const {root,id}=canonicalCheckpointFixture();
 assert.ok(startPhoneCall(root,id,'alex').ok);
 const events=[];
 for(let i=0;i<10;i++)events.push(...advanceHouseholdRuntime(root,1));
 assert.equal(events.filter(x=>x.type==='phone-call').length,1);
 assert.equal(root.phoneCalls.receipts.length,1);
 assert.equal(advanceHouseholdRuntime(root,1).filter(x=>x.type==='phone-call').length,0);
 assert.throws(()=>tickHousehold(root,1),/Unsupported detached/);
});


test('R4 native checkpoint restores an actual manual addressed shared game without reissuing invitation or receipt',()=>{
 const {root,id}=canonicalCheckpointFixture(),peer='alex';
 const a=getActor(root,id),b=getActor(root,peer),origin={...a.position};
 const goal=[1,-1,1.2,-1.2].flatMap(d=>[{x:origin.x+d,z:origin.z},{x:origin.x,z:origin.z+d}]).find(p=>isWalkable(p.x,p.z,root.world)&&isClearLine(origin,p,root.world)&&residentCollisionFree(root,peer,p));
 assert.ok(goal);b.position={...goal};
 markAcquainted(root.socialGraph,id,peer,root.minutes);
 observePairViews(root.socialGraph,id,peer,{[id]:{trust:80,friendship:80,tension:0},[peer]:{trust:80,friendship:80,tension:0}});
 assert.ok(queueAddressedShared(root,id,peer,'leisure','games'));
 for(let i=0;i<5&&root.additionalSocial?.phase!=='using';i++)advanceHouseholdRuntime(root,1);
 assert.equal(root.additionalSocial?.phase,'using');
 const seq=root.socialGraph.nextSeq,proposal=prepareIndependentCheckpointWrite(root);
 assert.ok(proposal.ok,proposal.reason);
 const restored=restoreIndependentCheckpointBytes(proposal.bytes);assert.ok(restored.ok,restored.reason);
 assert.deepEqual(restored.root.additionalSocial,root.additionalSocial);
 assert.equal(restored.root.socialGraph.nextSeq,seq);
 for(let i=0;i<100&&restored.root.additionalSocial;i++)advanceHouseholdRuntime(restored.root,1);
 assert.equal(restored.root.additionalSocial,null);
 assert.equal(restored.root.socialGraph.nextSeq,seq+1);
 advanceHouseholdRuntime(restored.root,1);assert.equal(restored.root.socialGraph.nextSeq,seq+1);
});
test('R4 native checkpoint rejects an orphan paid painting row and never silently restarts a hobby',()=>{
 const {root,id}=canonicalCheckpointFixture();
 assert.ok(enableArtMarketPilot(root));
 const proposal=prepareIndependentCheckpointWrite(root);assert.ok(proposal.ok,proposal.reason);
 const bad=JSON.parse(proposal.bytes);
 bad.layout.shared.artMarket.byResident[id]={lastStartedAt:root.minutes,active:{sessionId:'painting:'+id+':1:480000',mode:'speculative',contentId:'painting.hills',startedAt:root.minutes},order:null};
 assert.equal(restoreIndependentCheckpointBytes(JSON.stringify(bad)).ok,false);
 const broken=JSON.parse(proposal.bytes);
 broken.layout.people[id].actor.activitySession={schema:1,sessionId:'orphan'};
 assert.equal(restoreIndependentCheckpointBytes(JSON.stringify(broken)).ok,false);
});


import {prepareIndependentResidenceCommand,commitIndependentResidenceCommand} from '../src/independent-migration-stage.js';
test('R4 actual independent original resident moves out and returns with same identity and life, no empty house or new actor',()=>{
 const {root,raw,proposal}=canonicalCheckpointFixture();
 const data=new Map([['v1',raw]]),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 assert.ok(commitIndependentCheckpoint(storage,'v1','candidate',raw,null,proposal).ok);
 const old=getActor(root,'alex'),needs=clone(old.needs),identity=clone(root.people.alex.identity);
 const before=snapshotIndependentHousehold(root);
 assert.equal(prepareIndependentResidenceCommand(root,{type:'move-out',id:'alex'}).reason,'confirmation-required');
 const out=prepareIndependentResidenceCommand(root,{type:'move-out',id:'alex',confirmed:true});
 assert.ok(out.ok,out.reason);
 assert.deepEqual(snapshotIndependentHousehold(root),before);
 const committed=commitIndependentResidenceCommand(root,out,storage,'v1','candidate');assert.ok(committed.ok,committed.reason);
 const next=committed.root;
 assert.equal(createPopulationDirectory(next).get('alex').status,'unhoused');
 assert.ok(!activeResidenceIds(next).includes('alex'));assert.deepEqual(getActor(next,'alex').needs,needs);
 assert.deepEqual(next.people.alex.identity,identity);
 assert.equal(data.get('v1'),raw);
 const frozen=JSON.stringify(getActor(next,'alex'));advanceHouseholdRuntime(next,1);
 assert.equal(JSON.stringify(getActor(next,'alex')),frozen);
 const ret=prepareIndependentResidenceCommand(next,{type:'readmit',id:'alex'});assert.ok(ret.ok,ret.reason);
 const result=commitIndependentResidenceCommand(next,ret,storage,'v1','candidate');assert.ok(result.ok,result.reason);
 assert.equal(createPopulationDirectory(result.root).get('alex').status,'resident');
 assert.deepEqual(result.root.people.alex.identity,identity);
 assert.deepEqual(getActor(result.root,'alex').needs,needs);
 assert.equal(getActor(result.root,'alex').minutes,result.root.minutes);
 assert.equal(result.root.shop.credits,root.shop.credits);assert.equal(data.get('v1'),raw);
 assert.equal(readIndependentCheckpoint(storage,'v1','candidate',raw).status,'valid');
});


test('R4 native checkpoint admits a real garden/bench or kitchen plan only with its current reservation',()=>{
 const {source,ids}=independentFoodFixture(1),root=createIndependentSoloHousehold(source),id=ids[0];
 for(const who of ids)registerPerson(root.socialGraph,who);
 assert.ok(enableIndependentIntegratedRuntime(root));
 const a=getActor(root,id),fridge=furnitureActionApproach(root.world,'fridge');
 independentPosition(root,id,fridge);
 assert.ok(enqueueAction(root.actionQueues,id,{type:'object',actionId:'cook',targetInstanceId:'shop-stove-902',recipeId:'cook.soup'}));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.cookStage,'toFridge');
 assert.ok(validateIndependentCheckpointActions(root));
 tickIndependentSoloHousehold(root,.1);assert.equal(a.action?.cookStage,'taking');
 assert.ok(validateIndependentCheckpointActions(root));
 const good=clone(a.action),stock=clone(root.kitchen);
 a.action.elapsed=6;assert.equal(validateIndependentCheckpointActions(root),false);
 a.action=good;a.action.prepInstanceId='missing-prep';assert.equal(validateIndependentCheckpointActions(root),false);
 assert.deepEqual(root.kitchen,stock);
});


import {residentSceneOccupants} from '../src/resident-hud.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {householdIdleEpisode,createHouseholdSpeedController} from '../src/sleep-acceleration.js';
test('R4 actual independent scene and speed ignore remote actors and retain the original resident identity',()=>{
 const {source,ids}=independentSoloFixture(2,true),root=createIndependentSoloHousehold(source),[id,peer]=ids;
 for(const who of ids)registerPerson(root.socialGraph,who);
 assert.ok(enableIndependentIntegratedRuntime(root));
 const speed=createHouseholdSpeedController(),remote=getActor(root,'resident_90');
 const initial=JSON.stringify(remote);
 assert.deepEqual(residentSceneOccupants(root).map(row=>row.id),ids);
 assert.equal(id,'mira');assert.equal(getActor(root,'alex'),null);
 getActor(root,id).action={id:'bed',phase:'using'};
 getActor(root,peer).action={id:'bed',phase:'using'};
 assert.equal(householdIdleEpisode(root),'sleep');assert.equal(speed.read(root),3);
 assert.equal(speed.toggle(root),1);assert.equal(root.speed,1);
 assert.equal(speed.toggle(root),3);
 assert.ok(ids.every(who=>getActor(root,who).speed===3));
 assert.equal(JSON.stringify(remote),initial);
 assert.ok(!residentSceneOccupants(root).some(row=>row.id==='alex'||row.id==='resident_90'));
});


import {createNeedTrendTracker} from '../src/need-trends.js';
test('R4 needs arrows follow each real active ID, not an original slot or a remote owner',()=>{
 const {source,ids}=independentSoloFixture(2,true),root=createIndependentSoloHousehold(source),[id,peer]=ids;
 const tracker=createNeedTrendTracker();let result=tracker.observe(root,{nowMs:1});
 assert.deepEqual(Object.keys(result),ids);
 assert.equal(result[id].hunger.visible,false);
 getActor(root,id).needs.hunger=Math.max(0,getActor(root,id).needs.hunger-5);
 getActor(root,peer).needs.fun=Math.max(0,getActor(root,peer).needs.fun-5);
 root.minutes++;
 result=tracker.observe(root,{nowMs:100});
 assert.equal(result[id].hunger.direction,'down');assert.equal(result[peer].fun.direction,'down');
 assert.equal(result.alex,undefined);assert.equal(result.resident_90,undefined);
});
test('R4 native working checkpoint binds current shift to actual scheduled contract and rejects a paid replay',()=>{
 const {root,id}=canonicalCheckpointFixture();
 root.careerSystem=hireCareer(root.careerSystem,id,'city-services',Math.floor(root.minutes));
 const shift=nextCareerShift(root.calendar,root.careerSystem.byResident[id],root.minutes);assert.ok(shift);
 for(let i=0;i<2000&&residentWorkPhase(root,id)!=='working';i++)advanceHouseholdRuntime(root,1);
 assert.equal(residentWorkPhase(root,id),'working');
 advanceHouseholdRuntime(root,1);
 const saved=prepareIndependentCheckpointWrite(root);assert.ok(saved.ok,saved.reason);
 const loaded=restoreIndependentCheckpointBytes(saved.bytes);assert.ok(loaded.ok,loaded.reason);
 const s=root.careerSystem.byResident[id].currentShift;
 assert.deepEqual(loaded.root.careerSystem.byResident[id].currentShift,s);
 const invalid=JSON.parse(saved.bytes);invalid.layout.shared.careerSystem.settlementIds.push(s.id);
 assert.equal(restoreIndependentCheckpointBytes(JSON.stringify(invalid)).ok,false);
 for(let i=0;i<800&&loaded.root.careerSystem.byResident[id].currentShift;i++)advanceHouseholdRuntime(loaded.root,1);
 assert.equal(loaded.root.careerSystem.byResident[id].lastShift.id,s.id);
 assert.equal(loaded.root.careerSystem.settlementIds.filter(x=>x===s.id).length,1);
 assert.equal(loaded.root.financialHistory.entries.filter(e=>e.id==='salary:'+s.id).length,1);
});


import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
test('R4 bound storage fresh restart remembers the exact source, and stale sessions cannot write',()=>{
 const {raw}=canonicalCheckpointFixture(),data=new Map([['v1',raw]]);
 let writes=0,quota=false;
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{writes++;if(quota){const e=new Error('quota');e.name='QuotaExceededError';throw e;}data.set(k,v);}};
 const first=openIndependentStorageSession(storage,'v1','bound');
 assert.equal(first.status,'ready',first.reason);assert.equal(first.initial,true);assert.equal(writes,0);
 quota=true;assert.equal(first.write().reason,'quota');assert.equal(data.has('bound'),false);
 quota=false;assert.ok(first.write().ok);assert.equal(first.initial,false);assert.equal(data.get('v1'),raw);
 const original=data.get('bound');
 assert.equal(JSON.parse(original).source,raw);assert.equal(first.exportBound().text,original);
 const other=openIndependentStorageSession(storage,'v1','bound');
 assert.equal(other.status,'ready',other.reason);
 assert.deepEqual(snapshotIndependentHousehold(other.root),snapshotIndependentHousehold(first.root));
 assert.ok(setIndependentHouseholdControls(first.root,{paused:true}));
 assert.ok(first.write().ok);assert.equal(other.verify(),false);
 const before=writes;assert.equal(other.write().ok,false);assert.equal(writes,before);
 data.set('v1',raw+' ');
 assert.equal(openIndependentStorageSession(storage,'v1','bound').reason,'bound-source-mismatch');
 assert.equal(first.verify(),false);assert.equal(data.get('v1'),raw+' ');
});
test('R4 bound storage never changes actor ownership through a detached editor write',()=>{
 const {raw}=canonicalCheckpointFixture(),data=new Map([['v1',raw]]);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const session=openIndependentStorageSession(storage,'v1','bound');
 assert.equal(session.status,'ready',session.reason);assert.ok(session.write().ok);
 const previous=data.get('bound'),root=session.root;
 assert.equal(session.writeSharedEdit(root,{...root,people:{}}).ok,false);
 assert.equal(data.get('bound'),previous);
 assert.ok(session.writeSharedEdit(root,{...root}).ok);
 assert.deepEqual(openIndependentStorageSession(storage,'v1','bound').root.people,root.people);
 assert.equal(data.get('v1'),raw);
});


import {validateCheckpointPoolSwim,requestPoolExit} from '../src/pool-swim-runtime.js';
import {holidayDefinitions,saveHoliday,removeHoliday} from '../src/calendar-holidays.js';
import {addCalendarEvent} from '../src/calendar-events.js';
test('R4 native swimming checkpoint never rewinds the water-credit or wet-route cursor',()=>{
 const {root,id}=canonicalCheckpointFixture(),cell=outdoorCellAt(18.25,8.25);
 root.world.outdoors={...root.world.outdoors,revision:root.world.outdoors.revision+1,
  pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>cell+Math.floor(i/4)*64+i%4)}],
  poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}]};
 const actor=getActor(root,id);Object.assign(actor.needs,{energy:95,bladder:95,hunger:95,fun:50});
 const admitted=beginPoolSwim(root,id,{type:'pool',poolId:'pool-1',actionId:'swim'});assert.ok(admitted);
 actor.position={...admitted.action.dryApproach};assert.ok(arrivePoolApproach(root,id));
 for(let i=0;i<100&&actor.action?.stage!=='swimming';i++)advanceHouseholdRuntime(root,1);
 assert.equal(actor.action?.stage,'swimming');advanceHouseholdRuntime(root,7);
 const before=clone(actor.action);assert.equal(before.waterElapsed,7);assert.ok(validateCheckpointPoolSwim(root,id));assert.deepEqual(actor.action,before);
 assert.ok(validateIndependentCheckpointActions(root));
 actor.action.runId='another:1:0';assert.equal(validateCheckpointPoolSwim(root,id),false);actor.action=before;
 assert.ok(requestPoolExit(root,id,'cancelled'));advanceHouseholdRuntime(root,.1);
 assert.ok(validateCheckpointPoolSwim(root,id));assert.equal(actor.action.waterElapsed,7);
 const exit=clone(actor.action);
 if(exit.exitWetPath?.length>1){actor.action.exitWetPath[1]=3071;assert.equal(validateCheckpointPoolSwim(root,id),false);actor.action=exit;}
 assert.deepEqual(actor.action,exit);
});
test('R4 calendar new event and holiday scope follows actual participants with no legacy slots',()=>{
 const {source,ids}=independentSoloFixture(2),root=createIndependentSoloHousehold(source);
 const date=calendarAt(root.calendar,root.minutes).iso;
 const c=addCalendarEvent(root.calendar,{title:'Встреча',date,start:600,end:660},ids);
 assert.deepEqual(c.events.at(-1).participants,[...ids].sort());
 const h=saveHoliday(c,{title:'Наш день',month:5,day:15},ids);
 assert.deepEqual(h.holidays.at(-1).participants,[...ids].sort());
 const original=h.holidays.at(-1);
 assert.deepEqual(holidayDefinitions(h).find(x=>x.id===original.id),original);
 const renamed=saveHoliday(h,{...original,title:'Памятный день'},[ids[0]]);
 assert.deepEqual(renamed.holidays.at(-1).participants,original.participants);
 const removed=removeHoliday(c,'h-family',ids);
 assert.deepEqual(removed.holidays.at(-1).participants,[...ids].sort());
 assert.equal(removed.holidays.at(-1).enabled,false);
});


test('R4 bound CAS library creation, first admission and capacity use independent identities, not two original slots',()=>{
 const {raw}=canonicalCheckpointFixture(),data=new Map([['v1',raw]]);
 let failWrite=false;
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(failWrite){const e=new Error('quota');e.name='QuotaExceededError';throw e;}data.set(k,v);}};
 const session=openIndependentStorageSession(storage,'v1','bound');assert.equal(session.status,'ready',session.reason);
 assert.ok(session.write().ok);
 const draft={identity:{firstName:'Новый',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
 const original=data.get('bound'),originalRoot=session.root;
 failWrite=true;assert.equal(session.profile({type:'create',draft}).ok,false);
 assert.equal(data.get('bound'),original);assert.equal(session.root,originalRoot);
 failWrite=false;
 const created=session.profile({type:'create',draft});assert.ok(created.ok,created.reason);
 const id=created.id;assert.equal(createPopulationDirectory(session.root).get(id).status,'unassigned');
 assert.equal(getActor(session.root,id),null);assert.ok(!residentIdsForSimulation(session.root).includes(id));
 const active=residentIdsForSimulation(session.root);
 const admitted=session.profile({type:'admit',id});assert.ok(admitted.ok,admitted.reason);
 assert.equal(createPopulationDirectory(session.root).get(id).status,'resident');
 assert.deepEqual(residentIdsForSimulation(session.root),[...active,id]);
 assert.deepEqual(session.root.people[id].identity,draft.identity);
 assert.equal(session.root.lifeAspirations.byResident[id].definitionId,'career');
 assert.equal(session.root.careerSystem.byResident[id],null);
 assert.deepEqual(session.root.actionQueues.byResident[id],[]);
 assert.ok(session.root.recurringTasks.byResident[id]);
 assert.equal(session.root.characterLibrary.profilesById[id],undefined);
 const extra=session.profile({type:'create',draft});assert.ok(extra.ok,extra.reason);
 assert.equal(session.profile({type:'admit',id:extra.id}).reason,'house-full');
 assert.equal(session.profile({type:'delete-draft',id:extra.id}).reason,'confirmation-required');
 assert.ok(session.profile({type:'delete-draft',id:extra.id,confirmed:true}).ok);
 assert.equal(createPopulationDirectory(session.root).get(extra.id),null);
 assert.equal(data.get('v1'),raw);
 assert.deepEqual(snapshotIndependentHousehold(openIndependentStorageSession(storage,'v1','bound').root),snapshotIndependentHousehold(session.root));
});


test('R4 bound archive readmission preserves the genuine prior actor and aspiration',()=>{
 const [initial,id]=fixture();setHouseholdAutonomy(initial,false);
 const removed=proposeResidentEviction(initial,id,{cancelPending:true});assert.ok(removed.ok,removed.reason);
 const source=loadHousehold(clone(removed.root)),archive=source.characterLibrary.profilesById[id].lifeArchive;
 const raw=JSON.stringify(source),data=new Map([['v1',raw]]),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const session=openIndependentStorageSession(storage,'v1','bound');assert.equal(session.status,'ready',session.reason);
 assert.ok(session.write().ok);
 const prior=clone(archive.actor.needs),receipt=clone(session.root.financialHistory);
 assert.equal(createPopulationDirectory(session.root).get(id).status,'unhoused');
 assert.equal(session.profile({type:'delete-draft',id,confirmed:true}).reason,'archived-life-requires-lifecycle');
 const returned=session.residence({type:'readmit',id});assert.ok(returned.ok,returned.reason);
 assert.equal(createPopulationDirectory(session.root).get(id).status,'resident');
 assert.deepEqual(getActor(session.root,id).needs,prior);
 assert.deepEqual(session.root.lifeAspirations.byResident[id],archive.rows.aspiration);
 assert.deepEqual(session.root.financialHistory,receipt);
 assert.equal(session.root.linksByResident[id].familyId,archive.membership.familyId);
 assert.equal(session.root.characterLibrary.profilesById[id],undefined);
 assert.equal(data.get('v1'),raw);
 assert.deepEqual(snapshotIndependentHousehold(openIndependentStorageSession(storage,'v1','bound').root),snapshotIndependentHousehold(session.root));
});


test('R4 bound backup preview, import and reset use strict same-source transactions without touching v1',()=>{
 const {raw}=canonicalCheckpointFixture(),data=new Map([['v1',raw]]);
 let failWrite=false,writes=0;
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(failWrite)throw Object.assign(new Error('quota'),{name:'QuotaExceededError'});writes++;data.set(k,v)}};
 const session=openIndependentStorageSession(storage,'v1','bound');assert.equal(session.status,'ready',session.reason);
 assert.ok(session.write().ok);
 const exported=session.exportBound();assert.ok(exported.ok);
 const earlier=snapshotIndependentHousehold(session.root);
 const initialBytes=data.get('bound'),initialWrites=writes;
 const preview=session.previewBound(exported.text);assert.ok(preview.ok,preview.reason);
 assert.equal(preview.summary.residents,residentIdsForSimulation(session.root).length);
 assert.equal(preview.summary.minutes,session.root.minutes);
 assert.equal(writes,initialWrites);assert.equal(data.get('bound'),initialBytes);
 const wrong=JSON.parse(exported.text);wrong.source+=' ';
 assert.equal(session.previewBound(JSON.stringify(wrong)).reason,'bound-source-mismatch');
 const bad=JSON.parse(exported.text),broken=JSON.parse(bad.checkpoint);broken.layout.people={};bad.checkpoint=JSON.stringify(broken);
 assert.equal(session.previewBound(JSON.stringify(bad)).ok,false);
 assert.equal(session.restoreBound({ok:true,summary:preview.summary}).reason,'not-validated');
 assert.ok(setIndependentHouseholdControls(session.root,{paused:!session.root.paused}));
 assert.ok(session.write().ok);
 const changed=data.get('bound'),live=session.root;
 failWrite=true;assert.equal(session.restoreBound(preview).reason,'quota');
 assert.equal(session.root,live);assert.equal(data.get('bound'),changed);
 failWrite=false;assert.ok(session.restoreBound(preview).ok);
 assert.deepEqual(snapshotIndependentHousehold(session.root),earlier);
 assert.equal(session.restoreBound(preview).reason,'not-validated');
 assert.equal(data.get('v1'),raw);
 assert.deepEqual(snapshotIndependentHousehold(openIndependentStorageSession(storage,'v1','bound').root),earlier);
 assert.equal(session.reset().reason,'confirmation-required');
 const beforeReset=data.get('bound'),beforeRoot=session.root;
 failWrite=true;assert.equal(session.reset({confirmed:true}).reason,'quota');
 assert.equal(data.get('bound'),beforeReset);assert.equal(session.root,beforeRoot);
 failWrite=false;const reset=session.reset({confirmed:true});assert.ok(reset.ok,reset.reason);
 assert.deepEqual(residentIdsForSimulation(session.root),['alex','mira']);
 assert.equal(createPopulationDirectory(session.root).list().length,2);
 assert.equal(session.root.autonomy.enabled,beforeRoot.autonomy.enabled);
 assert.equal(data.get('v1'),raw);
 assert.deepEqual(snapshotIndependentHousehold(openIndependentStorageSession(storage,'v1','bound').root),snapshotIndependentHousehold(session.root));
});


test('R4 additive old v1 migration supplies only explicit absent domains, retains source bytes and rejects changed or unknown fields',()=>{
 const {raw}=canonicalCheckpointFixture(),old=JSON.parse(raw);
 for(const key of ['notificationHistory','poolAutoRoutine','gardenMilestones','recruitmentSystem'])delete old[key];
 const legacy=JSON.stringify(old),prepared=prepareIndependentCheckpointMigration(legacy);
 assert.ok(prepared.ok,prepared.reason);
 const data=new Map([['v1',legacy]]),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const session=openIndependentStorageSession(storage,'v1','candidate');assert.equal(session.status,'ready',session.reason);
 assert.ok(session.write().ok);assert.equal(data.get('v1'),legacy);
 assert.equal(session.root.shop.credits,old.shop.credits);
 assert.deepEqual(getActor(session.root,'alex').needs,old.needs);
 assert.deepEqual(snapshotIndependentHousehold(openIndependentStorageSession(storage,'v1','candidate').root),snapshotIndependentHousehold(session.root));
 for(const mutate of [x=>{x.needs.hunger=200},x=>{x.unknownSavedField={important:1}},x=>{delete x.otherSim},x=>{x.poolAutoRoutine={schema:99}}]){
  const bad=clone(JSON.parse(raw));mutate(bad);
  assert.equal(prepareIndependentCheckpointMigration(JSON.stringify(bad)).ok,false);
 }
});
test('R4 migration reads an actual legacy active shift with the same employment, settlement watermark and source bytes',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);r.paused=false;
 r.careerSystem=hireCareer(r.careerSystem,id,'city-services',Math.floor(r.minutes));
 r=loadHousehold(clone(r));
 for(let i=0;i<2000&&residentWorkPhase(r,id)!=='working';i++)tickHousehold(r,1);
 assert.equal(residentWorkPhase(r,id),'working');
 r=loadHousehold(clone(r));
 const raw=JSON.stringify(r),shift=clone(r.careerSystem.byResident[id].currentShift);
 const prepared=prepareIndependentCheckpointMigration(raw);assert.ok(prepared.ok,prepared.reason);
 assert.deepEqual(prepared.root.careerSystem.byResident[id].currentShift,shift);
 assert.deepEqual(prepared.root.financialHistory,r.financialHistory);
 assert.deepEqual(getActor(prepared.root,id).needs,getActor(r,id).needs);
 for(let i=0;i<800&&prepared.root.careerSystem.byResident[id].currentShift;i++)advanceHouseholdRuntime(prepared.root,1);
 assert.equal(prepared.root.careerSystem.byResident[id].lastShift.id,shift.id);
 assert.equal(prepared.root.careerSystem.settlementIds.filter(x=>x===shift.id).length,1);
 assert.equal(prepared.root.financialHistory.entries.filter(e=>e.id==='salary:'+shift.id).length,1);
 assert.equal(JSON.stringify(r),raw);
});
test('R4 native automatic family social checkpoint retains authorized intent, binds existing plan and rejects forged plan or replay',()=>{
 const {root,id}=canonicalCheckpointFixture();
 assert.ok(setIndependentHouseholdControls(root,{paused:false,autonomy:true}));
 // Advance through the actual shared tick to the family's valid daytime.
 assert.ok(setIndependentHouseholdControls(root,{autonomy:false}));
 for(let i=0;i<60;i++)advanceHouseholdRuntime(root,1);
 assert.ok(setIndependentHouseholdControls(root,{autonomy:true}));
 for(const who of residentIdsForSimulation(root)){
  const a=getActor(root,who);a.autonomy.nextAt=root.minutes;
  for(const k of Object.keys(a.needs))a.needs[k]=90;
 }
 // A family plan is voluntary: high basic needs, actual mutual trust and
 // an unmet social/leisure need must make the native planner choose it.
 const peer='alex',a=getActor(root,id),b=getActor(root,peer),origin={...a.position};
 const goal=[1,-1,1.2,-1.2].flatMap(d=>[{x:origin.x+d,z:origin.z},{x:origin.x,z:origin.z+d}]).find(p=>isWalkable(p.x,p.z,root.world)&&isClearLine(origin,p,root.world)&&residentCollisionFree(root,peer,p));
 assert.ok(goal);b.position={...goal};
 for(const person of [a,b]){
  Object.assign(person.needs,{fun:25,social:25});
  refreshMind(person,root.world);
 }
 assert.ok(markAcquainted(root.socialGraph,id,peer,root.minutes));
 assert.ok(observePairViews(root.socialGraph,id,peer,{[id]:{trust:85,friendship:80,tension:0},[peer]:{trust:85,friendship:80,tension:0}}));
 const now=Math.ceil(root.minutes),plan=proposeFamilyPlan(root,{initiator:id,participants:[peer,id],activity:'conversation',start:now,end:now+120});
 assert.ok(plan);assert.ok(respondFamilyPlan(root,plan.id,plan.revision,peer,'accept'));
 assert.ok(familySocialOptions(root,id).some(p=>p.id===plan.id),'family plan must be eligible');
 const residents=Object.fromEntries(residentIdsForSimulation(root).map(who=>[who,getActor(root,who)]));
 const choice=proposeAutonomousSocial({graph:root.socialGraph,actorId:id,residents,queues:root.actionQueues,minutes:root.minutes,enabled:true,familyOptions:familySocialOptions(root,id)});
 assert.equal(choice?.familyPlan?.id,plan.id,'native planner must freely choose the plan');
 assert.ok(startFamilyAddressedSocial(root));
 const session=clone(root.additionalSocial);assert.equal(session.automatic,true);
 assert.deepEqual(session.familyIntent,{id:plan.id,revision:plan.revision});
 const prepared=prepareIndependentCheckpointWrite(root);assert.ok(prepared.ok,prepared.reason);
 const loaded=restoreIndependentCheckpointBytes(prepared.bytes);assert.ok(loaded.ok,loaded.reason);
 assert.deepEqual(loaded.root.additionalSocial,session);
 for(const mutate of [
  x=>{x.layout.shared.additionalSocial.familyIntent.revision++},
  x=>{x.layout.shared.additionalSocial.familyPlan={id:plan.id,revision:plan.revision}},
  x=>{x.layout.shared.familyPlans.plans=[]}
 ]){const bad=JSON.parse(prepared.bytes);mutate(bad);assert.equal(restoreIndependentCheckpointBytes(JSON.stringify(bad)).ok,false);}
 assert.deepEqual(loaded.root.familyPlans,root.familyPlans);
});
test('R4 archived schema1 readmission upgrades absent pool and recruitment rows only without contradictory swim evidence',()=>{
 const [initial,id]=fixture();setHouseholdAutonomy(initial,false);
 const removed=proposeResidentEviction(initial,id,{cancelPending:true});assert.ok(removed.ok,removed.reason);
 const old=clone(removed.root),archive=old.characterLibrary.profilesById[id].lifeArchive;
 archive.schema=1;for(const k of ['poolRoutine','recruitmentApplication','recruitmentHistory','recruitmentCooldowns'])delete archive.rows[k];
 const normalized=loadHousehold(clone(old)),raw=JSON.stringify(normalized),data=new Map([['v1',raw]]);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const session=openIndependentStorageSession(storage,'v1','bound');assert.equal(session.status,'ready',session.reason);
 assert.ok(session.write().ok);
 const result=session.residence({type:'readmit',id});assert.ok(result.ok,result.reason);
 assert.deepEqual(getActor(session.root,id).needs,archive.actor.needs);
 assert.deepEqual(session.root.lifeAspirations.byResident[id],archive.rows.aspiration);
 assert.deepEqual(session.root.poolAutoRoutine.byResident[id],restorePoolAutoRoutine(null,session.root.minutes,[id]).byResident[id]);
 assert.equal(session.root.recruitmentSystem.byResident[id],null);
 assert.equal(data.get('v1'),raw);
});
test('R4 permanent former CAS deletion preserves kinship, graph and shared receipts with atomic failure, no ID reuse',()=>{
 let [initial,id]=fixture();setHouseholdAutonomy(initial,false);
 initial.population.kinship=[{fromId:'alex',toId:id,type:'parent'}];
 initial.phoneCalls={schema:1,nextId:2,active:null,lastCompletedAt:initial.minutes,receipts:[{id:1,at:initial.minutes,from:id,to:'alex'}]};
 assert.ok(applySocialEvent(initial.socialGraph,{actorId:id,targetId:'alex',type:'gift.accepted',at:initial.minutes}));
 const raw=JSON.stringify(loadHousehold(clone(initial))),data=new Map([['v1',raw]]);let quota=false;
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(quota)throw Object.assign(new Error('quota'),{name:'QuotaExceededError'});data.set(k,v)}};
 const session=openIndependentStorageSession(storage,'v1','bound');assert.equal(session.status,'ready',session.reason);
 assert.ok(session.write().ok);
 const command={type:'delete-former',id,confirmed:true};
 assert.equal(session.profile(command).reason,'resident-must-move-out');
 assert.equal(session.profile({...command,id:'alex'}).reason,'protected-original');
 assert.ok(session.residence({type:'move-out',id,confirmed:true}).ok);
 assert.equal(session.profile({...command,confirmed:false}).reason,'confirmation-required');
 const previous=session.root,before=data.get('bound');
 quota=true;assert.equal(session.profile(command).reason,'quota');assert.equal(session.root,previous);assert.equal(data.get('bound'),before);
 quota=false;const result=session.profile(command);assert.ok(result.ok,result.reason);
 const root=session.root,d=createPopulationDirectory(root);
 assert.equal(d.get(id).status,'deleted');assert.equal(d.kinshipBetween(id,'alex'),'child');
 assert.equal(getActor(root,id),null);assert.equal(residentHistoryIdentity(root,id).firstName,'Вера');
 assert.deepEqual(Object.keys(root.deletedCharacters.byId[id]).sort(),['deletedAt','familyId','hasLived','id','identity']);
 assert.deepEqual(root.socialGraph,previous.socialGraph);assert.deepEqual(root.phoneCalls,previous.phoneCalls);
 assert.deepEqual(root.financialHistory,previous.financialHistory);
 assert.deepEqual(getActor(root,'alex'),getActor(previous,'alex'));
 assert.equal(session.residence({type:'readmit',id}).ok,false);
 const made=session.profile({type:'create',draft:{identity:{firstName:'Другой',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}}});
 assert.ok(made.ok,made.reason);assert.ok(Number(made.id.slice(9))>Number(id.slice(9)));
 assert.equal(data.get('v1'),raw);
 assert.deepEqual(snapshotIndependentHousehold(openIndependentStorageSession(storage,'v1','bound').root),snapshotIndependentHousehold(session.root));
});
test('R4 deletion of legacy archived CAS life uses the same minimal historical identity',()=>{
 const [initial,id]=fixture();setHouseholdAutonomy(initial,false);
 const removed=proposeResidentEviction(initial,id,{cancelPending:true});assert.ok(removed.ok,removed.reason);
 const raw=JSON.stringify(loadHousehold(clone(removed.root))),data=new Map([['v1',raw]]);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const session=openIndependentStorageSession(storage,'v1','bound');assert.equal(session.status,'ready',session.reason);
 assert.ok(session.write().ok);
 const result=session.profile({type:'delete-former',id,confirmed:true});assert.ok(result.ok,result.reason);
 assert.equal(createPopulationDirectory(session.root).get(id).status,'deleted');
 assert.equal(getActor(session.root,id),null);assert.equal(data.get('v1'),raw);
 assert.ok(!session.root.characterLibrary.profilesById[id]);
});


test('MOB R6 profile projection reads drafts, prior archived lives and deleted history without mutation or synthetic graph-only characters',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);
 r.population.kinship=[{fromId:'alex',toId:id,type:'parent'}];
 r.careerSystem=hireCareer(r.careerSystem,id,'city-services',Math.floor(r.minutes));assert.ok(recordBiographyCareer(r,id,'hire'));
 r=loadHousehold(clone(r));
 const out=proposeResidentEviction(r,id,{cancelPending:true});assert.ok(out.ok,out.reason);
 const archived=out.root,created=proposeCharacterCreation(archived,finalDraft('Черновик'),loadHousehold);assert.ok(created.ok,created.reason);
 const root=created.root;assert.ok(registerPerson(root.socialGraph,'historical_person'));
 const before=JSON.stringify(root),p=readPopulationProfile(root,id),draft=readPopulationProfile(root,created.id);
 assert.equal(p.entry.status,'unhoused');assert.equal(p.mode,'suspended');assert.equal(p.career,'Курьер');
 assert.ok(p.biography.some(f=>f.key==='hire'));assert.ok(p.traits.length);
 assert.equal(p.relations.find(r=>r.id==='alex').kinship,'child');
 assert.equal(draft.entry.status,'unassigned');assert.equal(draft.career,null);assert.equal(draft.biography.length,0);assert.ok(draft.traits.length);
 assert.equal(readPopulationProfile(root,'historical_person'),null);
 assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.biography)&&Object.isFrozen(p.relations[0]));
 assert.equal(JSON.stringify(root),before);
 const gone=proposeRegistryDeletion(root,id,{confirmed:true});assert.ok(gone.ok,gone.reason);
 const history=readPopulationProfile(gone.root,id);
 assert.equal(history.mode,'history');assert.equal(history.entry.status,'deleted');assert.equal(history.career,null);
 assert.equal(history.traits.length,0);assert.equal(history.biography.length,0);
 assert.equal(history.relations.find(r=>r.id==='alex').kinship,'child');
});

test('MOB R5 large real-format catalog persists 500 independent drafts without graph or simulation expansion',()=>{
 const [initial,id]=fixture();setHouseholdAutonomy(initial,false);
 const created=proposeCharacterCreation(initial,finalDraft('Профиль'),loadHousehold);assert.ok(created.ok,created.reason);
 const root=clone(created.root),template=root.characterLibrary.profilesById[created.id],profiles={};
 // Strict native profile fixture: no extra actor, graph person, asset, or
 // simulated history is introduced by this large dormant catalog.
 for(let i=4;i<504;i++){const who='resident_'+i;profiles[who]={...clone(template),id:who,identity:{...template.identity,firstName:'Профиль '+i}};}
 root.characterLibrary={schema:1,nextResidentSerial:504,profilesById:profiles};
 const raw=JSON.stringify(loadHousehold(root)),prepared=prepareIndependentCheckpointMigration(raw);assert.ok(prepared.ok,prepared.reason);
 const live=prepared.root,dir=createPopulationDirectory(live);
 assert.equal(dir.ids.length,503);assert.equal(dir.list().filter(p=>p.status==='unassigned').length,500);
 assert.deepEqual(residentIdsForSimulation(live),['alex','mira',id]);assert.equal(live.socialGraph.persons.length,3);
 const prior=JSON.stringify(live.characterLibrary);assert.ok(setIndependentHouseholdControls(live,{paused:false,autonomy:false}));
 for(let i=0;i<30;i++)advanceHouseholdRuntime(live,1);
 assert.equal(JSON.stringify(live.characterLibrary),prior);
 const written=prepareIndependentCheckpointWrite(live);assert.ok(written.ok,written.reason);
 assert.ok(written.bytes.length<1_000_000);
 const reloaded=restoreIndependentCheckpointBytes(written.bytes);assert.ok(reloaded.ok,reloaded.reason);
 assert.deepEqual(snapshotIndependentHousehold(reloaded.root),snapshotIndependentHousehold(live));
 assert.equal(readPopulationProfile(reloaded.root,'resident_503').entry.displayName,'Профиль 503 Тест');
});

test('MOB registry waiting owners do not live, earn or move to invented homes while local time advances',()=>{
 const [initial,id]=fixture();setHouseholdAutonomy(initial,false);
 initial.careerSystem=hireCareer(initial.careerSystem,id,'city-services',Math.floor(initial.minutes));
 assert.ok(recordBiographyCareer(initial,id,'hire'));
 const raw=JSON.stringify(loadHousehold(clone(initial))),data=new Map([['v1',raw]]);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const session=openIndependentStorageSession(storage,'v1','bound');assert.equal(session.status,'ready',session.reason);assert.ok(session.write().ok);
 const initialBytes=data.get('bound');
 for(const type of ['separate-household','join-household'])assert.equal(session.residence({type,id,dwellingId:'imaginary_district',confirmed:true}).reason,'invalid-residence-command');
 assert.equal(data.get('bound'),initialBytes);
 const out=session.residence({type:'move-out',id,confirmed:true});assert.ok(out.ok,out.reason);
 const root=session.root,actor=clone(getActor(root,id)),career=clone(root.careerSystem.byResident[id]),bio=clone(root.lifeBiography.byResident[id]),tasks=clone(root.recurringTasks.byResident[id]);
 assert.equal(createPopulationDirectory(root).get(id).status,'unhoused');
 assert.equal(readPopulationProfile(root,id).mode,'suspended');
 assert.ok(setIndependentHouseholdControls(root,{paused:false,autonomy:false}));
 for(let i=0;i<60;i++)advanceHouseholdRuntime(root,1);
 assert.deepEqual(getActor(root,id),actor);assert.deepEqual(root.careerSystem.byResident[id],career);
 assert.deepEqual(root.lifeBiography.byResident[id],bio);assert.deepEqual(root.recurringTasks.byResident[id],tasks);
 assert.ok(!residentIdsForSimulation(root).includes(id));assert.equal(data.get('v1'),raw);
 assert.ok(session.write().ok);
 const reload=openIndependentStorageSession(storage,'v1','bound');assert.equal(reload.status,'ready',reload.reason);
 assert.deepEqual(getActor(reload.root,id),actor);
 const back=reload.residence({type:'readmit',id,confirmed:true});assert.ok(back.ok,back.reason);
 assert.deepEqual(getActor(reload.root,id).needs,actor.needs);
 assert.deepEqual(reload.root.lifeBiography.byResident[id],bio);
 assert.equal(createPopulationDirectory(reload.root).get(id).status,'resident');
});

test('MOB production portable backup restores a distinct device checkpoint without overwriting local v1, or losing current data on quota',()=>{
 const {raw,id}=canonicalCheckpointFixture();
 const firstData=new Map([['v1',raw]]),firstStorage={getItem:k=>firstData.get(k)??null,setItem:(k,v)=>firstData.set(k,v)};
 const first=openIndependentStorageSession(firstStorage,'v1','production',{allowPortableBackup:true});
 assert.equal(first.status,'ready',first.reason);assert.ok(first.write().ok);
 assert.ok(first.residence({type:'move-out',id,confirmed:true}).ok);
 const exported=first.exportBound();assert.ok(exported.ok);
 const other=JSON.stringify(loadHousehold(clone(newHousehold()))),data=new Map([['v1',other]]);let quota=false;
 assert.notEqual(other,raw);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(quota)throw Object.assign(new Error('quota'),{name:'QuotaExceededError'});data.set(k,v)}};
 const session=openIndependentStorageSession(storage,'v1','production',{allowPortableBackup:true});assert.equal(session.status,'ready',session.reason);assert.ok(session.write().ok);
 const before=data.get('production'),root=session.root;
 const preview=session.previewBound(exported.text);assert.ok(preview.ok,preview.reason);assert.equal(data.get('production'),before);
 quota=true;assert.equal(session.restoreBound(preview).reason,'quota');assert.equal(session.root,root);assert.equal(data.get('production'),before);
 quota=false;assert.ok(session.restoreBound(preview).ok);assert.equal(data.get('v1'),other);
 assert.deepEqual(snapshotIndependentHousehold(session.root),snapshotIndependentHousehold(first.root));
 assert.equal(createPopulationDirectory(session.root).get(id).status,'unhoused');
 const restored=openIndependentStorageSession(storage,'v1','production',{allowPortableBackup:true});
 assert.equal(restored.status,'ready',restored.reason);assert.deepEqual(snapshotIndependentHousehold(restored.root),snapshotIndependentHousehold(first.root));
 const v1=session.previewBound(raw);assert.ok(v1.ok,v1.reason);assert.ok(session.restoreBound(v1).ok);assert.equal(data.get('v1'),other);
 const broken=JSON.parse(exported.text);broken.source='{}';assert.equal(session.previewBound(JSON.stringify(broken)).reason,'invalid-backup-source');
});

test('MOB old optional-domain migration preserves supplied owner history and refuses non-additive changes',()=>{
 const [initial,id]=fixture();setHouseholdAutonomy(initial,false);
 initial.careerSystem=hireCareer(initial.careerSystem,id,'city-services',Math.floor(initial.minutes));
 assert.ok(recordBiographyCareer(initial,id,'hire'));
 assert.ok(markAcquainted(initial.socialGraph,id,'alex',initial.minutes));
 assert.ok(applySocialEvent(initial.socialGraph,{actorId:id,targetId:'alex',type:'gift.accepted',at:initial.minutes}));
 const saved=loadHousehold(clone(initial)),old=clone(saved);
 for(const key of ['notificationHistory','poolAutoRoutine','gardenMilestones','recruitmentSystem','homeMarket','gardenRewards','sportsSharedWatch','phoneCalls'])delete old[key];
 const raw=JSON.stringify(old),prepared=prepareIndependentCheckpointMigration(raw);
 assert.ok(prepared.ok,prepared.reason);
 assert.deepEqual(prepared.root.socialGraph,saved.socialGraph);
 assert.deepEqual(prepared.root.lifeBiography,saved.lifeBiography);
 assert.deepEqual(prepared.root.financialHistory,saved.financialHistory);
 assert.equal(prepared.root.shop.credits,saved.shop.credits);
 const bad=clone(old);bad.shop.credits=-1;assert.equal(prepareIndependentCheckpointMigration(JSON.stringify(bad)).ok,false);
 assert.equal(JSON.stringify(old),raw);
});
test('MOB mature native history survives move-out, exact reload and return without replaying earned salary or social receipts',()=>{
 let [r,id]=fixture();setHouseholdAutonomy(r,false);r.paused=false;
 r.careerSystem=hireCareer(r.careerSystem,id,'city-services',Math.floor(r.minutes));
 assert.ok(recordBiographyCareer(r,id,'hire'));
 assert.ok(markAcquainted(r.socialGraph,id,'alex',r.minutes));
 assert.ok(startPhoneCall(r,id,'alex').ok);
 for(let i=0;i<20&&r.phoneCalls.active;i++)tickHousehold(r,1);
 assert.ok(r.phoneCalls.receipts.length>0);
 // Accumulate real settled work, not fabricated ledger rows or career ranks.
 const earned=()=>r.financialHistory.entries.filter(e=>e.id.startsWith('salary:')&&e.actorId===id);
 for(let i=0;i<11000&&(earned().length<2||r.careerSystem.byResident[id].currentShift);i++)tickHousehold(r,1);
 assert.ok(earned().length>=2,'two native salary settlements required');
 assert.equal(r.careerSystem.byResident[id].currentShift,null);
 r=loadHousehold(clone(r));
 const raw=JSON.stringify(r),data=new Map([['v1',raw]]),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const session=openIndependentStorageSession(storage,'v1','production',{allowPortableBackup:true});
 assert.equal(session.status,'ready',session.reason);assert.ok(session.write().ok);
 const history=clone(session.root.financialHistory),graph=clone(session.root.socialGraph),calls=clone(session.root.phoneCalls),bio=clone(session.root.lifeBiography.byResident[id]);
 const priorCareer=clone(session.root.careerSystem.byResident[id]),priorNeeds=clone(getActor(session.root,id).needs);
 const out=session.residence({type:'move-out',id,confirmed:true});assert.ok(out.ok,out.reason);
 assert.deepEqual(session.root.financialHistory,history);assert.deepEqual(session.root.socialGraph,graph);
 assert.deepEqual(session.root.phoneCalls,calls);assert.deepEqual(session.root.lifeBiography.byResident[id],bio);
 const loaded=openIndependentStorageSession(storage,'v1','production',{allowPortableBackup:true});
 assert.equal(loaded.status,'ready',loaded.reason);
 const back=loaded.residence({type:'readmit',id,confirmed:true});assert.ok(back.ok,back.reason);
 assert.deepEqual(loaded.root.financialHistory,history);assert.deepEqual(loaded.root.socialGraph,graph);
 assert.deepEqual(loaded.root.phoneCalls,calls);assert.deepEqual(loaded.root.lifeBiography.byResident[id],bio);
 assert.deepEqual(getActor(loaded.root,id).needs,priorNeeds);
 const career=loaded.root.careerSystem.byResident[id];assert.equal(career.employmentId,priorCareer.employmentId);
 assert.deepEqual(career.lastShift,priorCareer.lastShift);assert.equal(data.get('v1'),raw);
 assert.deepEqual(snapshotIndependentHousehold(openIndependentStorageSession(storage,'v1','production',{allowPortableBackup:true}).root),snapshotIndependentHousehold(loaded.root));
});
