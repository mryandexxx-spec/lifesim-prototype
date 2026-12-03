import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,tickHousehold,residentAutonomousChoice} from '../src/household.js';
import {getPair} from '../src/social-graph.js';
import {newPhoneCalls,restorePhoneCalls,phoneContactStatus,startPhoneCall,
  progressPhoneCalls,cancelPhoneCall,CALL_DURATION,CALL_COOLDOWN} from '../src/phone-calls.js';
import {PHONE_APPS,phoneAppRoute} from '../src/phone-app-registry.js';

const idle=()=>{const root=newHousehold('2026-11-22');root.autonomy.enabled=false;
  root.otherSim.autonomy.enabled=false;return root;};
test('G app registry retains four original routes plus approved sports extension',()=>{
  assert.deepEqual(PHONE_APPS.map(x=>x.id),['work','food','finance','calls','sports','family','notifications']);
  assert.equal(phoneAppRoute('work'),'work');
  assert.equal(phoneAppRoute('invalid'),'home');
  assert.equal(PHONE_APPS.find(x=>x.id==='food').label,'Блин’Ставка');
});
test('G old v1 save migration adds only sanitized optional phone calls',()=>{
  const root=idle(),raw=JSON.parse(JSON.stringify(root));delete raw.phoneCalls;
  const restored=loadHousehold(raw);
  assert.equal(restored.version,1);
  assert.deepEqual(restored.phoneCalls,newPhoneCalls());
  assert.equal(restored.shop.credits,root.shop.credits);
  assert.equal(restored.actionQueues.schema,root.actionQueues.schema);
  assert.deepEqual(restorePhoneCalls({schema:1,nextId:-2,active:{id:-9},lastCompletedAt:Infinity},500),newPhoneCalls());
});
test('G calling an idle partner connects remotely; completion gives bounded gain and only one receipt',()=>{
  const s=idle(),wallet=s.shop.credits,position={...s.otherSim.position};
  s.needs.social=70;s.otherSim.needs.social=50;
  const before=s.relationship.affinity;
  const beforeGraph=getPair(s.socialGraph,'alex','mira').views.alex.friendship;
  assert.equal(startPhoneCall(s,'alex','mira').ok,true);
  assert.equal(s.phoneCalls.active.endAt-s.phoneCalls.active.startedAt,CALL_DURATION);
  assert.equal(residentAutonomousChoice(s,'mira'),null);
  assert.equal(progressPhoneCalls(s,s.minutes+CALL_DURATION-.01).length,0);
  s.minutes+=CALL_DURATION;
  const events=progressPhoneCalls(s,s.minutes);
  assert.equal(events.length,1);
  assert.equal(events[0].type,'phone-call');
  assert.equal(s.needs.social,76);
  assert.equal(s.otherSim.needs.social,56);
  assert.equal(s.relationship.affinity,before+1);
  assert.equal(getPair(s.socialGraph,'alex','mira').views.alex.friendship,beforeGraph+1);
  assert.deepEqual(s.otherSim.position,position);
  assert.equal(s.shop.credits,wallet);
  assert.equal(s.phoneCalls.receipts.length,1);
  assert.equal(progressPhoneCalls(s,s.minutes+5).length,0);
  assert.equal(s.phoneCalls.receipts.length,1);
  assert.equal(startPhoneCall(s,'mira','alex').reason,'cooldown');
  s.minutes+=CALL_COOLDOWN;
  assert.equal(startPhoneCall(s,'mira','alex').ok,true);
});
test('G calls during working shift do not change salary/attendance, while returning and mandatory choices block',()=>{
  const s=idle();
  s.careerSystem.byResident.alex={currentShift:{phase:'working'}};
  assert.equal(phoneContactStatus(s,'alex').ok,true);
  assert.equal(startPhoneCall(s,'alex','mira').ok,true);
  s.phoneCalls.active=null;
  s.careerSystem.byResident.alex.currentShift.phase='returning';
  assert.equal(phoneContactStatus(s,'alex').reason,'returning');
  s.careerSystem.byResident.alex.currentShift.phase='working';
  s.recruitmentSystem.byResident.mira={phase:'interview_active'};
  assert.equal(phoneContactStatus(s,'mira').reason,'mandatory-choice');
});
test('G manual queue and ongoing household action refuse calls without deleting them',()=>{
  const s=idle();
  s.actionQueues.byResident.alex.push({seq:1,type:'object',actionId:'seat',targetInstanceId:'test'});
  const before=JSON.stringify(s.actionQueues);
  assert.equal(startPhoneCall(s,'alex','mira').ok,false);
  assert.equal(JSON.stringify(s.actionQueues),before);
  s.actionQueues.byResident.alex=[];
  s.otherSim.action={id:'move',phase:'walking'};
  assert.equal(startPhoneCall(s,'alex','mira').reason,'busy');
});
test('G interrupted, paused and restored calls never grant social rewards',()=>{
  const s=idle();s.needs.social=40;s.otherSim.needs.social=40;
  assert.equal(startPhoneCall(s,'alex','mira').ok,true);
  s.paused=true;
  assert.deepEqual(progressPhoneCalls(s,s.minutes+CALL_DURATION+1),[]);
  s.paused=false;
  const saved=loadHousehold(JSON.parse(JSON.stringify(s)));
  assert.ok(saved.phoneCalls.active);
  assert.equal(cancelPhoneCall(saved).ok,true);
  assert.deepEqual(progressPhoneCalls(saved,s.minutes+CALL_DURATION+1),[]);
  assert.equal(saved.phoneCalls.receipts.length,0);
  assert.equal(saved.needs.social,40);
  assert.equal(saved.otherSim.needs.social,40);
});
test('G time-based canonical household tick completes exactly once with pause and 3x independent of frame duration',()=>{
  const s=idle();
  assert.equal(startPhoneCall(s,'alex','mira').ok,true);
  s.paused=true;
  const before=JSON.stringify(s);
  tickHousehold(s,10);
  assert.equal(JSON.stringify(s),before);
  s.paused=false;s.speed=3;
  const out=tickHousehold(s,CALL_DURATION);
  assert.ok(out.some(e=>e.type==='phone-call'));
  assert.equal(s.phoneCalls.receipts.length,1);
  assert.equal(tickHousehold(s,1).filter(e=>e.type==='phone-call').length,0);
});


import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor} from '../src/household.js';
import {getDirectedView,markAcquainted} from '../src/social-graph.js';
import {enqueueAction} from '../src/action-queue.js';
test('CAS addressed calls settle only actual extra pair and keep v1 receipt across reload',()=>{
 let r=withPopulation();const ids=['resident_3','resident_4'];
 for(const id of ids)getActor(r,id).needs.social=50;
 const legacy=structuredClone(r.relationship),alex=r.needs.social,mira=r.otherSim.needs.social;
 assert.ok(markAcquainted(r.socialGraph,ids[0],ids[1],r.minutes));
 const before=getDirectedView(r.socialGraph,ids[0],ids[1]).friendship;
 assert.ok(startPhoneCall(r,...ids).ok);
 r=loadHousehold(structuredClone(r));assert.equal(r.phoneCalls.active.from,ids[0]);
 assert.equal(r.phoneCalls.active.to,ids[1]);
 r.minutes+=CALL_DURATION;
 assert.equal(progressPhoneCalls(r).length,1);
 assert.equal(getDirectedView(r.socialGraph,ids[0],ids[1]).friendship,Math.min(100,before+1));
 for(const id of ids)assert.equal(getActor(r,id).needs.social,56);
 assert.equal(r.needs.social,alex);assert.equal(r.otherSim.needs.social,mira);
 assert.deepEqual(r.relationship,legacy);
 r=loadHousehold(structuredClone(r));assert.equal(r.phoneCalls.receipts.length,1);
 assert.equal(r.phoneCalls.receipts[0].to,ids[1]);assert.equal(progressPhoneCalls(r).length,0);
 assert.equal(startPhoneCall(r,'alex',ids[0]).reason,'cooldown');
});
test('CAS mixed pair calls respect queue, other dwelling and cancellation',()=>{
 let r=withPopulation({fourthAtHome:false});
 assert.equal(startPhoneCall(r,'resident_3','resident_4').reason,'invalid-resident');
 assert.equal(startPhoneCall(r,'resident_3','resident_3').reason,'invalid-resident');
 assert.equal(startPhoneCall(r,'resident_3','resident_99').reason,'invalid-resident');
 const a=getActor(r,'resident_3');
 assert.ok(enqueueAction(r.actionQueues,'resident_3',{type:'move',x:a.position.x,z:a.position.z}));
 assert.equal(startPhoneCall(r,'alex','resident_3').reason,'busy');
 r.actionQueues.byResident.resident_3=[];
 assert.ok(startPhoneCall(r,'alex','resident_3').ok);
 r.population.linksByResident.resident_3.dwellingId='dwelling_2';
 r.minutes+=CALL_DURATION;assert.deepEqual(progressPhoneCalls(r),[]);
 assert.equal(r.phoneCalls.active,null);assert.equal(r.phoneCalls.receipts.length,0);
});


import {canStartSocial,startSocial} from '../src/relationships.js';
import {queueAddressedSocial,dispatchAddressedSocial} from '../src/resident-social-runtime.js';
import {pendingActions} from '../src/action-queue.js';
test('F3F overlapping incoming social invitation waits for an active call, preserving native FIFO and reward',()=>{
 let r=withPopulation();
 assert.ok(startPhoneCall(r,'alex','resident_3').ok);
 assert.equal(canStartSocial(r,'talk','alex'),false);
 assert.ok(queueAddressedSocial(r,'mira','resident_3','talk'));
 assert.equal(dispatchAddressedSocial(r),false);assert.equal(r.additionalSocial,null);
 const queue=structuredClone(pendingActions(r.actionQueues,'mira'));
 r=loadHousehold(structuredClone(r));assert.equal(dispatchAddressedSocial(r),false);
 assert.deepEqual(pendingActions(r.actionQueues,'mira'),queue);
 assert.ok(tickHousehold(r,CALL_DURATION).some(e=>e.type==='phone-call'));
 assert.equal(r.phoneCalls.receipts.length,1);assert.equal(r.additionalSocial,null);
 assert.deepEqual(pendingActions(r.actionQueues,'mira'),queue);
});
test('F3F disjoint legacy social and extra phone call share clock without interrupting either pair',()=>{
 for(const phoneFirst of [true,false]){
  let r=withPopulation();const ids=['resident_3','resident_4'];
  const startTalk=()=>startSocial(r,'talk','alex',r.position);
  if(phoneFirst){assert.ok(startPhoneCall(r,...ids).ok);assert.ok(startTalk());}
  else{assert.ok(startTalk());assert.ok(startPhoneCall(r,...ids).ok);}
  assert.ok(r.socialAction);assert.ok(r.phoneCalls.active);
  r=loadHousehold(structuredClone(r));assert.ok(r.socialAction);assert.ok(r.phoneCalls.active);
  const legacy=structuredClone(r.relationship),session=structuredClone(r.socialAction);
  r.minutes+=CALL_DURATION;assert.equal(progressPhoneCalls(r).length,1);
  assert.deepEqual(r.relationship,legacy);assert.deepEqual(r.socialAction,session);
  assert.equal(r.phoneCalls.receipts.length,1);
 }
});
test('F3F contradictory legacy overlap in saved session is dropped without double rewards',()=>{
 const r=withPopulation();assert.ok(startPhoneCall(r,'alex','resident_3').ok);
 const raw=structuredClone(r);raw.socialAction={kind:'talk',initiator:'alex',partner:'mira',target:{...r.position},phase:'walking',elapsed:0,automatic:false};
 const restored=loadHousehold(raw);assert.equal(restored.socialAction,null);assert.ok(restored.phoneCalls.active);
 assert.equal(restored.phoneCalls.receipts.length,0);
});

import {DEVICE_GRID,DEVICE_DOCK,createPhoneRoutes,deviceApps} from '../src/phone-device-ui.js';
import {createCareerPhoneUI} from '../src/career-phone-ui.js';
test('UX3-09 device has exactly the seven canonical routes, no duplicate dock apps',()=>{
 assert.equal(typeof createCareerPhoneUI,'function');
 assert.deepEqual([...DEVICE_GRID,...DEVICE_DOCK],['work','food','sports','family','calls','finance','notifications']);
 assert.deepEqual([...deviceApps(DEVICE_GRID),...deviceApps(DEVICE_DOCK)].map(x=>x.id).sort(),PHONE_APPS.map(x=>x.id).sort());
});
test('UX3-09 route history is bounded, direct back closes and Home resets',()=>{
 const r=createPhoneRoutes();assert.equal(r.reset('finance'),'finance');assert.equal(r.back(),null);
 r.reset();r.push('work');r.push('food');assert.equal(r.back(),'work');assert.equal(r.back(),'home');assert.equal(r.back(),null);
 r.push('work');assert.equal(r.home(),'home');assert.equal(r.back(),null);
 assert.equal(r.reset('invalid'),'home');for(let i=0;i<50;i++)r.push(i%2?'work':'food');let n=0;while(r.back()!==null)n++;assert.ok(n<=7);r.clear();assert.equal(r.back(),null);
});
