// Diagnostic-only mutation controls. Run against disposable checkout;
// always restore exact bytes; no mutated source or failure is published.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const feature=['tests/gc-04-09-art-market-household.test.js','tests/h2b-music-dance.test.js','tests/hobbies-h1.test.js','tests/hobbies-h2.test.js','tests/hobbies-h5.test.js','tests/lp-03-b3.test.js'];
const report=[];
function run(args){const r=spawnSync(process.execPath,args,{encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024});assert.ifError(r.error);assert.equal(r.signal,null);return {status:r.status,log:r.stdout+'\n'+r.stderr};}
function mutate(file,old,replacement,fn){
 const source=readFileSync(file,'utf8');
 assert.equal(source.split(old).length,2,'unique mutation seam '+file);
 try{writeFileSync(file,source.replace(old,replacement));fn();}
 finally{writeFileSync(file,source);}
 assert.equal(readFileSync(file,'utf8'),source,'restored '+file);
}
function reject(name,result,pattern){
 assert.equal(result.status,1,name+' must fail with exit 1');
 assert.match(result.log,pattern,name+' expected causal assertion');
 report.push({name,detected:true});
 console.log('CI_LEAN_C2 detected',name);
}
mutate('src/household.js',"export function residentHobbyOpportunity(root,id='alex'){","export function residentHobbyOpportunity(root,id='alex'){ return null;",()=>{
 reject('LP03 hobby selection disabled',run(['--test',...feature]),/not ok \d+ - LP-03B3 heldout/);
});
mutate('src/household.js','  setAutonomyEnabled(root,enabled);','  setAutonomyEnabled(root,true);',()=>{
 const quick=run(['--test',...feature]);
 // This fault is intentionally outside LP03 coverage. It must still be
 // caught by the existing unabridged milestone suite.
 const milestone=run(['--test','tests/household.test.js']);
 reject('household autoplay milestone control',milestone,/not ok \d+ - global autoplay off cancels both automatic actions/);
 report.push({name:'autoplay quick lane',detected:quick.status!==0});
 console.log('CI_LEAN_C2 autoplay quick status',quick.status);
});
mutate('src/game.js',"$('loading').hidden=true;","$('loading').hidden=true; queueMicrotask(()=>{throw new Error('CI_LEAN_INJECTED_PAGE_ERROR')});",()=>{
 reject('runtime page error during boot',run(['tests/ci-lean-pilot-only.mjs']),/CI_LEAN_INJECTED_PAGE_ERROR/);
});
const restored=run(['--test',...feature]);assert.equal(restored.status,0,restored.log);
console.log('CI_LEAN_C2 restored feature tests pass');
mkdirSync('artifacts/ci-lean-faults',{recursive:true});
writeFileSync('artifacts/ci-lean-faults/report.json',JSON.stringify(report,null,2)+'\n');
console.log('CI_LEAN_C2 fault report',JSON.stringify(report));
