/** Matched native phone lifecycle, frozen R8 vs its actual main. Diagnostic only. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium,webkit} from 'playwright';
const BASE='0623f53a332fea3f42a86a2ca4453dd198c84357';
const CANDIDATE='2121cb0a37f35cdf451fd9a892d574ab1a65777a';
const engine=process.argv[2]||'webkit';
assert.ok(['webkit','chromium'].includes(engine));
const seed=JSON.parse(readFileSync('seed.json','utf8'));
const out='artifacts/ux3-phone-lifecycle/'+engine;
mkdirSync(out,{recursive:true});
const report={engine,base:BASE,candidate:CANDIDATE,diagnostic:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),seedSha256:createHash('sha256').update(seed.raw).digest('hex'),viewport:{width:390,height:844},cycles:20,limits:'Browser runner, not iPhone. Whole-page Chromium post-GC heap/DOM counters include game. WebKit scoped DOM/listener proxies only. Listener counts are observed explicit registrations, not native live-listener or detached heap census. Visibility fallback is a simulated document.hidden branch, not actual background evidence.',cases:[]};
const write=()=>writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const browser=await (engine==='chromium'?chromium:webkit).launch({headless:false,...(engine==='chromium'?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}: {})});
try{
 for(const [variant,port] of [['baseline',8765],['candidate',8766]]){
  const c={variant,errors:[],samples:[],frames:[]};report.cases.push(c);write();
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   await context.addInitScript(s=>{
    if(localStorage.getItem(s.key)===null)localStorage.setItem(s.key,s.raw);
    localStorage.setItem(s.tour,'done');
    const registrations=new WeakMap(),active=new Set();
    let created=0,cleared=0,ticks=0,draws=0,touches=0;
    const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
    const capture=o=>typeof o==='boolean'?o:!!o?.capture;
    // No strong references to removed DOM nodes or enumeration of weak keys.
    EventTarget.prototype.addEventListener=function(type,fn,options){
     const result=add.call(this,type,fn,options);
     if(fn&&(this instanceof Node||this===window)){
      let byType=registrations.get(this);if(!byType)registrations.set(this,byType=new Map());
      const key=type+':'+capture(options);let callbacks=byType.get(key);
      if(!callbacks)byType.set(key,callbacks=new Set());callbacks.add(fn);
     }
     return result;
    };
    EventTarget.prototype.removeEventListener=function(type,fn,options){
     const result=remove.call(this,type,fn,options);
     registrations.get(this)?.get(type+':'+capture(options))?.delete(fn);return result;
    };
    const count=target=>[...(registrations.get(target)?.values()||[])].reduce((n,s)=>n+s.size,0);
    const set=window.setInterval.bind(window),clear=window.clearInterval.bind(window);
    window.setInterval=(callback,...args)=>{
     if(typeof callback!=='function'||callback.name!=='refreshSportsPhone')return set(callback,...args);
     const id=set(function(...a){ticks++;return callback.apply(this,a)},...args);active.add(id);created++;return id;
    };
    window.clearInterval=id=>{if(active.delete(id))cleared++;return clear(id);};
    const fill=CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect=function(...args){
     if(this.canvas.classList?.contains('sports-phone-stream-canvas'))draws++;
     return fill.apply(this,args);
    };
    add.call(document,'touchstart',e=>{if(e.isTrusted)touches++},true);
    window.__phoneCompareProbe=()=>{
     const phone=document.querySelector('#career-phone-panel'),body=phone?.querySelector('.career-phone-body');
     const nodes=phone?[phone,...phone.querySelectorAll('*')]:[];
     return {active:active.size,created,cleared,ticks,draws,touches,hidden:document.hidden,
      phoneElements:nodes.length,phoneRegistrations:nodes.reduce((n,e)=>n+count(e),0),
      bodyElements:body?.querySelectorAll('*').length??0,canvases:phone?.querySelectorAll('canvas').length??0,
      documentRegistrations:count(document),windowRegistrations:count(window)};
    };
   },seed);
   const p=await context.newPage();p.on('pageerror',e=>c.errors.push(e.message));p.on('crash',()=>c.errors.push('crash'));
   const probe=()=>p.evaluate(()=>window.__phoneCompareProbe());
   const tap=async selector=>{
    const loc=p.locator(selector);await loc.waitFor({state:'visible',timeout:15000});
    const old=(await probe()).touches;await loc.tap();assert.ok((await probe()).touches>old,selector+' trusted tap');
   };
   const phone='#career-phone-panel',close=phone+' .career-phone-x',launcher='#career-phone-toggle';
   const open=async()=>{await tap(launcher);await p.locator(phone).waitFor({state:'visible'});assert.equal((await probe()).active,1);};
   const dismiss=async()=>{await tap(close);await p.locator(phone).waitFor({state:'hidden'});assert.equal((await probe()).active,0);};
   const stream=async()=>{await tap(phone+' [data-phone-app="sports"]');await tap(phone+' [data-sports-tab="stream"]');await p.locator(phone+' .sports-phone-stream-canvas').waitFor({state:'visible'});assert.equal((await probe()).canvases,1);};
   const root=()=>p.evaluate(()=>window.__LifeSimWorldReadQA.rootBytes());
   const shot=async label=>{await p.screenshot({path:out+'/'+variant+'-'+label+'.png',timeout:20000});c.frames.push(label);};
   await p.goto('http://127.0.0.1:'+port+'/?mob=qa&world-read=qa',{waitUntil:'domcontentloaded'});
   await p.locator('#loading').waitFor({state:'hidden',timeout:120000});
   await p.waitForFunction(()=>window.__LifeSimMOBR4QA?.status().ready&&window.__LifeSimMOBR4QA.status().residents.length===4,null,{timeout:30000});
   if(!(await p.evaluate(()=>window.__LifeSimMOBR4QA.status().paused)))await tap('#pause-btn');
   await p.waitForFunction(()=>window.__LifeSimMOBR4QA.status().paused);
   await tap('#pick-'+seed.ids[0]);
   assert.equal(await p.evaluate(()=>window.__LifeSimMOBR4QA.status().selected),seed.ids[0]);
   // Matched home and bank captures on the same paused resident and seed.
   for(const [w,h] of [[390,844],[320,568]]){
    await p.setViewportSize({width:w,height:h});
    await open();await shot('home-'+w);await tap(phone+' [data-phone-app="finance"]');await shot('bank-'+w);await dismiss();
   }
   await p.setViewportSize({width:390,height:844});
   // Warm both variants once using identical paths before the closed measurements.
   await open();await stream();
   const visibleBefore=(await probe()).draws;
   await p.waitForFunction(n=>window.__phoneCompareProbe().draws>n,visibleBefore,{polling:100,timeout:5000});
   // Try real tab-background visibility first; if unsupported, exercise only the
   // branch with an explicit temporary getter and disclose the limitation.
   const other=await context.newPage();await other.goto('about:blank');await other.bringToFront();
   let actual=true;
   try{await p.waitForFunction(()=>document.hidden,null,{polling:100,timeout:4000});}
   catch{actual=false;await p.bringToFront();await p.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}));}
   try{
    await delay(450);const hiddenStart=await probe();assert.equal(hiddenStart.hidden,true);
    await delay(1200);const hiddenEnd=await probe();assert.equal(hiddenEnd.draws,hiddenStart.draws,'no stream painting while hidden');
    if(!actual)await p.evaluate(()=>delete document.hidden);
    await p.bringToFront();await p.waitForFunction(()=>!document.hidden,null,{polling:100,timeout:5000});
    await p.waitForFunction(n=>window.__phoneCompareProbe().draws>n,hiddenEnd.draws,{polling:100,timeout:5000});
    c.visibility={mode:actual?'actual-tab-background':'simulated-hidden-getter',hiddenStart,hiddenEnd,resumed:await probe()};
   }finally{if(!actual)await p.evaluate(()=>delete document.hidden);await other.close();}
   await dismiss();
   const cdp=engine==='chromium'?await context.newCDPSession(p):null;
   const sample=async cycle=>{
    const s={cycle,...await probe()};
    if(cdp){
     await cdp.send('HeapProfiler.collectGarbage');await delay(150);await cdp.send('HeapProfiler.collectGarbage');
     s.heap=await cdp.send('Runtime.getHeapUsage');s.dom=await cdp.send('Memory.getDOMCounters');
    }
    c.samples.push(s);write();return s;
   };
   const before=await root(),start=await sample(0);
   for(let i=1;i<=20;i++){
    await open();await stream();await dismiss();
    const state=await probe();assert.equal(state.active,0);
    if(variant==='candidate'){assert.equal(state.bodyElements,0);assert.equal(state.canvases,0);}
    if([5,10,20].includes(i))await sample(i);
   }
   const end=c.samples.at(-1);
   assert.equal(end.created-start.created,20);assert.equal(end.cleared-start.cleared,20);
   assert.equal(await root(),before,'paused navigation changed actual game root');
   assert.deepEqual(c.errors,[]);c.pass=true;write();
  }catch(e){c.failure=String(e?.stack||e);write();throw e;}
  finally{await context.close();}
 }
 const [base,next]=report.cases;
 const delta=(c,key,field)=>c.samples.at(-1)[key][field]-c.samples[0][key][field];
 report.comparison={baselineClosedBody:base.samples.at(-1).bodyElements,candidateClosedBody:next.samples.at(-1).bodyElements,
   baselineClosedCanvas:base.samples.at(-1).canvases,candidateClosedCanvas:next.samples.at(-1).canvases,
   baselinePhoneRegistrations:base.samples.at(-1).phoneRegistrations,candidatePhoneRegistrations:next.samples.at(-1).phoneRegistrations,
   baselineDocumentRegistrationGrowth:base.samples.at(-1).documentRegistrations-base.samples[0].documentRegistrations,
   candidateDocumentRegistrationGrowth:next.samples.at(-1).documentRegistrations-next.samples[0].documentRegistrations,
   baselineWindowRegistrationGrowth:base.samples.at(-1).windowRegistrations-base.samples[0].windowRegistrations,
   candidateWindowRegistrationGrowth:next.samples.at(-1).windowRegistrations-next.samples[0].windowRegistrations};
 assert.ok(report.comparison.candidatePhoneRegistrations<=next.samples[0].phoneRegistrations,'closed phone registrations grow');
 assert.ok(report.comparison.candidateDocumentRegistrationGrowth<=report.comparison.baselineDocumentRegistrationGrowth+1,'document registration growth');
 assert.ok(report.comparison.candidateWindowRegistrationGrowth<=report.comparison.baselineWindowRegistrationGrowth+1,'window registration growth');
 if(engine==='chromium'){
  report.comparison.postGC={baselineHeapGrowth:delta(base,'heap','usedSize'),candidateHeapGrowth:delta(next,'heap','usedSize'),
   baselineNodeGrowth:delta(base,'dom','nodes'),candidateNodeGrowth:delta(next,'dom','nodes'),
   baselineListenerGrowth:delta(base,'dom','jsEventListeners'),candidateListenerGrowth:delta(next,'dom','jsEventListeners')};
  // Conservative whole-page drift falsifiers, not device memory budgets.
  const g=report.comparison.postGC;
  assert.ok(g.candidateHeapGrowth<=Math.max(0,g.baselineHeapGrowth)+2*1024*1024,'post-GC heap grows over baseline + 2 MiB');
  assert.ok(g.candidateNodeGrowth<=Math.max(0,g.baselineNodeGrowth)+128,'post-GC nodes grow over baseline + 128');
  assert.ok(g.candidateListenerGrowth<=Math.max(0,g.baselineListenerGrowth)+32,'post-GC listeners grow over baseline + 32');
 }
 report.pass=true;write();console.log('UX3_PHONE_MATCHED_PASS',engine,JSON.stringify(report.comparison),report.cases.map(c=>c.visibility.mode).join(','));
}finally{write();await browser.close();}
