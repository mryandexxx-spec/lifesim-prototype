/** LS-03: passive bounded life chains from canonical committed facts. */
import {calendarAt,parseCivilDate} from './calendar-core.js';
export const CHAIN_LIMIT=64,CHAIN_ACTIVE_LIMIT=8;
const AGE=30*1440;
const starts={friend:'intro',conflict:'conflict',art:'interest',career:'hire'};
const titles={friend:'Как складывалась дружба',conflict:'После конфликта',art:'Творческий путь',career:'Профессиональный путь'};
const labels={intro:'Познакомились',talk:'Продолжили общаться',friendship:'Стали друзьями',close:'Стали близкими друзьями',conflict:'Возник конфликт',refused:'Перемирие не принято',truce:'Перемирие принято',recovery:'Неприязнь преодолена',interest:'Появилось увлечение рисованием',artwork:'Создана картина',sale:'Картина продана',hire:'Устроился на работу',promotion:'Получено повышение',specialization:'Выбрана специализация',termination:'Трудовой договор завершён'};
const id=x=>typeof x==='string'&&/^(alex|mira|resident_[1-9][0-9]{0,8})$/.test(x);
const token=x=>typeof x==='string'&&x.length>0&&x.length<=200&&/^[a-zA-Z0-9._:@#-]+$/.test(x);
const time=x=>Number.isFinite(x)&&x>=0;
const actor=(r,x)=>x==='alex'?r:x==='mira'?r.otherSim:r.population?.residentsById?.[x]?.actor;
function resident(r,x){return id(x)&&!!actor(r,x)&&(x==='alex'||x==='mira'||r.population?.linksByResident?.[x]?.dwellingId===r.population?.linksByResident?.alex?.dwellingId);}
const shared=e=>e.lane==='friend'||e.lane==='conflict';
const people=e=>shared(e)?[e.actor,e.peer].sort():[e.actor];
const key=e=>JSON.stringify([e.lane,people(e)]);
const blank=()=>({schema:1,socialThrough:0,active:[],completed:[]});
const get=r=>r.lifeChains?.schema===1?r.lifeChains:blank();
const terminal=x=>x==='done'||x==='changed';
const expiry=t=>t.lane==='career'?90*1440:AGE;
const alive=(t,at)=>at-t.steps.at(-1).at<=expiry(t);
const valid=(e,r)=>e&&Object.hasOwn(starts,e.lane)&&Object.hasOwn(labels,e.kind)&&id(e.actor)&&
 (shared(e)?id(e.peer)&&e.peer!==e.actor:e.peer===null)&&token(e.context)&&token(e.proof)&&
 time(e.at)&&e.at<=r.minutes&&typeof e.date==='string'&&!!parseCivilDate(e.date)&&
 (e.work===null||token(e.work))&&(e.rank===null||Number.isInteger(e.rank)&&e.rank>0&&e.rank<=100);
function proofMatches(e){
 if(shared(e))return e.context==='social'&&/^social:[1-9][0-9]*$/.test(e.proof)&&e.work===null&&e.rank===null;
 if(e.lane==='art'){
  if(!/^drawing:[0-9]+$/.test(e.context)||e.rank!==null)return false;
  if(e.kind==='interest')return e.work===null&&e.proof==='interest:'+e.actor+':'+e.context.slice(8);
  if(e.kind==='artwork')return !!e.work&&e.proof==='work:'+e.work;
  return e.kind==='sale'&&!!e.work&&e.proof.startsWith('sale:');
 }
 if(e.lane==='career'&&e.work===null){
  if(e.kind==='promotion')return e.rank!==null&&e.proof==='promotion:'+e.context+':'+e.rank;
  if(e.rank!==null)return false;
  return e.kind==='specialization'?e.proof.startsWith('specialization:'+e.context+':'):['hire','termination'].includes(e.kind)&&e.proof===e.kind+':'+e.context;
 }
 return false;
}
function next(t,e){
 const s=t.phase,k=e.kind;
 switch(e.lane){
 case 'friend':
  if(k==='conflict')return 'changed';
  if(s==='start'&&k==='talk')return 'progress';
  if(s==='progress'&&(k==='friendship'||k==='close'))return 'done';break;
 case 'conflict':
  if(s==='start'&&k==='refused')return 'refused';
  if((s==='start'||s==='refused')&&k==='truce')return 'progress';
  if(s==='progress'&&k==='recovery')return 'done';
  if(s==='progress'&&k==='conflict')return 'changed';break;
 case 'art':
  if(s==='start'&&k==='artwork'&&e.work)return 'progress';
  if(s==='progress'&&k==='sale'&&e.work===t.steps.at(-1).work)return 'done';break;
 case 'career':
  if(k==='termination')return 'changed';
  if(k==='promotion'&&e.rank>(t.steps.filter(x=>x.kind==='promotion').at(-1)?.rank??0))return s==='start'?'progress':'done';
  if(s==='progress'&&k==='specialization')return 'done';break;
 }return s;
}
function begin(e){return {key:key(e),lane:e.lane,people:people(e),context:e.context,phase:'start',steps:[e]};}
function evolve(t,e){
 if(t.key!==key(e)||t.context!==e.context||e.at<t.steps.at(-1).at||!alive(t,e.at)||t.steps.some(x=>x.proof===e.proof))return t;
 const phase=next(t,e);return phase===t.phase?t:{...t,phase,steps:[...t.steps,e]};
}
function clean(e){return {lane:e.lane,kind:e.kind,actor:e.actor,peer:e.peer,context:e.context,proof:e.proof,at:e.at,date:e.date,work:e.work,rank:e.rank};}
function admit(state,e){
 const k=key(e),i=state.active.findIndex(t=>t.key===k),t=state.active[i];
 if(state.active.some(t=>t.steps.some(x=>x.lane===e.lane&&x.proof===e.proof))||state.completed.some(t=>t.steps.some(x=>x.lane===e.lane&&x.proof===e.proof)))return state;
 if(!t){
  if(e.kind!==starts[e.lane]||state.active.length>=CHAIN_ACTIVE_LIMIT||state.completed.length+state.active.length>=CHAIN_LIMIT||
    people(e).some(id=>state.active.filter(t=>t.people.includes(id)).length>=2))return state;
  return {...state,active:[...state.active,begin(e)]};
 }
 // Native new employment supersedes a stale unfinished contract, never joins it.
 if((e.lane==='career'&&e.kind==='hire'||e.lane==='art'&&e.kind==='interest'&&t.phase==='start')&&t.context!==e.context&&e.at>=t.steps.at(-1).at)return {...state,active:state.active.map((x,j)=>j===i?begin(e):x)};
 const u=evolve(t,e);if(u===t)return state;
 return terminal(u.phase)?{...state,active:state.active.filter((_,j)=>j!==i),completed:[...state.completed,u]}:{...state,active:state.active.map((x,j)=>j===i?u:x)};
}
function observe(root,lane,kind,who,context,proof,{peer=null,work=null,rank=null,socialSeq=null}={}){
 if(!resident(root,who)||(peer!==null&&!resident(root,peer)))return false;
 let date;try{date=calendarAt(root.calendar,root.minutes).iso;}catch{return false;}
 const e={lane,kind,actor:who,peer,context,proof,at:root.minutes,date,work,rank};if(!valid(e,root)||!proofMatches(e))return false;
 const old=get(root);
 if(socialSeq!==null&&(!Number.isSafeInteger(socialSeq)||socialSeq<=old.socialThrough))return false;
 const kept=old.active.filter(t=>alive(t,root.minutes));
 let s=kept.length===old.active.length?old:{...old,active:kept};
 s=admit(s,e);
 if(s!==old){root.lifeChains=s;return true;}return false;
}
export function restoreLifeChains(root,raw){
 delete root.lifeChains;
 if(raw?.schema!==1||!Number.isSafeInteger(raw.socialThrough)||raw.socialThrough<0||raw.socialThrough>=(root.socialGraph?.nextSeq??1)||
 !Array.isArray(raw.active)||!Array.isArray(raw.completed)||raw.active.length>CHAIN_ACTIVE_LIMIT||raw.active.length+raw.completed.length>CHAIN_LIMIT)return;
 const active=[],completed=[],seen=new Set(),keys=new Set(),counts=new Map();
 for(const [list,finished] of [[raw.active,false],[raw.completed,true]])for(const t of list){
  if(!Array.isArray(t?.steps)||t.steps.length<1||t.steps.length>5||!t.steps.every(e=>valid(e,root)&&proofMatches(e)&&calendarAt(root.calendar,e.at).iso===e.date))return;
  const es=t.steps.map(clean);if(es[0].kind!==starts[es[0].lane])return;
  let u=begin(es[0]);for(const e of es.slice(1)){if(terminal(u.phase))return;const next=evolve(u,e);if(next===u)return;u=next;}
  if(terminal(u.phase)!==finished||u.phase!==t.phase||u.context!==t.context||u.key!==t.key||u.lane!==t.lane||JSON.stringify(u.people)!==JSON.stringify(t.people))return;
  for(const e of es){const k=e.lane+':'+e.proof;if(seen.has(k))return;seen.add(k);if(shared(e)&&(!/^social:[1-9][0-9]*$/.test(e.proof)||Number(e.proof.slice(7))>raw.socialThrough))return;}
  if(!finished){if(!alive(u,root.minutes))continue;if(keys.has(u.key))return;keys.add(u.key);for(const id of u.people){counts.set(id,(counts.get(id)||0)+1);if(counts.get(id)>2)return;}active.push(u);}else completed.push(u);
 }
 if(active.length||completed.length||raw.socialThrough)root.lifeChains={schema:1,socialThrough:raw.socialThrough,active,completed};
}
const positives=new Set(['talk','conversation.talk','acquaint.chat','gift.accepted','leisure.accepted','phone.call','sports.discuss','friend.tease','friend.confide']);
const conflicts=new Set(['argue','conversation.argue','rival.taunt']);
export function recordChainSocial(root,receipt,before){
 const a=receipt?.actorId,b=receipt?.targetId,p=root.socialGraph?.pairs?.[JSON.stringify([a,b].sort())],e=p?.events?.at(-1);
 if(!before||!resident(root,a)||!resident(root,b)||a===b||!e||e.seq!==receipt.seq||e.at!==root.minutes||e.type!==receipt.type||e.actorId!==a||e.targetId!==b||e.seq<=get(root).socialThrough)return false;
 const opt={peer:b,socialSeq:e.seq},proof='social:'+e.seq;
 let changed=false;
 if(e.type==='introduced')changed=observe(root,'friend','intro',a,'social',proof,opt)||changed;
 else if(conflicts.has(e.type)){changed=observe(root,'friend','conflict',a,'social',proof,opt)||changed;changed=observe(root,'conflict','conflict',a,'social',proof,opt)||changed;}
 else if(e.type==='rival.truce.refused')changed=observe(root,'conflict','refused',a,'social',proof,opt)||changed;
 else if(e.type==='rival.truce')changed=observe(root,'conflict','truce',a,'social',proof,opt)||changed;
 else if(positives.has(e.type)){
  const milestone=before.friendship==='none'&&p.friendship!=='none'?p.friendship==='close'?'close':'friendship':before.friendship==='friends'&&p.friendship==='close'?'close':'talk';
  changed=observe(root,'friend',milestone,a,'social',proof,opt)||changed;
  if(before.rivalry!=='none'&&p.rivalry==='none')changed=observe(root,'conflict','recovery',a,'social',proof,opt)||changed;
 }
 if(changed){root.lifeChains={...get(root),socialThrough:e.seq};return true;}
 return false;
}
export function recordChainInterest(root,who,stamp){
 if(!['alex','mira'].includes(who)||actor(root,who)?.hobbyHabits?.experience?.drawing?.acquiredAt!==stamp||stamp!==Math.round(root.minutes*1000))return false;
 return observe(root,'art','interest',who,'drawing:'+stamp,'interest:'+who+':'+stamp);
}
export function recordChainArtwork(root,who,work){
 const stamp=actor(root,who)?.hobbyHabits?.experience?.drawing?.acquiredAt;
 if(!Number.isSafeInteger(stamp)||!['alex','mira'].includes(who))return false;
 return observe(root,'art','artwork',who,'drawing:'+stamp,'work:'+work.id,{work:work.id});
}
export function recordChainSale(root,who,work,entry){
 const t=get(root).active.find(t=>t.lane==='art'&&t.people[0]===who&&t.phase==='progress'&&t.steps.at(-1).work===work.id);
 return t?observe(root,'art','sale',who,t.context,'sale:'+entry.id,{work:work.id}):false;
}
export function recordChainCareer(root,who,kind,c){
 if(kind==='hire')return observe(root,'career',kind,who,c.employmentId,'hire:'+c.employmentId);
 if(kind==='promotion')return observe(root,'career',kind,who,c.employmentId,'promotion:'+c.employmentId+':'+c.level,{rank:c.level});
 if(kind==='specialization')return observe(root,'career',kind,who,c.employmentId,'specialization:'+c.employmentId+':'+c.specialization.id+':'+Math.round(root.minutes*1000));
 return false;
}
export function recordChainTermination(root,who,archived){
 const latest=root.careerSystem?.endedContracts?.[who]?.at(-1);
 if(!latest||root.careerSystem.byResident?.[who]||latest.employmentId!==archived?.employmentId||
 latest.at!==archived.at||latest.at!==Math.floor(root.minutes)||latest.reason!==archived.reason||
 !['resigned','dismissed'].includes(latest.reason))return false;
 return observe(root,'career','termination',who,latest.employmentId,'termination:'+latest.employmentId);
}
export function chainRows(root,who){
 if(!resident(root,who))return [];
 const s=get(root);
 return [...s.active.filter(t=>alive(t,root.minutes)),...s.completed].filter(t=>t.people.includes(who)&&t.steps.length>=2).map(t=>({
 id:t.lane+':'+t.steps[0].proof,title:titles[t.lane],phase:t.phase,peer:t.people.find(x=>x!==who)||null,
 steps:t.steps.map(e=>({label:labels[e.kind],date:e.date,at:e.at})),at:t.steps.at(-1).at
 })).sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
}
export function chainArchiveFull(root){return get(root).completed.length>=CHAIN_LIMIT;}
