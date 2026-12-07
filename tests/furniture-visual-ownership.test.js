import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createMeshyFurnitureVisual,markFurnitureOverlay,FURNITURE_SURFACES,FURNITURE_ASSET_HOLDS,furnitureOverlayPose} from '../src/meshy-furniture-visual.js';
import {meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureSpec} from '../src/meshy-furniture-policy.js';
import {bindNativeFurnitureParts,applyNativeFurnitureParts} from '../src/meshy-furniture-visual.js';

class Entity{
 constructor(name){this.name=name;this.enabled=true;this.parent=null;this.children=[];this.handlers=new Map();const tags=new Set();this.tags={add:(...v)=>v.forEach(x=>tags.add(x)),has:x=>tags.has(x)};this.p=[0,0,0];this.s=[1,1,1];this.r=[0,0,0];}
 addChild(n){n.parent=this;this.children.push(n);}
 once(name,fn){this.handlers.set(name,fn);}
 destroy(){this.handlers.get('destroy')?.();for(const n of [...this.children])n.destroy();if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}
 reparent(n){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);n.addChild(this);}
 setLocalPosition(...v){this.p=v;}setLocalScale(...v){this.s=v;}setLocalEulerAngles(...v){this.r=v;}
 getLocalPosition(){return {x:this.p[0],y:this.p[1],z:this.p[2]};}
 getLocalScale(){return {x:this.s[0],y:this.s[1],z:this.s[2]};}
 getLocalEulerAngles(){return {x:this.r[0],y:this.r[1],z:this.r[2]};}
 addRender(enabled=true){this.render={entity:this,enabled,meshInstances:[{visible:true}]};return this;}
 findComponents(){return [...(this.render?[this.render]:[]),...this.children.flatMap(n=>n.findComponents())];}
 findByName(name){if(this.name===name)return this;for(const child of this.children){const found=child.findByName(name);if(found)return found;}return null;}
}
class Asset{
 constructor(name,type,url){this.name=name;this.type=type;this.url=url;}
 ready(fn){this.ok=fn;}once(event,fn){this.error=fn;}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(sku='legacy.tv',options={}){
 const pending=[],errors=[],pc={Asset,Entity},app={assets:{add(){},load(a){pending.push(a);}}};
 const visual=createMeshyFurnitureVisual({pc,app,onError:(...v)=>errors.push(v),...options});
 const root=new Entity('world'),node=new Entity('instance');root.addChild(node);
 const base=new Entity('authored shell').addRender(),hidden=new Entity('disabled render').addRender(false),overlay=new Entity('arbitrary overlay display name').addRender();
 const effectGroup=markFurnitureOverlay(new Entity('arbitrary parent'));effectGroup.addChild(overlay);overlay.enabled=false;
 node.addChild(base);node.addChild(hidden);node.addChild(effectGroup);
 const screen=markFurnitureOverlay(new Entity('arbitrary screen label').addRender(),'tv-screen');screen.enabled=false;if(sku==='legacy.tv')node.addChild(screen);
 return {pending,errors,visual,node,base,hidden,overlay,screen,root,sku};
}
function ready(f,{empty=false,scale=[1,1,1]}={}){
 const imported=new Entity('asset root');imported.setLocalScale(...scale);if(!empty)imported.addChild(new Entity('asset mesh').addRender());
 f.pending[0].resource={instantiateRenderEntity:()=>imported};f.pending[0].ok();return imported;
}
test('loaded furniture keeps one representation through independent active effects',async()=>{
 const f=fixture();assert.equal(f.visual.attach(f.node,f.sku),true);assert.equal(f.visual.attach(f.node,f.sku),false);
 assert.equal(f.visual.presentationStatus(f.node).phase,'loading');assert.equal(f.base.render.enabled,true);
 const imported=ready(f);await settle();const first=f.visual.presentationStatus(f.node);
 assert.equal(first.phase,'ready');assert.equal(first.modelMeshes,1);assert.equal(first.fallbackMeshes,0);
 assert.equal(first.fallbackEnabled,0);assert.equal(first.missingParts.length,0);
 assert.equal(f.hidden.render.enabled,false);assert.equal(f.overlay.render.enabled,true);
 assert.deepEqual(f.screen.p,furnitureOverlayPose(f.sku,meshyFurnitureFit(f.sku),'tv-screen').position);
 assert.equal('useProcedural' in f.visual,false);
 for(let i=0;i<5;i++){
  f.overlay.enabled=f.screen.enabled=i%2===0;f.visual.setFixtureMotion(f.node,i/4);
  const state=f.visual.presentationStatus(f.node);
  assert.equal(state.modelId,first.modelId);assert.equal(state.modelMeshes,1);assert.equal(state.fallbackEnabled,0);
  assert.equal(state.overlays.find(o=>o.role==='tv-screen').visible,f.screen.enabled);
 }
 f.node.enabled=false;assert.equal(f.visual.presentationStatus(f.node).modelMeshes,0);
 f.node.enabled=true;assert.equal(f.visual.presentationStatus(f.node).modelId,first.modelId);
 assert.equal(imported.parent.parent,f.node);
});
test('failed or empty load retains authored geometry, never activates hidden render',async()=>{
 for(const empty of [false,true]){
  const f=fixture();f.visual.attach(f.node,f.sku);
  if(empty)ready(f,{empty:true});else f.pending[0].error(Error('offline'));
  await settle();const state=f.visual.presentationStatus(f.node);
  assert.equal(state.phase,'failed');assert.equal(state.modelMeshes,0);assert.equal(state.fallbackMeshes,1);
  assert.equal(f.hidden.render.enabled,false);assert.equal(f.errors.length,1);
 }
});
test('destroyed shop preview cannot admit a late asset or affect another instance',async()=>{
 const f=fixture();f.visual.attach(f.node,f.sku);f.node.destroy();const imported=ready(f);await settle();
 assert.equal(f.visual.presentationStatus(f.node),null);assert.equal(imported.parent,null);assert.equal(f.errors.length,0);
});
test('B1.5 load admission wakes a waiting composition once; destroyed owners stay retired',async()=>{
 const admitted=[];const f=fixture('legacy.tv',{onReady:node=>admitted.push(node)});
 f.node.enabled=false;f.visual.attach(f.node,f.sku);ready(f);await settle();
 assert.deepEqual(admitted,[f.node]);assert.equal(f.visual.hasModel(f.node),true);
 const late=fixture('legacy.tv',{onReady:node=>admitted.push(node)});
 late.visual.attach(late.node,late.sku);late.node.destroy();ready(late);await settle();
 assert.deepEqual(admitted,[f.node]);
});
test('overlay roles are explicit, not inferred from arbitrary names',()=>{
 assert.throws(()=>markFurnitureOverlay(new Entity('x'),'replace-model'),/Unknown furniture overlay role/);
 const source=readFileSync('src/game.js','utf8');
 assert.match(source,/markFurnitureOverlay\(program,'tv-screen'\)/);
 assert.match(source,/markFurnitureOverlay\(canvas,'paint-canvas'\)/);
 assert.match(source,/markFurnitureOverlay\(showerPrivacy\)/);
 assert.match(source,/markFurnitureOverlay\(toiletPrivacy\)/);
 function scan(dir){for(const e of readdirSync(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())scan(p);else if(/\.(?:mjs|js)$/.test(p))assert.doesNotMatch(readFileSync(p,'utf8'),/\.useProcedural\s*\(/,p);}}
 scan('src');
 assert.equal(Object.keys(FURNITURE_ASSET_HOLDS).length,12);
});

// Test the actual geometry under the surface rectangles, not merely metadata.
function geometry(sku){
 const b=readFileSync(meshyFurnitureUrl(sku));assert.equal(b.toString('ascii',0,4),'glTF');
 const len=b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,20+len)),bin=28+len;
 if(sku==='sofa.classic')assert.ok(doc.nodes.every(n=>!n.matrix&&!n.translation&&!n.rotation&&!n.scale));
 else{assert.equal(doc.nodes.length,1);assert.equal(doc.meshes.length,1);}
 function read(id){
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],size={5126:4,5125:4,5123:2,5121:1}[a.componentType],k={SCALAR:1,VEC3:3}[a.type];
  const base=bin+(v.byteOffset||0)+(a.byteOffset||0);
  return Array.from({length:a.count},(_,i)=>Array.from({length:k},(_,j)=>{
   const at=base+i*(v.byteStride||size*k)+j*size;
   return a.componentType===5126?b.readFloatLE(at):a.componentType===5125?b.readUInt32LE(at):a.componentType===5123?b.readUInt16LE(at):b.readUInt8(at);
  }));
 }
 const positions=[],indices=[];
 for(const m of doc.meshes)for(const p of m.primitives){
  const offset=positions.length;positions.push(...read(p.attributes.POSITION));
  indices.push(...read(p.indices).flat().map(i=>i+offset));
 }
 return {positions,indices,doc};
}
test('TV and canvas overlays have actual triangle support and bounded clearance',()=>{
 for(const [sku,surface] of Object.entries(FURNITURE_SURFACES)){
  const {positions,indices}=geometry(sku),fit=meshyFurnitureFit(sku),[left,right,bottom,top,z]=surface.rect,sign=surface.normal;
  const pose=furnitureOverlayPose(sku,fit,surface.role);
  assert.ok(pose.position.every(Number.isFinite)&&pose.scale.every(v=>Number.isFinite(v)&&v>0));
  for(let i=0;i<=12;i++)for(let j=0;j<=12;j++){
   const x=left+(right-left)*i/12,y=bottom+(top-bottom)*j/12;
   let nearest=-Infinity;
   for(let k=0;k<indices.length;k+=3){
    const a=positions[indices[k]],b=positions[indices[k+1]],c=positions[indices[k+2]];
    const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-10)continue;
    const u=((x-a[0])*ey-(y-a[1])*ex)/det,v=(dx*(y-a[1])-dy*(x-a[0]))/det;
    if(u<0||v<0||u+v>1)continue;
    nearest=Math.max(nearest,sign*(a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])));
   }
   const gap=(sign*z-nearest)*fit.scale.z;
   assert.ok(Number.isFinite(gap)&&gap>.003&&gap<.05,JSON.stringify({sku,x,y,gap}));
  }
 }
});

test('A2 actual four meshes meet all three support and shin clearance envelopes',()=>{
 const {positions,indices,doc}=geometry('sofa.classic');
 assert.equal(doc.meshes.length,4);assert.equal(indices.length/3,3264);
 assert.deepEqual(meshyFurnitureFit('sofa.classic').scale,{x:1,y:1,z:1});
 function top(x,z){
  let hi=-Infinity;
  for(let k=0;k<indices.length;k+=3){
   const a=positions[indices[k]],b=positions[indices[k+1]],c=positions[indices[k+2]];
   const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2],det=dx*ez-dz*ex;
   if(Math.abs(det)<1e-10)continue;
   const u=((x-a[0])*ez-(z-a[2])*ex)/det,v=(dx*(z-a[2])-dz*(x-a[0]))/det;
   if(u< -1e-7||v< -1e-7||u+v>1.0000001)continue;
   hi=Math.max(hi,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]));
  }
  return hi;
 }
 for(const x0 of [-.64,-.005,.63]){
  for(const dx of [-.17,-.085,0,.085,.17])for(const z of [-.15,-.07,.01,.05,.09,.17]){
   const y=top(x0+dx,z);assert.ok(Math.abs(y-.35)<=.005,JSON.stringify({x:x0+dx,z,y}));
  }
  for(const dx of [-.22,0,.22])for(const z of [-.48,-.58,-.72,-.85])assert.equal(top(x0+dx,z),-Infinity);
 }
});


test('B1 actual chair triangles support occupied patch and clear lower front leg volume',()=>{
 const {positions,indices,doc}=geometry('chair.cross');assert.equal(indices.length/3,712);assert.equal(positions.length,1000);
 assert.equal(doc.meshes.length,1);assert.equal(doc.materials.length,1);
 assert.ok(doc.nodes.every(n=>!n.matrix&&!n.translation&&!n.rotation&&!n.scale));
 assert.deepEqual(meshyFurnitureFit('chair.cross').scale,{x:1,y:1,z:1});
 const tris=[];for(let i=0;i<indices.length;i+=3)tris.push(indices.slice(i,i+3).map(j=>positions[j]));
 function top(x,z){let y=-Infinity;for(const [a,b,c] of tris){const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2],det=dx*ez-dz*ex;if(Math.abs(det)<1e-10)continue;const u=((x-a[0])*ez-(z-a[2])*ex)/det,v=(dx*(z-a[2])-dz*(x-a[0]))/det;if(u< -1e-7||v< -1e-7||u+v>1.0000001)continue;y=Math.max(y,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]));}return y;}
 for(let i=0;i<=170;i++)for(let j=0;j<=150;j++){const x=-.17+i*.002,z=-.07+j*.002,y=top(x,z);assert.ok(Math.abs(y-.615)<=.005,JSON.stringify({x,z,y}));}
 for(const t of tris){const overlap=[[0,-.22,.22],[1,.08,.47],[2,-.75,-.28]].every(([i,lo,hi])=>Math.max(...t.map(v=>v[i]))>=lo&&Math.min(...t.map(v=>v[i]))<=hi);assert.equal(overlap,false,'front shin triangle AABB');}
});

test('B2.1 scene-authored cooker preserves imported root scale; legacy fit unchanged',async()=>{
 const scale=[1.828888476463154,1.092017726236134,1.2428571219009625];
 const f=fixture('stove.copper');assert.equal(f.visual.attach(f.node,f.sku),true);
 const imported=ready(f,{scale});await settle();
 assert.equal(f.visual.presentationStatus(f.node).phase,'ready');
 assert.deepEqual(imported.s,scale,'GLB scene root retains authored scale');
 assert.deepEqual(imported.parent.s,[1,1,1],'no duplicate scaling on pivot');
 assert.equal(f.base.render.enabled,false);
 const legacy=fixture('legacy.tv');legacy.visual.attach(legacy.node,legacy.sku);
 const old=ready(legacy,{scale});await settle();
 const fit=meshyFurnitureFit(legacy.sku).scale;
 assert.deepEqual(old.s,[fit.x,fit.y,fit.z],'legacy normalized assets retain old fit');
});

function drawerImport({missing=false,duplicate=false,nested=false,scaled=false}={}){
 const root=new Entity('cabinet root');root.addChild(new Entity('carcass').addRender());
 const parts=[0,1,2].map(i=>new Entity('drawer-'+i).addRender());
 for(let i=0;i<parts.length;i++)if(!(missing&&i===2)){
  if(nested&&i===2)parts[0].addChild(parts[i]);else root.addChild(parts[i]);
 }
 if(duplicate)root.addChild(new Entity('drawer-0').addRender());
 if(scaled)parts[1].setLocalScale(2,1,1);
 return {root,parts};
}
test('B2.6 only upper drawer moves, including requested amount before load and close',async()=>{
 const f=fixture('dresser.reed');assert.equal(f.visual.attach(f.node,f.sku),true);
 f.visual.setFixtureMotion(f.node,.5);assert.equal(f.visual.presentationStatus(f.node).phase,'loading');
 const {root,parts}=drawerImport();f.pending[0].resource={instantiateRenderEntity:()=>root};f.pending[0].ok();
 await settle();const first=f.visual.presentationStatus(f.node);assert.equal(first.phase,'ready');assert.equal(first.modelMeshes,4);assert.equal(first.fallbackEnabled,0);
 assert.equal(first.nativeParts.length,3);assert.deepEqual(parts.map(p=>p.p[2]),[0,0,-.155]);
 for(const weight of [1,.75,.2,0,1,0]){
  f.visual.setFixtureMotion(f.node,weight);const s=f.visual.presentationStatus(f.node);
  assert.equal(s.modelId,first.modelId);assert.equal(s.modelMeshes,4);assert.equal(s.fallbackEnabled,0);
  // Exact closed rest position is +0; multiplication by zero gives -0.
  assert.deepEqual(parts.map(p=>p.p),[[0,0,0],[0,0,0],[0,0,weight===0?0:-.31*weight]]);
  assert.deepEqual(root.findByName('carcass').p,[0,0,0]);
 }
 f.node.destroy();assert.equal(f.visual.presentationStatus(f.node),null);
});
test('B2.6 invalid native part hierarchy fails before model admission, retaining fallback',async()=>{
 for(const bad of [{missing:true},{duplicate:true},{nested:true},{scaled:true}]){
  const f=fixture('dresser.reed');f.visual.attach(f.node,f.sku);f.visual.setFixtureMotion(f.node,1);
  const {root}=drawerImport(bad);f.pending[0].resource={instantiateRenderEntity:()=>root};f.pending[0].ok();
  await settle();const s=f.visual.presentationStatus(f.node);assert.equal(s.phase,'failed');assert.equal(s.modelMeshes,0);
  assert.equal(s.fallbackEnabled,1);assert.equal(f.errors.length,1);
 }
});
test('B2.6 local articulation validates data and rejects nonfinite motion, no special SKU branch',()=>{
 const {root,parts}=drawerImport(),spec=meshyFurnitureSpec('dresser.reed'),fit=meshyFurnitureFit('dresser.reed');
 const valid=bindNativeFurnitureParts(root,{...spec,sku:'any-valid-geometry'},fit);assert.equal(valid.length,3);
 applyNativeFurnitureParts(valid,1);assert.deepEqual(parts.map(p=>p.p[2]),[0,0,-.31]);
 assert.throws(()=>applyNativeFurnitureParts(valid,NaN));
 assert.throws(()=>applyNativeFurnitureParts(valid,1.01));
 for(const patch of [{sha256:'bad'},{bytes:0},{authoredSpace:undefined},{prefabId:'sink'},{articulation:{...spec.articulation,parts:[{name:'drawer-0',translation:[0,0,10],rotation:[0,0,0]}]}}])
  assert.throws(()=>bindNativeFurnitureParts(root,{...spec,...patch},fit));
 assert.equal(bindNativeFurnitureParts(root,{...spec,articulation:null},fit),null);
});
