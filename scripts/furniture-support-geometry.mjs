/** Offline exact GLB measurement, using the same pinned native fit as rendering. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {Mat4,Quat,Vec3} from 'playcanvas';
import {meshyFurnitureSpec,meshyFurnitureFit,meshyFurnitureUrl} from '../src/meshy-furniture-policy.js';
const root=new URL('../',import.meta.url);
export function furnitureTriangles(sku){
 const fit=meshyFurnitureFit(sku),spec=meshyFurnitureSpec(sku);if(!fit||!spec)throw Error('Missing spec '+sku);
 const assetPath=meshyFurnitureUrl(sku).replace(/^\.\//,''),b=readFileSync(new URL(assetPath,root)),n=b.readUInt32LE(12);
 if(b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)throw Error('Invalid GLB');
 const j=JSON.parse(b.toString('utf8',20,20+n)),bin=28+n;
 function accessor(id){
  const a=j.accessors[id],v=j.bufferViews[a.bufferView],w={5121:1,5123:2,5125:4,5126:4}[a.componentType],k={SCALAR:1,VEC3:3}[a.type];
  if(!w||!k||a.sparse||a.normalized)throw Error('Unsupported accessor');
  return Array.from({length:a.count},(_,i)=>Array.from({length:k},(_,c)=>{
   const p=bin+(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||w*k)+c*w;
   return a.componentType===5126?b.readFloatLE(p):a.componentType===5125?b.readUInt32LE(p):a.componentType===5123?b.readUInt16LE(p):b.readUInt8(p);
  }));
 }
 const matrix=new Mat4().setTRS(new Vec3(fit.offset.x,fit.offset.y,fit.offset.z),new Quat().setFromEulerAngles(fit.rotationX,fit.rotationY,0),new Vec3(fit.scale.x,fit.scale.y,fit.scale.z)),triangles=[];
 function walk(id,parent,ancestors=new Set()){
  if(ancestors.has(id))throw Error('Node cycle');const visited=new Set(ancestors).add(id),node=j.nodes[id];
  if(node.skin!==undefined)throw Error('Static furniture has a skin');
  const local=node.matrix?new Mat4().set(node.matrix):new Mat4().setTRS(new Vec3(...(node.translation||[0,0,0])),new Quat(...(node.rotation||[0,0,0,1])),new Vec3(...(node.scale||[1,1,1]))),world=new Mat4().mul2(parent,local);
  if(node.mesh!==undefined)for(const p of j.meshes[node.mesh].primitives){
   if((p.mode??4)!==4)throw Error('Unsupported topology');
   const positions=accessor(p.attributes.POSITION).map(v=>world.transformPoint(new Vec3(...v))),indices=p.indices===undefined?positions.map((_,i)=>i):accessor(p.indices).flat();
   for(let i=0;i<indices.length;i+=3)triangles.push(indices.slice(i,i+3).map(k=>positions[k]));
  }
  for(const child of node.children||[])walk(child,world,visited);
 }
 for(const id of j.scenes[j.scene||0].nodes)walk(id,matrix);
 if(!triangles.length||triangles.flat().some(p=>![p.x,p.y,p.z].every(Number.isFinite)))throw Error('Empty/nonfinite geometry');
 return {sku,prefabId:spec.prefabId,assetPath,assetSHA256:createHash('sha256').update(b).digest('hex'),triangles};
}
export function topAt(triangles,x,z){
 let y=-Infinity;for(const [a,b,c] of triangles){
  if(x<Math.min(a.x,b.x,c.x)-1e-7||x>Math.max(a.x,b.x,c.x)+1e-7||z<Math.min(a.z,b.z,c.z)-1e-7||z>Math.max(a.z,b.z,c.z)+1e-7)continue;
  const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z,d=ux*vz-uz*vx;if(Math.abs(d)<1e-10)continue;
  const u=((x-a.x)*vz-(z-a.z)*vx)/d,v=(ux*(z-a.z)-uz*(x-a.x))/d;
  if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)y=Math.max(y,a.y+u*(b.y-a.y)+v*(c.y-a.y));
 }return y;
}
function clip(poly,y,above){
 const out=[];for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],ina=above?a.y>=y:a.y<=y,inb=above?b.y>=y:b.y<=y;
  if(ina)out.push(a);if(ina!==inb){const t=(y-a.y)/(b.y-a.y);out.push({x:a.x+(b.x-a.x)*t,y,z:a.z+(b.z-a.z)*t});}
 }return out;
}
export function clippedBand(triangles,lo,hi){
 const points=[];for(const tri of triangles){let p=clip(tri,lo,true);if(p.length)p=clip(p,hi,false);points.push(...p);}
 if(!points.length)return null;
 return {min:['x','y','z'].map(k=>Math.min(...points.map(p=>p[k]))),max:['x','y','z'].map(k=>Math.max(...points.map(p=>p[k])))};
}
export function measurePlaceable(sku){
 const {triangles,...meta}=furnitureTriangles(sku),ys=triangles.flat().map(p=>p.y),bottomY=Math.min(...ys),height=Math.max(...ys)-bottomY;
 const contact=clippedBand(triangles,bottomY,bottomY+.01),sections=[];
 for(let i=0;i<8;i++){
  const range=[bottomY+height*i/8,bottomY+height*(i+1)/8],b=clippedBand(triangles,...range);if(!b)continue;
  sections.push({...b,range,min:b.min.map(v=>v-1e-6),max:b.max.map(v=>v+1e-6)});
 }
 return {...meta,bottomY,contact:{min:contact.min.map((v,k)=>k===1?v:v-1e-6),max:contact.max.map((v,k)=>k===1?v:v+1e-6)},sections};
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(JSON.stringify(measurePlaceable(process.argv[2]),null,2));
