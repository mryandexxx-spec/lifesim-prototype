import test from 'node:test';
import assert from 'node:assert/strict';
import {lp03BrowserPlan} from '../scripts/lp03-browser-plan.mjs';
const file=id=>'tests/lp-03-'+id+'-browser.mjs';
test('LP03 browser selection preserves affected probes and does not choose newest by existence',()=>{
 assert.deepEqual(lp03BrowserPlan([file('c1')]),[file('c1')]);
 assert.deepEqual(lp03BrowserPlan([file('c3'),file('c1')]),[file('c1'),file('c3')]);
 assert.deepEqual(lp03BrowserPlan(['src/painting.js']),[file('d3'),file('c4')]);
 assert.deepEqual(lp03BrowserPlan(['src/reading-journey.js']),[file('d3'),file('b3'),file('c3')]);
 assert.deepEqual(lp03BrowserPlan(['src/household.js']),['d3','b3','c1','c2','c3','c4'].map(file));
 assert.deepEqual(lp03BrowserPlan(['src/household.js'],p=>p!==file('d3')),['b3','c1','c2','c3','c4'].map(file));
 assert.deepEqual(lp03BrowserPlan(['tests/lp-03-d2-fixture.mjs']),[file('d3')]);
 assert.deepEqual(lp03BrowserPlan(['docs/README.md']),[]);
});
