/** Isolated real-browser WORLD-03 C2 qualification. Run against an HTTP
 * server serving this exact candidate with its pinned PlayCanvas vendor.
 * Never writes a user's profile; all storage is in a new browser context.
 * No physical iPhone claim. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {webkit,chromium} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {parseCityEnvelope} from '../src/city/persisted-state.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
const engine=process.env.WORLD03_ENGINE??'webkit',base=process.env.WORLD03_URL??'http://127.0.0.1:8765/';
const type=engine==='webkit'?webkit:chromium,dir='artifacts/world03-c2-'+engine;
mkdirSync(dir,{recursive:true});
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const tree=execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();
assert.equal(head,process.env.WORLD03_SHA??head);
const report={engine,head,tree,physicalDevice:false,checks:[],errors:[]};
const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));
setHouseholdAutonomy(seed,false);
const raw=JSON.stringify(seed),top=createNeighborhoodTopology(),bound=SAVE_KEY+'.population-v1';
assert.equal(top.ok,true);
// Start from the exact selected city1 checkpoint, not a synthetic city2 save.
const fixture=new Map([[SAVE_KEY,raw]]);
const storage={getItem:k=>fixture.get(k)??null,setItem:(k,v)=>fixture.set(k,v)};
const initial=openIndependentStorageSession(storage,SAVE_KEY,bound);
assert.equal(initial.status,'ready',initial.reason);assert.equal(initial.write().ok,true);
const checkpoint=storage.getItem(bound);
assert.equal(JSON.parse(checkpoint).schema,1);
const browser=await type.launch({headless:true,...(engine==='chromium'?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}: {})});
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
try{
 await context.addInitScript(({key,bound,raw,checkpoint,tour})=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  if(!sessionStorage.getItem('world03-seeded')){localStorage.setItem(key,raw);localStorage.setItem(bound,checkpoint);sessionStorage.setItem('world03-seeded','1');}
  localStorage.setItem(tour,'done');window.__world03TrustedTaps=0;
  document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__world03TrustedTaps++;},true);
 },{key:SAVE_KEY,bound,raw,checkpoint,tour:UI_TOUR_STORAGE_KEY});
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('crash',()=>report.errors.push('renderer crash'));
 const url=new URL(base);url.searchParams.set('furniture','qa');url.searchParams.set('world03','qa');url.searchParams.set('garden-start-paused','1');
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 const ready=()=>page.waitForFunction(()=>window.__LifeSimWorld03QA?.observe().ready===true&&document.getElementById('loading')?.hidden===true,null,{timeout:120000});
 const observe=()=>page.evaluate(()=>window.__LifeSimWorld03QA.observe());
 const tap=async selector=>{const before=await page.evaluate(()=>window.__world03TrustedTaps);await page.locator(selector).tap();assert.ok(await page.evaluate(n=>window.__world03TrustedTaps>n,before),'trusted touch '+selector);};
 const stored=async()=>{const pair=await page.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key:SAVE_KEY,bound});
  assert.equal(pair[0],raw);const parsed=parseCityEnvelope(pair[1],top.catalog,top.mapping,undefined,top.spatial);assert.equal(parsed.ok,true,parsed.reason);return parsed.root;};
 const openMap=async()=>{await tap('#view-toggle');await tap('#menu-world03-map');await page.locator('#world03-map[open]').waitFor();};
 const pause=async()=>{if(!(await observe()).manualPause)await tap('#pause-btn');};
 const resume=async()=>{if((await observe()).manualPause)await tap('#pause-btn');};
 const select=lot=>tap('#world03-map [data-lot-id="'+lot+'"]');
 const locate=(state,id='alex')=>state.residents.find(r=>r.id===id);
 await ready();await stored();assert.equal((await observe()).scene.key,'home');report.checks.push('actual QA city2 boot and strict durable source');
 await resume();await openMap();const paused=await observe();
 assert.equal(paused.mapPause,true);assert.equal(paused.manualPause,false);
 await page.waitForTimeout(1200);assert.equal((await observe()).minutes,paused.minutes);
 await tap('.world03-map-close');
 assert.equal((await observe()).mapPause,false);
 await page.waitForFunction(m=>window.__LifeSimWorld03QA.observe().minutes>m,paused.minutes);
 await pause();await openMap();await tap('.world03-map-close');assert.equal((await observe()).manualPause,true);
 report.checks.push('modal pause separate from native manual pause');
 await openMap();await select('sage-cottage');assert.equal(await page.locator('#world03-go').isEnabled(),true);
 await page.locator('#world03-map').screenshot({path:dir+'/map.png'});
 await tap('#world03-go');assert.equal((await observe()).manualPause,true);await stored();
 await tap('#speed-btn');await resume();
 await page.waitForFunction(()=>window.__LifeSimWorld03QA.observe().residents.some(r=>r.id==='alex'&&r.place.kind==='street'),null,{timeout:90000});
 const street=await observe();assert.equal(street.scene.key,'street');assert.equal(locate(street,'mira').place.lotId,top.mapping.lotId);
 await page.locator('#game-canvas').screenshot({path:dir+'/street.png'});
 await pause();const streetRoot=await stored();assert.equal(streetRoot.people.alex.actor.place.kind,'street');
 await page.reload({waitUntil:'domcontentloaded'});await ready();
 assert.equal(locate(await observe()).place.kind,'street');assert.equal((await observe()).scene.key,'street');
 report.checks.push('physical street handoff, home resident stays home, actual reload');
 await resume();
 await page.waitForFunction(()=>window.__LifeSimWorld03QA.observe().residents.some(r=>r.id==='alex'&&r.place.lotId==='sage-cottage'&&r.action===null),null,{timeout:120000});
 await pause();const arrived=await observe();assert.equal(arrived.scene.key,'lot:sage-cottage');assert.equal(arrived.scene.interiors,1);assert.equal(arrived.visualFault,false);
 await page.locator('#game-canvas').screenshot({path:dir+'/interior.png'});
 await openMap();await select(top.mapping.lotId);assert.equal(await page.locator('#world03-go').isEnabled(),true);await tap('#world03-go');await resume();
 await page.waitForFunction(home=>window.__LifeSimWorld03QA.observe().residents.some(r=>r.id==='alex'&&r.place.lotId===home&&r.action===null),top.mapping.lotId,{timeout:150000});
 await pause();const returned=await observe();assert.equal(returned.scene.key,'home');assert.equal(returned.scene.interiors,0);assert.equal(returned.locked,false);assert.equal(returned.visualFault,false);
 await stored();assert.deepEqual(report.errors,[]);report.checks.push('empty interior visit and physical return; released preview; no browser exceptions');
 report.ok=true;
}catch(error){report.failure=String(error?.stack??error);const page=context.pages().at(-1);if(page){try{report.last=await page.evaluate(()=>window.__LifeSimWorld03QA?.observe()??{loading:document.getElementById('loading')?.textContent});await page.screenshot({path:dir+'/failure.png',timeout:5000});}catch{}}throw error;
}finally{writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await context.close();await browser.close();}
