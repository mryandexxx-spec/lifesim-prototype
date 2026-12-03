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
 assert.match(source,/if\(ownerReadRequested\)\{\s*const observed=ownerReader\.read\(\)/);
 assert.match(source,/renderQueuePanel\(false\);/);
 assert.equal(source.match(/restoreReloadPending=true;/g)?.length,1,'native reload paths routed through revoke');
 assert.match(source,/function retireOwnerReadForReload\(\)\{restoreReloadPending=true;ownerReader\.revoke\(\);\}/);
 assert.match(source,/ownerReader\.adopt\(\);\s*\$\('loading'\)\.hidden=true/);
 assert.match(source,/ownerReader\.revoke\(\);game=fresh/);
 assert.match(source,/function replaceOwnerReadRoot\(next\)\{ownerReader\.revoke\(\);game=next;ownerReader\.adopt\(\);\}/);
});
