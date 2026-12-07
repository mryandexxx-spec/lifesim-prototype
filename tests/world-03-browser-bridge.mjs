/** Isolated real-browser WORLD-03 C2 qualification. Run against an HTTP
 * server serving this exact candidate with its pinned PlayCanvas vendor.
 * Never writes a user's profile; all storage is in a new browser context.
 * No physical iPhone claim. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {webkit,chromium} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy,enableArtMarketPilot} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {parseCityEnvelope,readCitySourceFence,upgradeCityEnvelopeForTravel} from '../src/city/persisted-state.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {previewOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {spatialPositionToCity} from '../src/city/spatial.js';
import {validateSpatialRuntime} from '../src/city/spatial-runtime.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {fourResidentFixture} from './world-03-four-fixture.mjs';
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
const url=new URL(base);url.searchParams.set('furniture','qa');url.searchParams.set('world03','qa');url.searchParams.set('garden-start-paused','1');url.searchParams.set('world-read','qa');
const home=top.mapping.lotId,ids=['alex','mira'];
const digest=value=>createHash('sha256').update(value).digest('hex');
const locate=(state,id='alex')=>state.residents.find(r=>r.id===id);
const sceneKey=place=>place.kind==='street'?'street':place.lotId===home?'home':'lot:'+place.lotId;
const parse=(pair,expectedRaw=raw)=>{
 assert.equal(pair[0],expectedRaw,'retained native source bytes');
 const parsed=parseCityEnvelope(pair[1],top.catalog,top.mapping,undefined,top.spatial);
 assert.equal(parsed.ok,true,parsed.reason);
 const fence=readCitySourceFence(parsed.envelope);assert.equal(fence.ok,true,fence.reason);assert.equal(fence.source,pair[0]);
 return parsed.root;
};
let context=null;
async function freshContext(input={raw,checkpoint}){
 const c=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await c.addInitScript(({key,bound,raw,checkpoint,tour,captureBootWrites})=>{
  if(location.protocol!=='http:'||window.top!==window)return;
  if(!sessionStorage.getItem('world03-seeded')){
   if(raw!==null)localStorage.setItem(key,raw);
   if(checkpoint!==null)localStorage.setItem(bound,checkpoint);
   sessionStorage.setItem('world03-seeded','1');
  }
  if(captureBootWrites){
   const set=Storage.prototype.setItem,get=Storage.prototype.getItem;
   Storage.prototype.setItem=function(k,v){
    const result=set.call(this,k,v);
    if(this===localStorage&&(k===key||k===bound)){
     const counter=k===key?'world03-source-writes':'world03-bound-writes';
     set.call(sessionStorage,counter,String(Number(get.call(sessionStorage,counter)||0)+1));
     if(k===bound){
      // Observe the first physical import write before the next document
      // can run its existing startup domains. The real writer stays untouched.
      if(get.call(sessionStorage,'world03-import-armed')==='1'&&!get.call(sessionStorage,'world03-import-committed')){
       set.call(sessionStorage,'world03-import-committed',String(v));
       set.call(sessionStorage,'world03-import-readback',get.call(this,k));
      }
      let row;try{row=JSON.parse(String(v))}catch{}
      if(row?.kind==='lifesim-city-save'&&row.schema===1&&!get.call(sessionStorage,'world03-first-city2'))set.call(sessionStorage,'world03-last-city1',String(v));
      if(row?.kind==='lifesim-city-save'&&row.schema===2&&!get.call(sessionStorage,'world03-first-city2'))set.call(sessionStorage,'world03-first-city2',String(v));
     }
    }
    return result;
   };
  }
  window.__world03AtBoot=[localStorage.getItem(key),localStorage.getItem(bound)];
  localStorage.setItem(tour,'done');window.__world03TrustedTaps=0;
  document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__world03TrustedTaps++;},true);
 },{key:SAVE_KEY,bound,raw:input.raw,checkpoint:input.checkpoint,tour:UI_TOUR_STORAGE_KEY,captureBootWrites:!!input.captureBootWrites});
 const page=await c.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('crash',()=>report.errors.push('renderer crash'));
 return {context:c,page};
}
function bridge(page,expectedRaw=raw){
 const ready=()=>page.waitForFunction(()=>window.__LifeSimWorld03QA?.observe().ready===true&&document.getElementById('loading')?.hidden===true,null,{timeout:120000});
 const observe=()=>page.evaluate(()=>window.__LifeSimWorld03QA.observe());
 const tap=async selector=>{const before=await page.evaluate(()=>window.__world03TrustedTaps);await page.locator(selector).tap();assert.ok(await page.evaluate(n=>window.__world03TrustedTaps>n,before),'trusted touch '+selector);};
 const pair=()=>page.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key:SAVE_KEY,bound});
 const stored=async()=>parse(await pair(),expectedRaw);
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
function makeFourBrowserFixture(){
 const seed=fourResidentFixture(),source=JSON.stringify(seed.root),data=new Map([[SAVE_KEY,source]]);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const native=openIndependentStorageSession(storage,SAVE_KEY,bound);
 assert.equal(native.status,'ready',native.reason);assert.equal(native.write().ok,true);
 const checkpoint=data.get(bound);assert.equal(JSON.parse(checkpoint).schema,1);
 return {raw:source,checkpoint,ids:seed.ids,extras:seed.extras};
}
async function fourSceneScenario(page,input){
 const {ready,observe,tap,pair,stored,openMap,pause,resume,select}=bridge(page,input.raw);
 const ids=input.ids,extras=input.extras,left=ids.slice(0,2),right=ids.slice(2);
 const actor=(root,id)=>root.people[id].actor;
 const groups=root=>Object.values(root.travelGroups.byId);
 const member=id=>'#world03-map [data-resident-id="'+id+'"]';
 const position=(root,id)=>({place:actor(root,id).place,position:actor(root,id).position});
 report.four={checks:[],faults:[]};
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await ready();await pause();
 const initial=await stored();assert.deepEqual(Object.keys(initial.people).sort(),[...ids].sort());
 assert.ok(ids.every(id=>actor(initial,id).place.lotId===home&&!actor(initial,id).action));
 const rigs=async()=>page.evaluate(()=>({rows:window.__A5World.stats().map(({id,status,bones,visible,fallback,mode,position})=>({id,status,bones,visible,fallback,mode,position})),distinct:window.__A5World.distinctBones()}));
 const readyRigs=()=>page.waitForFunction(n=>window.__A5World?.stats().length===n&&window.__A5World.stats().every(r=>r.status==='ready'&&r.bones===104&&r.visible&&!r.fallback)&&window.__A5World.distinctBones()===104*n,extras.length,{timeout:120000});
 await readyRigs();
 async function command(lot,members){
  await openMap();await select(lot);
  for(const id of ids){const pressed=await page.locator(member(id)).getAttribute('aria-pressed');if((pressed==='true')!==members.includes(id))await tap(member(id));}
  assert.equal(await page.locator('#world03-go').isEnabled(),true);
  assert.match(await page.locator('#world03-map-status').innerText(),new RegExp(members.length+' чел'));
  const before=await stored(),previous=new Set(groups(before).map(g=>g.id));
  await tap('#world03-go');const queued=await stored(),added=groups(queued).filter(g=>!previous.has(g.id));
  assert.equal(added.length,1);const g=added[0];
  assert.equal(g.toPortalId,lot+'-in');assert.deepEqual(g.participants.map(p=>p.residentId).sort(),[...members].sort());
  assert.equal(new Set(g.participants.map(p=>p.seq)).size,members.length);
  for(const p of g.participants)assert.ok(queued.actionQueues.byResident[p.residentId].some(q=>q.type==='travel'&&q.travelId===g.id&&q.seq===p.seq));
  for(const id of ids)assert.deepEqual(position(queued,id),position(before,id),'enqueue never relocates');
  return g;
 }
 const arrival=async(assignments,timeout=180000)=>page.waitForFunction(targets=>window.__LifeSimWorld03QA.observe().residents.every(a=>a.place.lotId===targets[a.id]&&a.action===null),assignments,{timeout});
 const first=await command('sun-court',ids);
 if(await page.locator('#speed-btn').innerText()==='1×')await tap('#speed-btn');
 await resume();
 for(const id of extras)await page.waitForFunction(id=>{
  const a=window.__LifeSimWorld03QA.observe().residents.find(r=>r.id===id),rig=window.__A5World?.stats().find(r=>r.id===id);
  return a?.place.kind==='street'&&a.action==='travel'&&rig?.mode==='Toyxyz_Walk_forwards'&&rig.visible&&!rig.fallback&&rig.bones===104;
 },id,{timeout:120000});
 await arrival(Object.fromEntries(ids.map(id=>[id,'sun-court'])));await pause();
 const courtyard=await stored();assert.equal(groups(courtyard).length,0);assert.ok(validateSpatialRuntime(courtyard,{physical:true}));
 for(const p of first.participants){assert.equal(actor(courtyard,p.residentId).place.lotId,'sun-court');assert.deepEqual(actor(courtyard,p.residentId).position,p.arrivalPoint);}
 assert.equal((await observe()).scene.key,'lot:sun-court');await readyRigs();
 report.four.courtyard={positions:ids.map(id=>({id,...position(courtyard,id)})),rigs:await rigs()};
 await page.locator('#game-canvas').screenshot({path:dir+'/four-courtyard.png'});
 report.four.checks.push('four admitted owners, two real distinct CAS skeletons in street walk, exact four arrival slots');
 const g1=await command('sage-cottage',left),g2=await command('birch-court',right);
 assert.notEqual(g1.id,g2.id);assert.equal(groups(await stored()).length,2);
 // Inject at the real PlayCanvas allocation/enable boundary. No game
 // callback, actor mutation, time manipulation or storage replacement.
 await page.evaluate(async({key,bound,extras})=>{
  const pc=await import('playcanvas'),app=pc.Application.getApplication(),proto=pc.Entity.prototype,add=proto.addComponent,set=Storage.prototype.setItem;
  const watched=extras.map(id=>app.root.findByName('CAS resident '+id));assertPositive(watched.every(Boolean),'existing CAS roots');
  function assertPositive(v,message){if(!v)throw Error(message);}
  const camera=app.root.findByName('Camera'),failedNodes=[];
  const data={phase:'prepare',attempts:0,activation:null,hookError:null,first:null,crossingWrites:0,boundWrites:0,sourceWrites:0};
  const getPair=()=>[localStorage.getItem(key),localStorage.getItem(bound)];
  function interior(node){for(let p=node;p;p=p.parent)if(p.name==='WORLD03 empty interior sage-cottage')return p;return null;}
  Storage.prototype.setItem=function(k,v){
   if(this===localStorage){
    if(k===key)data.sourceWrites++;
    if(k===bound){
     data.boundWrites++;
     const live=window.__LifeSimWorld03QA.observe(),a=live.residents.find(r=>r.id==='alex');
     const candidate=JSON.parse(String(v));
     if(a?.place.kind==='street'&&candidate?.state?.people?.alex?.actor?.place?.lotId==='sage-cottage')data.crossingWrites++;
    }
   }
   return set.call(this,k,v);
  };
  proto.addComponent=function(...args){
   const result=add.apply(this,args),owner=this.name==='Oak floor'&&interior(this);
   if(!owner)return result;
   if(data.phase==='prepare'){
    data.attempts++;failedNodes.push(this);
    if(!data.first)data.first={live:window.__LifeSimWorld03QA.observe(),pair:getPair(),allocated:!!this.render};
    throw Error('WORLD03 injected component failure after allocation');
   }
   if(data.phase==='activate'){
    let at=owner,descriptor=null;
    while(at&&!descriptor){descriptor=Object.getOwnPropertyDescriptor(at,'enabled');at=Object.getPrototypeOf(at);}
    if(!descriptor?.get||!descriptor?.set){data.hookError='missing engine enabled accessor';throw Error(data.hookError);}
    Object.defineProperty(owner,'enabled',{configurable:true,get(){return descriptor.get.call(this);},set(value){
     descriptor.set.call(this,value);
     if(value===true&&!data.activation){
      data.activation={live:window.__LifeSimWorld03QA.observe(),pair:getPair(),enabled:descriptor.get.call(this)};
      data.phase='done';throw Error('WORLD03 injected activation failure after enable');
     }
    }});
   }
   return result;
  };
  window.__world03SceneProbe={
   phase:value=>{data.phase=value;},
   snapshot:()=>({...data,failedReleased:failedNodes.length>0&&failedNodes.every(n=>!n.parent&&!n.render),borrowedIntact:watched.every((n,i)=>app.root.findByName('CAS resident '+extras[i])===n)&&app.root.findByName('Camera')===camera&&pc.Application.getApplication()===app,ownedVisible:app.root.children.filter(n=>n.name.startsWith('WORLD03 ')).map(n=>n.name)}),
   restore(){proto.addComponent=add;Storage.prototype.setItem=set;}
  };
 },{key:SAVE_KEY,bound,extras});
 const probe=()=>page.evaluate(()=>window.__world03SceneProbe.snapshot());
 await resume();
 // Both independently admitted groups share this directed street.
 await page.waitForFunction(({left,right})=>{const s=window.__LifeSimWorld03QA.observe().residents;return left.some(id=>s.find(a=>a.id===id)?.place.kind==='street')&&right.some(id=>s.find(a=>a.id===id)?.place.kind==='street');},{left,right},{timeout:120000});
 report.four.overlap=await observe();
 await page.locator('#game-canvas').screenshot({path:dir+'/four-shared-road.png'});
 await page.waitForFunction(()=>window.__world03SceneProbe.snapshot().attempts>0&&window.__LifeSimWorld03QA.observe().scene.staged===null,null,{timeout:150000});
 await pause();
 const denied=await probe(),held=await observe();
 assert.ok(denied.first?.allocated&&denied.failedReleased&&denied.borrowedIntact);
 assert.equal(denied.sourceWrites,0);assert.equal(denied.crossingWrites,0);
 assert.equal(held.scene.key,'street');assert.equal(held.scene.interiors,0);assert.equal(held.scene.staged,null);
 assert.equal(held.scene.disposed,false);assert.equal(held.scene.cleanupErrors,0);assert.equal(held.visualFault,false);
 assert.equal(locate(held).place.kind,'street');assert.equal(actor(await stored(),'alex').place.kind,'street');
 assert.deepEqual(locate(held).position,locate(denied.first.live).position,'failed stage never adopts frame or moves through boundary');
 report.four.faults.push({stage:'prepare',attempts:denied.attempts,allocated:denied.first.allocated,released:denied.failedReleased,borrowedIntact:denied.borrowedIntact,committedCrossings:denied.crossingWrites,scene:held.scene});
 await page.evaluate(()=>window.__world03SceneProbe.phase('activate'));await resume();
 await page.waitForFunction(()=>{const p=window.__world03SceneProbe.snapshot();return p.hookError||p.activation&&window.__LifeSimWorld03QA.observe().visualFault;},null,{timeout:120000});
 const failed=await probe(),frozen=await observe();
 assert.equal(failed.hookError,null);assert.ok(failed.activation?.enabled&&failed.borrowedIntact);
 assert.equal(failed.crossingWrites,1);assert.equal(failed.sourceWrites,0);
 assert.equal(failed.activation.live.scene.staged,'lot:sage-cottage');
 const durable=parse(failed.activation.pair,input.raw);assert.equal(actor(durable,'alex').place.lotId,'sage-cottage');
 assert.equal(locate(frozen).place.lotId,'sage-cottage','confirmed native destination must not roll back');
 assert.equal(frozen.visualFault,true);assert.equal(frozen.scene.disposed,true);assert.equal(frozen.scene.ownedRoots,0);
 assert.equal(frozen.scene.materials,0);assert.equal(frozen.scene.interiors,0);assert.equal(frozen.scene.cleanupErrors,0);
 assert.deepEqual(failed.ownedVisible,[]);
 await page.locator('#world03-visual-recovery[open]').waitFor({state:'visible'});
 await page.screenshot({path:dir+'/four-visual-recovery.png'});
 await page.waitForTimeout(8500);
 const after=await observe(),afterProbe=await probe();
 assert.equal(after.minutes,frozen.minutes);assert.deepEqual(after.residents,frozen.residents);
 assert.equal(afterProbe.boundWrites,failed.boundWrites,'visual fence blocks periodic writes');
 assert.deepEqual(await pair(),failed.activation.pair);
 report.four.faults.push({stage:'activate',committedCrossings:failed.crossingWrites,borrowedIntact:failed.borrowedIntact,durableSha:digest(failed.activation.pair[1]),scene:frozen.scene,autosaveFenced:true});
 await page.evaluate(()=>{
  window.__world03SceneProbe.restore();
  sessionStorage.removeItem('world03-visual-trusted');
  document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.closest?.('#world03-visual-reload'))sessionStorage.setItem('world03-visual-trusted','1');},true);
 });
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:120000}),page.locator('#world03-visual-reload').tap()]);
 await ready();await pause();
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('world03-visual-trusted')),'1');
 assert.deepEqual(await page.evaluate(()=>window.__world03AtBoot),failed.activation.pair,'reload selects exact confirmed bytes');
 const recovered=await observe();assert.equal(recovered.scene.key,'lot:sage-cottage');
 assert.equal(recovered.scene.interiors,1);assert.equal(recovered.visualFault,false);assert.equal(recovered.locked,false);await readyRigs();
 await resume();await arrival(Object.fromEntries([...left.map(id=>[id,'sage-cottage']),...right.map(id=>[id,'birch-court'])]));await pause();
 const last=await stored();assert.equal(groups(last).length,0);assert.ok(validateSpatialRuntime(last,{physical:true}));
 for(const g of [g1,g2])for(const p of g.participants)assert.deepEqual(actor(last,p.residentId).position,p.arrivalPoint);
 await page.locator('#game-canvas').screenshot({path:dir+'/four-interior.png'});
 await tap('#pick-'+right[0]);
 await page.waitForFunction(()=>window.__LifeSimWorld03QA.observe().scene.key==='lot:birch-court',null,{timeout:15000});
 const switched=await observe();assert.equal(switched.scene.interiors,0);assert.equal(switched.scene.ownedRoots,1);assert.equal(switched.visualFault,false);
 await readyRigs();await page.locator('#game-canvas').screenshot({path:dir+'/four-other-courtyard.png'});
 report.four.final={positions:ids.map(id=>({id,...position(last,id)})),rigs:await rigs(),scene:switched.scene};
 report.four.checks.push('independent groups overlap, real preparation/activation failures, exact recovery, completed routes, released interior after resident selection');
 report.four.ok=true;
}

/** Map UI on both approved phone viewports. Trusted WebKit taps and mouse
 * drag are distinct from injected touch PointerEvents (not native pinch). */
async function mapGestureScenario(page){
 const {observe,tap,pair,stored,openMap}=bridge(page);
 const selector='#world03-map svg',lot='sage-cottage';
 const view=()=>page.locator(selector).getAttribute('viewBox').then(v=>v.split(/\s+/).map(Number));
 const selected=()=>page.locator('#world03-map [data-lot-id][aria-pressed=true]').count();
 const point=()=>page.evaluate(({selector,lot})=>{
  const g=document.querySelector(selector).querySelector('[data-lot="'+lot+'"]'),r=g.getBoundingClientRect();
  for(const fy of [.5,.3,.7,.15,.85])for(const fx of [.5,.3,.7,.15,.85]){
   const x=Math.round(r.left+r.width*fx),y=Math.round(r.top+r.height*fy);
   if(document.elementFromPoint(x,y)?.closest('[data-lot]')===g)return {x,y};
  }
  throw Error('No visible SVG hit area for '+lot);
 },{selector,lot});
 const scroll=()=>page.evaluate(()=>({x:window.scrollX,y:window.scrollY,left:document.scrollingElement.scrollLeft,top:document.scrollingElement.scrollTop}));
 const snapshot=r=>({minutes:r.minutes,positions:Object.fromEntries(Object.entries(r.people).map(([id,p])=>[id,{place:p.actor.place,position:p.actor.position,action:p.actor.action}])),queues:r.actionQueues,groups:r.travelGroups});
 report.mapGestures=[];
 await page.evaluate(selector=>{
  const svg=document.querySelector(selector);window.__world03MapEvents=[];
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])svg.addEventListener(type,e=>window.__world03MapEvents.push({type:e.type,trusted:e.isTrusted,pointerType:e.pointerType}),{capture:true});
 },selector);
 for(const size of [{width:320,height:568},{width:390,height:844}]){
  await page.setViewportSize(size);
  const before=snapshot(await stored()),pageScroll=await scroll(),source=(await pair())[0];
  await openMap();const paused=await observe();
  assert.equal(paused.manualPause,true);assert.equal(paused.mapPause,true);
  await page.evaluate(()=>{window.__world03MapEvents.length=0;});
  const layout=await page.evaluate(selector=>{
   const d=document.querySelector('#world03-map'),s=document.querySelector(selector),g=document.querySelector('#world03-go'),c=d.querySelector('.world03-map-close');
   const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
   return {dialog:rect(d),surface:rect(s),go:rect(g),close:rect(c),width:innerWidth,height:innerHeight,touchAction:getComputedStyle(s).touchAction};
  },selector);
  for(const r of [layout.dialog,layout.surface,layout.go,layout.close]){
   assert.ok(r.width>0&&r.height>0&&r.left>=-1&&r.top>=-1&&r.right<=layout.width+1&&r.bottom<=layout.height+1,'map bounds '+JSON.stringify(layout));
  }
  assert.equal(layout.touchAction,'none');
  const initial=await view();assert.equal(await selected(),0);assert.equal(await page.locator('#world03-go').isDisabled(),true);
  const reset=async()=>{await tap('#world03-map [aria-label="Весь район"]');assert.deepEqual(await view(),initial);};
  await tap('#world03-map [aria-label="Приблизить"]');assert.ok((await view())[2]<initial[2]);await reset();
  const hit=await point();
  await page.mouse.move(hit.x,hit.y);await page.mouse.down();
  await page.mouse.move(hit.x-24,hit.y+10,{steps:4});await page.mouse.up();
  assert.notDeepEqual(await view(),initial,'trusted drag pans the SVG');
  assert.equal(await selected(),0,'drag must not select a destination');
  const mouse=await page.evaluate(()=>window.__world03MapEvents.slice());
  assert.ok(mouse.some(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse'));
  assert.ok(mouse.some(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='mouse'));
  await reset();
  const hit2=await point();
  const synthetic=await page.evaluate(({selector,hit})=>{
   const svg=document.querySelector(selector),r=svg.getBoundingClientRect(),target=document.elementFromPoint(hit.x,hit.y);
   const v=()=>svg.getAttribute('viewBox').split(/\s+/).map(Number);
   const active=()=>document.querySelectorAll('#world03-map [data-lot-id][aria-pressed=true]').length;
   const send=(node,type,id,x,y)=>node.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'touch',pointerId:id,clientX:x,clientY:y,button:0,buttons:type==='pointerup'||type==='pointercancel'?0:1,isPrimary:id===8101}));
   send(target,'pointerdown',8101,hit.x,hit.y);send(svg,'pointermove',8101,hit.x-24,hit.y+10);send(svg,'pointerup',8101,hit.x-24,hit.y+10);
   const pan=v(),afterPan=active();
   const x=r.left+r.width*.28,y=r.top+r.height*.46,x2=r.left+r.width*.61;
   send(svg,'pointerdown',8101,x,y);send(svg,'pointerdown',8102,x2,y);send(svg,'pointermove',8102,r.left+r.width*.83,y);
   const pinch=v();send(svg,'pointerup',8102,r.left+r.width*.83,y);send(svg,'pointermove',8101,x+12,y+5);send(svg,'pointerup',8101,x+12,y+5);
   const afterPinch=active();
   send(svg,'pointerdown',8101,x,y);send(svg,'pointerdown',8102,x2,y);send(svg,'pointercancel',8102,x2,y);send(svg,'pointerup',8101,x,y);
   const afterCancel=active(),cancelView=v();
   send(svg,'pointerdown',8101,x,y);send(svg,'lostpointercapture',8101,x,y);send(svg,'pointermove',8101,x+30,y+10);send(svg,'pointerup',8101,x+30,y+10);
   return {pan,pinch,afterPan,afterPinch,afterCancel,afterLost:active(),cancelView,lostView:v()};
  },{selector,hit:hit2});
  assert.notDeepEqual(synthetic.pan,initial,'touch-pointer pan');
  assert.ok(synthetic.pinch[2]<synthetic.pan[2],'two touch pointers zoom');
  assert.deepEqual([synthetic.afterPan,synthetic.afterPinch,synthetic.afterCancel,synthetic.afterLost],[0,0,0,0]);
  assert.deepEqual(synthetic.cancelView,synthetic.lostView,'lost capture ends gesture');
  await reset();
  const hit3=await point(),taps=await page.evaluate(()=>window.__world03TrustedTaps);
  await page.touchscreen.tap(hit3.x,hit3.y);
  assert.ok(await page.evaluate(n=>window.__world03TrustedTaps>n,taps),'trusted SVG touchscreen tap');
  assert.equal(await page.locator('#world03-map [data-lot-id="'+lot+'"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#world03-go').isEnabled(),true);
  const events=await page.evaluate(()=>window.__world03MapEvents);
  assert.ok(events.some(e=>e.trusted&&e.pointerType==='touch'&&e.type==='pointerdown'));
  assert.ok(events.some(e=>e.trusted&&e.pointerType==='touch'&&e.type==='pointerup'));
  assert.ok(events.some(e=>!e.trusted&&e.pointerType==='touch'&&e.type==='pointercancel'));
  assert.deepEqual(await scroll(),pageScroll,'map gesture must not scroll the page');
  await page.locator('#world03-map').screenshot({path:dir+'/map-'+size.width+'.png'});
  await tap('.world03-map-close');assert.equal(await page.locator('#world03-map[open]').count(),0);
  assert.equal((await observe()).mapPause,false);assert.equal((await observe()).manualPause,true);
  assert.deepEqual(snapshot(await stored()),before,'map gestures/close are read-only for native state');
  assert.equal((await pair())[0],source);
  report.mapGestures.push({viewport:size,layout,initial,synthetic,trustedMouseDrag:true,trustedSvgTouch:true,nativeMultitouch:false,readOnly:true,closed:true});
 }
 report.checks.push('map phone bounds, trusted SVG touch/buttons and pointer drag, synthetic touch-pointer pinch/cancel/lostcapture, read-only close');
}


/** Cold authority qualification. Seed only isolated storage; the application
 * performs both real migrations, reload, portable preview and confirmation. */
async function coldBootScenario(page,input,{importOld=false,ordinary=false}={}){
 const b=bridge(page,input.raw),{ready,observe,pair,stored,tap}=b;
 const capture=()=>page.evaluate(()=>({
  city1:sessionStorage.getItem('world03-last-city1'),city2:sessionStorage.getItem('world03-first-city2'),
  sourceWrites:Number(sessionStorage.getItem('world03-source-writes')||0),
  boundWrites:Number(sessionStorage.getItem('world03-bound-writes')||0)
 }));
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await ready();
 const boot=await capture();assert.equal(boot.sourceWrites,0,'cold migration never writes the original V1 key');
 assert.ok(boot.city1&&boot.city2,'real selected city1 and first city2 writes');
 assert.ok(boot.boundWrites>=2);
 const prev=parseCityEnvelope(boot.city1,top.legacyCatalog,top.mapping);
 assert.equal(prev.ok,true,prev.reason);
 const upgrade=upgradeCityEnvelopeForTravel(boot.city1,{legacyCatalog:top.legacyCatalog,catalog:top.catalog,mapping:top.mapping,spatial:top.spatial});
 assert.equal(upgrade.ok,true,upgrade.reason);
 const first=parseCityEnvelope(boot.city2,top.catalog,top.mapping,undefined,top.spatial);
 assert.equal(first.ok,true,first.reason);
 assert.deepEqual(first.layout,upgrade.parsed.layout,'actual first committed city2 equals the strict selected city1 inverse');
 assert.deepEqual(first.envelope.recovery,prev.envelope.recovery);
 assert.equal(first.envelope.meta.lineageId,prev.envelope.meta.lineageId);
 assert.equal(first.envelope.meta.generation,prev.envelope.meta.generation+1);
 assert.equal(first.envelope.recovery.kind,input.raw===null?'new':'native-v1');
 if(input.raw!==null)assert.equal(first.envelope.recovery.bytes,input.raw);
 assert.equal(parseCityEnvelope(boot.city2,top.legacyCatalog,top.mapping).ok,false,'legacy binding cannot silently read new envelope');
 const root=await stored();assert.ok(ids.every(id=>root.people[id].actor.place.lotId===home));
 assert.equal((await observe()).scene.key,'home');assert.equal((await observe()).locked,false);
 const row={origin:input.raw===null?'fresh':'v1',sourcePreserved:true,sourceWrites:boot.sourceWrites,boundWrites:boot.boundWrites,
  city1Sha:digest(boot.city1),firstCity2Sha:digest(boot.city2),lineagePreserved:true,legacyBindingRefuses:true};
 report.cold.push(row);
 if(importOld){
  const before=await pair(),counts=await capture();
  // Native UI chooses the actual prior city1 export, not an invented city2.
  const preview=async()=>{
   await tap('#view-toggle');
   const [chooser]=await Promise.all([page.waitForEvent('filechooser'),tap('#backup-import-btn')]);
   await chooser.setFiles({name:'world03-prior-city1.json',mimeType:'application/json',buffer:Buffer.from(boot.city1)});
   await page.locator('#backup-review[open]').waitFor({state:'visible'});
   assert.deepEqual(await pair(),before,'portable preview is read-only');
   assert.equal((await capture()).boundWrites,counts.boundWrites);
  };
  await preview();await tap('#backup-cancel');
  assert.equal(await page.locator('#backup-review[open]').count(),0);
  assert.deepEqual(await pair(),before,'cancel preserves exact native storage');
  // Backup import leaves menu closed after preview; the next invocation
  // goes through the same actual file picker.
  await preview();
  await page.evaluate(()=>sessionStorage.setItem('world03-import-armed','1'));
  const navigation=page.waitForNavigation({waitUntil:'domcontentloaded'});
  await tap('#backup-apply');await navigation;await ready();
  const imported=await pair(),decoded=parseCityEnvelope(imported[1],top.catalog,top.mapping,undefined,top.spatial);
  assert.equal(decoded.ok,true,decoded.reason);
  assert.equal(imported[0],input.raw);
  // Separate exact import commit from the existing startup art-market
  // activation. R12 observed this one real, deterministic post-import effect.
  // Never strip a domain from the comparison or accept arbitrary mutations.
  const witness=await page.evaluate(()=>({
   committed:sessionStorage.getItem('world03-import-committed'),
   readback:sessionStorage.getItem('world03-import-readback'),
   atBoot:window.__world03AtBoot
  }));
  assert.ok(witness.committed,'observed real portable replacement write');
  assert.equal(witness.readback,witness.committed,'physical storage readback at import');
  assert.deepEqual(witness.atBoot,[input.raw,witness.committed],'next document starts from that exact committed replacement');
  const committed=parseCityEnvelope(witness.committed,top.catalog,top.mapping,undefined,top.spatial);
  assert.equal(committed.ok,true,committed.reason);
  const oldMeta=JSON.parse(before[1]).meta;
  assert.equal(committed.envelope.meta.lineageId,prev.envelope.meta.lineageId);
  assert.notEqual(committed.envelope.meta.epoch,oldMeta.epoch);
  assert.equal(committed.envelope.meta.generation,1);
  assert.deepEqual(committed.envelope.recovery,prev.envelope.recovery);
  const sourceFence=readCitySourceFence(committed.envelope);assert.equal(sourceFence.ok,true,sourceFence.reason);assert.equal(sourceFence.source,input.raw);
  assert.deepEqual(committed.layout,upgrade.parsed.layout,'physical import commit preserves every upgraded native field');
  const expected=committed.root;
  const needsArtActivation=!Object.hasOwn(expected,'artMarket');
  if(needsArtActivation)assert.equal(enableArtMarketPilot(expected),true,'same native startup initializer must admit the frozen quiescent fixture');
  assert.deepEqual(snapshotIndependentHousehold(decoded.root),snapshotIndependentHousehold(expected),'post-reload state equals exact committed inverse plus only the native startup initialization');
  assert.equal(decoded.envelope.meta.epoch,committed.envelope.meta.epoch);
  assert.equal(decoded.envelope.meta.lineageId,committed.envelope.meta.lineageId);
  assert.equal((await capture()).sourceWrites,0);
  row.import={source:'actual prior city1',cancelReadOnly:true,committedExact:true,committedSha:digest(witness.committed),bootExact:true,
   artMarketActivation:needsArtActivation,reloaded:true,sourcePreserved:true,sha:digest(imported[1])};
 }
 if(ordinary){
  const before=await pair();
  await page.goto(new URL(base).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.getElementById('loading')?.hidden===true,null,{timeout:120000});
  assert.equal(await page.evaluate(()=>typeof window.__LifeSimWorld03QA),'undefined');
  assert.equal(await page.evaluate(()=>typeof window.__LifeSimWorldReadQA),'undefined');
  assert.equal(await page.locator('#menu-world03-map').getAttribute('hidden'),null,'selected city2 is supported at ordinary entry');
  await tap('#view-toggle');await tap('#menu-world03-map');await page.locator('#world03-map[open]').waitFor({state:'visible'});
  await tap('.world03-map-close');
  const current=await pair();assert.equal(current[0],before[0]);parse(current,input.raw);
  assert.equal((await capture()).sourceWrites,0);
  row.ordinary={query:new URL(page.url()).search,city2:true,mapOpened:true,noDiagnostics:true};
 }
 return await pair();
}
/** Real query-free activation. Inspect committed migration bytes rather
 * than assuming that live time has stopped on the normal production URL. */
async function ordinaryActivationScenario(page,input,origin){
 const {pair,tap}=bridge(page,input.raw);
 await page.goto(new URL(base).href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.getElementById('loading')?.hidden===true,null,{timeout:120000});
 const boot=await page.evaluate(()=>({
  city1:sessionStorage.getItem('world03-last-city1'),city2:sessionStorage.getItem('world03-first-city2'),
  sourceWrites:Number(sessionStorage.getItem('world03-source-writes')||0),
  boundWrites:Number(sessionStorage.getItem('world03-bound-writes')||0),
  atBoot:window.__world03AtBoot,search:location.search,
  diagnostics:[typeof window.__LifeSimWorld03QA,typeof window.__LifeSimWorldReadQA,typeof window.__CASStudioQA,typeof window.__LifeSimMOBR4QA]
 }));
 assert.equal(boot.search,'');assert.deepEqual(boot.diagnostics,Array(4).fill('undefined'));
 assert.equal(boot.sourceWrites,0);
 const predecessor=boot.city1??input.checkpoint;
 assert.ok(predecessor&&boot.city2,'actual selected city1 and first city2 write');
 assert.ok(boot.boundWrites>=(input.checkpoint===null?2:1));
 const prev=parseCityEnvelope(predecessor,top.legacyCatalog,top.mapping);
 assert.equal(prev.ok,true,prev.reason);
 const next=upgradeCityEnvelopeForTravel(predecessor,{legacyCatalog:top.legacyCatalog,catalog:top.catalog,mapping:top.mapping,spatial:top.spatial});
 assert.equal(next.ok,true,next.reason);
 const first=parseCityEnvelope(boot.city2,top.catalog,top.mapping,undefined,top.spatial);
 assert.equal(first.ok,true,first.reason);
 assert.deepEqual(first.layout,next.parsed.layout,'ordinary first durable spatial migration equals strict selected city1 inverse');
 assert.deepEqual(first.envelope.recovery,prev.envelope.recovery);
 assert.equal(first.envelope.meta.lineageId,prev.envelope.meta.lineageId);
 assert.equal(first.envelope.meta.epoch,prev.envelope.meta.epoch);
 assert.equal(first.envelope.meta.generation,prev.envelope.meta.generation+1);
 assert.equal(first.envelope.recovery.kind,input.raw===null?'new':'native-v1');
 if(input.raw!==null)assert.equal(first.envelope.recovery.bytes,input.raw);
 assert.equal(parseCityEnvelope(boot.city2,top.legacyCatalog,top.mapping).ok,false);
 assert.deepEqual(boot.atBoot,[input.raw,boot.city2],'reload starts from confirmed first city2');
 const root=await pair();parse(root,input.raw);
 assert.equal(await page.locator('#menu-world03-map').getAttribute('hidden'),null);
 await tap('#view-toggle');await tap('#menu-world03-map');
 await page.locator('#world03-map[open]').waitFor({state:'visible'});
 await page.screenshot({path:dir+'/ordinary-'+origin+'-map.png'});
 await tap('.world03-map-close');
 parse(await pair(),input.raw);
 assert.equal(await page.evaluate(()=>Number(sessionStorage.getItem('world03-source-writes')||0)),0);
 report.ordinaryActivation.push({origin,sourcePreserved:true,sourceWrites:0,firstCity2Sha:digest(boot.city2),predecessorSha:digest(predecessor),exactInverse:true,reloaded:true,mapOpened:true,noDiagnostics:true});
}

async function unsupportedColdScenario(page,input){
 const b=bridge(page,input.raw);
 await page.goto(new URL(base).href,{waitUntil:'domcontentloaded'});
 await page.locator('#city-save-recovery').waitFor({state:'visible',timeout:30000});
 await page.waitForTimeout(1000);
 assert.deepEqual(await b.pair(),[input.raw,input.checkpoint],'unknown future save remains byte exact');
 assert.equal(await page.evaluate(()=>typeof window.__LifeSimWorld03QA),'undefined');
 const writes=await page.evaluate(()=>[Number(sessionStorage.getItem('world03-source-writes')||0),Number(sessionStorage.getItem('world03-bound-writes')||0)]);
 assert.deepEqual(writes,[0,0],'startup recovery performs no source or bound writes');
 await page.screenshot({path:dir+'/future-recovery.png'});
 report.cold.push({origin:'future-schema',locked:true,sourceWrites:writes[0],boundWrites:writes[1],exactBytes:true});
}
async function localOwnerScenario(page,{away}){
 const {observe,stored,pair,tap}=bridge(page);
 const root=await stored(),before=await pair(),live=await observe();
 const read=await page.evaluate(()=>window.__LifeSimWorldReadQA.read());
 assert.equal(read.ok,true,read.reason);
 assert.equal(read.view.mapping.lotId,home);assert.equal(read.view.mapping.catalogRevision,2);
 assert.equal(read.view.mapping.householdId,top.mapping.householdId);
 assert.deepEqual([...read.view.localIds].sort(),[...ids].sort());
 // The existing READ-P2 projection deliberately reports membership and
 // unknown presence; physical location is the separate native spatial owner.
 assert.equal(read.view.hudId,live.selected);
 assert.equal(live.selected,'alex');assert.equal(live.manualPause,true);
 assert.equal(away,root.people.alex.actor.place.lotId!==home);
 assert.deepEqual(await pair(),before,'read-only owner projection');
 await tap('#home-open');await tap('#home-outdoors');
 if(away){
  assert.equal(await page.locator('#parcel-editor').isVisible(),false,'foreign lot must never acquire home editor');
  assert.match(await page.locator('#toast').innerText(),/выбери жителя дома/);
  if(await page.locator('#home-close').isVisible())await tap('#home-close');
  const denied=await stored();
  assert.deepEqual(denied.world,root.world);assert.deepEqual(denied.shop,root.shop);
  assert.deepEqual(denied.financialHistory,root.financialHistory);
  assert.deepEqual(denied.people.alex.actor.place,root.people.alex.actor.place);
  report.local={awayDenied:true,homeOwnerRead:true};return;
 }
 // Reuse WORLD-02 C's qualified editor flow, but run it against the real
 // returned schema2 actor and the same original home owner.
 const sku='garden.flower.calendula',candidates=[];
 for(let x=15;x<=23;x+=2)for(let z=-9;z<=9;z+=2){
  const pose={x,z,yaw:0},proposal=previewOutdoorFeatureEdit(root,{operation:'place',itemId:sku,pose});
  if(proposal.ok)candidates.push({pose,cost:proposal.cost});
 }
 assert.ok(candidates.length,'native home placements');
 const parcel=action=>'[data-parcel-action="'+action+'"]';
 await tap(parcel('group:garden'));await tap(parcel('pick:'+sku));
 const project=()=>page.evaluate(async candidates=>{
  const {Application,Vec3}=await import('playcanvas');
  const camera=Application.getApplication().root.findByName('Camera').camera;
  const canvas=document.querySelector('#game-canvas'),rect=canvas.getBoundingClientRect();
  for(const candidate of candidates){
   const point=candidate.pose,v=camera.worldToScreen(new Vec3(point.x,-.53,point.z));
   const x=Math.round(v.x+rect.left),y=Math.round(v.y+rect.top);
   if([[0,0],[-5,0],[5,0],[0,-5],[0,5]].every(([dx,dy])=>document.elementFromPoint(x+dx,y+dy)===canvas))return {x,y,cost:candidate.cost};
  }return null;
 },candidates);
 let point=await project();
 for(let n=0;!point&&n<3;n++){await tap(parcel('zoom-out'));point=await project();}
 assert.ok(point,'unoccluded home placement');
 const touches=await page.evaluate(()=>window.__world03TrustedTaps);
 await page.touchscreen.tap(point.x,point.y);
 assert.ok(await page.evaluate(n=>window.__world03TrustedTaps>n,touches),'actual trusted home edit touch');
 assert.equal(await page.locator(parcel('apply')).isEnabled(),true);
 const pre=await stored();
 await tap(parcel('apply'));
 const after=await stored();
 assert.equal(after.shop.credits,pre.shop.credits-point.cost);
 assert.equal(after.world.outdoors.features.length,pre.world.outdoors.features.length+1);
 assert.equal(after.financialHistory.nextId,pre.financialHistory.nextId+1);
 assert.deepEqual(after.financialHistory.entries.slice(0,-1),pre.financialHistory.entries);
 const row=after.financialHistory.entries.at(-1);
 assert.equal(row.delta,-point.cost);assert.equal(row.kind,'purchase');
 assert.equal(row.ownedEffect?.domain,'finance');assert.equal(row.ownedEffect?.householdId,top.mapping.householdId);assert.equal(row.ownedEffect?.lotId,home);
 assert.deepEqual(after.people.alex.actor.place,pre.people.alex.actor.place);
 assert.equal((await pair())[0],before[0]);
 await page.screenshot({path:dir+'/home-edit.png'});
 await tap(parcel('exit'));await page.reload({waitUntil:'domcontentloaded'});await bridge(page).ready();
 const reloaded=await stored();assert.deepEqual(reloaded.world.outdoors,after.world.outdoors);
 assert.deepEqual(reloaded.financialHistory,after.financialHistory);assert.equal(reloaded.shop.credits,after.shop.credits);
 report.local={...report.local,homeEdit:true,price:point.cost,receiptId:row.id,owner:row.ownedEffect,reload:true};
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
 await mapGestureScenario(page);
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
 await localOwnerScenario(page,{away:true});
 await openMap();await select(top.mapping.lotId);assert.equal(await page.locator('#world03-go').isEnabled(),true);await tap('#world03-go');await resume();
 await page.waitForFunction(home=>window.__LifeSimWorld03QA.observe().residents.some(r=>r.id==='alex'&&r.place.lotId===home&&r.action===null),top.mapping.lotId,{timeout:150000});
 await pause();const returned=await observe();assert.equal(returned.scene.key,'home');assert.equal(returned.scene.interiors,0);assert.equal(returned.locked,false);assert.equal(returned.visualFault,false);
 await stored();await localOwnerScenario(page,{away:false});assert.deepEqual(report.errors,[]);report.checks.push('empty interior visit and physical return; released preview; no browser exceptions');
 report.checks.push('scoped owner read, foreign-lot editor denial, real home edit and exact reload');
 await context.close();context=null;
 const second=await freshContext();context=second.context;
 await groupScenario(second.page);assert.deepEqual(report.errors,[]);
 report.checks.push('actual two-resident map, group cancellation, quota and uncertain handoff recovery');
 await context.close();context=null;
 const four=makeFourBrowserFixture(),third=await freshContext(four);context=third.context;
 await fourSceneScenario(third.page,four);assert.deepEqual(report.errors,[]);
 report.checks.push('actual four-person routes, two independent groups, PlayCanvas failure cleanup and exact reload');
 await context.close();context=null;
 report.cold=[];
 const coldInput={raw:null,checkpoint:null,captureBootWrites:true},cold=await freshContext(coldInput);context=cold.context;
 const coldPair=await coldBootScenario(cold.page,coldInput,{ordinary:true});await context.close();context=null;
 const legacyInput={raw,checkpoint:null,captureBootWrites:true},legacy=await freshContext(legacyInput);context=legacy.context;
 await coldBootScenario(legacy.page,legacyInput,{importOld:true});
 const priorCity1=await legacy.page.evaluate(()=>sessionStorage.getItem('world03-last-city1'));assert.ok(priorCity1);
 await context.close();context=null;
 report.ordinaryActivation=[];
 for(const [origin,input] of [['fresh',coldInput],['v1',legacyInput],['city1',{raw,checkpoint:priorCity1,captureBootWrites:true}]]){
  const profile=await freshContext(input);context=profile.context;
  await ordinaryActivationScenario(profile.page,input,origin);await context.close();context=null;
 }
 report.checks.push('query-free fresh, V1 and existing city1 activate exact city2 through real boot, no QA globals');
 const future=JSON.parse(coldPair[1]);future.schema=99;
 const futureInput={raw:coldPair[0],checkpoint:JSON.stringify(future),captureBootWrites:true};
 const bad=await freshContext(futureInput);context=bad.context;
 await unsupportedColdScenario(bad.page,futureInput);
 assert.deepEqual(report.errors,[]);
 report.checks.push('actual cold new/V1 city1-city2 migrations, schema1 portable cancel/import, ordinary selected city2 boot and future recovery');
 report.ok=true;
}catch(error){report.failure=String(error?.stack??error);const page=context?.pages().at(-1);if(page){try{report.last=await page.evaluate(()=>window.__LifeSimWorld03QA?.observe()??{loading:document.getElementById('loading')?.textContent});await page.screenshot({path:dir+'/failure.png',timeout:5000});}catch{}}throw error;
}finally{writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await context?.close();await browser.close();}
