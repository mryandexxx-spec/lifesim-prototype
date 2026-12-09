// KPROP-03: visual-only bowl, single fixture-owned representation after admission.
export const PREP_BOWL=Object.freeze({
 url:'./assets/props/prep-bowl-a1-0062fdf0.glb',
 center:Object.freeze([.26,.9448432922363281,-.21]),
 bounds:Object.freeze([-.13536951,-.000142898,-.135716916,.135520146,.100326069,.135277913])
});
const assets=new WeakMap(),records=new WeakMap();
function shared(pc,app){
 if(assets.has(app))return assets.get(app);
 const asset=new pc.Asset('LifeSim prep bowl A1','container',{url:PREP_BOWL.url}),record={asset,failed:false};
 assets.set(app,record);asset.once('error',()=>{record.failed=true;});
 app.assets.add(asset);app.assets.load(asset);return record;
}
export function attachPrepBowl(pc,app,fixture,fallback,mark){
 if(records.has(fixture))return;
 const root=new pc.Entity('LifeSim prep bowl A1');fixture.addChild(mark(root));
 root.setLocalPosition(...PREP_BOWL.center);root.enabled=false;
 const resource=shared(pc,app),record={root,fallback,model:null,meshNode:null,positions:null,disposed:false};
 records.set(fixture,record);
 root.once('destroy',()=>{record.disposed=true;records.delete(fixture);});
 resource.asset.ready(()=>{
  if(record.disposed||record.model||resource.failed||!root.parent)return;
  let model;
  try{
   model=resource.asset.resource.instantiateRenderEntity();
   const mi=model.findComponents('render').flatMap(c=>c.meshInstances||[]);
   if(mi.length!==1)throw Error('bowl mesh count');
   const p=[];mi[0].mesh.getPositions(p);
   if(p.length<100||p.length%3||p.some(x=>!Number.isFinite(x)))throw Error('bowl positions');
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
   for(let i=0;i<p.length;i++){const k=i%3;lo[k]=Math.min(lo[k],p[i]);hi[k]=Math.max(hi[k],p[i]);}
   if([...lo,...hi].some((v,i)=>Math.abs(v-PREP_BOWL.bounds[i])>.001))throw Error('bowl bounds');
   model.name='LifeSim ceramic bowl mesh';root.addChild(model);
   record.model=model;record.meshNode=mi[0].node;record.positions=p;
   // Admit only once; never switch back due to an action or visibility update.
   const active=fallback.enabled;fallback.enabled=false;root.enabled=active;
  }catch(e){model?.destroy();console.warn('Prep bowl admission failed',e);}
 });
}
export function syncPrepBowl(fixture,fallback,active){
 const r=records.get(fixture);
 if(!r?.model){if(fallback)fallback.enabled=!!active;return false;}
 if(fallback)fallback.enabled=false;
 r.root.enabled=!!active;return r.root.enabled;
}
export function prepBowlReceipt(pc,fixture){
 const r=records.get(fixture);
 if(!r?.model||r.disposed)return {ready:false,visible:false,vertices:0};
 const inv=new pc.Mat4().copy(fixture.getWorldTransform()).invert(),world=r.meshNode.getWorldTransform(),v=new pc.Vec3(),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<r.positions.length;i+=3){
  v.set(r.positions[i],r.positions[i+1],r.positions[i+2]);
  const p=inv.transformPoint(world.transformPoint(v));
  [p.x,p.y,p.z].forEach((x,k)=>{lo[k]=Math.min(lo[k],x);hi[k]=Math.max(hi[k],x);});
 }
 return {ready:true,visible:r.root.enabled&&fixture.enabled,vertices:r.positions.length/3,lo,hi,fallbackVisible:r.fallback.enabled};
}
