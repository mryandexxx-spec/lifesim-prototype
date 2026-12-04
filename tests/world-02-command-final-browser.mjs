/** Representative real trusted touch for COMMAND-FINAL, both native save modes. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {boundFixture,copy,ok,storage} from './world-02-disjoint-sessions-fixture.mjs';
import {newHousehold,loadHousehold,setHouseholdAutonomy,chooseResidentAction,enableArtMarketPilot} from '../src/household.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {PAINT_ACTIVITY_ID} from '../src/painting.js';
import {enqueueAction} from '../src/action-queue.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {setIndependentHouseholdControls} from '../src/resident-activity-runtime.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(head,process.env.WORLD_BOUND_SHA);
const key=SAVE_KEY,bound=key+'.population-v1',stop='#queue-active button[aria-label^="Прервать текущее действие"]';
const browser=await webkit.launch(),errors=[];
const read=p=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
const status=p=>p.evaluate(()=>__LifeSimWorldReadQA.status());
const bytes=p=>p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
async function tap(p,selector){const l=p.locator(selector).first();await l.waitFor({state:'visible'});const n=await p.evaluate(()=>window.__commandTouches);await l.tap();assert.ok(await p.evaluate(n=>window.__commandTouches>n,n));}
async function arm(p,target,fault){
 await p.evaluate(({stop,target,fault})=>{
  const listener=e=>{if(!e.target.closest?.(stop))return;document.removeEventListener('click',listener,true);
   const set=Storage.prototype.setItem;let writes=0,restored=false;
   Storage.prototype.setItem=function(k,v){if(k!==target)return set.call(this,k,v);writes++;if(fault==='quota')throw new DOMException('test quota','QuotaExceededError');return set.call(this,k,v);};
   const end=()=>{if(!restored){restored=true;Storage.prototype.setItem=set;}window.removeEventListener('click',end);};
   window.addEventListener('click',end,{once:true});setTimeout(end,0);
   window.__commandEnd=()=>{end();delete window.__commandEnd;return writes;};
  };document.addEventListener('click',listener,true);
 },{stop,target,fault});
}
async function fixture(mode){
 if(mode==='bound'){
  const f=boundFixture('social-first',key,bound),r=f.root;
  const id=r.additionalSocial.partner;
  assert.ok(enqueueAction(r.actionQueues,id,{type:'object',actionId:'bed',targetInstanceId:'home-bed-1'}));
  assert.ok(setIndependentHouseholdControls(r,{paused:true}));ok(f.s.write());
  return {source:f.source,envelope:f.st.getItem(bound),id};
 }
 const r=loadHousehold(copy(newHousehold('2026-11-26')));setHouseholdAutonomy(r,false);
 const pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');assert.ok(pose);
 const buy=buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose);assert.ok(buy.ok);
 r.world.furniture=buy.world;r.shop=buy.shop;assert.ok(enableArtMarketPilot(r));
 assert.ok(chooseResidentAction(r,'paint',false,'mira',buy.instanceId,PAINT_ACTIVITY_ID,'painting.hills',null,null,null,false,false,'commission',20));
 assert.ok(enqueueAction(r.actionQueues,'mira',{type:'object',actionId:'bed',targetInstanceId:'home-bed-1'}));
 r.paused=true;return {source:JSON.stringify(loadHousehold(copy(r))),envelope:null,id:'mira'};
}
try{
 for(const mode of ['v1','bound']){
  const {source,envelope,id}=await fixture(mode),c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await c.addInitScript(({key,bound,source,envelope,tour})=>{
    if(location.protocol!=='http:'||window.top!==window)return;
    if(!sessionStorage.getItem('command-final-seeded')){localStorage.setItem(key,source);if(envelope!==null)localStorage.setItem(bound,envelope);sessionStorage.setItem('command-final-seeded','1');}
    localStorage.setItem(tour,'done');window.__commandTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__commandTouches++;},true);
   },{key,bound,source,envelope,tour:UI_TOUR_STORAGE_KEY});
   const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
   await p.goto('http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
   await p.locator('#loading').waitFor({state:'hidden',timeout:110000});assert.ok((await status(p)).lease&&!(await status(p)).locked);
   await tap(p,'#plan-peek');await tap(p,'#queue-'+id);assert.equal((await status(p)).queue,id);assert.equal((await status(p)).selected,'alex');
   const old=await read(p),saved=await bytes(p),target=mode==='v1'?key:bound;
   if(mode==='v1')assert.equal(old.otherSim.action.id,'paint');else assert.equal(old.additionalSocial.partner,id);
   await arm(p,target,'quota');await tap(p,stop);assert.equal(await p.evaluate(()=>window.__commandEnd()),1);
   assert.deepEqual(await read(p),old);assert.deepEqual(await bytes(p),saved);
   await arm(p,target,'none');await tap(p,stop);assert.equal(await p.evaluate(()=>window.__commandEnd()),1);
   const current=await read(p),values=await bytes(p),wanted=copy(old);
   if(mode==='v1'){
    wanted.otherSim.action=null;wanted.otherSim.activitySession=null;wanted.otherSim.event='Действие прервано по команде игрока';
    wanted.artMarket.byResident.mira.active=null;wanted.artMarket.byResident.mira.order.status='cancelled';
   }else{wanted.additionalSocial=null;assert.equal(values[0],source);}
   assert.deepEqual(current,wanted);
   const reopened=mode==='v1'?loadHousehold(JSON.parse(values[0])):openIndependentStorageSession(storage(source,key,bound,values[1]),key,bound).root;
   assert.ok(reopened);assert.deepEqual(reopened.actionQueues,old.actionQueues);
   assert.deepEqual(reopened.shop,old.shop);assert.deepEqual(reopened.financialHistory,old.financialHistory);
   if(mode==='v1')assert.equal(reopened.artMarket.byResident.mira.order.status,'cancelled');
   else {assert.equal(reopened.additionalSocial,null);assert.deepEqual(reopened.phoneCalls,old.phoneCalls);}
   assert.equal((await status(p)).selected,'alex');
   console.log('WORLD_COMMAND_FINAL_TOUCH_PASS',JSON.stringify({mode,id,quotaUnchanged:true,oneWrite:true,ownerOnly:true,durable:true}));
  }finally{await c.close();}
 }
 assert.deepEqual(errors,[]);console.log('WORLD_COMMAND_FINAL_COMPLETE',JSON.stringify({head,webkit:browser.version(),errors}));
}finally{await browser.close();}
