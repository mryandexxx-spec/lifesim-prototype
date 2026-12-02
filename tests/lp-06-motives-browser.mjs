/** Matched actual autonomous actions from restored v1 saves; no runtime
 * mutation, action injection or new executor. Browser, not physical iPhone. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {d2Seed} from './lp-03-d2-fixture.mjs';
import {profile} from './lp-03-b3-fixture.mjs';
import {getActor,newHousehold,loadHousehold,tickHousehold,residentHobbyOpportunity,residentAutonomousChoice} from '../src/household.js';
import {optionalResidentHobbyEligible,explainAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
import {autonomousSocialChoice} from '../src/relationships.js';
import {chooseAspiration} from '../src/life-aspirations.js';
import {hireCareer} from '../src/career-state.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {SAVE_KEY,AUTONOMY_WAIT_SECONDS} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {PAINT_ACTIVITY_ID} from '../src/painting.js';
import {READING_ACTIVITY_ID} from '../src/hobby-reading.js';
const scope=process.env.LP06_SCOPE||'all';
const actorIds=['alex','resident_3'];
assert.ok(scope==='all'||actorIds.includes(scope),'invalid LP06 matched pair scope '+scope);
if(process.env.GC_EXPECTED_SHA)assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),process.env.GC_EXPECTED_SHA);
const out='artifacts/gc-07-aspirations/lp06';mkdirSync(out,{recursive:true});
const report={arms:[],scope:'first actual matched optional action, motivated free practice completion and reload'};
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
function check(root,id,expected){
 const r=loadHousehold(structuredClone(root)),a=getActor(r,id);
 assert.equal(a.mind.wish?.id,'bed');
 assert.ok(optionalResidentHobbyEligible(r,id,a),id+' preflight spare time');
 if(id==='alex'){
   assert.equal(residentAutonomousChoice(r,id),null);
   assert.equal(autonomousSocialChoice(r,id),null);
   assert.equal(residentHobbyOpportunity(r,id)?.activityId,expected);
 }else{
   // The live game advances the shared clock before the extra actor decides.
   // Prove the first real tick, not an admission at the unadvanced boundary.
   const before=r.minutes;
   tickHousehold(r,.30);
   assert.ok(r.minutes>before,id+' first canonical tick');
   assert.equal(a.action?.activityId,expected,id+' first canonical tick action');
 }
}
try{
 for(const id of actorIds){
   if(scope!=='all'&&scope!==id)continue;
   const baseline=d2Seed(id==='alex'?2:4);
   baseline.careerSystem=structuredClone(newHousehold().careerSystem);
   // Use real canonical restored additional resident contracts.
   let initial=loadHousehold(structuredClone(baseline));
   if(id==='resident_3')initial.careerSystem=hireCareer(initial.careerSystem,id,'art-studio',initial.minutes);
   const ids=residentIdsForSimulation(initial);
   // Select a legal window with room for an entire hobby and route. The
   // prior fixture accepted exactly T-120; the first real +.30 tick vetoed
   // the hobby. Do not alter the production two-hour protection.
   let seed=null;
   for(let day=0;day<7&&!seed;day++)for(const hour of [9,11,14,16]){
     const s=structuredClone(initial);
     s.minutes=day*1440+hour*60;s.paused=false;s.speed=3;s.autonomy.enabled=true;
     s.relationship.nextSocialAt=s.minutes+1440;
     for(const who of ids){
       const a=getActor(s,who);a.minutes=s.minutes;a.action=null;a.activitySession=null;
       a.autonomy.enabled=true;a.autonomy.nextAt=who===id?0:s.minutes+1440;
       a.personality=profile(who===id?['books','drawing']:[]);
       a.mind.wish={id:'bed',since:s.minutes,until:s.minutes+480};
       a.mind.mood.value=80;Object.assign(a.needs,{energy:100,hunger:95,bladder:95,hygiene:95,social:95,fun:65});
       delete a.hobbyHabits;
     }
     const preflight=loadHousehold(structuredClone(s));
     if(!optionalResidentHobbyEligible(preflight,id,getActor(preflight,id)))continue;
     const contract=preflight.careerSystem.byResident[id];
     if(contract){
       const shift=nextCareerShift(preflight.calendar,contract,Math.max(0,preflight.minutes-.001));
       const buffer=shift?shift.start-preflight.minutes:Infinity;
       if(buffer===120){
         const before=preflight.minutes;
         tickHousehold(preflight,.30);
         const a=getActor(preflight,id);
         assert.ok(preflight.minutes>before);
         assert.equal(a.action,null,id+' no hobby on first tick inside protected shift window');
         assert.equal(optionalResidentHobbyEligible(preflight,id,a),false);
         console.log('LP06 exact boundary rejection '+JSON.stringify({id,before,after:preflight.minutes,shiftStart:shift.start,action:a.action}));
       }
       if(buffer<240)continue;
     }
     seed=s;break;
   }
   assert.ok(seed,id+' no legal off-shift window');
   for(const motivated of [false,true]){
     const s=structuredClone(seed),goal=id==='alex'?'creative':'career';
     if(motivated)assert.ok(chooseAspiration(s,id,goal));
     const expected=motivated?PAINT_ACTIVITY_ID:READING_ACTIVITY_ID;
     check(s,id,expected);
     const contract=s.careerSystem.byResident[id];
     const shift=contract?nextCareerShift(s.calendar,contract,Math.max(0,s.minutes-.001)):null;
     const row={id,motivated,expected,initialMinute:s.minutes,nextShift:shift?.start??null,errors:[],status:'OPEN'};report.arms.push(row);
     console.log('LP06 actual qualified fixture '+JSON.stringify({id,motivated,initialMinute:row.initialMinute,nextShift:row.nextShift}));
     const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
     try{
       await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:s,tour:UI_TOUR_STORAGE_KEY});
       const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));page.on('crash',()=>row.errors.push('renderer crashed'));
       await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
       await page.locator('#loading').waitFor({state:'hidden',timeout:85000});
       const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
       try{
         // Slow software WebGL runners can advance <12 active simulation seconds
         // in 65 wall seconds. Bound both the actual game-time decision window
         // (max x3, plus persistence slack) and the independent wall watchdog.
         // No clock acceleration or injection: still require the first native action.
         const deadline=s.minutes+AUTONOMY_WAIT_SECONDS*3*3+30;
         await page.waitForFunction(({key,id,deadline})=>{const s=JSON.parse(localStorage.getItem(key));const a=id==='alex'?s:s?.population?.residentsById?.[id]?.actor;return Boolean(a?.action||s?.socialAction||s?.minutes>=deadline);},{key:SAVE_KEY,id,deadline},{timeout:180000});
         const observed=await state();
         assert.ok(getActor(observed,id)?.action||observed.socialAction,'No native decision by game-time deadline '+deadline);
       }catch(error){
         const saved=await state(),a=getActor(saved,id);
         row.timeout={minutes:saved.minutes,paused:saved.paused,needs:a?.needs,wish:a?.mind?.wish,mood:a?.mind?.mood,autonomy:a?.autonomy,
           career:saved.careerSystem?.byResident?.[id],action:a?.action,event:a?.event,social:saved.socialAction,queue:saved.actionQueues?.byResident?.[id],
           eligible:optionalResidentHobbyEligible(saved,id,a),
           care:id==='alex'?residentAutonomousChoice(structuredClone(saved),id):explainAdditionalResidentAutonomy(saved,id),
           hobby:id==='alex'?residentHobbyOpportunity(saved,id):null};
         console.log('LP06 first action timeout diagnostic '+JSON.stringify(row.timeout));
         await page.screenshot({path:out+'/'+id+'-'+motivated+'-timeout.png'});
         throw error;
       }
       let saved=await state(),a=getActor(saved,id);
       row.first={minutes:saved.minutes,action:a.action,session:a.activitySession,credits:saved.shop.credits};
       console.log('LP06 matched first actual action '+JSON.stringify({id,motivated,...row.first}));
       assert.equal(a.action?.activityId,expected);assert.equal(a.action.automatic,true);assert.equal(a.activitySession?.actorId,id);
       assert.equal(saved.shop.credits,s.shop.credits);
       if(motivated){
         assert.equal(a.action.paintMode??'practice','practice');
         await page.waitForFunction(({key,id})=>{const s=JSON.parse(localStorage.getItem(key));const a=id==='alex'?s:s?.population?.residentsById?.[id]?.actor;return a?.event==='Практика живописи завершена'&&!a.action;},{key:SAVE_KEY,id},{timeout:180000});
         saved=await state();a=getActor(saved,id);
         row.completion={minutes:saved.minutes,event:a.event,skills:a.skills,goal:saved.lifeAspirations.byResident[id],credits:saved.shop.credits};
         assert.notDeepEqual(a.skills,getActor(s,id).skills,'actual native skill gain');
         assert.equal((a.createdWorks||[]).length,0);assert.equal(saved.shop.credits,s.shop.credits);
         assert.deepEqual(saved.lifeAspirations.byResident[id],s.lifeAspirations.byResident[id]);
         await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:85000});
         const reloaded=await state();
         assert.deepEqual(reloaded.lifeAspirations.byResident[id],s.lifeAspirations.byResident[id]);
         assert.equal(reloaded.shop.credits,s.shop.credits);
       }
       await page.screenshot({path:out+'/'+id+'-'+motivated+'.png'});
       assert.deepEqual(row.errors,[]);row.status='PASS';
     }catch(e){row.status='FAIL';row.error=String(e.stack||e);console.log(JSON.stringify(row));throw e;}
     finally{await ctx.close();}
   }
 }
 const expectedArms=(scope==='all'?actorIds:[scope]).flatMap(id=>[false,true].map(motivated=>({id,motivated})));
 assert.deepEqual(report.arms.map(({id,motivated})=>({id,motivated})),expectedArms,'LP06 exact matched arm coverage');
 assert.ok(report.arms.every(row=>row.status==='PASS'),'LP06 matched pair incomplete');
 report.status='PASS';console.log('LP06 actual motive browser '+JSON.stringify(report));
}finally{writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
