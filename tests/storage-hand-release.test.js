import test from 'node:test';
import assert from 'node:assert/strict';
import {storageHandMotionWeights,storageInspectionState} from '../src/storage-contact.mjs';

test('known native closed-bar failure ungrips at the held target before retreat',()=>{
 const phase=storageInspectionState({id:'wardrobe',phase:'using',targetInstanceId:'cabinet',elapsed:19.8},'cabinet',{
  contactCycle:'storage.contact.v1',capability:'clothing.organize'
 });
 assert.equal(phase.phase,'release');assert.equal(phase.amount,0);
 const motion=storageHandMotionWeights(phase.phase,phase.reachWeight);
 assert.equal(motion.stage,'ungrip');assert.equal(motion.arm,1);assert.equal(motion.wrist,1);
 assert.ok(motion.digits>0&&motion.digits<1);
 const prior={arm:phase.reachWeight,digits:Math.min(1,phase.reachWeight/.9)};
 assert.ok(prior.arm<1&&prior.digits===1,'old schedule drags the fully curled hand away');
});

test('release stages are continuous and monotone, with no retreat while fingers are curled',()=>{
 let previous=storageHandMotionWeights('release',1);
 assert.deepEqual([previous.arm,previous.wrist,previous.digits],[1,1,1]);
 let ungrip=0,retreat=0;
 for(let i=9999;i>=0;i--){
  const m=storageHandMotionWeights('release',i/10000);
  for(const key of ['arm','wrist','digits']){
   assert.ok(Number.isFinite(m[key])&&m[key]>=0&&m[key]<=previous[key]);
   assert.ok(previous[key]-m[key]<.001,'no join jump in physical motion');
  }
  if(m.digits>0){assert.equal(m.arm,1);assert.equal(m.wrist,1);ungrip++;}
  if(m.arm<1){assert.equal(m.digits,0);assert.equal(m.wrist,m.arm);retreat++;}
  previous=m;
 }
 assert.ok(ungrip>0&&retreat>0);
 assert.deepEqual([previous.arm,previous.wrist,previous.digits],[0,0,0]);
 for(const [phase,w] of [['reach',.4],['opening',1],['inspect',1],['closing',1]]){
  const m=storageHandMotionWeights(phase,w);assert.equal(m.arm,w);
  assert.equal(m.wrist,Math.min(1,w/.9));assert.equal(m.digits,Math.min(1,w/.9));
 }
 for(const w of [NaN,Infinity,-.1,1.1,null,'0.5'])assert.equal(storageHandMotionWeights('release',w),null);
 assert.equal(storageHandMotionWeights('unknown',.5),null);
});
