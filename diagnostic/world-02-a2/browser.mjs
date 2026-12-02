import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {webkit,devices} from 'playwright';
const print=(kind,details)=>console.log(JSON.stringify({kind,...details}));
const hash=s=>createHash('sha256').update(s).digest('hex');
const browser=await webkit.launch({headless:true});
try{
 const context=await browser.newContext({...devices['iPhone 13']});
 const a=await context.newPage(),b=await context.newPage();
 const url='http://127.0.0.1:8765/diagnostic/world-02-a2/blank.html';
 await Promise.all([a.goto(url),b.goto(url)]);
 for(const page of [a,b])await page.evaluate(async()=>{
  const [h,m,r,q]=await Promise.all([import('/src/household.js'),import('/src/independent-migration-stage.js'),import('/src/resident-activity-runtime.js'),import('/src/qsk-09-save-safety.js')]);
  window.mods={h,m,r,q};window.keys={v1:'lifesim.room01.v1',bound:'lifesim.room01.v1.population-v1',future:'lifesim.room01.v1.city-v2'};
  window.events=[];addEventListener('storage',e=>events.push(e.key));
  window.openNative=()=>m.openIndependentStorageSession(localStorage,keys.v1,keys.bound,{allowPortableBackup:true});
  window.lease=()=>new Promise((resolve,reject)=>{
   navigator.locks.request('lifesim:'+keys.bound,{mode:'exclusive',ifAvailable:true},lock=>{
    resolve(Boolean(lock));if(lock)return new Promise(done=>{window.releaseLease=done;});
   }).catch(reject);
  });
 });
 assert.equal(await a.evaluate(()=>isSecureContext&&typeof navigator.locks?.request==='function'),true);
 const raw=await a.evaluate(()=>{
  const {h}=mods;const root=h.newHousehold('2026-12-01');h.setHouseholdAutonomy(root,false);
  const bytes=JSON.stringify(h.loadHousehold(JSON.parse(JSON.stringify(root)),'2026-12-01'));
  localStorage.setItem(keys.v1,bytes);return bytes;
 });
 print('browser-fixture',{bytes:Buffer.byteLength(raw),sha256:hash(raw),browser:browser.version()});
 assert.equal(await a.evaluate(()=>lease()),true);
 assert.equal(await b.evaluate(()=>lease()),false);
 const bound=await a.evaluate(()=>{window.session=openNative();if(session.status!=='ready')throw Error(session.reason);const r=session.write();if(!r.ok)throw Error(r.reason);return localStorage.getItem(keys.bound);});
 // A background WebKit page can suspend requestAnimationFrame polling.
 // Activate the receiving document, use numeric polling and report actual
 // event delivery and persisted bytes separately; neither substitutes for the other.
 await b.bringToFront();
 const observed=await b.evaluate(()=>({visibility:document.visibilityState,events:[...window.events],boundPresent:localStorage.getItem(keys.bound)!==null}));
 print('webkit-event-before-wait',observed);
 assert.ok(observed.boundPresent,'bound bytes not visible in second tab');
 let eventDelivered=false;
 try{
  await b.waitForFunction(()=>window.events.includes(window.keys.bound),null,{polling:100,timeout:10000});
  eventDelivered=true;
 }catch(e){if(e.name!=='TimeoutError')throw e;}
 print('webkit-storage-event',{delivered:eventDelivered,observed:await b.evaluate(()=>({visibility:document.visibilityState,events:[...window.events]}))});
 assert.equal(await b.evaluate(()=>{window.session=openNative();return session.status;}),'ready');
 const changed=await a.evaluate(()=>{if(!mods.r.setIndependentHouseholdControls(session.root,{paused:!session.root.paused}))throw Error('control');const r=session.write();if(!r.ok)throw Error(r.reason);return localStorage.getItem(keys.bound);});
 assert.notEqual(changed,bound);
 assert.equal(await b.evaluate(()=>session.verify()),false);
 assert.equal(await b.evaluate(()=>session.write().ok),false);
 await a.evaluate(()=>{releaseLease();});
 await b.waitForFunction(async()=>!(await navigator.locks.query()).held.some(x=>x.name==='lifesim:'+keys.bound),null,{polling:100,timeout:10000});
 assert.equal(await b.evaluate(()=>lease()),true);
 assert.equal(await b.evaluate(()=>{window.session=openNative();return session.status;}),'ready');
 print('webkit-lease',{exclusive:true,storageEvent:eventDelivered,staleWriterRejected:true,reacquired:true});
 // Native old reader behavior: a distinct unknown future key is ignored.
 const compatibility=await b.evaluate(()=>{
  const current=localStorage.getItem(keys.bound),source=localStorage.getItem(keys.v1);
  const future=JSON.stringify({kind:'city-diagnostic',schema:2,source,checkpoint:'future-placeholder'});
  localStorage.setItem(keys.future,future);
  const separateKey=openNative().status;
  localStorage.setItem(keys.bound,future);
  const sameKey=openNative().status;
  const stale=session.verify(),write=session.write().ok;
  // Actual generic pre-bound v1 writer (does not cooperate with this lock).
  const legacy=mods.q.readV1Save(localStorage,keys.v1);
  legacy.value.minutes+=1;
  const bypass=mods.q.writeV1Save(localStorage,keys.v1,legacy.value).ok;
  const changedSource=localStorage.getItem(keys.v1)!==source;
  const futureUnchanged=localStorage.getItem(keys.bound)===future;
  localStorage.setItem(keys.v1,source);localStorage.setItem(keys.bound,current);localStorage.removeItem(keys.future);
  return {separateKey,sameKey,stale,write,bypass,changedSource,futureUnchanged};
 });
 assert.deepEqual(compatibility,{separateKey:'ready',sameKey:'locked',stale:false,write:false,bypass:true,changedSource:true,futureUnchanged:true});
 print('webkit-old-reader',compatibility);
 // Real localStorage quota, not an injected exception; prior key survives.
 const quota=await b.evaluate(()=>{
  const original=localStorage.getItem(keys.bound);let filled=0,actual=false,reason=null;
  try{
   for(let i=0;i<64;i++){localStorage.setItem('quota-fill-'+i,'x'.repeat(512*1024));filled++;}
  }catch(e){reason=e.name;}
  try{localStorage.setItem(keys.bound,original+'x'.repeat(2*1024*1024));}
  catch(e){actual=e.name==='QuotaExceededError';reason=e.name;}
  const preserved=localStorage.getItem(keys.bound)===original;
  if(!preserved)localStorage.setItem(keys.bound,original);
  for(let i=0;i<filled;i++)localStorage.removeItem('quota-fill-'+i);
  return {actual,preserved,filled,reason};
 });
 print('webkit-quota',quota);
 assert.ok(quota.actual&&quota.preserved,'quota not qualified');
 await b.evaluate(()=>{releaseLease();});
 await context.close();
 assert.ok(eventDelivered,'cross-tab storage event not observed; storage event gate remains unqualified');
 print('result',{scope:'native modules plus real WebKit primitives; not full production UI or physical iPhone',futureMigration:'OPEN',preMobWriterBypass:'CONFIRMED',cooperativeLease:'PASS'});
}finally{await browser.close();}
