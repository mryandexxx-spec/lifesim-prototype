import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
const raw=readFileSync(new URL('./package-lock.json',import.meta.url));
const lock=JSON.parse(raw);
assert.equal(createHash('sha256').update(raw).digest('hex'),'ea22c871056b81d22b232c7a952844b3ff83b7cc30eb5cba9d6d29c17426fa7c','resolved dependency lock drift from R2');
const packages=Object.entries(lock.packages).filter(([k])=>k);
assert.ok(packages.length>=3);
for(const [path,p] of packages){
 assert.ok(p.resolved?.startsWith('https://registry.npmjs.org/'),path);
 assert.ok(/^sha512-/.test(p.integrity),path);
 // Playwright declares optional macOS-only fsevents. It is not executable
 // on this Linux runner, and npm ci also omits optional packages and scripts.
 const excludedDarwin=path==='node_modules/fsevents'&&p.optional===true&&
  Array.isArray(p.os)&&p.os.length===1&&p.os[0]==='darwin'&&process.platform==='linux';
 assert.ok(!p.hasInstallScript||excludedDarwin,path+' install script');
}
const pinned={
 ajv:['8.20.0','sha512-Thbli+OlOj+iMPYFBVBfJ3OmCAnaSyNn4M1vz9T6Gka5Jt9ba/HIR56joy65tY6kx/FCF5VXNB819Y7/GUrBGA=='],
 'fast-check':['4.11.0','sha512-V4Uc238rhQOdQlc+Gz7JG6SGBtrWnWL8d/6RyiBeCMcNKMhF6DZ0KkAVHJSyNV5r4lA0PmIpZ6iRpTVoz4qjoA=='],
 playwright:['1.56.1','sha512-aFi5B0WovBHTEvpM3DzXTUaeN6eN0qWnTkKx4NQaH4Wvcmc153PdaY2UBdSYKaGYw+UyWXSVyxDUg5DoPEttjw==']
};
for(const [name,[version,integrity]] of Object.entries(pinned)){
 const entry=lock.packages['node_modules/'+name];
 assert.equal(entry.version,version);assert.equal(entry.integrity,integrity);
}
if(process.argv.includes('--installed')){
 assert.equal(existsSync(new URL('./node_modules/fsevents',import.meta.url)),false);
 for(const name of Object.keys(pinned))assert.ok(existsSync(new URL('./node_modules/'+name,import.meta.url)),name);
}
console.log(JSON.stringify({kind:'lock',sha256:createHash('sha256').update(raw).digest('hex'),packages:packages.map(([path,p])=>({path,version:p.version,integrity:p.integrity,license:p.license,engines:p.engines}))}));
