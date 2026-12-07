// W07: reuse the W06 R1 bounded proportional authoring operation on the
// corrected standalone masters. No body, weights, boundaries or mask edits.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const stage=resolve(process.argv[2]),out=resolve(process.argv[3]),id=process.argv[4];
mkdirSync(out,{recursive:true});
const {parseGlb,dense}=await import(pathToFileURL(resolve(stage,'editor-configure-avatar.mjs')).href);
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>readFileSync(resolve(stage,p));
const receipt=b=>({bytes:b.byteLength,sha256:sha(b)});
const clone=x=>JSON.parse(JSON.stringify(x));
const pins={male_sweater01:{bytes:2544272,sha256:'b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a',triangles:2264},male_crewneck01:{bytes:614812,sha256:'514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c',triangles:1368}};
const pin=pins[id];assert.ok(pin,'known corrected W06 master');
const manifest=JSON.parse(read('wardrobe-items.json')),src=manifest.sources[id],originalRaw=read(src.garment.path);
assert.deepEqual(receipt(originalRaw),{bytes:pin.bytes,sha256:pin.sha256});
const original=parseGlb(originalRaw),mesh=original.j.meshes[0],p=mesh.primitives[0],idx=dense(original,p.indices);
assert.equal(mesh.primitives.length,1);assert.equal(idx.length,3*pin.triangles);
assert.equal(mesh.extras.targetNames.length,26);assert.equal(p.targets.length,26);
assert.ok(!('TANGENT' in p.attributes)&&p.targets.every(t=>!('TANGENT' in t)),'unsupported tangents');
const upper=new Set(idx),lower=new Set();
const pos=dense(original,p.attributes.POSITION),norm=dense(original,p.attributes.NORMAL);
assert.ok(pos instanceof Float32Array&&norm instanceof Float32Array&&pos.length===norm.length);
const joints=dense(original,p.attributes.JOINTS_0),weights=dense(original,p.attributes.WEIGHTS_0);
const names=original.j.skins[0].joints.map(i=>original.j.nodes[i].name);
assert.equal(names.length,104);assert.equal(joints.length,pos.length/3*4);assert.equal(weights.length,joints.length);
const trunk=i=>[0,1,2,3].reduce((s,k)=>s+(/^(root|pelvis|spine)/i.test(names[joints[4*i+k]])?weights[4*i+k]:0),0);
const torso=[...upper].filter(i=>trunk(i)>=.75);
assert.ok(torso.length>=30,'explicit torso selection from inherited weights');
// Horizontal proportional-scale operation in a central torso band. Smooth zero
// displacement at both edges. Same authored operation at every shape node;
// normals use the ordinary inverse-transpose of its local scale transform.
function edited(position,normal){
 const ys=torso.map(i=>position[3*i+1]),lo0=Math.min(...ys),hi0=Math.max(...ys);
 const lo=lo0+.22*(hi0-lo0),hi=lo0+.62*(hi0-lo0);
 assert.ok(hi-lo>.035,'insufficient torso band');
 const inBand=[...upper].filter(i=>position[3*i+1]>lo&&position[3*i+1]<hi);
 const central=torso.filter(i=>position[3*i+1]>lo&&position[3*i+1]<hi);
 assert.ok(central.length>=30,'insufficient torso vertices');
 const center=k=>(Math.min(...central.map(i=>position[3*i+k]))+Math.max(...central.map(i=>position[3*i+k])))/2;
 const cx=center(0),cz=center(2),P=Float32Array.from(position),N=Float32Array.from(normal);
 // Central proportional-edit falloff also in X: keep lateral seams and sleeves
 // outside the operation. Derive the radius only from the actual torso selection.
 const radius=.92*Math.max(...central.map(i=>Math.abs(position[3*i]-cx)));
 assert.ok(radius>.04,'insufficient central torso width');
 const moved=new Set();let max=0,nonTrunkMax=0;
 for(const i of inBand){
  const k=3*i,x=position[k]-cx,y=position[k+1],z=position[k+2]-cz,t=(y-lo)/(hi-lo);
  if(Math.abs(x)>=radius)continue;
  const a=.075,fy=Math.sin(Math.PI*t)**2,fx=Math.cos(Math.PI*x/(2*radius))**2;
  const s=1+a*fx*fy,dsY=a*fx*Math.PI*Math.sin(2*Math.PI*t)/(hi-lo),dsX=-a*fy*Math.PI*Math.sin(Math.PI*x/radius)/(2*radius);
  const X=x*s+cx,Z=z*s+cz,d=Math.hypot(X-position[k],Z-position[k+2]);
  if(d<1e-8)continue;
  const nz=normal[k+2]/s,det=s+x*dsX;
  assert.ok(det>.9,'nonfolding proportional scale');
  const nx=(normal[k]-z*dsX*nz)/det,ny=normal[k+1]-dsY*(x*nx+z*nz),length=Math.hypot(nx,ny,nz);
  assert.ok(length>0&&Number.isFinite(length),'finite edited normal');
  P[k]=X;P[k+2]=Z;N[k]=nx/length;N[k+1]=ny/length;N[k+2]=nz/length;
  moved.add(i);max=Math.max(max,d);if(trunk(i)<.75)nonTrunkMax=Math.max(nonTrunkMax,d);
 }
 assert.ok(moved.size>=30&&max>=.001&&max<=.02,'bounded real shape edit');
 assert.ok(nonTrunkMax<=.001,'edit touches non-torso geometry: HOLD '+JSON.stringify({nonTrunkMax,lo,hi,radius,moved:moved.size}));
 return {P,N,moved,stats:{changedVertices:moved.size,maxDisplacementM:max,nonTrunkMaxM:nonTrunkMax,band:[lo,hi],radius}};
}
const base=edited(pos,norm),states=[];
const absolute=(a,b)=>Float32Array.from(a,(v,i)=>v+b[i]);
for(let k=0;k<p.targets.length;k++){
 const t=p.targets[k];assert.ok(t.POSITION!==undefined&&t.NORMAL!==undefined,'full morph position and normal fields');
 const dP=dense(original,t.POSITION),dN=dense(original,t.NORMAL);
 states.push({name:mesh.extras.targetNames[k],dP,dN,...edited(absolute(pos,dP),absolute(norm,dN))});
}
const j=clone(original.j),chunks=[Uint8Array.from(original.b)];let size=chunks[0].length;
function add(a,type,componentType=5126){
 const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),pad=(-size)&3;
 if(pad){chunks.push(new Uint8Array(pad));size+=pad}
 const off=size;chunks.push(bytes);size+=bytes.length;
 const n=type==='SCALAR'?1:3,v=j.bufferViews.push({buffer:0,byteOffset:off,byteLength:bytes.length})-1;
 const r={bufferView:v,componentType,count:a.length/n,type,min:Array(n).fill(Infinity),max:Array(n).fill(-Infinity)};
 for(let k=0;k<a.length;k++){assert.ok(Number.isFinite(a[k]),'finite accessor');r.min[k%n]=Math.min(r.min[k%n],a[k]);r.max[k%n]=Math.max(r.max[k%n],a[k])}
 return j.accessors.push(r)-1;
}
const q=j.meshes[0].primitives[0];
q.attributes.POSITION=add(base.P,'VEC3');q.attributes.NORMAL=add(base.N,'VEC3');
for(let k=0;k<states.length;k++){
 const s=states[k],dp=Float32Array.from(s.dP),dn=Float32Array.from(s.dN);
 for(const i of new Set([...s.moved,...base.moved]))for(let c=0;c<3;c++){
  const z=3*i+c;dp[z]=s.P[z]-base.P[z];dn[z]=s.N[z]-base.N[z];
 }
 for(const i of lower)for(let c=0;c<3;c++){const z=3*i+c;assert.equal(dp[z],s.dP[z]);assert.equal(dn[z],s.dN[z])}
 q.targets[k].POSITION=add(dp,'VEC3');q.targets[k].NORMAL=add(dn,'VEC3');
}
for(const i of lower)for(let c=0;c<3;c++){const z=3*i+c;assert.equal(base.P[z],pos[z]);assert.equal(base.N[z],norm[z])}
function pack(){
 const length=(size+3)&~3;j.buffers[0].byteLength=length;
 const raw=new TextEncoder().encode(JSON.stringify(j)),n=(raw.length+3)&~3;
 const b=new Uint8Array(28+n+length),dv=new DataView(b.buffer);
 [0x46546c67,2,b.length,n,0x4e4f534a].forEach((v,i)=>dv.setUint32(i*4,v,true));
 b.fill(32,20,20+n);b.set(raw,20);dv.setUint32(20+n,length,true);dv.setUint32(24+n,0x004e4942,true);
 let off=28+n;for(const c of chunks){b.set(c,off);off+=c.length}return b;
}
const variantRaw=pack(),variant=parseGlb(variantRaw),v=variant.j.meshes[0].primitives[0];
assert.deepEqual(variant.j.skins,original.j.skins);assert.deepEqual(variant.j.nodes,original.j.nodes);
assert.deepEqual(variant.j.materials,original.j.materials);assert.deepEqual(variant.j.meshes[0].extras,mesh.extras);
assert.deepEqual(dense(variant,v.indices),idx);
for(const [k,a] of Object.entries(p.attributes))if(!['POSITION','NORMAL'].includes(k))assert.equal(v.attributes[k],a,k);
assert.equal(Buffer.compare(Buffer.from(variant.b.subarray(0,original.b.length)),Buffer.from(original.b)),0,'original immutable BIN prefix');

assert.equal(upper.size,original.j.accessors[p.attributes.POSITION].count,'all authored vertices retained');
assert.deepEqual(variant.j.skins,original.j.skins);
assert.deepEqual(variant.j.nodes,original.j.nodes);
assert.deepEqual(variant.j.meshes[0].extras,original.j.meshes[0].extras);
assert.deepEqual(Array.from(dense(variant,v.attributes.JOINTS_0)),Array.from(joints));
assert.deepEqual(Array.from(dense(variant,v.attributes.WEIGHTS_0)),Array.from(weights));
const report={schema:1,source:{id,...receipt(originalRaw)},variant:receipt(variantRaw),scaleAmplitude:.075,base:base.stats,morphs:states.map(s=>({name:s.name,...s.stats})),unchanged:['indices','skin','weights','UV','rest frame','morph identities','material','mask']};
writeFileSync(resolve(out,id+'.glb'),variantRaw);
writeFileSync(resolve(out,id+'.json'),JSON.stringify(report,null,2)+'\n');
console.log('W07_FIT',JSON.stringify({id,base:report.base,states:1+report.morphs.length,variant:report.variant}));
