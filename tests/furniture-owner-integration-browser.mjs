/** Changed owner seam only: cold paused contact -> trusted stop -> durable
 * close/release -> reload -> native completion. Preboot using fixtures do not
 * claim route or new asset/rig qualification. All live hooks are read-only. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {webkit} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy,chooseResidentAction,tickHousehold} from '../src/household.js';
import {enqueueAction} from '../src/action-queue.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {savedResidentActor} from '../src/resident-registry.js';
import {meshyFurnitureSpec} from '../src/meshy-furniture-policy.js';
import {storageExitElapsed,storageInspectionState} from '../src/storage-contact.mjs';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {furnitureSnapshotActor} from './furniture-snapshot-actor.mjs';
const {readStoredPair}=await createNativeStorageReader(),copy=x=>JSON.parse(JSON.stringify(x));
const key=SAVE_KEY,bound=key+'.population-v1',out='artifacts/furniture-owner';mkdirSync(out,{recursive:true});
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const tree=execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();
assert.equal(head,process.env.FURNITURE_OWNER_SHA??head);
const report={head,tree,engine:'webkit',physicalIPhone:false,scope:'changed confirmed stop seam; no route or new source admission claim',cases:[]};
const browser=await webkit.launch();
const cases=[{mode:'v1',who:'mira',sku:'dresser.reed',action:'dresser',surface:'queue'},
 {mode:'city',who:'resident_3',sku:'wardrobe.open',action:'wardrobe',surface:'profile'}];
async function fixture(c){
 let root=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(root,false);
 if(c.who==='resident_3'){
  const made=proposeCharacterCreation(root,{identity:{firstName:'Вера',lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[.13,-.7,.45],outfitId:'female_casualsuit02'}},loadHousehold);
  assert.ok(made.ok,made.reason);assert.equal(made.id,c.who);const admitted=proposeResidentAdmission(made.root,made.id);assert.ok(admitted.ok,admitted.reason);root=admitted.root;
 }
 setHouseholdAutonomy(root,false);root.paused=true;root.otherSim.paused=true;
 const pose=findMarketPlacement(root.world.furniture,root.shop,c.sku);assert.ok(pose);
 const bought=buyMarketItem(root.world.furniture,root.shop,c.sku,pose);assert.ok(bought.ok,bought.reason);root.world.furniture=bought.world;root.shop=bought.shop;
 const actor=savedResidentActor(root,c.who);actor.position=furnitureActionApproach(root.world,c.action,bought.instanceId);
 if(c.who==='resident_3'){
  assert.ok(enqueueAction(root.actionQueues,c.who,{type:'object',actionId:c.action,targetInstanceId:bought.instanceId}));root.paused=false;
  for(let i=0;i<100&&!(actor.action?.phase==='using'&&actor.action.elapsed>=8);i++)tickHousehold(root,.1);
  assert.equal(actor.action?.phase,'using');assert.ok(actor.action.elapsed>=8);root.paused=true;
 }else{assert.ok(chooseResidentAction(root,c.action,false,c.who,bought.instanceId));actor.action.phase='using';actor.action.elapsed=8;}
 root=loadHousehold(copy(root));assert.equal(savedResidentActor(root,c.who).action?.id,c.action);
 const source=JSON.stringify(root),values=new Map([[key,source]]);let envelope=null;
 if(c.mode==='city'){const session=openIndependentStorageSession({getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},key,bound);assert.equal(session.status,'ready',session.reason);assert.ok(session.write().ok);envelope=values.get(bound);}
 return {source,envelope,id:bought.instanceId};
}
try{
 for(const c of cases){
  const seed=await fixture(c),row={...c,id:seed.id,errors:[],frames:[]};report.cases.push(row);
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',recordVideo:{dir:out,size:{width:390,height:844}}});
  await context.addInitScript(({key,bound,source,envelope,tour})=>{
   if(location.protocol!=='http:'||window.top!==window)return;
   if(!sessionStorage.getItem('furniture-owner-seeded')){localStorage.setItem(key,source);if(envelope!==null)localStorage.setItem(bound,envelope);sessionStorage.setItem('furniture-owner-seeded','1');}
   localStorage.setItem(tour,'done');window.__furnitureTrusted=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__furnitureTrusted++;},true);
  },{key,bound,...seed,tour:UI_TOUR_STORAGE_KEY});
  const p=await context.newPage();p.on('pageerror',e=>row.errors.push(e.message));
  const live=()=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
  const pair=()=>p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
  // Both production ingresses adopt City's native writer during boot. The
  // unchanged V1 command itself is covered by b3-main-integration.test.js;
  // do not bypass the production cutover to manufacture a V1 browser PASS.
  const durable=async()=>{const values=await pair();assert.equal(values[0],seed.source);const r=readStoredPair(...values);assert.equal(r.format,'city');return r.root;};
  const ready=()=>p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
  const tap=async selector=>{const before=await p.evaluate(()=>__furnitureTrusted);await p.locator(selector).tap();assert.ok(await p.evaluate(n=>__furnitureTrusted>n,before),'trusted touch '+selector);};
  const frame=()=>p.evaluate(async({who,id})=>{
   const pc=await import('playcanvas'),app=pc.Application.getApplication();await new Promise(r=>app.once('frameend',r));
   const root=JSON.parse(__LifeSimWorldReadQA.rootBytes()),{furnitureSnapshotActor}=await import('/qa/furniture-snapshot-actor.mjs'),actor=furnitureSnapshotActor(root,who);
   return {minutes:root.minutes,paused:root.paused,action:actor.action,position:actor.position,model:__LifeSimFurnitureVisualQA()[id],contact:__LifeSimStorageContactQA(id),reach:__LifeSimStorageReachQA(who),rig:__LifeSimStorageBonesQA(who)};
  },{who:c.who,id:seed.id});
  async function stop(fault,selector){
   await p.evaluate(({selector,target,key,bound,fault})=>{
    const listener=e=>{if(!e.target.closest?.(selector))return;document.removeEventListener('click',listener,true);const set=Storage.prototype.setItem;let writes=0;const pair=()=>[localStorage.getItem(key),localStorage.getItem(bound)],before=pair();let after=null;
     Storage.prototype.setItem=function(k,v){if(k!==target)return set.call(this,k,v);writes++;if(fault==='quota')throw new DOMException('test quota','QuotaExceededError');return set.call(this,k,v);};
     let done=false;const end=()=>{if(!done){done=true;after=pair();Storage.prototype.setItem=set;}window.removeEventListener('click',end);};window.addEventListener('click',end,{once:true});setTimeout(end,0);window.__furnitureStopWrites=()=>{end();return {writes,before,after};};
    };document.addEventListener('click',listener,true);
   },{selector,target:bound,key,bound,fault});
   p.once('dialog',d=>{assert.equal(d.type(),'confirm');return d.accept();});
   await tap(selector);return p.evaluate(()=>__furnitureStopWrites());
  }
  try{
   await p.goto((process.env.BASE_URL||'http://127.0.0.1:8765/')+'?furniture=qa&world-read=qa&garden-start-paused=1'+(c.mode==='city'?'&world03=qa':''),{waitUntil:'domcontentloaded'});await ready();
   await p.waitForFunction(({who,id})=>__LifeSimFurnitureVisualQA?.()[id]?.phase==='ready'&&__LifeSimStorageReachQA?.(who)?.status==='palm-contact-preview',{who:c.who,id:seed.id},{timeout:45000});
   await p.evaluate(id=>__LifeSimFocusObjectQA(id,30),seed.id);const beforeFrame=await frame();assert.ok(beforeFrame.rig);assert.equal(beforeFrame.model.fallbackEnabled,0);assert.ok(beforeFrame.model.modelMeshes>0);row.frames.push(beforeFrame);
   let selector;
   if(c.surface==='queue'){await tap('#plan-peek');await tap('#queue-'+c.who);selector='#queue-active button[aria-label^="Прервать текущее действие"]';}
   else{await tap('#pick-'+c.who);await tap('#view-toggle');await tap('#r91-profile-entry');selector='#cas-resident-details button[aria-label="Прервать · доступно"]';}
   const before=await live(),storedBefore=await pair(),profile=meshyFurnitureSpec(c.sku).articulation;
   assert.equal(readStoredPair(...storedBefore).format,'city');assert.equal(storedBefore[0],seed.source);row.nativeFormat='city';row.ingress=c.mode;
   assert.equal(before.paused,true);const a=furnitureSnapshotActor(before,c.who),exit=storageExitElapsed(a.action,seed.id,profile);assert.ok(exit>a.action.elapsed);
   const quota=await stop('quota',selector);assert.equal(quota.writes,1);assert.deepEqual(await live(),before);assert.deepEqual(quota.after,quota.before,'same-call exact durable refusal, including envelope generation');assert.equal(quota.before[0],seed.source);row.quota={outerBefore:storedBefore,transaction:quota};
   const accepted=await stop('none',selector);assert.equal(accepted.writes,1);row.accepted=accepted;const expected=copy(before);furnitureSnapshotActor(expected,c.who).action.elapsed=exit;
   assert.deepEqual(copy(readStoredPair(...accepted.after).root),expected,'exact synchronously committed root');
   assert.deepEqual(await live(),expected,'exact elapsed-only delta, no time/foreign owner/queue/economy changes');assert.deepEqual(copy(await durable()),expected);
   const requested=await frame();row.frames.push(requested);assert.equal(requested.model.modelId,beforeFrame.model.modelId);assert.ok(Math.abs(requested.contact.amount-beforeFrame.contact.amount)<=1e-6,'part continuity at command');
   for(const side of ['R','L'])for(const joint of ['wrist','foot'])assert.ok(Math.hypot(...requested.rig.hands[side][joint].map((v,i)=>v-beforeFrame.rig.hands[side][joint][i]))<=.001,'rig continuity at command');
   await p.reload({waitUntil:'domcontentloaded'});await ready();await p.waitForFunction(who=>__LifeSimStorageReachQA?.(who)?.status==='palm-contact-preview',c.who,{timeout:45000});
   const loaded=await frame();row.frames.push(loaded);assert.deepEqual(loaded.action,requested.action);assert.equal(loaded.minutes,requested.minutes);assert.ok(Math.abs(loaded.contact.amount-requested.contact.amount)<=1e-6);
   await p.evaluate(id=>__LifeSimFocusObjectQA(id,30),seed.id);await p.screenshot({path:`${out}/${c.mode}-requested-reload.png`});
   await tap('#pause-btn');let ended=false;
   for(let i=0;i<200;i++){const f=await frame();row.frames.push(f);if(f.action===null){ended=true;break;}await p.waitForTimeout(70);}
   assert.ok(ended,'native close/release completion');assert.ok(row.frames.some(f=>storageInspectionState(f.action,seed.id,profile)?.phase==='closing'));assert.ok(row.frames.some(f=>storageInspectionState(f.action,seed.id,profile)?.phase==='release'));
   await tap('#pause-btn');const after=await live();assert.deepEqual(after.actionQueues,expected.actionQueues);assert.equal(after.shop.credits,expected.shop.credits);assert.deepEqual(after.financialHistory,expected.financialHistory);
   assert.equal((await frame()).model.modelId,loaded.model.modelId,'same model through release');assert.deepEqual(row.errors,[]);
   row.exactDelta=true;row.quotaUnchanged=true;row.reload=true;row.completed=true;row.status='PASS';console.log('FURNITURE_OWNER_PASS',JSON.stringify({mode:c.mode,who:c.who,sku:c.sku,frames:row.frames.length,elapsedOnly:true,quota:true,reload:true}));
  }catch(e){row.status='FAIL';row.failure=String(e.stack||e);row.live=await live().catch(()=>null);row.lastFrame=await frame().catch(()=>null);await p.screenshot({path:`${out}/${c.mode}-failure.png`}).catch(()=>{});throw e;}
  finally{await context.close();writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));}
 }
 console.log('FURNITURE_OWNER_COMPLETE',head,tree);
}finally{await browser.close();}
