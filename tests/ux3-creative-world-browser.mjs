import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium,webkit} from 'playwright';
import {newHousehold} from '../src/household.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const engine=process.argv[2];assert.ok(['chromium','webkit'].includes(engine));
const dir='artifacts/ux3-i4',url='http://127.0.0.1:8765/';
mkdirSync(dir,{recursive:true});
const sha=v=>createHash('sha256').update(v).digest('hex');
const seed=newHousehold('2026-11-26');
seed.paused=seed.otherSim.paused=true;seed.autonomy.enabled=seed.otherSim.autonomy.enabled=false;
const pose=findMarketPlacement(seed.world.furniture,seed.shop,'easel.starter');
assert.ok(pose);const bought=buyMarketItem(seed.world.furniture,seed.shop,'easel.starter',pose);
assert.ok(bought.ok);seed.world.furniture=bought.world;seed.shop=bought.shop;
const easel=seed.world.furniture.instances.find(x=>x.instanceId===bought.instanceId);
assert.ok(easel);
const work=(id,ownerId,contentId,location,extra={})=>({id,ownerId,easelInstanceId:bought.instanceId,contentId,seed:123,quality:50,createdAt:seed.minutes,kind:'artwork',location,...extra});
const ownId='work:ux3-studio',otherOwn='work:ux3-inventory',peerId='work:ux3-peer';
seed.createdWorks=[work(ownId,'alex','painting.hills','studio',{origin:{x:easel.x,z:easel.z,yaw:easel.yaw}}),work(otherOwn,'alex','painting.garden','inventory')];
seed.otherSim.createdWorks=[work(peerId,'mira','painting.city','wall',{wallSlot:0})];
const report={engine,head:execFileSync('git',['rev-parse','HEAD']).toString().trim(),tree:execFileSync('git',['rev-parse','HEAD^{tree}']).toString().trim(),fixtureSha256:sha(JSON.stringify(seed)),source:Object.fromEntries(['src/game.js','index.html','styles.css'].map(p=>[p,sha(readFileSync(p))])),cells:[],status:'OPEN',notes:['Actual runtime, matched seed and scene. Baseline native select changes emulated via selectOption, not counted as physical touches. QA helper camera/point only. No human/physical or gameplay completion claim.']};
const flush=()=>writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
const browser=await(engine==='webkit'?webkit.launch({headless:true}):chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}));
const hashServed=async()=>Object.fromEntries(await Promise.all(Object.keys(report.source).map(async p=>[p,sha(Buffer.from(await(await fetch(url+p,{cache:'no-store'})).arrayBuffer()))])));
const state=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
const expectSame=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));
let ctx;
try{
 expectSame(await hashServed(),report.source);report.before=true;
 for(const [width,height] of [[390,844],[320,568]]){
  for(const candidate of width===390?[false,true]:[true,false]){
   const tag=width+'x'+height+'-'+(candidate?'candidate':'baseline');
   const cell={tag,width,height,candidate,steps:[],status:'OPEN',errors:[],captures:[]};report.cells.push(cell);flush();
   ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1});
   await ctx.addInitScript(({key,record,tour})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));
    localStorage.setItem(tour,'done');window.ux3Touches=[];
    for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>{
     if(e.isTrusted)window.ux3Touches.push({type,x:e.clientX,y:e.clientY,id:e.target.closest?.('[id]')?.id||'',target:e.target.closest?.('button')?.textContent?.trim().slice(0,100)||e.target.tagName,t:performance.now()});
    },true);
   },{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
   const page=await ctx.newPage();page.setDefaultTimeout(4500);page.on('pageerror',e=>cell.errors.push(e.message));page.on('crash',()=>cell.errors.push('crash'));
   const record=(name,detail={})=>{cell.steps.push({name,...detail});flush()};
   async function snap(name,selector=null){
    const file=tag+'-'+name+'.png';await page.screenshot({path:dir+'/'+file,scale:'css'});
    const geometry=await page.evaluate(sel=>{
     const root=document.documentElement,view={w:innerWidth,h:innerHeight};
     const el=sel?document.querySelector(sel):null,r=el?.getBoundingClientRect();
     const hit=r?document.elementFromPoint(r.x+r.width/2,r.y+r.height/2):null;
     return {viewport:view,root:{w:root.scrollWidth,h:root.scrollHeight},target:r?{w:r.width,h:r.height,x:r.x,y:r.y,inside:r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,hit:!!hit&&(hit===el||el.contains(hit))}:null};
    },selector);
    cell.captures.push({file,...geometry});flush();
   }
   async function tap(sel){const loc=page.locator(sel);assert.equal(await loc.count(),1,sel);await loc.tap();record('tap',{selector:sel})}
   async function focusObject(){
    for(const yaw of [0,90,180,270,45,135,225,315]){
     const pt=await page.evaluate(({id,yaw})=>{window.__LifeSimFocusObjectQA?.(id,yaw);return window.__LifeSimObjectTapQA?.(id)}, {id:bought.instanceId,yaw});
     if(pt){await page.touchscreen.tap(pt.x,pt.y);record('easel-ray',{yaw,pt});return}
    }
    throw Error('PRECONDITION: actual easel point unavailable');
   }
   async function focusArt(id){
    for(const yaw of [0,90,180,270,45,135,225,315]){
     const pt=await page.evaluate(({id,yaw})=>window.__LifeSimArtworkTapQA?.(id,yaw),{id,yaw});
     if(pt){await page.touchscreen.tap(pt.x,pt.y);record('artwork-ray',{id,yaw,pt});return}
    }
    throw Error('PRECONDITION: actual artwork point unavailable '+id);
   }
   try{
    await page.goto(url+'?furniture=qa&garden-start-paused=1'+(candidate?'&ux3=creative':''),{waitUntil:'domcontentloaded'});
    await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
    const initial=await state(page);
    if(initial.paused!==true||initial.minutes!==seed.minutes)throw Error('PRECONDITION: persisted QA pause/time mismatch '+JSON.stringify({paused:initial.paused,minutes:initial.minutes,expected:seed.minutes}));
    record('matched-start-paused',{paused:initial.paused,minutes:initial.minutes});assert.ok(initial.artMarket);assert.equal(initial.shop.credits,seed.shop.credits);
    assert.ok(initial.createdWorks.find(w=>w.id===ownId));assert.ok(initial.createdWorks.find(w=>w.id===otherOwn));assert.ok(initial.otherSim.createdWorks.find(w=>w.id===peerId));
    await focusObject();await page.locator('#action-sheet').waitFor({state:'visible'});
    if(candidate){
     assert.equal(await page.locator('#ux3-creative-choices').isVisible(),true);
     assert.equal(await page.locator('[data-ux3-theme="painting.garden"]').isEnabled(),true);
     await tap('[data-ux3-mode="speculative"]');
     assert.match(await page.locator('#ux3-creative-quote').innerText(),/20 кр./);
     await tap('[data-ux3-mode="practice"]');await tap('[data-ux3-theme="painting.garden"]');
     assert.equal(await page.locator('[data-ux3-theme="painting.garden"]').getAttribute('aria-pressed'),'true');
    }else{
     assert.equal(await page.locator('#ux3-creative-choices').isVisible(),false);
     await page.locator('#painting-mode-select').selectOption('speculative');
     assert.match(await page.locator('#painting-mode-note').innerText(),/20 кр./);
     await page.locator('#painting-mode-select').selectOption('practice');
     await page.locator('#painting-theme-select').selectOption('painting.garden');
     record('native-picker-emulated',{mode:'practice',theme:'painting.garden'});
    }
    await snap('choice','#action-button');
    await tap('#close-action');const cancelled=await state(page);
    expectSame(cancelled.actionQueues,initial.actionQueues);assert.equal(cancelled.shop.credits,initial.shop.credits);
    record('cancel-no-command-no-debit');
    await focusObject();
    if(candidate)await tap('[data-ux3-theme="painting.garden"]');
    else{await page.locator('#painting-theme-select').selectOption('painting.garden');record('native-picker-emulated',{theme:'painting.garden'})}
    await tap('#action-button');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).actionQueues.byResident.alex.some(x=>x.contentId==='painting.garden'),SAVE_KEY);
    const queued=await state(page);assert.equal(queued.paused,true);assert.equal(queued.minutes,initial.minutes);const cmd=queued.actionQueues.byResident.alex.find(x=>x.contentId==='painting.garden');
    assert.equal(cmd.paintMode,'practice');assert.equal(cmd.paintExpectedPrice,0);assert.equal(cmd.targetInstanceId,bought.instanceId);
    assert.equal(queued.shop.credits,initial.shop.credits);assert.equal(queued.actionQueues.byResident.mira.length,0);
    record('queued-exact-actor-target-no-debit',{cmd});await snap('queued');
    await focusArt(ownId);
    let store;
    if(candidate){
     await page.locator('#ux3-work-context').waitFor({state:'visible'});
     assert.equal(await page.locator('#ux3-work-context').getAttribute('data-work-id'),ownId);
     assert.equal(await page.locator('#ux3-work-context').getAttribute('data-owner-id'),'alex');
     assert.equal(await page.locator('#mind-panel').isVisible(),false);
     assert.equal(await page.locator('#ux3-work-context .skill-work').count(),1);
     store='#ux3-work-context button:has-text("В инвентарь")';
    }else{
     assert.equal(await page.locator('#mind-panel').isVisible(),true);
     assert.equal(await page.locator('#ux3-work-context').isVisible(),false);
     assert.equal(await page.locator('#mind-painting-works .skill-work').count(),2);
     store='#mind-painting-works .skill-work:has-text("Долина ветров") button:has-text("В инвентарь")';
    }
    await snap('work-before');await tap(store);
    await page.waitForFunction(({k,id})=>JSON.parse(localStorage.getItem(k)).createdWorks.find(x=>x.id===id)?.location==='inventory',{k:SAVE_KEY,id:ownId});
    const stored=await state(page);assert.equal(stored.shop.credits,initial.shop.credits);
    expectSame(stored.createdWorks.find(w=>w.id===otherOwn),initial.createdWorks.find(w=>w.id===otherOwn));
    expectSame(stored.otherSim.createdWorks,initial.otherSim.createdWorks);assert.equal(stored.selectedSim,'alex');
    assert.equal(stored.createdWorks.length,2);
    record('stored-exact-work-only');
    if(candidate){
     assert.equal(await page.locator('#ux3-work-context').getAttribute('data-work-id'),ownId);
     assert.match(await page.locator('#ux3-work-context').innerText(),/Продать/);await snap('work-continuation');
     await tap('#close-action');
    }else{await snap('portfolio-continuation');await tap('#mind-close')}
    cell.status='OBSERVED';
    // Pre-allocated held-out foreign owner, no forced camera or actor switch by UI.
    try{
     await focusArt(peerId);
     if(candidate){
      await page.locator('#ux3-work-context').waitFor({state:'visible'});
      assert.equal(await page.locator('#ux3-work-context').getAttribute('data-work-id'),peerId);
      assert.equal(await page.locator('#ux3-work-context .skill-work-actions button').count(),0);
      assert.match(await page.locator('#action-recipient').innerText(),/Только просмотр/);
     }else{
      await page.locator('#mind-panel').waitFor({state:'visible'});
      assert.equal(await page.locator('#mind-painting-works .skill-work-actions button').count(),0);
     }
     assert.equal((await state(page)).selectedSim,'alex');expectSame((await state(page)).otherSim.createdWorks,initial.otherSim.createdWorks);
     await snap('foreign-work');cell.heldout='OBSERVED';
    }catch(e){cell.heldout=String(e).includes('PRECONDITION:')?'OPEN':'FAIL';cell.heldoutError=String(e);if(cell.heldout==='FAIL')cell.status='FAIL'}
   }catch(e){cell.status=String(e).includes('PRECONDITION:')?'OPEN':'FAIL';cell.error=String(e.stack||e);try{await snap('error')}catch{}}
   cell.touches=await page.evaluate(()=>window.ux3Touches).catch(()=>[]);
   if(cell.errors.length)cell.status='FAIL';
   console.log('I4_CELL '+JSON.stringify({tag,status:cell.status,heldout:cell.heldout,steps:cell.steps.length,trusted:cell.touches.filter(x=>x.type==='pointerdown').length,error:cell.error,heldoutError:cell.heldoutError,errors:cell.errors}));
   await ctx.close();ctx=null;flush();
  }
 }
 expectSame(await hashServed(),report.source);report.after=true;
 report.status='RECORDED';console.log('I4_SUMMARY '+JSON.stringify({engine,cells:report.cells.map(c=>({tag:c.tag,status:c.status,heldout:c.heldout})),fixture:report.fixtureSha256,head:report.head}));
 if(report.cells.some(c=>c.status==='FAIL'))process.exitCode=1;
}catch(e){report.status='BLOCKED';report.error=String(e.stack||e);console.error(report.error);process.exitCode=1}
finally{if(ctx)await ctx.close();await browser.close();flush()}
