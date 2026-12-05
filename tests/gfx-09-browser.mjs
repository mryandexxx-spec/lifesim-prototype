/** GFX-09 bounded compatibility gate, run only in the declared CI container.
 * Exact archived Pages originals plus seven declared additive laboratory files.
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

const BASE_HEAD='6a2717f97c30db84f315bd08e2bbad79e7d13199';
const BASE_TREE='89ae16a8c5f9de46c2db472abe44bd153f6fb727';
const ORIGIN='http://127.0.0.1:8765';
const OUT='artifacts/gfx-09';
const INJECTED='GFX09 injected adapter rejection';
const sha=value=>createHash('sha256').update(value).digest('hex');
const json=path=>JSON.parse(readFileSync(path,'utf8'));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const additions=['gfx09.html','gfx09/adapter.mjs','gfx09/cas-portrait-capture.mjs',
  'gfx09/cas-studio-host.mjs','gfx09/cas-studio-preview.mjs','gfx09/game.js','gfx09/runtime.mjs'].sort();
// Chromium 141's own WebGPU SwiftShader/Vulkan pixel-test configuration.
// Full Chromium is intentional: Playwright's default headless shell is not used.
const chromiumArgs=['--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader',
  '--enable-features=Vulkan','--use-angle=swiftshader','--use-vulkan=swiftshader',
  '--disable-vulkan-surface','--enable-unsafe-swiftshader','--disable-dev-shm-usage'];
mkdirSync(OUT,{recursive:true});
const report={schema:'lifesim-gfx09-browser-v1',status:'running',
  scope:'bounded real backend compilation, world rendering, portrait readback and fallback',
  physicalDevice:false,performanceQualification:false,soak:false,
  nativeGpuLossRecovery:'OPEN: only explicitly synthetic engine-event cancellation is exercised',
  iphoneSafariAndPwa:'OPEN: Linux WebKit and Chromium do not qualify physical iPhone Safari/PWA',
  serviceWorkers:'blocked; reload exercises browser cache, not an installed PWA',
  baselineHead:BASE_HEAD,baselineTree:BASE_TREE,baselinePagesRun:47577400819,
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
  const passport=json('gfx-site-passport.json'),manifest=json(OUT+'/stage-manifest.json');
  assert.equal(passport.head,BASE_HEAD,'exact published source head');
  assert.equal(passport.tree,BASE_TREE,'exact published source tree');
  assert.equal(manifest.schema,'lifesim-gfx09-stage-v1');
  assert.equal(manifest.baselineHead,BASE_HEAD);assert.equal(manifest.baselineTree,BASE_TREE);
  assert.equal(manifest.ciOnly,true);assert.equal(manifest.productionDefaultChanged,false);
  assert.equal(manifest.originalsUnchanged,true);
  assert.deepEqual(manifest.allowedAdditions,additions,'only declared laboratory additions');
  assert.deepEqual(Object.keys(manifest.stagedFiles).sort(),additions);
  const original={...passport.files},omitted=[];
  assert.equal(passport.fileCount,Object.keys(original).length,'passport entry count');
  assert.equal(passport.siteBytes,Object.values(original).reduce((sum,f)=>sum+f.bytes,0),'passport byte sum');
  // This is the exact already-declared Pages packaging exception. No runtime
  // file, nonempty marker, nested marker or other missing file is accepted.
  if(original['.nojekyll']&&!manifest.baselineFiles['.nojekyll']){
    assert.deepEqual(original['.nojekyll'],{sha256:sha(Buffer.alloc(0)),bytes:0});
    delete original['.nojekyll'];omitted.push('.nojekyll');
  }
  assert.deepEqual(manifest.baselineFiles,original,'stage baseline equals published passport');
  for(const [path,want] of Object.entries(original))
    assert.deepEqual(digestFile(safeFile('site',path)),want,'unchanged release bytes: '+path);
  for(const [path,want] of Object.entries(manifest.stagedFiles))
    assert.deepEqual(digestFile(safeFile('site',path)),want,'staged bytes: '+path);
  assert.deepEqual(fileSet('site'),[...Object.keys(original),...additions].sort(),'exact additive site file set');
  for(const [path,want] of Object.entries(manifest.pinnedInputs))
    assert.deepEqual(original[path],want,'pinned original: '+path);
  for(const [path,want] of Object.entries(manifest.helperSources)){
    assert.deepEqual(digestFile(safeFile('.',path)),want,'authored helper source: '+path);
    assert.deepEqual(manifest.stagedFiles['gfx09/'+path.split('/').at(-1)],want,'copied helper bytes');
  }
  assert.deepEqual(digestFile('scripts/gfx-09-stage.py'),manifest.stagingScript,'exact staging script');
  const served={};
  // Bind the running server to the qualified local artifact, including every
  // staged module and the untouched production entry, game and engine.
  for(const path of [...additions,'index.html','src/game.js','vendor/playcanvas.mjs']){
    const response=await fetch(ORIGIN+'/'+path,{signal:AbortSignal.timeout(30000)});
    assert.equal(response.status,200,'served source status: '+path);
    const bytes=Buffer.from(await response.arrayBuffer());served[path]={sha256:sha(bytes),bytes:bytes.length};
    assert.deepEqual(served[path],manifest.stagedFiles[path]??original[path],'served source bytes: '+path);
  }
  const pkg=json('package.json'),engine=json('node_modules/playcanvas/package.json');
  assert.equal(pkg.devDependencies.playcanvas,'2.24.1');assert.equal(engine.version,'2.24.1');
  assert.equal(json('node_modules/playwright/package.json').version,'1.56.1','declared CI browser bundle');
  report.source={head:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),
    releasePassportSha256:sha(readFileSync('gfx-site-passport.json')),
    stageManifestSha256:sha(readFileSync(OUT+'/stage-manifest.json')),
    originalFilesVerified:Object.keys(original).length,originalBytesVerified:passport.siteBytes,
    omittedEmptyPackagingMarkers:omitted,allRuntimeFilesExact:true,
    stagedFilesVerified:additions.length,served,engineVersion:engine.version,
    platform:process.platform,arch:process.arch,runner:process.env.RUNNER_OS??null};
  saveReport();console.log('GFX09_SOURCE_PASS',JSON.stringify(report.source));
}

const query='mob=qa&furniture=qa&cas-studio=qa&lot-e1=qa&pool=qa&garden-start-paused=1&contact=qa';
const urlFor=mode=>ORIGIN+(mode==='original'?'/index.html?':'/gfx09.html?gfx09='+mode+'&')+query;
const scenarios=[{id:'2-day-320',count:2,minutes:720,width:320,height:568},
  {id:'4-day-390',count:4,minutes:720,width:390,height:844},
  {id:'4-night-390',count:4,minutes:60,width:390,height:844}];
const fallbackScenario=scenarios.find(scene=>scene.id==='4-day-390');
assert.ok(fallbackScenario,'fallback retains native resident portrait coverage');

async function storage(page,seed){
  const all=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort()
    .map(key=>[key,localStorage.getItem(key)])));
  const save=Object.fromEntries(Object.entries(all).filter(([key])=>key===seed.key||key.startsWith(seed.key+'.')));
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
  if(mode==='original')assert.equal(actual.receipt,null,'ordinary index has no staged renderer adapter');
  else{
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
    await page.waitForFunction(({ids,reload})=>ids.every(id=>
      __LifeSimMOBR4QA.portraits().some(r=>r.id===id&&
        (r.source==='cache'||(!reload&&r.source==='captured'&&r.persisted===true)))),
    {ids:seed.ids,reload},{timeout:60000});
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
    seeding:await page.evaluate(()=>window.__gfx09SeedEvidence)};
}

async function worldProgress(page){
  const before=await page.evaluate(()=>__CASStudioQA.counts());
  await page.waitForFunction(n=>__CASStudioQA.counts().worldFrames>=n+3,before.worldFrames,{timeout:45000});
  await bounded(page.evaluate(async()=>{if(window.__GFX09WaitGpu)await __GFX09WaitGpu()}),45000,'submitted GPU work');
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
function imageStats(bytes,rect){
  const im=jpeg.decode(bytes,{useTArray:true}),sum=[0,0,0],sq=[0,0,0];let pixels=0;
  // Central world region; keep the HUD in the original screenshot. This is a
  // coarse nonuniform-frame witness, not a semantic or pixel-equivalence test.
  const x0=Math.max(0,Math.floor(rect.x+rect.width*.12)),x1=Math.min(im.width,Math.floor(rect.x+rect.width*.88));
  const y0=Math.max(0,Math.floor(rect.y+rect.height*.20)),y1=Math.min(im.height,Math.floor(rect.y+rect.height*.62));
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    pixels++;const k=(y*im.width+x)*4;
    for(let c=0;c<3;c++){sum[c]+=im.data[k+c];sq[c]+=im.data[k+c]**2;}
  }
  assert.ok(pixels>1000,'nonempty world sample');
  const mean=sum.map(v=>v/pixels),spread=mean.map((v,c)=>Math.sqrt(Math.max(0,sq[c]/pixels-v*v)));
  assert.ok(spread.reduce((a,b)=>a+b)/3>3,'world screenshot must be nonuniform');
  return {image:[im.width,im.height],rect:[x0,y0,x1,y1],pixels,mean,spread};
}
async function snapshot(page,label){
  const progress=await worldProgress(page),inv=await inventory(page);
  assert.equal(inv.contextLost,false);assert.equal(inv.engineVersion,'2.24.1');assert.equal(inv.secureContext,true);
  assert.ok(inv.backing.every(n=>n>100)&&inv.materials.meshInstances>0&&inv.cameras.length&&inv.lights.length);
  assert.ok(Number.isFinite(inv.drawCallCount)&&inv.drawCallCount>0,'nonzero actual renderer draws');
  assert.equal(inv.furniture?.failures,0,'no procedural furniture fallback');
  assert.deepEqual(inv.native?.lost??[],[],'no unexpected native GPU device loss');
  if(inv.receipt)assert.deepEqual(inv.receipt.gpuErrors,[],'clean native GPU validation');
  const rect=await page.locator('#game-canvas').boundingBox();assert.ok(rect);
  const path=OUT+'/'+label+'.jpg',bytes=await page.screenshot({path,type:'jpeg',quality:92,timeout:45000});
  return {inventory:inv,progress,screenshot:{path,sha256:sha(bytes),bytes:bytes.length,pixels:imageStats(bytes,rect)}};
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
  await bounded(page.evaluate(async()=>{await __GFX09WaitGpu()}),45000,'Studio submitted GPU work');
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
  await page.evaluate(()=>__GFX09SyntheticLoss());
  const cancelled=await closed();
  const lossStorage=assertStorage(syntheticStorage,await storage(page,seed),'synthetic loss cancellation');
  const lossReceipt=await page.evaluate(()=>__GFX09());
  assert.ok(lossReceipt.events.some(e=>e.kind==='synthetic-loss-request')&&
    lossReceipt.events.some(e=>e.kind==='devicelost'),'synthetic engine event reached binding');
  await page.evaluate(()=>__GFX09SyntheticRestore());
  const restored=await worldProgress(page),receipt=await page.evaluate(()=>__GFX09());
  assert.ok(receipt.events.some(e=>e.kind==='synthetic-restore-request')&&
    receipt.events.some(e=>e.kind==='devicerestored'));
  assert.deepEqual(receipt.gpuErrors,[]);
  row.cas.synthetic={kind:'explicit engine-event bridge; native GPU device is not lost',
    inFlightReadbackRaceClaim:false,nativeRecoveryClaim:false,open:syntheticBefore.preview,
    last:cancelled.last,storage:lossStorage,restored,receipt};
  await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();
  await page.locator('#cas-create-dialog').waitFor({state:'hidden'});
  row.cas.finalStorage=assertStorage(saved,await storage(page,seed),'creator close');
  row.cas.after=await snapshot(page,row.id+'-after-cas');saveReport();
}

async function runCase(browser,engine,scenario,mode,{fault=null,cas=false,reload=false}={}){
  const seed=gfx09Fixture(scenario.count,scenario.minutes),expected=mode==='webgpu'&&!fault?'webgpu':'webgl2';
  const id=engine+'-'+scenario.id+'-'+(fault??mode),row={id,scenario:scenario.id,engine,mode,fault,
    fixtureSha256:seed.hash,expectedBackend:expected,status:'running',errors:[],http:[],warnings:[],injectedDiagnostics:[]};
  report.cases.push(row);saveReport();console.log('GFX09_CASE_START',id);
  const ctx=await browser.newContext({viewport:{width:scenario.width,height:scenario.height},
    deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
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
    assert.equal(row.boot.seeding.seeded,true,'fresh isolated disposable fixture');
    row.world=await snapshot(page,id);row.storage=storageReceipt(await storage(page,seed));saveReport();
    if(cas)await casCycle(page,seed,row);
    if(reload){
      const before=await storage(page,seed),beforeStatus=await page.evaluate(()=>__LifeSimMOBR4QA.status());
      row.reload={boot:await boot(page,seed,scenario,{reload:true,mode,expected,fault})};
      assert.equal(row.reload.boot.seeding.existed,true);assert.equal(row.reload.boot.seeding.seeded,false,'reload never reseeds');
      assert.deepEqual(row.reload.boot.status.residents,beforeStatus.residents,'resident identity survives reload');
      row.reload.storage=assertStorage(before,await storage(page,seed),'browser-cache reload');
      row.reload.world=await snapshot(page,id+'-reload');saveReport();
    }
    row.finalBackend=await assertBackend(page,expected,mode,fault);
    const native=await page.evaluate(()=>window.__gfx09NativeEvidence);
    assert.deepEqual(native?.lost??[],[],'no native device loss before deliberate browser teardown');
    if(cas){
      const kinds=row.finalBackend.receipt.events.map(e=>e.kind);
      assert.equal(kinds.filter(x=>x==='devicerestorefailed').length,0);
    }else if(row.finalBackend.receipt)assert.deepEqual(row.finalBackend.receipt.events,[],'no unexplained engine device events');
    assert.deepEqual(row.errors,[],'no uncaught/console errors');assert.deepEqual(row.http,[],'no failed HTTP');
    assert.deepEqual(row.warnings,[],'no shader/validation/model fallback diagnostics');
    row.status='passed';saveReport();console.log('GFX09_CASE_PASS',id,expected);return row;
  }catch(error){
    row.status='failed';row.failure=String(error?.stack??error);
    row.diagnostic=await bounded(page.evaluate(()=>({status:window.__LifeSimMOBR4QA?.status(),
      portraits:window.__LifeSimMOBR4QA?.portraits(),rigs:window.__A5World?.stats?.(),
      studio:window.__CASStudioQA?.state(),receipt:window.__GFX09?.(),native:window.__gfx09NativeEvidence,
      worldCounts:window.__CASStudioQA?.counts(),loading:document.getElementById('loading')?.innerText})),
    10000,'failure diagnostic').catch(error=>({collectionError:String(error)}));
    saveReport();
    await page.screenshot({path:OUT+'/'+id+'-failure.jpg',type:'jpeg',quality:85,timeout:15000}).catch(()=>{});
    const diagnostic=row.diagnostic,s=diagnostic?.status;
    console.error('GFX09_CASE_FAILED',id,JSON.stringify({error:String(error),diagnostic:{
      receipt:diagnostic?.receipt,portraits:diagnostic?.portraits,
      status:s?{ready:s.ready,locked:s.locked,residents:s.residents,minutes:s.minutes,
        paused:s.paused,sceneCount:s.scene?.length,legacyVisuals:s.legacyVisuals}:null,
      studioActive:diagnostic?.studio?.active,worldCounts:diagnostic?.worldCounts,
      collectionError:diagnostic?.collectionError},
      errors:row.errors,http:row.http,warnings:row.warnings}));saveReport();throw error;
  }finally{await ctx.close();saveReport();}
}

let chromiumBrowser,webkitBrowser;
try{
  await qualifySource();
  report.fixtures=scenarios.map(scene=>({scenario:scene.id,residents:scene.count,minutes:scene.minutes,
    viewport:[scene.width,scene.height],sha256:gfx09Fixture(scene.count,scene.minutes).hash}));
  console.log('GFX09_FIXTURE_PREFLIGHT_PASS',JSON.stringify(report.fixtures));saveReport();
  chromiumBrowser=await chromium.launch({channel:'chromium',headless:true,args:chromiumArgs});
  report.browsers.chromium={version:chromiumBrowser.version(),channel:'chromium',headless:true,args:chromiumArgs,
    adapterTarget:'bundled SwiftShader / Vulkan, software compilation compatibility only'};saveReport();
  const browserCdp=await bounded(chromiumBrowser.newBrowserCDPSession(),15000,'GPU system info CDP session');
  try{
    report.browsers.chromium.systemInfo=await bounded(browserCdp.send('SystemInfo.getInfo'),15000,'GPU system info');
    writeFileSync(OUT+'/gpu-system-info.json',JSON.stringify(report.browsers.chromium.systemInfo,null,2)+'\n');
    saveReport();
  }finally{await bounded(browserCdp.detach(),5000,'GPU system info CDP detach');}
  for(const scenario of scenarios){
    const control=await runCase(chromiumBrowser,'chromium',scenario,'original');
    const candidate=await runCase(chromiumBrowser,'chromium',scenario,'webgpu',
      {cas:scenario.id==='4-day-390',reload:scenario.id==='4-day-390'});
    compareWorld(control,candidate);
  }
  await runCase(chromiumBrowser,'chromium',fallbackScenario,'webgpu',{fault:'reject'});
  await chromiumBrowser.close();chromiumBrowser=null;
  webkitBrowser=await webkit.launch();
  report.browsers.webkit={version:webkitBrowser.version(),physicalSafari:false,
    purpose:'API absence fallback; natural capability availability recorded before any explicit mask'};saveReport();
  await runCase(webkitBrowser,'webkit',fallbackScenario,'webgpu',{fault:'absent'});
  assert.equal(report.cases.length,8);assert.equal(report.comparisons.length,3);
  assert.equal(report.cases.filter(row=>row.finalBackend?.isWebGPU===true).length,3,'three actual WebGPU scenes');
  assert.equal(report.cases.filter(row=>row.fault&&row.finalBackend?.receipt?.fallback===true).length,2);
  report.status='passed';saveReport();
  console.log('GFX09_BROWSER_PASS',JSON.stringify({cases:report.cases.length,comparisons:report.comparisons.length,
    actualWebGpuScenes:3,fallbackCases:2,report:OUT+'/browser-report.json'}));
}catch(error){
  report.status='failed';report.errors.push({message:String(error?.stack??error)});saveReport();throw error;
}finally{
  await chromiumBrowser?.close();await webkitBrowser?.close();saveReport();
}
