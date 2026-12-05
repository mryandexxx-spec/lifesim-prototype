/** B1.5: pure instance-owned support graph, no renderer, money or storage IO. */
import {supportSurfacesFor,queryLocalSupport} from './furniture-support-surfaces.js';
import {placeableFor} from './furniture-placeables.js';
const EPS=1e-6,CARDINAL=[0,90,180,270];
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
const validId=s=>typeof s==='string'&&/^[a-z][a-z0-9-]{2,63}$/.test(s);
const poseValid=p=>p&&finite(p.x)&&finite(p.z)&&CARDINAL.includes(p.yaw);
const reject=(reason,detail)=>({ok:false,reason,...(detail===undefined?{}:{detail})});
export function rotateSupportPoint(x,z,yaw){
 switch(yaw){case 90:return {x:-z,z:x};case 180:return {x:-x,z:-z};case 270:return {x:z,z:-x};default:return {x,z};}
}
const data=w=>w?.furniture?.instances?w.furniture:w;
export function supportDescendants(world,id){
 const rows=data(world)?.instances||[],ids=new Set([id]);
 for(let n=0;n<rows.length;n++){
  let added=false;for(const row of rows)if(ids.has(row.support?.parentInstanceId)&&!ids.has(row.instanceId)){ids.add(row.instanceId);added=true;}
  if(!added)break;
 }
 return ids;
}
export function supportAncestors(world,id){
 const rows=new Map((data(world)?.instances||[]).map(i=>[i.instanceId,i])),ids=new Set();
 let current=rows.get(id);while(current?.support&&!ids.has(current.support.parentInstanceId)){
  ids.add(current.support.parentInstanceId);current=rows.get(current.support.parentInstanceId);
 }
 return ids;
}
export function supportResourceLocked(world,id,lockedIds=[]){
 const involved=new Set([...supportDescendants(world,id),...supportAncestors(world,id)]);
 return lockedIds.some(x=>involved.has(x));
}
function boxAt(pose,bounds){
 const corners=[[bounds.min[0],bounds.min[2]],[bounds.min[0],bounds.max[2]],
  [bounds.max[0],bounds.min[2]],[bounds.max[0],bounds.max[2]]].map(([x,z])=>rotateSupportPoint(x,z,pose.yaw));
 return {min:[pose.x+Math.min(...corners.map(p=>p.x)),pose.y+bounds.min[1],pose.z+Math.min(...corners.map(p=>p.z))],
  max:[pose.x+Math.max(...corners.map(p=>p.x)),pose.y+bounds.max[1],pose.z+Math.max(...corners.map(p=>p.z))]};
}
const intersects=(a,b)=>a.min.every((v,k)=>v<b.max[k]-EPS&&a.max[k]>b.min[k]+EPS);
function contact(item,definition){
 const s=item.support,c=definition.contact,offset=rotateSupportPoint((c.min[0]+c.max[0])/2,(c.min[2]+c.max[2])/2,s.yaw);
 return {id:item.instanceId,localPose:{x:s.x+offset.x,z:s.z+offset.z,yaw:s.yaw},
  footprint:{width:c.max[0]-c.min[0],depth:c.max[2]-c.min[2],height:Math.max(...definition.sections.map(b=>b.max[1]))-definition.bottomY}};
}
/** Providers are immutable authored capabilities; injectable for negative controls. */
export function createFurnitureSupportModel({surfacesFor=supportSurfacesFor,placeable=placeableFor}={}){
 const surface=(row,id)=>surfacesFor({...row,location:'home'}).find(s=>s.id===id)||null;
 function resolve(world,{recover=false,checkFit=true}={}){
  const source=data(world);if(!Array.isArray(source?.instances)||source.instances.length>128)return reject('invalid-support-world');
  const rows=source.instances.map(i=>({...i})),byId=new Map(rows.map(i=>[i.instanceId,i]));
  if(byId.size!==rows.length||rows.some(i=>!validId(i.instanceId)||!poseValid(i)||!['home','storage'].includes(i.location)))return reject('invalid-support-world');
  const bad=new Set(),poses=new Map(),visiting=new Set(),order=[];
  function visit(row){
   if(poses.has(row.instanceId))return true;
   if(visiting.has(row.instanceId)){bad.add(row.instanceId);return false;}
   visiting.add(row.instanceId);
   const s=row.support;
   let pose;
   if(s===undefined)pose={x:row.x,y:0,z:row.z,yaw:row.yaw};
   else{
    const parent=record(s)&&byId.get(s.parentInstanceId),d=placeable(row);
    const region=parent&&surface(parent,s.surfaceId);
    if(!record(s)||s.version!==1||!poseValid(s)||!validId(s.parentInstanceId)||!parent||!d||!region||parent.location!==row.location||!visit(parent)){
     bad.add(row.instanceId);visiting.delete(row.instanceId);return false;
    }
    const p=poses.get(parent.instanceId),xz=rotateSupportPoint(s.x,s.z,p.yaw);
    pose={x:p.x+xz.x,y:p.y+region.planeY-d.bottomY,z:p.z+xz.z,yaw:(p.yaw+s.yaw)%360};
    if(![pose.x,pose.y,pose.z].every(finite)){bad.add(row.instanceId);visiting.delete(row.instanceId);return false;}
    row.support={version:1,parentInstanceId:parent.instanceId,surfaceId:region.id,x:s.x,z:s.z,yaw:s.yaw};
    Object.assign(row,{x:pose.x,z:pose.z,yaw:pose.yaw});
   }
   poses.set(row.instanceId,pose);order.push(row.instanceId);visiting.delete(row.instanceId);return true;
  }
  for(const row of rows)visit(row);
  function recoverRows(invalid){
   for(const id of [...invalid])for(const child of supportDescendants({instances:rows},id))invalid.add(child);
   for(const row of rows)if(invalid.has(row.instanceId)){delete row.support;row.location='storage';}
   const fixed=resolve({...source,instances:rows});
   return fixed.ok?{...fixed,recovered:[...invalid]}:fixed;
  }
  if(bad.size)return recover?recoverRows(bad):reject('invalid-support-graph',[...bad]);
  const volumes=new Map(rows.map(row=>[row.instanceId,placeable(row)?.sections.map(b=>boxAt(poses.get(row.instanceId),b))||[]]));
  const invalid=new Set();
  for(const row of rows){
   if(!checkFit)break;
   if(!row.support)continue;
   const parent=byId.get(row.support.parentInstanceId),region=surface(parent,row.support.surfaceId),d=placeable(row);
   const candidate=contact(row,d),others=rows.filter(i=>i.instanceId!==row.instanceId&&i.support?.parentInstanceId===parent.instanceId&&i.support.surfaceId===region.id).map(i=>contact(i,placeable(i)));
   const fit=queryLocalSupport(region,candidate.localPose,candidate.footprint,others,parent.instanceId);
   if(!fit.ok){invalid.add(row.instanceId);continue;}
   // Every ancestor keeps its authored interaction envelope, including when a
   // descendant overhangs its immediate supporting object.
   const protection=[];
   for(let current=row;current.support;current=byId.get(current.support.parentInstanceId)){
    const owner=byId.get(current.support.parentInstanceId),s=surface(owner,current.support.surfaceId),p=poses.get(owner.instanceId);
    protection.push(...s.reserved.map(z=>boxAt(p,{min:[z.rect[0],s.planeY,z.rect[2]],max:[z.rect[1],s.planeY+(z.height??100),z.rect[3]]})));
   }
   if(volumes.get(row.instanceId).some(a=>protection.some(b=>intersects(a,b))))invalid.add(row.instanceId);
   const ancestors=supportAncestors({instances:rows},row.instanceId),descendants=supportDescendants({instances:rows},row.instanceId);
   for(const peer of rows){
    if(row.location!=='home')break;
    if(peer.location!==row.location||!peer.support||ancestors.has(peer.instanceId)||descendants.has(peer.instanceId))continue;
    if(volumes.get(row.instanceId).some(a=>volumes.get(peer.instanceId).some(b=>intersects(a,b))))invalid.add(row.instanceId);
   }
  }
  if(invalid.size)return recover?recoverRows(invalid):reject('support-fit-or-clearance',[...invalid]);
  return {ok:true,world:{...source,instances:rows},poses,volumes,order,recovered:[]};
 }
 function move(world,id,pose,{lockedInstanceIds=[],readySupportInstanceIds=null,ceilingY=2.9}={}){
  const source=data(world),row=source?.instances?.find(i=>i.instanceId===id);
  if(!row||!poseValid(pose)||!finite(ceilingY))return reject('invalid-pose');
  if(supportResourceLocked(source,id,lockedInstanceIds))return reject('reserved');
  const members=supportDescendants(source,id),parentId=pose.support?.parentInstanceId;
  if(parentId&&(members.has(parentId)||supportResourceLocked(source,parentId,lockedInstanceIds)))return reject(members.has(parentId)?'support-cycle':'reserved');
  if(parentId&&(!Array.isArray(readySupportInstanceIds)||!readySupportInstanceIds.includes(parentId)))return reject('support-not-ready');
  const next=source.instances.map(i=>{
   if(i.instanceId!==id)return {...i};
   const changed={...i,x:pose.x,z:pose.z,yaw:pose.yaw};
   if(pose.support!==undefined)changed.support=pose.support;else delete changed.support;
   return changed;
  });
  const result=resolve({...source,instances:next});if(!result.ok)return result;
  for(const member of members){
   const item=result.world.instances.find(i=>i.instanceId===member),p=result.poses.get(member);
   if(item.location!=='home')continue;
   if(result.volumes.get(member).some(b=>b.min[1]<-EPS||b.max[1]>ceilingY-EPS))return reject('support-ceiling',member);
   if(item.support&&p.y<0)return reject('invalid-support-height');
  }
  return result;
 }
 function preview(world,id,pose){
  const source=data(world),members=supportDescendants(source,id);
  if(!poseValid(pose)||!source?.instances?.some(i=>i.instanceId===id))return reject('invalid-pose');
  const rows=source.instances.map(i=>{
   const next={...i,...(members.has(i.instanceId)?{location:'home'}:{})};
   if(i.instanceId===id){Object.assign(next,{x:pose.x,z:pose.z,yaw:pose.yaw});
    if(pose.support!==undefined)next.support=pose.support;else delete next.support;}
   return next;
  });
  return resolve({...source,instances:rows},{checkFit:false});
 }
 return Object.freeze({resolve,move,preview,surface,placeable});
}
export const furnitureSupportModel=createFurnitureSupportModel();
export function recoverFurnitureSupports(instances){
 if(!instances.some(i=>i.support!==undefined))return instances;
 const result=furnitureSupportModel.resolve({instances},{recover:true});
 return result.ok?result.world.instances:instances.map(i=>{const r={...i};if(r.support!==undefined){delete r.support;r.location='storage';}return r;});
}
export function furnitureSupportPoses(world){return furnitureSupportModel.resolve(world);}
export function validateSupportHeight(world,ceilingY=2.9){
 const state=furnitureSupportModel.resolve(world);if(!state.ok)return state;
 if(!finite(ceilingY)||ceilingY<=0)return reject('support-ceiling');
 const invalid=state.world.instances.filter(i=>i.location==='home'&&i.support&&state.volumes.get(i.instanceId).some(b=>b.min[1]<-EPS||b.max[1]>ceilingY-EPS));
 return invalid.length?reject('support-ceiling',invalid.map(i=>i.instanceId)):{ok:true};
}
export function recoverSupportHeight(instances,ceilingY=2.9){
 if(!instances.some(i=>i.support!==undefined))return instances;
 const valid=validateSupportHeight({instances},ceilingY);if(valid.ok)return instances;
 if(valid.reason!=='support-ceiling'||!Array.isArray(valid.detail))return recoverFurnitureSupports(instances);
 let world={instances};for(const id of valid.detail)world={instances:storeSupportComposition(world,id)};
 return recoverFurnitureSupports(world.instances);
}
export function placeableObstacle(item){
 const d=item.support&&placeableFor(item);if(!d)return null;
 return {minX:Math.min(...d.sections.map(b=>b.min[0])),maxX:Math.max(...d.sections.map(b=>b.max[0])),
  minZ:Math.min(...d.sections.map(b=>b.min[2])),maxZ:Math.max(...d.sections.map(b=>b.max[2]))};
}
export function storeSupportComposition(world,id){
 const members=supportDescendants(world,id);
 return data(world).instances.map(i=>{const row={...i};
  if(members.has(i.instanceId)){row.location='storage';if(i.instanceId===id)delete row.support;}
  return row;});
}
export function sellSupportComposition(world,id){
 const members=supportDescendants(world,id);
 return data(world).instances.filter(i=>i.instanceId!==id).map(i=>{const row={...i};
  if(members.has(i.instanceId)){row.location='storage';if(row.support?.parentInstanceId===id)delete row.support;}
  return row;});
}
