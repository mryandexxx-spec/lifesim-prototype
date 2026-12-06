import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite} from '../src/independent-migration-stage.js';
import {savedResidentActor,isIndependentIntegratedHousehold} from '../src/resident-registry.js';
import {BUILD_LOT,BUILD_STEP} from '../src/construction.js';
import {nearestWalkable,findPath,isClearLine} from '../src/navigation.js';
import {newActionQueues,restoreActionQueues,enqueueAction,parkQueuedHead,removeQueuedAction,dispatchActionQueues,
  prepareQueueEdit,upgradeActionQueuesForTravel,restoreTravelActionQueues} from '../src/action-queue.js';
import {createCityCatalog} from '../src/city/catalog.js';
import {createSpatialGeometry,spatialPositionToCity} from '../src/city/spatial.js';
import {planTravelAction,validateTravelAction,stepTravel,stopTravel,authenticTravelStep} from '../src/city/travel.js';
import {newTravelGroups,validateTravelLedger,projectTravelEnqueue,projectTravelDispatch,
  projectTravelCancel,projectTravelStepResult} from '../src/city/travel-groups.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const xy=(x,z)=>({x,z}),tr=(x,z,yaw=0)=>({x,z,yaw});
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ids=['alex','mira'];
function fixture(){
 const initial=loadHousehold(copy(newHousehold('2026-11-21')));
 setHouseholdAutonomy(initial,false);
 const store=new Map([['source',JSON.stringify(initial)]]);
 const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const session=openIndependentStorageSession(storage,'source','candidate');
 assert.equal(session.status,'ready',session.reason);ok(session.write());
 const root=session.root;assert.ok(isIndependentIntegratedHousehold(root));
 const actors=Object.fromEntries(ids.map(id=>[id,{...copy(savedResidentActor(root,id)),place:{kind:'lot',lotId:'home'}}]));
 const gate=nearestWalkable(xy(-.65,3.45),root.world);
 assert.ok(gate&&ids.every(id=>findPath(actors[id].position,gate,root.world)));
 const previewPortal=xy(1,0),previewCity=xy(29,14);
 const road=[gate,xy(gate.x,14),previewCity];
 const catalog={schema:1,cityId:'travel-test',revision:2,
  districts:[{id:'d-home',nameKey:'d-home',transform:tr(0,0),available:true},
    {id:'d-other',nameKey:'d-other',transform:tr(30,10,Math.PI/2),available:true}],
  lots:[{id:'home',districtId:'d-home',addressKey:'home',kind:'residential',transform:tr(0,0),
    bounds:BUILD_LOT,step:BUILD_STEP,available:true,manifestId:'home'},
   {id:'preview',districtId:'d-other',addressKey:'preview',kind:'residential',transform:tr(4,0,Math.PI/2),
    bounds:{minX:-3,maxX:3,minZ:-3,maxZ:3},step:.5,available:true,manifestId:'preview'}],
  portals:[{id:'p-home',lotId:'home',point:gate},{id:'p-out',districtId:'d-home',point:gate},
    {id:'p-preview',lotId:'preview',point:previewPortal}],
  edges:[{id:'e-exit',from:'p-home',to:'p-out',cost:0,enabled:true},
    {id:'e-road',from:'p-out',to:'p-preview',cost:5,enabled:true},
    {id:'e-back',from:'p-preview',to:'p-out',cost:5,enabled:true},
    {id:'e-return',from:'p-out',to:'p-home',cost:0,enabled:true}],
  legacyMappings:[{sourceSchema:1,lotId:'home'}]};
 const spec={schema:1,revision:2,lotAccess:[{lotId:'home',access:'home'},{lotId:'preview',access:'preview'}],
  corridors:[{edgeId:'e-exit',kind:'threshold'},{edgeId:'e-return',kind:'threshold'},
    {edgeId:'e-road',kind:'walk',halfWidth:1,points:road},
    {edgeId:'e-back',kind:'walk',halfWidth:1,points:[...road].reverse()}]};
 const make=(c=catalog,s=spec)=>ok(createSpatialGeometry(ok(createCityCatalog(c)).catalog,s)).spatial;
 const spatial=make();
 const nav={localPath:(lot,a,b)=>lot==='home'?findPath(a,b,root.world):[b],
  localClear:(lot,a,b)=>lot==='home'?isClearLine(a,b,root.world):
    [a,b].every(p=>Math.abs(p.x)<=2.9&&Math.abs(p.z)<=2.9),
  cityClear:()=>true};
 const queues=upgradeActionQueuesForTravel(root.actionQueues,ids,'home');
 assert.ok(queues);
 return {root,session,storage,actors,queues,groups:newTravelGroups(),spatial,nav,gate,road,catalog,spec,make};
}
const request=()=>({toPortalId:'p-preview',participants:[
 {residentId:'alex',arrivalPoint:xy(-1,-1)},{residentId:'mira',arrivalPoint:xy(1,1)}]});
const placeOf=(s,a)=>ok(spatialPositionToCity(s,a.place,a.position)).point;
function adoptStep(f,id,transition){
 const projected=ok(projectTravelStepResult(f.spatial,f.queues,f.groups,f.actors,id,transition));
 Object.assign(f.actors[id],projected.actorPatch);f.groups=projected.groups;
 assert.ok(validateTravelLedger(f.spatial,f.queues,f.groups,f.actors));
}
function activate(f){
 const e=ok(projectTravelEnqueue(f.spatial,f.queues,f.groups,f.actors,request()));
 f.queues=e.queues;f.groups=e.groups;
 const d=ok(projectTravelDispatch(f.spatial,f.queues,f.groups,f.actors,e.travelId,{canStart:()=>true,navFor:()=>f.nav}));
 f.queues=d.queues;f.groups=d.groups;
 for(const [id,a] of Object.entries(d.actions))f.actors[id].action=a;
 return e.travelId;
}
test('queue2 preserves native FIFO, strict home scope and old reader rejection',()=>{
 const f=fixture(),q=f.root.actionQueues;
 assert.ok(enqueueAction(q,'alex',{type:'object',actionId:'sofa'}));
 assert.ok(enqueueAction(q,'mira',{type:'move',x:0,z:0}));
 assert.ok(parkQueuedHead(q,'alex',q.byResident.alex[0].seq,'resource-busy',f.root.minutes));
 const q2=upgradeActionQueuesForTravel(q,ids,'home');
 assert.deepEqual(q2.byResident,q.byResident);assert.deepEqual(q2.blockedByResident,q.blockedByResident);
 assert.equal(q2.nextSeq,q.nextSeq);
 assert.deepEqual(restoreTravelActionQueues(copy(q2),ids,'home'),q2);
 assert.notDeepEqual(restoreActionQueues(q2,ids),q2);
 assert.equal(restoreTravelActionQueues(q2,ids,'preview'),null);
 const invalid=copy(q);invalid.extra=true;
 assert.equal(upgradeActionQueuesForTravel(invalid,ids,'home'),null);
 const original=f.root.actionQueues;
 f.root.actionQueues=q2;
 assert.equal(prepareIndependentCheckpointWrite(f.root).ok,false,'old strict native writer must not erase v2 data');
 f.root.actionQueues=original;
});
test('atomic group enqueue, exact head barrier, ordinary edit preserves travel',()=>{
 const f=fixture(),q=f.queues;
 const old=enqueueAction(q,'alex',{type:'object',actionId:'sofa'});
 const before=JSON.stringify([q,f.groups,f.actors]);
 const e=ok(projectTravelEnqueue(f.spatial,q,f.groups,f.actors,request()));
 assert.equal(JSON.stringify([q,f.groups,f.actors]),before,'no live mutation');
 const ref=e.queues.byResident.mira[0];
 assert.equal(ref.travelId,e.travelId);assert.ok(ref.seq>old.seq);
 assert.equal(removeQueuedAction(e.queues,'mira',ref.seq),false);
 assert.equal(parkQueuedHead(e.queues,'mira',ref.seq,'resource-busy'),false);
 assert.equal(prepareQueueEdit(e.queues,{type:'remove-pending',residentId:'mira',seq:ref.seq},0).ok,false);
 assert.equal(enqueueAction(e.queues,'mira',{type:'travel',travelId:99}),null);
 let sawTravel=false;
 dispatchActionQueues(e.queues,{canStart:(_,r)=>{if(r.type==='travel')sawTravel=true;return false;},start:()=>true});
 assert.equal(sawTravel,false);
 assert.equal(projectTravelDispatch(f.spatial,e.queues,e.groups,f.actors,e.travelId,{canStart:()=>true,navFor:()=>f.nav}).ok,false);
 assert.ok(parkQueuedHead(e.queues,'alex',old.seq,'unreachable-route',f.root.minutes));
 const waiting=JSON.stringify(e.queues);
 assert.equal(projectTravelDispatch(f.spatial,e.queues,e.groups,f.actors,e.travelId,{canStart:id=>id==='alex',navFor:()=>f.nav}).ok,false);
 assert.equal(JSON.stringify(e.queues),waiting);
 const start=ok(projectTravelDispatch(f.spatial,e.queues,e.groups,f.actors,e.travelId,{canStart:()=>true,navFor:()=>f.nav}));
 assert.equal(start.queues.byResident.alex.length,0);assert.equal(start.queues.byResident.mira.length,0);
 assert.equal(start.queues.blockedByResident.alex[0].seq,old.seq);
 assert.ok(Object.values(start.actions).every(a=>a.id==='travel'));
 assert.equal(JSON.stringify(e.queues),waiting);
});
test('capacity, malformed references, group cancellation and portal spacing fail closed',()=>{
 const f=fixture();
 for(let i=0;i<12;i++)assert.ok(enqueueAction(f.queues,'mira',{type:'object',actionId:'sofa'}));
 const before=JSON.stringify(f.queues);
 assert.equal(projectTravelEnqueue(f.spatial,f.queues,f.groups,f.actors,request()).ok,false);
 assert.equal(JSON.stringify(f.queues),before);
 f.queues=upgradeActionQueuesForTravel(newActionQueues(ids),ids,'home');
 const bad=request();bad.participants[0].arrivalPoint=xy(1,0);
 assert.equal(projectTravelEnqueue(f.spatial,f.queues,f.groups,f.actors,bad).ok,false);
 const old=enqueueAction(f.queues,'alex',{type:'object',actionId:'sofa'});
 const e=ok(projectTravelEnqueue(f.spatial,f.queues,f.groups,f.actors,request()));
 const later=enqueueAction(e.queues,'alex',{type:'object',actionId:'mirror'});
 const corrupted=copy(e.queues);corrupted.byResident.mira=[];
 assert.equal(validateTravelLedger(f.spatial,corrupted,e.groups,f.actors),false);
 const malformed=copy(e.groups);malformed.byId[e.travelId].participants[0].seq++;
 assert.equal(validateTravelLedger(f.spatial,e.queues,malformed,f.actors),false);
 const cancelled=ok(projectTravelCancel(f.spatial,e.queues,e.groups,f.actors,e.travelId));
 assert.deepEqual(cancelled.queues.byResident.alex.map(r=>r.seq),[old.seq,later.seq]);
 assert.deepEqual(cancelled.groups,newTravelGroups());
 assert.deepEqual(cancelled.actions,{});
});
test('actual native A* to door, physical threshold, rotated arrival and last group cleanup',()=>{
 const f=fixture(),travelId=activate(f),original=JSON.stringify(f.root);
 const actualStart=copy(f.actors.alex.position);
 assert.ok(validateTravelAction(f.spatial,f.actors.alex));
 let total=0,stages=new Set(),iterations=0;
 for(const id of ids){
  const a=f.actors[id];
  while(a.action&&iterations++<1500){
   const prev=placeOf(f.spatial,a),transition=ok(stepTravel(f.spatial,a,.45,f.nav));
   const next=placeOf(f.spatial,transition);assert.ok(dist(prev,next)<=.450011);
   assert.ok(transition.meters<=.45);assert.notEqual(transition.status,'blocked');
   stages.add(a.action.stage);total+=transition.meters;
   if(transition.place.kind==='lot'&&transition.place.lotId==='home')
    assert.ok(isClearLine(a.position,transition.position,f.root.world));
   adoptStep(f,id,transition);
  }
  assert.equal(a.action,null);assert.equal(a.place.lotId,'preview');
  assert.deepEqual(a.position,request().participants.find(x=>x.residentId===id).arrivalPoint);
  if(id==='alex')assert.ok(f.groups.byId[travelId],'Mira still owns active group');
 }
 assert.ok(iterations<1500&&total>dist(actualStart,f.gate));
 assert.deepEqual([...stages].sort(),['arrival','exit','street']);
 assert.deepEqual(f.groups,newTravelGroups());
 assert.equal(JSON.stringify(f.root),original,'detached transition did not write native root');
 const a=placeOf(f.spatial,f.actors.alex);
 // district rotation + lot rotation = pi, translation (30,14)
 assert.ok(dist(a,xy(31,15))<1e-8);
});
test('mid-street stop, blocked motion, authentic step and replan from saved point',()=>{
 const f=fixture(),id='alex',travelId=activate(f),a=f.actors[id];
 while(a.place.kind!=='street'){const r=ok(stepTravel(f.spatial,a,.45,f.nav));assert.notEqual(r.status,'blocked');adoptStep(f,id,r);}
 let step=ok(stepTravel(f.spatial,a,.45,f.nav));
 assert.equal(step.status,'moving');
 const fake=copy(step);assert.equal(projectTravelStepResult(f.spatial,f.queues,f.groups,f.actors,id,fake).ok,false);
 assert.equal(authenticTravelStep(f.spatial,a,step),true);
 adoptStep(f,id,step);
 assert.equal(authenticTravelStep(f.spatial,a,step),false,'stale actor stamp');
 const pointBefore=copy(a.position),placeBefore=copy(a.place);
 const blocked=ok(stepTravel(f.spatial,a,.45,{...f.nav,cityClear:()=>false}));
 assert.equal(blocked.status,'blocked');assert.deepEqual(blocked.position,pointBefore);
 assert.equal(blocked.meters,0);
 const stopped=ok(stopTravel(f.spatial,a));
 assert.deepEqual(stopped.position,pointBefore);assert.deepEqual(stopped.place,placeBefore);
 const cancel=ok(projectTravelCancel(f.spatial,f.queues,f.groups,f.actors,travelId));
 f.groups=cancel.groups;f.queues=cancel.queues;
 for(const [id,act] of Object.entries(cancel.actions))f.actors[id].action=act;
 assert.deepEqual(a.position,pointBefore);assert.deepEqual(a.place,placeBefore);
 const back=ok(planTravelAction(f.spatial,a,{travelId:40,toPortalId:'p-home',arrivalPoint:f.gate},f.nav)).action;
 assert.equal(back.stage,'street');assert.equal(back.edgeIds[0],a.place.edgeId);
 assert.ok(back.edgeIds.includes('e-back'));assert.equal(a.action,null);
 const restored=copy({...a,action:back});
 assert.ok(validateTravelAction(f.spatial,restored));
 restored.action.edgeIndex=1;assert.equal(validateTravelAction(f.spatial,restored),false);
 const malformed=copy({...a,action:back});malformed.position.x=99999;
 assert.equal(validateTravelAction(f.spatial,malformed),false);
});
test('occupied disabled edge may exit but no new admission into it',()=>{
 const f=fixture(),c=copy(f.catalog);c.edges.find(e=>e.id==='e-road').enabled=false;
 const s=f.make(c,f.spec);
 const fromHome=planTravelAction(s,f.actors.alex,{travelId:3,toPortalId:'p-preview',arrivalPoint:xy(-1,-1)},f.nav);
 assert.equal(fromHome.ok,false);
 const onRoad={...f.actors.alex,action:null,place:{kind:'street',edgeId:'e-road',segmentIndex:0},
  position:xy(f.road[0].x,(f.road[0].z+f.road[1].z)/2)};
 const planned=ok(planTravelAction(s,onRoad,{travelId:3,toPortalId:'p-preview',arrivalPoint:xy(-1,-1)},f.nav));
 onRoad.action=planned.action;
 assert.ok(validateTravelAction(s,onRoad));
 const moved=ok(stepTravel(s,onRoad,.3,f.nav));
 assert.equal(moved.status,'moving');assert.ok(dist(onRoad.position,moved.position)>.29);
 const returning=ok(planTravelAction(f.spatial,{...onRoad,action:null},{travelId:4,toPortalId:'p-home',arrivalPoint:f.gate},f.nav));
 const closedFuture=copy(f.catalog);closedFuture.edges.find(e=>e.id==='e-back').enabled=false;
 assert.equal(validateTravelAction(f.make(closedFuture,f.spec),{...onRoad,action:returning.action}),false);
});
