/** LOT: actual trusted WebKit touch, unified parcel tabs and cross-section journal. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {copy,ok,storage} from './world-02-disjoint-sessions-fixture.mjs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {findMarketPlacement,buyMarketItem,sellMarketItem} from '../src/furniture-shop.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_BOUND_SHA);
const key=SAVE_KEY,bound=key+'.population-v1';
const browser=await webkit.launch(),errors=[];
const read=p=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
const status=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
const bytes=p=>p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
async function tap(p,selector){const l=p.locator(selector).first();await l.waitFor({state:'visible'});const n=await p.evaluate(()=>window.__lotTouches);await l.tap();assert.ok(await p.evaluate(n=>window.__lotTouches>n,n));}
const action=(p,id)=>tap(p,'[data-parcel-action="'+id+'"]');
const shell=p=>p.locator('.app-shell');
function fixture(mode){
 let r=newHousehold('2026-11-26');setHouseholdAutonomy(r,false);r=loadHousehold(copy(r));
 r.paused=true;r.otherSim.paused=true;
 const pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');assert.ok(pose);
 const buy=ok(buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose));
 r.world.furniture=buy.world;r.shop=buy.shop;
 const source=JSON.stringify(loadHousehold(copy(r)));
 if(mode==='v1')return {source,envelope:null,instanceId:buy.instanceId};
 const st=storage(source,key,bound),s=openIndependentStorageSession(st,key,bound);
 assert.equal(s.status,'ready',s.reason);ok(s.write());
 return {source,envelope:st.getItem(bound),instanceId:buy.instanceId};
}
const domain=r=>Object.fromEntries(['world','shop','actionQueues','kitchen','homeMarket','careerSystem','householdBills'].map(k=>[k,r[k]]));
try{
 for(const mode of ['v1','bound']){
  const {source,envelope,instanceId}=fixture(mode),c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await c.addInitScript(({key,bound,source,envelope,tour})=>{
    if(location.protocol!=='http:'||window.top!==window)return;
    if(!sessionStorage.getItem('lot-seeded')){localStorage.setItem(key,source);if(envelope!==null)localStorage.setItem(bound,envelope);sessionStorage.setItem('lot-seeded','1');}
    localStorage.setItem(tour,'done');window.__lotTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__lotTouches++;},true);
   },{key,bound,source,envelope,tour:UI_TOUR_STORAGE_KEY});
   const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
   await p.goto('http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
   await p.locator('#loading').waitFor({state:'hidden',timeout:110000});assert.ok((await status(p)).lease&&!(await status(p)).locked);
   await tap(p,'#home-open');await tap(p,'#home-build');
   assert.equal(await shell(p).getAttribute('data-build-mode'),'true');
   const old=await read(p);
   for(const [section,flag] of [['yard','outdoor'],['pool','outdoor'],['furniture','furnish']]){
    await action(p,'section:'+section);
    assert.equal(await shell(p).getAttribute('data-parcel'),section);
    assert.equal(await shell(p).getAttribute('data-'+flag+'-mode'),'true');
    assert.deepEqual(domain(await read(p)),domain(old));
   }
   await action(p,'group:owned');await action(p,'select:'+instanceId);
   const quote=ok(sellMarketItem(old.world.furniture,old.shop,instanceId));
   await action(p,'sell');
   const sold=await read(p);
   assert.equal(sold.shop.credits,old.shop.credits+quote.amount);
   assert.equal(sold.world.furniture.instances.some(i=>i.instanceId===instanceId),false);
   await action(p,'section:house');
   await action(p,'undo');
   const undone=await read(p);
   assert.equal(undone.shop.credits,old.shop.credits);
   assert.deepEqual(undone.world.furniture.instances,old.world.furniture.instances);
   await action(p,'section:yard');await action(p,'redo');
   const redone=await read(p);
   assert.equal(redone.shop.credits,sold.shop.credits);
   assert.deepEqual(redone.world.furniture.instances,sold.world.furniture.instances);
   for(const k of ['construction','outdoors'])assert.deepEqual(redone.world[k],old.world[k],k);
   for(const k of ['actionQueues','kitchen','homeMarket','careerSystem','householdBills'])assert.deepEqual(redone[k],old[k],k);
   await action(p,'exit');
   assert.equal(await shell(p).getAttribute('data-parcel'),null);
   const values=await bytes(p);
   if(mode==='bound')assert.equal(values[0],source);
   const restored=mode==='v1'?loadHousehold(JSON.parse(values[0])):openIndependentStorageSession(storage(source,key,bound,values[1]),key,bound).root;
   assert.ok(restored);assert.deepEqual(domain(restored),domain(redone));
   console.log('WORLD_LOT_TOUCH_PASS',JSON.stringify({mode,tabs:4,crossSectionUndo:true,crossSectionRedo:true,durable:true}));
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_LOT_COMPLETE',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
