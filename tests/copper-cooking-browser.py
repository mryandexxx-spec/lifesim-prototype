"""B2.1/B2.2: four accepted copper cases and three bounded modern cooking cases.
Run only against the staged real build. No production hooks or actor mutations.
"""
import asyncio, copy, functools, hashlib, http.server, json, math, os, pathlib, threading, time, traceback
from playwright.async_api import async_playwright
P=pathlib.Path
game=P('game/site').resolve()
out=P('evidence');out.mkdir(exist_ok=True)
seed=json.loads(P('seed-copper.json').read_text())
FIXTURE_PROFILES={
 'stove.copper':{'sku':'stove.copper','triangles':2852,'requiredNode':'oven_door','prefix':'copper','caseCount':4},
 'stove.modern':{'sku':'stove.modern','triangles':2794,'requiredNode':'geometry_0','prefix':'modern','caseCount':3,'contact':'exact-bottom'}
}
# A disposable READY-03 build may add one separately measured QA-only workspace.
QA_PROFILE_PATH=os.environ.get('LIFESIM_COOKING_QA_PROFILE')
if QA_PROFILE_PATH:
 qa_profile=json.loads(P(QA_PROFILE_PATH).read_text())
 assert qa_profile=={'sku':'stove.qa.cooking-control','triangles':60,'requiredNode':'geometry_0','prefix':'control','caseCount':4,'contact':'exact-bottom'}
 FIXTURE_PROFILES[qa_profile['sku']]=qa_profile
# Exact source clips; the qualified native cooking adapter owns their zero phase.
NATIVE_COOK_BASES={'alex':('Idle_3',9.966667175292969),'mira':('Idle_7',8.733333587646484)}
LATE_RAW_SAMPLE_LIMIT=20

INSTALL=r'''async ({who,fixtureId,profile})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 if(!profile||!['stove.copper','stove.modern','stove.qa.cooking-control'].includes(profile.sku))throw Error('Unknown cooking fixture profile');
 const measureModernStoveContact=profile.contact==='exact-bottom'?
  (await import('./qa/modern-stove-contact-geometry.mjs')).measureModernStoveContact:null;
 if(profile.contact==='exact-bottom'&&typeof measureModernStoveContact!=='function')throw Error('Missing modern actual-contact reader');
 // Bounded palm and Index/Middle/Ring skin/shaft geometry; actual world metres.
 // The same 1 micrometre boundary tolerance as the existing surface-crossing
 // probe excludes touching. It is not a soft-tissue penetration allowance.
 const makePalmOverlapReader=()=>{
  const boundaryEpsilon=1e-6,areaEpsilon=1e-14;
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const polygonArea=polygon=>{
   let total=0;
   for(let i=1;i<polygon.length-1;i++)total+=Math.hypot(...cross(sub(polygon[i],polygon[0]),sub(polygon[i+1],polygon[0])))/2;
   return total;
  };
  const prepareShaft=faces=>{
   if(faces.length!==12||faces.some(t=>t.length!==3||t.some(p=>p.length!==3||!p.every(Number.isFinite))))throw Error('Missing actual 12-face shaft');
   const points=faces.flat(),center=[0,1,2].map(i=>points.reduce((s,p)=>s+p[i],0)/points.length),planes=[];
   for(const [a,b,c] of faces){
    let normal=cross(sub(b,a),sub(c,a));const length=Math.hypot(...normal);
    if(length<1e-12)throw Error('Degenerate actual shaft face');
    normal=normal.map(v=>v/length);if(dot(normal,sub(center,a))>0)normal=normal.map(v=>-v);
    planes.push({normal,offset:-dot(normal,a)});
   }
   // The chosen loaded shaft is already closed and convex. Fail if that stops
   // being true; silently taking a convex hull could invent solid wood.
   if(points.some(p=>planes.some(h=>dot(h.normal,p)+h.offset>boundaryEpsilon)))throw Error('Actual shaft faces are not convex');
   const unique=[],ids=points.map(p=>{let i=unique.findIndex(q=>Math.hypot(...sub(p,q))<1e-8);if(i<0){i=unique.length;unique.push(p);}return i;});
   const edges=new Map();
   for(let i=0;i<ids.length;i+=3)for(let e=0;e<3;e++){
    const pair=[ids[i+e],ids[i+(e+1)%3]].sort((a,b)=>a-b),key=pair.join(':');edges.set(key,(edges.get(key)||0)+1);
   }
   if([...edges.values()].some(count=>count!==2))throw Error('Actual shaft is not a closed surface');
   return {planes,uniqueVertexCount:unique.length,edgeCount:edges.size};
  };
  const clipTriangle=(triangle,planes)=>{
   let polygon=triangle;
   for(const h of planes){
    const next=[];
    for(let i=0;i<polygon.length;i++){
     const a=polygon[i],b=polygon[(i+1)%polygon.length],da=dot(h.normal,a)+h.offset+boundaryEpsilon,db=dot(h.normal,b)+h.offset+boundaryEpsilon;
     if(da<=0)next.push(a);
     if((da<=0)!==(db<=0)){const t=da/(da-db);next.push(a.map((v,j)=>v+(b[j]-v)*t));}
    }
    polygon=next;if(!polygon.length)break;
   }
   return polygon;
  };
  const measure=(faces,shaftFaces)=>{
   const {planes,uniqueVertexCount,edgeCount}=prepareShaft(shaftFaces);
   const result={boundaryEpsilon,areaEpsilon,shaftFaces:shaftFaces.length,shaftUniqueVertices:uniqueVertexCount,shaftEdges:edgeCount,
    overlappingFaceCount:0,skinAreaInsideShaft:0,insideVertexOccurrences:0,maxObservedVertexDepth:0,maxClippedCentroidDepth:0,examples:[]};
   for(let i=0;i<faces.length;i++){
    const triangle=faces[i];
    if(triangle.length!==3||triangle.some(p=>p.length!==3||!p.every(Number.isFinite)))throw Error('Invalid actual palm triangle');
    for(const p of triangle){
     const depth=-Math.max(...planes.map(h=>dot(h.normal,p)+h.offset));
     if(depth>boundaryEpsilon){result.insideVertexOccurrences++;result.maxObservedVertexDepth=Math.max(result.maxObservedVertexDepth,depth);}
    }
    const polygon=clipTriangle(triangle,planes),area=polygonArea(polygon);
    if(area<=areaEpsilon)continue;
    const centroid=[0,1,2].map(j=>polygon.reduce((sum,p)=>sum+p[j],0)/polygon.length);
    const depth=-Math.max(...planes.map(h=>dot(h.normal,centroid)+h.offset));
    result.overlappingFaceCount++;result.skinAreaInsideShaft+=area;result.maxClippedCentroidDepth=Math.max(result.maxClippedCentroidDepth,depth);
    if(result.examples.length<6)result.examples.push({face:i,area,clippedPolygonWorld:polygon,clippedCentroidWorld:centroid,clippedCentroidDepth:depth});
   }
   return result;
  };
  // Entirely embedded triangles have no boundary-crossing edge. This control
  // proves that clipping detects them while excluding mere boundary contact.
  const cubeVertices=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
  const cube=[[0,1,2],[0,2,3],[4,6,5],[4,7,6],[0,4,5],[0,5,1],[1,5,6],[1,6,2],[2,6,7],[2,7,3],[3,7,4],[3,4,0]].map(t=>t.map(i=>cubeVertices[i]));
  const triangle=z=>[[0,0,z],[.5,0,z],[0,.5,z]];
  const embedded=measure([triangle(0)],cube),touching=measure([triangle(1)],cube),outside=measure([triangle(2)],cube);
  if(embedded.overlappingFaceCount!==1||Math.abs(embedded.skinAreaInsideShaft-.125)>1e-12||touching.overlappingFaceCount!==0||outside.overlappingFaceCount!==0)throw Error('Palm/shaft clipping positive/negative controls');
  return measure;
 };
 // Native-only, actual loaded skin vertices. No animation/skin update calls.
 // PC 2.24.1: modelWorld * inv(modelWorld) * boneWorld * inverseBind cancels.
 const makeNativeTerminalReader=pc=>{
  const cache=new WeakMap(),palmCache=new WeakMap(),ringCache=new WeakMap(),ringPatchCache=new WeakMap(),fingerSurfaceCache=new WeakMap(),array=p=>[p.x,p.y,p.z];
  const measurePalmOverlap=makePalmOverlapReader();
  const finite=p=>[p.x,p.y,p.z].every(Number.isFinite);
  const pointSegmentSquared=(p,a,b)=>{
   const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,length=x*x+y*y+z*z;
   const t=length?Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y+(p.z-a.z)*z)/length)):0;
   return (p.x-a.x-t*x)**2+(p.y-a.y-t*y)**2+(p.z-a.z-t*z)**2;
  };
  const pointTriangleSquared=(p,a,b,c)=>{
   const abx=b.x-a.x,aby=b.y-a.y,abz=b.z-a.z,acx=c.x-a.x,acy=c.y-a.y,acz=c.z-a.z;
   const apx=p.x-a.x,apy=p.y-a.y,apz=p.z-a.z,nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx;
   if(nx*nx+ny*ny+nz*nz<1e-20)return Math.min(pointSegmentSquared(p,a,b),pointSegmentSquared(p,b,c),pointSegmentSquared(p,c,a));
   const d1=abx*apx+aby*apy+abz*apz,d2=acx*apx+acy*apy+acz*apz;
   if(d1<=0&&d2<=0)return apx*apx+apy*apy+apz*apz;
   const bpx=p.x-b.x,bpy=p.y-b.y,bpz=p.z-b.z,d3=abx*bpx+aby*bpy+abz*bpz,d4=acx*bpx+acy*bpy+acz*bpz;
   if(d3>=0&&d4<=d3)return bpx*bpx+bpy*bpy+bpz*bpz;
   const vc=d1*d4-d3*d2;
   if(vc<=0&&d1>=0&&d3<=0){const t=d1/(d1-d3);return (apx-t*abx)**2+(apy-t*aby)**2+(apz-t*abz)**2;}
   const cpx=p.x-c.x,cpy=p.y-c.y,cpz=p.z-c.z,d5=abx*cpx+aby*cpy+abz*cpz,d6=acx*cpx+acy*cpy+acz*cpz;
   if(d6>=0&&d5<=d6)return cpx*cpx+cpy*cpy+cpz*cpz;
   const vb=d5*d2-d1*d6;
   if(vb<=0&&d2>=0&&d6<=0){const t=d2/(d2-d6);return (apx-t*acx)**2+(apy-t*acy)**2+(apz-t*acz)**2;}
   const va=d3*d6-d5*d4;
   if(va<=0&&d4-d3>=0&&d5-d6>=0){const t=(d4-d3)/((d4-d3)+(d5-d6));return (bpx-t*(c.x-b.x))**2+(bpy-t*(c.y-b.y))**2+(bpz-t*(c.z-b.z))**2;}
   const reciprocal=1/(va+vb+vc),v=vb*reciprocal,w=vc*reciprocal;
   return (apx-v*abx-w*acx)**2+(apy-v*aby-w*acy)**2+(apz-v*abz-w*acz)**2;
  };
  // Small controls for the new distance primitive, including a zero-area face.
  const v=(x,y,z)=>new pc.Vec3(x,y,z),control=[v(0,0,0),v(1,0,0),v(0,0,1)];
  const distanceControls=[
   {name:'on-face',actual:pointTriangleSquared(v(.25,0,.25),...control),expected:0},
   {name:'above-face',actual:pointTriangleSquared(v(.25,1,.25),...control),expected:1},
   {name:'outside-edge',actual:pointTriangleSquared(v(.5,0,-1),...control),expected:1},
   {name:'degenerate-segment',actual:pointTriangleSquared(v(.5,1,0),v(0,0,0),v(1,0,0),v(2,0,0)),expected:1}
  ];
  if(distanceControls.some(c=>!Number.isFinite(c.actual)||Math.abs(c.actual-c.expected)>1e-12))throw Error('Terminal skin point-to-triangle distance controls');
  // R8 measures a fixed distal Ring source patch, not a proximity-selected
  // vertex or a bone tip. Barycentric clipping preserves the exact rendered
  // triangle surface after its original four-weight skinning.
  const clipSourceScalar=(polygon,values,minimum)=>{
   const next=[];
   for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length];
    const da=a.reduce((sum,w,k)=>sum+w*values[k],0)-minimum,db=b.reduce((sum,w,k)=>sum+w*values[k],0)-minimum;
    if(da>=0)next.push(a);
    if((da>=0)!==(db>=0)){const t=da/(da-db);next.push(a.map((w,k)=>w+(b[k]-w)*t));}
   }
   return next;
  };
  const segmentSegmentSquared=(a,b,c,d)=>{
   const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=d.x-c.x,vy=d.y-c.y,vz=d.z-c.z,wx=a.x-c.x,wy=a.y-c.y,wz=a.z-c.z;
   const aa=ux*ux+uy*uy+uz*uz,bb=ux*vx+uy*vy+uz*vz,cc=vx*vx+vy*vy+vz*vz,dd=ux*wx+uy*wy+uz*wz,ee=vx*wx+vy*wy+vz*wz;
   const clamp=x=>Math.max(0,Math.min(1,x));let s=0,t=0;
   if(aa<1e-20&&cc<1e-20)return wx*wx+wy*wy+wz*wz;
   if(aa<1e-20)t=clamp(ee/cc);
   else if(cc<1e-20)s=clamp(-dd/aa);
   else{const denominator=aa*cc-bb*bb;s=denominator>1e-20?clamp((bb*ee-cc*dd)/denominator):0;
    t=(bb*s+ee)/cc;if(t<0){t=0;s=clamp(-dd/aa);}else if(t>1){t=1;s=clamp((bb-dd)/aa);}
   }
   return (wx+s*ux-t*vx)**2+(wy+s*uy-t*vy)**2+(wz+s*uz-t*vz)**2;
  };
  const triangleDistanceSquared=(a,b)=>{
   // Used with the unchanged full Ring crossing/interior gates. For disjoint
   // triangles, the closest feature is vertex/face or edge/edge.
   let minimum=Infinity;
   for(const p of a)minimum=Math.min(minimum,pointTriangleSquared(p,...b));
   for(const p of b)minimum=Math.min(minimum,pointTriangleSquared(p,...a));
   for(let i=0;i<3;i++)for(let j=0;j<3;j++)minimum=Math.min(minimum,segmentSegmentSquared(a[i],a[(i+1)%3],b[j],b[(j+1)%3]));
   return minimum;
  };
  const ringContactControls=[
   {name:'parallel-faces-1mm',actual:triangleDistanceSquared(control,control.map(p=>p.clone().add(v(0,.001,0)))),expected:.001**2},
   {name:'skew-edges-2mm',actual:segmentSegmentSquared(v(-1,0,0),v(1,0,0),v(0,.002,-1),v(0,.002,1)),expected:.002**2},
   {name:'parallel-segments',actual:segmentSegmentSquared(v(0,0,0),v(1,0,0),v(0,1,0),v(1,1,0)),expected:1},
   {name:'degenerate-points',actual:segmentSegmentSquared(v(0,0,0),v(0,0,0),v(0,1,0),v(0,1,0)),expected:1}
  ];
  const sourceClipControl=clipSourceScalar([[1,0,0],[0,1,0],[0,0,1]],[1,0,0],.8);
  if(sourceClipControl.length!==3||sourceClipControl.some(p=>Math.abs(p.reduce((a,b)=>a+b,0)-1)>1e-12||p[0]<.8-1e-12)||
   ringContactControls.some(c=>!Number.isFinite(c.actual)||Math.abs(c.actual-c.expected)>1e-12))throw Error('Ring source-patch distance controls');
  const prepare=model=>{
   const records={Thumb:[],Pinky:[]},palms=[],rings=[],ringPatches=[],fingerSurfaces={Index:[],Middle:[],Ring:[]};let instanceIndex=0;
   for(const component of model.findComponents('render'))for(const mi of component.meshInstances||[]){
    const index=instanceIndex++,skin=mi.skinInstance,names=skin?.skin?.boneNames,binds=skin?.skin?.inverseBindPose;
    if(!names||!binds||!skin.bones)continue;
    if(!['Thumb','Pinky'].some(d=>names.includes('mixamorig:RightHand'+d+'3')))continue;
    if(mi.morphInstance||mi.mesh.morph)throw Error('Native terminal skin cap does not support morphing');
    const positions=[],joints=[],weights=[];
    mi.mesh.getPositions(positions);mi.mesh.getVertexStream(pc.SEMANTIC_BLENDINDICES,joints);mi.mesh.getVertexStream(pc.SEMANTIC_BLENDWEIGHT,weights);
    const count=positions.length/3;
    if(!Number.isInteger(count)||joints.length!==count*4||weights.length!==count*4)throw Error('Missing native skin vertex influences');
    for(const digit of ['Thumb','Pinky','Ring']){
     const prefix='mixamorig:RightHand'+digit,third=names.indexOf(prefix+'3'),fourth=names.indexOf(prefix+'4');
     if(third<0||fourth<0)continue;
     const p3=new pc.Mat4().copy(binds[third]).invert().getTranslation(),p4=new pc.Mat4().copy(binds[fourth]).invert().getTranslation();
     const axis=p4.clone().sub(p3),jointLength=axis.length();if(jointLength<1e-8||!Number.isFinite(jointLength))throw Error('Degenerate native terminal bind axis');axis.normalize();
     const eligible=[];
     for(let i=0;i<count;i++){
      let membership=0,sum=0;const influences=[];
      for(let k=0;k<4;k++){
       const joint=joints[i*4+k],weight=weights[i*4+k];sum+=weight;
       if(!Number.isFinite(weight)||weight<0||!Number.isInteger(joint)||!skin.bones[joint]||!binds[joint])throw Error('Invalid native skin influence');
       if(joint===third||joint===fourth)membership+=weight;
       if(weight>0)influences.push({joint,weight});
      }
      if(Math.abs(sum-1)>1e-4)throw Error('Native skin weights do not sum to one');
      if(membership<.8)continue;
      const point=new pc.Vec3(...positions.slice(i*3,i*3+3)),longitudinal=point.clone().sub(p3).dot(axis);
      eligible.push({vertexId:i,point,longitudinal,influences});
     }
     if(!eligible.length)continue;
     const maximum=Math.max(...eligible.map(v=>v.longitudinal));if(!(maximum>0))continue;
     const vertices=eligible.filter(v=>v.longitudinal>=maximum*.8);
     if(vertices.length<4)throw Error('Insufficient actual native terminal cap vertices');
     (digit==='Ring'?rings:records[digit]).push({mi,skin,binds,index,third,vertices,maximum,jointLength,threshold:maximum*.8});
    }
    const surfaceVertices=new Map(),sourceVertex=vertexId=>{
     if(!surfaceVertices.has(vertexId))surfaceVertices.set(vertexId,{vertexId,point:new pc.Vec3(...positions.slice(vertexId*3,vertexId*3+3)),
      influences:Array.from({length:4},(_,k)=>({joint:joints[vertexId*4+k],weight:weights[vertexId*4+k]})).filter(x=>x.weight>0)});
     return surfaceVertices.get(vertexId);
    };
    const hand=skin.bones.findIndex(bone=>bone.name==='mixamorig:RightHand'),indices=[];
    if(hand<0)throw Error('Actual native palm hand bone unavailable');
    mi.mesh.getIndices(indices);if(!indices.length||indices.length%3)throw Error('Actual native palm indices unavailable');
    const eligible=new Set();
    for(let i=0;i<count;i++){
     let wristWeight=0;for(let k=0;k<4;k++)if(joints[i*4+k]===hand)wristWeight+=weights[i*4+k];
     if(wristWeight>=.8)eligible.add(i);
    }
    const faces=[];
    for(let i=0;i<indices.length;i+=3){
     const ids=indices.slice(i,i+3);
     if(ids.some(id=>!Number.isInteger(id)||id<0||id>=count))throw Error('Invalid actual native palm index');
     if(ids.every(id=>eligible.has(id)))faces.push({sourceFace:i/3,vertexIds:ids});
    }
    if(!faces.length)throw Error('Actual native palm subset unavailable');
    const ids=[...new Set(faces.flatMap(face=>face.vertexIds))].sort((a,b)=>a-b);
    const vertices=ids.map(sourceVertex);
    palms.push({mi,skin,binds,index,hand,vertices,faces,eligibleVertexCount:eligible.size});
    const ringPart=rings.find(part=>part.mi===mi);
    if(!ringPart)throw Error('Actual Ring source cap missing for contact patch');
    const ringThird=names.indexOf('mixamorig:RightHandRing3'),ringFourth=names.indexOf('mixamorig:RightHandRing4');
    const ringOrigin=new pc.Mat4().copy(binds[ringThird]).invert().getTranslation();
    const ringAxis=new pc.Mat4().copy(binds[ringFourth]).invert().getTranslation().sub(ringOrigin).normalize();
    const ringMembership=[],ringLongitudinal=[];
    for(let i=0;i<count;i++){
     let membership=0;for(let k=0;k<4;k++)if(joints[i*4+k]===ringThird||joints[i*4+k]===ringFourth)membership+=weights[i*4+k];
     ringMembership.push(membership);ringLongitudinal.push(new pc.Vec3(...positions.slice(i*3,i*3+3)).sub(ringOrigin).dot(ringAxis));
    }
    const patchFaces=[];
    for(let i=0;i<indices.length;i+=3){
     const vertexIds=indices.slice(i,i+3);
     let polygon=clipSourceScalar([[1,0,0],[0,1,0],[0,0,1]],vertexIds.map(id=>ringMembership[id]),.8);
     if(!polygon.length)continue;
     polygon=clipSourceScalar(polygon,vertexIds.map(id=>ringLongitudinal[id]),ringPart.threshold);
     if(polygon.length<3)continue;
     const points=vertexIds.map(id=>sourceVertex(id).point);
     for(let j=1;j<polygon.length-1;j++){
      const barycentric=[polygon[0],polygon[j],polygon[j+1]];
      const triangle=barycentric.map(b=>points.reduce((sum,p,k)=>sum.add(p.clone().mulScalar(b[k])),new pc.Vec3()));
      if(new pc.Vec3().cross(triangle[1].clone().sub(triangle[0]),triangle[2].clone().sub(triangle[0])).length()<=1e-14)continue;
      patchFaces.push({sourceFace:i/3,vertexIds,barycentric});
     }
    }
    if(!patchFaces.length)throw Error('Actual Ring distal contact patch unavailable');
    ringPatches.push({mi,skin,binds,index,threshold:ringPart.threshold,faces:patchFaces,
     vertices:[...new Set(patchFaces.flatMap(face=>face.vertexIds))].sort((a,b)=>a-b).map(sourceVertex)});
    for(const digit of ['Index','Middle','Ring']){
     const chain=new Set([1,2,3,4].map(number=>names.indexOf('mixamorig:RightHand'+digit+number)));
     if(chain.has(-1)||chain.size!==4)throw Error('Actual native '+digit+' chain unavailable');
     const selected=new Set();
     for(let i=0;i<count;i++){
      let membership=0;for(let k=0;k<4;k++)if(chain.has(joints[i*4+k]))membership+=weights[i*4+k];
      if(membership>=.5)selected.add(i);
     }
     const faces=[];
     for(let i=0;i<indices.length;i+=3){const ids=indices.slice(i,i+3);if(ids.some(id=>selected.has(id)))faces.push({sourceFace:i/3,vertexIds:ids});}
     if(!faces.length)throw Error('Actual native '+digit+' skin surface unavailable');
     const ids=[...new Set(faces.flatMap(face=>face.vertexIds))].sort((a,b)=>a-b);
     fingerSurfaces[digit].push({mi,skin,binds,index,vertices:ids.map(sourceVertex),faces,eligibleVertexCount:selected.size});
    }
   }
   if(Object.values(records).some(parts=>!parts.length))throw Error('Actual native thumb/pinky skin cap unavailable');
   if(!palms.length)throw Error('Actual native palm subset unavailable');
   if(!rings.length)throw Error('Actual native Ring skin cap unavailable');
   ringCache.set(model,rings);ringPatchCache.set(model,ringPatches);fingerSurfaceCache.set(model,fingerSurfaces);palmCache.set(model,palms);cache.set(model,records);return records;
  };
  return (model,spoonWorldFaces,toolMi,surfaceCrossings)=>{
   if(!model)throw Error('Native terminal skin requires the actual model');
   const records=cache.get(model)||prepare(model),matrices=new Map();
   const matrix=(part,joint)=>{
    let byJoint=matrices.get(part.skin);if(!byJoint){byJoint=new Map();matrices.set(part.skin,byJoint);}
    if(!byJoint.has(joint))byJoint.set(joint,new pc.Mat4().mul2(part.skin.bones[joint].getWorldTransform(),part.binds[joint]));
    return byJoint.get(joint);
   };
   const tool=toolMi.node.getWorldTransform(),handle=tool.transformPoint(new pc.Vec3(.28,.0144,0));
   const axes=[[-1,0,0],[0,0,-1],[0,1,0]].map(v=>tool.transformVector(new pc.Vec3(...v)).normalize());
   const coordinates=p=>{const d=p.clone().sub(handle);return axes.map(axis=>d.dot(axis));};
   const separation=p=>Math.sqrt(Math.min(...spoonWorldFaces.map(face=>pointTriangleSquared(p,...face))));
   // Measure the loaded shaft width from the same real source handle region
   // already used by the joint-to-handle gate; do not use an actor-specific gap.
   const source=[],shaftPoints=[];toolMi.mesh.getPositions(source);
   for(let i=0;i<source.length;i+=3)if(source[i]>=.13)shaftPoints.push(coordinates(tool.transformPoint(new pc.Vec3(...source.slice(i,i+3)))));
   if(shaftPoints.length<4||shaftPoints.some(p=>!p.every(Number.isFinite)))throw Error('Missing actual shaft vertices');
   const shaftBounds={min:[0,1,2].map(i=>Math.min(...shaftPoints.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...shaftPoints.map(p=>p[i])))};
   const shaft={sourceMinimumX:.13,sourceVertexCount:shaftPoints.length,boundsAFN:shaftBounds,halfWidth:(shaftBounds.max[1]-shaftBounds.min[1])/2,halfThickness:(shaftBounds.max[2]-shaftBounds.min[2])/2};
   if(!(shaft.halfWidth>0)||!Number.isFinite(shaft.halfWidth))throw Error('Invalid actual shaft width');
   const digits=[];
   for(const [digit,parts] of [...Object.entries(records),['Ring',ringCache.get(model)]]){
    const points=[],rendered=[],sources=[];let extremeWorld=null,extremeLongitudinal=-Infinity,paletteAvailable=true;
    for(const part of parts){
     sources.push({meshInstance:part.index,node:part.mi.node.name,vertexIds:part.vertices.map(v=>v.vertexId),bindMaximum:part.maximum,bindThreshold:part.threshold,bindJointLength:part.jointLength});
     for(const vertex of part.vertices){
      const actual=new pc.Vec3(),palette=new pc.Vec3();
      for(const influence of vertex.influences){
       actual.add(matrix(part,influence.joint).transformPoint(vertex.point).mulScalar(influence.weight));
       const lastMatrix=part.skin.matrices?.[influence.joint];
       if(lastMatrix)palette.add(lastMatrix.transformPoint(vertex.point).mulScalar(influence.weight));else paletteAvailable=false;
      }
      if(!finite(actual))throw Error('Nonfinite actual native terminal skin vertex');
      points.push(actual);rendered.push(part.mi.node.getWorldTransform().transformPoint(palette));
      if(vertex.longitudinal>extremeLongitudinal){extremeLongitudinal=vertex.longitudinal;extremeWorld=actual;}
     }
    }
    const centroid=points.reduce((sum,p)=>sum.add(p),new pc.Vec3()).mulScalar(1/points.length);
    const renderedCentroid=rendered.reduce((sum,p)=>sum.add(p),new pc.Vec3()).mulScalar(1/rendered.length);
    const local=points.map(coordinates),center=coordinates(centroid),third=parts[0].skin.bones[parts[0].third].getPosition();
    const axis=centroid.clone().sub(third).normalize(),distances=points.map(separation);
    digits.push({digit,vertexCount:points.length,sources,world:points.map(array),centroidWorld:array(centroid),extremeWorld:array(extremeWorld),
     centroidAFN:center,boundsAFN:{min:[0,1,2].map(i=>Math.min(...local.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...local.map(p=>p[i])))},
     axisAFN:axes.map(a=>axis.dot(a)),thirdWorld:array(third),thirdToolSeparation:separation(third),toolSeparation:{min:Math.min(...distances),max:Math.max(...distances),centroid:separation(centroid)},
     renderedCentroidWorld:paletteAvailable?array(renderedCentroid):null,paletteCentroidDelta:paletteAvailable?centroid.distance(renderedCentroid):null});
   }
   const ring=digits.pop();if(ring.digit!=='Ring')throw Error('Actual native Ring cap identity');
   ring.selection={terminalWeightMin:.8,distalFraction:.8};
   const toolIndices=[],shaftFaces=[];toolMi.mesh.getIndices(toolIndices);
   for(let i=0;i<toolIndices.length;i+=3){
    const ids=toolIndices.slice(i,i+3);
    if(ids.some(id=>source[id*3]>=.13))shaftFaces.push(ids.map(id=>tool.transformPoint(new pc.Vec3(...source.slice(id*3,id*3+3)))));
   }
   const vertexCache=new Map(),surfaceVertex=(part,vertex)=>{
    let cached=vertexCache.get(part.mi);if(!cached){cached=new Map();vertexCache.set(part.mi,cached);}
    if(!cached.has(vertex.vertexId)){
     const actual=new pc.Vec3(),palette=new pc.Vec3();let paletteAvailable=true;
     for(const influence of vertex.influences){
      actual.add(matrix(part,influence.joint).transformPoint(vertex.point).mulScalar(influence.weight));
      const lastMatrix=part.skin.matrices?.[influence.joint];
      if(lastMatrix)palette.add(lastMatrix.transformPoint(vertex.point).mulScalar(influence.weight));else paletteAvailable=false;
     }
     if(!finite(actual))throw Error('Nonfinite actual native selected skin vertex');
     cached.set(vertex.vertexId,{actual,rendered:part.mi.node.getWorldTransform().transformPoint(palette),paletteAvailable});
    }
    return cached.get(vertex.vertexId);
   };
   const readSkinSurface=(parts,name,selection)=>{
    const points=[],rendered=[],faces=[],indices=[],sources=[];let paletteAvailable=true;
    for(const part of parts){
     const pointsById=new Map(),indexById=new Map();
     for(const vertex of part.vertices){
      const sample=surfaceVertex(part,vertex);if(!sample.paletteAvailable)paletteAvailable=false;
      indexById.set(vertex.vertexId,points.length);pointsById.set(vertex.vertexId,sample.actual);
      points.push(sample.actual);rendered.push(sample.rendered);
     }
     for(const face of part.faces){faces.push(face.vertexIds.map(id=>pointsById.get(id)));indices.push(face.vertexIds.map(id=>indexById.get(id)));}
     sources.push({meshInstance:part.index,node:part.mi.node.name,eligibleVertexCount:part.eligibleVertexCount,
      vertexIds:part.vertices.map(vertex=>vertex.vertexId),sourceFaceIds:part.faces.map(face=>face.sourceFace)});
    }
    const intersections=surfaceCrossings(faces,spoonWorldFaces);
    intersections.examples=intersections.examples.map(hit=>({...hit,direction:hit.direction==='spoon-to-pot'?name+'-to-spoon':'spoon-to-'+name}));
    const centroid=points.reduce((sum,p)=>sum.add(p),new pc.Vec3()).mulScalar(1/points.length);
    const renderedCentroid=rendered.reduce((sum,p)=>sum.add(p),new pc.Vec3()).mulScalar(1/rendered.length);
    return {ready:true,selection,sources,vertexCount:points.length,faceCount:faces.length,world:points.map(array),faces:indices,centroidWorld:array(centroid),
     intersections,overlap:measurePalmOverlap(faces.map(face=>face.map(array)),shaftFaces.map(face=>face.map(array))),
     renderedCentroidWorld:paletteAvailable?array(renderedCentroid):null,paletteCentroidDelta:paletteAvailable?centroid.distance(renderedCentroid):null};
   };
   const palm=readSkinSurface(palmCache.get(model),'palm',{allVerticesMinimumRightHandWeight:.8,fullOriginalSkinWeights:true});
   const fingerSurfaces=Object.entries(fingerSurfaceCache.get(model)).map(([digit,parts])=>({digit,...readSkinSurface(parts,digit.toLowerCase(),{anyVertexMinimumDigitChainWeight:.5,fullOriginalSkinWeights:true})}));
   const ringPatchTriangles=[],ringPatchSources=[];
   for(const part of ringPatchCache.get(model)){
    const byId=new Map(part.vertices.map(vertex=>[vertex.vertexId,surfaceVertex(part,vertex).actual]));
    for(const face of part.faces){
     const sourcePoints=face.vertexIds.map(id=>byId.get(id));
     const triangle=face.barycentric.map(b=>sourcePoints.reduce((sum,p,k)=>sum.add(p.clone().mulScalar(b[k])),new pc.Vec3()));
     if(triangle.some(p=>!finite(p)))throw Error('Nonfinite actual Ring contact-patch vertex');
     ringPatchTriangles.push(triangle);
     ringPatchSources.push({meshInstance:part.index,node:part.mi.node.name,sourceFace:face.sourceFace,vertexIds:face.vertexIds,barycentric:face.barycentric,bindThreshold:part.threshold});
    }
   }
   if(!ringPatchTriangles.length||shaftFaces.length!==12)throw Error('Missing actual Ring patch or shaft');
   let closestSquared=Infinity,closestPatchTriangle=-1,closestShaftTriangle=-1;
   for(let i=0;i<ringPatchTriangles.length;i++)for(let j=0;j<shaftFaces.length;j++){
    const distance=triangleDistanceSquared(ringPatchTriangles[i],shaftFaces[j]);
    if(distance<closestSquared){closestSquared=distance;closestPatchTriangle=i;closestShaftTriangle=j;}
   }
   const ringContact={ready:true,selection:{terminalWeightMin:.8,distalFraction:.8,linearSourceScalarClipping:true,fullOriginalSkinWeights:true},
    patchTriangleCount:ringPatchTriangles.length,sourceFaceCount:new Set(ringPatchSources.map(p=>p.meshInstance+':'+p.sourceFace)).size,
    shaftFaceCount:shaftFaces.length,testedTrianglePairs:ringPatchTriangles.length*shaftFaces.length,
    minimumSurfaceGap:Math.sqrt(closestSquared),closestPatchTriangle,closestShaftTriangle,
    worldTriangles:ringPatchTriangles.map(t=>t.map(array)),sources:ringPatchSources,shaftWorldTriangles:shaftFaces.map(t=>t.map(array)),controls:ringContactControls};
   return {engine:'playcanvas@2.24.1',ringContact,selection:{terminalWeightMin:.8,distalFraction:.8,observedDigits:['Thumb','Pinky']},distanceControls,shaft,ready:true,digits,palm,ring,fingerSurfaces};
  };
 };
 const readNativeTerminal=makeNativeTerminalReader(pc);
 const visible=n=>{if(!n)return false;for(let p=n;p;p=p.parent)if(!p.enabled)return false;return true;};
 const xyz=p=>[p.x,p.y,p.z];
 const scan=(root,name)=>{const a=[];function go(n){if(n.name===name&&visible(n))a.push(n);for(const c of n.children||[])go(c);}go(root);return a;};
 let supportCache=null;
 const distSegments=(p1,q1,p2,q2)=>{
  const d1=q1.clone().sub(p1),d2=q2.clone().sub(p2),r=p1.clone().sub(p2);
  const a=d1.dot(d1),e=d2.dot(d2),f=d2.dot(r),clamp=v=>Math.max(0,Math.min(1,v));
  let s=0,t=0;
  if(a<1e-12&&e<1e-12)return p1.distance(p2);
  if(a<1e-12)t=clamp(f/e);
  else{const c=d1.dot(r);if(e<1e-12)s=clamp(-c/a);else{
   const b=d1.dot(d2),den=a*e-b*b;s=Math.abs(den)>1e-12?clamp((b*f-c*e)/den):0;
   t=(b*s+f)/e;if(t<0){t=0;s=clamp(-c/a);}else if(t>1){t=1;s=clamp((b-c)/a);}
  }}
  return p1.clone().add(d1.mulScalar(s)).distance(p2.clone().add(d2.mulScalar(t)));
 };
 // Actual surface crossing, including vertical pot walls. The micrometre
 // plane epsilon excludes touching/coplanar edges; it is not clearance.
 const segmentTriangle=(p,q,a,b,c)=>{
  const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z;
  const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z;
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,normal=Math.hypot(nx,ny,nz);
  if(normal<1e-12)return null;
  const sp=(nx*(p.x-a.x)+ny*(p.y-a.y)+nz*(p.z-a.z))/normal;
  const sq=(nx*(q.x-a.x)+ny*(q.y-a.y)+nz*(q.z-a.z))/normal;
  if(!(sp>1e-6&&sq< -1e-6||sp< -1e-6&&sq>1e-6))return null;
  const hx=dy*vz-dz*vy,hy=dz*vx-dx*vz,hz=dx*vy-dy*vx,det=ux*hx+uy*hy+uz*hz;
  if(Math.abs(det)<1e-12)return null;
  const sx=p.x-a.x,sy=p.y-a.y,sz=p.z-a.z,u=(sx*hx+sy*hy+sz*hz)/det;
  if(u< -1e-8||u>1.00000001)return null;
  const qx=sy*uz-sz*uy,qy=sz*ux-sx*uz,qz=sx*uy-sy*ux,v=(dx*qx+dy*qy+dz*qz)/det;
  if(v< -1e-8||u+v>1.00000001)return null;
  const t=(vx*qx+vy*qy+vz*qz)/det;
  return t>1e-7&&t<.9999999?{t,point:[p.x+t*dx,p.y+t*dy,p.z+t*dz]}:null;
 };
 const surfaceCrossings=(spoon,pot)=>{
  const result={count:0,examples:[],testedPairs:0};
  for(const [name,source,target] of [['spoon-to-pot',spoon,pot],['pot-to-spoon',pot,spoon]])
   for(let f=0;f<source.length;f++)for(let e=0;e<3;e++)for(let t=0;t<target.length;t++){
    result.testedPairs++;
    const hit=segmentTriangle(source[f][e],source[f][(e+1)%3],...target[t]);
    if(hit){result.count++;if(result.examples.length<6)result.examples.push({direction:name,face:f,edge:e,targetFace:t,...hit});}
   }
  return result;
 };
 const fingerCrossings=(digits,spoon)=>{
  const result={count:0,examples:[],testedPairs:0};
  for(let d=0;d<digits.length;d++)for(let s=0;s<digits[d].length-1;s++)for(let f=0;f<spoon.length;f++){
   result.testedPairs++;
   const hit=segmentTriangle(digits[d][s],digits[d][s+1],...spoon[f]);
   if(hit){result.count++;if(result.examples.length<6)result.examples.push({digit:['Thumb','Index','Middle','Ring','Pinky'][d],segment:s,spoonFace:f,...hit});}
  }
  return result;
 };
 const v=(x,y,z)=>new pc.Vec3(x,y,z),control=[v(0,0,0),v(1,0,0),v(0,0,1)];
 if(!segmentTriangle(v(.25,1,.25),v(.25,-1,.25),...control)||
    segmentTriangle(v(1.5,1,1.5),v(1.5,-1,1.5),...control)||
    segmentTriangle(v(.25,1,.25),v(.25,0,.25),...control)||
    segmentTriangle(v(.1,0,.1),v(.2,0,.2),...control))throw Error('Surface crossing positive/negative controls');
 const {furnitureSnapshotActor}=await import('/qa/furniture-snapshot-actor.mjs');
 window.__CopperCookProbe=()=>{
  const root=__A5World.snapshot(),actor=furnitureSnapshotActor(root,who);
  const fixture=app.root.findByName('F2 purchased / '+fixtureId),model=fixture?.findByName('Meshy furniture '+profile.sku);
  const nativeModel=who==='alex'||who==='mira'?app.root.findByName(who==='alex'?'Meshy Alex visual':'Meshy Mira visual')?.children?.[0]:null;
  const nativeLayer=nativeModel?.anim?.baseLayer;
  // Actual public Anim state, independent of the kitchen planner/receipt.
  const nativeAnim=nativeLayer?{activeState:nativeLayer.activeState??null,currentTime:nativeLayer.activeStateCurrentTime??null,
   duration:nativeLayer.activeStateDuration??null,speed:nativeModel.anim.speed??null,playing:nativeModel.anim.playing??null,
   layerPlaying:nativeLayer.playing??null,transitioning:nativeLayer.transitioning??null,transitionProgress:nativeLayer.transitionProgress??null}:null;
  const pots=scan(app.root,'LifeSim copper cooking pot'),spoons=scan(app.root,'LifeSim copper cooking spoon'),props=scan(app.root,'CAS kitchen cook');
  const state={who,sku:profile.sku,fixtureId,minutes:root.minutes,paused:root.paused,action:actor.action,position:actor.position,kitchen:root.kitchen,nativeFacing:__A5World.facingFrame(who),nativeAnim,
   nativeModelLocalPosition:nativeModel?xyz(nativeModel.getLocalPosition()):null,nativeModelWorldPosition:nativeModel?xyz(nativeModel.getPosition()):null,
   visual:window.__LifeSimFurnitureVisualQA?.()[fixtureId],potCount:pots.length,spoonCount:spoons.length,propCount:props.length,ready:false};
  if(actor.action?.id!=='cook'||actor.action.cookStage!=='cooking'||actor.action.phase!=='using')return state;
  if(!fixture||!visible(model)||pots.length!==1||spoons.length!==1||props.length!==1)return state;
  const prop=props[0],pot=pots[0],spoon=spoons[0];
  if(!pot.findComponents('render').length||!spoon.findComponents('render').length)return state;
  const inv=new pc.Mat4().copy(fixture.getWorldTransform()).invert(),local=p=>inv.transformPoint(p),meshPoint=(node,p)=>local(node.getWorldTransform().transformPoint(new pc.Vec3(...p)));
  const geometry=n=>n.findComponents('render').filter(c=>c.enabled&&visible(c.entity)).flatMap(c=>c.meshInstances||[]).flatMap(mi=>{
   const p=[],indices=[];mi.mesh.getPositions(p);mi.mesh.getIndices(indices);
   if(!p.length||!indices.length||indices.length%3)throw Error('Missing indexed geometry '+n.name);
   const points=[];for(let i=0;i<p.length;i+=3)points.push(meshPoint(mi.node,p.slice(i,i+3)));
   const faces=[];for(let i=0;i<indices.length;i+=3)faces.push(indices.slice(i,i+3).map(k=>points[k]));
   return faces;
  });
  const stoveFaces=geometry(model),potFaces=geometry(pot),spoonFaces=geometry(spoon);
  if(profile.sku==='stove.copper'){
  if(stoveFaces.length!==2852||potFaces.length!==228||spoonFaces.length!==56||geometry(prop).length!==56||!model.findByName('oven_door'))throw Error('Wrong source geometry or duplicate representation');
  }else if(profile.contact!=='exact-bottom'||profile.requiredNode!=='geometry_0'||stoveFaces.length!==profile.triangles||potFaces.length!==228||spoonFaces.length!==56||geometry(prop).length!==56||!model.findByName('geometry_0'))throw Error('Wrong modern source geometry or duplicate representation');
  if(visible(fixture.findByName('F4G cooking pot'))||visible(fixture.findByName('F4G stirring spoon')))throw Error('Duplicate fixture cookware');
  const top=(x,z,faces)=>{let y=-Infinity;for(const [a,b,c] of faces){
   const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z,det=dx*ez-ex*dz;
   if(Math.abs(det)<1e-10)continue;
   const u=((x-a.x)*ez-(z-a.z)*ex)/det,v=(dx*(z-a.z)-dz*(x-a.x))/det;
   if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)y=Math.max(y,a.y+u*(b.y-a.y)+v*(c.y-a.y));
  }return y;};
  const potVertices=potFaces.flat(),center=local(pot.getPosition()),scale=pot.getLocalScale(),bottom=Math.min(...potVertices.map(p=>p.y)),rim=Math.max(...potVertices.map(p=>p.y));
  const key=JSON.stringify([xyz(center),xyz(scale)]);
  if(profile.sku==='stove.copper'){
  if(supportCache?.key!==key){
   const rays=[];for(let r=0;r<=15;r++)for(let i=0;i<128;i++){const t=i*Math.PI/64,x=center.x+.162*r/15*Math.cos(t),z=center.z+.162*r/15*Math.sin(t),y=top(x,z,stoveFaces);rays.push({x,z,y:Number.isFinite(y)?y:null});}
   const failures=rays.filter(p=>p.y===null||bottom-p.y>.0023||p.y-bottom>.0002);
   supportCache={key,rays:rays.length,failures:failures.length,examples:failures.slice(0,8),min:Math.min(...rays.filter(p=>p.y!==null).map(p=>p.y)),max:Math.max(...rays.filter(p=>p.y!==null).map(p=>p.y))};
  }
  }else{
   // Modern has raised supports. Read the actual bottom/stove triangle
   // intersections instead of weakening copper's full flat support grid.
   // Both meshes are rigid; invalidate on any actual render-node transform.
   const transforms=[model,pot].flatMap(n=>n.findComponents('render').flatMap(c=>c.meshInstances||[]).map(mi=>Array.from(mi.node.getWorldTransform().data)));
   const modernKey=JSON.stringify([key,state.visual?.modelId,...transforms]);
   if(supportCache?.key!==modernKey){
    const receipt=measureModernStoveContact(stoveFaces.map(face=>face.map(xyz)),potFaces.map(face=>face.map(xyz)),xyz(center),profile.triangles);
    supportCache={key:modernKey,kind:'modern-exact-bottom',...receipt};
   }
  }
  const points=[];for(const [a,b,c] of spoonFaces)for(let i=0;i<=4;i++)for(let j=0;j<=4-i;j++)points.push(a.clone().add(b.clone().sub(a).mulScalar(i/4)).add(c.clone().sub(a).mulScalar(j/4)));
  const finiteMin=a=>{const b=a.filter(Number.isFinite);return b.length?Math.min(...b):null;};
  const stoveGap=finiteMin(points.map(p=>p.y-top(p.x,p.z,stoveFaces))),potGap=finiteMin(points.map(p=>p.y-top(p.x,p.z,potFaces)));
  const intersections=surfaceCrossings(spoonFaces,potFaces);
  const mi=spoon.findComponents('render').flatMap(c=>c.meshInstances||[])[0],raw=[];mi.mesh.getPositions(raw);
  const bowl=[];for(let i=0;i<raw.length;i+=3)if(raw[i]<=-.11804)bowl.push(meshPoint(mi.node,raw.slice(i,i+3)));
  const floor=p=>top(p.x,p.z,potFaces),inside=p=>Number.isFinite(floor(p))&&floor(p)<rim-.10;
  const bowlCenter=meshPoint(mi.node,[-.19288,.0144,0]),dipped=bowl.filter(p=>inside(p)&&p.y<rim-.005&&p.y>=floor(p)-.001);
  const family=who==='alex'||who==='mira'?'legacy':'cas',skeleton=prop.parent;
  const bone=(side,part)=>skeleton.findByName(family==='cas'?({arm:'upperarm01',fore:'lowerarm01',hand:'wrist',foot:'foot'}[part]+'.'+side):'mixamorig:'+(side==='R'?'Right':'Left')+({arm:'Arm',fore:'ForeArm',hand:'Hand',foot:'Foot'}[part]));
  const joint=(side,part)=>{const n=bone(side,part);if(!n)throw Error('Missing real joint '+side+part);return n.getPosition().clone();};
  const arms=['R','L'].map(side=>({side,shoulder:joint(side,'arm'),elbow:joint(side,'fore'),wrist:joint(side,'hand')}));
  const lateral=arms[0].shoulder.clone().sub(arms[1].shoulder);lateral.y=0;lateral.normalize();
  // Independent actual-joint posture read; never consume the IK planner's angle.
  // Negative inward is an outward arm and remains negative, without clamping.
  const upperDelta=arms[0].elbow.clone().sub(arms[0].shoulder),bodyForward=new pc.Vec3(lateral.z,0,-lateral.x);
  const upperInward=-upperDelta.dot(lateral),upperForward=upperDelta.dot(bodyForward);
  const upperArm={scope:'posture proxy, not torso skin clearance',source:'actual rendered shoulder/elbow joints',
   inward:upperInward,forward:upperForward,angle:Math.atan2(upperInward,upperForward)*180/Math.PI,upperLength:upperDelta.length(),
   lateral:xyz(lateral),bodyForward:xyz(bodyForward)};
  const mid=arms[0].shoulder.clone().add(arms[1].shoulder).mulScalar(.5),side=p=>p.clone().sub(mid).dot(lateral);
  // Read actual resulting bone frames, separately from planner/source receipts.
  // Quaternions reveal axial arm changes that a joint-position-only read misses.
  const torsoPivot=skeleton.findByName(family==='cas'?'spine05':'mixamorig:Spine');
  if(!torsoPivot)throw Error('Missing actual torso pivot for cooking arm frame');
  const quat=q=>[q.x,q.y,q.z,q.w];
  const armFrames={scope:'actual upper/forearm/wrist bone frames and torso pivot',
   fixtureWorldMatrix:Array.from(fixture.getWorldTransform().data),torsoPivotLocal:xyz(local(torsoPivot.getPosition())),
   bones:['arm','fore','hand'].map(part=>{const b=bone('R',part);return {part,name:b.name,
    worldPosition:xyz(b.getPosition()),localPosition:xyz(b.getLocalPosition()),worldScale:xyz(b.getWorldTransform().getScale()),
    worldRotation:quat(b.getRotation()),localRotation:quat(b.getLocalRotation())};})};
  const digits=['Thumb','Index','Middle','Ring','Pinky'].map((name,i)=>Array.from({length:family==='legacy'?4:3},(_,j)=>skeleton.findByName(family==='legacy'?'mixamorig:RightHand'+name+(j+1):'finger'+(i+1)+'-'+(j+1)+'.R')).filter(Boolean));
  if(digits.some(d=>d.length<3))throw Error('Missing real finger chain');
  const fingerPoints=digits.map(d=>d.map(b=>b.getPosition().clone()));
  // Use only segments between real joints. CAS has no serialized distal tip;
  // extrapolating one would not establish actual skin or bone-tail contact.
  const fingerIntersections=fingerCrossings(fingerPoints.map(d=>d.map(local)),spoonFaces);
  const handleA=mi.node.getWorldTransform().transformPoint(new pc.Vec3(.13,.0144,0)),handleB=mi.node.getWorldTransform().transformPoint(new pc.Vec3(.33279842138290405,.0144,0));
  const handle=mi.node.getWorldTransform().transformPoint(new pc.Vec3(.28,.0144,0)),shaft=handleB.clone().sub(handleA).normalize();
  const bends=fingerPoints.slice(1).map(d=>Math.acos(Math.max(-1,Math.min(1,d[1].clone().sub(d[0]).normalize().dot(d[2].clone().sub(d[1]).normalize()))))*180/Math.PI);
  const fingerDistances=fingerPoints.map(d=>Math.min(...d.slice(1).map((p,i)=>distSegments(d[i],p,handleA,handleB))));
  const across=fingerPoints[1][0].clone().sub(fingerPoints[4][0]).normalize();
  const palmAlignment=Math.abs(across.dot(shaft));
  // Both vectors use actual world joints, independently of planned targets.
  const palmForward=fingerPoints.slice(1).reduce((sum,d)=>sum.add(d[0]),new pc.Vec3()).mulScalar(.25).sub(arms[0].wrist);
  palmForward.sub(across.clone().mulScalar(palmForward.dot(across)));
  const forearm=arms[0].wrist.clone().sub(arms[0].elbow),wristDenominator=forearm.length()*palmForward.length();
  const wristAngle=wristDenominator>1e-12?Math.acos(Math.max(-1,Math.min(1,forearm.dot(palmForward)/wristDenominator)))*180/Math.PI:null;
  const jointPoints=[...arms.flatMap(a=>[a.shoulder,a.elbow,a.wrist]),...fingerPoints.flat(),...['R','L'].map(s=>joint(s,'foot'))];
  if(jointPoints.some(p=>![p.x,p.y,p.z].every(Number.isFinite)))throw Error('Nonfinite actual joints');
  const nativeTerminalSkin=family==='legacy'?readNativeTerminal(nativeModel,spoonFaces.map(face=>face.map(p=>fixture.getWorldTransform().transformPoint(p))),mi,surfaceCrossings):null;
  return {...state,ready:true,family,meshCounts:[stoveFaces.length,potFaces.length,spoonFaces.length],
   pot:{center:xyz(center),scale:xyz(scale),bottom,rim,cavity:top(center.x,center.z,potFaces),support:supportCache},
   contact:{stoveGap,potGap,intersections,bowlInside:bowl.filter(inside).length,bowlCount:bowl.length,centerInside:inside(bowlCenter),dipped:dipped.length,bowlCenter:xyz(bowlCenter),scale:xyz(mi.node.getWorldTransform().getScale())},
   grip:{bends,fingerDistances,palmAlignment,wristAngle,handle:xyz(handle),fingers:fingerPoints.map(d=>d.map(xyz)),intersections:fingerIntersections,jointCounts:digits.map(d=>d.length),distalTipObserved:family==='legacy'},
   arms:arms.map(a=>({side:a.side,shoulder:xyz(local(a.shoulder)),elbow:xyz(local(a.elbow)),wrist:xyz(local(a.wrist)),elbowSide:side(a.elbow),wristSide:side(a.wrist)})),
   upperArm,armFrames,forearmGap:distSegments(arms[0].elbow,arms[0].wrist,arms[1].elbow,arms[1].wrist),
   nativeTerminalSkin,
   freeze:[...jointPoints.flatMap(xyz),...armFrames.bones.flatMap(b=>[...b.worldRotation,...b.localRotation]),...xyz(handle),...xyz(bowlCenter),...(nativeTerminalSkin?.digits.flatMap(cap=>cap.world.flat())||[]),...(nativeTerminalSkin?.palm.world.flat()||[]),...(nativeTerminalSkin?.ring.world.flat()||[]),...(nativeTerminalSkin?.fingerSurfaces.flatMap(surface=>surface.world.flat())||[])],diagnostic:window.__CopperCookLive?.()??null};
 };
}'''

CLOSEUP=r'''async ({fixtureId,yaw})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication(),s=__CopperCookProbe();
 if(!s.ready||!s.paused||!s.grip.handle.every(Number.isFinite))throw Error('Grip closeup requires a ready paused actor');
 const fixture=app.root.findByName('F2 purchased / '+fixtureId),camera=app.root.findByName('Camera');
 if(!fixture||!camera?.camera)throw Error('Missing actual fixture or game camera');
 const target=new pc.Vec3(...s.grip.handle),y=yaw*Math.PI/180,p=20*Math.PI/180;
 const direction=new pc.Vec3(Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p));
 const offset=fixture.getWorldTransform().transformVector(direction).normalize().mulScalar(.75);
 // Camera-only evidence view. Actor, hand, props, lighting and effects stay live.
 camera.setPosition(target.clone().add(offset));camera.lookAt(target);
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 const actual=camera.getPosition(),rect=app.graphicsDevice.canvas.getBoundingClientRect();
 const screen=p=>{const v=camera.camera.worldToScreen(new pc.Vec3(...p));return [v.x+rect.left,v.y+rect.top,v.z];};
 const terminalCaps=[...(s.nativeTerminalSkin?.digits||[]),...(s.nativeTerminalSkin?.ring?[s.nativeTerminalSkin.ring]:[])].map(cap=>{
  const points=cap.world.map(screen);
  return {digit:cap.digit,vertexCount:cap.vertexCount,centroidWorld:cap.centroidWorld,extremeWorld:cap.extremeWorld,
   centroidScreenCss:screen(cap.centroidWorld),extremeScreenCss:screen(cap.extremeWorld),
   boundsScreenCss:{min:[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...points.map(p=>p[i])))}};
 });
 return {localYaw:yaw,pitch:20,distance:.75,target:s.grip.handle,camera:[actual.x,actual.y,actual.z],minutes:s.minutes,terminalCaps,
  projection:{fov:camera.camera.fov,horizontalFov:camera.camera.horizontalFov,aspectRatio:camera.camera.aspectRatio,mode:camera.camera.projection,
   viewport:{width:innerWidth,height:innerHeight,devicePixelRatio},canvas:{x:rect.left,y:rect.top,width:rect.width,height:rect.height},
   drawingBuffer:{width:app.graphicsDevice.width,height:app.graphicsDevice.height}}};
}'''

# Owner feedback requires shoulder/elbow/torso context, not another hand crop.
# Camera reads are held-pose evidence only; they do not enter pose extrema,
# qualified native-animation counts, or the sampled stirring/completion cycles.
ARM_VIEW_ANGLES=(('front',0),('right-three-quarter',-70))
ARM_VIEW=r'''async ({fixtureId,yaw})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication(),s=__CopperCookProbe();
 if(!s.ready||!s.paused||s.fixtureId!==fixtureId)throw Error('Arm view requires the ready paused fixture actor');
 if(window.__CopperArmViewFinish)throw Error('Previous arm capture was not finished');
 const fixture=app.root.findByName('F2 purchased / '+fixtureId),camera=app.root.findByName('Camera');
 if(!fixture||!camera?.camera)throw Error('Missing actual fixture or game camera for arm view');
 const world=p=>fixture.getWorldTransform().transformPoint(new pc.Vec3(...p)),xyz=p=>[p.x,p.y,p.z];
 const right=s.arms.find(a=>a.side==='R'),left=s.arms.find(a=>a.side==='L');
 if(!right||!left)throw Error('Missing actual arm joints for medium view');
 const points=[['rightShoulder',world(right.shoulder)],['leftShoulder',world(left.shoulder)],['rightElbow',world(right.elbow)],['rightWrist',world(right.wrist)]];
 const handPoints=s.grip.fingers.flatMap((digit,i)=>digit.map((p,j)=>['finger'+i+'-'+j,new pc.Vec3(...p)]));
 if([...points,...handPoints].some(([,p])=>!xyz(p).every(Number.isFinite)))throw Error('Nonfinite actual arm-view target joints');
 // Actual world shoulders and working wrist define the upper-body composition.
 // Fixture +Z faces the actor; negative local yaw moves to the working right side.
 const target=points[0][1].clone().add(points[1][1]).add(points[3][1]).mulScalar(1/3);
 let distance=1.9;const pitch=12,y=yaw*Math.PI/180,p=pitch*Math.PI/180;
 const direction=new pc.Vec3(Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p));
 const viewing=fixture.getWorldTransform().transformVector(direction).normalize();
 // Analytic camera-only fit includes actual fingers as well as shoulder/elbow.
 // Front retains the former composition when 1.9m fits. No actor-specific camera.
 const canvasRect=app.graphicsDevice.canvas.getBoundingClientRect(),aspect=camera.camera.aspectRatio;
 const half=Math.tan(camera.camera.fov*Math.PI/360),tanX=camera.camera.horizontalFov?half:half*aspect,tanY=camera.camera.horizontalFov?half/aspect:half;
 const margin=24,usableX=1-2*margin/canvasRect.width,usableY=1-2*margin/canvasRect.height;
 if(![tanX,tanY,usableX,usableY].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid actual arm-view projection');
 const viewRight=new pc.Vec3().cross(new pc.Vec3(0,1,0),viewing).normalize(),viewUp=new pc.Vec3().cross(viewing,viewRight).normalize();
 const required=[...points,...handPoints].map(([,point])=>{const delta=point.clone().sub(target),near=delta.dot(viewing);
  return Math.max(near+Math.abs(delta.dot(viewRight))/(tanX*usableX),near+Math.abs(delta.dot(viewUp))/(tanY*usableY));});
 let requiredDistance=Math.max(...required)+.02;distance=Math.max(1.9,Math.ceil(requiredDistance/.05)*.05);
 let recenter=null;
 if(distance>3.2){
  // The original shoulder-weighted target can waste half of a side view.
  // Only an overflowing view is recentered; accepted views keep their target.
  const originalTarget=xyz(target),initialRequiredDistance=requiredDistance;
  const spans=[...points,...handPoints].map(([,point])=>{const delta=point.clone().sub(target);return [delta.dot(viewRight),delta.dot(viewUp)];});
  const rightShift=(Math.min(...spans.map(p=>p[0]))+Math.max(...spans.map(p=>p[0])))/2;
  const upShift=(Math.min(...spans.map(p=>p[1]))+Math.max(...spans.map(p=>p[1])))/2;
  target.add(viewRight.clone().mulScalar(rightShift)).add(viewUp.clone().mulScalar(upShift));
  const reframed=[...points,...handPoints].map(([,point])=>{const delta=point.clone().sub(target),near=delta.dot(viewing);
   return Math.max(near+Math.abs(delta.dot(viewRight))/(tanX*usableX),near+Math.abs(delta.dot(viewUp))/(tanY*usableY));});
  requiredDistance=Math.max(...reframed)+.02;distance=Math.max(1.9,Math.ceil(requiredDistance/.05)*.05);
  recenter={method:'overflow-only projected-bounds midpoint',originalTarget,initialRequiredDistance,rightShift,upShift};
 }
 if(distance>3.2)throw Error('Complete cooking arm exceeds bounded evidence camera');
 const composition={method:'actual shoulder/elbow/wrist/finger perspective fit',minimumDistance:1.9,maximumDistance:3.2,marginPixels:margin,requiredDistance,sourcePointCount:points.length+handPoints.length,recenter};
 const offset=viewing.clone().mulScalar(distance);
 const snapshot=v=>({ready:v.ready,paused:v.paused,minutes:v.minutes,
  position:JSON.parse(JSON.stringify(v.position)),action:JSON.parse(JSON.stringify(v.action)),freezeLength:v.freeze.length});
 const before=snapshot(s),frozen=s.freeze.slice();
 // This QA closure retains copies only. Nothing writes actor, rig, props, light,
 // animation, time or pause state. Finish runs AFTER the PNG has been captured.
 window.__CopperArmViewFinish=()=>{
  try{
   const after=__CopperCookProbe(),valid=Array.isArray(after.freeze)&&frozen.length===after.freeze.length&&frozen.every(Number.isFinite)&&after.freeze.every(Number.isFinite);
   let maxFreezeDelta=0;if(valid)for(let i=0;i<frozen.length;i++)maxFreezeDelta=Math.max(maxFreezeDelta,Math.abs(frozen[i]-after.freeze[i]));
   return {before,after:after.ready?snapshot(after):{ready:after.ready,paused:after.paused,minutes:after.minutes},freezeFinite:valid,maxFreezeDelta:valid?maxFreezeDelta:null};
  }finally{delete window.__CopperArmViewFinish;}
 };
 camera.setPosition(target.clone().add(offset));camera.lookAt(target);
 // RAF alone can advance without rendering when autoRender is disabled.
 // Request two real engine frames; defer to the next RAF after each postrender
 // so tick has cleared renderNextFrame before the following request.
 const frameBefore=app.frame;let observedPostrenders=0;
 for(let i=0;i<2;i++)await new Promise(resolve=>{
  app.once('postrender',()=>{observedPostrenders++;requestAnimationFrame(resolve)});
  app.renderNextFrame=true;
 });
 const renderProof={requestedFrames:2,observedPostrenders,frameBefore,frameAfter:app.frame,autoRender:app.autoRender};
 const actual=camera.getPosition().clone(),rect=app.graphicsDevice.canvas.getBoundingClientRect();
 const project=([name,point])=>{
  const q=camera.camera.worldToScreen(point),depth=point.clone().sub(actual).dot(camera.forward);
  return {name,world:xyz(point),screenCss:[q.x+rect.left,q.y+rect.top],depth,
   withinCanvas:depth>0&&q.x>=12&&q.y>=12&&q.x<=rect.width-12&&q.y<=rect.height-12};
 };
 const projected=points.map(project),handJoints=handPoints.map(project);
 return {cameraOnly:true,renderProof,readPurpose:'paused upper-arm visual evidence; excluded from qualified pose counts',
  localYaw:yaw,pitch,distance,target:xyz(target),camera:xyz(actual),actualDistance:actual.distance(target),joints:projected,handJoints,composition,
  projection:{fov:camera.camera.fov,horizontalFov:camera.camera.horizontalFov,aspectRatio:camera.camera.aspectRatio,mode:camera.camera.projection,
   viewport:{width:innerWidth,height:innerHeight,devicePixelRatio},canvas:{x:rect.left,y:rect.top,width:rect.width,height:rect.height},
   drawingBuffer:{width:app.graphicsDevice.width,height:app.graphicsDevice.height}}};
}'''

def qualify_arm_view(receipt,label):
 before=receipt.get('before') or {};after=receipt.get('after') or {};joints=receipt.get('joints') or [];render=receipt.get('renderProof') or {}
 assert render.get('requestedFrames')==render.get('observedPostrenders')==2 and all(type(render.get(k)) is int for k in ('frameBefore','frameAfter')) and render['frameAfter']>=render['frameBefore'],(label,'arm view lacks real rendered frames',receipt)
 assert receipt.get('cameraOnly') is True and before.get('ready') is True and after.get('ready') is True and before.get('paused') is True and after.get('paused') is True,(label,'arm view actor not ready/paused',receipt)
 assert before.get('minutes')==after.get('minutes') and before.get('position')==after.get('position') and before.get('action')==after.get('action'),(label,'arm view changed simulation state',before,after)
 assert before.get('freezeLength',0)>0 and before['freezeLength']==after.get('freezeLength') and receipt.get('freezeFinite') is True and isinstance(receipt.get('maxFreezeDelta'),(int,float)) and math.isfinite(receipt['maxFreezeDelta']) and receipt['maxFreezeDelta']<.002,(label,'arm view changed actual frozen pose/props',receipt)
 assert len(joints)==4 and {j.get('name') for j in joints}=={'rightShoulder','leftShoulder','rightElbow','rightWrist'} and all(finite_xyz(j.get('world')) for j in joints),(label,'arm view missing actual shoulder/elbow/wrist',receipt)
 assert all(len(j.get('screenCss',[]))==2 and all(isinstance(v,(int,float)) and math.isfinite(v) for v in j['screenCss']) and j.get('withinCanvas') is True for j in joints),(label,'arm view crops required upper-body joints',receipt)
 assert receipt.get('localYaw') in (0,-70) and receipt.get('pitch')==12 and 1.9<=receipt.get('distance',0)<=3.2 and abs(receipt.get('actualDistance',0)-receipt['distance'])<.002,(label,'medium arm camera pose changed',receipt)
 hand=receipt.get('handJoints') or [];composition=receipt.get('composition') or {}
 assert len(hand) in (15,20) and len({j.get('name') for j in hand})==len(hand) and all(finite_xyz(j.get('world')) and len(j.get('screenCss',[]))==2 and all(type(v) in (int,float) and math.isfinite(v) for v in j['screenCss']) and j.get('withinCanvas') is True for j in hand),(label,'arm view crops actual finger joints',receipt)
 assert composition.get('method')=='actual shoulder/elbow/wrist/finger perspective fit' and composition.get('minimumDistance')==1.9 and composition.get('maximumDistance')==3.2 and composition.get('marginPixels')==24 and composition.get('sourcePointCount')==len(joints)+len(hand) and type(composition.get('requiredDistance')) in (int,float) and math.isfinite(composition['requiredDistance']) and receipt['distance']>=composition['requiredDistance']-1e-6,(label,'invalid whole-arm camera fit receipt',receipt)

def actual_thumb_bend(s):
 points=s['grip']['fingers'][0][:3]
 assert len(points)==3,('missing actual thumb joints',points)
 first=[b-a for a,b in zip(points[0],points[1])]
 second=[c-b for b,c in zip(points[1],points[2])]
 denominator=math.hypot(*first)*math.hypot(*second)
 assert math.isfinite(denominator) and denominator>1e-12,('degenerate actual thumb segments',points)
 cosine=sum(a*b for a,b in zip(first,second))/denominator
 return math.degrees(math.acos(max(-1,min(1,cosine))))

def finite_xyz(value):
 return isinstance(value,list) and len(value)==3 and all(isinstance(v,(int,float)) and math.isfinite(v) for v in value)

def qualify_native_terminal(s,label):
 if s.get('family')!='legacy':return
 skin=s.get('nativeTerminalSkin') or {}
 assert skin.get('ready') is True,(label,'native terminal skin unavailable',skin)
 shaft=skin.get('shaft') or {};radius=shaft.get('halfWidth')
 assert isinstance(radius,(int,float)) and math.isfinite(radius) and radius>0,(label,'invalid measured shaft half-width',shaft)
 digits=skin.get('digits') or []
 assert len(digits)==2 and {d.get('digit') for d in digits}=={'Thumb','Pinky'},(label,'missing native terminal caps',skin)
 for cap in digits:
  assert cap.get('vertexCount',0)>=4 and len(cap.get('world',[]))==cap['vertexCount'] and all(finite_xyz(p) for p in cap['world']),(label,'invalid actual terminal vertices',cap)
  assert finite_xyz(cap.get('centroidWorld')) and finite_xyz(cap.get('thirdWorld')),(label,'invalid terminal centroid/joint',cap)
  gap=cap.get('toolSeparation') or {};third_gap=cap.get('thirdToolSeparation')
  values=[gap.get('min'),gap.get('max'),gap.get('centroid'),third_gap]
  assert all(isinstance(v,(int,float)) and math.isfinite(v) and v>=0 for v in values),(label,'invalid actual terminal distances',cap)
  # A source-sized enclosure proxy. The real distal skin must approach the
  # actual tool and must not retreat by more than one shaft half-width from
  # its terminal joint. It is not a claim of skin contact or full collision.
  assert gap['min']<=radius,(label,'native terminal cap misses handle envelope',cap['digit'],radius,cap)
  assert gap['centroid']-third_gap<=radius,(label,'native terminal skin extends away from handle',cap['digit'],radius,cap)

def native_terminal_report(states):
 if states[0].get('family')!='legacy':return None
 skins=[s['nativeTerminalSkin'] for s in states]
 result={'scope':'native Thumb/Pinky source-selected distal caps; enclosure proxy only','shaftHalfWidthRange':[min(s['shaft']['halfWidth'] for s in skins),max(s['shaft']['halfWidth'] for s in skins)],'digits':[]}
 for digit in ('Thumb','Pinky'):
  caps=[next(c for c in s['digits'] if c['digit']==digit) for s in skins]
  palette=[c['paletteCentroidDelta'] for c in caps if c.get('paletteCentroidDelta') is not None]
  result['digits'].append({'digit':digit,'vertexCounts':sorted({c['vertexCount'] for c in caps}),
   'maxCapMinToolGap':max(c['toolSeparation']['min'] for c in caps),
   'maxCentroidRetreat':max(c['toolSeparation']['centroid']-c['thirdToolSeparation'] for c in caps),
   'maxPaletteCentroidDelta':max(palette) if palette else None})
 return result

def qualify_native_palm(s,label):
 if s.get('family')!='legacy':return
 palm=(s.get('nativeTerminalSkin') or {}).get('palm') or {}
 assert palm.get('ready') is True and palm.get('faceCount',0)>0,(label,'native palm skin unavailable',palm)
 assert palm.get('selection')=={'allVerticesMinimumRightHandWeight':.8,'fullOriginalSkinWeights':True},(label,'native palm source selection changed',palm)
 assert len(palm.get('world',[]))==palm.get('vertexCount') and all(finite_xyz(p) for p in palm['world']),(label,'invalid actual palm vertices',palm)
 assert len(palm.get('faces',[]))==palm['faceCount'],(label,'missing actual palm faces',palm)
 crossing=palm.get('intersections') or {};overlap=palm.get('overlap') or {}
 assert crossing.get('testedPairs')==palm['faceCount']*56*3*2 and crossing.get('count')==0,(label,'actual native palm crosses spoon surface',crossing)
 assert overlap.get('shaftFaces')==12 and overlap.get('boundaryEpsilon')==1e-6 and overlap.get('areaEpsilon')==1e-14,(label,'actual shaft overlap probe changed',overlap)
 assert overlap.get('overlappingFaceCount')==0 and overlap.get('insideVertexOccurrences')==0 and overlap.get('skinAreaInsideShaft')==0,(label,'actual native palm skin lies inside shaft',overlap)

def native_palm_report(states):
 if states[0].get('family')!='legacy':return None
 palms=[s['nativeTerminalSkin']['palm'] for s in states]
 palette=[p['paletteCentroidDelta'] for p in palms if p.get('paletteCentroidDelta') is not None]
 return {'scope':'source-selected palm faces with all vertices RightHand weight >=0.8; full four-weight skin',
  'faceCounts':sorted({p['faceCount'] for p in palms}),'vertexCounts':sorted({p['vertexCount'] for p in palms}),
  'maxCrossings':max(p['intersections']['count'] for p in palms),'maxOverlappingFaceCount':max(p['overlap']['overlappingFaceCount'] for p in palms),
  'maxSkinAreaInsideShaft':max(p['overlap']['skinAreaInsideShaft'] for p in palms),
  'maxObservedVertexDepth':max(p['overlap']['maxObservedVertexDepth'] for p in palms),
  'maxPaletteCentroidDelta':max(palette) if palette else None,'completeSkinCollisionProof':False}

def qualify_native_ring(s,label):
 if s.get('family')!='legacy':return
 skin=s.get('nativeTerminalSkin') or {};cap=skin.get('ring') or {};radius=(skin.get('shaft') or {}).get('halfWidth')
 assert cap.get('digit')=='Ring' and cap.get('selection')=={'terminalWeightMin':.8,'distalFraction':.8},(label,'native Ring skin cap unavailable',cap)
 assert cap.get('vertexCount',0)>=4 and len(cap.get('world',[]))==cap['vertexCount'] and all(finite_xyz(p) for p in cap['world']),(label,'invalid actual Ring vertices',cap)
 assert finite_xyz(cap.get('centroidWorld')) and finite_xyz(cap.get('thirdWorld')),(label,'invalid actual Ring centroid/joint',cap)
 gap=cap.get('toolSeparation') or {};third_gap=cap.get('thirdToolSeparation')
 assert all(isinstance(v,(int,float)) and math.isfinite(v) and v>=0 for v in [gap.get('min'),gap.get('max'),gap.get('centroid'),third_gap]),(label,'invalid actual Ring distances',cap)
 # Same measured-shaft envelope as Thumb/Pinky; the existing gate is intact.
 assert gap['min']<=radius,(label,'native Ring cap misses handle envelope',radius,cap)
 assert gap['centroid']-third_gap<=radius,(label,'native Ring skin extends away from handle',radius,cap)

def qualify_native_ring_contact(s,label):
 if s.get('family')!='legacy':return
 patch=(s.get('nativeTerminalSkin') or {}).get('ringContact') or {}
 assert patch.get('ready') is True and patch.get('selection')=={'terminalWeightMin':.8,'distalFraction':.8,'linearSourceScalarClipping':True,'fullOriginalSkinWeights':True},(label,'Ring contact source patch unavailable',patch)
 triangles=patch.get('worldTriangles') or [];sources=patch.get('sources') or [];count=patch.get('patchTriangleCount')
 assert isinstance(count,int) and count>0 and len(triangles)==len(sources)==count and all(len(t)==3 and all(finite_xyz(p) for p in t) for t in triangles),(label,'invalid actual Ring contact triangles',patch)
 assert patch.get('sourceFaceCount',0)>0 and patch.get('shaftFaceCount')==12 and patch.get('testedTrianglePairs')==count*12,(label,'incomplete Ring/shaft contact pairs',patch)
 shaft=patch.get('shaftWorldTriangles') or []
 assert len(shaft)==12 and all(len(t)==3 and all(finite_xyz(p) for p in t) for t in shaft),(label,'invalid Ring contact shaft geometry',patch)
 gap=patch.get('minimumSurfaceGap')
 assert isinstance(gap,(int,float)) and math.isfinite(gap) and gap>=0,(label,'nonfinite Ring surface distance',patch)
 assert isinstance(patch.get('closestPatchTriangle'),int) and 0<=patch['closestPatchTriangle']<count and isinstance(patch.get('closestShaftTriangle'),int) and 0<=patch['closestShaftTriangle']<12,(label,'invalid closest Ring contact pair',patch)
 # R8 is bounded to the measured short-thumb native source profile. Alex and
 # CAS retain their admitted R7 fits. A fixed 1 mm surface-gap allowance checks
 # visually closed approach; it is not literal physical touch or penetration.
 calibration=(s.get('diagnostic') or {}).get('planned',{}).get('palmCalibration') or {}
 values=[calibration.get(k) for k in ('baseForward','upper','lower')]
 assert all(isinstance(v,(int,float)) and math.isfinite(v) for v in values) and values[1]>0 and values[2]>0,(label,'missing measured Ring contact profile',calibration)
 short=-values[0]>values[1]+values[2]
 assert isinstance(calibration.get('shortThumb'),bool) and calibration['shortThumb']==short,(label,'Ring contact profile mismatch',calibration)
 if short:assert gap<=.001,(label,'short-native Ring distal patch remains visibly open',gap,.001,patch)

def native_ring_contact_report(states):
 if states[0].get('family')!='legacy':return None
 patches=[s['nativeTerminalSkin']['ringContact'] for s in states]
 short=states[0]['diagnostic']['planned']['palmCalibration']['shortThumb']
 return {'scope':'source-defined actual native Ring distal triangle patch; barycentric clipping of full four-weight skin',
  'shortNativeContactRequired':short,'maximumAllowedSurfaceGap':.001 if short else None,
  'maxMinimumSurfaceGap':max(p['minimumSurfaceGap'] for p in patches),
  'patchTriangleCounts':sorted({p['patchTriangleCount'] for p in patches}),'sourceFaceCounts':sorted({p['sourceFaceCount'] for p in patches}),
  'physicalTouchClaimed':False}

def native_ring_report(states):
 if states[0].get('family')!='legacy':return None
 caps=[s['nativeTerminalSkin']['ring'] for s in states]
 palette=[c['paletteCentroidDelta'] for c in caps if c.get('paletteCentroidDelta') is not None]
 return {'scope':'source-selected actual native Ring distal cap; enclosure proxy only','vertexCounts':sorted({c['vertexCount'] for c in caps}),
  'maxCapMinToolGap':max(c['toolSeparation']['min'] for c in caps),
  'maxCentroidRetreat':max(c['toolSeparation']['centroid']-c['thirdToolSeparation'] for c in caps),
  'maxPaletteCentroidDelta':max(palette) if palette else None}

def qualify_native_finger_surfaces(s,label):
 if s.get('family')!='legacy':return
 surfaces=(s.get('nativeTerminalSkin') or {}).get('fingerSurfaces') or []
 assert len(surfaces)==3 and {p.get('digit') for p in surfaces}=={'Index','Middle','Ring'},(label,'affected native finger surfaces unavailable',surfaces)
 for surface in surfaces:
  digit=surface['digit']
  assert surface.get('ready') is True and surface.get('faceCount',0)>0 and surface.get('selection')=={'anyVertexMinimumDigitChainWeight':.5,'fullOriginalSkinWeights':True},(label,'native finger surface selector changed',digit,surface)
  assert len(surface.get('world',[]))==surface.get('vertexCount') and all(finite_xyz(p) for p in surface['world']) and len(surface.get('faces',[]))==surface['faceCount'],(label,'invalid actual native finger skin',digit,surface)
  crossing=surface.get('intersections') or {};overlap=surface.get('overlap') or {}
  assert crossing.get('testedPairs')==surface['faceCount']*56*3*2 and crossing.get('count')==0,(label,'actual native finger skin crosses spoon surface',digit,crossing)
  assert overlap.get('shaftFaces')==12 and overlap.get('boundaryEpsilon')==1e-6 and overlap.get('areaEpsilon')==1e-14,(label,'actual finger shaft probe changed',digit,overlap)
  assert overlap.get('overlappingFaceCount')==0 and overlap.get('insideVertexOccurrences')==0 and overlap.get('skinAreaInsideShaft')==0,(label,'actual native finger skin lies inside shaft',digit,overlap)

def native_finger_surfaces_report(states):
 if states[0].get('family')!='legacy':return None
 result=[]
 for digit in ('Index','Middle','Ring'):
  surfaces=[next(p for p in s['nativeTerminalSkin']['fingerSurfaces'] if p['digit']==digit) for s in states]
  palette=[p['paletteCentroidDelta'] for p in surfaces if p.get('paletteCentroidDelta') is not None]
  result.append({'digit':digit,'faceCounts':sorted({p['faceCount'] for p in surfaces}),'vertexCounts':sorted({p['vertexCount'] for p in surfaces}),
   'maxCrossings':max(p['intersections']['count'] for p in surfaces),'maxOverlappingFaceCount':max(p['overlap']['overlappingFaceCount'] for p in surfaces),
   'maxSkinAreaInsideShaft':max(p['overlap']['skinAreaInsideShaft'] for p in surfaces),'maxPaletteCentroidDelta':max(palette) if palette else None})
 return {'scope':'source-selected Index/Middle/Ring skin; full four-weight sampling; shared geometry and vertex cache','digits':result,'completeSkinCollisionProof':False}

def qualify_native_animation(s,label):
 if s.get('family')!='legacy':return
 expected=NATIVE_COOK_BASES.get(s.get('who'));anim=s.get('nativeAnim')
 assert expected is not None and isinstance(anim,dict),(label,'missing actual native animation state',anim)
 assert anim.get('activeState')==expected[0],(label,'native cooking base clip changed',expected,anim)
 values=[anim.get(k) for k in ('currentTime','duration','speed')]
 assert all(type(v) in (int,float) and math.isfinite(v) for v in values),(label,'nonfinite actual native animation state',anim)
 assert abs(anim['currentTime'])<=1e-7 and anim['speed']==0,(label,'native cooking base clock advanced',anim)
 assert abs(anim['duration']-expected[1])<=1e-6,(label,'native cooking source duration changed',expected,anim)
 assert anim.get('playing') is True and anim.get('transitioning') is False and anim.get('transitionProgress') is None,(label,'native cooking base is not evaluated without blending',anim)

def native_animation_report(states):
 native=[s['nativeAnim'] for s in states if s.get('family')=='legacy']
 if not native:return None
 return {'scope':'actual native model Anim/baseLayer; every qualified read',
  'qualifiedReads':len(native),'states':sorted({a['activeState'] for a in native}),
  'sourceDurations':sorted({a['duration'] for a in native}),'maxAbsCurrentTime':max(abs(a['currentTime']) for a in native),
  'speedRange':[min(a['speed'] for a in native),max(a['speed'] for a in native)],
  'allPlaying':all(a['playing'] is True for a in native),'transitioningReads':sum(a['transitioning'] is True for a in native)}

def completion_summary_state(s):
 # Keep all qualified late-read metrics, without retaining their large skin arrays.
 # Existing report functions consume these actual values unchanged.
 skin=s['nativeTerminalSkin']
 cap=lambda c:{k:c[k] for k in ('digit','vertexCount','toolSeparation','thirdToolSeparation','paletteCentroidDelta')}
 surface=lambda f:{k:f[k] for k in ('faceCount','vertexCount','intersections','overlap','paletteCentroidDelta')}
 return {'family':s['family'],'sku':s['sku'],'action':s['action'],'nativeAnim':s['nativeAnim'],
  'forearmGap':s['forearmGap'],'arms':s['arms'],'upperArm':s['upperArm'],'armFrames':s['armFrames'],'grip':s['grip'],'pot':{'support':s['pot']['support']},
  'diagnostic':{'planned':{'stance':s['diagnostic']['planned']['stance'],'palmCalibration':s['diagnostic']['planned']['palmCalibration'],'armSource':s['diagnostic']['planned']['armSource']}},
  'nativeTerminalSkin':{'shaft':{'halfWidth':skin['shaft']['halfWidth']},'digits':[cap(c) for c in skin['digits']],
   'palm':surface(skin['palm']),'ring':cap(skin['ring']),
   'ringContact':{k:skin['ringContact'][k] for k in ('minimumSurfaceGap','patchTriangleCount','sourceFaceCount')},
   'fingerSurfaces':[{'digit':f['digit'],**surface(f)} for f in skin['fingerSurfaces']]}}

def retain_late_sample(samples,state):
 # Preserve actual first/last elapsed values; deterministically thin only the
 # interior when the raw evidence reaches its bound. Every read is qualified.
 if len(samples)>1 and samples[-1]['action']['elapsed']==state['action']['elapsed']:samples[-1]=state
 else:samples.append(state)
 if len(samples)>LATE_RAW_SAMPLE_LIMIT:samples[1:-1]=samples[1:-1:2]

def qualify_native_stance(s,label):
 if s['family']!='legacy':return
 stance=s['diagnostic']['planned'].get('stance') or {}
 assert stance.get('applied') is True,(label,'native stance not applied',stance)
 assert all(finite_xyz(stance.get(key)) for key in ('beforeLocal','afterLocal','beforeWorld','afterWorld','worldDelta')),(label,'invalid native stance vectors',stance)
 actual_local=s.get('nativeModelLocalPosition');actual_world=s.get('nativeModelWorldPosition')
 assert finite_xyz(actual_local) and finite_xyz(actual_world),(label,'missing actual native model position',s)
 assert math.dist(actual_local,stance['afterLocal'])<.0002 and math.dist(actual_world,stance['afterWorld'])<.0002,(label,'native stance does not match model',actual_local,actual_world,stance)
 shift=stance.get('worldShift');delta=[a-b for a,b in zip(actual_world,stance['beforeWorld'])]
 assert isinstance(shift,(int,float)) and math.isfinite(shift) and 0<=shift<=.15,(label,'native stance shift limit',stance)
 assert math.hypot(*delta)<=.15 and abs(delta[1])<.0002,(label,'actual native stance is not bounded horizontal motion',delta,stance)
 assert math.dist(delta,stance['worldDelta'])<.0002 and abs(math.hypot(*delta)-shift)<.0002,(label,'native stance delta receipt differs from model',delta,stance)

def assert_native_stance_restored(s,cold,label):
 if cold['family']!='legacy':return
 before=cold['diagnostic']['planned']['stance']['beforeLocal'];actual=s.get('nativeModelLocalPosition')
 assert finite_xyz(actual) and math.dist(actual,before)<.0002,(label,'native model stance not restored',actual,before)

def qualify_modern_support(receipt,label,triangles=2794):
 assert isinstance(receipt,dict) and receipt.get('kind')=='modern-exact-bottom' and receipt.get('validInput') is True,(label,'modern exact contact unavailable',receipt)
 assert receipt.get('ok') is True and receipt.get('reasons')==[],(label,'modern actual pot contact failed',receipt)
 meshes=receipt.get('meshes') or {};crossings=receipt.get('crossings') or {};ordering=receipt.get('ordering') or {};support=receipt.get('support') or {}
 assert meshes.get('stoveTriangles')==triangles and meshes.get('potTriangles')==228,(label,'modern contact geometry changed',meshes)
 assert crossings.get('potIntoStove')==0 and crossings.get('stoveIntoPot')==0 and crossings.get('total')==0,(label,'modern actual surfaces cross',crossings)
 assert ordering.get('pairs',0)>0 and ordering.get('vertices',0)>0 and ordering.get('penetrating')==0,(label,'modern pot bottom penetrates stove',ordering)
 assert support.get('bottomTriangles',0)>0 and support.get('baseArea',0)>0 and support.get('nearCount',0)>=3,(label,'modern measured bottom support missing',support)
 gap=support.get('maxNearGap')
 assert isinstance(gap,(int,float)) and math.isfinite(gap) and 0<=gap<=.001,(label,'modern supports miss unchanged pot bottom',gap,support)
 assert support.get('axisInside') is True and support.get('distributed') is True and support.get('hullArea',0)>0 and support.get('coverage',0)>=.10,(label,'modern supports do not contain pot axis',support)

def modern_support_report(states):
 if FIXTURE_PROFILES[states[0]['sku']].get('contact')!='exact-bottom':return None
 receipts=[s['pot']['support'] for s in states]
 return {'scope':'actual indexed stove/pot surfaces and exact projected bottom contact hull; fixture-local metres',
  'maxCrossings':max(r['crossings']['total'] for r in receipts),
  'maxPenetrating':max(r['ordering']['penetrating'] for r in receipts),
  'maxNearGap':max(r['support']['maxNearGap'] for r in receipts),
  'minNearCount':min(r['support']['nearCount'] for r in receipts),
  'minHullCoverage':min(r['support']['coverage'] for r in receipts),
  'allAxisInside':all(r['support']['axisInside'] for r in receipts),
  'allDistributed':all(r['support']['distributed'] for r in receipts)}

def qualify_upper_arm(s,label):
 upper=s.get('upperArm') or {};keys=('inward','forward','angle','upperLength')
 assert upper.get('scope')=='posture proxy, not torso skin clearance' and upper.get('source')=='actual rendered shoulder/elbow joints' and all(type(upper.get(k)) in (int,float) and math.isfinite(upper[k]) for k in keys) and upper['upperLength']>0,(label,'missing/nonfinite actual upper-arm posture',upper)
 # Recompute from the separately serialized actual fixture-local joints. The
 # fixture frame is rigid; its rotation preserves horizontal dot products.
 right,left=s['arms']
 assert all(finite_xyz(p) for p in (right.get('shoulder'),left.get('shoulder'),right.get('elbow'))),(label,'missing actual upper-arm joints',s['arms'])
 lateral=[right['shoulder'][0]-left['shoulder'][0],0,right['shoulder'][2]-left['shoulder'][2]];width=math.hypot(*lateral)
 assert math.isfinite(width) and width>1e-9,(label,'degenerate actual shoulder frame',s['arms'])
 lateral=[v/width for v in lateral];forward_axis=[lateral[2],0,-lateral[0]];delta=[e-a for e,a in zip(right['elbow'],right['shoulder'])]
 inward=-sum(d*v for d,v in zip(delta,lateral));forward=sum(d*v for d,v in zip(delta,forward_axis));angle=math.degrees(math.atan2(inward,forward))
 assert abs(upper['inward']-inward)<1e-5 and abs(upper['forward']-forward)<1e-5 and abs(upper['upperLength']-math.hypot(*delta))<1e-5 and abs(upper['angle']-angle)<.01,(label,'upper-arm receipt differs from actual joints',upper,{'inward':inward,'forward':forward,'angle':angle})
 # The planner target is 40 degrees. 0.01 degrees covers actual float matrices;
 # it is not an art allowance. Outward (negative inward-angle) poses are valid.
 assert upper['forward']>=-1e-6 and upper['angle']<=40.01,(label,'upper arm remains tucked inward',upper)

def upper_arm_report(states):
 values=[s['upperArm'] for s in states]
 return {'scope':'posture proxy, not torso skin clearance','source':'actual rendered shoulder/elbow joints',
  'minForward':min(v['forward'] for v in values),'maxInward':max(v['inward'] for v in values),'maxAngle':max(v['angle'] for v in values),
  'targetMaximumAngle':40,'actualAngleTolerance':.01,'forwardNumericalTolerance':1e-6,'artAcceptanceClaimed':False}

def arm_vec_sub(a,b):
 return [x-y for x,y in zip(a,b)]

def arm_vec_dot(a,b):
 return sum(x*y for x,y in zip(a,b))

def arm_vec_cross(a,b):
 return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]

def arm_vec_unit(a):
 length=math.hypot(*a)
 if not math.isfinite(length) or length<1e-10:raise ValueError('degenerate arm-frame vector')
 return [x/length for x in a]

def arm_quat_product(a,b):
 ax,ay,az,aw=a;bx,by,bz,bw=b
 return [aw*bx+ax*bw+ay*bz-az*by,aw*by+ay*bw+az*bx-ax*bz,aw*bz+az*bw+ax*by-ay*bx,aw*bw-ax*bx-ay*by-az*bz]

def arm_quat_rotate(q,p):
 # Quaternion-vector product; no dependency on the runtime's rotation helper.
 q=arm_vec_unit(q);t=[2*x for x in arm_vec_cross(q[:3],p)]
 return [p[i]+q[3]*t[i]+arm_vec_cross(q[:3],t)[i] for i in range(3)]

def arm_angle(a,b):
 return math.degrees(math.acos(max(-1,min(1,arm_vec_dot(arm_vec_unit(a),arm_vec_unit(b))))))

def arm_frame_measure(s):
 frames=s['armFrames'];source=s['diagnostic']['planned']['armSource'];bones=frames['bones']
 right,left=s['arms'];upper=arm_vec_sub(right['elbow'],right['shoulder']);lower=arm_vec_sub(right['wrist'],right['elbow'])
 lateral=arm_vec_unit(arm_vec_sub(right['shoulder'],left['shoulder']))
 middle=[(a+b)/2 for a,b in zip(right['shoulder'],left['shoulder'])]
 spine=frames['torsoPivotLocal'];raw_up=arm_vec_sub(middle,spine)
 up=arm_vec_unit([raw_up[i]-lateral[i]*arm_vec_dot(raw_up,lateral) for i in range(3)])
 forward=arm_vec_unit(arm_vec_cross(up,lateral))
 source_upper=arm_vec_sub(source['elbow'],source['shoulder']);source_lower=arm_vec_sub(source['wrist'],source['elbow'])
 source_normal_raw=arm_vec_cross(source_upper,source_lower)
 source_sin=math.hypot(*source_normal_raw)/(math.hypot(*source_upper)*math.hypot(*source_lower))
 source_normal=arm_vec_unit(source_normal_raw)
 actual_upper=arm_vec_sub(bones[1]['worldPosition'],bones[0]['worldPosition'])
 actual_lower=arm_vec_sub(bones[2]['worldPosition'],bones[1]['worldPosition'])
 actual_normal=arm_vec_unit(arm_vec_cross(actual_upper,actual_lower))
 before=source['upperWorldRotation'];inverse=[-before[0],-before[1],-before[2],before[3]]
 world_delta=arm_quat_product(bones[0]['worldRotation'],inverse)
 transported=arm_quat_rotate(world_delta,source_normal)
 source_unit_upper=arm_vec_unit(source_upper);actual_unit_upper=arm_vec_unit(actual_upper)
 # Replaying the previous minimal swing supplies a causally specific control.
 # This is not a claim that old actual frames were captured in A3.
 cross=arm_vec_cross(source_unit_upper,actual_unit_upper);dot=arm_vec_dot(source_unit_upper,actual_unit_upper)
 old_quat=[*cross,1+dot]
 old_error=None if math.hypot(*old_quat)<1e-10 else arm_angle(arm_quat_rotate(old_quat,source_normal),actual_normal)
 out=arm_vec_dot(upper,lateral);vertical=arm_vec_dot(upper,up);ahead=arm_vec_dot(upper,forward)
 return {'scope':'source-referenced elbow hinge and chosen cooking shoulder-side plane; not anatomy or skin clearance',
  'sourceSinFlexion':source_sin,'sourceFlexionDegrees':arm_angle(source_upper,source_lower),
  'actualFlexionDegrees':arm_angle(upper,lower),'hingeResidualDegrees':arm_angle(transported,actual_normal),
  'previousSwingOnlyResidualDegrees':old_error,
  'sourceUpperAxisResidualDegrees':arm_angle(arm_quat_rotate(world_delta,source_upper),actual_upper),
  'sourceUpperLength':math.hypot(*source_upper),'actualUpperLength':math.hypot(*actual_upper),
  'sourceLowerLength':math.hypot(*source_lower),'actualLowerLength':math.hypot(*actual_lower),
  'torsoFrame':{'lateral':lateral,'up':up,'forward':forward,'pivotLocal':spine},
  'upperTorsoOutward':out,'upperTorsoUp':vertical,'upperTorsoForward':ahead,
  'upperCoronalDegrees':math.degrees(math.atan2(out,-vertical)),
  'upperSagittalDegrees':math.degrees(math.atan2(ahead,-vertical)),
  'actualBendNormalWorld':actual_normal,'transportedSourceBendNormalWorld':transported,
  'artAcceptanceClaimed':False}

def qualify_arm_frames(s,label):
 frames=s.get('armFrames') or {};bones=frames.get('bones') or [];source=s.get('diagnostic',{}).get('planned',{}).get('armSource') or {}
 assert frames.get('scope')=='actual upper/forearm/wrist bone frames and torso pivot' and len(bones)==3 and [b.get('part') for b in bones]==['arm','fore','hand'],(label,'missing actual arm bone frames',frames)
 assert finite_xyz(frames.get('torsoPivotLocal')) and isinstance(frames.get('fixtureWorldMatrix'),list) and len(frames['fixtureWorldMatrix'])==16 and all(type(v) in (int,float) and math.isfinite(v) for v in frames['fixtureWorldMatrix']),(label,'invalid actual arm coordinate frame',frames)
 for bone in bones:
  assert all(finite_xyz(bone.get(k)) for k in ('worldPosition','localPosition','worldScale')) and isinstance(bone.get('name'),str) and bone['name'],(label,'invalid actual arm bone translation/scale',bone)
  assert all(isinstance(bone.get(k),list) and len(bone[k])==4 and all(type(v) in (int,float) and math.isfinite(v) for v in bone[k]) and abs(math.hypot(*bone[k])-1)<.0001 for k in ('worldRotation','localRotation')),(label,'invalid actual arm bone quaternion',bone)
 assert source.get('scope')=='pre-overlay actual joints and upper bone world frame' and all(finite_xyz(source.get(k)) for k in ('shoulder','elbow','wrist')) and isinstance(source.get('upperWorldRotation'),list) and len(source['upperWorldRotation'])==4 and all(type(v) in (int,float) and math.isfinite(v) for v in source['upperWorldRotation']) and abs(math.hypot(*source['upperWorldRotation'])-1)<.0001,(label,'missing source arm frame',source)
 matrix=frames['fixtureWorldMatrix'];right=s['arms'][0]
 transform=lambda p:[sum(matrix[i+4*j]*p[j] for j in range(3))+matrix[12+i] for i in range(3)]
 assert all(math.dist(bone['worldPosition'],transform(right[key]))<.00002 for bone,key in zip(bones,('shoulder','elbow','wrist'))),(label,'actual arm frames differ from independently serialized joints',frames,right)
 assert math.dist(source['shoulder'],bones[0]['worldPosition'])<.00002,(label,'shoulder moved after source arm capture',source,bones[0])
 measured=arm_frame_measure(s)
 assert measured['sourceSinFlexion']>1e-5 and source.get('hingeFallback') in (None,''),(label,'source elbow does not establish a stable hinge plane',measured,source)
 assert measured['sourceUpperAxisResidualDegrees']<=.1 and abs(measured['sourceUpperLength']-measured['actualUpperLength'])<.00002 and abs(measured['sourceLowerLength']-measured['actualLowerLength'])<.00002,(label,'source-to-actual arm frame or segment length changed',measured)
 assert measured['hingeResidualDegrees']<=.1,(label,'upper-arm frame rolls away from actual elbow bend plane',measured)
 # Explicit cooking recipe: the working elbow is at/outside the vertical
 # shoulder-side plane. This is not a universal human-motion constraint.
 assert s['upperArm']['inward']<=.00001,(label,'working elbow remains medial to chosen cooking shoulder plane',s['upperArm'],measured)

def arm_frame_report(states):
 values=[arm_frame_measure(s) for s in states]
 return {'scope':'source-referenced elbow hinge and chosen cooking shoulder-side plane; not anatomy or skin clearance',
  'qualifiedReads':len(values),'maxHingeResidualDegrees':max(v['hingeResidualDegrees'] for v in values),
  'maxSourceUpperAxisResidualDegrees':max(v['sourceUpperAxisResidualDegrees'] for v in values),
  'minSourceSinFlexion':min(v['sourceSinFlexion'] for v in values),
  'sourceFlexionRangeDegrees':[min(v['sourceFlexionDegrees'] for v in values),max(v['sourceFlexionDegrees'] for v in values)],
  'actualFlexionRangeDegrees':[min(v['actualFlexionDegrees'] for v in values),max(v['actualFlexionDegrees'] for v in values)],
  'maxPreviousSwingOnlyResidualDegrees':max((v['previousSwingOnlyResidualDegrees'] for v in values if v['previousSwingOnlyResidualDegrees'] is not None),default=None),
  'upperTorsoOutwardRange':[min(v['upperTorsoOutward'] for v in values),max(v['upperTorsoOutward'] for v in values)],
  'upperCoronalRangeDegrees':[min(v['upperCoronalDegrees'] for v in values),max(v['upperCoronalDegrees'] for v in values)],
  'upperSagittalRangeDegrees':[min(v['upperSagittalDegrees'] for v in values),max(v['upperSagittalDegrees'] for v in values)],
  'maximumShoulderInward':max(s['upperArm']['inward'] for s in states),'hingeResidualToleranceDegrees':.1,
  'shoulderPlaneNumericalToleranceMetres':.00001,'artAcceptanceClaimed':False}


def qualify(s,label):
 assert s.get('sku') in FIXTURE_PROFILES and s.get('visual',{}).get('sku')==s['sku'] and s.get('action',{}).get('targetInstanceId')==s.get('fixtureId'),(label,'cooking fixture profile/target mismatch',s)
 assert s['ready'] and s['action']['cookStage']=='cooking',(label,'not ready',s)
 assert s['potCount']==s['spoonCount']==s['propCount']==1,(label,'duplicate/missing',s)
 v=s['pot'];c=s['contact'];g=s['grip'];right,left=s['arms']
 assert math.dist(v['center'],[.256038538104774,.985,-.10038538609])<.0002,(label,'pot pose',v)
 assert math.dist(v['scale'],[.6,.5,.6])<.0002,(label,'pot scale',v)
 if s.get('sku')=='stove.copper':
  assert v['support']['rays']==2048 and v['support']['failures']==0,(label,'support',v)
 else:qualify_modern_support(v.get('support'),label,FIXTURE_PROFILES[s['sku']]['triangles'])
 assert v['rim']-v['cavity']>.12,(label,'hollow volume',v)
 assert c['stoveGap'] is not None and c['stoveGap']>=-.01,(label,'stove collision sample',c)
 assert c['potGap'] is not None and c['potGap']>=-.002,(label,'pot collision sample',c)
 assert c['intersections']['testedPairs']==76608 and c['intersections']['count']==0,(label,'actual spoon/pot surface crossing',c['intersections'])
 assert c['centerInside'] and c['dipped']>0 and c['bowlInside']==c['bowlCount'],(label,'bowl contact',c)
 assert max(abs(a-b) for a,b in zip(c['scale'],[1.10,.70,.55]))<=.003,(label,'utensil dimensions',c)
 # Anatomical sides come from the actual shoulders, independent of target naming.
 assert right['wristSide']>.025 and left['wristSide']<-.025,(label,'crossed wrists',s['arms'])
 assert right['elbowSide']>.015 and left['elbowSide']<-.015,(label,'crossed elbows',s['arms'])
 assert s['forearmGap']>.035,(label,'forearm overlap',s['forearmGap'])
 assert s['diagnostic'] and s['diagnostic']['planned']['rightError']<=.02,(label,'unreachable working wrist',s['diagnostic'])
 fits=s['diagnostic']['planned'].get('fingerFits',[])
 assert len(fits)==4 and all(fit.get('applied') is True for fit in fits),(label,'cook finger fit fallback',fits)
 thumb_fit=s['diagnostic']['planned'].get('thumbFit') or {}
 assert thumb_fit.get('applied') is True and thumb_fit.get('ready') is True,(label,'thumb fit fallback/not ready',thumb_fit)
 # Observed joint bend is an art proxy, not complete skinned-mesh contact proof.
 thumb_bend=actual_thumb_bend(s)
 assert thumb_bend>=35,(label,'insufficient actual thumb bend',thumb_bend,g['fingers'][0][:3])
 # Actual joint geometry: an open hand at a computed palm anchor must fail.
 assert sum(x>=25 for x in g['bends'])>=3,(label,'open fingers',g)
 assert sum(x<=.035 for x in g['fingerDistances'][1:])>=3 and g['fingerDistances'][0]<=.045,(label,'fingers do not reach real handle',g)
 assert g['intersections']['testedPairs']==sum((len(d)-1)*56 for d in g['fingers']) and g['intersections']['count']==0,(label,'actual finger joints cross spoon surface',g['intersections'])
 assert g['palmAlignment']>=.80,(label,'handle lies along rather than across palm',g)
 assert isinstance(g['wristAngle'],(int,float)) and math.isfinite(g['wristAngle']) and 0<=g['wristAngle']<=55,(label,'excess actual wrist angle',g['wristAngle'])
 qualify_upper_arm(s,label)
 qualify_arm_frames(s,label)
 qualify_native_animation(s,label)
 qualify_native_stance(s,label)
 qualify_native_terminal(s,label)
 qualify_native_palm(s,label)
 qualify_native_ring(s,label)
 qualify_native_ring_contact(s,label)
 qualify_native_finger_surfaces(s,label)

def cooking_case_key(case):
 return case['sku']+'/'+case['id']+'/'+str(case['yaw'])

def select_cooking_cases(cases,selector=None):
 # Selection follows validation of the unchanged complete seven-case seed.
 # Empty, duplicate or unknown requests must fail, never silently widen a run.
 keys=[cooking_case_key(case) for case in cases]
 if len(keys)!=(11 if QA_PROFILE_PATH else 7) or len(set(keys))!=len(keys):raise ValueError('Cooking selection requires the complete unique qualified seed')
 if selector is None:
  requested=None;selected=list(cases);mode='full-eleven' if QA_PROFILE_PATH else 'full-seven'
 else:
  if not isinstance(selector,str):raise ValueError('Cooking case selector must be a comma-separated string')
  requested=[part.strip() for part in selector.split(',')]
  if not requested or any(not part for part in requested):raise ValueError('Empty cooking case selector/item')
  if len(set(requested))!=len(requested):raise ValueError('Duplicate cooking case selector')
  unknown=[key for key in requested if key not in keys]
  if unknown:raise ValueError('Unknown cooking case selector: '+','.join(unknown))
  wanted=set(requested);selected=[case for case in cases if cooking_case_key(case) in wanted];mode='selected-only'
 selected_keys=[cooking_case_key(case) for case in selected]
 metadata={'mode':mode,'selectorEnvironment':'LIFESIM_COOKING_CASES','requestedCaseKeys':requested,
  'selectedCaseKeys':selected_keys,'expectedCaseCount':len(selected),'availableCaseCount':len(cases),
  'availableCaseKeys':keys,'coversDefaultSuite':len(selected)==len(cases),
  'expectedBySku':{sku:sum(case['sku']==sku for case in selected) for sku in dict.fromkeys(case['sku'] for case in cases)},
  'priorRunEvidenceIncluded':False}
 return selected,metadata


async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(game)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/?furniture=qa&garden-start-paused=1'
 errors=[];results=[];failures=[];errors_by_sku={sku:[] for sku in FIXTURE_PROFILES}
 expected=[('stove.copper',0,False),('stove.copper',90,False),('stove.copper',180,True),('stove.copper',270,True),('stove.modern',0,False),('stove.modern',90,False),('stove.modern',270,True)]
 if QA_PROFILE_PATH:expected += [('stove.qa.cooking-control',yaw,legacy) for _,yaw,legacy in expected[:4]]
 assert [(case.get('sku'),case.get('yaw'),case.get('legacy')) for case in seed.get('cases',[])]==expected,('cooking case coverage changed',seed.get('cases'))
 assert seed['cases'][4]['id']==seed['cases'][0]['id'] and seed['cases'][5]['id']==seed['cases'][1]['id'] and seed['cases'][6]['id']==seed['cases'][3]['id']=='mira',('modern runtime family coverage changed',seed['cases'])
 cases_for_run,selection=select_cooking_cases(seed['cases'],os.environ.get('LIFESIM_COOKING_CASES'))
 print('COOKING_SELECTION',json.dumps(selection),flush=True)
 async with async_playwright() as pw:
  browser=await pw.webkit.launch()
  try:
   for case in cases_for_run:
    profile=FIXTURE_PROFILES[case['sku']];prefix=profile['prefix'];label=case['id']+'-'+str(case['yaw']);print(prefix.upper()+'_CASE_START',label,flush=True)
    ctx=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True,service_workers='block')
    await ctx.add_init_script(script='const s='+json.dumps({'root':case['root'],'key':seed['key'],'tour':seed['tour']})+';if(!localStorage.getItem(s.key))localStorage.setItem(s.key,JSON.stringify(s.root));localStorage.setItem(s.tour,"done");')
    page=await ctx.new_page();page.on('pageerror',lambda e,sku=case['sku']:(errors.append(str(e)),errors_by_sku[sku].append(str(e))));page.on('dialog',lambda d:d.accept())
    samples=[];closeups=[];armViews=[];wristAngles=[];nativeAnimReadings=[];completionSamples=[];completionMetrics=[];phase='boot';last=None;errorStart=len(errors)
    async def focus(fixture_id=None):
     changed=await page.evaluate('(arg)=>window.__LifeSimFocusObjectQA?.(arg.id,arg.yaw)??false',{'id':fixture_id or case['stove'],'yaw':30-case['yaw']})
     if changed:await page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
     return changed
    async def boot(reload=False):
     if reload:await page.reload(wait_until='domcontentloaded',timeout=60000)
     else:await page.goto(url,wait_until='domcontentloaded',timeout=60000)
     await page.locator('#loading').wait_for(state='hidden',timeout=90000)
     await page.wait_for_function("()=>window.__A5World?.stats().length===2&&__A5World.stats().every(r=>r.status==='ready'&&r.bones===104&&r.visible&&!r.fallback)",timeout=120000)
     # The fixture camera hook also works for legacy actors outside population.
     assert await focus(),('working fixture camera focus',case['stove'])
     await page.wait_for_function("id=>{const v=window.__LifeSimFurnitureVisualQA?.()[id];return v?.phase==='ready'&&v.modelMeshes>0&&!v.fallbackEnabled}",arg=case['stove'],timeout=30000)
     await page.evaluate(INSTALL,{'who':case['id'],'fixtureId':case['stove'],'profile':profile})
     await page.wait_for_function('()=>window.__CopperCookProbe?.().ready',timeout=30000)
    async def read():return await page.evaluate('()=>__CopperCookProbe()')
    def check(s,label):
     qualify(s,label);wristAngles.append(s['grip']['wristAngle'])
     if s['family']=='legacy':nativeAnimReadings.append({'family':s['family'],'nativeAnim':s['nativeAnim']})
    async def capture_arm_views(stage):
     try:
      for view_name,view_yaw in ARM_VIEW_ANGLES:
       receipt=await page.evaluate(ARM_VIEW,{'fixtureId':case['stove'],'yaw':view_yaw})
       filename=prefix+'-arm-'+stage+'-'+view_name+'-'+label+'.png'
       await page.screenshot(path=str(out/filename))
       frozen=await page.evaluate('()=>{if(!window.__CopperArmViewFinish)throw Error("Missing arm capture guard");return window.__CopperArmViewFinish()}')
       receipt={**receipt,**frozen,'phase':stage,'view':view_name,'screenshot':filename,'pngSha256':hashlib.sha256((out/filename).read_bytes()).hexdigest()}
       armViews.append(receipt);qualify_arm_view(receipt,label+' '+stage+' '+view_name)
       same_phase=[v for v in armViews if v.get('phase')==stage]
       assert len({v['pngSha256'] for v in same_phase})==len(same_phase),(label,'different arm cameras returned duplicate PNG evidence',same_phase)
     finally:
      await page.evaluate('()=>{delete window.__CopperArmViewFinish}')
      assert await focus(),(label,'restore fixture camera after arm view')
    try:
     await boot();phase='cold-paused';last=await read();check(last,label+' '+phase)
     assert last['paused'],last
     cold=last
     identity=last['visual']['modelId'];startKitchen=copy.deepcopy(last['kitchen'])
     await page.wait_for_timeout(250);still=await read();check(still,label+' cold-still')
     assert still['minutes']==last['minutes'] and still['position']==last['position'],(last,still)
     assert max(abs(a-b) for a,b in zip(last['freeze'],still['freeze']))<.002,(label,'cold pose drift',last,still)
     await page.screenshot(path=str(out/(prefix+'-cold-'+label+'.png')))
     phase='cold-arm-views';await capture_arm_views('cold')
     await page.locator('#pause-btn').tap();phase='active'
     started=time.monotonic()
     while time.monotonic()-started<40:
      last=await read();check(last,label+' active')
      assert last['visual']['modelId']==identity and not last['visual']['fallbackEnabled'],last
      if not samples or last['action']['elapsed']>samples[-1]['action']['elapsed']:samples.append(last)
      if len(samples)>=8 and samples[-1]['action']['elapsed']-samples[0]['action']['elapsed']>=3.2 and (not case['legacy'] or samples[-1]['action']['elapsed']>=8.4-1e-9):break
      await page.wait_for_timeout(80)
     assert len(samples)>=8 and samples[-1]['action']['elapsed']-samples[0]['action']['elapsed']>=3.2,(label,'insufficient cycle',samples)
     assert not case['legacy'] or samples[-1]['action']['elapsed']>=8.4-1e-9,(label,'missing native late phase',samples[-1]['action'])
     assert max(math.dist(s['grip']['handle'],samples[0]['grip']['handle']) for s in samples)>.003,(label,'no stirring motion')
     await page.locator('#pause-btn').tap();phase='paused';await page.wait_for_timeout(200)
     held=await read();check(held,label+' held');await page.wait_for_timeout(250)
     still=await read();check(still,label+' held-still')
     assert held['paused'] and still['paused'] and held['minutes']==still['minutes'],(held,still)
     assert held['position']==still['position'] and max(abs(a-b) for a,b in zip(held['freeze'],still['freeze']))<.002,(label,'paused pose drift',held,still)
     await page.screenshot(path=str(out/(prefix+'-active-'+label+'.png')))
     phase='held-arm-views';await capture_arm_views('held')
     phase='paused-closeup'
     try:
      for view_yaw in (30,110):
       receipt=await page.evaluate(CLOSEUP,{'fixtureId':case['stove'],'yaw':view_yaw})
       filename=prefix+'-grip-'+str(view_yaw)+'-'+label+'.png'
       await page.screenshot(path=str(out/filename))
       closeups.append({**receipt,'screenshot':filename})
     finally:await focus()
     phase='reload';await boot(reload=True);reloaded=await read();check(reloaded,label+' reload')
     assert reloaded['paused'] and reloaded['position']==held['position'],(label,'reload position',held,reloaded)
     assert abs(reloaded['action']['elapsed']-held['action']['elapsed'])<=.31,(label,'reload time',held['action'],reloaded['action'])
     await page.screenshot(path=str(out/(prefix+'-reload-'+label+'.png')))
     natural=case['id']=='mira';exitStages=[]
     if natural:
      phase='completion';await page.locator('#pause-btn').tap();deadline=time.monotonic()+75
      while time.monotonic()<deadline:
       done=await read();action=done['action'] or {};stage=action.get('cookStage')
       if stage=='cooking':
        check(done,label+' completion-cooking')
        completionMetrics.append(completion_summary_state(done));retain_late_sample(completionSamples,done)
       if stage and (not exitStages or exitStages[-1]!=stage):exitStages.append(stage)
       if stage in ('toFridgeStore','storing') or not action:
        assert done['potCount']==done['spoonCount']==done['propCount']==0,(label,'prop retained after cooking exit',done)
       if not action and 'storing' in exitStages:break
       await page.wait_for_timeout(100)
      else:raise AssertionError((label,'native completion deadline',exitStages,done))
      recipe=await page.evaluate("async()=>{const {kitchenRecipe}=await import('/src/kitchen.js');return kitchenRecipe('cook.soup')}")
      for key,amount in recipe['requires'].items():assert startKitchen['pantry'][key]-done['kitchen']['pantry'][key]==amount,(label,'completion stock',startKitchen,done)
      servings=lambda kitchen:sum(x['portions'] for x in kitchen['prepared'] if x['recipeId']=='cook.soup')
      assert servings(done['kitchen'])-servings(startKitchen)==recipe['portions'],(label,'completion portions',startKitchen,done)
      assert all(s in exitStages for s in ('cooking','toFridgeStore','storing')),(label,'completion stages',exitStages)
     else:
      phase='cancel';await page.locator('#pick-'+case['id']).tap();await page.locator('#plan-peek').tap()
      await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap();await page.locator('#queue-close').tap()
      await page.wait_for_function('()=>{const s=__CopperCookProbe();return !s.action&&s.potCount===0&&s.spoonCount===0&&s.propCount===0}',timeout=10000)
      done=await read();assert done['paused'] and done['kitchen']['prepared']==startKitchen['prepared'] and done['kitchen']['pantry']==startKitchen['pantry'],(label,'cancel changed recipe stock',startKitchen,done)
      assert_native_stance_restored(done,cold,label+' cancel-paused')
      await page.locator('#pause-btn').tap();await page.wait_for_timeout(350);done=await read()
      assert not done['action'] and done['potCount']==done['spoonCount']==done['propCount']==0,done
     assert_native_stance_restored(done,cold,label+' completion' if natural else label+' cancel-resumed')
     await focus('home-fridge-1' if natural else None)
     await page.screenshot(path=str(out/(prefix+'-finished-'+label+'.png')))
     assert len(armViews)==4 and {(v['phase'],v['view']) for v in armViews}=={(stage,view) for stage in ('cold','held') for view,_ in ARM_VIEW_ANGLES},(label,'incomplete paused arm-view coverage',armViews)
     summaryStates=[cold,*samples,held,reloaded,*completionMetrics]
     report={'id':case['id'],'sku':case['sku'],'yaw':case['yaw'],'family':last['family'],'samples':len(samples),'span':samples[-1]['action']['elapsed']-samples[0]['action']['elapsed'],
      'nativeAnimation':native_animation_report(nativeAnimReadings),
      'armViews':{'captures':len(armViews),'phases':['cold','held'],'views':[name for name,_ in ARM_VIEW_ANGLES],'cameraOnly':True,'includedInQualifiedPoseCounts':False},
      'completionCooking':{'qualifiedReads':len(completionMetrics),'retainedRawSamples':len(completionSamples),'rawSampleLimit':LATE_RAW_SAMPLE_LIMIT,
       'firstElapsed':completionMetrics[0]['action']['elapsed'],'lastElapsed':completionMetrics[-1]['action']['elapsed'],
       'rawSampling':'first and last elapsed values; bounded interior decimation; all reads qualify and contribute summary metrics'} if natural else None,
      'minWorkingWristSide':min(s['arms'][0]['wristSide'] for s in summaryStates),
      'minForearmGap':min(s['forearmGap'] for s in summaryStates),'minFingerBend':min(min(s['grip']['bends']) for s in summaryStates),'maxFingerDistance':max(max(s['grip']['fingerDistances']) for s in summaryStates),
      'minThumbBend':min(actual_thumb_bend(s) for s in summaryStates),
      'maxWristAngle':max(wristAngles),
      'nativeTerminalSkin':native_terminal_report(summaryStates),
      'nativePalmSkin':native_palm_report(summaryStates),
      'nativeRingSkin':native_ring_report(summaryStates),
      'nativeRingContact':native_ring_contact_report(summaryStates),
      'nativeFingerSkin':native_finger_surfaces_report(summaryStates),
      'modernSupport':modern_support_report(summaryStates),
      'upperArm':upper_arm_report(summaryStates),
      'armFrames':arm_frame_report(summaryStates),
      'nativeStance':{'maxWorldShift':max(s['diagnostic']['planned']['stance']['worldShift'] for s in summaryStates),'restored':True} if cold['family']=='legacy' else None,
      'maxFingerSpoonCrossings':max(s['grip']['intersections']['count'] for s in summaryStates),'fingerJointCounts':last['grip']['jointCounts'],'distalTipObserved':last['grip']['distalTipObserved'],
      'coldPause':True,'pause':True,'reload':True,'cancel':not natural,'naturalCompletion':natural,'exitStages':exitStages,'fullSkinnedMeshCollisionProof':False}
     results.append(report)
     (out/(prefix+'-pose-'+label+'.json')).write_text(json.dumps({'report':report,'cold':cold,'samples':samples,'held':held,'reloaded':reloaded,'completionSamples':completionSamples,'completionMetrics':completionMetrics,'finished':done,'closeups':closeups,'armViews':armViews},indent=2))
     print(prefix.upper()+'_CASE_PASS',json.dumps(report),flush=True)
    except Exception as error:
     failure={'id':case['id'],'sku':case['sku'],'yaw':case['yaw'],'phase':phase,'error':str(error),'traceback':traceback.format_exc()}
     failures.append(failure)
     try:last=await asyncio.wait_for(read(),timeout=5)
     except Exception as e:last={'probeError':str(e)}
     (out/(prefix+'-failure-'+label+'.json')).write_text(json.dumps({**failure,'last':last,'samples':samples,'completionSamples':completionSamples,'completionMetrics':completionMetrics,'nativeAnimation':native_animation_report(nativeAnimReadings),'closeups':closeups,'armViews':armViews,'pageErrors':errors[errorStart:]},indent=2))
     try:
      await asyncio.wait_for(focus(),timeout=5)
      await page.screenshot(path=str(out/(prefix+'-failure-'+label+'.png')),timeout=5000)
     except Exception:pass
     failed_grip=last.get('grip') if isinstance(last,dict) else None
     handle=failed_grip.get('handle') if isinstance(failed_grip,dict) else None
     if phase=='cold-paused' and isinstance(handle,list) and len(handle)==3 and all(isinstance(v,(int,float)) and math.isfinite(v) for v in handle) and last.get('ready') and last.get('paused'):
      # Preserve the qualification failure and normal screenshot. These two
      # camera-only views must not replace the original error or move actors.
      try:
       for view_yaw in (30,110):
        try:
         receipt=await asyncio.wait_for(page.evaluate(CLOSEUP,{'fixtureId':case['stove'],'yaw':view_yaw}),timeout=5)
         filename=prefix+'-failure-grip-'+str(view_yaw)+'-'+label+'.png'
         await page.screenshot(path=str(out/filename),timeout=5000)
         closeups.append({**receipt,'screenshot':filename,'failureEvidence':True})
        except Exception as capture_error:
         failure.setdefault('evidenceErrors',[]).append({'stage':'grip-closeup','yaw':view_yaw,'error':str(capture_error)})
      finally:
       try:await asyncio.wait_for(focus(),timeout=5)
       except Exception as restore_error:failure.setdefault('evidenceErrors',[]).append({'stage':'restore-camera','error':str(restore_error)})
      (out/(prefix+'-failure-'+label+'.json')).write_text(json.dumps({**failure,'last':last,'samples':samples,'completionSamples':completionSamples,'completionMetrics':completionMetrics,'nativeAnimation':native_animation_report(nativeAnimReadings),'closeups':closeups,'armViews':armViews,'pageErrors':errors[errorStart:]},indent=2))
     print(prefix.upper()+'_CASE_FAILURE',label,phase,json.dumps(last),flush=True)
     # Cases own independent browser contexts; preserve failure and inspect
     # the remaining rigs in this same bounded run. Overall verdict stays FAIL.
    finally:await ctx.close()
   all_results=results;all_failures=failures;all_errors=errors;by_sku={}
   for sku,profile in FIXTURE_PROFILES.items():
    results=[r for r in all_results if r['sku']==sku];failures=[f for f in all_failures if f['sku']==sku];errors=errors_by_sku[sku]
    expected_count=selection['expectedBySku'][sku]
    passed=len(results)==expected_count and not failures and not errors
    sku_status='SKIPPED' if expected_count==0 else 'PASS' if passed else 'FAIL'
    distributed='Four distributed actor/yaw cases, not a Cartesian product.' if sku=='stove.copper' else 'Three bounded cases: CAS female at 0 and CAS male at 90 degrees with cancel, and Mira at 270 degrees with natural completion; not a Cartesian product.'
    if not selection['coversDefaultSuite']:distributed='Explicit selected cases only: '+','.join(key for key in selection['selectedCaseKeys'] if key.startswith(sku+'/'))+'; other cases were not executed by this run.'
    summary={'status':sku_status,'engine':'webkit','selection':selection,'expectedCaseCount':expected_count,'cases':results,'failures':failures,'pageErrors':errors,'limitations':['Joint-chain evidence plus native Thumb/Ring/Pinky caps plus bounded palm and Index/Middle/Ring skin subsets; complete skinned-mesh collision is not claimed.','CAS has three real joints per digit and no observed distal tip; no inferred tip is used for collision evidence.','Triangle-edge surface crossing excludes coplanar contact; no continuous swept-volume proof.',distributed,'Physical iPhone acceptance remains separate.']}
    by_sku[sku]=summary
    (out/(profile['prefix']+'-pose-summary.json')).write_text(json.dumps(summary,indent=2))
    print(profile['prefix'].upper()+'_POSE_RESULT',json.dumps({'status':summary['status'],'passed':len(results),'failed':len(failures),'pageErrors':len(errors)}),flush=True)
   passed=len(all_results)==selection['expectedCaseCount'] and not all_failures and not all_errors and all(s['status']=='PASS' for sku,s in by_sku.items() if selection['expectedBySku'][sku]>0)
   summary={'status':'PASS' if passed else 'FAIL','engine':'webkit','selection':selection,'expectedCaseCount':selection['expectedCaseCount'],'cases':all_results,'failures':all_failures,'pageErrors':all_errors,'bySku':{sku:s['status'] for sku,s in by_sku.items()},'limitations':[('Four accepted copper cases plus three bounded modern cases. ' if selection['coversDefaultSuite'] else 'Explicit selected subset only; prior-run evidence is separate and was not executed by this run. ')+'Additional paused camera views observe upper-arm posture; they do not expand body/skin collision or physical-device proof.']}
   (out/'cooking-pose-summary.json').write_text(json.dumps(summary,indent=2))
   print('COOKING_POSE_RESULT',json.dumps({'status':summary['status'],'passed':len(all_results),'expected':selection['expectedCaseCount'],'scope':selection['mode'],'failed':len(all_failures),'pageErrors':len(all_errors)}),flush=True)
   assert passed,summary
  finally:await browser.close();server.shutdown()
asyncio.run(asyncio.wait_for(main(),timeout=420))



