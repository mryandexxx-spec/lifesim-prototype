import {recordFulfilledPlanReputation} from './reputation.js';
/** LS09C1: optional root-v1 family plan lifecycle. No clock, queue, AI,
 * calendar, social score or resource ownership. Native execution is C2.
 * Only canonical completed social receipts can currently establish evidence;
 * never infer group attendance by combining pairs. */
import {createResidentMembership} from './resident-membership.js';
import {admittedResidentIds,currentResidenceId,savedResidentActor,isIndependentSoloHousehold,residentMembership} from './resident-registry.js';
import {nextCareerShift} from './career-scheduler.js';
import {pendingWorkIncident} from './career-incidents.js';
import {getPair} from './social-graph.js';
import {diningSeatApproach,DINING_EAT_MINUTES} from './dining.js';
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
const blank=()=>({schema:1,nextId:1,lastSocialSeq:0,nextMealSeq:1,mealTracks:[],plans:[],history:[],traditions:[]});
function membership(root){
 if(isIndependentSoloHousehold(root))return residentMembership(root);
 const pop=root.population;
 return createResidentMembership(admittedResidentIds(root),pop?.linksByResident??{},pop?.kinship??[]);
}
function scope(root,ids){
 if(!group(ids))return null;
 const m=membership(root),dwelling=currentResidenceId(root);
 return ids.every(id=>m.getDwellingId(id)===dwelling)?dwelling:null;
}
const current=(r,p)=>scope(r,p.participants)===p.dwellingId;
const state=r=>r.familyPlans?.schema===1?r.familyPlans:blank();
const copy=x=>JSON.parse(JSON.stringify(x));
export function familyPlanView(root){return copy(state(root));}
// Optional motive, not a reservation or consent substitute. No scheduled
// automatic match viewing: the native sports witness is explicit/manual.
export function familySocialOptions(root,id){
 if(!root?.familyPlans||!root.autonomy?.enabled||root.paused||root.phoneCalls?.active||root.socialAction||root.additionalSocial)return [];
 const now=root.minutes,hour=now%DAY/60;
 if(hour<9||hour>=21)return [];
 const actor=id=>savedResidentActor(root,id);
 const free=id=>{
  const a=actor(id),contract=root.careerSystem?.byResident?.[id],shift=contract&&nextCareerShift(root.calendar,contract,Math.max(0,now-.001));
  return a&&!a.action&&a.autonomy?.enabled!==false&&a.autonomy?.nextAt<=now&&
   !root.actionQueues?.byResident?.[id]?.length&&!a.paused&&
   ['energy','hunger','hygiene','bladder'].every(k=>Number.isFinite(a.needs?.[k])&&a.needs[k]>=65)&&
   !(a.workRecovery?.until>now)&&!pendingWorkIncident(root,id)&&
   !['departing','working','waiting','returning'].includes(contract?.currentShift?.phase)&&!(shift&&shift.start-now<90);
 };
 return root.familyPlans.plans.filter(p=>p.status==='agreed'&&['conversation','music','leisure'].includes(p.activity)&&p.participants.length===2&&p.participants.includes(id)&&p.accepted.length===2&&current(root,p)&&p.start<=now&&p.end-now>=45&&p.participants.every(free))
  .sort((a,b)=>a.end-b.end||a.id-b.id).map(p=>({id:p.id,revision:p.revision,targetId:p.participants.find(x=>x!==id),activity:p.activity}));
}
export function familyAutoIntentLive(root,ref,id,peer){
 const p=root.familyPlans?.plans.find(p=>p.id===ref?.id&&p.revision===ref.revision);
 return Boolean(root.autonomy?.enabled&&p&&['agreed','running'].includes(p.status)&&p.end>root.minutes&&p.accepted.length===2&&same(p.participants,[id,peer])&&current(root,p));
}
// Read-only facts for the existing relationship card and biography. No
// separate biography receipt, notification or new relationship effect.
export function familyPairFacts(root,a,b){
 if(a===b||!scope(root,[a,b]))return {plans:[],traditions:[]};
 const both=x=>x.participants.includes(a)&&x.participants.includes(b)&&current(root,x);
 const s=state(root);
 return {plans:s.plans.filter(p=>both(p)&&p.end>root.minutes).sort((a,b)=>a.start-b.start||a.id-b.id).slice(0,3).map(p=>({id:p.id,activity:p.activity,start:p.start,status:p.status})),
 traditions:s.traditions.filter(both).map(t=>({activity:t.activity,participants:[...t.participants],status:traditionStatus(t,root.minutes)}))};
}
export function familyBiographyFacts(root,id){
 return state(root).traditions.filter(t=>t.participants.includes(id)&&t.formedAt!==null)
  .sort((a,b)=>b.formedAt-a.formedAt||a.key.localeCompare(b.key))
  .map(t=>({key:t.key,activity:t.activity,participants:[...t.participants],at:t.formedAt}));
}
// Read-only candidates; never consent, reserve, enqueue or change lifecycle.
export function familyMealCandidates(root,id){
 if(!root?.autonomy?.enabled||root.paused||!time(root.minutes))return [];
 return (root.familyPlans?.plans??[]).filter(p=>p.activity==='meal'&&['agreed','running'].includes(p.status)&&p.participants.includes(id)&&current(root,p)&&p.start<=root.minutes&&p.end-root.minutes>=8&&p.accepted.length===p.participants.length).sort((a,b)=>a.end-b.end||a.id-b.id).map(copy);
}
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
/** Residence transition closes only plans involving the departing person.
 * A running meal tracker must first settle through its real dining evidence.
 * Closed history/traditions and unrelated plans are retained by native policy.
 */
export function cancelFamilyPlansForResidence(root,id){
 const s=root.familyPlans;if(!s)return {ok:true,ids:[]};
 if(!person(id)||!time(root.minutes))return {ok:false,reason:'invalid-family-residence'};
 const plans=s.plans.filter(p=>p.participants.includes(id));
 if(s.mealTracks?.some(t=>t.ids.includes(id)||t.bestIds.includes(id)||t.planBestIds.includes(id)||plans.some(p=>p.id===t.planId&&p.revision===t.revision)))return {ok:false,reason:'family-meal-settlement-required'};
 for(const p of plans)archive(s,p,'cancelled',root.minutes);
 return {ok:true,ids:plans.map(p=>p.id)};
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
  if(b<=t)continue;if(t+duration<=a)break;t=Math.max(t,Math.ceil(b));
 }return t+duration<=hi?t:null;
}
function traditionKey(activity,ids,dwelling){return [dwelling,activity,...ids].join('|');}
function addTradition(s,activity,ids,dwelling,at,seq,source='social'){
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
 if(source==='meal')t.source='meal';else delete t.source;
 if(!t.days.includes(day))t.days=[...t.days,day].slice(-3);
 if(t.days.length>=3&&t.formedAt===null)t.formedAt=at;
}
// Provisional cadence; no effects/rewards, no replay of old social history.
export function traditionStatus(t,now){
 return t.formedAt===null?'forming':now-t.lastAt>=7*DAY?'dormant':'active';
}
// Bind only at an existing native arrival/using transition. No action
// admission, resource ownership or queue changes happen here.
const sessionActivity=s=>s?.shared?.mode==='leisure'?(s.shared.choiceId==='music'?'music':'leisure'):s?.shared||s?.branchAction||s?.actionId&&s.actionId!=='talk'||s?.kind&&s.kind!=='talk'?null:'conversation';
const canMatchActivity=(p,s)=>p.activity===sessionActivity(s)||p.activity==='leisure'&&sessionActivity(s)==='music'||p.activity==='sports'&&s?.shared?.mode==='leisure'&&s.shared.choiceId==='tv';
// Actual match receipt is owned by FANDOM-R2-C; ordinary TV is not sport.
// Require same physical TV, exact pair and receipt inside this completed session.
function completedSessionActivity(root,s){
 const activity=sessionActivity(s);
 if(activity==='leisure'&&s.shared.choiceId==='tv'){
  const tv=s.shared.tvPlan?.tvId||s.pairPlan?.tvId||s.shared.targetInstanceId;
  const ids=[s.initiator,s.partner],start=root.minutes-s.elapsed;
  if(tv&&Number.isFinite(start)&&root.sportsSharedWatch?.memories?.some(m=>m.tvId===tv&&same(m.pairIds||['alex','mira'],ids)&&m.at>start&&m.at<=root.minutes&&m.watchedMinutes>=15))return 'sports';
 }
 return activity;
}
export function restoreFamilySocialRef(raw){
 return record(raw)&&serial(raw.id)&&serial(raw.revision)?{id:raw.id,revision:raw.revision}:null;
}
function matchingSession(root,p,s){
 return Boolean(s&&s.phase==='using'&&p.status==='running'&&s.familyPlan?.id===p.id&&s.familyPlan?.revision===p.revision&&
  canMatchActivity(p,s)&&same(p.participants,[s.initiator,s.partner])&&current(root,p)&&
  p.changedAt>=p.start&&p.changedAt<=root.minutes);
}
/** Saved session references must point to the exact running plan, not just a valid ID. */
export function savedFamilySocialBindingValid(root,s){
 if(!s?.familyPlan)return true;
 const ref=s.familyPlan;
 return Object.keys(ref).length===2&&Boolean(root.familyPlans?.plans.some(p=>matchingSession(root,p,s)));
}
export function bindFamilySocialSession(root,s){
 if(!s||s.phase!=='using'||s.familyPlan||!root.familyPlans)return false;
 const activity=sessionActivity(s),ids=[s.initiator,s.partner];
 if(!activity||!scope(root,ids))return false;
 advanceFamilyPlans(root);
 const p=root.familyPlans.plans.filter(p=>p.status==='agreed'&&canMatchActivity(p,s)&&same(p.participants,ids)&&p.start<=root.minutes&&p.end>root.minutes)
  .sort((a,b)=>a.end-b.end||a.id-b.id)[0];
 if(!p||!markFamilyPlanRunning(root,p.id,p.revision))return false;
 s.familyPlan={id:p.id,revision:p.revision};return true;
}
export function settleFamilySocialSession(root,s,receipt){
 const p=root.familyPlans?.plans.find(p=>matchingSession(root,p,s));
 // Receipt is canonical; a failed action can only close the plan neutrally.
 const ok=receipt&&observeFamilySocialReceipt(root,receipt,p?.id??null,p?.revision??null,s);
 if(p&&root.familyPlans.plans.includes(p))archive(root.familyPlans,p,'cancelled',root.minutes);
 return Boolean(ok);
}
export function reconcileFamilySocial(root){
 if(!root.familyPlans)return false;
 let changed=advanceFamilyPlans(root);
 for(const p of [...root.familyPlans.plans]){
  if(p.status==='running'&&p.activity!=='meal'&&p.participants.length===2&&!matchingSession(root,p,root.socialAction)&&!matchingSession(root,p,root.additionalSocial)){
   archive(root.familyPlans,p,'cancelled',root.minutes);changed=true;
  }
 }
 return changed;
}
const activityForReceipt=r=>r.type==='leisure.accepted'?'leisure':r.type==='conversation.talk'||r.type==='talk'?'conversation':null;
export function observeFamilySocialReceipt(root,receipt,planId=null,revision=null,session=null){
 if(!record(receipt)||!time(root.minutes)||!time(receipt.at)||receipt.at>root.minutes||root.minutes-receipt.at>1||!serial(receipt.seq))return false;
 const baseActivity=activityForReceipt(receipt),ids=[receipt.actorId,receipt.targetId].sort(),dwelling=scope(root,ids);
 // The native session must still be the current one at settlement; an arbitrary
 // caller cannot relabel a generic graph receipt as a physical hobby/match.
 const live=session&&(session===root.socialAction||session===root.additionalSocial)&&session.phase==='using'&&same(ids,[session.initiator,session.partner]);
 const activity=baseActivity==='leisure'&&live?completedSessionActivity(root,session)||baseActivity:baseActivity;
 if(!activity||!dwelling||receipt.seq!==root.socialGraph?.nextSeq-1)return false;
 const canonical=getPair(root.socialGraph,...ids)?.events?.find(e=>e.seq===receipt.seq);
 if(!canonical||canonical.type!==receipt.type||canonical.at!==receipt.at||canonical.actorId!==receipt.actorId||canonical.targetId!==receipt.targetId)return false;
 const s=state(root);if(receipt.seq<=s.lastSocialSeq)return false;
 s.lastSocialSeq=receipt.seq;addTradition(s,activity,ids,dwelling,receipt.at,receipt.seq);
 // Pair evidence may fulfill a pair plan, never a four-person event.
 // An explicitly bound session ID/revision is required; C2 owns that binding.
 const p=s.plans.find(x=>x.id===planId&&x.revision===revision);
 if(p&&p.status==='running'&&(p.activity===activity||p.activity==='leisure'&&['music','sports'].includes(activity))&&p.dwellingId===dwelling&&same(p.participants,ids)&&receipt.at>=p.changedAt&&receipt.at<=p.end){
  archive(s,p,'fulfilled',receipt.at,'social:'+receipt.seq,ids);
  root.familyPlans=s;recordFulfilledPlanReputation(root,receipt,p.id,p.revision);
 }
 root.familyPlans=s;return true;
}

/** C2B: sample only the native eating interval. An action reference is
 * transient; the simulation must actually advance its elapsed minutes.
 * No presence-only credit or artificial food/relationship effects. */
const MEAL_OVERLAP=8,EPS=1e-6;
const tableToken=x=>typeof x==='string'&&/^[a-zA-Z0-9._:-]{1,100}$/.test(x);
export function captureFamilyMeal(root,id,actor,at){
 const a=actor?.action;
 if(!a||a.id!=='dining'||a.phase!=='using'||a.diningStage!=='eating'||a.portionTaken!==true||
    !time(at)||!Number.isFinite(a.elapsed)||a.elapsed<0||a.elapsed>=DINING_EAT_MINUTES||
    !tableToken(a.targetInstanceId)||!tableToken(a.diningSeatInstanceId)||
    ['departing','working','waiting','returning'].includes(root.careerSystem?.byResident?.[id]?.currentShift?.phase))return null;
 const goal=diningSeatApproach(root.world,a.targetInstanceId,a.diningSeatInstanceId);
 if(!goal||Math.hypot(actor.position.x-goal.x,actor.position.z-goal.z)>.36)return null;
 return {id,table:a.targetInstanceId,seat:a.diningSeatInstanceId,at,elapsed:a.elapsed,action:a};
}
export function collectFamilyMeal(samples,sample,minutes){
 if(!sample||!Array.isArray(samples))return;
 const duration=Math.min(minutes,DINING_EAT_MINUTES-sample.elapsed,sample.action.elapsed-sample.elapsed);
 if(duration>EPS)samples.push({id:sample.id,table:sample.table,seat:sample.seat,at:sample.at,end:sample.at+duration,actionContinues:sample.action.elapsed<DINING_EAT_MINUTES-EPS});
}
const getMealPlan=(s,t)=>s.plans.find(p=>p.id===t.planId&&p.revision===t.revision&&p.status==='running'&&p.activity==='meal');
function finishMeal(root,s,t){
 if(t.settled)return;
 t.settled=true;
 const p=getMealPlan(s,t);
 if(!t.bestIds.length){if(p)archive(s,p,root.minutes>=p.end?'expired':'cancelled',root.minutes);return;}
 const seq=s.nextMealSeq;if(!serial(seq)||!serial(seq+1)){if(p)archive(s,p,'cancelled',root.minutes);return;}
 s.nextMealSeq++;
 const dwelling=scope(root,t.bestIds);
 if(dwelling)addTradition(s,'meal',t.bestIds,dwelling,t.bestAt,seq,'meal');
 if(p){
  const valid=current(root,p)&&t.planBestIds.length>=2&&subset(t.planBestIds,p.participants)&&t.planBestAt>=p.start&&t.planBestAt<=p.end;
  if(valid)archive(s,p,same(t.planBestIds,p.participants)?'fulfilled':'partial',t.planBestAt,'meal:'+seq,t.planBestIds);
  else archive(s,p,root.minutes>=p.end?'expired':'cancelled',root.minutes);
 }
}
// Exact contiguous cohort, greatest qualified cohort per continuous table
// episode. A short overlapping subset is never credited to missing diners.
function mealSegment(root,s,t,ids,from,to){
 if(!same(t.ids,ids)){t.ids=ids;t.duration=0;}
 t.duration=Math.min(DINING_EAT_MINUTES,t.duration+to-from);t.lastAt=to;
 if(t.settled)return;
 if(t.duration+EPS>=MEAL_OVERLAP&&ids.length>=t.bestIds.length){t.bestIds=ids;t.bestAt=to;}
 const p=getMealPlan(s,t);
 const qualifiedEnd=p?Math.min(to,p.end):0;
 if(p&&subset(ids,p.participants)&&qualifiedEnd-Math.max(to-t.duration,p.start)+EPS>=MEAL_OVERLAP&&ids.length>=t.planBestIds.length){
  t.planBestIds=ids;t.planBestAt=qualifiedEnd;
 }
}
export function settleFamilyMeals(root,samples,from,to){
 if(!time(from)||!time(to)||to<=from)return;
 let s=root.familyPlans;
 if(!samples.length&&!s?.mealTracks?.length)return;
 const tables=new Map();
 for(const x of samples){
  if(!time(x.at)||Math.abs(x.at-from)>EPS||!time(x.end)||x.end<=from||x.end>to+EPS||!person(x.id)||!tableToken(x.table)||!tableToken(x.seat))continue;
  const rows=tables.get(x.table)||[];rows.push(x);tables.set(x.table,rows);
 }
 if(!s&&!Array.from(tables.values()).some(rows=>rows.length>=2))return;
 s=state(root);root.familyPlans=s;
 const old=s.mealTracks??[],remaining=[];
 for(const table of new Set([...old.map(t=>t.table),...tables.keys()])){
  const rows=tables.get(table)||[];
  // A duplicated seat/actor is not a valid shared meal.
  const usable=rows.filter(x=>rows.filter(y=>x.id===y.id||x.seat===y.seat).length===1);
  let t=old.find(x=>x.table===table);
  if(t&&Math.abs(t.lastAt-from)>EPS){finishMeal(root,s,t);t=null;}
  const ends=[...new Set(usable.map(x=>Math.min(to,x.end)))].sort((a,b)=>a-b);
  let at=from;
  for(const end of ends){
   const ids=usable.filter(x=>x.end>=end-EPS).map(x=>x.id).sort();
   if(end-at<=EPS)continue;
   if(!scope(root,ids)){if(t){finishMeal(root,s,t);t=null;}break;}
   if(!t){
    const p=s.plans.filter(p=>p.status==='agreed'&&p.activity==='meal'&&current(root,p)&&subset(ids,p.participants)&&at>=p.start&&p.end-at>=MEAL_OVERLAP)
      .sort((a,b)=>a.end-b.end||a.id-b.id)[0];
    if(p){p.status='running';p.changedAt=at;}
    t={table,ids:[],duration:0,lastAt:at,bestIds:[],bestAt:null,planId:p?.id??null,revision:p?.revision??null,planBestIds:[],planBestAt:null};
   }
   mealSegment(root,s,t,ids,at,end);at=end;
  }
  if(t){
   // At the last real bite, or expiry, settle once. A one-diner tail
   // cannot add attendance, even across a large speed jump.
   if(at<to-EPS||usable.filter(x=>x.end>=to-EPS&&x.actionContinues).length<2)finishMeal(root,s,t);
   else {if(getMealPlan(s,t)?.end<=to)finishMeal(root,s,t);remaining.push(t);}
  }
 }
 s.mealTracks=remaining.slice(0,2);
}
function restoreMealTracks(root,s,raw){
 if(raw===undefined)return;
 if(!Array.isArray(raw)||raw.length>2)throw Error('Invalid family meal tracking');
 const seen=new Set(),planIds=new Set();
 for(const t of raw){
  if(!record(t)||!tableToken(t.table)||seen.has(t.table)||!group(t.ids)||
    (t.settled!==undefined&&typeof t.settled!=='boolean')||!time(t.lastAt)||Math.abs(t.lastAt-root.minutes)>EPS||!Number.isFinite(t.duration)||t.duration<=0||t.duration>DINING_EAT_MINUTES+EPS||
    !Array.isArray(t.bestIds)||!(t.bestIds.length===0&&t.bestAt===null||group(t.bestIds)&&time(t.bestAt)&&t.bestAt<=t.lastAt)||
    !(t.planId===null&&t.revision===null||serial(t.planId)&&serial(t.revision))||
    !Array.isArray(t.planBestIds)||!(t.planBestIds.length===0&&t.planBestAt===null||group(t.planBestIds)&&time(t.planBestAt)&&t.planBestAt<=t.lastAt))throw Error('Invalid family meal track');
  seen.add(t.table);
  const p=getMealPlan(s,t);
  if(p&&(planIds.has(p.id)||!subset(t.planBestIds,p.participants)||t.planBestAt!==null&&(t.planBestAt<p.start||t.planBestAt>p.end)))throw Error('Invalid family meal binding');
  if(p)planIds.add(p.id);
  // Resume only from actually restored dining actions at this table.
  const live=t.ids.filter(id=>{const actor=savedResidentActor(root,id);return captureFamilyMeal(root,id,actor,root.minutes)?.table===t.table;});
  if(live.length<2||!scope(root,t.ids)){if(p)archive(s,p,'cancelled',root.minutes);continue;}
  s.mealTracks.push({...(t.settled?{settled:true}:{}),table:t.table,ids:[...t.ids].sort(),duration:t.duration,lastAt:t.lastAt,bestIds:[...t.bestIds].sort(),bestAt:t.bestAt,planId:p?.id??null,revision:p?.revision??null,planBestIds:p?[...t.planBestIds].sort():[],planBestAt:p?t.planBestAt:null});
 }
}

function parsePlan(root,p,closed,next){
 if(!record(p)||!serial(p.id)||p.id>=next||!serial(p.revision)||!kind(p.activity)||!group(p.participants)||!p.participants.includes(p.initiator)||!subset(p.accepted,p.participants)||!p.accepted.length||typeof p.dwellingId!=='string'||!time(p.createdAt)||!time(p.changedAt)||p.createdAt>p.changedAt||p.changedAt>root.minutes||!Number.isInteger(p.start)||!Number.isInteger(p.end)||!time(p.start)||!time(p.end)||p.end<=p.start||p.end>p.changedAt+HORIZON)return null;
 if(!(closed?terminal:active).includes(p.status))return null;
 if(['agreed','running','fulfilled','partial'].includes(p.status)&&p.accepted.length!==p.participants.length)return null;
 const clean={id:p.id,revision:p.revision,initiator:p.initiator,participants:[...p.participants].sort(),dwellingId:p.dwellingId,activity:p.activity,start:p.start,end:p.end,createdAt:p.createdAt,changedAt:p.changedAt,accepted:[...p.accepted].sort(),status:p.status};
 if(!closed)return clean;
 if(!time(p.closedAt)||p.closedAt<p.changedAt||p.closedAt>root.minutes||!subset(p.attended,p.accepted))return null;
 if(['fulfilled','partial'].includes(p.status)){
  if(typeof p.proof!=='string'||!/^(social|meal):[1-9][0-9]{0,8}$/.test(p.proof)||((p.activity==='meal')!==p.proof.startsWith('meal:'))||p.attended.length<2||p.closedAt>p.end||p.closedAt<p.start||(p.status==='fulfilled')!==(p.attended.length===p.participants.length))return null;
 }else if(p.proof!==null||p.attended.length)return null;
 return {...clean,closedAt:p.closedAt,proof:p.proof,attended:[...p.attended].sort()};
}
export function restoreFamilyPlans(root,raw){
 delete root.familyPlans;
 if(raw===undefined)return;
 if(!record(raw)||raw.schema!==1||!serial(raw.nextId)||!Number.isSafeInteger(raw.lastSocialSeq)||raw.lastSocialSeq<0||raw.lastSocialSeq>=(root.socialGraph?.nextSeq??1)||!Array.isArray(raw.plans)||raw.plans.length>FAMILY_PLAN_LIMIT||!Array.isArray(raw.history)||raw.history.length>FAMILY_HISTORY_LIMIT||!Array.isArray(raw.traditions)||raw.traditions.length>FAMILY_TRADITION_LIMIT)throw new Error('Invalid family plans save');
 const nextMealSeq=raw.nextMealSeq??1;
 if(!serial(nextMealSeq))throw Error('Invalid family meal sequence');
 const s={...blank(),nextId:raw.nextId,lastSocialSeq:raw.lastSocialSeq,nextMealSeq},seen=new Set(),proofs=new Set();
 for(const [rows,closed,dest] of [[raw.plans,false,s.plans],[raw.history,true,s.history]]){
  for(const p of rows){
   const safe=parsePlan(root,p,closed,s.nextId);
   if(!safe||seen.has(safe.id))throw new Error('Invalid family plan record');
   if(safe.proof){const [source,number]=safe.proof.split(':');const seq=Number(number);if((source==='meal'?seq>=s.nextMealSeq:seq>s.lastSocialSeq)||proofs.has(safe.proof))throw new Error('Invalid family plan proof');proofs.add(safe.proof);}
   seen.add(safe.id);dest.push(safe);
  }
 }
 const keys=new Set();
 for(const t of raw.traditions){
  if(!record(t)||!kind(t.activity)||!group(t.participants)||typeof t.dwellingId!=='string'||!time(t.firstAt)||!time(t.lastAt)||t.firstAt>t.lastAt||t.lastAt>root.minutes||!serial(t.lastSeq)||(t.source==='meal'?t.activity!=='meal'||t.lastSeq>=s.nextMealSeq:t.lastSeq>s.lastSocialSeq)||!Array.isArray(t.days)||!t.days.length||t.days.length>3||new Set(t.days).size!==t.days.length||!t.days.every((d,i)=>Number.isInteger(d)&&d>=Math.floor(t.firstAt/DAY)&&d<=Math.floor(t.lastAt/DAY)&&(!i||d>t.days[i-1]))||t.days.at(-1)!==Math.floor(t.lastAt/DAY)||!(t.formedAt===null&&t.days.length<3||time(t.formedAt)&&t.days.length===3&&t.formedAt>=t.firstAt&&t.formedAt<=t.lastAt))throw new Error('Invalid family tradition record');
  const ids=[...t.participants].sort(),key=traditionKey(t.activity,ids,t.dwellingId);
  if(t.key!==key||keys.has(key))throw new Error('Invalid family tradition key');
  keys.add(key);s.traditions.push({key,activity:t.activity,participants:ids,dwellingId:t.dwellingId,days:[...t.days],firstAt:t.firstAt,lastAt:t.lastAt,lastSeq:t.lastSeq,formedAt:t.formedAt,...(t.source==='meal'?{source:'meal'}:{})});
 }
 root.familyPlans=s;restoreMealTracks(root,s,raw.mealTracks);advanceFamilyPlans(root);
 reconcileFamilySocial(root);
 for(const p of s.plans.filter(x=>x.status==='running'&&(x.activity==='meal'?!s.mealTracks.some(t=>getMealPlan(s,t)===x):x.participants.length>2)))archive(s,p,'cancelled',root.minutes);
}
