/** W09: exact lower material derivatives, inherited base/seat contract,
 * and all admitted upper/lower combinations on the actual compiler.
 * The old W08 qualification runs separately on the same patched manifest.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {SOURCE_GOLDEN,LOWER_PART_GOLDEN,SUPPORTED_PAIR_GOLDEN,W09_LOWER_GOLDEN,W09_PAIRS,W10_DERIVED_PAIRS} from '../tests/cas-studio-wardrobe-cases.mjs';
import {WARDROBE_CATALOG,WARDROBE_SLOT_SOURCES,compatibleWardrobe,wardrobeSelection,wardrobeBaseSource} from '../src/cas-wardrobe-catalog.mjs';
import {restoreRecipe,project} from '../src/appearance-recipe.mjs';
import {initialRecipe,editStudioRecipe,studioAppearanceFields} from '../src/cas-studio-creator-model.mjs';
import {qualifiedRuntimeAppearance,CAS_RUNTIME_OUTFITS,CAS_RUNTIME_SEPARATE_BASES} from '../src/cas-runtime-catalog.mjs';
const stage=resolve(process.argv[2]),out=resolve(process.argv[3]),started=Date.now();
const sha=b=>createHash('sha256').update(b).digest('hex'),receipt=b=>({bytes:b.byteLength,sha256:sha(b)});
const read=p=>readFileSync(resolve(stage,p)),json=p=>JSON.parse(read(p));
const {parseGlb,dense,configure}=await import(pathToFileURL(resolve(stage,'editor-configure-avatar.mjs')).href);
const {composeFootwear}=await import(pathToFileURL(resolve(stage,'footwear-compose.mjs')).href);
const {resolveWardrobe,prepareWardrobe,wardrobeCacheIdentity}=await import(pathToFileURL(resolve(stage,'wardrobe-compose.mjs')).href);
const raw=read('wardrobe-items.json'),manifest=JSON.parse(raw),rig=json('i2/rig.json'),clone=v=>JSON.parse(JSON.stringify(v));
const canonicalJSON=clone;
const cache=new Map();
const checked=pin=>{const b=read(pin.path);assert.deepEqual(receipt(b),{bytes:pin.bytes,sha256:pin.sha256},pin.path);return b};
const source=id=>{if(!cache.has(id))cache.set(id,parseGlb(checked(SOURCE_GOLDEN[id])));return cache.get(id)};
const body=sex=>{if(!cache.has(sex))cache.set(sex,parseGlb(checked(manifest.families[sex].body)));return cache.get(sex)};
const lattice=sex=>{const key=sex+'-lattice';if(!cache.has(key))cache.set(key,parseGlb(checked(manifest.families[sex].lattice)));return cache.get(key)};
const shoes=(sex,id)=>{const key=sex+'_'+id;if(!cache.has(key)){const [g,c]=manifest.footwearInputs[sex][id];cache.set(key,[parseGlb(checked(g)),JSON.parse(checked(c))])}return cache.get(key)};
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

const newSources=[],pairEvidence=[],samples=[],negativeControls=[];
const reject=(label,fn,pattern)=>{assert.throws(fn,pattern,label);negativeControls.push(label)};
const countHidden=ids=>ids.reduce((sum,a)=>sum+a.length,0);
const p0=g=>g.j.meshes[0].primitives[0];
function selectedIndices(g,entry,slot){
 const idx=dense(g,p0(g).indices);
 return entry.items[slot].triangleIds.flatMap(t=>[idx[t*3],idx[t*3+1],idx[t*3+2]]);
}
function exactSubset(actual,old,vertices,label){
 const ap=p0(actual),op=p0(old);
 function attrs(a,o,kind){
  assert.deepEqual(Object.keys(a).sort(),Object.keys(o).sort(),label+kind+' fields');
  for(const name of Object.keys(o)){
   const aa=actual.j.accessors[a[name]],oa=old.j.accessors[o[name]];
   assert.deepEqual([aa.type,aa.componentType,aa.normalized??false],[oa.type,oa.componentType,oa.normalized??false],label+kind+name+' format');
   const av=dense(actual,a[name]),ov=dense(old,o[name]),n=ov.length/oa.count;
   assert.ok(Number.isInteger(n)&&n>0);
   assert.equal(aa.count,vertices.length);
   assert.deepEqual(Array.from(av),vertices.flatMap(v=>Array.from(ov.subarray(v*n,v*n+n))),label+kind+name+' exact retained data');
  }
 }
 attrs(ap.attributes,op.attributes,' attributes ');
 assert.equal(ap.targets.length,26);assert.equal(op.targets.length,26);
 for(let i=0;i<26;i++)attrs(ap.targets[i],op.targets[i],' target '+i+' ');
 assert.deepEqual(rigState(actual),rigState(old),label+' exact parent rig');
 assert.deepEqual(actual.j.meshes[0].extras,old.j.meshes[0].extras);
}
const expectedBases={male:['male_casualsuit02','male_elegantsuit01'],female:['female_casualsuit02','female_sportsuit01']};
assert.deepEqual(CAS_RUNTIME_SEPARATE_BASES,{male:['male_elegantsuit01'],female:[]},'new lower IDs are not full or separate runtime bases');
for(const [id,pin] of Object.entries(W09_LOWER_GOLDEN)){
 const e=manifest.sources[id],parent=pin.baseSource,old=manifest.sources[parent],g=source(id),original=source(parent),sex=pin.sex;
 assert.equal(e.sex,sex);assert.equal(e.templateSource,parent);assert.equal(e.baseSource,parent);
 assert.equal(wardrobeBaseSource(sex,id),parent);
 assert.ok(expectedBases[sex].includes(parent));assert.ok(!CAS_RUNTIME_OUTFITS[sex].includes(id));
 assert.deepEqual(e.partition,{kind:'whole-slot-v1',slot:'lower'});
 assert.deepEqual(Object.keys(e.parts),['lower']);assert.deepEqual(Object.keys(e.items),['lower']);
 assert.equal(e.coveragePolicy,'template-inherited-lower-v1');
 assert.equal(e.sourceTriangleCount*3,pin.lowerIndices);
 assert.deepEqual(e.items.lower.triangleIds,Array.from({length:pin.lowerIndices/3},(_,i)=>i));
 const previous=LOWER_PART_GOLDEN[parent],oldIndices=selectedIndices(original,old,'lower');
 assert.equal(indexHash(oldIndices),previous.selectedIndicesLE32SHA256,'frozen parent lower index bytes');
 assert.equal(sha(JSON.stringify(old.items.lower.triangleIds)),previous.triangleIdsJSONSHA256);
 assert.equal(sha(JSON.stringify(old.items.lower.hiddenTriangleIds)),previous.hiddenTriangleIdsJSONSHA256);
 const vertices=[...new Set(oldIndices)].sort((a,b)=>a-b),mapped=Array.from(dense(g,p0(g).indices));
 assert.equal(mapped.length,pin.lowerIndices);
 assert.deepEqual(mapped.map(v=>vertices[v]),oldIndices,'compact remap preserves every original triangle');
 exactSubset(g,original,vertices,id);
 const mask=JSON.parse(checked(pin.coverage)),hidden=e.items.lower.hiddenTriangleIds;
 assert.equal(mask.asset,id);assert.equal(mask.sex,sex);assert.deepEqual(mask.axes,[0,0,0]);
 assert.equal(mask.coveragePolicy,'template-inherited-lower-v1');
 assert.equal(mask.bodySourceSHA256,manifest.families[sex].body.sha256);
 assert.deepEqual(hidden,old.items.lower.hiddenTriangleIds,'no changed parent mask');
 assert.equal(countHidden(hidden),pin.templateMask.hidden);
 assert.equal(sha(JSON.stringify(hidden)),pin.templateMask.hiddenTriangleIdsJSONSHA256);
 assert.equal(sha(JSON.stringify(mask.indices)),pin.templateMask.visibleIndicesJSONSHA256);
 for(const [i,p] of body(sex).j.meshes[0].primitives.entries()){
  const idx=Array.from(dense(body(sex),p.indices)),h=new Set(hidden[i]);
  assert.deepEqual(mask.indices[i],idx.filter((v,k)=>!h.has(Math.floor(k/3))),'exact canonical visible triangle order');
 }
 assert.ok(WARDROBE_SLOT_SOURCES[sex].lower.includes(id));assert.ok(!WARDROBE_SLOT_SOURCES[sex].upper.includes(id));
 assert.equal(wardrobeBaseSource(sex==='male'?'female':'male',id),null);
 assert.equal(qualifiedRuntimeAppearance({sex,axes:[0,0,0],outfitId:id}),false);
 reject(id+' not a full outfit',()=>editStudioRecipe(initialRecipe(sex),'outfit',id));
 newSources.push({id,sex,parent,model:pin.path,triangles:pin.lowerIndices/3,retainedVertices:vertices.length,exactGeometry:true,exactParentMask:true});
}
const pairId=p=>p.sex+':'+p.upper+'/'+p.lower;
const allActual=[];
for(const sex of ['male','female'])for(const upper of WARDROBE_SLOT_SOURCES[sex].upper)for(const lower of WARDROBE_SLOT_SOURCES[sex].lower){
 if(compatibleWardrobe(sex,upper,lower))allActual.push(pairId({sex,upper,lower}));
}
assert.deepEqual(allActual.sort(),SUPPORTED_PAIR_GOLDEN.map(pairId).sort(),'every old and new pair has an explicit independent expectation');
assert.equal(W09_PAIRS.length,29);assert.equal(W10_DERIVED_PAIRS.length,6);
for(const test of [...W09_PAIRS,...W10_DERIVED_PAIRS]){
 const {sex,upper,lower,baseSource}=test,selection={schema:1,upper,lower};
 const u=source(upper),l=source(lower),name=upper+'__'+lower;
 const plan=resolveWardrobe(manifest,sex,baseSource,selection),inputs={body:body(sex),upper:u,lower:l,manifest,selection,sex,outfit:baseSource};
 const actual=prepareWardrobe(inputs),[up,lp]=actual.garment.j.meshes[0].primitives;
 const expectedUpper=selectedIndices(u,manifest.sources[upper],'upper'),expectedLower=selectedIndices(l,manifest.sources[lower],'lower');
 assert.equal(actual.garment.j.meshes[0].primitives.length,2);
 assert.deepEqual(Array.from(dense(actual.garment,up.indices)),expectedUpper,'unchanged authored upper selection');
 assert.deepEqual(Array.from(dense(actual.garment,lp.indices)),expectedLower,'whole independent lower');
 primitiveEqual(actual.garment,up,u,p0(u),name+' upper geometry');
 primitiveEqual(actual.garment,lp,l,p0(l),name+' lower geometry');
 assert.deepEqual(actual.garment.j.materials[up.material],u.j.materials[p0(u).material],'upper material');
 // The lower material's texture index is rebased during composition; compare
 // the actual referenced texture/image bytes, not the numerical local index.
 const lm=l.j.materials[p0(l).material],am=actual.garment.j.materials[lp.material],normalized=clone(am);
 const lt=lm.pbrMetallicRoughness.baseColorTexture,at=am.pbrMetallicRoughness.baseColorTexture;
 if(lt){
  assert.ok(at);normalized.pbrMetallicRoughness.baseColorTexture.index=lt.index;
  function image(g,index){const t=g.j.textures[index],im=g.j.images[t.source],v=g.j.bufferViews[im.bufferView];return Buffer.from(g.b.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength))}
  assert.equal(sha(image(actual.garment,at.index)),sha(image(l,lt.index)),'exact lower textile image');
 }else assert.equal(at,undefined);
 assert.deepEqual(normalized,lm,'lower material semantics');
 for(const [i,p] of body(sex).j.meshes[0].primitives.entries()){
  const h=new Set([...plan.upper.items.upper.hiddenTriangleIds[i],...manifest.sources[baseSource].items.lower.hiddenTriangleIds[i]]);
  const idx=Array.from(dense(body(sex),p.indices));
  assert.deepEqual(actual.coverage.indices[i],idx.filter((v,k)=>!h.has(Math.floor(k/3))),'unchanged inherited union mask');
 }
 const before=initialRecipe(sex),starting=CAS_RUNTIME_OUTFITS[sex].includes(baseSource)?editStudioRecipe(before,'outfit',baseSource):before;
 const withLower=editStudioRecipe(starting,'lower',lower),r=editStudioRecipe(withLower,'upper',upper);
 assert.equal(r.base.outfitId,baseSource);assert.equal(r.slots.lower.model,lower);assert.equal(r.slots.upper.model,upper);
 assert.equal(qualifiedRuntimeAppearance(r),true);assert.deepEqual(wardrobeSelection(r),selection);
 const saved=JSON.stringify(r),restored=restoreRecipe(JSON.parse(saved));
 assert.equal(JSON.stringify(restored),saved);assert.equal(qualifiedRuntimeAppearance(restored),true);
 assert.deepEqual(wardrobeSelection(restored),selection);
 const returned=editStudioRecipe(restored,'lower',baseSource);
 assert.equal(returned.slots.upper.model,upper);assert.equal(returned.base.outfitId,baseSource);
 assert.deepEqual(editStudioRecipe(returned,'lower',lower),restored,'independent lower roundtrip preserves all other slots');
 for(const field of ['upper','lower']){
  const exited=editStudioRecipe(restored,field,'none');assert.equal(wardrobeSelection(exited),null);
  assert.ok(qualifiedRuntimeAppearance(exited));assert.ok(CAS_RUNTIME_OUTFITS[sex].includes(exited.base.outfitId));
 }
 const options=studioAppearanceFields(restored).flatMap(g=>g.fields);
 assert.ok(options.find(f=>f.id==='lower').options.some(([id])=>id===lower));
 assert.ok(!options.find(f=>f.id==='outfit').options.some(([id])=>id===lower));
 const forged=clone(restored);forged.base.outfitId=lower;
 assert.deepEqual(restoreRecipe(forged),forged);assert.equal(qualifiedRuntimeAppearance(forged),false);
 reject(name+' lower ID cannot become base',()=>wardrobeSelection(forged));
 reject(name+' wrong worker base',()=>resolveWardrobe(manifest,sex,lower,selection),/mixed lower base/);
 reject(name+' wrong direct compiler base',()=>prepareWardrobe({...inputs,outfit:lower}),/mixed lower base/);
 const upperMask=json(plan.upper.coverage.path),lowerMask=json(plan.lower.coverage.path);
 const upperRefMask={...upperMask,asset:u.j.meshes[0].name.split('.')[0]};
 const shoe=sex==='male'?'sneakers':'mary_jane';
 for(const axes of [[0,0,0],[-1,-1,-1],[1,1,1],[.5,-.4,.35]]){
  const common={body:body(sex),lattice:lattice(sex),rig,sex,axes};
  const uref=parseGlb(configure({...common,garment:u,coverage:upperRefMask}));
  const lref=parseGlb(configure({...common,garment:l,coverage:lowerMask}));
  for(const footwear of [null,shoe]){
   const input={...common,...actual},bytes=footwear?composeFootwear(input,...shoes(sex,footwear)):configure(input),g=parseGlb(bytes),primitives=g.j.meshes[1].primitives;
   assert.equal(g.j.skins.length,1);assert.equal(g.j.skins[0].joints.length,104);
   assert.deepEqual(primitives.map(p=>g.j.accessors[p.indices].count),[SOURCE_GOLDEN[upper].upperIndices,SOURCE_GOLDEN[lower].lowerIndices]);
   primitiveEqual(g,primitives[0],uref,uref.j.meshes[1].primitives[0],name+' configured upper');
   primitiveEqual(g,primitives[1],lref,lref.j.meshes[1].primitives[0],name+' configured lower');
   configuredStateEqual(g,uref,name+' upper state '+axes);
   configuredStateEqual(g,lref,name+' lower state '+axes);
   assert.deepEqual(Array.from(dense(g,primitives[0].indices)),expectedUpper);
   assert.deepEqual(Array.from(dense(g,primitives[1].indices)),expectedLower);
   samples.push({pair:name,axes,footwear,output:receipt(bytes),rig:104,morphs:26});
  }
 }
 if(upper!==baseSource){
  const legacyPlan=resolveWardrobe(manifest,sex,baseSource,{schema:1,upper,lower:baseSource});
  assert.notEqual(wardrobeCacheIdentity(manifest,plan,shoe),wardrobeCacheIdentity(manifest,legacyPlan,shoe),'old and new lower cache keys differ');
 }
 pairEvidence.push({sex,upper,lower,baseSource,recipeRoundtrip:true,inheritedMask:true,configuredSamples:8});
}
const heldLower='female_sport_navy01';
for(const upper of ['female_casualsuit02','female_top_plum01','female_top_stripe01']){
 const sex='female',baseSource='female_sportsuit01';
 assert.equal(compatibleWardrobe(sex,upper,heldLower),false);
 reject('inherited held worker pair '+upper,()=>resolveWardrobe(manifest,sex,baseSource,{schema:1,upper,lower:heldLower}),/held pair/);
 let r=editStudioRecipe(initialRecipe(sex),'lower',heldLower);
 reject('inherited held editor pair '+upper,()=>editStudioRecipe(r,'upper',upper));
 r=clone(r);r.slots.upper={model:upper,color:'original'};
 assert.deepEqual(restoreRecipe(r),r);assert.equal(qualifiedRuntimeAppearance(r),false);
 reject('inherited held save pair '+upper,()=>wardrobeSelection(r));
}
const ex=W09_PAIRS[0],sel={schema:1,upper:ex.upper,lower:ex.lower};
const bad=clone(manifest);bad.sources[ex.lower].baseSource='female_casualsuit02';
reject('cross-family donor metadata',()=>resolveWardrobe(bad,ex.sex,'female_casualsuit02',sel),/qualified lower base/);
const badMask=clone(manifest);badMask.sources[ex.lower].items.lower.hiddenTriangleIds[0].pop();
reject('changed lower contact mask metadata',()=>resolveWardrobe(badMask,ex.sex,ex.baseSource,sel),/exact inherited lower contract/);
assert.equal(newSources.length,4);
assert.equal(pairEvidence.filter(x=>!x.upper.startsWith('male_mid_sleeve_')).length,29);
assert.equal(samples.filter(x=>!x.pair.startsWith('male_mid_sleeve_')).length,232);
assert.equal(pairEvidence.length,35);assert.equal(samples.length,280);
const report={schema:1,success:true,manifest:receipt(raw),newSources,pairs:pairEvidence,samples,negativeControls,totals:{newLowerSources:4,newPairs:35,qualifiedPairs:70,configuredSamples:280,negatives:negativeControls.length,w09Pairs:29,w09Samples:232,w10DerivedPairs:6,oldSchema:2,newPairAssets:0,geometryEdits:0,newHidden:0},elapsedMs:Date.now()-started};
writeFileSync(resolve(out,'wardrobe-lower-qualification.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log('W09_LOWER_QUALIFICATION',JSON.stringify(report.totals));
