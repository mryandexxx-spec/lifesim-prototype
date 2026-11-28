// D5c1: actual repository tests on isolated Git trees, no remote writes or release claim.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync,spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,symlinkSync,copyFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';
const repo='mryandexxx-spec/lifesim-prototype',root=process.cwd();
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});
const g=(...args)=>git(root,...args).trim();
const frozen=process.env.D5_HEAD;
assert.match(frozen,/^[a-f0-9]{40}$/);assert.equal(g('rev-parse','HEAD^2'),frozen);
assert.equal(g('rev-parse','HEAD^{tree}'),g('rev-parse',frozen+'^{tree}'));
const lane=process.env.D5_LANE;
assert.ok(['interface','character-3d','direct-tests','cross-domain','fallback'].includes(lane));
const scratch=mkdtempSync(join(tmpdir(),'d5c-')),cwd=join(scratch,'fixture'),reviewed=join(scratch,'reviewed');
const artifact=join(root,'artifacts','ci-lean-d5',lane);
mkdirSync(artifact,{recursive:true});mkdirSync(reviewed);
let added=false,server;
async function stopServer(){
 const child=server;server=undefined;
 if(child&&child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill();await exited;}
}
const report={lane,frozen,releaseEvidence:false,receipts:[]};
const run=(file,args,env,inherit=false)=>spawnSync(file,args,{cwd,env,encoding:'utf8',maxBuffer:24*1024*1024,stdio:inherit?'inherit':'pipe'});
const env={...process.env};delete env.GITHUB_OUTPUT;delete env.GITHUB_ENV;
const file=p=>join(cwd,p);
const fg=(...a)=>git(cwd,...a).trim();
const commit=(msg,paths)=>{fg('add','--',...paths);fg('commit','-m',msg);return fg('rev-parse','HEAD');};
function append(path,s){writeFileSync(file(path),readFileSync(file(path),'utf8')+'\n'+s+'\n');}
function event(base,head,merge,phase='iteration'){
 return {action:phase==='ready'?'ready_for_review':'synchronize',repository:{full_name:repo},pull_request:{number:912,draft:phase!=='ready',
 base:{ref:'main',sha:base,repo:{full_name:repo}},head:{ref:'diagnostic/d5-c1',sha:head,repo:{full_name:repo}},labels:phase==='unlabeled'?[]:[{name:'ci:iteration'}]}};
}
function receipt(base,head,merge,phase){
 const path=join(scratch,'event.json'),plan=join(scratch,phase+'-plan.json');
 writeFileSync(path,JSON.stringify(event(base,head,merge,phase)));
 const e={...env,GITHUB_EVENT_PATH:path,GITHUB_EVENT_NAME:'pull_request',GITHUB_REPOSITORY:repo,GITHUB_SHA:merge};
 const result=run(process.execPath,[join(reviewed,'ci-lean-global-route.mjs'),'--plan-file',plan],e);
 const text=result.stdout+result.stderr;
 writeFileSync(join(artifact,phase+'-route.log'),text);
 const line=result.stdout.split('\n').find(l=>l.startsWith('CI-LEAN D5 route '));assert.ok(line,text);
 const parsed=JSON.parse(line.slice('CI-LEAN D5 route '.length));
 report.receipts.push({phase,base,head,merge,mode:parsed.mode,reason:parsed.reason,tests:parsed.tests?.length,domains:parsed.domains,flags:parsed.flags});
 if(parsed.mode==='iteration-global'){assert.equal(result.status,0,text);assert.ok(existsSync(plan));return {parsed,plan,e};}
 assert.equal(result.status,1,text);assert.ok(!existsSync(plan));return {parsed,e};
}
function execute(route,phase,expectFailure=false){
 const output=join(scratch,phase+'-output.txt');
 const start=performance.now();
 const result=run(process.execPath,[join(reviewed,'ci-lean-global-run.mjs'),route.plan],{...route.e,GITHUB_OUTPUT:output});
 const log=result.stdout+result.stderr;
 writeFileSync(join(artifact,phase+'-node.log'),log);
 if(expectFailure){
  assert.notEqual(result.status,0);assert.match(log,/not ok \d+ - single gentle touch remains a selectable tap/);
  assert.ok(!existsSync(output),'failed runner must not publish green flags');
 }else{
  assert.equal(result.status,0,log.slice(-14000));
  const lines=readFileSync(output,'utf8').trim().split('\n');
  assert.equal(lines.length,28);assert.ok(lines.includes('milestone_gate=false'));
  for(const [k,v] of Object.entries(route.parsed.flags))assert.ok(lines.includes(k+'='+v),k);
  assert.match(log,/# fail 0/);
 }
 const row={phase,exit:result.status,seconds:Math.round((performance.now()-start)/100)/10,tests:route.parsed.tests.length,
  pass:log.match(/# pass (\d+)/)?.[1],fail:log.match(/# fail (\d+)/)?.[1],skipped:log.match(/# skipped (\d+)/)?.[1]};
 report.receipts.push(row);console.log('D5C NODE',JSON.stringify(row));
}
try{
 g('worktree','add','--detach',cwd,frozen);added=true;
 // Local worktree config is isolated from remote; all commits are unreachable fixture objects.
 fg('config','user.name','CI D5 fixture');fg('config','user.email','ci@example.invalid');
 const camera='src/camera-gestures.js',anim='src/animations.js',direct='tests/camera-gestures.test.js';
 const historical='const moved=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);\n';
 let base=frozen;
 if(lane==='interface'){
  // Reconstruct the exact one-line deletion from historical c0a38e6f on the current tree.
  const source=readFileSync(file(camera),'utf8'),marker='};\n\n/** begin/move/end/cancel';
  assert.ok(source.includes(marker)&&!source.includes(historical));
  writeFileSync(file(camera),source.replace(marker,'};\n'+historical+'\n/** begin/move/end/cancel'));
  base=commit('D5c isolated historical preimage',[camera]);
  writeFileSync(file(camera),source);
 }else if(lane==='character-3d')append(anim,'// D5c isolated animation route fixture.');
 else if(lane==='direct-tests')append(direct,'// D5c isolated direct test route fixture.');
 else if(lane==='cross-domain'){
  append(camera,'// D5c isolated interface route fixture.');
  append(anim,'// D5c isolated animation route fixture.');
  append(direct,'// D5c isolated test route fixture.');
 }else append('src/game.js','// D5c isolated shared-boundary fallback fixture.');
 const paths=lane==='interface'?[camera]:lane==='character-3d'?[anim]:lane==='direct-tests'?[direct]:lane==='cross-domain'?[camera,anim,direct]:['src/game.js'];
 const head=commit('D5c isolated candidate',paths);
 // Create an actual two-parent merge commit without changing any named branch.
 const merge=fg('commit-tree',head+'^{tree}','-p',base,'-p',head,'-m','D5c exact synthetic merge');
 fg('checkout','--detach',merge);
 for(const name of ['ci-lean-global-route.mjs','ci-lean-global.mjs','ci-lean-global-run.mjs','ci-target.mjs'])
  writeFileSync(join(reviewed,name),git(cwd,'show',base+':scripts/'+name));
 symlinkSync(join(root,'node_modules'),file('node_modules'),'dir');
 const q=receipt(base,head,merge,'iteration');
 if(lane==='fallback'){
  assert.equal(q.parsed.mode,'milestone');assert.equal(q.parsed.reason,'original-release-boundary');
 }else{
  assert.equal(q.parsed.mode,'iteration-global',JSON.stringify(q.parsed));
  const expected=lane==='cross-domain'?['character-3d','direct-tests','interface']:[lane];
  assert.deepEqual(q.parsed.domains,expected);
  execute(q,'iteration');
  // Real short smoke on the exact candidate tree, not the original checkout.
  if(lane==='interface'||lane==='character-3d'){
   mkdirSync(file('vendor'),{recursive:true});
   copyFileSync(join(root,'node_modules/playcanvas/build/playcanvas.mjs'),file('vendor/playcanvas.mjs'));
   server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{cwd,stdio:'ignore'});
   // A bounded HEAD probe avoids retaining an unread Undici response across spawnSync/server shutdown.
   let up=false;for(let i=0;i<30;i++){up=run('curl',['--head','--fail','--silent','--max-time','2','http://127.0.0.1:8765/'],env).status===0;if(up)break;await delay(200);}
   assert.ok(up,'fixture server unavailable');
   const start=performance.now(),b=run(process.execPath,['tests/ci-lean-browser-smoke.mjs'],env);
   const log=b.stdout+b.stderr;writeFileSync(join(artifact,'smoke.log'),log);
   assert.equal(b.status,0,log);assert.match(log,/Targeted Chromium PlayCanvas 390x844 boot PASS/);
   if(existsSync(file('artifacts/ci-boot/ci-lean-390x844.png')))copyFileSync(file('artifacts/ci-boot/ci-lean-390x844.png'),join(artifact,'smoke.png'));
   report.receipts.push({phase:'smoke',seconds:Math.round((performance.now()-start)/100)/10,pass:true});
   await stopServer();
  }
  assert.equal(receipt(base,head,merge,'unlabeled').parsed.mode,'milestone');
  assert.equal(receipt(base,head,merge,'ready').parsed.mode,'milestone');
  if(lane==='interface'){
   // An actual regression in a changed source must be detected by the selected suite.
   const source=readFileSync(file(camera),'utf8');assert.ok(source.includes('TAP_SLOP_PX=10'));
   writeFileSync(file(camera),source.replace('TAP_SLOP_PX=10','TAP_SLOP_PX=1'));
   const badHead=commit('D5c isolated touch mutation',[camera]);
   const badMerge=fg('commit-tree',badHead+'^{tree}','-p',base,'-p',badHead,'-m','D5c mutation merge');
   fg('checkout','--detach',badMerge);
   const bad=receipt(base,badHead,badMerge,'mutation');assert.equal(bad.parsed.mode,'iteration-global');execute(bad,'mutation',true);
   fg('checkout','--detach',merge);assert.equal(readFileSync(file(camera),'utf8'),source);
  }
 }
 assert.equal(fg('rev-parse','HEAD'),merge);assert.equal(fg('status','--porcelain','--untracked-files=no'),'');
 report.restored=true;report.pass=true;console.log('D5C RECEIPT',JSON.stringify(report));
}finally{
 await stopServer();
 writeFileSync(join(artifact,'receipt.json'),JSON.stringify(report,null,2));
 if(added)try{g('worktree','remove','--force',cwd)}catch{}
 rmSync(scratch,{recursive:true,force:true});
}
