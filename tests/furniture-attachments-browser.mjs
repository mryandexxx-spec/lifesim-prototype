/** Actual parcel UI, accepted mesh, saved attachment, atomic failure, lifecycle. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {quoteOwnedPlacement} from '../src/furniture-owned-preview.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {buyMarketItem,newFurnitureShop} from '../src/furniture-shop.js';
import {surfacePlacementCandidates} from '../src/furniture-support-picking.js';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
const {readStoredPair}=await createNativeStorageReader();
const city=process.env.FURNITURE_CITY_ONLY==='1',bound=SAVE_KEY+'.population-v1';
const out='artifacts/furniture-surfaces';mkdirSync(out,{recursive:true});
const engine=process.env.BROWSER_ENGINE||'webkit',reports=[];
const browser=await ({webkit,chromium}[engine]).launch({headless:true});
try{
 for(const [width,height,nested,supportSku] of (city?[[390,844,true,'dresser.arch'],[320,568,false,'dresser.arch']]:[[390,844,false,'dresser.arch'],[320,568,false,'dresser.arch'],[390,844,true,'dresser.arch'],[390,844,false,'diningtable.farm'],[390,844,false,'diningtable.oval']])){
  if(process.env.SUPPORT_SKU_FILTER&&!supportSku.includes(process.env.SUPPORT_SKU_FILTER))continue;
  let root=newHousehold();root.paused=root.otherSim.paused=true;setHouseholdAutonomy(root,false);
  const dresserId='shop-support-100',dining=supportSku.startsWith('diningtable.'),price=dining?(supportSku.endsWith('farm')?420:470):340;let parentId=dresserId,childId='shop-meshsmall-1',expectedY=dining?(supportSku.endsWith('farm')?.8600000143051147:.8550000190734863):1.097499966621399,parentResale=Math.round(price*.7);
  root.world.furniture.instances.push({instanceId:parentId,prefabId:dining?'diningtable':'dresser',itemDefinitionId:supportSku,purchasePriceCredits:price,x:8,z:0,yaw:0,location:'home'});
  if(nested){
   const pose=surfacePlacementCandidates(root.world.furniture,dresserId,'top',0)[0];
   const table=buyMarketItem(root.world.furniture,root.shop,'legacy.table',pose,{readySupportInstanceIds:[dresserId]});assert.ok(table.ok,table.reason);
   root.world.furniture=table.world;root.shop=table.shop;parentId=table.instanceId;childId='shop-meshsmall-2';expectedY+=.46;parentResale=175;
  }
  const initialCredits=root.shop.credits,caseId=(city?'city-':'v1-')+width+'-'+supportSku+(nested?'-nested':'');
  if(city)root=loadHousehold(JSON.parse(JSON.stringify(root)));
  const source=JSON.stringify(root),values=new Map([[SAVE_KEY,source]]);let envelope=null;
  if(city){const s=openIndependentStorageSession({getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},SAVE_KEY,bound);assert.equal(s.status,'ready',s.reason);assert.ok(s.write().ok);envelope=values.get(bound);}
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
  await context.addInitScript(({source,envelope,key,bound,tour})=>{
   if(!localStorage.getItem(key))localStorage.setItem(key,source);if(envelope!==null&&!localStorage.getItem(bound))localStorage.setItem(bound,envelope);localStorage.setItem(tour,'done');
   const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
    if(window.__failSupportWrite&&(k===key||k===bound))throw new DOMException('Injected quota failure','QuotaExceededError');
    return original.call(this,k,v);
   };
  },{source,envelope,key:SAVE_KEY,bound,tour:UI_TOUR_STORAGE_KEY});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto((process.env.BASE_URL||'http://127.0.0.1:8765/')+'?furniture=qa&garden-start-paused=1'+(city?'&world03=qa':''),{waitUntil:'domcontentloaded'});
   await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
   await page.waitForFunction(id=>window.__LifeSimFurnitureVisualQA?.()[id]?.phase==='ready'&&__LifeSimFurnitureVisualQA()[id].modelMeshes>0,parentId);
   await page.evaluate(async id=>{__LifeSimFocusObjectQA(id,30);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));},parentId);
   const saved=async()=>{
    const pair=await page.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key:SAVE_KEY,bound});
    if(!city){assert.equal(pair[1],null);return JSON.parse(pair[0]);}
    assert.equal(pair[0],source,'immutable City source fence');const decoded=readStoredPair(...pair);assert.equal(decoded.format,'city');return decoded.root;
   };
   const state=async()=>{const r=await saved();return {rows:r.world.furniture.instances,credits:r.shop.credits,format:city?'city':'v1',version:r.version??null,finance:r.financialHistory};};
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
   await page.waitForFunction(id=>__LifeSimFurnitureVisualQA()[id]?.modelMeshes>0,childId);
   await page.waitForFunction(id=>__LifeSimFurnitureVisualQA()[id]?.phase==='ready'&&__LifeSimFurnitureVisualQA()[id].modelMeshes===1,childId);
   const placed=await state(),child=placed.rows.find(i=>i.instanceId===childId);
   assert.equal(child.support.parentInstanceId,parentId);assert.equal(child.purchasePriceCredits,120);assert.equal(placed.credits,initialCredits-120);
   assert.equal(placed.finance.entries.length,before.finance.entries.length+1,'one purchase receipt');
   const modelId=await page.evaluate(id=>__LifeSimFurnitureVisualQA()[id].modelId,childId);
   const childY=await page.evaluate(async id=>{const {Application}=await import('playcanvas');return Application.getApplication().root.findByName('F2 purchased / '+id).getPosition().y;},childId);
   assert.ok(Math.abs(childY-previewY)<1e-6,'preview and committed instance have identical elevation');
   await action('group:owned').tap();await action('select:'+dresserId).tap();await action('rotate').tap();await action('apply').tap();
   const rotated=await state();assert.equal(rotated.rows.find(i=>i.instanceId===parentId).yaw,90);assert.equal(rotated.rows.find(i=>i.instanceId===childId).yaw,90);
   assert.deepEqual(rotated.rows.find(i=>i.instanceId===childId).support,child.support);
   assert.equal(rotated.credits,placed.credits);assert.deepEqual(rotated.finance,placed.finance,'free rotation preserves current receipts');
   // A real floor tap moves the complete composition; a read-only native
   // quote selects a valid point, never a live pose mutation or teleport.
   const native=await saved(),parent=rotated.rows.find(i=>i.instanceId===dresserId);
   const residents=city?Object.values(native.people).map(p=>p.actor.position):[native.position,native.otherSim.position];
   const opts={construction:native.world.construction,outdoors:native.world.outdoors,residents,readySupportInstanceIds:[dresserId,parentId]};
   const movePose=[.5,-.5,1,-1].map(dx=>({x:parent.x+dx,z:parent.z,yaw:parent.yaw})).find(pose=>quoteOwnedPlacement(native.world.furniture,native.shop,'move',dresserId,pose,opts).ok);assert.ok(movePose,'bounded reachable move witness');
   await action('group:owned').tap();await action('select:'+dresserId).tap();await action('move').tap();
   const screen=await page.evaluate(async pose=>{const {Application,Vec3}=await import('playcanvas');const app=Application.getApplication(),cam=app.root.findComponent('camera'),r=app.graphicsDevice.canvas.getBoundingClientRect(),p=cam.worldToScreen(new Vec3(pose.x,0,pose.z));return {x:r.left+p.x,y:r.top+p.y};},movePose);
   await page.touchscreen.tap(screen.x,screen.y);assert.ok(await action('apply').isEnabled(),await page.locator('#parcel-editor').innerText());
   const beforeMove=await state(),history=async()=>[await action('undo').isEnabled(),await action('redo').isEnabled()],beforeHistory=await history();
   await page.evaluate(()=>window.__failSupportWrite=true);await action('apply').tap();await page.waitForFunction(()=>document.querySelector('#parcel-editor').textContent.includes('Не удалось сохранить'));
   assert.deepEqual(await state(),beforeMove,'failed move preserves exact saved composition/finance');assert.deepEqual(await history(),beforeHistory,'failed move cannot advance history');
   await page.evaluate(()=>window.__failSupportWrite=false);await action('apply').tap();
   const moved=await state(),movedRoot=moved.rows.find(i=>i.instanceId===dresserId),dx=movedRoot.x-parent.x,dz=movedRoot.z-parent.z;assert.ok(Math.hypot(dx,dz)>.1);
   for(const id of [parentId,childId]){const a=rotated.rows.find(i=>i.instanceId===id),b=moved.rows.find(i=>i.instanceId===id);assert.ok(Math.abs((b.x-a.x)-dx)<1e-6&&Math.abs((b.z-a.z)-dz)<1e-6);assert.deepEqual(b.support,a.support);}
   assert.equal(moved.credits,placed.credits);assert.deepEqual(moved.finance,placed.finance);
   await action('group:owned').tap();await action('select:'+parentId).tap();await action('store').tap();
   const stored=await state();assert.ok(stored.rows.filter(i=>[parentId,childId].includes(i.instanceId)).every(i=>i.location==='storage'));
   assert.equal(await page.evaluate(id=>__LifeSimFurnitureVisualQA()[id].modelMeshes,childId),0);
   await action('undo').tap();await page.waitForFunction(id=>__LifeSimFurnitureVisualQA()[id]?.modelMeshes===1,childId);
   await action('redo').tap();assert.ok((await state()).rows.filter(i=>[parentId,childId].includes(i.instanceId)).every(i=>i.location==='storage'));
   await action('group:storage').tap();
   await page.locator('.furnish-storage-card').filter({hasText:'№'+parentId}).getByRole('button',{name:'↩ Разместить'}).tap();
   assert.ok(await action('apply').isEnabled(),await page.locator('#parcel-editor').innerText());await action('apply').tap();
   const restored=await state();assert.ok(restored.rows.filter(i=>[parentId,childId].includes(i.instanceId)).every(i=>i.location==='home'));assert.deepEqual(restored.rows.find(i=>i.instanceId===childId).support,child.support);assert.equal(restored.credits,placed.credits);assert.deepEqual(restored.finance,placed.finance);
   // Undo/redo the explicit restore, not an equivalence claim between undo
   // and the native free warehouse-restoration transaction.
   await action('undo').tap();assert.ok((await state()).rows.filter(i=>[parentId,childId].includes(i.instanceId)).every(i=>i.location==='storage'));
   await action('redo').tap();
   await page.waitForFunction(id=>__LifeSimFurnitureVisualQA()[id]?.modelMeshes===1,childId);
   assert.equal((await state()).credits,placed.credits,'history cannot restore a historical wallet for a free edit');
   assert.equal(await page.evaluate(id=>__LifeSimFurnitureVisualQA()[id].modelId,childId),modelId);
   await action('exit').tap();await page.evaluate(async id=>{__LifeSimFocusObjectQA(id,30);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));},parentId);
   await page.screenshot({path:`${out}/${engine}-${caseId}-composition.png`});
   await page.locator('#home-open').tap();await page.locator('#home-furnish').tap();
   await action('group:owned').tap();await action('select:'+parentId).tap();page.once('dialog',d=>d.accept());await action('sell').tap();
   const sold=await state();assert.equal(sold.rows.some(i=>i.instanceId===parentId),false);
   const remaining=sold.rows.find(i=>i.instanceId===childId);assert.equal(remaining.location,'storage');assert.equal(remaining.support,undefined);assert.equal(remaining.purchasePriceCredits,120);assert.equal(sold.credits,initialCredits-120+parentResale);
   assert.equal(sold.finance.entries.length,placed.finance.entries.length+1,'only selected sale creates one receipt');
   await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
   const reloaded=await state();assert.deepEqual(reloaded,sold);assert.equal(reloaded.version,city?null:1);assert.deepEqual(errors,[]);
   reports.push({width,height,nested,supportSku,previewY,childY,modelId,placed,rotated,moved,restored,sold,reloaded,errors});
  }catch(error){await page.screenshot({path:`${out}/${engine}-${caseId}-failure.png`}).catch(()=>{});console.error(await page.evaluate(()=>({qa:window.__LifeSimFurnitureVisualQA?.(),saved:JSON.parse(localStorage.getItem('lifesim.room01.v1'))?.world?.furniture})));console.error(await page.locator('#parcel-editor').innerText().catch(()=>''));throw error;}
  finally{await context.close();}
 }
 writeFileSync(`${out}/${engine}-${city?'city':'v1'}-attachments-report.json`,JSON.stringify({engine,city,version:browser.version(),reports},null,2));
 console.log('FURNITURE_ATTACHMENTS_BROWSER_PASS',engine,city?'city':'v1',reports.map(r=>r.width).join(','));
}finally{await browser.close();}
