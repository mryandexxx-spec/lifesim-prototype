/** LP04 candidate: bounded evidence of repeated voluntary hobby completion.
 * Pure projection only. No scheduling, persistence or reward ownership.
 * The future integration must call this exclusively at validated native completion.
 */
import {HOBBY_ACTIVITIES,HOBBY_CONTENT,READING_ACTIVITY_ID,MUSIC_ACTIVITY_ID,MUSIC_DANCE_ACTIVITY_ID} from './hobby-reading.js';
import {PAINT_ACTIVITY_ID} from './painting.js';
import {preferenceAffinity,validateSelection,validatePreferences,PROFILE_RULES,PREFERENCE_CATALOG} from './trait-catalog.js';
const tags=Object.freeze(['books','music','drawing']);
const tagByActivity=Object.freeze({
  [READING_ACTIVITY_ID]:'books',[MUSIC_ACTIVITY_ID]:'music',
  [MUSIC_DANCE_ACTIVITY_ID]:'music',[PAINT_ACTIVITY_ID]:'drawing'
});
const validTime=n=>Number.isFinite(n)&&n>=0&&n<=10000000;
const day=n=>Math.floor(n/1440);
const DAYS=7,MIN_DAYS=3;
// LP05: provisional tolerance, not a calendar appointment or new eligibility gate.
const ROUTINE_RADIUS_MINUTES=120;
function restoreRoutineSamples(raw,evidence,watermarks,now){
  const result={};
  for(const tag of tags){
    if(!Array.isArray(raw?.[tag])||!evidence[tag])continue;
    const byDay=new Map();
    for(const sample of raw[tag]){
      const d=sample?.day,s=sample?.start;
      if(!evidence[tag].includes(d)||!Number.isSafeInteger(s)||s<0||
        s>watermarks[tag]||s>Math.round(now*1000)||day(s/1000)>d||day(s/1000)<d-1)continue;
      if(!byDay.has(d)||s<byDay.get(d))byDay.set(d,s);
    }
    if(byDay.size)result[tag]=[...byDay].sort((a,b)=>a[0]-b[0]).map(([day,start])=>({day,start}));
  }
  return result;
}
function routineFit(samples,now){
  const phase=now%1440;
  let support=0;
  for(const sample of samples||[]){
    const delta=Math.abs(phase-(sample.start/1000)%1440);
    if(Math.min(delta,1440-delta)<=ROUTINE_RADIUS_MINUTES)support++;
  }
  // Require independently observed days; old history never invents time data.
  return support>=MIN_DAYS?1:0;
}
export function hobbyHabitEvidence(raw,now){
  const result={};
  if(!validTime(now))return result;
  const today=day(now);
  for(const tag of tags){
    if(!Array.isArray(raw?.[tag]))continue;
    const days=[...new Set(raw[tag].filter(d=>Number.isSafeInteger(d)&&d>=0&&d<=today&&d>today-DAYS))].sort((a,b)=>a-b);
    if(days.length)result[tag]=days;
  }
  return result;
}
/** Owner identity, completed native receipt and manual provenance are mandatory.
 * Automatic repeats cannot manufacture their own evidence. One day counts once.
 * Caller owns actual validation of arrival, final return, free practice and resource.
 */
export function observeHobbyHabit(raw,actorId,receipt,now,{manual=false}={}){
  const result=hobbyHabitEvidence(raw,now);
  const tag=Object.hasOwn(tagByActivity,receipt?.activityId)?tagByActivity[receipt.activityId]:null;
  if(!validTime(now)||!tag||typeof actorId!=='string'||actorId.length<2||
    receipt.actorId!==actorId||receipt.phase!=='done'||typeof receipt.receiptId!=='string'||
    !receipt.receiptId||manual!==true)return result;
  result[tag]=[...new Set([...(result[tag]||[]),day(now)])].sort((a,b)=>a-b);
  return result;
}
/** Rank only already eligible candidates. Do not admit a new action.
 * A formed habit is a modest binary preference; ties preserve baseline order.
 */
export function rankHobbyHabits(candidates,raw,now){
  const history=hobbyHabitEvidence(raw,now);
  const strength=tag=>Object.hasOwn(history,tag)&&history[tag].length>=MIN_DAYS?1:0;
  return [...candidates].map((candidate,index)=>({candidate,index}))
    .sort((a,b)=>strength(b.candidate.tag)-strength(a.candidate.tag)||a.index-b.index)
    .map(x=>x.candidate);
}

import {restoreActivitySession,completeActivitySession} from './activity-session.js';
import {getActivityDefinition} from './activity-registry.js';
const actionByTag=Object.freeze({books:'hobby',music:'music',drawing:'paint'});
const prefixByTag=Object.freeze({books:'reading',music:'music',drawing:'painting'});
/** Optional, actor-owned v1 extension. Keep a monotonic per-tag native start
 * watermark even after the evidence expires; an old receipt cannot relearn.
 * Extra actor saves are read defensively without mutating population bytes. */
// LP11: independent, bounded experience evidence; old LP04 days never backfill.
const validProfile=p=>p?.schema===PROFILE_RULES.schema&&validateSelection(p.traitIds).valid&&validatePreferences(p.preferences).valid;
const neutral=(actor,tag)=>validProfile(actor?.personality)&&preferenceAffinity(actor.personality,tag)===0;
const stamp=(v,now)=>Number.isSafeInteger(v)&&v>=0&&v<=Math.round(now*1000);
function restoreExperience(raw,watermarks,evidence,now){
  const out={};
  for(const tag of tags){
    const e=raw?.[tag];
    if(!e||!Object.hasOwn(watermarks,tag))continue;
    const removedAt=stamp(e.removedAt,now)?e.removedAt:null;
    // Preserve the five-day proof separately from the expiring LP04 window.
    const earned=stamp(e.acquiredAt,now)?
      (hobbyHabitEvidence({[tag]:e.earnedDays},e.acquiredAt/1000)[tag]||[]):[];
    const acquired=earned.length===5&&earned.at(-1)===day(e.acquiredAt/1000)&&
      (removedAt===null||(e.acquiredAt>removedAt&&earned[0]>=day(removedAt/1000)))&&
      day(watermarks[tag]/1000)>=earned[0]?e.acquiredAt:null;
    const days=(hobbyHabitEvidence({[tag]:e.days},now)[tag]||[])
      .filter(d=>evidence[tag]?.includes(d)&&(removedAt===null||d>=day(removedAt/1000)));
    if(acquired!==null||removedAt!==null||days.length)
      out[tag]={days,...(acquired!==null?{acquiredAt:acquired,earnedDays:earned}:{}),...(removedAt!==null?{removedAt}:{})};
  }
  return out;
}
export function residentHobbyAffinity(actor,id,tag,now){
  const explicit=preferenceAffinity(actor?.personality,tag);
  if(explicit!==0)return explicit;
  if(!tags.includes(tag)||!neutral(actor,tag))return 0;
  return Number.isSafeInteger(restoreHobbyHabits(actor.hobbyHabits,id,now)?.experience?.[tag]?.acquiredAt) ? .5 : 0;
}
export function residentHobbyReason(actor,id,tag,now){
  const affinity=residentHobbyAffinity(actor,id,tag,now);
  return affinity===1?'liked-'+tag:affinity===.5?'learned-'+tag:null;
}
export function acquiredHobbyInterests(actor,id,now){
  return tags.filter(tag=>residentHobbyAffinity(actor,id,tag,now)===.5)
    .map(tag=>({tag,label:PREFERENCE_CATALOG[tag]}));
}
export function removeAcquiredHobby(actor,id,tag,now){
  if(residentHobbyAffinity(actor,id,tag,now)!==.5)return false;
  const old=restoreHobbyHabits(actor.hobbyHabits,id,now);
  actor.hobbyHabits={...old,experience:{...old.experience,[tag]:{days:[],removedAt:Math.round(now*1000)}}};
  return true;
}
export function restoreHobbyHabits(raw,id,now){
  if(!validTime(now)||raw?.schema!==1||raw.residentId!==id)return null;
  const evidence=hobbyHabitEvidence(raw.evidence,now),lastStartByTag={};
  for(const tag of tags){
    const value=raw.lastStartByTag?.[tag];
    if(Number.isSafeInteger(value)&&value>=0&&value<=Math.round(now*1000)){
      lastStartByTag[tag]=value;
      if(evidence[tag]){
        const days=evidence[tag].filter(d=>d<=day(now));
        if(days.length)evidence[tag]=days;else delete evidence[tag];
      }
    }else delete evidence[tag];
  }
  const routineSamples=restoreRoutineSamples(raw.routineSamples,evidence,lastStartByTag,now);
  const experience=restoreExperience(raw.experience,lastStartByTag,evidence,now);
  return Object.keys(lastStartByTag).length?{schema:1,residentId:id,evidence,lastStartByTag,
    ...(Object.keys(routineSamples).length?{routineSamples}:{}),
    ...(Object.keys(experience).length?{experience}:{})}:null;
}
export function rankResidentHobbies(actor,id,candidates,now,motiveTag=null){
  const history=restoreHobbyHabits(actor?.hobbyHabits,id,now);
  const formed=tag=>Object.hasOwn(history?.evidence||{},tag)&&history.evidence[tag].length>=MIN_DAYS?1:0;
  const fit=tag=>formed(tag)&&Object.hasOwn(history?.routineSamples||{},tag)?routineFit(history.routineSamples[tag],now):0;
  const motive=tag=>tag===motiveTag?1:0;
  return candidates.map((candidate,index)=>({candidate,index,affinity:residentHobbyAffinity(actor,id,candidate.tag,now)}))
    .sort((a,b)=>b.affinity-a.affinity||
      formed(b.candidate.tag)-formed(a.candidate.tag)||
      fit(b.candidate.tag)-fit(a.candidate.tag)||
      motive(b.candidate.tag)-motive(a.candidate.tag)||a.index-b.index)
    .map(x=>x.candidate);
}
/** Only call from the native final completion branches, after their existing
 * source/route/use/settlement checks. No extra XP, money, mood or action.
 * The current session must still be owned by this actor. */
export function recordCompletedHobby(actor,id,action,session,now,onAcquired=null){
  if(!actor||!action||!session||actor.activitySession!==session||
    action.automatic!==false||!validTime(now)||
    (actor.action!==null&&actor.action!==action))return false;
  const tag=Object.hasOwn(tagByActivity,session.activityId)?tagByActivity[session.activityId]:null;
  if(!tag||action.id!==actionByTag[tag]||session.actorId!==id||
    action.activityId!==session.activityId||action.contentId!==session.contentId||
    action.targetInstanceId!==session.targetInstanceId)return false;
  const checked=restoreActivitySession(HOBBY_ACTIVITIES,session,HOBBY_CONTENT);
  if(checked?.phase!=='ready'||Math.abs(action.elapsed-checked.elapsed)>1e-5)return false;
  const parts=checked.sessionId.split(':');
  if(parts.length!==4||parts[0]!==prefixByTag[tag]||parts[1]!==id||
    !/^\d+$/.test(parts[2])||!/^\d+$/.test(parts[3]))return false;
  const start=Number(parts[3]);
  const duration=getActivityDefinition(HOBBY_ACTIVITIES,checked.activityId).timeBudget.targetMinutes;
  if(!Number.isSafeInteger(start)||start<0||start/1000+duration>now+.001)return false;
  const old=restoreHobbyHabits(actor.hobbyHabits,id,now);
  if(start<=(old?.lastStartByTag[tag]??-1))return false;
  const done=completeActivitySession(HOBBY_ACTIVITIES,checked,
    {authorized:true,resourceAvailable:true,eventId:'habit:'+checked.sessionId});
  if(!done)return false;
  const evidence=observeHobbyHabit(old?.evidence,id,done,now,{manual:true});
  const lastStartByTag={...old?.lastStartByTag,[tag]:start};
  const routineSamples=restoreRoutineSamples(old?.routineSamples,evidence,lastStartByTag,now);
  const d=day(now);
  // One sample per tag/completion day, taken from the validated native session
  // start, not the end of use; no synthetic timestamps for older saves.
  if(day(start/1000)>=d-1&&!routineSamples[tag]?.some(s=>s.day===d)){
    routineSamples[tag]=[...(routineSamples[tag]||[]),{day:d,start}].sort((a,b)=>a.day-b.day);
  }
  const experience={...old?.experience};
  if(neutral(actor,tag)){
    const prior=experience[tag]||{days:[]};
    if(prior.acquiredAt===undefined&&start>(prior.removedAt??-1)){
      const days=[...new Set([...prior.days,d])].filter(x=>x>d-DAYS).sort((a,b)=>a-b);
      experience[tag]={...prior,days,...(days.length>=5?{acquiredAt:Math.round(now*1000),earnedDays:days.slice(-5)}:{})};
    }
  }else if(experience[tag]&&experience[tag].acquiredAt===undefined){
    delete experience[tag];
  }
  actor.hobbyHabits={schema:1,residentId:id,evidence,lastStartByTag,
    ...(Object.keys(routineSamples).length?{routineSamples}:{}),
    ...(Object.keys(experience).length?{experience}:{})};
  if(old?.experience?.[tag]?.acquiredAt===undefined&&experience[tag]?.acquiredAt!==undefined)
    onAcquired?.(tag,experience[tag].acquiredAt);
  return true;
}
