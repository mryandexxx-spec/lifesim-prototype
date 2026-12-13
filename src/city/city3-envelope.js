/**
 * WORLD-04 B2a: first city3 durable image, NOT a general city3 session.
 * The selected city2 predecessor is immutable recovery material; it is never
 * a second writable household. The installed game still refuses schema3.
 * Only the separate guarded migration factory may authorize storage writes.
 */
import {parseCityEnvelope,readCitySourceFence} from './persisted-state.js';
import {projectCity3MixedStep,projectCity3OrdinarySocialStep,projectCity3OrdinarySocialDayRollover,projectCity3OrdinarySocialCommand,projectCity3CompactDraftJoin,prepareCityOwnerMigration,verifyCityOwnerMigration,restoreCityOwnerState,projectCity3DraftResidence,projectCity3CompactCareStep,projectCity3CareerStep,projectCity3CareerDayRollover,projectCity3CompactCareDayRolloverStep,beginCity3CompactCareSequence,CITY3_CARE_BATCH_STEPS} from './city3-owner-state.js';
import {catalogSnapshot} from './catalog.js';
import {ownedEffectKey} from './effect-address.js';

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

/** Current images have an explicit phase and a complete trusted catalog pin.
 * A cold reader proves closed structure, NOT historical write authorization.
 * A subsequent save session must prove its actual predecessor and command
 * authority before using this pure continuation encoder. */
const CURRENT_KEYS=['kind','schema','phase','meta','binding','sourceFence','recovery','currentCatalog','state'];
const sortedKeys=o=>Object.keys(o).sort();
function same(a,b,reason){need(equal(a,b),reason);}
function decode(bytes){
 need(typeof bytes==='string'&&bytes.length<=LIMIT,'city3-envelope-size');
 try{return JSON.parse(bytes);}catch{throw Error('city3-envelope-json');}
}
function trustedCatalog(catalog){return checked(catalogSnapshot(catalog)).value;}
function effects(state){
 const result=new Map();
 for(const h of Object.values(state.households)){
  const d=h.domains??h;
  for(const [domain,rows] of [['finance',d.financialHistory?.entries],['delivery.home',d.homeMarket?.orders],
    ['delivery.ready',d.kitchen?.deliveries],['delivery.pantry',d.kitchen?.pantryDeliveries]]){
   for(const row of rows??[]){
    need(row.address?.domain===domain,'city3-effect-domain');
    const key=ownedEffectKey(row.address);
    need(!result.has(key),'city3-effect-duplicate');result.set(key,row);
   }
  }
 }
 return result;
}
function legacyFloor(origin,current){
 const initial=effects(origin);
 for(const [key,row] of effects(current))if(row.nativeTag==='legacy-intake')
  same(row,initial.get(key),'city3-legacy-effect-outside-selected');
}
function continuedEffects(previous,current){
 const prior=effects(previous);
 for(const [key,row] of effects(current)){
  if(prior.has(key))same(row,prior.get(key),'city3-retained-effect-changed');
  else need(row.nativeTag==='present','city3-legacy-effect-resurrected');
 }
}
function counter(before,after){
 if(before!==undefined)need(Number.isSafeInteger(before)&&Number.isSafeInteger(after)&&after>=before,'city3-watermark-regressed');
}
function counters(before,after){
 for(const [key,value] of Object.entries(before??{}))counter(value,after?.[key]);
}
function globalFloors(before,after){
 need(Number.isFinite(before.clock.minutes)&&Number.isFinite(after.clock.minutes)&&after.clock.minutes>=before.clock.minutes,'city3-clock-regressed');
 counter(before.registry.nextResidentSerial,after.registry.nextResidentSerial);
 counters(before.registry.allocators,after.registry.allocators);
 counter(before.systems.socialGraph.nextSeq,after.systems.socialGraph.nextSeq);
}
function localFloors(before,after){
 counter(before.projection.nextResidentSerial,after.projection.nextResidentSerial);
 counters(before.projection.allocators,after.projection.allocators);
 counter(before.projection.graph.nextSeq,after.projection.graph.nextSeq);
 counter(before.systems.actionQueues?.nextSeq,after.systems.actionQueues?.nextSeq);
 for(const [domain,field] of [['shop','nextId'],['financialHistory','nextId'],['calendar','eventSeq'],['familyPlans','nextId'],['familyPlans','nextMealSeq']])
  counter(before.domains[domain]?.[field],after.domains[domain]?.[field]);
}
function fixedContinuation(before,after){
 same(sortedKeys(before.households),sortedKeys(after.households),'city3-owner-set-changed');
 same(before.dwellings,after.dwellings,'city3-dwelling-owner-changed');
 same(sortedKeys(before.lots),sortedKeys(after.lots),'city3-lot-set-changed');
 same(before.control,after.control,'city3-controlled-owner-changed');
 same(before.catalog,after.catalog,'city3-current-catalog-changed');
 for(const key of ['identityHistoryOwner','referenceOwner','linksByResident','kinship','characterLibrary','deletedCharacters','dormantKinship'])
  same(before.registry[key],after.registry[key],'city3-identity-transition-required');
 same(sortedKeys(before.people),sortedKeys(after.people),'city3-identity-transition-required');
 for(const [id,p] of Object.entries(before.people)){
  const next=after.people[id];
  same(p.identity,next.identity,'city3-identity-transition-required');
  same(p.visual,next.visual,'city3-identity-transition-required');
  same(p.clock.kind,next.clock.kind,'city3-residence-transition-required');
  if(p.clock.kind==='frozen'){
   same(p,next,'city3-inactive-person-changed');
   for(const table of new Set([...Object.keys(before.personRows),...Object.keys(after.personRows)]))
    same(before.personRows[table]?.[id],after.personRows[table]?.[id],'city3-inactive-row-changed');
  }
 }
 globalFloors(before,after);
 for(const hid of Object.keys(before.households)){
  const a=before.households[hid],b=after.households[hid];
  same(a.nativeSchema,b.nativeSchema,'city3-native-schema-changed');
  same(a.nativePersonOrder,b.nativePersonOrder,'city3-native-person-order-changed');
  localFloors(a,b);
 }
 continuedEffects(before,after);
}
function readCurrent(x,topology,catalog){
 need(exact(x,CURRENT_KEYS)&&x.kind===KIND&&x.schema===3&&x.phase==='current','city3-current-envelope-shape');
 need(exact(x.recovery,['kind','bytes'])&&x.recovery.kind==='city2-selected'&&typeof x.recovery.bytes==='string','city3-recovery-shape');
 const before=selected(x.recovery.bytes,topology),meta=before.envelope.meta;
 need(exact(x.meta,['lineageId','epoch','generation'])&&x.meta.lineageId===meta.lineageId&&x.meta.epoch===meta.epoch&&
   Number.isSafeInteger(x.meta.generation)&&x.meta.generation>=meta.generation+2&&x.meta.generation<=GENERATION_LIMIT,'city3-current-meta');
 same(x.binding,before.binding,'city3-binding-mismatch');
 same(x.sourceFence,before.envelope.sourceFence,'city3-source-fence-mismatch');
 same(x.currentCatalog,trustedCatalog(catalog),'city3-current-catalog-mismatch');
 const source=checked(readCitySourceFence(before.envelope)).source;
 const validated=checked(restoreCityOwnerState(x.recovery.bytes,JSON.stringify(x.state),topology,catalog));
 const initial=checked(prepareCityOwnerMigration(x.recovery.bytes,topology)).state;
 globalFloors(initial,validated.state);
 localFloors(initial.households[initial.control.householdId],validated.state.households[initial.control.householdId]);
 legacyFloor(initial,validated.state);
 return Object.freeze({ok:true,phase:'current',envelope:freeze(x),layouts:validated.layouts,source});
}
function readAny(bytes,topology,catalog){
 const x=decode(bytes);
 if(own(x,'phase'))return readCurrent(x,topology,catalog);
 // An initial image cannot implicitly admit a different catalog.
 same(trustedCatalog(catalog),trustedCatalog(topology.catalog),'city3-initial-catalog-mismatch');
 const initial=readInitial(bytes,topology);
 return Object.freeze({...initial,phase:'initial',layouts:freeze({[topology.mapping.householdId]:initial.layout})});
}
export function parseCity3Envelope(bytes,topology,catalog=topology?.catalog){
 return guarded(()=>readAny(bytes,topology,catalog));
}
/** Fixed-owner continuation only. This is a pure envelope factory, not
 * permission to write arbitrary structurally valid state to localStorage.
 * Real owner admission, lifecycle transfers, catalog upgrades and scheduler
 * command proof are distinct gates. Immutable recovery never chains City3. */
export function prepareCity3CurrentEnvelope(previousBytes,candidateStateBytes,topology,catalog=topology?.catalog){
 return guarded(()=>{
  const previous=readAny(previousBytes,topology,catalog),old=previous.envelope;
  const candidate=checked(restoreCityOwnerState(old.recovery.bytes,candidateStateBytes,topology,catalog));
  return encodeCheckedCurrentContinuation(previousBytes,previous,candidate,topology,catalog);
 });
}

// Private seam: only fully checked inputs from this module's ingress or
// the finite checked owner sequence. The encoded result always goes through
// the complete cold inverse; no caller can supply a prevalidated flag.
function encodeCheckedCurrentContinuation(previousBytes,previous,candidate,topology,catalog){
  const old=previous.envelope;
  fixedContinuation(old.state,candidate.state);
  if(equal(old.state,candidate.state))
   return Object.freeze({ok:true,changed:false,bytes:previousBytes,parsed:previous});
  const envelope={kind:KIND,schema:3,phase:'current',meta:nextMeta(old.meta),binding:old.binding,
   sourceFence:old.sourceFence,recovery:old.recovery,currentCatalog:trustedCatalog(catalog),state:candidate.state};
  const bytes=JSON.stringify(envelope);
  need(bytes.length<=LIMIT,'city3-envelope-size');
  const parsed=readCurrent(decode(bytes),topology,catalog);
  same(parsed.layouts,candidate.layouts,'city3-current-native-inverse');
  need(parsed.envelope.recovery.bytes===old.recovery.bytes,'city3-recovery-bytes');
  return Object.freeze({ok:true,changed:true,bytes,parsed});
}

/** Explicit qualification-only first admission to an empty compact parcel.
 * Candidate is derived from the exact selected predecessor and typed command,
 * never supplied by a caller as arbitrary changed identity/state bytes.
 */
export function prepareCity3DraftResidenceEnvelope(previousBytes,command,topology,catalog=topology?.catalog){
 return guarded(()=>{
  const previous=readAny(previousBytes,topology,catalog),old=previous.envelope;
  const built=checked(projectCity3DraftResidence(old.recovery.bytes,JSON.stringify(old.state),topology,command,catalog));
  return encodeCity3ResidenceTransition(previous,built,topology,catalog);
 });
}
export function prepareCity3CompactDraftJoinEnvelope(previousBytes,command,topology,catalog=topology?.catalog){
 return guarded(()=>{
  const previous=readAny(previousBytes,topology,catalog),old=previous.envelope;
  const built=checked(projectCity3CompactDraftJoin(old.recovery.bytes,JSON.stringify(old.state),topology,command,catalog));
  return encodeCity3ResidenceTransition(previous,built,topology,catalog);
 });
}
function encodeCity3ResidenceTransition(previous,built,topology,catalog){
 const old=previous.envelope;
  globalFloors(old.state,built.state);
  for(const hid of Object.keys(old.state.households))localFloors(old.state.households[hid],built.state.households[hid]);
  continuedEffects(old.state,built.state);
  const envelope={kind:KIND,schema:3,phase:'current',meta:nextMeta(old.meta),binding:old.binding,
   sourceFence:old.sourceFence,recovery:old.recovery,currentCatalog:trustedCatalog(catalog),state:built.state};
  const bytes=JSON.stringify(envelope);
  need(bytes.length<=LIMIT,'city3-envelope-size');
  const parsed=readCurrent(decode(bytes),topology,catalog);
  same(parsed.layouts,built.layouts,'city3-residence-native-inverse');
  need(parsed.envelope.recovery.bytes===old.recovery.bytes,'city3-recovery-bytes');
  return Object.freeze({ok:true,changed:true,bytes,parsed,summary:built.summary});
 }

/** B2c.9 qualification-only all-owner continuation. The predecessor is the
 * sole input to execution. No arbitrary candidate layout or elapsed-time
 * override; no physical write, installed scheduler or session authority.
 */
export function prepareCity3CompactCareStep(previousBytes,topology,catalog=topology?.catalog){
 return guarded(()=>{
  const previous=readAny(previousBytes,topology,catalog),old=previous.envelope;
  if(old.state.clock.paused)return Object.freeze({ok:true,changed:false,bytes:previousBytes,parsed:previous,
   summary:Object.freeze({qualificationOnly:true,steps:0})});
  const built=checked(projectCity3CompactCareStep(old.recovery.bytes,JSON.stringify(old.state),topology,catalog));
  const next=checked(prepareCity3CurrentEnvelope(previousBytes,built.bytes,topology,catalog));
  need(next.changed,'city3-care-step-unchanged');
  same(next.parsed.layouts,built.layouts,'city3-care-step-native-inverse');
  need(next.parsed.envelope.recovery.bytes===old.recovery.bytes,'city3-recovery-bytes');
  return Object.freeze({...next,summary:built.summary});
 });
}

/** B2c.20: separately requested exact midnight transition. No paused
 * no-op, same-day fallback, batch crossing, arbitrary elapsed time or
 * storage authority. The native projector proves the single rollover.
 */
export function prepareCity3CompactCareDayRolloverStep(previousBytes,topology,catalog=topology?.catalog){
 return guarded(()=>{
  const previous=readAny(previousBytes,topology,catalog),old=previous.envelope;
  const built=checked(projectCity3CompactCareDayRolloverStep(old.recovery.bytes,JSON.stringify(old.state),topology,catalog));
  need(built.summary.steps===1&&built.state.clock.minutes===old.state.clock.minutes+.3&&
   Math.floor(built.state.clock.minutes/1440)===Math.floor(old.state.clock.minutes/1440)+1,'city3-care-step-scope');
  const next=encodeCheckedCurrentContinuation(previousBytes,previous,built,topology,catalog);
  need(next.changed,'city3-care-step-unchanged');
  same(next.parsed.layouts,built.layouts,'city3-care-step-native-inverse');
  need(next.parsed.envelope.recovery.bytes===old.recovery.bytes,'city3-recovery-bytes');
  return Object.freeze({...next,summary:built.summary});
 });
}


/** B2c.11: fixed, small qualification batch, not a coarse tick. Every
 * intermediate state passes the existing exact projector and continuation
 * guards; only the outer durable image is encoded once. Failure at ANY
 * intermediate step discards the entire detached proposal. No timer, caller
 * duration, or new write authority. One generation denotes one transaction.
 */
export {CITY3_CARE_BATCH_STEPS};
export function prepareCity3CompactCareBatch(previousBytes,topology,catalog=topology?.catalog){
 return guarded(()=>{
  const previous=readAny(previousBytes,topology,catalog),old=previous.envelope;
  if(old.state.clock.paused)return Object.freeze({ok:true,changed:false,bytes:previousBytes,parsed:previous,
   summary:Object.freeze({qualificationOnly:true,steps:0})});
  const sequence=checked(beginCity3CompactCareSequence(old.recovery.bytes,JSON.stringify(old.state),topology,catalog));
  let state=old.state,built=null;
  const counts={};
  try{
   for(let i=0;i<CITY3_CARE_BATCH_STEPS;i++){
    built=checked(sequence.next());
    fixedContinuation(state,built.state);
    need(built.summary.steps===1&&built.state.clock.minutes===state.clock.minutes+.3,'city3-care-batch-step');
    for(const [hid,count] of Object.entries(built.summary.eventCounts))counts[hid]=(counts[hid]??0)+count;
    state=built.state;
   }
  }finally{sequence.close();}
  const next=encodeCheckedCurrentContinuation(previousBytes,previous,built,topology,catalog);
  need(next.changed,'city3-care-batch-unchanged');
  same(next.parsed.layouts,built.layouts,'city3-care-batch-native-inverse');
  need(next.parsed.envelope.recovery.bytes===old.recovery.bytes,'city3-recovery-bytes');
  return Object.freeze({...next,summary:freeze({qualificationOnly:true,steps:CITY3_CARE_BATCH_STEPS,
   owners:Object.keys(state.households).length,minutes:state.clock.minutes-old.state.clock.minutes,eventCounts:counts})});
 });
}


export function prepareCity3CareerStep(previousBytes,topology,catalog=topology?.catalog){
 return prepareCity3CareerStepImpl(previousBytes,topology,catalog,false);
}
export function prepareCity3CareerDayRollover(previousBytes,topology,catalog=topology?.catalog){
 return prepareCity3CareerStepImpl(previousBytes,topology,catalog,true);
}
function prepareCity3CareerStepImpl(previousBytes,topology,catalog,rollover){
 return guarded(()=>{
  const previous=readAny(previousBytes,topology,catalog),old=previous.envelope;
  const built=checked((rollover?projectCity3CareerDayRollover:projectCity3CareerStep)(old.recovery.bytes,JSON.stringify(old.state),topology,catalog));
  const next=encodeCheckedCurrentContinuation(previousBytes,previous,built,topology,catalog);
  need(next.changed,'city3-career-step-unchanged');
  same(next.parsed.layouts,built.layouts,'city3-career-step-native-inverse');
  return Object.freeze({...next,summary:built.summary});
 });
}

export function prepareCity3SocialEnqueue(bytes,command,topology,catalog=topology?.catalog){
 return prepareSocialContinuation(bytes,topology,catalog,'enqueue',command);
}
export function prepareCity3SocialCancel(bytes,command,topology,catalog=topology?.catalog){
 return prepareSocialContinuation(bytes,topology,catalog,'cancel',command);
}
export function prepareCity3MixedStep(bytes,topology,catalog=topology?.catalog){
 return prepareSocialContinuation(bytes,topology,catalog,'mixed');
}
export function prepareCity3SocialStep(bytes,topology,catalog=topology?.catalog){
 return prepareSocialContinuation(bytes,topology,catalog,'step');
}
export function prepareCity3SocialDayRollover(bytes,topology,catalog=topology?.catalog){
 return prepareSocialContinuation(bytes,topology,catalog,'rollover');
}
function prepareSocialContinuation(bytes,topology,catalog,kind,command){
 return guarded(()=>{
  const previous=readAny(bytes,topology,catalog),old=previous.envelope,stateBytes=JSON.stringify(old.state);
  const step=kind==='mixed'?projectCity3MixedStep:kind==='rollover'?projectCity3OrdinarySocialDayRollover:kind==='step'?projectCity3OrdinarySocialStep:null;
  const built=step?step(old.recovery.bytes,stateBytes,topology,catalog):
   projectCity3OrdinarySocialCommand(old.recovery.bytes,stateBytes,topology,kind,command,catalog);
  if(!built.ok)return built;
  if(step&&old.state.clock.paused){
   need(built.summary.steps===0&&built.bytes===stateBytes,'city3-social-paused-inverse');
   same(built.layouts,previous.layouts,'city3-social-paused-inverse');
   return Object.freeze({ok:true,changed:false,bytes,parsed:previous,summary:built.summary});
  }
  const next=encodeCheckedCurrentContinuation(bytes,previous,built,topology,catalog);
  need(next.changed,'city3-social-unchanged');
  if(kind==='mixed'){
   need(built.summary.steps===1&&next.parsed.envelope.state.clock.minutes===old.state.clock.minutes+.3,'city3-mixed-step-scope');
   same(next.parsed.layouts,built.layouts,'city3-mixed-native-inverse');
  }
  if(kind==='rollover'){
   const before=old.state.clock.minutes,after=next.parsed.envelope.state.clock.minutes;
   need(built.summary.steps===1&&after===before+.3&&Math.floor(before/1440)+1===Math.floor(after/1440),'city3-social-step-scope');
   same(next.parsed.layouts,built.layouts,'city3-social-native-output-inverse');
  }
  return Object.freeze({...next,summary:built.summary});
 });
}
