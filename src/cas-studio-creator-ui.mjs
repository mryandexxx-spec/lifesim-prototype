/** Five chapters on the existing studio surface, no save writer. */
import {studioAppearanceFields,editStudioRecipe,studioCreationPayload,studioRecipeKey,studioThumbnail} from './cas-studio-creator-model.mjs';
import {traitDraftOptions,toggleTraitDraft} from './trait-picker.js';
import {PREFERENCE_CATALOG,validateSelection,traitLabels,createProfile} from './trait-catalog.js';
import {ASPIRATIONS} from './life-aspirations.js';
export const STUDIO_CREATOR_CSS=`
#cas-studio-native[data-creation] header{background:#f7f3e8}
#cas-studio-native[data-creation] header strong{font-size:16px;letter-spacing:.01em}
#cas-studio-native[data-creation] footer{display:grid;grid-template-rows:auto minmax(0,1fr);gap:6px;height:46dvh;min-height:180px;padding:8px 10px max(8px,env(safe-area-inset-bottom));background:#f7f3e8;border-top:1px solid #c8cbbb;overflow:hidden}
#cas-studio-native .studio-creator{display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;gap:6px;min-height:0;width:100%;height:100%}
#cas-studio-native .studio-chapters,#cas-studio-native .studio-categories{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
#cas-studio-native .studio-chapters{grid-template-columns:repeat(5,minmax(0,1fr))}
#cas-studio-native .studio-chapters button,#cas-studio-native .studio-categories button{min-width:0;padding:5px 2px;font-size:12px;border-color:#c5ccbe;background:#edeedf}
#cas-studio-native .studio-chapters button{font-size:clamp(10px,2.8vw,12px);min-height:44px;overflow-wrap:anywhere}
#cas-studio-native button[aria-pressed=true]{background:#d6e0cb;border-color:#71896c;color:#263a2d;font-weight:650}
#cas-studio-native .studio-editor-scroll{min-height:0;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;padding:3px 1px;display:grid;align-content:start;gap:8px}
#cas-studio-native .studio-editor-scroll h3,#cas-studio-native .studio-editor-scroll p{margin:0}
#cas-studio-native .studio-editor-scroll h3{font-size:16px}
#cas-studio-native .studio-editor-scroll p,#cas-studio-native .studio-hint{font-size:12px;line-height:1.35;color:#536258}
#cas-studio-native .studio-editor-scroll label{display:grid;gap:3px;font-size:13px;font-weight:600;min-width:0}
#cas-studio-native .studio-editor-scroll input:not([type=range]),#cas-studio-native .studio-editor-scroll select{box-sizing:border-box;min-height:44px;width:100%;border:1px solid #b5c3b0;border-radius:8px;background:#fffdf6;color:#2e4035;padding:8px;font:inherit;font-size:16px;user-select:text;-webkit-user-select:text}
#cas-studio-native .studio-editor-scroll input[type=range]{width:100%;height:44px;accent-color:#688368;touch-action:pan-y}
#cas-studio-native .studio-field-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#cas-studio-native .studio-field-grid label:has(input[type=range]){grid-column:1/-1}
#cas-studio-native .studio-catalog{grid-column:1/-1;min-width:0;display:grid;gap:4px}
#cas-studio-native .studio-catalog-title{font-size:13px;font-weight:650;color:#354b3c}
#cas-studio-native .studio-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#cas-studio-native .studio-tiles button{display:flex;align-items:center;gap:6px;text-align:left;min-width:0;min-height:44px;padding:4px 6px;font-size:12px;line-height:1.2}
#cas-studio-native .studio-tile-image{display:block;position:relative;flex:0 0 56px;width:56px;overflow:hidden;border-radius:6px;background:#dfe3d6}
#cas-studio-native .studio-tile-image img{display:block;position:absolute;top:0;width:112px;max-width:none;height:100%;pointer-events:none}
#cas-studio-native .studio-tile-label{min-width:0;overflow-wrap:anywhere}
#cas-studio-native .studio-tile-note{font-size:11px;color:#536258}
#cas-studio-native .studio-traits{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#cas-studio-native .studio-traits button{text-align:left;display:grid;gap:4px;align-content:start;font-size:13px;min-height:60px}
#cas-studio-native .studio-traits small{font-size:11px;font-weight:400;line-height:1.3}
#cas-studio-native .studio-nextbar{display:flex;gap:6px;align-items:center}
#cas-studio-native .studio-nextbar button{flex:1}
#cas-studio-native .studio-primary{background:#607e65;color:white;border-color:#607e65;font-weight:650}
#cas-studio-native .studio-editbar{display:flex;gap:5px;justify-content:center;min-height:0}
#cas-studio-native .studio-editbar[hidden]{display:none}
#cas-studio-native .studio-editbar button{flex:1;background:#fffdf2;font-size:12px;min-height:44px}
#cas-studio-native .studio-status{font-size:12px;max-height:36px;overflow:auto}
@media (orientation:landscape){#cas-studio-native[data-creation][open]{grid-template-columns:minmax(0,1fr) min(48%,360px)}#cas-studio-native[data-creation] footer{max-height:none;min-height:0;height:100%} }
`;
export function mountStudioCreator({doc,dlg,foot,stage,request,previewAxis,resetAxes,undo,retry,cancel,view,wave,interrupt,submit,resume=null}){
 const draft=resume?JSON.parse(JSON.stringify(resume.draft)):{firstName:'',lastName:'',traits:[],preferences:{likes:[],dislikes:[]},aspirationId:''};
 let chapter=0,category='body',receipt=null,working=true,closing=false,renderedKey='',lastCommitError='',renderedReady=false,restorePending=!!resume,writeBlocked=false;
 const el=(tag,text='',cls='')=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
 const root=el('div','','studio-creator'),tabs=el('nav','','studio-chapters'),body=el('div','','studio-editor-scroll'),nav=el('div','','studio-nextbar'),editbar=el('div','','studio-editbar');
 tabs.setAttribute('aria-label','Разделы редактора');body.setAttribute('aria-label','Настройки персонажа');
 root.append(tabs,body,editbar,nav);foot.append(root);editbar.hidden=true;
 const button=(where,id,label,fn,cls='')=>{const b=el('button',label,cls);b.id=id;b.type='button';b.addEventListener('click',fn);where.append(b);return b};
 // Preserve the established chapter IDs for recovery; clothing is a peer between appearance and character.
 const chapters=[[0,'Основа'],[1,'Внешность'],[4,'Одежда'],[2,'Характер'],[3,'Обзор']];
 const order=chapters.map(([id])=>id);
 const tabButtons=chapters.map(([id,label])=>({id,b:button(tabs,'studio-chapter-'+id,label,()=>go(id))}));
 const adjacent=delta=>order[order.indexOf(chapter)+delta];
 const back=button(nav,'studio-creator-back','Назад',()=>go(adjacent(-1)));
 const next=button(nav,'studio-creator-next','Далее',()=>chapter===3?void save():go(adjacent(1)),'studio-primary');
 const undoButton=button(editbar,'studio-creator-undo','Отменить',()=>void undo());
 const retryButton=button(editbar,'studio-creator-retry','Повторить',()=>void retry());
 const cancelButton=button(editbar,'studio-creator-cancel','Отменить примерку',()=>cancel());
 const hint=el('p','','studio-hint');hint.id='studio-creator-hint';hint.setAttribute('role','status');
 let pointer=null;
 stage.addEventListener('pointerdown',e=>{if(e.target!==stage||working||closing||receipt?.liveDraft||!receipt?.ready)return;pointer={id:e.pointerId,x:e.clientX,yaw:receipt.camera.yaw};stage.setPointerCapture?.(e.pointerId)});
 stage.addEventListener('pointermove',e=>{if(pointer?.id===e.pointerId&&!working&&!closing)view({yaw:pointer.yaw-(e.clientX-pointer.x)*.55})});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,e=>{if(pointer?.id===e.pointerId)pointer=null});
 function identityOK(){return !!draft.firstName.trim()&&[draft.firstName,draft.lastName].every(v=>v.trim().length<=40&&!/[\u0000-\u001f\u007f<>]/.test(v))}
 function profileOK(){return validateSelection(draft.traits).valid&&Object.hasOwn(ASPIRATIONS,draft.aspirationId)}
 function modelOK(){return !!receipt?.ready&&!receipt.liveDraft&&!receipt.error&&receipt.lastRender?.recipeKey===studioRecipeKey(receipt.appearance)}
 function validThrough(i){const position=order.indexOf(i);return position>=0&&(position<1||identityOK())&&(position<2||modelOK())&&(i!==3||profileOK())}
 function focusForChapter(){view({focus:chapter===1&&category!=='body'?'face':'body'})}
 function go(i){if(!order.includes(i)||working||closing||writeBlocked||receipt?.liveDraft)return;if(!validThrough(i)){hint.textContent='Заполните обязательные поля предыдущего раздела.';return}interrupt();chapter=i;lastCommitError='';focusForChapter();render();body.scrollTop=0;update()}
 function field(where,label,id,value,fn,options=null,range=false,min=-1,max=1){
  const l=el('label',label),n=el(options?'select':'input');n.id=id;n.setAttribute('aria-label',label);
  if(options){for(const [v,t] of options){const o=el('option',t);o.value=v;n.append(o)}}
  else if(range){n.type='range';n.min=String(min);n.max=String(max);n.step='.05';}
  else{n.type='text';n.maxLength=40;n.autocomplete='off'}
  n.value=value??'';
  if(range&&typeof previewAxis==='function'&&/^studio-field-axis[0-5]$/.test(id)){
   const i=Number(id.at(-1));let cancelled=false;
   const rollback=()=>{if(!receipt?.liveDraft||receipt.liveDraftAxis!==i||working||closing)return;cancelled=true;resetAxes();n.value=String(studioAppearanceFields(receipt.appearance).flatMap(c=>c.fields).find(f=>f.id==='axis'+i).value);};
   n.addEventListener('pointerdown',()=>{cancelled=false});n.addEventListener('keydown',()=>{cancelled=false});
   n.addEventListener('input',()=>{if(!n.isConnected||working||closing||writeBlocked||!receipt?.ready)return;cancelled=false;previewAxis(i,Number(n.value));});
   n.addEventListener('pointercancel',rollback);n.addEventListener('blur',rollback);
   n.addEventListener('change',()=>{if(cancelled||!n.isConnected||working||closing||writeBlocked||!receipt?.ready)return;fn(n.value,n)});
  }else n.addEventListener(options||range?'change':'input',()=>fn(n.value,n));l.append(n);where.append(l);return n;
 }
 function catalog(where,f,sex){
  const cards=f.options.map(([v,t])=>({v,t,art:studioThumbnail(sex,f.id,v)}));
  if(!cards.length||cards.some(c=>!c.art))return false;
  const section=el('div','','studio-catalog'),group=el('div','','studio-tiles');
  group.setAttribute('role','group');group.setAttribute('aria-label',f.label);
  section.append(el('div',f.label,'studio-catalog-title'),group);
  for(const {v,t,art} of cards){
   const b=button(group,'studio-tile-'+f.id+'-'+v,'',()=>{if(v!==f.value)edit(f.id,v)});
   b.setAttribute('aria-pressed',String(v===f.value));b.setAttribute('aria-label',t);
   if(f.id==='hair-model'&&sex==='female'&&v==='short02'&&receipt.appearance.slots.headwear){b.dataset.allowed='false';b.title='Сначала снимите головной убор.';b.setAttribute('aria-label',t+' — сначала снимите головной убор');}
   const frame=el('span','','studio-tile-image');frame.style.height=art.height+'px';frame.setAttribute('aria-hidden','true');
   const im=el('img');im.alt='';im.width=112;im.height=art.height;im.decoding='async';im.loading='lazy';im.style.left=(-56*art.index)+'px';im.src=art.url;
   im.addEventListener('error',()=>{frame.style.display='none'},{once:true});frame.append(im);
   b.append(frame,el('span',t,'studio-tile-label'));
  }
  section.append(el('p','Пример на базовой модели','studio-tile-note'));where.append(section);return true;
 }
 function edit(id,value){
  try{const r=editStudioRecipe(receipt.appearance,id,value);lastCommitError='';void request(r)}
  catch(e){lastCommitError=String(e.message||e);render();update()}
 }
 function render(){
  const scroll=body.scrollTop;body.replaceChildren();
  if(chapter===0){
   body.append(el('h3','Кто ваш персонаж?'),el('p','Создайте взрослого жителя. Заселение — отдельный шаг. Черновик временный: при перезагрузке или уходе со страницы несохранённый персонаж будет потерян.'));
   const grid=el('div','','studio-field-grid');body.append(grid);
   field(grid,'Имя','studio-first-name',draft.firstName,v=>{draft.firstName=v;update()});
   field(grid,'Фамилия (необязательно)','studio-last-name',draft.lastName,v=>{draft.lastName=v;update()});
   field(body,'Пол','studio-sex',receipt?.appearance?.base.sex??'female',v=>edit('sex',v),[['female','Женщина'],['male','Мужчина']]);
  }else if((chapter===1||chapter===4)&&receipt?.appearance){
   const all=studioAppearanceFields(receipt.appearance),cats=all.filter(c=>c.id!=='clothing');
   if(chapter===1){
    const group=el('div','','studio-categories');body.append(group);
    for(const c of cats){const b=button(group,'studio-category-'+c.id,c.label,()=>{interrupt();category=c.id;focusForChapter();render();update()});b.setAttribute('aria-pressed',String(c.id===category))}
   }
   const g=el('div','','studio-field-grid');body.append(g);
   const fields=(chapter===4?all.find(c=>c.id==='clothing'):cats.find(c=>c.id===category)??cats[0]).fields;
   const ordered=[...fields.filter(f=>f.id==='outfit'||f.id==='hair-model'),...fields.filter(f=>f.id!=='outfit'&&f.id!=='hair-model')];
   for(const f of ordered)if(!f.options||!catalog(g,f,receipt.appearance.base.sex)){
    const n=field(g,f.label,'studio-field-'+f.id,f.value,v=>edit(f.id,v),f.options??null,f.range,f.min,f.max);
    if(f.id==='headwear'&&receipt.appearance.base.sex==='female'&&receipt.appearance.slots.hair?.model==='short02')for(const option of n.options)option.disabled=option.value!=='none';
   }
   if(chapter===1&&receipt.appearance.base.sex==='female'&&((category==='hair'&&receipt.appearance.slots.headwear)||(category==='accessories'&&receipt.appearance.slots.hair?.model==='short02')))body.append(el('p',category==='hair'?'Чтобы выбрать короткую причёску, сначала снимите головной убор.':'Для головного убора выберите причёску «Хвост».','studio-tile-note'));
  }else if(chapter===2){
   body.append(el('h3','Характер и интересы'),el('p','Выбрано '+draft.traits.length+' из 3. Необходимо 2–3 совместимые черты.'));
   const traits=el('div','','studio-traits');body.append(traits);
   for(const t of traitDraftOptions(draft.traits)){const b=button(traits,'studio-trait-'+t.id,t.label,()=>{draft.traits=toggleTraitDraft(draft.traits,t.id);render();update()});b.dataset.trait=t.id;b.dataset.allowed=String(t.enabled);b.setAttribute('aria-pressed',String(t.selected));b.append(el('small',t.reason||t.description))}
   field(body,'Жизненная цель','studio-aspiration',draft.aspirationId,v=>{draft.aspirationId=v;update()},[['','Выберите цель'],...Object.entries(ASPIRATIONS).map(([id,a])=>[id,a.title])]);
   const prefs=el('div','','studio-field-grid');body.append(el('h3','Предпочтения'),prefs);
   for(const [id,label] of Object.entries(PREFERENCE_CATALOG))field(prefs,label,'studio-pref-'+id,draft.preferences.likes.includes(id)?'likes':draft.preferences.dislikes.includes(id)?'dislikes':'neutral',v=>{for(const k of ['likes','dislikes'])draft.preferences[k]=draft.preferences[k].filter(x=>x!==id);if(v!=='neutral')draft.preferences[v].push(id);update()},[['neutral','Безразлично'],['likes','Нравится'],['dislikes','Не нравится']]);
  }else if(chapter===3){
   button(body,'studio-creator-wave','Помахать',wave);
   body.append(el('h3',[draft.firstName.trim(),draft.lastName.trim()].filter(Boolean).join(' ')),el('p',(receipt.appearance.base.sex==='male'?'Мужчина':'Женщина')+' · Взрослый'),el('p','Характер: '+traitLabels(createProfile(draft.traits,draft.preferences)).join(', ')),el('p','Цель: '+ASPIRATIONS[draft.aspirationId].title),el('p','Персонаж будет сохранён в библиотеке. Это не заселение: жители дома останутся прежними.'));
  }
  body.append(hint);body.scrollTop=scroll;
 }
 function update(){
  const locked=working||closing||writeBlocked||!receipt?.ready;
  for(const n of body.querySelectorAll('button,input,select'))n.disabled=locked||n.dataset.allowed==='false'||(!!receipt?.liveDraft&&n.id!=='studio-field-axis'+receipt.liveDraftAxis);
  tabButtons.forEach(({id,b})=>{b.setAttribute('aria-pressed',String(id===chapter));b.disabled=locked||!!receipt?.liveDraft||!validThrough(id)});
  back.disabled=locked||!!receipt?.liveDraft||chapter===0;
  next.textContent=chapter===3?'Создать персонажа':'Далее';
  next.disabled=locked||!validThrough(chapter===3?3:adjacent(1))||!modelOK()||(chapter===3&&!!receipt?.reaction?.busy);
  const waveButton=body.querySelector('#studio-creator-wave');if(waveButton)waveButton.disabled=locked||!receipt?.reactionsAllowed||!!receipt?.reaction?.busy;
  undoButton.hidden=!(receipt?.history>0);undoButton.disabled=locked||!!receipt?.liveDraft;
  retryButton.hidden=!receipt?.error;retryButton.disabled=working||closing;
  cancelButton.hidden=!(receipt?.liveDraft||receipt?.pending!==null&&receipt?.appearance||receipt?.error);cancelButton.disabled=closing;
  editbar.hidden=undoButton.hidden&&retryButton.hidden&&cancelButton.hidden;
  hint.textContent=lastCommitError||(!identityOK()&&chapter===0?'Укажите имя.':!profileOK()&&chapter===2?'Выберите характер и жизненную цель.':'');
 }
 async function save(){
  if(working||closing||writeBlocked||receipt?.liveDraft)return;
  try{const payload=studioCreationPayload(draft,receipt);lastCommitError='';const result=await submit(payload);if(!result?.ok){
   writeBlocked=result?.writeState==='uncertain'||result?.writeState==='blocked';
   lastCommitError=result?.writeState==='uncertain'?'Результат сохранения не подтверждён. Повторная запись заблокирована. Перезагрузите игру без записи.':result?.writeState==='blocked'?'Запись недоступна. Перезагрузите игру без записи.':result?.writeState==='rejected'?'Не удалось сохранить. Черновик сохранён, повторите после устранения причины.':'Не удалось подтвердить сохранение. Проверьте состояние игры.';
   update()
  }}
  catch(e){lastCommitError=String(e.message||e);update()}
 }
 render();update();
 return Object.freeze({snapshot:()=>JSON.parse(JSON.stringify({draft,chapter:restorePending?resume.chapter:chapter,category:restorePending?resume.category:category,scroll:restorePending?resume.scroll:body.scrollTop})),refresh(r,busy,closed){
  const wasDraft=!!receipt?.liveDraft;receipt=r;working=busy;closing=closed;
  if(wasDraft&&!r?.liveDraft&&r?.appearance)for(const f of studioAppearanceFields(r.appearance).flatMap(c=>c.fields).filter(f=>f.range)){const n=body.querySelector('#studio-field-'+f.id);if(n)n.value=String(f.value)}
  const key=r?.appearance?studioRecipeKey(r.appearance):'',ready=!!r?.ready;
  if(restorePending&&!busy&&!closed&&modelOK()){
   restorePending=false;chapter=validThrough(resume.chapter)?resume.chapter:0;category=resume.category;renderedKey=key;renderedReady=ready;render();body.scrollTop=resume.scroll??0;
  }
  if(key!==renderedKey||ready!==renderedReady){renderedKey=key;renderedReady=ready;render()}
  update();
 }});
}
