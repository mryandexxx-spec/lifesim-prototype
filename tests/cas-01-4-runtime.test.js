import test from 'node:test';
import assert from 'node:assert/strict';
import {SAVE_KEY,newGame} from '../src/simulation.js';
import {newHousehold,loadHousehold,tickHousehold,getActor,
  furnitureAvailable,bedSlotFor} from '../src/household.js';
import {enqueueAction,pendingActions,blockedActions} from '../src/action-queue.js';
import {findPath,isClearLine,isWalkable,ACTOR_RADIUS,nearestWalkable}
  from '../src/navigation.js';
import {resolveActionFurniture} from '../src/furniture-catalog.js';
import {residentIdsForSimulation,residentCollisionFree,residentSegmentClear,
  savedAdditionalActor} from '../src/resident-activity-runtime.js';
import {restorePopulation,PopulationSaveError} from '../src/resident-population.js';

const clone=x=>JSON.parse(JSON.stringify(x));
import {withPopulation,d2Seed,assignD2Tastes} from './lp-03-d2-fixture.mjs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const action=(root,id)=>getActor(root,id)?.action;

test('CAS-01.4 old v1 household stays two-person, same SAVE_KEY and unknown IDs fail closed',()=>{
  const original=newHousehold();
  const saved=clone(original);
  const restored=loadHousehold(saved);
  assert.deepEqual(residentIdsForSimulation(restored),['alex','mira']);
  assert.equal(Object.hasOwn(restored,'population'),false);
  assert.deepEqual(Object.keys(restored.actionQueues.byResident),['alex','mira']);
  assert.equal(getActor(restored,'ghost'),null);
  assert.equal(getActor(restored,'resident_3'),null);
  tickHousehold(restored,1);
  assert.equal(SAVE_KEY,'lifesim.room01.v1');
  assert.equal(restored.version,1);
  assert.equal(original.minutes+1,restored.minutes);
  assert.equal(Object.hasOwn(restored,'population'),false);
});

test('CAS-01.4 restores four stable IDs and isolated FIFOs without another shared clock',()=>{
  const root=withPopulation();
  assert.deepEqual(residentIdsForSimulation(root),
    ['alex','mira','resident_3','resident_4']);
  assert.deepEqual(Object.keys(root.actionQueues.byResident),
    ['alex','mira','resident_3','resident_4']);
  const a=getActor(root,'resident_3'),b=getActor(root,'resident_4');
  assert.equal(a,savedAdditionalActor(root,'resident_3'));
  assert.equal(b,savedAdditionalActor(root,'resident_4'));
  assert.notEqual(a,b);
  assert.notEqual(a,root);
  assert.equal(a.personality.name,'Вера');
  assert.equal(getActor(root,'resident_5'),null);
  const at=root.minutes,first=a.needs.hunger,second=b.needs.hunger;
  tickHousehold(root,.5);
  assert.equal(root.minutes,at+.5);
  assert.equal(a.minutes,root.minutes);
  assert.equal(b.minutes,root.minutes);
  assert.ok(a.needs.hunger<first);
  assert.ok(b.needs.hunger<second);
  assert.deepEqual(Object.keys(root.actionQueues.byResident),
    ['alex','mira','resident_3','resident_4']);
});

test('CAS-01.4 FIFO dispatches one per resident and does not skip a waiting head',()=>{
  const root=withPopulation();
  const p=nearestWalkable({x:-2.3,z:3.15},root.world);
  assert.ok(findPath(getActor(root,'resident_3').position,p,root.world));
  const first=enqueueAction(root.actionQueues,'resident_3',{type:'move',x:p.x,z:p.z});
  const second=enqueueAction(root.actionQueues,'resident_3',{type:'object',actionId:'sofa'});
  const other=enqueueAction(root.actionQueues,'resident_4',{type:'object',actionId:'fridge'});
  assert.ok(first&&second&&other);
  assert.deepEqual([first.seq,second.seq,other.seq],[1,2,3]);
  tickHousehold(root,.1);
  assert.equal(action(root,'resident_3')?.id,'move');
  assert.equal(action(root,'resident_4')?.id,'fridge');
  assert.deepEqual(pendingActions(root.actionQueues,'resident_3').map(a=>a.seq),[2]);
  assert.equal(pendingActions(root.actionQueues,'resident_4').length,0);
  let observedSecond=false;
  for(let k=0;k<30;k++){
    tickHousehold(root,.2);
    if(action(root,'resident_3')?.id==='sofa'){observedSecond=true;break;}
  }
  assert.equal(observedSecond,true,'next head starts only after first move finishes');
  assert.equal(pendingActions(root.actionQueues,'resident_3').length,0);
});

test('CAS-01.4 same sofa has one owner, blocked task remains FIFO, legacy actor sees reservation',()=>{
  const root=withPopulation();
  const sofa=resolveActionFurniture(root.world,'sofa');
  assert.ok(sofa);
  enqueueAction(root.actionQueues,'resident_3',{type:'object',actionId:'sofa',targetInstanceId:sofa.instanceId});
  enqueueAction(root.actionQueues,'resident_4',{type:'object',actionId:'sofa',targetInstanceId:sofa.instanceId});
  tickHousehold(root,.1);
  assert.equal(action(root,'resident_3')?.id,'sofa');
  assert.equal(action(root,'resident_4'),null);
  assert.equal(pendingActions(root.actionQueues,'resident_4').length,1);
  assert.equal(furnitureAvailable(root,'sofa','alex',sofa.instanceId),false);
  getActor(root,'resident_3').action=null;
  tickHousehold(root,.1);
  assert.equal(action(root,'resident_4')?.id,'sofa');
  assert.equal(pendingActions(root.actionQueues,'resident_4').length,0);
  assert.equal(furnitureAvailable(root,'sofa','alex',sofa.instanceId),false);
});

test('CAS-01.4 bedside occupancy stays per physical bed and side for up to four adults',()=>{
  const root=withPopulation();
  const bed=resolveActionFurniture(root.world,'bed');
  assert.ok(bed);
  enqueueAction(root.actionQueues,'resident_3',{type:'object',actionId:'bed',targetInstanceId:bed.instanceId});
  enqueueAction(root.actionQueues,'resident_4',{type:'object',actionId:'bed',targetInstanceId:bed.instanceId});
  tickHousehold(root,.1);
  assert.equal(action(root,'resident_3')?.id,'bed');
  assert.equal(action(root,'resident_4')?.id,'bed');
  assert.notEqual(action(root,'resident_3').bedSlot,action(root,'resident_4').bedSlot);
  assert.equal(bedSlotFor(root,'alex',bed.instanceId),null);
  assert.equal(furnitureAvailable(root,'bed','mira',bed.instanceId),false);
});

test('CAS-01.4 shared fridge reservation blocks both second extra and legacy resident',()=>{
  const root=withPopulation();
  const fridge=resolveActionFurniture(root.world,'fridge');
  assert.ok(fridge);
  enqueueAction(root.actionQueues,'resident_3',{type:'object',actionId:'fridge'});
  enqueueAction(root.actionQueues,'resident_4',{type:'object',actionId:'fridge'});
  tickHousehold(root,.1);
  assert.equal(action(root,'resident_3')?.id,'fridge');
  assert.equal(action(root,'resident_4'),null);
  assert.equal(pendingActions(root.actionQueues,'resident_4').length,1);
  assert.equal(furnitureAvailable(root,'fridge','alex',fridge.instanceId),false);
  assert.equal(furnitureAvailable(root,'cook','alex'),false);
  getActor(root,'resident_3').action=null;
  tickHousehold(root,.1);
  assert.equal(action(root,'resident_4')?.id,'fridge');
});

test('CAS-01.4 A* movement never crosses furniture or another resident collision disc',()=>{
  const root=withPopulation();
  const id='resident_3',actor=getActor(root,id);
  // A nearby genuinely free endpoint must complete; a crowded long corridor
  // is permitted to wait rather than intersect other actors.
  const goal=nearestWalkable({x:-2.3,z:3.15},root.world);
  assert.ok(findPath(actor.position,goal,root.world));
  const task=enqueueAction(root.actionQueues,id,{type:'move',x:goal.x,z:goal.z});
  assert.ok(task);
  tickHousehold(root,.1);
  assert.equal(action(root,id)?.id,'move');
  let advanced=false;
  for(let k=0;k<60;k++){
    const before={...actor.position};
    tickHousehold(root,.25);
    assert.equal(isWalkable(actor.position.x,actor.position.z,root.world),true);
    assert.ok(isClearLine(before,actor.position,root.world),'walking through static furniture');
    assert.equal(residentCollisionFree(root,id,actor.position),true,'overlap with another resident');
    if(dist(before,actor.position)>.001)advanced=true;
    if(!actor.action)break;
  }
  assert.equal(advanced,true,'A* route made physical progress');
  assert.ok(dist(actor.position,goal)<.07,'reached precise goal');
});

test('CAS-01.4 distant route stays safe if a person blocks the corridor',()=>{
  const root=withPopulation();
  const id='resident_3',actor=getActor(root,id);
  const goal=nearestWalkable({x:4.5,z:-2.75},root.world);
  assert.ok(findPath(actor.position,goal,root.world),'static A* route exists');
  assert.ok(enqueueAction(root.actionQueues,id,{type:'move',x:goal.x,z:goal.z}));
  tickHousehold(root,.1);
  let progressed=false;
  for(let k=0;k<80;k++){
    const before={...actor.position};
    tickHousehold(root,.25);
    assert.ok(isClearLine(before,actor.position,root.world),
      'no static obstacle may be crossed, including along a detour');
    assert.equal(residentCollisionFree(root,id,actor.position),true,
      'a queued route may wait, but never tunnel through another resident');
    if(dist(before,actor.position)>.001)progressed=true;
    if(!actor.action)break;
  }
  assert.equal(progressed,true,'route must at least approach the obstruction');
  if(!actor.action&&dist(actor.position,goal)>=.07){
    // QSK-07 deliberately recovers persistent 2–4 person deadlocks without
    // pretending the character has arrived. The manual intent MUST remain
    // saved for explicit retry, never disappear or award completion.
    const preserved=blockedActions(root.actionQueues,id).filter(entry=>
      entry.type==='move'&&entry.blockedReason==='unreachable-route'&&
      dist(entry,goal)<.08);
    assert.equal(preserved.length,1,
      'a blocked movement may end only by preserving the exact intent for retry');
  }
});

test('CAS-01.4 overlapping saved spawns are repaired on first tick, not during atomic preflight',()=>{
  const root=withPopulation();
  const a=getActor(root,'resident_3'),b=getActor(root,'resident_4');
  const shared={...root.position};
  a.position={...shared};b.position={...shared};
  const saved=clone(root),restored=loadHousehold(saved);
  assert.deepEqual(restored.population,saved.population,'load/preflight is byte-safe');
  tickHousehold(restored,.1);
  const r3=getActor(restored,'resident_3'),r4=getActor(restored,'resident_4');
  assert.ok(dist(r3.position,restored.position)>=ACTOR_RADIUS*2-.03);
  assert.ok(dist(r4.position,restored.position)>=ACTOR_RADIUS*2-.03);
  assert.ok(dist(r3.position,r4.position)>=ACTOR_RADIUS*2-.03);
  assert.equal(isWalkable(r3.position.x,r3.position.z,restored.world),true);
  assert.equal(isWalkable(r4.position.x,r4.position.z,restored.world),true);
  assert.equal(residentSegmentClear(restored,'alex',restored.position,r3.position,
    {additionalOnly:true}),false,'legacy paths see extra collision discs');
});

test('CAS-01.4 dwelling membership keeps off-lot fourth record and its queue inert',()=>{
  const root=withPopulation({fourthAtHome:false});
  const fourth=getActor(root,'resident_4');
  const initial=clone(fourth);
  assert.deepEqual(residentIdsForSimulation(root),['alex','mira','resident_3']);
  enqueueAction(root.actionQueues,'resident_4',{type:'move',x:1,z:2});
  tickHousehold(root,1);
  assert.deepEqual(clone(fourth),initial,'remote residents never tick on the home lot');
  assert.equal(pendingActions(root.actionQueues,'resident_4').length,1);
});

test('CAS-01.4 running action survives v1 save/reload; malformed action fails closed',()=>{
  const root=withPopulation();
  const sofa=resolveActionFurniture(root.world,'sofa');
  enqueueAction(root.actionQueues,'resident_3',{type:'object',actionId:'sofa',targetInstanceId:sofa.instanceId});
  tickHousehold(root,.1);
  assert.equal(action(root,'resident_3')?.id,'sofa');
  const snapshot=clone(root);
  const restored=loadHousehold(snapshot);
  assert.deepEqual(restored.population,snapshot.population);
  assert.equal(action(restored,'resident_3')?.targetInstanceId,sofa.instanceId);
  assert.deepEqual(restorePopulation(restored.population),restored.population);
  const invalid=clone(snapshot);
  invalid.population.residentsById.resident_3.actor.action={id:'cook',phase:'using',
    elapsed:0,automatic:false,targetInstanceId:'home-fridge-1'};
  assert.throws(()=>loadHousehold(invalid),PopulationSaveError);
  assert.equal(SAVE_KEY,'lifesim.room01.v1');
});

// Deterministic open three-metre lane with clearance on both sides. Fixture
// selection uses only static walkability, never the candidate avoidance result.
function openLane(world){
  for(let x=4;x<=10;x+=.5)for(let z=-2;z<=2;z+=.5){
    const from={x,z},goal={x:x+2.6,z},peer={x:x+1.3,z};
    if(![-.9,0,.9].every(d=>isClearLine({x,z:z+d},{x:x+2.6,z:z+d},world)))continue;
    if(![x,x+1.3,x+2.6].every(xx=>isClearLine({x:xx,z:z-.9},{x:xx,z:z+.9},world)))continue;
    return {from,goal,peer};
  }
  throw Error('starter lot has no open lane fixture');
}

test('extra resident walks around a stationary peer in a real household tick, preserving player intent',()=>{
  const root=withPopulation(),id='resident_3',actor=getActor(root,id),peer=getActor(root,'resident_4');
  const lane=openLane(root.world);
  actor.position={...lane.from};peer.position={...lane.peer};
  const placed=[lane.from,lane.goal,lane.peer];
  for(const legacy of [root,root.otherSim]){
    let point=null;
    for(let x=-4;x<4&&!point;x+=.5)for(let z=-3;z<3&&!point;z+=.5){
      const p={x,z};if(isWalkable(x,z,root.world)&&placed.every(q=>dist(p,q)>2))point=p;
    }
    assert.ok(point);legacy.position=point;legacy.action=null;placed.push(point);
  }
  const command=enqueueAction(root.actionQueues,id,{type:'move',x:lane.goal.x,z:lane.goal.z});
  assert.ok(command);
  const destination={x:command.x,z:command.z};
  let movedAround=false;
  for(let n=0;n<100;n++){
    const before={...actor.position};
    tickHousehold(root,.3);
    assert.ok(isClearLine(before,actor.position,root.world));
    assert.ok(residentSegmentClear(root,id,before,actor.position),'no peer tunneling or snap');
    assert.ok(residentCollisionFree(root,id,actor.position));
    if(Math.abs(actor.position.z-lane.from.z)>.4)movedAround=true;
    if(!actor.action&&!pendingActions(root.actionQueues,id).length)break;
  }
  assert.ok(movedAround,'must bypass, not pass through or give up');
  assert.ok(dist(actor.position,destination)<.065,'exact manual destination reached');
  assert.deepEqual(peer.position,lane.peer,'no forced movement of blocker');
  assert.deepEqual(blockedActions(root.actionQueues,id),[]);
  assert.equal(root.version,1);
});


// LP03-C1: actual extra-resident A* and canonical activity use; no modeled arrival.
import {MUSIC_ACTIVITY_ID,MUSIC_DANCE_ACTIVITY_ID,MUSIC_CONTENT_IDS} from '../src/hobby-reading.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {createProfile} from '../src/trait-catalog.js';
import {cancelAdditionalResidentAction,startAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
function musicFixture(){
  const root=withPopulation();
  const placement=findMarketPlacement(root.world.furniture,root.shop,'music.starter');
  assert.ok(placement);
  const bought=buyMarketItem(root.world.furniture,root.shop,'music.starter',placement);
  assert.ok(bought.ok);
  root.world.furniture=bought.world;root.shop=bought.shop;
  const station=resolveActionFurniture(root.world,'music');
  assert.ok(station);
  return {root,station};
}
const listeningCommand=station=>({type:'activity',activityId:MUSIC_ACTIVITY_ID,
  contentId:MUSIC_CONTENT_IDS[0],targetInstanceId:station.instanceId});
test('LP03 C1 both extra IDs walk, listen, reload and complete without XP or expense',()=>{
  for(const id of ['resident_3','resident_4']){
    let {root,station}=musicFixture();
    let actor=getActor(root,id);
    actor.needs.fun=45;
    actor.skills={schema:1,xpById:{music:10}};
    const skills=clone(actor.skills),wallet=root.shop.credits;
    assert.ok(enqueueAction(root.actionQueues,id,listeningCommand(station)));
    tickHousehold(root,.1);
    assert.equal(actor.action?.id,'music');
    assert.equal(actor.action.phase,'walking');
    assert.equal(actor.activitySession.actorId,id);
    assert.equal(furnitureAvailable(root,'music','alex',station.instanceId),false);
    for(let i=0;i<200&&actor.action?.phase==='walking';i++)tickHousehold(root,.25);
    assert.equal(actor.action?.phase,'using');
    tickHousehold(root,5);
    assert.ok(actor.activitySession.elapsed>=5);
    root=loadHousehold(clone(root));actor=getActor(root,id);
    assert.equal(actor.action?.id,'music');
    for(let i=0;i<40&&actor.action;i++)tickHousehold(root,1);
    assert.equal(actor.action,null);
    assert.equal(actor.activitySession,null);
    assert.equal(actor.event,'Слушать музыку — готово');
    assert.ok(actor.needs.fun>45);
    assert.deepEqual(actor.skills,skills);
    assert.equal(root.shop.credits,wallet);
  }
});
test('LP03 C1 extra stereo is exclusive, manual FIFO and cancel release it',()=>{
  const {root,station}=musicFixture(),cmd=listeningCommand(station);
  assert.ok(enqueueAction(root.actionQueues,'resident_3',cmd));
  assert.ok(enqueueAction(root.actionQueues,'resident_4',cmd));
  tickHousehold(root,.1);
  assert.equal(getActor(root,'resident_3').action?.id,'music');
  assert.equal(getActor(root,'resident_4').action,null);
  assert.equal(pendingActions(root.actionQueues,'resident_4').length,1);
  assert.ok(cancelAdditionalResidentAction(root,'resident_3'));
  assert.equal(getActor(root,'resident_3').activitySession,null);
  tickHousehold(root,.1);
  assert.equal(getActor(root,'resident_4').action?.id,'music');
});
test('LP03 C1 only liked music in healthy spare time; manual FIFO veto',()=>{
  const {root,station}=musicFixture(),id='resident_3',actor=getActor(root,id);
  root.minutes=12*60;root.autonomy.enabled=true;actor.autonomy.enabled=true;actor.autonomy.nextAt=0;
  Object.assign(actor.needs,{energy:80,hunger:85,bladder:85,hygiene:85,social:85,fun:70});
  actor.mind.mood.value=75;actor.mind.wish=null;
  actor.personality=createProfile(['habits.neat','coordination.agile'],{likes:[],dislikes:['music']});
  assert.equal(startAdditionalResidentAutonomy(root,id),false);
  actor.personality=createProfile(['habits.neat','coordination.agile'],{likes:['music'],dislikes:[]});
  assert.ok(enqueueAction(root.actionQueues,id,listeningCommand(station)));
  assert.equal(startAdditionalResidentAutonomy(root,id),false);
  tickHousehold(root,.1);
  assert.equal(actor.action?.automatic,false);
});

test('LP03 C1 preferred listening is a real automatic admission for either extra identity',()=>{
  for(const id of ['resident_3','resident_4']){
    const {root,station}=musicFixture(),actor=getActor(root,id);
    root.minutes=8*60;root.autonomy.enabled=true;actor.autonomy.enabled=true;actor.autonomy.nextAt=0;
    Object.assign(actor.needs,{energy:90,hunger:90,bladder:90,hygiene:90,social:90,fun:65});
    actor.mind.mood.value=80;actor.mind.wish=null;
    actor.personality=createProfile(['habits.neat','coordination.agile'],{likes:['music'],dislikes:[]});
    assert.equal(startAdditionalResidentAutonomy(root,id),true);
    assert.equal(actor.action?.id,'music');
    assert.equal(actor.action.automatic,true);
    assert.equal(actor.activitySession.actorId,id);
    assert.equal(actor.action.targetInstanceId,station.instanceId);
  }
});


test('LP03 C1 care, paused household and nonresident veto optional music',()=>{
 for(const kind of ['care','pause','absence']){
  const {root}=musicFixture(),id='resident_3',actor=getActor(root,id);
  root.minutes=8*60;root.autonomy.enabled=true;actor.autonomy.enabled=true;actor.autonomy.nextAt=0;
  Object.assign(actor.needs,{energy:90,hunger:90,bladder:90,hygiene:90,social:90,fun:65});
  actor.mind.mood.value=80;actor.mind.wish=null;
  actor.personality=createProfile(['habits.neat','coordination.agile'],{likes:['music'],dislikes:[]});
  if(kind==='care')actor.needs.hunger=10;
  if(kind==='pause')root.paused=true;
  if(kind==='absence')root.population.linksByResident[id].dwellingId='dwelling_2';
  startAdditionalResidentAutonomy(root,id);
  assert.notEqual(actor.action?.id,'music',kind);assert.equal(actor.activitySession??null,null,kind);
 }
});


// LP03 C2 reuses the same physical music session, canonical tick and save.
const danceCommand=station=>({type:'activity',activityId:MUSIC_DANCE_ACTIVITY_ID,
  contentId:MUSIC_CONTENT_IDS[1],targetInstanceId:station.instanceId});
test('LP03 C2 both extra IDs walk, dance, pause, reload and finish on the existing need rules',()=>{
  for(const id of ['resident_3','resident_4']){
    let {root,station}=musicFixture(),actor=getActor(root,id);
    actor.needs.fun=45;actor.needs.energy=90;actor.skills={schema:1,xpById:{music:10}};
    const wallet=root.shop.credits,skills=clone(actor.skills);
    assert.ok(enqueueAction(root.actionQueues,id,danceCommand(station)));
    tickHousehold(root,.1);assert.equal(actor.action?.phase,'walking');
    assert.equal(actor.action.activityId,MUSIC_DANCE_ACTIVITY_ID);
    assert.equal(furnitureAvailable(root,'music','alex',station.instanceId),false);
    for(let i=0;i<200&&actor.action?.phase==='walking';i++)tickHousehold(root,.25);
    assert.equal(actor.action?.phase,'using');
    const before={energy:actor.needs.energy,fun:actor.needs.fun};
    tickHousehold(root,5);
    assert.equal(actor.activitySession.actorId,id);assert.equal(actor.activitySession.activityId,MUSIC_DANCE_ACTIVITY_ID);
    assert.ok(actor.needs.fun>before.fun+4);
    assert.ok(actor.needs.energy<before.energy-.5);
    root.paused=true;const snapshot=clone(actor);tickHousehold(root,3);assert.deepEqual(actor,snapshot);
    root.paused=false;root=loadHousehold(clone(root));actor=getActor(root,id);
    assert.equal(actor.action.activityId,MUSIC_DANCE_ACTIVITY_ID);
    for(let i=0;i<31&&actor.action;i++)tickHousehold(root,1);
    assert.equal(actor.action,null);assert.equal(actor.activitySession,null);
    assert.equal(actor.event,'Танцевать — готово');
    assert.deepEqual(actor.skills,skills);assert.equal(root.shop.credits,wallet);
  }
});
test('LP03 C2 both extra identities choose dance vs listening with the existing preference threshold',()=>{
  for(const id of ['resident_3','resident_4'])for(const energy of [80,90]){
    const {root,station}=musicFixture(),actor=getActor(root,id);
    root.minutes=8*60;root.autonomy.enabled=true;actor.autonomy.enabled=true;actor.autonomy.nextAt=0;
    Object.assign(actor.needs,{energy,hunger:90,bladder:90,hygiene:90,social:90,fun:58});
    actor.mind.mood.value=80;actor.mind.wish=null;
    actor.personality=createProfile(['habits.neat','coordination.agile'],{likes:['music'],dislikes:[]});
    assert.equal(startAdditionalResidentAutonomy(root,id),true);
    assert.equal(actor.action.activityId,energy===90?MUSIC_DANCE_ACTIVITY_ID:MUSIC_ACTIVITY_ID);
    assert.equal(actor.action.targetInstanceId,station.instanceId);assert.equal(actor.action.automatic,true);
  }
});
test('LP03 C2 shared stereo is exclusive across dance/listen, cancellation releases the other FIFO',()=>{
  const {root,station}=musicFixture();
  assert.ok(enqueueAction(root.actionQueues,'resident_3',danceCommand(station)));
  assert.ok(enqueueAction(root.actionQueues,'resident_4',listeningCommand(station)));
  tickHousehold(root,.1);
  assert.equal(getActor(root,'resident_3').action?.activityId,MUSIC_DANCE_ACTIVITY_ID);
  assert.equal(getActor(root,'resident_4').action,null);
  assert.equal(pendingActions(root.actionQueues,'resident_4').length,1);
  assert.ok(cancelAdditionalResidentAction(root,'resident_3'));
  tickHousehold(root,.1);
  assert.equal(getActor(root,'resident_4').action?.activityId,MUSIC_ACTIVITY_ID);
  assert.equal(getActor(root,'resident_3').activitySession,null);
});


import {READING_ACTIVITY_ID,READING_CONTENT_ID,READING_ADVANCED_CONTENT_ID} from '../src/hobby-reading.js';
import {chooseReadingSeat,readingStage} from '../src/reading-journey.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
function bookFixture(){
 const root=withPopulation();
 const pose=findMarketPlacement(root.world.furniture,root.shop,'bookcase.starter');
 assert.ok(pose);
 const bought=buyMarketItem(root.world.furniture,root.shop,'bookcase.starter',pose);
 assert.ok(bought.ok);root.world.furniture=bought.world;root.shop=bought.shop;
 const shelf=furnitureActionApproach(root.world,'hobby',bought.instanceId);
 for(const id of ['resident_3','resident_4']){
   assert.ok(findPath(getActor(root,id).position,shelf,root.world),id+' shelf');
   assert.ok(chooseReadingSeat(root,id,bought.instanceId),id+' sofa');
 }
 return {root,target:bought.instanceId};
}
const bookCommand=(target,contentId=READING_CONTENT_ID)=>({type:'activity',activityId:READING_ACTIVITY_ID,contentId,targetInstanceId:target});
test('LP03 C3 both extra readers complete native book journey, reserve both resources and award only real reading XP',()=>{
 for(const id of ['resident_3','resident_4']){
   let {root,target}=bookFixture(),actor=getActor(root,id);
   actor.skills={schema:1,xpById:{}};actor.needs.fun=45;
   const cash=root.shop.credits,stages=new Set();
   assert.ok(enqueueAction(root.actionQueues,id,bookCommand(target)));
   tickHousehold(root,.1);assert.equal(readingStage(actor.action),'toShelf');
   const seat=actor.action.readingSeatInstanceId;
   assert.equal(furnitureAvailable(root,'hobby','alex',target),false);
   assert.equal(furnitureAvailable(root,'sofa','alex',seat),false);
   for(let i=0;i<2000&&actor.action;i++){
     const stage=readingStage(actor.action);stages.add(stage);
     if(!['reading','closing','standing','returnShelf','returning'].includes(stage))
       assert.equal(actor.skills.xpById.literature||0,0);
     tickHousehold(root,.25);
     if(stage==='reading'&&actor.action?.elapsed>=4&&actor.action.elapsed<4.26){
       const snap=clone(actor.activitySession);root=loadHousehold(clone(root));actor=getActor(root,id);
       assert.deepEqual(actor.activitySession,snap);
     }
   }
   assert.equal(actor.action,null);assert.equal(actor.activitySession,null);
   assert.equal(actor.event,'Книга возвращена в шкаф');
   assert.deepEqual([...stages],['toShelf','taking','toSeat','sitting','opening','reading','closing','standing','returnShelf','returning']);
   assert.ok(actor.skills.xpById.literature>0);
   assert.ok(actor.needs.fun>45);assert.equal(root.shop.credits,cash);
   assert.equal(furnitureAvailable(root,'sofa','alex',seat),true);
 }
});
test('LP03 C3 liked books use actual shelf, locked books blocked and cancellation frees both resources',()=>{
 const {root,target}=bookFixture(),id='resident_3',a=getActor(root,id);
 root.minutes=8*60;root.autonomy.enabled=true;a.autonomy.enabled=true;a.autonomy.nextAt=0;
 Object.assign(a.needs,{energy:90,hunger:90,bladder:90,hygiene:90,social:90,fun:65});
 a.mind.mood.value=80;a.mind.wish=null;a.personality=createProfile(['habits.neat','coordination.agile'],{likes:['books'],dislikes:[]});
 assert.ok(enqueueAction(root.actionQueues,id,bookCommand(target,READING_ADVANCED_CONTENT_ID)));
 assert.equal(startAdditionalResidentAutonomy(root,id),false);
 tickHousehold(root,.1);assert.equal(a.action,null);
 // Separate healthy fixture for automatic admission, no manipulation of queued intent.
 const f=bookFixture(),b=getActor(f.root,id);
 f.root.minutes=8*60;f.root.autonomy.enabled=true;b.autonomy.enabled=true;b.autonomy.nextAt=0;
 Object.assign(b.needs,{energy:90,hunger:90,bladder:90,hygiene:90,social:90,fun:65});
 b.mind.mood.value=80;b.mind.wish=null;b.personality=a.personality;
 assert.equal(startAdditionalResidentAutonomy(f.root,id),true);
 assert.equal(b.action.activityId,READING_ACTIVITY_ID);
 const seat=b.action.readingSeatInstanceId;
 assert.ok(cancelAdditionalResidentAction(f.root,id));
 assert.equal(b.activitySession,null);assert.equal(furnitureAvailable(f.root,'sofa','alex',seat),true);
});


import {PAINT_ACTIVITY_ID,PAINT_CONTENT_IDS} from '../src/painting.js';
import {enableArtMarketPilot} from '../src/household.js';
import {artAdmissionQuote,projectArtAdmission} from '../src/art-market.js';
function practiceFixture({market=true}={}){
 const root=withPopulation();
 const pose=findMarketPlacement(root.world.furniture,root.shop,'easel.starter');
 assert.ok(pose);
 const bought=buyMarketItem(root.world.furniture,root.shop,'easel.starter',pose);
 assert.ok(bought.ok);root.world.furniture=bought.world;root.shop=bought.shop;
 if(market)assert.ok(enableArtMarketPilot(root));
 return {root,target:bought.instanceId};
}
const practiceCommand=target=>({type:'activity',activityId:PAINT_ACTIVITY_ID,contentId:PAINT_CONTENT_IDS[0],targetInstanceId:target,paintMode:'practice',paintExpectedPrice:0});
test('LP03 C4 both extra IDs complete free real practice, exact XP, reload and no market/wallet/work mutation',()=>{
 for(const id of ['resident_3','resident_4']){
   let {root,target}=practiceFixture(),actor=getActor(root,id);
   actor.skills={schema:1,xpById:{}};actor.needs.fun=45;root.shop.credits=0;
   const market=clone(root.artMarket),finance=clone(root.financialHistory),works=clone(actor.createdWorks??[]);
   assert.equal(artAdmissionQuote(root,id,'practice',PAINT_CONTENT_IDS[0]).price,0);
   assert.ok(enqueueAction(root.actionQueues,id,practiceCommand(target)));
   tickHousehold(root,.1);assert.equal(actor.action?.phase,'walking');
   assert.equal(furnitureAvailable(root,'paint','alex',target),false);
   for(let i=0;i<200&&actor.action?.phase==='walking';i++){assert.equal(actor.skills.xpById.painting||0,0);tickHousehold(root,.25);}
   assert.equal(actor.action?.phase,'using');tickHousehold(root,5);
   const session=clone(actor.activitySession);root=loadHousehold(clone(root));actor=getActor(root,id);
   assert.deepEqual(actor.activitySession,session);
   for(let i=0;i<46&&actor.action;i++)tickHousehold(root,1);
   assert.equal(actor.action,null);assert.equal(actor.activitySession,null);
   assert.equal(actor.event,'Практика живописи завершена');
   assert.equal(actor.skills.xpById.painting,40.5);assert.ok(actor.needs.fun>45);
   assert.deepEqual(actor.createdWorks??[],works);assert.equal(root.shop.credits,0);
   assert.deepEqual(root.artMarket,market);assert.deepEqual(root.financialHistory,finance);
   tickHousehold(root,5);assert.equal(actor.skills.xpById.painting,40.5);
 }
});
test('LP03 C4 autonomy selects free practice only, paid modes are explicit manual actions',()=>{
 for(const market of [false,true]){
   const {root,target}=practiceFixture({market}),id='resident_3',a=getActor(root,id);
   root.minutes=8*60;root.autonomy.enabled=true;a.autonomy.enabled=true;a.autonomy.nextAt=0;
   Object.assign(a.needs,{energy:90,hunger:90,bladder:90,hygiene:90,social:90,fun:65});
   a.mind.mood.value=80;a.mind.wish=null;a.personality=createProfile(['habits.neat','coordination.agile'],{likes:['drawing'],dislikes:[]});
   assert.equal(artAdmissionQuote(root,id,'speculative',PAINT_CONTENT_IDS[0]).ok,market);
   assert.equal(artAdmissionQuote(root,id,'commission',PAINT_CONTENT_IDS[0]).ok,market);
   const wallet=root.shop.credits,history=clone(root.financialHistory),beforeMarket=clone(root.artMarket??null);
   assert.equal(startAdditionalResidentAutonomy(root,id),market);
   assert.equal(root.shop.credits,wallet);
   assert.deepEqual(root.financialHistory,history);
   assert.deepEqual(root.artMarket??null,beforeMarket);
   if(market){
     assert.equal(a.action.activityId,PAINT_ACTIVITY_ID);assert.equal(a.action.paintMode,'practice');
     assert.equal(projectArtAdmission(root,id,'practice',0).ok,false);
     assert.equal(furnitureAvailable(root,'paint','mira',target),false);
     assert.ok(cancelAdditionalResidentAction(root,id));assert.equal(a.activitySession,null);
     assert.equal(furnitureAvailable(root,'paint','mira',target),true);
   }else assert.equal(Object.hasOwn(root,'artMarket'),false);
 }
});
test('LP03 C4 exclusive easel across additional residents and no XP after cancellation',()=>{
 const {root,target}=practiceFixture(),cmd=practiceCommand(target);
 assert.ok(enqueueAction(root.actionQueues,'resident_3',cmd));assert.ok(enqueueAction(root.actionQueues,'resident_4',cmd));
 tickHousehold(root,.1);const a=getActor(root,'resident_3'),b=getActor(root,'resident_4');
 assert.equal(a.action?.id,'paint');assert.equal(b.action,null);
 assert.ok(cancelAdditionalResidentAction(root,'resident_3'));const skills=clone(a.skills??null);
 tickHousehold(root,.1);assert.equal(b.action?.id,'paint');assert.deepEqual(a.skills??null,skills);
});


// LP03-D1: matched same-trait windows, swapping identity and taste. The legacy
// PlayCanvas locomotion boundary is modeled with static A* and native arrival;
// additional residents run their actual household A* executor. Neither is a
// substitute for the natural browser workload or physical-device gate.
import {residentHobbyOpportunity,chooseResidentAction} from '../src/household.js';
import {arrive} from '../src/simulation.js';
import {arriveReadingJourney,readingRouteId} from '../src/reading-journey.js';
const d1Lanes=[
 {tag:'books',sku:'bookcase.starter',activity:READING_ACTIVITY_ID,action:'hobby',energy:90,fun:65,event:'Книга возвращена в шкаф',skill:'literature',xp:27},
 {tag:'music',sku:'music.starter',activity:MUSIC_ACTIVITY_ID,action:'music',energy:80,fun:65,event:'Слушать музыку — готово',xp:0},
 {tag:'music',sku:'music.starter',activity:MUSIC_DANCE_ACTIVITY_ID,action:'music',energy:90,fun:58,event:'Танцевать — готово',xp:0},
 {tag:'drawing',sku:'easel.starter',activity:PAINT_ACTIVITY_ID,action:'paint',energy:90,fun:65,event:'Практика живописи завершена',skill:'painting',xp:40.5}
];
function d1Fixture(n,lane){
 const root=n===4?withPopulation():newHousehold();
 const pose=findMarketPlacement(root.world.furniture,root.shop,lane.sku);
 assert.ok(pose,lane.sku);
 const bought=buyMarketItem(root.world.furniture,root.shop,lane.sku,pose);
 assert.ok(bought.ok,lane.sku);root.world.furniture=bought.world;root.shop=bought.shop;
 if(lane.tag==='drawing')assert.ok(enableArtMarketPilot(root));
 root.minutes=8*60;root.otherSim.minutes=root.minutes;
 root.autonomy.enabled=true;root.relationship.nextSocialAt=root.minutes+1440;
 for(const id of residentIdsForSimulation(root)){
   const a=getActor(root,id);a.minutes=root.minutes;a.autonomy.enabled=true;a.autonomy.nextAt=root.minutes+1440;
   Object.assign(a.needs,{energy:lane.energy,hunger:90,bladder:90,hygiene:90,social:90,fun:lane.fun});
   a.mind.mood.value=80;a.mind.wish=null;
   a.personality=createProfile(['habits.neat','coordination.agile'],{likes:[],dislikes:[]});
   a.skills={schema:1,xpById:{}};
 }
 return {seed:clone(root),target:bought.instanceId};
}
function d1Start(root,id){
 if(id.startsWith('resident_'))return startAdditionalResidentAutonomy(root,id);
 const p=residentHobbyOpportunity(root,id);
 return Boolean(p&&chooseResidentAction(root,p.actionId,true,id,p.targetInstanceId,p.activityId,p.contentId,
   null,null,null,false,false,p.paintMode??null,p.paintExpectedPrice??null));
}
function d1LegacyArrival(root,id){
 const a=getActor(root,id),act=a.action;
 if(!act||act.phase!=='walking')return;
 if(act.id==='hobby'&&!readingRouteId(act))return;
 const goal=act.id==='music'?act.musicSpot:act.id==='hobby'&&readingStage(act)==='toSeat'
   ?furnitureActionApproach(root.world,'sofa',act.readingSeatInstanceId)
   :furnitureActionApproach(root.world,act.id,act.targetInstanceId);
 assert.ok(goal&&findPath(a.position,goal,root.world),id+' valid modeled arrival '+act.id);
 a.position={...goal};
 if(act.id==='hobby')assert.ok(arriveReadingJourney(act));else arrive(a);
}
for(const lane of d1Lanes)test('LP03 D1 matched taste and completed '+lane.activity+' across 2/4 resident identities',()=>{
 const rows=[];
 for(const n of [2,4]){
   const {seed,target}=d1Fixture(n,lane);
   for(const id of residentIdsForSimulation(seed)){
     for(const stance of ['neutral','dislike','like']){
       let root=loadHousehold(clone(seed)),a=getActor(root,id);
       a.autonomy.nextAt=0;a.mind.wish=null;
       a.personality=createProfile(['habits.neat','coordination.agile'],{
         likes:stance==='like'?[lane.tag]:[],dislikes:stance==='dislike'?[lane.tag]:[]});
       const cash=root.shop.credits,works=clone(a.createdWorks??[]),skills=clone(a.skills??null);
       const admitted=d1Start(root,id);
       if(stance!=='like'){
         assert.equal(admitted,false,n+' '+id+' '+stance);
         assert.equal(a.action,null);assert.equal(a.activitySession??null,null);
         assert.deepEqual(a.skills??null,skills);assert.equal(root.shop.credits,cash);
         rows.push({n,id,stance,completed:false});continue;
       }
       assert.equal(admitted,true,n+' '+id+' '+lane.activity);
       assert.equal(a.action.activityId,lane.activity);
       assert.equal(a.action.targetInstanceId,target);
       assert.equal(a.action.automatic,true);
       assert.equal(a.activitySession.actorId,id);
       if(lane.tag==='drawing')assert.equal(a.action.paintMode??'practice','practice');
       const sessionId=a.activitySession.sessionId;
       let used=false,reloaded=false;
       for(let i=0;i<1200&&a.action;i++){
         if(!id.startsWith('resident_'))d1LegacyArrival(root,id);
         tickHousehold(root,.25);
         if(a.action?.phase==='using'&&a.activitySession?.elapsed>0){
           used=true;assert.equal(a.activitySession.actorId,id);assert.equal(a.activitySession.sessionId,sessionId);
           if(!reloaded&&a.activitySession.elapsed>=5){
             const saved=clone(a.activitySession);
             root.paused=true;const snapshot=clone(root);tickHousehold(root,3);assert.deepEqual(root,snapshot);
             root.paused=false;root=loadHousehold(clone(root));a=getActor(root,id);
             assert.deepEqual(a.activitySession,saved);reloaded=true;
           }
         }
       }
       assert.ok(used&&reloaded,n+' '+id+' actual use and reload');
       assert.equal(a.action,null,n+' '+id+' complete');
       assert.equal(a.activitySession,null);
       assert.equal(a.event,lane.event,n+' '+id+' actual completion');
       const actualXP=lane.skill?(a.skills?.xpById?.[lane.skill]??0):0;
       assert.ok(Math.abs(actualXP-lane.xp)<1e-6,n+' '+id+' exact XP '+actualXP);
       if(!lane.skill)assert.deepEqual(a.skills??null,skills);
       assert.deepEqual(a.createdWorks??[],works);
       assert.equal(root.shop.credits,cash);
       for(const peer of residentIdsForSimulation(root).filter(x=>x!==id)){
         const other=getActor(root,peer);
         assert.equal(other.skills?.xpById?.literature??0,0);
         assert.equal(other.skills?.xpById?.painting??0,0);
       }
       rows.push({n,id,stance,completed:true,xp:actualXP,route:id.startsWith('resident_')?'native-extra':'modeled-legacy',fun:a.needs.fun});
     }
   }
 }
 console.log('LP03 D1 matched '+JSON.stringify({activity:lane.activity,rows}));
});


// LP03-D2: paired long-horizon HEADLESS diagnostic, not full game autoplay.
// Same-world profiles swapped across identities; no manual need resets after
// start. Native additional-resident executor; legacy care/optional decisions
// use canonical APIs with modeled A* arrival and work portals (GC03 precedent).
// R2: canonical legacy spontaneous social choice, mood gate, actual shared
// activity planning and social settlement. Extra addressed social is manual
// only; do not fabricate auto invitations. Gardening/pool and frame idle
// timers remain omitted. Coarse samples are not exact event durations.
import {bedDestinationFor,residentAutonomousChoice} from '../src/household.js';
import {optionalResidentHobbyEligible} from '../src/resident-activity-runtime.js';
import {arriveCareerPortal,finishCareerReturn,residentUnavailableForHome} from '../src/career-work.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {householdBillView,payHouseholdBill} from '../src/household-bills.js';
import {autonomousSocialChoice,startSocial,startSharedSocial,startBranchSocial,arriveSocial,cancelSocial} from '../src/relationships.js';
import {moodActionPolicy} from '../src/mood-action-policy.js';
import {planPairedHobby} from '../src/paired-hobby.js';
import {explainAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';

// The renderer owns the actual walk; mirror only its documented route
// boundary in this headless workload, never assign social need directly.
function d2SocialStart(root,id,plan){
 const peer=id==='alex'?'mira':'alex',a=getActor(root,id),b=getActor(root,peer);
 if(residentUnavailableForHome(root,id)||residentUnavailableForHome(root,peer))return 'away';
 const intent=plan.type==='shared'?{type:'shared',mode:plan.mode,choiceId:plan.choiceId}:
   plan.type==='branch'?{type:'branch',actionId:plan.actionId}:{type:'social',actionId:plan.kind};
 if(!moodActionPolicy(a,intent,{automatic:true}).willing)return 'mood';
 if(plan.type==='shared'&&['books','music'].includes(plan.choiceId)){
   const physical=planPairedHobby(root,id,plan.choiceId);
   if(!physical)return 'shared-resource';
   return startSharedSocial(root,id,physical.places[id],'leisure',plan.choiceId,true,physical)?'started':'shared-consent';
 }
 const offsets=[[.84,0],[-.84,0],[0,.84],[0,-.84],[.62,.62],[-.62,.62],[.62,-.62],[-.62,-.62]];
 const choices=offsets.map(([x,z])=>({x:b.position.x+x,z:b.position.z+z})).map(goal=>{
   if(Math.abs(goal.x)>4.65||Math.abs(goal.z)>4.01)return null;
   const route=findPath(a.position,goal,root.world);if(!route)return null;
   let at=a.position,length=0;for(const p of route){length+=Math.hypot(p.x-at.x,p.z-at.z);at=p;}
   return {goal,length};
 }).filter(Boolean).sort((a,b)=>a.length-b.length);
 if(!choices.length)return 'route';
 const target=choices[0].goal;
 const ok=plan.type==='branch'?startBranchSocial(root,id,target,plan.actionId,true):
   plan.type==='shared'?startSharedSocial(root,id,target,plan.mode,plan.choiceId,true):
   startSocial(root,plan.kind,id,target,true);
 return ok?'started':'admission';
}
function d2SocialArrival(root){
 const s=root.socialAction;if(s?.phase!=='walking')return null;
 const ids=[s.initiator,s.partner];
 if(ids.some(id=>residentUnavailableForHome(root,id))){cancelSocial(root);return 'away';}
 const places=s.shared?.pairPlan?.places??{[s.initiator]:s.target};
 if(Object.entries(places).some(([id,goal])=>!findPath(getActor(root,id).position,goal,root.world))){
   cancelSocial(root);return 'route';
 }
 for(const [id,goal] of Object.entries(places))getActor(root,id).position={...goal};
 return arriveSocial(root)?'arrived':'arrival-refused';
}

const d2count=(map,key,n=1)=>map[key]=(map[key]||0)+n;
const d2Activities=new Map(d1Lanes.map(l=>[l.activity,l]));
function d2Arrival(root,id,metrics){
 const a=getActor(root,id),act=a.action;
 if(!act||act.phase!=='walking'||(act.id==='hobby'&&!readingRouteId(act)))return;
 const goal=act.id==='music'?act.musicSpot:act.id==='bed'?bedDestinationFor(root,id,act.targetInstanceId):
   (act.id==='hobby'&&readingStage(act)==='toSeat')||(act.id==='tv'&&act.watchSeatInstanceId)?
     furnitureActionApproach(root.world,'sofa',act.readingSeatInstanceId??act.watchSeatInstanceId):
     furnitureActionApproach(root.world,act.id,act.targetInstanceId);
 if(!goal||!findPath(a.position,goal,root.world)){metrics.routeFailures++;return;}
 a.position={...goal};
 if(act.id==='hobby')assert.ok(arriveReadingJourney(act));else arrive(a);
}
function d2Run(seed,tastes,arm,habit=null){
 let root=loadHousehold(clone(seed));
 const ids=residentIdsForSimulation(root),dt=10,start=root.minutes;
 assignD2Tastes(root,tastes);
 if(habit)for(const id of habit.ids){
   const a=getActor(root,id);a.personality=createProfile(['habits.neat','coordination.agile'],{likes:['books','music'],dislikes:[]});
 }
 const metrics=Object.fromEntries(ids.map((id,i)=>{
   const taste=tastes[i];
   return [id,{taste,eligibleSamples:0,starts:{},completions:{},interrupted:{},criticalMinutes:{},
     repeatCompletions:0,routeFailures:0,lastCompleted:null,workVetoViolations:0,eligibilityBlocked:{},optionalOutcomes:{},interruptReasons:{}}];
 }));
 const observed=new Set(),active=new Map(),receipts=new Set(root.financialHistory.entries.map(e=>e.id));
 let wallet=root.shop.credits;
 const social={proposals:0,starts:0,arrivals:0,ends:0,rejections:{},receipts:0};
 let priorSocialSeq=root.socialGraph.nextSeq;
 const snapshot=day=>({day,arm,persons:ids.length,wallet:root.shop.credits,
   metrics:clone(metrics),social:clone(social),actors:ids.map(id=>({id,needs:clone(getActor(root,id).needs),
     xp:clone(getActor(root,id).skills?.xpById??{}),career:root.careerSystem.byResident[id]?
       {worked:root.careerSystem.byResident[id].workedShifts,missed:root.careerSystem.byResident[id].missedShifts,
        late:root.careerSystem.byResident[id].lateShifts}:null})),receipts:receipts.size});
 function observe(){
   for(const id of ids){
     const a=getActor(root,id),m=metrics[id],s=a.activitySession,lane=d2Activities.get(a.action?.activityId);
     const previous=active.get(id);
     if(previous&&previous.session!==s?.sessionId){
       if(!a.action&&a.event===previous.lane.event&&previous.used){
         d2count(m.completions,previous.lane.activity);
         if(m.lastCompleted===previous.lane.activity)m.repeatCompletions++;
         m.lastCompleted=previous.lane.activity;
       }else {d2count(m.interrupted,previous.lane.activity);d2count(m.interruptReasons,previous.lane.activity+':'+(a.event||'no-event')+':'+(a.action?.id??'idle')+':'+(previous.stage??'unknown'));}
       active.delete(id);
     }
     if(!lane||!s)continue;
     assert.equal(s.actorId,id,'session owner');
     assert.equal(a.action.automatic,true,'no manual hobby in workload');
     if(habit?.ids.includes(id))assert.ok(['books','music'].includes(lane.tag),'unliked trained hobby');
     else assert.equal(lane.tag,m.taste,'unliked autonomous hobby');
     if(!active.has(id)){
       assert.ok(!observed.has(s.sessionId),'duplicate session start');observed.add(s.sessionId);
       active.set(id,{session:s.sessionId,lane,used:false,stage:a.action.phase});
       d2count(m.starts,lane.activity);
       assert.equal(pendingActions(root.actionQueues,id).length,0);
       assert.equal(residentUnavailableForHome(root,id),false);
       const contract=root.careerSystem.byResident[id];
       const shift=contract&&nextCareerShift(root.calendar,contract,Math.max(0,root.minutes-.001));
       if(shift&&shift.start-root.minutes<120)m.workVetoViolations++;
       assert.equal(m.workVetoViolations,0,'hobby admission within work buffer');
       if(lane.tag==='drawing')assert.equal(a.action.paintMode??'practice','practice');
     }
     active.get(id).stage=readingStage(a.action)??a.action.phase;
     if(a.action.phase==='using'&&s.elapsed>0)active.get(id).used=true;
   }
 }
 const checkpoints=[];
 const horizon=habit?7:30;
 for(let elapsed=0;elapsed<horizon*1440;elapsed+=dt){
   // Matching owner-policy bill settlement, not a hobby intervention.
   if(elapsed%1440===0){
     const bill=householdBillView(root);if(bill.canPay){const r=payHouseholdBill(root);
       assert.ok(r.ok,r.reason);Object.assign(root,{shop:r.shop,financialHistory:r.financialHistory,householdBills:r.householdBills});}
   }
   for(const id of ids.slice(0,2)){
     const shift=root.careerSystem.byResident[id]?.currentShift;
     if(shift?.phase==='departing')arriveCareerPortal(root,id,root.minutes);
     if(shift?.phase==='returning')finishCareerReturn(root,id);
     const a=getActor(root,id),m=metrics[id];
     if(a.action||residentUnavailableForHome(root,id)||root.socialAction)continue;
     // Count exposure before either social/care or hobby admission.
     if(optionalResidentHobbyEligible(root,id,a))m.eligibleSamples++;
     else d2count(m.eligibilityBlocked,'core-spare-time');
     const idea=autonomousSocialChoice(root,id);
     if(idea){
       social.proposals++;
       const plan=typeof idea==='string'?{kind:idea}:idea;
       const result=d2SocialStart(root,id,plan);
       if(result==='started'){social.starts++;continue;}
       d2count(social.rejections,result);
       if(result!=='mood')a.autonomy.nextAt=root.minutes+15;
     }
     const care=residentAutonomousChoice(root,id);
     if(care&&['bed','fridge','shower','toilet','sofa','tv','wash'].includes(care))
       chooseResidentAction(root,care,true,id);
     else if(!care&&!idea){
       const plan=residentHobbyOpportunity(root,id);
       if(plan)d2count(m.optionalOutcomes,d1Start(root,id)?'admitted':'admission-rejected');
       else d2count(m.optionalOutcomes,'no-proposal');
     }
   }
   observe();
   for(const id of ids){
     const a=getActor(root,id),m=metrics[id];
     if(id.startsWith('resident_')&&!a.action&&!residentUnavailableForHome(root,id)){
       const e=explainAdditionalResidentAutonomy(root,id);
       if(optionalResidentHobbyEligible(root,id,a)&&!e.blocked&&!e.attempts.length)m.eligibleSamples++;
       else d2count(m.eligibilityBlocked,e.blocked??(e.attempts.length?'care-priority':'core-spare-time'));
     }
     for(const [need,v] of Object.entries(a.needs))if(typeof v==='number'){
       assert.ok(Number.isFinite(v)&&v>=0&&v<=100);
       if(v<25)d2count(m.criticalMinutes,need,dt);
     }
   }
   const at=root.minutes,socialBefore=root.socialAction;
   tickHousehold(root,dt);
   assert.equal(root.minutes,at+dt);
   if(socialBefore&&!root.socialAction)social.ends++;
   const socialArrival=d2SocialArrival(root);
   if(socialArrival==='arrived')social.arrivals++;
   else if(socialArrival)d2count(social.rejections,'arrival:'+socialArrival);
   assert.ok(root.socialGraph.nextSeq>=priorSocialSeq);
   social.receipts+=root.socialGraph.nextSeq-priorSocialSeq;priorSocialSeq=root.socialGraph.nextSeq;
   for(const id of ids.slice(0,2))if(!residentUnavailableForHome(root,id))d2Arrival(root,id,metrics[id]);
   observe();
   const journal=root.financialHistory.entries;
   assert.equal(new Set(journal.map(e=>e.id)).size,journal.length);
   let delta=0;
   for(const e of journal)if(!receipts.has(e.id)){receipts.add(e.id);delta+=e.delta;
     assert.ok(!['art-sale','art-material'].includes(e.kind),'unsolicited art transaction');}
   assert.equal(root.shop.credits,wallet+delta,'unreconciled wallet');wallet=root.shop.credits;
   assert.ok(wallet>=0);
   for(const id of ids)assert.equal((getActor(root,id).createdWorks??[]).length,0,'practice created saleable work');
   if((elapsed+dt)%1440===0){
     const day=(elapsed+dt)/1440;
     const saved=clone(root);root=loadHousehold(saved);
     assert.equal(root.shop.credits,wallet);assert.equal(root.version,1);
     assert.equal(root.socialGraph.nextSeq,priorSocialSeq);
     assert.deepEqual(root.careerSystem.settlementIds,saved.careerSystem.settlementIds);
     assert.deepEqual(residentIdsForSimulation(root),ids);
     if(habit){
       for(const id of ids){
         const a=getActor(root,id),old=habit.earned[id];
         if(old){
           const expected=restoreHobbyHabits(old,id,root.minutes);
           assert.deepEqual(restoreHobbyHabits(a.hobbyHabits,id,root.minutes),expected,id+' no unsolicited reinforcement');
           if(day===7)assert.deepEqual(expected.evidence,{},id+' decay');
         }else assert.equal(a.hobbyHabits,undefined,id+' untrained');
       }
     }
     if(day===7||day===30){const record=snapshot(day);checkpoints.push(record);
       console.log('LP03 D2 checkpoint '+JSON.stringify(record));}
   }
 }
 assert.equal(root.minutes,start+horizon*1440);
 return checkpoints;
}
for(const n of [2,4])test('LP03 D2 paired 7/30-day modeled workload '+n+' residents',()=>{
 const seed=d2Seed(n),tastes=n===2?['books','music']:['books','music','drawing',null];
 const a=d2Run(seed,tastes,'original'),b=d2Run(seed,[...tastes].reverse(),'swapped');
 assert.equal(a.length,2);assert.equal(b.length,2);
 // Exposure and frequency are diagnostic, not forced equal or silently
 // promoted to a PASS if a profile never receives an eligible window.
 console.log('LP03 D2 paired summary '+JSON.stringify({n,a,b}));
});


// D4: reproduce the exact D3 opening and isolate admission gates rather than
// remove collision safety. Counterfactual positions exist ONLY in a clone.
import {canPaintContent} from '../src/painting.js';
import {HOBBY_SKILLS} from '../src/hobby-reading.js';
import {preferenceAffinity} from '../src/trait-catalog.js';

test('LP03 D4 exact mixed opening: isolate drawing admission from dynamic occupancy',()=>{
 const root=assignD2Tastes(loadHousehold(d2Seed(4,{historicInvalidSpawn:true})),['books','music','drawing',null]);
 const id='resident_3',actor=getActor(root,id);
 const easel=resolveActionFurniture(root.world,'paint');
 assert.ok(easel);
 const goal=furnitureActionApproach(root.world,'paint',easel.instanceId);
 assert.ok(goal);
 const ids=residentIdsForSimulation(root);
 const snapshot=r=>({
   minute:r.minutes,goal,positions:Object.fromEntries(ids.map(i=>[i,{position:{...getActor(r,i).position},action:getActor(r,i).action?.id??null,
     work:r.careerSystem.byResident[i]?.currentShift?.phase??null}])),
   quote:artAdmissionQuote(r,id,'practice',PAINT_CONTENT_IDS[0]),
   preference:preferenceAffinity(getActor(r,id).personality,'drawing'),
   contentAllowed:canPaintContent(getActor(r,id).skills,HOBBY_SKILLS,PAINT_CONTENT_IDS[0]),
   eligible:optionalResidentHobbyEligible(r,id,getActor(r,id)),
   care:explainAdditionalResidentAutonomy(r,id),
   free:furnitureAvailable(r,'paint',id,easel.instanceId),
   staticRoute:Boolean(findPath(getActor(r,id).position,goal,r.world)),
   collisionFree:residentCollisionFree(r,id,goal),
   distances:Object.fromEntries(ids.filter(i=>i!==id).map(i=>[i,dist(getActor(r,i).position,goal)]))
 });
 // Preserve signed zero and undefined in the non-mutation comparison.
 const untouched=structuredClone(root),baseline=snapshot(root);
 const copy=loadHousehold(clone(root));
 const admitted=startAdditionalResidentAutonomy(copy,id);
 assert.deepEqual(root,untouched);
 const counterfactual=loadHousehold(clone(root)),moves=[];
 if(!baseline.collisionFree){
   // Move nearby idle peers to a legal different location, preserving all
   // needs, preferences, resource and career fields; never move real actors.
   for(const peer of ids.filter(i=>i!==id&&dist(getActor(counterfactual,i).position,goal)<ACTOR_RADIUS*2)){
     const person=getActor(counterfactual,peer),from={...person.position};
     if(person.action)continue;
     let to=null;
     for(let radius=.6;radius<=3&&!to;radius+=.3)for(let k=0;k<16&&!to;k++){
       const angle=k*Math.PI/8,p={x:from.x+radius*Math.cos(angle),z:from.z+radius*Math.sin(angle)};
       if(dist(p,goal)>ACTOR_RADIUS*2+.1&&isWalkable(p.x,p.z,counterfactual.world)&&
         residentCollisionFree(counterfactual,peer,p)&&findPath(from,p,counterfactual.world))to=p;
     }
     if(to){person.position=to;moves.push({peer,from,to});}
   }
 }
 const after=snapshot(counterfactual);
 const counterAdmission=startAdditionalResidentAutonomy(counterfactual,id);
 if(admitted)assert.equal(getActor(copy,id).action?.activityId,PAINT_ACTIVITY_ID);
 if(counterAdmission)assert.equal(getActor(counterfactual,id).action?.activityId,PAINT_ACTIVITY_ID);
 console.log('LP03 D4 drawing exact opening '+JSON.stringify({baseline,admitted,after,moves,counterAdmission}));
 // An actual negative control: no overlap, no phantom XP or charge when
 // destination is occupied; retain the gate, whatever the observed cause.
 if(!baseline.collisionFree)assert.equal(admitted,false,'occupied approach must not be bypassed');
 assert.equal(copy.shop.credits,root.shop.credits);
 assert.deepEqual(getActor(copy,id).skills,actor.skills);
});

test('LP03 D4 compare actual extra reading and practice opening at fine vs coarse tick',()=>{
 const outcomes=[];
 for(const dt of [.3,10])for(const [arm,tastes] of [['original',['books','music','drawing',null]],['swapped',[null,'drawing','music','books']]]){
   const root=assignD2Tastes(loadHousehold(d2Seed(4,{historicInvalidSpawn:true})),tastes);
   const id=arm==='original'?'resident_3':'resident_4',a=getActor(root,id),start=root.minutes;
   const lane=arm==='original'?d1Lanes[3]:d1Lanes[0];
   const cash=root.shop.credits,observations=[],seen=new Set();let active=null,starts=0,completions=0,interruptions=0;
   // Same mixed seed, real additional executor, no renderer movement or
   // injected arrivals. Compare dt only; report as diagnostic not game proof.
   for(let t=0;t<100-1e-8;t+=dt){
     tickHousehold(root,Math.min(dt,100-t));
     const s=a.activitySession;
     if(active&&active.session!==s?.sessionId){
       if(!a.action&&a.event===lane.event&&active.used)completions++;else interruptions++;
       observations.push({at:root.minutes,stage:'ended',event:a.event,lastStage:active.stage,position:{...a.position}});
       active=null;
     }
     if(a.action?.activityId===lane.activity&&s){
       assert.equal(s.actorId,id);assert.equal(a.action.automatic,true);
       if(!active){assert.ok(!seen.has(s.sessionId));seen.add(s.sessionId);starts++;
         active={session:s.sessionId,stage:null,used:false};}
       const stage=readingStage(a.action)??a.action.phase;
       if(stage!==active.stage)observations.push({at:root.minutes,stage,position:{...a.position}});
       active.stage=stage;
       if(a.action.phase==='using'&&s.elapsed>0)active.used=true;
     }
   }
   assert.ok(Math.abs(root.minutes-start-100)<1e-6);
   assert.equal((a.createdWorks??[]).length,0);
   outcomes.push({dt,arm,id,starts,completions,interruptions,observations,finalNeeds:a.needs,finalAction:a.action?.id??null,
     walletDelta:root.shop.credits-cash});
 }
 console.log('LP03 D4 timestep comparison '+JSON.stringify(outcomes));
 assert.equal(outcomes.length,4);
});


test('LP03 D5 first live tick: distinguish invalid fixture spawn from persistent occupied easel',()=>{
 const seed=d2Seed(4,{historicInvalidSpawn:true}),id='resident_3',peer='resident_4';
 const arm=['books','music','drawing',null];
 const init=()=>assignD2Tastes(loadHousehold(clone(seed)),arm);
 const original=init(),easel=resolveActionFurniture(original.world,'paint');
 const goal=furnitureActionApproach(original.world,'paint',easel.instanceId);
 const describe=r=>{
   const a=getActor(r,id),b=getActor(r,peer);
   return {minute:r.minutes,positions:Object.fromEntries(residentIdsForSimulation(r).map(i=>{
     const x=getActor(r,i);return [i,{point:x.position,walkable:isWalkable(x.position.x,x.position.z,r.world),action:x.action?.id??null,event:x.event}];
   })),peerDistance:dist(b.position,goal),goalClear:residentCollisionFree(r,id,goal),
     free:furnitureAvailable(r,'paint',id,easel.instanceId),
     staticPath:Boolean(findPath(a.position,goal,r.world)),quote:artAdmissionQuote(r,id,'practice',PAINT_CONTENT_IDS[0]),
     eligible:optionalResidentHobbyEligible(r,id,a),care:explainAdditionalResidentAutonomy(r,id),
     activity:a.action?.activityId??null};
 };
 const before=structuredClone(describe(original));
 tickHousehold(original,.3);
 const after=structuredClone(describe(original));
 assert.equal(before.positions[peer].walkable,false);
 assert.equal(before.goalClear,true);
 assert.equal(after.positions[peer].walkable,true);
 assert.equal(after.goalClear,false);
 const corrected=init(),b=getActor(corrected,peer),from={...b.position};
 // A fixture is only valid if all residents start on the final furnished
 // world, clear of each other and the authored hobby approach. This is
 // initial test setup, NOT a runtime teleport or a change to any saved game.
 const origin=nearestWalkable(from,corrected.world);
 const candidates=[origin];
 for(let radius=.55;radius<=3.3;radius+=.55)for(let k=0;k<16;k++){
   const angle=k*Math.PI/8;candidates.push({x:origin.x+radius*Math.cos(angle),z:origin.z+radius*Math.sin(angle)});
 }
 const to=candidates.find(p=>isWalkable(p.x,p.z,corrected.world)&&
   residentCollisionFree(corrected,peer,p)&&dist(p,goal)>ACTOR_RADIUS*2+.3&&
   findPath(origin,p,corrected.world));
 assert.ok(to,'legal initial peer placement');
 b.position={...to};
 const correctedBefore=structuredClone(describe(corrected));
 const a=getActor(corrected,id),cash=corrected.shop.credits,works=clone(a.createdWorks??[]);
 let used=false,completed=false,started=false,first=null;
 for(let i=0;i<334;i++){
   tickHousehold(corrected,.3);
   if(i===0)first=structuredClone(describe(corrected));
   if(a.action?.activityId===PAINT_ACTIVITY_ID){
     started=true;assert.equal(a.activitySession.actorId,id);
     if(a.action.phase==='using'&&a.activitySession.elapsed>0)used=true;
   }
   if(!a.action&&a.event==='Практика живописи завершена'){completed=true;break;}
 }
 console.log('LP03 D5 first tick '+JSON.stringify({before,after,from,to,correctedBefore,first,started,used,completed,xp:a.skills?.xpById?.painting??0,finalEvent:a.event,finalPosition:a.position}));
 assert.equal(corrected.shop.credits,cash);
 assert.deepEqual(a.createdWorks??[],works);
 assert.ok(started&&used&&completed,'valid initial placement resolves the demonstrated block');
 assert.equal(a.skills.xpById.painting,40.5);
});


test('LP03 D6 qualified final-world opening completes liked extra practice and reading without manual intervention',()=>{
 for(const [arm,tastes,id,lane] of [
   ['original',['books','music','drawing',null],'resident_3',d1Lanes[3]],
   ['swapped',[null,'drawing','music','books'],'resident_4',d1Lanes[0]]
 ]){
   const root=assignD2Tastes(loadHousehold(d2Seed(4)),tastes);
   const a=getActor(root,id),cash=root.shop.credits,works=clone(a.createdWorks??[]);
   let started=false,used=false,completed=false;
   for(let i=0;i<334;i++){
     tickHousehold(root,.3);
     if(a.action?.activityId===lane.activity){
       started=true;assert.equal(a.action.automatic,true);assert.equal(a.activitySession.actorId,id);
       if(a.action.phase==='using'&&a.activitySession.elapsed>0)used=true;
     }
     if(!a.action&&a.event===lane.event){completed=true;break;}
   }
   const xp=a.skills?.xpById?.[lane.skill]??0;
   console.log('LP03 D6 valid opening '+JSON.stringify({arm,id,started,used,completed,xp,minutes:root.minutes,event:a.event,position:a.position}));
   assert.ok(started&&used&&completed,arm+' fine natural extra completion');
   assert.equal(xp,lane.xp);assert.equal(root.shop.credits,cash);
   assert.deepEqual(a.createdWorks??[],works);
 }
});

// LP04 B: actual manual completions on all existing native hobby lanes.
import {restoreHobbyHabits} from '../src/hobby-habits.js';
for(const lane of d1Lanes)test('LP04 B manual completion and reload '+lane.activity+' for every resident',()=>{
 for(const id of ['alex','mira','resident_3','resident_4']){
   const {seed,target}=d1Fixture(id.startsWith('resident_')?4:2,lane);
   let root=loadHousehold(clone(seed)),actor=getActor(root,id);
   // Suppress unrelated autonomous choices while exercising manual FIFO.
   root.autonomy.enabled=false;
   const content=lane.tag==='books'?READING_CONTENT_ID:lane.tag==='drawing'?PAINT_CONTENT_IDS[0]:MUSIC_CONTENT_IDS[lane.activity===MUSIC_DANCE_ACTIVITY_ID?1:0];
   const cmd={type:'activity',activityId:lane.activity,contentId:content,targetInstanceId:target,
     ...(lane.tag==='drawing'?{paintMode:'practice',paintExpectedPrice:0}:{})};
   if(id.startsWith('resident_')){
     assert.ok(enqueueAction(root.actionQueues,id,cmd));tickHousehold(root,.1);
   }else assert.ok(chooseResidentAction(root,lane.action,false,id,target,lane.activity,content,
     null,null,null,false,false,cmd.paintMode??null,cmd.paintExpectedPrice??null));
   assert.equal(actor.action?.automatic,false,id+' admitted');
   let used=false,reloaded=false;
   for(let i=0;i<1200&&actor.action;i++){
     if(!id.startsWith('resident_'))d1LegacyArrival(root,id);
     tickHousehold(root,.25);
     if(actor.action?.phase==='using'&&actor.activitySession?.elapsed>0){
       used=true;
       assert.equal(actor.hobbyHabits,undefined,id+' not completed');
       if(!reloaded&&actor.activitySession.elapsed>=5){
         root=loadHousehold(clone(root));actor=getActor(root,id);reloaded=true;
       }
     }
   }
   assert.ok(used&&reloaded,id+' actual use/reload');
   assert.equal(actor.event,lane.event,id+' complete');
   assert.equal(actor.activitySession,null);
   assert.deepEqual(restoreHobbyHabits(actor.hobbyHabits,id,root.minutes)?.evidence,{[lane.tag]:[0]},id+' only completed day');
   const after=loadHousehold(clone(root));
   assert.deepEqual(getActor(after,id).hobbyHabits,actor.hobbyHabits,id+' restored');
   for(const peer of residentIdsForSimulation(root).filter(x=>x!==id))
     assert.equal(getActor(root,peer).hobbyHabits,undefined,peer+' isolated');
   assert.equal(root.shop.credits,seed.shop.credits);
 }
});

// Controlled repeated-day training. Each day starts from the same qualified
// physical fixture, transfers only the actor's previously earned evidence,
// and completes through the real executor. This is not a continuous 3-day soak.
import {bothHobbies} from './lp-03-b3-fixture.mjs';
function lp04TrainMusic(id){
 const lane=d1Lanes[1],{seed,target}=d1Fixture(id.startsWith('resident_')?4:2,lane);
 let earned;
 for(let day=0;day<3;day++){
   const raw=clone(seed);raw.minutes=480+1440*day;
   raw.autonomy.enabled=false;
   for(const who of residentIdsForSimulation(raw))getActor(raw,who).minutes=raw.minutes;
   if(earned)getActor(raw,id).hobbyHabits=clone(earned);
   const root=loadHousehold(raw),a=getActor(root,id);
   if(id.startsWith('resident_')){
     assert.ok(enqueueAction(root.actionQueues,id,{type:'activity',activityId:MUSIC_ACTIVITY_ID,contentId:MUSIC_CONTENT_IDS[0],targetInstanceId:target}));
     tickHousehold(root,.1);
   }else assert.ok(chooseResidentAction(root,'music',false,id,target,MUSIC_ACTIVITY_ID,MUSIC_CONTENT_IDS[0]));
   assert.equal(a.action?.automatic,false,id+' manual training admission');
   for(let i=0;i<1200&&a.action;i++){
     if(!id.startsWith('resident_'))d1LegacyArrival(root,id);
     tickHousehold(root,.25);
   }
   assert.equal(a.event,lane.event,id+' day '+day+' native completion');
   assert.deepEqual(a.hobbyHabits?.evidence,{music:Array.from({length:day+1},(_,i)=>i)});
   earned=clone(a.hobbyHabits);
 }
 return earned;
}
test('LP04 B paired learned choice in same eligible world, all resident IDs and negative controls',()=>{
 const seed2=bothHobbies().root,seed4=d2Seed(4);
 // The comparison concerns hobbies, not shift phase. The no-career fixture
 // remains identical in both arms and avoids advancing unrelated obligations.
 seed4.careerSystem=clone(newHousehold().careerSystem);
 for(const id of ['alex','mira','resident_3','resident_4']){
   const earned=lp04TrainMusic(id);
   const raw=clone(id.startsWith('resident_')?seed4:seed2);
   raw.minutes=2*1440+600;raw.autonomy.enabled=true;
   for(const who of residentIdsForSimulation(raw)){
     const a=getActor(raw,who);a.minutes=raw.minutes;a.autonomy.enabled=true;
     a.autonomy.nextAt=who===id?0:raw.minutes+1440;
     a.mind.wish=null;a.mind.mood.value=80;
     Object.assign(a.needs,{energy:90,hunger:95,bladder:95,hygiene:95,social:95,fun:65});
     a.personality=createProfile(['habits.neat','coordination.agile'],{likes:who===id?['books','music']:[],dislikes:[]});
   }
   const baseline=loadHousehold(clone(raw)),b=getActor(baseline,id);
   b.mind.wish=null;b.mind.mood.value=80;
   assert.ok(d1Start(baseline,id),id+' baseline legal admission');
   assert.equal(b.action?.activityId,READING_ACTIVITY_ID,id+' baseline fixed order');
   getActor(raw,id).hobbyHabits=earned;
   const candidate=loadHousehold(clone(raw)),a=getActor(candidate,id);
   a.mind.wish=null;a.mind.mood.value=80;
   assert.ok(d1Start(candidate,id),id+' learned legal admission');
   assert.equal(a.action?.activityId,MUSIC_ACTIVITY_ID,id+' habit changes actual selected lane');
   assert.equal(a.action.automatic,true);
   const before=clone(a.hobbyHabits);
   for(let i=0;i<1200&&a.action;i++){
     if(!id.startsWith('resident_'))d1LegacyArrival(candidate,id);
     tickHousehold(candidate,.25);
   }
   assert.equal(a.event,'Слушать музыку — готово',id+' actual learned completion');
   assert.deepEqual(a.hobbyHabits,before,id+' no self reinforcement');
   for(const peer of residentIdsForSimulation(candidate).filter(x=>x!==id))
     assert.equal(getActor(candidate,peer).hobbyHabits,undefined);
   const dislike=loadHousehold(clone(raw)),d=getActor(dislike,id);
   d.mind.wish=null;d.mind.mood.value=80;d.personality=createProfile(['habits.neat','coordination.agile'],{likes:['books'],dislikes:['music']});
   assert.ok(d1Start(dislike,id));assert.equal(d.action?.activityId,READING_ACTIVITY_ID);
   const urgent=loadHousehold(clone(raw)),u=getActor(urgent,id);
   u.mind.wish=null;u.needs.hunger=10;
   d1Start(urgent,id);assert.ok(!['music','hobby','paint'].includes(u.action?.id),id+' care veto');
   const queued=loadHousehold(clone(raw)),q=getActor(queued,id);
   q.mind.wish=null;q.mind.mood.value=80;
   assert.ok(enqueueAction(queued.actionQueues,id,{type:'object',actionId:'fridge'}));
   assert.equal(d1Start(queued,id),false,id+' FIFO veto');
 }
});

import {storeMarketItem} from '../src/furniture-shop.js';
test('LP04 C canceled or lost source after actual use does not grant habit',()=>{
 for(const id of ['alex','mira','resident_3','resident_4']){
   const {seed,target}=d1Fixture(id.startsWith('resident_')?4:2,d1Lanes[1]);
   const root=loadHousehold(clone(seed)),a=getActor(root,id);
   root.autonomy.enabled=false;
   if(id.startsWith('resident_')){
     assert.ok(enqueueAction(root.actionQueues,id,{type:'activity',activityId:MUSIC_ACTIVITY_ID,contentId:MUSIC_CONTENT_IDS[0],targetInstanceId:target}));
     tickHousehold(root,.1);
   }else assert.ok(chooseResidentAction(root,'music',false,id,target,MUSIC_ACTIVITY_ID,MUSIC_CONTENT_IDS[0]));
   for(let i=0;i<1200&&!(a.action?.phase==='using'&&a.activitySession?.elapsed>1);i++){
     assert.ok(a.action,id+' active');
     if(!id.startsWith('resident_'))d1LegacyArrival(root,id);
     tickHousehold(root,.25);
   }
   assert.ok(a.activitySession?.elapsed>1,id+' actual exposure');
   assert.equal(a.hobbyHabits,undefined);
   // Fault-inject a source disappearing (normal editor rejects reserved items).
   const removed=storeMarketItem(root.world.furniture,root.shop,target);assert.ok(removed.ok);
   root.world.furniture=removed.world;root.shop=removed.shop;
   tickHousehold(root,1);
   assert.equal(a.action,null,id+' canceled on missing source');
   assert.equal(a.activitySession,null);
   assert.equal(a.hobbyHabits,undefined,id+' no receipt');
   assert.equal(getActor(loadHousehold(clone(root)),id).hobbyHabits,undefined);
 }
});
test('LP04 C seven continuous modeled days after training: decay, no self reinforcement, care and wallet',()=>{
 const seed=d2Seed(4);
 seed.minutes+=2*1440;
 const earned={};
 for(const id of ['alex','resident_3']){
   earned[id]=lp04TrainMusic(id);
   getActor(seed,id).hobbyHabits=clone(earned[id]);
 }
 for(const id of residentIdsForSimulation(seed))getActor(seed,id).minutes=seed.minutes;
 const result=d2Run(seed,['music','books','music',null],'lp04-trained',{ids:['alex','resident_3'],earned});
 assert.equal(result.length,1);assert.equal(result[0].day,7);
 console.log('LP04 C seven-day modeled outcome '+JSON.stringify(result[0]));
});

// LP04 C R2: reproduce actual browser fixture restore, without post-load
// mood/wish edits. The default sofa wish makes the old comparison ineligible.
test('LP04 C restored mature wish blocks old browser fixture; satisfied wish qualifies both arms',()=>{
 const {root}=bothHobbies();
 root.minutes=2*1440+600;root.otherSim.minutes=root.minutes;
 root.autonomy.enabled=true;root.autonomy.nextAt=0;root.otherSim.autonomy.nextAt=root.minutes+1440;
 root.relationship.nextSocialAt=root.minutes+1440;
 root.personality=createProfile(['habits.neat','coordination.agile'],{likes:['books','music'],dislikes:[]});
 Object.assign(root.needs,{energy:100,hunger:95,bladder:95,hygiene:95,social:95,fun:65});
 root.mind.wish=null;
 const old=loadHousehold(clone(root));
 assert.equal(old.mind.wish?.id,'sofa');
 assert.equal(residentAutonomousChoice(old,'alex'),'sofa');
 assert.equal(residentHobbyOpportunity(old,'alex'),null);
 root.mind.wish={id:'bed',since:root.minutes,until:root.minutes+480};
 const a=loadHousehold(clone(root));
 assert.equal(a.mind.wish.id,'bed');
 assert.equal(residentAutonomousChoice(a,'alex'),null);
 assert.equal(residentHobbyOpportunity(a,'alex')?.activityId,READING_ACTIVITY_ID);
 const learned=lp04TrainMusic('alex');root.hobbyHabits=learned;
 const b=loadHousehold(clone(root));
 assert.equal(residentAutonomousChoice(b,'alex'),null);
 assert.equal(residentHobbyOpportunity(b,'alex')?.activityId,MUSIC_ACTIVITY_ID);
});
