/**
 * Single-key persistence transport and explicit recovery. No game tick, DOM,
 * fallback household or second storage key lives here. Native commands use
 * the same guarded write boundary as cutover and explicit replacement.
 */
import {prepareIndependentCheckpointMigration,restoreIndependentCheckpointBytes,prepareIndependentCheckpointWrite,takeIndependentStorageWriteCapability,takeCity3MigrationAuthority,upgradeIndependentCheckpointForTravel} from '../independent-migration-stage.js';
import {snapshotIndependentHousehold,isIndependentIntegratedHousehold} from '../resident-registry.js';
import {spatialContext} from './spatial-context.js';
import {loadHousehold,newHousehold} from '../household.js';
import {inspectV1Save} from '../qsk-09-save-safety.js';
import {createCityBinding,createCityLegacyIntake,parseCityEnvelope,encodeCityEnvelope,readCitySourceFence,nativeRecoveryMaterial,upgradeCityEnvelopeForTravel} from './persisted-state.js';
import {prepareCity3MixedStep,prepareCity3SocialEnqueue,prepareCity3SocialCancel,prepareCity3SocialStep,prepareCity3SocialDayRollover,prepareCity3CompactDraftJoinEnvelope,prepareCity3InitialEnvelope,parseCity3InitialEnvelope,parseCity3Envelope,prepareCity3CurrentEnvelope,prepareCity3DraftResidenceEnvelope,prepareCity3CompactCareStep,prepareCity3CareerStep,prepareCity3CareerDayRollover,prepareCity3CompactCareDayRolloverStep,prepareCity3CompactCareBatch,CITY3_CARE_BATCH_STEPS} from './city3-envelope.js';
import {projectCityOwnerLayouts,deriveCity3ControlledAccess} from './city3-owner-state.js';
import {previewNativeDestination} from './spatial-runtime.js';
import {catalogSnapshot} from './catalog.js';
import {captureNativeEffectOwner} from './native-effect-owner.js';
import {captureEconomyIntent,projectEconomyIntent,adoptEconomyIntent} from './economy-owner.js';

const NATIVE_LIMIT=8_000_000,BOUND_LIMIT=16_001_024,CITY_LIMIT=32_000_000;
const own=(x,k)=>Object.hasOwn(x||{},k);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const copy=x=>JSON.parse(JSON.stringify(x));
const equal=(a,b)=>{
 if(a===b)return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equal(x,b[i]));
 return record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k]));
};
const fail=(reason,extra={})=>({ok:false,reason,...extra});
const leases=new WeakMap(),seeds=new WeakMap(),captures=new WeakMap(),migrations=new WeakMap();
const recoveryCaptures=new WeakMap(),exportReceipts=new WeakMap(),recoveryPreviews=new WeakMap(),witnesses=new WeakMap(),retiredRuntimeRoots=new WeakSet();
export function retireCityRuntimeRoot(root){if(record(root))retiredRuntimeRoots.add(root);}
const validKeys=(a,b)=>typeof a==='string'&&a.length>0&&typeof b==='string'&&b.length>0&&a!==b;
const token=()=>Object.freeze({});
function id128(){
 if(typeof globalThis.crypto?.getRandomValues!=='function')throw new Error('identity-unavailable');
 const bytes=new Uint8Array(16);globalThis.crypto.getRandomValues(bytes);
 return [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function newMeta(lineageId=null){return {lineageId:lineageId??id128(),epoch:id128(),generation:1};}

/** Grant ownership is private. A copied object or caller boolean is no lease. */
export async function acquireSaveLease(locks,boundKey){
 if(typeof boundKey!=='string'||!boundKey||typeof locks?.request!=='function')return {status:'unavailable'};
 return new Promise(resolve=>{
  let settled=false;
  const finish=value=>{if(!settled){settled=true;resolve(value);}};
  try{
   Promise.resolve(locks.request('lifesim:'+boundKey,{mode:'exclusive',ifAvailable:true},lock=>{
    if(!lock){finish({status:'busy'});return;}
    const lease=token(),state={boundKey,held:true,generation:1,release:null};
    leases.set(lease,state);
    return new Promise(release=>{state.release=release;finish({status:'held',lease});});
   })).catch(()=>finish({status:'unavailable'}));
  }catch{finish({status:'unavailable'});}
 });
}
export function saveLeaseHeld(lease){return leases.get(lease)?.held===true;}
export function saveLeaseMatches(lease,key,generation){return leaseMatches(lease,key,generation);}
export function saveLeaseGeneration(lease){const x=leases.get(lease);return x?.held?x.generation:null;}
export function retireSaveLeaseSessions(lease){
 const x=leases.get(lease);if(!x?.held)return false;x.generation++;return true;
}
export function releaseSaveLease(lease){
 const x=leases.get(lease);if(!x?.held)return false;
 x.held=false;x.generation++;const release=x.release;x.release=null;release?.();return true;
}
function leaseMatches(lease,key,generation){
 const x=leases.get(lease);
 return Boolean(x?.held&&x.boundKey===key&&(generation===undefined||generation===x.generation));
}
export function readStoragePair(storage,sourceKey,key){
 if(!validKeys(sourceKey,key))return fail('invalid-keys');
 try{
  const source=storage.getItem(sourceKey),outer=storage.getItem(key);
  if((source!==null&&typeof source!=='string')||(outer!==null&&typeof outer!=='string'))return fail('storage-read-failed');
  return {ok:true,source,outer};
 }catch{return fail('storage-read-failed');}
}
function observation(storage,key){
 try{
  const bytes=storage.getItem(key);
  if(bytes===null)return {status:'missing'};
  return typeof bytes==='string'?{status:'value',bytes}:{status:'unreadable'};
 }catch{return {status:'unreadable'};}
}
const observePair=(storage,a,b)=>({source:observation(storage,a),bound:observation(storage,b)});
const observedValue=x=>x.status==='value'?x.bytes:null;
const pairMatches=(x,source,outer)=>x.ok&&x.source===source&&x.outer===outer;
function writeWitness(before,bytes,after,state){
 const witness=token();
 witnesses.set(witness,Object.freeze({kind:'unconfirmed-storage-attempt',
  before:{source:before.source===null?{status:'missing'}:{status:'value',bytes:before.source},
   bound:before.outer===null?{status:'missing'}:{status:'value',bytes:before.outer}},
  attemptedBoundBytes:bytes,observations:after,writeState:state}));
 return witness;
}
/** Internal shared physical boundary. Callers must supply their factory-owned
 * exact predecessor and strict codec; no native or city command writes beside it.
 * A validation exception before setItem is not a storage attempt. */
function writeStorageEnvelope(storage,sourceKey,key,{source,previous,bytes,lease,leaseGeneration,validate}){
 if(!validKeys(sourceKey,key)||typeof bytes!=='string'||typeof validate!=='function')
  return fail('invalid-write-proposal',{writeState:'not-attempted'});
 if(lease!==undefined&&!leaseMatches(lease,key,leaseGeneration))
  return fail('lease-retired',{writeState:'not-attempted',recoveryRequired:true});
 let checked;
 try{checked=validate(bytes);}catch{return fail('invalid-write-proposal',{writeState:'not-attempted'});}
 if(!checked?.ok)return {...checked,ok:false,writeState:'not-attempted'};
 const before=readStoragePair(storage,sourceKey,key);
 if(!pairMatches(before,source,previous))return fail(before.ok?'stale-predecessor':before.reason,{writeState:'not-attempted',recoveryRequired:true});
 if(lease!==undefined&&!leaseMatches(lease,key,leaseGeneration))
  return fail('lease-retired',{writeState:'not-attempted',recoveryRequired:true});
 if(bytes===previous)return {ok:true,writeState:'confirmed',changed:false,bytes,validated:checked};
 let thrown=null;
 try{storage.setItem(key,bytes);}catch(error){thrown=error;}
 const after=readStoragePair(storage,sourceKey,key);
 if(thrown){
  if(pairMatches(after,source,previous)&&(lease===undefined||leaseMatches(lease,key,leaseGeneration))){
   const quota=thrown?.name==='QuotaExceededError'||thrown?.code===22||thrown?.code===1014;
   return fail(quota?'quota':'storage-failed',{writeState:'unchanged'});
  }
  const witness=writeWitness(before,bytes,[observePair(storage,sourceKey,key)],'uncertain');
  return fail('uncertain-write',{writeState:'uncertain',recoveryRequired:true,witness});
 }
 const uncertain=()=>{
  const witness=writeWitness(before,bytes,[observePair(storage,sourceKey,key)],'uncertain');
  return fail('uncertain-write',{writeState:'uncertain',recoveryRequired:true,witness});
 };
 if(!pairMatches(after,source,bytes)||(lease!==undefined&&!leaseMatches(lease,key,leaseGeneration)))return uncertain();
 try{checked=validate(after.outer);}catch{return uncertain();}
 if(!checked?.ok)return uncertain();
 if(!pairMatches(readStoragePair(storage,sourceKey,key),source,bytes)||
    (lease!==undefined&&!leaseMatches(lease,key,leaseGeneration)))return uncertain();
 return {ok:true,writeState:'confirmed',changed:true,bytes,validated:checked};
}

/** Only the existing native session can mint this consumed capability. */
export function commitNativeStorageCapability(capability){
 const value=takeIndependentStorageWriteCapability(capability);
 if(!value)return fail('invalid-session-write-capability',{writeState:'not-attempted'});
 return writeStorageEnvelope(value.storage,value.sourceKey,value.key,value.options);
}

export function decodeNativeBoundEnvelope(bytes){
 if(typeof bytes!=='string'||bytes.length>BOUND_LIMIT)return fail('bound-envelope');
 try{
  const x=JSON.parse(bytes);
  if(!exact(x,['kind','schema','source','checkpoint'])||x.kind!=='mob-independent-bound-save'||x.schema!==1||
    typeof x.source!=='string'||x.source.length>NATIVE_LIMIT||typeof x.checkpoint!=='string'||x.checkpoint.length>NATIVE_LIMIT||
    JSON.stringify({kind:x.kind,schema:x.schema,source:x.source,checkpoint:x.checkpoint})!==bytes)return fail('bound-envelope');
  if(!inspectV1Save(JSON.parse(x.source)).ok)return fail('invalid-backup-source');
  const native=restoreIndependentCheckpointBytes(x.checkpoint);
  return native.ok?{ok:true,bound:x,root:native.root,checkpoint:x.checkpoint}:native;
 }catch{return fail('bound-envelope');}
}
function snapshotBytes(root){
 const prepared=prepareIndependentCheckpointWrite(root);
 return prepared.ok?{ok:true,bytes:prepared.bytes,layout:snapshotIndependentHousehold(root)}:prepared;
}
function selectedNative(source,outer,seed,expectedRuntimeRoot){
 if(outer!==null){
  const decoded=decodeNativeBoundEnvelope(outer);
  if(!decoded.ok)return {...decoded,recoveryRequired:true};
  if(decoded.bound.source!==source)return fail('bound-source-mismatch',{recoveryRequired:true});
  return {ok:true,root:decoded.root,recovery:{kind:'native-bound',bytes:outer},sourceKind:'native-bound'};
 }
 if(source!==null){
  const prepared=prepareIndependentCheckpointMigration(source);
  return prepared.ok?{ok:true,root:prepared.root,recovery:{kind:'native-v1',bytes:source},sourceKind:'native-v1'}:prepared;
 }
 const fresh=seeds.get(seed);
 if(!fresh||fresh.root!==expectedRuntimeRoot)return fail('missing-new-game-seed');
 const prepared=prepareIndependentCheckpointMigration(fresh.bytes);
 return prepared.ok?{ok:true,root:prepared.root,recovery:{kind:'new'},sourceKind:'new'}:prepared;
}
export function createCityNewGameSeed(calendarSuggestion){
 const root=loadHousehold(newHousehold(calendarSuggestion),calendarSuggestion),seed=token();
 seeds.set(seed,{root,bytes:JSON.stringify(root)});
 return Object.freeze({root,seed});
}
export function captureCityMigration(storage,{sourceKey,key,lease,catalog,mapping,expectedRuntimeRoot,newGameSeed,spatial=null,legacyCatalog=null}={}){
 if(!record(expectedRuntimeRoot)||retiredRuntimeRoots.has(expectedRuntimeRoot)||!leaseMatches(lease,key))return fail('migration-session-unavailable',{writeState:'not-attempted',recoveryRequired:true});
 const pair=readStoragePair(storage,sourceKey,key);
 if(!pair.ok)return {...pair,writeState:'not-attempted',recoveryRequired:true};
 let selected=selectedNative(pair.source,pair.outer,newGameSeed,expectedRuntimeRoot),preparedBytes=null;
 if(spatial&&pair.outer!==null){
  let kind;try{kind=JSON.parse(pair.outer)?.kind;}catch{}
  if(kind==='lifesim-city-save'){
   const upgrade=upgradeCityEnvelopeForTravel(pair.outer,{legacyCatalog,catalog,mapping,spatial});
   if(!upgrade.ok)return {...upgrade,writeState:'not-attempted',recoveryRequired:true};
   const before=upgrade.previous,fence=readCitySourceFence(before.envelope);
   if(!fence.ok||fence.source!==pair.source||!isIndependentIntegratedHousehold(expectedRuntimeRoot)||
     !equal(snapshotIndependentHousehold(expectedRuntimeRoot),before.layout))return fail('stale-selected-city-root',{writeState:'not-attempted',recoveryRequired:true});
   selected={ok:true,root:upgrade.parsed.root,recovery:before.envelope.recovery,sourceKind:'city-v1'};
   preparedBytes=upgrade.bytes;
  }
 }
 if(!selected.ok)return {...selected,writeState:'not-attempted'};
 if(spatial&&!preparedBytes){
  const upgraded=upgradeIndependentCheckpointForTravel(selected.root,spatial);
  if(!upgraded.ok)return {...upgraded,writeState:'not-attempted'};
  selected={...selected,root:upgraded.root};
 }
 const made=createCityBinding(catalog,mapping,spatial);
 if(!made.ok)return {...made,writeState:'not-attempted'};
 const native=snapshotBytes(selected.root);
 if(!native.ok)return {...native,writeState:'not-attempted'};
 const intake=createCityLegacyIntake(selected.recovery,made.binding);
 if(!intake.ok)return {...intake,writeState:'not-attempted'};
 if(!pairMatches(readStoragePair(storage,sourceKey,key),pair.source,pair.outer))return fail('stale-predecessor',{writeState:'not-attempted',recoveryRequired:true});
 const capture=token();
 captures.set(capture,{storage,sourceKey,key,lease,leaseGeneration:saveLeaseGeneration(lease),catalog,mapping,
  runtimeRoot:expectedRuntimeRoot,spatial,preparedBytes,runtimeStamp:spatial?JSON.stringify(expectedRuntimeRoot):null,...pair,sourceKind:selected.sourceKind,recovery:selected.recovery,
  root:selected.root,nativeBytes:native.bytes,layout:native.layout,binding:made.binding,intake:intake.intake});
 return {ok:true,capture};
}
export function prepareCityMigration(capture){
 const x=captures.get(capture);if(!x)return fail('invalid-migration-capture',{writeState:'not-attempted'});
 captures.delete(capture);
 try{
  const meta=x.preparedBytes?null:newMeta(),sourceFence=x.source===null?{kind:'missing'}:{kind:'origin-source'};
  if(x.spatial&&JSON.stringify(x.runtimeRoot)!==x.runtimeStamp)return fail('stale-migration-root',{writeState:'not-attempted'});
  const encoded=x.preparedBytes?{ok:true,bytes:x.preparedBytes}:encodeCityEnvelope({root:x.root,binding:x.binding,meta,recovery:x.recovery,sourceFence,intake:x.intake});
  if(!encoded.ok)return {...encoded,writeState:'not-attempted'};
  const restored=parseCityEnvelope(encoded.bytes,x.catalog,x.mapping,undefined,x.spatial);
  if(!restored.ok||!equal(restored.layout,x.layout))return fail('migration-inverse-mismatch',{writeState:'not-attempted'});
  const proposal=Object.freeze({bytes:encoded.bytes});
  migrations.set(proposal,{...x,capture,bytes:encoded.bytes});
  return {ok:true,proposal};
 }catch{return fail('migration-preparation-failed',{writeState:'not-attempted'});}
}
export function commitCityMigration(proposal,{expectedRuntimeRoot}={}){
 const x=migrations.get(proposal);
 if(!x)return fail('invalid-migration-proposal',{writeState:'not-attempted'});
 migrations.delete(proposal);captures.delete(x.capture);
 if(expectedRuntimeRoot!==x.runtimeRoot||retiredRuntimeRoots.has(x.runtimeRoot)||x.spatial&&JSON.stringify(x.runtimeRoot)!==x.runtimeStamp)return fail('stale-migration-root',{writeState:'not-attempted',recoveryRequired:true});
 if(!leaseMatches(x.lease,x.key,x.leaseGeneration))return fail('lease-retired',{writeState:'not-attempted',recoveryRequired:true});
 const current=createCityBinding(x.catalog,x.mapping,x.spatial);
 if(!current.ok||!equal(current.binding,x.binding))return fail('stale-catalog-binding',{writeState:'not-attempted',recoveryRequired:true});
 const validate=bytes=>{
  const parsed=parseCityEnvelope(bytes,x.catalog,x.mapping,undefined,x.spatial);
  const fence=parsed.ok&&readCitySourceFence(parsed.envelope);
  return parsed.ok&&equal(parsed.layout,x.layout)&&fence.ok&&fence.source===x.source?parsed:fail('migration-inverse-mismatch');
 };
 const result=writeStorageEnvelope(x.storage,x.sourceKey,x.key,{source:x.source,previous:x.outer,bytes:x.bytes,
  lease:x.lease,leaseGeneration:x.leaseGeneration,validate});
 if(result.ok){retireCityRuntimeRoot(x.runtimeRoot);retireSaveLeaseSessions(x.lease);return {ok:true,writeState:'confirmed',reloadRequired:true};}
 if(result.recoveryRequired){retireCityRuntimeRoot(x.runtimeRoot);retireSaveLeaseSessions(x.lease);}
 return result;
}

/** WORLD-04 B2a: inactive, initial city2 -> city3 durable migration.
 * The existing game/session/recovery UI must not call this before the full
 * city3 adoption/recovery gate. No alternate key or generic write capability.
 * Branded capture/proposal binds the exact persisted predecessor, original
 * source fence, live native root stamp, trusted geometry and lease generation.
 */
const city3Captures=new WeakMap(),city3Migrations=new WeakMap();
function city3RootMatches(x,root){
 try{return root===x.runtimeRoot&&!retiredRuntimeRoots.has(root)&&
   isIndependentIntegratedHousehold(root)&&spatialContext(root)===x.topology.spatial&&
   JSON.stringify(snapshotIndependentHousehold(root))===x.runtimeStamp;}
 catch{return false;}
}
function city3Preflight(x,root){
 if(!city3RootMatches(x,root))return fail('stale-city3-runtime',{writeState:'not-attempted'});
 if(!leaseMatches(x.lease,x.key,x.leaseGeneration))return fail('lease-retired',{writeState:'not-attempted',recoveryRequired:true});
 if(!x.authority.current())return fail('stale-city3-session',{writeState:'not-attempted'});
 const pair=readStoragePair(x.storage,x.sourceKey,x.key);
 if(!pairMatches(pair,x.source,x.previous))return fail(pair.ok?'stale-predecessor':pair.reason,{writeState:'not-attempted',recoveryRequired:true});
 return {ok:true};
}
export function captureCity3InitialMigration(capability){
 const no=(reason,extra={})=>fail(reason,{writeState:'not-attempted',...extra});
 try{
  const authority=takeCity3MigrationAuthority(capability);
  if(!authority)return no('invalid-city3-session-authority');
  const {storage,sourceKey,key,lease,leaseGeneration,catalog,mapping,spatial,runtimeRoot:expectedRuntimeRoot}=authority;
  if(!validKeys(sourceKey,key)||!leaseMatches(lease,key,leaseGeneration)||!spatial||!authority.current()||
     !isIndependentIntegratedHousehold(expectedRuntimeRoot)||retiredRuntimeRoots.has(expectedRuntimeRoot)||
     spatialContext(expectedRuntimeRoot)!==spatial)return no('city3-migration-context');
  const pair=readStoragePair(storage,sourceKey,key);
  if(!pair.ok)return no(pair.reason,{recoveryRequired:true});
  if(pair.outer===null)return no('city3-selected-city2-required');
  const topology=Object.freeze({catalog,mapping:Object.freeze(copy(mapping)),spatial});
  const selected=parseCityEnvelope(pair.outer,catalog,topology.mapping,undefined,spatial);
  if(!selected.ok||selected.envelope.schema!==2)return no('city3-selected-city2-required',{recoveryRequired:true});
  const fence=readCitySourceFence(selected.envelope);
  if(!fence.ok||fence.source!==pair.source)return no('city3-source-fork',{recoveryRequired:true});
  if(!pairMatches(pair,authority.source,authority.previous))return no('stale-predecessor',{recoveryRequired:true});
  const layout=snapshotIndependentHousehold(expectedRuntimeRoot);
  if(!equal(layout,selected.layout))return no('stale-selected-city3-root');
  const x={authority,storage,sourceKey,key,lease,leaseGeneration,topology,source:pair.source,previous:pair.outer,
   runtimeRoot:expectedRuntimeRoot,runtimeStamp:JSON.stringify(layout),layout:copy(layout)};
  const fresh=city3Preflight(x,expectedRuntimeRoot);if(!fresh.ok)return fresh;
  const capture=token();city3Captures.set(capture,x);
  return {ok:true,capture};
 }catch{return no('city3-migration-unqualified');}
}

export function prepareCity3InitialMigration(capture){
 const x=city3Captures.get(capture);if(!x)return fail('invalid-city3-capture',{writeState:'not-attempted'});
 city3Captures.delete(capture);
 const current=city3Preflight(x,x.runtimeRoot);if(!current.ok)return current;
 const made=prepareCity3InitialEnvelope(x.previous,x.topology);
 if(!made.ok)return {...made,writeState:'not-attempted'};
 if(made.source!==x.source||!equal(made.layout,x.layout))return fail('city3-migration-inverse',{writeState:'not-attempted'});
 const fresh=city3Preflight(x,x.runtimeRoot);if(!fresh.ok)return fresh;
 const proposal=Object.freeze({bytes:made.bytes});
 city3Migrations.set(proposal,{...x,bytes:made.bytes});
 return {ok:true,proposal};
}
export function commitCity3InitialMigration(proposal,{expectedRuntimeRoot}={}){
 const x=city3Migrations.get(proposal);if(!x)return fail('invalid-city3-proposal',{writeState:'not-attempted'});
 city3Migrations.delete(proposal);
 const current=city3Preflight(x,expectedRuntimeRoot);if(!current.ok)return current;
 const validate=bytes=>{
  if(!city3RootMatches(x,expectedRuntimeRoot))return fail('stale-city3-runtime');
  if(!x.authority.current())return fail('stale-city3-session');
  const parsed=parseCity3InitialEnvelope(bytes,x.topology);
  return parsed.ok&&bytes===x.bytes&&parsed.envelope.recovery.bytes===x.previous&&
    parsed.source===x.source&&equal(parsed.layout,x.layout)?parsed:fail('city3-migration-inverse');
 };
 if(!x.authority.begin())return fail('stale-city3-session',{writeState:'not-attempted'});
 try{
  const result=writeStorageEnvelope(x.storage,x.sourceKey,x.key,{source:x.source,previous:x.previous,bytes:x.bytes,
   lease:x.lease,leaseGeneration:x.leaseGeneration,validate});
  if(result.ok||result.recoveryRequired){retireCityRuntimeRoot(x.runtimeRoot);retireSaveLeaseSessions(x.lease);}
  // No executable root or live adoption until the separate entrypoint gate.
  return result.ok?{ok:true,writeState:'confirmed',reloadRequired:true,activationPending:true}:result;
 }finally{x.authority.end();}
}

export function nativeBackupSummary(root){
 return Object.freeze({residents:Object.keys(root.people||{}).filter(id=>root.linksByResident?.[id]?.dwellingId===root.activeDwellingId).length,
  minutes:root.minutes,credits:Number.isSafeInteger(root.shop?.credits)?root.shop.credits:null,
  items:Array.isArray(root.world?.furniture?.instances)?root.world.furniture.instances.length:null,
  queued:Object.values(root.actionQueues?.byResident||{}).reduce((n,rows)=>n+(Array.isArray(rows)?rows.length:0),0)});
}
/** Pure selected portable timeline; never an ordinary-command capability. */
export function readPortableCityBackup(text,{catalog,mapping,spatial=null,legacyCatalog=null}={}){
 if(typeof text!=='string'||!text.length||text.length>CITY_LIMIT)return fail('backup-size');
 let raw;
 try{raw=JSON.parse(text);}catch{return fail('backup-json');}
 if(raw?.kind==='lifesim-city-save'){
  let parsed;
  if(spatial&&raw.schema===1){const upgrade=upgradeCityEnvelopeForTravel(text,{legacyCatalog,catalog,mapping,spatial});parsed=upgrade.ok?upgrade.parsed:upgrade;}
  else parsed=parseCityEnvelope(text,catalog,mapping,undefined,spatial);
  return parsed.ok?{...parsed,format:'city',text,recovery:parsed.envelope.recovery,
   lineageId:parsed.envelope.meta.lineageId,summary:nativeBackupSummary(parsed.root)}:parsed;
 }
 if(raw?.kind==='mob-independent-bound-save'){
  const decoded=decodeNativeBoundEnvelope(text);
  if(!decoded.ok)return decoded;
  const selected=spatial?upgradeIndependentCheckpointForTravel(decoded.root,spatial):decoded;
  return selected.ok?{ok:true,format:'native-bound',text,root:selected.root,recovery:{kind:'native-bound',bytes:text},
   lineageId:null,summary:nativeBackupSummary(selected.root)}:selected;
 }
 // A declared unknown/future kind is never reinterpreted as a v1 backup.
 if(own(raw,'kind'))return fail('unsupported-backup-kind');
 const prepared=prepareIndependentCheckpointMigration(text);
 if(!prepared.ok)return prepared;
 const selected=spatial?upgradeIndependentCheckpointForTravel(prepared.root,spatial):prepared;
 return selected.ok?{ok:true,format:'native-v1',text,root:selected.root,recovery:{kind:'native-v1',bytes:text},
  lineageId:null,summary:nativeBackupSummary(selected.root)}:selected;
}
function fenceForSource(source,recovery){
 if(source===null)return {ok:true,sourceFence:{kind:'missing'}};
 if(typeof source!=='string'||source.length>NATIVE_LIMIT)return fail('source-fence-size');
 const material=nativeRecoveryMaterial(recovery);
 if(!material.ok)return material;
 return {ok:true,sourceFence:material.source===source?{kind:'origin-source'}:{kind:'raw',bytes:source}};
}
/** Internal replacement factory shared by normal import and recovery import.
 * Its output still needs the invoking session's branded preview and predecessor. */
export function prepareCityPortableReplacement(text,{source,catalog,mapping,spatial=null,legacyCatalog=null}={}){
 const incoming=readPortableCityBackup(text,{catalog,mapping,spatial,legacyCatalog});
 if(!incoming.ok)return incoming;
 const made=createCityBinding(catalog,mapping,spatial);
 if(!made.ok)return made;
 const intake=createCityLegacyIntake(incoming.recovery,made.binding);
 if(!intake.ok)return intake;
 const fence=fenceForSource(source,incoming.recovery);
 if(!fence.ok)return fence;
 try{
  const encoded=encodeCityEnvelope({root:incoming.root,binding:made.binding,meta:newMeta(incoming.lineageId),
   recovery:incoming.recovery,sourceFence:fence.sourceFence,intake:intake.intake});
  if(!encoded.ok)return encoded;
  const parsed=parseCityEnvelope(encoded.bytes,catalog,mapping,undefined,spatial);
  if(!parsed.ok)return parsed;
  if(!equal(parsed.layout,snapshotIndependentHousehold(incoming.root)))return fail('backup-inverse-mismatch');
  return {ok:true,bytes:encoded.bytes,root:parsed.root,parsed,summary:incoming.summary,format:incoming.format};
 }catch{return fail('backup-preparation-failed');}
}
export function prepareCityReset(root,{source,catalog,mapping,recovery,spatial=null}={}){
 if(spatial&&!spatialContext(root)){
  const upgraded=upgradeIndependentCheckpointForTravel(root,spatial);if(!upgraded.ok)return upgraded;root=upgraded.root;
 }
 const made=createCityBinding(catalog,mapping,spatial);
 if(!made.ok)return made;
 const intake=createCityLegacyIntake(recovery,made.binding);
 if(!intake.ok)return intake;
 const fence=fenceForSource(source,recovery);
 if(!fence.ok)return fence;
 try{
  const encoded=encodeCityEnvelope({root,binding:made.binding,meta:newMeta(),recovery,
   sourceFence:fence.sourceFence,intake:intake.intake});
  if(!encoded.ok)return encoded;
  const parsed=parseCityEnvelope(encoded.bytes,catalog,mapping,undefined,spatial);
  return parsed.ok?{ok:true,bytes:encoded.bytes,root:parsed.root,parsed}:parsed;
 }catch{return fail('reset-preparation-failed');}
}
/** WORLD-04 B2b.3: opt-in, inactive canonical City3 session. One immutable
 * city image and lease generation; no persistent per-household native roots.
 * Only real, explicitly enumerated controlled-household economy commands can
 * mint a write preview. The installed game still uses the old entrypoint.
 */
const city3SessionSlots=new WeakMap();
function city3SessionContext({catalog,mapping,spatial,currentCatalog=catalog}={}){
 if(!spatial)return null;
 const binding=createCityBinding(catalog,mapping,spatial),current=catalogSnapshot(currentCatalog);
 if(!binding.ok||!current.ok)return null;
 return Object.freeze({ok:true,catalog,mapping:Object.freeze(copy(mapping)),spatial,currentCatalog});
}
export function openCity3StorageSession(storage,{sourceKey,key,lease,...options}={}){
 const unavailable=reason=>({status:'locked',reason});
 if(!validKeys(sourceKey,key)||!leaseMatches(lease,key))return unavailable('city3-session-context');
 const generation=saveLeaseGeneration(lease),priorSlot=city3SessionSlots.get(lease);
 if(priorSlot?.blocked)return unavailable('city3-recovery-required');
 if(priorSlot&&(priorSlot.busy||priorSlot.generation===generation))return unavailable('city3-session-already-open');
 const slot={generation,busy:true,blocked:false,locked:false};
 city3SessionSlots.set(lease,slot);
 let opened=false;
 try{
  const topology=city3SessionContext(options);if(!topology)return unavailable('city3-session-context');
  const pair=readStoragePair(storage,sourceKey,key);
  if(!pair.ok||pair.outer===null)return unavailable(pair.ok?'city3-selected-save-required':pair.reason);
  let current=parseCity3Envelope(pair.outer,topology,topology.currentCatalog),outer=pair.outer;
  if(!current.ok)return unavailable(current.reason);
  if(current.source!==pair.source)return unavailable('city3-source-fork');
  const source=pair.source,previews=new WeakMap();
  let uncertain=false,recoveryWitness=null;
  const live=()=>!slot.locked&&city3SessionSlots.get(lease)===slot&&leaseMatches(lease,key,generation);
  const close=(blocked=false)=>{
   slot.locked=true;slot.blocked=blocked;
   if(city3SessionSlots.get(lease)===slot){
    if(leaseMatches(lease,key,generation))retireSaveLeaseSessions(lease);
    if(!blocked)city3SessionSlots.delete(lease);
   }
  };
  function checkPair(){
   if(!live())return fail('stale-city3-session',{writeState:'not-attempted',recoveryRequired:true});
   const observed=readStoragePair(storage,sourceKey,key);
   if(!live()||!pairMatches(observed,source,outer)){
    close(true);
    return fail(observed.ok?'stale-predecessor':observed.reason,{writeState:'not-attempted',recoveryRequired:true});
   }
   return {ok:true};
  }
  if(!pairMatches(readStoragePair(storage,sourceKey,key),source,outer)||!live())return unavailable('stale-predecessor');
  function commitPreview(preview,kind){
    if(slot.busy)return fail('city3-session-busy',{writeState:'not-attempted'});
    const made=previews.get(preview);
    if(!made||made.kind!==kind)return fail('invalid-city3-command-preview',{writeState:'not-attempted'});
    previews.delete(preview);slot.busy=true;
    try{
     const fresh=checkPair();if(!fresh.ok)return fresh;
     if(made.previous!==outer||made.state!==current.envelope.state)return fail('stale-city3-command-preview',{writeState:'not-attempted'});
     const validate=bytes=>{
      if(!live())return fail('stale-city3-session');
      const parsed=parseCity3Envelope(bytes,topology,topology.currentCatalog);
      return parsed.ok&&bytes===made.bytes&&parsed.source===source&&equal(parsed.layouts,made.layouts)?parsed:fail('city3-command-inverse');
     };
     const result=writeStorageEnvelope(storage,sourceKey,key,{source,previous:outer,bytes:made.bytes,lease,leaseGeneration:generation,validate});
     if(!result.ok){
      if(result.witness)recoveryWitness=result.witness;
      if(result.writeState==='uncertain')uncertain=true;
      if(result.recoveryRequired)close(true);
      return result;
     }
     current=result.validated;outer=result.bytes;
     return {ok:true,writeState:'confirmed',changed:result.changed,summary:made.summary};
    }finally{slot.busy=false;}
   }
  function prepareSocialOperation(expectedState,kind,command,count){
   if(slot.busy)return fail('city3-session-busy',{writeState:'not-attempted'});
   const refuse=reason=>fail(reason,{writeState:'not-attempted'});
   slot.busy=true;
   try{
    const fresh=checkPair();if(!fresh.ok)return fresh;
    const step=kind==='mixed-step'?prepareCity3MixedStep:kind==='social-rollover'?prepareCity3SocialDayRollover:kind==='social-step'?prepareCity3SocialStep:null;
    if(count!==(step?1:2))return refuse('city3-social-request');
    if(expectedState!==current.envelope.state)return refuse('stale-city3-state');
    const made=step?step(outer,topology,topology.currentCatalog):
     (kind==='social-enqueue'?prepareCity3SocialEnqueue:prepareCity3SocialCancel)(outer,command,topology,topology.currentCatalog);
    const still=checkPair();if(!still.ok)return still;
    if(!made.ok)return {...made,writeState:'not-attempted'};
    const summary=made.summary;
    if(made.parsed.source!==source)return refuse('city3-social-inverse');
    if(!made.changed){
     if(!step||!expectedState.clock.paused||made.bytes!==outer||summary.steps!==0||!equal(made.parsed.layouts,current.layouts))
      return refuse('city3-social-inverse');
     return Object.freeze({ok:true,changed:false,preview:null,writeState:'not-attempted',summary});
    }
    if(summary.steps!==(step?1:0)||made.bytes===outer)return refuse('city3-social-inverse');
    const preview=token();
    previews.set(preview,{kind,previous:outer,state:expectedState,bytes:made.bytes,layouts:made.parsed.layouts,summary});
    return Object.freeze({ok:true,changed:true,preview,summary});
   }catch{return refuse('city3-social-unqualified');}
   finally{slot.busy=false;}
  }
  function prepareCareOperation(expectedState,kind,argCount){
    if(slot.busy)return fail('city3-session-busy',{writeState:'not-attempted'});
    slot.busy=true;
    try{
     const fresh=checkPair();if(!fresh.ok)return fresh;
     if(argCount!==1)return fail('city3-care-step-request',{writeState:'not-attempted'});
     if(expectedState!==current.envelope.state)return fail('stale-city3-state',{writeState:'not-attempted'});
     const project=kind==='career-rollover'?prepareCity3CareerDayRollover:kind==='career-step'?prepareCity3CareerStep:kind==='care-batch'?prepareCity3CompactCareBatch:
      kind==='care-rollover'?prepareCity3CompactCareDayRolloverStep:
      kind==='care-step'?prepareCity3CompactCareStep:null;
     if(!project)return fail('city3-care-step-request',{writeState:'not-attempted'});
     const made=project(outer,topology,topology.currentCatalog);
     if(!made.ok)return {...made,writeState:'not-attempted'};
     if(made.parsed.source!==source)return fail('city3-care-step-inverse',{writeState:'not-attempted'});
     const still=checkPair();if(!still.ok)return still;
     // A paused predecessor is exactly unchanged: no token, generation
     // advance, state replacement or physical write.
     if(!made.changed){
      if(made.bytes!==outer||!equal(made.parsed.layouts,current.layouts)||made.summary.steps!==0)
       return fail('city3-care-step-inverse',{writeState:'not-attempted'});
      return Object.freeze({ok:true,changed:false,preview:null,writeState:'not-attempted',summary:made.summary});
     }
     if(made.summary.steps!==(kind==='care-batch'?CITY3_CARE_BATCH_STEPS:1)||made.bytes===outer)
      return fail('city3-care-step-inverse',{writeState:'not-attempted'});
     const preview=token(),summary=made.summary;
     previews.set(preview,{kind,previous:outer,state:expectedState,bytes:made.bytes,layouts:made.parsed.layouts,summary});
     return Object.freeze({ok:true,changed:true,preview,summary});
    }catch{return fail('city3-care-step-unqualified',{writeState:'not-attempted'});}
    finally{slot.busy=false;}
  }
  const session={
   status:'ready',get state(){return current.envelope.state;},get meta(){return current.envelope.meta;},
   get locked(){return !live();},get uncertain(){return uncertain;},get recoveryWitness(){return recoveryWitness;},
   verify(){if(slot.busy)return false;slot.busy=true;try{return checkPair().ok;}finally{slot.busy=false;}},
   exportBound(){if(slot.busy)return fail('city3-session-busy');slot.busy=true;try{const fresh=checkPair();return fresh.ok?{ok:true,text:outer}:fresh;}finally{slot.busy=false;}},
   retire(){if(slot.busy)return false;close(slot.blocked);return true;},
   /** Read-only occupancy/permission projection. Never return the derived
    * geometry or the private layouts to a map or route caller. */
   readLotAccess(expectedState){
    if(slot.busy)return fail('city3-session-busy');
    slot.busy=true;
    try{
     const fresh=checkPair();if(!fresh.ok)return fresh;
     if(expectedState!==current.envelope.state)return fail('stale-city3-state');
     const state=current.envelope.state,layout=current.layouts[state.control.householdId];
     const access=deriveCity3ControlledAccess(state,layout,topology);
     if(!access.ok)return access;
     const still=checkPair();if(!still.ok)return still;
     return Object.freeze({ok:true,lots:access.lots});
    }catch{return fail('city3-access-unqualified');}
    finally{slot.busy=false;}
   },
   previewDestination(expectedState,lotId,participantIds){
    if(slot.busy)return fail('city3-session-busy');
    slot.busy=true;
    try{
     const fresh=checkPair();if(!fresh.ok)return fresh;
     if(expectedState!==current.envelope.state)return fail('stale-city3-state');
     if(typeof lotId!=='string'||!Array.isArray(participantIds)||participantIds.length<1||
      participantIds.length>4||new Set(participantIds).size!==participantIds.length||
      participantIds.some(id=>typeof id!=='string'))return fail('city3-destination-request');
     const state=current.envelope.state,layout=current.layouts[state.control.householdId];
     const access=deriveCity3ControlledAccess(state,layout,topology);
     if(!access.ok)return access;
     if(participantIds.some(id=>!own(layout.people,id)||layout.linksByResident[id]?.dwellingId!==layout.activeDwellingId))
      return fail('city3-foreign-participant');
     if(!access.lots.some(row=>row.lotId===lotId&&row.canEnter))return fail('destination-unavailable');
     const native=restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout}),{spatial:access.spatial});
     if(!native.ok||!equal(snapshotIndependentHousehold(native.root),layout))return fail('city3-access-native-inverse');
     const route=previewNativeDestination(native.root,lotId,[...participantIds]);
     if(!route.ok)return route;
     if(!equal(snapshotIndependentHousehold(native.root),layout))return fail('city3-access-preview-mutated');
     const still=checkPair();if(!still.ok)return still;
     // A preview is information, not a queued command or handoff capability.
     return {ok:true,request:copy(route.request),routes:copy(route.routes)};
    }catch{return fail('city3-access-unqualified');}
    finally{slot.busy=false;}
   },
   prepareSocialEnqueue(state,command){return prepareSocialOperation(state,'social-enqueue',command,arguments.length);},
   discardSocialEnqueue(preview){
    return !slot.busy&&arguments.length===1&&previews.get(preview)?.kind==='social-enqueue'&&previews.delete(preview);
   },
   commitSocialEnqueue(preview){
    if(arguments.length!==1)return fail('city3-social-request',{writeState:'not-attempted'});
    return commitPreview(preview,'social-enqueue');
   },
   prepareSocialCancel(state,command){return prepareSocialOperation(state,'social-cancel',command,arguments.length);},
   discardSocialCancel(preview){
    return !slot.busy&&arguments.length===1&&previews.get(preview)?.kind==='social-cancel'&&previews.delete(preview);
   },
   commitSocialCancel(preview){
    if(arguments.length!==1)return fail('city3-social-request',{writeState:'not-attempted'});
    return commitPreview(preview,'social-cancel');
   },
   prepareMixedStep(state){return prepareSocialOperation(state,'mixed-step',undefined,arguments.length);},
   discardMixedStep(preview){
    return !slot.busy&&arguments.length===1&&previews.get(preview)?.kind==='mixed-step'&&previews.delete(preview);
   },
   commitMixedStep(preview){
    if(arguments.length!==1)return fail('city3-mixed-request',{writeState:'not-attempted'});
    return commitPreview(preview,'mixed-step');
   },
   prepareSocialDayRollover(state){return prepareSocialOperation(state,'social-rollover',undefined,arguments.length);},
   discardSocialDayRollover(preview){
    return !slot.busy&&arguments.length===1&&previews.get(preview)?.kind==='social-rollover'&&previews.delete(preview);
   },
   commitSocialDayRollover(preview){
    if(arguments.length!==1)return fail('city3-social-request',{writeState:'not-attempted'});
    return commitPreview(preview,'social-rollover');
   },
   prepareSocialStep(state){return prepareSocialOperation(state,'social-step',undefined,arguments.length);},
   discardSocialStep(preview){
    return !slot.busy&&arguments.length===1&&previews.get(preview)?.kind==='social-step'&&previews.delete(preview);
   },
   commitSocialStep(preview){
    if(arguments.length!==1)return fail('city3-social-request',{writeState:'not-attempted'});
    return commitPreview(preview,'social-step');
   },
   /** B2c.10: bounded same-key care step from the exact selected image.
    * This is an opt-in qualification session, not an installed timer.
    * No caller-supplied interval, root, owner selection or replacement state.
    * Reuse the one existing physical writer and uncertainty recovery.
    */
   prepareCareStep(expectedState){return prepareCareOperation(expectedState,'care-step',arguments.length);},
   cancelCareStep(preview){return previews.get(preview)?.kind==='care-step'&&previews.delete(preview);},
   commitCareStep(preview){
    if(arguments.length!==1)return fail('city3-care-step-request',{writeState:'not-attempted'});
    return commitPreview(preview,'care-step');
   },
   prepareCareBatch(expectedState){return prepareCareOperation(expectedState,'care-batch',arguments.length);},
   cancelCareBatch(preview){return previews.get(preview)?.kind==='care-batch'&&previews.delete(preview);},
   commitCareBatch(preview){
    if(arguments.length!==1)return fail('city3-care-step-request',{writeState:'not-attempted'});
    return commitPreview(preview,'care-batch');
   },
   /** B2c.20: distinct branded command; the same closed writer and
    * recovery path. Ordinary care step/batch remain same-day only.
    * Not wired into the installed scheduler or game.
    */
   prepareCareDayRollover(expectedState){return prepareCareOperation(expectedState,'care-rollover',arguments.length);},
   cancelCareDayRollover(preview){return previews.get(preview)?.kind==='care-rollover'&&previews.delete(preview);},
   commitCareDayRollover(preview){
    if(arguments.length!==1)return fail('city3-care-step-request',{writeState:'not-attempted'});
    return commitPreview(preview,'care-rollover');
   },
   prepareCareerDayRollover(expectedState){return prepareCareOperation(expectedState,'career-rollover',arguments.length);},
   cancelCareerDayRollover(preview){return previews.get(preview)?.kind==='career-rollover'&&previews.delete(preview);},
   commitCareerDayRollover(preview){
    if(arguments.length!==1)return fail('city3-care-step-request',{writeState:'not-attempted'});
    return commitPreview(preview,'career-rollover');
   },
   prepareCareerStep(expectedState){return prepareCareOperation(expectedState,'career-step',arguments.length);},
   cancelCareerStep(preview){return previews.get(preview)?.kind==='career-step'&&previews.delete(preview);},
   commitCareerStep(preview){
    if(arguments.length!==1)return fail('city3-care-step-request',{writeState:'not-attempted'});
    return commitPreview(preview,'career-step');
   },
   cancelEconomy(preview){return previews.get(preview)?.kind==='economy'&&previews.delete(preview);},
   cancelResidence(preview){return previews.get(preview)?.kind==='residence'&&previews.delete(preview);},
   prepareResidence(expectedState,command){
    if(slot.busy)return fail('city3-session-busy',{writeState:'not-attempted'});
    slot.busy=true;
    try{
     const fresh=checkPair();if(!fresh.ok)return fresh;
     if(expectedState!==current.envelope.state)return fail('stale-city3-state');
     const made=prepareCity3DraftResidenceEnvelope(outer,command,topology,topology.currentCatalog);
     if(!made.ok)return made;
     if(!made.changed||made.parsed.source!==source)return fail('city3-residence-inverse');
     const still=checkPair();if(!still.ok)return still;
     const preview=token(),summary=made.summary;
     previews.set(preview,{kind:'residence',previous:outer,state:expectedState,bytes:made.bytes,layouts:made.parsed.layouts,summary});
     return {ok:true,preview,summary};
    }catch{return fail('city3-residence-unqualified');}
    finally{slot.busy=false;}
   },
   cancelJoinResidence(preview){return previews.get(preview)?.kind==='join-residence'&&previews.delete(preview);},
   prepareJoinResidence(expectedState,command){
    if(slot.busy)return fail('city3-session-busy',{writeState:'not-attempted'});
    slot.busy=true;
    try{
     const fresh=checkPair();if(!fresh.ok)return fresh;
     if(expectedState!==current.envelope.state)return fail('stale-city3-state');
     const made=prepareCity3CompactDraftJoinEnvelope(outer,command,topology,topology.currentCatalog);
     if(!made.ok)return made;
     if(!made.changed||made.parsed.source!==source)return fail('city3-join-inverse');
     const still=checkPair();if(!still.ok)return still;
     const preview=token(),summary=made.summary;
     previews.set(preview,{kind:'join-residence',previous:outer,state:expectedState,bytes:made.bytes,layouts:made.parsed.layouts,summary});
     return {ok:true,preview,summary};
    }catch{return fail('city3-join-unqualified');}
    finally{slot.busy=false;}
   },
   commitJoinResidence(preview,{confirmed=false}={}){
    if(confirmed!==true)return fail('confirmation-required',{writeState:'not-attempted'});
    return commitPreview(preview,'join-residence');
   },
   commitResidence(preview,{confirmed=false}={}){
    if(confirmed!==true)return fail('confirmation-required',{writeState:'not-attempted'});
    return commitPreview(preview,'residence');
   },
   prepareEconomy(expectedState,actorId,command){
    if(slot.busy)return fail('city3-session-busy',{writeState:'not-attempted'});
    slot.busy=true;
    try{
     const fresh=checkPair();if(!fresh.ok)return fresh;
     if(expectedState!==current.envelope.state)return fail('stale-city3-state');
     if(!exact(command,['type','itemId'])||!['home','pantry'].includes(command.type)||
        typeof command.itemId!=='string'||!command.itemId||typeof actorId!=='string')return fail('city3-command-unqualified');
     const hid=current.envelope.state.control.householdId,layout=current.layouts[hid];
     if(hid!==topology.mapping.householdId||!layout)return fail('city3-controlled-owner');
     const actorLink=layout.linksByResident[actorId];
     if(!own(layout.people,actorId)||actorLink?.dwellingId!==layout.activeDwellingId)return fail('city3-foreign-or-inactive-actor');
     const native=restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:layout.schema,layout}),{spatial:topology.spatial});
     if(!native.ok||!equal(snapshotIndependentHousehold(native.root),layout))return fail('city3-command-native-inverse');
     const root=native.root,owner=captureNativeEffectOwner(root,topology);
     const intent=captureEconomyIntent(root,actorId,topology.mapping,{type:command.type,itemId:command.itemId},owner);
     if(!intent)return fail('city3-command-unqualified');
     const plan=projectEconomyIntent(intent,root,topology.mapping);if(!plan.ok)return plan;
     // Exact command scope proof: no clock, neighbor, queue or identity change.
     const expected=copy(layout),fields=['shop','financialHistory',command.type==='home'?'homeMarket':'kitchen'];
     if(!exact(plan.changes,fields))return fail('city3-command-scope');
     for(const field of fields)expected.shared[field]=copy(plan.changes[field]);
     if(!adoptEconomyIntent(intent,root,topology.mapping,plan)||!equal(snapshotIndependentHousehold(root),expected))
      return fail('city3-command-native-adoption');
     const layouts={...current.layouts,[hid]:expected};
     const projected=projectCityOwnerLayouts(current.envelope.recovery.bytes,JSON.stringify(current.envelope.state),layouts,topology,topology.currentCatalog);
     if(!projected.ok)return projected;
     const made=prepareCity3CurrentEnvelope(outer,projected.bytes,topology,topology.currentCatalog);
     if(!made.ok)return made;
     if(!made.changed||!equal(made.parsed.layouts,layouts)||made.parsed.source!==source)return fail('city3-command-inverse');
     const still=checkPair();if(!still.ok)return still;
     const preview=token(),summary=Object.freeze({householdId:hid,actorId,orderId:plan.tx.order.id,
      price:-plan.tx.entry.delta,creditsAfter:plan.tx.entry.balanceAfter});
     previews.set(preview,{kind:'economy',previous:outer,state:expectedState,bytes:made.bytes,layouts:made.parsed.layouts,summary});
     return {ok:true,preview,summary};
    }catch{return fail('city3-command-unqualified');}
    finally{slot.busy=false;}
   },
   commitEconomy(preview){return commitPreview(preview,'economy');}
  };
  opened=true;return Object.freeze(session);
 }catch{return unavailable('city3-session-unqualified');}
 finally{
  slot.busy=false;
  if(!opened&&city3SessionSlots.get(lease)===slot)city3SessionSlots.delete(lease);
 }
}

function city3InitialSummary(layout){
 const s=layout.shared;
 return Object.freeze({residents:Object.values(layout.linksByResident).filter(x=>x.dwellingId===layout.activeDwellingId).length,
  minutes:layout.clock.minutes,credits:Number.isSafeInteger(s.shop?.credits)?s.shop.credits:null,
  items:Array.isArray(s.world?.furniture?.instances)?s.world.furniture.instances.length:null,
  queued:Object.values(s.actionQueues?.byResident||{}).reduce((n,rows)=>n+(Array.isArray(rows)?rows.length:0),0)});
}
function readRecoveryBranch(text,catalog,mapping,spatial,legacyCatalog,city3Topology){
 if(city3Topology){
  const read=city3Topology.currentCatalog?parseCity3Envelope(text,city3Topology,city3Topology.currentCatalog):parseCity3InitialEnvelope(text,city3Topology);
  if(read.ok){
   const layout=read.layouts?.[city3Topology.mapping.householdId]??read.layout;
   const format=read.phase==='current'?'city3-current':'city3-initial';
   const summary=city3InitialSummary(layout);
   return {...read,format,text,summary:format==='city3-current'?Object.freeze({...summary,households:Object.keys(read.layouts).length}):summary,recovery:read.envelope.recovery};
  }
  // An older exact initial image may be exported for inspection, not
  // silently selected as the current image of an expanded catalog.
  if(city3Topology.currentCatalog){
   const initial=parseCity3InitialEnvelope(text,city3Topology);
   if(initial.ok)return {...initial,format:'city3-initial',text,summary:city3InitialSummary(initial.layout),recovery:initial.envelope.recovery};
  }
 }
 return readPortableCityBackup(text,{catalog,mapping,spatial,legacyCatalog});
}
/** Existing installed recovery path: deliberately does not adopt City3. */
export function captureRecovery(storage,options={}){
 return captureRecoveryInternal(storage,options,null);
}
/** Opt-in City3 initial-image inspection. It does not activate the game,
 * change a storage key, or expose a general multi-owner import capability. */
export function captureCity3InitialRecovery(storage,options={}){
 const {catalog,mapping,spatial}=options;
 if(!spatial)return fail('city3-recovery-context');
 const binding=createCityBinding(catalog,mapping,spatial);
 if(!binding.ok)return binding;
 const topology=Object.freeze({catalog,mapping:Object.freeze(copy(mapping)),spatial});
 return captureRecoveryInternal(storage,{...options,mapping:topology.mapping},topology);
}
/** Explicit opt-in current-image recovery inspection. No arbitrary import. */
export function captureCity3Recovery(storage,options={}){
 const topology=city3SessionContext(options);
 if(!topology)return fail('city3-recovery-context');
 return captureRecoveryInternal(storage,{...options,mapping:topology.mapping},topology);
}
/** Two observations are not a cross-document transaction. Preserve both when
 * they differ, and preserve unreadable as distinct from missing. */
function captureRecoveryInternal(storage,{sourceKey,key,catalog,mapping,witness,spatial=null,legacyCatalog=null}={},city3Topology=null){
 if(!validKeys(sourceKey,key))return fail('invalid-keys');
 const observations=[observePair(storage,sourceKey,key),observePair(storage,sourceKey,key)];
 const readable=observations.every(x=>x.source.status!=='unreadable'&&x.bound.status!=='unreadable');
 const stable=readable&&equal(observations[0],observations[1]);
 const payload={kind:'lifesim-storage-recovery',schema:1,sourceKey,key,observations,stable};
 const knownWitness=witnesses.get(witness);
 if(knownWitness)payload.witness=copy(knownWitness);
 const branchMap=new Map(),seen=new Set();
 const add=(id,text,label)=>{
  if(typeof text!=='string'||seen.has(text))return;
  seen.add(text);
  const read=readRecoveryBranch(text,catalog,mapping,spatial,legacyCatalog,city3Topology);
  if(read.ok){
   branchMap.set(id,{text,format:read.format,summary:read.summary,recovery:read.recovery,id,label});
   if(['city3-initial','city3-current'].includes(read.format))add(id+'-city2',read.envelope.recovery.bytes,'Сохранение City2 перед переходом');
  }
 };
 for(let i=0;i<observations.length;i++){
  const pair=observations[i];
  if(pair.bound.status==='value'){
   add('bound-'+i,pair.bound.bytes,'Текущее сохранение');
   if(catalog&&mapping){
    const parsed=readPortableCityBackup(pair.bound.bytes,{catalog,mapping,spatial,legacyCatalog});
    if(parsed.ok&&parsed.format==='city'){
     const old=nativeRecoveryMaterial(parsed.envelope.recovery);
     if(old.ok)add('origin-'+i,old.bound??old.source,'Сохранение перед обновлением');
    }
   }
  }
  if(pair.source.status==='value')add('source-'+i,pair.source.bytes,'Сохранение прежней версии');
 }
 if(knownWitness){
  add('attempt',knownWitness.attemptedBoundBytes,'Попытка записи — подтверждение отсутствует');
  if(knownWitness.before.bound.status==='value')add('before-bound',knownWitness.before.bound.bytes,'Перед попыткой записи');
  if(knownWitness.before.source.status==='value')add('before-source',knownWitness.before.source.bytes,'Исходный сейв перед попыткой');
 }
 const last=observations[1];
 let reason=!readable?'storage-unreadable':!stable?'observation-changed':'empty',currentFormat=null,currentSummary=null;
 if(stable&&last.bound.status==='value'){
  const text=last.bound.bytes,parsed=readRecoveryBranch(text,catalog,mapping,spatial,legacyCatalog,city3Topology);
  if(parsed.ok){
   currentFormat=parsed.format;
   const source=observedValue(last.source);
   if(parsed.format==='city'){
    const fence=readCitySourceFence(parsed.envelope);
    reason=fence.ok&&fence.source===source?'current-city':'source-fork';
   }else if(['city3-initial','city3-current'].includes(parsed.format)){
    reason=parsed.source===source?'current-'+parsed.format:'source-fork';
   }else{
    const bound=decodeNativeBoundEnvelope(text);
    reason=bound.ok&&bound.bound.source===source?'current-native-bound':'source-fork';
   }
   if(reason!=='source-fork')currentSummary=parsed.summary;
  }else reason='unsupported-or-damaged-bound';
 }else if(stable&&last.source.status==='value'){
  const parsed=readPortableCityBackup(last.source.bytes,{catalog,mapping,spatial,legacyCatalog});
  reason=parsed.ok&&parsed.format==='native-v1'?'current-native-v1':'unsupported-or-damaged-source';
  if(reason==='current-native-v1'){currentFormat=parsed.format;currentSummary=parsed.summary;}
 }
 const summary=Object.freeze({stable,readable,reason,currentFormat,currentSummary,
  sourceStatus:last.source.status,boundStatus:last.bound.status,
  branches:Object.freeze([...branchMap.values()].map(({id,label,format,summary})=>Object.freeze({id,label,format,summary})))});
 let text;
 try{text=JSON.stringify(payload);}catch{return fail('recovery-export-unavailable');}
 const capture=token();
 recoveryCaptures.set(capture,{storage,sourceKey,key,observations,stable,readable,summary,branchMap,text,city3Topology});
 return {ok:true,capture,text,summary,stable,readable};
}
export function recordRecoveryExport(capture){
 const x=recoveryCaptures.get(capture);if(!x)return fail('invalid-recovery-capture');
 const receipt=token();exportReceipts.set(receipt,x);
 return {ok:true,receipt};
}
export function exportRecoveryBranch(capture,branchId){
 const x=recoveryCaptures.get(capture),branch=x?.branchMap.get(branchId);
 return branch?{ok:true,text:branch.text,format:branch.format,summary:branch.summary}:fail('unvalidated-recovery-branch');
}
export function previewRecoveryRestore(storage,{sourceKey,key,lease,catalog,mapping,exportReceipt,text,spatial=null,legacyCatalog=null}={}){
 const exported=exportReceipts.get(exportReceipt);
 if(!exported||exported.city3Topology||exported.storage!==storage||exported.sourceKey!==sourceKey||exported.key!==key)
  return fail('recovery-export-required');
 if(!exported.stable||!exported.readable)return fail('recovery-observation-unstable');
 if(!leaseMatches(lease,key))return fail('lease-unavailable');
 const pair=readStoragePair(storage,sourceKey,key),old=exported.observations[1];
 if(!pairMatches(pair,observedValue(old.source),observedValue(old.bound)))
  return fail(pair.ok?'recovery-export-stale':pair.reason);
 const selected=prepareCityPortableReplacement(text,{source:pair.source,catalog,mapping,spatial,legacyCatalog});
 if(!selected.ok)return selected;
 if(!pairMatches(readStoragePair(storage,sourceKey,key),pair.source,pair.outer))return fail('recovery-export-stale');
 const preview=token();
 recoveryPreviews.set(preview,{storage,sourceKey,key,lease,leaseGeneration:saveLeaseGeneration(lease),
  catalog,mapping,spatial,source:pair.source,previous:pair.outer,bytes:selected.bytes,exportReceipt});
 return {ok:true,preview,summary:selected.summary,currentSummary:exported.summary.currentSummary};
}
export function cancelRecoveryRestore(preview){return recoveryPreviews.delete(preview);}
export function commitRecoveryRestore(preview,{savedExportConfirmed=false}={}){
 const x=recoveryPreviews.get(preview);
 if(!x)return fail('invalid-recovery-preview',{writeState:'not-attempted'});
 if(savedExportConfirmed!==true)return fail('export-confirmation-required',{writeState:'not-attempted'});
 recoveryPreviews.delete(preview);exportReceipts.delete(x.exportReceipt);
 if(!leaseMatches(x.lease,x.key,x.leaseGeneration))return fail('lease-retired',{writeState:'not-attempted',recoveryRequired:true});
 // Retire normal-session capabilities before this destructive user-confirmed
 // operation. A failed replacement leaves recovery available, never live play.
 retireSaveLeaseSessions(x.lease);
 const result=writeStorageEnvelope(x.storage,x.sourceKey,x.key,{source:x.source,previous:x.previous,bytes:x.bytes,
  lease:x.lease,leaseGeneration:saveLeaseGeneration(x.lease),validate:bytes=>parseCityEnvelope(bytes,x.catalog,x.mapping,undefined,x.spatial)});
 return result.ok?{ok:true,writeState:'confirmed',reloadRequired:true}:result;
}

/** Narrow, explicitly selected same-source initial City3 recovery.
 * Do not turn a recovery export into arbitrary import or silent City2 fallback.
 * The existing raw export/confirmation discipline and same-key writer apply.
 */
const city3RecoveryPreviews=new WeakMap();
export function previewCity3InitialRecoveryRestore(storage,options={}){
 return previewCity3RecoveryBranch(storage,options,'city3-initial');
}
export function previewCity3RecoveryRestore(storage,options={}){
 return previewCity3RecoveryBranch(storage,options,'city3-current');
}
function parseCity3RecoverySelection(bytes,topology,format){
 if(format==='city3-initial')return parseCity3InitialEnvelope(bytes,topology);
 const parsed=parseCity3Envelope(bytes,topology,topology.currentCatalog);
 return parsed.ok&&parsed.phase==='current'?parsed:fail('city3-recovery-branch-required');
}
function previewCity3RecoveryBranch(storage,{sourceKey,key,lease,exportReceipt,branchId}={},format){
 const exported=exportReceipts.get(exportReceipt);
 if(!exported?.city3Topology||exported.storage!==storage||exported.sourceKey!==sourceKey||exported.key!==key)
  return fail('city3-recovery-export-required');
 if(!exported.stable||!exported.readable)return fail('recovery-observation-unstable');
 if(!leaseMatches(lease,key))return fail('lease-unavailable');
 const branch=exported.branchMap.get(branchId);
 if(branch?.format!==format||format==='city3-current'&&!exported.city3Topology.currentCatalog)return fail('city3-recovery-branch-required');
 const pair=readStoragePair(storage,sourceKey,key),old=exported.observations[1],topology=exported.city3Topology;
 if(!pairMatches(pair,observedValue(old.source),observedValue(old.bound)))
  return fail(pair.ok?'recovery-export-stale':pair.reason);
 const selected=parseCity3RecoverySelection(branch.text,topology,format);
 if(!selected.ok)return selected;
 if(selected.source!==pair.source)return fail('city3-source-fork');
 const leaseGeneration=saveLeaseGeneration(lease);
 if(!pairMatches(readStoragePair(storage,sourceKey,key),pair.source,pair.outer)||!leaseMatches(lease,key,leaseGeneration))return fail('recovery-export-stale');
 const preview=token();
 city3RecoveryPreviews.set(preview,{storage,sourceKey,key,lease,leaseGeneration,topology,source:pair.source,previous:pair.outer,
  bytes:branch.text,exportReceipt,exported,format});
 return {ok:true,preview,summary:branch.summary,currentSummary:exported.summary.currentSummary};
}
export function cancelCity3InitialRecoveryRestore(preview){return city3RecoveryPreviews.get(preview)?.format==='city3-initial'&&city3RecoveryPreviews.delete(preview);}
export function cancelCity3RecoveryRestore(preview){return city3RecoveryPreviews.get(preview)?.format==='city3-current'&&city3RecoveryPreviews.delete(preview);}
export function commitCity3InitialRecoveryRestore(preview,options={}){
 return commitCity3RecoveryBranch(preview,options,'city3-initial');
}
export function commitCity3RecoveryRestore(preview,options={}){
 return commitCity3RecoveryBranch(preview,options,'city3-current');
}
function commitCity3RecoveryBranch(preview,{savedExportConfirmed=false}={},format){
 const x=city3RecoveryPreviews.get(preview);
 if(!x||x.format!==format)return fail('invalid-city3-recovery-preview',{writeState:'not-attempted'});
 if(city3SessionSlots.get(x.lease)?.busy)return fail('city3-session-busy',{writeState:'not-attempted'});
 if(savedExportConfirmed!==true)return fail('export-confirmation-required',{writeState:'not-attempted'});
 city3RecoveryPreviews.delete(preview);
 if(exportReceipts.get(x.exportReceipt)!==x.exported)return fail('city3-recovery-export-stale',{writeState:'not-attempted'});
 exportReceipts.delete(x.exportReceipt);
 if(!leaseMatches(x.lease,x.key,x.leaseGeneration))return fail('lease-retired',{writeState:'not-attempted',recoveryRequired:true});
 const current=readStoragePair(x.storage,x.sourceKey,x.key);
 if(!pairMatches(current,x.source,x.previous))return fail(current.ok?'stale-predecessor':current.reason,{writeState:'not-attempted',recoveryRequired:true});
 const validate=bytes=>{
  const parsed=parseCity3RecoverySelection(bytes,x.topology,format);
  return parsed.ok&&bytes===x.bytes&&parsed.source===x.source?parsed:fail('city3-recovery-inverse');
 };
 const parsed=validate(x.bytes);if(!parsed.ok)return {...parsed,writeState:'not-attempted'};
 // Same explicit recovery policy as City2: retire old sessions before
 // replacement. Known quota refusal retains old bytes, not old writability.
 if(!leaseMatches(x.lease,x.key,x.leaseGeneration))return fail('lease-retired',{writeState:'not-attempted',recoveryRequired:true});
 retireSaveLeaseSessions(x.lease);
 const recoverySlot={generation:saveLeaseGeneration(x.lease),busy:true,blocked:true,locked:true};
 city3SessionSlots.set(x.lease,recoverySlot);
 try{
  const result=writeStorageEnvelope(x.storage,x.sourceKey,x.key,{source:x.source,previous:x.previous,bytes:x.bytes,
   lease:x.lease,leaseGeneration:recoverySlot.generation,validate});
  if(result.ok&&city3SessionSlots.get(x.lease)===recoverySlot)city3SessionSlots.delete(x.lease);
  return result.ok?{ok:true,writeState:'confirmed',reloadRequired:true,activationPending:true}:result;
 }finally{recoverySlot.busy=false;}
}
