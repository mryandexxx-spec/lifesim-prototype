import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
import {statSync} from 'node:fs';
import {createCalendar,calendarAt,civilToSerial} from '../src/calendar-core.js';
import {addCalendarEvent,expandCalendarEvents,changeEventOccurrence,restoreEventRecords} from '../src/calendar-events.js';
import {consumeCalendarReminders} from '../src/calendar-reminders.js';
import {newHousehold,loadHousehold} from '../src/household.js';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {familyCalendarProjection,applyFamilyPhoneChange} from '../src/family-plans-ui.js';
const require=createRequire(process.env.LS10_DEPS+'/package.json');
const {RRule}=require('rrule');
const clone=x=>JSON.parse(JSON.stringify(x));
const date=s=>new Date(s+'T00:00:00.000Z');
const iso=d=>d.toISOString().slice(0,10);
const basic=(d,more={})=>({title:'Event',date:d,start:600,end:660,participants:['alex','mira'],repeat:'none',...more});
const native=(c,a,b,limit=100000)=>expandCalendarEvents(c,a,b,{limit}).map(x=>x.occurrenceId);
function rr(c,a,b){
 const rows=[];
 for(const e of c.events??[]){
 const opts={dtstart:date(e.date),freq:({daily:RRule.DAILY,weekly:RRule.WEEKLY,monthly:RRule.MONTHLY,yearly:RRule.YEARLY,none:RRule.DAILY})[e.repeat],...(e.repeat==='none'?{count:1}:e.count?{count:e.count}:{}),...(e.until?{until:date(e.until)}:{}),...(e.repeat==='weekly'?{byweekday:e.weekdays.map(d=>[RRule.MO,RRule.TU,RRule.WE,RRule.TH,RRule.FR,RRule.SA,RRule.SU][d])}:{})};
 for(const d of new RRule(opts).between(date(a),date(b),true)){
 const day=iso(d),id=e.id+'@'+day;
 if(!c.occurrenceOverrides?.some(o=>o.eventId===e.id&&o.date===day&&o.deleted))rows.push({id,day,start:c.occurrenceOverrides?.find(o=>o.eventId===e.id&&o.date===day)?.start??e.start,event:e.id});
 }
 }
 return rows.sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start||a.event.localeCompare(b.event)).map(x=>x.id);
}
function planRows(root,lo,hi){
 return familyCalendarProjection(root).filter(p=>p.start<hi&&lo<p.end).map(p=>({...p,key:'family:'+p.id}));
}
function bench(fn){const t=[];for(let i=0;i<20;i++){const a=performance.now();fn();t.push(performance.now()-a);}t.sort((a,b)=>a-b);return {p50:t[10],p95:t[18]};}
test('native vs actual rrule: recurrence, leap, 31st, count, until, exceptions and reload',()=>{
 let c=createCalendar('2024-01-01');
 for(const e of [basic('2024-01-31',{repeat:'monthly',count:12}),basic('2024-02-29',{repeat:'yearly',count:3}),basic('2024-01-02',{repeat:'weekly',weekdays:[1,3],count:12}),basic('2024-01-01',{repeat:'daily',until:'2024-01-12'}),basic('2024-02-01')])c=addCalendarEvent(c,e);
 c=changeEventOccurrence(c,'ce-3','2024-01-04',{deleted:true});
 c=changeEventOccurrence(c,'ce-4','2024-01-03',{start:700,end:760});
 c={...c,...restoreEventRecords(clone(c))};
 for(const [a,b] of [['2024-01-01','2024-12-31'],['2025-01-01','2025-12-31'],['2028-01-01','2028-12-31'],['2032-01-01','2032-12-31']]) assert.deepEqual(rr(c,a,b),native(c,a,b));
 assert.equal(expandCalendarEvents(c,'2024-01-03','2024-01-03').find(x=>x.id==='ce-4').start,700);
});
test('native source lifecycle: four real residents, cross-midnight, revision, stale consent, cancel, reload, no materialized copy',()=>{
 let r=withPopulation(); const start=(Math.floor(r.minutes/1440)+1)*1440-30;
 assert.ok(applyFamilyPhoneChange(r,'alex',{type:'propose',activity:'meal',peers:['mira','resident_3','resident_4'],start,end:start+90},()=>true).ok);
 let p=planRows(r,start-60,start+120)[0];assert.equal(p.status,'proposed');assert.equal(p.participants.length,4);
 const copy=clone(p),before=clone(r);assert.equal(planRows(r,start+30,start+60)[0].key,p.key);assert.deepEqual(clone(r),before);
 for(const id of ['mira','resident_3','resident_4'])assert.ok(applyFamilyPhoneChange(r,id,{type:'respond',id:p.id,revision:p.revision,decision:'accept'},()=>true).ok);
 assert.equal(planRows(r,start,start+90)[0].status,'agreed');
 assert.ok(applyFamilyPhoneChange(r,'mira',{type:'revise',id:p.id,revision:p.revision,start:start+10,end:start+100},()=>true).ok);
 p=planRows(r,start,start+120)[0];assert.equal(p.revision,2);assert.equal(p.status,'proposed');assert.notEqual(copy.start,p.start);assert.equal(copy.key,p.key);
 assert.equal(applyFamilyPhoneChange(r,'alex',{type:'respond',id:p.id,revision:1,decision:'accept'},()=>true).ok,false);
 assert.ok(applyFamilyPhoneChange(r,'alex',{type:'respond',id:p.id,revision:2,decision:'decline'},()=>true).ok);
 r=loadHousehold(clone(r));assert.equal(planRows(r,start,start+120).length,0);assert.equal(copy.status,'proposed');assert.equal(r.familyPlans.history.at(-1).status,'cancelled');
});
test('native reminder crossing, pause and reload dedup; baseline CAS rejection and truncation exposed',()=>{
 let c=createCalendar('2026-11-30');c=addCalendarEvent(c,basic('2026-12-01',{start:30,end:90,reminder:60}));
 const x=consumeCalendarReminders(c,1380,1410);assert.equal(x.messages.length,1);assert.equal(consumeCalendarReminders(clone(x.calendar),1380,1500).messages.length,0);assert.equal(consumeCalendarReminders(c,1410,1410).messages.length,0);
 assert.throws(()=>addCalendarEvent(c,basic('2026-12-01',{participants:['resident_3']})));
 let heavy=createCalendar('2026-11-30');
 for(let i=0;i<256;i++)heavy=addCalendarEvent(heavy,basic('2026-11-30',{repeat:'daily',start:i,end:i+1}));
 const a='2026-11-30',b='2026-12-29';assert.equal(native(heavy,a,b).length,7680);assert.equal(expandCalendarEvents(heavy,a,b).length,600);
 assert.deepEqual(rr(heavy,a,b),native(heavy,a,b));
 console.log('LS10_B benchmark '+JSON.stringify({occurrences:7680,defaultNativeLimit:600,native:bench(()=>native(heavy,a,b)),rrule:bench(()=>rr(heavy,a,b)),saveBytes:Buffer.byteLength(JSON.stringify(heavy)),rruleEntryBytes:statSync(require.resolve('rrule')).size}));
});
test('FullCalendar actual WebKit event-source refetch and mobile layout',async()=>{
 const {webkit}=require('playwright');const browser=await webkit.launch({headless:true});
 try{const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
 await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><div id="calendar"></div>');
 const path=require.resolve('fullcalendar/package.json').replace(/package\.json$/,'index.global.min.js');
 await page.addScriptTag({path});
 const info=await page.evaluate(()=>{
  let rows=[{id:'family:1',title:'Dinner',start:'2026-11-30T23:30:00',end:'2026-12-01T01:00:00',extendedProps:{revision:1}}];
  const c=new FullCalendar.Calendar(document.getElementById('calendar'),{initialView:'timeGridDay',initialDate:'2026-11-30',headerToolbar:false,height:500,timeZone:'UTC',events:(info,ok)=>ok(rows)});
  c.render();const first=c.getEvents().map(x=>[x.id,x.extendedProps.revision]);rows=[{...rows[0],start:'2026-11-30T22:30:00',extendedProps:{revision:2}}];c.refetchEvents();
  const revised=c.getEvents().map(x=>[x.id,x.extendedProps.revision]);rows=[];c.refetchEvents();return {first,revised,remaining:c.getEvents().length,scroll:document.documentElement.scrollWidth,width:innerWidth};
 });
 assert.deepEqual(info.first,[['family:1',1]]);assert.deepEqual(info.revised,[['family:1',2]]);assert.equal(info.remaining,0);assert.equal(info.scroll,info.width);console.log('LS10_B FullCalendar '+JSON.stringify({...info,globalBundleBytes:statSync(path).size}));
 }finally{await browser.close();}
});
