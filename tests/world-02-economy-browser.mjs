/** Representative real trusted touch for native household bill payment. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {copy,ok,storage} from './world-02-disjoint-sessions-fixture.mjs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {householdBillView,payHouseholdBill} from '../src/household-bills.js';
import {findMarketPlacement,buyMarketItem,sellMarketItem} from '../src/furniture-shop.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_BOUND_SHA);
const key=SAVE_KEY,bound=key+'.population-v1',pay='.finance-bill-pay';
const browser=await webkit.launch(),errors=[];
const read=p=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
const status=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
const bytes=p=>p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
async function tap(p,selector){const l=p.locator(selector).first();await l.waitFor({state:'visible'});const n=await p.evaluate(()=>window.__economyTouches);await l.tap();assert.ok(await p.evaluate(n=>window.__economyTouches>n,n));}
async function arm(p,target,fault,selector=pay){
 await p.evaluate(({pay,target,fault})=>{
  const listener=e=>{if(!e.isTrusted||!e.target.closest?.(pay))return;document.removeEventListener('click',listener,true);
   const set=Storage.prototype.setItem;let writes=0,restored=false;
   Storage.prototype.setItem=function(k,v){if(k!==target)return set.call(this,k,v);writes++;if(fault==='quota')throw new DOMException('test quota','QuotaExceededError');return set.call(this,k,v);};
   const end=()=>{if(!restored){restored=true;Storage.prototype.setItem=set;}window.removeEventListener('click',finish);};
   const finish=event=>{if(event===e)end();};
   window.addEventListener('click',finish);setTimeout(end,0);
   window.__economyEnd=()=>{end();delete window.__economyEnd;return writes;};
  };document.addEventListener('click',listener,true);
 },{pay:selector,target,fault});
}
function fixture(mode){
 let r=newHousehold('2026-11-26');setHouseholdAutonomy(r,false);r.minutes+=8*1440;
 r=loadHousehold(copy(r));r.paused=true;r.otherSim.paused=true;
 assert.equal(householdBillView(r).unpaidCount,1);
 const pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');assert.ok(pose);
 const buy=ok(buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose));
 r.world.furniture=buy.world;r.shop=buy.shop;
 const instanceId=buy.instanceId;
 const source=JSON.stringify(loadHousehold(copy(r)));
 if(mode==='v1')return {source,envelope:null,instanceId};
 const st=storage(source,key,bound),s=openIndependentStorageSession(st,key,bound);
 assert.equal(s.status,'ready',s.reason);ok(s.write());
 return {source,envelope:st.getItem(bound),instanceId};
}
const domain=r=>Object.fromEntries(['shop','financialHistory','householdBills','kitchen','homeMarket','world','careerSystem','actionQueues'].map(k=>[k,r[k]]));
try{
 for(const mode of ['v1','bound']){
  const {source,envelope,instanceId}=fixture(mode),c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await c.addInitScript(({key,bound,source,envelope,tour})=>{
    if(location.protocol!=='http:'||window.top!==window)return;
    if(!sessionStorage.getItem('economy-seeded')){localStorage.setItem(key,source);if(envelope!==null)localStorage.setItem(bound,envelope);sessionStorage.setItem('economy-seeded','1');}
    localStorage.setItem(tour,'done');window.__economyTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__economyTouches++;},true);
   },{key,bound,source,envelope,tour:UI_TOUR_STORAGE_KEY});
   const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
   await p.goto('http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
   await p.locator('#loading').waitFor({state:'hidden',timeout:110000});assert.ok((await status(p)).lease&&!(await status(p)).locked);
   await tap(p,'#family-balance-chip');await p.locator(pay).waitFor({state:'visible'});
   const old=await read(p),saved=await bytes(p),target=mode==='v1'?key:bound,tx=ok(payHouseholdBill(old));
   await arm(p,target,'quota');await tap(p,pay);assert.equal(await p.evaluate(()=>window.__economyEnd()),1);
   assert.deepEqual(domain(await read(p)),domain(old));assert.deepEqual(await bytes(p),saved);
   await arm(p,target,'none');await tap(p,pay);assert.equal(await p.evaluate(()=>window.__economyEnd()),1);
   const current=await read(p),values=await bytes(p),wanted={...domain(old),shop:tx.shop,financialHistory:tx.financialHistory,householdBills:tx.householdBills};
   assert.deepEqual(domain(current),wanted);
   if(mode==='bound')assert.equal(values[0],source);
   const reopened=mode==='v1'?loadHousehold(JSON.parse(values[0])):openIndependentStorageSession(storage(source,key,bound,values[1]),key,bound).root;
   assert.ok(reopened);assert.deepEqual(domain(reopened),wanted);
   assert.equal(householdBillView(reopened).unpaidCount,0);
   console.log('WORLD_ECONOMY_BILL_TOUCH_PASS',JSON.stringify({mode,quotaUnchanged:true,oneWrite:true,ownerOnly:true,durable:true}));
   // Actual unified parcel controls reach the native furniture editor sale.
   await tap(p,'.career-phone-x');
   await tap(p,'#home-open');await tap(p,'#home-furnish');
   await tap(p,'[data-parcel-action="group:owned"]');
   await tap(p,'[data-parcel-action="select:'+instanceId+'"]');
   const sell='[data-parcel-action="sell"]';
   const oldSale=await read(p),oldSaleBytes=await bytes(p);
   const quote=ok(sellMarketItem(oldSale.world.furniture,oldSale.shop,instanceId));
   await arm(p,target,'quota',sell);await tap(p,sell);
   assert.equal(await p.evaluate(()=>window.__economyEnd()),1);
   assert.deepEqual(domain(await read(p)),domain(oldSale));assert.deepEqual(await bytes(p),oldSaleBytes);
   await arm(p,target,'none',sell);await tap(p,sell);
   assert.equal(await p.evaluate(()=>window.__economyEnd()),1);
   const sold=await read(p),saleBytes=await bytes(p);
   assert.equal(sold.shop.credits,oldSale.shop.credits+quote.amount);
   assert.equal(sold.world.furniture.instances.some(i=>i.instanceId===instanceId),false);
   const receipt=sold.financialHistory.entries.at(-1);
   assert.equal(receipt.kind,'sale');assert.equal(receipt.sourceId,instanceId);assert.equal(receipt.delta,quote.amount);
   for(const k of ['householdBills','kitchen','homeMarket','careerSystem','actionQueues'])
     assert.deepEqual(sold[k],oldSale[k],k);
   if(mode==='bound')assert.equal(saleBytes[0],source);
   const saleReload=mode==='v1'?loadHousehold(JSON.parse(saleBytes[0])):openIndependentStorageSession(storage(source,key,bound,saleBytes[1]),key,bound).root;
   assert.ok(saleReload);assert.deepEqual(saleReload.shop,sold.shop);
   assert.deepEqual(saleReload.financialHistory,sold.financialHistory);assert.deepEqual(saleReload.world.furniture,sold.world.furniture);
   console.log('WORLD_ECONOMY_FURNITURE_TOUCH_PASS',JSON.stringify({mode,quotaUnchanged:true,oneWrite:true,ownerOnly:true,durable:true}));
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_ECONOMY_COMPLETE',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
