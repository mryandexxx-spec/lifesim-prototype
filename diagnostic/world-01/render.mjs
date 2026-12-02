import assert from 'node:assert/strict';
import {webkit} from 'playwright';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {newHousehold,setHouseholdAutonomy} from '../../src/household.js';
import {SAVE_KEY} from '../../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../../src/ui-onboarding.js';
const fixture=JSON.parse(readFileSync(new URL('./fixture.json',import.meta.url),'utf8'));
const out='artifacts/world-01';mkdirSync(out,{recursive:true});
const report={sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'static mesh pressure, original and explicit wide overview cameras; not a city implementation or physical iPhone',cases:[],errors:[],physicalIPhone:false,status:'OPEN'};
const flush=()=>writeFileSync(out+'/render.json',JSON.stringify(report,null,2));
let root=newHousehold('2026-12-01');root.calendar.anchorConfirmed=true;setHouseholdAutonomy(root,false);
const browser=await webkit.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await ctx.addInitScript(({key,record,tour})=>{
  localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');
  const apps=new Map();window.__worldProbeApps=apps;globalThis[Symbol.for('playcanvas.inspector')]={playcanvasApps:apps,register(app,info){apps.set(app,info)},unregister(app){apps.delete(app)}};
 },{key:SAVE_KEY,record:root,tour:UI_TOUR_STORAGE_KEY});
 const page=await ctx.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('crash',()=>report.errors.push('crash'));
 await page.goto('http://127.0.0.1:8765/?lot-e1=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:85000});
 const initial=await page.evaluate(async({fixture,key})=>{
  const pc=await import('/vendor/playcanvas.mjs');const app=[...window.__worldProbeApps.keys()][0];
  if(!app)throw Error('INVALID_HARNESS: engine inspector did not register live app');
  const stats=window.__LifeSimE1Stats?.();if(!(stats?.drawCallCount>0))throw Error('INVALID_HARNESS: no native draw calls');
  const sceneRoot=app.root,active=e=>{for(let p=e;p;p=p.parent)if(!p.enabled)return false;return true;};
  const source=[];
  for(const r of sceneRoot.findComponents('render')){
   if(!r.enabled||!active(r.entity))continue;
   let name='';for(let p=r.entity;p&&p!==sceneRoot;p=p.parent)name+=' '+p.name;
   const shell=/wall|floor|roof|ground|foundation|fascia|trim/i.test(name);
   const furniture=/F1 furniture|LOT-B[23]/.test(name);
   if(!shell&&!furniture)continue;
   for(const mi of r.meshInstances||[]){if(!mi.visible||mi.skinInstance||mi.morphInstance||!mi.mesh||!mi.material)continue;
    const node=mi.node;source.push({shell,mesh:mi.mesh,material:mi.material,pos:node.getPosition().clone(),rot:node.getRotation().clone(),scale:node.getWorldTransform().getScale()});}
  }
  if(!source.some(x=>x.shell)||!source.some(x=>!x.shell))throw Error('INVALID_HARNESS: no actual shell and furniture sources '+source.length);
  const all=fixture.districts.flatMap(d=>d.lots),home=all[0],neighbors=fixture.districts[0].lots.slice(1);
  const baseChildren=sceneRoot.children.length,baseAssets=app.assets.list().length,groups=new Map();let token=0;
  function clear(){for(const entity of groups.values())entity.destroy();groups.clear();}
  const cameras=sceneRoot.findComponents('camera').filter(c=>c.enabled&&active(c.entity));
  if(!cameras.length)throw Error('INVALID_HARNESS: no native camera');
  let overview=null, view='home';
  function setView(next){
   clear();
   if(overview){overview.destroy();overview=null;}
   for(const c of cameras)c.enabled=true;
   view=next;
   if(next==='overview'){
    for(const c of cameras)c.enabled=false;
    const minX=Math.min(...all.map(l=>l.x))-32,maxX=Math.max(...all.map(l=>l.x))+32;
    const minZ=Math.min(...all.map(l=>l.z))-32,maxZ=Math.max(...all.map(l=>l.z))+32;
    const halfHeight=Math.max((maxZ-minZ)/2,(maxX-minX)/2/(390/844))*1.12;
    overview=new pc.Entity('world-probe:overview-camera');sceneRoot.addChild(overview);
    overview.setPosition((minX+maxX)/2,200,(minZ+maxZ)/2);
    overview.setEulerAngles(-90,0,0);
    overview.addComponent('camera',{projection:pc.PROJECTION_ORTHOGRAPHIC,orthoHeight:halfHeight,nearClip:0.1,farClip:500,clearColor:new pc.Color(0.82,0.86,0.91)});
   }
  }
  function make(lot,full){
   const entity=new pc.Entity('world-probe:'+lot.id);sceneRoot.addChild(entity);groups.set(lot.id,entity);
   entity.setLocalPosition(lot.x,0,lot.z);entity.setLocalEulerAngles(0,-lot.yaw,0);
   for(const s of source){if(!full&&!s.shell)continue;const e=new pc.Entity('world-probe:mesh');entity.addChild(e);e.setLocalPosition(s.pos);e.setLocalRotation(s.rot);e.setLocalScale(s.scale);e.addComponent('render',{meshInstances:[new pc.MeshInstance(s.mesh,s.material,e)]});}
  }
  function stage(mode,t){if(t!==token)return false;clear();if(mode==='A')for(const lot of all.filter(l=>l.id!==home.id))make(lot,true);if(mode==='C')for(const lot of neighbors)make(lot,false);return true;}
  function snapshot(){return {rootChildren:sceneRoot.children.length,assets:app.assets.list().length,groups:groups.size,meshCount:[...groups.values()].reduce((n,g)=>n+g.children.length,0),drawCalls:app.stats.drawCallCount};}
  async function measure(mode){
   const t=++token;stage(mode,t);const samples=[];let frames=0,last=0;
   await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{app.off('frameend',onFrame);reject(Error('frame sample timeout '+mode))},45000);function onFrame(){const now=performance.now();if(frames>=8&&last)samples.push({intervalMs:now-last,engineFrameMs:app.stats.frameTime,drawCalls:app.stats.drawCallCount});last=now;frames++;if(samples.length===24){clearTimeout(timeout);app.off('frameend',onFrame);resolve();}}app.on('frameend',onFrame);});
   const result={mode,view,...snapshot(),samples};return result;
  }
  function cycle(){for(let i=0;i<20;i++){const old=++token;stage(i%2?'A':'C',old);const next=++token;stage('B',next);if(stage('A',old))throw Error('stale staging accepted');if(groups.size||sceneRoot.children.length!==baseChildren)throw Error('retained probe roots');}return snapshot();}
  window.__worldProbe={measure,cycle,clear,snapshot,setView};
  return {version:pc.version,baseChildren,baseAssets,sourceMeshCount:source.length,shellMeshCount:source.filter(x=>x.shell).length,stats,balance:JSON.parse(localStorage.getItem(key)).shop.credits};
 },{fixture,key:SAVE_KEY});
 report.initial=initial;flush();assert.equal(initial.version,'2.24.1');
 for(const view of ['home','overview']){
  await page.evaluate(view=>window.__worldProbe.setView(view),view);
  const orders=[['B','C','A'],['C','A','B'],['A','B','C']];
  for(let i=0;i<orders.length;i++)for(const mode of orders[i]){
   const row=await page.evaluate(mode=>window.__worldProbe.measure(mode),mode);assert.equal(row.samples.length,24);assert.ok(row.samples.every(s=>Number.isFinite(s.intervalMs)&&s.drawCalls>0));
   const arr=row.samples.map(s=>s.intervalMs).sort((a,b)=>a-b);row.p95Ms=arr[Math.ceil(arr.length*.95)-1];
   const draws=row.samples.map(s=>s.drawCalls).sort((a,b)=>a-b);row.medianDrawCalls=draws[Math.floor(draws.length/2)];
   report.cases.push(row);flush();
   if(view==='overview'&&i===0)await page.screenshot({path:out+'/overview-'+mode+'.png'});
  }
 }
 const med=mode=>{const values=report.cases.filter(r=>r.view==='overview'&&r.mode===mode).map(r=>r.medianDrawCalls).sort((a,b)=>a-b);return values[1]};
 report.overviewDrawCalls={A:med('A'),B:med('B'),C:med('C')};flush();
 if(!(med('A')>med('C')&&med('C')>med('B')))throw Error('INVALID_HARNESS: overview draw calls did not distinguish A/C/B '+JSON.stringify(report.overviewDrawCalls));
 await page.evaluate(()=>window.__worldProbe.setView('home'));
 report.cycle=await page.evaluate(()=>window.__worldProbe.cycle());assert.equal(report.cycle.groups,0);assert.equal(report.cycle.rootChildren,initial.baseChildren);assert.equal(report.cycle.assets,initial.baseAssets);
 const balance=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).shop.credits,SAVE_KEY);assert.equal(balance,initial.balance);assert.deepEqual(report.errors,[]);
 await page.screenshot({path:out+'/native-home.png'});report.status='PASS';console.log('WORLD_RENDER '+JSON.stringify({initial:report.initial,cases:report.cases.map(({samples,...x})=>x),cycle:report.cycle,status:report.status}));await ctx.close();
}catch(e){report.status=String(e).includes('INVALID_HARNESS')?'INVALID':'FAIL';report.error=String(e.stack||e);console.log('WORLD_RENDER_ERROR '+JSON.stringify(report));throw e;}finally{await browser.close();flush();}
