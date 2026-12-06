// KPROP-02: fixture-owned, render-only transient cutting board.
// Fixture overlays and motion consume the same geometry capability.
import {fittedPrepProfile} from './prep-worktop-profile.mjs';
export function hasFittedPrep(sku){return fittedPrepProfile(sku)!==null;}
export const PREP_BOARD=Object.freeze({
 url:'./assets/props/cutting-board-a2-528c764a.glb',
 center:Object.freeze([-.17,.9443504810333252,-.269]),
 top:.9623504802584648,heightOffset:.017350480258464862,zOffset:.005,
 vertices:2313,
 ingredientPosition:Object.freeze([-.17,.96185+.0475,-.269]),
 ingredientScale:Object.freeze([.30,.095,.18])
});
const assets=new WeakMap(),records=new WeakMap();
function shared(pc,app){
 if(assets.has(app))return assets.get(app);
 const asset=new pc.Asset('LifeSim cutting board A2','container',{url:PREP_BOARD.url});
 const r={asset,failed:false};
 assets.set(app,r);
 asset.once('error',()=>{r.failed=true;});
 app.assets.add(asset);app.assets.load(asset);
 return r;
}
export function attachPrepBoard(pc,app,fixture,mark){
 if(records.has(fixture))return;
 const root=new pc.Entity('F4G cutting board');fixture.addChild(mark(root));
 root.setLocalPosition(...PREP_BOARD.center);root.enabled=false;
 const resource=shared(pc,app),record={root,resource,model:null,meshNode:null,positions:null,selected:false,failed:false,disposed:false};
 records.set(fixture,record);
 root.once('destroy',()=>{record.disposed=true;records.delete(fixture);});
 resource.asset.ready(()=>{
  if(record.disposed||record.model||resource.failed||!root.parent)return;
  let model;
  try{
   model=resource.asset.resource.instantiateRenderEntity();
   const instances=model.findComponents('render').flatMap(c=>c.meshInstances||[]);
   if(instances.length!==1)throw Error('board mesh count');
   const p=[];instances[0].mesh.getPositions(p);
   if(p.length!==PREP_BOARD.vertices*3||p.some(x=>!Number.isFinite(x)))throw Error('board positions');
   const y=p.filter((_,i)=>i%3===1);
   if(Math.abs(Math.max(...y)-.018)>1e-5||Math.abs(Math.min(...y))>1e-5)throw Error('board height');
   model.name='LifeSim cutting board A2 mesh';root.addChild(model);
   record.model=model;record.meshNode=instances[0].node;record.positions=p;
  }catch(e){model?.destroy();record.failed=true;console.warn('Cutting board admission failed',e);}
 });
}
// The same decision controls the stroke and displayed fixture overlay.
// Loading waits for admission rather than showing a board below an old paused pose.
// A load failure uses the previous bare worktop choreography for that episode.
export function beginPrepBoardStroke(fixture){
 const r=records.get(fixture);
 if(!r||r.failed||r.resource.failed)return {waiting:false,layout:null};
 if(!r.model)return {waiting:true,layout:null};
 r.selected=true;return {waiting:false,layout:PREP_BOARD};
}
export function syncPrepBoard(fixture,active){
 const r=records.get(fixture);
 if(!r)return false;
 if(!active)r.selected=false;
 r.root.enabled=!!(active&&r.selected&&r.model&&!r.disposed);
 return r.root.enabled;
}
export function prepStrokePoint(sign,sin,cos,legacy,layout=null){
 return {x:sign*(.17+.025*sin),y:.951+(layout?.heightOffset||0)+.065*(1+cos)/2,z:(legacy?-.38:-.355)+(layout?.zOffset||0)};
}
// QA reads actual transformed vertices, not a declared board plane.
export function prepBoardReceipt(pc,fixture){
 const r=records.get(fixture);
 if(!r?.model||r.disposed)return {ready:false,visible:false,vertices:0,top:null,bottom:null};
 const inv=new pc.Mat4().copy(fixture.getWorldTransform()).invert(),world=r.meshNode.getWorldTransform(),v=new pc.Vec3();
 let top=-Infinity,bottom=Infinity;
 for(let i=0;i<r.positions.length;i+=3){
  v.set(r.positions[i],r.positions[i+1],r.positions[i+2]);
  const y=inv.transformPoint(world.transformPoint(v)).y;top=Math.max(top,y);bottom=Math.min(bottom,y);
 }
 return {ready:true,visible:r.root.enabled&&fixture.enabled,vertices:r.positions.length/3,top,bottom};
}
