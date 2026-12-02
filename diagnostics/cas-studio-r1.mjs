import * as pc from 'playcanvas';
import {createWorldRuntime} from '../a5-preview/world-g2-runtime-phase.mjs?mob=2e-mixamo-seat3';
import {migrateLegacy,restoreRecipe,project,proposeSelection} from '../src/appearance-recipe.mjs';
import {qualifiedRuntimeAppearance,CAS_RUNTIME_HAIR,CAS_RUNTIME_OUTFITS} from '../src/cas-runtime-catalog.mjs';
import {newHousehold,getActor} from '../src/household.js';
import {createProfile,listTraits,traitsConflict,PREFERENCE_CATALOG} from '../src/trait-catalog.js';
import {ASPIRATIONS} from '../src/life-aspirations.js';
import {A5_MOTION_CLIPS} from '../src/a5-world-motion-policy.mjs';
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
const sexParam=new URL(location.href).searchParams.get('sex');
let draft={firstName:'',lastName:'',appearance:initial(sexParam==='male'?'male':'female'),traits:['temperament.calm','habits.neat'],likes:[],dislikes:[],aspiration:'career'};
let chapter=1,category=3,history=[],busy=true,closed=false,failed=false,revision=0,avatar=null,app=null,world=null,camera=null,backdrop=null,lastBounds=null,loadStart=0,readyMs=null,requested=null;
let yaw=15,zoom=1,focus='body',frameTimes=[],readyFrame=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const setStatus=t=>{$('status').textContent=t};
const style=(name,rgb)=>{const m=new pc.StandardMaterial();m.name=name;m.diffuse=new pc.Color(...rgb);m.gloss=.25;m.metalness=0;m.update();return m};
function solid(name,parent,position,scale,material,type='box'){
 const e=new pc.Entity(name);e.addComponent('render',{type});e.render.material=material;e.setLocalPosition(...position);e.setLocalScale(...scale);parent.addChild(e);return e;
}
function makeScene(){
 const canvas=$('portrait');app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:true,alpha:false,preserveDrawingBuffer:false}});
 app.graphicsDevice.maxPixelRatio=Math.min(devicePixelRatio||1,1.5);
 app.setCanvasFillMode(pc.FILLMODE_NONE);app.setCanvasResolution(pc.RESOLUTION_AUTO);
 app.scene.ambientLight=new pc.Color(.48,.49,.45);
 camera=new pc.Entity('Studio camera');camera.addComponent('camera',{clearColor:new pc.Color(.85,.87,.82),fov:34,nearClip:.03,farClip:25});app.root.addChild(camera);
 const stage=new pc.Entity('Studio set');app.root.addChild(stage);
 const floor=style('Limestone',[.68,.67,.59]),wall=style('Warm plaster',[.83,.81,.72]),sage=style('Sage panel',[.38,.49,.40]),oak=style('Oak detail',[.66,.47,.29]);
 solid('Studio floor',stage,[0,-.045,0],[16,.09,16],floor);
 backdrop=new pc.Entity('Portrait backdrop');stage.addChild(backdrop);
 solid('Plaster cyclorama',backdrop,[0,2.1,-3.6],[12,4.2,.15],wall);
 solid('Sage side panel',backdrop,[-2.25,2.0,-3.44],[2.5,4,.10],sage);
 for(let i=0;i<5;i++)solid('Wood relief '+i,backdrop,[-1.25-i*.18,1.95,-3.35],[.045,3.8,.07],oak);
 function light(name,color,intensity,euler,shadow=false){const e=new pc.Entity(name);e.addComponent('light',{type:'directional',color:new pc.Color(...color),intensity,castShadows:shadow,shadowResolution:1024,shadowDistance:8,shadowBias:.15,normalOffsetBias:.035});e.setEulerAngles(...euler);app.root.addChild(e)}
 light('Broad key',[1,.94,.86],1.25,[48,-35,0],true);light('Fill',[.80,.88,1],.65,[25,55,0]);light('Rim',[1,.89,.76],.75,[35,155,0]);
}
function modelBounds(){
 if(!avatar)return null;
 let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],count=0;
 for(const render of [...avatar.findComponents('render'),...avatar.findComponents('model')])for(const mi of render.meshInstances||[]){
  if(!mi.skinInstance)continue;const a=mi.aabb,lo=a.getMin(),hi=a.getMax();
  if(![lo.x,lo.y,lo.z,hi.x,hi.y,hi.z].every(Number.isFinite))continue;
  for(let k=0;k<3;k++){const v=[lo.x,lo.y,lo.z][k],w=[hi.x,hi.y,hi.z][k];min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],w)}count++;
 }
 const h=max[1]-min[1];return count&&h>.8&&h<3?{min,max,h,count}:null;
}
function frameCamera(){
 if(!camera)return;
 const b=lastBounds||{min:[-.4,0,-.2],max:[.4,1.8,.2],h:1.8};const h=b.h,cx=(b.min[0]+b.max[0])/2,cz=(b.min[2]+b.max[2])/2;
 const aspect=Math.max(.35,$('stage').clientWidth/Math.max(1,$('stage').clientHeight));
 let cy=b.min[1]+h*.51,halfH=h*.5,halfW=Math.max(.4,(b.max[0]-b.min[0])*.5);
 if(focus==='face'){cy=b.min[1]+h*.85;halfH=h*.185;halfW=h*.16}
 if(focus==='upper'){cy=b.min[1]+h*.68;halfH=h*.32;halfW=h*.25}
 const fov=camera.camera.fov*Math.PI/360,depth=(b.max[2]-b.min[2])*.5;
 const distance=(Math.max(halfH/Math.tan(fov),halfW/(Math.tan(fov)*aspect))*1.13+Math.min(.4,depth))/zoom;
 const a=yaw*Math.PI/180;camera.setPosition(cx+Math.sin(a)*distance,cy+.06,cz+Math.cos(a)*distance);camera.lookAt(cx,cy,cz);
 backdrop?.setEulerAngles(0,yaw,0);
 $('zoom').setAttribute('aria-pressed',String(focus==='face'));
 $('front').setAttribute('aria-pressed',String(Math.abs(((yaw%360)+360)%360)<1));$('back').setAttribute('aria-pressed',String(Math.abs(((yaw%360)+360)%360-180)<1));
}
function updateSize(){if(closed||!app)return;const s=$('stage');app.resizeCanvas(Math.max(1,s.clientWidth),Math.max(1,s.clientHeight));frameCamera()}
const fixture=newHousehold('2026-11-21'),actor=getActor(fixture,'alex');
const pose={x:0,y:0,z:0,yaw:0};
let id=null,resize=null,fallbackSlots=[],nativeReadyAt=0;
// The production world host supplies three fallback children before update().
// Studio has no stand-in geometry: empty entities preserve the host contract.
function mountFallbackSlots(node){return ['body','head','legs'].map(name=>{const e=new pc.Entity('Studio fallback slot '+name);node.addChild(e);return e;});}
function fallbackState(){return fallbackSlots.map(n=>({name:n.name,enabled:n.enabled,render:!!(n.render||n.model)}))}
function disposeAvatar(){if(id&&world)world.remove(id);avatar?.destroy();avatar=null;id=null;lastBounds=null;fallbackSlots=[];nativeReadyAt=0}
function applyRecipe(recipe){
 if(!world||closed)return false;
 try{recipe=restoreRecipe(recipe);if(!qualifiedRuntimeAppearance(recipe)||project(recipe,{mode:'lab'}).issues.length)throw Error('Недоступная комбинация')}catch(e){setStatus(e.message);return false}
 // R1 deliberately removes the old rig before a new asynchronous build. No two rigs
 // are retained. The final editor will qualify an atomic old-to-new swap separately.
 disposeAvatar();id='studio-'+(++revision);requested=recipe;draft.appearance=copy(recipe);avatar=new pc.Entity(id);fallbackSlots=mountFallbackSlots(avatar);app.root.addChild(avatar);avatar.setPosition(0,0,0);busy=true;failed=false;readyMs=null;readyFrame=0;frameTimes=[];loadStart=performance.now();$('retry').hidden=true;setStatus('Готовим персонажа…');render();return true;
}
function frame(dt){
 if(closed||!world||!avatar)return;
 world.update(id,avatar,pose,actor,requested,document.hidden||reduced,Math.min(.1,dt),null,{clip:A5_MOTION_CLIPS.idle},null);
 const row=world.stats().find(r=>r.id===id);
 const nativeReady=row?.status==='ready'&&row.bones===104&&row.visible&&world.distinctBones()===104;
 if(nativeReady&&!nativeReadyAt)nativeReadyAt=performance.now();
 const slotsHidden=fallbackSlots.length===3&&fallbackSlots.every(n=>!n.enabled&&!n.render&&!n.model);
 if(nativeReady&&!row.fallback&&slotsHidden){
  if(readyFrame++<5||!lastBounds){const b=modelBounds();if(b){lastBounds=b;frameCamera()}}
  if(lastBounds&&busy){busy=false;failed=false;readyMs=Math.round(performance.now()-loadStart);setStatus('');render()}
  if(lastBounds&&frameTimes.length<240)frameTimes.push(dt*1000);
 }
 if(!failed&&(row?.status==='error'||row?.status==='failed'||row?.error||performance.now()-loadStart>150000&&busy||nativeReadyAt&&performance.now()-nativeReadyAt>5000&&busy)){
  const reason=row?.error||(nativeReady?'Несогласованный fallback или границы модели':'Проверьте загрузку');
  failed=true;busy=false;setStatus('Не удалось собрать модель. '+String(reason).slice(0,120));$('retry').hidden=false;console.warn('STUDIO_HOST_CONTRACT',JSON.stringify({reason,nativeReady,reportedFallback:row?.fallback,slots:fallbackState(),bounds:lastBounds,renderComponents:avatar.findComponents('render').length,modelComponents:avatar.findComponents('model').length}));render();
 }
}
function remember(){history.push(copy(draft));if(history.length>30)history.shift()}
function changeRecipe(recipe){if(busy||failed||closed)return;const old=copy(draft);if(applyRecipe(recipe)){history.push(old);if(history.length>30)history.shift();render()}}
function editSlot(slot,model,color='original'){try{changeRecipe(choice(draft.appearance,slot,model,color))}catch(e){setStatus(e.message)}}
function changeHair(h){let r=copy(draft.appearance);r.slots.hair={model:h,color:r.slots.hair.color};r.slots.brows={model:h==='short02'?'eyebrow001':'eyebrow005',color:r.slots.brows.color};r.slots.lashes={model:h==='short02'?'eyelashes01':'eyelashes02',color:'original'};changeRecipe(r)}
function btn(label,fn,cls='choice',active=false){const b=make('button',label,cls);b.type='button';b.setAttribute('aria-pressed',String(active));b.addEventListener('click',fn);return b}
function group(label,entries,value,fn,disabled=busy||failed){const g=make('div');g.append(make('p',label,'field-label'));const list=make('div',null,'choices');for(const [v,t,c] of entries){const b=btn(t,()=>fn(v),c?'choice swatch':'choice',v===value);b.dataset.value=v;b.disabled=disabled;if(c){const dot=make('i');dot.style.background=c;b.prepend(dot)}list.append(b)}g.append(list);$('options').append(g)}
function note(text){$('options').append(make('p',text,'note'))}
function input(label,key){const l=make('label',label);const e=make('input');e.type='text';e.maxLength=40;e.value=draft[key];e.autocomplete='off';e.id=key;e.addEventListener('change',()=>{remember();draft[key]=e.value.trim();updateName();renderFooter()});l.append(e);$('options').append(l)}
function updateName(){$('model-name').textContent=[draft.firstName,draft.lastName].filter(Boolean).join(' ')||'Новый житель'}
function renderFooter(){$('next').textContent=chapter===3?'Готово': 'Далее';$('next').disabled=busy||failed||closed||(chapter===0&&!validName())||(chapter===3&&(!validName()||!validTraits()));$('undo').disabled=busy||failed||!history.length||closed}
function validName(){return Boolean(draft.firstName)&&[draft.firstName,draft.lastName].every(v=>v.length<=40&&!/[\u0000-\u001f\u007f<>]/.test(v))}
function validTraits(){try{createProfile(draft.traits,{likes:draft.likes,dislikes:draft.dislikes});return Boolean(ASPIRATIONS[draft.aspiration])}catch{return false}}
function render(){
 updateName();const nav=$('chapters');nav.replaceChildren();chapters.forEach((v,i)=>{const b=btn(v,()=>{chapter=i;focus=i===1&&[0,2].includes(category)?'face':'body';zoom=1;frameCamera();render()},'',i===chapter);b.setAttribute('aria-selected',String(i===chapter));nav.append(b)});
 $('section-number').textContent=String(chapter+1).padStart(2,'0')+' / 04';$('section-title').textContent=chapters[chapter];const categories=$('categories');categories.replaceChildren();const options=$('options');options.replaceChildren();const r=draft.appearance,s=r.slots,sex=r.base.sex;
 if(chapter===0){input('Имя','firstName');input('Фамилия (необязательно)','lastName');group('Основа персонажа',[['female','Женщина'],['male','Мужчина']],sex,v=>changeRecipe(initial(v)));note('Взрослый персонаж.');}
 if(chapter===1){
  cats.forEach((v,i)=>{const b=btn(v,()=>{category=i;focus=[0,2].includes(i)?'face':'body';zoom=1;frameCamera();render()},'',i===category);b.setAttribute('aria-selected',String(i===category));categories.append(b)});
  $('section-title').textContent=cats[category];
  if(category===0){group('Тон кожи',skin,s.skin.color,v=>editSlot('skin','reference_skin',v));group('Цвет глаз',eyes,s.iris.color,v=>editSlot('iris','reference_iris',v))}
  if(category===1){const presets=sex==='female'?[['base','Исходная'],['neutral','Нейтральная']]:[['base','Исходная'],['wide','Другие пропорции']];group('Пропорции тела',presets,JSON.stringify(r.base.axes)===JSON.stringify(sex==='female'?[.5,-.4,.35]:[0,0,0])?'base':sex==='female'?'neutral':'wide',v=>{const a=copy(r);a.base.axes=v==='base'?(sex==='female'?[.5,-.4,.35]:[0,0,0]):v==='neutral'?[0,0,0]:[-1,1,0];changeRecipe(a)});note('Проверенные варианты настоящей геометрии, не декоративные ползунки.')}
  if(category===2){group('Причёска',CAS_RUNTIME_HAIR[sex].map(v=>[v,modelLabels[v]]),s.hair.model,changeHair);group('Цвет волос',hairColors,s.hair.color,v=>editSlot('hair',s.hair.model,v));group('Цвет бровей',hairColors,s.brows.color,v=>editSlot('brows',s.brows.model,v))}
  if(category===3){group('Комплект одежды',CAS_RUNTIME_OUTFITS[sex].map(v=>[v,modelLabels[v]]),r.base.outfitId,v=>{const a=copy(r);a.base.outfitId=v;changeRecipe(a)});note('Наряды видны непосредственно на персонаже. В R1 изображения каталога ещё не сгенерированы.')}
  if(category===4){group('Головной убор',[['none','Без убора'],['original','Клош'],['blue','Синий'],['red','Красный']],s.headwear?.color||'none',v=>editSlot('headwear',v==='none'?null:'cloche',v));if(sex==='male')group('Борода',[['none','Без бороды'],['viking','Викинг'],['faun','Фавн']],s.beard?.model||'none',v=>editSlot('beard',v==='none'?null:v));note('Только доступные варианты текущего каталога.')}
 }
 if(chapter===2){const g=make('div');g.append(make('p','Черты характера · '+draft.traits.length+'/3','field-label'));const list=make('div',null,'choices');for(const t of listTraits()){const selected=draft.traits.includes(t.id);const b=btn(t.label,()=>{remember();draft.traits=selected?draft.traits.filter(x=>x!==t.id):[...draft.traits,t.id];render()},'choice',selected);b.disabled=!selected&&(draft.traits.length>=3||draft.traits.some(x=>traitsConflict(x,t.id)));list.append(b)}g.append(list);options.append(g);
 const pref=make('div');pref.append(make('p','Предпочтения','field-label'));for(const [key,value] of Object.entries(PREFERENCE_CATALOG)){const l=make('label',typeof value==='string'?value:value.label||value.title||key);const e=make('select');for(const [v,t] of [['neutral','Безразлично'],['likes','Нравится'],['dislikes','Не нравится']]){const o=make('option',t);o.value=v;e.append(o)}e.value=draft.likes.includes(key)?'likes':draft.dislikes.includes(key)?'dislikes':'neutral';e.addEventListener('change',()=>{remember();draft.likes=draft.likes.filter(x=>x!==key);draft.dislikes=draft.dislikes.filter(x=>x!==key);if(e.value!=='neutral')draft[e.value].push(key);renderFooter()});l.append(e);pref.append(l)}options.append(pref);group('Жизненная цель',Object.entries(ASPIRATIONS).map(([v,d])=>[v,d.title]),draft.aspiration,v=>{remember();draft.aspiration=v;render()},false)
 }
 if(chapter===3){const p=make('div',null,'review');p.append(make('strong',[draft.firstName,draft.lastName].filter(Boolean).join(' ')||'Имя ещё не задано'),make('p',(sex==='female'?'Женщина':'Мужчина')+' · '+modelLabels[r.base.outfitId]),make('p',draft.traits.map(x=>listTraits().find(t=>t.id===x)?.label||x).join(', ')),make('p',ASPIRATIONS[draft.aspiration]?.title||'Цель не выбрана'));options.append(p);note('Это интерактивный прототип. Он не создаёт жителя и не изменяет сохранение.');if(!validName())options.append(btn('Указать имя',()=>{chapter=0;render()}));if(!validTraits())options.append(btn('Проверить характер',()=>{chapter=2;render()}))}
 renderFooter();
}
$('next').addEventListener('click',()=>{if(chapter===3){setStatus('Образ готов. Игровое сохранение не изменено.');return}chapter++;focus='body';zoom=1;frameCamera();render()});
$('undo').addEventListener('click',()=>{if(busy||!history.length)return;const old=history.pop(),current=JSON.stringify(draft.appearance);draft=old;if(current!==JSON.stringify(old.appearance))applyRecipe(old.appearance);render()});
$('collapse').addEventListener('click',()=>{const open=$('studio').dataset.collapsed!=='true';$('studio').dataset.collapsed=String(open);$('collapse').setAttribute('aria-label',open?'Развернуть настройки':'Свернуть настройки');$('collapse').textContent=open?'⌃':'⌄';requestAnimationFrame(updateSize)});
for(const [key,angle] of [['front',0],['back',180]])$(key).addEventListener('click',()=>{yaw=angle;frameCamera()});
$('zoom').addEventListener('click',()=>{focus=focus==='face'?'body':'face';zoom=1;frameCamera()});
$('retry').addEventListener('click',()=>applyRecipe(draft.appearance));
$('close').addEventListener('click',()=>{if(!closed)$('confirm').showModal()});
$('stay').addEventListener('click',()=>$('confirm').close());
function dispose(){if(closed)return;closed=true;resize?.disconnect();disposeAvatar();const receipt={rows:world?.stats().length??0,bones:world?.distinctBones()??0};app?.destroy();setStatus('Мастерская закрыта');renderFooter();return receipt}
$('leave').addEventListener('click',()=>{$('confirm').close();dispose()});
const touches=new Map();let pinch=0;
const canvas=$('portrait');canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===2){const [a,b]=touches.values();pinch=Math.hypot(a.x-b.x,a.y-b.y)}});
canvas.addEventListener('pointermove',e=>{const p=touches.get(e.pointerId);if(!p)return;if(touches.size===1){yaw+=(e.clientX-p.x)*.6;touches.set(e.pointerId,{x:e.clientX,y:e.clientY})}else{touches.set(e.pointerId,{x:e.clientX,y:e.clientY});const [a,b]=touches.values(),d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch>4)zoom=Math.max(.8,Math.min(1.45,zoom*d/pinch));pinch=d}frameCamera()});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{touches.delete(e.pointerId);pinch=0});
function jointSample(){const rows={};if(!avatar)return rows;for(const c of [...avatar.findComponents('render'),...avatar.findComponents('model')])for(const mi of c.meshInstances||[])for(const b of mi.skinInstance?.bones||[]){if(!b)continue;const q=b.getLocalRotation();rows[b.name]=[q.x,q.y,q.z,q.w]}return rows}
window.studioEvidence={state:()=>({ready:!busy&&!failed&&!closed&&!!id&&!!lastBounds,failed,hostSlots:fallbackState(),id,rows:world?.stats()||[],bones:world?.distinctBones()||0,appearance:copy(draft.appearance),chapter,category,focus,yaw,readyMs,bounds:lastBounds,frames:frameTimes.slice(),drawCalls:app?.stats?.drawCalls?.total??null,closed}),joints:jointSample,invalid:()=>applyRecipe({...draft.appearance,base:{...draft.appearance.base,outfitId:'invalid'}}),dispose};
render();
try{makeScene();resize=new ResizeObserver(updateSize);resize.observe($('stage'));updateSize();world=await createWorldRuntime(app);app.on('update',frame);app.start();applyRecipe(draft.appearance)}catch(e){console.error('STUDIO_INIT',e);failed=true;busy=false;setStatus('Студия не запустилась: '+String(e.message).slice(0,150));renderFooter()}
addEventListener('pagehide',()=>dispose(),{once:true});
