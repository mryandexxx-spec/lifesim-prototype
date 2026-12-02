/**
 * Optional GLB visual replacement for purchased/staged room furniture.
 * The original primitive furniture remains a fail-safe and continues to own
 * collision, interaction anchors, animations, scene root and save identity.
 * Model loading is lazy (one asset per SKU), and failed downloads show the
 * procedural version instead of leaving a missing or invisible object.
 */
import {meshyFurnitureFit,meshyFurnitureUrl} from './meshy-furniture-policy.js';
import {BED_BEDDING_PROVENANCE,fitBedBeddingMesh} from './bed-bedding-fit.mjs';

// Move the procedural folded cover to a drape on the existing foot rail.
// This keeps the fold below the .48m contact plane, not on the feet.
export const CAS_FOLDED_BEDDING=Object.freeze({y:.36,z:1.20,height:.18,depth:.08,trimY:.4525,trimZ:1.20});

// Bed-local, per-slot height field. Conservative bone-radius proxies are
// presentation only, not a physical cloth solver or a skin-geometry proof.
// The cell diagonal margin protects the interpolated triangles, not just
// the sampled grid vertices. Keep the two mattress halves disjoint.
const QX=16,QZ=12,QWIDTH=1.115,QFOOT=1.16,QDEPTH=1.68;
const qClamp=v=>Math.max(0,Math.min(1,v));
// The blanket is presentation-only; the sleeping motion and simulation clocks
// retain full fidelity. Never extract 104-joint proxies on duplicate render
// frames, and bound stable hold mesh sampling to five times per real second.
// Identity, entry/exit and the first paused/resumed sample are immediate.
export const CAS_QUILT_HOLD_INTERVAL_MS=200;
export function casQuiltShouldSample(previous,next){
  if(!previous||!next||previous.id!==next.id||previous.exiting!==next.exiting||
     previous.paused!==next.paused||previous.progress!==next.progress)return true;
  if(previous.sleepSeconds===next.sleepSeconds)return false;
  if(next.progress!==1||next.exiting||next.sleepSeconds<previous.sleepSeconds)return true;
  return next.now-previous.now>=CAS_QUILT_HOLD_INTERVAL_MS;
}
export function casQuiltGeometry(slot,unfold,points,holdMargin=0){
  if(!['left','right'].includes(slot)||!Number.isFinite(unfold)||unfold<=0||
     !Array.isArray(points)||!points.length||points.some(p=>![p.x,p.y,p.z,p.r].every(Number.isFinite)||p.r<=0||p.r>.25))return null;
  const depth=QDEPTH*qClamp(unfold),center=slot==='left'?-.56:.56;
  const left=center-QWIDTH/2,stepX=QWIDTH/QX,stepZ=depth/QZ,cell=Math.hypot(stepX,stepZ);
  const positions=[],indices=[];
  for(let j=0;j<=QZ;j++)for(let i=0;i<=QX;i++){
    const u=i/QX*2-1,t=j/QZ,x=left+i*stepX,z=QFOOT-j*stepZ;
    const base=.493+(.04+.09*t)*(1-Math.pow(Math.abs(u),3))*Math.min(1,t*6);
    let y=base;
    for(const p of points){
      const dx=x-p.x,dz=z-p.z,outer=p.r+cell+.12;
      if(Math.abs(dx)>=outer||Math.abs(dz)>=outer)continue;
      const weight=1-qClamp((Math.hypot(dx,dz)-p.r-cell)/.12);
      y=Math.max(y,base+(Math.max(base,p.y+p.r+.025+holdMargin)-base)*weight);
    }
    positions.push(x,y,z);
    if(i<QX&&j<QZ){const a=j*(QX+1)+i,b=a+QX+1;indices.push(a,a+1,b,b,a+1,b+1);}
  }
  // Drop the foot and side hems to mattress height instead of leaving
  // a floating horizontal sheet when wrists or feet lift its edges.
  function hem(edge){
    const first=positions.length/3;
    for(const i of edge)positions.push(positions[3*i],.48,positions[3*i+2]);
    for(let i=0;i<edge.length-1;i++)indices.push(edge[i],first+i,edge[i+1],edge[i+1],first+i,first+i+1);
  }
  hem(Array.from({length:QX+1},(_,i)=>i));
  hem(Array.from({length:QZ+1},(_,j)=>j*(QX+1)));
  hem(Array.from({length:QZ+1},(_,j)=>j*(QX+1)+QX));
  // Independently interpolate the actual top triangles at proxy centers.
  let inside=0,minClearance=Infinity,maxHeight=0;
  for(let i=1;i<3*(QX+1)*(QZ+1);i+=3)maxHeight=Math.max(maxHeight,positions[i]);
  for(const p of points){
    const gx=(p.x-left)/stepX,gz=(QFOOT-p.z)/stepZ;
    if(gx<0||gx>QX||gz<0||gz>QZ)continue;
    const i=Math.min(QX-1,Math.floor(gx)),j=Math.min(QZ-1,Math.floor(gz)),fx=gx-i,fz=gz-j;
    const a=j*(QX+1)+i,b=a+QX+1;
    const y=k=>positions[3*k+1];
    const top=fx+fz<=1?y(a)+(y(a+1)-y(a))*fx+(y(b)-y(a))*fz:
      y(b+1)+(y(b)-y(b+1))*(1-fx)+(y(a+1)-y(b+1))*(1-fz);
    inside++;minClearance=Math.min(minClearance,top-p.y-p.r);
  }
  return {positions,indices,inside,points:points.length,minClearance:inside?minClearance:null,maxHeight};
}

export function createMeshyFurnitureVisual({pc,app,onError=()=>{},enabled=true}){
  const assets=new Map(),instances=new WeakMap();
  let failures=0,attached=0;
  // Two independent covers share one small cloth mesh. In bed coordinates
  // the foot hem is fixed, the sides drape to mattress height, and only the
  // occupied half unfolds. No changes to the bed or the skin GLB buffers.
  let coverMesh=null,coverMaterial=null;
  const casCovers=new WeakMap(),beddingFits=new WeakMap();
  async function fitBedding(sku,entity){
    if(!Object.hasOwn(BED_BEDDING_PROVENANCE,sku))return null;
    const meshes=[...new Set(entity.findComponents('render').flatMap(c=>c.meshInstances.map(mi=>mi.mesh)))];
    if(meshes.length!==1)throw Error('Unexpected bed mesh count '+sku);
    const mesh=meshes[0];
    if(!beddingFits.has(mesh))beddingFits.set(mesh,fitBedBeddingMesh(sku,mesh));
    return beddingFits.get(mesh);
  }
  function quiltMaterial(){
    if(!coverMaterial){
      coverMaterial=new pc.StandardMaterial();
      coverMaterial.diffuse=new pc.Color(.56,.58,.34);
      coverMaterial.cull=pc.CULLFACE_NONE;coverMaterial.update();
    }
    return coverMaterial;
  }
  function createCover(node,slot){
    if(!coverMesh){
      const positions=[],indices=[];
      const across=16,along=12;
      for(let j=0;j<=along;j++)for(let i=0;i<=across;i++){
        const u=i/across*2-1,t=j/along;
        const ridge=Math.max(0,1-Math.pow(Math.abs(u),3));
        const foot=Math.min(1,t*6);
        const loft=(.30+.15*t)*ridge*foot;
        const crease=.012*Math.cos(12*u+7*t)*ridge*foot;
        positions.push(u*.55,.013+loft+crease,-1.56*t+.018*Math.cos(u*4)*t);
        if(i<across&&j<along){
          const a=j*(across+1)+i,b=a+across+1;
          indices.push(a,a+1,b,b,a+1,b+1);
        }
      }
      coverMesh=new pc.Mesh(app.graphicsDevice);
      coverMesh.setPositions(positions);
      coverMesh.setNormals(pc.calculateNormals(positions,indices));
      coverMesh.setIndices(indices);coverMesh.update();
    }
    const part=new pc.Entity('Platform quilt '+slot);
    part.addComponent('render',{meshInstances:[new pc.MeshInstance(coverMesh,quiltMaterial())]});
    part.setLocalPosition(slot==='left'?-.56:.56,.48,1.12);
    part.enabled=false;node.addChild(part);
    return part;
  }
  function setBedCover(node,slot,unfold){
    const record=instances.get(node);
    if(!record?.visual?.enabled||!['bed.platform','bed.canopy'].includes(record.sku))return false;
    const part=record[slot]||(unfold>0?record[slot]=createCover(node,slot):null);
    if(part){
      part.enabled=unfold>0;
      if(part.enabled)part.setLocalScale(1,Math.min(1,unfold*5),unfold);
    }
    return true;
  }
  // A separate mesh per occupied CAS slot; never mutate the shared legacy
  // mesh. Reuse the vertex/index buffers, and do not resubmit paused frames.
  function setCasBedCover(node,slot,unfold,points,sample=null){
    let slots=casCovers.get(node),record=slots?.[slot];
    const disable=()=>{if(record){record.part.enabled=false;record.signature=null;record.sample=null;}return false;};
    if(!points||!(unfold>0))return disable();
    if(typeof points==='function'){
      if(record?.part.enabled&&sample&&!casQuiltShouldSample(record.sample,sample))return true;
      points=points();
    }
    if(!points?.length)return disable();
    // Extra conservative vertical allowance for the low-rate stable hold.
    const margin=sample?.progress===1&&!sample.exiting?.02:0;
    const signature=[Math.round(unfold*400),margin,...points.flatMap(p=>[p.x,p.y,p.z,p.r].map(v=>Math.round(v*400)))].join(',');
    if(record?.signature===signature){record.sample=sample;record.samples++;record.part.enabled=true;return true;}
    const g=casQuiltGeometry(slot,unfold,points,margin);
    if(!g)return disable();
    if(!record){
      if(!slots){slots={};casCovers.set(node,slots);}
      const mesh=new pc.Mesh(app.graphicsDevice),part=new pc.Entity('CAS quilt '+slot);
      mesh.setPositions(g.positions);mesh.setNormals(pc.calculateNormals(g.positions,g.indices));mesh.setIndices(g.indices);mesh.update();
      part.addComponent('render',{meshInstances:[new pc.MeshInstance(mesh,quiltMaterial())]});
      node.addChild(part);part.once('destroy',()=>mesh.destroy());
      record=slots[slot]={mesh,part,revision:0,samples:0,signature:null,sample:null};
    }else{
      record.mesh.setPositions(g.positions);record.mesh.setNormals(pc.calculateNormals(g.positions,g.indices));record.mesh.update();
    }
    record.signature=signature;record.sample=sample;record.samples++;record.revision++;record.part.enabled=true;
    record.receipt={slot,revision:record.revision,inside:g.inside,points:g.points,minClearance:g.minClearance,maxHeight:g.maxHeight,vertices:g.positions.length/3};
    return true;
  }
  function casBedCoverStatus(node,slot){
    const r=node&&casCovers.get(node)?.[slot];
    return r?{active:r.part.enabled,samples:r.samples,...r.receipt}:null;
  }
  function load(sku){
    if(assets.has(sku))return assets.get(sku);
    const url=meshyFurnitureUrl(sku);
    if(!url)return null;
    const pending=new Promise((resolve,reject)=>{
      const asset=new pc.Asset('LifeSim furniture '+sku,'container',{url});
      app.assets.add(asset);
      asset.ready(()=>resolve(asset));
      asset.once('error',error=>reject(error||Error('Unable to load '+sku)));
      app.assets.load(asset);
    });
    // A reject handler is installed immediately; Safari must never log an
    // unhandled rejection when the player leaves the shop before loading.
    assets.set(sku,pending);
    return pending;
  }
  function attach(node,sku){
    const fit=meshyFurnitureFit(sku);
    if(!enabled||!fit||!node||instances.has(node))return false;
    // Only hide old authored furniture, never working simulation overlays:
    // bulbs, transient plates, art, mirror glint, steam or selection outlines.
    const fallback=node.findComponents('render').filter(c=>
      c.enabled&&!/^(shower mosaic |toilet privacy |fridge portion on shelf|F4E |C3 |F4G |H5 |R5b )/.test(c.entity?.name||''));
    const record={sku,fallback,visual:null,legacy:false};
    instances.set(node,record);
    load(sku).then(async asset=>{
      // ClearShopPreview destroys temporary roots while downloads are pending.
      if(!node.parent||instances.get(node)!==record)return;
      const renderEntity=asset.resource.instantiateRenderEntity();
      if(!renderEntity)throw Error('Empty GLB '+sku);
      if(Object.hasOwn(BED_BEDDING_PROVENANCE,sku)){
        try{record.bedding=await fitBedding(sku,renderEntity);}catch(error){renderEntity.destroy();throw error;}
        if(!node.parent||instances.get(node)!==record){renderEntity.destroy();return;}
      }
      const pivot=new pc.Entity('Meshy furniture '+sku);
      pivot.setLocalPosition(fit.offset.x,fit.offset.y,fit.offset.z);
      pivot.setLocalEulerAngles(fit.rotationX,fit.rotationY,0);
      renderEntity.setLocalScale(fit.scale.x,fit.scale.y,fit.scale.z);
      pivot.addChild(renderEntity);
      node.addChild(pivot);
      // Apply the imported door motion outside the nonuniform fit scale.
      // The frame and moving part retain their original textured triangles.
      const partName={'fixture.fridge':'upper-door','fixture.shower':'sliding-panel',
        'fixture.toilet':'flush-lever'}[sku];
      const part=partName&&renderEntity.findByName(partName);
      if(part){
        const joint=new pc.Entity(partName+' joint');
        const hingeX=sku==='fixture.fridge'?.24*fit.scale.x:0;
        const hingeZ=sku==='fixture.fridge'?.14*fit.scale.z:0;
        pivot.addChild(joint);
        joint.setLocalPosition(hingeX,0,hingeZ);
        part.reparent(joint);
        part.setLocalPosition(-hingeX,0,-hingeZ);
        part.setLocalScale(fit.scale.x,fit.scale.y,fit.scale.z);
        record.part=joint;
        record.travel=fit.scale.x*.32;
      }
      record.visual=pivot;
      pivot.enabled=!record.legacy;
      for(const component of fallback)component.enabled=record.legacy;
      attached++;
    }).catch(error=>{
      failures++;
      console.warn('Using procedural furniture fallback for '+sku,error);
      onError(sku,error);
    });
    return true;
  }
  /** Wardrobe and drawer articulation still uses authored procedural parts. */
  function useProcedural(node,enabled){
    const record=instances.get(node);
    if(!record)return false;
    if(record.legacy===Boolean(enabled))return true;
    record.legacy=Boolean(enabled);
    if(!record.visual)return false;
    record.visual.enabled=!record.legacy;
    for(const component of record.fallback)component.enabled=record.legacy;
    return true;
  }
  return Object.freeze({
    attach,useProcedural,setBedCover,setCasBedCover,casBedCoverStatus,
    bedBeddingFitStatus(node){const r=node&&instances.get(node);return r?.bedding?{...r.bedding,visible:!!r.visual?.enabled}:null;},
    setFixtureMotion(node,amount){
      const r=instances.get(node);
      if(!r?.part||r.amount===amount)return;
      r.amount=amount;
      if(r.sku==='fixture.fridge')r.part.setLocalEulerAngles(0,68*amount,0);
      if(r.sku==='fixture.shower')r.part.setLocalPosition(-r.travel*amount,0,0);
      if(r.sku==='fixture.toilet')r.part.setLocalPosition(0,-.024*amount,0);
    },
    hasModel:node=>Boolean(instances.get(node)?.visual?.enabled),
    stats:()=>Object.freeze({attached,failures,cachedSkus:assets.size})
  });
}
