// Explicit phase contract, shadow only: default to existing full milestone.
// Never use this output as proof of a release. Scope must be a reviewed task
// manifest, not an arbitrary CI input. Unknown/deleted/renamed paths fall back.
const allowed=new Map([
 ['LP-03B', {branch:'feat/lp-03-preferences',sources:['src/game.js','src/household.js','src/simulation.js','index.html'],tests:['tests/gc-04-09-art-market-household.test.js','tests/h2b-music-dance.test.js','tests/hobbies-h1.test.js','tests/hobbies-h2.test.js','tests/hobbies-h5.test.js','tests/lp-03-b3.test.js'],helpers:['tests/lp-03-b3-fixture.mjs','tests/lp-03-b3-browser.mjs']}]
]);
export function phasePlan({phase,task,branch,draft,sameRepo,reviewedScope,changes,baseVerified,workflowVerified}={}){
 const full=reason=>({mode:'milestone',reason,original:true,releaseEvidence:false});
 if(phase!=='iteration'||draft!==true||sameRepo!==true)return full('default-or-ready');
 const manifest=allowed.get(task);
 if(!manifest||manifest.branch!==branch||reviewedScope!==true||baseVerified!==true||workflowVerified!==true)return full('unverified-scope');
 if(!Array.isArray(changes)||!changes.length)return full('unknown-delta');
 const permitted=new Set([...manifest.sources,...manifest.tests,...manifest.helpers]);
 if(changes.some(x=>!x||!['added','modified'].includes(x.status)||!permitted.has(x.path)))return full('out-of-scope');
 return {mode:'iteration',original:false,tests:manifest.tests.slice(),smoke:true,integration:'milestone',full:'milestone',releaseEvidence:false};
}
