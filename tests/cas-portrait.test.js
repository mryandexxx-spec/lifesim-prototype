import test from 'node:test';
import assert from 'node:assert/strict';
import {portraitMeshes,captureCasPortraitCanvas,captureEditorPortraitCanvas,resolveEditorPortraitActor,createActivePortraitHydrator} from '../src/cas-portrait-capture.mjs';

test('portrait layer uses only enabled exact subject meshes, not disabled stand-ins or other residents',()=>{
 const subject={enabled:true},active={enabled:true,parent:subject},disabled={enabled:false,parent:subject},child={enabled:true,parent:disabled},other={enabled:true};
 const real={visible:true},hidden={visible:false},fake={},foreign={};
 subject.findComponents=kind=>kind==='render'?[{entity:active,meshInstances:[real,hidden]},{entity:child,meshInstances:[fake]},{entity:other,meshInstances:[foreign]}]:[{entity:active,meshInstances:[real]}];
 assert.deepEqual(portraitMeshes(subject),[real]);
 assert.deepEqual(portraitMeshes(null),[]);
});
test('cold cache: one exact capture, unsafe actor deferred, warm cache reused, changed appearance invalidated',async()=>{
 const images=new Map([['b:1','already']]),keys={a:'a:1',b:'b:1'},eligible=new Set(['b']);let reads=0,captures=0,writes=0,clock=0;
 const cache={peek:k=>images.get(k),read:async k=>{reads++;return images.get(k)},write:async(k,v)=>{writes++;images.set(k,v);return true}};
 const q=createActivePortraitHydrator({cache,keyFor:id=>keys[id],eligible:id=>eligible.has(id),capture:async id=>{captures++;return 'image-'+keys[id]},now:()=>clock});
 await q.pump(['a','b']);assert.equal(captures,0);assert.equal(q.status().find(x=>x.id==='b').source,'cache');
 eligible.add('a');await Promise.all([q.pump(['a','b']),q.pump(['a','b'])]);assert.equal(captures,1);assert.equal(writes,1);
 await q.pump(['a','b']);assert.equal(captures,1);assert.equal(images.get('a:1'),'image-a:1');
 keys.a='a:2';await q.pump(['a','b']);assert.equal(captures,2);assert.equal(images.get('a:2'),'image-a:2');
 const warm=createActivePortraitHydrator({cache,keyFor:id=>keys[id],eligible:()=>true,capture:async()=>{throw Error('must not capture cached photo')}});
 await warm.pump(['a','b']);assert.ok(warm.status().every(row=>row.source==='cache'&&row.attempts===0));
 await q.pump(['b']);assert.deepEqual(q.status().map(row=>row.id),['b']);
});
test('failed capture has bounded retry and a stale appearance cannot receive the former photo',async()=>{
 let key='a:1',clock=0,captures=0,release;
 const images=new Map(),cache={peek:k=>images.get(k),read:async()=>null,write:async(k,v)=>{images.set(k,v);return true}};
 const q=createActivePortraitHydrator({cache,keyFor:()=>key,eligible:()=>true,now:()=>clock,retryMs:10,maxAttempts:2,capture:async()=>{captures++;return null}});
 await q.pump(['a']);await q.pump(['a']);assert.equal(captures,1);clock=10;await q.pump(['a']);clock=100;await q.pump(['a']);assert.equal(captures,2);
 const fresh=createActivePortraitHydrator({cache,keyFor:()=>key,eligible:()=>true,capture:()=>new Promise(resolve=>{release=resolve})});
 const pending=fresh.pump(['a']);await Promise.resolve();await Promise.resolve();assert.equal(typeof release,'function');key='a:2';release('old');await pending;assert.equal(images.size,0);
});
test('isolated render pass removes all temporary resources on success and render failure',async()=>{
 for(const failure of [false,true]){
  const disposed=[],children=[],layers=[],mesh={},subject={enabled:true};subject.findComponents=kind=>kind==='render'?[{entity:subject,meshInstances:[mesh]}]:[];
  class Texture{destroy(){disposed.push('texture')}}
  class RenderTarget{destroy(){assert.notEqual(device.getRenderTarget(),this);disposed.push('target')}}
  class Layer{constructor(){this.id=55}addMeshInstances(m){assert.deepEqual(m,[mesh])}clearMeshInstances(){}}
  class Entity{constructor(name){this.name=name}addComponent(kind,options){this[kind]=options}setPosition(){}lookAt(){}setEulerAngles(){}destroy(){const i=children.indexOf(this);if(i>=0)children.splice(i,1);disposed.push(this.name)}}
  const pc={Texture,RenderTarget,Layer,Entity,Color:class{},Vec3:class{constructor(x,y,z){Object.assign(this,{x,y,z})}},PIXELFORMAT_RGBA8:1,PROJECTION_ORTHOGRAPHIC:1};
  const originalTarget={name:'normal'};let activeTarget=originalTarget,readCount=0,depth=0;
  const device={getRenderTarget:()=>activeTarget,setRenderTarget:t=>{activeTarget=t},updateBegin(){assert.equal(depth++,0)},updateEnd(){assert.equal(--depth,0)},readPixels(x,y,w,h,rgba){assert.deepEqual([x,y,w,h],[0,0,128,128]);assert.ok(activeTarget instanceof RenderTarget);rgba.fill(100);readCount++}};
  const app={graphicsDevice:device,scene:{layers:{push:l=>layers.push(l),remove:l=>layers.splice(layers.indexOf(l),1)}},root:{addChild:e=>children.push(e)},render(){assert.equal(children.length,3);assert.equal(layers.length,1);assert.ok(children[0].camera.renderTarget);if(failure)throw Error('render failed')}};
  const document={createElement:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(128*128*4)}),putImageData(){}})})};
  const result=await captureCasPortraitCanvas({pc,app,subject,head:{x:1,y:2,z:3},yaw:0,document});
  assert.equal(Boolean(result),!failure);assert.equal(children.length,0);assert.equal(layers.length,0);assert.equal(disposed.length,5);assert.equal(activeTarget,originalTarget);assert.equal(depth,0);assert.equal(readCount,failure?0:1);
 }
});

test('editor native camera copies actual pixels before restoring position and projection, even on failure',()=>{
 for(const failure of [false,true]){
  const original={clone(){return this}},rotation={clone(){return this}},events=[];
  const entity={enabled:true,getPosition:()=>original,getRotation:()=>rotation,setPosition(...args){events.push(args[0]===original?'restore-position':'portrait-position')},setRotation(r){assert.equal(r,rotation);events.push('restore-rotation')},lookAt(){events.push('look')}};
  const camera={enabled:true,entity,projection:7,orthoHeight:2};
  const source={width:200,height:300};
  const pc={PROJECTION_ORTHOGRAPHIC:1,Vec3:class{constructor(x,y,z){Object.assign(this,{x,y,z})}}};
  const app={graphicsDevice:{canvas:source},root:{findComponents:()=>[camera]},render(){events.push(camera.projection===1?'portrait-render':'restore-render')}};
  const doc={createElement:()=>({getContext:()=>({drawImage(s,...args){assert.equal(s,source);assert.deepEqual(args,[0,50,200,200,0,0,128,128]);events.push('copy');if(failure)throw Error('copy failed')}})})};
  const result=captureEditorPortraitCanvas({pc,app,head:{x:1,y:2,z:3},yaw:0,document:doc});
  assert.equal(Boolean(result),!failure);assert.equal(camera.projection,7);assert.equal(camera.orthoHeight,2);
  assert.deepEqual(events,['portrait-position','look','portrait-render','copy','restore-position','restore-rotation','restore-render']);
 }
});

test('editor resolves the actual entity owner, not a foreign engine singleton',()=>{
 const v={x:1,y:2,z:3,clone(){return {...this,set(x,y,z){Object.assign(this,{x,y,z});return this}}}};
 const root={},app={root,graphicsDevice:{}},foreign={root:{},graphicsDevice:{}};
 const model={_app:app,parent:root,getRotation:()=>({transformVector:()=>({x:0,z:1})})};
 const head={name:'head',parent:model,getPosition:()=>v};
 const result=resolveEditorPortraitActor({model,bones:[head]},foreign);
 assert.equal(result.app,app);assert.equal(result.head,v);assert.equal(result.yaw,0);
 assert.equal(resolveEditorPortraitActor({model,bones:[{...head,parent:foreign.root}]},foreign),null);
 assert.equal(resolveEditorPortraitActor(null,foreign),null);
});
