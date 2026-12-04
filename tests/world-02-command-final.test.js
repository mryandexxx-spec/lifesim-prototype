import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,chooseResidentAction,enableArtMarketPilot,preemptAutomaticForManual} from '../src/household.js';
import {activeResidentActor,activeResidenceIds} from '../src/resident-registry.js';
import {enqueueAction} from '../src/action-queue.js';
import {createLegacyLocalOwnerTopology} from '../src/city/live-owner-read.js';
import {captureLocalCommandOwner,qualifyLocalInteraction,applyLocalSpecialStop,applyLocalAutonomy,commitV1LocalSpecialStop} from '../src/city/command-owner.js';
import {boundFixture,copy,ok} from './world-02-disjoint-sessions-fixture.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {PAINT_ACTIVITY_ID} from '../src/painting.js';
const mapping=createLegacyLocalOwnerTopology().mapping;
const seed=()=>{const r=loadHousehold(copy(newHousehold('2026-11-26')));setHouseholdAutonomy(r,false);return r;};
const object=actionId=>({type:'object',actionId,targetInstanceId:'home-'+actionId+'-1'});
test('COMMAND-FINAL local owner admission: same native scope, typed target, no fallback or foreign actor',()=>{
 for(const r of [seed(),boundFixture('phone-only').root]){
  const t=captureLocalCommandOwner(r,'mira',mapping);assert.ok(t);
  const before=copy(r);
  assert.deepEqual(qualifyLocalInteraction(t,r,mapping,object('bed')),{ok:true,residentId:'mira',command:object('bed')});
  for(const cmd of [{...object('bed'),targetInstanceId:'home-sofa-1'},
    {...object('bed'),targetInstanceId:'home-bed-999'},
    {type:'social',targetId:'resident_999',actionId:'talk'},
    {type:'social',targetId:'mira',actionId:'talk'},
    {type:'pool',poolId:'pool-999',actionId:'swim'},
    {type:'garden',instanceId:'outdoor-999',actionId:'water'}]){
   assert.equal(qualifyLocalInteraction(t,r,mapping,cmd).ok,false);
  }
  assert.equal(captureLocalCommandOwner(r,'resident_999',mapping),null);
  assert.equal(captureLocalCommandOwner(r,'mira',{...mapping,dwellingId:'other-home'}),null);
  assert.equal(qualifyLocalInteraction(t,r,{...mapping},object('bed')).ok,false);
  assert.equal(qualifyLocalInteraction(t,seed(),mapping,object('bed')).ok,false);
  assert.deepEqual(copy(r),before);
 }
});
test('COMMAND-FINAL native paid special stop cancels exact commission, preserves charged materials and other owners',()=>{
 const r=seed(),pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');
 assert.ok(pose);const buy=buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose);
 assert.ok(buy.ok);r.world.furniture=buy.world;r.shop=buy.shop;
 assert.ok(enableArtMarketPilot(r));
 assert.ok(chooseResidentAction(r,'paint',false,'mira',buy.instanceId,PAINT_ACTIVITY_ID,'painting.hills',null,null,null,false,false,'commission',20));
 const t=captureLocalCommandOwner(r,'mira',mapping),a=r.otherSim.action,old=copy(r);
 assert.equal(applyLocalSpecialStop(t,r,mapping,{...a}).ok,false);
 assert.equal(applyLocalSpecialStop(captureLocalCommandOwner(r,'alex',mapping),r,mapping,a).ok,false);
 assert.deepEqual(copy(r),old);
 ok(applyLocalSpecialStop(t,r,mapping,a));
 assert.equal(r.otherSim.action,null);assert.equal(r.otherSim.activitySession,null);
 assert.equal(r.artMarket.byResident.mira.active,null);assert.equal(r.artMarket.byResident.mira.order.status,'cancelled');
 assert.deepEqual(r.shop,old.shop);assert.deepEqual(r.financialHistory,old.financialHistory);
 assert.deepEqual(r.createdWorks,old.createdWorks);assert.deepEqual(r.otherSim.createdWorks,old.otherSim.createdWorks);
 assert.equal(applyLocalSpecialStop(t,r,mapping,a).ok,false);
 const loaded=loadHousehold(copy(r));assert.equal(loaded.artMarket.byResident.mira.order.status,'cancelled');
 assert.deepEqual(loaded.financialHistory,r.financialHistory);
});
test('COMMAND-FINAL manual command does not cancel manual addressed social; explicit stop is exact participant scoped',()=>{
 const {root:r}=boundFixture('social-only'),s=r.additionalSocial;
 assert.ok(s&&!s.automatic);const ids=activeResidenceIds(r),foreign=ids.find(id=>![s.initiator,s.partner].includes(id));
 assert.ok(enqueueAction(r.actionQueues,s.initiator,object('bed')));
 const before=copy(r);
 preemptAutomaticForManual(r,s.initiator);
 assert.equal(r.additionalSocial,s);assert.deepEqual(copy(r),before);
 const t=captureLocalCommandOwner(r,s.partner,mapping);
 assert.equal(applyLocalSpecialStop(captureLocalCommandOwner(r,foreign,mapping),r,mapping,s).ok,false);
 assert.equal(applyLocalSpecialStop(t,r,mapping,{...s}).ok,false);
 assert.deepEqual(copy(r),before);
 ok(applyLocalSpecialStop(t,r,mapping,s));assert.equal(r.additionalSocial,null);
 assert.deepEqual(r.actionQueues,before.actionQueues);assert.deepEqual(r.socialGraph,before.socialGraph);
 assert.equal(applyLocalSpecialStop(t,r,mapping,s).ok,false);
});
test('COMMAND-FINAL local autonomy changes only current household; manual activity and queue survive',()=>{
 const r=seed();assert.ok(chooseResidentAction(r,'bed',false,'mira','home-bed-1'));
 assert.ok(enqueueAction(r.actionQueues,'mira',object('sofa')));
 const t=captureLocalCommandOwner(r,'alex',mapping),action=r.otherSim.action,queue=copy(r.actionQueues),before=copy(r);
 assert.equal(applyLocalAutonomy(t,r,{...mapping},true).ok,false);
 assert.deepEqual(copy(r),before);
 assert.equal(ok(applyLocalAutonomy(t,r,mapping,true)).enabled,true);
 assert.equal(ok(applyLocalAutonomy(t,r,mapping,false)).enabled,false);
 assert.equal(r.otherSim.action,action);assert.deepEqual(r.actionQueues,queue);
});

test('COMMAND-FINAL bound shared stop preserves disjoint phone and all queues; quota, replay, reload',()=>{
 const f=boundFixture('social-first'),r=f.root,session=r.additionalSocial,id=session.partner;
 ok(f.s.write());const before=copy(r),bytes=f.st.map.get(f.bound),token=captureLocalCommandOwner(r,id,mapping);
 f.st.arm('quota');assert.equal(f.s.stopLocalSpecialAction(r,token,mapping,session).reason,'quota');
 assert.deepEqual(copy(r),before);assert.equal(f.st.map.get(f.bound),bytes);assert.equal(f.st.writes(),1);
 f.st.arm('none');ok(f.s.stopLocalSpecialAction(r,token,mapping,session));
 const wanted=copy(before);wanted.additionalSocial=null;
 assert.deepEqual(copy(r),wanted);assert.equal(f.st.writes(),1);
 const restored=openIndependentStorageSession(f.st,f.key,f.bound);assert.equal(restored.status,'ready',restored.reason);
 assert.deepEqual(copy(restored.root),wanted);
 f.st.arm('none');assert.equal(f.s.stopLocalSpecialAction(r,token,mapping,session).ok,false);assert.equal(f.st.writes(),0);
});
test('COMMAND-FINAL V1 structured stop never adopts rejected write, exact confirmed root and replay',()=>{
 const r=seed();assert.ok(chooseResidentAction(r,'bed',false,'mira','home-bed-1'));
 // Native bed remains an ordinary stop, not an overlapping special command.
 const token=captureLocalCommandOwner(r,'mira',mapping),action=r.otherSim.action;
 let writes=0;assert.equal(commitV1LocalSpecialStop(token,r,mapping,action,()=>{writes++;return {ok:true};},()=>assert.fail()).ok,false);
 assert.equal(writes,0);assert.equal(r.otherSim.action,action);
 const pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');assert.ok(pose);
 const buy=buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose);assert.ok(buy.ok);
 r.world.furniture=buy.world;r.shop=buy.shop;r.otherSim.action=null;assert.ok(enableArtMarketPilot(r));
 assert.ok(chooseResidentAction(r,'paint',false,'mira',buy.instanceId,PAINT_ACTIVITY_ID,'painting.hills',null,null,null,false,false,'commission',20));
 const a=r.otherSim.action,t=captureLocalCommandOwner(r,'mira',mapping),before=copy(r);
 assert.equal(commitV1LocalSpecialStop(t,r,mapping,a,()=>({ok:false,reason:'quota'}),()=>assert.fail()).reason,'quota');
 assert.deepEqual(copy(r),before);
 let saved;ok(commitV1LocalSpecialStop(t,r,mapping,a,x=>{saved=copy(x);return {ok:true};},()=>assert.fail()));
 assert.deepEqual(copy(r),saved);assert.equal(r.artMarket.byResident.mira.order.status,'cancelled');
 assert.equal(commitV1LocalSpecialStop(t,r,mapping,a,()=>assert.fail(),()=>assert.fail()).ok,false);
});
