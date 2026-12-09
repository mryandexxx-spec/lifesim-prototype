/** Common production save lease in actual assembled WebKit, not mock tabs. */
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
const key=SAVE_KEY,bound=key+'.population-v1',raw=JSON.stringify(seed),lease='lifesim:'+bound;
const memory=new Map([[key,raw]]),s=openIndependentStorageSession({getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},key,bound);assert.equal(s.status,'ready');assert.equal(s.write().ok,true);
const browser=await webkit.launch(),errors=[];
const url='http://127.0.0.1:8765/?world-read=qa',paused=url+'&furniture=qa&garden-start-paused=1';
const read=p=>p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
const status=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
async function context(outer=null,unsupported=false){
 const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await c.addInitScript(({key,bound,raw,outer,tour,unsupported})=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  if(!localStorage.getItem('test-save-lease-seeded')){localStorage.setItem(key,raw);if(outer!==null)localStorage.setItem(bound,outer);localStorage.setItem('test-save-lease-seeded','1');}
  localStorage.setItem(tour,'done');window.__leaseBoot=[localStorage.getItem(key),localStorage.getItem(bound)];
  window.__leaseWrites=0;const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key||k===bound)window.__leaseWrites++;return set.call(this,k,v);};
  if(unsupported)Object.defineProperty(navigator,'locks',{value:undefined,configurable:true});
 },{key,bound,raw,outer,tour:UI_TOUR_STORAGE_KEY,unsupported});
 return c;
}
async function page(c,u=paused){const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(u,{waitUntil:'domcontentloaded'});return p;}
async function ready(p){
 await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
 const s=await status(p);assert.ok(s.lease&&s.adopted&&!s.locked);
 assert.equal(readStoredPair(...await read(p)).format,'city','native ingress adopted city');
}
async function denied(p,reason){
 await p.locator('#startup-retry').waitFor({timeout:30000});
 assert.match(await p.locator('.city-recovery-code').innerText(),new RegExp('save-lease-'+reason));
 assert.equal(await p.evaluate(()=>typeof window.__LifeSimWorldReadQA),'undefined','denied startup creates no playable root or reader');
 assert.ok(await p.locator('#city-save-recovery').isVisible());
 await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 assert.equal(await p.evaluate(()=>window.__leaseWrites),0);
}
async function nameHeld(p){const v=await p.evaluate(async name=>navigator.locks.request(name,{ifAvailable:true,mode:'exclusive'},lock=>Boolean(lock)),lease);assert.equal(v,false,'existing production bound name held');}
try{
 for(const mode of ['v1','bound']){
  const c=await context(mode==='bound'?memory.get(bound):null);try{
   const first=await page(c);await ready(first);await nameHeld(first);
   const second=await page(c);await denied(second,'busy');
   const before=await read(first);await first.locator('#pick-mira').tap();const saved=await read(first);
   assert.notDeepEqual(saved,before);assert.equal((await status(first)).selected,'mira');
   assert.deepEqual(await read(second),saved);assert.equal(await second.evaluate(()=>window.__leaseWrites),0);
   // A real pagehide/visibility change can legitimately autosave the live
   // owner after the earlier selection snapshot. Capture the final committed
   // bytes after the production pagehide handler has saved and retired it.
   await first.evaluate(({key,bound})=>window.addEventListener('pagehide',e=>{
    if(e.isTrusted)sessionStorage.setItem('lease-final-owner',JSON.stringify({bytes:[localStorage.getItem(key),localStorage.getItem(bound)],status:__LifeSimWorldReadQA.status()}));
   }),{key,bound});
   await first.goto('http://127.0.0.1:8765/__lease_lifecycle_blank__',{waitUntil:'domcontentloaded'});
   const final=await first.evaluate(()=>JSON.parse(sessionStorage.getItem('lease-final-owner')));
   assert.ok(final);assert.equal(final.status.lease,false);assert.equal(final.status.adopted,false);assert.equal(final.status.selected,'mira');
   assert.deepEqual(await read(second),final.bytes);assert.equal(await second.evaluate(()=>window.__leaseWrites),0);
   await first.close();await second.reload({waitUntil:'domcontentloaded'});await ready(second);
   assert.deepEqual(await second.evaluate(()=>window.__leaseBoot),final.bytes);assert.equal((await status(second)).selected,'mira');await nameHeld(second);
   console.log('WORLD_LEASE_PASS',JSON.stringify({mode,deniedWrites:0,ownerSaved:true,reopened:true}));
  }finally{await c.close();}
 }
 {const c=await context();try{
   const p=await page(c,url);await ready(p);await nameHeld(p);
   const second=await page(c,url);await denied(second,'busy');
   const beforeRegistry=await read(p);
   assert.equal(readStoredPair(...await p.evaluate(()=>window.__leaseBoot)).format,'city','automatic cutover reloaded before readiness');
   if(!await p.locator('#menu-cas-create-btn').isVisible())await p.locator('#view-toggle').tap();
   await p.locator('#menu-cas-create-btn').tap();
   await p.locator('#cas-create-dialog[open]').waitFor({timeout:45000});
   await nameHeld(p);const b=await read(p);assert.equal(readStoredPair(...b).format,'city');
   assert.equal(b[0],beforeRegistry[0]);assert.equal((await status(p)).sessionLocked,false);
   await second.reload({waitUntil:'domcontentloaded'});await denied(second,'busy');
   assert.equal(await second.evaluate(()=>window.__leaseWrites),0);
   console.log('WORLD_LEASE_PASS',JSON.stringify({mode:'activation',automaticCityCutover:true,existingSessionRegistry:true,reloaded:true,deniedWrites:0}));
 }finally{await c.close();}}
 {const c=await context(null,true);try{const p=await page(c);await denied(p,'unavailable');assert.deepEqual(await read(p),[raw,null]);console.log('WORLD_LEASE_PASS',JSON.stringify({mode:'unsupported',deniedWrites:0}));}finally{await c.close();}}
 {const c=await context();try{
   const first=await page(c);await ready(first);
   await first.evaluate(()=>{
    window.addEventListener('pagehide',e=>{
     if(e.isTrusted&&!sessionStorage.getItem('lease-real-hide')){
      const s=__LifeSimWorldReadQA.status();
      sessionStorage.setItem('lease-real-hide',JSON.stringify({trusted:e.isTrusted,persisted:e.persisted,lease:s.lease,adopted:s.adopted,reloading:s.reloading,read:__LifeSimWorldReadQA.read()}));
     }
    });
    window.addEventListener('pageshow',e=>{
     if(e.isTrusted&&e.persisted){
      const s=__LifeSimWorldReadQA.status(),before=window.__leaseWrites;
      document.querySelector('#save-btn')?.click();document.querySelector('#backup-apply')?.click();document.querySelector('#reset-btn')?.click();
      sessionStorage.setItem('lease-real-show',JSON.stringify({persisted:true,lease:s.lease,adopted:s.adopted,reloading:s.reloading,read:__LifeSimWorldReadQA.read(),writes:window.__leaseWrites-before}));
     }
    });
   });
   // Same-origin static server 404 page contains no game module.
   await first.goto('http://127.0.0.1:8765/__lease_lifecycle_blank__',{waitUntil:'domcontentloaded'});
   const hidden=await first.evaluate(()=>JSON.parse(sessionStorage.getItem('lease-real-hide')));
   assert.ok(hidden&&hidden.trusted);assert.equal(hidden.lease,false);assert.equal(hidden.adopted,false);assert.equal(hidden.reloading,true);assert.equal(hidden.read.ok,false);
   const second=await page(c);await ready(second);await nameHeld(second);
   await second.locator('#pick-mira').tap();const saved=await read(second);
   await first.goBack({waitUntil:'commit'});await denied(first,'busy');
   const shown=await first.evaluate(()=>JSON.parse(sessionStorage.getItem('lease-real-show')));
   if(shown){assert.equal(shown.persisted,true);assert.equal(shown.lease,false);assert.equal(shown.adopted,false);assert.equal(shown.reloading,true);assert.equal(shown.read.ok,false);assert.equal(shown.writes,0);}
   assert.deepEqual(await read(first),saved);assert.equal(await first.evaluate(()=>window.__leaseWrites),0);
   console.log('WORLD_LEASE_LIFECYCLE',JSON.stringify({trustedPagehide:true,hidePersisted:hidden.persisted,actualBFCacheRestore:!!shown,retiredReaderDenied:true,otherOwnerSaved:true,backDenied:true,deniedWrites:0,restored:shown}));
 }finally{await c.close();}}
 assert.deepEqual(errors,[]);console.log('WORLD_LEASE_COMPLETE',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
