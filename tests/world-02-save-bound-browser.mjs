/** Actual city session faults and ready-gated native cutover on assembled mobile WebKit. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
const {readStoredPair}=await createNativeStorageReader();
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_BOUND_SHA);
const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));setHouseholdAutonomy(seed,false);
const raw=JSON.stringify(seed),key=SAVE_KEY,bound=key+'.population-v1',url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
const makeStorage=(source,outer=null)=>{const m=new Map([[key,source]]);if(outer!==null)m.set(bound,outer);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const storage=makeStorage(raw),initial=openIndependentStorageSession(storage,key,bound);assert.equal(initial.status,'ready',initial.reason);assert.equal(initial.write().ok,true);
const checkpoint=storage.getItem(bound),browser=await webkit.launch(),errors=[];
const status=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
const bytes=p=>p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
async function tap(p,selector){const l=p.locator(selector);await l.waitFor({state:'visible'});const n=await p.evaluate(()=>window.__boundTaps);await l.tap();assert.ok(await p.evaluate(n=>window.__boundTaps>n,n));}
async function menu(p){if(!await p.locator('#save-btn').isVisible())await tap(p,'#view-toggle');}
async function boot(migrationFault=false){
 const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await c.addInitScript(s=>{if(location.protocol!=='http:'||window.top!==window)return;
  if(!sessionStorage.getItem('bound-seeded')){localStorage.setItem(s.key,s.raw);if(s.checkpoint!==null)localStorage.setItem(s.bound,s.checkpoint);sessionStorage.setItem('bound-seeded','1');}
  window.__boundAtBoot=[localStorage.getItem(s.key),localStorage.getItem(s.bound)];localStorage.setItem(s.tour,'done');window.__boundTaps=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__boundTaps++;},true);
  if(s.migrationFault&&!sessionStorage.getItem('city-cutover-fault-fired')){
   const set=Storage.prototype.setItem;let writes=0,sourceWrites=0;
   Storage.prototype.setItem=function(k,v){
    if(k===s.key&&this===localStorage)sourceWrites++;
    if(k===s.bound&&this===localStorage){
     writes++;sessionStorage.setItem('city-cutover-fault-fired','1');
     set.call(this,k,v);throw Error('test initial city cutover post-write');
    }
    return set.call(this,k,v);
   };
   window.__migrationEnd=()=>{Storage.prototype.setItem=set;delete window.__migrationEnd;return {writes,sourceWrites};};
  }
 },{key,bound,raw,checkpoint:migrationFault?null:checkpoint,migrationFault,tour:UI_TOUR_STORAGE_KEY});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto(url,{waitUntil:'domcontentloaded'});
 if(migrationFault){
  await p.locator('#city-save-recovery').waitFor({state:'visible',timeout:110000});
  const state=await status(p);assert.equal(state.ready,false);assert.equal(state.locked,true);assert.equal(state.adopted,false);
 }else{
  await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
  assert.equal((await status(p)).locked,false);assert.equal((await status(p)).adopted,true);
  assert.equal(await p.locator('#save-uncertainty').isVisible(),false);
  assert.equal(readStoredPair(...await bytes(p)).format,'city','native bound ingress adopts city');
 }
 return {c,p};
}
async function arm(p,selector,fault){
 await p.evaluate(({selector,fault,bound})=>{
  const listener=e=>{if(selector&&!e.target.closest?.(selector))return;if(selector)document.removeEventListener('click',listener,true);
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem,report={reads:0,writes:0,ms:0};let attempted=false,start=performance.now();
   Storage.prototype.getItem=function(k){if(k===bound){report.reads++;if(attempted&&fault==='denied')throw Error('test readback denied');}return get.call(this,k);};
   Storage.prototype.setItem=function(k,v){if(k!==bound)return set.call(this,k,v);report.writes++;attempted=true;if(fault==='quota')throw new DOMException('test quota','QuotaExceededError');if(fault==='noop')return;set.call(this,k,v);if(fault==='after-throw')throw Error('test post-write wrapper');};
   window.__boundEnd=()=>{Storage.prototype.getItem=get;Storage.prototype.setItem=set;report.ms=performance.now()-start;delete window.__boundEnd;return report;};
  };if(selector)document.addEventListener('click',listener,true);else listener(null);
 },{selector,fault,bound});
}
const finish=p=>p.evaluate(()=>window.__boundEnd());
async function warning(p){const l=p.locator('#save-uncertainty');assert.ok(await l.isVisible());assert.match(await l.innerText(),/Запись заблокирована.*Перезагрузите/s);assert.equal(await p.locator('dialog:modal').count(),0,'global warning is not behind a native dialog');}
async function recoveryWarning(p){
 const l=p.locator('.city-recovery-dialog:modal #city-recovery-uncertainty');
 assert.equal(await l.count(),1);assert.ok(await l.isVisible());assert.match(await l.innerText(),/Запись заблокирована.*Перезагрузите/s);
 assert.equal(await p.locator('#save-uncertainty').count(),1,'canonical alert keeps its unique ID');
 assert.equal(await l.locator('[data-save-recovery]').count(),0,'recovery does not contain its own entry control');
 const canonical=await p.locator('#save-uncertainty').evaluate(n=>[n.querySelector('strong')?.textContent,n.querySelector('span')?.textContent]);
 assert.deepEqual(await l.evaluate(n=>[n.querySelector('strong')?.textContent,n.querySelector('span')?.textContent]),canonical);
 const view=await l.evaluate(n=>{
  const d=n.closest('dialog'),a=n.getBoundingClientRect(),b=d.getBoundingClientRect(),close=d.querySelector('#city-recovery-close').getBoundingClientRect();
  return {role:n.getAttribute('role'),inline:n.classList.contains('save-uncertainty-inline'),focused:document.activeElement===n,
   described:d.getAttribute('aria-describedby'),exportDescribed:d.querySelector('#city-recovery-export').getAttribute('aria-describedby'),
   within:a.width>0&&a.height>0&&a.top>=b.top&&a.bottom<=b.bottom&&a.left>=b.left&&a.right<=b.right,
   overflow:document.documentElement.scrollWidth>innerWidth+1,close:{w:close.width,h:close.height}};
 });
 assert.equal(view.role,'alert');assert.equal(view.inline,true);assert.equal(view.focused,true,'uncertainty receives accessible focus in the top-layer modal');
 assert.equal(view.described,'city-recovery-uncertainty');assert.equal(view.exportDescribed,'city-recovery-uncertainty');
 assert.equal(view.within,true,'inline warning is visible inside recovery');assert.equal(view.overflow,false);
 assert.ok(view.close.w>=43.5&&view.close.h>=43.5,'recovery close has a 44px touch target');
}
async function closeRecoveryWarning(p){
 await recoveryWarning(p);const before=await bytes(p);
 await p.evaluate(({key,bound})=>{
  const set=Storage.prototype.setItem;let writes=0;
  Storage.prototype.setItem=function(k,v){if(this===localStorage&&(k===key||k===bound))writes++;return set.call(this,k,v);};
  window.__boundRecoveryEnd=()=>{Storage.prototype.setItem=set;delete window.__boundRecoveryEnd;return writes;};
 },{key,bound});
 await tap(p,'#city-recovery-close');await p.locator('.city-recovery-dialog').waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>window.__boundRecoveryEnd()),0,'closing recovery cannot write or retry');
 assert.deepEqual(await bytes(p),before);const s=await status(p);
 assert.ok(s.boundWriteUncertain&&s.locked&&!s.adopted,'closing recovery retains the writer and reader fence');
}
async function inlineWarning(p){
 const l=p.locator('#cas-create-dialog:modal .save-uncertainty-inline');assert.equal(await l.count(),1);assert.ok(await l.isVisible());assert.match(await l.innerText(),/Запись заблокирована.*Перезагрузите/s);
 assert.ok(await l.evaluate(n=>{const a=n.getBoundingClientRect(),d=n.closest('dialog').getBoundingClientRect();return a.width>0&&a.height>0&&a.top>=d.top&&a.bottom<=d.bottom&&a.left>=d.left&&a.right<=d.right;}),'inline alert lies within top-layer dialog');
}
async function fenced(p){
 const s=await status(p);assert.ok(s.boundWriteUncertain&&s.locked&&!s.adopted);if(s.sessionLocked!==null)assert.equal(s.sessionLocked,true);
 assert.deepEqual(await p.evaluate(()=>__LifeSimWorldReadQA.read()),{ok:false,reason:'read-session-not-adopted'});await warning(p);
 const before=await bytes(p);
 await p.evaluate(({key,bound})=>{const set=Storage.prototype.setItem;let writes=0;Storage.prototype.setItem=function(k,v){if(k===key||k===bound)writes++;return set.call(this,k,v);};window.__stopBound=()=>{Storage.prototype.setItem=set;return writes;};},{key,bound});
 await tap(p,'#save-uncertainty [data-save-recovery]');await closeRecoveryWarning(p);await warning(p);
 await tap(p,'#pick-'+(s.selected==='alex'?'mira':'alex'));await warning(p);await p.waitForTimeout(2800);await warning(p);
 await menu(p);await tap(p,'#save-btn');await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 await menu(p);await tap(p,'#reset-btn');await menu(p);await p.locator('#backup-file').setInputFiles({name:'second.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 assert.equal(await p.locator('#backup-review[open]').count(),0);
 await menu(p);await tap(p,'#menu-cas-create-btn');assert.equal(await p.locator('#cas-create-dialog[open]').count(),0);
 assert.equal(await p.evaluate(()=>window.__stopBound()),0);assert.deepEqual(await bytes(p),before);await warning(p);return before;
}
try{
 {const {c,p}=await boot();try{
   const before=await bytes(p);await arm(p,'#pick-mira','quota');await tap(p,'#pick-mira');const fail=await finish(p);
   assert.equal(fail.writes,1);assert.deepEqual(await bytes(p),before);assert.equal((await status(p)).locked,false);assert.equal(await p.locator('#save-uncertainty').isVisible(),false);
   await menu(p);await arm(p,'#save-btn','none');await tap(p,'#save-btn');const retry=await finish(p);assert.equal(retry.writes,1);assert.notEqual((await bytes(p))[1],before[1]);assert.equal((await status(p)).locked,false);console.log('WORLD_BOUND_RETRY',JSON.stringify({fail,retry}));
 }finally{await c.close();}}
 for(const scenario of ['after-throw','denied','noop','backup','reset','cas-entry','cas-open','backup-open']){
  const {c,p}=await boot();try{
   if(scenario==='reset')await tap(p,'#pick-mira');
   const before=await bytes(p);let report;
   if(['cas-entry','backup-open'].includes(scenario)){
    await arm(p,'#pick-mira','quota');await tap(p,'#pick-mira');assert.equal((await finish(p)).writes,1);
    assert.deepEqual(await bytes(p),before);assert.equal((await status(p)).locked,false);
   }
   if(scenario==='cas-entry'){
    await menu(p);await arm(p,'#menu-cas-create-btn','after-throw');await tap(p,'#menu-cas-create-btn');report=await finish(p);
    assert.equal(await p.locator('#cas-create-dialog[open]').count(),0);await closeRecoveryWarning(p);await warning(p);
   }else if(scenario==='cas-open'){
    await menu(p);await tap(p,'#menu-cas-create-btn');await p.locator('#cas-create-dialog[open]').waitFor();
    await tap(p,'#cas-profile-mira');await arm(p,'#cas-evict-mira','after-throw');await tap(p,'#cas-evict-mira');report=await finish(p);
    assert.equal((await status(p)).locked,true);await closeRecoveryWarning(p);await inlineWarning(p);
    await p.waitForTimeout(2800);await inlineWarning(p);
    await tap(p,'#cas-create-dialog button[aria-label="Закрыть редактор"]');await p.locator('#cas-create-dialog[open]').waitFor({state:'hidden'});await warning(p);
   }else if(scenario==='backup-open'){
    const shifted=JSON.parse(raw);shifted.minutes+=60;const next=loadHousehold(shifted);
    await menu(p);await p.locator('#backup-file').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(next))});
    await p.locator('#backup-review[open]').waitFor();
    const previewRoot=await p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes())),previewBytes=await bytes(p);
    await arm(p,null,'after-throw');await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));await p.waitForTimeout(300);
    const suspended=await finish(p);
    assert.equal(suspended.writes,0,'portable preview suspends pagehide/autosave writes');
    assert.deepEqual(await bytes(p),previewBytes);
    assert.deepEqual(await p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes())),previewRoot,'portable preview pauses the runtime without changing native pause');
    assert.equal(await p.locator('#backup-review[open]').count(),1);assert.equal((await status(p)).locked,false);
    await tap(p,'#backup-cancel');assert.equal(await p.locator('#backup-review[open]').count(),0);
    await arm(p,null,'after-throw');await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));report=await finish(p);
    await closeRecoveryWarning(p);await warning(p);
    console.log('WORLD_BOUND_PREVIEW_SUSPENDED',JSON.stringify({writes:suspended.writes,cancelled:true,nativePauseUnchanged:true}));
   }else if(scenario==='backup'){
    const shifted=JSON.parse(raw);shifted.minutes+=60;const next=loadHousehold(shifted);await menu(p);await p.locator('#backup-file').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(next))});await p.locator('#backup-review[open]').waitFor();await arm(p,'#backup-apply','after-throw');await tap(p,'#backup-apply');report=await finish(p);
   }else if(scenario==='reset'){
    await menu(p);await arm(p,'#reset-btn','after-throw');await tap(p,'#reset-btn');report=await finish(p);assert.equal((await status(p)).selected,'mira');
   }else{
    await arm(p,'#pick-mira',scenario);await tap(p,'#pick-mira');report=await finish(p);
   }
   assert.equal(report.writes,1);
   if(!['cas-entry','cas-open','backup-open'].includes(scenario))await closeRecoveryWarning(p);
   const saved=await fenced(p);
   assert.equal(saved[0],before[0],'preserved original source');
   if(scenario==='noop')assert.equal(saved[1],before[1]);else assert.notEqual(saved[1],before[1]);
   const expected=readStoredPair(...saved);assert.equal(expected.format,'city');
   if(scenario==='backup')assert.equal(expected.root.minutes,540);
   if(scenario==='reset'||scenario==='noop')assert.equal(expected.root.selectedSim,'alex');
   if(['after-throw','denied','cas-entry','backup-open'].includes(scenario))assert.equal(expected.root.selectedSim,'mira');
   if(scenario==='cas-open')assert.equal(expected.root.linksByResident.mira.dwellingId,null);
   await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
   assert.deepEqual(await p.evaluate(()=>window.__boundAtBoot),saved);const s=await status(p),root=await p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
   assert.equal(s.boundWriteUncertain,false);assert.equal(s.locked,false);assert.equal(s.adopted,true);assert.equal(s.selected,expected.root.selectedSim);
   assert.equal(root.minutes,expected.root.minutes);
   if(scenario==='cas-open')assert.equal(root.linksByResident.mira.dwellingId,null);
   assert.equal(root.shop.credits,expected.root.shop.credits);assert.equal((await bytes(p))[0],saved[0]);assert.equal(await p.locator('#save-uncertainty').isVisible(),false);
   console.log('WORLD_BOUND_FENCE',JSON.stringify({scenario,report,sourceBytes:Buffer.byteLength(saved[0]),boundBytes:Buffer.byteLength(saved[1]),bootExact:true,minutes:root.minutes,selected:s.selected}));
  }finally{await c.close();}
 }
 // The first technical cutover is automatic, so its fault must be armed
 // before boot. No CAS gesture or alternate activation flag is involved.
 {const {c,p}=await boot(true);try{
   const report=await p.evaluate(()=>window.__migrationEnd()),saved=await bytes(p);
   assert.equal(report.writes,1);assert.equal(report.sourceWrites,0);
   assert.deepEqual(await p.evaluate(()=>window.__boundAtBoot),[raw,null]);
   assert.equal(saved[0],raw);assert.notEqual(saved[1],null);
   const expected=readStoredPair(...saved);assert.equal(expected.format,'city');
   assert.equal((await status(p)).ready,false);assert.equal((await status(p)).adopted,false);
   await p.evaluate(({key,bound})=>{
    const set=Storage.prototype.setItem;let writes=0;
    Storage.prototype.setItem=function(k,v){if(k===key||k===bound)writes++;return set.call(this,k,v);};
    window.__cutoverFenceEnd=()=>{Storage.prototype.setItem=set;delete window.__cutoverFenceEnd;return writes;};
    document.querySelector('#save-btn')?.click();document.querySelector('#reset-btn')?.click();
    document.querySelector('#pick-mira')?.click();window.dispatchEvent(new Event('pagehide'));
   },{key,bound});
   await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>window.__cutoverFenceEnd()),0);
   assert.deepEqual(await bytes(p),saved,'uncertain initial cutover cannot tick, retry or rewrite');
   assert.ok(await p.locator('#city-save-recovery').isVisible());
   await p.reload({waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
   assert.deepEqual(await p.evaluate(()=>window.__boundAtBoot),saved);
   const state=await status(p),live=await p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
   assert.equal(state.locked,false);assert.equal(state.adopted,true);
   assert.equal(live.minutes,expected.root.minutes);assert.equal(live.shop.credits,expected.root.shop.credits);
   assert.equal((await bytes(p))[0],raw);
   console.log('WORLD_BOUND_FENCE',JSON.stringify({scenario:'activation',report,automaticReadyCutover:true,zeroWritesAfterFence:true,bootExact:true}));
  }finally{await c.close();}}
 assert.deepEqual(errors,[]);console.log('WORLD_BOUND_PASS',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
