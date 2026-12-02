/** WORLD-02 B0: static, immutable, data-only catalog. Not a save authority. */
import {AUTHORED_COORD_LIMIT,normalizeTransform,normalizePoint,composeTransforms,createLotGrid,cellAt,cellCenter,containsPortal,transformPoint,inversePoint} from './lot-grid.js';
import {shortestPath,MAX_PORTALS,validEdgeCost} from './portal-graph.js';
const validId=s=>typeof s==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(s);
const own=(o,k)=>Object.hasOwn(o,k);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,ks)=>record(v)&&Object.keys(v).length===ks.length&&ks.every(k=>own(v,k));
const revision=v=>Number.isSafeInteger(v)&&v>=1;
const fail=(reason,detail)=>Object.freeze({ok:false,reason,...(detail===undefined?{}:{detail})});
const success=v=>Object.freeze({ok:true,...v});
const sorted=a=>[...a].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
const freezeArray=a=>Object.freeze(a);
const state=new WeakMap();
function invalid(detail){throw new Error(detail);}
function require(condition,detail){if(!condition)invalid(detail);}
function unique(map,id,value){require(!map.has(id),'duplicate-id:'+id);map.set(id,Object.freeze(value));}
function available(v){return typeof v==='boolean';}
function build(raw){
 require(exact(raw,['schema','cityId','revision','districts','lots','portals','edges','legacyMappings'])&&raw.schema===1&&validId(raw.cityId)&&revision(raw.revision),'catalog-shape');
 for(const k of ['districts','lots','portals','edges','legacyMappings'])require(Array.isArray(raw[k]),'array:'+k);
 require(raw.portals.length<=MAX_PORTALS,'portal-count-limit');
 const districts=new Map(),lots=new Map(),portals=new Map(),edges=new Map(),mappings=new Map(),addresses=new Map(),adjacency=new Map(),transforms=new Map();
 for(const d of raw.districts){
  require(exact(d,['id','nameKey','transform','available'])&&validId(d.id)&&validId(d.nameKey)&&available(d.available),'district-shape');
  const t=normalizeTransform(d.transform);require(t,'district-transform:'+d.id);
  unique(districts,d.id,{id:d.id,nameKey:d.nameKey,transform:t,available:d.available});
 }
 for(const l of raw.lots){
  require(exact(l,['id','districtId','addressKey','kind','transform','bounds','step','available','manifestId'])&&validId(l.id)&&validId(l.districtId)&&validId(l.addressKey)&&validId(l.manifestId)&&['residential','community'].includes(l.kind)&&available(l.available),'lot-shape');
  const d=districts.get(l.districtId);require(d,'unknown-district:'+l.districtId);
  const t=normalizeTransform(l.transform),grid=createLotGrid(l.bounds,l.step);require(t&&grid,'lot-geometry:'+l.id);
  let keys=addresses.get(d.id);if(!keys)addresses.set(d.id,keys=new Set());
  require(!keys.has(l.addressKey),'duplicate-address:'+d.id+':'+l.addressKey);keys.add(l.addressKey);
  const composed=composeTransforms(d.transform,t);require(composed,'lot-transform-overflow:'+l.id);
  for(const x of [grid.bounds.minX,grid.bounds.maxX])for(const z of [grid.bounds.minZ,grid.bounds.maxZ]){
   const mapped=transformPoint(composed,{x,z}),back=mapped&&inversePoint(composed,mapped);
   require(back&&Math.abs(back.x-x)<=1e-8&&Math.abs(back.z-z)<=1e-8,'lot-transform-precision:'+l.id);
  }
  unique(lots,l.id,{id:l.id,districtId:d.id,addressKey:l.addressKey,kind:l.kind,transform:t,bounds:grid.bounds,step:grid.step,grid,available:l.available,manifestId:l.manifestId});
  transforms.set(l.id,composed);
 }
 for(const p of raw.portals){
  const lotAnchor=exact(p,['id','lotId','point']),districtAnchor=exact(p,['id','districtId','point']);
  require((lotAnchor||districtAnchor)&&validId(p.id),'portal-shape');
  const point=normalizePoint(p.point,AUTHORED_COORD_LIMIT);require(point,'portal-point:'+p.id);
  if(lotAnchor){
   const l=lots.get(p.lotId);require(l&&containsPortal(l.grid,point),'portal-lot-or-bounds:'+p.id);
   require(transformPoint(transforms.get(l.id),point),'portal-transform-overflow:'+p.id);
   unique(portals,p.id,{id:p.id,lotId:l.id,point});
  }else{
   const d=districts.get(p.districtId);require(d&&transformPoint(d.transform,point),'portal-district:'+p.id);
   unique(portals,p.id,{id:p.id,districtId:d.id,point});
  }
  adjacency.set(p.id,[]);
 }
 for(const e of raw.edges){
  require(exact(e,['id','from','to','cost','enabled'])&&validId(e.id)&&portals.has(e.from)&&portals.has(e.to)&&typeof e.enabled==='boolean','edge-shape-or-reference');
  require(validEdgeCost(e.cost),'edge-cost-range:'+e.id);
  unique(edges,e.id,{id:e.id,from:e.from,to:e.to,cost:e.cost===0?0:e.cost,enabled:e.enabled});
  adjacency.get(e.from).push(edges.get(e.id));
 }
 for(const m of raw.legacyMappings){
  require(exact(m,['sourceSchema','lotId'])&&revision(m.sourceSchema)&&lots.get(m.lotId)?.kind==='residential'&&!mappings.has(m.sourceSchema),'legacy-mapping');
  mappings.set(m.sourceSchema,Object.freeze({sourceSchema:m.sourceSchema,lotId:m.lotId}));
 }
 for(const a of adjacency.values())a.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const model=Object.freeze({schema:1,cityId:raw.cityId,revision:raw.revision,districts:freezeArray(sorted(districts.values())),lots:freezeArray(sorted(lots.values())),portals:freezeArray(sorted(portals.values())),edges:freezeArray(sorted(edges.values())),legacyMappings:freezeArray([...mappings.values()].sort((a,b)=>a.sourceSchema-b.sourceSchema))});
 state.set(model,{districts,lots,portals,edges,mappings,adjacency,transforms});
 return model;
}
export function createCityCatalog(raw){try{return success({catalog:build(raw)});}catch(e){return fail('invalid-topology',e.message);}}
export function getLot(c,id){return state.get(c)?.lots.get(id)??null;}
export function getDistrict(c,id){return state.get(c)?.districts.get(id)??null;}
export function getPortal(c,id){return state.get(c)?.portals.get(id)??null;}
export function resolveLegacyLot(c,sourceSchema){
 const s=state.get(c);if(!s)return fail('invalid-topology');
 const m=s.mappings.get(sourceSchema);return m?success({lot:s.lots.get(m.lotId)}):fail('unknown-legacy-mapping');
}
function lotOpen(s,l){return l.available&&s.districts.get(l.districtId).available;}
function portalOpen(s,p){return p.lotId?lotOpen(s,s.lots.get(p.lotId)):s.districts.get(p.districtId).available;}
export function localToCity(c,lotId,p){
 const s=state.get(c),t=s?.transforms.get(lotId),point=normalizePoint(p);
 if(!s)return fail('invalid-topology');if(!t)return fail('unknown-lot');if(!point)return fail('invalid-point');
 const result=transformPoint(t,point);return result?success({point:Object.freeze(result)}):fail('invalid-point');
}
export function cityToLocal(c,lotId,p){
 const s=state.get(c),t=s?.transforms.get(lotId),point=normalizePoint(p);
 if(!s)return fail('invalid-topology');if(!t)return fail('unknown-lot');if(!point)return fail('invalid-point');
 const result=inversePoint(t,point);return result?success({point:Object.freeze(result)}):fail('invalid-point');
}
export function lotCellAt(c,lotId,x,z){const l=getLot(c,lotId);return l?cellAt(l.grid,x,z):null;}
export function lotCellCenter(c,lotId,i){const l=getLot(c,lotId);return l?cellCenter(l.grid,i):null;}
export function planPortalRoute(c,request){
 const s=state.get(c);if(!s)return fail('invalid-topology');
 if(!exact(request,['from','to','expectedRevision'])||!validId(request.from)||!validId(request.to)||!revision(request.expectedRevision))return fail('invalid-request');
 const {from,to,expectedRevision}=request;
 if(expectedRevision!==c.revision)return fail('stale-catalog');
 if(!s.portals.has(from)||!s.portals.has(to))return fail('unknown-portal');
 const open=id=>portalOpen(s,s.portals.get(id));
 if(!open(from)||!open(to))return fail('closed-portal');
 const result=shortestPath(s.adjacency,from,to,open);
 return result?success({revision:c.revision,cost:result.cost,edgeIds:freezeArray(result.edgeIds),portalIds:freezeArray(result.portalIds)}):fail('unreachable');
}
/** Scoped reference only. B0 never owns or changes actual furniture. */
export function resolveLotObject(c,objectsByLot,ref){
 if(!state.has(c))return fail('invalid-topology');
 if(!exact(ref,['lotId','instanceId'])||!validId(ref.lotId)||!validId(ref.instanceId))return fail('invalid-object-reference');
 if(!getLot(c,ref.lotId))return fail('unknown-lot');
 if(!(objectsByLot instanceof Map))return fail('invalid-object-index');
 const entries=objectsByLot.get(ref.lotId);
 if(!(entries instanceof Map)||!entries.has(ref.instanceId))return fail('unknown-object');
 return success({value:entries.get(ref.instanceId)});
}
/** Deterministic serializable static projection; excludes derived indexes.
 * Detached root, lot array and lot records; other children are shared frozen values.
 * Editing detached records does not edit the catalog. Not persistence authority.
 */
export function catalogSnapshot(c){
 if(!state.has(c))return fail('invalid-topology');
 return success({value:{schema:c.schema,cityId:c.cityId,revision:c.revision,districts:c.districts,lots:c.lots.map(({grid,...l})=>l),portals:c.portals,edges:c.edges,legacyMappings:c.legacyMappings}});
}
