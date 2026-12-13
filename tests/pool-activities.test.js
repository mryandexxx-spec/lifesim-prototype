import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,tickHousehold} from '../src/household.js';
import {sanitizeQueueCommand,enqueueAction,pendingActions} from '../src/action-queue.js';
import {poolCellIndex} from '../src/pool-topology.js';
import {poolActionStatus,poolActivityLabel} from '../src/pool-touch-policy.js';
import {beginPoolSwim,arrivePoolApproach,advancePoolSwim,requestPoolExit,validateCheckpointPoolSwim} from '../src/pool-swim-runtime.js';
import {poolSwimVisualFrame} from '../src/pool-swim-visual.js';
import {currentSkillLevel} from '../src/skills-engine.js';
import {HOBBY_SKILLS} from '../src/hobby-reading.js';
const poolId='pool-1',base=poolCellIndex(3.25,6.25);
const task=(actionId,targetId)=>({type:'pool',poolId,actionId,...(targetId?{targetId}:{})});
function home(w=14,h=6){
 const r=newHousehold('2026-11-25');
 for(const a of [r,r.otherSim]){
  a.autonomy.enabled=false;
  for(const key in a.needs)a.needs[key]=65;
 }
 r.world.outdoors={...r.world.outdoors,revision:1,pools:[{poolId,cells:Array.from({length:w*h},(_,i)=>base+i%w+Math.floor(i/w)*64)}],
  poolFixtures:[{fixtureId:'fixture-1',poolId,kind:'ladder',edgeCell:base,side:'west',purchasePriceCredits:120}],nextPoolId:2,nextFixtureId:2};
 return r;
}
const close=(v,n)=>assert.ok(Math.abs(v-n)<1e-7,v+' != '+n);
const restore=r=>loadHousehold(JSON.parse(JSON.stringify(r)));
const actor=(r,id)=>id==='alex'?r:r.otherSim;
function start(r,mode,id='alex'){
 assert.equal(poolActionStatus(r,id,poolId,task(mode)).available,true);
 const a=actor(r,id);
 const plan=beginPoolSwim(r,id,task(mode));assert.ok(plan);
 a.position={...a.action.dryApproach};
 assert.ok(arrivePoolApproach(r,id));
 for(let j=0;j<90&&a.action.stage!=='swimming';j++)advancePoolSwim(r,id,.3);
 assert.equal(a.action.stage,'swimming');assert.equal(a.action.waterElapsed,0);
 return a;
}
const cases=[
 ['train',45,{fun:10,energy:-14,hunger:-4,hygiene:-3},'Тренируется'],
 ['float',30,{fun:10,energy:2,hygiene:-.5},'Лежит на воде'],
 ['rest',30,{fun:6,energy:3,hygiene:-.5},'Отдыхает в воде']
];
test('typed pool command has one real owner and chat has one other household member',()=>{
 const read=c=>sanitizeQueueCommand('alex',c,['alex','mira']);
 for(const [mode] of cases)assert.deepEqual(read(task(mode)),task(mode));
 assert.deepEqual(read(task('chat','mira')),task('chat','mira'));
 for(const bad of [task('chat'),task('chat','alex'),task('chat','resident_3'),task('train','mira'),task('unknown'),{...task('float'),fixtureId:'fixture-1'}])assert.equal(read(bad),null);
});
for(const [mode,duration,effects,label] of cases)for(const [id,dt] of [['alex',.1],['mira',.9]]){
 test(id+' '+mode+' native elapsed, pause, cold save, exact end and no free-swim award',()=>{
  let r=home(),a=start(r,mode,id);
  const old={...a.needs};
  const check=()=>{
   for(const [need,n] of Object.entries(old))close(a.needs[need],n+(effects[need]||0)*a.action.waterElapsed/duration);
   close(a.skills?.xpById.fitness||0,mode==='train'?a.action.waterElapsed:0);
   assert.ok(validateCheckpointPoolSwim(r,id));
  };
  advancePoolSwim(r,id,duration*.5);check();
  assert.ok(poolActivityLabel(a.action).includes(label));assert.match(poolActivityLabel(a.action),/50%/);
  const before=structuredClone(a.action);
  r.paused=true;advancePoolSwim(r,id,3);r.paused=false;
  assert.deepEqual(a.action,before);
  r=restore(r);a=actor(r,id);assert.deepEqual(a.action,before);check();
  const pose=poolSwimVisualFrame(r.world,a.action);
  if(mode==='float')assert.ok(pose.pitch < -75);
  if(mode==='rest')assert.ok(Math.abs(pose.pitch)<12);
  for(let i=0;i<500&&a.action.stage==='swimming';i++){advancePoolSwim(r,id,dt);check()}
  assert.equal(a.action.stage,'exiting');close(a.action.waterElapsed,duration);
  if(mode==='train')assert.equal(currentSkillLevel(a.skills,HOBBY_SKILLS,'fitness'),1);
  for(let i=0;i<150&&a.action;i++)advancePoolSwim(r,id,.3);
  assert.equal(a.action,null);assert.notEqual(a.event,'Завершил плавание');
 });
}
test('real training corridor and raised admission are required on both status and start',()=>{
 const c=task('train');
 for(const [w,h,energy,bladder] of [[4,4,70,50],[14,6,54,60],[14,6,80,34]]){
  const r=home(w,h);Object.assign(r.needs,{energy,bladder});
  assert.equal(poolActionStatus(r,'alex',poolId,c).available,false);
  assert.equal(beginPoolSwim(r,'alex',c),null);
  assert.ok(beginPoolSwim(r,'alex',task('swim')));
 }
});

import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor} from '../src/household.js';
import {getPair} from '../src/social-graph.js';
function four(){
 const r=withPopulation();r.world.outdoors=home().world.outdoors;
 for(const id of ['alex','mira','resident_3','resident_4']){
  const a=getActor(r,id);for(const n in a.needs)a.needs[n]=65;
 }
 return r;
}
function stepUntil(r,condition,max=700){
 for(let i=0;i<max&&!condition();i++)tickHousehold(r,.3);
 assert.ok(condition());
}
for(const [id,mode] of [['resident_3','float'],['resident_4','train'],['resident_3','rest']]){
 test('CAS queue and actual route, reload and fractional STOP '+mode,()=>{
  let r=four(),a=getActor(r,id);
  assert.ok(enqueueAction(r.actionQueues,id,{...task(mode),queuedAt:r.minutes}));
  stepUntil(r,()=>a.action?.waterElapsed>=1.2);
  assert.equal(pendingActions(r.actionQueues,id).length,0);
  const old=structuredClone(a.action);
  r=restore(r);a=getActor(r,id);assert.deepEqual(a.action,old);
  const xp=a.skills?.xpById.fitness??0;
  close(xp,mode==='train'?old.waterElapsed:0);
  assert.ok(requestPoolExit(r,id));stepUntil(r,()=>!a.action);
  close(a.skills?.xpById.fitness??0,xp);assert.equal(a.poolFirstSwimAt==null,true);
 });
}
for(const stop of [false,true])test('one shared ladder, addressed CAS pair, STOP='+stop,()=>{
 const id='resident_3',peer='resident_4';
 let r=four(),a=getActor(r,id),b=getActor(r,peer);
 const seq=r.socialGraph.nextSeq;
 assert.ok(enqueueAction(r.actionQueues,id,{...task('chat',peer),queuedAt:r.minutes}));
 stepUntil(r,()=>a.action?.waterElapsed>2);
 assert.equal(a.action.stage,'swimming');assert.equal(b.action.stage,'swimming');
 close(a.action.waterElapsed,b.action.waterElapsed);
 const p=poolSwimVisualFrame(r.world,a.action),q=poolSwimVisualFrame(r.world,b.action);
 const gap=Math.hypot(p.center.x-q.center.x,p.center.z-q.center.z);
 assert.ok(gap>=1&&gap<=1.4);close(Math.cos((p.yaw-q.yaw)*Math.PI/180),-1);
 assert.equal(r.socialGraph.nextSeq,seq);
 const old=[structuredClone(a.action),structuredClone(b.action)];
 r=restore(r);a=getActor(r,id);b=getActor(r,peer);assert.deepEqual([a.action,b.action],old);
 const baseline=[a.needs.social,b.needs.social];
 if(stop)assert.ok(requestPoolExit(r,peer));
 stepUntil(r,()=>!a.action&&!b.action);
 assert.equal(r.socialGraph.nextSeq,seq+Number(!stop));
 if(!stop)assert.equal(getPair(r.socialGraph,id,peer).events.at(-1).type,'leisure.accepted');
 for(const [j,person] of [a,b].entries()){
  const change=person.needs.social-baseline[j];
  assert.ok(stop?change<=0:change>16&&change<=20);
  assert.equal(person.poolFirstSwimAt==null,true);assert.equal(person.skills?.xpById.fitness,undefined);
 }
 r=restore(r);tickHousehold(r,2);assert.equal(r.socialGraph.nextSeq,seq+Number(!stop));
});
test('refusal never starts water occupancy or pays a receipt',()=>{
 const r=home(),seq=r.socialGraph.nextSeq;
 Object.assign(r.relationship.views.mira,{trust:0,tension:100});
 const result=beginPoolSwim(r,'alex',{...task('chat','mira'),seq:1});
 assert.ok(!result||result.refused);assert.equal(r.action,null);assert.equal(r.otherSim.action,null);
 assert.equal(r.socialGraph.nextSeq,seq);assert.equal(r.otherSim.needs.social,65);
});

for(const [mode,duration,effects] of cases){
 test(mode+' natural decay and activity increments share one household clock',()=>{
  const r=home(),base=home();start(r,mode);
  const old=structuredClone(r.needs);
  for(let i=0;i<duration*10;i++){
   tickHousehold(r,.1);tickHousehold(base,.1);
  }
  for(const key of Object.keys(old)){
   if(key!=='social')close(r.needs[key]-base.needs[key],effects[key]??0);
  }
  assert.equal(r.poolFirstSwimAt==null,true);
 });
 test(mode+' interrupted entry, active emergency and malformed cold data',()=>{
  const r=home();assert.ok(beginPoolSwim(r,'alex',task(mode)));
  r.position={...r.action.dryApproach};assert.ok(arrivePoolApproach(r,'alex'));
  advancePoolSwim(r,'alex',.1);advancePoolSwim(r,'alex',.75);
  const old=structuredClone(r.needs);assert.ok(requestPoolExit(r,'alex'));
  assert.ok(validateCheckpointPoolSwim(r,'alex'));
  for(let i=0;i<200&&r.action;i++)advancePoolSwim(r,'alex',.3);
  assert.equal(r.action,null);assert.deepEqual(r.needs,old);
  assert.equal(r.skills.xpById.fitness,undefined);
  const a=start(r,mode);advancePoolSwim(r,'alex',1.125);
  assert.ok(validateCheckpointPoolSwim(r,'alex'));
  for(const change of [{poolMode:'typo'},{waterElapsed:duration+1},{entryKind:'board'}]){
   const bad=structuredClone(r);Object.assign(bad.action,change);
   assert.equal(validateCheckpointPoolSwim(bad,'alex'),false);
  }
  const xp=a.skills?.xpById.fitness;
  r.needs.bladder=9;advancePoolSwim(r,'alex',.3);
  assert.equal(a.action.exitRequested,'urgent-needs');
  assert.equal(a.skills?.xpById.fitness,xp);
  close(a.action.waterElapsed,1.125);
 });
}
test('training caps only fitness and upgrades an old sparse profile',()=>{
 const r=home();assert.equal(Object.hasOwn(r.skills.xpById,'fitness'),false);
 const a=start(r,'train');a.skills.xpById={fitness:1379.75,cooking:17.5};
 advancePoolSwim(r,'alex',1);assert.deepEqual(a.skills.xpById,{fitness:1380,cooking:17.5});
 const save=restore(r);assert.deepEqual(save.skills,a.skills);
 assert.equal(currentSkillLevel(save.skills,HOBBY_SKILLS,'fitness'),10);
});

import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {snapshotIndependentHousehold,activeResidentActor} from '../src/resident-registry.js';
import {setIndependentHouseholdControls,tickIndependentSoloHousehold,prepareV1PlayerPoolStop} from '../src/resident-activity-runtime.js';
for(const mode of ['train','float','rest','chat','dry-chat','entry-chat','entry-swim']){
 test('bound save, quota failure and exact-owner stop '+mode,()=>{
  const dry=mode==='dry-chat',entry=mode.startsWith('entry-'),kind=mode.split('-').at(-1);
  const seed=restore(home()),id=mode.endsWith('chat')?'mira':'alex',source=JSON.stringify(seed);
  const bytes=new Map([['source',source]]);
  let fault=false;
  const store={getItem:k=>bytes.get(k)??null,setItem(k,v){
   if(fault)throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
   assert.equal(k,'bound');bytes.set(k,v);
  }};
  const open=()=>{
   const s=openIndependentStorageSession(store,'source','bound');assert.equal(s.status,'ready',s.reason);return s;
  };
  const s=open(),r=s.root;assert.ok(s.write().ok);
  assert.ok(setIndependentHouseholdControls(r,{paused:false,autonomy:false}));
  const c={...task(kind,mode.endsWith('chat')?'mira':null),queuedAt:r.minutes};
  assert.ok(enqueueAction(r.actionQueues,'alex',c));
  const person=activeResidentActor(r,id);
  for(let n=0;n<(dry?1:600)&&!(entry?person.action?.stage==='entering'&&person.action.elapsed>1:person.action?.waterElapsed>1);n++)assert.equal(tickIndependentSoloHousehold(r,.3),true);
  assert.equal(person.action?.stage,dry?'approaching':entry?'entering':'swimming');assert.equal(person.action.poolMode??'swim',kind);
  assert.ok(setIndependentHouseholdControls(r,{paused:true}));
  const save=s.write();assert.ok(save.ok,save.reason);
  const pre=bytes.get('bound'),a=person.action,before=snapshotIndependentHousehold(r);
  assert.deepEqual(snapshotIndependentHousehold(open().root),before);
  fault=true;
  assert.equal(s.stopPlayerPoolAction(r,id,a).ok,false);
  assert.equal(bytes.get('bound'),pre);assert.deepEqual(snapshotIndependentHousehold(r),before);
  fault=false;
  assert.equal(s.stopPlayerPoolAction(r,id,{...a}).ok,false);
  const result=s.stopPlayerPoolAction(r,id,a);assert.ok(result.ok,result.reason);
  assert.equal(s.stopPlayerPoolAction(r,id,a).ok,false);
  assert.equal(bytes.get('source'),source);
  const expected=structuredClone(before);
  if(dry)expected.people[id].actor.action.exitRequested='cancelled';
  else Object.assign(expected.people[id].actor.action,{exitRequested:'cancelled',stage:'exiting',waitElapsed:0,exitWetPath:null,phase:'using'});
  if(entry)expected.people[id].actor.action.entryCut=before.people[id].actor.action.elapsed;
  const live=open().root;
  assert.deepEqual(snapshotIndependentHousehold(live),expected);
  assert.ok(setIndependentHouseholdControls(live,{paused:false,autonomy:false}));
  for(let i=0;i<200&&['alex','mira'].some(id=>activeResidentActor(live,id).action);i++)assert.equal(tickIndependentSoloHousehold(live,.6),true);
  for(const key of ['alex','mira'])assert.equal(activeResidentActor(live,key).action,null);
  assert.equal(live.socialGraph.nextSeq,r.socialGraph.nextSeq);
 });
}

test('reserve the entire float envelope during approach, entry and active swimming',()=>{
 const r=home();start(r,'swim');
 const plan=beginPoolSwim(r,'mira',task('float'));assert.ok(plan);
 r.otherSim.position={...plan.action.dryApproach};assert.ok(arrivePoolApproach(r,'mira'));
 for(let i=0;i<80;i++){
  for(const id of ['alex','mira'])advancePoolSwim(r,id,.3);
  assert.ok(validateCheckpointPoolSwim(r,'alex'));
  assert.ok(validateCheckpointPoolSwim(r,'mira'));
 }
 const cold=restore(r);assert.deepEqual(cold.action,r.action);assert.deepEqual(cold.otherSim.action,r.otherSim.action);
});
test('both residents need a whole active tick after last arrival, in either queue order',()=>{
 for(const id of ['resident_3','resident_4'])for(const dt of [.3,.9]){
  const r=four(),peer=id==='resident_3'?'resident_4':'resident_3';
  const a=getActor(r,id),b=getActor(r,peer),seq=r.socialGraph.nextSeq;
  assert.ok(enqueueAction(r.actionQueues,id,{...task('chat',peer),queuedAt:r.minutes}));
  for(let j=0;j<600&&!(a.action?.stage==='swimming'&&b.action?.stage==='swimming');j++)tickHousehold(r,dt);
  assert.equal(a.action?.waterElapsed,0);assert.equal(b.action?.waterElapsed,0);
  const old=restore(r);requestPoolExit(old,peer);tickHousehold(old,dt);
  assert.equal(getActor(old,id).action?.waterElapsed,0);
  for(let j=0;j<Math.ceil(30/dt)-1;j++)tickHousehold(r,dt);
  assert.equal(r.socialGraph.nextSeq,seq);
  tickHousehold(r,dt);assert.equal(r.socialGraph.nextSeq,seq+1);
 }
});
test('native FIFO handoff holds the same water vertex with a fresh run identity',()=>{
 const r=home(),a=start(r,'float'),anchor=a.action.slotAnchor,run=a.action.runId;
 assert.ok(enqueueAction(r.actionQueues,'alex',{...task('train'),queuedAt:r.minutes}));
 tickHousehold(r,30);
 assert.equal(a.action.stage,'swimming');assert.equal(a.action.poolMode,'train');
 assert.equal(a.action.slotAnchor,anchor);assert.notEqual(a.action.runId,run);
 assert.equal(pendingActions(r.actionQueues,'alex').length,0);
 assert.equal(a.action.waterElapsed,0);assert.equal(a.skills?.xpById.fitness,undefined);
 assert.ok(validateCheckpointPoolSwim(r,'alex'));assert.deepEqual(restore(r).action,r.action);
});

import {considerAutonomousPool,recordAutonomousPoolStart} from '../src/pool-autonomy.js';
import {r91ActionIcon} from '../src/hud-panel.js';
test('one discretionary opportunity and daily budget for all modes including the invitee',()=>{
 for(const [mode,trigger] of [['train',{energy:91}],['rest',{energy:73}],['float',{fun:42}],['chat',{social:45}],['swim',{}]]){
  const r=home();
  for(const a of [r,r.otherSim]){
   a.autonomy.enabled=true;a.autonomy.nextAt=0;a.mind.mood.value=80;a.mind.wish=null;
   Object.assign(a.needs,{energy:82,hunger:80,bladder:80});
  }
  Object.assign(r.needs,trigger);
  const c=considerAutonomousPool(r,'alex');assert.equal(c?.actionId,mode);
  const plan=beginPoolSwim(r,'alex',c);assert.ok(plan?.action);plan.action.automatic=true;
  assert.ok(recordAutonomousPoolStart(r,'alex'));
  assert.equal(r.poolAutoRoutine.byResident.alex.count,1);
  assert.equal(r.poolAutoRoutine.byResident.mira.count,Number(mode==='chat'));
  requestPoolExit(r,'alex');r.minutes+=360;
  assert.equal(considerAutonomousPool(r,'alex'),null);
 }
});
test('compact water labels distinguish exercise and passive activities even on pause',()=>{
 for(const [label,short] of [['Тренируется','Спорт'],['Лежит на воде','На спине'],['Отдыхает в воде','Отдых'],['Общается в бассейне','Беседа']])
  assert.equal(r91ActionIcon('⏸ Пауза · '+label+' · 50%').short,short);
});

test('a late dry withdrawal cannot leave an orphaned swim in a checkpoint',()=>{
 for(const [key,value] of [['energy',30.05],['bladder',25.05]]){
  const seed=restore(home()),bytes=new Map([['source',JSON.stringify(seed)]]);
  const st={getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)};
  const s=openIndependentStorageSession(st,'source','bound');assert.ok(s.write().ok);
  const r=s.root;assert.ok(setIndependentHouseholdControls(r,{paused:false,autonomy:false}));
  activeResidentActor(r,'mira').needs[key]=value;
  const n=r.socialGraph.nextSeq;
  assert.ok(enqueueAction(r.actionQueues,'alex',{...task('chat','mira'),queuedAt:r.minutes}));
  for(let i=0;i<8;i++){
   assert.equal(tickIndependentSoloHousehold(r,.3),true);
   for(const id of ['alex','mira'])if(activeResidentActor(r,id).action)assert.ok(validateCheckpointPoolSwim(r,id));
  }
  assert.equal(activeResidentActor(r,'alex').action,null);
  assert.equal(activeResidentActor(r,'mira').action,null);
  assert.ok(s.write().ok);assert.equal(r.socialGraph.nextSeq,n);
 }
});
for(const stopId of ['resident_3','resident_4']){
 test('cancelled pair does not queue for an hour behind its own partner on the only landing: '+stopId,()=>{
  const id='resident_3',peer='resident_4';
  let r=four();
  const seq=r.socialGraph.nextSeq;
  assert.ok(enqueueAction(r.actionQueues,id,{...task('chat',peer),queuedAt:r.minutes}));
  stepUntil(r,()=>getActor(r,id).action?.waterElapsed>2);
  assert.ok(requestPoolExit(r,stopId));
  r=restore(r);
  const a=getActor(r,id),b=getActor(r,peer);
  stepUntil(r,()=>!a.action||!b.action,50);
  // One stationary resident occupies the only ladder. The second can
  // use the same safe shoreline fallback as a completed pair.
  const second=a.action?a:b;
  assert.equal(second.action?.stage,'exiting');
  stepUntil(r,()=>second.action?.stage==='recovering',25);
  assert.ok(second.action.exitRequested);
  assert.ok(validateCheckpointPoolSwim(r,second===a?id:peer));
  stepUntil(r,()=>!a.action&&!b.action,30);
  assert.ok(Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z)>.4);
  assert.equal(r.socialGraph.nextSeq,seq);
 });
}
