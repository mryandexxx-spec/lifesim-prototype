// Run against a local Pages assembly with the real PlayCanvas module.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {newHousehold,chooseResidentAction,tickHousehold,setHouseholdAutonomy} from '../src/household.js';
import {observePairViews,applySocialEvent,getPair} from '../src/social-graph.js';
import {startBranchSocial} from '../src/relationships.js';
import {ACTIONS,arrive,SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {gardenApproach} from '../src/gardening.js';
import {poolCellIndex} from '../src/pool-topology.js';
import {beginPoolSwim,arrivePoolApproach} from '../src/pool-swim-runtime.js';

import {chooseDiningSeat,diningChairPullLimit} from '../src/dining.js';
import {finishKitchenRecipe,kitchenSummary} from '../src/kitchen.js';
import {findMarketPlacement,buyMarketItem,storeMarketItem} from '../src/furniture-shop.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {findPath} from '../src/navigation.js';
import {enqueueAction} from '../src/action-queue.js';
import {arriveReadingJourney,chooseReadingSeat} from '../src/reading-journey.js';
import {chooseTvSofa} from '../src/tv-seating.js';
import {planRomanticEveningSofa,validRomanticEveningSofa,romanticSofaSeat} from '../src/romantic-sofa-stage.js';
import {chooseMusicListeningSpot} from '../src/music-listening.js';
import {MUSIC_DANCE_ACTIVITY_ID,MUSIC_CONTENT_IDS,READING_ACTIVITY_ID,
  READING_CONTENT_ID} from '../src/hobby-reading.js';

function buy(root,sku){
  const options={residents:[root.position,root.otherSim.position]};
  const placement=findMarketPlacement(root.world.furniture,root.shop,sku,options);
  assert.ok(placement,sku);
  const result=buyMarketItem(root.world.furniture,root.shop,sku,placement,options);
  assert.ok(result.ok,result.reason);
  root.world.furniture=result.world;
  root.shop=result.shop;
  return result.instanceId;
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
let sceneNumber=0;
async function scene(root,check,{startPaused=false}={}){
  const number=++sceneNumber;
  const label=JSON.stringify({number,alex:root.action?.id,mira:root.otherSim.action?.id,queued:root.actionQueues.byResident,social:root.socialAction?.branchAction?.id,items:root.world.furniture.instances.filter(i=>i.instanceId.startsWith('shop-')).map(i=>i.itemDefinitionId)});
  console.log('FIXTURE_SCENE_START',label);
  mkdirSync('artifacts/ci-boot',{recursive:true});
  const sceneErrors=[];
  let page;
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try{
    await ctx.addInitScript(({root,key,tour})=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(root));localStorage.setItem(tour,'done');
    },{root,key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY});
    page=await ctx.newPage();
    page.on('pageerror',e=>{
      const detail={scene:number,url:page.url(),message:e.message,stack:e.stack||null};
      errors.push(detail);sceneErrors.push(detail);
      console.error('FIXTURE_PAGE_ERROR',JSON.stringify(detail));
    });
    page.on('crash',()=>{const detail={scene:number,message:'page crashed'};errors.push(detail);sceneErrors.push(detail);console.error('FIXTURE_PAGE_ERROR',JSON.stringify(detail));});
    await page.goto('http://127.0.0.1:8765/?furniture=qa'+(startPaused?'&garden-start-paused=1':''),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__LifeSimMeshyFurnitureStats?.().attached>=8);
    await page.evaluate(async()=>{window.sceneRoot=(await import('playcanvas')).Application.getApplication().root;});
    await check(page);
    if(sceneErrors.length)await page.screenshot({path:'artifacts/ci-boot/fixture-error-'+number+'.png',timeout:5000}).catch(e=>console.warn('error capture failed',e.message));
    console.log('FIXTURE_SCENE_END',number,'errors',sceneErrors.length);
  }catch(e){
    if(page&&!page.isClosed())await page.screenshot({path:'artifacts/ci-boot/fixture-error-'+number+'.png',timeout:5000}).catch(()=>{});
    throw e;
  }finally{await ctx.close();}
}
function home(){
  const r=newHousehold();
  for(const actor of [r,r.otherSim])actor.autonomy.enabled=false;
  return r;
}
const recoveryOnly=process.argv.includes('--chair-recovery');
let recoveryCount=0;
const readSave=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
const savedAction=(root,id)=>id==='alex'?root.action:root.otherSim.action;
const savedFurniture=(root,id)=>root.world.furniture.instances.find(i=>i.instanceId===id);
async function reloadHeldChair(page,actorId,id,before){
  const old=savedAction(before,actorId);
  assert.ok(before.paused&&old?.phase==='using','expected real persisted paused active action');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
  await page.waitForFunction(()=>window.__LifeSimMeshyFurnitureStats?.().attached>=8);
  await page.evaluate(async()=>{window.sceneRoot=(await import('playcanvas')).Application.getApplication().root;});
  await page.waitForFunction(id=>{const s=__LifeSimFurnitureVisualQA()[id];return s?.phase==='ready'&&s.sku==='chair.cross'&&s.modelMeshes===1&&!s.fallbackEnabled;},id);
  const after=await readSave(page),action=savedAction(after,actorId);
  assert.ok(after.paused,'reloaded paused state');
  assert.equal(after.minutes,before.minutes);
  for(const key of ['id','phase','elapsed','targetInstanceId','diningStage','diningSeatInstanceId','portionTaken'])assert.deepEqual(action?.[key],old[key],'restored '+key);
  assert.deepEqual(savedFurniture(after,id),savedFurniture(before,id));
  assert.deepEqual(after.kitchen,before.kitchen,'reload must not alter kitchen or consume another portion');
  await page.locator('#pick-'+actorId).tap();
  return after;
}
try{
  if(!recoveryOnly){
  const room=home();
  for(const [actor,id,elapsed] of [['alex','fridge',5],['mira','shower',2]]){
    assert.ok(chooseResidentAction(room,id,false,actor));
    const a=actor==='alex'?room:room.otherSim;
    arrive(a);a.action.elapsed=elapsed;
  }
  await scene(room,async page=>{
    await page.waitForFunction(()=>{
      const hinge=sceneRoot.findByName('upper-door joint'),panel=sceneRoot.findByName('sliding-panel joint');
      return hinge?.enabled&&Math.abs(hinge.getLocalEulerAngles().y)>1&&panel?.getLocalPosition().x<-.01&&
        sceneRoot.findByName('Meshy furniture fixture.shower').enabled;
    });
  });

  const bathroom=home();
  const stereo=buy(bathroom,'music.starter');
  const spot=chooseMusicListeningSpot(bathroom.world,bathroom.otherSim.position,stereo);
  assert.ok(spot);
  assert.ok(chooseResidentAction(bathroom,'music',false,'mira',stereo,
    MUSIC_DANCE_ACTIVITY_ID,MUSIC_CONTENT_IDS[1],spot));
  bathroom.otherSim.position={...spot.point};
  arrive(bathroom.otherSim);
  assert.ok(chooseResidentAction(bathroom,'toilet',false,'alex'));
  arrive(bathroom);
  bathroom.action.elapsed=ACTIONS.toilet.duration*.48;
  await scene(bathroom,async page=>{
    const flush=async()=>{
      await page.waitForFunction(()=>{
        const fixture=sceneRoot.findByName('Meshy furniture fixture.toilet');
        return fixture?.enabled&&fixture.findByName('flush-lever joint')?.getLocalPosition().y<-.01;
      });
      await page.waitForFunction(()=>sceneRoot.findByName('flush-lever joint').getLocalPosition().y===0);
    };
    const dance=async()=>{
      await page.evaluate(id=>{window.danceStation=id;},stereo);
      await page.waitForFunction(()=>sceneRoot.findByName('Meshy Mira visual')?.enabled);
      const before=await page.evaluate(()=>sceneRoot.findByName('Meshy Mira visual')
        .children[0].getLocalPosition().x);
      await page.waitForFunction(x=>{
        const skin=sceneRoot.findByName('Meshy Mira visual');
        const station=sceneRoot.findByName('F2 purchased / '+window.danceStation);
        return station?.findByName('Meshy furniture music.starter')?.enabled&&skin.enabled&&Math.abs(skin.children[0].getLocalPosition().x-x)>.015;
      },before);
    };
    await Promise.all([flush(),dance()]);
  });

  const reading=home();
  const shelf=buy(reading,'bookcase.starter');
  assert.ok(chooseResidentAction(reading,'hobby',false,'alex',shelf,
    READING_ACTIVITY_ID,READING_CONTENT_ID));
  for(const [action,id] of [['hobby',shelf],['sofa',reading.action.readingSeatInstanceId]]){
    reading.position={...furnitureActionApproach(reading.world,action,id)};
    assert.ok(arriveReadingJourney(reading.action));
    tickHousehold(reading,action==='hobby'?2.4:6);
  }
  tickHousehold(reading,2.4);
  assert.equal(reading.action.readingStage,'reading');
  await scene(reading,async page=>{
    await page.waitForFunction(()=>{
      const skin=sceneRoot.findByName('Meshy Alex visual');
      const book=skin?.findByName('Meshy Alex reading book');
      const leaf=book?.findByName('turning leaf');
      return skin?.enabled&&book?.enabled&&leaf?.enabled&&leaf.getLocalPosition().y>.025;
    });
    await page.waitForFunction(()=>!sceneRoot.findByName('Meshy Alex reading book')
      .findByName('turning leaf').enabled);
  });
  }
  // B1.1: real legacy actors execute their native queue in the actual game
  // loop. No forced arrival, camera override or manual animation dispatch.
  for(const [actorId,sku,actionId,meshCount] of [['alex','sofa.classic','sofa',4],['mira','sofa.classic','sofa',4],['alex','chair.cross','seat',1],['mira','chair.cross','seat',1]]){
    if(recoveryOnly&&(actorId!=='alex'||sku!=='chair.cross'))continue;
    const root=home();
    const opts={residents:[root.position,root.otherSim.position],
      construction:root.world.construction,outdoors:root.world.outdoors};
    const preferred=findMarketPlacement(root.world.furniture,root.shop,sku,opts);
    const positions=[[0,-2.1],[11,2],...(preferred?[[preferred.x,preferred.z]]:[]),
      [-2,0],[0,2.1],[2.5,-2.5],[8.4,-2.3],[10.5,0],[10.5,-2.3],
      [12.2,-2.3],[6.4,0],[8.4,0],[12.2,0],[6.4,2.3],[8.4,2.3],
      [10.5,2.3],[12.2,2.3],[-.7,-2],[3.2,2.95],[3.4,-1.4],[2.8,-1.5],[0,1.5],[2.5,3.5]];
    let chosen=null;
    outer:for(const [x,z] of positions)for(const yaw of [180,90,270]){
      const p=buyMarketItem(root.world.furniture,root.shop,sku,{x,z,yaw},opts);
      if(!p.ok)continue;
      const world={...root.world,furniture:p.world};
      const goal=furnitureActionApproach(world,actionId,p.instanceId);
      if(!goal||!opts.residents.every(pos=>findPath(pos,goal,world)))continue;
      const start=actorId==='alex'?root.position:root.otherSim.position;
      if(Math.hypot(start.x-goal.x,start.z-goal.z)<.5)continue;
      chosen=p;break outer;
    }
    assert.ok(chosen,actorId+' native rotated A2 purchase and full-world routes');
    root.world.furniture=chosen.world;root.shop=chosen.shop;
    const id=chosen.instanceId;
    assert.ok(enqueueAction(root.actionQueues,actorId,{type:'object',actionId,targetInstanceId:id}));
    await scene(root,async page=>{
      await page.waitForFunction(({id,sku,meshCount})=>{
        const s=window.__LifeSimFurnitureVisualQA?.()[id];
        return s?.phase==='ready'&&s.sku===sku&&s.modelMeshes===meshCount&&!s.fallbackEnabled;
      },{id,sku,meshCount});
      const install=()=>page.evaluate(({id,actorId,actionId,meshCount})=>{
        const initial=__LifeSimFurnitureVisualQA()[id];
        const start=__LifeSimGardenSessionQA().actors[actorId].position;
        const trace=window.__legacyA2Trace={walk:false,enter:false,held:false,exit:false,done:false,violations:[],distance:0};
        function sample(){
          const a=__LifeSimGardenSessionQA().actors[actorId];
          const s=__LifeSimFurnitureVisualQA()[id];
          const progress=__LifeSimOutdoorSeatQA(actorId).progress;
          if(!s||s.modelId!==initial.modelId||s.modelMeshes!==meshCount||s.fallbackEnabled){
            if(trace.violations.length<8)trace.violations.push({model:s});
          }
          if(a.action?.id===actionId&&a.action.targetInstanceId===id){
            if(a.action.phase==='walking'){
              trace.walk=true;
              trace.distance=Math.max(trace.distance,Math.hypot(a.position.x-start.x,a.position.z-start.z));
            }
            if(a.action.phase==='using'){
              if(progress>0&&progress<.999)trace.enter=true;
              if(progress>=.999)trace.held=true;
            }
          }
          if(trace.held&&!a.action&&progress>0&&progress<.999)trace.exit=true;
          if(trace.held&&!a.action&&progress===0)trace.done=true;
          if(!trace.done)requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      },{id,actorId,actionId,meshCount});
      await install();
      await page.locator('#pause-btn').tap();
      await page.waitForFunction(()=>window.__legacyA2Trace?.held,{},{timeout:90000});
      if(recoveryOnly){
        await page.locator('#pause-btn').tap();
        await page.waitForFunction(({key,actorId,id})=>{const s=JSON.parse(localStorage.getItem(key)),a=actorId==='alex'?s.action:s.otherSim.action;return s.paused&&a?.id==='seat'&&a.phase==='using'&&a.targetInstanceId===id;},{key:SAVE_KEY,actorId,id});
        const entered=await page.evaluate(()=>window.__legacyA2Trace);
        assert.ok(entered.walk&&entered.distance>.15&&entered.enter&&entered.held,JSON.stringify(entered));
        assert.deepEqual(entered.violations,[]);
        const before=await readSave(page);
        await reloadHeldChair(page,actorId,id,before);
        await install();
        await page.locator('#pause-btn').tap();
        await page.waitForFunction(()=>window.__legacyA2Trace?.held,{},{timeout:90000});
        await page.screenshot({path:'artifacts/ci-boot/chair-recovery-alex-held.png'});
        await page.locator('#plan-peek').tap();
        page.once('dialog',d=>d.accept());
        await page.getByRole('button',{name:/Прервать текущее действие/}).tap();
        await page.waitForFunction(({key,actorId})=>{const s=JSON.parse(localStorage.getItem(key));return !(actorId==='alex'?s.action:s.otherSim.action);},{key:SAVE_KEY,actorId});
        if(await page.locator('#queue-panel').isVisible())await page.locator('#queue-close').tap();
        await page.waitForFunction(()=>window.__legacyA2Trace?.done,{},{timeout:30000});
        await page.locator('#pause-btn').tap();
        await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).paused,SAVE_KEY);
        const after=await readSave(page),trace=await page.evaluate(()=>window.__legacyA2Trace);
        assert.ok(trace.held&&trace.exit&&trace.done,JSON.stringify(trace));
        assert.deepEqual(trace.violations,[]);
        assert.equal(savedAction(after,actorId),null);
        assert.deepEqual(savedFurniture(after,id),savedFurniture(before,id));
        assert.deepEqual(after.kitchen,before.kitchen);
        await page.screenshot({path:'artifacts/ci-boot/chair-recovery-alex-cancelled.png'});
        recoveryCount++;
        console.log('LEGACY_CHAIR_ACTIVE_RECOVERY',JSON.stringify({actorId,mode:'cancel',activeReload:true,contactRestored:true,actionCleared:true,sameFurniture:true,trace}));
        return;
      }
      await page.locator('#speed-btn').tap();
      await page.waitForFunction(()=>window.__legacyA2Trace?.done,{},{timeout:120000});
      const trace=await page.evaluate(()=>window.__legacyA2Trace);
      console.log(sku==='sofa.classic'?'LEGACY_A2_NATIVE':'LEGACY_B1_CHAIR_NATIVE',actorId,JSON.stringify(trace));
      assert.ok(trace.walk&&trace.distance>.15&&trace.enter&&trace.held&&trace.exit&&trace.done,JSON.stringify(trace));
      assert.deepEqual(trace.violations,[]);
    },{startPaused:true});
  }

  // B1.2: real market purchase, food collection, side approach, eating
  // and reversible cosmetic chair displacement on legacy rigs.
  for(const actorId of ['alex','mira']){
    if(recoveryOnly&&actorId!=='mira')continue;
    const root=home(),opts={residents:[root.position,root.otherSim.position],construction:root.world.construction,outdoors:root.world.outdoors};
    assert.ok(finishKitchenRecipe(root.kitchen,'cook.soup',root.minutes));
    let selected;
    outerDining:for(const [x,z] of [[8,0],[6.8,-1.5],[10.5,0],[11,1],[9,0]]){
      const t=buyMarketItem(root.world.furniture,root.shop,'diningtable.farm',{x,z,yaw:0},opts);if(!t.ok)continue;
      for(const d of [1.25,1.5,1.75,2,2.25])for(const [dx,dz,yaw] of [[0,d,0],[0,-d,180],[d,0,90],[-d,0,270]]){
        const p=buyMarketItem(t.world,t.shop,'chair.cross',{x:x+dx,z:z+dz,yaw},opts);if(!p.ok)continue;
        const world={...root.world,furniture:p.world},start=actorId==='alex'?root.position:root.otherSim.position;
        const plan=chooseDiningSeat(world,start,t.instanceId);
        const limit=diningChairPullLimit(world,t.instanceId,p.instanceId);
        if(plan?.instanceId!==p.instanceId||limit<.10)continue;
        selected={p,table:t.instanceId,limit};break outerDining;
      }
    }
    assert.ok(selected,actorId+' native purchased dining fixture with nonzero pull clearance');
    const {p,table,limit}=selected,id=p.instanceId;
    root.world.furniture=p.world;root.shop=p.shop;
    const item=root.world.furniture.instances.find(i=>i.instanceId===id);
    assert.ok(enqueueAction(root.actionQueues,actorId,{type:'object',actionId:'dining',targetInstanceId:table,recipeId:'cook.soup'}));
    await scene(root,async page=>{
      const ready=()=>page.waitForFunction(id=>{const s=__LifeSimFurnitureVisualQA()[id];return s?.phase==='ready'&&s.sku==='chair.cross'&&s.modelMeshes===1&&!s.fallbackEnabled;},id);
      await ready();
      const install=()=>page.evaluate(({actorId,id,table,item})=>{
        const first=__LifeSimFurnitureVisualQA()[id];
        const trace=window.__chairDiningTrace={stages:[],held:false,done:false,peak:0,heldShift:null,violations:[]};
        function sample(){
          const a=__LifeSimGardenSessionQA().actors[actorId].action,s=__LifeSimFurnitureVisualQA()[id];
          const n=sceneRoot.findByName('F2 purchased / '+id),pos=n?.getPosition(),progress=__LifeSimOutdoorSeatQA(actorId).progress;
          const shift=pos?Math.hypot(pos.x-item.x,pos.z-item.z):Infinity;
          if(!s||s.modelId!==first.modelId||s.modelMeshes!==1||s.fallbackEnabled||!Number.isFinite(shift)){
            if(trace.violations.length<8)trace.violations.push({model:s,shift});
          }
          if(a?.id==='dining'){
            if(a.targetInstanceId!==table||a.diningSeatInstanceId!==id){if(trace.violations.length<8)trace.violations.push({wrongSeat:a.diningSeatInstanceId});}
            if(a.diningStage&&!trace.stages.includes(a.diningStage))trace.stages.push(a.diningStage);
            trace.peak=Math.max(trace.peak,shift);
            if(a.diningStage==='eating'&&progress>=.999&&sceneRoot.findByName('F4F plate '+actorId)?.enabled){trace.held=true;trace.heldShift=shift;}
          }
          if(trace.held&&!a&&progress===0&&shift<.001)trace.done=true;
          if(!trace.done)requestAnimationFrame(sample);
        }requestAnimationFrame(sample);
      },{actorId,id,table,item});
      await install();
      const picker=page.locator('#pick-'+actorId);await picker.tap();await picker.tap();
      await page.locator('#pause-btn').tap();
      await page.waitForFunction(()=>window.__chairDiningTrace?.held,{}, {timeout:120000});
      await page.locator('#pause-btn').tap();
      await picker.tap();await picker.tap();await page.waitForTimeout(1450);
      await page.screenshot({path:'artifacts/ci-boot/chair-dining-'+actorId+'.png'});
      const trace=await page.evaluate(()=>window.__chairDiningTrace);
      assert.deepEqual(trace.violations,[]);
      for(const stage of ['toFridge','taking','toSeat','eating'])assert.ok(trace.stages.includes(stage),JSON.stringify(trace));
      assert.ok(trace.peak>limit*.75&&trace.peak<=limit+.005&&trace.heldShift<limit*.4&&trace.heldShift>0,JSON.stringify({trace,limit}));
      const persisted=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
      const saved=await persisted(),actor=saved[actorId==='alex'?'action':'otherSim'];
      const meal=actorId==='alex'?actor:actor.action;
      assert.equal(meal.diningStage,'eating');assert.equal(meal.diningSeatInstanceId,id);
      assert.deepEqual(saved.world.furniture.instances.find(i=>i.instanceId===id),item);
      if(recoveryOnly){
        await reloadHeldChair(page,actorId,id,saved);
        await install();
        await page.locator('#pause-btn').tap();
        await page.waitForFunction(()=>window.__chairDiningTrace?.held,{},{timeout:90000});
        await page.locator('#pause-btn').tap();
        await page.screenshot({path:'artifacts/ci-boot/chair-recovery-mira-held.png'});
        const restored=await readSave(page);
        assert.equal(savedAction(restored,actorId)?.diningSeatInstanceId,id);
        assert.deepEqual(restored.kitchen,saved.kitchen);
        assert.deepEqual(savedFurniture(restored,id),item);
      }
      await page.locator('#speed-btn').tap();await page.locator('#pause-btn').tap();
      await page.waitForFunction(()=>window.__chairDiningTrace?.done,{}, {timeout:120000});
      const final=await page.evaluate(()=>window.__chairDiningTrace);
      assert.deepEqual(final.violations,[]);assert.ok(final.done);
      await page.waitForFunction(({key,actorId})=>{const s=JSON.parse(localStorage.getItem(key));return !(actorId==='alex'?s.action:s.otherSim.action);},{key:SAVE_KEY,actorId});
      const end=await persisted();assert.deepEqual(end.world.furniture.instances.find(i=>i.instanceId===id),item);
      assert.equal(kitchenSummary(end.kitchen).prepared,kitchenSummary(root.kitchen).prepared-1);
      assert.equal(end.kitchen.dirtyDishes,root.kitchen.dirtyDishes+1);
      console.log('LEGACY_B1_DINING',actorId,JSON.stringify({trace:final,limit,unchangedSave:true}));
      if(recoveryOnly){
        assert.deepEqual(end.kitchen.prepared,saved.kitchen.prepared,'duplicate meal after active reload');
        await page.screenshot({path:'artifacts/ci-boot/chair-recovery-mira-completed.png'});
        recoveryCount++;
        console.log('LEGACY_CHAIR_ACTIVE_RECOVERY',JSON.stringify({actorId,mode:'complete-dining',activeReload:true,contactRestored:true,actionCleared:true,sameFurniture:true,noDuplicateMeal:true,trace:final}));
      }
    },{startPaused:true});
  }
  if(!recoveryOnly){
  // Only actual purchased A2 may be selected by the native TV/reading/pair
  // planners. Storing the starter is a normal transaction, not a forged seat.
  function leisureA2(root,mode,source){
    const sku='sofa.classic',starter=root.world.furniture.instances.find(i=>i.instanceId==='home-sofa-1');
    const opts={residents:[root.position,root.otherSim.position],construction:root.world.construction,outdoors:root.world.outdoors};
    const stored=storeMarketItem(root.world.furniture,root.shop,starter.instanceId,opts);
    assert.ok(stored.ok,stored.reason);root.world.furniture=stored.world;root.shop=stored.shop;
    const preferred=findMarketPlacement(root.world.furniture,root.shop,sku,opts);
    const positions=[[starter.x,starter.z],...(preferred?[[preferred.x,preferred.z]]:[]),
      [0,-2.1],[-2,0],[0,2.1],[2.5,-2.5],[-.7,-2],[3.2,2.95],[3.4,-1.4],[2.8,-1.5],[0,1.5],[2.5,3.5],
      [11,2],[8.4,-2.3],[10.5,0],[10.5,-2.3],[12.2,-2.3],[6.4,0],[8.4,0],[12.2,0],[6.4,2.3],[8.4,2.3],[10.5,2.3],[12.2,2.3]];
    for(const [x,z] of positions)for(const yaw of [...new Set([starter.yaw,0,90,180,270])]){
      const p=buyMarketItem(root.world.furniture,root.shop,sku,{x,z,yaw},opts);
      if(!p.ok)continue;
      const candidate={...root,world:{...root.world,furniture:p.world},shop:p.shop};
      const id=p.instanceId,goal=furnitureActionApproach(candidate.world,'sofa',id);
      if(!goal||!opts.residents.every(pos=>findPath(pos,goal,candidate.world)))continue;
      if(mode==='tv'&&chooseTvSofa(candidate,'alex',source)?.sofaId!==id)continue;
      if(mode==='reading'){
        const shelf=furnitureActionApproach(candidate.world,'hobby',source);
        if(!shelf||!findPath(root.position,shelf,candidate.world)||chooseReadingSeat(candidate,'alex',source)?.instanceId!==id)continue;
      }
      if(mode==='pair'){
        const plan=planRomanticEveningSofa(candidate.world,root.position,root.otherSim.position,findPath);
        if(plan?.stage.instanceId!==id||!validRomanticEveningSofa(candidate.world,plan.stage))continue;
        const a=romanticSofaSeat(candidate.world,id,plan.stage.actorSlot),b=romanticSofaSeat(candidate.world,id,plan.stage.partnerSlot);
        assert.ok(a&&b&&Math.hypot(a.x-b.x,a.z-b.z)>=1.2);
        console.log('LEGACY_A2_PAIR_PLAN',JSON.stringify({id,pose:{x,z,yaw},stage:plan.stage,seatDistance:Math.hypot(a.x-b.x,a.z-b.z)}));
      }
      root.world.furniture=p.world;root.shop=p.shop;return id;
    }
    assert.fail('No market-admitted full-world A2 '+mode+' fixture');
  }
  // Reuse the qualified romance-r5c relationship fixture. Start only the
  // canonical walking session; the game loop must bring both residents to
  // their places and evaluate consent itself. No authored 'using' state.
  const couple=home();
  couple.minutes=8000;couple.otherSim.minutes=8000;
  setHouseholdAutonomy(couple,false);
  for(const id of ['alex','mira']){
    Object.assign(couple.relationship.views[id],{friendship:91,trust:92,tension:0});
    const resident=id==='alex'?couple:couple.otherSim;
    Object.assign(resident.needs,{hunger:92,energy:90,hygiene:90,fun:50,social:50,bladder:95});
    resident.mind.mood.value=86;
  }
  assert.ok(observePairViews(couple.socialGraph,'alex','mira',couple.relationship.views));
  for(const [actorId,targetId,type,at] of [
    ['alex','mira','romance.flirt',900],['mira','alex','romance.flirt',2400],
    ['alex','mira','romance.flirt',3900],['alex','mira','romance.confess',4200],
    ['alex','mira','romance.date',4500],['alex','mira','romance.tender',5000],
    ['mira','alex','romance.tender',5400]
  ])assert.ok(applySocialEvent(couple.socialGraph,{actorId,targetId,type,at}),type);
  const pairId=leisureA2(couple,'pair',null);
  const plan=planRomanticEveningSofa(couple.world,couple.position,couple.otherSim.position,findPath);
  assert.equal(plan?.stage.instanceId,pairId);
  assert.ok(startBranchSocial(couple,'alex',plan.stage.actor,'romance.evening'));
  couple.socialAction.eveningSofa=plan.stage;
  assert.equal(couple.socialAction.phase,'walking');
  await scene(couple,async page=>{
    const ready=async()=>page.waitForFunction(id=>{
      const s=window.__LifeSimFurnitureVisualQA?.()[id];
      return s?.phase==='ready'&&s.sku==='sofa.classic'&&s.modelMeshes===4&&!s.fallbackEnabled;
    },pairId);
    const install=async()=>page.evaluate(({id,stage})=>{
      const original=__LifeSimFurnitureVisualQA()[id].modelId;
      const trace=window.__pairA2={arrivals:false,held:false,stood:false,violations:[]};
      function sample(){
        const actors=__LifeSimGardenSessionQA().actors;
        const s=__LifeSimFurnitureVisualQA()[id];
        const a=__LifeSimOutdoorSeatQA('alex').progress,b=__LifeSimOutdoorSeatQA('mira').progress;
        if(!s||s.modelId!==original||s.modelMeshes!==4||s.fallbackEnabled){
          if(trace.violations.length<8)trace.violations.push({model:s});
        }
        const arrived=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)<.10;
        if(arrived(actors.alex.position,stage.actor)&&arrived(actors.mira.position,stage.partner))trace.arrivals=true;
        if(trace.arrivals&&a>=.999&&b>=.999)trace.held=true;
        if(trace.held&&a===0&&b===0)trace.stood=true;
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    },{id:pairId,stage:plan.stage});
    const persisted=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
    const held=async()=>page.waitForFunction(()=>window.__pairA2?.held,{}, {timeout:90000});
    await ready();await install();
    await page.locator('#pause-btn').tap();
    await held();
    await page.locator('#pause-btn').tap();
    await page.waitForFunction(key=>{
      const s=JSON.parse(localStorage.getItem(key));
      return s.paused&&s.socialAction?.phase==='using'&&s.socialAction.branchAction?.eveningConsent===true;
    },SAVE_KEY,{timeout:15000});
    const before=await persisted();
    assert.deepEqual(before.socialAction.eveningSofa,plan.stage);
    assert.deepEqual((await page.evaluate(()=>window.__pairA2)).violations,[]);
    const time=before.socialAction.elapsed;
    await page.waitForTimeout(500);
    assert.equal((await persisted()).socialAction.elapsed,time);
    // Initial script must not overwrite the actual persisted active session.
    await page.reload({waitUntil:'domcontentloaded'});
    await ready();
    const restored=await persisted();
    assert.equal(restored.socialAction?.phase,'using');
    assert.deepEqual(restored.socialAction.eveningSofa,plan.stage);
    assert.equal(restored.socialAction.elapsed,time);
    await install();
    await page.locator('#pause-btn').tap();
    await held();
    // Real user cancellation via the plan panel and confirmation dialog.
    await page.locator('#plan-peek').tap();
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:/Прервать текущее действие/}).tap();
    await page.waitForFunction(key=>!JSON.parse(localStorage.getItem(key)).socialAction,SAVE_KEY,{timeout:15000});
    await page.waitForFunction(()=>window.__pairA2?.stood,{}, {timeout:30000});
    const after=await persisted(),trace=await page.evaluate(()=>window.__pairA2);
    assert.deepEqual(trace.violations,[]);
    assert.equal(getPair(after.socialGraph,'alex','mira').romance.bond.lastEveningAt,undefined);
    assert.equal(after.world.furniture.instances.find(i=>i.instanceId===pairId).itemDefinitionId,'sofa.classic');
    console.log('LEGACY_A2_PAIR_NATIVE',JSON.stringify({arrivals:true,held:true,pauseStable:true,restored:true,cancelled:true,stood:true,violations:trace.violations}));
  },{startPaused:true});
  for(const mode of ['tv','reading']){
    const root=home(),source=mode==='tv'?'home-tv-1':buy(root,'bookcase.starter');
    const id=leisureA2(root,mode,source);
    const task=mode==='tv'?{type:'object',actionId:'tv',targetInstanceId:source}:
      {type:'activity',activityId:READING_ACTIVITY_ID,contentId:READING_CONTENT_ID,targetInstanceId:source};
    assert.ok(enqueueAction(root.actionQueues,'alex',task));
    await scene(root,async page=>{
      await page.waitForFunction(id=>{
        const s=window.__LifeSimFurnitureVisualQA?.()[id];
        return s?.phase==='ready'&&s.sku==='sofa.classic'&&s.modelMeshes===4&&!s.fallbackEnabled;
      },id);
      await page.evaluate(({id,mode,source})=>{
        const initial=__LifeSimFurnitureVisualQA()[id];
        const trace=window.__legacyA2Leisure={held:false,done:false,stages:[],violations:[]};
        function sample(){
          const a=__LifeSimGardenSessionQA().actors.alex.action;
          const s=__LifeSimFurnitureVisualQA()[id],progress=__LifeSimOutdoorSeatQA('alex').progress;
          if(!s||s.modelId!==initial.modelId||s.modelMeshes!==4||s.fallbackEnabled){
            if(trace.violations.length<8)trace.violations.push({model:s});
          }
          if(a?.targetInstanceId===source){
            const stage=mode==='tv'?a.phase:a.readingStage;
            if(stage&&!trace.stages.includes(stage))trace.stages.push(stage);
            const seat=mode==='tv'?a.watchSeatInstanceId:a.readingSeatInstanceId;
            if(seat!==id&&trace.violations.length<8)trace.violations.push({wrongSeat:seat});
            if(a.phase==='using'&&seat===id&&progress>=.999){
              const book=sceneRoot.findByName('Meshy Alex reading book');
              if(mode==='tv'||book?.enabled)trace.held=true;
            }
          }
          if(trace.held&&!a&&progress===0)trace.done=true;
          if(!trace.done)requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      },{id,mode,source});
      await page.locator('#pause-btn').tap();
      await page.waitForFunction(()=>window.__legacyA2Leisure?.held,{},{timeout:120000});
      await page.locator('#speed-btn').tap();
      await page.waitForFunction(()=>window.__legacyA2Leisure?.done,{},{timeout:150000});
      const trace=await page.evaluate(()=>window.__legacyA2Leisure);
      console.log('LEGACY_A2_LEISURE',mode,JSON.stringify(trace));
      assert.ok(trace.held&&trace.done,JSON.stringify(trace));
      assert.deepEqual(trace.violations,[]);
      for(const stage of mode==='tv'?['walking','using']:['toShelf','taking','toSeat','sitting','opening','reading','closing','standing','returnShelf','returning'])
        assert.ok(trace.stages.includes(stage),mode+' missing '+stage);
    },{startPaused:true});
  }
  const studio=home(),easel=buy(studio,'easel.starter');
  assert.ok(chooseResidentAction(studio,'paint',false,'alex',easel,
    'hobby.paint.picture','painting.hills'));
  studio.position={...furnitureActionApproach(studio.world,'paint',easel)};
  arrive(studio);tickHousehold(studio,12);
  const item=studio.world.furniture.instances.find(i=>i.instanceId===easel);
  studio.createdWorks.push({id:'work:painting:alex:paint-preview',ownerId:'alex',
    easelInstanceId:easel,contentId:'painting.garden',seed:12345,quality:65,
    createdAt:studio.minutes,renderVersion:1,kind:'artwork',location:'studio',
    origin:{x:item.x,z:item.z,yaw:item.yaw}});
  await scene(studio,async page=>{
    await page.waitForFunction(()=>{
      const brush=sceneRoot.findByName('H5a hand-held wooden brush');
      const image=node=>{
        const canvas=node?.render?.material?.diffuseMap?.getSource();
        if(!node?.enabled||canvas?.width!==256)return false;
        const pixels=canvas.getContext('2d').getImageData(56,70,128,110).data;
        const colors=new Set();
        for(let i=0;i<pixels.length;i+=32)colors.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2]);
        return colors.size>90;
      };
      return brush?.enabled&&image(sceneRoot.findByName('H5 paint surface'))&&
        image(sceneRoot.findByName('Finished painted linen'));
    });
  });
  let lot=home();
  const p=previewOutdoorFeatureEdit(lot,{operation:'place',itemId:'garden.herb.mint',pose:{x:12,z:-7,yaw:0}});
  assert.ok(p.ok,p.reason);lot=commitOutdoorFeatureEdit(lot,p).root;
  const bed=lot.world.outdoors.features.find(f=>f.itemId==='garden.herb.mint');
  const start=poolCellIndex(7.25,-7.25);
  lot.world.outdoors.pools=[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>start+64*Math.floor(i/4)+i%4)}];
  lot.world.outdoors.poolFixtures=[{fixtureId:'fixture-1',poolId:'pool-1',edgeCell:start,side:'west',kind:'ladder',purchasePriceCredits:120}];
  const swim=beginPoolSwim(lot,'alex',{actionId:'swim',poolId:'pool-1'});
  lot.position={...swim.action.dryApproach};arrivePoolApproach(lot,'alex');
  for(let i=0;i<25&&lot.action?.stage!=='swimming';i++)tickHousehold(lot,1);
  assert.equal(lot.action.stage,'swimming');
  const goal=gardenApproach(lot.world,bed.instanceId,lot.otherSim.position).goal;
  lot.otherSim.position={...goal};
  lot.otherSim.action={id:'garden',phase:'using',automatic:false,elapsed:3,gardenActionId:'water',
    gardenGoal:goal,targetInstanceId:bed.instanceId,gardenPlantedAt:lot.world.outdoors.gardens[bed.instanceId].plantedAt};
  await scene(lot,async page=>{
    await page.waitForFunction(()=>{
      const alex=sceneRoot.findByName('Meshy Alex visual'),mira=sceneRoot.findByName('Meshy Mira visual');
      return alex?.enabled&&mira?.enabled&&mira.parent.findByName('Water stream')?.enabled&&
        mira.parent.findByName('Watering can')?.enabled;
    });
    const read=()=>page.evaluate(()=>{
      const skin=sceneRoot.findByName('Meshy Alex visual');
      return skin.findByName('mixamorig:LeftArm').getLocalRotation().toString();
    });
    const before=await read();
    await page.waitForFunction(before=>sceneRoot.findByName('Meshy Alex visual')
      .findByName('mixamorig:LeftArm').getLocalRotation().toString()!==before,before);
  });
  }
  assert.deepEqual(errors,[]);
  if(recoveryOnly){assert.equal(recoveryCount,2,'both legacy recovery scenarios must finish');console.log('LEGACY_CHAIR_RECOVERY_PASS',recoveryCount);}
  else console.log('Fixture motion, reading, dancing, swimming and watering passed at 390×844');
}finally{await browser.close();}
