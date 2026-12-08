// W10 P2a: frozen P1 topology, existing W06 subset and conservative skin restoration.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {selectCuffRows} from './cuff-row.mjs';
// Compare the visible byte ranges, not the JavaScript view prototypes.
function assertExactBytes(actual,expected,label){
 assert.ok(actual instanceof Uint8Array&&expected instanceof Uint8Array,label+' byte views');
 assert.equal(actual.byteLength,expected.byteLength,label+' byte length');
 assert.ok(Buffer.from(actual.buffer,actual.byteOffset,actual.byteLength).equals(Buffer.from(expected.buffer,expected.byteOffset,expected.byteLength)),label+' byte content');
}
// Positive and negative controls run before restoring or modifying any model.
const byteControl=new Uint8Array([99,137,80,78,71,98]).subarray(1,5);
const bufferControl=Buffer.from([55,137,80,78,71,54]).subarray(1,5);
assertExactBytes(byteControl,bufferControl,'mixed byte view control');
assertExactBytes(bufferControl,byteControl,'reverse mixed byte view control');
assert.throws(()=>assertExactBytes(byteControl,Buffer.from([137,80,79,71]),'changed byte'),/changed byte byte content/);
assert.throws(()=>assertExactBytes(byteControl,bufferControl.subarray(0,3),'truncated bytes'),/truncated bytes byte length/);
console.log('W10_EXACT_BYTE_COMPARISON_CONTROLS_PASS');
const stage=resolve(process.argv[2]),out=resolve(process.argv[3]),p1=resolve(process.argv[4]),r1=resolve(process.argv[5]);
mkdirSync(out,{recursive:true});
const {parseGlb,dense,configure}=await import(pathToFileURL(resolve(stage,'editor-configure-avatar.mjs')).href);
const {prepareWardrobe}=await import(pathToFileURL(resolve(stage,'wardrobe-compose.mjs')).href);
const clone=x=>JSON.parse(JSON.stringify(x));
const sha=b=>createHash('sha256').update(b).digest('hex');
const receipt=b=>({bytes:b.byteLength,sha256:sha(b)});
const read=p=>readFileSync(resolve(stage,p));
const checked=d=>{const b=read(d.path);assert.deepEqual(receipt(b),{bytes:d.bytes,sha256:d.sha256},d.path);return b};
const manifest=JSON.parse(read('wardrobe-items.json')),family=manifest.families.male;
const long='male_sweater01',short='male_crewneck01',old='w10_mid_sleeve',mid='w10_mid_sleeve_r2';
const src=manifest.sources[long],shortSrc=manifest.sources[short];
assert.equal(src.garment.sha256,'b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a');
assert.equal(shortSrc.garment.sha256,'514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c');
const raw=checked(src.garment),shortRaw=checked(shortSrc.garment),original=parseGlb(raw),shortG=parseGlb(shortRaw);
const cut=JSON.parse(readFileSync(resolve(p1,'cut-plan.json'))),draftRaw=readFileSync(resolve(p1,'diagnostic-mid-sleeve-NOT-RUNTIME.glb')),draft=parseGlb(draftRaw);
assert.deepEqual(receipt(draftRaw),{bytes:2567280,sha256:'4e915bacb9cd5bd6db46b2f6521598081b872a613dd56b792545da253b8f3a53'});
assert.equal(cut.sourceSHA256,sha(raw));assert.equal(cut.shortControlSHA256,sha(shortRaw));
const mesh=original.j.meshes[0],p=mesh.primitives[0],pos=dense(original,p.attributes.POSITION),idx=dense(original,p.indices),vertexCount=pos.length/3;
const priorRetained=cut.retainedTriangleIds,tri=t=>Array.from(idx.subarray(3*t,3*t+3));
assert.equal(idx.length,2264*3);assert.equal(priorRetained.length,1904);assert.ok(priorRetained.every((v,i)=>Number.isInteger(v)&&v>=0&&v<2264&&(i===0||v>priorRetained[i-1])));
const removed=new Set([...cut.cuts['-1'].removedTriangleIds,...cut.cuts['1'].removedTriangleIds]);
assert.equal(removed.size,360);assert.deepEqual(priorRetained,Array.from({length:2264},(_,i)=>i).filter(i=>!removed.has(i)));
assert.deepEqual(Array.from(dense(draft,draft.j.meshes[0].primitives[0].indices)),priorRetained.flatMap(tri));
assert.deepEqual(draft.b.subarray(0,original.b.length),original.b);
assert.deepEqual(draft.j.accessors.slice(0,-1),original.j.accessors);
const prior=JSON.parse(readFileSync(resolve(r1,'geometry.json'))),oldRaw=readFileSync(resolve(r1,'mid-sleeve.glb')),oldMaskRaw=readFileSync(resolve(r1,'mid-sleeve-coverage.json'));
assert.deepEqual(receipt(oldRaw),{bytes:2415572,sha256:'7cb81504ec45e726062237e161487714c122284e9ec4640bcaaf303c5b55ca3d'});
assert.deepEqual(receipt(oldMaskRaw),{bytes:375248,sha256:'597ba0524afbb88447fefa525f3841d4d56ba21dee7e97d348ad5d6a0c0d59b3'});
assert.equal(prior.variant.sha256,sha(oldRaw));assert.deepEqual(prior.mask,receipt(oldMaskRaw));assert.deepEqual(prior.p1,receipt(draftRaw));
const oldG=parseGlb(oldRaw),oldMask=JSON.parse(oldMaskRaw);assert.equal(oldMask.asset,old);
const chosen=selectCuffRows(pos,idx),{retained,cuffVertices}=chosen;
const used=[...new Set(retained.flatMap(tri))].sort((a,b)=>a-b),remap=new Map(used.map((v,i)=>[v,i]));
// UV seam duplicates are welded for P1 only. A representative may be unused
// after cutting, but must have an exactly coincident retained neutral vertex.
for(const vs of Object.values(cuffVertices))for(const i of vs){
 assert.ok(Number.isInteger(i)&&i>=0&&i<vertexCount);
 assert.ok(used.some(v=>[0,1,2].every(k=>pos[v*3+k]===pos[i*3+k])),'retained cuff witness');
}
// Compact every retained attribute/morph accessor as in qualified W06;
// retain texture image bytes, original material, node frames and inverse binds.
const j=clone(original.j);j.accessors=[];j.bufferViews=[];let size=0;const chunks=[],refs=[];
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
function block(a){const pad=(-size)&3;if(pad){chunks.push(new Uint8Array(pad));size+=pad}const off=size;chunks.push(a);size+=a.byteLength;return j.bufferViews.push({buffer:0,byteOffset:off,byteLength:a.byteLength})-1}
for(const im of j.images??[]){const v=original.j.bufferViews[im.bufferView],a=original.b.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);im.bufferView=block(a)}
function add(a,type,componentType,bounds=false){
 const n=components[type];assert.ok(n&&a.length%n===0);
 const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),r={bufferView:block(b),componentType,count:a.length/n,type};
 if(bounds){r.min=Array(n).fill(Infinity);r.max=Array(n).fill(-Infinity);for(let i=0;i<a.length;i++){assert.ok(Number.isFinite(a[i]));r.min[i%n]=Math.min(r.min[i%n],a[i]);r.max[i%n]=Math.max(r.max[i%n],a[i])}}
 return j.accessors.push(r)-1;
}
function subset(i,label){
 const old=original.j.accessors[i],a=dense(original,i),n=components[old.type];assert.equal(old.count,vertexCount);assert.ok(n&&!old.normalized&&!old.sparse);
 const b=new a.constructor(used.length*n);for(let k=0;k<used.length;k++)b.set(a.subarray(used[k]*n,(used[k]+1)*n),k*n);
 const to=add(b,old.type,old.componentType,!!old.min||!!old.max);
 refs.push({label,to,sha256:sha(new Uint8Array(b.buffer,b.byteOffset,b.byteLength))});return to;
}
const q=j.meshes[0].primitives[0];j.meshes[0].name=mid;
for(const [k,i] of Object.entries(p.attributes))q.attributes[k]=subset(i,k);
for(let t=0;t<p.targets.length;t++)for(const [k,i] of Object.entries(p.targets[t]))q.targets[t][k]=subset(i,mesh.extras.targetNames[t]+':'+k);
const keptIndices=Uint32Array.from(retained.flatMap(t=>tri(t).map(v=>remap.get(v))));
q.indices=add(keptIndices,'SCALAR',5125,true);
const ib=original.j.skins[0].inverseBindMatrices,iba=dense(original,ib);j.skins[0].inverseBindMatrices=add(iba,'MAT4',original.j.accessors[ib].componentType);
const length=(size+3)&~3;j.buffers[0].byteLength=length;
const t=new TextEncoder().encode(JSON.stringify(j)),n=(t.length+3)&~3,b=new Uint8Array(28+n+length),dv=new DataView(b.buffer);
[0x46546c67,2,b.length,n,0x4e4f534a].forEach((v,i)=>dv.setUint32(i*4,v,true));b.fill(32,20,20+n);b.set(t,20);dv.setUint32(20+n,length,true);dv.setUint32(24+n,0x004e4942,true);let off=28+n;for(const c of chunks){b.set(c,off);off+=c.length}
const variant=parseGlb(b);assert.deepEqual(variant.j.nodes,original.j.nodes);assert.deepEqual(variant.j.skins[0].joints,original.j.skins[0].joints);assert.deepEqual(dense(variant,variant.j.skins[0].inverseBindMatrices),iba);
assert.deepEqual(variant.j.meshes[0].extras,mesh.extras);assert.deepEqual(dense(variant,q.indices),keptIndices);
assert.deepEqual(variant.j.materials,original.j.materials);
assert.equal((variant.j.images??[]).length,(original.j.images??[]).length,'exact image count');
for(const [i,im] of (variant.j.images??[]).entries()){const v=variant.j.bufferViews[im.bufferView],o=original.j.bufferViews[original.j.images[i].bufferView];assertExactBytes(variant.b.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength),original.b.subarray(o.byteOffset||0,(o.byteOffset||0)+o.byteLength),'texture '+i)}
for(const r of refs){const a=dense(variant,r.to);assert.equal(sha(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)),r.sha256,r.label)}
assert.ok(b.byteLength<raw.byteLength&&b.byteLength<4500000,'compact derivative budget');
writeFileSync(resolve(out,'mid-sleeve.glb'),b);
// Skin: bounded between already released long and short upper masks.
// Evaluate actual 27 nodes, forearm anatomical axis, conservative 8mm margin.
// Unlike W06 upper-arm cut, do NOT expose all lower-arm weights unconditionally.
const body=parseGlb(checked(family.body)),lattice=parseGlb(checked(family.lattice)),rig=JSON.parse(checked(family.rig)),bodyMesh=body.j.meshes[0],latMesh=lattice.j.meshes[0];
const names=body.j.skins[0].joints.map(i=>body.j.nodes[i].name);
assert.deepEqual(names,rig.labels);assert.equal(names.length,104);
const gridNames=['grid_111',...mesh.extras.targetNames];assert.equal(new Set(gridNames).size,27);
const xyz=(a,i)=>[a[3*i],a[3*i+1],a[3*i+2]],minus=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),absolute=(a,b)=>Float32Array.from(a,(v,i)=>v+b[i]);
const rest=(g,n)=>{const k=names.indexOf(n);assert.ok(k>=0);return rig.sexes.male[g][k].slice(0,3).map(r=>r[3])};
const bodyInfo=bodyMesh.primitives.map((p,i)=>{
 const P=dense(body,p.attributes.POSITION),I=dense(body,p.indices),J=dense(body,p.attributes.JOINTS_0),W=dense(body,p.attributes.WEIGHTS_0);
 assert.equal(P.length/3*4,J.length);assert.equal(J.length,W.length);assert.equal(I.length,family.bodyTriangleCounts[i]*3);
 const hidden=src.items.upper.hiddenTriangleIds[i],shortHidden=new Set(shortSrc.items.upper.hiddenTriangleIds[i]),longHidden=new Set(hidden);
 assert.ok([...shortHidden].every(t=>longHidden.has(t)),'short mask within long envelope');
 return {P,I,J,W,hidden,shortHidden,eligible:hidden.filter(t=>!shortHidden.has(t)),restore:new Set(),lat:latMesh.primitives[i]};
});
function influence(info,i,side){
 let w=0;for(let k=0;k<4;k++){const n=names[info.J[4*i+k]];assert.ok(n);if(n.endsWith('.'+side)&&/^(shoulder|upperarm|lowerarm|wrist|finger|metacarpal)/.test(n))w+=info.W[4*i+k]}return w;
}
const coverageNodes=[];
for(const g of gridNames){
 const gi=mesh.extras.targetNames.indexOf(g),li=latMesh.extras.targetNames.indexOf(g);assert.ok(g==='grid_111'||(gi>=0&&li>=0));
 const G=g==='grid_111'?pos:absolute(pos,dense(original,p.targets[gi].POSITION)),bounds={};
 for(const side of ['L','R']){
  const sign=side==='L'?1:-1,origin=rest(g,'lowerarm01.'+side),wrist=rest(g,'wrist.'+side),d=minus(wrist,origin),len=Math.hypot(...d);assert.ok(len>.05);
  const axis=d.map(v=>v/len),project=x=>dot(minus(x,origin),axis);
  const ring=cuffVertices[side].map(i=>xyz(G,i)),proj=ring.map(project),minimum=Math.min(...proj),maximum=Math.max(...proj),minSideX=Math.min(...ring.map(x=>sign*x[0]));
  assert.ok(minimum>-.08&&maximum<len+.03&&minSideX>.10,'plausible forearm sleeve boundary '+g+' '+side);
  const before=prior.coverage.nodes.find(n=>n.grid===g)?.cuffs[side];assert.ok(before&&before.maximum>before.minimum);
  const spread=maximum-minimum,oldSpread=before.maximum-before.minimum,center=(minimum+maximum)/(2*len);
  assert.ok(spread<=.025&&spread<=.25*oldSpread,'anatomical cuff spread must improve >=75% and be <=25mm '+g+' '+side);
  assert.ok(center>=.45&&center<=.75,'three-quarter sleeve forearm center '+g+' '+side);
  bounds[side]={sign,project,minimum,maximum,minSideX,wristY:wrist[1],len,spread,oldSpread,center};
 }
 const hits={L:0,R:0};
 for(const info of bodyInfo){
  const B=g==='grid_111'?info.P:absolute(info.P,dense(lattice,info.lat.targets[li].POSITION));
  const exposed={L:new Set(),R:new Set()};
  for(const side of ['L','R']){
   const a=bounds[side];
   for(let i=0;i<B.length/3;i++){
    const x=xyz(B,i),lateral=a.sign*x[0]>=a.minSideX-.012&&x[1]>=a.wristY-.025;
    if((influence(info,i,side)>.001||lateral)&&a.project(x)>=a.minimum-.008)exposed[side].add(i);
   }
  }
  for(const t of info.eligible){const vs=Array.from(info.I.subarray(3*t,3*t+3));for(const side of ['L','R'])if(vs.some(i=>exposed[side].has(i))){info.restore.add(t);hits[side]++}}
 }
 coverageNodes.push({grid:g,hits,cuffs:Object.fromEntries(Object.entries(bounds).map(([s,a])=>[s,{minimum:a.minimum,maximum:a.maximum,minSideX:a.minSideX,forearmLength:a.len,spreadM:a.spread,priorSpreadM:a.oldSpread,centerFraction:a.center}]))});
}
const oldHidden=bodyInfo.map(x=>x.hidden),restored=bodyInfo.map(x=>[...x.restore].sort((a,b)=>a-b)),newHidden=bodyInfo.map(x=>x.hidden.filter(t=>!x.restore.has(t)));
const count=a=>a.reduce((s,x)=>s+x.length,0),lowerIds=['male_casualsuit02','male_elegantsuit01','male_jeans_indigo01','male_trousers_sand01'];
assert.ok(count(restored)>0&&count(restored)<count(bodyInfo.map(x=>x.eligible)),'strict intermediate coverage');
assert.equal(count(newHidden)+count(restored),count(oldHidden));
for(const [i,info] of bodyInfo.entries()){
 assert.ok(restored[i].every(t=>oldHidden[i].includes(t)&&!info.shortHidden.has(t)));
 assert.ok([...info.shortHidden].every(t=>newHidden[i].includes(t)));
 for(const lower of lowerIds)assert.ok(restored[i].every(t=>!manifest.sources[lower].items.lower.hiddenTriangleIds[i].includes(t)),'lower must not hide restored arm skin');
}
const mask={...clone(src.coverageTemplate),asset:mid,indices:bodyInfo.map((info,i)=>{const hide=new Set(newHidden[i]),kept=[];for(let t=0;t<info.I.length/3;t++)if(!hide.has(t))kept.push(...info.I.subarray(t*3,t*3+3));return kept})};
const maskRaw=Buffer.from(JSON.stringify(mask));writeFileSync(resolve(out,'mid-sleeve-coverage.json'),maskRaw);
const overlay=clone(manifest);
const oldR1Hidden=bodyInfo.map((info,i)=>{const restore=new Set(prior.coverage.restoredIds[i]);assert.ok([...restore].every(t=>info.hidden.includes(t)));const h=info.hidden.filter(t=>!restore.has(t)),hide=new Set(h),kept=[];for(let t=0;t<info.I.length/3;t++)if(!hide.has(t))kept.push(...info.I.subarray(t*3,t*3+3));assert.deepEqual(kept,oldMask.indices[i],'exact frozen R1 canonical mask');return h});
assert.equal(count(oldR1Hidden),3482);
function register(id,modelRaw,coverageRaw,coverage,hidden,triangles,label){
 const item={...clone(src.items.upper),source:id,triangleIds:Array.from({length:triangles},(_,i)=>i),hiddenTriangleIds:hidden};delete item.fingerprint;item.fingerprint=sha(JSON.stringify(item));
 const {indices:ignored,...coverageTemplate}=coverage;
 overlay.sources[id]={...clone(src),templateSource:long,garment:{path:'diagnostic/'+id+'.glb',...receipt(modelRaw)},coverage:{path:'diagnostic/'+id+'-coverage.json',...receipt(coverageRaw)},coverageTemplate,sourceTriangleCount:triangles,parts:{upper:{label,triangles}},items:{upper:item}};
}
register(old,oldRaw,oldMaskRaw,oldMask,oldR1Hidden,1904,'W10 diagnostic mid sleeve');
register(mid,b,maskRaw,mask,newHidden,1944,'W10 diagnostic corrected cuff');
overlay.compositionVersion=sha(manifest.compositionVersion+sha(b)+sha(maskRaw)+sha(oldRaw)+sha(oldMaskRaw));
assert.deepEqual(Object.fromEntries(Object.entries(overlay.sources).filter(([id])=>id!==mid&&id!==old)),manifest.sources);assert.deepEqual(overlay.holds,manifest.holds);
const models=resolve(stage,'w10-models');mkdirSync(models,{recursive:true});
const tops={long:{id:long,g:original},old:{id:old,g:oldG},mid:{id:mid,g:variant}};
const profiles=[['000',[-1,-1,-1]],['111',[0,0,0]],['222',[1,1,1]],['offgrid',[.45,-.35,.2]]],cases=[];
for(let i=0;i<profiles.length;i++){
 const [profile,axes]=profiles[i];
 for(const bottom of [lowerIds[i%2],lowerIds[2+i%2]]){
  const lower=parseGlb(checked(manifest.sources[bottom].garment)),pair={profile,axes,bottom,models:{},visible:{}};
  const previous=prior.cases.find(c=>c.profile===profile&&c.bottom===bottom);assert.ok(previous);assert.deepEqual(previous.axes,axes);
  for(const [label,top] of Object.entries(tops)){
   const selection={schema:1,upper:top.id,lower:bottom};
   const inputs=prepareWardrobe({body,upper:top.g,lower,manifest:overlay,selection,sex:'male'});
   pair.visible[label]=inputs.coverage.indices.reduce((s,x)=>s+x.length/3,0);
   const bytes=configure({body,lattice,rig,sex:'male',axes,...inputs}),g=parseGlb(bytes);
   assert.equal(g.j.skins.length,1);assert.equal(g.j.skins[0].joints.length,104);assert.equal(g.j.meshes[1].extras.targetNames.length,26);
   const prims=g.j.meshes[1].primitives;assert.equal(prims.length,2);
   assert.equal(g.j.accessors[prims[0].indices].count,overlay.sources[top.id].parts.upper.triangles*3);assert.equal(g.j.accessors[prims[1].indices].count,manifest.sources[bottom].parts.lower.triangles*3);
   const file=profile+'-'+bottom+'-'+label+'.glb';writeFileSync(resolve(models,file),bytes);
   const parents=new Map(g.j.nodes.flatMap((n,i)=>(n.children||[]).map(c=>[c,i]))),path=i=>parents.has(i)?[...path(parents.get(i)),g.j.nodes[i].name]:[g.j.nodes[i].name];
   pair.models[label]={file:'w10-models/'+file,...receipt(bytes),paths:Object.fromEntries(g.j.skins[0].joints.map(i=>[g.j.nodes[i].name,path(i)]))};
  }
  assert.equal(pair.visible.long,previous.visible.long);assert.equal(pair.visible.old,previous.visible.mid);
  assert.ok(pair.visible.long<pair.visible.mid&&pair.visible.mid<previous.visible.short,'strict intermediate visible body');
  for(const [label,prev] of [['long','long'],['old','mid']]){assert.equal(pair.models[label].sha256,previous.models[prev].sha256,'exact frozen configured control '+label);assert.equal(pair.models[label].bytes,previous.models[prev].bytes);assert.deepEqual(pair.models[label].paths,previous.models[prev].paths)}
  assert.deepEqual(pair.models.long.paths,pair.models.mid.paths);assert.deepEqual(pair.models.old.paths,pair.models.mid.paths);
  cases.push(pair);
 }
}
assert.equal(cases.length,8);
const report={schema:1,scope:'P2a R2 diagnostic only; ART/device/native OPEN',source:receipt(raw),shortControl:receipt(shortRaw),p1:receipt(draftRaw),priorVariant:receipt(oldRaw),priorMask:receipt(oldMaskRaw),cut:chosen.report,variant:{...receipt(b),triangles:1944,vertices:used.length,refs},mask:receipt(maskRaw),coverage:{nodes:coverageNodes,oldHidden:count(oldHidden),newHidden:count(newHidden),shortHidden:count(bodyInfo.map(x=>[...x.shortHidden])),restored:count(restored),restoredIds:restored,addedHidden:0},cases};
writeFileSync(resolve(out,'geometry.json'),JSON.stringify(report,null,2));writeFileSync(resolve(stage,'w10-cases.json'),JSON.stringify(cases));
console.log('W10_P2A_R2_GEOMETRY_PASS',JSON.stringify({states:27,cases:cases.length,configuredModels:cases.length*3,triangles:1944,maxCuffSpreadM:Math.max(...coverageNodes.flatMap(n=>Object.values(n.cuffs).map(c=>c.spreadM))),minImprovementFraction:Math.min(...coverageNodes.flatMap(n=>Object.values(n.cuffs).map(c=>1-c.spreadM/c.priorSpreadM))),vertices:used.length,restored:count(restored),longHidden:count(oldHidden),midHidden:count(newHidden),shortHidden:report.coverage.shortHidden,addedHidden:0,model:report.variant.sha256,modelBytes:b.byteLength,mask:report.mask,art:'OPEN'}));
