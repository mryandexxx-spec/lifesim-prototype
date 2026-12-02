/** Actual native game, native registry and trusted touches. No device claim. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {webkit,chromium} from 'playwright';
const seed=JSON.parse(readFileSync('seed.json','utf8')),report=[];
const engine=process.argv[2]||'webkit',launcher=engine==='chromium'?chromium:webkit;
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.UX3_EXPECTED_SHA)assert.equal(sha,process.env.UX3_EXPECTED_SHA);
mkdirSync('artifacts/ux3-r91',{recursive:true});
const browser=await launcher.launch(engine==='chromium'?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}:{});
try{
 for(const [width,height] of [[390,844],[320,568]]){
  const c={width,height,engine,steps:[],errors:[]};report.push(c);
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await ctx.addInitScript(s=>{if(localStorage.getItem(s.key)===null)localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done');window.r91Touches=0;document.addEventListener('touchstart',()=>window.r91Touches++,true);},seed);
   const p=await ctx.newPage();p.on('pageerror',e=>c.errors.push(e.message));p.on('crash',()=>c.errors.push('crash'));
   let confirm=true;p.on('dialog',d=>confirm?d.accept():d.dismiss());
   const tap=async sel=>{const l=p.locator(sel);await l.waitFor({state:'visible',timeout:15000});const b=await l.boundingBox();assert.ok(b&&b.width>=44&&b.height>=44,sel+' target '+JSON.stringify(b));const t=await p.evaluate(()=>r91Touches);await l.tap();assert.ok(await p.evaluate(()=>r91Touches)>t,sel+' trusted touch');c.steps.push(sel);};
   const status=()=>p.evaluate(()=>window.__LifeSimMOBR4QA.status());
   const ready=async n=>{await p.locator('#loading').waitFor({state:'hidden',timeout:100000});await p.waitForFunction(n=>window.__LifeSimMOBR4QA?.status().ready&&window.__LifeSimMOBR4QA.status().residents.length===n,n,{timeout:30000});};
   const shot=label=>p.screenshot({path:'artifacts/ux3-r91/'+engine+'-'+width+'-'+label+'.png',timeout:15000});
   try{
   await p.goto('http://127.0.0.1:8765/?mob=qa&ux3=r91',{waitUntil:'domcontentloaded'});await ready(4);
   if(!(await status()).paused)await tap('#pause-btn');
   await p.waitForFunction(()=>window.__LifeSimMOBR4QA.status().paused);
   const initial=await status();assert.equal(initial.residents.length,4);assert.ok(initial.paused);
   await shot('compact');
   const visible=()=>p.evaluate(()=>[...document.querySelectorAll('#dashboard .resident-switch button')].filter(e=>e.getClientRects().length).map(b=>b.id));
   assert.equal((await visible()).length,4);
   const geometry=()=>p.evaluate(()=>{const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}};return {hud:r('#dashboard'),nav:r('.life-nav'),active:r('#dashboard .resident-switch button[aria-pressed=true]'),date:r('#calendar-anchor-toggle'),overflow:document.documentElement.scrollWidth>innerWidth+1}});
   const compact=await geometry();c.compact=compact;assert.equal(compact.hud.h,64);assert.ok(!compact.overflow);assert.ok(Math.abs(compact.active.y-compact.date.y)<=2);
   await tap('#hud-toggle');assert.equal(await p.locator('#dashboard').getAttribute('data-collapsed'),'false');
   await p.locator('#r91-close-needs').waitFor({state:'visible'});
   const full=await geometry();c.full=full;await shot('full');assert.deepEqual(full.hud,compact.hud);assert.deepEqual(full.nav,compact.nav);
   await tap('#pick-'+seed.ids[0]);assert.equal((await status()).selected,seed.ids[0]);assert.equal(await p.locator('#dashboard').getAttribute('data-collapsed'),'false');assert.ok(await p.locator('#cas-resident-details').isHidden());
   await tap('#r91-mood');await p.locator('#insight-panel').waitFor({state:'visible'});assert.ok(await p.locator('#r91-close-needs').isHidden());await tap('#insight-close');
   await p.locator('#r91-close-needs').waitFor({state:'visible'});assert.equal(await p.locator('#dashboard').getAttribute('data-collapsed'),'false');await tap('#r91-close-needs');
   await tap('#r91-next');assert.equal(await p.locator('#r91-next').getAttribute('aria-expanded'),'true');await tap('#r91-next');
   await tap('#plan-peek');await p.locator('#queue-panel').waitFor({state:'visible'});await tap('#queue-close');
   await tap('#view-toggle');await tap('#menu-cas-create-btn');await p.locator('#cas-create-dialog[open]').waitFor();await shot('registry');
   await tap('.r91-registry-filters summary');await p.locator('#cas-registry-filter').selectOption('unassigned');assert.ok(await p.locator('#cas-admit-'+seed.drafts[0]).isDisabled());
   await p.locator('#cas-registry-search').fill('Библиотека 22');assert.equal(await p.locator('.cas-registry-list .cas-list-row').count(),1);await shot('waiting');
   const before=await status();await tap('#cas-profile-'+seed.drafts.at(-1));assert.equal((await status()).selected,before.selected);await tap('#cas-back');
   assert.equal(await p.locator('#cas-registry-search').inputValue(),'Библиотека 22');
   confirm=false;await tap('#cas-delete-'+seed.drafts.at(-1));confirm=true;assert.equal((await status()).directory.length,before.directory.length);
   await tap('#cas-create-dialog .cas-head button');
   await p.screenshot({path:'artifacts/ux3-r91/'+engine+'-'+width+'.png'});
   // Real native residence transfer and reload; no duplicate actor or waiting portrait.
   await tap('#view-toggle');await tap('#menu-cas-create-btn');await tap('.r91-registry-filters summary');await p.locator('#cas-registry-filter').selectOption('resident');
   const evicted=seed.ids[0];await Promise.all([p.waitForNavigation({waitUntil:'domcontentloaded',timeout:90000}),tap('#cas-evict-'+evicted)]);await ready(3);
   const moved=await status();assert.ok(!moved.residents.includes(evicted));assert.ok(moved.selected!==evicted);assert.ok(!(await visible()).includes('pick-'+evicted));assert.equal(moved.directory.find(r=>r.id===evicted).status,'unhoused');
   await shot('after-eviction');assert.deepEqual(c.errors,[]);c.pass=true;
   }catch(error){c.failure=String(error?.stack||error);try{c.lastStatus=await status()}catch{}try{await shot('failure')}catch{}throw error;}
  }finally{await ctx.close();writeFileSync('artifacts/ux3-r91/report-'+engine+'.json',JSON.stringify({sha,report},null,2));}
 }
}finally{await browser.close();}
console.log('UX3_R91_NATIVE_PASS',engine,report.length);
