/** LP03 C4: actual free painting practice, XP and reload. */
import assert from 'node:assert/strict';
import {openSceneObject} from './scene-object-touch.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {newHousehold,loadHousehold,getActor,enableArtMarketPilot} from '../src/household.js';
import {newGame,SAVE_KEY} from '../src/simulation.js';
import {nearestWalkable,findPath} from '../src/navigation.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {PAINT_ACTIVITY_ID,PAINT_CONTENT_IDS} from '../src/painting.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {profile} from './lp-03-b3-fixture.mjs';

const root=newHousehold('2026-11-28');
root.paused=true;root.speed=3;root.autonomy.enabled=false;root.otherSim.autonomy.enabled=false;
const placed=findMarketPlacement(root.world.furniture,root.shop,'easel.starter');
assert.ok(placed);
const bought=buyMarketItem(root.world.furniture,root.shop,'easel.starter',placed);
assert.ok(bought.ok);root.world.furniture=bought.world;root.shop=bought.shop;
const target=bought.instanceId;
function resident(id,name,x,z){
 const actor=newGame();actor.personality=profile(id==='resident_3'?['music']:[],id==='resident_4'?['music']:[]);
 actor.personality.name=name;actor.position=nearestWalkable({x,z},root.world);
 actor.skills={schema:1,xpById:{music:10}};actor.autonomy.enabled=false;
 Object.assign(actor.needs,{energy:90,hunger:90,bladder:90,hygiene:90,social:90,fun:45});
 return {id,identity:{firstName:name,lastName:'Ладный',lifeStage:'adult'},actor};
}
root.population={schema:1,nextResidentSerial:5,residentsById:{
 resident_3:resident('resident_3','Вера',-3.2,2.6),
 resident_4:resident('resident_4','Игорь',3.5,2.6)},
 linksByResident:Object.fromEntries(['alex','mira','resident_3','resident_4'].map(id=>[id,{familyId:'family_1',dwellingId:'dwelling_1'}])),kinship:[]};
assert.ok(enableArtMarketPilot(root));root.shop.credits=0;
const seed=loadHousehold(JSON.parse(JSON.stringify(root)));
for(const id of ['resident_3','resident_4']){
 const a=getActor(seed,id);assert.ok(findPath(a.position,furnitureActionApproach(seed.world,'paint',target),seed.world),id+' reachable easel');
}
const dir='artifacts/lp-03-b3/c4';mkdirSync(dir,{recursive:true});
const report={target,events:[],errors:[]};
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
 const page=await ctx.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('crash',()=>report.errors.push('renderer crashed'));
 await page.goto('http://127.0.0.1:8765/?furniture=qa',{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
 assert.ok((await page.locator('#game-canvas').screenshot()).length>2000);
 const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
 const record=async(label,id)=>{const s=await state(),a=s.population.residentsById[id].actor;report.events.push({label,id,minutes:s.minutes,action:a.action,session:a.activitySession,position:a.position,fun:a.needs.fun,energy:a.needs.energy,skills:a.skills,credits:s.shop.credits});return a;};
 // v1 loading intentionally resumes time; use the actual pause control.
 const pause=page.locator('#pause-btn');
 assert.equal(await pause.getAttribute('aria-label'),'Пауза');
 await pause.tap();
 assert.equal(await pause.getAttribute('aria-label'),'Продолжить');
 await page.locator('#pick-resident_3').tap(); // selection persists the paused root
 const before=await state();assert.equal(before.paused,true);
 assert.equal(await page.locator('#cas-resident-details').isVisible(),false);

 const id='resident_3';
 await openSceneObject(page,target);
 await page.locator('#painting-mode-select').selectOption('practice');await page.locator('#painting-theme-select').selectOption(PAINT_CONTENT_IDS[0]);
 await page.locator('#action-button').tap();
 await page.waitForFunction(({key,id,target})=>JSON.parse(localStorage.getItem(key)).actionQueues.byResident[id].some(c=>c.activityId==='hobby.paint.picture'&&c.targetInstanceId===target&&c.paintMode==='practice'&&c.paintExpectedPrice===0),{key:SAVE_KEY,id,target},{timeout:10000});
 await page.locator('#pause-btn').tap();
 await page.waitForFunction(({key,id})=>{const a=JSON.parse(localStorage.getItem(key)).population.residentsById[id].actor;return a.action?.id==='paint'&&a.action.phase==='using'&&a.activitySession?.elapsed>0;},{key:SAVE_KEY,id},{timeout:180000});
 const reading=await record('reading',id);assert.equal(reading.activitySession.actorId,id);assert.ok(reading.skills.xpById.painting>0);
 await page.screenshot({path:dir+'/reading.png'});
 await page.waitForFunction(({key,id})=>{const a=JSON.parse(localStorage.getItem(key)).population.residentsById[id].actor;return a.action===null&&a.activitySession===null&&a.event==='Практика живописи завершена';},{key:SAVE_KEY,id},{timeout:240000});
 const done=await record('completed',id);assert.ok(done.skills.xpById.painting>reading.skills.xpById.painting);assert.ok(done.needs.fun>45);
 assert.equal(done.skills.xpById.painting,40.5);
 const settled=await state();assert.equal(settled.shop.credits,before.shop.credits);
 assert.deepEqual(settled.artMarket,before.artMarket);assert.deepEqual(settled.financialHistory,before.financialHistory);
 assert.deepEqual(done.createdWorks??[],before.population.residentsById[id].actor.createdWorks??[]);
 await page.locator('#pause-btn').tap();await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
 const after=await state();assert.equal(after.version,1);assert.equal(after.population.residentsById[id].actor.action,null);
 assert.deepEqual(after.population.residentsById[id].actor.skills,done.skills);
 assert.deepEqual(report.errors,[]);report.status='PASS';console.log('LP03 C4 actual free painting practice '+JSON.stringify(report));
}finally{writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await browser.close();}
