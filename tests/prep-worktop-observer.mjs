/** B2.3 actual scene observations. No scene, animation, camera or domain writes.
 * Skin points use the PC 2.24.1 retained morph sources, then boneWorld * inverseBind.
 * Deterministic subsets document deformation; they do not prove skin collision.
 */
import * as pc from 'playcanvas';
import {meshyFurnitureSpec,meshyFurnitureUrl} from '../src/meshy-furniture-policy.js';

const LIMITS=Object.freeze({skinPerGroup:32,skinGroups:3,sourceVerticesPerMesh:200000,
 normalFrames:20000,normalSamples:512,normalMilliseconds:90000,sampleMilliseconds:200,assetBytes:1048576});
const PINS=Object.freeze({
 'prep.oak':{bytes:303324,sha256:'81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac',vertices:1289,meshes:1},
 'prep.stone':{bytes:21392,sha256:'6d5ea218a12e407cdc1ca0d272eb110db89d25a6313e10a86c330fa47b903e33',vertices:608,meshes:5,triangles:408}
});
const xyz=p=>[p.x,p.y,p.z],quat=q=>[q.x,q.y,q.z,q.w];
const finite=a=>a.every(Number.isFinite);
function visible(node){if(!node)return false;for(let n=node;n;n=n.parent)if(n.enabled===false)return false;return true;}
function below(node,ancestor){for(let n=node;n;n=n.parent)if(n===ancestor)return true;return false;}
function nodePath(node){const path=[];for(let n=node;n;n=n.parent)path.push(n.name);return path.reverse().join('/');}
function frame(node){return {name:node.name,world:xyz(node.getPosition()),local:xyz(node.getLocalPosition()),
 worldRotation:quat(node.getRotation()),localRotation:quat(node.getLocalRotation()),scale:xyz(node.getLocalScale())};}
function activeMeshes(root){return root.findComponents('render').filter(c=>c.enabled&&visible(c.entity))
 .flatMap(c=>(c.meshInstances||[]).filter(mi=>mi.visible!==false&&visible(mi.node)));}
function scan(root,name){const result=[];function visit(n){if(n.name===name&&visible(n))result.push(n);for(const child of n.children||[])visit(child);}visit(root);return result;}
function bound(points){const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const p of points)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}return {lo,hi};}

export async function install({who,fixture,sku}){
 if(!PINS[sku]||![who,fixture].every(x=>typeof x==='string'&&/^[a-zA-Z0-9._:-]{1,120}$/.test(x)))throw Error('Invalid bounded prep observer identity');
 window.__PrepWorktopObserver?.dispose?.();
 const app=pc.Application.getApplication();if(!app?.root)throw Error('Missing actual PlayCanvas application');
 const native=who==='alex'||who==='mira',pin=PINS[sku],skinCache=new WeakMap();
 let owner=null,assetPromise=null,normal=null,frameSequence=0;
 const countFrame=()=>{frameSequence++;};app.on('frameend',countFrame);
 const fixtureNode=()=>app.root.findByName('F2 purchased / '+fixture);
 const nativeModel=()=>native?app.root.findByName(who==='alex'?'Meshy Alex visual':'Meshy Mira visual')?.children?.[0]:null;
 function resolveOwner(){
  const props=scan(app.root,'CAS kitchen prep'),model=nativeModel();
  if(native){
   if(!model||!below(model,app.root))return {owner:null,prop:null,visibleProps:props.length,ownershipBasis:'native model unavailable'};
   const own=props.filter(p=>below(model,p.parent));
   if(own.length>1)throw Error('Duplicate native prep tool roots');
   owner=model;return {owner,prop:own[0]??null,visibleProps:props.length,ownershipBasis:'exact native visual and ancestor-owned visible prep tool'};
  }
  if(props.length>1)throw Error('Ambiguous active CAS prep tool owner');
  if(props.length===1){owner=props[0].parent;return {owner,prop:props[0],visibleProps:1,ownershipBasis:'sole visible prep tool parent; actor/action checked independently by driver'};}
  if(owner&&!below(owner,app.root))owner=null;
  return {owner,prop:null,visibleProps:0,ownershipBasis:owner?'cached actual prep tool parent after exit':'owner unavailable before active prep'};
 }
 function sourceGeometry(root,toLocal=null){
  const meshes=activeMeshes(root),points=[],faces=[],parts=[];
  for(const [meshIndex,mi] of meshes.entries()){
   if(mi.skinInstance||mi.morphInstance||mi.mesh.morph)throw Error('Unexpected deformation on rigid furniture/tool geometry');
   const positions=[],indices=[];mi.mesh.getPositions(positions);mi.mesh.getIndices(indices);
   if(!positions.length||positions.length%3||positions.length/3>LIMITS.sourceVerticesPerMesh||!indices.length||indices.length%3)throw Error('Missing bounded indexed triangle geometry');
   const draw=mi.mesh.primitive?.[mi.renderStyle??0];
   if(draw&&(draw.type!==pc.PRIMITIVE_TRIANGLES||draw.base!==0||draw.count!==indices.length||draw.indexed===false))throw Error('Unsupported actual primitive range');
   const world=mi.node.getWorldTransform(),local=[];
   for(let i=0;i<positions.length;i+=3){let p=world.transformPoint(new pc.Vec3(positions[i],positions[i+1],positions[i+2]));if(toLocal)p=toLocal.transformPoint(p);const row=xyz(p);if(!finite(row))throw Error('Nonfinite actual geometry');local.push(row);}
   if(indices.some(i=>!Number.isInteger(i)||i<0||i>=local.length))throw Error('Invalid actual mesh indices');
   for(let i=0;i<indices.length;i+=3)faces.push(indices.slice(i,i+3).map(k=>local[k]));
   points.push(...local);parts.push({meshIndex,node:nodePath(mi.node),vertices:local.length,triangles:indices.length/3});
  }
  return {meshCount:meshes.length,vertices:points.length,triangles:faces.length,points,faces,parts};
 }
 async function assetIdentity(){
  if(!assetPromise)assetPromise=(async()=>{
   const url=meshyFurnitureUrl(sku),resolved=new URL(url,location.href);
   if(resolved.origin!==location.origin)throw Error('Prep source must be same-origin');
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
   try{
    const response=await fetch(url,{cache:'force-cache',signal:controller.signal});if(!response.ok)throw Error('Prep asset read failed '+response.status);
    const raw=await response.arrayBuffer();if(raw.byteLength>LIMITS.assetBytes)throw Error('Prep source exceeds observer read bound');
    const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');
    if(raw.byteLength!==pin.bytes||sha256!==pin.sha256)throw Error('Prep immutable source identity mismatch');
    return {url,bytes:raw.byteLength,sha256,source:'same-origin exact runtime URL bytes'};
   }finally{clearTimeout(timer);}
  })();return assetPromise;
 }
 async function geometry(){
  const node=fixtureNode(),model=node?.findByName('Meshy furniture '+sku);
  if(!node||!model||!visible(model))throw Error('Actual qualified worktop model unavailable');
  const inverse=new pc.Mat4().copy(node.getWorldTransform()).invert(),g=sourceGeometry(model,inverse),bounds=bound(g.points);
  if(g.meshCount!==pin.meshes||g.vertices!==pin.vertices||(pin.triangles!==undefined&&g.triangles!==pin.triangles))throw Error('Wrong active worktop scene geometry');
  const spec=meshyFurnitureSpec(sku);if(spec?.sha256!==pin.sha256)throw Error('Runtime metadata differs from immutable prep source');
  return {sku,fixture,modelId:nodePath(model),meshCount:g.meshCount,vertices:g.vertices,triangles:g.triangles,
   top:bounds.hi[1],bounds,parts:g.parts,asset:await assetIdentity(),model:frame(model),fixtureFrame:frame(node),
   fixtureWorldMatrix:Array.from(node.getWorldTransform().data),source:'all active rendered primitives transformed world-to-fixture-local'};
 }
 const groups={
  hand:n=>/^mixamorig:(?:Right|Left)Hand/.test(n)||/^(?:wrist|finger[1-5]-[1-4])\.[RL]$/.test(n),
  arm:n=>/^mixamorig:(?:Right|Left)(?:Arm|ForeArm)$/.test(n)||/^(?:upperarm|lowerarm)0[12]\.[RL]$/.test(n),
  torso:n=>/^mixamorig:(?:Hips|Spine\d*)$/.test(n)||/^(?:pelvis|spine\d+)$/.test(n)
 };
 function readMorph(mi,vertexCount){
  const instance=mi.morphInstance;
  if(!instance){
   if(mi.mesh.morph)throw Error('Actual skin morph source has no observable instance');
   return {active:[],receipt:{present:false,targetCount:0,weights:[],zeroEffectiveWeights:true,zeroEffectivePositionWeights:true}};
  }
  const morph=instance.morph,targets=morph?.targets,epsilon=0.00001;
  if(pc.version!=='2.24.1'||!Array.isArray(targets)||!targets.length||typeof instance.getWeight!=='function')throw Error('Unsupported actual morph source contract');
  const active=[],weights=targets.map((target,index)=>{
   const weight=instance.getWeight(index);
   if(!Number.isFinite(weight)||typeof target.morphPositions!=='boolean'||typeof target.morphNormals!=='boolean')throw Error('Invalid actual morph target or weight');
   const effectiveWeight=Math.abs(weight)>epsilon?Math.fround(weight):0;
   if(!Number.isFinite(effectiveWeight))throw Error('Invalid actual Float32 morph weight');
   if(effectiveWeight!==0&&target.morphPositions){
    const deltas=target.deltaPositions;
    if(!deltas||deltas.length!==vertexCount*3)throw Error('Active morph position deltas unavailable');
    active.push({index,effectiveWeight,deltas});
   }
   return {index,name:target.name??null,weight,effectiveWeight,position:target.morphPositions,normal:target.morphNormals};
  });
  return {active,receipt:{present:true,engineVersion:pc.version,engineRevision:pc.revision,targetCount:targets.length,
   epsilon,weights,activePositionTargets:active.map(t=>t.index),zeroEffectiveWeights:weights.every(t=>t.effectiveWeight===0),
   zeroEffectivePositionWeights:active.length===0,rendererUpdatePending:instance._dirty===true,
   sourceTextureFormat:morph._textureFormat,blendTextureFormat:morph._renderTextureFormat,
   method:'current getWeight -> engine epsilon -> Float32 weight; retained MorphTarget.deltaPositions; reread every pose',
   precision:'CPU reconstruction; RGBA16F storage/output rounding is not directly measured; no GPU vertex or pixel readback'}};
 }
 function morphPoint(row,morph){
  const position=row.point.slice(),contributions=[];
  for(const target of morph.active){
   const offset=row.vertex*3,deltaPosition=[target.deltas[offset],target.deltas[offset+1],target.deltas[offset+2]];
   if(!finite(deltaPosition))throw Error('Nonfinite active morph position delta');
   for(let k=0;k<3;k++)position[k]+=target.effectiveWeight*deltaPosition[k];
   contributions.push({target:target.index,deltaPosition});
  }
  if(!finite(position))throw Error('Nonfinite morphed source skin point');
  return {position,contributions};
 }
 function prepareSkin(model){
  const selected={hand:[],arm:[],torso:[]};let meshIndex=0,sourceVertices=0;
  for(const mi of activeMeshes(model)){
   const index=meshIndex++,skin=mi.skinInstance,names=skin?.skin?.boneNames,binds=skin?.skin?.inverseBindPose;
   if(!skin?.bones||!names||!binds)continue;
   const positions=[],joints=[],weights=[];mi.mesh.getPositions(positions);
   mi.mesh.getVertexStream(pc.SEMANTIC_BLENDINDICES,joints);mi.mesh.getVertexStream(pc.SEMANTIC_BLENDWEIGHT,weights);
   const count=positions.length/3;if(!Number.isInteger(count)||count<=0||count>LIMITS.sourceVerticesPerMesh||joints.length!==count*4||weights.length!==count*4)throw Error('Missing bounded skin vertex influences');
   sourceVertices+=count;
   for(let i=0;i<count;i++){
    let total=0;const influences=[],membership={hand:0,arm:0,torso:0};
    for(let k=0;k<4;k++){
     const joint=joints[i*4+k],weight=weights[i*4+k];
     if(!Number.isFinite(weight)||weight<0||!Number.isInteger(joint)||!skin.bones[joint]||!binds[joint])throw Error('Invalid actual skin influence');
     total+=weight;if(weight>0)influences.push({joint,weight});
     for(const [group,matches] of Object.entries(groups))if(matches(names[joint]))membership[group]+=weight;
    }
    if(Math.abs(total-1)>1e-4)throw Error('Actual skin influence sum is invalid');
    for(const group of Object.keys(groups))if(membership[group]>=.5){
     const point=positions.slice(i*3,i*3+3);if(!finite(point))throw Error('Nonfinite source skin point');
     selected[group].push({id:group+':mesh'+index+':vertex'+i,group,meshIndex:index,vertex:i,vertexCount:count,mi,skin,binds,point,influences});
    }
   }
  }
  const eligibility={},samples=[];
  for(const [group,rows] of Object.entries(selected)){
   eligibility[group]=rows.length;if(!rows.length)throw Error('Actual '+group+' skin samples unavailable');
   const count=Math.min(LIMITS.skinPerGroup,rows.length);
   for(let i=0;i<count;i++)samples.push(rows[count===1?0:Math.floor(i*(rows.length-1)/(count-1))]);
  }
  const result={samples,eligibility,sourceVertices};skinCache.set(model,result);return result;
 }
 function skin(model){
  const prepared=skinCache.get(model)||prepareSkin(model),matrices=new Map(),sources=new Map(),morphs=new Map();let paletteMaxDelta=0,paletteSamples=0;
  const samples=prepared.samples.map(row=>{
   let morph=morphs.get(row.mi);if(!morph){morph=readMorph(row.mi,row.vertexCount);morphs.set(row.mi,morph);}
   const morphed=morphPoint(row,morph);
   let map=matrices.get(row.skin);if(!map){map=new Map();matrices.set(row.skin,map);}
   let source=sources.get(row.meshIndex);if(!source){source={meshIndex:row.meshIndex,node:nodePath(row.mi.node),meshWorldMatrix:Array.from(row.mi.node.getWorldTransform().data),morph:morph.receipt,bones:new Map()};sources.set(row.meshIndex,source);}
   const actual=new pc.Vec3(),palette=new pc.Vec3(),point=new pc.Vec3(...morphed.position);let paletteAvailable=true;
   for(const {joint,weight} of row.influences){
    if(!map.has(joint))map.set(joint,new pc.Mat4().mul2(row.skin.bones[joint].getWorldTransform(),row.binds[joint]));
    if(!source.bones.has(joint))source.bones.set(joint,{joint,name:row.skin.bones[joint].name,worldMatrix:Array.from(row.skin.bones[joint].getWorldTransform().data),inverseBind:Array.from(row.binds[joint].data)});
    actual.add(map.get(joint).transformPoint(point).mulScalar(weight));
    const last=row.skin.matrices?.[joint];if(last)palette.add(last.transformPoint(point).mulScalar(weight));else paletteAvailable=false;
   }
   const world=xyz(actual);if(!finite(world))throw Error('Nonfinite deformed skin sample');
   const result={id:row.id,group:row.group,meshIndex:row.meshIndex,vertex:row.vertex,sourcePosition:row.point,
    morphedSourcePosition:morphed.position,morphContributions:morphed.contributions,influences:row.influences,world};
   if(paletteAvailable){const rendered=row.mi.node.getWorldTransform().transformPoint(palette);result.renderedWorld=xyz(rendered);if(!finite(result.renderedWorld))throw Error('Nonfinite rendered skin palette');paletteMaxDelta=Math.max(paletteMaxDelta,actual.distance(rendered));paletteSamples++;}
   return result;
  });
  return {samples,sources:[...sources.values()].map(s=>({...s,bones:[...s.bones.values()]})),matrixLayout:'PlayCanvas column-major',
   eligibility:prepared.eligibility,sourceVertices:prepared.sourceVertices,paletteSamples,paletteMaxDelta:paletteSamples?paletteMaxDelta:null,
   selection:'stable mesh/vertex order; evenly spaced <=32 per group with >=0.5 combined group influence',
   method:'morphedSourcePosition = sourcePosition + sum(effectiveMorphWeight * retainedDeltaPosition); then sum(skinWeight * boneWorld * inverseBind * morphedSourcePosition); original four influences; no skin/morph/animation update calls',
   precision:'CPU reconstruction from retained actual sources; RGBA16F storage/output rounding not directly measured; renderedWorld is the palette-based CPU comparison, not GPU readback',
   limits:LIMITS,coverage:'bounded deformed hand/arm/torso samples; complete surface and collision not qualified'};
 }
 function bone(model,side,part){const legacy={arm:'Arm',fore:'ForeArm',hand:'Hand',foot:'Foot'};
  return model.findByName(native?'mixamorig:'+(side==='R'?'Right':'Left')+legacy[part]:({arm:'upperarm01',fore:'lowerarm01',hand:'wrist',foot:'foot'}[part]+'.'+side));}
 function nextFrame(){return new Promise((resolve,reject)=>{
  const done=()=>{clearTimeout(timer);resolve(frameSequence);};
  const timer=setTimeout(()=>{app.off('frameend',done);reject(Error('Actual observer frameend timeout'));},2000);
  app.once('frameend',done);
 });}
 function poseNow(label,includeSkin=true){
  if(typeof label!=='string'||label.length>80)throw Error('Invalid pose label');
  const found=resolveOwner();
  if(!found.owner)return {label,who,sku,fixture,ownerUnavailable:true,ownershipBasis:found.ownershipBasis,rootLocal:null,skin:{samples:[],coverage:'no actual owner yet'}};
  const model=found.owner,bones=[];
  for(const side of ['R','L'])for(const part of ['arm','fore','hand','foot']){const b=bone(model,side,part);if(!b)throw Error('Actual '+side+' '+part+' bone missing');bones.push({side,part,...frame(b)});}
  const torso=model.findByName(native?'mixamorig:Spine':'spine05');if(!torso)throw Error('Actual torso bone missing');bones.push({part:'torso',...frame(torso)});
  if(bones.some(b=>![...b.world,...b.local,...b.worldRotation,...b.localRotation].every(Number.isFinite)))throw Error('Nonfinite actual bone frame');
  const nativeHandAncestors=[];
  if(native){
   const seen=new Map();
   for(const side of ['R','L']){
    const hand=bone(model,side,'hand');
    for(let n=hand;n&&n!==model;n=n.parent){
     let row=seen.get(n);
     if(!row){
      const world=n.getWorldTransform();
      row={index:nativeHandAncestors.length,...frame(n),path:nodePath(n),handEndpoint:n===hand?side:null,fromHands:[],
       parent:{name:n.parent?.name??null,path:n.parent?nodePath(n.parent):null,index:null,isModel:n.parent===model},
       worldScale:xyz(world.getScale(new pc.Vec3())),localMatrix:Array.from(n.getLocalTransform().data),worldMatrix:Array.from(world.data)};
      seen.set(n,row);nativeHandAncestors.push(row);
     }
     row.fromHands.push(side);
    }
   }
   for(const [node,row] of seen)row.parent.index=seen.get(node.parent)?.index??null;
  }
  let knife=null;
  if(found.prop){const g=sourceGeometry(found.prop);if(g.meshCount!==1||g.vertices!==123)throw Error('Actual qualified knife geometry unavailable');knife={vertices:g.vertices,triangles:g.triangles,world:g.points,bounds:bound(g.points),parts:g.parts};}
  const node=fixtureNode(),inverse=node?new pc.Mat4().copy(node.getWorldTransform()).invert():null;
  return {label,who,sku,fixture,observedAfterFrameend:true,ownerUnavailable:false,ownershipBasis:found.ownershipBasis,ownerPath:nodePath(model),visiblePrepTools:found.visibleProps,
   rootLocal:xyz(model.getLocalPosition()),rootWorld:xyz(model.getPosition()),rootRotation:quat(model.getRotation()),bones,...(native?{nativeHandAncestors}:{}),
   rootLocalMatrix:Array.from(model.getLocalTransform().data),rootWorldMatrix:Array.from(model.getWorldTransform().data),
   parent:model.parent?{...frame(model.parent),worldMatrix:Array.from(model.parent.getWorldTransform().data)}:null,
   fixtureWorldMatrix:node?Array.from(node.getWorldTransform().data):null,
   stance:{rootFixtureLocal:inverse?xyz(inverse.transformPoint(model.getPosition())):null,feet:bones.filter(b=>b.part==='foot')},knife,
   skin:includeSkin?skin(model):{samples:[],coverage:'same-frame causal bones/root/parent/tool capture; skin is not resampled'}};
 }
 async function pose(label){await nextFrame();return poseNow(label);}
 async function readFrame(read,{label,afterSequence,firstPose=false,direct=false,forcePose=false}){
  if(typeof read!=='function'||!Number.isInteger(afterSequence)||afterSequence< -1)throw Error('Invalid frame read contract');
  const completedFrame=await nextFrame(),sequenceBefore=window.__PrepTrialSequence||0;
  const value=read(pc,app);if(value&&typeof value.then==='function')throw Error('Frame reader must be synchronous');
  const state=structuredClone(value),action=state.action||{},sequenceAtRead=window.__PrepTrialSequence||0;
  const active=action.phase==='using'&&(direct?action.id==='prep':action.id==='cook'&&action.cookStage==='preparing');
  const freshWorking=active&&state.trial?.phase==='working'&&state.sequence>afterSequence;
  let actualPose=null,poseError=null,capture=null;
  if(freshWorking||forcePose){
   const l=state.live;
   // Capture sizing only: Python retains the unchanged complete contact qualifier.
   const failedLive=!l||state.knives!==1||l.targetId!==fixture||
    ![l.wristError,l.tipError,l.gripDistance,l.bladeMin].every(Number.isFinite)||
    l.wristError>.025||l.tipError>.025||l.gripDistance>.002||l.bladeMin<.94;
   const full=firstPose||failedLive||forcePose;capture=full?'full-skin':'causal-bones-tool';
   try{actualPose=poseNow(label,full);}catch(error){poseError=String(error);}
  }
  const sequenceAfter=window.__PrepTrialSequence||0;
  return {state,pose:actualPose,poseError,receipt:{who,sku,fixture,completedFrameEnd:true,completedFrame,frameAfter:frameSequence,
   sequenceBefore,sequenceAtRead,sequenceAfter,afterSequence,freshWorking,capture,forcePose,
   sameFrame:completedFrame===frameSequence&&sequenceBefore===state.sequence&&sequenceAtRead===state.sequence&&sequenceAfter===state.sequence,
   actionTarget:direct?action.targetInstanceId??null:action.prepInstanceId??null,liveTarget:state.live?.targetId??null,
   trialPhase:state.trial?.phase??null,scope:'one completed frameend; snapshot and causal pose read without another frame wait; no render/update/domain writes'}};
 }
 function cameraRead(){
  const node=app.root.findByName('Camera'),c=node?.camera;if(!c)throw Error('Actual game camera unavailable');
  const rect=app.graphicsDevice.canvas.getBoundingClientRect(),signature=[...xyz(node.getPosition()),...quat(node.getRotation()),c.fov,c.horizontalFov?1:0,c.aspectRatio,c.projection];
  if(!finite(signature))throw Error('Nonfinite actual camera');
  return {node,component:c,signature,viewport:{width:rect.width,height:rect.height,pixelRatio:devicePixelRatio}};
 }
 function actionRead(){
  const root=window.__A5World?.snapshot?.(),actor=native?window.__LifeSimGardenSessionQA?.().actors?.[who]:root?.population?.residentsById?.[who]?.actor;
  const a=actor?.action;return {action:a?.id??null,phase:a?.phase??null,stage:a?.cookStage??null,target:a?.targetInstanceId??null,
   prep:a?.prepInstanceId??null,paused:root?.paused??null,minutes:root?.minutes??null};
 }
 function readNormal(kind,now=performance.now(),camera=cameraRead()){
  if(!normal)return null;const state=actionRead(),found=resolveOwner(),markers=[];
  normal.maxCameraDelta=Math.max(normal.maxCameraDelta,...camera.signature.map((x,i)=>Math.abs(x-normal.cameraStart[i])));normal.cameraEnd=camera.signature;
  const point=(name,p)=>{const s=camera.component.worldToScreen(p);markers.push({name,world:xyz(p),screen:xyz(s),inViewport:s.z>0&&s.x>=0&&s.x<=camera.viewport.width&&s.y>=0&&s.y<=camera.viewport.height});};
  if(found.owner){
   point('root',found.owner.getPosition());const head=found.owner.findByName(native?'mixamorig:Head':'head');if(head)point('head',head.getPosition());
   for(const side of ['R','L'])for(const part of ['arm','hand','foot']){const b=bone(found.owner,side,part);if(b)point(side+'-'+(part==='arm'?'shoulder':part),b.getPosition());}
  }
  if(found.prop)point('knife-root',found.prop.getPosition());const f=fixtureNode();if(f)point('fixture',f.getPosition());
  if(state.stage)normal.stages.add(state.stage);
  return {atMs:now-normal.started,normalFrame:normal.frames,frameSequence,kind,...state,visiblePrepTools:found.visibleProps,
   markers,visibleMarkers:markers.filter(p=>p.inViewport).length,camera:camera.signature,viewport:camera.viewport};
 }
 function retainNormal(sample,...reasons){
  if(sample.sampleIndex!==undefined){for(const reason of reasons)if(!sample.retainedFor.includes(reason))sample.retainedFor.push(reason);return;}
  if(normal.samples.length>=LIMITS.normalSamples){normal.sampleLimitReached=true;return;}
  sample.sampleIndex=normal.samples.length;sample.retainedFor=reasons;normal.samples.push(sample);
 }
 function capture(kind){
  const sample=readNormal(kind);retainNormal(sample,kind);normal.lastSample=normal.started+sample.atMs;
 }
 function projected(sample){
  const required=['head','R-shoulder','L-shoulder','R-hand','L-hand','R-foot','L-foot','fixture'];
  if(sample.stage==='preparing'&&sample.visiblePrepTools===1)required.push('knife-root');
  const markers=new Map(sample.markers.map(m=>[m.name,m])),missing=required.filter(name=>!markers.has(name)),outside=required.filter(name=>markers.has(name)&&!markers.get(name).inViewport);
  return {inside:missing.length===0&&outside.length===0,missing,outside};
 }
 const normalPoint=sample=>({normalFrame:sample.normalFrame,frameSequence:sample.frameSequence,atMs:sample.atMs,
  sampleIndex:sample.sampleIndex??null,action:sample.action,stage:sample.stage,phase:sample.phase,target:sample.target,prep:sample.prep});
 function inspectNormalFrame(sample){
  const previous=normal.previousFrame,edge=previous&&['action','stage','phase','target','prep'].some(key=>previous[key]!==sample[key]);
  if(edge){retainNormal(previous,'phase-edge-before');normal.phaseEdges++;}
  const status=projected(sample),continuity=normal.continuity;
  const boundary=!continuity.firstVisibleApproach&&sample.stage==='toPrep'&&sample.phase==='walking'&&status.inside;
  const periodic=normal.started+sample.atMs-normal.lastSample>=LIMITS.sampleMilliseconds,reasons=[];
  if(!previous)reasons.push('first-frame');if(edge)reasons.push('phase-edge-after');if(boundary)reasons.push('first-visible-approach');if(periodic)reasons.push('periodic');
  if(reasons.length)retainNormal(sample,...reasons);
  if(periodic){
   if(sample.stage==='preparing'&&sample.phase==='using'&&sample.markers.some(m=>m.name==='knife-root'))normal.workingFrames++;
   normal.lastSample=normal.started+sample.atMs;
  }
  if(boundary)continuity.firstVisibleApproach=normalPoint(sample);
  if(continuity.firstVisibleApproach){
   continuity.framesChecked++;if(sample.stage==='toPrep'&&sample.phase==='walking')continuity.approachFrames++;
   if(sample.stage==='preparing'&&sample.phase==='using'&&sample.visiblePrepTools===1)continuity.workingFrames++;
   if(sample.stage==='toStove'||sample.stage==='cooking')continuity.departureFrames++;
   if(!status.inside){
    continuity.violationFrames++;
    if(!continuity.firstViolation){retainNormal(sample,'first-continuity-violation');continuity.firstViolation={...normalPoint(sample),missing:status.missing,outside:status.outside};}
   }
   continuity.lastFrame=normalPoint(sample);
  }
  normal.previousFrame=sample;
 }
 function onFrame(){
  if(!normal?.running)return;
  try{
   const now=performance.now(),camera=cameraRead();normal.frames++;
   const delta=Math.max(...camera.signature.map((x,i)=>Math.abs(x-normal.cameraStart[i])));
   normal.maxCameraDelta=Math.max(normal.maxCameraDelta,delta);if(delta!==0)normal.cameraChangedFrames++;
   normal.cameraEnd=camera.signature;
   inspectNormalFrame(readNormal('frameend',now,camera));
   if(normal.frames>=LIMITS.normalFrames||now-normal.started>=LIMITS.normalMilliseconds){normal.captureLimitReached=true;normal.running=false;app.off('frameend',onFrame);}
  }catch(error){normal.errors.push(String(error));normal.running=false;app.off('frameend',onFrame);}
 }
 function startNormal(){
  if(normal?.running)throw Error('Normal observation already active');
  const camera=cameraRead();normal={running:true,started:performance.now(),lastSample:-Infinity,frames:0,workingFrames:0,cameraStart:camera.signature,cameraEnd:camera.signature,
   cameraChangedFrames:0,maxCameraDelta:0,stages:new Set(),samples:[],errors:[],sampleLimitReached:false,captureLimitReached:false,previousFrame:null,phaseEdges:0,
   continuity:{firstVisibleApproach:null,lastFrame:null,framesChecked:0,approachFrames:0,workingFrames:0,departureFrames:0,violationFrames:0,firstViolation:null}};
  capture('start');app.on('frameend',onFrame);return {started:true,limits:LIMITS,camera:normal.cameraStart};
 }
 function stopNormal(){
  if(!normal)throw Error('Normal observation was not started');app.off('frameend',onFrame);normal.running=false;
  try{capture('stop');}catch(error){normal.errors.push(String(error));}
  const continuity=normal.continuity,first=continuity.firstVisibleApproach,last=continuity.lastFrame;
  const continuousWindow={...continuity,phaseEdges:normal.phaseEdges,
   complete:Boolean(first&&last&&continuity.framesChecked===normal.frames-first.normalFrame+1&&continuity.framesChecked===last.frameSequence-first.frameSequence+1&&
    continuity.approachFrames>0&&continuity.workingFrames>0&&continuity.departureFrames>0&&(last.stage==='toStove'||last.stage==='cooking')&&continuity.violationFrames===0&&
    normal.errors.length===0&&!normal.sampleLimitReached&&!normal.captureLimitReached&&normal.maxCameraDelta===0),
   scope:'all actual frameends from the first fully projected toPrep/walking frame through departure; same required markers as normal_window; no intervening frame is skipped; projection is not pixel occlusion proof'};
  if(!continuousWindow.complete)normal.errors.push('Incomplete continuous normal-camera frame proof: '+JSON.stringify({firstVisibleApproach:first,framesChecked:continuity.framesChecked,violationFrames:continuity.violationFrames,firstViolation:continuity.firstViolation,lastFrame:last}));
  const result={who,sku,fixture,frames:normal.frames,workingFrames:normal.workingFrames,observedStages:[...normal.stages],
   cameraStable:normal.frames>0&&normal.maxCameraDelta===0&&normal.errors.length===0,cameraStart:normal.cameraStart,cameraEnd:normal.cameraEnd,cameraChangedFrames:normal.cameraChangedFrames,maxCameraDelta:normal.maxCameraDelta,
   elapsedMs:performance.now()-normal.started,samples:normal.samples,continuousWindow,errors:normal.errors,limits:LIMITS,
   sampleLimitReached:normal.sampleLimitReached,captureLimitReached:normal.captureLimitReached,
   scope:'camera, current action phase and projections checked every frameend; retained samples include <=5 Hz periodic samples, explicit start/stop, phase edge pairs, first fully visible walking approach and first continuity violation; workingFrames counts periodic actual preparing frameends only'};
  normal=null;return result;
 }
 const api={geometry,pose,readFrame,startNormal,stopNormal,dispose(){app.off('frameend',onFrame);app.off('frameend',countFrame);normal=null;}};
 window.__PrepWorktopObserver=api;return {installed:true,who,fixture,sku,limits:LIMITS};
}
