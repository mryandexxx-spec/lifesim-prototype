// Isolated template-authoring pilot. Never modifies the staged inputs or game catalog.
// One proportional modeling edit on the existing authored upper; no new fit solver.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const stage=resolve(process.argv[2]),out=resolve(process.argv[3]);
mkdirSync(out,{recursive:true});
const {parseGlb,dense,configure}=await import(pathToFileURL(resolve(stage,'editor-configure-avatar.mjs')).href);
const {prepareWardrobe}=await import(pathToFileURL(resolve(stage,'wardrobe-compose.mjs')).href);
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>readFileSync(resolve(stage,p));
const receipt=b=>({bytes:b.byteLength,sha256:sha(b)});
const checked=d=>{const b=read(d.path);assert.deepEqual(receipt(b),{bytes:d.bytes,sha256:d.sha256},d.path);return b};
const clone=x=>JSON.parse(JSON.stringify(x));
const manifest=JSON.parse(read('wardrobe-items.json')),family=manifest.families.male;
const id='male_casualsuit02',other='male_elegantsuit01',src=manifest.sources[id];
assert.equal(src.garment.sha256,'886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf');
assert.equal(src.parts.upper.triangles,2408);
const originalRaw=checked(src.garment),original=parseGlb(originalRaw);
const mesh=original.j.meshes[0],p=mesh.primitives[0],idx=dense(original,p.indices);
assert.equal(mesh.primitives.length,1);assert.equal(mesh.extras.targetNames.length,26);
assert.equal(p.targets.length,26);assert.ok(!('TANGENT' in p.attributes)&&p.targets.every(t=>!('TANGENT' in t)),'unsupported tangent representation: stop, do not discard');
const vertices=part=>new Set(src.items[part].triangleIds.flatMap(t=>[idx[3*t],idx[3*t+1],idx[3*t+2]]));
const upper=vertices('upper'),lower=vertices('lower');
assert.ok([...upper].every(i=>!lower.has(i)),'independent upper/lower vertex ownership');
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
  const a=.045,fy=Math.sin(Math.PI*t)**2,fx=Math.cos(Math.PI*x/(2*radius))**2;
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
writeFileSync(resolve(out,'template-variant-source.glb'),variantRaw);
const body=parseGlb(checked(family.body)),lattice=parseGlb(checked(family.lattice)),rig=JSON.parse(checked(family.rig)),otherG=parseGlb(checked(manifest.sources[other].garment));
const fullCoverage=JSON.parse(checked(src.coverage)),models=resolve(stage,'w06-models');mkdirSync(models,{recursive:true});
const cases=[];
for(const [profile,axes] of [['000',[-1,-1,-1]],['111',[0,0,0]],['222',[1,1,1]],['offgrid',[.45,-.35,.2]]]){
 for(const bottom of [id,other])for(const mask of (bottom===id&&profile==='222'?['masked','unmasked']:['masked'])){
  const pair={profile,axes,bottom,mask,models:{}};
  for(const [label,top] of [['base',original],['variant',variant]]){
   const inputs=bottom===id?{garment:top,coverage:clone(fullCoverage)}:prepareWardrobe({body,upper:top,lower:otherG,manifest,selection:{schema:1,upper:id,lower:bottom},sex:'male'});
   if(mask==='unmasked')inputs.coverage.indices=body.j.meshes[0].primitives.map(p=>Array.from(dense(body,p.indices)));
   const bytes=configure({body,lattice,rig,sex:'male',axes,...inputs}),g=parseGlb(bytes);
   assert.equal(g.j.skins.length,1);assert.equal(g.j.skins[0].joints.length,104);assert.equal(g.j.meshes[1].extras.targetNames.length,26);
   const name=profile+'-'+(bottom===id?'jeans':'trousers')+'-'+mask+'-'+label;
   writeFileSync(resolve(models,name+'.glb'),bytes);
   const parents=new Map(g.j.nodes.flatMap((n,i)=>(n.children||[]).map(c=>[c,i]))),path=i=>parents.has(i)?[...path(parents.get(i)),g.j.nodes[i].name]:[g.j.nodes[i].name];
   pair.models[label]={file:'w06-models/'+name+'.glb',...receipt(bytes),paths:Object.fromEntries(g.j.skins[0].joints.map(i=>[g.j.nodes[i].name,path(i)]))};
  }
  assert.notEqual(pair.models.base.sha256,pair.models.variant.sha256,'nontrivial configured variant');
  assert.deepEqual(pair.models.base.paths,pair.models.variant.paths,'same animation graph');
  cases.push(pair);
 }
}
const report={schema:1,scope:'diagnostic only; art and device OPEN',source:{id,...receipt(originalRaw)},variant:receipt(variantRaw),upperTriangles:src.parts.upper.triangles,lowerTriangles:src.parts.lower.triangles,upperVertices:upper.size,lowerVertices:lower.size,unchanged:['indices','skin','weights','UV','materials','lower geometry','original mask policy','body','rig','morph identities'],base:base.stats,morphs:states.map(s=>({name:s.name,...s.stats})),cases};
writeFileSync(resolve(out,'geometry.json'),JSON.stringify(report,null,2));
writeFileSync(resolve(stage,'w06-cases.json'),JSON.stringify(cases));
console.log('W06_TEMPLATE_GEOMETRY',JSON.stringify({states:27,cases:cases.length,variant:report.variant,base:base.stats,art:'OPEN'}));
