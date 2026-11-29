import test from 'node:test';
import assert from 'node:assert/strict';
import {bothHobbies,profile,restored} from './lp-03-b3-fixture.mjs';
import {getActor,residentHobbyOpportunity,chooseResidentAction} from '../src/household.js';
import {hireCareer} from '../src/career-state.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {MUSIC_ACTIVITY_ID,MUSIC_CONTENT_IDS} from '../src/hobby-reading.js';

test('LP-03B3 heldout same world, both profiles, preference order and real occupied station fallback',()=>{
 const {root,items}=bothHobbies();
 for(const id of ['alex','mira']){
  const peer=id==='alex'?'mira':'alex';
  for(const [likes,dislikes,expected] of [
    [['books'],['music'],'books'],[['music'],['books'],'music'],
    [['books','music'],[],'books'],[['music','books'],[],'books'],
    [[],['music','books'],null]
  ]){
    const world=restored(root),actor=getActor(world,id);
    actor.personality=profile(likes,dislikes);
    const before=JSON.stringify(world),plan=residentHobbyOpportunity(world,id);
    assert.equal(plan?.targetInstanceId??null,expected===null?null:items[expected],id+' '+likes);
    assert.equal(JSON.stringify(world),before);
  }
  const world=restored(root),actor=getActor(world,id);
  actor.personality=profile(['books','music']);
  const book=residentHobbyOpportunity(world,id);
  assert.equal(book?.targetInstanceId,items.books);
  assert.ok(chooseResidentAction(world,book.actionId,false,peer,items.books,book.activityId,book.contentId));
  const alternative=residentHobbyOpportunity(world,id);
  assert.equal(alternative?.targetInstanceId,items.music);
  assert.ok(chooseResidentAction(world,'music',false,id,items.music,MUSIC_ACTIVITY_ID,MUSIC_CONTENT_IDS[0]));
  assert.equal(residentHobbyOpportunity(world,id),null);
  const loaded=restored(world);
  assert.equal(getActor(loaded,id).action?.targetInstanceId,items.music);
  assert.equal(getActor(loaded,peer).action?.targetInstanceId,items.books);
 }
});
test('LP-03B3 exact shift buffer and recovery veto for either resident, not an arbitrary timestamp',()=>{
 const {root,items}=bothHobbies();
 for(const id of ['alex','mira']){
   const world=restored(root),actor=getActor(world,id);
   actor.personality=profile(['music']);
   world.careerSystem=hireCareer(world.careerSystem,id,'art-studio',world.minutes,{rankSchedules:true});
   const shift=nextCareerShift(world.calendar,world.careerSystem.byResident[id],world.minutes);
   assert.ok(shift);
   const setTime=minutes=>{world.minutes=minutes;world.otherSim.minutes=minutes;};
   setTime(shift.start-120);
   // Wish-driven care is separately allowed to take precedence. Clear this
   // synthetic fixture's wish at both matched times, not the production policy.
   actor.mind.wish=null;
   assert.equal(residentHobbyOpportunity(world,id)?.targetInstanceId,items.music);
   setTime(shift.start-119);
   assert.equal(residentHobbyOpportunity(world,id),null);
   setTime(shift.start-120);
   actor.workRecovery={until:world.minutes+1};
   assert.equal(residentHobbyOpportunity(world,id),null);
 }
});

test('LP05 same legal physical lanes, actor-specific time context and manual/work/care veto preserved',()=>{
 const {root,items}=bothHobbies();
 for(const id of ['alex','mira']){
   const world=restored(root),actor=getActor(world,id);
   actor.personality=profile(['books','music']);actor.mind.wish=null;
   const byTag=id==='alex'?{books:540,music:1020}:{books:1020,music:540};
   const samples=Object.fromEntries(Object.entries(byTag).map(([tag,phase])=>
     [tag,[0,1,2].map(day=>({day,start:(day*1440+phase)*1000}))]));
   actor.hobbyHabits={schema:1,residentId:id,evidence:{books:[0,1,2],music:[0,1,2]},
     lastStartByTag:Object.fromEntries(Object.entries(samples).map(([tag,s])=>[tag,s[2].start])),
     routineSamples:samples};
   const time=phase=>{world.minutes=3*1440+phase;world.otherSim.minutes=world.minutes;};
   time(540);
   assert.equal(residentHobbyOpportunity(world,id)?.targetInstanceId,items[id==='alex'?'books':'music']);
   time(1020);
   assert.equal(residentHobbyOpportunity(world,id)?.targetInstanceId,items[id==='alex'?'music':'books']);
   actor.needs.hunger=10;
   assert.equal(residentHobbyOpportunity(world,id),null);
   actor.needs.hunger=95;actor.workRecovery={until:world.minutes+1};
   assert.equal(residentHobbyOpportunity(world,id),null);
   delete actor.workRecovery;
   const reloaded=restored(world),loaded=getActor(reloaded,id);
   assert.deepEqual(loaded.hobbyHabits,actor.hobbyHabits);
   // Restored wish may legitimately preempt optional leisure.
   loaded.mind.wish=null;
   assert.equal(residentHobbyOpportunity(reloaded,id)?.targetInstanceId,items[id==='alex'?'music':'books']);
 }
});

import {chooseAspiration} from '../src/life-aspirations.js';
import {d2Seed} from './lp-03-d2-fixture.mjs';
test('LP06 existing physical creative lane responds to a chosen aspiration without creating art or spending',()=>{
 const root=d2Seed(2);
 const actor=getActor(root,'mira');
 actor.personality=profile(['books','drawing']);actor.mind.wish=null;
 root.minutes=root.otherSim.minutes=900;
 assert.equal(residentHobbyOpportunity(root,'mira')?.actionId,'hobby');
 assert.ok(chooseAspiration(root,'mira','creative'));
 const before=JSON.stringify(root);
 const plan=residentHobbyOpportunity(root,'mira');
 assert.equal(plan?.actionId,'paint');
 assert.equal(plan.paintMode,'practice');
 assert.equal(plan.paintExpectedPrice,0);
 assert.equal(JSON.stringify(root),before);
 actor.personality=profile(['books'],['drawing']);
 assert.equal(residentHobbyOpportunity(root,'mira')?.actionId,'hobby');
 actor.needs.hunger=10;
 assert.equal(residentHobbyOpportunity(root,'mira'),null);
});
