/** Independent current-wardrobe expectations; no renderer or mutable save ownership. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {WARDROBE_CATALOG,WARDROBE_SLOT_SOURCES,compatibleWardrobe,wardrobeSelection} from '../src/cas-wardrobe-catalog.mjs';
import {restoreRecipe,migrateLegacy,wardrobeKey} from '../src/appearance-recipe.mjs';
import {initialRecipe,editStudioRecipe,studioAppearanceFields} from '../src/cas-studio-creator-model.mjs';
import {qualifiedRuntimeAppearance,CAS_RUNTIME_OUTFITS} from '../src/cas-runtime-catalog.mjs';
import {SOURCE_GOLDEN,FOOTWEAR_GOLDEN,SUPPORTED_PAIR_GOLDEN,WARDROBE_CASES,STANDING_ENDPOINTS,wardrobeCase,wardrobeCasePlan} from './cas-studio-wardrobe-cases.mjs';
const clone=v=>JSON.parse(JSON.stringify(v));
const pairId=p=>p.sex+':'+p.upper+'/'+p.lower;
const nonClothing=r=>({base:Object.fromEntries(Object.entries(r.base).filter(([k])=>k!=='outfitId')),slots:Object.fromEntries(Object.entries(r.slots).filter(([k])=>k!=='upper'&&k!=='lower'))});
function startRecipe(pair){
 let r=initialRecipe(pair.sex);
 const outfit=pair.sex==='male'?'male_casualsuit02':pair.upper;
 r=editStudioRecipe(r,'outfit',outfit);
 for(const [index,value] of [.5,-.4,.35].entries())r=editStudioRecipe(r,'axis'+index,value);
 for(const [index,value] of [-.8,.45,.75].entries())r=editStudioRecipe(r,'axis'+(index+3),value);
 r=editStudioRecipe(r,'footwear',pair.sex==='male'?'sneakers':'mary_jane');
 return r;
}
function choosePair(pair){
 let r=startRecipe(pair);
 r=editStudioRecipe(r,'upper',pair.upper);
 const beforeUpper=clone(r.slots.upper);
 r=editStudioRecipe(r,'lower',pair.lower);
 assert.deepEqual(r.slots.upper,beforeUpper,'lower edit retained selected upper');
 return r;
}

test('independent source/slot pins remain the eight authored existing items',()=>{
 assert.equal(WARDROBE_CATALOG.schema,1);
 assert.deepEqual(Object.keys(WARDROBE_CATALOG.sources).sort(),Object.keys(SOURCE_GOLDEN).sort());
 let items=0;
 for(const [id,golden] of Object.entries(SOURCE_GOLDEN)){
  const source=WARDROBE_CATALOG.sources[id];
  assert.equal(source.sex,golden.sex);
  assert.equal(source.bodyFamily,'cas-i2-'+golden.sex+'-v1');
  assert.equal(source.interface,'waist-v1');
  assert.equal(source.garment.path,'i2/'+id+'-opaque.glb');
  assert.equal(source.garment.sha256,golden.sha256);
  assert.ok(Number.isInteger(source.garment.bytes)&&source.garment.bytes>0);
  assert.deepEqual(Object.keys(source.parts).sort(),['lower','upper']);
  for(const slot of ['upper','lower']){
   assert.equal(source.parts[slot].triangles*3,golden[slot+'Indices']);
   assert.ok(WARDROBE_SLOT_SOURCES[golden.sex][slot].includes(id));items++;
  }
 }
 assert.equal(items,8);
});

test('all seven current compatible pairs are explicit independent expectations',()=>{
 const actual=[];
 for(const sex of ['male','female'])for(const upper of WARDROBE_SLOT_SOURCES[sex].upper)for(const lower of WARDROBE_SLOT_SOURCES[sex].lower){
  if(compatibleWardrobe(sex,upper,lower))actual.push(pairId({sex,upper,lower}));
 }
 assert.deepEqual(actual.sort(),SUPPORTED_PAIR_GOLDEN.map(pairId).sort());
 assert.equal(actual.length,7);
 assert.equal(compatibleWardrobe('female','female_casualsuit02','female_sportsuit01'),false);
 assert.equal(compatibleWardrobe('male','male_elegantsuit01','female_casualsuit02'),false);
 assert.equal(compatibleWardrobe('female','male_casualsuit02','male_elegantsuit01'),false);
 for(const bad of [null,undefined,'unknown','constructor','prototype'])assert.equal(compatibleWardrobe('male',bad,'male_casualsuit02'),false);
});

for(const pair of SUPPORTED_PAIR_GOLDEN)test('stable recipe, UI choice and explicit full-outfit exits: '+pairId(pair),()=>{
 const before=startRecipe(pair),r=choosePair(pair);
 assert.equal(r.schema,2);assert.equal(r.base.outfitId,pair.lower);
 assert.deepEqual(r.slots.upper,{model:pair.upper,color:'original'});
 assert.deepEqual(r.slots.lower,{model:pair.lower,color:'original'});
 assert.deepEqual(nonClothing(r),nonClothing(before));
 assert.equal(qualifiedRuntimeAppearance(r),true);
 const stored=JSON.stringify(r),restored=restoreRecipe(JSON.parse(stored));
 assert.equal(JSON.stringify(restored),stored,'existing schema2 JSON shape and values are unchanged');
 assert.deepEqual(wardrobeSelection(restored),pair.upper===pair.lower?null:{schema:1,upper:pair.upper,lower:pair.lower});
 assert.equal(wardrobeKey(restored),pair.legacy);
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

test('invalid partial/held/future choices never silently become an admitted pair',()=>{
 const baseline=choosePair(SUPPORTED_PAIR_GOLDEN[1]),saved=JSON.stringify(baseline);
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

test('three generic cases cover precisely the changed mixed paths with independent witnesses',()=>{
 const mixed=SUPPORTED_PAIR_GOLDEN.filter(p=>p.upper!==p.lower);
 assert.deepEqual(WARDROBE_CASES.map(pairId).sort(),mixed.map(pairId).sort());
 assert.equal(WARDROBE_CASES.length,3);assert.equal(WARDROBE_CASES.filter(p=>p.failureSource).length,1);
 for(const row of WARDROBE_CASES){
  assert.equal(wardrobeCase(row.id),row);assert.ok(Object.isFrozen(row));
  assert.deepEqual(row.indices,[SOURCE_GOLDEN[row.upper].upperIndices,SOURCE_GOLDEN[row.lower].lowerIndices]);
  assert.equal(row.seatSource,row.lower);
  assert.deepEqual(row.bodyAxes,[.5,-.4,.35]);assert.deepEqual(STANDING_ENDPOINTS,[[-1,-1,-1],[1,1,1]]);
  assert.ok(FOOTWEAR_GOLDEN[row.footwear]);assert.ok(FOOTWEAR_GOLDEN[row.footwear].indices.length>0);
  assert.equal(row.sex,SOURCE_GOLDEN[row.upper].sex);assert.equal(row.sex,SOURCE_GOLDEN[row.lower].sex);
 }
 assert.throws(()=>wardrobeCase('unknown'));assert.throws(()=>wardrobeCase(''));
});

test('generic case trigger follows explicit owned inputs, never a branch name or unknown-base skip',()=>{
 const all=WARDROBE_CASES.map(v=>v.id);
 for(const file of [
  'src/cas-wardrobe-catalog.mjs','src/appearance-recipe.mjs','src/cas-runtime-catalog.mjs','src/cas-studio-creator-model.mjs',
  'scripts/cas-wardrobe-compose.mjs','scripts/cas-wardrobe-items.py','scripts/cas-wardrobe-qualification.mjs','scripts/cas-wardrobe-seat.mjs',
  'scripts/stage-cas-wardrobe.py','scripts/stage-cas-runtime.py','scripts/cas-pages-layout.py','scripts/cas-studio-pages-candidate.py',
  'tests/cas-studio-production-browser.mjs','tests/cas-studio-wardrobe-cases.mjs','tests/cas-studio-wardrobe-contract.test.js',
  'scripts/cas-footwear-compose.mjs','assets/cas-footwear-v1/male_sneakers.glb',
  'assets/cas-elegant-v1/new-source.glb','.github/workflows/pages.yml','.github/workflows/ci-targeted.yml'
 ]){
  const plan=wardrobeCasePlan([file]);assert.equal(plan.required,true,file);assert.deepEqual(plan.caseIds,all);assert.deepEqual(plan.affectedPaths,[file]);
 }
 assert.deepEqual(wardrobeCasePlan(['README.md','src/cas-studio-creator-ui.mjs','src/day-night.js']).caseIds,[]);
 assert.equal(wardrobeCasePlan([]).required,false);
 assert.deepEqual(wardrobeCasePlan([],{knownBase:false}).caseIds,all,'unknown base must fail closed');
 assert.throws(()=>wardrobeCasePlan(null));assert.throws(()=>wardrobeCasePlan([3]));
});
