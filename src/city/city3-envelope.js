/**
 * WORLD-04 B2a: first city3 durable image, NOT a general city3 session.
 * The selected city2 predecessor is immutable recovery material; it is never
 * a second writable household. The installed game still refuses schema3.
 * Only the separate guarded migration factory may authorize storage writes.
 */
import {parseCityEnvelope,readCitySourceFence} from './persisted-state.js';
import {prepareCityOwnerMigration,verifyCityOwnerMigration} from './city3-owner-state.js';

const KIND='lifesim-city-save',LIMIT=32_000_000,GENERATION_LIMIT=1_000_000_000;
const own=(o,k)=>Object.hasOwn(o,k);
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,keys)=>record(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
const equal=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equal(x,b[i]))||
 record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k]));
function need(v,reason){if(!v)throw Error(reason);}
const checked=r=>{need(r?.ok===true,r?.reason??'city3-unqualified');return r;};
const guarded=fn=>{try{return fn();}catch(e){return Object.freeze({ok:false,reason:/^city3-/.test(e?.message??'')?e.message:'city3-initial-unqualified'});}};
function freeze(o){
 if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o);}
 return o;
}
function selected(bytes,topology){
 need(typeof bytes==='string'&&bytes.length<=LIMIT&&topology?.spatial,'city3-selected-city2-required');
 const parsed=parseCityEnvelope(bytes,topology.catalog,topology.mapping,undefined,topology.spatial);
 need(parsed.ok&&parsed.envelope.schema===2,'city3-selected-city2-required');
 return parsed;
}
function nextMeta(meta){
 need(meta.generation<GENERATION_LIMIT,'city3-generation-exhausted');
 return {...meta,generation:meta.generation+1};
}
function readInitial(bytes,topology){
 need(typeof bytes==='string'&&bytes.length<=LIMIT,'city3-envelope-size');
 let x;try{x=JSON.parse(bytes);}catch{throw Error('city3-envelope-json');}
 need(exact(x,['kind','schema','meta','binding','sourceFence','recovery','state'])&&x.kind===KIND&&x.schema===3,'city3-envelope-shape');
 need(exact(x.recovery,['kind','bytes'])&&x.recovery.kind==='city2-selected'&&typeof x.recovery.bytes==='string','city3-recovery-shape');
 // A nested city3/unknown format can never be selected as its own recovery.
 const before=selected(x.recovery.bytes,topology);
 need(equal(x.meta,nextMeta(before.envelope.meta)),'city3-initial-meta');
 need(equal(x.binding,before.binding),'city3-binding-mismatch');
 need(equal(x.sourceFence,before.envelope.sourceFence),'city3-source-fence-mismatch');
 const source=checked(readCitySourceFence(before.envelope)).source;
 const verified=checked(verifyCityOwnerMigration(x.recovery.bytes,JSON.stringify(x.state),topology));
 need(equal(verified.layout,before.layout),'city3-native-inverse');
 return Object.freeze({ok:true,envelope:freeze(x),layout:verified.layout,source});
}
/** Strict initial-image reader; no fallback, normalization or adoption. A
 * structurally valid but different timeline is not storage authorization. */
export function parseCity3InitialEnvelope(bytes,topology){
 return guarded(()=>readInitial(bytes,topology));
}
export function prepareCity3InitialEnvelope(previous,topology){
 return guarded(()=>{
  const before=selected(previous,topology),meta=nextMeta(before.envelope.meta);
  const built=checked(prepareCityOwnerMigration(previous,topology));
  const envelope={kind:KIND,schema:3,meta,binding:before.binding,sourceFence:before.envelope.sourceFence,
   recovery:{kind:'city2-selected',bytes:previous},state:built.state};
  const bytes=JSON.stringify(envelope);
  const result=readInitial(bytes,topology);
  need(result.envelope.recovery.bytes===previous,'city3-recovery-bytes');
  return Object.freeze({ok:true,bytes,envelope:result.envelope,layout:result.layout,source:result.source});
 });
}
