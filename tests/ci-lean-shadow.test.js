import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shadowPlan} from '../scripts/ci-lean-shadow.mjs';
const data=JSON.parse(readFileSync(new URL('./fixtures/ci-lean-r1.json',import.meta.url),'utf8'));
const run=files=>shadowPlan(files,{phase:'iteration',trustedDraft:true});
test('CI-LEAN shadow does not alter current milestone or Node/release gate',()=>{
 for(const item of data.snapshots){
  const p=run(item.files);
  assert.deepEqual(p.milestone,p.current);
  assert.deepEqual(p.iteration.tests,p.current.tests);
  assert.equal(p.iteration.release_gate,p.current.release_gate);
  assert.equal(p.iteration.browser,p.current.browser);
  for(const key of p.deferred){
    assert.equal(p.current[key],true);
    assert.equal(p.milestone[key],true);
    assert.equal(p.iteration[key],false);
  }
  console.log('CI-LEAN actual historical path replay',JSON.stringify({pr:item.pr,head:item.head,files:item.files.length,nodeFiles:p.current.tests.length,browser:p.current.browser,release:p.current.release_gate,deferred:p.deferred}));
 }
});
test('CI-LEAN explicit trusted draft only, safe default and infrastructure fallback',()=>{
 const files=['src/game.js','src/household.js','index.html'];
 const p=run(files);
 assert.ok(p.deferred.length>=4);
 assert.deepEqual(shadowPlan(files).iteration,p.current);
 assert.deepEqual(shadowPlan(files,{phase:'iteration'}).iteration,p.current);
 for(const f of ['.github/workflows/ci-targeted.yml','scripts/ci-target.mjs','sw.js','package.json']){
  const q=run([...files,f]);assert.deepEqual(q.iteration,q.current);
 }
 assert.throws(()=>shadowPlan(files,{phase:'unknown'}));
 console.log('CI-LEAN shared source candidate only',JSON.stringify({files,deferred:p.deferred,unchangedNode:p.current.tests.length,full:p.current.release_gate}));
});
test('CI-LEAN direct suite changes cannot be deferred',()=>{
 for(const [flag,file] of Object.entries({qsk_02:'src/loading-progress.js',cas_hud:'src/resident-hud.js',cas_soak:'src/resident-activity-runtime.js',fandom_r2b:'src/furniture-catalog.js',fandom_r2c:'src/sports-shared-watch.js'})){
   const p=run(['src/game.js',file]);
   assert.equal(p.current[flag],true,flag);
   assert.equal(p.iteration[flag],true,flag);
   assert.ok(!p.deferred.includes(flag),flag);
 }
});
test('CI-LEAN docs and independent source retain the original behavior',()=>{
 for(const files of [['README.md'],['src/kitchen.js'],['tests/lot-e5-browser-smoke.mjs']]){
   const p=run(files);assert.deepEqual(p.iteration,p.current);
 }
});
