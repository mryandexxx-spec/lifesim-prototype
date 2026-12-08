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
 assert.deepEqual(planCasScopes(['tests/a5-seat-browser.py']),['seat']);
 assert.deepEqual(planCasScopes(['tests/a5-f3c-pool.test.js']),['overlays','final']);
 assert.deepEqual(planCasScopes(['tests/a5-f3b-utility.test.js']),['kitchen','care']);
 for(const p of ['src/a5-admission.mjs','tests/a5-seat-browser.py','tests/a5-f3b-utility.test.js','licenses/cas-a5/notice.txt'])
  assert.deepEqual(planCasScopes([p],{milestone:true}),CAS_SCOPES,p);
 for(const p of ['src/resident-activity-runtime.js','a5-preview/world-motion.mjs','tests/a5-world-seed.mjs','tests/a5-unknown.test.js','scripts/ci-cas-scope.mjs','scripts/patch-playcanvas-skin.mjs','.github/workflows/cas-a5-world.yml'])
  assert.deepEqual(planCasScopes([p]),CAS_SCOPES,p);
 for(const p of ['src/cas-wardrobe-catalog.mjs','scripts/stage-cas-wardrobe.py','scripts/stage-cas-wardrobe-batch-assets.py','tests/test_cas_wardrobe_items.py','tests/test_cas_wardrobe_transport.py','tests/cas-studio-wardrobe-transport.test.js','assets/cas-wardrobe-batch-v1/lock.json','assets/cas-wardrobe-template-v1/lock.json','assets/cas-wardrobe-template-v2/lock.json','assets/cas-wardrobe-template-v3/lock.json','assets/cas-wardrobe-template-v4/lock.json','assets/cas-wardrobe-template-v5/lock.json','scripts/cas-wardrobe-items.py','scripts/cas-wardrobe-compose.mjs','scripts/cas-wardrobe-qualification.mjs','scripts/cas-wardrobe-lower-qualification.mjs','scripts/cas-wardrobe-derive.py','scripts/cas-wardrobe-seat.mjs','scripts/cas-footwear-compose.mjs','assets/cas-footwear-v1/sneakers.glb'])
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
 for(const lane of CAS_SCOPES.filter(s=>s!=='seat')){
  assert.ok(browser.includes("if scope in ('all','"+lane+"'):"),lane);
  assert.ok(browser.includes("completed.append('"+lane+"')"),lane);
 }
 assert.ok(browser.includes('assert completed==expected'));
 assert.ok(browser.includes("snapshot=seed['admittedRoot']"));
 // The live recovery fixture now checks both original V1 and bound storage strings,
 // rather than comparing an obsolete decoded snapshot object.
 assert.ok(browser.includes("admitted_pair=admitted['pair']"));
 assert.ok(browser.includes("assert admitted_pair['source']==admission_source"));
 assert.ok(browser.includes("actual=await fault.evaluate(\"(key)=>({source:localStorage.getItem(key),bound:localStorage.getItem(key+'.population-v1')})\",seed['key'])"));
 assert.ok(browser.includes("assert actual==admitted_pair,'failed 3D startup must not write either storage string'"));
 assert.ok(browser.includes('assert moved_save[\'pair\'][\'source\']==admitted_pair[\'source\']'));
 assert.ok(read('tests/a5-world-seed.mjs').includes('admittedRoot:world'));
 assert.ok(w.includes('python -u game/tests/a5-seat-browser.py'));
});

test('world regression uses the same pinned derivative as Pages and a single versioned engine identity',()=>{
 const w=read('.github/workflows/cas-a5-world.yml'),html=read('index.html'),stage=read('scripts/stage-cas-runtime.py'),game=read('src/game.js');
 const alias='playcanvas.mjs?v=2.24.1-skin-93350c8b',digest='93350c8b02595872b6efc975185ceb4544e890122a2169b5f423fe51b9c80994';
 assert.ok(w.includes('node scripts/patch-playcanvas-skin.mjs vendor/playcanvas.mjs'));
 assert.ok(w.includes('game/site/vendor/playcanvas.mjs\' | sha256sum -c -')&&w.includes(digest));
 assert.ok(w.includes('GET /vendor/'+alias+' HTTP/')&&w.includes('CAS_WORLD_RELEASE_ENGINE_PASS'));
 const importmap=html.match(/<script type="importmap">\s*([\s\S]*?)<\/script>/);assert.ok(importmap,'actual importmap');
 assert.equal(JSON.parse(importmap[1]).imports.playcanvas,'./vendor/'+alias);
 assert.ok(stage.includes('../vendor/'+alias)&&stage.includes('2e-r13-skin1'));
 assert.ok(game.includes('world-g2-runtime-phase.mjs?mob=2e-recovery1-skin1'));
 assert.ok(read('src/cas-create-ui.js').includes('&rev=13'));
});


