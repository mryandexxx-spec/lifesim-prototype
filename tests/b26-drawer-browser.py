"""B2.6 candidate only: actual native dresser interaction, named mesh transforms.
No runtime overlays, scene transform writes or save writes after boot; use real touch.
The furniture source is a diagnostic candidate, never merge this branch.
"""
import asyncio, json, math, sys, time, hashlib, subprocess, runpy
from pathlib import Path as P

def blob(data):return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()

def prepare():
 seed=P('game/tests/a5-world-seed.mjs');browser=P('game/tests/a5-world-browser.py')
 old=seed.read_bytes();driver=browser.read_bytes()
 assert blob(old)=='054062a69f2240a07fc6cbd6f0be06e7b6a8345e'
 assert blob(driver)=='7ab0911b566a3e55bab5959417e162bf32c56c1b'
 anchor='  motions={standing,carry,reading,watering,swimming,food,care,finalStages,dancer,speaker};'
 assert old.decode().count(anchor)==1
 extra="  const dresserCases=[];\n  for(const [who,yaw] of [[dancer,0],[speaker,90],['alex',180],['mira',270]]){\n   const failures={};const miss=(reason)=>{failures[reason]=(failures[reason]||0)+1;};\n   let chosen=null;\n   // These are preboot fixture spawns, not actor teleportation. The first\n   // arrangement is the same four clear indoor positions independently\n   // qualified in the purchased-canopy seed above; keep the original as a\n   // second candidate. Validate all resident placement and route constraints.\n   for(const arrangement of ['qualified-canopy-spawns','original']){\n    const r=loadHousehold(copy(world));\n    const ids=residentIdsForSimulation(r);\n    const spawns=[{x:0,z:-2},{x:-1,z:0},{x:5.5,z:2.5},{x:5.5,z:-2.5}];\n    check(ids.length===4,'four real residents');\n    for(let i=0;i<ids.length;i++){\n     const a=getActor(r,ids[i]);a.autonomy.enabled=false;\n     if(arrangement==='qualified-canopy-spawns')a.position={...spawns[i]};\n    }\n    const residents=ids.map(id=>({...getActor(r,id).position}));\n    if(!ids.every(id=>{const p=getActor(r,id).position;return isWalkable(p.x,p.z,r.world)&&residentCollisionFree(r,id,p);})){\n     miss('spawn:'+arrangement);continue;\n    }\n    const opts={residents,construction:r.world.construction,outdoors:r.world.outdoors};\n    const poses=[{x:10.5,z:2,yaw},{x:10,z:1.5,yaw},{x:11.5,z:1.5,yaw},{x:9,z:0,yaw},\n      ...[6.4,8.4,10.5,12.2,0,-1.5,2.8].flatMap(x=>[-2.3,0,2.3,3.3].map(z=>({x,z,yaw})))];\n    for(let z=-3;z<=3;z+=.5)for(let x=6;x<=13;x+=.5)poses.push({x,z,yaw});\n    for(let z=-3;z<=3;z+=.5)for(let x=-3.5;x<6;x+=.5)poses.push({x,z,yaw});\n    for(const pose of poses){\n     const bought=buyMarketItem(r.world.furniture,r.shop,'dresser.reed',pose,opts);\n     if(!bought.ok){miss('purchase:'+bought.reason);continue;}\n     const trial=copy(r);trial.world.furniture=bought.world;trial.shop=bought.shop;\n     const item=trial.world.furniture.instances.find(i=>i.instanceId===bought.instanceId);\n     if(!item||item.yaw!==yaw||item.purchasePriceCredits!==305){miss('ownership');continue;}\n     const goal=furnitureActionApproach(trial.world,'dresser',item.instanceId);\n     if(!goal||!constructionContains(trial.world,goal.x,goal.z)||!isWalkable(goal.x,goal.z,trial.world)||!residentCollisionFree(trial,who,goal)){miss('goal');continue;}\n     const dx=goal.x-item.x,dz=goal.z-item.z,len=Math.hypot(dx,dz);\n     for(const distance of [1.5,1.8,1.2,2.1])for(const turn of [0,Math.PI/2,-Math.PI/2,Math.PI/4,-Math.PI/4,3*Math.PI/4,-3*Math.PI/4]){\n      if(chosen)break;\n      const c=Math.cos(turn),s=Math.sin(turn),from={x:goal.x+distance*(dx*c-dz*s)/len,z:goal.z+distance*(dx*s+dz*c)/len};\n      if(!constructionContains(trial.world,from.x,from.z)||!isWalkable(from.x,from.z,trial.world)||!isClearLine(from,goal,trial.world)||!findPath(from,goal,trial.world)){miss('route');continue;}\n      if(!Array.from({length:11},(_,i)=>({x:from.x+(goal.x-from.x)*i/10,z:from.z+(goal.z-from.z)*i/10})).every(p=>constructionContains(trial.world,p.x,p.z)&&residentCollisionFree(trial,who,p))){miss('route-resident-or-floor');continue;}\n      const actor=getActor(trial,who);actor.position={...from};\n      check(!actor.action,'fresh dresser action '+who);\n      trial.paused=true;const loaded=loadHousehold(copy(trial));\n      check(loaded.world.furniture.instances.some(i=>i.instanceId===item.instanceId&&i.itemDefinitionId==='dresser.reed'&&i.yaw===yaw),'actual dresser restored '+who);\n      if(Math.hypot(getActor(loaded,who).position.x-from.x,getActor(loaded,who).position.z-from.z)>=.001){miss('restore-spawn');continue;}\n      // The legacy adapter dispatches its FIFO and advances walking in game.js,\n      // not tickHousehold. Check its actual shared admission on a copy plus\n      // the already validated path; only the real browser proves its arrival.\n      // CAS FIFO/walking is native to tickHousehold: retain the full replay.\n      const probe=loadHousehold(copy(loaded));probe.paused=false;\n      const legacy=who==='alex'||who==='mira';\n      if(legacy){\n       if(!chooseResidentAction(probe,'dresser',false,who,item.instanceId)){\n        miss('legacy-admission');continue;\n       }\n       const a=getActor(probe,who).action;\n       if(a?.id!=='dresser'||a.phase!=='walking'||a.targetInstanceId!==item.instanceId){\n        miss('legacy-action');continue;\n       }\n      }else{\n       check(enqueueAction(probe.actionQueues,who,{type:'object',actionId:'dresser',targetInstanceId:item.instanceId}),'drawer native preflight queue');\n       let walked=false,arrived=false;\n       for(let j=0;j<240;j++){tickHousehold(probe,.1);const a=getActor(probe,who);walked ||= a.action?.id==='dresser'&&a.action.phase==='walking'&&a.action.targetInstanceId===item.instanceId;\n        if(a.action?.id==='dresser'&&a.action.phase==='using'&&a.action.targetInstanceId===item.instanceId&&Math.hypot(a.position.x-goal.x,a.position.z-goal.z)<=.065){arrived=true;break;}\n       }\n       if(!walked||!arrived){miss('native-preflight');continue;}\n      }\n      chosen={who,yaw,fixture:item.instanceId,goal,from,root:copy(loaded),creditsBefore:r.shop.credits,creditsAfter:loaded.shop.credits};\n     }\n     if(chosen)break;\n    }\n    if(chosen){console.log('B26_SEED_CASE',JSON.stringify({who,yaw,arrangement,goal:chosen.goal,from:chosen.from,fixture:chosen.fixture,preflight:who==='alex'||who==='mira'?'legacy-actual-admission-and-path':'cas-native-walk-arrival',failures}));break;}\n   }\n   check(chosen&&chosen.creditsBefore-chosen.creditsAfter===305,'dresser route and ownership fixture '+who+' '+yaw+' '+JSON.stringify(failures));\n   dresserCases.push(chosen);\n  }\n"
 seed.write_text(old.decode().replace("import {newHousehold,loadHousehold,getActor,tickHousehold,enableArtMarketPilot}","import {newHousehold,loadHousehold,getActor,tickHousehold,enableArtMarketPilot,chooseResidentAction}").replace("import {outdoorCellAt} from '../src/lot-surface.js';","import {outdoorCellAt} from '../src/lot-surface.js';\nimport {constructionContains} from '../src/construction.js';").replace(anchor,extra+anchor.replace('food,care','food,dresserCases,care')))
 try:subprocess.run(['node','tests/a5-world-seed.mjs','../seed.json'],cwd='game',check=True)
 finally:seed.write_bytes(old)
 assert blob(seed.read_bytes())=='054062a69f2240a07fc6cbd6f0be06e7b6a8345e'
 t=driver.decode()
 start=t.index("   if scope in ('all','kitchen'):")
 end=t.index("   if scope in ('all','care'):",start)
 replacement="""   if scope=='kitchen':
    import runpy
    drawer=runpy.run_path('game/tests/b26-drawer-browser.py')
    await drawer['run'](fresh=fresh,rows=rows,out=out,cases=m['dresserCases'])
    completed.append('kitchen')
"""
 browser.write_text(t[:start]+replacement+t[end:])
 print('B26_NATIVE_SEED_READY',flush=True)

PROBE="""async ({who,fixture})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 const {storageInspectionState,storageBodyProxyClearance,storageDigitEvidence}=await import('/src/storage-contact.mjs');
 const {meshyFurnitureSpec}=await import('/src/meshy-furniture-policy.js');
 await new Promise((resolve,reject)=>{const done=()=>{clearTimeout(timer);resolve();};const timer=setTimeout(()=>{app.off('frameend',done);reject(Error('frameend timeout'));},2500);app.once('frameend',done);});
 const root=__A5World.snapshot(),legacy=who==='alex'||who==='mira';
 const actor=legacy?__LifeSimGardenSessionQA().actors[who]:root.population.residentsById[who].actor;
 const item=app.root.findByName('F2 purchased / '+fixture),model=__LifeSimFurnitureVisualQA()[fixture];
 if(!item||!model)throw Error('Missing actual furniture '+fixture);
 const glb=item.findByName('Meshy furniture dresser.reed');
 const xyz=v=>[v.x,v.y,v.z],parts=[];
 if(glb)for(const name of ['carcass','drawer-0','drawer-1','drawer-2']){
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
 let palmCheck=null,fingerCheck=null;
 if(rig&&reach?.side&&reach?.handle){
  const h=rig.hands[reach.side],frame=contactLocal?.handles.find(h=>h.id===reach.handle);
  if(h&&frame){
   const w=inv.transformPoint(new pc.Vec3(...h.wrist)),pts=h.knuckles.map(p=>inv.transformPoint(new pc.Vec3(...p))),across=pts[0].clone().sub(pts[3]),width=across.length();
   across.normalize();const forward=pts.reduce((a,p)=>a.add(p),new pc.Vec3()).mulScalar(.25).sub(w);forward.sub(across.clone().mulScalar(forward.dot(across)));const length=forward.length();forward.normalize();
   const palmar=new pc.Vec3().cross(forward,across).normalize().mulScalar(reach.side==='R'?-1:1);
   const acrossOffset=pts.reduce((a,p)=>a.add(p),new pc.Vec3()).mulScalar(.25).sub(w).dot(across);
   const p=w.clone().add(across.clone().mulScalar(acrossOffset)).add(forward.clone().mulScalar(length-frame.section[0]/2-.010)).add(palmar.clone().mulScalar(.16*width)),anchor=new pc.Vec3(...frame.point).add(new pc.Vec3(...frame.outward).mulScalar(frame.section[1]/2));
   palmCheck={residual:p.distance(anchor),alignment:palmar.dot(new pc.Vec3(...frame.outward).mulScalar(-1)),actual:xyz(p),anchor:xyz(anchor),wrist:xyz(w),foot:Object.values(rig.hands).map(h=>local(new pc.Vec3(...h.foot)))};
   // Independent completed-frame positions in the actual moving bar frame.
   const centre=new pc.Vec3(...frame.point),axis=new pc.Vec3(...frame.axis).mulScalar(reach.side==='R'?-1:1),inward=new pc.Vec3(...frame.outward).mulScalar(-1),normal=inward.clone().mulScalar(reach.side==='R'?-1:1),f=new pc.Vec3().cross(axis,normal).normalize();
   const names=['Thumb','Index','Middle','Ring','Pinky'];
   const digits=(h.digits||[]).map((chain,i)=>{
    const coords=chain.map(v=>{const q=inv.transformPoint(new pc.Vec3(...v)).sub(centre);return [q.dot(axis),q.dot(f),q.dot(inward)];});
    const e=storageDigitEvidence(coords,frame.section,frame.clearSpan,frame.backClearance,i===0);
    return {name:names[i],count:chain.length,coords,evidence:e};
   });
   fingerCheck={digits,ready:digits.length===5&&digits.every(d=>d.count===(legacy?4:3)&&d.evidence?.ready)};
  }
 }
 return {minutes:root.minutes,paused:root.paused,action:actor.action,position:actor.position,model,parts,visible,cameraLocal,pose,storagePhase:state,contactLocal,reachObserved,reach,rig,rigLocal,bodyCheck,palmCheck,fingerCheck,
  weight:state?.amount??0,item:root.world.furniture.instances.find(i=>i.instanceId===fixture),credits:root.shop.credits,
  version:root.version,rigStatus:legacy?null:__A5World.stats().find(r=>r.id===who)?.status};
}"""

def qualify(s,identity=None):
 m=s['model'];assert m['phase']=='ready' and m['sku']=='dresser.reed' and m['modelMeshes']==14 and not m['fallbackEnabled'] and not m['missingParts'],s
 if identity is not None:assert m['modelId']==identity,s
 assert len(m['nativeParts'])==3 and len(s['parts'])==4,s
 assert s['parts'][0]['name']=='carcass' and s['parts'][0]['meshes']==2 and math.dist(s['parts'][0]['position'],[0,0,0])<=1e-5,s
 for i,p in enumerate(s['parts'][1:]):
  assert p['name']=='drawer-'+str(i) and p['meshes']==4,s
  assert math.dist(p['position'],[0,0,-.31*s['weight'] if i==2 else 0])<=.001,s
  assert math.dist(p['rotation'],[0,0,0])<=.001,s
 contact=s['contactLocal'];assert contact and contact['modelId']==m['modelId'] and abs(contact['amount']-s['weight'])<=.001,s
 assert len(contact['handles'])==2 and all(h['part']=='drawer-2' and h['status']=='grasp-preview' for h in contact['handles']),s
 for h,x in zip(contact['handles'],[-.3925634649935935,.3925634649935935]):
  assert math.dist(h['point'],[x,.9383613146836111,-.419-.31*s['weight']])<=.001,s
  assert math.dist(h['axis'],[1,0,0])<=.001 and math.dist(h['outward'],[0,0,-1])<=.001,s
 phase=s['storagePhase'];assert phase and 0<=phase['amount']<=1 and 0<=phase['reachWeight']<=1,s
 if phase['phase']=='reach':assert phase['amount']==0,s
 if phase['phase'] in ('opening','inspect','closing'):assert phase['reachWeight']==1,s
 if phase['phase']=='release':assert phase['amount']==0,s
 assert s['version']==1 and s['item']['itemDefinitionId']=='dresser.reed' and s['item']['purchasePriceCredits']==305,s

async def run(*,fresh,rows,out,cases):
 helper=runpy.run_path('game/tests/prep-worktop-browser.py');focus=helper['focus_ready']
 assert len(cases)==4 and [c['yaw'] for c in cases]==[0,90,180,270] and [c['who'] for c in cases][-2:]==['alex','mira']
 folder=out/'drawer-retail';folder.mkdir(parents=True,exist_ok=True)
 reports=[]
 async def one(case):
  who=case['who'];target=case['fixture'];ctx,page=await fresh(case['root'])
  read=lambda:page.evaluate(PROBE,{'who':who,'fixture':target})
  async def ready():
   await rows(page,2)
   await page.wait_for_function("(id)=>{const s=__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='dresser.reed'&&s.modelMeshes===14&&!s.fallbackEnabled&&s.nativeParts.length===3}",arg=target,timeout=30000)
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
   (folder/(who+'-'+label+'-review.json')).write_text(json.dumps(receipts,indent=2))
   print('B26_FRONT_REVIEW',who,label,[(r['view'],r['state']['cameraLocal']) for r in receipts],flush=True)
   return receipts
  async def bounded():
   before=await read();qualify(before);identity=before['model']['modelId']
   assert before['paused'] and before['action'] is None and before['weight']==0,before
   pin=await page.evaluate("""async()=>{const r=await fetch('/assets/furniture/meshy-room-v1/dresser.reed.q-d2-5f6d0817.glb');if(!r.ok)throw Error('asset HTTP '+r.status);const b=await r.arrayBuffer();return {bytes:b.byteLength,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')};}""")
   assert pin=={'bytes':47412,'sha256':'5f6d08177ed9fb5ffc824806a9bdd65692389c77334fafcf89a859d2d4be2cd3'},pin
   await page.locator('#pick-'+who).tap()
   front=await focus(page,target,215-case['yaw']);assert front['ok'],front
   await page.screenshot(path=str(folder/(who+'-closed.png')))
   hit=await focus(page,target,35-case['yaw'],native_tap=True);assert hit['ok'],hit
   tap=hit['after']['nativeHit'];await page.touchscreen.tap(tap['x'],tap['y'])
   await page.locator('#action-sheet').wait_for(state='visible');await page.locator('#action-button').tap()
   await pause(False);trace=[];route=[];using=[];deadline=time.monotonic()+26
   while time.monotonic()<deadline:
    s=await read();qualify(s,identity);a=s['action'] or {};trace.append(s)
    if a.get('id')=='dresser':
     assert a.get('targetInstanceId')==target,a
     if a.get('phase')=='walking':
      assert s['weight']==0,s
      route.append(s)
     elif a.get('phase')=='using':
      using.append(s)
      if s['weight']>=.99 and s['visible']['fixture'] and s['visible']['actor']:break
    await page.wait_for_timeout(50)
   (folder/(who+'-trace.json')).write_text(json.dumps(trace,indent=2))
   assert route and using and using[-1]['weight']>=.99,('no native opening',trace[-5:])
   assert any(s['storagePhase']['phase']=='reach' and s['weight']==0 for s in using),('no reach lead-in',using)
   assert any(s['storagePhase']['phase']=='opening' and 0<s['weight']<.99 for s in using),('no observed partial opening',using)
   assert math.hypot(using[-1]['position']['x']-case['goal']['x'],using[-1]['position']['z']-case['goal']['z'])<=.065,using[-1]
   assert math.dist([before['position']['x'],before['position']['z']],[using[-1]['position']['x'],using[-1]['position']['z']])>=.9,using[-1]
   await pause(True);await page.wait_for_timeout(200)
   held=await read();await page.wait_for_timeout(250);still=await read()
   qualify(held,identity);qualify(still,identity)
   assert held['paused'] and held['weight']>=.99 and held['action']==still['action'] and held['minutes']==still['minutes'] and held['parts']==still['parts'],(held,still)
   await page.screenshot(path=str(folder/(who+'-held.png')))
   held_review=await front_review('held',held)
   await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await ready()
   camera=await focus(page,target,35-case['yaw']);assert camera['ok'],camera
   cold=await read();qualify(cold);await page.wait_for_timeout(250);cold_still=await read();qualify(cold_still)
   assert cold['paused'] and cold['action']==held['action'] and cold['minutes']==held['minutes'] and cold['position']==held['position'],(held,cold)
   assert abs(cold['weight']-held['weight'])<=1e-6 and cold['parts']==cold_still['parts'],(cold,cold_still)
   for p,q in zip(held['parts'],cold['parts']):assert math.dist(p['position'],q['position'])<=.00001,(p,q)
   await page.screenshot(path=str(folder/(who+'-cold.png')))
   cold_review=await front_review('cold',cold)
   tail=[];identity=cold['model']['modelId'];complete=case['yaw'] in (90,180)
   if complete:
    await pause(False);deadline=time.monotonic()+25
    while time.monotonic()<deadline:
     s=await read();qualify(s,identity);tail.append(s)
     if not s['action'] and s['weight']==0:break
     await page.wait_for_timeout(50)
    assert tail and any(s['storagePhase']['phase']=='closing' and 0<s['weight']<.99 for s in tail),('missing closing motion',tail[-5:])
    assert any(s['storagePhase']['phase']=='release' and s['weight']==0 for s in tail),('missing closed release phase',tail[-5:])
   else:
    await page.locator('#pick-'+who).tap();await page.locator('#plan-peek').tap()
    await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap();await page.locator('#queue-close').tap()
    for _ in range(60):
     s=await read();qualify(s,identity);tail.append(s)
     if not s['action'] and s['weight']==0:break
     await page.wait_for_timeout(35)
    await pause(False)
   await page.wait_for_timeout(300);done=await read();qualify(done,identity)
   assert not done['action'] and done['weight']==0 and done['credits']==before['credits'] and done['item']==before['item'],done
   await page.screenshot(path=str(folder/(who+'-exit.png')))
   # Collect all four rigs before applying the new palm gate. A failed
   # trial remains a failure, with actual evidence retained for diagnosis.
   reach_samples=[s for s in using+tail if s['storagePhase']['phase'] in ('opening','inspect','closing') and s['storagePhase']['reachWeight']>=.9999]+[held,still,cold,cold_still]+[x['state'] for x in held_review+cold_review]
   reach_failures=[];finger_failures=[]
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
    observed=s.get('fingerCheck') or {};reported=r.get('fingerContact') or {}
    if not observed.get('ready') or not reported.get('ready'):
     finger_failures.append({'phase':s['storagePhase']['phase'],'amount':s['weight'],'actual':observed,'fit':reported})
    else:
     for actual,fit in zip(observed['digits'],reported['digits']):
      if actual['name']!=fit['name'] or len(actual['evidence']['lengths'])!=len(fit['sourceLengths']) or max(abs(a-b) for a,b in zip(actual['evidence']['lengths'],fit['sourceLengths']))>.001 or fit['terminalAlignment']<.98:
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
   receipt={'who':who,'yaw':case['yaw'],'routeSamples':len(route),'usingSamples':len(using),'before':before,'held':held,'still':still,'cold':cold,'coldStill':cold_still,'tail':tail,'done':done,'settlement':'completed' if complete else 'cancelled','heldReview':held_review,'coldReview':cold_review}
   (folder/(who+'.json')).write_text(json.dumps(receipt,indent=2));print('B26_DRAWER_NATIVE_PASS',who,case['yaw'],receipt['settlement'],len(route),len(using),flush=True)
   return {'who':who,'yaw':case['yaw'],'settlement':receipt['settlement'],'routeSamples':len(route),'usingSamples':len(using),'reachSamples':len(reach_samples),'reachFailures':len(reach_failures),'fingerFailures':len(finger_failures)}
  try:
   await ready()
   return await asyncio.wait_for(bounded(),timeout=100)
  finally:await ctx.close()
 for case in cases:reports.append(await one(case))
 palm_pass=all(r['reachFailures']==0 and r['reachSamples']>=5 for r in reports)
 finger_pass=all(r['fingerFailures']==0 for r in reports)
 (folder/'summary.json').write_text(json.dumps({'status':'DIGIT_PREVIEW_PASS' if palm_pass and finger_pass else 'DIGIT_PREVIEW_FAIL','palmPass':palm_pass,'fingerPass':finger_pass,'cases':reports,'scope':'actual upper drawer, recalibrated palm, real digit-chain centreline and terminal bind guides; skin/pad clearance, natural transitions, Q-D2 ART, ownership and second geometry remain open'},indent=2))
 print('B26_NATIVE_PREVIEW_COMPLETE',len(reports),'PALM',palm_pass,flush=True)
 assert palm_pass,('actual common palm reach not yet qualified',reports)
 assert finger_pass,('actual common storage digit contact not yet qualified',reports)

if __name__=='__main__' and '--prepare' in sys.argv:prepare()
