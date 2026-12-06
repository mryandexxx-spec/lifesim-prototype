/** Nothing from the game graph is imported before exact lab worker admission. */
import {GFX09_BUILD} from './build.mjs';
const lab=new URL('./',import.meta.url),workerUrl=new URL('./sw.js',lab).href;
const home=new URL('../',lab).href;
const $=id=>document.getElementById(id);
const dialog=$('gfx09-dialog'),status=$('gfx09-status');
let phase='preparing',failure=null,controller=null,gameStarted=false;
window.__GFX09Lab=()=>({build:GFX09_BUILD,state:phase,failure,controller,scope:lab.href,gameStarted});
const show=()=>{if(!dialog.open)dialog.showModal();};
$('gfx09-details').addEventListener('click',show);
$('gfx09-close').addEventListener('click',()=>dialog.close());
const explain=message=>{status.textContent=message;show();};
const backendLabel=value=>value==='webgpu'?'WebGPU':'WebGL 2';
function showBackend(){
 const r=window.__GFX09?.();if(!r)return;
 $('gfx09-state').textContent=' · '+backendLabel(r.actual)+(r.fallback?' · резерв':'');
 status.textContent=r.contextLost?'Графический контекст потерян. Откройте проверку 3D в игровом меню для сохранения и перезагрузки.':
  r.fallback?'WebGPU сейчас недоступен. Игра запущена на WebGL 2.':
  'Сейчас работает '+backendLabel(r.actual)+'.';
 for(const mode of ['webgpu','webgl2'])$('gfx09-'+mode).setAttribute('aria-pressed',String(r.requested===mode));
}
window.addEventListener('gfx09-backend',showBackend);
async function navigate(url){
 if(!gameStarted){location.assign(url);return;}
 try{
  const {navigateLab}=await import('./navigation.mjs');
  if(!navigateLab(url))explain('Сначала дождитесь загрузки и завершите открытое действие. Если сохранение недоступно, останьтесь на этой странице.');
 }catch{explain('Переход не выполнен. Сохраните лабораторную игру через её меню и попробуйте снова.');}
}
for(const mode of ['webgpu','webgl2'])$('gfx09-'+mode).addEventListener('click',()=>{
 const next=new URL(location.href);next.searchParams.set('gfx09',mode);void navigate(next.href);
});
$('gfx09-home').addEventListener('click',()=>void navigate(home));
$('gfx09-retry').addEventListener('click',()=>void navigate(location.href));

function handshake(worker,timeout=4000){
 return new Promise((resolve,reject)=>{
  const channel=new MessageChannel();let settled=false;
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);channel.port1.close();channel.port2.close();error?reject(error):resolve(value);};
  const timer=setTimeout(()=>finish(new Error('worker-handshake-timeout')),timeout);
  channel.port1.onmessage=event=>{
   const value=event.data;
   if(value?.type==='gfx09-ready'&&value.build===GFX09_BUILD&&value.scope===lab.href)finish(null,value);
   else finish(new Error('worker-build-mismatch'));
  };
  try{worker.postMessage({type:'gfx09-handshake',build:GFX09_BUILD},[channel.port2]);}
  catch(error){finish(error);}
 });
}
async function admitWorker(){
 const sw=navigator.serviceWorker;
 if(!isSecureContext||!sw?.register)throw new Error('service-worker-unavailable');
 let timer;
 const registration=await Promise.race([
  sw.register(workerUrl,{scope:lab.href,updateViaCache:'none'}),
  new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('worker-registration-timeout')),15000);})
 ]).finally(()=>clearTimeout(timer));
 if(registration.scope!==lab.href)throw new Error('worker-scope-mismatch');
 const until=performance.now()+15000;let lastError=null;
 while(performance.now()<until){
  const active=sw.controller;
  if(active?.scriptURL===workerUrl){
   try{await handshake(active);if(sw.controller===active){controller=active.scriptURL;return active;}}
   catch(error){lastError=error;}
  }
  await new Promise(resolve=>{
   const changed=()=>{clearTimeout(timer);sw.removeEventListener('controllerchange',changed);resolve();};
   const timer=setTimeout(changed,200);sw.addEventListener('controllerchange',changed);
  });
 }
 throw lastError??new Error('worker-control-timeout');
}
try{
 const request=new URLSearchParams(location.search).get('gfx09')||'webgpu';
 if(!['webgpu','webgl2'].includes(request))throw new Error('unsupported-backend');
 const admitted=await admitWorker();
 phase='admitted';status.textContent='Запускаем лабораторную игру…';
 // A worker update is visible. Manual reload still uses the game's verified
 // save boundary; a changed controller never gets a fresh boot admission here.
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  if(navigator.serviceWorker.controller===admitted)return;
  phase='update-required';failure='worker-changed';
  $('gfx09-state').textContent=' · обновление';
  $('gfx09-retry').hidden=false;
  explain('Лаборатория обновилась. Сохраните прогресс и нажмите «Повторить загрузку».');
 });
 gameStarted=true;
 await import('./src/game.js');
 if(navigator.serviceWorker.controller!==admitted)throw new Error('worker-changed-during-boot');
 phase='running';showBackend();
 for(const mode of ['webgpu','webgl2'])$('gfx09-'+mode).disabled=false;
}catch(error){
 phase='blocked';failure=String(error?.message??error);
 $('gfx09-state').textContent=' · запуск остановлен';
 $('gfx09-retry').hidden=false;
 explain(gameStarted?'Не удалось запустить графику. Можно вернуться к последнему сохранённому состоянию через «Повторить загрузку».':
  'Не удалось подготовить отдельную лабораторию. Проверьте подключение и откройте ссылку в Safari, затем повторите загрузку.');
}
