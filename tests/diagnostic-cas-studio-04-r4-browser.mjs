/** Diagnostic actual assembled Studio, no persistent changes. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {webkit} from 'playwright';
const seed=JSON.parse(readFileSync('seed.json','utf8')),browser=await webkit.launch();
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'}),page=await ctx.newPage(),errors=[],http=[];
page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)http.push(r.url())});page.on('dialog',d=>void d.accept());
await ctx.addInitScript(s=>{if(!localStorage.getItem(s.key))localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done')},seed);
const tap=id=>page.locator('#'+id).tap(),state=()=>page.evaluate(()=>__CASStudioQA.state()),saved=()=>page.evaluate(k=>Object.fromEntries(Object.keys(localStorage).filter(x=>x===k||x.startsWith(k+'.')).sort().map(x=>[x,localStorage.getItem(x)])),seed.key);
const ready=()=>page.waitForFunction(()=>{const s=__CASStudioQA.state(),p=s.preview;return s.lease?.phase==='ready'&&p?.ready&&p.lastRender?.recipeKey&&p.rows.length===1&&p.rows[0].liveMorph&&!p.error},{},{timeout:180000});
const edit=async(id,value)=>{const before=(await state()).preview.lastRender.recipeKey;await page.locator('#'+id).selectOption(value);await page.waitForFunction(k=>{const p=__CASStudioQA.state().preview;return p?.ready&&!p.error&&p.lastRender?.recipeKey&&p.lastRender.recipeKey!==k},before,{timeout:180000});await ready()};
mkdirSync('artifacts/cas-morph-r4',{recursive:true});
try{
 await page.goto('http://127.0.0.1:8765/?mob=qa&furniture=qa&cas-studio=qa&cas-morph=qa',{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await page.waitForFunction(()=>__LifeSimMOBR4QA.status().ready&&__LifeSimMOBR4QA.status().residents.length===4&&__CASStudioQA.state().live.rigs.length===2&&__CASStudioQA.state().live.rigs.every(r=>r.bones===104),{},{timeout:60000});
 await page.waitForFunction(ids=>ids.every(id=>__LifeSimMOBR4QA.portraits().some(r=>r.id===id&&r.persisted)),seed.ids,{timeout:45000});
 if(!(await state()).world.paused)await tap('pause-btn');
 await tap('view-toggle');await tap('menu-cas-create-btn');await page.locator('#cas-create-dialog[open]').waitFor();
 const baseline=await state(),bytes=await saved();
 for(const sex of ['female','male']){
  await tap('cas-new');await ready();
  if((await state()).preview.appearance.base.sex!==sex)await edit('studio-sex',sex);
  await page.locator('#studio-first-name').fill('Morph R4');await tap('studio-creator-next');
  await tap('studio-category-accessories');await edit('studio-field-headwear','blue');
  if(sex==='male')await edit('studio-field-beard','faun');
  await tap('studio-category-body');await ready();
  const before=(await state()).preview,id=before.rows[0].id,key=before.lastRender.recipeKey,initial=before.appearance.base.axes[0];
  const slider=page.locator('#studio-field-axis0'),values=[-.85,-.4,.15,.65,1];
  for(const v of values){
   await slider.evaluate((n,v)=>{n.value=String(v);n.dispatchEvent(new Event('input',{bubbles:true}))},v);
   await page.waitForFunction(({id,v})=>{const p=__CASStudioQA.state().preview,r=p.rows[0];return p.liveDraft?.[0]===v&&r.id===id&&r.liveMorph?.axes[0]===v&&p.lastRender?.frame&&p.lastRender.recipeKey===null},{id,v},{timeout:20000});
   const p=(await state()).preview;assert.equal(p.history,before.history);assert.deepEqual(p.appearance,before.appearance);assert.equal(p.rows[0].liveMorph.stable,true);assert.equal(p.rows[0].liveMorph.donorShared,true);assert.ok(p.rows[0].liveMorph.donorDraws>=3&&p.rows[0].liveMorph.rootTracks>=1);assert.equal(p.rows[0].bones,104);
   assert.ok(await page.locator('#studio-creator-next').isDisabled());assert.equal(await slider.isEnabled(),true);
  }
  const swept=(await state()).preview;assert.equal(swept.rows[0].liveMorph.updates,5);
  await page.screenshot({path:'artifacts/cas-morph-r4/'+sex+'-drag.png'});
  assert.deepEqual(await saved(),bytes);assert.deepEqual((await state()).world,baseline.world);
  // Release once. Existing canonical transaction (not draft input) owns history.
  await slider.evaluate(n=>n.dispatchEvent(new Event('change',{bubbles:true})));
  await page.waitForFunction(k=>{const p=__CASStudioQA.state().preview;return p?.ready&&p.lastRender?.recipeKey&&p.lastRender.recipeKey!==k&&!p.liveDraft&&p.appearance.base.axes[0]===1},key,{timeout:180000});await ready();
  const committed=(await state()).preview;assert.equal(committed.history,before.history+1);assert.equal(committed.rows.length,1);assert.equal(committed.rows[0].recipe.base.axes[0],1);
  await tap('studio-creator-undo');await ready();await page.waitForFunction(v=>__CASStudioQA.state().preview?.appearance.base.axes[0]===v,initial,{timeout:180000});
  const undone=(await state()).preview;assert.equal(undone.history,before.history);
  // Cancellation is local and must not create another history entry.
  await slider.evaluate(n=>{n.value='-.95';n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('pointercancel',{bubbles:true}))});
  await page.waitForFunction(()=>{const p=__CASStudioQA.state().preview;return !p.liveDraft&&p.lastRender?.recipeKey},{},{timeout:20000});
  assert.equal((await state()).preview.history,before.history);
  await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:180000});
  const after=await state();assert.ok(after.last.exactRoots&&after.last.exactLayers&&after.last.sameDevice&&after.last.previewRows===0);assert.deepEqual(after.world,baseline.world);assert.deepEqual(await saved(),bytes);
  console.log('MORPH_R4_RESULT',JSON.stringify({sex,updates:swept.rows[0].liveMorph.updates,donors:swept.rows[0].liveMorph.donorDraws,rootTracks:swept.rows[0].liveMorph.rootTracks,oneHistory:true,cancel:true,worldUnchanged:true,closed:true,previewMs:swept.rows[0].liveMorph.ms}));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(http,[]);console.log('MORPH_R4_COMPLETE',{sexes:2,scope:'actual native studio diagnostic build'});
}finally{await ctx.close();await browser.close()}
