import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planChanges} from '../scripts/ci-target.mjs';
const wf=readFileSync(new URL('../.github/workflows/ci-targeted.yml',import.meta.url),'utf8');
const paths=['index.html','src/game.js','src/household.js','src/resident-activity-runtime.js','src/simulation.js','tests/cas-01-4-runtime.test.js','tests/gc-04-09-art-market-household.test.js','tests/h2b-music-dance.test.js','tests/hobbies-h1.test.js','tests/hobbies-h2.test.js','tests/hobbies-h5.test.js','tests/lp-03-b3-browser.mjs','tests/lp-03-b3-fixture.mjs','tests/lp-03-b3.test.js'];
test('R3 real LP03 scope direct iteration is strictly narrower than milestone, retains authored and core checks',()=>{
 const old=planChanges(paths),quick=planChanges(paths,undefined,{iteration:true});
 console.log('R3 LP03 replay files: direct='+quick.tests.length+' milestone='+old.tests.length);
 assert.ok(quick.tests.length<old.tests.length);
 for(const p of paths.filter(p=>p.endsWith('.test.js')))assert.ok(quick.tests.includes(p),p);
 for(const p of ['tests/browser-startup-graph.test.js','tests/simulation.test.js','tests/household.test.js','tests/cas-01-population-save.test.js','tests/hud-panel.test.js','tests/qsk-01-social-queue.test.js'])assert.ok(quick.tests.includes(p),p);
 assert.equal(quick.browser,true);
 for(const flag of ['qsk_02','cas_hud','cas_soak','fandom_r2b','fandom_r2c'])assert.equal(old[flag],true,flag);
});
test('R3 global direct routing works without branch-specific flags for other domains',()=>{
 for(const [p,s] of [['src/camera-gestures.js','tests/camera-gestures.test.js'],['src/trait-catalog.js','tests/trait-catalog.test.js'],['src/career-rank-schedules.js','tests/career-rank-schedules.test.js'],['src/animations.js','tests/animations.test.js']]){
  const quick=planChanges([p],undefined,{iteration:true});assert.ok(quick.tests.includes(s),p);assert.equal(quick.browser,true);
 }
 assert.equal(planChanges(['README.md'],undefined,{iteration:true}).browser,false);
});
test('R3 smoke contains only one bounded browser scenario; all extended jobs share milestone gate',()=>{
 const jobs=Object.fromEntries([...wf.matchAll(/^  ([\w-]+):\n([\s\S]*?)(?=^  [\w-]+:\n|(?![\s\S]))/gm)].map(m=>[m[1],m[2]]));
 const quick=jobs['mobile-webgl-smoke'],deep=jobs['mobile-domain-qa'];
 assert.ok(quick.includes('timeout 60s node tests/ci-lean-browser-smoke.mjs'));
 assert.equal((quick.match(/node tests\//g)||[]).length,1);
 assert.ok(!quick.includes('lp-03')&&!quick.includes('cas-01.8'));
 assert.ok(deep.includes("needs.targeted.outputs.domain_phase == 'true'"));
 for(const name of ['lp-03-b3-browser.mjs','qsk-02-startup-faults-browser.mjs','cas-01-7-browser-smoke.mjs','cas-01-8-browser-smoke.mjs','fandom-r2-b-browser-smoke.mjs','fandom-r2-c-browser-smoke.mjs'])assert.ok(deep.includes(name),name);
 for(const [name,body] of Object.entries(jobs))if(!['pull_request','workflow_dispatch','targeted','mobile-webgl-smoke','full-release-regression'].includes(name)&&body.includes('runs-on:'))assert.ok(body.includes("needs.targeted.outputs.domain_phase == 'true'"),name);
 assert.ok(!wf.includes('feat/lp-03-preferences'));
});
test('R3 milestone request is fresh and generic; full approval remains separate',()=>{
 const phase=wf.match(/DOMAIN_PHASE: ([^\n]+)/)[1];
 assert.ok(phase.includes('!github.event.pull_request.draft'));
 assert.ok(phase.includes("github.event.action == 'labeled' && github.event.label.name == 'ci:domain-qa'"));
 assert.ok(!phase.includes('head_ref')&&!phase.includes('ci:full-regression'));
 assert.ok(wf.includes("CI_R3_ITERATION: ${{ steps.phase.outputs.mode == 'iteration' }}"));
});
