/** LP03 C2: actual extra-resident dance and listening, same stereo, FIFO, route and save. */
import assert from 'node:assert/strict';
import {openSceneObject} from './scene-object-touch.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {newHousehold,loadHousehold,getActor} from '../src/household.js';
import {newGame,SAVE_KEY} from '../src/simulation.js';
import {nearestWalkable,findPath} from '../src/navigation.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {MUSIC_ACTIVITY_ID,MUSIC_DANCE_ACTIVITY_ID,MUSIC_CONTENT_IDS} from '../src/hobby-reading.js';
import {musicListeningSpots} from '../src/music-listening.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {profile} from './lp-03-b3-fixture.mjs';

const root=newHousehold('2026-11-28');
root.paused=true;root.speed=3;root.autonomy.enabled=false;root.otherSim.autonomy.enabled=false;
const placed=findMarketPlacement(root.world.furniture,root.shop,'music.starter');
assert.ok(placed);
const bought=buyMarketItem(root.world.furniture,root.shop,'music.starter',placed);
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
const seed=loadHousehold(JSON.parse(JSON.stringify(root)));
for(const id of ['resident_3','resident_4']){
 const a=getActor(seed,id);assert.ok(musicListeningSpots(seed.world,target).some(s=>findPath(a.position,s,seed.world)),id+' reachable stereo');
}
const dir='artifacts/lp-03-b3/c2';mkdirSync(dir,{recursive:true});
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
 // Pause holds both actual touch commands in their addressed, persistent FIFO.
 for(const id of ['resident_3','resident_4']){
   await page.locator('#pick-'+id).tap();await openSceneObject(page,target);
   const dance=id==='resident_3',activityId=dance?MUSIC_DANCE_ACTIVITY_ID:MUSIC_ACTIVITY_ID;
   await page.locator('#music-style-select').selectOption(MUSIC_CONTENT_IDS[dance?1:0]);
   await page.locator(dance?'#music-dance-button':'#action-button').tap();
   await page.waitForFunction(({key,id,target,activityId})=>JSON.parse(localStorage.getItem(key)).actionQueues.byResident[id].some(c=>c.activityId===activityId&&c.targetInstanceId===target),{key:SAVE_KEY,id,target,activityId},{timeout:10000});
   assert.equal((await record('queued-paused',id)).action,null);
   assert.equal((await state()).paused,true);
 }
 await page.screenshot({path:dir+'/queued.png'});
 await page.locator('#pause-btn').tap();
 for(const id of ['resident_3','resident_4']){
   await page.waitForFunction(({key,id,target})=>{const a=JSON.parse(localStorage.getItem(key)).population.residentsById[id].actor;return a.action?.id==='music'&&a.action.phase==='using'&&a.action.targetInstanceId===target&&a.activitySession?.actorId===id;},{key:SAVE_KEY,id,target},{timeout:150000});
   const using=await record('using',id);
   const dance=id==='resident_3',activityId=dance?MUSIC_DANCE_ACTIVITY_ID:MUSIC_ACTIVITY_ID;
   assert.equal(using.action.activityId,activityId);assert.equal(using.activitySession.activityId,activityId);
   assert.equal(using.action.automatic,false);
   if(dance)await page.screenshot({path:dir+'/dance.png'});
   const other=id==='resident_3'?'resident_4':'resident_3';
   const s=await state();assert.notEqual(s.population.residentsById[other].actor.action?.id,'music','stereo exclusive');
   await page.waitForFunction(({key,id,label})=>{const a=JSON.parse(localStorage.getItem(key)).population.residentsById[id].actor;return a.action===null&&a.activitySession===null&&a.event===label;},{key:SAVE_KEY,id,label:(dance?'Танцевать':'Слушать музыку')+' — готово'},{timeout:180000});
   const done=await record('completed',id);assert.ok(done.needs.fun>45);if(dance)assert.ok(done.needs.energy<using.needs.energy-1);
   assert.deepEqual(done.skills,before.population.residentsById[id].actor.skills);
 }
 const done=await state();assert.equal(done.shop.credits,before.shop.credits);
 await page.locator('#pause-btn').tap();await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
 const after=await state();assert.equal(after.version,1);assert.equal(after.shop.credits,before.shop.credits);
 for(const id of ['resident_3','resident_4']){const a=after.population.residentsById[id].actor;assert.equal(a.action,null);assert.equal(a.activitySession,null);}
 assert.deepEqual(report.errors,[]);report.status='PASS';console.log('LP03 C2 actual extra-resident dance/listen touch/FIFO/use/reload '+JSON.stringify(report));await page.screenshot({path:dir+'/complete.png'});
}finally{writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await browser.close();}
