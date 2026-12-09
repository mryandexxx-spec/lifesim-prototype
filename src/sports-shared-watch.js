import {isIndependentSoloHousehold,savedResidentActor} from './resident-registry.js';
import {residentHistoryIds} from './resident-history-ids.js';
/** FANDOM-R2-C: verified, bounded shared match memories.
 * This module never updates Fun, Social, relationship, money or mind/emotions.
 * One canonical television, two physically separated voluntary occupants,
 * validated game-time live fixture, no phone-only faux receipts.
 */
import {sportsFixtures} from './sports-league.js';
import {poolResident} from './pool-navigation.js';
import {pendingActions} from './action-queue.js';
import {liveSharedTv,liveAddressedTv,validSharedTvPlan} from './tv-together.js';
import {sharedDuration} from './gifts-leisure.js';
import {residentUnavailableForHome} from './career-work.js';
import {residentAtHome} from './city/spatial-context.js';
export const SPORTS_SHARED_MINUTES=15;
export const SPORTS_SHARED_HISTORY_LIMIT=8;
const validNumber=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=10000000;
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
const fixtureId=s=>typeof s==='string'&&/^\d+-\d+-[0-2]$/.test(s);
const MAX_WATCH=32;
const close=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<.36;
const LEGACY_PAIR=['alex','mira'];
const known=(root,id)=>isIndependentSoloHousehold(root)?Boolean(savedResidentActor(root,id)):LEGACY_PAIR.includes(id)||(/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/.test(id)&&root.population?.residentsById?.[id]?.id===id);
const pairOf=(root,ids,history=false)=>Array.isArray(ids)&&ids.length===2&&ids[0]!==ids[1]&&ids.every(id=>typeof id==='string'&&(known(root,id)||(history&&residentHistoryIds(root).includes(id))))?[...ids].sort():null;
const pairKey=ids=>ids.join('|');
const idsOf=r=>r.pairIds||LEGACY_PAIR;
const memoryKey=r=>pairKey(idsOf(r))+'|'+r.matchId;
const pairFields=ids=>pairKey(ids)===pairKey(LEGACY_PAIR)?{}:{pairIds:ids};
const bounded=rows=>{const counts=new Map();return [...rows].sort((a,b)=>b.at-a.at).filter(row=>{const k=pairKey(idsOf(row)),n=counts.get(k)||0;counts.set(k,n+1);return n<SPORTS_SHARED_HISTORY_LIMIT;}).reverse();};
export const sharedSportsMemoriesFor=(root,id)=>(root?.sportsSharedWatch?.memories||[]).filter(r=>idsOf(r).includes(id)).slice(-SPORTS_SHARED_HISTORY_LIMIT);
const actorsInPlace=(root,plan,ids)=>ids.every(id=>{
 const actor=poolResident(root,id);
 const target=plan.places[id];
 return actor?.position&&target&&[actor.position.x,actor.position.z,
   target.x,target.z].every(Number.isFinite)&&close(actor.position,target);
});
export const newSportsSharedWatch=()=>({schema:1,active:null,memories:[]});
const currentFixture=(root,id)=>sportsFixtures(root?.sportsWorld).find(m=>m.id===id)||null;
function safeMemory(raw,root){
 if(!record(raw)||!fixtureId(raw.matchId)||!validNumber(raw.at)||
   raw.at>root.minutes||!validNumber(raw.watchedMinutes)||
   raw.watchedMinutes<SPORTS_SHARED_MINUTES||raw.watchedMinutes>MAX_WATCH||
   !Number.isSafeInteger(raw.seasonId)||raw.seasonId<0||
   raw.seasonId>root.sportsWorld?.seasonId||
   typeof raw.tvId!=='string'||!/^[a-z][a-z0-9-]{2,63}$/.test(raw.tvId)||
   !raw.matchId.startsWith(raw.seasonId+'-'))return null;
 const ids=pairOf(root,raw.pairIds===undefined?LEGACY_PAIR:raw.pairIds,true);
 if(!ids)return null;
 const m=raw.seasonId===root.sportsWorld?.seasonId
   ?currentFixture(root,raw.matchId):null;
 const old=raw.seasonId<root.sportsWorld?.seasonId&&
   (root.sportsWorld.history||[]).some(h=>h.seasonId===raw.seasonId);
 if(!m&&!old)return null;
 if(m&&(raw.at<m.kickoff+SPORTS_SHARED_MINUTES||raw.at>m.end))return null;
 return {matchId:raw.matchId,seasonId:raw.seasonId,
   tvId:raw.tvId,at:raw.at,watchedMinutes:raw.watchedMinutes,...pairFields(ids)};
}
function sessionEvidence(root,addressed=false,now=root.minutes,{allowPaused=false}={}){
 const s=addressed?root?.additionalSocial:root?.socialAction,plan=addressed?liveAddressedTv(root):liveSharedTv(root);
 const ids=addressed?pairOf(root,[s?.initiator,s?.partner]):LEGACY_PAIR;
 if(!plan||s?.automatic===true||s?.phase!=='using'||root?.paused&&!allowPaused||
   root?.phoneCalls?.active||
   !ids||ids.some(id=>!residentAtHome(root,id)||residentUnavailableForHome(root,id)||!poolResident(root,id))||
   (addressed&&ids.some(id=>poolResident(root,id)?.action||pendingActions(root.actionQueues,id).length))||
   !validSharedTvPlan(root,plan,s.initiator,addressed?{partner:s.partner}:undefined)||!actorsInPlace(root,plan,ids))return null;
 if(!validNumber(s.elapsed)||s.elapsed>=sharedDuration(s.shared))return null;
 return {plan,ids,elapsed:s.elapsed,
   startedAt:Math.round((now-s.elapsed)*1000000)/1000000,
   duration:sharedDuration(s.shared)};
}
export function restoreSportsSharedWatch(raw,root){
 const state=newSportsSharedWatch();
 if(!record(raw)||raw.schema!==1||!root?.sportsWorld||!validNumber(root.minutes))
   return state;
 const seen=new Set();
 for(const v of (Array.isArray(raw.memories)?raw.memories:[]).slice(-64)){
   const safe=safeMemory(v,root);
   if(!safe||seen.has(memoryKey(safe)))continue;
   seen.add(memoryKey(safe));state.memories.push(safe);
 }
 state.memories=bounded(state.memories);
 // Independent households address even Alex/Mira through additionalSocial;
 // absence of pairIds is the existing legacy-pair encoding, not an owner tag.
 // A paused restore retains validated progress. Live observation still uses
 // the default pause fence and can never accrue viewing credit while paused.
 const a=raw.active,e=sessionEvidence(root,Boolean(a?.pairIds)||isIndependentSoloHousehold(root),root.minutes,{allowPaused:true});
 if(!e||!record(a)||!fixtureId(a.matchId)||
   !validNumber(a.watchedMinutes)||a.watchedMinutes>=SPORTS_SHARED_MINUTES||
   !validNumber(a.startedAt)||Math.abs(a.startedAt-e.startedAt)>.002||
   a.tvId!==e.plan.tvId||pairKey(pairOf(root,idsOf(a))||[])!==pairKey(e.ids))return state;
 const match=currentFixture(root,a.matchId);
 if(!match||root.minutes<match.kickoff||root.minutes>=match.end||
   a.watchedMinutes>Math.min(e.elapsed,root.minutes-match.kickoff)+.002||
   seen.has(memoryKey(a)))return state;
 state.active={matchId:match.id,tvId:e.plan.tvId,
   startedAt:e.startedAt,watchedMinutes:a.watchedMinutes,...pairFields(e.ids)};
 return state;
}
/** Caller invokes BEFORE the one household tick. Cap by both remaining
 * physical shared session and remaining real fixture, never generic TV time.
 */
export function observeSharedSportsWatch(root,minutes){return observe(root,minutes,false,root?.minutes);}
// Addressed runtime calls this only after native per-tick admission and geometry checks.
export function observeAddressedSportsWatch(root,minutes,intervalStart){return observe(root,minutes,true,intervalStart);}
function observe(root,minutes,addressed,now){
 if(!root||!root.sportsWorld||!validNumber(root.minutes)||!validNumber(now)||now>root.minutes||
   !Number.isFinite(minutes)||minutes<=0||minutes>10000000)return false;
 if(!record(root.sportsSharedWatch)||root.sportsSharedWatch.schema!==1)
   root.sportsSharedWatch=newSportsSharedWatch();
 const state=root.sportsSharedWatch;
 const s=sessionEvidence(root,addressed,now);
 if(!s){state.active=null;return false;}
 const match=sportsFixtures(root.sportsWorld).find(m=>m.kickoff<=now&&now<m.end);
 if(!match){state.active=null;return false;}
 if(state.memories.some(memory=>memory.matchId===match.id&&pairKey(idsOf(memory))===pairKey(s.ids))){
   state.active=null;return false;
 }
 const seen=Math.min(minutes,s.duration-s.elapsed,match.end-now);
 if(seen<=0){state.active=null;return false;}
 const active=state.active&&state.active.matchId===match.id&&
   state.active.tvId===s.plan.tvId&&pairKey(idsOf(state.active))===pairKey(s.ids)&&
   Math.abs(state.active.startedAt-s.startedAt)<.002
   ?state.active:null;
 const watchedMinutes=Math.min(MAX_WATCH,(active?.watchedMinutes||0)+seen);
 if(watchedMinutes<SPORTS_SHARED_MINUTES){
   state.active={matchId:match.id,tvId:s.plan.tvId,
     startedAt:s.startedAt,watchedMinutes,...pairFields(s.ids)};
   return false;
 }
 state.active=null;
 const memory={matchId:match.id,seasonId:root.sportsWorld.seasonId,
   tvId:s.plan.tvId,at:now+seen,watchedMinutes,...pairFields(s.ids)};
 state.memories=bounded([...state.memories,memory]);
 return true;
}
