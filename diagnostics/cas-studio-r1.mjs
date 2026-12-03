import * as localPC from 'playcanvas';
import {makeDressingRoom} from './cas-studio-room.mjs';
import {migrateLegacy,restoreRecipe,project,proposeSelection} from '../src/appearance-recipe.mjs';
import {qualifiedRuntimeAppearance,CAS_RUNTIME_HAIR,CAS_RUNTIME_OUTFITS} from '../src/cas-runtime-catalog.mjs';
import {newHousehold,getActor} from '../src/household.js';
import {createProfile,listTraits,traitsConflict,PREFERENCE_CATALOG} from '../src/trait-catalog.js';
import {ASPIRATIONS} from '../src/life-aspirations.js';
import {A5_MOTION_CLIPS} from '../src/a5-world-motion-policy.mjs';
import {a5MixamoStandingReceipt} from '../src/a5-mixamo-standing.mjs';
const $=id=>document.getElementById(id),copy=x=>JSON.parse(JSON.stringify(x));
const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
const modelLabels={short02:'Короткая',afro01:'Афро',ponytail01:'Хвост',female_casualsuit02:'Повседневный',female_sportsuit01:'Спортивный',male_casualsuit02:'Повседневный',male_worksuit01:'Рабочий'};
const skin=[['original','Исходный','#c99677'],['fair','Очень светлый','#f1d3bd'],['light','Светлый','#e8b99d'],['medium','Средний','#bd8967'],['tan','Смуглый','#966548'],['deep','Тёмный','#634332']];
const hairColors=[['original','Исходный','#715c49'],['black','Чёрный','#292525'],['brown','Каштановый','#664231'],['blond','Светлый','#c8ae77'],['copper','Рыжий','#ae6842'],['grey','Седой','#aca9a3']];
const eyes=[['brown','Карий','#79553d'],['hazel','Ореховый','#9b8052'],['green','Зелёный','#6d8260'],['blue','Голубой','#7b9dab'],['grey','Серый','#939b9b']];
const chapters=['Основа','Внешность','Характер','Обзор'],cats=['Лицо','Тело','Волосы','Одежда','Аксессуары'];
const choice=(r,slot,model,color='original')=>proposeSelection(r,slot,model===null?null:{model,color},{mode:'lab'});
function initial(sex){
 const hair=sex==='female'?'ponytail01':'short02',outfitId=sex==='female'?'female_sportsuit01':'male_casualsuit02';
 let r=migrateLegacy({sex,axes:sex==='female'?[.5,-.4,.35]:[0,0,0],outfitId});
 r=choice(r,'hair',hair);r=choice(r,'brows',hair==='short02'?'eyebrow001':'eyebrow005');r=choice(r,'lashes',hair==='short02'?'eyelashes01':'eyelashes02');
 r=choice(r,'skin','reference_skin');r=choice(r,'iris','reference_iris',sex==='female'?'blue':'green');for(const s of ['headwear','beard','moustache','stubble'])r=choice(r,s,null);
 return r;
}
const params=new URL(location.href).searchParams;
const host=params.get('studio-hosted')==='1'&&parent!==window?parent.__CASStudioHostBridge:null;
const shared=host?.mode==='B',pc=shared?host.pc:localPC;
const assetEvents=shared?parent:window;
const sexParam=params.get('sex');
// Diagnostic comparator retains the exact R2.5 rendering policy. Both modes
// use the same verified immutable asset/IndexedDB cache and actual recipes.
const optimizedLoad=params.get('cas-load')!=='baseline';
let loadReceipt=null,noOpSelections=0;
function beginLoadReceipt(){
 loadReceipt={policy:optimizedLoad?'optimized':'baseline',startMs:loadStart,pendingFrames:0,firstRenderedMs:null,network:new Set(),cached:new Set(),otherSex:new Set()};
}
function onAssetProgress(e){
 const d=e.detail;if(!loadReceipt||!d?.key)return;
 const key=String(d.key);
 if(d.source==='network')loadReceipt.network.add(key);
 if(d.source==='cache'&&d.state==='cached')loadReceipt.cached.add(key);
 const sex=key.match(/(?:^|\/)(female|male)(?=[_-])/i)?.[1];
 if(sex&&sex!==requested?.base?.sex)loadReceipt.otherSex.add(key);
}
assetEvents.addEventListener('cas-world-asset-progress',onAssetProgress);
function loadingEvidence(){
 if(!loadReceipt)return null;
 return {policy:loadReceipt.policy,readyMs,pendingFrames:loadReceipt.pendingFrames,firstRenderedMs:loadReceipt.firstRenderedMs,network:[...loadReceipt.network],cached:[...loadReceipt.cached],otherSex:[...loadReceipt.otherSex],noOpSelections};
}
let draft={firstName:'',lastName:'',appearance:initial(sexParam==='male'?'male':'female'),traits:['temperament.calm','habits.neat'],likes:[],dislikes:[],aspiration:'career'};
let chapter=1,category=3,history=[],busy=true,closed=false,failed=false,revision=0,avatar=null,app=null,world=null,camera=null,backdrop=null,lastBounds=null,loadStart=0,readyMs=null,requested=null;
let yaw=15,zoom=1,focus='body',frameTimes=[],readyFrame=0,viewRevision=0,renderedView=null,renderedFrames=0;
let studioRoom=null,studioSet=null,lastCanvasSize=null,resizePending=true,studioLights=[];
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const setStatus=t=>{$('status').textContent=t};
function makeScene(){
 const canvas=$('portrait');
 if(shared){
  app=host.app;
  document.documentElement.classList.add('shared-game-renderer');
  host.fit($('stage').getBoundingClientRect());
 }else{
  app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:true,alpha:false,preserveDrawingBuffer:false}});
  app.graphicsDevice.maxPixelRatio=Math.min(devicePixelRatio||1,1.5);
  app.setCanvasFillMode(pc.FILLMODE_NONE);canvas.style.removeProperty('width');canvas.style.removeProperty('height');app.setCanvasResolution(pc.RESOLUTION_AUTO);
 }
 app.scene.ambientLight=new pc.Color(.40,.41,.39);
 camera=new pc.Entity('Studio camera');camera.addComponent('camera',{clearColor:new pc.Color(.82,.85,.82),fov:36,nearClip:.03,farClip:25});app.root.addChild(camera);
 const stage=new pc.Entity('Studio set');studioSet=stage;app.root.addChild(stage);
 backdrop=new pc.Entity('Portrait backdrop');stage.addChild(backdrop);
 // Texture.setSource uses realm-local instanceof checks. In shared mode
 // create the identical room in the device owner's window.
 studioRoom=shared?host.makeRoom(stage,backdrop):makeDressingRoom(pc,app,stage,backdrop);
 function light(name,color,intensity,euler,shadow=false){const e=new pc.Entity(name);e.addComponent('light',{type:'directional',color:new pc.Color(...color),intensity,castShadows:shadow,shadowType:pc.SHADOW_PCF5_32F,shadowResolution:1024,shadowDistance:8,shadowBias:.035,normalOffsetBias:.018});e.setEulerAngles(...euler);app.root.addChild(e);studioLights.push(e)}
 // Directional lights emit along local -Y; 0 degrees is vertical.
 light('Soft overhead daylight',[1,.97,.93],1.12,[32,-35,0],true);light('Broad neutral fill',[.95,.98,1],.54,[65,46,0]);light('Gentle rim',[1,.98,.93],.44,[55,155,0]);
 app.on('postrender',recordStudioRender);
}
function recordStudioRender(){
 renderedFrames++;
 if(loadReceipt){
  if(busy)loadReceipt.pendingFrames++;
  else if(lastBounds&&loadReceipt.firstRenderedMs===null)loadReceipt.firstRenderedMs=Math.round(performance.now()-loadReceipt.startMs);
 }
 if(camera&&lastBounds)renderedView=cameraReceipt();
}
function modelBounds(node=avatar){
 if(!node)return null;
 let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],count=0;
 for(const render of [...node.findComponents('render'),...node.findComponents('model')])for(const mi of render.meshInstances||[]){
  if(!mi.skinInstance)continue;const a=mi.aabb,lo=a.getMin(),hi=a.getMax();
  if(![lo.x,lo.y,lo.z,hi.x,hi.y,hi.z].every(Number.isFinite))continue;
  for(let k=0;k<3;k++){const v=[lo.x,lo.y,lo.z][k],w=[hi.x,hi.y,hi.z][k];min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],w)}count++;
 }
 const h=max[1]-min[1];return count&&h>.8&&h<3?{min,max,h,count}:null;
}
function boxCorners(b){const out=[];for(const x of [b.min[0],b.max[0]])for(const y of [b.min[1],b.max[1]])for(const z of [b.min[2],b.max[2]])out.push([x,y,z]);return out}
function faceTarget(b){const head=id&&world?.headPosition?.(id),p=head?.position;return p&&[p.x,p.y,p.z].every(Number.isFinite)?[p.x,p.y+.045,p.z]:[(b.min[0]+b.max[0])/2,b.min[1]+b.h*.85,(b.min[2]+b.max[2])/2]}
function frameCamera(){
 if(!camera)return;
 const b=lastBounds||{min:[-.4,0,-.2],max:[.4,1.8,.2],h:1.8};const h=b.h;
 const aspect=Math.max(.35,$('stage').clientWidth/Math.max(1,$('stage').clientHeight)),a=yaw*Math.PI/180,s=Math.sin(a),c=Math.cos(a),tan=Math.tan(camera.camera.fov*Math.PI/360);
 let target=[(b.min[0]+b.max[0])/2,b.min[1]+h*.51,(b.min[2]+b.max[2])/2],distance;
 if(focus==='face'){
  target=faceTarget(b);distance=Math.max(h*.18/tan,h*.14/(tan*aspect))+.16;
 }else{
  distance=Math.max(...boxCorners(b).map(([x,y,z])=>{const dx=x-target[0],dy=y-target[1],dz=z-target[2];return s*dx+c*dz+Math.max(Math.abs(dy)/(tan*.91),Math.abs(c*dx-s*dz)/(tan*aspect*.91))}))+.025;
 }
 distance/=zoom;camera.setPosition(target[0]+s*distance,target[1],target[2]+c*distance);camera.lookAt(...target);
 backdrop?.setEulerAngles(0,yaw,0);
 viewRevision++;
 if(optimizedLoad&&busy&&app)app.renderNextFrame=true;
 $('zoom').setAttribute('aria-pressed',String(focus==='face'));
 $('front').setAttribute('aria-pressed',String(Math.abs(((yaw%360)+360)%360)<1));$('back').setAttribute('aria-pressed',String(Math.abs(((yaw%360)+360)%360-180)<1));
}
function cameraReceipt(){
 const w=$('stage').clientWidth,h=$('stage').clientHeight,vec=p=>[p.x,p.y,p.z];
 const pts=boxCorners(lastBounds).map(v=>vec(camera.camera.worldToScreen(new pc.Vec3(...v),undefined,w,h)));
 const head=vec(camera.camera.worldToScreen(new pc.Vec3(...faceTarget(lastBounds)),undefined,w,h));
 const gl=app.graphicsDevice.gl,cv=$('portrait');
 return {revision:viewRevision,frame:renderedFrames,focus,yaw,position:vec(camera.getPosition()),head,viewport:[w,h],canvas:[cv.clientWidth,cv.clientHeight],buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],contextLost:gl.isContextLost(),box:[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))]};
}
function updateSize(){resizePending=true;}
function syncCanvasSize(){
 if(closed||!app)return;
 const canvas=$('portrait'),w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const size=w+'x'+h;
 if(size!==lastCanvasSize||shared&&resizePending){if(shared)host.fit($('stage').getBoundingClientRect());app.updateCanvasSize();lastCanvasSize=size;frameCamera();}
 else if(resizePending){frameCamera();}
 resizePending=false;
}
const fixture=newHousehold('2026-11-21'),actor=getActor(fixture,'alex');
const pose={x:0,y:0,z:0,yaw:0};
let id=null,resize=null,fallbackSlots=[],contactBones=null,pending=null,retryRequest=null,holdNext=false,failNext=false,swaps=0,rollbacks=0,cancelledLoads=0;
let reaction=null,lastReaction=null,reactionsStarted=0,reactionsCompleted=0,lastAuto=-Infinity,bootPromise=null,closePromise=null;
// Presentation selects existing authored clips. The native world runtime
// owns AnimComponent playback, the 0.2 s transition and all bone transforms.
function startReaction(clip,source){
 if(closed||busy||failed||!avatar||reaction||reduced||document.hidden||params.get('catalog-capture')==='1')return false;
 if(!['Mixamo_Idle_2','Mixamo_Waving'].includes(clip))return false;
 const receipt=a5MixamoStandingReceipt(draft.appearance.base.sex,clip);
 if(!receipt||receipt.frames<2)return false;
 reaction={clip,source,duration:(receipt.frames-1)/30,frames:receipt.frames,sha256:receipt.sha256};
 reactionsStarted++;
 if(source==='outfit')lastAuto=performance.now();
 return true;
}
function stopReaction(reason){
 if(!reaction)return;
 const trace=world?.locomotionTrace?.(id);
 lastReaction={...reaction,reason,nativeTime:trace?.mode===reaction.clip?trace.time:null};
 if(reason==='completed')reactionsCompleted++;
 reaction=null;
}
function advanceReaction(){
 if(!reaction)return;
 const t=world?.locomotionTrace?.(id);
 if(t?.mode===reaction.clip&&Number.isFinite(t.time)&&t.time>=reaction.duration-.015)stopReaction('completed');
}
function motionEvidence(){return {active:reaction?copy(reaction):null,last:lastReaction?copy(lastReaction):null,started:reactionsStarted,completed:reactionsCompleted,reduced,trace:id?world?.locomotionTrace?.(id)??null:null}}
function onVisibility(){if(document.hidden)stopReaction('hidden')}
document.addEventListener('visibilitychange',onVisibility);
function updateContactShadows(){
 if(!studioRoom||!avatar)return;
 if(!contactBones){const found=new Map();for(const c of [...avatar.findComponents('render'),...avatar.findComponents('model')])for(const mi of c.meshInstances||[])for(const b of mi.skinInstance?.bones||[])if(b)found.set(b.name,b);contactBones=['foot.L','foot.R'].map(n=>found.get(n));if(contactBones.some(b=>!b)){contactBones=null;return}}
 studioRoom.placeContacts(contactBones.map(b=>b.getPosition()));
}
// The production world host supplies three fallback children before update().
// Studio has no stand-in geometry: empty entities preserve the host contract.
function mountFallbackSlots(node){return ['body','head','legs'].map(name=>{const e=new pc.Entity('Studio fallback slot '+name);node.addChild(e);return e;});}
function fallbackState(){return fallbackSlots.map(n=>({name:n.name,enabled:n.enabled,render:!!(n.render||n.model)}))}
// One active rig and at most one staging rig. Never render the staging node
// until its native row is ready. Draft/history are committed only after swap.
function dropRig(rig){if(!rig)return;world?.remove(rig.id);rig.node.destroy()}
function disposeAvatar(){
 if(pending){dropRig(pending);pending=null}
 if(avatar)dropRig({id,node:avatar});
 avatar=null;id=null;lastBounds=null;fallbackSlots=[];renderedView=null;contactBones=null;studioRoom?.placeContacts([]);
}
function applyRecipe(recipe,action='initial',snapshot=null){
 if(!world||closed||pending)return false;
 try{recipe=restoreRecipe(recipe);if(!qualifiedRuntimeAppearance(recipe)||project(recipe,{mode:'lab'}).issues.length)throw Error('Недоступная комбинация')}catch(e){setStatus(e.message);return false}
 stopReaction('edit');
 const node=new pc.Entity('studio-'+(++revision)),slots=mountFallbackSlots(node);
 app.root.addChild(node);node.setPosition(0,0,0);
 // A disabled staging hierarchy cannot draw or cast shadows. The native
 // status/rig count, not wrapper.enabled (hierarchy-dependent), signal build.
 node.enabled=false;
 pending={id:node.name,node,slots,recipe,action,snapshot,held:holdNext,injectFailure:failNext,nativeReadyAt:0};
 holdNext=false;failNext=false;retryRequest=null;requested=recipe;
 busy=true;failed=false;readyMs=null;loadStart=performance.now();beginLoadReceipt();
 if(optimizedLoad){app.autoRender=false;app.renderNextFrame=true;}
 $('retry').hidden=true;setStatus(avatar?'Примеряем новый образ…':'Готовим персонажа…');render();return true;
}
function updateRig(rig,dt,paused=false){
 world.update(rig.id,rig.node,pose,actor,rig.recipe,paused||document.hidden||reduced,Math.min(.1,dt),null,{clip:A5_MOTION_CLIPS.idle,...(rig.id===id&&!pending&&reaction?{gesture:reaction.clip}:{})},null);
}
function rejectPending(reason){
 const p=pending;if(!p)return;
 pending=null;dropRig(p);rollbacks++;
 retryRequest={recipe:p.recipe,action:p.action,snapshot:p.snapshot};
 requested=avatar?draft.appearance:p.recipe;
 busy=false;failed=!avatar;
 if(optimizedLoad){app.autoRender=true;app.renderNextFrame=true;}
 setStatus('Не удалось примерить образ. '+String(reason).slice(0,100));$('retry').hidden=false;render();
}
function cancelPending(){
 // Remove the native row immediately; its existing stale-row guards discard
 // a late candidate. The verified active rig/draft/history never change.
 if(closed||!pending||!avatar)return false;
 const p=pending;pending=null;dropRig(p);cancelledLoads++;
 retryRequest=null;requested=copy(draft.appearance);busy=false;failed=false;
 if(optimizedLoad){app.autoRender=true;app.renderNextFrame=true;}
 setStatus('');$('retry').hidden=true;render();return true;
}
function finishPending(p,bounds){
 const old=avatar?{id,node:avatar}:null;
 if(old)dropRig(old);
 id=p.id;avatar=p.node;fallbackSlots=p.slots;lastBounds=bounds;contactBones=null;renderedView=null;
 if(p.action==='undo'){history.pop();draft=copy(p.snapshot)}
 else{if(p.action==='change'){history.push(copy(p.snapshot));if(history.length>30)history.shift()}draft.appearance=copy(p.recipe)}
 requested=copy(p.recipe);pending=null;retryRequest=null;busy=false;failed=false;readyFrame=0;frameTimes=[];
 if(old)swaps++;
 readyMs=Math.round(performance.now()-loadStart);updateContactShadows();frameCamera();
 if(optimizedLoad){app.autoRender=true;app.renderNextFrame=true;}
 setStatus('');$('retry').hidden=true;
 if(old&&p.action==='change'&&p.snapshot?.appearance?.base.sex===p.recipe.base.sex&&p.snapshot.appearance.base.outfitId!==p.recipe.base.outfitId&&focus==='body'&&performance.now()-lastAuto>=8000)startReaction('Mixamo_Idle_2','outfit');
 render();
}
function frame(dt){
 if(closed||!world||(!avatar&&!pending))return;
 syncCanvasSize();advanceReaction();
 if(avatar)updateRig({id,node:avatar,recipe:draft.appearance},dt,!!pending);
 if(pending){
  const p=pending;
  updateRig(p,dt,true);
  let row=world.stats().find(r=>r.id===p.id);
  const built=row?.status==='ready'&&row.bones===104;
  if(built&&!p.nativeReadyAt)p.nativeReadyAt=performance.now();
  if(p.injectFailure&&built&&!p.held){rejectPending('Проверка восстановления');return}
  if(built&&!p.held){
   // Enable only inside this update. No render is allowed between validation
   // and either commit or disabling the candidate again.
   p.node.enabled=true;updateRig(p,0,true);row=world.stats().find(r=>r.id===p.id);
   const valid=row?.status==='ready'&&row.bones===104&&row.visible&&!row.fallback&&p.slots.every(n=>!n.enabled&&!n.render&&!n.model);
   const bounds=valid?modelBounds(p.node):null;
   if(bounds){finishPending(p,bounds);return}
   p.node.enabled=false;
  }
  if(row?.status==='error'||row?.status==='failed'||row?.error||performance.now()-loadStart>150000||p.nativeReadyAt&&!p.held&&performance.now()-p.nativeReadyAt>5000){
   rejectPending(row?.error||'Проверьте загрузку');return;
  }
  return;
 }
 if(avatar){
  const row=world.stats().find(r=>r.id===id);
  if(row?.status==='ready'&&row.bones===104&&row.visible&&!row.fallback){
   updateContactShadows();
   if(readyFrame++<5||!lastBounds){const bounds=modelBounds();if(bounds){lastBounds=bounds;frameCamera()}}
   if(frameTimes.length<240)frameTimes.push(dt*1000);
  }
 }
}
function remember(){history.push(copy(draft));if(history.length>30)history.shift()}
function changeRecipe(recipe){
 if(busy||failed||closed)return;
 if(optimizedLoad){try{if(JSON.stringify(restoreRecipe(recipe))===JSON.stringify(draft.appearance)){noOpSelections++;return}}catch{}}
 applyRecipe(recipe,'change',copy(draft));
}
function editSlot(slot,model,color='original'){try{changeRecipe(choice(draft.appearance,slot,model,color))}catch(e){setStatus(e.message)}}
function changeHair(h){let r=copy(draft.appearance);r.slots.hair={model:h,color:r.slots.hair.color};r.slots.brows={model:h==='short02'?'eyebrow001':'eyebrow005',color:r.slots.brows.color};r.slots.lashes={model:h==='short02'?'eyelashes01':'eyelashes02',color:'original'};changeRecipe(r)}
function btn(label,fn,cls='choice',active=false){const b=make('button',label,cls);b.type='button';b.setAttribute('aria-pressed',String(active));b.addEventListener('click',fn);return b}
function group(label,entries,value,fn,disabled=busy||failed,kind=null){
 const g=make('div');g.append(make('p',label,'field-label'));const list=make('div',null,kind?'choices visual-choices':'choices');
 for(const [v,t,c] of entries){
  const b=btn(t,()=>fn(v),c?'choice swatch':kind?'choice visual-choice':'choice',v===value);
  b.dataset.value=v;b.disabled=disabled;
  if(c){const dot=make('i');dot.style.background=c;b.prepend(dot)}
  if(kind&&params.get('catalog-capture')!=='1'){
   const key=draft.appearance.base.sex+'-'+kind+'-'+v;
   const img=make('img',null,'catalog-preview');img.alt='';img.loading='lazy';img.decoding='async';img.width=56;img.height=64;
   img.dataset.preview=key;img.src='./a5-preview/studio-thumbnails/'+key+'.webp';b.prepend(img);
  }
  list.append(b)
 }g.append(list);$('options').append(g)
}
function note(text){$('options').append(make('p',text,'note'))}
function input(label,key){const l=make('label',label);const e=make('input');e.type='text';e.maxLength=40;e.value=draft[key];e.autocomplete='off';e.disabled=busy;e.id=key;e.addEventListener('change',()=>{remember();draft[key]=e.value.trim();updateName();renderFooter()});l.append(e);$('options').append(l)}
function updateName(){$('model-name').textContent=[draft.firstName,draft.lastName].filter(Boolean).join(' ')||'Новый житель'}
const cancelPreview=make('button','Отменить примерку');cancelPreview.id='cancel-preview';cancelPreview.type='button';cancelPreview.hidden=true;$('stage').append(cancelPreview);cancelPreview.addEventListener('click',cancelPending);
function renderFooter(){cancelPreview.hidden=closed||!pending||!avatar;$('next').textContent=chapter===3?'Готово': 'Далее';$('next').disabled=busy||failed||closed||(chapter===0&&!validName())||(chapter===3&&(!validName()||!validTraits()));$('undo').disabled=busy||failed||!history.length||closed}
function validName(){return Boolean(draft.firstName)&&[draft.firstName,draft.lastName].every(v=>v.length<=40&&!/[\u0000-\u001f\u007f<>]/.test(v))}
function validTraits(){try{createProfile(draft.traits,{likes:draft.likes,dislikes:draft.dislikes});return Boolean(ASPIRATIONS[draft.aspiration])}catch{return false}}
function render(){
 updateName();const nav=$('chapters');nav.replaceChildren();chapters.forEach((v,i)=>{const b=btn(v,()=>{stopReaction('navigation');chapter=i;focus=i===1&&[0,2].includes(category)?'face':'body';zoom=1;frameCamera();render()},'',i===chapter);b.setAttribute('aria-selected',String(i===chapter));b.disabled=busy;nav.append(b)});
 $('section-number').textContent=String(chapter+1).padStart(2,'0')+' / 04';$('section-title').textContent=chapters[chapter];const categories=$('categories');categories.replaceChildren();const options=$('options');options.replaceChildren();const r=draft.appearance,s=r.slots,sex=r.base.sex;
 if(chapter===0){input('Имя','firstName');input('Фамилия (необязательно)','lastName');group('Основа персонажа',[['female','Женщина'],['male','Мужчина']],sex,v=>changeRecipe(initial(v)));note('Взрослый персонаж.');}
 if(chapter===1){
  cats.forEach((v,i)=>{const b=btn(v,()=>{stopReaction('inspection');category=i;focus=[0,2].includes(i)?'face':'body';zoom=1;frameCamera();render()},'',i===category);b.setAttribute('aria-selected',String(i===category));b.disabled=busy;categories.append(b)});
  $('section-title').textContent=cats[category];
  if(category===0){group('Тон кожи',skin,s.skin.color,v=>editSlot('skin','reference_skin',v));group('Цвет глаз',eyes,s.iris.color,v=>editSlot('iris','reference_iris',v))}
  if(category===1){const presets=sex==='female'?[['base','Исходная'],['neutral','Нейтральная']]:[['base','Исходная'],['wide','Другие пропорции']];group('Пропорции тела',presets,JSON.stringify(r.base.axes)===JSON.stringify(sex==='female'?[.5,-.4,.35]:[0,0,0])?'base':sex==='female'?'neutral':'wide',v=>{const a=copy(r);a.base.axes=v==='base'?(sex==='female'?[.5,-.4,.35]:[0,0,0]):v==='neutral'?[0,0,0]:[-1,1,0];changeRecipe(a)});note('Проверенные варианты настоящей геометрии, не декоративные ползунки.')}
  if(category===2){group('Причёска',CAS_RUNTIME_HAIR[sex].map(v=>[v,modelLabels[v]]),s.hair.model,changeHair,busy||failed,'hair');group('Цвет волос',hairColors,s.hair.color,v=>editSlot('hair',s.hair.model,v));group('Цвет бровей',hairColors,s.brows.color,v=>editSlot('brows',s.brows.model,v))}
  if(category===3){group('Комплект одежды',CAS_RUNTIME_OUTFITS[sex].map(v=>[v,modelLabels[v]]),r.base.outfitId,v=>{const a=copy(r);a.base.outfitId=v;changeRecipe(a)},busy||failed,'outfit');note('Выберите образ — он сразу появится на персонаже.')}
  if(category===4){group('Головной убор',[['none','Без убора'],['original','Клош'],['blue','Синий'],['red','Красный']],s.headwear?.color||'none',v=>editSlot('headwear',v==='none'?null:'cloche',v));if(sex==='male')group('Борода',[['none','Без бороды'],['viking','Викинг'],['faun','Фавн']],s.beard?.model||'none',v=>editSlot('beard',v==='none'?null:v));note('Только доступные варианты текущего каталога.')}
 }
 if(chapter===2){const g=make('div');g.append(make('p','Черты характера · '+draft.traits.length+'/3','field-label'));const list=make('div',null,'choices');for(const t of listTraits()){const selected=draft.traits.includes(t.id);const b=btn(t.label,()=>{remember();draft.traits=selected?draft.traits.filter(x=>x!==t.id):[...draft.traits,t.id];render()},'choice',selected);b.disabled=busy||!selected&&(draft.traits.length>=3||draft.traits.some(x=>traitsConflict(x,t.id)));list.append(b)}g.append(list);options.append(g);
 const pref=make('div');pref.append(make('p','Предпочтения','field-label'));for(const [key,value] of Object.entries(PREFERENCE_CATALOG)){const l=make('label',typeof value==='string'?value:value.label||value.title||key);const e=make('select');for(const [v,t] of [['neutral','Безразлично'],['likes','Нравится'],['dislikes','Не нравится']]){const o=make('option',t);o.value=v;e.append(o)}e.disabled=busy;e.value=draft.likes.includes(key)?'likes':draft.dislikes.includes(key)?'dislikes':'neutral';e.addEventListener('change',()=>{remember();draft.likes=draft.likes.filter(x=>x!==key);draft.dislikes=draft.dislikes.filter(x=>x!==key);if(e.value!=='neutral')draft[e.value].push(key);renderFooter()});l.append(e);pref.append(l)}options.append(pref);group('Жизненная цель',Object.entries(ASPIRATIONS).map(([v,d])=>[v,d.title]),draft.aspiration,v=>{remember();draft.aspiration=v;render()},busy)
 }
 if(chapter===3){const p=make('div',null,'review');p.append(make('strong',[draft.firstName,draft.lastName].filter(Boolean).join(' ')||'Имя ещё не задано'),make('p',(sex==='female'?'Женщина':'Мужчина')+' · '+modelLabels[r.base.outfitId]),make('p',draft.traits.map(x=>listTraits().find(t=>t.id===x)?.label||x).join(', ')),make('p',ASPIRATIONS[draft.aspiration]?.title||'Цель не выбрана'));options.append(p);const gesture=btn('Помахать',()=>startReaction('Mixamo_Waving','review'));gesture.id='studio-wave';gesture.disabled=busy||failed||closed||reduced;gesture.setAttribute('aria-label','Помахать');options.append(gesture);note('Это интерактивный прототип. Он не создаёт жителя и не изменяет сохранение.');if(!validName())options.append(btn('Указать имя',()=>{chapter=0;render()}));if(!validTraits())options.append(btn('Проверить характер',()=>{chapter=2;render()}))}
 renderFooter();
}
$('next').addEventListener('click',()=>{if(chapter===3){setStatus('');$('hint').textContent='Образ готов · сохранение не изменено';return}stopReaction('navigation');chapter++;focus=chapter===1&&[0,2].includes(category)?'face':'body';zoom=1;frameCamera();render()});
$('undo').addEventListener('click',()=>{
 if(busy||!history.length)return;
 stopReaction('undo');const old=history[history.length-1];
 if(JSON.stringify(draft.appearance)!==JSON.stringify(old.appearance)){applyRecipe(old.appearance,'undo',copy(old));return}
 history.pop();draft=copy(old);render();
});
$('collapse').addEventListener('click',()=>{const open=$('studio').dataset.collapsed!=='true';$('studio').dataset.collapsed=String(open);$('collapse').setAttribute('aria-label',open?'Развернуть настройки':'Свернуть настройки');$('collapse').textContent=open?'⌃':'⌄';requestAnimationFrame(updateSize)});
for(const [key,angle] of [['front',0],['back',180]])$(key).addEventListener('click',()=>{stopReaction('inspection');yaw=angle;frameCamera()});
$('zoom').addEventListener('click',()=>{stopReaction('inspection');focus=focus==='face'?'body':'face';zoom=1;frameCamera()});
$('retry').addEventListener('click',()=>{const r=retryRequest;if(r)applyRecipe(r.recipe,r.action,r.snapshot);else applyRecipe(draft.appearance)});
$('close').addEventListener('click',()=>{if(!closed)$('confirm').showModal()});
$('stay').addEventListener('click',()=>$('confirm').close());
function dispose(){
 if(closePromise)return closePromise;
 if(closed)return Promise.resolve({rows:0,bones:0});
 stopReaction('close');closed=true;assetEvents.removeEventListener('cas-world-asset-progress',onAssetProgress);
 document.removeEventListener('visibilitychange',onVisibility);resize?.disconnect();disposeAvatar();
 if(app){app.autoRender=false;app.renderNextFrame=false}
 setStatus('Закрываем мастерскую…');renderFooter();
 closePromise=(async()=>{
  // The actual native build queue may still own async decode/create work.
  // Stop publication immediately, keep the GPU device alive until it drains.
  if(bootPromise){try{await bootPromise}catch{}}
  if(world)await world.whenIdle();
  const receipt={rows:world?.stats().length??0,bones:world?.distinctBones()??0};
  app?.off('update',frame);app?.off('postrender',recordStudioRender);
  studioSet?.destroy();studioSet=null;backdrop=null;
  studioRoom?.release();studioRoom=null;
  if(shared){for(const light of studioLights)light.destroy();camera?.destroy();host.finish(receipt);}
  else{app?.destroy();host?.finish(receipt);}
  studioLights=[];app=null;camera=null;
  setStatus('Мастерская закрыта');renderFooter();return receipt;
 })();
 return closePromise;
}
$('leave').addEventListener('click',()=>{$('confirm').close();dispose()});
const touches=new Map();let pinch=0;
const canvas=$('portrait');canvas.addEventListener('pointerdown',e=>{stopReaction('inspection');canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===2){const [a,b]=touches.values();pinch=Math.hypot(a.x-b.x,a.y-b.y)}});
canvas.addEventListener('pointermove',e=>{const p=touches.get(e.pointerId);if(!p)return;if(touches.size===1){yaw+=(e.clientX-p.x)*.6;touches.set(e.pointerId,{x:e.clientX,y:e.clientY})}else{touches.set(e.pointerId,{x:e.clientX,y:e.clientY});const [a,b]=touches.values(),d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch>4)zoom=Math.max(.8,Math.min(1.45,zoom*d/pinch));pinch=d}frameCamera()});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{touches.delete(e.pointerId);pinch=0});
function jointSample(){const rows={};if(!avatar)return rows;for(const c of [...avatar.findComponents('render'),...avatar.findComponents('model')])for(const mi of c.meshInstances||[])for(const b of mi.skinInstance?.bones||[]){if(!b)continue;const q=b.getLocalRotation();rows[b.name]=[q.x,q.y,q.z,q.w]}return rows}
window.studioEvidence={state:()=>({ready:!busy&&!failed&&!closed&&!!id&&!!lastBounds,failed,busy,preview:{active:id,pending:pending?.id??null,staged:pending?{held:pending.held,ready:!!pending.nativeReadyAt,enabled:pending.node.enabled}:null,swaps,rollbacks,cancelledLoads,retry:!!retryRequest},motion:motionEvidence(),deviceAlive:!!app,hostMode:shared?'B':host?'A':'standalone',hostSlots:fallbackState(),id,rows:world?.stats()||[],bones:world?.distinctBones()||0,appearance:copy(draft.appearance),chapter,category,focus,yaw,readyMs,loading:loadingEvidence(),bounds:lastBounds,room:studioRoom?.receipt()??null,viewRevision,renderedView,frames:frameTimes.slice(),drawCalls:app?.stats?.drawCalls?.total??null,closed}),joints:jointSample,invalid:()=>applyRecipe({...draft.appearance,base:{...draft.appearance.base,outfitId:'invalid'}}),holdNext:(fail=false)=>{holdNext=true;failNext=fail},releaseCandidate:()=>{if(pending)pending.held=false},drain:()=>world.whenIdle(),dispose};
render();
try{makeScene();resize=new ResizeObserver(updateSize);resize.observe($('stage'));updateSize();bootPromise=shared?host.createRuntime():import('../a5-preview/world-g2-runtime-phase.mjs?mob=2e-mixamo-seat3').then(m=>m.createWorldRuntime(app));world=await bootPromise;if(typeof world.whenIdle!=='function')throw Error('Studio runtime queue drain unavailable');if(!closed){app.on('update',frame);if(optimizedLoad)app.autoRender=false;if(!shared)app.start();applyRecipe(draft.appearance)}}catch(e){if(!closed){console.error('STUDIO_INIT',e);failed=true;busy=false;setStatus('Студия не запустилась: '+String(e.message).slice(0,150));renderFooter()}}
addEventListener('pagehide',()=>dispose(),{once:true});
