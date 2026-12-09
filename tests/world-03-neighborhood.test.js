import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {savedResidentActor,snapshotIndependentHousehold} from '../src/resident-registry.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,acquireSaveLease,releaseSaveLease} from '../src/city/persistence-session.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {createNeighborhoodTopology,neighborhoodProjection,NEIGHBORHOOD_ART} from '../src/city/neighborhood-content.js';
import {createNeighborhoodScene} from '../src/city/neighborhood-scene.js';
import {createMapViewport} from '../src/city/neighborhood-map.js';
import {fourResidentFixture} from './world-03-four-fixture.mjs';
import {catalogSnapshot} from '../src/city/catalog.js';
import {createSpatialGeometry,positionInSpatialPlace,spatialPositionToCity} from '../src/city/spatial.js';
import {previewNativeDestination,requireDurableTravelHandoffs,prepareNativeTravelHandoff,validateSpatialRuntime} from '../src/city/spatial-runtime.js';

const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const top=ok(createNeighborhoodTopology()),home=top.mapping.lotId;
const a=(r,id='alex')=>savedResidentActor(r,id);
async function fixture(t,seed=loadHousehold(copy(newHousehold('2026-11-21')))){
 setHouseholdAutonomy(seed,false);
 const data=new Map([['source',JSON.stringify(seed)]]);let fault=false;
 const storage={getItem:k=>data.get(k)??null,setItem(k,v){
  assert.equal(k,'bound');if(fault)throw Object.assign(Error('quota'),{name:'QuotaExceededError'});data.set(k,v);
 }};
 const lease=(await acquireSaveLease({request:(_n,_o,fn)=>fn({name:'bound'})},'bound')).lease;
 t.after(()=>releaseSaveLease(lease));
 const native=openIndependentStorageSession(storage,'source','bound');assert.equal(native.status,'ready',native.reason);
 const capture=ok(captureCityMigration(storage,{...top,sourceKey:'source',key:'bound',lease,expectedRuntimeRoot:native.root}));
 ok(commitCityMigration(ok(prepareCityMigration(capture.capture)).proposal,{expectedRuntimeRoot:native.root}));
 const open=()=>{const s=openIndependentStorageSession(storage,'source','bound',{...top,lease});assert.equal(s.status,'ready',s.reason);return s;};
 const session=open();return {session,open,storage,fault:v=>fault=v};
}
function tick(root){
 const owner=captureNativeEffectOwner(root,top);assert.ok(owner);
 advanceHouseholdRuntime(root,.3,null,owner);
}
function enqueue(s,lot,ids=['alex']){
 const r=ok(previewNativeDestination(s.root,lot,ids));
 ok(s.travelCommand(s.root,{type:'enqueue',request:r.request}));
 return r;
}
function cross(s,id){
 const root=s.root,person=a(root,id),before=ok(spatialPositionToCity(top.spatial,person.place,person.position)).point;
 const stage=ok(prepareNativeTravelHandoff(root,id));ok(s.commitTravelHandoff(root,stage.token));
 assert.deepEqual(person.place,stage.place);
 const after=ok(spatialPositionToCity(top.spatial,person.place,person.position)).point;
 assert.ok(Math.hypot(before.x-after.x,before.z-after.z)<1e-5,'no physical teleport');
}
function walk(s,lot,ids=['alex']){
 let crossings=0;
 for(let i=0;i<2600;i++){
  tick(s.root);
  for(const id of ids)if(a(s.root,id).event==='Ожидает подтверждения перехода'){cross(s,id);crossings++;}
  if(ids.every(id=>a(s.root,id).place.lotId===lot&&!a(s.root,id).action))return crossings;
 }
 assert.fail('route did not finish: '+JSON.stringify(ids.map(id=>a(s.root,id))));
}
test('WORLD-03 C exact original home and shared geometry for three destinations',()=>{
 const original=ok(catalogSnapshot(top.legacyCatalog)).value,expanded=ok(catalogSnapshot(top.catalog)).value;
 assert.deepEqual(expanded.lots.find(x=>x.id===home),original.lots[0]);
 assert.deepEqual(expanded.legacyMappings,original.legacyMappings);
 const view=neighborhoodProjection(top);assert.equal(view.lots.length,4);assert.equal(view.homeId,home);
 assert.equal(view.lots.filter(l=>l.style==='interior').length,1);
 for(const l of view.lots.filter(x=>x.style==='courtyard')){
  assert.equal(positionInSpatialPlace(top.spatial,{kind:'lot',lotId:l.id},{x:0,z:1}),false,'closed facade');
  assert.equal(positionInSpatialPlace(top.spatial,{kind:'lot',lotId:l.id},{x:0,z:-4}),true);
 }
 const malformed=copy(top.spatial);malformed.lotAccess.find(x=>x.lotId==='birch-court').walkArea.maxZ=-5;
 assert.equal(createSpatialGeometry(top.catalog,malformed).ok,false);
 assert.equal(view.corridors.length,top.spatial.corridors.length);
});
test('WORLD-03 C real home A* routes, confirmed zero-distance handoffs, quota and reload',async t=>{
 const f=await fixture(t),s=f.session,r=s.root;
 const start=copy(snapshotIndependentHousehold(r));
 for(const lot of NEIGHBORHOOD_ART){
  const preview=ok(previewNativeDestination(r,lot.id,['alex','mira']));
  assert.equal(preview.request.participants.length,2);
  assert.notDeepEqual(preview.request.participants[0].arrivalPoint,preview.request.participants[1].arrivalPoint);
 }
 assert.deepEqual(snapshotIndependentHousehold(r),start,'preview is read-only');
 assert.equal(requireDurableTravelHandoffs(r),true);
 enqueue(s,'sage-cottage');
 for(let i=0;i<600&&a(r).event!=='Ожидает подтверждения перехода';i++)tick(r);
 assert.equal(a(r).place.lotId,home);
 const token=ok(prepareNativeTravelHandoff(r,'alex')).token;
 const state=copy(snapshotIndependentHousehold(r)),bytes=f.storage.getItem('bound');
 f.fault(true);assert.equal(s.commitTravelHandoff(r,token).ok,false);
 assert.deepEqual(snapshotIndependentHousehold(r),state);assert.equal(f.storage.getItem('bound'),bytes);
 f.fault(false);assert.equal(s.commitTravelHandoff(r,token).ok,false,'consumed token');
 cross(s,'alex');assert.equal(a(r).place.kind,'street');
 assert.deepEqual(snapshotIndependentHousehold(f.open().root),snapshotIndependentHousehold(r));
 assert.ok(walk(s,'sage-cottage')>=1);assert.equal(a(r,'mira').place.lotId,home);
 enqueue(s,home);assert.ok(walk(s,home)>=2);assert.ok(validateSpatialRuntime(r,{physical:true}));
 ok(s.write());assert.deepEqual(snapshotIndependentHousehold(f.open().root),snapshotIndependentHousehold(r));
});
test('WORLD-03 C other forecourts and group travel stay in allowed space',async t=>{
 const f=await fixture(t),s=f.session;requireDurableTravelHandoffs(s.root);
 enqueue(s,'sun-court',['alex','mira']);assert.equal(walk(s,'sun-court',['alex','mira']),4);
 assert.ok(validateSpatialRuntime(s.root,{physical:true}));
 enqueue(s,'birch-court',['alex','mira']);assert.equal(walk(s,'birch-court',['alex','mira']),4);
 assert.ok(validateSpatialRuntime(s.root,{physical:true}));
});
test('WORLD-03 C four admitted residents and overlapping independent routes preserve native physical ownership',async t=>{
 const seed=fourResidentFixture(),f=await fixture(t,seed.root),s=f.session,r=s.root,ids=seed.ids;
 assert.equal(requireDurableTravelHandoffs(r),true);
 const original=f.storage.getItem('source');
 const at=id=>ok(spatialPositionToCity(top.spatial,a(r,id).place,a(r,id).position)).point;
 function complete(assignments,{overlap=false}={}){
  let simultaneous=false;
  for(let i=0;i<2600;i++){
   const before=Object.fromEntries(ids.map(id=>[id,at(id)])),minute=r.minutes;
   tick(r);
   for(const id of ids)if(a(r,id).event==='Ожидает подтверждения перехода')cross(s,id);
   assert.ok(Math.abs(r.minutes-minute-.3)<1e-8,'one native clock');
   for(const id of ids){const p=at(id),q=before[id];assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<=.16501,'bounded walk '+id);}
   assert.ok(validateSpatialRuntime(r,{physical:true}),'physical spatial invariant');
   const groups=new Set(ids.filter(id=>a(r,id).place.kind==='street'&&a(r,id).action?.id==='travel').map(id=>a(r,id).action.travelId));
   if(groups.size===2)simultaneous=true;
   if(Object.entries(assignments).every(([id,lot])=>a(r,id).place.lotId===lot&&!a(r,id).action)){
    if(overlap)assert.ok(simultaneous,'both independent travel groups occupied the road together');
    return;
   }
  }
  assert.fail('four-person route did not finish: '+JSON.stringify(ids.map(id=>({id,place:a(r,id).place,position:a(r,id).position,action:a(r,id).action,event:a(r,id).event}))));
 }
 const first=enqueue(s,'sun-court',ids);
 assert.equal(first.request.participants.length,4);
 complete(Object.fromEntries(ids.map(id=>[id,'sun-court'])));
 for(const p of first.request.participants)assert.deepEqual(a(r,p.residentId).position,p.arrivalPoint);
 const left=ids.slice(0,2),right=ids.slice(2);
 const aRoute=enqueue(s,'sage-cottage',left),bRoute=enqueue(s,'birch-court',right);
 assert.equal(Object.keys(r.travelGroups.byId).length,2);
 const aEdges=new Set(aRoute.routes.flatMap(x=>x.edgeIds));
 assert.ok(bRoute.routes.some(x=>x.edgeIds.some(e=>aEdges.has(e))),'shared directed road segments');
 complete(Object.fromEntries([...left.map(id=>[id,'sage-cottage']),...right.map(id=>[id,'birch-court'])]),{overlap:true});
 assert.equal(Object.keys(r.travelGroups.byId).length,0);
 ok(s.write());assert.deepEqual(snapshotIndependentHousehold(f.open().root),snapshotIndependentHousehold(r));
 assert.equal(f.storage.getItem('source'),original);
});
test('WORLD-03 C viewport distinguishes tap, drag, pinch, cancellation',()=>{
 const v=createMapViewport(neighborhoodProjection(top).bounds),initial=v.view,rect={left:0,top:0,width:390,height:320};
 assert.ok(v.begin(1,100,100,rect));assert.equal(v.end(1),true);
 v.begin(1,100,100,rect);assert.ok(v.move(1,160,130));assert.equal(v.end(1),false);
 v.reset();v.begin(1,100,100,rect);v.begin(2,200,100,rect);v.move(2,260,100);
 assert.ok(v.view.width<initial.width);assert.equal(v.end(2),false);assert.equal(v.end(1),false);
 v.begin(3,10,10,rect);assert.equal(v.end(3,{cancel:true}),false);assert.equal(v.count,0);
 v.reset();assert.deepEqual(v.view,initial);
});
test('WORLD-03 C scene generation and resource ownership (mock engine lifecycle)',()=>{
 let destroyedMaterials=0;
 class Entity{
  constructor(name){this.name=name;this.children=[];this.enabled=true;this.destroyed=false;}
  addChild(e){e.parent=this;this.children.push(e);}
  addComponent(){}setLocalPosition(){}setLocalScale(){}setLocalEulerAngles(){}
  destroy(){if(this.destroyed)throw Error('double destroy');this.destroyed=true;
   for(const c of [...this.children])c.destroy();if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
 }
 class StandardMaterial{update(){}destroy(){destroyedMaterials++;}}
 class Color{fromString(){return this;}}
 const app={root:new Entity('app')},native=new Entity('native home');app.root.addChild(native);
 const scene=createNeighborhoodScene({pc:{Entity,StandardMaterial,Color},app,topology:top});
 const street={kind:'street'},inside={kind:'lot',lotId:'sage-cottage'},house={kind:'lot',lotId:home};
 ok(scene.prepare(street));const stale=ok(scene.prepare(inside));
 assert.equal(scene.status().interiors,1);const newer=ok(scene.prepare(house));
 assert.equal(scene.status().interiors,0);assert.equal(scene.activate(stale.token,inside),false);
 assert.equal(scene.activate(newer.token,house),true);
 const ready=ok(scene.prepare(inside));assert.equal(scene.activate(ready.token,street),false);
 assert.equal(scene.activate(ready.token,inside),true);assert.equal(scene.status().interiors,1);
 const back=ok(scene.prepare(house));assert.equal(scene.activate(back.token,house),true);
 assert.equal(scene.status().interiors,0);const materials=scene.status().materials;
 scene.dispose();assert.equal(destroyedMaterials,materials);assert.deepEqual(app.root.children,[native]);
 assert.equal(native.destroyed,false);
});

test('WORLD-03 C failed component creation and post-commit activation dispose only scene-owned resources',()=>{
 let failBuild=false,failEnable=false,failed=null,materials=0;
 class Entity{
  constructor(name){this.name=name;this.children=[];this._enabled=true;this.destroyed=false;this.parent=null;}
  get enabled(){return this._enabled;}
  set enabled(v){this._enabled=v;if(v&&failEnable&&this.name==='WORLD03 empty interior sage-cottage'){failEnable=false;throw Error('activation failed after enable');}}
  addChild(e){e.parent=this;this.children.push(e);}
  addComponent(){this.render={};if(failBuild&&this.name==='Oak floor'){failed=this;throw Error('component creation failed after allocation');}}
  setLocalPosition(){}setLocalScale(){}setLocalEulerAngles(){}
  destroy(){if(this.destroyed)throw Error('double destroy');this.destroyed=true;
   for(const c of [...this.children])c.destroy();
   if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);
   this.parent=null;this.render=null;
  }
 }
 class StandardMaterial{constructor(){materials++;}update(){}destroy(){materials--;}}
 class Color{fromString(){return this;}}
 const app={root:new Entity('app')},native=new Entity('native home');app.root.addChild(native);
 const scene=createNeighborhoodScene({pc:{Entity,StandardMaterial,Color},app,topology:top});
 const street={kind:'street'},inside={kind:'lot',lotId:'sage-cottage'};
 ok(scene.prepare(street));const st=ok(scene.prepare(street));assert.ok(scene.activate(st.token,street));
 failBuild=true;assert.equal(scene.prepare(inside).ok,false);
 assert.ok(failed?.destroyed&&!failed.render&&!failed.parent);
 assert.equal(scene.status().key,'street');assert.equal(scene.status().staged,null);
 assert.equal(scene.status().interiors,0);assert.equal(scene.status().ownedRoots,1);
 assert.equal(scene.status().cleanupErrors,0);assert.equal(scene.status().disposed,false);
 failBuild=false;const next=ok(scene.prepare(inside));
 failEnable=true;assert.equal(scene.activate(next.token,inside),false);
 assert.equal(scene.status().disposed,true);assert.equal(scene.status().key,null);assert.equal(scene.status().staged,null);
 assert.equal(scene.status().ownedRoots,0);assert.equal(scene.status().materials,0);
 assert.equal(scene.status().cleanupErrors,0);assert.equal(materials,0);
 assert.deepEqual(app.root.children,[native]);assert.equal(native.destroyed,false);
 assert.equal(scene.prepare(inside).ok,false);scene.dispose();assert.equal(materials,0);
});
