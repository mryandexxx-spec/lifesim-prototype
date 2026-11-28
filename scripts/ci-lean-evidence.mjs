// Diagnostic verifier: input is independently collected GitHub REST data and exact full-job log.
// Not a trust boundary for arbitrary PR-provided JSON. No write actions or release permission.
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const success=x=>x?.status==='completed'&&x.conclusion==='success';
export function verifyCheckpoint(x){
 const fail=reason=>({ok:false,reason});
 const {repo,pr,base,head,expectedPrior,required,run,jobs,checkout,merge,priorTree,compare}=x??{};
 if(![base,head,expectedPrior,priorTree].every(sha)||head===expectedPrior||!positive(pr))return fail('identity');
 if(!run||!positive(run.id)||!positive(run.run_attempt)||!success(run)||run.path!=='.github/workflows/ci-targeted.yml'||run.event!=='pull_request'||run.head_sha!==expectedPrior||run.head_repository!==repo||!run.pull_requests?.some(p=>p.number===pr))return fail('run-identity');
 // Nested pull_requests HEAD/base can reflect later PR state. Do not certify them.
 if(!Array.isArray(required)||!['targeted','full-release-regression','mobile-webgl-smoke'].every(n=>required.includes(n))||!Array.isArray(jobs?.jobs)||jobs.total_count!==jobs.jobs.length)return fail('job-list');
 if(jobs.jobs.some(j=>j.run_id!==run.id||j.run_attempt!==run.run_attempt||j.head_sha!==expectedPrior||j.status!=='completed'||!['success','skipped'].includes(j.conclusion)))return fail('job-attempt');
 for(const name of required){
   const rows=jobs.jobs.filter(j=>j.name===name);
   if(rows.length!==1||!success(rows[0]))return fail('required-job');
 }
 const full=jobs.jobs.find(j=>j.name==='full-release-regression');
 if(!['Confirm exact PR merge-test commit','Full exact-tree Pages assembly and all existing gates'].every(n=>full.steps?.filter(s=>s.name===n&&success(s)).length===1))return fail('full-steps');
 if(!checkout||checkout.jobId!==full.id||typeof checkout.excerpt!=='string')return fail('checkout-source');
 const checks=[...checkout.excerpt.matchAll(/git checkout --progress --force ([a-f0-9]{40})/g)];
 if(checks.length!==1||!merge||checks[0][1]!==merge.sha||!sha(merge.sha)||merge.tree!==priorTree||merge.parents?.length!==2||merge.parents[0]!==base||merge.parents[1]!==expectedPrior)return fail('merge-tree');
 if(!checkout.excerpt.includes('Merge '+expectedPrior+' into '+base))return fail('checkout-parents');
 if(!compare||compare.status!=='ahead'||compare.merge_base_commit!==expectedPrior||compare.behind_by!==0||!positive(compare.total_commits)||compare.total_commits>100||compare.ahead_by!==compare.total_commits||compare.commits?.length!==compare.total_commits||compare.commits.at(-1)!==head||!Array.isArray(compare.files)||!compare.files.length||compare.files.length>=300||compare.files.some(f=>!['modified','added'].includes(f.status)||typeof f.filename!=='string'))return fail('delta-incomplete');
 if(new Set(compare.files.map(f=>f.filename)).size!==compare.files.length)return fail('delta-duplicate');
 return {ok:true,previous:{verified:true,success:true,base,head:expectedPrior},delta:{verified:true,ancestor:true,complete:true,from:expectedPrior,to:head,files:compare.files.map(f=>f.filename)}};
}
