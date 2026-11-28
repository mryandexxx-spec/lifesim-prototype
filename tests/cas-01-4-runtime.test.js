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
function resident(id,name,position){
  const actor=newGame();
  actor.personality.name=name;
  actor.position={...position};
  return {id,identity:{firstName:name,lastName:'Ладный',lifeStage:'adult'},actor};
}
function withPopulation({fourthAtHome=true}={}){
  const root=newHousehold();
  root.autonomy.enabled=false;root.otherSim.autonomy.enabled=false;
  const three=nearestWalkable({x:-3.2,z:2.6},root.world);
  const four=nearestWalkable({x:3.5,z:2.6},root.world);
  root.population={
    schema:1,nextResidentSerial:5,
    residentsById:{
      resident_3:resident('resident_3','Вера',three),
      resident_4:resident('resident_4','Игорь',four)
    },
    linksByResident:{
      alex:{familyId:'family_1',dwellingId:'dwelling_1'},
      mira:{familyId:'family_2',dwellingId:'dwelling_1'},
      resident_3:{familyId:'family_1',dwellingId:'dwelling_1'},
      resident_4:{familyId:'family_1',dwellingId:fourthAtHome?'dwelling_1':'dwelling_2'}
    },
    kinship:[]
  };
  return loadHousehold(clone(root));
}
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
test('LP03 C4 liked drawing selects free practice only with valid enabled market, paid modes forbidden',()=>{
 for(const market of [false,true]){
   const {root,target}=practiceFixture({market}),id='resident_3',a=getActor(root,id);
   root.minutes=8*60;root.autonomy.enabled=true;a.autonomy.enabled=true;a.autonomy.nextAt=0;
   Object.assign(a.needs,{energy:90,hunger:90,bladder:90,hygiene:90,social:90,fun:65});
   a.mind.mood.value=80;a.mind.wish=null;a.personality=createProfile(['habits.neat','coordination.agile'],{likes:['drawing'],dislikes:[]});
   assert.equal(artAdmissionQuote(root,id,'speculative',PAINT_CONTENT_IDS[0]).ok,false);
   assert.equal(artAdmissionQuote(root,id,'commission',PAINT_CONTENT_IDS[0]).ok,false);
   assert.equal(startAdditionalResidentAutonomy(root,id),market);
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
