import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,frameReport} from './gfx-01-metrics.mjs';

test('nearest rank and missing fields',()=>{
  assert.deepEqual(summarize([null,NaN,undefined]),{count:0,p50:null,p95:null,p99:null,max:null});
  assert.deepEqual(summarize([20,1,3,2,null]),{count:4,p50:2,p95:20,p99:20,max:20});
  assert.equal(summarize([0]).p50,0);
});
test('actual render intervals include stalls; no fabricated dropped-frame estimate',()=>{
  const r=frameReport([0,10,20,60,180]);
  assert.equal(r.intervals,4);assert.equal(r.durationMs,180);
  assert.equal(r.slowOver33ms,2);assert.equal(r.slowOver50ms,1);assert.equal(r.slowOver100ms,1);
  assert.equal(r.gapMs.p95,120);assert.equal(r.fps,4000/180);
});
test('reject duplicate, nonmonotone, nonfinite or insufficient observations',()=>{
  for(const rows of [[0,0,1],[5,4,8],[0,1,Infinity],[0,1]])assert.throws(()=>frameReport(rows));
});
