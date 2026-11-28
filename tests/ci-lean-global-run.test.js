import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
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
test('R2 workflow uses reviewed base modules; full regression is a one-shot approval event',()=>{
 const workflow=readFileSync(new URL('.github/workflows/ci-targeted.yml',root),'utf8');
 for(const file of ['ci-lean-global-route.mjs','ci-lean-global.mjs','ci-lean-global-run.mjs','ci-target.mjs'])assert.ok(workflow.includes('$CI_BASE_SHA:scripts/'+file));
 const gate=workflow.match(/  full-release-regression:\n    needs: targeted\n    #[^\n]+\n    if: ([^\n]+)/)?.[1];
 const approved="github.event_name == 'pull_request' && github.event.action == 'labeled' && github.event.label.name == 'ci:full-regression' && github.event.pull_request.base.ref == 'main' && github.event.pull_request.base.repo.full_name == github.repository && github.event.pull_request.head.repo.full_name == github.repository";
 assert.equal(gate,approved+" && needs.targeted.result == 'success'");
 assert.ok(!/release_gate|milestone_gate|head_ref|ready_for_review|synchronize|contains\(/.test(gate));
 assert.equal(workflow.split("CI_FULL_REGRESSION_APPROVED: ${{ "+approved+" }}").length-1,2);
 assert.ok(workflow.includes('if [[ "$CI_FULL_REGRESSION_APPROVED" != true &&'));

 assert.ok(workflow.includes('mode=iteration-global'));assert.ok(workflow.includes('node "$LEAN_PLAN_DIR/ci-lean-global-run.mjs"'));
});


test('R2 iteration executor cannot disguise complete suite as a quick run',()=>{
 const p=candidate();
 p.tests=readdirSync(new URL('../tests/',import.meta.url)).filter(f=>f.endsWith('.test.js')).map(f=>'tests/'+f);
 assert.throws(()=>validatePlan(p),/complete suite is not an iteration/);
});
