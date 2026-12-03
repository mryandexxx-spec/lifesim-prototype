// WORLD-02 E4: disconnected evidence only. No imports by production.
// Trusted fixture harness and render/controller port are intentionally distinct
// from the public command execution port. This is not a same-realm sandbox.
import '../../src/household.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../../src/household.js';
import {createProfile} from '../../src/trait-catalog.js';
import {proposeCharacterCreation} from '../../src/character-library.js';
import {proposeResidentAdmission} from '../../src/a5-admission.mjs';
import {createPopulationDirectory} from '../../src/population-directory.js';
import {savedResidentActor,isIndependentIntegratedHousehold,currentResidenceId,snapshotIndependentHousehold} from '../../src/resident-registry.js';
import {residentIdsForSimulation} from '../../src/resident-activity-runtime.js';
import {openIndependentStorageSession} from '../../src/independent-migration-stage.js';
import {pendingActions,blockedActions,sanitizeQueueCommand,retryBlockedAction,removeQueuedAction,removeBlockedAction} from '../../src/action-queue.js';
import {socialCommandBlockedByWork} from '../../src/career-work.js';
import {createCityCatalog,resolveLegacyLot,getDistrict} from '../../src/city/catalog.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const bytes=x=>JSON.stringify(x);
const digest=x=>createHash('sha256').update(x).digest('hex');
const ok=r=>{assert.equal(r?.ok,true,r?.reason??'expected ok');return r;};
const seed=0x574f524c;
function seeded(fn){const original=Math.random;let state=seed,count=0;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;count++;return state/4294967296;};try{const result=fn();return {result,count};}finally{Math.random=original;}}
function fixture(n=2,{waiting=false}={}){
 let root=loadHousehold(copy(newHousehold('2026-11-21'))),ids=[];
 const templates=[['female','female_casualsuit02','Вера'],['male','male_worksuit01','Леон'],['female','female_casualsuit02','Ожидание']];
 for(let i=0;i<n-2+Number(waiting);i++){
  const [sex,outfitId,firstName]=templates[i];
  const p=ok(proposeCharacterCreation(root,{identity:{firstName,lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex,axes:[0,0,0],outfitId}},loadHousehold));
  root=p.root;
  if(i<n-2){root=ok(proposeResidentAdmission(root,p.id)).root;ids.push(p.id);}
 }
 setHouseholdAutonomy(root,false);
 root=loadHousehold(copy(root));
 return {root,ids,raw:bytes(root)};
}
function storage(raw){
 const map=new Map([['source',raw]]);let fault=null;
 return {map,inject(v){fault=v;},getItem(k){return map.get(k)??null;},setItem(k,v){
  assert.equal(k,'candidate');
  if(fault==='quota'){const e=Error('quota');e.name='QuotaExceededError';throw e;}
  map.set(k,v);
  if(fault==='after-write')throw Error('after write');
 }};
}
function bound(f){
 const s=storage(f.raw),session=openIndependentStorageSession(s,'source','candidate');
 assert.equal(session.status,'ready',session.reason);ok(session.write());
 assert.ok(isIndependentIntegratedHousehold(session.root));return {s,session};
}

const catalogBytes=readFileSync(new URL('../../tests/fixtures/world-02-b0.json',import.meta.url));
assert.equal(digest(catalogBytes),'dfcf7d7d49b0a35658b8a2e632f2d539aa1fb14ede71f653ccb012f66df539ce');
const DEFAULT_MAPPING=Object.freeze({sourceSchema:1,dwellingId:'dwelling_1',householdId:'house-explicit',lotId:'lot-z'});
const records=new WeakMap(),claimed=new WeakSet(),claimedRoots=new WeakSet(),claimedStorage=new WeakSet();
const opaque=()=>Object.freeze(Object.create(null));
const good=x=>Object.freeze({ok:true,...x});
const bad=reason=>Object.freeze({ok:false,reason});
const require=(x,msg)=>{if(!x)throw Error(msg);};
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const same=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
const rootOf=s=>s.session?s.session.root:s.root;
const snapshot=s=>s.session?bytes(snapshotIndependentHousehold(rootOf(s))):bytes(rootOf(s));
function describe(s){
 const root=rootOf(s),m=s.mapping,c=s.catalog;
 require(exact(m,['sourceSchema','dwellingId','householdId','lotId'])&&m.sourceSchema===1&&id(m.householdId),'invalid-mapping');
 const mapped=resolveLegacyLot(c,m.sourceSchema);
 require(mapped.ok&&mapped.lot.id===m.lotId&&mapped.lot.available&&getDistrict(c,mapped.lot.districtId)?.available,'unavailable-or-unmapped-lot');
 require(s.session?isIndependentIntegratedHousehold(root):root?.version===1&&root.otherSim?.version===1&&!Object.hasOwn(root,'kind'),'invalid-adopted-root');
 const d=createPopulationDirectory(root),local=residentIdsForSimulation(root);
 require(d.activeDwellingId===m.dwellingId&&currentResidenceId(root)===m.dwellingId,'dwelling-mismatch');
 require(local.length>=1&&local.length<=4&&same(local,d.getDwellingResidents(d.activeDwellingId)),'local-membership');
 const refs=local.map(who=>savedResidentActor(root,who));require(refs.every(Boolean)&&new Set(refs).size===local.length,'actor-alias');
 const people=d.list().map(p=>{
  const active=p.status==='resident';
  require(active||['unassigned','unhoused','deleted'].includes(p.status),'unsupported-remote-residence');
  return Object.freeze({id:p.id,status:active?'housed':p.status==='unassigned'?'waiting':p.status==='unhoused'?'archived':'deleted',
    familyId:p.familyId,householdId:active?m.householdId:null,dwellingId:active?m.dwellingId:null,presence:active?'unknown':null});
 });
 require(local.includes(root.selectedSim),'invalid-native-selection');
 const metadata=Object.freeze({mode:s.session?'branded-bound':'legacy-v1',catalogRevision:c.revision,householdId:m.householdId,dwellingId:m.dwellingId,lotId:m.lotId,
  nativeSelectedId:root.selectedSim,hudId:s.hudId,queueActorId:s.viewId,panelOpen:s.panelOpen,localIds:Object.freeze([...local]),people:Object.freeze(people)});
 return {metadata,refs,stamp:bytes([root.selectedSim,people.map(p=>[p.id,p.status,p.familyId,p.dwellingId])])};
}
function retire(s){s.generation++;s.pending.clear();}
function fence(s){s.locked=true;retire(s);s.session?.lock();return bad('unknown-outcome');}
function gate(s){
 if(s.locked)return bad('host-locked');
 if(s.session&&!s.session.verify()){fence(s);return bad('host-locked');}
 return good({});
}
function enter(s,fn){
 if(s.busy)return bad('reentrant');
 const g=gate(s);if(!g.ok)return g;
 s.busy=true;
 try{return fn();}catch{return fence(s);}finally{s.busy=false;}
}
function currentView(s){
 const d=describe(s);
 if(!d.metadata.localIds.includes(s.hudId)||s.panelOpen&&!d.metadata.localIds.includes(s.viewId)){
  retire(s);throw Error('invalid-view');
 }
 return d;
}
function clock(s){
 require(Number.isFinite(s.now)&&s.now>=s.lastNow,'clock-regressed');s.lastNow=s.now;return s.now;
}
function sweep(s){const now=clock(s);for(const [h,r] of s.pending)if(now>=r.expires)s.pending.delete(h);return now;}
function rowFor(root,actor,lane,seq){
 const rows=lane==='active'?pendingActions(root.actionQueues,actor):blockedActions(root.actionQueues,actor);
 return Array.isArray(rows)?rows.find(x=>x.seq===seq)??null:null;
}
function signature(root,actor,lane,row){
 if(!row||!Number.isSafeInteger(row.seq)||row.seq<1)return null;
 const command=sanitizeQueueCommand(actor,row,Object.keys(root.actionQueues.byResident));
 if(!command)return null;
 // Only exact native canonical row shapes: no injected extra fields or values.
 const expected={seq:row.seq,...command};
 if(lane==='blocked'){
  if(typeof row.blockedReason!=='string'||!Number.isFinite(row.blockedAt))return null;
  Object.assign(expected,{blockedReason:row.blockedReason,blockedAt:row.blockedAt});
 }
 const order=x=>Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]]));
 return bytes(order(row))===bytes(order(expected))?bytes(order(expected)):null;
}
function write(s){
 if(!s.session)return good({outcome:'logical-only'});
 const r=s.session.write(rootOf(s));
 if(!r.ok)return fence(s);
 return good({outcome:'native-confirmed'});
}
// Actual fixture factory: raw roots and sessions never enter the public
// adoption API. A separately branded opaque ticket owns this native fixture.
export function prepareFixture({mode='v1',n=4,waiting=false,closedDistrict=false,mapping=DEFAULT_MAPPING}={}){
 try{
  require(['v1','bound'].includes(mode)&&[2,3,4].includes(n)&&typeof waiting==='boolean'&&typeof closedDistrict==='boolean','invalid-fixture');
  require(mode!=='bound'||n===4&&!waiting,'unsupported-bound-fixture');
  const f=seeded(()=>fixture(n,{waiting})).result;
  const raw=JSON.parse(catalogBytes);
  if(closedDistrict)raw.districts.find(d=>d.id==='d-z').available=false;
  const catalog=ok(createCityCatalog(raw)).catalog;
  let session=null,store=null,root=f.root;
  if(mode==='bound'){
   const b=bound(f);store=b.s;session=b.session;
   ok(session.residence({type:'move-out',id:'alex',confirmed:true}));
   ok(session.residence({type:'move-out',id:'mira',confirmed:true}));
   assert.deepEqual(residentIdsForSimulation(session.root),f.ids);
   root=session.root;
  }else root=loadHousehold(JSON.parse(f.raw));
  const ticket=opaque();
  const s={root,session,store,catalog,mapping:Object.freeze({...mapping}),source:f.raw,ids:f.ids,mode,now:0,lastNow:-Infinity,
   generation:1,pending:new Map(),busy:false,locked:false,hudId:root.selectedSim,viewId:root.selectedSim,panelOpen:true};
  records.set(ticket,s);
  return good({ticket,sourceHash:digest(f.raw),sourceBytes:Buffer.byteLength(f.raw)});
 }catch(e){return bad(e.message);}
}
export function adoptFixture(ticket){
 const s=records.get(ticket);
 if(!s)return bad('untrusted-adoption');
 if(claimed.has(ticket)||claimedRoots.has(rootOf(s))||s.store&&claimedStorage.has(s.store))return bad('duplicate-authority');
 try{
  currentView(s);
  require(!s.session||s.session.status==='ready'&&s.session.verify(),'invalid-native-session');
  claimed.add(ticket);claimedRoots.add(rootOf(s));if(s.store)claimedStorage.add(s.store);
  const commandPort=Object.freeze({execute(handle){
   return enter(s,()=>{
    sweep(s);const p=s.pending.get(handle);if(!p)return bad('invalid-or-retired-handle');
    s.pending.delete(handle);
    const root=rootOf(s),view=currentView(s);
    if(p.generation!==s.generation||!s.panelOpen||s.viewId!==p.actor||root!==p.root||root.actionQueues!==p.queues||
       view.stamp!==p.stamp||view.refs.length!==p.refs.length||view.refs.some((x,i)=>x!==p.refs[i]))return bad('stale-authority');
    const row=rowFor(root,p.actor,p.lane,p.seq);
    if(row!==p.row||signature(root,p.actor,p.lane,row)!==p.signature)return bad('stale-entry');
    if(p.kind==='retry'&&socialCommandBlockedByWork(root,p.actor,row))return bad('work-blocked');
    // fixed synchronous handlers only; no injected callback or promise
    const effect=p.kind==='retry'?retryBlockedAction(root.actionQueues,p.actor,p.seq,root.minutes):
      p.lane==='active'?removeQueuedAction(root.actionQueues,p.actor,p.seq):removeBlockedAction(root.actionQueues,p.actor,p.seq);
    if(!effect)return bad('rejected-before-effects');
    retire(s);return write(s);
   });
  }});
  // Only trusted fixture renderer/controller receives this port. UI callback
  // receives commandPort and opaque handle, never a renderer or a seq reissuer.
  const renderer=Object.freeze({
   read(){return enter(s,()=>good({view:currentView(s).metadata}));},
   view(hud,actor,open=true){return enter(s,()=>{
    const d=describe(s).metadata;if(!d.localIds.includes(hud)||!d.localIds.includes(actor)||typeof open!=='boolean')return bad('foreign-view');
    retire(s);s.hudId=hud;s.viewId=actor;s.panelOpen=open;return good({});
   });},
   display(kind,lane,seq){return enter(s,()=>{
    const now=sweep(s),root=rootOf(s),d=currentView(s);
    if(!s.panelOpen||!['remove','retry'].includes(kind)||!['active','blocked'].includes(lane)||kind==='retry'&&lane!=='blocked')return bad('invalid-display');
    const actor=s.viewId,row=rowFor(root,actor,lane,seq),sig=signature(root,actor,lane,row);
    if(!sig)return bad('missing-or-invalid-entry');
    if(s.pending.size>=64)return bad('capacity');
    const handle=opaque();
    s.pending.set(handle,{generation:s.generation,root,queues:root.actionQueues,refs:d.refs,stamp:d.stamp,actor,lane,seq,kind,row,signature:sig,expires:now+30000});
    return good({handle});
   });}
  });
  return good({commandPort,renderer});
 }catch(e){return bad(e.message);}
}
// Test-only capabilities, not production APIs. Deliberate bypass controls
// prove why real lifecycle coverage is necessary. No exposed raw root via the
// command/renderer port. Tracked external transition invalidates BEFORE effect.
export function fixtureHarness(ticket){
 const s=records.get(ticket);if(!s||!claimed.has(ticket))return bad('untrusted-harness');
 return good({test:Object.freeze({
  root:()=>rootOf(s),snapshot:()=>snapshot(s),source:()=>s.store?.map.get('source')??s.source,durable:()=>s.store?.map.get('candidate')??null,
  state:()=>Object.freeze({locked:s.locked,nativeVerified:s.session?.verify()??null,pending:s.pending.size,generation:s.generation}),
  time(ms){if(!Number.isFinite(ms)||ms<s.now)throw Error('test-clock');s.now=ms;},
  inject(fault){require(s.store,'no-storage');s.store.inject(fault);},
  transition(fn){return enter(s,()=>{retire(s);fn(rootOf(s));return good({});});},
  reload(){return enter(s,()=>{
   retire(s);
   if(s.session){const reopened=openIndependentStorageSession(s.store,'source','candidate');if(reopened.status!=='ready')return fence(s);s.session=reopened;}
   else s.root=loadHousehold(JSON.parse(bytes(s.root)));
   const r=rootOf(s);claimedRoots.add(r);s.hudId=r.selectedSim;s.viewId=r.selectedSim;s.panelOpen=true;
   return good({});
  });},
  readmit(who){return enter(s,()=>{
   retire(s);require(s.session,'no-session');
   const r=s.session.residence({type:'readmit',id:who});
   if(!r.ok)return fence(s);
   const root=rootOf(s);claimedRoots.add(root);s.hudId=root.selectedSim;s.viewId=root.selectedSim;return good({});
  });},
  autosave(){return enter(s,()=>write(s));},
  reopenSnapshot(){require(s.store,'no-storage');const r=openIndependentStorageSession(s.store,'source','candidate');require(r.status==='ready',r.reason);return bytes(snapshotIndependentHousehold(r.root));}
 })});
}
