import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {createLegacyLocalOwnerTopology,createLiveOwnerReader} from '../src/city/live-owner-read.js';
const bytes=JSON.stringify,copy=x=>JSON.parse(bytes(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const root=()=>loadHousehold(copy(newHousehold('2026-11-21')));
function state(r,extra={}){
 return {root:r,session:null,...ok(createLegacyLocalOwnerTopology()),ready:true,
  hudId:r.selectedSim,queueActorId:'mira',...extra};
}
test('native local descriptor, explicit adoption, local peer and no reads of stale context',()=>{
 const r=root();let s=state(r),reader=createLiveOwnerReader(()=>s);
 assert.equal(reader.read().reason,'read-session-not-adopted');
 assert.equal(reader.adopt(),true);const before=bytes(r),view=ok(reader.read()).view;
 assert.equal(view.mapping.dwellingId,'dwelling_1');assert.equal(view.mapping.lotId,'legacy-local-lot');
 assert.equal(view.hudId,'alex');assert.equal(view.queueActorId,'mira');assert.equal(bytes(r),before);
 s={...s,queueActorId:'resident_999'};assert.equal(reader.read().reason,'foreign-view');
 s={...s,queueActorId:null};assert.equal(ok(reader.read()).view.queueActorId,null);
 const old=s;s={...s,root:copy(r)};assert.equal(reader.read().reason,'stale-read-session');
 reader.revoke();s=old;assert.equal(reader.read().reason,'read-session-not-adopted');
 assert.equal(reader.adopt(),true);assert.equal(ok(reader.read()).view.hudId,'alex');
 s={...s,...ok(createLegacyLocalOwnerTopology())};
 assert.equal(reader.read().reason,'stale-read-session','same revision different catalog');
 reader.revoke();assert.equal(reader.adopt(),true);s={...s,ready:false};
 assert.equal(reader.read().reason,'read-session-unavailable');
 reader.revoke();s={...s,ready:true};assert.equal(reader.read().reason,'read-session-not-adopted');
});
test('native bound CAS-only replacement and reload invalidate old adopted root without storage activity on read',()=>{
 let r=root(),ids=[];
 for(let i=0;i<2;i++){
  const p=ok(proposeCharacterCreation(r,{identity:{firstName:'Тест '+i,lastName:'Семья',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
   appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
  r=ok(proposeResidentAdmission(p.root,p.id)).root;ids.push(p.id);
 }
 setHouseholdAutonomy(r,false);r=loadHousehold(copy(r));
 const storageMap=new Map([['source',bytes(r)]]);let reads=0,writes=0;
 const storage={getItem(k){reads++;return storageMap.get(k)??null;},setItem(k,v){writes++;storageMap.set(k,v);}};
 const session=openIndependentStorageSession(storage,'source','candidate');assert.equal(session.status,'ready');ok(session.write());
 let s=state(session.root,{session,queueActorId:ids[1]}),reader=createLiveOwnerReader(()=>s);
 assert.equal(reader.adopt(),true);
 for(const id of ['alex','mira',ids[0]]){
  const before=bytes([...storageMap]),counts=[reads,writes],rootBefore=bytes(s.root),random=Math.random;
  try{Math.random=()=>{throw Error('RNG');};assert.ok(reader.read().ok);}
  finally{Math.random=random;}
  assert.deepEqual([reads,writes],counts);assert.equal(bytes([...storageMap]),before);assert.equal(bytes(s.root),rootBefore);
  ok(session.residence({type:'move-out',id,confirmed:true}));
  assert.equal(reader.read().reason,'read-session-unavailable','old adopted root no longer native session root');
  reader.revoke();s={...s,root:session.root,hudId:session.root.selectedSim};assert.equal(reader.adopt(),true);
  assert.deepEqual(ok(reader.read()).view.localIds,residentIdsForSimulation(session.root));
 }
 assert.deepEqual(ok(reader.read()).view.localIds,[ids[1]]);
 const counts=[reads,writes];s={...s,ready:false};assert.equal(reader.read().reason,'read-session-unavailable');
 assert.deepEqual([reads,writes],counts);
});
test('game production boundary consumes owner read on explicit view requests only',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.equal(source.match(/ownerReader\.read\(\)/g)?.length,2,'one UI call and one QA-only call');
 assert.match(source,/if\(ownerReadRequested&&!ownerReadControl\)\{\s*const observed=ownerReader\.read\(\)/);
 assert.match(source,/renderQueuePanel\(false\);/);
 assert.equal(source.match(/restoreReloadPending=true;/g)?.length,1,'native reload paths routed through revoke');
 assert.match(source,/function retireOwnerReadForReload\(\)\{restoreReloadPending=true;queueGate\.clear\(\);clearStopGates\(\);ownerReader\.revoke\(\);\}/);
 assert.match(source,/ownerReader\.adopt\(\);\s*\$\('loading'\)\.hidden=true/);
 assert.match(source,/ownerReader\.revoke\(\);game=fresh/);
 assert.match(source,/function replaceOwnerReadRoot\(next\)\{queueGate\.clear\(\);clearStopGates\(\);ownerReader\.revoke\(\);game=next;ownerReader\.adopt\(\);\}/);
});

test('native inner lock rejects and releases adoption without storage or RNG on read; harmless preview failures stay ready',()=>{
 for(const operation of ['preview','restore','export','explicit-lock']){
  const r=root(),m=new Map([['source',bytes(r)]]);let reads=0,writes=0,broken=false;
  const s=openIndependentStorageSession({getItem(k){reads++;if(broken)throw Error('unavailable storage');return m.get(k)??null;},setItem(k,v){writes++;m.set(k,v);}},'source','candidate');
  assert.equal(s.status,'ready');assert.equal(s.locked,false);ok(s.write());
  const stateNow=state(s.root,{session:s,queueActorId:null}),reader=createLiveOwnerReader(()=>stateNow);
  assert.equal(reader.adopt(),true);assert.ok(reader.isAdopted());
  assert.equal(s.previewBound('bad text').ok,false);assert.equal(s.locked,false);assert.ok(reader.read().ok);
  const preview=ok(s.previewBound(ok(s.exportBound()).text));const before=bytes(s.root),stored=bytes([...m]);
  if(operation==='explicit-lock')s.lock();
  else{broken=true;const denied=operation==='preview'?s.previewBound(stored):operation==='restore'?s.restoreBound(preview):s.exportBound();assert.equal(denied.ok,false);}
  assert.equal(s.locked,true);const counts=[reads,writes],random=Math.random;
  try{Math.random=()=>{throw Error('RNG')};assert.equal(reader.read().reason,'read-session-unavailable');assert.equal(reader.isAdopted(),false);assert.equal(reader.read().reason,'read-session-not-adopted');assert.equal(reader.adopt(),false);}
  finally{Math.random=random;}
  assert.deepEqual([reads,writes],counts);assert.equal(bytes(s.root),before);assert.equal(bytes([...m]),stored);
 }
});
test('native lock bridge and viewport reload retire at the actual ingress',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(s,/function propagateIndependentStorageLock\(\)\{\s*if\(!mobR4QA\|\|!independentStorageSession\?\.locked\)return;\s*if\(independentStorageSession\.uncertain\)fenceUncertainBoundWrite\(\);else lockIndependentStorage\(\);/);
 assert.match(s,/if\(!backup\?\.ok\)\{propagateIndependentStorageLock\(\);/);
 assert.match(s,/if\(!checked.ok\)\{propagateIndependentStorageLock\(\);/);
 assert.match(s,/if\(!result.ok\)\{[\s\S]*?propagateIndependentStorageLock\(\);\s*if\(boundWriteUncertain\)\{closeBackup\(\);return;\}\s*if\(result.reason==='registry-active-in-another-tab'\)/);
 const v=s.slice(s.indexOf("$('viewport-health-reload').addEventListener"),s.indexOf("canvas.addEventListener('webglcontextlost'"));
 assert.match(v,/if\(!save\(true\)\)\{[\s\S]*?return;\s*\}\s*retireOwnerReadForReload\(\);window.location.reload\(\)/);
 assert.match(s,/game=previous;hudResidentId=previousHud;ownerReader.adopt\(\)/);
});
