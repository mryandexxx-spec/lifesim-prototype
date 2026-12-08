/** WORLD-04 B2c.1: actual compact-lot geometry, never a playable save. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILD_LOT,BUILD_STEP,STARTER_SHELL,newConstructionWorld,restoreConstructionWorld,restoreCompactConstructionWorld,
 createCompactConstructionProfile,newCompactConstructionWorld,constructionBounds,constructionContains,constructionWallAt,
 constructionParcelBounds,constructionWallSegments,isCompactConstruction,proposeConstructionEdit} from '../src/construction.js';
import {newOutdoorsWorld,lotSurfaceAt} from '../src/lot-surface.js';
import {isWalkable,findPath,isClearLine} from '../src/navigation.js';
import {newFurnitureWorld,restoreFurnitureWorld,furnitureActionApproach} from '../src/furniture-catalog.js';
import {proposeFurnitureMove} from '../src/furniture-layout.js';
import {createNeighborhoodTopology,neighborhoodResidencePlan,neighborhoodProjection} from '../src/city/neighborhood-content.js';
import {getLot,catalogSnapshot,createCityCatalog,resolveLegacyLot,localToCity} from '../src/city/catalog.js';
import {spatialLotPortals,createSpatialGeometry,canEnterSpatialLot} from '../src/city/spatial.js';
import {createCompactResidentialGeometry,createProspectiveResidentialGeometry,createCompactResidentialWorld,restoreCompactResidentialWorld,compactNativeLotView,nativeLotView} from '../src/city/native-lot.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const reject=(x,reason)=>{assert.equal(x?.ok,false);if(reason)assert.equal(x.reason,reason);};
const top=ok(createNeighborhoodTopology()),lotId='sage-cottage',legacyId=top.mapping.lotId;
const profile=()=>ok(createCompactResidentialGeometry(top,lotId)).geometry;
const worldFor=g=>{const made=createCompactResidentialWorld(g);assert.equal(made.ok,true,g.lotId+': '+made.reason);return made.world;};
const p=(x,z)=>({x,z});
function chair(x=0,z=0){
 return {instanceId:'compact-chair-1',prefabId:'chair',x,z,yaw:0,location:'home'};
}
test('WORLD-04 B2c.1 actual Sage Cottage uses catalog footprint and authored interior without legacy floor or furniture',()=>{
 const geometry=profile(),world=worldFor(geometry),c=world.construction,lot=getLot(top.catalog,lotId);
 assert.deepEqual(geometry.bounds,lot.bounds);
 assert.deepEqual(c.lot,{minX:-8,maxX:8,minZ:-6,maxZ:6});
 assert.equal(geometry.step,BUILD_STEP);assert.equal(c.schema,2);assert.equal(c.legacy,false);
 assert.equal(geometry.access,'preview');assert.equal(canEnterSpatialLot(top.spatial,lotId),true);
 assert.equal(ok(resolveLegacyLot(top.catalog,1)).lot.id,legacyId);
 assert.deepEqual(constructionBounds(c),{minX:-5,maxX:5,minZ:-5.5,maxZ:4.5});
 assert.equal(c.floorCells.length,400);
 assert.ok(c.floorCells.every(key=>{const [i,j]=key.split(',').map(Number);return i>=-10&&i<10&&j>=-11&&j<9;}));
 assert.deepEqual(c.starterSolidSides,['east','south']);
 assert.equal(c.openings.length,2);
 assert.equal(world.furniture.instances.length,0);assert.deepEqual(world.outdoors,newOutdoorsWorld());
 assert.ok(Object.isFrozen(world)&&Object.isFrozen(c.floorCells));
 assert.ok(isCompactConstruction(c));assert.deepEqual(constructionParcelBounds(c),lot.bounds);
 assert.equal(constructionContains(c,0,0),true);assert.equal(constructionContains(c,12,0),false);
 assert.equal(constructionContains(c,6,0),false);
 assert.equal(lotSurfaceAt(world,6,0).kind,'yard');assert.equal(lotSurfaceAt(world,12,0).kind,'outside');
 assert.ok(constructionWallSegments(c).every(w=>w.i>=-10&&w.i<=10&&w.j>=-11&&w.j<=9));
 const restored=ok(restoreCompactResidentialWorld(copy(world),geometry)).world;
 assert.deepEqual(restored,world);assert.ok(isCompactConstruction(restored.construction));
 assert.throws(()=>restoreConstructionWorld(copy(c)),/compact-construction-profile-required/);
 assert.equal(nativeLotView(top.catalog,lotId,world),null,'legacy lot adapter must not claim compact authority');
 reject(proposeConstructionEdit(c,{type:'add-floor',from:p(0,0),to:p(1,1)}),'compact-construction-edit-pending');
});
test('WORLD-04 B2c.1 real gates, walls and A* use compact bounds; external starts and foreign targets are denied',()=>{
 const geometry=profile(),world=worldFor(geometry),view=compactNativeLotView(geometry,world);
 assert.ok(view);const gates=spatialLotPortals(top.spatial,lotId);
 assert.equal(gates.length,2);
 for(const gate of gates){
  assert.ok(isWalkable(gate.point.x,gate.point.z,world));
  assert.ok(isClearLine(gate.point,p(gate.point.x,-5.7),world),'real door aperture');
  const route=view.localRoute(gate.point,p(0,0));assert.ok(route?.length);
  assert.deepEqual(route.at(-1),p(0,0));
 }
 assert.equal(constructionWallAt(world,0,-5.5),true);
 assert.equal(constructionWallAt(world,5,0),true);
 assert.equal(constructionWallAt(world,0,4.5),true);
 assert.equal(isWalkable(8,0,world),false);assert.equal(isWalkable(12,0,world),false);
 assert.equal(view.localRoute(p(12,0),p(0,0)),null);
 assert.equal(view.localRoute(p(0,0),p(12,0)),null);
 // The authored front setback is only .5 m, less than the swept
 // clearance of a body around a closed wall. Side-yard circulation is
 // not qualified as an accessible home yet; do not invent a shortcut.
 assert.equal(view.localRoute(p(-6,0),p(0,0)),null);
 const a=ok(localToCity(top.catalog,lotId,gates[0].point)).point,b=ok(localToCity(top.catalog,lotId,p(0,0))).point;
 const city=view.cityRoute(a,b);assert.ok(city?.length);assert.deepEqual(city.at(-1),b);
 assert.equal(view.cityRoute(ok(localToCity(top.catalog,legacyId,p(0,0))).point,b),null);
 assert.equal(view.target({lotId:legacyId,kind:'furniture',id:'compact-chair-1'}),null);
});
test('WORLD-04 B2c.1 native furniture placement and interaction operate in compact room; no legacy snapping or overlap',()=>{
 const geometry=profile(),raw=copy(worldFor(geometry));raw.furniture.instances=[chair()];
 const world=ok(restoreCompactResidentialWorld(raw,geometry)).world,view=compactNativeLotView(geometry,world);
 const approach=furnitureActionApproach(world,'seat','compact-chair-1');
 assert.ok(approach&&isWalkable(approach.x,approach.z,world));
 assert.ok(view.localRoute(spatialLotPortals(top.spatial,lotId)[0].point,approach));
 assert.equal(isWalkable(0,0,world),false);
 assert.equal(isClearLine(p(-2,0),p(2,0),world),false);
 const detour=view.localRoute(p(-2,0),p(2,0));
 assert.ok(detour?.length>1,'native A* must go around the chair');
 assert.ok(detour.every((q,i)=>isClearLine(i?detour[i-1]:p(-2,0),q,world)));
 assert.ok(detour.every(q=>q.x>=-8&&q.x<=8&&q.z>=-6&&q.z<=6));
 assert.deepEqual(view.target({lotId,kind:'furniture',id:'compact-chair-1'}),{lotId,kind:'furniture',id:'compact-chair-1',x:0,z:0});
 assert.equal(view.target({lotId:legacyId,kind:'furniture',id:'compact-chair-1'}),null);
 const moved=ok(proposeFurnitureMove(world.furniture,'compact-chair-1',{x:2,z:1,yaw:90},{construction:world.construction,outdoors:world.outdoors}));
 const next=ok(restoreCompactResidentialWorld({...copy(world),furniture:moved.world},geometry)).world;
 assert.deepEqual(next.furniture.instances[0],{...chair(2,1),yaw:90});
 assert.equal(world.furniture.instances[0].x,0);
 const overlap=copy(raw);overlap.furniture.instances.push({...chair(),instanceId:'compact-chair-2'});
 reject(restoreCompactResidentialWorld(overlap,geometry),'compact-furniture-collision');
 const outside=copy(raw);outside.furniture.instances[0].x=5.1;
 reject(restoreCompactResidentialWorld(outside,geometry),'compact-furniture-floor');
 const gate=copy(raw);gate.furniture.instances=[{instanceId:'compact-plant-1',prefabId:'plant',x:2.4,z:-4.9,yaw:0,location:'home'}];
 reject(restoreCompactResidentialWorld(gate,geometry),'compact-portal-blocked');
});
test('WORLD-04 B2c.1 strict compact restore refuses raw profile, legacy clone, out-of-lot construction and altered gates',()=>{
 const geometry=profile(),world=worldFor(geometry);
 assert.equal(compactNativeLotView(copy(geometry),world),null);
 assert.equal(compactNativeLotView(geometry,copy(world)),null);
 reject(createCompactResidentialWorld(copy(geometry)),'compact-world-context');
 const unbranded=copy(world);
 assert.equal(constructionParcelBounds(unbranded),null);
 assert.equal(isWalkable(0,0,unbranded),false);assert.equal(findPath(p(0,0),p(1,0),unbranded),null);
 reject(restoreCompactResidentialWorld({construction:newConstructionWorld(),furniture:newFurnitureWorld(),outdoors:newOutdoorsWorld()},geometry),'compact-construction-context');
 for(const edit of [
  x=>{x.construction.lot=copy(BUILD_LOT);},
  x=>{x.construction.legacy=true;},
  x=>{x.construction.floorCells.push('30,0');},
  x=>{x.construction.floorCells.pop();},
  x=>{x.construction.wallEdges.push({id:'h:30,0',axis:'h',i:30,j:0,heightClass:'normal'});},
  x=>{x.construction.starterShell.east=28;},
  x=>{x.construction.starterSolidSides=[];},
  x=>{x.construction.openings=[];},
  x=>{x.outdoors.ground=[{cell:0,kind:'stone'}];}
 ]){
  const bad=copy(world);edit(bad);reject(restoreCompactResidentialWorld(bad,geometry));
 }
 reject(createCompactResidentialGeometry(top,legacyId),'compact-lot-context');
 reject(createCompactResidentialGeometry(top,'birch-court'),'compact-residential-manifest-pending');
 reject(createCompactResidentialGeometry(top,'sun-court'),'compact-residential-manifest-pending');
 reject(createCompactResidentialGeometry({...top,spatial:copy(top.spatial)},lotId),'compact-lot-context');
 const raw=copy(ok(catalogSnapshot(top.catalog)).value);raw.revision++;
 reject(createCompactResidentialGeometry({...top,catalog:ok(createCityCatalog(raw)).catalog},lotId),'compact-lot-context');
});
test('WORLD-04 B2c.1 existing legacy construction and native navigation retain original bytes and wide bounds',()=>{
 const construction=newConstructionWorld(),world={construction,furniture:newFurnitureWorld(),outdoors:newOutdoorsWorld()};
 const bytes=JSON.stringify(construction);
 assert.equal(construction.schema,1);assert.deepEqual(construction.lot,BUILD_LOT);
 assert.deepEqual(construction.starterShell,STARTER_SHELL);
 assert.equal(construction.floorCells.length,684);assert.equal(construction.legacy,true);
 assert.equal(JSON.stringify(restoreConstructionWorld(copy(construction))),bytes);
 assert.deepEqual(constructionParcelBounds(construction),BUILD_LOT);
 assert.ok(isWalkable(12,0,world));assert.equal(lotSurfaceAt(world,12,0).kind,'floor');
 assert.ok(nativeLotView(top.catalog,legacyId,world));assert.equal(isCompactConstruction(world),false);
 const g=profile(),compact=worldFor(g);
 assert.equal(constructionParcelBounds(compact).maxX,8);
 assert.equal(JSON.stringify(construction),bytes);assert.ok(isWalkable(12,0,world));
});


// B2c.2: planned native residence content is separate from unchanged WORLD03
// preview topology. No family, durable record, money or home-access grant.
const realLots=['birch-court','sage-cottage','sun-court'];
function planned(id){return ok(createProspectiveResidentialGeometry(top,id)).geometry;}
test('WORLD-04 B2c.2 three distinct actual parcel plans retain exact preview and legacy mapping',()=>{
 const before=JSON.stringify(neighborhoodProjection(top)),catalog=JSON.stringify(ok(catalogSnapshot(top.catalog)).value),spatial=JSON.stringify(top.spatial);
 const plans=[];
 for(const id of realLots){
  const g=planned(id),w=worldFor(g),view=compactNativeLotView(g,w);
  assert.equal(g.lotId,id);assert.equal(g.purpose,'prospective-residence');assert.equal(g.access,'preview');
  assert.equal(g.residencePlanId,neighborhoodResidencePlan(top,id).id);
  assert.deepEqual(g.bounds,getLot(top.catalog,id).bounds);
  assert.deepEqual(w.construction.lot,g.bounds);assert.equal(w.construction.schema,2);assert.equal(w.construction.legacy,false);
  assert.equal(w.furniture.instances.length,5);assert.equal(view.sites.length,11);
  assert.ok(w.furniture.instances.every(i=>i.instanceId.startsWith('compact-')));
  assert.ok(w.furniture.instances.every(i=>i.location==='home'));
  assert.ok(Object.isFrozen(w)&&Object.isFrozen(view.sites));
  assert.deepEqual(ok(restoreCompactResidentialWorld(copy(w),g)).world,w);
  plans.push(JSON.stringify(g.shell));
 }
 assert.equal(new Set(plans).size,3);
 assert.equal(JSON.stringify(neighborhoodProjection(top)),before);
 assert.equal(JSON.stringify(ok(catalogSnapshot(top.catalog)).value),catalog);assert.equal(JSON.stringify(top.spatial),spatial);
 assert.equal(ok(resolveLegacyLot(top.catalog,1)).lot.id,legacyId);
 assert.equal(worldFor(profile()).construction.floorCells.length,400);
 reject(createCompactResidentialGeometry(top,'birch-court'),'compact-residential-manifest-pending');
 reject(createCompactResidentialGeometry(top,'sun-court'),'compact-residential-manifest-pending');
});
test('WORLD-04 B2c.2 actual native gate routes reach all yard sides and essential furniture contacts in each residence',()=>{
 for(const id of realLots){
  const g=planned(id),w=worldFor(g),view=compactNativeLotView(g,w);
  assert.ok(view.sites.some(s=>s.id==='bed:left'));assert.ok(view.sites.some(s=>s.id==='bed:right'));
  for(const gate of spatialLotPortals(top.spatial,id)){
   const threshold=p(gate.point.x,g.shell.north*BUILD_STEP+.65);
   assert.ok(isClearLine(gate.point,threshold,w),id+' '+gate.id+' swept door threshold');
   for(const site of view.sites){
    const route=view.localRoute(gate.point,site.point);assert.ok(route?.length,id+' '+gate.id+' '+site.id);
    assert.deepEqual(route.at(-1),site.point);
    assert.ok(route.every((q,i)=>isClearLine(i?route[i-1]:gate.point,q,w)));
    assert.ok(route.every(q=>q.x>=g.bounds.minX&&q.x<=g.bounds.maxX&&q.z>=g.bounds.minZ&&q.z<=g.bounds.maxZ));
   }
  }
  for(const site of view.sites.filter(x=>x.id.endsWith('-yard')))assert.equal(lotSurfaceAt(w,site.point.x,site.point.z).kind,'yard');
  assert.ok(view.localRoute(view.sites.find(s=>s.id==='rear-yard').point,view.sites.find(s=>s.id==='interior').point));
 }
});
test('WORLD-04 B2c.2 residence plan, shell, essential furnishing and foreign-lot identity fail closed',()=>{
 const a=planned('sage-cottage'),b=planned('birch-court'),w=worldFor(a);
 assert.equal(neighborhoodResidencePlan({...top,spatial:copy(top.spatial)},lotId),null);
 assert.equal(neighborhoodResidencePlan(top,legacyId),null);
 reject(createProspectiveResidentialGeometry({...top,catalog:ok(createCityCatalog(copy(ok(catalogSnapshot(top.catalog)).value))).catalog},lotId),'compact-residence-plan-required');
 reject(createProspectiveResidentialGeometry(top,legacyId),'compact-residence-plan-required');
 assert.equal(compactNativeLotView(b,w),null);
 reject(restoreCompactResidentialWorld(copy(w),b));
 for(const edit of [
  x=>{x.construction.starterRemoved=['starter:west:0'];},
  x=>{x.furniture.instances=x.furniture.instances.filter(i=>i.prefabId!=='toilet');},
  x=>{x.furniture.instances.find(i=>i.prefabId==='bed').x=12;},
  x=>{x.furniture.instances.find(i=>i.prefabId==='fridge').location='storage';},
  x=>{x.outdoors.ground=[{cell:0,kind:'stone'}];}
 ]){
  const bad=copy(w);edit(bad);reject(restoreCompactResidentialWorld(bad,a));
 }
 const view=compactNativeLotView(a,w);
 assert.equal(view.target({lotId:'birch-court',kind:'furniture',id:'compact-bed-1'}),null);
 assert.equal(view.localRoute(p(12,0),p(0,0)),null);
 assert.equal(view.target({lotId,kind:'furniture',id:'compact-bed-1'}).id,'compact-bed-1');
});


test('WORLD-04 B2c.2 regression: previous Sage shower pose blocks actual door threshold and remains inadmissible',()=>{
 const g=planned('sage-cottage'),w=worldFor(g),view=compactNativeLotView(g,w);
 const gate=spatialLotPortals(top.spatial,'sage-cottage').find(row=>row.point.x<0);
 assert.ok(gate);
 const threshold=p(gate.point.x,g.shell.north*BUILD_STEP+.65);
 assert.ok(isClearLine(gate.point,threshold,w));
 assert.ok(view.localRoute(gate.point,view.sites.find(row=>row.id==='bed:left').point));
 const blocked=copy(w),shower=blocked.furniture.instances.find(row=>row.prefabId==='shower');
 shower.x=-3.5;shower.z=-1.8;
 reject(restoreCompactResidentialWorld(blocked,g),'compact-portal-blocked');
});
