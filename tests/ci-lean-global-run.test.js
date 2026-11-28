import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validatePlan,IMPACT_FLAGS} from '../scripts/ci-lean-global-run.mjs';
import {globalPlan} from '../scripts/ci-lean-global.mjs';
import {planChanges} from '../scripts/ci-target.mjs';
const root=new URL('../',import.meta.url);
function candidate(){
 const path='tests/camera-gestures.test.js';
 const base=planChanges([path]);base.parcel_editor=false;base.fixture_motion=false;
 return globalPlan({phase:'iteration',draft:true,sameRepo:true,verified:true,changes:[{path,status:'modified'}],basePaths:[path],availableTests:base.tests,baseline:base});
}
test('D5b3 runner outputs exact existing workflow flag set and milestone false only for iteration',()=>{
 const workflow=readFileSync(new URL('.github/workflows/ci-targeted.yml',root),'utf8');
 const keys=[...workflow.matchAll(/^\s{6}(\w+): \$\{\{ steps\.impact\.outputs\.\1 \}\}$/gm)].map(x=>x[1]).filter(x=>x!=='milestone_gate');
 assert.deepEqual([...IMPACT_FLAGS].sort(),keys.sort());
 const p=candidate();p.flags.cas_soak=true;p.flags.career_shifts=true;
 const lines=validatePlan(p);assert.ok(lines.includes('cas_soak=true\n'));assert.ok(lines.includes('career_shifts=true\n'));
 assert.ok(lines.includes('browser=true\n'));assert.ok(lines.includes('release_gate=false\n'));assert.ok(lines.includes('milestone_gate=false\n'));
 assert.equal(lines.trim().split('\n').length,IMPACT_FLAGS.length+1);
});
test('D5b3 runner refuses missing/unknown flags, shell paths, empty plans, release claims',()=>{
 for(const mutate of [p=>delete p.flags.cas_soak,p=>p.flags.unknown=true,p=>p.flags.release_gate=true,p=>p.flags.browser=false,p=>p.tests=[],p=>p.tests=['--test'],p=>p.changed=['../outside.js'],p=>p.releaseEvidence=true,p=>p.mode='milestone']){
  const p=candidate();mutate(p);assert.throws(()=>validatePlan(p));
 }
});
test('D5b3 workflow uses base modules, additive gate and leaves explicit legacy exception isolated',()=>{
 const workflow=readFileSync(new URL('.github/workflows/ci-targeted.yml',root),'utf8');
 for(const file of ['ci-lean-global-route.mjs','ci-lean-global.mjs','ci-lean-global-run.mjs','ci-target.mjs'])assert.ok(workflow.includes('$CI_BASE_SHA:scripts/'+file));
 assert.ok(workflow.includes("needs.targeted.outputs.milestone_gate == 'true'"));
 assert.ok(workflow.includes('mode=iteration-global'));assert.ok(workflow.includes('node "$LEAN_PLAN_DIR/ci-lean-global-run.mjs"'));
});
