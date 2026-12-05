import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {editStudioRecipe,initialRecipe,studioRecipeKey} from '../src/cas-studio-creator-model.mjs';
import {restoreRecipe,project} from '../src/appearance-recipe.mjs';
import {CAS_RUNTIME_FOOTWEAR} from '../src/cas-runtime-catalog.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('footwear has independent canonical history keys, explicit removal and sex allowlist',()=>{
 for(const sex of ['male','female']){
  const base=editStudioRecipe(initialRecipe(sex),'footwear','none'),keys=new Set([studioRecipeKey(base)]);
  for(const id of CAS_RUNTIME_FOOTWEAR[sex]){
   const r=editStudioRecipe(base,'footwear',id);assert.deepEqual(restoreRecipe(JSON.parse(JSON.stringify(r))),r);assert.equal(project(r,{mode:'lab'}).effective.footwear.model,id);assert.ok(project({...r,slots:{...r.slots,footwear:{model:id,color:'unknown'}}},{mode:'lab'}).issues.some(i=>i.slot==='footwear'));keys.add(studioRecipeKey(r));
   const barefoot=editStudioRecipe(r,'footwear','none');assert.equal(barefoot.slots.footwear,null);assert.equal(project(barefoot,{mode:'lab'}).effective.footwear.kind,'none');
  }
  assert.equal(keys.size,1+CAS_RUNTIME_FOOTWEAR[sex].length);assert.equal(base.slots.footwear,null);
 }
});
test('only the pinned footwear runtime payload and licenses are eligible for release',()=>{
 const m=JSON.parse(read('assets/cas-footwear-v1/manifest.json'));
 const files=Object.keys(m.files).sort();assert.equal(files.length,8);
 assert.ok(files.every(n=>/^footwear\/(male_sneakers|female_(?:mary_jane|ballet))(?:\.glb|-coverage\.json)$/.test(n)||/^licenses\/(?:CC0-1.0|FOOTWEAR-NOTICES)\.txt$/.test(n)));
 for(const v of Object.values(m.files)){assert.ok(/^[a-f0-9]{64}$/.test(v.sha256));assert.ok(v.bytes>0&&v.bytes<20000000)}
});
