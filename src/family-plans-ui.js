/** LS09C3: phone projection and explicit, transactional commands.
 * Calendar is read only; LS10 can consume the same canonical plan ID/window.
 * No new event store, clock, autonomy or queue ownership. */
import {familyPlanView,FAMILY_ACTIVITIES,traditionStatus,proposeFamilyPlan,respondFamilyPlan,reviseFamilyPlan} from './family-plans.js';
import {residentIdsForSimulation} from './resident-activity-runtime.js';
import {calendarAt,civilToSerial,parseCivilDate,formatCalendarDay} from './calendar-core.js';

export const FAMILY_PHONE_ACTIVITIES=Object.freeze(['meal','conversation','leisure','music','sports']);
const labels=Object.freeze({proposed:'Ждёт согласия',agreed:'Согласован',running:'Идёт',fulfilled:'Состоялся',partial:'Частично состоялся',cancelled:'Отменён',expired:'Не состоялся'});
const traditionLabels=Object.freeze({forming:'Зарождается',active:'Сложилась',dormant:'Давно не повторялась'});
export function familyCalendarProjection(root,residentId=null){
 const ids=residentIdsForSimulation(root);
 return familyPlanView(root).plans.filter(p=>p.end>root.minutes&&p.participants.every(id=>ids.includes(id))&&(!residentId||p.participants.includes(residentId)))
  .sort((a,b)=>a.start-b.start||a.id-b.id).map(p=>({source:'family-plan',id:p.id,revision:p.revision,start:p.start,end:p.end,activity:p.activity,participants:p.participants,status:p.status}));
}
export function familyPhoneView(root,who){
 const ids=residentIdsForSimulation(root),s=familyPlanView(root);
 if(!ids.includes(who))return null;
 const names=Object.fromEntries(ids.map(id=>[id,id==='alex'?'Алекс':id==='mira'?'Мира':root.population?.residentsById?.[id]?.identity?.firstName||id]));
 const relevant=p=>p.participants.includes(who)&&p.participants.every(id=>ids.includes(id));
 const active=s.plans.filter(p=>relevant(p)&&p.end>root.minutes).sort((a,b)=>a.start-b.start||a.id-b.id).map(p=>({...p,label:labels[p.status],canAccept:p.status==='proposed'&&!p.accepted.includes(who),canRevise:['proposed','agreed'].includes(p.status)}));
 const history=[...s.history.filter(p=>p.participants.includes(who)),...s.plans.filter(p=>p.participants.includes(who)&&p.end<=root.minutes).map(p=>({...p,status:'expired',attended:[],closedAt:p.end}))].sort((a,b)=>b.closedAt-a.closedAt||b.id-a.id).slice(0,24).map(p=>({...p,label:labels[p.status]}));
 const traditions=s.traditions.filter(relevant).map(t=>({...t,label:traditionLabels[traditionStatus(t,root.minutes)]}));
 return {ids,names,active,history,traditions};
}
export function familyPhoneWindow(root,date,clock,duration){
 if(!parseCivilDate(date)||typeof clock!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)||![30,60,90,120,180].includes(duration))return null;
 const [h,m]=clock.split(':').map(Number);
 const start=(civilToSerial(date)-civilToSerial(root.calendar.startCivilDate))*1440+h*60+m,end=start+duration;
 return Number.isInteger(start)&&start>=root.minutes&&end<=root.minutes+30*1440?{start,end}:null;
}
export function applyFamilyPhoneChange(root,who,command,save){
 const ids=residentIdsForSimulation(root);
 if(!ids.includes(who)||!command||typeof save!=='function')return {ok:false,reason:'invalid'};
 const prev=root.familyPlans===undefined?undefined:familyPlanView(root);
 const rollback=()=>{if(prev===undefined)delete root.familyPlans;else root.familyPlans=prev;};
 let result;
 try{
  if(command.type==='propose'){
   const participants=[who,...(Array.isArray(command.peers)?command.peers:[])];
   if(!FAMILY_PHONE_ACTIVITIES.includes(command.activity)||participants.some(id=>!ids.includes(id))||(command.activity!=='meal'&&participants.length!==2))return {ok:false,reason:'invalid'};
   result=proposeFamilyPlan(root,{initiator:who,participants,activity:command.activity,start:command.start,end:command.end});
  }else if(command.type==='respond')result=respondFamilyPlan(root,command.id,command.revision,who,command.decision);
  else if(command.type==='revise')result=reviseFamilyPlan(root,command.id,command.revision,who,command.start,command.end);
  if(!result){rollback();return {ok:false,reason:'invalid'};}
  if(!save(true)){rollback();return {ok:false,reason:'save'};}
  return {ok:true};
 }catch{rollback();return {ok:false,reason:'save'};}
}
const element=(tag,className,text)=>{const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=text;return e;};
const button=(text,callback,kind='career-phone-secondary')=>{const e=element('button','career-phone-action '+kind,text);e.type='button';e.addEventListener('click',callback);return e;};
function dateLabel(root,at){const d=calendarAt(root.calendar,at);return formatCalendarDay(d)+' · '+d.time;}
function windowLabel(root,p){return dateLabel(root,p.start)+' — '+dateLabel(root,p.end);}
export function renderFamilyPhone({body,root,who,getCurrent,save,notify,refresh,focusPlanId=null,initialDate=null,startNew=false,compact=false}){
 const model=familyPhoneView(root,who);body.replaceChildren();if(!model)return;
 const name=id=>model.names[id]||(id==='alex'?'Алекс':id==='mira'?'Мира':root.population?.residentsById?.[id]?.identity?.firstName||'Бывший житель');
 const names=ids=>ids.map(name).join(' · ');
 const apply=command=>{
  const live=getCurrent();if(!live)return false;
  const result=applyFamilyPhoneChange(live,who,command,save);
  if(!result.ok){notify(result.reason==='save'?'Не удалось сохранить семейный план':'План изменился или время недоступно');return false;}
  refresh();return true;
 };
 function editor(existing=null){
  const card=element('section','career-phone-card family-phone-editor');
  card.append(element('h3',null,existing?'Перенести план':'Новый совместный план'));
  const field=(label,control)=>{const wrap=element('label','family-phone-field',label);wrap.append(control);card.append(wrap);return control;};
  const activity=element('select','family-phone-input');activity.setAttribute('aria-label','Занятие');
  for(const id of FAMILY_PHONE_ACTIVITIES){const o=element('option',null,FAMILY_ACTIVITIES[id]);o.value=id;activity.append(o);}
  if(!existing)field('Занятие',activity);
  const checks=[];
  if(!existing){
   card.append(element('p','career-phone-muted','Пригласить жителей'));
   for(const id of model.ids.filter(id=>id!==who)){
    const input=element('input');input.type='checkbox';input.value=id;
    field(name(id),input);checks.push(input);
   }
   activity.addEventListener('change',()=>{if(activity.value!=='meal'){let first=true;for(const c of checks)if(c.checked){if(first)first=false;else c.checked=false;}}});
   for(const c of checks)c.addEventListener('change',()=>{if(c.checked&&activity.value!=='meal')for(const other of checks)if(other!==c)other.checked=false;});
  }
  const start=Math.max(Math.ceil(root.minutes)+15,existing?.start??0),d=calendarAt(root.calendar,start);
  const date=element('input','family-phone-input');date.type='date';date.value=!existing&&initialDate&&initialDate>=d.iso?initialDate:d.iso;date.min=calendarAt(root.calendar,root.minutes).iso;date.max=calendarAt(root.calendar,root.minutes+30*1440).iso;date.setAttribute('aria-label','Дата в игре');
  field('Дата в игре',date);
  const clock=element('input','family-phone-input');clock.type='time';clock.value=d.time;clock.setAttribute('aria-label','Время начала');field('Время начала',clock);
  const duration=element('select','family-phone-input');duration.setAttribute('aria-label','Время на занятие');
  for(const n of [30,60,90,120,180]){const o=element('option',null,n+' мин.');o.value=String(n);duration.append(o);}
  duration.value=String([30,60,90,120,180].includes(existing?.end-existing?.start)?existing.end-existing.start:90);field('Время на занятие',duration);
  const error=element('p','career-phone-muted');error.setAttribute('role','status');card.append(error);
  card.append(button(existing?'Предложить новое время':'Предложить план',()=>{
   const live=getCurrent();if(!live)return;
   const w=familyPhoneWindow(live,date.value,clock.value,Number(duration.value)),peers=checks.filter(c=>c.checked).map(c=>c.value);
   if(!w||(!existing&&!peers.length)){error.textContent='Выбери участников и будущее игровое время (до 30 дней).';return;}
   const ok=apply(existing?{type:'revise',id:existing.id,revision:existing.revision,...w}:{type:'propose',activity:activity.value,peers,...w});
   if(!ok)error.textContent='Не удалось изменить план. Проверь время и участников.';
  },'career-phone-primary family-phone-submit'),button('Назад без изменений',()=>card.remove()));
  return card;
 }
 body.append(element('p','career-phone-person','СЕМЬЯ · '+name(who)),element('p','career-phone-muted','Договорённость добровольная. Каждый участник отвечает сам. Работа и потребности важнее плана.'));
 const editorSlot=element('div','family-phone-editor-slot');
 if(!compact||focusPlanId===null)body.append(button('＋ Новый план',()=>editorSlot.replaceChildren(editor()),'career-phone-primary family-phone-new'),editorSlot);
 if(startNew)editorSlot.replaceChildren(editor());
 body.append(element('h2','career-phone-section-title','Совместные планы'));
 if(!model.active.length)body.append(element('p','career-phone-muted','Пока нет совместных планов.'));
 for(const p of model.active.filter(p=>focusPlanId===null||p.id===focusPlanId)){
  const card=element('section','career-phone-card family-phone-plan');card.dataset.planId=String(p.id);
  card.append(element('strong',null,FAMILY_ACTIVITIES[p.activity]),element('span','phone-platform-call-status',p.label),
   element('p',null,windowLabel(root,p)),element('p','career-phone-muted',p.participants.map(id=>name(id)+(p.accepted.includes(id)?' ✓':' · ждёт ответа')).join(' / ')));
  const respond=decision=>apply({type:'respond',id:p.id,revision:p.revision,decision});
  if(p.canAccept)card.append(button('Согласиться',()=>respond('accept'),'career-phone-primary family-phone-accept'),button('Отказаться',()=>respond('decline'),'career-phone-secondary family-phone-decline'));
  else card.append(button('Отменить своё участие',()=>respond('withdraw'),'career-phone-secondary family-phone-withdraw'));
  if(p.canRevise)card.append(button('Перенести',()=>{card.querySelector('.family-phone-editor')?.remove();const form=editor(p);card.append(form);form.scrollIntoView({block:'nearest'});},'career-phone-secondary family-phone-revise'));
  body.append(card);
 }
 if(compact){if(focusPlanId!==null&&!model.active.some(p=>p.id===focusPlanId))body.append(element('p','career-phone-muted','План закрыт или выбранный персонаж не участвует. Выберите участника в игре.'));return;}
 body.append(element('h2','career-phone-section-title','Наши традиции'));
 if(!model.traditions.length)body.append(element('p','career-phone-muted','Традиции появляются из реально повторяющихся совместных занятий.'));
 for(const t of model.traditions){
  const card=element('section','career-phone-card family-phone-tradition');card.append(element('strong',null,FAMILY_ACTIVITIES[t.activity]),element('span','phone-platform-call-status',t.label),element('p',null,names(t.participants)),element('p','career-phone-muted','Последний раз: '+dateLabel(root,t.lastAt)));body.append(card);
 }
 const history=element('details','career-phone-card family-phone-history');history.append(element('summary',null,'История планов ('+model.history.length+')'));
 for(const p of model.history){history.append(element('p',null,FAMILY_ACTIVITIES[p.activity]+' · '+p.label+' · '+dateLabel(root,p.closedAt)+(p.attended?.length?' · Участвовали: '+names(p.attended):'')));}
 body.append(history);
}
