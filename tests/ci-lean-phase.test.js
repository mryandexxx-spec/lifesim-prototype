import test from 'node:test';
import assert from 'node:assert/strict';
import {phasePlan} from '../scripts/ci-lean-phase.mjs';
const valid={phase:'iteration',task:'LP-03B',branch:'feat/lp-03-preferences',draft:true,sameRepo:true,reviewedScope:true,baseVerified:true,workflowVerified:true,changes:[{path:'src/household.js',status:'modified'}]};
test('CI-LEAN C1 explicit reviewed draft phase schedules six feature suites and smoke, never a release',()=>{
 const p=phasePlan(valid);assert.equal(p.mode,'iteration');assert.equal(p.tests.length,6);assert.equal(p.smoke,true);assert.equal(p.full,'milestone');assert.equal(p.releaseEvidence,false);
});
test('CI-LEAN C1 default ready/milestone and stale, unknown, infra or unreviewed scope retain original gates',()=>{
 for(const patch of [{phase:'milestone'},{draft:false},{sameRepo:false},{reviewedScope:false},{baseVerified:false},{workflowVerified:false},{task:'other'},{branch:'other'},{changes:[]}, {changes:[{path:'.github/workflows/ci-targeted.yml',status:'modified'}]},{changes:[{path:'src/unknown.js',status:'modified'}]},{changes:[{path:'src/household.js',status:'removed'}]}]){
  const p=phasePlan({...valid,...patch});assert.equal(p.mode,'milestone',JSON.stringify(patch));assert.equal(p.original,true);assert.equal(p.releaseEvidence,false);
 }
});
