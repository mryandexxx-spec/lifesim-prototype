/** STOP-POOL: actual trusted WebKit touch on assembled native game. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {enqueueAction,parkQueuedHead} from '../src/action-queue.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {SAVE_KEY} from '../src/simulation.js';
import {savedResidentActor} from '../src/resident-registry.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_BOUND_SHA);
const key=SAVE_KEY,bound=key+'.population-v1',object=actionId=>({type:'object',actionId,targetInstanceId:'home-'+actionId+'-1'});
const makeStorage=(source,outer=null)=>{const m=new Map([[key,source]]);if(outer!==null)m.set(bound,outer);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const browser=await webkit.launch(),errors=[];
const url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
const root=p=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
// rootBytes is a serialized observation, not a branded native household.
// The checkpoint restored below is still inspected through the native API.
function observedMiraAction(snapshot,mode){
 const actor=mode==='bound'?snapshot.people?.mira?.actor:snapshot.otherSim;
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
   const set=Storage.prototype.setItem;let writes=0;const stacks=[];
   Storage.prototype.setItem=function(k,v){
    if(k!==target)return set.call(this,k,v);
    writes++;stacks.push(new Error('storage write caller').stack);
    if(fault==='quota')throw new DOMException('test quota','QuotaExceededError');
    set.call(this,k,v);if(fault==='after-throw')throw Error('test post-write wrapper');
   };
   // Stop measuring at the end of the synchronous click dispatch. Playwright
   // tap may finish later than the handler; ordinary 8s autosave is independent.
   // Do not disable autosave or exclude any writer inside the actual command.
   let restored=false;
   const restore=()=>{if(!restored){restored=true;Storage.prototype.setItem=set;}};
   const end=()=>{window.removeEventListener('click',end);restore();};
   window.addEventListener('click',end,{once:true});
   // Fallback if another listener stops propagation; runs before later tap completion.
   setTimeout(end,0);
   window.__queueEnd=()=>{
    delete window.__queueEnd;
    if(writes!==1)throw Error('WORLD_POOL_STOP_WRITE_TRACE '+JSON.stringify({writes,stacks}));
    return writes;
   };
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
 await p.goto(url,{waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
 assert.ok((await status(p)).lease&&!(await status(p)).locked);
 await tap(p,'#plan-peek');await tap(p,'#queue-mira');assert.equal((await status(p)).queue,'mira');assert.equal((await status(p)).selected,'alex');
 return {c,p};
}
const blank=(date='2026-11-21')=>{const r=loadHousehold(JSON.parse(JSON.stringify(newHousehold(date))));setHouseholdAutonomy(r,false);return r;};



const copy=x=>JSON.parse(JSON.stringify(x));
const stop='#queue-active button[aria-label^="Прервать текущее действие"]';
const profileStop='#cas-resident-details button[aria-label="Прервать · доступно"]';
const groundStop='#ground-walk-more button[data-garden-action="cancel-swim"]';
function actor(r,mode,id){
 return mode==='bound'?r.people[id].actor:id==='alex'?r:id==='mira'?r.otherSim:r.population.residentsById[id].actor;
}
function desired(before,mode,id){
 const x=copy(before),a=actor(x,mode,id).action;
 assert.equal(a.stage,'swimming');assert.equal(a.exitRequested,null);
 Object.assign(a,{exitRequested:'cancelled',stage:'exiting',waitElapsed:0,exitWetPath:null,phase:'using'});
 return x;
}
function persisted(mode,values){
 if(mode==='v1')return JSON.parse(values[0]);
 const s=openIndependentStorageSession(makeStorage(...values),key,bound);assert.equal(s.status,'ready',s.reason);return s.root;
}
function fixture(extra=false){
 let r=blank(),id='mira';
 if(extra){
  const created=proposeCharacterCreation(r,{identity:{firstName:'Вера',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
  assert.equal(created.ok,true,created.reason);id=created.id;
  const admitted=proposeResidentAdmission(created.root,id);assert.equal(admitted.ok,true,admitted.reason);
  r=loadHousehold(copy(admitted.root));setHouseholdAutonomy(r,false);
 }
 const cell=outdoorCellAt(7.25,-7.25);
 r.world.outdoors={...r.world.outdoors,revision:r.world.outdoors.revision+1,
  pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>cell+Math.floor(i/4)*64+i%4).sort((a,b)=>a-b)}],
  poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}]};
 assert.ok(enqueueAction(r.actionQueues,id,{type:'pool',poolId:'pool-1',actionId:'swim'}));
 assert.ok(enqueueAction(r.actionQueues,id,object('sofa')));
 const other=enqueueAction(r.actionQueues,'alex',object('shower'));assert.ok(other);assert.ok(parkQueuedHead(r.actionQueues,'alex',other.seq,'resource-busy',r.minutes));
 // Strict bound migration accepts only canonical V1 bytes. Normalize the
 // authored pool/queue fixture using the same native loader as production.
 return {r:loadHousehold(copy(r)),id};
}
async function active(mode,extra=false){
 const {r,id}=fixture(extra),{c,p}=await bootFixture(mode,r);
 try{
  if(extra)await tap(p,'#queue-'+id);
  await tap(p,'#pause-btn');
  await p.waitForFunction(({mode,id})=>{
   const r=JSON.parse(__LifeSimWorldReadQA.rootBytes()),a=mode==='bound'?r.people?.[id]?.actor:id==='mira'?r.otherSim:r.population?.residentsById?.[id]?.actor;
   return a?.action?.id==='swim'&&a.action.stage==='swimming'&&r.actionQueues.byResident[id]?.[0]?.actionId==='sofa';
  },{mode,id},{timeout:65000});
  await tap(p,'#pause-btn');
  const before=await root(p);assert.equal(before.paused,true);assert.equal(actor(before,mode,id).action.stage,'swimming');
  return {c,p,id};
 }catch(e){await c.close();throw e;}
}
async function commit(p,selector,mode,fault){
 await arm(p,selector,mode==='v1'?key:bound,fault);await tap(p,selector);return finish(p);
}
async function verifySuccess(p,selector,mode,id){
 const before=await root(p),saved=await bytes(p),expected=desired(before,mode,id);
 assert.equal(await commit(p,selector,mode,'none'),1);
 assert.deepEqual(await root(p),expected);
 const values=await bytes(p),restored=persisted(mode,values),a=savedResidentActor(restored,id);
 assert.equal(a.action.stage,'exiting');assert.equal(a.action.exitRequested,'cancelled');
 assert.equal(a.action.runId,actor(before,mode,id).action.runId);
 assert.deepEqual(restored.actionQueues,before.actionQueues);
 if(mode==='bound')assert.equal(values[0],saved[0]);
 assert.match(await p.locator('#toast').innerText(),/безопасный выход/);
 return {expected,values};
}
async function openProfile(p,id){
 await tap(p,'#queue-close');await tap(p,'#pick-'+id);await tap(p,'#view-toggle');await tap(p,'#r91-profile-entry');
 await p.locator('#cas-resident-details').waitFor({state:'visible'});
 assert.equal((await status(p)).hud,id);
}
async function openGround(p,id){
 await tap(p,'#queue-close');await tap(p,'#pick-'+id);await tap(p,'#view-toggle');await tap(p,'#menu-lot-camera-btn');
 // Existing LOT-D2c world point projection; only read camera geometry.
 // The menu is opened with a real touchscreen event, not a QA command.
 const points=await p.evaluate(async()=>{
  const {Application,Vec3}=await import('playcanvas');
  const cam=Application.getApplication().root.findComponent('camera'),rect=document.getElementById('game-canvas').getBoundingClientRect();
  return [[8.1,-6.4],[8.6,-6.4],[8.1,-6.9],[7.75,-6],[8.7,-6]].map(([x,z])=>{
   const q=cam.worldToScreen(new Vec3(x,-.475,z));return {x:Math.round(rect.left+q.x),y:Math.round(rect.top+q.y)};
  }).filter(q=>document.elementFromPoint(q.x,q.y)?.id==='game-canvas');
 });
 assert.ok(points.length,'visible pool surface');
 for(const q of points){
  const n=await p.evaluate(()=>window.__queueTouches);await p.touchscreen.tap(q.x,q.y);
  assert.ok(await p.evaluate(n=>window.__queueTouches>n,n));
  try{await p.locator(groundStop).waitFor({state:'visible',timeout:1500});break;}catch{}
 }
 await p.locator(groundStop).waitFor({state:'visible',timeout:8000});
 assert.match(await p.locator('#ground-walk-title').textContent(),/Бассейн/);
}
try{
 for(const mode of ['v1','bound']){
  const {c,p,id}=await active(mode);
  try{
   assert.equal((await status(p)).selected,'alex');
   await retain(p,stop);await tap(p,'#queue-close');await tap(p,'#plan-peek');await tap(p,'#queue-mira');
   const old=await root(p),oldBytes=await bytes(p);
   assert.equal(await staleClick(p),0);assert.deepEqual(await root(p),old);assert.deepEqual(await bytes(p),oldBytes);
   assert.equal(await commit(p,stop,mode,'quota'),1);assert.deepEqual(await root(p),old);assert.deepEqual(await bytes(p),oldBytes);
   assert.match(await p.locator('#toast').innerText(),/Недостаточно места/);
   await verifySuccess(p,stop,mode,id);
   assert.equal((await status(p)).selected,'alex');assert.equal((await status(p)).queue,'mira');
   assert.match(await p.locator('#queue-feedback').innerText(),/безопасный выход/);
   console.log('WORLD_POOL_STOP_QUEUE_PASS',JSON.stringify({mode,peer:id,staleWrites:0,quotaUnchanged:true,oneWrite:true,ownerOnly:true}));
  }finally{await c.close();}
 }
 for(const mode of ['v1','bound']){
  const {c,p,id}=await active(mode,mode==='v1');
  try{
   await openProfile(p,id);await verifySuccess(p,profileStop,mode,id);
   assert.equal(await p.evaluate(()=>document.activeElement?.id),'cas-details-close');
   console.log('WORLD_POOL_STOP_PROFILE_PASS',JSON.stringify({mode,id,oneWrite:true,ownerOnly:true,durable:true}));
  }finally{await c.close();}
 }
 for(const mode of ['v1','bound']){
  const {c,p,id}=await active(mode);
  try{
   await openGround(p,id);
   if(mode==='v1'){
    await verifySuccess(p,groundStop,mode,id);
    assert.ok(await p.locator('#ground-walk-menu').isHidden());
   }else{
    const before=await root(p),saved=await bytes(p);
    assert.equal(await commit(p,groundStop,mode,'after-throw'),1);
    assert.deepEqual(await root(p),before);assert.equal((await status(p)).locked,true);
    const committed=await bytes(p);assert.equal(committed[0],saved[0]);
    assert.equal(savedResidentActor(persisted(mode,committed),id).action.exitRequested,'cancelled');
    await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
    const restored=await root(p);assert.equal(actor(restored,mode,id).action.exitRequested,'cancelled');
    assert.deepEqual(restored.actionQueues,before.actionQueues);
   }
   console.log('WORLD_POOL_STOP_GROUND_PASS',JSON.stringify({mode,id,trustedTouch:true,oneWrite:true,uncertaintyReload:mode==='bound'}));
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_POOL_STOP_COMPLETE',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
