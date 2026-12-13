/**
 * Furniture presentation ownership. The scene root and domain own placement,
 * interaction anchors and save identity. This module alone admits visual geometry.
 * Loading/failed/unavailable may show the authored fallback. Once the GLB is
 * admitted, an action can animate a named part or independent overlay, never
 * replace the whole representation. Missing articulation is a capability gap,
 * not permission to hide the furniture. No save or navigation dependency.
 */
import {meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureSpec} from './meshy-furniture-policy.js';
import {BED_BEDDING_PROVENANCE,fitBedBeddingMesh} from './bed-bedding-fit.mjs';
import {validStorageHandle,storageHandleFrame,STORAGE_CONTACT_CYCLE} from './storage-contact.mjs';

// Explicit roles inherited by children and copied with PlayCanvas templates.
// Do not infer roles from display names, enabled flags or current action.
const OVERLAY_TAG='lifesim:furniture-overlay';
const SURFACE_ROLES=Object.freeze(['tv-screen','paint-canvas']);
export function markFurnitureOverlay(entity,role='effect'){
  if(role!=='effect'&&!SURFACE_ROLES.includes(role))throw Error('Unknown furniture overlay role '+role);
  entity.tags.add(OVERLAY_TAG,OVERLAY_TAG+':'+role);
  return entity;
}
function overlayOwner(entity,root){
  for(let n=entity;n&&n!==root;n=n.parent)if(n.tags?.has(OVERLAY_TAG))return n;
  return null;
}
function effectiveVisible(entity){
  for(let n=entity;n;n=n.parent)if(!n.enabled)return false;
  return true;
}
function visibleMeshes(components){
  return components.reduce((n,c)=>n+(c.enabled&&effectiveVisible(c.entity)?
    c.meshInstances.filter(m=>m.visible!==false).length:0),0);
}

// Authored rectangles on the shipped, single-mesh GLBs, in original asset
// coordinates. Measured from the actual front triangles; not old primitives.
export const FURNITURE_SURFACES=Object.freeze({
  'legacy.tv':Object.freeze({role:'tv-screen',rect:Object.freeze([-.34,.34,-.02,.37,0]),normal:1}),
  'easel.starter':Object.freeze({role:'paint-canvas',rect:Object.freeze([-.18,.18,.10,.44,-.072]),normal:-1})
});
// Explicit engineering holds for the art/contact work that is not solved
// by presentation ownership. They do not select a different representation.
export const FURNITURE_ASSET_HOLDS=Object.freeze({
  'sofa.classic':'seat-contact',
  'chair.cross':'seat-contact',
  'dresser.reed':'native-drawer-parts',
  'dresser.arch':'native-door-parts',
  'wardrobe.classic':'native-door-parts',
  'wardrobe.open':'native-garment-parts',
  'stove.modern':'worktop-contact',
  'stove.copper':'worktop-contact',
  'prep.oak':'worktop-contact',
  'prep.stone':'worktop-contact',
  'sink.farm':'wash-contact',
  'sink.steel':'wash-contact'
});
export function furnitureOverlayPose(sku,fit,role){
  const surface=Object.hasOwn(FURNITURE_SURFACES,sku)?FURNITURE_SURFACES[sku]:null;
  if(!surface||surface.role!==role)return null;
  if(!fit||fit.rotationX!==0)throw Error('Unsupported furniture surface transform '+sku);
  const [left,right,bottom,top,z]=surface.rect;
  const x=(left+right)*fit.scale.x/2,zz=z*fit.scale.z;
  const a=fit.rotationY*Math.PI/180,c=Math.cos(a),q=Math.sin(a);
  return {position:[fit.offset.x+x*c+zz*q,fit.offset.y+(bottom+top)*fit.scale.y/2,fit.offset.z-x*q+zz*c],
    scale:[(right-left)*fit.scale.x,(top-bottom)*fit.scale.y,.006],yaw:fit.rotationY};
}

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

// Data-defined native parts in authored instance metres. No SKU or actor
// selection, no secondary render representation, no per-frame tree walk.
// Bind atomically before hiding fallback; malformed data or a missing,
// duplicated, nested, non-rendering or transformed joint cannot be admitted.
export function bindNativeFurnitureParts(root,spec,fit){
  const profile=spec?.articulation;
  if(!profile)return null;
  const capability={dresser:'storage.inspect',wardrobe:'clothing.organize'}[spec.prefabId];
  const triple=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
  const xyz=v=>[v.x,v.y,v.z];
  const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-5);
  const identityBasis=n=>near(xyz(n.getLocalScale()),[1,1,1])&&near(xyz(n.getLocalEulerAngles()),[0,0,0]);
  if(!capability||profile.version!==1||profile.capability!==capability||
    spec.authoredSpace!=='instance-local'||spec.boundsSpace!=='scene'||
    spec.orientation!=='upright'||spec.mount!=='floor'||spec.rotationY!==0||
    !/^[a-f0-9]{64}$/.test(spec.sha256||'')||!Number.isSafeInteger(spec.bytes)||spec.bytes<=0||
    typeof spec.assetFile!=='string'||!spec.assetFile.endsWith('.glb')||
    !fit||fit.rotationX!==0||fit.rotationY!==0||!near(xyz(fit.scale),[1,1,1])||!near(xyz(fit.offset),[0,0,0])||
    !Array.isArray(profile.parts)||!profile.parts.length||profile.parts.length>12)
    throw Error('Invalid native furniture articulation profile');
  const names=new Set(),handleIds=new Set(),nodes=[];
  if(profile.contactCycle!==undefined&&profile.contactCycle!==STORAGE_CONTACT_CYCLE)throw Error('Unknown storage contact cycle');
  function walk(n){nodes.push(n);for(const child of n.children||[])walk(child);}
  walk(root);
  const bound=[];
  for(const desc of profile.parts){
    if(!desc||typeof desc.name!=='string'||! /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(desc.name)||names.has(desc.name)||
      !triple(desc.translation)||!triple(desc.rotation)||Math.hypot(...desc.translation)>.8||
      desc.rotation.some(v=>Math.abs(v)>110)||desc.rotation.filter(v=>v!==0).length>1||
      (desc.stationary!==undefined&&typeof desc.stationary!=='boolean')||
      (desc.stationary===true?(Math.hypot(...desc.translation)>0||Math.hypot(...desc.rotation)>0):!(Math.hypot(...desc.translation)>0||Math.hypot(...desc.rotation)>0)))
      throw Error('Invalid native furniture part descriptor');
    const handles=desc.handles??[];
    if(!Array.isArray(handles)||handles.length>4||(desc.stationary&&handles.length)||
      handles.some(h=>!validStorageHandle(h)||handleIds.has(h.id)||(handleIds.add(h.id),false)))
      throw Error('Invalid storage handle declaration '+desc.name);
    names.add(desc.name);
    const matches=nodes.filter(n=>n.name===desc.name);
    if(matches.length!==1||matches[0]===root)throw Error('Missing or duplicate native furniture part '+desc.name);
    const part=matches[0],rest=xyz(part.getLocalPosition());
    if(!rest.every(Number.isFinite)||!part.findComponents('render').some(c=>c.meshInstances?.length))
      throw Error('Empty native furniture part '+desc.name);
    for(let n=part;n;n=n.parent){
      if(!identityBasis(n))throw Error('Unexpected native furniture part basis '+desc.name);
      if(n===root)break;
    }
    bound.push({part,rest,stationary:desc.stationary===true,translation:[...desc.translation],rotation:[...desc.rotation],handles:handles.map(h=>({...h,point:[...h.point],axis:[...h.axis],outward:[...h.outward]}))});
  }
  for(const b of bound)for(let n=b.part.parent;n&&n!==root;n=n.parent)
    if(bound.some(p=>p.part===n))throw Error('Nested native furniture motion parts');
  if(!bound.some(b=>!b.stationary))throw Error('No moving native furniture part');
  if(profile.contactCycle===STORAGE_CONTACT_CYCLE&&!bound.some(b=>b.handles.length))throw Error('Missing storage contact surface');
  return bound;
}
export function applyNativeFurnitureParts(bound,amount){
  if(!Array.isArray(bound)||!Number.isFinite(amount)||amount<0||amount>1)throw Error('Invalid native furniture motion amount');
  for(const b of bound){
    if(b.stationary)continue;
    b.part.setLocalPosition(b.rest[0]+b.translation[0]*amount,b.rest[1]+b.translation[1]*amount,b.rest[2]+b.translation[2]*amount);
    if(b.rotation.some(v=>v!==0))b.part.setLocalEulerAngles(b.rotation[0]*amount,b.rotation[1]*amount,b.rotation[2]*amount);
  }
}


// Authored sleep presentation: same native slot progress as the character;
// no gameplay timers, no per-SKU controller, no replacement of the bed body.
const bedSmooth=t=>{t=qClamp(t);return t*t*(3-2*t);};
const bedMix=(a,b,t)=>a+(b-a)*t;
export function bedPartFrame(desc,rest,progress){
  const p=qClamp(Number.isFinite(progress)?progress:0);
  const prep=bedSmooth(p/.24);
  let scale,anchor,enabled=true;
  if(desc.kind==='drape'){
    // Gather towards the foot first, then lower outside the mattress.
    const gather=bedSmooth(p/.16),drop=bedSmooth((p-.16)/.08);
    scale=[bedMix(1,desc.scale[0],gather),bedMix(1,desc.scale[1],drop),bedMix(1,desc.scale[2],gather)];
    anchor=desc.anchor.map((v,i)=>bedMix(v,desc.target[i],i===1?drop:gather));
  }else if(desc.kind==='sleep'){
    enabled=p>0;
    scale=[1,bedMix(.08,1,prep),1];
    anchor=desc.anchor;
  }else{
    scale=desc.scale.map(v=>bedMix(1,v,prep));
    anchor=desc.anchor.map((v,i)=>bedMix(v,desc.target[i],prep));
  }
  return {enabled,scale,position:anchor.map((v,i)=>v-scale[i]*(desc.anchor[i]-rest[i]))};
}
function bindBedPresentation(root,spec,fit){
  const profile=spec?.bedding;
  if(!profile)return null;
  const triple=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
  const xyz=v=>[v.x,v.y,v.z];
  const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-5);
  if(profile.version!==1||profile.capability!=='sleep'||spec.prefabId!=='bed'||
    spec.authoredSpace!=='instance-local'||spec.boundsSpace!=='scene'||
    !fit||fit.rotationX!==0||fit.rotationY!==0||!near(xyz(fit.scale),[1,1,1])||
    !near(xyz(fit.offset),[0,0,0])||!triple(profile.coverColor)||
    profile.coverColor.some(v=>v<0||v>1)||!Number.isFinite(profile.dim)||profile.dim<0||profile.dim>1||
    !Array.isArray(profile.parts)||profile.parts.length<2||profile.parts.length>12||
    !/^[a-f0-9]{64}$/.test(spec.sha256||''))throw Error('Invalid authored bed profile');
  const nodes=[];function walk(n){nodes.push(n);for(const child of n.children||[])walk(child);}walk(root);
  function unique(name){
    const hits=nodes.filter(n=>n.name===name);
    if(hits.length!==1||hits[0]===root||!hits[0].findComponents('render').some(c=>c.meshInstances?.length))
      throw Error('Missing or duplicate authored bedding part '+name);
    const n=hits[0];
    for(let p=n;p;p=p.parent){
      if(!near(xyz(p.getLocalScale()),[1,1,1])||!near(xyz(p.getLocalEulerAngles()),[0,0,0]))
        throw Error('Nonidentity authored bed basis '+name);
      if(p===root)break;
    }
    return n;
  }
  const names=new Set([profile.accent]),parts=[];
  for(const desc of profile.parts){
    if(typeof desc.name!=='string'||names.has(desc.name)||!['left','right','shared'].includes(desc.slot)||
      !['drape','tuck','sleep'].includes(desc.kind)||!triple(desc.anchor)||!triple(desc.target)||
      !triple(desc.scale)||desc.scale.some(v=>v<=0||v>1))throw Error('Invalid authored bedding descriptor');
    names.add(desc.name);const part=unique(desc.name),rest=xyz(part.getLocalPosition());
    if(!rest.every(Number.isFinite))throw Error('Invalid bed pivot '+desc.name);
    parts.push({part,desc,rest});
  }
  for(const slot of ['left','right']){
    if(parts.filter(b=>b.desc.slot===slot&&b.desc.kind==='drape').length!==1||
      parts.filter(b=>b.desc.slot===slot&&b.desc.kind==='sleep').length!==1)
      throw Error('Missing independent sleep slot '+slot);
  }
  for(const b of parts)for(let n=b.part.parent;n&&n!==root;n=n.parent)
    if(parts.some(p=>p.part===n))throw Error('Nested authored bedding parts');
  const accent=unique(profile.accent),emission=[];
  for(const c of accent.findComponents('render'))for(const mi of c.meshInstances){
    const material=mi.material.clone();
    if(!Number.isFinite(material.emissiveIntensity)){material.destroy();throw Error('Invalid authored bed emission');}
    mi.material=material;emission.push({material,rest:material.emissiveIntensity});
    accent.once('destroy',()=>material.destroy());
  }
  return {parts,emission,profile};
}
function applyBedPresentation(record){
  const bound=record.bedParts;if(!bound)return;
  const {left,right}=record.requestedBedding;
  const key=left+':'+right;if(record.beddingKey===key)return;
  const shared=Math.max(left,right);
  for(const b of bound.parts){
    const frame=bedPartFrame(b.desc,b.rest,b.desc.slot==='shared'?shared:record.requestedBedding[b.desc.slot]);
    b.part.setLocalPosition(...frame.position);b.part.setLocalScale(...frame.scale);b.part.enabled=frame.enabled;
  }
  for(const e of bound.emission){e.material.emissiveIntensity=e.rest*(1-bound.profile.dim*bedSmooth(shared));e.material.update();}
  record.beddingKey=key;
}

export function createMeshyFurnitureVisual({pc,app,onError=()=>{},onReady=()=>{},enabled=true}){
  const assets=new Map(),instances=new WeakMap();
  let failures=0,attached=0;
  // Two independent covers share one small cloth mesh. In bed coordinates
  // the foot hem is fixed, the sides drape to mattress height, and only the
  // occupied half unfolds. No changes to the bed or the skin GLB buffers.
  let coverMesh=null,coverMaterial=null;
  const coloredCoverMaterials=new Map();
  const casCovers=new WeakMap(),beddingFits=new WeakMap();
  async function fitBedding(sku,entity){
    if(!Object.hasOwn(BED_BEDDING_PROVENANCE,sku))return null;
    const meshes=[...new Set(entity.findComponents('render').flatMap(c=>c.meshInstances.map(mi=>mi.mesh)))];
    if(meshes.length!==1)throw Error('Unexpected bed mesh count '+sku);
    const mesh=meshes[0];
    if(!beddingFits.has(mesh))beddingFits.set(mesh,fitBedBeddingMesh(sku,mesh));
    return beddingFits.get(mesh);
  }
  function quiltMaterial(record=null){
    const color=record?.bedProfile?.coverColor;
    if(color){
      const key=color.join(',');
      if(!coloredCoverMaterials.has(key)){
        const material=new pc.StandardMaterial();material.diffuse=new pc.Color(...color);
        material.cull=pc.CULLFACE_NONE;material.update();coloredCoverMaterials.set(key,material);
      }
      return coloredCoverMaterials.get(key);
    }
    if(!coverMaterial){
      coverMaterial=new pc.StandardMaterial();
      coverMaterial.diffuse=new pc.Color(.56,.58,.34);
      coverMaterial.cull=pc.CULLFACE_NONE;coverMaterial.update();
    }
    return coverMaterial;
  }
  function createCover(node,slot,record){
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
    part.addComponent('render',{meshInstances:[new pc.MeshInstance(coverMesh,quiltMaterial(record))]});
    part.setLocalPosition(slot==='left'?-.56:.56,.48,1.12);
    part.enabled=false;node.addChild(part);
    return part;
  }
  function setBedCover(node,slot,unfold){
    const record=instances.get(node);
    if(!record?.visual?.enabled||(!record.bedParts&&!Object.hasOwn(BED_BEDDING_PROVENANCE,record.sku)))return false;
    const part=record[slot]||(unfold>0?record[slot]=createCover(node,slot,record):null);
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
      part.addComponent('render',{meshInstances:[new pc.MeshInstance(mesh,quiltMaterial(instances.get(node)))]});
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
  // The only transition that can hide fallback geometry is load admission.
  // Action-facing API has no representation selection method.
  function attach(node,sku){
    const fit=meshyFurnitureFit(sku);
    if(!enabled||!fit||!node||instances.has(node))return false;
    const components=node.findComponents('render');
    const overlays=[...new Set(components.map(c=>overlayOwner(c.entity,node)).filter(Boolean))];
    const fallback=components.filter(c=>c.enabled&&!overlayOwner(c.entity,node));
    const record={sku,fit,fallback,overlays,visual:null,phase:'loading',modelId:null,missingParts:[],requestedAmount:0,
      bedProfile:meshyFurnitureSpec(sku)?.bedding??null,requestedBedding:{left:0,right:0}};
    instances.set(node,record);
    node.once('destroy',()=>{record.phase='disposed';instances.delete(node);});
    const live=()=>record.phase==='loading'&&node.parent&&instances.get(node)===record;
    load(sku).then(async asset=>{
      if(!live())return;
      let renderEntity=null,pivot=null;
      const restored=[];
      try{
        renderEntity=asset.resource.instantiateRenderEntity();
        if(!renderEntity?.findComponents('render').some(c=>c.meshInstances?.length))throw Error('Empty GLB '+sku);
        if(Object.hasOwn(BED_BEDDING_PROVENANCE,sku)){
          record.bedding=await fitBedding(sku,renderEntity);
          if(!live()){renderEntity.destroy();return;}
        }
        pivot=new pc.Entity('Meshy furniture '+sku);
        pivot.setLocalPosition(fit.offset.x,fit.offset.y,fit.offset.z);
        pivot.setLocalEulerAngles(fit.rotationX,fit.rotationY,0);
        // Scene-authored assets already contain the exact instance-local fit
        // in their GLB hierarchy. The instantiated scene may itself be the
        // scaled root node: replacing its scale destroys the authored fit.
        if(meshyFurnitureSpec(sku)?.boundsSpace!=='scene')
          renderEntity.setLocalScale(fit.scale.x,fit.scale.y,fit.scale.z);
        pivot.addChild(renderEntity);
        record.nativeParts=bindNativeFurnitureParts(renderEntity,meshyFurnitureSpec(sku),fit);
        record.bedParts=bindBedPresentation(renderEntity,meshyFurnitureSpec(sku),fit);
        applyBedPresentation(record);
        // Existing native fixture articulation, independent of body selection.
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
          record.part=joint;record.travel=fit.scale.x*.32;
        }else if(partName)record.missingParts.push(partName);
        const surface=FURNITURE_SURFACES[sku];
        if(surface&&!overlays.some(o=>o.tags.has(OVERLAY_TAG+':'+surface.role)))record.missingParts.push(surface.role);
        // Validate configuration before touching any existing overlay transforms.
        const poses=[];
        for(const overlay of overlays){
          for(const role of SURFACE_ROLES)if(overlay.tags.has(OVERLAY_TAG+':'+role)){
            const pose=furnitureOverlayPose(sku,fit,role);
            if(!pose){record.missingParts.push(role);continue;}
            if(overlay.parent!==node)throw Error('Surface overlay must be instance-local '+role);
            poses.push({overlay,pose});
          }
        }
        if(!live()){pivot.destroy();return;}
        applyFixtureMotion(record);
        for(const {overlay,pose} of poses){
          const vec=v=>[v.x,v.y,v.z];
          restored.push({overlay,position:vec(overlay.getLocalPosition()),scale:vec(overlay.getLocalScale()),rotation:vec(overlay.getLocalEulerAngles())});
          overlay.setLocalPosition(...pose.position);
          overlay.setLocalScale(...pose.scale);
          overlay.setLocalEulerAngles(0,pose.yaw,0);
        }
        node.addChild(pivot);
        record.visual=pivot;
        for(const component of fallback)component.enabled=false;
        record.modelId=++attached;
        record.phase='ready';
        queueMicrotask(()=>{if(record.phase==='ready'&&node.parent&&instances.get(node)===record)onReady(node);});
      }catch(error){
        if(pivot)pivot.destroy();else renderEntity?.destroy();
        record.visual=null;
        if(live()){
          for(const component of fallback)component.enabled=true;
          for(const v of restored){
            v.overlay.setLocalPosition(...v.position);v.overlay.setLocalScale(...v.scale);
            v.overlay.setLocalEulerAngles(...v.rotation);
          }
        }
        throw error;
      }
    }).catch(error=>{
      if(!live())return;
      record.phase='failed';
      failures++;
      console.warn('Using procedural furniture fallback for '+sku,error);
      onError(sku,error);
    });
    return true;
  }
  function applyFixtureMotion(r){
    const amount=r.requestedAmount;
    if(r.amount===amount)return;
    if(r.nativeParts){applyNativeFurnitureParts(r.nativeParts,amount);r.amount=amount;return;}
    if(!r.part)return;
    r.amount=amount;
    if(r.sku==='fixture.fridge')r.part.setLocalEulerAngles(0,68*amount,0);
    if(r.sku==='fixture.shower')r.part.setLocalPosition(-r.travel*amount,0,0);
    if(r.sku==='fixture.toilet')r.part.setLocalPosition(0,-.024*amount,0);
  }
  function fixtureContactFrame(node,predictedAmount=null){
    const r=instances.get(node);
    if(!r||r.phase!=='ready'||!r.visual?.enabled||!r.nativeParts||!effectiveVisible(node))return null;
    if(predictedAmount!==null&&(!Number.isFinite(predictedAmount)||predictedAmount<0||predictedAmount>1))return null;
    const handles=[];
    for(const b of r.nativeParts){
      if(!b.handles.length)continue;
      if(!b.part.parent||!effectiveVisible(b.part))return null;
      const xyz=p=>[p.x,p.y,p.z];
      let world=b.part.getWorldTransform();
      // Predict from the same declared part motion, without changing the scene.
      if(predictedAmount!==null){
        const position=new pc.Vec3(...b.rest.map((v,i)=>v+b.translation[i]*predictedAmount));
        const rotation=new pc.Quat().setFromEulerAngles(...b.rotation.map(v=>v*predictedAmount));
        const local=new pc.Mat4().setTRS(position,rotation,new pc.Vec3(1,1,1));
        world=new pc.Mat4().mul2(b.part.parent.getWorldTransform(),local);
      }
      for(const h of b.handles){
        const f=storageHandleFrame(h,p=>xyz(world.transformPoint(new pc.Vec3(...p))),p=>xyz(world.transformVector(new pc.Vec3(...p))));
        if(!f)return null;
        handles.push({...f,part:b.part.name});
      }
    }
    return handles.length?{sku:r.sku,modelId:r.modelId,amount:predictedAmount??r.amount,handles}:null;
  }
  // Read-only QA receipt, computed on demand from actual render components.
  function presentationStatus(node){
    const r=instances.get(node);
    if(!r)return null;
    const model=r.visual?.findComponents('render')||[];
    return {sku:r.sku,phase:r.phase,modelId:r.modelId,
      modelMeshes:visibleMeshes(model),fallbackMeshes:visibleMeshes(r.fallback),
      fallbackEnabled:r.fallback.filter(c=>c.enabled).length,
      missingParts:[...r.missingParts],
      nativeParts:(r.nativeParts||[]).map(b=>{const p=b.part.getLocalPosition(),q=b.part.getLocalEulerAngles();return {name:b.part.name,position:[p.x,p.y,p.z],rotation:[q.x,q.y,q.z]};}),
      ...(r.bedParts?{beddingParts:r.bedParts.parts.map(b=>({name:b.desc.name,enabled:b.part.enabled,position:[b.part.getLocalPosition().x,b.part.getLocalPosition().y,b.part.getLocalPosition().z],scale:[b.part.getLocalScale().x,b.part.getLocalScale().y,b.part.getLocalScale().z]}))}:{}),
      assetHold:FURNITURE_ASSET_HOLDS[r.sku]??null,
      overlays:r.overlays.map(o=>({name:o.name,visible:visibleMeshes(o.findComponents('render'))>0,
        role:SURFACE_ROLES.find(role=>o.tags.has(OVERLAY_TAG+':'+role))||'effect'}))};
  }
  return Object.freeze({
    attach,setBedCover,setCasBedCover,casBedCoverStatus,presentationStatus,fixtureContactFrame,
    setBedPresentation(node,progress){
      const r=instances.get(node);
      if(!r?.bedProfile||![progress?.left,progress?.right].every(Number.isFinite))return false;
      r.requestedBedding={left:qClamp(progress.left),right:qClamp(progress.right)};
      if(r.phase==='ready')applyBedPresentation(r);
      return true;
    },
    bedBeddingFitStatus(node){const r=node&&instances.get(node);return r?.bedding?{...r.bedding,visible:!!r.visual?.enabled}:null;},
    setFixtureMotion(node,amount){
      const r=instances.get(node);
      if(!r||!Number.isFinite(amount))return;
      r.requestedAmount=Math.max(0,Math.min(1,amount));
      if(r.phase==='ready')applyFixtureMotion(r);
    },
    hasModel:node=>instances.get(node)?.phase==='ready',
    stats:()=>Object.freeze({attached,failures,cachedSkus:assets.size})
  });
}
