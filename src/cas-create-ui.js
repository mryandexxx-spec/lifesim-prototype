/** G3A creation flow, QA-only entry in game.js. Native dialog and canonical
 * registry admission; no simulated preview, actor activation or new save writer.
 * Identity/traits/preferences/aspiration are real. Body uses one neutral recipe
 * per sex until qualified visual assets are connected. */
import {mountTraitPicker} from './trait-picker.js';
import {PREFERENCE_CATALOG,traitLabels,createProfile} from './trait-catalog.js';
import {ASPIRATIONS} from './life-aspirations.js';
const CSS=`
#cas-create-dialog .cas-stage[data-step=appearance]{overflow:hidden;gap:8px;touch-action:auto}
#cas-create-dialog .cas-preview-panel{position:relative;flex:none;width:100%;height:min(280px,36dvh);min-height:120px;max-height:46%;overflow:hidden;border-radius:12px;background:#283744}
#cas-create-dialog .cas-preview-panel iframe{display:block;width:100%;height:100%;border:0}
#cas-create-dialog .cas-preview-panel #cas-turn{position:absolute;right:8px;bottom:8px;padding:8px 10px;font-size:13px;background:#233e44ee}
#cas-create-dialog .cas-appearance-controls{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;display:flex;flex-direction:column;gap:12px;padding:0 2px 6px}
#cas-create-dialog .cas-appearance-controls>*{flex:none}
#cas-create-dialog .cas-load-status{flex:none;font-size:12px;line-height:1.35;color:#c3d5d4;overflow-wrap:anywhere}
#cas-create-dialog .cas-load-details{font-size:12px;line-height:1.35;border:1px solid #536a73;border-radius:8px;padding:8px}
#cas-create-dialog .cas-load-details summary{cursor:pointer;min-height:28px;touch-action:manipulation}
#cas-create-dialog .cas-asset-row{display:grid;gap:3px;padding:5px 0;border-top:1px solid #536a73;overflow-wrap:anywhere}
#cas-create-dialog .cas-asset-row progress{width:100%;height:7px;accent-color:#b9e8d7}
#cas-create-dialog .cas-preview-panel{height:min(240px,32dvh)}

#cas-create-dialog select{-webkit-appearance:none;appearance:none;color-scheme:dark;background-color:#233e44!important;color:#eaf1ef!important;background-image:linear-gradient(45deg,transparent 50%,#eaf1ef 50%),linear-gradient(135deg,#eaf1ef 50%,transparent 50%);background-size:5px 5px;background-repeat:no-repeat;background-position:calc(100% - 17px) center,calc(100% - 12px) center;padding-right:32px!important}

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
#cas-create-dialog .cas-portrait{display:block;width:64px;height:64px;object-fit:cover;border-radius:9px;background:#233e44}
#cas-create-dialog .cas-portrait[hidden]{display:none}
#cas-create-dialog .cas-registry-profile .cas-portrait{width:96px;height:96px}
#cas-create-dialog .cas-list-row strong{font-size:15px;overflow-wrap:anywhere}
#cas-create-dialog .cas-registry-controls,#cas-create-dialog .cas-registry-list{display:grid;gap:8px;flex:none;min-width:0}
#cas-create-dialog .cas-registry-pages{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
#cas-create-dialog .cas-registry-list .cas-list-row{min-width:0}
#cas-create-dialog .cas-registry-group{font-weight:700;font-size:13px;color:#c3d5d4;overflow-wrap:anywhere}
#cas-create-dialog .cas-registry-profile{display:grid;gap:8px;flex:none;min-width:0;overflow-wrap:anywhere}
#cas-create-dialog .cas-prefs{display:grid;gap:8px}
#cas-create-dialog .cas-prefs label{display:grid;grid-template-columns:1fr 1fr;align-items:center}
#cas-create-dialog .cas-trait-picker{padding:0;background:transparent}
`;
// Optional visual cache, never part of a game save.
const portraitLimit=128,portraitBytes=60000;
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
export function registryPortraitKey(id,visual){
 if(typeof id!=='string'||!visual||!['legacy','cas'].includes(visual.kind))return null;
 return 'portrait-v1:'+id+':'+JSON.stringify(canonical(visual));
}
const validPortrait=url=>typeof url==='string'&&url.length<=portraitBytes&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(url);
export function captureRegistryCanvas(doc,source){
 try{
  if(!source?.width||!source?.height)return null;
  const target=doc.createElement('canvas');target.width=96;target.height=96;
  const ctx=target.getContext('2d',{alpha:false}),size=Math.min(source.width,source.height);
  ctx.drawImage(source,(source.width-size)/2,(source.height-size)/2,size,size,0,0,96,96);
  const pixels=ctx.getImageData(0,0,96,96).data;
  let min=765,max=0;
  for(let i=0;i<pixels.length;i+=16){const sum=pixels[i]+pixels[i+1]+pixels[i+2];min=Math.min(min,sum);max=Math.max(max,sum)}
  if(max-min<40)return null;
  const url=target.toDataURL('image/jpeg',.84);return validPortrait(url)?url:null;
 }catch{return null;}
}
const portraitDeadline=(promise,fallback)=>new Promise(resolve=>{const timer=setTimeout(()=>resolve(fallback),2000);Promise.resolve(promise).then(v=>{clearTimeout(timer);resolve(v)},()=>{clearTimeout(timer);resolve(fallback)});});
function portraitCache(win){
 const memory=new Map();let opening;
 const remember=(key,url)=>{memory.delete(key);memory.set(key,url);while(memory.size>portraitLimit)memory.delete(memory.keys().next().value)};
 const db=()=>opening??=new Promise(resolve=>{
  try{const req=win.indexedDB.open('lifesim-registry-portraits',1);
   const timer=setTimeout(()=>resolve(null),1500);
   req.onupgradeneeded=()=>{req.result.createObjectStore('images',{keyPath:'key'})};
   req.onsuccess=()=>{clearTimeout(timer);resolve(req.result)};req.onerror=req.onblocked=()=>{clearTimeout(timer);resolve(null)};
  }catch{resolve(null)}
 });
 async function read(key){
  if(!key)return null;if(memory.has(key))return memory.get(key);
  try{const d=await db();if(!d)return null;const item=await portraitDeadline(new Promise(resolve=>{
   const r=d.transaction('images','readonly').objectStore('images').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null)
  }),null);if(memory.has(key))return memory.get(key);if(validPortrait(item?.url)){remember(key,item.url);return item.url;}}catch{}
  return null;
 }
 async function write(key,url){
  if(!key||!validPortrait(url))return false;remember(key,url);
  try{const d=await db();if(!d)return false;return await portraitDeadline(new Promise(resolve=>{
   const tx=d.transaction('images','readwrite'),store=tx.objectStore('images');
   store.put({key,url,at:Date.now()});const all=store.getAll();
   all.onsuccess=()=>{const rows=all.result.sort((a,b)=>a.at-b.at);for(const row of rows.slice(0,Math.max(0,rows.length-portraitLimit)))store.delete(row.key)};
   tx.oncomplete=()=>resolve(true);tx.onabort=tx.onerror=()=>resolve(false);
  }),false)}catch{return false;}
 }
 return {read,write,peek:key=>memory.get(key)??null};
}
const registryPortraitCaches=new WeakMap();
export function sharedRegistryPortraitCache(win){
 let cache=registryPortraitCaches.get(win);if(!cache){cache=portraitCache(win);registryPortraitCaches.set(win,cache);}return cache;
}
const neutral=sex=>({sex,axes:[0,0,0],outfitId:sex+'_casualsuit02'});
export function mountCharacterCreation({document:doc,trigger,returnFocus,directory,mayOpen,beforeOpen,onCreate,onAdmit=null,canAdmit=()=>false,onDelete=null,population=null,onResidence=null,onDeleteFormer=null,readProfile=null,portraitOwner=null,captureActivePortrait=null,r91Registry=false,onSelectResident=null,registryPortraitFallback=null,onStudioPreview=null,onStudioCreate=null}){
 const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
 const dialog=el('dialog');dialog.id='cas-create-dialog';dialog.setAttribute('aria-labelledby','cas-create-title');
 const style=el('style');style.textContent=CSS;
 const shell=el('div','','cas-shell'),head=el('div','','cas-head'),title=el('h2');title.id='cas-create-title';
 const close=el('button','×');close.type='button';close.setAttribute('aria-label','Закрыть редактор');
 const progress=el('p','','cas-note'),stage=el('div','','cas-stage'),error=el('p','','cas-error'),actions=el('div','','cas-actions');
 error.setAttribute('role','status');head.append(title,close);shell.append(head,progress,stage,error,actions);dialog.append(style,shell);doc.body.append(dialog);
 let draft=null,step='library',busy=false,picker=null,previewFrame=null,previewSession=null,studioSession=null,studioRecovery=null;
 const portraits=sharedRegistryPortraitCache(doc.defaultView);
 function portraitKey(id){
  // The legacy fallback has no population reader, but owns the same dormant
  // profile recipe. Use the same identity and cache; never invent a portrait.
  const owner=portraitOwner?.(id);
  if(owner||population)return registryPortraitKey(id,owner);
  const p=directory().getUnassignedProfile(id);
  return registryPortraitKey(id,p?.appearance?{kind:'cas',appearance:p.appearance}:null);
 }
 function portraitNode(id){
  const img=el('img','','cas-portrait');img.alt='Портрет персонажа';img.hidden=true;
  const key=portraitKey(id),fallback=key&&(portraits.peek(key)||registryPortraitFallback?.(id));if(fallback){img.src=fallback;img.hidden=false;}
  if(key)void portraits.read(key).then(url=>{if(url&&img.isConnected&&portraitKey(id)===key){img.src=url;img.hidden=false}});
  return img;
 }
 const compactRegistry=()=>r91Registry&&!!population&&doc.defaultView.matchMedia('(orientation: portrait)').matches;
 let profileId=null,registryView={search:'',status:'all',family:'all',group:'none',page:0};
 function button(label,id,fn,primary=false){const b=el('button',label,primary?'cas-primary':'');b.id=id;b.type='button';b.addEventListener('click',fn);return b}
 function message(s){error.textContent=s}
 function set(next){step=next;render()}
 function field(label,id,initial){const l=el('label',label),n=el('input');n.id=id;n.maxLength=40;n.value=initial;n.autocomplete='off';l.append(n);return [l,n]}
 function select(label,id,entries,selected){const l=el('label',label),n=el('select');n.id=id;for(const [v,t] of entries){const o=el('option',t);o.value=v;n.append(o)}n.value=selected;l.append(n);return [l,n]}
 function reset(){draft={firstName:'',lastName:'',sex:'female',traits:[],preferences:{likes:[],dislikes:[]},aspirationId:''};set('identity')}
 function startCreation(){
  if(!onStudioCreate){reset();return;}
  if(busy||studioSession||!dialog.open||step!=='library'||!mayOpen())return;
  registryView.scroll=stage.scrollTop;
  const token={saved:null,opening:true,timer:null,resume:studioRecovery};studioSession=token;busy=true;
  // Cancelable metadata wait; no other registry action can race the token.
  close.disabled=false;stage.inert=true;actions.inert=true;message('Подготавливаем 3D-студию…');
  const closed=(recovered=null)=>{
   if(studioSession!==token)return;
   clearTimeout(token.timer);token.opening=false;studioSession=null;busy=false;close.disabled=false;stage.inert=false;actions.inert=false;
   if(dialog.open&&step==='library'){
    studioRecovery=token.saved?null:recovered;
    if(token.saved||token.resume||studioRecovery)render();
    if(token.saved)message('Персонаж создан и сохранён.');
    else if(studioRecovery)message('Графика была прервана. Можно продолжить последний подтверждённый образ. Черновик временный: перезагрузка или закрытие вкладки его удалит.');else message('');
    stage.scrollTop=registryView.scroll??0;doc.getElementById('cas-new')?.focus({preventScroll:true});
   }
  };
  const commit=(payload,source)=>{
   if(studioSession!==token||!dialog.open||step!=='library'||!mayOpen())return {ok:false,reason:'storage-or-modal-locked',writeState:'blocked'};
   if(token.saved)return token.saved;
   let result;try{result=onCreate(payload)}catch{result={ok:false,reason:'storage-failed',writeState:'uncertain'}}
   if(!result?.ok)return result;
   token.saved=result;
   const key=portraitKey(result.id)??registryPortraitKey(result.id,{kind:'cas',appearance:payload.appearance});
   const url=captureRegistryCanvas(doc,source);if(key&&url)void portraits.write(key,url);
   return result;
  };
  const isLive=()=>studioSession===token&&dialog.open&&step==='library'&&mayOpen();
  const failed=()=>{if(studioSession!==token)return;closed(token.resume);message('3D-студия недоступна. Повторите открытие.');};
  token.cancel=()=>closed(token.resume);token.timer=setTimeout(failed,60000);
  try{
   Promise.resolve(onStudioCreate({commit,closed,isLive,resume:token.resume})).then(opened=>{
    if(studioSession!==token)return;
    clearTimeout(token.timer);token.opening=false;
    if(opened===true){close.disabled=true;return;}
    failed();
   },failed);
  }catch{failed()}
 }
 // The editor must never hold the player hostage to a network, worker or GPU promise.
 function bounded(session,phase,ms,work){
  return new Promise((resolve,reject)=>{
   const signal=session.controller.signal;
   if(signal.aborted){reject(new Error('preview cancelled'));return;}
   let settled=false,timer,hardTimer;
   const finish=(fn,value)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(hardTimer);if(session.onProgress===arm)session.onProgress=null;signal.removeEventListener('abort',cancel);fn(value)};
   const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>finish(reject,new Error(phase+' idle timeout')),ms)};
   const cancel=()=>finish(reject,new Error('preview cancelled'));
   signal.addEventListener('abort',cancel,{once:true});
   arm();if(phase!=='release'){session.onProgress=arm;hardTimer=setTimeout(()=>finish(reject,new Error(phase+' hard timeout')),240000);}
   Promise.resolve().then(()=>{if(signal.aborted)throw Error('preview cancelled');return work()}).then(v=>finish(resolve,v),e=>finish(reject,e));
  });
 }
 function discardPreview(session=previewSession){
  if(!session)return;
  session.controller.abort();
  session.cleanup?.();
  session.frame.remove();
  if(previewSession===session){previewSession=null;previewFrame=null;}
 }
 async function end(){
  if(studioSession?.opening)studioSession.cancel();
  if(busy&&step!=='appearance'&&step!=='profile')return;
  discardPreview();busy=false;close.disabled=false;dialog.close();draft=null;studioRecovery=null;
  picker?.destroy();picker=null;returnFocus?.focus({preventScroll:true});
 }
 async function releasePreview(session=previewSession){
  if(!session)return;
  const f=session.frame;
  try{
   if(f.contentWindow?.labReady){
    const s=await bounded(session,'release',3000,()=>f.contentWindow.lab.clear());
    if(s.resources.registryCount!==0||s.distinctBones!==0)throw Error('preview resources remain');
    if(previewSession===session)dialog.dataset.previewReleased='true';
   }
  }finally{discardPreview(session)}
 }
 const waitReady=async session=>{
  const f=session.frame,signal=session.controller.signal;
  while(!signal.aborted){
   if(f.contentWindow?.labReady)return f.contentWindow.lab;
   if(session.failure)throw session.failure;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('preview cancelled');
 };
 async function renderAppearance(){
  const f=el('iframe');f.id='cas-real-preview';f.title='Реальный 3D-предпросмотр';
  const token=String(Date.now())+'-'+Math.random().toString(36).slice(2);
  const requestedSex=draft.sex;
  f.src='./a5-preview/editor.html?cas-session='+encodeURIComponent(token)+'&sex='+encodeURIComponent(requestedSex)+'&rev=12';
  f.style.cssText='width:100%;height:100%;border:0;background:#283744';
  previewFrame=f;const session={frame:f,controller:new AbortController(),failure:null};previewSession=session;delete dialog.dataset.previewReleased;
  const live=()=>previewSession===session&&!session.controller.signal.aborted&&dialog.open&&step==='appearance';
  f.addEventListener('error',()=>{session.failure=Error('preview document load failed')});
  const phase=(name,ms,fn)=>bounded(session,name,ms,fn);
  const [sl,skin]=select('Тон кожи','cas-skin',['original','fair','light','medium','tan','deep'].map(x=>[x,({original:'Исходный',fair:'Очень светлый',light:'Светлый',medium:'Средний',tan:'Смуглый',deep:'Тёмный'})[x]]),draft.appearance?.slots.skin?.color||'original');
  const [il,iris]=select('Цвет глаз','cas-iris',['brown','hazel','green','blue','grey'].map(x=>[x,({brown:'Карий',hazel:'Ореховый',green:'Зелёный',blue:'Голубой',grey:'Серый'})[x]]),draft.appearance?.slots.iris?.color||(draft.sex==='male'?'green':'blue'));
  const [hl,hair]=select('Цвет волос','cas-hair-color',['original','black','brown','blond','copper','grey'].map(x=>[x,({original:'Исходный',black:'Чёрный',brown:'Каштановый',blond:'Светлый',copper:'Рыжий',grey:'Седой'})[x]]),draft.appearance?.slots.hair?.color||'original');
  const turn=button('Повернуть','cas-turn',()=>void operate(async lab=>{angle+=Math.PI/2;return lab.previewSample(angle)}));
  const next=button('Далее','cas-next',()=>void leave('traits'),true);
  const back=button('Назад','cas-back',()=>void leave('identity'));
  const retry=button('Повторить загрузку','cas-preview-retry',()=>{discardPreview(session);busy=false;set('appearance')});retry.hidden=true;
  const defaults=draft.appearance?.base??{axes:draft.sex==='male'?[0,0,0]:[.5,-.4,.35],outfitId:draft.sex==='male'?'male_casualsuit02':'female_sportsuit01'};
  const axisLabels=['Ось тела 1','Ось тела 2','Ось тела 3'];
  const axes=defaults.axes.map((v,i)=>{const label=el('label',axisLabels[i]),range=el('input');range.type='range';range.min='-1';range.max='1';range.step='.05';range.value=String(v);range.id='cas-axis-'+i;label.append(range);return [label,range]});
  const outfits=draft.sex==='male'?[['male_casualsuit02','Повседневный'],['male_worksuit01','Рабочий']]:[['female_sportsuit01','Спортивный'],['female_casualsuit02','Повседневный']];
  const [ol,outfit]=select('Комплект одежды','cas-outfit',outfits,defaults.outfitId);
  const savedAppearance=draft.appearance?JSON.parse(JSON.stringify(draft.appearance)):null;
  const male=draft.sex==='male',colors=[['original','Исходный'],['black','Чёрный'],['brown','Каштановый'],['blond','Светлый'],['copper','Рыжий'],['grey','Седой']];
  const [hairLabel,hairModel]=select('Причёска','cas-hair-model',male?[['short02','Короткие'],['afro01','Афро']]:[['ponytail01','Хвост'],['short02','Короткие']],savedAppearance?.slots.hair?.model||(male?'short02':'ponytail01'));
  const [browLabel,browColor]=select('Цвет бровей','cas-brow-color',colors,savedAppearance?.slots.brows?.color||'original');
  const [hatLabel,hat]=select('Головной убор','cas-headwear',[['none','Без головного убора'],['original','Клош — исходный'],['blue','Клош — синий'],['red','Клош — красный']],savedAppearance?(savedAppearance.slots.headwear?.color||'none'):'none');
  const facial=male?[
   ['beard',...select('Борода','cas-beard',[['none','Без бороды'],['viking','Викинг'],['faun','Фавн']],savedAppearance?(savedAppearance.slots.beard?.model||'none'):'none')],
   ['moustache',...select('Усы','cas-moustache',[['none','Без усов'],['viking','Викинг']],savedAppearance?(savedAppearance.slots.moustache?.model||'none'):'none')],
   ['stubble',...select('Щетина','cas-stubble',[['none','Без щетины'],...colors.slice(1)],savedAppearance?.slots.stubble?.color||'none')]
  ]:[];
  const slotControls=[['hair',hairLabel,hairModel],['brows',browLabel,browColor],['headwear',hatLabel,hat],...facial];
  const inputs=[skin,iris,hair,turn,outfit,...axes.map(x=>x[1]),...slotControls.map(x=>x[2])];let angle=0,valid=false,lab=null;
  stage.append(f,el('p','Выберите внешность и одежду. Персонажа можно повернуть.','cas-note'),sl,il,hl,...slotControls.map(x=>x[1]),...axes.map(x=>x[0]),ol,turn);actions.append(back,next);
  const panel=el('div','','cas-preview-panel'),controls=el('div','','cas-appearance-controls');
  for(const node of [...stage.children])if(node!==f&&node!==turn)controls.append(node);
  const status=el('div','Подключаем 3D-редактор…','cas-load-status');status.id='cas-load-status';status.setAttribute('role','status');
  const details=el('details','','cas-load-details'),summary=el('summary','Ресурсы: ожидание'),assetList=el('div');assetList.id='cas-asset-list';details.append(summary,assetList);
  const rows=new Map();
  const mb=n=>(Math.max(0,n||0)/1048576).toFixed(2)+' МБ';
  const names={checking:'Проверяем кеш',network:'Загрузка',verifying:'Проверка данных',decoding:'Распаковка',cached:'Из кеша',saving:'Сохранение в кеш',retrying:'Повтор загрузки',generating:'Сборка одежды',done:'Готово',error:'Ошибка'};
  let operation='Подключаем 3D-редактор';
  function refreshStatus(){
   const list=[...rows.values()],ready=list.filter(x=>x.state==='done'||x.state==='cached').length,network=list.filter(x=>x.source==='network');
   const bytes=network.reduce((n,x)=>n+(x.loaded||0),0),total=network.reduce((n,x)=>n+(x.total||0),0);
   summary.textContent='Готово: '+ready+' из '+list.length+' обнаруженных ресурсов'+(bytes?' · сеть '+mb(bytes)+' / '+mb(total):'');
   const active=list.find(x=>!['done','cached','error'].includes(x.state));
   const eta=active?.rate>0&&active.total>active.loaded?Math.ceil((active.total-active.loaded)/active.rate):null;
   status.textContent=operation+(list.length?' · '+ready+'/'+list.length+' ресурсов':'')+(active?' · '+(names[active.state]||active.state)+' '+active.key.split('/').pop()+(active.total?' · '+mb(active.loaded)+' / '+mb(active.total):'')+(eta!==null?' · ~'+eta+' с':''):'');
  }
  function report(data){
   if(!live()||!data||data.type!=='cas-asset-progress'||data.session!==token||typeof data.key!=='string')return;
   const key=data.key,prior=rows.get(key);let row=prior;
   if(!prior||prior.state!==data.state||Number(data.loaded)>prior.loaded)session.onProgress?.();
   if(!row){const node=el('div','','cas-asset-row'),label=el('strong',key),info=el('span'),bar=el('progress');node.dataset.asset=key;node.append(label,info,bar);assetList.append(node);row={key,node,info,bar};rows.set(key,row)}
   const now=performance.now(),loaded=Number.isFinite(data.loaded)?data.loaded:row.loaded||0;
   if(data.state==='network'&&row.state==='network'&&loaded>row.loaded&&now>row.sampleAt){const rate=(loaded-row.loaded)*1000/(now-row.sampleAt);row.rate=row.rate?row.rate*.65+rate*.35:rate}else if(data.state!=='network'||loaded<(row.loaded||0))row.rate=0;
   row.sampleAt=now;row.state=data.state;row.source=data.source||row.source||'';row.loaded=loaded;row.total=Number.isFinite(data.total)?data.total:row.total||0;
   row.node.dataset.status=row.state;row.node.dataset.source=row.source;row.node.dataset.loaded=String(row.loaded);row.node.dataset.total=String(row.total);
   row.info.textContent=(names[row.state]||row.state)+(row.source==='cache'?' · устройство':row.source==='network'?' · сеть':row.source==='device'?' · собрано на устройстве':'')+(row.total?' · '+mb(row.loaded)+' / '+mb(row.total):'');
   if(row.total>0&&row.state!=='checking'){row.bar.max=row.total;row.bar.value=Math.min(row.loaded,row.total)}else row.bar.removeAttribute('value');
   refreshStatus();
  }
  function beginStatus(label){operation=label;rows.clear();assetList.replaceChildren();refreshStatus()}
  const win=doc.defaultView,onMessage=e=>{
   if(e.origin!==win.location.origin||e.source!==f.contentWindow)return;
   if(e.data?.type==='cas-editor-module-error'&&e.data.session===token&&typeof e.data.message==='string'){
    session.failure=Error(e.data.message.slice(0,240));return;
   }
   report(e.data);
  };
  win.addEventListener('message',onMessage);
  let channel=null;try{if(typeof win.BroadcastChannel==='function'){channel=new win.BroadcastChannel('lifesim-cas-assets-'+token);channel.onmessage=e=>report(e.data)}}catch{}
  session.cleanup=()=>{win.removeEventListener('message',onMessage);channel?.close()};
  panel.append(f,turn);controls.prepend(details,retry);stage.replaceChildren(panel,status,controls);
  function lock(value){if(!live())return;busy=value;close.disabled=false;back.disabled=false;retry.disabled=value;for(const e of inputs)e.disabled=value||!valid||(e===hat&&!male&&draft.appearance?.slots?.hair?.model==='short02');next.disabled=value||!valid;}
  function failed(e,code){if(!live())return;valid=false;operation='Ошибка загрузки: '+code;refreshStatus();details.open=true;message('Не удалось загрузить 3D-модель ('+code+'): '+String(e?.message||e).slice(0,240)+'. Повторите загрузку или вернитесь назад.');retry.hidden=false;f.remove();console.error('A5_PREVIEW_'+code,e);}
  function checked(s){if(!live())throw Error('preview cancelled');accept(s);}
  function accept(s){
   if(s.rows.length!==1||s.distinctBones!==104||s.scene.boneNodes!==104||!s.rows[0].sharedSkin||!s.rows[0].finite||!s.webgl2||s.gpuError||s.lost||s.errors.length)throw Error('invalid preview receipt');
   if(s.rows[0].recipe?.base?.sex!==requestedSex)throw Error('preview sex mismatch');
   const recipe=JSON.parse(JSON.stringify(s.rows[0].recipe));
   if(JSON.stringify(canonical(draft.appearance))!==JSON.stringify(canonical(recipe))){delete draft.portrait;delete draft.portraitAppearance;}
   draft.appearance=recipe;valid=true;
   const slots=draft.appearance.slots;hairModel.value=slots.hair.model;browColor.value=slots.brows.color;hat.value=slots.headwear?.color||'none';
   for(const [slot,,el] of facial)el.value=(slot==='stubble'?slots[slot]?.color:slots[slot]?.model)||'none';
   // An incompatible hat must be explicitly removed, never silently dropped.
   const incompatible=!male&&slots.hair.model==='short02';
   for(const option of hat.options)option.disabled=incompatible&&option.value!=='none';
   for(const option of hairModel.options)option.disabled=!male&&!!slots.headwear&&option.value==='short02';

  }
  async function operate(fn,label='Обновляем внешность'){
   if(!live()||busy||!valid)return;lock(true);beginStatus(label);message('Обновляем внешность…');
   try{checked(await phase('edit',90000,()=>fn(lab)));operation='Модель готова';refreshStatus();message('')}catch(e){failed(e,'EDIT')}
   finally{lock(false)}
  }
  async function leave(dest){
   if(!live()||(dest==='traits'&&(busy||!valid)))return;
   if(dest==='identity'){discardPreview(session);busy=false;set(dest);return;}
   const leavingDraft=draft;lock(true);message('Завершаем предпросмотр…');
   // Reuse the already loaded genuine preview, no second model download.
   try{
    const appearance=JSON.stringify(canonical(leavingDraft.appearance));
    const source=await phase('portrait-capture',5000,()=>f.contentWindow?.captureRegistryFrame?.());
    const url=captureRegistryCanvas(doc,source);if(url&&live()&&draft===leavingDraft&&appearance===JSON.stringify(canonical(leavingDraft.appearance))){leavingDraft.portrait=url;leavingDraft.portraitAppearance=appearance;}
   else if(live())console.warn('CAS_PORTRAIT_EDITOR rejected-frame');
    }catch(e){if(live())console.warn('CAS_PORTRAIT_EDITOR',String(e));}
   try{await releasePreview(session)}catch(e){console.error('A5_PREVIEW_RELEASE',e)}
   // Do not advance a newer draft if the player closed/backed out mid-release.
   if(dialog.open&&draft===leavingDraft&&step==='appearance'&&!previewSession){busy=false;set(dest)}
  }
  skin.addEventListener('change',()=>void operate(l=>l.previewEdit('skin','reference_skin',skin.value)));
  iris.addEventListener('change',()=>void operate(l=>l.previewEdit('iris','reference_iris',iris.value)));
  hair.addEventListener('change',()=>void operate(l=>l.previewEdit('hair',draft.appearance.slots.hair.model,hair.value)));
  const changeBody=()=>void operate(l=>l.previewBody(axes.map(x=>Number(x[1].value)),outfit.value,angle),'Загрузка одежды и сборка модели');
  for(const [,range] of axes)range.addEventListener('change',changeBody);
  outfit.addEventListener('change',changeBody);
  for(const [slot,,el] of slotControls)el.addEventListener('change',()=>void operate(l=>l.previewSlots(slot,el.value,angle)));
  lock(true);message('Загрузка 3D-модели… Можно вернуться назад или закрыть редактор.');
  let initPhase='READY';
  try{
   lab=await phase('ready',60000,()=>waitReady(session));initPhase='MODEL';operation='Загрузка и сборка модели';refreshStatus();
   checked(await phase('model',90000,()=>lab.preview(requestedSex)));
   if(savedAppearance){initPhase='BODY';checked(await phase('body',90000,()=>lab.previewBody(defaults.axes,defaults.outfitId,angle,savedAppearance)));}
   // The default preview already contains most selections; do not rebuild it
   // just to apply an identical skin, iris or hair color on a cold mobile load.
   for(const [slot,model,color] of [['skin','reference_skin',skin.value],['iris','reference_iris',iris.value],['hair',draft.appearance.slots.hair.model,hair.value]]){
    const prior=draft.appearance.slots[slot];if(prior?.model===model&&prior.color===color)continue;
    initPhase=slot.toUpperCase();checked(await phase(slot,90000,()=>lab.previewEdit(slot,model,color)));
   }
   operation='Модель готова';refreshStatus();message('');
  }catch(e){failed(e,initPhase)}
  finally{lock(false)}

 }
 const reasonText={'uncertain-write':'Результат сохранения не подтверждён. Перезагрузите игру.','house-full':'В доме уже четыре жителя.','last-resident':'Последнего жителя пока нельзя выселить.','no-safe-start':'Нет безопасного места для заселения.','unsupported-appearance':'Этот облик пока недоступен.','archived-life-requires-lifecycle':'Архив жизни нельзя удалить этим действием.','checkpoint-archive-upgrade-required':'Сначала требуется перенос старого архива.','storage-or-modal-locked':'Действие сейчас недоступно.','resident-busy':'Сначала завершите связанные действия.','protected-original':'Оригинальный персонаж защищён от удаления.','checkpoint-archive-pool-evidence':'Старый архив содержит неоднозначные сведения о плавании.'};
 function transact(label,entry,kind,execute,afterDelete){
  if(busy||!doc.defaultView.confirm(label+' '+entry.displayName+'?'))return;
  busy=true;close.disabled=true;let result;
  try{result=execute()}catch{result={ok:false,reason:'preflight-failed'}}
  if(result?.ok&&kind!=='delete')return; // successful residence reloads the document
  busy=false;close.disabled=false;
  if(result?.ok){afterDelete();message('Персонаж удалён.');}
  else message(reasonText[result?.reason]||'Действие не выполнено. Прежнее сохранение не изменено.');
 }
 function appendPopulationActions(container,p,local,afterDelete){
  const run=(label,entry,kind,execute)=>transact(label,entry,kind,execute,afterDelete);
  if(p.status==='resident'&&onResidence){const b=button('Выселить','cas-evict-'+p.id,()=>run('Выселить, сохранив жизнь персонажа',p,'residence',()=>onResidence({type:'move-out',id:p.id,confirmed:true})));b.disabled=local.length<=1;container.append(b);}
  if(p.status==='unassigned'&&onAdmit){const b=button('Заселить','cas-admit-'+p.id,()=>run('Заселить',p,'residence',()=>onAdmit(p.id)));b.disabled=!canAdmit();container.append(b);}
  if(p.status==='unhoused'&&onResidence){const b=button('Вернуть в дом','cas-readmit-'+p.id,()=>run('Вернуть в дом',p,'residence',()=>onResidence({type:'readmit',id:p.id,confirmed:true})));b.disabled=!canAdmit();container.append(b);}
  if(p.status==='unhoused'&&p.origin!=='legacy'&&onDeleteFormer)container.append(button('Удалить навсегда','cas-delete-former-'+p.id,()=>run('Удалить жизнь персонажа, оставив исторические связи',p,'residence',()=>onDeleteFormer(p.id))));
  if(p.status==='unassigned'&&onDelete)container.append(button('Удалить','cas-delete-'+p.id,()=>run('Удалить без возможности восстановления',p,'delete',()=>onDelete(p.id))));
 }
 function renderPopulation(){
  const statuses={resident:'Живёт в доме',unassigned:'Создан · ожидание',unhoused:'Выселен · ожидание',neighbor:'Вне активного дома',deleted:'Удалён · история'};
  const controls=el('div','','cas-registry-controls'),list=el('div','','cas-registry-list'),pages=el('div','','cas-registry-pages');
  const [searchLabel,search]=field('Поиск по имени','cas-registry-search',registryView.search);search.type='search';search.maxLength=80;
  const [filterLabel,filter]=select('Статус','cas-registry-filter',[['all','Все персонажи'],...Object.entries(statuses)],registryView.status);
  const initial=population(),familyNames=new Map();
  for(const p of initial.list())if(p.familyId!==null&&!familyNames.has(p.familyId)){
   const names=initial.getFamilyResidents(p.familyId).slice(0,3).map(id=>initial.get(id).displayName);
   const n=initial.getFamilyResidents(p.familyId).length;familyNames.set(p.familyId,'Семья: '+names.join(', ')+(n>3?' и ещё '+(n-3):''));
  }
  const [familyLabel,family]=select('Семья','cas-registry-family',[['all','Все семьи'],['none','Без семьи'],...[...familyNames].map(([id,label])=>['family:'+id,label])],registryView.family);
  if(!family.value)family.value='all';
  const [groupLabel,group]=select('Группировка','cas-registry-group',[['none','Обычный список'],['family','По семьям']],registryView.group);
  const count=el('p','','cas-note');count.id='cas-registry-count';count.setAttribute('role','status');
  if(compactRegistry()){
   search.placeholder='Имя персонажа';
   const details=el('details','','r91-registry-filters');details.open=registryView.filtersOpen===true;const summary=el('summary','','r91-filter-summary'),summaryText=el('span'),summaryLabel=el('strong','Фильтры и семьи'),summaryValue=el('small');summaryText.append(summaryLabel,summaryValue);summary.append(summaryText,el('span','+','r91-filter-mark'));details.append(summary,filterLabel,familyLabel,groupLabel);details.refreshSummary=()=>{summaryValue.textContent=filter.options[filter.selectedIndex]?.textContent??'Все статусы';};
   details.addEventListener('toggle',()=>{registryView.filtersOpen=details.open;});
   controls.append(searchLabel,details,count);
  }else controls.append(searchLabel,filterLabel,familyLabel,groupLabel,count);
  stage.append(controls,list,pages);
  let page=registryView.page;const limit=20;
  function draw(){
   list.replaceChildren();pages.replaceChildren();message('');
   const d=population(),local=d.getDwellingResidents(d.activeDwellingId),q=search.value.trim().toLocaleLowerCase('ru');
   const matches=d.list().filter(p=>(filter.value==='all'||p.status===filter.value)&&(family.value==='all'||(family.value==='none'?p.familyId===null:'family:'+p.familyId===family.value))&&(!q||p.displayName.toLocaleLowerCase('ru').includes(q)));
   if(group.value==='family')matches.sort((a,b)=>(a.familyId??'~').localeCompare(b.familyId??'~')||a.displayName.localeCompare(b.displayName,'ru'));
   const totalPages=Math.max(1,Math.ceil(matches.length/limit));page=Math.min(page,totalPages-1);
   registryView={search:search.value,status:filter.value,family:family.value,group:group.value,page,filtersOpen:controls.querySelector('details')?.open??false,scroll:registryView.scroll??0};
   count.textContent=compactRegistry()?matches.length+' из '+d.ids.length+' · дом '+local.length+'/4':'В доме: '+local.length+' / 4 · Найдено: '+matches.length+' из '+d.ids.length;
   controls.querySelector('details')?.refreshSummary?.();
   let lastFamily=Symbol();
   for(const p of matches.slice(page*limit,(page+1)*limit)){
    if(group.value==='family'&&lastFamily!==p.familyId){list.append(el('p',familyNames.get(p.familyId)??'Без семьи','cas-registry-group'));lastFamily=p.familyId;}
    const row=el('div','','cas-list-row');row.dataset.profile=p.id;row.dataset.status=p.status;
    if(compactRegistry()&&readProfile){
     const open=button('','cas-profile-'+p.id,()=>{registryView.scroll=stage.scrollTop;profileId=p.id;set('profile')});open.className='r91-registry-row';open.setAttribute('aria-label','Профиль: '+p.displayName);
     const slot=el('span','','r91-registry-portrait');slot.append(el('span',p.status==='deleted'?'История':'Нет снимка'));if(p.status!=='deleted'&&portraitOwner)slot.append(portraitNode(p.id));
     const copy=el('span','','r91-registry-copy');copy.append(el('strong',p.displayName),el('small',statuses[p.status]+(p.familyId===null?' · Без семьи':' · '+(familyNames.get(p.familyId)??'Семья'))));
     open.append(slot,copy,el('span','›','r91-registry-chevron'));row.append(open);list.append(row);continue;
    }
    if(p.status!=='deleted'&&portraitOwner)row.append(portraitNode(p.id));
    row.append(el('strong',p.displayName),el('small',statuses[p.status]));
    if(p.status==='neighbor')row.append(el('small','Жизнь приостановлена','cas-note'));
    if(readProfile)row.append(button('Профиль','cas-profile-'+p.id,()=>{profileId=p.id;set('profile')}));
    appendPopulationActions(row,p,local,draw);
    list.append(row);
   }
   if(!matches.length)list.append(el('p','Нет подходящих персонажей.','cas-note'));
   const prev=button('Назад','cas-registry-prev',()=>{page--;draw()}),next=button('Далее','cas-registry-next',()=>{page++;draw()});prev.disabled=page===0;next.disabled=page+1===totalPages;
   if(!compactRegistry()||totalPages>1)pages.append(prev,el('small',(page+1)+' / '+totalPages),next);
  }
  search.addEventListener('input',()=>{page=0;draw()});for(const control of [filter,family,group])control.addEventListener('change',()=>{page=0;draw()});draw();
  actions.append(button(studioRecovery?'Продолжить черновик':'+ Создать персонажа','cas-new',startCreation,true));
   if(studioRecovery)actions.append(button('Удалить черновик','cas-studio-discard-draft',()=>{if(!busy&&doc.defaultView.confirm('Удалить несохранённый черновик?')){studioRecovery=null;render();}}));
  if(onStudioPreview)actions.append(button('Проверка 3D-студии','cas-studio-qa-open',()=>{if(!busy&&mayOpen())onStudioPreview()}));
  if(compactRegistry())stage.scrollTop=registryView.scroll??0;
 }
 function render(){
  if(step!=='appearance'&&previewSession){discardPreview();busy=false;close.disabled=false;}
  picker?.destroy();picker=null;stage.replaceChildren();actions.replaceChildren();message('');stage.dataset.step=step;
  head.querySelector('.r91-registry-back')?.remove();
  const compact=compactRegistry()&&(step==='library'||step==='profile');dialog.dataset.r91Registry=String(compact);
  const back=next=>{const b=button(compact?'‹':'Назад','cas-back',()=>set(next));if(compact){b.className='r91-registry-back';b.setAttribute('aria-label','Назад к реестру');head.prepend(b);}else actions.append(b);};
  if(step==='library'){
   title.textContent='Персонажи';progress.textContent='Библиотека · заселение по выбору';
   if(population){progress.textContent=compact?'Единый реестр':'Единый реестр · жители и библиотека';renderPopulation();return;}
   const d=directory(),profiles=d.ids.map(id=>d.getUnassignedProfile(id)).filter(Boolean);
   stage.append(el('p','Создано вне дома: '+profiles.length,'cas-note'));
   for(const p of profiles){const row=el('div','','cas-list-row');row.dataset.profile=p.id;row.append(portraitNode(p.id));row.append(el('strong',[p.identity.firstName,p.identity.lastName].filter(Boolean).join(' ')),el('small','Не заселён · '+((p.appearance.base?.sex??p.appearance.sex)==='male'?'Мужчина':'Женщина')));if(onAdmit){const b=button('Заселить','cas-admit-'+p.id,()=>{if(busy)return;if(!doc.defaultView.confirm('Заселить этого персонажа в текущий дом?'))return;busy=true;b.disabled=true;let result;try{result=onAdmit(p.id)}catch{result={ok:false,reason:'preflight-failed'}}if(!result?.ok){busy=false;b.disabled=false;message(({ 'house-full':'В доме уже четыре жителя.', 'no-safe-start':'Нет безопасного места для заселения.', 'unsupported-appearance':'Этот вариант внешности пока недоступен. Персонаж сохранён в семье.',
 'unsupported-aspiration':'Выбранная жизненная цель пока недоступна дополнительному жителю.'})[result?.reason]||'Заселение не выполнено. Прежнее сохранение не изменено.')}});b.disabled=!canAdmit();row.append(b)}
    if(onDelete){const remove=button('Удалить','cas-delete-'+p.id,()=>{if(busy||!doc.defaultView.confirm('Удалить персонажа '+p.identity.firstName+' из библиотеки? Действие необратимо.'))return;busy=true;let result;try{result=onDelete(p.id)}catch{result={ok:false}}busy=false;if(result?.ok){set('library');message('Персонаж удалён.')}else message('Удаление не выполнено. Сохранение не изменено.');});row.append(remove)}
    stage.append(row)}
   if(!profiles.length)stage.append(el('p','Пока нет созданных персонажей.','cas-note'));
   actions.append(button(studioRecovery?'Продолжить черновик':'+ Создать персонажа','cas-new',startCreation,true));
   if(studioRecovery)actions.append(button('Удалить черновик','cas-studio-discard-draft',()=>{if(!busy&&doc.defaultView.confirm('Удалить несохранённый черновик?')){studioRecovery=null;render();}}));
  if(onStudioPreview)actions.append(button('Проверка 3D-студии','cas-studio-qa-open',()=>{if(!busy&&mayOpen())onStudioPreview()}));return
  }
  if(step==='profile'){
   const p=readProfile?.(profileId);
   title.textContent=p?.entry.displayName??'Персонаж';progress.textContent='Профиль · сохранённые факты';
   if(!p){stage.append(el('p','Персонаж недоступен.','cas-note'));back('library');return;}
   const panel=el('div','','cas-registry-profile');
   const visual=portraitOwner?.(profileId),key=portraitKey(profileId);
   if(p.mode!=='history'&&key){
    const who=profileId,img=portraitNode(who);panel.append(img);
    // Only an explicit profile action may load a missing historical visual.
    const build=button('Обновить портрет','cas-make-portrait',async()=>{
     if(busy)return;busy=true;build.disabled=true;message('Подготавливаем портрет…');
     let url=null,session=null;
     try{
      if(p.mode==='active')url=await captureActivePortrait?.(who)??null;
      if(!dialog.open||step!=='profile'||profileId!==who||portraitKey(who)!==key)return;
      if(!url&&visual.kind==='cas'){
       const recipe=visual.appearance,base=recipe?.base??recipe;
       if(!base||!['male','female'].includes(base.sex))throw Error('appearance unavailable');
       const frame=el('iframe');frame.title='3D-портрет';frame.style.cssText='width:100%;height:220px;border:0';
       frame.src='./a5-preview/editor.html?cas-session=portrait-'+Date.now()+'&sex='+encodeURIComponent(base.sex)+'&rev=12';
       session={frame,controller:new AbortController(),failure:null};previewSession=session;
       panel.append(frame);
       const lab=await bounded(session,'portrait-ready',60000,()=>waitReady(session));
       await bounded(session,'portrait-model',90000,()=>lab.preview(base.sex));
       const result=await bounded(session,'portrait-appearance',90000,()=>lab.previewBody(base.axes,base.outfitId,0,recipe.schema===2?recipe:undefined));
       if(result.rows?.length!==1||result.distinctBones!==104||!result.rows[0].finite||result.gpuError||result.lost||result.errors?.length)throw Error('invalid portrait model');
       if(recipe.schema===2&&JSON.stringify(canonical(recipe))!==JSON.stringify(canonical(result.rows[0].recipe)))throw Error('portrait appearance mismatch');
       url=captureRegistryCanvas(doc,await bounded(session,'portrait-capture',5000,()=>frame.contentWindow?.captureRegistryFrame?.()));
      }
      if(!url)throw Error('portrait unavailable');
      const stored=await portraits.write(key,url);
      if(dialog.open&&step==='profile'&&profileId===who&&portraitKey(who)===key){img.src=url;img.hidden=false;message(stored?'Портрет готов.':'Портрет готов на время сеанса.')}
     }catch{if(dialog.open&&step==='profile'&&profileId===who)message('Портрет пока недоступен. Персонаж и сохранение не изменены.')}
     finally{if(session&&previewSession===session){try{await releasePreview(session)}catch{}}
      if(dialog.open&&step==='profile'&&profileId===who){busy=false;build.disabled=false}}
    });
    if(p.mode==='active'||visual.kind==='cas')panel.append(build);
   }
   const section=(heading,rows,empty)=>{panel.append(el('h3',heading));if(!rows.length)panel.append(el('p',empty,'cas-note'));else for(const v of rows)panel.append(el('p',v));};
   panel.append(el('p',p.mode==='active'?'Активный дом':p.mode==='history'?'Историческая запись':'Жизнь приостановлена','cas-note'));
   if(p.mode!=='history'){
    section('Личность',p.traits.length?[p.traits.join(', ')]:[],'Нет записанных черт');
    if(p.likes.length)panel.append(el('p','Нравится: '+p.likes.join(', ')));
    if(p.dislikes.length)panel.append(el('p','Не нравится: '+p.dislikes.join(', ')));
    if(p.aspiration)panel.append(el('p','Цель: '+p.aspiration));
    if(p.career)panel.append(el('p','Работа: '+p.career));
    section('Биография',p.biography.map(f=>f.date+' · '+f.title),'Пока нет записанных событий');
   }
   // kinshipBetween(subject, relative) reports the subject's relation.
   const relatives={parent:'Ребёнок',child:'Родитель',sibling:'Брат или сестра'};
   section('Семья',p.family.map(f=>f.name+(f.kinship?' · '+relatives[f.kinship]:'')),'Нет других персонажей в семье');
   section('Отношения',p.relations.map(r=>r.name+(r.kinship?' · '+relatives[r.kinship]:'')+(r.friendship!==null?' · дружба '+r.friendship+', доверие '+r.trust+', напряжение '+r.tension:'')),'Нет сохранённых отношений');
   if(compact){
    const d=population(),entry=d.get(profileId),local=d.getDwellingResidents(d.activeDwellingId),commands=el('div','','r91-profile-commands');
    if(entry?.status==='resident'&&local.includes(entry.id)&&onSelectResident)commands.append(button('Выбрать','cas-select-'+entry.id,()=>{if(busy||!mayOpen())return;const id=entry.id;void end();onSelectResident(id);},true));
    if(entry)appendPopulationActions(commands,entry,local,()=>set('library'));
    if(commands.childElementCount)panel.prepend(commands);
   }
   stage.append(panel);stage.scrollTop=0;back('library');return;
  }
  title.textContent='Создание персонажа';
  const order=['identity','appearance','traits','preferences','review'];progress.textContent='Шаг '+(order.indexOf(step)+1)+' из 5 · '+({identity:'Личность',appearance:'Внешность',traits:'Характер',preferences:'Интересы и цель',review:'Подтверждение'})[step];
  if(step==='identity'){
   const [f,first]=field('Имя','cas-first-name',draft.firstName),[l,last]=field('Фамилия (необязательно)','cas-last-name',draft.lastName),[s,sex]=select('Пол','cas-sex',[['female','Женщина'],['male','Мужчина']],draft.sex);
   stage.append(f,l,s,el('p','Только взрослые. Настройте форму тела и одежду.','cas-note'));
   const capture=()=>{draft.firstName=first.value.trim();draft.lastName=last.value.trim();if(draft.sex!==sex.value){delete draft.appearance;delete draft.portrait;delete draft.portraitAppearance;}draft.sex=sex.value};
   actions.append(button('Отмена','cas-back',()=>{draft=null;set('library')}),button('Далее','cas-next',()=>{
    capture();if(!draft.firstName||[draft.firstName,draft.lastName].some(v=>/[\u0000-\u001f\u007f<>]/.test(v)||v.length>40)){message('Введите допустимое имя и фамилию.');return}set('appearance')
   },true));return
  }
  if(step==='appearance'){void renderAppearance();return}
  if(step==='traits'){
   picker=mountTraitPicker(stage,{initial:draft.traits,preferences:draft.preferences,onConfirm:p=>{draft.traits=[...p.traitIds];set('preferences')}});
   actions.append(button('Назад','cas-back',()=>{draft.traits=picker.selection();set('appearance')}));return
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
  const save=button('Создать','cas-commit',async()=>{
   if(busy)return;busy=true;save.disabled=true;close.disabled=true;
   let result;
   try{result=onCreate({identity:{firstName:draft.firstName,lastName:draft.lastName,lifeStage:'adult'},personality,aspirationId:draft.aspirationId,appearance:draft.appearance})}catch{result={ok:false,reason:'storage-failed'}}
   if(!result?.ok){busy=false;close.disabled=false;save.disabled=false;message(result?.reason==='uncertain-write'?'Результат сохранения не подтверждён. Перезагрузите игру.':'Не удалось сохранить. Черновик и прежнее сохранение не изменены.');return}
   const savedDraft=draft;
   if(savedDraft.portrait&&result.id&&savedDraft.portraitAppearance===JSON.stringify(canonical(savedDraft.appearance))){
    const key=portraitKey(result.id)??registryPortraitKey(result.id,{kind:'cas',appearance:savedDraft.appearance});
    message('Персонаж сохранён. Сохраняем портрет…');await portraits.write(key,savedDraft.portrait);
   }
   busy=false;close.disabled=false;save.disabled=false;
   if(dialog.open&&draft===savedDraft){draft=null;set('library');message('Персонаж создан и сохранён.');}
  },true);actions.append(save)
 }
 trigger.addEventListener('click',()=>{if(dialog.open||!mayOpen())return;beforeOpen();if(!mayOpen())return;draft=null;profileId=null;registryView={search:'',status:'all',family:'all',group:'none',page:0};set('library');dialog.showModal()});
 close.addEventListener('click',end);dialog.addEventListener('cancel',e=>{e.preventDefault();end()});
 return Object.freeze({isOpen:()=>dialog.open})
}
