import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {partitionFullCoverage} from '../scripts/ci-lean-dedup.mjs';
import {planChanges} from '../scripts/ci-target.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
test('CI-LEAN B3 partition never removes a test from the full required inventory',()=>{
 const snapshot=JSON.parse(readFileSync(new URL('./fixtures/ci-lean-r1.json',import.meta.url),'utf8'));
 for(const item of snapshot.snapshots){
  const plan=planChanges(item.files);
  const result=partitionFullCoverage(plan.tests,{root,fullRequired:plan.release_gate,pilot:true});
  assert.deepEqual([...result.raw,...result.deferred].sort(),plan.tests.slice().sort());
  assert.equal(new Set([...result.raw,...result.deferred]).size,plan.tests.length);
  for(const file of ['tests/ci-target.test.js','tests/cas-01-8-soak.test.js','tests/browser-startup-graph.test.js'])
   if(plan.tests.includes(file))assert.ok(result.raw.includes(file),file);
  console.log('CI-LEAN B3 dedup shadow',JSON.stringify({pr:item.pr,raw:result.raw.length,deferred:result.deferred.length,full:plan.release_gate}));
 }
});
test('CI-LEAN B3 direct and transitive raw-sensitive or unknown tests remain in targeted',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'ci-lean-dedup-'));
 try{
  mkdirSync(path.join(dir,'tests'));mkdirSync(path.join(dir,'src'));
  const put=(f,s)=>writeFileSync(path.join(dir,f),s);
  put('package.json',JSON.stringify({scripts:{test:'node --test tests/*.test.js'}}));
  put('src/pure.js','export const number=2;');
  put('src/risky.js',"import {readFileSync} from 'node:fs'; export const data=readFileSync('x');");
  put('tests/pure.test.js',"import test from 'node:test'; import {number} from '../src/pure.js'; test('x',()=>number);");
  put('tests/risky.test.js',"import {data} from '../src/risky.js';");
  put('tests/dynamic.test.js',"import('../src/pure.js');");
  put('tests/skip.test.js',"import test from 'node:test'; test.skip('x',()=>{});");
  put('tests/external.test.js',"import x from 'other';");
  put('src/reexport.js',"export {number} from './pure.js';");
  put('src/reexport-risky.js',"export * from './risky.js';");
  put('tests/reexport.test.js',"import {number} from '../src/reexport.js';");
  put('tests/reexport-risky.test.js',"import * as value from '../src/reexport-risky.js';");
  put('tests/side-effect.test.js',"import '../src/pure.js';");
  put('tests/multiline.test.js',"import test, {mock} from 'node:test';\nimport {\n number\n} from '../src/pure.js';");
  const files=['pure','risky','dynamic','skip','external','missing','reexport','reexport-risky','side-effect','multiline'].map(x=>'tests/'+x+'.test.js');
  const opts={root:dir,fullRequired:true,pilot:true};
  assert.deepEqual(partitionFullCoverage(files,opts).deferred,['tests/pure.test.js','tests/reexport.test.js','tests/side-effect.test.js','tests/multiline.test.js']);
  for(const patch of [{pilot:false},{fullRequired:false}])assert.deepEqual(partitionFullCoverage(files,{...opts,...patch}),{raw:files,deferred:[]});
  put('package.json','{"scripts":{"test":"echo no"}}');
  assert.deepEqual(partitionFullCoverage(files,opts),{raw:files,deferred:[]});
 }finally{rmSync(dir,{recursive:true,force:true});}
});
