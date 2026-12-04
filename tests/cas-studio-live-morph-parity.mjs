/** Exact stage-derived nine-target basis vs immutable I2 composer. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]||'a5-preview');
const {prepare,axisBlend}=await import(pathToFileURL(resolve(root,'studio-live-morph.mjs')).href);
const {configure,parseGlb,dense}=await import(pathToFileURL(resolve(root,'configure-avatar.mjs')).href);
const read=n=>readFile(resolve(root,n)),glb=async n=>parseGlb(await read(n)),json=async n=>JSON.parse(await read(n));
const rig=await json('i2/rig.json');
const fetcher=async path=>new Response(await read(path));
let cases=0,maxError=0,maxExtra=0,maxFields=0;
for(const sex of ['male','female']){
 const body=await glb('i2/'+sex+'-d1.glb'),lattice=await glb('i2/'+sex+'-c.glb');
 for(const outfit of sex==='male'?['male_casualsuit02','male_worksuit01']:['female_casualsuit02','female_sportsuit01']){
  const garment=await glb('i2/'+outfit+'-opaque.glb'),coverage=await json('i2/'+outfit+'-coverage.json');
  const make=axes=>configure({body,lattice,garment,coverage,rig,sex,axes});
  for(const origin of [[0,0,0],[.5,-.4,.35]]){
   const q={bytes:make(origin)},prepared=await prepare(q,{sex,axes:origin,outfitId:outfit},fetcher),p=parseGlb(prepared.bytes),m=p.j.meshes[0],names=m.extras.targetNames;
   assert.equal(prepared.budget.targets,9);assert.ok(prepared.budget.extraBytes<3500000);maxExtra=Math.max(maxExtra,prepared.budget.extraBytes);maxFields=Math.max(maxFields,prepared.budget.fields);
   assert.equal(names.filter(n=>n.startsWith('studio_axis')).length,9);
   for(let axis=0;axis<3;axis++)for(const value of [-1,-.73,0,.62,1]){
    const axes=origin.slice();axes[axis]=value;
    const blend=axisBlend(origin,axes),ref=parseGlb(make(axes)),rm=ref.j.meshes[0];
    for(let i=0;i<m.primitives.length;i++)for(const k of ['POSITION','NORMAL']){
     const baked=dense(p,m.primitives[i].targets[names.indexOf('body_baked')][k]),expected=dense(ref,rm.primitives[i].targets[rm.extras.targetNames.indexOf('body_baked')][k]);
     const fields=Object.entries(blend.body).map(([n,w])=>[dense(p,m.primitives[i].targets[names.indexOf(n)][k]),w]);
     assert.equal(baked.length,expected.length);
     for(let j=0;j<baked.length;j++){
      const actual=fields.reduce((v,[a,w])=>v+a[j]*w,baked[j]),error=Math.abs(actual-expected[j]);maxError=Math.max(error,maxError);assert.ok(error<1e-6,sex+' '+outfit+' '+k+' '+axes+' '+error);
     }
    }
    const garment=ref.j.meshes[1];assert.ok(garment.extras.targetNames.every((n,i)=>Math.abs(garment.weights[i]-(blend.garment[n]??0))<1e-10));
    cases++;
   }
   assert.throws(()=>axisBlend(origin,[origin[0]===1?-1:1,origin[1]===1?-1:1,origin[2]]),/single axis/);
  }
 }
}
assert.equal(cases,120);console.log('STUDIO_MORPH_BASIS_PASS',JSON.stringify({cases,maxError,maxExtra,maxFields}));
