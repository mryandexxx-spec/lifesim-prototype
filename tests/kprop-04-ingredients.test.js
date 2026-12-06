import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {KITCHEN_RECIPES} from '../src/kitchen.js';
import {INGREDIENT_PROPS,prepIngredientPlan,attachPrepIngredients,syncPrepIngredients} from '../src/prep-ingredients-visual.mjs';
const plans={
 'cook.soup':['vegetables'],'cook.herb-soup':['vegetables','herbs'],'cook.pancakes':['flour','milk'],'cook.pasta':['vegetables','spaghetti'],'cook.gratin':['vegetables','cream'],'cook.grain-bowl':['vegetables','rice'],'cook.herb-noodles':['spaghetti','cream','herbs'],'cook.roast-tray':['vegetables','rice','cream'],'cook.festival-pie':['flour','milk','herbs']
};
test('KPROP04 all actual recipes select exact category props',()=>{
 assert.deepEqual(Object.keys(KITCHEN_RECIPES).sort(),Object.keys(plans).sort());
 for(const [id,keys] of Object.entries(plans)){
  const recipe=KITCHEN_RECIPES[id],plan=prepIngredientPlan(id);
  assert.deepEqual(plan,keys);assert.equal(prepIngredientPlan(id),plan);assert.ok(Object.isFrozen(plan));
  const categories=plan.map(k=>['flour','rice','spaghetti'].includes(k)?'grains':['milk','cream'].includes(k)?'dairy':k);
  assert.deepEqual(categories.sort(),Object.keys(recipe.requires).sort());
 }
 assert.deepEqual(prepIngredientPlan('invalid'),[]);assert.deepEqual(prepIngredientPlan(null,true),['vegetables']);
});
test('KPROP04 exact seven assets and deploy inventories',()=>{
 const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 for(const s of Object.values(INGREDIENT_PROPS)){
  const b=readFileSync(new URL('../'+s.url,import.meta.url));assert.equal(b.length,s.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),s.sha256);
  const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.equal(j.meshes.length,1);assert.equal(j.materials.length,s.materials);
  assert.equal(j.meshes[0].primitives.reduce((n,p)=>n+j.accessors[p.indices].count/3,0),s.triangles);
  assert.ok(pages.includes(s.url.slice(2))&&sw.includes(s.url.slice(2)));
 }
 assert.ok(pages.includes('src/prep-ingredients-visual.mjs')&&pages.includes('assets/props/prep-ingredients.NOTICE.txt'));
});
class Entity{constructor(name){this.name=name;this.enabled=true;this.children=[];}addChild(o){this.children.push(o);o.parent=this;}setLocalPosition(...p){this.position=p;}once(k,f){this[k]=f;}destroy(){this.destroyed=true;this.destroyedCb?.();}}
class Asset{constructor(name){this.name=name;this.callbacks=[];this.resource={instantiateRenderEntity:()=>({findComponents:()=>[{meshInstances:[{node:{},mesh:{getPositions(p){p.push(0,0,0,1,1,1,0,1,0)}}}]}],destroy(){}})};}once(k,f){this[k]=f;}ready(f){this.callbacks.push(f);}}
test('KPROP04 shared load, lazy admission, recipe switch, hide and fallback',()=>{
 const loads=[],app={assets:{add(){},load(a){loads.push(a)}}},pc={Asset,Entity},a=new Entity('a'),b=new Entity('b'),fa=new Entity('fallback'),fb=new Entity('fallback');
 attachPrepIngredients(pc,app,a,fa,x=>x);attachPrepIngredients(pc,app,b,fb,x=>x);attachPrepIngredients(pc,app,a,fa,x=>x);
 assert.equal(loads.length,7);assert.equal(a.children.length,1);const root=a.children[0];assert.equal(root.children.length,0);
 syncPrepIngredients(a,fa,true,true,'cook.pancakes');assert.equal(fa.enabled,false);assert.equal(root.children.length,0);
 syncPrepIngredients(a,fa,true,true,'cook.soup');assert.equal(fa.enabled,true);
 loads.forEach(x=>x.callbacks.forEach(f=>f()));
 syncPrepIngredients(a,fa,true,true,'cook.soup');assert.equal(fa.enabled,false);assert.equal(root.children.length,1);assert.equal(root.children[0].enabled,true);
 syncPrepIngredients(a,fa,true,true,'cook.pancakes');assert.equal(fa.enabled,false);assert.equal(root.children.length,3);assert.equal(root.children[0].enabled,false);
 syncPrepIngredients(a,fa,true,true,'cook.soup');assert.equal(root.children.length,3);assert.equal(root.children[0].enabled,true);
 syncPrepIngredients(a,fa,false,false,'cook.soup');assert.equal(root.enabled,false);assert.equal(fa.enabled,false);assert.ok(root.children.every(x=>!x.enabled));
 assert.equal(syncPrepIngredients({},fa,true,true,'cook.soup'),false);
});

test('KPROP04 actual runtime attaches only qualified prep and selects the fixture owner recipe',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(source,/import \{attachPrepIngredients,syncPrepIngredients,prepIngredientsReceipt\} from '\.\/prep-ingredients-visual\.mjs';/);
 assert.match(source,/if\(hasFittedPrep\(item\.itemDefinitionId\)&&furnitureVisualMode!=='legacy'\)attachPrepIngredients\(pc,app,node,chopped,markFurnitureOverlay\);/);
 const start=source.indexOf('// F4G appliance animation is visual-only;');
 assert.ok(start>=0);
 const end=source.indexOf('// Every visible plate',start);
 assert.ok(end>start);
 const block=source.slice(start,end);
 assert.match(block,/resident\?\.action\?\.id==='cook'&&resident\.action\.phase==='using'/);
 assert.match(block,/resident\.action\.cookStage==='preparing'&&\s*resident\.action\.prepInstanceId===item\.instanceId/);
 assert.match(block,/const active=Boolean\(actor\)&&item\.location==='home'&&!furnishMode;/);
 assert.match(block,/a\?\.id==='prep'&&a\.phase==='using'&&a\.targetInstanceId===item\.instanceId/);
 assert.match(block,/const board=syncPrepBoard\(node,active\|\|directPrep\);/);
 assert.match(block,/syncPrepIngredients\(node,chopped,active\|\|directPrep,board,actor\?\.action\?\.recipeId,!active&&directPrep\)/);
 assert.match(block,/if\(!handled\)chopped\.enabled=active\|\|directPrep;/);
 assert.match(block,/syncPrepBowl\(node,bowl,active\)/);
});
