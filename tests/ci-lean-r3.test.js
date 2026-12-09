import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {planChanges} from '../scripts/ci-target.mjs';
const wf=readFileSync(new URL('../.github/workflows/ci-targeted.yml',import.meta.url),'utf8');
const paths=['index.html','src/game.js','src/household.js','src/resident-activity-runtime.js','src/simulation.js','tests/cas-01-4-runtime.test.js','tests/gc-04-09-art-market-household.test.js','tests/h2b-music-dance.test.js','tests/hobbies-h1.test.js','tests/hobbies-h2.test.js','tests/hobbies-h5.test.js','tests/lp-03-b3-browser.mjs','tests/lp-03-b3-fixture.mjs','tests/lp-03-b3.test.js'];
test('R3 LP03 historical path replay on main: direct iteration is strictly narrower than milestone, retains authored and core checks',()=>{
 const old=planChanges(paths),quick=planChanges(paths,undefined,{iteration:true});
 console.log('R3 LP03 replay files: direct='+quick.tests.length+' milestone='+old.tests.length);
 assert.ok(quick.tests.length<old.tests.length);
 assert.ok(quick.scopedHubs.includes('src/household.js'));
 for(const p of paths.filter(p=>p.endsWith('.test.js')&&existsSync(new URL('../'+p,import.meta.url))))assert.ok(quick.tests.includes(p),p);
 for(const p of ['tests/browser-startup-graph.test.js','tests/simulation.test.js','tests/household.test.js','tests/cas-01-population-save.test.js','tests/hud-panel.test.js','tests/qsk-01-social-queue.test.js'])assert.ok(quick.tests.includes(p),p);
 assert.equal(quick.browser,true);
 for(const flag of ['qsk_02','cas_hud','cas_soak','fandom_r2b','fandom_r2c'])assert.equal(old[flag],true,flag);
});
test('R3 global direct routing works without branch-specific flags for other domains',()=>{
 for(const [p,s] of [['src/camera-gestures.js','tests/camera-gestures.test.js'],['src/trait-catalog.js','tests/trait-catalog.test.js'],['src/career-rank-schedules.js','tests/career-shifts-r1.test.js'],['src/animations.js','tests/animations.test.js']]){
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
 for(const [name,body] of Object.entries(jobs))if(!['pull_request','workflow_dispatch','targeted','mobile-webgl-smoke','full-release-regression','ls14-reputation','cas-studio-native','cas-studio-pages-candidate'].includes(name)&&body.includes('runs-on:'))assert.ok(body.includes("needs.targeted.outputs.domain_phase == 'true'"),name);
 // LS14 C4 has an explicit, path-scoped feature-branch qualification in
 // addition to milestones. Validate the equivalent gate at its actual owner.
 const ls14=jobs['ls14-reputation'];
 assert.ok(ls14,'LS14 browser gate missing');
 const ls14If=ls14.match(/^    if: (.+)$/m)?.[1];
 assert.equal(ls14If, "${{ needs.targeted.result == 'success' && needs.targeted.outputs.ls14_reputation == 'true' && github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository }}");
 assert.ok(jobs.targeted.includes('ls14_reputation: ${{ steps.ls14_plan.outputs.required }}'));
 const planner=jobs.targeted.slice(jobs.targeted.indexOf('      - name: Resolve affected LS14 reputation browser qualification'),jobs.targeted.indexOf('      - name: Resolve affected LS10 calendar browser qualification'));
 assert.ok(planner.includes('CI_DOMAIN_PHASE: ${{ steps.phase.outputs.domain_phase }}'));
 assert.ok(planner.includes('CI_BRANCH: ${{ github.head_ref }}'));
 assert.ok(planner.includes('CI_BASE_SHA: ${{ github.event.pull_request.base.sha }}'));
 assert.ok(planner.includes('required=false'));
 assert.ok(planner.includes('if test -f tests/ls-14-reputation-browser.mjs; then'));
 assert.ok(planner.includes('if [ "$CI_BRANCH" = feat/ls-14-reputation ] || [ "$CI_DOMAIN_PHASE" = true ]; then'));
 assert.ok(planner.includes('! git diff --quiet "$CI_BASE_SHA" HEAD -- src/reputation.js tests/ls-14-reputation-browser.mjs; then required=true; fi'));
 assert.ok(planner.includes('echo "required=$required" >> "$GITHUB_OUTPUT"'));
 // Native studio has its own affected-path gate, not a branch-name exemption.
 if(jobs['cas-studio-native']){
  const native=jobs['cas-studio-native'];
  assert.equal(native.match(/^    if: (.+)$/m)?.[1], "${{ needs.targeted.result == 'success' && needs.targeted.outputs.cas_studio_native == 'true' && github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository }}");
  assert.ok(jobs.targeted.includes('cas_studio_native: ${{ steps.cas_studio_plan.outputs.required }}'));
  const scope=jobs.targeted.slice(jobs.targeted.indexOf('      - name: Resolve affected native CAS Studio qualification'),jobs.targeted.indexOf('      - name: Resolve affected CAS world qualification'));
  assert.ok(scope.includes('CI_BASE_SHA: ${{ github.event.pull_request.base.sha }}')&&scope.includes('CI_DOMAIN_PHASE: ${{ steps.phase.outputs.domain_phase }}'));
  assert.ok(scope.includes('required=false')&&scope.includes('test -f tests/cas-studio-host-browser.mjs'));
  assert.ok(scope.includes('! git cat-file -e "$CI_BASE_SHA^{commit}"')&&scope.includes('required=true'));
  for(const p of ['src/cas-studio-*.mjs','tests/cas-studio-*.mjs','src/cas-create-ui.js','scripts/patch-playcanvas-skin.mjs','scripts/stage-cas-runtime.py'])assert.ok(scope.includes(p),p);
  assert.ok(scope.includes('elif [ "$CI_DOMAIN_PHASE" = true ] && ! git diff --quiet "$CI_BASE_SHA" HEAD -- src/game.js index.html'));
  assert.ok(scope.includes('echo "required=$required" >> "$GITHUB_OUTPUT"'));
  assert.ok(!native.includes('github.head_ref'));
  const pages=jobs['cas-studio-pages-candidate'];assert.ok(pages);
  assert.equal(pages.match(/^    if: (.+)$/m)?.[1], "${{ needs.targeted.result == 'success' && (needs.targeted.outputs.cas_studio_native == 'true' || needs.targeted.outputs.c_probe == 'true') && github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository }}");
  assert.ok(jobs.targeted.includes('c_probe: ${{ steps.c_corpus.outputs.probe }}'));
  assert.ok(pages.includes('C_PROBE: ${{ needs.targeted.outputs.c_probe }}')&&pages.includes('timeout 240s node tests/world-02-c-browser.mjs'));
  assert.ok(pages.includes('python3 scripts/cas-studio-pages-candidate.py')&&pages.includes('contents: read')&&!pages.includes('deploy-pages')&&!pages.includes('npm test'));
 }
 assert.ok(!wf.includes('feat/lp-03-preferences'));
});
test('R3 milestone request is fresh and generic; full approval remains separate',()=>{
 const phase=wf.match(/DOMAIN_PHASE: ([^\n]+)/)[1];
 assert.ok(phase.includes('!github.event.pull_request.draft'));
 assert.ok(phase.includes("github.event.action == 'labeled' && github.event.label.name == 'ci:domain-qa'"));
 assert.ok(!phase.includes('head_ref')&&!phase.includes('ci:full-regression'));
 assert.ok(wf.includes("CI_R3_ITERATION: ${{ steps.phase.outputs.mode == 'iteration' }}")); // legacy timing signal; R4 selection is independent
});

test('R3 shared hub narrowing requires a changed directly referencing feature suite, never merely a branch or label',t=>{
 const root=mkdtempSync(join(tmpdir(),'r3-hub-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 mkdirSync(join(root,'src'));mkdirSync(join(root,'tests'));
 const put=(p,s)=>writeFileSync(join(root,p),s);
 put('src/household.js','export const x=1;');
 put('src/other.js','export const y=2;');
 put('tests/feature.test.js',"import {x} from '../src/household.js';");
 put('tests/unrelated-consumer.test.js',"import {x} from '../src/household.js';");
 put('tests/other.test.js',"import {y} from '../src/other.js';");
 const hub='src/household.js';
 const a=planChanges([hub,'tests/feature.test.js'],root,{iteration:true});
 assert.deepEqual(a.scopedHubs,[hub]);assert.ok(a.tests.includes('tests/feature.test.js'));
 assert.ok(!a.tests.includes('tests/unrelated-consumer.test.js'));
 for(const changes of [[hub],[hub,'tests/other.test.js']]){
  const b=planChanges(changes,root,{iteration:true});assert.deepEqual(b.scopedHubs,[]);assert.ok(b.tests.includes('tests/unrelated-consumer.test.js'));
 }
 const c=planChanges([hub,'tests/feature.test.js'],root);assert.ok(c.tests.includes('tests/unrelated-consumer.test.js'));
});
