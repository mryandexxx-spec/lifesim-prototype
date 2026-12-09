import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {graphicsMainAffected,graphicsMainPlan} from '../scripts/ci-gfx09-main.mjs';

test('ordinary renderer gate follows its owned runtime, settings, CAS and probes',()=>{
 for(const file of [
  'src/graphics-runtime.mjs','src/graphics-settings.mjs','src/graphics-settings.css','src/cas-portrait-capture.mjs',
  'src/cas-studio-host.mjs','src/cas-studio-preview.mjs','tests/graphics-runtime.test.js',
  'tests/graphics-settings.test.js','tests/gfx-09-main-integration.test.js',
  'tests/gfx-09-main-browser.mjs','scripts/ci-gfx09-main.mjs','tests/ci-gfx09-main.test.js'
 ])assert.equal(graphicsMainAffected([file]),true,file);
 assert.deepEqual(graphicsMainPlan(['./src/graphics-settings.mjs']),{required:true});
 assert.equal(graphicsMainAffected(['src\\graphics-runtime.mjs']),true);
});
test('unrelated hubs, art, lab-only work and documentation do not repeat main qualification',()=>{
 for(const file of [
  'src/game.js','index.html','styles.css','sw.js','README.md','docs/AI_WORKFLOW.md',
  '.github/workflows/ci-targeted.yml','src/kitchen.js','src/cas-wardrobe-catalog.mjs',
  'experiments/gfx-09/runtime.mjs','scripts/gfx-09-publish.py',
  'tests/gfx-09-publish-browser.mjs','tests/gfx-09-isolation-browser.mjs'
 ])assert.equal(graphicsMainAffected([file]),false,file);
 assert.equal(graphicsMainAffected([]),false);
});
test('main and lab probes use one exact Pages assembly and independent execution steps',()=>{
 const workflow=readFileSync('.github/workflows/ci-targeted.yml','utf8');
 assert.match(workflow,/gfx09_main: \$\{\{ steps\.gfx09_main_plan\.outputs\.required \}\}/);
 assert.match(workflow,/node scripts\/ci-gfx09-main\.mjs "\$CI_BASE_SHA"/);
 const job=workflow.slice(workflow.indexOf('\n  gfx-09-publish:'));
 assert.match(job,/needs\.targeted\.outputs\.gfx09_publish == 'true' \|\| needs\.targeted\.outputs\.gfx09_main == 'true'/);
 assert.equal(job.split('python3 scripts/cas-studio-pages-candidate.py').length,2,'one actual assembly in combined job');
 assert.match(job,/GFX09_BOUND_SHA: \$\{\{ github\.sha \}\}/);
 assert.match(job,/tests\/gfx-09-main-browser\.mjs/);
 assert.match(job,/always\(\).*steps\.gfx09_server\.outcome == 'success'.*outputs\.gfx09_main/);
 assert.match(job,/always\(\).*steps\.gfx09_server\.outcome == 'success'.*outputs\.gfx09_publish/);
 assert.match(workflow,/':\(exclude\)tests\/gfx-09-main-\*'/,'main-only probes do not activate the old lab wildcard');
});

