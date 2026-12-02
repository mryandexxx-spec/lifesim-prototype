import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const base='22e1c26c022694db4bc62d03d8f42c12be163ef7';
const allowed=new Set([
 '.github/workflows/world-02-b0.yml',
 'src/city/catalog.js','src/city/lot-grid.js','src/city/portal-graph.js',
 'tests/fixtures/world-02-b0.json','tests/fixtures/world-02-b0-r4.json','tests/world-02-b0-r4.test.js','tests/world-02-b0.test.js','tests/world-02-b0-native.test.js',
 'diagnostic/world-02-tool-01/b0-boundary.mjs','diagnostic/world-02-tool-01/b0-graph.cjs',
 'diagnostic/world-02-tool-01/lock-gate.mjs','diagnostic/world-02-tool-01/package.json',
 'scripts/world-02-b0-native-entry.mjs'
]);
const changed=execFileSync('git',['diff','--name-only',base,'HEAD'],{cwd:root,encoding:'utf8'}).trim().split('\n');
assert.deepEqual([...changed].sort(),[...allowed].sort(),'B0 changed-path scope');
const temp=mkdtempSync(join(tmpdir(),'world-b0-baseline-'));
const direct="import {BUILD_LOT} from './src/construction.js'; import {outdoorCellCenter} from './src/lot-surface.js'; console.log(JSON.stringify({bounds:BUILD_LOT,cell:outdoorCellCenter(0)}));";
const household="import './src/household.js'; "+direct;
function run(cwd,source){
 const r=spawnSync(process.execPath,['--input-type=module','-e',source],{cwd,encoding:'utf8',timeout:20000,maxBuffer:1024*1024});
 if(r.error)throw r.error;
 const err=r.stderr.match(/(?:ReferenceError|TypeError|SyntaxError|Error): [^\r\n]*/)?.[0]??null;
 return {exit:r.status,signal:r.signal,stdout:r.stdout.trim(),error:err};
}
try{
 const archive=execFileSync('git',['archive','--format=tar',base,'src','package.json'],{cwd:root,maxBuffer:64*1024*1024});
 execFileSync('tar',['-xf','-','-C',temp],{input:archive});
 const results={baseline:{direct:run(temp,direct),household:run(temp,household)},candidate:{direct:run(root,direct),household:run(root,household)}};
 console.log('WORLD_B0_NATIVE_ENTRY '+JSON.stringify(results));
 assert.deepEqual(results.candidate,results.baseline,'existing native module entry behavior changed');
 assert.equal(results.baseline.household.exit,0,'native household-first entry must initialize');
 assert.equal(results.candidate.household.exit,0);
 assert.deepEqual(JSON.parse(results.candidate.household.stdout),{bounds:{minX:-9,maxX:23,minZ:-12,maxZ:12},cell:{x:-8.75,z:-11.75}});
 if(results.baseline.direct.exit!==0)assert.match(results.baseline.direct.error??'',/ReferenceError: Cannot access 'OUTDOORS_SCHEMA' before initialization/);
}finally{rmSync(temp,{recursive:true,force:true});}
