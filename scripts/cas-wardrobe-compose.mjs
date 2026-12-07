/** Shared independent-item assembly over immutable original garment sources.
 * No fitting, topology, weights, body solver or footwear changes.
 */
import {dense} from './editor-configure-avatar.mjs?mob=2e-r13-skin1';
const check=(v,m)=>{if(!v)throw Error('wardrobe: '+m)};
const clone=v=>JSON.parse(JSON.stringify(v));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const own=(o,k)=>!!o&&Object.hasOwn(o,k);
const identity=/^[a-z][a-z0-9_]{0,63}$/;
function frames(g){
 const j=g.j,s=j.skins?.[0];check(j.skins?.length===1&&s,'one source skin');
 const keys=['matrix','translation','rotation','scale'],frame=n=>Object.fromEntries(keys.filter(k=>own(n,k)).map(k=>[k,n[k]]));
 const nodes=j.nodes.filter(n=>n.mesh===0);
 return {jointNames:s.joints.map(i=>j.nodes[i]?.name),inverseBindMatrices:Array.from(dense(g,s.inverseBindMatrices)),jointFrames:s.joints.map(i=>frame(j.nodes[i])),meshFrames:nodes.map(frame)};
}
function assertFrame(g,expected,label){
 const actual=frames(g);
 check(actual.jointNames.length===104&&new Set(actual.jointNames).size===104&&same(actual.jointNames,expected.jointNames),label+' ordered joints');
 check(same(actual.inverseBindMatrices,expected.inverseBindMatrices),label+' inverse bind matrices');
 check(same(actual.jointFrames,expected.jointFrames),label+' rest frame');
 check(same(actual.meshFrames,expected.meshFrames)&&same(actual.meshFrames,[{}]),label+' mesh coordinate frame');
}
function ids(a,count,label,nonempty=false){
 check(Array.isArray(a)&&(!nonempty||a.length>0),label+' list');
 let last=-1;for(const n of a){check(Number.isSafeInteger(n)&&n>=0&&n<count&&n>last,label+' index');last=n}
 return a;
}
// Fixed W03 wire aliases only. Old loaded editor/WORLD modules can request
// today's worker at an old query URL. Normalize before any cache or assembly;
// future garments use the independent object protocol and add no aliases here.
const LEGACY_WARDROBE_SELECTIONS=Object.freeze({
 female_mix_sport_casual:{sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02'},
 male_mix_elegant_casual:{sex:'male',upper:'male_elegantsuit01',lower:'male_casualsuit02'},
 male_mix_casual_elegant:{sex:'male',upper:'male_casualsuit02',lower:'male_elegantsuit01'}
});
export function resolveWardrobe(manifest,sex,outfit,selection){
 check(manifest?.schema===1&&typeof manifest.compositionVersion==='string'&&/^[a-f0-9]{64}$/.test(manifest.compositionVersion),'manifest version');
 if(typeof selection==='string'){
  check(own(LEGACY_WARDROBE_SELECTIONS,selection),'unknown legacy wardrobe alias');
  const previous=LEGACY_WARDROBE_SELECTIONS[selection];
  check(previous.sex===sex,'legacy wardrobe sex');
  check(previous.lower===outfit,'legacy wardrobe lower base');
  selection={schema:1,upper:previous.upper,lower:previous.lower};
 }
 check(selection&&Object.keys(selection).length===3&&selection.schema===1&&identity.test(selection.upper)&&identity.test(selection.lower),'selection shape');
 const {upper,lower}=selection;
 check(upper!==lower,'mixed lower base');
 check(own(manifest.sources,upper)&&own(manifest.sources,lower)&&own(manifest.families,sex),'known source');
 const u=manifest.sources[upper],l=manifest.sources[lower],family=manifest.families[sex];
 const baseSource=l.baseSource??lower;
 check(outfit===baseSource,'mixed lower base');
 check(u.sex===sex&&l.sex===sex&&u.bodyFamily===l.bodyFamily&&u.bodyFamily===family.bodyFamily&&u.interface===l.interface,'body interface');
 check(u.items?.upper&&l.items?.lower,'slot identity');
 if(l.baseSource!==undefined){
  const b=own(manifest.sources,baseSource)?manifest.sources[baseSource]:null;
  check(l.partition?.kind==='whole-slot-v1'&&l.partition.slot==='lower'&&l.templateSource===baseSource&&l.coveragePolicy==='template-inherited-lower-v1'&&b?.partition?.kind==='legacy-components-v1'&&b.items?.lower&&b.sex===sex&&b.bodyFamily===l.bodyFamily&&b.interface===l.interface,'qualified lower base');
  check(same(l.items.lower.hiddenTriangleIds,b.items.lower.hiddenTriangleIds)&&l.parts.lower.triangles===b.parts.lower.triangles,'exact inherited lower contract');
 }else check(l.partition?.kind==='legacy-components-v1','qualified lower base');
 check(!manifest.holds.some(p=>p.upper===upper&&(p.lower===lower||p.lower===baseSource)),'held pair');
 const item=(entry,slot,id)=>{
  const p=entry.items[slot];
  check(p.source===id&&p.slot===slot&&p.bodyFamily===entry.bodyFamily&&p.interface===entry.interface&&/^[a-f0-9]{64}$/.test(p.fingerprint),'item contract');
  check(p.triangleIds.length===entry.parts[slot].triangles,'item triangle count');
 };
 item(u,'upper',upper);item(l,'lower',lower);
 const name=manifest.legacyMixes[upper+'__'+lower]??'modular_'+upper+'__'+lower;
 return {sex,selection:{schema:1,upper,lower},upper:u,lower:l,family,name};
}
export function wardrobeCacheIdentity(manifest,plan,footwear){
 const shoes=footwear===null?null:manifest.footwearInputs[plan.sex]?.[footwear];
 check(footwear===null||Array.isArray(shoes)&&shoes.length===2,'footwear input identity');
 const {family,upper,lower}=plan;
 // Axes are separately compared exactly in the bounded reference/latest cache
 // record. The immutable input identity prevents stale pair or compiler reuse.
 return JSON.stringify([1,manifest.compositionVersion,plan.sex,plan.selection.upper,plan.selection.lower,
  family.body,family.lattice,family.rig,
  upper.garment,upper.coverage,upper.items.upper.fingerprint,
  lower.garment,lower.coverage,lower.coverageTemplate,lower.items.lower.fingerprint,...(lower.baseSource?[lower.baseSource]:[]),
  footwear,shoes]);
}
function selected(g,entry,slot,family){
 check(g.j.meshes?.length===1&&g.j.meshes[0].primitives.length===1,'one garment source primitive');
 check(!g.j.extensionsRequired?.length,'required garment extension');
 assertFrame(g,family.garmentFrame,'garment');
 const mesh=g.j.meshes[0],p=mesh.primitives[0];
 check(same(mesh.extras?.targetNames,family.morphNames)&&family.morphNames.length===26&&p.targets?.length===26,'ordered garment morphs');
 const original=dense(g,p.indices),vertexCount=g.j.accessors[p.attributes.POSITION]?.count;
 check(original.length===entry.sourceTriangleCount*3&&Number.isSafeInteger(vertexCount)&&vertexCount>0,'source index shape');
 const part=entry.items[slot],triangles=ids(part.triangleIds,entry.sourceTriangleCount,'garment triangles',true),out=[];
 for(const i of triangles)for(let k=0;k<3;k++){
  const n=original[i*3+k];check(Number.isSafeInteger(n)&&n>=0&&n<vertexCount,'source vertex index');out.push(n);
 }
 return out;
}
function walk(o,key,f){
 if(!o||typeof o!=='object')return;
 for(const [k,v] of Object.entries(o)){if(k===key)o[k]=f(v);else walk(v,key,f)}
}
function merged(a,b,au,bl,name){
 const j=clone(a.j),g=b.j,m=j.meshes[0],gm=g.meshes[0],chunks=[a.b];let size=a.b.length;
 const push=bytes=>{const pad=(-size)&3;if(pad){chunks.push(new Uint8Array(pad));size+=pad}const off=size;chunks.push(bytes);size+=bytes.length;return off};
 function addIndices(p,indices){
  const block=new Uint8Array(indices.length*4),d=new DataView(block.buffer);
  for(let i=0;i<indices.length;i++)d.setUint32(i*4,indices[i],true);
  let minimum=Infinity,maximum=-Infinity;for(const value of indices){minimum=Math.min(minimum,value);maximum=Math.max(maximum,value)}
  const off=push(block),view=j.bufferViews.push({buffer:0,byteOffset:off,byteLength:block.length,target:34963})-1;
  p.indices=j.accessors.push({bufferView:view,componentType:5125,count:indices.length,type:'SCALAR',min:[minimum],max:[maximum]})-1;
 }
 j.extensionsUsed=[...new Set([...(j.extensionsUsed??[]),...(g.extensionsUsed??[])])].sort();
 addIndices(m.primitives[0],au);
 const start=push(b.b),offsets=Object.fromEntries(['bufferViews','accessors','images','samplers','textures','materials'].map(k=>{j[k]??=[];return[k,j[k].length]}));
 for(const v of clone(g.bufferViews)){check((v.buffer??0)===0,'source buffer');v.byteOffset=start+(v.byteOffset??0);j.bufferViews.push(v)}
 for(const v of clone(g.accessors)){walk(v,'bufferView',i=>i+offsets.bufferViews);j.accessors.push(v)}
 for(const v of clone(g.images??[])){v.bufferView+=offsets.bufferViews;j.images.push(v)}
 j.samplers.push(...clone(g.samplers??[]));
 for(const v of clone(g.textures??[])){v.source+=offsets.images;if(v.sampler!==undefined)v.sampler+=offsets.samplers;j.textures.push(v)}
 for(const v of clone(g.materials)){walk(v,'index',i=>i+offsets.textures);j.materials.push(v)}
 const p=clone(gm.primitives[0]);
 for(const attributes of [p.attributes,...p.targets])for(const k of Object.keys(attributes))attributes[k]+=offsets.accessors;
 p.material+=offsets.materials;addIndices(p,bl);m.primitives.push(p);m.name=name;
 check(m.primitives.every(p=>(j.materials[p.material].alphaMode??'OPAQUE')==='OPAQUE'),'opaque garment');
 const length=(size+3)&~3,binary=new Uint8Array(length);let at=0;for(const b of chunks){binary.set(b,at);at+=b.length}
 j.buffers[0].byteLength=length;
 return {j,b:binary};
}
export function prepareWardrobe({body,upper,lower,manifest,selection,sex,outfit}){
 check(body?.j&&upper?.j&&lower?.j,'required garment sources');
 const baseSource=manifest?.sources?.[selection?.lower]?.baseSource??selection?.lower;
 const plan=resolveWardrobe(manifest,sex,outfit??baseSource,selection),{family}=plan;
 check(body.j.meshes?.length===1,'one canonical body mesh');
 assertFrame(body,family.bodyFrame,'body');
 const au=selected(upper,plan.upper,'upper',family),bl=selected(lower,plan.lower,'lower',family);
 const primitives=body.j.meshes[0].primitives;
 check(primitives.length===family.bodyTriangleCounts.length&&plan.upper.items.upper.hiddenTriangleIds.length===primitives.length&&plan.lower.items.lower.hiddenTriangleIds.length===primitives.length,'body mask shape');
 const indices=primitives.map((p,i)=>{
  const original=dense(body,p.indices),count=family.bodyTriangleCounts[i];
  check(original.length===count*3,'canonical body triangle count');
  const a=ids(plan.upper.items.upper.hiddenTriangleIds[i],count,'upper hidden triangles'),b=ids(plan.lower.items.lower.hiddenTriangleIds[i],count,'lower hidden triangles'),hidden=new Set([...a,...b]),kept=[];
  for(let t=0;t<count;t++)if(!hidden.has(t))kept.push(original[t*3],original[t*3+1],original[t*3+2]);
  check(kept.length>0,'nonempty retained body');return kept;
 });
 return {garment:merged(upper,lower,au,bl,plan.name),coverage:{...clone(plan.lower.coverageTemplate),asset:plan.name,indices}};
}
