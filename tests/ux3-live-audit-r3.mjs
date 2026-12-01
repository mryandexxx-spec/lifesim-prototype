/** Reusable scripted touch playtest, never human/device/ART acceptance. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {chromium,webkit} from 'playwright';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {scenarios as uxScenarios} from './gq-playtest/ux3-06-scenarios.mjs';
import {scenarios as gqScenarios} from './gq-playtest/scenarios.mjs';
import {newHousehold} from '../src/household.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {createHash} from 'node:crypto';
const scenarios=[...gqScenarios.filter(x=>x.id==='fresh'),...uxScenarios.filter(x=>['creative-admission','required-dialogue','gesture-recovery'].includes(x.id)),{
 id:'parcel-transactions',goal:'Actual world placement, balance, undo/redo and purchase through canonical editor',seed:()=>{
  const s=newHousehold('2026-12-01');s.calendar.anchorConfirmed=true;s.paused=s.otherSim.paused=true;s.autonomy.enabled=s.otherSim.autonomy.enabled=false;
  const p=previewOutdoorFeatureEdit(s,{operation:'place',itemId:'garden.bench',pose:{x:8,z:-7,yaw:0}});assert.ok(p.ok,p.reason);return commitOutdoorFeatureEdit(s,p).root;
 },async run(h){
  const {page,step,tap,snapshot,observe,seed}=h;
  const a=k=>'[data-parcel-action="'+k+'"]',t=k=>tap(a(k));
  const project=async(x,z,y=-.53)=>{
   const p=await page.evaluate(async({x,z,y})=>{const {Application,Vec3}=await import('playcanvas');const app=Application.getApplication(),cam=app.root.findComponent('camera'),r=app.graphicsDevice.canvas.getBoundingClientRect(),v=cam.worldToScreen(new Vec3(x,y,z));const X=r.left+v.x,Y=r.top+v.y;return {x:X,y:Y,hit:document.elementFromPoint(X,Y)?.id};},{x,z,y});
   observe({world:p});assert.equal(p.hit,'game-canvas','projected point obstructed');await h.tapPoint(p.x,p.y);
  };
  if(await page.locator('#pause-btn').getAttribute('aria-label')!=='Продолжить')await step('pause',()=>tap('#pause-btn'));
  await step('yard-entry',async()=>{await tap('#home-open');await tap('#home-outdoors');await page.locator('#parcel-editor').waitFor({state:'visible'});});
  await step('yard-draft',async()=>{await t('group:ground');await t('pick:stone');await project(2.25,-7.75);await project(3.75,-7.75);assert.match(await page.locator('.parcel-wallet').textContent(),/32 кр/);assert.equal((await snapshot()).shop.credits,seed.shop.credits);});
  await step('yard-commit',async()=>{await t('apply');assert.equal((await snapshot()).shop.credits,seed.shop.credits-32);});
  await step('yard-undo-redo',async()=>{await t('undo');assert.equal((await snapshot()).shop.credits,seed.shop.credits);await t('redo');assert.equal((await snapshot()).shop.credits,seed.shop.credits-32);});
  await step('pool-cancel',async()=>{await t('section:pool');await t('group:water');await t('pick:paint');await project(1.25,-8.75);await project(3.75,-7.25);await t('cancel');assert.equal((await snapshot()).shop.credits,seed.shop.credits-32);});
  await step('room-draft',async()=>{await t('section:house');await t('group:room');await t('pick:room');await t('zoom-out');await t('zoom-out');await project(16,-6);await project(19,-4);assert.ok(await page.locator(a('apply')).isEnabled(),await page.locator('#parcel-editor output').textContent());});
  await step('room-commit-undo',async()=>{await t('apply');let built=(await snapshot()).world.construction.floorCells.length;assert.ok(built>seed.world.construction.floorCells.length);await t('undo');assert.equal((await snapshot()).world.construction.floorCells.length,seed.world.construction.floorCells.length);await t('redo');assert.equal((await snapshot()).world.construction.floorCells.length,built);});
  let before;
  await step('furniture-preview',async()=>{await t('section:furniture');await t('group:shop');await tap('#furnish-stock button[data-item-id="chair.loft"]');before=await snapshot();await t('try');await t('auto');assert.equal((await snapshot()).shop.credits,before.shop.credits);assert.ok(await page.locator(a('apply')).isEnabled());});
  await step('furniture-buy',async()=>{await t('apply');const after=await snapshot();assert.ok(after.shop.credits<before.shop.credits);assert.equal(after.world.furniture.instances.length,before.world.furniture.instances.length+1);observe({price:before.shop.credits-after.shop.credits});});
  await step('furniture-undo-redo',async()=>{await t('undo');assert.equal((await snapshot()).shop.credits,before.shop.credits);await t('redo');assert.ok((await snapshot()).shop.credits<before.shop.credits);await t('exit');});
  await step('persist',async()=>{const before=await snapshot();await h.reload();const after=await snapshot();assert.equal(after.shop.credits,before.shop.credits);assert.deepEqual(after.world.furniture,before.world.furniture);assert.deepEqual(after.world.construction,before.world.construction);});
 }
}];
import {pngEvidence,assertEvidence} from './gq-playtest/evidence.mjs';
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.GQ_EXPECTED_SHA)assert.equal(sha,process.env.GQ_EXPECTED_SHA);
const output='artifacts/ux3-audit-r3';mkdirSync(output,{recursive:true});
const url='https://mryandexxx-spec.github.io/lifesim-prototype/';
const parsed=new URL(url);assert.equal(parsed.hostname,'mryandexxx-spec.github.io');
const report={schema:1,sha,url,started:new Date().toISOString(),device:'OPEN: emulated browsers, not physical iPhone',game:'OPEN: scripted interaction, not human enjoyment',art:'OPEN: screenshots require visual review',cases:[]};
const matrix=[['webkit',webkit,390,844],['webkit',webkit,320,568]];
const expected=matrix.flatMap(([engine,,w])=>scenarios.filter(s=>!s.only||s.only===engine+'-'+w).map(s=>engine+'-'+w+'-'+s.id));
const flush=()=>writeFileSync(output+'/report.json',JSON.stringify(report,null,2)+'\n');
const base=process.env.AUDIT_BASELINE;
const fingerprint=async phase=>{const rows=[];for(const file of ['index.html','styles.css','src/game.js']){const expected=createHash('sha256').update(execFileSync('git',['show',base+':'+file])).digest('hex');const r=await fetch(url+file+'?ux3audit='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(25000)});const actual=createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex');rows.push({file,expected,actual,match:r.ok&&expected===actual});}report.fingerprints??=[];report.fingerprints.push({phase,rows});flush();console.log('UX3_R3_FINGERPRINT '+JSON.stringify({phase,rows}));assert.ok(rows.every(x=>x.match),'live baseline drift');};
await fingerprint('before');
for(const [engine,launcher,width,height] of matrix){
 const browser=await launcher.launch(engine==='chromium'?{headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}:{headless:true});
 try{for(const scenario of scenarios){
  if(scenario.only&&scenario.only!==engine+'-'+width)continue;
  const id=engine+'-'+width+'-'+scenario.id,started=performance.now();
  const c={id,engine,width,height,goal:scenario.goal,fixture:'pending',status:'OPEN',errors:[],steps:[]};report.cases.push(c);flush();
  let seed;
  try{seed=scenario.seed?.()??null;c.fixture=seed?'seeded':'fresh';}
  catch(e){c.status='FAIL';c.failure=e.stack||String(e);c.durationMs=Math.max(1,Math.round(performance.now()-started));console.error('GQ FIXTURE FAIL',id,c.failure);flush();continue;}
  const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
  let page;
  try{
   await ctx.addInitScript(({key,tour,seed})=>{
     if(seed&&!localStorage.getItem(key)){localStorage.setItem(key,JSON.stringify(seed));localStorage.setItem(tour,'done');}
     window.__gqTouch=0;window.__gqContextLost=0;window.__gqInput=[];
     for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','touchstart','touchmove','touchend','touchcancel','focus','blur','click'])window.addEventListener(type,e=>{
       const target=e.target?.closest?.('button')||e.target;const t={type,t:performance.now(),id:target?.id||'',text:target?.tagName==='BUTTON'?target.textContent?.trim().slice(0,80):'',trusted:e.isTrusted,pointerType:e.pointerType||null,pointerId:e.pointerId??null,isPrimary:e.isPrimary??null,button:e.button??null,windowTarget:e.target===window,detail:e.detail??null,touches:e.touches?.length??null,x:e.clientX??e.changedTouches?.[0]?.clientX??null,y:e.clientY??e.changedTouches?.[0]?.clientY??null};
       queueMicrotask(()=>{t.defaultPrevented=e.defaultPrevented;});window.__gqInput.push(t);if(window.__gqInput.length>100)window.__gqInput.shift();
     },{capture:true,passive:true});
     document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__gqTouch++;},{capture:true,passive:true});
     document.addEventListener('webglcontextlost',()=>window.__gqContextLost++,true);
   },{key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY,seed});
   page=await ctx.newPage();
   page.on('pageerror',e=>c.errors.push('page: '+e.message));page.on('crash',()=>c.errors.push('renderer crash'));
   page.on('requestfailed',r=>{if(/\/(src|vendor)\//.test(r.url()))c.errors.push('request: '+r.url()+' '+r.failure()?.errorText);});
   page.on('response',r=>{if(r.status()>=400&&/\/(src|vendor)\//.test(r.url()))c.errors.push('HTTP '+r.status()+' '+r.url());});
   const snapshot=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
   const ready=async()=>{await page.locator('#loading').waitFor({state:'hidden',timeout:100000});await page.locator('#game-canvas').waitFor({state:'visible'});};
   const reload=async()=>{await page.reload({waitUntil:'domcontentloaded'});await ready();};
   let current=null;
   const tap=async selector=>{
     const locator=page.locator(selector).first();
     await locator.waitFor({state:'visible',timeout:10000});
     const box=await locator.boundingBox();
     assert.ok(box&&box.width>0&&box.height>0,'no visible touch target '+selector);
     const before=await page.evaluate(()=>window.__gqTouch);
     await locator.tap({timeout:10000});
     const after=await page.evaluate(()=>window.__gqTouch);
     assert.ok(after>before,'no touch event '+selector);
     current.input='touch';current.touchEvents+=after-before;
     current.targets.push({selector,rect:box,hit44:box.width>=44&&box.height>=44});
   };
   const observe=value=>{(current.observations??=[]).push(value);};
   const inputTrace=()=>page.evaluate(()=>window.__gqInput.slice());
   const touchAt=async(x,y,count=1)=>{
     const before=await page.evaluate(()=>window.__gqTouch);
     for(let i=0;i<count;i++)await page.touchscreen.tap(x,y);
     const after=await page.evaluate(()=>window.__gqTouch);
     assert.ok(after-before>=count,'missing actual touchscreen event');
     current.input='touch';current.touchEvents+=after-before;
     current.targets.push({selector:'screen',rect:{x,y,width:1,height:1},hit44:null});
   };
   // Chromium CDP and the pinned Playwright 1.56.1 WebKit page proxy
   // send browser-native input. Neither dispatchEvent nor mouse emulation is
   // evidence for a trusted multitouch/hold regression.
   let touchProtocol;
   const gesture=async(kind,frames)=>{
     if(!touchProtocol){
       if(engine==='chromium')touchProtocol=await ctx.newCDPSession(page);
       else {
         // Playwright's public WebKit touchscreen API exposes only tap().
         // Pinned upstream protocol Input.dispatchTouchEvent accepts touch points.
         const impl=page._connection?.toImpl?.(page);
         touchProtocol=impl?.delegate?._pageProxySession;
         assert.ok(touchProtocol?.send,'pinned WebKit touch protocol unavailable');
       }
     }
     await page.evaluate(()=>{window.__gqInput.length=0;});
     const before=await page.evaluate(()=>window.__gqTouch);
     for(const frame of frames){
       const points=frame.points.map((p,i)=>({x:Math.round(p.x),y:Math.round(p.y),id:i+1}));
       const payload={type:frame.type,touchPoints:engine==='chromium'&&frame.type==='touchEnd'?[]:points};
       await touchProtocol.send('Input.dispatchTouchEvent',payload);
       if(frame.wait)await page.waitForTimeout(frame.wait);
     }
     await page.waitForTimeout(120);
     const events=await inputTrace();
     observe({gesture:kind,transport:engine==='chromium'?'CDP':'pinned WebKit page proxy',events});
     const starts=events.filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.id==='game-canvas');
     const expected=kind==='pinch'?2:1;
     assert.equal(new Set(starts.map(e=>e.pointerId)).size,expected,'missing trusted world contacts for '+kind);
     const ends=events.filter(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='touch');
     assert.ok(starts.every(e=>ends.some(u=>u.pointerId===e.pointerId)),'contacts did not finish normally');
     if(kind==='hold')assert.ok(ends[0].t-starts[0].t>=360,'not a real hold');
     else assert.ok(starts.every(e=>events.some(m=>m.type==='pointermove'&&m.trusted&&m.pointerType==='touch'&&m.pointerId===e.pointerId&&Math.hypot(m.x-e.x,m.y-e.y)>10)),'no trusted movement for each contact');
     if(kind==='pinch')assert.ok(events.some(e=>e.trusted&&e.touches===2),'no simultaneous touch contacts');
     const after=await page.evaluate(()=>window.__gqTouch);
     assert.ok(after>before,'no trusted touchstart received');
     current.input='touch';current.touchEvents+=after-before;
   };
   const doubleTap=async selector=>{const loc=page.locator(selector).first();await loc.waitFor({state:'visible'});const b=await loc.boundingBox();assert.ok(b);const x=b.x+b.width/2,y=b.y+b.height/2;
     const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('button')?.id,{x,y});assert.equal(hit,selector.slice(1),'portrait not hit-testable');
     await page.evaluate(()=>{window.__gqInput.length=0;});await touchAt(x,y,2);};
   const capture=async s=>{
     const file=id+'-'+String(c.steps.length).padStart(2,'0')+'-'+s.name+'.png';
     const bytes=await page.screenshot({path:output+'/'+file,timeout:15000});
     s.image={file,...pngEvidence(bytes)};
   };
   const step=async(name,fn)=>{
     const t=performance.now(),s={name,input:'observe',touchEvents:0,targets:[],status:'OPEN'};current=s;c.steps.push(s);
     try{await fn();assert.equal(await page.evaluate(()=>window.__gqContextLost),0,'context lost');await capture(s);s.status='PASS';}
     catch(e){s.status='FAIL';s.error=e.stack||String(e);try{s.inputTrace=await inputTrace();await capture(s);}catch(captureError){s.captureError=String(captureError);}throw e;}
     finally{s.elapsedMs=Math.round(performance.now()-t);current=null;flush();}
   };
   await step('boot',async()=>{
     await page.goto(url,{waitUntil:'domcontentloaded'});await ready();
     const gl=await page.evaluate(async()=>{const {Application}=await import('playcanvas');const app=Application.getApplication(),canvas=app?.graphicsDevice?.canvas;return {actual:!!canvas,width:canvas?.width,height:canvas?.height,viewport:innerWidth,viewportHeight:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight};});
     assert.ok(gl.actual&&gl.width>100&&gl.height>100,'actual PlayCanvas device');assert.ok(gl.scrollWidth<=gl.viewport+2&&gl.scrollHeight<=gl.viewportHeight+2,'whole-page scroll');
     const frame=await page.locator('#game-canvas').screenshot({timeout:15000});assert.ok(frame.length>2000,'empty canvas screenshot');c.graphics=gl;
   });
   await scenario.run({page,step,tap,tapPoint:touchAt,doubleTap,gesture,observe,inputTrace,snapshot,reload,seed,key:SAVE_KEY});
   assert.deepEqual(c.errors,[]);c.status='PASS';
  }catch(e){c.status='FAIL';c.failure=e.stack||String(e);console.error('GQ CASE FAIL',id,c.failure,JSON.stringify(c.errors));}
  finally{c.durationMs=Math.max(1,Math.round(performance.now()-started));await ctx.close();flush();}
 }}finally{await browser.close();}
}
await fingerprint('after');report.finished=new Date().toISOString();flush();
console.log('GQ matrix',JSON.stringify(report.cases.map(c=>({id:c.id,status:c.status,steps:c.steps.length,failed:c.steps.find(s=>s.status==='FAIL')?.name,durationMs:c.durationMs}))));
assertEvidence(report,sha,expected);
console.log('GQ scripted touch evidence PASS',report.cases.length,'cases; human/device/art OPEN');
