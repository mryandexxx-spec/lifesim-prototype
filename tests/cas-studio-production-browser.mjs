/** Ordinary entry on the production URL; no diagnostic globals or query flags. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
const {readStoredPair}=await createNativeStorageReader();
const seed=JSON.parse(readFileSync('studio-cold-seed.json','utf8')),engine=process.argv[2];
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
const url='http://127.0.0.1:8765/',key=seed.key,bound=key+'.population-v1',raw=JSON.stringify({...JSON.parse(seed.raw),paused:true});
const dir='artifacts/cas-studio-host';mkdirSync(dir,{recursive:true});
const results=[],maleWardrobe=process.argv.includes('--male-wardrobe'),modes=maleWardrobe?['activation']:['activation','legacy-quota'];
try{
 for(const mode of modes){
  const ctx=await browser.newContext({viewport:mode==='activation'?{width:390,height:844}:{width:320,height:568},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const errors=[],http=[],engineRequests=[],page=await ctx.newPage();
  const engineURL='./vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';
  const expectedEngine=new URL(engineURL,url).href;
  page.on('request',r=>{if(new URL(r.url()).pathname.endsWith('/vendor/playcanvas.mjs'))engineRequests.push(r.url())});
  page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)http.push(r.url())});
  page.on('dialog',d=>void d.accept());
  await page.route('**/src/cas-studio-native-scope.mjs*',async route=>{
   const response=await route.fetch(),source=await response.text();
   const anchor='for(const handle of rows.keys())remove(handle);';
   assert.equal(source.split(anchor).length,2);
   await route.fulfill({response,body:source.replace(anchor,"if(window.__ordinaryCleanupFault){window.__ordinaryCleanupThrows++;throw Error('QA native cleanup rejection')}"+anchor)});
  });
  await ctx.addInitScript(({key,bound,raw,tour,mode})=>{
   performance.setResourceTimingBufferSize(2048);
   if(!localStorage.getItem(key))localStorage.setItem(key,raw);
   localStorage.setItem(tour,'done');
   window.__ordinaryQuotaAttempts=0;window.__ordinaryV1Quota=false;window.__ordinaryV1AfterWrite=false;window.__ordinaryV1Writes=0;window.__ordinaryV1Attempts=0;window.__ordinaryCleanupFault=false;window.__ordinaryCleanupThrows=0;
   const set=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){
    if(mode==='legacy-quota'&&k===bound&&this===localStorage){window.__ordinaryQuotaAttempts++;throw new DOMException('QA activation quota','QuotaExceededError');}
    if(k===key&&this===localStorage){
     window.__ordinaryV1Attempts++;
     if(window.__ordinaryV1Quota)throw new DOMException('QA V1 quota','QuotaExceededError');
     const result=set.call(this,k,v);window.__ordinaryV1Writes++;
     if(window.__ordinaryV1AfterWrite)throw Error('QA V1 post-write exception');
     return result;
    }
    return set.call(this,k,v);
   };
  },{key,bound,raw,tour:seed.tour,mode});
  const tap=id=>page.locator('#'+id).tap();
  let boots=0;
  const boot=async()=>{
   await page.waitForFunction(()=>document.getElementById('loading')?.hidden===true,null,{timeout:120000});
   const receipt=await page.evaluate(async()=>{
    const bare=await import('playcanvas'),direct=await import('./vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b');
    const map=JSON.parse(document.querySelector('script[type="importmap"]').textContent);
    return {sameModule:bare===direct,app:!!bare.Application.getApplication(),alias:new URL(map.imports.playcanvas,document.baseURI).href,urls:performance.getEntriesByType('resource').map(e=>e.name).filter(u=>new URL(u).pathname.endsWith('/vendor/playcanvas.mjs'))};
   });
   assert.equal(receipt.sameModule,true);assert.equal(receipt.app,true);
   assert.equal(receipt.alias,expectedEngine);
   // WebKit can omit ResourceTiming entries on a warm reload. Require a
   // positive request/timing witness on the cold boot, reject every observed
   // unexpected engine URL throughout this context, and retain exact live
   // module identity + application ownership on every boot.
   const observed=[...engineRequests,...receipt.urls];
   assert.ok(observed.length>0&&observed.every(u=>u===expectedEngine),JSON.stringify({receipt,engineRequests}));
   console.log('STUDIO_PRODUCTION_ENGINE_BOOT_PASS',engine,JSON.stringify({mode,boot:++boots,alias:receipt.alias,sameModule:receipt.sameModule,app:receipt.app,timingEntries:receipt.urls.length,requestWitnesses:engineRequests.length}));
  };
  const bytes=()=>page.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
  const read=async()=>{
   const observed=readStoredPair(...await bytes());
   assert.equal(observed.format,mode==='legacy-quota'?'v1':'city');
   return observed.root;
  };
  const globals=()=>page.evaluate(()=>({studio:typeof window.__CASStudioQA,mob:typeof window.__LifeSimMOBR4QA,world:typeof window.__A5World,read:typeof window.__LifeSimWorldReadQA,search:location.search}));
  const noDiagnostics=async()=>assert.deepEqual(await globals(),{studio:'undefined',mob:'undefined',world:'undefined',read:'undefined',search:''});
  const menu=async()=>{if(!await page.locator('#menu-cas-create-btn').isVisible())await tap('view-toggle');};
  const registry=async()=>{await menu();await tap('menu-cas-create-btn');await page.locator('#cas-create-dialog[open]').waitFor({timeout:30000});assert.equal(await page.locator('#cas-studio-qa-open').count(),0);};
  const ready=async()=>{await page.locator('#cas-studio-native[open]').waitFor({timeout:120000});await page.waitForFunction(()=>{const n=document.getElementById('studio-creator-next'),s=document.querySelector('#cas-studio-native .studio-status');return n&&s?.textContent==='Модель готова'&&!document.getElementById('studio-first-name')?.disabled},{},{timeout:120000});};
  const layout=async()=>{const v=await page.evaluate(()=>{const d=document.getElementById('cas-studio-native'),s=document.getElementById('studio-native-stage'),c=document.getElementById('game-canvas'),n=document.getElementById('studio-creator-next'),b=document.getElementById('studio-native-close'),r=e=>e.getBoundingClientRect().toJSON();return {dialog:r(d),stage:r(s),canvas:r(c),next:r(n),close:r(b),w:innerWidth,h:innerHeight}});assert.ok(v.stage.width>80&&v.stage.height>80,JSON.stringify(v));for(const r of [v.dialog,v.next,v.close])assert.ok(r.left>=-1&&r.top>=-1&&r.right<=v.w+1&&r.bottom<=v.h+1,JSON.stringify(v));assert.ok(v.next.height>=44&&v.close.height>=44);return {width:v.w,height:v.h,stage:[v.stage.width,v.stage.height]};};
  const findCreated=async id=>{
   const search=page.locator('#cas-registry-search');
   if(mode==='activation'){await search.fill('Обычная студия');}
   else assert.equal(await search.count(),0,'legacy fallback has no population search');
   const row=page.locator('[data-profile="'+id+'"]');
   await row.waitFor({state:'visible',timeout:20000});
   assert.match(await row.innerText(),/Обычная студия/);
   await row.locator('img.cas-portrait').waitFor({state:'visible',timeout:20000});
   await row.locator('img.cas-portrait').evaluate(img=>img.decode());
   assert.ok(await row.locator('img.cas-portrait').evaluate(img=>img.complete&&img.naturalWidth===96&&img.naturalHeight===96&&img.src.startsWith('data:image/jpeg;base64,')));
  };
  const recoveryHitTargets=async()=>{
   const result=await page.evaluate(()=>{
    const ids=['studio-native-recover','studio-native-reload'];
    const rows=ids.map(id=>{const n=document.getElementById(id),r=n.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);return {id,disabled:n.disabled,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,hit:hit?.closest('button')?.id??null}});
    return {rows,w:innerWidth,h:innerHeight};
   });
   for(const r of result.rows){
    assert.ok(r.width>=44&&r.height>=44&&r.left>=0&&r.right<=result.w+1&&r.top>=0&&r.bottom<=result.h+1,JSON.stringify(result));
    assert.equal(r.hit,r.id,JSON.stringify(result));
   }
   assert.ok(result.rows[0].bottom<=result.rows[1].top||result.rows[1].bottom<=result.rows[0].top,JSON.stringify(result));
   return result;
  };
  const shot=label=>page.screenshot({path:dir+'/'+engine+'-production-'+mode+(maleWardrobe?'-male-wardrobe':'')+'-'+label+'.png'});
  try{
   await page.goto(url,{waitUntil:'domcontentloaded'});await boot();await noDiagnostics();
   if(mode==='activation'){
    // The automatic ready-gated cutover has already reloaded before the
    // loading screen disappears. Opening Characters must use that session.
    assert.equal(readStoredPair(...await bytes()).format,'city');
    assert.equal((await bytes())[0],raw,'automatic cutover preserves exact V1 bytes');
    await noDiagnostics();
   }
   await registry();
   if(mode==='legacy-quota'){assert.ok(await page.evaluate(()=>__ordinaryQuotaAttempts>0));assert.equal((await bytes())[1],null);}
   const before=await read(),idsBefore=mode==='activation'?residentIdsForSimulation(before):['alex','mira'];
   const sourceBefore=(await bytes())[0],prior=before.characterLibrary?.profilesById??{};
   await tap('cas-new');await ready();await noDiagnostics();
   const portrait=await layout();await page.locator('#studio-first-name').fill('Обычная студия');
   if(mode==='legacy-quota'||maleWardrobe){await page.locator('#studio-sex').selectOption('male');await ready();}
   await tap('studio-creator-next');assert.equal(await page.locator('#studio-native-stage button').count(),0);await tap('studio-category-face');
   await page.setViewportSize({width:844,height:390});await page.waitForTimeout(600);const landscape=await layout();await shot('landscape');
   await page.setViewportSize(mode==='activation'?{width:390,height:844}:{width:320,height:568});await page.waitForTimeout(600);await layout();
   await tap('studio-category-face');
   const faceValues=[-.8,.45,.75];
   for(const [i,v] of faceValues.entries()){
    const slider=page.locator('#studio-field-axis'+(i+3));
    await slider.evaluate((n,value)=>{n.value=String(value);n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}))},v);
    await page.waitForFunction(({i,v})=>{const n=document.getElementById('studio-field-axis'+(i+3)),next=document.getElementById('studio-creator-next'),status=document.querySelector('#cas-studio-native .studio-status');return n&&Number(n.value)===v&&next&&!next.disabled&&status?.textContent==='Модель готова'},{i,v},{timeout:120000});
   }
   await shot('custom-face');
   await tap('studio-creator-next');assert.equal(await page.locator('#studio-chapter-4').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('[id^="studio-tile-outfit-"]').count(),2);assert.equal(await page.locator('#studio-native-stage button').count(),0);
   const shoes=mode==='activation'&&!maleWardrobe?['ballet','mary_jane']:['sneakers','sneakers'];
   for(const shoe of [...shoes,'none',shoes[1]]){await page.locator('#studio-field-footwear').selectOption(shoe);await ready();assert.equal(await page.locator('#studio-field-footwear').inputValue(),shoe);}
   const outfits=mode==='activation'&&!maleWardrobe?['female_casualsuit02','female_sportsuit01']:['male_worksuit01','male_casualsuit02'];
   for(const outfit of outfits){await tap('studio-tile-outfit-'+outfit);await ready();assert.equal(await page.locator('#studio-field-footwear').inputValue(),shoes[1]);}
   await shot('independent-footwear');
   if(mode==='activation'&&!maleWardrobe){
    for(const [field,value,label] of [['lower','female_casualsuit02','sport-casual'],['upper','female_casualsuit02','same-casual'],['upper','female_sportsuit01','sport-casual-again'],['lower','female_sportsuit01','same-sport'],['lower','female_casualsuit02','final-mixed']]){
     await page.locator('#studio-field-'+field).selectOption(value);await ready();assert.equal(await page.locator('#studio-field-'+field).inputValue(),value);assert.equal(await page.locator('#studio-field-footwear').inputValue(),shoes[1]);await shot(label);
    }
   }else{await page.locator('#studio-field-upper').selectOption(maleWardrobe?'male_elegantsuit01':'male_casualsuit02');await ready();assert.equal(await page.locator('#studio-field-lower').inputValue(),'male_casualsuit02');if(maleWardrobe){assert.equal(await page.locator('#studio-field-upper').inputValue(),'male_elegantsuit01');assert.equal(await page.locator('#studio-field-footwear').inputValue(),'sneakers');await shot('male-mixed');}}
   await tap('studio-creator-next');
   await page.locator('[data-trait="temperament.calm"]').tap();await page.locator('[data-trait="habits.neat"]').tap();
   await page.locator('#studio-aspiration').selectOption('career');await tap('studio-creator-next');await shot('review');
   await tap('studio-creator-next');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
   await page.locator('#cas-create-dialog[open]').waitFor();await noDiagnostics();
   const after=await read(),added=Object.keys(after.characterLibrary?.profilesById??{}).filter(id=>!Object.hasOwn(prior,id));
   assert.equal(added.length,1);const id=added[0],created=after.characterLibrary.profilesById[id];
   assert.equal(created.identity.firstName,'Обычная студия');assert.deepEqual(created.appearance.slots.footwear,{model:shoes[1],color:'original'});assert.deepEqual(created.appearance.base.face,{version:1,axes:faceValues});assert.deepEqual(created.appearance.slots.upper,{model:maleWardrobe?'male_elegantsuit01':mode==='activation'?'female_sportsuit01':'male_casualsuit02',color:'original'});assert.deepEqual(created.appearance.slots.lower,{model:mode==='activation'&&!maleWardrobe?'female_casualsuit02':'male_casualsuit02',color:'original'});
   if(mode==='activation'){assert.deepEqual(residentIdsForSimulation(after),idsBefore);assert.equal((await bytes())[0],sourceBefore);}else assert.equal((await bytes())[1],null);
   await findCreated(id);
   await shot('registry');
   await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();await page.locator('#cas-create-dialog').waitFor({state:'hidden'});
   assert.equal(await page.locator('#cas-studio-native').count(),0);
   await page.reload({waitUntil:'domcontentloaded'});await boot();await noDiagnostics();
   assert.deepEqual((await read()).characterLibrary.profilesById[id],created);
   await registry();await findCreated(id);
   if(mode==='activation'){
    await tap('cas-profile-'+id);await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:120000}),tap('cas-admit-'+id)]);await boot();
    const admitted=await read();assert.deepEqual(residentIdsForSimulation(admitted),[...idsBefore,id]);assert.equal(Object.hasOwn(admitted.characterLibrary?.profilesById??{},id),false);
    assert.deepEqual(admitted.people[id].visual.appearance,created.appearance);await noDiagnostics();
    // Read actual visible GPU morph weights, not a recipe echo or QA endpoint.
    const expected={jaw_neg:.8,jaw_pos:0,cheeks_neg:0,cheeks_pos:.45,nose_neg:0,nose_pos:.75,eyes_neg:.65};
    const rendered=async()=>{
     const handle=await page.waitForFunction(async expected=>{
      const pc=await import('playcanvas'),app=pc.Application.getApplication();
      const draws=app.root.findComponents('render').flatMap(c=>c.meshInstances??[]).filter(m=>m.visible&&m.node?.enabled!==false&&m.morphInstance);
      const matching=draws.filter(m=>{const t=m.morphInstance.morph.targets;return Object.entries(expected).every(([name,v])=>{const i=t.findIndex(x=>x.name===name);return i>=0&&Math.abs(m.morphInstance.getWeight(i)-v)<1e-5})});
      return matching.some(m=>m.material.name==='skin')?matching.map(m=>m.material.name):false;
     },expected,{timeout:120000});
     const materials=await handle.jsonValue();await handle.dispose();
     assert.ok(materials.includes('skin'));assert.ok(materials.some(m=>/brow/i.test(m)));assert.ok(materials.some(m=>/lash/i.test(m)));return materials;
    };
    const footwearDraws=async()=>{
     const h=await page.waitForFunction(async()=>{const pc=await import('playcanvas'),app=pc.Application.getApplication();const shoe=app.root.findComponents('render').filter(c=>c.entity.name==='Ready_footwear'&&c.entity.enabledInHierarchy).flatMap(c=>c.meshInstances??[]);return shoe.length===1&&shoe.every(m=>m.visible&&m.skinInstance.bones.length===104&&m.morphInstance.morph.targets.length===26)?shoe.map(m=>m.material.name):false},{},{timeout:120000});const r=await h.jsonValue();await h.dispose();return r;
    };
    // Identify the exact admitted resident by its nondefault face weights,
    // then require both actual visible garment meshes on that very skeleton.
    // Runtime scene entities can be reparented/renamed; don't rely on GLB node names.
    const mixDraws=async()=>{
     const deadline=Date.now()+120000;let witness=null;
     do{
      witness=await page.evaluate(async expected=>{
       const pc=await import('playcanvas'),app=pc.Application.getApplication();
       const draws=app.root.findComponents('render').flatMap(c=>(c.meshInstances??[]).map(m=>({m,entity:c.entity}))).filter(({m})=>m.visible&&m.node?.enabled!==false&&m.morphInstance);
       const matches=draws.filter(({m})=>m.material.name==='skin'&&Object.entries(expected).every(([name,v])=>{
        const i=m.morphInstance.morph.targets.findIndex(t=>t.name===name);return i>=0&&Math.abs(m.morphInstance.getWeight(i)-v)<1e-5;
       }));
       const bones=matches[0]?.m.skinInstance?.bones;
       const details=({m,entity})=>({entity:entity.name,node:m.node?.name??null,material:m.material.name,count:m.mesh.primitive[0]?.count??0,bones:m.skinInstance?.bones?.length??0,targets:m.morphInstance.morph.targets.length,grid:m.morphInstance.morph.targets.map(t=>t.name).filter(n=>/^grid_[012]{3}$/.test(n)).length});
       const same=bones?.length===104?draws.filter(({m})=>m.skinInstance?.bones?.length===104&&m.skinInstance.bones.every((b,i)=>b===bones[i])):[];
       return {skinMatches:matches.length,actor:same.map(details),all:draws.map(details)};
      },expected);
      const top=witness.actor.find(m=>m.count===(maleWardrobe?12330:1724)*3&&m.targets===26&&m.grid===26),bottom=witness.actor.find(m=>m.count===(maleWardrobe?1712:2964)*3&&m.targets===26&&m.grid===26);
      if(witness.skinMatches===1&&top&&bottom){
       const stable=({material,count,bones,targets,grid})=>({material,count,bones,targets,grid});
       return [stable(top),stable(bottom)];
      }
      await page.waitForTimeout(250);
     }while(Date.now()<deadline);
     assert.fail('missing positive mixed geometry witness on admitted resident: '+JSON.stringify(witness));
    };
    const mixFirst=await mixDraws();assert.equal(mixFirst.length,2);const first=await rendered(),shoeFirst=await footwearDraws();await shot('admitted');
    await page.reload({waitUntil:'domcontentloaded'});await boot();await noDiagnostics();
    assert.deepEqual((await read()).people[id].visual.appearance,created.appearance);
    const reloaded=await rendered(),shoeReloaded=await footwearDraws();assert.deepEqual(shoeReloaded,shoeFirst);assert.deepEqual(await mixDraws(),mixFirst);console.log('STUDIO_WARDROBE_WORLD_PASS',engine,JSON.stringify({id,upper:created.appearance.slots.upper,lower:created.appearance.slots.lower,draws:mixFirst}));await shot('admitted-reload');
    console.log('STUDIO_FACE_WORLD_PASS',engine,JSON.stringify({id,faceValues,first,reloaded}));
   }
   if(mode==='legacy-quota'){
    const draftToReview=async name=>{
     await tap('cas-new');await ready();await page.locator('#studio-first-name').fill(name);
     await tap('studio-creator-next');await tap('studio-creator-next');await tap('studio-creator-next');
     await page.locator('[data-trait="temperament.calm"]').tap();await page.locator('[data-trait="habits.neat"]').tap();
     await page.locator('#studio-aspiration').selectOption('career');await tap('studio-creator-next');
    };
    const count=()=>page.evaluate(()=>({writes:__ordinaryV1Writes,attempts:__ordinaryV1Attempts}));
    await draftToReview('Отказ записи');
    const beforeQuota=await bytes(),quotaCount=await count();
    await page.evaluate(()=>{window.__ordinaryV1Quota=true});
    await tap('studio-creator-next');
    await page.waitForFunction(()=>document.getElementById('studio-creator-hint')?.textContent.includes('Не удалось сохранить'),{},{timeout:30000});
    assert.equal((await count()).writes,quotaCount.writes);assert.ok((await count()).attempts>quotaCount.attempts);
    assert.deepEqual(await bytes(),beforeQuota);assert.equal(await page.locator('#studio-creator-next').isDisabled(),false);
    await page.evaluate(()=>{window.__ordinaryCleanupFault=true});
    await tap('studio-native-close');
    await page.waitForFunction(()=>document.getElementById('studio-native-close')?.disabled&&window.__ordinaryCleanupThrows===1,{},{timeout:20000});
    assert.equal(await page.locator('#studio-native-recover').isVisible(),true);
    const recoveryBefore=await recoveryHitTargets();await shot('terminal-recovery');
    await tap('studio-native-recover');
    await page.waitForFunction(()=>document.getElementById('studio-native-recover')?.disabled,{},{timeout:10000});
    const recoveryAfter=await recoveryHitTargets();await shot('recovery-save-rejected');
    console.log('STUDIO_RECOVERY_HIT_TARGETS_PASS',engine,JSON.stringify({before:recoveryBefore,after:recoveryAfter}));
    assert.equal((await count()).writes,quotaCount.writes);assert.deepEqual(await bytes(),beforeQuota);
    await page.evaluate(()=>window.addEventListener('pagehide',()=>sessionStorage.setItem('v1-quota-exit-writes',String(__ordinaryV1Writes)),{once:true}));
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),tap('studio-native-reload')]);await boot();await noDiagnostics();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('v1-quota-exit-writes')),String(quotaCount.writes));
    assert.deepEqual((await read()).characterLibrary.profilesById[id],created);
    await registry();await draftToReview('Неясная запись V1');
    const priorUnknown=await read(),unknownCount=await count();
    await page.evaluate(()=>{window.__ordinaryV1AfterWrite=true});
    await tap('studio-creator-next');
    await page.waitForFunction(()=>document.getElementById('studio-creator-hint')?.textContent.includes('Результат сохранения не подтверждён'),{},{timeout:30000});
    const uncertain=await bytes(),unknownRoot=await read();
    const addedUnknown=Object.keys(unknownRoot.characterLibrary.profilesById).filter(x=>!Object.hasOwn(priorUnknown.characterLibrary.profilesById,x));
    assert.equal(addedUnknown.length,1);const unknownId=addedUnknown[0];assert.equal(unknownRoot.characterLibrary.profilesById[unknownId].identity.firstName,'Неясная запись V1');
    assert.equal((await count()).writes,unknownCount.writes+1);assert.equal(await page.locator('#studio-creator-next').isDisabled(),true);
    assert.equal(await page.locator('[data-profile="'+unknownId+'"]').count(),0,'unconfirmed profile not published in current library');
    await page.evaluate(()=>window.addEventListener('pagehide',()=>sessionStorage.setItem('v1-unknown-exit-writes',String(__ordinaryV1Writes)),{once:true}));
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),tap('studio-native-reload')]);await boot();await noDiagnostics();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('v1-unknown-exit-writes')),String(unknownCount.writes+1));
    assert.deepEqual((await read()).characterLibrary.profilesById,unknownRoot.characterLibrary.profilesById);
    await registry();
    const row=page.locator('[data-profile="'+unknownId+'"]');await row.waitFor({state:'visible'});
    assert.equal(await row.locator('img.cas-portrait').isVisible(),false,'no portrait for unconfirmed write');
    assert.equal((await bytes())[1],null);
    console.log('STUDIO_R2_01_02_LEGACY_FAULT_PASS',engine,JSON.stringify({quotaRejected:true,terminalCleanup:true,recoverySaveFailed:true,noExtraWrites:true,uncertainRecovered:1,noUnconfirmedPortrait:true}));
   }
   assert.ok(engineRequests.every(u=>u===expectedEngine),JSON.stringify(engineRequests));
   assert.deepEqual(errors,[]);assert.deepEqual(http,[]);const result={mode,id,portrait,landscape,created:true,reload:true,admitted:mode==='activation',noDiagnostics:true};results.push(result);console.log('STUDIO_PRODUCTION_ENTRY_PASS',engine,JSON.stringify(result));
  }catch(e){try{await shot('failure')}catch{};console.error('STUDIO_PRODUCTION_ENTRY_FAILURE',engine,mode,String(e.stack||e));throw e}finally{await ctx.close();}
 }
}finally{await browser.close();writeFileSync(dir+'/report-production-'+engine+(maleWardrobe?'-male-wardrobe':'')+'.json',JSON.stringify(results,null,2));}
assert.equal(results.length,modes.length);
