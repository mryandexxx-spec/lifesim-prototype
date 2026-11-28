// Base-reviewed collector for the single, explicit LP03 draft pilot.
// No network or PR-controlled scripts are needed to decide the mode.
import {execFileSync} from 'node:child_process';
import {readFileSync,appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {phasePlan} from './ci-lean-phase.mjs';
const fallback=reason=>({mode:'milestone',reason,original:true,releaseEvidence:false});
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
export function collectPhase({event,eventName,repository,mergeSha,cwd=process.cwd()}={}){
 try{
  const p=event?.pull_request;
  if(eventName!=='pull_request'||!p||p.number!==389||p.draft!==true||
    p.base?.ref!=='main'||p.head?.ref!=='feat/lp-03-preferences'||
    repository!=='mryandexxx-spec/lifesim-prototype'||
    event.repository?.full_name!==repository||p.base.repo?.full_name!==repository||
    p.head.repo?.full_name!==repository||!Array.isArray(p.labels)||
    !p.labels.some(l=>l.name==='ci:iteration')||event.action==='ready_for_review')
    return fallback('default-or-ready');
  if(![p.base.sha,p.head.sha,mergeSha].every(sha))return fallback('invalid-sha');
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  if(git('rev-parse','HEAD')!==mergeSha||
    git('rev-list','--parents','-n','1',mergeSha)!==[mergeSha,p.base.sha,p.head.sha].join(' ')||
    git('merge-base',p.base.sha,p.head.sha)!==p.base.sha||
    git('rev-parse',mergeSha+'^{tree}')!==git('rev-parse',p.head.sha+'^{tree}'))
    return fallback('stale-or-diverged');
  // --no-renames represents a rename as deletion + addition, which fails closed.
  const raw=execFileSync('git',['diff','--name-status','--no-renames','-z',p.base.sha,mergeSha],{cwd,encoding:'utf8'});
  const parts=raw.split('\0');if(parts.pop()!==''||parts.length%2)return fallback('unknown-delta');
  const changes=[];
  for(let i=0;i<parts.length;i+=2){
    const status={A:'added',M:'modified'}[parts[i]];
    if(!status||!parts[i+1])return fallback('out-of-scope');
    changes.push({status,path:parts[i+1]});
  }
  // Exact reviewed base is the only source of the policy (workflow copies both
  // policy modules from that base). Any workflow/policy change in PR is out-of-scope.
  return phasePlan({phase:'iteration',task:'LP-03B',branch:p.head.ref,draft:p.draft,
    sameRepo:true,reviewedScope:true,baseVerified:true,workflowVerified:true,changes});
 }catch{return fallback('collector-error');}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let result;
 try{result=collectPhase({event:JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')),
  eventName:process.env.GITHUB_EVENT_NAME,repository:process.env.GITHUB_REPOSITORY,mergeSha:process.env.GITHUB_SHA});}
 catch{result=fallback('collector-error');}
 console.log('CI-LEAN route',JSON.stringify(result));
 if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'mode='+result.mode+'\n');
}
