import test from 'node:test';
import assert from 'node:assert/strict';
import {hobbyHabitEvidence,observeHobbyHabit,rankHobbyHabits} from '../src/hobby-habits.js';
import {HOBBY_ACTIVITIES,HOBBY_CONTENT,MUSIC_ACTIVITY_ID,MUSIC_DANCE_ACTIVITY_ID,MUSIC_CONTENT_IDS,READING_ACTIVITY_ID,READING_CONTENT_ID} from '../src/hobby-reading.js';
import {createActivitySession,arriveActivitySession,advanceActivitySession,completeActivitySession} from '../src/activity-session.js';
import {getActivityDefinition} from '../src/activity-registry.js';
const day=n=>n*1440+600;
const candidates=[{tag:'books'},{tag:'music'},{tag:'drawing'}];
function receipt(id='alex',activityId=MUSIC_ACTIVITY_ID,serial=1){
  const contentId=activityId===READING_ACTIVITY_ID?READING_CONTENT_ID:MUSIC_CONTENT_IDS[activityId===MUSIC_DANCE_ACTIVITY_ID?1:0];
  const initial=createActivitySession(HOBBY_ACTIVITIES,{sessionId:'test:'+serial,actorId:id,activityId,targetInstanceId:'furn-1',contentId},HOBBY_CONTENT);
  assert.ok(initial);
  const arrived=arriveActivitySession(initial,{authorized:true,resourceAvailable:true});
  const ready=advanceActivitySession(HOBBY_ACTIVITIES,arrived,getActivityDefinition(HOBBY_ACTIVITIES,activityId).timeBudget.targetMinutes,{authorized:true,resourceAvailable:true}).session;
  return completeActivitySession(HOBBY_ACTIVITIES,ready,{authorized:true,resourceAvailable:true,eventId:'done:'+serial});
}
test('LP04 repeated native completion on distinct days changes only an eligible tie order',()=>{
  let h={};
  for(let n=0;n<3;n++){
    h=observeHobbyHabit(h,'alex',receipt('alex',MUSIC_ACTIVITY_ID,n),day(n),{manual:true});
    assert.deepEqual(rankHobbyHabits(candidates,h,day(n)).map(c=>c.tag),n<2?['books','music','drawing']:['music','books','drawing']);
  }
  assert.deepEqual(rankHobbyHabits([candidates[0],candidates[2]],h,day(2)),[candidates[0],candidates[2]]);
  assert.deepEqual(rankHobbyHabits([],h,day(2)),[]);
  assert.deepEqual(rankHobbyHabits(candidates,h,day(7)),candidates);
});
test('LP04 repeats on same day, automatic actions, wrong actor and incomplete receipts do not reinforce',()=>{
  const r=receipt();
  let h=observeHobbyHabit({},'alex',r,day(1),{manual:true});
  h=observeHobbyHabit(h,'alex',receipt('alex',MUSIC_DANCE_ACTIVITY_ID,2),day(1),{manual:true});
  assert.deepEqual(h,{music:[1]});
  for(const [x,options] of [[r,{}],[r,{manual:false}],[receipt('mira'),{manual:true}],[{...r,phase:'ready'},{manual:true}],[{...r,phase:'canceled'},{manual:true}],[{...r,receiptId:null},{manual:true}],[{...r,activityId:'unknown'},{manual:true}]]){
    assert.deepEqual(observeHobbyHabit(h,'alex',x,day(2),options),h);
  }
  assert.deepEqual(observeHobbyHabit({},'resident_3',receipt('resident_3'),day(2),{manual:true}),{music:[2]});
  assert.deepEqual(observeHobbyHabit({},'resident_4',receipt('resident_3'),day(2),{manual:true}),{});
});
test('LP04 old, malformed and future saved evidence is neutral; projection is pure and bounded',()=>{
  const history=Object.freeze({books:Object.freeze([-1,0,1,2,2,3,4,5,6,7,8,9,10,11,12,100,NaN,'8']),music:'invalid',unknown:[10]});
  assert.deepEqual(hobbyHabitEvidence(history,day(10)),{books:[4,5,6,7,8,9,10]});
  assert.deepEqual(hobbyHabitEvidence(null,day(10)),{});
  assert.deepEqual(hobbyHabitEvidence(history,NaN),{});
  assert.deepEqual(rankHobbyHabits(Object.freeze([...candidates]),{},day(10)),candidates);
});

import {recordCompletedHobby,restoreHobbyHabits,rankResidentHobbies} from '../src/hobby-habits.js';
test('LP04 B native watermark survives expiration and rejects repeated or foreign receipts',()=>{
  const ready=advanceActivitySession(HOBBY_ACTIVITIES,arriveActivitySession(createActivitySession(HOBBY_ACTIVITIES,{
    sessionId:'music:alex:1:480000',actorId:'alex',activityId:MUSIC_ACTIVITY_ID,targetInstanceId:'furn-1',
    contentId:MUSIC_CONTENT_IDS[0]},HOBBY_CONTENT),{authorized:true,resourceAvailable:true}),30,
    {authorized:true,resourceAvailable:true}).session;
  // Complete using the actual catalog duration (not a guessed timer).
  const complete=advanceActivitySession(HOBBY_ACTIVITIES,ready,getActivityDefinition(HOBBY_ACTIVITIES,MUSIC_ACTIVITY_ID).timeBudget.targetMinutes,
    {authorized:true,resourceAvailable:true}).session;
  const action={id:'music',automatic:false,activityId:complete.activityId,contentId:complete.contentId,targetInstanceId:complete.targetInstanceId,elapsed:complete.elapsed};
  const actor={action:null,activitySession:complete};
  assert.equal(recordCompletedHobby(actor,'alex',action,complete,600),true);
  assert.equal(recordCompletedHobby(actor,'alex',action,complete,day(9)),false);
  assert.deepEqual(restoreHobbyHabits(actor.hobbyHabits,'alex',day(9)).evidence,{});
  assert.equal(restoreHobbyHabits(actor.hobbyHabits,'mira',day(9)),null);
  assert.deepEqual(rankResidentHobbies(actor,'mira',candidates,day(9)),candidates);
  assert.equal(recordCompletedHobby(actor,'alex',{...action,automatic:true},complete,day(9)),false);
});

function routineReceipt(actor,id,activityId,start,now,automatic=false){
  const music=activityId===MUSIC_ACTIVITY_ID;
  const sessionId=(music?'music':'reading')+':'+id+':1:'+Math.round(start*1000);
  const contentId=music?MUSIC_CONTENT_IDS[0]:READING_CONTENT_ID;
  const initial=createActivitySession(HOBBY_ACTIVITIES,{sessionId,actorId:id,activityId,
    targetInstanceId:'furn-1',contentId},HOBBY_CONTENT);
  const ready=advanceActivitySession(HOBBY_ACTIVITIES,arriveActivitySession(initial,
    {authorized:true,resourceAvailable:true}),getActivityDefinition(HOBBY_ACTIVITIES,activityId).timeBudget.targetMinutes,
    {authorized:true,resourceAvailable:true}).session;
  actor.activitySession=ready;actor.action=null;
  return recordCompletedHobby(actor,id,{id:music?'music':'hobby',automatic,activityId,contentId,
    targetInstanceId:'furn-1',elapsed:ready.elapsed},ready,now);
}
test('LP05 native validated starts form flexible actor-specific time context only within LP04 ties',()=>{
  const a={},b={};
  for(let d=0;d<3;d++){
    const morning=d*1440+540,evening=d*1440+1020;
    for(const [actor,id,first,second] of [[a,'alex',READING_ACTIVITY_ID,MUSIC_ACTIVITY_ID],
      [b,'resident_3',MUSIC_ACTIVITY_ID,READING_ACTIVITY_ID]]){
      assert.equal(routineReceipt(actor,id,first,morning,morning+100),true);
      assert.equal(routineReceipt(actor,id,second,evening,evening+100),true);
    }
  }
  for(const [actor,id,early,late] of [[a,'alex','books','music'],[b,'resident_3','music','books']]){
    const now=3*1440+540,night=3*1440+1020;
    const restored=restoreHobbyHabits(JSON.parse(JSON.stringify(actor.hobbyHabits)),id,now);
    assert.deepEqual(restored,actor.hobbyHabits);
    const before=JSON.stringify(actor);
    assert.equal(rankResidentHobbies(actor,id,candidates,now)[0].tag,early);
    assert.equal(rankResidentHobbies(actor,id,candidates,night)[0].tag,late);
    assert.equal(rankResidentHobbies(actor,id,candidates,3*1440+780)[0].tag,'books');
    assert.deepEqual(rankResidentHobbies(actor,id,[candidates[2]],night),[candidates[2]]);
    assert.equal(JSON.stringify(actor),before);
    assert.deepEqual(rankResidentHobbies(actor,id,candidates,10*1440+1020),candidates);
  }
  const old={...a.hobbyHabits};delete old.routineSamples;
  assert.deepEqual(restoreHobbyHabits(old,'alex',3*1440+1020),old);
  assert.equal(rankResidentHobbies({hobbyHabits:old},'alex',candidates,3*1440+1020)[0].tag,'books');
  assert.deepEqual(rankResidentHobbies(a,'mira',candidates,3*1440+1020),candidates);
});
test('LP05 no automatic/replayed learning, first daily sample and invalid/future data are bounded',()=>{
  const a={},start=540;
  assert.equal(routineReceipt(a,'alex',MUSIC_ACTIVITY_ID,start,start+100),true);
  assert.equal(routineReceipt(a,'alex',MUSIC_ACTIVITY_ID,start,start+120),false);
  assert.equal(routineReceipt(a,'alex',MUSIC_ACTIVITY_ID,start+130,start+230),true);
  assert.deepEqual(a.hobbyHabits.routineSamples.music,[{day:0,start:540000}]);
  assert.equal(routineReceipt(a,'alex',MUSIC_ACTIVITY_ID,1440+540,1440+640,true),false);
  const raw={...a.hobbyHabits,routineSamples:{music:[
    {day:0,start:540000},{day:0,start:670000},{day:1,start:1980000},{day:0,start:-1},
    {day:0,start:NaN}],unknown:[{day:0,start:1}]}};
  assert.deepEqual(restoreHobbyHabits(raw,'alex',1440+640).routineSamples,{music:[{day:0,start:540000}]});
  assert.equal(restoreHobbyHabits(raw,'alex',8*1440).routineSamples,undefined);
});

test('LP06 motive is a tie-break only, never overrides learned habit/time or inserts a lane',()=>{
 const now=3*1440+600;
 const actor={hobbyHabits:{schema:1,residentId:'alex',evidence:{music:[0,1,2]},
   lastStartByTag:{music:(2*1440+600)*1000}}};
 assert.deepEqual(rankResidentHobbies({},'alex',candidates,now,'drawing').map(x=>x.tag),['drawing','books','music']);
 assert.deepEqual(rankResidentHobbies(actor,'alex',candidates,now,'drawing').map(x=>x.tag),['music','drawing','books']);
 assert.deepEqual(rankResidentHobbies({},'alex',candidates.slice(0,2),now,'drawing'),candidates.slice(0,2));
 assert.deepEqual(rankResidentHobbies({},'alex',candidates,now),candidates);
});

import {residentHobbyAffinity,acquiredHobbyInterests,removeAcquiredHobby,residentHobbyReason} from '../src/hobby-habits.js';
import {createProfile} from '../src/trait-catalog.js';
import {newHousehold,loadHousehold,getActor,residentHobbyOpportunity} from '../src/household.js';
import {startAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
import {rememberAutonomyReason,currentAutonomyReason} from '../src/autonomy-reason.js';
import {readFileSync} from 'node:fs';
const neutralProfile=()=>createProfile(['temperament.calm','habits.neat']);
test('LP11 neutral voluntary completions acquire on five distinct NEW days, not old habits or repeats',()=>{
 const actor={personality:neutralProfile(),hobbyHabits:{schema:1,residentId:'alex',evidence:{music:[0,1,2,3]},lastStartByTag:{music:4920000}}};
 const profile=JSON.stringify(actor.personality);
 for(let d=4;d<=8;d++){
   const start=d*1440+540;
   assert.equal(routineReceipt(actor,'alex',MUSIC_ACTIVITY_ID,start,start+100),true);
   assert.equal(routineReceipt(actor,'alex',MUSIC_ACTIVITY_ID,start+120,start+220),true);
   assert.equal(residentHobbyAffinity(actor,'alex','music',start+220),d<8?0:.5);
 }
 assert.equal(JSON.stringify(actor.personality),profile);
 const now=20*1440;
 actor.hobbyHabits=restoreHobbyHabits(JSON.parse(JSON.stringify(actor.hobbyHabits)),'alex',now);
 assert.deepEqual(acquiredHobbyInterests(actor,'alex',now),[{tag:'music',label:'Музыка'}]);
 assert.equal(residentHobbyAffinity(actor,'mira','music',now),0);
 assert.equal(residentHobbyReason(actor,'alex','music',now),'learned-music');
 assert.equal(removeAcquiredHobby(actor,'alex','music',now),true);
 assert.equal(residentHobbyAffinity(actor,'alex','music',now),0);
 assert.equal(removeAcquiredHobby(actor,'alex','music',now),false);
 for(let d=20;d<=24;d++){
   const start=d*1440+540;
   assert.equal(routineReceipt(actor,'alex',MUSIC_ACTIVITY_ID,start,start+100),true);
   assert.equal(residentHobbyAffinity(actor,'alex','music',start+100),d<24?0:.5);
 }
});
test('LP11 automatic, explicit preferences, sparse days, wrong identity and future data cannot acquire',()=>{
 const actor={personality:neutralProfile()};
 for(let d=0;d<12;d+=3){
   const start=d*1440+540;
   assert.equal(routineReceipt(actor,'resident_3',MUSIC_ACTIVITY_ID,start,start+100),true);
   assert.equal(routineReceipt(actor,'resident_3',MUSIC_ACTIVITY_ID,start+200,start+300,true),false);
 }
 assert.equal(residentHobbyAffinity(actor,'resident_3','music',day(10)),0);
 const old=actor.hobbyHabits;actor.hobbyHabits={...old,experience:{music:{days:[100,101],acquiredAt:999999999}}};
 assert.equal(residentHobbyAffinity(actor,'resident_3','music',day(10)),0);
 actor.personality=createProfile(['temperament.calm','habits.neat'],{likes:['books'],dislikes:['music']});
 for(let d=11;d<16;d++)routineReceipt(actor,'resident_3',MUSIC_ACTIVITY_ID,d*1440+540,d*1440+640);
 assert.equal(residentHobbyAffinity(actor,'resident_3','music',day(15)+100),-1);
 assert.equal(residentHobbyAffinity(actor,'resident_3','books',day(15)+100),1);
});
test('LP11 persisted legacy actor interest, explicit taste priority and owner-scoped reason',()=>{
 const root=newHousehold(),actor=getActor(root,'alex');actor.personality=neutralProfile();
 for(let d=0;d<5;d++)routineReceipt(actor,'alex',MUSIC_ACTIVITY_ID,d*1440+540,d*1440+640);
 root.minutes=5*1440+600;actor.activitySession=null;
 const restored=loadHousehold(JSON.parse(JSON.stringify(root)));
 const a=getActor(restored,'alex');
 assert.equal(residentHobbyAffinity(a,'alex','music',restored.minutes),.5);
 a.personality=createProfile(['temperament.calm','habits.neat'],{likes:['books'],dislikes:[]});
 assert.deepEqual(rankResidentHobbies(a,'alex',[{tag:'music'},{tag:'books'}],restored.minutes).map(x=>x.tag),['books','music']);
 const action={automatic:true};a.action=action;
 assert.equal(rememberAutonomyReason(restored,'alex',action,residentHobbyReason(a,'alex','music',restored.minutes)),true);
 assert.match(currentAutonomyReason(restored,'alex',a),/новым увлечением/);
 a.personality=createProfile(['temperament.calm','habits.neat'],{likes:[],dislikes:['music']});
 assert.equal(residentHobbyAffinity(a,'alex','music',restored.minutes),-1);
});
test('LP11 adapters use native eligibility and remove with guarded save; no second executor',()=>{
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(game,/if\(!save\(true\)\)\{actor.hobbyHabits=before;return;\}/);
 assert.match(game,/renderLearnedInterests\(extraLearnedInterests,id\)/);
 assert.match(html,/id="mind-learned-interests"[^>]*hidden/);
 assert.equal(typeof residentHobbyOpportunity,'function');
 assert.equal(typeof startAdditionalResidentAutonomy,'function');
});
