/** Actual same-origin owner/lab composition with service workers enabled.
 * Run only against the exact assembled candidate, never the owner's browser.
 * The separate renderer matrix qualifies WebGPU pixels; this suite qualifies
 * the new storage, lease, worker and navigation boundary on WebKit touch.
 */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {readableTime} from '../src/simulation.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {LAB_STORAGE_KEYS,LAB_SAVE_LOCK,LAB_PORTRAIT_DB,LAB_CAS_DB_PREFIX} from '../experiments/gfx-09/storage.mjs';

const engine=process.argv[2]||'webkit';assert.ok(['webkit','chromium'].includes(engine));
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const tree=execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();
assert.equal(head,process.env.GFX09_BOUND_SHA,'CI must bind this test to its exact checkout');
const manifest=JSON.parse(readFileSync('artifacts/gfx-09-publish/stage-manifest.json','utf8'));
assert.equal(manifest.schema,'lifesim-gfx09-publish-v1');
assert.equal(manifest.sourceHead,head);assert.equal(manifest.sourceTree,tree);
assert.match(manifest.buildId,/^[0-9a-f]{64}$/);
const origin='http://127.0.0.1:8765/lifesim-prototype/',labURL=new URL('gfx09/',origin).href;
const labPath=new URL(labURL).pathname,workerURL=new URL('sw.js',labURL).href;
const controlURL=new URL('__gfx09_control__.html',origin).href;
const key='lifesim.room01.v1',bound=key+'.population-v1',qa=key+'.mob-r4-qa';
const ownerKeys=Object.keys(LAB_STORAGE_KEYS),labKeys=Object.values(LAB_STORAGE_KEYS);
const ownerLock='lifesim:'+bound,modelPath='assets/characters/meshy-casual-v1.glb';
const modelURL=new URL(modelPath,origin).href,labModelURL=new URL(modelPath,labURL).href;
const modelCache='blins-models-v5-articulated-room';
const portraitDB='lifesim-registry-portraits';
const casDB='lifesim-cas-d5-35c87caa4c6122bcf2ca673ec6150827399bc48dbc1185c81f73e38f38ab4a04';
const out='artifacts/gfx-09-isolation';mkdirSync(out,{recursive:true});
const results=[];
const {readStoredPair}=await createNativeStorageReader();
const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));
setHouseholdAutonomy(seed,false);seed.shop.credits=54321;
const seedRaw=JSON.stringify(seed),memory=new Map([[key,seedRaw]]);
const prepared=openIndependentStorageSession({getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},key,bound,{allowPortableBackup:true});
assert.equal(prepared.status,'ready');assert.equal(prepared.write().ok,true);
const ownerSeed={
 [key]:seedRaw,[bound]:memory.get(bound),[qa]:'owner-diagnostic-sentinel',
 'lifesim.meshyVisual.v1':'meshy','blins.ui.tour.v1':'done',
 'blins.ui.hud.compact.v1':'compact','lifesim.ui.itemLabels.v1':'hidden'
};
const paused='furniture=qa&garden-start-paused=1&world-read=qa';
const browser=await (engine==='webkit'?webkit.launch():chromium.launch({args:[
 '--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'
]}));

function observe(ctx){
 const rows={errors:[],console:[],http:[],failed:[],requests:[],workers:[],expected:[]};
 const expectedConsole=new Map(),workers=[];
 ctx.on('page',page=>{
  page.on('pageerror',e=>rows.errors.push({url:page.url(),message:String(e)}));
  page.on('crash',()=>rows.errors.push({url:page.url(),message:'page-crash'}));
  page.on('dialog',dialog=>void dialog.accept());
  page.on('console',message=>{
   if(message.type()!=='error')return;
   const row={url:page.url(),message:message.text(),source:message.location().url};
   if(expectedConsole.get(page)?.(row))rows.expected.push(row);else rows.console.push(row);
  });
  page.on('request',request=>rows.requests.push({url:request.url(),type:request.resourceType()}));
  page.on('requestfailed',request=>rows.failed.push({url:request.url(),message:request.failure()?.errorText??''}));
  page.on('response',response=>{if(response.status()>=400)rows.http.push({url:response.url(),status:response.status()});});
  page.on('worker',worker=>{workers.push(worker);rows.workers.push(worker.url());});
 });
 return {rows,workers,expectedConsole,assertClean(){
  assert.deepEqual(rows.errors,[],'uncaught browser errors');
  assert.deepEqual(rows.console,[],'unexpected browser console errors');
  assert.deepEqual(rows.http,[],'unexpected HTTP failures');
 }};
}
async function newContext(){
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'allow'});
 await ctx.route(controlURL,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated CI control</title><link rel="icon" href="data:,">'}));
 await ctx.addInitScript(({labPath,ownerKeys,labKeys,portraitDB,casDB})=>{
  if(!location.pathname.startsWith(labPath))return;
  const owner=new Set(ownerKeys),lab=new Set(labKeys);
  const audit={ownerReads:[],ownerWrites:[],labWrites:[],db:[],clears:0};
  window.__gfx09StorageAudit=audit;
  for(const name of ['getItem','setItem','removeItem']){
   const original=Storage.prototype[name];
   Storage.prototype[name]=function(k,...args){
    if(this===window.localStorage){
     if(owner.has(String(k)))(name==='getItem'?audit.ownerReads:audit.ownerWrites).push({method:name,key:String(k)});
     if(name!=='getItem'&&lab.has(String(k)))audit.labWrites.push({method:name,key:String(k)});
    }
    return original.call(this,k,...args);
   };
  }
  const clear=Storage.prototype.clear;
  Storage.prototype.clear=function(){if(this===window.localStorage)audit.clears++;return clear.call(this);};
  const open=IDBFactory.prototype.open;
  IDBFactory.prototype.open=function(name,...args){
   if(String(name)===portraitDB||String(name)===casDB)audit.db.push(String(name));
   return open.call(this,name,...args);
  };
 },{labPath,ownerKeys,labKeys,portraitDB,casDB});
 return ctx;
}
async function prepareOwner(ctx){
 const control=await ctx.newPage();await control.goto(controlURL);
 await control.evaluate(async({ownerSeed,portraitDB,casDB,modelCache,origin})=>{
  for(const [k,v] of Object.entries(ownerSeed))localStorage.setItem(k,v);
  async function create(name,store,keyPath,value,key){
   const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open(name,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(store,keyPath?{keyPath}:undefined);
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
   });
   await new Promise((resolve,reject)=>{
    const tx=db.transaction(store,'readwrite'),object=tx.objectStore(store);
    keyPath?object.put(value):object.put(value,key);
    tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);
   });db.close();
  }
  await create(portraitDB,'images','key',{key:'__gfx09-owner-portrait__',url:'data:image/jpeg;base64,AQID',at:1});
  await create(casDB,'bytes',null,new Uint8Array([19,37,61,97]).buffer,'__gfx09-owner-bytes__');
  await (await caches.open(modelCache)).put(new URL('__gfx09_owner_cache__.bin',origin),new Response(new Uint8Array([13,29,53]),{headers:{'Content-Type':'application/octet-stream'}}));
  await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
 },{ownerSeed,portraitDB,casDB,modelCache,origin});
 await control.waitForFunction(url=>navigator.serviceWorker.controller?.scriptURL===url,new URL('sw.js',origin).href,{timeout:15000});
 return control;
}
async function ownerSnapshot(page){
 return page.evaluate(async({ownerKeys})=>{
  const hex=buffer=>Array.from(new Uint8Array(buffer),n=>n.toString(16).padStart(2,'0')).join('');
  const hash=async buffer=>hex(await crypto.subtle.digest('SHA-256',buffer));
  async function value(v){
   if(v===null||typeof v!=='object')return v;
   if(v instanceof ArrayBuffer)return {kind:'ArrayBuffer',bytes:v.byteLength,sha256:await hash(v)};
   if(ArrayBuffer.isView(v))return {kind:v.constructor.name,bytes:v.byteLength,sha256:await hash(v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength))};
   if(v instanceof Blob)return {kind:'Blob',type:v.type,bytes:v.size,sha256:await hash(await v.arrayBuffer())};
   if(v instanceof Date)return {kind:'Date',value:v.toISOString()};
   if(Array.isArray(v))return Promise.all(v.map(value));
   const out={};for(const k of Object.keys(v).sort())out[k]=await value(v[k]);return out;
  }
  async function database(info){
   const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(info.name);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onupgradeneeded=()=>{r.transaction.abort();reject(Error('Unexpected database creation during snapshot'));};});
   try{
    const stores={};
    for(const name of Array.from(db.objectStoreNames).sort()){
     const raw=await new Promise((resolve,reject)=>{
      const tx=db.transaction(name,'readonly'),s=tx.objectStore(name),rows=[];
      const request=s.openCursor();request.onsuccess=()=>{const cursor=request.result;if(cursor){rows.push([cursor.key,cursor.value]);cursor.continue();}};
      tx.oncomplete=()=>resolve({keyPath:s.keyPath,autoIncrement:s.autoIncrement,indexes:Array.from(s.indexNames).sort(),rows});
      tx.onerror=tx.onabort=()=>reject(tx.error);
     });stores[name]=await value(raw);
    }
    return {name:info.name,version:db.version,stores};
   }finally{db.close();}
  }
  if(typeof indexedDB.databases!=='function')throw Error('Database inventory unavailable');
  const inventory=(await indexedDB.databases()).filter(d=>!d.name.startsWith('lifesim-gfx09-lab-v1-')).sort((a,b)=>a.name.localeCompare(b.name));
  const databases=[];for(const info of inventory)databases.push(await database(info));
  const cacheStorage=[];
  for(const name of (await caches.keys()).sort()){
   const cache=await caches.open(name),entries=[];
   for(const request of await cache.keys()){
    const response=await cache.match(request);if(!response)throw Error('Missing cache entry during snapshot');
    const bytes=await response.arrayBuffer();
    entries.push({url:request.url,method:request.method,status:response.status,headers:Array.from(response.headers).sort(),bytes:bytes.byteLength,sha256:await hash(bytes)});
   }
   entries.sort((a,b)=>a.url.localeCompare(b.url));cacheStorage.push({name,entries});
  }
  return {storage:Object.fromEntries(ownerKeys.map(k=>[k,localStorage.getItem(k)])),databases,cacheStorage};
 },{ownerKeys});
}
const unchanged=(before,after)=>assert.deepEqual(after,before,'laboratory changed owner storage, database or cache');
const summary=s=>({keys:Object.keys(s.storage).length,databases:s.databases.map(d=>({name:d.name,stores:Object.keys(d.stores)})),caches:s.cacheStorage.map(c=>({name:c.name,entries:c.entries.length,bytes:c.entries.reduce((n,r)=>n+r.bytes,0)}))});
async function audit(page,{noSaveWrites=false}={}){
 const rows=await page.evaluate(()=>window.__gfx09StorageAudit);
 assert.ok(rows,'lab audit installed');assert.deepEqual(rows.ownerReads,[],'lab read an owner key');
 assert.deepEqual(rows.ownerWrites,[],'lab wrote an owner key');assert.deepEqual(rows.db,[],'lab opened an owner database');assert.equal(rows.clears,0);
 if(noSaveWrites)assert.deepEqual(rows.labWrites.filter(r=>[LAB_STORAGE_KEYS[key],LAB_STORAGE_KEYS[bound],LAB_STORAGE_KEYS[qa]].includes(r.key)),[],'denied session wrote a lab save');
 return rows;
}
async function ready(page,{lab=true}={}){
 if(lab){
  await page.waitForFunction(()=>window.__GFX09Lab?.().state==='running',null,{timeout:30000});
  const r=await page.evaluate(()=>__GFX09Lab());
  assert.equal(r.build,manifest.buildId);assert.equal(r.controller,workerURL);assert.equal(r.scope,labURL);assert.equal(r.gameStarted,true);assert.equal(r.failure,null);
 }
 const readySnapshot=await page.waitForFunction(()=>{
  const loading=document.getElementById('loading');
  if(loading===null||loading.hidden!==true||window.__LifeSimWorldReadQA?.status().ready!==true)return false;
  // Capture controls at first readiness, without polling until their labels pass.
  const root=JSON.parse(__LifeSimWorldReadQA.rootBytes());
  return {paused:root.paused,minutes:root.minutes,speed:root.speed,autonomy:root.autonomy.enabled,
   pause:document.getElementById('pause-btn').getAttribute('aria-label'),icon:document.getElementById('pause-icon').textContent,
   speedLabel:document.getElementById('speed-btn').textContent,clock:document.getElementById('time-label').textContent,
   autoPressed:document.getElementById('auto-btn').getAttribute('aria-pressed')};
 },null,{timeout:120000});
 const firstReady=await readySnapshot.jsonValue();await readySnapshot.dispose();
 if(lab){
  const r=await page.evaluate(()=>__GFX09Lab());
  assert.equal(r.state,'running');assert.equal(r.build,manifest.buildId);assert.equal(r.controller,workerURL);assert.equal(r.scope,labURL);assert.equal(r.gameStarted,true);assert.equal(r.failure,null);
 }
 const s=await page.evaluate(()=>__LifeSimWorldReadQA.status());assert.ok(s.lease&&s.adopted&&!s.locked);
 if(await page.locator('#tour-skip').isVisible())await page.locator('#tour-skip').tap();
 return {...s,firstReady};
}
async function menu(page){if(!await page.locator('#save-btn').isVisible())await page.locator('#view-toggle').tap();}
async function save(page){
 await menu(page);await page.locator('#save-btn').tap();await page.locator('#save-btn').waitFor({state:'hidden',timeout:10000});
 // The manual save's success toast is itself a household notification. Flush
 // that final receipt through the existing silent lifecycle handler before an
 // exact byte comparison. A synthetic event does not retire the actual lease.
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
}
async function pauseAndDisableAutonomy(page){
 if(await page.locator('#pause-btn').getAttribute('aria-label')==='Пауза')await page.locator('#pause-btn').tap();
 assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'Продолжить');
 if(await page.locator('#auto-btn').getAttribute('aria-pressed')==='true'){
  // Autonomy belongs to the ordinary game menu, which starts closed after
  // backend navigation. Open it through its visible control before tapping.
  await menu(page);await page.locator('#auto-btn').tap();
 }
 assert.equal(await page.locator('#auto-btn').getAttribute('aria-pressed'),'false');
}
async function leaseHeld(page,name){assert.equal(await page.evaluate(name=>navigator.locks.request(name,{ifAvailable:true,mode:'exclusive'},lock=>Boolean(lock)),name),false,'required exclusive lease is held: '+name);}
async function readLab(page){
 const [raw,outer]=await page.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key:LAB_STORAGE_KEYS[key],bound:LAB_STORAGE_KEYS[bound]});
 return {raw,outer,...readStoredPair(raw,outer)};
}
async function denied(page,reason){
 await page.locator('#city-save-recovery').waitFor({state:'visible',timeout:30000});
 const code=await page.locator('.city-recovery-code').innerText();
 assert.match(code,new RegExp('save-lease-'+reason));
 assert.equal(await page.evaluate(()=>typeof window.__LifeSimWorldReadQA),'undefined','denied startup creates no playable root or reader');
 assert.equal(await page.locator('#city-recovery-export').isVisible(),true);
 assert.equal(await page.locator('#startup-retry').isVisible(),true);
 return code;
}
async function labLayout(page,label){
 const layout=await page.evaluate(()=>{
  const box=id=>document.getElementById(id).getBoundingClientRect().toJSON();
  const bar=box('gfx09-bar'),button=box('gfx09-details'),shell=document.querySelector('.app-shell').getBoundingClientRect().toJSON();
  const hit=document.elementFromPoint(button.x+button.width/2,button.y+button.height/2)?.closest('button')?.id;
  return {width:innerWidth,height:innerHeight,bar,button,shell,hit};
 });
 assert.ok(layout.button.height>=44&&layout.button.width>=44);assert.equal(layout.hit,'gfx09-details');
 assert.ok(layout.bar.bottom<=layout.shell.top+1,'lab chrome must not cover the game shell');
 assert.ok(layout.shell.bottom<=layout.height+1&&layout.button.right<=layout.width+1);
 await page.screenshot({path:`${out}/${engine}-${label}.png`});return layout;
}
async function runCase(name,operation){
 const ctx=await newContext(),observed=observe(ctx);const started=Date.now();
 try{
  const receipt=await operation(ctx,observed);observed.assertClean();
  const result={name,ok:true,ms:Date.now()-started,...receipt};results.push(result);console.log('GFX09_ISOLATION_PASS',JSON.stringify(result));
 }catch(error){
  const result={name,ok:false,ms:Date.now()-started,error:String(error),stack:error?.stack};results.push(result);
  console.error('GFX09_ISOLATION_FAIL',JSON.stringify(result));
  for(const [i,page] of ctx.pages().entries())await page.screenshot({path:`${out}/${engine}-${name}-failure-${i}.png`}).catch(e=>{observed.rows.errors.push({url:page.url(),message:'failure-screenshot: '+String(e)});});
 }finally{
  writeFileSync(`${out}/${engine}-${name}-receipts.json`,JSON.stringify(observed.rows,null,2));await ctx.close();
 }
}

try{
 await runCase('owner-lab-roundtrip',async(ctx,observed)=>{
  const owner=await prepareOwner(ctx);
  // Meaningful negative control for the exact owner-byte detector, before the
  // real owner game takes its lease. The fixture belongs only to this context.
  const pristine=await ownerSnapshot(owner);
  await owner.evaluate(k=>localStorage.setItem(k,'deliberately-unscoped-negative-control'),qa);
  const changed=await ownerSnapshot(owner);assert.throws(()=>unchanged(pristine,changed),assert.AssertionError);
  await owner.evaluate(({k,v})=>localStorage.setItem(k,v),{k:qa,v:ownerSeed[qa]});unchanged(pristine,await ownerSnapshot(owner));
  await owner.goto(origin+'?'+paused,{waitUntil:'domcontentloaded'});await ready(owner,{lab:false});
  await owner.waitForLoadState('networkidle',{timeout:120000});await save(owner);await leaseHeld(owner,ownerLock);
  assert.equal(await owner.evaluate(name=>navigator.locks.request(name,{ifAvailable:true},lock=>Boolean(lock)),LAB_SAVE_LOCK),true,'lab lease is distinct from active owner');
  async function clearColdModel(){await owner.evaluate(async({modelCache,modelURL})=>{
   const cache=await caches.open(modelCache),path=new URL(modelURL).pathname;
   for(const request of await cache.keys())if(new URL(request.url).pathname===path)await cache.delete(request);
  },{modelCache,modelURL});}
  await clearColdModel();const cold=await ownerSnapshot(owner);
  // The actual production worker must populate a cold model cache. This is
  // the negative control the later laboratory load is required not to repeat.
  await owner.evaluate(async url=>{const r=await fetch(url);if(!r.ok)throw Error('Production negative-control model fetch failed');await r.arrayBuffer();},modelURL);
  await owner.waitForFunction(async({name,url})=>Boolean(await (await caches.open(name)).match(url,{ignoreSearch:true})),{name:modelCache,url:modelURL},{timeout:10000});
  const cacheChanged=await ownerSnapshot(owner);assert.throws(()=>unchanged(cold,cacheChanged),assert.AssertionError);
  await clearColdModel();
  const baseline=await ownerSnapshot(owner);unchanged(cold,baseline);
  assert.deepEqual(await owner.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[LAB_STORAGE_KEYS[key],LAB_STORAGE_KEYS[bound]]),[null,null]);
  const page=await ctx.newPage();await page.goto(labURL+'?gfx09=webgl2&'+paused,{waitUntil:'domcontentloaded'});await ready(page);await leaseHeld(page,LAB_SAVE_LOCK);await leaseHeld(page,ownerLock);
  assert.equal((await page.evaluate(()=>__GFX09())).actual,'webgl2');
  await save(page);let state=await readLab(page);assert.equal(state.format,'city');assert.equal(state.raw,null,'fresh lab retains no legacy source');assert.equal(typeof state.outer,'string');assert.deepEqual(residentIdsForSimulation(state.root),['alex','mira']);
  assert.equal(state.root.selectedSim,'alex');assert.notEqual(state.root.shop.credits,54321,'fresh lab must not adopt owner household');
  assert.ok(observed.rows.requests.some(r=>new URL(r.url).pathname===new URL(labModelURL).pathname),'real lab boot requested the cold shared model');
  unchanged(baseline,await ownerSnapshot(owner));await audit(page);
  const layout390=await labLayout(page,'lab-390');await page.setViewportSize({width:320,height:568});
  const layout320=await labLayout(page,'lab-320');await page.setViewportSize({width:390,height:844});
  await page.locator('#pick-mira').tap();await save(page);state=await readLab(page);assert.equal(state.root.selectedSim,'mira');
  await audit(page);await page.reload({waitUntil:'domcontentloaded'});await ready(page);assert.equal((await readLab(page)).root.selectedSim,'mira');
  // A real owner write raises a foreign storage event. It must not retire the
  // lab's independently held writer or copy the owner's selected state.
  const labBeforeOwner=await readLab(page);await owner.locator('#pick-mira').tap();await save(owner);
  const nextBaseline=await ownerSnapshot(owner);
  assert.notEqual(nextBaseline.storage[bound],baseline.storage[bound]);
  unchanged({...baseline,storage:{...baseline.storage,[bound]:nextBaseline.storage[bound]}},nextBaseline);
  const labAfterOwner=await readLab(page);
  assert.deepEqual({raw:labAfterOwner.raw,outer:labAfterOwner.outer,layout:labAfterOwner.layout},{raw:labBeforeOwner.raw,outer:labBeforeOwner.outer,layout:labBeforeOwner.layout},'owner write changed laboratory bytes or strict native state');
  assert.equal((await ready(page)).locked,false);await save(page);
  const duplicate=await ctx.newPage();
  await duplicate.goto(labURL+'?gfx09=webgl2&'+paused,{waitUntil:'domcontentloaded'});
  await denied(duplicate,'busy');
  await duplicate.evaluate(()=>window.dispatchEvent(new Event('pagehide')));await audit(duplicate,{noSaveWrites:true});await duplicate.close();
  unchanged(nextBaseline,await ownerSnapshot(owner));await audit(page);
  await page.locator('#gfx09-details').tap();await page.locator('#gfx09-dialog[open]').waitFor();
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:45000}),page.locator('#gfx09-webgpu').tap()]);
  await ready(page);const backend=await page.evaluate(()=>__GFX09());assert.equal(backend.requested,'webgpu');
  if(engine==='webkit'){assert.equal(backend.actual,'webgl2');assert.equal(backend.fallback,true);assert.match(await page.locator('#gfx09-state').innerText(),/WebGL 2.*резерв/);}
  assert.equal((await readLab(page)).root.selectedSim,'mira');await audit(page);
  // Leave the clock-control route through ordinary navigation. The adopted
  // city checkpoint preserves pause and already owns the native registry.
  await pauseAndDisableAutonomy(page);await save(page);await audit(page);
  const navigationCheckpoint=await readLab(page);assert.equal(navigationCheckpoint.format,'city');
  const normal=new URL(page.url());normal.searchParams.delete('furniture');normal.searchParams.delete('garden-start-paused');
  await page.goto(normal.href,{waitUntil:'domcontentloaded'});const resumed=await ready(page);
  const adopted=await readLab(page);assert.equal(adopted.format,'city');assert.equal(adopted.root.paused,true);
  assert.equal(adopted.root.minutes,navigationCheckpoint.root.minutes,'paused navigation preserves the durable clock');
  const pauseReady=resumed.firstReady;
  assert.equal(pauseReady.paused,true,'first ready observation retains live native pause');
  assert.equal(pauseReady.minutes,adopted.root.minutes,'no clock advance before readiness');
  assert.equal(pauseReady.pause,'Продолжить');assert.equal(pauseReady.icon,'▶');
  assert.equal(pauseReady.speed,adopted.root.speed);assert.equal(pauseReady.speedLabel,adopted.root.speed+'×');
  assert.equal(pauseReady.autonomy,false);assert.equal(pauseReady.autoPressed,'false');
  assert.equal(pauseReady.clock,readableTime(adopted.root.minutes).time,'clock HUD matches the adopted native root at readiness');
  assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'Продолжить');
  const pauseFrames=await page.evaluate(async()=>{
   const frames=[];
   for(let i=0;i<4;i++){
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const root=JSON.parse(__LifeSimWorldReadQA.rootBytes());
    frames.push({paused:root.paused,minutes:root.minutes,label:document.getElementById('pause-btn').getAttribute('aria-label'),clock:document.getElementById('time-label').textContent});
   }
   return frames;
  });
  for(const frame of pauseFrames){assert.equal(frame.paused,true);assert.equal(frame.minutes,pauseReady.minutes,'paused live clock stays fixed across rendered frames');assert.equal(frame.label,'Продолжить');assert.equal(frame.clock,pauseReady.clock);}
  assert.equal(await page.locator('#auto-btn').getAttribute('aria-pressed'),'false');await save(page);
  // Open the existing city registry and native Studio through player controls.
  const registryURL=page.url();await menu(page);await page.locator('#menu-cas-create-btn').tap();
  await page.locator('#cas-create-dialog[open]').waitFor();
  assert.equal(page.url(),registryURL,'adopted city opens CAS without activation navigation');
  assert.equal((await readLab(page)).format,'city');await page.locator('#cas-new').tap();
  await page.waitForFunction(()=>document.querySelector('#cas-studio-native[open] .studio-status')?.textContent==='Модель готова'&&!document.getElementById('studio-first-name')?.disabled,null,{timeout:150000});
  await page.screenshot({path:`${out}/${engine}-native-studio.png`});
  const nativeWorker=observed.workers.findLast(w=>new URL(w.url()).pathname===labPath+'a5-preview/editor-body-worker.mjs');assert.ok(nativeWorker,'native Studio created its lab worker');
  const workerReceipt=await nativeWorker.evaluate(async({url,build})=>{const r=await fetch(url,{method:'HEAD'});return {url:location.href,status:r.status,responseURL:r.url,build:r.headers.get('x-gfx09-build'),expectedBuild:build};},{url:labModelURL,build:manifest.buildId});
  assert.equal(workerReceipt.status,200);assert.equal(workerReceipt.responseURL,labModelURL);assert.equal(workerReceipt.build,manifest.buildId);
  await page.locator('#studio-native-close').tap();await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:30000});
  await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();await audit(page);unchanged(nextBaseline,await ownerSnapshot(owner));
  // The retained real iframe editor is another executable realm. Exercise one
  // model-ready cycle to prove its URL, worker and data scope, then cancel.
  const legacy=new URL(page.url());legacy.searchParams.set('cas-studio','legacy');
  await page.goto(legacy.href,{waitUntil:'domcontentloaded'});await ready(page);await menu(page);await page.locator('#menu-cas-create-btn').tap();
  await page.locator('#cas-create-dialog[open]').waitFor();await page.locator('#cas-new').tap();await page.locator('#cas-first-name').fill('Проверка изоляции');await page.locator('#cas-next').tap();
  await page.locator('#cas-real-preview').waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.getElementById('cas-next')?.disabled&&document.querySelectorAll('#cas-asset-list [data-status="done"],#cas-asset-list [data-status="cached"]').length>0,null,{timeout:150000});
  const frame=page.frames().find(f=>new URL(f.url()).pathname===labPath+'a5-preview/editor.html');assert.ok(frame);
  const iframeReceipt=await frame.evaluate(()=>({url:location.href,controller:navigator.serviceWorker.controller?.scriptURL,ready:window.labReady===true}));
  assert.equal(iframeReceipt.controller,workerURL);assert.equal(iframeReceipt.ready,true);await audit(frame);await audit(page);
  await page.screenshot({path:`${out}/${engine}-legacy-iframe.png`});
  await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();await page.locator('#cas-real-preview').waitFor({state:'detached'});
  const databases=await owner.evaluate(()=>indexedDB.databases());assert.ok(databases.some(d=>d.name.startsWith(LAB_CAS_DB_PREFIX)),'actual lab CAS cache exists');
  assert.ok(databases.every(d=>![portraitDB,casDB].includes(d.name)||nextBaseline.databases.some(b=>b.name===d.name)));
  unchanged(nextBaseline,await ownerSnapshot(owner));await leaseHeld(owner,ownerLock);await leaseHeld(page,LAB_SAVE_LOCK);await audit(page);
  assert.ok(observed.rows.workers.length>0&&observed.rows.workers.every(url=>new URL(url).pathname.startsWith(labPath)),'all actually created workers remain under lab scope');
  assert.equal(await owner.evaluate(()=>navigator.serviceWorker.controller.scriptURL),new URL('sw.js',origin).href);
  // The actual return button must preserve the project prefix and release only
  // the laboratory writer. The still-open owner correctly denies this second
  // ordinary entry instead of letting the lab's grant authorize a root write.
  await page.addInitScript(({rootPath,keys})=>{
   if(location.pathname!==rootPath)return;
   const writes=[];window.__gfx09DeniedReturnWrites=writes;
   for(const name of ['setItem','removeItem']){
    const original=Storage.prototype[name];
    Storage.prototype[name]=function(k,...args){if(this===localStorage&&keys.includes(String(k)))writes.push({method:name,key:String(k)});return original.call(this,k,...args);};
   }
   const clear=Storage.prototype.clear;Storage.prototype.clear=function(){if(this===localStorage)writes.push({method:'clear'});return clear.call(this);};
  },{rootPath:new URL(origin).pathname,keys:[...ownerKeys,...labKeys]});
  await page.locator('#gfx09-details').tap();
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:45000}),page.locator('#gfx09-home').tap()]);
  assert.equal(page.url(),origin);await denied(page,'busy');
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.deepEqual(await page.evaluate(()=>window.__gfx09DeniedReturnWrites),[],'denied ordinary entry wrote owner or laboratory storage');
  assert.equal(await page.evaluate(()=>typeof window.__GFX09Lab),'undefined');
  assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL),new URL('sw.js',origin).href);
  assert.equal(await owner.evaluate(name=>navigator.locks.request(name,{ifAvailable:true},lock=>Boolean(lock)),LAB_SAVE_LOCK),true,'lab grant released on actual return');
  unchanged(nextBaseline,await ownerSnapshot(owner));
  return {head,tree,build:manifest.buildId,owner:summary(nextBaseline),negativeControls:['unscoped-owner-write','production-cold-model-cache'],labSaved:true,reloaded:true,duplicateDenied:true,returnedHome:true,backend,layout390,layout320,pauseReady,pauseFrames,workerReceipt,iframeReceipt,portraitDatabase:LAB_PORTRAIT_DB};
 });

 for(const fault of ['sw-unavailable','wrong-handshake','locks-unavailable'])await runCase(fault,async(ctx,observed)=>{
  const control=await prepareOwner(ctx),before=await ownerSnapshot(control);
  await ctx.addInitScript(({labPath,fault})=>{
   if(!location.pathname.startsWith(labPath))return;
   if(fault==='sw-unavailable')Object.defineProperty(navigator,'serviceWorker',{value:undefined,configurable:true});
   if(fault==='locks-unavailable')Object.defineProperty(navigator,'locks',{value:undefined,configurable:true});
   if(fault==='wrong-handshake'){
    window.__gfx09WrongAcks=0;const post=ServiceWorker.prototype.postMessage;
    ServiceWorker.prototype.postMessage=function(message,transfer){
     if(message?.type==='gfx09-handshake'){
      window.__gfx09WrongAcks++;transfer[0].postMessage({type:'gfx09-ready',build:'wrong-build',scope:new URL('./',location.href).href});return;
     }
     return post.call(this,message,transfer);
    };
   }
  },{labPath,fault});
  const page=await ctx.newPage();
  await page.goto(labURL+'?gfx09=webgl2&'+paused,{waitUntil:'domcontentloaded'});
  if(fault==='locks-unavailable'){
   await denied(page,'unavailable');
  }else{
   await page.waitForFunction(()=>window.__GFX09Lab?.().state==='blocked',null,{timeout:25000});
   const receipt=await page.evaluate(()=>__GFX09Lab());assert.equal(receipt.gameStarted,false);
   assert.equal(receipt.failure,fault==='sw-unavailable'?'service-worker-unavailable':'worker-build-mismatch');
   if(fault==='wrong-handshake')assert.ok(await page.evaluate(()=>__gfx09WrongAcks>0));
   assert.equal(await page.evaluate(()=>typeof window.__GFX09),'undefined');
   // Stylesheets are static presentation resources, including settings CSS.
   // The barrier must still deny every executable source-module request.
   assert.ok(!observed.rows.requests.some(r=>{
    const path=new URL(r.url).pathname;
    return path.startsWith(labPath+'src/')&&(r.type==='script'||/\.(?:mjs|js)$/.test(path));
   }),'barrier denied the game module graph');
   assert.equal(await page.locator('#gfx09-dialog').getAttribute('open'),'');assert.equal(await page.locator('#gfx09-retry').isVisible(),true);
  }
  assert.ok(!observed.rows.requests.some(r=>/\.(glb|gltf)(?:\?|$)/.test(r.url)),'denied boot requested no game models');
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));await audit(page,{noSaveWrites:true});
  unchanged(before,await ownerSnapshot(control));
  assert.deepEqual(await control.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[LAB_STORAGE_KEYS[key],LAB_STORAGE_KEYS[bound]]),[null,null]);
  assert.equal(await control.evaluate(()=>navigator.serviceWorker.controller.scriptURL),new URL('sw.js',origin).href);
  await page.screenshot({path:`${out}/${engine}-${fault}.png`});
  return {owner:summary(before),zeroSaveWrites:true,gameModelsRequested:0,failure:fault==='locks-unavailable'?await page.locator('.city-recovery-code').innerText():await page.evaluate(()=>__GFX09Lab().failure)};
 });
}finally{
 writeFileSync(`${out}/${engine}-summary.json`,JSON.stringify({head,tree,build:manifest.buildId,baseURL:origin,engine,version:browser.version(),results},null,2));
 await browser.close();
}
assert.ok(results.length===4&&results.every(r=>r.ok),'GFX-09 isolation cases failed: '+results.filter(r=>!r.ok).map(r=>r.name).join(', '));
console.log('GFX09_ISOLATION_COMPLETE',JSON.stringify({head,tree,engine,cases:results.length,failures:0}));

