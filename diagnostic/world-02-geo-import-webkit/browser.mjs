import assert from 'node:assert/strict';
import {webkit} from 'playwright';
import {newHousehold} from '../../src/household.js';
import {SAVE_KEY} from '../../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../../src/ui-onboarding.js';
const seed=newHousehold('2026-11-21');
seed.paused=true;seed.otherSim.paused=true;seed.autonomy.enabled=false;seed.otherSim.autonomy.enabled=false;
const url='http://127.0.0.1:8765';
const browser=await webkit.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
 for(const first of ['lot-surface','navigation']){
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/geo-import-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><title>Native module check</title>'}));
  await page.goto(url+'/geo-import-fixture');
  const result=await page.evaluate(async first=>{
   await import('/src/'+first+'.js');
   const {newHousehold}=await import('/src/household.js'),{findPath,isClearLine,isWalkable}=await import('/src/navigation.js');
   const {ACTIONS,newGame}=await import('/src/simulation.js');
   const {outdoorCellAt}=await import('/src/lot-surface.js');
   const dest=Object.entries(ACTIONS).filter(([id])=>id!=='hobby'&&id!=='music').map(([,a])=>({x:a.location[0],z:a.location[1]}));
   function valid(start,end,w){const path=findPath(start,end,w);if(!path?.length)return false;let prev=start;for(const p of path){if(!isClearLine(prev,p,w))return false;prev=p;}return prev.x===end.x&&prev.z===end.z;}
   let count=0;for(const a of dest){if(!valid(newGame().position,a))throw Error('legacy initial route');count++;for(const b of dest)if(a!==b){if(!valid(a,b))throw Error('legacy item route');count++;}}
   const root=newHousehold('2026-11-21'),end={x:19,z:6};
   if(!valid(root.position,end,root.world)||!valid(end,root.position,root.world))throw Error('dynamic starter route');
   const base=outdoorCellAt(18.25,8.25);
   root.world.outdoors={...root.world.outdoors,revision:1,pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>base+Math.floor(i/4)*64+i%4)}]};
   if(isWalkable(18.75,8.75,root.world))throw Error('water walkable');
   if(!valid({x:17.5,z:8.75},{x:20.75,z:8.75},root.world))throw Error('dry pool detour');
   return {first,count,dynamicRoutes:3};
  },first);
  assert.equal(result.count,400);assert.deepEqual(errors,[]);console.log(JSON.stringify({kind:'webkit-entry-and-routes',...result}));await page.close();
 }
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('crash',()=>errors.push('renderer crash'));
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:85000});
 const canvas=page.locator('#game-canvas');await canvas.waitFor({state:'visible',timeout:15000});
 assert.ok((await canvas.screenshot()).length>2000);
 assert.equal(await page.evaluate(async()=>{const {Application}=await import('playcanvas');return Boolean(Application.getApplication()?.graphicsDevice?.canvas);}),true);
 await page.locator('#pick-mira').tap();assert.equal(await page.locator('#pick-mira').getAttribute('aria-pressed'),'true');
 await page.locator('#pick-alex').tap();assert.equal(await page.locator('#pick-alex').getAttribute('aria-pressed'),'true');
 assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).version,SAVE_KEY),1);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({kind:'webkit-game-boot',boot:true,touch:true,saveVersion:1,physicalDevice:false}));await ctx.close();
}finally{await browser.close();}
