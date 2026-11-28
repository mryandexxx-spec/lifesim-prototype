// Read actual immutable source/test trees for the R4 qualification only.
// Do not execute game code or tests from the archived PR trees.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {planChanges,planAffectedChanges,classifyIndex} from './ci-target.mjs';
const pins=[
 {name:'LP03 actual C1',base:'d6f2aea503226663d13456eb7ba90d0dd6cf8d46',head:'15e5359b3ed3c57b776d046d44ea0c913877737f',excluded:['qsk_02','cas_hud','cas_soak','fandom_r2a','fandom_r2b','fandom_r2c'],required:['lp03_browser'],scope:true},
 {name:'LP02 actual traits and care',base:'a03bc6d1f2de8a65ce04b6027c2c68a46fab2d1c',head:'5032e66b23e6ab5e1ad2a0fd4298e847fa5f911f',excluded:['fandom_r2a','fandom_r2b','fandom_r2c','lp03_browser'],required:['cas_hud','cas_soak']},
 {name:'CAS actual library integration',base:'a03bc6d1f2de8a65ce04b6027c2c68a46fab2d1c',head:'1663eb40deaa772cc2e0c9e937db517da40a47e9',excluded:['fandom_r2a','fandom_r2b','fandom_r2c','lp03_browser'],required:['cas_hud','cas_soak']}
];
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:64*1024*1024});
for(const p of pins){
 // Checkout fetch-depth:0 normally has these immutable commits already. A
 // missing snapshot must not turn a routing qualification into a silent pass.
 assert.equal(git('rev-parse',p.head).trim(),p.head);
 assert.equal(git('rev-parse',p.base).trim(),p.base);
 const root=mkdtempSync(join(tmpdir(),'r4-actual-'));
 try{
  const archive=execFileSync('git',['archive','--format=tar',p.head,'src','tests','scripts','index.html'],{maxBuffer:64*1024*1024});
  execFileSync('tar',['-xf','-','-C',root],{input:archive});
  const paths=git('diff','--name-only','-z',p.base,p.head).split('\0').filter(Boolean);
  const indexImpact=classifyIndex(git('show',p.base+':index.html'),readFileSync(join(root,'index.html'),'utf8'));
  const old=planChanges(paths,root),next=planAffectedChanges(paths,root,{indexImpact});
  for(const key of p.excluded)assert.equal(Boolean(next[key]),false,p.name+': '+key);
  for(const key of p.required)assert.equal(next[key],true,p.name+': '+key);
  if(p.scope){assert.equal(indexImpact,'cache-only');assert.deepEqual(next.scopeReview,[]);assert.deepEqual(next.domains,['mobile']);}
  assert.ok(next.tests.length<old.tests.length,p.name+' narrowed Node count');
  console.log('R4_REAL_REPLAY '+JSON.stringify({name:p.name,base:p.base,head:p.head,indexImpact,oldCount:old.tests.length,newCount:next.tests.length,scopeReview:next.scopeReview,domains:next.domains,flags:Object.fromEntries([...p.excluded,...p.required].map(k=>[k,next[k]]))}));
 }finally{rmSync(root,{recursive:true,force:true});}
}
