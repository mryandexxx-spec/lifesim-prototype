/** Sequential unchanged-SKU qualification: native rotation/storage/reload/sale. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {webkit} from 'playwright';
import {FURNITURE_PLACEABLES} from '../src/furniture-placeables.js';
import {newHousehold,setHouseholdAutonomy} from '../src/household.js';
import {buyMarketItem} from '../src/furniture-shop.js';
import {surfacePlacementCandidates} from '../src/furniture-support-picking.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const out='artifacts/furniture-surfaces';mkdirSync(out,{recursive:true});
const browser=await webkit.launch(),reports=[];
try{
 for(const d of Object.values(FURNITURE_PLACEABLES)){
  if(process.env.PLACEMENT_SKU_FILTER&&!d.sku.includes(process.env.PLACEMENT_SKU_FILTER))continue;
  console.log('PLACEABLE_START',d.sku);
  const root=newHousehold();root.paused=root.otherSim.paused=true;setHouseholdAutonomy(root,false);root.world.construction.wallHeightClass='tall';
  const parentId='shop-dresser-100',parent={instanceId:parentId,prefabId:'dresser',itemDefinitionId:'dresser.arch',purchasePriceCredits:340,x:8,z:0,yaw:0,location:'home'};
  root.world.furniture.instances.push(parent);
  let tx=null;
  findPlacement:for(const yaw of [0,90,180,270])for(const pose of surfacePlacementCandidates(root.world.furniture,parentId,'top',yaw,{prefabId:d.prefabId,itemDefinitionId:d.sku})){
   const candidate=buyMarketItem(root.world.furniture,root.shop,d.sku,pose,{readySupportInstanceIds:[parentId],ceilingY:3.4});if(candidate.ok){tx=candidate;break findPlacement;}
  }
  assert.ok(tx,'no qualified fixture for '+d.sku);root.world.furniture=tx.world;root.shop=tx.shop;
  const childId=tx.instanceId,context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
  await context.addInitScript(({root,key,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(root));localStorage.setItem(tour,'done');},{root,key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto((process.env.BASE_URL||'http://127.0.0.1:8765/')+'?furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
   await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
   await page.waitForFunction(id=>window.__LifeSimFurnitureVisualQA?.()[id]?.phase==='ready'&&__LifeSimFurnitureVisualQA()[id].modelMeshes>0,childId);
   const receipt=()=>page.evaluate(id=>__LifeSimFurnitureVisualQA()[id],childId),saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
   const first=await receipt();assert.equal(first.sku,d.sku);assert.equal(first.fallbackEnabled,0);
   const actualY=await page.evaluate(async id=>{const {Application}=await import('playcanvas');return Application.getApplication().root.findByName('F2 purchased / '+id).getPosition().y;},childId);
   assert.ok(Math.abs(actualY-(1.097499966621399-d.bottomY))<1e-5,d.sku+' actual elevation');
   await page.evaluate(async id=>{__LifeSimFocusObjectQA(id,30);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));},parentId);
   await page.screenshot({path:`${out}/${d.sku}-contact.png`});
   const action=id=>page.locator(`[data-parcel-action="${id}"]`);
   await page.locator('#home-open').tap();await page.locator('#home-furnish').tap();
   await action('group:owned').tap();await action('select:'+parentId).tap();await action('rotate').tap();
   assert.ok(await action('apply').isEnabled(),d.sku+' '+await page.locator('#parcel-editor').innerText());await action('apply').tap();
   const rotated=await saved(),item=rotated.world.furniture.instances.find(i=>i.instanceId===childId);
   assert.equal(item.yaw,(root.world.furniture.instances.find(i=>i.instanceId===childId).yaw+90)%360);assert.equal(item.itemDefinitionId,d.sku);assert.equal(item.support.parentInstanceId,parentId);
   assert.equal((await receipt()).modelId,first.modelId);
   await action('group:owned').tap();await action('select:'+parentId).tap();await action('store').tap();
   assert.equal((await receipt()).modelMeshes,0);await action('undo').tap();
   await page.waitForFunction(id=>__LifeSimFurnitureVisualQA()[id].modelMeshes>0,childId);assert.equal((await receipt()).modelId,first.modelId);
   const beforeReload=await saved();await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
   await page.waitForFunction(id=>__LifeSimFurnitureVisualQA?.()[id]?.modelMeshes>0,childId);
   const afterReload=await saved();assert.deepEqual(afterReload.world.furniture,beforeReload.world.furniture);assert.equal(afterReload.shop.credits,root.shop.credits);
   await page.locator('#home-open').tap();await page.locator('#home-furnish').tap();await action('group:owned').tap();await action('select:'+parentId).tap();
   page.once('dialog',dialog=>dialog.accept());await action('sell').tap();
   const sold=await saved(),remaining=sold.world.furniture.instances.find(i=>i.instanceId===childId);
   assert.equal(remaining.location,'storage');assert.equal(remaining.support,undefined);assert.equal(remaining.itemDefinitionId,d.sku);assert.equal(remaining.purchasePriceCredits,item.purchasePriceCredits);
   assert.equal(sold.shop.credits,root.shop.credits+238);assert.equal(sold.world.furniture.instances.some(i=>i.instanceId===parentId),false);assert.deepEqual(errors,[]);
   reports.push({sku:d.sku,sha256:d.assetSHA256,actualY,meshes:first.modelMeshes,paid:item.purchasePriceCredits,saleParentOnly:238,errors});
   console.log('PLACEABLE_PASS',d.sku);
  }catch(error){await page.screenshot({path:`${out}/${d.sku}-failure.png`}).catch(()=>{});console.error(JSON.stringify(await page.evaluate(()=>({qa:window.__LifeSimFurnitureVisualQA?.(),saved:JSON.parse(localStorage.getItem('lifesim.room01.v1'))?.world?.furniture}))));console.error(await page.locator('#parcel-editor').innerText().catch(()=>''));throw error;}
  finally{await context.close();}
 }
 writeFileSync(`${out}/placeables-report.json`,JSON.stringify({version:browser.version(),reports},null,2));
 console.log('PLACEABLES_WEBKIT_PASS',reports.length);
}finally{await browser.close();}
