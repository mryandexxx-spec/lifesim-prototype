/** Native stop UI with actual touch after both native ingress formats adopt city storage. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {enqueueAction,parkQueuedHead} from '../src/action-queue.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {SAVE_KEY} from '../src/simulation.js';
import {savedResidentActor} from '../src/resident-registry.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const {readStoredPair}=await createNativeStorageReader();
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_BOUND_SHA);
const key=SAVE_KEY,bound=key+'.population-v1',object=actionId=>({type:'object',actionId,targetInstanceId:'home-'+actionId+'-1'});
const makeStorage=(source,outer=null)=>{const m=new Map([[key,source]]);if(outer!==null)m.set(bound,outer);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const browser=await webkit.launch(),errors=[];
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
async function arm(p,selector,target,fault){
 await p.evaluate(({selector,target,fault})=>{
  const listener=e=>{if(!e.target.closest?.(selector))return;document.removeEventListener('click',listener,true);
   const set=Storage.prototype.setItem;let writes=0;
   Storage.prototype.setItem=function(k,v){if(k!==target)return set.call(this,k,v);writes++;if(fault==='quota')throw new DOMException('test quota','QuotaExceededError');set.call(this,k,v);if(fault==='after-throw')throw Error('test post-write wrapper');};
   // Count the synchronous trusted click transaction, not an unrelated
   // eight-second autosave between Playwright's tap and evaluate calls.
   let restored=false;
   const end=()=>{if(!restored){restored=true;Storage.prototype.setItem=set;}window.removeEventListener('click',end);};
   window.addEventListener('click',end,{once:true});setTimeout(end,0);
   window.__queueEnd=()=>{end();delete window.__queueEnd;return writes;};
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


const stop='#queue-active button[aria-label^="Прервать текущее действие"]';
const profileStop='#cas-resident-details button[aria-label="Прервать · доступно"]';
const copy=x=>JSON.parse(JSON.stringify(x));
const owner=(r,mode)=>r.people?.mira?.actor??r.otherSim;
const expected=r=>{const x=copy(r),a=x.people?.mira?.actor??x.otherSim;a.action=null;a.activitySession=null;a.event='Действие прервано по команде игрока';return x;};
function restored(mode,values){
 const observed=readStoredPair(...values);
 assert.equal(observed.format,'city','native ingress adopted city');
 return observed.root;
}
async function active(mode){
 const fixture=blank(),q=fixture.actionQueues;
 const other=enqueueAction(q,'alex',object('shower'));assert.ok(other);assert.ok(parkQueuedHead(q,'alex',other.seq,'resource-busy',fixture.minutes));
 assert.ok(enqueueAction(q,'mira',object('bed')));const future=enqueueAction(q,'mira',object('sofa'));assert.ok(future);
 const {c,p}=await bootFixture(mode,loadHousehold(copy(fixture)));
 try{
  await tap(p,'#pause-btn');
  await p.waitForFunction(seq=>{const r=JSON.parse(__LifeSimWorldReadQA.rootBytes()),a=r.people?.mira?.actor??r.otherSim;return a?.action?.id==='bed'&&r.actionQueues.byResident.mira.length===1&&r.actionQueues.byResident.mira[0].seq===seq;},future.seq,{timeout:20000});
  await tap(p,'#pause-btn');const r=await root(p);assert.equal(r.paused,true);assert.equal(owner(r,mode).action?.id,'bed');assert.equal(r.actionQueues.byResident.mira[0].seq,future.seq);assert.equal(r.actionQueues.blockedByResident.alex[0].seq,other.seq);return {c,p};
 }catch(e){await c.close();throw e;}
}
async function confirmStop(p,selector,mode,fault){
 await arm(p,selector,bound,fault);await tap(p,selector);return finish(p);
}
try{
 for(const mode of ['v1','bound']){
  const {c,p}=await active(mode);
  try{
   assert.equal((await status(p)).selected,'alex');
   await retain(p,stop);await tap(p,'#queue-close');await tap(p,'#plan-peek');await tap(p,'#queue-mira');
   const staleRoot=await root(p),staleBytes=await bytes(p);assert.equal(await staleClick(p),0);assert.deepEqual(await root(p),staleRoot);assert.deepEqual(await bytes(p),staleBytes);
   const before=await root(p),saved=await bytes(p);
   assert.equal(await confirmStop(p,stop,mode,'quota'),1);assert.deepEqual(await root(p),before);assert.deepEqual(await bytes(p),saved);assert.match(await p.locator('#toast').innerText(),/Недостаточно места/);
   assert.equal(await confirmStop(p,stop,mode,'none'),1);
   const after=await root(p),values=await bytes(p);assert.deepEqual(after,expected(before));
   assert.deepEqual(restored(mode,values).actionQueues,before.actionQueues);assert.equal(savedResidentActor(restored(mode,values),'mira').action,null);
   assert.equal(values[0],saved[0],'city STOP preserves the native source');
   assert.equal((await status(p)).selected,'alex');assert.equal((await status(p)).queue,'mira');
   assert.match(await p.locator('#queue-feedback').innerText(),/Мира: текущее действие остановлено/);assert.equal(await p.evaluate(()=>document.activeElement?.id),'queue-mira');
   console.log('WORLD_STOP_QUEUE_PASS',JSON.stringify({mode,peer:'mira',controlled:'alex',staleWrites:0,quotaUnchanged:true,oneWrite:true,ownerOnly:true,durable:true,focus:true}));
  }finally{await c.close();}
  const f=await active(mode);
  try{
   const before=await root(f.p),saved=await bytes(f.p);assert.equal(await confirmStop(f.p,stop,mode,'after-throw'),1);
   assert.deepEqual(await root(f.p),before);assert.equal((await status(f.p)).locked,true);assert.ok(await f.p.locator('#save-uncertainty').isVisible());
   const committed=await bytes(f.p);assert.equal(savedResidentActor(restored(mode,committed),'mira').action,null);assert.deepEqual(restored(mode,committed).actionQueues,before.actionQueues);
   assert.equal(committed[0],saved[0],'uncertain STOP preserves the native source');
   await f.p.reload({waitUntil:'domcontentloaded'});await f.p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
   assert.equal(owner(await root(f.p),mode).action,null);assert.deepEqual((await root(f.p)).actionQueues,before.actionQueues);
   console.log('WORLD_STOP_UNCERTAIN_PASS',JSON.stringify({mode,liveUnchanged:true,locked:true,reloadExact:true}));
  }finally{await f.c.close();}
 }
 const f=await active('bound');
 try{
  await tap(f.p,'#queue-close');await tap(f.p,'#pick-mira');
  // Portrait HUD R9.1 exposes the native profile through the actual menu.
  assert.equal(await f.p.locator('.app-shell').getAttribute('data-ux3-r91'),'true');
  await tap(f.p,'#view-toggle');await tap(f.p,'#r91-profile-entry');
  await f.p.locator('#cas-resident-details').waitFor({state:'visible'});
  const before=await root(f.p);assert.equal(owner(before,'bound').action?.id,'bed');assert.equal((await status(f.p)).selected,'mira');
  assert.equal(await confirmStop(f.p,profileStop,'bound','none'),1);
  assert.deepEqual(await root(f.p),expected(before));assert.equal(savedResidentActor(restored('bound',await bytes(f.p)),'mira').action,null);
  assert.equal(await f.p.evaluate(()=>document.activeElement?.id),'cas-details-close');assert.match(await f.p.locator('#toast').innerText(),/Текущее действие остановлено/);
  console.log('WORLD_STOP_PROFILE_PASS',JSON.stringify({mode:'bound',oneWrite:true,ownerOnly:true,durable:true,focus:true}));
 }finally{await f.c.close();}
 // The V1 ingress fixture retains the same admitted extra resident after city cutover.
 // Create/admit a genuine resident, start the actual native queued task.
 {
  let fixture=blank();
  const created=proposeCharacterCreation(fixture,{identity:{firstName:'Вера',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
  assert.equal(created.ok,true,created.reason);const id=created.id;
  const admitted=proposeResidentAdmission(created.root,id);assert.equal(admitted.ok,true,admitted.reason);
  fixture=loadHousehold(copy(admitted.root));setHouseholdAutonomy(fixture,false);
  const other=enqueueAction(fixture.actionQueues,'alex',object('shower'));assert.ok(other);assert.ok(parkQueuedHead(fixture.actionQueues,'alex',other.seq,'resource-busy',fixture.minutes));
  assert.ok(enqueueAction(fixture.actionQueues,id,object('bed')));
  const future=enqueueAction(fixture.actionQueues,id,object('sofa'));assert.ok(future);
  const {c,p}=await bootFixture('v1',fixture);
  try{
   await tap(p,'#pause-btn');
   await p.waitForFunction(({id,seq})=>{const r=JSON.parse(__LifeSimWorldReadQA.rootBytes()),a=r.people?.[id]?.actor??r.population?.residentsById?.[id]?.actor;return a?.action?.id==='bed'&&r.actionQueues.byResident[id]?.[0]?.seq===seq;},{id,seq:future.seq},{timeout:20000});
   await tap(p,'#pause-btn');await tap(p,'#queue-close');await tap(p,'#pick-'+id);
   await tap(p,'#view-toggle');await tap(p,'#r91-profile-entry');
   await p.locator('#cas-resident-details').waitFor({state:'visible'});
   const before=await root(p),a=before.people?.[id]?.actor??before.population?.residentsById?.[id]?.actor;
   assert.equal(before.paused,true);assert.equal(a.action?.id,'bed');assert.equal((await status(p)).hud,id);
   const desired=copy(before),stopped=desired.people?.[id]?.actor??desired.population?.residentsById?.[id]?.actor;
   stopped.action=null;stopped.activitySession=null;stopped.event='Действие прервано по команде игрока';
   assert.equal(await confirmStop(p,profileStop,'v1','none'),1);
   assert.deepEqual(await root(p),desired);
   const persisted=restored('v1',await bytes(p));
   assert.equal(savedResidentActor(persisted,id).action,null);
   assert.deepEqual(persisted.actionQueues,before.actionQueues);
   assert.equal(await p.evaluate(()=>document.activeElement?.id),'cas-details-close');
   assert.match(await p.locator('#toast').innerText(),/Текущее действие остановлено/);
   console.log('WORLD_STOP_PROFILE_PASS',JSON.stringify({mode:'v1',owner:id,oneWrite:true,ownerOnly:true,durable:true,focus:true}));
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_STOP_COMPLETE',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
