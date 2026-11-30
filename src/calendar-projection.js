/** LS10C2: read-only range adapter. Canonical stores own all changes. */
import {civilToSerial,serialToCivil,toISODate,parseCivilDate,daysInMonth,calendarAt} from './calendar-core.js';
import {MAX_CALENDAR_EVENTS,expandCalendarEvents} from './calendar-events.js';
import {expandHolidays} from './calendar-holidays.js';
import {calendarCareerShifts} from './career-job-board.js';
import {sportsCalendarEvents} from './sports-calendar.js';
import {familyPlanView,FAMILY_ACTIVITIES,familyBiographyFacts} from './family-plans.js';
import {biographyRows} from './life-biography.js';
import {residentIdsForSimulation} from './resident-activity-runtime.js';
const DAY=1440;
const rangeLimit=45;
const active=new Set(['proposed','agreed','running']);
const historical=new Set(['fulfilled','partial','cancelled','expired']);
const anniversaries=new Set(['friendship','romance']);
const sort=(a,b)=>a.start-b.start||a.end-b.end||a.key.localeCompare(b.key);
const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
const identity=(source,id,occurrence)=>source+':'+id+':'+occurrence;
const intersects=(a,b)=>a.some(x=>b.includes(x));
export function calendarProjection(root,fromISO,toISO=fromISO,{residentId=null,categories=null}={}){
 const c=root?.calendar;
 if(!parseCivilDate(fromISO)||!parseCivilDate(toISO)||!parseCivilDate(c?.startCivilDate))return [];
 const anchor=civilToSerial(c.startCivilDate),first=civilToSerial(fromISO),last=civilToSerial(toISO);
 if(last<first||last-first>rangeLimit)return [];
 const lo=(first-anchor)*DAY,hi=(last-anchor+1)*DAY;
 const absolute=(iso,m=0)=>(civilToSerial(iso)-anchor)*DAY+m;
 const roster=residentIdsForSimulation(root);
 const rows=new Map();
 function add(source,id,occurrence,start,end,participants,title,category,status,extra={}){
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||start>=hi||end<=lo)return;
  const key=identity(source,id,occurrence);
  if(rows.has(key))return;
  rows.set(key,{key,source,id,occurrence,start,end,participants:[...participants],title,category,status,...extra});
 }
 for(const e of expandCalendarEvents(c,fromISO,toISO,{limit:MAX_CALENDAR_EVENTS*(last-first+1)}))
  add('personal',e.id,e.occurrenceId,absolute(e.iso,e.start),absolute(e.iso,e.end),e.participants,e.title,e.category,'scheduled',{allDay:e.allDay,editable:true,record:e});
 for(const h of expandHolidays(c,fromISO,toISO))
  add('holiday',h.id,h.iso,absolute(h.iso),absolute(h.iso,DAY),[],h.title,'holiday','scheduled',{allDay:true,editable:true,record:h});
 const previous=toISODate(serialToCivil(first-1));
 for(const w of [...calendarCareerShifts(root,previous,previous),...calendarCareerShifts(root,fromISO,toISO)]){
  const start=absolute(w.iso,w.start),end=absolute(w.iso,w.end+(w.overnight?DAY:0));
  add('career',w.id,w.iso,start,end,[w.residentId],w.title,'career',w.timeOff?'leave':'scheduled',{readonly:true,record:w});
 }
 for(const s of sportsCalendarEvents(root.sportsWorld,c,fromISO,toISO))
  add('sports',s.matchId,s.iso,absolute(s.iso,s.start),absolute(s.iso,s.end+(s.end<=s.start?DAY:0)),[],s.title,'sports','scheduled',{readonly:true,record:s});
 const plans=familyPlanView(root);
 for(const p of [...plans.plans,...plans.history]){
  const live=active.has(p.status);
  if(live&&!p.participants.every(id=>roster.includes(id)))continue;
  if(!live&&!historical.has(p.status))continue;
  const status=live&&p.end<=root.minutes?'expired':p.status;
  add('family-plan',p.id,'plan',p.start,p.end,p.participants,FAMILY_ACTIVITIES[p.activity],'family',status,
   {revision:p.revision,readonly:!live||status==='expired',closedAt:p.closedAt??null,record:p});
 }
 // Deduplicate shared biography facts by actual evidence, never by display name.
 const facts=new Map();
 for(const id of roster){
  for(const f of biographyRows(root,id)){
   const key=f.key+':'+f.proof+':'+f.at;
   const prev=facts.get(key);
   if(prev){if(f.owner!=='household'&&!prev.participants.includes(id))prev.participants.push(id);}
   else facts.set(key,{...f,participants:f.owner==='household'?[]:[id]});
  }
 }
 for(const [id,f] of facts){
  add('biography',id,f.date,absolute(f.date),absolute(f.date,DAY),f.participants,f.title,'biography','fact',{allDay:true,readonly:true,factAt:f.at});
  // A commemorative date is not a recorded celebration or proof of a current bond.
  if(!anniversaries.has(f.key))continue;
  const origin=parseCivilDate(f.date);
  for(let y=parseCivilDate(fromISO).year;y<=parseCivilDate(toISO).year;y++){
   if(y<=origin.year||origin.day>daysInMonth(y,origin.month))continue;
   const iso=toISODate({year:y,month:origin.month,day:origin.day});
   add('anniversary',id,iso,absolute(iso),absolute(iso,DAY),f.participants,'Годовщина: '+f.title,'biography','commemoration',{allDay:true,readonly:true,years:y-origin.year,factAt:f.at});
  }
 }
 const traditions=new Map();
 for(const who of roster)for(const t of familyBiographyFacts(root,who))traditions.set(t.key,t);
 for(const t of traditions.values()){
  const iso=calendarAt(c,t.at).iso;
  add('tradition',t.key,iso,absolute(iso),absolute(iso,DAY),t.participants,'Сложилась традиция: '+FAMILY_ACTIVITIES[t.activity],'biography','fact',{allDay:true,readonly:true,factAt:t.at});
 }
 return [...rows.values()].filter(x=>(!residentId||!x.participants.length||x.participants.includes(residentId))&&
  (!categories||categories.includes(x.category))).sort(sort);
}
/** Each displayed day is a segment of the same stable occurrence. */
export function calendarDaySegments(root,rows,iso){
 const day=(civilToSerial(iso)-civilToSerial(root.calendar.startCivilDate))*DAY;
 return rows.filter(x=>x.start<day+DAY&&day<x.end).map(x=>({...x,iso,
  dayStart:Math.max(day,x.start)-day,dayEnd:Math.min(day+DAY,x.end)-day,
  continuesBefore:x.start<day,continuesAfter:x.end>day+DAY}));
}
export function calendarProjectionConflicts(rows,candidate){
 if(!candidate||!Array.isArray(candidate.participants)||!candidate.participants.length)return [];
 return rows.filter(x=>x.key!==candidate.key&&overlap(x,candidate)&&intersects(x.participants,candidate.participants)&&
  ((x.source==='career'&&x.status==='scheduled')||x.source==='personal'||(x.source==='family-plan'&&active.has(x.status))))
 .map(x=>({key:x.key,title:x.title,source:x.source,severity:x.status==='proposed'?'tentative':'confirmed'}));
}
