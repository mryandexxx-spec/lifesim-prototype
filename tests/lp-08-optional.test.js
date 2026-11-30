import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {bothHobbies,profile,restored} from './lp-03-b3-fixture.mjs';
import {getActor,residentOptionalDomainOrder,tryResidentOptionalActivity,
  residentHobbyOpportunity,chooseResidentAction,preferredSoloHobbyBeforeTalk,residentGardenOpportunity,residentPoolOpportunity} from '../src/household.js';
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
  const start=source.indexOf('tryResidentOptionalActivity(game,residentId,(domain,opportunity,memoryReason)=>{');
  assert.ok(start>=0,'real frame dispatch must use the shared arbiter');
  const end=source.indexOf('\n            });',start);
  assert.ok(end>start);
  const dispatch=source.slice(start,end);
  assert.match(dispatch,/beginGardenAction\(residentId,opportunity\.instanceId,'water',false,true\)/);
  assert.match(dispatch,/beginPoolSwim\(game,residentId,opportunity\)/);
  assert.match(dispatch,/recordResidentPoolStart\(game,residentId\)/);
  assert.match(dispatch,/return startSoloHobby\(opportunity\)/);
  assert.match(source,/const startSoloHobby=hobby=>\{\s*if\(!beginAction\(hobby\.actionId,true,residentId,false,hobby\.targetInstanceId/);
  assert.match(source,/const solo=preferredSoloHobbyBeforeTalk\(game,residentId,socialIdea\);\s*if\(solo&&startSoloHobby\(solo\)\)continue;\s*if\(socialIdea\)/);
  assert.match(source.slice(start-450,start),/else if\(!idea&&!socialIdea\)/);
});

import {createProfile} from '../src/trait-catalog.js';
import {markAcquainted,observePairViews} from '../src/social-graph.js';
import {autonomousSocialChoice,startSocial} from '../src/relationships.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {gardenApproach} from '../src/gardening.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {beginPoolSwim} from '../src/pool-swim-runtime.js';
import {recordAutonomousPoolStart} from '../src/pool-autonomy.js';

function readyOptional(world,id,minutes,personality){
  world.minutes=world.otherSim.minutes=minutes;
  for(const who of ['alex','mira']){
    const actor=getActor(world,who);
    Object.assign(actor.needs,{energy:95,hunger:95,bladder:95,hygiene:95,social:95,fun:70});
    actor.mind.wish=null;actor.mind.mood.value=85;
    actor.autonomy.nextAt=0;actor.action=null;
  }
  getActor(world,id).personality=personality;
  world.kitchen.dirtyDishes=0;
}
function admitHobby(world,id,plan){
  return chooseResidentAction(world,plan.actionId,true,id,plan.targetInstanceId,plan.activityId,plan.contentId);
}
test('LP08B3 real ordinary social opportunity may yield to liked solo hobby without touching social receipts',()=>{
  const {root,items}=bothHobbies();
  for(const id of ['alex','mira']){
    const world=restored(root),actor=getActor(world,id),peer=id==='alex'?'mira':'alex';
    readyOptional(world,id,900,createProfile(['temperament.cheerful','social.outgoing'],{likes:['books'],dislikes:[]}));
    actor.needs.fun=55;
    world.relationship.nextSocialAt=0;
    markAcquainted(world.socialGraph,'alex','mira',480);
    const views={alex:{friendship:95,trust:90,tension:0},mira:{friendship:95,trust:90,tension:0}};
    observePairViews(world.socialGraph,'alex','mira',views);
    for(const who of ['alex','mira'])Object.assign(world.relationship.views[who],views[who]);
    const idea=autonomousSocialChoice(world,id);
    assert.equal(idea,'talk','actual canonical ordinary invitation in qualified context');
    const before=JSON.stringify(world),plan=preferredSoloHobbyBeforeTalk(world,id,idea);
    assert.equal(plan?.targetInstanceId,items.books);
    assert.equal(JSON.stringify(world),before);
    for(const special of ['argue',{kind:'talk',type:'branch',actionId:'friend.confide'},{kind:'talk',type:'shared'}])
      assert.equal(preferredSoloHobbyBeforeTalk(world,id,special),null);
    getActor(world,peer).needs.social=64;
    assert.equal(preferredSoloHobbyBeforeTalk(world,id,autonomousSocialChoice(world,id)),null);
    getActor(world,peer).needs.social=95;
    actor.personality=createProfile(['temperament.cheerful','social.outgoing'],{likes:['books','socializing'],dislikes:[]});
    assert.equal(preferredSoloHobbyBeforeTalk(world,id,autonomousSocialChoice(world,id)),null);
    actor.personality=createProfile(['temperament.cheerful','social.outgoing'],{likes:['books'],dislikes:[]});
    const oldGraph=JSON.stringify(world.socialGraph),oldRelationship=JSON.stringify(world.relationship);
    assert.ok(admitHobby(world,id,plan));
    assert.equal(actor.action?.automatic,true);
    assert.equal(JSON.stringify(world.socialGraph),oldGraph);
    assert.equal(JSON.stringify(world.relationship),oldRelationship);
    assert.equal(world.socialAction,null);
  }
});
test('LP08B3 a real pool and liked hobby compete on identical world/clock, native swim admission owns the receipt',()=>{
  const {root,items}=bothHobbies(),id='alex',cell=outdoorCellAt(18.25,8.25);
  root.world.outdoors={...root.world.outdoors,revision:root.world.outdoors.revision+1,
    pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>cell+Math.floor(i/4)*64+i%4)}],
    poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}]};
  const likes=profile(['books','games']);
  let qualified=null;
  for(let day=0;day<7&&!qualified;day++)for(const hour of [9,12,15,18]){
    const world=restored(root);readyOptional(world,id,day*1440+hour*60,likes);
    if(residentHobbyOpportunity(world,id)&&residentPoolOpportunity(restored(world),id)){qualified=world;break;}
  }
  assert.ok(qualified,'both real proposals in a deterministic eligible slot');
  const swim=restored(qualified);readyOptional(swim,id,qualified.minutes,likes);
  const gardenBefore=JSON.stringify(swim.gardenRoutine),wallet=swim.shop.credits;
  assert.equal(tryResidentOptionalActivity(swim,id,(domain,plan)=>{
    assert.equal(domain,'pool');
    const native=beginPoolSwim(swim,id,plan);assert.ok(native);
    native.action.automatic=true;assert.ok(recordAutonomousPoolStart(swim,id));return true;
  }),'pool');
  assert.equal(swim.action.id,'swim');assert.equal(swim.poolAutoRoutine.byResident.alex.count,1);
  assert.equal(swim.shop.credits,wallet);
  assert.equal(restored(swim).poolAutoRoutine.byResident.alex.count,1);
  assert.equal(JSON.stringify(swim.gardenRoutine),gardenBefore);
  const book=restored(qualified);readyOptional(book,id,qualified.minutes,profile(['books'],['games']));
  const poolBefore=JSON.stringify(book.poolAutoRoutine);
  assert.equal(tryResidentOptionalActivity(book,id,(domain,plan)=>{
    assert.equal(domain,'hobby');assert.equal(plan.targetInstanceId,items.books);return admitHobby(book,id,plan);
  }),'hobby');
  assert.equal(JSON.stringify(book.poolAutoRoutine),poolBefore);
});
test('LP08B3 real garden opportunity rejected by admission falls through to real hobby without reroll or reward',()=>{
  const {root,items}=bothHobbies(),id='alex';
  const edit=previewOutdoorFeatureEdit(root,{operation:'place',itemId:'garden.herb.mint',pose:{x:19,z:8,yaw:0}});
  assert.ok(edit.ok,edit.reason);const committed=commitOutdoorFeatureEdit(root,edit);assert.ok(committed.ok,committed.reason);
  const seeded=committed.root,gardenId=seeded.world.outdoors.features.find(x=>x.itemId==='garden.herb.mint').instanceId;
  const goal=gardenApproach(seeded.world,gardenId,seeded.position);assert.ok(goal);
  seeded.position={...goal.goal};
  let qualified=null;
  for(let day=0;day<7&&!qualified;day++)for(const hour of [9,12,15,18]){
    const world=restored(seeded);readyOptional(world,id,day*1440+hour*60,profile(['books','gardening']));
    if(residentHobbyOpportunity(world,id)&&residentGardenOpportunity(restored(world),id)){qualified=world;break;}
  }
  assert.ok(qualified,'garden and hobby qualified on same physical world');
  const world=qualified,before=JSON.stringify(world.world.outdoors.gardens[gardenId]),wallet=world.shop.credits,attempts=[];
  const selected=tryResidentOptionalActivity(world,id,(domain,plan)=>{
    attempts.push(domain);
    if(domain==='garden'){assert.equal(plan.instanceId,gardenId);return false;}
    assert.equal(domain,'hobby');assert.equal(plan.targetInstanceId,items.books);return admitHobby(world,id,plan);
  });
  assert.equal(selected,'hobby');assert.deepEqual(attempts,['garden','hobby']);
  assert.equal(world.gardenRoutine.byResident.alex.count,0);
  assert.equal(world.gardenRoutine.byResident.alex.lastSlot,Math.floor(world.minutes/180));
  assert.equal(JSON.stringify(world.world.outdoors.gardens[gardenId]),before);
  assert.equal(world.shop.credits,wallet);
  assert.equal(residentGardenOpportunity(restored(world),id),null);
});
