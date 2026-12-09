import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('A5 G2 transport reuses native action, actual furniture and existing shared controller',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(s,/import\('\.\.\/a5-preview\/world-g2-runtime-phase\.mjs\?mob=2e-recovery1-skin1'\)/);
 assert.match(s,/action\.phase==='using'&&\['sofa','seat'\]\.includes\(action\.id\)\?action\.targetInstanceId:null/);
 assert.match(s,/diningStage==='eating'\?action\.diningSeatInstanceId:null/);
 assert.match(s,/makeSofaSeat\(target,null,\{casContact:true\}\)/);
 assert.match(s,/return purchasedSeatSurface\(game\.world,instanceId,options\);/);
 assert.match(s,/outdoorBenchSurface\(game\.world,target\)/);
 // Only free dry travel may supply an interpolated position. Authored
 // furniture/contact, wet and special poses must retain the native pose.
 assert.match(s,/const free=pose===dryPose&&pose&&!contact&&!motion\?\.care&&!motion\?\.special&&\(!motion\?\.clip\|\|motion\.locomotion\);/);
 assert.match(s,/const travel=free\?travelState\.sample\(dryPose,walking,dt,paused,rawDt\):null;/);
 assert.match(s,/const rendered=travel\|\|pose;/);
 assert.match(s,/a5World\.update\(id,node,rendered,getActor\(game,id\),residentCasAppearance\(game,id\),paused,dt,casSeatContact\(action\),motion,travel\);/);
 assert.match(s,/targetId:target,elapsed:action\.elapsed,duration:ACTIONS\[action\.id\]\?\.duration/);
 const controller=read('src/meshy-seat-runtime.js');
 assert.match(controller,/footIK=true,footPlant=false,groundedTargets=null/);
 assert.match(controller,/groundedTargets\?groundedTargets\(\{seat,scale\}\):seatGroundedAnkleTargets/);
});
test('integrated runtime release is pinned and carries a separate Meshy notice',()=>{
 const s=read('scripts/stage-cas-runtime.py');
 assert.match(s,/cas-runtime-v2\/lifesim-cas-runtime-v2\.zip/);
 assert.match(s,/26ac90b30c690e31baf1dcf2b252d19b1527c99fbf9f8a479beb2ae3e8d8c5e8/);
 assert.match(s,/len\(f\)==159/);
 assert.match(s,/Meshy-Service-Assets-NOTICE\.txt/);
 assert.match(read('licenses/cas-a5/Meshy-Service-Assets-NOTICE.txt'),/no separate redistribution rights are granted/);
});

import {g2SeatSourceTime,G2_SOURCE_DURATION,G2_CONTACT_BOUNDARY,G2_RISE_ANCHOR} from '../src/a5-g2-phase.mjs';
test('G2 playback keeps the whole original track and aligns the existing contact boundary with the authored rise',()=>{
 assert.equal(g2SeatSourceTime(1),0);
 assert.equal(g2SeatSourceTime(0),G2_SOURCE_DURATION);
 assert.equal(g2SeatSourceTime(G2_CONTACT_BOUNDARY),G2_RISE_ANCHOR);
 assert.ok(Math.abs(g2SeatSourceTime(.55-1e-8)-g2SeatSourceTime(.55+1e-8))<1e-6);
 let prev=G2_SOURCE_DURATION;
 for(let i=0;i<=1000;i++){
  const w=i/1000,t=g2SeatSourceTime(w);
  assert.ok(t<=prev+1e-9&&t>=0&&t<=G2_SOURCE_DURATION);
  if(w>.55)assert.ok(t<2);
  prev=t;
 }
 assert.throws(()=>g2SeatSourceTime(NaN),RangeError);
 assert.throws(()=>g2SeatSourceTime(1.1),RangeError);
 const stage=read('scripts/stage-cas-runtime.py');
 assert.match(stage,/time=g2SeatSourceTime\(weight\)/);
 assert.match(stage,/world-g2-seat-phase\.mjs/);
});

test('G2 marker transfer and QA framing use actual configured geometry without replacing the frozen solver',()=>{
 const s=read('scripts/stage-cas-runtime.py');
 assert.match(s,/transferCompactSeatMarker\(referenceBytes,bytes,bank,m.contact\)/);
 assert.ok(s.includes("verifiedFetch('./i2/mobile/'+p.outfit+'-seat.json')"));
 assert.match(s,/candidate.seatSetupError=String\(e\)/);
 assert.match(read('src/game.js'),/focusSeat\(id\).*casSeatContact/);
});


import {a5WorldMotion,A5_MOTION_CLIPS,a5CarryAnchor} from '../src/a5-world-motion-policy.mjs';
test('F2 motion bank selects native activity, route and speaker phases; leaves real gaps explicit',()=>{
 const id='resident_3',actor={position:{x:1,z:1},action:null};
 const root={position:{x:1,z:2},population:{residentsById:{[id]:{actor}}},world:{furniture:{instances:[{instanceId:'radio',location:'home',x:2,z:1}]}}};
 const choose=action=>{actor.action=action;const before=JSON.stringify(root);const result=a5WorldMotion(root,id,actor);assert.equal(JSON.stringify(root),before);return result;};
 assert.equal(choose({id:'music',phase:'using',activityId:'hobby.dance.music',targetInstanceId:'radio'}).clip,A5_MOTION_CLIPS.dance);
 assert.equal(choose({id:'music',phase:'using',activityId:'hobby.listen.music',elapsed:2,targetInstanceId:'radio'}).sway.kind,'listen');
 for(const a of ['prep','dresser','wardrobe','mirror','lamp'])assert.equal(choose({id:a,phase:'using',elapsed:3}).clip,A5_MOTION_CLIPS.interact);
 for(const a of ['bed','swim','paint','fridge','dining','cook','grill','wash','garden'])assert.equal(choose({id:a,phase:'using'}),null,a+' must not silently use generic interaction');
 for(const a of [{id:'hobby',readingStage:'toSeat',prop:'book'},{id:'hobby',readingStage:'returnShelf',prop:'book'},{id:'dining',diningStage:'toSeat',prop:'meal'},{id:'cook',cookStage:'toFridgeStore',prop:'meal'},{id:'grill',grillStage:'toFridgeStore',prop:'meal'}]){
  const r=choose({...a,phase:'walking'});assert.equal(r.clip,A5_MOTION_CLIPS.carry);assert.equal(r.prop,a.prop);
 }
 assert.equal(choose({id:'hobby',phase:'walking',readingStage:'toShelf'}),null);
 actor.action=null;root.additionalSocial={phase:'using',initiator:id,partner:'alex',actionId:'talk',elapsed:0};
 assert.equal(a5WorldMotion(root,id,actor).clip,A5_MOTION_CLIPS.talk);
 root.additionalSocial.elapsed=3;assert.equal(a5WorldMotion(root,id,actor).clip,A5_MOTION_CLIPS.idle);
 root.additionalSocial.phase='walking';assert.equal(a5WorldMotion(root,id,actor),null);
});
test('F2 carry prop uses both actual wrist points; rejects invalid and degenerate contacts',()=>{
 const l={x:1,y:1,z:2},r={x:1.3,y:1,z:2},f={x:0,y:0,z:1};
 const a=a5CarryAnchor(l,r,f);assert.ok(Math.abs(a.x-1.15)<1e-9);assert.equal(a.y,1.035);assert.equal(a.z,2.025);assert.ok(Math.abs(a.span-.3)<1e-9);
 assert.equal(a5CarryAnchor(l,l,f),null);assert.equal(a5CarryAnchor(l,{...r,x:4},f),null);assert.equal(a5CarryAnchor(l,r,{x:0,y:0,z:0}),null);
 const s=read('scripts/stage-cas-runtime.py');assert.match(s,/Object.values\(A5_MOTION_CLIPS\)/);assert.match(s,/wrist.L/);assert.match(s,/wrist.R/);
 assert.match(read('src/game.js'),/casSeatContact\(action\),motion/);
});


import {A5_SPECIAL_BONES} from '../src/a5-world-special-motion.mjs';
test('F2 special motions reuse legacy controllers with explicit semantic joints, actual phases and fresh base',()=>{
 const s=read('scripts/stage-cas-runtime.py'),game=read('src/game.js'),adapter=read('src/a5-world-special-motion.mjs');
 assert.equal(A5_SPECIAL_BONES['mixamorig:RightArm'],'upperarm01.R');
 assert.equal(A5_SPECIAL_BONES['mixamorig:LeftFoot'],'foot.L');assert.equal(A5_SPECIAL_BONES['mixamorig:Hips'],'root');
 assert.match(adapter,/createOutdoorMotion\(\{pc,model,avatar:a.wrapper\}\)/);
 assert.match(adapter,/createMeshyReadingController\(/);assert.match(s,/layer\.playing=false;\s*if\(!\(special\.kind==='bed'&&special\.sleeping===true&&special\.progress===1\)\)layer\.activeStateCurrentTime=0/);
 assert.match(game,/stage==='standing'\?6\+Math.min\(3,step\/5.4\*3\):3,duration:9/);
 const id='resident_3',actor={position:{x:0,z:0},action:{id:'hobby',phase:'using',readingStage:'reading',readingSeatInstanceId:'home-sofa-1',elapsed:4,readingStepElapsed:0}};
 const root={world:{},population:{residentsById:{[id]:{actor}}}};
 const before=JSON.stringify(root);assert.equal(a5WorldMotion(root,id,actor).special.kind,'reading');assert.equal(JSON.stringify(root),before);
 actor.action={id:'swim',stage:'swimming',poolId:'missing'};assert.equal(a5WorldMotion(root,id,actor),null);
});


import {kitchenMotionFrame} from '../src/a5-kitchen-motion.mjs';
test('F2 kitchen visual phases bind to installed targets and never mutate native state',()=>{
 const world={furniture:{instances:[{instanceId:'shop-prep-901',prefabId:'prep',x:9.2,z:1.5,yaw:90,location:'home'},{instanceId:'shop-stove-902',prefabId:'stove',x:11.3,z:1.5,yaw:0,location:'home'},{instanceId:'shop-sink-903',prefabId:'sink',x:13,z:1.5,yaw:0,location:'home'}]},outdoors:{features:[{instanceId:'out-1',itemId:'garden.grill',x:19,z:8,yaw:0}]}};
 const actor={position:{x:8.2,z:1.5},action:{id:'cook',phase:'using',elapsed:2,cookStage:'preparing',prepInstanceId:'shop-prep-901',targetInstanceId:'shop-stove-902'}};
 const before=JSON.stringify({world,actor}),prep=kitchenMotionFrame(world,actor);assert.equal(prep.kind,'prep');assert.equal(prep.frame.targetId,'shop-prep-901');assert.equal(JSON.stringify({world,actor}),before);
 actor.action.cookStage='cooking';assert.equal(kitchenMotionFrame(world,actor).kind,'cook');
 actor.action={id:'wash',phase:'using',elapsed:2,targetInstanceId:'shop-sink-903'};assert.equal(kitchenMotionFrame(world,actor).kind,'wash');
 actor.action={id:'grill',phase:'using',elapsed:2,grillStage:'cooking',targetInstanceId:'out-1'};assert.equal(kitchenMotionFrame(world,actor).kind,'grill');
 actor.action.targetInstanceId='missing';assert.equal(kitchenMotionFrame(world,actor),null);
 actor.action={id:'cook',phase:'walking',cookStage:'toPrep',elapsed:0};assert.equal(kitchenMotionFrame(world,actor),null);
 const source=read('src/a5-kitchen-motion.mjs');assert.match(source,/solveTwoBoneTargets\(/);assert.match(read('src/game.js'),/alexFridge\|\|miraFridge\|\|extraFridge\?\.frame/);
});

import {a5CareMotion} from '../src/a5-world-motion-policy.mjs';
test('CAS care projects actual reserved bed slot and never exposes private hygiene, including invalid geometry',()=>{
 const world={furniture:{instances:[{instanceId:'bed',prefabId:'bed',location:'home',x:3,z:4,yaw:90},{instanceId:'shower',prefabId:'shower',location:'home',x:2,z:5,yaw:90},{instanceId:'toilet',prefabId:'toilet',location:'home',x:1,z:5,yaw:0}]}};
 const a={id:'bed',phase:'using',targetInstanceId:'bed',bedSlot:'left',elapsed:10};
 const before=JSON.stringify({world,a}),left=a5CareMotion(world,a);
 assert.equal(left.progress,1);assert.equal(left.pose.bedSide,'left');assert.equal(left.pose.yaw,-90);
 assert.equal(JSON.stringify({world,a}),before);
 a.bedSlot='right';assert.notDeepEqual(a5CareMotion(world,a).pose,left.pose);
 for(const id of ['shower','toilet']){
  const action={id,phase:'using',targetInstanceId:id,elapsed:12};
  assert.equal(a5CareMotion(world,action).private,true);
  assert.equal(a5CareMotion(world,{...action,elapsed:0}).private,false);
  assert.equal(a5CareMotion(world,{...action,targetInstanceId:'missing'}).private,true);
  assert.equal(a5CareMotion(world,{...action,phase:'walking'}),null);
 }
 const game=read('src/game.js');assert.match(game,/!motion\?\.care\?\.private/);assert.match(game,/extraShower\?\.private/);assert.match(game,/extraToilet\?\.private/);
});

// Incident containment: the recent Mixamo banks stay available for offline work,
// but production staging must not activate them until independent requalification.
test('recovery stages the pre-R1 locomotion and preserves accepted sleep',()=>{
 const s=read('scripts/stage-cas-runtime.py');
 assert.doesNotMatch(s,/withA5MixamoStanding|withA5MixamoWalk|withA5MixamoSeat|withA5MixamoTransitions|createA5MixamoDance|createA5LocomotionTransitions/);
 assert.match(s,/world-g2-seat-phase\.mjs\?mob=2e-recovery1/);
 const policy=read('src/a5-world-motion-policy.mjs');assert.doesNotMatch(policy,/a5MixamoVerbal|Mixamo_Listening_To_Music/);
 const bed=read('src/a5-bed-sleep.mjs');assert.match(bed,/Mixamo_Laying_Sleeping/);
});
