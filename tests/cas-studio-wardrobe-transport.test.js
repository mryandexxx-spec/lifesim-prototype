/** Transport bytes only; native ART, geometry and runtime have separate gates. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('wardrobe batch transport verifies exact bytes and rejects invalid packages before staging',()=>{
 const result=spawnSync('python3',[fileURLToPath(new URL('./test_cas_wardrobe_transport.py',import.meta.url))],{
  cwd:fileURLToPath(new URL('../',import.meta.url)),
  encoding:'utf8',
  timeout:30000
 });
 assert.ifError(result.error);
 assert.equal(result.status,0,[result.stdout,result.stderr].filter(Boolean).join('\n'));
});
