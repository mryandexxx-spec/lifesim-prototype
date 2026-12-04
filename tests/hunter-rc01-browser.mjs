/** Real native RC01 touch path; no synthetic command endpoint. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium,webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy,chooseResidentAction,advanceHouseholdRuntime} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {careerDefinition} from '../src/career-catalog.js';
import {submitCareerApplication,progressCareerRecruitment,startCareerInterview,answerCareerInterview,markRecruitmentRead} from '../src/career-recruitment.js';
import {appendNotification} from '../src/notification-history.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {residentDisplayName} from '../src/resident-hud.js';
import {activeResidenceIds,savedResidentActor} from '../src/resident-registry.js';
import {biographyFactKeys,BIOGRAPHY_DEFINITIONS} from '../src/life-biography.js';
import {startPhoneCall} from '../src/phone-calls.js';
import {hireCareer,separateCareer} from '../src/career-state.js';
import {enqueueAction} from '../src/action-queue.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {requestCareerDeparture} from '../src/career-work.js';
const engine=process.argv[2];assert.ok(['chromium','webkit'].includes(engine));
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),process.env.HUNTER_EXPECTED_SHA);
const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));setHouseholdAutonomy(seed,false);
const key=SAVE_KEY,bound=key+'.population-v1',raw=JSON.stringify(seed),map=new Map([[key,raw]]);
const initial=openIndependentStorageSession({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},key,bound);
assert.equal(initial.status,'ready',initial.reason);assert.equal(initial.write().ok,true);
const checkpoint=map.get(bound),sha=s=>createHash('sha256').update(s).digest('hex');
console.log('RC01 browser fixture SHA256',sha(raw),sha(checkpoint));
const copy=x=>JSON.parse(JSON.stringify(x));
function fourFixture(){
 let root=loadHousehold(copy(newHousehold('2026-11-21')));const ids=[];
 for(const name of ['Тест Один','Тест Два']){
  const created=proposeCharacterCreation(root,{identity:{firstName:name,lastName:'Семья',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
   appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
  assert.equal(created.ok,true,created.reason);
  const admitted=proposeResidentAdmission(created.root,created.id);
  assert.equal(admitted.ok,true,admitted.reason);root=admitted.root;ids.push(created.id);
 }
 setHouseholdAutonomy(root,false);
 assert.ok(enqueueAction(root.actionQueues,'mira',{type:'move',x:root.otherSim.position.x,z:root.otherSim.position.z}));
 for(let i=0;i<100;i++)assert.ok(appendNotification(root,'RC01 fixture notice '+i));
 root=loadHousehold(copy(root));assert.equal(activeResidenceIds(root).length,4);
 assert.equal(root.notificationHistory.entries.length,100);
 const source=JSON.stringify(root),mem=new Map([[key,source]]);
 const session=openIndependentStorageSession({getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)},key,bound);
 assert.equal(session.status,'ready',session.reason);assert.equal(session.write().ok,true);
 assert.equal(activeResidenceIds(session.root).length,4);
 return {raw:source,checkpoint:mem.get(bound),ids,names:Object.fromEntries(ids.map(id=>[id,residentDisplayName(root,id)]))};
}
const four=fourFixture();
function pack(root){
 root=loadHousehold(copy(root));const source=JSON.stringify(root),mem=new Map([[key,source]]);
 const session=openIndependentStorageSession({getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)},key,bound);
 assert.equal(session.status,'ready',session.reason);assert.equal(session.write().ok,true);
 return {raw:source,checkpoint:mem.get(bound)};
}
function dirtyFixture(){
 const root=loadHousehold(copy(newHousehold('2026-11-18')));setHouseholdAutonomy(root,false);
 assert.equal(submitCareerApplication(root,'alex','editorial').ok,true);
 const app=root.recruitmentSystem.byResident.alex;
 function advance(at){const before=root.minutes;root.minutes=at;root.otherSim.minutes=at;progressCareerRecruitment(root,before,at);}
 advance(app.replyDueAt);assert.equal(startCareerInterview(root,'alex').ok,true);
 for(const answer of ['verify','research','correct'])assert.equal(answerCareerInterview(root,'alex',answer).ok,true);
 advance(app.decisionDueAt);assert.equal(app.phase,'offer_ready');
 markRecruitmentRead(root,'alex');assert.deepEqual(biographyFactKeys(root),[]);
 const fixture=pack(root);console.log('RC01_DIRTY_FIXTURE',JSON.stringify({v1:sha(fixture.raw),bound:sha(fixture.checkpoint)}));return fixture;
}
function activeFixture(){
 const root=loadHousehold(JSON.parse(four.raw));root.paused=false;root.otherSim.paused=false;
 assert.equal(chooseResidentAction(root,'bed',false,'mira','home-bed-1'),true);
 const call=startPhoneCall(root,...four.ids);assert.equal(call.ok,true,call.reason);
 const fixture=pack(root);console.log('RC01_ACTIVE_FIXTURE',JSON.stringify({v1:sha(fixture.raw),bound:sha(fixture.checkpoint),callId:call.id}));return {...fixture,callId:call.id};
}
let dirtySeed,activeSeed;
console.log('RC01_FOUR_FIXTURE',JSON.stringify({v1:sha(four.raw),bound:sha(four.checkpoint),ids:four.ids,notices:100}));
const dir='artifacts/hunter-rc01';mkdirSync(dir,{recursive:true});
const browser=await ({chromium,webkit}[engine]).launch(engine==='chromium'?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}:{});const results=[];
const url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
const button='[data-career-submit="editorial"]';
const state=p=>p.evaluate(()=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()));
const domain=r=>({recruitmentSystem:r.recruitmentSystem,notificationHistory:r.notificationHistory});
const disk=(bytes,mode)=>mode==='bound'?JSON.parse(JSON.parse(bytes).checkpoint).layout.shared:JSON.parse(bytes);
async function tap(p,locator){const n=await p.evaluate(()=>window.__rcTaps);await locator.tap();assert.ok(await p.evaluate(n=>window.__rcTaps>n,n));}
async function boot(mode,width,height,fixture={raw,checkpoint}){
 const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await c.addInitScript(s=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  if(!localStorage.getItem('rc01-seeded')){localStorage.setItem(s.key,s.raw);if(s.checkpoint)localStorage.setItem(s.bound,s.checkpoint);localStorage.setItem('rc01-seeded','1');}
  window.__rcAtBoot={source:localStorage.getItem(s.key),stored:localStorage.getItem(s.selected)};
  localStorage.setItem(s.tour,'done');window.__rcWrites=0;const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){if(this===localStorage&&(k===s.key||k===s.bound))window.__rcWrites++;return set.call(this,k,v);};
  window.__rcTaps=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__rcTaps++;},true);
 },{key,bound,raw:fixture.raw,checkpoint:mode==='bound'?fixture.checkpoint:null,selected:mode==='bound'?bound:key,tour:UI_TOUR_STORAGE_KEY});
 const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('crash',()=>errors.push('page crash'));p.on('dialog',d=>d.accept());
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
 await tap(p,p.locator('[data-phone-app="work"]'));await tap(p,p.locator('[data-work-section="vacancies"]'));
 const offer=p.locator('.career-phone-list .career-phone-card').filter({hasText:careerDefinition('editorial').title});
 if(!await p.locator(button).isVisible())await tap(p,offer);await p.locator(button).waitFor({state:'visible'});
}
async function arm(p,mode,fault,selector=button){
 await p.evaluate(({key,bound,mode,fault,button})=>{
  const listener=e=>{
   if(!e.target.closest?.(button))return;
   document.removeEventListener('click',listener,true);
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem,selected=mode==='bound'?bound:key;
   const snapshot=()=>({live:JSON.parse(window.__LifeSimWorldReadQA.rootBytes()),source:get.call(localStorage,key),stored:get.call(localStorage,selected)});
   const before=snapshot();let writes=0,attempted=false,presentationFaults=0;
   const toast=document.querySelector('#toast'),replace=toast.replaceChildren;
   if(fault==='presentation')toast.replaceChildren=function(...args){
    if(attempted&&args.some(n=>(n?.textContent?.includes('отклик отправлен')||n?.textContent?.includes('идёт к выходу')))){presentationFaults++;throw Error('RC01 QA presentation exception');}
    return replace.apply(this,args);
   };
   Storage.prototype.getItem=function(k){if(this===localStorage&&k===selected&&attempted&&fault==='denied')throw Error('QA readback denied');return get.call(this,k);};
   Storage.prototype.setItem=function(k,v){
    if(this!==localStorage||k!==selected)return set.call(this,k,v);
    writes++;attempted=true;
    if(fault==='quota')throw new DOMException('QA quota','QuotaExceededError');
    if(fault==='noop')return;
    set.call(this,k,v);if(fault==='after-throw')throw Error('QA after write');
   };
   // Measure the actual synchronous click, not a later periodic save.
   window.addEventListener('click',()=>{Storage.prototype.getItem=get;Storage.prototype.setItem=set;if(fault==='presentation')delete toast.replaceChildren;window.__rcResult={before,after:snapshot(),writes,presentationFaults};},{once:true});
  };
  window.__rcResult=null;document.addEventListener('click',listener,true);
 },{key,bound,mode,fault,button:selector});
}
async function submit(p,mode,fault,selector=button){await arm(p,mode,fault,selector);await tap(p,p.locator(selector));await p.waitForFunction(()=>window.__rcResult!==null);return p.evaluate(()=>window.__rcResult);}
const status=p=>p.evaluate(()=>window.__LifeSimWorldReadQA.status());
const currentBytes=(p,mode)=>p.evaluate(({key,bound,mode})=>({source:localStorage.getItem(key),stored:localStorage.getItem(mode==='bound'?bound:key)}),{key,bound,mode});
async function pick(p,id,mode){
 const prior=await status(p);
 if(prior.hud!==id)await tap(p,p.locator('#pick-'+id));
 const after=await status(p);
 assert.equal(after.hud,id,'native phone owner is the HUD resident');
 assert.equal(after.selected,mode==='bound'||['alex','mira'].includes(id)?id:prior.selected,
  'legacy CAS HUD selection must not replace the legacy controlled actor');
 assert.equal(await p.locator('#pick-'+id).getAttribute('aria-pressed'),'true');
 console.log('RC01_OWNER_SELECTION',JSON.stringify({mode,hud:after.hud,selected:after.selected}));
}
function untouched(before,after){
 for(const k of ['careerSystem','actionQueues','shop','financialHistory','minutes','lifeBiography'])assert.deepEqual(after[k],before[k],k+' unexpectedly changed');
}
function expectedReceipt(before,id){
 const candidate=copy(before),rs=candidate.recruitmentSystem,prior=rs.nextApplicationId;
 assert.equal(rs.byResident[id],null);
 rs.nextApplicationId++;
 rs.byResident[id]={id:'a'+prior,residentId:id,careerId:'editorial',appliedAt:candidate.minutes,
  replyDueAt:Math.ceil(candidate.minutes+360),phase:'waiting_reply',unread:false,interview:null,decisionDueAt:null};
 assert.ok(appendNotification(candidate,four.names[id]+': отклик отправлен · '+careerDefinition('editorial').title));
 return domain(candidate);
}
async function replay(p,handle,mode,includeFresh=false){
 const before={domain:domain(await state(p)),bytes:await currentBytes(p,mode)};
 const writes=await handle.evaluate((el,{key,bound,button,includeFresh})=>{
  const set=Storage.prototype.setItem;let writes=0;
  Storage.prototype.setItem=function(k,v){if(this===localStorage&&(k===key||k===bound))writes++;return set.call(this,k,v);};
  let fresh=false;
  try{el.click();if(includeFresh){const control=document.querySelector(button);fresh=!!control;if(control)control.click();}}
  finally{Storage.prototype.setItem=set;}
  return {writes,fresh};
 },{key,bound,button,includeFresh});
 assert.equal(writes.writes,0);assert.deepEqual(domain(await state(p)),before.domain);assert.deepEqual(await currentBytes(p,mode),before.bytes);
 await handle.dispose();return writes;
}
async function reloadExact(p,bytes){
 await p.reload({waitUntil:'domcontentloaded'});await ready(p);
 assert.deepEqual(await p.evaluate(()=>window.__rcAtBoot),bytes);
}
async function uncertain(p,mode,id,fault){
 const retained=await p.locator(button).elementHandle(),result=await submit(p,mode,fault);
 assert.equal(result.writes,1);
 assert.deepEqual(domain(result.after.live),domain(result.before.live),'unconfirmed command must not adopt');
 untouched(result.before.live,result.after.live);
 const st=await status(p);assert.ok(st.locked);assert.equal(mode==='bound'?st.boundWriteUncertain:st.v1WriteUncertain,true);
 assert.ok(await p.locator('#save-uncertainty').isVisible());
 const expected=fault==='noop'?domain(result.before.live):expectedReceipt(result.before.live,id);
 if(fault==='noop')assert.equal(result.after.stored,result.before.stored);
 else assert.deepEqual(domain(disk(result.after.stored,mode)),expected);
 if(mode==='bound')assert.equal(result.after.source,result.before.source);
 const fenced=await replay(p,retained,mode,true);
 const bytes=await currentBytes(p,mode);
 await reloadExact(p,bytes);
 assert.deepEqual((await state(p)).recruitmentSystem,expected.recruitmentSystem);
 assert.equal((await status(p)).locked,false);
 return {fault,owner:id,writes:result.writes,fencedWrites:fenced.writes,freshControlPresent:fenced.fresh,stored:fault==='noop'?'unchanged':'committed',reload:'pass'};
}
async function deniedTab(p){
 await p.locator('#startup-retry').waitFor({timeout:30000});
 assert.match(await p.locator('.startup-error-details').innerText(),/save-lease-busy/);
 const st=await status(p);assert.equal(st.lease,false);assert.equal(st.adopted,false);assert.equal(st.ready,false);
 assert.equal(await p.evaluate(()=>window.__rcWrites),0);
}
async function leaseAndPresentation(mode){
 const {c,p,errors}=await boot(mode,390,844);
 const lease='lifesim:'+bound,held=q=>q.evaluate(name=>navigator.locks.request(name,{ifAvailable:true,mode:'exclusive'},lock=>Boolean(lock)),lease);
 try{
  assert.equal((await status(p)).lease,true);assert.equal(await held(p),false);
  await openOffer(p);
  const second=await c.newPage(),warnings=[];
  second.on('pageerror',e=>errors.push(e.message));second.on('crash',()=>errors.push('second page crash'));second.on('dialog',d=>d.accept());
  second.on('console',m=>{if(m.type()==='warning'&&m.text().includes('Career application presentation failed after commit'))warnings.push(m.text());});
  await second.goto(url,{waitUntil:'domcontentloaded'});await deniedTab(second);
  assert.equal((await state(p)).recruitmentSystem.byResident.alex,null);
  await p.evaluate(({key,bound,button})=>{
   const retained=document.querySelector(button);if(!retained)throw Error('missing current native submit');
   const snapshot=()=>JSON.stringify({live:JSON.parse(__LifeSimWorldReadQA.rootBytes()),source:localStorage.getItem(key),bound:localStorage.getItem(bound)});
   function probe(event,slot){
    const status=__LifeSimWorldReadQA.status(),before=snapshot(),writes=window.__rcWrites;
    const present=retained.isConnected;
    retained.click();
    sessionStorage.setItem(slot,JSON.stringify({trusted:event.isTrusted,persisted:event.persisted,lease:status.lease,
     adopted:status.adopted,reloading:status.reloading,present,unchanged:snapshot()===before,writes:window.__rcWrites-writes}));
   }
   window.addEventListener('pagehide',e=>{if(e.isTrusted&&!sessionStorage.getItem('rc01-real-hide'))probe(e,'rc01-real-hide');});
   window.addEventListener('pageshow',e=>{if(e.isTrusted&&e.persisted)probe(e,'rc01-real-show');});
  },{key,bound,button});
  await p.goto('http://127.0.0.1:8765/__hunter_rc01_lifecycle_blank__',{waitUntil:'domcontentloaded'});
  const hidden=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('rc01-real-hide')));
  assert.ok(hidden?.trusted);assert.equal(hidden.lease,false);assert.equal(hidden.adopted,false);assert.equal(hidden.reloading,true);
  assert.equal(hidden.present,true);assert.equal(hidden.unchanged,true);assert.equal(hidden.writes,0);
  await second.reload({waitUntil:'domcontentloaded'});await ready(second);
  assert.equal((await status(second)).lease,true);assert.equal(await held(second),false);
  await openOffer(second);
  const retained=await second.locator(button).elementHandle();
  const accepted=await submit(second,mode,'presentation');
  assert.equal(accepted.writes,1);assert.equal(accepted.presentationFaults,1);
  assert.equal(warnings.length,1);assert.equal((await status(second)).locked,false);
  const expected=copy(accepted.before.live),rs=expected.recruitmentSystem,prior=rs.nextApplicationId;
  assert.equal(rs.byResident.alex,null);rs.nextApplicationId++;
  rs.byResident.alex={id:'a'+prior,residentId:'alex',careerId:'editorial',appliedAt:expected.minutes,
   replyDueAt:Math.ceil(expected.minutes+360),phase:'waiting_reply',unread:false,interview:null,decisionDueAt:null};
  assert.ok(appendNotification(expected,'Алекс: отклик отправлен · '+careerDefinition('editorial').title));
  assert.deepEqual(domain(accepted.after.live),domain(expected));assert.deepEqual(domain(disk(accepted.after.stored,mode)),domain(expected));
  untouched(accepted.before.live,accepted.after.live);
  if(mode==='bound')assert.equal(accepted.after.source,accepted.before.source);
  assert.equal(await second.locator(button).count(),0);
  assert.equal((await replay(second,retained,mode)).writes,0);
  await p.goBack({waitUntil:'commit'});await deniedTab(p);
  const shown=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('rc01-real-show')));
  if(shown){assert.equal(shown.trusted,true);assert.equal(shown.persisted,true);assert.equal(shown.lease,false);
   assert.equal(shown.adopted,false);assert.equal(shown.reloading,true);assert.equal(shown.unchanged,true);assert.equal(shown.writes,0);}
  const durable=await currentBytes(second,mode);assert.deepEqual(await currentBytes(p,mode),durable);
  assert.deepEqual(disk(durable.stored,mode).recruitmentSystem,expected.recruitmentSystem);
  await reloadExact(second,durable);assert.deepEqual((await state(second)).recruitmentSystem,expected.recruitmentSystem);
  assert.deepEqual(errors,[]);
  const result={label:mode+'-390-lease-presentation',busyTabWrites:0,retiredWrites:hidden.writes,trustedHide:hidden.trusted,
   hidePersisted:hidden.persisted,actualBFCacheRestore:!!shown,backDenied:true,presentationFaults:accepted.presentationFaults,
   successWrites:accepted.writes,staleWrites:0,reload:'pass'};
  results.push(result);console.log('RC01_LEASE_PRESENTATION_PASS',JSON.stringify(result));
 }finally{await c.close();}
}
async function dirtyBiography(mode){
 const {c,p,errors}=await boot(mode,390,844,dirtySeed);
 try{
  // Exercise an existing native career command, not a QA mutation of the root.
  // Leave the actual hire fact dirty by refusing ordinary writes until RC01.
  await p.evaluate(({key,bound})=>{
   const set=Storage.prototype.setItem;window.__rcDirtyRefusals=0;
   Storage.prototype.setItem=function(k,v){
    if(this===localStorage&&(k===key||k===bound)){window.__rcDirtyRefusals++;throw new DOMException('QA pending ordinary save','QuotaExceededError');}
    return set.call(this,k,v);
   };
   window.__rcReleaseDirty=()=>{Storage.prototype.setItem=set;delete window.__rcReleaseDirty;};
  },{key,bound});
  const old=await currentBytes(p,mode);
  await tap(p,p.locator('#career-phone-toggle'));await tap(p,p.locator('[data-phone-app="work"]'));
  await tap(p,p.getByRole('button',{name:'Подписать договор',exact:true}));
  const hired=await state(p);assert.ok(hired.careerSystem.byResident.alex);
  assert.deepEqual(biographyFactKeys(hired),['alex:hire']);
  assert.deepEqual(await currentBytes(p,mode),old);
  assert.ok(await p.evaluate(()=>window.__rcDirtyRefusals)>0);
  await tap(p,p.locator('.career-phone-x'));await pick(p,'mira',mode);await openOffer(p);
  const rejected=await submit(p,mode,'quota');assert.equal(rejected.writes,1);
  assert.deepEqual(domain(rejected.before.live),domain(rejected.after.live));
  assert.deepEqual(rejected.after.live.lifeBiography,hired.lifeBiography);assert.equal(rejected.after.stored,old.stored);
  // Release the persistent fault in the same real click capture, before the
  // regular RC01 storage probe, so an autosave cannot advance the watermark.
  await p.evaluate(sel=>{
   const release=e=>{if(!e.target.closest?.(sel))return;document.removeEventListener('click',release,true);window.__rcReleaseDirty();};
   document.addEventListener('click',release,true);
  },button);
  const accepted=await submit(p,mode,'none');assert.equal(accepted.writes,1);
  const before=accepted.before.live,expected=copy(before),rs=expected.recruitmentSystem,prior=rs.nextApplicationId;
  assert.equal(accepted.before.stored,old.stored);
  assert.deepEqual(biographyFactKeys(before),['alex:hire']);
  assert.deepEqual(biographyFactKeys(disk(accepted.before.stored,mode)),[]);
  assert.notDeepEqual(before.notificationHistory,disk(accepted.before.stored,mode).notificationHistory);
  assert.equal(rs.byResident.mira,null);rs.nextApplicationId++;
  rs.byResident.mira={id:'a'+prior,residentId:'mira',careerId:'editorial',appliedAt:before.minutes,replyDueAt:Math.ceil(before.minutes+360),phase:'waiting_reply',unread:false,interview:null,decisionDueAt:null};
  const biography='Биография · '+BIOGRAPHY_DEFINITIONS.hire;
  assert.ok(appendNotification(expected,biography));
  assert.ok(appendNotification(expected,'Мира: отклик отправлен · '+careerDefinition('editorial').title));
  assert.deepEqual(domain(accepted.after.live),domain(expected));assert.deepEqual(domain(disk(accepted.after.stored,mode)),domain(expected));
  assert.deepEqual(disk(accepted.after.stored,mode).lifeBiography,before.lifeBiography);
  untouched(before,accepted.after.live);
  if(mode==='bound')assert.equal(accepted.after.source,old.source);
  const count=r=>r.notificationHistory.entries.filter(e=>e.message===biography).reduce((n,e)=>n+e.repeat,0);
  assert.equal(count(accepted.after.live),count(before)+1);
  await tap(p,p.locator('.career-phone-x'));await tap(p,p.locator('#view-toggle'));await tap(p,p.locator('#save-btn'));
  assert.equal(count(await state(p)),count(accepted.after.live),'ordinary save must not reissue the biography notice');
  // Manual save shows its own ordinary notice after serialization. The
  // production pagehide handler may persist it; observe that exact final
  // payload, rather than incorrectly requiring pre-hide bytes.
  await p.evaluate(({key,bound,mode})=>{
   window.addEventListener('pagehide',e=>{
    if(e.isTrusted)sessionStorage.setItem('rc01-dirty-pagehide',JSON.stringify({source:localStorage.getItem(key),stored:localStorage.getItem(mode==='bound'?bound:key)}));
   },{once:true});
  },{key,bound,mode});
  await p.reload({waitUntil:'domcontentloaded'});await ready(p);
  assert.deepEqual(await p.evaluate(()=>window.__rcAtBoot),await p.evaluate(()=>JSON.parse(sessionStorage.getItem('rc01-dirty-pagehide'))));
  assert.deepEqual((await state(p)).lifeBiography,before.lifeBiography);
  assert.deepEqual((await state(p)).recruitmentSystem,expected.recruitmentSystem);
  assert.equal(count(await state(p)),count(accepted.after.live));assert.deepEqual(errors,[]);
  const result={label:mode+'-390-dirty-biography',ordinaryRefusal:true,dirtyFact:'alex:hire',dirtyNotice:true,quotaWrites:1,successWrites:1,biographyOnce:true,reload:'pass'};
  results.push(result);console.log('RC01_DIRTY_BIOGRAPHY_PASS',JSON.stringify(result));
 }finally{await c.close();}
}
async function activePeer(mode){
 const {c,p,errors}=await boot(mode,390,844,activeSeed);
 const actor=r=>r.people?.mira?.actor??r.otherSim;
 try{
  const before=await state(p);assert.equal(actor(before).action?.id,'bed');assert.equal(before.phoneCalls.active?.id,activeSeed.callId);
  assert.equal((await p.evaluate(()=>__LifeSimWorldReadQA.read())).view.localIds.length,4);
  await openOffer(p);const accepted=await submit(p,mode,'none');assert.equal(accepted.writes,1);
  assert.deepEqual(actor(accepted.after.live),actor(accepted.before.live));
  assert.deepEqual(accepted.after.live.phoneCalls,accepted.before.live.phoneCalls);untouched(accepted.before.live,accepted.after.live);
  const store=accepted.after.stored,source=accepted.after.source;
  let durable;
  if(mode==='v1')durable=JSON.parse(store);
  else{
   const mem=new Map([[key,source],[bound,store]]),ss=openIndependentStorageSession({getItem:k=>mem.get(k)??null,setItem:()=>{throw Error('read only');}},key,bound);
   assert.equal(ss.status,'ready',ss.reason);durable=ss.root;
   assert.equal(source,accepted.before.source);
  }
  assert.deepEqual(savedResidentActor(durable,'mira').action,actor(accepted.before.live).action);
  assert.deepEqual(durable.phoneCalls,accepted.before.live.phoneCalls);
  assert.equal(durable.recruitmentSystem.byResident.alex.careerId,'editorial');
  await reloadExact(p,{source,stored:store});
  const resumed=await state(p);assert.equal(actor(resumed).action?.id,'bed');assert.equal(resumed.phoneCalls.active?.id,activeSeed.callId);
  await tap(p,p.locator('#pause-btn'));
  await p.waitForFunction(id=>JSON.parse(__LifeSimWorldReadQA.rootBytes()).phoneCalls.receipts.some(x=>x.id===id),activeSeed.callId,{timeout:30000});
  await tap(p,p.locator('#pause-btn'));
  const settled=await state(p);assert.equal(settled.phoneCalls.receipts.filter(x=>x.id===activeSeed.callId).length,1);
  assert.equal(settled.phoneCalls.active,null);assert.ok(settled.minutes>resumed.minutes);
  assert.notDeepEqual(actor(settled),actor(resumed),'peer runtime progressed after resume');
  assert.equal(settled.recruitmentSystem.byResident.alex.careerId,'editorial');assert.deepEqual(errors,[]);
  const result={label:mode+'-390-active-peer',motionUnchanged:true,callUnchanged:true,write:1,reload:'pass',singleCallReceipt:true,peerProgress:true};
  results.push(result);console.log('RC01_ACTIVE_PEER_PASS',JSON.stringify(result));
 }finally{await c.close();}
}
async function denialAndFast(mode){
 const root=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(root,false);
 root.skills.xpById.cooking=100;
 root.careerSystem=hireCareer(root.careerSystem,'alex','editorial',root.minutes);
 const ended=separateCareer(root.careerSystem,'alex','dismissed',root.minutes);assert.equal(ended.ok,true);
 root.careerSystem=hireCareer(ended.careerSystem,'mira','art-studio',root.minutes);
 root.recruitmentSystem.cooldowns.alex['business-center']=root.minutes+1440;
 const fixture=pack(root);
 console.log('RC01_DENIAL_FIXTURE',JSON.stringify({mode,v1:sha(fixture.raw),bound:sha(fixture.checkpoint)}));
 const {c,p,errors}=await boot(mode,390,844,fixture);
 const selector=id=>'[data-career-submit="'+id+'"]';
 const offer=id=>p.locator('.career-phone-list .career-phone-card').filter({hasText:careerDefinition(id).title});
 async function enterWork(){await tap(p,p.locator('#career-phone-toggle'));await tap(p,p.locator('[data-phone-app="work"]'));await tap(p,p.locator('[data-work-section="vacancies"]'));}
 async function showOffer(id){await tap(p,offer(id));}
 async function back(){await tap(p,p.getByRole('button',{name:'‹ К списку вакансий',exact:true}));}
 try{
  await pick(p,'mira',mode);await enterWork();
  assert.ok((await state(p)).careerSystem.byResident.mira);
  assert.equal(await p.locator('[data-career-submit]').count(),0);
  assert.equal(await offer('editorial').count(),0);
  await tap(p,p.locator('.career-phone-x'));await pick(p,'alex',mode);await enterWork();
  await showOffer('editorial');
  const stale=await p.locator(selector('editorial')).elementHandle();
  assert.ok(stale);
  const denied=await submit(p,mode,'none',selector('editorial'));
  assert.equal(denied.writes,0);assert.deepEqual(denied.after,denied.before);
  assert.match(await p.locator('#toast').innerText(),/После увольнения повторный отклик через 4320 игровых мин/);
  assert.equal(await p.locator(selector('editorial')).isVisible(),true);
  assert.equal(await p.locator('[data-work-section="vacancies"]').getAttribute('aria-pressed'),'true');
  await back();await showOffer('business-center');
  assert.equal(await p.locator(selector('business-center')).count(),0);
  assert.match(await p.locator('.career-phone-notice').innerText(),/После отказа повторный отклик доступен/);
  const unchanged={live:await state(p),bytes:await currentBytes(p,mode)};
  assert.equal((await replay(p,stale,mode)).writes,0);
  assert.deepEqual(await state(p),unchanged.live);assert.deepEqual(await currentBytes(p,mode),unchanged.bytes);
  await back();await showOffer('kitchen-studio');
  const accepted=await submit(p,mode,'none',selector('kitchen-studio'));
  assert.equal(accepted.writes,1);
  const expected=copy(accepted.before.live),rs=expected.recruitmentSystem,prior=rs.nextApplicationId;
  assert.equal(rs.byResident.alex,null);rs.nextApplicationId++;
  rs.byResident.alex={id:'a'+prior,residentId:'alex',careerId:'kitchen-studio',appliedAt:expected.minutes,replyDueAt:Math.ceil(expected.minutes+180),phase:'waiting_reply',unread:false,interview:null,decisionDueAt:null,kitchenSkill:3};
  assert.ok(appendNotification(expected,'Алекс: отклик отправлен · '+careerDefinition('kitchen-studio').title));
  assert.deepEqual(domain(accepted.after.live),domain(expected));assert.deepEqual(domain(disk(accepted.after.stored,mode)),domain(expected));
  untouched(accepted.before.live,accepted.after.live);
  if(mode==='bound')assert.equal(accepted.after.source,accepted.before.source);
  await reloadExact(p,{source:accepted.after.source,stored:accepted.after.stored});
  assert.deepEqual((await state(p)).recruitmentSystem,expected.recruitmentSystem);
  assert.deepEqual(errors,[]);
  const result={label:mode+'-390-denial-kitchen',employedUnavailable:true,cooldownExcluded:true,dismissalWrites:0,staleWrites:0,kitchenSkill:3,replyMinutes:180,writes:1,reload:'pass'};
  results.push(result);console.log('RC01_DENIAL_KITCHEN_PASS',JSON.stringify(result));
 }finally{await c.close();}
 const fast=await boot(mode,390,844),q=fast.p;
 try{
  await tap(q,q.locator('#career-phone-toggle'));await tap(q,q.locator('[data-phone-app="work"]'));await tap(q,q.locator('[data-work-section="vacancies"]'));
  await tap(q,q.locator('.career-phone-list .career-phone-card').filter({hasText:careerDefinition('city-services').title}));
  const accepted=await submit(q,mode,'none',selector('city-services'));
  assert.equal(accepted.writes,1);
  const expected=copy(accepted.before.live),rs=expected.recruitmentSystem,prior=rs.nextApplicationId;
  assert.equal(rs.byResident.alex,null);rs.nextApplicationId++;
  rs.byResident.alex={id:'a'+prior,residentId:'alex',careerId:'city-services',appliedAt:expected.minutes,replyDueAt:Math.ceil(expected.minutes+180),phase:'waiting_reply',unread:false,interview:null,decisionDueAt:null};
  assert.ok(appendNotification(expected,'Алекс: отклик отправлен · '+careerDefinition('city-services').title));
  assert.deepEqual(domain(accepted.after.live),domain(expected));assert.deepEqual(domain(disk(accepted.after.stored,mode)),domain(expected));
  untouched(accepted.before.live,accepted.after.live);
  if(mode==='bound')assert.equal(accepted.after.source,accepted.before.source);
  await reloadExact(q,{source:accepted.after.source,stored:accepted.after.stored});
  assert.deepEqual((await state(q)).recruitmentSystem,expected.recruitmentSystem);assert.deepEqual(fast.errors,[]);
  const result={label:mode+'-390-fast',career:'city-services',replyMinutes:180,writes:1,reload:'pass'};
  results.push(result);console.log('RC01_FAST_PASS',JSON.stringify(result));
 }finally{await fast.c.close();}
}

function wkSeed(){
 const root=loadHousehold(copy(newHousehold('2026-11-16')));setHouseholdAutonomy(root,false);
 root.careerSystem=hireCareer(root.careerSystem,'alex','editorial',root.minutes);
 const contract=root.careerSystem.byResident.alex,shift=nextCareerShift(root.calendar,contract,root.minutes);
 assert.ok(shift);
 root.minutes=shift.start-10;root.otherSim.minutes=root.minutes;
 contract.currentShift={id:shift.id,employmentId:shift.employmentId,careerId:shift.careerId,start:shift.start,end:shift.end,hourlyCredits:shift.hourlyCredits,
  phase:'pending',warn60:false,warn15:false,departedAt:null,readiness:null,workMode:contract.workMode,incident:null};
 root.paused=false;root.otherSim.paused=false;
 assert.equal(chooseResidentAction(root,'bed',false,'mira','home-bed-1'),true);
 assert.ok(enqueueAction(root.actionQueues,'mira',{type:'conversation',targetId:'alex',topicId:'daily'}));
 assert.ok(enqueueAction(root.actionQueues,'mira',{type:'move',x:root.otherSim.position.x,z:root.otherSim.position.z}));
 root.paused=true;root.otherSim.paused=true;
 return pack(root);
}
function wkRestore(bytes,mode){
 if(mode==='v1')return JSON.parse(bytes.stored);
 const mem=new Map([[key,bytes.source],[bound,bytes.stored]]);
 const session=openIndependentStorageSession({getItem:k=>mem.get(k)??null,setItem:()=>{throw Error('read only');}},key,bound);
 assert.equal(session.status,'ready',session.reason);return session.root;
}
const wkDomain=r=>({careerSystem:r.careerSystem,actionQueues:r.actionQueues,notificationHistory:r.notificationHistory});
const wkActor=(r,id)=>r.people?.[id]?.actor??(id==='alex'?r:r.otherSim);
async function wkPath(mode,surface){
 const fixture=wkSeed(),{c,p,errors}=await boot(mode,390,844,fixture);
 const selector='[data-career-departure="'+surface+'"]',warnings=[];
 p.on('console',m=>{if(m.type()==='warning'&&m.text().includes('Career departure presentation failed after commit'))warnings.push(m.text());});
 try{
  const loaded=await state(p),shift=loaded.careerSystem.byResident.alex.currentShift;
  assert.equal(shift.phase,'pending');assert.equal(loaded.minutes,shift.start-10);
  assert.equal(wkActor(loaded,'mira').action?.id,'bed');
  await tap(p,p.locator('#career-phone-toggle'));await tap(p,p.locator('[data-phone-app="work"]'));
  assert.equal(await p.locator('[data-career-departure]').count(),2);
  const stale=await p.locator(selector).elementHandle();assert.ok(stale);
  const rejected=await submit(p,mode,'quota',selector);
  assert.equal(rejected.writes,1);assert.deepEqual(rejected.after,rejected.before);
  assert.match(await p.locator('#toast').innerText(),/Недостаточно места/);
  const staleCheck=await stale.evaluate((el,{key,bound})=>{
   const set=Storage.prototype.setItem;let writes=0;Storage.prototype.setItem=function(k,v){if(this===localStorage&&(k===key||k===bound))writes++;return set.call(this,k,v);};
   try{el.click();return writes;}finally{Storage.prototype.setItem=set;}
  },{key,bound});assert.equal(staleCheck,0);await stale.dispose();
  const accepted=await submit(p,mode,'presentation',selector);
  assert.equal(accepted.writes,1);assert.equal(accepted.presentationFaults,1);assert.equal(warnings.length,1);
  assert.equal((await status(p)).locked,false);
  const expected=wkRestore(accepted.before,mode);
  // Native oracle runs on a separate actual save restore; no command planner.
  assert.deepEqual(wkDomain(expected),wkDomain(accepted.before.live));
  const result=requestCareerDeparture(expected,'alex',expected.minutes);
  assert.equal(result.ok,true,result.reason);assert.equal(result.canceledSocial,1);
  const message='Алекс идёт к выходу · общение отменено (1)';
  assert.ok(appendNotification(expected,message));
  assert.deepEqual(wkDomain(accepted.after.live),wkDomain(expected));
  assert.deepEqual(wkDomain(wkRestore(accepted.after,mode)),wkDomain(expected));
  assert.deepEqual(wkActor(accepted.after.live,'mira'),wkActor(accepted.before.live,'mira'));
  assert.equal(wkActor(accepted.after.live,'alex').event,'Идёт к выходу на работу');
  assert.equal(await p.locator('[data-career-departure]').count(),0);
  if(mode==='bound')assert.equal(accepted.after.source,accepted.before.source);
  await p.screenshot({path:dir+'/wk01-'+mode+'-'+surface+'.png'});
  await reloadExact(p,{source:accepted.after.source,stored:accepted.after.stored});
  const resumed=await state(p);assert.equal(resumed.careerSystem.byResident.alex.currentShift.phase,'departing');
  assert.equal(wkActor(resumed,'mira').action?.id,'bed');
  assert.deepEqual(wkDomain(resumed),wkDomain(expected));
  await tap(p,p.locator('#pause-btn'));
  await p.waitForFunction(()=>['waiting','working'].includes(JSON.parse(__LifeSimWorldReadQA.rootBytes()).careerSystem.byResident.alex.currentShift?.phase),null,{timeout:45000});
  if(!(await state(p)).paused)await tap(p,p.locator('#pause-btn'));
  const settled=await state(p);assert.ok(settled.minutes>resumed.minutes);
  assert.notDeepEqual(wkActor(settled,'mira'),wkActor(resumed,'mira'));
  assert.equal(settled.careerSystem.byResident.alex.currentShift.id,shift.id);
  assert.deepEqual(errors,[]);
  const report={label:'wk01-'+mode+'-'+surface,quotaWrites:1,staleWrites:0,successWrites:1,presentationFaults:1,canceled:1,peerPreserved:true,reload:'pass',progression:settled.careerSystem.byResident.alex.currentShift.phase};
  results.push(report);console.log('WK01_NATIVE_PASS',JSON.stringify(report));
 }finally{await c.close();}
}
function interviewSeed(){
 const root=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(root,false);
 root.paused=false;root.otherSim.paused=false;
 assert.equal(submitCareerApplication(root,'alex','editorial').ok,true);
 const app=root.recruitmentSystem.byResident.alex;
 while(root.minutes<app.replyDueAt)advanceHouseholdRuntime(root,Math.min(15,app.replyDueAt-root.minutes));
 assert.equal(app.phase,'interview_invited');assert.equal(app.unread,true);
 root.paused=true;root.otherSim.paused=true;
 return pack(root);
}
async function reloadInterview(p,mode,bytes){
 const expected=wkRestore(bytes,mode);
 await p.evaluate(({key,bound,mode})=>{
  const selected=mode==='bound'?bound:key,set=Storage.prototype.setItem;
  const capture=()=>sessionStorage.setItem('hunter-reload-final',JSON.stringify({source:localStorage.getItem(key),stored:localStorage.getItem(selected)}));
  capture();
  Storage.prototype.setItem=function(k,v){
   const result=set.call(this,k,v);
   if(this===localStorage&&(k===selected||k===key))capture();
   return result;
  };
 },{key,bound,mode});
 await p.reload({waitUntil:'domcontentloaded'});await ready(p);
 const bootBytes=await p.evaluate(()=>window.__rcAtBoot),last=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('hunter-reload-final')));
 assert.deepEqual(bootBytes,last,'reload adopts last actual lifecycle checkpoint');
 if(mode==='bound')assert.equal(bootBytes.source,bytes.source);
 const restored=wkRestore(bootBytes,mode);
 for(const key of ['recruitmentSystem','careerSystem','actionQueues'])assert.deepEqual(restored[key],expected[key],key+' after reload');
}
async function interviewPath(mode){
 const fixture=interviewSeed(),{c,p,errors}=await boot(mode,390,844,fixture);
 const start='[data-recruitment-step="start"]',work='[data-phone-app="work"]';
 const answer=(i,id)=>'[data-recruitment-step="answer"][data-question-index="'+i+'"][data-choice-id="'+id+'"]';
 const entry=r=>r.recruitmentSystem.byResident.alex;
 function verifyStep(result,type,choice){
  assert.equal(result.writes,1);
  const expected=wkRestore(result.before,mode);
  // Compare only the canonical recruitment data: the live save may also
  // contain previously dirty household state. The independent native helper
  // produces the app transition, not the new typed planner.
  assert.deepEqual(expected.recruitmentSystem,result.before.live.recruitmentSystem);
  const native=type==='read'?{ok:markRecruitmentRead(expected,'alex')}:
    type==='start'?startCareerInterview(expected,'alex'):answerCareerInterview(expected,'alex',choice);
  assert.equal(native.ok,true,native.reason);
  assert.deepEqual(result.after.live.recruitmentSystem,expected.recruitmentSystem);
  assert.deepEqual(wkRestore(result.after,mode).recruitmentSystem,expected.recruitmentSystem);
  assert.deepEqual(result.after.live.actionQueues,result.before.live.actionQueues);
  assert.deepEqual(result.after.live.careerSystem,result.before.live.careerSystem);
  assert.equal(result.after.live.minutes,result.before.live.minutes);
  if(mode==='bound')assert.equal(result.after.source,result.before.source);
 }
 try{
  assert.equal(entry(await state(p)).unread,true);
  await tap(p,p.locator('#career-phone-toggle'));
  // RC07 is an automatic read on entering the visible applications route.
  await tap(p,p.locator(work));await tap(p,p.locator('[data-work-section="resume"]'));
  const refused=await submit(p,mode,'quota','[data-work-section="applications"]');
  assert.equal(refused.writes,1);assert.deepEqual(refused.after,refused.before);
  assert.equal(entry(await state(p)).unread,true);
  // Refresh stays on the same entry and must not retry; leave and reenter via resume.
  const sameBefore=await currentBytes(p,mode);
  await p.waitForTimeout(500);assert.deepEqual(await currentBytes(p,mode),sameBefore);
  await tap(p,p.locator('[data-work-section="resume"]'));
  const read=await submit(p,mode,'none','[data-work-section="applications"]');
  verifyStep(read,'read');assert.equal(entry(read.after.live).unread,false);
  await tap(p,p.locator('[data-work-section="resume"]'));
  const reread=await submit(p,mode,'none','[data-work-section="applications"]');
  assert.equal(reread.writes,0);assert.deepEqual(reread.after,reread.before);
  const started=await submit(p,mode,'none',start);verifyStep(started,'start');
  assert.equal(entry(started.after.live).phase,'interview_active');
  const stale=await p.locator(answer(0,'verify')).elementHandle();assert.ok(stale);
  const denied=await submit(p,mode,'quota',answer(0,'verify'));
  assert.equal(denied.writes,1);assert.deepEqual(denied.after,denied.before);
  assert.match(await p.locator('#toast').innerText(),/Недостаточно места/);
  const first=await submit(p,mode,'none',answer(0,'verify'));verifyStep(first,'answer','verify');
  assert.equal((await replay(p,stale,mode)).writes,0);
  assert.deepEqual(entry(await state(p)).interview.answers,['verify']);
  const second=await submit(p,mode,'none',answer(1,'research'));verifyStep(second,'answer','research');
  const bytes=await currentBytes(p,mode);await reloadInterview(p,mode,bytes);
  assert.deepEqual(entry(await state(p)).interview.answers,['verify','research']);
  await tap(p,p.locator('#career-phone-toggle'));
  if(!await p.locator(answer(2,'correct')).isVisible())await tap(p,p.locator(work));
  const third=await submit(p,mode,'none',answer(2,'correct'));verifyStep(third,'answer','correct');
  const app=entry(third.after.live);
  assert.equal(app.phase,'waiting_decision');assert.equal(app.decisionDueAt,Math.ceil(third.after.live.minutes+120));
  await reloadInterview(p,mode,{source:third.after.source,stored:third.after.stored});
  assert.deepEqual(entry(await state(p)),app);assert.deepEqual(errors,[]);
  const report={label:'t1b1-'+mode,readQuota:1,readReentryWrites:0,readSuccess:1,noOpRead:0,start:1,answerQuota:1,staleWrites:0,answers:3,reload:'pass',phase:app.phase};
  results.push(report);console.log('T1B1_NATIVE_PASS',JSON.stringify(report));
 }finally{await c.close();}
}
async function hunterUI(){
 const {c,p,errors}=await boot('v1',390,844);
 const phone=p.locator('#career-phone-panel');
 async function decoded(locator){await locator.scrollIntoViewIfNeeded();await locator.evaluate(async img=>{await img.decode();if(!img.naturalWidth)throw Error('art decode');});}
 try{
  await tap(p,p.locator('#career-phone-toggle'));await decoded(phone.locator('[data-phone-app="work"] img'));
  await tap(p,phone.locator('[data-phone-app="work"]'));
  assert.equal(await phone.locator('[data-work-section="work"]').getAttribute('aria-pressed'),'true');
  await decoded(phone.locator('.hunter-art-cover img'));
  for(const image of await phone.locator('.hunter-tabs img').all())await decoded(image);
  await p.screenshot({path:dir+'/hunter-work.png'});
  const before=await state(p),bytes=await currentBytes(p,'v1');
  await tap(p,phone.locator('[data-work-section="vacancies"]'));
  assert.equal(await phone.locator('.hunter-vacancies .career-phone-card').count(),6);
  for(const image of await phone.locator('.hunter-vacancies img').all())await decoded(image);
  await p.screenshot({path:dir+'/hunter-vacancies.png'});
  await phone.locator('.hunter-search').fill('zzzzzz');assert.equal(await phone.locator('.hunter-vacancies .career-phone-card').count(),0);
  await phone.locator('.hunter-search').fill('');assert.equal(await phone.locator('.hunter-vacancies .career-phone-card').count(),6);
  await phone.locator('.hunter-select').selectOption('fast');assert.equal(await phone.locator('.hunter-vacancies .career-phone-card').count(),2);
  await phone.locator('.hunter-select').selectOption('all');
  await tap(p,phone.locator('[data-work-section="resume"]'));
  assert.ok(await phone.locator('.hunter-profile').isVisible());assert.match(await phone.locator('.hunter-profile').innerText(),/Алекс/);
  assert.equal(await phone.locator('.hunter-resume-group').count(),5);
  await p.screenshot({path:dir+'/hunter-resume.png'});
  await tap(p,phone.locator('[data-work-section="applications"]'));
  await tap(p,phone.locator('.phone-platform-back'));
  assert.ok(await phone.locator('.hunter-profile').isVisible());
  assert.deepEqual((await state(p)).recruitmentSystem,before.recruitmentSystem);
  assert.deepEqual((await state(p)).careerSystem,before.careerSystem);
  assert.deepEqual(await currentBytes(p,'v1'),bytes);
  const layout=await phone.locator('.career-phone-body').evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth}));assert.ok(layout.scrollWidth<=layout.width+1,JSON.stringify(layout));
  await tap(p,phone.locator('[data-work-section="vacancies"]'));
  await tap(p,phone.locator('.hunter-vacancies .career-phone-card').filter({hasText:careerDefinition('editorial').title}));
  await decoded(phone.locator('.hunter-art img'));
  const accepted=await submit(p,'v1','none');assert.equal(accepted.writes,1);
  assert.equal(accepted.after.live.recruitmentSystem.byResident.alex.careerId,'editorial');
  assert.equal(await phone.locator('[data-work-section="resume"]').getAttribute('aria-pressed'),'true');
  await reloadExact(p,{source:accepted.after.source,stored:accepted.after.stored});
  assert.equal((await state(p)).recruitmentSystem.byResident.alex.careerId,'editorial');
  assert.deepEqual(errors,[]);
  const report={art:11,filter:'pass',resume:'pass',readOnly:'pass',submit:1,reload:'pass',layout};
  results.push(report);console.log('HUNTER_N1_NATIVE_PASS',JSON.stringify(report));
 }finally{await c.close();}
}
if(process.argv[3]==='n1'){
 try{await hunterUI();await interviewPath('v1');await interviewPath('bound');}
 finally{writeFileSync(dir+'/report.json',JSON.stringify({engine,head:process.env.HUNTER_EXPECTED_SHA,phase:'n1',results},null,2));await browser.close();}
}else if(process.argv[3]==='t1b1'){
 try{await interviewPath('v1');await interviewPath('bound');}
 finally{writeFileSync(dir+'/report.json',JSON.stringify({engine,head:process.env.HUNTER_EXPECTED_SHA,phase:'t1b1',results},null,2));await browser.close();}
}else if(process.argv[3]==='wk01'){
 try{await wkPath('v1','hero');await wkPath('bound','secondary');}
 finally{writeFileSync(dir+'/report.json',JSON.stringify({engine,head:process.env.HUNTER_EXPECTED_SHA,phase:'wk01',results},null,2));await browser.close();}
}else try{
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
 // R5: actual four-resident topology, both legacy V1 and bound storage.
 for(const mode of ['v1','bound']){
  const {c,p,errors}=await boot(mode,390,844,four),label=mode+'-390-four-uncertain';
  try{
   assert.equal((await p.evaluate(()=>window.__LifeSimWorldReadQA.read())).view.localIds.length,4);
   const [first,second]=four.ids;
   await pick(p,first,mode);await openOffer(p);
   const noWrite=await uncertain(p,mode,first,'noop');
   await pick(p,first,mode);await openOffer(p);
   const thrown=await uncertain(p,mode,first,'after-throw');
   await pick(p,second,mode);await openOffer(p);
   const denied=await uncertain(p,mode,second,'denied');
   assert.equal((await state(p)).recruitmentSystem.byResident[first].careerId,'editorial');
   assert.equal((await state(p)).recruitmentSystem.byResident[second].careerId,'editorial');
   assert.deepEqual(errors,[]);
   results.push({label,cases:[noWrite,thrown,denied]});
   await p.screenshot({path:dir+'/'+label+'.png'});
   console.log('RC01_FOUR_UNCERTAIN_PASS',JSON.stringify(results.at(-1)));
  }finally{await c.close();}
  const small=await boot(mode,320,568,four),q=small.p,labelSmall=mode+'-320-four-owner';
  try{
   assert.equal((await q.evaluate(()=>window.__LifeSimWorldReadQA.read())).view.localIds.length,4);
   const [first,second]=four.ids;
   await pick(q,first,mode);await openOffer(q);
   const stale=await q.locator(button).elementHandle();
   await tap(q,q.locator('.career-phone-x'));
   await pick(q,second,mode);await openOffer(q);
   assert.equal(await stale.evaluate(el=>el.isConnected),false);
   const staleWrites=(await replay(q,stale,mode)).writes;
   const denied=await submit(q,mode,'quota');assert.equal(denied.writes,1);
   assert.deepEqual(domain(denied.after.live),domain(denied.before.live));assert.equal(denied.after.stored,denied.before.stored);
   untouched(denied.before.live,denied.after.live);
   const accepted=await submit(q,mode,'none');assert.equal(accepted.writes,1);
   const expected=expectedReceipt(accepted.before.live,second);
   assert.deepEqual(domain(accepted.after.live),expected);assert.deepEqual(domain(disk(accepted.after.stored,mode)),expected);
   untouched(accepted.before.live,accepted.after.live);
   assert.equal(accepted.after.live.recruitmentSystem.byResident[first],null);
   if(mode==='bound')assert.equal(accepted.after.source,accepted.before.source);
   await q.screenshot({path:dir+'/'+labelSmall+'.png'});
   await reloadExact(q,{source:accepted.after.source,stored:accepted.after.stored});
   assert.deepEqual((await state(q)).recruitmentSystem,expected.recruitmentSystem);assert.deepEqual(small.errors,[]);
   results.push({label:labelSmall,owner:second,otherOwner:first,staleWrites,quotaWrites:1,successWrites:1,noticeCap:true,reload:'pass'});
   console.log('RC01_FOUR_OWNER_PASS',JSON.stringify(results.at(-1)));
  }finally{await small.c.close();}
 }
 for(const mode of ['v1','bound'])await leaseAndPresentation(mode);
 dirtySeed=dirtyFixture();
 for(const mode of ['v1','bound'])await dirtyBiography(mode);
 activeSeed=activeFixture();
 for(const mode of ['v1','bound'])await activePeer(mode);
 for(const mode of ['v1','bound'])await denialAndFast(mode);
}finally{writeFileSync(dir+'/report.json',JSON.stringify({engine,head:process.env.HUNTER_EXPECTED_SHA,results},null,2));await browser.close();}
