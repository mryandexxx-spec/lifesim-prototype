import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyCheckpoint} from '../scripts/ci-lean-evidence.mjs';
import {planLeanIteration} from '../scripts/ci-lean-iteration.mjs';
import {planChanges} from '../scripts/ci-target.mjs';
const actual=JSON.parse(readFileSync(new URL('./fixtures/ci-lean-checkpoint.json',import.meta.url),'utf8'));
test('CI-LEAN B2 actual LP02 D4 to D5 verified historical checkpoint and test-only delta',()=>{
 const proof=verifyCheckpoint(actual);
 assert.equal(proof.ok,true,JSON.stringify(proof));
 const current=planChanges(['src/game.js','src/household.js','index.html',...proof.delta.files]);
 const p=planLeanIteration({phase:'iteration',trustedDraft:true,base:actual.base,head:actual.head,...proof,current});
 assert.equal(p.mode,'test-iteration');assert.deepEqual(p.tests,proof.delta.files.slice().sort());
 assert.equal(p.releaseEvidence,false);
 console.log('CI-LEAN B2 verified historical delta',JSON.stringify({run:actual.run.id,old:actual.expectedPrior,head:actual.head,files:p.tests,baselineNodeFiles:current.tests.length,releaseEvidence:p.releaseEvidence}));
});
test('CI-LEAN B2 evidence rejection controls, no false release from mutated metadata',()=>{
 const mutations=[
  x=>x.run.conclusion='failure',x=>x.run.head_sha=x.head,x=>x.run.run_attempt++,
  x=>x.run.path='.github/workflows/other.yml',x=>x.run.head_repository='other/fork',
  x=>x.run.pull_requests=[],x=>x.jobs.total_count++,x=>x.jobs.jobs.pop(),
  x=>x.jobs.jobs.find(j=>j.name==='full-release-regression').conclusion='skipped',
  x=>x.jobs.jobs.find(j=>j.name==='full-release-regression').steps=[],
  x=>x.jobs.jobs.find(j=>j.name==='mobile-webgl-smoke').run_attempt++,
  x=>x.checkout.jobId++,x=>x.checkout.excerpt='',x=>x.merge.parents.reverse(),
  x=>x.merge.tree='0'.repeat(40),x=>x.base='0'.repeat(40),
  x=>x.compare.behind_by=1,x=>x.compare.total_commits++,x=>x.compare.files[0].status='renamed',
  x=>x.compare.commits[0]='0'.repeat(40),x=>x.compare.files=[]
 ];
 for(const mutate of mutations){const x=structuredClone(actual);mutate(x);assert.equal(verifyCheckpoint(x).ok,false,String(mutate));}
});
