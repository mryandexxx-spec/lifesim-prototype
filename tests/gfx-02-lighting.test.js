import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDayNightRenderer,createWorldShadowBudget,WORLD_SHADOW_MESH_BUDGET} from '../src/day-night-render.js';
import {sampleWorldLighting} from '../src/day-night-cycle.js';
import {createCalendar} from '../src/calendar-core.js';
class Color{
 constructor(...v){this.set(...v)}
 set(r=0,g=0,b=0){this.r=r;this.g=g;this.b=b;return this}
}
const calendar=createCalendar('2026-11-21');
const harness=(profile,shadowType=7)=>{
 const scene={},sun={light:{castShadows:false},setEulerAngles(...v){this.rotation=v}},
 fill={light:{castShadows:false}},camera={camera:{}};
 const r=createDayNightRenderer({scene,sun,fill,camera,Color,profile,shadowType});
 return {r,scene,sun,fill,camera};
};
const rgb=c=>[c.r,c.g,c.b];
test('legacy lighting preserves exact original snapshot, colors, intensities and no shadows',()=>{
 const h=harness('legacy');
 for(const minute of [60,420,720,1080,1439]){
  const expected=sampleWorldLighting(calendar,minute);
  assert.deepEqual(h.r.update(calendar,minute),expected);
  assert.deepEqual(rgb(h.scene.ambientLight),expected.ambientColor);
  assert.deepEqual(rgb(h.sun.light.color),expected.sunlightColor);
  assert.deepEqual(rgb(h.fill.light.color),expected.fillColor);
  assert.equal(h.sun.light.intensity,expected.sunlightIntensity);
  assert.equal(h.fill.light.intensity,expected.fillIntensity);
  assert.deepEqual(rgb(h.camera.camera.clearColor),expected.backdropColor);
  assert.equal(h.sun.light.castShadows,false);
 }
});
test('enhanced day and night change only render outputs, single sun shadow in near view',()=>{
 const h=harness('enhanced'),before=JSON.stringify(calendar);
 const day=h.r.update(calendar,720);
 assert.deepEqual(day,sampleWorldLighting(calendar,720));
 assert.ok(rgb(h.scene.ambientLight).every((v,i)=>v<day.ambientColor[i]));
 assert.ok(h.sun.light.intensity>day.sunlightIntensity);
 assert.equal(h.sun.light.castShadows,true);
 assert.equal(h.sun.light.shadowResolution,1024);assert.equal(h.sun.light.numCascades,1);
 assert.equal(h.sun.light.shadowDistance,32);assert.equal(h.fill.light.castShadows,false);
 const night=h.r.update(calendar,60);
 assert.deepEqual(night,sampleWorldLighting(calendar,60));
 assert.ok(rgb(h.scene.ambientLight).every((v,i)=>v>night.ambientColor[i]));
 assert.ok(h.fill.light.intensity>night.fillIntensity);assert.equal(h.sun.light.castShadows,false);
 assert.equal(JSON.stringify(calendar),before);
});
test('zoom hysteresis and memoization do not enable extra shadow maps',()=>{
 const h=harness('enhanced');
 h.r.update(calendar,720);
 h.r.setViewDistance(44);assert.equal(h.sun.light.castShadows,false);
 h.r.setViewDistance(28);assert.equal(h.sun.light.castShadows,false);
 h.r.setViewDistance(26);assert.equal(h.sun.light.castShadows,true);
 h.r.setViewDistance(29);assert.equal(h.sun.light.castShadows,true);
 h.r.setViewDistance(31);assert.equal(h.sun.light.castShadows,false);
 h.r.setViewDistance(16.9);assert.equal(h.sun.light.castShadows,true);
 h.r.update(calendar,720);assert.equal(h.r.getUpdateCount(),1);
 h.r.update(calendar,60);h.r.setViewDistance(44);h.r.setViewDistance(16.9);
 assert.equal(h.sun.light.castShadows,false);
});
test('unavailable shadow API keeps enhanced colors without requesting a shadow map',()=>{
 const h=harness('enhanced',null);h.r.update(calendar,720);
 assert.equal(h.sun.light.castShadows,false);assert.equal(h.r.lightingStatus().shadowAvailable,false);
});

test('live src/game.js wires only the world Sun profile and camera distance',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(source,/const worldLightingMode=new URLSearchParams\(location.search\)\.get\('gfx'\);/);
 assert.match(source,/const enhancedWorldLighting=worldLightingMode!=='legacy';/);
 assert.match(source,/const experimentalWorldShadows=worldLightingMode==='shadows';/);
 assert.match(source,/const worldShadowBudget=experimentalWorldShadows&&Number\.isInteger\(pc\.LAYERID_WORLD\)/);
 assert.match(source,/const dayNightRenderer=createDayNightRenderer\(\{scene:app\.scene,sun,fill,camera,Color:pc\.Color,\s*profile:enhancedWorldLighting\?'enhanced':'legacy',shadowType:experimentalWorldShadows\?pc\.SHADOW_PCF5_32F:null\}\);/);
 const start=source.indexOf('function cameraUpdate(){'),end=source.indexOf('function setView(next)',start);
 assert.ok(start>=0&&end>start);
 assert.match(source.slice(start,end),/dayNightRenderer\.setViewDistance\(view\.distance\);/);
 assert.match(source,/const daylight=dayNightRenderer\.update\(game\.calendar,game\.minutes\);/);
 const fill=source.slice(source.indexOf("const fill = new pc.Entity('Fill')"),source.indexOf("const camera = new pc.Entity('Camera')"));
 assert.match(fill,/castShadows:false/);
});

test('world mesh budget preserves primary casters, rejects details, and never modifies CAS layer',()=>{
 const make=(name,count,{parent=null,layer=0,cast=true,skin=false}={})=>({
  enabled:true,entity:{name,enabled:true,parent:parent?{name:parent,parent:null}:null},layers:[layer],
  castShadows:cast,meshInstances:Array.from({length:count},()=>({castShadow:cast,skinInstance:skin?{}:null}))
 });
 const floor=make('floor',1),planks=make('floor plank',10);
 const character=make('body',4,{parent:'CAS resident resident_3',skin:true});
 const sofa=make('mesh',3,{parent:'F1 furniture / home-sofa-1'});
 const wall=make('back wall',1),misc=make('mesh',8,{parent:'F1 furniture / home-lamp-1'});
 const excluded=make('glass',1,{parent:'F1 furniture / home-bed-1',cast:false});
 const studio=make('CAS studio',20,{layer:42,skin:true});
 const budget=createWorldShadowBudget(0,8),rows=[floor,planks,misc,studio,sofa,wall,character,excluded];
 assert.deepEqual(budget.apply(rows),{limit:8,selected:8,eligible:16});
 assert.ok(character.castShadows&&sofa.castShadows&&wall.castShadows&&studio.castShadows);
 assert.ok(!floor.castShadows&&!planks.castShadows&&!misc.castShadows&&!excluded.castShadows);
 character.enabled=false;
 assert.equal(budget.apply(rows).selected,4);
 character.enabled=true;
 assert.equal(budget.apply(rows).selected,8);
 assert.equal(WORLD_SHADOW_MESH_BUDGET,24);
});
test('world shadow budget may restore originally qualified components after selection changes',()=>{
 const make=name=>({enabled:true,entity:{name,enabled:true},layers:[0],castShadows:true,meshInstances:[{castShadow:true}]});
 const furniture=make('F1 furniture / home-sofa-1'),wall=make('back wall');
 const budget=createWorldShadowBudget(0,1);
 budget.apply([furniture,wall]);assert.equal(furniture.castShadows,false);
 wall.enabled=false;budget.apply([furniture,wall]);assert.equal(furniture.castShadows,true);
 wall.enabled=true;budget.apply([furniture,wall]);assert.equal(furniture.castShadows,false);
});
