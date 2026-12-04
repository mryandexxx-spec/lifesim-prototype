/** PHONE-PLATFORM-R1: actual game + PlayCanvas/WebGL, two mobile sizes.
 * Does not stand in for owner's physical Safari acceptance.
 */
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {newHousehold} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {submitCareerApplication,progressCareerRecruitment,startCareerInterview,INTERVIEW_QUESTIONS_BY_CAREER} from '../src/career-recruitment.js';

const seed=newHousehold('2026-11-22');
seed.autonomy.enabled=false;seed.otherSim.autonomy.enabled=false;
seed.speed=3;seed.otherSim.speed=3;
seed.paused=true;seed.otherSim.paused=true;
seed.minutes=7*1440+480;seed.otherSim.minutes=seed.minutes;
seed.kitchen.prepared=[{recipeId:'ready.sunny-grains',portions:11}];
const browser=await chromium.launch({headless:true,args:[
  '--enable-webgl','--use-gl=angle','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--disable-dev-shm-usage'
]});
try{
  mkdirSync('artifacts/phone-platform-r1',{recursive:true});
  for(const [width,height] of [[390,844],[320,568]]){
    const context=await browser.newContext({viewport:{width,height},
      deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
    await context.addInitScript(({key,record,tour})=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));
      localStorage.setItem(tour,'done');
    },{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
    const page=await context.newPage(),errors=[];
    page.on('dialog',d=>d.accept());
    page.on('pageerror',e=>errors.push(e.message));
    page.on('crash',()=>errors.push('WebGL crashed'));
    await page.goto('http://127.0.0.1:8765/?world-read=qa',{waitUntil:'domcontentloaded'});
    await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
    // A seed's persisted pause flag is not an assertion about the live runtime.
    // Enter the desired state through the native control, not a blind toggle.
    const livePaused=()=>page.evaluate(()=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()).paused);
    const setPaused=async paused=>{
      if(await livePaused()!==paused)await page.locator('#pause-btn').tap();
      await page.waitForFunction(expected=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()).paused===expected,paused);
      assert.equal(await livePaused(),paused);
    };
    await setPaused(true);
    assert.equal(await page.evaluate(async()=>{
      const {Application}=await import('playcanvas');
      return Boolean(Application.getApplication()?.graphicsDevice?.canvas);
    }),true,'real PlayCanvas WebGL startup');
    assert.ok((await page.locator('#game-canvas').screenshot()).length>1800);
    await page.locator('#career-phone-toggle').tap();
    const phone=page.locator('#career-phone-panel');
    await phone.waitFor({state:'visible'});
    assert.equal(await phone.getAttribute('aria-label'),'Смартфон: главный экран');
    assert.equal(await phone.locator('.phone-platform-tile').count(),7);
    const appIds=await phone.locator('.phone-platform-tile').evaluateAll(els=>
      els.map(el=>el.dataset.phoneApp));
    assert.deepEqual(appIds,['work','food','sports','family','calls','finance','notifications']);
    await page.screenshot({path:'artifacts/phone-platform-r1/home-'+width+'.png'});
    await phone.locator('[data-phone-app="work"]').tap();
    assert.equal(await phone.getAttribute('aria-label'),'Смартфон: работа Блин’С');
    assert.ok(await phone.locator('.career-phone-tab').count()>=3,
      'existing careers, applications, history and map preserved');
    await phone.locator('.phone-platform-home').tap();
    await phone.locator('[data-phone-app="food"]').tap();
    assert.match(await phone.locator('.career-phone-body').innerText(),/Солнечная крупяная миска/);
    assert.match(await phone.locator('.career-phone-body').innerText(),/18 игровых минут/);
    assert.equal(await phone.locator('.ready-food-card').count(),3);
    const domain=()=>page.evaluate(key=>{const select=r=>({shop:r.shop,kitchen:r.kitchen,financialHistory:r.financialHistory,householdBills:r.householdBills});return {memory:select(JSON.parse(window.__LifeSimWorldReadQA.rootBytes())),persisted:select(JSON.parse(localStorage.getItem(key)))};},SAVE_KEY);
    const storageFault=()=>page.evaluate(key=>{
      const original=Storage.prototype.setItem;let count=0;
      Storage.prototype.setItem=function(k,v){if(this===localStorage&&k===key){count++;throw new DOMException('QA quota fault','QuotaExceededError');}return original.call(this,k,v);};
      window.__restorePhoneStorage=()=>{Storage.prototype.setItem=original;return count;};
    },SAVE_KEY);
    const restoreFault=()=>page.evaluate(()=>window.__restorePhoneStorage());
    const beforeFood=await domain();assert.equal(beforeFood.memory.kitchen.prepared.reduce((n,x)=>n+x.portions,0),11);
    await storageFault();try{await phone.locator('.ready-food-buy').first().tap();assert.deepEqual(await domain(),beforeFood,'market failed-save leaves wallet/order/ledger unchanged');}finally{assert.ok(await restoreFault()>0,'real storage fault reached');}
    const staleFood=await phone.locator('.ready-food-buy').first().elementHandle();
    await phone.locator('.ready-food-buy').first().tap();
    const bought=await domain();assert.equal(bought.memory.shop.credits,beforeFood.memory.shop.credits-29);assert.equal(bought.memory.kitchen.deliveries.length,beforeFood.memory.kitchen.deliveries.length+1);assert.equal(bought.memory.financialHistory.nextId,beforeFood.memory.financialHistory.nextId+1);assert.deepEqual(bought.memory,bought.persisted);
    assert.ok(await phone.locator('.ready-food-buy').evaluateAll(es=>es.every(b=>b.disabled)));
    // Deliberately replay a detached pre-purchase handler (fault injection, not a user tap).
    await staleFood.evaluate(el=>el.click());assert.deepEqual(await domain(),bought,'stale quote cannot exceed capacity or debit twice');await staleFood.dispose();
    await phone.locator('.phone-platform-home').tap();
    await phone.locator('[data-phone-app="finance"]').tap();
    assert.match(await phone.locator('.finance-wallet').innerText(),/БАЛАНС СЕМЬИ/);
    await page.screenshot({path:'artifacts/phone-platform-r1/bank-'+width+'.png'});
    const beforeBill=await domain(),billButton=phone.locator('.finance-bill-pay');assert.equal(await billButton.count(),1);
    await storageFault();try{await billButton.tap();assert.deepEqual(await domain(),beforeBill,'bill failed-save rolls back all three stores');assert.match(await phone.locator('.finance-error').innerText(),/Не удалось/);}finally{assert.ok(await restoreFault()>0,'real bill storage fault reached');}
    const staleBill=await billButton.elementHandle();await billButton.tap();const paid=await domain();
    assert.equal(paid.memory.shop.credits,beforeBill.memory.shop.credits-180);assert.equal(paid.memory.householdBills.lastPaidCycle,beforeBill.memory.householdBills.lastPaidCycle+1);assert.equal(paid.memory.financialHistory.nextId,beforeBill.memory.financialHistory.nextId+1);assert.deepEqual(paid.memory,paid.persisted);
    await staleBill.evaluate(el=>el.click());assert.deepEqual(await domain(),paid,'same rendered invoice cannot debit again');await staleBill.dispose();assert.equal(await billButton.count(),0);
    await phone.locator('.career-phone-x').tap();
    await page.locator('#family-balance-chip').tap();
    assert.equal(await phone.getAttribute('aria-label'),'Смартфон: финансы семьи',
      'HUD wallet opens the same canonical bank directly');
    await phone.locator('.phone-platform-home').tap();
    await phone.locator('[data-phone-app="calls"]').tap();
    assert.equal(await livePaused(),true);
    assert.ok(await phone.locator('.phone-call-start').isDisabled(),'paused call is forbidden');
    assert.match(await phone.locator('.phone-call-start').innerText(),/Сними паузу/);
    await phone.locator('.career-phone-x').tap();
    await setPaused(false);
    await page.locator('#career-phone-toggle').tap();
    await phone.locator('[data-phone-app="calls"]').tap();
    assert.equal(await livePaused(),false);
    assert.ok(await phone.locator('.phone-call-start').isEnabled(),await phone.locator('.phone-platform-contact').innerText());
    const first=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
    assert.equal(first.version,1);
    assert.equal(first.phoneCalls.active,null);
    await phone.locator('.phone-call-start').tap();
    const active=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
    assert.ok(active.phoneCalls.active,'real call state saved with the v1 root');
    assert.equal(active.shop.credits,first.shop.credits,'remote call has no price');
    // The contract is eight GAME minutes, not eighteen wall-clock seconds.
    // Software WebGL may advance the fixed-step simulation slowly on CI.
    const call=active.phoneCalls.active;
    await phone.locator('.career-phone-x').tap();
    const closedCall=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).phoneCalls.active,SAVE_KEY);
    assert.equal(closedCall?.id,call.id,'closing device must not cancel native call');
    await page.locator('#career-phone-toggle').tap();
    await phone.locator('[data-phone-app="calls"]').tap();
    try{
      await page.waitForFunction(({key,id,endAt})=>{
        const s=JSON.parse(localStorage.getItem(key)||'{}'),p=s.phoneCalls;
        return p?.receipts?.some(r=>r.id===id)||
          (p&&p.active?.id!==id)||s.minutes>endAt+1;
      },{key:SAVE_KEY,id:call.id,endAt:call.endAt},{timeout:90000});
    }catch(error){
      const last=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'{}'),SAVE_KEY);
      throw new Error('Call did not settle: '+JSON.stringify({viewport:width+'x'+height,minutes:last.minutes,paused:last.paused,speed:last.speed,phoneCalls:last.phoneCalls,errors}),{cause:error});
    }
    const completed=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
    assert.equal(completed.phoneCalls.receipts.length,1,'call must settle exactly once, not cancel or miss deadline: '+JSON.stringify({minutes:completed.minutes,phoneCalls:completed.phoneCalls}));
    assert.equal(completed.phoneCalls.receipts[0].id,call.id);
    assert.ok(completed.phoneCalls.receipts[0].at>=call.endAt&&completed.phoneCalls.receipts[0].at<=call.endAt+0.31,'native call game-time deadline');
    assert.equal(completed.phoneCalls.active,null);
    assert.equal(completed.shop.credits,first.shop.credits);
    assert.ok(completed.relationship.affinity>first.relationship.affinity);
    assert.equal(completed.position.x,first.position.x,'no teleport');
    assert.equal(completed.otherSim.position.x,first.otherSim.position.x,'no teleport');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
    const restored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
    assert.equal(restored.phoneCalls.receipts.length,1,'no duplicate benefit on reload');
    assert.deepEqual(errors,[],'no browser errors at '+width+'x'+height);
    // Same live document, native reset reuses Alex ID; old History must not survive.
    await page.locator('#career-phone-toggle').tap();
    await phone.locator('[data-phone-app="work"]').tap();await phone.locator('[data-work-section="resume"]').tap();await phone.locator('[data-work-section="history"]').tap();
    await phone.locator('.career-phone-x').tap();await page.locator('#view-toggle').tap();await page.locator('#reset-btn').tap();
    await page.locator('#career-phone-toggle').tap();await phone.locator('[data-phone-app="work"]').tap();assert.equal(await phone.locator('[data-work-section="work"]').getAttribute('aria-pressed'),'true','same ID new root must start on default screen');
    assert.deepEqual(errors,[],'reset JS errors');await context.close();

    // Native, canonically seeded active recruitment interview; no artificial DOM or game-time commands.
    const interview=newHousehold('2026-11-22');interview.autonomy.enabled=false;interview.otherSim.autonomy.enabled=false;
    const application=submitCareerApplication(interview,'alex','editorial');assert.ok(application.ok);
    const from=interview.minutes;interview.minutes=application.app.replyDueAt;interview.otherSim.minutes=interview.minutes;
    progressCareerRecruitment(interview,from,interview.minutes);assert.ok(startCareerInterview(interview,'alex').ok);
    const ic=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
    await ic.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:interview,tour:UI_TOUR_STORAGE_KEY});
    const ip=await ic.newPage(),ie=[];ip.on('pageerror',e=>ie.push(e.message));
    await ip.goto('http://127.0.0.1:8765/?world-read=qa',{waitUntil:'domcontentloaded'});await ip.locator('#loading').waitFor({state:'hidden',timeout:65000});
    const iphone=ip.locator('#career-phone-panel'),iroot=()=>ip.evaluate(()=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()));
    await ip.locator('#career-phone-toggle').tap();assert.equal(await iphone.locator('.phone-device-r2').getAttribute('data-route'),'work');
    assert.equal(await iphone.locator('[data-work-section="resume"]').getAttribute('aria-pressed'),'true');
    assert.ok(await iphone.locator('.phone-platform-back').isDisabled());assert.ok(await iphone.locator('.phone-platform-home').isDisabled());
    const activeInterview=await iroot();assert.equal(activeInterview.paused,false);
    await iphone.locator('.career-phone-app-tab[data-app="finance"]').tap();await iphone.locator('.career-phone-app-tab[data-app="food"]').tap();
    assert.equal(await iphone.locator('.phone-device-r2').getAttribute('data-route'),'work');const frozen=await iroot();assert.equal(frozen.minutes,activeInterview.minutes);assert.deepEqual(frozen.recruitmentSystem.byResident.alex.interview.answers,[]);
    const answer=INTERVIEW_QUESTIONS_BY_CAREER.editorial[0].answers[0];await iphone.getByRole('button',{name:answer.text,exact:true}).tap();
    assert.deepEqual((await iroot()).recruitmentSystem.byResident.alex.interview.answers,[answer.id]);
    await iphone.locator('.career-phone-x').tap();assert.ok(await iphone.isHidden());await ip.locator('#career-phone-toggle').tap();
    assert.match(await iphone.locator('.career-phone-body').innerText(),/Вопрос 2 из 3/);assert.deepEqual((await iroot()).recruitmentSystem.byResident.alex.interview.answers,[answer.id]);
    assert.deepEqual(ie,[]);await ic.close();
  }
  console.log('PHONE-PLATFORM-R1 real dual-viewport WebGL and calls PASS; iPhone device QA deferred');
}finally{await browser.close();}
