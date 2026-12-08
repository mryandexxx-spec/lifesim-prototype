import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {initialRecipe,editStudioRecipe,studioAppearanceFields,studioCreationPayload,studioRecipeKey,studioThumbnail} from '../src/cas-studio-creator-model.mjs';
import {qualifiedRuntimeAppearance} from '../src/cas-runtime-catalog.mjs';
import {restoreRecipe,migrateLegacy,faceAxes,appearanceFaceWeights,FACE_DEFAULT} from '../src/appearance-recipe.mjs';
import {SOURCE_GOLDEN,SUPPORTED_PAIR_GOLDEN} from './cas-studio-wardrobe-cases.mjs';
const legacyGarments=new Set(['male_casualsuit02','male_elegantsuit01','female_casualsuit02','female_sportsuit01']);
const draft={firstName:'Вера',lastName:'Тест',traits:['temperament.calm','habits.neat'],preferences:{likes:[],dislikes:[]},aspirationId:'career'};
const receipt=r=>({ready:true,pending:null,error:null,appearance:r,lastRender:{recipeKey:studioRecipeKey(r)},rows:[{status:'ready',visible:true,fallback:false,bones:104,recipe:r}]});
test('existing complete appearance controls and sex-specific catalogue are retained',()=>{
 for(const sex of ['female','male']){
  const r=initialRecipe(sex),fields=studioAppearanceFields(r).flatMap(g=>g.fields);
  assert.deepEqual(fields.filter(f=>f.range).map(f=>[f.id,f.label,f.value]),[['axis0','Полнота',r.base.axes[0]],['axis1','Мускулатура',r.base.axes[1]],['axis2','Пропорции',r.base.axes[2]],['axis3','Челюсть',.5],['axis4','Щёки',0],['axis5','Нос',0]]);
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
 for(const bad of [{...receipt(r),liveDraft:[.6,-.4,.35]},{...receipt(r),pending:2},{...receipt(r),error:'asset'},{...receipt(r),lastRender:{recipeKey:'old'}},{...receipt(r),rows:[{...receipt(r).rows[0],fallback:true}]},{...receipt(r),rows:[{...receipt(r).rows[0],recipe:initialRecipe('male')}]}])assert.throws(()=>studioCreationPayload(draft,bad));
});

test('all eight actual catalog tiles resolve to pinned compact pair atlases, only for matching sex and field',()=>{
 const dir=new URL('../assets/cas-studio-v1/',import.meta.url),m=JSON.parse(readFileSync(new URL('manifest.json',dir),'utf8'));
 assert.equal(m.atlases.length,4);let bytes=0;
 for(const a of m.atlases){const b=readFileSync(new URL(a.file,dir));bytes+=b.length;assert.equal(b.length,a.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),a.sha256);assert.equal(b.toString('ascii',8,12),'WEBP');const options=studioAppearanceFields(initialRecipe(a.sex)).flatMap(g=>g.fields).find(f=>f.id===a.field).options.map(([id])=>id);assert.deepEqual([...options].sort(),[...a.options].sort());a.options.forEach((v,i)=>{const t=studioThumbnail(a.sex,a.field,v);assert.equal(t.url,new URL(a.file,dir).href);assert.equal(t.index,i);assert.equal(t.height,a.height)})}
 assert.equal(bytes,4432);assert.equal(studioThumbnail('male','hair-model','ponytail01'),null);assert.equal(studioThumbnail('female','outfit','male_worksuit01'),null);assert.equal(studioThumbnail('male','skin','original'),null);
});

// Frozen legacy control values: compare all fields and independently generate
// exact expected pair rules. No GPU or claim of visual qualification here.
test('legacy catalog parity and body axis endpoints across outfit/hair/hat permutations',()=>{
 const colors=['original','black','brown','blond','copper','grey'];
 let accepted=0,rejected=0;
 for(const sex of ['female','male']){
  const male=sex==='male',r=initialRecipe(sex);
  const garments=male?['none','male_casualsuit02']:['none','female_casualsuit02','female_sportsuit01'];
  const extra=slot=>Object.entries(SOURCE_GOLDEN).filter(([id,golden])=>!legacyGarments.has(id)&&golden.sex===sex&&Object.hasOwn(golden,slot+'Indices')&&SUPPORTED_PAIR_GOLDEN.some(pair=>pair[slot]===id&&pair[slot==='upper'?'lower':'upper']===r.base.outfitId)).map(([id])=>id);
  const expected={upper:[...(male?[...garments,'male_elegantsuit01']:['none','female_sportsuit01']),...extra('upper')],lower:[...(male?[...garments,'male_elegantsuit01']:garments),...extra('lower')],footwear:male?['none','sneakers']:['none','mary_jane','ballet'],outfit:male?['male_casualsuit02','male_worksuit01']:['female_sportsuit01','female_casualsuit02'],
   'hair-model':male?['short02','afro01']:['ponytail01','short02'],hair:colors,brows:colors,
   skin:['original','fair','light','medium','tan','deep'],iris:['brown','hazel','green','blue','grey'],
   headwear:['none','original','blue','red'],...(male?{beard:['none','viking','faun'],moustache:['none','viking'],stubble:['none',...colors.slice(1)]}:{})};
  const fields=studioAppearanceFields(r).flatMap(g=>g.fields);
  assert.deepEqual(fields.filter(f=>f.range).map(f=>f.id),['axis0','axis1','axis2','axis3','axis4','axis5']);
  assert.deepEqual(fields.filter(f=>f.options).map(f=>f.id).sort(),Object.keys(expected).sort());
  for(const [id,options] of Object.entries(expected))assert.deepEqual(fields.find(f=>f.id===id).options.map(([v])=>v).sort(),options.slice().sort(),id);
  for(const outfit of expected.outfit)for(const hair of expected['hair-model'])for(const axis0 of [-1,0,1])for(const axis1 of [-1,0,1])for(const axis2 of [-1,0,1]){
   let p=r;for(const [field,value] of [['outfit',outfit],['hair-model',hair],['axis0',axis0],['axis1',axis1],['axis2',axis2]])p=editStudioRecipe(p,field,value);
   for(const hat of expected.headwear){
    if(!male&&hair==='short02'&&hat!=='none'){assert.throws(()=>editStudioRecipe(p,'headwear',hat));rejected++;continue}
    const q=editStudioRecipe(p,'headwear',hat);assert.ok(qualifiedRuntimeAppearance(q));assert.deepEqual(q.base,{sex,axes:[axis0,axis1,axis2],outfitId:outfit});accepted++;
   }
  }
  for(const hair of expected['hair-model'])for(const skin of expected.skin)for(const hairColor of colors)for(const brow of colors)for(const iris of expected.iris){
   let p=editStudioRecipe(r,'hair-model',hair);for(const [field,value] of [['skin',skin],['hair',hairColor],['brows',brow],['iris',iris]])p=editStudioRecipe(p,field,value);
   assert.ok(qualifiedRuntimeAppearance(p));assert.equal(p.slots.hair.color,hairColor);assert.equal(p.slots.brows.color,brow);assert.equal(p.slots.skin.color,skin);assert.equal(p.slots.iris.color,iris);accepted++;
  }
  if(male)for(const skin of expected.skin)for(const beard of expected.beard)for(const moustache of expected.moustache)for(const stubble of expected.stubble){
   let p=r;for(const [field,value] of [['skin',skin],['beard',beard],['moustache',moustache],['stubble',stubble]])p=editStudioRecipe(p,field,value);
   assert.ok(qualifiedRuntimeAppearance(p));assert.equal(p.slots.beard?.model??'none',beard);assert.equal(p.slots.moustache?.model??'none',moustache);assert.equal(p.slots.stubble?.color??'none',stubble);accepted++;
  }
  for(const value of [-1.01,1.01,NaN])for(const field of ['axis0','axis1','axis2'])assert.throws(()=>editStudioRecipe(r,field,value));
  assert.throws(()=>editStudioRecipe(r,'outfit',male?'female_sportsuit01':'male_worksuit01'));
  assert.throws(()=>editStudioRecipe(r,'hair-model',male?'ponytail01':'afro01'));
  assert.throws(()=>editStudioRecipe(r,'footwear','heels'));
 }
 assert.equal(accepted, 4*27*4+4*27*4-2*27*3+2*2*6*6*6*5+6*3*2*6);
 assert.equal(rejected,162);
});

for(const [id,golden] of Object.entries(SOURCE_GOLDEN))if(Object.hasOwn(golden,'upperIndices')&&!Object.hasOwn(golden,'lowerIndices'))test('restored standalone top never becomes an implied lower partner: '+id,()=>{
 const r=initialRecipe(golden.sex);r.base.outfitId=id;
 const stored=JSON.stringify(r);
 assert.equal(qualifiedRuntimeAppearance(r),false,'a restored top-only base remains ineligible');
 const fields=studioAppearanceFields(r).find(group=>group.id==='clothing').fields;
 assert.ok(fields.find(field=>field.id==='upper').options.some(([value])=>value===id),'there is no invented lower partner to suppress the authored upper');
 assert.equal(fields.find(field=>field.id==='lower').options.some(([value])=>value===id),false);
 const expectedLower=SUPPORTED_PAIR_GOLDEN.filter(pair=>pair.upper===id).map(pair=>pair.lower).sort();
 assert.deepEqual(fields.find(field=>field.id==='lower').options.map(([value])=>value).filter(value=>value!=='none').sort(),expectedLower);
 assert.equal(fields.find(field=>field.id==='outfit').options.some(([value])=>value===id),false);
 const repaired=editStudioRecipe(r,'upper',id);
 assert.ok(qualifiedRuntimeAppearance(repaired),'an explicit edit completes a real compatible pair');
 assert.equal(repaired.slots.upper.model,id);assert.notEqual(repaired.slots.lower.model,id);
 assert.equal(repaired.base.outfitId,SOURCE_GOLDEN[repaired.slots.lower.model].baseSource??repaired.slots.lower.model);
 assert.equal(JSON.stringify(r),stored,'reading fields and explicit repair never mutate restored data');
});

// Keep the shipped module cache identity and direct-manipulation direction linked to the UI.
test('studio drag follows direct manipulation and ships a fresh module URL',()=>{
 const ui=readFileSync(new URL('../src/cas-studio-creator-ui.mjs',import.meta.url),'utf8');
 const entry=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.ok(ui.includes('yaw:pointer.yaw-(e.clientX-pointer.x)*.55'));
 assert.ok(entry.includes('./src/cas-studio-creator-ui.mjs?v=studio-safety3-swipe1-morph1'));
});

// Both entry paths describe the original authored axes, without changing their values.
test('legacy and native body axis names follow the original lattice order and versioned entries',()=>{
 const legacy=readFileSync(new URL('../src/cas-create-ui.js',import.meta.url),'utf8');
 const entry=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.ok(legacy.includes("const axisLabels=['Полнота','Мускулатура','Пропорции'];"));
 assert.ok(entry.includes('./src/cas-create-ui.js?v=registry-9-ux3-r92-portrait3-save-p2c-r3-studio9-axislabels1'));
 const importmap=entry.match(/<script type="importmap">\s*([\s\S]*?)<\/script>/);assert.ok(importmap,'actual importmap');
 const imports=JSON.parse(importmap[1]).imports;
 const legacyAlias='./src/cas-create-ui.js?v=registry-9-ux3-r92-portrait3-save-p2c-r3-studio9';
 assert.equal(imports[legacyAlias],legacyAlias+'-axislabels1');
 assert.equal(imports['./src/cas-create-ui.js'],imports[legacyAlias],'both entry paths use the same corrected axis labels');
 assert.ok(entry.includes('./src/cas-studio-creator-model.mjs?v=studio-morph1-axislabels1'));
});


test('face v1 is optional, strictly bounded, detached and preserves exact historical defaults',()=>{
 for(const sex of ['female','male']){
  const old=initialRecipe(sex);assert.equal(Object.hasOwn(old.base,'face'),false);assert.deepEqual(restoreRecipe(old),old);assert.deepEqual(faceAxes(old.base),FACE_DEFAULT);
  assert.deepEqual(appearanceFaceWeights(old.base),{jaw_neg:0,jaw_pos:.5,cheeks_neg:0,cheeks_pos:0,nose_neg:0,nose_pos:0,eyes_neg:.65,smile:.4,neck_pos:.3});
  let r=old;for(const [f,v] of [['axis3',-1],['axis4',.6],['axis5',1]])r=editStudioRecipe(r,f,v);
  assert.deepEqual(r.base.face,{version:1,axes:[-1,.6,1]});assert.deepEqual(restoreRecipe(JSON.parse(JSON.stringify(r))),r);assert.ok(qualifiedRuntimeAppearance(r));assert.deepEqual(studioCreationPayload(draft,receipt(r)).appearance,r);assert.notEqual(studioRecipeKey(r),studioRecipeKey(old));assert.deepEqual(old,initialRecipe(sex));
  for(const [f,v] of [['axis3',-1.01],['axis4',-.51],['axis4',.61],['axis5',-.01],['axis5',1.01],['axis3',NaN]])assert.throws(()=>editStudioRecipe(r,f,v));
  for(const face of [{version:2,axes:[0,0,0]},{version:1,axes:[0,0,-1]},{version:1,axes:[0,0]},{version:1,axes:[0,0,0],extra:1}])assert.throws(()=>restoreRecipe({...old,base:{...old.base,face}}));
  assert.throws(()=>migrateLegacy({...old.base,face:r.base.face}));
  for(const [f,v] of [['axis3',.5],['axis4',0],['axis5',0]])r=editStudioRecipe(r,f,v);assert.deepEqual(r,old);
 }
});

test('wardrobe is a separate category and no camera shortcuts remain on the creation stage',()=>{for(const sex of ['female','male']){const cats=studioAppearanceFields(initialRecipe(sex));assert.deepEqual(cats.find(c=>c.id==='clothing').fields.map(f=>f.id),['outfit','upper','lower','footwear']);assert.ok(!cats.filter(c=>c.id!=='clothing').flatMap(c=>c.fields).some(f=>f.id==='outfit'));}const ui=readFileSync(new URL('../src/cas-studio-creator-ui.mjs',import.meta.url),'utf8');assert.ok(ui.includes("[4,'Одежда']"));for(const id of ['studio-creator-front','studio-creator-backview','studio-creator-face','stage.append(viewbar)'])assert.ok(!ui.includes(id));});

test('separate garments are atomic, independent and leave legacy and shoes intact',async()=>{const {wardrobeKey,project}=await import('../src/appearance-recipe.mjs');const base=initialRecipe('female'),shoe=base.slots.footwear;assert.throws(()=>editStudioRecipe(base,'upper','female_casualsuit02'));let r=editStudioRecipe(base,'lower','female_casualsuit02');assert.equal(r.slots.upper.model,'female_sportsuit01');assert.equal(wardrobeKey(r),'female_mix_sport_casual');assert.deepEqual(r.slots.footwear,shoe);assert.deepEqual(restoreRecipe(JSON.parse(JSON.stringify(r))),r);r=editStudioRecipe(r,'upper','female_casualsuit02');assert.equal(wardrobeKey(r),null);assert.equal(r.base.outfitId,'female_casualsuit02');assert.throws(()=>editStudioRecipe(r,'lower','female_sportsuit01'));assert.deepEqual(studioAppearanceFields(r).find(g=>g.id==='clothing').fields.find(f=>f.id==='lower').options.map(o=>o[0]),['none','female_casualsuit02','female_shorts_olive01']);r=editStudioRecipe(r,'upper','female_sportsuit01');assert.equal(wardrobeKey(r),'female_mix_sport_casual');assert.deepEqual(r.slots.footwear,shoe);const invalid=structuredClone(r);delete invalid.slots.lower;assert.ok(!qualifiedRuntimeAppearance(invalid));assert.ok(project(invalid,{mode:'lab'}).issues.length);assert.throws(()=>editStudioRecipe(r,'upper','male_casualsuit02'));const full=editStudioRecipe(r,'outfit','female_sportsuit01');assert.ok(!Object.hasOwn(full.slots,'upper')&&!Object.hasOwn(full.slots,'lower'));assert.deepEqual(full.slots.footwear,shoe);assert.deepEqual(initialRecipe('female'),base);});

test('male jacket keeps jeans and footwear and preserves full overalls',async()=>{const {wardrobeKey,project}=await import('../src/appearance-recipe.mjs');const initial=initialRecipe('male');const r=editStudioRecipe(initial,'upper','male_elegantsuit01');assert.equal(wardrobeKey(r),'male_mix_elegant_casual');assert.equal(r.base.outfitId,'male_casualsuit02');assert.equal(r.slots.lower.model,'male_casualsuit02');assert.deepEqual(r.slots.footwear,initial.slots.footwear);assert.deepEqual(restoreRecipe(JSON.parse(JSON.stringify(r))),r);assert.throws(()=>editStudioRecipe(initialRecipe('female'),'upper','male_elegantsuit01'));const overalls=editStudioRecipe(r,'outfit','male_worksuit01');assert.ok(!overalls.slots.upper&&!overalls.slots.lower);assert.deepEqual(editStudioRecipe(overalls,'upper','male_elegantsuit01'),r);const back=editStudioRecipe(r,'upper','male_casualsuit02');assert.equal(wardrobeKey(back),null);assert.deepEqual(initialRecipe('male'),initial);const invalid=structuredClone(r);invalid.slots.lower={model:'male_elegantsuit01',color:'original'};assert.ok(project(invalid,{mode:'lab'}).issues.length);assert.ok(!qualifiedRuntimeAppearance(invalid));const half=structuredClone(r);delete half.slots.lower;assert.ok(project(half,{mode:'lab'}).issues.length);assert.ok(!qualifiedRuntimeAppearance(half));assert.equal(studioAppearanceFields(r).find(g=>g.id==='clothing').fields.find(f=>f.id==='upper').options.find(o=>o[0]==='male_elegantsuit01')[1],'Пиджак');});

test('classic trousers keep both authored tops, independent shoes and explicit legacy exit',async()=>{
 const {wardrobeKey}=await import('../src/appearance-recipe.mjs');
 for(const upper of ['male_casualsuit02','male_elegantsuit01'])for(const shoe of ['sneakers','none']){
  let r=initialRecipe('male');
  for(const [field,value] of [['axis0',.5],['axis1',-.4],['axis2',.35],['axis3',-.8],['skin','tan'],['footwear',shoe],['lower','male_elegantsuit01'],['upper',upper]])r=editStudioRecipe(r,field,value);
  assert.equal(r.base.outfitId,'male_elegantsuit01');assert.equal(r.slots.upper.model,upper);assert.equal(r.slots.lower.model,'male_elegantsuit01');
  assert.equal(wardrobeKey(r),upper==='male_casualsuit02'?'male_mix_casual_elegant':null);
  assert.ok(qualifiedRuntimeAppearance(r));assert.deepEqual(restoreRecipe(JSON.parse(JSON.stringify(r))),r);
  assert.deepEqual(studioCreationPayload(draft,receipt(r)).appearance,r);
  const fields=studioAppearanceFields(r).find(g=>g.id==='clothing').fields;
  assert.deepEqual(fields.find(f=>f.id==='outfit').options.map(o=>o[0]),['male_casualsuit02','male_worksuit01']);
  assert.equal(fields.find(f=>f.id==='outfit').value,null);
  assert.equal(fields.find(f=>f.id==='lower').options.find(o=>o[0]==='male_elegantsuit01')[1],'Классические брюки');
  const jeans=editStudioRecipe(r,'lower','male_casualsuit02');
  assert.equal(jeans.slots.upper.model,upper);assert.equal(jeans.base.outfitId,'male_casualsuit02');assert.deepEqual(jeans.slots.footwear,r.slots.footwear);
  for(const field of ['upper','lower']){
   const full=editStudioRecipe(r,field,'none'),expected=structuredClone(r);
   delete expected.slots.upper;delete expected.slots.lower;expected.base.outfitId='male_casualsuit02';
   assert.deepEqual(full,expected);assert.ok(qualifiedRuntimeAppearance(full));
   assert.deepEqual(editStudioRecipe(full,'lower','male_elegantsuit01').slots.footwear,r.slots.footwear);
  }
  const work=editStudioRecipe(r,'outfit','male_worksuit01');
  assert.equal(work.base.outfitId,'male_worksuit01');assert.ok(!work.slots.upper&&!work.slots.lower);assert.deepEqual(work.slots.footwear,r.slots.footwear);
 }
});
test('separate-only elegant base never grants a bare, half, future or wrong-sex recipe admission',()=>{
 const valid=editStudioRecipe(initialRecipe('male'),'lower','male_elegantsuit01'),invalid=[];
 invalid.push({...valid,slots:{...valid.slots,upper:null}},{...valid,slots:{...valid.slots,lower:null}});
 for(const slot of ['upper','lower']){const half=structuredClone(valid);delete half.slots[slot];invalid.push(half);}
 const bare=structuredClone(valid);delete bare.slots.upper;delete bare.slots.lower;invalid.push(bare);
 invalid.push(valid.base,{...valid,slots:{...valid.slots,upper:{model:'male_future_top',color:'original'}}});
 invalid.push({...valid,base:{...valid.base,sex:'female',outfitId:'female_sportsuit01'}});
 for(const r of invalid)assert.equal(qualifiedRuntimeAppearance(r),false,JSON.stringify(r));
 assert.throws(()=>editStudioRecipe(initialRecipe('male'),'outfit','male_elegantsuit01'));
 assert.throws(()=>editStudioRecipe(initialRecipe('female'),'lower','male_elegantsuit01'));
});
