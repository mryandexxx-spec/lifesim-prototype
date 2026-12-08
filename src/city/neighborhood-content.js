/** WORLD-03 original authored neighborhood. The legacy home itself is not
 * redesigned or readdressed. The same geometry drives paths, save, map and
 * the supplied PlayCanvas scene. No external models or new economic owners. */
import {createLegacyLocalOwnerTopology} from './live-owner-read.js';
import {catalogSnapshot,createCityCatalog,localToCity} from './catalog.js';
import {createSpatialGeometry,spatialCatalogSnapshot,spatialHomeLotId} from './spatial.js';
const xy=(x,z)=>({x,z}),tr=(x,z,yaw=0)=>({x,z,yaw});
const rect=(minX,maxX,minZ,maxZ)=>({minX,maxX,minZ,maxZ});
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
export const NEIGHBORHOOD_ART=freeze([
 {id:'birch-court',name:'Берёзовый двор',detail:'Открытый двор · дом закрыт',style:'courtyard',x:-23,z:32,wall:'#e4c8a9',roof:'#8e6552',trim:'#f5e5d0',walkArea:rect(-6.5,6.5,-5.5,-2)},
 {id:'sage-cottage',name:'Зелёный дом',detail:'Пустой демонстрационный интерьер',style:'interior',x:0,z:32,wall:'#bfd3bb',roof:'#506d65',trim:'#f3ebd8',walkArea:rect(-5,5,-5.5,4.5)},
 {id:'sun-court',name:'Солнечный двор',detail:'Открытый двор · дом закрыт',style:'courtyard',x:23,z:32,wall:'#ead6a1',roof:'#af7858',trim:'#fff1d2',walkArea:rect(-6.5,6.5,-5.5,-2)}
]);
// WORLD-04: prospective residential content, deliberately separate from
// WORLD03 public preview, which remains the trusted City2 migration geometry.
// These are original technical qualification layouts, not occupied homes,
// new gifts, selected residents, or a revision of the published catalog.
// Preserve swept clearance at both door thresholds and both bed approaches;
// do not reduce actor radius or enlarge the trusted parcel to fit furniture.
const RESIDENCE_PLANS=freeze([
 {lotId:'birch-court',id:'world04.birch-residence.v1',manifestId:'world03.courtyard',
  shell:{west:-12,east:12,north:-3,south:9},
  furniture:[
   ['bed',-3,2.5,0],['shower',-4.3,-.25,0],['toilet',-.9,-.6,180],
   ['fridge',4.5,-.35,0],['sofa',2.7,3.1,0]]},
 {lotId:'sage-cottage',id:'world04.sage-residence.v1',manifestId:'world03.interior',
  shell:{west:-10,east:10,north:-7,south:9},
  furniture:[
   ['bed',-2.5,2.5,0],['shower',-3.8,-2.1,0],['toilet',-.65,-2.75,180],
   ['fridge',3.5,-1.8,0],['sofa',2.5,2.7,0]]},
 {lotId:'sun-court',id:'world04.sun-residence.v1',manifestId:'world03.courtyard',
  shell:{west:-11,east:11,north:-4,south:8},
  furniture:[
   ['bed',-2.8,2.3,0],['shower',-3.9,-.9,0],['toilet',0,-1.2,180],
   ['fridge',4,-.7,0],['sofa',2.7,2.7,0]]}
]);
let cached=null;
export function createNeighborhoodTopology(){
 if(cached)return cached;
 const old=createLegacyLocalOwnerTopology();if(!old.ok)return old;
 const raw=JSON.parse(JSON.stringify(catalogSnapshot(old.catalog).value)),home=raw.lots[0],district=home.districtId;
 raw.revision=2;
 const corridors=[],access=[{lotId:home.id,access:'home'}];
 const node=(id,x,z)=>{raw.portals.push({id,districtId:district,point:xy(x,z)});return {id,point:xy(x,z)};};
 const gate=(id,lot,x,z,tx=0,tz=0)=>{raw.portals.push({id,lotId:lot,point:xy(x,z)});return {id,point:xy(x+tx,z+tz)};};
 const link=(a,b,width=1.05,points=[a.point,b.point])=>{
  const id='walk-'+a.id+'-'+b.id;
  raw.edges.push({id,from:a.id,to:b.id,cost:Math.max(1,Math.ceil(points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.z-points[i].z),0))),enabled:true});
  corridors.push({edgeId:id,kind:'walk',halfWidth:width,points});
 };
 const homeOut=gate('home-out',home.id,-4.5,10.5),homeIn=gate('home-in',home.id,1,10.5);
 const top=[node('nw',-36,15.5),node('home-join',-4.5,15.5),node('home-leave',1,15.5),node('ne',36,15.5)];
 const bottom=[node('se',36,21.5)];
 const side=[];
 for(const a of [...NEIGHBORHOOD_ART].reverse()){
  raw.lots.push({id:a.id,districtId:district,addressKey:'address.'+a.id,kind:'residential',transform:tr(a.x,a.z),bounds:rect(-8,8,-6,6),step:.5,available:true,manifestId:'world03.'+a.style});
  access.push({lotId:a.id,access:'preview',walkArea:a.walkArea});
  const entry=gate(a.id+'-in',a.id,2.4,-4.9,a.x,a.z),exit=gate(a.id+'-out',a.id,-2.4,-4.9,a.x,a.z);
  const approach=node(a.id+'-approach',a.x+2.4,21.5),join=node(a.id+'-join',a.x-2.4,21.5);
  bottom.push(approach,join);side.push([approach,entry],[exit,join]);
 }
 bottom.push(node('sw',-36,21.5));
 const loop=[...top,...bottom];
 for(let i=0;i<loop.length;i++)link(loop[i],loop[(i+1)%loop.length],1.3);
 link(homeOut,top[1],1.05);link(top[2],homeIn,1.05);
 for(const [a,b] of side)link(a,b,1.05);
 const made=createCityCatalog(raw);if(!made.ok)return made;
 const geometry=createSpatialGeometry(made.catalog,{schema:1,revision:raw.revision,lotAccess:access,corridors});
 if(!geometry.ok)return geometry;
 cached=Object.freeze({ok:true,catalog:made.catalog,mapping:old.mapping,legacyCatalog:old.catalog,spatial:geometry.spatial,
  art:NEIGHBORHOOD_ART});
 return cached;
}
/** Only the installed trusted topology can select these authored plans.
 * Saved bytes, caller-supplied art and manifest-looking copies have no
 * authority. Version changes are a separate future migration contract.
 */
export function neighborhoodResidencePlan(topology,lotId){
 const trusted=createNeighborhoodTopology();
 if(!trusted.ok||topology?.catalog!==trusted.catalog||topology?.spatial!==trusted.spatial)return null;
 const plan=RESIDENCE_PLANS.find(row=>row.lotId===lotId);
 return plan??null;
}
/** Detached catalog-derived map/scene projection. No hardcoded home or
 * neighbor IDs in the generic projection; authored labels are optional. */
export function neighborhoodProjection(topology){
 const s=topology?.spatial,snap=spatialCatalogSnapshot(s);if(!snap.ok)return null;
 const catalog=topology.catalog,homeId=spatialHomeLotId(s),access=new Map(s.lotAccess.map(row=>[row.lotId,row]));
 const lots=snap.value.lots.map(lot=>{
  const row=access.get(lot.id),art=topology.art?.find(x=>x.id===lot.id);
  const points=[xy(lot.bounds.minX,lot.bounds.minZ),xy(lot.bounds.maxX,lot.bounds.minZ),xy(lot.bounds.maxX,lot.bounds.maxZ),xy(lot.bounds.minX,lot.bounds.maxZ)].map(p=>localToCity(catalog,lot.id,p).point);
  const center=localToCity(catalog,lot.id,xy((lot.bounds.minX+lot.bounds.maxX)/2,(lot.bounds.minZ+lot.bounds.maxZ)/2)).point;
  const walk=row.walkArea??lot.bounds,walkPoints=[xy(walk.minX,walk.minZ),xy(walk.maxX,walk.minZ),xy(walk.maxX,walk.maxZ),xy(walk.minX,walk.maxZ)].map(p=>localToCity(catalog,lot.id,p).point);
  return {id:lot.id,home:lot.id===homeId,name:lot.id===homeId?'Наш дом':art?.name??lot.addressKey,
   detail:lot.id===homeId?'Вернуться на свой участок':art?.detail??(row.access==='closed'?'Закрыто':'Доступный участок'),
   access:row.access,style:lot.id===homeId?'home':art?.style??'courtyard',art:art??null,points,walkPoints,center,origin:localToCity(catalog,lot.id,xy(0,0)).point,bounds:lot.bounds,walkArea:walk,
   yaw:lot.transform.yaw+(catalog.districts.find(d=>d.id===lot.districtId)?.transform.yaw??0)};
 });
 const corridors=s.corridors.filter(c=>c.kind==='walk').map(c=>({...c,points:c.points.map(p=>({...p}))}));
 const all=[...lots.flatMap(l=>l.points),...corridors.flatMap(c=>c.points)];
 const margin=6,bounds={minX:Math.min(...all.map(p=>p.x))-margin,maxX:Math.max(...all.map(p=>p.x))+margin,minZ:Math.min(...all.map(p=>p.z))-margin,maxZ:Math.max(...all.map(p=>p.z))+margin};
 return freeze({homeId,lots,corridors,bounds});
}
