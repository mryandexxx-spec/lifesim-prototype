/** Isolated real-browser WORLD-03 C2 qualification. Run against an HTTP
 * server serving this exact candidate with its pinned PlayCanvas vendor.
 * Never writes a user's profile; all storage is in a new browser context.
 * No physical iPhone claim. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {webkit,chromium} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {parseCityEnvelope} from '../src/city/persisted-state.js';
import {spatialPositionToCity} from '../src/city/spatial.js';
import {validateSpatialRuntime} from '../src/city/spatial-runtime.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
const engine=process.env.WORLD03_ENGINE??'webkit',base=process.env.WORLD03_URL??'http://127.0.0.1:8765/';
const type=engine==='webkit'?webkit:chromium,dir='artifacts/world03-c2-'+engine;
mkdirSync(dir,{recursive:true});
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const tree=execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();
assert.equal(head,process.env.WORLD03_SHA??head);
const report={engine,head,tree,physicalDevice:false,checks:[],errors:[]};
const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));
setHouseholdAutonomy(seed,false);
const raw=JSON.stringify(seed),top=createNeighborhoodTopology(),bound=SAVE_KEY+'.population-v1';
assert.equal(top.ok,true);
// Start from the exact selected city1 checkpoint, not a synthetic city2 save.
const fixture=new Map([[SAVE_KEY,raw]]);
const storage={getItem:k=>fixture.get(k)??null,setItem:(k,v)=>fixture.set(k,v)};
const initial=openIndependentStorageSession(storage,SAVE_KEY,bound);
assert.equal(initial.status,'ready',initial.reason);assert.equal(initial.write().ok,true);
const checkpoint=storage.getItem(bound);
assert.equal(JSON.parse(checkpoint).schema,1);
const browser=await type.launch({headless:true,...(engine==='chromium'?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}: {})});
const url=new URL(base);url.searchParams.set('furniture','qa');url.searchParams.set('world03','qa');url.searchParams.set('garden-start-paused','1');
const home=top.mapping.lotId,ids=['alex','mira'];
const digest=value=>createHash('sha256').update(value).digest('hex');
const locate=(state,id='alex')=>state.residents.find(r=>r.id===id);
const sceneKey=place=>place.kind==='street'?'street':place.lotId===home?'home':'lot:'+place.lotId;
const parse=pair=>{
 assert.equal(pair[0],raw,'retained native source bytes');
 const parsed=parseCityEnvelope(pair[1],top.catalog,top.mapping,undefined,top.spatial);
 assert.equal(parsed.ok,true,parsed.reason);return parsed.root;
};
let context=null;
async function freshContext(){
 const c=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await c.addInitScript(({key,bound,raw,checkpoint,tour})=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  if(!sessionStorage.getItem('world03-seeded')){localStorage.setItem(key,raw);localStorage.setItem(bound,checkpoint);sessionStorage.setItem('world03-seeded','1');}
  window.__world03AtBoot=[localStorage.getItem(key),localStorage.getItem(bound)];
  localStorage.setItem(tour,'done');window.__world03TrustedTaps=0;
  document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__world03TrustedTaps++;},true);
 },{key:SAVE_KEY,bound,raw,checkpoint,tour:UI_TOUR_STORAGE_KEY});
 const page=await c.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('crash',()=>report.errors.push('renderer crash'));
 return {context:c,page};
}
function bridge(page){
 const ready=()=>page.waitForFunction(()=>window.__LifeSimWorld03QA?.observe().ready===true&&document.getElementById('loading')?.hidden===true,null,{timeout:120000});
 const observe=()=>page.evaluate(()=>window.__LifeSimWorld03QA.observe());
 const tap=async selector=>{const before=await page.evaluate(()=>window.__world03TrustedTaps);await page.locator(selector).tap();assert.ok(await page.evaluate(n=>window.__world03TrustedTaps>n,before),'trusted touch '+selector);};
 const pair=()=>page.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key:SAVE_KEY,bound});
 const stored=async()=>parse(await pair());
 const openMap=async()=>{await tap('#view-toggle');await tap('#menu-world03-map');await page.locator('#world03-map[open]').waitFor();};
 const pause=async()=>{if(!(await observe()).manualPause)await tap('#pause-btn');};
 const resume=async()=>{if((await observe()).manualPause)await tap('#pause-btn');};
 const select=lot=>tap('#world03-map [data-lot-id="'+lot+'"]');
 return {ready,observe,tap,pair,stored,openMap,pause,resume,select};
}
async function groupScenario(page){
 const {ready,observe,tap,pair,stored,openMap,pause,resume,select}=bridge(page);
 const member=id=>'#world03-map [data-resident-id="'+id+'"]';
 const groups=root=>Object.values(root.travelGroups.byId);
 const queued=root=>ids.map(id=>root.actionQueues.byResident[id].filter(q=>q.type==='travel'));
 const actors=root=>ids.map(id=>root.people[id].actor);
 const nativePositions=root=>actors(root).map(a=>({place:a.place,position:a.position}));
 const expectNoTravel=root=>{assert.equal(groups(root).length,0);assert.deepEqual(queued(root),[[],[]]);assert.ok(actors(root).every(a=>a.action?.id!=='travel'));};
 function oneGroup(root,lot){
  const found=groups(root);assert.equal(found.length,1,'one durable group, not two independent commands');
  const g=found[0];assert.equal(g.toPortalId,lot+'-in');
  assert.deepEqual(g.participants.map(p=>p.residentId).sort(),[...ids].sort());
  assert.equal(new Set(g.participants.map(p=>p.seq)).size,2);
  assert.notDeepEqual(g.participants[0].arrivalPoint,g.participants[1].arrivalPoint);
  return g;
 }
 function expectQueued(root,lot){
  const g=oneGroup(root,lot);
  for(const id of ids){const rows=root.actionQueues.byResident[id];assert.equal(rows.length,1);
   const p=g.participants.find(x=>x.residentId===id);assert.deepEqual(rows[0],{type:'travel',travelId:g.id,seq:p.seq});}
  return g;
 }
 async function chooseGroup(lot,{zero=false}={}){
  await openMap();await select(lot);
  assert.equal(await page.locator(member('alex')).getAttribute('aria-pressed'),'true');
  if(zero){await tap(member('alex'));assert.equal(await page.locator('#world03-go').isDisabled(),true);await tap(member('alex'));}
  assert.equal(await page.locator(member('mira')).getAttribute('aria-pressed'),'false');
  await tap(member('mira'));
  assert.equal(await page.locator(member('mira')).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#world03-go').isEnabled(),true);
  assert.match(await page.locator('#world03-map-status').innerText(),/2 чел/);
 }
 // Intercept the physical storage boundary, never the game or its commands.
 // Only fail a candidate that adds a group or changes an actual live lot
 // frame into a street frame. Ordinary same-frame autosaves are untouched.
 async function armFault(kind,stage){
  await page.evaluate(({key,bound,kind,stage})=>{
   if(window.__world03Fault)throw Error('fault already armed');
   const set=Storage.prototype.setItem,get=Storage.prototype.getItem;
   const f={kind,stage,attempts:0,boundWrites:0,sourceWrites:0,first:null};
   Storage.prototype.setItem=function(k,v){
    if(this!==localStorage)return set.call(this,k,v);
    if(k===key)f.sourceWrites++;
    if(k!==bound)return set.call(this,k,v);
    f.boundWrites++;
    const live=window.__LifeSimWorld03QA.observe(),prior=get.call(this,bound);
    const candidate=JSON.parse(String(v)),previous=JSON.parse(prior);
    let id=null,match=false;
    if(candidate.kind==='lifesim-city-save'&&candidate.schema===2){
     if(stage==='enqueue'){
      match=Object.keys(candidate.state.systems.travelGroups.byId).length>Object.keys(previous.state.systems.travelGroups.byId).length;
     }else{
      const changed=live.residents.find(a=>a.place.kind==='lot'&&candidate.state.people[a.id]?.actor.place.kind==='street');
      id=changed?.id??null;match=!!id;
     }
    }
    if(!match)return set.call(this,k,v);
    f.attempts++;
    if(kind==='after-throw')set.call(this,k,v);
    if(!f.first)f.first={id,live,before:[get.call(this,key),prior],candidate:[get.call(this,key),String(v)],after:[get.call(this,key),get.call(this,bound)]};
    if(kind==='quota')throw new DOMException('WORLD03 synthetic quota','QuotaExceededError');
    throw Error('WORLD03 synthetic failure after physical write');
   };
   window.__world03Fault=f;
   window.__world03EndFault=()=>{Storage.prototype.setItem=set;delete window.__world03EndFault;delete window.__world03Fault;return f;};
  },{key:SAVE_KEY,bound,kind,stage});
 }
 const fault=()=>page.evaluate(()=>window.__world03Fault);
 const endFault=()=>page.evaluate(()=>window.__world03EndFault());
 function qualifyFault(f,lot,stage,kind){
  assert.ok(f.attempts>=1&&f.first,'actual injected storage attempt');
  assert.equal(f.sourceWrites,0);
  const x=f.first;assert.equal(x.before[0],raw);assert.equal(x.candidate[0],raw);assert.equal(x.after[0],raw);
  assert.notEqual(x.before[1],x.candidate[1]);
  assert.equal(x.after[1],kind==='quota'?x.before[1]:x.candidate[1]);
  const next=parse(x.candidate);
  if(stage==='enqueue'){expectQueued(next,lot);expectNoTravel(parse(x.before));}
  else{
   const a=locate(x.live,x.id),b=next.people[x.id].actor;
   assert.equal(a.place.kind,'lot');assert.equal(b.place.kind,'street');
   assert.equal(a.action,'travel');assert.equal(a.event,'Ожидает подтверждения перехода');
   assert.equal(x.live.scene.staged,sceneKey(x.id===x.live.selected?b.place:locate(x.live,x.live.selected).place),'real scene is staged before the physical write');
   const oldPoint=spatialPositionToCity(top.spatial,a.place,a.position),newPoint=spatialPositionToCity(top.spatial,b.place,b.position);
   assert.ok(oldPoint.ok&&newPoint.ok);
   assert.ok(Math.hypot(oldPoint.point.x-newPoint.point.x,oldPoint.point.z-newPoint.point.z)<1e-5,'zero-distance frame handoff');
   oneGroup(next,lot);
  }
  report.group.faults.push({kind,stage,residentId:x.id,attempts:f.attempts,sourceWrites:f.sourceWrites,
   beforeSha:digest(x.before[1]),candidateSha:digest(x.candidate[1]),afterSha:digest(x.after[1]),staged:x.live.scene.staged,activeScene:x.live.scene.key});
  return x;
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await ready();await pause();
 const original=await stored();expectNoTravel(original);
 assert.ok(actors(original).every(a=>a.place.lotId===home&&a.action===null));
 report.group={faults:[],checks:[]};
 await chooseGroup('sun-court',{zero:true});
 const preview=await stored();expectNoTravel(preview);assert.deepEqual(nativePositions(preview),nativePositions(original));
 assert.equal(preview.minutes,original.minutes,'map selection consumes no time');
 await armFault('quota','enqueue');await tap('#world03-go');
 assert.equal(await page.locator('#world03-map[open]').count(),1,'failed write keeps map open');
 assert.match(await page.locator('#world03-map-status').innerText(),/Не удалось подтвердить запись/);
 const rejected=await endFault();qualifyFault(rejected,'sun-court','enqueue','quota');
 expectNoTravel(await stored());assert.equal((await observe()).locked,false);
 await tap('#world03-go');const enqueued=await stored(),pending=expectQueued(enqueued,'sun-court');
 assert.deepEqual(nativePositions(enqueued),nativePositions(original));
 await tap('#view-toggle');await tap('#menu-world03-stop');
 const canceled=await stored();expectNoTravel(canceled);assert.deepEqual(nativePositions(canceled),nativePositions(original));
 report.group.checks.push('zero-member refusal, read-only preview, rejected group write, atomic two-owner FIFO admission and queued cancellation');
 await chooseGroup('sun-court');await tap('#world03-go');
 const itinerary=expectQueued(await stored(),'sun-court');assert.ok(itinerary.id>pending.id,'canceled group identity not reused');
 await armFault('quota','handoff');
 if(await page.locator('#speed-btn').innerText()==='1×')await tap('#speed-btn');
 await resume();
 await page.waitForFunction(()=>window.__world03Fault?.attempts>0&&window.__LifeSimWorld03QA.observe().scene.staged===null,null,{timeout:120000});
 await pause();
 const denied=await endFault(),denial=qualifyFault(denied,'sun-court','handoff','quota');
 const held=await observe();assert.equal(held.scene.key,'home');assert.equal(held.scene.staged,null);assert.equal(held.locked,false);assert.equal(held.visualFault,false);
 assert.deepEqual(locate(held,denial.id).place,locate(denial.live,denial.id).place);
 await resume();
 await page.waitForFunction(()=>window.__LifeSimWorld03QA.observe().residents.every(a=>a.place.lotId==='sun-court'&&a.action===null),null,{timeout:180000});
 await pause();
 const arrived=await stored(),arrivalScene=await observe();expectNoTravel(arrived);
 assert.ok(validateSpatialRuntime(arrived,{physical:true}),'strict group clearance and frame ownership');
 for(const p of itinerary.participants){const a=arrived.people[p.residentId].actor;assert.equal(a.place.lotId,'sun-court');assert.deepEqual(a.position,p.arrivalPoint);}
 assert.equal(arrivalScene.scene.key,'lot:sun-court');assert.equal(arrivalScene.scene.interiors,0);assert.equal(arrivalScene.scene.staged,null);
 assert.equal(arrivalScene.locked,false);assert.equal(arrivalScene.visualFault,false);
 await page.locator('#game-canvas').screenshot({path:dir+'/group-courtyard.png'});
 report.group.checks.push('two residents physically reached distinct courtyard slots after rejected handoff and confirmed retry');
 report.group.arrival=nativePositions(arrived);
 await chooseGroup('birch-court');await tap('#world03-go');const returning=expectQueued(await stored(),'birch-court');
 await armFault('after-throw','handoff');await resume();
 await page.waitForFunction(()=>window.__world03Fault?.attempts>0&&window.__LifeSimWorld03QA.observe().locked===true,null,{timeout:120000});
 const uncertain=await fault(),witness=qualifyFault(uncertain,'birch-court','handoff','after-throw');
 const stopped=await observe();assert.equal(stopped.scene.key,witness.live.scene.key);assert.equal(stopped.scene.staged,null);assert.equal(stopped.manualPause,true);
 assert.deepEqual(locate(stopped,witness.id).place,locate(witness.live,witness.id).place);
 assert.deepEqual(locate(stopped,witness.id).position,locate(witness.live,witness.id).position);
 assert.deepEqual(await pair(),witness.candidate);
 await page.locator('.city-recovery-dialog:modal #city-recovery-uncertainty').waitFor({state:'visible'});
 await page.screenshot({path:dir+'/group-uncertain.png'});
 await tap('#city-recovery-close');await page.locator('.city-recovery-dialog').waitFor({state:'detached'});
 // Include the eight-second autosave interval. A locked document must
 // neither move nor replay its uncertain physical writer.
 await page.waitForTimeout(8500);
 const frozen=await observe();assert.equal(frozen.minutes,stopped.minutes);assert.deepEqual(frozen.residents,stopped.residents);
 const finalFault=await endFault();assert.equal(finalFault.boundWrites,uncertain.boundWrites);assert.equal(finalFault.attempts,1);assert.equal(finalFault.sourceWrites,0);
 assert.deepEqual(await pair(),witness.candidate);
 await page.reload({waitUntil:'domcontentloaded'});await ready();
 assert.deepEqual(await page.evaluate(()=>window.__world03AtBoot),witness.candidate,'actual reload reads the exact durable uncertain outcome');
 await pause();
 await page.waitForFunction(home=>{
  const s=window.__LifeSimWorld03QA.observe(),p=s.residents.find(a=>a.id===s.selected).place;
  return s.scene.key===(p.kind==='street'?'street':p.lotId===home?'home':'lot:'+p.lotId)&&!s.scene.staged;
 },home);
 const recovered=await stored(),recoveredUI=await observe();assert.equal(recoveredUI.locked,false);assert.equal(recoveredUI.visualFault,false);
 assert.equal(oneGroup(recovered,'birch-court').id,returning.id);
 assert.equal(recovered.people[witness.id].actor.place.kind,'street');
 const beforeStop=nativePositions(recovered);
 await tap('#view-toggle');await tap('#menu-world03-stop');const final=await stored();
 expectNoTravel(final);assert.deepEqual(nativePositions(final),beforeStop);
 assert.ok(validateSpatialRuntime(final,{physical:true}));
 await page.reload({waitUntil:'domcontentloaded'});await ready();await pause();
 const last=await stored();expectNoTravel(last);assert.deepEqual(nativePositions(last),beforeStop);
 assert.equal((await observe()).locked,false);assert.equal((await observe()).visualFault,false);
 report.group.checks.push('durable post-write uncertainty fenced live root and staged scene, blocked autosave, exact reload restored native group, active cancellation persisted both places');
 report.group.cancelled=nativePositions(last);
 report.group.ok=true;
}
try{
 const first=await freshContext();context=first.context;const page=first.page;
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 const {ready,observe,tap,stored,openMap,pause,resume,select}=bridge(page);
 await ready();await stored();assert.equal((await observe()).scene.key,'home');report.checks.push('actual QA city2 boot and strict durable source');
 await resume();await openMap();const paused=await observe();
 assert.equal(paused.mapPause,true);assert.equal(paused.manualPause,false);
 await page.waitForTimeout(1200);assert.equal((await observe()).minutes,paused.minutes);
 await tap('.world03-map-close');
 assert.equal((await observe()).mapPause,false);
 await page.waitForFunction(m=>window.__LifeSimWorld03QA.observe().minutes>m,paused.minutes);
 await pause();await openMap();await tap('.world03-map-close');assert.equal((await observe()).manualPause,true);
 report.checks.push('modal pause separate from native manual pause');
 await openMap();await select('sage-cottage');assert.equal(await page.locator('#world03-go').isEnabled(),true);
 await page.locator('#world03-map').screenshot({path:dir+'/map.png'});
 await tap('#world03-go');assert.equal((await observe()).manualPause,true);await stored();
 await tap('#speed-btn');await resume();
 await page.waitForFunction(()=>window.__LifeSimWorld03QA.observe().residents.some(r=>r.id==='alex'&&r.place.kind==='street'),null,{timeout:90000});
 const street=await observe();assert.equal(street.scene.key,'street');assert.equal(locate(street,'mira').place.lotId,top.mapping.lotId);
 await page.locator('#game-canvas').screenshot({path:dir+'/street.png'});
 await pause();const streetRoot=await stored();assert.equal(streetRoot.people.alex.actor.place.kind,'street');
 await page.reload({waitUntil:'domcontentloaded'});await ready();
 assert.equal(locate(await observe()).place.kind,'street');assert.equal((await observe()).scene.key,'street');
 report.checks.push('physical street handoff, home resident stays home, actual reload');
 await resume();
 await page.waitForFunction(()=>window.__LifeSimWorld03QA.observe().residents.some(r=>r.id==='alex'&&r.place.lotId==='sage-cottage'&&r.action===null),null,{timeout:120000});
 await pause();const arrived=await observe();assert.equal(arrived.scene.key,'lot:sage-cottage');assert.equal(arrived.scene.interiors,1);assert.equal(arrived.visualFault,false);
 await page.locator('#game-canvas').screenshot({path:dir+'/interior.png'});
 await openMap();await select(top.mapping.lotId);assert.equal(await page.locator('#world03-go').isEnabled(),true);await tap('#world03-go');await resume();
 await page.waitForFunction(home=>window.__LifeSimWorld03QA.observe().residents.some(r=>r.id==='alex'&&r.place.lotId===home&&r.action===null),top.mapping.lotId,{timeout:150000});
 await pause();const returned=await observe();assert.equal(returned.scene.key,'home');assert.equal(returned.scene.interiors,0);assert.equal(returned.locked,false);assert.equal(returned.visualFault,false);
 await stored();assert.deepEqual(report.errors,[]);report.checks.push('empty interior visit and physical return; released preview; no browser exceptions');
 await context.close();context=null;
 const second=await freshContext();context=second.context;
 await groupScenario(second.page);assert.deepEqual(report.errors,[]);
 report.checks.push('actual two-resident map, group cancellation, quota and uncertain handoff recovery');
 report.ok=true;
}catch(error){report.failure=String(error?.stack??error);const page=context?.pages().at(-1);if(page){try{report.last=await page.evaluate(()=>window.__LifeSimWorld03QA?.observe()??{loading:document.getElementById('loading')?.textContent});await page.screenshot({path:dir+'/failure.png',timeout:5000});}catch{}}throw error;
}finally{writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await context?.close();await browser.close();}
