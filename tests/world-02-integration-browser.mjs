/** INTEGRATION: one bound native save across admission, queue, bill, lot journal and lifecycle. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {enqueueAction,prepareQueueEdit} from '../src/action-queue.js';
import {householdBillView,payHouseholdBill} from '../src/household-bills.js';
import {findMarketPlacement,buyMarketItem,sellMarketItem} from '../src/furniture-shop.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_READ_SHA);
const key=SAVE_KEY,bound=key+'.population-v1',copy=x=>JSON.parse(JSON.stringify(x)),ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
let root=newHousehold('2026-11-26');root.minutes+=8*1440;root=loadHousehold(copy(root));
setHouseholdAutonomy(root,false);
root.paused=true;root.otherSim.paused=true;
assert.equal(householdBillView(root).unpaidCount,1);
const pose=findMarketPlacement(root.world.furniture,root.shop,'easel.starter');assert.ok(pose);
const bought=ok(buyMarketItem(root.world.furniture,root.shop,'easel.starter',pose));root.world.furniture=bought.world;root.shop=bought.shop;
const task=enqueueAction(root.actionQueues,'mira',{type:'object',actionId:'bed',targetInstanceId:'home-bed-1'});assert.ok(task);
const made=ok(proposeCharacterCreation(root,{identity:{firstName:'Вера',lastName:'Тест',lifeStage:'adult'},
 personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
 appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
const id=made.id,source=JSON.stringify(loadHousehold(copy(made.root)));
const mem=new Map([[key,source]]),session=openIndependentStorageSession({getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)},key,bound);
assert.equal(session.status,'ready',session.reason);ok(session.write());
const browser=await webkit.launch(),errors=[];
const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
const status=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
const view=async p=>ok(await p.evaluate(()=>__LifeSimWorldReadQA.read())).view;
const person=(v,id)=>v.people.find(p=>p.id===id);
const state=p=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
const shared=r=>Object.fromEntries(['world','shop','financialHistory','householdBills','kitchen','homeMarket'].map(k=>[k,r[k]]));
async function tap(p,selector,reload=false){
 const l=p.locator(selector);await l.waitFor({state:'visible',timeout:20000});const n=await p.evaluate(()=>window.__popTouch);
 if(reload){await p.evaluate(()=>sessionStorage.removeItem('population-retired'));await Promise.all([p.waitForNavigation({waitUntil:'domcontentloaded',timeout:100000}),l.tap()]);assert.deepEqual(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('population-retired'))),{adopted:false,ok:false,reason:'read-session-not-adopted'});}
 else{await l.tap();assert.ok(await p.evaluate(n=>window.__popTouch>n,n));}
}
async function ready(p,ids){
 await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
 await p.waitForFunction(()=>window.__LifeSimWorldReadQA?.status().ready===true,null,{timeout:20000});
 assert.equal((await status(p)).locked,false);
 const v=await view(p);assert.equal(v.mode,'integrated-native');assert.deepEqual(v.localIds.slice().sort(),ids.slice().sort());return v;
}
async function profile(p,id,status){
 await tap(p,'#view-toggle');await tap(p,'#menu-cas-create-btn');await p.locator('#cas-create-dialog[open]').waitFor();
 await tap(p,'.r91-registry-filters summary');await p.locator('#cas-registry-filter').selectOption(status);await tap(p,'#cas-profile-'+id);
}
try{
 await ctx.addInitScript(({key,bound,source,checkpoint,tour})=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  if(localStorage.getItem(key)===null){localStorage.setItem(key,source);localStorage.setItem(bound,checkpoint);}
  localStorage.setItem(tour,'done');window.__popTouch=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__popTouch++;},true);
  window.addEventListener('pagehide',()=>{const q=window.__LifeSimWorldReadQA;if(!q||!q.status().reloading)return;const r=q.read();sessionStorage.setItem('population-retired',JSON.stringify({adopted:q.status().adopted,ok:r.ok,reason:r.reason}));});
 },{key,bound,source,checkpoint:mem.get(bound),tour:UI_TOUR_STORAGE_KEY});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto('http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
 let v=await ready(p,['alex','mira']);assert.equal(person(v,id).status,'unassigned');assert.equal(person(v,id).lotId,null);
 const initialShared=shared(await state(p));
 await profile(p,id,'unassigned');await tap(p,'#cas-admit-'+id,true);
 v=await ready(p,['alex','mira',id]);const home=person(v,id);assert.equal(home.status,'resident');assert.equal(home.lotId,v.mapping.lotId);
 assert.deepEqual(shared(await state(p)),initialShared);
 // Inspect a peer queue while Alex remains controlled; then pay a household bill.
 await tap(p,'#pick-alex');await tap(p,'#plan-peek');await tap(p,'#queue-mira');
 assert.equal((await status(p)).queue,'mira');assert.equal((await status(p)).selected,'alex');
 const beforeQueue=await state(p),wantedQueue=ok(prepareQueueEdit(beforeQueue.actionQueues,{type:'remove-pending',residentId:'mira',seq:task.seq},beforeQueue.minutes)).queues;
 await tap(p,'#queue-items li:not([data-state="blocked"]) button[aria-label^="Удалить из очереди"]');
 assert.deepEqual((await state(p)).actionQueues,wantedQueue);assert.deepEqual(shared(await state(p)),initialShared);
 await tap(p,'#queue-close');
 await tap(p,'#family-balance-chip');const oldBill=await state(p),bill=ok(payHouseholdBill(oldBill));
 await tap(p,'.finance-bill-pay');
 const paid=await state(p);assert.deepEqual(paid.shop,bill.shop);assert.deepEqual(paid.financialHistory,bill.financialHistory);assert.deepEqual(paid.householdBills,bill.householdBills);
 assert.deepEqual(paid.actionQueues,wantedQueue);assert.deepEqual(paid.world,oldBill.world);
 await tap(p,'.career-phone-x');
 // Native lot sale, cross-tab undo and redo must not undo the prior bill or queue edit.
 await tap(p,'#home-open');await tap(p,'#home-build');
 const act=async action=>tap(p,'[data-parcel-action="'+action+'"]');
 await act('section:furniture');await act('group:owned');await act('select:'+bought.instanceId);
 const oldSale=await state(p),quote=ok(sellMarketItem(oldSale.world.furniture,oldSale.shop,bought.instanceId));
 await act('sell');const sold=await state(p);
 assert.equal(sold.shop.credits,oldSale.shop.credits+quote.amount);assert.equal(sold.world.furniture.instances.some(i=>i.instanceId===bought.instanceId),false);
 await act('section:house');await act('undo');const undone=await state(p);
 assert.equal(undone.shop.credits,oldSale.shop.credits);assert.deepEqual(undone.world.furniture.instances,oldSale.world.furniture.instances);
 await act('section:yard');await act('redo');await act('exit');
 const edited=await state(p);
 assert.equal(edited.shop.credits,sold.shop.credits);assert.deepEqual(edited.world.furniture.instances,sold.world.furniture.instances);
 assert.deepEqual(edited.householdBills,paid.householdBills);assert.deepEqual(edited.actionQueues,wantedQueue);
 const finalShared=shared(edited);
 await tap(p,'#pick-'+id);assert.equal((await status(p)).hud,id);
 await profile(p,id,'resident');await tap(p,'#cas-evict-'+id,true);
 v=await ready(p,['alex','mira']);assert.equal(person(v,id).status,'unhoused');assert.equal(person(v,id).lotId,null);
 assert.notEqual((await status(p)).hud,id);assert.equal(await p.locator('#pick-'+id).count(),0);
 await profile(p,id,'unhoused');await tap(p,'#cas-readmit-'+id,true);
 v=await ready(p,['alex','mira',id]);assert.deepEqual(person(v,id),home);
 assert.deepEqual(shared(await state(p)),finalShared);
 await p.reload({waitUntil:'domcontentloaded'});v=await ready(p,['alex','mira',id]);assert.deepEqual(person(v,id),home);
 assert.deepEqual(shared(await state(p)),finalShared);
 assert.deepEqual((await state(p)).actionQueues.mira,edited.actionQueues.mira);
 assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),source);
 assert.deepEqual(errors,[]);console.log('WORLD_INTEGRATION_TOUCH_PASS',JSON.stringify({head,webkit:browser.version(),id,admit:true,queue:true,bill:true,lotUndoRedo:true,moveOut:true,readmit:true,reload:true,sourcePreserved:true,errors}));
}finally{await ctx.close();await browser.close();}
