import * as pc from '../../vendor/playcanvas.mjs';
const data=await fetch('./fixture.json').then(r=>r.json());
const districts=[...data.districts,data.heldOut.district];
const lots=districts.flatMap(d=>d.lots.map(l=>({...l,districtId:d.id})));
const edges=[...data.edges,...data.heldOut.edges];
const home=data.districts[0].lots[0].id;
const byId=new Map(lots.map(l=>[l.id,l]));
const sku=['bed.platform','sofa.comfort'];
const url=key=>'/assets/furniture/meshy-room-v1/'+key+'.glb';
const canvas=document.querySelector('#canvas'),map=document.querySelector('#map'),status=document.querySelector('#status');
const app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:true,alpha:false}});
app.setCanvasFillMode(pc.FILLMODE_NONE);
app.setCanvasResolution(pc.RESOLUTION_AUTO);
function resize(){app.resizeCanvas(canvas.clientWidth,canvas.clientHeight);}
new ResizeObserver(resize).observe(canvas);resize();
app.scene.ambientLight=new pc.Color(.65,.65,.65);
const cam=new pc.Entity('probe-camera');cam.addComponent('camera',{clearColor:new pc.Color(.84,.9,.88),farClip:50});cam.setPosition(3,3,5);cam.lookAt(0,.5,0);app.root.addChild(cam);
const light=new pc.Entity('probe-light');light.addComponent('light',{type:'directional',intensity:1.6});light.setEulerAngles(45,35,0);app.root.addChild(light);app.start();
const baseline={roots:app.root.children.length,assets:app.assets.list().length};
const waits=new Map();let sequence=0,active=null,closed=false,selection=home,requests=0;
const inFlight=new Set();const durations=[];
function state(){return {token:sequence,active:active?.lot??null,sku:active?.key??null,roots:app.root.children.length,assets:app.assets.list().length,requests,inFlight:inFlight.size,drawCalls:app.stats.drawCallCount,selection,closed};}
function dispose(entry){if(!entry)return;entry.entity?.destroy();entry.asset.unload();app.assets.remove(entry.asset);}
async function stage(lot,key,{hold=false,missing=false}={}){
 if(!byId.has(lot))return {ok:false,reason:'unknown'};
 const token=++sequence,started=performance.now();
 const asset=new pc.Asset('world-container-'+token,'container',{url:missing?'/diagnostic/world-01/missing.glb':url(key)});
 const entry={asset,lot,key,entity:null};inFlight.add(token);app.assets.add(asset);requests++;
 try{
  await new Promise((resolve,reject)=>{asset.once('load',resolve);asset.once('error',reject);app.assets.load(asset);});
  if(hold)await new Promise(resolve=>waits.set(token,resolve));
  if(token!==sequence){dispose(entry);return {ok:false,reason:'stale',token};}
  entry.entity=asset.resource.instantiateRenderEntity();entry.entity.name='world-probe-'+lot;
  app.root.addChild(entry.entity);
  const old=active;active=entry;dispose(old);
  const ms=performance.now()-started;durations.push(ms);
  return {ok:true,token,lot,ms};
 }catch(e){dispose(entry);return {ok:false,reason:token===sequence?'load-failed':'stale',token};}
 finally{inFlight.delete(token);}
}
function release(token){const f=waits.get(token);if(!f)return false;waits.delete(token);f();return true;}
function clear(){sequence++;for(const token of waits.keys())release(token);dispose(active);active=null;}
function reachable(from,to){
 if(!byId.has(from)||!byId.has(to))return false;
 const seen=new Set([from]),queue=[from];
 while(queue.length){const a=queue.shift();if(a===to)return true;for(const [x,y] of edges){if(closed&&y===data.heldOut.district.lots[0].id&&x!==y)continue;const b=x===a?y:y===a?x:null;if(b!==null&&!seen.has(b)){seen.add(b);queue.push(b);}}}return false;
}
const ns='http://www.w3.org/2000/svg';
function svg(tag,attrs){const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;}
function project(){map.replaceChildren();const minX=Math.min(...lots.map(l=>l.x))-20,maxX=Math.max(...lots.map(l=>l.x))+20,minZ=Math.min(...lots.map(l=>l.z))-20,maxZ=Math.max(...lots.map(l=>l.z))+20;map.setAttribute('viewBox',[minX,minZ,maxX-minX,maxZ-minZ].join(' '));
 for(const [a,b] of edges){const p=byId.get(a),q=byId.get(b);map.append(svg('line',{x1:p.x,y1:p.z,x2:q.x,y2:q.z,stroke:'#8c9c8b','stroke-width':3}));}
 for(const lot of lots){const g=svg('g',{'data-lot':lot.id,role:'button',tabindex:0,'aria-label':'Участок '+lot.id});const r=svg('rect',{x:lot.x-12,y:lot.z-12,width:24,height:24,rx:4,class:'lot'+(selection===lot.id?' selected':'')});const t=svg('text',{x:lot.x,y:lot.z+3,'text-anchor':'middle',class:'label'});t.textContent=lot.id.slice(2);g.append(r,t);g.addEventListener('click',()=>select(lot.id));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(lot.id);}});map.append(g);}
}
function select(id){if(!reachable(home,id)){status.textContent='Маршрут недоступен';return false;}selection=id;status.textContent='Выбран участок '+id;project();return true;}
document.querySelector('#back').addEventListener('click',()=>select(home));
document.querySelector('#close-road').addEventListener('click',()=>{closed=!closed;status.textContent=closed?'Дорога закрыта':'Дорога открыта';});
project();window.worldProbe={state,baseline,stage,release,clear,waits:()=>[...waits.keys()],durations,home,held:data.heldOut.district.lots.at(-1).id,sku,version:pc.version};