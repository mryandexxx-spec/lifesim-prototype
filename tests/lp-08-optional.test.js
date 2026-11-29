import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {bothHobbies,profile,restored} from './lp-03-b3-fixture.mjs';
import {getActor,residentOptionalDomainOrder,tryResidentOptionalActivity,
  residentHobbyOpportunity,chooseResidentAction} from '../src/household.js';
import {enqueueAction} from '../src/action-queue.js';

test('LP08B neutral order remains baseline; only explicit preferences change domain priority',()=>{
  assert.deepEqual(residentOptionalDomainOrder(profile([])),['garden','pool','hobby']);
  assert.deepEqual(residentOptionalDomainOrder(profile(['books'])),['hobby','garden','pool']);
  assert.deepEqual(residentOptionalDomainOrder(profile(['books','gardening'])),['garden','hobby','pool']);
  assert.deepEqual(residentOptionalDomainOrder(profile(['games'],['gardening'])),['pool','hobby','garden']);
});

test('LP08B actual free hobby admission for either legacy resident leaves unattempted outdoor slots untouched',()=>{
  const {root,items}=bothHobbies();
  for(const id of ['alex','mira']){
    const world=restored(root),actor=getActor(world,id);
    world.minutes=world.otherSim.minutes=900;
    actor.mind.wish=null;actor.personality=profile(['books','music']);
    const garden=JSON.stringify(world.gardenRoutine),pool=JSON.stringify(world.poolAutoRoutine),wallet=world.shop.credits;
    const peer=id==='alex'?'mira':'alex';
    const book=residentHobbyOpportunity(world,id);
    assert.equal(book?.targetInstanceId,items.books);
    assert.ok(chooseResidentAction(world,book.actionId,false,peer,items.books,book.activityId,book.contentId));
    const actual=tryResidentOptionalActivity(world,id,(domain,plan)=>{
      assert.equal(domain,'hobby');assert.equal(plan.targetInstanceId,items.music);
      return chooseResidentAction(world,plan.actionId,true,id,plan.targetInstanceId,plan.activityId,plan.contentId);
    });
    assert.equal(actual,'hobby');assert.equal(actor.action?.id,'music');assert.equal(actor.action?.automatic,true);
    assert.equal(JSON.stringify(world.gardenRoutine),garden);
    assert.equal(JSON.stringify(world.poolAutoRoutine),pool);
    assert.equal(world.shop.credits,wallet);
    assert.equal(getActor(restored(world),id).action?.targetInstanceId,items.music);
  }
});

test('LP08B critical care, pause, disabled autonomy and manual FIFO block optional domain attempts without slot consumption',()=>{
  const {root}=bothHobbies();
  for(const id of ['alex','mira'])for(const block of ['care','pause','disabled','fifo']){
    const world=restored(root),actor=getActor(world,id);
    world.minutes=world.otherSim.minutes=900;
    actor.mind.wish=null;actor.personality=profile(['books']);
    if(block==='care')actor.needs.hunger=5;
    if(block==='pause')world.paused=true;
    if(block==='disabled')world.autonomy.enabled=false;
    if(block==='fifo')enqueueAction(world.actionQueues,id,{type:'object',actionId:'sofa'});
    const before=JSON.stringify(world);
    assert.equal(tryResidentOptionalActivity(world,id,()=>{throw Error('unexpected admission');}),null);
    assert.equal(JSON.stringify(world),before);
  }
});

test('LP08B scene dispatch calls the shared arbiter and preserves native admissions and receipts',()=>{
  const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  const start=source.indexOf('tryResidentOptionalActivity(game,residentId,(domain,opportunity)=>{');
  assert.ok(start>=0,'real frame dispatch must use the shared arbiter');
  const end=source.indexOf('\n            });',start);
  assert.ok(end>start);
  const dispatch=source.slice(start,end);
  assert.match(dispatch,/beginGardenAction\(residentId,opportunity\.instanceId,'water',false,true\)/);
  assert.match(dispatch,/beginPoolSwim\(game,residentId,opportunity\)/);
  assert.match(dispatch,/recordResidentPoolStart\(game,residentId\)/);
  assert.match(dispatch,/beginAction\(hobby\.actionId,true,residentId,false,hobby\.targetInstanceId/);
  assert.match(source.slice(start-450,start),/else if\(!idea&&!socialIdea\)/);
});
