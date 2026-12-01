/** LS14C4: real production game WebKit and trusted touch, not physical iPhone. */
import assert from 'node:assert/strict';
import {webkit} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {newHousehold,loadHousehold,getActor,setHouseholdAutonomy,tickHousehold} from '../src/household.js';
import {newGame,SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {queueAddressedConversation} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {getPair,applySocialEvent,markAcquainted,observePairViews,restoreSocialGraph} from '../src/social-graph.js';
import {conversationOptions} from '../src/conversation-engine.js';
import {reputationContext,reputationReportChoices,settleReputationReports} from '../src/reputation.js';
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.LS14_EXPECTED_SHA)assert.equal(sha,process.env.LS14_EXPECTED_SHA);
const out='artifacts/ls14-reputation';mkdirSync(out,{recursive:true});
const report={sha,engine:'webkit',physicalIPhone:false,cases:[],stress:null};
const flush=()=>writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
const clone=x=>JSON.parse(JSON.stringify(x));
function four(){
 let r=newHousehold('2026-12-01');r.calendar.anchorConfirmed=true;const extra=(id)=>({id,identity:{firstName:id==='resident_3'?'Вера':'Илья',lastName:'Тест',lifeStage:'adult'},actor:newGame()});
 const ids=['alex','mira','resident_3','resident_4'];r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3'),resident_4:extra('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};r=loadHousehold(clone(r));setHouseholdAutonomy(r,false);r.paused=false;
 for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
 const p={x,z},q={x:x+1.05,z};if(!isWalkable(p.x,p.z,r.world)||!isWalkable(q.x,q.z,r.world)||!isClearLine(p,q,r.world)||!findPath(p,q,r.world)||['alex','mira'].some(id=>[p,q].some(v=>Math.hypot(v.x-getActor(r,id).position.x,v.z-getActor(r,id).position.z)<1.2)))continue;
 getActor(r,'resident_3').position=p;getActor(r,'resident_4').position=q;return r;
 }assert.fail('no physical social spot');
}

const evidence=(r,a,b)=>reputationContext(r.socialGraph,a,b,r.minutes);
const seed=(r,subject,speaker,listener)=>{
 const origin=applySocialEvent(r.socialGraph,{actorId:subject,targetId:speaker,type:'gift.accepted',at:r.minutes});assert.ok(origin);
 markAcquainted(r.socialGraph,listener,subject,r.minutes);
 markAcquainted(r.socialGraph,speaker,listener,r.minutes);
 observePairViews(r.socialGraph,speaker,listener,{[speaker]:{friendship:90,trust:90,tension:0},[listener]:{friendship:90,trust:90,tension:0}});
 return 'gossip.rep.'+subject+'.'+origin.seq+'.gift.accepted';
};

const browser=await webkit.launch({headless:true});
try{
 for(const [width,height,n] of [[390,844,2],[320,568,4]]){
  const row={width,height,n,status:'OPEN',steps:[],errors:[]};report.cases.push(row);flush();
  let r=n===4?four():newHousehold('2026-12-01');
  r.calendar.anchorConfirmed=true;setHouseholdAutonomy(r,false);
  let id=null;
  if(n===4){
   id=seed(r,'alex','resident_3','resident_4');
   assert.ok(queueAddressedConversation(r,'resident_3','resident_4','gossip'));
   tickHousehold(r,.1);assert.equal(r.additionalSocial?.phase,'using');
   assert.ok(conversationOptions(r.additionalSocial.conversation,r).some(o=>o.id===id&&!o.locked));
  }else{
   assert.ok(applySocialEvent(r.socialGraph,{actorId:'mira',targetId:'alex',type:'gift.accepted',at:r.minutes}));
  }
  const seq=r.socialGraph.nextSeq;
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await ctx.addInitScript(({key,record,tour})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));
    localStorage.setItem(tour,'done');window.ls14Touches=0;
    document.addEventListener('touchstart',e=>{if(e.isTrusted)window.ls14Touches++},{capture:true});
   },{key:SAVE_KEY,record:r,tour:UI_TOUR_STORAGE_KEY});
   const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));page.on('crash',()=>row.errors.push('renderer crash'));
   const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
   const layout=async()=>{const x=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,vw:innerWidth,vh:innerHeight}));assert.ok(x.w<=x.vw+2&&x.h<=x.vh+2,JSON.stringify(x));};
   const tap=async(el)=>{await el.scrollIntoViewIfNeeded();const before=await page.evaluate(()=>window.ls14Touches);await el.tap({timeout:15000});assert.ok(await page.evaluate(()=>window.ls14Touches)>before,'trusted touch');};
   const ready=async()=>{await page.locator('#loading').waitFor({state:'hidden',timeout:85000});};
   const panel=page.locator('#social-menu-panel'),card=panel.locator('.ls07-pair-card');
   const open=async(who,peer)=>{
    await tap(page.locator('#pick-'+who));
    await tap(page.locator('#mind-toggle'));
    if(who.startsWith('resident_'))await tap(page.locator('#cas-resident-details').getByRole('button',{name:'Отношения · доступно',exact:true}));
    else await tap(page.locator('#mind-relationship-card-btn'));
    await panel.waitFor({state:'visible',timeout:10000});
    const picker=panel.getByLabel('С кем отношения');
    assert.equal(await picker.locator('option').count(),n-1);
    await picker.selectOption(peer);assert.equal(await picker.inputValue(),peer);
    await card.waitFor({state:'visible'});
   };
   await page.goto('http://127.0.0.1:8765/?furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});await ready();
   if(n===4){
    const conversation=page.locator('#conversation-panel');await conversation.waitFor({state:'visible',timeout:15000});
    const choice=conversation.getByRole('button',{name:/Рассказать о поступке: Алекс/});
    if(!await choice.count())await tap(conversation.getByRole('button',{name:'Другие реплики',exact:true}));
    await tap(choice);let saved=await state();
    assert.equal(saved.socialGraph.nextSeq,seq);
    assert.ok(saved.additionalSocial.conversation.turns.some(t=>t.id===id&&t.accepted===true));
    assert.equal(evidence(saved,'resident_4','alex').known,false);
    await layout();await page.screenshot({path:out+'/gossip-320.png'});
    await page.reload({waitUntil:'domcontentloaded'});await ready();await conversation.waitFor({state:'visible'});
    assert.match(await conversation.locator('#conversation-lines').textContent(),/Алекс/);
    await tap(conversation.getByRole('button',{name:'Завершить разговор',exact:true}));await conversation.waitFor({state:'hidden',timeout:15000});
    saved=await state();assert.equal(saved.socialGraph.nextSeq,seq+1);
    assert.equal(evidence(saved,'resident_4','alex').evidence[0].source,'resident_3');
    assert.equal(evidence(saved,'mira','alex').known,false);
    await open('resident_4','alex');
    assert.match(await card.textContent(),/Репутация.*Слышал от Вера.*Подарок был принят/s);
    row.steps.push('real accepted reputation dialogue, reload before finish, one receipt, private attributed card');
   }else{
    await open('alex','mira');assert.match(await card.textContent(),/Репутация.*Личное впечатление.*Подарок был принят/s);
    row.steps.push('legacy direct evidence, shared relationship card');
   }
   await layout();await page.screenshot({path:out+'/card-'+width+'.png'});
   await page.reload({waitUntil:'domcontentloaded'});await ready();
   if(n===4){await open('resident_4','alex');assert.match(await card.textContent(),/Слышал от Вера/);}
   else{await open('alex','mira');assert.match(await card.textContent(),/Личное впечатление/);}
   assert.equal((await state()).socialGraph.nextSeq,seq+(n===4?1:0));
   await layout();assert.deepEqual(row.errors,[]);row.steps.push('v1 localStorage reload');row.status='PASS';flush();
   if(n===4){
    report.stress=await page.evaluate(async()=>{
     const {newSocialGraph,applySocialEvent,restoreSocialGraph}=await import('/src/social-graph.js');
     const {reputationContext,REPUTATION_GLOBAL_LIMIT,REPUTATION_VIEWER_LIMIT}=await import('/src/reputation.js');
     const check=(v,m)=>{if(!v)throw Error(m);};
     const ids=['alex','mira','resident_3','resident_4'],g=newSocialGraph(ids),results=[];
     const samples=[];
     for(let day=1;day<=365;day++){
      const now=day*1440+480;
      for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(i!==j){
       const e=applySocialEvent(g,{actorId:ids[i],targetId:ids[j],type:(day%2?'gift.accepted':'argue'),at:now});check(e,'native receipt');
       const t=performance.now();reputationContext(g,ids[j],ids[i],now);samples.push(performance.now()-t);
      }
      if([7,30,365].includes(day)){
       const bytes=new TextEncoder().encode(JSON.stringify(g.reputation)).length;
       check(bytes<=32768,'typical state exceeds 32 KiB: '+bytes);
       const loaded=restoreSocialGraph(JSON.parse(JSON.stringify(g)),ids,null,{now});
       for(const a of ids)for(const b of ids)if(a!==b)check(JSON.stringify(reputationContext(g,a,b,now))===JSON.stringify(reputationContext(loaded,a,b,now)),'restore parity');
       const times=samples.slice().sort((a,b)=>a-b);results.push({day,bytes,queryP95:times[Math.floor(times.length*.95)],rows:Object.values(g.reputation.byPair).reduce((n,r)=>n+r.length,0)});
      }
     }
     const many=Array.from({length:512},(_,i)=>'person_'+i),stress=newSocialGraph(many);
     for(let a=0;a<10;a++)for(let b=10;b<250;b++)check(applySocialEvent(stress,{actorId:many[b],targetId:many[a],type:'gift.accepted',at:480}),'stress receipt');
     const pairs=Object.entries(stress.reputation.byPair),count=pairs.reduce((n,[,r])=>n+r.length,0),viewers={};
     for(const [key,rows] of pairs){const [viewer]=JSON.parse(key);viewers[viewer]=(viewers[viewer]||0)+rows.length;}
     check(count===REPUTATION_GLOBAL_LIMIT&&Object.values(viewers).every(n=>n<=REPUTATION_VIEWER_LIMIT),'caps');
     return {results,registered:many.length,count,timerNote:'WebKit timing quantization; not physical iPhone latency'};
    });console.log('LS14_WEBKIT_STRESS '+JSON.stringify(report.stress));flush();
   }
  }catch(e){row.status='FAIL';row.error=String(e.stack||e);flush();throw e;}finally{await ctx.close();}
 }
}finally{await browser.close();flush();}
console.log('LS14_C4 '+JSON.stringify(report));
