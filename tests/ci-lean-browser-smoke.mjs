/** One-screen PR smoke: real Chromium/SwiftShader PlayCanvas startup, not iPhone Safari QA. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createNativeStorageReader,fixture,loadVerifiedCorpus,mutationSeal,sha256} from './world-02-c-storage-fixture.mjs';
import {loadHousehold} from '../src/household.js';
import {prepareIndependentCheckpointMigration} from '../src/independent-migration-stage.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';

const dir='artifacts/ci-boot',boundKey=SAVE_KEY+'.population-v1';
mkdirSync(dir,{recursive:true});
const started=performance.now(),report={synthetic:true,physicalDevice:false,cases:[]};
const persist=()=>writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
let browser=null,context=null,page=null,current=null,errors=[];
let readStoredPair;
function firstDifference(source,loaded,path='$'){
  if(Object.is(source,loaded))return null;
  if(!source||!loaded||typeof source!=='object'||typeof loaded!=='object'||
    Array.isArray(source)!==Array.isArray(loaded))return {path,source,loaded};
  if(Array.isArray(source)&&source.length!==loaded.length)
    return {path:path+'.length',source:source.length,loaded:loaded.length};
  for(const key of [...new Set([...Object.keys(source),...Object.keys(loaded)])].sort()){
    const sourcePresent=Object.hasOwn(source,key),loadedPresent=Object.hasOwn(loaded,key);
    if(!sourcePresent||!loadedPresent)return {path:path+'.'+key,sourcePresent,loadedPresent,source:source[key],loaded:loaded[key]};
    const difference=firstDifference(source[key],loaded[key],path+'.'+key);
    if(difference)return difference;
  }
  return null;
}
async function observe(label,{flush=false}={}){
  const value=await page.evaluate(({key,bound,flush})=>{
    if(flush)window.dispatchEvent(new Event('pagehide'));
    const pair=[localStorage.getItem(key),localStorage.getItem(bound)];
    let format=pair[1]===null?(pair[0]===null?'empty':'v1'):'unreadable-bound';
    if(pair[1]!==null)try{format=JSON.parse(pair[1])?.kind==='lifesim-city-save'?'city':'native-bound'}catch{}
    const observer=window.__LifeSimWorldReadQA;
    return {pair,format,bootPair:window.__ciSmokeBootSave??null,url:location.href,
      live:{observerAvailable:!!observer,rootBytes:observer?.rootBytes()??null,status:observer?.status()??null,
        pauseAria:document.getElementById('pause-btn')?.getAttribute('aria-label')??null,
        clock:document.getElementById('time-label')?.textContent??null},
      loading:document.getElementById('loading')?.outerHTML??null,
      recoveryReason:document.querySelector('.city-recovery-code')?.textContent??null,
      writes:window.__ciSmokeNativeWrites??null};
  },{key:SAVE_KEY,bound:boundKey,flush});
  try{
    const observed=readStoredPair(...value.pair);
    value.strict={ok:true,format:observed.format,minutes:observed.root.minutes,paused:observed.root.paused};
  }catch(error){value.strict={ok:false,reason:String(error.message||error)}}
  // Diagnostic comparison only. The strict reader above remains the oracle;
  // this loader never supplies an accepted checkpoint or changes stored bytes.
  if(value.format==='v1'&&typeof value.pair[0]==='string')try{
    value.firstNativeDifference=firstDifference(JSON.parse(value.pair[0]),loadHousehold(JSON.parse(value.pair[0])));
  }catch(error){value.nativeDifferenceError=String(error)}
  current.observations.push({label,...value});persist();return value;
}
async function openProfile(raw,{nativeObservation=false}={}){
  context=await browser.newContext({
    viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true
  });
  await context.addInitScript(({key,bound,raw,tour,nativeObservation})=>{
    if(localStorage.getItem(key)===null)localStorage.setItem(key,raw);
    // Exact bytes at document entry, including the automatic City cutover reload.
    window.__ciSmokeBootSave=[localStorage.getItem(key),localStorage.getItem(bound)];
    localStorage.setItem(tour,'done');
    if(nativeObservation){
      window.__ciSmokeNativeWrites=[];
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,value){
        if(this===localStorage&&(k===key||k===bound))window.__ciSmokeNativeWrites.push({
          key:k,value,ready:window.__LifeSimWorldReadQA?.status().ready??null
        });
        return original.call(this,k,value);
      };
    }
  },{key:SAVE_KEY,bound:boundKey,raw,tour:UI_TOUR_STORAGE_KEY,nativeObservation});
  page=await context.newPage();errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('crash',()=>errors.push('renderer crashed'));
  // Primary smoke is the ordinary production URL. Only the separate
  // native-refusal case enables the existing read-only root observer.
  await page.goto('http://127.0.0.1:8765/'+(nativeObservation?'?world-read=qa':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.getElementById('loading')?.hidden===true,null,{timeout:110000});
}
const pause=async()=>{
  const control=page.locator('#pause-btn');
  if(await control.getAttribute('aria-label')==='Пауза')await control.tap();
  assert.equal(await control.getAttribute('aria-label'),'Продолжить','native manual pause');
};
try{
  // The manifest includes baseline timing samples and the producer's Node
  // version. Bind its envelope to the workflow-selected immutable artifact;
  // pin the exact V1_2 content separately so no fixture may be regenerated or
  // replaced to satisfy a candidate. loadVerifiedCorpus hashes every file.
  const expectedCorpusSeal=process.env.WORLD02_C_CORPUS_SHA256;
  assert.match(expectedCorpusSeal??'',/^[0-9a-f]{64}$/,'workflow-selected immutable corpus seal required');
  const corpus=loadVerifiedCorpus(),input=fixture('V1_2');
  assert.equal(corpus.seal,expectedCorpusSeal,'exact workflow-selected corpus');
  for(const expected of [
    {path:'pairs/V1_2.json',bytes:14981,sha256:'2bbaa0d8282c749874ce19c7dd6c3c86accb14493b6e5369fc25206be4157f59'},
    {path:'expected/V1_2.json',bytes:27915,sha256:'d88f07bd8eca47d1f2e325f9185f8e262b876f7e3645af75c0d42b776be970e2'},
    {path:'expected/V1_2.checkpoint',bytes:13166,sha256:'ee163b06c9950a26b4876aacd1751bbbe6ec983b18c0cec4c6825f4c9e605859'},
  ])assert.deepEqual(corpus.manifest.files.find(file=>file.path===expected.path),expected,'immutable smoke content: '+expected.path);
  ({readStoredPair}=await createNativeStorageReader());
  const seed=JSON.parse(input.pair.source),qualified=readStoredPair(input.pair.source,input.pair.bound);
  assert.equal(input.pair.bound,null);
  assert.equal(qualified.format,'v1');
  assert.deepEqual(qualified.layout,input.expected,'immutable V1_2 native expectation');
  assert.equal(seed.paused,false);assert.equal(seed.otherSim.paused,false);
  assert.ok(seed.minutes>480,'frozen seed has a distinctive non-default saved time');
  report.input={fixture:input.id,manifestSha256:corpus.seal,sourceSha256:sha256(input.pair.source),minutes:seed.minutes};
  persist();
  const stored=pair=>{const observed=readStoredPair(...pair);assert.equal(observed.format,'city');return observed.root;};
  browser=await chromium.launch({headless:true,args:[
    '--enable-webgl','--use-gl=angle','--use-angle=swiftshader',
    '--enable-unsafe-swiftshader','--disable-dev-shm-usage'
  ]});
  current={id:'ordinary-city-smoke',observations:[]};report.cases.push(current);
  await openProfile(input.pair.source);
  assert.equal(await page.locator('.app-shell').getAttribute('data-ux3-r91'),'true','default production HUD');
  const canvas=page.locator('#game-canvas');
  await canvas.waitFor({state:'visible',timeout:10000});
  assert.ok((await canvas.screenshot()).length>2000,'3D canvas must render pixels');
  const realGraphicsDevice=await page.evaluate(async()=>{
    const {Application}=await import('playcanvas');
    const app=Application.getApplication();
    return Boolean(app&&app.graphicsDevice&&app.graphicsDevice.canvas);
  });
  assert.equal(realGraphicsDevice,true,'real PlayCanvas graphics device must boot');
  assert.deepEqual(errors,[],'no JavaScript errors or renderer crashes during boot');
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).version,SAVE_KEY),1,
    'pre-existing v1 save remains intact');
  // Real touch, live HUD and warm reload; do not overwrite existing save on reload.
  await page.locator('#pick-mira').tap();
  assert.equal(await page.locator('#pick-mira').getAttribute('aria-pressed'),'true');
  await page.locator('#pick-alex').tap();
  assert.equal(await page.locator('#pick-alex').getAttribute('aria-pressed'),'true');
  // Flush the actual live state via its existing pagehide handler. A read
  // of the preceding autosave while running is not a reload checkpoint.
  await pause();
  const beforeBytes=(await observe('paused-before-reload',{flush:true})).pair,before=stored(beforeBytes);
  assert.equal(beforeBytes[0],input.pair.source,'city preserves the original V1 bytes');
  assert.ok(before.minutes>=seed.minutes,'initial saved time must not reset');
  assert.equal(before.paused,true);
  const reloadStart=performance.now();
  await page.reload({waitUntil:'domcontentloaded'});
  assert.deepEqual(await page.evaluate(()=>window.__ciSmokeBootSave),beforeBytes,
    'new document must receive the exact flushed checkpoint');
  await page.waitForFunction(()=>document.getElementById('loading')?.hidden===true,null,{timeout:110000});
  assert.ok((await page.locator('#game-canvas').screenshot()).length>2000);
  // The actual city checkpoint, including the native manual pause, is
  // authoritative after reload. Retain the elapsed-time guard against a
  // reset or unexplained extra simulation step.
  await pause();
  const afterPair=(await observe('paused-after-reload',{flush:true})).pair,after=stored(afterPair),elapsedSeconds=(performance.now()-reloadStart)/1000;
  assert.equal(afterPair[0],beforeBytes[0]);assert.equal(after.shop.credits,before.shop.credits);
  assert.ok(after.minutes>=before.minutes,'saved clock must not move backward');
  assert.ok(after.minutes<=before.minutes+elapsedSeconds*3+.301,
    'reload must not introduce an unexplained clock jump');
  assert.equal(after.paused,true);
  await page.waitForTimeout(300);
  assert.equal(stored((await observe('paused-clock-stable',{flush:true})).pair).minutes,after.minutes,'native pause freezes the restored clock');
  assert.deepEqual(errors,[]);
  await page.screenshot({path:dir+'/ci-lean-390x844.png'});
  current.pass=true;current.errors=[...errors];persist();
  await context.close();context=null;page=null;

  // A paused V1 is a deliberate adversarial derivative, not a new golden.
  // Native load resets pause; strict City migration must refuse that change.
  const pausedSeed=JSON.parse(input.pair.source);
  pausedSeed.paused=true;pausedSeed.otherSim.paused=true;
  const refusedSource=mutationSeal('ci-mobile-paused-v1-refusal',JSON.stringify(pausedSeed));
  const refusal=prepareIndependentCheckpointMigration(refusedSource);
  const difference=firstDifference(pausedSeed,loadHousehold(JSON.parse(refusedSource)));
  current={id:'paused-v1-native-fallback',sourceSha256:sha256(refusedSource),refusal,firstNativeDifference:difference,observations:[]};
  report.cases.push(current);persist();
  assert.deepEqual(refusal,{ok:false,reason:'checkpoint-v1-normalization-required'});
  assert.ok(difference&&['$.paused','$.otherSim.paused'].includes(difference.path),JSON.stringify(difference));
  const nativeStarted=performance.now();
  await openProfile(refusedSource,{nativeObservation:true});
  const nativeBoot=await observe('native-fallback-ready'),live=JSON.parse(nativeBoot.live.rootBytes);
  assert.deepEqual(nativeBoot.bootPair,[refusedSource,null],'unqualified V1 entered without a City cutover reload');
  assert.equal(nativeBoot.format,'v1');assert.equal(nativeBoot.pair[1],null);
  assert.ok(nativeBoot.live.status.ready&&nativeBoot.live.status.lease&&!nativeBoot.live.status.locked);
  assert.equal(nativeBoot.live.status.control,false,'read-only observation keeps the production owner path');
  assert.equal(live.paused,false);assert.equal(live.otherSim.paused,false);
  assert.equal(live.shop.credits,seed.shop.credits);
  assert.ok(live.minutes>=seed.minutes&&live.minutes<=seed.minutes+(performance.now()-nativeStarted)/1000*3+.301,
    'native fallback keeps the saved clock within actual elapsed time');
  await pause();
  const nativePaused=await observe('native-paused-save',{flush:true}),nativeRoot=JSON.parse(nativePaused.live.rootBytes);
  assert.equal(nativePaused.pair[1],null,'unsupported migration retains the genuine V1 writer');
  assert.equal(nativePaused.pair[0],nativePaused.live.rootBytes,'native writer saves the actual live root exactly');
  assert.equal(nativeRoot.paused,true);
  assert.deepEqual(prepareIndependentCheckpointMigration(nativePaused.pair[0]),
    {ok:false,reason:'checkpoint-v1-normalization-required'},'a paused native checkpoint is not relabelled City');
  assert.ok(nativePaused.writes.length>0&&nativePaused.writes.every(write=>write.key===SAVE_KEY&&write.ready===true),
    'native fallback writes only V1, only after readiness, with zero bound writes');
  await page.waitForTimeout(300);
  const nativeStable=await observe('native-paused-clock-stable',{flush:true});
  assert.equal(nativeStable.pair[1],null);
  assert.equal(JSON.parse(nativeStable.live.rootBytes).minutes,nativeRoot.minutes,'native fallback manual pause freezes live time');
  assert.equal(JSON.parse(nativeStable.pair[0]).minutes,nativeRoot.minutes,'native fallback manual pause freezes saved time');
  assert.deepEqual(errors,[]);
  current.pass=true;current.errors=[...errors];persist();
  console.log('CI-LEAN R3 measured smoke',JSON.stringify({seconds:(performance.now()-started)/1000,boot:true,touch:true,hud:true,reload:true,nativeRefusal:true,errors}));
  console.log('Targeted Chromium PlayCanvas 390x844 boot PASS; physical iPhone QA deferred');
}catch(error){
  report.error=String(error.stack||error);
  if(current)current.errors=[...errors];
  if(page&&!page.isClosed()){
    try{await observe('failure')}catch(captureError){report.captureError=String(captureError)}
    try{writeFileSync(dir+'/failure.html',await page.content())}catch(captureError){report.domError=String(captureError)}
    try{await page.screenshot({path:dir+'/failure.png',timeout:5000})}catch(captureError){report.screenshotError=String(captureError)}
  }
  throw error;
}finally{
  report.seconds=(performance.now()-started)/1000;persist();
  if(context)await context.close();
  if(browser)await browser.close();
}

