/** LP03 domain probe selection. No newest-file fallback, no full suite. */
import {execFileSync} from 'node:child_process';
import {appendFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const PROBES=['d3','b3','c1','c2','c3','c4'];
const file=id=>'tests/lp-03-'+id+'-browser.mjs';
export function lp03BrowserPlan(changed,exists=()=>true){
 const files=new Set(changed);
 const has=pattern=>[...files].some(p=>pattern.test(p));
 const common=has(/^src\/(?:game|household|simulation|resident-activity-runtime|activity-session|activity-registry|hobby-reading|hobby-content)\.js$/);
 const selected=new Set();
 const add=(...ids)=>ids.forEach(id=>selected.add(id));
 if(common)add(...PROBES);
 if(has(/^src\/(?:music-listening|music-audio|music-movement)\.js$/))add('d3','b3','c1','c2');
 if(has(/^src\/(?:reading-journey|tv-seating)\.js$/))add('d3','b3','c3');
 if(has(/^src\/(?:painting|art-market)\.js$/))add('d3','c4');
 if(has(/^src\/(?:paired-hobby|relationships|social-dynamics)\.js$/))add('d3','b3');
 if(files.has('tests/lp-03-b3-fixture.mjs'))add(...PROBES);
 if(files.has('tests/lp-03-d2-fixture.mjs'))add('d3');
 for(const id of PROBES)if(files.has(file(id)))add(id);
 return PROBES.filter(id=>selected.has(id)&&exists(file(id))).map(file);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const base=process.env.CI_BASE_SHA;
 const changed=/^[0-9a-f]{40}$/.test(base??'')?execFileSync('git',['diff','--name-only',base,'HEAD'],{encoding:'utf8'}).trim().split('\n').filter(Boolean):PROBES.map(file);
 const selected=lp03BrowserPlan(changed,existsSync);
 if(!selected.length)throw Error('LP03 gate requested without a mapped affected browser probe');
 console.log('LP03 affected browser probes: '+selected.join(' '));
 appendFileSync(process.env.GITHUB_OUTPUT,'probes='+selected.join(' ')+'\n');
}
