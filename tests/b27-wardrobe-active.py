"""B2.7 candidate only: actual native wardrobe interaction, named mesh transforms.
No runtime overlays or save writes after boot; normal journeys use real touch.
An isolated negative source-revision probe changes only a disposable CAS model
scale after all unchanged journeys; it cannot supply positive contact evidence.
The furniture source is a diagnostic candidate, never merge this branch.
"""
import asyncio, json, math, sys, time, hashlib, subprocess, runpy, os
from pathlib import Path as P
G_W1_PROFILE=json.loads('{"sku": "wardrobe.classic", "prefabId": "wardrobe", "assetFile": "wardrobe.classic.g-w1-e07d808f.glb", "bytes": 394172, "sha256": "e07d808f50f020a3993562cb9df4e3fa0dceff36a5e0190e59c37295a8fc5b53", "height": 2.239999771118164, "rotationY": 0, "authoredSpace": "instance-local", "boundsSpace": "scene", "orientation": "upright", "mount": "floor", "bounds": {"min": [-0.611983060836792, 0.0, -0.5089999979362905], "max": [0.611983060836792, 2.239999771118164, 0.27554847117832504]}, "articulation": {"version": 1, "capability": "clothing.organize", "contactCycle": "storage.contact.v1", "bodyClearance": [{"min": [-0.611983060836792, 0.0, -0.45907971145327764], "max": [0.611983060836792, 2.239999771118164, 0.27554847117832504]}, {"min": [-0.013180378394918944, 0.4242151810398102, -0.4584366341042938], "max": [0.5478121504143033, 2.1300461755523683, -0.37737520054934937], "yaw": -2.5}, {"min": [-0.0502613478408065, 0.4242151810398102, -0.5041293313122979], "max": [0.5107311809684159, 2.1300461755523683, -0.42306789775735343], "yaw": -7.5}, {"min": [-0.09118359396620906, 0.4242151810398102, -0.5464163345785635], "max": [0.4698089348430132, 2.1300461755523683, -0.46535490102361904], "yaw": -12.5}, {"min": [-0.1356356737685846, 0.4242151810398102, -0.5849758142746437], "max": [0.4253568550406377, 2.1300461755523683, -0.5039143807196992], "yaw": -17.5}, {"min": [-0.05576877314984935, 1.2299990190734864, -0.6895921401224498], "max": [0.00949991861627858, 1.5300009713897704, -0.41444585468055584], "yaw": -10.0}, {"min": [-0.5478121504143033, 0.4242151810398102, -0.45843663540425283], "max": [0.01318037839491894, 2.1300461755523683, -0.37737520054934937], "yaw": 2.5}, {"min": [-0.5107311809684159, 0.4242151810398102, -0.5041293326122569], "max": [0.05026134784080649, 2.1300461755523683, -0.42306789775735343], "yaw": 7.5}, {"min": [-0.4698089348430132, 0.4242151810398102, -0.5464163358785226], "max": [0.09118359396620906, 2.1300461755523683, -0.46535490102361904], "yaw": 12.5}, {"min": [-0.4253568550406377, 0.4242151810398102, -0.5849758155746028], "max": [0.13563567376858457, 2.1300461755523683, -0.5039143807196992], "yaw": 17.5}, {"min": [-0.00949991861627858, 1.2299990190734864, -0.6895921401224498], "max": [0.05576877314984935, 1.5300009713897704, -0.41444585468055584], "yaw": 10.0}], "parts": [{"name": "door-right", "translation": [0, 0, 0], "rotation": [0, -20, 0], "handles": [{"id": "pull-right", "point": [-0.5156961625853625, 1.38, -0.12121518699069626], "axis": [0, 1, 0], "outward": [0, 0, -1], "status": "grasp-preview", "side": "L", "section": [0.02, 0.02], "clearSpan": 0.24, "backClearance": 0.074}]}, {"name": "door-left", "translation": [0, 0, 0], "rotation": [0, 20, 0], "handles": [{"id": "pull-left", "point": [0.5156961625853625, 1.38, -0.12121518699069626], "axis": [0, 1, 0], "outward": [0, 0, -1], "status": "grasp-preview", "side": "R", "section": [0.02, 0.02], "clearSpan": 0.24, "backClearance": 0.074}]}, {"name": "drawer", "stationary": true, "translation": [0, 0, 0], "rotation": [0, 0, 0], "handles": []}]}, "thumbnailFile": "wardrobe.classic.g-w1-e07d808f.png", "thumbnailSha256": "00cee4cd3ad0e30dbd0b2c5effb89b37d05a8cf41bf448e51f3ee46a0973b6f7"}')
G_W1_NODES=json.loads('[{"name": "Grab3D Wardrobe G-W1", "children": [1, 2, 3, 4]}, {"name": "carcass", "mesh": 0, "translation": [-0.0, 0.0, -0.06943039778300922]}, {"name": "door-right", "mesh": 1, "translation": [0.5588185102838753, 0.0, -0.3777848130093038]}, {"name": "door-left", "mesh": 2, "translation": [-0.5588185102838753, 0.0, -0.3777848130093038]}, {"name": "drawer", "mesh": 3, "translation": [-0.0, 0.15122362416080376, -0.4031856271785088]}]')

def blob(data):return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()

def prepare():
 seed=P('game/tests/a5-world-seed.mjs');browser=P('game/tests/a5-world-browser.py')
 old=seed.read_bytes();driver=browser.read_bytes()
 assert blob(old)=='054062a69f2240a07fc6cbd6f0be06e7b6a8345e'
 assert blob(driver)=='7ab0911b566a3e55bab5959417e162bf32c56c1b'
 anchor='  motions={standing,carry,reading,watering,swimming,food,care,finalStages,dancer,speaker};'
 assert old.decode().count(anchor)==1
 extra="  const wardrobeCases=[];\n  for(const [who,yaw] of [[dancer,0],[speaker,90],['alex',180],['mira',270]]){\n   const failures={};const miss=(reason)=>{failures[reason]=(failures[reason]||0)+1;};\n   let chosen=null;\n   // These are preboot fixture spawns, not actor teleportation. The first\n   // arrangement is the same four clear indoor positions independently\n   // qualified in the purchased-canopy seed above; keep the original as a\n   // second candidate. Validate all resident placement and route constraints.\n   for(const arrangement of ['qualified-canopy-spawns','original']){\n    const r=loadHousehold(copy(world));\n    const ids=residentIdsForSimulation(r);\n    const spawns=[{x:0,z:-2},{x:-1,z:0},{x:5.5,z:2.5},{x:5.5,z:-2.5}];\n    check(ids.length===4,'four real residents');\n    for(let i=0;i<ids.length;i++){\n     const a=getActor(r,ids[i]);a.autonomy.enabled=false;\n     if(arrangement==='qualified-canopy-spawns')a.position={...spawns[i]};\n    }\n    const residents=ids.map(id=>({...getActor(r,id).position}));\n    if(!ids.every(id=>{const p=getActor(r,id).position;return isWalkable(p.x,p.z,r.world)&&residentCollisionFree(r,id,p);})){\n     miss('spawn:'+arrangement);continue;\n    }\n    const opts={residents,construction:r.world.construction,outdoors:r.world.outdoors};\n    const poses=[{x:10.5,z:2,yaw},{x:10,z:1.5,yaw},{x:11.5,z:1.5,yaw},{x:9,z:0,yaw},\n      ...[6.4,8.4,10.5,12.2,0,-1.5,2.8].flatMap(x=>[-2.3,0,2.3,3.3].map(z=>({x,z,yaw})))];\n    for(let z=-3;z<=3;z+=.5)for(let x=6;x<=13;x+=.5)poses.push({x,z,yaw});\n    for(let z=-3;z<=3;z+=.5)for(let x=-3.5;x<6;x+=.5)poses.push({x,z,yaw});\n    for(const pose of poses){\n     const bought=buyMarketItem(r.world.furniture,r.shop,'wardrobe.classic',pose,opts);\n     if(!bought.ok){miss('purchase:'+bought.reason);continue;}\n     const trial=copy(r);trial.world.furniture=bought.world;trial.shop=bought.shop;\n     const item=trial.world.furniture.instances.find(i=>i.instanceId===bought.instanceId);\n     if(!item||item.yaw!==yaw||item.purchasePriceCredits!==510){miss('ownership');continue;}\n     const goal=furnitureActionApproach(trial.world,'wardrobe',item.instanceId);\n     if(!goal||!constructionContains(trial.world,goal.x,goal.z)||!isWalkable(goal.x,goal.z,trial.world)||!residentCollisionFree(trial,who,goal)){miss('goal');continue;}\n     const dx=goal.x-item.x,dz=goal.z-item.z,len=Math.hypot(dx,dz);\n     for(const distance of [1.5,1.8,1.2,2.1])for(const turn of [0,Math.PI/2,-Math.PI/2,Math.PI/4,-Math.PI/4,3*Math.PI/4,-3*Math.PI/4]){\n      if(chosen)break;\n      const c=Math.cos(turn),s=Math.sin(turn),from={x:goal.x+distance*(dx*c-dz*s)/len,z:goal.z+distance*(dx*s+dz*c)/len};\n      if(!constructionContains(trial.world,from.x,from.z)||!isWalkable(from.x,from.z,trial.world)||!isClearLine(from,goal,trial.world)||!findPath(from,goal,trial.world)){miss('route');continue;}\n      if(!Array.from({length:11},(_,i)=>({x:from.x+(goal.x-from.x)*i/10,z:from.z+(goal.z-from.z)*i/10})).every(p=>constructionContains(trial.world,p.x,p.z)&&residentCollisionFree(trial,who,p))){miss('route-resident-or-floor');continue;}\n      const actor=getActor(trial,who);actor.position={...from};\n      check(!actor.action,'fresh dresser action '+who);\n      trial.paused=true;const loaded=loadHousehold(copy(trial));\n      check(loaded.world.furniture.instances.some(i=>i.instanceId===item.instanceId&&i.itemDefinitionId==='wardrobe.classic'&&i.yaw===yaw),'actual dresser restored '+who);\n      if(Math.hypot(getActor(loaded,who).position.x-from.x,getActor(loaded,who).position.z-from.z)>=.001){miss('restore-spawn');continue;}\n      // The legacy adapter dispatches its FIFO and advances walking in game.js,\n      // not tickHousehold. Check its actual shared admission on a copy plus\n      // the already validated path; only the real browser proves its arrival.\n      // CAS FIFO/walking is native to tickHousehold: retain the full replay.\n      const probe=loadHousehold(copy(loaded));probe.paused=false;\n      const legacy=who==='alex'||who==='mira';\n      if(legacy){\n       if(!chooseResidentAction(probe,'wardrobe',false,who,item.instanceId)){\n        miss('legacy-admission');continue;\n       }\n       const a=getActor(probe,who).action;\n       if(a?.id!=='wardrobe'||a.phase!=='walking'||a.targetInstanceId!==item.instanceId){\n        miss('legacy-action');continue;\n       }\n      }else{\n       check(enqueueAction(probe.actionQueues,who,{type:'object',actionId:'wardrobe',targetInstanceId:item.instanceId}),'drawer native preflight queue');\n       let walked=false,arrived=false;\n       for(let j=0;j<240;j++){tickHousehold(probe,.1);const a=getActor(probe,who);walked ||= a.action?.id==='wardrobe'&&a.action.phase==='walking'&&a.action.targetInstanceId===item.instanceId;\n        if(a.action?.id==='wardrobe'&&a.action.phase==='using'&&a.action.targetInstanceId===item.instanceId&&Math.hypot(a.position.x-goal.x,a.position.z-goal.z)<=.065){arrived=true;break;}\n       }\n       if(!walked||!arrived){miss('native-preflight');continue;}\n      }\n      chosen={who,yaw,fixture:item.instanceId,goal,from,root:copy(loaded),creditsBefore:r.shop.credits,creditsAfter:loaded.shop.credits};\n     }\n     if(chosen)break;\n    }\n    if(chosen){console.log('B26_SEED_CASE',JSON.stringify({who,yaw,arrangement,goal:chosen.goal,from:chosen.from,fixture:chosen.fixture,preflight:who==='alex'||who==='mira'?'legacy-actual-admission-and-path':'cas-native-walk-arrival',failures}));break;}\n   }\n   check(chosen&&chosen.creditsBefore-chosen.creditsAfter===510,'dresser route and ownership fixture '+who+' '+yaw+' '+JSON.stringify(failures));\n   wardrobeCases.push(chosen);\n  }\n"
 seed.write_text(old.decode().replace("import {newHousehold,loadHousehold,getActor,tickHousehold,enableArtMarketPilot}","import {newHousehold,loadHousehold,getActor,tickHousehold,enableArtMarketPilot,chooseResidentAction}").replace("import {outdoorCellAt} from '../src/lot-surface.js';","import {outdoorCellAt} from '../src/lot-surface.js';\nimport {constructionContains} from '../src/construction.js';").replace(anchor,extra+anchor.replace('food,care','food,wardrobeCases,care')))
 try:subprocess.run(['node','tests/a5-world-seed.mjs','../seed.json'],cwd='game',check=True)
 finally:seed.write_bytes(old)
 assert blob(seed.read_bytes())=='054062a69f2240a07fc6cbd6f0be06e7b6a8345e'
 t=driver.decode()
 # This scoped qualification adds steady measurements and persisted exits.
 # Keep all native/skin gates; budget each explicit job independently.
 if os.environ.get('B26_R15') in ('cost','source-only'):
  budget=480 if os.environ['B26_R15']=='cost' else 180
  t=t.replace("timeout=780 if scope=='all' else 420",f"timeout=780 if scope=='all' else {budget}")
 start=t.index("   if scope in ('all','kitchen'):")
 end=t.index("   if scope in ('all','care'):",start)
 replacement="""   if scope=='kitchen':
    import runpy
    drawer=runpy.run_path('game/tests/b27-wardrobe-active.py')
    await drawer['run'](fresh=fresh,rows=rows,out=out,cases=m['wardrobeCases'])
    completed.append('kitchen')
"""
 browser.write_text(t[:start]+replacement+t[end:])
 print('B26_NATIVE_SEED_READY',flush=True)

PROBE="""async ({who,fixture})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 const {storageInspectionState,storageBodyProxyClearance,storageDigitEvidence,storageSegmentBoxGap}=await import('/src/storage-contact.mjs');
 const {meshyFurnitureSpec}=await import('/src/meshy-furniture-policy.js');
 await new Promise((resolve,reject)=>{const done=()=>{clearTimeout(timer);resolve();};const timer=setTimeout(()=>{app.off('frameend',done);reject(Error('frameend timeout'));},2500);app.once('frameend',done);});
 const root=__A5World.snapshot(),legacy=who==='alex'||who==='mira';
 const actor=legacy?__LifeSimGardenSessionQA().actors[who]:root.population.residentsById[who].actor;
 const item=app.root.findByName('F2 purchased / '+fixture),model=__LifeSimFurnitureVisualQA()[fixture];
 if(!item||!model)throw Error('Missing actual furniture '+fixture);
 const glb=item.findByName('Meshy furniture wardrobe.classic');
 const xyz=v=>[v.x,v.y,v.z],parts=[];
 if(glb)for(const name of ['carcass','door-right','door-left','drawer']){
  const node=glb.findByName(name);
  if(!node)throw Error('Missing actual part '+name);
  parts.push({name,position:xyz(node.getLocalPosition()),world:xyz(node.getPosition()),rotation:xyz(node.getLocalEulerAngles()),
    meshes:node.findComponents('render').flatMap(c=>c.meshInstances).length});
 }
 const camera=app.root.findByName('Camera'),rect=app.graphicsDevice.canvas.getBoundingClientRect();
 const project=p=>{const s=camera.camera.worldToScreen(p);return s.z>0&&s.x>=0&&s.x<=rect.width&&s.y>=0&&s.y<=rect.height};
 const visible={fixture:project(item.getPosition().clone().add(new pc.Vec3(0,.65,0))),actor:project(new pc.Vec3(actor.position.x,1.25,actor.position.z))};
 const inv=new pc.Mat4().copy(item.getWorldTransform()).invert(),local=p=>xyz(inv.transformPoint(p));
 const cameraLocal=local(camera.getPosition());
 // Actual rig samples only, not a skin-contact solver. For configured
 // residents, resolve the unique visible wrist-pair rig nearest the
 // addressed actor, never the hidden procedural fallback.
 const effective=n=>{for(let p=n;p;p=p.parent)if(!p.enabled)return false;return true;};
 const legacyOwner=legacy?app.root.findByName(who==='alex'?'Meshy Alex visual':'Meshy Mira visual')?.children?.[0]:null;
 const pos=n=>n?xyz(n.getPosition()):null;
 const visibleHeads=[];
 if(!legacy){
  const walk=n=>{if(n.name==='head'&&effective(n))visibleHeads.push(n);for(const c of n.children||[])walk(c);};walk(app.root);
 }
 const owners=[];
 for(const h of visibleHeads){
  let n=h;while(n&&n!==app.root&&!n.findByName('wrist.R'))n=n.parent;
  if(!n||n===app.root||!n.findByName('wrist.L')||!effective(n.findByName('wrist.R'))||!effective(n.findByName('wrist.L')))continue;
  const hp=h.getPosition(),dist=Math.hypot(hp.x-actor.position.x,hp.z-actor.position.z);
  owners.push({n,dist});
 }
 owners.sort((a,b)=>a.dist-b.dist);
 const identified=owners.length&&owners[0].dist<=.45&&(owners.length===1||owners[1].dist-owners[0].dist>.30);
 const owner=legacy?legacyOwner:identified?owners[0].n:null;
 const bones={},boneNodes={};
 if(owner){
  for(const side of ['R','L'])for(const [part,cas,native] of [['arm','upperarm01','Arm'],['fore','lowerarm01','ForeArm'],['hand','wrist','Hand'],['foot','foot','Foot']]){
   const b=owner.findByName(legacy?'mixamorig:'+(side==='R'?'Right':'Left')+native:cas+'.'+side);
   if(b&&effective(b)){bones[side+'-'+part]=local(b.getPosition());boneNodes[side+'-'+part]=b.name;}
  }
  const h=owner.findByName(legacy?'mixamorig:Head':'head');if(h&&effective(h))bones.head=local(h.getPosition());
 }
 const pose={available:!!owner,owner:owner?.name??null,candidates:owners.map(x=>({name:x.n.name,distance:x.dist})),
  bones,boneNodes,clip:legacy?owner?.anim?.baseLayer?.activeState??null:__A5World.stats().find(r=>r.id===who)?.clip??null,
  facing:__A5World.facingFrame(who),casStats:legacy?null:__A5World.stats().find(r=>r.id===who)??null,
  actorFixture:local(new pc.Vec3(actor.position.x,item.getPosition().y,actor.position.z)),ownerPosition:pos(owner)};
 const profile=meshyFurnitureSpec(model.sku)?.articulation,state=storageInspectionState(actor.action,fixture,profile);
 const contact=window.__LifeSimStorageContactQA?.(fixture),contactLocal=contact?{...contact,handles:contact.handles.map(h=>({...h,point:local(new pc.Vec3(...h.point)),axis:xyz(inv.transformVector(new pc.Vec3(...h.axis)).normalize()),outward:xyz(inv.transformVector(new pc.Vec3(...h.outward)).normalize())}))}:null;
 const reachObserved=contactLocal?.handles.map(h=>({id:h.id,distances:['R','L'].map(side=>{
  const a=bones[side+'-arm'],e=bones[side+'-fore'],w=bones[side+'-hand'];
  return a&&e&&w?{side,armLength:Math.hypot(...a.map((v,k)=>v-e[k]))+Math.hypot(...e.map((v,k)=>v-w[k])),shoulderToSurface:Math.hypot(...a.map((v,k)=>v-h.point[k])),wristToSurface:Math.hypot(...w.map((v,k)=>v-h.point[k]))}:null;
 })}))??[];
 const reach=window.__LifeSimStorageReachQA?.(who)??null,rig=window.__LifeSimStorageBonesQA?.(who)??null;
 const rigLocal=rig?{...rig,head:local(new pc.Vec3(...rig.head)),spine:local(new pc.Vec3(...rig.spine)),pelvis:local(new pc.Vec3(...rig.pelvis)),base:local(new pc.Vec3(...rig.base)),hands:Object.fromEntries(Object.entries(rig.hands).map(([side,h])=>[side,Object.fromEntries(Object.entries(h).map(([k,p])=>[k,k==='digits'?p.map(chain=>chain.map(v=>local(new pc.Vec3(...v)))):k==='knuckles'?p.map(v=>local(new pc.Vec3(...v))):local(new pc.Vec3(...p))]))]))}:null;
 let bodyCheck=null;
 if(rigLocal){
  const r=rigLocal,h=Object.values(r.hands),sh=h.map(v=>v.shoulder),centre=sh[0].map((v,i)=>(v+sh[1][i])/2),width=Math.hypot(...sh[0].map((v,i)=>v-sh[1][i])),radius=Math.min(.14,Math.max(.09,.30*width));
  const segments=[{name:'pelvis',a:r.pelvis,b:r.pelvis,radius:.13},{name:'trunk',a:r.pelvis,b:r.spine,radius},{name:'chest',a:r.spine,b:centre,radius},{name:'neck',a:centre,b:r.head,radius:.09},{name:'head',a:r.head,b:r.head,radius:.12},
    ...h.flatMap((v,i)=>[{name:'shoulder-'+i,a:sh[i],b:sh[i],radius:.09},{name:'thigh-'+i,a:v.thigh,b:v.shin,radius:.09},{name:'shin-'+i,a:v.shin,b:v.foot,radius:.07},{name:'foot-'+i,a:v.foot,b:v.foot,radius:.075}])];
  bodyCheck=storageBodyProxyClearance(profile?.bodyClearance,segments);
 }
 // Diagnostic only. Follow the actual visible rig's skin weights and the
 // actual loaded metal triangles, not the digit plan's centreline proxy.
 // The pinned PlayCanvas 2.24.1 matrices transform model-space vertices
 // into the same completed render frame; active positional morph deltas
 // are included. Never ask the engine to update pose or skin here.
 function readHandSurface(side,frame,h){
  const eps=1e-6,areaEps=1e-14,padNear=.004;
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const finite=a=>a.length===3&&a.every(Number.isFinite);
  const distance=(a,b)=>Math.hypot(...sub(a,b));
  const require=(ok,reason)=>{if(!ok)throw Error(reason);};
  const bounds=pts=>({min:[0,1,2].map(k=>Math.min(...pts.map(p=>p[k]))),max:[0,1,2].map(k=>Math.max(...pts.map(p=>p[k])))});
  const gap=(p,b)=>Math.hypot(...p.map((v,k)=>Math.max(b.min[k]-v,0,v-b.max[k])));
  const area=poly=>{
   let a=0;
   for(let i=1;i<poly.length-1;i++)a+=Math.hypot(...cross(sub(poly[i],poly[0]),sub(poly[i+1],poly[0])))/2;
   return a;
  };
  function interiorArea(tri,b){
   let poly=tri;
   for(let k=0;k<3;k++)for(const sign of [-1,1]){
    const bound=sign===1?b.max[k]-eps:b.min[k]+eps;
    const next=[];
    for(let i=0;i<poly.length;i++){
     const a=poly[i],z=poly[(i+1)%poly.length],da=sign*(a[k]-bound),dz=sign*(z[k]-bound);
     if(da<=0)next.push(a);
     if((da<=0)!==(dz<=0)){const t=da/(da-dz);next.push(a.map((v,j)=>v+(z[j]-v)*t));}
    }
    poly=next;if(!poly.length)return 0;
   }
   return area(poly);
  }
  // Controls include an entirely embedded triangle, mere contact and a
  // crossing triangle with all three source vertices outside the volume.
  const unit={min:[-1,-1,-1],max:[1,1,1]},flat=z=>[[0,0,z],[.5,0,z],[0,.5,z]];
  require(Math.abs(interiorArea(flat(0),unit)-.125)<1e-12&&interiorArea(flat(1),unit)===0&&
   interiorArea(flat(2),unit)===0&&interiorArea([[-2,0,0],[2,0,0],[0,2,0]],unit)>0,'skin clipping controls');
  // Work with the actual base/count/indexed primitive used for rendering.
  function geometry(mesh){
   const positions=[],indices=[];mesh.getPositions(positions);
   require(positions.length>0&&positions.length%3===0,'missing loaded POSITION');
   const count=positions.length/3,primitive=mesh.primitive?.[0];
   require(primitive?.type===pc.PRIMITIVE_TRIANGLES&&Number.isInteger(primitive.base)&&Number.isInteger(primitive.count)&&primitive.count%3===0,'unsupported rendered topology');
   if(primitive.indexed)mesh.getIndices(indices);
   const ids=primitive.indexed?indices.slice(primitive.base,primitive.base+primitive.count):Array.from({length:primitive.count},(_,i)=>primitive.base+i);
   require(ids.length===primitive.count&&ids.every(i=>Number.isInteger(i)&&i>=0&&i<count),'invalid actual triangle indices');
   return {positions,count,ids};
  }
  // The pinned Q-D2 upper metal primitive is six closed, separately
  // authored cuboids. Recover their actual loaded faces in fixture space;
  // verify all eight corners, six faces and two triangles per face. Do not
  // substitute the smaller clear-span proxy for the physical bar length.
  const metal=glb.findComponents('render').filter(r=>r.enabled&&effective(r.entity)).flatMap(r=>r.meshInstances||[]).filter(mi=>mi.visible!==false).map(mi=>({mi,g:geometry(mi.mesh)})).filter(({g})=>g.ids.length===108);
  require(metal.length===2,'two actual three-box hardware primitives required');const boxes=[];
  for(const {mi:metalMi,g:metalG} of metal){
   const metalWorld=metalMi.node.getWorldTransform().clone(),metalInverse=new pc.Mat4().copy(metalWorld).invert(),fixtureWorld=item.getWorldTransform().clone();
   const toBox=p=>xyz(metalInverse.transformPoint(fixtureWorld.transformPoint(new pc.Vec3(...p))));
   const point=i=>metalG.positions.slice(i*3,i*3+3);
   for(let offset=0;offset<metalG.ids.length;offset+=36){
    const pts=metalG.ids.slice(offset,offset+36).map(point),b=bounds(pts),corners=new Set(),counts=[0,0,0,0,0,0];
    require(pts.every(finite)&&b.max.every((v,k)=>v-b.min[k]>.005),'invalid actual metal box');
    for(const p of pts){const bits=p.map((v,k)=>Math.abs(v-b.min[k])<1e-5?0:Math.abs(v-b.max[k])<1e-5?1:-1);require(!bits.includes(-1),'actual local metal is not cuboid');corners.add(bits.join(''));}
    for(let i=0;i<pts.length;i+=3){const tri=pts.slice(i,i+3),planes=[];for(let k=0;k<3;k++)for(const bit of [0,1])if(tri.every(p=>Math.abs(p[k]-(bit?b.max[k]:b.min[k]))<1e-5))planes.push(k*2+bit);require(planes.length===1&&area(tri)>1e-8,'invalid actual metal face');counts[planes[0]]++;}
    require(corners.size===8&&counts.every(n=>n===2),'incomplete actual cuboid');
    const centre=b.min.map((v,k)=>(v+b.max[k])/2);b.centre=local(metalWorld.transformPoint(new pc.Vec3(...centre)));b.size=sub(b.max,b.min);b.toBox=toBox;b.boxToFixture=Array.from(new pc.Mat4().mul2(inv,metalWorld).data);
    b.kind=Math.abs(b.size[0]-.02)<1e-5&&Math.abs(b.size[1]-.30)<1e-5&&Math.abs(b.size[2]-.02)<1e-5?'bar':Math.abs(b.size[0]-.02)<1e-5&&Math.abs(b.size[1]-.02)<1e-5&&Math.abs(b.size[2]-.074)<1e-5?'support':'unknown';
    require(b.kind!=='unknown','unexpected physical hardware dimensions');boxes.push(b);
   }
  }
  require(boxes.length===6&&boxes.filter(b=>b.kind==='bar').length===2,'incomplete two-door hardware');
  const bars=boxes.filter(b=>b.kind==='bar'&&distance(b.centre,frame.point)<1e-5);require(bars.length===1,'actual moving bar does not match chosen handle');
  const bar=bars[0],digits=['Thumb','Index','Middle','Ring','Pinky'],word=side==='R'?'Right':'Left';
  const wristName=legacy?'mixamorig:'+word+'Hand':'wrist.'+side;
  const groups=['Palm',...digits,'Forearm','UpperArm'],stats=Object.fromEntries(groups.map(name=>[name,{vertices:0,nearVertices:0,minBarGap:null}]));
  function groupOf(name){
   if(name===wristName||!legacy&&/^metacarpal\\d+\\.[RL]$/.test(name)&&name.endsWith('.'+side))return 'Palm';
   if(legacy){
    for(const d of digits)if(name.startsWith('mixamorig:'+word+'Hand'+d))return d;
    if(name==='mixamorig:'+word+'ForeArm')return 'Forearm';
    if(name==='mixamorig:'+word+'Arm')return 'UpperArm';
   }else{
    for(let i=0;i<digits.length;i++)if(name.startsWith('finger'+(i+1)+'-')&&name.endsWith('.'+side))return digits[i];
    if(/^lowerarm\\d+\\.[RL]$/.test(name)&&name.endsWith('.'+side))return 'Forearm';
    if(/^upperarm\\d+\\.[RL]$/.test(name)&&name.endsWith('.'+side))return 'UpperArm';
   }
   return null;
  }
  const visibleMeshes=app.root.findComponents('render').filter(r=>r.enabled&&effective(r.entity)).flatMap(r=>r.meshInstances||[]).filter(mi=>mi.visible!==false&&mi.skinInstance);
  const matching=visibleMeshes.filter(mi=>mi.skinInstance.bones?.some(b=>b.name===wristName&&b.getPosition().distance(new pc.Vec3(...h.wrist))<1e-5));
  const wristNodes=new Set(matching.flatMap(mi=>mi.skinInstance.bones.filter(b=>b.name===wristName&&b.getPosition().distance(new pc.Vec3(...h.wrist))<1e-5)));
  require(matching.length>0&&wristNodes.size===1,'actual selected skin owner unresolved');
  const wrist=[...wristNodes][0],cache=window.__B26SkinTopologyCache||(window.__B26SkinTopologyCache=new WeakMap());
  let meshCount=0,vertexCount=0,faceCount=0,overlappingFaces=0,insideVertexOccurrences=0,areaInside=0,maxDepth=0,paletteError=0,maxMorphDelta=0;
  const sources=[],examples=[];
  for(const mi of matching){
   const skin=mi.skinInstance,binds=skin.skin?.inverseBindPose,bones=skin.bones,names=bones.map(b=>b.name);
   require(bones.includes(wrist)&&binds?.length===bones.length&&skin.matrices?.length===bones.length,'missing actual skin bind/palette');
   const key=side+':'+names.join('|');let source=cache.get(mi);
   if(!source||source.mesh!==mi.mesh||source.key!==key){
    const g=geometry(mi.mesh),joints=[],weights=[];
    mi.mesh.getVertexStream(pc.SEMANTIC_BLENDINDICES,joints);mi.mesh.getVertexStream(pc.SEMANTIC_BLENDWEIGHT,weights);
    require(joints.length===g.count*4&&weights.length===g.count*4,'missing four-weight skin data');
    const labels=names.map(groupOf),members=new Map(),vertices=new Map();
    for(let i=0;i<g.count;i++){
     const member={};let sum=0;
     for(let k=0;k<4;k++){
      const j=joints[i*4+k],w=weights[i*4+k];
      require(Number.isFinite(w)&&w>=0&&Number.isInteger(j)&&j>=0&&j<bones.length,'invalid actual skin weight');
      sum+=w;const label=labels[j];if(label&&w>0)member[label]=(member[label]||0)+w;
     }
     if(Object.values(member).some(w=>w>1e-6)){require(Math.abs(sum-1)<1e-4,'unnormalized selected skin weight');members.set(i,member);}
    }
    const faces=[];
    for(let i=0;i<g.ids.length;i+=3){const ids=g.ids.slice(i,i+3);if(ids.some(id=>members.has(id)))faces.push(ids);}
    for(const id of new Set(faces.flat())){
     const influences=[];
     let sum=0;
     for(let k=0;k<4;k++){const w=weights[id*4+k],j=joints[id*4+k];sum+=w;if(w>0)influences.push([j,w]);}
     require(Math.abs(sum-1)<1e-4&&influences.length>0,'unnormalized adjacent face weight');
     vertices.set(id,{point:g.positions.slice(id*3,id*3+3),influences,member:members.get(id)||{}});
    }
    source={mesh:mi.mesh,key,count:g.count,faces,vertices};cache.set(mi,source);
   }
   if(!source.faces.length)continue;
   meshCount++;
   const matrices=bones.map((b,j)=>new pc.Mat4().mul2(b.getWorldTransform(),binds[j])),modelWorld=mi.node.getWorldTransform(),morph=mi.morphInstance;
   const targets=morph?.morph?.targets||[],active=[];
   for(let i=0;i<targets.length;i++){
    const weight=morph.getWeight(i);
    require(Number.isFinite(weight),'nonfinite active morph weight');
    if(Math.abs(weight)>1e-5&&targets[i].morphPositions){
     const deltas=targets[i].deltaPositions;
     require(deltas?.length===source.count*3,'active morph source unavailable');active.push({weight,deltas});
    }
   }
   const actual=new Map();
   for(const [id,v] of source.vertices){
    const p=new pc.Vec3(...v.point),delta=new pc.Vec3();
    for(const target of active)delta.add(new pc.Vec3(target.deltas[id*3],target.deltas[id*3+1],target.deltas[id*3+2]).mulScalar(target.weight));
    maxMorphDelta=Math.max(maxMorphDelta,delta.length());p.add(delta);
    const world=new pc.Vec3(),palette=new pc.Vec3();
    for(const [j,w] of v.influences){
     world.add(matrices[j].transformPoint(p).mulScalar(w));
     palette.add(skin.matrices[j].transformPoint(p).mulScalar(w));
    }
    const worldPalette=modelWorld.transformPoint(palette);
    paletteError=Math.max(paletteError,world.distance(worldPalette));
    const q=local(worldPalette);require(finite(q),'nonfinite actual skin vertex');actual.set(id,q);
    for(const [name,weight] of Object.entries(v.member))if(weight>=.5){
     const s=stats[name],d=gap(bar.toBox(q),bar);s.vertices++;if(d<=padNear)s.nearVertices++;
     s.minBarGap=s.minBarGap===null?d:Math.min(s.minBarGap,d);
    }
    for(const b of boxes){
     const inBox=b.toBox(q),depth=Math.min(...inBox.flatMap((v,k)=>[v-b.min[k],b.max[k]-v]));
     if(depth>eps){insideVertexOccurrences++;maxDepth=Math.max(maxDepth,depth);}
    }
   }
   vertexCount+=actual.size;faceCount+=source.faces.length;
   for(let i=0;i<source.faces.length;i++){
    const fixtureTriangle=source.faces[i].map(id=>actual.get(id));
    for(let j=0;j<boxes.length;j++){
     const b=boxes[j],tri=fixtureTriangle.map(b.toBox);
     if([0,1,2].some(k=>tri.every(p=>p[k]<b.min[k]+eps)||tri.every(p=>p[k]>b.max[k]-eps)))continue;
     const a=interiorArea(tri,b);
     if(a>areaEps){overlappingFaces++;areaInside+=a;if(examples.length<12)examples.push({mesh:mi.node.name,face:i,box:j,kind:b.kind,area:a,triangle:tri});}
    }
   }
   sources.push({node:mi.node.name,vertices:actual.size,faces:source.faces.length,activePositionMorphs:active.length});
  }
  const complete=meshCount>0&&vertexCount>0&&faceCount>0&&['Palm',...digits].every(d=>stats[d].vertices>0);
  // A true grasp needs a sampled skin surface near the bar, not just
  // a legal bone path: two long digits and an opposing thumb or palm.
  const nearDigits=digits.slice(1).filter(d=>stats[d].nearVertices>0);
  const nearOpposition=stats.Thumb.nearVertices>0||stats.Palm.nearVertices>0;
  return {ready:complete&&paletteError<=.0001&&overlappingFaces===0&&insideVertexOccurrences===0&&nearDigits.length>=2&&nearOpposition,
   complete,side,boxes,stats,sources,meshCount,vertexCount,faceCount,overlappingFaces,insideVertexOccurrences,areaInside,maxDepth,paletteError,maxMorphDelta,nearDigits,nearOpposition,examples,
   scope:'selected hand and arm weighted triangle surface versus both actual bars and four supports; nominal active morph data and completed skin palette, not full cabinet/body collision or GPU pixel readback',boundaryEpsilon:eps,nearThreshold:padNear};
 }
 let palmCheck=null,fingerCheck=null,skinCheck=null;
 if(rig&&reach?.side&&reach?.handle){
  const h=rig.hands[reach.side],frame=contactLocal?.handles.find(h=>h.id===reach.handle);
  if(h&&frame){
   const w=inv.transformPoint(new pc.Vec3(...h.wrist)),pts=h.knuckles.map(p=>inv.transformPoint(new pc.Vec3(...p))),across=pts[0].clone().sub(pts[3]),width=across.length();
   across.normalize();const forward=pts.reduce((a,p)=>a.add(p),new pc.Vec3()).mulScalar(.25).sub(w);forward.sub(across.clone().mulScalar(forward.dot(across)));const length=forward.length();forward.normalize();
   const palmar=new pc.Vec3().cross(forward,across).normalize().mulScalar(reach.side==='R'?-1:1);
   const acrossOffset=pts.reduce((a,p)=>a.add(p),new pc.Vec3()).mulScalar(.25).sub(w).dot(across);
   const {STORAGE_HAND_CALIBRATIONS}=await import('/src/storage-hand-calibrations.mjs'),calibration=STORAGE_HAND_CALIBRATIONS.find(p=>p.key===reach.handCalibration?.key&&p.side===reach.side),parameters=calibration?.parameters;
   const p=w.clone().add(across.clone().mulScalar(acrossOffset)).add(forward.clone().mulScalar(length-frame.section[0]/2-.010-(parameters?.[0]??0))).add(palmar.clone().mulScalar(.16*width-(parameters?.[1]??0))),anchor=new pc.Vec3(...frame.point).add(new pc.Vec3(...frame.outward).mulScalar(frame.section[1]/2));
   palmCheck={residual:p.distance(anchor),alignment:palmar.dot(new pc.Vec3(...frame.outward).mulScalar(-1)),actual:xyz(p),anchor:xyz(anchor),wrist:xyz(w),foot:Object.values(rig.hands).map(h=>local(new pc.Vec3(...h.foot)))};
   // Independent completed-frame positions in the actual moving bar frame.
   const centre=new pc.Vec3(...frame.point),axis=new pc.Vec3(...frame.axis).mulScalar(reach.side==='R'?-1:1),inward=new pc.Vec3(...frame.outward).mulScalar(-1),normal=inward.clone().mulScalar(reach.side==='R'?-1:1),f=new pc.Vec3().cross(axis,normal).normalize();
   const names=['Thumb','Index','Middle','Ring','Pinky'];
   const digits=(h.digits||[]).map((chain,i)=>{
    const coords=chain.map(v=>{const q=inv.transformPoint(new pc.Vec3(...v)).sub(centre);return [q.dot(axis),q.dot(f),q.dot(inward)];});
    // Only physical bone safety is inferred from joint centres. Surface
    // contact/proximity comes from the independently reconstructed skin.
    const lengths=coords.slice(1).map((p,j)=>Math.hypot(...p.map((v,k)=>v-coords[j][k]))),gap=Math.min(...coords.slice(1).map((p,j)=>storageSegmentBoxGap(coords[j],p,[.09,frame.section[0]/2,frame.section[1]/2])));
    const e={lengths,gap,ready:coords.every(p=>p.every(Number.isFinite))&&lengths.every(v=>v>=.004&&v<=.15)&&gap>=.001};
    return {name:names[i],count:chain.length,coords,evidence:e};
   });
   fingerCheck={digits,ready:digits.length===5&&digits.every(d=>d.count===(legacy?4:3)&&d.evidence?.ready)};
   if(['reach','opening','inspect','closing','release'].includes(state?.phase)){
    try{skinCheck=readHandSurface(reach.side,frame,h);}
    catch(e){skinCheck={ready:false,reason:String(e?.stack||e),side:reach.side};}
   }
  }
 }
 return {minutes:root.minutes,paused:root.paused,action:actor.action,position:actor.position,model,parts,visible,cameraLocal,pose,storagePhase:state,contactLocal,reachObserved,reach,rig,rigLocal,bodyCheck,palmCheck,fingerCheck,skinCheck,
  weight:state?.amount??0,item:root.world.furniture.instances.find(i=>i.instanceId===fixture),credits:root.shop.credits,
  version:root.version,rigStatus:legacy?null:__A5World.stats().find(r=>r.id===who)?.status};
}"""


# Tests inject this independent observer only for bounded whole-cabinet
# witnesses. These files are never copied into the production Pages runtime.
BODY_PROBE=PROBE.replace('async ({who,fixture})=>{','async ({who,fixture,bodySurface=true})=>{')
_BODY_MARKER=' return {minutes:root.minutes,paused:root.paused,action:actor.action'
assert _BODY_MARKER in BODY_PROBE
BODY_PROBE=BODY_PROBE.replace(_BODY_MARKER,P('game/tests/storage-triangle-surface.mjs').read_text().replace('export ','')+'\n'+P('game/tests/b27-wardrobe-body-block.js').read_text()+'\n return {fullSurfaceCheck,minutes:root.minutes,paused:root.paused,action:actor.action')

def qualify(s,identity=None):
 m=s['model'];assert m['phase']=='ready' and m['sku']=='wardrobe.classic' and m['modelMeshes']==6 and not m['fallbackEnabled'] and not m['missingParts'],s
 if identity is not None:assert m['modelId']==identity,s
 profile=G_W1_PROFILE;nodes=G_W1_NODES
 assert len(m['nativeParts'])==3 and len(s['parts'])==4,s
 for actual,expected in zip(s['parts'],nodes[1:]):
  assert actual['name']==expected['name'],s
  assert math.dist(actual['position'],expected['translation'])<=.00001,s
  sign=-1 if actual['name']=='door-right' else 1 if actual['name']=='door-left' else 0
  assert math.dist(actual['rotation'],[0,sign*20*s['weight'],0])<=.001,s
  assert actual['meshes']==(2 if sign else 1),s
 contact=s['contactLocal'];assert contact and contact['modelId']==m['modelId'] and abs(contact['amount']-s['weight'])<=.001 and len(contact['handles'])==2,s
 for desc,h in zip(profile['articulation']['parts'][:2],contact['handles']):
  rest=next(n['translation']for n in nodes if n['name']==desc['name']);angle=desc['rotation'][1]*s['weight']*math.pi/180;c=math.cos(angle);q=math.sin(angle);p=desc['handles'][0]['point']
  assert h['part']==desc['name'] and h['status']=='grasp-preview',s
  assert math.dist(h['point'],[rest[0]+c*p[0]+q*p[2],rest[1]+p[1],rest[2]-q*p[0]+c*p[2]])<=.001,s
  assert math.dist(h['axis'],[0,1,0])<=.001 and math.dist(h['outward'],[-q,0,-c])<=.001,s
 phase=s['storagePhase'];assert phase and 0<=phase['amount']<=1 and 0<=phase['reachWeight']<=1,s
 if phase['phase']=='reach':assert phase['amount']==0,s
 if phase['phase'] in ('opening','inspect','closing'):assert phase['reachWeight']==1,s
 if phase['phase']=='release':assert phase['amount']==0,s
 assert s['version']==1 and s['item']['itemDefinitionId']=='wardrobe.classic' and s['item']['purchasePriceCredits']==510,s

async def run(*,fresh,rows,out,cases):
 helper=runpy.run_path('game/tests/prep-worktop-browser.py');original_focus=helper['focus_ready']
 async def focus(page,fixture,yaw,*,native_tap=False):
  r=await original_focus(page,fixture,yaw,native_tap=native_tap);assert r['ok'],r
  await page.locator('#game-canvas').dispatch_event('wheel',{'deltaY':200,'deltaX':0,'bubbles':True,'cancelable':True})
  return r
 assert len(cases)==4 and [c['yaw'] for c in cases]==[0,90,180,270] and [c['who'] for c in cases][-2:]==['alex','mira']
 if os.environ.get('B27_CASE_ONLY'):
  assert os.environ['B27_CASE_ONLY'] in [c['who'] for c in cases], 'unknown wardrobe shard'
  cases=[c for c in cases if c['who']==os.environ['B27_CASE_ONLY']]
  assert len(cases)==1
 folder=out/'drawer-retail';folder.mkdir(parents=True,exist_ok=True)
 reports=[];source_probe={}
 if os.environ.get('B26_R15')=='source-only':
  await asyncio.wait_for(runpy.run_path('game/tests/b26-bounded-probes.py')['unsupported_probe'](fresh=fresh,rows=rows,case=cases[0],focus=focus,probe=PROBE,qualify=qualify,folder=folder),timeout=100)
  (folder/'source-only-result.json').write_text(json.dumps({'status':'UNSUPPORTED_SOURCE_FALLBACK_PASS','scope':'one actual unknown source before native admission, original gesture preserved, canonical source recovery; not four-source lifecycle proof'},indent=2))
  return
 async def retail_ownership(page,case,closed):
  target=case['fixture'];who=case['who'];wallet=closed['credits'];original=closed['item'];identity=closed['model']['modelId']
  action=lambda name:page.locator('[data-parcel-action="'+name+'"]')
  read=lambda:page.evaluate(PROBE,{'who':who,'fixture':target})
  async def model_ready():
   await page.wait_for_function("(id)=>{const s=__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='wardrobe.classic'&&s.modelMeshes===6&&!s.fallbackEnabled&&s.nativeParts.length===3}",arg=target,timeout=30000)
  await page.locator('#home-open').tap();await page.locator('#home-furnish').tap()
  await action('group:owned').tap();await action('select:'+target).tap();await action('move').tap();await action('auto').tap()
  assert await action('apply').is_enabled(),await page.locator('#parcel-editor').inner_text()
  # Select a position which the real domain admits in both orientations.
  # This is read-only preflight; only a trusted canvas touch changes preview.
  pose=await page.evaluate("""async(id)=>{
   const {proposeFurnitureMove}=await import('/src/furniture-layout.js'),{getActor}=await import('/src/household.js'),{residentIdsForSimulation}=await import('/src/resident-activity-runtime.js');
   const root=__A5World.snapshot(),item=root.world.furniture.instances.find(i=>i.instanceId===id),opts={residents:residentIdsForSimulation(root).map(who=>getActor(root,who).position),construction:root.world.construction,outdoors:root.world.outdoors};
   return [[8.5,-2.5],[10.5,-2.5],[12,-2.5],[8.5,0],[10.5,0],[12,0],[8.5,2.5]].map(([x,z])=>({x,z,yaw:item.yaw})).find(p=>(p.x!==item.x||p.z!==item.z)&&[0,90].every(turn=>proposeFurnitureMove(root.world.furniture,id,{...p,yaw:(p.yaw+turn)%360},opts).ok))??null;
  }""",target)
  assert pose,('no safe native dual-orientation editor position',who)
  project="""async(p)=>{const pc=await import('playcanvas'),app=pc.Application.getApplication(),c=app.root.findComponents('camera').find(c=>c.enabled&&c.entity.enabled),canvas=document.querySelector('#game-canvas'),rect=canvas.getBoundingClientRect(),s=c.worldToScreen(new pc.Vec3(p.x,0,p.z)),x=Math.round(rect.left+s.x),y=Math.round(rect.top+s.y);return {x,y,canvas:document.elementFromPoint(x,y)===canvas};}"""
  point=None
  for _ in range(12):
   point=await page.evaluate(project,pose)
   if point['canvas']:break
   await action('zoom-out').tap();await page.evaluate('()=>new Promise(requestAnimationFrame)')
  assert point and point['canvas'],('placement point not reachable by canvas touch',pose,point)
  await page.touchscreen.tap(point['x'],point['y'])
  assert await action('apply').is_enabled(),await page.locator('#parcel-editor').inner_text()
  await action('apply').tap();moved=await read();qualify(moved,identity)
  assert abs(moved['item']['x']-pose['x'])<=.001 and abs(moved['item']['z']-pose['z'])<=.001,moved
  assert (moved['item']['x'],moved['item']['z'])!=(original['x'],original['z']) and moved['credits']==wallet,moved
  await action('group:owned').tap();await action('select:'+target).tap();await action('rotate').tap()
  blocked=[];rotation=90
  for rotation in (90,180,270):
   if await action('apply').is_enabled():break
   rejected=await read();qualify(rejected,identity)
   assert rejected['item']==moved['item'] and rejected['credits']==wallet,rejected
   blocked.append({'delta':rotation,'feedback':await page.locator('#parcel-editor').inner_text()})
   if rotation<270:await action('turn').tap()
  assert await action('apply').is_enabled(),('no safe native changed cardinal rotation',blocked)
  await action('apply').tap();rotated=await read();qualify(rotated,identity)
  assert rotated['item']['yaw']==(moved['item']['yaw']+rotation)%360 and rotated['credits']==wallet,rotated
  await action('group:owned').tap();await action('select:'+target).tap();await action('store').tap()
  await page.wait_for_function("(id)=>__A5World.snapshot().world.furniture.instances.find(i=>i.instanceId===id).location==='storage'",arg=target)
  stored=await page.evaluate('()=>__A5World.snapshot()');visual=await page.evaluate('(id)=>__LifeSimFurnitureVisualQA?.()[id]??null',target)
  assert not visual or visual['modelMeshes']==0,visual
  assert stored['shop']['credits']==wallet and len([i for i in stored['world']['furniture']['instances'] if i['instanceId']==target])==1,stored
  await action('group:storage').tap();card=page.locator('.furnish-storage-card').filter(has_text='№'+target);await card.get_by_role('button',name='↩ Разместить',exact=True).tap()
  assert await action('apply').is_enabled(),await page.locator('#parcel-editor').inner_text()
  await action('apply').tap();await model_ready();restored=await read();qualify(restored)
  assert restored['item']['location']=='home' and restored['item']['purchasePriceCredits']==510 and restored['credits']==wallet and restored['item']['instanceId']==target,restored
  # Residents are intentionally hidden in the furniture editor. Their normal
  # visibility gate applies again only after leaving it and reloading life.
  await action('exit').tap();await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await rows(page,2);await model_ready();cold=await read();qualify(cold)
  assert cold['item']==restored['item'] and cold['credits']==wallet and cold['version']==1,cold
  await page.screenshot(path=str(folder/(who+'-retail-cold.png')))
  print('B26_RETAIL_OWNERSHIP_PASS',who,flush=True)
  return {'original':original,'moved':moved,'rotationDelta':rotation,'blockedPreviews':blocked,'rotated':rotated,'storedVisual':visual,'restored':restored,'cold':cold}
 async def one(case):
  who=case['who'];target=case['fixture'];ctx,page=await fresh(case['root'],record=case['yaw'] in (0,180))
  read=lambda:page.evaluate(PROBE,{'who':who,'fixture':target})
  body_receipts=[]
  async def body_read(label,expected=None):
   try:s=await page.evaluate(BODY_PROBE,{'who':who,'fixture':target})
   except Exception as error:
    s=await read();s['fullSurfaceCheck']={'ready':False,'complete':False,'error':str(error)}
   qualify(s,expected);body=s.get('fullSurfaceCheck') or {}
   if label in ('closing','release') and s['storagePhase']['phase']!=label:
    body={**body,'ready':False,'requestedPhaseMismatch':{'expected':label,'actual':s['storagePhase']}};s['fullSurfaceCheck']=body
   body_receipts.append({'label':label,'state':s})
   (folder/(who+'-body-surface.json')).write_text(json.dumps(body_receipts,indent=2))
   # Collect every independent actor before the new gate; an unavailable
   # observation is retained as a failure and can never become a skipped PASS.
   return s
  async def ready():
   await rows(page,2)
   await page.wait_for_function("(id)=>{const s=__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='wardrobe.classic'&&s.modelMeshes===6&&!s.fallbackEnabled&&s.nativeParts.length===3}",arg=target,timeout=30000)
  async def pause(value):
   if (await read())['paused']!=value:await page.locator('#pause-btn').tap()
   assert (await read())['paused']==value
  async def front_review(label,held):
   # Both views from the front hemisphere in instance coordinates; actual
   # camera is measured after completed-frame focus, not assumed by yaw.
   receipts=[]
   for name,yaw in [('front-right',125-case['yaw']),('front-left',235-case['yaw'])]:
    view=await focus(page,target,yaw);assert view['ok'],view
    state=await read();qualify(state,held['model']['modelId'])
    assert state['paused'] and state['action']==held['action'] and state['parts']==held['parts'],state
    assert state['cameraLocal'][2]<-1 and abs(state['cameraLocal'][0])>1,state
    assert state['visible']['fixture'] and state['visible']['actor'],state
    await page.screenshot(path=str(folder/(who+'-'+label+'-'+name+'.png')))
    receipts.append({'view':name,'state':state})
   # Close views supplement the normal game camera; only the camera moves.
   # Keep the actual action, articulated parts and actor pose pinned.
   for name,yaw in [('grip-front-right',125-case['yaw']),('grip-front-left',235-case['yaw'])]:
    assert await page.evaluate('(a)=>__LifeSimFocusStorageGripQA(a.id,a.yaw,25,.85)',{'id':who,'yaw':yaw})
    await page.evaluate('()=>new Promise(requestAnimationFrame)')
    state=await read();qualify(state,held['model']['modelId'])
    assert state['paused'] and state['action']==held['action'] and state['parts']==held['parts'],state
    await page.screenshot(path=str(folder/(who+'-'+label+'-'+name+'.png')))
    receipts.append({'view':name,'state':state})
   (folder/(who+'-'+label+'-review.json')).write_text(json.dumps(receipts,indent=2))
   print('B26_FRONT_REVIEW',who,label,[(r['view'],r['state']['cameraLocal']) for r in receipts],flush=True)
   return receipts
  async def bounded():
   before=await read();qualify(before);identity=before['model']['modelId']
   assert before['paused'] and before['action'] is None and before['weight']==0,before
   pin=await page.evaluate("""async()=>{const r=await fetch('/assets/furniture/meshy-room-v1/wardrobe.classic.g-w1-e07d808f.glb');if(!r.ok)throw Error('asset HTTP '+r.status);const b=await r.arrayBuffer();return {bytes:b.byteLength,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')};}""")
   assert pin=={'bytes':394172,'sha256':'e07d808f50f020a3993562cb9df4e3fa0dceff36a5e0190e59c37295a8fc5b53'},pin
   await page.locator('#pick-'+who).tap()
   front=await focus(page,target,215-case['yaw']);assert front['ok'],front
   await page.screenshot(path=str(folder/(who+'-closed.png')))
   hit=await focus(page,target,35-case['yaw'],native_tap=True);assert hit['ok'],hit
   tap=hit['after']['nativeHit'];await page.touchscreen.tap(tap['x'],tap['y'])
   await page.locator('#action-sheet').wait_for(state='visible');await page.locator('#action-button').tap()
   camera=await focus(page,target,125-case['yaw']);assert camera['ok'],camera
   await pause(False);trace=[];route=[];using=[];deadline=time.monotonic()+26
   while time.monotonic()<deadline:
    s=await read();qualify(s,identity);a=s['action'] or {};trace.append(s)
    if a.get('id')=='wardrobe':
     assert a.get('targetInstanceId')==target,a
     if a.get('phase')=='walking':
      assert s['weight']==0,s
      route.append(s)
     elif a.get('phase')=='using':
      using.append(s)
      if s['storagePhase']['reachWeight']>=.9999 and not body_receipts:await body_read('contact-start',identity)
      if s['weight']>=.99 and s['visible']['fixture'] and s['visible']['actor']:break
    await page.wait_for_timeout(50)
   (folder/(who+'-trace.json')).write_text(json.dumps(trace,indent=2))
   assert route and using and using[-1]['weight']>=.99,('no native opening',trace[-5:])
   assert any(s['storagePhase']['phase']=='reach' and s['weight']==0 for s in using),('no reach lead-in',using)
   assert any(s['storagePhase']['phase']=='opening' and 0<s['weight']<.99 for s in using),('no observed partial opening',using)
   assert math.hypot(using[-1]['position']['x']-case['goal']['x'],using[-1]['position']['z']-case['goal']['z'])<=.065,using[-1]
   assert math.dist([before['position']['x'],before['position']['z']],[using[-1]['position']['x'],using[-1]['position']['z']])>=.9,using[-1]
   await pause(True);await page.wait_for_timeout(200)
   held=await read();await body_read('held-open',identity);await page.wait_for_timeout(250);still=await read()
   qualify(held,identity);qualify(still,identity)
   assert held['paused'] and held['weight']>=.99 and held['action']==still['action'] and held['minutes']==still['minutes'] and held['parts']==still['parts'],(held,still)
   await page.screenshot(path=str(folder/(who+'-held.png')))
   held_review=await front_review('held',held)
   if os.environ.get('B26_R15') in ('1','cost'):await runpy.run_path('game/tests/b26-bounded-probes.py')['performance_probe'](page,who,folder)
   await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await ready()
   camera=await focus(page,target,35-case['yaw']);assert camera['ok'],camera
   cold=await read();qualify(cold);await body_read('cold-open',cold['model']['modelId']);await page.wait_for_timeout(250);cold_still=await read();qualify(cold_still)
   assert cold['paused'] and cold['action']==held['action'] and cold['minutes']==held['minutes'] and cold['position']==held['position'],(held,cold)
   assert abs(cold['weight']-held['weight'])<=1e-6 and cold['parts']==cold_still['parts'],(cold,cold_still)
   for p,q in zip(held['parts'],cold['parts']):assert math.dist(p['position'],q['position'])<=.00001 and math.dist(p['rotation'],q['rotation'])<=.001,(p,q)
   await page.screenshot(path=str(folder/(who+'-cold.png')))
   cold_review=await front_review('cold',cold)
   if case is cases[0]:source_probe.update(case=case,root=await page.evaluate('()=>__A5World.snapshot()'))
   tail=[];identity=cold['model']['modelId'];complete=case['yaw'] in (0,270)
   camera=await focus(page,target,125-case['yaw']);assert camera['ok'],camera
   await page.evaluate('()=>new Promise(requestAnimationFrame)')
   if complete:
    await pause(False);deadline=time.monotonic()+25
    while time.monotonic()<deadline:
     s=await read();qualify(s,identity);tail.append(s)
     labels={r['label'] for r in body_receipts}
     if s['storagePhase']['phase']=='closing' and .2<s['weight']<.8 and 'closing' not in labels:await body_read('closing',identity)
     if s['storagePhase']['phase']=='release' and .2<s['storagePhase']['reachWeight']<.8 and 'release' not in labels:await body_read('release',identity)
     if not s['action'] and s['weight']==0:break
     await page.wait_for_timeout(50)
    assert tail and any(s['storagePhase']['phase']=='closing' and 0<s['weight']<.99 for s in tail),('missing closing motion',tail[-5:])
    assert any(s['storagePhase']['phase']=='release' and s['weight']==0 for s in tail),('missing closed release phase',tail[-5:])
   else:
    await page.locator('#pick-'+who).tap();await page.locator('#plan-peek').tap()
    await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap();await page.locator('#queue-close').tap()
    # Requested exit keeps the existing native owner until the same closing
    # and release timeline completes. Paused request remains paused/saveable.
    requested=await read();assert requested['paused'] and requested['action'],requested
    requested_root=await page.evaluate('()=>__A5World.snapshot()')
    await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await ready()
    resumed=await read();assert resumed['paused'] and resumed['action']==requested['action'] and resumed['parts']==requested['parts'],(requested,resumed)
    identity=resumed['model']['modelId']
    camera=await focus(page,target,125-case['yaw']);assert camera['ok'],camera
    await page.wait_for_function("id=>__LifeSimStorageReachQA?.(id)?.status==='palm-contact-preview'",arg=who,timeout=30000)
    restored_grasp=await read();qualify(restored_grasp,identity);assert restored_grasp['skinCheck']['ready'],restored_grasp
    await pause(False)
    deadline=time.monotonic()+12
    while time.monotonic()<deadline:
     s=await read();qualify(s,identity);tail.append(s)
     assert s['visible']['fixture'] and s['visible']['actor'],s
     labels={r['label'] for r in body_receipts}
     if s['storagePhase']['phase']=='closing' and .2<s['weight']<.8 and 'closing' not in labels:await body_read('closing',identity)
     if s['storagePhase']['phase']=='release' and .2<s['storagePhase']['reachWeight']<.8 and 'release' not in labels:await body_read('release',identity)
     if not s['action'] and s['weight']==0:break
     await page.wait_for_timeout(35)
    await pause(False)
   await page.wait_for_timeout(300);done=await read();qualify(done,identity)
   assert not done['action'] and done['weight']==0 and done['credits']==before['credits'] and done['item']==before['item'],done
   await body_read('exit',identity)
   body_labels={r['label'] for r in body_receipts}
   required_body={'contact-start','held-open','cold-open','exit'}|{'closing','release'}
   body_failures=[r for r in body_receipts if not r['state'].get('fullSurfaceCheck',{}).get('ready')]
   body_failures.extend({'missingLabel':label} for label in required_body-body_labels)
   (folder/(who+'-body-surface-failures.json')).write_text(json.dumps(body_failures,indent=2))
   print('B26_BODY_SURFACE_RESULT',who,len(body_receipts),'failed',len(body_failures),flush=True)
   await page.screenshot(path=str(folder/(who+'-exit.png')))
   # Collect all four rigs before applying the new palm gate. A failed
   # trial remains a failure, with actual evidence retained for diagnosis.
   reach_samples=[s for s in using+tail if s['storagePhase']['phase'] in ('opening','inspect','closing') and s['storagePhase']['reachWeight']>=.9999]+[held,still,cold,cold_still]+[x['state'] for x in held_review+cold_review]
   reach_failures=[];finger_failures=[];skin_failures=[]
   transition_samples=[s for s in using+tail if (s.get('storagePhase') or {}).get('phase') in ('reach','release') and 0<(s.get('storagePhase') or {}).get('reachWeight',0)<1 and s.get('skinCheck')]
   release_samples=[s for s in tail if (s.get('storagePhase') or {}).get('phase')=='release' and 0<(s.get('storagePhase') or {}).get('reachWeight',0)<1]
   release_stages=sorted({(s.get('reach') or {}).get('handMotion',{}).get('stage','missing') for s in release_samples})
   assert set(release_stages)=={'withdraw','retreat'},('missing ordered actual release stages',who,release_stages)
   (folder/(who+'-release-observation.json')).write_text(json.dumps(release_samples,indent=2))
   assert all((s.get('reach') or {}).get('status') in ('preparing','palm-contact-preview') and s.get('skinCheck') for s in release_samples),('release lost its real owned hand pose',who,[(s['storagePhase']['reachWeight'],s.get('reach')) for s in release_samples])
   transition_failures=[s for s in transition_samples if not s['skinCheck'].get('complete') or s['skinCheck'].get('paletteError',1)>.0001 or s['skinCheck'].get('overlappingFaces',1)!=0 or s['skinCheck'].get('insideVertexOccurrences',1)!=0]
   assert any(s['storagePhase']['phase']=='reach' for s in transition_samples),('missing actual partial reach skin witness',who)
   assert any(s['storagePhase']['phase']=='release' and s['storagePhase']['reachWeight']<=.8 for s in transition_samples),('missing partial release skin witness',who)
   (folder/(who+'-transition-failures.json')).write_text(json.dumps(transition_failures,indent=2))
   print('B26_TRANSITION_RESULT',who,len(transition_samples),'failed',len(transition_failures),flush=True)
   held_rig=held.get('rigLocal') or {};held_reach=held.get('reach') or {}
   def plan_key(r):return tuple(r.get(k) for k in ['handle','side','plannedLean','plannedDown','plannedForward'])
   def all_points(r):
    if not r:return {}
    return {'base':r['base'],'head':r['head'],'pelvis':r['pelvis'],'spine':r['spine'],**{side+'-'+part:h[part] for side,h in r['hands'].items() for part in ['shoulder','elbow','wrist','thigh','shin','foot']}}
   def leg_lengths(r):
    return [math.dist(h[a],h[b]) for h in r.get('hands',{}).values() for a,b in [('thigh','shin'),('shin','foot')]]
   def foot_points(r):
    return [h['foot'] for h in r.get('hands',{}).values()]
   expected_clip={'alex':'Idle_3','mira':'Idle_7'}.get(who,'Toyxyz_Idle_relaxed')
   for s in reach_samples:
    r=s.get('reach') or {};p=s.get('palmCheck') or {};rig=s.get('rigLocal') or {};body=s.get('bodyCheck') or {}
    lengths=leg_lengths(rig);reference_lengths=leg_lengths(held_rig);feet=foot_points(rig);reference_feet=foot_points(held_rig)
    observed=s.get('fingerCheck') or {};reported=r.get('fingerContact') or {};skin=s.get('skinCheck') or {}
    if not skin.get('ready'):skin_failures.append({'phase':s['storagePhase']['phase'],'amount':s['weight'],'skin':skin})
    if not observed.get('ready') or not reported.get('ready'):
     finger_failures.append({'phase':s['storagePhase']['phase'],'amount':s['weight'],'actual':observed,'fit':reported})
    else:
     for actual,fit in zip(observed['digits'],reported['digits']):
      if actual['name']!=fit['name'] or len(actual['evidence']['lengths'])!=len(fit['sourceLengths']) or max(abs(a-b) for a,b in zip(actual['evidence']['lengths'],fit['sourceLengths']))>.001 or fit.get('drift',100)>.001:
       finger_failures.append({'phase':s['storagePhase']['phase'],'digit':actual,'fit':fit})
    leg_ok=len(lengths)==len(reference_lengths)==4 and max(abs(a-b) for a,b in zip(lengths,reference_lengths))<=.001
    feet_ok=len(feet)==len(reference_feet)==2 and max(math.dist(a,b) for a,b in zip(feet,reference_feet))<=.002
    if r.get('status')!='palm-contact-preview' or r.get('sourceReadyFrames',0)<3 or r.get('sourceBaseError',1)>.001 or r.get('sourceClip')!=expected_clip or r.get('footDrift',1)>.001 or r.get('rootDrift',1)>.001 or r.get('limbDrift',1)>.001 or r.get('legDrift',1)>.001 or p.get('residual',1)>.002 or p.get('alignment',0)<.98 or r.get('plannedLean',100)>50 or body.get('gap',-1)<0 or not leg_ok or not feet_ok or plan_key(r)!=plan_key(held_reach) or rig.get('clip')!=expected_clip or abs(rig.get('animationTime') if isinstance(rig.get('animationTime'),(float,int)) else 100)>.001:
     reach_failures.append({'phase':s['storagePhase']['phase'],'amount':s['weight'],'reach':r,'palm':p,'body':body,'rig':rig,'expectedPlan':plan_key(held_reach),'legsOK':leg_ok,'feetOK':feet_ok})
   reference=all_points(held_rig)
   for label,s in [('still',still),('cold',cold),('coldStill',cold_still)]+[(x['view'],x['state']) for x in held_review+cold_review]:
    actual=all_points(s.get('rigLocal') or {})
    drift=max((math.dist(v,actual[k]) for k,v in reference.items()),default=100) if reference and reference.keys()==actual.keys() else 100
    if drift>.002:reach_failures.append({'reason':'held-cold-rig-drift','sample':label,'drift':drift})
   if held.get('palmCheck') and still.get('palmCheck') and math.dist(held['palmCheck']['actual'],still['palmCheck']['actual'])>.002:
    reach_failures.append({'reason':'paused-palm-drift'})
   if cold.get('palmCheck') and cold_still.get('palmCheck') and math.dist(cold['palmCheck']['actual'],cold_still['palmCheck']['actual'])>.002:
    reach_failures.append({'reason':'cold-paused-palm-drift'})
   print('B26_PALM_RESULT',who,len(reach_samples),'failed',len(reach_failures),flush=True)
   (folder/(who+'-reach-failures.json')).write_text(json.dumps(reach_failures,indent=2))
   (folder/(who+'-finger-failures.json')).write_text(json.dumps(finger_failures,indent=2))
   print('B26_FINGER_RESULT',who,len(reach_samples),'failed',len(finger_failures),flush=True)
   (folder/(who+'-skin-failures.json')).write_text(json.dumps(skin_failures,indent=2))
   print('B26_SKIN_RESULT',who,len(reach_samples),'failed',len(skin_failures),flush=True)
   receipt={'who':who,'yaw':case['yaw'],'routeSamples':len(route),'usingSamples':len(using),'before':before,'held':held,'still':still,'cold':cold,'coldStill':cold_still,'tail':tail,'done':done,'settlement':'completed' if complete else 'cancelled','heldReview':held_review,'coldReview':cold_review}
   receipt['retail']=await retail_ownership(page,case,done)
   (folder/(who+'.json')).write_text(json.dumps(receipt,indent=2));print('B26_DRAWER_NATIVE_PASS',who,case['yaw'],receipt['settlement'],len(route),len(using),flush=True)
   return {'who':who,'yaw':case['yaw'],'settlement':receipt['settlement'],'routeSamples':len(route),'usingSamples':len(using),'reachSamples':len(reach_samples),'reachFailures':len(reach_failures),'fingerFailures':len(finger_failures),'skinFailures':len(skin_failures),'bodySurfaceSamples':len(body_receipts),'bodySurfaceFailures':len(body_failures),'transitionSamples':len(transition_samples),'transitionFailures':len(transition_failures),'releaseStages':release_stages,'retailPass':True}
  try:
   await ready()
   return await asyncio.wait_for(bounded(),timeout=135)
  finally:
   await ctx.close()
   if page.video:
    video=P(await page.video.path());video.replace(folder/(who+'-native-lifecycle.webm'))
 for case in cases:reports.append(await one(case))
 # Separate negative test: production sources and the four positive journeys
 # above remain unchanged. Reload a real paused held action in a new context.
 async def source_revision_probe():
  case=source_probe['case'];who=case['who'];target=case['fixture']
  ctx,page=await fresh(source_probe['root'],small=True)
  read=lambda:page.evaluate(PROBE,{'who':who,'fixture':target})
  try:
   await rows(page,2)
   await page.wait_for_function("id=>__LifeSimStorageReachQA?.(id)?.status==='palm-contact-preview'",arg=who,timeout=30000)
   before=await read();qualify(before);canonical=await page.evaluate('()=>__A5World.snapshot()')
   assert before['paused'] and before['weight']>=.99 and before['reach']['status']=='palm-contact-preview',before
   changed=await page.evaluate("""async who=>{
    const pc=await import('playcanvas'),app=pc.Application.getApplication(),observed=__LifeSimStorageBonesQA(who),reach=__LifeSimStorageReachQA(who);
    const expected=new pc.Vec3(...observed.hands[reach.side].wrist),found=new Set();
    for(const render of app.root.findComponents('render'))for(const mi of render.meshInstances||[])
     for(const bone of mi.skinInstance?.bones||[])if(bone.name==='wrist.'+reach.side&&bone.getPosition().distance(expected)<1e-5)found.add(bone);
    if(found.size!==1)throw Error('Ambiguous actual source wrist '+found.size);
    let model=[...found][0];while(model&&!model.anim)model=model.parent;
    if(!model||!model.findByName('wrist.R')||!model.findByName('wrist.L'))throw Error('Actual CAS animated source unavailable');
    const original=model.getLocalScale().clone();window.__B26RestoreSource=()=>model.setLocalScale(original);
    model.setLocalScale(original.clone().mulScalar(1.01));
    return {model:model.name,scaleBefore:original.toArray(),scaleAfter:model.getLocalScale().toArray(),side:reach.side};
   }""",who)
   await page.wait_for_function("id=>__LifeSimStorageReachQA?.(id)?.reason==='hand-source-changed-during-contact'",arg=who,timeout=10000)
   rejected=await read();qualify(rejected,before['model']['modelId'])
   assert rejected['parts']==before['parts'] and await page.evaluate('()=>__A5World.snapshot()')==canonical,rejected
   await page.evaluate('()=>__B26RestoreSource()');await page.wait_for_timeout(300)
   retained=await read();assert retained['reach']['reason']=='hand-source-changed-during-contact',retained
   # A fresh source admission may resume the same durable held action after
   # a cold load. Never silently change profiles in an existing grasp.
   await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await rows(page,2)
   await page.wait_for_function("id=>__LifeSimStorageReachQA?.(id)?.status==='palm-contact-preview'",arg=who,timeout=30000)
   recovered=await read();qualify(recovered)
   assert recovered['skinCheck']['ready'] and await page.evaluate('()=>__A5World.snapshot()')==canonical,recovered
   receipt={'status':'SOURCE_REVISION_PASS','viewport':[320,568],'change':changed,'before':before,'rejected':rejected,'retained':retained,'recovered':recovered,'canonicalUnchanged':True}
   (folder/'source-revision.json').write_text(json.dumps(receipt,indent=2))
   print('B26_SOURCE_REVISION_PASS',who,flush=True)
  finally:await ctx.close()
 if not os.environ.get('B27_CASE_ONLY') or os.environ['B27_CASE_ONLY']=='resident_3':await asyncio.wait_for(source_revision_probe(),timeout=65)
 if os.environ.get('B26_R15')=='1':await asyncio.wait_for(runpy.run_path('game/tests/b26-bounded-probes.py')['unsupported_probe'](fresh=fresh,rows=rows,case=cases[0],focus=focus,probe=PROBE,qualify=qualify,folder=folder),timeout=100)
 palm_pass=all(r['reachFailures']==0 and r['reachSamples']>=5 for r in reports)
 finger_pass=all(r['fingerFailures']==0 for r in reports)
 skin_pass=all(r['skinFailures']==0 and r['transitionFailures']==0 for r in reports)
 body_surface_pass=all(r['bodySurfaceFailures']==0 and r['bodySurfaceSamples']>=4 for r in reports)
 (folder/'summary.json').write_text(json.dumps({'status':'SKIN_PREVIEW_PASS' if palm_pass and finger_pass and skin_pass and body_surface_pass else 'SKIN_PREVIEW_FAIL','palmPass':palm_pass,'fingerPass':finger_pass,'skinPass':skin_pass,'bodySurfacePass':body_surface_pass,'cases':reports,'scope':'actual wardrobe, existing palm and digit-chain gates, selected weighted hand/arm skin against actual bars and supports; adapted visual/device acceptance remains separate; whole actor/cabinet noncoplanar transverse surface checks included, not solid containment, coplanar overlap, GPU readback or continuous proof; selected hand/arm partial reach/release and actual retail move/rotate/store/restore/reload included, not continuous collision certification'},indent=2))
 print('B26_NATIVE_PREVIEW_COMPLETE',len(reports),'PALM',palm_pass,flush=True)
 assert palm_pass,('actual common palm reach not yet qualified',reports)
 assert finger_pass,('actual common storage digit contact not yet qualified',reports)
 assert skin_pass,('actual common storage skin contact not yet qualified',reports)
 assert body_surface_pass,('actual full cabinet surface witness not qualified',reports)

if __name__=='__main__' and '--prepare' in sys.argv:prepare()
