import test from 'node:test';import assert from 'node:assert/strict';
import {newHousehold,loadHousehold} from '../src/household.js';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {calendarAt} from '../src/calendar-core.js';
import {familyPhoneView,familyPhoneWindow,applyFamilyPhoneChange,familyCalendarProjection} from '../src/family-plans-ui.js';
import {phoneAppRoute} from '../src/phone-app-registry.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const make=()=>{const r=newHousehold('2026-11-30');r.paused=true;return r;};
const cmd=(r,peers=['mira'])=>({type:'propose',activity:'meal',peers,start:Math.ceil(r.minutes)+30,end:Math.ceil(r.minutes)+120});
test('C3 phone commands commit only explicit selected resident consent, reschedule resets, history survives',()=>{
 let r=make();assert.equal(phoneAppRoute('family'),'family');assert.equal(familyPhoneView(r,'alex').active.length,0);assert.equal(r.familyPlans,undefined);
 assert.ok(applyFamilyPhoneChange(r,'alex',cmd(r),()=>true).ok);let p=familyPhoneView(r,'mira').active[0];assert.equal(p.canAccept,true);assert.equal(familyPhoneView(r,'alex').active[0].canAccept,false);
 assert.ok(applyFamilyPhoneChange(r,'mira',{type:'respond',id:p.id,revision:p.revision,decision:'accept'},()=>true).ok);
 assert.equal(familyCalendarProjection(r)[0].status,'agreed');assert.equal(familyCalendarProjection(r)[0].id,p.id);
 assert.ok(applyFamilyPhoneChange(r,'mira',{type:'revise',id:p.id,revision:p.revision,start:p.start+10,end:p.end+10},()=>true).ok);
 p=familyPhoneView(r,'alex').active[0];assert.equal(p.canAccept,true);assert.equal(p.revision,2);
 assert.equal(applyFamilyPhoneChange(r,'alex',{type:'respond',id:p.id,revision:1,decision:'accept'},()=>true).ok,false);
 assert.ok(applyFamilyPhoneChange(r,'alex',{type:'respond',id:p.id,revision:p.revision,decision:'decline'},()=>true).ok);
 r=loadHousehold(clone(r));assert.equal(familyPhoneView(r,'mira').history[0].status,'cancelled');assert.deepEqual(familyCalendarProjection(r),[]);
});
test('C3 persistence failure restores exact optional state and never grants another resident consent',()=>{
 const r=make();const before=clone(r);assert.equal(applyFamilyPhoneChange(r,'alex',cmd(r),()=>false).ok,false);assert.deepEqual(clone(r),before);
 assert.ok(applyFamilyPhoneChange(r,'alex',cmd(r),()=>true).ok);const old=clone(r.familyPlans);const p=old.plans[0];
 assert.equal(applyFamilyPhoneChange(r,'resident_99',{type:'respond',id:p.id,revision:1,decision:'accept'},()=>true).ok,false);
 assert.equal(applyFamilyPhoneChange(r,'mira',{type:'respond',id:p.id,revision:1,decision:'accept'},()=>false).ok,false);assert.deepEqual(r.familyPlans,old);
});
test('C3 4 resident projection, nonmeal group refused and unrelated resident cannot respond',()=>{
 const r=withPopulation();const ids=familyPhoneView(r,'resident_3').ids;assert.equal(ids.length,4);
 assert.equal(applyFamilyPhoneChange(r,'resident_3',{...cmd(r,['alex','mira','resident_4']),activity:'conversation'},()=>true).ok,false);
 assert.ok(applyFamilyPhoneChange(r,'resident_3',cmd(r,['alex','mira','resident_4']),()=>true).ok);const p=familyPhoneView(r,'alex').active[0];assert.equal(p.initiator,'resident_3');assert.equal(p.participants.length,4);
 for(const id of ['alex','mira','resident_4'])assert.ok(applyFamilyPhoneChange(r,id,{type:'respond',id:p.id,revision:1,decision:'accept'},()=>true).ok);
 assert.equal(familyCalendarProjection(r,'resident_4')[0].status,'agreed');
});
test('C3 window uses canonical game date, no device clock; invalid past and malformed inputs rejected',()=>{
 const r=make(),start=Math.ceil(r.minutes)+60,d=calendarAt(r.calendar,start);assert.deepEqual(familyPhoneWindow(r,d.iso,d.time,90),{start,end:start+90});assert.equal(familyPhoneWindow(r,d.iso,'25:00',90),null);assert.equal(familyPhoneWindow(r,'1900-01-01','10:00',90),null);
});
