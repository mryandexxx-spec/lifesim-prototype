// W06 R2: a mesh-editing derivative of the exact published sweater.
// Remove the distal sleeves along two frozen existing edge loops.
// No generated body, new skin solver, new morph fit or runtime code changes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const stage=resolve(process.argv[2]),out=resolve(process.argv[3]);
mkdirSync(out,{recursive:true});
const {parseGlb,dense,configure}=await import(pathToFileURL(resolve(stage,'editor-configure-avatar.mjs')).href);
const {prepareWardrobe}=await import(pathToFileURL(resolve(stage,'wardrobe-compose.mjs')).href);
const clone=x=>JSON.parse(JSON.stringify(x));
const sha=b=>createHash('sha256').update(b).digest('hex');
const receipt=b=>({bytes:b.byteLength,sha256:sha(b)});
const read=p=>readFileSync(resolve(stage,p));
const checked=d=>{const b=read(d.path);assert.deepEqual(receipt(b),{bytes:d.bytes,sha256:d.sha256},d.path);return b};
const manifest=JSON.parse(read('wardrobe-items.json')),family=manifest.families.male;
const id='male_casualsuit02',other='male_elegantsuit01',src=manifest.sources[id];
assert.equal(src.garment.sha256,'886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf');
assert.equal(src.garment.bytes,3236236);
const raw=checked(src.garment),original=parseGlb(raw),mesh=original.j.meshes[0],p=mesh.primitives[0];
assert.equal(mesh.primitives.length,1);assert.equal(mesh.extras.targetNames.length,26);
assert.equal(p.targets.length,26);assert.equal(src.parts.upper.triangles,2408);
const pos=dense(original,p.attributes.POSITION),idx=dense(original,p.indices),vertexCount=pos.length/3;
assert.equal(vertexCount,2314);assert.equal(idx.length,4120*3);
const tri=t=>Array.from(idx.subarray(3*t,3*t+3)),range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
// Exact source-index selections from the inspected original CC0 mesh. Each
// selection is a connected sleeve end, bounded by the authored neck-to-arm
// topology, not a resampling/plane clip of a morph-dependent mesh.
const cuts={
 L:{ring:[1234,1467,1232,1466,1230,1464,1228,1014,1237,1015,1224,1461,1223,1460,1221,1459,1364,1468,1235,1463,1226,1462],
 ranges:[[2096,2103],[2228,2231],[2236,2375],[2384,2631],[2664,2671],[4080,4119]]},
 R:{ring:[2126,1869,2125,1867,2124,2013,2133,1881,2128,1872,2127,1880,2132,1878,2131,1876,2129,1874,1647,1883,1648,1870],
 ranges:[[3240,3247],[3372,3375],[3380,3519],[3528,3775],[3808,3815],[4040,4079]]}
};
const weld=new Map(),vertexKey=i=>Array.from(pos.subarray(3*i,3*i+3)).join(',');
const keys=Array.from({length:vertexCount},(_,i)=>{const k=vertexKey(i);if(!weld.has(k))weld.set(k,weld.size);return weld.get(k)});
assert.equal(weld.size,2136,'exact original welded positions');
const edge=(a,b)=>a<b?a+':'+b:b+':'+a;
const edges=ids=>{const m=new Map();for(const t of ids){const v=tri(t).map(i=>keys[i]);assert.equal(new Set(v).size,3,'degenerate welded triangle');for(let k=0;k<3;k++){const e=edge(v[k],v[(k+1)%3]);m.set(e,(m.get(e)||0)+1)}}return m};
const upper=new Set(src.items.upper.triangleIds),lower=new Set(src.items.lower.triangleIds),originalEdges=edges(upper);
const removed=new Set(),rings={};
for(const [side,cut] of Object.entries(cuts)){
 const ids=cut.ranges.flatMap(([a,b])=>range(a,b)),cutSet=new Set(ids);
 assert.equal(ids.length,448);assert.equal(cutSet.size,448);
 assert.ok(ids.every(t=>upper.has(t)&&!lower.has(t)&&!removed.has(t)),'remove only authored upper triangles');
 for(const t of ids)removed.add(t);
 const ed=edges(cutSet),boundary=[...ed].filter(([e,n])=>n===1&&originalEdges.get(e)===2).map(([e])=>e).sort();
 const ringKeys=cut.ring.map(i=>keys[i]);
 assert.equal(new Set(ringKeys).size,22);
 assert.deepEqual(boundary,ringKeys.map((v,i)=>edge(v,ringKeys[(i+1)%ringKeys.length])).sort(),'actual sleeve cut follows frozen closed edge loop '+side);
 const sign=side==='L'?1:-1;
 assert.ok(ids.every(t=>tri(t).every(i=>sign*pos[3*i]>.20)),'distal sleeve only '+side);
 rings[side]=new Set(ringKeys);
}
assert.equal(removed.size,896);
const retained=src.items.upper.triangleIds.filter(t=>!removed.has(t));
assert.equal(retained.length,1512);
const retainedEdges=edges(retained);
assert.ok([...retainedEdges.values()].every(n=>n<=2),'no nonmanifold retained welded edges');
const newBoundary=[...retainedEdges].filter(([e,n])=>n===1&&originalEdges.get(e)===2).map(([e])=>e).sort();
const expectedBoundary=Object.values(cuts).flatMap(c=>c.ring.map((v,i)=>edge(keys[v],keys[c.ring[(i+1)%c.ring.length]]))).sort();
assert.deepEqual(newBoundary,expectedBoundary,'exact two open sleeve boundaries, no accidental hole');
const used=[...new Set(retained.flatMap(tri))].sort((a,b)=>a-b),usedSet=new Set(used);
assert.ok([...lower].every(t=>tri(t).every(i=>!usedSet.has(i))),'standalone upper, no lower vertices');
const remap=new Map(used.map((v,i)=>[v,i]));
const cuffVertices=Object.fromEntries(Object.entries(rings).map(([s,r])=>[s,used.filter(i=>r.has(keys[i]))]));
assert.ok(Object.values(cuffVertices).every(v=>v.length>=22),'retained cuff vertices');
// Compact immutable source subsets; no new skinning weights or morph values.
const j=clone(original.j);j.accessors=[];j.bufferViews=[];j.images=[];j.textures=[];j.samplers=[];
j.materials=[{name:'LifeSim.W06.cotton_crewneck',doubleSided:true,alphaMode:'OPAQUE',pbrMetallicRoughness:{baseColorFactor:[.08,.32,.27,1],metallicFactor:0,roughnessFactor:.91}}];
const chunks=[];let size=0;
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
function add(a,type,componentType,bounds=false){
 const n=components[type];assert.ok(n&&a.length%n===0);
 const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),pad=(-size)&3;
 if(pad){chunks.push(new Uint8Array(pad));size+=pad}
 const off=size;chunks.push(bytes);size+=bytes.length;
 const v=j.bufferViews.push({buffer:0,byteOffset:off,byteLength:bytes.length})-1;
 const r={bufferView:v,componentType,count:a.length/n,type};
 if(bounds){r.min=Array(n).fill(Infinity);r.max=Array(n).fill(-Infinity);for(let i=0;i<a.length;i++){assert.ok(Number.isFinite(a[i]));r.min[i%n]=Math.min(r.min[i%n],a[i]);r.max[i%n]=Math.max(r.max[i%n],a[i])}}
 return j.accessors.push(r)-1;
}
const receipts=[];
function subset(oldIndex,label){
 const old=original.j.accessors[oldIndex],a=dense(original,oldIndex),n=components[old.type];
 assert.equal(old.count,vertexCount);assert.ok(n&&!old.normalized&&!old.sparse);
 const b=new a.constructor(used.length*n);
 for(let i=0;i<used.length;i++)b.set(a.subarray(used[i]*n,(used[i]+1)*n),i*n);
 const to=add(b,old.type,old.componentType,!!old.min||!!old.max);
 receipts.push({label,oldIndex,to,bytes:b.byteLength,sha256:sha(new Uint8Array(b.buffer))});
 return to;
}
const q=j.meshes[0].primitives[0],newId='w06_crewneck';
j.meshes[0].name=newId;
for(const k of Object.keys(p.attributes))q.attributes[k]=subset(p.attributes[k],k);
for(let i=0;i<p.targets.length;i++)for(const k of Object.keys(p.targets[i]))q.targets[i][k]=subset(p.targets[i][k],mesh.extras.targetNames[i]+':'+k);
const keptIndices=Uint32Array.from(retained.flatMap(t=>tri(t).map(v=>remap.get(v))));
q.indices=add(keptIndices,'SCALAR',5125,true);q.material=0;
const ib=original.j.skins[0].inverseBindMatrices,iba=dense(original,ib);
j.skins[0].inverseBindMatrices=add(iba,'MAT4',original.j.accessors[ib].componentType);
function pack(){
 const length=(size+3)&~3;j.buffers[0].byteLength=length;
 const t=new TextEncoder().encode(JSON.stringify(j)),n=(t.length+3)&~3;
 const b=new Uint8Array(28+n+length),dv=new DataView(b.buffer);
 [0x46546c67,2,b.length,n,0x4e4f534a].forEach((v,i)=>dv.setUint32(i*4,v,true));
 b.fill(32,20,20+n);b.set(t,20);dv.setUint32(20+n,length,true);dv.setUint32(24+n,0x004e4942,true);
 let off=28+n;for(const c of chunks){b.set(c,off);off+=c.length}return b;
}
const variantRaw=pack(),variant=parseGlb(variantRaw),v=variant.j.meshes[0].primitives[0];
assert.deepEqual(variant.j.nodes,original.j.nodes);
assert.deepEqual(variant.j.skins[0].joints,original.j.skins[0].joints);
assert.deepEqual(dense(variant,variant.j.skins[0].inverseBindMatrices),iba);
assert.deepEqual(variant.j.meshes[0].extras,mesh.extras);
assert.deepEqual(dense(variant,v.indices),keptIndices);
for(const r of receipts){const a=dense(variant,r.to);assert.equal(sha(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)),r.sha256,r.label)}
assert.ok(variantRaw.byteLength<raw.byteLength,'compact standalone derivative');
writeFileSync(resolve(out,'template-crewneck.glb'),variantRaw);
// The original source hides skin under the long sleeves. Only RESTORE skin,
// never expand the existing mask. Evaluate the opening across the 27 actual
// authored body/garment nodes; body, rig and original lower masks stay exact.
const body=parseGlb(checked(family.body)),lattice=parseGlb(checked(family.lattice)),rig=JSON.parse(checked(family.rig)),otherG=parseGlb(checked(manifest.sources[other].garment));
const bodyMesh=body.j.meshes[0],latMesh=lattice.j.meshes[0];
const names=body.j.skins[0].joints.map(i=>body.j.nodes[i].name);
assert.deepEqual(names,rig.labels);assert.equal(names.length,104);
const gridNames=['grid_111',...mesh.extras.targetNames];
assert.equal(gridNames.length,27);assert.equal(new Set(gridNames).size,27);
const xyz=(a,i)=>[a[3*i],a[3*i+1],a[3*i+2]];
const minus=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const normalized=a=>{const d=Math.hypot(...a);assert.ok(d>.05);return a.map(v=>v/d)};
const absolute=(a,b)=>Float32Array.from(a,(v,i)=>v+b[i]);
const rest=(g,n)=>{const k=names.indexOf(n);assert.ok(k>=0);return rig.sexes.male[g][k].slice(0,3).map(r=>r[3])};
const bodyInfo=bodyMesh.primitives.map((p,i)=>{
 const P=dense(body,p.attributes.POSITION),I=dense(body,p.indices),J=dense(body,p.attributes.JOINTS_0),W=dense(body,p.attributes.WEIGHTS_0);
 assert.equal(P.length/3*4,J.length);assert.equal(J.length,W.length);assert.equal(I.length,family.bodyTriangleCounts[i]*3);
 const hidden=src.items.upper.hiddenTriangleIds[i];assert.ok(hidden.every(t=>Number.isSafeInteger(t)&&t>=0&&t<I.length/3));
 return {P,I,J,W,hidden,restore:new Set(),lat:latMesh.primitives[i]};
});
function influence(info,i,side,distal=false){
 let w=0;const pat=distal?/^(lowerarm|wrist|finger|metacarpal)/:/^(shoulder|upperarm|lowerarm|wrist|finger|metacarpal)/;
 for(let k=0;k<4;k++){const n=names[info.J[4*i+k]];assert.ok(n);if(n.endsWith('.'+side)&&pat.test(n))w+=info.W[4*i+k]}
 return w;
}
const coverageNodes=[];
for(const g of gridNames){
 const gi=mesh.extras.targetNames.indexOf(g),li=latMesh.extras.targetNames.indexOf(g);
 assert.ok(g==='grid_111'||(gi>=0&&li>=0));
 const G=g==='grid_111'?pos:absolute(pos,dense(original,p.targets[gi].POSITION));
 const bounds={};
 for(const side of ['L','R']){
  const sign=side==='L'?1:-1,origin=rest(g,'upperarm01.'+side),axis=normalized(minus(rest(g,'lowerarm01.'+side),origin));
  const ring=cuffVertices[side].map(i=>xyz(G,i)),project=x=>dot(minus(x,origin),axis);
  const projection=ring.map(project),minimum=Math.min(...projection);
  const minSideX=Math.min(...ring.map(x=>sign*x[0])),wrist=rest(g,'wrist.'+side);
  assert.ok(minimum>.025&&Math.max(...projection)<.35&&minSideX>.10,'plausible sleeve opening '+g+' '+side);
  bounds[side]={sign,origin,axis,minimum,minSideX,wristY:wrist[1],project};
 }
 const hits={L:0,R:0};
 for(const info of bodyInfo){
  const B=g==='grid_111'?info.P:absolute(info.P,dense(lattice,info.lat.targets[li].POSITION));
  const exposed={L:new Set(),R:new Set()};
  for(const side of ['L','R']){
   const b=bounds[side];
   for(let i=0;i<B.length/3;i++){
    const x=xyz(B,i),arm=influence(info,i,side),distal=influence(info,i,side,true);
    // All forearm/hand vertices are exposed. A proximal margin of 8 mm
    // around the most proximal point of the actual cuff avoids a missing
    // skin strip. Spatial fallback catches arm seam vertices with mixed
    // torso/arm weights; it is restricted to arm height and lateral side.
    const lateral=b.sign*x[0]>=b.minSideX-.012&&x[1]>=b.wristY-.025;
    if(distal>.001||((arm>.001||lateral)&&b.project(x)>=b.minimum-.008))exposed[side].add(i);
   }
  }
  for(const t of info.hidden){
   const verts=Array.from(info.I.subarray(3*t,3*t+3));
   for(const side of ['L','R'])if(verts.some(i=>exposed[side].has(i))){info.restore.add(t);hits[side]++}
  }
 }
 coverageNodes.push({grid:g,hits,cuffs:Object.fromEntries(Object.entries(bounds).map(([s,b])=>[s,{minimum:b.minimum,minSideX:b.minSideX}]))});
}
const oldHidden=bodyInfo.map(x=>x.hidden),restored=bodyInfo.map(x=>[...x.restore].sort((a,b)=>a-b)),newHidden=bodyInfo.map(x=>x.hidden.filter(t=>!x.restore.has(t)));
const count=a=>a.reduce((s,x)=>s+x.length,0);
assert.ok(count(restored)>40,'actual skin restoration');
assert.equal(count(newHidden)+count(restored),count(oldHidden));
for(const [i,info] of bodyInfo.entries()){
 assert.ok(restored[i].every(t=>oldHidden[i].includes(t)),'no extra hiding');
 for(const bottom of [id,other])assert.ok(restored[i].every(t=>!manifest.sources[bottom].items.lower.hiddenTriangleIds[i].includes(t)),'lower must not hide restored arm skin');
}

// R3 — one common authored waist correction. R2 sleeve subset/coverage
// reproduced exactly as an input; no new fit or replay of R2 render cases.
assert.equal(sha(variantRaw),'663d5456d4ebcfd4aa3779c7985f6844946d3bdd93df3d2398d31629e95bbede','frozen R2 garment');
const hemSource=[1407,1121,1534,1373,2064,2022,2201,1760,2067,1759,2063,1838,2111,1837,2091,1812,2102,1813,2065,1761,2068,1762,2066,1123,1408,1122,1406,1167,1437,1166,1427,1191,1446,1192,1405,1120];
const hemKeys=new Set(hemSource.map(i=>keys[i]));
assert.equal(hemKeys.size,36);
const adjacency=new Map(),addNeighbor=(a,b)=>{if(!adjacency.has(a))adjacency.set(a,new Set());adjacency.get(a).add(b)};
for(const [e,n] of originalEdges){const [a,b]=e.split(':').map(Number);addNeighbor(a,b);addNeighbor(b,a);if(hemKeys.has(a)&&hemKeys.has(b))assert.equal(n,1,'original open hem edge')}
for(const a of hemKeys)assert.equal([...adjacency.get(a)].filter(b=>hemKeys.has(b)).length,2,'closed original hem');
const depth=new Map([...hemKeys].map(k=>[k,0])),queue=[...hemKeys];
for(let qi=0;qi<queue.length;qi++){const a=queue[qi];for(const b of adjacency.get(a))if(!depth.has(b)){depth.set(b,depth.get(a)+1);queue.push(b)}}
const row=i=>depth.get(keys[i])??-1,upVerts=[...new Set([...upper].flatMap(tri))];
const rows=[0,1,2,3,4].map(r=>upVerts.filter(i=>row(i)===r));
for(let r=0;r<5;r++)assert.equal(new Set(rows[r].map(i=>keys[i])).size,36,'authored waist row '+r);
const trim=[...upper].filter(t=>tri(t).some(i=>row(i)<2)),trimSet=new Set(trim);
assert.equal(trim.length,144,'exact two lower authored rows');
assert.ok(trim.every(t=>!removed.has(t)),'independent sleeve and waist edits');
const longKeep=[...upper].filter(t=>!trimSet.has(t)).sort((a,b)=>a-b),shortKeep=retained.filter(t=>!trimSet.has(t));
assert.equal(longKeep.length,2264);assert.equal(shortKeep.length,1368);
const newHem=edges(longKeep),waistBoundary=[...newHem].filter(([e,n])=>n===1&&originalEdges.get(e)===2).map(([e])=>e);
assert.equal(waistBoundary.length,36);
const hem2=new Set(rows[2].map(i=>keys[i]));
assert.ok(waistBoundary.every(e=>e.split(':').map(Number).every(k=>hem2.has(k))),'new edge loop matches actual row two');
for(const k of hem2)assert.equal(waistBoundary.filter(e=>e.split(':').map(Number).includes(k)).length,2,'closed corrected hem');
const sourceJoints=dense(original,p.attributes.JOINTS_0),sourceWeights=dense(original,p.attributes.WEIGHTS_0),gn=original.j.skins[0].joints.map(i=>original.j.nodes[i].name);
assert.equal(gn.length,104);
const isLeg=n=>/^(upperleg|lowerleg|foot|toe)/.test(n);
const legMass=i=>[0,1,2,3].reduce((s,k)=>s+(isLeg(gn[sourceJoints[4*i+k]])?sourceWeights[4*i+k]:0),0);
const beforeHem=rows[0].map(legMass);
assert.equal(rows[0].length,38);assert.equal(beforeHem.filter(w=>w>.01).length,37);
assert.ok(Math.max(...beforeHem)>.80&&Math.max(...beforeHem)<.81,'observed source thigh influence');
const repairedJoints=new sourceJoints.constructor(sourceJoints),repairedWeights=new sourceWeights.constructor(sourceWeights);
const changedWeights=[];
for(const i of upVerts){
 if(row(i)<2||legMass(i)<1e-8)continue;
 assert.ok(row(i)===2||row(i)===3,'leg weight outside authored waist zone');
 const acc=new Map();
 for(let k=0;k<4;k++){
  const w=sourceWeights[4*i+k];if(w<=0)continue;
  const n=gn[sourceJoints[4*i+k]];let ji=sourceJoints[4*i+k];
  if(isLeg(n)){assert.ok(/^(upperleg01|upperleg02)\.[LR]$/.test(n),'unexpected leg source '+n);ji=gn.indexOf('pelvis.'+n.slice(-1));assert.ok(ji>=0)}
  acc.set(ji,(acc.get(ji)||0)+w);
 }
 const entries=[...acc].sort((a,b)=>b[1]-a[1]||a[0]-b[0]),sum=entries.reduce((s,e)=>s+e[1],0);
 assert.ok(entries.length<=4&&Math.abs(sum-1)<1e-5);
 for(let k=0;k<4;k++){repairedJoints[4*i+k]=entries[k]?.[0]??0;repairedWeights[4*i+k]=(entries[k]?.[1]??0)/sum}
 changedWeights.push(i);
}
assert.equal(changedWeights.length,70,'frozen affected waist vertices');
assert.ok(upVerts.filter(i=>row(i)>=2).every(i=>[0,1,2,3].every(k=>!isLeg(gn[repairedJoints[4*i+k]])||repairedWeights[4*i+k]===0)),'no thigh-driven retained hem');

// Determine actual clearance against the two published lower meshes at the
// horizontal waist sections on EACH authored node, not a guessed body radius.
// A uniform authored radial ease on each ring avoids per-vertex spikes.
// This is an offline mesh edit, never a gameplay collision solver.
const otherP=otherG.j.meshes[0].primitives[0],otherNames=otherG.j.meshes[0].extras.targetNames;
assert.deepEqual(otherNames,mesh.extras.targetNames);
const otherIdx=dense(otherG,otherP.indices),otherPos=dense(otherG,otherP.attributes.POSITION);
const lowerTriangles=[...lower].map(tri),otherTriangles=manifest.sources[other].items.lower.triangleIds.map(t=>Array.from(otherIdx.subarray(3*t,3*t+3)));
function section(P,triangles,y){
 const result=[];
 for(const t of triangles){
  const vs=t.map(i=>xyz(P,i)),ys=vs.map(v=>v[1]);
  if(y<Math.min(...ys)||y>Math.max(...ys))continue;
  const pts=[];
  for(let k=0;k<3;k++){
   const a=vs[k],b=vs[(k+1)%3];
   if(Math.abs(b[1]-a[1])<1e-10)continue;
   const f=(y-a[1])/(b[1]-a[1]);
   if(f>=0&&f<=1){const x=a[0]+f*(b[0]-a[0]),z=a[2]+f*(b[2]-a[2]);if(!pts.some(p=>Math.hypot(p[0]-x,p[1]-z)<1e-8))pts.push([x,z])}
  }
  if(pts.length===2)result.push(pts);
 }
 return result;
}
const cross2=(a,b)=>a[0]*b[1]-a[1]*b[0];
function rayExtent(segments,c,u){
 let best=0;
 for(const [a0,b0] of segments){
  const a=[a0[0]-c[0],a0[1]-c[1]],e=[b0[0]-a0[0],b0[1]-a0[1]],den=cross2(u,e);
  if(Math.abs(den)<1e-10)continue;
  const t=cross2(a,u)/den,r=cross2(a,e)/den;
  if(t>=-1e-7&&t<=1+1e-7&&r>=0)best=Math.max(best,r);
 }
 return best;
}
const srcN=dense(original,p.attributes.NORMAL);
const normalsToEdit=new Set([...rows[2],...rows[3],...rows[4]].map(i=>keys[i]));
const nodes=[],nodeBuffers=new Map(),restoreWaist=bodyInfo.map(()=>new Set());
const finite=a=>a.every(Number.isFinite);
for(const g of gridNames){
 const gi=mesh.extras.targetNames.indexOf(g),li=latMesh.extras.targetNames.indexOf(g);
 const G=g==='grid_111'?pos:absolute(pos,dense(original,p.targets[gi].POSITION));
 const N=g==='grid_111'?srcN:absolute(srcN,dense(original,p.targets[gi].NORMAL));
 const O=g==='grid_111'?otherPos:absolute(otherPos,dense(otherG,otherP.targets[gi].POSITION));
 const center=rows[2].reduce((s,i)=>[s[0]+G[3*i]/rows[2].length,s[1]+G[3*i+2]/rows[2].length],[0,0]);
 const required=[0,0],byBottom={jeans:0,trousers:0},sections={jeans:0,trousers:0};
 for(let k=0;k<2;k++)for(const i of rows[k+2]){
  const v=xyz(G,i),xz=[v[0]-center[0],v[2]-center[1]],r=Math.hypot(...xz);assert.ok(r>.06);
  const u=xz.map(x=>x/r);
  for(const [name,PP,TT] of [['jeans',G,lowerTriangles],['trousers',O,otherTriangles]]){
   const b=rayExtent(section(PP,TT,v[1]),center,u);
   if(b>0){sections[name]++;const need=Math.max(0,b+.006-r);required[k]=Math.max(required[k],need);byBottom[name]=Math.max(byBottom[name],need)}
  }
 }
 assert.ok(sections.jeans>0&&sections.trousers>0,'actual lower waist overlap '+g+' '+JSON.stringify(sections));
 const ease=[Math.max(required[0],required[1]),Math.max(required[1],required[0]*.5)];
 assert.ok(ease.every(x=>Number.isFinite(x)&&x<=.045),'45mm authored ease limit; HOLD '+g+' '+JSON.stringify({ease,required,byBottom}));
 const P=Float32Array.from(G),NN=Float32Array.from(N);
 for(let k=0;k<2;k++)for(const i of rows[k+2]){
  const x=G[3*i]-center[0],z=G[3*i+2]-center[1],r=Math.hypot(x,z);
  P[3*i]=G[3*i]+ease[k]*x/r;P[3*i+2]=G[3*i+2]+ease[k]*z/r;
 }
 // Standard area-weighted normals at the edited waist only, welded across UV
 // seams. Retained position/morph and normals outside the zone are untouched.
 const ns=new Map();
 for(const t of longKeep){
  const vv=tri(t),a=xyz(P,vv[0]),b=minus(xyz(P,vv[1]),a),c=minus(xyz(P,vv[2]),a);
  const n=[b[1]*c[2]-b[2]*c[1],b[2]*c[0]-b[0]*c[2],b[0]*c[1]-b[1]*c[0]];
  for(const i of vv){const k=keys[i];if(!normalsToEdit.has(k))continue;const old=ns.get(k)||[0,0,0];ns.set(k,old.map((x,j)=>x+n[j]))}
 }
 for(const i of upVerts)if(normalsToEdit.has(keys[i])){
  const n=ns.get(keys[i]),len=Math.hypot(...n);assert.ok(len>1e-9);
  const prev=xyz(N,i);assert.ok(dot(prev,n)>0,'normal orientation preserved');
  for(let k=0;k<3;k++)NN[3*i+k]=n[k]/len;
 }
 assert.ok(finite(P)&&finite(NN));
 const hemY=rows[2].map(i=>G[3*i+1]),maxHem=Math.max(...hemY),minHem=Math.min(...hemY),maxX=Math.max(...rows[2].map(i=>Math.abs(P[3*i])));
 // Restore skin that may be exposed by shortening: union over all 27
 // nodes, only previously hidden upper triangles, never expand coverage.
 for(let k=0;k<bodyInfo.length;k++){
  const info=bodyInfo[k],B=g==='grid_111'?info.P:absolute(info.P,dense(lattice,info.lat.targets[li].POSITION));
  for(const t of oldHidden[k]){
   const vv=Array.from(info.I.subarray(3*t,3*t+3));
   if(vv.some(i=>Math.abs(B[3*i])<=maxX+.020&&B[3*i+1]<=maxHem+.005&&influence(info,i,'L')+influence(info,i,'R')<.25))restoreWaist[k].add(t);
  }
 }
 nodeBuffers.set(g,{P,NN});
 nodes.push({grid:g,hem:[minHem,maxHem],center,required,ease,byBottom,sections});
}
assert.equal(nodeBuffers.size,27);
const waistRestored=restoreWaist.map(s=>[...s].sort((a,b)=>a-b));
// The existing conservative waist mask may already expose all shortened skin.
// Zero restorations is valid; never invent hidden triangles merely to obtain a positive count.
const longHidden=oldHidden.map((a,i)=>a.filter(t=>!restoreWaist[i].has(t))),shortHidden=newHidden.map((a,i)=>a.filter(t=>!restoreWaist[i].has(t)));
assert.ok(longHidden.every((a,i)=>a.every(t=>oldHidden[i].includes(t)))&&shortHidden.every((a,i)=>a.every(t=>newHidden[i].includes(t))),'no new body hiding');
const zero=nodeBuffers.get('grid_111');
// Create compact, independent assets from the common corrected source.
// Long retains exact embedded CC0 material/texture bytes, short retains
// exact R2 plain material. No lower geometry or source material mixing.
function makeTop(kind,keep){
 const jj=clone(original.j),isShort=kind==='short',parts=[],refs=[],vtx=[...new Set(keep.flatMap(tri))].sort((a,b)=>a-b),map=new Map(vtx.map((v,i)=>[v,i]));let sz=0;
 const lowerVertices=new Set([...lower].flatMap(tri));
 assert.ok(vtx.every(i=>row(i)>=2&&!lowerVertices.has(i)),'upper only');
 jj.accessors=[];jj.bufferViews=[];
 if(isShort){jj.images=[];jj.textures=[];jj.samplers=[];jj.materials=clone(variant.j.materials)}
 function block(a){const pad=(-sz)&3;if(pad){parts.push(new Uint8Array(pad));sz+=pad}const off=sz;parts.push(a);sz+=a.length;return jj.bufferViews.push({buffer:0,byteOffset:off,byteLength:a.length})-1}
 if(!isShort)for(const im of jj.images){const v=original.j.bufferViews[im.bufferView],a=original.b.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);im.bufferView=block(a)}
 function accessor(a,type,componentType,bounds=false){
  const n=components[type],r={bufferView:block(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)),componentType,count:a.length/n,type};
  if(bounds){r.min=Array(n).fill(Infinity);r.max=Array(n).fill(-Infinity);for(let i=0;i<a.length;i++){assert.ok(Number.isFinite(a[i]));r.min[i%n]=Math.min(r.min[i%n],a[i]);r.max[i%n]=Math.max(r.max[i%n],a[i])}}
  return jj.accessors.push(r)-1;
 }
 function sub(a,old,label){
  const n=components[old.type],b=new a.constructor(vtx.length*n);for(let i=0;i<vtx.length;i++)b.set(a.subarray(vtx[i]*n,(vtx[i]+1)*n),i*n);
  const to=accessor(b,old.type,old.componentType,!!old.min||!!old.max);
  refs.push({label,to,sha256:sha(new Uint8Array(b.buffer))});return to;
 }
 const pp=jj.meshes[0].primitives[0],id3='w06r3_'+kind;
 jj.meshes[0].name=id3;
 for(const [k,i] of Object.entries(p.attributes)){
  const a=k==='POSITION'?zero.P:k==='NORMAL'?zero.NN:k==='JOINTS_0'?repairedJoints:k==='WEIGHTS_0'?repairedWeights:dense(original,i);
  pp.attributes[k]=sub(a,original.j.accessors[i],k);
 }
 for(let k=0;k<p.targets.length;k++){
  const name=mesh.extras.targetNames[k],n=nodeBuffers.get(name);
  for(const [attr,i] of Object.entries(p.targets[k])){
   let a=dense(original,i);
   if(attr==='POSITION'||attr==='NORMAL'){
    const field=attr==='POSITION'?n.P:n.NN,base=attr==='POSITION'?zero.P:zero.NN;
    // Keep exact old deltas outside the authored correction.
    a=Float32Array.from(a);
    for(const vi of upVerts)if(attr==='POSITION'?(row(vi)===2||row(vi)===3):normalsToEdit.has(keys[vi]))for(let q=0;q<3;q++)a[3*vi+q]=field[3*vi+q]-base[3*vi+q];
   }else assert.fail('unknown morph field '+attr);
   pp.targets[k][attr]=sub(a,original.j.accessors[i],name+':'+attr);
  }
 }
 const indices=Uint32Array.from(keep.flatMap(t=>tri(t).map(i=>map.get(i))));
 pp.indices=accessor(indices,'SCALAR',5125,true);pp.material=0;
 jj.skins[0].inverseBindMatrices=accessor(iba,'MAT4',original.j.accessors[ib].componentType);
 const length=(sz+3)&~3;jj.buffers[0].byteLength=length;
 const t=new TextEncoder().encode(JSON.stringify(jj)),n=(t.length+3)&~3,b=new Uint8Array(28+n+length),dv=new DataView(b.buffer);
 [0x46546c67,2,b.length,n,0x4e4f534a].forEach((v,i)=>dv.setUint32(i*4,v,true));b.fill(32,20,20+n);b.set(t,20);dv.setUint32(20+n,length,true);dv.setUint32(24+n,0x004e4942,true);let off=28+n;for(const c of parts){b.set(c,off);off+=c.length}
 const glb=parseGlb(b);assert.deepEqual(glb.j.nodes,original.j.nodes);assert.deepEqual(glb.j.skins[0].joints,original.j.skins[0].joints);assert.deepEqual(dense(glb,glb.j.skins[0].inverseBindMatrices),iba);
 assert.deepEqual(glb.j.meshes[0].extras,mesh.extras);assert.deepEqual(dense(glb,pp.indices),indices);
 for(const r of refs){const a=dense(glb,r.to);assert.equal(sha(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)),r.sha256,r.label)}
 writeFileSync(resolve(out,'corrected-'+kind+'.glb'),b);
 return {id:id3,glb,raw:b,triangles:keep.length,vertices:vtx.length,refs};
}
const fixed={long:makeTop('long',longKeep),short:makeTop('short',shortKeep)};
const testManifest=clone(manifest),models=resolve(stage,'w06-models');mkdirSync(models,{recursive:true});
function reg(id3,g,raw,ids,hidden,label){
 const item={...clone(src.items.upper),source:id3,triangleIds:ids,hiddenTriangleIds:hidden};delete item.fingerprint;item.fingerprint=sha(JSON.stringify(item));
 testManifest.sources[id3]={...clone(src),garment:{path:'diagnostic/'+id3+'.glb',...receipt(raw)},sourceTriangleCount:dense(g,g.j.meshes[0].primitives[0].indices).length/3,parts:{upper:{label,triangles:ids.length}},items:{upper:item}};
 return {id:id3,glb:g,triangles:ids.length};
}
const configs={
 long:{base:reg('w06r3_long_control',original,raw,src.items.upper.triangleIds,oldHidden,'source long'),variant:reg(fixed.long.id,fixed.long.glb,fixed.long.raw,range(0,longKeep.length-1),longHidden,'corrected long')},
 short:{base:reg('w06r3_short_control',variant,variantRaw,range(0,retained.length-1),newHidden,'R2 short'),variant:reg(fixed.short.id,fixed.short.glb,fixed.short.raw,range(0,shortKeep.length-1),shortHidden,'corrected short')}
};
const cases=[];
for(const kind of ['long','short'])for(const [profile,axes] of [['000',[-1,-1,-1]],['111',[0,0,0]],['222',[1,1,1]],['offgrid',[.45,-.35,.2]]]){
 for(const bottom of [id,other])for(const mask of (bottom===id&&profile==='222'?['masked','unmasked']:['masked'])){
  const pair={kind,profile,axes,bottom,mask,models:{},visibleBodyTriangles:{}};
  for(const label of ['base','variant']){
   const top=configs[kind][label],inputs=prepareWardrobe({body,upper:top.glb,lower:bottom===id?original:otherG,manifest:testManifest,selection:{schema:1,upper:top.id,lower:bottom},sex:'male'});
   if(mask==='unmasked')inputs.coverage.indices=bodyMesh.primitives.map(p=>Array.from(dense(body,p.indices)));
   pair.visibleBodyTriangles[label]=inputs.coverage.indices.reduce((s,i)=>s+i.length/3,0);
   const bytes=configure({body,lattice,rig,sex:'male',axes,...inputs}),g=parseGlb(bytes);
   assert.equal(g.j.skins.length,1);assert.equal(g.j.skins[0].joints.length,104);assert.equal(g.j.meshes[1].extras.targetNames.length,26);
   const prims=g.j.meshes[1].primitives;assert.equal(prims.length,2);
   assert.equal(g.j.accessors[prims[0].indices].count,top.triangles*3);assert.equal(g.j.accessors[prims[1].indices].count,manifest.sources[bottom].parts.lower.triangles*3);
   const file=kind+'-'+profile+'-'+(bottom===id?'jeans':'trousers')+'-'+mask+'-'+label;
   writeFileSync(resolve(models,file+'.glb'),bytes);
   const parents=new Map(g.j.nodes.flatMap((n,i)=>(n.children||[]).map(c=>[c,i]))),path=i=>parents.has(i)?[...path(parents.get(i)),g.j.nodes[i].name]:[g.j.nodes[i].name];
   pair.models[label]={file:'w06-models/'+file+'.glb',...receipt(bytes),paths:Object.fromEntries(g.j.skins[0].joints.map(i=>[g.j.nodes[i].name,path(i)]))};
  }
  assert.notEqual(pair.models.base.sha256,pair.models.variant.sha256);
  assert.deepEqual(pair.models.base.paths,pair.models.variant.paths);
  assert.ok(pair.visibleBodyTriangles.variant>=pair.visibleBodyTriangles.base,'no newly hidden body');
  if(mask==='unmasked')assert.equal(pair.visibleBodyTriangles.variant,pair.visibleBodyTriangles.base);
  cases.push(pair);
 }
}
assert.equal(cases.length,18);
const report={schema:3,scope:'R3 diagnostic; art and device OPEN',source:{id,...receipt(raw)},r2:receipt(variantRaw),trim:{removed:trim.length,oldHem:rows[0].length,newHem:rows[2].length,oldLegMax:Math.max(...beforeHem),affectedWeights:changedWeights.length,changedWeights,trimTriangles:trim},nodes,coverage:{waistRestored:count(waistRestored),waistRestoredIds:waistRestored,longHidden:count(longHidden),shortHidden:count(shortHidden),addedHidden:0},fixed:Object.fromEntries(Object.entries(fixed).map(([k,v])=>[k,{...receipt(v.raw),triangles:v.triangles,vertices:v.vertices,refs:v.refs}])),cases};
writeFileSync(resolve(out,'geometry.json'),JSON.stringify(report,null,2));writeFileSync(resolve(stage,'w06-cases.json'),JSON.stringify(cases));
console.log('W06_R3_GEOMETRY',JSON.stringify({states:27,cases:cases.length,trim:trim.length,weightEdits:changedWeights.length,maxEase:Math.max(...nodes.flatMap(n=>n.ease)),restored:count(waistRestored),fixed:report.fixed.long.bytes+' / '+report.fixed.short.bytes,art:'OPEN'}));
