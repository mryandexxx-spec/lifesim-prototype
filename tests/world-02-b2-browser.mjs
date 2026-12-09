/** Native running tick in assembled WebKit, both save modes, real touch.
 * Start immediately before a weekly bill boundary; no production QA mutation. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_READ_SHA);
const key=SAVE_KEY,bound=key+'.population-v1';
const read=p=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
const browser=await webkit.launch(),errors=[];
let root=newHousehold('2026-11-26');
root.minutes=7*1440-.15;root.otherSim.minutes=root.minutes;
root=loadHousehold(JSON.parse(JSON.stringify(root)));
setHouseholdAutonomy(root,false);
// V1 loading resumes time; seed canonical unpaused bytes, then use the existing
// explicit browser QA pause boundary. Do not feed a noncanonical paused V1
// transport into the strict migration reader.
root=loadHousehold(JSON.parse(JSON.stringify(root)));
assert.equal(root.paused,false);assert.equal(root.otherSim.paused,false);
assert.deepEqual(loadHousehold(JSON.parse(JSON.stringify(root))),root);
assert.equal(root.householdBills.lastIssuedCycle,0);
const source=JSON.stringify(root),mem=new Map([[key,source]]);
const storage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
const session=openIndependentStorageSession(storage,key,bound);
assert.equal(session.status,'ready',session.reason);assert.equal(session.write().ok,true);
const envelope=mem.get(bound);
async function tap(p){
 const before=await p.evaluate(()=>window.__b2Touches);
 await p.locator('#pause-btn').tap();
 assert.ok(await p.evaluate(n=>window.__b2Touches>n,before));
}
try{
 for(const mode of ['v1','bound']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await ctx.addInitScript(({key,bound,source,envelope,mode,tour})=>{
    if(location.protocol!=='http:'||window.top!==window)return;
    if(localStorage.getItem(key)===null){localStorage.setItem(key,source);if(mode==='bound')localStorage.setItem(bound,envelope);}
    localStorage.setItem(tour,'done');window.__b2Touches=0;
    document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__b2Touches++;},true);
   },{key,bound,source,envelope,mode,tour:UI_TOUR_STORAGE_KEY});
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
   await p.goto('http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
   await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
   await p.waitForFunction(()=>window.__LifeSimWorldReadQA?.status().ready===true,null,{timeout:20000});
   assert.equal(await p.evaluate(()=>__LifeSimWorldReadQA.status().locked),false);
   const before=await read(p);
   assert.equal(before.paused,true);assert.equal(before.householdBills.lastIssuedCycle,0);
   await tap(p);
   await p.waitForFunction(start=>{const r=JSON.parse(__LifeSimWorldReadQA.rootBytes());return !r.paused&&r.minutes>=start+1.2;},before.minutes,{timeout:30000});
   await tap(p);
   const after=await read(p);assert.equal(after.paused,true);
   const steps=(after.minutes-before.minutes)/.30;
   assert.ok(steps>=4-1e-6&&Math.abs(steps-Math.round(steps))<1e-6);
   const actors=mode==='bound'?Object.values(after.people).map(row=>row.actor):[after,after.otherSim];
   assert.equal(actors.length,2);
   for(const a of actors)assert.ok(Math.abs(a.minutes-after.minutes)<1e-6);
   assert.equal(after.householdBills.lastIssuedCycle,1);
   assert.equal(after.shop.credits,before.shop.credits);
   await p.waitForTimeout(800);
   assert.equal((await read(p)).minutes,after.minutes,'paused clock');
   const saved=await p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
   if(mode==='bound'){
    assert.equal(saved[0],source);
    const m=new Map([[key,saved[0]],[bound,saved[1]]]);
    const opened=openIndependentStorageSession({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)},key,bound);
    assert.equal(opened.status,'ready',opened.reason);assert.equal(opened.root.householdBills.lastIssuedCycle,1);
   }else assert.equal(JSON.parse(saved[0]).householdBills.lastIssuedCycle,1);
   console.log('WORLD_B2_RUNNING_TOUCH_PASS',JSON.stringify({head,mode,webkit:browser.version(),steps:Math.round(steps),singleClock:true,paused:true,bill:true,durable:true}));
  }finally{await ctx.close();}
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
