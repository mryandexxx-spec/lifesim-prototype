import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAS_SCOPES,planCasScopes} from '../scripts/ci-cas-scope.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('CAS affected lane planning is conservative and retains milestone coverage',()=>{
 assert.deepEqual(planCasScopes(['README.md']),[]);
 assert.deepEqual(planCasScopes(['src/camera-gestures.js']),[]);
 for(const p of ['src/a5-admission.mjs','src/character-library.js','src/resident-population.js','src/resident-registry.js'])
  assert.deepEqual(planCasScopes([p]),['admission'],p);
 assert.deepEqual(planCasScopes(['tests/a5-seat-browser.py']),['seat','chair']);
 assert.deepEqual(planCasScopes(['tests/a5-f3c-pool.test.js']),['overlays','final']);
 assert.deepEqual(planCasScopes(['tests/a5-f3b-utility.test.js']),['kitchen','care']);
 for(const p of ['src/a5-admission.mjs','tests/a5-seat-browser.py','tests/a5-f3b-utility.test.js','licenses/cas-a5/notice.txt'])
  assert.deepEqual(planCasScopes([p],{milestone:true}),CAS_SCOPES,p);
 for(const p of ['src/resident-activity-runtime.js','a5-preview/world-motion.mjs','tests/a5-world-seed.mjs','tests/a5-unknown.test.js','scripts/ci-cas-scope.mjs','.github/workflows/cas-a5-world.yml'])
  assert.deepEqual(planCasScopes([p]),CAS_SCOPES,p);
 assert.deepEqual(planCasScopes(['src/a5-admission.mjs','src/household.js']),CAS_SCOPES);
 assert.deepEqual(planCasScopes([],{knownBase:false}),CAS_SCOPES);
});
test('CAS world workflow keeps native tests, all browser lanes, pinned WebKit and bounded failures',()=>{
 const w=read('.github/workflows/cas-a5-world.yml'),target=read('.github/workflows/ci-targeted.yml'),browser=read('tests/a5-world-browser.py');
 assert.ok(w.includes('mcr.microsoft.com/playwright/python:v1.57.0-noble'));
 assert.ok(w.includes('playwright==1.57.0'));assert.ok(!w.includes('playwright install --with-deps'));
 assert.ok(w.includes('fail-fast: false'));
 assert.ok(w.includes(JSON.stringify(CAS_SCOPES)));
 assert.ok(w.includes('timeout --kill-after=15s 450s python -u'));
 assert.ok(w.includes('python -u game/scripts/stage-cas-runtime.py'));
 assert.ok(w.includes('node tests/a5-g2-marker-probe.mjs'));
 assert.ok(w.includes('node --test tests/cf04-g3-character-library.test.js tests/a5-appearance-library.test.js tests/a5-admission.test.js tests/a5-g2-reuse.test.js'));
 assert.ok(w.includes('name: cas-a5-world-webkit-${{ matrix.scope }}'));
 assert.ok(target.includes('git diff --name-only --no-renames -z "$CI_BASE_SHA" HEAD'));
 assert.ok(target.includes('scopes: ${{ needs.targeted.outputs.cas_world_scopes }}'));
 assert.ok(target.includes("needs.targeted.outputs.cas_world_qa == 'true'"));
 for(const lane of CAS_SCOPES.filter(s=>!['seat','chair'].includes(s))){
  assert.ok(browser.includes("if scope in ('all','"+lane+"'):"),lane);
  assert.ok(browser.includes("completed.append('"+lane+"')"),lane);
 }
 assert.ok(browser.includes('assert completed==expected'));
 assert.ok(browser.includes("snapshot=seed['admittedRoot']"));
 assert.ok(browser.includes('assert actual==snapshot'));
 assert.ok(read('tests/a5-world-seed.mjs').includes('admittedRoot:world'));
 assert.ok(w.includes('python -u game/tests/a5-seat-browser.py'));
});
