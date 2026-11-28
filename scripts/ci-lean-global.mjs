// D5 shadow policy: reusable domain ownership; no workflow outputs or release authority.
// The existing dependency planner is a conservative floor, not a substitute for ownership.
const profiles=[
 ['interface',/^src\/(?:camera-(?:controls|gestures)|mobile-gesture-policy|ui-(?:layout|onboarding)|ux(?:01-plan-ui|05-character-ui|06-phone-state|07-finance-summary))\.js$/, /^tests\/(?:camera-|mobile-gesture-policy|ui|ux).*\.test\.js$/],
 ['personality',/^src\/(?:trait-catalog|social-(?:boundaries|compatibility|dynamics|episodes|feedback|graph|need|perspective|reactions)|hobby-(?:content|reading))\.js$/, /^tests\/(?:trait-catalog|social-|hobbies-).*\.test\.js$/],
 ['careers-economy',/^src\/(?:career-[\w-]+|finance-[\w-]+|calendar-[\w-]+|household-bills)\.js$/, /^tests\/(?:career-|calendar-|w[1-4]|ux07-).*\.test\.js$/],
 ['world-build',/^src\/(?:construction|furniture-[\w-]+|garden(?:ing|-[\w-]+)|outdoor-[\w-]+|pool-[\w-]+|lot-[\w-]+|day-night-[\w-]+)\.js$/, /^tests\/(?:furniture-|garden-|lot-|pool-|day-night-|ux04-).*\.test\.js$/],
 ['character-3d',/^src\/(?:animations|characters|character-lab(?:-config)?|cas-[\w-]+|resident-(?:membership|population|registry))\.js$/, /^tests\/(?:animations|characters|character-lab|cas-).*\.test\.js$/],
];
const standalone=/^tests\/[a-zA-Z0-9][\w.-]*\.test\.js$/;
const protectedTest=/^tests\/(?:ci-|m4-release|cas-f2-pages-hotfix|browser-startup-graph)/;
const core=new Set(['src/game.js','src/household.js','src/simulation.js','index.html','styles.css','sw.js']);
const full=reason=>({mode:'milestone',reason,releaseEvidence:false,preserveDomainGates:true});
export function globalPlan({phase,draft,sameRepo,verified,changes,basePaths,availableTests,baseline}={}){
 if(phase!=='iteration'||draft!==true||sameRepo!==true||verified!==true)return full('default-or-unverified');
 if(!Array.isArray(changes)||!changes.length||!Array.isArray(basePaths)||!Array.isArray(availableTests)||!baseline||!Array.isArray(baseline.tests))return full('incomplete-evidence');
 const known=new Set(basePaths), available=new Set(availableTests);
 const tests=new Set(baseline.tests), domains=new Set();
 if(baseline.release_gate!==false)return full('original-release-boundary');
 if(changes.some(x=>!x||!['added','modified'].includes(x.status)||typeof x.path!=='string'))return full('unsupported-delta');
 for(const {path,status} of changes){
  if(core.has(path)||protectedTest.test(path))return full('shared-or-protected-boundary');
  if(standalone.test(path)){
   if(!available.has(path)||(status==='modified'&&!known.has(path)))return full('missing-test');
   tests.add(path);domains.add('direct-tests');continue;
  }
  // Existing reviewed source only; additions need ownership review in the base.
  if(status!=='modified'||!known.has(path))return full('unknown-source');
  const owner=profiles.find(([,source])=>source.test(path));
  if(!owner)return full('unmapped-path');
  const selected=baseline.tests.filter(p=>owner[2].test(p));
  if(!selected.length)return full('missing-owner-coverage');
  for(const p of selected)tests.add(p);
  domains.add(owner[0]);
 }
 if(!tests.size||[...tests].some(p=>!standalone.test(p)||!available.has(p)))return full('missing-suite');
 // Preserve *all* original domain outputs; short boot is additional iteration
 // evidence. This shadow result cannot disable any heavy direct domain gate.
 const flags=Object.fromEntries(Object.entries(baseline).filter(([,v])=>typeof v==='boolean'));
 flags.browser=true; // additive short smoke, never clear a direct domain flag
 return {mode:'iteration-global',flags,changed:changes.map(x=>x.path).sort(),domains:[...domains].sort(),tests:[...tests].sort(),smoke:true,full:'milestone',preserveDomainGates:true,releaseEvidence:false};
}
