// First-admission clock regression: no artificial clock adjustment in real admission.
import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission,commitResidentAdmission} from '../src/a5-admission.mjs';
import {restoreMind,refreshMind} from '../src/psychology.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes,upgradeIndependentCheckpointForTravel} from '../src/independent-migration-stage.js';
import {savedResidentActor,snapshotIndependentHousehold} from '../src/resident-registry.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {sportsFixtures,advanceSportsWorld} from '../src/sports-league.js';
import {selectSportsClub} from '../src/sports-fandom.js';
const date='2026-11-23',DT=.30;
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const draft=(firstName='Iona',sex='female',outfitId='female_casualsuit02')=>({identity:{firstName,lastName:'Fixture',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex,axes:[0,0,0],outfitId}});
function fresh(){const r=loadHousehold(copy(newHousehold(date)),date);setHouseholdAutonomy(r,false);return r;}
function storage(r){const raw=JSON.stringify(r),map=new Map([['source',raw]]);return {raw,map,getItem:k=>map.get(k)??null,setItem:(k,v)=>{assert.equal(k,'candidate');map.set(k,v);}};}
function wishProjection(a){const shadow=copy(a);restoreMind(a.mind,shadow);return shadow.mind.wish;}
function checkpoint(r){
 const s=storage(r),session=openIndependentStorageSession(s,'source','candidate');
 assert.equal(session.status,'ready',session.reason);ok(session.write());assert.equal(s.getItem('source'),s.raw);
 return {s,session};
}
test('real late v1 admission initializes new mind at native game clock; strict migration and bound admission agree',()=>{
 let r=fresh(),ticks=0;
 while(r.minutes<=960&&ticks<2000){const t=r.minutes;advanceHouseholdRuntime(r,DT);assert.equal(r.minutes,t+DT);ticks++;}
 assert.equal(ticks,1601);assert.ok(r.minutes>960);
 const pending=ok(proposeCharacterCreation(r,draft(),loadHousehold));r=pending.root;
 const source=JSON.stringify(r),at=r.minutes,legacy=ok(proposeResidentAdmission(r,pending.id));
 const actor=legacy.root.population.residentsById[pending.id].actor;
 assert.equal(actor.minutes,at);assert.equal(actor.mind.wish.since,at);assert.equal(actor.mind.wish.until,at+480);
 assert.deepEqual(actor.mind.wish,wishProjection(actor));
 assert.deepEqual(actor.mind.memories,[]);assert.deepEqual(actor.mind.emotions,[]);
 assert.equal(JSON.stringify(r),source);
 const written=JSON.parse(legacy.serialized);
 for(const key of Object.keys(r))if(!['population','characterLibrary','actionQueues','careerSystem','socialGraph','lifeAspirations'].includes(key))assert.deepEqual(written[key],r[key],key);
 assert.equal(commitResidentAdmission(r,legacy,()=>false).ok,false);assert.equal(JSON.stringify(r),source);
 const result=checkpoint(legacy.root),native=result.session.root;
 const bytes=ok(prepareIndependentCheckpointWrite(native)).bytes;
 const recovered=ok(restoreIndependentCheckpointBytes(bytes)).root;
 assert.deepEqual(snapshotIndependentHousehold(recovered),snapshotIndependentHousehold(native));
 assert.deepEqual(savedResidentActor(recovered,pending.id).mind.wish,actor.mind.wish);
 // Same waiting profile admitted via the independent production command.
 const independent=checkpoint(r),admitted=ok(independent.session.profile({type:'admit',id:pending.id}));
 const bound=savedResidentActor(admitted.root,pending.id);
 assert.deepEqual(bound.mind.wish,actor.mind.wish);
 assert.deepEqual(bound.needs,actor.needs);
 assert.deepEqual(bound.personality,actor.personality);
 ok(prepareIndependentCheckpointWrite(admitted.root));
 assert.equal(independent.s.getItem('source'),independent.s.raw);
 // Counterexample: a stale wish must still be refused, never normalized away.
 const bad=copy(legacy.root);
 bad.population.residentsById[pending.id].actor.mind.wish={id:'sofa',since:480,until:960};
 const badStore=storage(bad),locked=openIndependentStorageSession(badStore,'source','candidate');
 assert.equal(locked.status,'locked');assert.equal(locked.reason,'checkpoint-invalid-mind-wish');
 assert.equal(badStore.getItem('candidate'),null);assert.equal(badStore.getItem('source'),badStore.raw);
 console.log(JSON.stringify({kind:'CAS_LATE_ADMISSION_REGRESSION',ticks,clock:at,legacyStrict:true,boundStrict:true,staleRejected:true}));
});

// This is a fresh synthetic time-boundary builder, not a save repair.
// Only a newly admitted, idle, history-free CAS actor may refresh derived mind.
function refreshFreshCasForFixture(root){
 const evidence=[];
 for(const [id,row] of Object.entries(root.population?.residentsById??{})){
  const a=row.actor,before=copy(a),projected=wishProjection(a);
  assert.equal(a.minutes,root.minutes);assert.equal(a.action,null);
  assert.deepEqual(a.mind.memories,[]);assert.deepEqual(a.mind.emotions,[]);
  const expired=before.mind.wish.until<=a.minutes;
  if(expired){
   assert.notDeepEqual(before.mind.wish,projected);
   refreshMind(a,root.world);
   const expected=copy(before);expected.mind.wish=copy(a.mind.wish);expected.mind.mood=copy(a.mind.mood);
   assert.deepEqual(a,expected,'fixture may change only derived wish and mood');
   assert.equal(a.mind.wish.since,a.minutes);assert.equal(a.mind.wish.until,a.minutes+480);
  }
  assert.deepEqual(a.mind.wish,wishProjection(a));
  evidence.push({id,expired,before:before.mind.wish,after:copy(a.mind.wish)});
 }
 return evidence;
}
function syntheticBoundary(scenario,role){
 let r=fresh();
 if(role==='B'){
  for(const [name,sex,outfit,admit] of [['Iona','female','female_casualsuit02',true],['Leon','male','male_worksuit01',true],['Waiting','female','female_casualsuit02',false]]){
   const p=ok(proposeCharacterCreation(r,draft(name,sex,outfit),loadHousehold));r=p.root;
   if(admit)r=ok(proposeResidentAdmission(r,p.id)).root;
  }
 }
 setHouseholdAutonomy(r,false);r.shop.credits=role==='A'?5000:4300;r.kitchen.pantry.grains=role==='A'?3:7;
 let at,match=null;
 if(scenario==='bill-midnight'){at=7*1440-.15;r.kitchen.lastPantryDay=6;}
 else{match=sportsFixtures(r.sportsWorld).find(m=>m.kickoff>=r.minutes);assert.ok(match);ok(selectSportsClub(r,role==='A'?'alex':'resident_3',match.home));if(role==='A')ok(selectSportsClub(r,'mira',match.home));at=match.end-.15;}
 r.minutes=at;r.otherSim.minutes=at;
 for(const row of Object.values(r.population?.residentsById??{}))row.actor.minutes=at;
 const evidence=refreshFreshCasForFixture(r);
 r=loadHousehold(copy(r),date);
 if(scenario==='bill-midnight'){advanceSportsWorld(r);r=loadHousehold(copy(r),date);}
 assert.equal(r.minutes,at);
 const normalized=loadHousehold(copy(r),date);
 assert.deepEqual(normalized,r,'synthetic boundary must be canonical before opening native storage');
 const {session}=checkpoint(r);
 if(role==='B')for(const id of ['alex','mira','resident_4'])ok(session.residence({type:'move-out',id,confirmed:true}));
 const root=role==='A'?ok(upgradeIndependentCheckpointForTravel(session.root,ok(createNeighborhoodTopology()).spatial)).root:session.root;
 ok(prepareIndependentCheckpointWrite(root));
 return {root,evidence,match};
}
test('development late bill and sports starting fixtures validate in both native owner transports without changing actor history',()=>{
 for(const scenario of ['bill-midnight','sports-due']){
  const a=syntheticBoundary(scenario,'A'),b=syntheticBoundary(scenario,'B');
  assert.equal(a.root.minutes,b.root.minutes);assert.deepEqual(a.root.sportsWorld,b.root.sportsWorld);
  assert.equal(b.evidence.length,2);assert.ok(b.evidence.every(x=>x.expired));
  assert.deepEqual(b.root.linksByResident.resident_4.dwellingId,null);
  assert.ok(b.root.characterLibrary.profilesById.resident_5);
  if(scenario==='bill-midnight'){assert.equal(a.root.householdBills.lastIssuedCycle,0);assert.equal(b.root.householdBills.lastIssuedCycle,0);assert.equal(a.root.kitchen.lastPantryDay,6);assert.equal(b.root.kitchen.lastPantryDay,6);}
  else assert.deepEqual(a.match,b.match);
 }
});
