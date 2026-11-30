import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold} from '../src/household.js';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {createCalendar,calendarAt} from '../src/calendar-core.js';
import {addCalendarEvent,expandCalendarEvents} from '../src/calendar-events.js';
import {calendarProjection,calendarDaySegments,calendarProjectionConflicts} from '../src/calendar-projection.js';
import {applyFamilyPhoneChange} from '../src/family-plans-ui.js';
import {hireCareer} from '../src/career-state.js';
import {recordBiographyCareer,recordBiographySocial,biographyPairBefore} from '../src/life-biography.js';
import {applySocialEvent} from '../src/social-graph.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const event=(date,more={})=>({title:'Личное',date,start:600,end:660,participants:['alex'],repeat:'none',...more});
test('LS10 C2 no loss under dense month, stable chronological limit and unchanged save',()=>{
 let r=newHousehold('2026-11-30');r.calendar=createCalendar('2026-11-30');
 for(let i=0;i<256;i++)r.calendar=addCalendarEvent(r.calendar,event('2026-11-30',{repeat:'daily',start:i,end:i+1}));
 const before=clone(r),rows=calendarProjection(r,'2026-11-30','2026-12-29').filter(x=>x.source==='personal');
 assert.equal(rows.length,7680);assert.equal(new Set(rows.map(x=>x.key)).size,7680);
 assert.equal(rows[255].start,255);assert.equal(rows[256].start,1440);
 assert.equal(expandCalendarEvents(r.calendar,'2026-11-30','2026-12-29',{limit:3})[2].start,2);
 assert.deepEqual(clone(r),before);assert.deepEqual(calendarProjection(r,'2026-11-30','2027-03-01'),[]);
});
test('LS10 C2 cross-midnight family plans keep one ID across revision, cancellation and reload',()=>{
 let r=withPopulation();r.calendar=createCalendar('2026-11-30');
 const start=(Math.floor(r.minutes/1440)+1)*1440-30;
 const a=calendarAt(r.calendar,start).iso,b=calendarAt(r.calendar,start+60).iso;
 assert.ok(applyFamilyPhoneChange(r,'alex',{type:'propose',activity:'meal',peers:['mira','resident_3','resident_4'],start,end:start+90},()=>true).ok);
 const rows=()=>calendarProjection(r,a,b).filter(x=>x.source==='family-plan');
 const p=rows()[0];assert.equal(p.status,'proposed');assert.equal(p.participants.length,4);
 assert.equal(calendarDaySegments(r,rows(),a)[0].dayEnd,1440);assert.equal(calendarDaySegments(r,rows(),b)[0].key,p.key);
 assert.equal(calendarDaySegments(r,rows(),b)[0].dayEnd,60);
 assert.equal(calendarProjection(r,a,b,{residentId:'resident_3'}).filter(x=>x.source==='family-plan').length,1);
 for(const id of ['mira','resident_3','resident_4'])assert.ok(applyFamilyPhoneChange(r,id,{type:'respond',id:p.id,revision:p.revision,decision:'accept'},()=>true).ok);
 assert.equal(rows()[0].status,'agreed');
 assert.ok(applyFamilyPhoneChange(r,'mira',{type:'revise',id:p.id,revision:1,start:start+10,end:start+100},()=>true).ok);
 assert.equal(rows()[0].key,p.key);assert.equal(rows()[0].revision,2);assert.equal(rows()[0].status,'proposed');
 assert.deepEqual(calendarProjectionConflicts(rows(),{key:'test',start,end:start+50,participants:['resident_3']}).map(x=>x.severity),['tentative']);
 assert.ok(applyFamilyPhoneChange(r,'alex',{type:'respond',id:p.id,revision:2,decision:'decline'},()=>true).ok);
 r=loadHousehold(clone(r));assert.equal(rows()[0].status,'cancelled');assert.equal(rows()[0].readonly,true);
 assert.deepEqual(calendarProjectionConflicts(rows(),{key:'test',start,end:start+50,participants:['resident_3']}),[]);
 assert.equal(r.calendar.events?.length??0,0);
});
test('LS10 C2 actual hiring fact, career and holiday sources coexist, no fabricated anniversary',()=>{
 let r=newHousehold('2026-11-30');r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);
 assert.ok(recordBiographyCareer(r,'alex','hire'));const iso=calendarAt(r.calendar,r.minutes).iso;
 const rows=calendarProjection(r,iso,iso);assert.equal(rows.filter(x=>x.source==='biography'&&x.status==='fact').length,1);
 assert.equal(calendarProjection(r,iso,iso,{residentId:'mira'}).some(x=>x.source==='biography'),false);
 assert.equal(calendarProjection(r,'2027-11-30').some(x=>x.source==='anniversary'),false);
 assert.ok(calendarProjection(r,'2027-01-01').some(x=>x.source==='holiday'));
 assert.ok(calendarProjection(r,iso,'2026-12-15').some(x=>x.source==='career'));
});
test('LS10 C2 genuine mutual friendship milestone deduplicated and future commemoration distinct',()=>{
 let r=newHousehold('2026-11-30'),seq=0;
 for(let day=0;day<8;day++){r.minutes+=1440;for(const type of ['talk','conversation.talk','friend.confide']){
  const before=biographyPairBefore(r,'alex','mira');
  const receipt=applySocialEvent(r.socialGraph,{type,actorId:'alex',targetId:'mira',at:r.minutes,token:'ls10-'+seq++});
  assert.ok(receipt);recordBiographySocial(r,receipt,before);
 }}
 const f=r.lifeBiography.byResident.alex.friendship,iso=f.date;
 const rows=calendarProjection(r,iso).filter(x=>x.source==='biography');
 assert.equal(rows.length,1);assert.deepEqual(rows[0].participants,['alex','mira']);
 const next=String(Number(iso.slice(0,4))+1)+iso.slice(4);
 const ann=calendarProjection(r,next).filter(x=>x.source==='anniversary');
 assert.equal(ann.length,1);assert.equal(ann[0].status,'commemoration');assert.equal(ann[0].years,1);
});
