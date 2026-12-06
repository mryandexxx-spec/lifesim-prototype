import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {boundFixture,ok} from './world-02-disjoint-sessions-fixture.mjs';
import {setIndependentHouseholdControls} from '../src/resident-activity-runtime.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const {readStoredPair}=await createNativeStorageReader();
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),process.env.WORLD_BOUND_SHA);
const key=SAVE_KEY,bound=key+'.population-v1';
function restored(values){
 const observed=readStoredPair(...values);
 assert.equal(observed.format,'city','bound ingress adopts city');
 return observed;
}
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
   await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});await verify();
   const initial=(await observe()).q.selected;
   const target=initial==='alex'?'mira':'alex';
   async function countWrites(selector){
    await p.evaluate(({key,bound,selector})=>{
     const listener=e=>{
      if(!e.isTrusted||!e.target.closest?.(selector))return;
      document.removeEventListener('click',listener,true);
      const original=Storage.prototype.setItem;
      const snapshot=()=>[localStorage.getItem(key),localStorage.getItem(bound)];
      const before=snapshot();let writes=0,report=null;
      Storage.prototype.setItem=function(k,value){if(k===bound)writes++;return original.call(this,k,value);};
      const end=()=>{
       if(report)return;
       Storage.prototype.setItem=original;
       window.removeEventListener('click',end);
       report={writes,before,after:snapshot()};
      };
      window.addEventListener('click',end,{once:true});setTimeout(end,0);
      window.__sessionWrites=()=>{end();delete window.__sessionWrites;return report;};
     };
     document.addEventListener('click',listener,true);
    },{key,bound,selector});
   }
   await countWrites('#pick-'+target);await tap('#pick-'+target);
   assert.equal((await observe()).q.selected,target,'trusted resident change creates a dirty checkpoint');
   const selection=await p.evaluate(()=>window.__sessionWrites());
   assert.equal(selection.writes,1,'one actual bound write after owner selection');
   const values=selection.after;assert.equal(values[0],source);assert.equal(selection.before[0],source);assert.notEqual(values[1],selection.before[1]);
   const reopened=restored(values);
   assert.equal(reopened.root.selectedSim,target);
   assert.deepEqual(reopened.root.additionalSocial,expected.social);assert.deepEqual(reopened.root.phoneCalls,expected.phone);
   // UI frame updates may alter persisted state even while paused. Require
   // the real manual save outcome, not a guessed equality of two checkpoints.
   if(!await p.locator('#save-btn').isVisible())await tap('#view-toggle');
   await countWrites('#save-btn');await tap('#save-btn');
   const manual=await p.evaluate(()=>window.__sessionWrites());
   const manualWrites=manual.writes,preManual=manual.before,postManual=manual.after;
   assert.equal(postManual[0],source);
   assert.equal(manualWrites,Number(postManual[1]!==preManual[1]),'exactly one changed checkpoint or confirmed identical bytes');
   assert.match(await p.locator('#toast').innerText(),/Игра сохранена/);
   const saved=restored(postManual);
   assert.equal(saved.root.selectedSim,target);
   assert.deepEqual(saved.root.additionalSocial,expected.social);assert.deepEqual(saved.root.phoneCalls,expected.phone);
   const oldLayout=restored(preManual).layout;
   const newLayout=restored(postManual).layout;
   const changed=Object.keys(newLayout).filter(k=>JSON.stringify(oldLayout[k])!==JSON.stringify(newLayout[k]));
   console.log('WORLD_DISJOINT_MANUAL_SAVE',JSON.stringify({order,manualWrites,changed}));
   await verify();
   await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});await verify();
   assert.equal((await observe()).q.selected,target,'selected owner persisted through actual reload');
   console.log('WORLD_DISJOINT_RELOAD_PASS',order);
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_DISJOINT_COMPLETE',JSON.stringify({errors}));
}finally{await browser.close();}
