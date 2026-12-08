import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const stage=resolve(process.argv[2]),out=resolve(process.argv[3]);
const {parseGlb,dense,configure}=await import(pathToFileURL(resolve(stage,'editor-configure-avatar.mjs')).href);
const {prepareWardrobe}=await import(pathToFileURL(resolve(stage,'wardrobe-compose.mjs')).href);
const sha=b=>createHash('sha256').update(b).digest('hex');
const receipt=b=>({bytes:b.byteLength,sha256:sha(b)});
const read=p=>readFileSync(resolve(stage,p));
const checked=d=>{const b=read(d.path);assert.deepEqual(receipt(b),{bytes:d.bytes,sha256:d.sha256},d.path);return b};
const manifest=JSON.parse(read('wardrobe-items.json')),family=manifest.families.male;
const body=parseGlb(checked(family.body)),lattice=parseGlb(checked(family.lattice)),rig=JSON.parse(checked(family.rig));
const ids={base:'w10_mid_sleeve_r2',navy:'male_mid_sleeve_navy01',cream:'male_mid_sleeve_cream01',burgundy:'male_mid_sleeve_burgundy01'};
const tops=Object.fromEntries(Object.entries(ids).map(([k,id])=>[k,parseGlb(checked(manifest.sources[id].garment))]));
const profiles=[['000',[-1,-1,-1]],['111',[0,0,0]],['222',[1,1,1]],['offgrid',[.45,-.35,.2]]];
const bottoms=['male_casualsuit02','male_elegantsuit01','male_jeans_indigo01','male_trousers_sand01'];
const models=resolve(stage,'w10-models');mkdirSync(models,{recursive:true});
const cases=[],rows=[];
function geometry(g){
 const r=[];for(const m of g.j.meshes)for(const p of m.primitives){
  const one=i=>{const a=dense(g,i);return receipt(new Uint8Array(a.buffer,a.byteOffset,a.byteLength))};
  r.push({indices:one(p.indices),attributes:Object.fromEntries(Object.entries(p.attributes).sort().map(([k,v])=>[k,one(v)])),targets:(p.targets??[]).map(t=>Object.fromEntries(Object.entries(t).sort().map(([k,v])=>[k,one(v)])))});
 }
 return r;
}
for(const [i,[profile,axes]] of profiles.entries())for(const [j,bottom] of bottoms.entries()){
 const lower=parseGlb(checked(manifest.sources[bottom].garment)),pair={profile,axes,bottom,models:{}};
 let expected,coverage;
 for(const [label,top] of Object.entries(tops)){
  const inputs=prepareWardrobe({body,upper:top,lower,manifest,selection:{schema:1,upper:ids[label],lower:bottom},sex:'male'});
  if(label==='base')coverage=inputs.coverage.indices;else assert.deepEqual(inputs.coverage.indices,coverage,'same assembled skin mask');
  const bytes=configure({body,lattice,rig,sex:'male',axes,...inputs}),g=parseGlb(bytes);
  assert.equal(g.j.skins.length,1);assert.equal(g.j.skins[0].joints.length,104);assert.equal(g.j.meshes[1].extras.targetNames.length,26);
  const prims=g.j.meshes[1].primitives;assert.equal(prims.length,2);
  assert.equal(g.j.accessors[prims[0].indices].count,5832);assert.equal(g.j.accessors[prims[1].indices].count,manifest.sources[bottom].parts.lower.triangles*3);
  const geo=geometry(g);
  if(label==='base')expected=geo;else assert.deepEqual(geo,expected,'configured geometry/weights/morphs exact '+label);
  rows.push({profile,bottom,label,...receipt(bytes)});
  // One profile per lower covers all four lower/contact sources for ART.
  if(i===j){
   const file=profile+'-'+bottom+'-'+label+'.glb';writeFileSync(resolve(models,file),bytes);
   const parents=new Map(g.j.nodes.flatMap((n,i)=>(n.children||[]).map(c=>[c,i]))),path=i=>parents.has(i)?[...path(parents.get(i)),g.j.nodes[i].name]:[g.j.nodes[i].name];
   pair.models[label]={file:'w10-models/'+file,...receipt(bytes),paths:Object.fromEntries(g.j.skins[0].joints.map(i=>[g.j.nodes[i].name,path(i)]))};
  }
 }
 if(i===j)cases.push(pair);
}
assert.equal(rows.length,64);assert.equal(cases.length,4);
writeFileSync(resolve(stage,'w10-cases.json'),JSON.stringify(cases));writeFileSync(resolve(out,'qualification.json'),JSON.stringify({rows,cases:cases.length,configured:64,newConfigured:48,geometryParity:true},null,2));
console.log('W10_TEXTILES_CONFIGURED_PASS',JSON.stringify({newPairs:12,newConfigured:48,controlConfigured:16,renderCases:4,geometryParity:true}));
