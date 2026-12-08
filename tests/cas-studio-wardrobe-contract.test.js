/** Independent current-wardrobe expectations; no renderer or mutable save ownership. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {WARDROBE_CATALOG,WARDROBE_SLOT_SOURCES,compatibleWardrobe,wardrobeSelection,wardrobeBaseSource} from '../src/cas-wardrobe-catalog.mjs';
import {restoreRecipe,migrateLegacy,wardrobeKey,listModels,project} from '../src/appearance-recipe.mjs';
import {initialRecipe,editStudioRecipe,studioAppearanceFields} from '../src/cas-studio-creator-model.mjs';
import {qualifiedRuntimeAppearance,CAS_RUNTIME_OUTFITS,CAS_RUNTIME_SEPARATE_BASES} from '../src/cas-runtime-catalog.mjs';
import {SOURCE_GOLDEN,FOOTWEAR_GOLDEN,SUPPORTED_PAIR_GOLDEN,WARDROBE_CASES,STANDING_ENDPOINTS,wardrobeCase,wardrobeCasePlan} from './cas-studio-wardrobe-cases.mjs';
const clone=v=>JSON.parse(JSON.stringify(v));
const pairId=p=>p.sex+':'+p.upper+'/'+p.lower;
// Freeze the historical contract separately from the independently extended
// batch fixtures. New sources must never rewrite these previous receipts.
const LEGACY_SOURCE_GOLDEN={
 male_casualsuit02:{sex:'male',sha256:'886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf',upperIndices:7224,lowerIndices:5136},
 male_elegantsuit01:{sex:'male',sha256:'a5f4840fd8cc2e251826a3f28a3bb0c316eac0e9a010cf14877512c88250f18f',upperIndices:36990,lowerIndices:7878},
 female_casualsuit02:{sex:'female',sha256:'c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8',upperIndices:7572,lowerIndices:8892},
 female_sportsuit01:{sex:'female',sha256:'eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271',upperIndices:5172,lowerIndices:5136}
};
const LEGACY_PAIR_GOLDEN=[
 {sex:'male',upper:'male_casualsuit02',lower:'male_casualsuit02',legacy:null},
 {sex:'male',upper:'male_elegantsuit01',lower:'male_casualsuit02',legacy:'male_mix_elegant_casual'},
 {sex:'male',upper:'male_casualsuit02',lower:'male_elegantsuit01',legacy:'male_mix_casual_elegant'},
 {sex:'male',upper:'male_elegantsuit01',lower:'male_elegantsuit01',legacy:null},
 {sex:'female',upper:'female_casualsuit02',lower:'female_casualsuit02',legacy:null},
 {sex:'female',upper:'female_sportsuit01',lower:'female_sportsuit01',legacy:null},
 {sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02',legacy:'female_mix_sport_casual'}
];
const LEGACY_CASE_GOLDEN=[
 {id:'male-jacket-jeans',sex:'male',upper:'male_elegantsuit01',lower:'male_casualsuit02',initial:'male_casualsuit02',footwear:'sneakers',indices:[36990,5136],bodyAxes:[.5,-.4,.35],seatSource:'male_casualsuit02',failureSource:'male_elegantsuit01'},
 {id:'male-sweater-trousers',sex:'male',upper:'male_casualsuit02',lower:'male_elegantsuit01',initial:'male_casualsuit02',footwear:'sneakers',indices:[7224,7878],bodyAxes:[.5,-.4,.35],seatSource:'male_elegantsuit01',failureSource:null},
 {id:'female-sport-shorts',sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02',initial:'female_sportsuit01',footwear:'mary_jane',indices:[5172,8892],bodyAxes:[.5,-.4,.35],seatSource:'female_casualsuit02',failureSource:null}
];
const goldenSlots=golden=>['upper','lower'].filter(slot=>Object.hasOwn(golden,slot+'Indices'));
const legacyId=id=>Object.hasOwn(LEGACY_SOURCE_GOLDEN,id);
const nonClothing=r=>({base:Object.fromEntries(Object.entries(r.base).filter(([k])=>k!=='outfitId')),slots:Object.fromEntries(Object.entries(r.slots).filter(([k])=>k!=='upper'&&k!=='lower'))});
function startRecipe(pair){
 let r=initialRecipe(pair.sex);
 const baseSource=pair.baseSource??pair.lower;
 const outfit=CAS_RUNTIME_OUTFITS[pair.sex].includes(baseSource)?baseSource:r.base.outfitId;
 r=editStudioRecipe(r,'outfit',outfit);
 for(const [index,value] of [.5,-.4,.35].entries())r=editStudioRecipe(r,'axis'+index,value);
 for(const [index,value] of [-.8,.45,.75].entries())r=editStudioRecipe(r,'axis'+(index+3),value);
 r=editStudioRecipe(r,'footwear',pair.sex==='male'?'sneakers':'mary_jane');
 return r;
}
function choosePair(pair){
 let r=startRecipe(pair);
 r=editStudioRecipe(r,'lower',pair.lower);
 const beforeLower=clone(r.slots.lower);
 r=editStudioRecipe(r,'upper',pair.upper);
 assert.deepEqual(r.slots.lower,beforeLower,'upper edit retained selected lower');
 const beforeUpper=clone(r.slots.upper);
 r=editStudioRecipe(r,'lower',pair.lower);
 assert.deepEqual(r.slots.upper,beforeUpper,'lower edit retained selected upper');
 return r;
}

test('every admitted source has exactly its independently declared slots and input pins',()=>{
 assert.equal(WARDROBE_CATALOG.schema,1);
 assert.deepEqual(Object.keys(WARDROBE_CATALOG.sources).sort(),Object.keys(SOURCE_GOLDEN).sort());
 let legacyItems=0;
 for(const [id,golden] of Object.entries(SOURCE_GOLDEN)){
  const source=WARDROBE_CATALOG.sources[id];
  assert.equal(source.sex,golden.sex);
  assert.equal(source.bodyFamily,'cas-i2-'+golden.sex+'-v1');
  assert.equal(source.interface,'waist-v1');
  const slots=goldenSlots(golden),legacy=legacyId(id);
  assert.ok(slots.length>0&&slots.length<=2);
  assert.equal(source.garment.path,golden.path??(legacy?'i2/'+id+'-opaque.glb':undefined));
  assert.equal(source.garment.sha256,golden.sha256);
  assert.ok(Number.isInteger(source.garment.bytes)&&source.garment.bytes>0);
  if(Object.hasOwn(golden,'bytes'))assert.equal(source.garment.bytes,golden.bytes,'independent export size '+id);
  assert.deepEqual(Object.keys(source.parts).sort(),slots.slice().sort());
  assert.deepEqual(source.partition,legacy?{kind:'legacy-components-v1'}:{kind:'whole-slot-v1',slot:slots[0]});
  if(legacy){
   for(const [key,value] of Object.entries(LEGACY_SOURCE_GOLDEN[id]))assert.equal(golden[key],value,'frozen original witness '+id+'/'+key);
   assert.equal(source.garment.path,'i2/'+id+'-opaque.glb');
   assert.deepEqual(slots,['upper','lower']);
  }else{
   assert.equal(slots.length,1,'standalone source cannot invent the opposite slot');
   assert.equal(source.garment.path,'i2/'+id+'-garment.glb');
   assert.equal(source.garment.bytes,golden.bytes,'independent qualified export size');
   assert.deepEqual(source.coverage,golden.coverage);
   if(golden.templateMask){assert.equal(source.coveragePolicy,'template-inherited-'+slots[0]+'-v1');assert.equal(source.templateSource,golden.templateSource??'male_casualsuit02');}
   if(slots[0]==='lower'){assert.equal(source.baseSource,golden.baseSource);assert.equal(wardrobeBaseSource(golden.sex,id),golden.baseSource);assert.ok(legacyId(golden.baseSource));}
  }
  for(const slot of ['upper','lower']){
   assert.equal(WARDROBE_SLOT_SOURCES[golden.sex][slot].includes(id),slots.includes(slot));
   assert.equal(listModels(slot,golden.sex,{mode:'lab'}).some(row=>row.model===id),slots.includes(slot));
   if(!slots.includes(slot))continue;
   assert.ok(Number.isInteger(golden[slot+'Indices'])&&golden[slot+'Indices']>0&&golden[slot+'Indices']%3===0);
   assert.equal(source.parts[slot].triangles*3,golden[slot+'Indices']);
   if(legacy)legacyItems++;
  }
 }
 assert.equal(legacyItems,8);
 for(const id of Object.keys(LEGACY_SOURCE_GOLDEN))assert.ok(Object.hasOwn(SOURCE_GOLDEN,id),'historical source retained');
});

test('all supported pairs are independent expectations and the seven historical pairs remain exact',()=>{
 const actual=[];
 for(const sex of ['male','female'])for(const upper of WARDROBE_SLOT_SOURCES[sex].upper)for(const lower of WARDROBE_SLOT_SOURCES[sex].lower){
  if(compatibleWardrobe(sex,upper,lower))actual.push(pairId({sex,upper,lower}));
 }
 assert.deepEqual(actual.sort(),SUPPORTED_PAIR_GOLDEN.map(pairId).sort());
 const historical=SUPPORTED_PAIR_GOLDEN.filter(p=>legacyId(p.upper)&&legacyId(p.lower));
 assert.deepEqual(historical.slice().sort((a,b)=>pairId(a).localeCompare(pairId(b))),LEGACY_PAIR_GOLDEN.slice().sort((a,b)=>pairId(a).localeCompare(pairId(b))));
 assert.equal(historical.length,7);
 assert.equal(compatibleWardrobe('female','female_casualsuit02','female_sportsuit01'),false);
 assert.equal(compatibleWardrobe('male','male_elegantsuit01','female_casualsuit02'),false);
 assert.equal(compatibleWardrobe('female','male_casualsuit02','male_elegantsuit01'),false);
 for(const bad of [null,undefined,'unknown','constructor','prototype'])assert.equal(compatibleWardrobe('male',bad,'male_casualsuit02'),false);
});

for(const pair of SUPPORTED_PAIR_GOLDEN)test('stable recipe, UI choice and explicit full-outfit exits: '+pairId(pair),()=>{
 const before=startRecipe(pair),r=choosePair(pair);
 assert.equal(r.schema,2);assert.equal(r.base.outfitId,pair.baseSource??pair.lower);
 assert.deepEqual(r.slots.upper,{model:pair.upper,color:'original'});
 assert.deepEqual(r.slots.lower,{model:pair.lower,color:'original'});
 assert.deepEqual(nonClothing(r),nonClothing(before));
 assert.equal(qualifiedRuntimeAppearance(r),true);
 const stored=JSON.stringify(r),restored=restoreRecipe(JSON.parse(stored));
 assert.equal(JSON.stringify(restored),stored,'existing schema2 JSON shape and values are unchanged');
 assert.deepEqual(wardrobeSelection(restored),pair.upper===pair.lower?null:{schema:1,upper:pair.upper,lower:pair.lower});
 assert.equal(wardrobeKey(restored),pair.legacy??null);
 const fields=studioAppearanceFields(restored).flatMap(group=>group.fields),upper=fields.find(v=>v.id==='upper'),lower=fields.find(v=>v.id==='lower');
 assert.equal(upper.value,pair.upper);assert.equal(lower.value,pair.lower);
 assert.ok(upper.options.some(([id])=>id===pair.upper));assert.ok(lower.options.some(([id])=>id===pair.lower));
 for(const field of ['upper','lower']){
  const exited=editStudioRecipe(restored,field,'none');
  assert.equal(Object.hasOwn(exited.slots,'upper'),false);assert.equal(Object.hasOwn(exited.slots,'lower'),false);
  assert.deepEqual(nonClothing(exited),nonClothing(restored));
  assert.equal(qualifiedRuntimeAppearance(exited),true);assert.equal(wardrobeSelection(exited),null);
  assert.ok(CAS_RUNTIME_OUTFITS[pair.sex].includes(exited.base.outfitId),'separate-only lower cannot leak as a full outfit');
 }
 assert.equal(JSON.stringify(r),stored,'edits and restores do not mutate the input');
});

for(const [id,golden] of Object.entries(SOURCE_GOLDEN))if(goldenSlots(golden).length===1)test('standalone item is eligible only in its authored slot: '+id,()=>{
 const [slot]=goldenSlots(golden),other=slot==='upper'?'lower':'upper',sex=golden.sex;
 assert.equal(CAS_RUNTIME_OUTFITS[sex].includes(id),false,'a partial source is never a full outfit');
 assert.equal(CAS_RUNTIME_SEPARATE_BASES[sex].includes(id),false,'a standalone item cannot become a lower base or seat source');
 for(const outfit of CAS_RUNTIME_OUTFITS[sex]){
  const baseline=editStudioRecipe(initialRecipe(sex),'outfit',outfit),stored=JSON.stringify(baseline);
  const fields=studioAppearanceFields(baseline).flatMap(group=>group.fields);
  assert.equal(fields.find(field=>field.id===other).options.some(([value])=>value===id),false);
  assert.equal(fields.find(field=>field.id==='outfit').options.some(([value])=>value===id),false);
  assert.throws(()=>editStudioRecipe(baseline,other,id));
  assert.throws(()=>editStudioRecipe(baseline,'outfit',id));
  assert.equal(JSON.stringify(baseline),stored,'rejected slot/outfit changes preserve the prior recipe');
 }
 assert.equal(qualifiedRuntimeAppearance({sex,axes:[0,0,0],outfitId:id}),false,'a bare legacy recipe cannot promote a standalone source');
 const pairs=SUPPORTED_PAIR_GOLDEN.filter(pair=>pair[slot]===id);
 assert.ok(pairs.length>0,'every admitted item has an independently declared usable pair');
 for(const pair of pairs){
  const r=choosePair(pair),stored=JSON.stringify(r);
  assert.equal(wardrobeKey(r),null,'new pairs do not invent a historical asset alias');
  assert.deepEqual(wardrobeSelection(r),{schema:1,upper:pair.upper,lower:pair.lower});
  const wrong=clone(r);wrong.slots[other]={model:id,color:'original'};
  if(other==='lower')wrong.base.outfitId=id;
  assert.deepEqual(restoreRecipe(wrong),wrong,'restore preserves unsupported data without admitting it');
  assert.ok(project(wrong,{mode:'lab'}).issues.some(issue=>issue.slot===other&&issue.reason==='unknown-model'));
  assert.equal(qualifiedRuntimeAppearance(wrong),false);assert.throws(()=>wardrobeSelection(wrong));
  const half=clone(r);delete half.slots[other];
  assert.deepEqual(restoreRecipe(half),half);assert.equal(qualifiedRuntimeAppearance(half),false);assert.throws(()=>wardrobeSelection(half));
  assert.equal(JSON.stringify(r),stored);
 }
});

test('W08 recolors cannot inherit the unqualified female reverse pair',()=>{
 const expected=['female_top_plum01','female_top_stripe01'];
 assert.deepEqual(WARDROBE_CATALOG.holds.filter(h=>h.reason==='inherited-parent-held-pair').map(h=>h.upper).sort(),expected);
 for(const upper of expected){
  assert.equal(compatibleWardrobe('female',upper,'female_sportsuit01'),false);
  const sports=initialRecipe('female'),saved=JSON.stringify(sports);
  assert.throws(()=>editStudioRecipe(sports,'upper',upper));
  assert.equal(studioAppearanceFields(sports).flatMap(g=>g.fields).find(f=>f.id==='upper').options.some(([id])=>id===upper),false);
  assert.equal(JSON.stringify(sports),saved);
  const casual=editStudioRecipe(editStudioRecipe(sports,'outfit','female_casualsuit02'),'upper',upper);
  assert.equal(qualifiedRuntimeAppearance(casual),true);
  assert.throws(()=>editStudioRecipe(casual,'lower','female_sportsuit01'));
  const forged=clone(casual);forged.base.outfitId='female_sportsuit01';forged.slots.lower={model:'female_sportsuit01',color:'original'};
  const restored=restoreRecipe(forged);assert.deepEqual(restored,forged);assert.equal(qualifiedRuntimeAppearance(restored),false);assert.throws(()=>wardrobeSelection(restored));
 }
});

test('standalone lower selection preserves the exact original base and all inherited holds',()=>{
 const baseBefore=initialRecipe('female');
 for(const [id,golden] of Object.entries(SOURCE_GOLDEN))if(golden.baseSource){
  assert.equal(wardrobeBaseSource(golden.sex,id),golden.baseSource);
  assert.equal(wardrobeBaseSource(golden.sex==='male'?'female':'male',id),null);
  for(const pair of SUPPORTED_PAIR_GOLDEN.filter(p=>p.lower===id)){
   const r=choosePair(pair),saved=JSON.stringify(r),forged=clone(r);
   forged.base.outfitId=id;
   assert.deepEqual(restoreRecipe(forged),forged);
   assert.equal(qualifiedRuntimeAppearance(forged),false);
   assert.throws(()=>wardrobeSelection(forged));
   const previous=editStudioRecipe(r,'lower',golden.baseSource);
   assert.deepEqual(previous.slots.upper,r.slots.upper);
   assert.equal(previous.base.outfitId,r.base.outfitId);
   assert.deepEqual(editStudioRecipe(previous,'lower',id),r);
   assert.equal(JSON.stringify(r),saved);
  }
 }
 for(const upper of ['female_casualsuit02','female_top_plum01','female_top_stripe01']){
  const r=editStudioRecipe(baseBefore,'lower','female_sport_navy01');
  assert.equal(compatibleWardrobe('female',upper,'female_sport_navy01'),false);
  assert.throws(()=>editStudioRecipe(r,'upper',upper));
  const held=clone(r);held.slots.upper={model:upper,color:'original'};
  assert.deepEqual(restoreRecipe(held),held);
  assert.equal(qualifiedRuntimeAppearance(held),false);
  assert.throws(()=>wardrobeSelection(held));
 }
});

test('invalid partial/held/future choices never silently become an admitted pair',()=>{
 const baseline=choosePair(LEGACY_PAIR_GOLDEN[1]),saved=JSON.stringify(baseline);
 for(const mutate of [
  r=>{delete r.slots.lower},
  r=>{delete r.slots.upper},
  r=>{r.slots.lower=null},
  r=>{r.slots.upper={model:'male_future_upper',color:'original'}},
  r=>{r.slots.lower={model:'female_casualsuit02',color:'original'}},
  r=>{r.base.outfitId='male_elegantsuit01'}
 ]){
  const r=clone(baseline);mutate(r);
  const restored=restoreRecipe(r);assert.deepEqual(restored,r,'restore retains data without granting eligibility');
  assert.equal(qualifiedRuntimeAppearance(restored),false);assert.throws(()=>wardrobeSelection(restored));
 }
 const held=initialRecipe('female');held.base.outfitId='female_sportsuit01';
 held.slots.upper={model:'female_casualsuit02',color:'original'};held.slots.lower={model:'female_sportsuit01',color:'original'};
 assert.equal(qualifiedRuntimeAppearance(restoreRecipe(held)),false);assert.throws(()=>wardrobeSelection(held));
 for(const field of ['upper','lower']){
  assert.throws(()=>editStudioRecipe(baseline,field,'unknown'));
  assert.equal(JSON.stringify(baseline),saved,'rejected edit does not alter prior complete recipe');
 }
 const bare=initialRecipe('male');bare.base.outfitId='male_elegantsuit01';
 assert.equal(qualifiedRuntimeAppearance(bare),false,'separate-only source needs a complete pair');
});

test('original full outfit cards and legacy paths retain their existing contract',()=>{
 assert.deepEqual(CAS_RUNTIME_OUTFITS.male,['male_casualsuit02','male_worksuit01']);
 assert.deepEqual(CAS_RUNTIME_OUTFITS.female,['female_casualsuit02','female_sportsuit01']);
 for(const sex of ['male','female'])for(const outfitId of CAS_RUNTIME_OUTFITS[sex]){
  const legacy={sex,axes:[.5,-.4,.35],outfitId},raw=JSON.stringify(legacy),r=migrateLegacy(legacy);
  assert.equal(JSON.stringify(legacy),raw);assert.deepEqual(r.base,legacy);assert.deepEqual(r.slots,{});
  assert.equal(wardrobeSelection(r),null);assert.equal(qualifiedRuntimeAppearance(r),true);
  const entered=editStudioRecipe(initialRecipe(sex),'outfit',outfitId);
  assert.equal(wardrobeSelection(entered),null);assert.equal(qualifiedRuntimeAppearance(entered),true);
 }
});

test('historical cases stay exact and bounded risk cases cover every new standalone item',()=>{
 const original=WARDROBE_CASES.filter(p=>legacyId(p.upper)&&legacyId(p.lower));
 assert.deepEqual(original.slice().sort((a,b)=>a.id.localeCompare(b.id)),LEGACY_CASE_GOLDEN.slice().sort((a,b)=>a.id.localeCompare(b.id)));
 assert.equal(original.length,3);assert.equal(original.filter(p=>p.failureSource).length,1);
 assert.equal(new Set(WARDROBE_CASES.map(row=>row.id)).size,WARDROBE_CASES.length);
 const admitted=new Set(SUPPORTED_PAIR_GOLDEN.map(pairId));
 for(const row of WARDROBE_CASES){
  assert.equal(wardrobeCase(row.id),row);assert.ok(Object.isFrozen(row));
  assert.ok(admitted.has(pairId(row)),'real risk case must be an independently admitted pair');
  assert.notEqual(row.upper,row.lower,'separate whole-source input path');
  assert.deepEqual(row.indices,[SOURCE_GOLDEN[row.upper].upperIndices,SOURCE_GOLDEN[row.lower].lowerIndices]);
  assert.equal(row.seatSource,row.baseSource??row.lower);
  assert.equal(row.bodyAxes.length,3);assert.ok(row.bodyAxes.every(v=>Number.isFinite(v)&&v>=-1&&v<=1));
  assert.deepEqual(STANDING_ENDPOINTS,[[-1,-1,-1],[1,1,1]]);
  assert.ok(FOOTWEAR_GOLDEN[row.footwear]);assert.ok(FOOTWEAR_GOLDEN[row.footwear].indices.length>0);
  assert.equal(row.sex,SOURCE_GOLDEN[row.upper].sex);assert.equal(row.sex,SOURCE_GOLDEN[row.lower].sex);
  if(row.failureSource)assert.ok([row.upper,row.lower].includes(row.failureSource));
 }
 const standalone=Object.entries(SOURCE_GOLDEN).filter(([,golden])=>goldenSlots(golden).length===1);
 for(const [id,golden] of standalone){const [slot]=goldenSlots(golden);assert.ok(WARDROBE_CASES.some(row=>row[slot]===id),'actual case covers new item '+id);}
 if(standalone.length)assert.ok(WARDROBE_CASES.some(row=>standalone.some(([id])=>row.failureSource===id)),'a new standalone resource exercises real cold failure/recovery');
 assert.throws(()=>wardrobeCase('unknown'));assert.throws(()=>wardrobeCase(''));
});

test('descriptor partition and canonical mask boundaries have executable positive and negative fixtures',()=>{
 execFileSync('python3',[fileURLToPath(new URL('./test_cas_wardrobe_items.py',import.meta.url))],{encoding:'utf8',timeout:30000});
});

test('generic case trigger follows explicit owned inputs, never a branch name or unknown-base skip',()=>{
 const all=WARDROBE_CASES.map(v=>v.id);
 for(const file of [
  'src/cas-wardrobe-catalog.mjs','src/appearance-recipe.mjs','src/cas-runtime-catalog.mjs','src/cas-studio-creator-model.mjs',
  'scripts/cas-wardrobe-compose.mjs','scripts/cas-wardrobe-items.py','scripts/cas-wardrobe-qualification.mjs','scripts/cas-wardrobe-lower-qualification.mjs','scripts/cas-wardrobe-seat.mjs',
  'scripts/stage-cas-wardrobe.py','scripts/stage-cas-runtime.py','scripts/cas-pages-layout.py','scripts/cas-studio-pages-candidate.py',
  'tests/cas-studio-production-browser.mjs','tests/cas-studio-wardrobe-cases.mjs','tests/cas-studio-wardrobe-contract.test.js',
  'scripts/cas-footwear-compose.mjs','assets/cas-footwear-v1/male_sneakers.glb',
  'assets/cas-elegant-v1/new-source.glb','assets/cas-wardrobe-template-v1/lock.json','assets/cas-wardrobe-template-v2/lock.json','assets/cas-wardrobe-template-v3/lock.json','assets/cas-wardrobe-template-v4/lock.json','assets/cas-wardrobe-template-v5/lock.json','scripts/stage-cas-wardrobe-batch-assets.py','tests/test_cas_wardrobe_items.py','tests/test_cas_wardrobe_transport.py','.github/workflows/pages.yml','.github/workflows/ci-targeted.yml'
 ]){
  const plan=wardrobeCasePlan([file]);assert.equal(plan.required,true,file);assert.deepEqual(plan.caseIds,all);assert.deepEqual(plan.affectedPaths,[file]);
 }
 assert.deepEqual(wardrobeCasePlan(['README.md','src/cas-studio-creator-ui.mjs','src/day-night.js']).caseIds,[]);
 assert.equal(wardrobeCasePlan([]).required,false);
 assert.deepEqual(wardrobeCasePlan([],{knownBase:false}).caseIds,all,'unknown base must fail closed');
 assert.throws(()=>wardrobeCasePlan(null));assert.throws(()=>wardrobeCasePlan([3]));
});
