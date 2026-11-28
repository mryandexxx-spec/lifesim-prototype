/** Real game-loop autonomy; fixture setup only before boot. No action/route/clock injection. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {bothHobbies,profile} from './lp-03-b3-fixture.mjs';
import {residentHobbyOpportunity} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const {root,items}=bothHobbies();
root.personality=profile(['music'],['books']);
root.otherSim.autonomy.nextAt=root.minutes+1440;
assert.equal(residentHobbyOpportunity(root,'alex')?.targetInstanceId,items.music);
const initial={...root.position},cash=root.shop.credits;
const dir='artifacts/lp-03-b3';mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={initial,items,cash,events:[],errors:[]};
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 await ctx.addInitScript(({key,record,tour})=>{
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));
   localStorage.setItem(tour,'done');
 },{key:SAVE_KEY,record:root,tour:UI_TOUR_STORAGE_KEY});
 const page=await ctx.newPage();
 page.on('pageerror',e=>report.errors.push(e.message));page.on('crash',()=>report.errors.push('renderer crashed'));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
 assert.ok((await page.locator('#game-canvas').screenshot()).length>2000);
 const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
 const record=async label=>{const s=await state();report.events.push({label,minutes:s.minutes,action:s.action,session:s.activitySession,position:s.position,needs:s.needs,skills:s.skills,credits:s.shop.credits});return s;};
 await page.waitForFunction(({key,target})=>{const s=JSON.parse(localStorage.getItem(key));return s?.action?.id==='music'&&s.action.automatic===true&&s.action.targetInstanceId===target;},{key:SAVE_KEY,target:items.music},{timeout:120000});
 const admitted=await record('natural-admission');
 assert.equal(admitted.action.activityId,'hobby.listen.music');
 assert.equal(admitted.otherSim.action,null);
 await page.waitForFunction(({key,target})=>{const s=JSON.parse(localStorage.getItem(key));return s?.action?.phase==='using'&&s.action.targetInstanceId===target&&s.action.elapsed>0;},{key:SAVE_KEY,target:items.music},{timeout:120000});
 const using=await record('real-use');
 assert.ok(Math.hypot(using.position.x-initial.x,using.position.z-initial.z)>.05,'real movement from initial location');
 await page.screenshot({path:dir+'/using.png'});
 await page.waitForFunction(({key,minute})=>{const s=JSON.parse(localStorage.getItem(key));return s.minutes>minute&&s.action===null&&s.activitySession===null;},{key:SAVE_KEY,minute:using.minutes},{timeout:240000});
 const complete=await record('completed');
 assert.ok(complete.needs.fun>admitted.needs.fun);
 assert.equal(complete.shop.credits,cash);
 assert.deepEqual(complete.skills,root.skills);
 assert.deepEqual(complete.createdWorks,root.createdWorks);
 // Bounded post-completion observation, not a long-term habit claim.
 await page.waitForFunction(({key,minute})=>JSON.parse(localStorage.getItem(key)).minutes>=minute+5,{key:SAVE_KEY,minute:complete.minutes},{timeout:90000});
 const after=await record('post-completion');
 assert.notEqual(after.action?.id,'music','no immediate repeated listening');
 assert.equal(after.shop.credits,cash);
 assert.deepEqual(report.errors,[]);
 report.status='PASS';console.log('LP-03B3 actual natural browser completion '+JSON.stringify(report));
 await page.screenshot({path:dir+'/completed.png'});
}finally{
 writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
 await browser.close();
}

// Preserve B3 qualification and run the new C1 evidence in the same domain gate.
await import('./lp-03-c1-browser.mjs');
