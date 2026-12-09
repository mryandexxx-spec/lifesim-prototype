import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {newHousehold} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const engine=process.argv[2];assert.ok(['chromium','webkit'].includes(engine));
const {readStoredPair}=await createNativeStorageReader();
const seed=newHousehold('2026-11-21');seed.paused=true;seed.otherSim.paused=true;seed.autonomy.enabled=false;seed.otherSim.autonomy.enabled=false;
const browser=await (engine==='chromium'?chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch({headless:true}));
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 await ctx.addInitScript(({key,seed,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));localStorage.setItem(tour,'done')},{key:SAVE_KEY,seed,tour:UI_TOUR_STORAGE_KEY});
 await ctx.addInitScript(()=>{window.__casMobWorldAssets=[];window.addEventListener('cas-world-asset-progress',e=>{if(e.detail)window.__casMobWorldAssets.push({...e.detail,at:performance.now()})})});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('CAS_PAGE_ERROR',e.message)});page.on('crash',()=>errors.push('crash'));
 page.on('response',r=>{if(r.status()>=400)console.error('CAS_HTTP',r.status(),r.url())});page.on('requestfailed',r=>console.error('CAS_REQUEST',r.url(),r.failure()?.errorText));page.on('console',m=>{if(m.type()==='error'||m.text().includes('CAS_PORTRAIT_EDITOR'))console.error('CAS_CONSOLE',m.text())});
 mkdirSync('artifacts/cas-create',{recursive:true});
 const nativeReady=(timeout=65000)=>page.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready===true,null,{timeout});
 const boot=async url=>{try{const target=new URL(url);target.searchParams.set('world-read','qa');await page.goto(target.href,{waitUntil:'domcontentloaded'});await nativeReady();assert.ok((await page.locator('#game-canvas').screenshot()).length>2000);assert.deepEqual(errors,[])}catch(e){console.error('CAS_BOOT',url,await page.locator('#loading').innerText().catch(()=>''),errors);await page.screenshot({path:'artifacts/cas-create/'+engine+'-boot-failure.png'}).catch(()=>{});throw e}};
 const registryKey=SAVE_KEY+'.population-v1';
 const source=()=>page.evaluate(k=>localStorage.getItem(k),SAVE_KEY);
 // The ordinary entry already adopts City before readiness. This canonical
 // read-only decoder also verifies the retained V1 source fence; it never
 // accepts malformed current data by falling back to an older checkpoint.
 const root=async()=>{const pair=await page.evaluate(({source,bound})=>[localStorage.getItem(source),localStorage.getItem(bound)],{source:SAVE_KEY,bound:registryKey});const read=readStoredPair(...pair);assert.equal(read.format,'city','ordinary entry adopts City before registry interaction');return read.root;};
 // Invoke the existing synchronous lifecycle save handler while the modal is open.
 // Do not compare against an older pre-open autosave or alter the live clock.
 const checkpoint=async()=>{await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));return root()};
 const tap=id=>page.locator('#'+id).tap();
 const open=async()=>{await tap('view-toggle');await tap('menu-cas-create-btn');await page.locator('#cas-create-dialog[open]').waitFor()};
 const perfRows=[];
 const ready=()=>page.waitForFunction(()=>!document.querySelector('#cas-next')?.disabled&&document.querySelectorAll('#cas-asset-list [data-status="done"],#cas-asset-list [data-status="cached"]').length>0,{},{timeout:150000});
 async function sample(label,start){
  const assets=await page.locator('#cas-asset-list [data-asset]').evaluateAll(nodes=>nodes.map(n=>({key:n.dataset.asset,state:n.dataset.status,source:n.dataset.source,loaded:Number(n.dataset.loaded),total:Number(n.dataset.total)})));
  const row={label,ms:Math.round(performance.now()-start),assets,networkBytes:assets.filter(a=>a.source==='network'&&a.state==='done').reduce((n,a)=>n+a.loaded,0),cacheHits:assets.filter(a=>a.source==='cache').length};
  perfRows.push(row);console.log('CAS_MOB_PHASE',JSON.stringify(row));return row;
 }
 const standardSwitch=row=>{
  assert.ok(row.networkBytes<9000000,'standard outfit transfer budget '+JSON.stringify(row));
  assert.ok(!row.assets.some(a=>/^i2\/(?:[^/]+-(?:d1|c|opaque)\.glb|[^/]+-coverage\.json|rig\.json)$/.test(a.key)),'standard outfit must bypass composer inputs');
  assert.ok(row.assets.some(a=>/^(?:models\/.*-body\.glb|i2\/mobile\/.*-standard-\d+\.glb)$/.test(a.key)&&['done','cached'].includes(a.state)),'verified prebuilt body');
 };
 const fill=async (name,warm=false,probe=false)=>{await tap('cas-new');await page.locator('#cas-first-name').fill(name);const started=performance.now();await tap('cas-next');if(warm||probe){await ready();const row=await sample(warm?'female-warm':'female-first',started);
   if(warm){assert.ok(row.cacheHits>0,'warm cache hit');assert.ok(row.assets.some(a=>a.key.includes('female_ponytail01-base')&&a.source==='cache'),'female donor reused');}
   if(probe){assert.ok(row.assets.every(a=>!/(?:^|\/)male[_-]/.test(a.key)),row);const select=page.locator('#cas-outfit');const first=await select.inputValue();
    if(first==='female_casualsuit02'){const t=performance.now();await select.selectOption('female_sportsuit01');await ready();await sample('female-sports-switch',t);}
    const t=performance.now();await select.selectOption('female_casualsuit02');await ready();const switched=await sample('female-casual-switch',t);standardSwitch(switched);
   }
 }await page.locator('#cas-next').tap({timeout:150000});await page.locator('[data-trait="temperament.calm"]').tap();await page.locator('[data-trait="habits.neat"]').tap();assert.equal(await page.locator('[data-trait="habits.untidy"]').isDisabled(),true);await page.locator('.trait-confirm').tap();await page.locator('#cas-aspiration').selectOption('career');await page.locator('#cas-pref-books').selectOption('likes');await tap('cas-next')};
 await boot('http://127.0.0.1:8765/?cas=off');assert.equal(await page.locator('#menu-cas-create-btn').count(),0,'creation disabled without a save mutation');
 // F4D makes native Studio the ordinary editor. This suite intentionally
 // exercises the retained legacy editor, including iframe fault injection,
 // asset budgets, portraits, save rollback and admission. Ordinary native
 // entry without query flags is covered by cas-studio-production-browser.mjs.
 await boot('http://127.0.0.1:8765/?cas-studio=legacy');assert.equal(await page.locator('#menu-cas-create-btn').count(),1,'legacy editor menu entry');
 assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'Пауза','normal loader resumes time');
 await root();const original=await source();
 const registryDocument=await page.evaluate(()=>{window.__casRegistryDocument=crypto.randomUUID();return window.__casRegistryDocument;});
 await open();
 assert.equal(await page.evaluate(()=>window.__casRegistryDocument),registryDocument,'already-adopted City registry opens in the same document');
 assert.equal(new URL(page.url()).searchParams.get('cas-studio'),'legacy','legacy editor selection is preserved');
 const before=await checkpoint();
 const previewRoute='**/a5-preview/editor.html?*';
 const beginAppearance=async (name,sex='female')=>{await tap('cas-new');await page.locator('#cas-first-name').waitFor({state:'visible'});assert.equal(await page.locator('#cas-studio-native').count(),0,'legacy editor, not native Studio');await page.locator('#cas-first-name').fill(name);await page.locator('#cas-sex').selectOption(sex);await tap('cas-next');await page.locator('#cas-real-preview').waitFor()};
 const closeEditor=()=>page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap({timeout:5000});
 // Reproduce a live iframe whose model promise never settles. Navigation
 // and close must remain usable; no profile can be committed without receipt.
 await page.route(previewRoute,r=>r.fulfill({contentType:'text/html',body:'<script>window.labReady=true;window.lab={preview:()=>new Promise(()=>{})}</script>'}));
 await beginAppearance('Зависшая модель');assert.equal(await page.locator('#cas-next').isDisabled(),true);
 await page.locator('#cas-back').tap({timeout:5000});await page.locator('#cas-first-name').waitFor();assert.equal(await page.locator('#cas-real-preview').count(),0);
 await tap('cas-next');await page.locator('#cas-real-preview').waitFor();await closeEditor();assert.equal(await page.locator('#cas-real-preview').count(),0);
 await page.unroute(previewRoute);
 // A rejected real loading stage must offer retry, not enable creation.
 await page.route(previewRoute,r=>r.fulfill({contentType:'text/html',body:'<script>window.labReady=true;window.lab={preview:()=>Promise.reject(new Error("test load failure"))}</script>'}));
 await open();await beginAppearance('Ошибка загрузки','male');await page.locator('#cas-preview-retry').waitFor({state:'visible',timeout:10000});
 assert.equal(await page.locator('#cas-next').isDisabled(),true);assert.equal(await page.locator('#cas-back').isEnabled(),true);
 await page.unroute(previewRoute);const maleStart=performance.now();await tap('cas-preview-retry');
 await page.locator('#cas-real-preview').waitFor({state:'visible'});
 // The recreated document must load the same explicit engine module; never
 // mask an actual import failure as a generic 150-second asset timeout.
 await page.waitForFunction(()=>{const f=document.querySelector('#cas-real-preview');return f?.contentWindow?.labReady||document.querySelector('#cas-preview-retry')?.offsetWidth>0;},{},{timeout:65000});
 assert.ok(await page.locator('#cas-real-preview').count(),'retry module load failed: '+await page.locator('.cas-error').innerText());
 await page.waitForFunction(()=>!document.querySelector('#cas-next')?.disabled&&document.querySelectorAll('#cas-asset-list [data-status="done"],#cas-asset-list [data-status="cached"]').length>0,{},{timeout:150000});
 assert.ok(await page.locator('#cas-asset-list [data-source="network"]').count()>0,'cold asset transfer shown');await sample('male-cold',maleStart);
 const maleRows=await page.locator('#cas-asset-list [data-asset]').evaluateAll(nodes=>nodes.map(n=>n.dataset.asset));
 assert.ok(maleRows.some(n=>n.includes('male_short02'))&&maleRows.every(n=>!/(?:^|\/)female[_-]/.test(n))&&maleRows.every(n=>!/-hat\.glb|facial-/.test(n)),maleRows);
 const receipt=await page.locator('#cas-real-preview').evaluate(f=>f.contentWindow.lab.stats());assert.equal(receipt.rows[0].recipe.base.sex,'male');assert.equal(receipt.rows[0].recipe.slots.headwear,null);assert.equal(receipt.rows[0].recipe.slots.beard,null);assert.equal(receipt.rows[0].recipe.slots.moustache,null);
 const outfit=page.locator('#cas-outfit'),current=await outfit.inputValue(),maleSwitch=performance.now();await outfit.selectOption(current==='male_worksuit01'?'male_casualsuit02':'male_worksuit01');
 await page.waitForFunction(()=>!document.querySelector('#cas-next')?.disabled,{},{timeout:150000});
 assert.ok(await page.locator('#cas-load-status').innerText().then(x=>x.includes('Модель готова')));standardSwitch(await sample('male-outfit-switch',maleSwitch));
 // A real custom axis edit must fetch only the non-neutral grid it needs.
 const customStart=performance.now();await page.locator('#cas-axis-0').evaluate(el=>{for(let i=0;i<3;i++)document.querySelector('#cas-axis-'+i).value=i===0?'0.25':'0';el.dispatchEvent(new Event('change',{bubbles:true}))});await ready();
 const custom=await sample('male-custom-single-field',customStart);assert.ok(custom.assets.some(a=>a.key==='i2/mobile/male-grid_211.bin'&&['done','cached'].includes(a.state)),custom);assert.ok(!custom.assets.some(a=>a.key==='i2/male-c.glb'),custom);const customReceipt=await page.locator('#cas-real-preview').evaluate(f=>f.contentWindow.lab.stats());assert.deepEqual(customReceipt.rows[0].recipe.base.axes,[.25,0,0]);
 await page.locator('#cas-next').tap({timeout:150000});
 await closeEditor();assert.deepEqual((await root()).characterLibrary,before.characterLibrary);
 await open();const normalBefore=await checkpoint();await fill('Вера',false,true);
 const review=await checkpoint();assert.equal(review.minutes,normalBefore.minutes,'clock frozen throughout editing');assert.equal(review.paused,normalBefore.paused,'manual pause unchanged');assert.deepEqual(review.people,normalBefore.people);assert.deepEqual(review.linksByResident,normalBefore.linksByResident);
 mkdirSync('artifacts/cas-create',{recursive:true});await page.screenshot({path:'artifacts/cas-create/'+engine+'-review.png'});
 await tap('cas-commit');await page.locator('[data-profile="resident_3"]').waitFor();
 const waitPortrait=async id=>{await page.waitForFunction(id=>{const img=document.querySelector('#cas-profile-'+id+' img');return img&&!img.hidden&&img.complete&&img.naturalWidth===96&&img.naturalHeight===96&&img.src.startsWith('data:image/jpeg;base64,');},id,{timeout:30000});return page.locator('#cas-profile-'+id+' img').getAttribute('src');};
 const firstPortrait=await waitPortrait('resident_3');let saved=await root();assert.equal(saved.characterLibrary.schema,2);const p=saved.characterLibrary.profilesById.resident_3;
 assert.equal(p.identity.firstName,'Вера');assert.deepEqual(p.personality.traitIds,['temperament.calm','habits.neat']);assert.deepEqual(p.personality.preferences.likes,['books']);assert.equal(p.aspirationId,'career');assert.equal(saved.characterLibrary.nextResidentSerial,4);assert.deepEqual(saved.people,normalBefore.people);assert.deepEqual(saved.linksByResident,normalBefore.linksByResident);assert.equal(saved.minutes,normalBefore.minutes);
 await fill('Ошибка');await page.evaluate(key=>{const set=Storage.prototype.setItem;window.__casRestoreWrite=()=>{Storage.prototype.setItem=set};Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('test quota','QuotaExceededError');return set.call(this,k,v)}},registryKey);
 await tap('cas-commit');await page.locator('.cas-error').filter({hasText:'Не удалось сохранить'}).waitFor();assert.deepEqual((await root()).characterLibrary,saved.characterLibrary);
 await page.evaluate(()=>window.__casRestoreWrite());await tap('cas-commit');await page.locator('[data-profile="resident_4"]').waitFor();saved=await root();assert.equal(saved.characterLibrary.nextResidentSerial,5);assert.equal(saved.characterLibrary.profilesById.resident_4.identity.firstName,'Ошибка');
 await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();
 assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'Пауза','manual running state restored');
 let resumed=await checkpoint();for(let i=0;i<20&&resumed.minutes<=saved.minutes;i++){await page.waitForTimeout(250);resumed=await checkpoint()}
 assert.ok(resumed.minutes>saved.minutes,'simulation resumes after closing CAS');
 await page.reload({waitUntil:'domcontentloaded'});await nativeReady();await open();assert.equal(await page.locator('.cas-registry-list [data-profile]').count(),4);assert.deepEqual((await root()).characterLibrary,saved.characterLibrary);
 const bounds=await page.locator('#cas-create-dialog').evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,innerWidth,innerHeight}));assert.ok(bounds.width<=bounds.innerWidth&&bounds.height<=bounds.innerHeight);
 assert.equal(await waitPortrait('resident_3'),firstPortrait,'saved editor portrait survives actual reload');
 await page.screenshot({path:'artifacts/cas-create/'+engine+'-library.png'});assert.deepEqual(errors,[]);
 await page.setViewportSize({width:320,height:568});await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();await open();await fill('Малый экран',true);
 const small=await page.locator('#cas-create-dialog').evaluate(el=>{const b=el.getBoundingClientRect();return b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1});assert.ok(small,'320x568 creation stays within viewport');
 await page.screenshot({path:'artifacts/cas-create/'+engine+'-320-review.png'});await tap('cas-commit');await page.locator('[data-profile="resident_5"]').waitFor();assert.equal((await root()).characterLibrary.nextResidentSerial,6);await tap('cas-profile-resident_5');page.once('dialog',d=>d.accept());await tap('cas-delete-resident_5');await page.locator('[data-profile="resident_5"]').waitFor({state:'detached'});assert.equal((await root()).characterLibrary.nextResidentSerial,6);assert.deepEqual(errors,[]);
 if(engine==='webkit'){
  // Actual editor-created resident, same browser storage, then production admission.
  await page.evaluate(()=>history.replaceState(null,'','?furniture=qa&world-read=qa'));
  await tap('cas-profile-resident_3');page.once('dialog',d=>d.accept());const t=performance.now();await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:120000}),tap('cas-admit-resident_3')]);
  await nativeReady(120000);
  const world=await page.evaluate(()=>({rigs:window.__A5World?.stats()||[],events:window.__casMobWorldAssets||[]}));
  assert.ok(world.rigs.some(r=>r.id==='resident_3'&&r.status==='ready'&&r.bones===104&&!r.fallback),'real model before play');
  await page.waitForFunction(()=>{const img=document.querySelector('#pick-resident_3 .r91-portrait');return img&&!img.hidden&&img.complete&&img.naturalWidth===96;},null,{timeout:30000});
  assert.equal(await page.locator('#pick-resident_3 .r91-portrait').getAttribute('src'),firstPortrait,'admission reuses exact editor portrait');
  assert.ok(world.events.some(a=>a.key.includes('female_ponytail01-base')&&a.state==='cached'),'same editor donor reused at admission');
  assert.ok(!world.events.some(a=>a.key.includes('female_ponytail01-base')&&a.source==='network'),'no duplicate donor transfer');
  const selected=perfRows.find(r=>r.label==='female-casual-switch')?.assets.find(a=>/^(?:models\/.*-body\.glb|i2\/mobile\/.*-standard-\d+\.glb)$/.test(a.key))?.key;
  assert.ok(selected&&world.events.some(a=>a.key===selected&&a.state==='cached'),'same prebuilt body reused at admission');assert.ok(!world.events.some(a=>a.key===selected&&a.source==='network'),'no duplicate selected body transfer');
  const marker=world.events.find(a=>a.key==='i2/mobile/female_casualsuit02-seat.json'&&a.state==='done');
  assert.ok(marker&&marker.source==='network'&&marker.loaded<4000,'verified compact contact receipt');
  assert.ok(!world.events.some(a=>a.key==='i2/mobile/female_casualsuit02-standard-1.glb'&&a.source==='network'),'no full seating reference transfer');
  console.log('CAS_MOB_ADMISSION',JSON.stringify({ms:Math.round(performance.now()-t),events:world.events.filter(a=>['done','cached','error'].includes(a.state))}));
  assert.deepEqual(errors,[]);
 }
 assert.equal(await source(),original);
 console.log('G3A_CREATE_QA',JSON.stringify({engine,legacyMenu:true,safeFeatureDisable:true,smallViewportCreate:true,realSave:true,conflicts:true,quotaRollback:true,reload:true,libraryCount:2,populationUnchanged:true,clockFrozen:true,clockResumed:true,errors}));await ctx.close()
}finally{await browser.close()}

