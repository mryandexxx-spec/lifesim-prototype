"""Bounded shared physical-workspace prototype on original QA geometry.
Reuse exact seed, real touch actions, native/CAS rigs and WebKit.
No domain state hooks after browser boot. No production art qualification.
"""
import asyncio, json, math, sys, time, hashlib, subprocess, runpy
from pathlib import Path as P

def blob(data):return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()

def prepare():
 seed=P('game/tests/a5-world-seed.mjs');browser=P('game/tests/a5-world-browser.py')
 old=seed.read_bytes();driver=browser.read_bytes()
 assert blob(old)=='054062a69f2240a07fc6cbd6f0be06e7b6a8345e'
 assert blob(driver)=='05f762b0be56de1ee2e0684bf1e1a1f1cc2111a6'
 anchor='  motions={standing,carry,reading,watering,swimming,food,care,finalStages,dancer,speaker};'
 assert old.decode().count(anchor)==1
 extra="""  const washBaseline=[];
  for(const who of [dancer,speaker,'alex','mira']){
   const r=homeKitchen();
   r.kitchen.dirtyDishes=7;
   for(const id of residentIdsForSimulation(r))getActor(r,id).autonomy.enabled=false;
   const item=r.world.furniture.instances.find(i=>i.instanceId==='shop-sink-903');
   item.itemDefinitionId='sink.qa.farm.q-a1';
   // Same original mesh, one rotated native case per rig. Prefer a legal 180
   // turn; if another resident blocks it, try other cardinal orientations.
   let goal=null;
   for(const yaw of (who==='alex'||who==='mira'?[180,90,270]:[0])){
    item.yaw=yaw;r.world.furniture.revision++;
    const candidate=furnitureActionApproach(r.world,'wash',item.instanceId);
    if(candidate&&isWalkable(candidate.x,candidate.z,r.world)&&residentCollisionFree(r,who,candidate)){goal=candidate;break;}
   }
   check(goal&&residentCollisionFree(r,who,goal),'wash baseline approach '+who);
   const actor=getActor(r,who);actor.position={...goal};
   check(!actor.action,'wash baseline fresh action '+who);
   r.paused=true;washBaseline.push({who,yaw:item.yaw,root:copy(r)});
  }
"""
 seed.write_text(old.decode().replace(anchor,extra+anchor.replace('food,care','food,washBaseline,care')))
 try:subprocess.run(['node','tests/a5-world-seed.mjs','../seed.json'],cwd='game',check=True)
 finally:seed.write_bytes(old)
 assert blob(seed.read_bytes())=='054062a69f2240a07fc6cbd6f0be06e7b6a8345e'
 t=driver.decode()
 start=t.index("   if scope in ('all','kitchen'):")
 end=t.index("   if scope in ('all','care'):",start)
 replacement="""   if scope=='kitchen':
    import runpy
    wash=runpy.run_path('game/tests/wash-baseline-probe.py')
    await wash['run'](fresh=fresh,rows=rows,out=out,cases=m['washBaseline'])
    completed.append('kitchen')
"""
 browser.write_text(t[:start]+replacement+t[end:])
 print('WASH_BASELINE_READY four fresh cases, unchanged runtime',flush=True)

PROBE="""async ({who,fixture})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 await new Promise((resolve,reject)=>{const done=()=>{clearTimeout(timer);resolve();};
  const timer=setTimeout(()=>{app.off('frameend',done);reject(Error('frameend timeout'));},2500);app.once('frameend',done);});
 const root=__A5World.snapshot(),native=who==='alex'||who==='mira';
 const actor=native?__LifeSimGardenSessionQA().actors[who]:root.population.residentsById[who].actor;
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
 return {who,paused:root.paused,minutes:root.minutes,dirtyDishes:root.kitchen.dirtyDishes,action:actor.action,position:actor.position,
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
 target='shop-sink-903'
 assert [c['who'] for c in cases][-2:]==['alex','mira'] and len(cases)==4
 folder=out/'wash-workspace';folder.mkdir(parents=True,exist_ok=True)
 reports=[]
 async def one(case):
  who=case['who'];native=who in ('alex','mira')
  ctx,page=await fresh(case['root'])
  read=lambda:page.evaluate(PROBE,{'who':who,'fixture':target})
  async def ready():
   await rows(page,2)
   await page.wait_for_function("(id)=>{const s=__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='sink.qa.farm.q-a1'&&s.modelMeshes===5&&!s.fallbackEnabled}",arg=target,timeout=30000)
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
   trace=[];contacts=[];deadline=time.monotonic()+25
   while time.monotonic()<deadline:
    s=await read();a=s['action'] or {}
    if a.get('id')=='wash' and a.get('phase')=='using':
     assert a.get('targetInstanceId')==target,a
     trace.append(s)
     (folder/(who+'-active-trace.json')).write_text(json.dumps(trace,indent=2))
     if s['owned']:
      residuals=qualify(s,target);contacts.append({'elapsed':s['trial']['elapsed'],'residuals':residuals,'center':s['trial']['center']})
      if len(contacts)>=4 and contacts[-1]['elapsed']-contacts[0]['elapsed']>=2.4:break
     elif contacts:raise AssertionError(('working contact lost after admission',s))
   assert len(contacts)>=4 and contacts[-1]['elapsed']-contacts[0]['elapsed']>=2.4,('full wash stroke not observed',trace[-3:])
   assert contacts[0]['elapsed']<=4.8,('late working admission',contacts)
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
   report={'who':who,'scope':'physical workspace prototype; palm proxies, not full skin or retail ART','before':before,'trace':trace,'held':held,'still':still,'cold':cold,'coldStill':cold_still,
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
   # Existing queue UI cancel, no completion reward. Capture cleanup.
   await page.locator('#pick-'+who).tap();await page.locator('#plan-peek').tap()
   await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap()
   await page.locator('#queue-close').tap()
   for _ in range(60):
    if not (await read())['action']:break
    await page.wait_for_timeout(35)
   await pause(False);await page.wait_for_timeout(350)
   done=await read();assert done['action'] is None and done['owned']==0 and done['dirtyDishes']==7,done
   report['done']=done
   (folder/(who+'.json')).write_text(json.dumps(report,indent=2))
   print('WASH_BASELINE_OBSERVED',json.dumps({'who':who,**report['finding']}),flush=True)
   return {'who':who,**report['finding']}
  try:
   await ready()
   return await asyncio.wait_for(bounded(),timeout=80)
  finally:await ctx.close()
 for case in cases:reports.append(await one(case))
 (folder/'summary.json').write_text(json.dumps({'status':'WORKSPACE_CONTACT_PROTOTYPE_PASS','cases':reports},indent=2))
 print('WASH_WORKSPACE_COMPLETE',len(reports),'RETAIL_ART_NOT_QUALIFIED',flush=True)

if __name__=='__main__' and '--prepare' in sys.argv:prepare()
