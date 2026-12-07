/** Same-document preview-only QA entry. Existing registry remains authoritative. */
import {graphicsLost,portraitBusy,watchGraphicsContext} from './graphics-runtime.mjs';
import {openStudioLease} from './cas-studio-lifecycle.mjs';
import {createStudioPreview} from './cas-studio-preview.mjs';
import {initialRecipe,studioCreationPayload,studioRecipeKey} from './cas-studio-creator-model.mjs';
import {mountStudioCreator,STUDIO_CREATOR_CSS} from './cas-studio-creator-ui.mjs';
import {CAS_RUNTIME_OUTFITS} from './cas-runtime-catalog.mjs';
const css=`
.app-shell[data-studio-presenting="true"]> :not(#game-canvas){visibility:hidden!important}
#cas-create-dialog[data-studio-covered="true"]{visibility:hidden!important}
#cas-create-dialog[data-studio-covered="true"]::backdrop{background:transparent!important}
#cas-studio-native{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:transparent;color:#34433a;overflow:hidden;font:inherit}
#cas-studio-native::backdrop{background:transparent}
#cas-studio-native[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:'head' 'stage' 'controls'}
#cas-studio-native header,#cas-studio-native footer{background:#f5f1e7;padding:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#cas-studio-native header{grid-area:head;padding-top:max(8px,env(safe-area-inset-top))}
#cas-studio-native header strong{flex:1;min-width:0;overflow-wrap:anywhere}
#cas-studio-native header .studio-recovery{flex:1 1 100%;min-width:0;max-width:100%;position:static;white-space:normal}
#cas-studio-native header #studio-native-reload{flex:1 1 100%;min-width:0;max-width:100%;white-space:normal}
#cas-studio-native footer{grid-area:controls;padding-bottom:max(8px,env(safe-area-inset-bottom))}
#cas-studio-native .studio-stage{grid-area:stage;min-width:0;min-height:0;touch-action:none;position:relative}
#cas-studio-native button{min-width:44px;min-height:44px;font:inherit;border:1px solid #8a9b87;border-radius:9px;padding:6px 10px;background:#fcfbf2;color:#34433a;touch-action:manipulation}
#cas-studio-native button:disabled{opacity:.5}
#cas-studio-native [hidden]{display:none!important}
#cas-studio-native .studio-status{width:100%;margin:0;font-size:13px;overflow-wrap:anywhere}
@media (orientation:landscape){#cas-studio-native[open]{grid-template-columns:minmax(0,1fr) min(42%,320px);grid-template-rows:auto minmax(0,1fr);grid-template-areas:'head head' 'stage controls'}#cas-studio-native footer{align-content:start;overflow:auto}}
`;
export function createNativeStudioHost({pc,app,canvas,worldCamera,document:doc,mayOpen,readRuntime,setSuspended,recover,reloadWithoutWrite,readWorld=()=>null}){
 let current=null,last=null,serial=0;
 const shell=doc.querySelector('.app-shell'),registry=()=>doc.getElementById('cas-create-dialog'),xyz=v=>[v.x,v.y,v.z],quat=v=>[v.x,v.y,v.z,v.w];
 const snapshot=()=>({roots:app.root.children.map(n=>n.name),layers:app.scene.layers.layerList.map(l=>l.id),assets:app.assets.list().length,
  textures:app.graphicsDevice.textures instanceof Set?app.graphicsDevice.textures.size:null,skinIds:app.graphicsDevice.textures instanceof Set?[...app.graphicsDevice.textures].filter(t=>t.name==='skin').map(t=>t.id).sort((a,b)=>a-b):null,textureVram:app.graphicsDevice._vram?.tex??null,vram:app.stats?.vramTotalBytes??null,
  canvas:{width:canvas.width,height:canvas.height},world:readWorld(),camera:{enabled:worldCamera.camera.enabled,position:xyz(worldCamera.getPosition()),rotation:quat(worldCamera.getRotation())},
  rigs:readRuntime()?.stats().filter(r=>!String(r.id).startsWith('__studio:')).map(r=>({id:r.id,bones:r.bones,recipe:r.recipe}))??[]});
 function open(sex='female',creation=null){
  if(current||!mayOpen()||graphicsLost(app.graphicsDevice)||portraitBusy(app))return false;
  const runtime=readRuntime(),reg=registry();
  if(!runtime||typeof runtime.whenIdle!=='function'||!reg?.open||runtime.stats().some(r=>r.status!=='ready'))return false;
  const before=snapshot(),parents=app.root.children.slice(),layerIds=app.scene.layers.layerList.slice(),parent=canvas.parentNode,inline=canvas.getAttribute('style'),ambient=app.scene.ambientLight.clone(),auto=app.autoRender,oldCamera=worldCamera.camera.enabled;
  const dlg=doc.createElement('dialog');dlg.id='cas-studio-native';dlg.setAttribute('aria-label',creation?'Мастерская жителей':'Мастерская персонажей — проверка');
  const style=doc.createElement('style');style.textContent=css+(creation?STUDIO_CREATOR_CSS:'');if(creation)dlg.dataset.creation='true';const head=doc.createElement('header'),title=doc.createElement('strong');title.textContent=creation?'Мастерская жителей':'Мастерская · проверка';head.append(title);
  const stage=doc.createElement('div');stage.className='studio-stage';stage.id='studio-native-stage';
  const foot=doc.createElement('footer'),status=doc.createElement('p');status.className='studio-status';status.setAttribute('role','status');status.textContent='Подготавливаем 3D…';foot.append(status);
  function button(id,label,fn,where=foot){const b=doc.createElement('button');b.type='button';b.id=id;b.textContent=label;b.addEventListener('click',fn);where.append(b);return b}
  let preview=null,lease=null,closing=false,working=false,creator=null,committed=false,recovered=null,terminalCleanup=false,writeBlocked=false;
  const resume=creation?.resume??null;
  const cycle=++serial,s={cycle,preview:null,lease:null};current=s;
  const controls=[];
  const close=button('studio-native-close','Закрыть',()=>{if(!terminalCleanup&&(!creation||committed||closing||doc.defaultView.confirm('Отменить создание персонажа? Черновик не сохранится.')))void shutdown('user')},head);
  const recovery=button('studio-native-recover','Сохранить мир и перезагрузить',()=>{if(writeBlocked||(app.graphicsDevice.isWebGPU&&graphicsLost(app.graphicsDevice))){recovery.hidden=true;reload.hidden=false;return;}if(!recover()){status.textContent='Сохранение не подтверждено. Можно перезагрузить игру без новой записи.';recovery.disabled=true;reload.hidden=false}},head);recovery.hidden=true;recovery.classList.add('studio-recovery');
  const reload=button('studio-native-reload','Перезагрузить без записи',()=>{if(doc.defaultView.confirm('Перезагрузить игру без новой записи? Несохранённые изменения и черновик могут быть потеряны. Игра прочитает сохранение с устройства.'))reloadWithoutWrite()},head);reload.hidden=true;
  if(!creation){
  controls.push(button('studio-native-front','Спереди',()=>preview?.view({yaw:0,focus:'body'})),button('studio-native-back','Сзади',()=>preview?.view({yaw:180,focus:'body'})),button('studio-native-face','Лицо',()=>preview?.view({focus:'face'})));
  controls.push(button('studio-native-outfit','Сменить одежду',()=>void work(sc=>{const r=preview.receipt().appearance;const outfitId=CAS_RUNTIME_OUTFITS[r.base.sex].find(v=>v!==r.base.outfitId);return preview.request({...r,base:{...r.base,outfitId}},sc)})));
  const waveButton=button('studio-native-wave','Помахать',()=>preview?.wave());controls.push(waveButton);
  controls.push(button('studio-native-undo','Отменить',()=>void work(sc=>preview.undo(sc))),button('studio-native-retry','Повторить',()=>void work(sc=>preview.retry(sc))));
  }
  const refresh=()=>{const r=preview?.receipt();if(creator)creator.refresh(r,working||lease?.state().phase!=='ready',closing||committed);else if(controls.length){for(const b of controls)b.disabled=closing||working||!r?.ready;controls.at(-1).disabled=closing||working||!r?.error;controls.at(-2).disabled=closing||working||!r?.history||!!r?.pending;controls.at(-3).disabled=closing||working||!r?.reactionsAllowed||!!r?.reaction?.busy}};
  function showState(r){if(closing)return;status.textContent=r.error?'Не удалось примерить образ: '+r.error:r.liveDraft?'Примерка внешности…':r.ready?'Модель готова':'Готовим персонажа…';refresh()}
  async function work(fn){if(closing||working||!lease||!preview)return;working=true;refresh();try{await lease.run(fn)}catch(e){if(!closing)void shutdown('preview-fault',e)}finally{working=false;refresh()}}
  async function captureCurrentPortrait(){
   if(closing||working||!lease||!preview||lease.state().phase!=='ready'||graphicsLost(app.graphicsDevice))return null;
   working=true;refresh();
   try{
    return await lease.run(async sc=>{
     const portrait=await preview.portrait();sc.assertLive();
     if(current!==s||closing||graphicsLost(app.graphicsDevice))throw Error('Stale studio portrait');
     return portrait;
    });
   }finally{working=false;refresh()}
  }
  s.portrait=captureCurrentPortrait;
  async function submit(payload){
   if(graphicsLost(app.graphicsDevice))return {ok:false,writeState:'blocked',reason:'graphics-lost'};
   if(writeBlocked)return {ok:false,writeState:'blocked',reason:'storage-locked'};
   if(!creation||committed||closing||working||!preview||preview.receipt().liveDraft||preview.receipt().reaction.busy||lease?.state().phase!=='ready')return {ok:false,writeState:'rejected',reason:'studio-not-ready'};
   working=true;refresh();
   try{
    const result=await lease.run(async sc=>{
     const verified=studioCreationPayload({firstName:payload.identity.firstName,lastName:payload.identity.lastName,traits:payload.personality.traitIds,preferences:payload.personality.preferences,aspirationId:payload.aspirationId},preview.receipt());
     if(studioRecipeKey(verified.appearance)!==studioRecipeKey(payload.appearance))return {ok:false,reason:'stale-preview'};
     const portrait=await preview.portrait();sc.assertLive();
     if(writeBlocked||graphicsLost(app.graphicsDevice))throw Error('Graphics device lost during Studio portrait');
     if(!mayOpen())return {ok:false,writeState:'blocked',reason:'storage-or-modal-locked'};
     const saved=creation.commit(verified,portrait);
     if(saved?.ok)committed=true;
     return saved;
    });
    if(result?.ok)void shutdown('created');
    else if(result?.writeState==='uncertain'||result?.writeState==='blocked'){writeBlocked=true;reload.hidden=false;}
    return result;
   }catch(e){writeBlocked=true;reload.hidden=false;if(!closing)status.textContent='Не удалось подтвердить результат операции. Перезагрузите игру без новой записи.';return {ok:false,writeState:'uncertain'}}
   finally{working=false;refresh()}
  }
  if(creation)creator=mountStudioCreator({doc,dlg,foot,stage,resume:resume?.creator??null,request:r=>work(sc=>preview.request(r,sc)),previewAxis:(i,v)=>!working&&!closing&&lease?.state().phase==='ready'&&preview?.previewAxis(i,v),resetAxes:()=>{try{return preview?.resetAxes()}catch(e){void shutdown('preview-fault',e);return false}},undo:()=>work(sc=>preview.undo(sc)),retry:()=>work(sc=>preview.retry(sc)),cancel:()=>preview?.cancel(),view:v=>preview?.view(v),wave:()=>preview?.wave(),interrupt:()=>preview?.interrupt(),submit});
  // A transient rotation fault must not disappear behind ordinary registry
  // return. Observe only the first close request; never change lease behavior,
  // deadlines, save authority, or geometry guards to obtain this receipt.
  function reportShutdown(reason,error){
   try{
    const rect=node=>{const r=node.getBoundingClientRect();return [r.left,r.top,r.width,r.height,r.right,r.bottom]};
    const win=doc.defaultView,v=win.visualViewport,device=app.graphicsDevice;
    const fault=error?{name:String(error.name??'Error').slice(0,80),message:String(error.message??error).slice(0,240)}:null;
    console.info('STUDIO_SHUTDOWN_WITNESS '+JSON.stringify({cycle,reason,fault,phase:lease.state().phase,
     errors:lease.state().errors.slice(-3).map(e=>String(e).slice(0,240)),view:[win.innerWidth,win.innerHeight],
     visual:v?[v.width,v.height,v.offsetLeft,v.offsetTop,v.scale]:null,stage:rect(stage),canvas:rect(canvas),dialog:rect(dlg),open:dlg.open,
     buffer:[canvas.width,canvas.height],backend:device.deviceType,contextLost:device.contextLost===true,hidden:doc.hidden}));
   }catch{/* Diagnostics cannot veto or delay the existing safe shutdown. */}
  }
  async function shutdown(reason,error=null){
   if(!lease||terminalCleanup)return;
   if(!closing)reportShutdown(reason,error);
   if(!closing&&!committed&&creation&&reason==='context-lost'){
    const appearance=preview?.recovery();
    recovered=appearance?{appearance,creator:creator.snapshot()}:resume??{appearance:{recipe:initialRecipe(sex),history:[],camera:{yaw:15,focus:'body'}},creator:creator.snapshot()};
   }
   closing=true;refresh();status.textContent='Освобождаем 3D…';
   const result=await lease.close(reason);
   if(!result.ok&&current===s){
    terminalCleanup=result.reason==='cleanup-failed';
    status.textContent=terminalCleanup?'Не удалось безопасно освободить 3D. Повторять освобождение нельзя. Перезагрузите игру.':'Завершение 3D ещё не подтверждено. Можно повторить ожидание или перезагрузить игру.';
    recovery.hidden=writeBlocked||(app.graphicsDevice.isWebGPU&&graphicsLost(app.graphicsDevice));reload.hidden=false;close.disabled=terminalCleanup;close.textContent=terminalCleanup?'Выход заблокирован':'Повторить выход';
   }
  }
  dlg.append(style,head,stage,foot);refresh();
  const onLost=()=>{if(app.graphicsDevice.isWebGPU){writeBlocked=true;recovery.hidden=true;reload.hidden=false;}void shutdown('context-lost');},onPageHide=e=>void shutdown(e.persisted?'pagehide-persisted':'pagehide');
  dlg.addEventListener('cancel',e=>{e.preventDefault();if(!terminalCleanup&&(!creation||committed||closing||doc.defaultView.confirm('Отменить создание персонажа?')))void shutdown('escape')});
  try{
   lease=openStudioLease(app,{
    acquire(sc){
     sc.rollback('world-presentation',()=>{
      const stopped=app.graphicsDevice.isWebGPU&&graphicsLost(app.graphicsDevice);
      app.scene.ambientLight=ambient;worldCamera.camera.enabled=stopped?false:oldCamera;app.autoRender=stopped?false:auto;app.renderNextFrame=!stopped;
      const after=snapshot();
      last={cycle,before,after,exactRoots:parents.length===app.root.children.length&&parents.every((n,i)=>n===app.root.children[i]),exactLayers:layerIds.length===app.scene.layers.layerList.length&&layerIds.every((n,i)=>n===app.scene.layers.layerList[i]),sameCanvas:canvas.parentNode===parent&&canvas.getAttribute('style')===inline,sameDevice:app.graphicsDevice.canvas===canvas,previewRows:runtime.stats().filter(r=>String(r.id).startsWith('__studio:')).length};
      delete reg.dataset.studioCovered;delete shell.dataset.studioPresenting;setSuspended(false);dlg.close();dlg.remove();current=null;if(creation){try{creation.closed(recovered)}catch(e){console.error('STUDIO_REGISTRY_RETURN',e)}}else doc.getElementById('cas-studio-qa-open')?.focus({preventScroll:true});
     });
     setSuspended(true);app.autoRender=false;app.renderNextFrame=false;worldCamera.camera.enabled=false;
     shell.dataset.studioPresenting='true';reg.dataset.studioCovered='true';doc.body.append(dlg);dlg.showModal();
     let stopGraphicsContext=()=>{};
     sc.rollback('host-listeners',()=>{stopGraphicsContext();doc.defaultView.removeEventListener('pagehide',onPageHide)});
     stopGraphicsContext=watchGraphicsContext({device:app.graphicsDevice,canvas,onLost});
     doc.defaultView.addEventListener('pagehide',onPageHide);
     const anims=new Map();
     sc.rollback('world-animation',()=>{for(const [a,record] of anims)if(record.kind==='anim')a.playing=record.value;else a.enabled=record.value});
     s.pauseAnimations=()=>{for(const kind of ['anim','animation'])for(const a of app.root.findComponents(kind)){if(anims.has(a))continue;anims.set(a,{kind,value:kind==='anim'?a.playing:a.enabled});if(kind==='anim')a.playing=false;else a.enabled=false}};
     s.pauseAnimations();
    },
    async prepare(sc){
     await runtime.whenIdle();sc.assertLive();
     if(graphicsLost(app.graphicsDevice))throw Error('Studio graphics device lost');
     s.pauseAnimations();
     app.scene.ambientLight=new pc.Color(.40,.41,.39);
     preview=createStudioPreview({pc,app,runtime,scope:sc,stage,initial:resume?.appearance.recipe??initialRecipe(sex),resume:resume?.appearance??null,namespace:'native-'+cycle,enableMorph:!!creation,onState:showState,onFault:e=>void shutdown('frame-fault',e)});s.preview=preview;
     await preview.initial();sc.assertLive();refresh();
    }
   });
   s.lease=lease;void lease.ready.then(r=>{if(!r.ok&&current===s)void shutdown(r.reason);else refresh()});return true;
  }catch(e){current=null;dlg.remove();throw e}
 }
 return Object.freeze({open,portrait:()=>current?.portrait?.()??Promise.resolve(null),active:()=>!!current,state:()=>({active:!!current,runtimeReady:!!readRuntime(),lease:current?.lease?.state()??null,preview:current?.preview?.receipt()??null,last,world:readWorld(),device:{sameCanvas:app.graphicsDevice.canvas===canvas,contextLost:graphicsLost(app.graphicsDevice)},live:snapshot()}),joints:()=>current?.preview?.joints()??{},trace:()=>current?.preview?.trace()??null});
}
