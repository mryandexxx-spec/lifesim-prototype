import {SOCIAL_TOPIC_GROUPS,SOCIAL_CATEGORIES,socialActionCategory,spatialSocialLayout,sameSocialPair} from './social-ux-model.js';
const paths={chat:'M4 4h16v12H9l-5 4V4m4 5h8m-8 3h5',people:'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6m8-1a2.5 2.5 0 1 0 0-5m-13 15v-3a5 5 0 0 1 10 0v3m2-7a4 4 0 0 1 5 4v3',heart:'M12 20S3 14 3 8a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12',care:'m12 3 9 17H3L12 3m0 5v5m0 3v1',shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3m-4 9 3 3 5-6',game:'M7 6h10c3 0 5 12 2 12l-4-3H9l-4 3C2 18 4 6 7 6m0 4v4m-2-2h4m6-1h1m1 3h1',book:'M12 5C8 2 4 3 3 4v15c3-2 6-1 9 1m0-15c4-3 8-2 9-1v15c-3-2-6-1-9 1V5',spark:'m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7',more:'M5 12h1m5 0h1m5 0h1',close:'m6 6 12 12M18 6 6 18',back:'m14 5-7 7 7 7',focus:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6m13-3a4 4 0 1 1-8 0 4 4 0 0 1 8 0',history:'M4 8a9 9 0 1 1-1 7M4 3v5h5m3-2v7l4 2'};
const icon=id=>{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[id]||paths.chat);svg.append(p);return svg;};
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
const button=(text,fn,cls='sx-button',symbol)=>{const b=node('button',cls);b.type='button';b.setAttribute('aria-label',text);if(symbol)b.append(icon(symbol));b.append(node('span','',text));b.addEventListener('click',fn);return b;};
/** Adapter owns every native read and write. This module owns only presentation. */
export function createSocialUX({host,actor,model,people,portrait,dispatch,blocked,notify,openNativeSettings}){
 const state={surface:'none',actor:null,target:null,group:null,page:0,capacity:5,pending:null};
 const layer=node('div','social-ux');layer.dataset.socialUx='r8';host.append(layer);
 const spatial=node('section','sx-spatial');spatial.setAttribute('aria-label','Взаимодействия с персонажем');spatial.hidden=true;
 const tether=document.createElementNS('http://www.w3.org/2000/svg','svg');tether.classList.add('sx-tether');const line=document.createElementNS(tether.namespaceURI,'path');tether.append(line);
 const marker=node('div','sx-target');marker.setAttribute('aria-hidden','true');
 const heading=node('header','sx-scene-heading'),title=node('div','sx-pair-title');
 heading.append(title,button('Закрыть',()=>close(),'sx-icon','close'));
 const controls=node('div','sx-controls');const message=node('p','sx-message');
 spatial.append(tether,marker,heading,controls,message);layer.append(spatial);
 const sheet=node('section','sx-sheet');sheet.hidden=true;sheet.setAttribute('role','dialog');sheet.setAttribute('aria-label','Социальная жизнь');layer.append(sheet);
 const entry=button('Люди',()=>directory(),'sx-people-entry','people');host.append(entry);
 let layoutCache={key:'',boxes:[]};
 let camera=null,project=null,sceneIds=()=>[],lastKey='',lastRead=0,rendered=[],filter='all',search='',tab='connection',directoryOrigin=null,dialogue=false;
 function attachScene(adapter){project=adapter.project;camera=adapter.camera;sceneIds=adapter.ids;}
 function snapshot(){return state.target?model(state.actor,state.target):null;}
 function isValid(){return actor()===state.actor&&state.target&&snapshot()?.exists;}
 function clear(){controls.hidden=true;controls.replaceChildren();rendered=[];lastKey='';state.page=0;}
 function setSurface(surface,group=null){state.surface=surface;state.group=group;state.pending=null;state.capacity=5;clear();render();}
 function close(){if(dialogue)return false;state.surface='none';state.pending=null;spatial.hidden=true;sheet.hidden=true;host.classList.remove('sx-reading');camera?.restore();return true;}
 function open(target){if(blocked()||target===actor())return false;close();state.actor=actor();state.target=target;if(!isValid())return false;setSurface('quick');return true;}
 function request(item,owner,target){if(blocked()||owner!==state.actor||target!==state.target||!sameSocialPair(state,actor(),target)||!isValid())return false;if(item.disabled){notify(item.reason||'Сейчас недоступно');return;}state.pending={...item,actor:owner,target};state.surface='confirm';clear();render();}
 function submit(expected){const item=state.pending;if(item!==expected||!item||item.actor!==actor()||item.target!==state.target||!isValid()||blocked())return false;state.pending=null;const ok=dispatch(state.actor,state.target,item.request);if(ok)close();else{notify('Действие сейчас недоступно — проверь участников и предмет');setSurface('quick');}return ok;}
 function nativeAction(a){return {id:a.id,label:a.label,icon:'chat',request:{type:'branch',actionId:a.id},disabled:!a.enabled,reason:a.reason};}
 function topic(id,m){const t=m.topics[id];return {id,label:t.label,icon:'chat',request:{type:'conversation',topicId:id},disabled:id==='sports'&&!m.sportsReady,reason:'Сначала выберите спортивный клуб'};}
 function actions(m){
  const talk={id:'talk',label:'Поговорить',icon:'chat',disabled:m.canQuickTalk===false,reason:'Снимите паузу, чтобы начать общение',request:{type:'social',actionId:'talk'}};
  const menu=(id,label,symbol,fn)=>({id,label,icon:symbol,run:fn});
  if(state.surface==='confirm'){const pending=state.pending;return [menu('confirm','В очередь','chat',()=>submit(pending)),menu('back','Назад','back',()=>setSurface('quick'))];}
  if(state.surface==='quick'){
   const suggestion=m.view?.suggestions?.[0];
   const contextual=suggestion?.actionId?m.view.actions.find(a=>a.id===suggestion.actionId&&a.enabled):null;
   const first=contextual?{...nativeAction(contextual),hint:suggestion.reason}:suggestion?.topic?{...topic(suggestion.topic,m),hint:suggestion.reason}:talk;
   return [first,menu('topics','Беседа','book',()=>setSurface('topics')),menu('shared','Вместе','game',()=>setSurface('shared')),menu('more','Ещё','more',()=>setSurface('categories')),menu('album','Отношения','people',()=>album(state.target))];
  }
  if(state.surface==='topics')return SOCIAL_TOPIC_GROUPS.map(g=>menu(g.id,g.label,g.icon,()=>setSurface('topic',g.id)));
  if(state.surface==='topic')return SOCIAL_TOPIC_GROUPS.find(g=>g.id===state.group).topics.map(id=>topic(id,m));
  if(state.surface==='categories')return SOCIAL_CATEGORIES.map(c=>menu(c.id,c.label,c.icon,()=>setSurface(c.id==='shared'?'shared':'category',c.id)));
  if(state.surface==='shared')return m.shared;
  if(state.surface==='category'){
   const list=m.view?.actions.filter(a=>socialActionCategory(a)===state.group).map(nativeAction)||[];
   if(state.group==='talk')list.unshift(talk,menu('topics','Темы бесед','book',()=>setSurface('topics')));
   if(state.group==='conflict')list.unshift({id:'argue',label:'Поспорить',icon:'care',request:{type:'social',actionId:'argue'}});
   if(state.group==='boundaries')list.push(menu('settings','Мои настройки','shield',()=>{const id=state.target;close();openNativeSettings(id);}));
   return list;
  }
  return [];
 }
 function render(){
  if(!['none','people','album'].includes(state.surface)){
   if(!isValid()){close();return;}
   const m=snapshot();spatial.hidden=false;sheet.hidden=true;host.classList.remove('sx-reading');
   title.replaceChildren(node('strong','',m.actorName+' → '+m.targetName),node('small','',state.pending?.label||m.relation.label));
   const all=actions(m),capacity=state.capacity-(['quick','confirm'].includes(state.surface)?0:1);
   const size=Math.max(1,capacity-1),pages=Math.ceil(all.length/size),start=state.page*size;
   const visible=all.length<=capacity?all:all.slice(start,start+size);
   const key=JSON.stringify([state.surface,state.group,state.page,state.target,visible]);if(key===lastKey)return;lastKey=key;
   controls.replaceChildren();rendered=[];
   const owner=state.actor,target=state.target;
   for(const a of visible){const b=button(a.label,()=>{if(owner!==state.actor||target!==state.target)return;return a.run?a.run():request(a,owner,target);},'sx-action',a.icon);if(a.disabled){b.classList.add('sx-locked');b.setAttribute('aria-disabled','true');b.title=a.reason||'Недоступно';}if(a.hint)b.title=a.hint;controls.append(b);rendered.push(b);}
   if(all.length>capacity){const b=button('Ещё · '+(state.page+1)+'/'+pages,()=>{state.page=(state.page+1)%pages;lastKey='';render();},'sx-action','more');controls.append(b);rendered.push(b);}
   if(state.surface!=='quick'&&state.surface!=='confirm'){const b=button('Назад',()=>setSurface(state.surface==='topic'?'topics':'quick'),'sx-action','back');controls.append(b);rendered.push(b);}
   message.textContent=state.pending?state.pending.reason||'Подтвердите действие для этой пары':m.blocked?'Личное общение сейчас недоступно':state.surface==='shared'&&!all.length?'Нет подходящих вещей или занятий':'';
  }
 }
 async function addPortrait(parent,id){const img=node('img','sx-portrait');img.alt='';img.loading='lazy';img.decoding='async';parent.append(img);const url=await portrait(id);if(img.isConnected){if(url)img.src=url;else{img.remove();parent.prepend(node('span','sx-portrait sx-initial',people().find(p=>p.id===id)?.name?.[0]||'?'));}}}
 function shell(label,back){sheet.replaceChildren();sheet.hidden=false;spatial.hidden=true;host.classList.add('sx-reading');const h=node('header','sx-sheet-heading');h.append(button('Назад',back,'sx-icon','back'),node('div','',label),button('Закрыть',close,'sx-icon','close'));sheet.append(h);const body=node('div','sx-sheet-body');sheet.append(body);return body;}
 function directory(){if(blocked())return;directoryOrigin=state.target;state.actor=actor();state.surface='people';state.pending=null;camera?.restore();renderDirectory();}
 function renderDirectory(){
  const body=shell('Люди',()=>directoryOrigin&&open(directoryOrigin)||close());
  body.append(node('p','sx-eyebrow','Социальная жизнь · '+(people().find(p=>p.id===actor())?.name||'')));
  const input=node('input','sx-search');input.type='search';input.placeholder='Поиск знакомых';input.setAttribute('aria-label','Поиск знакомых');input.value=search;body.append(input);
  const tabs=node('div','sx-tabs');for(const [id,label] of [['all','Все'],['near','Рядом'],['away','Вне участка'],['close','Близкие']]){const b=button(label,()=>{filter=id;renderDirectory();});b.setAttribute('aria-pressed',String(filter===id));tabs.append(b);}body.append(tabs);
  const list=node('div','sx-roster');body.append(list);
  const rows=()=>{list.replaceChildren();let contacts=people().filter(p=>p.id!==actor()&&p.known&&p.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())&&(filter==='all'||filter==='near'&&p.present||filter==='away'&&!p.present||filter==='close'&&p.close));contacts.sort((a,b)=>Number(b.close)-Number(a.close)||a.name.localeCompare(b.name));let group='';for(const p of contacts){const next=p.close?'Близкий круг':'Другие знакомые';if(next!==group){list.append(node('h3','sx-eyebrow',next));group=next;}const b=button('',()=>album(p.id),'sx-contact'+(p.close?' sx-close-contact':''));b.setAttribute('aria-label','Отношения: '+p.name);void addPortrait(b,p.id);const text=node('span','sx-contact-copy');text.append(node('strong','',p.name),node('small','',p.relation),node('small','',p.present?'На участке':'Вне участка'));b.append(text);list.append(b);}if(!contacts.length)list.append(node('p','sx-empty','Нет знакомых по выбранному фильтру'));};
  input.addEventListener('input',()=>{search=input.value;rows();});rows();
 }
 function album(target){if(blocked())return;state.actor=actor();state.target=target;state.surface='album';tab='connection';renderAlbum();}
 function renderAlbum(){
  const m=snapshot();if(!m?.exists){close();return;}
  const body=shell(m.targetName,()=>directory());body.append(node('p','sx-eyebrow','Отношения · взгляд '+m.actorName));
  const hero=node('div','sx-pair-hero');const left=node('div','sx-hero-person'),right=node('div','sx-hero-person');void addPortrait(left,state.actor);void addPortrait(right,state.target);left.append(node('small','',m.actorName));right.append(node('small','',m.targetName));const middle=node('div','sx-hero-relation');middle.append(icon('people'),node('strong','',m.relation.label),node('small','',m.present?'На участке':'Вне участка'));hero.append(left,middle,right);body.append(hero);
  const tabs=node('div','sx-tabs');for(const [id,label] of [['connection','Связь'],['history','История'],['known','Что известно']]){const b=button(label,()=>{tab=id;renderAlbum();});b.setAttribute('aria-pressed',String(tab===id));tabs.append(b);}body.append(tabs);
  const section=(title,text)=>{const card=node('article','sx-album-card');card.append(node('h3','',title),node('p','',text));body.append(card);};
  const v=m.view;
  if(tab==='connection'){
   body.append(node('h3','sx-eyebrow','Альбом отношений'));
   const recent=v?.episodes?.[0];if(recent)section(recent.label,m.timeLabel(recent.at));else section('Всё ещё впереди','Общие события появятся после настоящих взаимодействий.');
   section('Дружба',v?.friendship?.label||m.relation.label);if(v?.trust)section('Доверие',v.trust.label+(v.trust.reason?' · '+v.trust.reason:''));
   section('Романтика',({dating:'Встречаются',engaged:'Помолвлены',married:'Супруги',former:'Бывшие партнёры',none:'Нет отношений'})[v?.romance?.status]||'Пока неизвестно');
   if(v?.communication)section('Границы',v.communication.peerSpace?'Собеседник попросил личное пространство':v.communication.agreement?'Есть договорённость о личном пространстве':'Нет озвученной просьбы о личном пространстве; это не согласие на любые действия');
   for(const p of m.plans||[])section(p.label,p.detail);
  }else if(tab==='history'){
   for(const e of v?.episodes||[])section(e.label,m.timeLabel(e.at));if(!v?.episodes?.length)section('История','Нет сохранённых общих событий.');
  }else{
   for(const e of [...v?.known||[],...v?.cues||[]])section('Из общения',e.text);
   for(const e of v?.reputation||[])section(e.selfDisclosed?'Рассказал(а) о себе':e.direct?'Личное впечатление':'Слышал(а) от '+m.nameFor(e.source),e.text+' · '+m.timeLabel(e.at));
   if(!v?.known?.length&&!v?.cues?.length&&!v?.reputation?.length)section('Пока мало известно','Здесь появятся только сведения, полученные в игре.');
  }
  const footer=node('footer','sx-sheet-footer');const go=button('К персонажу',()=>{if(!m.present)return;const id=state.target;close();camera?.locate(id);open(id);});go.disabled=!m.present;footer.append(button('Все люди',directory),go);sheet.append(footer);
 }
 function decorateConversation(panel,action,required){
  dialogue=required;host.classList.toggle('sx-dialogue',required);
  if(!required){panel.classList.remove('sx-live-dialogue','sx-history-open');for(const b of panel.querySelectorAll('.sx-dialogue-tools .sx-icon'))b.setAttribute('aria-pressed','false');if(state.surface==='none')camera?.restore();return;}
  state.surface='none';state.pending=null;spatial.hidden=true;sheet.hidden=true;host.classList.remove('sx-reading');
  panel.classList.add('sx-live-dialogue');
  let tools=panel.querySelector('.sx-dialogue-tools');if(!tools){tools=node('div','sx-dialogue-tools');const history=button('История беседы',()=>{},'sx-icon','history');const focus=button('Камерный ракурс',()=>{},'sx-icon','focus');focus.dataset.sxFocus='true';tools.append(history,focus,button('Завершить',()=>{},'sx-button'));panel.append(tools);}
  const history=tools.firstElementChild;
  const historyButtons=[...panel.querySelectorAll('#conversation-options > button')].filter(b=>['Предыдущие реплики','К последним репликам'].includes(b.textContent));
  const tagLatest=()=>{const last=panel.querySelector('#conversation-lines')?.lastElementChild;if(last)last.dataset.speaker=last.classList.contains('conversation-speaker')?action.initiator:action.partner;};
  const showHistory=open=>{for(const b of historyButtons)b.hidden=!open;history.setAttribute('aria-pressed',String(open));};
  showHistory(panel.classList.contains('sx-history-open'));
  history.onclick=()=>{const open=!panel.classList.contains('sx-history-open');if(!open)historyButtons.find(b=>b.textContent==='К последним репликам')?.click();panel.classList.toggle('sx-history-open',open);showHistory(open);tagLatest();};
  if(historyButtons.includes(document.activeElement)&&document.activeElement.hidden)panel.querySelector('#conversation-options button:not([hidden]):not(:disabled)')?.focus({preventScroll:true});
  // Use native End by explicit identity, never an index of a changing action list.
  const focus=tools.querySelector('[data-sx-focus]');focus.onclick=()=>{const on=camera?.toggle(action.initiator,action.partner);focus.setAttribute('aria-pressed',String(!!on));};
  const end=[...panel.querySelectorAll('#conversation-options > button')].find(b=>b.textContent==='Завершить разговор');const proxy=tools.lastElementChild;proxy.onclick=()=>end?.click();
  const list=panel.querySelector('#conversation-lines');list.dataset.speaker=action.partner;
  const last=list.lastElementChild;if(last)last.dataset.speaker=last.classList.contains('conversation-speaker')?action.initiator:action.partner;
 }
 function frame(now=performance.now()){
  entry.hidden=dialogue;layer.classList.toggle('sx-required',dialogue);
  if(dialogue){camera?.step();return;}
  if(state.surface==='none')return;
  if(actor()!==state.actor||blocked()){close();return;}
  if(state.surface==='people'||state.surface==='album')return;
  if(now-lastRead>400){lastRead=now;render();}
  if(camera?.moving()){controls.hidden=true;marker.hidden=true;tether.style.display='none';return;}
  const a=project?.(state.target);const viewport={width:host.clientWidth,height:host.clientHeight,top:Math.max(140,heading.getBoundingClientRect().bottom+8),bottom:Math.max(90,host.clientHeight-(document.querySelector('#dashboard')?.getBoundingClientRect().top??host.clientHeight)+12)};
  const avoid=sceneIds().map(id=>project?.(id)).filter(p=>p?.visible&&p.body).map(p=>p.body);
  const layoutKey=JSON.stringify([a&&[Math.round(a.x/2),Math.round(a.y/2),a.visible],viewport,rendered.length,avoid.map(b=>Object.values(b).map(v=>Math.round(v/2)))]);
  if(layoutKey!==layoutCache.key)layoutCache={key:layoutKey,boxes:spatialSocialLayout(a,viewport,rendered.length,avoid)};
  const boxes=layoutCache.boxes;
  if(!boxes.length&&a?.visible&&rendered.length>3&&state.capacity>3){state.capacity--;clear();render();return;}
  // Keep the entire coherent group; if space is unavailable ask for a new view.
  controls.hidden=!boxes.length;marker.hidden=!a?.visible;tether.style.display=boxes.length?'':'none';
  if(a?.visible){marker.style.transform=`translate(${a.x}px,${a.y}px)`;if(boxes.length){line.setAttribute('d',`M${a.x} ${a.y} L${boxes[0].x+43} ${boxes[0].y+34}`);message.textContent=state.pending?'Подтвердите действие для этой пары':'';}else message.textContent='Приблизьте персонажа или измените ракурс';}
  else message.textContent='Персонаж вне кадра — измените ракурс';
  boxes.forEach((b,i)=>{rendered[i].style.transform=`translate(${Math.round(b.x)}px,${Math.round(b.y)}px)`;});
 }
 // Stop scene input only on owned UI, never across the transparent world layer.
 for(const el of [spatial,sheet,entry])for(const type of ['pointerdown','pointerup','click'])el.addEventListener(type,e=>e.stopPropagation());
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialogue)close();});
 return {open,close,directory,album,attachScene,decorateConversation,frame,state};
}
