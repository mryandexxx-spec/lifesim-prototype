/** Recovery presentation only. All capture, validation and writes belong to
 * the shared persistence boundary; this view never repairs or normalizes data. */
import {captureRecovery,recordRecoveryExport,previewRecoveryRestore,commitRecoveryRestore} from './persistence-session.js';

const MAX_BACKUP_FILE_BYTES=96_000_000;
const finite=value=>Number.isFinite(value);
function describe(summary){
 if(!summary||typeof summary!=='object')return 'Сведения недоступны; исходные данные остаются в копии.';
 const parts=[];
 if(Number.isSafeInteger(summary.residents))parts.push('Жителей: '+summary.residents);
 if(finite(summary.minutes))parts.push('День '+(Math.floor(summary.minutes/1440)+1));
 if(Number.isSafeInteger(summary.credits))parts.push('Деньги: '+summary.credits);
 if(Number.isSafeInteger(summary.items))parts.push('Предметов: '+summary.items);
 return parts.length?parts.join(' · '):'Данные проверены перед заменой.';
}
export function createSaveRecoveryUI({document,storage,sourceKey,key,catalog,mapping,
 getLease,requestLease,beforeRestore,onRestored,getWitness,onOpen,onClose}){
 const win=document.defaultView;
 let panel=null,dialog=null,status=null,receipt=null,preview=null,localWitness=null;
 let controls=null,opened=false,busy=false;
 const say=text=>{if(status)status.textContent=text;};
 function element(tag,id,text){
  const node=document.createElement(tag);if(id)node.id=id;
  if(text!==undefined)node.textContent=text;
  return node;
 }
 function button(id,text,action){
  const node=element('button',id,text);node.type='button';
  node.addEventListener('click',action);return node;
 }
 function refreshControls(){
  if(!controls)return;
  controls.import.disabled=busy||!receipt;
  controls.apply.disabled=busy||!preview||!controls.ack.checked;
  controls.cancel.disabled=busy||!preview;
  controls.ack.disabled=busy||!preview;
  controls.export.disabled=busy;
  controls.retry.disabled=busy;
 }
 function clearPreview(){
  preview=null;if(controls){controls.ack.checked=false;controls.preview.hidden=true;}
  refreshControls();
 }
 function capture(){
  return captureRecovery(storage,{sourceKey,key,catalog,mapping,
   witness:localWitness??getWitness?.()});
 }
 function download(){
  clearPreview();receipt=null;
  let observed;
  try{observed=capture();}catch{say('Не удалось подготовить копию данных. Попробуйте ещё раз.');refreshControls();return {ok:false};}
  if(!observed?.ok||typeof observed.text!=='string'){
   say('Не удалось подготовить копию данных. Сохранение не заменялось.');refreshControls();return {ok:false};
  }
  let url=null;
  try{
   url=win.URL.createObjectURL(new win.Blob([observed.text],{type:'application/json;charset=utf-8'}));
   const link=document.createElement('a');link.href=url;
   link.download='blins-recovery-'+new Date().toISOString().slice(0,10)+'.json';
   document.body.append(link);link.click();link.remove();
   const recorded=recordRecoveryExport(observed.capture);
   if(recorded.ok&&observed.stable&&observed.readable)receipt=recorded.receipt;
   win.setTimeout(()=>win.URL.revokeObjectURL(url),60000);
   say(!observed.readable
    ?'Копия подготовлена с отметками о недоступных данных. Пока чтение не восстановится, заменять сохранение нельзя.'
    :!observed.stable
     ?'Данные менялись во время чтения. Копия содержит оба наблюдения; перед восстановлением скачайте новую копию.'
     :'Копия подготовлена. Сохраните файл в «Файлы», затем выберите резервную копию для восстановления.');
   refreshControls();return {ok:true};
  }catch{
   if(url)win.URL.revokeObjectURL(url);
   say('Не удалось передать файл браузеру. Данные не заменялись.');refreshControls();return {ok:false};
  }
 }
 async function chooseFile(event){
  const file=event.target.files?.[0];clearPreview();if(!file||!receipt||busy)return;
  if(file.size>MAX_BACKUP_FILE_BYTES){say('Файл слишком большой. Выберите другую резервную копию.');return;}
  busy=true;refreshControls();const exportReceipt=receipt;
  try{
   const text=await file.text();
   if(!opened||!controls||exportReceipt!==receipt)return;
   let lease=getLease?.();
   const acquired=await requestLease(lease);
   lease=acquired?.lease;
   if(acquired?.status!=='held'||!lease){say('Закройте другую вкладку игры и выберите файл ещё раз. Копия данных уже подготовлена.');return;}
   if(exportReceipt!==receipt){say('Проверка устарела. Скачайте свежую копию данных.');return;}
   const checked=previewRecoveryRestore(storage,{sourceKey,key,lease,catalog,mapping,exportReceipt,text});
   if(!checked.ok){
    if(/stale|changed|receipt|predecessor|unreadable/.test(checked.reason??'')){
     receipt=null;say('Данные на устройстве изменились или недоступны. Скачайте свежую копию данных перед заменой.');
    }else say('Этот файл повреждён или не поддерживается. Выберите проверенную резервную копию игры.');
    return;
   }
   preview=checked.preview;
   controls.filename.textContent=file.name;
   controls.current.textContent=describe(checked.currentSummary);
   controls.incoming.textContent=describe(checked.summary);
   controls.preview.hidden=false;controls.ack.checked=false;
   say('Проверьте выбранное сохранение. Замена произойдёт только после вашего подтверждения.');
   controls.ack.focus({preventScroll:true});
  }catch{say('Не удалось прочитать или проверить файл. Данные на устройстве не заменялись.');}
  finally{busy=false;refreshControls();}
 }
 function apply(){
  if(busy||!preview||!controls?.ack.checked)return;
  const chosen=preview;preview=null;busy=true;refreshControls();
  try{
   beforeRestore?.();
   const result=commitRecoveryRestore(chosen,{savedExportConfirmed:true});
   localWitness=result?.recoveryWitness??result?.witness??localWitness;
   if(result?.ok){say('Сохранение восстановлено. Игра перезагружается…');onRestored();return;}
   receipt=null;controls.preview.hidden=true;controls.ack.checked=false;
   say(result?.writeState==='uncertain'||result?.reason==='uncertain-write'
    ?'Результат записи не удалось подтвердить. Игра остаётся остановленной. Скачайте новые данные для восстановления.'
    :result?.writeState==='unchanged'
     ?'Прежние данные остались на месте. Освободите место, скачайте свежую копию данных и выберите файл ещё раз.'
     :'Проверка устарела или запись недоступна. Скачайте свежую копию данных перед новой попыткой.');
  }catch{receipt=null;say('Восстановление не подтверждено. Скачайте доступные данные и перезагрузите игру.');}
  finally{busy=false;refreshControls();}
 }
 function build({reason='',message=''}={}){
  receipt=null;preview=null;
  panel=element('section','city-save-recovery');panel.className='city-save-recovery';
  panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','city-recovery-title');
  const title=element('h2','city-recovery-title','Восстановление сохранения');
  const intro=element('p',null,message||'Запись приостановлена. Можно скачать доступные данные или восстановить игру из резервной копии.');
  status=element('p','city-recovery-status','Сначала скачайте данные для восстановления. Это действие ничего не меняет в сохранении.');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const actions=element('div');actions.className='city-recovery-actions';
  const exportButton=button('city-recovery-export','Скачать данные для восстановления',download);
  const input=element('input','city-recovery-file');input.type='file';input.accept='.json,application/json';input.hidden=true;
  input.setAttribute('aria-label','Выбрать резервную копию игры');input.addEventListener('change',chooseFile);
  const importButton=button('city-recovery-import','Выбрать резервную копию…',()=>{input.value='';input.click();});
  const retry=button('startup-retry','Повторить загрузку',()=>win.location.reload());
  actions.append(exportButton,importButton,retry,input);
  const previewBox=element('section','city-recovery-preview');previewBox.className='city-recovery-preview';previewBox.hidden=true;
  const fileLabel=element('p',null,'Файл: '),filename=element('strong','city-recovery-filename');fileLabel.append(filename);
  const currentLabel=element('strong',null,'Сейчас на устройстве');
  const current=element('p','city-recovery-current');
  const incomingLabel=element('strong',null,'Выбранная копия');
  const incoming=element('p','city-recovery-incoming');
  const warning=element('p',null,'Прогресс на этом устройстве будет заменён выбранной копией. Ранее скачанные данные сохранят возможность дальнейшего восстановления.');
  const ackLabel=element('label');ackLabel.className='city-recovery-ack';
  const ack=element('input','city-recovery-confirm-copy');ack.type='checkbox';
  ack.addEventListener('change',refreshControls);
  ackLabel.append(ack,element('span',null,'Я сохранил скачанную копию данных и хочу заменить прогресс на этом устройстве.'));
  const applyButton=button('city-recovery-apply','Заменить сохранение',apply);
  const cancel=button('city-recovery-cancel','Отменить выбор',()=>{clearPreview();say('Замена отменена. Данные на устройстве не менялись.');});
  const confirmActions=element('div');confirmActions.className='city-recovery-actions';confirmActions.append(cancel,applyButton);
  previewBox.append(fileLabel,currentLabel,current,incomingLabel,incoming,warning,ackLabel,confirmActions);
  panel.append(title,intro,status,actions,previewBox);
  controls={export:exportButton,import:importButton,input,retry,preview:previewBox,filename,current,incoming,ack,apply:applyButton,cancel};
  // The reason is a bounded diagnostic code, never raw save contents.
  if(reason){const detail=element('small',null,'Код: '+String(reason).slice(0,120));detail.className='city-recovery-code';panel.append(detail);}
  refreshControls();return panel;
 }
 function mount(host,options={}){
  if(opened)return panel;opened=true;onOpen?.();host.replaceChildren(build(options));host.hidden=false;
  host.classList.add('city-recovery-host');return panel;
 }
 function open(options={}){
  if(opened)return;
  opened=true;onOpen?.();
  dialog=element('dialog');dialog.className='city-recovery-dialog';
  dialog.setAttribute('aria-label','Восстановление сохранения');dialog.append(build(options));
  const close=button('city-recovery-close','Закрыть',()=>dialog.close());
  close.className='city-recovery-close';dialog.append(close);
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  dialog.addEventListener('close',()=>{clearPreview();receipt=null;opened=false;onClose?.();dialog.remove();dialog=null;panel=null;controls=null;status=null;});
  document.body.append(dialog);dialog.showModal();controls.export.focus({preventScroll:true});
 }
 return Object.freeze({mount,open,download,get isOpen(){return opened;}});
}
