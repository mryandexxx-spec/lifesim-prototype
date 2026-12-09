/** Run declared changed mixed cases on the already assembled production site. */
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {WARDROBE_CASES} from './cas-studio-wardrobe-cases.mjs';
import {candidatePlan,candidateLanes} from '../scripts/ci-studio-candidate.mjs';
const engine=process.argv[2]??'webkit';
assert.equal(engine,'webkit','the bounded wardrobe candidate uses the existing mobile WebKit lane');
assert.equal(process.argv.length,3,'no implicit selection or branch-dependent case filtering');
const dir='artifacts/cas-studio-host';mkdirSync(dir,{recursive:true});
const rows=[],started=Date.now(),base=process.env.CI_BASE_SHA??'';
const plan=candidatePlan(base);
const laneName=process.env.CAS_CANDIDATE_LANE;
const lane=laneName ? candidateLanes(plan.caseIds).find(v=>v.name===laneName) : null;
if(laneName)assert.ok(lane && lane.name!=='baseline' && lane.caseIds.length,'invalid or empty wardrobe lane: '+laneName);
const selected=lane?.caseIds??plan.caseIds;
try{
 console.log('STUDIO_WARDROBE_CASE_PLAN',JSON.stringify({base,...plan,laneName,selected}));
 for(const row of WARDROBE_CASES.filter(v=>selected.includes(v.id))){
  const before=Date.now();
  console.log('STUDIO_WARDROBE_CASE_BEGIN',JSON.stringify({id:row.id,upper:row.upper,lower:row.lower}));
  const r=spawnSync(process.execPath,['tests/cas-studio-production-browser.mjs',engine,'--wardrobe-case='+row.id],{stdio:'inherit',env:process.env,timeout:9*60*1000});
  rows.push({id:row.id,upper:row.upper,lower:row.lower,elapsedMs:Date.now()-before,status:r.status,signal:r.signal,error:r.error?String(r.error):null});
  assert.equal(r.error,undefined,'wardrobe child process error');
  assert.equal(r.status,0,'wardrobe case failed: '+row.id);
 }
 assert.deepEqual(rows.map(row=>row.id),selected);
 console.log(plan.required?(lane?'STUDIO_WARDROBE_LANE_PASS':'STUDIO_WARDROBE_DECLARED_CASES_PASS'):'STUDIO_WARDROBE_CASES_NOT_AFFECTED',JSON.stringify({engine,cases:rows.map(r=>r.id),reason:plan.reason}));
}finally{
 writeFileSync(dir+'/report-wardrobe-cases-'+engine+(lane?'-'+lane.name:'')+'.json',JSON.stringify({schema:1,engine,base,knownBase:plan.knownBase,baseReadError:plan.baseReadError,plan,laneName,selected,elapsedMs:Date.now()-started,success:rows.length===selected.length&&rows.every(r=>r.status===0&&!r.error),results:rows},null,2));
}
