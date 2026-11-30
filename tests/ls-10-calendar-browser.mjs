import assert from 'node:assert/strict';
import {webkit} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {newHousehold} from '../src/household.js';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {createCalendar} from '../src/calendar-core.js';
import {addCalendarEvent} from '../src/calendar-events.js';
import {applyFamilyPhoneChange} from '../src/family-plans-ui.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
const out='artifacts/ls10-calendar';mkdirSync(out,{recursive:true});
const report={sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],limitations:['Actual WebKit DOM using shipped modules, isolated from renderer; physical iPhone not tested. Separate game smoke required.']};
const saveReport=()=>writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const browser=await webkit.launch();
try{
 for(const [width,height,n] of [[320,568,2],[390,844,3],[390,844,4]]){
  const row={width,height,n,status:'OPEN',errors:[]};report.cases.push(row);saveReport();
  const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  try{
   const seed=n===2?newHousehold('2026-11-30'):withPopulation({fourthAtHome:n===4});
   seed.calendar=createCalendar('2026-11-30');seed.paused=true;seed.calendar.anchorConfirmed=true;
   const ids=residentIdsForSimulation(seed);assert.equal(ids.length,n);
   const who=ids.at(-1),start=Math.ceil(seed.minutes)+120;
   seed.calendar=addCalendarEvent(seed.calendar,{title:'Личное тестовое событие',date:'2026-11-30',start:800,end:860,participants:[who]},ids);
   assert.ok(applyFamilyPhoneChange(seed,'alex',{type:'propose',activity:'meal',peers:ids.slice(1),start,end:start+90},()=>true).ok);
   await ctx.addInitScript(seed=>{if(!localStorage.getItem('ls10-v1'))localStorage.setItem('ls10-v1',JSON.stringify(seed));},seed);
   const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));
   await page.route('**/ls10-browser-fixture',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><div class="app-shell"><button id="open">Календарь</button></div><script type="module">import {createCalendarUI} from "/src/calendar-ui.js";import {loadHousehold} from "/src/household.js";let root=loadHousehold(JSON.parse(localStorage.getItem("ls10-v1")));let active='+JSON.stringify(who)+';const save=()=>{localStorage.setItem("ls10-v1",JSON.stringify(root));return true};const ui=createCalendarUI({host:document.querySelector(".app-shell"),getRoot:()=>root,getActiveResident:()=>active,setCalendar:c=>{root.calendar=c;save()},saveFamily:save,notify:()=>{},onAnchor:()=>{}});document.querySelector("#open").onclick=()=>ui.open();window.testReady=true;window.touches=0;document.addEventListener("touchstart",e=>{if(e.isTrusted)window.touches++},{capture:true});</script>'}));
   const boot=async()=>{await page.goto('http://127.0.0.1:8765/ls10-browser-fixture');await page.waitForFunction(()=>window.testReady);await page.locator('#open').tap();await page.locator('#life-calendar').waitFor({state:'visible'});};
   const tap=async(sel)=>{const a=page.locator(sel).first();await a.scrollIntoViewIfNeeded();const before=await page.evaluate(()=>window.touches);await a.tap();assert.ok(await page.evaluate(()=>window.touches)>before,sel+' trusted touch');};
   const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ls10-v1')));
   const layout=async()=>{let x=await page.evaluate(()=>({w:innerWidth,h:innerHeight,sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,sheet:document.querySelector('.lc-sheet').scrollWidth,client:document.querySelector('.lc-sheet').clientWidth}));assert.ok(x.sw<=x.w+2&&x.sh<=x.h+2&&x.sheet<=x.client+2,JSON.stringify(x));};
   await boot();await layout();
   assert.equal(await page.locator('#lc-person-filter option').count(),n+1);
   await page.locator('#lc-person-filter').selectOption(who);
   await page.locator('#lc-category-filter').selectOption('personal');assert.equal(await page.locator('#lc-agenda [data-calendar-source=personal]').count(),1);
   await page.locator('#lc-category-filter').selectOption('family');
   await tap('#lc-agenda [data-calendar-source="family-plan"]');
   assert.match(await page.locator('#lc-family-body').innerText(),/Согласиться/);
   await tap('#lc-family-body .family-phone-accept');
   assert.ok((await state()).familyPlans.plans[0].accepted.includes(who));
   assert.equal((await state()).calendar.events.length,1);
   await tap('#lc-family-back');await tap('[data-lc-view=week]');await tap('[data-lc-view=month]');await tap('[data-lc-view=day]');
   await layout();await page.screenshot({path:out+'/'+n+'-calendar.png'});
   await page.reload();await page.waitForFunction(()=>window.testReady);await tap('#open');
   assert.ok((await state()).familyPlans.plans[0].accepted.includes(who));
   await tap('#lc-agenda [data-calendar-source="family-plan"]');await tap('#lc-family-body .family-phone-withdraw');
   assert.equal((await state()).familyPlans.history[0].status,'cancelled');
   await tap('#lc-family-back');assert.match(await page.locator('#lc-agenda').innerText(),/Отменён/);
   await layout();assert.deepEqual(row.errors,[]);row.status='PASS';
  }catch(e){row.status='FAIL';row.error=String(e.stack||e);throw e;}finally{saveReport();await ctx.close();}
 }
}finally{await browser.close();saveReport();}
