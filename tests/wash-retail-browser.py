"""Exact qualified retail sink lifecycle on native WebKit.
No runtime overlays, geometry mutation or pose/state writes after boot.
Only the disposable existing seed and driver are adapted.
"""
import asyncio, json, math, sys, time, hashlib, subprocess, runpy, os
from pathlib import Path as P

SKU=os.environ.get('WASH_RETAIL_SKU','sink.farm')
PRICE={'sink.farm':250,'sink.steel':310}[SKU]
LABEL=SKU.split('.')[1]

def blob(data):return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()

def prepare():
 seed=P('game/tests/a5-world-seed.mjs');browser=P('game/tests/a5-world-browser.py')
 old=seed.read_bytes();driver=browser.read_bytes()
 assert blob(old)=='054062a69f2240a07fc6cbd6f0be06e7b6a8345e'
 assert blob(driver)=='7ab0911b566a3e55bab5959417e162bf32c56c1b'
 anchor='  motions={standing,carry,reading,watering,swimming,food,care,finalStages,dancer,speaker};'
 assert old.decode().count(anchor)==1
 extra="""  const washBaseline=[];
  for(const [who,yaw] of [[dancer,0],[speaker,90],['alex',180],['mira',270]]){
   const r=loadHousehold(copy(world));
   r.kitchen.dirtyDishes=7;
   if(yaw===90){
    const negative=buyMarketItem(r.world.furniture,r.shop,'sink.farm',{x:13,z:1.5,yaw},{construction:r.world.construction,outdoors:r.world.outdoors});
    check(!negative.ok&&negative.reason==='kitchen-floor-support','previous green cross-level fixture must be rejected '+JSON.stringify(negative));
   }
   const ids=residentIdsForSimulation(r);
   for(const id of ids)getActor(r,id).autonomy.enabled=false;
   const residents=ids.map(id=>({...getActor(r,id).position}));
   const opts={residents,construction:r.world.construction,outdoors:r.world.outdoors};
   // Real market admission and a clear ordinary route BEFORE boot.
   const poses=[{x:13,z:1.5,yaw},{x:11.5,z:1.5,yaw},{x:10,z:1.5,yaw}];
   for(let z=-2.5;z<=2.5;z+=.5)for(let x=6.5;x<=13;x+=.5)poses.push({x,z,yaw});
   let chosen=null;
   for(const pose of poses){
    const bought=buyMarketItem(r.world.furniture,r.shop,'sink.farm',pose,opts);
    if(!bought.ok)continue;
    const trial=copy(r);trial.world.furniture=bought.world;trial.shop=bought.shop;
    const item=trial.world.furniture.instances.find(i=>i.instanceId===bought.instanceId);
    if(!item||item.yaw!==yaw||item.purchasePriceCredits!==250)continue;
    const goal=furnitureActionApproach(trial.world,'wash',item.instanceId);
    if(!goal||!isWalkable(goal.x,goal.z,trial.world)||!residentCollisionFree(trial,who,goal))continue;
    const dx=goal.x-item.x,dz=goal.z-item.z,len=Math.hypot(dx,dz);
    for(const distance of [1.5,1.8,1.2])for(const turn of [0,Math.PI/2,-Math.PI/2,Math.PI/4,-Math.PI/4]){
     if(chosen)break;
     const c=Math.cos(turn),s=Math.sin(turn),from={x:goal.x+distance*(dx*c-dz*s)/len,z:goal.z+distance*(dx*s+dz*c)/len};
     if(!isWalkable(from.x,from.z,trial.world)||!isClearLine(from,goal,trial.world)||!findPath(from,goal,trial.world))continue;
     if(!Array.from({length:11},(_,i)=>({x:from.x+(goal.x-from.x)*i/10,z:from.z+(goal.z-from.z)*i/10})).every(p=>residentCollisionFree(trial,who,p)))continue;
     const actor=getActor(trial,who);actor.position={...from};
     check(!actor.action,'fresh wash action '+who);
     trial.paused=true;const loaded=loadHousehold(copy(trial));
     check(loaded.world.furniture.instances.some(i=>i.instanceId===item.instanceId&&i.itemDefinitionId==='sink.farm'&&i.yaw===yaw),'actual farm restored '+who);
     check(Math.hypot(getActor(loaded,who).position.x-from.x,getActor(loaded,who).position.z-from.z)<.001,'actual wash route spawn restored '+who);
     chosen={who,yaw,fixture:item.instanceId,goal,from,root:copy(loaded),creditsBefore:r.shop.credits,creditsAfter:loaded.shop.credits};
    }
    if(chosen)break;
   }
   check(chosen&&chosen.creditsBefore-chosen.creditsAfter===250,'farm route and ownership fixture '+who+' '+yaw);
   washBaseline.push(chosen);
  }
"""
 extra=extra.replace('sink.farm',SKU).replace('!==250','!=='+str(PRICE)).replace('===250','==='+str(PRICE)).replace('actual farm restored','actual '+LABEL+' restored').replace('farm route and ownership fixture',LABEL+' route and ownership fixture')
 seed.write_text(old.decode().replace(anchor,extra+anchor.replace('food,care','food,washBaseline,care')))
 try:subprocess.run(['node','tests/a5-world-seed.mjs','../seed.json'],cwd='game',check=True)
 finally:seed.write_bytes(old)
 assert blob(seed.read_bytes())=='054062a69f2240a07fc6cbd6f0be06e7b6a8345e'
 t=driver.decode()
 start=t.index("   if scope in ('all','kitchen'):")
 end=t.index("   if scope in ('all','care'):",start)
 replacement="""   if scope=='kitchen':
    import runpy
    wash=runpy.run_path('game/tests/wash-retail-browser.py')
    await wash['run'](fresh=fresh,rows=rows,out=out,cases=m['washBaseline'])
    completed.append('kitchen')
"""
 browser.write_text(t[:start]+replacement+t[end:])
 print('WASH_RETAIL_READY four purchased',SKU,'route cases, unchanged runtime',flush=True)

PROBE="""async ({who,fixture})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 await new Promise((resolve,reject)=>{const done=()=>{clearTimeout(timer);resolve();};
  const timer=setTimeout(()=>{app.off('frameend',done);reject(Error('frameend timeout'));},2500);app.once('frameend',done);});
 const root=__A5World.snapshot(),native=who==='alex'||who==='mira';
 const {lotActorHeight}=await import('/src/lot-surface.js');
 const {furnitureSnapshotActor}=await import('/qa/furniture-snapshot-actor.mjs');
 const actor=furnitureSnapshotActor(root,who);
 const item=app.root.findByName('F2 purchased / '+fixture);
 if(!item)throw Error('Missing fixture');
 const inv=new pc.Mat4().copy(item.getWorldTransform()).invert(),xyz=p=>[p.x,p.y,p.z];
 const local=p=>xyz(inv.transformPoint(p));
 const visible=n=>{for(let p=n;p;p=p.parent)if(!p.enabled)return false;return true};
 const tools=[];function scan(n){if(n.name==='CAS kitchen wash'&&visible(n))tools.push(n);for(const child of n.children||[])scan(child);}scan(app.root);
 const nativeModel=native?app.root.findByName(who==='alex'?'Meshy Alex visual':'Meshy Mira visual')?.children?.[0]:null;
 const below=(n,ancestor)=>{for(let p=n;p;p=p.parent)if(p===ancestor)return true;return false;};
 const owned=native?tools.filter(p=>nativeModel&&below(nativeModel,p.parent)):tools;
 const tool=owned.length===1?owned[0]:null,owner=native?nativeModel:tool?.parent;
 const bones={};
 if(owner)for(const side of ['R','L'])for(const [part,cas,legacy] of [['arm','upperarm01','Arm'],['fore','lowerarm01','ForeArm'],['hand','wrist','Hand'],['foot','foot','Foot']]){
  const bone=owner.findByName(native?'mixamorig:'+(side==='R'?'Right':'Left')+legacy:cas+'.'+side);
  if(bone)bones[side+'-'+part]=local(bone.getPosition());
 }
 const palms={};
 if(owner)for(const side of ['R','L']){
  const hand=owner.findByName(native?'mixamorig:'+(side==='R'?'Right':'Left')+'Hand':'wrist.'+side);
  const joints=['Index','Middle','Ring','Pinky'].map((label,i)=>owner.findByName(native?'mixamorig:'+(side==='R'?'Right':'Left')+'Hand'+label+'1':'finger'+(i+2)+'-1.'+side));
  if(!hand||joints.some(b=>!b))continue;
  const wrist=inv.transformPoint(hand.getPosition()),pts=joints.map(b=>inv.transformPoint(b.getPosition()));
  const across=pts[0].clone().sub(pts[3]),width=across.length();across.normalize();
  const forward=pts.reduce((sum,p)=>sum.add(p),new pc.Vec3()).mulScalar(.25).sub(wrist);
  forward.sub(across.clone().mulScalar(forward.dot(across)));const length=forward.length();forward.normalize();
  const normal=new pc.Vec3().cross(forward,across).normalize();
  const contact=wrist.clone().add(forward.clone().mulScalar(length*.72)).add(normal.clone().mulScalar((side==='R'?-1:1)*width*.16));
  palms[side]={width,length,wrist:xyz(wrist),across:xyz(across),forward:xyz(forward),normal:xyz(normal),contact:xyz(contact)};
 }
 const nativeFacing=native&&owner?{forward:xyz(inv.transformVector(owner.getWorldTransform().transformVector(new pc.Vec3(0,0,1))).normalize()),up:xyz(inv.transformVector(owner.getWorldTransform().transformVector(new pc.Vec3(0,1,0))).normalize())}:null;
 const points=[];
 if(tool)for(const c of tool.findComponents('render'))if(c.enabled&&visible(c.entity))for(const mi of c.meshInstances||[]){
  if(mi.visible===false||!visible(mi.node))continue;
  const pos=[];mi.mesh.getPositions(pos);const world=mi.node.getWorldTransform();
  for(let i=0;i<pos.length;i+=3)points.push(local(world.transformPoint(new pc.Vec3(pos[i],pos[i+1],pos[i+2]))));
 }
 const bounds=points.length?{lo:[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))),hi:[0,1,2].map(k=>Math.max(...points.map(p=>p[k])))}:null;
 const count=points.filter(p=>p[2]<-.44).length;
 const camera=app.root.findByName('Camera'),component=camera?.camera,rect=app.graphicsDevice.canvas.getBoundingClientRect();
 const markers={};const project=(name,p)=>{const s=component.worldToScreen(p);markers[name]=s.z>0&&s.x>=0&&s.x<=rect.width&&s.y>=0&&s.y<=rect.height;};
 if(component){project('fixture',item.getPosition().clone().add(new pc.Vec3(0,1.0,0)));project('actor-position',new pc.Vec3(actor.position.x,1.2,actor.position.z));
  if(owner){const head=owner.findByName(native?'mixamorig:Head':'head');if(head)project('head',head.getPosition());for(const [k,v] of Object.entries(bones))project(k,item.getWorldTransform().transformPoint(new pc.Vec3(...v)));}if(tool)project('plate',tool.getPosition());}
 const view=camera?[...xyz(camera.getPosition()),...camera.getRotation().toArray(),component.fov,component.aspectRatio]:null;
 const footSupport={};for(const side of ['R','L'])if(bones[side+'-foot']){
  const p=item.getWorldTransform().transformPoint(new pc.Vec3(...bones[side+'-foot']));
  footSupport[side]={world:[p.x,p.y,p.z],floor:lotActorHeight(root.world,p),fixtureY:item.getPosition().y};
 }
 return {who,markers,view,footSupport,actorFloor:lotActorHeight(root.world,actor.position),paused:root.paused,minutes:root.minutes,dirtyDishes:root.kitchen.dirtyDishes,action:actor.action,position:actor.position,
  model:__LifeSimFurnitureVisualQA()[fixture],tools:tools.length,owned:owned.length,ownerAvailable:!!owner,
  rootLocal:owner?xyz(owner.getLocalPosition()):null,rootFixture:owner?local(owner.getPosition()):null,bones,palms,nativeFacing,trial:window.__WashTrial??null,
  plate:tool?{center:local(tool.getPosition()),vertices:points.length,bounds,verticesInFrontOfFootprint:count}:null,
  cas:native?null:__A5World.stats().find(r=>r.id===who)?.special??null};
}"""

def qualify(s,target):
 # Independent completed-frame witness using actual rendered plate vertices
 # and measured knuckle/wrist frame. The palm pad is a proxy, not skin.
 assert s['owned']==1 and s['tools']==1 and s['plate'] and s['trial'] and s['trial']['phase']=='working',s
 t=s['trial'];assert t['targetId']==target and t['budget']['reachable'] and t['budget']['margin']>=.003 and t['footResidual']<=.001,s
 assert s['model']['phase']=='ready' and not s['model']['fallbackEnabled'],s
 # Actual common ground/fixture plane and feet, not just wrist contact.
 assert abs(t['sourceFrame']['position'][1])<=.0001 and abs(s['actorFloor'])<=.0001,s
 assert set(s['footSupport'])=={'R','L'},s
 for foot in s['footSupport'].values():
  assert abs(foot['floor']-foot['fixtureY'])<=.0001 and foot['world'][1]>=foot['floor']-.002,s
 p=s['plate'];assert p['vertices']>100 and p['verticesInFrontOfFootprint']==0,s
 center=t['center'];assert abs(center[0])<=1e-8 and 1.18-1e-8<=center[1]<=1.30+1e-8 and -.20-1e-8<=center[2]<=-.17+1e-8,s
 assert math.dist(p['center'],center)<=.002,s
 lo,hi=p['bounds']['lo'],p['bounds']['hi']
 assert max(abs(a-b) for a,b in zip([hi[k]-lo[k] for k in range(3)],[.25,.025,.25]))<=.002,s
 assert set(s['palms'])=={'R','L'},s
 if s['nativeFacing']:
  assert math.dist(s['nativeFacing']['forward'],[0,0,1])<=.0001 and math.dist(s['nativeFacing']['up'],[0,1,0])<=.0001,s
  assert math.dist(t['sourceFrame']['position'],[0,0,-1.05])<=.0001,s
 phase=t['elapsed']*2*math.pi/2.4
 expected={'R':[-.075,center[1]-.0125,center[2]-.075],'L':[.045+.025*math.sin(phase),center[1]+.0125,center[2]-.025+.025*math.cos(phase)]}
 residuals={side:math.dist(s['palms'][side]['contact'],anchor) for side,anchor in expected.items()}
 for side,err in residuals.items():
  assert err<=.002 and s['palms'][side]['normal'][1]<-.98,(side,err,s)
  assert math.dist(s['palms'][side]['wrist'],s['bones'][side+'-hand'])<=.00001,s
 for c in t['contacts']:assert c['error']<=.025 and c['residual']<=.002,c
 return residuals

async def run(*,fresh,rows,out,cases):
 helper=runpy.run_path('game/tests/prep-worktop-browser.py')
 focus=helper['focus_ready']
 assert [c['who'] for c in cases][-2:]==['alex','mira'] and len(cases)==4 and [c['yaw'] for c in cases]==[0,90,180,270]
 folder=out/'wash-retail';folder.mkdir(parents=True,exist_ok=True)
 reports=[]
 async def one(case):
  who=case['who'];native=who in ('alex','mira');target=case['fixture']
  ctx,page=await fresh(case['root'])
  read=lambda:page.evaluate(PROBE,{'who':who,'fixture':target})
  async def ready():
   await rows(page,2)
   await page.wait_for_function("(id)=>{const s=__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='sink.farm'&&s.modelMeshes===5&&!s.fallbackEnabled}".replace('sink.farm',SKU),arg=target,timeout=30000)
   if native:
    await page.wait_for_function("""async who=>{
     const pc=await import('playcanvas'),app=pc.Application.getApplication();
     return !!app.root.findByName(who==='alex'?'Meshy Alex visual':'Meshy Mira visual')?.children?.[0]?.findByName('mixamorig:RightHand');
    }""",arg=who,timeout=30000)
  async def pause(value):
   if (await read())['paused']!=value:await page.locator('#pause-btn').tap()
   assert (await read())['paused']==value
  async def bounded():
   before=await read()
   assert before['paused'] and before['action'] is None and before['dirtyDishes']==7,before
   await page.locator('#pick-'+who).tap()
   if who==cases[0]['who']:
    front=await focus(page,target,215-case['yaw']);assert front['ok'],front
    await page.screenshot(path=str(folder/'q-a1-front-idle.png'))
   hit=await focus(page,target,35-case['yaw'],native_tap=True)
   assert hit['ok'],hit
   tap=hit['after']['nativeHit'];await page.touchscreen.tap(tap['x'],tap['y'])
   await page.locator('#action-sheet').wait_for(state='visible')
   await page.locator('#action-button').tap()
   await pause(False)
   trace=[];route=[];contacts=[];deadline=time.monotonic()+25
   identity=before['model']['modelId'];approach_visible=False;view=None
   required={'fixture','actor-position','head','R-arm','R-hand','R-foot','L-arm','L-hand','L-foot','plate'}
   while time.monotonic()<deadline:
    s=await read();a=s['action'] or {}
    assert s['model']['modelId']==identity and s['model']['modelMeshes']==5 and not s['model']['fallbackEnabled'],s
    if a.get('id')=='wash' and a.get('phase')=='walking':
     assert a.get('targetInstanceId')==target and not s['owned'],s
     route.append(s)
     if s['markers'].get('fixture') and s['markers'].get('actor-position'):
      if not approach_visible:
       approach_visible=True;view=s['view'];await page.screenshot(path=str(folder/(who+'-approach.png')))
     if approach_visible:assert s['markers'].get('fixture') and s['markers'].get('actor-position') and max(abs(x-y) for x,y in zip(view,s['view']))<.0001,s
    if a.get('id')=='wash' and a.get('phase')=='using':
     assert a.get('targetInstanceId')==target,a
     trace.append(s)
     (folder/(who+'-active-trace.json')).write_text(json.dumps(trace,indent=2))
     if s['owned']:
      residuals=qualify(s,target)
      assert approach_visible and required<=s['markers'].keys() and all(s['markers'][k] for k in required),s
      assert max(abs(x-y) for x,y in zip(view,s['view']))<.0001,s
      contacts.append({'elapsed':s['trial']['elapsed'],'residuals':residuals,'center':s['trial']['center']})
      if len(contacts)>=4 and contacts[-1]['elapsed']-contacts[0]['elapsed']>=2.4:break
     elif contacts:raise AssertionError(('working contact lost after admission',s))
   assert len(contacts)>=4 and contacts[-1]['elapsed']-contacts[0]['elapsed']>=2.4,('full wash stroke not observed',trace[-3:])
   assert contacts[0]['elapsed']<=4.8,('late working admission',contacts)
   assert route and approach_visible and math.dist([before['position']['x'],before['position']['z']],[trace[-1]['position']['x'],trace[-1]['position']['z']])>=.9,('actual route missing',route)
   assert math.hypot(trace[-1]['position']['x']-case['goal']['x'],trace[-1]['position']['z']-case['goal']['z'])<=.065,trace[-1]
   (folder/(who+'-route.json')).write_text(json.dumps(route,indent=2))
   assert max(math.dist(c['center'],contacts[0]['center']) for c in contacts)<=.002,('plate workspace moved during the stroke',contacts)
   await pause(True);await page.wait_for_timeout(200)
   held=await read();await page.wait_for_timeout(250);still=await read()
   assert held['paused'] and held['action']['id']=='wash' and held['dirtyDishes']==still['dirtyDishes']==7
   assert held['minutes']==still['minutes'] and held['action']==still['action'] and held['position']==still['position'],(held,still)
   await page.screenshot(path=str(folder/(who+'-held.png')))
   # Cold recovery must re-admit the same physical workspace; no scene writes.
   await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await ready()
   camera=await focus(page,target,35-case['yaw']);assert camera['ok'],camera
   cold=await read();await page.wait_for_timeout(250);cold_still=await read()
   assert cold['paused'] and cold['action']['id']=='wash' and cold['action']['targetInstanceId']==target,cold
   assert cold['dirtyDishes']==7 and cold['minutes']==held['minutes'] and cold['position']==held['position'],(held,cold)
   await page.screenshot(path=str(folder/(who+'-cold.png')))
   drift=None
   if held['bones'] and held['bones'].keys()==still['bones'].keys():
    drift=max(math.dist(p,still['bones'][k]) for k,p in held['bones'].items())
   report={'who':who,'scope':'exact '+SKU+' native lifecycle; sampled projection and palm proxies, not full skin collision or iPhone','before':before,'trace':trace,'held':held,'still':still,'cold':cold,'coldStill':cold_still,
    'finding':{'activeToolSamples':sum(s['owned']==1 and s['plate'] is not None for s in trace),'activeSamples':len(trace),'heldTool':held['owned'],'coldTool':cold['owned'],'heldBoneDriftM':drift,'coldRootFixture':cold['rootFixture'],'plateFrontSamples':sum(bool(s['plate'] and s['plate']['verticesInFrontOfFootprint']) for s in trace)}}
   (folder/(who+'.json')).write_text(json.dumps(report,indent=2))
   # Preserve strict lifecycle gates and add same-frame actual contact.
   for s in [held,still,cold,cold_still]:
    qualify(s,target)
    assert math.dist(s['trial']['center'],contacts[0]['center'])<=.002,('workspace changed at hold/reload',s)
   assert held['owned']==still['owned']==cold['owned']==cold_still['owned']==1,report
   assert drift is not None and drift<=.002,report
   for left,right in [(held,still),(cold,cold_still)]:
    assert left['bones'].keys()==right['bones'].keys() and len(left['bones'])==8,report
    assert max(math.dist(v,right['bones'][k]) for k,v in left['bones'].items())<=.002,report
    assert math.dist(left['plate']['center'],right['plate']['center'])<=.002,report
   assert held['model']['modelId']==still['model']['modelId'] and not cold['model']['fallbackEnabled'],report
   report['contactSamples']=contacts
   print('WASH_WORKSPACE_CONTACT_PASS',who,case['yaw'],json.dumps({'samples':len(contacts),'maxPalmResidual':max(v for c in contacts for v in c['residuals'].values()),'finding':report['finding']}),flush=True)
   # Both real completion and cancellation are covered after cold restore.
   complete=who in ('alex',cases[1]['who'])
   if complete:
    await pause(False);deadline=time.monotonic()+20
    while time.monotonic()<deadline:
     done=await read()
     if not done['action']:break
     assert done['action']['targetInstanceId']==target and done['dirtyDishes']==7,done
     if done['owned']:qualify(done,target)
    await page.wait_for_timeout(350);done=await read()
    assert done['action'] is None and done['owned']==0 and done['dirtyDishes']==4,done
   else:
    await page.locator('#pick-'+who).tap();await page.locator('#plan-peek').tap()
    await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap()
    await page.locator('#queue-close').tap()
    for _ in range(60):
     if not (await read())['action']:break
     await page.wait_for_timeout(35)
    await pause(False);await page.wait_for_timeout(350)
    done=await read();assert done['action'] is None and done['owned']==0 and done['dirtyDishes']==7,done
   report['routeSamples']=len(route);report['settlement']='completed' if complete else 'cancelled'
   print('WASH_RETAIL_LIFECYCLE_PASS',who,case['yaw'],report['settlement'],len(route),flush=True)
   await page.screenshot(path=str(folder/(who+'-exit.png')))
   report['done']=done
   (folder/(who+'.json')).write_text(json.dumps(report,indent=2))
   print('WASH_BASELINE_OBSERVED',json.dumps({'who':who,**report['finding']}),flush=True)
   return {'who':who,'yaw':case['yaw'],'routeSamples':len(route),'settlement':report['settlement'],**report['finding']}
  try:
   await ready()
   return await asyncio.wait_for(bounded(),timeout=80)
  finally:await ctx.close()
 for case in cases:reports.append(await one(case))
 # Actual native shop/editor ownership on a fifth, independent context.
 case=cases[0];ctx,page=await fresh(case['root'])
 try:
  await rows(page,2)
  async def ownership():
   action=lambda s:page.locator('[data-parcel-action="'+s+'"]')
   before=await page.evaluate('()=>__A5World.snapshot()');ids={i['instanceId'] for i in before['world']['furniture']['instances']}
   await page.locator('#home-open').tap();await page.locator('#home-furnish').tap()
   await action('group:shop').tap();product=page.locator('[data-item-id="'+SKU+'"]');await product.scroll_into_view_if_needed();await product.tap();await action('try').tap()
   if not await action('apply').is_enabled():await action('auto').tap()
   assert await action('apply').is_enabled(),await page.locator('#parcel-editor').inner_text()
   await action('apply').tap()
   after=await page.evaluate('()=>__A5World.snapshot()');added=[i for i in after['world']['furniture']['instances'] if i['instanceId'] not in ids]
   assert len(added)==1,added
   item=added[0];id=item['instanceId'];credits=after['shop']['credits']
   assert item['itemDefinitionId']==SKU and item['purchasePriceCredits']==PRICE and item['location']=='home' and not item.get('support'),item
   assert before['shop']['credits']-credits==PRICE
   await action('exit').tap()
   async def ready_model():
    await page.wait_for_function("(id)=>{const s=__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='sink.farm'&&s.modelMeshes===5&&!s.fallbackEnabled}".replace('sink.farm',SKU),arg=id,timeout=30000)
   async def state():
    return await page.evaluate("""async id=>{
     const {SAVE_KEY}=await import('/src/simulation.js'),pc=await import('playcanvas'),r=JSON.parse(localStorage.getItem(SAVE_KEY));
     const root=pc.Application.getApplication().root.findByName('F2 purchased / '+id),m=__LifeSimFurnitureVisualQA()[id];
     return {item:r.world.furniture.instances.find(x=>x.instanceId===id),credits:r.shop.credits,version:r.version,model:m,
      transform:root?{world:root.getPosition().toArray(),rotation:root.getRotation().toArray()}:null};
    }""",id)
   def placed(s,identity=None):
    it=s['item'];assert it['itemDefinitionId']==SKU and it['purchasePriceCredits']==PRICE and s['credits']==credits and s['version']==1,s
    assert it['location']=='home' and s['model']['modelMeshes']==5 and not s['model']['fallbackEnabled'],s
    if identity is not None:assert s['model']['modelId']==identity,s
    assert math.hypot(s['transform']['world'][0]-it['x'],s['transform']['world'][2]-it['z'])<=.00001,s
    q=[0,math.sin(-it['yaw']*math.pi/360),0,math.cos(-it['yaw']*math.pi/360)]
    assert min(math.dist(s['transform']['rotation'],q),math.dist(s['transform']['rotation'],[-v for v in q]))<=.00001,s
   await ready_model();initial=await state();identity=initial['model']['modelId'];placed(initial)
   await page.locator('#home-open').tap();await page.locator('#home-furnish').tap()
   await action('group:owned').tap();await action('select:'+id).tap();await action('move').tap();await action('auto').tap()
   assert await action('apply').is_enabled();await action('apply').tap()
   moved=await state();placed(moved,identity);assert (moved['item']['x'],moved['item']['z'])!=(item['x'],item['z']),moved
   await action('group:owned').tap();await action('select:'+id).tap();await action('rotate').tap()
   if not await action('apply').is_enabled():await action('auto').tap()
   assert await action('apply').is_enabled();await action('apply').tap()
   rotated=await state();placed(rotated,identity);assert rotated['item']['yaw']==(moved['item']['yaw']+90)%360,rotated
   await action('group:owned').tap();await action('select:'+id).tap();await action('store').tap()
   stored=await state();assert stored['item']['location']=='storage' and stored['model']['modelMeshes']==0 and stored['credits']==credits and stored['version']==1,stored
   await action('group:storage').tap()
   card=page.locator('.furnish-storage-card').filter(has_text=id);assert await card.count()==1
   await card.get_by_role('button',name='↩ Разместить',exact=True).tap()
   assert await action('apply').is_enabled();await action('apply').tap();await ready_model()
   restored=await state();placed(restored,identity)
   await action('exit').tap()
   await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await rows(page,2);await ready_model()
   reloaded=await state();placed(reloaded);assert reloaded['item']==restored['item'],(reloaded,restored)
   final=await page.evaluate('()=>__A5World.snapshot()')
   assert any(i['instanceId']==case['fixture'] and i['itemDefinitionId']==SKU for i in final['world']['furniture']['instances']),final['world']['furniture']
   receipt={'initial':initial,'moved':moved,'rotated':rotated,'stored':stored,'restored':restored,'reloaded':reloaded,'creditsBefore':before['shop']['credits'],'creditsAfter':credits}
   (folder/'floor-ownership.json').write_text(json.dumps(receipt,indent=2));await page.screenshot(path=str(folder/'floor-ownership-reloaded.png'))
   print('WASH_RETAIL_OWNERSHIP_PASS',id,flush=True)
  await asyncio.wait_for(ownership(),timeout=80)
 finally:await ctx.close()
 (folder/'summary.json').write_text(json.dumps({'status':LABEL.upper()+'_RETAIL_LIFECYCLE_PASS','sku':SKU,'cases':reports,'ownership':True},indent=2))
 print('WASH_RETAIL_COMPLETE',SKU,len(reports),'OWNER_ART_ACCEPTED_IPHONE_NOT_RUN',flush=True)

if __name__=='__main__' and '--prepare' in sys.argv:prepare()
