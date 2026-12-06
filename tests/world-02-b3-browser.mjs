/** WORLD B3: actual marketplace ownership, durable destinations and native .30 arrival.
 * Read-only game observations; fixture seeding and event-scoped storage faults only.
 * One 90-second wall budget per mode. Automated WebKit, not physical iPhone acceptance.
 */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {DEFAULT_DWELLING_ID} from '../src/resident-membership.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {quotePantryDelivery,KITCHEN_RESTOCK_LABELS} from '../src/kitchen-market.js';
import {quoteReadyMeal,DELIVERY_GAME_MINUTES} from '../src/ready-food.js';
import {READY_MEAL_IDS,readyMeal} from '../src/ready-meal-catalog.js';
import {homeMarketListing,quoteHomeDelivery} from '../src/marketplace-home.js';

const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const tree=execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();
assert.equal(head,process.env.WORLD_READ_SHA,'exact checked-out candidate');
const key=SAVE_KEY,bound=key+'.population-v1',MODE_BUDGET_MS=90000;
const url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason??'expected success');return x;};
const scope={schema:1,cityId:'legacy-local-city',householdId:'legacy-local-household',
 dwellingId:DEFAULT_DWELLING_ID,lotId:'legacy-local-lot'};
const ownerEffect=(row,domain)=>assert.deepEqual(row?.ownedEffect,{...scope,domain,effectId:row.id});
const economy=r=>copy(Object.fromEntries(['shop','financialHistory','homeMarket','kitchen','world',
 'householdBills','careerSystem','actionQueues'].map(k=>[k,r[k]])));
const deliveries=r=>({pantry:r.kitchen.pantryDeliveries,ready:r.kitchen.deliveries,home:r.homeMarket.orders});
const portions=(r,id=null)=>r.kitchen.prepared.reduce((n,x)=>n+(id===null||x.recipeId===id?x.portions:0),0);

function fixture(mode){
 let root=loadHousehold(copy(newHousehold('2026-11-21'))),residentId=null;
 if(mode==='bound'){
  for(let i=0;i<2;i++){
   const made=ok(proposeCharacterCreation(root,{identity:{firstName:i?'Ожидание':'Вера',lastName:'Тест',lifeStage:'adult'},
    personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
    appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
   root=made.root;
   if(i===0){residentId=made.id;root=ok(proposeResidentAdmission(root,made.id)).root;}
  }
 }
 setHouseholdAutonomy(root,false);
 root=loadHousehold(copy(root));
 assert.equal(root.paused,false);
 assert.equal(Math.floor(root.minutes/1440),Math.floor((root.minutes+DELIVERY_GAME_MINUTES+5)/1440),'fixture avoids daily stock rollover');
 const source=JSON.stringify(root),map=new Map([[key,source]]);
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 if(mode==='bound'){
  const session=openIndependentStorageSession(storage,key,bound);
  assert.equal(session.status,'ready',session.reason);ok(session.write());
  for(const id of ['alex','mira'])ok(session.residence({type:'move-out',id,confirmed:true}));
  assert.equal(session.root.selectedSim,residentId);
 }
 return {source,checkpoint:map.get(bound)??null,activeIds:mode==='bound'?[residentId]:['alex','mira']};
}
function reopen(mode,values){
 if(mode==='v1')return loadHousehold(JSON.parse(values[0]));
 const map=new Map([[key,values[0]],[bound,values[1]]]);
 const session=openIndependentStorageSession({getItem:k=>map.get(k)??null,setItem:()=>assert.fail('readback must not write')},key,bound);
 assert.equal(session.status,'ready',session.reason);
 return session.root;
}

const browser=await webkit.launch();
try{
 for(const mode of ['v1','bound']){
  const f=fixture(mode),errors=[],started=Date.now();
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  let timer;
  try{
   await Promise.race([(async()=>{
    c.setDefaultTimeout(12000);c.setDefaultNavigationTimeout(30000);
    await c.addInitScript(({key,bound,f,tour})=>{
     if(location.protocol!=='http:'||window.top!==window)return;
     if(localStorage.getItem(key)===null){localStorage.setItem(key,f.source);if(f.checkpoint!==null)localStorage.setItem(bound,f.checkpoint);}
     localStorage.setItem(tour,'done');window.__b3Touches=0;
     document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__b3Touches++;},true);
    },{key,bound,f,tour:UI_TOUR_STORAGE_KEY});
    const p=await c.newPage();
    p.on('pageerror',e=>errors.push(e.message));p.on('crash',()=>errors.push('page crashed'));
    p.on('dialog',d=>d.accept());
    const read=()=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
    const stored=()=>p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
    async function ready(){
     await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
     await p.waitForFunction(()=>window.__LifeSimWorldReadQA?.status().ready===true,null,{timeout:15000});
     const status=await p.evaluate(()=>__LifeSimWorldReadQA.status());
     assert.ok(status.lease&&!status.locked&&!status.v1WriteUncertain&&!status.boundWriteUncertain);
     const view=ok(await p.evaluate(()=>__LifeSimWorldReadQA.read())).view;
     assert.deepEqual(view.localIds.slice().sort(),f.activeIds.slice().sort());
     for(const k of ['householdId','dwellingId','lotId'])assert.equal(view.mapping[k],scope[k]);
     const r=await read();assert.equal(r.paused,true);
     if(mode==='bound')assert.equal((await stored())[0],f.source,'frozen V1 source');
     return r;
    }
    async function tap(locator){
     assert.equal(await locator.count(),1,'one actual UI target');
     const n=await p.evaluate(()=>window.__b3Touches);
     await locator.tap();
     assert.ok(await p.evaluate(before=>window.__b3Touches>before,n),'trusted touch');
    }
    async function writeTap(locator,fault='none'){
     await locator.evaluate((element,{target,fault})=>{
      const listener=e=>{
       if(!e.isTrusted||!(element===e.target||element.contains(e.target)))return;
       document.removeEventListener('click',listener,true);
       const original=Storage.prototype.setItem;let writes=0,ended=false;
       Storage.prototype.setItem=function(k,v){
        if(this===localStorage&&k===target){writes++;if(fault==='quota')throw new DOMException('B3 quota','QuotaExceededError');}
        return original.call(this,k,v);
       };
       const end=()=>{if(!ended){ended=true;Storage.prototype.setItem=original;}window.removeEventListener('click',finish);};
       const finish=event=>{if(event===e)end();};
       window.addEventListener('click',finish);setTimeout(end,0);
       window.__b3TakeWriteTrace=()=>{end();delete window.__b3TakeWriteTrace;return writes;};
      };
      document.addEventListener('click',listener,true);
     },{target:mode==='v1'?key:bound,fault});
     await tap(locator);
     const writes=await p.evaluate(()=>{if(!window.__b3TakeWriteTrace)throw Error('trusted transaction not reached');return window.__b3TakeWriteTrace();});
     assert.equal(writes,1,'one attempted canonical write per purchase');
    }
    async function durable(live){
     const values=await stored();
     if(mode==='bound')assert.equal(values[0],f.source,'bound never rewrites V1 source');
     assert.deepEqual(economy(reopen(mode,values)),economy(live),'actual persisted native state');
    }
    const card=name=>p.locator('.career-phone-body article.career-phone-card').filter({has:p.getByText(name,{exact:true})});
    const frozen=r=>JSON.stringify({library:r.characterLibrary,...(mode==='bound'?{former:Object.fromEntries(['alex','mira'].map(id=>[id,{person:r.people[id],membership:r.linksByResident[id]}]))}:{})});
    function clocks(r){
     const actors=mode==='bound'?f.activeIds.map(id=>r.people[id].actor):[r,r.otherSim];
     for(const a of actors)assert.ok(Math.abs(a.minutes-r.minutes)<1e-6,'one local clock');
    }

    await p.goto(url,{waitUntil:'domcontentloaded'});
    const initial=await ready(),inactive=frozen(initial);
    assert.deepEqual(Object.values(deliveries(initial)).map(x=>x.length),[0,0,0]);
    assert.ok(initial.financialHistory.entries.length<=117);
    const pantry=ok(quotePantryDelivery(initial,'grains'));
    await tap(p.locator('#career-phone-toggle'));
    await tap(p.locator('.phone-platform-tile[data-phone-app="food"]'));
    const pantryButton=()=>card(KITCHEN_RESTOCK_LABELS.grains).locator('button.career-phone-primary');
    const beforeFault=await read(),faultBytes=await stored();
    await writeTap(pantryButton(),'quota');
    assert.deepEqual(economy(await read()),economy(beforeFault),'quota leaves native domains untouched');
    assert.deepEqual(await stored(),faultBytes,'quota leaves durable bytes untouched');
    await writeTap(pantryButton());
    const afterPantry=await read();
    assert.equal(afterPantry.kitchen.pantryDeliveries.length,1);
    ownerEffect(afterPantry.kitchen.pantryDeliveries[0],'delivery.pantry');
    await durable(afterPantry);

    const meal=READY_MEAL_IDS.map(id=>quoteReadyMeal(afterPantry,id,'phone')).find(q=>q.ok);
    assert.ok(meal,'available actual meal');
    const mealButton=p.locator('.ready-food-card').filter({has:p.getByText(readyMeal(meal.recipeId).label,{exact:true})}).locator('.ready-food-buy');
    await writeTap(mealButton);
    const afterReady=await read();
    assert.equal(afterReady.kitchen.deliveries.length,1);
    ownerEffect(afterReady.kitchen.deliveries[0],'delivery.ready');
    await durable(afterReady);

    const home=homeMarketListing().slice().sort((a,b)=>a.price-b.price||a.itemId.localeCompare(b.itemId))
     .map(offer=>({offer,quote:quoteHomeDelivery(afterReady,offer.itemId)})).find(x=>x.quote.ok);
    assert.ok(home,'affordable actual furniture');
    const details=p.locator('details.career-phone-worklife').filter({has:p.locator('summary').filter({hasText:'Мебель и декор'})});
    await tap(details.locator('summary'));
    await details.locator('.career-phone-market-search').fill(home.offer.name);
    await writeTap(details.locator('article.career-phone-card').filter({has:p.getByText(home.offer.name,{exact:true})}).locator('button.career-phone-primary'));
    const paid=await read(),orders=deliveries(paid);
    assert.deepEqual(Object.values(orders).map(x=>x.length),[1,1,1]);
    for(const [kind,rows] of Object.entries(orders))ownerEffect(rows[0],'delivery.'+kind);
    const price=pantry.price+meal.price+home.quote.price;
    assert.equal(paid.shop.credits,initial.shop.credits-price);
    assert.equal(paid.shop.nextId,initial.shop.nextId+1);
    const newEntries=paid.financialHistory.entries.slice(initial.financialHistory.entries.length);
    assert.equal(newEntries.length,3);assert.equal(paid.financialHistory.nextId,initial.financialHistory.nextId+3);
    for(const entry of newEntries){assert.equal(entry.kind,'purchase');ownerEffect(entry,'finance');}
    assert.equal(newEntries.reduce((n,x)=>n+x.delta,0),-price);
    assert.equal(new Set(newEntries.map(x=>x.id)).size,3);
    assert.equal(frozen(paid),inactive);
    await durable(paid);
    const expectedOrders=copy(orders),due=Math.max(...Object.values(orders).map(rows=>rows[0].dueAt));
    assert.ok(paid.minutes<due);
    await tap(p.locator('.career-phone-x'));
    await p.reload({waitUntil:'domcontentloaded'});
    const pending=await ready();
    assert.deepEqual(deliveries(pending),expectedOrders,'all durable destination markers survive pre-arrival reload');
    assert.deepEqual(economy(pending),economy(paid));assert.equal(frozen(pending),inactive);
    await durable(pending);

    function arrived(r){
     assert.deepEqual(Object.values(deliveries(r)).map(x=>x.length),[0,0,0]);
     assert.deepEqual(r.shop,paid.shop,'arrival never debits or advances the purchase sequence');
     assert.deepEqual(r.financialHistory,paid.financialHistory,'arrival never duplicates purchase receipts');
     assert.deepEqual(r.kitchen.pantry,{...initial.kitchen.pantry,grains:initial.kitchen.pantry.grains+pantry.units});
     assert.equal(portions(r),portions(initial)+1);
     assert.equal(portions(r,meal.recipeId),portions(initial,meal.recipeId)+1);
     const id=expectedOrders.home[0].instanceId,items=r.world.furniture.instances.filter(x=>x.instanceId===id);
     assert.equal(items.length,1);assert.equal(items[0].location,'storage');
     assert.equal(items[0].itemDefinitionId,home.offer.itemId);
     assert.equal(items[0].purchasePriceCredits,home.quote.price);
     assert.deepEqual(r.world.furniture.instances.filter(x=>x.instanceId!==id),initial.world.furniture.instances);
     assert.equal(r.world.furniture.revision,initial.world.furniture.revision+1);
     assert.equal(frozen(r),inactive);clocks(r);
    }
    async function runTo(at){
     const before=await read();assert.equal(before.paused,true);
     await tap(p.locator('#pause-btn'));
     await p.waitForFunction(at=>{
      const r=JSON.parse(__LifeSimWorldReadQA.rootBytes());return !r.paused&&r.minutes>=at;
     },at,{timeout:25000});
     await tap(p.locator('#pause-btn'));
     const r=await read();assert.equal(r.paused,true);
     const ticks=(r.minutes-before.minutes)/.30;
     assert.ok(ticks>=4-1e-6&&Math.abs(ticks-Math.round(ticks))<1e-5,'native .30 clock lattice');
     await p.waitForTimeout(200);assert.equal((await read()).minutes,r.minutes,'pause freezes time');
     return {r,ticks:Math.round(ticks)};
    }
    const first=await runTo(due+1.2);arrived(first.r);await durable(first.r);
    await p.reload({waitUntil:'domcontentloaded'});
    const restored=await ready();arrived(restored);await durable(restored);
    const replay=await runTo(restored.minutes+1.2);arrived(replay.r);await durable(replay.r);
    assert.deepEqual(errors,[]);
    console.log('WORLD_B3_OWNED_DELIVERY_TOUCH_PASS',JSON.stringify({head,tree,mode,webkit:browser.version(),
     activeIds:f.activeIds,domains:['delivery.pantry','delivery.ready','delivery.home','finance'],
     orders:Object.fromEntries(Object.entries(expectedOrders).map(([k,v])=>[k,v[0].id])),
     quotaUnchanged:true,oneWritePerPurchase:true,preArrivalReload:true,postArrivalReload:true,
     onceOnly:true,nativeSteps:first.ticks+replay.ticks,sourcePreserved:mode==='bound',elapsedMs:Date.now()-started}));
   })(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('WORLD B3 mode '+mode+' exceeded '+MODE_BUDGET_MS+' ms')),Math.max(1,MODE_BUDGET_MS-(Date.now()-started)));})]);
  }finally{clearTimeout(timer);await c.close();}
 }
}finally{await browser.close();}
