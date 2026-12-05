/** Pure authored-plane picking. No per-frame triangle or renderer traversal. */
import {supportSurfacesFor} from './furniture-support-surfaces.js';
import {placeableFor} from './furniture-placeables.js';
import {furnitureSupportModel,supportDescendants,rotateSupportPoint} from './furniture-attachments.js';
export function turnSupportPlacement(pose){
 if(!pose)return null;
 return {...pose,yaw:(pose.yaw+90)%360,...(pose.support?{support:{...pose.support,yaw:(pose.support.yaw+90)%360}}:{})};
}
export function surfacePlacementCandidates(world,parentId,surfaceId,yaw,child=null){
 const state=furnitureSupportModel.resolve(world);if(!state.ok)return [];
 const parent=state.world.instances.find(i=>i.instanceId===parentId&&i.location==='home');
 const surface=parent&&supportSurfacesFor(parent).find(s=>s.id===surfaceId),p=state.poses.get(parentId);
 if(!surface||![0,90,180,270].includes(yaw))return [];
 const poses=[],seen=new Set(),definition=placeableFor(child),localYaw=(yaw-p.yaw+360)%360;
 const rect=b=>{const points=[[b.min[0],b.min[2]],[b.min[0],b.max[2]],[b.max[0],b.min[2]],[b.max[0],b.max[2]]].map(([x,z])=>rotateSupportPoint(x,z,localYaw));return [Math.min(...points.map(p=>p.x)),Math.max(...points.map(p=>p.x)),Math.min(...points.map(p=>p.z)),Math.max(...points.map(p=>p.z))];};
 const down=n=>Math.floor(n/.025)*.025,up=n=>Math.ceil(n/.025)*.025;
 for(const [a,b,c,d] of surface.regions||[surface.region]){
  const xs=new Set([0,-.5,.5,-.84,.84].map(u=>Math.round(((a+b)/2+u*(b-a)/2)/.025)*.025));
  const zs=new Set([0,-.5,.5,-.84,.84].map(v=>Math.round(((c+d)/2+v*(d-c)/2)/.025)*.025));
  if(definition){
   const base=rect(definition.contact);xs.add(up(a+surface.edgeInset-base[0]));xs.add(down(b-surface.edgeInset-base[1]));zs.add(up(c+surface.edgeInset-base[2]));zs.add(down(d-surface.edgeInset-base[3]));
   for(const zone of surface.reserved){
    const bands=definition.sections.filter(s=>s.min[1]-definition.bottomY<=(zone.height??Infinity)).map(rect);
    if(!bands.length)continue;
    const bounds=[Math.min(...bands.map(b=>b[0])),Math.max(...bands.map(b=>b[1])),Math.min(...bands.map(b=>b[2])),Math.max(...bands.map(b=>b[3]))];
    xs.add(down(zone.rect[0]-bounds[1]-.005));xs.add(up(zone.rect[1]-bounds[0]+.005));
    zs.add(down(zone.rect[2]-bounds[3]-.005));zs.add(up(zone.rect[3]-bounds[2]+.005));
   }
  }
  for(const x of xs)for(const z of zs){
   if(x<a||x>b||z<c||z>d)continue;
   const key=x+':'+z;
  if(seen.has(key))continue;seen.add(key);const offset=rotateSupportPoint(x,z,p.yaw);
  poses.push({x:p.x+offset.x,z:p.z+offset.z,yaw,support:{version:1,parentInstanceId:parentId,surfaceId,x,z,yaw:(yaw-p.yaw+360)%360}});
  }
 }
 return poses.sort((a,b)=>a.support.x*a.support.x+a.support.z*a.support.z-b.support.x*b.support.x-b.support.z*b.support.z).slice(0,256);
}
export function supportPlacementAtRay(world,child,near,far,yaw,excludeId=null){
 if(!placeableFor(child)||![near?.x,near?.y,near?.z,far?.x,far?.y,far?.z].every(Number.isFinite)||![0,90,180,270].includes(yaw))return null;
 const state=furnitureSupportModel.resolve(world);if(!state.ok)return null;
 const excluded=excludeId?supportDescendants(world,excludeId):new Set(),hits=[],dy=far.y-near.y;
 if(Math.abs(dy)<1e-8)return null;
 for(const parent of state.world.instances){
  if(parent.location!=='home'||excluded.has(parent.instanceId))continue;
  const p=state.poses.get(parent.instanceId);
  for(const surface of supportSurfacesFor(parent)){
   const y=p.y+surface.planeY,t=(y-near.y)/dy;if(t<0||t>1)continue;
   const x=near.x+(far.x-near.x)*t,z=near.z+(far.z-near.z)*t;
   const local=rotateSupportPoint(x-p.x,z-p.z,(360-p.yaw)%360);
   if(!(surface.regions||[surface.region]).some(([a,b,c,d])=>local.x>=a&&local.x<=b&&local.z>=c&&local.z<=d))continue;
   const lx=Math.round(local.x/.025)*.025,lz=Math.round(local.z/.025)*.025,offset=rotateSupportPoint(lx,lz,p.yaw);
   hits.push({t,pose:{x:p.x+offset.x,z:p.z+offset.z,yaw,
    support:{version:1,parentInstanceId:parent.instanceId,surfaceId:surface.id,x:lx,z:lz,yaw:(yaw-p.yaw+360)%360}}});
  }
 }
 hits.sort((a,b)=>a.t-b.t||a.pose.support.parentInstanceId.localeCompare(b.pose.support.parentInstanceId));
 return hits[0]?.pose||null;
}
