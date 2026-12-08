import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {restoreMind,refreshMind} from '../src/psychology.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite} from '../src/independent-migration-stage.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const draft={identity:{firstName:'Iona',lastName:'Fixture',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
const date='2026-11-23';
function fresh(){const r=loadHousehold(copy(newHousehold(date)),date);setHouseholdAutonomy(r,false);return r;}
function storage(r){const raw=JSON.stringify(r),map=new Map([['source',raw]]);return {raw,map,getItem:k=>map.get(k)??null,setItem:(k,v)=>{assert.equal(k,'candidate');map.set(k,v);}};}
function wishProjection(a){const shadow=copy(a);restoreMind(a.mind,shadow);return shadow.mind.wish;}
let state=(101^0xa51ce101)>>>0;const old=Math.random;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
try{
 // Actual legacy admission after normal gameplay, without jumping actor clocks.
 let r=fresh(),ticks=0;
 while(r.minutes<=960&&ticks<2000){const t=r.minutes;advanceHouseholdRuntime(r,.30);assert.equal(r.minutes,t+.30);ticks++;}
 assert.ok(r.minutes>960);
 const pending=ok(proposeCharacterCreation(r,draft,loadHousehold));r=pending.root;
 const pendingBytes=JSON.stringify(r);
 const admitted=ok(proposeResidentAdmission(r,pending.id)),a=admitted.root.population.residentsById[pending.id].actor;
 assert.equal(JSON.stringify(r),pendingBytes);
 const actual={clock:a.minutes,wish:a.mind.wish,restoredWish:wishProjection(a)};
 const legacyStore=storage(admitted.root),legacy=openIndependentStorageSession(legacyStore,'source','candidate');
 assert.equal(legacyStore.getItem('source'),legacyStore.raw);
 console.log(JSON.stringify({kind:'LATE_LEGACY_ADMISSION',ticks,clock:r.minutes,id:pending.id,...actual,strictSession:legacy.status,reason:legacy.reason??null}));
 // Current independent first admission on the same real late clock.
 const st=storage(r),session=openIndependentStorageSession(st,'source','candidate');
 console.log(JSON.stringify({kind:'LATE_BOUND_PRE_ADMIT',status:session.status,reason:session.reason??null}));
 if(session.status==='ready'){
  ok(session.write());
  const result=session.profile({type:'admit',id:pending.id});
  const actor=result.ok?session.root.people[pending.id].actor:null;
  console.log(JSON.stringify({kind:'LATE_BOUND_ADMISSION',ok:result.ok,reason:result.reason??null,clock:actor?.minutes,wish:actor?.mind.wish,strict:result.ok?prepareIndependentCheckpointWrite(session.root).ok:false,sourceUnchanged:st.getItem('source')===st.raw}));
 }
 // Exact synthetic defect: early admission, then the fixture's manual day7 jump.
 let f=fresh();const created=ok(proposeCharacterCreation(f,draft,loadHousehold));f=ok(proposeResidentAdmission(created.root,created.id)).root;
 const actor=f.population.residentsById[created.id].actor;
 f.minutes=7*1440-.15;f.otherSim.minutes=f.minutes;actor.minutes=f.minutes;f.kitchen.lastPantryDay=6;
 const bad=loadHousehold(copy(f),date),b=bad.population.residentsById[created.id].actor,storeBad=storage(bad),locked=openIndependentStorageSession(storeBad,'source','candidate');
 console.log(JSON.stringify({kind:'SYNTHETIC_LATE_FIXTURE_BEFORE',clock:b.minutes,wish:b.mind.wish,restoredWish:wishProjection(b),strictSession:locked.status,reason:locked.reason??null}));
 const before=copy(b);refreshMind(b,bad.world);const after=copy(b),projected=wishProjection(b);
 before.mind.wish=copy(after.mind.wish);before.mind.mood=copy(after.mind.mood);
 assert.deepEqual(after,before,'fixture refresh changed non-derived fields');
 assert.deepEqual(after.mind.wish,projected);
 const fixedStore=storage(bad),fixed=openIndependentStorageSession(fixedStore,'source','candidate');
 console.log(JSON.stringify({kind:'SYNTHETIC_LATE_FIXTURE_AFTER',wish:b.mind.wish,strictSession:fixed.status,reason:fixed.reason??null}));
 if(fixed.status==='ready')ok(fixed.write());
 assert.equal(fixedStore.getItem('source'),fixedStore.raw);
}finally{Math.random=old;}
