import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {sampleWorldLighting} from '../src/day-night-cycle.js';
import {createCalendar} from '../src/calendar-core.js';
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

test('actual game binding follows the authoritative clock on only the world camera and ships in Pages',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 assert.match(source,/import \{createWorldColorProfile\} from '\.\/world-color-render\.js';/);
 assert.match(pages,/cp src\/world-color-render\.js site\/src\//);
 const start=source.indexOf("  const colorMode=new URLSearchParams(location.search).get('color');");
 const end=source.indexOf('  // GFX-02:',start);
 assert.ok(start>=0&&end>start,'actual world-camera binding present');
 const binding=source.slice(start,end);
 const initial=source.match(/  currentOutdoorDaylight=dayNightRenderer\.update\(game\.calendar,game\.minutes\);\n  worldColorProfile\.update\(currentOutdoorDaylight\.normalizedDaylight\);/);
 const tick=source.match(/    const daylight=dayNightRenderer\.update\(game\.calendar,game\.minutes\);\n    worldColorProfile\.update\(daylight\.normalizedDaylight\);/);
 assert.ok(initial&&tick,'initial and live authoritative daylight integration');
 for(const [search,enhancedWorldLighting,enabled,diagnostic] of [
  ['',true,true,false],['?color=qa',true,true,true],
  ['?color=legacy',true,false,false],['?color=qa&gfx=legacy',false,false,true]
 ]){
  const world=camera(),studio=camera(),portrait=camera(),calls=[];
  const game={minutes:720,calendar:createCalendar('2026-11-21')};
  const untouched=JSON.stringify({studio,portrait,calendar:game.calendar});
  const context=createContext({pc,camera:{camera:world},createWorldColorProfile,
   URLSearchParams,location:{search},enhancedWorldLighting,window:{},game,
   currentOutdoorDaylight:null,dayNightRenderer:{update(calendar,minutes){
    assert.equal(calendar,game.calendar);assert.equal(minutes,game.minutes);
    calls.push(minutes);return sampleWorldLighting(calendar,minutes);
   }}});
  runInContext(binding+'\n'+initial[0],context);
  assert.equal(world.toneMapping,enabled?pc.TONEMAP_NEUTRAL:pc.TONEMAP_LINEAR);
  assert.equal(typeof context.window.__LifeSimWorldColor,diagnostic?'function':'undefined');
  if(diagnostic)assert.equal(context.window.__LifeSimWorldColor().enabled,enabled);
  for(const minutes of [60,420,720,1080,1439]){
   game.minutes=minutes;const rootBefore=JSON.stringify(game);
   runInContext('{\n'+tick[0]+'\n}',context);
   const daylight=sampleWorldLighting(game.calendar,minutes).normalizedDaylight;
   assert.equal(world.camera.exposureScale,enabled?worldColorExposure(daylight):1);
   assert.equal(world.gammaCorrection,pc.GAMMA_SRGB);
   assert.equal(JSON.stringify(game),rootBefore,'render binding does not write game state');
  }
  assert.deepEqual(calls,[720,60,420,720,1080,1439]);
  assert.equal(JSON.stringify({studio,portrait,calendar:game.calendar}),untouched);
 }
});
