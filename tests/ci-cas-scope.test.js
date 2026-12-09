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
 for(const p of ['src/resident-activity-runtime.js','a5-preview/world-motion.mjs','tests/a5-world-seed.mjs','tests/a5-unknown.test.js','scripts/ci-cas-scope.mjs','scripts/patch-playcanvas-skin.mjs','.github/workflows/cas-a5-world.yml'])
  assert.deepEqual(planCasScopes([p]),CAS_SCOPES,p);
 for(const p of ['src/cas-wardrobe-catalog.mjs','scripts/stage-cas-wardrobe.py','scripts/stage-cas-wardrobe-batch-assets.py','tests/test_cas_wardrobe_items.py','tests/test_cas_wardrobe_transport.py','tests/cas-studio-wardrobe-transport.test.js','assets/cas-wardrobe-batch-v1/lock.json','assets/cas-wardrobe-template-v1/lock.json','assets/cas-wardrobe-template-v2/lock.json','assets/cas-wardrobe-template-v3/lock.json','assets/cas-wardrobe-template-v4/lock.json','scripts/cas-wardrobe-items.py','scripts/cas-wardrobe-compose.mjs','scripts/cas-wardrobe-qualification.mjs','scripts/cas-wardrobe-lower-qualification.mjs','scripts/cas-wardrobe-derive.py','scripts/cas-wardrobe-seat.mjs','scripts/cas-footwear-compose.mjs','assets/cas-footwear-v1/sneakers.glb'])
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

test('copper cooking probes and exact assets select the existing kitchen lane',()=>{
 for(const p of [
  'tests/copper-cooking-browser.py','tests/copper-cooking-seed.mjs',
  'assets/props/copper-pot-a1-f8886e25.glb','assets/props/copper-spoon-a1-73510947.glb'
 ]){
  assert.deepEqual(planCasScopes([p]),['kitchen'],p);
  assert.deepEqual(planCasScopes([p],{milestone:true}),CAS_SCOPES,p);
 }
 assert.deepEqual(planCasScopes(['assets/props/chef-knife-a2-b7ca78a3.glb']),[]);
 assert.deepEqual(planCasScopes(['README.md']),[]);
});
test('six-case cooking evidence stays inside the bounded existing kitchen job',()=>{
 const w=read('.github/workflows/cas-a5-world.yml');
 assert.ok(w.includes('if [ "$SCOPE" = kitchen ]; then\n            (cd game && node tests/copper-cooking-seed.mjs ../seed.json ../seed-copper.json)'));
 const start=w.indexOf('      - name: Qualified cooker pose, grip and six bounded lifecycle cases\n');
 assert.ok(start>=0);
 const end=w.indexOf('      - uses: actions/upload-artifact@v4',start);
 assert.ok(end>start);
 const block=w.slice(start,end);
 assert.ok(block.includes("if: matrix.scope == 'kitchen'"));
 assert.ok(block.includes('timeout-minutes: 8'));
 assert.ok(block.includes('timeout --kill-after=15s 450s python -u game/tests/copper-cooking-browser.py'));
 assert.ok(block.includes('CAS_LANE_PASS kitchen'));
 assert.ok(w.includes('evidence/copper-*.json')&&w.includes('evidence/copper-*.png'));
 assert.ok(!w.includes('actions/download-artifact'));
});

test('measured modern cooker assets and QA stay in kitchen, preserving shared scope',()=>{
 for(const p of ['assets/furniture/meshy-room-v2/kitchen_stove.glb','assets/furniture/meshy-room-v2/thumbnails/stove.modern.b2-1234abcd.png','tests/modern-stove-contact-geometry.mjs','tests/modern-stove-contact.test.js','tests/modern-stove-thumbnail.py']){
  assert.deepEqual(planCasScopes([p]),['kitchen'],p);
  assert.deepEqual(planCasScopes([p],{milestone:true}),CAS_SCOPES,p);
  assert.deepEqual(planCasScopes([p,'src/game.js']),CAS_SCOPES,p);
 }
 const w=read('.github/workflows/cas-a5-world.yml');
 assert.ok(w.includes('cp game/tests/modern-stove-contact-geometry.mjs game/site/qa/'));
 assert.ok(w.includes('evidence/modern-*.json')&&w.includes('evidence/modern-*.png')&&w.includes('evidence/cooking-pose-summary.json'));
});

test('B2.3 stone and fitted prep QA stay bounded while shared and milestone retain eight CAS lanes',()=>{
 for(const p of [
  'assets/furniture/meshy-room-v3/prep.stone.q-a1-6d5ea218.glb',
  'assets/furniture/meshy-room-v3/prep.stone.q-a1-6d5ea218.NOTICE.txt',
  'assets/furniture/meshy-room-v3/thumbnails/prep.stone.q-a1-6d5ea218.png',
  'src/prep-board-visual.mjs','src/prep-worktop-profile.mjs','tests/prep-stone-contact.test.js',
  'tests/fitted-prep-routing.test.js','tests/prep-oak-b1-browser-setup.py',
  'tests/prep-worktop-browser.py','tests/prep-worktop-observer.mjs'
 ]){
  assert.deepEqual(planCasScopes([p]),['kitchen'],p);
  assert.deepEqual(planCasScopes([p],{milestone:true}),CAS_SCOPES,p);
  assert.deepEqual(planCasScopes([p,'src/game.js']),CAS_SCOPES,p);
  assert.deepEqual(planCasScopes([p,'src/a5-kitchen-motion.mjs']),CAS_SCOPES,p);
 }
 assert.deepEqual(planCasScopes(['src/a5-kitchen-motion.mjs']),CAS_SCOPES);
 for(const p of ['assets/furniture/meshy-room-v3/unrelated.glb','assets/furniture/meshy-room-v2/kitchen_sink_cabinet.glb'])
  assert.deepEqual(planCasScopes([p]),[],p);
});

test('B2.3 prep workflow has two exact isolated SKU shards and retains the 430-second bound',()=>{
 const w=read('.github/workflows/ci-targeted.yml');
 const start=w.indexOf('  prep-oak-webkit:\n'),end=w.indexOf('  chair-legacy-recovery:\n',start);
 assert.ok(start>=0&&end>start);
 const block=w.slice(start,end);
 assert.ok(block.includes("github.head_ref == 'feat/furniture-b2-3-prep-stone'"));
 assert.ok(block.includes("github.base_ref == 'fix/furniture-visual-ownership-b0'"));
 assert.ok(block.includes("needs.targeted.outputs.domain_phase == 'true'"));
 assert.ok(block.includes('fail-fast: false')&&block.includes('max-parallel: 2'));
 assert.ok(block.includes('["prep.oak","prep.stone"]')&&block.includes("|| '[\"prep.oak\"]'"));
 assert.ok(block.includes('PREP_WORKTOP_SKU: ${{ matrix.sku }}'));
 assert.ok(block.includes('ref: ${{ github.sha }}'));
 assert.ok(block.includes('timeout-minutes: 14')&&block.includes('timeout-minutes: 8'));
 assert.equal(block.split('python -u game/tests/prep-oak-b1-browser-setup.py').length-1,1);
 assert.equal(block.split('timeout --kill-after=15s 430s python -u game/tests/a5-world-browser.py webkit kitchen').length-1,1);
 assert.ok(block.includes('python -m py_compile game/tests/prep-oak-b1-browser-setup.py game/tests/prep-worktop-browser.py'));
 assert.ok(block.includes('node --check game/tests/prep-worktop-observer.mjs'));
 assert.ok(block.includes('node --check game/site/qa/prep-worktop-observer.mjs'));
 assert.ok(block.includes('name: prep-worktop-${{ matrix.sku }}-integrated'));
 assert.ok(block.includes('path: evidence/'));
 assert.ok(!read('.github/workflows/cas-a5-world.yml').includes('PREP_WORKTOP_SKU'));
});

test('farm capability and exact assets select kitchen while shared/milestone preserve all lanes',()=>{
 for(const p of ['src/wash-workspace.mjs','assets/furniture/meshy-room-v2/sink.farm.q-a1-72ded944.glb','assets/furniture/meshy-room-v2/sink.farm.q-a1-72ded944.NOTICE.txt','assets/furniture/meshy-room-v2/thumbnails/sink.farm.q-a1-72ded944.png','tests/wash-workspace.test.js','tests/sink-farm-contact.test.js','tests/wash-retail-browser.py']){
  assert.deepEqual(planCasScopes([p]),['kitchen'],p);
  assert.deepEqual(planCasScopes([p],{milestone:true}),CAS_SCOPES,p);
  assert.deepEqual(planCasScopes([p,'src/game.js']),CAS_SCOPES,p);
 }
});

test('B2.4 real farm release has a separate bounded exact-head wash gate and both prep shards',()=>{
 const w=read('.github/workflows/ci-targeted.yml');
 const block=w.slice(w.indexOf('  wash-farm-webkit:\n'),w.indexOf('  targeted:\n'));
 assert.ok(block.includes("github.head_ref == 'feat/furniture-b2-4-sink-farm'")&&block.includes("github.base_ref == 'fix/furniture-visual-ownership-b0'"));
 assert.ok(block.includes('tests/wash-retail-browser.py --prepare')&&block.includes('tests/sink-farm-contact.test.js'));
 assert.ok(block.includes('timeout --kill-after=15s 430s python -u game/tests/a5-world-browser.py webkit kitchen'));
 assert.ok(w.slice(w.indexOf('  prep-oak-webkit:'),w.indexOf('  chair-legacy-recovery:')).includes("github.head_ref == 'feat/furniture-b2-4-sink-farm'"));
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
