/** W04 qualification of the actual modular compiler against frozen old assets.
 * Runs only in the public build. Does not alter source, masks, fitting or poses.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {SOURCE_GOLDEN,LOWER_PART_GOLDEN,SUPPORTED_PAIR_GOLDEN,W08_HOLDS} from '../tests/cas-studio-wardrobe-cases.mjs';
const root=resolve(process.argv[2]),scriptRoot=dirname(fileURLToPath(import.meta.url)),started=performance.now();
const sha=b=>createHash('sha256').update(b).digest('hex'),receipt=b=>({bytes:b.byteLength,sha256:sha(b)});
const read=p=>readFileSync(resolve(root,p)),parseJSON=p=>JSON.parse(read(p));
const {parseGlb,configure,dense}=await import(pathToFileURL(resolve(root,'editor-configure-avatar.mjs')).href);
const {composeFootwear}=await import(pathToFileURL(resolve(root,'footwear-compose.mjs')).href);
const {resolveWardrobe,prepareWardrobe,wardrobeCacheIdentity}=await import(pathToFileURL(resolve(root,'wardrobe-compose.mjs')).href);
const {compatibleWardrobe,wardrobeSelection}=await import(pathToFileURL(resolve(scriptRoot,'../src/cas-wardrobe-catalog.mjs')).href);
const manifestRaw=read('wardrobe-items.json'),manifest=JSON.parse(manifestRaw),rig=parseJSON('i2/rig.json');
const frozen=[
 {sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02',name:'female_mix_sport_casual',garment:{bytes:5872020,sha256:'3288897a3be15d5b5757816ff00ef0180eff6ada3350e7df9fab9c738928e979'},coverage:{bytes:407537,sha256:'de03c60e04760976ed669eb082481c395de54deabc953e356de279728811b2c7'},indices:[5172,8892]},
 {sex:'male',upper:'male_elegantsuit01',lower:'male_casualsuit02',name:'male_mix_elegant_casual',garment:{bytes:9714176,sha256:'e03a9ae105f53de010e8ec2ef387547c1983073228d093a40da0c74858c8a4e3'},coverage:{bytes:338804,sha256:'fad2a01b8d89165add1c926b9eef1d741ce3a293136f24563c11d325f655a22c'},indices:[36990,5136]},
 {sex:'male',upper:'male_casualsuit02',lower:'male_elegantsuit01',name:'male_mix_casual_elegant',garment:{bytes:9606076,sha256:'c7fb456c4379c8158930d45351c963d392b0aacc404a764d8347120c2ca89356'},coverage:{bytes:343381,sha256:'e04d9244e0e236ba989be7a81b757818190b693a238003bc1d2236d15aee4c2e'},indices:[7224,7878]}
];
const sourcePins={
 male_casualsuit02:{bytes:3236236,sha256:'886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf'},
 male_elegantsuit01:{bytes:6336052,sha256:'a5f4840fd8cc2e251826a3f28a3bb0c316eac0e9a010cf14877512c88250f18f'},
 female_casualsuit02:{bytes:3678512,sha256:'c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8'},
 female_sportsuit01:{bytes:2164204,sha256:'eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271'}
};
const bodyCache=new Map(),latticeCache=new Map(),sourceCache=new Map(),shoeCache=new Map();
const body=sex=>{if(!bodyCache.has(sex))bodyCache.set(sex,parseGlb(read('i2/'+sex+'-d1.glb')));return bodyCache.get(sex)};
const lattice=sex=>{if(!latticeCache.has(sex))latticeCache.set(sex,parseGlb(read('i2/'+sex+'-c.glb')));return latticeCache.get(sex)};
const source=id=>{
 if(!sourceCache.has(id)){
  const pin=SOURCE_GOLDEN[id];assert.ok(pin,'independent source golden '+id);
  const bytes=read(pin.path);assert.deepEqual(receipt(bytes),{bytes:pin.bytes,sha256:pin.sha256},'independent original source '+id);
  sourceCache.set(id,parseGlb(bytes));
 }
 return sourceCache.get(id);
};
const shoes=(sex,id)=>{
 const key=sex+'_'+id;
 if(!shoeCache.has(key))shoeCache.set(key,[parseGlb(read('footwear/'+key+'.glb')),parseJSON('footwear/'+key+'-coverage.json')]);
 return shoeCache.get(key);
};
const pairs=[],sameSource=[],legacyProtocol=[],negativeControls=[],cacheNegatives=[],metrics=[],samples=[];
const jsonCopy=v=>JSON.parse(JSON.stringify(v));
const canonicalJSON=v=>JSON.parse(JSON.stringify(v)); // glTF JSON numeric -0 and 0 serialize identically in configure().
for(const [id,pin] of Object.entries(sourcePins)){
 const entry=manifest.sources[id];assert.ok(entry,'declared baseline item');
 assert.deepEqual({bytes:entry.garment.bytes,sha256:entry.garment.sha256},pin,'descriptor source pin');
 const selection={base:{sex:entry.sex,outfitId:id},slots:{upper:{model:id},lower:{model:id}}};
 assert.equal(wardrobeSelection(selection),null,'same-source must use original path');
 assert.equal(compatibleWardrobe(entry.sex,id,id),true);
 source(id);
 const coverage=read(entry.coverage.path);
 assert.deepEqual(receipt(coverage),{bytes:entry.coverage.bytes,sha256:entry.coverage.sha256},'original full mask identity');
 sameSource.push({sex:entry.sex,upper:id,lower:id,mode:'original',garment:pin,coverage:receipt(coverage),wardrobeRequest:null});
}
let negativeFixture;
for(const test of frozen){
 const selection={schema:1,upper:test.upper,lower:test.lower},sex=test.sex;
 assert.equal(compatibleWardrobe(sex,test.upper,test.lower),true);
 const plan=resolveWardrobe(manifest,sex,test.lower,selection);
 const inputs={body:body(sex),upper:source(test.upper),lower:source(test.lower),manifest,selection,sex};
 const actual=prepareWardrobe(inputs),oldBytes=read('i2/'+test.name+'-opaque.glb'),oldMaskBytes=read('i2/'+test.name+'-coverage.json');
 assert.deepEqual(receipt(oldBytes),test.garment,'frozen legacy pair artifact');
 assert.deepEqual(receipt(oldMaskBytes),test.coverage,'frozen legacy mask artifact');
 const oldGarment=parseGlb(oldBytes),oldCoverage=JSON.parse(oldMaskBytes);
 assert.deepEqual(canonicalJSON(actual.garment.j),canonicalJSON(oldGarment.j),'entire garment JSON value parity '+test.name);
 assert.equal(Buffer.compare(Buffer.from(actual.garment.b),Buffer.from(oldGarment.b)),0,'entire original buffers and selected indices '+test.name);
 assert.deepEqual(actual.coverage,oldCoverage,'exact conservative body mask '+test.name);
 assert.deepEqual(actual.garment.j.meshes[0].primitives.map(p=>actual.garment.j.accessors[p.indices].count),test.indices,'independent selected garment indices');
 // Exercise the exact old worker input, then the normalized plan used by the
 // production worker. No old mixed URL is part of this source-only path.
 const previousPlan=resolveWardrobe(manifest,sex,test.lower,test.name);
 assert.deepEqual(previousPlan.selection,selection,'old W03 wire alias '+test.name);
 assert.equal(wardrobeCacheIdentity(manifest,previousPlan,null),wardrobeCacheIdentity(manifest,plan,null),'old/new protocol cache identity '+test.name);
 const previousInput=prepareWardrobe({...inputs,selection:previousPlan.selection});
 assert.deepEqual(canonicalJSON(previousInput.garment.j),canonicalJSON(actual.garment.j),'old protocol garment values');
 assert.equal(Buffer.compare(Buffer.from(previousInput.garment.b),Buffer.from(actual.garment.b)),0,'old protocol garment buffers');
 assert.deepEqual(previousInput.coverage,actual.coverage,'old protocol body mask');
 legacyProtocol.push({alias:test.name,sex,base:test.lower,selection:previousPlan.selection,modularParity:true,cacheIdentityEqual:true});
 const axesCases=[sex==='female'?[1,-1,0]:[-1,1,0],[-1,-1,-1],[1,1,1],[.5,-.4,.35]];
 const footwear=sex==='female'?[null,'mary_jane','ballet']:[null,'sneakers'];
 for(const axes of axesCases){
  const common={body:body(sex),lattice:lattice(sex),rig,sex,axes};
  const oldInputs={...common,garment:oldGarment,coverage:oldCoverage},newInputs={...common,...actual};
  for(const shoe of footwear){
   const oldBody=shoe?composeFootwear(oldInputs,...shoes(sex,shoe)):configure(oldInputs);
   const newBody=shoe?composeFootwear(newInputs,...shoes(sex,shoe)):configure(newInputs);
   assert.equal(Buffer.compare(Buffer.from(newBody),Buffer.from(oldBody)),0,'final production GLB byte parity '+test.name+' '+axes+' '+shoe);
   const j=parseGlb(newBody).j;
   assert.equal(j.skins.length,1);assert.equal(j.skins[0].joints.length,104);
   assert.deepEqual(j.meshes[1].primitives.map(p=>j.accessors[p.indices].count),test.indices);
   assert.equal(j.meshes[1].extras.targetNames.length,26);
   samples.push({pair:test.name,axes:axes.slice(),footwear:shoe,output:receipt(newBody),byteParity:true});
  }
 }
 pairs.push({sex,upper:test.upper,lower:test.lower,name:test.name,indices:test.indices,garmentValuesAndBuffersEqual:true,coverageEqual:true,legacyGarment:test.garment,legacyCoverage:test.coverage});
 const originalPaths=[...new Set([plan.upper.garment.path,plan.lower.garment.path])];
 metrics.push({pair:test.name,sourcePaths:originalPaths,legacyPairInputsBytes:test.garment.bytes+test.coverage.bytes,originalGarmentInputsBytes:originalPaths.reduce((sum,path)=>sum+read(path).length,0),temporaryMergedGarmentBufferBytes:actual.garment.b.byteLength,descriptorBytes:manifestRaw.length,coldGarmentAndDescriptorBytes:manifestRaw.length+originalPaths.reduce((sum,path)=>sum+read(path).length,0),newPairAssetRequests:0});
 if(test.name==='male_mix_casual_elegant')negativeFixture={inputs,plan};
}
assert.equal(sameSource.length,4);assert.equal(pairs.length,3);assert.equal(samples.length,28);assert.equal(legacyProtocol.length,3);
// Whole-slot intake has no historical mixed binary. Check the original authored
// mesh directly, then each independently declared pair and configured endpoint.
// The four legacy sources and all 28 old byte oracles above remain frozen.
const standaloneSources=[],standalonePairs=[],standaloneSamples=[],standaloneNegatives=[];
assert.deepEqual(Object.keys(manifest.sources).sort(),Object.keys(SOURCE_GOLDEN).sort(),'every admitted source has an independent golden');
const standaloneIds=Object.keys(SOURCE_GOLDEN).filter(id=>!Object.hasOwn(sourcePins,id)&&Object.hasOwn(SOURCE_GOLDEN[id],'upperIndices'));
function primitiveEqual(actual,ap,expected,ep,label){
 const attributes=(aa,ea,kind)=>{
  assert.deepEqual(Object.keys(aa).sort(),Object.keys(ea).sort(),label+' '+kind+' keys');
  for(const name of Object.keys(ea)){
   const a=actual.j.accessors[aa[name]],e=expected.j.accessors[ea[name]];
   assert.deepEqual([a.componentType,a.type,a.count,a.normalized??false],[e.componentType,e.type,e.count,e.normalized??false],label+' '+kind+' '+name+' accessor');
   assert.deepEqual(Array.from(dense(actual,aa[name])),Array.from(dense(expected,ea[name])),label+' '+kind+' '+name+' values');
  }
 };
 attributes(ap.attributes,ep.attributes,'attributes');
 assert.equal(ap.targets?.length??0,ep.targets?.length??0,label+' morph count');
 for(let i=0;i<(ep.targets?.length??0);i++)attributes(ap.targets[i],ep.targets[i],'morph '+i);
}
const triples=values=>Array.from({length:values.length/3},(_,i)=>values.slice(i*3,i*3+3).join(','));
const rigState=g=>{
 const skin=g.j.skins[0];
 return {joints:skin.joints.map(i=>{const n=g.j.nodes[i];return Object.fromEntries(['name','matrix','translation','rotation','scale'].filter(k=>Object.hasOwn(n,k)).map(k=>[k,n[k]]))}),inverseBindMatrices:Array.from(dense(g,skin.inverseBindMatrices))};
};
const indexHash=values=>{
 const bytes=Buffer.alloc(values.length*4);
 for(let i=0;i<values.length;i++)bytes.writeUInt32LE(values[i],i*4);
 return sha(bytes);
};
function configuredStateEqual(actual,reference,label){
 assert.deepEqual(canonicalJSON(rigState(actual)),canonicalJSON(rigState(reference)),label+' semantic joints, transforms and inverse binds');
 for(const mesh of [0,1]){
  assert.deepEqual(actual.j.meshes[mesh].extras?.targetNames,reference.j.meshes[mesh].extras?.targetNames,label+' ordered target names');
  assert.deepEqual(actual.j.meshes[mesh].weights,reference.j.meshes[mesh].weights,label+' configured morph weights');
 }
}
for(const id of standaloneIds){
 const golden=SOURCE_GOLDEN[id],entry=manifest.sources[id],g=source(id),p=g.j.meshes[0].primitives[0];
 assert.ok(Number.isSafeInteger(golden.upperIndices)&&golden.upperIndices>0&&!Object.hasOwn(golden,'lowerIndices'),'independent standalone upper '+id);
 assert.equal(entry.sex,golden.sex);assert.deepEqual(entry.partition,{kind:'whole-slot-v1',slot:'upper'});
 assert.deepEqual(Object.keys(entry.parts),['upper']);assert.deepEqual(Object.keys(entry.items),['upper']);
 assert.deepEqual(entry.garment,{path:golden.path,bytes:golden.bytes,sha256:golden.sha256});
 assert.deepEqual(entry.coverage,golden.coverage,'independent source coverage pin '+id);
 assert.equal(g.j.meshes[0].primitives.length,1);assert.equal(g.j.accessors[p.indices].count,golden.upperIndices);
 assert.equal(entry.sourceTriangleCount*3,golden.upperIndices);
 assert.deepEqual(entry.items.upper.triangleIds,Array.from({length:golden.upperIndices/3},(_,i)=>i),'all authored triangles, in original order '+id);
 const maskRaw=read(golden.coverage.path),mask=JSON.parse(maskRaw),b=body(golden.sex);
 assert.deepEqual(receipt(maskRaw),{bytes:golden.coverage.bytes,sha256:golden.coverage.sha256});
 assert.equal(mask.bodySourceSHA256,manifest.families[golden.sex].body.sha256);assert.deepEqual(mask.axes,[0,0,0]);
 if(golden.templateMask){
  assert.equal(mask.coveragePolicy,'template-inherited-upper-v1');
  assert.equal(entry.coveragePolicy,'template-inherited-upper-v1');assert.equal(entry.templateSource,golden.templateSource??'male_casualsuit02');
  const actualHidden=entry.items.upper.hiddenTriangleIds,maximum=manifest.sources[entry.templateSource].items.upper.hiddenTriangleIds;
  assert.equal(sha(JSON.stringify(mask.indices)),golden.templateMask.visibleIndicesJSONSHA256,'exact native R4 visible skin sequence');
  if(golden.templateMask.restoredTriangleIds){
   assert.equal(entry.templateSource,'male_sweater01','W10 exact parent');
   assert.equal(sha(JSON.stringify(maximum)),SOURCE_GOLDEN[entry.templateSource].templateMask.hiddenTriangleIdsJSONSHA256,'frozen parent mask');
   const restored=golden.templateMask.restoredTriangleIds;
   assert.equal(restored.length,maximum.length);assert.equal(restored.flat().length,212);
   for(const [i,ids] of restored.entries())assert.ok(new Set(ids).size===ids.length&&ids.every(t=>maximum[i].includes(t)),'exact reviewed restored subset');
   assert.deepEqual(actualHidden,maximum.map((ids,i)=>ids.filter(t=>!restored[i].includes(t))),'exact native R2 authored mask');
  }else assert.equal(sha(JSON.stringify(actualHidden)),golden.templateMask.hiddenTriangleIdsJSONSHA256,'exact native R4 authored mask');
  assert.equal(actualHidden.reduce((s,a)=>s+a.length,0),golden.templateMask.hidden);
  for(const [i,ids] of actualHidden.entries())assert.ok(ids.every(t=>maximum[i].includes(t)),'no newly hidden template skin');
 }
 for(const [pi,bp] of b.j.meshes[0].primitives.entries()){
  const full=triples(Array.from(dense(b,bp.indices))),fullSet=new Set(full),visible=new Set(triples(mask.indices[pi]));
  assert.equal(fullSet.size,full.length,'unambiguous canonical triangles');
  assert.ok([...visible].every(t=>fullSet.has(t)),'source mask only canonical triangles');
  assert.ok(entry.items.upper.hiddenTriangleIds[pi].every(t=>Number.isSafeInteger(t)&&t>=0&&t<full.length&&!visible.has(full[t])),'descriptor may only reduce source hiding '+id);
 }
 assert.throws(()=>resolveWardrobe(manifest,golden.sex,id,{schema:1,upper:golden.sex==='male'?'male_casualsuit02':'female_sportsuit01',lower:id}),/slot identity/);
 standaloneNegatives.push(id+': upper-only source rejected as lower');
 standaloneSources.push({id,sex:golden.sex,garment:entry.garment,coverage:entry.coverage,triangles:golden.upperIndices/3,wholeAuthoredMesh:true,sourceCoverageNotExpanded:true});
}
for(const test of SUPPORTED_PAIR_GOLDEN.filter(p=>standaloneIds.includes(p.upper)&&Object.hasOwn(sourcePins,p.lower))){
 const {sex,upper,lower}=test,selection={schema:1,upper,lower};
 assert.equal(test.legacy,null,'new pair never receives a historical alias');
 assert.ok(Object.hasOwn(sourcePins,lower),'new tops reuse the qualified lower bases');
 assert.equal(compatibleWardrobe(sex,upper,lower),true);
 const plan=resolveWardrobe(manifest,sex,lower,selection),u=source(upper),l=source(lower);
 const lowerGolden=LOWER_PART_GOLDEN[lower];
 assert.ok(lowerGolden,'independent frozen lower subset '+lower);
 assert.equal(sha(JSON.stringify(plan.lower.items.lower.triangleIds)),lowerGolden.triangleIdsJSONSHA256,'unchanged frozen lower triangle IDs');
 assert.equal(sha(JSON.stringify(plan.lower.items.lower.hiddenTriangleIds)),lowerGolden.hiddenTriangleIdsJSONSHA256,'unchanged frozen lower body hiding');
 const actual=prepareWardrobe({body:body(sex),upper:u,lower:l,manifest,selection,sex});
 const [up,lp]=actual.garment.j.meshes[0].primitives;
 assert.equal(actual.garment.j.meshes[0].primitives.length,2);
 assert.deepEqual(Array.from(dense(actual.garment,up.indices)),Array.from(dense(u,u.j.meshes[0].primitives[0].indices)),'entire standalone upper indices '+upper);
 assert.equal(actual.garment.j.accessors[lp.indices].count,SOURCE_GOLDEN[lower].lowerIndices);
 assert.equal(indexHash(dense(actual.garment,lp.indices)),lowerGolden.selectedIndicesLE32SHA256,'exact frozen lower index sequence');
 primitiveEqual(actual.garment,up,u,u.j.meshes[0].primitives[0],upper+' authored geometry');
 primitiveEqual(actual.garment,lp,l,l.j.meshes[0].primitives[0],lower+' original geometry');
 assert.deepEqual(actual.garment.j.materials[up.material],u.j.materials[u.j.meshes[0].primitives[0].material],'upper material preserved');
 assert.equal(Buffer.compare(Buffer.from(actual.garment.b.slice(0,u.b.length)),Buffer.from(u.b)),0,'all upper source buffers including textures preserved');
 const name=upper+'__'+lower,axesCases=[[0,0,0],[-1,-1,-1],[1,1,1],[.5,-.4,.35]],shoe=sex==='male'?'sneakers':'mary_jane';
 for(const axes of axesCases){
  const common={body:body(sex),lattice:lattice(sex),rig,sex,axes};
  const upperMask=parseJSON(plan.upper.coverage.path);
  assert.equal(upperMask.asset,upper,'pinned public upper coverage identity');
  // Only the independent reference adapts the already verified runtime alias
  // to the original mesh name required by configure. Production bytes stay fixed.
  const referenceMask={...upperMask,asset:u.j.meshes[0].name.split('.')[0]};
  const upperReference=parseGlb(configure({...common,garment:u,coverage:referenceMask}));
  const lowerReference=parseGlb(configure({...common,garment:l,coverage:parseJSON(plan.lower.coverage.path)}));
  for(const footwear of [null,shoe]){
   const input={...common,...actual},bytes=footwear?composeFootwear(input,...shoes(sex,footwear)):configure(input),g=parseGlb(bytes),primitives=g.j.meshes[1].primitives;
   assert.equal(g.j.skins.length,1);assert.equal(g.j.skins[0].joints.length,104);
   assert.deepEqual(primitives.map(p=>g.j.accessors[p.indices].count),[SOURCE_GOLDEN[upper].upperIndices,SOURCE_GOLDEN[lower].lowerIndices]);
   primitiveEqual(g,primitives[0],upperReference,upperReference.j.meshes[1].primitives[0],name+' configured upper '+axes);
   primitiveEqual(g,primitives[1],lowerReference,lowerReference.j.meshes[1].primitives[0],name+' configured lower '+axes);
   configuredStateEqual(g,upperReference,name+' upper state '+axes);
   configuredStateEqual(g,lowerReference,name+' lower state '+axes);
   assert.deepEqual(Array.from(dense(g,primitives[0].indices)),Array.from(dense(u,u.j.meshes[0].primitives[0].indices)),'configured whole upper indices');
   assert.equal(indexHash(dense(g,primitives[1].indices)),lowerGolden.selectedIndicesLE32SHA256,'configured frozen lower index sequence');
   standaloneSamples.push({pair:name,axes:axes.slice(),footwear,output:receipt(bytes),originalGarmentAttributesPreserved:true,configuredRigAndWeightsEqual:true,morphWeightsSHA256:sha(JSON.stringify(g.j.meshes[1].weights)),rigSHA256:sha(JSON.stringify(rigState(g))),referenceOnlyMaskAsset:referenceMask.asset});
  }
 }
 assert.equal(new Set(standaloneSamples.filter(s=>s.pair===name&&s.footwear===null).map(s=>s.morphWeightsSHA256)).size,4,'four axes produce four actual morph-weight states');
 standalonePairs.push({sex,upper,lower,name,indices:[SOURCE_GOLDEN[upper].upperIndices,SOURCE_GOLDEN[lower].lowerIndices],wholeUpperPreserved:true,originalLowerPreserved:true,configuredSamples:8});
 const sourcePaths=[plan.upper.garment.path,plan.lower.garment.path];
 metrics.push({pair:name,sourcePaths,originalGarmentInputsBytes:sourcePaths.reduce((sum,path)=>sum+read(path).length,0),temporaryMergedGarmentBufferBytes:actual.garment.b.byteLength,descriptorBytes:manifestRaw.length,coldGarmentAndDescriptorBytes:manifestRaw.length+sourcePaths.reduce((sum,path)=>sum+read(path).length,0),newPairAssetRequests:0});
}
for(const id of standaloneIds)assert.ok(standalonePairs.some(p=>p.upper===id),'every new upper exercised in a real declared pair');
const w10Upper=id=>id.startsWith('male_mid_sleeve_');
assert.equal(standaloneSources.filter(x=>!w10Upper(x.id)).length,12);
assert.equal(standalonePairs.filter(x=>!w10Upper(x.upper)).length,22);
assert.equal(standaloneSamples.filter(x=>!w10Upper(x.pair)).length,176);
assert.equal(standaloneSources.length,15);assert.equal(standalonePairs.length,28);assert.equal(standaloneSamples.length,224);
assert.equal(W08_HOLDS.length,2);
for(const h of W08_HOLDS){assert.equal(compatibleWardrobe('female',h.upper,h.lower),false);assert.throws(()=>resolveWardrobe(manifest,'female',h.lower,{schema:1,upper:h.upper,lower:h.lower}),/held pair/);}
const {inputs:good,plan:goodPlan}=negativeFixture;
const reject=(label,fn,pattern)=>{assert.throws(fn,pattern,label);negativeControls.push(label)};
reject('unknown old wardrobe alias',()=>resolveWardrobe(manifest,'male','male_elegantsuit01','male_future_mix'),/unknown legacy wardrobe alias/);
reject('old wardrobe alias wrong sex',()=>resolveWardrobe(manifest,'female','male_elegantsuit01','male_mix_casual_elegant'),/legacy wardrobe sex/);
reject('old wardrobe alias wrong lower base',()=>resolveWardrobe(manifest,'male','male_casualsuit02','male_mix_casual_elegant'),/legacy wardrobe lower base/);
reject('unknown item',()=>resolveWardrobe(manifest,'male','male_elegantsuit01',{schema:1,upper:'male_future_top',lower:'male_elegantsuit01'}),/known source/);
reject('half pair',()=>resolveWardrobe(manifest,'male','male_elegantsuit01',{schema:1,lower:'male_elegantsuit01'}),/selection shape/);
reject('wrong sex',()=>resolveWardrobe(manifest,'female','male_elegantsuit01',good.selection),/body interface/);
reject('wrong lower base',()=>resolveWardrobe(manifest,'male','male_casualsuit02',good.selection),/mixed lower base/);
reject('same-source cannot enter mixed compiler',()=>resolveWardrobe(manifest,'male','male_casualsuit02',{schema:1,upper:'male_casualsuit02',lower:'male_casualsuit02'}),/mixed lower base/);
reject('held female reverse',()=>resolveWardrobe(manifest,'female','female_sportsuit01',{schema:1,upper:'female_casualsuit02',lower:'female_sportsuit01'}),/held pair/);
reject('missing manifest',()=>resolveWardrobe(null,'male','male_elegantsuit01',good.selection),/manifest version/);
reject('missing second source',()=>prepareWardrobe({...good,lower:null}),/required garment sources/);
reject('wrong actual garment source',()=>prepareWardrobe({...good,lower:source('female_sportsuit01')}),/inverse bind matrices/);
reject('wrong actual canonical body',()=>prepareWardrobe({...good,body:body('female')}),/body inverse bind matrices/);
const wrongRig=jsonCopy(rig);wrongRig.labels.reverse();
reject('wrong actual rig labels',()=>configure({body:good.body,lattice:lattice('male'),...prepareWardrobe(good),rig:wrongRig,sex:'male',axes:[0,0,0]}),/joint names/);
const glbCopy=g=>({j:jsonCopy(g.j),b:Uint8Array.from(g.b)});
const withUpper=change=>{const upper=glbCopy(good.upper);change(upper);return {...good,upper}};
reject('ordered joints changed',()=>prepareWardrobe(withUpper(g=>g.j.skins[0].joints.reverse())),/ordered joints/);
reject('inverse bind changed',()=>prepareWardrobe(withUpper(g=>{
 const a=g.j.accessors[g.j.skins[0].inverseBindMatrices],v=g.j.bufferViews[a.bufferView],off=(v.byteOffset??0)+(a.byteOffset??0),d=new DataView(g.b.buffer);
 d.setFloat32(off,d.getFloat32(off,true)+.25,true);
})),/inverse bind matrices/);
reject('rest frame changed',()=>prepareWardrobe(withUpper(g=>{const n=g.j.nodes[g.j.skins[0].joints[0]];n.translation=[.1,0,0]})),/rest frame/);
reject('mesh frame changed',()=>prepareWardrobe(withUpper(g=>g.j.nodes.find(n=>n.mesh===0).scale=[1,1,2])),/mesh coordinate frame/);
reject('morph order changed',()=>prepareWardrobe(withUpper(g=>g.j.meshes[0].extras.targetNames.reverse())),/ordered garment morphs/);
const descriptorCopy=change=>{const value=jsonCopy(manifest);change(value);return {...good,manifest:value}};
reject('missing item descriptor',()=>prepareWardrobe(descriptorCopy(m=>delete m.sources[good.selection.upper].items.upper)),/slot identity/);
reject('invalid garment triangle',()=>prepareWardrobe(descriptorCopy(m=>{const s=m.sources[good.selection.upper];s.items.upper.triangleIds[s.items.upper.triangleIds.length-1]=s.sourceTriangleCount})),/garment triangles index/);
reject('invalid body hidden triangle',()=>prepareWardrobe(descriptorCopy(m=>{const s=m.sources[good.selection.upper];s.items.upper.hiddenTriangleIds[0].push(m.families.male.bodyTriangleCounts[0])})),/upper hidden triangles index/);
const changedBody=glbCopy(good.body);changedBody.j.nodes.find(n=>n.mesh===0).translation=[.1,0,0];
reject('canonical body frame changed',()=>prepareWardrobe({...good,body:changedBody}),/body mesh coordinate frame/);
const oldKey=wardrobeCacheIdentity(manifest,goodPlan,'sneakers'),hex64='f'.repeat(64);
function changedIdentity(label,change,shoe='sneakers'){
 const value=jsonCopy(manifest);change(value);
 const plan=resolveWardrobe(value,'male',good.selection.lower,good.selection);
 assert.notEqual(wardrobeCacheIdentity(value,plan,shoe),oldKey,label);cacheNegatives.push(label);
}
changedIdentity('compiler version changes cache identity',m=>m.compositionVersion=hex64);
changedIdentity('upper source changes cache identity',m=>m.sources[good.selection.upper].garment.sha256=hex64);
changedIdentity('lower source changes cache identity',m=>m.sources[good.selection.lower].garment.sha256=hex64);
changedIdentity('item selection changes cache identity',m=>m.sources[good.selection.upper].items.upper.fingerprint=hex64);
changedIdentity('upper coverage changes cache identity',m=>m.sources[good.selection.upper].coverage.sha256=hex64);
changedIdentity('lower coverage changes cache identity',m=>m.sources[good.selection.lower].coverage.sha256=hex64);
changedIdentity('coverage metadata changes cache identity',m=>m.sources[good.selection.lower].coverageTemplate.axes=[.1,0,0]);
changedIdentity('body source changes cache identity',m=>m.families.male.body.sha256=hex64);
changedIdentity('footwear changes cache identity',()=>{},null);
const opposite={schema:1,upper:'male_elegantsuit01',lower:'male_casualsuit02'};
assert.notEqual(wardrobeCacheIdentity(manifest,resolveWardrobe(manifest,'male',opposite.lower,opposite),'sneakers'),oldKey,'both item identities');cacheNegatives.push('both item identities');
const allSourcePaths=[...new Set(metrics.flatMap(m=>m.sourcePaths))];
const legacyRetainedBytes=frozen.reduce((sum,x)=>sum+x.garment.bytes+x.coverage.bytes,0);
assert.equal(legacyRetainedBytes,26281994,'fixed compatibility payload');
const totals={sameSourcePairs:sameSource.length,mixedPairs:pairs.length+standalonePairs.length,legacyMixedPairs:pairs.length,standaloneSources:standaloneSources.length,standalonePairs:standalonePairs.length,standaloneConfiguredSamples:standaloneSamples.length,standaloneNegativeControls:standaloneNegatives.length,legacyProtocolCases:legacyProtocol.length,qualifiedPairs:sameSource.length+pairs.length+standalonePairs.length,finalByteComparisons:samples.length,negativeControls:negativeControls.length,cacheIdentityNegatives:cacheNegatives.length,itemDescriptors:Object.values(manifest.sources).reduce((sum,s)=>sum+Object.keys(s.items).length,0),descriptorBytes:manifestRaw.length,legacyRetainedBytes,newPairAssets:0,distinctOriginalSourcePaths:allSourcePaths,distinctOriginalGarmentBytes:allSourcePaths.reduce((sum,path)=>sum+read(path).length,0)};
const report={schema:1,success:true,manifest:receipt(manifestRaw),compositionVersion:manifest.compositionVersion,totals,sameSource,pairs,legacyProtocol,samples,standaloneSources,standalonePairs,standaloneSamples,standaloneNegatives,negativeControls,cacheNegatives,perPairInputs:metrics};
writeFileSync(resolve(root,'wardrobe-items-qualification.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log('CAS_WARDROBE_ITEMS_QUALIFICATION',JSON.stringify({...totals,elapsedMilliseconds:Math.round(performance.now()-started)}));

