/** B1.5 S1: measured horizontal furniture support, not a placement transaction.
 * Metres in the furniture-local frame, +Y up, -Z front; yaw uses the existing
 * furniture catalog convention. Only explicitly qualified SKU geometry exists.
 * No save data, renderer dependency, simulation writes, or implicit fallback.
 */
const rect=(...coords)=>Object.freeze(coords);
const zone=(id,...coords)=>Object.freeze({id,rect:rect(...coords)});
export const SUPPORT_SURFACE_VERSION=2;
export const FURNITURE_SUPPORT_SURFACES=Object.freeze({
 'prep.oak':Object.freeze([Object.freeze({
  id:'worktop',version:SUPPORT_SURFACE_VERSION,sku:'prep.oak',prefabId:'prep',
  assetPath:'assets/furniture/meshy-room-v2/prep.oak.b1-81b9e607.glb',
  assetSHA256:'81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac',
  planeY:.945,supportTolerance:.0015,region:rect(-.50,.50,-.34,.34),
  edgeInset:.025,maxHeight:3.4,
  // Permanent reservations for transient existing prep roles, not occupancy
  // depending on the selected recipe or whether cooking is currently active.
  reserved:Object.freeze([
   zone('prep-front',-.50,.50,-.34,-.035),
   zone('prep-grains',-.310,-.030,.094,.226),
   zone('prep-herbs',.018,.122,.112,.212),
   zone('prep-dairy',.240,.360,.096,.224)
  ])
 })]),
 'legacy.table':Object.freeze([Object.freeze({
  id:'tabletop',version:SUPPORT_SURFACE_VERSION,sku:'legacy.table',prefabId:'table',
  assetPath:'assets/furniture/meshy-room-v2/legacy.table.s2-75f55ddc.glb',
  assetSHA256:'75f55ddca9fc98d4e0ab3790fa39efb17952c3b29f5fd155dacb2e0469c89897',
  planeY:.46,supportTolerance:.003,region:rect(-.65,.65,-.32,.32),
  edgeInset:.025,maxHeight:3.4,
  reserved:Object.freeze([
   Object.freeze({...zone('candle',-.15,.15,-.15,.15),height:.30}),
   Object.freeze({...zone('cup-left',-.455,-.245,-.015,.195),height:.16}),
   Object.freeze({...zone('cup-right',.245,.455,-.015,.195),height:.16}),
   Object.freeze({...zone('flowers',-.16,.16,-.28,-.10),height:.34})
  ])
 })]),
 'diningtable.farm':Object.freeze([Object.freeze({
  id:'tabletop',version:SUPPORT_SURFACE_VERSION,sku:'diningtable.farm',prefabId:'diningtable',
  assetPath:'assets/furniture/of-r2/diningtable.farm.glb',assetSHA256:'7a2910b7a0e6d7bfc2765b4edd98d42aa7482543d7e125fa9e89299c8422f645',
  // Authored plank bevels have a measured 3.551mm maximum gap; no holes.
  planeY:.8600000143051147,supportTolerance:.004,region:rect(-1,1,-.55,.55),edgeInset:.025,maxHeight:3.4,
  reserved:Object.freeze([Object.freeze({...zone('dining-service',-.70,.70,-.70,.70),height:.30})])
 })]),
 'diningtable.oval':Object.freeze([Object.freeze({
  id:'tabletop',version:SUPPORT_SURFACE_VERSION,sku:'diningtable.oval',prefabId:'diningtable',
  assetPath:'assets/furniture/of-r2/diningtable.oval.glb',assetSHA256:'c62d80e446707fec81d5374762c8d7013a8ff30a96f1758cf56527b429da2fdc',
  planeY:.8550000190734863,supportTolerance:.001,region:rect(-.85,.85,-.32,.32),
  regions:Object.freeze([rect(-.85,.85,-.32,.32),rect(-1,1,-.15,.15)]),edgeInset:.025,maxHeight:3.4,
  reserved:Object.freeze([Object.freeze({...zone('dining-service',-.70,.70,-.70,.70),height:.30})])
 })]),
 'dresser.arch':Object.freeze([Object.freeze({
  id:'top',version:SUPPORT_SURFACE_VERSION,sku:'dresser.arch',prefabId:'dresser',
  assetPath:'assets/furniture/meshy-room-v1/dresser.arch.g-d1-9dcd0ab8.glb',assetSHA256:'9dcd0ab8c6040e4d13a4fdd6ab67b900d7483e905a9dd327e1ef6a479eeb2e9d',
  planeY:1.097499966621399,supportTolerance:.001,region:rect(-.78,.78,-.38,.38),edgeInset:.025,maxHeight:3.4,
  reserved:Object.freeze([Object.freeze({...zone('front-access',-.94,.94,-.55,-.42),height:.30})])
 })])
});
const EMPTY=Object.freeze([]),CARDINAL=Object.freeze([0,90,180,270]),EPS=1e-9;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const validId=s=>typeof s==='string'&&/^[a-z][a-z0-9-]{2,63}$/.test(s);
const validPose=p=>p&&finite(p.x)&&finite(p.z)&&CARDINAL.includes(p.yaw);
const validFootprint=f=>f&&[f.width,f.depth,f.height].every(n=>finite(n)&&n>0);
export function supportSurfacesFor(instance){
 if(!instance||instance.location!=='home'||!validId(instance.instanceId)||!validPose(instance))return EMPTY;
 // Original v1 tables have no SKU field; only the canonical starter identity
 // may resolve that alias. Do not silently classify arbitrary missing SKUs.
 const sku=instance.itemDefinitionId??(instance.prefabId==='table'&&
  instance.instanceId==='home-table-1'?'legacy.table':null);
 if(!Object.hasOwn(FURNITURE_SUPPORT_SURFACES,sku))return EMPTY;
 const surfaces=FURNITURE_SUPPORT_SURFACES[sku];
 return surfaces[0].prefabId===instance.prefabId?surfaces:EMPTY;
}
export function supportSurfaceFor(instance,id){
 return supportSurfacesFor(instance).find(s=>s.id===id)||null;
}
function rotate(x,z,yaw){
 switch(yaw){case 90:return [-z,x];case 180:return [-x,-z];case 270:return [z,-x];default:return [x,z];}
}
export function supportWorldPose(instance,surfaceId,localPose,floorY){
 const surface=supportSurfaceFor(instance,surfaceId);
 if(!surface||!validPose(localPose)||!finite(floorY))return null;
 const [x,z]=rotate(localPose.x,localPose.z,instance.yaw);
 const pose={x:instance.x+x,y:floorY+surface.planeY,z:instance.z+z,yaw:(instance.yaw+localPose.yaw)%360};
 return [pose.x,pose.y,pose.z].every(finite)?pose:null;
}
export function supportFootprintRect(pose,footprint){
 if(!validPose(pose)||!validFootprint(footprint))return null;
 const swap=pose.yaw===90||pose.yaw===270;
 const x=(swap?footprint.depth:footprint.width)/2,z=(swap?footprint.width:footprint.depth)/2;
 const result=[pose.x-x,pose.x+x,pose.z-z,pose.z+z];
 return result.every(finite)?result:null;
}
function contains(outer,inner,inset=0){
 return inner[0]>=outer[0]+inset-EPS&&inner[1]<=outer[1]-inset+EPS&&
  inner[2]>=outer[2]+inset-EPS&&inner[3]<=outer[3]-inset+EPS;
}
function intersects(a,b){
 // Touching a protected zone or another footprint is not free space.
 return a[0]<=b[1]+EPS&&a[1]>=b[0]-EPS&&a[2]<=b[3]+EPS&&a[3]>=b[2]-EPS;
}
const fail=(reason,detail)=>detail===undefined?{ok:false,reason}:{ok:false,reason,detail};
function fits(surface,localPose,footprint){
 const bounds=supportFootprintRect(localPose,footprint);
 if(!bounds)return fail('invalid-footprint-or-pose');
 if(footprint.height>surface.maxHeight+EPS)return fail('height-limit');
 if(!(surface.regions||[surface.region]).some(region=>contains(region,bounds,surface.edgeInset)))return fail('outside-support');
 const zone=surface.reserved.find(z=>intersects(bounds,z.rect));
 if(zone)return fail('reserved-zone',zone.id);
 return {ok:true,rect:bounds};
}
/** Geometry-only, read-only query. Caller MUST supply an explicit complete
 * occupancy list for this surface and floor elevation. A successful result
 * does not authorize purchase, save, attachment, or actual scene placement.
 * Occupants are {id,localPose,footprint}; no automatic self-exclusion.
 */
export function querySupportPlacement(instance,surfaceId,localPose,footprint,occupants,floorY){
 const surface=supportSurfaceFor(instance,surfaceId);
 if(!surface)return fail('unsupported-surface');
 if(!finite(floorY))return fail('invalid-context');
 const result=queryLocalSupport(surface,localPose,footprint,occupants,instance.instanceId);
 if(!result.ok)return result;
 const worldPose=supportWorldPose(instance,surfaceId,localPose,floorY);
 if(!worldPose)return fail('invalid-context');
 return {...result,surfaceId:surface.id,supportInstanceId:instance.instanceId,worldPose};
}
/** Shared geometric validator for the persistent graph and S1 read-only API. */
export function queryLocalSupport(surface,localPose,footprint,occupants,parentId=null){
 if(!surface||!Array.isArray(occupants)||occupants.length>128)return fail('invalid-context');
 const candidate=fits(surface,localPose,footprint);
 if(!candidate.ok)return candidate;
 const ids=new Set(),existing=[];
 for(const occupant of occupants){
  if(!occupant||!validId(occupant.id)||ids.has(occupant.id)||occupant.id===parentId)return fail('invalid-occupancy');
  ids.add(occupant.id);
  const peer=fits(surface,occupant.localPose,occupant.footprint);
  if(!peer.ok||existing.some(p=>intersects(p.rect,peer.rect)))return fail('invalid-occupancy',occupant.id);
  existing.push({id:occupant.id,rect:peer.rect});
 }
 const conflict=existing.find(p=>intersects(candidate.rect,p.rect));
 if(conflict)return fail('occupied',conflict.id);
 return {ok:true,rect:candidate.rect};
}
