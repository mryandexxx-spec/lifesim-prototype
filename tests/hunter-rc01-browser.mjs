/** Real native RC01 touch path; no synthetic command endpoint. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium,webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {careerDefinition} from '../src/career-catalog.js';
import {submitCareerApplication} from '../src/career-recruitment.js';
import {appendNotification} from '../src/notification-history.js';
import {residentDisplayName} from '../src/resident-hud.js';
const engine=process.argv[2];assert.ok(['chromium','webkit'].includes(engine));
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),process.env.HUNTER_EXPECTED_SHA);
const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));setHouseholdAutonomy(seed,false);
const key=SAVE_KEY,bound=key+'.population-v1',raw=JSON.stringify(seed),map=new Map([[key,raw]]);
const initial=openIndependentStorageSession({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},key,bound);
assert.equal(initial.status,'ready',initial.reason);assert.equal(initial.write().ok,true);
const checkpoint=map.get(bound),sha=s=>createHash('sha256').update(s).digest('hex');
console.log('RC01 browser fixture SHA256',sha(raw),sha(checkpoint));
const dir='artifacts/hunter-rc01';mkdirSync(dir,{recursive:true});
const browser=await ({chromium,webkit}[engine]).launch(engine==='chromium'?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}:{});const results=[];
const url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
const button='[data-career-submit="editorial"]';
const state=p=>p.evaluate(()=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()));
const domain=r=>({recruitmentSystem:r.recruitmentSystem,notificationHistory:r.notificationHistory});
const disk=(bytes,mode)=>mode==='bound'?JSON.parse(JSON.parse(bytes).checkpoint).layout.shared:JSON.parse(bytes);
async function tap(p,locator){const n=await p.evaluate(()=>window.__rcTaps);await locator.tap();assert.ok(await p.evaluate(n=>window.__rcTaps>n,n));}
async function boot(mode,width,height){
 const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await c.addInitScript(s=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  if(!sessionStorage.getItem('rc01-seeded')){localStorage.setItem(s.key,s.raw);if(s.checkpoint)localStorage.setItem(s.bound,s.checkpoint);sessionStorage.setItem('rc01-seeded','1');}
  localStorage.setItem(s.tour,'done');window.__rcTaps=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__rcTaps++;},true);
 },{key,bound,raw,checkpoint:mode==='bound'?checkpoint:null,tour:UI_TOUR_STORAGE_KEY});
 const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p);
 return {c,p,errors};
}
async function ready(p){
 await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
 const s=await p.evaluate(()=>window.__LifeSimWorldReadQA.status());assert.ok(s.ready&&s.adopted&&!s.locked,JSON.stringify(s));
 if(!(await state(p)).paused)await tap(p,p.locator('#pause-btn'));
 assert.equal((await state(p)).paused,true);
 assert.equal(await p.evaluate(async()=>Boolean((await import('playcanvas')).Application.getApplication()?.graphicsDevice?.canvas)),true);
}
async function openOffer(p){
 await tap(p,p.locator('#career-phone-toggle'));
 await tap(p,p.locator('[data-phone-app="work"]'));
 const offer=p.locator('.career-phone-list .career-phone-card').filter({hasText:careerDefinition('editorial').title});
 await tap(p,offer);await p.locator(button).waitFor({state:'visible'});
}
async function arm(p,mode,fault){
 await p.evaluate(({key,bound,mode,fault,button})=>{
  const listener=e=>{
   if(!e.target.closest?.(button))return;
   document.removeEventListener('click',listener,true);
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem,selected=mode==='bound'?bound:key;
   const snapshot=()=>({live:JSON.parse(window.__LifeSimWorldReadQA.rootBytes()),source:get.call(localStorage,key),stored:get.call(localStorage,selected)});
   const before=snapshot();let writes=0,attempted=false;
   Storage.prototype.getItem=function(k){if(this===localStorage&&k===selected&&attempted&&fault==='denied')throw Error('QA readback denied');return get.call(this,k);};
   Storage.prototype.setItem=function(k,v){
    if(this!==localStorage||k!==selected)return set.call(this,k,v);
    writes++;attempted=true;
    if(fault==='quota')throw new DOMException('QA quota','QuotaExceededError');
    if(fault==='noop')return;
    set.call(this,k,v);if(fault==='after-throw')throw Error('QA after write');
   };
   queueMicrotask(()=>{Storage.prototype.getItem=get;Storage.prototype.setItem=set;window.__rcResult={before,after:snapshot(),writes};});
  };
  window.__rcResult=null;document.addEventListener('click',listener,true);
 },{key,bound,mode,fault,button});
}
async function submit(p,mode,fault){await arm(p,mode,fault);await tap(p,p.locator(button));await p.waitForFunction(()=>window.__rcResult!==null);return p.evaluate(()=>window.__rcResult);}
try{
 for(const [width,height] of [[390,844],[320,568]])for(const mode of ['v1','bound']){
  const {c,p,errors}=await boot(mode,width,height),label=mode+'-'+width;
  try{
   await openOffer(p);
   const denied=await submit(p,mode,'quota');assert.equal(denied.writes,1);
   assert.deepEqual(domain(denied.after.live),domain(denied.before.live));assert.equal(denied.after.stored,denied.before.stored);
   assert.equal(await p.locator(button).isVisible(),true);assert.match(await p.locator('#toast').innerText(),/Недостаточно места/);
   const stale=await p.locator(button).elementHandle();
   const accepted=await submit(p,mode,'none');assert.equal(accepted.writes,1);
   const expected=accepted.before.live;
   // For bound data use the real persisted runtime as the structural oracle;
   // application fields and notice are independently checked in both modes.
   const owner=accepted.after.live.recruitmentSystem.byResident.alex;
   assert.equal(owner.careerId,'editorial');assert.equal(owner.phase,'waiting_reply');assert.equal(owner.unread,false);
   assert.equal(owner.appliedAt,expected.minutes);assert.equal(owner.replyDueAt,Math.ceil(expected.minutes+360));
   assert.equal(accepted.after.live.recruitmentSystem.nextApplicationId,expected.recruitmentSystem.nextApplicationId+1);
   const message='Алекс: отклик отправлен · '+careerDefinition('editorial').title;
   assert.equal(accepted.after.live.notificationHistory.entries.at(-1).message,message);
   assert.deepEqual(domain(accepted.after.live),domain(disk(accepted.after.stored,mode)));
   if(mode==='v1'){
    const oracle=JSON.parse(JSON.stringify(expected));assert.equal(submitCareerApplication(oracle,'alex','editorial').ok,true);assert.ok(appendNotification(oracle,message));
    assert.deepEqual(accepted.after.live.recruitmentSystem,oracle.recruitmentSystem);
   }else assert.equal(accepted.after.source,accepted.before.source);
   assert.equal(await p.locator(button).count(),0);
   const beforeReplay=domain(await state(p));await stale.evaluate(el=>el.click());await stale.dispose();
   assert.deepEqual(domain(await state(p)),beforeReplay);
   await p.screenshot({path:dir+'/'+label+'.png'});
   await p.reload({waitUntil:'domcontentloaded'});await ready(p);
   assert.deepEqual((await state(p)).recruitmentSystem.byResident.alex,owner);
   assert.deepEqual(errors,[]);results.push({label,quotaWrites:denied.writes,successWrites:accepted.writes,staleReplay:'unchanged',reload:'pass'});
   console.log('RC01_NATIVE_PASS',JSON.stringify(results.at(-1)));
  }finally{await c.close();}
 }
}finally{writeFileSync(dir+'/report.json',JSON.stringify({engine,head:process.env.HUNTER_EXPECTED_SHA,results},null,2));await browser.close();}
