import assert from 'node:assert/strict';

// Missing engine counters are not zero. Nearest-rank percentiles, no interpolation.
export function summarize(values){
  const valid=values.filter(v=>typeof v==='number'&&Number.isFinite(v)).sort((a,b)=>a-b);
  const p=q=>valid.length?valid[Math.ceil(q*valid.length)-1]:null;
  return {count:valid.length,p50:p(.5),p95:p(.95),p99:p(.99),max:valid.at(-1)??null};
}
export function frameReport(timestamps){
  assert.ok(Array.isArray(timestamps)&&timestamps.length>=3,'at least three actual postrender timestamps');
  const gaps=timestamps.slice(1).map((t,i)=>t-timestamps[i]);
  assert.ok(gaps.every(v=>Number.isFinite(v)&&v>0),'strictly monotonic foreground render timestamps');
  const durationMs=timestamps.at(-1)-timestamps[0];
  return {frames:timestamps.length,intervals:gaps.length,durationMs,fps:(gaps.length*1000)/durationMs,
    gapMs:summarize(gaps),slowOver33ms:gaps.filter(v=>v>1000/30).length,
    slowOver50ms:gaps.filter(v=>v>50).length,slowOver100ms:gaps.filter(v=>v>100).length};
}
