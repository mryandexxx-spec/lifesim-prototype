// An explicit graphics preference is independent of every household checkpoint.
// Device creation and save ownership stay with the ordinary game entry.
export const GRAPHICS_PREFERENCE_KEY='lifesim.graphics.v1';
const validMode=mode=>mode==='webgl2'||mode==='webgpu';

export function readGraphicsPreference(storage,search=''){
 if(new URLSearchParams(search).get('graphics')==='webgl2')return 'webgl2';
 try{return storage.getItem(GRAPHICS_PREFERENCE_KEY)==='webgpu'?'webgpu':'webgl2';}
 catch{return 'webgl2';}
}

export function writeGraphicsPreference(storage,mode){
 if(!validMode(mode))return false;
 try{storage.setItem(GRAPHICS_PREFERENCE_KEY,mode);return storage.getItem(GRAPHICS_PREFERENCE_KEY)===mode;}
 catch{return false;}
}

function restartUrl(href,emergency=false){
 const next=new URL(href);
 next.searchParams.delete('graphics');
 if(emergency)next.searchParams.set('graphics','webgl2');
 return next.href;
}

// Assigning the same URL with a fragment can be a same-document navigation.
// A retired writer always needs a new document, even for an unchanged URL.
export function restartGraphicsPage(location,href){
 const current=new URL(location.href),next=new URL(href);
 if(next.origin!==current.origin||next.pathname!==current.pathname)throw new Error('Graphics restart must stay on the same game page');
 const destination=next.href;
 current.hash='';next.hash='';
 if(current.href===next.href)location.reload();
 else location.assign(destination);
}

// All steps are synchronous. Nothing retires the current owner until both the
// canonical save and the separate preference have been acknowledged.
export function changeGraphicsMode({mode,storage,canChange,save,beforeNavigate,navigate,href}){
 if(!validMode(mode))return {ok:false,reason:'Выберите режим графики.'};
 const blocked=canChange();
 if(blocked)return {ok:false,reason:blocked};
 if(!save())return {ok:false,reason:'Сохранение не подтверждено. Режим не изменён.'};
 if(!writeGraphicsPreference(storage,mode))return {ok:false,reason:'Не удалось подтвердить настройку. Текущий режим продолжает работать.'};
 const next=restartUrl(href);
 beforeNavigate();navigate(next);
 return {ok:true};
}

// This path intentionally has no save callback. Even a partially completed
// save before the loss must be read by the established startup/recovery path.
export function recoverGraphicsMode({storage,beforeNavigate,navigate,href}){
 const confirmed=writeGraphicsPreference(storage,'webgl2');
 const next=restartUrl(href,!confirmed);
 beforeNavigate();navigate(next);
 return {ok:true,preferenceConfirmed:confirmed};
}

export function mountGraphicsSettings({document:doc,window:win,storage,readReceipt,canChange,save,beforeNavigate,onOpen=()=>{}}){
 const el=id=>doc.getElementById(id);
 const panel=el('graphics-settings'),select=el('graphics-renderer'),apply=el('graphics-apply');
 const message=el('graphics-settings-message'),current=el('graphics-current'),recovery=el('graphics-recovery');
 let busy=false,restartRequired=false;
 const navigation={storage,beforeNavigate,navigate:href=>restartGraphicsPage(win.location,href)};
 const refresh=({reset=false,notice=''}={})=>{
  const receipt=readReceipt();
  if(reset)select.value=receipt.requested==='webgpu'?'webgpu':'webgl2';
  current.textContent=receipt.fallback?'WebGPU недоступен. Сейчас работает WebGL2.':receipt.actual==='webgpu'?'Сейчас работает WebGPU.':'Сейчас работает WebGL2.';
  const blocked=restartRequired?'Графический экран остановлен. Нужен перезапуск.':canChange();
  const unchanged=select.value===receipt.requested&&!receipt.fallback;
  select.disabled=busy||restartRequired;
  apply.disabled=busy||!!blocked||unchanged;
  message.textContent=notice||blocked||'';
 };
 const open=()=>{
  if(restartRequired){showRecovery();return;}
  onOpen();refresh({reset:true});
  if(!panel.open)panel.showModal();
  select.focus({preventScroll:true});
 };
 const close=()=>{panel.close();el('view-toggle')?.focus({preventScroll:true});};
 const recoverWithoutWrite=()=>{
  if(!restartRequired)return false;
  el('graphics-recovery-restart').disabled=true;
  recoverGraphicsMode({...navigation,href:win.location.href});
  return true;
 };
 function showRecovery(){
  restartRequired=true;
  refresh();
  if(panel.open)panel.close();
  if(!recovery.open)recovery.showModal();
  el('graphics-recovery-restart').focus({preventScroll:true});
 }
 el('menu-settings-btn').addEventListener('click',open);
 el('graphics-settings-close').addEventListener('click',close);
 panel.addEventListener('cancel',event=>{event.preventDefault();close();});
 select.addEventListener('change',()=>refresh());
 apply.addEventListener('click',()=>{
  if(busy||restartRequired)return;
  busy=true;apply.disabled=true;
  const result=changeGraphicsMode({...navigation,mode:select.value,canChange,save,href:win.location.href});
  busy=false;
  if(!result.ok)refresh({notice:result.reason});
 });
 recovery.addEventListener('cancel',event=>event.preventDefault());
 el('graphics-recovery-restart').addEventListener('click',recoverWithoutWrite);
 return Object.freeze({refresh,showRecovery,recoverWithoutWrite});
}
