/** Actual PlayCanvas scene, native queues and saved sessions; no stand-in UI. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {chromium,webkit} from 'playwright';
import {newHousehold,getActor,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {markAcquainted} from '../src/social-graph.js';
import {fourResidentSocialSeed} from './social-ux-r8-four-seed.mjs';
import {conversationOptions,switchConversationTopic} from '../src/conversation-engine.js';
import {startConversation,arriveSocial,chooseSocialLine,nextSocialLine} from '../src/relationships.js';
const engine=process.argv[2]||'webkit',out='artifacts/social-ux-r8/'+engine;mkdirSync(out,{recursive:true});
const report={sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),engine,physicalIPhone:false,cases:[]};
if(process.env.SOCIAL_EXPECTED_SHA)assert.equal(report.sha,process.env.SOCIAL_EXPECTED_SHA);
const flush=()=>writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const browser=await (engine==='webkit'?webkit.launch():chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}));
const url=process.env.SOCIAL_URL||'http://127.0.0.1:8765/?furniture=qa&garden-start-paused=1';
async function fresh(width,height,seed){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
 await ctx.addInitScript(({key,tour,seed})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));localStorage.setItem(tour,'done');},{key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY,seed});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log('SOCIAL_CONSOLE',m.text().slice(0,200));});
 await page.goto(url,{waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:85000});
 return {ctx,page,errors};
}
const state=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
async function rects(page,selector){return page.locator(selector).evaluateAll(els=>els.filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height).map(e=>{const r=e.getBoundingClientRect();return {text:e.getAttribute('aria-label')||e.textContent,x:r.x,y:r.y,w:r.width,h:r.height};}));}
async function geometry(page,selector,width,height){const boxes=await rects(page,selector);for(const b of boxes)assert.ok(b.x>=-1&&b.y>=-1&&b.x+b.w<=width+1&&b.y+b.h<=height+1&&b.w>=43&&b.h>=43,JSON.stringify(b));return boxes;}
async function camera(page){return page.evaluate(async()=>{const {Application}=await import('playcanvas');const c=Application.getApplication().root.findByName('Camera');return [...c.getWorldTransform().data];});}
try{
 for(const [width,height] of [[390,844],[320,568]])for(const actor of ['alex','mira']){
  const seed=newHousehold('2026-12-04');setHouseholdAutonomy(seed,false);seed.selectedSim=actor;markAcquainted(seed.socialGraph,'alex','mira',seed.minutes);
  const {ctx,page,errors}=await fresh(width,height,seed),row={width,height,actor,status:'OPEN',steps:[]};report.cases.push(row);flush();
  try{
   const target=actor==='alex'?'Мира':'Алекс';
   await page.locator('.sx-people-entry').tap();await page.getByRole('button',{name:'Отношения: '+target,exact:true}).tap();
   assert.equal(await page.locator('.sx-pair-hero img').count(),2,'actual existing portraits');
   await page.screenshot({path:out+'/'+width+'-'+actor+'-album.png'});
   const before=await state(page);await page.getByRole('button',{name:'История',exact:true}).tap();await page.getByRole('button',{name:'Что известно',exact:true}).tap();
   assert.equal((await state(page)).socialGraph.nextSeq,before.socialGraph.nextSeq);
   await page.getByRole('button',{name:'К персонажу',exact:true}).tap();
   await page.locator('.sx-controls:not([hidden])').waitFor({state:'visible',timeout:60000});await page.waitForTimeout(1500);
   const quick=await geometry(page,'.sx-controls .sx-action',width,height);assert.equal(quick.length,5,'all quick controls visible');
   await page.screenshot({path:out+'/'+width+'-'+actor+'-quick.png'});row.steps.push('real portrait album and five projected controls');
   // Actual scene ray selection after retiring optional UI.
   const head=await page.locator('.sx-target').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});
   await page.locator('.sx-scene-heading').getByRole('button',{name:'Закрыть',exact:true}).tap();
   await page.touchscreen.tap(head.x,head.y+18);await page.locator('.sx-spatial:not([hidden])').waitFor({timeout:8000});
   assert.match(await page.locator('.sx-pair-title').textContent(),new RegExp(target));row.steps.push('actual world ray preserves selected target');
   await page.getByRole('button',{name:'Беседа',exact:true}).tap();await page.getByRole('button',{name:'На каждый день',exact:true}).tap();
   const q0=(await state(page)).actionQueues.byResident[actor].length;
   const selectedTopic=await page.locator('.sx-controls .sx-action').first().elementHandle();
   await page.locator('.sx-controls .sx-action').first().tap();
   assert.equal(await page.getByRole('button',{name:'В очередь',exact:true}).count(),0,'no queue confirmation');
   assert.equal(await page.locator('.sx-spatial').isVisible(),false,'one tap submits and closes');
   await selectedTopic.evaluate(el=>el.click()); // stale duplicate event must not enqueue again
   const queued=await state(page);assert.equal(queued.actionQueues.byResident[actor].length,q0+1);assert.equal(queued.actionQueues.byResident[actor].at(-1).targetId,actor==='alex'?'mira':'alex');
   assert.equal(queued.socialGraph.nextSeq,before.socialGraph.nextSeq);row.steps.push('one-tap native addressed FIFO, stale duplicate rejected, no preflight receipt');
   await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:85000});assert.equal((await state(page)).actionQueues.byResident[actor].length,q0+1);
   const dims=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,vw:innerWidth,vh:innerHeight}));assert.ok(dims.w<=dims.vw&&dims.h<=dims.vh);
   assert.deepEqual(errors,[]);row.status='PASS';flush();
  }catch(e){row.status='FAIL';row.error=String(e);await page.screenshot({path:out+'/'+width+'-'+actor+'-failure.png'});flush();}finally{await ctx.close();}
 }
 {
  const {root,ids}=fourResidentSocialSeed(),width=320,height=568;
  const {ctx,page,errors}=await fresh(width,height,root),row={width,height,residents:4,status:'OPEN',steps:[]};report.cases.push(row);flush();
  try{
   await page.waitForFunction(()=>window.__A5World?.stats().length===2&&__A5World.stats().every(r=>r.status==='ready'&&r.bones===104&&r.visible&&!r.fallback),null,{timeout:150000});
   assert.equal(await page.evaluate(()=>__A5World.distinctBones()),208);
   await page.locator('#pick-'+ids[0]).tap();await page.locator('.sx-people-entry').tap();
   assert.equal(await page.locator('.sx-contact').count(),3);
   await page.getByRole('button',{name:'Отношения: Илья',exact:true}).tap();
   await page.screenshot({path:out+'/four-resident-album.png'});
   const before=await state(page);await page.getByRole('button',{name:'К персонажу',exact:true}).tap();await page.waitForTimeout(1500);
   await page.locator('.sx-controls:not([hidden])').waitFor({state:'visible',timeout:60000});
   await page.screenshot({path:out+'/four-resident-scene.png'});
   const lockedTalk=page.getByRole('button',{name:'Поговорить',exact:true});assert.equal(await lockedTalk.isEnabled(),false);
   const lockedRect=await lockedTalk.boundingBox();await page.touchscreen.tap(lockedRect.x+lockedRect.width/2,lockedRect.y+22);
   assert.equal((await state(page)).actionQueues.byResident[ids[0]].length,0,'native addressed quick talk retains pause restriction');
   await page.getByRole('button',{name:'Беседа',exact:true}).tap();await page.getByRole('button',{name:'На каждый день',exact:true}).tap();await page.locator('.sx-controls .sx-action').first().tap();
   const queued=await state(page);assert.equal(queued.actionQueues.byResident[ids[0]].at(-1).targetId,ids[1]);assert.equal(queued.socialGraph.nextSeq,before.socialGraph.nextSeq);
   assert.deepEqual(errors,[]);row.status='PASS';row.steps.push('four actual models, two distinct approved CAS rigs','own roster, actual pair and native addressed FIFO');flush();
  }catch(e){row.status='FAIL';row.error=String(e);await page.screenshot({path:out+'/four-resident-failure.png'});flush();}finally{await ctx.close();}
 }
 for(const [width,height] of [[390,844],[320,568]]){
  const seed=newHousehold('2026-12-04');setHouseholdAutonomy(seed,false);markAcquainted(seed.socialGraph,'alex','mira',seed.minutes);
  assert.ok(startConversation(seed,'alex',{x:-.2,z:1.85},'daily'));assert.ok(arriveSocial(seed));
  if(width===390)for(let i=0;i<36;i++){const topic=i%12<6?'daily':'hobbies',c=seed.socialAction.conversation;if(c.topic!==topic)assert.ok(switchConversationTopic(seed,topic));else if(c.phase==='response')assert.ok(nextSocialLine(seed));const option=conversationOptions(c,seed).find(o=>!o.locked);assert.ok(option);assert.ok(chooseSocialLine(seed,option.id));}
  const {ctx,page,errors}=await fresh(width,height,seed),row={width,height,dialogue:true,status:'OPEN',steps:[]};report.cases.push(row);flush();
  try{
   const panel=page.locator('#conversation-panel');await panel.locator('.sx-dialogue-tools').waitFor();
   assert.equal(await panel.getAttribute('aria-modal'),'true');assert.equal(await page.locator('#dashboard').evaluate(e=>getComputedStyle(e).visibility),'hidden');
   const proceed=panel.getByRole('button',{name:'Продолжить беседу',exact:true});if(await proceed.count())await proceed.tap();
   const initial=await camera(page);await page.getByRole('button',{name:'Камерный ракурс',exact:true}).tap();await page.waitForTimeout(1000);assert.notDeepEqual(await camera(page),initial);
   await page.waitForFunction(async()=>{const {Application}=await import('playcanvas'),app=Application.getApplication(),cam=app.root.findByName('Camera').camera;const top=document.querySelector('#conversation-panel .conversation-head').getBoundingClientRect().bottom,bottom=document.querySelector('#conversation-options').getBoundingClientRect().top,speechBottom=document.querySelector('#conversation-lines').getBoundingClientRect().bottom;return ['Meshy Alex visual','Meshy Mira visual'].every(name=>{const head=app.root.findByName(name)?.findByName('mixamorig:Head')?.getPosition();if(!head)return false;const p=cam.worldToScreen(head);return p.x>24&&p.x<innerWidth-24&&p.y>Math.max(top+4,speechBottom+10)&&p.y<bottom-20;});},null,{timeout:30000});
   await page.screenshot({path:out+'/'+width+'-dialogue-focus.png'});
   await page.getByRole('button',{name:'Камерный ракурс',exact:true}).tap();const restored=await camera(page);restored.forEach((v,i)=>assert.ok(Math.abs(v-initial[i])<.0001,'camera restores exact view'));
   const before=await state(page);const choice=panel.locator('#conversation-options .conversation-options > button:not(:disabled)').first();await choice.tap();
   const after=await state(page);assert.equal(after.minutes,before.minutes);assert.equal(after.socialAction.conversation.turns.length,before.socialAction.conversation.turns.length+1);
   await page.screenshot({path:out+'/'+width+'-dialogue.png'});
   const latest=await panel.locator('#conversation-lines li').last().textContent();
   await page.getByRole('button',{name:'История беседы',exact:true}).tap();assert.equal(await panel.locator('#conversation-lines li').count()>0,true);
   if(width===390){const previous=panel.getByRole('button',{name:'Предыдущие реплики',exact:true});await previous.tap();assert.equal(await panel.getByRole('button',{name:'К последним репликам',exact:true}).isEnabled(),true);}
   await page.getByRole('button',{name:'История беседы',exact:true}).tap();assert.equal(await panel.locator('#conversation-lines li').last().textContent(),latest,'closing history restores the actual latest speech');
   if(width===390)assert.equal(await panel.getByRole('button',{name:'Предыдущие реплики',exact:true}).isVisible(),false);
   await geometry(page,'.sx-dialogue-tools button',width,height);await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden',timeout:85000});
   assert.equal(await panel.getAttribute('aria-modal'),'true');await page.getByRole('button',{name:'Завершить',exact:true}).tap();await panel.waitFor({state:'hidden'});
   const end=await state(page);assert.equal(end.socialAction,null);assert.equal(end.socialGraph.nextSeq,before.socialGraph.nextSeq+1);assert.deepEqual(errors,[]);
   row.steps.push('real camera transforms and exact restore','required gate, native line, frozen time, history, reload, one finish receipt');row.status='PASS';flush();
  }catch(e){row.status='FAIL';row.error=String(e);await page.screenshot({path:out+'/'+width+'-dialogue-failure.png'});flush();}finally{await ctx.close();}
 }
 console.log('SOCIAL_R8_RESULTS',JSON.stringify(report));
 assert.ok(report.cases.every(c=>c.status==='PASS'),'Every scene case must pass: '+JSON.stringify(report.cases.filter(c=>c.status!=='PASS')));
}finally{flush();await browser.close();}
