import assert from 'node:assert/strict';
import {webkit} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const out='artifacts/world-01';mkdirSync(out,{recursive:true});
const report={sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'isolated native GLB container lifecycle and semantic SVG; not integrated city',physicalIPhone:false,status:'OPEN',switches:[],errors:[],map:[]};
const flush=()=>writeFileSync(out+'/lifecycle.json',JSON.stringify(report,null,2));
const browser=await webkit.launch({headless:true});
try{
 for(const [width,height] of [[390,844],[320,568]]){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const page=await ctx.newPage(),net=[];page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(r.url().includes('.glb'))net.push(r.url())});
  await ctx.addInitScript(()=>{localStorage.setItem('lifesim.room01.v1','diagnostic-sentinel');window.trusted=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.trusted++},{capture:true});});
  await page.goto('http://127.0.0.1:8765/diagnostic/world-01/lifecycle.html');await page.waitForFunction(()=>!!window.worldProbe);
  const config=await page.evaluate(()=>({version:worldProbe.version,baseline:worldProbe.baseline,home:worldProbe.home,held:worldProbe.held,sku:worldProbe.sku}));
  assert.equal(config.version,'2.24.1');assert.equal(net.length,0,'no absent asset preload');
  const read=()=>page.evaluate(()=>worldProbe.state());
  const tap=async(sel)=>{const prev=await page.evaluate(()=>window.trusted);await page.locator(sel).tap();assert.ok(await page.evaluate(()=>window.trusted)>prev,'trusted touch');};
  await tap('[data-lot="'+config.held+'"]');assert.equal((await read()).selection,config.held);
  await tap('#back');assert.equal((await read()).selection,config.home);
  await tap('#close-road');await tap('[data-lot="'+config.held+'"]');assert.equal((await read()).selection,config.home);assert.match(await page.locator('#status').textContent(),/недоступен/);
  const layout=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,vw:innerWidth,vh:innerHeight}));assert.ok(layout.w<=layout.vw+2&&layout.h<=layout.vh+2,JSON.stringify(layout));report.map.push({width,height,layout,held:config.held,status:'PASS'});
  if(width===390){
   const stage=(lot,key,opts={})=>page.evaluate(({lot,key,opts})=>worldProbe.stage(lot,key,opts),{lot,key,opts});
   const first=await stage(config.home,config.sku[0]);assert.ok(first.ok,JSON.stringify(first));const initial=await read();assert.equal(initial.active,config.home);
   await page.waitForFunction(()=>worldProbe.state().drawCalls>0);
   const failed=await stage(config.held,config.sku[1],{missing:true});assert.equal(failed.reason,'load-failed');assert.equal((await read()).active,config.home);
   await page.evaluate(({lot,key})=>{window.lateResult=worldProbe.stage(lot,key,{hold:true});},{lot:config.held,key:config.sku[1]});
   await page.waitForFunction(()=>worldProbe.waits().length===1);assert.equal((await read()).active,config.home);
   const token=await page.evaluate(()=>worldProbe.waits()[0]);const fresh=await stage(config.home,config.sku[0]);assert.ok(fresh.ok,JSON.stringify(fresh));
   assert.ok(await page.evaluate(t=>worldProbe.release(t),token));assert.equal((await page.evaluate(()=>window.lateResult)).reason,'stale');assert.equal((await read()).active,config.home);
   for(let i=0;i<20;i++){const lot=i%2?config.home:config.held,key=config.sku[i%2];const row=await stage(lot,key);assert.ok(row.ok,JSON.stringify(row));const s=await read();assert.equal(s.active,lot);assert.equal(s.inFlight,0);assert.equal(s.roots,config.baseline.roots+1);report.switches.push({...row,assets:s.assets,roots:s.roots});flush();}
   await page.screenshot({path:out+'/lifecycle-390.png'});
   await page.evaluate(()=>worldProbe.clear());const final=await read();assert.equal(final.active,null);assert.equal(final.inFlight,0);assert.equal(final.roots,config.baseline.roots);assert.equal(final.assets,config.baseline.assets,'native asset registry returns to original');
   report.lifecycle={baseline:config.baseline,initial,final,networkGLBRequests:net.length,failed,stale:'PASS'};
  }else await page.screenshot({path:out+'/map-320.png'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('lifesim.room01.v1')),'diagnostic-sentinel');await ctx.close();
 }
 assert.deepEqual(report.errors,[]);report.status='PASS';console.log('WORLD_LIFECYCLE '+JSON.stringify(report));
}catch(e){report.status='FAIL';report.error=String(e.stack||e);console.log('WORLD_LIFECYCLE_ERROR '+JSON.stringify(report));throw e;}finally{await browser.close();flush();}
