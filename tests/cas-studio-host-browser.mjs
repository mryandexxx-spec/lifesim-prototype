/** F2 exact assembled-game same-document preview screen, no save commit. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
import jpeg from 'jpeg-js';
function assertTextureRestored(r){
 assert.ok(Number.isInteger(r.before.textures)&&Number.isInteger(r.before.textureVram)&&Array.isArray(r.before.skinIds)&&r.before.skinIds.length>=4,'actual engine texture accounting');
 assert.equal(r.after.textures,r.before.textures,'exact texture registry count');
 assert.deepEqual(r.after.skinIds,r.before.skinIds,'all original skin texture IDs, zero retired skins');
 assert.equal(r.after.textureVram,r.before.textureVram,'exact texture VRAM');
}
const seed=JSON.parse(readFileSync('seed.json','utf8')),engine=process.argv[2];
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
const dir='artifacts/cas-studio-host',report=[];mkdirSync(dir,{recursive:true});
function pixels(raw,rect,body){
 const im=jpeg.decode(raw,{useTArray:true}),regions=[];
 function region(x0,y0,x1,y1){
  const sums=[0,0,0],sq=[0,0,0];let n=0;
  for(let y=Math.max(0,Math.floor(y0));y<Math.min(im.height,Math.floor(y1));y++)for(let x=Math.max(0,Math.floor(x0));x<Math.min(im.width,Math.floor(x1));x++){
   const k=(y*im.width+x)*4;n++;for(let c=0;c<3;c++){sums[c]+=im.data[k+c];sq[c]+=im.data[k+c]**2;}
  }
  assert.ok(n>100,'nonempty image sample');const mean=sums.map(v=>v/n),spread=mean.map((v,i)=>Math.sqrt(Math.max(0,sq[i]/n-v*v)));
  return {mean,spread:spread.reduce((a,b)=>a+b)/3};
 }
 const {x,y,width:w,height:h}=rect;
 const wall=region(x+w*.74,y+h*.12,x+w*.87,y+h*.23);
 const floor=region(x+w*.07,y+h*.84,x+w*.18,y+h*.91);
 if(body){
  const [l,t,r,b]=body,dx=r-l,dy=b-t;
  regions.push(region(x+l+dx*.24,y+t+dy*.18,x+r-dx*.24,y+b-dy*.12));
  assert.ok(regions[0].mean.reduce((a,b)=>a+b)/3>20&&regions[0].spread>8,'actual visible avatar pixels '+JSON.stringify(regions[0]));
  assert.ok(Math.min(...wall.mean)>110&&Math.min(...floor.mean)>110,'actual textured room '+JSON.stringify({wall,floor}));
 }
 return {wall,floor,body:regions[0]??null};
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
async function bounded(p,ms){let timer;try{return await Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('held native request not observed')),ms)})])}finally{clearTimeout(timer)}}
try{
 for(const [sex,width,height] of [['female',390,844],['male',320,568]]){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'}),row={sex,engine,cycles:[]};report.push(row);
  const page=await ctx.newPage(),errors=[],http=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)http.push(r.url())});
  await ctx.addInitScript(s=>{if(!localStorage.getItem(s.key))localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done')},seed);
  const tap=id=>page.locator('#'+id).tap(),state=()=>page.evaluate(()=>__CASStudioQA.state()),counts=()=>page.evaluate(()=>__CASStudioQA.counts());
  const ready=()=>page.waitForFunction(()=>{const s=__CASStudioQA.state();return s.lease?.phase==='ready'&&s.preview?.ready&&s.preview?.lastRender},{},{timeout:120000});
  const shot=async (label,body=false)=>{const rect=await page.locator('#studio-native-stage').boundingBox();assert.ok(rect.width>150&&rect.height>150);const r=(await state()).preview.lastRender;
   if(body){const [l,t,bx,by]=r.box;assert.ok(l>=-2&&t>=-2&&bx<=rect.width+2&&by<=rect.height+2,JSON.stringify(r))}
   const raw=await page.screenshot({path:dir+'/'+engine+'-'+sex+'-'+label+'.jpg',type:'jpeg',quality:90});
   return {rect,bytes:raw.length,pixels:pixels(raw,rect,body?r.box:null)};
  };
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
   // A real native network request is held before the first normal cycle.
   const held=deferred(),release=deferred();let heldUrl=null;
   await page.route('**/a5-preview/**',async route=>{
    const req=route.request();if(['fetch','xhr','other'].includes(req.resourceType())&&!/\.m?js(?:\?|$)/.test(req.url())){if(!heldUrl){heldUrl=req.url();held.resolve()}await release.promise}
    await route.continue();
   });
   let delayedFrames;
   try{
    await tap('cas-studio-qa-open');await bounded(held.promise,45000);delayedFrames=await counts();
    const pending=await state();assert.ok(pending.active&&pending.preview?.pending!==null,pending);
    await tap('studio-native-close');await page.locator('#studio-native-recover').waitFor({state:'visible',timeout:12000});
    const recovery=await state();assert.equal(recovery.lease.phase,'recovery-required');assert.equal(recovery.lease.leaseHeld,true);assert.deepEqual(await counts(),delayedFrames);assert.deepEqual(recovery.world,before.world);
    row.heldClose={url:heldUrl,phase:recovery.lease.phase};
   }finally{
    release.resolve();try{await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000})}finally{await page.unrouteAll({behavior:'wait'})}
   }
   const recovered=(await state()).last;assert.ok(recovered.exactRoots&&recovered.exactLayers&&recovered.sameCanvas&&recovered.previewRows===0,JSON.stringify(recovered));assert.deepEqual(recovered.before.world,recovered.after.world);assert.deepEqual(await saveBytes(),saved);
   await page.waitForFunction(n=>__CASStudioQA.counts().worldFrames>n,delayedFrames.worldFrames,{timeout:15000});
   for(let cycle=0;cycle<2;cycle++){
    await tap('cas-studio-qa-open');await ready();
    const first=await state(),frames=await counts();
    assert.equal(first.preview.rows.length,1);assert.equal(first.preview.rows[0].bones,104);assert.equal(first.preview.rows[0].fallback,false);
    assert.deepEqual(first.world,before.world);assert.equal(first.live.camera.enabled,false);
    assert.ok(await page.evaluate(()=>__studioCanvasOriginal===document.getElementById('game-canvas')&&__studioParentOriginal===__studioCanvasOriginal.parentNode&&document.querySelectorAll('canvas#game-canvas').length===1&&!document.querySelector('#cas-studio-native iframe')));
    // Real rendered-frame witness. Software Chromium produced only 3–4
    // total studio frames at the former 400ms deadline. Wait for actual
    // progress rather than interpreting two potentially identical samples.
    // No synthetic stepping, reduced threshold or retry of failed assertions.
    const motion=await page.evaluate(async()=>{
     const sample=()=>{const q=__CASStudioQA.state().preview;return {frame:q.lastRender?.frame??0,trace:__CASStudioQA.trace(),joints:__CASStudioQA.joints()}};
     const first=sample(),samples=[first];let previous=first.frame;
     const deadline=performance.now()+20000;
     // Frame count alone can stop at exactly six 60-Hz intervals (0.1s).
     // Keep sampling real frames until BOTH original minimums are met.
     // The existing assertion and deadline remain unchanged.
     const enough=()=>samples.length>=7&&samples.every(n=>Number.isFinite(n.trace?.time))&&
      Math.max(...samples.map(n=>n.trace.time))-Math.min(...samples.map(n=>n.trace.time))>.1;
     while(!enough()&&performance.now()<deadline){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const next=sample();if(next.frame>previous){samples.push(next);previous=next.frame}
     }
     const changed=Object.keys(first.joints).filter(k=>!/root|pelvis|hips/i.test(k)&&samples.slice(1).some(n=>n.joints[k]?.some((v,i)=>Math.abs(v-first.joints[k][i])>.001)));
     return {frames:samples.map(n=>n.frame),times:samples.map(n=>n.trace?.time??null),modes:samples.map(n=>n.trace?.mode??null),changed};
    });
    row.motion??=[];row.motion.push(motion);
    assert.ok(motion.frames.length>=7&&motion.times.every(Number.isFinite)&&Math.max(...motion.times)-Math.min(...motion.times)>.1&&motion.changed.length>=2,JSON.stringify(motion));
    const full=await shot(cycle+'-full',true);
    assert.ok(first.preview.lastRender.box[0]>=-2&&first.preview.lastRender.box[2]<=full.rect.width+2,JSON.stringify(first.preview.lastRender));
    assert.equal((await page.evaluate(()=>__CASStudioQA.trace())).mode,'Toyxyz_Idle_relaxed');
    assert.deepEqual(first.preview.rows[0].studioReactions,['Mixamo_Idle_2','Mixamo_Waving']);
    assert.ok(await page.evaluate(()=>__A5World.stats().filter(r=>!String(r.id).startsWith('__studio:')).every(r=>!r.studioReactions&&!r.mode?.startsWith('Mixamo_'))));
    await page.evaluate(()=>{
     window.__studioWaveSamples=[];
     window.__studioWaveWatch=new Promise(resolve=>{
      const end=performance.now()+20000;let frame=-1;
      function sample(){const p=__CASStudioQA.state().preview,t=__CASStudioQA.trace();
       if(t?.mode==='Mixamo_Waving'&&p.lastRender?.frame!==frame){frame=p.lastRender?.frame;__studioWaveSamples.push({frame,time:t.time,root:t.root,joints:__CASStudioQA.joints()})}
       if((__studioWaveSamples.length&&p.reaction.last?.reason==='completed'&&!p.reaction.busy)||performance.now()>end)resolve({samples:__studioWaveSamples,last:p.reaction.last,busy:p.reaction.busy});
       else requestAnimationFrame(sample)
      }requestAnimationFrame(sample)
     })
    });
    await tap('studio-native-wave');
    const waving=await page.evaluate(()=>window.__studioWaveWatch);
    assert.ok(waving.samples.length>=2&&waving.last?.reason==='completed'&&!waving.busy,JSON.stringify({samples:waving.samples.map(s=>s.time),last:waving.last,busy:waving.busy}));
    const w0=waving.samples[0],changed=Object.keys(w0.joints).filter(k=>/arm|wrist|clavicle|shoulder/i.test(k)&&waving.samples.slice(1).some(s=>s.joints[k]?.some((v,i)=>Math.abs(v-w0.joints[k][i])>.001)));
    assert.ok(changed.length>=2&&waving.samples.every(s=>s.root.every((v,i)=>Math.abs(v-w0.root[i])<.001)),JSON.stringify(changed));
    row.wave??=[];row.wave.push({times:waving.samples.map(s=>s.time),changed,last:waving.last});
    if(cycle===1){await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.getElementById('studio-native-wave').disabled);assert.equal((await state()).preview.reactionsAllowed,false);assert.equal((await page.evaluate(()=>__CASStudioQA.trace())).mode,'Toyxyz_Idle_relaxed');await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>!document.getElementById('studio-native-wave').disabled)}

    await tap('studio-native-face');await page.waitForFunction(()=>__CASStudioQA.state().preview.lastRender?.focus==='face');await shot(cycle+'-face');
    await tap('studio-native-front');await page.waitForFunction(()=>__CASStudioQA.state().preview.lastRender?.focus==='body');
    await tap('studio-native-outfit');await page.waitForFunction(old=>{const p=__CASStudioQA.state().preview;return p.ready&&p.appearance.base.outfitId!==old},first.preview.appearance.base.outfitId,{timeout:120000});
    const swapped=await state();assert.equal(swapped.preview.rows.length,1);assert.equal(swapped.preview.owned.owned,1);
    await page.waitForFunction(()=>{const t=__CASStudioQA.trace();return t?.mode==='Mixamo_Idle_2'&&t.time>.1},{},{timeout:20000});
    await tap('studio-native-front');
    await page.waitForFunction(()=>__CASStudioQA.trace()?.mode==='Toyxyz_Idle_relaxed'&&!__CASStudioQA.state().preview.reaction.busy,{},{timeout:20000});
    assert.equal((await state()).preview.reaction.last?.reason,'interrupted');
    if(!cycle){await page.setViewportSize({width:844,height:390});await page.waitForFunction(()=>__CASStudioQA.state().preview.lastRender.stage[0]>400);await shot('landscape',true);await page.setViewportSize({width,height});await page.waitForFunction(w=>__CASStudioQA.state().preview.lastRender.stage[0]<=w+1,width)}
    assert.deepEqual(await counts(),frames);assert.deepEqual((await state()).world,before.world);
    await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
    const after=await state(),r=after.last;
    assert.ok(r.exactRoots&&r.exactLayers&&r.sameCanvas&&r.sameDevice&&r.previewRows===0,JSON.stringify(r));assertTextureRestored(r);
    assert.deepEqual(r.before.world,r.after.world);assert.deepEqual(r.before.camera,r.after.camera);assert.deepEqual(r.before.rigs,r.after.rigs);
    await page.waitForFunction(n=>__CASStudioQA.counts().worldFrames>n,frames.worldFrames,{timeout:15000});
    assert.deepEqual(await saveBytes(),saved);await page.screenshot({path:dir+'/'+engine+'-'+sex+'-'+cycle+'-registry.png'});
    row.cycles.push({cycle,pixels:full.pixels,first:first.preview.lastRender,swapped:swapped.preview.appearance,resources:{before:r.before.assets,after:r.after.assets,texturesBefore:r.before.textures,texturesAfter:r.after.textures,skinIdsBefore:r.before.skinIds,skinIdsAfter:r.after.skinIds,textureVramBefore:r.before.textureVram,textureVramAfter:r.after.textureVram,vramBefore:r.before.vram,vramAfter:r.after.vram},exit:{exactRoots:r.exactRoots,exactLayers:r.exactLayers,sameCanvas:r.sameCanvas,previewRows:r.previewRows}});
   }
   // F4C1: five completed open/edit/close cycles on the SAME document,
   // shared runtime and graphics device. Keep the two detailed F2 cycles.
   const repeat=[],baseResources=row.cycles[0].resources;
   for(let cycle=2;cycle<5;cycle++){
    await tap('cas-studio-qa-open');await ready();
    const first=await state(),frames=await counts();
    assert.equal(first.preview.owned.owned,1);assert.equal(first.preview.rows.length,1);
    assert.ok(first.preview.rows[0].visible&&first.preview.rows[0].bones===104&&!first.preview.rows[0].fallback);
    assert.deepEqual(first.world,before.world);
    assert.ok(first.device.sameCanvas&&!first.device.contextLost);
    await tap('studio-native-outfit');
    await page.waitForFunction(old=>{const p=__CASStudioQA.state().preview;return p.ready&&!p.error&&p.owned.owned===1&&p.appearance.base.outfitId!==old&&p.lastRender?.recipeKey===JSON.stringify({...p.appearance,slots:Object.fromEntries(Object.entries(p.appearance.slots).sort(([a],[b])=>a<b?-1:a>b?1:0))})},first.preview.appearance.base.outfitId,{timeout:120000});
    const edited=await state();
    assert.ok(edited.preview.rows[0].visible&&edited.preview.rows[0].bones===104&&!edited.preview.rows[0].fallback);
    // One second tab attempts to start the very same native save session
    // while the first document owns it AND is actively in the studio.
    if(cycle===2&&sex==='female'){
     const second=await ctx.newPage(),secondErrors=[];
     second.on('pageerror',e=>secondErrors.push(String(e)));
     try{
      await second.goto('http://127.0.0.1:8765/?mob=qa&furniture=qa&cas-studio=qa',{waitUntil:'domcontentloaded'});
      await second.locator('#startup-retry').waitFor({state:'visible',timeout:60000});
      const reason=await second.locator('#city-save-recovery .city-recovery-code').textContent();
      assert.equal(reason?.trim(),'Код: save-lease-busy');
      assert.equal(await second.locator('#cas-studio-native').count(),0);
      assert.deepEqual(secondErrors,[]);
      assert.deepEqual(await saveBytes(),saved);
      row.twoTabs={denied:true,reason};
     }catch(error){
      // Capture the denied document before finally closes it. The outer
      // failure image belongs to the first tab and cannot prove this reason.
      const evidence={error:String(error.stack||error),errors:[...secondErrors]};
      row.twoTabsFailure=evidence;
      try{
       evidence.observed=await second.evaluate(key=>({
        url:location.href,
        reason:document.querySelector('#city-save-recovery .city-recovery-code')?.textContent??null,
        recovery:document.getElementById('city-save-recovery')?.outerHTML??null,
        loading:document.getElementById('loading')?.outerHTML??null,
        studioCount:document.querySelectorAll('#cas-studio-native').length,
        saved:Object.fromEntries(Object.keys(localStorage).filter(k=>k===key||k.startsWith(key+'.')).sort().map(k=>[k,localStorage.getItem(k)]))
       }),seed.key);
      }catch(captureError){evidence.captureError=String(captureError)}
      try{writeFileSync(dir+'/'+engine+'-'+sex+'-second-tab-failure.html',await second.content())}
      catch(captureError){evidence.domError=String(captureError)}
      try{await second.screenshot({path:dir+'/'+engine+'-'+sex+'-second-tab-failure.png',timeout:5000})}
      catch(captureError){evidence.screenshotError=String(captureError)}
      writeFileSync(dir+'/'+engine+'-'+sex+'-second-tab-failure.json',JSON.stringify(evidence,null,2));
      throw error;
     }finally{await second.close();await page.bringToFront()}
     assert.equal((await state()).active,true);
     assert.deepEqual((await state()).world,before.world);
     assert.deepEqual(await counts(),frames);
    }
    await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
    const after=await state(),r=after.last;
    assert.ok(r.exactRoots&&r.exactLayers&&r.sameCanvas&&r.sameDevice&&r.previewRows===0,JSON.stringify(r));assertTextureRestored(r);
    assert.deepEqual(r.before.world,r.after.world);assert.deepEqual(r.before.camera,r.after.camera);assert.deepEqual(r.before.rigs,r.after.rigs);
    await page.waitForFunction(n=>__CASStudioQA.counts().worldFrames>n,frames.worldFrames,{timeout:15000});
    assert.deepEqual(await saveBytes(),saved);
    assert.equal(r.after.assets,baseResources.before,'asset registry returns to initial warm baseline');
    assert.equal(r.after.textures,baseResources.texturesBefore,'reported texture registry returns to baseline');
    repeat.push({cycle,assets:r.after.assets,textures:r.after.textures,vram:r.after.vram,beforeVram:r.before.vram,frame:edited.preview.lastRender.frame});
   }
   const samples=[baseResources.vramBefore,...row.cycles.map(r=>r.resources.vramAfter),...repeat.map(r=>r.vram)];
   assert.ok(samples.every(Number.isFinite),'engine VRAM accounting available');
   // Explicit bounded software-renderer accounting budget, not physical GPU
   // memory nor proof of zero leaks. Prior exact cycles retained ~10–12 KiB.
   assert.ok(samples[1]-samples[0]>=0&&samples[1]-samples[0]<=16*1024,'bounded first-cycle warm allocation');
   assert.ok(samples.slice(1).every(n=>n===samples[1]),'total VRAM stable after warm cycle: '+JSON.stringify(samples));
   row.repeat=repeat;row.vramSeries=samples;
   console.log('STUDIO_F4C1_REPEAT_PASS',engine,sex,JSON.stringify({cycles:5,vram:samples,repeat,twoTabs:row.twoTabs??null}));
   if(sex==='female'){
    // F4C2: lose the actual borrowed WebGL context, not a synthetic event.
    // Technical preview only; full creator-draft restoration remains separate.
    await tap('cas-studio-qa-open');await ready();
    const lossBefore=await state();
    await page.evaluate(()=>{
     const canvas=document.getElementById('game-canvas'),gl=canvas.getContext('webgl2');
     const ext=gl?.getExtension('WEBGL_lose_context');
     if(!ext)throw Error('WEBGL_lose_context unavailable');
     window.__studioLoss={ext,lost:0,restored:0};
     canvas.addEventListener('webglcontextlost',()=>window.__studioLoss.lost++,{once:true});
     canvas.addEventListener('webglcontextrestored',()=>window.__studioLoss.restored++,{once:true});
     ext.loseContext();
    });
    await page.waitForFunction(()=>window.__studioLoss.lost===1,{},{timeout:20000});
    assert.equal(await page.evaluate(()=>document.getElementById('game-canvas').getContext('webgl2').isContextLost()),true,'actual context lost');
    await page.evaluate(()=>window.__studioLoss.ext.restoreContext());
    await page.waitForFunction(()=>window.__studioLoss.restored===1&&!__CASStudioQA.state().device.contextLost,{},{timeout:60000});
    await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
    const restored=await state(),lossExit=restored.last;
    assert.ok(lossExit.exactRoots&&lossExit.exactLayers&&lossExit.sameCanvas&&lossExit.sameDevice&&lossExit.previewRows===0,JSON.stringify(lossExit));
    assert.deepEqual(restored.world,lossBefore.world);assert.deepEqual(lossExit.before.rigs,lossExit.after.rigs);assert.deepEqual(lossExit.before.skinIds,lossExit.after.skinIds);
    assert.deepEqual(await saveBytes(),saved);
    const restoredFrames=await counts();
    await page.waitForFunction(n=>__CASStudioQA.counts().worldFrames>n,restoredFrames.worldFrames,{timeout:20000});
    await tap('cas-studio-qa-open');await ready();
    const start=await state(),started=Date.now(),soak=[],frozen=await counts(),sameRecipeAssets=new Map();
    function sample(s,label){
     const p=s.preview,resources=s.live;
     assert.ok(p.ready&&!p.error&&p.deviceAlive&&p.rows.length===1&&p.rows[0].visible&&p.rows[0].bones===104&&!p.rows[0].fallback&&p.owned.owned===1,label);
     assert.deepEqual(s.world,before.world);
     assert.equal(p.lastRender.recipeKey,JSON.stringify({...p.appearance,slots:Object.fromEntries(Object.entries(p.appearance.slots).sort(([a],[b])=>a<b?-1:a>b?1:0))}));
     assert.ok(Number.isInteger(resources.textures)&&Number.isInteger(resources.textureVram)&&Array.isArray(resources.skinIds));
     const key=p.lastRender.recipeKey,prior=sameRecipeAssets.get(key);
     const metrics={assets:resources.assets,textures:resources.textures,textureVram:resources.textureVram,vram:resources.vram};
     if(prior!==undefined)assert.deepEqual(metrics,prior,'stable accounted resources for identical recipe');
     else sameRecipeAssets.set(key,metrics);
     return {label,elapsedMs:Date.now()-started,frame:p.lastRender.frame,assets:resources.assets,textures:resources.textures,textureVram:resources.textureVram,vram:resources.vram,recipeKey:key};
    }
    soak.push(sample(start,'start'));
    for(let i=1;i<=10;i++){
     // Deliberate real elapsed-time soak; never substitute a fake clock.
     const delay=started+i*60000-Date.now();
     if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));
     const prior=await state(),previous=soak.at(-1);
     assert.ok(prior.preview.lastRender.frame>previous.frame,'render progress over interval '+i);
     assert.deepEqual(await counts(),frozen);
     await tap('studio-native-outfit');
     await page.waitForFunction(old=>{const p=__CASStudioQA.state().preview;return p.ready&&!p.error&&p.owned.owned===1&&p.appearance.base.outfitId!==old&&p.lastRender?.recipeKey===JSON.stringify({...p.appearance,slots:Object.fromEntries(Object.entries(p.appearance.slots).sort(([a],[b])=>a<b?-1:a>b?1:0))})},prior.preview.appearance.base.outfitId,{timeout:120000});
     soak.push(sample(await state(),'minute-'+i));
     assert.deepEqual(await saveBytes(),saved);
     console.log('STUDIO_F4C2_SOAK_SAMPLE',engine,JSON.stringify({...soak.at(-1),recipeKey:undefined}));
    }
    assert.ok(Date.now()-started>=600000&&soak.length===11);
    await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
    const after=await state(),exit=after.last;
    assert.ok(exit.exactRoots&&exit.exactLayers&&exit.sameCanvas&&exit.sameDevice&&exit.previewRows===0,JSON.stringify(exit));
    assert.deepEqual(exit.before.world,exit.after.world);assert.deepEqual(exit.before.rigs,exit.after.rigs);
    assert.equal(exit.after.assets,exit.before.assets);assertTextureRestored(exit);
    assert.deepEqual(await saveBytes(),saved);
    row.contextLoss={lost:1,restored:1,reopened:true};row.soak={durationMs:Date.now()-started,samples:soak,exit:{beforeVram:exit.before.vram,afterVram:exit.after.vram,beforeAssets:exit.before.assets,afterAssets:exit.after.assets}};
    console.log('STUDIO_F4C2_SOAK_PASS',engine,JSON.stringify({durationMs:row.soak.durationMs,exit:row.soak.exit,contextLoss:row.contextLoss}));
    // Real navigation and history return. Web Locks and automation can
    // prevent BFCache; record actual events rather than simulate them.
    await tap('cas-studio-qa-open');await ready();
    const historyBefore=await state(),priorLibrary=JSON.parse(historyBefore.world.root).characterLibrary;
    await page.evaluate(()=>{
     sessionStorage.removeItem('studio-history-evidence');
     window.__studioHistoryDocument=true;
     window.addEventListener('pagehide',e=>sessionStorage.setItem('studio-history-evidence',JSON.stringify({hidden:true,persisted:e.persisted})),{once:true});
     window.addEventListener('pageshow',e=>{window.__studioHistoryRestored=e.persisted;});
    });
    await page.goto('http://127.0.0.1:8765/assets/cas-studio-v1/manifest.json',{waitUntil:'domcontentloaded'});
    await page.goBack({waitUntil:'domcontentloaded',timeout:120000});
    await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
    await page.waitForFunction(()=>window.__LifeSimMOBR4QA?.status().ready===true&&window.__CASStudioQA?.state().runtimeReady===true&&window.__CASStudioQA?.state().live.rigs.length===2,{},{timeout:120000});
    await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
    const event=await page.evaluate(()=>({pagehide:JSON.parse(sessionStorage.getItem('studio-history-evidence')||'null'),sameDocument:window.__studioHistoryDocument===true,pageshow:window.__studioHistoryRestored??null}));
    assert.equal(event.pagehide?.hidden,true);assert.equal(event.sameDocument,false,'retired save lease requires a fresh document on history return');
    const returned=await state();
    assert.equal(returned.active,false);assert.equal(returned.live.rigs.length,2);
    assert.ok(returned.live.rigs.every(r=>r.bones===104));
    assert.deepEqual(JSON.parse(returned.world.root).characterLibrary,priorLibrary);
    assert.deepEqual((await page.evaluate(()=>__LifeSimMOBR4QA.status())).residents,['alex','mira',...seed.ids]);
    assert.equal((await saveBytes())[seed.key],saved[seed.key]);
    if(!await page.locator('#cas-create-dialog[open]').count()){await tap('view-toggle');await tap('menu-cas-create-btn');await page.locator('#cas-create-dialog[open]').waitFor();}
    await tap('cas-studio-qa-open');await ready();await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
    row.history={...event,reopened:true};console.log('STUDIO_F4C2_HISTORY_PASS',engine,JSON.stringify(row.history));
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
