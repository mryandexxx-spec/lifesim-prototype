import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync,renameSync} from 'node:fs';
import {citySocialLineageFixture,ok,nativeSocialOracle,hash,topology,raw} from './world-04-social-lineage-fixture.mjs';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {queueAddressedSocial} from '../src/resident-social-runtime.js';
import {enqueueAction} from '../src/action-queue.js';
import {dispatchAdditionalResidentQueues} from '../src/resident-activity-runtime.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {projectCityOwnerLayouts} from '../src/city/city3-owner-state.js';
import {prepareCity3CurrentEnvelope} from '../src/city/city3-envelope.js';
import {qualifyCompactMixedOwner} from '../src/independent-migration-stage.js';

test('WORLD-04 prepare four native homes with three distinct neighbor roles',async t=>{
 const path=process.env.WORLD_BANK_REPORT,r={factory:{},scopes:[],packets:{}};
 function save(){if(path){writeFileSync(path+'.tmp',JSON.stringify(r));renameSync(path+'.tmp',path);}}
 try{
  const b=await citySocialLineageFixture(t,{originCounter:100,mixed:true},progress=>{Object.assign(r.factory,progress);save();});
  assert.equal(b.preparationStorage.boundWrites,7);assert.equal(b.preparationStorage.sourceWrites,0);
  assert.ok(b.session.retire());
  const {source,selected,predecessor,layouts,owners,cityState}=b;
  r.initial={source,selected,predecessor,layouts,owners,cityState};save();
  const byLot=id=>owners.find(f=>f.address.lotId===id);
  const a=byLot('birch-court'),b2=byLot('sage-cottage'),c=byLot('sun-court');
  const employed=nativeSocialOracle(a),social=nativeSocialOracle(b2),care=nativeSocialOracle(c);
  const aid=a.address.householdId,bid=b2.address.householdId,cid=c.address.householdId;
  r.roles={[aid]:'career',[bid]:'social',[cid]:'care'};
  employed.careerSystem.nextEmploymentId=cityState.registry.allocators.nextEmploymentId;
  const offer=ok(acceptCareerOffer(employed,a.ids[0],'editorial'));
  employed.careerSystem=offer.careerSystem;r.offer=offer;save();
  r.invite=queueAddressedSocial(social,...b2.ids,'talk');assert.equal(r.invite.seq,1);
  r.task=enqueueAction(care.actionQueues,c.ids[0],{type:'object',actionId:'shower',targetInstanceId:'compact-shower-1'});
  assert.equal(r.task.seq,1);save();
  const sample=()=>({...layouts,[aid]:snapshotIndependentHousehold(employed),
   [bid]:snapshotIndependentHousehold(social),[cid]:snapshotIndependentHousehold(care)});
  function project(name,input){
   const packet=r.packets[name]={input};save();
   const made=packet.made=projectCityOwnerLayouts(selected,JSON.stringify(cityState),input,topology);save();
   assert.deepEqual(ok(made).layouts,input);
   const env=prepareCity3CurrentEnvelope(predecessor,made.bytes,topology);
   if(!env.ok){packet.failure=env;save();}
   packet.bound=ok(env).bytes;assert.deepEqual(env.parsed.layouts,input);
   packet.seal=hash(packet.bound);save();
  }
  function scope(f,l){
   const result=qualifyCompactMixedOwner(raw(l),{topology,address:f.address,after:480.3});
   r.scopes.push({address:f.address,result});save();return result;
  }
  const pending=sample();project('pending',pending);
  assert.equal(scope(c,pending[cid]).reason,'checkpoint-mixed-scope');
  r.dispatch=dispatchAdditionalResidentQueues(care);save();
  assert.equal(r.dispatch.length,1);assert.equal(r.dispatch[0].residentId,c.ids[0]);
  const active=sample(),action=active[cid].people[c.ids[0]].actor.action;
  assert.equal(action.id,'shower');assert.equal(action.phase,'walking');
  project('active',active);
  for(const f of [a,b2,c]){
   const id=f.address.householdId;
   assert.equal(ok(scope(f,active[id])).domain,r.roles[id]);
  }
  b.unchanged();
  r.result='MIXED_SETUP';save();
 }catch(e){r.failure=e.stack;save();throw e;}
});
