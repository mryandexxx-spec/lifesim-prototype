import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planAffectedChanges} from '../scripts/ci-target.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('GC07 keeps all four native UI cases and two isolated matched resident pairs',()=>{
 const workflow=read('.github/workflows/ci-targeted.yml');
 const job=workflow.split('  gc-07-life-aspirations:\n')[1].split('\n  gc-06-recurring-tasks:')[0];
 const scopes=job.match(/scope: \[([^\]]+)\]/)[1].split(', ');
 assert.deepEqual(scopes,['ui-chromium-390','ui-chromium-320','ui-webkit-390','ui-webkit-320','lp06-alex','lp06-resident_3']);
 assert.ok(job.includes('fail-fast: false'));
 assert.ok(job.includes('timeout-minutes: 8'));
 assert.ok(job.includes('node tests/gc-07-life-aspirations-browser.mjs'));
 assert.ok(job.includes('node tests/lp-06-motives-browser.mjs'));
 assert.ok(job.includes('GC07_LANE_PASS'));
 assert.ok(job.includes('gc-07-life-aspirations-'+'$'+'{{ matrix.scope }}'));
 const ui=read('tests/gc-07-life-aspirations-browser.mjs');
 const motives=read('tests/lp-06-motives-browser.mjs');
 assert.ok(ui.includes('GC07 exact selected case coverage'));
 assert.ok(ui.includes("if(scope==='all')await import('./lp-06-motives-browser.mjs')"));
 assert.ok(motives.includes('LP06 exact matched arm coverage'));
 assert.ok(motives.includes('for(const motivated of [false,true])'));
 assert.ok(motives.includes('const s=structuredClone(seed),goal='));
 assert.ok(motives.includes('a.action.automatic,true'));
 assert.ok(motives.includes('actual native skill gain'));
 assert.ok(motives.includes('await page.reload'));
 assert.ok(motives.includes('invalid LP06 matched pair scope'));
});
test('direct motive browser edits retain the aspiration domain gate',()=>{
 for(const path of ['tests/lp-06-motives-browser.mjs','tests/gc-07-life-aspirations-browser.mjs','src/life-aspirations.js']){
  assert.ok(planAffectedChanges([path]).domains.includes('gc-07-life-aspirations'),path);
 }
 assert.ok(!planAffectedChanges(['src/kitchen.js']).domains.includes('gc-07-life-aspirations'));
});
