import {startPhoneCall} from '../src/phone-calls.js';
import {enqueueAction} from '../src/action-queue.js';
import {chooseResidentAction} from '../src/household.js';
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
import {markAcquainted,applySocialEvent} from '../src/social-graph.js';
import {proposeFamilyPlan} from '../src/family-plans.js';
import {queueAddressedConversation} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {savedHousehold,decodeSavedHousehold} from './saved-dialogue-household.mjs';
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.LS06_EXPECTED_SHA)assert.equal(sha,process.env.LS06_EXPECTED_SHA);
const out='artifacts/ls06-dialogue';mkdirSync(out,{recursive:true});
const report={sha,engine:'webkit',physicalIPhone:false,cases:[],relationships:[]};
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
 // A real invitation tap, then a later independent task through the native
 // serializer on a synthetic, cold profile. No writes into the live game.
 report.wait=[];
 for(const [extra,short] of [[false,false],[true,false],[true,true]]){
  const a=extra?'resident_3':'alex',b='mira';
  let seed=newHousehold('2026-11-30');seed.calendar.anchorConfirmed=true;
  if(extra){
   const ids=['alex','mira','resident_3','resident_4'];
   const make=id=>({id,identity:{firstName:id==='resident_3'?'Вера':'Илья',lastName:'Тест',lifeStage:'adult'},actor:newGame()});
   seed.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:make('resident_3'),resident_4:make('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};
   seed=loadHousehold(clone(seed));
   getActor(seed,a).position={x:7,z:1};
  }
  setHouseholdAutonomy(seed,false);
  seed.otherSim.needs.energy=12;seed.speed=extra?3:1;
  markAcquainted(seed.socialGraph,a,b,seed.minutes);
  if(short){
   seed.otherSim.needs.energy=80;
   assert.ok(startPhoneCall(seed,'alex',b).ok);
  }else assert.ok(chooseResidentAction(seed,'bed',false,b));
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const row={a,b,short,errors:[]};report.wait.push(row);
  try{
   await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
   const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));
   const state=()=>page.evaluate(()=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()));
   const ready=async()=>{await page.locator('#loading').waitFor({state:'hidden',timeout:85000});await page.waitForFunction(()=>window.__LifeSimWorldReadQA?.status().ready);};
   const tap=async el=>{if(typeof el==='string')el=page.locator(el);await el.scrollIntoViewIfNeeded({timeout:13000});await el.tap({timeout:13000});};
   const url='http://127.0.0.1:8765/?furniture=qa&garden-start-paused=1&world-read=qa';
   await page.goto(url,{waitUntil:'domcontentloaded'});await ready();
   if(extra)await tap('#pick-resident_3');
   await tap('#view-toggle');await tap('#r91-profile-entry');
   if(extra)await tap(page.locator('#cas-resident-details').getByRole('button',{name:'Отношения · доступно',exact:true}));
   else await tap('#mind-relationship-card-btn');
   const panel=page.locator('#social-menu-panel');
   await panel.getByLabel('С кем отношения').selectOption(b);
   const group=panel.locator('details[data-ls07-group="Беседа"]');
   await tap(group.locator('summary'));await tap(group.getByRole('button',{name:extra?'Как проходит день':'Поговорить',exact:true}));
   await tap(panel.locator('[data-ux05-confirm]').getByRole('button',{name:'В очередь',exact:true}));
   const queued=await state(),head=queued.actionQueues.byResident[a][0];
   assert.equal(head.targetId,b);assert.equal(head.type,extra?'conversation':'social');assert.ok(queued.paused&&!head.partnerWait);
   await tap('#pause-btn');
   await page.waitForFunction(a=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()).actionQueues.byResident[a][0]?.partnerWait?.since!=null,a);
   await page.waitForFunction(()=>document.querySelector('.r91-current')?.title.includes('Ждёт · Мира'));
   if(short){
    await page.waitForFunction(seq=>JSON.parse(window.__LifeSimWorldReadQA.rootBytes()).additionalSocial?.seq===seq,head.seq,{timeout:55000});
    const admitted=await state();
    assert.equal(admitted.phoneCalls.receipts.length,1);
    assert.deepEqual(admitted.actionQueues.byResident[a],[]);
    assert.equal(admitted.additionalSocial.partner,b);
    assert.equal(admitted.additionalSocial.initiator,a);
    assert.ok(admitted.additionalSocial.createdAt-seed.minutes<10);
    assert.deepEqual(row.errors,[]);row.status='PASS';flush();continue;
   }
   await tap('#pause-btn');
   const mid=await state(),timer=mid.actionQueues.byResident[a][0].partnerWait;
   assert.ok(mid.paused&&mid.minutes>timer.since&&mid.minutes<timer.since+10);
   const persisted=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
   assert.deepEqual(persisted.actionQueues.byResident[a][0].partnerWait,timer);
   const next=enqueueAction(persisted.actionQueues,a,{type:'object',actionId:'fridge'});assert.ok(next);
   await ctx.addInitScript(({key,raw})=>{if(!sessionStorage.getItem('followup')){localStorage.setItem(key,raw);sessionStorage.setItem('followup','done');}},{key:SAVE_KEY,raw:JSON.stringify(persisted)});
   await page.reload({waitUntil:'domcontentloaded'});await ready();
   const loaded=await state();assert.ok(loaded.paused);assert.deepEqual(loaded.actionQueues.byResident[a][0].partnerWait,timer);
   if(extra)await tap('#pick-resident_3');
   await page.evaluate(key=>{
    window.expiry=[];
    const t=document.querySelector('#toast');
    new MutationObserver(()=>{
     if(t.textContent.includes('Совместное действие отменено'))
      window.expiry.push([t.textContent,JSON.parse(window.__LifeSimWorldReadQA.rootBytes()).minutes,JSON.parse(localStorage.getItem(key)).minutes]);
    }).observe(t,{childList:true});
   },SAVE_KEY);
   await tap('#pause-btn');
   await page.waitForFunction(()=>window.expiry.length>0,null,{timeout:55000});
   row.notice=await page.evaluate(()=>window.expiry);
   assert.match(row.notice[0][0],/Мира/);row.elapsed=row.notice[0][1]-timer.since;
   row.savedAt=row.notice[0][2]-timer.since;
   assert.ok(row.elapsed>=10-1e-6&&row.elapsed<11,JSON.stringify(row));
   assert.ok(row.savedAt>=10-1e-6&&row.savedAt<=row.elapsed,JSON.stringify(row));
   await page.waitForFunction(a=>{const r=JSON.parse(window.__LifeSimWorldReadQA.rootBytes());return (a==='alex'?r:r.population.residentsById[a].actor).action?.id==='fridge';},a,{timeout:16000});
   const end=await state();assert.equal(end.otherSim.action.id,'bed');assert.equal(end.otherSim.action.automatic,false);
   assert.deepEqual(end.actionQueues.byResident[a],[]);assert.equal(end.socialGraph.nextSeq,queued.socialGraph.nextSeq);
   assert.equal(await page.evaluate(()=>window.expiry.length),1);assert.deepEqual(row.errors,[]);row.status='PASS';flush();
  }catch(e){row.error=String(e);flush();throw e;}finally{await ctx.close();}
 }
 for(const [width,height,extra] of [[390,844,false],[320,568,true]]){
  const manualPause=!extra; // existing QA-only explicit pause, vs ordinary production reload
  const row={width,height,extra,manualPause,status:'OPEN',steps:[],errors:[]};report.cases.push(row);flush();
  const seed=fixture(extra),before=seed.socialGraph.nextSeq,at=seed.minutes;
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
   const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));page.on('crash',()=>row.errors.push('renderer crash'));
   const state=()=>savedHousehold(page);
   const panel=page.locator('#conversation-panel'),list=page.locator('#conversation-lines');
   const ready=async()=>{await page.locator('#loading').waitFor({state:'hidden',timeout:85000});await panel.waitFor({state:'visible',timeout:15000});
    await page.waitForFunction(()=>{
     const s=window.__LifeSimWorldReadQA?.status();
     return s?.ready&&s.lease&&s.adopted&&!s.reloading&&!s.locked;
    },null,{timeout:30000});
    assert.equal(await panel.getAttribute('aria-modal'),'true');};
   const tap=async(name)=>{const b=panel.getByRole('button',{name,exact:true});await b.scrollIntoViewIfNeeded();await b.tap({timeout:15000});};
   const url='http://127.0.0.1:8765/?world-read=qa'+(manualPause?'&furniture=qa&garden-start-paused=1':'');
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
   // WebKit can deliver the synthetic click after touchend. Observe the
   // production handler on the very button that received the tap. Take both
   // committed bytes and the live decision before an unpaused tick can run.
   const label=extra?'Прервать без результата':'Завершить разговор';
   const finish=panel.getByRole('button',{name:label,exact:true});
   await finish.scrollIntoViewIfNeeded();
   await finish.evaluate((button,key)=>{
    button.addEventListener('click',()=>{
     const qa=window.__LifeSimWorldReadQA;
     window.decisionReceipt={owner:qa.status(),live:qa.rootBytes(),source:localStorage.getItem(key),
      outer:localStorage.getItem(key+'.population-v1'),notice:document.querySelector('#toast').textContent};
    },{once:true});
   },SAVE_KEY);
   await finish.tap({timeout:15000});
   await page.waitForFunction(()=>window.decisionReceipt!=null,null,{timeout:15000});
   await panel.waitFor({state:'hidden',timeout:10000});
   const receipt=await page.evaluate(()=>window.decisionReceipt);
   const live=JSON.parse(receipt.live),final=decodeSavedHousehold(receipt.source,receipt.outer);
   row.decision={owner:receipt.owner,notice:receipt.notice,bound:receipt.outer!=null,
     liveSession:Boolean(session(live)),savedSession:Boolean(session(final)),at:live.minutes};
   flush();
   assert.equal(Boolean(session(live)),false,'actual decision applied');
   assert.equal(live.socialGraph.nextSeq,before+(extra?0:1));
   assert.equal(live.minutes,at);
   assert.equal(Boolean(session(await state())),false,'current owner has no open conversation');
   assert.equal(Boolean(session(final)),false,'conversation is settled or cancelled');
   assert.equal(final.socialGraph.nextSeq,before+(extra?0:1),'exactly one finish receipt or zero on cancel');
   assert.equal(final.paused,manualPause,'finish/cancel preserves actual manual pause mode');
   assert.equal(final.minutes,at,'no game tick during explicit decision');
   assert.deepEqual(row.errors,[]);row.steps.push('topic switch, real choice, reload, finish/cancel');
   await page.screenshot({path:out+'/'+width+'x'+height+'.png'});row.status='PASS';flush();
  }catch(e){row.status='FAIL';row.error=String(e);flush();throw e;}finally{await ctx.close();}
 }

 // LS07 qualification shares the already-reviewed WebKit job, server and engine.
 for(const [width,height,extra] of [[390,844,false],[320,568,true]]){
  const row={width,height,extra,status:'OPEN',steps:[],errors:[]};report.relationships.push(row);flush();
  let seed=newHousehold('2026-11-30');seed.calendar.anchorConfirmed=true;
  const ids=extra?['alex','mira','resident_3','resident_4']:['alex','mira'];
  if(extra){
   const make=id=>({id,identity:{firstName:id==='resident_3'?'Вера':'Илья',lastName:'Тест',lifeStage:'adult'},actor:newGame()});
   seed.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:make('resident_3'),resident_4:make('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};
   seed=loadHousehold(clone(seed));
  }
  setHouseholdAutonomy(seed,false);
  const a=extra?'resident_3':'alex',b=extra?'resident_4':'mira';
  markAcquainted(seed.socialGraph,a,b,seed.minutes);
  assert.ok(proposeFamilyPlan(seed,{initiator:a,participants:[a,b],activity:'meal',start:Math.ceil(seed.minutes)+60,end:Math.ceil(seed.minutes)+150}));
  assert.ok(applySocialEvent(seed.socialGraph,{actorId:b,targetId:a,type:'boundary.space',at:seed.minutes}));
  assert.ok(applySocialEvent(seed.socialGraph,{actorId:a,targetId:b,type:'expectation.space',at:seed.minutes}));
  const seq=seed.socialGraph.nextSeq;
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
   const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));page.on('crash',()=>row.errors.push('renderer crash'));
   const state=()=>savedHousehold(page);
   const panel=page.locator('#social-menu-panel');
   const url='http://127.0.0.1:8765/?furniture=qa&garden-start-paused=1';
   const ready=async()=>page.locator('#loading').waitFor({state:'hidden',timeout:85000});
   const tap=async(el)=>{await el.scrollIntoViewIfNeeded();await el.tap({timeout:15000});};
   const open=async()=>{
    if(extra)await tap(page.locator('#pick-resident_3'));
    await tap(page.locator('#view-toggle'));await tap(page.locator('#r91-profile-entry'));
    if(extra)await tap(page.locator('#cas-resident-details').getByRole('button',{name:'Отношения · доступно',exact:true}));
    else await tap(page.locator('#mind-relationship-card-btn'));
    await panel.waitFor({state:'visible',timeout:10000});
   };
   await page.goto(url,{waitUntil:'domcontentloaded'});await ready();await open();
   const peer=panel.getByLabel('С кем отношения');
   assert.equal(await peer.locator('option').count(),ids.length-1);
   await peer.selectOption(b);assert.equal(await peer.inputValue(),b);
   assert.match(await panel.locator('.ls07-pair-card').textContent(),/Дружба/);
   assert.match(await panel.locator('.ls07-pair-card').textContent(),/Романтика/);
   assert.match(await panel.locator('.ls07-pair-card').textContent(),/Доверие/);
   assert.match(await panel.locator('.ls07-pair-card').textContent(),/Общие планы и традиции/);
   assert.match(await panel.locator('.ls07-pair-card').textContent(),/Семейный стол.*ждёт согласия/);
   const limits=panel.locator('details[data-ls07-group="Личные границы и договорённости"]');
   await tap(limits.locator('summary'));
   assert.match(await limits.textContent(),/Собеседник попросил личное пространство/);
   assert.match(await limits.textContent(),/Действует взаимная договорённость/);
   await tap(limits.getByRole('button',{name:'Отменить договорённость о пространстве',exact:true}));
   await tap(panel.locator('[data-ux05-confirm]').getByRole('button',{name:'Отмена',exact:true}));
   assert.equal((await state()).socialGraph.nextSeq,seq);
   assert.equal((await state()).actionQueues.byResident[a].length,0);
   row.steps.push('LS08 visible directed trust, communicated space, agreement and real cancel');
   const dims=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,vw:innerWidth,vh:innerHeight}));
   assert.ok(dims.w<=dims.vw+1&&dims.h<=dims.vh+1,JSON.stringify(dims));
   await page.screenshot({path:out+'/ls07-'+width+'x'+height+'.png'});
   const group=panel.locator('details[data-ls07-group="Беседа"]');
   await tap(group.locator('summary'));
   const option=group.getByRole('button',{name:'Работа и карьера',exact:true});
   await tap(option);
   let confirm=panel.locator('[data-ux05-confirm]');
   assert.match(await confirm.textContent(),extra?/Вера.*Илья/:/Алекс.*Мира/);
   await tap(confirm.getByRole('button',{name:'Отмена',exact:true}));
   assert.equal(await panel.locator('[data-ux05-confirm]').count(),0);
   assert.equal((await state()).socialGraph.nextSeq,seq);
   assert.equal((await state()).actionQueues.byResident[a].length,0);
   assert.equal(await group.getAttribute('open'),'');
   await tap(option);confirm=panel.locator('[data-ux05-confirm]');
   await tap(confirm.getByRole('button',{name:'В очередь',exact:true}));
   const queued=await state();
   assert.ok(queued.actionQueues.byResident[a].some(t=>t.type==='conversation'&&t.targetId===b&&t.topicId==='career'),'native FIFO correct pair');
   assert.equal(queued.socialGraph.nextSeq,seq,'queue is not a social receipt');
   await page.reload({waitUntil:'domcontentloaded'});await ready();
   const restored=await state();
   assert.ok(restored.actionQueues.byResident[a].some(t=>t.type==='conversation'&&t.targetId===b&&t.topicId==='career'),'queue survives reload');
   assert.equal(restored.socialGraph.nextSeq,seq);
   await open();await panel.getByLabel('С кем отношения').selectOption(b);
   const restoredLimits=panel.locator('details[data-ls07-group="Личные границы и договорённости"]');
   if(await restoredLimits.getAttribute('open')===null)await tap(restoredLimits.locator('summary'));
   assert.match(await restoredLimits.textContent(),/Действует взаимная договорённость/);
   await tap(restoredLimits.getByRole('button',{name:'Отменить договорённость о пространстве',exact:true}));
   await tap(panel.locator('[data-ux05-confirm]').getByRole('button',{name:'В очередь',exact:true}));
   const afterLimits=await state();
   assert.ok(afterLimits.actionQueues.byResident[a].some(t=>t.type==='branch'&&t.actionId==='expectation.release'&&t.targetId===b));
   assert.equal(afterLimits.socialGraph.nextSeq,seq);
   row.steps.push('LS08 reload communicated facts, tap actual release command into FIFO');
   assert.deepEqual(row.errors,[]);row.steps.push('open common card, select peer, bounded viewport, real tap cancel and confirm, native FIFO and reload');
   row.status='PASS';flush();
  }catch(e){row.status='FAIL';row.error=String(e);flush();throw e;}finally{await ctx.close();}
 }
 // LS09: same verified WebKit server/engine, actual smartphone touch and v1 persistence.
 report.family=[];flush();
 for(const [width,height,extra] of [[390,844,false],[320,568,true]]){
  const row={width,height,extra,status:'OPEN',steps:[],errors:[]};report.family.push(row);flush();
  let seed=newHousehold('2026-11-30');seed.calendar.anchorConfirmed=true;
  const ids=extra?['alex','mira','resident_3','resident_4']:['alex','mira'];
  if(extra){
   const make=id=>({id,identity:{firstName:id==='resident_3'?'Вера':'Илья',lastName:'Тест',lifeStage:'adult'},actor:newGame()});
   seed.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:make('resident_3'),resident_4:make('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};seed=loadHousehold(clone(seed));
  }
  setHouseholdAutonomy(seed,false);
  const a=extra?'resident_3':'alex',peer=extra?'resident_4':'mira';
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await ctx.addInitScript(({key,record,tour})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));localStorage.setItem(tour,'done');},{key:SAVE_KEY,record:seed,tour:UI_TOUR_STORAGE_KEY});
   const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));page.on('crash',()=>row.errors.push('renderer crash'));
   const state=()=>savedHousehold(page);
   const phone=page.locator('#career-phone-panel'),tap=async(el)=>{await el.scrollIntoViewIfNeeded();await el.tap({timeout:15000});};
   const open=async(id)=>{await tap(page.locator('#pick-'+id));await tap(page.locator('#career-phone-toggle'));await phone.waitFor({state:'visible'});await tap(phone.locator('[data-phone-app="family"]'));assert.equal(await phone.getAttribute('aria-label'),'Смартфон: семейные планы');};
   const ready=async()=>page.locator('#loading').waitFor({state:'hidden',timeout:85000});
   await page.goto('http://127.0.0.1:8765/?furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});await ready();await open(a);
   await tap(phone.locator('.family-phone-new'));const editor=phone.locator('.family-phone-editor');
   assert.equal(await editor.locator('input[type=checkbox]').count(),ids.length-1);
   await tap(editor.locator('input[value="'+peer+'"]'));await tap(editor.locator('.family-phone-submit'));
   let saved=await state(),plan=saved.familyPlans.plans[0];assert.equal(plan.initiator,a);assert.deepEqual(plan.accepted,[a]);assert.equal(plan.status,'proposed');assert.equal(saved.socialGraph.nextSeq,seed.socialGraph.nextSeq);
   await page.screenshot({path:out+'/ls09-'+width+'x'+height+'.png'});
   await tap(phone.locator('.career-phone-x'));await open(peer);await tap(phone.locator('.family-phone-accept'));
   saved=await state();plan=saved.familyPlans.plans[0];assert.equal(plan.status,'agreed');assert.equal(plan.accepted.length,2);
   await tap(phone.locator('.family-phone-revise'));await phone.getByLabel('Время на занятие').selectOption('120');await tap(phone.locator('.family-phone-submit'));
   saved=await state();plan=saved.familyPlans.plans[0];assert.equal(plan.revision,2);assert.deepEqual(plan.accepted,[peer]);assert.equal(plan.status,'proposed');
   await page.reload({waitUntil:'domcontentloaded'});await ready();await open(a);assert.equal((await state()).familyPlans.plans[0].revision,2);await tap(phone.locator('.family-phone-decline'));
   saved=await state();assert.equal(saved.familyPlans.plans.length,0);assert.equal(saved.familyPlans.history[0].status,'cancelled');assert.equal(saved.socialGraph.nextSeq,seed.socialGraph.nextSeq);
   const dims=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,vw:innerWidth,vh:innerHeight}));assert.ok(dims.w<=dims.vw+1&&dims.h<=dims.vh+1,JSON.stringify(dims));
   assert.deepEqual(row.errors,[]);row.steps.push('real phone proposal, independent consent, revision, reload, decline, bounded viewport');row.status='PASS';flush();
  }catch(e){row.status='FAIL';row.error=String(e);flush();throw e;}finally{await ctx.close();}
 }
 console.log('LS06/LS07/LS08/LS09 real WebKit touch PASS: '+JSON.stringify(report));
}finally{await browser.close();}
