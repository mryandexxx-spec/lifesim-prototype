import test from 'node:test';
import assert from 'node:assert/strict';
import {storageHandMotionWeights,storageHandDockingPoint,validStorageDockingPath,storageInspectionState} from '../src/storage-contact.mjs';

const input={source:[0,1.1,-1.2],target:[0,1.22,-.6],outward:[0,0,-1],forward:[0,-1,0],clearance:.3,sectionHeight:.02,path:{version:1,kind:'normal-dock',bow:1}};
const point=(phase,w)=>storageHandDockingPoint({...input,motion:storageHandMotionWeights(phase,w)});

test('known closed-shaft release keeps the admitted grasp while moving through its normal docking path',()=>{
 const phase=storageInspectionState({id:'wardrobe',phase:'using',targetInstanceId:'cabinet',elapsed:19.8},'cabinet',{contactCycle:'storage.contact.v1',capability:'clothing.organize'});
 assert.equal(phase.phase,'release');assert.equal(phase.amount,0);
 const motion=storageHandMotionWeights(phase.phase,phase.reachWeight),p=storageHandDockingPoint({...input,motion});
 assert.equal(motion.stage,'withdraw');assert.equal(motion.digits,1);assert.equal(motion.wrist,1);
 assert.ok(p[2]<input.target[2]&&p[2]>input.target[2]-input.clearance);
 assert.ok(p[1]<=input.target[1]&&p[1]>=input.target[1]-input.sectionHeight/4);
 assert.deepEqual(point('release',1),input.target);assert.deepEqual(point('release',0),input.source);
 assert.deepEqual(point('reach',.8),[0,1.22,-.8999999999999999]);
});

test('approach and withdrawal reverse one continuous reference and blend fingers only clear of the shaft',()=>{
 let previous=storageHandMotionWeights('release',1),previousPoint=point('release',1),near=0,clear=0;
 for(let i=9999;i>=0;i--){
  const w=i/10000,m=storageHandMotionWeights('release',w),p=point('release',w),reverse=point('reach',w);
  for(const key of ['preparation','docking','wrist','digits']){
   assert.ok(Number.isFinite(m[key])&&m[key]>=0&&m[key]<=previous[key]);
   assert.ok(previous[key]-m[key]<.001,'no join jump in motion weights');
  }
  assert.ok(Math.hypot(...p.map((v,k)=>v-previousPoint[k]))<.001,'no wrist join jump');
  assert.deepEqual(p,reverse);
  if(m.docking>0){assert.equal(m.preparation,1);assert.equal(m.digits,1);assert.equal(m.wrist,1);near++;}
  if(m.digits<1){assert.equal(m.docking,0);assert.ok(p[2]<=input.target[2]-input.clearance+1e-12);clear++;}
  previous=m;previousPoint=p;
 }
 assert.ok(near>0&&clear>0);
 for(const w of [NaN,Infinity,-.1,1.1,null,'0.5'])assert.equal(storageHandMotionWeights('release',w),null);
 assert.equal(storageHandMotionWeights('unknown',.5),null);
 for(const path of [null,{version:2,kind:'normal-dock',bow:0},{version:1,kind:'unknown',bow:0},{version:1,kind:'normal-dock',bow:2}]){
  assert.equal(validStorageDockingPath(path),false);assert.equal(storageHandDockingPoint({...input,path,motion:previous}),null);
 }
 assert.equal(storageHandDockingPoint({...input,outward:[0,0,-2],motion:previous}),null);
 assert.equal(storageHandDockingPoint({...input,forward:[0,0,1],motion:previous}),null);
 assert.equal(storageHandDockingPoint({...input,clearance:Infinity,motion:previous}),null);
});
