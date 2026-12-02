/** W1-A.3: mobile calendar DOM adapter. No engine or wall clock dependencies. */
import {calendarAt,civilToSerial,serialToCivil,toISODate,parseCivilDate,monthCells,
 weekdayFromSerial,WEEKDAYS_RU,MONTHS_RU,daysInMonth} from './calendar-core.js';
import {addCalendarEvent,editCalendarEvent,removeCalendarEvent,changeEventOccurrence,
 expandCalendarEvents,findEventConflicts} from './calendar-events.js';
import {holidayDefinitions,expandHolidays,saveHoliday,removeHoliday,isCalendarDayOff} from './calendar-holidays.js';
import {calendarCareerShifts,clockLabel} from './career-job-board.js';
import {sportsCalendarEvents} from './sports-calendar.js';
import {residentIdsForSimulation} from './resident-activity-runtime.js';
import {residentHistoryIdentity} from './resident-history-ids.js';
import {calendarProjection,calendarDaySegments,calendarProjectionConflicts} from './calendar-projection.js';
import {renderFamilyPhone} from './family-plans-ui.js';
const sourceLabels={personal:'Личное событие',holiday:'Праздник',career:'Работа',sports:'Матч','family-plan':'Совместный план',biography:'Биография',anniversary:'Годовщина',tradition:'Традиция'};
const statusLabels={proposed:'Ждёт согласия',agreed:'Согласован',running:'Идёт',fulfilled:'Состоялся',partial:'Частично состоялся',cancelled:'Отменён',expired:'Не состоялся',fact:'Факт жизни',commemoration:'Памятная дата',leave:'Отпуск / отгул'};
function calendarResidentName(root,id){
  return residentHistoryIdentity(root,id)?.firstName||id;
}
const participantValue=ids=>[...ids].sort().join(',')==='alex,mira'?'both':[...ids].sort().join(',');
function participantOptions(root,select,chosen){
  const ids=residentIdsForSimulation(root).slice(0,4);
  const groups=[];
  for(let mask=1;mask<(1<<ids.length);mask++)groups.push(ids.filter((_,i)=>mask&(1<<i)));
  groups.sort((a,b)=>b.length-a.length||participantValue(a).localeCompare(participantValue(b)));
  const selected=chosen??ids;
  if(!groups.some(g=>participantValue(g)===participantValue(selected)))groups.push(selected);
  select.replaceChildren();
  for(const g of groups){
    const option=document.createElement('option');
    option.value=participantValue(g);
    option.textContent=g.map(id=>calendarResidentName(root,id)).join(' и ')+(g.some(id=>!ids.includes(id))?' (прежние участники)':'');
    select.append(option);
  }
  select.value=participantValue(selected);
}
import {sportsTeam} from './sports-catalog.js';
import {matchAt} from './sports-league.js';
const pad=n=>String(n).padStart(2,'0'),time=n=>pad(Math.floor(n/60))+':'+pad(n%60);
const fromTime=s=>/^\d{2}:\d{2}$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3,5)):NaN;
const addDays=(iso,n)=>toISODate(serialToCivil(civilToSerial(iso)+n));
const showDate=iso=>{const d=parseCivilDate(iso);return d?d.day+' '+MONTHS_RU[d.month-1]+' '+d.year:'—';};
const monthNames=['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
/** Read-only selection projection. The root calendar and career contracts remain authoritative. */
export function calendarAgendaSummary(root,iso){
 if(!parseCivilDate(iso))return {events:[],holidays:[],shifts:[],sports:[]};
 return {
  events:expandCalendarEvents(root.calendar,iso,iso),
  holidays:expandHolidays(root.calendar,iso,iso),
  shifts:calendarCareerShifts(root,iso,iso),
  sports:sportsCalendarEvents(root.sportsWorld,root.calendar,iso,iso)
 };
}
const markup=`
<div class="lc-scrim" data-lc-close></div>
<div class="lc-sheet" role="dialog" aria-modal="true" aria-labelledby="lc-title" tabindex="-1">
<div class="lc-top"><div><small>Блин’С · расписание семьи</small><h2 id="lc-title">Сегодня</h2></div><button id="lc-close" type="button" aria-label="Закрыть календарь">✕</button></div>
<div class="lc-controls"><button id="lc-prev" type="button" aria-label="Предыдущий период">‹</button><strong id="lc-period"></strong><button id="lc-next" type="button" aria-label="Следующий период">›</button><button id="lc-today" type="button">Сегодня</button></div>
<div class="lc-tabs" role="group" aria-label="Вид календаря"><button type="button" data-lc-view="month">Месяц</button><button type="button" data-lc-view="week">Неделя</button><button type="button" data-lc-view="day">День</button></div>
<label class="lc-jump" for="lc-jump-date">Перейти к дате <input id="lc-jump-date" type="date" aria-label="Выбрать игровую дату"/></label>
<div id="lc-browse">
 <div class="lc-fields lc-filters"><label>Персонаж<select id="lc-person-filter" aria-label="Персонаж календаря"></select></label><label>Категория<select id="lc-category-filter" aria-label="Категория календаря"><option value="">Все категории</option><option value="personal">Личное</option><option value="family">Семья</option><option value="meeting">Встречи</option><option value="holiday">Праздники</option><option value="career">Работа</option><option value="sports">Спорт</option><option value="biography">Биография</option><option value="other">Другое</option></select></label></div>
 <div id="lc-days" class="lc-days"></div>
 <div class="lc-heading"><h3 id="lc-selected" aria-live="polite"></h3><button id="lc-add" type="button">+ Событие</button></div><div class="lc-heading"><button id="lc-family-new" type="button">+ Совместный план</button></div>
 <div id="lc-legend" class="lc-legend" aria-label="Сводка выбранной даты"></div>
 <div id="lc-agenda" class="lc-agenda"></div>
 <div class="lc-heading"><h3>Ближайшее</h3><button id="lc-add-holiday">+ Праздник</button></div>
 <div id="lc-upcoming" class="lc-upcoming"></div>
 <details class="lc-settings"><summary>Праздники и настройки</summary>
 <fieldset id="lc-weekends"><legend>Выходные дни недели</legend>
  <div class="lc-weekdays"><label><input type="checkbox" data-weekend="0"/>Пн</label><label><input type="checkbox" data-weekend="1"/>Вт</label>
  <label><input type="checkbox" data-weekend="2"/>Ср</label><label><input type="checkbox" data-weekend="3"/>Чт</label>
  <label><input type="checkbox" data-weekend="4"/>Пт</label><label><input type="checkbox" data-weekend="5"/>Сб</label>
  <label><input type="checkbox" data-weekend="6"/>Вс</label></div></fieldset>
 <div id="lc-holidays"></div><button id="lc-anchor">Начальная дата игры</button><small>Изменить дату можно до появления событий и пользовательских праздников.</small></details>
</div>
<section id="lc-family-detail" class="lc-form" hidden><div class="lc-form-toolbar"><button id="lc-family-back" type="button">← К дате</button><strong>Семейный план</strong></div><div id="lc-family-body"></div></section>
<form id="lc-event-form" class="lc-form" hidden>
<div class="lc-form-toolbar"><button type="button" id="lc-event-back-top">← К дате</button><strong>Событие</strong><button type="submit" id="lc-event-done">Готово</button></div>
<label>Название<input name="title" required maxlength="80"/></label>
<label>Описание<textarea name="description" maxlength="280" rows="2"></textarea></label>
<label>Дата<input name="date" type="date" required/></label>
<label class="lc-check"><input name="allDay" type="checkbox"/> Весь день</label>
<div class="lc-fields"><label>Начало<input name="start" type="time"/></label><label>Конец<input name="end" type="time"/></label></div>
<label>Участники<select name="participants"><option value="both">Алекс и Мира</option><option value="alex">Алекс</option><option value="mira">Мира</option></select></label>
<label>Категория<select name="category"><option value="family">Семейное</option><option value="personal">Личное</option><option value="meeting">Встреча</option><option value="holiday">Праздник</option><option value="other">Другое</option></select></label>
<label>Повтор<select name="repeat"><option value="none">Один раз</option><option value="daily">Каждый день</option><option value="weekly">Каждую неделю</option><option value="monthly">Каждый месяц</option><option value="yearly">Каждый год</option></select></label>
<fieldset id="lc-week"><legend>Дни недели</legend><div class="lc-weekdays">
<label><input name="w0" type="checkbox"/>Пн</label><label><input name="w1" type="checkbox"/>Вт</label><label><input name="w2" type="checkbox"/>Ср</label><label><input name="w3" type="checkbox"/>Чт</label><label><input name="w4" type="checkbox"/>Пт</label><label><input name="w5" type="checkbox"/>Сб</label><label><input name="w6" type="checkbox"/>Вс</label>
</div></fieldset>
<div class="lc-fields"><label>Повторять до<input name="until" type="date"/></label><label>Количество<input name="count" type="number" min="1" max="10000" placeholder="Без лимита"/></label></div>
<label>Напоминание<select name="reminder"><option value="none">Нет</option><option value="0">В начале</option><option value="15">За 15 игровых минут</option><option value="60">За час</option><option value="1440">За сутки</option></select></label>
<label id="lc-scope-box">Изменение<select name="scope"><option value="series">Всю серию</option><option value="one">Только этот повтор</option></select></label>
<p id="lc-event-error" class="lc-error" role="alert" hidden></p>
<div class="lc-form-actions"><button type="button" id="lc-event-back">Назад</button><button type="button" id="lc-event-delete">Удалить</button><button type="submit">Сохранить</button></div>
</form>
<form id="lc-holiday-form" class="lc-form" hidden>
<div class="lc-form-toolbar"><button type="button" id="lc-holiday-back-top">← К дате</button><strong>Праздник</strong><button type="submit" id="lc-holiday-done">Готово</button></div><label>Название<input name="title" required maxlength="80"/></label>
<div class="lc-fields"><label>Месяц<select name="month"><option value="1">Январь</option><option value="2">Февраль</option><option value="3">Март</option><option value="4">Апрель</option><option value="5">Май</option><option value="6">Июнь</option><option value="7">Июль</option><option value="8">Август</option><option value="9">Сентябрь</option><option value="10">Октябрь</option><option value="11">Ноябрь</option><option value="12">Декабрь</option></select></label>
<label>День<input name="day" type="number" min="1" max="31" required/></label></div>
<label class="lc-check"><input name="dayOffWork" type="checkbox"/> Нерабочий день (для карьеры)</label>
<label class="lc-check"><input name="enabled" type="checkbox" checked/> Праздник включён</label>
<p id="lc-holiday-error" class="lc-error" role="alert" hidden></p>
<div class="lc-form-actions"><button type="button" id="lc-holiday-back">Назад</button><button type="button" id="lc-holiday-delete">Удалить</button><button type="submit">Сохранить</button></div>
</form></div>`;
export function createCalendarUI({host,getRoot,setCalendar,saveFamily=()=>false,getActiveResident=()=>getRoot().selectedSim,notify,onAnchor,onClose=()=>{}}){
 const wrap=document.createElement('section');wrap.id='life-calendar';wrap.className='life-calendar';wrap.hidden=true;wrap.innerHTML=markup;host.append(wrap);
 const el=id=>wrap.querySelector('#'+id),eventForm=el('lc-event-form'),holidayForm=el('lc-holiday-form');
 const field=(f,name)=>f.elements.namedItem(name),browse=el('lc-browse'),familyDetail=el('lc-family-detail');
 let view='day',selected=null,editing=null,holidayEditing=null,cache='',focusBeforeOpen=null;
 const today=()=>calendarAt(getRoot().calendar,getRoot().minutes).iso;
 function syncViewport(){
  if(wrap.hidden)return;
  const viewport=window.visualViewport;
  if(!viewport)return;
  wrap.style.height=Math.max(240,Math.round(viewport.height))+'px';
  wrap.style.top=Math.max(0,Math.round(viewport.offsetTop))+'px';
 }
 function commit(calendar){setCalendar(calendar);cache='';}
 function close({restoreFocus=true}={}){
  if(wrap.hidden)return;
  wrap.hidden=true;eventForm.hidden=true;holidayForm.hidden=true;familyDetail.hidden=true;
  editing=null;holidayEditing=null;wrap.style.height='';wrap.style.top='';
  onClose();
  if(restoreFocus&&focusBeforeOpen?.isConnected)focusBeforeOpen.focus({preventScroll:true});
  focusBeforeOpen=null;
 }
 function back(){browse.hidden=false;eventForm.hidden=true;holidayForm.hidden=true;familyDetail.hidden=true;el('lc-family-body').replaceChildren();editing=null;holidayEditing=null;}
 function open(){
  focusBeforeOpen=document.activeElement;
  selected=today();view='day';wrap.hidden=false;back();cache='';render();
  syncViewport();el('lc-close').focus({preventScroll:true});
 }
 function move(n){
  const d=parseCivilDate(selected);
  if(view==='day')selected=addDays(selected,n);
  else if(view==='week')selected=addDays(selected,n*7);
  else {const value=d.year*12+d.month-1+n,y=Math.floor(value/12),m=(value%12+12)%12+1;
   selected=toISODate({year:y,month:m,day:Math.min(d.day,daysInMonth(y,m))});}
  cache='';render();
 }
 function row(title,detail,callback,holiday=false){
  const b=document.createElement(callback?'button':'div');if(callback)b.type='button';
  b.className='lc-entry'+(holiday?' lc-holiday':'')+(!callback?' lc-readonly':'');
  const name=document.createElement('strong');name.textContent=title;
  const note=document.createElement('small');note.textContent=detail;b.append(name,note);
  if(callback)b.addEventListener('click',callback);
  return b;
 }
 function render(){
  if(wrap.hidden||!eventForm.hidden||!holidayForm.hidden||!familyDetail.hidden)return;
  const root=getRoot(),now=today(),d=parseCivilDate(selected),c=root.calendar;
  if(!d)return;
  const person=el('lc-person-filter'),chosen=person.value,roster=residentIdsForSimulation(root);
  const rosterKey=JSON.stringify(roster.map(id=>[id,calendarResidentName(root,id)]));
  if(person.dataset.roster!==rosterKey){person.replaceChildren();for(const id of ['',...roster]){const o=document.createElement('option');o.value=id;o.textContent=id?calendarResidentName(root,id):'Все жители';person.append(o);}person.value=roster.includes(chosen)?chosen:'';person.dataset.roster=rosterKey;}
  const category=el('lc-category-filter').value,filters={residentId:person.value||null,categories:category?[category]:null};
  const key=[view,selected,now,person.value,category,JSON.stringify(root.familyPlans||null),JSON.stringify(root.lifeBiography||null),Math.floor(root.minutes/15),JSON.stringify(residentIdsForSimulation(root).map(id=>[id,calendarResidentName(root,id)])),JSON.stringify(c.events||[]),JSON.stringify(c.holidays||[]),
   JSON.stringify(c.occurrenceOverrides||[]),JSON.stringify(root.careerSystem?.byResident||{}),
   root.sportsWorld?.seasonId,root.sportsWorld?.results?.length].join('|');
  if(cache===key)return;cache=key;
  wrap.querySelectorAll('[data-lc-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lcView===view)));
  el('lc-title').textContent=selected===now?'Сегодня':'Календарь';
  el('lc-jump-date').value=selected;
  const from=view==='month'?toISODate({year:d.year,month:d.month,day:1}):
   view==='week'?addDays(selected,-weekdayFromSerial(civilToSerial(selected))):selected;
  const to=view==='month'?toISODate({year:d.year,month:d.month,day:daysInMonth(d.year,d.month)}):
   view==='week'?addDays(from,6):selected;
  el('lc-period').textContent=view==='month'?monthNames[d.month-1]+' '+d.year:
    view==='week'?showDate(from)+' — '+showDate(to):showDate(selected);
  const cellsRange=view==='month'?monthCells(d.year,d.month):null;
  const projected=calendarProjection(root,cellsRange?.[0]?.iso||from,cellsRange?.at(-1)?.iso||to,filters);
  const grid=el('lc-days');grid.replaceChildren();grid.className='lc-days lc-'+view;
  if(view!=='day'){
   for(const s of WEEKDAYS_RU){const tag=document.createElement('span');tag.textContent=s;tag.className='lc-week-label';grid.append(tag);}
   const cells=view==='month'?monthCells(d.year,d.month):
     Array.from({length:7},(_,i)=>{const iso=addDays(from,i);return {...parseCivilDate(iso),iso,inMonth:true};});
   for(const day of cells){
    const b=document.createElement('button');b.type='button';b.className='lc-date';
    if(!day.inMonth)b.classList.add('lc-outside');
    if(day.iso===selected)b.classList.add('lc-active');
    if(day.iso===now)b.classList.add('lc-today');
    if(isCalendarDayOff(c,day.iso))b.classList.add('lc-day-off');
    const entries=calendarDaySegments(root,projected,day.iso);
    const h=entries.filter(x=>x.source==='holiday').length,w=entries.filter(x=>x.source==='career').length,f=entries.filter(x=>x.source==='sports').length,n=entries.length-h-w-f;
    b.setAttribute('aria-label',showDate(day.iso)+(day.iso===now?' сегодня':'')+(n?' событий '+n:'')+(h?' праздников '+h:'')+(w?' рабочих смен '+w:'')+(f?' матчей '+f:''));
    b.setAttribute('aria-pressed',String(day.iso===selected));
    const span=document.createElement('span');span.textContent=String(day.day);b.append(span);
    if(n||h||w||f){const mark=document.createElement('small');mark.textContent=(n?'●'.repeat(Math.min(3,n)):'')+(h?' ✦':'')+(w?' ▣':'')+(f?' ⚽':'');b.append(mark);}
    b.addEventListener('click',()=>{selected=day.iso;cache='';render();});grid.append(b);
   }
  }else{const p=document.createElement('p');p.className='lc-day-summary';p.textContent=showDate(selected)+' · '+WEEKDAYS_RU[weekdayFromSerial(civilToSerial(selected))];grid.append(p);}
  el('lc-selected').textContent=showDate(selected)+(selected===now?' · сегодня':'')+(isCalendarDayOff(c,selected)?' · выходной':'');
  const rows=calendarDaySegments(root,projected,selected);
  const conflictRows=calendarProjection(root,selected);
  el('lc-legend').replaceChildren();
  for(const [label,count] of [['Событие',rows.filter(x=>x.source==='personal').length],['Семья',rows.filter(x=>x.source==='family-plan').length],['Смена',rows.filter(x=>x.source==='career').length],['Праздник',rows.filter(x=>x.source==='holiday').length],['Матч',rows.filter(x=>x.source==='sports').length],['Биография',rows.filter(x=>x.category==='biography').length]]){
   const item=document.createElement('span');item.textContent=label+' · '+count;el('lc-legend').append(item);
  }
  const agenda=el('lc-agenda');agenda.replaceChildren();
  for(const x of rows){
   const rec=x.record,kind=sourceLabels[x.source]||x.source;
   let title=x.title,detail=kind+' · '+(x.allDay?'Весь день':time(x.dayStart)+'–'+time(x.dayEnd));
   if(x.source==='sports'){const data=matchAt(root.sportsWorld,rec.matchId,root.minutes);title='⚽ '+sportsTeam(rec.home)?.short+' — '+sportsTeam(rec.away)?.short;if(['completed','live'].includes(data?.state))detail+=' · '+data.score.join(':')+(data.state==='live'?' · идёт':'');}
   if(x.source==='career'){title=rec.timeOff==='paid'?'🌴 Оплачиваемый отпуск':rec.timeOff==='unpaid'?'🏖 Отгул':'▣ Работа: '+title;detail+=' · '+rec.rankTitle;}
   if(x.source==='holiday')title='✦ '+title;
   if(x.participants.length)detail+=' · '+x.participants.map(id=>calendarResidentName(root,id)).join(' и ');
   if(statusLabels[x.status])detail+=' · '+statusLabels[x.status];
   if(x.continuesBefore||x.continuesAfter)detail+=' · '+(x.continuesBefore?'с прошлого дня':'до следующего дня');
   if(x.years)detail+=' · лет: '+x.years;
   if(x.source==='personal'&&rec.repeat!=='none')detail+=' · ↻';
   if(x.source==='family-plan'&&!x.readonly||x.source==='personal'){
    const conflicts=calendarProjectionConflicts(conflictRows,x);
    if(conflicts.length)detail+=' · '+(conflicts.some(y=>y.severity==='confirmed')?'Пересечение':'Возможное пересечение');
   }
   const callback=x.source==='personal'?()=>showEvent(rec):x.source==='holiday'?()=>showHoliday(rec):x.source==='family-plan'&&!x.readonly?()=>showFamily(x.id):null;
   const node=row(title,detail,callback,x.source==='holiday');node.dataset.calendarSource=x.source;node.dataset.calendarKey=x.key;agenda.append(node);
  }
  if(!agenda.childNodes.length){const p=document.createElement('p');p.textContent='На эту дату событий нет.';agenda.append(p);}
  const upcoming=el('lc-upcoming');upcoming.replaceChildren();
  const future=calendarProjection(root,now,addDays(now,30),filters).filter(x=>x.end>root.minutes&&!['fact','cancelled','expired','fulfilled','partial'].includes(x.status)).slice(0,8);
  for(const x of future){const day=calendarAt(c,Math.max(0,x.start,Math.floor(root.minutes/1440)*1440)).iso;
   upcoming.append(row(x.title,showDate(day)+' · '+(x.allDay?'весь день':time(Math.max(0,x.start)%1440))+(statusLabels[x.status]?' · '+statusLabels[x.status]:''),()=>{selected=day;cache='';render();},x.source==='holiday'));}
  if(!future.length)upcoming.textContent='На ближайший месяц событий нет.';
  const holidaysList=el('lc-holidays');holidaysList.replaceChildren();
  for(const h of holidayDefinitions(c,residentIdsForSimulation(getRoot())))
    holidaysList.append(row(h.title,pad(h.day)+'.'+pad(h.month)+' · '+(h.enabled?'включён':'выключен')+
      (h.dayOffWork?' · нерабочий':''),()=>showHoliday(h),true));
  wrap.querySelectorAll('[data-weekend]').forEach(box=>{
    box.checked=(c.weekendDays??[5,6]).includes(Number(box.dataset.weekend));
   });
   el('lc-anchor').disabled=Boolean(c.events?.length||c.holidays?.length||c.reminderReceipts?.length);
 }
 function showFamily(id=null,startNew=id===null){
  const root=getRoot(),who=residentIdsForSimulation(root).includes(getActiveResident())?getActiveResident():residentIdsForSimulation(root)[0];
  if(!who)return;
  browse.hidden=true;eventForm.hidden=true;holidayForm.hidden=true;familyDetail.hidden=false;
  const body=el('lc-family-body');
  renderFamilyPhone({body,root,who,getCurrent:getRoot,save:saveFamily,notify,refresh:()=>{cache='';showFamily(id,false);},
   focusPlanId:id,initialDate:selected,startNew,compact:true});
 }
 function eventFields(){
  el('lc-week').hidden=field(eventForm,'repeat').value!=='weekly';
  for(const n of ['start','end'])field(eventForm,n).disabled=field(eventForm,'allDay').checked;
 }
 // Editing an occurrence must NEVER silently re-anchor its entire series.
 // For a single override show the chosen day; for the series show original fields.
 function fillEventDetails(item){
  const f=n=>field(eventForm,n),source=item||null;
  f('title').value=source?.title||'';f('description').value=source?.description||'';
  f('date').value=source?.iso||source?.date||selected;
  f('allDay').checked=source?.allDay||false;
  f('start').value=time(source?.start??1080);
  f('end').value=time(source?.end===1440?1439:source?.end??1140);
  participantOptions(getRoot(),f('participants'),source?.participants);
  f('category').value=source?.category||'family';
  f('repeat').value=source?.repeat||'none';f('until').value=source?.until||'';
  f('count').value=source?.count||'';
  f('reminder').value=source?.reminder===null||source?.reminder===undefined?'none':String(source.reminder);
  for(let i=0;i<7;i++)f('w'+i).checked=(source?.weekdays||
    [weekdayFromSerial(civilToSerial(selected))]).includes(i);
 }
 function syncEventScope({refill=false}={}){
  const f=n=>field(eventForm,n),single=Boolean(editing&&editing.repeat!=='none'&&f('scope').value==='one');
  const source=single?editing:getRoot().calendar.events?.find(x=>x.id===editing?.id)||editing;
  if(refill&&editing)fillEventDetails(single?{...source,iso:editing.iso}:source);
  f('date').disabled=single;
  for(const name of ['repeat','until','count'])f(name).disabled=single;
  for(let i=0;i<7;i++)f('w'+i).disabled=single;
  eventFields();
 }
 function showEvent(item=null){
  editing=item;browse.hidden=true;holidayForm.hidden=true;eventForm.hidden=false;
  const f=n=>field(eventForm,n);
  f('scope').value=item?.overridden?'one':'series';
  const single=Boolean(item?.overridden);
  const base=item?getRoot().calendar.events?.find(x=>x.id===item.id):null;
  fillEventDetails(single?item:base||item);
  el('lc-scope-box').hidden=!item||item.repeat==='none';
  el('lc-event-delete').hidden=!item;
  el('lc-event-error').hidden=true;
  syncEventScope();
  f('title').focus({preventScroll:true});
 }
 function eventData(){
  const f=n=>field(eventForm,n),allDay=f('allDay').checked,start=allDay?0:fromTime(f('start').value),end=allDay?1440:fromTime(f('end').value);
  if(!parseCivilDate(f('date').value)||!Number.isInteger(start)||!Number.isInteger(end)||end<=start)
   throw new RangeError('Проверьте дату и время: окончание должно быть позже начала');
  const weekdays=Array.from({length:7},(_,i)=>i).filter(i=>f('w'+i).checked);
  if(f('repeat').value==='weekly'&&!weekdays.length)throw new RangeError('Выберите дни недели');
  return {title:f('title').value,description:f('description').value,date:f('date').value,
   allDay,start,end,participants:f('participants').value==='both'?['alex','mira']:f('participants').value.split(',').filter(Boolean),
   category:f('category').value,repeat:f('repeat').value,weekdays,
   until:f('until').value||null,count:f('count').value?Number(f('count').value):null,
   reminder:f('reminder').value==='none'?null:Number(f('reminder').value)};
 }
 function showHoliday(item=null){
  holidayEditing=item;browse.hidden=true;eventForm.hidden=true;holidayForm.hidden=false;
  const f=n=>field(holidayForm,n),date=parseCivilDate(selected);
  f('title').value=item?.title||'';f('month').value=String(item?.month||date.month);
  f('day').value=String(item?.day||date.day);
  f('enabled').checked=item?.enabled??true;f('dayOffWork').checked=item?.dayOffWork||false;
  el('lc-holiday-delete').hidden=!item;el('lc-holiday-error').hidden=true;f('title').focus({preventScroll:true});
 }
 el('lc-close').addEventListener('click',close);wrap.querySelector('[data-lc-close]').addEventListener('click',close);
 el('lc-prev').addEventListener('click',()=>move(-1));el('lc-next').addEventListener('click',()=>move(1));
 el('lc-today').addEventListener('click',()=>{selected=today();view='day';cache='';render();});
 el('lc-jump-date').addEventListener('change',e=>{
  if(parseCivilDate(e.target.value)){selected=e.target.value;cache='';render();}
 });
 wrap.querySelectorAll('[data-lc-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.lcView;cache='';render();}));
 for(const id of ['lc-person-filter','lc-category-filter'])el(id).addEventListener('change',()=>{cache='';render();});
 el('lc-family-new').addEventListener('click',()=>showFamily());el('lc-family-back').addEventListener('click',()=>{back();cache='';render();});
 el('lc-add').addEventListener('click',()=>showEvent());el('lc-add-holiday').addEventListener('click',()=>showHoliday());
 for(const id of ['lc-event-back','lc-event-back-top'])
  el(id).addEventListener('click',()=>{back();cache='';render();el('lc-selected').focus?.({preventScroll:true});});
 for(const id of ['lc-holiday-back','lc-holiday-back-top'])
  el(id).addEventListener('click',()=>{back();cache='';render();});
 el('lc-anchor').addEventListener('click',()=>{close({restoreFocus:false});onAnchor();});
 wrap.querySelectorAll('[data-weekend]').forEach(box=>box.addEventListener('change',()=>{
   const weekendDays=[...wrap.querySelectorAll('[data-weekend]:checked')]
     .map(node=>Number(node.dataset.weekend)).sort((a,b)=>a-b);
   commit({...getRoot().calendar,weekendDays});render();notify('Выходные дни обновлены');
 }));
 field(eventForm,'repeat').addEventListener('change',eventFields);
 field(eventForm,'allDay').addEventListener('change',eventFields);
 field(eventForm,'scope').addEventListener('change',()=>syncEventScope({refill:true}));
 eventForm.addEventListener('submit',e=>{
  e.preventDefault();try{
   const data=eventData(),calendar=getRoot().calendar;
   const root=getRoot(),base=(civilToSerial(data.date)-civilToSerial(calendar.startCivilDate))*1440;
   const conflicts=calendarProjectionConflicts(calendarProjection(root,data.date).filter(x=>x.source!=='personal'||x.id!==editing?.id),{start:base+data.start,end:base+data.end,participants:data.participants});
   const one=editing&&field(eventForm,'scope').value==='one'&&editing.repeat!=='none';
   if(one&&data.date!==editing.iso)throw new RangeError('Дата отдельного повтора не меняется');
   const admitted=residentIdsForSimulation(getRoot());
   commit(one?changeEventOccurrence(calendar,editing.id,editing.iso,data,admitted):
    editing?editCalendarEvent(calendar,editing.id,data,admitted):addCalendarEvent(calendar,data,admitted));
   back();render();notify(conflicts.length?'Сохранено · есть пересечения':'Событие сохранено');
  }catch(err){el('lc-event-error').textContent=err.message;el('lc-event-error').hidden=false;}
 });
 el('lc-event-delete').addEventListener('click',()=>{
  if(!editing)return;const one=field(eventForm,'scope').value==='one'&&editing.repeat!=='none';
  if(!window.confirm(one?'Удалить только этот повтор?':'Удалить событие и все повторения?'))return;
  commit(one?changeEventOccurrence(getRoot().calendar,editing.id,editing.iso,{deleted:true}):
   removeCalendarEvent(getRoot().calendar,editing.id));back();render();notify('Событие удалено');
 });
 holidayForm.addEventListener('submit',e=>{
  e.preventDefault();try{
   const f=n=>field(holidayForm,n);
   commit(saveHoliday(getRoot().calendar,{id:holidayEditing?.id,title:f('title').value,
    month:Number(f('month').value),day:Number(f('day').value),enabled:f('enabled').checked,
    dayOffWork:f('dayOffWork').checked},residentIdsForSimulation(getRoot())));
   back();render();notify('Праздник сохранён');
  }catch(err){el('lc-holiday-error').textContent=err.message;el('lc-holiday-error').hidden=false;}
 });
 el('lc-holiday-delete').addEventListener('click',()=>{
  if(!holidayEditing||!window.confirm('Удалить праздник? Встроенный праздник выключится.'))return;
  commit(removeHoliday(getRoot().calendar,holidayEditing.id,residentIdsForSimulation(getRoot())));back();render();notify('Праздник изменён');
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!wrap.hidden){e.preventDefault();close();}});
 window.visualViewport?.addEventListener('resize',syncViewport);
 window.visualViewport?.addEventListener('scroll',syncViewport);
 return {open,close,tick:render,refresh:()=>{cache='';render();},reset:()=>{close();selected=null;view='day';cache='';}};
}
