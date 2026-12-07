/** Original, bounded procedural street and houses in the existing PlayCanvas
 * app. All resources here are owned; never unload native home or CAS assets.
 * Geometry is a projection of the trusted catalog, not a movement authority. */
import {neighborhoodProjection} from './neighborhood-content.js';
export function neighborhoodSceneKey(place,homeId){
 if(place?.kind==='street')return 'street';
 if(place?.kind==='lot'&&typeof place.lotId==='string')return place.lotId===homeId?'home':'lot:'+place.lotId;
 return null;
}
export function createNeighborhoodScene({pc,app,topology}){
 const data=neighborhoodProjection(topology);if(!data)throw Error('Invalid neighborhood');
 const material=new Map(),houseShells=new Map();let district=null,active=null,staged=null,generation=0,disposed=false;
 const keys=new WeakMap(),lots=new Map(data.lots.map(l=>[l.id,l])),ownedRoots=new Set();
 let cleanupErrors=0;
 function mat(color){if(!material.has(color)){
  const m=new pc.StandardMaterial();
  try{m.diffuse=new pc.Color().fromString(color);m.roughness=.84;m.update();material.set(color,m);}
  catch(error){try{m.destroy();}catch{cleanupErrors++;}throw error;}
 }return material.get(color);}
 function releaseRoot(e){
  if(!ownedRoots.has(e))return;
  e.destroy();ownedRoots.delete(e);
 }
 function root(name){
  const e=new pc.Entity(name);ownedRoots.add(e);
  try{e.enabled=false;app.root.addChild(e);return e;}
  catch(error){try{releaseRoot(e);}catch{cleanupErrors++;}throw error;}
 }
 function mesh(parent,name,x,y,z,sx,sy,sz,color,type='box',yaw=0){
  const e=new pc.Entity(name);
  // Attach before allocating GPU/component state. A failed component or
  // transform remains under the staged owner's recursive cleanup.
  parent.addChild(e);e.addComponent('render',{type,material:mat(color),castShadows:true});
  e.setLocalPosition(x,y,z);e.setLocalScale(sx,sy,sz);if(yaw)e.setLocalEulerAngles(0,yaw,0);return e;
 }
 function strip(parent,name,a,b,width,color,y=.012,thickness=.06){
  const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);if(l<1e-6)return;
  mesh(parent,name,(a.x+b.x)/2,y,(a.z+b.z)/2,width,thickness,l+.03,color,'box',Math.atan2(dx,dz)*180/Math.PI);
 }
 function local(parent,lot,name){
  const e=new pc.Entity(name);parent.addChild(e);e.setLocalPosition(lot.origin.x,0,lot.origin.z);e.setLocalEulerAngles(0,-lot.yaw*180/Math.PI,0);return e;
 }
 function tree(parent,x,z,variant){
  mesh(parent,'Tree trunk',x,.95,z,.26,1.9,.26,'#92755c','cylinder');
  mesh(parent,'Tree crown',x,2.4,z,1.65,2.7,1.65,variant?'#729479':'#93ab77','sphere');
 }
 function facade(parent,l){
  const art=l.art??{},wall=art.wall??'#dfd6bf',roof=art.roof??'#727f70',trim=art.trim??'#eee8d8';
  const base=local(parent,l,'Plot '+l.id),b=l.bounds,w=b.maxX-b.minX,d=b.maxZ-b.minZ;
  mesh(base,'Grass plot',(b.minX+b.maxX)/2,-.045,(b.minZ+b.maxZ)/2,w,.10,d,'#9dad80');
  const wa=l.walkArea,cx=(wa.minX+wa.maxX)/2,cz=(wa.minZ+wa.maxZ)/2;
  mesh(base,'Accessible paving',cx,.035,cz,wa.maxX-wa.minX,.055,wa.maxZ-wa.minZ,l.style==='interior'?'#dcd5c1':'#d9d2bc');
  const shell=new pc.Entity('Closed exterior '+l.id);base.addChild(shell);houseShells.set(l.id,shell);
  const interior=l.style==='interior',front=interior?wa.minZ:-1.55,back=interior?wa.maxZ:5.1,half=interior?5:6.25,depth=back-front,z=(front+back)/2;
  mesh(shell,'House body',0,1.66,z,half*2,3.32,depth,wall);
  mesh(shell,'Plinth',0,.18,z,half*2+.16,.32,depth+.12,trim);
  mesh(shell,'Roof eaves',0,3.37,z,half*2+.75,.26,depth+.70,trim);
  // Two original pitched roof halves and central ridge. No third-party model.
  for(const sign of [-1,1]){
   const slab=mesh(shell,'Roof slope',sign*(half*.51),3.80,z,half*1.18,.23,depth+.88,roof);
   slab.setLocalEulerAngles(0,0,-sign*13);
  }
  mesh(shell,'Roof ridge',0,4.39,z,.36,.25,depth+.9,roof);
  const doorXs=interior?[-2.4,2.4]:[0];
  for(const x of doorXs){mesh(shell,'Door trim',x,1.15,front-.035,1.62,2.25,.12,trim);
   mesh(shell,interior?'Preview entrance':'Closed door',x,1.08,front-.12,1.30,2.04,.10,roof);
   mesh(shell,'Door handle',x+.40,1.05,front-.20,.15,.10,.08,'#b68b53');}
  for(const x of interior?[-.1]:[-3.4,3.4]){
   mesh(shell,'Window frame',x,1.85,front-.04,2.05,1.22,.13,trim);
   mesh(shell,'Window',x,1.85,front-.12,1.76,.94,.06,'#8caeac');
   mesh(shell,'Mullion',x,1.85,front-.17,.09,.94,.04,trim);
   mesh(shell,'Sill',x,1.29,front-.16,2.15,.12,.32,trim);
  }
  // Vegetation stays outside the walk area and all gates.
  if(w>12){tree(base,-7,4.5,0);tree(base,7,3.8,1);}
  return base;
 }
 function buildDistrict(){
  if(district)return district;
  let next=root('WORLD03 district exteriors');
  try{
   const b=data.bounds;
   mesh(next,'Terrain',(b.minX+b.maxX)/2,-.12,(b.minZ+b.maxZ)/2,b.maxX-b.minX,.15,b.maxZ-b.minZ,'#a9b78c');
   // The centerline and width are exactly the traversable authored corridors.
   // Road edges and sidewalks are only presentation, never a competing path.
   for(const c of data.corridors)for(let i=1;i<c.points.length;i++){
    const a=c.points[i-1],z=c.points[i];
    strip(next,'Path shoulder '+c.edgeId,a,z,c.halfWidth*2+.60,'#aab2a6',-.007,.05);
    strip(next,'Paving '+c.edgeId,a,z,c.halfWidth*2,'#d7d4c8',.027,.055);
   }
   for(const l of data.lots)if(!l.home)facade(next,l);
   // Continue visual roads past catalog bounds without inventing walkable
   // destinations. The map shows only actual route geometry.
   district=next;return district;
  }catch(e){try{releaseRoot(next);}catch{cleanupErrors++;}houseShells.clear();throw e;}
 }
 function buildInterior(l){
  const e=root('WORLD03 empty interior '+l.id);
  try{
   const n=local(e,l,'Interior local frame'),b=l.walkArea,w=b.maxX-b.minX,d=b.maxZ-b.minZ,cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2,wall=l.art?.wall??'#cbd8c3',trim=l.art?.trim??'#f3ede1';
   mesh(n,'Oak floor',cx,.018,cz,w,.035,d,'#d3b694');
   // Thin inlays are coplanar decorative floor treatment, not colliders.
   for(let i=1;i<Math.floor(w);i++)mesh(n,'Floor seam',b.minX+i,.039,cz,.018,.004,d,'#bd9c7d');
   mesh(n,'Back wall',cx,1.32,b.maxZ+.10,w+.40,2.64,.20,wall);
   mesh(n,'Left cutaway',b.minX-.10,.50,cz,.20,1.0,d,wall);
   mesh(n,'Right cutaway',b.maxX+.10,.50,cz,.20,1.0,d,wall);
   mesh(n,'Back skirting',cx,.11,b.maxZ-.035,w,.17,.10,trim);
   for(const x of [b.minX,b.maxX])mesh(n,'Side skirting',x,.11,cz,.10,.17,d,trim);
   mesh(n,'Back window frame',cx,1.62,b.maxZ-.035,2.6,1.45,.12,trim);
   mesh(n,'Back window',cx,1.62,b.maxZ-.105,2.32,1.16,.06,'#a7c7c2');
   mesh(n,'Window vertical bar',cx,1.62,b.maxZ-.16,.10,1.16,.05,trim);
   mesh(n,'Window sill',cx,.91,b.maxZ-.18,2.75,.12,.32,trim);
   return e;
  }catch(error){try{releaseRoot(e);}catch{cleanupErrors++;}throw error;}
 }
 function clearStage(){const row=staged;staged=null;if(row){keys.delete(row.token);if(row.interior&&row.interior!==active?.interior)releaseRoot(row.interior);}}
 function prepare(place){
  if(disposed)return {ok:false,reason:'scene-disposed'};
  const key=neighborhoodSceneKey(place,data.homeId);if(!key||place.kind==='lot'&&!lots.has(place.lotId))return {ok:false,reason:'unknown-place'};
  const lot=place.kind==='lot'?lots.get(place.lotId):null;
  if(lot?.access==='closed')return {ok:false,reason:'closed-lot'};
  const id=++generation;
  try{
   clearStage();
   if(key!=='home')buildDistrict();
   const interior=lot?.style==='interior'?(active?.key===key?active.interior:buildInterior(lot)):null;
   const token=Object.freeze({});staged={key,id,token,interior};keys.set(token,staged);
   return {ok:true,token,key};
  }catch{try{clearStage();}catch{cleanupErrors++;}if(cleanupErrors)dispose();return {ok:false,reason:'scene-preparation-failed'};}
 }
 function activate(token,committedPlace){
  const row=keys.get(token),key=neighborhoodSceneKey(committedPlace,data.homeId);
  if(disposed||row!==staged||!row||row.id!==generation||row.key!==key)return false;
  try{
   const previous=active?.interior;
   for(const shell of houseShells.values())shell.enabled=true;
   if(district)district.enabled=key!=='home';
   if(row.interior){
    houseShells.get(committedPlace.lotId).enabled=false;row.interior.enabled=true;
   }
   if(previous&&previous!==row.interior)releaseRoot(previous);
   active=row;staged=null;keys.delete(token);return true;
  }catch{
   // A caller may already have confirmed the durable frame transition.
   // Do not present a partially activated scene as either valid frame.
   // Dispose only this owner's resources; the browser must reload its
   // canonical saved location, never roll back the committed actor.
   dispose();return false;
  }
 }
 function cancel(token){
  if(!staged||staged.token!==token)return false;
  generation++;try{clearStage();return true;}catch{cleanupErrors++;dispose();return false;}
 }
 function dispose(){
  if(disposed)return;disposed=true;generation++;
  if(staged)keys.delete(staged.token);if(active)keys.delete(active.token);
  staged=null;active=null;district=null;houseShells.clear();
  for(const e of [...ownedRoots])try{releaseRoot(e);}catch{cleanupErrors++;}
  for(const m of material.values())try{m.destroy();}catch{cleanupErrors++;}
  material.clear();
 }
 return {prepare,activate,cancel,projection:data,status:()=>({key:active?.key??null,staged:staged?.key??null,exterior:!!district?.enabled,interiors:Number(!!active?.interior)+Number(!!staged?.interior&&staged.interior!==active?.interior),materials:material.size,disposed,ownedRoots:ownedRoots.size,cleanupErrors}),dispose};
}
