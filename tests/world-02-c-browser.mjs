/** Real assembled mobile WebKit C composition. Isolated synthetic profiles.
 * One 240s wall ceiling; historical helper is an exact writer slice, not an
 * assembled historical game. No physical iPhone claim and no runtime shortcuts.
 */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {webkit} from 'playwright';
import {SOURCE_KEY,BOUND_KEY,fixture,loadVerifiedCorpus,createNativeStorageReader,copy,ok,sha256,historicalText} from './world-02-c-storage-fixture.mjs';

const corpus=loadVerifiedCorpus();
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const tree=execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();
assert.equal(head,process.env.WORLD_BOUND_SHA,'exact checked-out assembled candidate');
const [state,registry,owner,onboarding,outdoor]=await Promise.all([
 import('../src/city/persisted-state.js'),import('../src/resident-registry.js'),
 import('../src/city/live-owner-read.js'),import('../src/ui-onboarding.js'),import('../src/outdoor-proposals.js')
]);
const top=ok(owner.createLegacyLocalOwnerTopology()),reader=await createNativeStorageReader();
const url='http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1';
const started=performance.now(),results=[],contexts=[],errors=[];
const browser=await webkit.launch();
const log=value=>console.log(JSON.stringify(value));
mkdirSync('artifacts/world-02-c',{recursive:true});
function evidence(status,error=null){
 const report={kind:'world-02-c-assembled-browser',status,head,tree,corpusSha256:corpus.seal,
  engine:'Playwright WebKit',physicalIPhone:false,elapsedMs:performance.now()-started,budgetMs:240000,results,errors,
  ...(error?{error:String(error?.stack||error)}:{})};
 writeFileSync('artifacts/world-02-c/browser.json',JSON.stringify(report,null,2)+'\n');return report;
}
function recordResult(result){results.push(result);evidence('running');log({kind:'world-02-c-browser-stage',stage:result.stage,elapsedMs:performance.now()-started});}
const allStrings=value=>typeof value==='string'?[value]:Array.isArray(value)?value.flatMap(allStrings):value&&typeof value==='object'?Object.values(value).flatMap(allStrings):[];
const stored=p=>p.evaluate(({source,key})=>({source:localStorage.getItem(source),bound:localStorage.getItem(key)}),{source:SOURCE_KEY,key:BOUND_KEY});
const counters=p=>p.evaluate(()=>({source:Number(sessionStorage.getItem('c-source-writes')||0),bound:Number(sessionStorage.getItem('c-bound-writes')||0)}));
const storageDurations=p=>p.evaluate(()=>({setItemMs:Number(sessionStorage.getItem('c-storage-set-ms')||0),getItemMs:Number(sessionStorage.getItem('c-storage-get-ms')||0),scope:'all actual production-key storage calls in this profile, excluding asset/setup time'}));
const current=p=>p.evaluate(()=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()));
const status=p=>p.evaluate(()=>window.__LifeSimWorldReadQA?.status()??null);
const equalPair=(actual,expected)=>assert.deepEqual(actual,expected,'exact two-key raw pair');
const parse=pair=>{const r=ok(state.parseCityEnvelope(pair.bound,top.catalog,top.mapping));assert.equal(ok(state.readCitySourceFence(r.envelope)).source,pair.source);return r;};
async function tap(p,selector){
 const node=typeof selector==='string'?p.locator(selector):selector;
 assert.equal(await node.count(),1,'one actual UI control');
 await node.waitFor({state:'visible'});
 const before=await p.evaluate(()=>Number(sessionStorage.getItem('c-trusted-touches')||0));await node.tap();
 await p.waitForFunction(n=>Number(sessionStorage.getItem('c-trusted-touches')||0)>n,before,{timeout:12000});
}
async function ready(p,timeout=65000){
 // One deadline across the automatic native-to-city reload and final readiness.
 await p.waitForFunction(()=>document.querySelector('#loading')?.hidden===true&&
  window.__LifeSimWorldReadQA?.status().ready===true,null,{timeout});
 const s=await status(p);assert.ok(s.lease&&!s.locked&&!s.v1WriteUncertain&&!s.boundWriteUncertain);
 assert.equal(JSON.parse((await stored(p)).bound).kind,'lifesim-city-save');
 assert.equal((await current(p)).paused,true,'explicit existing paused diagnostic URL');
 return s;
}
async function profile(pair,{width=390,height=844}={}){
 const c=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'block',acceptDownloads:true});
 contexts.push(c);c.setDefaultTimeout(12000);c.setDefaultNavigationTimeout(30000);
 await c.addInitScript(({pair,source,key,tour})=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  const set=Storage.prototype.setItem,get=Storage.prototype.getItem;
  const metricAdd=(name,ms)=>set.call(sessionStorage,name,String(Number(get.call(sessionStorage,name)||0)+ms));
  // Empty fresh contexts only. A second same-origin page must never reseed.
  if(localStorage.getItem(source)===null&&localStorage.getItem(key)===null){
   if(pair.source!==null)set.call(localStorage,source,pair.source);
   if(pair.bound!==null)set.call(localStorage,key,pair.bound);
  }
  set.call(localStorage,tour,'done');
  window.__cTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted){window.__cTouches++;set.call(sessionStorage,'c-trusted-touches',String(Number(sessionStorage.getItem('c-trusted-touches')||0)+1));}},true);
  Storage.prototype.setItem=function(k,v){
   if(this===localStorage&&(k===source||k===key)){
    const metric=k===source?'c-source-writes':'c-bound-writes';
    set.call(sessionStorage,metric,String(Number(sessionStorage.getItem(metric)||0)+1));
    if(k===key&&typeof v==='string'){
     try{if(JSON.parse(v)?.kind==='lifesim-city-save'&&!sessionStorage.getItem('c-first-city'))set.call(sessionStorage,'c-first-city',v);}catch{}
    }
   }
   const measured=this===localStorage&&(k===source||k===key),at=performance.now();
   try{return set.call(this,k,v);}finally{if(measured)metricAdd('c-storage-set-ms',performance.now()-at);}
  };
  Storage.prototype.getItem=function(k){
   const measured=this===localStorage&&(k===source||k===key),at=performance.now();
   try{return get.call(this,k);}finally{if(measured)metricAdd('c-storage-get-ms',performance.now()-at);}
  };
 },{pair,source:SOURCE_KEY,key:BOUND_KEY,tour:onboarding.UI_TOUR_STORAGE_KEY});
 const p=await c.newPage();p.on('pageerror',e=>errors.push({url:p.url(),message:e.message}));
 p.on('crash',()=>errors.push({url:p.url(),message:'page crashed'}));p.on('dialog',d=>void d.accept());
 return {c,p};
}
async function download(p,selector){
 const [event]=await Promise.all([p.waitForEvent('download'),tap(p,selector)]);
 const path=await event.path();assert.ok(path);const text=readFileSync(path,'utf8');
 return {text,name:event.suggestedFilename()};
}
async function portableDownload(p){
 // File delivery is asynchronous. Observe the exact durable pair in the
 // same call that turns the native JSON Blob into its download URL; a later
 // autosave may legitimately persist the subsequent export notification.
 await p.evaluate(({source,key})=>{
  const create=URL.createObjectURL;window.__cPortableWitnesses=[];
  URL.createObjectURL=function(blob){
   const url=create.call(this,blob);
   if(blob instanceof Blob&&blob.type==='application/json;charset=utf-8')
    __cPortableWitnesses.push({url,pair:{source:localStorage.getItem(source),bound:localStorage.getItem(key)},
     ready:window.__LifeSimWorldReadQA.status(),rootBytes:window.__LifeSimWorldReadQA.rootBytes()});
   return url;
  };
  window.__cRestorePortableObserver=()=>{URL.createObjectURL=create;delete window.__cRestorePortableObserver;return __cPortableWitnesses;};
 },{source:SOURCE_KEY,key:BOUND_KEY});
 let out,witnesses;
 try{out=await download(p,'#backup-export-btn');}
 finally{witnesses=await p.evaluate(()=>__cRestorePortableObserver());}
 assert.equal(witnesses.length,1,'one actual native JSON export Blob');
 const witness=witnesses[0];assert.ok(witness.ready.ready&&!witness.ready.locked&&witness.ready.lease);
 assert.equal(out.text,witness.pair.bound,'download is the exact durable city at native Blob creation');
 recordResult({stage:'portable-export-same-call',witness,laterPair:await stored(p)});
 return {...out,witness};
}
async function rawExport(p){
 const before=await stored(p),count=await counters(p);
 const out=await download(p,'#city-recovery-export'),bundle=JSON.parse(out.text);
 assert.equal(bundle.kind,'lifesim-storage-recovery');assert.equal(bundle.schema,1);
 equalPair(await stored(p),before);assert.deepEqual(await counters(p),count,'raw export never invokes save');
 assert.equal(bundle.observations.length,2);
 for(const observed of bundle.observations){
  if(before.source===null)assert.equal(observed.source.status,'missing');else {assert.equal(observed.source.status,'value');assert.equal(observed.source.bytes,before.source);}
  if(before.bound===null)assert.equal(observed.bound.status,'missing');else {assert.equal(observed.bound.status,'value');assert.equal(observed.bound.bytes,before.bound);}
 }
 return out;
}
async function choosePortable(p,text){
 await tap(p,'#view-toggle');
 const [chooser]=await Promise.all([p.waitForEvent('filechooser'),tap(p,'#backup-import-btn')]);
 await chooser.setFiles({name:'world-c-portable.json',mimeType:'application/json',buffer:Buffer.from(text)});
 await p.locator('#backup-review[open]').waitFor({state:'visible'});
}
async function recoveryLayout(p,{uncertainty=false}={}){
 const info=await p.evaluate(()=>{
  const panel=document.querySelector('#city-save-recovery'),box=panel.getBoundingClientRect(),dialog=panel.closest('dialog');
  const notice=panel.querySelector('#city-recovery-uncertainty'),noticeBox=notice?.getBoundingClientRect(),dialogBox=dialog?.getBoundingClientRect();
  const buttons=[...panel.querySelectorAll('button'),...(dialog?[dialog.querySelector('#city-recovery-close')]:[])].filter(e=>e&&!e.hidden&&e.getClientRects().length).map(e=>{
   const r=e.getBoundingClientRect();return {id:e.id,w:r.width,h:r.height,label:e.textContent?.trim()||e.getAttribute('aria-label')};
  });
  const message=n=>[n?.querySelector('strong')?.textContent,n?.querySelector('span')?.textContent];
  return {viewport:innerWidth,scroll:document.documentElement.scrollWidth,box:{x:box.x,w:box.width},buttons,
   region:panel.getAttribute('role'),label:panel.getAttribute('aria-labelledby'),
   status:document.querySelector('#city-recovery-status')?.getAttribute('aria-live'),
   notice:notice?{role:notice.getAttribute('role'),hidden:notice.hidden,inline:notice.classList.contains('save-uncertainty-inline'),
    message:message(notice),canonical:message(document.getElementById('save-uncertainty')),
    unique:document.querySelectorAll('#city-recovery-uncertainty').length===1,entries:notice.querySelectorAll('[data-save-recovery]').length,
    focused:document.activeElement===notice,described:dialog?.getAttribute('aria-describedby'),
    exportDescribed:panel.querySelector('#city-recovery-export')?.getAttribute('aria-describedby'),
    within:Boolean(dialogBox&&noticeBox.width>0&&noticeBox.height>0&&noticeBox.top>=dialogBox.top&&noticeBox.bottom<=dialogBox.bottom&&noticeBox.left>=dialogBox.left&&noticeBox.right<=dialogBox.right)}:null};
 });
 assert.ok(info.scroll<=info.viewport+1,'no horizontal page overflow');
 assert.ok(info.box.w<=info.viewport+1);
 assert.equal(info.region,'region');assert.ok(info.label);assert.equal(info.status,'polite');
 for(const b of info.buttons){assert.ok(b.w>=43.5&&b.h>=43.5,b.id+' has 44px touch target');assert.ok(b.label);}
 if(uncertainty){
  assert.equal(info.viewport,320);assert.ok(info.notice,'uncertain import shows an in-modal warning at 320px');
  const n=info.notice;assert.equal(n.role,'alert');assert.equal(n.hidden,false);assert.equal(n.inline,true);
  assert.deepEqual(n.message,n.canonical);assert.match(n.message.join(' '),/Запись заблокирована.*Перезагрузите/);
  assert.equal(n.unique,true);assert.equal(n.entries,0);assert.equal(n.focused,true);assert.equal(n.within,true);
  assert.equal(n.described,'city-recovery-uncertainty');assert.equal(n.exportDescribed,'city-recovery-uncertainty');
 }
 return info;
}
async function selectRecoveryBranch(p){
 const options=await p.locator('#city-recovery-branch option').evaluateAll(nodes=>nodes.map(n=>({value:n.value,text:n.textContent})).filter(n=>n.value));
 const selected=options.find(x=>x.value.startsWith('source-'))||options[0];assert.ok(selected,'actual validated native recovery branch');
 await p.locator('#city-recovery-branch').selectOption(selected.value);
 await tap(p,'#city-recovery-choose-branch');
 await p.locator('#city-recovery-preview').waitFor({state:'visible'});
 assert.equal(await p.locator('#city-recovery-apply').isDisabled(),true);
 await tap(p,p.locator('label.city-recovery-ack'));
 assert.equal(await p.locator('#city-recovery-confirm-copy').isChecked(),true);
 assert.equal(await p.locator('#city-recovery-apply').isEnabled(),true);
 return selected;
}
async function oneTrustedFlowerEdit(p){
 const beforePair=await stored(p),before=reader.readPair(beforePair),sku='garden.flower.calendula',candidates=[];
 for(let x=15;x<=23;x+=2)for(let z=-9;z<=9;z+=2){
  const pose={x,z,yaw:0},proposal=outdoor.previewOutdoorFeatureEdit(before,{operation:'place',itemId:sku,pose});
  if(proposal.ok)candidates.push({pose,cost:proposal.cost});
 }
 assert.ok(candidates.length,'native placement proposals provide a real affordable visible target');
 await tap(p,'#home-open');await tap(p,'#home-outdoors');
 const parcel=action=>'[data-parcel-action="'+action+'"]';
 await tap(p,parcel('group:garden'));await tap(p,parcel('pick:'+sku));
 const project=()=>p.evaluate(async candidates=>{
  const {Application,Vec3}=await import('playcanvas');
  const camera=Application.getApplication().root.findByName('Camera').camera;
  const canvas=document.querySelector('#game-canvas'),rect=canvas.getBoundingClientRect();
  for(const candidate of candidates){
   const point=candidate.pose,v=camera.worldToScreen(new Vec3(point.x,-.53,point.z));
   const x=Math.round(v.x+rect.left),y=Math.round(v.y+rect.top);
   if([[0,0],[-5,0],[5,0],[0,-5],[0,5]].every(([dx,dy])=>document.elementFromPoint(x+dx,y+dy)===canvas))
    return {x,y,cost:candidate.cost};
  }return null;
 },candidates);
 let point=await project();
 for(let n=0;!point&&n<3;n++){await tap(p,parcel('zoom-out'));point=await project();}
 assert.ok(point,'actual PlayCanvas camera exposes unoccluded valid ground');
 const touches=await p.evaluate(()=>window.__cTouches);await p.touchscreen.tap(point.x,point.y);
 assert.ok(await p.evaluate(n=>window.__cTouches>n,touches));
 assert.equal(await p.locator(parcel('apply')).isEnabled(),true);
 const writes=await counters(p);await tap(p,parcel('apply'));
 const afterPair=await stored(p),after=reader.readPair(afterPair),count=await counters(p);
 assert.equal(count.bound-writes.bound,1,'one physical city write for the trusted editor command');
 assert.equal(count.source,writes.source);assert.equal(afterPair.source,beforePair.source);
 assert.equal(after.shop.credits,before.shop.credits-point.cost);
 assert.equal(after.world.outdoors.features.length,before.world.outdoors.features.length+1);
 assert.equal(after.financialHistory.nextId,before.financialHistory.nextId+1);
 assert.equal(after.financialHistory.entries.length,before.financialHistory.entries.length+1);
 assert.deepEqual(after.financialHistory.entries.slice(0,-1),before.financialHistory.entries);
 const row=after.financialHistory.entries.at(-1);
 assert.equal(row.kind,'purchase');assert.equal(row.delta,-point.cost);
 assert.equal(row.ownedEffect?.domain,'finance');assert.equal(row.ownedEffect?.householdId,top.mapping.householdId);
 assert.equal(row.ownedEffect?.lotId,top.mapping.lotId);
 assert.deepEqual((await current(p)).financialHistory,after.financialHistory,'handler retains the kernel-confirmed finance annotation');
 // A completed single-flower batch consumes the draft and returns to yard browse.
 const editor=p.locator('#parcel-editor');
 assert.equal(await editor.isVisible(),true,'editor remains open after successful placement');
 assert.equal(await editor.getAttribute('data-stage'),'browse','single-item confirmation returns to browse');
 assert.equal(await p.locator(parcel('apply')).count(),0,'consumed draft exposes no confirmation control');
 assert.equal(await p.locator(parcel('group:garden')).isVisible(),true,'yard browse choices restored');
 assert.match(await editor.locator('output').innerText(),/^Размещено 1 из 1 ·/,'single-item batch reports completed placement');
 await p.screenshot({path:'artifacts/world-02-c/editor-confirmed-390.png'});
 await tap(p,parcel('exit'));await p.reload({waitUntil:'domcontentloaded'});await ready(p);
 const reloaded=reader.readPair(await stored(p));
 assert.deepEqual(reloaded.world.outdoors,after.world.outdoors);
 assert.deepEqual(reloaded.financialHistory,after.financialHistory);
 assert.deepEqual((await current(p)).financialHistory,after.financialHistory);
 assert.equal(reloaded.shop.credits,after.shop.credits);
 recordResult({stage:'trusted-flower-editor-one-write-reload',price:point.cost,receiptId:row.id});
}
async function continueImportedPaidOnce(p){
 const began=performance.now(),initialPair=await stored(p),before=reader.readPair(initialPair),initialCounts=await counters(p);
 const initialLive=await current(p);
 assert.equal(initialLive.paused,true);assert.equal(initialLive.autonomy.enabled,false);
 const pending={home:copy(before.homeMarket.orders[0]),pantry:copy(before.kitchen.pantryDeliveries[0]),ready:copy(before.kitchen.deliveries[0])};
 assert.equal(before.homeMarket.orders.length,1);assert.equal(before.kitchen.pantryDeliveries.length,1);assert.equal(before.kitchen.deliveries.length,1);
 const due=Math.max(...Object.values(pending).map(order=>order.dueAt));
 assert.ok(due-before.minutes>0&&due-before.minutes<=18,'frozen imported paid orders remain due within the native 18-minute delivery interval');
 const receiptIds=[
  pending.home.id.replace(/^home-order-/,'home-delivery-purchase-'),
  pending.pantry.id.replace(/^pantry-order-/,'pantry-delivery-purchase-'),
  pending.ready.id.replace(/^ready-order-/,'ready-food-purchase-')
 ];
 for(const id of receiptIds)assert.equal(before.financialHistory.entries.filter(row=>row.id===id).length,1,'one existing native purchase receipt '+id);
 const projection=root=>copy({shop:root.shop,financialHistory:root.financialHistory,
  homeOrders:root.homeMarket.orders,pantryOrders:root.kitchen.pantryDeliveries,readyOrders:root.kitchen.deliveries,
  inventory:root.world.furniture.instances,pantry:root.kitchen.pantry,prepared:root.kitchen.prepared});
 assert.deepEqual(projection(initialLive),projection(before),'imported live native effects equal the actual durable city inverse');
 const expectedPantry={...before.kitchen.pantry,[pending.pantry.ingredientId]:before.kitchen.pantry[pending.pantry.ingredientId]+pending.pantry.units};
 const expectedPrepared=copy(before.kitchen.prepared),meal=expectedPrepared.find(row=>row.recipeId===pending.ready.recipeId);
 if(meal)meal.portions++;else expectedPrepared.push({recipeId:pending.ready.recipeId,portions:1});
 assert.equal(before.world.furniture.instances.filter(row=>row.instanceId===pending.home.instanceId).length,0);
 function arrived(root){
  assert.ok(root.minutes>=due,'actual native clock reached the paid deadlines');
  assert.equal(root.homeMarket.orders.length,0);assert.equal(root.kitchen.pantryDeliveries.length,0);assert.equal(root.kitchen.deliveries.length,0);
  assert.deepEqual(root.shop,before.shop,'arrival never debits the wallet again');
  assert.deepEqual(root.financialHistory,before.financialHistory,'arrival adds no purchase receipt or changes its finance annotation');
  for(const id of receiptIds)assert.equal(root.financialHistory.entries.filter(row=>row.id===id).length,1);
  const items=root.world.furniture.instances.filter(row=>row.instanceId===pending.home.instanceId);
  assert.equal(items.length,1,'the paid furniture instance arrives once');
  assert.equal(items[0].itemDefinitionId,pending.home.itemId);assert.equal(items[0].purchasePriceCredits,pending.home.price);
  assert.equal(items[0].location,'storage');
  assert.deepEqual(root.world.furniture.instances.filter(row=>row.instanceId!==pending.home.instanceId),before.world.furniture.instances);
  assert.deepEqual(root.kitchen.pantry,expectedPantry,'the paid ingredient pack arrives once');
  assert.deepEqual(root.kitchen.prepared,expectedPrepared,'the paid ready-meal portion arrives once');
 }
 async function resume(){
  const view=await current(p);assert.equal(view.paused,true);
  if(view.speed!==3)await tap(p,'#speed-btn');
  assert.equal((await current(p)).speed,3,'actual speed UI selects native x3');
  await tap(p,'#pause-btn');assert.equal((await current(p)).paused,false,'actual pause UI resumes native time');
 }
 async function pauseAndRead(){
  const count=await counters(p);await tap(p,'#pause-btn');
  const live=await current(p);assert.equal(live.paused,true);
  const pair=await stored(p),root=reader.readPair(pair),after=await counters(p);
  assert.equal(pair.source,initialPair.source);assert.equal(after.source,initialCounts.source);
  assert.ok(after.bound>count.bound,'manual pause uses the actual confirmed save path');
  assert.deepEqual(projection(live),projection(root),'paused save preserves live and durable native finance annotations and paid effects');
  return root;
 }
 // Native deliveries share an 18-minute interval. The real game advances .30
 // minute per .10 / speed seconds: about two seconds at x3, without clock edits.
 await resume();
 await p.waitForFunction(({due,home,pantry,ready})=>{
  const raw=window.__LifeSimWorldReadQA?.rootBytes();if(!raw)return false;
  const root=JSON.parse(raw);
  return root.minutes>=due&&!root.homeMarket.orders.some(order=>order.id===home)&&
   !root.kitchen.pantryDeliveries.some(order=>order.id===pantry)&&!root.kitchen.deliveries.some(order=>order.id===ready);
 },{due,home:pending.home.id,pantry:pending.pantry.id,ready:pending.ready.id},{timeout:12000,polling:100});
 const settled=await pauseAndRead();arrived(settled);
 const settledEffects=projection(settled),arrivalWallMs=performance.now()-began;
 await p.reload({waitUntil:'domcontentloaded'});await ready(p);
 const reloaded=reader.readPair(await stored(p));arrived(reloaded);
 assert.deepEqual(projection(reloaded),settledEffects,'reload retains each single delivery and the original purchase ledger');
 assert.deepEqual(projection(await current(p)),settledEffects,'reloaded runtime retains the same native effects');
 const resumedAt=reloaded.minutes;
 await resume();
 await p.waitForFunction(target=>{
  const raw=window.__LifeSimWorldReadQA?.rootBytes();return raw&&JSON.parse(raw).minutes>=target-1e-7;
 },resumedAt+.9,{timeout:12000,polling:100});
 const after=await pauseAndRead();arrived(after);
 assert.deepEqual(projection(after),settledEffects,'further real ticks after reload do not duplicate stock, inventory, debit or purchase receipt');
 const finalCounts=await counters(p);
 recordResult({stage:'portable-native-paid-continuation-once',wallMs:performance.now()-began,arrivalWallMs,
  gameElapsedMinutes:settled.minutes-before.minutes,postReloadGameElapsedMinutes:after.minutes-resumedAt,
  dueAt:due,orders:Object.fromEntries(Object.entries(pending).map(([kind,order])=>[kind,order.id])),purchaseReceiptIds:receiptIds,
  sourceWrites:finalCounts.source-initialCounts.source,boundWrites:finalCounts.bound-initialCounts.bound,viewport:320});
}
async function boundedWork(){
 // Main actual current bound differs from the frozen V1 in all meaningful domains.
 const f=fixture('BFOREIGN'),main=await profile(f.pair),mainStart=performance.now();
 await main.p.goto(url,{waitUntil:'domcontentloaded'});await ready(main.p);
 const first=await main.p.evaluate(()=>sessionStorage.getItem('c-first-city'));assert.ok(first,'real ready-callback cutover occurred');
 const firstDecoded=ok(state.parseCityEnvelope(first,top.catalog,top.mapping));
 assert.deepEqual(registry.snapshotIndependentHousehold(firstDecoded.root),f.expected,'cutover uses captured durable state, not boot mutations');
 assert.equal((await stored(main.p)).source,f.pair.source);
 assert.equal((await counters(main.p)).source,0,'C never rewrites V1');
 const initialView=await current(main.p);assert.ok(initialView.phoneCalls.active&&initialView.additionalSocial);
 assert.equal(initialView.homeMarket.orders.length,1);assert.equal(initialView.kitchen.pantryDeliveries.length,1);assert.equal(initialView.kitchen.deliveries.length,1);
 recordResult({stage:'ready-migration-reload',ms:performance.now()-mainStart,firstCitySha256:sha256(first),storage:await storageDurations(main.p)});

 // A real same-origin modern page is denied the held common lease; raw export
 // remains usable there without the game root or any storage-write capability.
 const blocked=await main.c.newPage();blocked.on('pageerror',e=>errors.push({url:blocked.url(),message:e.message}));
 await blocked.goto(url,{waitUntil:'domcontentloaded'});
 await blocked.locator('#city-save-recovery').waitFor({state:'visible'});
 assert.match(await blocked.locator('#city-save-recovery').innerText(),/другой вкладке/);
 assert.equal(await blocked.evaluate(()=>typeof window.__LifeSimWorldReadQA),'undefined');
 const lockedBefore=await stored(blocked);await rawExport(blocked);equalPair(await stored(blocked),lockedBefore);
 assert.deepEqual(await counters(blocked),{source:0,bound:0});await blocked.close();
 await oneTrustedFlowerEdit(main.p);

 await tap(main.p,'#view-toggle');
 const portable=await portableDownload(main.p);
 assert.equal(portable.witness.pair.source,f.pair.source,'portable export preserves original source fence');
 const exported=ok(state.parseCityEnvelope(portable.text,top.catalog,top.mapping)),expected=registry.snapshotIndependentHousehold(exported.root);
 assert.ok(exported.root.phoneCalls.active&&exported.root.additionalSocial);
 await tap(main.p,'#view-close');

 // Empty independent device, real file chooser / confirmation / reload.
 const clean=await profile({source:null,bound:null},{width:320,height:568}),cleanStart=performance.now();
 await clean.p.goto(url,{waitUntil:'domcontentloaded'});await ready(clean.p);
 assert.equal((await stored(clean.p)).source,null,'trusted empty boot writes only city key');
 const beforePreview=await stored(clean.p),countsBefore=await counters(clean.p);
 await choosePortable(clean.p,portable.text);
 equalPair(await stored(clean.p),beforePreview);assert.deepEqual(await counters(clean.p),countsBefore);
 const previewClock=(await current(clean.p)).minutes;
 await clean.p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert.equal((await current(clean.p)).minutes,previewClock,'preview pauses runtime without a persisted pause write');
 const navigation=clean.p.waitForNavigation({waitUntil:'domcontentloaded'});
 await tap(clean.p,'#backup-apply');await navigation;await ready(clean.p);
 const imported=await stored(clean.p);assert.equal(imported.source,null);
 assert.deepEqual(registry.snapshotIndependentHousehold(parse(imported).root),expected,'portable import/reload has no additional effect');
 assert.equal((await counters(clean.p)).source,0);
 recordResult({stage:'portable-clean-profile-import-reload',ms:performance.now()-cleanStart,portableSha256:sha256(portable.text),viewport:320,storage:await storageDurations(clean.p)});
 await continueImportedPaidOnce(clean.p);

 // An actual returned-write ambiguity at the normal portable confirmation:
 // new epoch is durable, the old document fences, and recovery downloads raw
 // observations without another attempted save. This is the 320px recovery UI.
 await choosePortable(clean.p,portable.text);
 const beforeUncertain=await stored(clean.p);
 await clean.p.evaluate(key=>{
  const original=Storage.prototype.setItem;let armed=true,writes=0;
  Storage.prototype.setItem=function(k,v){
   if(this===localStorage&&k===key&&armed){armed=false;writes++;original.call(this,k,v);throw Error('synthetic after-write acknowledgement failure');}
   return original.call(this,k,v);
  };
  window.__cEndFault=()=>{Storage.prototype.setItem=original;delete window.__cEndFault;return writes;};
 },BOUND_KEY);
 await tap(clean.p,'#backup-apply');
 await clean.p.locator('#city-save-recovery').waitFor({state:'visible'});
 assert.equal(await clean.p.evaluate(()=>window.__cEndFault()),1);
 const uncertainPair=await stored(clean.p);assert.notEqual(uncertainPair.bound,beforeUncertain.bound);
 assert.equal(uncertainPair.source,null);assert.deepEqual(registry.snapshotIndependentHousehold(parse(uncertainPair).root),expected);
 const uncertainStatus=await status(clean.p);assert.ok(uncertainStatus.locked&&uncertainStatus.boundWriteUncertain&&!uncertainStatus.adopted);assert.equal(uncertainStatus.sessionLocked,true);
 const uncertainCounts=await counters(clean.p),initialUncertainLayout=await recoveryLayout(clean.p,{uncertainty:true});
 await tap(clean.p,'#city-recovery-close');await clean.p.locator('.city-recovery-dialog').waitFor({state:'detached'});
 assert.equal(await clean.p.locator('dialog:modal').count(),0,'the global warning is no longer behind a modal');
 assert.ok(await clean.p.locator('#save-uncertainty').isVisible());assert.match(await clean.p.locator('#save-uncertainty').innerText(),/Запись заблокирована.*Перезагрузите/s);
 await tap(clean.p,'#save-uncertainty [data-save-recovery]');
 const uncertainLayout=await recoveryLayout(clean.p,{uncertainty:true});await rawExport(clean.p);equalPair(await stored(clean.p),uncertainPair);
 assert.deepEqual(await counters(clean.p),uncertainCounts,'recovery close/reopen/export cannot retry an uncertain write');
 const reopenedStatus=await status(clean.p);assert.ok(reopenedStatus.locked&&reopenedStatus.boundWriteUncertain&&!reopenedStatus.adopted);
 await clean.p.screenshot({path:'artifacts/world-02-c/recovery-uncertain-320.png'});
 recordResult({stage:'uncertain-write-recovery',viewport:320,initialLayout:initialUncertainLayout,layout:uncertainLayout,zeroWritesAfterFence:true});
 await clean.c.close();contexts.splice(contexts.indexOf(clean.c),1);

 // Use a same-origin helper containing the pinned pre-MOB writer function and
 // its complete historical save-safety module. No synthetic storage event.
 const historyPrefix='/__world02-c-history/';
 await main.c.route('**'+historyPrefix+'src/**',async route=>{
  const path=new URL(route.request().url()).pathname.slice(historyPrefix.length);
  await route.fulfill({status:200,contentType:'text/javascript',body:historicalText('pre-mob',path)});
 });
 await main.c.route('**'+historyPrefix+'writer.html',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>Pinned historical writer helper</title>'}));
 const oldSource=historicalText('pre-mob','src/game.js'),a=oldSource.indexOf('function save(silent = false) {'),b=oldSource.indexOf('// GC-04/09: do not retrofit',a);
 assert.ok(a>=0&&b>a);const slice=oldSource.slice(a,b);
 const writer=await main.c.newPage();await writer.goto('http://127.0.0.1:8765'+historyPrefix+'writer.html');
 const beforeFork=await stored(main.p),old=JSON.parse(beforeFork.source);old.shop.credits+=77;
 const oldWrite=await writer.evaluate(async({slice,raw,key,prefix})=>{
  const {writeV1Save}=await import(prefix+'src/qsk-09-save-safety.js');
  const actual=new Function('localStorage','SAVE_KEY','game','writeV1Save',
   'let saveStorageLocked=false,saveFailureNotified=false,savedBiographyKeys=new Set();'+
   'const canWriteGameSave=()=>true,toast=()=>{},biographyFactKeys=()=>[],BIOGRAPHY_DEFINITIONS={};'+slice+'return save(true);');
  return actual(localStorage,key,JSON.parse(raw),writeV1Save);
 },{slice,raw:JSON.stringify(old),key:SOURCE_KEY,prefix:historyPrefix});
 assert.equal(oldWrite,true);await main.p.locator('#city-save-recovery').waitFor({state:'visible'});
 const fork=await stored(main.p);assert.equal(fork.bound,beforeFork.bound);assert.notEqual(fork.source,beforeFork.source);
 const conflict=await rawExport(main.p),observed=JSON.parse(conflict.text);
 assert.ok(allStrings(observed).includes(fork.source)&&allStrings(observed).includes(fork.bound));
 assert.equal(ok(state.nativeRecoveryMaterial(parse(beforeFork).envelope.recovery)).source,f.pair.source);
 equalPair(await stored(main.p),fork);await writer.close();
 recordResult({stage:'historical-noncooperating-writer-conflict',writerSliceSha256:sha256(slice),scope:'exact save writer + full historical safety module in helper page; not full historical game'});
 await main.c.close();contexts.splice(contexts.indexOf(main.c),1);

 // Malformed startup never creates a playable substitute; the recovery panel
 // can validate and select the genuine native branch without editing JSON.
 const nativeFixture=fixture('V1_2'),bad=await profile({source:nativeFixture.pair.source,bound:'{'},{width:320,height:568});
 await bad.p.goto(url,{waitUntil:'domcontentloaded'});await bad.p.locator('#city-save-recovery').waitFor({state:'visible'});
 assert.equal(await bad.p.evaluate(()=>typeof window.__LifeSimWorldReadQA),'undefined');
 assert.deepEqual(await counters(bad.p),{source:0,bound:0});
 await rawExport(bad.p);
 await bad.p.screenshot({path:'artifacts/world-02-c/recovery-startup-320.png'});
 const brokenBefore=await stored(bad.p);await selectRecoveryBranch(bad.p);
 equalPair(await stored(bad.p),brokenBefore);
 await bad.p.evaluate(key=>localStorage.setItem(key,'{"synthetic":"changed-after-preview"}'),BOUND_KEY);
 const changed=await stored(bad.p),beforeStale=await counters(bad.p);
 await tap(bad.p,'#city-recovery-apply');
 assert.match(await bad.p.locator('#city-recovery-status').innerText(),/устарела|недоступна|изменились/);
 equalPair(await stored(bad.p),changed);assert.deepEqual(await counters(bad.p),beforeStale,'stale confirmation performs no write');
 await rawExport(bad.p);await selectRecoveryBranch(bad.p);await recoveryLayout(bad.p);
 const recoveryNavigation=bad.p.waitForNavigation({waitUntil:'domcontentloaded'});
 await tap(bad.p,'#city-recovery-apply');await recoveryNavigation;await ready(bad.p);
 const firstRecovery=await bad.p.evaluate(()=>sessionStorage.getItem('c-first-city'));assert.ok(firstRecovery);
 assert.deepEqual(registry.snapshotIndependentHousehold(ok(state.parseCityEnvelope(firstRecovery,top.catalog,top.mapping)).root),nativeFixture.expected);
 assert.equal((await stored(bad.p)).source,nativeFixture.pair.source);
 recordResult({stage:'malformed-startup-stale-confirm-and-selected-branch-restore',viewport:320});
 await bad.c.close();contexts.splice(contexts.indexOf(bad.c),1);

 // Valid native V1 plus an actual CAS resident, failing its required runtime
 // resource before readiness. No cutover, native save, autosave or play bypass.
 const failedFixture=fixture('V1_3'),failed=await profile(failedFixture.pair,{width:320,height:568});let failedRequests=0;
 await failed.p.route('**/a5-preview/world-g2-runtime-phase.mjs*',route=>{failedRequests++;return route.fulfill({status:503,contentType:'text/javascript',body:'/* synthetic required CAS resource unavailable */'});});
 await failed.p.goto(url,{waitUntil:'domcontentloaded'});
 await failed.p.locator('#cas-startup-recovery-open').waitFor({state:'visible',timeout:45000});
 assert.ok(failedRequests>0,'actual required CAS fetch was rejected');
 equalPair(await stored(failed.p),failedFixture.pair);assert.deepEqual(await counters(failed.p),{source:0,bound:0});
 assert.equal(await failed.p.locator('#cas-startup-reserve').count(),0,'no failed-readiness play bypass');
 await failed.p.screenshot({path:'artifacts/world-02-c/required-startup-failed-320.png'});
 await tap(failed.p,'#cas-startup-recovery-open');await failed.p.locator('#city-save-recovery').waitFor({state:'visible'});
 await recoveryLayout(failed.p);await rawExport(failed.p);
 equalPair(await stored(failed.p),failedFixture.pair);assert.deepEqual(await counters(failed.p),{source:0,bound:0});
 recordResult({stage:'required-CAS-failure-readonly-recovery',viewport:320,failedRequests});
 await failed.c.close();contexts.splice(contexts.indexOf(failed.c),1);

 // Explicit native diagnostic mode keeps its own storage scope. Its early
 // recovery may export raw diagnostic data but cannot replace production C.
 const diagnosticKey=SOURCE_KEY+'.mob-r4-qa',diagnosticPair={source:f.pair.source,bound:portable.text};
 const diagnostic=await profile(diagnosticPair,{width:320,height:568});
 await diagnostic.c.addInitScript(key=>{
  if(location.protocol==='http:'&&window.top===window&&localStorage.getItem(key)===null)localStorage.setItem(key,'{');
 },diagnosticKey);
 await diagnostic.p.goto(url+'&mob=qa',{waitUntil:'domcontentloaded'});
 await diagnostic.p.locator('#city-save-recovery').waitFor({state:'visible'});
 assert.equal(await diagnostic.p.evaluate(()=>typeof window.__LifeSimWorldReadQA),'undefined');
 equalPair(await stored(diagnostic.p),diagnosticPair);
 const diagnosticCounts=await counters(diagnostic.p),raw=await download(diagnostic.p,'#city-recovery-export'),bundle=JSON.parse(raw.text);
 assert.equal(bundle.key,diagnosticKey,'diagnostic recovery observes the actual diagnostic authority');
 assert.equal(bundle.observations[0].bound.bytes,'{');assert.equal(bundle.observations[1].bound.bytes,'{');
 assert.equal(await diagnostic.p.locator('#city-recovery-import').isDisabled(),true);
 const option=await diagnostic.p.locator('#city-recovery-branch option').evaluateAll(nodes=>nodes.find(n=>n.value)?.value??null);
 if(option)await diagnostic.p.locator('#city-recovery-branch').selectOption(option);
 assert.equal(await diagnostic.p.locator('#city-recovery-choose-branch').isDisabled(),true);
 equalPair(await stored(diagnostic.p),diagnosticPair);assert.deepEqual(await counters(diagnostic.p),diagnosticCounts);
 assert.deepEqual(diagnosticCounts,{source:0,bound:0});
 assert.equal(await diagnostic.p.evaluate(key=>localStorage.getItem(key),diagnosticKey),'{');
 recordResult({stage:'native-diagnostic-recovery-scope-readonly',viewport:320,productionUntouched:true});
 assert.deepEqual(errors,[],'no unhandled page errors in the assembled paths');
}
let timer;
try{
 await Promise.race([boundedWork(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('WORLD C assembled path exceeded frozen 240000ms wall ceiling')),240000);})]);
 log(evidence('passed'));
}catch(error){
 evidence('failed',error);
 const page=contexts.flatMap(context=>context.pages()).filter(page=>!page.isClosed()).at(-1);
 if(page)await page.screenshot({path:'artifacts/world-02-c/failure.png'}).catch(()=>{});
 throw error;
}finally{
 clearTimeout(timer);for(const c of contexts)await c.close().catch(()=>{});
 await browser.close();
}
