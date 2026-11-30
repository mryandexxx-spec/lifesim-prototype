import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {createA5CarePresentation} from '../src/a5-care-presentation.mjs';
import {a5WorldMotion} from '../src/a5-world-motion-policy.mjs';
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
 assert.ok(game.includes('gardenMotionFrame(game.world,game)'));assert.ok(game.includes('gardenMotionFrame(game.world,game.otherSim)'));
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
