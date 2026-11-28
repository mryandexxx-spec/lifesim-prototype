import test from 'node:test';
import assert from 'node:assert/strict';
import {createCameraGestureSession,TAP_SLOP_PX,TAP_MAX_MS} from '../src/camera-gestures.js';
import {CAMERA_INITIAL,CAMERA_BOUNDS} from '../src/camera-controls.js';
const pt=(id,x,y)=>({id,x,y});
const initial=()=>({...CAMERA_INITIAL});
test('single gentle touch remains a selectable tap; hand jitter does not rotate',()=>{
 const g=createCameraGestureSession(),v=initial();
 assert.equal(g.begin(pt(5,100,210),12),true);
 assert.deepEqual(g.move(pt(5,104,213),v,700),{view:v,changed:false});
 assert.deepEqual(g.end(pt(5,105,213),190),{x:105,y:213});
 assert.deepEqual(v,CAMERA_INITIAL);assert.equal(g.count(),0);
});
test('default single-finger swipe moves camera without rotating',()=>{
 const g=createCameraGestureSession();g.begin(pt(1,120,120),0);
 let r=g.move(pt(1,125,123),initial(),680);
 assert.equal(r.changed,false);
 r=g.move(pt(1,145,140),r.view,680);
 assert.equal(r.changed,true);assert.equal(r.view.yaw,CAMERA_INITIAL.yaw);
 assert.equal(r.view.pitch,CAMERA_INITIAL.pitch);
 assert.notEqual(r.view.centerX,CAMERA_INITIAL.centerX);
 assert.notEqual(r.view.centerZ,CAMERA_INITIAL.centerZ);
 assert.equal(g.end(pt(1,145,140),170),null);
});
test('side button allows one-finger rotation without camera translation',()=>{
 const g=createCameraGestureSession();g.begin(pt(1,100,100),0);
 const r=g.move(pt(1,145,155),initial(),680,{oneFinger:'orbit'});
 assert.equal(r.changed,true);assert.notEqual(r.view.yaw,CAMERA_INITIAL.yaw);
 assert.equal(r.view.centerX,CAMERA_INITIAL.centerX);
 assert.equal(r.view.centerZ,CAMERA_INITIAL.centerZ);
});
test('two-finger swipe rotates without moving target, pinch zooms',()=>{
 const g=createCameraGestureSession();g.begin(pt(1,100,100),0);
 g.begin(pt(2,200,100),70);
 let r=g.move(pt(1,120,110),initial(),680);
 r=g.move(pt(2,220,110),r.view,680);
 assert.notEqual(r.view.yaw,CAMERA_INITIAL.yaw);
 assert.notEqual(r.view.pitch,CAMERA_INITIAL.pitch);
 assert.equal(r.view.centerX,CAMERA_INITIAL.centerX);
 assert.equal(r.view.centerZ,CAMERA_INITIAL.centerZ);
 assert.equal(r.view.distance,CAMERA_INITIAL.distance);
 const near=g.move(pt(1,80,110),r.view,680);
 assert.ok(near.view.distance<CAMERA_INITIAL.distance);
 g.end(pt(2,220,110),250);
 assert.equal(g.end(pt(1,80,110),300),null);
});
test('second touch disqualifies all taps, including residual one-finger and cancellation',()=>{
 const g=createCameraGestureSession();
 g.begin(pt(1,140,160),0);
 g.begin(pt(2,200,160),40);
 assert.equal(g.end(pt(2,200,160),60),null);
 assert.equal(g.move(pt(1,240,160),initial(),690).changed,false);
 assert.equal(g.end(pt(1,240,160),100),null);
 g.begin(pt(3,110,110),200);
 assert.deepEqual(g.end(pt(3,110,110),250),{x:110,y:110});
 g.begin(pt(4,200,180),0);
 assert.equal(g.end(pt(4,200,180),80,{cancel:true}),null);
});
test('duration, travel and out-of-order pointers are safe',()=>{
 const g=createCameraGestureSession();
 assert.equal(g.begin(pt(1,20,20),500),true);
 assert.equal(g.begin(pt(1,20,20),500),false);
 assert.equal(g.move(pt(11,0,0),initial(),650).changed,false);
 assert.equal(g.end(pt(11,0,0),550),null);
 assert.equal(g.end(pt(1,20,20),900),null);
 assert.equal(g.begin(pt(2,0,0),1000),true);
 assert.ok(TAP_SLOP_PX>=9);
 g.clear();assert.equal(g.count(),0);
 assert.equal(g.end(pt(2,0,0),1030),null);
});
test('pinch and orbit remain bounded across aggressive moves',()=>{
 const g=createCameraGestureSession();
 g.begin(pt(1,1,1),0);
 let r=g.move(pt(1,20001,20001),initial(),750,{oneFinger:'orbit'});
 assert.ok(r.view.pitch<=CAMERA_BOUNDS.maxPitch);
 g.end(pt(1,20001,20001),100);
 g.begin(pt(2,100,100),150);g.begin(pt(3,200,100),160);
 r=g.move(pt(3,100000,100),initial(),750);
 assert.ok(r.view.distance>=CAMERA_BOUNDS.minDistance);
 assert.ok(r.view.distance<=CAMERA_BOUNDS.maxDistance);
});

test('one-finger shop mode emits drag deltas, camera stays fixed, two fingers still orbit',()=>{
 const g=createCameraGestureSession(),v=initial();
 g.begin(pt(3,100,200),0);
 const a=g.move(pt(3,140,225),v,740,{oneFinger:'placement'});
 assert.equal(a.changed,false);assert.equal(a.view,v);
 assert.deepEqual(a.placementDelta,{dx:40,dy:25});
 const b=g.move(pt(3,147,230),v,740,{oneFinger:'placement'});
 assert.deepEqual(b.placementDelta,{dx:7,dy:5});
 g.begin(pt(4,240,190),65);
 const orb=g.move(pt(4,260,210),v,740,{oneFinger:'placement'});
 assert.equal(orb.changed,true);assert.equal(orb.placementDelta,undefined);
 assert.notEqual(orb.view.yaw,v.yaw);
 g.end(pt(4,260,210),140);
 const rest=g.move(pt(3,180,260),orb.view,740,{oneFinger:'placement'});
 assert.equal(rest.changed,false);assert.equal(rest.placementDelta,undefined);
});

test('camera tap duration and travel boundaries are exclusive, with independent sessions',()=>{
 for(const [elapsed,dx,expected] of [
  [TAP_MAX_MS-1,0,true],[TAP_MAX_MS,0,false],
  [100,TAP_SLOP_PX-1,true],[100,TAP_SLOP_PX,false],
  [TAP_MAX_MS-1,TAP_SLOP_PX-1,true],[TAP_MAX_MS,TAP_SLOP_PX-1,false]
 ]){
  const g=createCameraGestureSession();
  assert.equal(g.begin(pt(1,100,100),500),true);
  assert.deepEqual(g.end(pt(1,100+dx,100),500+elapsed),expected?{x:100+dx,y:100}:null);
  assert.equal(g.count(),0);
 }
});
test('camera rejects nonmonotonic and nonfinite release time without poisoning the next tap',()=>{
 const g=createCameraGestureSession();
 for(const time of [499,NaN,Infinity]){
  assert.equal(g.begin(pt(1,100,100),500),true);
  assert.equal(g.end(pt(1,100,100),time),null);
  assert.equal(g.count(),0);
 }
 assert.equal(g.begin(pt(1,100,100),600),true);
 assert.deepEqual(g.end(pt(1,100,100),650),{x:100,y:100});
});
