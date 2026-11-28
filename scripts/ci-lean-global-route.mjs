// D5b2 candidate collector. Execute a copy from the exact reviewed base before activation.
// The default is shadow-only. A reviewed-base workflow may request a plan file, never release authority.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,lstatSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {planChanges} from './ci-target.mjs';
import {globalPlan} from './ci-lean-global.mjs';
import {validatePlan} from './ci-lean-global-run.mjs';
const fallback=reason=>({mode:'milestone',reason,preserveDomainGates:true,releaseEvidence:false});
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
export function collectGlobal({event,eventName,repository,mergeSha,cwd=process.cwd()}={}){
 let scratch,baseRoot,added=false;
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});
 try{
  const p=event?.pull_request;
  if(eventName!=='pull_request'||!p||p.draft!==true||p.base?.ref!=='main'||
    repository!=='mryandexxx-spec/lifesim-prototype'||event.repository?.full_name!==repository||
    p.base.repo?.full_name!==repository||p.head?.repo?.full_name!==repository||
    !Array.isArray(p.labels)||!p.labels.some(l=>l.name==='ci:iteration')||event.action==='ready_for_review')
    return fallback('default-or-ready');
  if(![p.base.sha,p.head.sha,mergeSha].every(sha))return fallback('invalid-sha');
  if(git('rev-parse','HEAD').trim()!==mergeSha||
    git('rev-list','--parents','-n','1',mergeSha).trim()!==[mergeSha,p.base.sha,p.head.sha].join(' ')||
    git('merge-base',p.base.sha,p.head.sha).trim()!==p.base.sha||
    git('rev-parse',mergeSha+'^{tree}').trim()!==git('rev-parse',p.head.sha+'^{tree}').trim()||
    git('status','--porcelain','--untracked-files=no').trim()!=='')return fallback('stale-diverged-or-dirty');
  const raw=git('diff','--name-status','--no-renames','-z',p.base.sha,mergeSha);
  const parts=raw.split('\0');if(parts.pop()!==''||parts.length%2)return fallback('unknown-delta');
  const changes=[];
  for(let i=0;i<parts.length;i+=2){
    const status={A:'added',M:'modified'}[parts[i]],path=parts[i+1];
    if(!status||!path||!/^(?:src|tests)\/[a-zA-Z0-9][\w.-]*$/.test(path))return fallback('unsupported-delta');
    if(!lstatSync(join(cwd,path)).isFile())return fallback('non-regular-path');
    changes.push({status,path});
  }
  // Inspect BOTH trees using the reviewed planner; never import a candidate module.
  // Non-regular tracked source/test entries are excluded from this lane.
  const paths=commit=>{
    const rows=git('ls-tree','-r','-z',commit,'src','tests').split('\0');if(rows.pop()!=='')throw Error('tree');
    return rows.map(row=>{const [meta,path]=row.split('\t');if(!path||!/^100(?:644|755) blob /.test(meta))throw Error('non-regular tree');return path;});
  };
  const basePaths=paths(p.base.sha),availableTests=paths(mergeSha).filter(x=>/^tests\/[\w.-]+\.test\.js$/.test(x));
  scratch=mkdtempSync(join(tmpdir(),'ci-lean-base-'));baseRoot=join(scratch,'tree');
  git('worktree','add','--detach',baseRoot,p.base.sha);added=true;
  const changed=changes.map(x=>x.path);
  const before=planChanges(changed,baseRoot),after=planChanges(changed,cwd);
  const baseline={...after,tests:[...new Set([...before.tests,...after.tests])].sort()};
  for(const [key,value] of Object.entries(before))if(typeof value==='boolean')baseline[key]=value||after[key]===true;
  // Direct non-plan outputs of the existing ci-target CLI are retained as well.
  baseline.parcel_editor=changed.some(f=>f==='src/qsk-11-home-menu.js'||f.includes('parcel-editor')||f.includes('parcel-journal'));
  baseline.fixture_motion=changed.some(f=>/^(?:src\/(?:outdoor-character-motion|meshy-furniture-visual|pool-visual)\.js|tests\/fixture-motion-browser-smoke\.mjs|assets\/furniture\/meshy-room-v2\/(?:cream_fridge|glass_shower|bathroom_toilet)\.glb)$/.test(f));
  return globalPlan({phase:'iteration',draft:true,sameRepo:true,verified:true,changes,basePaths,availableTests,baseline});
 }catch{return fallback('collector-error');}
 finally{if(added)try{git('worktree','remove','--force',baseRoot)}catch{}if(scratch)rmSync(scratch,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let result;
 try{result=collectGlobal({event:JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')),eventName:process.env.GITHUB_EVENT_NAME,repository:process.env.GITHUB_REPOSITORY,mergeSha:process.env.GITHUB_SHA});}
 catch{result=fallback('collector-error');}
 console.log('CI-LEAN D5 route',JSON.stringify(result));
 if(process.argv[2]==='--plan-file'){
  if(result.mode!=='iteration-global'){process.exitCode=1;}
  else try{validatePlan(result);writeFileSync(process.argv[3],JSON.stringify(result),{flag:'wx',mode:0o600});}catch{process.exitCode=1;}
 }
}
