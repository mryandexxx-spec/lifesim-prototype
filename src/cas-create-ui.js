/** G3A creation flow, QA-only entry in game.js. Native dialog and canonical
 * registry admission; no simulated preview, actor activation or new save writer.
 * Identity/traits/preferences/aspiration are real. Body uses one neutral recipe
 * per sex until qualified visual assets are connected. */
import {mountTraitPicker} from './trait-picker.js';
import {PREFERENCE_CATALOG,traitLabels,createProfile} from './trait-catalog.js';
import {ASPIRATIONS} from './life-aspirations.js';
const CSS=`
#cas-create-dialog{box-sizing:border-box;width:min(560px,calc(100vw - 24px));height:min(740px,calc(100dvh - 24px));max-width:none;max-height:none;inset:0;margin:auto;padding:0;border:1px solid #536a73;border-radius:16px;background:#172b32;color:#eaf1ef;overflow:hidden;font:inherit}
#cas-create-dialog::backdrop{background:rgba(10,20,25,.78)}
#cas-create-dialog *{box-sizing:border-box}
#cas-create-dialog .cas-shell{height:100%;display:flex;flex-direction:column;min-height:0;padding:14px;gap:12px}
#cas-create-dialog h2,#cas-create-dialog p{margin:0}
#cas-create-dialog h2{font-size:20px;line-height:1.2}
#cas-create-dialog .cas-head,#cas-create-dialog .cas-actions{display:flex;align-items:center;gap:8px;flex:none}
#cas-create-dialog .cas-head h2{flex:1}
#cas-create-dialog .cas-stage{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;display:flex;flex-direction:column;gap:12px}
#cas-create-dialog .cas-stage[data-step=traits]{overflow:hidden}
#cas-create-dialog button,#cas-create-dialog select,#cas-create-dialog input{font:inherit;border:1px solid #536a73;background:#233e44;color:inherit;border-radius:9px;min-height:44px;padding:8px;touch-action:manipulation}
#cas-create-dialog input,#cas-create-dialog select{width:100%;font-size:16px;user-select:text;-webkit-user-select:text}
#cas-create-dialog label{display:flex;flex-direction:column;gap:5px;font-size:14px}
#cas-create-dialog button:disabled{opacity:.55}
#cas-create-dialog .cas-primary{background:#b9e8d7;color:#17302a;font-weight:700;flex:1}
#cas-create-dialog .cas-note{font-size:13px;color:#c3d5d4;line-height:1.4}
#cas-create-dialog .cas-error{color:#ffd2af;font-size:13px;min-height:1em;flex:none}
#cas-create-dialog .cas-list-row{border:1px solid #536a73;border-radius:9px;padding:10px;display:grid;gap:4px}
#cas-create-dialog .cas-list-row strong{font-size:15px}
#cas-create-dialog .cas-prefs{display:grid;gap:8px}
#cas-create-dialog .cas-prefs label{display:grid;grid-template-columns:1fr 1fr;align-items:center}
#cas-create-dialog .cas-trait-picker{padding:0;background:transparent}
`;
const neutral=sex=>({sex,axes:[0,0,0],outfitId:sex+'_casualsuit02'});
export function mountCharacterCreation({document:doc,trigger,returnFocus,directory,mayOpen,beforeOpen,onCreate}){
 const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
 const dialog=el('dialog');dialog.id='cas-create-dialog';dialog.setAttribute('aria-labelledby','cas-create-title');
 const style=el('style');style.textContent=CSS;
 const shell=el('div','','cas-shell'),head=el('div','','cas-head'),title=el('h2');title.id='cas-create-title';
 const close=el('button','×');close.type='button';close.setAttribute('aria-label','Закрыть редактор');
 const progress=el('p','','cas-note'),stage=el('div','','cas-stage'),error=el('p','','cas-error'),actions=el('div','','cas-actions');
 error.setAttribute('role','status');head.append(title,close);shell.append(head,progress,stage,error,actions);dialog.append(style,shell);doc.body.append(dialog);
 let draft=null,step='library',busy=false,picker=null;
 function button(label,id,fn,primary=false){const b=el('button',label,primary?'cas-primary':'');b.id=id;b.type='button';b.addEventListener('click',fn);return b}
 function message(s){error.textContent=s}
 function set(next){step=next;render()}
 function field(label,id,initial){const l=el('label',label),n=el('input');n.id=id;n.maxLength=40;n.value=initial;n.autocomplete='off';l.append(n);return [l,n]}
 function select(label,id,entries,selected){const l=el('label',label),n=el('select');n.id=id;for(const [v,t] of entries){const o=el('option',t);o.value=v;n.append(o)}n.value=selected;l.append(n);return [l,n]}
 function reset(){draft={firstName:'',lastName:'',sex:'female',traits:[],preferences:{likes:[],dislikes:[]},aspirationId:''};set('identity')}
 function end(){if(busy)return;dialog.close();draft=null;picker?.destroy();picker=null;returnFocus?.focus({preventScroll:true})}
 function render(){
  picker?.destroy();picker=null;stage.replaceChildren();actions.replaceChildren();message('');stage.dataset.step=step;
  const back=next=>actions.append(button('Назад','cas-back',()=>set(next)));
  if(step==='library'){
   title.textContent='Персонажи';progress.textContent='Библиотека · создание без заселения';
   const d=directory(),profiles=d.ids.map(id=>d.getUnassignedProfile(id)).filter(Boolean);
   stage.append(el('p','Создано вне дома: '+profiles.length,'cas-note'));
   for(const p of profiles){const row=el('div','','cas-list-row');row.dataset.profile=p.id;row.append(el('strong',[p.identity.firstName,p.identity.lastName].filter(Boolean).join(' ')),el('small','Не заселён · '+(p.appearance.sex==='male'?'Мужчина':'Женщина')));stage.append(row)}
   if(!profiles.length)stage.append(el('p','Пока нет созданных персонажей.','cas-note'));
   actions.append(button('+ Создать персонажа','cas-new',reset,true));return
  }
  title.textContent='Создание персонажа';
  const order=['identity','traits','preferences','review'];progress.textContent='Шаг '+(order.indexOf(step)+1)+' из 4 · '+({identity:'Личность',traits:'Характер',preferences:'Интересы и цель',review:'Подтверждение'})[step];
  if(step==='identity'){
   const [f,first]=field('Имя','cas-first-name',draft.firstName),[l,last]=field('Фамилия (необязательно)','cas-last-name',draft.lastName),[s,sex]=select('Пол','cas-sex',[['female','Женщина'],['male','Мужчина']],draft.sex);
   stage.append(f,l,s,el('p','Только взрослые. Внешность пока нейтральная: 3D-предпросмотр подключается отдельно.','cas-note'));
   const capture=()=>{draft.firstName=first.value.trim();draft.lastName=last.value.trim();draft.sex=sex.value};
   actions.append(button('Отмена','cas-back',()=>{draft=null;set('library')}),button('Далее','cas-next',()=>{
    capture();if(!draft.firstName||[draft.firstName,draft.lastName].some(v=>/[\u0000-\u001f\u007f<>]/.test(v)||v.length>40)){message('Введите допустимое имя и фамилию.');return}set('traits')
   },true));return
  }
  if(step==='traits'){
   picker=mountTraitPicker(stage,{initial:draft.traits,preferences:draft.preferences,onConfirm:p=>{draft.traits=[...p.traitIds];set('preferences')}});
   actions.append(button('Назад','cas-back',()=>{draft.traits=picker.selection();set('identity')}));return
  }
  if(step==='preferences'){
   const prefs=el('div','','cas-prefs'),controls=[];
   for(const [id,label] of Object.entries(PREFERENCE_CATALOG)){
    const [l,s]=select(label,'cas-pref-'+id,[['neutral','Безразлично'],['likes','Нравится'],['dislikes','Не нравится']],draft.preferences.likes.includes(id)?'likes':draft.preferences.dislikes.includes(id)?'dislikes':'neutral');prefs.append(l);controls.push([id,s])
   }
   const [l,aspiration]=select('Жизненная цель','cas-aspiration',[['','Выберите цель'],...Object.entries(ASPIRATIONS).map(([id,d])=>[id,d.title])],draft.aspirationId);
   stage.append(l,prefs);
   const capture=()=>{draft.preferences={likes:[],dislikes:[]};for(const [id,s] of controls)if(s.value!=='neutral')draft.preferences[s.value].push(id);draft.aspirationId=aspiration.value};
   actions.append(button('Назад','cas-back',()=>{capture();set('traits')}),button('Далее','cas-next',()=>{capture();if(!draft.aspirationId){message('Выберите жизненную цель.');return}set('review')},true));return
  }
  const personality=createProfile(draft.traits,draft.preferences);
  stage.append(el('h3',[draft.firstName,draft.lastName].filter(Boolean).join(' ')),el('p',(draft.sex==='male'?'Мужчина':'Женщина')+' · Взрослый'),el('p','Характер: '+traitLabels(personality).join(', ')),el('p','Цель: '+ASPIRATIONS[draft.aspirationId].title),el('p','Персонаж будет сохранён в библиотеке, но не появится в доме.','cas-note'));
  back('preferences');
  const save=button('Создать','cas-commit',()=>{
   if(busy)return;busy=true;save.disabled=true;close.disabled=true;
   let result;
   try{result=onCreate({identity:{firstName:draft.firstName,lastName:draft.lastName,lifeStage:'adult'},personality,aspirationId:draft.aspirationId,appearance:neutral(draft.sex)})}catch{result={ok:false,reason:'storage-failed'}}
   busy=false;close.disabled=false;save.disabled=false;
   if(!result?.ok){message('Не удалось сохранить. Черновик и прежнее сохранение не изменены.');return}
   draft=null;set('library');message('Персонаж создан и сохранён.');
  },true);actions.append(save)
 }
 trigger.addEventListener('click',()=>{if(dialog.open||!mayOpen())return;beforeOpen();draft=null;set('library');dialog.showModal()});
 close.addEventListener('click',end);dialog.addEventListener('cancel',e=>{e.preventDefault();end()});
 return Object.freeze({isOpen:()=>dialog.open})
}
