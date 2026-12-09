import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Exercise the actual boot-scope QA camera binding, not a copied implementation.
const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
const begin=source.indexOf("  if(furnitureVisualMode==='qa')window.__LifeSimFocusKnifeQA=");
const end=source.indexOf('  let tapCueTimeout=',begin);
assert.ok(begin>=0&&end>begin,'live knife QA camera binding missing');
const binding=source.slice(begin,end);
function boot(mode,receipt){
 const calls=[];
 const context={furnitureVisualMode:mode,window:{__PrepLiveContact:()=>receipt},cameraFocus:'resident',setView:view=>calls.push({...view})};
 vm.runInNewContext(binding,context);
 return {context,calls,focus:context.window.__LifeSimFocusKnifeQA};
}
test('KPROP camera: hook is restricted to explicit furniture QA',()=>{
 const {context,calls,focus}=boot('normal',{grip:{handleWorld:[1,2,3]}});
 assert.equal(focus,undefined);
 assert.equal(context.cameraFocus,'resident');
 assert.deepEqual(calls,[]);
});
test('KPROP camera: absent or nonfinite live grip does not move camera',()=>{
 for(const receipt of [undefined,{}, {grip:{}},{grip:{handleWorld:[1,NaN,3]}}]){
  const {context,calls,focus}=boot('qa',receipt);
  assert.equal(focus(45),false);
  assert.equal(context.cameraFocus,'resident');
  assert.deepEqual(calls,[]);
 }
});
test('KPROP camera: two close-up angles focus the actual held handle',()=>{
 const {context,calls,focus}=boot('qa',{grip:{handleWorld:[1.2,.95,-3.4]}});
 for(const yaw of [45,135])assert.equal(focus(yaw),true);
 assert.equal(context.cameraFocus,null);
 assert.deepEqual(calls,[45,135].map(yaw=>({centerX:1.2,centerY:.95,centerZ:-3.4,yaw,pitch:25,distance:.85})));
});
