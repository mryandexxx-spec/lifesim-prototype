/** Exact frozen source differential: same candidate fixture/test in two
 * isolated Node processes, complete per-tick serialized state and events.
 * Invoked only by the B2 qualification workflow, not ordinary test runs. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// R5 proved parity against 80f240500ddb862eedc81993d91885f04a581c28 (CI 47561647831).
// Wardrobe changes alter the fixture input schema: isolate B2 against the
// exact current main, retaining the original R5 evidence in its frozen run.
const base='ee519be91b0d5bb0f27b42cab28e7129b6dba359',path='tests/world-02-b2-phases.test.js';
const temp=mkdtempSync(join(tmpdir(),'world-b2-exact-'));
const run=cwd=>{
 const raw=execFileSync(process.execPath,['--test',path],{cwd,encoding:'utf8',maxBuffer:16*1024*1024,timeout:120000});
 const rows=raw.split('\n').filter(l=>l.startsWith('# {"kind":"B2_EXACT_TRACE"')).map(l=>JSON.parse(l.slice(2)));
 assert.equal(rows.length,16,'seven paired scenarios and two CAS-only homes');
 assert.equal(new Set(rows.map(r=>r.label+':'+r.mode)).size,16);
 return rows;
};
try{
 assert.equal(execFileSync('git',['rev-parse',base+'^{commit}'],{encoding:'utf8'}).trim(),base);
 const archive=execFileSync('git',['archive',base,'src','package.json'],{maxBuffer:64*1024*1024});
 execFileSync('tar',['-xf','-','-C',temp],{input:archive});
 mkdirSync(join(temp,'tests'));copyFileSync(path,join(temp,path));
 const before=run(temp),after=run(process.cwd());
 assert.deepEqual(after,before,'exact old/candidate traces (no timing values)');
 console.log('WORLD_B2_EXACT_DIFFERENTIAL_PASS',JSON.stringify({base,head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),traces:after.length,steps:after.reduce((n,r)=>n+r.ticks,0),events:after.reduce((n,r)=>n+r.events.length,0)}));
}finally{rmSync(temp,{recursive:true,force:true});}
