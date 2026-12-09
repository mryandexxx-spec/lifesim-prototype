import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation,normalizeLibrarySchema} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {createPopulationDirectory,indexPopulationIdentities} from '../src/population-directory.js';
import {savedResidentActor,isIndependentIntegratedHousehold,snapshotIndependentHousehold,detachLoadedV1Household} from '../src/resident-registry.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {createCityCatalog} from '../src/city/catalog.js';
import {readLocalOwners,indexCityPopulationOwners,qualifyNativePopulationIntent} from '../src/city/owner-read.js';
import {createLegacyLocalOwnerTopology} from '../src/city/live-owner-read.js';
const copy=x=>JSON.parse(JSON.stringify(x)),bytes=x=>JSON.stringify(x);
const ok=r=>{assert.equal(r?.ok,true,r?.reason??'expected ok');return r;};
const input=readFileSync(new URL('./fixtures/world-02-b0.json',import.meta.url));
assert.equal(createHash('sha256').update(input).digest('hex'),'dfcf7d7d49b0a35658b8a2e632f2d539aa1fb14ede71f653ccb012f66df539ce');
const raw=()=>JSON.parse(input),catalog=ok(createCityCatalog(raw())).catalog;
const mapping={sourceSchema:1,dwellingId:'dwelling_1',householdId:'house-explicit',lotId:'lot-z'};
function fixture(n=4,waiting=1){
 let root=loadHousehold(copy(newHousehold('2026-11-21'))),ids=[],drafts=[];
 for(let i=0;i<n-2+Number(waiting>0);i++){
  const female=i%2===0;
  const p=ok(proposeCharacterCreation(root,{identity:{firstName:'Тест '+i,lastName:'Семья',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
   appearance:{sex:female?'female':'male',axes:[0,0,0],outfitId:female?'female_casualsuit02':'male_worksuit01'}},loadHousehold));
  root=p.root;
  if(i<n-2){root=ok(proposeResidentAdmission(root,p.id)).root;ids.push(p.id);}else drafts.push(p.id);
 }
 if(waiting>1){
  const lib=root.characterLibrary,profile=lib.profilesById[drafts[0]],entries={};
  drafts=[];for(let i=0;i<waiting;i++){const id='resident_'+(10+i);entries[id]={...copy(profile),id};drafts.push(id);}
  root.characterLibrary={...lib,nextResidentSerial:Math.max(10+waiting,lib.nextResidentSerial),profilesById:entries};
  normalizeLibrarySchema(root.characterLibrary);root.population.nextResidentSerial=root.characterLibrary.nextResidentSerial;
 }
 setHouseholdAutonomy(root,false);root=loadHousehold(copy(root));
 return {root,ids,drafts,raw:bytes(root)};
}
function bound(f){
 const map=new Map([['source',f.raw]]);let reads=0,writes=0;
 const storage={getItem(k){reads++;return map.get(k)??null;},setItem(k,v){writes++;assert.equal(k,'candidate');map.set(k,v);}};
 const session=openIndependentStorageSession(storage,'source','candidate');
 assert.equal(session.status,'ready',session.reason);ok(session.write());
 assert.ok(isIndependentIntegratedHousehold(session.root));
 return {session,counters:()=>[reads,writes],stored:()=>bytes([...map])};
}
const move=(session,id)=>ok(session.residence({type:'move-out',id,confirmed:true}));
const snapshot=r=>bytes(isIndependentIntegratedHousehold(r)?snapshotIndependentHousehold(r):r);
function ctx(root,overrides={}){
 const ids=residentIdsForSimulation(root);
 return {root,catalog,expectedRevision:catalog.revision,mapping:{...mapping},worldRef:root.world,
  localActorRefs:ids.map(id=>({id,actor:savedResidentActor(root,id)})),
  hudId:ids[0],queueActorId:ids.at(-1),...overrides};
}
function frozen(x){
 if(x&&typeof x==='object'){assert.ok(Object.isFrozen(x));for(const v of Object.values(x))frozen(v);}
 else assert.ok(['string','number','boolean','object'].includes(typeof x));
}
function check(root,context=ctx(root)){
 const before=snapshot(root),random=Math.random;let value;
 try{Math.random=()=>{throw Error('read must not consume RNG');};value=ok(readLocalOwners(context));}
 finally{Math.random=random;}
 assert.equal(snapshot(root),before);frozen(value);
 const view=value.view,ids=residentIdsForSimulation(root),directory=createPopulationDirectory(root);
 assert.deepEqual(view.localIds,ids);assert.equal(view.people.length,directory.ids.length);
 assert.equal(view.nativeSelectedId,root.selectedSim);assert.equal(view.hudId,context.hudId);assert.equal(view.queueActorId,context.queueActorId);
 for(const p of view.people){
  const native=directory.get(p.id);assert.equal(p.status,native.status);assert.equal(p.familyId,native.familyId);assert.equal(p.dwellingId,native.dwellingId);
  assert.equal(p.localSimulation,ids.includes(p.id));assert.equal(p.mappedHouseholdId,p.localSimulation?mapping.householdId:null);
  assert.equal(p.lotId,p.localSimulation?mapping.lotId:null);assert.equal(p.presence,p.localSimulation?'unknown':null);
 }
 return view;
}
test('loaded native V1 2/3/4 local owners and waiting identities; HUD and peer queue distinct',()=>{
 for(const n of [2,3,4]){
  const f=fixture(n),view=check(f.root);assert.equal(view.localIds.length,n);
  assert.notEqual(view.hudId,view.queueActorId);
  const waiting=view.people.find(p=>p.id===f.drafts[0]);assert.equal(waiting.status,'unassigned');assert.equal(waiting.localSimulation,false);
  assert.equal(check(f.root,ctx(f.root,{queueActorId:null})).queueActorId,null);
 }
});
test('native bound 4 through 1 residents, CAS-only and former archive, no storage reads or writes',()=>{
 const f=fixture(4),b=bound(f);
 for(const [count,remove] of [[4,null],[3,'alex'],[2,'mira'],[1,f.ids[0]]]){
  if(remove)move(b.session,remove);
  const r=b.session.root,before=b.stored(),c=b.counters(),view=check(r);
  assert.equal(view.localIds.length,count);assert.deepEqual(b.counters(),c);assert.equal(b.stored(),before);
  if(count<=2)assert.ok(view.localIds.every(id=>f.ids.includes(id)));
  if(count===1){const former=view.people.find(p=>p.id===f.ids[0]);assert.equal(former.status,'unhoused');assert.equal(former.localSimulation,false);}
 }
});
test('reject stale catalog, wrong mapping, closed district, copied/foreign actor and view references without side effects',()=>{
 const f=fixture(3),r=f.root,c=ctx(r),before=snapshot(r);
 const closed=raw();closed.districts.find(d=>d.id==='d-z').available=false;
 const bad=[
  [{expectedRevision:99},'stale-catalog'],
  [{catalog:copy(catalog)},'unmapped-catalog'],
  [{catalog:ok(createCityCatalog(closed)).catalog},'unavailable-or-unmapped-lot'],
  [{mapping:{...mapping,lotId:'lot-a'}},'unavailable-or-unmapped-lot'],
  [{mapping:{...mapping,dwellingId:'dwelling_99'}},'dwelling-mismatch'],
  [{worldRef:copy(r.world)},'foreign-world-reference'],
  [{localActorRefs:c.localActorRefs.map(x=>({...x,actor:copy(x.actor)}))},'actor-reference-mismatch'],
  [{localActorRefs:c.localActorRefs.map(()=>c.localActorRefs[0])},'actor-reference-mismatch'],
  [{hudId:f.drafts[0]},'foreign-view'],
  [{queueActorId:f.drafts[0]},'foreign-view'],
  [{root:detachLoadedV1Household(r)},'invalid-native-root']
 ];
 for(const [overrides,reason] of bad){const result=readLocalOwners({...c,...overrides});assert.deepEqual(result,{ok:false,reason});frozen(result);}
 assert.equal(snapshot(r),before);
 const b=bound(f),native=b.session.root,bc=ctx(native);
 assert.equal(readLocalOwners({...bc,root:copy(native)}).reason,'invalid-native-root');
});
test('detached snapshot remains unchanged after native root and mapping edits',()=>{
 const f=fixture(3),r=f.root,c=ctx(r),v=check(r,c),before=bytes(v);
 assert.throws(()=>{v.people[0].displayName='bad';},TypeError);
 assert.throws(()=>v.localIds.push('bad'),TypeError);
 c.mapping.householdId='another-explicit';r.selectedSim='mira';
 assert.equal(bytes(v),before);
 const next=ok(readLocalOwners(c)).view;assert.equal(next.mapping.householdId,'another-explicit');assert.equal(next.nativeSelectedId,'mira');
});
test('native waiting-library scale 0/50/200 with former archive: bounded row projection, no full profiles or RNG',()=>{
 for(const n of [0,50,200]){
  const f=fixture(4,n),b=bound(f);move(b.session,f.ids[0]);
  for(const r of [f.root,b.session.root]){
   const c=ctx(r),before=snapshot(r),counts=b.counters(),durations=[],native=[];
   for(let i=0;i<12;i++){
    let t=performance.now();const d=createPopulationDirectory(r);native.push(performance.now()-t);
    t=performance.now();const v=ok(readLocalOwners(c)).view;durations.push(performance.now()-t);
    assert.equal(v.people.filter(p=>p.status==='unassigned').length,n);assert.equal(v.people.length,d.ids.length);
    assert.equal(v.localIds.length,residentIdsForSimulation(r).length);
    for(const p of v.people)assert.deepEqual(Object.keys(p).sort(),['id','displayName','status','source','familyId','dwellingId','mappedHouseholdId','lotId','localSimulation','presence'].sort());
   }
   assert.equal(snapshot(r),before);assert.deepEqual(b.counters(),counts);check(r,c);
   const p95=x=>[...x].sort((a,b)=>a-b)[Math.floor(x.length*.95)];
   console.log(JSON.stringify({kind:'owner-read-scale',mode:isIndependentIntegratedHousehold(r)?'bound':'v1',waiting:n,active:c.localActorRefs.length,
    nativeP95Ms:p95(native),projectionP95Ms:p95(durations),snapshotBytes:Buffer.byteLength(bytes(ok(readLocalOwners(c)).view))}));
  }
 }
});

test('native deleted former identity and graph-only references never gain a local owner',()=>{
 const f=fixture(4),b=bound(f),id=f.ids[0];move(b.session,id);
 ok(b.session.profile({type:'delete-former',id,confirmed:true}));
 const root=b.session.root,before=b.stored(),counts=b.counters(),view=check(root);
 const former=view.people.find(p=>p.id===id);assert.equal(former.status,'deleted');
 assert.equal(former.mappedHouseholdId,null);assert.equal(former.lotId,null);assert.equal(former.localSimulation,false);
 assert.equal(b.stored(),before);assert.deepEqual(b.counters(),counts);
 const v=fixture(2,0).root;v.socialGraph.persons.push('historical_person');
 const history=check(v);
 assert.ok(history.referenceOnlyIds.includes('historical_person'));
 assert.equal(history.people.some(p=>p.id==='historical_person'),false);
});

test('owner read module imports directly in a fresh native module graph',()=>{
 const url=new URL('../src/city/owner-read.js',import.meta.url);
 const child=spawnSync(process.execPath,['--input-type=module','-e',
  'const m=await import('+JSON.stringify(url.href)+');if(typeof m.readLocalOwners!=="function")throw Error("missing adapter");const r=m.readLocalOwners(null);if(r.ok||r.reason!=="invalid-context")throw Error("invalid context");'],
  {cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8',timeout:15000});
 assert.ifError(child.error);assert.equal(child.status,0,child.stderr);
});

test('POPULATION explicit household, residence, location and control remain independent across three districts',()=>{
 const rows=[
  ['alpha','kin_a','dwelling_east',true,'world'],
  ['beta','kin_b','dwelling_east',true,'world'],
  ['gamma','kin_a','dwelling_west',true,'world'],
  ['delta','kin_c','dwelling_west',true,'world'],
  ['epsilon','kin_a','dwelling_third',true,'world'],
  ['waiting','kin_a',null,false,'library'],
  ['former','kin_a',null,true,'library']
 ].map(([id,familyId,dwellingId,hasLived,source])=>({id,firstName:id,lastName:'',familyId,dwellingId,hasLived,source,origin:'world'}));
 const homes=[
  {householdId:'h-west',dwellingId:'dwelling_west',lotId:'lot-z'},
  {householdId:'h-east',dwellingId:'dwelling_east',lotId:'lot-a'},
  {householdId:'h-third',dwellingId:'dwelling_third',lotId:'lot-third'}];
 const locations=[
  {personId:'alpha',kind:'work'},
  {personId:'beta',kind:'lot',lotId:'lot-z'},
  {personId:'gamma',kind:'street',districtId:'d-a'},
  {personId:'delta',kind:'transit',portalId:'p-third'},
  {personId:'epsilon',kind:'unknown'}];
 const dir=indexPopulationIdentities(rows,{activeDwellingId:'dwelling_east',referenceIds:['historical']});
 const control={householdId:'h-east',selectedId:'alpha'};
 const before=bytes([rows,homes,locations,control]);
 const result=ok(indexCityPopulationOwners(catalog,dir,homes,locations,control));frozen(result);
 const lookup=id=>result.people.find(p=>p.id===id);
 assert.equal(lookup('alpha').controlled,true);assert.equal(lookup('alpha').location.kind,'work');
 assert.equal(lookup('beta').homeLotId,'lot-a');assert.equal(lookup('beta').location.lotId,'lot-z');
 assert.equal(lookup('gamma').familyId,lookup('alpha').familyId);assert.notEqual(lookup('gamma').householdId,lookup('alpha').householdId);
 assert.equal(lookup('gamma').controlled,false);assert.equal(lookup('delta').location.portalId,'p-third');
 assert.equal(lookup('epsilon').homeLotId,'lot-third');
 for(const id of ['waiting','former']){const p=lookup(id);assert.equal(p.householdId,null);assert.equal(p.homeLotId,null);assert.equal(p.location,null);assert.equal(p.controlled,false);}
 assert.equal(lookup('historical'),undefined);assert.equal(bytes([rows,homes,locations,control]),before);
 const remapped=indexPopulationIdentities([...rows].reverse(),{activeDwellingId:'dwelling_third'});
 const switched=ok(indexCityPopulationOwners(catalog,remapped,[...homes].reverse(),[...locations].reverse(),{householdId:'h-third',selectedId:'epsilon'}));
 assert.deepEqual(switched.people.filter(p=>p.controlled).map(p=>p.id),['epsilon']);
 const run=(h,l,c=control)=>indexCityPopulationOwners(catalog,dir,h,l,c);
 assert.equal(run(homes.slice(0,2),locations).reason,'unmapped-residence');
 assert.equal(run([...homes,{...homes[0],dwellingId:'duplicate'}],locations).reason,'duplicate-or-invalid-home');
 assert.equal(run(homes,[...locations,{personId:'waiting',kind:'work'}]).reason,'missing-or-inactive-location');
 assert.equal(run(homes,locations.slice(1)).reason,'missing-or-inactive-location');
 assert.equal(run(homes,[...locations,{personId:'historical',kind:'work'}]).reason,'unknown-location-person');
 assert.equal(run(homes,locations,{householdId:'h-east',selectedId:'gamma'}).reason,'foreign-control');
 assert.equal(run(homes,locations.map(x=>x.personId==='beta'?{...x,lotId:'missing'}:x)).reason,'invalid-location');
});

test('POPULATION native admission targets explicit local home, retains identity through native lifecycle and rejects history',()=>{
 const f=fixture(3,1),topology=createLegacyLocalOwnerTopology(),id=f.drafts[0];
 const admit={type:'admit',id},before=snapshot(f.root);
 const admitted=ok(qualifyNativePopulationIntent(f.root,topology,admit));
 assert.equal(admitted.householdId,topology.mapping.householdId);assert.equal(admitted.lotId,topology.mapping.lotId);
 assert.equal(qualifyNativePopulationIntent(f.root,topology,{type:'move-out',id}).reason,'not-active-resident');
 assert.equal(qualifyNativePopulationIntent(f.root,topology,{type:'admit',id:'historical_person'}).reason,'unknown-profile');
 assert.equal(qualifyNativePopulationIntent(f.root,{...topology,mapping:{...topology.mapping,dwellingId:'foreign'}},admit).reason,'foreign-residence-owner');
 assert.equal(snapshot(f.root),before);
 const b=bound(f),root=b.session.root,prior=b.stored(),counts=b.counters();
 assert.ok(qualifyNativePopulationIntent(root,topology,admit).ok);
 assert.deepEqual(b.counters(),counts);assert.equal(b.stored(),prior);
 ok(b.session.profile(admit));
 const active=b.session.root,moveOut={type:'move-out',id,confirmed:true};
 assert.ok(qualifyNativePopulationIntent(active,topology,moveOut).ok);
 assert.equal(qualifyNativePopulationIntent(active,topology,admit).reason,'unknown-profile');
 const identity=bytes(createPopulationDirectory(active).get(id));
 ok(b.session.residence(moveOut));
 const waiting=b.session.root,readmit={type:'readmit',id};
 assert.equal(qualifyNativePopulationIntent(waiting,topology,moveOut).reason,'not-active-resident');
 assert.ok(qualifyNativePopulationIntent(waiting,topology,readmit).ok);
 ok(b.session.residence(readmit));
 assert.equal(bytes(createPopulationDirectory(b.session.root).get(id)),identity);
 assert.equal(qualifyNativePopulationIntent(b.session.root,topology,readmit).reason,'not-independent-former-resident');
});
test('POPULATION actual selection, admission and residence ingress use explicit native mapping',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(source,/function chooseHudResident\(id,\{focus=true\}=\{\}\)\{\s*if\(!residentIdsForSimulation\(game\).includes\(id\)\|\|!currentNativeLot\(\)/);
 assert.match(source,/const admission=qualifyNativePopulationIntent\(game,legacyOwnerTopology,command\);\s*if\(!admission.ok\)return admission;\s*const result=independentStorageSession.residence\(command\)/);
 assert.match(source,/onAdmit:id=>\{[\s\S]{0,350}qualifyNativePopulationIntent\(game,legacyOwnerTopology,\{type:'admit',id\}\);\s*if\(!admission.ok\)return admission;/);
});


test('INTEGRATION canonical person IDs retain case and reject catalog-only person syntax',()=>{
 const rows=['Case_A','case_a','Neighbor_B'].map((id,i)=>({id,firstName:id,lastName:'',familyId:'kin_a',dwellingId:i===2?'dwelling_west':'dwelling_east',hasLived:true,source:'world',origin:'world'}));
 const directory=indexPopulationIdentities(rows,{activeDwellingId:'dwelling_east'});
 const homes=[{householdId:'h-east',dwellingId:'dwelling_east',lotId:'lot-a'},{householdId:'h-west',dwellingId:'dwelling_west',lotId:'lot-z'}];
 const locations=rows.map(({id:personId})=>({personId,kind:'unknown'}));
 const control={householdId:'h-east',selectedId:'Case_A'};
 const before=bytes([rows,homes,locations,control]);
 const run=(l=locations,c=control,h=homes,d=directory)=>indexCityPopulationOwners(catalog,d,h,l,c);
 const result=ok(run());frozen(result);assert.deepEqual(result.people.map(p=>p.id),rows.map(p=>p.id));
 assert.equal(result.people.find(p=>p.id==='Neighbor_B').controlled,false);
 assert.ok(run(locations,{...control,selectedId:'case_a'}).ok);
 assert.equal(run(locations,{...control,selectedId:'CASE_A'}).reason,'foreign-control');
 assert.equal(run(locations,{...control,selectedId:'case.a'}).reason,'invalid-population-context');
 assert.equal(run([{personId:'case.a',kind:'unknown'},...locations.slice(1)]).reason,'invalid-location');
 assert.equal(run([{personId:'A'.repeat(49),kind:'unknown'},...locations.slice(1)]).reason,'invalid-location');
 assert.equal(run(locations,control,[{...homes[0],householdId:'H-east'},homes[1]]).reason,'duplicate-or-invalid-home');
 assert.equal(bytes([rows,homes,locations,control]),before);
 const f=fixture(2),topology=createLegacyLocalOwnerTopology(),nativeBefore=snapshot(f.root);
 assert.equal(qualifyNativePopulationIntent(f.root,topology,{type:'admit',id:'Unknown_A'}).reason,'unknown-profile');
 assert.equal(qualifyNativePopulationIntent(f.root,topology,{type:'admit',id:'unknown.a'}).reason,'invalid-residence-command');
 assert.equal(snapshot(f.root),nativeBefore);
});
