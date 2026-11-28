// Base-reviewed rollout gate. Missing or malformed configuration never activates iteration.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
export function activationPlan({event,eventName,repository,config}={}){
 const fail=reason=>({enabled:false,reason});
 const p=event?.pull_request;
 if(eventName!=='pull_request'||repository!=='mryandexxx-spec/lifesim-prototype'||event?.repository?.full_name!==repository||
    !p||p.draft!==true||p.base?.ref!=='main'||p.base.repo?.full_name!==repository||p.head?.repo?.full_name!==repository||
    !Array.isArray(p.labels)||!p.labels.some(l=>l.name==='ci:iteration')||event.action==='ready_for_review')return fail('default-or-ready');
 if(config?.mode==='global'&&Object.keys(config).length===1)return {enabled:true,reason:'reviewed-global'};
 if(config?.mode==='pilot'&&Object.keys(config).length===2&&typeof config.pilotBranch==='string'&&
    config.pilotBranch.startsWith('diagnostic/')&&p.head.ref===config.pilotBranch)return {enabled:true,reason:'reviewed-pilot'};
 return fail('disabled-or-unapproved-pilot');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let result;
 try{result=activationPlan({event:JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')),
  eventName:process.env.GITHUB_EVENT_NAME,repository:process.env.GITHUB_REPOSITORY,config:JSON.parse(readFileSync(process.argv[2],'utf8'))});}
 catch{result={enabled:false,reason:'invalid-config-or-event'};}
 console.log('CI-LEAN D5 activation',JSON.stringify(result));if(!result.enabled)process.exitCode=1;
}
