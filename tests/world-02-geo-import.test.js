// WORLD-02 GEO-P1: actual independent entry orders and frozen native route/grid parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const run=args=>spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',timeout:90000,maxBuffer:16*1024*1024});
test('native navigation static grid is independent of ESM entry evaluation order',()=>{
 const modules=['household.js','navigation.js','construction.js','lot-surface.js','gardening.js','pool-topology.js','pool-equipment.js'];
 for(const files of [...modules.map(x=>[x]),['lot-surface.js','navigation.js'],['navigation.js','lot-surface.js'],['gardening.js','household.js'],['household.js','gardening.js']]){
  const p=run(['--input-type=module','-e',files.map(f=>"await import('./src/"+f+"')").join(';')]);
  assert.ifError(p.error);assert.equal(p.status,0,files.join(' -> ')+'\n'+p.stderr);
 }
});
test('unchanged legacy and dynamic route/grid parity for native starter world',()=>{
 const p=run(['tests/world-02-geo-import-fixture.mjs']);
 assert.ifError(p.error);assert.equal(p.status,0,p.stderr);
 const value=JSON.parse(p.stdout);
 assert.equal(value.legacyRoutes.length,400);
 assert.equal(value.mixedRoutes.length,6);
 assert.equal(value.dynamicGrid.nx*value.dynamicGrid.nz,16060);
 assert.equal(Buffer.byteLength(p.stdout),23534);
 assert.equal(createHash('sha256').update(p.stdout).digest('hex'),'58fcfa0cbaa6c4cd5590074918200d2b88ac196ed4b33e4585f7b170a2d14576');
});
