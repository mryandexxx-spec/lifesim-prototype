// Regression for an actual native career checkpoint rejection after payroll.
// Exact synthetic work-valid A, seed101, previously reproduced at native step59.
import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes,upgradeIndependentCheckpointForTravel} from '../src/independent-migration-stage.js';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {bindIndependentCareerScope,restoreCareerSystem} from '../src/career-state.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {captureEconomyIntent,projectEconomyIntent,adoptEconomyIntent} from '../src/city/economy-owner.js';
import {WORK_INCIDENT_CATALOG} from '../src/career-incidents.js';
import {restoreProfessionalGoals} from '../src/career-goals.js';

const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const DT=.30;
test('native .30 career settlement, positive authored proof and scoped deliveries survive strict inverse and replay',()=>{
  let state=(101^0xa51ce101)>>>0,draws=0;
  const previousRandom=Math.random;
  Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;draws++;return state/4294967296;};
  try{
    const date='2026-11-23',top=ok(createNeighborhoodTopology());
    let r=loadHousehold(copy(newHousehold(date)),date);
    setHouseholdAutonomy(r,false);r.shop.credits=5000;r.kitchen.pantry.grains=3;
    r.minutes=900;r.otherSim.minutes=900;r=loadHousehold(copy(r),date);
    const source=JSON.stringify(r),map=new Map([['source',source]]);
    const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>{assert.equal(k,'candidate');map.set(k,v);}};
    const session=openIndependentStorageSession(storage,'source','candidate');
    assert.equal(session.status,'ready',session.reason);ok(session.write());
    r=ok(upgradeIndependentCheckpointForTravel(session.root,top.spatial)).root;
    r.careerSystem.nextEmploymentId=1;
    r.careerSystem=ok(acceptCareerOffer(r,'alex','editorial')).careerSystem;
    const shift=nextCareerShift(r.calendar,r.careerSystem.byResident.alex,r.minutes);
    assert.equal(shift.id,'e1@0@960');assert.equal(shift.end,1500);
    const tick=root=>advanceHouseholdRuntime(root,DT,null,captureNativeEffectOwner(root,top));
    let prep=0;
    while(Math.floor(r.minutes)<shift.end-18&&prep<4000){const t=r.minutes;tick(r);assert.equal(r.minutes,t+DT);prep++;}
    assert.equal(Math.floor(r.minutes),shift.end-18);
    assert.equal(r.careerSystem.byResident.alex.currentShift?.phase,'working');
    const orders={};
    for(const [type,itemId] of [['home','legacy.plant'],['pantry','grains']]){
      const owner=captureNativeEffectOwner(r,top),token=captureEconomyIntent(r,'alex',top.mapping,{type,itemId},owner);
      assert.ok(token);const proposal=ok(projectEconomyIntent(token,r,top.mapping));
      assert.ok(adoptEconomyIntent(token,r,top.mapping,proposal));
      orders[type]=proposal.tx.order;assert.equal(orders[type].dueAt,shift.end);
    }
    const beforeCredits=r.shop.credits,beforeGrains=r.kitchen.pantry.grains;
    const initial=ok(prepareIndependentCheckpointWrite(r));
    const replay=ok(restoreIndependentCheckpointBytes(initial.bytes,{spatial:top.spatial})).root;
    assert.deepEqual(snapshotIndependentHousehold(replay),snapshotIndependentHousehold(r));
    const stamp={state,draws};
    function window(root){
      const events=[],steps=[];
      for(let i=0;i<80;i++){
        const before=root.minutes,emitted=tick(root)??[];
        assert.equal(root.minutes,before+DT);
        // Pure comparison does not silently adopt a sanitized career system.
        const liveBytes=JSON.stringify(snapshotIndependentHousehold(root));
        assert.deepEqual(bindIndependentCareerScope(root),root.careerSystem,'career inverse at native step '+i);
        assert.equal(JSON.stringify(snapshotIndependentHousehold(root)),liveBytes);
        if(emitted.some(e=>e.type==='salary')){
          const checkpoint=ok(prepareIndependentCheckpointWrite(root));
          assert.deepEqual(snapshotIndependentHousehold(ok(restoreIndependentCheckpointBytes(checkpoint.bytes,{spatial:top.spatial})).root),snapshotIndependentHousehold(root));
          steps.push(i);
        }
        events.push(...emitted);
      }
      assert.deepEqual(steps,[59]);
      assert.equal(events.filter(x=>x.type==='salary').length,1);
      const salary=root.financialHistory.entries.filter(e=>e.kind==='salary'&&e.actorId==='alex');
      assert.equal(salary.length,1);assert.equal(salary[0].id,'salary:'+shift.id);assert.ok(salary[0].delta>0);
      assert.equal(salary[0].ownedEffect.cityId,top.catalog.cityId);
      assert.equal(salary[0].ownedEffect.householdId,top.mapping.householdId);
      assert.equal(root.shop.credits,beforeCredits+salary[0].delta);
      assert.equal(root.homeMarket.orders.length,0);assert.equal(root.kitchen.pantryDeliveries.length,0);
      assert.equal(root.world.furniture.instances.filter(x=>x.instanceId===orders.home.instanceId&&x.location==='storage').length,1);
      assert.equal(root.kitchen.pantry.grains,beforeGrains+orders.pantry.units);
      assert.equal(root.careerSystem.settlementIds.filter(x=>x===shift.id).length,1);
      const story=root.careerSystem.incidentHistory.alex.find(x=>x.id===shift.id+'#work');
      assert.ok(story&&story.performanceDelta>0);
      assert.equal(story.scenarioId,'pf09b-editorial-correction');
      assert.equal(Number.isInteger(story.at),false);
      const proof=root.careerSystem.professionalGoals.byResident.alex.editorial.scenes[story.scenarioId];
      assert.deepEqual(proof,{receiptId:story.id,at:story.at});
      const final=ok(prepareIndependentCheckpointWrite(root));
      assert.deepEqual(snapshotIndependentHousehold(ok(restoreIndependentCheckpointBytes(final.bytes,{spatial:top.spatial})).root),snapshotIndependentHousehold(root));
      return {events,layout:JSON.parse(final.bytes).layout,bytes:final.bytes,proof:copy(proof),story:copy(story),salary:copy(salary[0])};
    }
    const actual=window(r),end={state,draws};
    state=stamp.state;draws=stamp.draws;
    const repeated=window(replay);
    assert.deepEqual(repeated.events,actual.events);assert.deepEqual(repeated.layout,actual.layout);assert.deepEqual({state,draws},end);
    // Proof survives the bounded story journal rotating, without adding a goal.
    const historical=copy(r.careerSystem);historical.incidentHistory.alex=[];
    const historyRestored=restoreCareerSystem(historical);
    assert.deepEqual(historyRestored.professionalGoals.byResident.alex.editorial,r.careerSystem.professionalGoals.byResident.alex.editorial);
    // Actual final saved state, resumed: no salary/delivery replay.
    const resumed=ok(restoreIndependentCheckpointBytes(actual.bytes,{spatial:top.spatial})).root;
    const balance=resumed.shop.credits,finance=copy(resumed.financialHistory.entries);
    for(let i=0;i<10;i++)tick(resumed);
    assert.equal(resumed.shop.credits,balance);assert.deepEqual(resumed.financialHistory.entries,finance);
    assert.equal(resumed.world.furniture.instances.filter(x=>x.instanceId===orders.home.instanceId).length,1);
    assert.deepEqual(resumed.careerSystem.professionalGoals.byResident.alex.editorial.scenes[actual.story.scenarioId],actual.proof);
    ok(prepareIndependentCheckpointWrite(resumed));
    assert.equal(map.get('source'),source);
    console.log(JSON.stringify({kind:'CAREER_NATIVE_INVERSE_REGRESSION',case:'work-valid-A-101',settlementStep:59,salary:actual.salary.delta,scene:actual.story.scenarioId,at:actual.proof.at,strictReplay:true,sourceUnchanged:true}));
  }finally{Math.random=previousRandom;}
});

test('restore only bounded authored scene proofs and finite nonnegative native timestamps',()=>{
  const root=newHousehold('2026-11-23');
  root.careerSystem=ok(acceptCareerOffer(root,'alex','editorial')).careerSystem;
  const system=root.careerSystem,career='editorial',scene='pf09b-editorial-correction';
  assert.ok(WORK_INCIDENT_CATALOG[career].some(x=>x.id===scene));
  const raw={schema:1,byResident:{alex:{editorial:{shifts:1,shiftReceipts:['e1@0@960'],scenes:{},awarded:{}}},mira:{}}};
  const item=raw.byResident.alex.editorial,proof={receiptId:'e1@0@960#work',at:1499.999999999909};
  item.scenes[scene]=proof;item.scenes.legacy={receiptId:'e1@1@2400#work',at:2400};
  item.scenes.unknown={...proof};
  const good=restoreProfessionalGoals(raw,system).byResident.alex.editorial;
  assert.deepEqual(good.scenes,{legacy:item.scenes.legacy,[scene]:proof});
  assert.deepEqual(good.awarded,{});
  for(const at of [-1,Infinity,NaN,null,'1500',5256000001]){
    item.scenes[scene]={...proof,at};
    assert.equal(restoreProfessionalGoals(raw,system).byResident.alex.editorial.scenes[scene],undefined);
  }
  item.scenes[scene]={...proof,receiptId:'fabricated'};
  assert.equal(restoreProfessionalGoals(raw,system).byResident.alex.editorial.scenes[scene],undefined);
});
