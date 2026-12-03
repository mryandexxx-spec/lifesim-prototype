import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {initialRecipe,editStudioRecipe,studioAppearanceFields,studioCreationPayload,studioRecipeKey,studioThumbnail} from '../src/cas-studio-creator-model.mjs';
import {qualifiedRuntimeAppearance} from '../src/cas-runtime-catalog.mjs';
const draft={firstName:'Вера',lastName:'Тест',traits:['temperament.calm','habits.neat'],preferences:{likes:[],dislikes:[]},aspirationId:'career'};
const receipt=r=>({ready:true,pending:null,error:null,appearance:r,lastRender:{recipeKey:studioRecipeKey(r)},rows:[{status:'ready',visible:true,fallback:false,bones:104,recipe:r}]});
test('existing complete appearance controls and sex-specific catalogue are retained',()=>{
 for(const sex of ['female','male']){
  const r=initialRecipe(sex),fields=studioAppearanceFields(r).flatMap(g=>g.fields);
  assert.deepEqual(fields.filter(f=>f.range).map(f=>f.id),['axis0','axis1','axis2']);
  for(const id of ['outfit','hair-model','hair','brows','skin','iris','headwear'])assert.ok(fields.some(f=>f.id===id),id);
  for(const id of ['beard','moustache','stubble'])assert.equal(fields.some(f=>f.id===id),sex==='male');
  for(const f of fields)if(f.options)for(const [v] of f.options)assert.ok(qualifiedRuntimeAppearance(editStudioRecipe(r,f.id,v)),f.id+v);
 }
});
test('atomic hair profile update, incompatible hat requires explicit removal',()=>{
 const r=initialRecipe('female'),hat=editStudioRecipe(r,'headwear','blue');
 assert.throws(()=>editStudioRecipe(hat,'hair-model','short02'),/снимите/);
 const short=editStudioRecipe(editStudioRecipe(hat,'headwear','none'),'hair-model','short02');
 assert.equal(short.slots.brows.model,'eyebrow001');assert.equal(short.slots.lashes.model,'eyelashes01');
 assert.equal(hat.slots.hair.model,'ponytail01');assert.equal(hat.slots.headwear.color,'blue');
 const male=editStudioRecipe(short,'sex','male');assert.equal(male.base.sex,'male');assert.equal(male.slots.beard,null);
});
test('canonical creation requires exact rendered native recipe and valid personality, never implicitly admits',()=>{
 const r=initialRecipe('female'),p=studioCreationPayload(draft,receipt(r));
 assert.deepEqual(Object.keys(p),['identity','personality','aspirationId','appearance']);assert.equal(p.identity.lifeStage,'adult');assert.deepEqual(p.appearance,r);assert.notEqual(p.appearance,r);
 for(const bad of [{...draft,firstName:'<x>'},{...draft,traits:['temperament.calm']},{...draft,aspirationId:'missing'}])assert.throws(()=>studioCreationPayload(bad,receipt(r)));
 for(const bad of [{...receipt(r),pending:2},{...receipt(r),error:'asset'},{...receipt(r),lastRender:{recipeKey:'old'}},{...receipt(r),rows:[{...receipt(r).rows[0],fallback:true}]},{...receipt(r),rows:[{...receipt(r).rows[0],recipe:initialRecipe('male')}]}])assert.throws(()=>studioCreationPayload(draft,bad));
});

test('all eight actual catalog tiles resolve to pinned compact pair atlases, only for matching sex and field',()=>{
 const dir=new URL('../assets/cas-studio-v1/',import.meta.url),m=JSON.parse(readFileSync(new URL('manifest.json',dir),'utf8'));
 assert.equal(m.atlases.length,4);let bytes=0;
 for(const a of m.atlases){const b=readFileSync(new URL(a.file,dir));bytes+=b.length;assert.equal(b.length,a.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),a.sha256);assert.equal(b.toString('ascii',8,12),'WEBP');const options=studioAppearanceFields(initialRecipe(a.sex)).flatMap(g=>g.fields).find(f=>f.id===a.field).options.map(([id])=>id);assert.deepEqual([...options].sort(),[...a.options].sort());a.options.forEach((v,i)=>{const t=studioThumbnail(a.sex,a.field,v);assert.equal(t.url,new URL(a.file,dir).href);assert.equal(t.index,i);assert.equal(t.height,a.height)})}
 assert.equal(bytes,4432);assert.equal(studioThumbnail('male','hair-model','ponytail01'),null);assert.equal(studioThumbnail('female','outfit','male_worksuit01'),null);assert.equal(studioThumbnail('male','skin','original'),null);
});
