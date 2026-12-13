import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,tickHousehold,loadHousehold} from '../src/household.js';
import {enqueueAction,pendingActions} from '../src/action-queue.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {poolSwimVisualFrame,POOL_WATER_LEVEL} from '../src/pool-swim-visual.js';
import {poolActionStatus,poolActivityLabel} from '../src/pool-touch-policy.js';
import {beginPoolSwim,arrivePoolApproach,requestPoolExit} from '../src/pool-swim-runtime.js';
import {createAnimationState,stepAnimation} from '../src/animations.js';

const base=outdoorCellAt(18.25,8.25);
const tiles=(w=4,h=4)=>Array.from({length:w*h},(_,i)=>base+Math.floor(i/w)*64+i%w).sort((a,b)=>a-b);
const ladder=(edgeCell=base,side='west',fixtureId='fixture-1')=>
 ({poolId:'pool-1',fixtureId,kind:'ladder',edgeCell,side,purchasePriceCredits:120});
function home({width=4,height=4,fixtures=[ladder()]}={}){
  const root=newHousehold();
  root.world.outdoors={...root.world.outdoors,revision:root.world.outdoors.revision+1,
    pools:[{poolId:'pool-1',cells:tiles(width,height)}],
    poolFixtures:fixtures};
  return root;
}
const actor=(root,id)=>id==='alex'?root:root.otherSim;
function start(root,id='alex'){
  const p=beginPoolSwim(root,id,{actionId:'swim',poolId:'pool-1'});
  assert.ok(p,'the pool has a valid dry approach and wet slot');
  actor(root,id).position={...p.action.dryApproach};
  assert.equal(arrivePoolApproach(root,id),true);
  for(let i=0;i<20&&actor(root,id).action?.stage!=='swimming';i++)tickHousehold(root,1);
  assert.equal(actor(root,id).action?.stage,'swimming');
  return actor(root,id).action;
}
const finite=frame=>Boolean(frame&&['x','y','z','yaw','pitch'].every(k=>
  Number.isFinite(frame[k])));
const copied=x=>JSON.parse(JSON.stringify(x));

test('D2c true 3D water frame derives from canonical D2b lane, not dry saved position',()=>{
  const root=home(),a=start(root);
  assert.ok(a.waterElapsed===0);
  const first=poolSwimVisualFrame(root.world,a);
  assert.ok(finite(first));
  assert.equal(first.stage,'swimming');
  assert.ok(first.immersed);
  assert.ok(first.y<POOL_WATER_LEVEL);
  assert.ok(Math.abs(first.y+1.42*Math.cos(first.pitch*Math.PI/180)-POOL_WATER_LEVEL+.02)<1e-7);
  assert.ok(Math.hypot(first.x-root.position.x,first.z-root.position.z)>1);
  tickHousehold(root,1.25);
  const next=poolSwimVisualFrame(root.world,a);
  assert.ok(finite(next));
  assert.ok(Math.hypot(next.x-first.x,next.z-first.z)<=1.5);
  assert.equal(root.position.x,a.dryApproach.x,'render projection does not write canonical dry anchor');
});

test('D2c entering, waiting and climbing are reflected visually on actual waterline',()=>{
  const root=home();
  assert.equal(poolSwimVisualFrame(root.world,root.action),null);
  const p=beginPoolSwim(root,'alex',{poolId:'pool-1',actionId:'swim'});
  root.position={...p.action.dryApproach};
  arrivePoolApproach(root,'alex');
  assert.equal(poolSwimVisualFrame(root.world,root.action),null,'wait at real land position');
  tickHousehold(root,1);
  assert.equal(root.action.stage,'entering');
  const entry=poolSwimVisualFrame(root.world,root.action);
  assert.ok(finite(entry)&&entry.stage==='entering');
  tickHousehold(root,1);
  const moved=poolSwimVisualFrame(root.world,root.action);
  assert.ok(finite(moved));
  assert.ok(moved.y<=entry.y+1e-6);
  for(let i=0;i<20&&root.action?.stage!=='swimming';i++)tickHousehold(root,1);
  requestPoolExit(root,'alex','cancelled');
  assert.equal(root.action.stage,'exiting');
  const exit=poolSwimVisualFrame(root.world,root.action);
  assert.ok(finite(exit)&&exit.stage==='exiting');
  for(let i=0;i<70&&root.action;i++){
    const frame=poolSwimVisualFrame(root.world,root.action);
    if(frame)assert.ok(finite(frame));
    tickHousehold(root,1);
  }
  assert.equal(root.action,null);
  assert.equal(poolSwimVisualFrame(root.world,root.action),null);
});

test('D2c status supplies accessible unavailable reasons and detects long-run water state',()=>{
  const s=home();
  assert.equal(poolActionStatus(s,'alex','pool-1').available,true);
  s.needs.energy=29;
  assert.match(poolActionStatus(s,'alex','pool-1').reason,/сил/);
  s.needs.energy=85;s.needs.bladder=24;
  assert.match(poolActionStatus(s,'alex','pool-1').reason,/туалет/);
  s.needs.bladder=80;
  const noExit=home({fixtures:[]});
  assert.match(poolActionStatus(noExit,'alex','pool-1').reason,/лестницу/);
  const tiny=home({width:2,height:2});
  assert.equal(poolActionStatus(tiny,'alex','pool-1').available,false);
  start(s);
  assert.match(poolActionStatus(s,'alex','pool-1').reason,/уже плавает/);
  assert.match(poolActivityLabel(s.action),/Плавает/);
});

test('D2c two swimmers use independent read-only water frames with one shared ladder',()=>{
  const s=home();
  start(s,'alex');
  start(s,'mira');
  tickHousehold(s,3);
  const a=poolSwimVisualFrame(s.world,s.action);
  const b=poolSwimVisualFrame(s.world,s.otherSim.action);
  assert.ok(finite(a)&&finite(b));
  assert.notDeepEqual({x:a.x,z:a.z},{x:b.x,z:b.z});
  // The foot origins have different depths while one swimmer turns upright.
  for(const f of [a,b])assert.ok(Math.abs(f.y+1.42*Math.cos(f.pitch*Math.PI/180)-POOL_WATER_LEVEL+.02)<1e-7);
  assert.ok(Math.hypot(a.center.x-b.center.x,a.center.z-b.center.z)>=.95);
});

test('D2c old save + empty pool + removed basin never generates a phantom render',()=>{
  const s=newHousehold();
  const old=loadHousehold(copied(s));
  assert.equal(poolSwimVisualFrame(old.world,old.action),null);
  const t=home();start(t);
  const snapshot=copied(t);
  const restored=loadHousehold(snapshot);
  assert.ok(finite(poolSwimVisualFrame(restored.world,restored.action)));
  restored.world.outdoors.pools=[];
  assert.equal(poolSwimVisualFrame(restored.world,restored.action),null);
});

test('D2c procedural swim controls animate opposite limbs without simulation mutation',()=>{
  const prev=createAnimationState();
  const pose=stepAnimation(prev,{id:'alex',using:'swim',swimStage:'swimming',
    swimStroke:2.2,mood:70,energy:70},.04);
  assert.ok(pose.arms.every(Number.isFinite));
  assert.ok(Math.abs(pose.arms[0]-pose.arms[1])>.1);
  assert.deepEqual(prev,createAnimationState());
  const waiting=stepAnimation(pose,{using:'swim',swimStage:'waiting',
    swimStroke:3,mood:70,energy:70},.04);
  assert.ok(waiting.legs.every(Number.isFinite));
});

test('legacy saved lap visits both lengths of the reserved lane with continuous orientation',()=>{
  for(const [width,height] of [[4,2],[2,4]]){
    const root=home({width,height}),a=start(root);
    delete a.course; // pre-course action in an existing v1 save
    const visited=new Set();
    let previous=poolSwimVisualFrame(root.world,a);
    for(let i=0;i<160;i++){
      tickHousehold(root,.05);
      visited.add(a.waterCell);
      const frame=poolSwimVisualFrame(root.world,a);
      const turn=Math.abs((frame.yaw-previous.yaw+540)%360-180);
      assert.ok(turn<18,'sudden reversal: '+turn);
      previous=frame;
    }
    assert.equal(visited.size,8);
  }
});

test('springboard entry rises above deck before feet-first immersion',()=>{
  const board={...ladder(base+64,'west','fixture-2'),kind:'board',purchasePriceCredits:400};
  const root=home({width:5,height:5,fixtures:[ladder(),board]});
  const p=beginPoolSwim(root,'alex',{poolId:'pool-1',actionId:'jump',fixtureId:board.fixtureId});
  assert.ok(p);
  const a={...p.action,stage:'entering'};
  assert.equal(a.entryWetPath[0],board.edgeCell+2);
  const sample=t=>poolSwimVisualFrame(root.world,{...a,elapsed:t*4.5});
  assert.ok(sample(.55).y>sample(0).y+.6);
  assert.ok(sample(.55).pitch<25);
  assert.equal(sample(.55).immersed,false);
  assert.ok(sample(.9).immersed);
  assert.ok(sample(1).pitch>=65);
});
import {advancePoolSwim,validateCheckpointPoolSwim} from '../src/pool-swim-runtime.js';
import {clearRun,chooseRun,corridor,courseAt,vertex} from '../src/pool-course.js';
import {poolCellIndex} from '../src/pool-topology.js';
const bodies=[
 ['minimum',2,4,()=>true,1],['channel',16,2,()=>true,7],
 ['large',16,10,()=>true,6],['square',8,8,()=>true,4],
 ['L',12,10,(x,z)=>x<4||z>=6,4],['U',14,10,(x,z)=>x<4||x>=10||z>=6,4],
 ['T',11,9,(x,z)=>x>=4&&x<7||z<=2,4],
 ['notch',13,11,(x,z)=>x<=2||z>=5||x>=8&&z>=2,4]
];
function basin(w,h,ok){
 const root=home(),cell=outdoorCellAt(8.25,-10.25);
 root.world.outdoors.pools[0].cells=Array.from({length:w*h},(_,i)=>i)
   .filter(i=>ok(i%w,Math.floor(i/w))).map(i=>cell+Math.floor(i/w)*64+i%w);
 root.world.outdoors.poolFixtures=[ladder(cell)];
 return root;
}
for(const [name,w,h,ok,minimum] of bodies)test('continuous course: '+name+' makes long forward runs over wet geometry',()=>{
 const s=basin(w,h,ok),p=s.world.outdoors.pools[0];
 const plan=beginPoolSwim(s,'alex',{actionId:'swim',poolId:p.poolId});assert.ok(plan);
 s.position={...plan.action.dryApproach};arrivePoolApproach(s,'alex');
 for(let i=0;i<200&&s.action.stage!=='swimming';i++)advancePoolSwim(s,'alex',.25);
 const a=s.action;
 assert.ok(a.course);let previous=poolSwimVisualFrame(s.world,a),max=0,travel=0,changes=0;
 const wet=new Set(p.cells);
 const seen=new Set(),legs=[];
 for(let i=0;i<899;i++){
  const saved=a.course;
  advancePoolSwim(s,'alex',.05);
  const f=poolSwimVisualFrame(s.world,a),c=courseAt(a);
  if(saved!==a.course){
   changes++;legs.push(a.course.to);
   assert.ok(corridor(a.course).every(n=>wet.has(n)));
   assert.ok(clearRun(p,a.course.from,a.course.to));
   max=Math.max(max,c.length);
  }
  seen.add(a.waterCell);
  const delta=Math.hypot(previous.center.x-f.center.x,previous.center.z-f.center.z);
  travel+=delta;
  assert.ok(delta<=.026001&&Math.abs((f.yaw-previous.yaw+540)%360-180)<9);
  if(f.mode==='travel'&&a.course===saved){
   const dx=f.center.x-previous.center.x,dz=f.center.z-previous.center.z;
   if(c.t>0)assert.ok(dx*Math.sin(f.yaw*Math.PI/180)+dz*Math.cos(f.yaw*Math.PI/180)>0);
  }
  // Independent sampled body sweep, including turns and the endpoints.
  const yaw=f.yaw*Math.PI/180,lean=Math.sin(f.pitch*Math.PI/180);
  for(const z of [-.9*lean,0,1.07*lean])for(const x of [-.34,.34]){
   const id=poolCellIndex(f.center.x+z*Math.sin(yaw)+x*Math.cos(yaw),f.center.z+z*Math.cos(yaw)-x*Math.sin(yaw));
   assert.ok(wet.has(id),'outside water '+JSON.stringify({name,id,f}));
  }
  if(i%103===0){
   assert.ok(validateCheckpointPoolSwim(s,'alex'));
   const loaded=loadHousehold(copied(s));
   assert.deepEqual(poolSwimVisualFrame(loaded.world,loaded.action),f);
   assert.deepEqual(loaded.action.course,a.course);
  }
  previous=f;
 }
 assert.ok(max>=minimum&&travel>8&&changes<=18&&seen.size>=3,JSON.stringify({max,travel,changes,legs}));
 if(w>2&&h>2)assert.ok(legs.every((v,i)=>i<2||legs[i-2]!==v),JSON.stringify(legs));
});
test('independent held-out barrier and reserved corridor cannot be cut diagonally',()=>{
 const s=basin(14,10,(x,z)=>x<4||x>=10||z>=6),p=s.world.outdoors.pools[0],start=p.cells[0]+65;
 assert.ok(!clearRun(p,start,start+12));
 const first=chooseRun(p,start,null,0);
 const reserved=new Set(corridor(first));
 const second=chooseRun(p,start+12,null,0,reserved);
 assert.ok(second&&corridor(second).every(c=>!reserved.has(c)));
});
test('elapsed time is canonical across step sizes, pauses, cancelled turns and fractional exit reload',()=>{
 const s=basin(12,9,()=>true),plan=beginPoolSwim(s,'alex',{actionId:'swim',poolId:'pool-1'});
 s.position={...plan.action.dryApproach};arrivePoolApproach(s,'alex');
 while(s.action.stage!=='swimming')advancePoolSwim(s,'alex',.25);
 const b=copied(s);
 for(let i=0;i<90;i++)advancePoolSwim(s,'alex',.3);
 for(let i=0;i<30;i++)advancePoolSwim(b,'alex',.9);
 const at=x=>poolSwimVisualFrame(x.world,x.action),a=at(s),c=at(b);
 assert.ok(Math.hypot(a.x-c.x,a.z-c.z,a.y-c.y)<1e-8);
 assert.ok(Math.abs(a.yaw-c.yaw)<1e-7);
 s.paused=true;advancePoolSwim(s,'alex',10);assert.deepEqual(at(s),a);s.paused=false;
 assert.ok(requestPoolExit(s,'alex'));const q=at(s);
 assert.ok(Math.hypot(q.x-a.x,q.z-a.z,q.y-a.y)<1e-9);
 advancePoolSwim(s,'alex',.21);assert.ok(validateCheckpointPoolSwim(s,'alex'));
 const restored=loadHousehold(copied(s));assert.deepEqual(at(restored),at(s));
 const bad=copied(b);bad.action.course.to=0;
 assert.ok(!validateCheckpointPoolSwim(bad,'alex'));
 assert.equal(loadHousehold(bad).action,null);
});
test('a STOP at fractional fixture entry or wet transit keeps its exact pose and no reward',()=>{
 for(const kind of ['ladder','steps','board'])for(const elapsed of [.79,1.53,3.2,4.82]){
  const item={...ladder(base+64,'west','fixture-2'),kind,purchasePriceCredits:kind==='board'?400:kind==='steps'?180:120};
  const s=home({width:6,height:6,fixtures:[ladder(),item]});
  const plan=beginPoolSwim(s,'alex',{actionId:kind==='board'?'jump':'swim',poolId:'pool-1',fixtureId:item.fixtureId});
  assert.ok(plan);s.position={...plan.action.dryApproach};arrivePoolApproach(s,'alex');
  advancePoolSwim(s,'alex',.1);advancePoolSwim(s,'alex',elapsed);
  assert.equal(s.action.stage,'entering');
  const current=r=>poolSwimVisualFrame(r.world,r.action);
  const a=current(s),before=copied(s.needs);
  requestPoolExit(s,'alex');
  const b=current(s);
  for(const key of ['x','y','z','yaw','pitch'])assert.ok(Math.abs(a[key]-b[key])<1e-7,key);
  assert.ok(validateCheckpointPoolSwim(s,'alex'));
  const r=loadHousehold(copied(s));assert.deepEqual(current(r),b);
  for(let i=0;i<220&&r.action;i++)advancePoolSwim(r,'alex',.2);
  assert.equal(r.action,null);assert.deepEqual(r.needs,before);
 }
});

import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('the live scene sets both wet roots exactly on cold pause, with no dry interpolation',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const root=home(),a=start(root);tickHousehold(root,2.4);root.paused=true;
 const pose=poolSwimVisualFrame(root.world,a);
 for(const [frame,display,facing] of [['alexSwimFrame','display','facing'],['miraSwimFrame','miraDisplay','miraFacing']]){
  const startToken='}else if('+frame+'){';
  const i=source.indexOf(startToken),j=source.indexOf('}else{',i);
  assert.ok(i>0&&j>i);
  const scope={[frame]:pose,[display]:{x:100,z:-100,roll:2},[facing]:180,frameAnimDt:0};
  runInNewContext(source.slice(i+startToken.length,j),scope);
  for(const key of ['x','y','z','yaw','pitch'])assert.equal(scope[display][key],pose[key]);
  assert.equal(scope[facing],pose.yaw);assert.equal(scope[display].roll,0);
 }
});

import {getActor} from '../src/household.js';
import {newGame} from '../src/simulation.js';
import {claimedWater} from '../src/pool-course.js';
for(const [w,h] of [[8,4],[16,8]])test('four swimmers share one ladder and finish disjoint courses in '+w+'x'+h,()=>{
 const ids=['alex','mira','resident_3','resident_4'],initial=basin(w,h,()=>true);
 const extra=(id,firstName)=>({id,identity:{firstName,lastName:'Тест',lifeStage:'adult'},actor:newGame()});
 initial.population={schema:1,nextResidentSerial:5,residentsById:{
  resident_3:extra('resident_3','Вера'),resident_4:extra('resident_4','Илья')},
  linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};
 const root=loadHousehold(initial);
 const started=new Set(),done=new Set();
 let simultaneous=0;
 for(let sweep=0;sweep<480&&done.size<4;sweep++){
  const occupied=new Set();let moving=0;
  for(const id of ids){
   const actor=getActor(root,id);
   if(!started.has(id)){
    if(ids.some(key=>getActor(root,key).action?.stage==='entering'))continue;
    const plan=beginPoolSwim(root,id,{actionId:'swim',poolId:'pool-1'});
    if(!plan)continue;
    started.add(id);actor.position={...plan.action.dryApproach};
    assert.ok(arrivePoolApproach(root,id));
   }
   const a=actor.action;if(!a)continue;
   advancePoolSwim(root,id,.3);
   if(!actor.action){
    assert.ok(Math.abs(a.waterElapsed-45)<1e-7);
    done.add(id);actor.position={x:7,z:1};continue;
   }
   if(sweep%20===0)assert.ok(validateCheckpointPoolSwim(root,id),id+' '+sweep);
   if(a.stage!=='swimming')continue;
   moving++;
   for(const c of claimedWater(a)){
    assert.ok(!occupied.has(c),'overlapping occupied corridor '+c);
    occupied.add(c);
   }
  }
  simultaneous=Math.max(moving,simultaneous);
 }
 assert.equal(simultaneous,4);assert.equal(done.size,4);
});
test('strict swim checkpoints reject forged courses, stage, clock, mixed modes and duplicate slots',()=>{
 const s=basin(16,8,()=>true),a=start(s);advancePoolSwim(s,'alex',2);
 assert.ok(validateCheckpointPoolSwim(s,'alex'));
 for(const patch of [{since:20},{previous:a.course.from},{from:0},{to:-5},{to:a.course.from},{extra:1}]){
  const bad=copied(s);Object.assign(bad.action.course,patch);
  assert.equal(validateCheckpointPoolSwim(bad,'alex'),false);
  assert.equal(loadHousehold(bad).action,null);
 }
 for(const patch of [{course:null},{course:[]},{wetProgress:.91},{entryCut:1},{laneIndex:999},{stage:'waiting'}]){
  const bad=copied(s);Object.assign(bad.action,patch);
  assert.equal(validateCheckpointPoolSwim(bad,'alex'),false);
 }
 s.otherSim.action={...copied(a),runId:a.runId.replace('alex','mira')};
 assert.equal(validateCheckpointPoolSwim(s,'alex'),false);
});

test('an occupied landing after commitment keeps the swimmer at shore across pause and reload',()=>{
 const s=basin(16,8,()=>true),a=start(s);
 advancePoolSwim(s,'alex',12);
 assert.ok(requestPoolExit(s,'alex'));advancePoolSwim(s,'alex',.1);
 assert.ok(a.exitWetPath.length>3);s.otherSim.position={...a.exitDryApproach};
 for(let i=0;i<120&&!a.waitElapsed;i++)advancePoolSwim(s,'alex',.2);
 assert.ok(a.waitElapsed>0);assert.equal(a.wetPathIndex,a.exitWetPath.length-1);
 const at=r=>poolSwimVisualFrame(r.world,r.action);
 const arrived=at(s);assert.ok(Math.hypot(arrived.center.x-s.otherSim.position.x,arrived.center.z-s.otherSim.position.z)<.55);
 advancePoolSwim(s,'alex',.4);assert.deepEqual(at(s),arrived);
 const r=loadHousehold(copied(s));assert.deepEqual(at(r),arrived);
 r.otherSim.position={x:7,z:1};advancePoolSwim(r,'alex',2.2);assert.equal(r.action,null);
});

test('two pools keep independent runs, credits and reservations through one early exit',()=>{
 const s=basin(10,6,()=>true),o=s.world.outdoors;
 const delta=15;
 o.pools.push({poolId:'pool-2',cells:o.pools[0].cells.map(c=>c+delta)});
 o.poolFixtures.push({...ladder(o.pools[1].cells[0],'west','fixture-2'),poolId:'pool-2'});
 for(const [id,poolId] of [['alex','pool-1'],['mira','pool-2']]){
  const p=beginPoolSwim(s,id,{actionId:'swim',poolId});
  assert.ok(p);getActor(s,id).position={...p.action.dryApproach};assert.ok(arrivePoolApproach(s,id));
 }
 for(let i=0;i<100&&s.action.waterElapsed<6;i++)for(const id of ['alex','mira'])advancePoolSwim(s,id,.3);
 assert.ok(s.action.waterElapsed>=6);assert.equal(s.action.waterElapsed,s.otherSim.action.waterElapsed);
 const r=loadHousehold(copied(s));
 for(const id of ['alex','mira']){
  const a=getActor(r,id).action;
  assert.ok(validateCheckpointPoolSwim(r,id),id+" pools "+r.world.outdoors.pools.length+" "+getActor(r,id).action?.stage);
  assert.deepEqual(a.course,getActor(s,id).action.course);
  assert.ok(claimedWater(a).every(k=>o.pools.find(x=>x.poolId===a.poolId).cells.includes(k)));
 }
 const saved=copied(r.needs),peer=r.otherSim.action;
 assert.ok(requestPoolExit(r,'alex'));
 for(let i=0;i<300&&(r.action||r.otherSim.action);i++)for(const id of ['alex','mira'])advancePoolSwim(r,id,.3);
 assert.equal(r.action,null);assert.equal(r.otherSim.action,null);
 assert.deepEqual(r.needs,saved);assert.ok(Math.abs(peer.waterElapsed-45)<1e-8);
});

test('a different slot cannot forge an overlapping active run on reload',()=>{
 const s=basin(16,8,()=>true),a=start(s);advancePoolSwim(s,'alex',2);
 const b=copied(a),o=s.world.outdoors.pools[0];
 // A distinct 2x4 admission area with an otherwise valid second run
 // arriving at the very same interior destination.
 const cell=o.cells[0]+4;
 b.runId=b.runId.replace('alex','mira');
 b.slotCells=Array.from({length:8},(_,i)=>cell+(i>>1)*64+i%2);
 b.slotAnchor=cell+129;b.slotId=b.poolId+':'+b.slotAnchor;
 b.entryWetPath=[cell,cell+64,cell+128,b.slotAnchor];b.wetPathIndex=3;
 b.waterCell=b.slotAnchor;b.waterElapsed=0;b.wetProgress=0;
 b.course={from:b.slotAnchor,to:a.course.to,since:0,previous:null};b.laneIndex=1;
 assert.ok(clearRun(o,b.course.from,b.course.to));
 assert.ok(!a.slotCells.some(k=>b.slotCells.includes(k)));
 s.otherSim.action=b;
 assert.equal(validateCheckpointPoolSwim(s,'alex'),false);
 const restored=loadHousehold(copied(s));assert.ok(!restored.action||!restored.otherSim.action);
});

test('a queue at the ladder cannot spend the swimmer’s separate in-water retry budget',()=>{
 const s=basin(8,6,()=>true),plan=beginPoolSwim(s,'alex',{actionId:'swim',poolId:'pool-1'});
 s.position={...plan.action.dryApproach};assert.ok(arrivePoolApproach(s,'alex'));
 const a=s.action;
 // Reopen a legitimate wait immediately before the other swimmer releases the fixture.
 a.waitElapsed=19.25;
 const loaded=loadHousehold(copied(s));
 assert.equal(loaded.action.waitElapsed,19.25);
 for(let i=0;i<130&&loaded.action.stage!=='swimming';i++)advancePoolSwim(loaded,'alex',.25);
 assert.equal(loaded.action.stage,'swimming');assert.equal(loaded.action.waitElapsed,0);
 advancePoolSwim(loaded,'alex',.3);assert.equal(loaded.action.waterElapsed,.3);
});

for(const [stop,climb] of [[false,0],[false,1.6],[true,1.6]])test('an occupied shore retracts continuously and an assisted climb survives reload '+stop+'/'+climb,()=>{
 const s=basin(16,8,()=>true),a=start(s);
 advancePoolSwim(s,'alex',stop?12:45);
 if(stop)assert.ok(requestPoolExit(s,'alex'));
 for(let i=0;i<380&&(!a.exitWetPath||a.wetPathIndex!==a.exitWetPath.length-1||a.elapsed<climb);i++)
  advancePoolSwim(s,'alex',.1);
 assert.ok(a.exitWetPath&&a.wetPathIndex===a.exitWetPath.length-1);
 s.otherSim.position={...a.exitDryApproach};
 const at=r=>poolSwimVisualFrame(r.world,r.action);
 let last=at(s),assisted=false,ascended=false;
 const needs=copied(s.needs);
 for(let i=0;i<800&&s.action;i++){
  const prior=a.stage;
  advancePoolSwim(s,'alex',.1);
  const next=at(s)??{center:s.position};
  const gap=Math.hypot(next.center.x-last.center.x,next.center.z-last.center.z);
  assert.ok(gap<.09,'jump '+gap+' at '+i+' '+prior+' → '+a.stage);
  if(!s.action)break;
  if(a.stage==='recovering'){
   assisted=true;if(a.elapsed>1)ascended=true;
   if(prior!=='recovering'||a.elapsed>1.5){
    assert.ok(validateCheckpointPoolSwim(s,'alex'));
    assert.deepEqual(at(loadHousehold(copied(s))),next);
   }
  }
  last=next;
 }
 assert.equal(s.action,null);assert.ok(assisted&&ascended);
 assert.equal(s.event==='Завершил плавание',!stop);assert.deepEqual(s.needs,needs);
});

import {findPoolWaterPath} from '../src/pool-navigation.js';
test('the remaining exit route may not appropriate another active corridor on cold load',()=>{
 const s=basin(16,8,()=>true),a=start(s),b=start(s,'mira');
 advancePoolSwim(s,'mira',.5);requestPoolExit(s,'alex');advancePoolSwim(s,'alex',.1);
 assert.ok(validateCheckpointPoolSwim(s,'alex')&&validateCheckpointPoolSwim(s,'mira'));
 const first=findPoolWaterPath(s.world,a.poolId,a.waterCell,b.waterCell);
 const second=findPoolWaterPath(s.world,a.poolId,b.waterCell,a.exitWetPath.at(-1));
 a.exitWetPath=[...first,...second.slice(1)];
 for(const i of [0,first.length-1]){
  a.wetPathIndex=i;a.waterCell=a.exitWetPath[i];a.wetProgress=0;
  assert.ok(claimedWater(a).some(c=>claimedWater(b).includes(c)));
  assert.equal(validateCheckpointPoolSwim(s,'alex'),false);
  assert.equal(validateCheckpointPoolSwim(s,'mira'),false);
  const loaded=loadHousehold(copied(s));
  assert.ok(!loaded.action||!loaded.otherSim.action);
 }
});

test('the live water menu addresses each peer and forwards typed commands to the existing plan',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const block=source.slice(source.indexOf('const openPoolActionMenu='),source.indexOf('const openGroundWalkMenu='));
 const r=home({width:10,height:6});let menu;
 const scope={game:r,activeHudResident:()=> 'alex',getActor:actor,poolActionStatus,poolActivityLabel,
  POOL_ACTIVITIES,poolHouseholdActors:()=>[['alex',r],['mira',r.otherSim]],residentDisplayName:()=> 'Мира',
  offerWorldAction:(...args)=>{menu=args.at(-1)}};
 runInNewContext(block+";openPoolActionMenu({},'pool-1')",scope);
 assert.deepEqual(copied(menu.choices.map(c=>c.command.actionId)),['train','float','rest','chat']);
 assert.equal(menu.choices.at(-1).command.targetId,'mira');
 assert.ok(menu.choices.every(c=>c.available&&c.label.includes('мин')));
});
import {POOL_ACTIVITIES} from '../src/pool-activities.js';
