/** B2.3: exact shipped scene and inherited fixed-prop support predicates.
 * These static rays do not qualify animation, skin collision or a physical phone.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {furnitureTriangles,topAt} from '../scripts/furniture-support-geometry.mjs';
import {meshyFurnitureSpec,meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureThumbnailUrl} from '../src/meshy-furniture-policy.js';
import {FURNITURE_CATALOG,newFurnitureWorld,restoreFurnitureWorld} from '../src/furniture-catalog.js';
import {FURNITURE_PRODUCT_BY_ID} from '../src/furniture-products.js';
import {supportSurfacesFor} from '../src/furniture-support-surfaces.js';
import {PREP_BOARD,hasFittedPrep} from '../src/prep-board-visual.mjs';
import {PREP_WORKTOP_PROFILE,PREP_WORKTOP_ASSETS,prepWorktopProfileForSpec,fittedPrepProfile} from '../src/prep-worktop-profile.mjs';
import {PREP_BOWL} from '../src/prep-bowl-visual.mjs';
import {INGREDIENT_PROPS} from '../src/prep-ingredients-visual.mjs';

const SKU='prep.stone',ASSET='prep.stone.q-a1-6d5ea218';
const SHA='6d5ea218a12e407cdc1ca0d272eb110db89d25a6313e10a86c330fa47b903e33';
const TOP=.9444169998168945,hash=b=>createHash('sha256').update(b).digest('hex');
const read=path=>readFileSync(new URL('../'+path,import.meta.url));
const spec=meshyFurnitureSpec(SKU),fit=meshyFurnitureFit(SKU);
const scene=furnitureTriangles(SKU),surface=scene.triangles;
const props={board:PREP_BOARD,bowl:PREP_BOWL,...INGREDIENT_PROPS};
// Original KPROP-02/03/04 exported assets, with their accepted fixed centers.
const pins={
 board:[261868,'528c764a6e68ce6cb8cb6228f5ce2d96ffd6e9df7e69532a512fb7d4250a80eb',3520,[-.17,.9443504810333252,-.269]],
 bowl:[138536,'0062fdf0b5a4796bb3e7868e3e0217f1fbeded5b90cb9a0870024fff2066b485',2700,[.26,.9448432922363281,-.21]],
 vegetables:[87028,'00d650fe49f50fd26ceb773dc376a0975480d1ad79a9744109534380c1f4f45d',2022,[-.17,.9443504810333252,-.269]],
 flour:[110896,'ad45a511dfd3408ed086f8d24c37721ef51359dd405eaaf247479b8fbac5a0b7',1388,[-.17,.9449056386947632,.16]],
 rice:[122840,'93bd18261a99d24fa9983fa3a317ac3dcfa3137e673f99dde78031ba83dd6b07',2416,[-.17,.9449061155319214,.16]],
 spaghetti:[147604,'045bfb28740d42f3c3352416835da0dc5ce2ffe266c83a5b12844de34327c990',1848,[-.17,.9448984861373901,.16]],
 milk:[21052,'354f087d7b1480d88c1e14e3c983d31914894e32a96d13871b219bba531fb6a0',236,[.3,.9446687698364258,.16]],
 cream:[42564,'be1d6ae4f3eacef196297fc1845d0b722877940283b19e599f91dcf07a77f05e',512,[.3,.9446591138839722,.16]],
 herbs:[137604,'096892e9b39120f809af793969bb27c3ff99efabcb36f1761a33786b4bc1989f',1750,[.07,.9441643824951723,.16]]
};
function parseGLB(b){
 assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 const length=b.readUInt32LE(12);assert.equal(b.readUInt32LE(16),0x4e4f534a);
 assert.equal(b.readUInt32LE(24+length),0x004e4942);
 assert.equal(28+length+b.readUInt32LE(20+length),b.length);
 return {doc:JSON.parse(b.toString('utf8',20,20+length)),bin:28+length};
}
function identity(node){
 assert.equal(node.skin,undefined);
 assert.deepEqual(node.translation??[0,0,0],[0,0,0]);
 assert.deepEqual(node.rotation??[0,0,0,1],[0,0,0,1]);
 assert.deepEqual(node.scale??[1,1,1],[1,1,1]);
 if(node.matrix)assert.deepEqual(node.matrix,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
}
// All pinned props have baked identity scene nodes. Fail on a new transform;
// never silently discard it, nor use declared accessor bounds as support.
function propTriangles(key){
 const p=props[key],[bytes,sha,count,center]=pins[key],b=read(p.url.replace(/^\.\//,''));
 assert.equal(b.length,bytes,key);assert.equal(hash(b),sha,key);assert.deepEqual(p.center,center,key+' fixed pose');
 const {doc:j,bin}=parseGLB(b),out=[],visited=new Set();
 function accessor(id){
  const a=j.accessors[id],v=j.bufferViews[a.bufferView];
  const width={5121:1,5123:2,5125:4,5126:4}[a.componentType],components={SCALAR:1,VEC3:3}[a.type];
  assert.ok(width&&components&&!a.sparse&&!a.normalized);assert.equal(v.buffer,0);
  return Array.from({length:a.count},(_,i)=>Array.from({length:components},(_,c)=>{
   const offset=bin+(v.byteOffset??0)+(a.byteOffset??0)+i*(v.byteStride??width*components)+c*width;
   return a.componentType===5126?b.readFloatLE(offset):a.componentType===5125?b.readUInt32LE(offset):a.componentType===5123?b.readUInt16LE(offset):b.readUInt8(offset);
  }));
 }
 function walk(id){
  assert.ok(!visited.has(id));visited.add(id);const node=j.nodes[id];identity(node);
  if(node.mesh!==undefined)for(const primitive of j.meshes[node.mesh].primitives){
   assert.equal(primitive.mode??4,4);
   const positions=accessor(primitive.attributes.POSITION).map(v=>({x:v[0]+center[0],y:v[1]+center[1],z:v[2]+center[2]}));
   const indices=primitive.indices===undefined?positions.map((_,i)=>i):accessor(primitive.indices).flat();
   assert.equal(indices.length%3,0);assert.ok(indices.every(i=>Number.isInteger(i)&&i>=0&&i<positions.length));
   for(let i=0;i<indices.length;i+=3)out.push(indices.slice(i,i+3).map(k=>positions[k]));
  }
  for(const child of node.children??[])walk(child);
 }
 for(const root of j.scenes[j.scene??0].nodes)walk(root);
 assert.equal(visited.size,j.nodes.length,key+' whole active scene');assert.equal(out.length,count,key+' triangles');
 assert.ok(out.flat().every(p=>[p.x,p.y,p.z].every(Number.isFinite)));
 return out;
}
const geometry=Object.fromEntries(Object.keys(pins).map(key=>[key,propTriangles(key)]));
const upsideDown=triangles=>triangles.map(t=>t.map(p=>({x:p.x,y:-p.y,z:p.z})));
function bounds(triangles){
 const vertices=triangles.flat();
 return {min:['x','y','z'].map(k=>Math.min(...vertices.map(p=>p[k]))),max:['x','y','z'].map(k=>Math.max(...vertices.map(p=>p[k])))};
}
function grid(key,triangles,center){
 if(key==='board')return Array.from({length:21},(_,i)=>Array.from({length:13},(_,j)=>[center[0]-.20+i*.02,center[2]-.12+j*.02])).flat();
 if(key==='bowl')return Array.from({length:55},(_,i)=>Array.from({length:55},(_,j)=>[center[0]-.135+i*.005,center[2]-.135+j*.005])).flat();
 const {min,max}=bounds(triangles);
 return Array.from({length:41},(_,i)=>Array.from({length:31},(_,j)=>[min[0]+(max[0]-min[0])*i/40,min[2]+(max[2]-min[2])*j/30])).flat();
}
function contacts(key,triangles,support,center){
 const inverted=upsideDown(triangles),rows=[];
 for(const [x,z] of grid(key,triangles,center)){
  const underside=-topAt(inverted,x,z);if(!Number.isFinite(underside))continue;
  const top=topAt(support,x,z);rows.push({x,z,bottom:underside,top,gap:underside-top,quadrant:Number(x>=center[0])+2*Number(z>=center[2])});
 }
 return rows;
}
function supported(key,triangles,support,center,{board=false,vegetable=false,herbs=false}={}){
 const rows=contacts(key,triangles,support,center),covered=rows.filter(r=>Number.isFinite(r.top));
 assert.ok(rows.length>0,key+' projected samples');
 if(board)assert.ok(covered.length>=240,key+' original covered core rays');
 else assert.equal(covered.length,rows.length,key+' no unsupported projected ray');
 if(!board&&key!=='bowl')assert.ok(rows.length>50,key+' original projected sample count');
 const limit=(board||key==='bowl'||vegetable)?0.002:0.003;
 if(vegetable)assert.ok(covered.some(r=>r.gap<=limit),key+' near contact');
 else for(let q=0;q<4;q++){
  const gaps=covered.filter(r=>r.quadrant===q).map(r=>r.gap);
  assert.ok(gaps.length>0,key+' supported quadrant '+q);
  assert.ok(Math.min(...gaps)<=limit,key+' quadrant '+q+' minimum gap');
 }
 if(herbs){
  // Herbs explicitly inherited this strict tip gate; other props did not.
  const points=[...triangles.flat(),...triangles.map(t=>({x:t.reduce((s,p)=>s+p.x,0)/3,y:t.reduce((s,p)=>s+p.y,0)/3,z:t.reduce((s,p)=>s+p.z,0)/3}))];
  for(const p of points){const y=topAt(support,p.x,p.z);assert.ok(Number.isFinite(y)&&p.y-y>=0,'herb vertex/centroid tip clearance');}
  assert.ok(covered.every(r=>r.gap>=0),'herb original sampled clearance');
 }
 return {key,rays:rows.length,covered:covered.length,minimumGap:Math.min(...covered.map(r=>r.gap))};
}

test('stone Q-A1 keeps the approved whole scene, identity fit and immutable runtime asset',()=>{
 const b=read('assets/furniture/meshy-room-v3/'+ASSET+'.glb'),{doc:j}=parseGLB(b);
 assert.equal(b.length,21392);assert.equal(hash(b),SHA);assert.equal(scene.assetSHA256,SHA);assert.equal(spec.sha256,SHA);
 assert.equal(j.nodes.length,4);j.nodes.forEach(identity);assert.equal(j.meshes.length,3);assert.equal(j.materials.length,3);
 const primitives=j.meshes.flatMap(m=>m.primitives);
 assert.equal(primitives.length,5);assert.equal(primitives.reduce((n,p)=>n+j.accessors[p.attributes.POSITION].count,0),608);
 assert.equal(surface.length,408);assert.equal((j.textures??[]).length,0);assert.equal((j.images??[]).length,0);assert.equal((j.animations??[]).length,0);
 assert.ok(j.materials.every(m=>(m.alphaMode??'OPAQUE')==='OPAQUE'&&!m.doubleSided));
 assert.equal(spec.authoredSpace,'instance-local');assert.equal(spec.boundsSpace,'scene');
 assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});assert.equal(fit.rotationX,0);assert.equal(fit.rotationY,0);
 const actual=bounds(surface);assert.deepEqual(actual,spec.bounds);assert.equal(actual.min[1],0);assert.equal(actual.max[1],TOP);
 assert.ok(actual.min[0]>=-.65&&actual.max[0]<=.65&&actual.min[2]>=-.43&&actual.max[2]<=.43);
 assert.equal(meshyFurnitureUrl(SKU),'./assets/furniture/meshy-room-v3/'+ASSET+'.glb');
 assert.equal(meshyFurnitureThumbnailUrl(SKU),'./assets/furniture/meshy-room-v3/thumbnails/'+ASSET+'.png');
 const notice=read('assets/furniture/meshy-room-v3/'+ASSET+'.NOTICE.txt');
 assert.equal(hash(notice),'e18ef744b5c15b8e97422ae62c79a8307f98201419912f9179ada8e0dc6b644e');
 assert.match(notice.toString(),/Quaternius/);assert.match(notice.toString(),/creativecommons\.org\/publicdomain\/zero\/1\.0/);
 assert.ok(read('index.html').toString().includes(ASSET+'.NOTICE.txt'));
 assert.ok(read('.github/workflows/pages.yml').toString().includes('cp assets/furniture/meshy-room-v3/'+ASSET+'.NOTICE.txt site/assets/furniture/meshy-room-v3/'));
 assert.ok(read('sw.js').toString().includes("'assets/furniture/meshy-room-v3/"+ASSET+".glb'"));
 assert.equal(hash(read('assets/furniture/meshy-room-v3/prep.stone.glb')),'bf6c47a1d8451c669ffaadcfd7ce736e2daa74dc3abfdc9e87ecd18c2830c841','original retained');
});

test('stone work region has actual triangle support under all 1785 original envelope rays',()=>{
 let rays=0;
 for(let i=0;i<=50;i++)for(let j=0;j<=34;j++){
  const y=topAt(surface,-.50+i*.02,-.34+j*.02);rays++;
  assert.ok(Number.isFinite(y)&&Math.abs(y-.945)<=.005,'original work envelope');
  assert.ok(Math.abs(y-TOP)<1e-12,'actual continuous slab');
 }
 assert.equal(rays,1785);
});

test('stone supports all nine fixed props with the original twelve KPROP contact selectors',()=>{
 const results=[];
 for(const key of ['board','bowl','flour','rice','spaghetti','milk','cream','herbs'])
  results.push(supported(key,geometry[key],surface,pins[key][3],{board:key==='board',herbs:key==='herbs'}));
 const groups=[['carrot_chopped',-.115,.015,.095,.045,534],['onion_chopped',-.015,.064,.09,.05,704],
  ['potato_chopped',.115,.015,.08,.05,308],['tomato_slices',0,-.03,.075,.05,476]],assigned=new Set(),center=pins.vegetables[3];
 for(const [name,x,z,width,depth,count] of groups){
  const triangles=geometry.vegetables.filter((tri,index)=>{
   const selected=tri.every(p=>p.x-center[0]>=x-width/2-1e-6&&p.x-center[0]<=x+width/2+1e-6&&p.z-center[2]>=z-depth/2-1e-6&&p.z-center[2]<=z+depth/2+1e-6);
   if(selected){assert.ok(!assigned.has(index),'distinct original vegetable cluster');assigned.add(index);}return selected;
  });
  assert.equal(triangles.length,count,name+' actual triangles');
  results.push(supported(name,triangles,geometry.board,[center[0]+x,center[1],center[2]+z],{vegetable:true}));
 }
 assert.equal(assigned.size,geometry.vegetables.length);assert.equal(results.length,12);
 // Report signed minima without claiming a new all-vertices nonpenetration gate.
 console.log('PREP_STONE_FIXED_PROP_CONTACTS',JSON.stringify(results));
});

test('stone SKU, price, front approach, save and B1.5 surface exclusion remain unchanged',()=>{
 const product=FURNITURE_PRODUCT_BY_ID[SKU],prefab=FURNITURE_CATALOG.prep;
 assert.equal(product.price,280);assert.equal(product.prefabId,'prep');assert.equal(prefab.actionId,'prep');
 assert.deepEqual(prefab.capabilities,['food.prepare']);assert.deepEqual(prefab.approach,{x:0,z:-1.04});
 assert.deepEqual(prefab.footprint,{minX:-.65,maxX:.65,minZ:-.43,maxZ:.43});assert.equal(prefab.maxOccupants,1);assert.equal(prefab.interactionSlots.length,1);
 const saved=newFurnitureWorld(),item={instanceId:'shop-prep-902',prefabId:'prep',itemDefinitionId:SKU,x:3,z:-2,yaw:90,location:'storage',purchasePriceCredits:280};
 saved.instances.push(item);assert.deepEqual(restoreFurnitureWorld(saved),saved);
 for(const yaw of [0,90,180,270])assert.deepEqual(supportSurfacesFor({...item,location:'home',yaw}),[],'no generic surface admission');
});

test('all fitted prep admissions resolve the same capability from actual immutable asset bytes',()=>{
 const admitted=new Set();
 for(const [sku,product] of Object.entries(FURNITURE_PRODUCT_BY_ID)){
  if(product.prefabId!=='prep')continue;
  const selected=meshyFurnitureSpec(sku),profile=fittedPrepProfile(sku);
  assert.equal(hasFittedPrep(sku),profile!==null);
  if(!profile)continue;
  assert.equal(profile,PREP_WORKTOP_PROFILE);
  const bytes=read(meshyFurnitureUrl(sku).replace(/^\.\//,''));
  assert.equal(hash(bytes),selected.sha256,sku+' actual GLB hash');
  assert.equal(bytes.length,PREP_WORKTOP_ASSETS[selected.sha256].bytes);
  const fit=meshyFurnitureFit(sku);
  assert.deepEqual(fit.scale,{x:1,y:1,z:1});
  assert.deepEqual(fit.offset,{x:0,y:0,z:0});
  assert.equal(fit.rotationX,0);assert.equal(fit.rotationY,0);
  admitted.add(selected.sha256);
 }
 assert.deepEqual(admitted,new Set(Object.keys(PREP_WORKTOP_ASSETS)),'all registered geometry must have actual catalog evidence');
 assert.equal(fittedPrepProfile('prep.oak'),PREP_WORKTOP_PROFILE);
 assert.equal(fittedPrepProfile('prep.stone'),PREP_WORKTOP_PROFILE);
});

test('data-only identity control and incompatible asset negative controls',()=>{
 const reference=meshyFurnitureSpec('prep.stone');
 // This is a test-only identity control, not a third registered retail product
 // or proof of a new mesh. Same measured geometry, arbitrary different SKU.
 assert.equal(prepWorktopProfileForSpec({...reference,sku:'prep.control.third'}),PREP_WORKTOP_PROFILE);
 assert.equal(fittedPrepProfile('prep.control.third'),null,'unknown real catalog item cannot be admitted');
 for(const patch of [
  {sha256:'0'.repeat(64)},{sha256:'constructor'},{bytes:reference.bytes+1},
  {assetFile:'other.glb'},{authoredSpace:undefined},{prefabId:'stove'},
  {mount:'wall'},{orientation:'flat'},{rotationY:90}
 ])assert.equal(prepWorktopProfileForSpec({...reference,...patch}),null,JSON.stringify(patch));
 for(const sku of [undefined,null,'prep.future','constructor','stove.copper','stove.modern'])
  assert.equal(hasFittedPrep(sku),false,String(sku));
});

test('prep capability consumers cannot reintroduce a hard-coded worktop SKU',()=>{
 for(const path of ['src/prep-board-visual.mjs','src/a5-kitchen-motion.mjs','src/game.js']){
  const source=read(path).toString();
  assert.doesNotMatch(source,/['"]prep\.(?:oak|stone)['"]/,path);
 }
 const index=read('index.html').toString(),pages=read('.github/workflows/pages.yml').toString();
 assert.ok(index.includes('"./src/prep-worktop-profile.mjs":'));
 assert.ok(pages.includes('src/prep-worktop-profile.mjs src/prep-board-visual.mjs'));
});
