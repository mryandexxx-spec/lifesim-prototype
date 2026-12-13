import {isIndependentSoloHousehold,admittedResidentIds,savedResidentActor} from './resident-registry.js';
/** LOT-D2d: deterministic, bounded idle swimming in the existing household.
 * One swim action, one clock, one queue, no PlayCanvas or separate rewards.
 */
import {evaluatePoolLeisure} from './gifts-leisure.js';
import {activityAdmission} from './pool-swim-runtime.js';
import {deriveAxes,preferenceAffinity} from './trait-catalog.js';
import {planPoolAdmission,poolResident,poolHouseholdActors} from './pool-navigation.js';
import {residentUnavailableForHome} from './career-work.js';
import {nextCareerShift} from './career-scheduler.js';
import {pendingWorkIncident} from './career-incidents.js';
export const POOL_AUTO_POLICY=Object.freeze({
  startHour:8,endHour:19,slotMinutes:180,dailyLimit:1,cooldown:240,workBuffer:140,
  needs:Object.freeze({energy:72,hunger:62,bladder:65,hygiene:42,fun:30,social:40}),
  minMood:56
});
const IDS=['alex','mira'],MAX=10000000;
const actor=poolResident;
const residentIds=root=>poolHouseholdActors(root).map(([id])=>id);
const validTime=(v,now)=>Number.isFinite(v)&&v>=0&&v<=now&&v<=MAX;
const day=n=>Math.floor(n/1440);
const fresh=()=>({lastSlot:-1,lastStart:null,count:0});
export function restorePoolAutoRoutine(raw,now=480,ids=IDS){
  if(!validTime(now,MAX))now=480;
  const same=raw?.schema===1&&raw?.dayIndex===day(now),byResident={};
  // The omitted argument retains legacy v1 defaults. Explicit scope is authoritative.
  for(const id of [...new Set(ids.filter(id=>IDS.includes(id)||typeof id==='string'&&/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/.test(id)))]){
    const r=raw?.schema===1?raw.byResident?.[id]:null,s=fresh();
    if(r&&typeof r==='object'&&!Array.isArray(r)){
      if(Number.isSafeInteger(r.lastSlot)&&r.lastSlot>=-1&&
        r.lastSlot<=Math.floor(now/POOL_AUTO_POLICY.slotMinutes))s.lastSlot=r.lastSlot;
      if(validTime(r.lastStart,now))s.lastStart=r.lastStart;
      if(same&&Number.isSafeInteger(r.count)&&r.count>=0&&
        r.count<=POOL_AUTO_POLICY.dailyLimit)s.count=r.count;
    }
    byResident[id]=s;
  }
  return {schema:1,dayIndex:day(now),byResident};
}
export function restorePoolRoutineForHousehold(root,raw){
  const ids=residentIds(root),result=restorePoolAutoRoutine(raw,root.minutes,ids);
  if(isIndependentSoloHousehold(root)&&raw?.schema===1)for(const id of admittedResidentIds(root)){
    if(ids.includes(id)||!Object.hasOwn(raw.byResident||{},id))continue;
    const at=savedResidentActor(root,id)?.minutes;
    if(!validTime(at,root.minutes))throw new TypeError('Invalid inactive pool clock');
    result.byResident[id]=restorePoolAutoRoutine({...raw,dayIndex:day(at)},at,[id]).byResident[id];
  }
  return result;
}
function routine(root){
  const ids=residentIds(root),current=root.poolAutoRoutine,known=isIndependentSoloHousehold(root)?admittedResidentIds(root):ids;
  if(current?.schema!==1||current.dayIndex!==day(root.minutes)||ids.some(id=>!current.byResident?.[id])||Object.keys(current.byResident||{}).some(id=>!known.includes(id)))
    root.poolAutoRoutine=restorePoolRoutineForHousehold(root,current);
  return root.poolAutoRoutine;
}
export function poolAutoDraw(id,slot,poolId){
  let h=2166136261;
  for(const c of id+':'+slot+':'+poolId)h=Math.imul(h^c.charCodeAt(0),16777619);
  return (h>>>0)/4294967296;
}
export function poolAutoChance(profile){
  const axes=deriveAxes(profile);
  return Math.max(.12,Math.min(.65,.40+.24*(axes.creativity-.5)+
    .20*(axes.sociability-.5)+.16*preferenceAffinity(profile,'games')-
    .12*preferenceAffinity(profile,'calm_leisure')));
}
export function considerAutonomousPool(root,id){
  if(!actor(root,id)||!Number.isFinite(root?.minutes)||
    root.minutes<0||root.minutes>MAX||!root.poolAutoRoutine)return null;
  const P=POOL_AUTO_POLICY,now=root.minutes,item=routine(root).byResident[id];
  const slot=Math.floor(now/P.slotMinutes);
  if(item.lastSlot>=slot)return null;
  item.lastSlot=slot;
  if(!eligible(root,id,item))return null;
  const a=actor(root,id);
  for(const p of root.world?.outdoors?.pools||[]){
    if(poolAutoDraw(id,slot,p.poolId)>=poolAutoChance(a.personality))continue;
    const poolId=p.poolId;
    if(a.mind?.wish?.id!=='pool.swim'){
      if(a.needs.social<=52){
        for(const [peer] of poolHouseholdActors(root)){
          const budget=root.poolAutoRoutine.byResident[peer];
          if(peer===id||!budget||!eligible(root,peer,budget))continue;
          const chat={poolId,actionId:'chat',targetId:peer};
          if(evaluatePoolLeisure(root,id,peer)?.accepted&&activityAdmission(root,id,chat))return chat;
        }
      }
      const mode=a.needs.energy<77?'rest':
        a.needs.fun<=47||preferenceAffinity(a.personality,'calm_leisure')>0&&a.needs.fun<60?'float':
        a.needs.energy>=90&&a.needs.hunger>=75?'train':null;
      if(mode&&activityAdmission(root,id,{poolId,actionId:mode}))return {poolId,actionId:mode};
    }
    const plan=planPoolAdmission(root,id,poolId);
    if(plan)return {poolId,actionId:'swim',fixtureId:plan.fixtureId};
  }
  return null;
}
function eligible(root,id,item){
  const P=POOL_AUTO_POLICY,now=root.minutes,a=actor(root,id),hour=now%1440/60;
  if(!a||root.paused||!root.autonomy?.enabled||a.action||
    a.autonomy?.nextAt>now||root.socialAction||root.phoneCalls?.active||[root.additionalSocial?.initiator,root.additionalSocial?.partner].includes(id)||residentUnavailableForHome(root,id)||
    (root.actionQueues?.byResident?.[id]||[]).length||
    hour<P.startHour||hour>=P.endHour||
    Object.entries(P.needs).some(([need,min])=>!Number.isFinite(a.needs?.[need])||a.needs[need]<min)||
    !Number.isFinite(a.mind?.mood?.value)||a.mind.mood.value<P.minMood||
    item.count>=P.dailyLimit||
    (item.lastStart!==null&&now-item.lastStart<P.cooldown)||
    pendingWorkIncident(root,id))return null;
  const work=root.careerSystem?.byResident?.[id];
  if(work){
    if(work.currentShift&&work.currentShift.phase!=='pending')return null;
    const next=nextCareerShift(root.calendar,work,Math.max(0,now-.001));
    if(next&&next.start-now<P.workBuffer)return null;
  }
  return true;
}
export function recordAutonomousPoolStart(root,id){
  const a=actor(root,id);
  if(!a||a.action?.id!=='swim'||a.action.automatic!==true)return false;
  const paired=a.action.waterPair?.owner===id?actor(root,a.action.waterPair.partner):null;
  if(paired&&paired.action?.waterPair?.session!==a.action.runId)return false;
  const byId=routine(root).byResident;
  if(paired)paired.action.automatic=true;
  for(const who of paired?[id,a.action.waterPair.partner]:[id]){
    const item=byId[who];
    item.count=Math.min(POOL_AUTO_POLICY.dailyLimit,item.count+1);
    item.lastStart=root.minutes;
    item.lastSlot=Math.floor(root.minutes/POOL_AUTO_POLICY.slotMinutes);
  }
  return true;
}
