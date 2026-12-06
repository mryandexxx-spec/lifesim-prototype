/** Actual native creation through existing registry and independent storage. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
const seed=JSON.parse(readFileSync('seed.json','utf8')),engine=process.argv[2];
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
const dir='artifacts/cas-studio-host';mkdirSync(dir,{recursive:true});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
const page=await ctx.newPage(),errors=[],http=[],report={engine};
page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)http.push(r.url())});
page.on('dialog',d=>void d.accept());
// Fault injection only in the browser fixture, never in shipped modules.
await page.route('**/src/cas-studio-native-scope.mjs*',async route=>{
 const response=await route.fetch(),source=await response.text();
 const anchor='for(const handle of rows.keys())remove(handle);';
 assert.equal(source.split(anchor).length,2,'actual native scope disposal anchor');
 await route.fulfill({response,body:source.replace(anchor,"if(window.__studioCleanupFault){window.__studioCleanupThrows++;throw Error('QA native cleanup rejection')}"+anchor)});
});
await page.route('**/src/cas-studio-preview.mjs*',async route=>{
 const response=await route.fetch(),source=await response.text();
 const anchor='updateRig(r,0,true);await runtime.whenIdle();signalScope.assertLive();';
 assert.equal(source.split(anchor).length,2,'actual preview verification boundary');
 await route.fulfill({response,body:source.replace(anchor,"updateRig(r,0,true);await runtime.whenIdle();if(window.__studioHoldVerify){window.__studioVerifyHeld=true;await new Promise(r=>window.__studioReleaseVerify=r);window.__studioVerifyHeld=false;}signalScope.assertLive();")});
});
await page.route('**/src/cas-studio-host.mjs*',async route=>{
 const response=await route.fetch(),source=await response.text();
 // Target submit's post-read boundary, not the separate tracked read-only
 // portrait API. Keep both liveness and graphics-loss guards in the fixture.
 const anchor="const portrait=await preview.portrait();sc.assertLive();\n     if(writeBlocked||graphicsLost(app.graphicsDevice))throw Error('Graphics device lost during Studio portrait');";
 assert.equal(source.split(anchor).length,2,'actual submit precommit liveness boundary');
 const injected=anchor.replace('sc.assertLive();',"if(window.__studioHoldCommit){window.__studioCommitHeld=true;await new Promise(r=>window.__studioReleaseCommit=r);window.__studioCommitHeld=false;}sc.assertLive();");
 await route.fulfill({response,body:source.replace(anchor,injected)});
});
await ctx.addInitScript(s=>{
 if(!localStorage.getItem(s.key))localStorage.setItem(s.key,s.raw);
 localStorage.setItem(s.tour,'done');
 const set=Storage.prototype.setItem,get=Storage.prototype.getItem;
 window.__studioDenyReadback=false;window.__studioReadbackArmed=false;window.__studioDeniedReads=0;
 Storage.prototype.getItem=function(key){if(key===s.key+'.mob-r4-qa'&&this===localStorage&&window.__studioDenyReadback&&window.__studioReadbackArmed){window.__studioDeniedReads++;throw Error('QA readback unavailable')}return get.call(this,key)};
 window.__studioQuota=false;window.__studioAfterWrite=false;window.__studioCleanupFault=false;window.__studioCleanupThrows=0;window.__studioWrites=0;window.__studioAttempts=0;
 Storage.prototype.setItem=function(key,value){
  if(key===s.key+'.mob-r4-qa'&&this===localStorage){
   if(window.__studioQuota){window.__studioAttempts++;throw new DOMException('QA quota rejection','QuotaExceededError')}
   const result=set.call(this,key,value);window.__studioWrites++;if(window.__studioDenyReadback)window.__studioReadbackArmed=true;if(window.__studioAfterWrite)throw Error('QA post-write wrapper');return result;
  }
  return set.call(this,key,value);
 };
},seed);
const tap=id=>page.locator('#'+id).tap(),status=()=>page.evaluate(()=>__LifeSimMOBR4QA.status()),state=()=>page.evaluate(()=>__CASStudioQA.state());
const saved=()=>page.evaluate(key=>Object.fromEntries(Object.keys(localStorage).filter(k=>k===key||k.startsWith(key+'.')).sort().map(k=>[k,localStorage.getItem(k)])),seed.key);
const profile=()=>page.evaluate(()=>JSON.parse(__CASStudioQA.state().world.root).characterLibrary);
const ready=()=>page.waitForFunction(()=>{const s=__CASStudioQA.state(),p=s.preview;return s.lease?.phase==='ready'&&p?.ready&&p.lastRender?.recipeKey&&p.rows.length===1&&!p.error},{},{timeout:120000});
const select=(id,v)=>page.locator('#'+id).selectOption(v);
const shot=label=>page.screenshot({path:dir+'/'+engine+'-F3-'+label+'.png'});
const editEvidence=[];
async function verifyEdit(field,value,operate,expected,priorKey){
 const before=(await state()).preview,oldKey=priorKey??before.lastRender.recipeKey;
 await operate();
 await page.waitForFunction(({oldKey,expected})=>{
  const p=__CASStudioQA.state().preview,r=p?.appearance,rows=p?.rows;
  if(!p?.ready||p.error||!r||rows?.length!==1||rows[0].bones!==104||rows[0].fallback||!rows[0].visible||p.lastRender?.recipeKey===oldKey||!p.lastRender?.recipeKey||JSON.stringify(rows[0].recipe)!==JSON.stringify(r))return false;
  const key=JSON.stringify({...r,slots:Object.fromEntries(Object.entries(r.slots).sort(([a],[b])=>a<b?-1:a>b?1:0))});
  let v=r;for(const k of expected.path)v=v?.[k];
  return p.lastRender.recipeKey===key&&v===expected.value&&p.owned.owned===1&&!document.getElementById('studio-creator-next').disabled;
 },{oldKey,expected},{timeout:120000});
 const p=(await state()).preview;
 editEvidence.push({field,value,frame:p.lastRender.frame,appearance:p.appearance});
}
const choose=(field,value,path,expected=value)=>verifyEdit(field,value,()=>select('studio-field-'+field,value),{path,value:expected});
const tile=(field,value,path)=>verifyEdit(field,value,()=>tap('studio-tile-'+field+'-'+value),{path,value});
const axis=(n,value)=>verifyEdit('axis'+n,value,()=>page.locator('#studio-field-axis'+n).evaluate((e,v)=>{e.value=String(v);e.dispatchEvent(new Event('change',{bubbles:true}))},value),{path:['base','axes',n],value});
async function liveAxis(n,values,{cancel=false}={}){
 const before=(await state()).preview,id=before.rows[0].id,key=before.lastRender.recipeKey,original=before.appearance.base.axes[n];
 const s=page.locator('#studio-field-axis'+n),storageBefore=await saved(),worldBefore=(await state()).world.root;
 for(const v of values){
  await s.evaluate((e,v)=>{e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}))},v);
  await page.waitForFunction(({id,n,v})=>{const p=__CASStudioQA.state().preview,r=p.rows[0];return p.liveDraft?.[n]===v&&p.liveDraftAxis===n&&r.id===id&&r.liveMorph?.axes[n]===v&&p.lastRender?.frame&&p.lastRender.recipeKey===null},{id,n,v},{timeout:20000});
  const p=(await state()).preview;assert.equal(p.history,before.history);assert.deepEqual(p.appearance,before.appearance);assert.equal(p.rows[0].liveMorph.stable,true);assert.equal(p.rows[0].liveMorph.donorShared,true);assert.ok(p.rows[0].liveMorph.budget.extraBytes<3500000&&p.rows[0].liveMorph.budget.targets===9);assert.equal(p.rows[0].bones,104);
  assert.ok(await page.locator('#studio-creator-next').isDisabled());assert.equal(await s.isEnabled(),true);assert.ok(await page.locator('#studio-field-axis'+((n+1)%3)).isDisabled());
 }
 const swept=(await state()).preview;assert.equal(swept.rows[0].liveMorph.updates-before.rows[0].liveMorph.updates,values.length);
 assert.deepEqual(await saved(),storageBefore);assert.equal((await state()).world.root,worldBefore);
 if(cancel){
  await s.evaluate(e=>{e.dispatchEvent(new Event('pointercancel',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))});
  await page.waitForFunction(k=>{const p=__CASStudioQA.state().preview;return !p.liveDraft&&p.lastRender?.recipeKey===k},key,{timeout:20000});
  const p=(await state()).preview;assert.equal(p.history,before.history);assert.equal(p.rows[0].id,id);assert.deepEqual(p.appearance,before.appearance);assert.equal(await s.inputValue(),String(original));
 }else{
  // Use the original F4B verified-edit recorder for each completed drag.
  // Cancelled gestures must never add a receipt.
  const count=editEvidence.length,value=values.at(-1);
  await verifyEdit('axis'+n,value,()=>s.evaluate(e=>e.dispatchEvent(new Event('change',{bubbles:true}))),{path:['base','axes',n],value},key);
  const p=(await state()).preview;assert.equal(p.liveDraft,null);assert.equal(p.history,before.history+1);assert.deepEqual(p.rows[0].recipe,p.appearance);
  assert.equal(editEvidence.length,count+1);
 }
 assert.deepEqual(await saved(),storageBefore);assert.equal((await state()).world.root,worldBefore);
 console.log('STUDIO_LIVE_AXIS_PASS',engine,JSON.stringify({sex:before.appearance.base.sex,n,values,cancel,donors:swept.rows[0].liveMorph.donorDraws,budget:swept.rows[0].liveMorph.budget}));
}
async function liveFace(n,values,{cancel=false}={}){
 const before=(await state()).preview,id=before.rows[0].id,key=before.lastRender.recipeKey,original=(before.appearance.base.face?.axes??[.5,0,0])[n];
 const s=page.locator('#studio-field-axis'+(n+3)),storageBefore=await saved(),worldBefore=(await state()).world.root;
 for(const v of values){
  await s.evaluate((e,v)=>{e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}))},v);
  await page.waitForFunction(({id,n,v})=>{const p=__CASStudioQA.state().preview,r=p.rows[0];return p.liveDraft?.[n]===v&&p.liveDraftAxis===n+3&&r.id===id&&r.faceIdentity?.axes[n]===v&&p.lastRender?.frame&&p.lastRender.recipeKey===null},{id,n,v},{timeout:20000});
  const p=(await state()).preview;assert.equal(p.history,before.history);assert.deepEqual(p.appearance,before.appearance);assert.equal(p.rows[0].bones,104);
  assert.ok(await page.locator('#studio-creator-next').isDisabled());assert.equal(await s.isEnabled(),true);assert.ok(await page.locator('#studio-field-axis'+(3+(n+1)%3)).isDisabled());
 }
 assert.deepEqual(await saved(),storageBefore);assert.equal((await state()).world.root,worldBefore);
 if(cancel){
  await s.evaluate(e=>{e.dispatchEvent(new Event('pointercancel',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))});
  await page.waitForFunction(k=>{const p=__CASStudioQA.state().preview;return !p.liveDraft&&p.lastRender?.recipeKey===k},key,{timeout:20000});
  const p=(await state()).preview;assert.equal(p.history,before.history);assert.equal(p.rows[0].id,id);assert.deepEqual(p.appearance,before.appearance);assert.equal(await s.inputValue(),String(original));
 }else{
  const value=values.at(-1);
  await verifyEdit('axis'+(n+3),value,()=>s.evaluate(e=>e.dispatchEvent(new Event('change',{bubbles:true}))),{path:['base','face','axes',n],value},key);
  const p=(await state()).preview;assert.equal(p.liveDraft,null);assert.equal(p.history,before.history+1);assert.deepEqual(p.rows[0].recipe,p.appearance);assert.equal(p.rows[0].faceIdentity.axes[n],value);
 }
 assert.deepEqual(await saved(),storageBefore);assert.equal((await state()).world.root,worldBefore);
 console.log('STUDIO_LIVE_FACE_PASS',engine,JSON.stringify({sex:before.appearance.base.sex,n,values,cancel}));
}
async function tiles(sex,field,selected){
 const prefix='studio-tile-'+field+'-';
 await page.waitForFunction(({prefix,sex,field})=>{
  const cards=[...document.querySelectorAll('button[id^="'+prefix+'"]')],kind=field==='hair-model'?'hair':'outfit';
  return cards.length===2&&cards.every(b=>{const im=b.querySelector('img');return im?.complete&&im.naturalWidth===112&&im.naturalHeight===(kind==='hair'?56:72)&&im.src.endsWith('/'+sex+'-'+kind+'.webp')&&b.getBoundingClientRect().height>=44&&b.getBoundingClientRect().width>=44});
 },{prefix,sex,field},{timeout:20000});
 assert.equal(await page.locator('#'+prefix+selected).getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('button[id^="'+prefix+'"][aria-pressed="true"]').count(),1);
 assert.equal(await page.locator('.studio-editor-scroll').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
}
async function registry(){
 await tap('view-toggle');await tap('menu-cas-create-btn');await page.locator('#cas-create-dialog[open]').waitFor();
}
try{
 await page.goto('http://127.0.0.1:8765/?mob=qa&furniture=qa&cas-studio=qa',{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await page.waitForFunction(()=>__LifeSimMOBR4QA.status().ready&&__LifeSimMOBR4QA.status().residents.length===4&&__CASStudioQA.state().live.rigs.length===2&&__CASStudioQA.state().live.rigs.every(r=>r.bones===104),{},{timeout:60000});
 await page.waitForFunction(ids=>ids.every(id=>__LifeSimMOBR4QA.portraits().some(r=>r.id===id&&r.persisted)),seed.ids,{timeout:45000});
 if(!(await state()).world.paused)await tap('pause-btn');
 await registry();await page.locator('#cas-registry-search').fill('Студия F3');
 const before=await saved(),rootBefore=(await state()).world.root,libBefore=await profile(),residents=(await status()).residents;
 await tap('cas-new');await ready();await page.locator('#studio-first-name').fill('Отмена F3');await tap('studio-creator-next');assert.equal(await page.locator('[id^="studio-tile-outfit-"]').count(),0);await tap('studio-chapter-4');await tiles('female','outfit','female_sportsuit01');assert.equal(await page.locator('#studio-field-axis0').count(),0);await tap('studio-chapter-1');await tap('studio-category-hair');await tiles('female','hair-model','ponytail01');
 // Direct manipulation: a rightward drag must orbit the camera left, and vice versa.
 const rotationBefore=(await state()).preview,stageBox=await page.locator('#studio-native-stage').boundingBox();
 assert.ok(stageBox&&stageBox.width>=100&&stageBox.height>=100);
 const sx=stageBox.x+stageBox.width*.5,sy=stageBox.y+stageBox.height*.35;
 const distance=Math.min(60,stageBox.width*.2),expected=distance*.55;
 const atYaw=async yaw=>page.waitForFunction(yaw=>{const p=__CASStudioQA.state().preview;return Math.abs(p.camera.yaw-yaw)<.01&&Math.abs(p.lastRender?.yaw-yaw)<.01},yaw,{timeout:20000});
 const startYaw=rotationBefore.camera.yaw;await atYaw(startYaw);
 await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx+distance,sy,{steps:4});await atYaw(startYaw-expected);await page.mouse.up();
 await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx-distance,sy,{steps:4});await atYaw(startYaw);await page.mouse.up();
 await page.mouse.move(sx+distance,sy);
 const rotationAfter=(await state()).preview;
 assert.equal(rotationAfter.camera.yaw,startYaw);
 assert.equal(rotationAfter.lastRender.recipeKey,rotationBefore.lastRender.recipeKey);
 assert.equal(rotationAfter.history,rotationBefore.history);
 assert.deepEqual(rotationAfter.appearance,rotationBefore.appearance);
 report.swipe={rightYaw:startYaw-expected,leftYaw:rotationAfter.camera.yaw,recipeUnchanged:true};
 await choose('hair','copper',['slots','hair','color']);await choose('brows','brown',['slots','brows','color']);
 await tap('studio-category-accessories');await choose('headwear','blue',['slots','headwear','color']);
 await tap('studio-category-body');await liveAxis(0,[-.85,-.4,.15,.65,1],{cancel:true});
 await tap('studio-category-hair');assert.ok(await page.locator('#studio-tile-hair-model-short02').isDisabled());
 await tap('studio-category-accessories');await choose('headwear','none',['slots','headwear'],null);
 await tap('studio-category-hair');await tile('hair-model','short02',['slots','hair','model']);
 await tap('studio-category-accessories');
 // Inspect HTML option semantics directly: locator.isDisabled() is not the
 // native option-selection contract. All forbidden colors must be disabled.
 const hatOptions=await page.locator('#studio-field-headwear').evaluate(n=>({value:n.value,disabled:n.disabled,options:[...n.options].map(o=>({value:o.value,disabled:o.disabled,pseudo:o.matches(':disabled')}))}));
 assert.deepEqual(hatOptions,{value:'none',disabled:false,options:[{value:'none',disabled:false,pseudo:false},...['original','blue','red'].map(value=>({value,disabled:true,pseudo:true}))]});
 await tap('studio-category-face');await liveFace(0,[-1,0,1],{cancel:true});await choose('skin','deep',['slots','skin','color']);await choose('iris','hazel',['slots','iris','color']);
 await shot('F4B-female');await shot('cancel');
 await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
 assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,rootBefore);assert.equal(await page.locator('#cas-registry-search').inputValue(),'Студия F3');
 // Interrupt an actual native build after its drain, before verification.
 // The test holds only the boundary; real WebGL context loss drives recovery.
 async function loseDuringVerify(){
  await page.waitForFunction(()=>window.__studioVerifyHeld===true&&__CASStudioQA.state().preview?.pending!==null,{},{timeout:120000});
  await page.evaluate(()=>{
   const c=document.getElementById('game-canvas'),ext=c.getContext('webgl2').getExtension('WEBGL_lose_context');
   if(!ext)throw Error('WEBGL_lose_context unavailable');
   window.__draftLoss={ext,lost:0,restored:0};
   c.addEventListener('webglcontextlost',()=>__draftLoss.lost++,{once:true});
   c.addEventListener('webglcontextrestored',()=>__draftLoss.restored++,{once:true});ext.loseContext();
  });
  await page.waitForFunction(()=>__draftLoss.lost===1,{},{timeout:20000});
  await page.evaluate(()=>{window.__studioHoldVerify=false;window.__studioReleaseVerify();__draftLoss.ext.restoreContext();});
  await page.waitForFunction(()=>__draftLoss.restored===1&&!__CASStudioQA.state().device.contextLost,{},{timeout:60000});
  await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
  assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,rootBefore);
  assert.equal(await page.locator('#cas-new').textContent(),'Продолжить черновик');
 }
 await page.evaluate(()=>{window.__studioHoldVerify=true});
 await tap('cas-new');await loseDuringVerify();
 await tap('cas-new');await ready();
 assert.equal((await state()).preview.appearance.base.sex,'female');
 assert.equal(await page.locator('#studio-chapter-0').getAttribute('aria-pressed'),'true');
 await page.locator('#studio-first-name').fill('Примерка');
 await tap('studio-creator-next');await tap('studio-chapter-4');await tap('studio-tile-outfit-female_casualsuit02');
 await page.waitForFunction(()=>{const p=__CASStudioQA.state().preview;return p.ready&&p.appearance.base.outfitId==='female_casualsuit02'&&!document.getElementById('studio-creator-next').disabled},{},{timeout:120000});
 await tap('studio-chapter-1');await tap('studio-category-hair');
 await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx+distance,sy,{steps:4});await page.mouse.up();
 const beforeSwap=(await state()).preview;
 assert.equal(beforeSwap.history,1);
 await page.evaluate(()=>{window.__studioHoldVerify=true});
 await tap('studio-tile-hair-model-short02');await loseDuringVerify();
 await tap('cas-new');await ready();
 await page.waitForFunction(()=>document.getElementById('studio-category-hair')?.getAttribute('aria-pressed')==='true'&&!document.getElementById('studio-creator-next').disabled,{},{timeout:30000});
 const afterSwap=(await state()).preview;
 assert.deepEqual(afterSwap.appearance,beforeSwap.appearance);assert.equal(afterSwap.history,beforeSwap.history);assert.deepEqual(afterSwap.camera,beforeSwap.camera);
 // Interrupted undo must not consume the verified history entry.
 await page.evaluate(()=>{window.__studioHoldVerify=true});
 await tap('studio-creator-undo');await loseDuringVerify();
 await tap('cas-new');await ready();
 await page.waitForFunction(()=>document.getElementById('studio-category-hair')?.getAttribute('aria-pressed')==='true'&&!document.getElementById('studio-creator-next').disabled,{},{timeout:30000});
 const afterUndoLoss=(await state()).preview;
 assert.deepEqual(afterUndoLoss.appearance,beforeSwap.appearance);assert.equal(afterUndoLoss.history,beforeSwap.history);assert.deepEqual(afterUndoLoss.camera,beforeSwap.camera);
 await tap('studio-creator-undo');
 await page.waitForFunction(()=>{const p=__CASStudioQA.state().preview;return p.ready&&p.appearance.base.outfitId==='female_sportsuit01'&&p.history===0&&!document.getElementById('studio-creator-next').disabled},{},{timeout:120000});
 await tap('studio-chapter-0');assert.equal(await page.locator('#studio-first-name').inputValue(),'Примерка');
 await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
 assert.equal(await page.locator('#cas-new').textContent(),'+ Создать персонажа');assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,rootBefore);
 await page.evaluate(()=>{window.__studioHoldVerify=true});
 await tap('cas-new');await loseDuringVerify();
 // Cancel a resumed draft before its initial candidate verifies; the held
 // work must drain before the registry can expose a new creation.
 await page.evaluate(()=>{window.__studioHoldVerify=true});
 await tap('cas-new');
 await page.waitForFunction(()=>window.__studioVerifyHeld===true,{},{timeout:120000});
 await tap('studio-native-close');
 await page.evaluate(()=>{window.__studioHoldVerify=false;window.__studioReleaseVerify()});
 await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
 assert.equal(await page.locator('#cas-new').textContent(),'+ Создать персонажа');
 assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,rootBefore);
 await page.evaluate(()=>{window.__studioHoldVerify=true});
 await tap('cas-new');await loseDuringVerify();await tap('cas-studio-discard-draft');
 assert.equal(await page.locator('#cas-new').textContent(),'+ Создать персонажа');assert.deepEqual(await saved(),before);
 console.log('STUDIO_R2_04_PENDING_RECOVERY_PASS',engine,JSON.stringify({initial:true,swap:true,history:true,camera:true,identity:true,cancel:true,deleteDraft:true,unsaved:true}));
 await tap('cas-new');await ready();
 await page.locator('#studio-first-name').fill('Студия F3');await page.locator('#studio-last-name').fill('Тест');
 await select('studio-sex','male');
 await page.waitForFunction(()=>__CASStudioQA.state().preview.appearance?.base.sex==='male'&&__CASStudioQA.state().preview.ready&&document.getElementById('studio-creator-next')?.disabled===false,{},{timeout:120000});
 await tap('studio-creator-next');await tap('studio-chapter-4');await tiles('male','outfit','male_casualsuit02');await tap('studio-tile-outfit-male_worksuit01');
 await page.waitForFunction(()=>{const p=__CASStudioQA.state().preview;return p.ready&&p.appearance.base.outfitId==='male_worksuit01'&&document.getElementById('studio-creator-next')?.disabled===false},{},{timeout:120000});
 await tiles('male','outfit','male_worksuit01');await tap('studio-chapter-1');await tap('studio-category-hair');await tiles('male','hair-model','short02');await tap('studio-tile-hair-model-afro01');
 await page.waitForFunction(()=>{const p=__CASStudioQA.state().preview;return p.ready&&p.appearance.slots.hair.model==='afro01'&&document.getElementById('studio-creator-next')?.disabled===false},{},{timeout:120000});
 await tiles('male','hair-model','afro01');
 await tap('studio-category-body');await liveAxis(0,[-.2,-.55,-1]);await liveAxis(1,[.25,.7,1]);await liveAxis(2,[-.65,.15,.5]);
 await tap('studio-category-face');await liveFace(0,[-.5,-1]);await liveFace(1,[.25,.6]);await liveFace(2,[.5,1]);await choose('skin','tan',['slots','skin','color']);await choose('iris','grey',['slots','iris','color']);
 await tap('studio-category-accessories');await choose('beard','faun',['slots','beard','model']);await choose('moustache','viking',['slots','moustache','model']);await choose('stubble','black',['slots','stubble','color']);await choose('headwear','red',['slots','headwear','color']);
 await shot('F4B-male');await shot('appearance');
 await tap('studio-creator-next');assert.equal(await page.locator('#studio-chapter-4').getAttribute('aria-pressed'),'true');await tap('studio-creator-next');
 // Exact existing trait IDs and conflict rules; no fabricated profile.
 await page.locator('[data-trait="temperament.calm"]').tap();
 assert.equal(await page.locator('[data-trait="temperament.hotheaded"]').isDisabled(),true);
 await page.locator('[data-trait="habits.neat"]').tap();
 await select('studio-aspiration','career');await select('studio-pref-books','likes');
 await shot('character');await tap('studio-creator-next');
 await page.locator('#studio-creator-next').waitFor();await tap('studio-creator-wave');await page.waitForFunction(()=>{const p=__CASStudioQA.state().preview;return p.reaction.last?.clip==='Mixamo_Waving'&&p.reaction.last.reason==='completed'&&!p.reaction.busy},{},{timeout:20000});await shot('review');
 const verified=(await state()).preview.appearance;
 // Lose the real WebGL context in a completed, unsaved creator draft.
 await page.evaluate(()=>{
  const canvas=document.getElementById('game-canvas'),ext=canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
  if(!ext)throw Error('WEBGL_lose_context unavailable');window.__creatorLoss={ext,lost:0,restored:0};
  canvas.addEventListener('webglcontextlost',()=>__creatorLoss.lost++,{once:true});canvas.addEventListener('webglcontextrestored',()=>__creatorLoss.restored++,{once:true});ext.loseContext();
 });
 await page.waitForFunction(()=>__creatorLoss.lost===1,{},{timeout:20000});
 await page.evaluate(()=>__creatorLoss.ext.restoreContext());
 await page.waitForFunction(()=>__creatorLoss.restored===1&&!__CASStudioQA.state().device.contextLost,{},{timeout:60000});
 await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
 assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,rootBefore);
 assert.equal(await page.locator('#cas-new').textContent(),'Продолжить черновик');
 await tap('cas-new');await ready();
 await page.waitForFunction(()=>document.getElementById('studio-chapter-3')?.getAttribute('aria-pressed')==='true'&&!document.getElementById('studio-creator-next').disabled,{},{timeout:30000});
 assert.deepEqual((await state()).preview.appearance,verified);
 assert.ok(await page.locator('.studio-editor-scroll').textContent().then(t=>t.includes('Студия F3 Тест')));
 assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,rootBefore);
 console.log('STUDIO_F4D_DRAFT_RESTORE_PASS',engine,JSON.stringify({contextRestored:true,recipe:true,review:true,unsaved:true}));
 // Interrupt at the actual portrait-to-commit boundary before the
 // canonical writer is allowed to run. The old callback must not commit.
 const precommitWrites=await page.evaluate(()=>__studioWrites);
 await page.evaluate(()=>{window.__studioHoldCommit=true});
 await tap('studio-creator-next');
 await page.waitForFunction(()=>window.__studioCommitHeld===true,{},{timeout:30000});
 await page.evaluate(()=>{
  const c=document.getElementById('game-canvas'),ext=c.getContext('webgl2').getExtension('WEBGL_lose_context');
  if(!ext)throw Error('WEBGL_lose_context unavailable');
  window.__commitLoss={ext,lost:0,restored:0};
  c.addEventListener('webglcontextlost',()=>__commitLoss.lost++,{once:true});
  c.addEventListener('webglcontextrestored',()=>__commitLoss.restored++,{once:true});ext.loseContext();
 });
 await page.waitForFunction(()=>__commitLoss.lost===1,{},{timeout:20000});
 await page.evaluate(()=>{window.__studioHoldCommit=false;window.__studioReleaseCommit();__commitLoss.ext.restoreContext()});
 await page.waitForFunction(()=>__commitLoss.restored===1&&!__CASStudioQA.state().device.contextLost,{},{timeout:60000});
 await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
 assert.equal(await page.evaluate(()=>__studioWrites),precommitWrites);
 assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,rootBefore);
 assert.equal(await page.locator('#cas-new').textContent(),'Продолжить черновик');
 await tap('cas-new');await ready();
 await page.waitForFunction(()=>document.getElementById('studio-chapter-3')?.getAttribute('aria-pressed')==='true'&&!document.getElementById('studio-creator-next').disabled,{},{timeout:30000});
 assert.deepEqual((await state()).preview.appearance,verified);
 assert.ok((await page.locator('.studio-editor-scroll').textContent()).includes('Студия F3 Тест'));
 console.log('STUDIO_R2_04_COMMIT_BOUNDARY_PASS',engine,JSON.stringify({undoInterrupted:true,reopenCancelled:true,commitInterrupted:true,noWrite:true,reviewRestored:true}));
 // Inject a real Storage quota exception at the actual bound-save write.
 await page.evaluate(()=>{window.__studioQuota=true});
 await tap('studio-creator-next');
 await page.waitForFunction(()=>document.getElementById('studio-creator-hint')?.textContent.includes('Не удалось сохранить'),{},{timeout:30000});
 assert.ok(await page.evaluate(()=>window.__studioAttempts>0),'canonical write attempted');
 assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,rootBefore);assert.deepEqual(await profile(),libBefore);
 assert.equal(await page.locator('#studio-creator-next').textContent(),'Создать персонажа');
 await shot('quota');
 const writeCount=await page.evaluate(()=>window.__studioWrites);
 await page.evaluate(()=>{window.__studioQuota=false});
 await tap('studio-creator-next');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
 assert.equal(await page.evaluate(()=>window.__studioWrites),writeCount+1,'exact one successful checkpoint write');
 const after=await profile(),ids=Object.keys(after.profilesById).filter(id=>!Object.hasOwn(libBefore.profilesById,id));assert.equal(ids.length,1);const id=ids[0],created=after.profilesById[id];
 assert.equal(created.identity.firstName,'Студия F3');assert.equal(created.identity.lastName,'Тест');assert.deepEqual(created.appearance,verified);
 assert.deepEqual(created.personality.traitIds,['temperament.calm','habits.neat']);assert.deepEqual(created.personality.preferences.likes,['books']);assert.equal(created.aspirationId,'career');
 assert.deepEqual((await status()).residents,residents);assert.equal((await status()).directory.find(x=>x.id===id)?.status,'unassigned');
 assert.equal((await saved())[seed.key],before[seed.key]);
 await page.locator('[data-profile="'+id+'"] img.cas-portrait').waitFor({state:'visible',timeout:15000});
 await shot('registry');
 await tap('cas-profile-'+id);assert.equal(await page.locator('#cas-admit-'+id).isDisabled(),true);
 await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await page.waitForFunction(()=>__LifeSimMOBR4QA.status().ready,{},{timeout:60000});
 assert.deepEqual((await status()).residents,residents);assert.deepEqual((await profile()).profilesById[id],created);
 await registry();await page.locator('#cas-registry-search').fill('Студия F3');
 await page.locator('[data-profile="'+id+'"] img.cas-portrait').waitFor({state:'visible',timeout:15000});await shot('reload');
 // Real post-write throw: durable candidate may already exist, live root must
 // not advance; never allow a duplicate commit or a misleading unchanged claim.
 await tap('cas-new');await ready();
 await page.locator('#studio-first-name').fill('Неопределённая запись');
 await tap('studio-creator-next');await tap('studio-creator-next');await tap('studio-creator-next');
 await page.locator('[data-trait="temperament.calm"]').tap();
 await page.locator('[data-trait="habits.neat"]').tap();
 await select('studio-aspiration','career');await tap('studio-creator-next');
 const uncertainBefore=await saved(),libUncertainBefore=await profile(),writesBefore=await page.evaluate(()=>__studioWrites);
 await page.evaluate(()=>{window.__studioAfterWrite=true});
 await tap('studio-creator-next');
 await page.waitForFunction(()=>document.getElementById('studio-creator-hint')?.textContent.includes('Результат сохранения не подтверждён'),{},{timeout:30000});
 const uncertainAfter=await saved();assert.notEqual(uncertainAfter[seed.key+'.mob-r4-qa'],uncertainBefore[seed.key+'.mob-r4-qa']);
 assert.equal(uncertainAfter[seed.key],uncertainBefore[seed.key]);assert.deepEqual(await profile(),libUncertainBefore);
 assert.equal(await page.evaluate(()=>__studioWrites),writesBefore+1);
 assert.equal((await status()).locked,true);
 assert.equal(await page.locator('#studio-creator-next').isDisabled(),true);
 assert.equal(await page.locator('#studio-native-reload').isVisible(),true);
 assert.equal(await page.evaluate(()=>__LifeSimMOBR4QA.save()),false);
 assert.deepEqual(await saved(),uncertainAfter);
 const retained=(await state()).world.root;
 await page.evaluate(()=>{window.__studioCleanupFault=true});
 await tap('studio-native-close');
 await page.waitForFunction(()=>__CASStudioQA.state().lease?.errors?.some(e=>e.includes('QA native cleanup rejection'))&&document.getElementById('studio-native-close').disabled,{},{timeout:20000});
 const terminal=await state();assert.equal(terminal.active,true);assert.equal(terminal.lease.leaseHeld,true);assert.equal(terminal.lease.phase,'recovery-required');assert.equal(terminal.world.root,retained);
 assert.equal(await page.evaluate(()=>__studioCleanupThrows),1);assert.equal(await page.locator('#studio-native-reload').isVisible(),true);
 assert.equal(await page.evaluate(()=>__LifeSimMOBR4QA.save()),false);assert.deepEqual(await saved(),uncertainAfter);
 await page.evaluate(()=>{window.__studioAfterWrite=false;window.addEventListener('pagehide',()=>sessionStorage.setItem('studio-uncertain-exit-writes',String(__studioWrites)),{once:true})});
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),tap('studio-native-reload')]);
 await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await page.waitForFunction(()=>__LifeSimMOBR4QA.status().ready,{},{timeout:60000});
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('studio-uncertain-exit-writes')),String(writesBefore+1));
 const recoveredLib=await profile(),newIds=Object.keys(recoveredLib.profilesById).filter(x=>!Object.hasOwn(libUncertainBefore.profilesById,x));
 assert.equal(newIds.length,1);assert.equal(recoveredLib.profilesById[newIds[0]].identity.firstName,'Неопределённая запись');
 assert.deepEqual((await status()).residents,residents);assert.equal((await saved())[seed.key],uncertainBefore[seed.key]);
 console.log('STUDIO_R2_01_02_UNCERTAIN_PASS',engine,JSON.stringify({locked:true,noRetry:true,terminalCleanup:true,oldDocumentWrites:0,durableProfiles:1}));
 // Readback denied after an actual successful storage mutation. WORLD owns
 // the fence; this test proves the native consumer handles that result.
 await registry();await tap('cas-new');await ready();
 await page.locator('#studio-first-name').fill('Нет подтверждения');
 await tap('studio-creator-next');await tap('studio-creator-next');await tap('studio-creator-next');
 await page.locator('[data-trait="temperament.calm"]').tap();
 await page.locator('[data-trait="habits.neat"]').tap();
 await select('studio-aspiration','career');await tap('studio-creator-next');
 const deniedBefore=await saved(),deniedLibrary=await profile(),deniedWrites=await page.evaluate(()=>__studioWrites);
 await page.evaluate(()=>{window.__studioDenyReadback=true});
 await tap('studio-creator-next');
 await page.waitForFunction(()=>document.getElementById('studio-creator-hint')?.textContent.includes('Результат сохранения не подтверждён'),{},{timeout:30000});
 assert.ok(await page.evaluate(()=>__studioDeniedReads>0),'actual canonical readback was denied');
 await page.evaluate(()=>{window.__studioDenyReadback=false});
 const deniedAfter=await saved();assert.notEqual(deniedAfter[seed.key+'.mob-r4-qa'],deniedBefore[seed.key+'.mob-r4-qa']);
 assert.equal(deniedAfter[seed.key],deniedBefore[seed.key]);assert.deepEqual(await profile(),deniedLibrary);
 assert.equal(await page.evaluate(()=>__studioWrites),deniedWrites+1);
 assert.equal((await status()).locked,true);assert.equal(await page.locator('#studio-creator-next').isDisabled(),true);
 assert.equal(await page.evaluate(()=>__LifeSimMOBR4QA.save()),false);assert.deepEqual(await saved(),deniedAfter);
 await page.evaluate(()=>window.addEventListener('pagehide',()=>sessionStorage.setItem('studio-denied-exit-writes',String(__studioWrites)),{once:true}));
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),tap('studio-native-reload')]);
 await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await page.waitForFunction(()=>__LifeSimMOBR4QA.status().ready,{},{timeout:60000});
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('studio-denied-exit-writes')),String(deniedWrites+1));
 const deniedRecovered=await profile(),deniedIds=Object.keys(deniedRecovered.profilesById).filter(x=>!Object.hasOwn(deniedLibrary.profilesById,x));
 assert.equal(deniedIds.length,1);assert.equal(deniedRecovered.profilesById[deniedIds[0]].identity.firstName,'Нет подтверждения');
 assert.deepEqual((await status()).residents,residents);assert.equal((await saved())[seed.key],deniedBefore[seed.key]);
 console.log('STUDIO_R2_02_READBACK_DENIED_PASS',engine,JSON.stringify({locked:true,noRetry:true,oldDocumentWrites:0,durableProfiles:1}));
 // A genuinely stale bound checkpoint (external same-origin byte change)
 // must be rejected before attempting any additional write. Use an earlier
 // valid checkpoint from this same fixture, not malformed JSON.
 await registry();await tap('cas-new');await ready();
 await page.locator('#studio-first-name').fill('Устаревший черновик');
 await tap('studio-creator-next');await tap('studio-creator-next');await tap('studio-creator-next');
 await page.locator('[data-trait="temperament.calm"]').tap();
 await page.locator('[data-trait="habits.neat"]').tap();
 await select('studio-aspiration','career');await tap('studio-creator-next');
 const staleLibrary=await profile(),staleBefore=await saved();
 await page.evaluate(({key,outer})=>localStorage.setItem(key+'.mob-r4-qa',outer),{key:seed.key,outer:deniedBefore[seed.key+'.mob-r4-qa']});
 const externallyChanged=await saved(),staleWrites=await page.evaluate(()=>__studioWrites);
 assert.notEqual(externallyChanged[seed.key+'.mob-r4-qa'],staleBefore[seed.key+'.mob-r4-qa']);
 await tap('studio-creator-next');
 await page.waitForFunction(()=>document.getElementById('studio-creator-hint')?.textContent.includes('Запись недоступна'),{},{timeout:30000});
 assert.equal((await status()).locked,true);assert.equal(await page.locator('#studio-creator-next').isDisabled(),true);
 assert.equal(await page.evaluate(()=>__studioWrites),staleWrites);assert.deepEqual(await saved(),externallyChanged);assert.deepEqual(await profile(),staleLibrary);
 assert.equal(await page.evaluate(()=>__LifeSimMOBR4QA.save()),false);
 await page.evaluate(()=>window.addEventListener('pagehide',()=>sessionStorage.setItem('studio-stale-exit-writes',String(__studioWrites)),{once:true}));
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),tap('studio-native-reload')]);
 await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await page.waitForFunction(()=>__LifeSimMOBR4QA.status().ready,{},{timeout:60000});
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('studio-stale-exit-writes')),String(staleWrites));
 assert.deepEqual(await profile(),deniedLibrary);assert.deepEqual((await status()).residents,residents);
 assert.equal((await saved())[seed.key+'.mob-r4-qa'],externallyChanged[seed.key+'.mob-r4-qa']);
 console.log('STUDIO_R2_02_STALE_PASS',engine,JSON.stringify({blocked:true,noWrite:true,oldDocumentWrites:0,liveUnchangedBeforeReload:true,externalCheckpointRecovered:true}));
 assert.deepEqual(errors,[]);assert.deepEqual(http,[]);Object.assign(report,{pass:true,id,verified,quota:true,oneWrite:true,portraitReload:true,residents});
 console.log('STUDIO_F3_CREATION_PASS',engine,JSON.stringify(report));
 assert.equal(editEvidence.length,19);console.log('STUDIO_F4B_PARITY_PASS',engine,JSON.stringify(editEvidence.map(({field,value,frame})=>({field,value,frame}))));report.edits=editEvidence;
}catch(e){report.error=String(e.stack||e);report.errors=errors;report.http=http;console.error('STUDIO_F3_CREATION_FAILURE',report.error);try{const s=await state();report.preview=s.preview;report.lease=s.lease;await shot('failure')}catch{};throw e}
finally{writeFileSync(dir+'/report-F3-'+engine+'.json',JSON.stringify(report,null,2));await ctx.close();await browser.close()}

