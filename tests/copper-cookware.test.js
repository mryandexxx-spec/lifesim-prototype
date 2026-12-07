import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {COPPER_COOKWARE,hasFittedCookware} from '../src/a5-kitchen-motion.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const specs=[
 {key:'pot',path:'assets/props/copper-pot-a1-f8886e25.glb',bytes:29668,sha256:'f8886e25bce9406dcc2d1144fde9453fca5c324e105f4d2d5533383ca17c1065',vertices:328,triangles:228},
 {key:'spoon',path:'assets/props/copper-spoon-a1-73510947.glb',bytes:17568,sha256:'7351094795579e3e1393823ad48ba45d49745852cabf9aeb03c49c8d004b77d3',vertices:100,triangles:56}
];
test('B2.1 cookware retains exact self-contained GLB bytes and geometry budgets',()=>{
 for(const s of specs){
  const b=readFileSync(new URL('../'+s.path,import.meta.url));
  assert.equal(b.length,s.bytes,s.key);
  assert.equal(createHash('sha256').update(b).digest('hex'),s.sha256,s.key);
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);
  assert.equal(b.readUInt32LE(8),b.length);
  const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  assert.equal(g.meshes.length,1);assert.equal(g.meshes[0].primitives.length,1);
  const p=g.meshes[0].primitives[0];
  assert.equal(g.accessors[p.attributes.POSITION].count,s.vertices);
  assert.equal(g.accessors[p.indices].count/3,s.triangles);
  assert.ok(g.buffers.every(x=>!x.uri)&&g.images.length>0&&g.images.every(x=>!x.uri&&Number.isInteger(x.bufferView)));
  assert.ok(!(g.extensionsRequired||[]).some(x=>['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(x)));
  assert.equal(COPPER_COOKWARE[s.key].url,'./'+s.path);
  assert.equal(COPPER_COOKWARE[s.key].vertices,s.vertices);
  assert.equal(COPPER_COOKWARE[s.key].triangles,s.triangles);
 }
});
test('B2.1 cookware is present in actual Pages and immutable asset cache inventories',()=>{
 const pages=read('.github/workflows/pages.yml'),sw=read('sw.js'),html=read('index.html');
 const notice=read('assets/props/copper-cookware.NOTICE.txt');
 for(const s of specs){
  assert.ok(pages.includes(s.path),s.path+' omitted from Pages');
  assert.ok(sw.includes("'"+s.path+"'"),s.path+' omitted from model cache');
  assert.ok(notice.includes(s.sha256)&&notice.includes(s.path.split('/').at(-1)));
 }
 assert.ok(pages.includes('assets/props/copper-cookware.NOTICE.txt'));
 assert.ok(notice.includes('Kenney')&&notice.includes('CC0-1.0')&&notice.includes('https://kenney.nl/assets/food-kit'));
 assert.match(html,/"\.\/src\/a5-kitchen-motion\.mjs":"\.\/src\/a5-kitchen-motion\.mjs\?v=[^"]*copper-cook-r2[^"]*"/);
 assert.match(html,/<script type="module" src="\.\/src\/game\.js\?v=[^"]*copper-cook-r2[^"]*"><\/script>/);
});
test('B2.1/B2.2 real game binds cookware only to the native active qualified fixture',()=>{
 const source=read('src/game.js');
 const binding=source.match(/import\s*\{([^}]+)\}\s*from\s*'\.\/a5-kitchen-motion\.mjs';/);
 assert.ok(binding,'missing native kitchen motion import');
 const imported=new Set(binding[1].split(',').map(name=>name.trim()));
 for(const name of ['kitchenMotionFrame','attachCopperPot','syncCopperPot','hasFittedCookware'])
  assert.ok(imported.has(name),'missing required cookware binding '+name);
 assert.match(source,/if\(hasFittedCookware\(item\.itemDefinitionId\)&&furnitureVisualMode!=='legacy'\)attachCopperPot\(pc,app,node,pot,markFurnitureOverlay\);/);
 const start=source.indexOf('// F4G appliance animation is visual-only;');
 const end=source.indexOf('// Every visible plate',start);
 assert.ok(start>=0&&end>start);
 const block=source.slice(start,end);
 assert.match(block,/resident\?\.action\?\.id==='cook'&&resident\.action\.phase==='using'/);
 assert.match(block,/resident\.action\.cookStage==='cooking'&&\s*resident\.action\.targetInstanceId===item\.instanceId/);
 assert.match(block,/const active=Boolean\(actor\)&&item\.location==='home'&&!furnishMode;/);
 assert.match(block,/const copperA2=hasFittedCookware\(item\.itemDefinitionId\)&&meshyFurniture\.hasModel\(node\);/);
 assert.match(block,/syncCopperPot\(node,pot,active,copperA2\);/);
 assert.match(block,/spoon\.enabled=active&&!copperA2;/);
});

test('Qualified cookware stays limited to the two measured existing cooker SKUs',()=>{
 assert.equal(hasFittedCookware('stove.copper'),true);
 assert.equal(hasFittedCookware('stove.modern'),true);
 for(const sku of [undefined,null,'','stove','stove.future','prep.oak','sink.farm','stove.modern '])
  assert.equal(hasFittedCookware(sku),false,String(sku));
});
