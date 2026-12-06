"""Read-only wash baseline. Green means reliable observation, not qualified motion.
Reuse existing exact A5 seed, real touch actions, native/CAS rigs and WebKit.
No runtime edits, no new model, no domain state hooks after browser boot.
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
  rootLocal:owner?xyz(owner.getLocalPosition()):null,rootFixture:owner?local(owner.getPosition()):null,bones,
  plate:tool?{center:local(tool.getPosition()),vertices:points.length,bounds,verticesInFrontOfFootprint:count}:null,
  cas:native?null:__A5World.stats().find(r=>r.id===who)?.special??null};
}"""

async def run(*,fresh,rows,out,cases):
 helper=runpy.run_path('game/tests/prep-worktop-browser.py')
 focus=helper['focus_ready']
 target='shop-sink-903'
 assert [c['who'] for c in cases][-2:]==['alex','mira'] and len(cases)==4
 folder=out/'wash-baseline';folder.mkdir(parents=True,exist_ok=True)
 reports=[]
 async def one(case):
  who=case['who'];native=who in ('alex','mira')
  ctx,page=await fresh(case['root'])
  read=lambda:page.evaluate(PROBE,{'who':who,'fixture':target})
  async def ready():
   await rows(page,2)
   await page.wait_for_function("(id)=>{const s=__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='sink.farm'&&s.modelMeshes===1&&!s.fallbackEnabled}",arg=target,timeout=30000)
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
   hit=await focus(page,target,35-case['yaw'],native_tap=True)
   assert hit['ok'],hit
   tap=hit['after']['nativeHit'];await page.touchscreen.tap(tap['x'],tap['y'])
   await page.locator('#action-sheet').wait_for(state='visible')
   await page.locator('#action-button').tap()
   await pause(False)
   trace=[];deadline=time.monotonic()+25
   while time.monotonic()<deadline:
    s=await read();a=s['action'] or {}
    if a.get('id')=='wash' and a.get('phase')=='using':
     assert a.get('targetInstanceId')==target,a
     trace.append(s)
     if a.get('elapsed',0)>=3.2 and len(trace)>=3:break
   assert trace and (trace[-1]['action'] or {}).get('elapsed',0)>=3.2,('native admission not observed',trace[-2:])
   await pause(True);await page.wait_for_timeout(200)
   held=await read();await page.wait_for_timeout(250);still=await read()
   assert held['paused'] and held['action']['id']=='wash' and held['dirtyDishes']==still['dirtyDishes']==7
   assert held['minutes']==still['minutes'] and held['action']==still['action'] and held['position']==still['position'],(held,still)
   await page.screenshot(path=str(folder/(who+'-held.png')))
   # Observe cold recovery even when the real tool is missing: do not wait
   # for a passing visual result, do not manipulate action/bones.
   await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await ready()
   camera=await focus(page,target,35-case['yaw']);assert camera['ok'],camera
   cold=await read();await page.wait_for_timeout(250);cold_still=await read()
   assert cold['paused'] and cold['action']['id']=='wash' and cold['action']['targetInstanceId']==target,cold
   assert cold['dirtyDishes']==7 and cold['minutes']==held['minutes'] and cold['position']==held['position'],(held,cold)
   await page.screenshot(path=str(folder/(who+'-cold.png')))
   drift=None
   if held['bones'] and held['bones'].keys()==still['bones'].keys():
    drift=max(math.dist(p,still['bones'][k]) for k,p in held['bones'].items())
   report={'who':who,'scope':'baseline evidence only; not a contact/visual PASS','before':before,'trace':trace,'held':held,'still':still,'cold':cold,'coldStill':cold_still,
    'finding':{'activeToolSamples':sum(s['owned']==1 and s['plate'] is not None for s in trace),'activeSamples':len(trace),'heldTool':held['owned'],'coldTool':cold['owned'],'heldBoneDriftM':drift,'coldRootFixture':cold['rootFixture'],'plateFrontSamples':sum(bool(s['plate'] and s['plate']['verticesInFrontOfFootprint']) for s in trace)}}
   (folder/(who+'.json')).write_text(json.dumps(report,indent=2))
   # Strict shared lifecycle gates. Physical basin contact remains OPEN.
   assert held['owned']==still['owned']==cold['owned']==cold_still['owned']==1,report
   assert drift is not None and drift<=.002,report
   for left,right in [(held,still),(cold,cold_still)]:
    assert left['bones'].keys()==right['bones'].keys() and len(left['bones'])==8,report
    assert max(math.dist(v,right['bones'][k]) for k,v in left['bones'].items())<=.002,report
    assert math.dist(left['plate']['center'],right['plate']['center'])<=.002,report
   assert held['model']['modelId']==still['model']['modelId'] and not cold['model']['fallbackEnabled'],report
   print('WASH_SHARED_HOLD_PASS',who,case['yaw'],json.dumps(report['finding']),flush=True)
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
 (folder/'summary.json').write_text(json.dumps({'status':'LIFECYCLE_ONLY_PASS','cases':reports},indent=2))
 print('WASH_SHARED_HOLD_COMPLETE',len(reports),'CONTACT_NOT_QUALIFIED',flush=True)

if __name__=='__main__' and '--prepare' in sys.argv:prepare()
