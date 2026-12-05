/** Actual parcel UI, accepted mesh, saved attachment, atomic failure, lifecycle. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
import {newHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {buyMarketItem,newFurnitureShop} from '../src/furniture-shop.js';
import {surfacePlacementCandidates} from '../src/furniture-support-picking.js';
const out='artifacts/furniture-surfaces';mkdirSync(out,{recursive:true});
const engine=process.env.BROWSER_ENGINE||'webkit',reports=[];
const browser=await ({webkit,chromium}[engine]).launch({headless:true});
try{
 for(const [width,height,nested,supportSku] of [[390,844,false,'dresser.arch'],[320,568,false,'dresser.arch'],[390,844,true,'dresser.arch'],[390,844,false,'diningtable.farm'],[390,844,false,'diningtable.oval']]){
  if(process.env.SUPPORT_SKU_FILTER&&!supportSku.includes(process.env.SUPPORT_SKU_FILTER))continue;
  const root=newHousehold();root.paused=root.otherSim.paused=true;setHouseholdAutonomy(root,false);
  const dresserId='shop-support-100',dining=supportSku.startsWith('diningtable.'),price=dining?(supportSku.endsWith('farm')?420:470):340;let parentId=dresserId,childId='shop-meshsmall-1',expectedY=dining?(supportSku.endsWith('farm')?.8600000143051147:.8550000190734863):1.097499966621399,parentResale=Math.round(price*.7);
  root.world.furniture.instances.push({instanceId:parentId,prefabId:dining?'diningtable':'dresser',itemDefinitionId:supportSku,purchasePriceCredits:price,x:8,z:0,yaw:0,location:'home'});
  if(nested){
   const pose=surfacePlacementCandidates(root.world.furniture,dresserId,'top',0)[0];
   const table=buyMarketItem(root.world.furniture,root.shop,'legacy.table',pose,{readySupportInstanceIds:[dresserId]});assert.ok(table.ok,table.reason);
   root.world.furniture=table.world;root.shop=table.shop;parentId=table.instanceId;childId='shop-meshsmall-2';expectedY+=.46;parentResale=175;
  }
  const initialCredits=root.shop.credits,caseId=width+'-'+supportSku+(nested?'-nested':'');
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
  await context.addInitScript(({root,key,tour})=>{
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(root));localStorage.setItem(tour,'done');
   const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
    if(window.__failSupportWrite&&k===key)throw new DOMException('Injected quota failure','QuotaExceededError');
    return original.call(this,k,v);
   };
  },{root,key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto((process.env.BASE_URL||'http://127.0.0.1:8765/')+'?furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
   await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
   await page.waitForFunction(id=>window.__LifeSimFurnitureVisualQA?.()[id]?.phase==='ready'&&__LifeSimFurnitureVisualQA()[id].modelMeshes>0,parentId);
   await page.evaluate(async id=>{__LifeSimFocusObjectQA(id,30);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));},parentId);
   const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
   const state=async()=>{const r=await saved();return {rows:r.world.furniture.instances,credits:r.shop.credits,version:r.version};};
   const action=id=>page.locator(`[data-parcel-action="${id}"]`);
   await page.locator('#home-open').tap();await page.locator('#home-furnish').tap();
   await action('group:shop').tap();
   await page.locator('[data-item-id="mesh.bedside_lamp"]').scrollIntoViewIfNeeded();
   await page.locator('[data-item-id="mesh.bedside_lamp"]').tap();await action('try').tap();
   await action('supports').tap();await action('surface:'+parentId+'/'+(nested||dining?'tabletop':'top')).tap();
   assert.ok(await action('apply').isEnabled(),await page.locator('#parcel-editor').innerText());
   const previewY=await page.evaluate(async()=>{
    const {Application}=await import('playcanvas');return Application.getApplication().root.findByName('Unsaved furniture placement preview').getPosition().y;
   });assert.ok(Math.abs(previewY-expectedY)<1e-6);
   const before=await state();await page.evaluate(()=>window.__failSupportWrite=true);await action('apply').tap();
   await page.waitForFunction(()=>document.querySelector('#parcel-editor').textContent.includes('Не удалось сохранить'));
   assert.deepEqual(await state(),before,'failed persistence must not change owned world or wallet');
   assert.equal(await page.evaluate(id=>Boolean(__LifeSimFurnitureVisualQA()[id]),childId),false,'no live child after rejected write');
   await page.evaluate(()=>window.__failSupportWrite=false);await action('apply').tap();
   await page.waitForFunction(({key,id})=>JSON.parse(localStorage.getItem(key)).world.furniture.instances.some(i=>i.instanceId===id&&i.support),{key:SAVE_KEY,id:childId});
   await page.waitForFunction(id=>__LifeSimFurnitureVisualQA()[id]?.phase==='ready'&&__LifeSimFurnitureVisualQA()[id].modelMeshes===1,childId);
   const placed=await state(),child=placed.rows.find(i=>i.instanceId===childId);
   assert.equal(child.support.parentInstanceId,parentId);assert.equal(child.purchasePriceCredits,120);assert.equal(placed.credits,initialCredits-120);
   const modelId=await page.evaluate(id=>__LifeSimFurnitureVisualQA()[id].modelId,childId);
   const childY=await page.evaluate(async id=>{const {Application}=await import('playcanvas');return Application.getApplication().root.findByName('F2 purchased / '+id).getPosition().y;},childId);
   assert.ok(Math.abs(childY-previewY)<1e-6,'preview and committed instance have identical elevation');
   await action('group:owned').tap();await action('select:'+dresserId).tap();await action('rotate').tap();await action('apply').tap();
   const rotated=await state();assert.equal(rotated.rows.find(i=>i.instanceId===parentId).yaw,90);assert.equal(rotated.rows.find(i=>i.instanceId===childId).yaw,90);
   assert.deepEqual(rotated.rows.find(i=>i.instanceId===childId).support,child.support);
   await action('group:owned').tap();await action('select:'+parentId).tap();await action('store').tap();
   const stored=await state();assert.ok(stored.rows.filter(i=>[parentId,childId].includes(i.instanceId)).every(i=>i.location==='storage'));
   assert.equal(await page.evaluate(id=>__LifeSimFurnitureVisualQA()[id].modelMeshes,childId),0);
   await action('undo').tap();await page.waitForFunction(id=>__LifeSimFurnitureVisualQA()[id]?.modelMeshes===1,childId);
   assert.equal(await page.evaluate(id=>__LifeSimFurnitureVisualQA()[id].modelId,childId),modelId);
   await action('exit').tap();await page.evaluate(async id=>{__LifeSimFocusObjectQA(id,30);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));},parentId);
   await page.screenshot({path:`${out}/${engine}-${caseId}-composition.png`});
   await page.locator('#home-open').tap();await page.locator('#home-furnish').tap();
   await action('group:owned').tap();await action('select:'+parentId).tap();page.once('dialog',d=>d.accept());await action('sell').tap();
   const sold=await state();assert.equal(sold.rows.some(i=>i.instanceId===parentId),false);
   const remaining=sold.rows.find(i=>i.instanceId===childId);assert.equal(remaining.location,'storage');assert.equal(remaining.support,undefined);assert.equal(remaining.purchasePriceCredits,120);assert.equal(sold.credits,initialCredits-120+parentResale);
   await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
   const reloaded=await state();assert.deepEqual(reloaded,sold);assert.equal(reloaded.version,1);assert.deepEqual(errors,[]);
   reports.push({width,height,nested,supportSku,previewY,childY,modelId,placed,rotated,sold,reloaded,errors});
  }catch(error){await page.screenshot({path:`${out}/${engine}-${caseId}-failure.png`}).catch(()=>{});console.error(await page.evaluate(()=>({qa:window.__LifeSimFurnitureVisualQA?.(),saved:JSON.parse(localStorage.getItem('lifesim.room01.v1'))?.world?.furniture})));console.error(await page.locator('#parcel-editor').innerText().catch(()=>''));throw error;}
  finally{await context.close();}
 }
 writeFileSync(`${out}/${engine}-attachments-report.json`,JSON.stringify({engine,version:browser.version(),reports},null,2));
 console.log('FURNITURE_ATTACHMENTS_BROWSER_PASS',engine,reports.map(r=>r.width).join(','));
}finally{await browser.close();}
