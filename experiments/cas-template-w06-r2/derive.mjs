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
// Same modular compositor for both A/B, including jeans from the same
// original outfit. The aliased baseline is diagnostic, not a catalog change.
const control='w06_control_upper',testManifest=clone(manifest);
const descriptor=(name,ids,hidden)=>{const item={...clone(src.items.upper),source:name,triangleIds:ids,hiddenTriangleIds:hidden};delete item.fingerprint;item.fingerprint=sha(JSON.stringify(item));return item};
testManifest.sources[control]={...clone(src),parts:{upper:clone(src.parts.upper)},items:{upper:descriptor(control,src.items.upper.triangleIds,oldHidden)}};
testManifest.sources[newId]={...clone(src),garment:{path:'diagnostic/template-crewneck.glb',...receipt(variantRaw)},sourceTriangleCount:retained.length,parts:{upper:{label:'Футболка',triangles:retained.length}},items:{upper:descriptor(newId,range(0,retained.length-1),newHidden)}};
const models=resolve(stage,'w06-models');mkdirSync(models,{recursive:true});
const cases=[];
for(const [profile,axes] of [['000',[-1,-1,-1]],['111',[0,0,0]],['222',[1,1,1]],['offgrid',[.45,-.35,.2]]]){
 for(const bottom of [id,other])for(const mask of (bottom===id&&profile==='222'?['masked','unmasked']:['masked'])){
  const pair={profile,axes,bottom,mask,models:{},visibleBodyTriangles:{}};
  for(const [label,top,name] of [['base',original,control],['variant',variant,newId]]){
   const lower=bottom===id?original:otherG;
   const inputs=prepareWardrobe({body,upper:top,lower,manifest:testManifest,selection:{schema:1,upper:name,lower:bottom},sex:'male'});
   if(mask==='unmasked')inputs.coverage.indices=bodyMesh.primitives.map(p=>Array.from(dense(body,p.indices)));
   pair.visibleBodyTriangles[label]=inputs.coverage.indices.reduce((s,i)=>s+i.length/3,0);
   const bytes=configure({body,lattice,rig,sex:'male',axes,...inputs}),g=parseGlb(bytes);
   assert.equal(g.j.skins.length,1);assert.equal(g.j.skins[0].joints.length,104);assert.equal(g.j.meshes[1].extras.targetNames.length,26);
   const prims=g.j.meshes[1].primitives;assert.equal(prims.length,2);
   assert.equal(g.j.accessors[prims[0].indices].count,(label==='base'?2408:1512)*3);
   assert.equal(g.j.accessors[prims[1].indices].count,manifest.sources[bottom].parts.lower.triangles*3);
   const file=profile+'-'+(bottom===id?'jeans':'trousers')+'-'+mask+'-'+label;
   writeFileSync(resolve(models,file+'.glb'),bytes);
   const parents=new Map(g.j.nodes.flatMap((n,i)=>(n.children||[]).map(c=>[c,i]))),path=i=>parents.has(i)?[...path(parents.get(i)),g.j.nodes[i].name]:[g.j.nodes[i].name];
   pair.models[label]={file:'w06-models/'+file+'.glb',...receipt(bytes),paths:Object.fromEntries(g.j.skins[0].joints.map(i=>[g.j.nodes[i].name,path(i)]))};
  }
  assert.notEqual(pair.models.base.sha256,pair.models.variant.sha256);
  assert.deepEqual(pair.models.base.paths,pair.models.variant.paths);
  assert.equal(pair.visibleBodyTriangles.variant-pair.visibleBodyTriangles.base,mask==='masked'?count(restored):0,'exact restored triangles in composition');
  cases.push(pair);
 }
}
assert.equal(cases.length,9);
const report={schema:2,scope:'R2 diagnostic; art and device OPEN',source:{id,...receipt(raw)},variant:receipt(variantRaw),sourceUpperTriangles:2408,retainedUpperTriangles:1512,removedTriangles:896,removedBySide:{L:448,R:448},sourceVertexCount:vertexCount,retainedVertices:used.length,cuffVertices:Object.fromEntries(Object.entries(cuffVertices).map(([s,v])=>[s,v.length])),accessorReceipts:receipts,cuts,material:j.materials[0],coverage:{oldHidden:count(oldHidden),restored:count(restored),newHidden:count(newHidden),restoredIds:restored,nodes:coverageNodes,addedHidden:0},cases};
writeFileSync(resolve(out,'geometry.json'),JSON.stringify(report,null,2));
writeFileSync(resolve(stage,'w06-cases.json'),JSON.stringify(cases));
console.log('W06_R2_GEOMETRY',JSON.stringify({states:27,cases:cases.length,variant:report.variant,retained:used.length,removed:896,restored:count(restored),oldHidden:count(oldHidden),art:'OPEN'}));
