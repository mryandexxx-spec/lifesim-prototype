/** Actual native game, native registry and trusted touches. No device claim. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {webkit,chromium} from 'playwright';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {calendarAt} from '../src/calendar-core.js';
const seed=JSON.parse(readFileSync('seed.json','utf8')),report=[];
// A real contracted CAS resident exercises the R9.1 work schedule route.
// Keep the evicted resident unchanged; use the other native seed identity.
const contractedId=seed.ids[1],contractedRoot=JSON.parse(seed.raw);
const offer=acceptCareerOffer(contractedRoot,contractedId,'editorial');
assert.ok(offer.ok,offer.reason);contractedRoot.careerSystem=offer.careerSystem;
seed.raw=JSON.stringify(contractedRoot);
const engine=process.argv[2]||'webkit',launcher=engine==='chromium'?chromium:webkit;
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.UX3_EXPECTED_SHA)assert.equal(sha,process.env.UX3_EXPECTED_SHA);
mkdirSync('artifacts/ux3-r91',{recursive:true});
const browser=await launcher.launch(engine==='chromium'?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}:{});
try{
 for(const [width,height] of [[390,844],[320,568]]){
  const c={width,height,engine,steps:[],errors:[]};report.push(c);
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await ctx.addInitScript(s=>{if(localStorage.getItem(s.key)===null)localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done');document.addEventListener('touchstart',e=>{if(e.isTrusted)sessionStorage.setItem('ux3-qa-trusted-touches',String(Number(sessionStorage.getItem('ux3-qa-trusted-touches')||0)+1));},true);},seed);
   const p=await ctx.newPage();p.on('console',m=>{if(m.text().includes('CAS_PORTRAIT_WORLD'))console.error(m.text())});p.on('pageerror',e=>c.errors.push(e.message));p.on('crash',()=>c.errors.push('crash'));
   let confirm=true;p.on('dialog',d=>confirm?d.accept():d.dismiss());
   const touches=()=>p.evaluate(()=>Number(sessionStorage.getItem('ux3-qa-trusted-touches')||0));
   // sessionStorage survives same-tab reload; read it only after expected navigation commits.
   const tap=async(sel,{reload=false}={})=>{const l=p.locator(sel);await l.waitFor({state:'visible',timeout:15000});const b=await l.boundingBox();assert.ok(b&&b.width>=44&&b.height>=44,sel+' target '+JSON.stringify(b));const t=await touches();if(reload){await Promise.all([p.waitForNavigation({waitUntil:'domcontentloaded',timeout:90000}),l.tap()]);}else await l.tap();assert.ok((await touches())>t,sel+' trusted touch');c.steps.push(sel);};
   const status=()=>p.evaluate(()=>window.__LifeSimMOBR4QA.status());
   const ready=async n=>{await p.locator('#loading').waitFor({state:'hidden',timeout:100000});await p.waitForFunction(n=>window.__LifeSimMOBR4QA?.status().ready&&window.__LifeSimMOBR4QA.status().residents.length===n,n,{timeout:30000});};
   const shot=label=>p.screenshot({path:'artifacts/ux3-r91/'+engine+'-'+width+'-'+label+'.png',timeout:15000});
   try{
   await p.goto('http://127.0.0.1:8765/?mob=qa&world-read=qa',{waitUntil:'domcontentloaded'});await ready(4);
   if(!(await status()).paused)await tap('#pause-btn');
   await p.waitForFunction(()=>window.__LifeSimMOBR4QA.status().paused);
   const initial=await status();assert.equal(initial.residents.length,4);assert.ok(initial.paused);
   // Inspect the actual animation on trusted touch, without delaying admission.
   await p.evaluate(()=>{window.__pressSamples=[];document.addEventListener('pointerdown',e=>{
    if(!e.isTrusted||e.pointerType!=='touch')return;
    const b=e.target.closest?.('button');if(b?.id!=='home-open'&&b?.dataset.phoneApp!=='work')return;
    const art=b.querySelector('.r91-mode-icon')||b;const a=art.getAnimations().find(x=>x.id==='lifesim-ui-press');
    window.__pressSamples.push({id:b.id,app:b.dataset.phoneApp,animated:Boolean(a),width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height});
   });});
   await tap('#home-open');await tap('#home-close');
   const press=await p.evaluate(()=>window.__pressSamples.at(-1));assert.ok(press?.animated&&press.width>=44&&press.height>=44,JSON.stringify(press));
   await p.emulateMedia({reducedMotion:'reduce'});await tap('#home-open');await tap('#home-close');
   assert.equal((await p.evaluate(()=>window.__pressSamples.at(-1)))?.animated,false);
   await p.emulateMedia({reducedMotion:'no-preference'});
   assert.equal((await status()).selected,initial.selected);
   assert.equal(await p.locator('.app-shell').getAttribute('data-ux3-r91'),'true','ordinary portrait enables R9.1');
   const hudPhotos=ids=>p.evaluate(ids=>Object.fromEntries(ids.map(id=>[id,document.querySelector('#pick-'+id+' .r91-portrait')?.getAttribute('src')])),ids);
   const waitPhotos=ids=>p.waitForFunction(ids=>ids.every(id=>{const img=document.querySelector('#pick-'+id+' .r91-portrait');return img&&!img.hidden&&img.complete&&img.naturalWidth===96&&img.naturalHeight===96&&img.src.startsWith('data:image/jpeg;base64,');}),ids,{timeout:30000});
   await waitPhotos(seed.ids);const photos=await hudPhotos(seed.ids);assert.equal(new Set(Object.values(photos)).size,seed.ids.length,'different actual CAS residents have different images');
   await p.waitForFunction(ids=>ids.every(id=>window.__LifeSimMOBR4QA.portraits().some(row=>row.id===id&&row.source==='captured'&&row.persisted===true)),seed.ids,{timeout:30000});
   c.portraits=await p.evaluate(()=>window.__LifeSimMOBR4QA.portraits());assert.ok(seed.ids.every(id=>c.portraits.some(row=>row.id===id&&row.source==='captured'&&row.attempts>=1&&row.attempts<=3&&row.persisted===true)),JSON.stringify(c.portraits));
   await shot('compact');
   const duplicateIds=await p.evaluate(()=>{const seen=new Set(),dupes=[];for(const e of document.querySelectorAll('[id]')){if(!e.id)continue;if(seen.has(e.id))dupes.push(e.id);seen.add(e.id);}return dupes.filter(id=>id.startsWith('r91-'));});assert.deepEqual(duplicateIds,[],'R9.1 control and SVG IDs must be unique');
   assert.equal(await p.locator('button#r91-mood').count(),1);
   const visible=()=>p.evaluate(()=>[...document.querySelectorAll('#dashboard .resident-switch button')].filter(e=>e.getClientRects().length).map(b=>b.id));
   assert.equal((await visible()).length,4);
   const geometry=()=>p.evaluate(()=>{const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}};return {hud:r('#dashboard'),nav:r('.life-nav'),active:r('#r91-active'),date:r('#calendar-anchor-toggle'),overflow:document.documentElement.scrollWidth>innerWidth+1}});
   const compact=await geometry();c.compact=compact;assert.equal(compact.hud.h,64);assert.ok(!compact.overflow);assert.ok(Math.abs(compact.active.y-compact.date.y)<=2);
   const rail=async(full=false)=>p.evaluate(full=>{
    const tiles=[...document.querySelectorAll('#dashboard .resident-switch button')].filter(b=>b.getClientRects().length);
    const current=tiles.filter(b=>b.getAttribute('aria-pressed')==='true');
    const mirror=document.querySelector('#r91-active');
    if(current.length!==1||mirror.hasAttribute('aria-pressed'))throw Error('Multiple active roster entries');
    for(const selector of ['.r91-person-name','.r91-portrait']){
     const value=b=>{const el=b.querySelector(selector);return el.tagName==='IMG'?el.getAttribute('src'):el.textContent};
     if(value(current[0])!==value(mirror))throw Error('Stale summary '+selector);
    }
    const names=(selector,min,max)=>[...document.querySelectorAll(selector)].map(svg=>{
     const r=svg.getBoundingClientRect(),ref=svg.querySelector('use').getAttribute('href');
     if(r.width<min||r.width>max||r.height!==r.width||svg.getBBox().width<1||
        !document.querySelector(ref)||getComputedStyle(svg).pointerEvents!=='none')throw Error('Broken need picture '+ref);
     return ref;
    });
    const mini=names('.r91-mini-cell svg',20,24);
    if(mini.length!==6||new Set(mini).size!==6)throw Error('Missing need');
    if(full&&String(mini)!==String(names('#dashboard .need-icon svg',28,30)))throw Error('Need mismatch');
    function box(b){
     const {x,y,width,height}=b.getBoundingClientRect();
     const hit=document.elementFromPoint(x+width/2,y+height/2);
     if(!b.contains(hit)||width<44||height<44)throw Error('Blocked control '+b.id+' by '+hit?.id);
     return [b.id,x,y,width,height];
    }
    const rects=tiles.map(box);
    const top=box(mirror)[2];
    if(top!==(innerWidth<=365?17:20))throw Error('HUD offset '+top);
    if(tiles.some((tile,i)=>rects[i][1]+rects[i][3]<innerWidth-12||
      i&&rects[i][2]<rects[i-1][2]+rects[i-1][4]))throw Error('Unstable roster');
    if(full&&rects.at(-1)[2]+rects.at(-1)[4]>document.querySelector('#dashboard .needs').getBoundingClientRect().top)
     throw Error('Needs cover resident');
    return rects;
   },full);
   const order=await rail();
   assert.deepEqual(order.map(([id])=>id),['alex','mira',...seed.ids].map(id=>'pick-'+id));
   await tap('#r91-active');await tap('#r91-active');
   assert.equal((await status()).selected,initial.selected);assert.deepEqual(await rail(),order);
   await tap('#hud-toggle');assert.equal(await p.locator('#dashboard').getAttribute('data-collapsed'),'false');
   await p.locator('#r91-close-needs').waitFor({state:'visible'});
   assert.deepEqual(await rail(true),order);
   const full=await geometry();c.full=full;await shot('full');assert.deepEqual(full.hud,compact.hud);assert.deepEqual(full.nav,compact.nav);
   await tap('#pick-'+seed.ids[0]);assert.equal((await status()).selected,seed.ids[0]);assert.equal(await p.locator('#dashboard').getAttribute('data-collapsed'),'false');assert.ok(await p.locator('#cas-resident-details').isHidden());
   await tap('#r91-mood');await p.locator('#insight-panel').waitFor({state:'visible'});assert.ok(await p.locator('#r91-close-needs').isHidden());await tap('#insight-close');
   await p.locator('#r91-close-needs').waitFor({state:'visible'});assert.equal(await p.locator('#dashboard').getAttribute('data-collapsed'),'false');await tap('#r91-close-needs');
   await tap('#r91-next');assert.equal(await p.locator('#r91-next').getAttribute('aria-expanded'),'true');await tap('#r91-next');
   await tap('#plan-peek');await p.locator('#queue-panel').waitFor({state:'visible'});await tap('#queue-close');
   // Owner regression: R9.1 home panel must not inherit the legacy centering transform.
   await tap('#home-open');
   const home=p.locator('#home-panel');await home.waitFor({state:'visible'});
   const panel=await home.evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,vw:innerWidth,vh:innerHeight,transform:getComputedStyle(e).transform};});
   c.homePanel=panel;assert.equal(panel.transform,'none');assert.ok(panel.left>=0&&panel.right<=panel.vw+1&&panel.top>=0&&panel.bottom<=panel.vh+1&&panel.scrollWidth<=panel.clientWidth+1,JSON.stringify(panel));
   for(const id of ['home-furnish','home-build','home-outdoors','home-pool']){
    const b=p.locator('#'+id);await b.evaluate(e=>e.scrollIntoView({block:'nearest',inline:'nearest'}));
    const fit=await b.evaluate(e=>{const r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {fits:r.left>=p.left&&r.right<=p.right+1&&r.top>=0&&r.bottom<=innerHeight+1&&r.width>=44&&r.height>=44&&e.scrollWidth<=e.clientWidth+1,hit:!!hit&&e.contains(hit)};});assert.ok(fit.fits&&fit.hit,id+' '+JSON.stringify(fit));
   }
   await home.evaluate(e=>e.scrollTop=0);await shot('home-menu');await tap('#home-close');assert.ok(await home.isHidden());
   // Owner regression: tap the real icon pixels, not a synthetic click.
   const navState=()=>p.evaluate(()=>Object.fromEntries(['home-open','career-phone-toggle','view-toggle'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect(),s=getComputedStyle(e);return [id,{expanded:e.getAttribute('aria-expanded'),background:s.backgroundColor,color:s.color,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e}]})));
   const phone=p.locator('#career-phone-panel');
   // Instrument only the existing phone interval, not global engine timers.
   await p.evaluate(()=>{const originalSet=window.setInterval.bind(window),originalClear=window.clearInterval.bind(window),active=new Set();let created=0,cleared=0;
     window.setInterval=(callback,...args)=>{const id=originalSet(callback,...args);if(typeof callback==='function'&&callback.name==='refreshSportsPhone'){created++;active.add(id);}return id;};
     window.clearInterval=id=>{if(active.delete(id))cleared++;return originalClear(id);};
     window.__phoneIntervalProbe=()=>({active:active.size,created,cleared});
   });
   const phoneIntervals=()=>p.evaluate(()=>window.__phoneIntervalProbe());

   const phoneTap=async()=>{const b=await p.locator('#career-phone-toggle').boundingBox();assert.ok(b&&b.width>=44&&b.height>=44);const before=await touches();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);assert.ok((await touches())>before);await phone.waitFor({state:'visible',timeout:8000});};
   for(const id of ['alex','mira',...seed.ids]){
    await tap('#pick-'+id);assert.equal((await status()).selected,id);
    assert.deepEqual(await rail(),order);
    const nav=await navState();c.phoneNav=nav;assert.equal(nav['career-phone-toggle'].expanded,'false');assert.equal(nav['career-phone-toggle'].background,nav['home-open'].background);assert.equal(nav['career-phone-toggle'].color,nav['view-toggle'].color);assert.ok(Object.values(nav).every(n=>n.hit),JSON.stringify(nav));
    await phoneTap();assert.equal(await phone.getAttribute('aria-label'),'Смартфон: главный экран');assert.equal(await phone.locator('.phone-platform-tile').count(),7);assert.equal(await p.locator('#career-phone-toggle').getAttribute('aria-expanded'),'true');
    const device=await phone.locator('.phone-device-r2').evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,viewport:[innerWidth,innerHeight],rootOverflow:document.documentElement.scrollWidth>innerWidth+1,route:e.dataset.route,clock:e.querySelector('.phone-device-clock').textContent};});
    assert.ok(device.x>=0&&device.y>=0&&device.right<=device.viewport[0]+1&&device.bottom<=device.viewport[1]+1&&!device.rootOverflow,JSON.stringify(device));assert.equal(device.route,'home');assert.match(device.clock,/^\d{2}:\d{2}$/);
    const live=JSON.parse(await p.evaluate(()=>window.__LifeSimWorldReadQA.rootBytes()));assert.equal(device.clock,calendarAt(live.calendar,live.minutes).time,'canonical paused clock');
    const barCentered=await phone.locator('.phone-device-homebar').evaluate(el=>{const a=el.getBoundingClientRect(),b=el.closest('.phone-device-screen').getBoundingClientRect();return Math.abs(a.x+a.width/2-b.x-b.width/2)<=2;});assert.ok(barCentered,'Home indicator centered in real device');
    assert.equal(await phone.locator('.phone-device-dock .phone-platform-tile').count(),3);
    const launch=await phone.locator('.phone-platform-tile').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return [e.dataset.phoneApp,r.width,r.height]}));assert.ok(launch.every(([,w,h])=>w>=44&&h>=44),JSON.stringify(launch));
    if(id===seed.ids[0])await shot('phone-device');
    for(const appId of ['food','sports','family','calls','finance','notifications']){
      await tap('#career-phone-panel [data-phone-app="'+appId+'"]');assert.equal(await phone.locator('.phone-device-r2').getAttribute('data-route'),appId);
      if(appId==='finance'){assert.match(await phone.locator('.finance-wallet').innerText(),/Общие деньги семьи/);if(id===seed.ids[0])await shot('phone-bank');}
      await tap('#career-phone-panel .phone-platform-back');assert.equal(await phone.locator('.phone-device-r2').getAttribute('data-route'),'home');
    }

    const residentName=await p.locator('#pick-'+id+' .r91-person-name').innerText();assert.ok(residentName);assert.equal(await phone.locator('.phone-platform-welcome p').innerText(),'ТЕЛЕФОН · '+residentName,'phone owner matches canonical HUD identity '+id);
    await tap('#career-phone-panel [data-phone-app="work"]');
    assert.equal(await phone.getAttribute('aria-label'),'Смартфон: работа Блин’С');
    const appPress=await p.evaluate(()=>window.__pressSamples.at(-1));assert.ok(appPress?.app==='work'&&appPress.animated&&appPress.width>=44&&appPress.height>=44,'native work tile press '+JSON.stringify(appPress));
    assert.ok((await phone.locator('.career-phone-person').innerText()).includes(residentName),'work owner '+id);
    if(id===contractedId){
      const facts=phone.locator('#career-contract-facts');await facts.waitFor({state:'visible'});
      assert.match(await facts.innerText(),/График:.*\d{2}:\d{2}–\d{2}:\d{2}/);
      // Use the real native long work screen; retain both position and a stable control.
      const phoneBody=phone.locator('.career-phone-body');
      await phone.locator('[data-work-section="vacancies"]').focus();
      const originalScroll=await phoneBody.evaluate(e=>{e.scrollTop=e.scrollHeight;return e.scrollTop;});assert.ok(originalScroll>0,'real work scroll');
      await tap('#career-phone-panel .career-phone-app-tab[data-app="finance"]');
      await tap('#career-phone-panel .phone-platform-back');
      assert.ok(Math.abs((await phoneBody.evaluate(e=>e.scrollTop))-originalScroll)<=2,'Back restores actual work scroll');
      assert.equal(await p.evaluate(()=>document.activeElement?.dataset.workSection),'vacancies','Back restores native work focus');
      await tap('#career-phone-panel [data-work-section="resume"]');
      await tap('#career-phone-panel [data-work-section="history"]');
      await tap('#career-phone-panel .phone-platform-home');
      await tap('#career-phone-panel .career-phone-x');
      assert.equal(await p.evaluate(()=>document.activeElement?.id),'career-phone-toggle','explicit phone origin focus');
      await phoneTap();await tap('#career-phone-panel [data-phone-app="work"]');
      assert.equal(await phone.locator('[data-work-section="resume"]').getAttribute('aria-pressed'),'true');
      assert.match(await phone.locator('.career-phone-body').innerText(),/ИСТОРИЯ/,'Home/close/reopen preserves work history');
      assert.ok(await phone.evaluate(e=>e.contains(document.activeElement)),'focus remains inside native phone');
      await p.locator('#career-phone-toggle').focus();
      assert.ok(await phone.evaluate(e=>e.contains(document.activeElement)),'outside focus is recovered');
      await tap('#career-phone-panel [data-work-section="vacancies"]');

    }
    await tap('.phone-platform-home');assert.equal(await phone.locator('.phone-platform-tile').count(),7);


    await tap('.career-phone-x');assert.ok(await phone.isHidden());assert.equal(await p.locator('#career-phone-toggle').getAttribute('aria-expanded'),'false');assert.equal((await status()).selected,id);
   }
   await tap('#home-open');await phoneTap();assert.ok(await home.isHidden());await tap('.career-phone-x');await tap('#pick-'+seed.ids[0]);
   // Pure navigation only, no recruitment read acknowledgement or transaction.
   const snapshot=()=>p.evaluate(key=>{if(!window.__LifeSimMOBR4QA.save())throw Error('QA save failed');return {memory:window.__LifeSimWorldReadQA.rootBytes(),persisted:localStorage.getItem(key+'.mob-r4-qa')};},seed.key);
   const beforePhone=await snapshot(),startIntervals=await phoneIntervals();assert.equal(startIntervals.active,0);assert.ok(beforePhone.persisted);
   for(let cycle=0;cycle<20;cycle++){
     await phoneTap();assert.equal((await phoneIntervals()).active,1);
     if(cycle===0){await tap('#career-phone-panel [data-phone-app="sports"]');await tap('#career-phone-panel [data-sports-tab="stream"]');assert.equal(await phone.locator('canvas').count(),1);await tap('#career-phone-panel .phone-platform-home');await tap('#career-phone-panel [data-phone-app="notifications"]');}
     await tap('#career-phone-panel .career-phone-x');assert.equal((await phoneIntervals()).active,0);
     assert.equal(await phone.locator('.career-phone-body').evaluate(e=>e.childElementCount),0,'closed body releases detached app content');
   }
   await tap('#family-balance-chip');assert.equal(await phone.locator('.phone-device-r2').getAttribute('data-route'),'finance');await tap('#career-phone-panel .phone-platform-back');assert.ok(await phone.isHidden());assert.equal(await p.evaluate(()=>document.activeElement?.id),'family-balance-chip');
   const afterPhone=await snapshot(),endIntervals=await phoneIntervals();assert.equal(afterPhone.memory,beforePhone.memory,'pure phone navigation changed memory');assert.equal(afterPhone.persisted,beforePhone.persisted,'pure phone navigation changed persisted bytes');
   assert.equal(endIntervals.active,0);assert.equal(endIntervals.created-startIntervals.created,21);assert.equal(endIntervals.cleared-startIntervals.cleared,21);c.phoneLifecycle={start:startIntervals,end:endIntervals,cycles:20};
   // Explicit read acknowledgement, distinct from the read-only navigation above.
   const noticeState=()=>p.evaluate(()=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()).notificationHistory);
   await phoneTap();await tap('#career-phone-panel [data-phone-app="notifications"]');
   const unread=await noticeState(),mark=phone.getByRole('button',{name:'Отметить прочитанным',exact:true}).first();
   assert.ok(unread.entries.some(x=>!x.read));await mark.tap();
   const marked=await noticeState();assert.equal(marked.entries.filter(x=>!x.read).length,unread.entries.filter(x=>!x.read).length-1);
   await tap('#career-phone-panel .career-phone-x');
   // Same assembled game in additional browser viewport stress conditions; not OS keyboard/Safari device proof.
   if(width===390){
     await phoneTap();c.phoneExtraGeometry=[];
     for(const [w,h] of [[375,667],[844,390]]){
       await p.setViewportSize({width:w,height:h});
       const shape=await phone.locator('.phone-device-r2').evaluate(e=>{const r=e.getBoundingClientRect(),b=e.querySelector('.career-phone-body');return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,vw:innerWidth,vh:innerHeight,body:b.clientHeight,rootOverflow:document.documentElement.scrollWidth>innerWidth+1};});
       assert.ok(shape.x>=0&&shape.y>=0&&shape.right<=shape.vw+1&&shape.bottom<=shape.vh+1&&shape.body>0&&!shape.rootOverflow,JSON.stringify(shape));
       for(const appId of ['work','food','sports','family','calls','finance','notifications']){
         const tile=phone.locator('[data-phone-app="'+appId+'"]');
         await tile.scrollIntoViewIfNeeded();
         const hit=await tile.evaluate(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>=44&&r.height>=44&&!!t&&e.contains(t);});
         assert.ok(hit,appId+' '+w+'x'+h);
       }
       c.phoneExtraGeometry.push(shape);await shot('phone-'+w+'x'+h);
     }
     await p.setViewportSize({width:375,height:667});
     await phone.locator('.phone-platform-tile strong,.phone-platform-welcome strong,.phone-platform-welcome p').evaluateAll(es=>es.forEach(e=>e.style.fontSize=(parseFloat(getComputedStyle(e).fontSize)*1.25)+'px'));
     assert.ok(await phone.locator('.phone-platform-tile').evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)));
     await shot('phone-text125');
     await tap('#career-phone-panel [data-phone-app="food"]');
     await phone.locator('summary').filter({hasText:'Мебель и декор'}).tap();
     const search=phone.locator('.career-phone-market-search');await search.fill('Лампа');
     await p.setViewportSize({width:375,height:430});
     await search.scrollIntoViewIfNeeded();assert.equal(await search.inputValue(),'Лампа');
     const searchFit=await search.evaluate(e=>{const r=e.getBoundingClientRect(),b=e.closest('.career-phone-body').getBoundingClientRect();return r.top>=b.top-1&&r.bottom<=b.bottom+1&&r.left>=b.left-1&&r.right<=b.right+1;});
     assert.ok(searchFit,'focused search remains reachable with reduced viewport');
     await shot('phone-search-short');await p.setViewportSize({width,height});await tap('#career-phone-panel .career-phone-x');
   }


   await tap('#view-toggle');await tap('#menu-cas-create-btn');await p.locator('#cas-create-dialog[open]').waitFor();
   await p.waitForFunction(ids=>ids.every(id=>{const img=document.querySelector('#cas-profile-'+id+' img');return img&&!img.hidden&&img.complete&&img.naturalWidth===96;}),seed.ids);
   for(const id of seed.ids)assert.equal(await p.locator('#cas-profile-'+id+' img').getAttribute('src'),photos[id],'registry shares exact HUD photo '+id);
   await shot('registry');
   await tap('.r91-registry-filters summary');await p.locator('#cas-registry-filter').selectOption('unassigned');await tap('#cas-profile-'+seed.drafts[0]);assert.ok(await p.locator('#cas-admit-'+seed.drafts[0]).isDisabled());await tap('#cas-back');
   await p.locator('#cas-registry-search').fill('Библиотека 22');assert.equal(await p.locator('.cas-registry-list .cas-list-row').count(),1);await shot('waiting');
   const before=await status();await tap('#cas-profile-'+seed.drafts.at(-1));assert.equal((await status()).selected,before.selected);await tap('#cas-back');
   assert.equal(await p.locator('#cas-registry-search').inputValue(),'Библиотека 22');
   await tap('#cas-profile-'+seed.drafts.at(-1));confirm=false;await tap('#cas-delete-'+seed.drafts.at(-1));confirm=true;assert.equal((await status()).directory.length,before.directory.length);await tap('#cas-back');
   await tap('#cas-create-dialog .cas-head button');
   await p.screenshot({path:'artifacts/ux3-r91/'+engine+'-'+width+'.png'});
   // Real native residence transfer and reload; no duplicate actor or waiting portrait.
   await tap('#view-toggle');await tap('#menu-cas-create-btn');await tap('.r91-registry-filters summary');await p.locator('#cas-registry-filter').selectOption('resident');
   const evicted=seed.ids[0],other=seed.ids[1];await tap('#cas-profile-'+other);assert.equal((await status()).selected,evicted);await tap('#cas-select-'+other);assert.equal((await status()).selected,other);assert.ok(await p.locator('#cas-create-dialog').isHidden());
   await tap('#pick-'+evicted);await tap('#view-toggle');await tap('#menu-cas-create-btn');await tap('#cas-profile-'+evicted);await tap('#cas-evict-'+evicted,{reload:true});await ready(3);
   const moved=await status();assert.ok(!moved.residents.includes(evicted));assert.ok(moved.selected!==evicted);assert.ok(!(await visible()).includes('pick-'+evicted));assert.equal(moved.directory.find(r=>r.id===evicted).status,'unhoused');
   assert.deepEqual(await rail(),order.slice(0,3).map((row,i)=>i===2?['pick-'+other,...row.slice(1)]:row));
   await waitPhotos([other]);assert.equal((await hudPhotos([other]))[other],photos[other],'warm reload reuses same image bytes');
   c.warmPortraits=await p.evaluate(()=>window.__LifeSimMOBR4QA.portraits());assert.ok(c.warmPortraits.some(row=>row.id===other&&row.source==='cache'&&row.attempts===0),JSON.stringify(c.warmPortraits));
   await phoneTap();await tap('#career-phone-panel [data-phone-app="calls"]');
   const callNames=await phone.locator('.phone-platform-contact').allTextContents();
   assert.ok(callNames.every(text=>!text.includes('Вера')),'evicted contact is not reused by native phone');
   await tap('#career-phone-panel .career-phone-x');
   await shot('after-eviction');assert.deepEqual(c.errors,[]);c.pass=true;
   }catch(error){c.failure=String(error?.stack||error);try{c.lastStatus=await status();c.lastPortraits=await p.evaluate(()=>window.__LifeSimMOBR4QA.portraits());console.error('UX3_R91_PORTRAIT_STATUS',JSON.stringify(c.lastPortraits))}catch{}try{await shot('failure')}catch{}console.error('UX3_R91_FAILURE',engine,width,c.failure);}
  }finally{await ctx.close();writeFileSync('artifacts/ux3-r91/report-'+engine+'.json',JSON.stringify({sha,report},null,2));}
 }
}finally{await browser.close();}
assert.ok(report.length===2&&report.every(c=>c.pass),JSON.stringify(report.map(({width,pass,failure,steps})=>({width,pass,failure,steps}))));
console.log('UX3_R91_NATIVE_PASS',engine,report.length);
