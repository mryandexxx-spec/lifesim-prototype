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
await ctx.addInitScript(s=>{
 if(!localStorage.getItem(s.key))localStorage.setItem(s.key,s.raw);
 localStorage.setItem(s.tour,'done');
 const set=Storage.prototype.setItem;
 window.__studioQuota=false;window.__studioWrites=0;window.__studioAttempts=0;
 Storage.prototype.setItem=function(key,value){
  if(key===s.key+'.mob-r4-qa'&&this===localStorage){
   if(window.__studioQuota){window.__studioAttempts++;throw new DOMException('QA quota rejection','QuotaExceededError')}
   const result=set.call(this,key,value);window.__studioWrites++;return result;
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
 await tap('cas-new');await ready();await page.locator('#studio-first-name').fill('Отмена F3');await tap('studio-creator-next');await tiles('female','outfit','female_sportsuit01');await tap('studio-category-hair');await tiles('female','hair-model','ponytail01');await shot('cancel');
 await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
 assert.deepEqual(await saved(),before);assert.equal((await state()).world.root,rootBefore);assert.equal(await page.locator('#cas-registry-search').inputValue(),'Студия F3');
 await tap('cas-new');await ready();
 await page.locator('#studio-first-name').fill('Студия F3');await page.locator('#studio-last-name').fill('Тест');
 await select('studio-sex','male');
 await page.waitForFunction(()=>__CASStudioQA.state().preview.appearance?.base.sex==='male'&&__CASStudioQA.state().preview.ready&&document.getElementById('studio-creator-next')?.disabled===false,{},{timeout:120000});
 await tap('studio-creator-next');await tiles('male','outfit','male_casualsuit02');await tap('studio-tile-outfit-male_worksuit01');
 await page.waitForFunction(()=>{const p=__CASStudioQA.state().preview;return p.ready&&p.appearance.base.outfitId==='male_worksuit01'&&document.getElementById('studio-creator-next')?.disabled===false},{},{timeout:120000});
 await tiles('male','outfit','male_worksuit01');await tap('studio-category-hair');await tiles('male','hair-model','short02');await tap('studio-tile-hair-model-afro01');
 await page.waitForFunction(()=>{const p=__CASStudioQA.state().preview;return p.ready&&p.appearance.slots.hair.model==='afro01'&&document.getElementById('studio-creator-next')?.disabled===false},{},{timeout:120000});
 await tiles('male','hair-model','afro01');await shot('appearance');
 await tap('studio-creator-next');
 // Exact existing trait IDs and conflict rules; no fabricated profile.
 await page.locator('[data-trait="temperament.calm"]').tap();
 assert.equal(await page.locator('[data-trait="temperament.hotheaded"]').isDisabled(),true);
 await page.locator('[data-trait="habits.neat"]').tap();
 await select('studio-aspiration','career');await select('studio-pref-books','likes');
 await shot('character');await tap('studio-creator-next');
 await page.locator('#studio-creator-next').waitFor();await tap('studio-creator-wave');await page.waitForFunction(()=>{const p=__CASStudioQA.state().preview;return p.reaction.last?.clip==='Mixamo_Waving'&&p.reaction.last.reason==='completed'&&!p.reaction.busy},{},{timeout:20000});await shot('review');
 const verified=(await state()).preview.appearance;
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
 assert.deepEqual(errors,[]);assert.deepEqual(http,[]);Object.assign(report,{pass:true,id,verified,quota:true,oneWrite:true,portraitReload:true,residents});
 console.log('STUDIO_F3_CREATION_PASS',engine,JSON.stringify(report));
}catch(e){report.error=String(e.stack||e);report.errors=errors;report.http=http;console.error('STUDIO_F3_CREATION_FAILURE',report.error);try{const s=await state();report.preview=s.preview;report.lease=s.lease;await shot('failure')}catch{};throw e}
finally{writeFileSync(dir+'/report-F3-'+engine+'.json',JSON.stringify(report,null,2));await ctx.close();await browser.close()}
