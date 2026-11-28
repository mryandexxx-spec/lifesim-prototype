import test from 'node:test';
import assert from 'node:assert/strict';
import {planLeanIteration} from '../scripts/ci-lean-iteration.mjs';
const current={tests:['tests/household.test.js','tests/hobbies-h1.test.js','tests/ci-target.test.js'],release_gate:true,browser:true};
const valid={phase:'iteration',trustedDraft:true,base:'base',head:'head2',previous:{verified:true,success:true,base:'base',head:'head1'},delta:{verified:true,ancestor:true,complete:true,from:'head1',to:'head2',files:['tests/hobbies-h1.test.js']},current};
test('CI-LEAN B1: direct test-only iteration never grants release evidence',()=>{
 const p=planLeanIteration(valid);
 assert.equal(p.mode,'test-iteration');assert.deepEqual(p.tests,['tests/hobbies-h1.test.js']);
 assert.equal(p.full,false);assert.equal(p.smoke,true);assert.equal(p.releaseEvidence,false);
 assert.equal(p.deep,'milestone');
});
test('CI-LEAN B1: changed base/head, incomplete history, prior failure or untrusted source fail closed',()=>{
 for(const patch of [{phase:'milestone'},{trustedDraft:false},{base:'changed'},{head:'changed'},{previous:null},{previous:{...valid.previous,success:false}},{previous:{...valid.previous,verified:false}},{delta:{...valid.delta,complete:false}},{delta:{...valid.delta,ancestor:false}},{delta:{...valid.delta,verified:false}},{delta:{...valid.delta,from:'other'}},{delta:{...valid.delta,files:[]}}]){
  const p=planLeanIteration({...valid,...patch});assert.equal(p.mode,'original',JSON.stringify(patch));assert.deepEqual(p.tests,current.tests);assert.equal(p.full,true);assert.equal(p.releaseEvidence,false);
 }
});
test('CI-LEAN B1: runtime, workflow, fixtures, browser tests and unknown tests do not use test-only lane',()=>{
 for(const file of ['src/game.js','src/household.js','.github/workflows/ci-targeted.yml','tests/lp-03-b3-fixture.mjs','tests/ci-browser-boot.mjs','tests/unknown.test.js','assets/example.glb']){
  const p=planLeanIteration({...valid,delta:{...valid.delta,files:[file]}});assert.equal(p.mode,'original',file);
 }
});
