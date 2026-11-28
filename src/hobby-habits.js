/** LP04 candidate: bounded evidence of repeated voluntary hobby completion.
 * Pure projection only. No scheduling, persistence or reward ownership.
 * The future integration must call this exclusively at validated native completion.
 */
import {READING_ACTIVITY_ID,MUSIC_ACTIVITY_ID,MUSIC_DANCE_ACTIVITY_ID} from './hobby-reading.js';
import {PAINT_ACTIVITY_ID} from './painting.js';
const tags=Object.freeze(['books','music','drawing']);
const tagByActivity=Object.freeze({
  [READING_ACTIVITY_ID]:'books',[MUSIC_ACTIVITY_ID]:'music',
  [MUSIC_DANCE_ACTIVITY_ID]:'music',[PAINT_ACTIVITY_ID]:'drawing'
});
const validTime=n=>Number.isFinite(n)&&n>=0&&n<=10000000;
const day=n=>Math.floor(n/1440);
const DAYS=7,MIN_DAYS=3;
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
