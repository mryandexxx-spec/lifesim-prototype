// CI-LEAN-R1 shadow only. No workflow outputs, no commands, no release authorization.
import {planChanges} from './ci-target.mjs';
const domains={
  qsk_02:/^(?:sw\.js|src\/(?:model-cache|loading-progress|viewport-health)\.js|tests\/qsk-02-startup-faults(?:-browser\.mjs|\.test\.js))$/,
  cas_hud:/^(?:styles\.css|src\/(?:resident-hud|career-phone-ui|action-queue|resident-social-runtime|social-graph)\.js|tests\/(?:cas-01-7-browser-smoke\.mjs|qsk-01-social-queue\.test\.js))$/,
  cas_soak:/^(?:src\/(?:resident-activity-runtime|resident-social-runtime|career-work|career-scheduler|finance-ledger|action-queue|resident-hud)\.js|tests\/cas-01-8-(?:browser-smoke\.mjs|soak\.test\.js))$/,
  fandom_r2b:/^(?:src\/(?:sports-identity|furniture-catalog|furniture-products|furniture-procedural-library|furniture-editor|career-phone-ui)\.js|tests\/fandom-r2-b-browser-smoke\.mjs)$/,
  fandom_r2c:/^(?:src\/(?:sports-shared-watch|action-queue|sports-phone-model|career-phone-ui)\.js|tests\/fandom-r2-c-browser-smoke\.mjs)$/
};
// Move ONLY these five broad historic browser flags from iteration to milestone.
// Direct changes always run their corresponding suite, even in draft iteration.
// All original flags are conserved at milestone; no classification of shared-file
// hunks yet. Full Node, targeted Node, and unknown routes are unchanged in A.
export function shadowPlan(files,{phase='milestone',trustedDraft=false,root}={}){
  if(!['iteration','milestone'].includes(phase))throw Error('unknown CI phase');
  const current=planChanges(files,root);
  const iteration={...current},deferred=[];
  if(phase==='iteration'&&trustedDraft){
    // CI/build/package/cache infrastructure edits must keep old gates. A
    // workflow change in an accumulated diff therefore remains conservative.
    const infra=current.changed.some(f=>/^(?:\.github\/|scripts\/|package(?:-lock)?\.json$|sw\.js$)/.test(f));
    if(!infra)for(const [flag,pattern] of Object.entries(domains)){
      if(current[flag]&&!current.changed.some(f=>pattern.test(f))){
        iteration[flag]=false;deferred.push(flag);
      }
    }
  }
  return {current,iteration,milestone:{...current},deferred};
}
