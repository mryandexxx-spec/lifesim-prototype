import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {collectPhase} from '../scripts/ci-lean-route.mjs';
const repository='mryandexxx-spec/lifesim-prototype';
function fixture(t,change='src/household.js',kind='modified'){
 const cwd=mkdtempSync(join(tmpdir(),'ci-lean-route-'));t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const git=(...a)=>execFileSync('git',a,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const write=(p,s)=>{mkdirSync(join(cwd,p,'..'),{recursive:true});writeFileSync(join(cwd,p),s)};
 git('init','-b','main');git('config','user.email','ci@example.invalid');git('config','user.name','CI fixture');
 write('src/household.js','original');write('.github/workflows/ci-targeted.yml','original');
 git('add','.');git('commit','-m','base');const base=git('rev-parse','HEAD');
 git('checkout','-b','feat/lp-03-preferences');
 if(kind==='removed')rmSync(join(cwd,change));else write(change,'changed');
 git('add','-A');git('commit','-m','feature');const head=git('rev-parse','HEAD');
 git('checkout','main');git('merge','--no-ff','feat/lp-03-preferences','-m','merge');const mergeSha=git('rev-parse','HEAD');
 const event={action:'synchronize',repository:{full_name:repository},pull_request:{number:389,draft:true,
  base:{ref:'main',sha:base,repo:{full_name:repository}},head:{ref:'feat/lp-03-preferences',sha:head,repo:{full_name:repository}},labels:[{name:'ci:iteration'}]}};
 return {cwd,event,eventName:'pull_request',repository,mergeSha};
}
test('C3 exact real git merge parents/tree and explicitly opted-in draft route to iteration',t=>{
 const f=fixture(t);const p=collectPhase(f);assert.equal(p.mode,'iteration');assert.equal(p.tests.length,6);assert.equal(p.releaseEvidence,false);
});
test('C3 ready, label removed, fork, wrong task, stale SHA and manual event fall back to milestone',t=>{
 const f=fixture(t);const cases=[
  x=>x.event.pull_request.draft=false,x=>x.event.action='ready_for_review',x=>x.event.pull_request.labels=[],
  x=>x.event.pull_request.head.repo.full_name='fork/repo',x=>x.event.pull_request.number=390,
  x=>x.event.pull_request.head.sha='a'.repeat(40),x=>x.event.pull_request.base.sha='b'.repeat(40),
  x=>x.mergeSha='c'.repeat(40),x=>x.eventName='workflow_dispatch',x=>x.event.pull_request.head.ref='other',
  x=>x.event.pull_request.base.ref='other',x=>x.event.pull_request.labels=null];
 for(const mutate of cases){const x=structuredClone(f);mutate(x);const p=collectPhase(x);assert.equal(p.mode,'milestone');assert.equal(p.original,true);assert.equal(p.releaseEvidence,false);}
});
test('C3 actual git workflow edits, unknown paths and removals retain original route',t=>{
 for(const [path,kind] of [['.github/workflows/ci-targeted.yml','modified'],['src/unknown.js','added'],['src/household.js','removed']]){
  assert.equal(collectPhase(fixture(t,path,kind)).mode,'milestone');
 }
});
