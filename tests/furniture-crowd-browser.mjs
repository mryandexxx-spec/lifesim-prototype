/** Current owner counterpart of the exact old R2 crowd. No live actor writes. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {webkit} from 'playwright';
import {crowdFixture} from './furniture-crowd-fixture.mjs';
import {furnitureSnapshotActor} from './furniture-snapshot-actor.mjs';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {SAVE_KEY} from '../src/simulation.js';
import {prepareIndependentCheckpointWrite} from '../src/independent-migration-stage.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {upgradeActionQueuesForTravel} from '../src/action-queue.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
const {readStoredPair}=await createNativeStorageReader(),key=SAVE_KEY,bound=key+'.population-v1',out='artifacts/furniture-owner';mkdirSync(out,{recursive:true});
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),tree=execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();assert.equal(head,process.env.FURNITURE_OWNER_SHA??head);
const report={head,tree,engine:'webkit',physicalIPhone:false,scope:'matched current native owner; old exact raw refusal retained, not a legacy navigation repair',cases:[]},browser=await webkit.launch();
try{
 for(const moves of [false,true]){
  const f=crowdFixture(moves),row={moves,normalizationPaths:f.normalizationPaths,negative:f.negative,frames:[],snapshots:[],errors:[]};report.cases.push(row);
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',recordVideo:{dir:out,size:{width:390,height:844}}});
  await context.addInitScript(({key,bound,source,checkpoint,tour})=>{if(location.protocol!=='http:'||window.top!==window)return;if(!sessionStorage.getItem('crowd-seeded')){localStorage.setItem(key,source);localStorage.setItem(bound,checkpoint);sessionStorage.setItem('crowd-seeded','1');}localStorage.setItem(tour,'done');window.__crowdTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__crowdTouches++;},true);},{key,bound,source:f.source,checkpoint:f.checkpoint,tour:UI_TOUR_STORAGE_KEY});
  const p=await context.newPage();p.on('pageerror',e=>row.errors.push(e.message));
  const read=()=>p.evaluate(()=>JSON.parse(__LifeSimWorldReadQA.rootBytes()));
  // One read-only same-call observation: preserve complete native roots and
  // both selected storage strings. Never inject a write into the live game.
  const capture=async stage=>{
   const state=await p.evaluate(({key,bound})=>({
    rootBytes:__LifeSimWorldReadQA.rootBytes(),status:__LifeSimWorldReadQA.status(),
    source:localStorage.getItem(key),bound:localStorage.getItem(bound),
    toast:document.getElementById('toast')?.textContent??''
   }),{key,bound});
   const saved=readStoredPair(state.source,state.bound),durableRoot=JSON.parse(JSON.stringify(saved.root));
   // Rebind only an isolated decoded copy to the observed JSON. Existing
   // metadata/spatial brands come from the strict native reader; no live root,
   // lease, writer or storage authority is exposed by this diagnostic.
   const observed=JSON.parse(state.rootBytes);Object.assign(saved.root,observed);
   assert.deepEqual(JSON.parse(JSON.stringify(saved.root)),observed);
   const validation=prepareIndependentCheckpointWrite(saved.root);
   const record={stage,...state,durableRoot,candidate:{ok:validation.ok,reason:validation.reason??null}};
   row.snapshots.push(record);return record;
  };
  const frame=()=>p.evaluate(()=>{const r=JSON.parse(__LifeSimWorldReadQA.rootBytes());return {minutes:r.minutes,paused:r.paused,social:r.socialAction,additional:r.additionalSocial,positions:Object.fromEntries(Object.entries(r.people).map(([id,p])=>[id,p.actor.position])),tv:__LifeSimFurnitureVisualQA?.()['home-tv-1']};});
  const tap=async selector=>{const before=await p.evaluate(()=>__crowdTouches);await p.locator(selector).tap();assert.ok(await p.evaluate(n=>__crowdTouches>n,before));};
  try{
   await p.goto((process.env.BASE_URL||'http://127.0.0.1:8765/')+'?furniture=qa&world03=qa&world-read=qa&garden-start-paused=1',{waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
   const topology=createNeighborhoodTopology();assert.ok(topology.ok,topology.reason);const expectedQueues=upgradeActionQueuesForTravel(f.root.actionQueues,f.ids,topology.mapping.lotId);assert.ok(expectedQueues);
   await capture('native-ready');const before=await read();assert.equal(before.paused,true);assert.equal(before.socialAction,null);assert.deepEqual(before.actionQueues,expectedQueues,'exact native WORLD-03 queue upgrade; ordinary intent/seq/rows unchanged');assert.deepEqual(before.world,f.root.world,'exact same fixture geometry and outdoor context');
   for(const id of f.ids)assert.deepEqual(furnitureSnapshotActor(before,id).position,furnitureSnapshotActor(f.root,id).position,'same frozen physical start');
   await p.evaluate(()=>__LifeSimFocusObjectQA('home-tv-1',30));await tap('#pause-btn');let walking=false,using=false;
   for(let i=0;i<450;i++){const state=await frame();row.frames.push(state);assert.equal(state.social,null,'ordinary main owns addressed shared action');walking ||= state.additional?.phase==='walking';if(state.additional?.phase==='using'){using=true;break;}await p.waitForTimeout(80);}
   assert.ok(walking);assert.ok(using,'current counterpart reaches native using');await capture('native-using');await tap('#pause-btn');const paused=await capture('native-pause'),after=JSON.parse(paused.rootBytes);assert.equal(after.paused,true);assert.equal(after.additionalSocial.initiator,'mira');assert.equal(after.additionalSocial.partner,'alex');
   const tv=await frame();assert.ok(tv.tv.modelMeshes>0);assert.equal(tv.tv.fallbackEnabled,0);assert.ok(tv.tv.overlays.some(o=>o.role==='tv-screen'&&o.visible));
   const at=furnitureSnapshotActor(after,'resident_4').position,start=furnitureSnapshotActor(before,'resident_4').position;
   if(moves)assert.ok(Math.hypot(at.x-start.x,at.z-start.z)>.5,'blocker must walk under native FIFO');else assert.deepEqual(at,start,'no forced blocker relocation');
   assert.deepEqual(furnitureSnapshotActor(after,'resident_3').position,furnitureSnapshotActor(before,'resident_3').position);
   await p.screenshot({path:`${out}/crowd-${moves?'moves':'stays'}-using.png`});
   const values=await p.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});assert.equal(values[0],f.source,'native source fence');const saved=readStoredPair(...values);assert.equal(saved.format,'city');
   assert.deepEqual(paused.durableRoot,after,'native pause must durably preserve the complete reached owner state');
   assert.ok(paused.candidate.ok,'observed paused native candidate must be writable: '+paused.candidate.reason);
   await p.reload({waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>document.getElementById('loading')?.hidden===true&&window.__LifeSimWorldReadQA?.status().ready,null,{timeout:110000});
   const reloaded=await capture('cold-reload');assert.deepEqual(JSON.parse(reloaded.rootBytes),after,'cold reload retains complete using/clock/queue/finance root');
   assert.deepEqual(row.errors,[]);row.walking=walking;row.using=using;row.gameMinutes=after.minutes-before.minutes;assert.ok(row.gameMinutes<=90,'bounded current arrival, not hours of wall-clock polling');row.status='PASS';
   console.log('FURNITURE_CROWD_CURRENT_PASS',JSON.stringify({moves,walking,using,minutes:row.gameMinutes,frames:row.frames.length,legacyRepair:false}));
  }catch(e){row.status='FAIL';row.failure=String(e.stack||e);row.live=await read().catch(()=>null);await p.screenshot({path:`${out}/crowd-${moves}-failure.png`}).catch(()=>{});throw e;}
  finally{await context.close();writeFileSync(`${out}/crowd-report.json`,JSON.stringify(report,null,2));}
 }
}finally{await browser.close();}
