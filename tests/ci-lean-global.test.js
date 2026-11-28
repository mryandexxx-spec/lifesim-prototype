import test from 'node:test';
import assert from 'node:assert/strict';
import {globalPlan} from '../scripts/ci-lean-global.mjs';
import {planChanges} from '../scripts/ci-target.mjs';
import {readdirSync} from 'node:fs';
const basePaths=[...readdirSync(new URL('../src/',import.meta.url)).map(x=>'src/'+x),...readdirSync(new URL('../tests/',import.meta.url)).map(x=>'tests/'+x)];
const availableTests=basePaths.filter(p=>p.endsWith('.test.js'));
const candidate=(paths,patch={})=>globalPlan({phase:'iteration',draft:true,sameRepo:true,verified:true,changes:paths.map(path=>({path,status:'modified'})),basePaths,availableTests,baseline:planChanges(paths),...patch});
test('D5 generic direct test iteration uses original selection, no task id or branch',()=>{
 const p=candidate(['tests/camera-gestures.test.js']);assert.equal(p.mode,'iteration-global');assert.ok(p.tests.includes('tests/camera-gestures.test.js'));assert.equal(p.releaseEvidence,false);assert.equal(p.preserveDomainGates,true);
});
test('D5 profiles use real repository dependency planner and retain original suite floor',()=>{
 for(const [path,domain] of [['src/camera-gestures.js','interface'],['src/trait-catalog.js','personality'],['src/calendar-core.js','careers-economy'],['src/furniture-value.js','world-build'],['src/animations.js','character-3d']]){
  const original=planChanges([path]);const p=candidate([path]);
  // Explicitly fail closed when current planner requires release; never weaken it.
  assert.equal(original.release_gate,false,path+' must exercise positive routing');
  assert.equal(p.mode,'iteration-global',path);assert.ok(p.domains.includes(domain),path);assert.ok(original.tests.every(x=>p.tests.includes(x)),path);assert.equal(p.preserveDomainGates,true);for(const [flag,value] of Object.entries(original))if(value===true)assert.equal(p.flags[flag],true,flag);console.log('D5 positive',domain,path,p.tests.length);
 }
});
test('D5 union across domains and original flags remain authoritative',()=>{
 const paths=['src/camera-gestures.js','src/trait-catalog.js','tests/furniture-value.test.js'];const original=planChanges(paths);const p=candidate(paths);
 assert.equal(original.release_gate,false);assert.equal(p.mode,'iteration-global');assert.deepEqual(p.domains,['direct-tests','interface','personality']);assert.ok(original.tests.every(x=>p.tests.includes(x)));assert.equal(p.flags.browser,true);
});
test('D5 defaults and risk boundaries fail closed including unknown helpers, assets and infrastructure',()=>{
 for(const path of ['src/game.js','src/household.js','src/simulation.js','index.html','styles.css','sw.js','src/unknown.js','tests/unknown-helper.mjs','tests/ci-target.test.js','assets/example.glb','.github/workflows/ci-targeted.yml','package-lock.json'])assert.equal(candidate([path]).mode,'milestone',path);
 for(const patch of [{phase:'milestone'},{draft:false},{sameRepo:false},{verified:false},{changes:[]},{changes:[{path:'src/camera-gestures.js',status:'removed'}]},{changes:[{path:'src/camera-gestures.js',status:'added'}]},{availableTests:[]},{baseline:{tests:[],release_gate:false}}])assert.equal(candidate(['src/camera-gestures.js'],patch).mode,'milestone',JSON.stringify(patch));
});
