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
