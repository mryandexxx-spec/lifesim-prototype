/** Ordinary-entry renderer qualification on the exact assembled Pages tree.
 * Software Chromium/WebKit evidence, not physical iPhone, installed PWA,
 * performance, heat, or seamless native GPU recovery qualification.
 */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium,webkit} from 'playwright';
import jpeg from 'jpeg-js';
import {gfx09Fixture} from './gfx-09-fixture.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';

const ORIGIN='http://127.0.0.1:8765/lifesim-prototype/';
const URL_MAIN=ORIGIN+'?world-read=qa&furniture=qa&garden-start-paused=1#room';
const OUT='artifacts/gfx-09-main',PREF='lifesim.graphics.v1';
const KEY='lifesim.room01.v1',BOUND=KEY+'.population-v1',DIAGNOSTIC=KEY+'.mob-r4-qa';
const INJECTED='GFX09 main injected requestAdapter rejection';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const {readStoredPair}=await createNativeStorageReader();
const seed=gfx09Fixture(4,720),memory=new Map([[KEY,seed.raw]]);
const prepared=openIndependentStorageSession({getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)},KEY,BOUND);
assert.equal(prepared.status,'ready',prepared.reason);assert.equal(prepared.write().ok,true);
const initialPair=[seed.raw,memory.get(BOUND)];
const chromiumArgs=['--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader',
 '--enable-features=Vulkan,CDPScreenshotNewSurface','--use-angle=swiftshader','--use-vulkan=swiftshader',
 '--disable-vulkan-surface','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
 '--hide-scrollbars','--mute-audio',
 '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'];
mkdirSync(OUT,{recursive:true});
const report={schema:'lifesim-gfx09-main-browser-v1',status:'running',physicalDevice:false,
 performanceQualification:false,installedPwa:false,seamlessGpuRecovery:false,
 scope:'ordinary settings, verified owner checkpoint, CAS readback, native loss and explicit safe restart',
 source:null,fixtures:{sourceSha256:sha(seed.raw),residentIds:seed.ids},cases:[],errors:[]};
const saveReport=()=>writeFileSync(OUT+'/browser-report.json',JSON.stringify(report,null,2)+'\n');
const digestPair=pair=>pair.map(value=>value===null?null:{bytes:Buffer.byteLength(value),sha256:sha(value)});
async function bounded(promise,ms,label){
 let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error(label+' deadline exceeded')),ms);
 })]);}finally{clearTimeout(timer);}
}
async function qualifySource(){
 const head=git('rev-parse','HEAD'),tree=git('rev-parse','HEAD^{tree}');
 assert.equal(head,process.env.GFX09_BOUND_SHA,'test must bind the exact checked-out candidate');
 const manifest=JSON.parse(readFileSync('artifacts/gfx-09-publish/stage-manifest.json','utf8'));
 assert.equal(manifest.sourceHead,head);assert.equal(manifest.sourceTree,tree);
 const files={};
 for(const path of ['index.html','styles.css','src/game.js','src/graphics-runtime.mjs','src/graphics-settings.mjs','src/graphics-settings.css',
  'src/cas-portrait-capture.mjs','src/cas-studio-host.mjs','src/cas-studio-preview.mjs','vendor/playcanvas.mjs']){
  const bytes=readFileSync('site/'+path),expected={sha256:sha(bytes),bytes:bytes.length};
  assert.deepEqual(manifest.baselineFiles[path],expected,'unchanged assembled original: '+path);
  const response=await fetch(ORIGIN+path,{signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,200,path);
  const served=Buffer.from(await response.arrayBuffer());
  assert.deepEqual({sha256:sha(served),bytes:served.length},expected,'served actual Pages source: '+path);
  files[path]=expected;
 }
 const index=readFileSync('site/index.html','utf8');
 const imports=JSON.parse(index.match(/<script type="importmap">\s*([\s\S]*?)<\/script>/)[1]).imports;
 const closure={};
 for(const name of ['graphics-runtime.mjs','graphics-settings.mjs','cas-portrait-capture.mjs','cas-studio-host.mjs','cas-studio-preview.mjs']){
  const key='./src/'+name,url=new URL(imports[key],ORIGIN);
  assert.ok(url.searchParams.get('v'),'versioned actual main module '+key);
  const response=await fetch(url,{signal:AbortSignal.timeout(30000)});assert.equal(response.status,200);
  const bytes=Buffer.from(await response.arrayBuffer());assert.equal(sha(bytes),files['src/'+name].sha256);
  closure[key]={url:url.href,sha256:sha(bytes)};
 }
 assert.equal(imports['./src/cas-portrait-capture.mjs?v=portrait3'],imports['./src/cas-portrait-capture.mjs']);
 const css=index.match(/href="([^\"]*src\/graphics-settings\.css\?[^\"]+)"/);assert.ok(css);
 const cssResponse=await fetch(new URL(css[1],ORIGIN),{signal:AbortSignal.timeout(30000)});assert.equal(cssResponse.status,200);
 assert.equal(sha(Buffer.from(await cssResponse.arrayBuffer())),files['src/graphics-settings.css'].sha256);
 report.source={head,tree,files,closure,css:css[1],buildId:manifest.buildId};saveReport();
}
async function instrument(ctx,row){
 // Test-only capture around the unchanged factory result. No production global
 // and no replacement graphics device, save writer, render or lifecycle event.
 await ctx.route('**/src/graphics-runtime.mjs*',async route=>{
  const response=await route.fetch(),source=await response.text();
  const anchor='return Object.freeze({Application,device,receipt,disposeUnclaimed});';
  assert.equal(source.split(anchor).length,2,'one real graphics factory return');
  const added=[
   'const prepared=Object.freeze({Application,device,receipt,disposeUnclaimed});',
   'window.__gfxMainPrepared=prepared;',
   'const native=device.wgpu;',
   'const evidence=window.__gfxMainNative={original:native??null,lost:[],engine:[],errors:[],atLoss:null};',
   "for(const name of ['devicelost','devicerestored','devicerestorefailed'])device.on(name,()=>evidence.engine.push({kind:name,t:performance.now()}));",
   'if(native){native.lost.then(info=>{',
   'if(info.reason!=="destroyed")evidence.atLoss={pair:[localStorage.getItem("lifesim.room01.v1"),localStorage.getItem("lifesim.room01.v1.population-v1")],writeIndex:window.__gfxMainAudit.writes.length};',
   'evidence.lost.push({reason:info.reason,message:info.message,t:performance.now()});});',
   "native.addEventListener('uncapturederror',event=>evidence.errors.push(String(event.error)));}",
   'return prepared;'
  ].join('\n');
  const body=source.replace(anchor,added);
  row.inspectors.push({path:'src/graphics-runtime.mjs',originalSha256:sha(source),instrumentedSha256:sha(body)});
  await route.fulfill({response,body});
 });
 await ctx.route('**/src/cas-studio-host.mjs*',async route=>{
  const response=await route.fetch(),source=await response.text();
  const expression=/ return Object\.freeze\(\{open,[^\n]+\}\);/g;
  const matches=[...source.matchAll(expression)];assert.equal(matches.length,1,'one host public return');
  const original=matches[0][0],body=source.replace(original,
   original.replace('return Object.freeze','const api=Object.freeze')+
   '\n window.__gfxMainStudio=api;\n return api;');
  row.inspectors.push({path:'src/cas-studio-host.mjs',originalSha256:sha(source),instrumentedSha256:sha(body)});
  await route.fulfill({response,body});
 });
}
function observe(ctx,row){
 ctx.on('page',page=>{
  page.on('pageerror',error=>row.errors.push(String(error)));
  page.on('crash',()=>row.errors.push('renderer-crash'));
  page.on('dialog',dialog=>void dialog.accept());
  page.on('response',response=>{if(response.status()>=400)row.http.push({url:response.url(),status:response.status()});});
  page.on('console',message=>{
   const text=message.text(),type=message.type();
   if(row.fault==='reject'&&text.includes(INJECTED)){row.expectedDiagnostics.push({type,text});return;}
   // Success is independently witnessed by the ORIGINAL native .lost.
   if(row.crashSent&&/^(?:WebGPU device lost:|WebGPU device was lost:)/.test(text)){
    row.expectedDiagnostics.push({type,text});return;
   }
   if(type==='error')row.errors.push(text);
   else if(/Meshy visual unavailable|Meshy Mira visual unavailable|Using procedural furniture fallback|CAS_STARTUP_BLOCKED|GPUValidationError|shader.*(?:error|failed)|pipeline.*(?:error|failed)/i.test(text))
    row.warnings.push({type,text});
  });
 });
}
async function context(browser,row,{width=390,height=844,mode=null,fault=null}={}){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
 observe(ctx,row);await instrument(ctx,row);
 await ctx.addInitScript(({pair,mode,fault,keys,injected,tour})=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  const [key,bound,pref,diagnostic]=keys;
  if(localStorage.getItem(key)===null){
   localStorage.setItem(key,pair[0]);localStorage.setItem(bound,pair[1]);
   localStorage.setItem(diagnostic,'owner-diagnostic-must-not-change');
   if(mode!==null)localStorage.setItem(pref,mode);
  }
  localStorage.setItem(tour,'done');
  const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
  const audit=window.__gfxMainAudit={realm:crypto.randomUUID(),
   atBoot:{pair:[get.call(localStorage,key),get.call(localStorage,bound)],preference:get.call(localStorage,pref)},
   writes:[],preferenceWrites:[],fault:null,naturalGpu:!!navigator.gpu,adapterCalls:0};
  Storage.prototype.setItem=function(name,value){
   if(this===localStorage){
    if(name===pref){audit.preferenceWrites.push(String(value));if(audit.fault==='preference-quota')throw new DOMException('QA preference quota','QuotaExceededError');}
    if(name===key||name===bound){
     audit.writes.push({key:name,bytes:String(value).length});
     if(audit.fault==='quota')throw new DOMException('QA owner quota','QuotaExceededError');
     if(audit.fault==='noop')return;
     const result=set.call(this,name,value);
     if(audit.fault==='post-write')throw Error('QA owner post-write exception');
     return result;
    }
   }
   return set.call(this,name,value);
  };
  if(fault==='absent')Object.defineProperty(navigator,'gpu',{configurable:true,value:undefined});
  if(fault==='reject')Object.defineProperty(navigator,'gpu',{configurable:true,value:{requestAdapter:()=>{
   audit.adapterCalls++;return Promise.reject(Error(injected));
  }}});
  if(fault==='pending')Object.defineProperty(navigator,'gpu',{configurable:true,value:{requestAdapter:()=>{
   audit.adapterCalls++;return new Promise(()=>{});
  }}});
 },{pair:initialPair,mode,fault,keys:[KEY,BOUND,PREF,DIAGNOSTIC],injected:INJECTED,tour:seed.tour});
 return ctx;
}
const pair=page=>page.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key:KEY,bound:BOUND});
const status=page=>page.evaluate(()=>window.__LifeSimWorldReadQA?.status()??null);
const realm=page=>page.evaluate(()=>window.__gfxMainAudit.realm);
const receipt=page=>page.evaluate(()=>window.__gfxMainPrepared?.receipt()??null);
function project(root){
 return {residents:residentIdsForSimulation(root),selected:root.selectedSim,credits:root.shop.credits,minutes:root.minutes,paused:root.paused};
}
async function owner(page){
 const bytes=await pair(page),read=readStoredPair(...bytes);
 assert.equal(read.format,'city','ordinary production checkpoint, not diagnostic/laboratory storage');
 assert.equal(bytes[0],seed.raw,'preserved original V1 source bytes');
 const diagnostic=await page.evaluate(key=>localStorage.getItem(key),DIAGNOSTIC);
 assert.equal(diagnostic,'owner-diagnostic-must-not-change','ordinary game never changes diagnostic save');
 return {bytes,projection:project(read.root)};
}
async function backend(page,requested,actual){
 const value=await page.evaluate(async()=>{
  const pc=await import('playcanvas'),app=pc.Application.getApplication(),d=app?.graphicsDevice;
  const map=JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
  const runtime=await import('./src/graphics-runtime.mjs'),mappedRuntime=await import(map['./src/graphics-runtime.mjs']);
  const portrait=await import('./src/cas-portrait-capture.mjs'),legacyPortrait=await import('./src/cas-portrait-capture.mjs?v=portrait3');
  return {version:pc.version,type:d?.deviceType,isWebGPU:d?.isWebGPU===true,
   sameDevice:d===window.__gfxMainPrepared?.device,
   moduleIdentity:{runtime:runtime===mappedRuntime,portrait:portrait===legacyPortrait},
   receipt:window.__gfxMainPrepared?.receipt(),lost:window.__gfxMainNative?.lost,errors:window.__gfxMainNative?.errors,
   diagnostics:{mob:typeof window.__LifeSimMOBR4QA,studio:typeof window.__CASStudioQA},
   search:location.search};
 });
 assert.equal(value.version,'2.24.1');assert.equal(value.type,actual);
 assert.equal(value.isWebGPU,actual==='webgpu');assert.equal(value.sameDevice,true);
 assert.deepEqual(value.moduleIdentity,{runtime:true,portrait:true},'one graphics and portrait module instance');
 assert.equal(value.receipt.requested,requested);assert.equal(value.receipt.actual,actual);
 assert.equal(value.receipt.consumed,true);assert.equal(value.receipt.disposed,false);
 assert.equal(value.receipt.fallback,requested==='webgpu'&&actual!=='webgpu');
 assert.equal(value.receipt.restartRequired,false);assert.equal(value.receipt.contextLost,false);
 assert.deepEqual(value.errors,[]);assert.deepEqual(value.lost,[]);
 assert.deepEqual(value.diagnostics,{mob:'undefined',studio:'undefined'});
 assert.equal(new URLSearchParams(value.search).has('mob'),false);
 return value;
}
async function ready(page,requested='webgl2',actual=requested){
 await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await page.waitForFunction(()=>window.__LifeSimWorldReadQA?.status().ready===true&&
  window.__gfxMainStudio?.state().runtimeReady===true,null,{timeout:120000});
 const s=await status(page);assert.ok(s.lease&&s.adopted&&!s.locked&&!s.reloading);
 const o=await owner(page);assert.deepEqual(o.projection.residents,['alex','mira',...seed.ids]);
 return {backend:await backend(page,requested,actual),owner:{pair:digestPair(o.bytes),projection:o.projection},
  initial:await page.evaluate(()=>window.__gfxMainAudit.atBoot)};
}
async function menu(page){
 if(!await page.locator('#menu-settings-btn').isVisible())await page.locator('#view-toggle').tap();
}
async function settings(page){
 await menu(page);await page.locator('#menu-settings-btn').tap();
 await page.locator('#graphics-settings[open]').waitFor();
 assert.equal(await page.locator('#graphics-renderer').count(),1);
 assert.equal(await page.locator('#graphics-settings #graphics-renderer').count(),1);
 // The small-screen dialog intentionally scrolls. Each control must be
 // reachable at full touch size; they need not all fit in one scroll position.
 for(const id of ['graphics-renderer','graphics-apply','graphics-settings-close']){
  const control=page.locator('#'+id);await control.scrollIntoViewIfNeeded();
  const b=await control.evaluate(node=>({id:node.id,rect:node.getBoundingClientRect().toJSON(),w:innerWidth,h:innerHeight}));
  assert.ok(b.rect.height>=44,'touch height '+b.id);
  assert.ok(b.rect.left>=-1&&b.rect.top>=-1&&b.rect.right<=b.w+1&&b.rect.bottom<=b.h+1,'settings visible '+JSON.stringify(b));
 }
 return page.locator('#graphics-current').innerText();
}
async function armDeparture(page){
 await page.evaluate(({key,bound,pref})=>{
  sessionStorage.removeItem('gfx09-main-final-owner');
  window.addEventListener('pagehide',event=>{
   if(event.isTrusted)sessionStorage.setItem('gfx09-main-final-owner',JSON.stringify({
    pair:[localStorage.getItem(key),localStorage.getItem(bound)],preference:localStorage.getItem(pref),
    status:window.__LifeSimWorldReadQA?.status()??null,realm:window.__gfxMainAudit.realm,
    writes:window.__gfxMainAudit.writes.length
   }));
  },{once:true});
 },{key:KEY,bound:BOUND,pref:PREF});
}
async function arrival(page){
 const values=await page.evaluate(()=>({last:JSON.parse(sessionStorage.getItem('gfx09-main-final-owner')),
  initial:window.__gfxMainAudit.atBoot,realm:window.__gfxMainAudit.realm}));
 assert.ok(values.last,'trusted outgoing pagehide receipt');
 assert.notEqual(values.last.realm,values.realm,'actual document restart');
 assert.deepEqual(values.initial.pair,values.last.pair,'exact owner checkpoint at the earliest new document instruction');
 assert.equal(values.initial.preference,values.last.preference);
 assert.equal(values.last.status.lease,false,'outgoing owner released its lease');
 assert.equal(values.last.status.adopted,false,'outgoing owner revoked its reader');
 return {outgoing:{pair:digestPair(values.last.pair),preference:values.last.preference,status:values.last.status},
  initial:{pair:digestPair(values.initial.pair),preference:values.initial.preference},actualDocumentRestart:true};
}
async function switchMode(page,mode){
 const prior=await owner(page);
 await settings(page);await page.locator('#graphics-renderer').selectOption(mode);
 assert.equal(await page.locator('#graphics-apply').isDisabled(),false);
 await armDeparture(page);
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),page.locator('#graphics-apply').tap()]);
 const r=await ready(page,mode),a=await arrival(page),next=await owner(page);
 assert.deepEqual(next.projection,prior.projection,'selected household, residents, time and progress survive renderer choice');
 assert.equal(a.initial.preference,mode);
 return {boot:r,arrival:a};
}
async function screenshot(page,label){
 // Bounded capture ownership only: stop the software submission backlog,
 // request one normal engine frame, fence it, then expose only canvas pixels.
 // UI readiness permits an outstanding startup portrait read. Wait for its
 // actual settlement and take the shared claim in the same browser task;
 // a separate readiness probe would let the next portrait start in between.
 let claimed=false;
 try{
  await page.evaluate(async()=>{
   const pc=await import('playcanvas'),app=pc.Application.getApplication(),runtime=await import('./src/graphics-runtime.mjs');
   const deadline=performance.now()+60000;
   while(runtime.portraitBusy(app)||window.__gfxMainStudio?.active()){
    if(performance.now()>=deadline)throw Error('capture portrait/Studio ownership deadline');
    await new Promise(resolve=>setTimeout(resolve,25));
   }
   const previous={autoRender:app.autoRender,renderNextFrame:app.renderNextFrame};
   const release=runtime.claimPortrait(app);
   if(!release)throw Error('capture cannot claim the healthy settled device');
   const hold={app,previous,release,allow:false,style:null};
   // This later listener allows one ordinary engine frame while the shared
   // claim excludes new offscreen reads. There is no direct app.render().
   hold.guard=()=>{app.autoRender=false;app.renderNextFrame=hold.allow&&!runtime.graphicsLost(app.graphicsDevice);};
   app.on('framerender',hold.guard);hold.guard();window.__gfxMainCapture=hold;
  });claimed=true;
  const rendered=await bounded(page.evaluate(async()=>{
   const hold=window.__gfxMainCapture,app=hold.app,d=app.graphicsDevice;
   if(d.isWebGPU)await d.wgpu.queue.onSubmittedWorkDone();else d.gl.finish();
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{app.off('postrender',onRender);reject(Error('normal frame deadline'));},30000);
    function onRender(){hold.allow=false;app.once('frameupdate',()=>{clearTimeout(timer);resolve();});}
    app.once('postrender',onRender);hold.allow=true;app.renderNextFrame=true;
   });
   if(d.isWebGPU)await d.wgpu.queue.onSubmittedWorkDone();else d.gl.finish();
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const style=document.createElement('style');style.textContent='body *,body *::before,body *::after{visibility:hidden!important}#game-canvas{visibility:visible!important}';
   document.head.append(style);hold.style=style;
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   return {type:d.deviceType,autoRender:app.autoRender,renderNextFrame:app.renderNextFrame,
    drawCalls:app.stats.drawCallCount,canvas:[d.canvas.width,d.canvas.height],
    visibleOthers:[...document.body.querySelectorAll('*')].filter(e=>e.id!=='game-canvas'&&getComputedStyle(e).visibility==='visible'&&e.getBoundingClientRect().width>0).map(e=>e.id)};
  }),60000,'one fenced real canvas frame');
  assert.equal(rendered.autoRender,false);assert.equal(rendered.renderNextFrame,false);
  assert.deepEqual(rendered.visibleOthers,[]);assert.ok(rendered.canvas.every(v=>v>100));
  const rect=await page.locator('#game-canvas').boundingBox();assert.ok(rect);
  const path=OUT+'/'+label+'-canvas.jpg',bytes=await page.screenshot({path,type:'jpeg',quality:95,clip:rect,timeout:45000});
  const image=jpeg.decode(bytes,{useTArray:true}),sum=[0,0,0],sq=[0,0,0],pixels=image.width*image.height;let nonblack=0;
  for(let i=0;i<image.data.length;i+=4){
   if(Math.max(image.data[i],image.data[i+1],image.data[i+2])>12)nonblack++;
   for(let c=0;c<3;c++){sum[c]+=image.data[i+c];sq[c]+=image.data[i+c]**2;}
  }
  const mean=sum.map(v=>v/pixels),spread=mean.map((v,c)=>Math.sqrt(Math.max(0,sq[c]/pixels-v*v)));
  assert.ok(pixels>1000&&nonblack/pixels>=.10&&spread.reduce((a,b)=>a+b)/3>3,'actual nonblank canvas excludes HUD witnesses');
  return {path,sha256:sha(bytes),bytes:bytes.length,rendered,rect,pixels:{width:image.width,height:image.height,mean,spread,nonblackFraction:nonblack/pixels}};
 }finally{
  if(claimed)await page.evaluate(()=>{
   const hold=window.__gfxMainCapture;if(!hold)return;
   hold.app.off('framerender',hold.guard);hold.style?.remove();
   hold.release();
   // The production WebGL claim is deliberately a no-op; only its local
   // screenshot flags need restoration. GPU release owns its sticky-loss guard.
   if(!hold.app.graphicsDevice.isWebGPU){hold.app.autoRender=hold.previous.autoRender;hold.app.renderNextFrame=hold.previous.renderNextFrame;}
   delete window.__gfxMainCapture;
  });
 }
}
async function casCycle(page,row){
 await menu(page);await page.locator('#menu-cas-create-btn').tap();
 await page.locator('#cas-create-dialog[open]').waitFor();
 const before=await pair(page);row.cas=[];
 // New ordinary-entry WebGPU wiring also covers the two original residents.
 // The UI stores a 96px registry JPEG made from the native 128px target.
 await page.locator('#cas-profile-alex').tap();await page.locator('#cas-make-portrait').tap();
 await page.waitForFunction(()=>document.querySelector('#cas-create-dialog .cas-error')?.textContent.startsWith('Портрет готов'),null,{timeout:120000});
 const original=await page.locator('#cas-create-dialog .cas-registry-profile img.cas-portrait').evaluate(async img=>{
  await img.decode();return {width:img.naturalWidth,height:img.naturalHeight,url:img.src};
 });
 assert.equal(original.width,96);assert.equal(original.height,96);assert.match(original.url,/^data:image\/jpeg;base64,/);
 const originalBytes=Buffer.from(original.url.split(',')[1],'base64'),originalImage=jpeg.decode(originalBytes,{useTArray:true});
 const unique=new Set();for(let i=0;i<originalImage.data.length;i+=4)unique.add(originalImage.data[i]+','+originalImage.data[i+1]+','+originalImage.data[i+2]);
 assert.ok(unique.size>32,'actual original-resident portrait is not a flat fallback');
 const originalPath=OUT+'/'+row.id+'-alex-portrait.jpg';writeFileSync(originalPath,originalBytes);
 row.originalPortrait={path:originalPath,width:original.width,height:original.height,sha256:sha(originalBytes),colors:unique.size};
 assert.deepEqual(await pair(page),before,'original-resident portrait does not change owner save');
 await page.locator('#cas-back').tap();
 for(let cycle=0;cycle<2;cycle++){
  await page.locator('#cas-new').tap();
  await page.locator('#cas-studio-native[open]').waitFor({timeout:120000});
  await page.waitForFunction(()=>{const s=window.__gfxMainStudio?.state();return s?.lease?.phase==='ready'&&s.preview?.ready&&s.preview?.lastRender;},null,{timeout:120000});
  const open=await page.evaluate(()=>window.__gfxMainStudio.state());
  assert.equal(open.preview.rows.length,1);assert.ok(open.preview.rows[0].visible&&open.preview.rows[0].bones===104&&!open.preview.rows[0].fallback);
  let portrait=null;
  if(cycle===0){
   // Presentation-only placement probe over the real, still healthy Studio.
   // Opening this DOM dialog does not invoke a loss callback, restart handler,
   // synthetic GPU event or production fence. Actual native loss is separate.
   try{
    const layout=await page.evaluate(()=>{
     const dialog=document.getElementById('graphics-recovery'),button=document.getElementById('graphics-recovery-restart');
     dialog.showModal();
     const rect=button.getBoundingClientRect(),hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
     return {bodySibling:dialog.parentElement===document.body,
      studioPresenting:document.querySelector('.app-shell').dataset.studioPresenting==='true',
      studioOpen:document.getElementById('cas-studio-native')?.open===true,
      visibility:getComputedStyle(dialog).visibility,buttonVisibility:getComputedStyle(button).visibility,
      dialog:dialog.getBoundingClientRect().toJSON(),button:rect.toJSON(),width:innerWidth,height:innerHeight,
      hitRestart:hit===button||button.contains(hit),restartRequired:window.__gfxMainPrepared.receipt().restartRequired};
    });
    assert.equal(layout.bodySibling,true,'recovery must escape the Studio app-shell visibility mask');
    assert.equal(layout.studioPresenting,true);assert.equal(layout.studioOpen,true);
    assert.equal(layout.visibility,'visible');assert.equal(layout.buttonVisibility,'visible');
    assert.ok(layout.dialog.width>0&&layout.dialog.height>0);assert.ok(layout.button.width>=44&&layout.button.height>=44);
    assert.ok(layout.button.left>=0&&layout.button.top>=0&&layout.button.right<=layout.width&&layout.button.bottom<=layout.height);
    assert.equal(layout.hitRestart,true,'top-layer restart control is actually reachable');
    assert.equal(layout.restartRequired,false,'UI probe never fakes a graphics failure');
    const path=OUT+'/'+row.id+'-studio-recovery-placement.jpg';
    await page.screenshot({path,type:'jpeg',quality:90,timeout:45000});
    assert.deepEqual(await pair(page),before,'presentation-only recovery probe preserves owner checkpoint');
    row.recoveryPlacement={scope:'DOM placement and hit-test only; no loss event, fence, restart or GPU recovery claim',layout,screenshot:path};
   }finally{
    await page.evaluate(()=>{const dialog=document.getElementById('graphics-recovery');if(dialog?.open)dialog.close();});
   }
   assert.equal(await page.locator('#graphics-recovery').isVisible(),false);
   assert.equal(await page.evaluate(()=>window.__gfxMainStudio.active()),true,'actual Studio continues after placement probe');
   assert.equal((await receipt(page)).restartRequired,false);
   portrait=await bounded(page.evaluate(async()=>{
    const canvas=await window.__gfxMainStudio.portrait();if(!canvas)throw Error('actual portrait capture missing');
    const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    const sum=[0,0,0],sq=[0,0,0];let visible=0,nonzero=0;
    for(let i=0;i<data.length;i+=4)if(data[i+3]){
     visible++;if(data[i]+data[i+1]+data[i+2]>15)nonzero++;
     for(let c=0;c<3;c++){sum[c]+=data[i+c];sq[c]+=data[i+c]**2;}
    }
    const mean=sum.map(v=>v/Math.max(1,visible)),spread=mean.map((v,c)=>Math.sqrt(Math.max(0,sq[c]/Math.max(1,visible)-v*v)));
    return {width:canvas.width,height:canvas.height,visible,nonzero,mean,spread,png:canvas.toDataURL('image/png')};
   }),120000,'actual WebGPU Studio portrait readback');
   assert.equal(portrait.width,128);assert.equal(portrait.height,128);
   assert.ok(portrait.visible>128&&portrait.nonzero>128&&portrait.spread.reduce((a,b)=>a+b)/3>3,'native nonblank portrait');
   const bytes=Buffer.from(portrait.png.split(',')[1],'base64'),path=OUT+'/'+row.id+'-portrait.png';
   writeFileSync(path,bytes);delete portrait.png;Object.assign(portrait,{path,bytes:bytes.length,sha256:sha(bytes)});
  }
  await page.locator('#studio-native-close').tap();await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
  const closed=await page.evaluate(()=>window.__gfxMainStudio.state()),r=closed.last;
  assert.equal(closed.active,false);assert.equal(closed.lease,null);assert.equal(closed.preview,null);
  assert.ok(r.exactRoots&&r.exactLayers&&r.sameCanvas&&r.sameDevice&&r.previewRows===0);
  for(const key of ['world','camera','rigs','textures','skinIds','textureVram','canvas'])assert.deepEqual(r.after[key],r.before[key],'Studio restored '+key);
  assert.deepEqual(await pair(page),before,'portrait and Studio lifecycle do not rewrite owner save');
  row.cas.push({cycle,portrait,restoration:r});saveReport();
 }
 await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();
 await page.locator('#cas-create-dialog').waitFor({state:'hidden'});
 row.casWorld=await screenshot(page,row.id+'-after-cas');
}
async function denySecondWriter(ctx,first,row){
 // Opening another page can itself autosave the first on visibilitychange.
 // Capture the durable pair after the browser has actually switched surfaces.
 const second=await ctx.newPage();await second.goto(URL_MAIN,{waitUntil:'domcontentloaded'});
 await second.locator('#startup-retry').waitFor({timeout:60000});
 assert.match(await second.locator('.city-recovery-code').innerText(),/save-lease-busy/);
 const evidence=await second.evaluate(()=>({writes:window.__gfxMainAudit.writes,reader:typeof window.__LifeSimWorldReadQA,
  device:!!window.__gfxMainPrepared}));
 assert.deepEqual(evidence,{writes:[],reader:'undefined',device:false});
 assert.deepEqual(await pair(second),await pair(first));await second.close();row.writerLease=evidence;
}
async function run(browser,id,options,execute){
 const row={id,fault:options.fault??null,status:'running',inspectors:[],errors:[],http:[],warnings:[],expectedDiagnostics:[]};
 report.cases.push(row);saveReport();console.log('GFX09_MAIN_CASE_START',id);
 const ctx=await context(browser,row,options),page=await ctx.newPage();
 page.setDefaultTimeout(45000);page.setDefaultNavigationTimeout(60000);
 try{
  await page.goto(URL_MAIN,{waitUntil:'domcontentloaded'});await execute({ctx,page,row});
  assert.deepEqual(row.errors,[],'no uncaught or unexpected console errors');
  assert.deepEqual(row.http,[],'no failed HTTP');assert.deepEqual(row.warnings,[],'no shader/model fallback');
  row.status='passed';console.log('GFX09_MAIN_CASE_PASS',id);
 }catch(error){
  row.status='failed';row.failure=String(error?.stack??error);report.errors.push({id,message:row.failure});saveReport();
  row.diagnostic=await bounded(page.evaluate(()=>({status:window.__LifeSimWorldReadQA?.status(),
   receipt:window.__gfxMainPrepared?.receipt(),native:window.__gfxMainNative?{lost:__gfxMainNative.lost,engine:__gfxMainNative.engine,errors:__gfxMainNative.errors}:null,
   studio:window.__gfxMainStudio?.state(),url:location.href,loading:document.getElementById('loading')?.innerText,
   settings:document.getElementById('graphics-settings-message')?.textContent})),10000,'bounded failure diagnostic').catch(e=>({error:String(e)}));
  await page.screenshot({path:OUT+'/'+id+'-failure.jpg',type:'jpeg',quality:85,timeout:15000}).catch(()=>{});
  console.error('GFX09_MAIN_CASE_FAILED',id,row.failure,JSON.stringify(row.diagnostic));
 }finally{await ctx.close();saveReport();}
}
async function saveFault(browser,fault,width){
 await run(browser,'webkit-owner-'+fault,{width,height:844},async({page,row})=>{
  row.boot=await ready(page);const oldRealm=await realm(page);
  await settings(page);await page.locator('#graphics-renderer').selectOption('webgpu');
  // Both production handlers are synchronous. Make a real unsaved speed UI
  // change, then inject and observe Apply in one task so the eight-second
  // autosave cannot race the durable baseline or consume the injected fault.
  const transaction=await page.evaluate(({fault,key,bound,pref})=>{
   const bytes=()=>[localStorage.getItem(key),localStorage.getItem(bound)];
   const before=bytes(),liveBefore=JSON.parse(window.__LifeSimWorldReadQA.rootBytes());
   document.getElementById('speed-btn').click();
   const dirty=JSON.parse(window.__LifeSimWorldReadQA.rootBytes()),beforeFault=bytes();
   if(dirty.speed===liveBefore.speed)throw Error('real speed UI did not make an unsaved change');
   if(JSON.stringify(beforeFault)!==JSON.stringify(before))throw Error('speed UI unexpectedly saved before Apply');
   const audit=window.__gfxMainAudit;audit.fault=fault;audit.writes=[];audit.preferenceWrites=[];
   try{
    document.getElementById('graphics-apply').click();
    return {before,after:bytes(),liveBeforeSpeed:liveBefore.speed,dirtySpeed:dirty.speed,
     audit:{writes:audit.writes.slice(),preferenceWrites:audit.preferenceWrites.slice()},
     status:window.__LifeSimWorldReadQA.status(),preference:localStorage.getItem(pref),
     message:document.getElementById('graphics-settings-message').textContent};
   }finally{audit.fault=null;}
  },{fault,key:KEY,bound:BOUND,pref:PREF});
  const durable=readStoredPair(...transaction.before);assert.equal(durable.format,'city');
  assert.equal(transaction.liveBeforeSpeed,durable.root.speed,'initial speed matches confirmed checkpoint');
  assert.notEqual(transaction.dirtySpeed,durable.root.speed,'real UI change is still unsaved at the fault boundary');
  await page.waitForFunction(()=>document.getElementById('graphics-settings-message')?.textContent.length>0);
  assert.equal(await realm(page),oldRealm);assert.equal((await receipt(page)).actual,'webgl2');
  const afterAttempt=transaction.after,audit=transaction.audit;
  assert.equal(audit.writes.length,1,'one canonical save attempt');
  assert.deepEqual(audit.preferenceWrites,[],'unconfirmed owner save never reaches preference writer');
  assert.equal(transaction.preference,null);assert.ok(transaction.message.length>0);
  if(fault==='quota'){
   assert.deepEqual(afterAttempt,transaction.before);assert.equal(transaction.status.locked,false);
  }else{
   const s=transaction.status;assert.ok(s.locked&&s.boundWriteUncertain&&!s.adopted);
   await page.evaluate(()=>{document.getElementById('save-btn').click();window.dispatchEvent(new Event('pagehide'));document.dispatchEvent(new Event('visibilitychange'));});
   await page.waitForTimeout(8500);
   assert.deepEqual(await pair(page),afterAttempt);
   assert.deepEqual(await page.evaluate(index=>window.__gfxMainAudit.writes.slice(index),audit.writes.length),[]);
   assert.equal(await realm(page),oldRealm);
  }
  row.failureClosed={fault,pairBefore:digestPair(transaction.before),pairAfter:digestPair(afterAttempt),sameDocument:true,
   dirtySpeed:{confirmed:durable.root.speed,live:transaction.dirtySpeed},
   attempts:audit.writes,preferenceWrites:audit.preferenceWrites,statusAtAttempt:transaction.status,status:await status(page)};
 });
}
let regular,web,native;
try{
 await qualifySource();
 regular=await chromium.launch({channel:'chromium',headless:false,args:chromiumArgs});
 report.chromium={version:regular.version(),channel:'chromium',headless:false,args:chromiumArgs};saveReport();
 await run(regular,'chromium-settings-owner-cas',{},async({ctx,page,row})=>{
  row.default=await ready(page);
  assert.equal(await page.locator('#graphics-settings').isVisible(),false);
  assert.equal(await page.locator('#graphics-renderer').isVisible(),false);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),PREF),null,'fresh default stays WebGL2');
  row.defaultPixels=await screenshot(page,row.id+'-default');
  row.optIn=await switchMode(page,'webgpu');row.webgpuPixels=await screenshot(page,row.id+'-webgpu');
  await denySecondWriter(ctx,page,row);await casCycle(page,row);
  const prior=await owner(page);await armDeparture(page);await page.reload({waitUntil:'domcontentloaded'});
  row.reload={boot:await ready(page,'webgpu'),arrival:await arrival(page)};
  assert.deepEqual((await owner(page)).projection,prior.projection);
  row.returnToWebgl=await switchMode(page,'webgl2');
 });
 await run(regular,'chromium-engine-fallback',{mode:'webgpu',fault:'reject'},async({page,row})=>{
  row.boot=await ready(page,'webgpu','webgl2');assert.equal(row.boot.backend.receipt.fallbackReason,'engine-fallback');
  assert.ok(await page.evaluate(()=>window.__gfxMainAudit.adapterCalls>0));
  assert.match(await settings(page),/WebGPU.*недоступен.*WebGL2/s);
  await page.locator('#graphics-settings-close').tap();row.pixels=await screenshot(page,row.id);
 });
 await run(regular,'chromium-pending-startup-escape',{fault:'pending'},async({page,row})=>{
  row.default=await ready(page);
  await settings(page);await page.locator('#graphics-renderer').selectOption('webgpu');
  await armDeparture(page);
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),page.locator('#graphics-apply').tap()]);
  await page.locator('#graphics-startup-webgl2').waitFor({state:'visible',timeout:45000});
  await page.waitForFunction(()=>window.__gfxMainAudit.adapterCalls>0,null,{timeout:45000});
  row.pendingArrival=await arrival(page);
  const before=await pair(page),audit=await page.evaluate(()=>window.__gfxMainAudit),pending=await status(page);
  assert.deepEqual(audit.writes,[],'unresolved native factory never grants save readiness');
  assert.equal(await receipt(page),null,'real factory remains pending');
  assert.equal(pending.ready,false);assert.equal(pending.lease,true);
  const rect=await page.locator('#graphics-startup-webgl2').boundingBox();assert.ok(rect&&rect.height>=44);
  await armDeparture(page);
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),page.locator('#graphics-startup-webgl2').tap()]);
  row.escape={boot:await ready(page),arrival:await arrival(page)};
  assert.deepEqual(row.escape.boot.initial.pair,before,'preboot escape restarts without a household write');
  assert.equal(row.escape.arrival.initial.preference,'webgl2');
  row.escape.pixels=await screenshot(page,row.id);
 });
 await regular.close();regular=null;
 web=await webkit.launch();report.webkit={version:web.version(),physicalIphone:false};saveReport();
 await run(web,'webkit-api-unavailable-320',{width:320,height:568,mode:'webgpu',fault:'absent'},async({page,row})=>{
  row.boot=await ready(page,'webgpu','webgl2');assert.equal(row.boot.backend.receipt.fallbackReason,'api-unavailable');
  assert.match(await settings(page),/WebGPU.*недоступен.*WebGL2/s);
  await page.locator('#graphics-settings-close').tap();row.pixels=await screenshot(page,row.id);
 });
 await saveFault(web,'quota',390);await saveFault(web,'post-write',320);
 await web.close();web=null;
 // One crash in its own browser PROCESS. Contexts alone do not isolate GPU
 // crash counters or Chromium's per-domain blocking state.
 native=await chromium.launch({channel:'chromium',headless:false,args:chromiumArgs});
 report.nativeLossProcess={version:native.version(),channel:'chromium',freshProcess:true,crashesRequested:0};
 assert.equal(native.version(),'141.0.7390.37','previously reviewed native crash protocol source');
 await run(native,'chromium-native-gpu-loss',{mode:'webgpu'},async({page,row})=>{
  row.boot=await ready(page,'webgpu');
  // The crash scenario starts after actual startup readbacks have populated
  // every derived resident's ordinary HUD. No diagnostic portrait API or
  // hidden cancellation is used to manufacture an idle native device.
  await page.waitForFunction(ids=>ids.every(id=>{
   const img=document.getElementById('pick-'+id)?.querySelector('img.r91-portrait');
   return img&&!img.hidden&&img.complete&&img.naturalWidth===96&&img.naturalHeight===96&&img.src.startsWith('data:image/jpeg;base64,');
  }),seed.ids,{timeout:120000});
  row.startupPortraits=await page.evaluate(ids=>ids.map(id=>{
   const img=document.getElementById('pick-'+id).querySelector('img.r91-portrait');
   return {id,width:img.naturalWidth,height:img.naturalHeight,complete:img.complete};
  }),seed.ids);
  row.beforePixels=await screenshot(page,row.id+'-before');
  await menu(page);await page.locator('#save-btn').tap();
  let before=await owner(page);const beforeRealm=await realm(page);
  await page.evaluate(()=>{window.__gfxMainAudit.writes=[];});
  const cdp=await native.newBrowserCDPSession();
  try{
   row.systemInfo=await bounded(cdp.send('SystemInfo.getInfo'),15000,'native GPU host information');
   assert.equal(await page.evaluate(()=>window.__gfxMainStudio.active()),false,'Studio closed before real crash');
   const busy=await page.evaluate(async()=>{const pc=await import('playcanvas'),runtime=await import('./src/graphics-runtime.mjs');return runtime.portraitBusy(pc.Application.getApplication());});
   assert.equal(busy,false,'all portrait reads settled before real crash');
   row.crashSent=true;report.nativeLossProcess.crashesRequested++;saveReport();
   await bounded(cdp.send('Browser.crashGpuProcess'),15000,'real GPU service crash command');
   await page.waitForFunction(()=>window.__gfxMainNative?.lost.length>0,null,{timeout:45000});
   await page.locator('#graphics-recovery[open]').waitFor({timeout:45000});
   const observed=await page.evaluate(()=>({receipt:window.__gfxMainPrepared.receipt(),
    native:{lost:window.__gfxMainNative.lost,engine:window.__gfxMainNative.engine,errors:window.__gfxMainNative.errors,atLoss:window.__gfxMainNative.atLoss},
    state:window.__LifeSimWorldReadQA.status(),realm:window.__gfxMainAudit.realm}));
   assert.equal(observed.native.lost.length,1);assert.notEqual(observed.native.lost[0].reason,'destroyed','actual native failure, not deliberate device.destroy');
   assert.ok(observed.native.atLoss&&Number.isInteger(observed.native.atLoss.writeIndex),'durable boundary observed on original native lost promise');
   const lossOwner=readStoredPair(...observed.native.atLoss.pair);assert.equal(lossOwner.format,'city');
   assert.deepEqual(project(lossOwner.root),before.projection,'any legitimate pre-loss autosave retains paused owner progress');
   before={bytes:observed.native.atLoss.pair,projection:project(lossOwner.root)};
   assert.ok(observed.native.engine.some(e=>e.kind==='devicelost'),'actual engine loss signal');
   assert.deepEqual(observed.native.errors,[],'loss did not manufacture shader/validation failures');
   assert.equal(observed.receipt.restartRequired,true);assert.equal(observed.receipt.contextLost,true);
   assert.equal(observed.realm,beforeRealm,'no page or renderer restart masquerades as recovery');
   assert.equal(observed.state.ready,false);assert.equal(observed.state.adopted,false);
   assert.equal(observed.state.lease,true,'owner retains exclusive lease until the explicit restart');
   const lockAvailable=await page.evaluate(async name=>navigator.locks.request(name,{ifAvailable:true,mode:'exclusive'},lock=>!!lock),'lifesim:'+BOUND);
   assert.equal(lockAvailable,false,'actual native lock retained until explicit restart');
   assert.deepEqual(await pair(page),before.bytes,'native GPU loss preserves last confirmed checkpoint');
   await page.evaluate(async()=>{
    const pc=await import('playcanvas'),app=pc.Application.getApplication();
    window.__gfxMainPostLossRenders=0;app.on('postrender',()=>window.__gfxMainPostLossRenders++);
    app.autoRender=true;app.renderNextFrame=true;window.dispatchEvent(new Event('resize'));
    document.getElementById('save-btn').click();window.dispatchEvent(new Event('pagehide'));
    document.dispatchEvent(new Event('visibilitychange'));
   });
   await page.waitForTimeout(8500);
   const frozen=await page.evaluate(async()=>{
    const pc=await import('playcanvas'),app=pc.Application.getApplication();
    return {renders:window.__gfxMainPostLossRenders,autoRender:app.autoRender,renderNextFrame:app.renderNextFrame,
     writes:window.__gfxMainAudit.writes.slice(window.__gfxMainNative.atLoss.writeIndex)};
   });
   assert.deepEqual(frozen,{renders:0,autoRender:false,renderNextFrame:false,writes:[]},'persistent loss fence covers new frame requests, resize, lifecycle and the real autosave interval');
   assert.deepEqual(await pair(page),before.bytes);assert.equal((await receipt(page)).restartRequired,true,'engine restoration cannot reopen the fenced session');
   row.nativeLoss={observed,pairBefore:digestPair(before.bytes),pairAfter:digestPair(await pair(page)),frozen};
   // Preference storage is deliberately unavailable, while the established
   // household checkpoint remains untouched. Recovery must force the safe URL.
   await page.evaluate(()=>{window.__gfxMainAudit.fault='preference-quota';});
   await armDeparture(page);
   await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),page.locator('#graphics-recovery-restart').tap()]);
   row.recovery={boot:await ready(page,'webgl2'),arrival:await arrival(page)};
   assert.equal(new URL(page.url()).searchParams.get('graphics'),'webgl2');
   assert.deepEqual(row.recovery.boot.initial.pair,before.bytes,'safe restart has no extra household write before reload');
   assert.equal(row.recovery.arrival.outgoing.status.lease,false);
   assert.deepEqual((await owner(page)).projection,before.projection);
   row.recovery.pixels=await screenshot(page,row.id+'-webgl2-restart');
  }finally{await cdp.detach().catch(()=>{});}
 });
 await native.close();native=null;
 assert.equal(report.cases.length,7);assert.equal(report.nativeLossProcess.crashesRequested,1);
 assert.ok(report.cases.every(row=>row.status==='passed'),'all seven bounded ordinary-entry cases must pass');
 assert.deepEqual(report.errors,[]);
 report.status='passed';console.log('GFX09_MAIN_BROWSER_PASS',JSON.stringify({cases:report.cases.length,realNativeGpuCrashes:1,report:OUT+'/browser-report.json'}));saveReport();
}catch(error){
 report.status='failed';report.errors.push({message:String(error?.stack??error)});saveReport();throw error;
}finally{await regular?.close();await web?.close();await native?.close();saveReport();}



