/** Real game WebKit touch, not a physical iPhone test. Long sessions seeded
 * through the production queue/choice API; every tested UI action is a tap. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {newHousehold,loadHousehold,getActor,setHouseholdAutonomy,tickHousehold} from '../src/household.js';
import {newGame,SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {startConversation,arriveSocial,chooseSocialLine,nextSocialLine} from '../src/relationships.js';
import {conversationOptions,switchConversationTopic} from '../src/conversation-engine.js';
import {queueAddressedConversation} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.LS06_EXPECTED_SHA)assert.equal(sha,process.env.LS06_EXPECTED_SHA);
const out='artifacts/ls06-dialogue';mkdirSync(out,{recursive:true});
const report={sha,engine:'webkit',physicalIPhone:false,cases:[]};
const flush=()=>writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
const session=r=>(r.socialAction||r.additionalSocial)?.conversation;
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(extra){
 let r=newHousehold('2026-11-30');r.calendar.anchorConfirmed=true;setHouseholdAutonomy(r,false);
 if(extra){
  const ids=['alex','mira','resident_3','resident_4'];const make=id=>({id,identity:{firstName:id==='resident_3'?'Вера':'Илья',lastName:'Тест',lifeStage:'adult'},actor:newGame()});
  r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:make('resident_3'),resident_4:make('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};
  r=loadHousehold(clone(r));setHouseholdAutonomy(r,false);let spot=false;
  outer:for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
   const p={x,z},q={x:x+1.05,z};if(!isWalkable(p.x,p.z,r.world)||!isWalkable(q.x,q.z,r.world)||!isClearLine(p,q,r.world)||!findPath(p,q,r.world)||['alex','mira'].some(id=>[p,q].some(v=>Math.hypot(v.x-getActor(r,id).position.x,v.z-getActor(r,id).position.z)<1.2)))continue;
   getActor(r,'resident_3').position=p;getActor(r,'resident_4').position=q;spot=true;break outer;
  }
  assert.ok(spot);assert.ok(queueAddressedConversation(r,'resident_3','resident_4','daily'));tickHousehold(r,.1);assert.equal(r.additionalSocial?.phase,'using');
 }else{assert.ok(startConversation(r,'alex',{x:-.2,z:1.85},'daily'));assert.ok(arriveSocial(r));}
 for(let i=0;i<36;i++){
   const topic=i%12<6?'daily':'hobbies',c=session(r);
   if(c.topic!==topic)assert.ok(switchConversationTopic(r,topic));else if(c.phase==='response')assert.ok(nextSocialLine(r));
   const opt=conversationOptions(c,r).find(o=>!o.locked);assert.ok(opt);assert.ok(chooseSocialLine(r,opt.id));
 }
 r.paused=true; // old saved manual pause; normal v1 loader intentionally resumes
 r.otherSim.paused=true;
 const restored=loadHousehold(clone(r));
 assert.equal(session(restored).turns.length,36);
 assert.equal(restored.paused,false,'ordinary v1 load resumes time; dialogue gates the clock independently');
 return r;
}
const browser=await webkit.launch({headless:true});
try{
 for(const [width,height,extra] of [[390,844,false],[320,568,true]]){
  const manualPause=!extra; // existing QA-only explicit pause, vs ordinary production reload
  const row={width,height,extra,manualPause,status:'OPEN',steps:[],errors:[]};report.cases.push(row);flush();
  const seed=fixture(extra),before=seed.socialGraph.nextSeq,at=seed.minutes;
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
   const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));page.on('crash',()=>row.errors.push('renderer crash'));
   const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
   const panel=page.locator('#conversation-panel'),list=page.locator('#conversation-lines');
   const ready=async()=>{await page.locator('#loading').waitFor({state:'hidden',timeout:85000});await panel.waitFor({state:'visible',timeout:15000});assert.equal(await panel.getAttribute('aria-modal'),'true');};
   const tap=async(name)=>{const b=panel.getByRole('button',{name,exact:true});await b.scrollIntoViewIfNeeded();await b.tap({timeout:15000});};
   const url='http://127.0.0.1:8765/'+(manualPause?'?furniture=qa&garden-start-paused=1':'');
   await page.goto(url,{waitUntil:'domcontentloaded'});await ready();
   const dims=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,vw:innerWidth,vh:innerHeight}));
   assert.ok(dims.w<=dims.vw+1&&dims.h<=dims.vh+1,JSON.stringify(dims));
   assert.equal(await list.locator('li').count(),25);
   const last=await list.textContent();await tap('Предыдущие реплики');const mid=await list.textContent();assert.notEqual(mid,last);
   await tap('Предыдущие реплики');assert.notEqual(await list.textContent(),mid);assert.ok(await list.locator('li').count()<=25);
   await tap('К последним репликам');assert.equal(await list.textContent(),last);
   row.steps.push('bounded history twice and back');
   const summary=panel.locator('summary').filter({hasText:'Сменить тему'});await summary.scrollIntoViewIfNeeded();await summary.tap();
   await tap('Работа и карьера');assert.equal(session(await state()).topic,'career');assert.equal(session(await state()).turns.length,36);
   const choice=panel.locator('#conversation-options > div.conversation-options > button:not(:disabled)').first();
   await choice.scrollIntoViewIfNeeded();await choice.tap();
   assert.equal(session(await state()).turns.length,37);assert.equal((await state()).socialGraph.nextSeq,before);
   assert.equal((await state()).minutes,at,'dialogue gate freezes game time');
   assert.equal((await state()).paused,manualPause,'choice preserves actual manual pause mode');
   await page.reload({waitUntil:'domcontentloaded'});await ready();assert.equal(session(await state()).turns.length,37);
   assert.ok((await panel.textContent()).includes('Работа и карьера'));
   await tap(extra?'Прервать без результата':'Завершить разговор');
   await panel.waitFor({state:'hidden',timeout:10000});
   const final=await state();
   assert.equal(Boolean(session(final)),false,'conversation is settled or cancelled');
   assert.equal(final.socialGraph.nextSeq,before+(extra?0:1),'exactly one finish receipt or zero on cancel');
   assert.equal(final.paused,manualPause,'finish/cancel preserves actual manual pause mode');
   assert.equal(final.minutes,at,'no game tick during explicit decision');
   assert.deepEqual(row.errors,[]);row.steps.push('topic switch, real choice, reload, finish/cancel');
   await page.screenshot({path:out+'/'+width+'x'+height+'.png'});row.status='PASS';flush();
  }catch(e){row.status='FAIL';row.error=String(e);flush();throw e;}finally{await ctx.close();}
 }
 console.log('LS06 real WebKit touch PASS: '+JSON.stringify(report));
}finally{await browser.close();}
