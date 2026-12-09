 let fullSurfaceCheck=null;
 if(bodySurface){
  if(!rig?.hands?.R?.wrist||!glb)throw Error('Missing actual rig/cabinet for full surface witness');
  const started=performance.now(),wristName=legacy?'mixamorig:RightHand':'wrist.R',where=new pc.Vec3(...rig.hands.R.wrist),candidates=new Set();
  for(const r of app.root.findComponents('render'))if(r.enabled&&effective(r.entity))for(const mi of r.meshInstances||[])if(mi.visible!==false)for(const b of mi.skinInstance?.bones||[])if(b.name===wristName&&b.getPosition().distance(where)<=1e-5)candidates.add(b);
  if(candidates.size!==1)throw Error('Full body actual wrist owner ambiguous '+candidates.size);const wrist=[...candidates][0];
  let bodyOwner=wrist;const footNames=legacy?['mixamorig:RightFoot','mixamorig:LeftFoot']:['foot.R','foot.L'];
  while(bodyOwner&&bodyOwner!==app.root&&!footNames.every(name=>bodyOwner.findByName(name)))bodyOwner=bodyOwner.parent;
  if(!bodyOwner||bodyOwner===app.root)throw Error('Missing unique full body skeleton root');
  const under=(n,p)=>{for(let v=n;v;v=v.parent)if(v===p)return true;return false;};
  const meshData=mi=>{
   const positions=[],indices=[];mi.mesh.getPositions(positions);const count=positions.length/3,pr=mi.mesh.primitive?.[0];
   if(!Number.isInteger(count)||!count||pr?.type!==pc.PRIMITIVE_TRIANGLES||pr.count%3)throw Error('Unsupported actual body/cabinet topology');
   if(pr.indexed)mi.mesh.getIndices(indices);const ids=pr.indexed?indices.slice(pr.base,pr.base+pr.count):Array.from({length:pr.count},(_,i)=>pr.base+i);
   if(ids.length!==pr.count||ids.some(i=>!Number.isInteger(i)||i<0||i>=count))throw Error('Invalid body/cabinet indices');return {positions,count,ids};
  };
  const meshes=n=>n.findComponents('render').filter(r=>r.enabled&&effective(r.entity)).flatMap(r=>r.meshInstances||[]).filter(mi=>mi.visible!==false&&effective(mi.node));
  const solids=[];
  for(const mi of meshes(glb)){
   const g=meshData(mi),m=mi.node.getWorldTransform(),points=Array.from({length:g.count},(_,i)=>local(m.transformPoint(new pc.Vec3(...g.positions.slice(i*3,i*3+3)))));
   for(let i=0;i<g.ids.length;i+=3){const tri=g.ids.slice(i,i+3).map(id=>points[id]);solids.push({tri,bounds:triangleBounds(tri),mesh:mi.node.name,face:i/3});}
  }
  if(solids.length!==7809)throw Error('Incomplete exact loaded cabinet surface '+solids.length);
  const cell=.15,bins=new Map(),key=(x,y,z)=>x+','+y+','+z;
  const cells=b=>({min:b.min.map(v=>Math.floor(v/cell)),max:b.max.map(v=>Math.floor(v/cell))});
  const visit=(b,fn)=>{const c=cells(b);for(let x=c.min[0];x<=c.max[0];x++)for(let y=c.min[1];y<=c.max[1];y++)for(let z=c.min[2];z<=c.max[2];z++)fn(key(x,y,z));};
  solids.forEach((s,i)=>visit(s.bounds,k=>{if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i);}));
  const whole={min:[0,1,2].map(k=>Math.min(...solids.map(t=>t.bounds.min[k]))),max:[0,1,2].map(k=>Math.max(...solids.map(t=>t.bounds.max[k])))};
  let characterVertices=0,characterTriangles=0,pairs=0,crossings=0,paletteError=0;const examples=[],sources=[];
  const sourceMeshes=meshes(app.root).filter(mi=>mi.skinInstance?.bones?.some(b=>under(b,bodyOwner))||!mi.skinInstance&&under(mi.node,bodyOwner));
  for(const mi of sourceMeshes){
   const g=meshData(mi),skin=mi.skinInstance,modelWorld=mi.node.getWorldTransform(),points=[];
   const targets=mi.morphInstance?.morph?.targets||[],active=[];
   for(let i=0;i<targets.length;i++){const weight=mi.morphInstance.getWeight(i);if(!Number.isFinite(weight))throw Error('Nonfinite body morph');if(Math.abs(weight)>1e-5&&targets[i].morphPositions){const deltas=targets[i].deltaPositions;if(deltas?.length!==g.positions.length)throw Error('Unavailable actual body morph');active.push({weight,deltas});}}
   const joints=[],weights=[];let matrices=null;
   if(skin){
    const binds=skin.skin?.inverseBindPose;if(!binds||binds.length!==skin.bones.length||skin.matrices?.length!==skin.bones.length)throw Error('Incomplete body bind/palette');
    matrices=skin.bones.map((b,i)=>new pc.Mat4().mul2(b.getWorldTransform(),binds[i]));
    mi.mesh.getVertexStream(pc.SEMANTIC_BLENDINDICES,joints);mi.mesh.getVertexStream(pc.SEMANTIC_BLENDWEIGHT,weights);
    if(joints.length!==g.count*4||weights.length!==g.count*4)throw Error('Incomplete actual body weights');
   }
   for(let id=0;id<g.count;id++){
    const p=new pc.Vec3(...g.positions.slice(id*3,id*3+3));for(const t of active)p.add(new pc.Vec3(...t.deltas.slice(id*3,id*3+3)).mulScalar(t.weight));
    let world;
    if(skin){const bound=new pc.Vec3(),palette=new pc.Vec3();let sum=0;for(let k=0;k<4;k++){const j=joints[id*4+k],w=weights[id*4+k];if(!Number.isInteger(j)||!skin.bones[j]||!Number.isFinite(w)||w<0)throw Error('Invalid actual body skin weight');sum+=w;if(w>0){bound.add(matrices[j].transformPoint(p).mulScalar(w));palette.add(skin.matrices[j].transformPoint(p).mulScalar(w));}}
     if(Math.abs(sum-1)>1e-4)throw Error('Unnormalised actual body weights');world=modelWorld.transformPoint(palette);paletteError=Math.max(paletteError,world.distance(bound));
    }else world=modelWorld.transformPoint(p);
    const q=local(world);if(!q.every(Number.isFinite))throw Error('Nonfinite body world vertex');points.push(q);
   }
   characterVertices+=points.length;characterTriangles+=g.ids.length/3;sources.push({mesh:mi.node.name,vertices:g.count,triangles:g.ids.length/3,positionalMorphs:active.length,skinned:!!skin});
   for(let i=0;i<g.ids.length;i+=3){const tri=g.ids.slice(i,i+3).map(id=>points[id]),bounds=triangleBounds(tri);if(!triangleBoundsOverlap(bounds,whole))continue;const candidates=new Set();visit(bounds,k=>{for(const n of bins.get(k)||[])candidates.add(n);});
    for(const n of candidates){const s=solids[n];if(!triangleBoundsOverlap(bounds,s.bounds))continue;pairs++;if(triangleSurfaceCrossing(tri,s.tri)){crossings++;if(examples.length<12)examples.push({mesh:mi.node.name,face:i/3,cabinetMesh:s.mesh,cabinetFace:s.face,triangle:tri,cabinetTriangle:s.tri});}}
   }
  }
  const complete=sourceMeshes.length>0&&characterTriangles>100&&characterVertices>100&&paletteError<=.0001;
  fullSurfaceCheck={ready:complete&&crossings===0,complete,crossings,characterVertices,characterTriangles,cabinetTriangles:solids.length,candidatePairs:pairs,paletteError,sources,examples,elapsedMs:performance.now()-started,
   scope:'all identified visible actor render triangles versus all actual loaded cabinet triangles, noncoplanar transverse surface crossings; not solid containment, coplanar overlap, GPU readback or continuous motion proof'};
 }
