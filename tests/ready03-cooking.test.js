import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {meshyFurnitureSpec} from '../src/meshy-furniture-policy.js';
import {COOK_WORKSPACE_PROFILE,COOK_WORKSPACE_ASSETS,cookWorkspaceProfileForSpec,fittedCookProfile} from '../src/cook-workspace-profile.mjs';
import {controlGLB,controlGeometry,actualPotTriangles} from './ready03-cooking-control.mjs';
import {measureModernStoveContact} from './modern-stove-contact-geometry.mjs';

test('existing measured cookware workspaces keep their contract independently of product names',()=>{
 for(const sku of ['stove.copper','stove.modern']){
  const spec=meshyFurnitureSpec(sku);assert.equal(fittedCookProfile(sku),COOK_WORKSPACE_PROFILE);
  assert.equal(cookWorkspaceProfileForSpec({...spec,sku:'unrelated-alias'}),COOK_WORKSPACE_PROFILE);
 }
 assert.equal(COOK_WORKSPACE_PROFILE.id,'food.cook.workspace.v1');assert.equal(Object.keys(COOK_WORKSPACE_ASSETS).length,2);
 for(const sku of ['stove.qa.cooking-control','legacy.stove','prep.oak','__proto__',null,undefined])assert.equal(fittedCookProfile(sku),null);
});
test('unmeasured assets and mismatched admission fields fail closed',()=>{
 const spec=meshyFurnitureSpec('stove.copper');
 for(const patch of [{sha256:'__proto__'},{sha256:'0'.repeat(64)},{sha256:null},{assetFile:'other.glb'},{bytes:spec.bytes+4},
  {prefabId:'prep'},{authoredSpace:'scene'},{mount:'wall'},{orientation:'sideways'},{rotationY:90}])assert.equal(cookWorkspaceProfileForSpec({...spec,...patch}),null);
 for(const s of [null,undefined,{},'stove.copper'])assert.equal(cookWorkspaceProfileForSpec(s),null);
});
test('actual distinct QA geometry supports the unchanged real pot at every cardinal yaw',()=>{
 const pot=actualPotTriangles(),control=controlGLB(),faces=controlGeometry().triangles,center=[.256038538104774,.985,-.10038538609];
 assert.equal(control.triangles,60);assert.equal(pot.length,228);assert.equal(control.vertices,120);
 assert.ok(!Object.hasOwn(COOK_WORKSPACE_ASSETS,control.spec.sha256));assert.equal(cookWorkspaceProfileForSpec(control.spec),null);
 assert.equal(control.bytes.readUInt32LE(8),control.bytes.length);
 for(const yaw of [0,90,180,270]){
  const angle=yaw*Math.PI/180,move=p=>[11.3+p[0]*Math.cos(angle)+p[2]*Math.sin(angle),p[1],1.5-p[0]*Math.sin(angle)+p[2]*Math.cos(angle)],map=f=>f.map(t=>t.map(move));
  const good=measureModernStoveContact(map(faces),map(pot),move(center),60);assert.equal(good.ok,true,JSON.stringify({yaw,good}));
  assert.equal(good.crossings.total,0);assert.equal(good.ordering.penetrating,0);assert.equal(good.support.axisInside,true);assert.ok(good.support.coverage>=.1);
  for(const top of [.9749,.9949]){
   const bad=measureModernStoveContact(map(controlGeometry(top).triangles),map(pot),move(center),60);assert.equal(bad.ok,false,JSON.stringify({yaw,top,bad}));
  }
 }
});
test('production consumers retain one shared admission function and no control SKU',()=>{
 const kitchen=readFileSync(new URL('../src/a5-kitchen-motion.mjs',import.meta.url),'utf8');
 assert.ok(kitchen.includes('return fittedCookProfile(sku)!==null;'));
 for(const path of ['src/a5-kitchen-motion.mjs','src/game.js','src/meshy-visual.js','src/meshy-mira-visual.js','src/a5-world-special-motion.mjs'])assert.ok(!readFileSync(new URL('../'+path,import.meta.url),'utf8').includes('stove.qa.cooking-control'));
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 assert.ok(html.includes('"./src/cook-workspace-profile.mjs":"./src/cook-workspace-profile.mjs?v=cook-workspace-v1"'));
 assert.ok(pages.includes('src/cook-workspace-profile.mjs'));
});
