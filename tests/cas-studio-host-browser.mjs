/** F2 exact assembled-game same-document preview screen, no save commit. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
const seed=JSON.parse(readFileSync('seed.json','utf8')),engine=process.argv[2];
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
const dir='artifacts/cas-studio-host',report=[];mkdirSync(dir,{recursive:true});
try{
 for(const [sex,width,height] of [['female',390,844],['male',320,568]]){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'}),row={sex,engine,cycles:[]};report.push(row);
  const page=await ctx.newPage(),errors=[],http=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)http.push(r.url())});
  await ctx.addInitScript(s=>{if(!localStorage.getItem(s.key))localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done')},seed);
  const tap=id=>page.locator('#'+id).tap(),state=()=>page.evaluate(()=>__CASStudioQA.state()),counts=()=>page.evaluate(()=>__CASStudioQA.counts());
  const ready=()=>page.waitForFunction(()=>{const s=__CASStudioQA.state();return s.lease?.phase==='ready'&&s.preview?.ready&&s.preview?.lastRender},{},{timeout:120000});
  const shot=async label=>{const rect=await page.locator('#studio-native-stage').boundingBox();assert.ok(rect.width>150&&rect.height>150);const png=await page.screenshot({path:dir+'/'+engine+'-'+sex+'-'+label+'.png'});return {rect,bytes:png.length}};
  try{
   await page.goto('http://127.0.0.1:8765/?mob=qa&furniture=qa&cas-studio=qa&studio-sex='+sex,{waitUntil:'domcontentloaded'});
   await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
   await page.waitForFunction(()=>__LifeSimMOBR4QA.status().ready&&__LifeSimMOBR4QA.status().residents.length===4&&__CASStudioQA.state().live.rigs.length===2&&__CASStudioQA.state().live.rigs.every(r=>r.bones===104),{},{timeout:60000});
   await page.waitForFunction(ids=>ids.every(id=>__LifeSimMOBR4QA.portraits().some(r=>r.id===id&&r.persisted)),seed.ids,{timeout:45000});
   if(!(await state()).world.paused)await tap('pause-btn');
   await tap('view-toggle');await tap('menu-cas-create-btn');await page.locator('#cas-create-dialog[open]').waitFor();
   const before=await state();
   const saveBytes=()=>page.evaluate(key=>Object.fromEntries(Object.keys(localStorage).filter(k=>k===key||k.startsWith(key+'.')).sort().map(k=>[k,localStorage.getItem(k)])),seed.key);
   const saved=await saveBytes();
   await page.evaluate(()=>{window.__studioCanvasOriginal=document.getElementById('game-canvas');window.__studioParentOriginal=__studioCanvasOriginal.parentNode});
   for(let cycle=0;cycle<2;cycle++){
    await tap('cas-studio-qa-open');await ready();
    const first=await state(),frames=await counts();
    assert.equal(first.preview.rows.length,1);assert.equal(first.preview.rows[0].bones,104);assert.equal(first.preview.rows[0].fallback,false);
    assert.deepEqual(first.world,before.world);assert.equal(first.live.camera.enabled,false);
    assert.ok(await page.evaluate(()=>__studioCanvasOriginal===document.getElementById('game-canvas')&&__studioParentOriginal===__studioCanvasOriginal.parentNode&&document.querySelectorAll('canvas#game-canvas').length===1&&!document.querySelector('#cas-studio-native iframe')));
    const joints=await page.evaluate(()=>__CASStudioQA.joints());await page.waitForTimeout(400);const next=await page.evaluate(()=>__CASStudioQA.joints());
    assert.ok(Object.keys(joints).filter(k=>!/root|pelvis|hips/i.test(k)&&next[k]&&joints[k].some((v,i)=>Math.abs(v-next[k][i])>.001)).length>=2);
    const full=await shot(cycle+'-full');
    assert.ok(first.preview.lastRender.box[0]>=-2&&first.preview.lastRender.box[2]<=full.rect.width+2,JSON.stringify(first.preview.lastRender));
    await tap('studio-native-face');await page.waitForFunction(()=>__CASStudioQA.state().preview.lastRender?.focus==='face');await shot(cycle+'-face');
    await tap('studio-native-front');await page.waitForFunction(()=>__CASStudioQA.state().preview.lastRender?.focus==='body');
    await tap('studio-native-outfit');await page.waitForFunction(old=>{const p=__CASStudioQA.state().preview;return p.ready&&p.appearance.base.outfitId!==old},first.preview.appearance.base.outfitId,{timeout:120000});
    const swapped=await state();assert.equal(swapped.preview.rows.length,1);assert.equal(swapped.preview.owned.owned,1);
    if(!cycle){await page.setViewportSize({width:844,height:390});await page.waitForFunction(()=>__CASStudioQA.state().preview.lastRender.stage[0]>400);await shot('landscape');await page.setViewportSize({width,height});await page.waitForFunction(w=>__CASStudioQA.state().preview.lastRender.stage[0]<=w+1,width)}
    assert.deepEqual(await counts(),frames);assert.deepEqual((await state()).world,before.world);
    await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
    const after=await state(),r=after.last;
    assert.ok(r.exactRoots&&r.exactLayers&&r.sameCanvas&&r.sameDevice&&r.previewRows===0,JSON.stringify(r));
    assert.deepEqual(r.before.world,r.after.world);assert.deepEqual(r.before.camera,r.after.camera);assert.deepEqual(r.before.rigs,r.after.rigs);
    await page.waitForFunction(n=>__CASStudioQA.counts().worldFrames>n,frames.worldFrames,{timeout:15000});
    assert.deepEqual(await saveBytes(),saved);await page.screenshot({path:dir+'/'+engine+'-'+sex+'-'+cycle+'-registry.png'});
    row.cycles.push({cycle,first:first.preview.lastRender,swapped:swapped.preview.appearance,resources:{before:r.before.assets,after:r.after.assets,texturesBefore:r.before.textures,texturesAfter:r.after.textures,vramBefore:r.before.vram,vramAfter:r.after.vram},exit:{exactRoots:r.exactRoots,exactLayers:r.exactLayers,sameCanvas:r.sameCanvas,previewRows:r.previewRows}});
   }
   await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();
   await page.locator('#cas-create-dialog').waitFor({state:'hidden'});await page.screenshot({path:dir+'/'+engine+'-'+sex+'-world.png'});
   assert.deepEqual(errors,[]);assert.deepEqual(http,[]);row.pass=true;
  }catch(e){row.error=String(e.stack||e);row.errors=errors;row.http=http;console.error('STUDIO_F2_FAILURE',sex,row.error);try{const s=await state();row.last={lease:s.lease,preview:s.preview,active:s.active};await page.screenshot({path:dir+'/'+engine+'-'+sex+'-failure.png'})}catch{}}
  finally{await ctx.close();writeFileSync(dir+'/report-'+engine+'.json',JSON.stringify(report,null,2))}
 }
}finally{await browser.close()}
assert.ok(report.length===2&&report.every(r=>r.pass),JSON.stringify(report.map(r=>({sex:r.sex,error:r.error,pass:r.pass}))));
console.log('STUDIO_F2_NATIVE_PASS',engine,JSON.stringify(report.map(r=>({sex:r.sex,cycles:r.cycles}))));
