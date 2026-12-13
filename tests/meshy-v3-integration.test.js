import {BED_BEDDING_PROVENANCE} from '../src/bed-bedding-fit.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {furnitureTriangles} from '../scripts/furniture-support-geometry.mjs';
import {MESHY_ROOM_V3_ENTRIES} from '../src/meshy-room-v3-data.js';
import {MESHY_ROOM_V3_SKUS,meshyFurnitureSpec,meshyFurnitureFit,
  meshyFurnitureDisplaySku,meshyStarterFurnitureSku,
  meshyFurnitureUrl,meshyFurnitureThumbnailUrl} from '../src/meshy-furniture-policy.js';
import {FURNITURE_CATALOG,newFurnitureWorld,restoreFurnitureWorld} from '../src/furniture-catalog.js';
import {FURNITURE_PRODUCT_BY_ID,FURNITURE_PRODUCTS} from '../src/furniture-products.js';

const manifest=JSON.parse(readFileSync(new URL('../assets/furniture/meshy-room-v3/manifest.json',import.meta.url),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const original=newFurnitureWorld();

test('13 real V3 GLB are exact, independently-identified SKU/fixture models, preserve existing products',()=>{
  assert.equal(MESHY_ROOM_V3_ENTRIES.length,13);
  assert.equal(MESHY_ROOM_V3_SKUS.length,13);
  assert.equal(new Set(MESHY_ROOM_V3_SKUS).size,13);
  assert.equal(FURNITURE_PRODUCTS.length,83,'existing catalog plus Aurora');
  assert.equal(original.instances.length,10);
  assert.equal(manifest.records.length,13);
  const manifestIds=new Set(manifest.records.map(x=>x.sku));
  assert.deepEqual(new Set(MESHY_ROOM_V3_SKUS),manifestIds);
  for(const spec of MESHY_ROOM_V3_ENTRIES){
    assert.ok(FURNITURE_CATALOG[spec.prefabId],spec.sku+' known footprint');
    assert.equal(meshyFurnitureSpec(spec.sku)?.prefabId,spec.prefabId);
    if(spec.sku==='fixture.counter'){
      assert.equal(FURNITURE_PRODUCT_BY_ID[spec.sku],undefined);
      assert.equal(meshyStarterFurnitureSku('counter'),spec.sku);
    }else{
      assert.equal(FURNITURE_PRODUCT_BY_ID[spec.sku].prefabId,spec.prefabId);
      assert.equal(meshyFurnitureDisplaySku(spec.sku),spec.sku);
    }
    const live=meshyFurnitureSpec(spec.sku);
    if(live.sha256===spec.sha256){
    assert.equal(meshyFurnitureUrl(spec.sku),'./assets/furniture/meshy-room-v3/'+(spec.assetFile??spec.sku+'.glb'));
    assert.equal(meshyFurnitureThumbnailUrl(spec.sku),
      './assets/furniture/meshy-room-v3/thumbnails/'+(spec.thumbnailFile??spec.sku+'.png'));
    }else{
      assert.equal(live.authoredSpace,'instance-local');assert.equal(live.boundsSpace,'scene');
      assert.equal(meshyFurnitureUrl(spec.sku),'./assets/furniture/meshy-room-v1/'+live.assetFile);
      assert.equal(meshyFurnitureThumbnailUrl(spec.sku),'./assets/furniture/meshy-room-v1/thumbnails/'+live.thumbnailFile);
    }
  }
  assert.equal(meshyStarterFurnitureSku('sofa'),'sofa.comfort');
  assert.equal(meshyStarterFurnitureSku('bed'),'bed.platform');
});

test('V3 GLB actual mesh POSITION bounds, optimized bytes and hashes all agree',()=>{
  for(const item of MESHY_ROOM_V3_ENTRIES){
    const record=manifest.records.find(r=>r.sku===item.sku);
    assert.ok(record);
    assert.equal(record.glb,item.assetFile??item.sku+'.glb');
    const raw=readFileSync(new URL('../assets/furniture/meshy-room-v3/'+record.glb,import.meta.url));
    assert.equal(raw.toString('ascii',0,4),'glTF');
    assert.equal(raw.readUInt32LE(8),raw.length);
    assert.equal(raw.length,record.bytes);
    assert.equal(hash(raw),record.sha256);
    const length=raw.readUInt32LE(12);
    const gltf=JSON.parse(raw.toString('utf8',20,20+length));
    const mins=[Infinity,Infinity,Infinity],maxs=[-Infinity,-Infinity,-Infinity];
    for(const mesh of gltf.meshes)for(const primitive of mesh.primitives){
      const accessor=gltf.accessors[primitive.attributes.POSITION];
      assert.ok(accessor.min&&accessor.max);
      for(let i=0;i<3;i++){mins[i]=Math.min(mins[i],accessor.min[i]);maxs[i]=Math.max(maxs[i],accessor.max[i]);}
    }
    if(item.boundsSpace==='scene'){
      assert.equal(item.authoredSpace,'instance-local','scene-space bounds require the explicit native-space hierarchy');
      assert.deepEqual(meshyFurnitureFit(item.sku).offset,{x:0,y:0,z:0});
      assert.equal(meshyFurnitureFit(item.sku).rotationX,0);assert.equal(meshyFurnitureFit(item.sku).rotationY,0);
      assert.deepEqual(meshyFurnitureFit(item.sku).scale,{x:1,y:1,z:1});
      const {triangles,assetSHA256}=furnitureTriangles(item.sku);
      assert.equal(assetSHA256,record.sha256);assert.equal(triangles.length,record.triangles);
      for(const [i,k] of ['x','y','z'].entries()){
        const coordinates=triangles.flat().map(p=>p[k]);
        assert.ok(Math.abs(Math.min(...coordinates)-item.bounds.min[i])<1e-6,item.sku+' scene min '+k);
        assert.ok(Math.abs(Math.max(...coordinates)-item.bounds.max[i])<1e-6,item.sku+' scene max '+k);
      }
    }else{
      assert.deepEqual(item.bounds.min,mins,item.sku+' real min');
      assert.deepEqual(item.bounds.max,maxs,item.sku+' real max');
    }
    assert.ok(record.triangles<=5000,item.sku+' mobile triangle budget');
    assert.ok(record.bytes<650000,item.sku+' mobile download budget');
  }
});

test('Fitted V3 visuals are finite and aligned with old gameplay footprints, without migrations',()=>{
  for(const spec of MESHY_ROOM_V3_ENTRIES){
    const fit=meshyFurnitureFit(spec.sku);
    assert.ok(fit&&fit.scale&&fit.offset);
    assert.ok([...Object.values(fit.scale),...Object.values(fit.offset)]
      .every(x=>Number.isFinite(x)));
    assert.ok(Object.values(fit.scale).every(x=>x>0));
    assert.equal(fit.prefabId,spec.prefabId);
    assert.equal(fit.mount,'floor');
    assert.ok(fit.rotationY%90===0);
    const fp=FURNITURE_CATALOG[spec.prefabId].footprint;
    assert.ok(fit.footprint.width<=fp.maxX-fp.minX+.001);
    assert.ok(fit.footprint.depth<=fp.maxZ-fp.minZ+.001);
    assert.ok(Math.abs(fit.footprint.height-spec.height)<.0001);
  }
  const old=JSON.parse(JSON.stringify(original));
  const legacyPurchased={
    instanceId:'shop-sofa-classic-1',prefabId:'sofa',x:4,z:0,yaw:0,
    location:'storage',itemDefinitionId:'sofa.classic',purchasePriceCredits:640};
  old.instances.push(legacyPurchased);
  assert.deepEqual(restoreFurnitureWorld(old),old);
  assert.deepEqual(original.instances,newFurnitureWorld().instances,'starter ids unchanged');
});

test('Store artwork is generated from identical 13 GLBs; existing scene and action rules preserved',()=>{
  for(const spec of MESHY_ROOM_V3_ENTRIES){
    const path=new URL('../assets/furniture/meshy-room-v3/thumbnails/'+(spec.thumbnailFile??spec.sku+'.png'),import.meta.url);
    assert.ok(existsSync(path),'Missing GLB shop thumbnail '+spec.sku);
    const bytes=readFileSync(path);
    assert.ok(bytes.length>1500,spec.sku+' screenshot');
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16),300);
    assert.equal(bytes.readUInt32BE(20),225);
    if(spec.thumbnailSha256)assert.equal(hash(bytes),spec.thumbnailSha256);
  }
  const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  assert.match(game,/withDecor\('counter',\(\)=>\{/);
  assert.match(game,/meshyFurniture\.attach\(node,meshyStarterFurnitureSku\(prefabId\)\)/);
  assert.match(game,/meshyFurniture\.attach\(node,meshyFurnitureDisplaySku\(item\.itemDefinitionId\)/);
  assert.match(game,/photo\.src=meshyFurnitureThumbnailUrl\(meshSku\)/);
  // Action-driven representation changes were the furniture regression.
  assert.doesNotMatch(game,/meshyFurniture\.useProcedural\s*\(/);
  assert.match(game,/meshyFurniture\.setBedCover\(node,slot/);
  const visual=readFileSync(new URL('../src/meshy-furniture-visual.js',import.meta.url),'utf8');
  assert.match(visual,/BED_BEDDING_PROVENANCE/);
  assert.ok(BED_BEDDING_PROVENANCE['bed.canopy']);
  assert.ok(BED_BEDDING_PROVENANCE['bed.platform']);
  const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
  assert.match(pages,/cp src\/meshy-room-v3-data\.js site\/src/);
  assert.match(pages,/cp assets\/furniture\/meshy-room-v3\/\*\.glb site\/assets\/furniture\/meshy-room-v3\//);
  assert.match(pages,/cp assets\/furniture\/meshy-room-v3\/thumbnails\/\*\.png site\/assets\/furniture\/meshy-room-v3\/thumbnails\//);
});

test('A2 is native-space, versioned and attributed; SKU and original rollback retained',()=>{
 const sku='sofa.classic',spec=meshyFurnitureSpec(sku),fit=meshyFurnitureFit(sku);
 assert.equal(spec.authoredSpace,'instance-local');
 assert.equal(meshyFurnitureUrl(sku),'./assets/furniture/meshy-room-v3/sofa.classic.a2-7593093b.glb');
 assert.equal(meshyFurnitureThumbnailUrl(sku),'./assets/furniture/meshy-room-v3/thumbnails/sofa.classic.a2-7593093b.png');
 assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
 assert.equal(fit.rotationY,0);assert.equal(fit.rotationX,0);
 assert.equal(FURNITURE_PRODUCT_BY_ID[sku].price,640);
 const rollback=readFileSync('assets/furniture/meshy-room-v3/sofa.classic.glb');
 assert.equal(hash(rollback),'d3c2c29c37ac4b4eadd6b5e9dd890d2d047b142e16540a5f293e4602292c4a39');
 const notice=readFileSync('assets/furniture/meshy-room-v3/'+spec.noticeFile);
 assert.equal(hash(notice),spec.noticeSha256);
 assert.match(notice.toString(),/Stgo Design/);assert.match(notice.toString(),/creativecommons\.org\/licenses\/by\/4\.0/);
 assert.ok(readFileSync('index.html','utf8').includes(spec.noticeFile));
 assert.match(readFileSync('sw.js','utf8'),/sofa\.classic\.a2-7593093b\.glb/);
});


// B1.1: same actual replacement SKU through the native legacy household and
// market lifecycle. Geometry/rendering are independently checked in the
// triangle and WebKit lanes; this is not a browser or physical-device claim.
import {newHousehold,loadHousehold,getActor,chooseResidentAction,furnitureAvailable,tickHousehold} from '../src/household.js';
import {buyMarketItem,findMarketPlacement,storeMarketItem,restoreMarketItem} from '../src/furniture-shop.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {findPath} from '../src/navigation.js';
import {arrive} from '../src/simulation.js';

test('A2 actual SKU preserves purchase, storage, rotation, v1 reload and both legacy native seat lifecycles',()=>{
 const sku='sofa.classic',root=newHousehold(),copy=x=>JSON.parse(JSON.stringify(x));
 root.paused=false;
 for(const id of ['alex','mira'])getActor(root,id).autonomy.enabled=false;
 const opts={residents:[root.position,root.otherSim.position],construction:root.world.construction,outdoors:root.world.outdoors};
 const preferred=findMarketPlacement(root.world.furniture,root.shop,sku,opts);
 const poses=[{x:0,z:-2.1,yaw:180},...(preferred?[preferred]:[]),
  ...[[-2,0],[0,-2.1],[0,2.1],[2.5,-2.5],[8.4,-2.3],[11,2],[10.5,0],
   [10.5,-2.3],[12.2,-2.3],[6.4,0],[8.4,0],[12.2,0],[6.4,2.3],
   [8.4,2.3],[10.5,2.3],[12.2,2.3],[-.7,-2],[3.2,2.95],[3.4,-1.4],[2.8,-1.5],[0,1.5],[2.5,3.5]]
   .flatMap(([x,z])=>[0,90,180,270].map(yaw=>({x,z,yaw})))];
 // Market admission checks a reduced layout, whereas game.js routes on the
 // full world. Preserve any discrepancy as evidence, and require a native
 // full-world witness for BOTH residents before choosing the seating fixture.
 const routeDiscrepancies=[];
 function fullWorldWitness(base,result,pose,stage){
  const candidate=loadHousehold(copy({...base,world:{...base.world,furniture:result.world},shop:result.shop}));
  const target=result.instanceId,goal=furnitureActionApproach(candidate.world,'sofa',target);
  const routes=Object.fromEntries(['alex','mira'].map(id=>{
   const actor=getActor(candidate,id);
   const route=goal&&findPath(actor.position,goal,candidate.world);
   return [id,{start:actor.position,reachable:!!route?.length}];
  }));
  if(Object.values(routes).every(r=>r.reachable))return true;
  routeDiscrepancies.push({stage,pose,goal,routes});
  return false;
 }
 let bought;
 for(const pose of poses){
  const result=buyMarketItem(root.world.furniture,root.shop,sku,pose,opts);
  if(result.ok&&fullWorldWitness(root,result,pose,'purchase')){bought=result;break;}
 }
 assert.ok(bought,'native reachable purchase required: '+JSON.stringify(routeDiscrepancies));
 const id=bought.instanceId;
 root.world.furniture=bought.world;root.shop=bought.shop;
 const itemOf=r=>r.world.furniture.instances.find(x=>x.instanceId===id);
 const first=itemOf(root);
 assert.equal(first.itemDefinitionId,sku);
 assert.equal(first.purchasePriceCredits,640);
 assert.equal(root.shop.credits,5000-640);
 const stored=storeMarketItem(root.world.furniture,root.shop,id,opts);
 assert.ok(stored.ok,stored.reason);
 root.world.furniture=stored.world;root.shop=stored.shop;
 let saved=loadHousehold(copy(root));
 assert.equal(saved.version,1);assert.equal(itemOf(saved).location,'storage');
 assert.equal(itemOf(saved).itemDefinitionId,sku);
 assert.equal(furnitureAvailable(saved,'sofa','alex',id),false);
 const restoredOpts={residents:[saved.position,saved.otherSim.position],construction:saved.world.construction,outdoors:saved.world.outdoors};
 let placed;
 for(const pose of poses.filter(p=>p.yaw!==first.yaw)){
  const result=restoreMarketItem(saved.world.furniture,saved.shop,id,pose,restoredOpts);
  if(result.ok&&fullWorldWitness(saved,result,pose,'restore')){placed=result;break;}
 }
 console.log('A2_MARKET_FULL_WORLD_ROUTE_DISCREPANCIES',JSON.stringify(routeDiscrepancies));
 assert.ok(placed,'native storage restore must allow a different rotation reachable in full world: '+JSON.stringify(routeDiscrepancies));
 saved.world.furniture=placed.world;saved.shop=placed.shop;
 saved=loadHousehold(copy(saved));
 const item=itemOf(saved);
 assert.equal(item.instanceId,id);assert.equal(item.itemDefinitionId,sku);
 assert.equal(item.purchasePriceCredits,640);assert.equal(item.location,'home');
 assert.notEqual(item.yaw,first.yaw);assert.equal(saved.shop.credits,root.shop.credits);
 assert.equal(meshyFurnitureDisplaySku(item.itemDefinitionId),sku);
 assert.equal(meshyFurnitureUrl(item.itemDefinitionId),'./assets/furniture/meshy-room-v3/sofa.classic.a2-7593093b.glb');
 assert.ok(furnitureActionApproach(saved.world,'sofa',id));
 for(const actorId of ['alex','mira']){
  let r=loadHousehold(copy(saved));r.paused=false;
  const peer=actorId==='alex'?'mira':'alex';
  assert.ok(chooseResidentAction(r,'sofa',false,actorId,id),actorId+' native admission');
  assert.equal(getActor(r,actorId).action.targetInstanceId,id);
  assert.equal(furnitureAvailable(r,'sofa',peer,id),false);
  const actor=getActor(r,actorId);
  assert.equal(actor.action.phase,'walking');
  const goal=furnitureActionApproach(r.world,'sofa',id);
  assert.ok(goal);
  const route=findPath(actor.position,goal,r.world);
  assert.ok(route?.length,actorId+' real navigation route to rotated A2');
  const endpoint=route.at(-1);
  assert.ok(Math.hypot(endpoint.x-goal.x,endpoint.z-goal.z)<.06);
  // Legacy actors are moved by game.js's render/update loop, not tickHousehold.
  // This Node test verifies navigation and the domain arrival boundary separately;
  // it does not claim continuous rendered walking or contact evidence.
  tickHousehold(r,.3);
  assert.equal(actor.action.phase,'walking');
  assert.equal(actor.action.elapsed,0);
  actor.position={...goal};
  arrive(actor);
  assert.equal(actor.action.phase,'using');
  assert.equal(actor.action.targetInstanceId,id);
  assert.equal(actor.action.elapsed,0);
  assert.equal(actor.action.manualFullLeisure,true);
  tickHousehold(r,.3);
  assert.ok(actor.action.elapsed>0);
  r=loadHousehold(copy(r));r.paused=false;
  assert.equal(getActor(r,actorId).action?.targetInstanceId,id);
  assert.equal(furnitureAvailable(r,'sofa',peer,id),false);
  for(let i=0;i<600&&getActor(r,actorId).action;i++)tickHousehold(r,.3);
  assert.equal(getActor(r,actorId).action,null,actorId+' native completion');
  assert.equal(furnitureAvailable(r,'sofa',peer,id),true);
  assert.deepEqual(itemOf(r),item);
 }
});


test('B1 chair exact native asset, notice, SKU and old rollback',()=>{
 const sku='chair.cross',spec=meshyFurnitureSpec(sku),fit=meshyFurnitureFit(sku);
 assert.equal(spec.authoredSpace,'instance-local');assert.equal(spec.assetFile,'chair.cross.b1-eaf8d0a9.glb');
 assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
 assert.equal(fit.rotationY,0);assert.equal(fit.rotationX,0);assert.equal(FURNITURE_PRODUCT_BY_ID[sku].price,125);
 assert.equal(hash(readFileSync('assets/furniture/meshy-room-v3/chair.cross.glb')),'e45f2ade1f0a17479239d5bc11cb44b3eae76561050ef787265de1b81c7966c1');
 const notice=readFileSync('assets/furniture/meshy-room-v3/'+spec.noticeFile);
 assert.equal(hash(notice),spec.noticeSha256);assert.match(notice.toString(),/Kuutti Siitonen/);assert.match(notice.toString(),/CC0/);
 assert.ok(readFileSync('index.html','utf8').includes(spec.noticeFile));assert.ok(readFileSync('sw.js','utf8').includes(spec.assetFile));
});

test('B1 chair storage and restore preserve native SKU, credits and rotated reachable seat',()=>{
 const root=newHousehold(),sku='chair.cross',opts={residents:[root.position,root.otherSim.position],construction:root.world.construction,outdoors:root.world.outdoors};
 const positions=[[11,2],[8.4,-2.3],[10.5,-2.3],[12.2,-2.3],[6.4,0],[8.4,0],[10.5,0],[12.2,0],[6.4,2.3],[8.4,2.3],[10.5,2.3],[12.2,2.3],[0,-2.1]];
 const poses=positions.flatMap(([x,z])=>[180,90,270,0].map(yaw=>({x,z,yaw})));
 const reachable=(r,p)=>{const world={...r.world,furniture:p.world},goal=furnitureActionApproach(world,'seat',p.instanceId);return goal&&opts.residents.every(pos=>findPath(pos,goal,world)?.length);};
 let bought;for(const pose of poses){const p=buyMarketItem(root.world.furniture,root.shop,sku,pose,opts);if(p.ok&&reachable(root,p)){bought=p;break;}}
 assert.ok(bought,'native chair purchase');const id=bought.instanceId;
 root.world.furniture=bought.world;root.shop=bought.shop;const first=root.world.furniture.instances.find(i=>i.instanceId===id);
 assert.equal(root.shop.credits,4875);assert.equal(first.purchasePriceCredits,125);
 const stored=storeMarketItem(root.world.furniture,root.shop,id,opts);assert.ok(stored.ok,stored.reason);
 root.world.furniture=stored.world;root.shop=stored.shop;let saved=loadHousehold(structuredClone(root));
 assert.equal(saved.world.furniture.instances.find(i=>i.instanceId===id).location,'storage');
 assert.equal(furnitureAvailable(saved,'seat','alex',id),false);
 let restored;for(const pose of poses.filter(p=>p.yaw!==first.yaw)){const p=restoreMarketItem(saved.world.furniture,saved.shop,id,pose,opts);if(p.ok&&reachable(saved,{...p,instanceId:id})){restored=p;break;}}
 assert.ok(restored,'native rotated chair restoration');saved.world.furniture=restored.world;saved.shop=restored.shop;saved=loadHousehold(structuredClone(saved));
 const item=saved.world.furniture.instances.find(i=>i.instanceId===id);assert.equal(item.location,'home');assert.equal(item.itemDefinitionId,sku);assert.notEqual(item.yaw,first.yaw);assert.equal(item.purchasePriceCredits,125);assert.equal(saved.shop.credits,4875);
});

test('B2.1 copper A2 keeps original source rollback and exact native candidate provenance',()=>{
 const sku='stove.copper',spec=meshyFurnitureSpec(sku),fit=meshyFurnitureFit(sku);
 assert.equal(spec.assetFile,'stove.copper.a2-30c26bc7.glb');
 assert.equal(spec.authoredSpace,'instance-local');assert.equal(spec.boundsSpace,'scene');
 assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});assert.equal(fit.rotationY,0);
 assert.equal(hash(readFileSync('assets/furniture/meshy-room-v3/stove.copper.glb')),'f64794046369c63f4fb03b25b6f741c4abcb4330999d3907a10c975a8ba3347c');
 const raw=readFileSync('assets/furniture/meshy-room-v3/'+spec.assetFile),n=raw.readUInt32LE(12),g=JSON.parse(raw.toString('utf8',20,20+n));
 assert.equal(hash(raw),'30c26bc725abb0f3aef5eb2b0ae3da0e2e47eb1370e2e1004e74302c4bed67ae');assert.equal(g.meshes.length,4);assert.ok(g.nodes.some(n=>n.name==='oven_door'));
 assert.deepEqual(g.extensionsRequired??[],[]);
 assert.match(readFileSync('assets/furniture/meshy-room-v3/'+spec.noticeFile,'utf8'),/CC0-1.0/);
 assert.ok(readFileSync('index.html','utf8').includes(spec.noticeFile));
 assert.ok(readFileSync('sw.js','utf8').includes(spec.assetFile));
});
