import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {boundFixture,ok,storage} from './world-02-disjoint-sessions-fixture.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {setIndependentHouseholdControls} from '../src/resident-activity-runtime.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),process.env.WORLD_BOUND_SHA);
const key=SAVE_KEY,bound=key+'.population-v1';
const browser=await webkit.launch(),errors=[];
try{
 for(const order of ['social-first','phone-first']){
  const {s,st,source,root}=boundFixture(order,key,bound);
  assert.ok(setIndependentHouseholdControls(root,{paused:true}));ok(s.write());
  const checkpoint=st.getItem(bound),expected={social:root.additionalSocial,phone:root.phoneCalls};
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await c.addInitScript(({key,bound,source,checkpoint,tour})=>{
    if(location.protocol!=='http:'||window.top!==window)return;
    if(!sessionStorage.getItem('sessions-seeded')){localStorage.setItem(key,source);localStorage.setItem(bound,checkpoint);sessionStorage.setItem('sessions-seeded','1');}
    localStorage.setItem(tour,'done');window.__sessionTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__sessionTouches++;},true);
   },{key,bound,source,checkpoint,tour:UI_TOUR_STORAGE_KEY});
   const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
   const observe=()=>p.evaluate(()=>{const q=__LifeSimWorldReadQA.status(),r=JSON.parse(__LifeSimWorldReadQA.rootBytes());return {q,social:r.additionalSocial,phone:r.phoneCalls};});
   async function verify(){const seen=await observe();assert.ok(seen.q.lease&&seen.q.adopted&&!seen.q.locked);assert.deepEqual(seen.social,expected.social);assert.deepEqual(seen.phone,expected.phone);}
   async function tap(selector){const l=p.locator(selector);await l.waitFor({state:'visible'});const n=await p.evaluate(()=>window.__sessionTouches);await l.tap();assert.ok(await p.evaluate(n=>window.__sessionTouches>n,n));}
   await p.goto('http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
   await p.locator('#loading').waitFor({state:'hidden',timeout:110000});await verify();
   if(!await p.locator('#save-btn').isVisible())await tap('#view-toggle');
   await p.evaluate(k=>{const original=Storage.prototype.setItem;let writes=0;Storage.prototype.setItem=function(key,value){if(key===k)writes++;return original.call(this,key,value);};window.__sessionWrites=()=>{Storage.prototype.setItem=original;return writes;};},bound);
   await tap('#save-btn');assert.ok(await p.evaluate(()=>window.__sessionWrites())>=1);
   const values=await p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
   assert.equal(values[0],source);const reopened=openIndependentStorageSession(storage(source,key,bound,values[1]),key,bound);assert.equal(reopened.status,'ready',reopened.reason);
   assert.deepEqual(reopened.root.additionalSocial,expected.social);assert.deepEqual(reopened.root.phoneCalls,expected.phone);
   await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});await verify();
   console.log('WORLD_DISJOINT_RELOAD_PASS',order);
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_DISJOINT_COMPLETE',JSON.stringify({errors}));
}finally{await browser.close();}
