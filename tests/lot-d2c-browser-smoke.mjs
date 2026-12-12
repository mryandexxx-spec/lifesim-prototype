/** LOT-D2c four real mobile PlayCanvas/WebGL renderings, tap and safe exit. */
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {writeFileSync} from 'node:fs';
import {newHousehold,tickHousehold} from '../src/household.js';
import {beginPoolSwim,arrivePoolApproach} from '../src/pool-swim-runtime.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';

const cell=outdoorCellAt(7.25,-7.25);
const seed=newHousehold('2026-11-21');
seed.shop.credits=30000;
seed.autonomy.enabled=false;seed.otherSim.autonomy.enabled=false;
seed.world.outdoors={...seed.world.outdoors,revision:seed.world.outdoors.revision+1,
  pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>
    cell+Math.floor(i/4)*64+i%4).sort((a,b)=>a-b)}],
  poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',
    edgeCell:cell,side:'west',purchasePriceCredits:120}]};
const plan=beginPoolSwim(seed,'alex',{actionId:'swim',poolId:'pool-1'});
assert.ok(plan,'browser fixture needs real safe path and wet slots');
seed.position={...plan.action.dryApproach};
assert.equal(arrivePoolApproach(seed,'alex'),true);
for(let i=0;i<25&&seed.action?.stage!=='swimming';i++)tickHousehold(seed,1);
assert.equal(seed.action?.stage,'swimming','save must contain an actually swimming resident');
// Observe a real unpaused entry and the first player pause at each size.
const browser=await chromium.launch({headless:true,args:[
  '--enable-webgl','--use-gl=angle','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--disable-dev-shm-usage'
]});
const errors=[];
try{
  for(const [w,h] of [[390,844],[375,667],[320,568],[844,390]]){
    const context=await browser.newContext({viewport:{width:w,height:h},
      deviceScaleFactor:1,hasTouch:true,isMobile:true});
    await context.addInitScript(({key,record,tourKey})=>{
      localStorage.setItem(key,JSON.stringify(record));
      localStorage.setItem(tourKey,'done');
    },{key:SAVE_KEY,record:seed,tourKey:UI_TOUR_STORAGE_KEY});
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(w+'x'+h+': '+e.message));
    page.on('crash',()=>errors.push(w+'x'+h+': WebGL crashed'));
    await page.goto('http://127.0.0.1:8765/?pool=qa',{waitUntil:'domcontentloaded'});
    await page.locator('#loading').waitFor({state:'hidden',timeout:80000});
    // Current Life menu owns the lot overview; legacy editor controls are hidden.
    await page.locator('#view-toggle').click();
    await page.locator('#menu-lot-camera-btn').click();
    await page.waitForFunction(()=>window.__LifeSimPoolVisualStats?.().fixtureModels.objects.some(o=>o.kind==='ladder'&&o.attached&&!o.fallbackVisible),null,{timeout:30000});
    await page.waitForFunction(()=>{
      const snap=window.__LifeSimSwimVisualQA?.().alex;
      return snap?.stage==='swimming'&&snap.pose&&
        Math.hypot(snap.avatar.x-snap.pose.x,snap.avatar.y-snap.pose.y,
          snap.avatar.z-snap.pose.z)<.15;
    },null,{timeout:20000});
    await page.locator('#pause-btn').click();
    const visual=await page.evaluate(()=>window.__LifeSimSwimVisualQA());
    assert.equal(visual.alex.paused,true,'user pause holds swimming while inspecting WebGL');
    assert.equal(visual.alex.pose.stage,'swimming');
    // Resume real game time briefly, assert that canonical wet travel advances,
    // and pause again before taking an evidence screenshot.
    await page.locator('#pause-btn').click();
    await page.waitForFunction(before=>{
      const current=window.__LifeSimSwimVisualQA?.().alex;
      return current?.stage==='swimming'&&current.waterElapsed>before;
    },visual.alex.waterElapsed,{timeout:14000});
    await page.locator('#pause-btn').click();
    assert.ok(visual.alex.avatar.y<-.40,w+'x'+h+': avatar must be in water');
    assert.ok(Math.abs(visual.alex.avatar.x-seed.position.x)>.1,
      w+'x'+h+': not dry walking anchor');
    const rect=await page.locator('#game-canvas').evaluate(canvas=>{
      const b=canvas.getBoundingClientRect();
      return {x:b.left,y:b.top,width:b.width,height:b.height};
    });
    const pos=await page.evaluate(async()=>{
      const {Application,Vec3}=await import('playcanvas');
      const cam=Application.getApplication().root.findComponent('camera');
      const p=cam.worldToScreen(new Vec3(8.1,-.475,-6.4));
      return {x:p.x,y:p.y};
    });
    assert.ok(pos.x>8&&pos.x<rect.width-8&&pos.y>8&&pos.y<rect.height-8,
      'water point visible '+w+'x'+h);
    await page.evaluate(({pos,rect})=>{
      const canvas=document.getElementById('game-canvas');
      for(const type of ['pointerdown','pointerup']){
        const target=type==='pointerdown'?canvas:window;
        target.dispatchEvent(new PointerEvent(type,{
          pointerId:171,pointerType:'touch',isPrimary:true,bubbles:true,
          cancelable:true,clientX:rect.x+pos.x,clientY:rect.y+pos.y,
          button:0,buttons:type==='pointerdown'?1:0
        }));
      }
    },{pos,rect});
    await page.locator('#ground-walk-menu').waitFor({state:'visible',timeout:8000});
    assert.match(await page.locator('#ground-walk-title').textContent(),/Бассейн/);
    assert.match(await page.locator('#ground-walk-primary-reason').textContent(),/уже плавает/);
    assert.equal(await page.locator('#ground-walk-action').isDisabled(),true);
    await page.screenshot({path:`artifacts/lot-d2c/swim-${w}x${h}.png`,
      animations:'disabled'});
    const cancel=page.locator('#ground-walk-more button').filter({hasText:'Прервать плавание'});
    assert.equal(await cancel.count(),1);
    await cancel.click();
    const updated=await page.evaluate(()=>window.__LifeSimSwimVisualQA());
    assert.ok(['exiting','recovering'].includes(updated.alex.stage),
      'water cancellation must request safe route, not delete swimmer');
    await context.close();
  }
  assert.deepEqual(errors,[],'no JS crash during four WebGL water renders');
  console.log('LOT-D2c: four mobile WebGL swimming screenshots, touch, safe exits OK');
}finally{await browser.close();}

// Full, non-seeded water journey through the real mobile menu. Keep the
// unedited recording and post-render samples together on the same runner.
async function touchCourse(){
 const runner=await webkit.launch();
 const viewport={width:390,height:844},dir='artifacts/lot-d2c';
 const ctx=await runner.newContext({viewport,deviceScaleFactor:1,hasTouch:true,isMobile:true,
  serviceWorkers:'block',recordVideo:{dir,size:viewport}});
 const r=newHousehold('2026-11-21');r.calendar.anchorConfirmed=true;
 r.autonomy.enabled=r.otherSim.autonomy.enabled=false;
 const cell=outdoorCellAt(3.25,6.25);
 r.world.outdoors={...r.world.outdoors,revision:r.world.outdoors.revision+1,
  pools:[{poolId:'pool-1',cells:Array.from({length:84},(_,i)=>cell+Math.floor(i/14)*64+i%14)}],
  poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}]};
 await ctx.addInitScript(({key,record,tour})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));
  localStorage.setItem(tour,'done');
 },{key:SAVE_KEY,record:r,tour:UI_TOUR_STORAGE_KEY});
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const tap=async sel=>page.locator(sel).tap({timeout:20000});
 try{
  await page.goto('http://127.0.0.1:8765/?pool=qa&world-read=qa&furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:100000});
  await tap('#view-toggle');await tap('#menu-lot-camera-btn');
  await page.waitForTimeout(3000);
  const points=await page.evaluate(async()=>{
   const {Application,Vec3}=await import('playcanvas');
   const app=Application.getApplication(),cam=app.root.findComponent('camera');
   const rect=document.getElementById('game-canvas').getBoundingClientRect();
   const names=['Head','LeftHand','RightHand','LeftFoot','RightFoot','Hips','Neck'];
   const bones=app.root.find(e=>names.some(k=>e.name==='mixamorig:'+k));
   window.poolRows=[];
   app.on('postrender',()=>{
    const s=window.__LifeSimSwimVisualQA().alex;
    if(!s.stage||s.paused)return;
    const pos=bones.filter(e=>e.enabled&&e.getPosition().distance(new Vec3(s.avatar.x,s.avatar.y,s.avatar.z))<2.6)
     .map(e=>[e.name.split(':')[1],...e.getPosition().toArray()]);
    if(window.poolRows.length<5000)window.poolRows.push({...s,ms:performance.now(),bones:pos});
   });
   return [[6.5,7.5],[5,7],[7,7],[9,7],[8,8]].map(([x,z])=>{
    const q=cam.worldToScreen(new Vec3(x,-.475,z));return {x:Math.round(rect.left+q.x),y:Math.round(rect.top+q.y)};
   }).filter(q=>document.elementFromPoint(q.x,q.y)?.id==='game-canvas');
  });
  assert.ok(points.length);
  for(const q of points){
   await page.touchscreen.tap(q.x,q.y);
   if(await page.locator('#ground-walk-title').textContent().then(t=>t.includes('Бассейн')))break;
  }
  assert.match(await page.locator('#ground-walk-title').textContent(),/Бассейн/);
  await tap('#ground-walk-action');await tap('#speed-btn');await tap('#pause-btn');
  await page.waitForFunction(()=>window.__LifeSimSwimVisualQA().alex.stage==='swimming',null,{timeout:160000});
  await tap('#view-toggle');await tap('#menu-find-resident-btn');
  await tap('#speed-btn');
  await page.waitForFunction(()=>window.__LifeSimSwimVisualQA().alex.waterElapsed>=4,null,{timeout:60000});
  await tap('#pause-btn');
  const snapshot=()=>page.evaluate(()=>window.__LifeSimSwimVisualQA().alex);
  const paused=await snapshot();
  assert.ok(paused.paused&&paused.stage==='swimming');
  await page.waitForTimeout(700);
  assert.deepEqual(await snapshot(),paused);
  await tap('#speed-btn');await tap('#pause-btn');
  await page.waitForFunction(()=>!window.__LifeSimSwimVisualQA().alex.stage,null,{timeout:180000});
  const rows=await page.evaluate(()=>window.poolRows);
  writeFileSync(dir+'/webkit-water.json',JSON.stringify(rows));
  for(const stage of ['approaching','entering','swimming','exiting'])assert.ok(rows.some(x=>x.stage===stage),stage);
  const wet=rows.filter(r=>r.stage==='swimming');
  assert.ok(wet.length>10&&wet.some(x=>x.pose?.mode==='turn'));
  const xs=wet.map(s=>s.pose.center.x);
  assert.ok(Math.max(...xs)-Math.min(...xs)>5.4,'uses the open pool');
  assert.ok(wet.some(x=>x.bones.length>=7),'skinned body available');
  for(const {pose,avatar,bones} of wet){
   assert.ok(Math.hypot(pose.x-avatar.x,pose.z-avatar.z)<.05);
   for(const [name,x,y,z] of bones)assert.ok(x>=3&&x<=10&&z>=6&&z<=9,JSON.stringify({name,x,y,z,pose}));
  }
  assert.deepEqual(errors,[]);
  console.log('WEBKIT_POOL_COURSE_PASS',wet.length);
 }finally{await ctx.close();await runner.close();}
}
await touchCourse();
