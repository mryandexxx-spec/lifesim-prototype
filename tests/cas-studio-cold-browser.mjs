/** F4A actual first studio entry without active CAS. Hold real metadata,
 * cancel, reopen against the same initialization flight, then admit. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
const seed=JSON.parse(readFileSync('studio-cold-seed.json','utf8')),engine=process.argv[2];
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
const dir='artifacts/cas-studio-host';mkdirSync(dir,{recursive:true});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
const page=await ctx.newPage(),errors=[],http=[],report={engine};
page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)http.push(r.url())});
page.on('dialog',d=>void d.accept());
await ctx.addInitScript(s=>{if(!localStorage.getItem(s.key))localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done')},seed);
const tap=id=>page.locator('#'+id).tap(),status=()=>page.evaluate(()=>__LifeSimMOBR4QA.status()),state=()=>page.evaluate(()=>__CASStudioQA.state());
const saved=()=>page.evaluate(key=>Object.fromEntries(Object.keys(localStorage).filter(k=>k===key||k.startsWith(key+'.')).sort().map(k=>[k,localStorage.getItem(k)])),seed.key);
const profile=()=>page.evaluate(()=>JSON.parse(__CASStudioQA.state().world.root).characterLibrary);
const ready=()=>page.waitForFunction(()=>{const s=__CASStudioQA.state(),p=s.preview;return s.lease?.phase==='ready'&&p?.ready&&p.lastRender?.recipeKey&&p.rows.length===1&&!p.error},{},{timeout:120000});
const registry=async()=>{await tap('view-toggle');await tap('menu-cas-create-btn');await page.locator('#cas-create-dialog[open]').waitFor()};
const shot=label=>page.screenshot({path:dir+'/'+engine+'-F4A-'+label+'.png'});
const pending=()=>page.waitForFunction(()=>document.querySelector('#cas-create-dialog .cas-error')?.textContent.includes('Подготавливаем 3D-студию'));
let release,observed;const hold=new Promise(r=>release=r),seen=new Promise(r=>observed=r);let requests=0;
try{
 await page.route('**/a5-preview/editor-profiles-mob2.json',async route=>{requests++;observed();await hold;await route.continue()});
 await page.goto('http://127.0.0.1:8765/?mob=qa&furniture=qa&cas-studio=qa',{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await page.waitForFunction(()=>__LifeSimMOBR4QA.status().ready,{},{timeout:60000});
 assert.deepEqual((await status()).residents,['alex','mira']);
 assert.equal((await state()).runtimeReady,false);assert.equal(requests,0);
 if(!(await state()).world.paused)await tap('pause-btn');
 await registry();const libBefore=await profile(),initial=await saved();
 const priorProfiles=libBefore?.profilesById??{};assert.deepEqual(Object.keys(priorProfiles),[],'cold seed has no created profiles');
 await tap('cas-new');
 let timer;try{await Promise.race([seen,new Promise((_,no)=>timer=setTimeout(()=>no(Error('cold runtime metadata request not reached')),20000))])}finally{clearTimeout(timer)}
 await pending();assert.equal((await state()).active,false);assert.equal(requests,1);
 assert.equal(await page.locator('#cas-create-dialog .cas-stage').evaluate(n=>n.inert),true);
 await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();
 await page.locator('#cas-create-dialog').waitFor({state:'hidden'});
 assert.equal((await state()).active,false);assert.deepEqual(await profile(),libBefore);assert.deepEqual(await saved(),initial);
 await registry();const before=await saved(),worldBefore=(await state()).world.root;
 await tap('cas-new');await pending();assert.equal(requests,1);
 release();await ready();
 assert.equal(requests,1,'one metadata initialization flight');assert.equal((await state()).live.rigs.length,0);
 assert.deepEqual(await profile(),libBefore);assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,worldBefore);
 await page.locator('#studio-first-name').fill('Первый CAS');await page.locator('#studio-last-name').fill('F4A');
 await tap('studio-creator-next');await tap('studio-creator-next');await tap('studio-creator-next');
 await page.locator('[data-trait="temperament.calm"]').tap();
 await page.locator('[data-trait="habits.neat"]').tap();
 await page.locator('#studio-aspiration').selectOption('career');
 await tap('studio-creator-next');const verified=(await state()).preview.appearance;await shot('review');
 await tap('studio-creator-next');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
 const after=await profile();assert.ok(after?.profilesById,'canonical writer allocated the first library');const ids=Object.keys(after.profilesById).filter(id=>!Object.hasOwn(priorProfiles,id));assert.equal(ids.length,1);const id=ids[0];
 assert.deepEqual(after.profilesById[id].appearance,verified);
 assert.deepEqual((await status()).residents,['alex','mira']);assert.equal((await status()).directory.find(x=>x.id===id)?.status,'unassigned');
 assert.equal((await saved())[seed.key],before[seed.key]);
 await page.locator('#cas-registry-search').fill('Первый CAS');
 await page.locator('[data-profile="'+id+'"] img.cas-portrait').waitFor({state:'visible',timeout:15000});
 await tap('cas-profile-'+id);assert.equal(await page.locator('#cas-admit-'+id).isEnabled(),true);
 const navigation=page.waitForEvent('framenavigated',{predicate:f=>f===page.mainFrame(),timeout:120000});
 await tap('cas-admit-'+id);await navigation;
 await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 const checkAdmission=async()=>{
  assert.deepEqual((await status()).residents,['alex','mira',id]);
  const root=JSON.parse((await state()).world.root),owner=root.people?.[id];
  assert.ok(owner?.visual?.kind==='cas','active native owner owns appearance');
  assert.deepEqual(owner.visual.appearance,verified);
  assert.deepEqual(owner.identity,after.profilesById[id].identity);
  assert.equal(Object.hasOwn(root.characterLibrary?.profilesById??{},id),false,'no duplicate dormant profile');
  assert.equal((await status()).directory.find(x=>x.id===id)?.status,'resident');
 };
 const admitted=()=>page.waitForFunction(id=>{const s=window.__LifeSimMOBR4QA?.status(),q=window.__A5World?.stats().find(r=>r.id===id);return s?.ready&&s.residents.includes(id)&&q?.visible&&q.bones===104&&!q.fallback&&!q.studioReactions},id,{timeout:120000});
 await admitted();await checkAdmission();
 assert.equal((await state()).active,false);await shot('admitted');
 await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await admitted();await checkAdmission();
 assert.deepEqual(errors,[]);assert.deepEqual(http,[]);Object.assign(report,{pass:true,id,verified,firstFlight:true,cancel:true,dormant:true,admission:true,reload:true});
 console.log('STUDIO_F4A_COLD_PASS',engine,JSON.stringify(report));
}catch(e){report.error=String(e.stack||e);report.errors=errors;report.http=http;console.error('STUDIO_F4A_COLD_FAILURE',report.error);try{report.state=await state();await shot('failure')}catch{};throw e}
finally{release();writeFileSync(dir+'/report-F4A-'+engine+'.json',JSON.stringify(report,null,2));await ctx.close();await browser.close()}
