import assert from 'node:assert/strict';
import test from 'node:test';
import {candidateLanes} from '../scripts/ci-studio-candidate.mjs';
import {WARDROBE_CASES} from './cas-studio-wardrobe-cases.mjs';

test('baseline and bounded production shards cover each selected wardrobe case exactly once', () => {
  for (const ids of [[], ['one'], WARDROBE_CASES.map(v => v.id), Array.from({length: 55}, (_, i) => 'future-' + i)]) {
    const [baseline, ...shards] = candidateLanes(ids);
    assert.deepEqual(baseline, {name: 'baseline', caseIds: []});
    assert.equal(new Set(shards.map(x => x.name)).size, shards.length);
    assert.ok(shards.length <= 4 && shards.every(x => x.caseIds.length > 0));
    assert.deepEqual(shards.flatMap(x => x.caseIds).sort(), [...ids].sort());
  }
});
