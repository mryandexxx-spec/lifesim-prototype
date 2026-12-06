/** Catalog projection + modal map. The map owns only ephemeral presentation
 * state; all commands go through the caller's existing durable city session. */
import {neighborhoodProjection} from './neighborhood-content.js';
import {spatialContext} from './spatial-context.js';
import {spatialPositionToCity} from './spatial.js';
import {previewNativeDestination} from './spatial-runtime.js';
import {activeResidenceIds,savedResidentActor,residentStorageIdentity} from '../resident-registry.js';
const NS='http://www.w3.org/2000/svg';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=Number.isFinite;
const box=b=>({x:b.minX,z:b.minZ,width:b.maxX-b.minX,height:b.maxZ-b.minZ});
const copy=v=>({...v});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function createMapViewport(bounds){
 const original=box(bounds);let view=copy(original),pointers=new Map(),gesture=null,multi=false,drag=false;
 function bounded(v){
  const width=clamp(v.width,original.width/4,original.width*1.1),height=width/original.width*original.height;
  return {x:clamp(v.x,original.x-width*.25,original.x+original.width-width*.75),
   z:clamp(v.z,original.z-height*.25,original.z+original.height-height*.75),width,height};
 }
 function begin(id,x,y,rect){
  if(![x,y,rect?.width,rect?.height].every(finite)||rect.width<=0||rect.height<=0||pointers.has(id)||pointers.size>=2)return false;
  pointers.set(id,{x,y,startX:x,startY:y});
  if(pointers.size===1){drag=false;multi=false;gesture={view:copy(view),rect};}
  else {multi=true;drag=true;const [a,b]=[...pointers.values()];gesture={view:copy(view),rect,d:Math.max(1,dist(a,b)),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};}
  return true;
 }
 function move(id,x,y){
  const p=pointers.get(id);if(!p||!gesture||!finite(x)||!finite(y))return false;
  p.x=x;p.y=y;
  const g=gesture,r=g.rect,scale=Math.max(g.view.width/r.width,g.view.height/r.height);
  if(pointers.size===2){
   const [a,b]=[...pointers.values()],d=Math.max(1,dist(a,b)),cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
   const width=clamp(g.view.width*g.d/d,original.width/4,original.width*1.1),height=width/original.width*original.height;
   const fx=clamp((g.cx-r.left)/r.width,0,1),fz=clamp((g.cy-r.top)/r.height,0,1);
   view=bounded({x:g.view.x+(g.view.width-width)*fx-(cx-g.cx)*scale,z:g.view.z+(g.view.height-height)*fz-(cy-g.cy)*scale,width,height});return true;
  }
  if(Math.hypot(x-p.startX,y-p.startY)>7)drag=true;
  if(drag)view=bounded({...g.view,x:g.view.x-(x-p.startX)*scale,z:g.view.z-(y-p.startY)*scale});
  return drag;
 }
 function end(id,{cancel=false}={}){
  if(!pointers.has(id))return false;
  const tap=!cancel&&!multi&&!drag&&pointers.size===1;
  pointers.delete(id);
  if(cancel){pointers.clear();gesture=null;multi=false;drag=false;return false;}
  if(pointers.size){
   const p=[...pointers.values()][0];p.startX=p.x;p.startY=p.y;gesture={view:copy(view),rect:gesture.rect};multi=true;drag=true;
  }else{gesture=null;multi=false;drag=false;}
  return tap;
 }
 return {get view(){return copy(view);},get count(){return pointers.size;},begin,move,end,
  clear(){pointers.clear();gesture=null;multi=false;drag=false;},
  zoom(factor){if(!finite(factor)||factor<=0)return;const w=clamp(view.width*factor,original.width/4,original.width*1.1),h=w/original.width*original.height;view=bounded({x:view.x+(view.width-w)/2,z:view.z+(view.height-h)/2,width:w,height:h});},
  reset(){view=copy(original);pointers.clear();gesture=null;multi=false;drag=false;}
 };
}
function svgEl(document,tag,attrs={}){
 const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;
}
const pointString=points=>points.map(p=>p.x+','+p.z).join(' ');
function el(document,tag,attrs={},text=''){
 const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')e.className=v;else e.setAttribute(k,String(v));}
 if(text)e.textContent=text;return e;
}
export function createNeighborhoodMapUI({document,topology,getRoot,getSelected,canOpen=()=>true,onTravel,onPause=()=>{},onClose=()=>{}}){
 const geometry=neighborhoodProjection(topology);if(!geometry)throw Error('Invalid map topology');
 const viewport=createMapViewport(geometry.bounds),lots=new Map(geometry.lots.map(l=>[l.id,l]));
 const dialog=el(document,'dialog',{id:'world03-map',class:'world03-map','aria-labelledby':'world03-map-title'});
 const head=el(document,'header',{class:'world03-map-head'});
 const heading=el(document,'div'),kicker=el(document,'small',{},'Блин’С · район'),title=el(document,'h2',{id:'world03-map-title'},'Карта города');
 heading.append(kicker,title);
 const close=el(document,'button',{type:'button','aria-label':'Закрыть карту',class:'world03-map-close'},'×');head.append(heading,close);
 const surface=el(document,'div',{class:'world03-map-surface'});
 const svg=svgEl(document,'svg',{role:'img','aria-label':'Карта района, тротуары и участки',preserveAspectRatio:'xMidYMid meet'});
 const roads=svgEl(document,'g'),areas=svgEl(document,'g'),routeLayer=svgEl(document,'g'),labels=svgEl(document,'g'),people=svgEl(document,'g');
 svg.append(roads,areas,routeLayer,labels,people);
 const areaNodes=new Map();
 for(const r of geometry.corridors){
  const line=svgEl(document,'polyline',{points:pointString(r.points),fill:'none',stroke:'#c1ccbf','stroke-width':r.halfWidth*2+.9,'stroke-linecap':'round','stroke-linejoin':'round'});
  roads.append(line);
 }
 for(const l of geometry.lots){
  const g=svgEl(document,'g',{'data-lot':l.id,role:'button',tabindex:'0','aria-label':l.name});
  const outline=svgEl(document,'polygon',{points:pointString(l.points),class:'world03-lot',fill:l.home?'#b9d1c5':l.art?.wall??'#d9dbcc',stroke:l.home?'#3b7863':'#9aab93','stroke-width':.5});
  const accessible=svgEl(document,'polygon',{points:pointString(l.walkPoints),fill:l.home?'#b9d1c5':'#eaf0d8','fill-opacity':.72,'pointer-events':'none'});
  g.append(outline,accessible);
  const marker=svgEl(document,'circle',{cx:l.center.x,cy:l.center.z,r:2.1,fill:l.home?'#346c5b':'#f9f8ef',stroke:'#657d6c','stroke-width':.35,'pointer-events':'none'});
  const symbol=svgEl(document,'text',{x:l.center.x,y:l.center.z+.65,'text-anchor':'middle','font-size':2,'font-weight':700,fill:l.home?'white':'#455a4c','pointer-events':'none'});symbol.textContent=l.home?'⌂':String(geometry.lots.filter(q=>!q.home).indexOf(l)+1);
  g.append(marker,symbol);areas.append(g);areaNodes.set(l.id,outline);
  const label=svgEl(document,'text',{x:l.center.x,y:l.center.z+3.7,'text-anchor':'middle','font-size':2.1,'font-weight':600,fill:'#30483c','pointer-events':'none'});label.textContent=l.name;labels.append(label);
  g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(l.id);}});
 }
 const tools=el(document,'div',{class:'world03-map-tools'});
 for(const [label,aria,fn] of [['+','Приблизить',()=>viewport.zoom(.76)],['−','Отдалить',()=>viewport.zoom(1.32)],['⌂','Весь район',()=>viewport.reset()]]){
  const b=el(document,'button',{type:'button','aria-label':aria},label);b.addEventListener('click',()=>{fn();drawView();});tools.append(b);
 }
 surface.append(svg,tools);
 const destinationList=el(document,'div',{class:'world03-destinations','aria-label':'Места района'});
 const destinationButtons=new Map();
 for(const l of geometry.lots){
  const b=el(document,'button',{type:'button',class:'world03-destination','data-lot-id':l.id,'aria-pressed':'false'});
  b.append(el(document,'strong',{},l.name),el(document,'small',{},l.detail));b.disabled=l.access==='closed';b.addEventListener('click',()=>select(l.id));destinationList.append(b);destinationButtons.set(l.id,b);
 }
 const members=el(document,'div',{class:'world03-members','aria-label':'Кто пойдёт'});
 const status=el(document,'p',{id:'world03-map-status',role:'status',class:'world03-map-status'});
 const footer=el(document,'footer',{class:'world03-map-footer'});
 const go=el(document,'button',{id:'world03-go',type:'button',class:'world03-go'},'Пойти');footer.append(status,go);
 dialog.append(head,surface,destinationList,el(document,'div',{class:'world03-member-label'},'Кто пойдёт'),members,footer);
 document.body.append(dialog);
 let selectedLot=null,selectedIds=new Set(),preview=null,paused=false,returnFocus=null,startedOn=null;
 function drawView(){const v=viewport.view;svg.setAttribute('viewBox',[v.x,v.z,v.width,v.height].join(' '));}
 function refresh(){
  if(!dialog.open)return;
  const root=getRoot();if(spatialContext(root)!==topology.spatial){go.disabled=true;status.textContent='Карта недоступна для этого сохранения.';return;}
  const ids=activeResidenceIds(root);
  selectedIds=new Set([...selectedIds].filter(id=>ids.includes(id)));
  for(const [id,b] of destinationButtons){const active=selectedLot===id;b.setAttribute('aria-pressed',String(active));areaNodes.get(id).setAttribute('stroke',active?'#ce8748':lots.get(id).home?'#3b7863':'#9aab93');areaNodes.get(id).setAttribute('stroke-width',active?'1.05':'.5');}
  members.replaceChildren();
  for(const id of ids){
   const selected=selectedIds.has(id),name=residentStorageIdentity(root,id)?.firstName??id;
   const b=el(document,'button',{type:'button','data-resident-id':id,'aria-pressed':String(selected),class:'world03-member'},(selected?'✓ ':'')+name);
   b.addEventListener('click',()=>{if(selectedIds.has(id))selectedIds.delete(id);else selectedIds.add(id);refresh();});members.append(b);
  }
  people.replaceChildren();
  for(const id of ids){
   const a=savedResidentActor(root,id),p=spatialPositionToCity(topology.spatial,a.place,a.position);
   if(!p.ok)continue;
   const active=id===getSelected(),circle=svgEl(document,'circle',{cx:p.point.x,cy:p.point.z,r:active?1.12:.85,fill:active?'#2d4d70':'#7798b6',stroke:'white','stroke-width':.4});people.append(circle);
  }
  routeLayer.replaceChildren();preview=null;
  if(selectedLot&&selectedIds.size)preview=previewNativeDestination(root,selectedLot,[...selectedIds]);
  if(preview?.ok){
   const pathIds=new Set(preview.routes.flatMap(r=>r.edgeIds));
   for(const r of geometry.corridors)if(pathIds.has(r.edgeId))routeLayer.append(svgEl(document,'polyline',{points:pointString(r.points),fill:'none',stroke:'#c78345','stroke-width':1.05,'stroke-linecap':'round','stroke-linejoin':'round','pointer-events':'none'}));
  }
  go.disabled=!preview?.ok;
  go.textContent=selectedLot===geometry.homeId?'Домой':'Пойти';
  status.textContent=!selectedLot?'Выберите место на карте':!selectedIds.size?'Выберите хотя бы одного жителя':preview?.ok?'Маршрут доступен · '+selectedIds.size+' чел.':'Маршрут сейчас недоступен. Проверьте проход или выберите другое место.';
 }
 function select(id){if(!lots.has(id)||lots.get(id).access==='closed')return;selectedLot=id;refresh();}
 function finish(){
  if(dialog.open)dialog.close();
  if(!paused)return;
  paused=false;viewport.clear();startedOn=null;onPause(false);onClose();returnFocus?.focus?.({preventScroll:true});returnFocus=null;
 }
 function open(trigger=null){
  if(dialog.open||!canOpen()||spatialContext(getRoot())!==topology.spatial)return false;
  selectedLot=null;preview=null;selectedIds=new Set([getSelected()].filter(id=>activeResidenceIds(getRoot()).includes(id)));
  viewport.reset();drawView();returnFocus=trigger;paused=true;onPause(true);
  try{dialog.showModal();refresh();close.focus({preventScroll:true});return true;}catch{finish();return false;}
 }
 const rect=()=>{const r=svg.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};};
 svg.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.pointerType==='mouse')return;
  if(!viewport.begin(e.pointerId,e.clientX,e.clientY,rect()))return;
  if(viewport.count===1)startedOn=e.target.closest?.('[data-lot]')?.getAttribute('data-lot')??null;
  else startedOn=null;
  try{svg.setPointerCapture(e.pointerId);}catch{}
  e.preventDefault();
 });
 svg.addEventListener('pointermove',e=>{if(viewport.move(e.pointerId,e.clientX,e.clientY))drawView();});
 svg.addEventListener('pointerup',e=>{if(viewport.end(e.pointerId)&&startedOn)select(startedOn);startedOn=null;});
 for(const type of ['pointercancel','lostpointercapture'])svg.addEventListener(type,e=>{if(viewport.end(e.pointerId,{cancel:true})){}startedOn=null;});
 svg.addEventListener('wheel',e=>{e.preventDefault();viewport.zoom(e.deltaY>0?1.12:.89);drawView();},{passive:false});
 close.addEventListener('click',finish);
 dialog.addEventListener('cancel',e=>{e.preventDefault();finish();});
 dialog.addEventListener('close',()=>{if(!dialog.open)finish();});
 go.addEventListener('click',()=>{
  if(!dialog.open||!preview?.ok||!canOpen())return;
  // Recheck actual owner and route at the final tap, not a stale preview.
  const fresh=previewNativeDestination(getRoot(),selectedLot,[...selectedIds]);
  if(!fresh.ok){refresh();return;}
  let result;try{result=onTravel(fresh.request);}catch{result={ok:false};}
  if(result?.ok)finish();else status.textContent='Не удалось подтвердить запись маршрута. Проверьте состояние сохранения.';
 });
 return {open,close:finish,isOpen:()=>paused,select,refresh,dispose(){finish();dialog.remove();}};
}
