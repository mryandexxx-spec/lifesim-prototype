/** R4 migration staging. Production still reads/writes ONLY the existing
 * v1 key. This isolated preflight may write a separate explicit staging key;
 * no old bytes are removed or overwritten and no browser activation occurs.
 * A normalized native v1 source and the detached inverse must agree exactly. */
import {inspectV1Save} from './qsk-09-save-safety.js';
import {loadHousehold} from './household.js';
import {detachLoadedV1Household,reassembleLoadedV1Household,createIndependentSoloHousehold,createDetachedHouseholdIndex,savedResidentActor} from './resident-registry.js';
import {enableIndependentIntegratedRuntime,validateIndependentLiveActions} from './resident-activity-runtime.js';
import {newActionQueues,restoreActionQueues} from './action-queue.js';
import {restoreIndependentOrdinarySocial} from './resident-social-runtime.js';
import {restorePhoneCalls,phoneContactStatus} from './phone-calls.js';
import {residentHistoryIds} from './resident-history-ids.js';
const KIND='mob-independent-migration-stage',LIMIT=8_000_000;
const own=(x,k)=>Object.hasOwn(x||{},k);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const copy=x=>JSON.parse(JSON.stringify(x));
const equal=(a,b)=>{
 if(a===b)return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equal(x,b[i]));
 return record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k]));
};
const proposals=new WeakMap();
const fail=reason=>({ok:false,reason});
function validatedLayout(raw){
 if(typeof raw!=='string'||raw.length>LIMIT)throw new TypeError('Invalid source bytes');
 const parsed=JSON.parse(raw);
 if(!inspectV1Save(parsed).ok)throw new TypeError('Invalid legacy save');
 const loaded=loadHousehold(parsed),layout=detachLoadedV1Household(loaded);
 if(!equal(reassembleLoadedV1Household(layout),loaded))throw new Error('Legacy inverse mismatch');
 return layout;
}
export function prepareIndependentMigration(raw){
 try{
  const layout=validatedLayout(raw),serialized=JSON.stringify({kind:KIND,schema:1,layout});
  if(serialized.length>LIMIT)return fail('candidate-too-large');
  const proposal=Object.freeze({ok:true,serialized});
  proposals.set(proposal,raw);
  return proposal;
 }catch{return fail('invalid-or-unrepresentable-source');}
}
function validKeys(sourceKey,stageKey){
 return typeof sourceKey==='string'&&sourceKey.length>0&&typeof stageKey==='string'&&stageKey.length>0&&sourceKey!==stageKey;
}
/** Re-read actual source before writing and after readback. A quota error,
 * stale source, occupied stage or failed readback cannot authorize a switch.
 * Never remove an existing key, including somebody else's migration stage. */
export function commitIndependentMigrationStage(storage,sourceKey,stageKey,proposal){
 if(!validKeys(sourceKey,stageKey)||!proposal?.ok||!proposals.has(proposal))return fail('invalid-proposal');
 const raw=proposals.get(proposal);
 try{
  if(storage.getItem(sourceKey)!==raw)return fail('stale-source');
  const prior=storage.getItem(stageKey);
  if(prior!==null&&prior!==proposal.serialized)return fail('stage-occupied');
  if(prior===null)storage.setItem(stageKey,proposal.serialized);
  if(storage.getItem(stageKey)!==proposal.serialized)return fail('stage-readback');
  if(storage.getItem(sourceKey)!==raw)return fail('stale-source');
  return {ok:true,staged:true};
 }catch(e){return fail(e?.name==='QuotaExceededError'?'quota':'storage-failed');}
}
/** Resume a stage only while it matches the native source. The stored stage
 * alone is NOT authority to resurrect actors or invent a new save. */
export function readIndependentMigrationStage(storage,sourceKey,stageKey){
 if(!validKeys(sourceKey,stageKey))return fail('invalid-keys');
 try{
  const original=storage.getItem(sourceKey),raw=storage.getItem(stageKey);
  if(raw===null)return fail('missing-stage');
  if(typeof raw!=='string'||raw.length>LIMIT)return fail('invalid-stage');
  const data=JSON.parse(raw);
  if(data?.kind!==KIND||data.schema!==1||Object.keys(data).length!==3)return fail('invalid-stage');
  createDetachedHouseholdIndex(data.layout);
  if(!equal(data.layout,validatedLayout(original)))return fail('stale-or-corrupt-stage');
  return {ok:true,layout:data.layout};
 }catch{return fail('invalid-stage');}
}
/** Actual independent simulation from an existing, canonical v1 household.
 * Active actions/queues and ongoing sessions remain a deliberately blocked
 * activation case until native live-session migration is completed. This
 * function neither changes storage nor removes the original residents. */
export function prepareIndependentRuntimeFromV1(raw){
 try{
  const layout=validatedLayout(raw),candidate=copy(layout),autonomy=candidate.autonomyEnabled;
  const legacy=reassembleLoadedV1Household(layout);
  candidate.runtimeClockByResident=Object.fromEntries(Object.keys(candidate.people).map(id=>{
   const actor=savedResidentActor(legacy,id);
   return [id,Object.fromEntries(['version','minutes','speed','paused'].map(key=>[key,actor[key]]))];
  }));
  candidate.autonomyEnabled=false;
  const root=createIndependentSoloHousehold(candidate);
  enableIndependentIntegratedRuntime(root,{autonomy});
  return {ok:true,root,layout};
 }catch{return fail('migration-not-quiescent-or-unqualified');}
}

/** Isolated live candidate from native v1 bytes. Pending FIFO and review tray
 * are preserved exactly, not replayed. The old quiescent entry remains strict.
 * This is NOT a generic persisted-save loader; it requires the original v1
 * source and intentionally refuses every unqualified session/owner shape. */
export function prepareIndependentLiveRuntimeFromV1(raw){
 try{
  const layout=validatedLayout(raw),source=JSON.parse(raw),candidate=copy(layout);
  const index=createDetachedHouseholdIndex(layout),ids=index.activeIds;
  const legacy=reassembleLoadedV1Household(layout);
  // A native sanitizer may remove malformed or stale intent. That is not
  // permission for this migration to discard it or replace it with a default.
  if(source.actionQueues&&!equal(source.actionQueues,layout.shared.actionQueues))return fail('queue-normalization-required');
  for(const id of index.ids){
   const input=id==='alex'?source:id==='mira'?source.otherSim:source.population?.residentsById?.[id]?.actor;
   if(!input||!equal(input.action??null,layout.people[id].actor.action??null)||
      !equal(input.activitySession??null,layout.people[id].actor.activitySession??null))return fail('action-normalization-required');
  }
  for(const key of ['socialAction','additionalSocial','phoneCalls']){
   if(!equal(source[key]??null,legacy[key]??null))return fail('session-normalization-required');
  }
  if(layout.shared.socialAction||layout.shared.additionalSocial&&layout.shared.phoneCalls?.active||
     ids.some(id=>layout.people[id].actor.activitySession||layout.shared.careerSystem?.byResident?.[id]?.currentShift))
   return fail('unsupported-live-session');
  const queues=layout.shared.actionQueues;
  if(!equal(restoreActionQueues(queues,ids),queues))return fail('invalid-live-queue');
  const social=layout.shared.additionalSocial,phone=layout.shared.phoneCalls;
  const autonomy=candidate.autonomyEnabled;
  candidate.runtimeClockByResident=Object.fromEntries(index.ids.map(id=>{
   const actor=savedResidentActor(legacy,id);
   return [id,Object.fromEntries(['version','minutes','speed','paused'].map(key=>[key,actor[key]]))];
  }));
  candidate.autonomyEnabled=false;
  candidate.shared.actionQueues=newActionQueues(ids);
  candidate.shared.additionalSocial=null;
  if(candidate.shared.phoneCalls)candidate.shared.phoneCalls.active=null;
  for(const id of ids)candidate.people[id].actor.action=null;
  const root=createIndependentSoloHousehold(candidate);
  enableIndependentIntegratedRuntime(root,{autonomy});
  // Scope binding must not alter any meaningful career or recruitment data.
  if(!equal(root.careerSystem,layout.shared.careerSystem)||
     !equal(root.recruitmentSystem,layout.shared.recruitmentSystem))return fail('career-owner-normalization-required');
  root.actionQueues=copy(queues);
  for(const id of ids)savedResidentActor(root,id).action=copy(layout.people[id].actor.action);
  if(!validateIndependentLiveActions(root))return fail('unsupported-live-action');
  if(social&&(!restoreIndependentOrdinarySocial(root,copy(social))||!equal(root.additionalSocial,social)))
   return fail('unsupported-addressed-session');
  if(phone?.active){
   const restored=restorePhoneCalls(phone,root.minutes,residentHistoryIds(root),ids);
   if(!equal(restored,phone)||![phone.active.from,phone.active.to].every(id=>phoneContactStatus(root,id).ok))
    return fail('unsupported-phone-session');
   root.phoneCalls=restored;
  }
  return {ok:true,root,layout};
 }catch{return fail('live-migration-not-qualified');}
}
