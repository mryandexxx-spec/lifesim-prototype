import assert from 'node:assert/strict';
import {Session} from 'node:inspector';
import {readFileSync} from 'node:fs';
import {hash,ok} from './world-04-social-lineage-fixture.mjs';
const read=name=>readFileSync(new URL('./fixtures/world-04-native-social-'+name+'.json',import.meta.url),'utf8');
export async function observeDayStep(fn,r,save){
 const profiler=new Session();
 const send=(name,params={})=>new Promise((resolve,reject)=>profiler.post(name,params,(e,x)=>e?reject(e):resolve(x)));
 const row={observed:[]};r.windows.push(row);
 profiler.connect();
 try{
  await send('Profiler.enable');await send('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
  row.value=fn();row.coverage=await send('Profiler.takePreciseCoverage');await send('Profiler.stopPreciseCoverage');
  await send('Profiler.disable');save();
  const targets=JSON.parse(read('phase-targets')).rollover;
  const counts={advanceSportsWorld:1,settleHouseholdSportsTime:1,tickIndependentSoloHousehold:1,
   tickDetachedCompactOrdinarySocialDayRolloverAtClock:2,runDetachedCompactPhases:2};
  assert.deepEqual(targets.map(t=>t.name),Object.keys(counts));
  for(const t of targets){
   const url=new URL('../'+t.file,import.meta.url);
   assert.equal(hash(readFileSync(url,'utf8')),t.sourceSha256);
   const scripts=row.coverage.result.filter(s=>s.url===url.href);assert.equal(scripts.length,1);
   const entries=scripts[0].functions.filter(f=>f.functionName===t.name);assert.equal(entries.length,1,t.name);
   const entry=entries[0].ranges[0];row.observed.push({name:t.name,entry});save();
   assert.deepEqual(entry,{...t.entry,count:counts[t.name]});
  }
  return ok(row.value);
 }finally{profiler.disconnect();}
}
