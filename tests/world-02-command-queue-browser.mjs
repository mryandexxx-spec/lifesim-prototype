/** Actual assembled mobile WebKit, both native save modes; no user saves. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {enqueueAction,parkQueuedHead,prepareQueueEdit} from '../src/action-queue.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_BOUND_SHA);
const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));setHouseholdAutonomy(seed,false);
const object=actionId=>({type:'object',actionId,targetInstanceId:'home-'+actionId+'-1'}),q=seed.actionQueues;
const alex=enqueueAction(q,'alex',object('bed'));assert.ok(alex);
const b1=enqueueAction(q,'mira',object('shower'));assert.ok(parkQueuedHead(q,'mira',b1.seq,'resource-busy',seed.minutes));
const b2=enqueueAction(q,'mira',object('bed'));assert.ok(parkQueuedHead(q,'mira',b2.seq,'resource-busy',seed.minutes));
const pending=enqueueAction(q,'mira',object('sofa'));assert.ok(pending);
const raw=JSON.stringify(seed),key=SAVE_KEY,bound=key+'.population-v1';
const makeStorage=(source,outer=null)=>{const m=new Map([[key,source]]);if(outer!==null)m.set(bound,outer);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const mem=makeStorage(raw),initial=openIndependentStorageSession(mem,key,bound);assert.equal(initial.status,'ready',initial.reason);assert.equal(initial.write().ok,true);
const outer=mem.getItem(bound),browser=await webkit.launch(),errors=[];
const url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
const root=p=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
const status=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
const bytes=p=>p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
const pendingRemove='#queue-items li:not([data-state="blocked"]) button[aria-label^="Удалить из очереди"]';
const retry='#queue-items li[data-state="blocked"] button[aria-label^="Вернуть в очередь"]';
const blockedRemove='#queue-items li[data-state="blocked"] button[aria-label^="Удалить отложенное"]';
async function tap(p,selector){const l=p.locator(selector).first();await l.waitFor({state:'visible'});const n=await p.evaluate(()=>window.__queueTouches);await l.tap();assert.ok(await p.evaluate(n=>window.__queueTouches>n,n));}
async function arm(p,selector,target,fault){
 await p.evaluate(({selector,target,fault})=>{
  const listener=e=>{if(!e.target.closest?.(selector))return;document.removeEventListener('click',listener,true);
   const set=Storage.prototype.setItem;let writes=0;
   Storage.prototype.setItem=function(k,v){if(k!==target)return set.call(this,k,v);writes++;if(fault==='quota')throw new DOMException('test quota','QuotaExceededError');set.call(this,k,v);if(fault==='after-throw')throw Error('test post-write wrapper');};
   window.__queueEnd=()=>{Storage.prototype.setItem=set;delete window.__queueEnd;return writes;};
  };document.addEventListener('click',listener,true);
 },{selector,target,fault});
}
const finish=p=>p.evaluate(()=>window.__queueEnd());
function durable(mode,values){if(mode==='v1')return JSON.parse(values[0]).actionQueues;const s=openIndependentStorageSession(makeStorage(...values),key,bound);assert.equal(s.status,'ready',s.reason);return s.root.actionQueues;}
const edited=(q,type,seq,minutes)=>{const r=prepareQueueEdit(q,{type,residentId:'mira',seq},minutes);assert.equal(r.ok,true,r.reason);return r.queues;};
try{
 for(const mode of ['v1','bound']){
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await c.addInitScript(({key,bound,raw,outer,tour})=>{
    if(location.protocol!=='http:'||window.top!==window)return;
    if(!sessionStorage.getItem('queue-seeded')){localStorage.setItem(key,raw);if(outer!==null)localStorage.setItem(bound,outer);sessionStorage.setItem('queue-seeded','1');}
    window.__queueAtBoot=[localStorage.getItem(key),localStorage.getItem(bound)];localStorage.setItem(tour,'done');window.__queueTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__queueTouches++;},true);
   },{key,bound,raw,outer:mode==='bound'?outer:null,tour:UI_TOUR_STORAGE_KEY});
   const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url,{waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
   assert.ok((await status(p)).lease&&!(await status(p)).locked);
   await tap(p,'#plan-peek');await p.locator('#queue-panel').waitFor({state:'visible'});
   await p.evaluate(sel=>{window.__oldQueueButton=document.querySelector(sel);},pendingRemove);
   await tap(p,'#queue-mira');assert.equal((await status(p)).queue,'mira');assert.equal((await status(p)).selected,'alex');
   const start=await root(p),initialBytes=await bytes(p),target=mode==='v1'?key:bound;
   const stale=await p.evaluate(({key,bound})=>{
    const button=window.__oldQueueButton;const set=Storage.prototype.setItem;let writes=0;
    Storage.prototype.setItem=function(k,v){if(k===key||k===bound)writes++;return set.call(this,k,v);};
    try{if(!button||button.isConnected)throw Error('expected detached button');button.click();}finally{Storage.prototype.setItem=set;delete window.__oldQueueButton;}return writes;
   },{key,bound});
   assert.equal(stale,0);assert.deepEqual((await root(p)).actionQueues,start.actionQueues);
   await arm(p,pendingRemove,target,'quota');await tap(p,pendingRemove);assert.equal(await finish(p),1);
   assert.deepEqual((await root(p)).actionQueues,start.actionQueues);assert.deepEqual(await bytes(p),initialBytes);assert.equal((await status(p)).locked,false);
   await arm(p,pendingRemove,target,'none');await tap(p,pendingRemove);assert.equal(await finish(p),1);
   const removed=edited(start.actionQueues,'remove-pending',pending.seq,start.minutes);
   assert.deepEqual((await root(p)).actionQueues,removed);assert.deepEqual(durable(mode,await bytes(p)),removed);
   await arm(p,retry,target,'none');await tap(p,retry);assert.equal(await finish(p),1);
   const retried=edited(removed,'retry-blocked',b1.seq,start.minutes);
   assert.deepEqual((await root(p)).actionQueues,retried);assert.deepEqual(durable(mode,await bytes(p)),retried);assert.equal((await status(p)).selected,'alex');
   await arm(p,blockedRemove,target,'after-throw');await tap(p,blockedRemove);assert.equal(await finish(p),1);
   assert.deepEqual((await root(p)).actionQueues,retried,'uncertainty must not adopt detached queue');
   const saved=await bytes(p),expected=edited(retried,'remove-blocked',b2.seq,start.minutes);
   assert.deepEqual(durable(mode,saved),expected);assert.equal((await status(p)).locked,true);assert.ok(await p.locator('#save-uncertainty').isVisible());
   await arm(p,pendingRemove,target,'none');await tap(p,pendingRemove);assert.equal(await finish(p),0,'uncertain document cannot edit again');assert.deepEqual(await bytes(p),saved);
   if(mode==='bound')assert.equal(saved[0],initialBytes[0]);
   await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
   assert.deepEqual(await p.evaluate(()=>window.__queueAtBoot),saved);assert.deepEqual((await root(p)).actionQueues,expected);assert.equal((await status(p)).locked,false);
   console.log('WORLD_QUEUE_COMMAND_PASS',JSON.stringify({mode,peer:'mira',controlled:'alex',staleWrites:stale,quotaUnchanged:true,removePending:true,retryFreshSeq:true,removeBlockedDurable:true,uncertainLiveUnchanged:true,fencedWrites:0,bootExact:true}));
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_QUEUE_COMMAND_COMPLETE',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
