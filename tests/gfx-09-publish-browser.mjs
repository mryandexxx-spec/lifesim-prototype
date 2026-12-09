/** GFX-09 bounded compatibility gate, run only in the declared CI container.
 * Current assembled Pages originals plus the separately scoped laboratory mirror.
 * Software WebGPU compilation/readback evidence is not physical iPhone evidence,
 * a performance benchmark, a soak, or proof of native GPU-loss recovery.
 */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,lstatSync} from 'node:fs';
import {resolve,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {chromium,webkit} from 'playwright';
import jpeg from 'jpeg-js';
import {gfx09Fixture} from './gfx-09-fixture.mjs';
import {LAB_STORAGE_KEYS,LAB_PORTRAIT_DB} from '../experiments/gfx-09/storage.mjs';

const ORIGIN='http://127.0.0.1:8765/lifesim-prototype';
const OUT='artifacts/gfx-09-publish';
const INJECTED='GFX09 injected adapter rejection';
const sha=value=>createHash('sha256').update(value).digest('hex');
const json=path=>JSON.parse(readFileSync(path,'utf8'));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
// Chromium 141's own WebGPU SwiftShader/Vulkan pixel-test configuration.
// Full Chromium is intentional: Playwright's default headless shell is not used.
const chromiumArgs=['--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader',
  '--enable-features=Vulkan,CDPScreenshotNewSurface','--use-angle=swiftshader','--use-vulkan=swiftshader',
  '--disable-vulkan-surface','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
  // Preserve Playwright 1.56.1's implicit headless helpers in the headed/Xvfb arm.
  '--hide-scrollbars','--mute-audio',
  '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'];
mkdirSync(OUT,{recursive:true});
const report={schema:'lifesim-gfx09-browser-v1',status:'running',
  scope:'bounded real backend compilation, world rendering, portrait readback and fallback',
  physicalDevice:false,performanceQualification:false,soak:false,
  nativeGpuLossRecovery:'OPEN: only explicitly synthetic application-lifecycle cancellation is exercised',
  iphoneSafariAndPwa:'OPEN: Linux WebKit and Chromium do not qualify physical iPhone Safari/PWA',
  serviceWorkers:'enabled; actual separate laboratory controller and persistence; physical PWA remains open',
  source:null,browsers:{},fixtures:[],cases:[],comparisons:[],errors:[]};
const saveReport=()=>writeFileSync(OUT+'/browser-report.json',JSON.stringify(report,null,2)+'\n');
saveReport();
async function bounded(promise,ms,label){
  let timer;
  try{return await Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error(label+' deadline exceeded')),ms);
  })]);}finally{clearTimeout(timer);}
}

function safeFile(root,path){
  assert.equal(typeof path,'string');
  assert.ok(path.length&&!path.includes('\\')&&!path.startsWith('/')&&
    path.split('/').every(part=>part&&part!=='.'&&part!=='..'),'safe relative source path: '+path);
  const file=resolve(root,path),rel=relative(resolve(root),file);
  assert.ok(rel&&!rel.startsWith('..'+sep)&&rel!=='..','source remains under site');
  let cursor=resolve(root);
  for(const part of path.split('/')){
    cursor=resolve(cursor,part);assert.equal(lstatSync(cursor).isSymbolicLink(),false,'no source symlink');
  }
  assert.ok(lstatSync(file).isFile(),'regular source file');return file;
}
function digestFile(path){const bytes=readFileSync(path);return {sha256:sha(bytes),bytes:bytes.length};}
function fileSet(root,prefix=''){
  return readdirSync(resolve(root,prefix),{withFileTypes:true}).flatMap(entry=>{
    const path=prefix?prefix+'/'+entry.name:entry.name;
    assert.equal(entry.isSymbolicLink(),false,'no site symlink: '+path);
    if(entry.isDirectory())return fileSet(root,path);
    assert.ok(entry.isFile(),'regular site entry: '+path);return [path];
  }).sort();
}
async function qualifySource(){
  const manifest=json(OUT+'/stage-manifest.json');
  assert.equal(manifest.schema,'lifesim-gfx09-publish-v1');
  assert.equal(manifest.sourceHead,git('rev-parse','HEAD'));
  assert.equal(manifest.sourceTree,git('rev-parse','HEAD^{tree}'));
  assert.equal(manifest.ciOnly,false);assert.equal(manifest.seededSave,false);
  assert.equal(manifest.productionDefaultChanged,false);assert.equal(manifest.originalsUnchanged,true);
  assert.match(manifest.buildId,/^[0-9a-f]{64}$/);
  const original=manifest.baselineFiles,staged=manifest.stagedFiles;
  assert.ok(Object.keys(original).length>500&&Object.keys(staged).length>300);
  assert.ok(Object.keys(staged).every(path=>path.startsWith('gfx09/')));
  for(const [path,want] of Object.entries({...original,...staged}))
    assert.deepEqual(digestFile(safeFile('site',path)),want,'exact assembled bytes: '+path);
  assert.deepEqual(fileSet('site'),[...Object.keys(original),...Object.keys(staged)].sort());
  for(const [path,want] of Object.entries(manifest.virtualFiles)){
    assert.equal(want.root,true);assert.ok(original[path]);
    assert.equal(want.sha256,original[path].sha256);assert.equal(want.bytes,original[path].bytes);
  }
  for(const [path,want] of Object.entries(manifest.helperSources))
    assert.deepEqual(digestFile(safeFile('.',path)),want,'authored helper: '+path);
  assert.deepEqual(digestFile('scripts/gfx-09-publish.py'),manifest.identity.stagingScript);
  assert.deepEqual(digestFile('scripts/gfx-09-storage-stage.py'),manifest.identity.storageStagingScript);
  const served={};
  for(const path of ['index.html','src/game.js','vendor/playcanvas.mjs',
    'gfx09/index.html','gfx09/bootstrap.mjs','gfx09/build.mjs','gfx09/sw.js',
    'gfx09/adapter.mjs','gfx09/runtime.mjs','gfx09/storage.mjs','gfx09/src/game.js']){
    const response=await fetch(ORIGIN+'/'+path,{signal:AbortSignal.timeout(30000)});
    assert.equal(response.status,200,'served source status: '+path);
    const bytes=Buffer.from(await response.arrayBuffer());served[path]={sha256:sha(bytes),bytes:bytes.length};
    assert.deepEqual(served[path],staged[path]??original[path],'served source bytes: '+path);
  }
  const pkg=json('package.json'),engine=json('node_modules/playcanvas/package.json');
  assert.equal(pkg.devDependencies.playcanvas,'2.24.1');assert.equal(engine.version,'2.24.1');
  assert.equal(json('node_modules/playwright/package.json').version,'1.56.1');
  report.source={head:manifest.sourceHead,tree:manifest.sourceTree,buildId:manifest.buildId,
    stageManifestSha256:sha(readFileSync(OUT+'/stage-manifest.json')),
    originalFilesVerified:Object.keys(original).length,
    originalBytesVerified:Object.values(original).reduce((sum,f)=>sum+f.bytes,0),
    allRuntimeFilesExact:true,stagedFilesVerified:Object.keys(staged).length,
    virtualFilesVerified:Object.keys(manifest.virtualFiles).length,served,engineVersion:engine.version,
    platform:process.platform,arch:process.arch,runner:process.env.RUNNER_OS??null};
  saveReport();console.log('GFX09_SOURCE_PASS',JSON.stringify(report.source));
}

const query='mob=qa&furniture=qa&cas-studio=qa&lot-e1=qa&pool=qa&garden-start-paused=1&contact=qa';
const urlFor=mode=>ORIGIN+'/gfx09/?gfx09='+mode+'&'+query;
const scenarios=[{id:'2-day-320',count:2,minutes:720,width:320,height:568},
  {id:'4-day-390',count:4,minutes:720,width:390,height:844},
  {id:'4-night-390',count:4,minutes:60,width:390,height:844}];
const fallbackScenario=scenarios.find(scene=>scene.id==='4-day-390');
assert.ok(fallbackScenario,'fallback retains native resident portrait coverage');

async function storage(page,seed){
  const all=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort()
    .map(key=>[key,localStorage.getItem(key)])));
  const keys=['lifesim.room01.v1','lifesim.room01.v1.population-v1','lifesim.room01.v1.mob-r4-qa'].map(key=>LAB_STORAGE_KEYS[key]);
  const save=Object.fromEntries(Object.entries(all).filter(([key])=>keys.includes(key)));
  assert.ok(save[seed.key],'fixture save remains present');
  return {all,save,saveSha256:sha(JSON.stringify(save)),allSha256:sha(JSON.stringify(all))};
}
function storageReceipt(s){return {saveSha256:s.saveSha256,allSha256:s.allSha256,
  entries:Object.entries(s.all).map(([key,value])=>({key,bytes:Buffer.byteLength(value),sha256:sha(value)}))};}
function assertStorage(before,after,label){
  assert.deepEqual(after.save,before.save,label+': exact durable save namespace bytes');
  // Any separately managed coordination metadata is reported, not silently
  // conflated with durable game state. Existing CAS gate uses the same prefix.
  return {before:storageReceipt(before),after:storageReceipt(after),saveBytesUnchanged:true,
    allBytesUnchanged:before.allSha256===after.allSha256,
    otherChangedKeys:[...new Set([...Object.keys(before.all),...Object.keys(after.all)])]
      .filter(key=>before.all[key]!==after.all[key])};
}
async function instrumentNative(page){
  await page.evaluate(async()=>{
    const pc=await import('playcanvas'),app=pc.Application.getApplication(),native=app?.graphicsDevice?.wgpu;
    window.__gfx09NativeEvidence={attached:!!native,lost:[]};
    if(native)native.lost.then(info=>window.__gfx09NativeEvidence.lost.push({reason:info.reason,message:info.message}));
  });
}
async function assertBackend(page,expected,mode,fault){
  const actual=await page.evaluate(async()=>{
    const pc=await import('playcanvas'),d=pc.Application.getApplication()?.graphicsDevice;
    return {engine:pc.version,type:d?.deviceType,isWebGPU:d?.isWebGPU===true,
      contextLost:d?.contextLost===true||d?.gl?.isContextLost?.()===true,
      receipt:window.__GFX09?.()??null,fault:window.__gfx09Fault??null};
  });
  assert.equal(actual.engine,'2.24.1');assert.equal(actual.type,expected,'actual backend, never inferred from request');
  assert.equal(actual.isWebGPU,expected==='webgpu');assert.equal(actual.contextLost,false);
  {
    const r=actual.receipt;assert.ok(r,'staged receipt required');
    assert.equal(r.requested,mode);assert.equal(r.actual,expected);assert.equal(r.isWebGPU,expected==='webgpu');
    assert.equal(r.consumed,true,'world consumed the prepared graphics device');assert.equal(r.disposed,false,'world device remains owned by the live application');
    assert.ok(Number.isFinite(r.initializationMs)&&r.initializationMs>=0);
    assert.deepEqual(r.gpuErrors,[],'no uncaptured WebGPU validation errors');
    assert.equal(r.fallback,mode==='webgpu'&&expected!=='webgpu');
    assert.equal(r.fallbackReason,fault==='reject'?'engine-fallback':fault==='absent'?'api-unavailable':null);
    if(fault==='reject')assert.ok(actual.fault.calls>=1,'real factory attempted injected requestAdapter');
    if(expected==='webgpu'){
      assert.ok(r.adapter,'actual adapter information required');
      assert.match(JSON.stringify(r.adapter),/swiftshader/i,'declared software adapter selected');
    }
  }
  return actual;
}
// Observe only the existing portrait-cache calls. The returned native objects,
// calls, errors, listeners, cache deadlines and retry policy remain unchanged.
async function observePortraitIDB(context){
  await context.addInitScript(({name})=>{
    const opens=[],transactions=[],events=[],databases=new WeakMap();
    let serial=0,dropped=0;
    const budgets={openMs:1500,transactionMs:2000};
    const errorOf=value=>value?{name:String(value.name??''),message:String(value.message??value)}:null;
    const nativeError=target=>{try{return errorOf(target?.error)}catch{return null;}};
    const note=(kind,operation,extra={})=>{
      if(events.length>=256){dropped++;return;}
      events.push({kind,operation:operation.id,at:performance.now(),
        elapsedMs:performance.now()-operation.started,...extra});
    };
    const observer={schema:'gfx09-native-portrait-idb-v1',database:name,budgets,
      // Budget samples observe pending native work; they do not impersonate
      // the cache's timeout callback or cancel/settle any native operation.
      deadlineSamples:'observational only; production cache timers are untouched',
      opens,transactions,events,supported:false,
      snapshot(){return JSON.parse(JSON.stringify({schema:this.schema,database:name,budgets,
        deadlineSamples:this.deadlineSamples,supported:this.supported,dropped,
        observedAt:performance.now(),opens,transactions,events}));}};
    window.__gfx09PortraitIDB=observer;
    const factory=window.IDBFactory?.prototype,database=window.IDBDatabase?.prototype;
    const openDescriptor=factory&&Object.getOwnPropertyDescriptor(factory,'open');
    const transactionDescriptor=database&&Object.getOwnPropertyDescriptor(database,'transaction');
    if(!openDescriptor?.value||!transactionDescriptor?.value)return;
    const originalOpen=openDescriptor.value,originalTransaction=transactionDescriptor.value;
    Object.defineProperty(factory,'open',{...openDescriptor,value:function(...args){
      if(args[0]!==name)return Reflect.apply(originalOpen,this,args);
      const operation={id:++serial,started:performance.now(),state:'calling',
        requestedVersion:args.length>1?args[1]:null};
      opens.push(operation);note('open-call',operation);
      let request;
      try{request=Reflect.apply(originalOpen,this,args);}
      catch(error){operation.state='threw';operation.error=errorOf(error);note('open-throw',operation,{error:operation.error});throw error;}
      operation.state='pending';
      const timer=setTimeout(()=>note('open-budget-sample',operation,{state:operation.state}),budgets.openMs);
      request.addEventListener('upgradeneeded',event=>note('open-upgrade',operation,
        {oldVersion:event.oldVersion,newVersion:event.newVersion}));
      request.addEventListener('blocked',event=>note('open-blocked',operation,
        {oldVersion:event.oldVersion,newVersion:event.newVersion}));
      request.addEventListener('error',()=>{
        clearTimeout(timer);operation.state='error';operation.error=nativeError(request);
        note('open-error',operation,{error:operation.error});
      });
      request.addEventListener('success',()=>{
        clearTimeout(timer);operation.state='success';
        const db=request.result;databases.set(db,operation.id);
        operation.version=db.version;operation.stores=Array.from(db.objectStoreNames);
        note('open-success',operation,{version:operation.version,stores:operation.stores});
      });
      return request;
    }});
    Object.defineProperty(database,'transaction',{...transactionDescriptor,value:function(...args){
      const openId=databases.get(this);
      if(openId===undefined)return Reflect.apply(originalTransaction,this,args);
      const operation={id:++serial,openId,started:performance.now(),state:'calling'};
      transactions.push(operation);note('transaction-call',operation);
      let transaction;
      try{transaction=Reflect.apply(originalTransaction,this,args);}
      catch(error){operation.state='threw';operation.error=errorOf(error);note('transaction-throw',operation,{error:operation.error});throw error;}
      operation.state='pending';operation.mode=transaction.mode;
      operation.stores=Array.from(transaction.objectStoreNames);
      const timer=setTimeout(()=>note('transaction-budget-sample',operation,
        {state:operation.state,mode:operation.mode}),budgets.transactionMs);
      transaction.addEventListener('error',event=>{
        operation.error=nativeError(event.target)||nativeError(transaction);
        note('transaction-error',operation,{error:operation.error,target:event.target===transaction?'transaction':'request'});
      });
      for(const type of ['complete','abort'])transaction.addEventListener(type,()=>{
        clearTimeout(timer);operation.state=type;
        operation.error=nativeError(transaction)||operation.error||null;
        note('transaction-'+type,operation,{error:operation.error,mode:operation.mode});
      });
      return transaction;
    }});
    observer.supported=true;
  },{name:LAB_PORTRAIT_DB});
}

async function boot(page,seed,scenario,{reload=false,mode,expected,fault}){
  if(reload)await page.reload({waitUntil:'domcontentloaded'});
  else await page.goto(urlFor(mode),{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
  await page.waitForFunction(({count,ids})=>{
    const s=window.__LifeSimMOBR4QA?.status(),rigs=window.__A5World?.stats?.()??[];
    return s?.ready&&s.residents.length===count&&s.scene.length===count&&
      ids.every(id=>rigs.some(r=>r.id===id&&r.status==='ready'&&r.bones===104&&r.visible&&r.fallback===false))&&
      !!window.__CASStudioQA&&!!window.__LifeSimE1Stats?.()&&window.__LifeSimMeshyFurnitureStats?.().attached>0;
  },{count:scenario.count,ids:seed.ids},{timeout:90000});
  const status=await page.evaluate(()=>__LifeSimMOBR4QA.status());
  assert.ok(status.paused&&status.ready&&!status.locked,'ordinary explicit paused QA mode');
  assert.equal(status.minutes,scenario.minutes,'same exact fixture clock for backend comparison');
  assert.deepEqual(status.residents,['alex','mira',...seed.ids]);
  if(seed.ids.length){
    const handle=await page.waitForFunction(({ids,reload})=>{
      const portraits=__LifeSimMOBR4QA.portraits();
      const failed=portraits.filter(r=>ids.includes(r.id)&&r.source==='captured'&&r.persisted===false);
      const ready=ids.every(id=>portraits.some(r=>r.id===id&&
        (r.source==='cache'||(!reload&&r.source==='captured'&&r.persisted===true))));
      if(!ready&&!failed.length)return false;
      // The hydrator never retries a row once source is set. Preserve the
      // terminal instant instead of waiting 60 seconds for an impossible pass.
      return window.__gfx09PortraitPersistenceReceipt={ready,reload,failed,portraits,
        idb:window.__gfx09PortraitIDB?.snapshot()??null};
    },{ids:seed.ids,reload},{timeout:60000});
    let persistence;
    try{persistence=await handle.jsonValue();}finally{await handle.dispose();}
    assert.deepEqual(persistence.failed,[],
      'required portrait persistence failed; exact native IndexedDB receipt retained');
    assert.equal(persistence.ready,true,'unchanged cold/reload portrait persistence criterion');
    const studio=await page.evaluate(()=>__CASStudioQA.state());
    assert.equal(studio.runtimeReady,true);
    assert.ok(seed.ids.every(id=>studio.live.rigs.some(r=>r.id===id&&r.bones===104)));
  }
  assert.ok(status.legacyVisuals.alex&&status.legacyVisuals.mira,'real legacy actors present');
  const stages=await page.locator('#loading-stages [data-stage]').evaluateAll(nodes=>
    Object.fromEntries(nodes.map(n=>[n.dataset.stage,n.dataset.status])));
  assert.equal(stages.alex,'ready','actual Alex model ready');assert.equal(stages.mira,'ready','actual Mira model ready');
  const backend=await assertBackend(page,expected,mode,fault);
  await instrumentNative(page);
  const portraits=await page.evaluate(()=>__LifeSimMOBR4QA.portraits());
  return {reload,status,backend,stages,portraits,
    portraitIDB:await page.evaluate(()=>window.__gfx09PortraitIDB?.snapshot()??null),
    seeding:await page.evaluate(()=>window.__gfx09SeedEvidence)};
}

async function worldProgress(page,{deferFenceToCapture=false}={}){
  const before=await page.evaluate(()=>__CASStudioQA.counts());
  await page.waitForFunction(n=>__CASStudioQA.counts().worldFrames>=n+3,before.worldFrames,{timeout:45000});
  if(!deferFenceToCapture)
    await bounded(page.evaluate(async()=>{const pc=await import('playcanvas');await pc.Application.getApplication()?.graphicsDevice?.wgpu?.queue.onSubmittedWorkDone()}),45000,'submitted GPU work');
  const after=await page.evaluate(()=>__CASStudioQA.counts());
  assert.ok(after.worldFrames>=before.worldFrames+3,'actual world postrender progress');
  return {before,after};
}
async function inventory(page){
  return page.evaluate(async()=>{
    const pc=await import('playcanvas'),app=pc.Application.getApplication(),d=app.graphicsDevice;
    const vec=v=>v?[v.x,v.y,v.z]:null,rgba=v=>v?[v.r,v.g,v.b,v.a]:null;
    const enabled=c=>c.enabled&&c.entity.enabled;
    const components=[...app.root.findComponents('render'),...app.root.findComponents('model')].filter(enabled);
    const instances=new Set();for(const c of components)for(const m of c.meshInstances??c.model?.meshInstances??[])
      if(m.visible!==false)instances.add(m);
    const materials=[...new Set([...instances].map(m=>m.material).filter(Boolean))];
    const maps=['diffuseMap','normalMap','metalnessMap','glossMap','aoMap','emissiveMap','opacityMap','lightMap','sphereMap'];
    const textures=new Set(materials.flatMap(m=>maps.map(k=>m[k]).filter(Boolean)));
    const canvas=d.canvas,rect=canvas.getBoundingClientRect(),gl=d.gl;
    const debug=gl?.getExtension('WEBGL_debug_renderer_info');
    const stats=window.__LifeSimE1Stats();
    return {engineVersion:pc.version,backend:d.deviceType,isWebGPU:d.isWebGPU===true,
      userAgent:navigator.userAgent,secureContext:isSecureContext,apiAvailable:!!navigator.gpu,
      renderer:gl?(debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)):null,
      contextLost:d.contextLost===true||gl?.isContextLost?.()===true,
      viewport:[innerWidth,innerHeight],cssCanvas:[rect.width,rect.height],backing:[canvas.width,canvas.height],
      dpr:devicePixelRatio,maxPixelRatio:d.maxPixelRatio,
      cameras:app.root.findComponents('camera').filter(enabled).map(c=>({name:c.entity.name,
        position:vec(c.entity.getPosition()),euler:vec(c.entity.getEulerAngles()),fov:c.fov,
        rect:[c.rect.x,c.rect.y,c.rect.z,c.rect.w],layers:[...c.layers],clearColor:rgba(c.clearColor)})),
      lights:app.root.findComponents('light').filter(enabled).map(l=>({name:l.entity.name,type:l.type,
        intensity:l.intensity,color:rgba(l.color),castShadows:l.castShadows,shadowResolution:l.shadowResolution,
        shadowDistance:l.shadowDistance,shadowType:l.shadowType,numCascades:l.numCascades})),
      sceneColor:{exposure:app.scene.exposure,physicalUnits:app.scene.physicalUnits},
      cameraColor:app.root.findComponents('camera').map(c=>({name:c.entity.name,enabled:enabled(c),
        toneMapping:c.toneMapping,gammaCorrection:c.gammaCorrection,exposureScale:c.camera?.exposureScale??null})),
      ambient:rgba(app.scene.ambientLight),envAtlas:!!app.scene.envAtlas,skybox:!!app.scene.skybox,
      materials:{components:components.length,meshInstances:instances.size,uniqueMaterials:materials.length,
        standardMaterials:materials.filter(m=>m instanceof pc.StandardMaterial).length,
        toneMapped:materials.filter(m=>m.useTonemap===true).length,
        tonemapBypass:materials.filter(m=>m.useTonemap===false).length,
        mapCounts:Object.fromEntries(maps.map(k=>[k,materials.filter(m=>!!m[k]).length])),
        shadowCasters:[...instances].filter(m=>m.castShadow===true).length,
        uniqueMappedTextures:textures.size,textureDimensions:[...textures].map(t=>[t.width,t.height])
          .sort((a,b)=>a[0]-b[0]||a[1]-b[1])},
      drawCallCount:stats.drawCallCount,
      contact:window.__LifeSimContactShadows?.()??null,
      furniture:window.__LifeSimMeshyFurnitureStats?.()??null,pool:window.__LifeSimPoolVisualStats?.()??null,
      nativeRigs:(window.__A5World?.stats?.()??[]).map(({id,status,bones,visible,fallback,recipe,error})=>
        ({id,status,bones,visible,fallback,recipe,error})),
      receipt:window.__GFX09?.()??null,native:window.__gfx09NativeEvidence??null};
  });
}
function imageStats(bytes){
  const im=jpeg.decode(bytes,{useTArray:true}),sum=[0,0,0],sq=[0,0,0];
  const pixels=im.width*im.height;let nonblack=0;
  // Every pixel belongs to the canvas-only compositor capture. HUD portraits,
  // buttons and world DOM markers cannot supply a false variance witness.
  for(let k=0;k<im.data.length;k+=4){
    if(Math.max(im.data[k],im.data[k+1],im.data[k+2])>12)nonblack++;
    for(let c=0;c<3;c++){sum[c]+=im.data[k+c];sq[c]+=im.data[k+c]**2;}
  }
  const mean=sum.map(v=>v/Math.max(1,pixels));
  const spread=mean.map((v,c)=>Math.sqrt(Math.max(0,sq[c]/Math.max(1,pixels)-v*v)));
  return {scope:'full canvas with all other DOM hidden; real compositor pixels',
    image:[im.width,im.height],pixels,mean,spread,nonblack,nonblackFraction:nonblack/Math.max(1,pixels),
    thresholds:{channelAbove:12,minNonblackFraction:.10,minAverageSpread:3}};
}
function assertCaptureStable(before,after,label){
  assert.equal(after.autoRender,false,label+': automatic rendering remains held');
  assert.equal(after.renderNextFrame,false,label+': no unowned frame request');
  assert.deepEqual(after.violations,[],label+': no external render flag writer');
  for(const key of ['worldFrames','renderVersion','submitVersion'])
    assert.equal(after[key],before[key],label+': stable '+key);
}
const captureState=page=>bounded(page.evaluate(()=>window.__gfx09CaptureOwner.sample()),10000,'capture state');
async function captureFence(page,label){
  return bounded(page.evaluate(async()=>{
    const owner=window.__gfx09CaptureOwner,before=owner.sample(),device=owner.app.graphicsDevice;
    if(device.isWebGPU)await device.wgpu.queue.onSubmittedWorkDone();
    else device.gl.finish();
    return {backend:device.deviceType,kind:device.isWebGPU?'queue.onSubmittedWorkDone':'WebGL.finish',
      before,after:owner.sample()};
  }),45000,label);
}
async function captureCompositorFrames(page){
  return bounded(page.evaluate(async()=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return window.__gfx09CaptureOwner.sample();
  }),15000,'bounded compositor presentation opportunity');
}
function saveNativeReceipt(capture){
  if(!capture.native)return;
  const {receiptFile,...data}=capture.native,path=OUT+'/'+capture.label+'-native.json';
  const bytes=Buffer.from(JSON.stringify(data,null,2)+'\n');writeFileSync(path,bytes);
  capture.native.receiptFile={path,bytes:bytes.length,sha256:sha(bytes)};
}
async function snapshot(page,label){
  const capture={label,status:'running',scope:'temporary software capture quiescence for fixed-scene correctness',
    performanceQualification:false,globalRuntimePacingChange:false,fences:[]};
  (report.captures??=[]).push(capture);saveReport();
  let owned=false,primaryError=null;
  try{
    // Pause before a native queue wait. Waiting with autoRender still enabled
    // only fences an older prefix while hundreds of later frames can queue.
    const progress=await worldProgress(page,{deferFenceToCapture:true});capture.progress=progress;
    await page.waitForFunction(async()=>{
      const pc=await import('playcanvas'),app=pc.Application.getApplication();
      if(window.__CASStudioQA.state().active)return false;
      return !app.graphicsDevice.isWebGPU||!(await import('./runtime.mjs')).portraitBusy(app);
    },null,{timeout:45000});
    capture.claim=await bounded(page.evaluate(async label=>{
      const pc=await import('playcanvas'),app=pc.Application.getApplication(),d=app.graphicsDevice;
      if(window.__gfx09CaptureOwner)throw Error('capture already owned');
      if(document.hidden||window.__CASStudioQA.state().active)throw Error('world capture is hidden or Studio owns presentation');
      const gfxRuntime=d.isWebGPU?await import('./runtime.mjs'):null;
      if(gfxRuntime?.portraitBusy(app))throw Error('portrait still owns the render flags');
      const owner={label,app,previous:{autoRender:app.autoRender,renderNextFrame:app.renderNextFrame},
        violations:[],allowNext:false,allowedFrames:0,style:null,frameHandler:null,
        publishedFrameHandler:null,frameTimer:null};
      owner.sample=()=>({t:performance.now(),autoRender:app.autoRender,renderNextFrame:app.renderNextFrame,
        appFrame:app.frame,worldFrames:__CASStudioQA.counts().worldFrames,
        renderVersion:d.renderVersion??null,submitVersion:d.submitVersion??null,
        drawCallCount:app.stats.drawCallCount,allowedFrames:owner.allowedFrames,
        visibility:document.visibilityState,violations:owner.violations.slice()});
      const native=owner.nativeRead={applicable:d.isWebGPU,diagnosticOnly:true,
        phase:d.isWebGPU?'armed':'not-applicable',errors:[],metadata:null,stats:null,
        encoded:false,buffer:null,device:null,promise:null,png:null,rgbaBase64:null,
        lifetime:{bufferCreated:false,mapStarted:false,mapSettled:false,unmapped:false,destroyed:false,
          borrowedCanvasTextureDestroyed:false}};
      owner.nativeReceipt=()=>({applicable:native.applicable,diagnosticOnly:true,phase:native.phase,
        encoded:native.encoded,errors:native.errors.slice(),metadata:native.metadata,stats:native.stats,
        lifetime:{...native.lifetime},mapState:native.buffer?.mapState??native.finalMapState??null});
      owner.encodeNative=()=>{
        if(!native.applicable)return;
        native.phase='encoding';
        try{
          if(d.insideRenderPass)throw Error('same-frame copy attempted inside a render pass');
          if(d.canvas!==document.getElementById('game-canvas')||d.xrColorTexture||d.externalBackbuffer)
            throw Error('same-frame source is not the ordinary game canvas');
          // Borrow the texture already assigned by this frameStart. Calling
          // getCurrentTexture after presentation could acquire a new empty one.
          const texture=d.backBuffer?.impl?.assignedColorTexture;
          if(!texture)throw Error('no assigned canvas texture for this normal frame');
          const config=d.gpuContext?.getConfiguration?.();
          native.metadata={source:'graphicsDevice.backBuffer.impl.assignedColorTexture',
            atPostrender:owner.sample(),texture:{width:texture.width,height:texture.height,
              format:texture.format,sampleCount:texture.sampleCount,usage:texture.usage},
            backBuffer:{samples:d.backBuffer.samples,viewFormat:d.backBufferViewFormat??null},
            canvasConfiguration:config?{format:config.format,usage:config.usage,
              alphaMode:config.alphaMode,colorSpace:config.colorSpace}:null,
            canvasSize:[d.canvas.width,d.canvas.height]};
          if(texture.width!==d.canvas.width||texture.height!==d.canvas.height||texture.sampleCount!==1)
            throw Error('unexpected same-frame canvas extent or sample count');
          if(!(texture.usage&GPUTextureUsage.COPY_SRC))throw Error('canvas texture does not permit COPY_SRC');
          if(!['rgba8unorm','bgra8unorm','rgba8unorm-srgb','bgra8unorm-srgb'].includes(texture.format))
            throw Error('unsupported same-frame byte format: '+texture.format);
          const bytesPerRow=Math.ceil(texture.width*4/256)*256,size=bytesPerRow*texture.height;
          native.metadata.copy={bytesPerRow,rowsPerImage:texture.height,size,
            origin:[0,0,0],extent:[texture.width,texture.height,1],
            submission:'existing engine encoder, ordinary frameEnd submit; no separate submit'};
          native.device=d.wgpu;
          if(!native.device||gfxRuntime.graphicsLost(d))throw Error('native device lost before backbuffer staging allocation');
          native.lifetime.deviceCaptured=true;
          native.buffer=native.device.createBuffer({label:'GFX09 same-frame canvas readback',size,
            usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
          native.lifetime.bufferCreated=true;
          d.getCommandEncoder().copyTextureToBuffer({texture,mipLevel:0,origin:[0,0,0]},
            {buffer:native.buffer,offset:0,bytesPerRow,rowsPerImage:texture.height},
            {width:texture.width,height:texture.height,depthOrArrayLayers:1});
          native.encoded=true;native.phase='encoded-awaiting-normal-submit';
        }catch(error){native.errors.push({phase:'encode',message:String(error)});native.phase='encode-failed';}
      };
      owner.readNative=()=>{
        if(native.promise)return native.promise;
        native.promise=(async()=>{
          if(!native.applicable||!native.buffer)return {receipt:owner.nativeReceipt(),png:null,rgbaBase64:null};
          const buffer=native.buffer;
          try{
            native.phase='mapping';native.lifetime.mapStarted=true;
            try{
              await buffer.mapAsync(GPUMapMode.READ);
              native.lifetime.mapOutcome='resolved';
            }catch(error){native.lifetime.mapOutcome='rejected';throw error;}
            finally{
              native.lifetime.mapSettled=true;
              native.lifetime.sameNativeAfterMap=d.wgpu===native.device;
              native.lifetime.graphicsLostAfterMap=gfxRuntime.graphicsLost(d);
            }
            if(!native.lifetime.sameNativeAfterMap||native.lifetime.graphicsLostAfterMap)
              throw Error('native device changed or was lost during backbuffer readback');
            native.phase='reading-mapped-bytes';
            const {width,height,format}=native.metadata.texture,{bytesPerRow}=native.metadata.copy;
            const source=new Uint8Array(buffer.getMappedRange()),rgba=new Uint8ClampedArray(width*height*4);
            const bgra=format.startsWith('bgra'),sum=[0,0,0],sq=[0,0,0],min=[255,255,255],max=[0,0,0];
            let nonblack=0,alphaMin=255,alphaMax=0,alphaSum=0,opaque=0,transparent=0;
            for(let y=0;y<height;y++)for(let x=0;x<width;x++){
              const s=y*bytesPerRow+x*4,k=(y*width+x)*4;
              rgba[k]=source[s+(bgra?2:0)];rgba[k+1]=source[s+1];rgba[k+2]=source[s+(bgra?0:2)];rgba[k+3]=source[s+3];
              if(Math.max(rgba[k],rgba[k+1],rgba[k+2])>12)nonblack++;
              for(let c=0;c<3;c++){const v=rgba[k+c];sum[c]+=v;sq[c]+=v*v;min[c]=Math.min(min[c],v);max[c]=Math.max(max[c],v);}
              const a=rgba[k+3];alphaMin=Math.min(alphaMin,a);alphaMax=Math.max(alphaMax,a);alphaSum+=a;
              if(a===255)opaque++;if(a===0)transparent++;
            }
            const pixels=width*height,mean=sum.map(v=>v/pixels),spread=mean.map((v,c)=>Math.sqrt(Math.max(0,sq[c]/pixels-v*v)));
            const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',rgba));
            native.stats={width,height,pixels,rgb:{min,max,mean,spread,nonblack,nonblackFraction:nonblack/pixels,
              channelAbove:12},alpha:{min:alphaMin,max:alphaMax,mean:alphaSum/pixels,opaqueCount:opaque,transparentCount:transparent},
              rgbaSha256:[...hash].map(v=>v.toString(16).padStart(2,'0')).join(''),
              rowOrder:'native copied texture row order, no vertical flip',swizzle:bgra?'BGRA to RGBA':'none',
              pngAlpha:'display serialization through 2D canvas; raw RGBA artifact is authoritative'};
            let binary='';
            for(let offset=0;offset<rgba.length;offset+=32768)
              binary+=String.fromCharCode(...rgba.subarray(offset,offset+32768));
            native.rgbaBase64=btoa(binary);
            const output=document.createElement('canvas');output.width=width;output.height=height;
            const context=output.getContext('2d');if(!context)throw Error('off-DOM PNG canvas unavailable');
            context.putImageData(new ImageData(rgba,width,height),0,0);native.png=output.toDataURL('image/png');
            native.phase=native.errors.length?'failed':'complete';
          }catch(error){native.errors.push({phase:native.phase,message:String(error)});native.phase='failed';}
          finally{
            // A Node deadline never destroys a still-mapping buffer. This
            // finally runs only after the actual map promise has settled.
            if(native.lifetime.mapSettled){
              try{
                if(buffer.mapState==='mapped'){buffer.unmap();native.lifetime.unmapped=true;}
                native.finalMapState=buffer.mapState;buffer.destroy();native.lifetime.destroyed=true;native.buffer=null;
              }catch(error){native.errors.push({phase:'buffer-cleanup',message:String(error)});native.phase='failed';}
            }
          }
          return {receipt:owner.nativeReceipt(),png:native.png,rgbaBase64:native.rgbaBase64};
        })();
        return native.promise;
      };
      const before=owner.sample();
      owner.guard=()=>{
        if(app.autoRender!==false||(!owner.allowNext&&app.renderNextFrame!==false))
          owner.violations.push({autoRender:app.autoRender,renderNextFrame:app.renderNextFrame,
            worldFrames:__CASStudioQA.counts().worldFrames,allowedNext:owner.allowNext});
        app.autoRender=false;
        // The guard runs after update writers and before the normal render
        // condition. Unowned writes are recorded and fail; never silently pass.
        app.renderNextFrame=owner.allowNext;
        if(owner.allowNext){owner.allowNext=false;owner.allowedFrames++;}
      };
      window.__gfx09CaptureOwner=owner;
      app.autoRender=false;app.renderNextFrame=false;app.on('framerender',owner.guard);
      return {backend:d.deviceType,previous:owner.previous,before,held:owner.sample()};
    },label),10000,'capture ownership');
    owned=true;saveReport();
    const prior=await captureFence(page,'prior world queue drain');capture.fences.push(prior);saveReport();
    assertCaptureStable(capture.claim.held,prior.after,'prior queue drain');
    capture.frame=await bounded(page.evaluate(async()=>{
      const owner=window.__gfx09CaptureOwner,app=owner.app;
      const before=owner.sample();let atPostrender,atNextFrameUpdate;
      await new Promise((resolve,reject)=>{
        owner.frameHandler=()=>{
          atPostrender=owner.sample();owner.frameHandler=null;
          // Append a copy after the actual world render passes and before
          // the engine's frameEnd submission; this does not render a new scene.
          owner.encodeNative();
          // Public AppStats publishes this completed render at the start of
          // the next tick, before frameupdate. That next tick stays held.
          owner.publishedFrameHandler=()=>{
            clearTimeout(owner.frameTimer);owner.frameTimer=null;
            atNextFrameUpdate=owner.sample();owner.publishedFrameHandler=null;resolve();
          };
          app.once('frameupdate',owner.publishedFrameHandler);
        };
        app.once('postrender',owner.frameHandler);
        owner.frameTimer=setTimeout(()=>{
          if(owner.frameHandler)app.off('postrender',owner.frameHandler);
          owner.frameHandler=null;owner.frameTimer=null;
          if(owner.publishedFrameHandler)app.off('frameupdate',owner.publishedFrameHandler);
          owner.publishedFrameHandler=null;
          reject(Error('one normal world render did not complete'));
        },45000);
        owner.allowNext=true;app.renderNextFrame=true;
      });
      // postrender precedes frameEnd/submit. Resolve only on the next tick's
      // frameupdate; this continuation runs after that held tick has finished.
      return {before,atPostrender,atNextFrameUpdate,afterTick:owner.sample(),native:owner.nativeReceipt()};
    }),50000,'one scheduled normal world frame');saveReport();
    const rendered=capture.frame.afterTick;
    assert.equal(rendered.allowedFrames,1);assert.equal(rendered.worldFrames,prior.after.worldFrames+1);
    assert.equal(rendered.autoRender,false);assert.equal(rendered.renderNextFrame,false);
    assert.deepEqual(rendered.violations,[]);
    assert.ok(Number.isFinite(capture.frame.atNextFrameUpdate.drawCallCount)&&
      capture.frame.atNextFrameUpdate.drawCallCount>0,
      'nonzero actual draws in the captured normal frame');
    if(capture.claim.backend==='webgpu')assert.ok(rendered.submitVersion>prior.after.submitVersion,'captured frame submitted to native GPU');
    const completed=await captureFence(page,'captured world frame GPU completion');capture.fences.push(completed);saveReport();
    assertCaptureStable(rendered,completed.after,'captured frame GPU completion');
    capture.native={receipt:capture.frame.native};saveNativeReceipt(capture);saveReport();
    try{
      const readback=await bounded(page.evaluate(()=>window.__gfx09CaptureOwner.readNative()),45000,'same-frame native backbuffer map');
      capture.native.receipt=readback.receipt;
      if(readback.rgbaBase64){
        const path=OUT+'/'+label+'-native.rgba',bytes=Buffer.from(readback.rgbaBase64,'base64');
        assert.equal(bytes.length,readback.receipt.stats.width*readback.receipt.stats.height*4,'exact raw RGBA byte count');
        assert.equal(sha(bytes),readback.receipt.stats.rgbaSha256,'authoritative raw RGBA digest');writeFileSync(path,bytes);
        capture.native.raw={path,bytes:bytes.length,sha256:sha(bytes),
          format:'RGBA8, native copied row order, padding removed and BGRA swizzled; authoritative pixel bytes'};
        delete readback.rgbaBase64;
      }
      if(readback.png){
        assert.ok(readback.png.startsWith('data:image/png;base64,'),'native PNG encoding');
        const path=OUT+'/'+label+'-native.png',bytes=Buffer.from(readback.png.split(',')[1],'base64');writeFileSync(path,bytes);
        capture.native.png={path,bytes:bytes.length,sha256:sha(bytes),
          role:'2D canvas display serialization; use .rgba for authoritative RGB under zero alpha'};
        delete readback.png;
      }
    }catch(error){
      capture.native.waitError=String(error?.stack??error);
      capture.native.receipt=await bounded(page.evaluate(()=>window.__gfx09CaptureOwner.nativeReceipt()),10000,
        'native readback failure receipt').catch(e=>({receiptError:String(e)}));
    }
    saveNativeReceipt(capture);saveReport();
    capture.presented=await captureCompositorFrames(page);saveReport();
    assertCaptureStable(rendered,capture.presented,'presentation opportunity');
    const inv=await inventory(page);capture.inventory=inv;saveReport();
    const rect=await page.locator('#game-canvas').boundingBox();assert.ok(rect);
    const bar=await page.locator('#gfx09-bar').boundingBox();assert.ok(bar&&bar.height>=44);
    assert.deepEqual([rect.x,rect.y,rect.width,rect.height],
      [0,bar.y+bar.height,inv.viewport[0],inv.viewport[1]-bar.height],
      'canvas fills the game row beneath the dedicated laboratory controls');
    assert.deepEqual([rect.width,rect.height],inv.cssCanvas);
    capture.canvasRect=rect;capture.labBar=bar;
    const path=OUT+'/'+label+'.jpg',bytes=await page.screenshot({path,type:'jpeg',quality:92,timeout:45000});
    capture.hudScreenshot={path,sha256:sha(bytes),bytes:bytes.length};
    capture.afterHud=await captureState(page);saveReport();assertCaptureStable(rendered,capture.afterHud,'HUD screenshot');
    capture.domMask=await bounded(page.evaluate(()=>{
      const owner=window.__gfx09CaptureOwner,canvas=document.getElementById('game-canvas');
      const style=document.createElement('style');owner.style=style;
      style.textContent='body *,body *::before,body *::after{visibility:hidden!important}#game-canvas{visibility:visible!important}';
      document.head.append(style);
      const visibleOthers=[...document.body.querySelectorAll('*')].filter(e=>e!==canvas&&
        getComputedStyle(e).visibility==='visible'&&getComputedStyle(e).display!=='none'&&
        e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).map(e=>({tag:e.tagName,id:e.id}));
      return {kind:'temporary CSS visibility only; layout preserved',visibleOthers,
        canvasVisibility:getComputedStyle(canvas).visibility};
    }),10000,'canvas-only DOM mask');saveReport();
    assert.deepEqual(capture.domMask.visibleOthers,[],'only main canvas remains visible');
    assert.equal(capture.domMask.canvasVisibility,'visible');
    capture.maskPresented=await captureCompositorFrames(page);saveReport();
    assertCaptureStable(rendered,capture.maskPresented,'canvas-only compositor presentation');
    assert.deepEqual(await page.locator('#game-canvas').boundingBox(),rect,'DOM visibility did not change canvas layout');
    const canvasPath=OUT+'/'+label+'-canvas.jpg';
    const canvasBytes=await page.screenshot({path:canvasPath,type:'jpeg',quality:95,clip:rect,timeout:45000});
    capture.canvasScreenshot={path:canvasPath,sha256:sha(canvasBytes),bytes:canvasBytes.length,pixels:imageStats(canvasBytes)};
    capture.afterCanvas=await captureState(page);saveReport();
    assertCaptureStable(rendered,capture.afterCanvas,'canvas-only screenshot');
    // Keep the normal screenshot receipts even if the diagnostic copy/map
    // failed. Native-positive evidence never replaces the compositor gate.
    assert.equal(inv.contextLost,false);assert.equal(inv.engineVersion,'2.24.1');assert.equal(inv.secureContext,true);
    assert.ok(inv.backing.every(n=>n>100)&&inv.materials.meshInstances>0&&inv.cameras.length&&inv.lights.length);
    assert.equal(inv.furniture?.failures,0,'no procedural furniture fallback');
    assert.deepEqual(inv.native?.lost??[],[],'no unexpected native GPU device loss');
    if(inv.receipt)assert.deepEqual(inv.receipt.gpuErrors,[],'clean native GPU validation');
    assert.equal(capture.native.waitError,undefined,'native diagnostic completed within its bound');
    if(capture.native.receipt.applicable){
      assert.equal(capture.native.receipt.phase,'complete');assert.equal(capture.native.receipt.encoded,true);
      assert.deepEqual(capture.native.receipt.errors,[]);
      assert.equal(capture.native.receipt.lifetime.mapSettled,true);
      assert.equal(capture.native.receipt.lifetime.sameNativeAfterMap,true);
      assert.equal(capture.native.receipt.lifetime.graphicsLostAfterMap,false);
      assert.equal(capture.native.receipt.lifetime.destroyed,true);
    }
    const pixels=capture.canvasScreenshot.pixels;
    assert.deepEqual(pixels.image,inv.cssCanvas.map(Math.round),'canvas-only capture excludes the separate laboratory row');
    assert.ok(pixels.pixels>1000&&pixels.spread.reduce((a,b)=>a+b)/3>pixels.thresholds.minAverageSpread,
      'actual canvas must contain nonuniform world pixels');
    assert.ok(pixels.nonblackFraction>=pixels.thresholds.minNonblackFraction,
      'actual canvas needs meaningful nonblack coverage: '+JSON.stringify(pixels));
    capture.status='passed';saveReport();
    return {inventory:inv,progress,capture,screenshot:capture.hudScreenshot,canvasScreenshot:capture.canvasScreenshot};
  }catch(error){primaryError=error;capture.status='failed';capture.failure=String(error?.stack??error);saveReport();throw error;}
  finally{
    try{
      capture.restoration=await bounded(page.evaluate(label=>{
        const owner=window.__gfx09CaptureOwner;
        if(!owner||owner.label!==label)return {owned:false};
        const app=owner.app,before=owner.sample();
        if(owner.frameHandler)app.off('postrender',owner.frameHandler);
        if(owner.publishedFrameHandler)app.off('frameupdate',owner.publishedFrameHandler);
        clearTimeout(owner.frameTimer);app.off('framerender',owner.guard);owner.style?.remove();
        // If a preceding gate failed before mapping began, transfer the owned
        // buffer to a real map settlement continuation. No timeout destroys it.
        if(owner.nativeRead.buffer&&!owner.nativeRead.lifetime.mapStarted)
          void owner.readNative().catch(error=>owner.nativeRead.errors.push({phase:'deferred-map-cleanup',message:String(error)}));
        app.autoRender=owner.previous.autoRender;app.renderNextFrame=owner.previous.renderNextFrame;
        const after=owner.sample(),styleRemoved=!owner.style?.isConnected;
        const native=owner.nativeReceipt();
        delete window.__gfx09CaptureOwner;
        return {owned:true,before,expected:owner.previous,after,styleRemoved,native,
          bufferRetainedForPendingMap:native.lifetime.bufferCreated&&!native.lifetime.mapSettled};
      },label),10000,'restore exact capture ownership');saveReport();
      if(capture.restoration.native){
        capture.native??={};capture.native.finalLifetimeReceipt=capture.restoration.native;
        saveNativeReceipt(capture);saveReport();
      }
      if(owned){
        assert.equal(capture.restoration.owned,true);assert.equal(capture.restoration.styleRemoved,true);
        for(const key of ['autoRender','renderNextFrame'])
          assert.equal(capture.restoration.after[key],capture.restoration.expected[key],'restore exact '+key);
      }
    }catch(error){
      capture.status='failed';capture.restorationFailure=String(error?.stack??error);saveReport();
      if(primaryError)throw new AggregateError([primaryError,error],'Snapshot and exact restoration failed',{cause:primaryError});
      throw error;
    }
  }
}
function compareWorld(control,candidate){
  assert.equal(control.fixtureSha256,candidate.fixtureSha256);
  for(const field of ['residents','scene','minutes','paused'])
    assert.deepEqual(candidate.boot.status[field],control.boot.status[field],'same scene '+field);
  for(const field of ['viewport','cssCanvas','backing','dpr','maxPixelRatio','cameras','lights',
    'sceneColor','cameraColor','ambient','envAtlas','skybox','materials','nativeRigs'])
    assert.deepEqual(candidate.world.inventory[field],control.world.inventory[field],'same world policy/resources '+field);
  assert.deepEqual(candidate.world.inventory.contact,control.world.inventory.contact,'published contact policy');
  report.comparisons.push({scenario:control.scenario,original:control.id,candidate:candidate.id,
    sameFixture:true,sameSceneClock:true,sameWorldPolicyAndResources:true,
    screenshots:[control.world.screenshot.path,candidate.world.screenshot.path],
    canvasScreenshots:[control.world.canvasScreenshot.path,candidate.world.canvasScreenshot.path],
    pixelEquivalenceClaim:false});saveReport();
}

function assertRestored(r){
  assert.ok(r&&r.exactRoots&&r.exactLayers&&r.sameCanvas&&r.sameDevice&&r.previewRows===0,'Studio restores world ownership');
  for(const key of ['world','camera','rigs','textures','skinIds','textureVram','canvas'])
    assert.deepEqual(r.after[key],r.before[key],'Studio restores '+key);
  assert.ok(Number.isInteger(r.before.textures)&&Number.isInteger(r.before.textureVram)&&
    Array.isArray(r.before.skinIds)&&r.before.skinIds.length>=4,'actual GPU resource registry accounting');
}
async function casCycle(page,seed,row){
  const state=()=>page.evaluate(()=>__CASStudioQA.state());
  const ready=()=>page.waitForFunction(()=>{const s=__CASStudioQA.state();
    return s.lease?.phase==='ready'&&s.preview?.ready&&s.preview?.lastRender;},null,{timeout:120000});
  const closed=async()=>{
    await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
    const s=await state();assert.equal(s.active,false);assert.equal(s.lease,null);assert.equal(s.preview,null);
    assertRestored(s.last);return s;
  };
  await page.locator('#view-toggle').tap();await page.locator('#menu-cas-create-btn').tap();
  await page.locator('#cas-create-dialog[open]').waitFor();
  const saved=await storage(page,seed),before=await state();
  await page.locator('#cas-studio-qa-open').tap();await ready();
  const open=await state(),frames=await page.evaluate(()=>__CASStudioQA.counts());
  assert.equal(open.preview.rows.length,1);
  assert.ok(open.preview.rows[0].visible&&open.preview.rows[0].bones===104&&!open.preview.rows[0].fallback);
  assert.deepEqual(open.world,before.world);assert.equal(open.live.camera.enabled,false);
  await bounded(page.evaluate(async()=>{const pc=await import('playcanvas');await pc.Application.getApplication()?.graphicsDevice?.wgpu?.queue.onSubmittedWorkDone()}),45000,'Studio submitted GPU work');
  const studioScreenshot=OUT+'/'+row.id+'-studio.jpg';
  await page.screenshot({path:studioScreenshot,type:'jpeg',quality:92,timeout:45000});
  const portrait=await bounded(page.evaluate(async()=>{
    const canvas=await __CASStudioQA.portrait();
    if(!canvas)throw Error('tracked native portrait returned no canvas');
    const context=canvas.getContext('2d');if(!context)throw Error('portrait readback canvas has no 2D context');
    const data=context.getImageData(0,0,canvas.width,canvas.height).data;
    const sum=[0,0,0],sq=[0,0,0];let visible=0,nonzero=0;
    for(let i=0;i<data.length;i+=4)if(data[i+3]){
      visible++;if(data[i]+data[i+1]+data[i+2]>15)nonzero++;
      for(let c=0;c<3;c++){sum[c]+=data[i+c];sq[c]+=data[i+c]**2;}
    }
    const mean=sum.map(v=>v/Math.max(1,visible));
    const spread=mean.map((v,c)=>Math.sqrt(Math.max(0,sq[c]/Math.max(1,visible)-v*v)));
    return {width:canvas.width,height:canvas.height,visible,nonzero,mean,spread,png:canvas.toDataURL('image/png')};
  }),120000,'native Studio portrait readback');
  assert.equal(portrait.width,128);assert.equal(portrait.height,128);
  assert.ok(portrait.visible>128&&portrait.nonzero>128&&portrait.spread.reduce((a,b)=>a+b)/3>3,
    'nonblank actual WebGPU render-target portrait readback');
  assert.ok(portrait.png.startsWith('data:image/png;base64,'));
  const png=Buffer.from(portrait.png.split(',')[1],'base64'),portraitPath=OUT+'/'+row.id+'-portrait.png';
  writeFileSync(portraitPath,png);delete portrait.png;
  assert.deepEqual(await page.evaluate(()=>__CASStudioQA.counts()),frames,'world remains suspended through portrait');
  assert.deepEqual((await state()).world,before.world);
  await page.locator('#studio-native-close').tap();const after=await closed();
  const positive={open:open.preview,last:after.last,studioScreenshot,
    portrait:{...portrait,path:portraitPath,bytes:png.length,sha256:sha(png)},
    storage:assertStorage(saved,await storage(page,seed),'portrait close'),
    resumed:await worldProgress(page)};
  row.cas={positive};saveReport();
  await page.locator('#cas-studio-qa-open').tap();await ready();
  const syntheticBefore=await state(),syntheticStorage=await storage(page,seed);
  await page.evaluate(async()=>{
    const pc=await import('playcanvas');
    window.__gfx09SyntheticNative=pc.Application.getApplication().graphicsDevice.wgpu;
  });
  const lossInjection=await page.evaluate(async()=>{const pc=await import('playcanvas');const {syntheticGraphicsContext}=await import('./runtime.mjs');return syntheticGraphicsContext(pc.Application.getApplication().graphicsDevice,'lost');});
  assert.deepEqual(lossInjection,{scope:'application-only',phase:'lost',addressedWatchers:2,notified:2},
    'same world and Studio application callbacks, without engine event broadcast');
  const cancelled=await closed();
  await page.waitForFunction(()=>!document.getElementById('viewport-recovery').hidden&&
    document.getElementById('viewport-health-details').textContent.startsWith('3D: webgl-lost'),
    null,{timeout:45000});
  const lossViewport=await page.locator('#viewport-health-details').textContent();
  const lossStorage=assertStorage(syntheticStorage,await storage(page,seed),'synthetic loss cancellation');
  const lossReceipt=await page.evaluate(()=>__GFX09());
  const nativeEvents=receipt=>receipt.events.filter(e=>
    ['devicelost','devicerestored','devicerestorefailed'].includes(e.kind));
  assert.deepEqual(lossReceipt.events,[],'application probe has no engine lifecycle receipt');
  assert.deepEqual(nativeEvents(lossReceipt),[],'synthetic cancellation must not notify engine resource owners');
  row.cas.synthetic={status:'cancelled',kind:'application callbacks only; no engine/native device-loss event',
    inFlightReadbackRaceClaim:false,nativeRecoveryClaim:false,open:syntheticBefore.preview,
    last:cancelled.last,storage:lossStorage,lossInjection,lossViewport,lossReceipt};saveReport();
  const restoreInjection=await page.evaluate(async()=>{const pc=await import('playcanvas');const {syntheticGraphicsContext}=await import('./runtime.mjs');return syntheticGraphicsContext(pc.Application.getApplication().graphicsDevice,'restored');});
  assert.deepEqual(restoreInjection,{scope:'application-only',phase:'restored',addressedWatchers:1,notified:1},
    'only surviving world callback is restored after Studio disposed its listener');
  await page.waitForFunction(()=>document.getElementById('viewport-recovery').hidden,null,{timeout:45000});
  const restored=await worldProgress(page),receipt=await page.evaluate(()=>__GFX09());
  const nativePreserved=await page.evaluate(async()=>{
    const pc=await import('playcanvas'),device=pc.Application.getApplication().graphicsDevice;
    const result={sameNative:device.wgpu===window.__gfx09SyntheticNative,
      contextLost:device.contextLost===true,nativeLost:window.__gfx09NativeEvidence.lost.slice()};
    delete window.__gfx09SyntheticNative;return result;
  });
  assert.deepEqual(nativePreserved,{sameNative:true,contextLost:false,nativeLost:[]});
  assert.deepEqual(receipt.events,[],'application probe does not add native lifecycle receipts');
  assert.deepEqual(nativeEvents(receipt),[],'application probe never impersonates native recovery');
  assert.deepEqual(receipt.gpuErrors,[]);
  Object.assign(row.cas.synthetic,{status:'passed',restoreInjection,nativePreserved,restored,receipt});saveReport();
  await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();
  await page.locator('#cas-create-dialog').waitFor({state:'hidden'});
  row.cas.finalStorage=assertStorage(saved,await storage(page,seed),'creator close');
  row.cas.after=await snapshot(page,row.id+'-after-cas');saveReport();
}

async function runCase(browser,engine,scenario,mode,{fault=null,cas=false,reload=false}={}){
  const fixture=gfx09Fixture(scenario.count,scenario.minutes);
  const seed={...fixture,key:LAB_STORAGE_KEYS[fixture.key],tour:LAB_STORAGE_KEYS[fixture.tour]};
  const expected=mode==='webgpu'&&!fault?'webgpu':'webgl2';
  const id=engine+'-'+scenario.id+'-'+(fault??mode),row={id,scenario:scenario.id,engine,mode,fault,
    fixtureSha256:seed.hash,expectedBackend:expected,status:'running',errors:[],http:[],warnings:[],injectedDiagnostics:[]};
  report.cases.push(row);saveReport();console.log('GFX09_CASE_START',id);
  const ctx=await browser.newContext({viewport:{width:scenario.width,height:scenario.height},
    deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'allow'});
  const page=await ctx.newPage();page.setDefaultTimeout(45000);page.setDefaultNavigationTimeout(60000);
  page.on('pageerror',error=>row.errors.push(String(error)));
  page.on('crash',()=>row.errors.push('renderer-crash'));
  page.on('response',response=>{if(response.status()>=400)row.http.push({status:response.status(),url:response.url()})});
  page.on('console',message=>{
    const text=message.text(),type=message.type();
    if(fault==='reject'&&text.includes(INJECTED)){row.injectedDiagnostics.push({type,text});return;}
    if(type==='error')row.errors.push(text);
    else if(/Meshy visual unavailable|Meshy Mira visual unavailable|Using procedural furniture fallback|CAS_STARTUP_BLOCKED|GPUValidationError|WebGPU.*(?:error|failed)|shader.*(?:error|failed)|pipeline.*(?:error|failed)/i.test(text))
      row.warnings.push({type,text});
  });
  await observePortraitIDB(ctx);
  await ctx.addInitScript(({seed,fault,injected})=>{
    performance.setResourceTimingBufferSize(4096);
    const existed=localStorage.getItem(seed.key)!==null;
    if(!existed)localStorage.setItem(seed.key,seed.raw);
    localStorage.setItem(seed.tour,'done');
    window.__gfx09SeedEvidence={existed,seeded:!existed};
    const available=!!navigator.gpu;window.__gfx09Fault={kind:fault,naturalApiAvailable:available,calls:0};
    if(fault==='absent'&&available)Object.defineProperty(navigator,'gpu',{configurable:true,value:undefined});
    if(fault==='reject')Object.defineProperty(navigator,'gpu',{configurable:true,value:{requestAdapter:()=>{
      window.__gfx09Fault.calls++;return Promise.reject(new Error(injected));
    }}});
  },{seed,fault,injected:INJECTED});
  try{
    row.boot=await boot(page,seed,scenario,{mode,expected,fault});
    row.worker=await page.evaluate(()=>({lab:__GFX09Lab(),controller:navigator.serviceWorker.controller?.scriptURL}));
    assert.equal(row.worker.lab.state,'running');assert.equal(row.worker.lab.build,report.source.buildId);
    assert.equal(row.worker.controller,ORIGIN+'/gfx09/sw.js');
    assert.equal(row.boot.seeding.seeded,true,'fresh isolated disposable fixture');
    row.world=await snapshot(page,id);row.storage=storageReceipt(await storage(page,seed));saveReport();
    if(cas)await casCycle(page,seed,row);
    if(reload){
      const before=await storage(page,seed),beforeStatus=await page.evaluate(()=>__LifeSimMOBR4QA.status());
      row.reload={boot:await boot(page,seed,scenario,{reload:true,mode,expected,fault})};
      assert.equal(row.reload.boot.seeding.existed,true);assert.equal(row.reload.boot.seeding.seeded,false,'reload never reseeds');
      assert.deepEqual(row.reload.boot.status.residents,beforeStatus.residents,'resident identity survives reload');
      row.reload.storage=assertStorage(before,await storage(page,seed),'isolated laboratory reload');
      row.reload.world=await snapshot(page,id+'-reload');saveReport();
    }
    row.finalBackend=await assertBackend(page,expected,mode,fault);
    const native=await page.evaluate(()=>window.__gfx09NativeEvidence);
    assert.deepEqual(native?.lost??[],[],'no native device loss before deliberate browser teardown');
    if(cas){
      const kinds=row.finalBackend.receipt.events.map(e=>e.kind);
      assert.deepEqual(kinds.filter(x=>['devicelost','devicerestored','devicerestorefailed'].includes(x)),[],
        'no native engine lifecycle events during application-only probe');
    }else if(row.finalBackend.receipt)assert.deepEqual(row.finalBackend.receipt.events,[],'no unexplained engine device events');
    assert.deepEqual(row.errors,[],'no uncaught/console errors');assert.deepEqual(row.http,[],'no failed HTTP');
    assert.deepEqual(row.warnings,[],'no shader/validation/model fallback diagnostics');
    row.status='passed';saveReport();console.log('GFX09_CASE_PASS',id,expected);return row;
  }catch(error){
    row.status='failed';row.failure=String(error?.stack??error);
    row.diagnostic=await bounded(page.evaluate(()=>({status:window.__LifeSimMOBR4QA?.status(),
      portraits:window.__LifeSimMOBR4QA?.portraits(),rigs:window.__A5World?.stats?.(),
      portraitPersistence:window.__gfx09PortraitPersistenceReceipt??null,
      portraitIDB:window.__gfx09PortraitIDB?.snapshot()??null,
      studio:window.__CASStudioQA?.state(),receipt:window.__GFX09?.(),native:window.__gfx09NativeEvidence,
      worldCounts:window.__CASStudioQA?.counts(),loading:document.getElementById('loading')?.innerText})),
    10000,'failure diagnostic').catch(error=>({collectionError:String(error)}));
    saveReport();
    await page.screenshot({path:OUT+'/'+id+'-failure.jpg',type:'jpeg',quality:85,timeout:15000}).catch(()=>{});
    const diagnostic=row.diagnostic,s=diagnostic?.status;
    console.error('GFX09_CASE_FAILED',id,JSON.stringify({error:String(error),diagnostic:{
      receipt:diagnostic?.receipt,portraits:diagnostic?.portraits,
      portraitPersistence:diagnostic?.portraitPersistence,portraitIDB:diagnostic?.portraitIDB,
      status:s?{ready:s.ready,locked:s.locked,residents:s.residents,minutes:s.minutes,
        paused:s.paused,sceneCount:s.scene?.length,legacyVisuals:s.legacyVisuals}:null,
      studioActive:diagnostic?.studio?.active,worldCounts:diagnostic?.worldCounts,
      collectionError:diagnostic?.collectionError},
      errors:row.errors,http:row.http,warnings:row.warnings}));saveReport();throw error;
  }finally{await ctx.close();saveReport();}
}
async function collectCase(browser,engine,scenario,mode,options={}){
  const index=report.cases.length;
  try{return await runCase(browser,engine,scenario,mode,options);}
  catch(error){
    let row=report.cases[index];
    if(!row){
      row={id:engine+'-'+scenario.id+'-'+(options.fault??mode),scenario:scenario.id,engine,mode,
        fault:options.fault??null,status:'failed',failure:String(error?.stack??error)};
      report.cases.push(row);
    }
    row.status='failed';row.failure??=String(error?.stack??error);
    report.errors.push({phase:'case',id:row.id,message:String(error?.stack??error)});saveReport();
    console.error('GFX09_COLLECTED_CASE_FAILURE',row.id,String(error));
    return row;
  }
}

let chromiumBrowser,webkitBrowser;
try{
  await qualifySource();
  report.fixtures=scenarios.map(scene=>({scenario:scene.id,residents:scene.count,minutes:scene.minutes,
    viewport:[scene.width,scene.height],sha256:gfx09Fixture(scene.count,scene.minutes).hash}));
  console.log('GFX09_FIXTURE_PREFLIGHT_PASS',JSON.stringify(report.fixtures));saveReport();
  chromiumBrowser=await chromium.launch({channel:'chromium',headless:false,args:chromiumArgs});
  report.browsers.chromium={version:chromiumBrowser.version(),channel:'chromium',headless:false,args:chromiumArgs,
    mode:'headed-xvfb',display:process.env.DISPLAY??null,
    adapterTarget:'bundled SwiftShader / Vulkan, software compilation compatibility only'};saveReport();
  const browserCdp=await bounded(chromiumBrowser.newBrowserCDPSession(),15000,'GPU system info CDP session');
  try{
    report.browsers.chromium.systemInfo=await bounded(browserCdp.send('SystemInfo.getInfo'),15000,'GPU system info');
    writeFileSync(OUT+'/gpu-system-info.json',JSON.stringify(report.browsers.chromium.systemInfo,null,2)+'\n');
    saveReport();
  }finally{await bounded(browserCdp.detach(),5000,'GPU system info CDP detach');}
  for(const scenario of scenarios){
    const control=await collectCase(chromiumBrowser,'chromium',scenario,'webgl2');
    const candidate=await collectCase(chromiumBrowser,'chromium',scenario,'webgpu',
      {cas:scenario.id==='4-day-390',reload:scenario.id==='4-day-390'});
    if(control.status==='passed'&&candidate.status==='passed'){
      try{compareWorld(control,candidate);}
      catch(error){
        report.errors.push({phase:'comparison',scenario:scenario.id,message:String(error?.stack??error)});saveReport();
        console.error('GFX09_COMPARISON_FAILED',scenario.id,String(error));
      }
    }
  }
  await collectCase(chromiumBrowser,'chromium',fallbackScenario,'webgpu',{fault:'reject'});
  await chromiumBrowser.close();chromiumBrowser=null;
  webkitBrowser=await webkit.launch();
  report.browsers.webkit={version:webkitBrowser.version(),physicalSafari:false,
    purpose:'API absence fallback; natural capability availability recorded before any explicit mask'};saveReport();
  await collectCase(webkitBrowser,'webkit',fallbackScenario,'webgpu',{fault:'absent'});
  report.finalCounts={cases:report.cases.length,comparisons:report.comparisons.length,
    actualWebGpuScenes:report.cases.filter(row=>row.finalBackend?.isWebGPU===true).length,
    fallbackCases:report.cases.filter(row=>row.fault&&row.finalBackend?.receipt?.fallback===true).length,
    passedCases:report.cases.filter(row=>row.status==='passed').length,
    failedCases:report.cases.filter(row=>row.status!=='passed').map(row=>row.id)};saveReport();
  assert.equal(report.cases.length,8);assert.equal(report.comparisons.length,3);
  assert.equal(report.cases.filter(row=>row.finalBackend?.isWebGPU===true).length,3,'three actual WebGPU scenes');
  assert.equal(report.cases.filter(row=>row.fault&&row.finalBackend?.receipt?.fallback===true).length,2);
  assert.ok(report.cases.every(row=>row.status==='passed'),'all eight independent cases must pass');
  assert.deepEqual(report.errors,[],'no collected case or comparison failure may qualify');
  report.status='passed';saveReport();
  console.log('GFX09_BROWSER_PASS',JSON.stringify({cases:report.cases.length,comparisons:report.comparisons.length,
    actualWebGpuScenes:3,fallbackCases:2,report:OUT+'/browser-report.json'}));
}catch(error){
  report.status='failed';report.errors.push({message:String(error?.stack??error)});saveReport();throw error;
}finally{
  await chromiumBrowser?.close();await webkitBrowser?.close();saveReport();
}

