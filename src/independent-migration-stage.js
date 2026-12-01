/** R4 migration staging. Production still reads/writes ONLY the existing
 * v1 key. This isolated preflight may write a separate explicit staging key;
 * no old bytes are removed or overwritten and no browser activation occurs.
 * A normalized native v1 source and the detached inverse must agree exactly. */
import {inspectV1Save} from './qsk-09-save-safety.js';
import {loadHousehold} from './household.js';
import {detachLoadedV1Household,reassembleLoadedV1Household,createIndependentSoloHousehold,createDetachedHouseholdIndex,savedResidentActor} from './resident-registry.js';
import {enableIndependentIntegratedRuntime} from './resident-activity-runtime.js';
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
