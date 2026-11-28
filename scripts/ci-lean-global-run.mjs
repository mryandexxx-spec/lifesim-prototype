// Trusted-base iteration executor. No caller-supplied shell command or release authority.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,appendFileSync,lstatSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export const IMPACT_FLAGS=Object.freeze(["release_gate","browser","parcel_editor","cas_inventory","cas_baseline","cas_hud","cas_soak","qsk_02","cas_modular","cas_alex","cas_styles","cas_cc0","cas_c3","e5","fixture_motion","integration_qa","micro_ux","load_truth","fridge_ux","grill_r1","career_shifts","phone_platform","fandom_tv","fandom_phone","fandom_r2a","fandom_r2b","fandom_r2c"]);
export function validatePlan(p,root=process.cwd()){
 assert.equal(p?.mode,'iteration-global');assert.equal(p.releaseEvidence,false);assert.equal(p.preserveDomainGates,true);
 assert.equal(p.full,'milestone');assert.equal(p.smoke,true);
 const safe=(file,regex)=>typeof file==='string'&&regex.test(file)&&lstatSync(join(root,file)).isFile();
 assert.ok(Array.isArray(p.tests)&&p.tests.length>0&&new Set(p.tests).size===p.tests.length);
 assert.ok(p.tests.every(f=>safe(f,/^tests\/[a-zA-Z0-9][\w.-]*\.test\.js$/)),'invalid suite');
 const allTests=readdirSync(join(root,'tests')).filter(f=>f.endsWith('.test.js'));
 assert.ok(p.tests.length<allTests.length,'complete suite is not an iteration; explicit full approval required');
 assert.ok(Array.isArray(p.changed)&&p.changed.length>0&&new Set(p.changed).size===p.changed.length);
 assert.ok(p.changed.every(f=>safe(f,/^(?:src|tests)\/[a-zA-Z0-9][\w.-]*\.(?:js|mjs)$/)),'invalid change');
 assert.equal(p.flags?.release_gate,false);assert.equal(p.flags?.browser,true);
 assert.deepEqual(Object.keys(p.flags).sort(),[...IMPACT_FLAGS].sort(),'impact flags mismatch');
 for(const f of IMPACT_FLAGS)assert.equal(typeof p.flags[f],'boolean',f);
 return IMPACT_FLAGS.map(f=>f+'='+p.flags[f]+'\n').join('')+'milestone_gate=false\n';
}
export function runPlan(p,{cwd=process.cwd(),output=process.env.GITHUB_OUTPUT}={}){
 const lines=validatePlan(p,cwd);
 const env={...process.env};delete env.GITHUB_OUTPUT;delete env.GITHUB_ENV;
 const run=args=>{const r=spawnSync(process.execPath,args,{cwd,env,stdio:'inherit'});assert.equal(r.status,0,'iteration command failed: '+args[0]);};
 for(const file of [...new Set([...p.changed,'src/game.js','sw.js'])])run(['--check',file]);
 console.log('CI-LEAN D5 iteration domains:',p.domains.join(','),'selected files:',p.tests.length);
 run(['--test',...p.tests]);
 if(output)appendFileSync(output,lines);
 console.log('CI-LEAN D5 explicit draft iteration; NOT release evidence');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))runPlan(JSON.parse(readFileSync(process.argv[2],'utf8')));
