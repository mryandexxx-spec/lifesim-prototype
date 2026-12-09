import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONTACT_LIMIT,CONTACT_SIZE,CONTACT_TEXTURE_BYTES,CONTACT_PLANE_Y,contactPixels,contactPose,createWorldContactShadows} from '../src/world-contact-render.js';
const floor=()=>({kind:'floor',y:0,walkable:true});
const row={id:'a',visible:true,blocked:false,action:null,position:{x:1,y:0,z:2}};
test('GFX04 alpha is symmetric, deterministic, zero at edges and smoothly fades',()=>{
 const a=contactPixels(),b=contactPixels();assert.deepEqual(a,b);assert.equal(a.length,64*64*4);
 const alpha=(x,y)=>a[(y*CONTACT_SIZE+x)*4+3];
 assert.equal(alpha(0,0),0);assert.equal(alpha(0,32),0);
 assert.ok(alpha(31,31)>250);assert.ok(alpha(31,31)>alpha(16,31));assert.ok(alpha(16,31)>alpha(3,31));
 assert.equal(alpha(11,25),alpha(52,38));assert.equal(CONTACT_TEXTURE_BYTES,21844);assert.equal(CONTACT_LIMIT,4);assert.ok(CONTACT_PLANE_Y>.045+.012/2&&CONTACT_PLANE_Y<.06);
});
test('GFX04 admits finite ground idle and walk, excludes privacy, height, pool, edges and other actions',()=>{
 assert.deepEqual(contactPose(row,floor),{x:1,y:.057,z:2});
 assert.ok(contactPose({...row,action:'move',position:{...row.position,y:.08}},floor));
 for(const patch of [{visible:false},{blocked:true},{action:'swim'},{action:'seat'},{action:'bed'},{action:'shower'},{position:{x:1,y:.5,z:2}},{position:{x:NaN,y:0,z:2}}])
   assert.equal(contactPose({...row,...patch},floor),null);
 assert.equal(contactPose(row,()=>({kind:'pool-water',y:-.53,walkable:false})),null);
 assert.equal(contactPose(row,x=>x<.5?{kind:'yard',y:-.53,walkable:true}:floor()),null);
});
test('GFX04 actual shared material, four reused planes, exact positions and hide stale slots',()=>{
 const nodes=[],textures=[],materials=[];
 class Texture{constructor(d,o){Object.assign(this,o);this.data=new Uint8Array(64*64*4);textures.push(this)}lock(){return this.data}unlock(){}destroy(){this.destroyed=true}}
 class Material{constructor(){materials.push(this)}update(){}destroy(){this.destroyed=true}}
 class Entity{constructor(name){this.name=name;nodes.push(this)}addComponent(k,c){this[k]=c}setLocalScale(...s){this.scale=s}setPosition(x,y,z){this.p={x,y,z}}getPosition(){return this.p}destroy(){this.destroyed=true}}
 const pc={Texture,StandardMaterial:Material,Entity,Color:class{},PIXELFORMAT_RGBA8:7,LAYERID_WORLD:0};
 const app={graphicsDevice:{},root:{addChild(){}}};
 const off=createWorldContactShadows({pc,app,enabled:false,surfaceAt:floor});assert.equal(off.status().active,0);assert.equal(textures.length,0);
 const fx=createWorldContactShadows({pc,app,enabled:true,surfaceAt:floor});
 const rows=Array.from({length:6},(_,i)=>({...row,id:'r'+i,position:{x:i,y:0,z:2}}));
 fx.update(rows);assert.equal(fx.status().active,4);assert.equal(nodes.length,4);assert.equal(textures.length,1);assert.equal(materials.length,1);
 assert.ok(nodes.every(n=>n.render.material===materials[0]&&!n.render.castShadows&&!n.render.receiveShadows));
 assert.equal(materials[0].opacityMap,textures[0]);assert.equal(materials[0].depthWrite,false);
 assert.equal(fx.status().slots[3].position.x,3);
 fx.update([rows[5],rows[5],{...rows[2],blocked:true}]);assert.equal(fx.status().active,1);assert.equal(fx.status().slots[0].id,'r5');assert.equal(fx.status().slots[1].id,null);
 fx.update(rows,true);assert.equal(fx.status().active,0);assert.equal(nodes.length,4);
});
test('GFX04 game integration reads actual projected nodes, isolates CAS/editing and uses canonical surface',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(source,/createWorldContactShadows\(\{pc,app,enabled:contactMode!=='legacy'&&enhancedWorldLighting&&!experimentalWorldShadows/);
 assert.match(source,/if\(contactShadows\.status\(\)\.enabled\)/);
 assert.match(source,/if\(contactMode==='qa'\)window\.__LifeSimContactShadows=contactShadows\.status/);
 assert.match(source,/surfaceAt:\(x,z\)=>lotSurfaceAt\(game\.world,x,z\)/);
 assert.match(source,/studioSuspended\|\|document\.hidden\|\|buildMode\|\|furnishMode\|\|outdoorMode\|\|view\.distance>30/);
 assert.match(source,/position:node\?\.getPosition\(\)/);
 assert.match(source,/casCareFrames\.has\(id\)/);
 const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 assert.match(pages,/cp src\/world-contact-render\.js site\/src\//);
});
