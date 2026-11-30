import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold} from '../src/household.js';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {createCalendar} from '../src/calendar-core.js';
import {addCalendarEvent,editCalendarEvent,changeEventOccurrence,expandCalendarEvents,restoreEventRecords,findEventConflicts} from '../src/calendar-events.js';
import {consumeCalendarReminders} from '../src/calendar-reminders.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const event=(participants,extra={})=>({title:'План',date:'2026-11-30',start:600,end:660,repeat:'daily',participants,reminder:15,...extra});
const ids=['alex','mira','resident_3','resident_4'];
test('LS10 C1 all admitted identities persist, occurrence override keeps exact ID',()=>{
 let r=withPopulation();r.calendar=createCalendar('2026-11-30');
 const roster=residentIdsForSimulation(r);assert.deepEqual(roster,ids);
 r.calendar=addCalendarEvent(r.calendar,event(ids),roster);
 r.calendar=changeEventOccurrence(r.calendar,'ce-1','2026-12-01',{participants:['resident_3','resident_4'],title:'Другой план'},roster);
 r=loadHousehold(clone(r));
 const rows=expandCalendarEvents(r.calendar,'2026-11-30','2026-12-02');
 assert.deepEqual(rows.map(x=>x.participants),[ids,['resident_3','resident_4'],ids]);
 assert.deepEqual(rows.map(x=>x.occurrenceId),['ce-1@2026-11-30','ce-1@2026-12-01','ce-1@2026-12-02']);
 assert.equal(findEventConflicts(r.calendar,event(['resident_3'])).length,1);
});
test('LS10 C1 new writes reject unadmitted IDs, duplicates, malformed and empty groups',()=>{
 const r=withPopulation({fourthAtHome:false}),roster=residentIdsForSimulation(r),c=createCalendar('2026-11-30');
 assert.deepEqual(roster,ids.slice(0,3));
 for(const bad of [[],['alex','alex'],['resident_4'],['resident_99'],['alex','__proto__'],['alex','mira','resident_3','resident_4','resident_5']])
  assert.throws(()=>addCalendarEvent(c,event(bad),roster));
 const next=addCalendarEvent(c,event(['resident_3']),roster);
 assert.throws(()=>editCalendarEvent(next,'ce-1',{participants:['resident_4']},roster));
 assert.throws(()=>changeEventOccurrence(next,'ce-1','2026-12-01',{participants:['resident_4']},roster));
 assert.equal(next.events[0].participants[0],'resident_3');
});
test('LS10 C1 departed historic identity survives restore and nonparticipant edits; no reassignment',()=>{
 let r=withPopulation();r.calendar=createCalendar('2026-11-30');
 r.calendar=addCalendarEvent(r.calendar,event(['resident_4']),ids);
 r.calendar=changeEventOccurrence(r.calendar,'ce-1','2026-12-01',{participants:['resident_3','resident_4'],title:'Изменено'},ids);
 r.population.linksByResident.resident_4.dwellingId='dwelling_2';
 r=loadHousehold(clone(r));const roster=residentIdsForSimulation(r);
 assert.ok(!roster.includes('resident_4'));
 r.calendar=editCalendarEvent(r.calendar,'ce-1',{title:'Сохранено',participants:['resident_4']},roster);
 r.calendar=changeEventOccurrence(r.calendar,'ce-1','2026-12-01',{title:'Уточнено',participants:['resident_3','resident_4']},roster);
 assert.deepEqual(expandCalendarEvents(r.calendar,'2026-11-30','2026-12-01').map(x=>x.participants),[['resident_4'],['resident_3','resident_4']]);
});
test('LS10 C1 old default and one-resident assignment, reminder crossing and dedup',()=>{
 const r=newHousehold('2026-11-30');
 let c=addCalendarEvent(r.calendar,event(undefined));assert.deepEqual(c.events[0].participants,['alex','mira']);
 c=addCalendarEvent(c,event(['resident_3']),['resident_3']);
 const restored={...c,...restoreEventRecords(clone(c))};
 const crossing=consumeCalendarReminders(restored,580,585);
 assert.deepEqual(crossing.messages.map(x=>x.participants),[['alex','mira'],['resident_3']]);
 assert.equal(consumeCalendarReminders(clone(crossing.calendar),580,585).messages.length,0);
});
