import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {PREP_BOWL,attachPrepBowl,syncPrepBowl} from '../src/prep-bowl-visual.mjs';
const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
test('KPROP03 exact approved hollow bowl asset and published module',()=>{
 const b=readFileSync(new URL('../assets/props/prep-bowl-a1-0062fdf0.glb',import.meta.url));
 assert.equal(b.length,138536);assert.equal(createHash('sha256').update(b).digest('hex'),'0062fdf0b5a4796bb3e7868e3e0217f1fbeded5b90cb9a0870024fff2066b485');
 const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.equal(g.materials.length,1);assert.equal(g.accessors[g.meshes[0].primitives[0].indices].count/3,2700);
 const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');for(const f of ['src/prep-bowl-visual.mjs','assets/props/prep-bowl-a1-0062fdf0.glb','assets/props/prep-bowl-a1.NOTICE.txt'])assert.ok(pages.includes(f));
});
class Entity{constructor(name){this.name=name;this.enabled=true;this.children=[];}addChild(o){this.children.push(o);o.parent=this;}setLocalPosition(...p){this.position=p;}once(k,f){this[k]=f;}destroy(){this.destroyed=true;}}
class Asset{constructor(){this.callbacks=[];this.resource={instantiateRenderEntity:()=>({findComponents:()=>[{meshInstances:[{node:{},mesh:{getPositions(p){for(let i=0;i<30;i++)p.push(...PREP_BOWL.bounds);}}}]}],destroy(){}})};}once(k,f){this[k]=f;}ready(f){this.callbacks.push(f);}}
function fixture(){const loads=[],app={assets:{add(){},load(a){loads.push(a)}}},pc={Asset,Entity};return {loads,app,pc};}
test('KPROP03 shared asset, late admission while active, no action-based fallback, disposed callback',()=>{
 const {loads,app,pc}=fixture(),a=new Entity('a'),b=new Entity('b'),fa=new Entity('fallback'),fb=new Entity('fallback');
 attachPrepBowl(pc,app,a,fa,x=>x);attachPrepBowl(pc,app,b,fb,x=>x);attachPrepBowl(pc,app,a,fa,x=>x);
 assert.equal(loads.length,1);assert.equal(a.children.length,1);assert.deepEqual(a.children[0].position,PREP_BOWL.center);
 assert.equal(syncPrepBowl(a,fa,true),false);assert.equal(fa.enabled,true);
 b.children[0].destroy();loads[0].callbacks.forEach(f=>f());
 assert.equal(fa.enabled,false);assert.equal(a.children[0].enabled,true);assert.equal(b.children[0].children.length,0);
 assert.equal(syncPrepBowl(a,fa,false),false);assert.equal(fa.enabled,false);assert.equal(syncPrepBowl(a,fa,true),true);assert.equal(fa.enabled,false);
});
test('KPROP03 missing asset retains old primitive, unrelated fixtures unchanged',()=>{
 const {loads,app,pc}=fixture(),a=new Entity('a'),fa=new Entity('fallback');
 attachPrepBowl(pc,app,a,fa,x=>x);loads[0].error();loads[0].callbacks.forEach(f=>f());
 assert.equal(syncPrepBowl(a,fa,true),false);assert.equal(fa.enabled,true);assert.equal(syncPrepBowl({},fa,false),false);assert.equal(fa.enabled,false);
});
test('KPROP03 actual game binds fixture and existing active flag',()=>{
 assert.match(source,/hasFittedPrep\(item\.itemDefinitionId\)&&furnitureVisualMode!=='legacy'\)attachPrepBowl\(pc,app,node,prepBowl,markFurnitureOverlay\)/);
 assert.match(source,/syncPrepBowl\(node,bowl,active\)/);
});
