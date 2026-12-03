/** READ-P2 actual assembled WebKit, native seed and native lifecycle.
 * Only QA observations are instrumented; real queue and residence UI use trusted taps.
 * No screenshots, large artifacts, synthetic game, or device acceptance claim.
 */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation,normalizeLibrarySchema} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {createPopulationDirectory} from '../src/population-directory.js';
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(sha,process.env.WORLD_READ_SHA,'exact checked-out merge SHA');
console.log('WORLD_READ_EXACT_TREE',sha,execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim());
const copy=x=>JSON.parse(JSON.stringify(x)),ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const key=SAVE_KEY,bound=key+'.population-v1',url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
function seed(waiting){
 let r=loadHousehold(copy(newHousehold('2026-11-21'))),ids=[];
 const draft=i=>({identity:{firstName:'Тест '+i,lastName:'Семья',lifeStage:'adult'},
  personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
  appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}});
 for(let i=0;i<2;i++){const c=ok(proposeCharacterCreation(r,draft(i),loadHousehold));r=ok(proposeResidentAdmission(c.root,c.id)).root;ids.push(c.id);}
 const c=ok(proposeCharacterCreation(r,draft(2),loadHousehold));r=c.root;
 const template=r.characterLibrary.profilesById[c.id],drafts=[];
 const entries={};
 for(let i=0;i<waiting;i++){const id='resident_'+(10+i);entries[id]={...copy(template),id};drafts.push(id);}
 r.characterLibrary={...r.characterLibrary,nextResidentSerial:10+waiting,profilesById:entries};
 normalizeLibrarySchema(r.characterLibrary);r.population.nextResidentSerial=r.characterLibrary.nextResidentSerial;
 r.population.kinship.push({fromId:'alex',toId:ids[0],type:'sibling'},{fromId:'mira',toId:ids[1],type:'sibling'},{fromId:ids[0],toId:ids[1],type:'sibling'});
 r.socialGraph.persons.push('historical_person',...Array.from({length:24},(_,i)=>'historical_ref_'+i));
 setHouseholdAutonomy(r,false);r=loadHousehold(copy(r));
 assert.ok(createPopulationDirectory(r).referenceOnlyIds.includes('historical_person'));
 return {raw:JSON.stringify(r),ids,drafts};
}
function bind(f,archiveCount=0){
 const storage=new Map([[key,f.raw]]);
 const s=openIndependentStorageSession({getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},key,bound);
 assert.equal(s.status,'ready',s.reason);ok(s.write());
 if(archiveCount){
  for(const id of ['alex','mira'])ok(s.residence({type:'move-out',id,confirmed:true}));
  for(const id of f.drafts.slice(0,archiveCount)){ok(s.profile({type:'admit',id}));ok(s.residence({type:'move-out',id,confirmed:true}));}
 }
 const d=createPopulationDirectory(s.root);
 assert.ok(d.kinship.length>=1&&d.referenceOnlyIds.includes('historical_person'));
 return {raw:f.raw,checkpoint:storage.get(bound),ids:f.ids,directory:d.list().map(x=>({id:x.id,status:x.status})),kinship:d.kinship.length};
}
const small=seed(2),large=seed(216),largeBound=bind(large,16);
assert.ok(largeBound.directory.length>=200);
assert.ok(largeBound.directory.filter(x=>x.status==='unhoused').length>=18);
console.log('WORLD_READ_FIXTURE',JSON.stringify({large:largeBound.directory.length,unhoused:largeBound.directory.filter(x=>x.status==='unhoused').length,kinship:largeBound.kinship,rawBytes:Buffer.byteLength(large.raw),boundBytes:Buffer.byteLength(largeBound.checkpoint)}));
const browser=await webkit.launch(),errors=[];
const evidence=[];
function memory(label){
 try{
  const rows=execFileSync('ps',['-eo','pid=,ppid=,rss=,comm='],{encoding:'utf8'}).trim().split('\n').map(l=>l.trim().split(/\s+/,4));
  const descendants=new Set([String(process.pid)]);
  for(let i=0;i<rows.length;i++){let grew=false;for(const [pid,ppid] of rows)if(descendants.has(ppid)&&!descendants.has(pid)){descendants.add(pid);grew=true;}if(!grew)break;}
  const measured=rows.filter(([pid])=>descendants.has(pid)).map(([pid,ppid,rss,comm])=>{
   let hwm=null;try{hwm=Number(readFileSync('/proc/'+pid+'/status','utf8').match(/^VmHWM:\s+(\d+)/m)?.[1])||null;}catch{}
   return {pid:Number(pid),ppid:Number(ppid),comm,rssKiB:Number(rss),individualHighWaterKiB:hwm};
  });
  const processes=measured.filter(x=>/MiniBrowser|WPEWebProcess|WPENetworkProce|GPUProcess/.test(x.comm));
  const sample={label,method:'PID/PPID, sampled aggregate browser RSS (shared pages may double count), individual process VmHWM; not simultaneous peak or JS heap',aggregateBrowserRssKiB:processes.reduce((n,x)=>n+x.rssKiB,0),processes:measured};
  console.log('WORLD_READ_MEMORY',JSON.stringify(sample));return sample;
 }catch(e){console.log('WORLD_READ_MEMORY_UNAVAILABLE',String(e));}
}
async function context(f,checkpoint=null,viewport={width:390,height:844},launcher=browser){
 const c=await launcher.newContext({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
 await c.addInitScript(s=>{
  if(location.protocol!=='http:')return;
  if(localStorage.getItem(s.key)===null){localStorage.setItem(s.key,s.raw);if(s.checkpoint!==null)localStorage.setItem(s.bound,s.checkpoint);}
  localStorage.setItem(s.tour,'done');
  window.__readTrustedTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__readTrustedTouches++;},true);
  window.addEventListener('pagehide',()=>{const q=window.__LifeSimWorldReadQA;if(!q)return;const state=q.status();if(state.reloading){const result=q.read();sessionStorage.setItem('world-read-retired',JSON.stringify({adopted:state.adopted,reloading:state.reloading,ok:result.ok,reason:result.reason}));}});
 },{key,bound,tour:UI_TOUR_STORAGE_KEY,raw:f.raw,checkpoint});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('crash',()=>errors.push('crash'));p.on('dialog',d=>d.accept());
 return {c,p};
}
const status=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
async function ready(p,ids,mode){
 await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
 await p.waitForFunction(()=>window.__LifeSimWorldReadQA?.status().ready===true,null,{timeout:20000});
 const state=await status(p);assert.equal(state.locked,false);
 const r=ok(await p.evaluate(()=>__LifeSimWorldReadQA.read())).view;
 assert.equal(r.mode,mode);assert.deepEqual([...r.localIds].sort(),[...ids].sort());assert.equal(r.queueActorId,null);
 assert.equal(state.requests,0,'no automatic projection at startup');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 return r;
}
async function tap(p,selector,reload=false){
 const l=p.locator(selector);await l.waitFor({state:'visible',timeout:20000});
 const before=await p.evaluate(()=>window.__readTrustedTouches);
 if(reload){await p.evaluate(()=>sessionStorage.removeItem('world-read-retired'));await Promise.all([p.waitForNavigation({waitUntil:'domcontentloaded',timeout:100000}),l.tap()]);const retired=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('world-read-retired')||'null'));assert.deepEqual(retired,{adopted:false,reloading:true,ok:false,reason:'read-session-not-adopted'},selector+' old document retirement');}
 else{await l.tap();assert.ok(await p.evaluate(n=>window.__readTrustedTouches>n,before),selector+' trusted tap');}
}
async function pureRead(p,label,expected=true){
 const out=await p.evaluate(({key,bound})=>{
  const q=__LifeSimWorldReadQA,sp=Storage.prototype,old={get:sp.getItem,set:sp.setItem,remove:sp.removeItem,clear:sp.clear,random:Math.random};
  const counters={read:0,write:0,rng:0};
  const stored=()=>[old.get.call(localStorage,key),old.get.call(localStorage,bound)];
  const before=stored(),root=q.rootBytes(),status=JSON.stringify(q.status());
  let result;
  try{
   sp.getItem=function(...a){counters.read++;return old.get.apply(this,a)};
   sp.setItem=function(...a){counters.write++;return old.set.apply(this,a)};
   sp.removeItem=function(...a){counters.write++;return old.remove.apply(this,a)};
   sp.clear=function(...a){counters.write++;return old.clear.apply(this,a)};
   Math.random=()=>{counters.rng++;throw Error('owner read RNG');};
   result=q.read();
  }finally{sp.getItem=old.get;sp.setItem=old.set;sp.removeItem=old.remove;sp.clear=old.clear;Math.random=old.random;}
  const frozen=x=>!x||typeof x!=='object'||(Object.isFrozen(x)&&Object.values(x).every(frozen));
  return {result,counters,rootSame:q.rootBytes()===root,storageSame:JSON.stringify(stored())===JSON.stringify(before),statusSame:JSON.stringify(q.status())===status,frozen:frozen(result)};
 },{key,bound});
 assert.equal(out.result.ok,expected,JSON.stringify(out.result));
 assert.deepEqual(out.counters,{read:0,write:0,rng:0});
 assert.ok(out.rootSame&&out.storageSame&&out.statusSame&&out.frozen,label+' side-effect or freeze failure');
 evidence.push({label,ok:out.result.ok,reason:out.result.reason??null,counters:out.counters});
 return out.result;
}
async function plan(p,hud,peer){
 await tap(p,'#pick-'+hud);
 const before=await status(p);
 assert.equal(before.hud,hud);
 await tap(p,'#plan-peek');await p.locator('#queue-panel').waitFor({state:'visible'});
 const open=await status(p);assert.equal(open.requests,before.requests+1);assert.deepEqual(open.last,{ok:true,reason:null,hudId:hud,queueActorId:hud});
 if(peer!==hud){await tap(p,'#queue-'+peer);const s=await status(p);assert.equal(s.requests,open.requests+1);assert.deepEqual(s.last,{ok:true,reason:null,hudId:hud,queueActorId:peer});assert.equal(s.selected,before.selected);assert.equal(s.hud,hud);assert.match(await p.locator('#queue-person-note').innerText(),/Просмотр не переключает управление/);}
 const count=(await status(p)).requests;
 const r=ok(await pureRead(p,'open peer '+peer)).view;assert.equal(r.hudId,hud);assert.equal(r.queueActorId,peer);
 await p.waitForTimeout(1000);assert.equal((await status(p)).requests,count,'no periodic projections');
 await tap(p,'#queue-close');assert.equal((await status(p)).requests,count);
 assert.equal(ok(await pureRead(p,'closed plan')).view.queueActorId,null);
 await p.waitForTimeout(500);assert.equal((await status(p)).requests,count);
}
async function bench(p,label,limit,largeCase=false){
 const m=await p.evaluate(()=>{
  const q=__LifeSimWorldReadQA,p95=a=>a.sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1];
  const native=[],read=[],delta=[];
  let v;
  for(let i=0;i<5;i++){q.nativeDirectory();q.read();}
  for(let i=0;i<40;i++){
   let t=performance.now();const d=q.nativeDirectory();const n=performance.now()-t;
   t=performance.now();const r=q.read();const x=performance.now()-t;if(!r.ok||r.view.people.length!==d.people)throw Error('invalid benchmark projection');v=r.view;
   native.push(n);read.push(x);delta.push(x-n);
  }
  return {nativeP95Ms:p95(native),readP95Ms:p95(read),pairedDeltaP95Ms:p95(delta),bytes:new TextEncoder().encode(JSON.stringify(v)).length,people:v.people.length,unhoused:v.people.filter(x=>x.status==='unhoused').length,kinship:q.nativeDirectory().kinship,references:v.referenceOnlyIds.length,samples:40};
 });
 console.log('WORLD_READ_BENCH',JSON.stringify({label,...m}));evidence.push({label,...m});
 assert.ok(m.readP95Ms<=limit,JSON.stringify(m));
 if(largeCase){assert.ok(m.people>=200&&m.unhoused>=18&&m.kinship>=3&&m.references>=25);assert.ok(m.pairedDeltaP95Ms<=15&&m.bytes<=128*1024,JSON.stringify(m));}
 memory(label);
}
async function staleTab(c,p,target){
 const t=await c.newPage();
 try{await t.goto('http://127.0.0.1:8765/styles.css');await t.evaluate(k=>localStorage.setItem(k,'invalid-other-tab-write'),target);
 await p.waitForFunction(()=>__LifeSimWorldReadQA.status().locked===true,null,{timeout:15000});
 const r=await pureRead(p,'revoked after real storage event',false);assert.equal(r.reason,'read-session-not-adopted');
 }finally{await t.close();}
}

async function registry(p){await tap(p,'#view-toggle');await tap(p,'#menu-cas-create-btn');await p.locator('#cas-create-dialog[open]').waitFor();}
async function closeRegistry(p){await tap(p,'#cas-create-dialog .cas-head button');}
async function createDraft(p,name){
 await tap(p,'#cas-new');await p.locator('#cas-first-name').fill(name);await tap(p,'#cas-next');
 await p.waitForFunction(()=>!document.querySelector('#cas-next')?.disabled&&document.querySelectorAll('#cas-asset-list [data-status="done"],#cas-asset-list [data-status="cached"]').length>0,null,{timeout:150000});
 await tap(p,'#cas-next');await tap(p,'[data-trait="temperament.calm"]');await tap(p,'[data-trait="habits.neat"]');await tap(p,'.trait-confirm');
 await p.locator('#cas-aspiration').selectOption('career');await tap(p,'#cas-next');await tap(p,'#cas-commit');
}
async function profileCycle(p,mode){
 await registry(p);
 const before=ok(await pureRead(p,mode+' before profile creation')).view;
 await createDraft(p,'R7 Проверка');
 const added=await p.waitForFunction(ids=>{const r=__LifeSimWorldReadQA.read();return r.ok&&r.view.people.find(x=>!ids.includes(x.id)&&x.status==='unassigned')?.id||false;},before.people.map(x=>x.id),{timeout:30000});
 const id=await added.jsonValue();await added.dispose();
 const after=ok(await pureRead(p,mode+' created profile')).view;assert.deepEqual(after.localIds,before.localIds);assert.equal(after.nativeSelectedId,before.nativeSelectedId);
 assert.ok(after.people.some(x=>x.id===id));assert.equal((await status(p)).adopted,true);
 if(mode==='integrated-native')await tap(p,'#cas-profile-'+id);
 await tap(p,'#cas-delete-'+id);
 await p.waitForFunction(id=>{const r=__LifeSimWorldReadQA.read();return r.ok&&!r.view.people.some(x=>x.id===id);},id);
 assert.deepEqual(ok(await pureRead(p,mode+' deleted profile')).view.people,before.people);
 await closeRegistry(p);
}
async function backupFile(p,raw){
 await tap(p,'#view-toggle');
 await p.locator('#backup-file').setInputFiles({name:'world-r7.json',mimeType:'application/json',buffer:Buffer.from(raw)});
}
async function injectNativeStorageFailure(p,event,selector,target){
 // Real native handler is still invoked; only its storage I/O is faulted.
 // The fault is armed in capture phase of the very event under test, not via a second tab.
 await p.evaluate(({event,selector,target})=>{
  const listener=e=>{if(!e.target.closest?.(selector))return;document.removeEventListener(event,listener,true);
   const get=Storage.prototype.getItem;Storage.prototype.getItem=function(k){if(k===target)throw new DOMException('R7 storage fault','SecurityError');return get.call(this,k);};
   window.__worldR7Unfault=()=>{Storage.prototype.getItem=get;delete window.__worldR7Unfault;};
  };document.addEventListener(event,listener,true);
 },{event,selector,target});
}
async function unfault(p){await p.evaluate(()=>{if(!window.__worldR7Unfault)throw Error('fault not triggered');window.__worldR7Unfault();});}
async function extraLifecycle(){
 const initial=bind(small);
 // V1 profile replacement and failed reset retain old selection and root.
 {
 const {c,p}=await context(small);
 try{
  await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p,['alex','mira',...small.ids],'legacy-v1');
  await profileCycle(p,'legacy-v1');await tap(p,'#pick-'+small.ids[0]);await tap(p,'#view-toggle');
  const before=await p.evaluate(()=>({root:__LifeSimWorldReadQA.rootBytes(),s:__LifeSimWorldReadQA.status()}));
  await p.evaluate(k=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw new DOMException('R7 quota','QuotaExceededError');return set.call(this,key,value);};window.__worldR7Unfault=()=>{Storage.prototype.setItem=set;delete window.__worldR7Unfault;};},key);
  await tap(p,'#reset-btn');await unfault(p);
  assert.equal((await status(p)).hud,before.s.hud);assert.equal((await status(p)).adopted,true);
  assert.deepEqual(ok(await pureRead(p,'V1 reset rollback')).view.localIds,['alex','mira',...small.ids]);
  // The native reset success is same-document; do not require a navigation.
  if(!(await p.locator('#reset-btn').isVisible()))await tap(p,'#view-toggle');
  await tap(p,'#reset-btn');await p.waitForFunction(()=>__LifeSimWorldReadQA.read().view?.localIds.length===2);
  assert.deepEqual(ok(await pureRead(p,'V1 reset success')).view.localIds,['alex','mira']);
 }finally{await c.close();}
 }
 // Bound native create/delete, backup and reset with old-document witness.
 {
 const {c,p}=await context(small,initial.checkpoint);
 try{
  await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p,['alex','mira',...small.ids],'integrated-native');
  await profileCycle(p,'integrated-native');
  await backupFile(p,'invalid backup');await p.waitForTimeout(300);
  assert.equal((await status(p)).locked,false);await pureRead(p,'bound invalid backup remains ready');
  // view may still be open following harmless invalid preview.
  if(!(await p.locator('#backup-file').count()))throw Error('backup input missing');
  if(!(await p.locator('#backup-export-btn').isVisible()))await tap(p,'#view-toggle');
  await p.locator('#backup-file').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(initial.checkpoint)});
  await p.locator('#backup-review[open]').waitFor();
  await tap(p,'#backup-apply',true);await ready(p,['alex','mira',...small.ids],'integrated-native');await pureRead(p,'bound backup success');
  await tap(p,'#view-toggle');await tap(p,'#reset-btn',true);await ready(p,['alex','mira'],'integrated-native');await pureRead(p,'bound reset success');
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),small.raw);
 }finally{await c.close();}
 }
 // Separate documents: a preview or a restore can lock the actual session
 // synchronously, without any StorageEvent or native root replacement.
 for(const kind of ['preview','restore']){
  const {c,p}=await context(small,initial.checkpoint);
  try{
   await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p,['alex','mira',...small.ids],'integrated-native');
   if(kind==='preview'){await tap(p,'#view-toggle');await injectNativeStorageFailure(p,'change','#backup-file',bound);await p.locator('#backup-file').setInputFiles({name:'preview.json',mimeType:'application/json',buffer:Buffer.from(initial.checkpoint)});}
   else{await backupFile(p,initial.checkpoint);await p.locator('#backup-review[open]').waitFor();await injectNativeStorageFailure(p,'click','#backup-apply',bound);await tap(p,'#backup-apply');}
   await p.waitForFunction(()=>__LifeSimWorldReadQA.status().locked&&__LifeSimWorldReadQA.status().sessionLocked);
   await unfault(p);assert.equal((await status(p)).adopted,false);assert.equal((await pureRead(p,'bound '+kind+' inner lock',false)).reason,'read-session-not-adopted');
  }finally{await c.close();}
 }
}
async function memoryComparison(){
 const results=[];
 // Fresh browser process per arm, same 320x568, seed, 3 evictions,
 // repeated trusted open/peer/close, settling interval and RSS protocol.
 for(const control of [true,false]){
  const launch=await webkit.launch(),initial=bind(small),{c,p}=await context(small,initial.checkpoint,{width:320,height:568},launch);
  const arm=control?'control':'candidate',samples=[];
  let ids=['alex','mira',...small.ids];
  async function settled(label){
   await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
   await p.waitForFunction(()=>window.__LifeSimWorldReadQA?.status().ready===true);
   assert.equal((await status(p)).locked,false);
   assert.equal((await status(p)).adopted,!control);
   await p.waitForTimeout(1500);
   const start=(await status(p)).requests;
   for(let i=0;i<8;i++){
    await tap(p,'#pick-'+ids[0]);await tap(p,'#plan-peek');
    if(ids.length>1)await tap(p,'#queue-'+ids.at(-1));
    await tap(p,'#queue-close');
   }
   assert.equal((await status(p)).requests-start,control?0:8*(ids.length>1?2:1));
   await p.waitForTimeout(1500);
   const sample=memory('matched '+arm+' '+label);assert.ok(sample?.aggregateBrowserRssKiB>0,'RSS sample unavailable');
   samples.push({label,aggregateBrowserRssKiB:sample.aggregateBrowserRssKiB,processes:sample.processes.filter(x=>/MiniBrowser|WPEWebProcess|WPENetworkProce|GPUProcess/.test(x.comm))});
  }
  try{
   await p.goto(url+(control?'&world-read-control=1':''),{waitUntil:'domcontentloaded'});await settled('4');
   for(const id of ['alex','mira',small.ids[1]]){
    await registry(p);await tap(p,'.r91-registry-filters summary');await p.locator('#cas-registry-filter').selectOption('resident');await tap(p,'#cas-profile-'+id);await tap(p,'#cas-evict-'+id,true);
    ids=ids.filter(x=>x!==id);await settled(String(ids.length));
   }
   results.push({arm,samples});
  }finally{await c.close();await launch.close();}
 }
 const control=results[0].samples,candidate=results[1].samples;
 const growth=s=>s.at(-1).aggregateBrowserRssKiB-s[0].aggregateBrowserRssKiB;
 console.log('WORLD_READ_MATCHED_MEMORY',JSON.stringify({controlGrowthKiB:growth(control),candidateGrowthKiB:growth(candidate),differenceKiB:growth(candidate)-growth(control),results,limits:'one matched pair, fresh browser per arm, sampled aggregate RSS/shared pages, per-process VmHWM; WebKit JS heap and forced GC unavailable through Playwright; no causal/device claim or arbitrary new threshold'}));
}

try{
 memory('before');
 {
 const {c,p}=await context(small);
 try{
  await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p,['alex','mira',...small.ids],'legacy-v1');
  await plan(p,small.ids[0],'mira');await bench(p,'V1 four active',16);
  await p.reload({waitUntil:'domcontentloaded'});await ready(p,['alex','mira',...small.ids],'legacy-v1');
  await plan(p,'alex',small.ids[1]);
  await staleTab(c,p,bound);
 }finally{await c.close();}
 }
 {
 const initial=bind(small),{c,p}=await context(small,initial.checkpoint,{width:320,height:568});
 try{
  await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p,['alex','mira',...small.ids],'integrated-native');
  await plan(p,'alex',small.ids[0]);await bench(p,'bound four active',16);
  let ids=['alex','mira',...small.ids];
  for(const id of ['alex','mira',small.ids[1]]){
   await tap(p,'#view-toggle');await tap(p,'#menu-cas-create-btn');await p.locator('#cas-create-dialog[open]').waitFor();
   await tap(p,'.r91-registry-filters summary');
   await p.locator('#cas-registry-filter').selectOption('resident');
   await tap(p,'#cas-profile-'+id);
   await tap(p,'#cas-evict-'+id,true);ids=ids.filter(x=>x!==id);const v=await ready(p,ids,'integrated-native');
   assert.equal(v.people.find(x=>x.id===id).status,'unhoused');assert.equal(v.people.find(x=>x.id===id).lotId,null);
   await plan(p,ids[0],ids.at(-1));await bench(p,'bound '+ids.length+' active',16);
  }
  await p.reload({waitUntil:'domcontentloaded'});await ready(p,ids,'integrated-native');await pureRead(p,'CAS-only reload');
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),small.raw,'bound preserves original source');
  await staleTab(c,p,bound);
 }finally{await c.close();}
 }
 {
 const {c,p}=await context(large,largeBound.checkpoint);
 try{
  await p.goto(url,{waitUntil:'domcontentloaded'});const v=await ready(p,large.ids,'integrated-native');
  assert.deepEqual(v.people.map(x=>({id:x.id,status:x.status})).sort((a,b)=>a.id.localeCompare(b.id)),largeBound.directory.sort((a,b)=>a.id.localeCompare(b.id)));
  await plan(p,large.ids[0],large.ids[1]);await bench(p,'archive-rich 200+ bound',50,true);
 }finally{await c.close();}
 }
 {
 const {c,p}=await context({raw:'{invalid-native-save'});
 try{await p.goto(url,{waitUntil:'domcontentloaded'});await p.locator('#loading').waitFor({state:'hidden',timeout:110000});
 assert.equal((await status(p)).locked,true);await pureRead(p,'invalid V1 fallback',false);
 assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),'{invalid-native-save');
 }finally{await c.close();}
 }
 await extraLifecycle();
 await browser.close();
 await memoryComparison();
 assert.deepEqual(errors,[]);
 console.log('WORLD_READ_BROWSER_PASS',JSON.stringify({sha,webkit:browser.version(),evidence,errors}));
}finally{await browser.close();}
