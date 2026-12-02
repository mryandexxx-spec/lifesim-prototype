import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {createA5CarePresentation} from '../src/a5-care-presentation.mjs';
import {a5WorldMotion,createA5DryTravel,a5TravelPlaybackRate,A5_WALK_REFERENCE_MPS,standingSocialYaw,easeStandingYaw} from '../src/a5-world-motion-policy.mjs';
import {createA5SleepEyes} from '../src/a5-world-special-motion.mjs';
import {a5BedSleepWeight,createA5BedSleep} from '../src/a5-bed-sleep.mjs';
import {a5BedTransitionLift,createA5BedTransitionCore} from '../src/a5-bed-transition-core.mjs';
import {casQuiltGeometry,casQuiltShouldSample,CAS_QUILT_HOLD_INTERVAL_MS,CAS_FOLDED_BEDDING} from '../src/meshy-furniture-visual.js';
import {BED_BEDDING_PROVENANCE,fitBedBeddingVertices,fitBedBeddingMesh} from '../src/bed-bedding-fit.mjs';
import {meshyFurnitureFit,meshyFurnitureUrl} from '../src/meshy-furniture-policy.js';
import {bedTransitionPose,BED_ENTER_SECONDS} from '../src/bed-transition.js';
import {BED_SLOTS} from '../src/bed-layout.js';
import {furniturePose,furniturePoint} from '../src/furniture-transform.js';
import * as pc from 'playcanvas';
import {createHash} from 'node:crypto';
import {extraRouteTravelBudget,residentCollisionFree,residentSegmentClear,freeAdditionalBedSlots,chosenAdditionalBedSlot,dispatchAdditionalResidentQueues} from '../src/resident-activity-runtime.js';
import {enqueueAction,blockedActions,pendingActions} from '../src/action-queue.js';
import {isWalkable} from '../src/navigation.js';
import {gardenMotionFrame} from '../src/outdoor-character-motion.js';
import {GARDEN_ACTIONS} from '../src/gardening.js';
import {getActor} from '../src/household.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
for(const kind of ['bed','shower','toilet'])test('CAS '+kind+' retains a paused, finite, target-owned exit after native action ends',()=>{
 const r=withPopulation(),present=createA5CarePresentation(),target='home-'+kind+'-1';
 const action={id:kind,phase:'using',elapsed:12,targetInstanceId:target,...(kind==='bed'?{bedSlot:'left'}:{})};
 const before=JSON.stringify(r),start=present.sample(r.world,action);
 assert.ok(start?.pose);const held=present.sample(r.world,null,0,true);assert.ok(held.exiting);const exact=JSON.stringify(held);
 assert.equal(JSON.stringify(present.sample(r.world,null,.06,true)),exact);
 let count=0,last=held;
 for(;count<160&&last;count++){
  last=present.sample(r.world,null,.06,false);
  if(last){assert.equal(last.targetId,target);assert.ok([last.pose.x,last.pose.y,last.pose.z,last.pose.yaw].every(Number.isFinite));}
 }
 assert.equal(last,null);assert.ok(count>=20&&count<=90);assert.equal(JSON.stringify(r),before);
});
test('CAS missing painting and garden actions use their native clocks and the same original controllers',()=>{
 const r=withPopulation(),a=getActor(r,'resident_3');
 r.world.furniture.instances.push({instanceId:'shop-easel-901',prefabId:'easel',itemDefinitionId:'easel.starter',location:'home',x:6,z:0,yaw:90});
 a.action={id:'paint',phase:'using',elapsed:3,targetInstanceId:'shop-easel-901'};
 assert.equal(a5WorldMotion(r,'resident_3',a)?.special.kind,'paint');
 r.world.outdoors.features.push({instanceId:'out-901',itemId:'garden.herb.mint',x:19,z:8,yaw:0});
 for(const actionId of GARDEN_ACTIONS){
  a.action={id:'garden',phase:'using',elapsed:3,gardenActionId:actionId,targetInstanceId:'out-901'};
  const before=JSON.stringify(r),frame=gardenMotionFrame(r.world,a);
  assert.equal(frame.kind,actionId==='water'?'water':'garden');
  assert.equal(a5WorldMotion(r,'resident_3',a)?.special.kind,frame.kind);assert.equal(JSON.stringify(r),before);
 }
 const game=read('src/game.js'),adapter=read('src/a5-world-special-motion.mjs');
 assert.ok(game.includes("const alexActor=sceneActor('alex'),miraActor=sceneActor('mira');"));
 assert.ok(game.includes('gardenMotionFrame(game.world,alexActor)'));assert.ok(game.includes('gardenMotionFrame(game.world,miraActor)'));
 assert.ok(adapter.includes('createMeshyPaintingController({pc,model,avatar:a.wrapper})'));
 assert.ok(adapter.includes('bedContacts(s.frame)'));
});
test('CAS stand/watch, shelf book stages and shared leisure retain the real configured body and props',()=>{
 const r=withPopulation(),a=getActor(r,'resident_3');
 a.action={id:'tv',phase:'using',elapsed:3,targetInstanceId:'home-tv-1'};
 assert.ok(a5WorldMotion(r,'resident_3',a)?.clip);
 for(const stage of ['taking','returning']){
  a.action={id:'hobby',phase:'using',elapsed:3,readingStage:stage,readingStepElapsed:1,targetInstanceId:'home-bookcase-1',readingSeatInstanceId:'home-sofa-1'};
  assert.equal(a5WorldMotion(r,'resident_3',a)?.special?.kind,'reading');
 }
 a.action=null;r.additionalSocial={initiator:'resident_3',partner:'resident_4',phase:'using',elapsed:6,shared:{mode:'leisure',choiceId:'books'}};
 assert.equal(a5WorldMotion(r,'resident_3',a)?.special?.kind,'reading');
 for(const shared of [{mode:'gift',choiceId:'a1'},{mode:'leisure',choiceId:'games'},{mode:'leisure',choiceId:'tv'}]){
  r.additionalSocial.shared=shared;assert.ok(a5WorldMotion(r,'resident_3',a)?.clip);
 }
});

test('CAS locomotion diagnostic is QA-scoped and samples the actual render input and read-only playback state',()=>{
 const game=read('src/game.js'),stage=read('scripts/stage-cas-runtime.py');
 const browser=read('tests/a5-world-browser.py');
 assert.ok(game.includes("const casFrameInputs=new URLSearchParams(location.search).get('furniture')==='qa'?new Map():null"));
 assert.ok(game.includes("if(new URLSearchParams(location.search).get('furniture')==='qa')window.__A5World="));
 assert.ok(game.includes("locomotionTrace(id){const input=casFrameInputs.get(id),rig=r.locomotionTrace(id);"));
 assert.ok(game.includes('casFrameInputs.set(id,{sequence:++casFrameSequence,dt,paused,minutes:game.minutes,travel,position:dryPose?'));
 assert.ok(game.includes('sleepSeconds:care.sleepSeconds??null'));
 assert.ok(browser.includes('f.input.paused&&f.input.sequence>x.sequence&&f.input.minutes===__A5World.snapshot().minutes'));
 assert.ok(browser.includes("held['input']['care']['sleepSeconds']==still['input']['care']['sleepSeconds']"));
 const start=stage.indexOf('  locomotionTrace(id){'),end=stage.indexOf('  distinctBones()',start);
 assert.ok(start>=0&&end>start);
 const reader=stage.slice(start,end);
 for(const field of ['a.wrapper.getPosition()','a.wrapper.getEulerAngles()','layer.activeStateCurrentTime','a.model.anim.speed','b.getPosition()'])assert.ok(reader.includes(field),field);
 assert.doesNotMatch(reader,/\.(?:setPosition|setLocalPosition|setEulerAngles|transition|play|pause)\s*\(|\.speed\s*=|\.activeStateCurrentTime\s*=/);
 assert.ok(browser.includes("for movement,speed in [(seed['movement'],1),(seed['movement'],3),(seed['maleMovement'],1)]:"));
 assert.ok(browser.includes('last.input.sequence!==x.input.sequence'));
 assert.ok(browser.includes('CAS_LOCOMOTION_TRACE'));
});

test('CAS route speed uses the same normal/brisk pace as legacy at the native quantum',()=>{
 assert.ok(Math.abs(extraRouteTravelBudget({id:'move',phase:'walking'},.30)-.165)<1e-9);
 assert.ok(Math.abs(extraRouteTravelBudget({id:'dining',phase:'walking',diningStage:'toSeat'},.30)-.22)<1e-9);
 assert.equal(extraRouteTravelBudget(null,0),0);
 const src=read('src/resident-activity-runtime.js');
 assert.ok(src.includes('const budget=extraRouteTravelBudget(actor.action,minutes)'));
});
test('CAS displayed travel follows native segments, never cuts corners, freezes during pause and settles exactly',()=>{
 const tr=createA5DryTravel(),start={x:0,z:0},corner={x:.165,z:0},end={x:.165,z:.165};
 tr.reset(start,true);tr.record(corner,true,.1);tr.record(end,false,.1);
 const first=tr.sample(end,true,.05,false);assert.ok(Math.abs(first.x-.0825)<1e-9);assert.equal(first.z,0);
 const pause=tr.sample(end,false,.05,true);assert.equal(pause.x,first.x);assert.equal(pause.z,first.z);assert.equal(pause.distance,0);
 const atCorner=tr.sample(end,false,.05,false);assert.equal(atCorner.x,corner.x);assert.equal(atCorner.z,0);
 const last=tr.sample(end,false,.06,false);assert.equal(last.x,end.x);assert.ok(last.z>0&&last.z<end.z);
 const arrived=tr.sample(end,false,.04,false);assert.equal(arrived.x,end.x);assert.equal(arrived.z,end.z);
 const stop=tr.sample(end,false,.016,false);assert.equal(stop.distance,0);assert.equal(stop.moving,false);
 tr.record({x:10,z:10},true,.1);const jump=tr.sample({x:10,z:10},true,.02,false);assert.equal(jump.distance,0);assert.equal(jump.x,10);
});
test('CAS playback rate follows actual displayed travel at x1/x3 and zero when still',()=>{
 for(const seconds of [.1,.1/3]){
  const tr=createA5DryTravel(),a={x:0,z:0},b={x:.165,z:0};tr.reset(a,true);tr.record(b,true,seconds);
  const x=tr.sample(b,true,seconds/2,false,seconds/2);
  assert.ok(Math.abs(a5TravelPlaybackRate(x.distance,x.elapsed)-.165/(seconds*A5_WALK_REFERENCE_MPS))<1e-8);
  assert.equal(a5TravelPlaybackRate(0,seconds),0);
 }
 assert.equal(a5TravelPlaybackRate(1,0),0);
});

test('CAS-FIX-03 native addressed session turns both participants from all sides without save changes',()=>{
 const r=withPopulation();const ids=['alex','mira','resident_3','resident_4'];
 for(const [a,b] of [['alex','mira'],['alex','resident_3'],['resident_4','mira'],['resident_3','resident_4']]){
  const left=getActor(r,a),right=getActor(r,b);
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   left.position={x:0,z:0};right.position={x:dx,z:dz};
   r.additionalSocial={initiator:a,partner:b,phase:'using',actionId:'talk',elapsed:0};
   const snapshot=JSON.stringify(r),y=standingSocialYaw(r,a),z=standingSocialYaw(r,b);
   assert.ok(Number.isFinite(y)&&Number.isFinite(z));assert.ok(Math.abs(Math.cos((y-z)*Math.PI/180)+1)<1e-8);
   assert.equal(standingSocialYaw(r,ids.find(id=>id!==a&&id!==b)),null);
   assert.equal(JSON.stringify(r),snapshot);
   r.additionalSocial.phase='walking';assert.equal(standingSocialYaw(r,b),null);
   r.additionalSocial.phase='using';r.additionalSocial.pairPlan={};assert.equal(standingSocialYaw(r,a),null);
  }
 }
 const next=easeStandingYaw(179,-179,.05);
 assert.ok(next>179&&next<181);assert.equal(easeStandingYaw(next,-179,.05,true),next);
});
test('CAS-FIX-04 uses only actual complete eyelid morphs; restores the original weights on wake/cancel',()=>{
 const morph=(names,weights)=>({morph:{targets:names.map(name=>({name}))},getWeight:i=>weights[i],setWeight:(i,value)=>{weights[i]=value}});
 const weights=[.23,.7],full=morph(['blink','smile'],weights),eye=createA5SleepEyes([full]);
 assert.equal(eye.sample(true).closed,true);assert.deepEqual(weights,[1,.7]);eye.sample(true);
 assert.equal(eye.sample(false).closed,false);assert.deepEqual(weights,[.23,.7]);
 assert.deepEqual(eye.inspect().weights,[.23]);assert.deepEqual(eye.inspect().baseline,[.23]);assert.equal(eye.inspect().restored,true);
 const w=[.2,.3],pair=createA5SleepEyes([morph(['eyeBlinkLeft','eyeBlinkRight'],w)]);
 assert.equal(pair.sample(true).closed,true);assert.deepEqual(w,[1,1]);pair.sample(false);assert.deepEqual(w,[.2,.3]);
 const missing=[.4];assert.equal(createA5SleepEyes([morph(['blinkLeft'],missing)]).sample(true).available,false);assert.equal(missing[0],.4);
 const r=withPopulation(),present=createA5CarePresentation();
 const start=present.sample(r.world,{id:'bed',phase:'using',elapsed:12,bedSlot:'right',targetInstanceId:'home-bed-1'});
 assert.equal(start.sleeping,true);assert.equal(present.sample(r.world,null,.06,true).sleeping,false);
});

test('CAS-FIX-04 pins the retargeted game-only sleep bytes and uses the native clock and recline',()=>{
 const source=read('src/a5-bed-sleep.mjs');
 for(const [sex,sha] of Object.entries({female:'630c14aacb4a0747a19db47a7b148a5354e4b631fa4297c9675b43131e48b38f',male:'88b303c748f8e851801a7affecc4032b70850b2b8eead5f55a13dbec8203403b'})){
  const match=source.match(new RegExp('^ '+sex+":'([A-Za-z0-9+/=]+)'",'m'));
  assert.ok(match);const bytes=Buffer.from(match[1],'base64');
  assert.equal(bytes.length,2324);assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
 }
 assert.equal(a5BedSleepWeight(0),0);assert.equal(a5BedSleepWeight(.6),0);
 assert.ok(Math.abs(a5BedSleepWeight(.8)-.5)<1e-8);assert.equal(a5BedSleepWeight(1),1);
 const r=withPopulation(),present=createA5CarePresentation(),actor=getActor(r,'resident_3');
 const action={id:'bed',phase:'using',elapsed:5.2,bedSlot:'right',targetInstanceId:'home-bed-1'};
 actor.action=action;const before=JSON.stringify(r);
 assert.equal(a5WorldMotion(r,'resident_3',actor).special.sleepSeconds,0);
 const start=present.sample(r.world,action);const sleep=present.sample(r.world,{...action,elapsed:8.2});
 assert.equal(start.sleepSeconds,0);assert.ok(Math.abs(sleep.sleepSeconds-1)<1e-10);
 const exit=present.sample(r.world,null,.06,true);assert.equal(exit.sleepSeconds,sleep.sleepSeconds);
 assert.equal(exit.sleeping,false);assert.equal(JSON.stringify(r),before);
});

test('CAS authored sleep applies all 104 joints, preserves bone lengths, and rotates with both native mattress slots',()=>{
 const source=read('src/a5-bed-sleep.mjs'),match=source.match(/const NAMES='([^']+)'\.split/);
 assert.ok(match);const names=match[1].split(',');assert.equal(names.length,104);
 const r=withPopulation();
 const bed=r.world.furniture.instances.find(v=>v.instanceId==='home-bed-1');
 assert.ok(bed);
 for(const sex of ['female','male']){
  const wrapper=new pc.GraphNode('wrapper'),model=new pc.GraphNode('model');
  wrapper.addChild(model);
  wrapper.setLocalScale(...Array(3).fill(sex==='female'?1.1572899866145425:1.1502169551632238));
  const bones=names.map((n,i)=>{const b=new pc.GraphNode(n);model.addChild(b);b.setLocalPosition(i?i*.001:0,i?.03:.94,0);return b;});
  const reference=bones.slice(1).map(b=>b.getLocalPosition().toArray());
  const a={wrapper,model,bones,p:{sex,axes:[0,0,0],outfit:sex+'_casualsuit02'}},sleep=createA5BedSleep(pc,a);
  for(const angle of [0,90,180,270]){
   bed.yaw=angle;
   const frames=['left','right'].map(slot=>furniturePose(r.world,'bed',bedTransitionPose({slot,progress:1}),bed.instanceId));
   const samples=frames.map(frame=>{
    wrapper.setPosition(frame.x,frame.y,frame.z);wrapper.setEulerAngles(frame.pitch,frame.yaw,frame.roll);
    const info=sleep.apply(frame,.33);assert.equal(info.weight,1);assert.equal(info.clip,'Mixamo_Laying_Sleeping');
    assert.ok(info.pelvis.every(Number.isFinite));assert.deepEqual(bones.slice(1).map(b=>b.getLocalPosition().toArray()),reference);
    const first=bones.map(b=>b.getLocalRotation().toArray());
    const workBefore=sleep.workStatus();
    sleep.apply(frame,.33);assert.deepEqual(bones.map(b=>b.getLocalRotation().toArray()),first);
    const workAfter=sleep.workStatus();
    assert.equal(workAfter.samples,workBefore.samples);
    assert.equal(workAfter.rotationWrites,workBefore.rotationWrites);
    assert.equal(workAfter.positionWrites,workBefore.positionWrites);
    sleep.apply(frame,.83);assert.ok(bones.some((b,i)=>b.getLocalRotation().toArray().some((v,j)=>Math.abs(v-first[i][j])>1e-5)));
    return info.pelvis;
   });
   assert.ok(Math.abs(Math.hypot(samples[0][0]-samples[1][0],samples[0][2]-samples[1][2])-1.12)<1e-4);
  }
 }
});

test('CAS quilt protects proxy centers and triangle interiors without changing the other slot or legacy geometry',()=>{
 const make=c=>[{x:c+.49,y:.63,z:1.04,r:.065},{x:c-.42,y:.67,z:.62,r:.08},{x:c+.10,y:.75,z:.01,r:.15},{x:c-.01,y:.54,z:1.11,r:.05}];
 for(const [slot,c] of [['left',-.56],['right',.56]]){
  const points=make(c),g=casQuiltGeometry(slot,1,points);
  assert.equal(g.inside,4);assert.ok(g.minClearance>=.024);assert.ok(g.maxHeight<1);
  assert.ok(g.positions.every(Number.isFinite));assert.ok(g.indices.every(i=>i>=0&&i<g.positions.length/3));
  assert.ok(g.positions.filter((_,i)=>i%3===0).every(x=>Math.abs(x-c)<=.5575+1e-8));
  assert.deepEqual(g,casQuiltGeometry(slot,1,points));
  assert.notDeepEqual(g.positions,casQuiltGeometry(slot,1,points.map(p=>({...p,y:p.y+.07}))).positions);
  assert.equal(casQuiltGeometry(slot,0,points),null);
  assert.equal(casQuiltGeometry(slot,1,[{x:c,y:NaN,z:0,r:.1}]),null);
  const partial=casQuiltGeometry(slot,.4,points);assert.ok(partial.inside>0&&partial.minClearance>=.024);
 }
 const game=read('src/game.js'),visual=read('src/meshy-furniture-visual.js'),stage=read('scripts/stage-cas-runtime.py');
 assert.ok(game.includes('c.targetId===item.instanceId&&c.slot===slot'));
 assert.ok(game.includes('setBedCover(node,slot,adaptive?0:unfold)'));
 assert.ok(visual.includes('const casCovers=new WeakMap()'));
 assert.ok(stage.includes('inverse.transformPoint(b.getPosition())'));
});


test('CAS source transition direction is latched at actual sleep, never changes clip on early cancellation',()=>{
 const r=withPopulation(),action={id:'bed',phase:'using',elapsed:4.2,bedSlot:'right',targetInstanceId:'home-bed-1'},present=createA5CarePresentation();
 const start=present.sample(r.world,action);assert.ok(start.progress>.71&&start.progress<.99);
 let exit=present.sample(r.world,null,.06,true);assert.equal(exit.progress,start.progress);assert.equal(exit.exitFromSleep,false);
 exit=present.sample(r.world,null,.06,false);assert.equal(exit.exitFromSleep,false);assert.ok(exit.progress<start.progress);
 const sleep=present.sample(r.world,{...action,elapsed:12});assert.equal(sleep.sleeping,true);
 exit=present.sample(r.world,null,.06,true);assert.equal(exit.exitFromSleep,true);
 exit=present.sample(r.world,null,.06,false);assert.equal(exit.exitFromSleep,true);assert.equal(exit.sleepSeconds,sleep.sleepSeconds);
 const actor=getActor(r,'resident_3');actor.action=action;
 const special=a5WorldMotion(r,'resident_3',actor).special;assert.equal(special.progress,start.progress);assert.equal(special.exitFromSleep,false);
});

test('CAS baked transition support samples use bounded convex lattice interpolation and zero endpoints',()=>{
 const src=read('src/a5-bed-transition-core.mjs');
 assert.equal(createHash('sha256').update(src).digest('hex'),'8f8cf2ea12d4e70e3a500df4c5290938f752a6852afd70c204a4d084f63ed681');
 for(const outfit of ['male_casualsuit02','male_worksuit01','female_casualsuit02','female_sportsuit01']){
  for(const wake of [false,true]){
   let max=0;
   for(let x=0;x<3;x++)for(let y=0;y<3;y++)for(let z=0;z<3;z++){
    const key='grid_'+x+y+z,weights={[key]:1};
    assert.equal(a5BedTransitionLift(outfit,weights,.71,wake),0);assert.equal(a5BedTransitionLift(outfit,weights,.99,wake),0);
    for(let i=0;i<=112;i++){const p=.71+i*.28/112,v=a5BedTransitionLift(outfit,weights,p,wake);assert.ok(v>=0&&v<=.045);max=Math.max(max,v);}
   }
   if(outfit.startsWith('male'))assert.ok(max>.005);else assert.equal(max,0);
   const p=.86,a=a5BedTransitionLift(outfit,{grid_200:1},p,wake),b=a5BedTransitionLift(outfit,{grid_202:1},p,wake);
   assert.ok(Math.abs(a5BedTransitionLift(outfit,{grid_200:.3,grid_202:.7},p,wake)-(.3*a+.7*b))<1e-12);
  }
 }
 const names=['spine05','spine04','spine03','spine02','spine01','neck01','neck02','neck03','head'],bones=names.map(n=>new pc.GraphNode(n));
 const a={bones,p:{outfit:'male_worksuit01',axes:[1,-1,-1]}},controller=createA5BedTransitionCore(pc,a,()=>({grid_200:1}));
 const frame=bedTransitionPose({slot:'left',progress:.86}),first=bones.map(b=>b.getLocalRotation().toArray());
 const info=controller.apply(frame,.86,true);assert.equal(info.clip,'Mixamo_Getting_Up');assert.ok(info.weight>0&&info.sourceFrame>80&&info.sourceFrame<130);assert.deepEqual(bones[0].getLocalRotation().toArray(),first[0]);
 assert.ok(bones.slice(1).some((b,i)=>b.getLocalRotation().toArray().some((v,j)=>Math.abs(v-first[i+1][j])>1e-5)));
 assert.equal(controller.apply(bedTransitionPose({slot:'left',progress:1}),1,true),null);
 assert.ok(read('scripts/stage-cas-runtime.py').includes("import {weights as bodyWeights} from './editor-configure-avatar.mjs'"));
});


test('CAS fully recumbent sleeper no longer blocks its side approach; walking, entering and wake still do',()=>{
 const r=withPopulation(),a=getActor(r,'resident_3'),b='resident_4';
 const goal=furniturePoint(r.world,'bed',BED_SLOTS.left.approach,'home-bed-1');
 assert.ok(goal);
 // Controlled geometry: other residents stand at their own qualified positions.
 for(const id of ['alex','mira']){const p=getActor(r,id).position;assert.ok(Math.hypot(p.x-goal.x,p.z-goal.z)>.6);}
 a.position={...goal};
 a.action={id:'bed',phase:'walking',elapsed:0,targetInstanceId:'home-bed-1',bedSlot:'left'};
 assert.equal(residentCollisionFree(r,b,goal),false);
 a.action.phase='using';a.action.elapsed=BED_ENTER_SECONDS-.01;
 assert.equal(residentCollisionFree(r,b,goal),false);
 a.action.elapsed=BED_ENTER_SECONDS;
 assert.equal(residentCollisionFree(r,b,goal),true);
 assert.equal(residentSegmentClear(r,b,goal,goal),true);
 a.action=null;
 assert.equal(residentCollisionFree(r,b,goal),false);
});
test('CAS quilt skips duplicate native samples, bounds held mesh work and resamples on pause, exit and owner change',()=>{
 const next={id:'resident_3',progress:1,exiting:false,paused:false,sleepSeconds:0,now:0};
 assert.equal(casQuiltShouldSample(null,next),true);
 let previous=next,count=1;
 for(let now=10;now<=1000;now+=10){
  const n={...next,now,sleepSeconds:Math.floor(now/100)*.3};
  if(casQuiltShouldSample(previous,n)){previous=n;count++;}
 }
 assert.equal(count,1+1000/CAS_QUILT_HOLD_INTERVAL_MS);
 assert.equal(casQuiltShouldSample(previous,{...previous,now:2000}),false);
 for(const changed of [{paused:true},{exiting:true,progress:.9},{id:'resident_4'},{sleepSeconds:0}]){
  assert.equal(casQuiltShouldSample(previous,{...previous,...changed,now:1001}),true);
 }
});
test('CAS sleep eyelids do not dirty unchanged morph weights every frame',()=>{
 let writes=0,weight=.35;
 const m={morph:{targets:[{name:'blink'}]},getWeight:()=>weight,setWeight:(_,v)=>{weight=v;writes++;}};
 const eyes=createA5SleepEyes([m]);
 for(let i=0;i<120;i++)assert.equal(eyes.sample(true).closed,true);
 assert.equal(writes,1);
 weight=.2;eyes.sample(true);assert.equal(writes,2);
 eyes.sample(false);assert.equal(writes,3);assert.equal(weight,.35);
});

test('CAS folded fallback hangs below the mattress; the fit is applied once to exact real bed meshes',async()=>{
 const q=CAS_FOLDED_BEDDING;
 assert.ok(q.y+q.height/2<.48&&q.trimY+.025/2<.48&&q.z-q.depth/2>=1.15&&q.z+q.depth/2<=1.265);
 const d=new pc.NullGraphicsDevice({id:'bedding-fit',width:390,height:844});
 try{
 for(const [sku,provenance] of Object.entries(BED_BEDDING_PROVENANCE)){
  const b=readFileSync(new URL('../'+meshyFurnitureUrl(sku),import.meta.url));
  assert.equal(createHash('sha256').update(b).digest('hex'),provenance.sourceSha256);
  const length=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+length)),p=g.meshes[0].primitives[0];
  const acc=(i,width)=>{const a=g.accessors[i],v=g.bufferViews[a.bufferView],T={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];assert.ok(T&&!v.byteStride&&!a.sparse);return new T(b.buffer,b.byteOffset+28+length+(v.byteOffset||0)+(a.byteOffset||0),a.count*width)};
  const pos=acc(p.attributes.POSITION,3),norm=acc(p.attributes.NORMAL,3),uv=acc(p.attributes.TEXCOORD_0,2),indices=acc(p.indices,1),n=provenance.vertices;
  const fitted=fitBedBeddingVertices(sku,pos,norm),fit=meshyFurnitureFit(sku),expected=sku==='bed.platform'?[396]:[109,270,194,454];
  assert.deepEqual(fitted.receipt.groups,expected);
  assert.equal(fitted.receipt.changed,expected.reduce((a,b)=>a+b,0));
  const mesh=new pc.Mesh(d);
  mesh.setPositions(pos);mesh.setNormals(norm);mesh.setUvs(0,uv);mesh.setIndices(indices);mesh.update();
  assert.deepEqual(await fitBedBeddingMesh(sku,mesh),fitted.receipt);
  const out=new Float32Array(pos.length),outNorm=new Float32Array(norm.length),outUv=new Float32Array(uv.length),outIdx=[];
  assert.equal(mesh.getPositions(out),n);assert.equal(mesh.getNormals(outNorm),n);assert.equal(mesh.getUvs(0,outUv),n);mesh.getIndices(outIdx);
  assert.deepEqual(out,fitted.positions);assert.deepEqual(outNorm,fitted.normals);assert.deepEqual(outUv,uv);assert.deepEqual(outIdx,Array.from(indices));
  let changed=0;
  for(let i=0;i<pos.length;i+=3){assert.equal(out[i],pos[i]);if(out[i+1]!==pos[i+1]||out[i+2]!==pos[i+2])changed++;}
  assert.equal(changed,sku==='bed.platform'?395:1016);
  await assert.rejects(fitBedBeddingMesh(sku,mesh),/Unexpected bed vertex streams/);
  const point=i=>[out[i*3]*fit.scale.x+fit.offset.x,out[i*3+1]*fit.scale.y+fit.offset.y,out[i*3+2]*fit.scale.z+fit.offset.z];
  // Actual triangle ray intersections, same method as meshy-furniture-contact.
  // Ignore canopy roof above the occupant; sample bedding, not the roof.
  function surface(x,z){let top=-Infinity;for(let i=0;i<indices.length;i+=3){
   const a=point(indices[i]),b=point(indices[i+1]),c=point(indices[i+2]);
   const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2],det=dx*ez-ex*dz;
   if(Math.abs(det)<1e-10)continue;const u=((x-a[0])*ez-(z-a[2])*ex)/det,v=(dx*(z-a[2])-dz*(x-a[0]))/det;
   if(u>=0&&v>=0&&u+v<=1){const y=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);if(y<1.10)top=Math.max(top,y);}
  }return top;}
  for(const x of [-.56,.56]){
   for(const z of [-.35,0,.4,.7]){const y=surface(x,z);assert.ok(y>=.44&&y<=.475,sku+' '+x+','+z+' support '+y);}
   const pillow=surface(x,-.81);assert.ok(pillow>.55&&pillow<.65,sku+' pillow '+pillow);
  }
  mesh.destroy();
 }
 }finally{d.destroy();}
});

test('CAS occupied bed distinguishes a free but unreachable half from a fully reserved bed',()=>{
 const r=withPopulation(),a=getActor(r,'resident_3'),id='resident_4',b=getActor(r,id),bed='home-bed-1';
 const left=furniturePoint(r.world,'bed',BED_SLOTS.left.approach,bed),right=furniturePoint(r.world,'bed',BED_SLOTS.right.approach,bed);
 assert.ok(left&&right);
 a.position={...right};
 a.action={id:'bed',phase:'using',elapsed:12,bedSlot:'right',targetInstanceId:bed};
 const sofa=r.world.furniture.instances.find(x=>x.prefabId==='sofa');
 assert.ok(sofa);sofa.x=left.x;sofa.z=left.z;r.world.furniture.revision++;
 assert.equal(isWalkable(left.x,left.z,r.world),false);
 assert.deepEqual(freeAdditionalBedSlots(r,id,bed),['left']);
 assert.equal(chosenAdditionalBedSlot(r,id,bed),null);
 r.paused=false;b.action=null;
 assert.ok(enqueueAction(r.actionQueues,id,{type:'object',actionId:'bed',targetInstanceId:bed}));
 const start=r.minutes;
 for(const t of [0,.3,.6,.9,1,1.3,2,3,4,7]){r.minutes=start+t;dispatchAdditionalResidentQueues(r);}
 assert.equal(pendingActions(r.actionQueues,id).length,0);
 assert.equal(blockedActions(r.actionQueues,id)[0]?.blockedReason,'unreachable-route');
 assert.equal(a.action.bedSlot,'right');
});

import {a5MixamoIdle,a5MixamoVerbal} from '../src/a5-mixamo-policy.mjs';
import {A5_MIXAMO_STANDING_NAMES,A5_MIXAMO_UPPER_BONES,a5MixamoStandingReceipt,withA5MixamoStanding} from '../src/a5-mixamo-standing.mjs';
test('Mixamo standing: all fourteen sex-specific tracks decode and preserve stock support',()=>{
 const raw=read('src/a5-mixamo-standing.mjs');
 const records=JSON.parse(raw.match(/^const BAKED=(.+);$/m)[1]);
 const names=read('src/a5-bed-sleep.mjs').match(/const NAMES='([^']+)'\.split/)[1].split(',');
 assert.equal(names.length,104);assert.equal(A5_MIXAMO_UPPER_BONES.length,61);assert.equal(A5_MIXAMO_STANDING_NAMES.length,7);
 const mask=new Set(A5_MIXAMO_UPPER_BONES);
 for(const sex of ['male','female']){
  const channels=names.map(bone=>({bone,property:'rotation',inputData:new pc.AnimData(1,new Float32Array([0,1])),outputData:new pc.AnimData(4,new Float32Array([0,0,0,1,0,.1,0,.99]))}));
  channels.push({bone:names[0],property:'translation',inputData:new pc.AnimData(1,new Float32Array([0,1])),outputData:new pc.AnimData(3,new Float32Array([.1,.2,.3,.2,.3,.4]))});
  const bank={meta:{sex,jointNames:names},tracks:[{name:'Toyxyz_Idle_relaxed',duration:1,channels}]};
  const result=withA5MixamoStanding(pc,bank);assert.equal(bank.tracks.length,1);assert.equal(result.tracks.length,8);assert.strictEqual(withA5MixamoStanding(pc,bank),result);
  for(const name of A5_MIXAMO_STANDING_NAMES){
   const receipt=a5MixamoStandingReceipt(sex,name),bytes=Buffer.from(records[sex][name].data,'base64');
   assert.equal(bytes.length,receipt.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),receipt.sha256);assert.ok(receipt.maxErrorDeg<=.2);
   const t=result.tracks.find(t=>t.name===name);assert.equal(t.channels.length,105);assert.ok(t.duration>0);
   t.channels.forEach((c,i)=>{assert.ok(Array.from(c.outputData.data).every(Number.isFinite));if(c.property!=='rotation'||!mask.has(c.bone)){const first=Array.from(channels[i].outputData.data.slice(0,c.outputData.components));assert.deepEqual(Array.from(c.outputData.data),[...first,...first]);}});
  }
 }
});
test('Mixamo native standing policy is action-owned; no interference with contact or dialogue',()=>{
 const s={phase:'using',initiator:'resident_3',partner:'resident_4',actionId:'talk',seq:0,elapsed:0},original=JSON.stringify(s);
 assert.equal(a5MixamoVerbal(s,s.initiator,s.initiator),'Mixamo_Talking');assert.equal(a5MixamoVerbal(s,s.partner,s.initiator),a5MixamoIdle(s.partner));assert.notEqual(a5MixamoIdle(s.initiator),a5MixamoIdle(s.partner));assert.equal(JSON.stringify(s),original);
 assert.equal(a5MixamoVerbal({...s,seq:1},s.initiator,s.initiator),'Mixamo_Talking_2');
 assert.equal(a5MixamoVerbal({...s,actionId:'acquaint.introduce'},s.initiator,s.initiator),'Mixamo_Waving');assert.equal(a5MixamoVerbal({...s,actionId:'friend.tease'},s.initiator,s.initiator),'Mixamo_Laughing');
 for(const other of [{phase:'walking'},{pairPlan:{}},{physicalPlan:{}},{shared:{}},{actionId:'romance.kiss'},{actionId:'argue'}])assert.equal(a5MixamoVerbal({...s,...other},s.initiator,s.initiator),null);
 assert.equal(a5MixamoVerbal({...s,conversation:{}},s.initiator,null),a5MixamoIdle(s.initiator));
});


import {A5_MIXAMO_WALK,A5_MIXAMO_WALK_DURATION,a5MixamoWalkQualified,a5MixamoWalkReference,a5MixamoWalkRate,a5MixamoWalkReceipt,withA5MixamoWalk,a5MixamoWalkLift} from '../src/a5-mixamo-walk.mjs';
test('R2 full-body walk, exact geometry admission, native contact stride and 105 authored channels',()=>{
 const raw=read('src/a5-mixamo-walk.mjs'),records=JSON.parse(raw.match(/const RECORDS=(\{[^\n]+\});/)[1]),names=JSON.parse(raw.match(/const NAMES=Object.freeze\((\[[^\n]+\])\);/)[1]);
 for(const sex of ['male','female']){
  const r=a5MixamoWalkReceipt(sex),bytes=Buffer.from(records[sex].data,'base64');
  assert.equal(bytes.length,32*(104*4+3)*4);assert.equal(createHash('sha256').update(bytes).digest('hex'),r.sha256);
  assert.equal(names.length,104);assert.equal(new Set(names).size,104);
  assert.equal(a5MixamoWalkQualified(sex,'unverified-custom-body'),false);assert.equal(a5MixamoWalkQualified(sex,r.bodyHashes[0]),true);assert.equal(a5MixamoWalkQualified(sex==='male'?'female':'male',r.bodyHashes[0]),false);
  const expected=sex==='male'?1.9095496420529952:1.8836848436933773;
  assert.ok(Math.abs(a5MixamoWalkReference(sex)-expected)<1e-9);assert.ok(Math.abs(a5MixamoWalkRate(sex,.1,.1)-1/expected)<1e-9);assert.equal(a5MixamoWalkRate(sex,0,.1),0);assert.equal(a5MixamoWalkRate(sex,1,0),0);
  const base={name:'Toyxyz_Walk_forwards',channels:[...names.map(bone=>({bone,property:'rotation',path:[bone]})),{bone:'root',property:'translation',path:['root']}]};
  const bank={meta:{sex,jointNames:names},tracks:[base]},next=withA5MixamoWalk(pc,bank);assert.equal(bank.tracks.length,1);assert.strictEqual(withA5MixamoWalk(pc,bank),next);
  const track=next.tracks.find(t=>t.name===A5_MIXAMO_WALK);assert.equal(track.duration,A5_MIXAMO_WALK_DURATION);assert.equal(track.channels.length,105);
  for(const c of track.channels){const v=c.outputData.data;assert.ok(v.every(Number.isFinite));if(c.property==='rotation'){assert.equal(v.length,128);for(let i=0;i<v.length;i+=4)assert.ok(Math.abs(Math.hypot(...v.subarray(i,i+4))-1)<1e-5)}else{assert.equal(v.length,96);assert.ok(Math.max(...v.filter((_,i)=>i%3===0))-Math.min(...v.filter((_,i)=>i%3===0))>.02)}}
 }
});

import {withA5MixamoSeat,A5_MIXAMO_SEAT_NAMES,A5_MIXAMO_SEAT_BONES,a5MixamoSeatPlayback,a5MixamoSeatReceipt,a5MixamoSeatQualified} from '../src/a5-mixamo-seat.mjs';
test('R3 expands exact geometry admission without changing the existing R8 gait',()=>{
 for(const sex of ['male','female']){
  const r=a5MixamoWalkReceipt(sex);assert.equal(r.bodyHashes.length,6);
  assert.equal(new Set(r.bodyHashes).size,6);
  assert.ok(r.bodyHashes.every(sha=>a5MixamoSeatQualified(sex,sha)&&a5MixamoWalkQualified(sex,sha)));
  assert.equal(r.bodyHashes.filter(sha=>a5MixamoWalkLift(sex,sha)>0).length,sex==='male'?2:0);
  for(const sha of r.bodyHashes){const lift=a5MixamoWalkLift(sex,sha);assert.ok(lift===0||Math.abs(lift*r.scale-.0035)<1e-12);assert.equal(a5MixamoWalkLift(sex==='male'?'female':'male',sha),0);}
  assert.equal(a5MixamoWalkLift(sex,'unknown'),0);assert.equal(a5MixamoSeatQualified(sex,'unknown'),false);
 }
});
test('R3 seated Mixamo tracks retain exact stock G2 root/leg/spine support and seam poses',()=>{
 const raw=read('src/a5-mixamo-seat.mjs'),records=JSON.parse(raw.match(/^const BAKED=(.+);$/m)[1]);
 const names=read('src/a5-bed-sleep.mjs').match(/const NAMES='([^']+)'\.split/)[1].split(',');
 assert.equal(names.length,104);assert.equal(A5_MIXAMO_SEAT_NAMES.length,4);assert.equal(A5_MIXAMO_SEAT_BONES.length,56);
 const mask=new Set(A5_MIXAMO_SEAT_BONES);assert.ok(names.filter(n=>/^(root|pelvis|spine|upperleg|lowerleg|foot|toe|eye)/.test(n)).every(n=>!mask.has(n)));
 for(const sex of ['male','female']){
  const channels=names.map(bone=>({bone,property:'rotation',inputData:new pc.AnimData(1,new Float32Array([0,185/30])),outputData:new pc.AnimData(4,new Float32Array([0,0,0,1,0,0,1,0]))}));
  channels.push({bone:'root',property:'translation',inputData:new pc.AnimData(1,new Float32Array([0,185/30])),outputData:new pc.AnimData(3,new Float32Array([0,.6,0,0,.9,0]))});
  const base={name:'Toyxyz_Sit_to_Stand_Transition_M',duration:185/30,channels},bank={meta:{sex,jointNames:names},tracks:[base]};
  const mixed=withA5MixamoSeat(pc,bank);assert.equal(bank.tracks.length,1);assert.equal(mixed.tracks.length,5);assert.strictEqual(withA5MixamoSeat(pc,bank),mixed);
  for(const name of A5_MIXAMO_SEAT_NAMES){
   const rec=a5MixamoSeatReceipt(sex,name),bytes=Buffer.from(records[sex][name].data,'base64'),held=rec.kind==='hold';
   assert.equal(rec.bytes,bytes.length);assert.equal(createHash('sha256').update(bytes).digest('hex'),rec.sha256);assert.ok(rec.maxErrorDeg<.13);
   const t=mixed.tracks.find(x=>x.name===name);assert.equal(t.channels.length,105);
   t.channels.forEach((c,i)=>{
    const a=channels[i],n=a.outputData.components,v=c.outputData.data;assert.ok(v.every(Number.isFinite));
    if(c.property!=='rotation'||!mask.has(c.bone)){
     if(!held)assert.strictEqual(c,a);
     else assert.deepEqual(Array.from(v),[...a.outputData.data.slice(0,n),...a.outputData.data.slice(0,n)]);
    }else{
     const q=a.outputData.data,first=v.slice(0,4),last=v.slice(-4),expected=held?q.slice(0,4):q.slice(-4);
     assert.ok(Math.abs(Math.abs(first.reduce((s,x,j)=>s+x*q[j],0))-1)<1e-6);
     assert.ok(Math.abs(Math.abs(last.reduce((s,x,j)=>s+x*expected[j],0))-1)<1e-6);
    }
   });
  }
  for(const action of ['sofa','seat','bench','tv']){
   const contact={mixamoSeat:action,elapsed:0,duration:30},expected=action==='tv'?'Mixamo_G2_Sitting_Idle':'Mixamo_G2_Sitting_2';
   assert.equal(a5MixamoSeatPlayback(sex,contact,185/30,true).clip,'Mixamo_G2_Sitting');
   assert.equal(a5MixamoSeatPlayback(sex,{...contact,elapsed:3},0,true).clip,expected);
   assert.equal(a5MixamoSeatPlayback(sex,{...contact,elapsed:3},0,true).time,0);
   assert.equal(a5MixamoSeatPlayback(sex,{...contact,elapsed:27},0,true).clip,'Mixamo_G2_Stand_Up');
   const a=a5MixamoSeatPlayback(sex,{...contact,elapsed:12.25},0,true),b=a5MixamoSeatPlayback(sex,{...contact,elapsed:12.25},0,true);assert.deepEqual(a,b);assert.ok(a.time>=0&&a.time<a.duration);
   assert.equal(a5MixamoSeatPlayback(sex,contact,0,false),null);
  }
  for(const action of ['dining','hobby','bed','cook',null])assert.equal(a5MixamoSeatPlayback(sex,{mixamoSeat:action,elapsed:5,duration:30},0,true),null);
 }
});

import {A5_MIXAMO_DANCE_NAMES,A5_MIXAMO_DANCE_BONES,a5MixamoDanceQualified,a5MixamoDanceReceipt,a5MixamoDancePlayback,createA5MixamoDance} from '../src/a5-mixamo-dance.mjs';
test('R4 additive dance: exact bytes, native clock, certified bodies, independent poses and unchanged support',()=>{
 const raw=read('src/a5-mixamo-dance.mjs'),records=JSON.parse(raw.match(/^const BAKED=(.+);$/m)[1]),bodies=JSON.parse(raw.match(/^const BODIES=(.+);$/m)[1]);
 const names=read('src/a5-bed-sleep.mjs').match(/const NAMES='([^']+)'\.split/)[1].split(','),mask=new Set(A5_MIXAMO_DANCE_BONES);assert.equal(mask.size,56);assert.equal(A5_MIXAMO_DANCE_NAMES.length,2);
 assert.ok([...mask].every(n=>!/^root|pelvis|spine|leg|foot|toe|eye/.test(n)));
 for(const sex of ['male','female']){
  const sha=bodies[sex][0],bones=names.map(name=>new pc.GraphNode(name)),a={p:{sex,body:{sha256:sha}},bones},adapter=createA5MixamoDance(pc,a);
  assert.equal(bodies[sex].length,6);assert.ok(a5MixamoDanceQualified(sex,sha));assert.equal(a5MixamoDanceQualified(sex,'custom-body'),false);
  const reset=()=>bones.forEach(b=>b.setLocalEulerAngles(3,5,7));reset();const support=bones.map(b=>b.getLocalRotation().clone());
  for(const clip of A5_MIXAMO_DANCE_NAMES){
   const frame={id:'music',phase:'using',activityId:'hobby.dance.music',contentId:clip.includes('Silly')?'music.rhythmic':'music.relaxing',elapsed:9.75},before=JSON.stringify(frame),select=elapsed=>a5MixamoDancePlayback(sex,sha,{...frame,elapsed});
   const d=select(9.75);assert.equal(d.clip,clip);assert.equal(d.supportClip,'Toyxyz_Action_dance');assert.equal(d.time,3.25);assert.equal(d.supportTime,.25);assert.equal(JSON.stringify(frame),before);
   for(const other of [{id:'bed'},{phase:'walking'},{activityId:'hobby.listen.music'},{elapsed:-1},{elapsed:NaN}])assert.equal(a5MixamoDancePlayback(sex,sha,{...frame,...other}),null);
   assert.equal(a5MixamoDancePlayback(sex,'custom-body',frame),null);
   const r=a5MixamoDanceReceipt(sex,clip),bytes=Buffer.from(records[sex][clip].data,'base64');assert.equal(bytes.length,r.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),r.sha256);assert.ok(r.maxErrorDeg<.13);
   reset();adapter.apply(select(0));bones.forEach((b,i)=>assert.deepEqual(b.getLocalRotation(),support[i]));
   reset();adapter.apply(select(4.5));const pose=bones.map(b=>b.getLocalRotation().clone());assert.ok(bones.some((b,i)=>mask.has(b.name)&&Math.abs(b.getLocalRotation().dot(support[i]))<.99));
   bones.forEach((b,i)=>{if(!mask.has(b.name))assert.deepEqual(b.getLocalRotation(),support[i]);});
   reset();adapter.apply(select(4.5));bones.forEach((b,i)=>assert.deepEqual(b.getLocalRotation(),pose[i]));
   const restored=createA5MixamoDance(pc,a);reset();restored.apply(select(4.5));bones.forEach((b,i)=>assert.deepEqual(b.getLocalRotation(),pose[i]));
   assert.equal(adapter.info.clip,clip);assert.equal(adapter.info.bones,56);adapter.clear();assert.equal(adapter.info,null);
  }
 }
});
