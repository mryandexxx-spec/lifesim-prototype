import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {SAVE_KEY} from '../src/simulation.js';
import {newHousehold,loadHousehold,setHouseholdAutonomy,selectResident} from '../src/household.js';
import {readV1Save,writeV1Save} from '../src/qsk-09-save-safety.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {LAB_STORAGE_KEYS,LAB_SAVE_LOCK,physicalLabKey,createLabStorage,isLabSaveStorageEvent} from '../experiments/gfx-09/storage.mjs';

const BOUND_KEY=SAVE_KEY+'.population-v1';
const clone=value=>JSON.parse(JSON.stringify(value));
const ready=result=>{assert.equal(result?.ok,true,result?.reason);return result;};
function household(){
 const root=loadHousehold(clone(newHousehold('2026-11-21')));
 setHouseholdAutonomy(root,false);return root;
}
function setup(){
 const owner=new Map(Object.keys(LAB_STORAGE_KEYS).map((key,i)=>[key,'owner-'+i]));
 owner.set(SAVE_KEY,JSON.stringify(household()));
 owner.set(BOUND_KEY,'owner-bound-bytes-never-read-by-lab');
 const map=new Map(owner),calls=[];
 const native={
  getItem(key){assert.ok(!owner.has(key),'laboratory must not read owner key '+key);calls.push(['get',key]);return map.get(key)??null;},
  setItem(key,value){assert.ok(!owner.has(key),'laboratory must not write owner key '+key);calls.push(['set',key]);map.set(key,String(value));},
  removeItem(key){assert.ok(!owner.has(key),'laboratory must not remove owner key '+key);calls.push(['remove',key]);map.delete(key);}
 };
 const storage=createLabStorage(native);
 const assertOwner=()=>{for(const [key,value] of owner)assert.equal(map.get(key),value,key);};
 return {owner,map,calls,native,storage,assertOwner};
}

test('GFX09 storage: fixed capability never reads or writes production keys, including preferences',()=>{
 const f=setup();assert.deepEqual(f.calls,[],'creating scope does not access storage');
 assert.equal(Object.keys(LAB_STORAGE_KEYS).length,7);
 assert.equal(new Set(Object.values(LAB_STORAGE_KEYS)).size,7);
 assert.ok(!Object.keys(LAB_STORAGE_KEYS).includes(LAB_SAVE_LOCK));
 assert.notEqual(LAB_SAVE_LOCK,'lifesim:'+BOUND_KEY);
 for(const [logical,physical] of Object.entries(LAB_STORAGE_KEYS)){
  assert.notEqual(logical,physical);assert.equal(f.storage.getItem(logical),null);
  f.storage.setItem(logical,'lab-value');assert.equal(f.map.get(physical),'lab-value');
  assert.equal(f.storage.getItem(logical),'lab-value');
  f.storage.removeItem(logical);assert.equal(f.map.has(physical),false);
 }
 assert.equal(Object.isFrozen(f.storage),true);
 assert.equal('clear' in f.storage,false);assert.equal('key' in f.storage,false);assert.equal('length' in f.storage,false);
 for(const key of ['__proto__','constructor','lifesim.room01.v1.typo',physicalLabKey(SAVE_KEY),'',null,7,{}]){
  const before=f.calls.length;
  assert.throws(()=>physicalLabKey(key),/Unsupported laboratory storage key/);
  assert.throws(()=>f.storage.getItem(key),/Unsupported laboratory storage key/);
  assert.throws(()=>f.storage.setItem(key,'bad'),/Unsupported laboratory storage key/);
  assert.throws(()=>f.storage.removeItem(key),/Unsupported laboratory storage key/);
  assert.equal(f.calls.length,before,'unknown capability fails before native access');
 }
 f.assertOwner();
});

test('GFX09 storage: native V1 writer and restart use separate exact bytes with no owner import',()=>{
 const f=setup(),root=household();root.shop.credits=137;root.minutes=2761;
 assert.deepEqual(readV1Save(f.storage,SAVE_KEY),{status:'missing',value:null});
 assert.equal(f.map.has(physicalLabKey(SAVE_KEY)),false,'reading empty scope does not seed it');
 ready(writeV1Save(f.storage,SAVE_KEY,root));
 const bytes=f.map.get(physicalLabKey(SAVE_KEY));assert.equal(bytes,JSON.stringify(root));
 const restarted=createLabStorage(f.native),read=readV1Save(restarted,SAVE_KEY);
 assert.equal(read.status,'valid');assert.equal(read.value.shop.credits,137);assert.equal(read.value.minutes,2761);
 assert.equal(f.map.get(physicalLabKey(SAVE_KEY)),bytes,'restart does not rewrite');
 f.assertOwner();
});

test('GFX09 storage: malformed lab data locks without adopting valid owner data or repairing bytes',()=>{
 for(const bytes of ['{broken',JSON.stringify({version:99}),JSON.stringify({version:1})]){
  const f=setup();f.map.set(physicalLabKey(SAVE_KEY),bytes);
  assert.equal(readV1Save(f.storage,SAVE_KEY).status,'locked');
  assert.equal(f.map.get(physicalLabKey(SAVE_KEY)),bytes);
  assert.equal(f.calls.some(([op])=>op!=='get'),false);f.assertOwner();
 }
 for(const root of [null,'{broken']){
  const f=setup();if(root!==null)f.map.set(physicalLabKey(SAVE_KEY),root);
  f.map.set(physicalLabKey(BOUND_KEY),'orphan-or-damaged-lab-bound');
  const session=openIndependentStorageSession(f.storage,SAVE_KEY,BOUND_KEY);
  assert.equal(session.status,'locked');
  assert.equal(f.map.get(physicalLabKey(BOUND_KEY)),'orphan-or-damaged-lab-bound');
  assert.equal(f.calls.some(([op])=>op!=='get'),false);f.assertOwner();
 }
});

test('GFX09 storage: scoped native V1 write preserves quota, no-op and denied readback outcomes',()=>{
 for(const fault of ['quota','noop','readback-denied']){
  const f=setup(),before=JSON.stringify(household()),next=household();next.shop.credits=91;
  f.map.set(physicalLabKey(SAVE_KEY),before);
  const get=f.native.getItem,set=f.native.setItem;let attempted=false,writes=0;
  f.native.setItem=function(key,value){
   writes++;attempted=true;
   if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
   if(fault==='noop')return;
   return set.call(this,key,value);
  };
  f.native.getItem=function(key){if(attempted&&fault==='readback-denied')throw Error('denied');return get.call(this,key);};
  assert.deepEqual(writeV1Save(f.storage,SAVE_KEY,next),{ok:false,reason:fault==='quota'?'quota':'uncertain-write'},fault);
  assert.equal(writes,1,'no scope retry or rollback');
  assert.equal(f.map.get(physicalLabKey(SAVE_KEY)),fault==='readback-denied'?JSON.stringify(next):before);
  f.assertOwner();
 }
});

test('GFX09 storage: native bound activation, reload and stale-owner fences stay in lab scope',()=>{
 const f=setup();ready(writeV1Save(f.storage,SAVE_KEY,household()));
 const source=f.map.get(physicalLabKey(SAVE_KEY));
 const session=openIndependentStorageSession(f.storage,SAVE_KEY,BOUND_KEY,{allowPortableBackup:true});
 assert.equal(session.status,'ready',session.reason);assert.equal(session.initial,true);
 ready(session.write());selectResident(session.root,'mira');ready(session.write());
 const bound=f.map.get(physicalLabKey(BOUND_KEY));assert.ok(bound.length>0);
 const reload=openIndependentStorageSession(createLabStorage(f.native),SAVE_KEY,BOUND_KEY,{allowPortableBackup:true});
 assert.equal(reload.status,'ready',reload.reason);assert.equal(reload.initial,false);
 assert.equal(reload.root.selectedSim,'mira');assert.equal(f.map.get(physicalLabKey(SAVE_KEY)),source);
 assert.equal(f.map.get(physicalLabKey(BOUND_KEY)),bound);f.assertOwner();
 // Concurrent ordinary-game writes cannot invalidate this independent lineage.
 f.map.set(SAVE_KEY,'new-owner-revision');assert.equal(reload.verify(),true);
 // A conflicting write inside the lab does invalidate the existing authority.
 f.map.set(physicalLabKey(SAVE_KEY),source+' ');assert.equal(reload.verify(),false);
 const calls=f.calls.length;assert.equal(reload.write().ok,false);
 assert.equal(f.calls.slice(calls).some(([op])=>op==='set'),false);
 assert.equal(f.map.get(physicalLabKey(BOUND_KEY)),bound);
 assert.equal(f.map.get(SAVE_KEY),'new-owner-revision');
});

test('GFX09 storage: scoped bound ambiguity retains the existing no-retry fence',()=>{
 const f=setup();ready(writeV1Save(f.storage,SAVE_KEY,household()));
 const s=openIndependentStorageSession(f.storage,SAVE_KEY,BOUND_KEY);assert.equal(s.status,'ready',s.reason);
 let writes=0;f.native.setItem=()=>{writes++;};
 assert.equal(s.write().reason,'uncertain-write');assert.equal(s.locked,true);assert.equal(s.uncertain,true);
 assert.equal(s.write().ok,false);assert.equal(writes,1);assert.equal(f.map.has(physicalLabKey(BOUND_KEY)),false);
 f.assertOwner();
});

test('GFX09 storage: only physical lab-save events or native clear reverify its lineage',()=>{
 const f=setup(),foreign={};
 for(const logical of [SAVE_KEY,BOUND_KEY,SAVE_KEY+'.mob-r4-qa']){
  assert.equal(isLabSaveStorageEvent({key:logical,storageArea:f.native},f.native),false,'owner event');
  assert.equal(isLabSaveStorageEvent({key:physicalLabKey(logical),storageArea:f.native},f.native),true);
  assert.equal(isLabSaveStorageEvent({key:physicalLabKey(logical),storageArea:foreign},f.native),false,'sessionStorage event');
 }
 for(const key of ['unknown',physicalLabKey('blins.ui.tour.v1'),physicalLabKey('lifesim.meshyVisual.v1')])
  assert.equal(isLabSaveStorageEvent({key,storageArea:f.native},f.native),false);
 assert.equal(isLabSaveStorageEvent({key:null,storageArea:f.native},f.native),true);
 assert.equal(isLabSaveStorageEvent({key:null,storageArea:foreign},f.native),false);
 assert.equal(isLabSaveStorageEvent(null,f.native),false);assert.deepEqual(f.calls,[]);
});

test('GFX09 staging: an added persistent API fails closed; comments and inert source text do not',()=>{
 const program=String.raw`
import importlib.util
from pathlib import Path
path=Path('scripts/gfx-09-storage-stage.py')
spec=importlib.util.spec_from_file_location('gfx09_storage_stage',path)
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
base={
 'src/game.js':b'localStorage;\n'*18+b'navigator.locks?.request; navigator.locks.request;',
 'src/cas-create-ui.js':b'win.indexedDB.open("db",1); typeof win.BroadcastChannel; new win.BroadcastChannel("channel");',
 'a5-preview/verified-cache.mjs':b'indexedDB.open("db",1);',
 'a5-preview/editor-verified-cache.mjs':b'indexedDB.open("db",1); typeof BroadcastChannel; new BroadcastChannel("one"); new BroadcastChannel("two");'
}
assert module.persistence_inventory(base)==module.PERSISTENCE_INVENTORY
probes=[
 'localStorage.setItem("owner","bad")',
 'window["localStorage"].getItem("owner")',
 'window?.["localStorage"].setItem("owner","bad")',
 'globalThis?.localStorage.clear()',
 'sessionStorage.setItem("owner","bad")',
 'indexedDB.open("owner")',
 'indexedDB.deleteDatabase("owner")',
 'caches.open("owner")',
 'caches.delete("owner")',
 'new BroadcastChannel("owner")',
 'navigator.locks.request("owner",()=>{})',
 'navigator?.["locks"].request("owner",()=>{})',
 'const {locks}=navigator; locks.request("owner",()=>{})',
 'const value=' + chr(96) + 'text-$' + '{window["localStorage"].getItem("owner")}' + chr(96)
]
for probe in probes:
 candidate={**base,'src/unreviewed.mjs':probe.encode()}
 try:module.persistence_inventory(candidate)
 except RuntimeError as error:assert 'inventory' in str(error),str(error)
 else:raise AssertionError('unscoped persistent API admitted: '+probe)
 candidate={**base,'index.html':('<script>'+probe+'</script>').encode()}
 try:module.persistence_inventory(candidate)
 except RuntimeError:pass
 else:raise AssertionError('unscoped inline persistent API admitted: '+probe)
inert=('// localStorage.clear()\n/* indexedDB.open("owner") */\n'
       'const labels=["localStorage"]; const text="caches.delete(\\\"owner\\\")";\n'
       'const pattern=/indexedDB\\.open/; const literal='+chr(96)+'BroadcastChannel navigator.locks'+chr(96)+';')
assert module.persistence_inventory({**base,'vendor/ordinary.mjs':inert.encode()})==module.PERSISTENCE_INVENTORY
bad=dict(base);bad['src/game.js']=bad['src/game.js'].replace(b'localStorage;',b'window.localStorage;',1)
try:module.persistence_inventory(bad)
except RuntimeError as error:assert 'lexical' in str(error)
else:raise AssertionError('qualified module bypassed scoped capability')
bad=dict(base);bad['a5-preview/verified-cache.mjs']+=b'indexedDB.deleteDatabase("owner");'
try:module.persistence_inventory(bad)
except RuntimeError:pass
else:raise AssertionError('additional native call in admitted module ignored')
print('GFX09_PERSISTENCE_INVENTORY_NEGATIVE_CONTROLS_PASS')
`;
 const output=execFileSync('python3',['-c',program],{encoding:'utf8'});
 assert.match(output,/GFX09_PERSISTENCE_INVENTORY_NEGATIVE_CONTROLS_PASS/);
});
