import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PREP_BOARD,prepStrokePoint,attachPrepBoard,beginPrepBoardStroke,syncPrepBoard} from '../src/prep-board-visual.mjs';
import {createHash} from 'node:crypto';
const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
const motion=readFileSync(new URL('../src/a5-kitchen-motion.mjs',import.meta.url),'utf8');
test('KPROP-02 exact source, budget and embedded GLB identity',()=>{
 const b=readFileSync(new URL('../assets/props/cutting-board-a2-528c764a.glb',import.meta.url));
 assert.equal(b.length,261868);assert.equal(createHash('sha256').update(b).digest('hex'),'528c764a6e68ce6cb8cb6228f5ce2d96ffd6e9df7e69532a512fb7d4250a80eb');
 const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.equal(g.accessors[g.meshes[0].primitives[0].attributes.POSITION].count,2313);
});
test('KPROP-02 exact shared phase trajectory and bare-worktop fallback',()=>{
 for(const legacy of [false,true])for(const sign of [-1,1])for(let i=0;i<48;i++){
  const t=i*Math.PI/24,a=prepStrokePoint(sign,Math.sin(t),Math.cos(t),legacy),b=prepStrokePoint(sign,Math.sin(t),Math.cos(t),legacy,PREP_BOARD);
  assert.equal(b.x,a.x);assert.ok(Math.abs(b.y-a.y-PREP_BOARD.heightOffset)<1e-12);assert.ok(Math.abs(b.z-a.z-.005)<1e-12);assert.ok(b.y>=PREP_BOARD.top+.00599);
 }
 assert.match(motion,/prepStrokePoint\(sign,Math.sin\(t\),Math.cos\(t\),legacy,board.layout\)/);
 assert.match(motion,/prepStrokePoint\(sign,sin,cos,true,board.layout\)/);
});
class Entity{
 constructor(name){this.name=name;this.children=[];this.enabled=true;}
 addChild(o){this.children.push(o);o.parent=this;}
 setLocalPosition(...p){this.position=p;}
 once(type,f){this[type]=f;}
 destroy(){this.destroyed=true;}
}
class Asset{
 constructor(){this.callbacks=[];this.resource={instantiateRenderEntity:()=>({findComponents:()=>[{meshInstances:[{node:{},mesh:{getPositions(p){for(let i=0;i<2313;i++)p.push(0,i===0?.018:0,0)}}}]}],destroy(){}})};}
 once(type,f){this[type]=f;}
 ready(f){this.callbacks.push(f);}
}
test('KPROP-02 loading, single shared asset, fixture ownership, active-only selection and late disposal',()=>{
 const loaded=[];const app={assets:{add(){},load(a){loaded.push(a)}}},pc={Asset,Entity};
 const a=new Entity('a'),b=new Entity('b');attachPrepBoard(pc,app,a,x=>x);attachPrepBoard(pc,app,b,x=>x);attachPrepBoard(pc,app,a,x=>x);
 assert.equal(loaded.length,1);assert.equal(a.children.length,1);assert.deepEqual(beginPrepBoardStroke(a),{waiting:true,layout:null});
 assert.equal(syncPrepBoard(a,true),false);b.children[0].destroy();loaded[0].callbacks.forEach(f=>f());
 assert.equal(syncPrepBoard(a,true),false);assert.equal(beginPrepBoardStroke(a).layout,PREP_BOARD);assert.equal(syncPrepBoard(a,true),true);
 assert.equal(syncPrepBoard(a,false),false);assert.equal(syncPrepBoard(a,true),false);
 assert.equal(beginPrepBoardStroke(b).layout,null);
});
test('KPROP-02 load failure preserves old trajectory without board',()=>{
 const loaded=[];const app={assets:{add(){},load(a){loaded.push(a)}}},pc={Asset,Entity},a=new Entity('a');
 attachPrepBoard(pc,app,a,x=>x);loaded[0].error();assert.deepEqual(beginPrepBoardStroke(a),{waiting:false,layout:null});assert.equal(syncPrepBoard(a,true),false);
});
test('KPROP-02 game uses fixture-owned overlay and resets ingredient proxy on exit',()=>{
 assert.match(source,/attachPrepBoard\(pc,app,node,markFurnitureOverlay\)/);
 assert.match(source,/syncPrepBoard\(node,active\|\|directPrep\)/);
 assert.match(source,/board\?PREP_BOARD.ingredientPosition:\[-.17,.9925,-.27\]/);
 assert.match(source,/board\?PREP_BOARD.ingredientScale:\[.36,.095,.25\]/);
});
