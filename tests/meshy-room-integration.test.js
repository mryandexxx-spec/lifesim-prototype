import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {FURNITURE_PRODUCT_BY_ID} from '../src/furniture-products.js';
import {FURNITURE_CATALOG} from '../src/furniture-catalog.js';
import {MESHY_FURNITURE_SKUS,meshyFurnitureSpec,meshyFurnitureFit,
  meshyFurnitureUrl,MESHY_FURNITURE_DISPLAY_HEIGHT,meshyStarterFurnitureSku,
  meshyFurnitureDisplaySku} from '../src/meshy-furniture-policy.js';

const manifest=JSON.parse(readFileSync(new URL('../assets/furniture/meshy-room-v1/manifest.json',import.meta.url)));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const round=n=>Math.round(n*1000)/1000;
function parseGLB(bytes){
 const data=Buffer.from(bytes);
 assert.equal(data.toString('ascii',0,4),'glTF');
 assert.equal(data.readUInt32LE(4),2);
 assert.equal(data.readUInt32LE(8),data.length);
 const len=data.readUInt32LE(12);
 return JSON.parse(data.toString('utf8',20,20+len));
}
function coordinates(spec,fit){
 const {min,max}=spec.bounds;
 const points=[];
 for(const x of [min[0],max[0]])
  for(const y of [min[1],max[1]])
   for(const z of [min[2],max[2]]){
    const xx=x*fit.scale.x+fit.offset.x;
    const yy=fit.rotationX ? z*fit.scale.z+fit.offset.y : y*fit.scale.y+fit.offset.y;
    const zz=fit.rotationX ? -y*fit.scale.y+fit.offset.z : z*fit.scale.z+fit.offset.z;
    points.push([xx,yy,zz]);
   }
 return [0,1,2].map(axis=>[
  Math.min(...points.map(p=>p[axis])),Math.max(...points.map(p=>p[axis]))]);
}
test('all 15 owner-approved existing SKUs are bound to their actual optimized GLB',()=>{
 assert.equal(MESHY_FURNITURE_SKUS.length,15);
 assert.deepEqual(new Set(MESHY_FURNITURE_SKUS),new Set(manifest.items.map(x=>x.sku)));
 assert.equal(MESHY_FURNITURE_DISPLAY_HEIGHT,2.05,'Alex/Mira cosmetic visual height');
 assert.equal(meshyFurnitureSpec('legacy.bed'),null,'unchanged starter and unsupported SKU');
 assert.equal(meshyFurnitureUrl('legacy.bed'),null);
 for(const item of manifest.items){
  const spec=meshyFurnitureSpec(item.sku);
  assert.ok(spec,item.sku);
  assert.equal(FURNITURE_PRODUCT_BY_ID[item.sku].prefabId,spec.prefabId);
  // Original manifest assets remain intact. Independently pin the admitted
  // articulated replacement; its bounds belong to the complete part assembly.
  const original=readFileSync(new URL('../'+item.file,import.meta.url));
  assert.equal(original.length,item.bytes);assert.equal(hash(original),item.sha256);
  const replacements={
   'dresser.reed':{file:'assets/furniture/meshy-room-v1/dresser.reed.q-d2-5f6d0817.glb',bytes:47412,sha256:'5f6d08177ed9fb5ffc824806a9bdd65692389c77334fafcf89a859d2d4be2cd3'},
   'wardrobe.classic':{file:'assets/furniture/meshy-room-v1/wardrobe.classic.g-w1-e07d808f.glb',bytes:394172,sha256:'e07d808f50f020a3993562cb9df4e3fa0dceff36a5e0190e59c37295a8fc5b53'}
  };
  const active=replacements[item.sku]??item;
  assert.equal(meshyFurnitureUrl(item.sku),'./'+active.file);
  const file=readFileSync(new URL('../'+active.file,import.meta.url));
  assert.equal(file.length,active.bytes,item.sku+' byte length');
  assert.equal(hash(file),active.sha256,item.sku+' sha256');
  const glb=parseGLB(file),positions=(glb.meshes??[]).flatMap(mesh=>mesh.primitives.map(p=>glb.accessors[p.attributes.POSITION]));
  assert.ok(positions.length>0&&positions.every(p=>p.min?.length===3&&p.max?.length===3));
  // G-W1 accessors are in each real hinge's local frame. Check the closed
  // assembly in scene space, including every rest translation, rather than
  // comparing disjoint mesh-local bounds with the complete cabinet.
  const scenePositions=[];
  if(item.sku==='wardrobe.classic'){
   const visited=new Set();
   function visit(id,parent=[0,0,0]){
    assert.ok(!visited.has(id),'each wardrobe node visited exactly once');visited.add(id);
    const node=glb.nodes[id];assert.ok(node);
    assert.equal(node.matrix,undefined,'no unaccounted baked matrix');
    assert.deepEqual(node.rotation??[0,0,0,1],[0,0,0,1],'closed rest rotation');
    assert.deepEqual(node.scale??[1,1,1],[1,1,1],'closed rest scale');
    const offset=(node.translation??[0,0,0]).map((v,i)=>v+parent[i]);
    if(node.mesh!==undefined)for(const primitive of glb.meshes[node.mesh].primitives){
     const a=glb.accessors[primitive.attributes.POSITION];
     scenePositions.push({min:a.min.map((v,i)=>v+offset[i]),max:a.max.map((v,i)=>v+offset[i])});
    }
    for(const child of node.children??[])visit(child,offset);
   }
   for(const id of glb.scenes[glb.scene??0].nodes)visit(id);
   assert.equal(visited.size,glb.nodes.length,'all wardrobe parts included');
   assert.equal(scenePositions.length,positions.length,'all wardrobe primitives included');
  }
  const assemblyPositions=scenePositions.length?scenePositions:positions;
  for(let i=0;i<3;i++){
   assert.ok(Math.abs(Math.min(...assemblyPositions.map(p=>p.min[i]))-spec.bounds.min[i])<.003,item.sku+' min '+i);
   assert.ok(Math.abs(Math.max(...assemblyPositions.map(p=>p.max[i]))-spec.bounds.max[i])<.003,item.sku+' max '+i);
  }
 }
});
test('asset fit keeps each model inside canonical collision footprint',()=>{
 for(const sku of MESHY_FURNITURE_SKUS){
  const spec=meshyFurnitureSpec(sku),fit=meshyFurnitureFit(sku);
  const bounds=coordinates(spec,fit);
  const def=FURNITURE_CATALOG[spec.prefabId];
  const fw=def.footprint.maxX-def.footprint.minX;
  const fd=def.footprint.maxZ-def.footprint.minZ;
  assert.ok(round(bounds[0][1]-bounds[0][0])<=fw+.003,sku+' width');
  assert.ok(round(bounds[2][1]-bounds[2][0])<=fd+.003,sku+' depth');
  assert.ok(round(bounds[1][1]-bounds[1][0])<=spec.height+.003,sku+' height');
  if(spec.mount==='wall')
   assert.ok(Math.abs(bounds[1][0]+bounds[1][1])<.003,sku+' wall mount center');
  else assert.ok(bounds[1][0]>=-.002,sku+' ground clearance');
  assert.ok(Number.isFinite(fit.scale.x)&&fit.scale.x>0);
  assert.ok(Number.isFinite(fit.scale.y)&&fit.scale.y>0);
  assert.ok(Number.isFinite(fit.scale.z)&&fit.scale.z>0);
  if(spec.prefabId==='rug'){
   assert.equal(fit.rotationX,-90,sku);
   assert.ok(bounds[1][1]-bounds[1][0]<=.025,'rug must be flat');
  }
  if(['sofa','armchair','bed'].includes(spec.prefabId))
   assert.ok(spec.height<MESHY_FURNITURE_DISPLAY_HEIGHT,
    'seating and bed height relative to residents');
 }
});
test('unknown, inherited and invalid values cannot accidentally overwrite v1 objects',()=>{
 for(const sku of ['',null,'legacy.sofa','__proto__']){
  assert.equal(meshyFurnitureSpec(sku),null);
  assert.equal(meshyFurnitureFit(sku),null);
 }
});


test('existing starter fixtures and old purchases receive cosmetic GLB aliases, not save migrations',()=>{
 assert.equal(meshyStarterFurnitureSku('sofa'),'sofa.comfort');
 assert.equal(meshyStarterFurnitureSku('bed'),'bed.platform');
 assert.equal(meshyStarterFurnitureSku('plant'),'legacy.plant');
 assert.equal(meshyStarterFurnitureSku('counter'),'fixture.counter');
 assert.equal(meshyStarterFurnitureSku('__proto__'),null);
 assert.equal(meshyFurnitureDisplaySku('legacy.sofa'),'sofa.comfort');
 assert.equal(meshyFurnitureDisplaySku('legacy.bed'),'bed.platform');
 assert.equal(meshyFurnitureDisplaySku('legacy.plant'),'legacy.plant');
 assert.equal(meshyFurnitureDisplaySku('rug.weave'),'rug.weave');
 assert.equal(meshyFurnitureDisplaySku('chair.loft'),'chair.loft');
 assert.equal(meshyFurnitureDisplaySku('__proto__'),null);
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(game,/if\(!templateOnly\)\s*meshyFurniture\.attach\(node,meshyStarterFurnitureSku\(prefabId\)\)/);
 assert.match(game,/meshyFurniture\.attach\(node,meshyFurnitureDisplaySku\(item\.itemDefinitionId\)/);
 assert.match(game,/photo\.src=meshyFurnitureThumbnailUrl\(meshSku\)/);
});
test('catalog thumbnails are rendered images for every actual GLB, including legacy aliases',()=>{
 for(const sku of MESHY_FURNITURE_SKUS){
  const path=new URL('../assets/furniture/meshy-room-v1/thumbnails/'+sku+'.png',import.meta.url);
  const binary=readFileSync(path);
  assert.ok(binary.length>1800,sku+' GLB-rendered thumbnail');
  assert.equal(binary.subarray(0,8).toString('hex'),'89504e470d0a1a0a',sku+' PNG magic');
  assert.equal(binary.readUInt32BE(16),300,sku+' width');
  assert.equal(binary.readUInt32BE(20),225,sku+' height');
 }
 const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 assert.match(pages,/cp assets\/furniture\/meshy-room-v1\/thumbnails\/\*\.png site\/assets\/furniture\/meshy-room-v1\/thumbnails\//);
});
