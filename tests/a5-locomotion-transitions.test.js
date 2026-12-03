import test from 'node:test';
import assert from 'node:assert/strict';
import {createA5LocomotionTransitions,playA5ExclusivePose} from '../src/a5-locomotion-transitions.mjs';
import {withA5MixamoTransitions} from '../src/a5-mixamo-transitions.mjs';
test('locomotion starts, pauses, walks, settles and restarts without changing travel',()=>{
 const c=createA5LocomotionTransitions(),p={moving:true,dt:.06,yaw:90,rate:1};
 assert.equal(c.sample(p).phase,'start');
 const frozen=c.sample({...p,paused:true});assert.equal(frozen.phase,'start');assert.equal(frozen.speed,0);
 for(let i=0;i<5;i++)c.sample(p);
 assert.equal(c.sample(p).phase,'walk');
 assert.equal(c.sample({...p,moving:false,paused:true}).clip,'Mixamo_Walking_2');
 assert.equal(c.sample({...p,moving:false}).phase,'stop');
 assert.equal(c.sample({...p,moving:true}).phase,'start');
 assert.equal(c.sample({eligible:false}),null);assert.equal(c.sample(p).phase,'start');
});
test('pinned PlayCanvas survives exclusive seat/pose handoff during an interrupted blend',async()=>{
 const pc=await import('playcanvas');
 const make=()=>{
  const evaluator=new pc.AnimEvaluator({resolve(){return null;},unresolve(){},update(){},rebind(){}});
  const controller=new pc.AnimController(evaluator,['START','END','ANY','idle','start','seat','exit','stop'].map(name=>({name})),[],false,null,()=>null,()=>{});
  const layer=new pc.AnimComponentLayer('Base',controller,{activate:false});
  for(const name of ['idle','start','seat','exit','stop'])layer.assignAnimation(name,new pc.AnimTrack(name,1,[],[],[]),1,true);
  layer.play('idle');layer.update(.02);layer.transition('start',.12);layer.update(.02);return layer;
 };
 const broken=make();
 for(const name of ['seat','exit','idle']){broken.play(name);broken.playing=false;broken.activeStateCurrentTime=.4;}
 assert.throws(()=>broken.transition('stop',.12),TypeError);
 const fixed=make();
 for(const name of ['seat','exit','idle']){playA5ExclusivePose(fixed,name);fixed.playing=false;fixed.activeStateCurrentTime=.4;}
 assert.doesNotThrow(()=>fixed.transition('stop',.12));fixed.playing=true;
 assert.doesNotThrow(()=>fixed.update(.03));assert.equal(fixed.activeState,'stop');
});
test('standing turns use shortest heading, remain paused and cancel for travel',()=>{
 const c=createA5LocomotionTransitions();c.sample({yaw:170});
 assert.equal(c.sample({yaw:-170}).phase,'idle');
 assert.equal(c.sample({yaw:-100}).phase,'left');
 const a=c.sample({yaw:-100,dt:.06}),b=c.sample({yaw:-100,paused:true,dt:.06});assert.equal(a.yaw,b.yaw);
 assert.equal(c.sample({moving:true,yaw:-100,dt:.06}).phase,'start');
 const first=createA5LocomotionTransitions().sample({initialYaw:0,yaw:-90});assert.equal(first.phase,'right');
});
test('native edge tracks retain 104 finite normalized joints and per-bank caches',()=>{
 class Data{constructor(components,data){this.components=components;this.data=data;}}
 // Obtain the native canonical joint list from the existing supported bank.
 return import('node:fs').then(({readFileSync})=>{
  const raw=readFileSync(new URL('../src/a5-mixamo-walk.mjs',import.meta.url),'utf8'),names=JSON.parse(raw.match(/const NAMES=Object.freeze\((\[[^\n]+\])\);/)[1]);
  for(const sex of ['male','female']){
   const channels=names.map(bone=>({bone,property:'rotation'})).concat({bone:'root',property:'translation'}),bank={meta:{sex,jointNames:names},tracks:[{name:'Toyxyz_Walk_forwards',channels}]};
   const result=withA5MixamoTransitions({AnimData:Data},bank);assert.equal(result,withA5MixamoTransitions({AnimData:Data},bank));assert.equal(bank.tracks.length,1);
   for(const t of result.tracks.slice(1))for(const c of t.channels){assert.ok(c.outputData.data.every(Number.isFinite));if(c.property==='rotation')for(let i=0;i<c.outputData.data.length;i+=4)assert.ok(Math.abs(Math.hypot(...c.outputData.data.slice(i,i+4))-1)<1e-5);}
  }
 });
});
