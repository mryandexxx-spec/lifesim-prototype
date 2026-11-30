/** LS09C1: optional root-v1 family plan lifecycle. No clock, queue, AI,
 * calendar, social score or resource ownership. Native execution is C2.
 * Only canonical completed social receipts can currently establish evidence;
 * never infer group attendance by combining pairs. */
import {createResidentMembership} from './resident-membership.js';
import {getPair} from './social-graph.js';
export const FAMILY_PLAN_SCHEMA=1;
export const FAMILY_PLAN_LIMIT=16;
export const FAMILY_HISTORY_LIMIT=24;
export const FAMILY_TRADITION_LIMIT=12;
const DAY=1440, HORIZON=30*DAY, MAX_TIME=10000000;
export const FAMILY_ACTIVITIES=Object.freeze({
 leisure:'Совместный досуг',conversation:'Общение',meal:'Семейный стол',
 music:'Музыка',sports:'Спорт',garden:'Сад',creative:'Творчество',pool:'Бассейн'
});
const active=['proposed','agreed','running'], terminal=['fulfilled','partial','cancelled','expired'];
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const time=x=>Number.isFinite(x)&&x>=0&&x<=MAX_TIME;
const serial=x=>Number.isSafeInteger(x)&&x>=1&&x<1e9;
const kind=x=>typeof x==='string'&&Object.hasOwn(FAMILY_ACTIVITIES,x);
const person=x=>typeof x==='string'&&/^(alex|mira|resident_[1-9][0-9]{0,8})$/.test(x);
const group=x=>Array.isArray(x)&&x.length>=2&&x.length<=4&&x.every(person)&&new Set(x).size===x.length;
const same=(a,b)=>a.length===b.length&&a.every(id=>b.includes(id));
const subset=(a,b)=>Array.isArray(a)&&a.length<=b.length&&new Set(a).size===a.length&&a.every(id=>b.includes(id));
const blank=()=>({schema:1,nextId:1,lastSocialSeq:0,plans:[],history:[],traditions:[]});
function membership(root){
 const pop=root.population;
 return createResidentMembership(['alex','mira',...Object.keys(pop?.residentsById??{})],pop?.linksByResident??{},pop?.kinship??[]);
}
function scope(root,ids){
 if(!group(ids))return null;
 const m=membership(root),dwelling=m.getDwellingId('alex');
 return ids.every(id=>m.getDwellingId(id)===dwelling)?dwelling:null;
}
const current=(r,p)=>scope(r,p.participants)===p.dwellingId;
const state=r=>r.familyPlans?.schema===1?r.familyPlans:blank();
const copy=x=>JSON.parse(JSON.stringify(x));
export function familyPlanView(root){return copy(state(root));}
const window=(start,end,now)=>Number.isInteger(start)&&Number.isInteger(end)&&time(start)&&time(end)&&start>=now&&end>start&&end<=now+HORIZON;
function archive(s,p,status,at,proof=null,attended=[]){
 s.plans=s.plans.filter(x=>x.id!==p.id);
 s.history=[...s.history,{...p,status,closedAt:at,proof,attended:[...attended].sort()}].slice(-FAMILY_HISTORY_LIMIT);
}
export function advanceFamilyPlans(root){
 const s=root.familyPlans;if(!s||!time(root.minutes))return false;
 let changed=false;
 for(const p of [...s.plans]){
  if(!current(root,p)){archive(s,p,'cancelled',root.minutes);changed=true;}
  else if(root.minutes>=p.end){archive(s,p,'expired',root.minutes);changed=true;}
 }
 return changed;
}
export function proposeFamilyPlan(root,{initiator,participants,activity,start,end}={}){
 if(!time(root.minutes)||!kind(activity)||!group(participants)||!participants.includes(initiator)||!window(start,end,root.minutes))return null;
 const dwellingId=scope(root,participants);if(!dwellingId)return null;
 advanceFamilyPlans(root);
 const s=state(root);if(s.plans.length>=FAMILY_PLAN_LIMIT||!serial(s.nextId))return null;
 const sorted=[...participants].sort();
 if(s.plans.some(p=>p.activity===activity&&same(p.participants,sorted)&&p.start===start&&p.end===end))return null;
 const p={id:s.nextId++,revision:1,initiator,participants:sorted,dwellingId,activity,start,end,createdAt:root.minutes,changedAt:root.minutes,accepted:[initiator],status:'proposed'};
 s.plans.push(p);root.familyPlans=s;return copy(p);
}
export function respondFamilyPlan(root,id,revision,resident,decision){
 advanceFamilyPlans(root);const s=root.familyPlans,p=s?.plans.find(x=>x.id===id);
 if(!p||p.revision!==revision||!p.participants.includes(resident)||!['accept','decline','withdraw'].includes(decision))return false;
 if(decision!=='accept'){archive(s,p,'cancelled',root.minutes);return true;}
 if(p.status!=='proposed'||p.accepted.includes(resident))return false;
 p.accepted=[...p.accepted,resident].sort();p.changedAt=root.minutes;
 if(p.accepted.length===p.participants.length)p.status='agreed';
 return true;
}
export function reviseFamilyPlan(root,id,revision,resident,start,end){
 advanceFamilyPlans(root);const p=root.familyPlans?.plans.find(x=>x.id===id);
 if(!p||p.revision!==revision||!['proposed','agreed'].includes(p.status)||!p.participants.includes(resident)||!serial(p.revision+1)||!window(start,end,root.minutes)||(p.start===start&&p.end===end))return false;
 Object.assign(p,{revision:p.revision+1,start,end,accepted:[resident],status:'proposed',changedAt:root.minutes});
 return true;
}
// C2 calls this only after native execution admission. This is not permission
// to start an action; the caller must still enforce all native gates.
export function markFamilyPlanRunning(root,id,revision){
 advanceFamilyPlans(root);const p=root.familyPlans?.plans.find(x=>x.id===id);
 if(!p||p.revision!==revision||p.status!=='agreed'||root.minutes<p.start||root.paused)return false;
 p.status='running';p.changedAt=root.minutes;return true;
}
export function commonFamilyInterval(busy,lo,hi,duration){
 if(!Array.isArray(busy)||busy.length>512||![lo,hi,duration].every(Number.isInteger)||!time(lo)||!time(hi)||duration<=0||hi<=lo||busy.some(x=>!Array.isArray(x)||x.length!==2||!x.every(time)||x[1]<=x[0]))return null;
 let t=lo;for(const [a,b] of [...busy].sort((x,y)=>x[0]-y[0]||x[1]-y[1])){
  if(b<=t)continue;if(t+duration<=a)break;t=Math.max(t,b);
 }return t+duration<=hi?t:null;
}
function traditionKey(activity,ids,dwelling){return [dwelling,activity,...ids].join('|');}
function addTradition(s,activity,ids,dwelling,at,seq){
 const key=traditionKey(activity,ids,dwelling),day=Math.floor(at/DAY);
 let t=s.traditions.find(x=>x.key===key);
 if(!t){
  if(s.traditions.length>=FAMILY_TRADITION_LIMIT){
   // Never evict active traditions to make space; discard oldest dormant/forming.
   const old=s.traditions.filter(x=>traditionStatus(x,at)!=='active').sort((a,b)=>a.lastAt-b.lastAt)[0];
   if(!old)return;
   s.traditions=s.traditions.filter(x=>x!==old);
  }
  t={key,activity,participants:ids,dwellingId:dwelling,days:[],firstAt:at,lastAt:at,lastSeq:seq,formedAt:null};
  s.traditions.push(t);
 }
 t.lastAt=at;t.lastSeq=seq;
 if(!t.days.includes(day))t.days=[...t.days,day].slice(-3);
 if(t.days.length>=3&&t.formedAt===null)t.formedAt=at;
}
// Provisional cadence; no effects/rewards, no replay of old social history.
export function traditionStatus(t,now){
 return t.formedAt===null?'forming':now-t.lastAt>=7*DAY?'dormant':'active';
}
// Bind only at an existing native arrival/using transition. No action
// admission, resource ownership or queue changes happen here.
const sessionActivity=s=>s?.shared?.mode==='leisure'?'leisure':s?.shared||s?.branchAction||s?.actionId&&s.actionId!=='talk'||s?.kind&&s.kind!=='talk'?null:'conversation';
export function restoreFamilySocialRef(raw){
 return record(raw)&&serial(raw.id)&&serial(raw.revision)?{id:raw.id,revision:raw.revision}:null;
}
function matchingSession(root,p,s){
 return Boolean(s&&s.phase==='using'&&p.status==='running'&&s.familyPlan?.id===p.id&&s.familyPlan?.revision===p.revision&&
  sessionActivity(s)===p.activity&&same(p.participants,[s.initiator,s.partner])&&current(root,p)&&
  p.changedAt>=p.start&&p.changedAt<=root.minutes);
}
export function bindFamilySocialSession(root,s){
 if(!s||s.phase!=='using'||s.familyPlan||!root.familyPlans)return false;
 const activity=sessionActivity(s),ids=[s.initiator,s.partner];
 if(!activity||!scope(root,ids))return false;
 advanceFamilyPlans(root);
 const p=root.familyPlans.plans.filter(p=>p.status==='agreed'&&p.activity===activity&&same(p.participants,ids)&&p.start<=root.minutes&&p.end>root.minutes)
  .sort((a,b)=>a.end-b.end||a.id-b.id)[0];
 if(!p||!markFamilyPlanRunning(root,p.id,p.revision))return false;
 s.familyPlan={id:p.id,revision:p.revision};return true;
}
export function settleFamilySocialSession(root,s,receipt){
 const p=root.familyPlans?.plans.find(p=>matchingSession(root,p,s));
 // Receipt is canonical; a failed action can only close the plan neutrally.
 const ok=receipt&&observeFamilySocialReceipt(root,receipt,p?.id??null,p?.revision??null);
 if(p&&root.familyPlans.plans.includes(p))archive(root.familyPlans,p,'cancelled',root.minutes);
 return Boolean(ok);
}
export function reconcileFamilySocial(root){
 if(!root.familyPlans)return false;
 let changed=advanceFamilyPlans(root);
 for(const p of [...root.familyPlans.plans]){
  if(p.status==='running'&&p.participants.length===2&&!matchingSession(root,p,root.socialAction)&&!matchingSession(root,p,root.additionalSocial)){
   archive(root.familyPlans,p,'cancelled',root.minutes);changed=true;
  }
 }
 return changed;
}
const activityForReceipt=r=>r.type==='leisure.accepted'?'leisure':r.type==='conversation.talk'||r.type==='talk'?'conversation':null;
export function observeFamilySocialReceipt(root,receipt,planId=null,revision=null){
 if(!record(receipt)||!time(root.minutes)||!time(receipt.at)||receipt.at>root.minutes||root.minutes-receipt.at>1||!serial(receipt.seq))return false;
 const activity=activityForReceipt(receipt),ids=[receipt.actorId,receipt.targetId].sort(),dwelling=scope(root,ids);
 if(!activity||!dwelling||receipt.seq!==root.socialGraph?.nextSeq-1)return false;
 const canonical=getPair(root.socialGraph,...ids)?.events?.find(e=>e.seq===receipt.seq);
 if(!canonical||canonical.type!==receipt.type||canonical.at!==receipt.at||canonical.actorId!==receipt.actorId||canonical.targetId!==receipt.targetId)return false;
 const s=state(root);if(receipt.seq<=s.lastSocialSeq)return false;
 s.lastSocialSeq=receipt.seq;addTradition(s,activity,ids,dwelling,receipt.at,receipt.seq);
 // Pair evidence may fulfill a pair plan, never a four-person event.
 // An explicitly bound session ID/revision is required; C2 owns that binding.
 const p=s.plans.find(x=>x.id===planId&&x.revision===revision);
 if(p&&p.status==='running'&&p.activity===activity&&p.dwellingId===dwelling&&same(p.participants,ids)&&receipt.at>=p.changedAt&&receipt.at<=p.end){
  archive(s,p,'fulfilled',receipt.at,'social:'+receipt.seq,ids);
 }
 root.familyPlans=s;return true;
}
function parsePlan(root,p,closed,next){
 if(!record(p)||!serial(p.id)||p.id>=next||!serial(p.revision)||!kind(p.activity)||!group(p.participants)||!p.participants.includes(p.initiator)||!subset(p.accepted,p.participants)||!p.accepted.length||typeof p.dwellingId!=='string'||!time(p.createdAt)||!time(p.changedAt)||p.createdAt>p.changedAt||p.changedAt>root.minutes||!Number.isInteger(p.start)||!Number.isInteger(p.end)||!time(p.start)||!time(p.end)||p.end<=p.start||p.end>p.changedAt+HORIZON)return null;
 if(!(closed?terminal:active).includes(p.status))return null;
 if(['agreed','running','fulfilled','partial'].includes(p.status)&&p.accepted.length!==p.participants.length)return null;
 const clean={id:p.id,revision:p.revision,initiator:p.initiator,participants:[...p.participants].sort(),dwellingId:p.dwellingId,activity:p.activity,start:p.start,end:p.end,createdAt:p.createdAt,changedAt:p.changedAt,accepted:[...p.accepted].sort(),status:p.status};
 if(!closed)return clean;
 if(!time(p.closedAt)||p.closedAt<p.changedAt||p.closedAt>root.minutes||!subset(p.attended,p.accepted))return null;
 if(['fulfilled','partial'].includes(p.status)){
  if(typeof p.proof!=='string'||!/^social:[1-9][0-9]{0,8}$/.test(p.proof)||p.attended.length<2||p.closedAt>p.end||p.closedAt<p.start||(p.status==='fulfilled')!==(p.attended.length===p.participants.length))return null;
 }else if(p.proof!==null||p.attended.length)return null;
 return {...clean,closedAt:p.closedAt,proof:p.proof,attended:[...p.attended].sort()};
}
export function restoreFamilyPlans(root,raw){
 delete root.familyPlans;
 if(raw===undefined)return;
 if(!record(raw)||raw.schema!==1||!serial(raw.nextId)||!Number.isSafeInteger(raw.lastSocialSeq)||raw.lastSocialSeq<0||raw.lastSocialSeq>=(root.socialGraph?.nextSeq??1)||!Array.isArray(raw.plans)||raw.plans.length>FAMILY_PLAN_LIMIT||!Array.isArray(raw.history)||raw.history.length>FAMILY_HISTORY_LIMIT||!Array.isArray(raw.traditions)||raw.traditions.length>FAMILY_TRADITION_LIMIT)throw new Error('Invalid family plans save');
 const s={...blank(),nextId:raw.nextId,lastSocialSeq:raw.lastSocialSeq},seen=new Set(),proofs=new Set();
 for(const [rows,closed,dest] of [[raw.plans,false,s.plans],[raw.history,true,s.history]]){
  for(const p of rows){
   const safe=parsePlan(root,p,closed,s.nextId);
   if(!safe||seen.has(safe.id))throw new Error('Invalid family plan record');
   if(safe.proof){const seq=Number(safe.proof.slice(7));if(seq>s.lastSocialSeq||proofs.has(seq))throw new Error('Invalid family plan proof');proofs.add(seq);}
   seen.add(safe.id);dest.push(safe);
  }
 }
 const keys=new Set();
 for(const t of raw.traditions){
  if(!record(t)||!kind(t.activity)||!group(t.participants)||typeof t.dwellingId!=='string'||!time(t.firstAt)||!time(t.lastAt)||t.firstAt>t.lastAt||t.lastAt>root.minutes||!serial(t.lastSeq)||t.lastSeq>s.lastSocialSeq||!Array.isArray(t.days)||!t.days.length||t.days.length>3||new Set(t.days).size!==t.days.length||!t.days.every((d,i)=>Number.isInteger(d)&&d>=Math.floor(t.firstAt/DAY)&&d<=Math.floor(t.lastAt/DAY)&&(!i||d>t.days[i-1]))||t.days.at(-1)!==Math.floor(t.lastAt/DAY)||!(t.formedAt===null&&t.days.length<3||time(t.formedAt)&&t.days.length===3&&t.formedAt>=t.firstAt&&t.formedAt<=t.lastAt))throw new Error('Invalid family tradition record');
  const ids=[...t.participants].sort(),key=traditionKey(t.activity,ids,t.dwellingId);
  if(t.key!==key||keys.has(key))throw new Error('Invalid family tradition key');
  keys.add(key);s.traditions.push({key,activity:t.activity,participants:ids,dwellingId:t.dwellingId,days:[...t.days],firstAt:t.firstAt,lastAt:t.lastAt,lastSeq:t.lastSeq,formedAt:t.formedAt});
 }
 root.familyPlans=s;advanceFamilyPlans(root);
 // Reconcile pair bindings with already restored native sessions. Other group
 // lanes are not admitted yet; unbound running plans fail closed on restore.
 reconcileFamilySocial(root);
 for(const p of s.plans.filter(x=>x.status==='running'&&x.participants.length>2))archive(s,p,'cancelled',root.minutes);
}
