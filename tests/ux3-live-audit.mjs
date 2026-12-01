/** Diagnostic baseline survey. Never deploy or merge. Live site only; synthetic browser profiles. */
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {newGame,SAVE_KEY} from '../src/simulation.js';
import {nearestWalkable} from '../src/navigation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {enqueueAction} from '../src/action-queue.js';

const engine=process.argv[2];assert.ok(['chromium','webkit'].includes(engine));
const out='artifacts/ux3-audit',base=process.env.AUDIT_BASELINE;
const url='https://mryandexxx-spec.github.io/lifesim-prototype/';
const git=(...args)=>execFileSync('git',args);
const sha=b=>createHash('sha256').update(b).digest('hex');
mkdirSync(out+'/frames',{recursive:true});mkdirSync(out+'/video',{recursive:true});
const report={schema:1,baseline:base,harness:git('rev-parse','HEAD').toString().trim(),url,engine,started:new Date().toISOString(),status:'OPEN',fingerprints:[],cells:[],notes:['Scripted trusted touch, not human discoverability or physical iPhone.','Wall time includes automation waits and software rendering.','Canvas hit-test samples measure pointer reachability, not visual obstruction. Video/screenshots require visual review.','Three source-file fingerprints, not complete asset provenance.','Failure of a locator/precondition is UNRESOLVED pending triage, not a proven product defect.']};
const flush=()=>writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
async function fingerprint(phase){
 const row={phase,files:[]};report.fingerprints.push(row);
 for(const file of ['index.html','styles.css','src/game.js']){
  const expected=sha(git('show',base+':'+file));
  const r=await fetch(url+file+'?ux3audit='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(25000)});
  const actual=sha(Buffer.from(await r.arrayBuffer()));row.files.push({file,http:r.status,expected,actual,match:r.ok&&actual===expected});flush();console.log('UX3_FINGERPRINT '+JSON.stringify({phase,...row.files.at(-1)}));
 }
 assert.ok(row.files.every(x=>x.match),'live source fingerprint differs; do not attribute results to baseline');
}
function seed(n){
 let r=newHousehold('2026-12-01');r.calendar.anchorConfirmed=true;
 if(n===4){
  const ids=['alex','mira','resident_3','resident_4'];
  const mk=(id,name,x,z)=>{const a=newGame();a.personality.name=name;a.position=nearestWalkable({x,z},r.world);return {id,identity:{firstName:name,lastName:'Тест',lifeStage:'adult'},actor:a};};
  r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:mk('resident_3','Вера',-3.2,2.6),resident_4:mk('resident_4','Игорь',3.5,2.6)},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};
  r=loadHousehold(JSON.parse(JSON.stringify(r)));
 }
 setHouseholdAutonomy(r,false);r.paused=true;r.otherSim.paused=true;
 for(const id of ['bed','fridge','shower'])enqueueAction(r.actionQueues,'alex',{type:'object',actionId:id});
 for(const id of ['sofa','bed'])enqueueAction(r.actionQueues,'mira',{type:'object',actionId:id});
 return r;
}
let browser;
try{
 await fingerprint('before');
 browser=engine==='chromium'?await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):await webkit.launch({headless:true});
 // Negative control for the geometry/hit-test concept, separate from the game.
 const control=await browser.newPage({viewport:{width:320,height:568}});
 await control.setContent('<button id="tiny" style="position:absolute;left:10px;top:10px;width:20px;height:20px">x</button><div id="cover" style="position:absolute;left:0;top:0;width:80px;height:80px;background:white"></div>');
 report.negativeControl=await control.evaluate(()=>({small:document.querySelector('#tiny').getBoundingClientRect().width<44,covered:document.elementFromPoint(20,20).id==='cover'}));await control.close();
 assert.ok(report.negativeControl.small&&report.negativeControl.covered);
 for(const [width,height,n] of [[390,844,2],[320,568,4],[844,390,2],[375,667,2]]){
  const label=width+'x'+height+'-'+n,root=seed(n);
  const cell={width,height,n,fixtureSha256:sha(JSON.stringify(root)),cases:[],errors:[],status:'OPEN'};report.cells.push(cell);flush();
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block',recordVideo:{dir:out+'/video',size:width>height?{width:480,height:240}:{width:240,height:480}}});
  try{
   await ctx.addInitScript(({key,record,tour})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(record));
    localStorage.setItem(tour,'done');window.auditTouches=[];window.auditFrameDeltas=[];
    document.addEventListener('touchstart',e=>{if(e.isTrusted)window.auditTouches.push({t:performance.now(),id:e.target?.id||'',tag:e.target?.tagName,x:e.touches[0]?.clientX,y:e.touches[0]?.clientY})},{capture:true});
    let last=0;function frame(t){if(last&&window.auditFrameDeltas.length<6000)window.auditFrameDeltas.push(t-last);last=t;requestAnimationFrame(frame)}requestAnimationFrame(frame);
   },{key:SAVE_KEY,record:root,tour:UI_TOUR_STORAGE_KEY});
   const page=await ctx.newPage();page.setDefaultTimeout(5500);
   page.on('pageerror',e=>cell.errors.push({type:'pageerror',message:e.message}));
   page.on('crash',()=>cell.errors.push({type:'crash'}));
   page.on('requestfailed',r=>cell.errors.push({type:'requestfailed',url:r.url(),error:r.failure()?.errorText}));
   page.on('response',r=>{if(r.status()>=400)cell.errors.push({type:'http',url:r.url(),status:r.status()})});
   const $=s=>page.locator(s);
   const count=()=>page.evaluate(()=>window.auditTouches.length);
   const tap=async s=>{const el=$(s);await el.scrollIntoViewIfNeeded();const before=await count();await el.tap();assert.ok(await count()>before,'no trusted touch '+s);};
   const visible=async s=>{await $(s).waitFor({state:'visible'});};
   const hidden=async s=>{await $(s).waitFor({state:'hidden'});};
   const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
   const snapshot=async name=>{
    const metrics=await page.evaluate(()=>{
     const canvas=document.querySelector('#game-canvas'),box=canvas.getBoundingClientRect();
     const hits={canvas:0,total:0,overlays:{}};
     for(let i=0;i<20;i++)for(let j=0;j<20;j++){
      const x=box.left+(i+.5)*box.width/20,y=box.top+(j+.5)*box.height/20;
      if(x<0||y<0||x>=innerWidth||y>=innerHeight)continue;
      const e=document.elementFromPoint(x,y);hits.total++;
      if(e===canvas)hits.canvas++;else{const k=e?.closest('[id]')?.id||e?.tagName||'none';hits.overlays[k]=(hits.overlays[k]||0)+1;}
     }
     const controls=[];
     for(const e of document.querySelectorAll('button,[role=button],select,input,summary')){
      const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      if(!r.width||!r.height||s.visibility==='hidden'||s.display==='none'||r.right<=0||r.bottom<=0||r.left>=innerWidth||r.top>=innerHeight)continue;
      const x=Math.max(0,Math.min(innerWidth-1,r.left+r.width/2)),y=Math.max(0,Math.min(innerHeight-1,r.top+r.height/2)),hit=document.elementFromPoint(x,y);
      const label=(e.getAttribute('aria-label')||e.textContent||e.getAttribute('title')||'').trim().slice(0,100);
      controls.push({id:e.id||null,label,w:Math.round(r.width),h:Math.round(r.height),x:Math.round(r.x),y:Math.round(r.y),disabled:!!e.disabled,centerHit:e===hit||e.contains(hit),inside:r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1});
     }
     const samples=window.auditFrameDeltas.slice().sort((a,b)=>a-b);
     return {viewport:[innerWidth,innerHeight],document:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],canvasHit: hits,controls,frameSamples:samples.length,frameP50:samples[Math.floor(samples.length*.5)]??null,frameP95:samples[Math.floor(samples.length*.95)]??null,panels:[...document.querySelectorAll('section,aside,dialog')].filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0&&getComputedStyle(e).visibility!=='hidden').map(e=>e.id||e.className)};
    });
    const path='frames/'+label+'-'+name+'.png';await page.screenshot({path:out+'/'+path,scale:'css',timeout:15000});
    return {path,metrics};
   };
   const boot=async()=>{await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});await $('#loading').waitFor({state:'hidden',timeout:85000});assert.ok(await page.evaluate(async()=>{const {Application}=await import('playcanvas');return Boolean(Application.getApplication()?.graphicsDevice?.canvas)}),'actual PlayCanvas renderer');if(await $('#pause-btn').getAttribute('aria-label')!=='Продолжить')await tap('#pause-btn');};
   let dirty=false;
   const run=async(id,fn)=>{
    if(!['insight','world-object','furniture','construction','yard','settings'].includes(id))return;
    if(id==='settings'&&(engine!=='chromium'||![390,375].includes(width)))return;
    const row={id,status:'OPEN',frames:[]};cell.cases.push(row);flush();
    try{
     if(dirty||cell.cases.length>1){await boot();dirty=false;}
     const start=performance.now(),before=await count();
     const cap=async name=>{row.frames.push(await snapshot(id+'-'+name));flush();};
     await fn(cap);
     row.elapsedMs=Math.round(performance.now()-start);row.taps=(await count())-before;row.status='OBSERVED';row.trace=await page.evaluate(n=>window.auditTouches.slice(n),before);
    }catch(e){row.status='UNRESOLVED';row.error=String(e.stack||e);row.failedTrace=await page.evaluate(()=>window.auditTouches).catch(()=>[]);dirty=true;try{row.frames.push(await snapshot(id+'-failure'))}catch(err){row.captureError=String(err)}}
    flush();console.log('UX3_CASE '+JSON.stringify({engine,label,id,status:row.status,taps:row.taps,ms:row.elapsedMs,error:row.error?.slice(0,250)}));
   };
   const t0=performance.now();
   try{await boot();cell.bootMs=Math.round(performance.now()-t0);cell.status='BOOTED';flush()}catch(e){cell.status='BOOT_UNRESOLVED';cell.bootError=String(e.stack||e);try{cell.bootFrame=await snapshot('boot-failure')}catch{};flush();continue}
   await run('life',async cap=>{await cap('hud');await tap('#hud-toggle');await cap('needs');await tap('#hud-toggle');});
   await run('family-queue',async cap=>{await tap('#pick-mira');await cap('mira');await tap(n===4?'#pick-resident_3':'#pick-alex');await cap('selected');await tap('#plan-peek');await visible('#queue-panel');await cap('queue');await tap('#queue-close');await tap('#pick-alex');});
   await run('insight',async cap=>{if(!await $('#insight-toggle').isVisible())await tap('#hud-toggle');await visible('#insight-toggle');await cap('entry');await tap('#insight-toggle');await visible('#insight-panel');await cap('why');await tap('#insight-close');await hidden('#insight-panel');});
   await run('profile',async cap=>{await tap('#mind-toggle');await visible('#mind-panel');await cap('overview');for(const id of ['skills','opportunities','biography','overview']){await tap('#mind-tab-'+id);await cap(id)}await tap('#mind-relationship-card-btn');await visible('#social-menu-panel');await cap('relationships');await tap('#social-menu-close');if(await $('#mind-panel').isVisible())await tap('#mind-close');});
   await run('camera-social',async cap=>{await tap('#pick-mira');await tap('#view-toggle');await tap('#menu-find-resident-btn');await page.waitForTimeout(2100);await cap('focused');await tap('#pick-alex');const p=await page.evaluate(async()=>{const {Application,Vec3}=await import('playcanvas');const app=Application.getApplication(),a=app.root.findByName('Мира'),cam=app.root.findComponents('camera').find(c=>c.enabled),r=document.querySelector('#game-canvas').getBoundingClientRect();return [1.45,1,1.85].map(y=>{const v=cam.worldToScreen(a.getPosition().clone().add(new Vec3(0,y,0)));return {x:Math.round(v.x+r.left),y:Math.round(v.y+r.top)}}).filter(p=>document.elementFromPoint(p.x,p.y)?.id==='game-canvas')});assert.ok(p.length,'no reachable projected resident');let opened=false;for(const q of p){const before=await count();await page.touchscreen.tap(q.x,q.y);assert.ok(await count()>before);await page.waitForTimeout(200);if(await $('#social-context').isVisible()){opened=true;break}for(const [panel,close] of [['#ground-walk-menu','#ground-walk-close'],['#action-sheet','#close-action']])if(await $(panel).isVisible())await tap(close)}assert.ok(opened,'social context not reached');await cap('social');await tap('#social-context-close');});
   await run('world-object',async cap=>{await tap('#view-toggle');await visible('#view-panel');if(await $('#item-labels-btn').getAttribute('aria-pressed')!=='true')await tap('#item-labels-btn');await tap('#view-close');await cap('labels');const before=await state();const item=$('#hotspots button:visible').first();assert.ok(await item.count(),'no visible object label after enabling');const c=await count();await item.tap();assert.ok(await count()>c);await visible('#action-sheet');await cap('object');await tap('#close-action');const after=await state();assert.equal(after.shop.credits,before.shop.credits);assert.deepEqual(after.actionQueues,before.actionQueues);});
   await run('furniture',async cap=>{const act=k=>'[data-parcel-action="'+k+'"]';await tap('#home-open');await tap('#home-furnish');await visible('#parcel-editor');await cap('editor');await tap(act('group:shop'));await cap('catalog');const before=await state();const chair=$('#furnish-stock button[data-item-id="chair.loft"]');const c=await count();await chair.tap();assert.ok(await count()>c,'trusted catalog tap');await cap('selection');await tap(act('try'));await cap('preview');assert.equal(await $('#parcel-editor').getAttribute('data-stage'),'draft');await tap(act('cancel'));assert.equal((await state()).shop.credits,before.shop.credits,'preview cancel wallet invariant');await tap(act('group:storage'));await cap('warehouse');await tap(act('back'));await tap(act('group:owned'));await cap('owned');await tap(act('back'));await tap(act('exit'));await hidden('#parcel-editor');});
   await run('construction',async cap=>{const act=k=>'[data-parcel-action="'+k+'"]';await tap('#home-open');await tap('#home-build');await visible('#parcel-editor');await cap('entry');const before=await state();for(const id of ['room','walls','openings','finishes','roof','porch']){await tap(act('group:'+id));await cap(id);await tap(act('back'));}await tap(act('group:room'));await tap(act('pick:room'));await cap('room-draft');await tap(act('cancel'));assert.equal((await state()).shop.credits,before.shop.credits);await tap(act('exit'));await hidden('#parcel-editor');});
   await run('yard',async cap=>{const act=k=>'[data-parcel-action="'+k+'"]';await tap('#home-open');await tap('#home-outdoors');await visible('#parcel-editor');await cap('entry');for(const id of ['ground','plants','garden','objects']){await tap(act('group:'+id));await cap(id);await tap(act('back'));}await tap(act('group:ground'));const first=$('#parcel-editor [data-parcel-action^="pick:"]').first();const k=await first.getAttribute('data-parcel-action');const before=await state();await tap(act(k));await cap('draft');await tap(act('cancel'));assert.equal((await state()).shop.credits,before.shop.credits);await tap(act('exit'));await hidden('#parcel-editor');});
   await run('pool',async cap=>{await tap('#home-open');await tap('#home-pool');await visible('#parcel-editor');await cap('editor');await tap('[data-parcel-action=exit]');});
   await run('phone',async cap=>{await tap('#career-phone-toggle');await visible('#career-phone-panel');await cap('home');for(const app of ['work','food','finance','calls','sports','family','notifications']){await tap('[data-phone-app="'+app+'"]');await cap(app);await tap('.phone-platform-home')}await tap('.career-phone-x');await tap('#family-balance-chip');await cap('direct-finance');await tap('.career-phone-x');});
   await run('calendar',async cap=>{await tap('#calendar-anchor-toggle');await visible('#life-calendar');await cap('day');for(const id of ['week','month','day']){await tap('[data-lc-view='+id+']');await cap(id+'-view')}await tap('#lc-add');await cap('event');await tap('#lc-event-back-top');await tap('#lc-close');});
   await run('settings',async cap=>{await tap('#view-toggle');await visible('#view-panel');await cap('menu');await tap('#view-close');await hidden('#view-panel');});
   await run('cas',async cap=>{await tap('#view-toggle');await tap('#menu-cas-create-btn');await visible('#cas-create-dialog[open]');await cap('library');await tap('#cas-new');await cap('identity');await $('#cas-first-name').fill('Тест');await tap('#cas-next');await visible('#cas-real-preview');await cap('loading');await page.waitForFunction(()=>!document.querySelector('#cas-next')?.disabled&&document.querySelectorAll('#cas-asset-list [data-status="done"],#cas-asset-list [data-status="cached"]').length>0,{},{timeout:95000});await cap('appearance');await tap('#cas-create-dialog button[aria-label="Закрыть редактор"]');await hidden('#cas-create-dialog[open]');});
   await run('reload',async cap=>{await boot();await cap('returned');assert.equal((await state()).version,1);});
   cell.status='SURVEYED';
  }catch(e){cell.status='HARNESS_UNRESOLVED';cell.error=String(e.stack||e)}finally{await ctx.close();flush()}
 }
 await fingerprint('after');report.status='SURVEY_RECORDED';
}catch(e){report.status='BLOCKED';report.error=String(e.stack||e);console.error('UX3_BLOCKED '+report.error);process.exitCode=1}
finally{if(browser)await browser.close();report.finished=new Date().toISOString();flush();console.log('UX3_SUMMARY '+JSON.stringify({status:report.status,cells:report.cells.map(c=>({size:c.width+'x'+c.height,n:c.n,status:c.status,cases:c.cases.map(x=>[x.id,x.status]),errors:c.errors.length}))}));}
