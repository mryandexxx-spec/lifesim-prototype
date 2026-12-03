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
async function boot(){
 const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await c.addInitScript(({key,raw,tour})=>{if(location.protocol!=='http:')return;if(localStorage.getItem(key)===null)localStorage.setItem(key,raw);localStorage.setItem(tour,'done');window.__trustedSaveTaps=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__trustedSaveTaps++;},true);},{key,raw,tour:UI_TOUR_STORAGE_KEY});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto(url,{waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
 assert.equal((await readStatus(p)).locked,false);assert.equal((await readStatus(p)).adopted,true);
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
async function fenced(p){
 const state=await readStatus(p);assert.ok(state.v1WriteUncertain&&state.locked&&!state.adopted);
 const r=await p.evaluate(()=>__LifeSimWorldReadQA.read());assert.deepEqual(r,{ok:false,reason:'read-session-not-adopted'});
 const before=await bytes(p);
 await p.evaluate(k=>{const set=Storage.prototype.setItem;window.__fenceWrites=0;Storage.prototype.setItem=function(key,value){if(key===k)window.__fenceWrites++;return set.call(this,key,value);};window.__stopFence=()=>{Storage.prototype.setItem=set;return window.__fenceWrites;};},key);
 await menu(p);await tap(p,'#save-btn');await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 await menu(p);await tap(p,'#reset-btn');await menu(p);
 await p.locator('#backup-file').setInputFiles({name:'second.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 assert.equal(await p.locator('#backup-review[open]').count(),0);
 assert.equal(await p.evaluate(()=>window.__stopFence()),0,'no second write');
 assert.equal(await bytes(p),before);return before;
}
try{
 {const {c,p}=await boot();try{
   await menu(p);const before=await bytes(p);await arm(p,'#save-btn','quota');await tap(p,'#save-btn');const fail=await finish(p);
   assert.equal(fail.writes,1);assert.equal(await bytes(p),before);assert.equal((await readStatus(p)).v1WriteUncertain,false);assert.ok((await readStatus(p)).adopted);
   await menu(p);await arm(p,'#save-btn','none');await tap(p,'#save-btn');const pass=await finish(p);assert.equal(pass.writes,1);assert.ok(pass.reads>=2);assert.equal((await readStatus(p)).locked,false);
   console.log('WORLD_SAVE_V1_RETRY',JSON.stringify({fail,pass}));
 }finally{await c.close();}}
 for(const fault of ['after-throw','readback-denied','backup']){
  const {c,p}=await boot();try{
   const before=await bytes(p);let report;
   if(fault==='backup'){
    const next=JSON.parse(before);next.minutes+=60;
    await menu(p);await p.locator('#backup-file').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(next))});
    await p.locator('#backup-review[open]').waitFor();await arm(p,'#backup-apply','after-throw');await tap(p,'#backup-apply');report=await finish(p);
    assert.equal(JSON.parse(await bytes(p)).minutes,next.minutes);
   }else{
    // Native HUD selection changes the real V1 selectedSim and invokes save.
    // The alternate actor guarantees a distinct candidate for after-throw.
    const target=(await readStatus(p)).selected==='alex'?'mira':'alex';
    await arm(p,'#pick-'+target,fault);await tap(p,'#pick-'+target);report=await finish(p);
    assert.equal(JSON.parse(await bytes(p)).selectedSim,target);
   }
   assert.equal(report.writes,1);assert.notEqual(await bytes(p),before);
   const durable=await fenced(p);
   await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
   assert.equal((await readStatus(p)).v1WriteUncertain,false);assert.equal((await readStatus(p)).locked,false);assert.equal((await readStatus(p)).selected,JSON.parse(durable).selectedSim);
   console.log('WORLD_SAVE_V1_FENCE',JSON.stringify({fault,report,durableBytes:Buffer.byteLength(durable)}));
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_SAVE_V1_PASS',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
