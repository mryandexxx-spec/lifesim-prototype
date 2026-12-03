"""Diagnostic only; instrument the disposable QA copy, never game release code."""
from pathlib import Path
import json
def replace_once(path,old,new):
 p=Path(path);s=p.read_text()
 assert s.count(old)==1,(str(p),old,s.count(old))
 p.write_text(s.replace(old,new,1))
# Capture native CPU morph arrays before MorphTarget releases its options.
# Instrument the exact pinned engine in the disposable site only; no runtime
# production modification. Verify class constructor via a bounded anchor.
import re
p=Path('game/site/vendor/playcanvas.mjs')
engine=p.read_text()
matches=list(re.finditer(r'class MorphTarget\s*\{',engine))
assert len(matches)==1,('MorphTarget class',len(matches))
start=matches[0].end()
ctor=re.search(r'constructor\s*\(([^)]*)\)\s*\{',engine[start:start+16000])
assert ctor, 'MorphTarget constructor'
params=[x.strip() for x in ctor.group(1).split(',')]
assert len(params)>=1,params
# Find options by actual constructor code, not parameter-name assumption.
body=engine[start+ctor.end():start+ctor.end()+6000]
opt=next((x for x in params if re.match(r'^\w+ No invented skeleton,
# no save patch, no change to bone poses or model geometry.
replace_once('game/site/a5-preview/world-g2-runtime-phase.mjs',
 'remove,carryAnchor,',
 'remove,carryAnchor,chairProbeRoot(id){const a=rows.get(id)?.current;return a?.wrapper?.enabled?{wrapper:a.wrapper,bones:a.bones}:null;},')
replace_once('game/site/src/game.js',
 'window.__A5World={stats:()=>r.stats(),',
 'window.__A5World={chairProbeRoot:id=>r.chairProbeRoot(id),stats:()=>r.stats(),')
# This is a geometry probe, not a repeat of the completed R5 recovery suite.
replace_once('game/tests/a5-seat-browser.py',"seed['fixtures']+=extra","assert len(seed['fixtures'])==4 and all(f.get('sku')=='chair.cross' for f in seed['fixtures']);extra=[]")
capture = """async ({actorId,chairId})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 const must=(v,m)=>{if(!v)throw Error('CHAIR_CLEARANCE '+m)};
 const a=window.__A5World.chairProbeRoot(actorId);
 must(a?.wrapper?.enabled&&a.bones?.length===104,'active real rig');
 const purchased=app.root.findByName('F2 purchased / '+chairId);
 const chair=purchased?.findByName('Meshy furniture chair.cross');
 must(chair?.enabled,'ready exact chair');
 const instances=(entity)=>entity.findComponents('render').filter(c=>c.enabled&&c.entity.enabled).flatMap(c=>c.meshInstances).filter(mi=>mi.visible!==false);
 const cm=instances(chair);
 must(cm.length===1&&!cm[0].skinInstance,'exact one rigid chair mesh');
 const cp=[];must(cm[0].mesh.getPositions(cp)===1000&&cp.length===3000,'exact original chair vertex count');
 const bounds=(p)=>[0,1,2].map(k=>{let lo=Infinity,hi=-Infinity;for(let i=k;i<p.length;i+=3){lo=Math.min(lo,p[i]);hi=Math.max(hi,p[i]);}return [lo,hi]});
 const cb=bounds(cp);
 must(Math.abs(cb[2][0]+.41513899)<1e-5&&Math.abs(cb[1][1]-1.31744325)<1e-5,'native chair positions');
 const inverse=cm[0].node.getWorldTransform().clone().invert();
 const round=x=>Math.round(x*1e5)/1e5,vec=p=>[round(p.x),round(p.y),round(p.z)];
 const bonePoints=a.bones.map(b=>({name:b.name,p:vec(inverse.transformPoint(b.getPosition()))}));
 const all=instances(a.wrapper),skinMeshes=all.filter(mi=>mi.skinInstance);
 must(skinMeshes.length>0,'visible skinned meshes');
 const result=[];
 for(const mi of skinMeshes){
  const mesh=mi.mesh,skin=mi.skinInstance,pos=[],joint=[],weight=[],idx=[];
  const n=mesh.getPositions(pos);must(n>0&&pos.length===3*n,'vertex stream');
  must(mesh.getVertexStream(pc.SEMANTIC_BLENDINDICES,joint)===n&&joint.length===4*n,'joint stream');
  must(mesh.getVertexStream(pc.SEMANTIC_BLENDWEIGHT,weight)===n&&weight.length===4*n,'weight stream');
  const ib=mesh.skin?.inverseBindPose;
  must(ib?.length===skin.bones.length&&skin.bones.every(b=>b),'inverse bind matrices');
  const targets=mesh.morph?.targets||[],activeMorphs=[];
  if(mi.morphInstance)for(let i=0;i<targets.length;i++){const w=mi.morphInstance.getWeight(i);must(Number.isFinite(w),'morph weight');if(Math.abs(w)>1e-7)activeMorphs.push({index:i,name:targets[i].name,weight:w});}
  // CPU-side deltas captured at native MorphTarget initialization, before
  // the engine can release source arrays after GPU texture creation.
  const source=globalThis.__chairMorphDeltas;
  must(source instanceof WeakMap,'CPU morph delta capture installed');
  for(const a of activeMorphs){
   const target=targets[a.index];
   const captured=source.get(target);
   const d=captured?.positions;
   if(!d){must(captured&&captured.positions===null,'missing active morph CPU data '+a.name);a.maxDelta=0;continue;}
   must(d.length===pos.length,'morph delta length '+a.name+' '+d.length+' '+pos.length);
   let max=0;
   for(let j=0;j<pos.length;j++){must(Number.isFinite(d[j]),'finite morph delta');pos[j]+=a.weight*d[j];max=Math.max(max,Math.abs(d[j]));}
   a.maxDelta=max;
  }
  const mat=skin.bones.map((b,i)=>inverse.clone().mul(b.getWorldTransform()).mul(ib[i]));
  const posed=[],v=new pc.Vec3(),t=new pc.Vec3(),sum=new pc.Vec3();
  for(let i=0;i<n;i++){
   v.set(pos[3*i],pos[3*i+1],pos[3*i+2]);sum.set(0,0,0);
   let sw=0;
   for(let j=0;j<4;j++){const w=weight[4*i+j];if(!w)continue;const m=mat[joint[4*i+j]];must(m&&Number.isFinite(w)&&w>=0,'valid skin weights');m.transformPoint(v,t);sum.add(t.mulScalar(w));sw+=w;}
   must(sw>0,'nonzero weights');sum.mulScalar(1/sw);posed.push(...vec(sum));
  }
  must(posed.every(Number.isFinite),'finite skinned points');
  const p=mesh.primitive[0];must(p.type===pc.PRIMITIVE_TRIANGLES,'triangle primitive');
  if(p.indexed){mesh.getIndices(idx);must(idx.length>=p.base+p.count,'complete index buffer');}
  else for(let i=0;i<n;i++)idx.push(i);
  const clipped=[];
  // The output is a local occupied-volume sample, not the original asset.
  for(let i=p.base;i<p.base+p.count;i+=3){
   const tri=idx.slice(i,i+3).flatMap(k=>posed.slice(3*k,3*k+3));must(tri.length===9,'valid triangle');
   const b=bounds(tri);
   if(b[0][1]<-.50||b[0][0]>.50||b[1][1]<.04||b[1][0]>.76||b[2][1]<-.78||b[2][0]>.36)continue;
   clipped.push(...tri);
  }
  result.push({name:mi.node.name,material:mi.material?.name,vertices:n,triangles:p.count/3,activeMorphs,posedBounds:bounds(posed),clippedTriangles:clipped});
 }
 must(result.some(r=>r.clippedTriangles.length>90),'nonempty lower-body witness');
 must(result.some(r=>r.clippedTriangles.length>90&&r.activeMorphs.some(m=>m.maxDelta>0)),'actual nonzero lower-body morph contribution');
 return {actorId,chairId,chairNativeBounds:cb,bones:bonePoints,meshes:result};
}"""
anchor="     (out/(f['key']+'-contact.json')).write_text(json.dumps(seated,indent=2))"
replacement=anchor+"\n     geometry=await page.evaluate("+repr(capture)+",{'actorId':f['id'],'chairId':f.get('contactTarget',f['target'])})\n     (out/(f['key']+'-clearance.json')).write_text(json.dumps(geometry,separators=(',',':')))\n     print('CHAIR_CLEARANCE_CAPTURE',f['key'],[(m['name'],m['vertices'],len(m['clippedTriangles'])//9,m['activeMorphs']) for m in geometry['meshes']],flush=True)\n     assert not errors,errors\n     await ctx.close();continue"
replace_once('game/tests/a5-seat-browser.py',anchor,replacement)
print('CHAIR_CLEARANCE_INSTRUMENTATION_READY',flush=True)
,x) and re.search(r'\b'+re.escape(x)+r'\.(?:deltaPositions|deltaNormals)\b',body)),None)
assert opt,('MorphTarget options parameter',params,body[:1200])
inject='\n        (globalThis.__chairMorphDeltas ||= new WeakMap()).set(this,{positions:'+opt+'.deltaPositions ? Float32Array.from('+opt+'.deltaPositions) : null});\n'
offset=start+ctor.end()
p.write_text(engine[:offset]+inject+engine[offset:])
print('CHAIR_MORPH_CPU_CAPTURE',params,flush=True)
# Actual row and rig from the published G2 runtime. No invented skeleton,
# no save patch, no change to bone poses or model geometry.
replace_once('game/site/a5-preview/world-g2-runtime-phase.mjs',
 'remove,carryAnchor,',
 'remove,carryAnchor,chairProbeRoot(id){const a=rows.get(id)?.current;return a?.wrapper?.enabled?{wrapper:a.wrapper,bones:a.bones}:null;},')
replace_once('game/site/src/game.js',
 'window.__A5World={stats:()=>r.stats(),',
 'window.__A5World={chairProbeRoot:id=>r.chairProbeRoot(id),stats:()=>r.stats(),')
# This is a geometry probe, not a repeat of the completed R5 recovery suite.
replace_once('game/tests/a5-seat-browser.py',"seed['fixtures']+=extra","assert len(seed['fixtures'])==4 and all(f.get('sku')=='chair.cross' for f in seed['fixtures']);extra=[]")
capture = """async ({actorId,chairId})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 const must=(v,m)=>{if(!v)throw Error('CHAIR_CLEARANCE '+m)};
 const a=window.__A5World.chairProbeRoot(actorId);
 must(a?.wrapper?.enabled&&a.bones?.length===104,'active real rig');
 const purchased=app.root.findByName('F2 purchased / '+chairId);
 const chair=purchased?.findByName('Meshy furniture chair.cross');
 must(chair?.enabled,'ready exact chair');
 const instances=(entity)=>entity.findComponents('render').filter(c=>c.enabled&&c.entity.enabled).flatMap(c=>c.meshInstances).filter(mi=>mi.visible!==false);
 const cm=instances(chair);
 must(cm.length===1&&!cm[0].skinInstance,'exact one rigid chair mesh');
 const cp=[];must(cm[0].mesh.getPositions(cp)===1000&&cp.length===3000,'exact original chair vertex count');
 const bounds=(p)=>[0,1,2].map(k=>{let lo=Infinity,hi=-Infinity;for(let i=k;i<p.length;i+=3){lo=Math.min(lo,p[i]);hi=Math.max(hi,p[i]);}return [lo,hi]});
 const cb=bounds(cp);
 must(Math.abs(cb[2][0]+.41513899)<1e-5&&Math.abs(cb[1][1]-1.31744325)<1e-5,'native chair positions');
 const inverse=cm[0].node.getWorldTransform().clone().invert();
 const round=x=>Math.round(x*1e5)/1e5,vec=p=>[round(p.x),round(p.y),round(p.z)];
 const bonePoints=a.bones.map(b=>({name:b.name,p:vec(inverse.transformPoint(b.getPosition()))}));
 const all=instances(a.wrapper),skinMeshes=all.filter(mi=>mi.skinInstance);
 must(skinMeshes.length>0,'visible skinned meshes');
 const result=[];
 for(const mi of skinMeshes){
  const mesh=mi.mesh,skin=mi.skinInstance,pos=[],joint=[],weight=[],idx=[];
  const n=mesh.getPositions(pos);must(n>0&&pos.length===3*n,'vertex stream');
  must(mesh.getVertexStream(pc.SEMANTIC_BLENDINDICES,joint)===n&&joint.length===4*n,'joint stream');
  must(mesh.getVertexStream(pc.SEMANTIC_BLENDWEIGHT,weight)===n&&weight.length===4*n,'weight stream');
  const ib=mesh.skin?.inverseBindPose;
  must(ib?.length===skin.bones.length&&skin.bones.every(b=>b),'inverse bind matrices');
  const targets=mesh.morph?.targets||[],activeMorphs=[];
  if(mi.morphInstance)for(let i=0;i<targets.length;i++){const w=mi.morphInstance.getWeight(i);must(Number.isFinite(w),'morph weight');if(Math.abs(w)>1e-7)activeMorphs.push({index:i,name:targets[i].name,weight:w});}
  // CPU-side deltas captured at native MorphTarget initialization, before
  // the engine can release source arrays after GPU texture creation.
  const source=globalThis.__chairMorphDeltas;
  must(source instanceof WeakMap,'CPU morph delta capture installed');
  for(const a of activeMorphs){
   const target=targets[a.index];
   const captured=source.get(target);
   const d=captured?.positions;
   if(!d){must(captured&&captured.positions===null,'missing active morph CPU data '+a.name);a.maxDelta=0;continue;}
   must(d.length===pos.length,'morph delta length '+a.name+' '+d.length+' '+pos.length);
   let max=0;
   for(let j=0;j<pos.length;j++){must(Number.isFinite(d[j]),'finite morph delta');pos[j]+=a.weight*d[j];max=Math.max(max,Math.abs(d[j]));}
   a.maxDelta=max;
  }
  const mat=skin.bones.map((b,i)=>inverse.clone().mul(b.getWorldTransform()).mul(ib[i]));
  const posed=[],v=new pc.Vec3(),t=new pc.Vec3(),sum=new pc.Vec3();
  for(let i=0;i<n;i++){
   v.set(pos[3*i],pos[3*i+1],pos[3*i+2]);sum.set(0,0,0);
   let sw=0;
   for(let j=0;j<4;j++){const w=weight[4*i+j];if(!w)continue;const m=mat[joint[4*i+j]];must(m&&Number.isFinite(w)&&w>=0,'valid skin weights');m.transformPoint(v,t);sum.add(t.mulScalar(w));sw+=w;}
   must(sw>0,'nonzero weights');sum.mulScalar(1/sw);posed.push(...vec(sum));
  }
  must(posed.every(Number.isFinite),'finite skinned points');
  const p=mesh.primitive[0];must(p.type===pc.PRIMITIVE_TRIANGLES,'triangle primitive');
  if(p.indexed){mesh.getIndices(idx);must(idx.length>=p.base+p.count,'complete index buffer');}
  else for(let i=0;i<n;i++)idx.push(i);
  const clipped=[];
  // The output is a local occupied-volume sample, not the original asset.
  for(let i=p.base;i<p.base+p.count;i+=3){
   const tri=idx.slice(i,i+3).flatMap(k=>posed.slice(3*k,3*k+3));must(tri.length===9,'valid triangle');
   const b=bounds(tri);
   if(b[0][1]<-.50||b[0][0]>.50||b[1][1]<.04||b[1][0]>.76||b[2][1]<-.78||b[2][0]>.36)continue;
   clipped.push(...tri);
  }
  result.push({name:mi.node.name,material:mi.material?.name,vertices:n,triangles:p.count/3,activeMorphs,posedBounds:bounds(posed),clippedTriangles:clipped});
 }
 must(result.some(r=>r.clippedTriangles.length>90),'nonempty lower-body witness');
 return {actorId,chairId,chairNativeBounds:cb,bones:bonePoints,meshes:result};
}"""
anchor="     (out/(f['key']+'-contact.json')).write_text(json.dumps(seated,indent=2))"
replacement=anchor+"\n     geometry=await page.evaluate("+repr(capture)+",{'actorId':f['id'],'chairId':f.get('contactTarget',f['target'])})\n     (out/(f['key']+'-clearance.json')).write_text(json.dumps(geometry,separators=(',',':')))\n     print('CHAIR_CLEARANCE_CAPTURE',f['key'],[(m['name'],m['vertices'],len(m['clippedTriangles'])//9,m['activeMorphs']) for m in geometry['meshes']],flush=True)\n     assert not errors,errors\n     await ctx.close();continue"
replace_once('game/tests/a5-seat-browser.py',anchor,replacement)
print('CHAIR_CLEARANCE_INSTRUMENTATION_READY',flush=True)
