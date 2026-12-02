import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const raw=readFileSync(new URL('./package-lock.json',import.meta.url));
const lock=JSON.parse(raw);
const packages=Object.entries(lock.packages).filter(([k])=>k);
assert.ok(packages.length>=3);
for(const [path,p] of packages){
 assert.ok(p.resolved?.startsWith('https://registry.npmjs.org/'),path);
 assert.ok(/^sha512-/.test(p.integrity),path);
 assert.ok(!p.hasInstallScript,path+' install script');
}
for(const [name,version] of Object.entries({ajv:'8.20.0','fast-check':'4.11.0',playwright:'1.56.1'})){
 assert.equal(lock.packages['node_modules/'+name].version,version);
}
console.log(JSON.stringify({kind:'lock',sha256:createHash('sha256').update(raw).digest('hex'),packages:packages.map(([path,p])=>({path,version:p.version,integrity:p.integrity,license:p.license,engines:p.engines}))}));
