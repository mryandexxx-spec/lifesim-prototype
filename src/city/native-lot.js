/** Native residential lot adapter. World data stays in its native owner;
 * no duplicate save, remote simulation, or alternate construction solver.
 * First neighborhood uses the already supported native residential footprint.
 */
import {BUILD_LOT,BUILD_STEP} from '../construction.js';
import {currentResidenceId} from '../resident-registry.js';
import {findPath} from '../navigation.js';
import {OUTDOOR_CATALOG} from '../outdoor-catalog.js';
import {getLot,getDistrict,resolveLegacyLot,localToCity,cityToLocal} from './catalog.js';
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
