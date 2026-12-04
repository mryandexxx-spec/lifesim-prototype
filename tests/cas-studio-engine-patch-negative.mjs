/** Actual pinned distribution negative controls; isolated temporary copies only. */
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const script=resolve('scripts/patch-playcanvas-skin.mjs');
const original=readFileSync('node_modules/playcanvas/build/playcanvas.mjs');
const pkg=JSON.parse(readFileSync('node_modules/playcanvas/package.json','utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(pkg.version,'2.24.1');
assert.equal(hash(original),'d250b142cf1dfae5e114b5762e1484381df8c4a90c2227507f22712382b927ef');
const root=mkdtempSync(join(tmpdir(),'studio-engine-patch-'));
try{
 const meta=join(root,'node_modules/playcanvas/package.json'),bundle=join(root,'playcanvas.mjs');
 mkdirSync(join(root,'node_modules/playcanvas'),{recursive:true});
 function run(version,bytes,expected){
  writeFileSync(meta,JSON.stringify({...pkg,version}));writeFileSync(bundle,bytes);
  const r=spawnSync(process.execPath,[script,bundle],{cwd:root,encoding:'utf8'});
  assert.equal(r.error,undefined);
  if(expected){assert.notEqual(r.status,0);assert.match(r.stderr,expected);assert.deepEqual(readFileSync(bundle),bytes,'failed patch must not mutate bytes');}
  else {assert.equal(r.status,0,r.stderr);assert.equal(hash(readFileSync(bundle)),'93350c8b02595872b6efc975185ceb4544e890122a2169b5f423fe51b9c80994');}
 }
 run('2.24.0',original,/2\.24\.1/);
 run(pkg.version,Buffer.concat([original,Buffer.from('\n// drift\n')]),/unmodified pinned distribution/);
 const anchor='data2.meshInstance.skinInstance = SkinInstanceCache.createCachedSkinInstance(data2.meshInstance.mesh.skin, data2.rootBone, data2.entity);';
 const source=original.toString('utf8');assert.equal(source.split(anchor).length,2);
 run(pkg.version,Buffer.from(source.replace(anchor,'/* removed audited acquisition */')),/unmodified pinned distribution/);
 run(pkg.version,original,null);
 const derivative=readFileSync(bundle);run(pkg.version,derivative,/unmodified pinned distribution/);
 console.log('STUDIO_ENGINE_PATCH_NEGATIVE_PASS',JSON.stringify({wrongVersion:true,wrongBytes:true,missingAnchorRejectedByHash:true,alreadyPatched:true,exactDerivative:true,unchangedOnFailure:true}));
}finally{rmSync(root,{recursive:true,force:true});}
