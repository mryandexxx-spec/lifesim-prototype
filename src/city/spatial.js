/** WORLD-03: immutable spatial content and typed physical frames.
 * Geometry is not authority to write a save, move an actor or enter a lot.
 * The native home collision/navigation adapter remains authoritative.
 */
import {catalogSnapshot,getLot,getDistrict,getPortal,resolveLegacyLot,localToCity,cityToLocal} from './catalog.js';
import {normalizePoint,transformPoint,containsPortal} from './lot-grid.js';
import {shortestPath} from './portal-graph.js';

const EPS=1e-5, MIN_SEGMENT=1e-6;
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
  [Object.prototype,null].includes(Object.getPrototypeOf(v));
const exact=(v,ks)=>record(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const ok=v=>Object.freeze({ok:true,...v});
const fail=reason=>Object.freeze({ok:false,reason});
const need=(b,reason)=>{if(!b)throw Error(reason);};
const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<=EPS;
const byId=(a,b)=>a.edgeId<b.edgeId?-1:a.edgeId>b.edgeId?1:0;
const states=new WeakMap();
function portalPoint(catalog,id){
  const p=getPortal(catalog,id);
  if(!p)return null;
  if(p.lotId){const r=localToCity(catalog,p.lotId,p.point);return r.ok?r.point:null;}
  const d=getDistrict(catalog,p.districtId);
  return d&&transformPoint(d.transform,p.point);
}
function availableLot(catalog,access,id){
  const lot=getLot(catalog,id);
  return Boolean(lot?.available&&getDistrict(catalog,lot.districtId)?.available&&
    (access.get(id)==='home'||access.get(id)==='preview'));
}
function openPortal(state,id){
  const p=getPortal(state.catalog,id);
  return Boolean(p&&(p.lotId?availableLot(state.catalog,state.access,p.lotId):
    getDistrict(state.catalog,p.districtId)?.available));
}
export function createSpatialGeometry(catalog,raw){
  try{
    need(catalogSnapshot(catalog).ok,'invalid-catalog');
    need(exact(raw,['schema','revision','lotAccess','corridors'])&&raw.schema===1&&raw.revision===catalog.revision&&
      Array.isArray(raw.lotAccess)&&raw.lotAccess.length===catalog.lots.length&&
      Array.isArray(raw.corridors)&&raw.corridors.length===catalog.edges.length,'spatial-shape');
    const mapped=resolveLegacyLot(catalog,1);
    need(mapped.ok,'missing-home');
    const access=new Map(),areas=new Map(),edges=new Map(catalog.edges.map(e=>[e.id,e])),geometry=new Map(),adjacency=new Map();
    for(const row of raw.lotAccess){
      const lot=getLot(catalog,row?.lotId),hasArea=Object.hasOwn(row||{},'walkArea');
      need(exact(row,hasArea?['lotId','access','walkArea']:['lotId','access'])&&lot&&!access.has(row.lotId)&&
        ['home','preview','closed'].includes(row.access)&&
        (row.access==='home')===(row.lotId===mapped.lot.id),'invalid-lot-access');
      if(hasArea){
        const b=row.walkArea,g=lot.bounds;
        need(row.access==='preview'&&exact(b,['minX','maxX','minZ','maxZ'])&&Object.values(b).every(Number.isFinite)&&
          b.minX>=g.minX&&b.maxX<=g.maxX&&b.minZ>=g.minZ&&b.maxZ<=g.maxZ&&
          b.maxX-b.minX>=1&&b.maxZ-b.minZ>=1,'invalid-walk-area');
        areas.set(row.lotId,Object.freeze({...b}));
      }
      access.set(row.lotId,row.access);
    }
    for(const row of raw.corridors){
      need(record(row)&&edges.has(row.edgeId)&&!geometry.has(row.edgeId),'invalid-corridor-id');
      const edge=edges.get(row.edgeId),from=portalPoint(catalog,edge.from),to=portalPoint(catalog,edge.to);
      need(from&&to,'invalid-portal-point');
      let value;
      if(row.kind==='threshold'){
        const a=getPortal(catalog,edge.from),b=getPortal(catalog,edge.to);
        const lot=a.lotId&&!b.lotId?a:b.lotId&&!a.lotId?b:null;
        const district=lot===a?b:lot===b?a:null;
        need(exact(row,['edgeId','kind'])&&lot&&district&&
          getLot(catalog,lot.lotId).districtId===district.districtId&&near(from,to),'invalid-threshold');
        value={edgeId:row.edgeId,kind:row.kind};
      }else{
        need(exact(row,['edgeId','kind','halfWidth','points'])&&row.kind==='walk'&&
          Number.isFinite(row.halfWidth)&&row.halfWidth>=.4&&row.halfWidth<=4&&
          Array.isArray(row.points)&&row.points.length>=2&&row.points.length<=64,'invalid-corridor');
        const points=row.points.map(p=>normalizePoint(p));
        need(points.every(Boolean)&&near(points[0],from)&&near(points.at(-1),to),'invalid-corridor-endpoints');
        for(let i=1;i<points.length;i++)need(Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z)>MIN_SEGMENT,'degenerate-corridor-segment');
        value={edgeId:row.edgeId,kind:row.kind,halfWidth:row.halfWidth,points:Object.freeze(points)};
      }
      geometry.set(row.edgeId,Object.freeze(value));
      const list=adjacency.get(edge.from)||[];
      list.push(edge);adjacency.set(edge.from,list);
    }
    for(const list of adjacency.values())list.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    const spatial=Object.freeze({schema:1,revision:raw.revision,
      lotAccess:Object.freeze(catalog.lots.map(lot=>Object.freeze({lotId:lot.id,access:access.get(lot.id),...(areas.has(lot.id)?{walkArea:areas.get(lot.id)}:{})}))),
      corridors:Object.freeze([...geometry.values()].sort(byId))});
    states.set(spatial,{catalog,access,areas,geometry,edges,adjacency});
    for(const p of catalog.portals)if(p.lotId&&areas.has(p.lotId))need(positionInSpatialPlace(spatial,{kind:'lot',lotId:p.lotId},p.point),'portal-outside-walk-area');
    return ok({spatial});
  }catch(e){return fail(e.message);}
}
export function canEnterSpatialLot(spatial,lotId){
  const s=states.get(spatial);
  return Boolean(s&&availableLot(s.catalog,s.access,lotId));
}
export function spatialPortalPoint(spatial,portalId){
  const s=states.get(spatial),p=s&&portalPoint(s.catalog,portalId);
  return p?ok({point:Object.freeze({...p})}):fail('unknown-portal');
}
/** Street points are city-space. The segment index disambiguates intersections
 * and is not a second position or accumulated distance. */
export function positionInSpatialPlace(spatial,place,point){
  const s=states.get(spatial),p=normalizePoint(point);
  if(!s||!p)return false;
  if(exact(place,['kind','lotId'])&&place.kind==='lot'){
    const lot=getLot(s.catalog,place.lotId);
    const b=s.areas.get(place.lotId);
    return Boolean(lot&&(b?p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ:containsPortal(lot.grid,p)));
  }
  if(!exact(place,['kind','edgeId','segmentIndex'])||place.kind!=='street')return false;
  const row=s.geometry.get(place.edgeId),i=place.segmentIndex;
  if(row?.kind!=='walk'||!Number.isSafeInteger(i)||i<0||i>=row.points.length-1)return false;
  const a=row.points[i],b=row.points[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
  const along=((p.x-a.x)*dx+(p.z-a.z)*dz)/len;
  const lateral=Math.abs((p.x-a.x)*dz-(p.z-a.z)*dx)/len;
  return along>=-EPS&&along<=len+EPS&&lateral<=row.halfWidth+EPS;
}
export function spatialPositionToCity(spatial,place,point){
  if(!positionInSpatialPlace(spatial,place,point))return fail('invalid-spatial-position');
  if(place.kind==='street')return ok({point:normalizePoint(point)});
  return localToCity(states.get(spatial).catalog,place.lotId,point);
}
/** Same graph and deterministic cost policy; only access eligibility differs.
 * Abstract graph costs are NOT meters or game minutes. */
export function planSpatialRoute(spatial,request){
  const s=states.get(spatial);
  if(!s)return fail('invalid-spatial-geometry');
  if(!exact(request,['from','to','expectedRevision']))return fail('invalid-request');
  if(request.expectedRevision!==spatial.revision)return fail('stale-catalog');
  if(!getPortal(s.catalog,request.from)||!getPortal(s.catalog,request.to))return fail('unknown-portal');
  if(!openPortal(s,request.from)||!openPortal(s,request.to))return fail('closed-portal');
  const r=shortestPath(s.adjacency,request.from,request.to,id=>openPortal(s,id));
  return r?ok({revision:spatial.revision,cost:r.cost,edgeIds:Object.freeze(r.edgeIds),
    portalIds:Object.freeze(r.portalIds)}):fail('unreachable');
}
export function spatialRouteMeters(spatial,edgeIds){
  const s=states.get(spatial);
  if(!s||!Array.isArray(edgeIds))return fail('invalid-route');
  let meters=0,previous=null;
  for(const id of edgeIds){
    const edge=s.edges.get(id),row=s.geometry.get(id);
    if(!edge||!row||previous!==null&&previous!==edge.from)return fail('invalid-route');
    previous=edge.to;
    if(row.kind==='walk')for(let i=1;i<row.points.length;i++)
      meters+=Math.hypot(row.points[i].x-row.points[i-1].x,row.points[i].z-row.points[i-1].z);
  }
  return Number.isFinite(meters)?ok({meters}):fail('invalid-route');
}

/** Read-only, branded topology/geometry access for the native travel step. */
export function spatialHomeLotId(spatial){
  const s=states.get(spatial),mapped=s&&resolveLegacyLot(s.catalog,1);
  return mapped?.ok?mapped.lot.id:null;
}
export function spatialPortal(spatial,id){
  const s=states.get(spatial);
  return s?getPortal(s.catalog,id):null;
}
export function spatialLotPortals(spatial,lotId){
  const s=states.get(spatial);
  return Object.freeze(s?s.catalog.portals.filter(p=>p.lotId===lotId):[]);
}
export function spatialEdge(spatial,id){
  const s=states.get(spatial),edge=s?.edges.get(id);
  return edge?Object.freeze({edge,corridor:s.geometry.get(id)}):null;
}
export function spatialEdgeOpen(spatial,id){
  const s=states.get(spatial),edge=s?.edges.get(id);
  return Boolean(edge?.enabled&&openPortal(s,edge.from)&&openPortal(s,edge.to));
}

/** Trusted read-only geometry, never selected from persisted bytes. */
export function spatialCatalogSnapshot(spatial){
 const s=states.get(spatial);return s?catalogSnapshot(s.catalog):fail('invalid-spatial-geometry');
}
export function spatialLotBounds(spatial,lotId){
 const s=states.get(spatial);return s?(s.areas.get(lotId)??getLot(s.catalog,lotId)?.bounds??null):null;
}

export function spatialCityToLocal(spatial,lotId,point){
 const s=states.get(spatial);return s?cityToLocal(s.catalog,lotId,point):fail('invalid-spatial-geometry');
}
