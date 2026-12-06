import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,tickHousehold,getActor} from '../src/household.js';
import {newGame,SAVE_KEY} from '../src/simulation.js';
import {createProfile} from '../src/trait-catalog.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {characterDirectory,proposeCharacterCreation,commitCharacterCreation,CharacterLibraryError,normalizeLibrarySchema} from '../src/character-library.js';
import {migrateLegacy,proposeSelection,project} from '../src/appearance-recipe.mjs';
import {writeV1Save,readV1Save} from '../src/qsk-09-save-safety.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const legacy=(sex='female')=>({sex,axes:[.13,-.7,.45],outfitId:sex+'_casualsuit02'});
const draft=(appearance=legacy(),n=1)=>({identity:{firstName:'Персонаж '+n,lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance});
function full(){
 const root=newHousehold(),extra=id=>({id,identity:{firstName:id,lastName:'',lifeStage:'adult'},actor:newGame()});
 root.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3'),resident_4:extra('resident_4')},linksByResident:Object.fromEntries(['alex','mira','resident_3','resident_4'].map(id=>[id,{familyId:'family_1',dwellingId:'dwelling_1'}])),kinship:[]};
 return loadHousehold(copy(root));
}
function extended(sex='male'){
 let r=migrateLegacy(legacy(sex));const set=(slot,model,color='original')=>{r=proposeSelection(r,slot,{model,color},{mode:'lab'})};
 set('hair',sex==='male'?'short02':'ponytail01','brown');
 set('iris','reference_iris','green');set('headwear','cloche','blue');set('skin','reference_skin','deep');
 return r
}
function create(root,d){
 const p=proposeCharacterCreation(root,d,loadHousehold);assert.equal(p.ok,true,p.reason);let bytes;
 const c=commitCharacterCreation(root,p,v=>{bytes=v});assert.equal(c.ok,true,c.reason);
 return {root:loadHousehold(JSON.parse(bytes)),id:p.id,bytes}
}
test('legacy root and old library remain in original schemas; extend only when explicitly creating v2',()=>{
 let root=full();assert.equal(Object.hasOwn(root,'characterLibrary'),false);
 root=create(root,draft()).root;const before=JSON.stringify(root.characterLibrary.profilesById.resident_5);
 assert.equal(root.characterLibrary.schema,1);
 const r=create(root,draft(extended(),2));assert.equal(r.root.version,1);assert.equal(r.root.characterLibrary.schema,2);assert.equal(JSON.stringify(r.root.characterLibrary.profilesById.resident_5),before);
 assert.deepEqual(characterDirectory(r.root).getUnassignedProfile(r.id).appearance,extended());
 const again=create(r.root,draft(legacy(),3));assert.equal(again.root.characterLibrary.schema,2);assert.deepEqual(characterDirectory(again.root).getUnassignedProfile(again.id).appearance,legacy())
});
test('mixed recipes persist via actual household loader, save key and storage boundary, without household admission',()=>{
 let root=full(),bytes=JSON.stringify(root),writes=0;
 const storage={getItem:k=>{assert.equal(k,SAVE_KEY);return bytes},setItem:(k,v)=>{assert.equal(k,SAVE_KEY);writes++;bytes=v}};
 const population=JSON.stringify(root.population),active=residentIdsForSimulation(root);
 for(let i=0;i<8;i++){
  const appearance=i%3===0?legacy():extended(i%2?'male':'female'),d=draft(appearance,i),p=proposeCharacterCreation(root,d,loadHousehold);assert.equal(p.ok,true,p.reason);assert.equal(p.id,'resident_'+(i+5));
  assert.equal(JSON.stringify(root),p.base);
  const c=commitCharacterCreation(root,p,v=>writeV1Save(storage,SAVE_KEY,JSON.parse(v)).ok);assert.equal(c.ok,true,c.reason);
  root=loadHousehold(readV1Save(storage,SAVE_KEY).value);assert.deepEqual(root.characterLibrary,p.root.characterLibrary);
  assert.deepEqual(characterDirectory(root).getUnassignedProfile(p.id).appearance,appearance);assert.equal(JSON.stringify(root.population),population);
 }
 assert.equal(writes,8);assert.equal(characterDirectory(root).ids.length,12);assert.deepEqual(residentIdsForSimulation(root),active);
 const lib=JSON.stringify(root.characterLibrary);tickHousehold(root,.25);assert.equal(JSON.stringify(root.characterLibrary),lib);
 for(const id of Object.keys(root.characterLibrary.profilesById)){assert.equal(getActor(root,id),null);assert.equal(Object.hasOwn(root.actionQueues.byResident,id),false);assert.equal(Object.hasOwn(root.careerSystem.byResident,id),false);assert.equal(root.socialGraph.persons.includes(id),false)}
});
test('future model and slot survive actual loader and future commits, project to safe legacy',()=>{
 let {root,id}=create(full(),draft(extended()));root.characterLibrary.profilesById[id].appearance.slots.futureSlot={model:'future_model',color:'new_color'};
 root.characterLibrary.profilesById[id].appearance.slots.hair={model:'future_hair',color:'original'};
 const original=JSON.stringify(root.characterLibrary.profilesById[id].appearance);
 root=loadHousehold(copy(root));assert.equal(JSON.stringify(characterDirectory(root).getUnassignedProfile(id).appearance),original);
 const r=project(root.characterLibrary.profilesById[id].appearance);assert.equal(r.effective.hair.kind,'legacy');assert.ok(r.issues.some(x=>x.reason==='unknown-slot'));
 root=create(root,draft(legacy())).root;assert.equal(JSON.stringify(root.characterLibrary.profilesById[id].appearance),original)
});
test('creation rejects held or incompatible and unknown options, does not consume serial',()=>{
 const root=full(),before=JSON.stringify(root),good=extended();
 for(const slots of [{...good.slots,hair:{model:'long01',color:'original'}},{...good.slots,footwear:{model:'heels',color:'original'}},{...good.slots,headwear:{model:'newsboy',color:'original'}},{...good.slots,hair:{model:'ponytail01',color:'original'}},{...good.slots,futureSlot:{model:'future_model',color:'original'}}]){
  assert.equal(proposeCharacterCreation(root,draft({...good,slots}),loadHousehold).ok,false)
 }
 assert.equal(JSON.stringify(root),before);assert.equal(proposeCharacterCreation(root,draft(good),loadHousehold).id,'resident_5')
});
test('extended save fails closed on malformed recipe, unsupported schema and active collision',()=>{
 const {root,id}=create(full(),draft(extended()));const lib=root.characterLibrary;
 for(const modify of [r=>r.characterLibrary.schema=1,r=>r.characterLibrary.schema=3,r=>r.characterLibrary.profilesById[id].appearance.schema=3,r=>r.characterLibrary.profilesById[id].appearance.slots={hair:{model:'short02',color:1}},r=>r.characterLibrary.profilesById[id].appearance.base.axes=[0,0,2],r=>{r.characterLibrary.profilesById.resident_3={...r.characterLibrary.profilesById[id],id:'resident_3'}}]){
  const broken=copy(root);modify(broken);assert.throws(()=>loadHousehold(broken),CharacterLibraryError)
 }
 assert.deepEqual(loadHousehold(copy(root)).characterLibrary,lib)
});
test('failed or stale persistence never replaces live root or consumes ID',()=>{
 const root=full(),p=proposeCharacterCreation(root,draft(extended()),loadHousehold),before=JSON.stringify(root);assert.equal(p.ok,true,p.reason);let writes=0;
 assert.deepEqual(commitCharacterCreation(root,p,()=>{writes++;throw Error('quota')}),{ok:false,reason:'storage-failed'});assert.equal(JSON.stringify(root),before);
 root.minutes++;assert.deepEqual(commitCharacterCreation(root,p,()=>{writes++;}),{ok:false,reason:'stale-state'});root.minutes--;assert.equal(writes,1);
 assert.equal(proposeCharacterCreation(root,draft(extended()),loadHousehold).id,p.id)
});

test('independent footwear survives outfit changes and actual library save/reload; barefoot legacy stays unchanged',async()=>{
 const {initialRecipe,editStudioRecipe}=await import('../src/cas-studio-creator-model.mjs');
 const {CAS_RUNTIME_FOOTWEAR,CAS_RUNTIME_OUTFITS}=await import('../src/cas-runtime-catalog.mjs');
 let root=full();
 for(const sex of ['female','male'])for(const shoe of [...CAS_RUNTIME_FOOTWEAR[sex],null]){
  let r=editStudioRecipe(initialRecipe(sex),'footwear',shoe??'none');
  const selected=copy(r.slots.footwear);
  for(const outfit of CAS_RUNTIME_OUTFITS[sex]){
   r=editStudioRecipe(r,'outfit',outfit);assert.deepEqual(r.slots.footwear,selected);
   const created=create(root,draft(r));root=created.root;
   assert.deepEqual(characterDirectory(root).getUnassignedProfile(created.id).appearance,r);
  }
  assert.throws(()=>editStudioRecipe(r,'footwear',sex==='female'?'sneakers':'ballet'));
  assert.throws(()=>editStudioRecipe(r,'footwear','heels'));
 }
 const original=legacy();assert.deepEqual(migrateLegacy(original),{schema:2,base:original,slots:{}});
 assert.equal(loadHousehold(copy(root)).version,1);
});

test('mixed separates preserve exact recipe through actual registry persistence',async()=>{const {initialRecipe,editStudioRecipe}=await import('../src/cas-studio-creator-model.mjs');let r=initialRecipe('female');r=editStudioRecipe(r,'lower','female_casualsuit02');const created=create(full(),draft(r));assert.deepEqual(characterDirectory(created.root).getUnassignedProfile(created.id).appearance,r);const invalid=copy(r);delete invalid.slots.lower;assert.equal(proposeCharacterCreation(created.root,draft(invalid),loadHousehold).ok,false);});

test('male independent upper-only variant persists through actual library creation',async()=>{const {initialRecipe,editStudioRecipe}=await import('../src/cas-studio-creator-model.mjs');const r=editStudioRecipe(initialRecipe('male'),'upper','male_elegantsuit01');const created=create(full(),draft(r));assert.deepEqual(characterDirectory(created.root).getUnassignedProfile(created.id).appearance,r);});

test('classic trousers save and admit exact pairs; restored incomplete or future pairs stay in the library',async()=>{
 const {initialRecipe,editStudioRecipe}=await import('../src/cas-studio-creator-model.mjs');
 const {proposeResidentAdmission,commitResidentAdmission}=await import('../src/a5-admission.mjs');
 for(const upper of ['male_casualsuit02','male_elegantsuit01'])for(const shoe of ['sneakers','none']){
  let r=initialRecipe('male');
  for(const [field,value] of [['axis0',.5],['axis1',-.4],['axis2',.35],['axis3',-.8],['footwear',shoe],['lower','male_elegantsuit01'],['upper',upper]])r=editStudioRecipe(r,field,value);
  const created=create(loadHousehold(copy(newHousehold())),draft(r));
  assert.deepEqual(characterDirectory(created.root).getUnassignedProfile(created.id).appearance,r);
  const badRecipes=[];
  for(const slot of ['upper','lower']){const half=copy(r);delete half.slots[slot];badRecipes.push(half);}
  const bare=copy(r);delete bare.slots.upper;delete bare.slots.lower;badRecipes.push(bare);
  badRecipes.push({sex:'male',axes:[.5,-.4,.35],outfitId:'male_elegantsuit01'});
  badRecipes.push({...r,slots:{...r.slots,upper:{model:'male_future_top',color:'original'}}});
  for(const invalid of badRecipes){
   assert.equal(proposeCharacterCreation(created.root,draft(invalid),loadHousehold).ok,false);
   const saved=copy(created.root);saved.characterLibrary.profilesById[created.id].appearance=invalid;
   normalizeLibrarySchema(saved.characterLibrary);
   const restored=loadHousehold(saved),before=JSON.stringify(restored);
   assert.deepEqual(characterDirectory(restored).getUnassignedProfile(created.id).appearance,invalid);
   assert.equal(proposeResidentAdmission(restored,created.id).reason,'unsupported-appearance');
   assert.equal(JSON.stringify(restored),before);
  }
  const p=proposeResidentAdmission(created.root,created.id);assert.equal(p.ok,true,p.reason);let bytes;
  assert.equal(commitResidentAdmission(created.root,p,v=>{bytes=v}).ok,true);
  const loaded=loadHousehold(JSON.parse(bytes));assert.deepEqual(loaded.population.residentsById[created.id].appearance,r);
  assert.ok(residentIdsForSimulation(loaded).includes(created.id));assert.equal(loaded.characterLibrary.profilesById[created.id],undefined);
  assert.equal(loaded.version,1);assert.equal(SAVE_KEY,'lifesim.room01.v1');
 }
});
