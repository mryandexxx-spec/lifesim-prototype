/** Actual assembled mobile WebKit: both native ingress formats adopt city storage. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {enqueueAction,parkQueuedHead,prepareQueueEdit} from '../src/action-queue.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {hireCareer} from '../src/career-state.js';
import {socialCommandBlockedByWork,requestCareerDeparture} from '../src/career-work.js';
import {plannedCareerShift} from '../src/career-scheduler.js';
import {SAVE_KEY} from '../src/simulation.js';
import {savedResidentActor} from '../src/resident-registry.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const {readStoredPair}=await createNativeStorageReader();
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_BOUND_SHA);
const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));setHouseholdAutonomy(seed,false);
const object=actionId=>({type:'object',actionId,targetInstanceId:'home-'+actionId+'-1'}),q=seed.actionQueues;
const alex=enqueueAction(q,'alex',object('bed'));assert.ok(alex);
const b1=enqueueAction(q,'mira',{type:'social',actionId:'talk',targetId:'alex'});assert.ok(parkQueuedHead(q,'mira',b1.seq,'resource-busy',seed.minutes));
const b2=enqueueAction(q,'mira',object('bed'));assert.ok(parkQueuedHead(q,'mira',b2.seq,'resource-busy',seed.minutes));
const pending=enqueueAction(q,'mira',object('sofa'));assert.ok(pending);
const raw=JSON.stringify(seed),key=SAVE_KEY,bound=key+'.population-v1';
const makeStorage=(source,outer=null)=>{const m=new Map([[key,source]]);if(outer!==null)m.set(bound,outer);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const mem=makeStorage(raw),initial=openIndependentStorageSession(mem,key,bound);assert.equal(initial.status,'ready',initial.reason);assert.equal(initial.write().ok,true);
const outer=mem.getItem(bound),browser=await webkit.launch(),errors=[];
const url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
const root=p=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
// rootBytes is a serialized observation, not a branded native household.
// The checkpoint restored below is still inspected through the native API.
function observedMiraAction(snapshot,mode){
 const actor=snapshot.people?.mira?.actor??snapshot.otherSim;
 assert.ok(actor,'expected serialized Mira owner for '+mode);
 return actor.action;
}
const status=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
const bytes=p=>p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
const pendingRemove='#queue-items li:not([data-state="blocked"]) button[aria-label^="Удалить из очереди"]';
const retry='#queue-items li[data-state="blocked"] button[aria-label^="Вернуть в очередь"]';
const blockedRemove='#queue-items li[data-state="blocked"] button[aria-label^="Удалить отложенное"]';
async function tap(p,selector){const l=p.locator(selector).first();await l.waitFor({state:'visible'});const n=await p.evaluate(()=>window.__queueTouches);await l.tap();assert.ok(await p.evaluate(n=>window.__queueTouches>n,n));}
async function closeUncertainRecovery(p,mode){
 const modal=p.locator('.city-recovery-dialog:modal'),warning=p.locator('#save-uncertainty');
 const inline=p.locator('.city-recovery-dialog:modal #city-recovery-uncertainty');
 assert.equal(await modal.count(),1,'uncertain queue write opens actual modal recovery');
 assert.equal(await warning.count(),1);assert.ok(await warning.isVisible(),'canonical sticky alert is retained');
 assert.equal(await inline.count(),1);assert.ok(await inline.isVisible(),'uncertainty is visible in the top-layer modal');
 assert.equal(await inline.getAttribute('role'),'alert');
 assert.equal(await modal.getAttribute('aria-describedby'),'city-recovery-uncertainty');
 assert.match(await inline.innerText(),/Запись заблокирована.*Перезагрузите/s);
 const text=n=>[n.querySelector('strong')?.textContent,n.querySelector('span')?.textContent];
 assert.deepEqual(await inline.evaluate(text),await warning.evaluate(text),'recovery mirrors the canonical sticky warning');
 const before=await bytes(p),live=await root(p);
 await p.evaluate(({key,bound})=>{
  const set=Storage.prototype.setItem;let writes=0;
  Storage.prototype.setItem=function(k,v){if(this===localStorage&&(k===key||k===bound))writes++;return set.call(this,k,v);};
  window.__queueRecoveryEnd=()=>{Storage.prototype.setItem=set;delete window.__queueRecoveryEnd;return writes;};
 },{key,bound});
 let writes;
 try{
  await tap(p,'#city-recovery-close');
  await p.locator('.city-recovery-dialog').waitFor({state:'detached'});
 }finally{writes=await p.evaluate(()=>window.__queueRecoveryEnd());}
 assert.equal(writes,0,'closing recovery cannot write or retry the uncertain command');
 assert.deepEqual(await bytes(p),before);assert.deepEqual(await root(p),live);
 const observed=await status(p);
 assert.ok(observed.boundWriteUncertain&&observed.locked&&!observed.adopted,'closing recovery retains the writer and reader fence');
 assert.equal(await p.locator('dialog:modal').count(),0);
 assert.ok(await warning.isVisible());assert.match(await warning.innerText(),/Запись заблокирована.*Перезагрузите/s);
 console.log('WORLD_QUEUE_RECOVERY_CLOSED',JSON.stringify({mode,trustedTouch:true,writes,bytesUnchanged:true,liveUnchanged:true,locked:true}));
}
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
async function retain(p,selector){await p.locator(selector).first().waitFor({state:'visible'});await p.evaluate(sel=>{window.__retainedQueueButton=document.querySelector(sel);},selector);}
async function staleClick(p){
 return p.evaluate(({key,bound})=>{
  const button=window.__retainedQueueButton;if(!button||button.isConnected)throw Error('expected detached native queue button');
  const set=Storage.prototype.setItem;let writes=0;Storage.prototype.setItem=function(k,v){if(k===key||k===bound)writes++;return set.call(this,k,v);};
  try{button.click();}finally{Storage.prototype.setItem=set;delete window.__retainedQueueButton;}return writes;
 },{key,bound});
}
async function bootFixture(mode,fixture){
 const source=JSON.stringify(fixture),mem=makeStorage(source);let envelope=null;
 if(mode==='bound'){const s=openIndependentStorageSession(mem,key,bound);assert.equal(s.status,'ready',s.reason);assert.equal(s.write().ok,true);envelope=mem.getItem(bound);}
 const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await c.addInitScript(({key,bound,source,envelope,tour})=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  if(!sessionStorage.getItem('queue-seeded')){localStorage.setItem(key,source);if(envelope!==null)localStorage.setItem(bound,envelope);sessionStorage.setItem('queue-seeded','1');}
  localStorage.setItem(tour,'done');window.__queueTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__queueTouches++;},true);
 },{key,bound,source,envelope,tour:UI_TOUR_STORAGE_KEY});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto(url,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
 assert.ok((await status(p)).lease&&!(await status(p)).locked);
   assert.equal(readStoredPair(...await bytes(p)).format,'city','native ingress adopted city');
 await tap(p,'#plan-peek');await tap(p,'#queue-mira');assert.equal((await status(p)).queue,'mira');assert.equal((await status(p)).selected,'alex');
 return {c,p};
}
const blank=(date='2026-11-21')=>{const r=loadHousehold(JSON.parse(JSON.stringify(newHousehold(date))));setHouseholdAutonomy(r,false);return r;};

function storedRoot(values){
 const observed=readStoredPair(...values);
 assert.equal(observed.format,'city','valid '+JSON.parse(values[1])?.kind+' authority must use the city path');
 return observed.root;
}
function durable(mode,values){return storedRoot(values).actionQueues;}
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
   const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
   assert.ok((await status(p)).lease&&!(await status(p)).locked);
   assert.equal(readStoredPair(...await bytes(p)).format,'city','native ingress adopted city');
   await tap(p,'#plan-peek');await p.locator('#queue-panel').waitFor({state:'visible'});
   await p.evaluate(sel=>{window.__oldQueueButton=document.querySelector(sel);},pendingRemove);
   await tap(p,'#queue-mira');assert.equal((await status(p)).queue,'mira');assert.equal((await status(p)).selected,'alex');
   const start=await root(p),initialBytes=await bytes(p),target=bound;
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
   assert.match(await p.locator('#queue-feedback').innerText(),/возвращено в конец плана/);
   const retried=edited(removed,'retry-blocked',b1.seq,start.minutes);
   assert.deepEqual((await root(p)).actionQueues,retried);assert.deepEqual(durable(mode,await bytes(p)),retried);assert.equal((await status(p)).selected,'alex');
   await arm(p,blockedRemove,target,'after-throw');await tap(p,blockedRemove);assert.equal(await finish(p),1);
   assert.deepEqual((await root(p)).actionQueues,retried,'uncertainty must not adopt detached queue');
   const saved=await bytes(p),expected=edited(retried,'remove-blocked',b2.seq,start.minutes);
   assert.deepEqual(durable(mode,saved),expected);assert.equal((await status(p)).locked,true);assert.ok(await p.locator('#save-uncertainty').isVisible());
   await closeUncertainRecovery(p,mode);
   await arm(p,pendingRemove,target,'none');await tap(p,pendingRemove);assert.equal(await finish(p),0,'uncertain document cannot edit again');assert.deepEqual(await bytes(p),saved);
   assert.equal(saved[0],initialBytes[0],'city commands preserve the native source');
   await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
   assert.deepEqual(await p.evaluate(()=>window.__queueAtBoot),saved);assert.deepEqual((await root(p)).actionQueues,expected);assert.equal((await status(p)).locked,false);
   console.log('WORLD_QUEUE_COMMAND_PASS',JSON.stringify({mode,peer:'mira',controlled:'alex',staleWrites:stale,quotaUnchanged:true,removePending:true,retryFreshSeq:true,removeBlockedDurable:true,uncertainLiveUnchanged:true,fencedWrites:0,bootExact:true}));
  }finally{await c.close();}
 }
 for(const mode of ['v1','bound']){
  for(const unavailable of ['mira','alex']){
   const fixture=blank('2026-11-23');fixture.careerSystem=hireCareer(fixture.careerSystem,unavailable,'city-services',0);
   const contract=fixture.careerSystem.byResident[unavailable],shift=plannedCareerShift(fixture.calendar,contract,0);
   assert.ok(shift,'native calendar must schedule the Monday shift');
   contract.currentShift={...shift,phase:'pending',workMode:contract.workMode};
   assert.equal(requestCareerDeparture(fixture,unavailable).ok,true);
   const task=enqueueAction(fixture.actionQueues,'mira',{type:'social',actionId:'talk',targetId:'alex'});assert.ok(task);assert.ok(parkQueuedHead(fixture.actionQueues,'mira',task.seq,'resource-busy',fixture.minutes));
   const canonical=loadHousehold(JSON.parse(JSON.stringify(fixture)));
   assert.ok(socialCommandBlockedByWork(canonical,'mira',canonical.actionQueues.blockedByResident.mira[0]));
   const {c,p}=await bootFixture(mode,canonical);
   try{
    const before=await root(p),saved=await bytes(p),feedback=await p.locator('#queue-feedback').innerText();
    assert.equal(before.careerSystem.byResident[unavailable].currentShift.phase,'departing');
    await arm(p,retry,bound,'none');await tap(p,retry);assert.equal(await finish(p),0);
    assert.deepEqual(await root(p),before);assert.deepEqual(await bytes(p),saved);
    assert.match(await p.locator('#toast').innerText(),/участник на работе или в дороге/);assert.equal(await p.locator('#queue-feedback').innerText(),feedback);
    console.log('WORLD_QUEUE_WORK_GUARD_PASS',JSON.stringify({mode,unavailable,zeroWrites:true,rootUnchanged:true,durableUnchanged:true}));
   }finally{await c.close();}
  }
  const fixture=blank();
  const task=enqueueAction(fixture.actionQueues,'mira',{type:'shared',mode:'gift',choiceId:'a99999999',targetId:'alex'});assert.ok(task);
  const {c,p}=await bootFixture(mode,loadHousehold(JSON.parse(JSON.stringify(fixture))));
  try{
   await retain(p,pendingRemove);await tap(p,'#queue-close');await tap(p,'#plan-peek');await tap(p,'#queue-mira');
   const closed=await root(p),closedBytes=await bytes(p);assert.equal(await staleClick(p),0);assert.deepEqual(await root(p),closed);assert.deepEqual(await bytes(p),closedBytes);
   await retain(p,pendingRemove);
   await tap(p,'#pause-btn');await p.locator(retry).first().waitFor({state:'visible',timeout:20000});await tap(p,'#pause-btn');
   const parked=await root(p),parkedBytes=await bytes(p);assert.equal(parked.paused,true);
   assert.equal(parked.actionQueues.blockedByResident.mira[0].seq,task.seq);assert.equal(await staleClick(p),0);assert.deepEqual(await root(p),parked);assert.deepEqual(await bytes(p),parkedBytes);
   await retain(p,retry);
   // Periodic saves may occur between the trusted click and automation's
   // next evaluation. Attribute writes and verify the actual queue payload.
   await p.evaluate(({selector,target})=>{
    const listener=e=>{if(!e.target.closest?.(selector))return;document.removeEventListener('click',listener,true);
     const set=Storage.prototype.setItem,rows=[];
     Storage.prototype.setItem=function(k,v){
      if(k===target)rows.push({stack:String(new Error().stack),value:String(v)});
      return set.call(this,k,v);
     };
     window.__queueWriteTrace=()=>{Storage.prototype.setItem=set;delete window.__queueWriteTrace;return rows;};
    };document.addEventListener('click',listener,true);
   },{selector:retry,target:bound});
   await tap(p,retry);
   const writes=await p.evaluate(()=>window.__queueWriteTrace());
   const commandWrites=writes.filter(w=>/executeOwnerQueueEdit@|executeOwnerQueueEdit\s*\(/.test(w.stack));
   const autosaves=writes.filter(w=>!commandWrites.includes(w));
   assert.equal(commandWrites.length,1,JSON.stringify(writes.map(w=>w.stack)));
   const expectedQueues=edited(parked.actionQueues,'retry-blocked',task.seq,parked.minutes);
   for(const w of writes){
    if(!commandWrites.includes(w))assert.match(w.stack,/(?:^|\n)save@|\bat save\s*\(/,'unexpected extra writer: '+w.stack);
    const values=[parkedBytes[0],w.value];
    assert.deepEqual(durable(mode,values),expectedQueues,'every captured write preserves exactly one retry');
   }
   console.log('WORLD_QUEUE_RETRY_WRITE_TRACE',JSON.stringify({mode,commandWrites:commandWrites.length,autosaves:autosaves.length}));
   const retried=await root(p),retriedBytes=await bytes(p);assert.equal(retried.actionQueues.byResident.mira[0].seq,parked.actionQueues.nextSeq);assert.notEqual(retried.actionQueues.byResident.mira[0].seq,task.seq);
   assert.deepEqual(retried.actionQueues.byResident.alex,parked.actionQueues.byResident.alex);assert.deepEqual(durable(mode,retriedBytes),retried.actionQueues);
   assert.equal(await staleClick(p),0);assert.deepEqual(await root(p),retried);assert.deepEqual(await bytes(p),retriedBytes);
   await retain(p,pendingRemove);
   await tap(p,'#view-toggle');
   // Both ingress modes use the selected city reset, which reloads this
   // document. Preserve a selector-specific trusted-touch witness across
   // that navigation instead of evaluating a destroyed execution context.
   await p.evaluate(()=>{
    sessionStorage.removeItem('queue-reset-trusted');
    document.addEventListener('touchstart',e=>{
     if(e.isTrusted&&e.target.closest?.('#reset-btn'))
      sessionStorage.setItem('queue-reset-trusted','1');
    },true);
   });
   const reset=p.locator('#reset-btn');
   await reset.waitFor({state:'visible'});
   await Promise.all([
    p.waitForEvent('framenavigated',{predicate:frame=>frame===p.mainFrame(),timeout:110000}),
    reset.tap()
   ]);
   await p.waitForFunction(()=>window.__retainedQueueButton===undefined&&!!window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
   assert.equal(await p.evaluate(()=>sessionStorage.getItem('queue-reset-trusted')),'1','trusted reset touch survives the expected reload');
   await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
   assert.equal((await root(p)).actionQueues.byResident.mira.length,0);
   assert.equal(storedRoot(await bytes(p)).actionQueues.byResident.mira.length,0);
   console.log('WORLD_QUEUE_LIFETIME_PASS',JSON.stringify({mode,closeReopen:true,nativePark:true,freshSeq:true,staleWrites:0,rootReset:true}));
  }finally{await c.close();}
 }
 // P1-2: a native current action must survive a successful fresh touch,
 // not just an idle queue edit. The real runtime starts the queued task.
 for(const mode of ['v1','bound']){
  const fixture=blank(),q=fixture.actionQueues;
  const other=enqueueAction(q,'alex',object('shower'));assert.ok(other);assert.ok(parkQueuedHead(q,'alex',other.seq,'resource-busy',fixture.minutes));
  assert.ok(enqueueAction(q,'mira',object('bed')));
  const future=enqueueAction(q,'mira',object('sofa'));assert.ok(future);
  const {c,p}=await bootFixture(mode,loadHousehold(JSON.parse(JSON.stringify(fixture))));
  try{
   await tap(p,'#pause-btn');
   await p.waitForFunction(seq=>{
    const r=JSON.parse(__LifeSimWorldReadQA.rootBytes()),a=r.people?.mira?.actor??r.otherSim;
    return a?.action?.id==='bed'&&r.actionQueues.byResident.mira.length===1&&r.actionQueues.byResident.mira[0].seq===seq;
   },future.seq,{timeout:20000});
   await tap(p,'#pause-btn');
   const before=await root(p),saved=await bytes(p),active=observedMiraAction(before,mode);
   assert.equal(before.paused,true);assert.equal(active?.id,'bed');assert.equal(active.automatic,false);
   assert.equal(before.actionQueues.byResident.mira.length,1);assert.equal(before.actionQueues.byResident.mira[0].seq,future.seq);
   assert.equal(before.actionQueues.blockedByResident.alex[0].seq,other.seq);
   assert.ok(await p.locator('#queue-active button[aria-label^="Прервать текущее действие"]').isVisible());
   assert.equal((await status(p)).selected,'alex');assert.equal((await status(p)).queue,'mira');
   const expected=edited(before.actionQueues,'remove-pending',future.seq,before.minutes);
   await arm(p,pendingRemove,bound,'none');await tap(p,pendingRemove);assert.equal(await finish(p),1);
   const after=await root(p),values=await bytes(p);
   assert.deepEqual(after,{...before,actionQueues:expected});
   assert.deepEqual(observedMiraAction(after,mode),active);
   assert.deepEqual(after.actionQueues.blockedByResident.alex,before.actionQueues.blockedByResident.alex);
   assert.deepEqual(durable(mode,values),expected);
   const persisted=storedRoot(values);
   assert.deepEqual(savedResidentActor(persisted,'mira').action,active);
   assert.equal(values[0],saved[0],'city commands preserve the native source');
   assert.equal((await status(p)).selected,'alex');assert.equal((await status(p)).queue,'mira');
   assert.match(await p.locator('#queue-feedback').innerText(),/Мира: убрано будущее действие/);
   assert.equal(await p.evaluate(()=>document.activeElement?.id),'queue-mira');
   assert.ok(await p.locator('#queue-active button[aria-label^="Прервать текущее действие"]').isVisible());
   console.log('WORLD_QUEUE_ACTIVE_FOCUS_PASS',JSON.stringify({mode,peer:'mira',controlled:'alex',active:active.id,activeUnchanged:true,otherOwnerUnchanged:true,durable:true,writes:1,focus:'queue-mira',feedback:true}));
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_QUEUE_COMMAND_COMPLETE',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
