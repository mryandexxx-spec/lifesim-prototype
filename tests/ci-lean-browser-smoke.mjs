/** One-screen PR smoke: real Chromium/SwiftShader PlayCanvas startup, not iPhone Safari QA. */
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {newHousehold} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const {readStoredPair}=await createNativeStorageReader();

const seed=newHousehold('2026-11-21');
// A distinctive saved time detects a reset to the default 08:00.
seed.minutes=600;seed.otherSim.minutes=600;
seed.paused=true;
seed.otherSim.paused=true;
seed.autonomy.enabled=false;
seed.otherSim.autonomy.enabled=false;
const boundKey=SAVE_KEY+'.population-v1';
const stored=pair=>{const observed=readStoredPair(...pair);assert.equal(observed.format,'city');return observed.root;};
const started=performance.now();
const browser=await chromium.launch({headless:true,args:[
  '--enable-webgl','--use-gl=angle','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--disable-dev-shm-usage'
]});
try{
  const context=await browser.newContext({
    viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true
  });
  await context.addInitScript(({key,bound,record,tour})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));
    // Snapshot the actual persisted checkpoint before any game code runs.
    window.__ciSmokeBootSave=[localStorage.getItem(key),localStorage.getItem(bound)];
    localStorage.setItem(tour,'done');
  },{key:SAVE_KEY,bound:boundKey,record:seed,tour:UI_TOUR_STORAGE_KEY});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('crash',()=>errors.push('renderer crashed'));
  await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.getElementById('loading')?.hidden===true,null,{timeout:110000});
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
  const pause=async()=>{
    const control=page.locator('#pause-btn');
    if(await control.getAttribute('aria-label')==='Пауза')await control.tap();
    assert.equal(await control.getAttribute('aria-label'),'Продолжить','native manual pause');
  };
  // Flush the actual live state via its existing pagehide handler. A read
  // of the preceding autosave while running is not a reload checkpoint.
  const checkpoint=()=>page.evaluate(({key,bound})=>{
    window.dispatchEvent(new Event('pagehide'));
    return [localStorage.getItem(key),localStorage.getItem(bound)];
  },{key:SAVE_KEY,bound:boundKey});
  await pause();
  const beforeBytes=await checkpoint(),before=stored(beforeBytes);
  assert.equal(beforeBytes[0],JSON.stringify(seed),'city preserves the original V1 bytes');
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
  const afterPair=await checkpoint(),after=stored(afterPair),elapsedSeconds=(performance.now()-reloadStart)/1000;
  assert.equal(afterPair[0],beforeBytes[0]);assert.equal(after.shop.credits,before.shop.credits);
  assert.ok(after.minutes>=before.minutes,'saved clock must not move backward');
  assert.ok(after.minutes<=before.minutes+elapsedSeconds*3+.301,
    'reload must not introduce an unexplained clock jump');
  assert.equal(after.paused,true);
  await page.waitForTimeout(300);
  assert.equal(stored(await checkpoint()).minutes,after.minutes,'native pause freezes the restored clock');
  assert.deepEqual(errors,[]);
  console.log('CI-LEAN R3 measured smoke',JSON.stringify({seconds:(performance.now()-started)/1000,boot:true,touch:true,hud:true,reload:true,errors}));
  mkdirSync('artifacts/ci-boot',{recursive:true});
  await page.screenshot({path:'artifacts/ci-boot/ci-lean-390x844.png'});
  await context.close();
  console.log('Targeted Chromium PlayCanvas 390x844 boot PASS; physical iPhone QA deferred');
}finally{
  await browser.close();
}
