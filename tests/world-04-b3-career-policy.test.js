import test from 'node:test';
import assert from 'node:assert/strict';
import * as clock from '../src/household-clock.js';
import {newHousehold} from '../src/household.js';
import {refreshMind} from '../src/psychology.js';
import {applyWorkMoodContext} from '../src/career-worklife.js';
import {restoreGardenRoutineForHousehold} from '../src/garden-autonomy.js';
import {restorePoolRoutineForHousehold} from '../src/pool-autonomy.js';
import {syncRecurringTasks} from '../src/recurring-tasks.js';
import {fourResidentFixture} from './world-03-four-fixture.mjs';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {snapshotIndependentHousehold,savedResidentActor} from '../src/resident-registry.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {bindIndependentCareerScope} from '../src/career-state.js';
import {progressCareerWork,progressProtectedCareerWork,protectedCareerStepAllowed,skipCareerShift} from '../src/career-work.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
function fixture(legacyJob=false){
 const f=fourResidentFixture();
 if(legacyJob)f.root.careerSystem=ok(acceptCareerOffer(f.root,'alex','editorial')).careerSystem;
 const values=new Map([['source',JSON.stringify(f.root)]]);
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const session=openIndependentStorageSession(storage,'source','bound');assert.equal(session.status,'ready',session.reason);
 ok(session.write());
 for(const id of ['alex','mira'])ok(session.residence({type:'move-out',id,confirmed:true}));
 const root=session.root;assert.deepEqual(residentIdsForSimulation(root),f.extras);
 return {root,ids:f.extras};
}
function at(root,minute){
 const previous=root.minutes;root.minutes=minute;
 for(const id of residentIdsForSimulation(root))savedResidentActor(root,id).minutes=minute;
 if(Math.floor(previous/1440)!==Math.floor(minute/1440)){
  syncRecurringTasks(root);
  root.gardenRoutine=restoreGardenRoutineForHousehold(root,root.gardenRoutine);
  root.poolAutoRoutine=restorePoolRoutineForHousehold(root,root.poolAutoRoutine);
 }
 // The fixture owns synthetic clock advancement outside the pre-clock career
 // phase. Run the existing derived mind refresh at that actual clock, just as
 // the full native driver does; strict restore is never relaxed or sanitized.
 applyWorkMoodContext(root);
 for(const id of residentIdsForSimulation(root))refreshMind(savedResidentActor(root,id),root.world);
}
function hire(root,id){const p=ok(acceptCareerOffer(root,id,'editorial'));root.careerSystem=p.careerSystem;return p.contract;}
function pending(root,id){
 // Synthetic day jumps select six actual native shifts. Each is explicitly
 // skipped through the existing native command; this is not organic play.
 const contract=root.careerSystem.byResident[id],actor=savedResidentActor(root,id);
 for(let i=0;i<6;i++){
  const shift=nextCareerShift(root.calendar,contract,root.minutes);assert.ok(shift);
  at(root,shift.start-59.7);
  actor.action={id:'cook',phase:'using',automatic:false,elapsed:3};
  progressCareerWork(root,root.minutes,root.minutes+.3);
  assert.equal(contract.currentShift?.phase,'pending');
  assert.equal(skipCareerShift(root,id),true);actor.action=null;
  at(root,shift.end+1);
 }
 assert.equal(contract.discipline.pendingDismissal,true);
 assert.equal(contract.discipline.entries.length,6);assert.equal(contract.missedShifts,6);
 return contract;
}
const protectedPhase=(root,before,after)=>clock.beginProtectedHouseholdCareerTime(root,before,after);

test('WORLD-04 B3.1 protected pending disposition retains native contract and discipline without firing or pay',()=>{
 const {root,ids:[id]}=fixture();hire(root,id);const contract=pending(root,id);
 const discipline=copy(contract.discipline),before=copy(snapshotIndependentHousehold(root));
 const events=protectedPhase(root,root.minutes,root.minutes+.3);
 assert.equal(root.careerSystem.byResident[id],contract,'protected family must keep its actual contract');
 assert.deepEqual(contract.discipline,discipline);
 assert.deepEqual(root.careerSystem.endedContracts,before.shared.careerSystem.endedContracts);
 assert.deepEqual(root.financialHistory,before.shared.financialHistory);assert.deepEqual(root.shop,before.shared.shop);
 assert.ok(!events.some(e=>['dismissed','salary'].includes(e.type)));
 assert.equal(root.minutes,before.clock.minutes);assert.equal(root.paused,before.clock.paused);
});

function cold(root){
 assert.deepEqual(root.careerSystem,bindIndependentCareerScope(root),'exact native career inverse');
 const encoded=ok(prepareIndependentCheckpointWrite(root));
 const restored=ok(restoreIndependentCheckpointBytes(encoded.bytes)).root;
 assert.deepEqual(snapshotIndependentHousehold(restored),snapshotIndependentHousehold(root));return restored;
}
function step(root,phase=protectedPhase){
 const before=root.minutes,after=before+.3;
 const events=phase(root,before,after);assert.equal(root.minutes,before);
 at(root,after);return events;
}
function finish(root,end,phase=protectedPhase){
 const events=[];let steps=0;
 while(root.minutes<end+.6){assert.ok(++steps<3000);events.push(...step(root,phase));}
 return {events,layout:snapshotIndependentHousehold(root),steps};
}

test('WORLD-04 B3.1 ordinary native phase still dismisses the identical pending contract exactly once',()=>{
 const {root,ids:[id]}=fixture();hire(root,id);pending(root,id);
 const untouched=JSON.stringify(snapshotIndependentHousehold(root));
 const ordinary=cold(root),money=ordinary.shop.credits,history=copy(ordinary.financialHistory);
 const events=clock.beginHouseholdCareerTime(ordinary,ordinary.minutes,ordinary.minutes+.3);
 assert.equal(events.filter(e=>e.type==='dismissed'&&e.residentId===id).length,1);
 assert.equal(ordinary.careerSystem.byResident[id],null);
 assert.equal(ordinary.careerSystem.endedContracts[id].length,1);
 assert.equal(ordinary.shop.credits,money);assert.deepEqual(ordinary.financialHistory,history);
 assert.equal(clock.beginHouseholdCareerTime(ordinary,ordinary.minutes+.3,ordinary.minutes+.6).filter(e=>e.type==='dismissed').length,0);
 assert.ok(root.careerSystem.byResident[id].discipline.pendingDismissal);
 assert.equal(untouched,JSON.stringify(snapshotIndependentHousehold(root)));
});

test('WORLD-04 B3.1 protected pending family keeps attending and earns one native salary through strict reload',t=>{
 const {root,ids:[id,other]}=fixture();hire(root,id);const contract=pending(root,id);
 const risk=copy(contract.discipline),inactive=snapshotIndependentHousehold(root).people.alex;
 const originalMoney=root.shop.credits,shift=nextCareerShift(root.calendar,contract,root.minutes);assert.ok(shift);
 at(root,shift.start-60);let prep=0;
 // A forbidden ambient draw must fail this actual native attendance path.
 t.mock.method(Math,'random',()=>{throw Error('unexpected ambient simulation RNG');});
 while(root.minutes<shift.end-1){assert.ok(++prep<3000);step(root);}
 assert.equal(contract.currentShift?.phase,'working');assert.equal(root.shop.credits,originalMoney);
 const restored=cold(root),a=finish(root,shift.end),b=finish(restored,shift.end);
 assert.deepEqual(b,a);
 const salary=root.financialHistory.entries.filter(e=>e.kind==='salary'&&e.actorId===id);
 assert.equal(salary.length,1);assert.ok(salary[0].delta>0);
 assert.equal(root.shop.credits,originalMoney+salary[0].delta);
 assert.equal(a.events.filter(e=>e.type==='salary').length,1);
 assert.ok(!a.events.some(e=>e.type==='dismissed'));
 assert.equal(root.careerSystem.byResident[id].employmentId,contract.employmentId);
 assert.deepEqual(root.careerSystem.byResident[id].discipline,risk);
 assert.equal(root.careerSystem.byResident[id].workedShifts,1);
 assert.equal(root.careerSystem.byResident[id].missedShifts,6);
 assert.equal(root.careerSystem.byResident[id].currentShift,null);
 assert.equal(root.careerSystem.byResident[other],null);
 assert.deepEqual(root.careerSystem.endedContracts[id],[]);
 assert.deepEqual(snapshotIndependentHousehold(root).people.alex,inactive);
 cold(root);const receipts=copy(root.financialHistory),credits=root.shop.credits;
 for(let i=0;i<4;i++)step(root);
 assert.deepEqual(root.financialHistory,receipts);assert.equal(root.shop.credits,credits);
 console.log('WORLD_B3_PROTECTED_PAY '+JSON.stringify({missedShifts:6,pendingRetained:true,workedShifts:1,salaries:1,replaySalaries:0,strictColdMatches:2,ambientRandomCalls:0}));
});

test('WORLD-04 B3.1 nonpending protected phase exactly matches ordinary native needs attendance events and payroll',()=>{
 const {root,ids:[id]}=fixture();const contract=hire(root,id),shift=nextCareerShift(root.calendar,contract,root.minutes);
 at(root,shift.start-60);const ordinary=cold(root),a=finish(root,shift.end),b=finish(ordinary,shift.end,clock.beginHouseholdCareerTime);
 assert.deepEqual(a,b);assert.equal(a.events.filter(e=>e.type==='salary').length,1);
 assert.equal(root.careerSystem.byResident[id].workedShifts,1);cold(root);
});

test('WORLD-04 B3.1 invalid native scope and intervals reject before any work-needs queue career or recruitment mutation',()=>{
 const {root,ids:[id]}=fixture();const contract=hire(root,id),shift=nextCareerShift(root.calendar,contract,root.minutes);
 at(root,shift.start);step(root);assert.equal(contract.currentShift?.phase,'working');
 const before=root.minutes,legacy=newHousehold();
 for(const [r,a,b] of [[legacy,legacy.minutes,legacy.minutes+.3],[copy(root),before,before+.3],
  [{kind:root.kind,minutes:before},before,before+.3],[root,before-.3,before],
  [root,before,before+.6],[root,before,before],[root,NaN,before+.3],[root,before,Infinity]]){
  const saved=JSON.stringify(r);assert.equal(protectedCareerStepAllowed(r,a,b),false);
  assert.throws(()=>clock.beginProtectedHouseholdCareerTime(r,a,b),/protected-career-scope/);
  assert.throws(()=>progressProtectedCareerWork(r,a,b),/protected-career-scope/);
  assert.equal(JSON.stringify(r),saved);
 }
 for(const run of [()=>clock.beginProtectedHouseholdCareerTime(root,before,before+.3,{}),
  ()=>progressProtectedCareerWork(root,before,before+.3,{})]){
  const saved=JSON.stringify(root);assert.throws(run,/protected-career-scope/);assert.equal(JSON.stringify(root),saved);
 }
 const store=root.shop;root.shop=null;
 const broken=JSON.stringify(root);assert.throws(()=>protectedPhase(root,before,before+.3),/protected-career-scope/);
 assert.equal(JSON.stringify(root),broken);root.shop=store;
 const actor=savedResidentActor(root,id);actor.minutes+=1;
 const drift=JSON.stringify(root);assert.throws(()=>protectedPhase(root,before,before+.3),/protected-career-scope/);assert.equal(JSON.stringify(root),drift);
});

test('WORLD-04 B3.1 protected pending pause is an exact no-op at either supported player speed',()=>{
 const {root,ids:[id]}=fixture();hire(root,id);pending(root,id);
 for(const speed of [1,3]){
  root.paused=true;root.speed=speed;
  for(const id of residentIdsForSimulation(root)){const a=savedResidentActor(root,id);a.paused=true;a.speed=speed;}
  const saved=JSON.stringify(root);
  assert.deepEqual(protectedPhase(root,root.minutes,root.minutes+.3),[]);assert.equal(JSON.stringify(root),saved);
  assert.deepEqual(progressProtectedCareerWork(root,root.minutes,root.minutes+.3),[]);assert.equal(JSON.stringify(root),saved);
 }
});

test('WORLD-04 B3.1 inactive employed identities and a separate native household cannot receive protected phase effects',()=>{
 const {root,ids:[id]}=fixture(true),other=fixture().root;
 hire(root,id);const c=root.careerSystem.byResident[id],shift=nextCareerShift(root.calendar,c,root.minutes);
 const selected=snapshotIndependentHousehold(root),outside=JSON.stringify(snapshotIndependentHousehold(other));
 const legacy=copy(root.careerSystem.byResident.alex),archived=copy(selected.people.alex),money=root.shop.credits;
 assert.ok(legacy,'actual move-out retains career history for the inactive person');
 at(root,shift.start-60);const result=finish(root,shift.end);
 assert.equal(result.events.filter(e=>e.type==='salary').length,1);
 assert.deepEqual(root.careerSystem.byResident.alex,legacy);
 assert.deepEqual(snapshotIndependentHousehold(root).people.alex,archived);
 assert.equal(root.financialHistory.entries.filter(e=>e.kind==='salary'&&e.actorId==='alex').length,0);
 assert.equal(root.financialHistory.entries.filter(e=>e.kind==='salary'&&e.actorId===id).length,1);
 assert.ok(root.shop.credits>money);assert.equal(JSON.stringify(snapshotIndependentHousehold(other)),outside);
});


test('WORLD-04 B3.1 actual skipped native shifts retain the complete existing last-shift schema and strict inverse',()=>{
 const {root,ids:[id]}=fixture();hire(root,id);pending(root,id);
 const contract=root.careerSystem.byResident[id],money=root.shop.credits,history=copy(root.financialHistory);
 assert.equal(contract.lastShift.outcome,'missed');assert.equal(contract.lastShift.workMode,'normal');
 assert.equal(contract.lastShift.workReport,null);assert.equal(contract.lastShift.incident,null);
 assert.equal(contract.lastShift.salary,0);assert.equal(contract.lastShift.workedMinutes,0);
 const restored=cold(root);assert.deepEqual(snapshotIndependentHousehold(restored),snapshotIndependentHousehold(root));
 assert.equal(root.shop.credits,money);assert.deepEqual(root.financialHistory,history);
});
