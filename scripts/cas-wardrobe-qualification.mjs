/** W04 qualification of the actual modular compiler against frozen old assets.
 * Runs only in the public build. Does not alter source, masks, fitting or poses.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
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
  const bytes=read('i2/'+id+'-opaque.glb');assert.deepEqual(receipt(bytes),sourcePins[id],'independent original source '+id);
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
const totals={sameSourcePairs:sameSource.length,mixedPairs:pairs.length,legacyProtocolCases:legacyProtocol.length,qualifiedPairs:sameSource.length+pairs.length,finalByteComparisons:samples.length,negativeControls:negativeControls.length,cacheIdentityNegatives:cacheNegatives.length,itemDescriptors:Object.values(manifest.sources).reduce((sum,s)=>sum+Object.keys(s.items).length,0),descriptorBytes:manifestRaw.length,legacyRetainedBytes,newPairAssets:0,distinctOriginalSourcePaths:allSourcePaths,distinctOriginalGarmentBytes:allSourcePaths.reduce((sum,path)=>sum+read(path).length,0)};
const report={schema:1,success:true,manifest:receipt(manifestRaw),compositionVersion:manifest.compositionVersion,totals,sameSource,pairs,legacyProtocol,samples,negativeControls,cacheNegatives,perPairInputs:metrics};
writeFileSync(resolve(root,'wardrobe-items-qualification.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log('CAS_WARDROBE_ITEMS_QUALIFICATION',JSON.stringify({...totals,elapsedMilliseconds:Math.round(performance.now()-started)}));
