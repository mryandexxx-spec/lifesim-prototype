/** Run declared changed mixed cases on the already assembled production site. */
import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {WARDROBE_CASES,wardrobeCasePlan} from './cas-studio-wardrobe-cases.mjs';
const engine=process.argv[2]??'webkit';
assert.equal(engine,'webkit','the bounded wardrobe candidate uses the existing mobile WebKit lane');
assert.equal(process.argv.length,3,'no implicit selection or branch-dependent case filtering');
const dir='artifacts/cas-studio-host';mkdirSync(dir,{recursive:true});
const rows=[],started=Date.now(),base=process.env.CI_BASE_SHA??'';
let knownBase=false,changedPaths=[],baseReadError=null;
try{
 if(/^[0-9a-f]{40}$/.test(base)){
  execFileSync('git',['cat-file','-e',base+'^{commit}'],{stdio:['ignore','pipe','pipe']});
  changedPaths=execFileSync('git',['diff','--no-ext-diff','--name-only','-z',base,'HEAD','--'],{encoding:'utf8'}).split('\0').filter(Boolean);
  knownBase=true;
 }
}catch(error){baseReadError=String(error.message||error)}
const plan=wardrobeCasePlan(changedPaths,{knownBase});
try{
 console.log('STUDIO_WARDROBE_CASE_PLAN',JSON.stringify({base,knownBase,baseReadError,...plan}));
 for(const row of WARDROBE_CASES.filter(v=>plan.caseIds.includes(v.id))){
  const before=Date.now();
  console.log('STUDIO_WARDROBE_CASE_BEGIN',JSON.stringify({id:row.id,upper:row.upper,lower:row.lower}));
  const r=spawnSync(process.execPath,['tests/cas-studio-production-browser.mjs',engine,'--wardrobe-case='+row.id],{stdio:'inherit',env:process.env,timeout:9*60*1000});
  rows.push({id:row.id,upper:row.upper,lower:row.lower,elapsedMs:Date.now()-before,status:r.status,signal:r.signal,error:r.error?String(r.error):null});
  assert.equal(r.error,undefined,'wardrobe child process error');
  assert.equal(r.status,0,'wardrobe case failed: '+row.id);
 }
 assert.equal(rows.length,plan.caseIds.length);
 console.log(plan.required?'STUDIO_WARDROBE_DECLARED_CASES_PASS':'STUDIO_WARDROBE_CASES_NOT_AFFECTED',JSON.stringify({engine,cases:rows.map(r=>r.id),reason:plan.reason}));
}finally{
 writeFileSync(dir+'/report-wardrobe-cases-'+engine+'.json',JSON.stringify({schema:1,engine,base,knownBase,baseReadError,plan,elapsedMs:Date.now()-started,success:rows.length===plan.caseIds.length&&rows.every(r=>r.status===0&&!r.error),results:rows},null,2));
}
