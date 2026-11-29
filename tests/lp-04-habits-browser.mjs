/** LP04/05: actual touch completion and persisted native time receipt, matched time-context choice. Controlled earlier history, not a continuous three-day browser soak. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {newHousehold,loadHousehold,getActor,residentHobbyOpportunity,residentAutonomousChoice} from '../src/household.js';
import {optionalResidentHobbyEligible,explainAdditionalResidentAutonomy,startAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
import {autonomousSocialChoice} from '../src/relationships.js';
import {newGame,SAVE_KEY,AUTONOMY_WAIT_SECONDS} from '../src/simulation.js';
import {nearestWalkable,findPath} from '../src/navigation.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {MUSIC_CONTENT_IDS} from '../src/hobby-reading.js';
import {musicListeningSpots} from '../src/music-listening.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {profile,bothHobbies} from './lp-03-b3-fixture.mjs';
import {d2Seed} from './lp-03-d2-fixture.mjs';

const root=newHousehold('2026-11-28');
root.minutes=2*1440+480;root.otherSim.minutes=root.minutes;root.paused=true;root.speed=3;root.autonomy.enabled=false;root.otherSim.autonomy.enabled=false;
const placed=findMarketPlacement(root.world.furniture,root.shop,'music.starter');
assert.ok(placed);
const bought=buyMarketItem(root.world.furniture,root.shop,'music.starter',placed);
assert.ok(bought.ok);root.world.furniture=bought.world;root.shop=bought.shop;
const target=bought.instanceId;
function resident(id,name,x,z){
 const actor=newGame();actor.personality=profile(id==='resident_3'?['music']:[],id==='resident_4'?['music']:[]);
 actor.personality.name=name;actor.position=nearestWalkable({x,z},root.world);
 actor.minutes=root.minutes;actor.hobbyHabits={schema:1,residentId:id,evidence:{music:[0,1]},lastStartByTag:{music:(1440+480)*1000},routineSamples:{music:[{day:0,start:480000},{day:1,start:1920000}]}};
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
const dir='artifacts/lp-04-habits';mkdirSync(dir,{recursive:true});
const report={target,events:[],errors:[]};
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
 const page=await ctx.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('crash',()=>report.errors.push('renderer crashed'));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
 assert.ok((await page.locator('#game-canvas').screenshot()).length>2000);
 const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
 const record=async(label,id)=>{const s=await state(),a=s.population.residentsById[id].actor;report.events.push({label,id,minutes:s.minutes,action:a.action,session:a.activitySession,position:a.position,fun:a.needs.fun,skills:a.skills,habits:a.hobbyHabits,credits:s.shop.credits});return a;};
 // v1 loading intentionally resumes time; use the actual pause control.
 const pause=page.locator('#pause-btn');
 assert.equal(await pause.getAttribute('aria-label'),'Пауза');
 await pause.tap();
 assert.equal(await pause.getAttribute('aria-label'),'Продолжить');
 await page.locator('#pick-resident_3').tap(); // selection persists the paused root
 const before=await state();assert.equal(before.paused,true);
 const panel=page.locator('#cas-resident-details');
 // Pause holds both actual touch commands in their addressed, persistent FIFO.
 for(const id of ['resident_3','resident_4']){
   await page.locator('#pick-'+id).tap();await panel.waitFor({state:'visible'});
   await panel.getByLabel('Стиль музыки').selectOption(MUSIC_CONTENT_IDS[0]);
   await panel.getByRole('button',{name:'Слушать музыку · доступно',exact:true}).tap();
   await page.waitForFunction(({key,id,target})=>JSON.parse(localStorage.getItem(key)).actionQueues.byResident[id].some(c=>c.activityId==='hobby.listen.music'&&c.targetInstanceId===target),{key:SAVE_KEY,id,target},{timeout:10000});
   assert.equal((await record('queued-paused',id)).action,null);
   assert.equal((await state()).paused,true);
 }
 await page.screenshot({path:dir+'/queued.png'});
 await page.locator('#pause-btn').tap();
 for(const id of ['resident_3','resident_4']){
   await page.waitForFunction(({key,id,target})=>{const a=JSON.parse(localStorage.getItem(key)).population.residentsById[id].actor;return a.action?.id==='music'&&a.action.phase==='using'&&a.action.targetInstanceId===target&&a.activitySession?.actorId===id;},{key:SAVE_KEY,id,target},{timeout:150000});
   const using=await record('using',id);
   assert.equal(using.action.automatic,false);assert.deepEqual(using.hobbyHabits.evidence,{music:[0,1]});
   assert.deepEqual(using.hobbyHabits.routineSamples.music,[{day:0,start:480000},{day:1,start:1920000}]);
   const nativeStart=Number(using.activitySession.sessionId.split(':').at(-1));assert.ok(Number.isSafeInteger(nativeStart));
   const other=id==='resident_3'?'resident_4':'resident_3';
   const s=await state();assert.notEqual(s.population.residentsById[other].actor.action?.id,'music','stereo exclusive');
   await page.waitForFunction(({key,id})=>{const a=JSON.parse(localStorage.getItem(key)).population.residentsById[id].actor;return a.action===null&&a.activitySession===null&&a.event==='Слушать музыку — готово';},{key:SAVE_KEY,id},{timeout:180000});
   const done=await record('completed',id);assert.ok(done.needs.fun>45);assert.deepEqual(done.hobbyHabits.evidence,{music:[0,1,2]});
   assert.deepEqual(done.skills,before.population.residentsById[id].actor.skills);
   assert.deepEqual(done.hobbyHabits.routineSamples.music,[{day:0,start:480000},{day:1,start:1920000},{day:2,start:nativeStart}]);
 }
 const done=await state();assert.equal(done.shop.credits,before.shop.credits);
 await page.locator('#pause-btn').tap();await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
 const after=await state();assert.equal(after.version,1);assert.equal(after.shop.credits,before.shop.credits);
 for(const id of ['resident_3','resident_4']){const a=after.population.residentsById[id].actor;assert.equal(a.action,null);assert.equal(a.activitySession,null);assert.deepEqual(a.hobbyHabits,done.population.residentsById[id].actor.hobbyHabits);}
 assert.deepEqual(report.errors,[]);await page.screenshot({path:dir+'/complete.png'});
 const trained=done.population.residentsById.resident_3.actor.hobbyHabits;
 await ctx.close();
 report.choices=[];
 // Same two formed LP04 habits per identity, two times of day. The morning
 // music sample for resident_3 includes a real newly earned receipt; two
 // earlier music days and all reading days are controlled preboot evidence.
 // Legacy matched history is modeled, not a claimed legacy UI receipt.
 // Qualify both arms against the same physical world and satisfied needs.
 for(const id of ['alex','resident_3']){
   const baseline=id==='alex'?bothHobbies().root:d2Seed(4);
   baseline.careerSystem=structuredClone(newHousehold().careerSystem);
   baseline.minutes=3*1440+540;baseline.paused=false;baseline.speed=1;baseline.autonomy.enabled=true;
   baseline.relationship.nextSocialAt=baseline.minutes+1440;
   for(const who of id==='alex'?['alex','mira']:['alex','mira','resident_3','resident_4']){
     const a=getActor(baseline,who);a.minutes=baseline.minutes;a.autonomy.enabled=true;
     a.autonomy.nextAt=who===id?0:baseline.minutes+1440;
     // Null does NOT mean no wish on restore: createMind supplies sofa,
     // which is eligible at fun=65 after minute 540. Use a valid satisfied
     // saved wish in both arms, without changing production priority.
     a.mind.wish={id:'bed',since:baseline.minutes,until:baseline.minutes+480};
     Object.assign(a.needs,{energy:100,hunger:95,bladder:95,hygiene:95,social:95,fun:65});
     a.personality=profile(who===id?['books','music']:[]);
   }
   const history={...structuredClone(trained),residentId:id};
   history.evidence.books=[0,1,2];
   history.routineSamples.books=[0,1,2].map(day=>({day,start:(day*1440+1020)*1000}));
   history.lastStartByTag.books=history.routineSamples.books[2].start;
   for(const learned of [true,false]){
     const initial=structuredClone(baseline);
     initial.minutes=3*1440+(learned?540:1020);
     initial.relationship.nextSocialAt=initial.minutes+1440;
     for(const who of id==='alex'?['alex','mira']:['alex','mira','resident_3','resident_4']){
       const a=getActor(initial,who);a.minutes=initial.minutes;
       a.autonomy.nextAt=who===id?0:initial.minutes+1440;
       a.mind.wish={id:'bed',since:initial.minutes,until:initial.minutes+480};
     }
     getActor(initial,id).hobbyHabits=structuredClone(history);
     const expected=learned?'hobby.listen.music':'hobby.read.fiction';
     // Qualify the exact restored fixture, rather than clearing wishes
     // AFTER loading as in the older headless test. No browser mutation.
     const preflight=loadHousehold(structuredClone(initial)),person=getActor(preflight,id);
     assert.equal(person.mind.wish?.id,'bed',id+' restored satisfied wish');
     assert.ok(optionalResidentHobbyEligible(preflight,id,person),id+' restored eligibility');
     if(id==='alex'){
       assert.equal(residentAutonomousChoice(preflight,id),null,id+' care');
       assert.equal(autonomousSocialChoice(preflight,id),null,id+' social');
       assert.equal(residentHobbyOpportunity(preflight,id)?.activityId,expected,id+' restored choice');
     }else{
       assert.equal(explainAdditionalResidentAutonomy(preflight,id).attempts.length,0);
       assert.ok(startAdditionalResidentAutonomy(preflight,id),id+' restored admission');
       assert.equal(person.action?.activityId,expected,id+' restored choice');
     }
     console.log('LP05 matched preflight '+JSON.stringify({id,learned,expected,wish:person.mind.wish,needs:person.needs}));
     const matched=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
     try{
       await matched.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:initial,tour:UI_TOUR_STORAGE_KEY});
       const p=await matched.newPage();p.on('pageerror',e=>report.errors.push(e.message));p.on('crash',()=>report.errors.push('renderer crashed'));
       await p.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
       await p.locator('#loading').waitFor({state:'hidden',timeout:65000});
       // Capture ANY first actual action, not just hobby. A care veto
       // should fail with its cause instead of silently consuming 90s.
       try{
         // At x1 the scene advances .30 game minutes per .10 active second.
         // A software-rendered runner can advance less than 36 game minutes
         // in 60 wall seconds. Keep the actual behavior deadline bounded by
         // game progress; a separate wall watchdog still catches a frozen loop.
         const deadline=initial.minutes+AUTONOMY_WAIT_SECONDS*3+9;
         await p.waitForFunction(({key,id,deadline})=>{const s=JSON.parse(localStorage.getItem(key));const a=id==='alex'?s:s?.population?.residentsById?.[id]?.actor;return Boolean(a?.action||s?.socialAction||s?.minutes>=deadline);},{key:SAVE_KEY,id,deadline},{timeout:180000});
         const observed=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
         assert.ok(getActor(observed,id)?.action||observed.socialAction,'no first native action by bounded game-time deadline '+deadline+'; actual '+observed.minutes);
       }catch(error){
         const saved=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
         const a=getActor(saved,id);
         const diagnostic={id,learned,minutes:saved.minutes,needs:a?.needs,wish:a?.mind?.wish,mood:a?.mind?.mood,autonomy:a?.autonomy,paused:saved.paused,action:a?.action,social:saved.socialAction,eligible:optionalResidentHobbyEligible(saved,id,a),care:id==='alex'?residentAutonomousChoice(structuredClone(saved),id):explainAdditionalResidentAutonomy(saved,id),hobby:id==='alex'?residentHobbyOpportunity(saved,id):null};
         report.choices.push({status:'timeout',...diagnostic});console.log('LP05 first choice timeout '+JSON.stringify(diagnostic));
         await p.screenshot({path:dir+'/'+id+'-'+(learned?'morning':'evening')+'-timeout.png'});
         throw error;
       }
       const actual=await p.evaluate(({key,id})=>{const s=JSON.parse(localStorage.getItem(key));const a=id==='alex'?s:s.population.residentsById[id].actor;return {activity:a.action?.activityId,action:a.action,session:a.activitySession,minutes:s.minutes,habits:a.hobbyHabits,needs:a.needs,wish:a.mind?.wish,mood:a.mind?.mood,social:s.socialAction};},{key:SAVE_KEY,id});
       report.choices.push({id,learned,expected,...actual});console.log('LP05 matched first actual action '+JSON.stringify(report.choices.at(-1)));
       assert.equal(actual.activity,expected,id+' matched first choice');assert.equal(actual.action.automatic,true);
       assert.equal(actual.session.actorId,id);
       assert.deepEqual(actual.habits,history,'automatic start must not reinforce either routine');
       await p.screenshot({path:dir+'/'+id+'-'+(learned?'morning':'evening')+'.png'});
     }finally{await matched.close();}
   }
 }
 assert.deepEqual(report.errors,[]);report.status='PASS';console.log('LP05 actual touch, save, matched time context '+JSON.stringify(report));
}finally{writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await browser.close();}
