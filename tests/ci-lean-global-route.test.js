import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {collectGlobal} from '../scripts/ci-lean-global-route.mjs';
const repository='mryandexxx-spec/lifesim-prototype';
function setup(t,change='src/camera-gestures.js',kind='modified'){
 const cwd=mkdtempSync(join(tmpdir(),'d5-git-'));t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const git=(...a)=>execFileSync('git',a,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const write=(p,s)=>{mkdirSync(join(cwd,p,'..'),{recursive:true});writeFileSync(join(cwd,p),s)};
 git('init','-b','main');git('config','user.email','ci@example.invalid');git('config','user.name','CI fixture');
 for(const stem of ['camera-gestures','trait-catalog','career-rank-schedules','animations']){
  write('src/'+stem+'.js','export const x=1;');
  write('tests/'+stem+'.test.js',"import {x} from '../src/"+stem+".js';");
 }
 write('src/game.js','original');write('.github/workflows/ci-targeted.yml','original');
 git('add','.');git('commit','-m','base');const base=git('rev-parse','HEAD');
 git('checkout','-b','arbitrary/feature');
 if(kind==='removed')rmSync(join(cwd,change));else if(kind==='symlink'){rmSync(join(cwd,change));symlinkSync('game.js',join(cwd,change));}else write(change,'export const x=2;');
 git('add','-A');git('commit','-m','feature');const head=git('rev-parse','HEAD');
 git('checkout','main');git('merge','--no-ff','arbitrary/feature','-m','merge');const mergeSha=git('rev-parse','HEAD');
 const event={action:'synchronize',repository:{full_name:repository},pull_request:{number:912,draft:true,
 base:{ref:'main',sha:base,repo:{full_name:repository}},head:{ref:'arbitrary/feature',sha:head,repo:{full_name:repository}},labels:[{name:'ci:iteration'}]}};
 return {cwd,event,eventName:'pull_request',repository,mergeSha};
}
test('D5 actual Git trees qualify unrelated domains and retain direct outputs',t=>{
 for(const [stem,domain] of [['camera-gestures','interface'],['trait-catalog','personality'],['career-rank-schedules','careers-economy'],['animations','character-3d']]){
  const f=setup(t,'src/'+stem+'.js');const p=collectGlobal(f);
  assert.equal(p.mode,'iteration-global',JSON.stringify(p));assert.ok(p.domains.includes(domain));assert.ok(p.tests.includes('tests/'+stem+'.test.js'));assert.equal(p.flags.browser,true);assert.equal(p.releaseEvidence,false);
  if(stem==='career-rank-schedules')assert.equal(p.flags.career_shifts,true);
 }
});
test('D5 real tree fallback for shared, unowned, removed, symlink, workflow and dirty changes',t=>{
 for(const [path,kind] of [['src/game.js','modified'],['src/unknown.js','added'],['src/camera-gestures.js','removed'],['src/camera-gestures.js','symlink'],['.github/workflows/ci-targeted.yml','modified']])
  assert.equal(collectGlobal(setup(t,path,kind)).mode,'milestone',path);
 const f=setup(t);writeFileSync(join(f.cwd,'src/camera-gestures.js'),'dirty');assert.equal(collectGlobal(f).mode,'milestone');
});
test('D5 actual git eligibility: ready, unlabel, fork, stale SHA, manual, divergent base',t=>{
 const f=setup(t);
 for(const mutate of [x=>x.event.pull_request.draft=false,x=>x.event.action='ready_for_review',x=>x.event.pull_request.labels=[],x=>x.event.pull_request.head.repo.full_name='other/repo',x=>x.mergeSha='a'.repeat(40),x=>x.eventName='workflow_dispatch',x=>x.event.pull_request.base.sha='b'.repeat(40)]){
  const x=structuredClone(f);mutate(x);assert.equal(collectGlobal(x).mode,'milestone');
 }
});
