/** LP03-D3: actual mixed four-resident opening, same D2 seed and swapped tastes.
 * No injected movement, action, clock, need or player commands after boot.
 * Bounded 100-game-minute observation, NOT a 30-day browser soak or device QA.
 * Counts only observed saves; missing exposure/interruption is a diagnosis,
 * not a forced completion claim. Hard identity/economy/clock failures fail CI.
 */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {d2Seed,assignD2Tastes} from './lp-03-d2-fixture.mjs';
import {getActor,furnitureAvailable} from '../src/household.js';
import {optionalResidentHobbyEligible,explainAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
import {findPath,isWalkable} from '../src/navigation.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {readingStage} from '../src/reading-journey.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';

const ids=['alex','mira','resident_3','resident_4'];
const lanes={
 'hobby.read.fiction':{tag:'books',action:'hobby',done:'Книга возвращена в шкаф'},
 'hobby.listen.music':{tag:'music',action:'music',done:'Слушать музыку — готово'},
 'hobby.dance.music':{tag:'music',action:'music',done:'Танцевать — готово'},
 'hobby.paint.picture':{tag:'drawing',action:'paint',done:'Практика живописи завершена'}
};
const dir='artifacts/lp-03-b3/d3';mkdirSync(dir,{recursive:true});
const seed=d2Seed(4);
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'100 game minutes per arm, saved-state sampling, actual game loop',arms:[]};
try{
 for(const [arm,tastes] of [['original',['books','music','drawing',null]],['swapped',[null,'drawing','music','books']]]){
   const initial=assignD2Tastes(structuredClone(seed),tastes);
   initial.speed=3;initial.paused=false;
   for(const id of ids){const a=getActor(initial,id);assert.ok(isWalkable(a.position.x,a.position.z,initial.world),'valid final-world initial position '+id);}
   const result={arm,initialMinute:initial.minutes,targetMinute:initial.minutes+100,actors:{},errors:[],samples:0,status:'OPEN'};
   report.arms.push(result);
   for(const [i,id] of ids.entries())result.actors[id]={taste:tastes[i],starts:[],completions:[],interrupted:[],eligibleSamples:0,resourceSamples:[],blocking:{}};
   const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
   const active=new Map(),seen=new Set(),count=(m,k)=>m[k]=(m[k]||0)+1;
   let lastMinute=-1;
   try{
     await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:initial,tour:UI_TOUR_STORAGE_KEY});
     const page=await ctx.newPage();page.on('pageerror',e=>result.errors.push(e.message));page.on('crash',()=>result.errors.push('renderer crashed'));
     await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
     await page.locator('#loading').waitFor({state:'hidden',timeout:65000});
     assert.ok((await page.locator('#game-canvas').screenshot()).length>2000);
     const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
     const deadline=Date.now()+240000;
     while(Date.now()<deadline){
       const root=await state();
       if(root&&root.minutes!==lastMinute){
         assert.ok(root.minutes>=lastMinute,'clock must not go backwards');
         lastMinute=root.minutes;result.samples++;
         assert.equal(root.version,1);assert.ok(root.shop.credits>=0);
         assert.equal(new Set(root.financialHistory.entries.map(e=>e.id)).size,root.financialHistory.entries.length);
         assert.equal(root.financialHistory.entries.some(e=>['art-sale','art-material'].includes(e.kind)),false);
         for(const id of ids){
           const a=getActor(root,id),m=result.actors[id],s=a.activitySession,lane=lanes[a.action?.activityId],prev=active.get(id);
           assert.ok(a);assert.ok(Number.isFinite(a.position.x)&&Number.isFinite(a.position.z));
           assert.equal((a.createdWorks??[]).length,0,'no practice output');
           if(prev&&prev.session!==s?.sessionId){
             const item={session:prev.session,activity:prev.activity,at:root.minutes,event:a.event,stage:prev.stage,used:prev.used,position:{...a.position}};
             if(prev.used&&!a.action&&a.event===lanes[prev.activity].done)m.completions.push(item);
             else m.interrupted.push(item);
             active.delete(id);
           }
           if(lane&&s){
             assert.equal(s.actorId,id);assert.equal(a.action.automatic,true);
             assert.equal(lane.tag,m.taste,'unliked autonomous hobby');
             if(lane.tag==='drawing')assert.equal(a.action.paintMode??'practice','practice');
             if(!active.has(id)){
               assert.ok(!seen.has(s.sessionId),'duplicate session start');seen.add(s.sessionId);
               const entry={session:s.sessionId,activity:a.action.activityId,at:root.minutes,target:a.action.targetInstanceId,position:{...a.position},stage:readingStage(a.action)??a.action.phase,used:false};
               active.set(id,entry);m.starts.push({...entry});
             }
             const entry=active.get(id);entry.stage=readingStage(a.action)??a.action.phase;
             if(a.action.phase==='using'&&s.elapsed>0)entry.used=true;
           }else if(id.startsWith('resident_')&&!a.action&&m.taste){
             const e=explainAdditionalResidentAutonomy(root,id);
             const eligible=optionalResidentHobbyEligible(root,id,a)&&!e.blocked&&!e.attempts.length;
             if(eligible){
               m.eligibleSamples++;
               const kind=m.taste==='drawing'?'paint':m.taste==='books'?'hobby':'music';
               const resources=root.world.furniture.instances.filter(x=>x.prefabId===(kind==='paint'?'easel':kind==='hobby'?'bookcase':'music'));
               if(m.resourceSamples.length<12)m.resourceSamples.push({at:root.minutes,position:{...a.position},resources:resources.map(x=>{
                 const goal=furnitureActionApproach(root.world,kind,x.instanceId);
                 return {id:x.instanceId,free:furnitureAvailable(root,kind,id,x.instanceId),staticRoute:Boolean(goal&&findPath(a.position,goal,root.world))};
               })});
             }else count(m.blocking,e.blocked??(e.attempts.length?'care-priority':'core-spare-time'));
           }
         }
         if(root.minutes>=result.targetMinute){result.finalMinute=root.minutes;break;}
       }
       await page.waitForTimeout(500);
     }
       assert.ok(result.finalMinute>=result.targetMinute,'actual game clock did not reach bounded observation horizon');
       assert.deepEqual(result.errors,[]);
       result.status='OBSERVED';result.activeAtEnd=Object.fromEntries(active);
       const target=arm==='original'?'resident_3':'resident_4';
       const expected=arm==='original'?'hobby.paint.picture':'hobby.read.fiction';
       assert.ok(result.actors[target].completions.some(e=>e.activity===expected),arm+' qualified autonomous completion '+JSON.stringify(result.actors[target]));
       await page.screenshot({path:dir+'/'+arm+'.png'});
       console.log('LP03 D3 actual mixed browser '+JSON.stringify(result));
     }
     finally{await ctx.close();}
   }
 }finally{writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await browser.close();}
assert.equal(report.arms.length,2);
assert.ok(report.arms.every(x=>x.status==='OBSERVED'));
