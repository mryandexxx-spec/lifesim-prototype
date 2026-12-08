/** Native residential lot adapter. World data stays in its native owner;
 * no duplicate save, remote simulation, or alternate construction solver.
 * First neighborhood uses the already supported native residential footprint.
 */
import {BUILD_LOT,BUILD_STEP,createCompactConstructionProfile,newCompactConstructionWorld,restoreCompactConstructionWorld,
 constructionContains,constructionParcelBounds} from '../construction.js';
import {currentResidenceId} from '../resident-registry.js';
import {findPath,isWalkable,isClearLine,ACTOR_RADIUS} from '../navigation.js';
import {BED_SLOTS} from '../bed-layout.js';
import {furniturePoint} from '../furniture-transform.js';
import {neighborhoodResidencePlan} from './neighborhood-content.js';
import {newOutdoorsWorld,insideLot} from '../lot-surface.js';
import {FURNITURE_CATALOG,restoreFurnitureWorld,instanceRect,furnitureActionApproach} from '../furniture-catalog.js';
import {proposeFurnitureMove} from '../furniture-layout.js';
import {spatialCatalogSnapshot,spatialHomeLotId,spatialLotPortals} from './spatial.js';
import {OUTDOOR_CATALOG} from '../outdoor-catalog.js';
import {getLot,getDistrict,resolveLegacyLot,localToCity,cityToLocal,catalogSnapshot} from './catalog.js';
const nativeFootprint=lot=>lot?.kind==='residential'&&lot.available&&lot.step===BUILD_STEP&&
 Object.keys(BUILD_LOT).every(k=>lot.bounds[k]===BUILD_LOT[k]);
/** Read a target only from the caller's already admitted native lot.
 * Typed namespaces prevent a pool fixture, garden plot or furniture ID
 * from resolving to an unrelated object. Never returns mutable save data. */
export function scopedNativeLotTarget(world,lotId,ref){
 if(!world||typeof lotId!=='string'||ref?.lotId!==lotId||typeof ref.id!=='string')return null;
 const out=world.outdoors;
 const find=rows=>Array.isArray(rows)?rows.filter(row=>row?.instanceId===ref.id):[];
 let row;
 switch(ref.kind){
  case 'furniture':{
   const matches=find(world.furniture?.instances).filter(i=>i.location==='home');
   if(matches.length!==1)return null;row=matches[0];break;
  }
  case 'outdoor':
  case 'garden':{
   const matches=find(out?.features);
   if(matches.length!==1)return null;row=matches[0];
   if(ref.kind==='garden'&&(OUTDOOR_CATALOG[row.itemId]?.category!=='garden'||!Object.hasOwn(out.gardens||{},ref.id)||!out.gardens[ref.id]))return null;
   break;
  }
  case 'pool':{
   const matches=(out?.pools||[]).filter(p=>p.poolId===ref.id);
   if(matches.length!==1)return null;
   return Object.freeze({lotId,kind:ref.kind,id:ref.id});
  }
  case 'poolFixture':{
   const matches=(out?.poolFixtures||[]).filter(f=>f.fixtureId===ref.id);
   if(matches.length!==1||matches[0].poolId!==ref.poolId||
      !scopedNativeLotTarget(world,lotId,{lotId,kind:'pool',id:ref.poolId}))return null;
   return Object.freeze({lotId,kind:ref.kind,id:ref.id,poolId:ref.poolId});
  }
  default:return null;
 }
 return Object.freeze({lotId,kind:ref.kind,id:ref.id,x:row.x,z:row.z});
}
export function nativeLotView(catalog,lotId,world){
 const lot=getLot(catalog,lotId);
 if(!nativeFootprint(lot)||!getDistrict(catalog,lot.districtId)?.available||
    !world?.construction||!world?.outdoors||!Array.isArray(world?.furniture?.instances))return null;
 return Object.freeze({
  lotId:lot.id,bounds:lot.bounds,step:lot.step,
  target(ref){return scopedNativeLotTarget(world,lot.id,ref);},
  object(ref){
   if(ref?.lotId!==lot.id||typeof ref.instanceId!=='string')return null;
   const items=[...world.furniture.instances,...(world.outdoors.features||[])].filter(x=>x.instanceId===ref.instanceId);
   if(items.length!==1)return null;
   const item=items[0];
   return item?Object.freeze({lotId:lot.id,instanceId:item.instanceId,x:item.x,z:item.z,
    location:item.location??'outdoors'}):null;
  },
  localRoute(from,to){return findPath(from,to,world);},
  cityRoute(from,to){
   const a=cityToLocal(catalog,lot.id,from),b=cityToLocal(catalog,lot.id,to);
   const inside=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z)&&
     p.x>=lot.bounds.minX&&p.x<=lot.bounds.maxX&&p.z>=lot.bounds.minZ&&p.z<=lot.bounds.maxZ;
   // Native pathfinding can snap a start outside its grid to a free cell.
   // That is not valid admission to a different residential lot.
   if(!a.ok||!b.ok||!inside(a.point)||!inside(b.point))return null;
   const path=findPath(a.point,b.point,world);
   if(!path)return null;
   const mapped=path.map(p=>localToCity(catalog,lot.id,p));
   return mapped.every(p=>p.ok)?mapped.map(p=>p.point):null;
  }
 });
}
export function localNativeLot(root,topology){
 const m=topology?.mapping,c=topology?.catalog;
 if(!topology?.ok||!m||currentResidenceId(root)!==m.dwellingId)return null;
 const mapped=resolveLegacyLot(c,m.sourceSchema);
 return mapped.ok&&mapped.lot.id===m.lotId?nativeLotView(c,m.lotId,root.world):null;
}

/** Ephemeral editor admission. A session is never transferred to a new root
 * or catalog/mapping by a reused object ID. Native world components may be
 * replaced by successful local edits; they are not independent owners. */
export function captureNativeLotEdit(root,topology){
 const lot=localNativeLot(root,topology);
 return lot?Object.freeze({root,topology,lotId:lot.lotId}):null;
}
export function matchesNativeLotEdit(token,root,topology){
 return Boolean(token&&token.root===root&&token.topology===topology&&
  localNativeLot(root,topology)?.lotId===token.lotId);
}


/** WORLD-04 B2c.1: actual compact residential geometry. This is a read-only
 * native world/route admission seam, NOT owner permission, CAS admission,
 * a city save reader or permission to build on somebody else's parcel.
 * Preview access and the original legacy mapping remain unchanged.
 */
const compactGeometries=new WeakMap(),compactWorldGeometry=new WeakMap();
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,ks)=>record(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const copy=x=>JSON.parse(JSON.stringify(x));
function equal(a,b){
 if(a===b)return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
 return record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
}
function freeze(x){if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;}
const fail=reason=>Object.freeze({ok:false,reason});
const ok=value=>Object.freeze({ok:true,...value});
/** The existing interior manifest is the only currently authored lattice-
 * aligned residential shell. Courtyard-only facades are not houses yet.
 * No hardcoded lot ID or change to the trusted city catalog.
 */
export function createCompactResidentialGeometry(topology,lotId){
 return createCompactGeometry(topology,lotId,null);
}
/** Opt-in prospective home geometry for a trusted authored residence plan.
 * The old preview-only geometry and its negative controls stay unchanged.
 */
export function createProspectiveResidentialGeometry(topology,lotId){
 const plan=neighborhoodResidencePlan(topology,lotId);
 return plan?createCompactGeometry(topology,lotId,plan):fail('compact-residence-plan-required');
}
function createCompactGeometry(topology,lotId,plan){
 try{
  const c=topology?.catalog,spatial=topology?.spatial,lot=getLot(c,lotId);
  const a=catalogSnapshot(c),b=spatialCatalogSnapshot(spatial);
  if(!topology?.ok||!a.ok||!b.ok||!equal(a.value,b.value)||lotId===spatialHomeLotId(spatial)||
     lot?.kind!=='residential'||!lot.available||!getDistrict(c,lot.districtId)?.available||lot.step!==BUILD_STEP)
   return fail('compact-lot-context');
  const access=spatial.lotAccess.find(row=>row.lotId===lotId);
  if(access?.access!=='preview'||!access.walkArea||lot.manifestId!==(plan?.manifestId??'world03.interior'))
   return fail('compact-residential-manifest-pending');
  const area=access.walkArea,starter=plan?plan.shell:{west:area.minX/BUILD_STEP,east:area.maxX/BUILD_STEP,
   north:area.minZ/BUILD_STEP,south:area.maxZ/BUILD_STEP};
  const front=starter.north*BUILD_STEP;
  if(plan){
   // At least .9m clear geometric setback on each side, before accounting
   // for the actual A* grid/body clearance in the world validator below.
   const setback=[starter.west*BUILD_STEP-lot.bounds.minX,lot.bounds.maxX-starter.east*BUILD_STEP,
    front-lot.bounds.minZ,lot.bounds.maxZ-starter.south*BUILD_STEP];
   if(setback.some(x=>x<.9))return fail('compact-residential-setback');
  }
  const made=createCompactConstructionProfile(lot.bounds,starter);if(!made.ok)return made;
  // Derive actual front door cells from catalog portals. The native door
  // width is three half-meter sections; exact visual alignment is later.
  const portals=spatialLotPortals(spatial,lotId),used=new Set(),openings=[];
  if(!portals.length)return fail('compact-residential-portal');
  for(const portal of portals){
   const {x,z}=portal.point;
   if(plan?z>front-.6:z<area.minZ+.32||z>area.minZ+1.1)return fail('compact-residential-portal');
   const i=Math.floor(x/BUILD_STEP),ids=[i-1,i,i+1];
   if(ids.some(j=>j<starter.west||j>=starter.east||used.has(j)))return fail('compact-residential-portal');
   ids.forEach(j=>used.add(j));
   openings.push({id:'opening-'+(openings.length+1),type:'door',edgeIds:ids.map(j=>'starter:north:'+j)});
  }
  const geometry=freeze({cityId:c.cityId,revision:c.revision,lotId,bounds:{...lot.bounds},step:lot.step,
   shell:{...starter},portalIds:portals.map(p=>p.id),access:'preview',
   ...(plan?{residencePlanId:plan.id,purpose:'prospective-residence'}:{})});
  compactGeometries.set(geometry,{catalog:c,spatial,profile:made.profile,portals,openings:freeze(openings),plan});
  return ok({geometry});
 }catch{return fail('compact-lot-unqualified');}
}
function floorRect(construction,r){
 const bounds=constructionParcelBounds(construction);
 if(!bounds||r.minX<bounds.minX||r.maxX>bounds.maxX||r.minZ<bounds.minZ||r.maxZ>bounds.maxZ)return false;
 // Every half-meter floor cell overlapped by the full footprint must
 // actually exist. This is the native floor predicate, not a second solver.
 for(let i=Math.floor(r.minX/BUILD_STEP);i<Math.ceil(r.maxX/BUILD_STEP);i++)
  for(let j=Math.floor(r.minZ/BUILD_STEP);j<Math.ceil(r.maxZ/BUILD_STEP);j++)
   if(!constructionContains(construction,(i+.5)*BUILD_STEP,(j+.5)*BUILD_STEP))return false;
 return true;
}
function initialCompactConstruction(context){
 const made=newCompactConstructionWorld(context.profile);
 if(!made.ok)return made;
 const construction=copy(made.world);
 construction.openings=copy(context.openings);construction.nextId=construction.openings.length+1;
 return ok({construction});
}
function exactNativeRoute(from,to,world){
 if(!isWalkable(from.x,from.z,world)||!isWalkable(to.x,to.z,world))return null;
 const route=findPath(from,to,world);
 return route&&route.every((point,i)=>isClearLine(i?route[i-1]:from,point,world))?route:null;
}
function prospectiveSites(geometry){
 const b=geometry.bounds,s=geometry.shell,m=.75,midX=(s.west+s.east)*BUILD_STEP/2,midZ=(s.north+s.south)*BUILD_STEP/2;
 return [
  {id:'front-yard',point:{x:midX,z:b.minZ+m}},
  {id:'west-yard',point:{x:b.minX+m,z:midZ}},
  {id:'east-yard',point:{x:b.maxX-m,z:midZ}},
  {id:'rear-yard',point:{x:midX,z:b.maxZ-m}},
  {id:'interior',point:{x:midX,z:midZ}}
 ];
}
function prospectiveContacts(world){
 const items=world.furniture.instances.filter(i=>i.location==='home'),sites=[];
 for(const prefab of ['bed','fridge','shower','toilet','sofa']){
  const rows=items.filter(i=>i.prefabId===prefab);
  if(rows.length!==1)return null;
  const item=rows[0];
  if(prefab==='bed'){
   for(const [id,slot] of Object.entries(BED_SLOTS)){
    const point=furniturePoint(world,'bed',slot.approach,item.instanceId);
    if(!point)return null;
    sites.push({id:'bed:'+id,point:{x:point.x,z:point.z}});
   }
  }else{
   const point=furnitureActionApproach(world,prefab,item.instanceId);
   if(!point)return null;
   sites.push({id:prefab,point});
  }
 }
 return sites;
}
export function restoreCompactResidentialWorld(raw,geometry){
 try{
  const context=compactGeometries.get(geometry);
  if(!context||!exact(raw,['construction','furniture','outdoors']))return fail('compact-world-context');
  const made=restoreCompactConstructionWorld(raw.construction,context.profile);
  if(!made.ok)return made;
  if(context.plan){
   // No general compact construction editor yet. A prospective residence
   // must preserve the exact authored shell, door apertures and floor cells.
   const authored=initialCompactConstruction(context);
   if(!authored.ok||!equal(raw.construction,authored.construction))return fail('compact-residence-shell-mismatch');
  }
  // First stage intentionally has no outdoor edit state. Pool/ground indices
  // and mounted/support-surface rules require their own qualification.
  if(!equal(raw.outdoors,newOutdoorsWorld()))return fail('compact-outdoor-domain-pending');
  const construction=made.world,furniture=restoreFurnitureWorld(raw.furniture),outdoors=newOutdoorsWorld();
  if(!equal(raw.furniture,furniture))return fail('compact-furniture-inverse');
  const world={construction,furniture,outdoors};
  for(const item of furniture.instances){
   if(item.location!=='home')continue;
   const def=FURNITURE_CATALOG[item.prefabId];
   if(!def||item.mount)return fail('compact-furniture-domain-pending');
   if(![def.footprint,...def.extras.map(e=>e.footprint)].every(rect=>floorRect(construction,instanceRect(item,rect))))
    return fail('compact-furniture-floor');
   // Reuse the native placement/collision transaction at the same pose.
   // Nothing is adopted; only its validation result is used.
   const placement=proposeFurnitureMove(furniture,item.instanceId,{x:item.x,z:item.z,yaw:item.yaw},{construction,outdoors});
   if(!placement.ok)return fail('compact-furniture-'+placement.reason);
   const approach=def.actionId&&furnitureActionApproach(world,def.actionId,item.instanceId);
   if(approach&&!isWalkable(approach.x,approach.z,world))return fail('compact-furniture-approach');
  }
  // Do not admit a visually open preview as a residence without its
  // actual authored gate apertures and a passable native door threshold.
  for(const opening of context.openings)
   if(!construction.openings.some(row=>equal(row,opening)))return fail('compact-portal-opening');
  for(const p of context.portals){
   const threshold={x:p.point.x,z:geometry.shell.north*BUILD_STEP+(context.plan ? .65 : -.2)};
   if(!isWalkable(p.point.x,p.point.z,world)||!isClearLine(p.point,threshold,world))return fail('compact-portal-blocked');
  }
  // Interior gates must connect using the real native A* and swept clearance.
  for(const p of context.portals.slice(1)){
   const from=context.portals[0].point,route=findPath(from,p.point,world);
   if(!route||!route.every((point,i)=>isClearLine(i?route[i-1]:from,point,world)))return fail('compact-portal-unreachable');
  }
  if(context.plan){
   const contacts=prospectiveContacts(world);
   if(!contacts)return fail('compact-essential-furniture');
   // Both gates must reach all four yard areas, an interior anchor and every
   // native essential contact. A validated floor is not enough for admission.
   for(const site of [...prospectiveSites(geometry),...contacts])
    for(const portal of context.portals)
     if(!exactNativeRoute(portal.point,site.point,world))return fail('compact-residence-unreachable:'+site.id);
  }
  const restored=freeze(world);compactWorldGeometry.set(restored,geometry);
  return ok({world:restored});
 }catch{return fail('compact-world-unqualified');}
}
export function createCompactResidentialWorld(geometry){
 const context=compactGeometries.get(geometry);
 if(!context)return fail('compact-world-context');
 const made=initialCompactConstruction(context);
 if(!made.ok)return made;
 const instances=context.plan?context.plan.furniture.map(([prefabId,x,z,yaw])=>({
  instanceId:'compact-'+prefabId+'-1',prefabId,x,z,yaw,location:'home'})):[];
 return restoreCompactResidentialWorld({construction:made.construction,furniture:{schema:1,revision:0,instances},outdoors:newOutdoorsWorld()},geometry);
}
/** Only the qualified compact world/geometry pair can be queried. No route
 * snapping from a foreign lot, and no use of preview access as home authority.
 */
export function compactNativeLotView(geometry,world){
 const context=compactGeometries.get(geometry);
 if(!context||compactWorldGeometry.get(world)!==geometry)return null;
 const {catalog}=context,lotId=geometry.lotId;
 const localRoute=(from,to)=>{
  if(!exact(from,['x','z'])||!exact(to,['x','z'])||
     !insideLot(from.x,from.z,.26,geometry.bounds)||!insideLot(to.x,to.z,.26,geometry.bounds)||
     !isWalkable(from.x,from.z,world)||!isWalkable(to.x,to.z,world))return null;
  const route=exactNativeRoute(from,to,world);
  return route?freeze(route):null;
 };
 return Object.freeze({lotId,bounds:geometry.bounds,step:geometry.step,localRoute,
  ...(context.plan?{sites:freeze([...prospectiveSites(geometry),...prospectiveContacts(world)])}:{}),
  target(ref){return scopedNativeLotTarget(world,lotId,ref);},
  cityRoute(from,to){
   const a=cityToLocal(catalog,lotId,from),b=cityToLocal(catalog,lotId,to);
   if(!a.ok||!b.ok)return null;
   const route=localRoute(a.point,b.point);if(!route)return null;
   const mapped=route.map(p=>localToCity(catalog,lotId,p));
   return mapped.every(p=>p.ok)?freeze(mapped.map(p=>p.point)):null;
  }});
}
