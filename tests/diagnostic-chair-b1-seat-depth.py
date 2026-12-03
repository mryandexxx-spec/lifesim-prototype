"""Diagnostic only; instrument the disposable QA copy, never game release code."""
from pathlib import Path
import json
def replace_once(path,old,new):
 p=Path(path);s=p.read_text()
 assert s.count(old)==1,(str(p),old,s.count(old))
 p.write_text(s.replace(old,new,1))
# Owner-directed seat depth trial: preserve exact B1 geometry and physical
# edge, approach, yaw, vertical support, existing G2 ankle/sole constraints.
# This is an isolated fixed-offset feasibility sample, not the final adaptive
# solver or an approved global policy. Apply only to chair, not sofa/armchair.
import hashlib
asset=Path('game/site/assets/furniture/meshy-room-v3/chair.cross.b1-eaf8d0a9.glb')
assert hashlib.sha256(asset.read_bytes()).hexdigest()=='eaf8d0a9ea03719d71ff57a4cb5288ff2cc6bd859ea9591cd66c64b6f21647ac'
# Start at 0.28m forward: original knee centers nearest the edge were
# about -0.252m, B1 front edge -0.415m. Actual IK may change the result.
replace_once('game/site/src/seat-furniture.js',
 '  return seatSlot(createSeatSurface({',
 '  const slot=seatSlot(createSeatSurface({')
replace_once('game/site/src/seat-furniture.js',
 '  }),0);',
 '  }),0);\\n  if(prefabId!==\'chair\')return slot;\\n  const a=slot.yaw*Math.PI/180,forward=.28;\\n  return Object.freeze({...slot,contact:Object.freeze({...slot.contact,x:slot.contact.x+Math.sin(a)*forward,z:slot.contact.z+Math.cos(a)*forward})});'.replace('\\n','\n'))
print('CHAIR_DEPTH_TRIAL',.28,'original B1 sha256',hashlib.sha256(asset.read_bytes()).hexdigest(),flush=True)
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
  // PlayCanvas v2.24.1 MorphTarget stores deltaPositions separately from
  // options; _postInit releases options but retains deltaPositions.
  // Read actual loaded targets; no engine patch or guessed body shape.
  for(const a of activeMorphs){
   const target=targets[a.index],d=target.deltaPositions;
   if(!d){must(target.morphPositions===false,'missing active morph positions '+a.name);a.maxDelta=0;continue;}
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
replacement=anchor+"\n     geometry=await page.evaluate("+repr(capture)+",{'actorId':f['id'],'chairId':f.get('contactTarget',f['target'])})\n     (out/(f['key']+'-clearance.json')).write_text(json.dumps(geometry,separators=(',',':')))\n     print('CHAIR_CLEARANCE_CAPTURE',f['key'],[(m['name'],m['vertices'],len(m['clippedTriangles'])//9,m['activeMorphs']) for m in geometry['meshes']],flush=True)\n     assert not errors,errors"
replace_once('game/tests/a5-seat-browser.py',anchor,replacement)
print('CHAIR_DEPTH_DIAGNOSTIC_READY',flush=True)
