/** Real layout arithmetic; no DOM shim, GPU or storage. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {createStudioLayoutGate} from '../src/cas-studio-preview.mjs';
import {wardrobeCasePlan,WARDROBE_CASES} from './cas-studio-wardrobe-cases.mjs';
const rect=(left,top,width,height)=>({left,top,width,height});
const portrait=rect(0,0,390,844),landscape=rect(0,0,844,390);
const stageP=rect(0,60,390,396),stageL=rect(0,60,484,330);
function inside(r){assert.ok(r.every(Number.isFinite));assert.ok(r[0]>=0&&r[1]>=0&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1+1e-12&&r[1]+r[3]<=1+1e-12)}
test('portrait/landscape staggered CSS and canvas samples recover without closing the studio',()=>{
 const gate=createStudioLayoutGate();
 inside(gate.sample(stageP,portrait,0));
 assert.equal(gate.sample(stageL,portrait,16),null);
 assert.equal(gate.pending(),true);
 inside(gate.sample(stageL,landscape,32));
 assert.equal(gate.pending(),false);
 assert.equal(gate.sample(stageP,landscape,48),null);
 assert.equal(gate.pending(),true);
 inside(gate.sample(stageP,portrait,64));
 assert.equal(gate.pending(),false);
});
test('persistent or changing invalid layout fails within one bounded interval',()=>{
 const gate=createStudioLayoutGate();
 inside(gate.sample(stageL,landscape,0));
 assert.equal(gate.sample(stageP,landscape,10),null);
 assert.equal(gate.sample(rect(0,100,390,400),landscape,900),null);
 assert.equal(gate.sample(rect(0,0,0,0),landscape,1509),null);
 assert.throws(()=>gate.sample(stageP,landscape,1510),/outside game canvas after layout settle/);
});
test('zero-size transient samples recover, invalid numerics are fatal, rounding cannot escape the canvas',()=>{
 const gate=createStudioLayoutGate();
 assert.equal(gate.sample(rect(0,0,0,0),portrait,0),null);
 inside(gate.sample(stageP,portrait,16));
 assert.equal(gate.pending(),false);
 assert.throws(()=>gate.sample(rect(NaN,0,390,396),portrait,17),/Invalid studio layout geometry/);
 assert.throws(()=>gate.sample(rect(0,0,-1,396),portrait,18),/Invalid studio layout geometry/);
 assert.deepEqual(gate.sample(rect(-.1,-.1,390.2,844.2),portrait,19),[0,0,1,1]);
 assert.equal(gate.sample(stageL,portrait,20),null);
 inside(gate.sample(stageP,portrait,1000));
 assert.equal(gate.sample(stageP,landscape,1010),null,'valid geometry starts a fresh interval');
});
test('shared studio framing changes cannot silently skip affected wardrobe cases',()=>{
 for(const path of ['src/cas-studio-preview.mjs','src/cas-studio-host.mjs','tests/cas-studio-layout.test.js']){
  const plan=wardrobeCasePlan([path]);
  assert.equal(plan.required,true);
  assert.deepEqual(plan.caseIds,WARDROBE_CASES.map(v=>v.id));
 }
});
