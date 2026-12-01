import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {newHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
const engine=process.argv[2];assert.ok(['webkit','chromium'].includes(engine));
const base='7694efee306b8d26ed2e8821a57d5ba3e98fbd01',url='https://mryandexxx-spec.github.io/lifesim-prototype/',dir='artifacts/parcel-layout';
mkdirSync(dir,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const candidate=`
/* Diagnostic overlay: one bounded scroll body with fixed header and action dock. */
.app-shell[data-parcel] .parcel-editor[data-stage="list"] {
  max-height:62dvh; overflow:hidden;
}
.app-shell[data-parcel] .parcel-editor[data-stage="list"] > :is(header,output,.parcel-actions,nav) {
  flex-shrink:0;
}
.app-shell[data-parcel] .parcel-editor[data-stage="list"] > :is(.parcel-choices,.parcel-native) {
  min-height:0; flex:1 1 auto; overflow:auto;
}
.app-shell[data-parcel] .parcel-editor[data-stage="list"] .parcel-native > :is(.furnish-shop,.furnish-warehouse) {
  min-height:0; max-height:none; overflow:visible;
}
@media (orientation:landscape) and (min-width:540px) {
  .app-shell[data-parcel] .parcel-editor[data-stage="list"] {
    top:max(6px,env(safe-area-inset-top)); bottom:max(6px,env(safe-area-inset-bottom)); max-height:none;
    width:min(38%,420px); border-radius:14px;
  }
}
`;
const report={schema:1,engine,baseline:base,head:execFileSync('git',['rev-parse','HEAD']).toString().trim(),candidateSha256:sha(candidate),fingerprints:[],cells:[],status:'OPEN',notes:['Diagnostic CSS only, not production patch.','Screen-space center hit is a geometric proxy, not human usability.','Paused synthetic save, not physical iPhone.']};
const flush=()=>writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
writeFileSync(dir+'/candidate.css',candidate);
async function fingerprint(phase){
 const rows=[];report.fingerprints.push({phase,rows});
 for(const file of ['index.html','styles.css','src/game.js']){
  const expected=sha(execFileSync('git',['show',base+':'+file]));
  const r=await fetch(url+file+'?uxpoc='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(25000)});
  const actual=sha(Buffer.from(await r.arrayBuffer()));rows.push({file,http:r.status,expected,actual,match:r.ok&&expected===actual});flush();
 }
 assert.ok(rows.every(x=>x.match),'live Pages source fingerprint mismatch');
}
let browser;
try{
 await fingerprint('before');
 browser=engine==='chromium'?await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):await webkit.launch({headless:true});
 const c=await browser.newPage({viewport:{width:320,height:568}});
 await c.setContent('<button style="position:absolute;top:550px;height:44px;width:44px">x</button>');
 report.negativeControl=await c.evaluate(()=>{const r=document.querySelector('button').getBoundingClientRect();return r.bottom>innerHeight&&r.height>=44});assert.ok(report.negativeControl);await c.close();
 const root=newHousehold('2026-12-01');root.calendar.anchorConfirmed=true;setHouseholdAutonomy(root,false);root.paused=true;root.otherSim.paused=true;
 report.fixtureSha256=sha(JSON.stringify(root));
 for(const [i,[width,height]] of [[320,568],[844,390],[390,844]].entries()){
  for(const variant of i%2===0?['original','candidate']:['candidate','original']){
   const cell={width,height,variant,heldOut:width===390,steps:[],status:'OPEN',errors:[]};report.cells.push(cell);flush();
   const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
   try{
    await ctx.addInitScript(({key,record,tour})=>{
     if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));
     localStorage.setItem(tour,'done');window.auditTouches=[];
     document.addEventListener('touchstart',e=>{if(e.isTrusted)window.auditTouches.push({id:e.target?.closest('[id]')?.id||'',action:e.target?.closest('[data-parcel-action]')?.dataset.parcelAction||'',x:e.touches[0]?.clientX,y:e.touches[0]?.clientY})},true);
    },{key:SAVE_KEY,record:root,tour:UI_TOUR_STORAGE_KEY});
    const page=await ctx.newPage();page.setDefaultTimeout(7500);page.on('pageerror',e=>cell.errors.push(e.message));
    const $=s=>page.locator(s),act=s=>'[data-parcel-action="'+s+'"]';
    const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
    const tap=async loc=>{const el=typeof loc==='string'?$(loc):loc;const before=await page.evaluate(()=>window.auditTouches.length);await el.tap();assert.ok(await page.evaluate(()=>window.auditTouches.length)>before,'missing trusted touch');};
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});await $('#loading').waitFor({state:'hidden',timeout:85000});
    assert.ok(await page.evaluate(async()=>{const {Application}=await import('playcanvas');return Boolean(Application.getApplication()?.graphicsDevice?.canvas)}),'actual WebGL');
    if(variant==='candidate')await page.addStyleTag({content:candidate});
    if(await $('#pause-btn').getAttribute('aria-label')!=='Продолжить')await tap('#pause-btn');
    const capture=async (name,selectors)=>{
     const data=await page.evaluate(sels=>{
      function measure(e){if(!e)return null;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;const hit=document.elementFromPoint(x,y);return {x:r.x,y:r.y,w:r.width,h:r.height,inside:r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,centerHit:!!hit&&(hit===e||e.contains(hit)),scrollHeight:e.scrollHeight,clientHeight:e.clientHeight,scrollTop:e.scrollTop,overflow:getComputedStyle(e).overflowY};}
      const metrics=Object.fromEntries(sels.map(s=>[s,measure(document.querySelector(s))]));
      const canvas=document.querySelector('#game-canvas'),r=canvas.getBoundingClientRect();let total=0,hit=0;
      for(let x=0;x<20;x++)for(let y=0;y<20;y++){const px=r.left+(x+.5)*r.width/20,py=r.top+(y+.5)*r.height/20;if(px<0||py<0||px>=innerWidth||py>=innerHeight)continue;total++;if(document.elementFromPoint(px,py)===canvas)hit++;}
      return {metrics,root:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],viewport:[innerWidth,innerHeight],canvasHit:{hit,total}};
     },selectors);
     const image=width+'x'+height+'-'+variant+'-'+name+'.png';await page.screenshot({path:dir+'/'+image,scale:'css',timeout:15000});cell.steps.push({name,image,...data});flush();return data;
    };
    const critical=(data,sel)=>{const a=data.metrics[sel];return !!a&&a.inside&&a.centerHit&&a.w>=44&&a.h>=44};
    const checkRoot=data=>assert.deepEqual(data.root,data.viewport,'root overflow');
    let failures=[];
    const wallet=(await state()).shop.credits;
    try{
     await tap('#home-open');await tap('#home-furnish');await tap(act('group:shop'));
     const initial=await capture('catalog-initial',['#parcel-editor','.parcel-native',act('try'),act('back'),act('exit'),'#furnish-stock > button:not([hidden])']);
     checkRoot(initial);cell.catalogInitialCTA=critical(initial,act('try'));cell.catalogInitialExit=critical(initial,act('exit'));
     const last=$('#furnish-stock > button:visible').last();assert.ok(await last.count());await last.scrollIntoViewIfNeeded();await tap(last);
     await capture('catalog-last',['.parcel-native',act('try'),act('back')]);
     const chair=$('#furnish-stock button[data-item-id="chair.loft"]');await chair.scrollIntoViewIfNeeded();await tap(chair);
     const chosen=await capture('catalog-chair',[act('try'),act('back')]);checkRoot(chosen);cell.selectedCTA=critical(chosen,act('try'));
     await tap(act('try'));await $('#parcel-editor[data-stage="draft"]').waitFor({state:'visible'});
     const draft=await capture('preview',[act('cancel'),act('apply')]);checkRoot(draft);
     await tap(act('cancel'));assert.equal((await state()).shop.credits,wallet,'cancel wallet');
     await tap(act('exit'));await $('#parcel-editor').waitFor({state:'hidden'});cell.catalog='OBSERVED';
    }catch(e){cell.catalog='UNRESOLVED';failures.push('catalog: '+String(e));try{await capture('catalog-error',['#parcel-editor','.parcel-native',act('try'),act('exit')])}catch{}}
    if(cell.catalog!=='OBSERVED'){
     await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});await $('#loading').waitFor({state:'hidden',timeout:85000});if(variant==='candidate')await page.addStyleTag({content:candidate});if(await $('#pause-btn').getAttribute('aria-label')!=='Продолжить')await tap('#pause-btn');
    }
    try{
     await tap('#home-open');await tap('#home-build');await tap(act('group:finishes'));
     const sel='#parcel-editor .parcel-choices > button:last-child';
     const initial=await capture('finishes-initial',[sel,'.parcel-choices',act('back'),act('exit')]);checkRoot(initial);cell.finishInitialLast=critical(initial,sel);cell.finishInitialBack=critical(initial,act('back'));
     const last=$(sel);await last.scrollIntoViewIfNeeded();const final=await capture('finishes-last',[sel,act('back')]);checkRoot(final);cell.finishLastAfterScroll=critical(final,sel);assert.ok(cell.finishLastAfterScroll,'last finish tool not reachable after intentional scroll');
     await tap(act('back'));await tap(act('exit'));await $('#parcel-editor').waitFor({state:'hidden'});assert.equal((await state()).shop.credits,wallet);cell.finishes='OBSERVED';
    }catch(e){cell.finishes='UNRESOLVED';failures.push('finishes: '+String(e));try{await capture('finishes-error',['#parcel-editor','.parcel-choices',act('back'),act('exit')])}catch{}}
    cell.touches=await page.evaluate(()=>window.auditTouches);cell.failures=failures;cell.status=failures.length?'UNRESOLVED':'OBSERVED';
   }catch(e){cell.status='UNRESOLVED';cell.error=String(e.stack||e)}finally{await ctx.close();flush()}
   console.log('PARCEL_CELL '+JSON.stringify({width,height,variant,status:cell.status,catalog:cell.catalog,finishes:cell.finishes,initialCTA:cell.catalogInitialCTA,selectedCTA:cell.selectedCTA,finishLast:cell.finishLastAfterScroll,error:cell.error||cell.failures}));
  }
 }
 await fingerprint('after');
 const landscapeOriginal=report.cells.find(c=>c.width===844&&c.variant==='original'),landscapeCandidate=report.cells.find(c=>c.width===844&&c.variant==='candidate');
 const candidates=report.cells.filter(c=>c.variant==='candidate');
 report.verdict=landscapeOriginal?.catalogInitialCTA===false&&landscapeCandidate?.catalogInitialCTA===true&&candidates.length===3&&candidates.every(c=>c.status==='OBSERVED'&&c.catalogInitialCTA&&c.catalogInitialExit&&c.selectedCTA&&c.finishInitialBack&&c.finishLastAfterScroll&&!c.errors.length)?'CANDIDATE_SUPPORTED_FOR_GEOMETRY':'REVIEW_REQUIRED';
 report.status='RECORDED';console.log('PARCEL_VERDICT '+report.verdict);
}catch(e){report.status='BLOCKED';report.error=String(e.stack||e);console.error(report.error);process.exitCode=1}
finally{if(browser)await browser.close();flush()}
