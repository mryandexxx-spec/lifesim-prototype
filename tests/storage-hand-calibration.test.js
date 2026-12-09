import test from 'node:test';
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import {readStorageHandCalibrationSource,storageHandSourceKey,createStorageHandCalibrationCache,validStorageHandCalibration,storageHandCalibrationFits,applyStorageHandCalibration} from '../src/storage-hand-calibration.mjs';
import {STORAGE_HAND_CALIBRATIONS} from '../src/storage-hand-calibrations.mjs';
function fixture(){
 const root=new pc.GraphNode('source'),wrist=new pc.GraphNode('wrist.R');root.addChild(wrist);
 const bones=[root,wrist],digits=[];
 for(let i=0;i<5;i++){
  const chain=[];let parent=wrist;
  for(let j=0;j<3;j++){const b=new pc.GraphNode('finger'+(i+1)+'-'+(j+1)+'.R');parent.addChild(b);b.setLocalPosition(j===0?(2-i)*.02:0,j===0?.08:.025,0);bones.push(b);chain.push(b);parent=b;}
  digits.push(chain);
 }
 const binds=bones.map(b=>b.getWorldTransform().clone().invert()),positions=[],joints=[],weights=[],ids=[];
 for(let i=0;i<5;i++){
  const b=digits[i][1],p=b.getPosition(),bone=bones.indexOf(b),offset=positions.length/3;
  for(const [x,y,z] of [[-.004,0,0],[.004,0,0],[0,.008,0]]){positions.push(p.x+x,p.y+y,p.z+z);joints.push(bone,0,0,0);weights.push(1,0,0,0);}
  ids.push(offset,offset+1,offset+2);
 }
 const mesh={primitive:[{type:pc.PRIMITIVE_TRIANGLES,base:0,count:ids.length,indexed:true}],getPositions:a=>a.push(...positions),getIndices:a=>a.push(...ids),getVertexStream:(k,a)=>a.push(...(k===pc.SEMANTIC_BLENDINDICES?joints:weights))};
 const mi={visible:true,mesh,skinInstance:{bones,skin:{inverseBindPose:binds}}};
 const components=[{enabled:true,entity:{enabled:true,parent:null},meshInstances:[mi]}],model={findComponents:()=>components},hand={wrist,digits,knuckles:digits.slice(1).map(c=>c[0])};
 return {root,bones,binds,positions,joints,weights,ids,mi,components,model,hand};
}
const profile=key=>({version:1,key,side:'R',section:[.02,.02],span:.132,back:.074,parameters:[.02,-.03,20,...Array.from({length:5},()=>[45,60,30]).flat(),-20]});

test('cached admitted skin is revoked immediately when active morph changes on the same live wrist',async()=>{
 const f=fixture(),deltas=Array(f.positions.length).fill(0);deltas[0]=.004;let weight=0;
 f.mi.morphInstance={morph:{targets:[{morphPositions:true,deltaPositions:deltas}]},getWeight:()=>weight};
 const key=await storageHandSourceKey(readStorageHandCalibrationSource(pc,f.model,f.hand,'R'));
 const cache=createStorageHandCalibrationCache(pc,[profile(key)]),read=()=>cache.get(f.model,f.hand,'R');
 const first=read();await first.completion;assert.equal(first.status,'ready');
 weight=1;const changed=read();assert.notEqual(changed,first);assert.equal(changed.profile,null);assert.equal(changed.status,'pending');
 await changed.completion;assert.equal(changed.status,'unsupported-source');assert.notEqual(changed.key,key);
 weight=0;const restored=read();assert.equal(restored.profile,null);await restored.completion;assert.equal(restored.status,'ready');
});

test('scale, bind and render-buffer revision cannot retain an earlier grip; new actions reread in-place source edits',async()=>{
 for(const change of [f=>f.root.setLocalScale(1.02,1.02,1.02),f=>{f.binds[2].data[12]+=.002;},f=>{f.mi.mesh={...f.mi.mesh};f.positions[0]+=.002;}]){
  const f=fixture(),key=await storageHandSourceKey(readStorageHandCalibrationSource(pc,f.model,f.hand,'R'));
  const cache=createStorageHandCalibrationCache(pc,[profile(key)]),first=cache.get(f.model,f.hand,'R');await first.completion;assert.equal(first.status,'ready');
  change(f);const changed=cache.get(f.model,f.hand,'R');assert.notEqual(changed,first);assert.equal(changed.profile,null);await changed.completion;assert.equal(changed.status,'unsupported-source');
 }
 const f=fixture(),key=await storageHandSourceKey(readStorageHandCalibrationSource(pc,f.model,f.hand,'R'));
 const cache=createStorageHandCalibrationCache(pc,[profile(key)]);await cache.get(f.model,f.hand,'R').completion;
 f.positions[0]+=.002;
 const nextAction=cache.get(f.model,f.hand,'R',true);assert.equal(nextAction.profile,null);await nextAction.completion;assert.equal(nextAction.status,'unsupported-source');
 // Buffer content has no PlayCanvas revision counter: explicit invalidation
 // is required for an in-place CPU edit within the same action.
 f.positions[0]-=.002;cache.invalidate(f.hand.wrist);
 const invalidated=cache.get(f.model,f.hand,'R');assert.equal(invalidated.profile,null);await invalidated.completion;assert.equal(invalidated.status,'ready');
});

test('pending digest cannot admit a replaced or changed source after asynchronous completion',async()=>{
 const f=fixture(),key=await storageHandSourceKey(readStorageHandCalibrationSource(pc,f.model,f.hand,'R')),pending=[];
 const cache=createStorageHandCalibrationCache(pc,[profile(key)],()=>new Promise(resolve=>pending.push(resolve)));
 const first=cache.get(f.model,f.hand,'R');f.mi.mesh={...f.mi.mesh};
 const second=cache.get(f.model,f.hand,'R');pending[0](key);await first.completion;assert.equal(first.profile,null);assert.equal(second.status,'pending');
 f.root.setLocalScale(1.02,1.02,1.02);pending[1](key);await second.completion;assert.equal(second.profile,null);assert.equal(second.status,'stale-source');
});

test('stable live-pose updates reuse the cache without extracting or hashing skin every frame',async()=>{
 const f=fixture(),key=await storageHandSourceKey(readStorageHandCalibrationSource(pc,f.model,f.hand,'R'));
 let reads=0,hashes=0;const positions=f.mi.mesh.getPositions;f.mi.mesh.getPositions=a=>{reads++;positions(a);};
 const cache=createStorageHandCalibrationCache(pc,[profile(key)],source=>{hashes++;return storageHandSourceKey(source);});
 const first=cache.get(f.model,f.hand,'R');await first.completion;assert.equal(first.status,'ready');
 for(let i=0;i<120;i++){
  f.root.setEulerAngles(0,i,0);f.root.setPosition(i,0,-i);f.hand.digits[2][1].setLocalEulerAngles(i,0,0);
  assert.equal(cache.get(f.model,f.hand,'R'),first);
 }
 assert.equal(reads,1);assert.equal(hashes,1);
});

test('hand calibration source identity follows geometry, skin and topology, independently of live pose',async()=>{
 const f=fixture(),read=()=>readStorageHandCalibrationSource(pc,f.model,f.hand,'R');
 const source=read();assert.ok(source&&source.vertices===15&&source.faces===5);
 const key=await storageHandSourceKey(source);assert.match(key,/^[a-f0-9]{64}$/);
 f.root.setEulerAngles(0,90,0);f.root.setPosition(7,1,-2);f.hand.digits[2][1].setLocalEulerAngles(35,0,0);
 assert.equal(await storageHandSourceKey(read()),key,'animation and instance pose cannot choose a different source profile');
 f.positions[0]+=.001;assert.notEqual(await storageHandSourceKey(read()),key);f.positions[0]-=.001;
 const old=f.ids[1];f.ids[1]=f.ids[2];f.ids[2]=old;assert.notEqual(await storageHandSourceKey(read()),key,'a winding change is a different source');
});

test('non-hand donor palettes cannot replace the body hand bind calibration',async()=>{
 const f=fixture(),read=()=>readStorageHandCalibrationSource(pc,f.model,f.hand,'R'),key=await storageHandSourceKey(read());
 const mesh={...f.mi.mesh,getVertexStream:(k,a)=>a.push(...(k===pc.SEMANTIC_BLENDINDICES?Array(f.joints.length).fill(0):f.weights))};
 f.components.push({enabled:true,entity:{enabled:true,parent:null},meshInstances:[{...f.mi,mesh,skinInstance:{bones:f.bones,skin:{inverseBindPose:f.binds.map(b=>b.clone().setTranslate(1,2,3))}}}]});
 assert.equal(await storageHandSourceKey(read()),key);
});

test('missing active morph or invalid skin data cannot produce an admitted source',()=>{
 const f=fixture(),read=()=>readStorageHandCalibrationSource(pc,f.model,f.hand,'R');
 f.mi.morphInstance={morph:{targets:[{morphPositions:true}]},getWeight:()=>1};assert.equal(read(),null);
 f.mi.morphInstance=null;f.weights[0]=.5;assert.throws(read,/Unnormalised/);
});

test('the same writer applies source-owned anatomical rotations without changing joint lengths or root',()=>{
 const f=fixture(),source=readStorageHandCalibrationSource(pc,f.model,f.hand,'R'),p=profile('a'.repeat(64));
 assert.ok(validStorageHandCalibration(p));
 const root=f.root.getPosition().clone(),lengths=f.hand.digits.map(c=>c.slice(1).map((b,j)=>b.getPosition().distance(c[j].getPosition()))),writes=new Map(source.joints.flat().map(j=>[j.bone,{before:j.bone.getLocalRotation().clone()}]));
 assert.equal(applyStorageHandCalibration(pc,source,p,1,writes),true);
 assert.equal(f.root.getPosition().distance(root),0);
 for(let i=0;i<5;i++)for(let j=1;j<3;j++)assert.ok(Math.abs(f.hand.digits[i][j].getPosition().distance(f.hand.digits[i][j-1].getPosition())-lengths[i][j-1])<1e-6);
 const before=f.hand.digits[0][0].getLocalRotation().clone();writes.delete(f.hand.digits[4][2]);
 assert.equal(applyStorageHandCalibration(pc,source,p,1,writes),false);assert.equal(before.equals(f.hand.digits[0][0].getLocalRotation()),true,'invalid ownership must fail before any write');
});

test('profile admission is exact source data and measured handle class, with no identity selectors',()=>{
 assert.equal(STORAGE_HAND_CALIBRATIONS.length,4);
 assert.ok(STORAGE_HAND_CALIBRATIONS.every(validStorageHandCalibration));
 assert.equal(new Set(STORAGE_HAND_CALIBRATIONS.map(p=>p.key)).size,4);
 const p=profile('a'.repeat(64)),handle={side:'R',section:[.02,.02],clearSpan:.132,backClearance:.074};
 assert.ok(storageHandCalibrationFits(p,handle));
 for(const h of [{...handle,side:'L'},{...handle,section:[.01,.02]},{...handle,clearSpan:.1},{...handle,backClearance:.04}])assert.equal(storageHandCalibrationFits(p,h),false);
 for(const v of [{...p,key:'unknown'},{...p,parameters:[...p.parameters.slice(0,18),NaN]},{...p,parameters:p.parameters.slice(1)},{...p,version:2}])assert.equal(validStorageHandCalibration(v),false);
});

test('hand calibration stays a render-only shared capability and its new modules are in the actual Pages inventory',async()=>{
 const {readFileSync}=await import('node:fs');
 const controller=readFileSync(new URL('../src/storage-reach-preview.mjs',import.meta.url),'utf8'),game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8'),pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 for(const source of [controller,readFileSync(new URL('../src/storage-hand-calibrations.mjs',import.meta.url),'utf8')]){
  assert.doesNotMatch(source,/['"](?:alex|mira|resident_\d+|dresser\.reed|wardrobe\.classic)['"]/,'interaction code and calibration data must not select resident or SKU identities');
 }
 assert.ok(game.indexOf('storageReachPreview.prepare(rig);')<game.indexOf("if(action?.phase!=='using'||!['dresser','wardrobe'].includes(action.id))continue;",game.indexOf('const storageOwners=new Set();')),'immutable-source warmup must not depend on entering a use phase');
 for(const file of ['storage-hand-calibration.mjs','storage-hand-calibrations.mjs'])assert.match(pages,new RegExp('cp src/[^\\n]*src/'+file.replaceAll('.','\\.')+'[^\\n]*site/src/'));
 assert.doesNotMatch(controller,/localStorage|tickHousehold|setTimeout/);
});
