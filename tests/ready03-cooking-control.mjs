// Disposable QA geometry, authored here from five boxes. Never a retail asset.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const CONTROL_SKU='stove.qa.cooking-control';
export const CONTROL_FILE='ready03-cooking-control.glb';
export function controlGeometry(top=.9849){
 const positions=[],normals=[],indices=[];
 const box=(cx,cy,cz,x,y,z)=>{
  const faces=[[[1,0,0],[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],
   [[-1,0,0],[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,-1,-1]],
   [[0,1,0],[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]],
   [[0,-1,0],[-1,-1,1],[-1,-1,-1],[1,-1,-1],[1,-1,1]],
   [[0,0,1],[1,-1,1],[1,1,1],[-1,1,1],[-1,-1,1]],
   [[0,0,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1],[1,-1,-1]]];
  for(const [normal,...points] of faces){
   const base=positions.length;
   points.forEach(p=>{positions.push([cx+p[0]*x/2,cy+p[1]*y/2,cz+p[2]*z/2].map(Math.fround));normals.push(normal);});
   indices.push(base,base+1,base+2,base,base+2,base+3);
  }
 };
 box(0,top-.02,0,1.18,.04,.88);
 for(const x of [-.50,.50])for(const z of [-.34,.34])box(x,(top-.04)/2,z,.06,top-.04,.06);
 const triangles=[];for(let i=0;i<indices.length;i+=3)triangles.push(indices.slice(i,i+3).map(k=>positions[k]));
 return {positions,normals,indices,triangles};
}
export function controlGLB(){
 const {positions,normals,indices}=controlGeometry();
 const pos=Buffer.alloc(positions.length*12),norm=Buffer.alloc(normals.length*12),ix=Buffer.alloc(indices.length*2);
 positions.flat().forEach((v,i)=>pos.writeFloatLE(v,i*4));normals.flat().forEach((v,i)=>norm.writeFloatLE(v,i*4));indices.forEach((v,i)=>ix.writeUInt16LE(v,i*2));
 const bin=Buffer.concat([pos,norm,ix]);
 const bounds={min:[0,1,2].map(k=>Math.min(...positions.map(p=>p[k]))),max:[0,1,2].map(k=>Math.max(...positions.map(p=>p[k])))};
 const doc={asset:{version:'2.0',generator:'LifeSim READY-03 disposable original QA boxes'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'geometry_0',mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material:0,mode:4}]}],
  materials:[{name:'qa-orange',pbrMetallicRoughness:{baseColorFactor:[.68,.22,.06,1],metallicFactor:0,roughnessFactor:.8}}],
  buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:pos.length,target:34962},{buffer:0,byteOffset:pos.length,byteLength:norm.length,target:34962},{buffer:0,byteOffset:pos.length+norm.length,byteLength:ix.length,target:34963}],
  accessors:[{bufferView:0,componentType:5126,count:positions.length,type:'VEC3',...bounds},{bufferView:1,componentType:5126,count:normals.length,type:'VEC3'},{bufferView:2,componentType:5123,count:indices.length,type:'SCALAR'}]};
 let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
 const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bin.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);
 const bh=Buffer.alloc(8);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);
 const bytes=Buffer.concat([header,json,bh,bin]);
 return {bytes,spec:{sku:CONTROL_SKU,prefabId:'stove',authoredSpace:'instance-local',boundsSpace:'scene',mount:'floor',orientation:'upright',rotationY:0,height:bounds.max[1],bounds,
  assetFile:CONTROL_FILE,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},triangles:60,vertices:120};
}
export function actualPotTriangles(){
 const b=readFileSync(new URL('../assets/props/copper-pot-a1-f8886e25.glb',import.meta.url));
 if(createHash('sha256').update(b).digest('hex')!=='f8886e25bce9406dcc2d1144fde9453fca5c324e105f4d2d5533383ca17c1065')throw Error('Cookware pin changed');
 const n=b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,20+n)),bin=28+n;
 const get=k=>{const a=doc.accessors[k],v=doc.bufferViews[a.bufferView],width=a.type==='VEC3'?3:1,size=a.componentType===5126?4:2;
  if(a.sparse||a.normalized||![5126,5123].includes(a.componentType))throw Error('Unexpected pot accessor');
  return Array.from({length:a.count},(_,i)=>Array.from({length:width},(_,j)=>b[a.componentType===5126?'readFloatLE':'readUInt16LE'](bin+(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||width*size)+j*size)));};
 const p=doc.meshes[0].primitives[0],positions=get(p.attributes.POSITION).map(([x,y,z])=>[.256038538104774+z*.6,.985+y*.5,-.10038538609-x*.6]),indices=get(p.indices).flat(),faces=[];
 for(let i=0;i<indices.length;i+=3)faces.push(indices.slice(i,i+3).map(k=>positions[k]));return faces;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const control=controlGLB(),dir=process.argv[2];if(!dir)throw Error('Output directory required');mkdirSync(dir,{recursive:true});
 writeFileSync(dir+'/'+CONTROL_FILE,control.bytes);writeFileSync(dir+'/control.json',JSON.stringify({...control,bytes:undefined},null,2));
 console.log('READY03_CONTROL',JSON.stringify({...control,bytes:control.bytes.length}));
}
