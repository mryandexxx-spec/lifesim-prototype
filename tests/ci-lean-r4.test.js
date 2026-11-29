import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {planChanges,planAffectedChanges,classifyIndex} from '../scripts/ci-target.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const lp=['index.html','src/game.js','src/household.js','src/resident-activity-runtime.js','src/simulation.js','tests/cas-01-4-runtime.test.js','tests/gc-04-09-art-market-household.test.js','tests/h2b-music-dance.test.js','tests/hobbies-h1.test.js','tests/hobbies-h2.test.js','tests/hobbies-h5.test.js','tests/lp-03-b3-browser.mjs','tests/lp-03-b3-fixture.mjs','tests/lp-03-b3.test.js','tests/lp-03-c1-browser.mjs'];
test('R4 actual LP03 changed path replay: no startup, CAS soak/HUD or football fanout',()=>{
 const p=planAffectedChanges(lp,undefined,{indexImpact:'cache-only'});
 const old=planChanges(lp);console.log('R4 LP03 historical replay direct',p.tests.length,'vs old domain',old.tests.length,'domains',p.domains);
 assert.ok(p.tests.length<old.tests.length);
 for(const key of ['qsk_02','cas_hud','cas_soak','fandom_r2a','fandom_r2b','fandom_r2c','fixture_motion','parcel_editor'])assert.equal(p[key],false,key);
 assert.equal(p.lp03_browser,true);assert.equal(p.browser,true);assert.deepEqual(p.domains,['mobile']);
 for(const f of ['tests/household.test.js','tests/simulation.test.js','tests/browser-startup-graph.test.js','tests/qsk-01-social-queue.test.js',...lp.filter(f=>f.endsWith('.test.js')&&existsSync(new URL('../'+f,import.meta.url)))])assert.ok(p.tests.includes(f),f);
});
test('R4 cache-only imports are not startup fault injection; real bootstrap changes are',()=>{
 const a='<script type="importmap">{"./src/game.js":"./src/game.js?v=a"}</script><div>one</div>';
 assert.equal(classifyIndex(a,a.replace('v=a','v=b')),'cache-only');
 assert.equal(classifyIndex(a,a.replace('one','two')),'markup');
 assert.equal(classifyIndex(a,a.replace('game.js?v=a','other.js?v=a')),'module-wiring');
 assert.equal(classifyIndex(a,a+'<script type="module">boot()</script>'),'bootstrap');
 assert.equal(planAffectedChanges(['index.html'],undefined,{indexImpact:'module-wiring'}).qsk_02,false);
 assert.equal(classifyIndex(undefined,a),'unknown');
 assert.equal(planAffectedChanges(['index.html'],undefined,{indexImpact:'cache-only'}).qsk_02,false);
 assert.equal(planAffectedChanges(['index.html'],undefined,{indexImpact:'markup'}).cas_hud,false);
 assert.equal(planAffectedChanges(['index.html'],undefined,{indexImpact:'bootstrap'}).qsk_02,true);
});
test('R4 positive and cross-domain negative controls',()=>{
 for(const [file,flag] of [['src/loading-progress.js','qsk_02'],['src/resident-hud.js','cas_hud'],['src/resident-population.js','cas_soak'],['src/sports-identity.js','fandom_r2b'],['src/sports-shared-watch.js','fandom_r2c'],['src/grill-r1.js','grill_r1'],['src/fridge-ui.js','fridge_ux'],['src/phone-calls.js','phone_platform'],['src/camera-controls.js','micro_ux'],['src/career-rank-schedules.js','career_shifts']]){
  const p=planAffectedChanges([file]);assert.equal(p[flag],true,file);assert.ok(p.domains.includes('mobile'),file);
 }
 for(const file of ['src/career-phone-ui.js','src/furniture-catalog.js','src/furniture-products.js','src/furniture-editor.js','src/action-queue.js']){
  const p=planAffectedChanges([file]);assert.equal(p.fandom_r2b,false,file);assert.equal(p.fandom_r2c,false,file);
 }
 assert.equal(planAffectedChanges(['src/kitchen.js']).domains.includes('mobile'),false);
 assert.equal(planAffectedChanges(['README.md']).browser,false);
 const sleep=planAffectedChanges(['src/sleep-acceleration.js']);assert.ok(sleep.domains.includes('pf-15-speed'));assert.ok(!sleep.domains.includes('gc-03-real-speed'));
 const unknown=planAffectedChanges(['src/resident-activity-runtime.js']);assert.ok(unknown.scopeReview.includes('src/resident-activity-runtime.js'));
 const both=planAffectedChanges(['src/fridge-ui.js','src/sports-identity.js']);assert.ok(both.fridge_ux&&both.fandom_r2b);
 const heel=planAffectedChanges(['scripts/cas-c4c-heel-motion.mjs']);assert.ok(heel.domains.includes('cas_c4c')&&heel.domains.includes('cas_c3_prepare'));assert.ok(!heel.domains.includes('cas_c3_visual')&&!heel.domains.includes('cas_c4b'));
 const shared=planAffectedChanges(['scripts/cas-c3-shoes.mjs']);for(const key of ['cas_c3_visual','cas_c4b','cas_c4c'])assert.ok(shared.domains.includes(key),key);
});
test('R4 unresolved shared scope fails closed instead of silently launching broad QA',t=>{
 const root=mkdtempSync(join(tmpdir(),'r4-scope-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 mkdirSync(join(root,'src'));mkdirSync(join(root,'tests'));
 writeFileSync(join(root,'src/game.js'),'export const x=1;');
 writeFileSync(join(root,'tests/feature.test.js'),"import {x} from '../src/game.js';");
 assert.deepEqual(planAffectedChanges(['src/game.js'],root).scopeReview,['src/game.js']);
 assert.deepEqual(planAffectedChanges(['src/game.js','tests/feature.test.js'],root).scopeReview,[]);
});
test('R4 workflow selects extended browser only by named impact and Pages does not automatically run full',()=>{
 const w=read('.github/workflows/ci-targeted.yml'),p=read('.github/workflows/pages.yml'),py=read('scripts/ci-cd-r1-c-rehearsal.py');
 const job=w.split('  mobile-domain-qa:\n')[1].split('    timeout-minutes:')[0];
 assert.ok(job.includes("contains(fromJSON(needs.targeted.outputs.domain_plan || '[]'), 'mobile')"));assert.ok(!job.includes('outputs.browser'));
 assert.ok(!w.includes('contains(github.event.pull_request.title'));
 assert.ok(p.includes('node scripts/ci-target.mjs'));assert.ok(!/^\s+npm test\s*$/m.test(p));
 assert.ok(py.includes("cmd=cmd.replace('node scripts/ci-target.mjs','npm test')"));
 assert.ok(w.includes("github.event.label.name == 'ci:full-regression'"));
});

test('LP04 browser scope does not activate historical LP03 or CAS domain probes',()=>{
 for(const file of ['src/hobby-habits.js','tests/lp-04-habits-browser.mjs']){
  const p=planAffectedChanges([file]);assert.ok(p.domains.includes('lp04_habits')&&p.domains.includes('mobile'));
  assert.equal(p.lp03_browser,false);assert.equal(p.cas_soak,false);
 }
 assert.ok(!planAffectedChanges(['src/kitchen.js']).domains.includes('lp04_habits'));
 assert.ok(read('.github/workflows/ci-targeted.yml').includes('node tests/lp-04-habits-browser.mjs'));
});
