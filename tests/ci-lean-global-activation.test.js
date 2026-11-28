import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activationPlan} from '../scripts/ci-lean-global-activation.mjs';
const repository='mryandexxx-spec/lifesim-prototype';
function args(){
 const config=JSON.parse(readFileSync(new URL('../scripts/ci-lean-global-activation.json',import.meta.url),'utf8'));
 return {config,repository,eventName:'pull_request',event:{action:'synchronize',repository:{full_name:repository},
  pull_request:{draft:true,base:{ref:'main',repo:{full_name:repository}},head:{ref:'diagnostic/ci-lean-r1-global-live',repo:{full_name:repository}},labels:[{name:'ci:iteration'}]}}};
}
test('D5c2 reviewed pilot only activates the dedicated draft; global mode is explicit',()=>{
 const a=args();assert.equal(activationPlan(a).enabled,true);
 a.event.pull_request.head.ref='feat/unrelated';assert.equal(activationPlan(a).enabled,false);
 a.config={mode:'global'};assert.equal(activationPlan(a).enabled,true);
});
test('D5c2 missing or invalid config, ready, unlabel, fork, manual and other base fail closed',()=>{
 for(const mutate of [a=>a.config=null,a=>a.config={mode:'disabled'},a=>a.config={mode:'global',extra:true},a=>a.config={mode:'pilot',pilotBranch:'feat/unrelated'},a=>a.event.pull_request.draft=false,a=>a.event.action='ready_for_review',a=>a.event.pull_request.labels=[],a=>a.event.pull_request.head.repo.full_name='other/repo',a=>a.eventName='workflow_dispatch',a=>a.event.pull_request.base.ref='staging']){
  const a=args();mutate(a);assert.equal(activationPlan(a).enabled,false);
 }
});
test('D5c2 workflow reads guard and config from reviewed base before collector; replay matrix is no longer automatic',()=>{
 const wf=readFileSync(new URL('../.github/workflows/ci-targeted.yml',import.meta.url),'utf8');
 for(const name of ['ci-lean-global-activation.mjs','ci-lean-global-activation.json'])assert.ok(wf.includes('$CI_BASE_SHA:scripts/'+name));
 assert.ok(wf.indexOf('node "$dir/ci-lean-global-activation.mjs"')<wf.indexOf('node "$dir/ci-lean-global-route.mjs" --plan-file'));
 assert.ok(!wf.includes('  ci-lean-global-replay:'));
});
