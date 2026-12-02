// Diagnostic only. No production transport, UI or write authority.
import {isDeepStrictEqual} from 'node:util';
import {inspectV1Save} from '../../src/qsk-09-save-safety.js';
import {prepareIndependentCheckpointMigration,restoreIndependentCheckpointBytes,prepareIndependentCheckpointWrite} from '../../src/independent-migration-stage.js';
export const V1='lifesim.room01.v1',BOUND=V1+'.population-v1';
const kind='city-recovery-diagnostic';
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,39}$/.test(x);
const text=x=>typeof x==='string'&&x.length>0&&x.length<=24_000_000;
const fail=reason=>({ok:false,reason});
const validSource=s=>{try{return text(s)&&inspectV1Save(JSON.parse(s)).ok&&prepareIndependentCheckpointMigration(s).ok;}catch{return false;}};
const validCatalog=c=>exact(c,['districts','lots','activeLotId'])&&Array.isArray(c.districts)&&c.districts.length>0&&c.districts.every(id)&&new Set(c.districts).size===c.districts.length&&Array.isArray(c.lots)&&c.lots.length>0&&c.lots.every(l=>exact(l,['id','districtId'])&&id(l.id)&&c.districts.includes(l.districtId))&&new Set(c.lots.map(l=>l.id)).size===c.lots.length&&c.lots.some(l=>l.id===c.activeLotId);
export function encode({source,checkpoint,catalog,revision}){
 return JSON.stringify({kind,schema:2,source,checkpoint,catalog,revision});
}
export function decode(raw){
 try{
  if(!text(raw))return fail('invalid-envelope');
  const e=JSON.parse(raw);
  if(!exact(e,['kind','schema','source','checkpoint','catalog','revision'])||e.kind!==kind||e.schema!==2||!Number.isSafeInteger(e.revision)||e.revision<1||!validCatalog(e.catalog)||!validSource(e.source)||!text(e.checkpoint)||encode(e)!==raw)return fail('invalid-envelope');
  const restored=restoreIndependentCheckpointBytes(e.checkpoint);
  if(!restored.ok)return fail('invalid-native');
  const roundtrip=prepareIndependentCheckpointWrite(restored.root);
  // The native reader validates every value and array position, not object
  // insertion order. Match that contract without replacing any original bytes.
  if(!roundtrip.ok)return fail('native-roundtrip:'+roundtrip.reason);
  if(!isDeepStrictEqual(JSON.parse(roundtrip.bytes),JSON.parse(e.checkpoint)))return fail('native-roundtrip-values');
  return {ok:true,envelope:e,root:restored.root};
 }catch{return fail('invalid-envelope');}
}
export function inspect(storage){
 try{
  const source=storage.getItem(V1),raw=storage.getItem(BOUND);
  if(raw===null)return {status:'missing-city',source};
  const decoded=decode(raw);
  if(!decoded.ok)return {status:'locked',reason:decoded.reason,raw,source};
  if(storage.getItem(V1)!==source||storage.getItem(BOUND)!==raw)return {status:'locked',reason:'unstable-read'};
  if(source!==decoded.envelope.source)return {status:'recovery',reason:'legacy-source-conflict',raw,source,decoded};
  return {status:'ready',raw,source,decoded};
 }catch{return {status:'locked',reason:'unreadable'};}
}
export function exportConflict(storage){
 const x=inspect(storage);
 if(x.status!=='recovery')return fail('not-validated-conflict');
 // Export original strings without rebinding or merging; even invalid
 // divergent legacy bytes are retained as evidence, not silently discarded.
 return {ok:true,text:JSON.stringify({kind:'city-conflict-export',schema:1,cityBytes:x.raw,originalV1:x.decoded.envelope.source,divergentV1:x.source})};
}
export function commit(storage,expected,nextRaw,lease){
 // Lease is an injected witness for deterministic diagnostic only.
 // Production must bind this to the actual Web Lock lifecycle.
 if(lease!==true)return fail('lease-required');
 const x=inspect(storage),next=decode(nextRaw);
 if(x.status!=='ready'||x.raw!==expected||!next.ok||next.envelope.source!==x.source||next.envelope.revision!==x.decoded.envelope.revision+1)return fail('stale-or-invalid');
 let attempted=false;
 try{
  if(storage.getItem(V1)!==x.source||storage.getItem(BOUND)!==expected)return fail('stale-before-write');
  attempted=true;
  storage.setItem(BOUND,nextRaw);
  if(storage.getItem(BOUND)!==nextRaw||storage.getItem(V1)!==x.source)return fail('recovery-required');
  return {ok:true,bytes:nextRaw};
 }catch(e){
  if(!attempted)return fail('unreadable-before-write');
  // A thrown write is not automatically unchanged: inspect actual bytes.
  try{
   if(storage.getItem(BOUND)===expected&&storage.getItem(V1)===x.source)
    return fail(e?.name==='QuotaExceededError'?'quota-unchanged':'write-failed-unchanged');
  }catch{}
  return fail('recovery-required');
 }
}
