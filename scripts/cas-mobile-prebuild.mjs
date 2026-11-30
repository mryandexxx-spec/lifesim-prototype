// Run only after verifying the exact published runtime archive.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,unlinkSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assembleLattice,neededGridKeys} from './cas-mobile-lattice.mjs';
const root=resolve(process.argv[2]),dir=resolve(root,'i2/mobile');mkdirSync(dir,{recursive:true});
const {parseGlb,configure,weights,dense}=await import(pathToFileURL(resolve(root,'configure-avatar.mjs')).href);
// Use the production implementation with the pinned standalone engine.
const markerPath=resolve(root,'.seat-marker-build.mjs');
const source=readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'../src/a5-g2-marker.mjs'),'utf8').replace("'playcanvas'","'./build/playcanvas.mjs'").replace("'../a5-preview/configure-avatar.mjs'","'./configure-avatar.mjs'");
writeFileSync(markerPath,source);
let markerModule;
try{markerModule=await import(pathToFileURL(markerPath).href)}finally{unlinkSync(markerPath)}
const {buildSeatReference,transferCompactSeatMarker,transferSeatMarker}=markerModule;
const get=n=>readFileSync(resolve(root,n)),json=n=>JSON.parse(get(n));
const profiles=json('profiles.json'),rig=json('i2/rig.json');
const index={prebuilt:{},lattice:{}},newPaths=[],report={prebuilt:[],lattices:[],parity:0,seatReferences:[],seatParity:0};
const keyFor=(sex,outfit,axes)=>JSON.stringify([sex,outfit,axes]);
const outfits={male:['male_casualsuit02','male_worksuit01'],female:['female_sportsuit01','female_casualsuit02']};
const save=(name,b)=>{writeFileSync(resolve(root,name),b);newPaths.push(name)};
for(const sex of ['male','female']){
 const body=parseGlb(get('i2/'+sex+'-d1.glb')),full=parseGlb(get('i2/'+sex+'-c.glb')),m=full.j.meshes[0];
 const names=m.extras.targetNames,keys=Object.keys(Object.fromEntries(names.filter(x=>/^grid_[012]{3}$/.test(x)&&x!=='grid_111').map(x=>[x,true])));
 assert.equal(keys.length,26,'all nonneutral grid fields');
 const order=['POSITION','NORMAL'],counts=m.primitives.map(p=>Object.fromEntries(order.map(k=>[k,full.j.accessors[p.attributes[k]].count])));
 const meta={names,counts,paths:{}},chunks=new Map();
 for(const key of keys){
  const ix=names.indexOf(key),fields=[];
  for(let i=0;i<m.primitives.length;i++)for(const k of order){
   const a=dense(full,m.primitives[i].targets[ix][k]);
   assert.ok(a instanceof Float32Array&&a.length===counts[i][k]*3,'dense float field');
   fields.push(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
  }
  const bytes=Buffer.concat(fields),path='i2/mobile/'+sex+'-'+key+'.bin';
  save(path,bytes);chunks.set(key,bytes);meta.paths[key]=path;
 }
 index.lattice[sex]=meta;
 report.lattices.push({sex,originalBytes:full.b.byteLength,fieldBytes:[...chunks.values()].reduce((s,a)=>s+a.byteLength,0),fields:keys.length});
 const inputs=new Map(outfits[sex].map(outfit=>[outfit,{garment:parseGlb(get('i2/'+outfit+'-opaque.glb')),coverage:json('i2/'+outfit+'-coverage.json')}]));
 function compare(outfit,axes){
  const base={body,...inputs.get(outfit),rig,sex,axes};
  const expected=configure({...base,lattice:full});
  const lattice=assembleLattice(meta,new Map(neededGridKeys(weights(axes)).map(k=>[k,chunks.get(k)])));
  const actual=configure({...base,lattice});
  assert.equal(Buffer.compare(Buffer.from(expected),Buffer.from(actual)),0,'full/split exact '+sex+' '+outfit+' '+axes);
  const j=parseGlb(actual).j;assert.equal(j.skins[0].joints.length,104);assert.equal(j.meshes[1].weights.length,26);
  report.parity++;return actual;
 }
 // Every grid vertex and representative continuous samples, both outfits.
 for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1])compare(outfits[sex][0],[x,y,z]);
 for(const outfit of outfits[sex])for(const axes of [[.25,0,0],[.5,-.4,.35],[-.65,.3,-.25]])compare(outfit,axes);
 const initial=profiles.find(p=>p.sex===sex&&p.hair===(sex==='male'?'short02':'ponytail01'));
 assert.ok(initial,'initial profile');
 const reference=sex==='female'?[1,-1,0]:[-1,1,0];
 const axesSets=[...new Map([initial.axes,reference].map(a=>[JSON.stringify(a),a])).values()];
 for(const [i,axes] of axesSets.entries())for(const outfit of outfits[sex]){
  const exact=profiles.find(p=>p.sex===sex&&p.outfit===outfit&&p.axes.every((v,n)=>v===axes[n]));
  const actual=compare(outfit,axes);
  let path;
  if(exact)path='models/'+exact.name+'-body.glb';
  else{path='i2/mobile/'+outfit+'-standard-'+i+'.glb';save(path,actual)}
  index.prebuilt[keyFor(sex,outfit,axes)]=path;
  report.prebuilt.push({sex,outfit,axes,path,existing:!!exact,bytes:exact?get(path).length:actual.byteLength});
 }
 const motionMeta=json('runtime/'+sex+'-g2-motion.json'),raw=get('runtime/'+sex+'-g2-motion.bin');
 const bank={meta:motionMeta,tracks:motionMeta.tracks.map(t=>({...t,channels:t.channels.map(c=>({...c,outputData:{data:new Float32Array(raw.buffer.slice(raw.byteOffset+c.output.offset,raw.byteOffset+c.output.offset+c.output.count*4))}}))}))};
 const contact=json('runtime/'+sex+'-g2-seat.json').contact;
 for(const outfit of outfits[sex]){
  const referenceBody=index.prebuilt[keyFor(sex,outfit,reference)],r=get(referenceBody);
  const marker=buildSeatReference(r,bank,contact),path='i2/mobile/'+outfit+'-seat.json';
  const compact=Buffer.from(JSON.stringify(marker));
  assert.ok(compact.length<4000,'compact contact data');
  const roundtrip=JSON.parse(compact);
  for(const a of [r,...[[.25,0,0],[.5,-.4,.35],[-.65,.3,-.25]].map(axes=>compare(outfit,axes))]){
   assert.deepEqual(transferCompactSeatMarker(roundtrip,a,bank,contact),transferSeatMarker(r,a,bank,contact),'exact old/new seat marker '+outfit);
   report.seatParity++;
  }
  save(path,compact);report.seatReferences.push({sex,outfit,path,referenceBody,bytes:compact.length});
 }
}
writeFileSync(resolve(root,'editor-mobile-body-index.mjs'),'export const bodyIndex='+JSON.stringify(index)+';\n');
copyFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'cas-mobile-lattice.mjs'),resolve(root,'editor-mobile-lattice.mjs'));
writeFileSync(resolve(root,'mobile-body-build.json'),JSON.stringify({...report,newPaths},null,2));
console.log('CAS_MOB2B_PARITY',JSON.stringify({cases:report.parity,prebuilt:report.prebuilt,lattices:report.lattices}));
