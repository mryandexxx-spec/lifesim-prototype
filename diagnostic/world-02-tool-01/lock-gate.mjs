import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const raw=readFileSync(new URL('./package-lock.json',import.meta.url));
const lock=JSON.parse(raw);
assert.equal(createHash('sha256').update(raw).digest('hex'),'22a06141782b39577fcc5d3a6774264a68a6b3c1551d8c9445c7e930d41a58da','qualified lock drift');
const pins={"typescript":"5.9.3","dependency-cruiser":"18.9.0","@ast-grep/cli-linux-x64-gnu":"0.51.3"};
const entries=Object.entries(lock.packages).filter(([k])=>k);
const approved=new Set(['MIT','ISC','BSD-2-Clause','BSD-3-Clause','Apache-2.0','0BSD','CC0-1.0','BlueOak-1.0.0','(MIT OR CC0-1.0)','(MIT AND Zlib)']);
for(const [path,p] of entries){
 assert.ok(p.resolved?.startsWith('https://registry.npmjs.org/'),path+' registry');
 assert.ok(/^sha512-/.test(p.integrity),path+' integrity');
 assert.ok(!p.hasInstallScript,path+' lifecycle script');
 assert.ok(approved.has(p.license),path+' licence '+p.license);
}
for(const [name,version] of Object.entries(pins))assert.equal(lock.packages['node_modules/'+name]?.version,version);
console.log(JSON.stringify({kind:'lock',sha256:createHash('sha256').update(raw).digest('hex'),packages:entries.length,direct:Object.fromEntries(Object.keys(pins).map(name=>{const e=lock.packages['node_modules/'+name];return [name,{version:e.version,integrity:e.integrity,license:e.license,engines:e.engines}]})),licenses:[...new Set(entries.map(([,p])=>p.license))]}));
