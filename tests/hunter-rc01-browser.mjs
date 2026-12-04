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
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {residentDisplayName} from '../src/resident-hud.js';
import {activeResidenceIds} from '../src/resident-registry.js';
import {enqueueAction} from '../src/action-queue.js';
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
  if(!sessionStorage.getItem('rc01-seeded')){localStorage.setItem(s.key,s.raw);if(s.checkpoint)localStorage.setItem(s.bound,s.checkpoint);sessionStorage.setItem('rc01-seeded','1');}
  window.__rcAtBoot={source:localStorage.getItem(s.key),stored:localStorage.getItem(s.selected)};
  localStorage.setItem(s.tour,'done');window.__rcTaps=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__rcTaps++;},true);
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
 await tap(p,p.locator('[data-phone-app="work"]'));
 const offer=p.locator('.career-phone-list .career-phone-card').filter({hasText:careerDefinition('editorial').title});
 if(!await p.locator(button).isVisible())await tap(p,offer);await p.locator(button).waitFor({state:'visible'});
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
   setTimeout(()=>{Storage.prototype.getItem=get;Storage.prototype.setItem=set;window.__rcResult={before,after:snapshot(),writes};},0);
  };
  window.__rcResult=null;document.addEventListener('click',listener,true);
 },{key,bound,mode,fault,button});
}
async function submit(p,mode,fault){await arm(p,mode,fault);await tap(p,p.locator(button));await p.waitForFunction(()=>window.__rcResult!==null);return p.evaluate(()=>window.__rcResult);}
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
}finally{writeFileSync(dir+'/report.json',JSON.stringify({engine,head:process.env.HUNTER_EXPECTED_SHA,results},null,2));await browser.close();}
