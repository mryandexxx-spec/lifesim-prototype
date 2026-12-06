/** Canonical creation draft adapter; no storage or renderer ownership. */
import {migrateLegacy,restoreRecipe,proposeSelection,listModels,faceAxes,withFaceAxes,FACE_RANGES,WARDROBE_SOURCES,WARDROBE_MIXES,WARDROBE_SLOT_SOURCES} from './appearance-recipe.mjs';
import {qualifiedRuntimeAppearance,CAS_RUNTIME_HAIR,CAS_RUNTIME_OUTFITS,CAS_RUNTIME_FOOTWEAR,CAS_RUNTIME_SEPARATE_BASES} from './cas-runtime-catalog.mjs';
import {createProfile,PREFERENCE_CATALOG} from './trait-catalog.js';
import {ASPIRATIONS} from './life-aspirations.js';
export function initialRecipe(sex){
 const hair=sex==='male'?'short02':'ponytail01';
 let r=migrateLegacy({sex,axes:sex==='male'?[0,0,0]:[.5,-.4,.35],outfitId:sex==='male'?'male_casualsuit02':'female_sportsuit01'});
 const set=(slot,model,color='original')=>{r=proposeSelection(r,slot,model===null?null:{model,color},{mode:'lab'})};
 set('hair',hair);set('brows',hair==='short02'?'eyebrow001':'eyebrow005');set('lashes',hair==='short02'?'eyelashes01':'eyelashes02');set('skin','reference_skin');set('iris','reference_iris',sex==='male'?'green':'blue');
 for(const s of ['headwear','beard','moustache','stubble'])set(s,null);
 set('footwear',sex==='male'?'sneakers':'ballet');
 return r;
}

export function studioRecipeKey(raw){
 const r=raw?.schema===2?restoreRecipe(raw):migrateLegacy(raw);
 r.slots=Object.fromEntries(Object.entries(r.slots).sort(([a],[b])=>a<b?-1:a>b?1:0));
 return JSON.stringify(r);
}
export function editStudioRecipe(raw,field,value){
 const r=restoreRecipe(raw),sex=r.base.sex,slots=r.slots;
 if(field==='sex'){
  if(!['male','female'].includes(value))throw Error('Недопустимый пол');
  return value===sex?r:initialRecipe(value);
 }
 if(field==='outfit'){r.base.outfitId=value;delete slots.upper;delete slots.lower}
 else if(field==='upper'||field==='lower'){
  const sources=WARDROBE_SLOT_SOURCES[sex];
  if(value==='none'){delete slots.upper;delete slots.lower;if(CAS_RUNTIME_SEPARATE_BASES[sex].includes(r.base.outfitId))r.base.outfitId=initialRecipe(sex).base.outfitId;}
  else{if(!sources[field].includes(value))throw Error('Предмет одежды недоступен');const other=field==='upper'?'lower':'upper';slots[field]={model:value,color:'original'};if(!slots[other]){const same=WARDROBE_SOURCES[sex].includes(r.base.outfitId)?r.base.outfitId:null;const fallback=same??sources[other].find(model=>{const [u,l]=field==='upper'?[value,model]:[model,value];return u===l||Object.hasOwn(WARDROBE_MIXES,u+'__'+l)});if(!fallback)throw Error('Нет совместимой вещи');slots[other]={model:fallback,color:'original'};}r.base.outfitId=slots.lower.model;}
 }
 else if(/^axis[012]$/.test(field)){r.base.axes[Number(field.at(-1))]=Number(value)}
 else if(/^axis[345]$/.test(field)){const a=faceAxes(r.base);a[Number(field.at(-1))-3]=Number(value);r.base=withFaceAxes(r.base,a)}
 else if(field==='hair-model'){
  if(!CAS_RUNTIME_HAIR[sex].includes(value))throw Error('Причёска недоступна');
  slots.hair={model:value,color:slots.hair?.color??'original'};
  slots.brows={model:value==='short02'?'eyebrow001':'eyebrow005',color:slots.brows?.color??'original'};
  slots.lashes={model:value==='short02'?'eyelashes01':'eyelashes02',color:'original'};
 }else if(field==='footwear')slots.footwear=value==='none'?null:{model:value,color:'original'};
 else if(field==='headwear')slots.headwear=value==='none'?null:{model:'cloche',color:value};
 else if(field==='beard'||field==='moustache')slots[field]=value==='none'?null:{model:value,color:'original'};
 else if(field==='stubble')slots.stubble=value==='none'?null:{model:'reference_stubble',color:value};
 else if(['skin','iris','hair','brows'].includes(field)){
  if(!slots[field])throw Error('Не выбрана основа');
  slots[field]={...slots[field],color:value};
 }else throw Error('Неизвестная настройка');
 if(!qualifiedRuntimeAppearance(r))throw Error(field==='hair-model'&&slots.headwear?'Сначала снимите головной убор.':'Этот вариант внешности недоступен.');
 return r;
}
export function studioAppearanceFields(recipe){
 const {base,slots}=recipe,sex=base.sex,male=sex==='male';
 const labels={mary_jane:'Туфли с ремешком',ballet:'Балетки',sneakers:'Кроссовки',boots:'Ботинки',original:'Исходный',fair:'Очень светлый',light:'Светлый',medium:'Средний',tan:'Смуглый',deep:'Тёмный',black:'Чёрный',brown:'Каштановый',blond:'Светлый',copper:'Рыжий',grey:'Седой',hazel:'Ореховый',green:'Зелёный',blue:'Голубой',red:'Красный',none:'Нет',short02:'Короткие',afro01:'Афро',ponytail01:'Хвост',viking:'Викинг',faun:'Фавн',male_casualsuit02:'Повседневный',male_worksuit01:'Рабочий',female_casualsuit02:'Повседневный',female_sportsuit01:'Спортивный'};
 // Authored CF-BODY lattice order: fullness/weight, muscle, proportions.
 const axisLabels=['Полнота','Мускулатура','Пропорции'];
 const choices=(ids,slot)=>ids.map(id=>[id,slot==='iris'&&id==='brown'?'Карий':labels[id]??id]);
 const colors=slot=>listModels(slot,sex,{mode:'lab'}).find(v=>v.model===slots[slot]?.model)?.colors??[];
 const select=(id,label,values,value,slot)=>({id,label,options:choices(values,slot),value});
 const garments=WARDROBE_SOURCES[sex],compatible=(u,l)=>u===l||Object.hasOwn(WARDROBE_MIXES,u+'__'+l);
 // Retain the selected partner; do not silently substitute another garment.
 const partner=field=>slots[field]?.model??(garments.includes(base.outfitId)?base.outfitId:null);
 const upperChoices=WARDROBE_SLOT_SOURCES[sex].upper.filter(u=>!partner('lower')||compatible(u,partner('lower'))),lowerChoices=WARDROBE_SLOT_SOURCES[sex].lower.filter(l=>!partner('upper')||compatible(partner('upper'),l));
 return [
  {id:'body',label:'Форма тела',fields:[...base.axes.map((value,i)=>({id:'axis'+i,label:axisLabels[i],range:true,value}))]},
  {id:'clothing',label:'Одежда',fields:[select('outfit','Комплект одежды',CAS_RUNTIME_OUTFITS[sex],slots.upper?null:base.outfitId),{id:'upper',label:'Верх',value:slots.upper?.model??'none',options:[['none','Из комплекта'],...upperChoices.map(id=>[id,id==='female_sportsuit01'?'Спортивный топ':id==='female_casualsuit02'?'Повседневный топ':id==='male_elegantsuit01'?'Пиджак':'Свитер'])]},{id:'lower',label:'Низ',value:slots.lower?.model??'none',options:[['none','Из комплекта'],...lowerChoices.map(id=>[id,id==='female_sportsuit01'?'Спортивные брюки':id==='female_casualsuit02'?'Шорты':id==='male_elegantsuit01'?'Классические брюки':'Джинсы'])]},{id:'footwear',label:'Обувь',options:[['none','Босиком'],...choices(CAS_RUNTIME_FOOTWEAR[sex])],value:slots.footwear?.model??'none'}]},
  {id:'hair',label:'Волосы',fields:[select('hair-model','Причёска',CAS_RUNTIME_HAIR[sex],slots.hair?.model),select('hair','Цвет волос',colors('hair'),slots.hair?.color),select('brows','Цвет бровей',colors('brows'),slots.brows?.color)]},
  {id:'face',label:'Лицо',fields:[...faceAxes(base).map((value,i)=>({id:'axis'+(i+3),label:['Челюсть','Щёки','Нос'][i],range:true,value,min:FACE_RANGES[i][0],max:FACE_RANGES[i][1]})),select('skin','Тон кожи',colors('skin'),slots.skin?.color),select('iris','Цвет глаз',colors('iris'),slots.iris?.color,'iris')]},
  {id:'accessories',label:'Детали',fields:[select('headwear','Головной убор',['none',...listModels('headwear',sex,{mode:'lab'})[0].colors],slots.headwear?.color??'none'),...(male?[
    select('beard','Борода',['none',...listModels('beard',sex,{mode:'lab'}).map(v=>v.model)],slots.beard?.model??'none'),
    select('moustache','Усы',['none',...listModels('moustache',sex,{mode:'lab'}).map(v=>v.model)],slots.moustache?.model??'none'),
    select('stubble','Щетина',['none',...listModels('stubble',sex,{mode:'lab'})[0].colors],slots.stubble?.color??'none')
  ]:[])]}
 ];
}
export function studioCreationPayload(draft,receipt){
 const firstName=String(draft.firstName??'').trim(),lastName=String(draft.lastName??'').trim();
 if(!firstName||[firstName,lastName].some(v=>v.length>40||/[\u0000-\u001f\u007f<>]/.test(v)))throw Error('Введите допустимое имя и фамилию.');
 if(!Object.hasOwn(ASPIRATIONS,draft.aspirationId))throw Error('Выберите жизненную цель.');
 const personality=createProfile(draft.traits,draft.preferences);
 const r=receipt?.appearance;
 if(!receipt?.ready||receipt.liveDraft||receipt.pending!==null||receipt.error||!r||!qualifiedRuntimeAppearance(r)||receipt.lastRender?.recipeKey!==studioRecipeKey(r))throw Error('Дождитесь проверенного кадра персонажа.');
 const rows=receipt.rows??[];
 if(rows.length!==1||rows[0].status!=='ready'||rows[0].bones!==104||rows[0].visible!==true||rows[0].fallback!==false||studioRecipeKey(rows[0].recipe)!==studioRecipeKey(r))throw Error('Предпросмотр не подтверждён.');
 return {identity:{firstName,lastName,lifeStage:'adult'},personality,aspirationId:draft.aspirationId,appearance:restoreRecipe(r)};
}

/** Baseline catalog art only; never used as a live appearance receipt. */
const STUDIO_ATLASES=Object.freeze([{"file":"female-outfit.webp","sex":"female","field":"outfit","options":["female_casualsuit02","female_sportsuit01"],"height":72},{"file":"female-hair.webp","sex":"female","field":"hair-model","options":["ponytail01","short02"],"height":56},{"file":"male-outfit.webp","sex":"male","field":"outfit","options":["male_casualsuit02","male_worksuit01"],"height":72},{"file":"male-hair.webp","sex":"male","field":"hair-model","options":["afro01","short02"],"height":56}]);
export function studioThumbnail(sex,field,value){
 const a=STUDIO_ATLASES.find(a=>a.sex===sex&&a.field===field),index=a?.options.indexOf(value)??-1;
 return index<0?null:{url:new URL('../assets/cas-studio-v1/'+a.file,import.meta.url).href,index,height:a.height};
}
