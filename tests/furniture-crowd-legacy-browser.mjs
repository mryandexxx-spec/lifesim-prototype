/** Exact unmodified R2 ingress: observe real current startup authority and
 * native retry/escape. A City counterpart alone cannot qualify this path. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {webkit} from 'playwright';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {R2_SOURCE_SHA256} from './furniture-crowd-fixture.mjs';
import {furnitureSnapshotActor} from './furniture-snapshot-actor.mjs';
import {findPath} from '../src/navigation.js';
import {residentCollisionFree} from '../src/resident-activity-runtime.js';
const source=readFileSync(new URL('./fixtures/furniture-crowd-r2.json',import.meta.url),'utf8');assert.equal(createHash('sha256').update(source).digest('hex'),R2_SOURCE_SHA256);
const original=JSON.parse(source),key=SAVE_KEY,bound=key+'.population-v1',out='artifacts/furniture-owner';mkdirSync(out,{recursive:true});
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),tree=execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();assert.equal(head,process.env.FURNITURE_OWNER_SHA??head);
const report={head,tree,sourceSHA256:R2_SOURCE_SHA256,engine:'webkit',physicalIPhone:false,scope:'exact historical ingress authority, retry and native escape; no zero-stall or navigation repair claim',errors:[],frames:[]};
const browser=await webkit.launch(),context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',recordVideo:{dir:out,size:{width:390,height:844}}});
await context.addInitScript(({key,bound,source,tour})=>{
 if(location.protocol!=='http:'||window.top!==window)return;
 if(!sessionStorage.getItem('legacy-crowd-seeded')){localStorage.setItem(key,source);sessionStorage.setItem('legacy-crowd-seeded','1');}
 localStorage.setItem(tour,'done');window.__legacyCrowdTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__legacyCrowdTouches++;},true);
 const set=Storage.prototype.setItem;window.__legacyCrowdWrites=[];Storage.prototype.setItem=function(k,v){if(this===localStorage&&(k===key||k===bound))__legacyCrowdWrites.push({key:k,value:v});return set.call(this,k,v);};
},{key,bound,source,tour:UI_TOUR_STORAGE_KEY});
const p=await context.newPage();p.on('pageerror',e=>report.errors.push(e.message));
const root=()=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
const actor=r=>furnitureSnapshotActor(r,'mira');
const tap=async selector=>{const before=await p.evaluate(()=>__legacyCrowdTouches);await p.locator(selector).tap();assert.ok(await p.evaluate(n=>__legacyCrowdTouches>n,before));};
try{
 // Normal authority policy, plus only the existing read-only observer and
 // explicit preboot pause. No injected bound checkpoint or source repair.
 await p.goto((process.env.BASE_URL||'http://127.0.0.1:8765/')+'?world-read=qa&furniture=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>window.__LifeSimWorldReadQA?.status().ready&&document.getElementById('loading')?.hidden===true||document.getElementById('city-recovery-export')?.offsetWidth>0,null,{timeout:110000});
 if(await p.locator('#city-recovery-export').isVisible()){
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),source);assert.equal(await p.evaluate(()=>__legacyCrowdWrites.length),0);assert.equal(await p.evaluate(k=>localStorage.getItem(k),bound),null);
  report.disposition='PROTECTED_STARTUP_REFUSAL';report.status='PASS';await p.screenshot({path:out+'/legacy-crowd-recovery.png'});
 }else{
  const before=await root();report.actualFormat=before.kind??'v1';assert.equal(before.paused,true);assert.deepEqual(before.world,original.world);assert.deepEqual(before.actionQueues,original.actionQueues);
  for(const id of ['alex','mira','resident_3','resident_4'])assert.deepEqual(furnitureSnapshotActor(before,id).position,furnitureSnapshotActor(original,id).position,'exact frozen physical start');
  await tap('#pause-btn');let using=false,retried=false,stopped=false;
  for(let i=0;i<520;i++){
   const r=await root(),social=r.socialAction??r.additionalSocial,notices=(r.notificationHistory?.entries||[]).filter(n=>n.message.includes('Встреча зависла'));
   report.frames.push({minutes:r.minutes,seq:r.actionQueues.nextSeq,phase:social?.phase??null,positions:Object.fromEntries(['alex','mira','resident_4'].map(id=>[id,furnitureSnapshotActor(r,id).position])),notices:notices.map(n=>({at:n.at,message:n.message})),queues:r.actionQueues});
   using ||= social?.phase==='using';retried ||= notices.length>0&&r.actionQueues.nextSeq>before.actionQueues.nextSeq;
   if(using||retried&&social?.phase==='walking'&&r.minutes-before.minutes>=75){stopped=true;break;}await p.waitForTimeout(70);
  }
  assert.ok(stopped,'must reach using or positively observe bounded native rescue/retry');await tap('#pause-btn');const readyToStop=await root();assert.ok(readyToStop.minutes-before.minutes<=105);assert.ok(using||retried);report.using=using;report.nativeRetry=retried;
  assert.deepEqual(furnitureSnapshotActor(readyToStop,'resident_4').position,furnitureSnapshotActor(before,'resident_4').position,'stationary blocker cannot be moved by harness');
  await tap('#plan-peek');await tap('#queue-mira');p.once('dialog',d=>{assert.equal(d.type(),'confirm');return d.accept();});await tap('#queue-active button[aria-label^="Прервать текущее действие"]');
  const cancelled=await root();assert.equal(cancelled.socialAction,null);assert.equal(cancelled.additionalSocial,null);assert.equal(cancelled.minutes,readyToStop.minutes);assert.deepEqual(cancelled.actionQueues,readyToStop.actionQueues);assert.equal(cancelled.shop.credits,readyToStop.shop.credits);assert.deepEqual(cancelled.financialHistory,readyToStop.financialHistory);assert.deepEqual(actor(cancelled).needs,actor(readyToStop).needs);
  assert.deepEqual(furnitureSnapshotActor(cancelled,'alex').needs,furnitureSnapshotActor(readyToStop,'alex').needs);assert.deepEqual(cancelled.socialGraph,readyToStop.socialGraph,'interruption cannot mint leisure acceptance or completion receipt');
  // Follow with a real ground command to demonstrate that explicit escape
  // released the owner, not merely a visual panel. Camera change is QA-only.
  await tap('#queue-close');await tap('#pick-mira');await p.evaluate(()=>__LifeSimFocusObjectQA('home-toilet-1',0));
  // Selecting Mira is a real native command with its own selection notice.
  // Freeze AFTER that command, before any floor preview, and compare the
  // complete root; neither selectedSim nor notificationHistory is stripped.
  const previewBaseline=await root();assert.equal(previewBaseline.selectedSim,'mira');
  report.cancelled=cancelled;report.floorPreviewBefore=previewBaseline;
  // A floor projection can be occluded by an installed shower or the HUD.
  // Preview only real reachable floor points; then touch the actual canvas
  // and require the native ground offer before issuing the one command.
  const candidates=[];
  for(const z of [1.2,1.7,2.2,2.7])for(const x of [-2.8,-2.3,-1.8,-1.3,-.8,0]){
   const at={x,z};if(Math.hypot(x-actor(cancelled).position.x,z-actor(cancelled).position.z)>.65&&
    residentCollisionFree(cancelled,'mira',at)&&findPath(actor(cancelled).position,at,cancelled.world))candidates.push(at);
  }
  const points=await p.evaluate(async candidates=>{const {Application,Vec3}=await import('playcanvas'),app=Application.getApplication(),cam=app.root.findComponent('camera'),canvas=app.graphicsDevice.canvas,rect=canvas.getBoundingClientRect();return candidates.map(at=>{const q=cam.worldToScreen(new Vec3(at.x,-.53,at.z));return {x:rect.left+q.x,y:rect.top+q.y,at};}).filter(q=>document.elementFromPoint(q.x,q.y)===canvas);},candidates);
  let offered=false;report.groundAttempts=[];
  for(const point of points){
   const touches=await p.evaluate(()=>__legacyCrowdTouches);await p.touchscreen.tap(point.x,point.y);
   assert.ok(await p.evaluate(n=>__legacyCrowdTouches>n,touches));
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
   offered=await p.locator('#ground-walk-action').isVisible()&&await p.locator('#ground-walk-action').isEnabled()&&/Идти сюда/.test(await p.locator('#ground-walk-action-label').innerText());
   report.groundAttempts.push({point,offered});if(offered)break;
   if(await p.locator('#close-action').isVisible())await tap('#close-action');
   if(await p.locator('#ground-walk-close').isVisible())await tap('#ground-walk-close');
  }
  assert.ok(offered,'reachable visible floor must expose the actual native move offer');
  report.floorPreviewAfter=await root();assert.deepEqual(report.floorPreviewAfter,previewBaseline,'floor preview cannot mutate the native root');await tap('#ground-walk-action');
  const queued=await root();assert.ok(queued.actionQueues.byResident.mira.some(c=>c.type==='move'));await tap('#pause-btn');let moved=false;
  for(let i=0;i<240;i++){const r=await root(),a=actor(r);if(!a.action&&r.actionQueues.byResident.mira.length===0&&Math.hypot(a.position.x-actor(cancelled).position.x,a.position.z-actor(cancelled).position.z)>.5){moved=true;break;}await p.waitForTimeout(70);}
  assert.ok(moved,'subsequent trusted native move completes after shared stop');await tap('#pause-btn');report.disposition=using?'EXACT_INGRESS_USING_AND_ESCAPE':'LEGACY_RETRY_AND_ESCAPE';report.manualContinuation=true;report.status='PASS';await p.screenshot({path:out+'/legacy-crowd-escape.png'});
 }
 assert.deepEqual(report.errors,[]);console.log('FURNITURE_CROWD_EXACT_INGRESS_PASS',JSON.stringify({head,actualFormat:report.actualFormat??null,disposition:report.disposition,using:report.using??false,nativeRetry:report.nativeRetry??false,manualContinuation:report.manualContinuation??false}));
}catch(e){report.status='FAIL';report.failure=String(e.stack||e);report.live=await root().catch(()=>null);await p.screenshot({path:out+'/legacy-crowd-failure.png'}).catch(()=>{});throw e;}
finally{await context.close();await browser.close();writeFileSync(out+'/legacy-crowd-report.json',JSON.stringify(report,null,2));}
