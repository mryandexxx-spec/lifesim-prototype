import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes,upgradeIndependentCheckpointForTravel} from '../src/independent-migration-stage.js';
import {snapshotIndependentHousehold,savedResidentActor} from '../src/resident-registry.js';
import {setIndependentHouseholdControls,residentIdsForSimulation,cancelAdditionalResidentAction} from '../src/resident-activity-runtime.js';
import {createLegacyLocalOwnerTopology} from '../src/city/live-owner-read.js';
import {catalogSnapshot,createCityCatalog} from '../src/city/catalog.js';
import {createSpatialGeometry,spatialPositionToCity} from '../src/city/spatial.js';
import {residentAtHome,spatialContext} from '../src/city/spatial-context.js';
import {validateSpatialRuntime} from '../src/city/spatial-runtime.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,createCityNewGameSeed,acquireSaveLease,releaseSaveLease,readPortableCityBackup} from '../src/city/persistence-session.js';
import {parseCityEnvelope,upgradeCityEnvelopeForTravel} from '../src/city/persisted-state.js';
import {enqueueAction,pendingActions} from '../src/action-queue.js';
import {nearestWalkable,findPath} from '../src/navigation.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {NEED_DECAY_PER_MINUTE} from '../src/need-balance.js';
import {captureEconomyIntent} from '../src/city/economy-owner.js';
import {homeMarketListing} from '../src/marketplace-home.js';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {nextCareerShift} from '../src/career-scheduler.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const actor=(r,id='alex')=>savedResidentActor(r,id);
const snapshot=snapshotIndependentHousehold;
const xy=(x,z)=>({x,z}),tr=(x,z,yaw=0)=>({x,z,yaw});
function geometry(root){
 const old=ok(createLegacyLocalOwnerTopology()),raw=copy(ok(catalogSnapshot(old.catalog)).value);
 const home=raw.lots[0],district=home.districtId,gate=nearestWalkable(xy(-.65,3.45),root.world);
 assert.ok(gate&&findPath(actor(root).position,gate,root.world));
 raw.revision=2;
 raw.districts.push({id:'d-preview',nameKey:'d-preview',transform:tr(30,10,Math.PI/2),available:true});
 raw.lots.push({id:'preview',districtId:'d-preview',addressKey:'preview',kind:'residential',transform:tr(4,0,Math.PI/2),bounds:{minX:-3,maxX:3,minZ:-3,maxZ:3},step:.5,available:true,manifestId:'preview'});
 raw.portals.push({id:'p-home',lotId:home.id,point:gate},{id:'p-out',districtId:district,point:gate},{id:'p-preview',lotId:'preview',point:xy(1,0)});
 raw.edges.push({id:'e-exit',from:'p-home',to:'p-out',cost:0,enabled:true},{id:'e-road',from:'p-out',to:'p-preview',cost:5,enabled:true},{id:'e-back',from:'p-preview',to:'p-out',cost:5,enabled:true},{id:'e-return',from:'p-out',to:'p-home',cost:0,enabled:true});
 const catalog=ok(createCityCatalog(raw)).catalog,road=[gate,xy(gate.x,14),xy(29,14)];
 const spatial=ok(createSpatialGeometry(catalog,{schema:1,revision:2,lotAccess:[{lotId:home.id,access:'home'},{lotId:'preview',access:'preview'}],
 corridors:[{edgeId:'e-exit',kind:'threshold'},{edgeId:'e-return',kind:'threshold'},{edgeId:'e-road',kind:'walk',halfWidth:1,points:road},{edgeId:'e-back',kind:'walk',halfWidth:1,points:[...road].reverse()}]})).spatial;
 return {old,top:{ok:true,catalog,mapping:old.mapping,legacyCatalog:old.catalog,spatial},gate};
}
function memory(source=null){
 const map=new Map(source===null?[]:[['source',source]]);
 let fault=null,writes=0;
 const storage={getItem:k=>map.get(k)??null,setItem(k,v){
  assert.equal(k,'bound');writes++;
  if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
  map.set(k,v);
  if(fault==='uncertain')throw Error('interrupted after write');
 }};
 return {storage,map,setFault:x=>fault=x,writes:()=>writes};
}
function initial(){const r=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(r,false);return r;}
function open(f,top){const s=openIndependentStorageSession(f.storage,'source','bound',{...top,lease:f.lease});assert.equal(s.status,'ready',s.reason);return s;}
function capture(f,top,root,extra={}){
 return captureCityMigration(f.storage,{...top,sourceKey:'source',key:'bound',lease:f.lease,expectedRuntimeRoot:root,...extra});
}
function proposal(f,top,root,extra={}){return ok(prepareCityMigration(ok(capture(f,top,root,extra)).capture)).proposal;}
function migrate(f,top,root,extra={}){return commitCityMigration(proposal(f,top,root,extra),{expectedRuntimeRoot:root});}
async function fixture(t,{employed=false}={}){
 const seed=initial();if(employed)seed.careerSystem=ok(acceptCareerOffer(seed,'alex','editorial')).careerSystem;
 const source=JSON.stringify(seed),f=memory(source);
 f.lease=(await acquireSaveLease({request:(_n,_o,fn)=>fn({name:'bound'})},'bound')).lease;
 assert.ok(f.lease);t.after(()=>releaseSaveLease(f.lease));
 const native=openIndependentStorageSession(f.storage,'source','bound');
 assert.equal(native.status,'ready',native.reason);
 Object.assign(f,geometry(native.root));
 ok(migrate(f,f.old,native.root));f.v1=open(f,f.old);
 return f;
}
function upgrade(f){ok(migrate(f,f.top,f.v1.root));f.v2=open(f,f.top);return f.v2;}
const request=(to='p-preview',point=xy(-1,-1),id='alex')=>({toPortalId:to,participants:[{residentId:id,arrivalPoint:point}]});
function enqueue(s,req=request()){return ok(s.travelCommand(s.root,{type:'enqueue',request:req})).travelId;}
function tick(root,top,minutes=.3){const token=captureNativeEffectOwner(root,top);assert.ok(token);return advanceHouseholdRuntime(root,minutes,null,token);}
function strip(layout){const p=copy(layout);p.schema=1;delete p.shared.travelGroups;p.shared.actionQueues.schema=1;delete p.shared.actionQueues.homeLotId;for(const x of Object.values(p.people))delete x.actor.place;return p;}
function city(f){return ok(parseCityEnvelope(f.storage.getItem('bound'),f.top.catalog,f.top.mapping,undefined,f.top.spatial));}
test('WORLD-03 current selected city1 -> city2 preserves exact native layout, original source, recovery and lineage',async t=>{
 const f=await fixture(t),r=f.v1.root;
 assert.ok(enqueueAction(r.actionQueues,'mira',{type:'object',actionId:'sofa'}));tick(r,f.old);
 ok(f.v1.write());const prev=JSON.parse(f.storage.getItem('bound')),oldText=f.storage.getItem('bound'),before=snapshot(r),source=f.storage.getItem('source');
 const pure=ok(upgradeCityEnvelopeForTravel(oldText,{...f.top}));assert.deepEqual(strip(pure.layout??pure.parsed.layout),before);
 upgrade(f);const result=city(f);
 assert.deepEqual(strip(snapshot(f.v2.root)),before);assert.deepEqual(result.envelope.recovery,prev.recovery);
 assert.equal(result.envelope.meta.lineageId,prev.meta.lineageId);assert.equal(result.envelope.meta.generation,prev.meta.generation+1);
 assert.equal(f.storage.getItem('source'),source);assert.equal(parseCityEnvelope(f.storage.getItem('bound'),f.top.catalog,f.top.mapping).ok,false);
 assert.equal(f.v1.verify(),false);
 const portable=ok(readPortableCityBackup(oldText,f.top));assert.deepEqual(strip(snapshot(portable.root)),before);
 const malformed=JSON.parse(f.storage.getItem('bound'));malformed.schema=99;
 assert.equal(readPortableCityBackup(JSON.stringify(malformed),f.top).ok,false);
});
test('WORLD-03 cutover quota leaves old bytes; stale proposals cannot overwrite; uncertain write retires old lease generation',async t=>{
 const f=await fixture(t),r=f.v1.root,before=f.storage.getItem('bound');
 f.setFault('quota');assert.equal(migrate(f,f.top,r).ok,false);assert.equal(f.storage.getItem('bound'),before);f.setFault(null);
 const stale=proposal(f,f.top,r);r.minutes+=1;
 assert.equal(commitCityMigration(stale,{expectedRuntimeRoot:r}).ok,false);r.minutes-=1;
 assert.equal(f.storage.getItem('bound'),before);
 f.setFault('uncertain');const result=migrate(f,f.top,r);assert.equal(result.ok,false);assert.equal(result.recoveryRequired,true);
 assert.notEqual(f.storage.getItem('bound'),before);assert.equal(f.v1.verify(),false);f.setFault(null);
 assert.deepEqual(strip(snapshot(open(f,f.top).root)),snapshot(r));
});
test('WORLD-03 native sweep: one clock, home action progresses, real walk, mid-street reload, pause, return and away FIFO',async t=>{
 const f=await fixture(t),old=f.v1.root;
 assert.ok(enqueueAction(old.actionQueues,'mira',{type:'object',actionId:'sofa'}));
 for(let i=0;i<120&&actor(old,'mira').action?.phase!=='using';i++)tick(old,f.old);
 assert.equal(actor(old,'mira').action?.phase,'using');ok(f.v1.write());
 const ref=ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(old)).bytes)).root;
 const s=upgrade(f),r=s.root,identity=actor(r),mira=actor(r,'mira');
 const travelId=enqueue(s);assert.ok(travelId>0);
 let street=false,arrived=false,homeWorked=false;
 const stripActor=a=>{const p=copy(a);delete p.place;return p;};
 for(let i=0;i<650;i++){
  const before=r.minutes,a=actor(r),pos=ok(spatialPositionToCity(f.top.spatial,a.place,a.position)).point,h=a.needs.hunger;
  tick(r,f.top);tick(ref,f.old);
  assert.ok(Math.abs(r.minutes-before-.3)<1e-8);
  assert.equal(actor(r),identity);assert.equal(actor(r,'mira'),mira);
  const next=ok(spatialPositionToCity(f.top.spatial,a.place,a.position)).point;
  assert.ok(Math.hypot(next.x-pos.x,next.z-pos.z)<=.16501,'bounded native walk');
  assert.ok(Math.abs(a.needs.hunger-Math.max(0,h-.3*NEED_DECAY_PER_MINUTE.hunger))<1e-7,'one need decrement');
  assert.deepEqual(stripActor(mira),actor(ref,'mira'),'home actor unchanged by travel');
  assert.deepEqual(r.shop,ref.shop);assert.deepEqual(r.world,ref.world);
  if(mira.action)homeWorked=true;
  if(a.place.kind==='street'&&!street){
   street=true;assert.equal(cancelAdditionalResidentAction(r,'alex'),false);ok(s.write());
   assert.deepEqual(snapshot(open(f,f.top).root),snapshot(r));
   const bytes=ok(prepareIndependentCheckpointWrite(r)).bytes;
   assert.equal(restoreIndependentCheckpointBytes(bytes).ok,false);
   assert.deepEqual(snapshot(ok(restoreIndependentCheckpointBytes(bytes,{spatial:f.top.spatial})).root),snapshot(r));
   const malformed=JSON.parse(bytes);malformed.layout.people.alex.actor.place.edgeId='nonexistent';
   assert.equal(restoreIndependentCheckpointBytes(JSON.stringify(malformed),{spatial:f.top.spatial}).ok,false);
   setIndependentHouseholdControls(r,{paused:true});const paused=snapshot(r);tick(r,f.top,3);assert.deepEqual(snapshot(r),paused);
   setIndependentHouseholdControls(r,{paused:false});
  }
  if(a.place.lotId==='preview'&&!a.action){arrived=true;break;}
 }
 assert.ok(street&&arrived&&homeWorked);assert.deepEqual(identity.position,xy(-1,-1));assert.equal(residentAtHome(r,'alex'),false);assert.ok(validateSpatialRuntime(r,{physical:true}));
 const head=enqueueAction(r.actionQueues,'alex',{type:'object',actionId:'sofa'});assert.ok(head);
 tick(r,f.top);assert.equal(identity.action,null);assert.equal(pendingActions(r.actionQueues,'alex')[0].seq,head.seq);
 enqueue(s,request('p-home',f.gate));tick(r,f.top);assert.equal(identity.action,null,'ordinary FIFO head is not silently discarded');
 ok(s.travelCommand(r,{type:'park-home-head',residentId:'alex',seq:head.seq}));
 for(let i=0;i<650&&!residentAtHome(r,'alex');i++)tick(r,f.top);
 assert.ok(residentAtHome(r,'alex'));ok(s.write());assert.deepEqual(snapshot(open(f,f.top).root),snapshot(r));
});
test('WORLD-03 guarded travel commands do not adopt unconfirmed proposals',async t=>{
 const f=await fixture(t),s=upgrade(f),root=s.root,baseline=snapshot(root),old=f.storage.getItem('bound');
 f.setFault('quota');assert.equal(s.travelCommand(root,{type:'enqueue',request:request()}).ok,false);
 assert.deepEqual(snapshot(root),baseline);assert.equal(f.storage.getItem('bound'),old);
 f.setFault(null);const id=enqueue(s);tick(root,f.top);
 const position=copy(actor(root).position);ok(s.travelCommand(root,{type:'cancel',travelId:id}));
 assert.deepEqual(actor(root).position,position);assert.equal(actor(root).action,null);
 const before=snapshot(root);f.setFault('uncertain');assert.equal(s.travelCommand(root,{type:'enqueue',request:request()}).ok,false);
 assert.deepEqual(snapshot(root),before);assert.equal(s.verify(),false);
 f.setFault(null);const reopened=open(f,f.top);assert.equal(pendingActions(reopened.root.actionQueues,'alex').filter(x=>x.type==='travel').length,1);
});
test('WORLD-03 fresh seed starts in trusted home without writing source',async t=>{
 const f=memory(),seed=createCityNewGameSeed('2026-11-21');
 const native=initial(),g=geometry(native);Object.assign(f,g);
 f.lease=(await acquireSaveLease({request:(_n,_o,fn)=>fn({name:'bound'})},'bound')).lease;t.after(()=>releaseSaveLease(f.lease));
 ok(migrate(f,f.top,seed.root,{newGameSeed:seed.seed}));const s=open(f,f.top);
 assert.ok(spatialContext(s.root));assert.ok(residentIdsForSimulation(s.root).every(id=>residentAtHome(s.root,id)));
 assert.equal(f.storage.getItem('source'),null);
});

test('WORLD-03 paid home order retains address through migration and delivery while buyer is away',async t=>{
 const f=await fixture(t),old=f.v1.root,offer=homeMarketListing().find(x=>x.price<=old.shop.credits);
 assert.ok(offer);
 const buy=(s,top)=>{const r=s.root,token=captureNativeEffectOwner(r,top);return ok(s.checkoutEconomy(r,captureEconomyIntent(r,'alex',top.mapping,{type:'home',itemId:offer.itemId},token),top.mapping));};
 const previous=buy(f.v1,f.old),priorOrder=copy(old.homeMarket.orders[0]),balance=old.shop.credits;
 const s=upgrade(f),r=s.root;assert.deepEqual(r.homeMarket.orders[0],priorOrder);assert.equal(r.shop.credits,balance);
 enqueue(s);for(let i=0;i<650&&(residentAtHome(r,'alex')||actor(r).action);i++)tick(r,f.top);
 assert.equal(actor(r).place.lotId,'preview');assert.equal(r.homeMarket.orders.length,0);
 assert.equal(r.world.furniture.instances.filter(x=>x.instanceId===previous.order.instanceId&&x.location==='storage').length,1);
 const tx=buy(s,f.top),after=r.shop.credits,order=copy(r.homeMarket.orders[0]);
 assert.equal(after,balance-offer.price);assert.equal(order.ownedEffect.lotId,f.top.mapping.lotId);
 assert.equal(captureEconomyIntent(r,'alex',f.top.mapping,{type:'ready',channel:'fridge',itemId:'anything'},captureNativeEffectOwner(r,f.top)),null);
 for(let i=0;i<100&&r.homeMarket.orders.length;i++)tick(r,f.top);
 assert.equal(r.homeMarket.orders.length,0);assert.equal(r.shop.credits,after);
 assert.equal(r.world.furniture.instances.filter(x=>x.instanceId===tx.order.instanceId&&x.location==='storage').length,1);
 assert.equal(r.financialHistory.entries.filter(e=>e.id===tx.entry.id).length,1);
 ok(s.write());const reloaded=open(f,f.top).root;tick(reloaded,f.top);
 assert.equal(reloaded.shop.credits,after);assert.equal(reloaded.world.furniture.instances.filter(x=>x.instanceId===tx.order.instanceId).length,1);
});
test('WORLD-03 work preempts active travel without relocation and waiting needs do not tick',async t=>{
 const f=await fixture(t,{employed:true}),s=upgrade(f),r=s.root,a=actor(r);
 const shift=nextCareerShift(r.calendar,r.careerSystem.byResident.alex,r.minutes);
 assert.ok(shift&&shift.start>r.minutes+80);
 while(r.minutes<shift.start-74)tick(r,f.top,Math.min(10,shift.start-74-r.minutes));
 const id=enqueue(s);
 let stopped=false,street=false;
 for(let i=0;i<100;i++){
  const before=copy(a.position),place=copy(a.place),needs=copy(a.needs);
  tick(r,f.top);
  if(a.place.kind==='street')street=true;
  const phase=r.careerSystem.byResident.alex.currentShift?.phase;
  if(phase==='waiting'){
   assert.deepEqual(a.position,before);assert.deepEqual(a.place,place);assert.deepEqual(a.needs,needs);
   assert.equal(a.action,null);const queued=pendingActions(r.actionQueues,'alex').filter(x=>x.type==='travel');
   assert.equal(queued.length,1);assert.notEqual(queued[0].travelId,id);
   assert.equal(r.travelGroups.byId[queued[0].travelId].toPortalId,'p-preview');stopped=true;break;
  }
 }
 assert.ok(street&&stopped);const place=copy(a.place),position=copy(a.position),needs=copy(a.needs);
 for(let i=0;i<3;i++)tick(r,f.top);
 assert.deepEqual(a.needs,needs);assert.deepEqual(a.place,place);assert.deepEqual(a.position,position);
 ok(s.write());assert.deepEqual(snapshot(open(f,f.top).root),snapshot(r));
});
