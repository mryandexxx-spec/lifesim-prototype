/** S2: actual accepted mesh and native table lifecycle. No simulation hooks. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
import {newHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {applySocialEvent,observePairViews} from '../src/social-graph.js';
import {startBranchSocial,arriveSocial} from '../src/relationships.js';
const out='artifacts/furniture-surfaces';mkdirSync(out,{recursive:true});
const engine=process.env.BROWSER_ENGINE||'webkit';
assert.ok(['webkit','chromium'].includes(engine));
const browser=await ({webkit,chromium}[engine]).launch({headless:true,
 ...(engine==='chromium'?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}:{} )});
const reports=[];
try{
 for(const [width,height,purchased] of [[390,844,false],[320,568,true]]){
  const root=newHousehold();root.minutes=root.otherSim.minutes=8000;
  setHouseholdAutonomy(root,false);
  for(const id of ['alex','mira']){
   Object.assign(root.relationship.views[id],{friendship:90,trust:92,tension:0});
   const actor=id==='alex'?root:root.otherSim;
   Object.assign(actor.needs,{energy:92,hunger:90,hygiene:90,fun:60,social:60});actor.mind.mood.value=90;
  }
  observePairViews(root.socialGraph,'alex','mira',root.relationship.views);
  for(const [actorId,targetId,type,at] of [
   ['alex','mira','romance.flirt',900],['mira','alex','romance.flirt',2400],
   ['alex','mira','romance.flirt',3900],['alex','mira','romance.confess',4200],['alex','mira','romance.date',4500]
  ])assert.ok(applySocialEvent(root.socialGraph,{actorId,targetId,type,at}));
  assert.ok(startBranchSocial(root,'alex',{x:1.1,z:.52},'romance.evening'));
  assert.ok(arriveSocial(root));root.socialAction.elapsed=10;
  root.paused=root.otherSim.paused=true;
  // Both positions remain walkable before and after the table's quarter-turn.
  root.position={x:7.4,z:1.3};root.otherSim.position={x:8.6,z:1.3};
  const table=root.world.furniture.instances.find(x=>x.prefabId==='table');
  Object.assign(table,{x:8,z:0});
  if(purchased)Object.assign(table,{instanceId:'shop-table-991',itemDefinitionId:'legacy.table',purchasePriceCredits:250,yaw:180});
  const id=table.instanceId,context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  await context.addInitScript(({root,key,tour})=>{
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(root));localStorage.setItem(tour,'done');
  },{root,key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY});
  const page=await context.newPage(),errors=[],responses=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(new URL(r.url()).pathname.endsWith('/legacy.table.s2-75f55ddc.glb'))responses.push(r.status());});
  await page.goto((process.env.BASE_URL||'http://127.0.0.1:8765/')+'?furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
  await page.waitForFunction(id=>{const s=window.__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='legacy.table'&&s.modelMeshes===1&&!s.fallbackEnabled;},id,{timeout:30000});
  const receipt=()=>page.evaluate(id=>__LifeSimFurnitureVisualQA()[id],id);
  const before=await receipt();assert.ok(responses.includes(200));
  assert.ok(before.overlays.some(o=>o.name==='R5b romantic tableware'&&o.visible),'native consented tableware rendered');
  await page.evaluate(id=>__LifeSimFocusObjectQA(id,30),id);
  await page.screenshot({path:`${out}/${engine}-${width}-active.png`});
  await page.locator('#home-open').tap();
  await page.locator('#home-furnish').tap();
  await page.locator('[data-parcel-action="group:owned"]').tap();
  await page.locator(`[data-parcel-action="select:${id}"]`).tap();
  const editor=await receipt();assert.equal(editor.modelId,before.modelId);
  assert.ok(editor.overlays.every(o=>!o.visible),'existing furnishing mode hides transient tableware');
  await page.locator('[data-parcel-action="rotate"]').tap();
  assert.ok(await page.locator('[data-parcel-action="apply"]').isEnabled(),await page.locator('#parcel-editor').innerText());
  await page.locator('[data-parcel-action="apply"]').tap();
  await page.waitForFunction(({key,id,yaw})=>JSON.parse(localStorage.getItem(key)).world.furniture.instances.find(i=>i.instanceId===id).yaw===yaw,{key:SAVE_KEY,id,yaw:(table.yaw+90)%360});
  assert.equal((await receipt()).modelId,before.modelId);
  await page.locator('[data-parcel-action="group:owned"]').tap();
  await page.locator(`[data-parcel-action="select:${id}"]`).tap();
  await page.locator('[data-parcel-action="store"]').tap();
  await page.waitForFunction(({key,id})=>JSON.parse(localStorage.getItem(key)).world.furniture.instances.find(i=>i.instanceId===id).location==='storage',{key:SAVE_KEY,id});
  assert.equal((await receipt()).modelMeshes,0);
  await page.locator('[data-parcel-action="undo"]').tap();
  await page.waitForFunction(id=>__LifeSimFurnitureVisualQA()[id].modelMeshes===1,id);
  assert.equal((await receipt()).modelId,before.modelId,'native undo restores same representation');
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
  const expected=saved.world.furniture.instances.find(i=>i.instanceId===id);
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
  await page.waitForFunction(id=>__LifeSimFurnitureVisualQA?.()[id]?.modelMeshes===1,id);
  const restored=await receipt();assert.equal(restored.sku,'legacy.table');assert.equal(restored.fallbackEnabled,0);
  const actual=await page.evaluate(({key,id})=>JSON.parse(localStorage.getItem(key)).world.furniture.instances.find(i=>i.instanceId===id),{key:SAVE_KEY,id});
  assert.deepEqual(actual,expected);assert.equal(saved.version,1);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:`${out}/${engine}-${width}-reloaded.png`});
  reports.push({width,height,purchased,instanceId:id,network:responses,before,restored,pose:actual,errors});
  await context.close();
 }
 writeFileSync(`${out}/${engine}-report.json`,JSON.stringify({engine,version:browser.version(),reports},null,2));
 console.log('FURNITURE_SURFACES_BROWSER_PASS',engine,reports.map(r=>r.width).join(','));
}finally{await browser.close();}
