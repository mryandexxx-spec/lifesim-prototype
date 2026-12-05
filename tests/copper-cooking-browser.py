"""B2.1: actual cooking pose/grip and bounded pause lifecycle on four native rigs.
Run only against the staged real build. No production hooks or actor mutations.
"""
import asyncio, copy, functools, http.server, json, math, pathlib, threading, time
from playwright.async_api import async_playwright
P=pathlib.Path
game=P('game/site').resolve()
out=P('evidence');out.mkdir(exist_ok=True)
seed=json.loads(P('seed-copper.json').read_text())

INSTALL=r'''async ({who,fixtureId})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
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
 window.__CopperCookProbe=()=>{
  const root=__A5World.snapshot(),actor=who==='alex'||who==='mira'?__LifeSimGardenSessionQA().actors[who]:root.population.residentsById[who].actor;
  const fixture=app.root.findByName('F2 purchased / '+fixtureId),model=fixture?.findByName('Meshy furniture stove.copper');
  const pots=scan(app.root,'LifeSim copper cooking pot'),spoons=scan(app.root,'LifeSim copper cooking spoon'),props=scan(app.root,'CAS kitchen cook');
  const state={who,minutes:root.minutes,paused:root.paused,action:actor.action,position:actor.position,kitchen:root.kitchen,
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
  if(stoveFaces.length!==2852||potFaces.length!==228||spoonFaces.length!==56||geometry(prop).length!==56||!model.findByName('oven_door'))throw Error('Wrong source geometry or duplicate representation');
  if(visible(fixture.findByName('F4G cooking pot'))||visible(fixture.findByName('F4G stirring spoon')))throw Error('Duplicate fixture cookware');
  const top=(x,z,faces)=>{let y=-Infinity;for(const [a,b,c] of faces){
   const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z,det=dx*ez-ex*dz;
   if(Math.abs(det)<1e-10)continue;
   const u=((x-a.x)*ez-(z-a.z)*ex)/det,v=(dx*(z-a.z)-dz*(x-a.x))/det;
   if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)y=Math.max(y,a.y+u*(b.y-a.y)+v*(c.y-a.y));
  }return y;};
  const potVertices=potFaces.flat(),center=local(pot.getPosition()),scale=pot.getLocalScale(),bottom=Math.min(...potVertices.map(p=>p.y)),rim=Math.max(...potVertices.map(p=>p.y));
  const key=JSON.stringify([xyz(center),xyz(scale)]);
  if(supportCache?.key!==key){
   const rays=[];for(let r=0;r<=15;r++)for(let i=0;i<128;i++){const t=i*Math.PI/64,x=center.x+.162*r/15*Math.cos(t),z=center.z+.162*r/15*Math.sin(t),y=top(x,z,stoveFaces);rays.push({x,z,y:Number.isFinite(y)?y:null});}
   const failures=rays.filter(p=>p.y===null||bottom-p.y>.0023||p.y-bottom>.0002);
   supportCache={key,rays:rays.length,failures:failures.length,examples:failures.slice(0,8),min:Math.min(...rays.filter(p=>p.y!==null).map(p=>p.y)),max:Math.max(...rays.filter(p=>p.y!==null).map(p=>p.y))};
  }
  const points=[];for(const [a,b,c] of spoonFaces)for(let i=0;i<=4;i++)for(let j=0;j<=4-i;j++)points.push(a.clone().add(b.clone().sub(a).mulScalar(i/4)).add(c.clone().sub(a).mulScalar(j/4)));
  const finiteMin=a=>{const b=a.filter(Number.isFinite);return b.length?Math.min(...b):null;};
  const stoveGap=finiteMin(points.map(p=>p.y-top(p.x,p.z,stoveFaces))),potGap=finiteMin(points.map(p=>p.y-top(p.x,p.z,potFaces)));
  const mi=spoon.findComponents('render').flatMap(c=>c.meshInstances||[])[0],raw=[];mi.mesh.getPositions(raw);
  const bowl=[];for(let i=0;i<raw.length;i+=3)if(raw[i]<=-.11804)bowl.push(meshPoint(mi.node,raw.slice(i,i+3)));
  const floor=p=>top(p.x,p.z,potFaces),inside=p=>Number.isFinite(floor(p))&&floor(p)<rim-.10;
  const bowlCenter=meshPoint(mi.node,[-.19288,.0144,0]),dipped=bowl.filter(p=>inside(p)&&p.y<rim-.005&&p.y>=floor(p)-.001);
  const family=who==='alex'||who==='mira'?'legacy':'cas',skeleton=prop.parent;
  const bone=(side,part)=>skeleton.findByName(family==='cas'?({arm:'upperarm01',fore:'lowerarm01',hand:'wrist',foot:'foot'}[part]+'.'+side):'mixamorig:'+(side==='R'?'Right':'Left')+({arm:'Arm',fore:'ForeArm',hand:'Hand',foot:'Foot'}[part]));
  const joint=(side,part)=>{const n=bone(side,part);if(!n)throw Error('Missing real joint '+side+part);return n.getPosition().clone();};
  const arms=['R','L'].map(side=>({side,shoulder:joint(side,'arm'),elbow:joint(side,'fore'),wrist:joint(side,'hand')}));
  const lateral=arms[0].shoulder.clone().sub(arms[1].shoulder);lateral.y=0;lateral.normalize();
  const mid=arms[0].shoulder.clone().add(arms[1].shoulder).mulScalar(.5),side=p=>p.clone().sub(mid).dot(lateral);
  const digits=['Thumb','Index','Middle','Ring','Pinky'].map((name,i)=>Array.from({length:family==='legacy'?4:3},(_,j)=>skeleton.findByName(family==='legacy'?'mixamorig:RightHand'+name+(j+1):'finger'+(i+1)+'-'+(j+1)+'.R')).filter(Boolean));
  if(digits.some(d=>d.length<3))throw Error('Missing real finger chain');
  const fingerPoints=digits.map(d=>d.map(b=>b.getPosition().clone()));
  const handleA=mi.node.getWorldTransform().transformPoint(new pc.Vec3(.13,.0144,0)),handleB=mi.node.getWorldTransform().transformPoint(new pc.Vec3(.33279842138290405,.0144,0));
  const handle=mi.node.getWorldTransform().transformPoint(new pc.Vec3(.28,.0144,0)),shaft=handleB.clone().sub(handleA).normalize();
  const bends=fingerPoints.slice(1).map(d=>Math.acos(Math.max(-1,Math.min(1,d[1].clone().sub(d[0]).normalize().dot(d[2].clone().sub(d[1]).normalize()))))*180/Math.PI);
  const fingerDistances=fingerPoints.map(d=>Math.min(...d.slice(1).map((p,i)=>distSegments(d[i],p,handleA,handleB))));
  const across=fingerPoints[1][0].clone().sub(fingerPoints[4][0]).normalize();
  const palmAlignment=Math.abs(across.dot(shaft));
  const jointPoints=[...arms.flatMap(a=>[a.shoulder,a.elbow,a.wrist]),...fingerPoints.flat(),...['R','L'].map(s=>joint(s,'foot'))];
  if(jointPoints.some(p=>![p.x,p.y,p.z].every(Number.isFinite)))throw Error('Nonfinite actual joints');
  return {...state,ready:true,family,meshCounts:[stoveFaces.length,potFaces.length,spoonFaces.length],
   pot:{center:xyz(center),scale:xyz(scale),bottom,rim,cavity:top(center.x,center.z,potFaces),support:supportCache},
   contact:{stoveGap,potGap,bowlInside:bowl.filter(inside).length,bowlCount:bowl.length,centerInside:inside(bowlCenter),dipped:dipped.length,bowlCenter:xyz(bowlCenter),scale:xyz(mi.node.getWorldTransform().getScale())},
   grip:{bends,fingerDistances,palmAlignment,handle:xyz(handle),fingers:fingerPoints.map(d=>d.map(xyz))},
   arms:arms.map(a=>({side:a.side,shoulder:xyz(local(a.shoulder)),elbow:xyz(local(a.elbow)),wrist:xyz(local(a.wrist)),elbowSide:side(a.elbow),wristSide:side(a.wrist)})),
   forearmGap:distSegments(arms[0].elbow,arms[0].wrist,arms[1].elbow,arms[1].wrist),
   freeze:[...jointPoints.flatMap(xyz),...xyz(handle),...xyz(bowlCenter)],diagnostic:window.__CopperCookLive?.()??null};
 };
}'''

def qualify(s,label):
 assert s['ready'] and s['action']['cookStage']=='cooking',(label,'not ready',s)
 assert s['potCount']==s['spoonCount']==s['propCount']==1,(label,'duplicate/missing',s)
 v=s['pot'];c=s['contact'];g=s['grip'];right,left=s['arms']
 assert math.dist(v['center'],[.256038538104774,.985,-.10038538609])<.0002,(label,'pot pose',v)
 assert math.dist(v['scale'],[.6,.5,.6])<.0002,(label,'pot scale',v)
 assert v['support']['rays']==2048 and v['support']['failures']==0,(label,'support',v)
 assert v['rim']-v['cavity']>.12,(label,'hollow volume',v)
 assert c['stoveGap'] is not None and c['stoveGap']>=-.01,(label,'stove collision sample',c)
 assert c['potGap'] is not None and c['potGap']>=-.002,(label,'pot collision sample',c)
 assert c['centerInside'] and c['dipped']>0 and c['bowlInside']==c['bowlCount'],(label,'bowl contact',c)
 assert max(abs(a-b) for a,b in zip(c['scale'],[1.10,.70,.55]))<=.003,(label,'utensil dimensions',c)
 # Anatomical sides come from the actual shoulders, independent of target naming.
 assert right['wristSide']>.025 and left['wristSide']<-.025,(label,'crossed wrists',s['arms'])
 assert right['elbowSide']>.015 and left['elbowSide']<-.015,(label,'crossed elbows',s['arms'])
 assert s['forearmGap']>.035,(label,'forearm overlap',s['forearmGap'])
 assert s['diagnostic'] and s['diagnostic']['planned']['rightError']<=.02,(label,'unreachable working wrist',s['diagnostic'])
 # Actual joint geometry: an open hand at a computed palm anchor must fail.
 assert sum(x>=25 for x in g['bends'])>=3,(label,'open fingers',g)
 assert sum(x<=.035 for x in g['fingerDistances'][1:])>=3 and g['fingerDistances'][0]<=.045,(label,'fingers do not reach real handle',g)
 assert g['palmAlignment']>=.80,(label,'handle lies along rather than across palm',g)

async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(game)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/?furniture=qa&garden-start-paused=1'
 errors=[];results=[]
 async with async_playwright() as pw:
  browser=await pw.webkit.launch()
  try:
   for case in seed['cases']:
    label=case['id']+'-'+str(case['yaw']);print('COPPER_CASE_START',label,flush=True)
    ctx=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True,service_workers='block')
    await ctx.add_init_script(script='const s='+json.dumps({'root':case['root'],'key':seed['key'],'tour':seed['tour']})+';if(!localStorage.getItem(s.key))localStorage.setItem(s.key,JSON.stringify(s.root));localStorage.setItem(s.tour,"done");')
    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    samples=[];phase='boot';last=None
    async def boot(reload=False):
     if reload:await page.reload(wait_until='domcontentloaded',timeout=60000)
     else:await page.goto(url,wait_until='domcontentloaded',timeout=60000)
     await page.locator('#loading').wait_for(state='hidden',timeout=90000)
     await page.wait_for_function("()=>window.__A5World?.stats().length===2&&__A5World.stats().every(r=>r.status==='ready'&&r.bones===104&&r.visible&&!r.fallback)",timeout=120000)
     await page.wait_for_function("id=>{const v=window.__LifeSimFurnitureVisualQA?.()[id];return v?.phase==='ready'&&v.modelMeshes>0&&!v.fallbackEnabled}",arg=case['stove'],timeout=30000)
     await page.evaluate(INSTALL,{'who':case['id'],'fixtureId':case['stove']})
     await page.wait_for_function('()=>window.__CopperCookProbe?.().ready',timeout=30000)
    async def read():return await page.evaluate('()=>__CopperCookProbe()')
    try:
     await boot();phase='cold-paused';last=await read();qualify(last,label+' '+phase)
     assert last['paused'],last
     identity=last['visual']['modelId'];startKitchen=copy.deepcopy(last['kitchen'])
     await page.evaluate('(id)=>__A5World.focusResident(id)',case['id'])
     await page.wait_for_timeout(250);still=await read();qualify(still,label+' cold-still')
     assert still['minutes']==last['minutes'] and still['position']==last['position'],(last,still)
     assert max(abs(a-b) for a,b in zip(last['freeze'],still['freeze']))<.002,(label,'cold pose drift',last,still)
     await page.screenshot(path=str(out/('copper-cold-'+label+'.png')))
     await page.locator('#pause-btn').tap();phase='active'
     started=time.monotonic()
     while time.monotonic()-started<40:
      last=await read();qualify(last,label+' active')
      assert last['visual']['modelId']==identity and not last['visual']['fallbackEnabled'],last
      if not samples or last['action']['elapsed']>samples[-1]['action']['elapsed']:samples.append(last)
      if len(samples)>=8 and samples[-1]['action']['elapsed']-samples[0]['action']['elapsed']>=3.2:break
      await page.wait_for_timeout(80)
     assert len(samples)>=8 and samples[-1]['action']['elapsed']-samples[0]['action']['elapsed']>=3.2,(label,'insufficient cycle',samples)
     assert max(math.dist(s['grip']['handle'],samples[0]['grip']['handle']) for s in samples)>.003,(label,'no stirring motion')
     await page.locator('#pause-btn').tap();phase='paused';await page.wait_for_timeout(200)
     held=await read();qualify(held,label+' held');await page.wait_for_timeout(250)
     still=await read();qualify(still,label+' held-still')
     assert held['paused'] and still['paused'] and held['minutes']==still['minutes'],(held,still)
     assert held['position']==still['position'] and max(abs(a-b) for a,b in zip(held['freeze'],still['freeze']))<.002,(label,'paused pose drift',held,still)
     await page.screenshot(path=str(out/('copper-active-'+label+'.png')))
     phase='reload';await boot(reload=True);reloaded=await read();qualify(reloaded,label+' reload')
     assert reloaded['paused'] and reloaded['position']==held['position'],(label,'reload position',held,reloaded)
     assert abs(reloaded['action']['elapsed']-held['action']['elapsed'])<=.31,(label,'reload time',held['action'],reloaded['action'])
     await page.evaluate('(id)=>__A5World.focusResident(id)',case['id'])
     await page.screenshot(path=str(out/('copper-reload-'+label+'.png')))
     natural=case['id']=='mira';exitStages=[]
     if natural:
      phase='completion';await page.locator('#pause-btn').tap();deadline=time.monotonic()+75
      while time.monotonic()<deadline:
       done=await read();action=done['action'] or {};stage=action.get('cookStage')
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
      await page.locator('#pause-btn').tap();await page.wait_for_timeout(350);done=await read()
      assert not done['action'] and done['potCount']==done['spoonCount']==done['propCount']==0,done
     await page.evaluate('(id)=>__A5World.focusResident(id)',case['id'])
     await page.screenshot(path=str(out/('copper-finished-'+label+'.png')))
     report={'id':case['id'],'yaw':case['yaw'],'family':last['family'],'samples':len(samples),'span':samples[-1]['action']['elapsed']-samples[0]['action']['elapsed'],
      'minForearmGap':min(s['forearmGap'] for s in samples),'minFingerBend':min(min(s['grip']['bends']) for s in samples),'maxFingerDistance':max(max(s['grip']['fingerDistances']) for s in samples),
      'coldPause':True,'pause':True,'reload':True,'cancel':not natural,'naturalCompletion':natural,'exitStages':exitStages,'fullSkinnedMeshCollisionProof':False}
     results.append(report)
     (out/('copper-pose-'+label+'.json')).write_text(json.dumps({'report':report,'samples':samples,'held':held,'reloaded':reloaded,'finished':done},indent=2))
     print('COPPER_CASE_PASS',json.dumps(report),flush=True)
    except Exception:
     try:last=await read()
     except Exception as e:last={'probeError':str(e)}
     (out/('copper-failure-'+label+'.json')).write_text(json.dumps({'phase':phase,'last':last,'samples':samples,'pageErrors':errors},indent=2))
     try:await page.screenshot(path=str(out/('copper-failure-'+label+'.png')))
     except Exception:pass
     print('COPPER_CASE_FAILURE',label,phase,json.dumps(last),flush=True)
     raise
    finally:await ctx.close()
   assert len(results)==4 and not errors,(results,errors)
   (out/'copper-pose-summary.json').write_text(json.dumps({'status':'PASS','engine':'webkit','cases':results,'limitations':['Joint-based grasp evidence; complete skinned-mesh collision is not claimed.','Four distributed actor/yaw cases, not a Cartesian product.','Physical iPhone acceptance remains separate.']},indent=2))
  finally:await browser.close();server.shutdown()
asyncio.run(asyncio.wait_for(main(),timeout=420))
