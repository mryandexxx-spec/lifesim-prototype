/** Ordinary entry on the production URL; no diagnostic globals or query flags. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
const seed=JSON.parse(readFileSync('studio-cold-seed.json','utf8')),engine=process.argv[2];
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
const url='http://127.0.0.1:8765/',key=seed.key,bound=key+'.population-v1',raw=JSON.stringify({...JSON.parse(seed.raw),paused:true});
const dir='artifacts/cas-studio-host';mkdirSync(dir,{recursive:true});
const results=[];
try{
 for(const mode of ['activation','legacy-quota']){
  const ctx=await browser.newContext({viewport:mode==='activation'?{width:390,height:844}:{width:320,height:568},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const errors=[],http=[],page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)http.push(r.url())});
  page.on('dialog',d=>void d.accept());
  await ctx.addInitScript(({key,bound,raw,tour,mode})=>{
   if(!localStorage.getItem(key))localStorage.setItem(key,raw);
   localStorage.setItem(tour,'done');
   window.__ordinaryQuotaAttempts=0;
   const set=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){
    if(mode==='legacy-quota'&&k===bound&&this===localStorage){window.__ordinaryQuotaAttempts++;throw new DOMException('QA activation quota','QuotaExceededError');}
    return set.call(this,k,v);
   };
  },{key,bound,raw,tour:seed.tour,mode});
  const tap=id=>page.locator('#'+id).tap();
  const boot=()=>page.locator('#loading').waitFor({state:'hidden',timeout:120000});
  const bytes=()=>page.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
  const read=async()=>{const [source,outer]=await bytes();if(outer===null)return JSON.parse(source);
   const storage={getItem:k=>k===key?source:k===bound?outer:null,setItem(){throw Error('read only')}};
   const s=openIndependentStorageSession(storage,key,bound,{allowPortableBackup:true});assert.equal(s.status,'ready',s.reason);return s.root;};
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
  const shot=label=>page.screenshot({path:dir+'/'+engine+'-production-'+mode+'-'+label+'.png'});
  try{
   await page.goto(url,{waitUntil:'domcontentloaded'});await boot();await noDiagnostics();
   if(mode==='activation'){
    await menu();await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),tap('menu-cas-create-btn')]);await boot();assert.ok((await bytes())[1]);await noDiagnostics();
   }
   await registry();
   if(mode==='legacy-quota'){assert.ok(await page.evaluate(()=>__ordinaryQuotaAttempts>0));assert.equal((await bytes())[1],null);}
   const before=await read(),idsBefore=mode==='activation'?residentIdsForSimulation(before):['alex','mira'];
   const sourceBefore=(await bytes())[0],prior=before.characterLibrary?.profilesById??{};
   await tap('cas-new');await ready();await noDiagnostics();
   const portrait=await layout();await page.locator('#studio-first-name').fill('Обычная студия');
   await tap('studio-creator-next');await tap('studio-creator-backview');await tap('studio-creator-face');
   await page.setViewportSize({width:844,height:390});await page.waitForTimeout(600);const landscape=await layout();await shot('landscape');
   await page.setViewportSize(mode==='activation'?{width:390,height:844}:{width:320,height:568});await page.waitForTimeout(600);await layout();
   await tap('studio-creator-front');await tap('studio-creator-next');
   await page.locator('[data-trait="temperament.calm"]').tap();await page.locator('[data-trait="habits.neat"]').tap();
   await page.locator('#studio-aspiration').selectOption('career');await tap('studio-creator-next');await shot('review');
   await tap('studio-creator-next');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
   await page.locator('#cas-create-dialog[open]').waitFor();await noDiagnostics();
   const after=await read(),added=Object.keys(after.characterLibrary?.profilesById??{}).filter(id=>!Object.hasOwn(prior,id));
   assert.equal(added.length,1);const id=added[0],created=after.characterLibrary.profilesById[id];
   assert.equal(created.identity.firstName,'Обычная студия');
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
    assert.deepEqual(admitted.people[id].visual.appearance,created.appearance);await noDiagnostics();await shot('admitted');
   }
   assert.deepEqual(errors,[]);assert.deepEqual(http,[]);const result={mode,id,portrait,landscape,created:true,reload:true,admitted:mode==='activation',noDiagnostics:true};results.push(result);console.log('STUDIO_PRODUCTION_ENTRY_PASS',engine,JSON.stringify(result));
  }catch(e){try{await shot('failure')}catch{};console.error('STUDIO_PRODUCTION_ENTRY_FAILURE',engine,mode,String(e.stack||e));throw e}finally{await ctx.close();}
 }
}finally{await browser.close();writeFileSync(dir+'/report-production-'+engine+'.json',JSON.stringify(results,null,2));}
assert.equal(results.length,2);
