import assert from 'node:assert/strict';
import {webkit} from 'playwright';
import {writeFileSync,mkdirSync} from 'node:fs';
import {newHousehold,loadHousehold} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {migrateLegacy} from '../src/appearance-recipe.mjs';
import {outdoorCellAt} from '../src/lot-surface.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';

function poolHome(){
 let r=newHousehold('2026-11-21');
 r.autonomy.enabled=r.otherSim.autonomy.enabled=false;
 for(const [sex,outfitId,firstName] of [['female','female_casualsuit02','Вера'],['male','male_worksuit01','Марк']]){
  const d={identity:{firstName,lastName:'',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
   appearance:migrateLegacy({sex,axes:[0,0,0],outfitId})};
  const p=proposeCharacterCreation(r,d,loadHousehold);assert.ok(p.ok,p.reason);
  const a=proposeResidentAdmission(p.root,p.id);assert.ok(a.ok,a.reason);r=a.root;
 }
 r.calendar.anchorConfirmed=true;
 const cell=outdoorCellAt(3.25,6.25);
 r.world.outdoors={...r.world.outdoors,revision:r.world.outdoors.revision+1,
  pools:[{poolId:'pool-1',cells:Array.from({length:84},(_,i)=>cell+Math.floor(i/14)*64+i%14)}],
  poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}],nextPoolId:2,nextFixtureId:2};
 return r;
}
const dir='artifacts/lot-d2c';
mkdirSync(dir,{recursive:true});
async function inspect(browser,who,mode,partner=null){
 const viewport={width:390,height:844},ids=[who,...(partner?[partner]:[])];
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block',recordVideo:{dir,size:viewport}});
 const r=poolHome(),reports=[],errors=[];
 await ctx.addInitScript(({key,record,tour})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));
  localStorage.setItem(tour,'done');
 },{key:SAVE_KEY,record:r,tour:UI_TOUR_STORAGE_KEY});
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 const tap=async sel=>page.locator(sel).tap({timeout:20000});
 const shot=async label=>page.screenshot({path:dir+'/'+mode+'-'+label+'.png'});
 const ready=async()=>{
  await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
  await page.waitForFunction(()=>window.__A5World?.stats().filter(s=>s.visible&&!s.fallback).length===2,null,{timeout:100000});
  return page.evaluate(async ids=>{
   const {Application,Vec3}=await import('playcanvas');
   const {poolSwimVisualFrame}=await import('/src/pool-swim-visual.js');
   const app=Application.getApplication();
   window.poolRows=[];
   window.readActors=()=>{
    const r=window.__A5World.snapshot();
    return ids.map(id=>{
     const a=id==='alex'?r:id==='mira'?r.otherSim:r.population.residentsById[id].actor;
     return {id,position:a.position,paused:r.paused,seq:r.socialGraph.nextSeq,needs:a.needs,xp:a.skills?.xpById.fitness??0,
      action:a.action,pose:poolSwimVisualFrame(r.world,a.action)};
    });
   };
   const joints=ids.map(id=>{
    const cas=id.startsWith('resident');
    const model=app.root.findByName(cas?'CAS resident '+id:id==='alex'?'Meshy Alex visual':'Meshy Mira visual');
    const names=cas?['head','wrist.L','wrist.R','foot.L','foot.R','root']:['Head','LeftHand','RightHand','LeftFoot','RightFoot','Hips'].map(k=>'mixamorig:'+k);
    return names.map(k=>model?.findByName(k)).filter(Boolean);
   });
   app.on('postrender',()=>{
    const row=window.readActors();
    if(row[0].paused||!row.some(a=>a.action)||window.poolRows.length>5000)return;
    for(const [j,s] of row.entries())s.bones=joints[j].map(e=>[e.name,...e.getPosition().toArray()]);
    window.poolRows.push(row);
   });
  },ids);
 };
 try{
  await page.goto('http://127.0.0.1:8765/?pool=qa&world-read=qa&furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
  await ready();await tap('#pick-'+who);
  await tap('#view-toggle');await tap('#menu-lot-camera-btn');await page.waitForTimeout(3000);
  const points=await page.evaluate(async()=>{
   const {Application,Vec3}=await import('playcanvas');
   const cam=Application.getApplication().root.findComponent('camera');
   const rect=document.getElementById('game-canvas').getBoundingClientRect();
   return [[6.5,7.5],[5,7],[7,7],[9,7],[8,8]].map(([x,z])=>{
    const q=cam.worldToScreen(new Vec3(x,-.475,z));return {x:Math.round(rect.left+q.x),y:Math.round(rect.top+q.y)};
   }).filter(q=>document.elementFromPoint(q.x,q.y)?.id==='game-canvas');
  });
  for(const p of points){
   await page.touchscreen.tap(p.x,p.y);await page.waitForTimeout(350);
   if((await page.locator('#ground-walk-title').textContent()).includes('Бассейн'))break;
  }
  const button=page.locator('#ground-walk-more button[data-garden-action="'+mode+(partner?'-'+partner:'')+'"]');
  await shot('menu');assert.equal(await button.count(),1);
  assert.ok(await button.isEnabled(),await button.textContent());
  await button.tap();await tap('#speed-btn');await tap('#pause-btn');
  await page.waitForFunction(()=>window.readActors().every(a=>a.action?.stage==='swimming'),null,{timeout:180000});
  await tap('#view-toggle');await tap('#menu-find-resident-btn');
  await page.waitForFunction(()=>window.readActors()[0].action.waterElapsed>=4,null,{timeout:65000});
  await tap('#pause-btn');await page.waitForTimeout(500);await shot('pose');
  const snapshot=()=>page.evaluate(()=>window.readActors());
  const paused=await snapshot();assert.ok(paused.every(a=>a.paused));await page.waitForTimeout(500);
  assert.deepEqual(await snapshot(),paused);
  if(mode==='float'){
   reports.push(...await page.evaluate(()=>window.poolRows));
   await page.reload({waitUntil:'domcontentloaded'});await ready();
   assert.deepEqual((await snapshot()).map(a=>a.action),paused.map(a=>a.action));
  }
  await tap('#pause-btn');
  await page.waitForFunction(()=>window.readActors().every(a=>!a.action),null,{timeout:180000});
  const end=await snapshot();
  reports.push(...await page.evaluate(()=>window.poolRows));
  const joint=reports.filter(row=>row.every(a=>a.action?.stage==='swimming'));
  assert.ok(joint.length>=4);
  for(const [j,a] of end.entries()){
   assert.ok(joint.some(row=>row[j].bones.length>=5));
   assert.ok(Math.abs(a.xp-(mode==='train'?45:0))<1e-5);
   assert.equal(a.seq,r.socialGraph.nextSeq+Number(Boolean(partner)));
  }
  assert.deepEqual(errors,[]);
  console.log('WEBKIT_POOL_ACTIVITY_PASS',mode,joint.length);
 }catch(e){await shot('error');console.error(errors);throw e}
 finally{
  writeFileSync(dir+'/'+mode+'.json',JSON.stringify(reports.length?reports:await page.evaluate(()=>window.poolRows||[])));
  await ctx.close();
 }
}
const browser=await webkit.launch();
try{
 await inspect(browser,'alex','train');
 await inspect(browser,'resident_3','float');
 await inspect(browser,'mira','rest');
 await inspect(browser,'resident_4','chat','mira');
}finally{await browser.close()}
