// Exact frozen baseline and an ephemeral one-expression source patch.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const dir='diagnostic/world-02-geo-p1',file='src/navigation.js';
const old=readFileSync(file,'utf8');
const anchor='gridWalkable[indexOf(x,z)] = isWalkable(p.x,p.z) ? 1 : 0;';
const replacement='gridWalkable[indexOf(x,z)] = canWalk(p.x,p.z,FURNITURE) ? 1 : 0;';
assert.equal(old.split(anchor).length,2);
const hash=x=>createHash('sha256').update(x).digest('hex');
const run=(args,timeout=90000)=>{const p=spawnSync(process.execPath,args,{encoding:'utf8',timeout,maxBuffer:16*1024*1024});if(p.error)throw p.error;return p;};
const imports=['household.js','navigation.js','construction.js','lot-surface.js','gardening.js','pool-topology.js','pool-equipment.js'];
function entry(files){return run(['--input-type=module','-e',files.map(f=>"await import('./src/"+f+"')").join(';')],15000);}
for(const f of imports){const p=entry([f]);console.log(JSON.stringify({kind:'baseline-entry',file:f,status:p.status,error:p.stderr.slice(0,500)}));
 if(['household.js','navigation.js','construction.js'].includes(f))assert.equal(p.status,0,p.stderr);
 if(f==='lot-surface.js'){assert.notEqual(p.status,0);assert.match(p.stderr,/Cannot access 'OUTDOORS_SCHEMA' before initialization/);}
}
function probe(){const r=run([dir+'/probe.mjs']);assert.equal(r.status,0,r.stderr);const value=JSON.parse(r.stdout);assert.ok(value.legacyRoutes.length>20&&value.mixedRoutes.length===6);return {out:r.stdout,metrics:r.stderr};}
const baseline=probe();console.log(JSON.stringify({kind:'baseline-output',sha256:hash(baseline.out),bytes:Buffer.byteLength(baseline.out),metrics:JSON.parse(baseline.metrics)}));
try{
 const patched=old.replace(anchor,replacement);assert.notEqual(patched,old);
 assert.equal(patched.replace(replacement,anchor),old);writeFileSync(file,patched);
 for(const files of [...imports.map(x=>[x]),['lot-surface.js','navigation.js'],['navigation.js','lot-surface.js'],['gardening.js','household.js'],['household.js','gardening.js']]){
  const p=entry(files);console.log(JSON.stringify({kind:'candidate-entry',files,status:p.status,error:p.stderr.slice(0,500)}));assert.equal(p.status,0,p.stderr);
 }
 const candidate=probe();assert.equal(candidate.out,baseline.out,'exact native waypoint/grid parity');
 console.log(JSON.stringify({kind:'candidate-output',sha256:hash(candidate.out),bytes:Buffer.byteLength(candidate.out),metrics:JSON.parse(candidate.metrics)}));
 const v=JSON.parse(candidate.out);console.log(JSON.stringify({kind:'parity',legacyRoutes:v.legacyRoutes.length,legacyGrid:v.legacyGrid,dynamicGrid:v.dynamicGrid,centers:3072,centersHash:v.centersHash,mixedRoutes:v.mixedRoutes.length,mixedFixtureHash:v.mixedFixtureHash,exact:true}));
 const tests=['navigation','f5a-navigation','lot-a','pool-dry-navigation','a5-cas-fix-pool-route','lot-e0-mixed-world','world-02-b0-native'].map(x=>'tests/'+x+'.test.js');
 const t=run(['--test',...tests],180000);process.stdout.write(t.stdout);process.stderr.write(t.stderr);assert.equal(t.status,0,'affected native tests failed');
}finally{writeFileSync(file,old);assert.equal(readFileSync(file,'utf8'),old);}
