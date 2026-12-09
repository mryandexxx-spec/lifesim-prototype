import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold,advanceHouseholdRuntime,getActor,setHouseholdAutonomy} from '../src/household.js';
import {sportsFixtures,advanceSportsWorld} from '../src/sports-league.js';
import {readSportsNews,selectSportsClub} from '../src/sports-fandom.js';
import {settleHouseholdSportsTime,applyHouseholdSportsResults} from '../src/household-clock.js';
import {residentIdsForSimulation,cancelAdditionalResidentAction} from '../src/resident-activity-runtime.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {isIndependentIntegratedHousehold} from '../src/resident-registry.js';
import {enqueueAction} from '../src/action-queue.js';
import {fourResidentFixture} from './world-03-four-fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=r=>{assert.equal(r?.ok,true,r?.reason);return r;};
// Original wrapper at 58c67967, retained only as an independent refactor oracle.
function original(root,before,minutes,watching,ids=null){
 const completed=advanceSportsWorld(root);
 if(!completed.length)return;
 const fixtures=new Map(sportsFixtures(root.sportsWorld).map(m=>[m.id,m]));
 for(const matchId of completed){
  const match=fixtures.get(matchId);if(!match)continue;
  for(const id of ids??residentIdsForSimulation(root)){
   const remaining=watching[id];
   if(remaining>0&&match.end>before&&match.end<=before+Math.min(minutes,remaining))readSportsNews(root,id,matchId);
  }
 }
}
function fresh(n=2,independent=false){
 let r=n===4?fourResidentFixture().root:newHousehold('2026-11-21');setHouseholdAutonomy(r,false);r=loadHousehold(copy(r));
 if(independent){
  const map=new Map([['source',JSON.stringify(r)]]),s=openIndependentStorageSession({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},'source','bound');
  assert.equal(s.status,'ready',s.reason);ok(s.write());r=s.root;
 }
 const match=sportsFixtures(r.sportsWorld)[0];
 for(const id of residentIdsForSimulation(r))ok(selectSportsClub(r,id,match.home));
 return {r,match};
}
function cold(r){
 return isIndependentIntegratedHousehold(r)?ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(r)).bytes)).root:loadHousehold(copy(r));
}
test('WORLD-04 fan split preserves original complete native wrapper on genuine finish, pause, missing league and season rollover',()=>{
 for(const [n,independent] of [[2,false],[2,true],[4,true]])for(const mode of ['empty','finish','paused','missing','rollover','stale-rollover']){
  const {r,match}=fresh(n,independent),ids=residentIdsForSimulation(r);
  let before=match.end-.15;
  if(mode==='empty')before=match.kickoff;
  if(mode.includes('rollover'))before=(r.sportsWorld.seasonStartDay+42)*1440-.15;
  const a=cold(r),b=cold(r),watching=Object.fromEntries(ids.map((id,i)=>[id,i%2===0?36:0]));
  for(const x of [a,b]){
   if(mode==='rollover'){x.minutes=before;advanceSportsWorld(x);}
   x.minutes=before+.3;
   if(mode==='paused')x.paused=true;
   if(mode==='missing')delete x.sportsWorld;
  }
  assert.equal(original(a,before,.3,watching,ids),undefined);
  assert.equal(settleHouseholdSportsTime(b,before,.3,watching,ids),undefined);
  assert.deepEqual(copy(b),copy(a),[n,independent,mode].join('/'));
  const native=fresh(n,independent),ref=cold(native.r);
  native.r.minutes=ref.minutes=native.match.end+.15;original(ref,native.match.end-.15,.3,watching,ids);
  settleHouseholdSportsTime(native.r,native.match.end-.15,.3,watching);
  assert.deepEqual(copy(native.r),copy(ref));
 }
});
test('WORLD-04 fan local application consumes one actual completion packet, exact watch edges and owner IDs without advancing league',()=>{
 const {r,match}=fresh(4,false),before=match.end-.15;r.minutes=before+.3;
 const completed=advanceSportsWorld(r);assert.ok(completed.includes(match.id));
 const league=JSON.stringify(r.sportsWorld);
 for(const [start,remaining,expected] of [[before,36,true],[match.end,36,false],[match.end-.3,.3,true],[before,0,false],[before,.1,false],[before,.15,true]]){
  const local=copy(r),ref=copy(r),watching={alex:remaining,mira:36,resident_3:36,resident_4:36};
  applyHouseholdSportsResults(local,start,.3,watching,completed,['alex','resident_3']);
  if(expected)readSportsNews(ref,'alex',match.id);
  readSportsNews(ref,'resident_3',match.id);
  // res3 has full window, except strict left equality excludes everyone.
  if(start===match.end){const clean=copy(r);assert.deepEqual(local,clean);continue;}
  assert.deepEqual(local,ref);
  const once=JSON.stringify(local);
  applyHouseholdSportsResults(local,start,.3,watching,[...completed,...completed],['alex','resident_3']);
  assert.equal(JSON.stringify(local),once);assert.equal(JSON.stringify(local.sportsWorld),league);
  assert.deepEqual(local.otherSim.sportsFan.lastReactedMatchIds,[]);
 }
 const idle=copy(r),unchanged=JSON.stringify(idle);
 applyHouseholdSportsResults(idle,before,.3,{},[],['alex']);assert.equal(JSON.stringify(idle),unchanged);
 applyHouseholdSportsResults(idle,before,.3,{},completed,['alex']);assert.equal(JSON.stringify(idle),unchanged);
 assert.deepEqual(advanceSportsWorld(r),[]);
 const source=readFileSync(new URL('../src/household-clock.js',import.meta.url),'utf8');
 const body=source.split('export function applyHouseholdSportsResults(')[1].split('\n/** Reject')[0];
 assert.ok(!body.includes('advanceSportsWorld('));
});
test('WORLD-04 fan shared-league stage has exact per-owner native reactions, cancel/discard and same-predecessor retry',()=>{
 const {r,match}=fresh(),before=match.end-.15;r.minutes=before+.3;
 const owners=[copy(r),copy(r)],source=JSON.stringify(owners),refs=owners.map(copy);
 const watched=[{alex:36},{alex:0}];
 for(let i=0;i<2;i++)original(refs[i],before,.3,watched[i],['alex']);
 function stage(fail=false){
  const staged=owners.map(copy),global={minutes:r.minutes,paused:false,sportsWorld:copy(r.sportsWorld)};
  const completed=advanceSportsWorld(global);assert.ok(completed.includes(match.id));
  for(let i=0;i<2;i++){
   staged[i].sportsWorld=copy(global.sportsWorld);
   applyHouseholdSportsResults(staged[i],before,.3,watched[i],completed,['alex']);
   if(fail&&i===0)throw Error('injected-after-local-fan');
  }
  return staged;
 }
 assert.throws(()=>stage(true),/injected/);assert.equal(JSON.stringify(owners),source);
 const cancelled=stage();assert.deepEqual(cancelled,refs);assert.equal(JSON.stringify(owners),source);
 assert.deepEqual(stage(),refs);assert.deepEqual(refs[0].sportsFan.lastReactedMatchIds,[match.id]);
 assert.deepEqual(refs[1].sportsFan.lastReactedMatchIds,[]);
});
test('WORLD-04 fan actual physical TV command crosses genuine final whistle in .30 steps and cold restore without repeated reaction',()=>{
 let {r,match}=fresh(2,true);
 // Disclosed ingress near a scheduled match. Final crossing is organic .30.
 advanceHouseholdRuntime(r,match.end-r.minutes-12);
 for(const id of residentIdsForSimulation(r))Object.assign(getActor(r,id).needs,{hunger:95,energy:95,bladder:95,hygiene:95,fun:40});
 assert.ok(enqueueAction(r.actionQueues,'alex',{type:'object',actionId:'tv',targetInstanceId:'home-tv-1'}));
 let walked=false,using=false,steps=0;
 while(r.minutes<match.end){
  walked||=getActor(r,'alex').action?.phase==='walking';using||=getActor(r,'alex').action?.phase==='using';
  if(r.minutes<match.end&&r.minutes+.3>=match.end){
   assert.equal(getActor(r,'alex').action?.phase,'using');
   const continuous=cold(r);r=cold(r);advanceHouseholdRuntime(continuous,.3);advanceHouseholdRuntime(r,.3);
   assert.deepEqual(copy(r),copy(continuous));assert.ok(++steps<100);break;
  }
  advanceHouseholdRuntime(r,.3);assert.ok(++steps<100);
 }
 assert.ok(walked&&using);assert.deepEqual(getActor(r,'alex').sportsFan.lastReactedMatchIds,[match.id]);
 const once=copy(getActor(r,'alex').sportsFan);r=cold(r);advanceHouseholdRuntime(r,.3);
 assert.deepEqual(getActor(r,'alex').sportsFan,once);
 assert.equal(r.sportsWorld.results.filter(x=>x.id===match.id).length,1);
});

test('WORLD-04 fan native cancellation before sampling leaves genuine result unobserved',()=>{
 const {r,match}=fresh(2,true);
 advanceHouseholdRuntime(r,match.end-r.minutes-12);
 for(const id of residentIdsForSimulation(r))Object.assign(getActor(r,id).needs,{hunger:95,energy:95,bladder:95,hygiene:95,fun:40});
 assert.ok(enqueueAction(r.actionQueues,'alex',{type:'object',actionId:'tv',targetInstanceId:'home-tv-1'}));
 let steps=0;
 while(getActor(r,'alex').action?.phase!=='using'){advanceHouseholdRuntime(r,.3);assert.ok(++steps<30);}
 assert.ok(cancelAdditionalResidentAction(r,'alex'));assert.equal(getActor(r,'alex').action,null);
 while(r.minutes<match.end){advanceHouseholdRuntime(r,.3);assert.ok(++steps<100);}
 assert.equal(r.sportsWorld.results.filter(x=>x.id===match.id).length,1);
 assert.deepEqual(getActor(r,'alex').sportsFan.lastReactedMatchIds,[]);
});
