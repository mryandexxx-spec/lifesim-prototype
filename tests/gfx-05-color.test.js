import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldColorProfile,worldColorExposure} from '../src/world-color-render.js';
const pc={version:'2.24.1',TONEMAP_LINEAR:0,TONEMAP_NEUTRAL:5,GAMMA_SRGB:1};
const camera=()=>({toneMapping:0,gammaCorrection:1,camera:{exposureScale:1}});
test('day/night exposure remains bounded, continuous, monotone and repeatable',()=>{
 assert.equal(worldColorExposure(0),1.45);assert.equal(worldColorExposure(1),1);
 let previous=Infinity;
 for(let i=0;i<=1440;i++){
  const value=worldColorExposure(i/1440);
  assert.ok(value>=1&&value<=1.45&&value<=previous);
  if(Number.isFinite(previous))assert.ok(previous-value<.001);
  assert.equal(value,worldColorExposure(i/1440));previous=value;
 }
 for(const v of [NaN,Infinity,-.001,1.001,undefined,'0'])
  assert.throws(()=>worldColorExposure(v),RangeError);
});
test('world camera changes without changing shared scene, another camera, gamma or geometry',()=>{
 const world=camera(),studio=camera(),portrait=camera();
 const scene={exposure:1,physicalUnits:false,ambient:[.38,.41,.49]};
 const untouched=JSON.stringify({scene,studio,portrait});
 const profile=createWorldColorProfile({pc,camera:world});
 assert.equal(world.toneMapping,5);assert.equal(world.gammaCorrection,1);
 assert.equal(profile.update(0),1.45);assert.equal(world.camera.exposureScale,1.45);
 assert.equal(profile.update(1),1);assert.equal(world.camera.exposureScale,1);
 assert.equal(JSON.stringify({scene,studio,portrait}),untouched);
});
test('disabled and unqualified camera paths leave all inputs unchanged',()=>{
 for(const patch of [
  {enabled:false},{pc:{...pc,version:'3.0.0'}},
  {pc:{...pc,TONEMAP_NEUTRAL:undefined}},
  {camera:{toneMapping:4,gammaCorrection:1,camera:{exposureScale:1}}},
  {camera:{toneMapping:0,gammaCorrection:0,camera:{exposureScale:1}}},
  {camera:{toneMapping:0,gammaCorrection:1}},
  {camera:{toneMapping:0,gammaCorrection:1,camera:{exposureScale:NaN}}},
  {camera:{toneMapping:0,gammaCorrection:1,camera:{exposureScale:0}}}
 ]){
  const args={pc,camera:camera(),...patch},before=structuredClone(args);
  const profile=createWorldColorProfile(args);
  assert.equal(profile.status().enabled,false);assert.equal(profile.update(0),null);
  profile.destroy();assert.deepEqual(args,before);
 }
 assert.equal(createWorldColorProfile().status().enabled,false);
});
test('invalid daylight cannot poison a valid live camera',()=>{
 const world=camera(),profile=createWorldColorProfile({pc,camera:world});
 profile.update(.5);const before=structuredClone(world);
 assert.throws(()=>profile.update(NaN),RangeError);assert.deepEqual(world,before);
 assert.equal(profile.update(0),1.45);
});
test('restore is exact and idempotent and a released profile cannot keep writing',()=>{
 const world=camera();world.camera.exposureScale=1.2;
 const original=structuredClone(world),profile=createWorldColorProfile({pc,camera:world});
 assert.equal(profile.update(0),1.2*1.45);
 profile.destroy();profile.destroy();assert.deepEqual(world,original);
 assert.equal(profile.status().enabled,false);assert.equal(profile.update(1),null);
 assert.deepEqual(world,original);
});
test('cleanup preserves values installed by a later camera owner',()=>{
 const world=camera(),profile=createWorldColorProfile({pc,camera:world});
 profile.update(0);world.toneMapping=4;world.camera.exposureScale=2;
 profile.destroy();assert.equal(world.toneMapping,4);assert.equal(world.camera.exposureScale,2);
});
