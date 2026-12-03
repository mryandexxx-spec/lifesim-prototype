/** Actual native V1 writer and document fence, no private/user saves. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_SAVE_SHA);
const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));
setHouseholdAutonomy(seed,false);
const raw=JSON.stringify(seed),key=SAVE_KEY,url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
const browser=await webkit.launch(),errors=[];
const readStatus=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
const bytes=p=>p.evaluate(k=>localStorage.getItem(k),key);
async function tap(p,selector){const l=p.locator(selector);await l.waitFor({state:'visible'});const n=await p.evaluate(()=>window.__trustedSaveTaps);await l.tap();assert.ok(await p.evaluate(n=>window.__trustedSaveTaps>n,n));}
async function menu(p){if(!await p.locator('#save-btn').isVisible())await tap(p,'#view-toggle');}
async function boot({activation=false}={}){
 const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await c.addInitScript(({key,raw,tour})=>{if(location.protocol!=='http:'||window.top!==window)return;if(!sessionStorage.getItem('world-save-seeded')){if(localStorage.getItem(key)===null)localStorage.setItem(key,raw);sessionStorage.setItem('world-save-seeded','1');}window.__worldSaveAtBoot=localStorage.getItem(key);localStorage.setItem(tour,'done');window.__trustedSaveTaps=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__trustedSaveTaps++;},true);},{key,raw,tour:UI_TOUR_STORAGE_KEY});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto(activation?'http://127.0.0.1:8765/?world-read=qa':url,{waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
 assert.equal((await readStatus(p)).locked,false);assert.equal((await readStatus(p)).adopted,true);
 assert.equal(await p.locator('#save-uncertainty').isVisible(),false);
 return {c,p};
}
// Capture-phase fault only during the actual user event. No synthetic app
// callback or arbitrary writer exposed. getItem/ setItem instrumentation
// reports calls on the existing V1 key; retain native storage for assertions.
async function arm(p,selector,fault){
 await p.evaluate(({selector,fault,key})=>{
  const listener=e=>{if(!e.target.closest?.(selector))return;document.removeEventListener('click',listener,true);
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem,report={reads:0,writes:0,ms:0};let attempted=false,start=performance.now();
   Storage.prototype.getItem=function(k){if(k===key){report.reads++;if(attempted&&fault==='readback-denied')throw Error('test readback unavailable');}return get.call(this,k);};
   Storage.prototype.setItem=function(k,v){if(k!==key)return set.call(this,k,v);report.writes++;attempted=true;if(fault==='quota')throw new DOMException('test quota','QuotaExceededError');set.call(this,k,v);if(fault==='after-throw')throw Error('test post-write wrapper');};
   window.__saveTestEnd=()=>{Storage.prototype.getItem=get;Storage.prototype.setItem=set;report.ms=performance.now()-start;delete window.__saveTestEnd;return report;};
  };document.addEventListener('click',listener,true);
 },{selector,fault,key});
}
const finish=p=>p.evaluate(()=>window.__saveTestEnd());
async function warningVisible(p){
 const l=p.locator('#save-uncertainty');assert.ok(await l.isVisible(),'persistent uncertainty indicator');assert.match(await l.innerText(),/Запись заблокирована.*Перезагрузите/s);
 const b=await l.boundingBox(),v=p.viewportSize();assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.width<=v.width+1&&b.y+b.height<=v.height+1,'indicator fits viewport');
}
async function fenced(p){
 const state=await readStatus(p);assert.ok(state.v1WriteUncertain&&state.locked&&!state.adopted);
 const r=await p.evaluate(()=>__LifeSimWorldReadQA.read());assert.deepEqual(r,{ok:false,reason:'read-session-not-adopted'});
 await warningVisible(p);
 const before=await bytes(p);
 await p.evaluate(k=>{const set=Storage.prototype.setItem;window.__fenceWrites=0;Storage.prototype.setItem=function(key,value){if(key===k||key===k+'.population-v1')window.__fenceWrites++;return set.call(this,key,value);};window.__stopFence=()=>{Storage.prototype.setItem=set;return window.__fenceWrites;};},key);
 // A later real ordinary notification must not replace the persistent warning.
 const peer=state.selected==='alex'?'mira':'alex';await tap(p,'#pick-'+peer);assert.match(await p.locator('#toast').innerText(),/Выбран житель/);await warningVisible(p);
 await p.waitForTimeout(2800);await warningVisible(p);
 await menu(p);await tap(p,'#save-btn');await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 await menu(p);await tap(p,'#reset-btn');await menu(p);
 await p.locator('#backup-file').setInputFiles({name:'second.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 assert.equal(await p.locator('#backup-review[open]').count(),0);
 await menu(p);await tap(p,'#menu-cas-create-btn');assert.equal(await p.locator('#cas-create-dialog[open]').count(),0);
 await warningVisible(p);
 assert.equal(await p.evaluate(()=>window.__stopFence()),0,'no second V1 or registry write');
 assert.equal(await bytes(p),before);return before;
}
try{
 {const {c,p}=await boot();try{
   await menu(p);const before=await bytes(p);await arm(p,'#save-btn','quota');await tap(p,'#save-btn');const fail=await finish(p);
   assert.equal(fail.writes,1);assert.equal(await bytes(p),before);assert.equal((await readStatus(p)).v1WriteUncertain,false);assert.ok((await readStatus(p)).adopted);assert.equal(await p.locator('#save-uncertainty').isVisible(),false);
   await menu(p);await arm(p,'#save-btn','none');await tap(p,'#save-btn');const pass=await finish(p);assert.equal(pass.writes,1);assert.ok(pass.reads>=2);assert.equal((await readStatus(p)).locked,false);assert.equal(await p.locator('#save-uncertainty').isVisible(),false);
   console.log('WORLD_SAVE_V1_RETRY',JSON.stringify({fail,pass}));
 }finally{await c.close();}}
 for(const fault of ['after-throw','readback-denied','backup','reset','activation']){
  const {c,p}=await boot({activation:fault==='activation'});try{
   // Distinct saved actor for a genuine reset candidate; activation uses
   // readback denial (even if pre-activation save bytes happen to match).
   if(fault==='reset')await tap(p,'#pick-mira');
   const before=await bytes(p);let report;
   if(fault==='backup'){
    const next=JSON.parse(before);next.minutes+=60;
    await menu(p);await p.locator('#backup-file').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(next))});
    await p.locator('#backup-review[open]').waitFor();await arm(p,'#backup-apply','after-throw');await tap(p,'#backup-apply');report=await finish(p);
    assert.equal(JSON.parse(await bytes(p)).minutes,next.minutes);
   }else if(fault==='reset'){
    await menu(p);await arm(p,'#reset-btn','after-throw');await tap(p,'#reset-btn');report=await finish(p);
    assert.equal(JSON.parse(await bytes(p)).selectedSim,'alex');assert.equal((await readStatus(p)).selected,'mira','live rollback is not durable rollback');
   }else if(fault==='activation'){
    await menu(p);await arm(p,'#menu-cas-create-btn','readback-denied');await tap(p,'#menu-cas-create-btn');
    await p.waitForFunction(()=>__LifeSimWorldReadQA.status().v1WriteUncertain===true,null,{timeout:15000});report=await finish(p);
    assert.equal(await p.evaluate(k=>localStorage.getItem(k+'.population-v1'),key),null,'no registry created');
    assert.equal(await p.locator('#cas-create-dialog[open]').count(),0);assert.match(await p.locator('#toast').innerText(),/перезагрузите/i);
   }else{
    // Native HUD selection changes the real V1 selectedSim and invokes save.
    // The alternate actor guarantees a distinct candidate for after-throw.
    const target=(await readStatus(p)).selected==='alex'?'mira':'alex';
    await arm(p,'#pick-'+target,fault);await tap(p,'#pick-'+target);report=await finish(p);
    assert.equal(JSON.parse(await bytes(p)).selectedSim,target);
   }
   assert.equal(report.writes,1);if(fault!=='activation')assert.notEqual(await bytes(p),before);
   const durable=await fenced(p);
   await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
   const recovered=await readStatus(p),expected=JSON.parse(durable),root=await p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
   assert.equal(await p.evaluate(()=>window.__worldSaveAtBoot),durable,'exact existing bytes before native boot, no fixture reseed');
   assert.equal(recovered.v1WriteUncertain,false);assert.equal(recovered.locked,false);assert.equal(recovered.adopted,true);assert.equal(recovered.selected,expected.selectedSim);
   if(fault==='activation')assert.ok(root.minutes>=expected.minutes,'ordinary running game may advance after boot');else assert.equal(root.minutes,expected.minutes,'native clock recovered from durable save');
   assert.equal(root.shop.credits,expected.shop.credits);assert.equal(await p.locator('#save-uncertainty').isVisible(),false);
   assert.ok((await p.evaluate(()=>__LifeSimWorldReadQA.read())).ok);
   console.log('WORLD_SAVE_V1_FENCE',JSON.stringify({fault,report,durableBytes:Buffer.byteLength(durable),bootBytesExact:true,recoveredMinutes:root.minutes,expectedMinutes:expected.minutes,recoveredSelected:recovered.selected,warningPersistent:true}));
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_SAVE_V1_PASS',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
