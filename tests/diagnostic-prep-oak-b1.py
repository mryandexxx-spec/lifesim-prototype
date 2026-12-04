"""B1.3 diagnostic only. Adapt verified existing GLB; no release/runtime modifications."""
from pathlib import Path
import hashlib,struct,json,math
P=Path
site=P('game/site')
evidence=P('evidence');evidence.mkdir(exist_ok=True)
asset=site/'assets/furniture/meshy-room-v2/microwave_counter.glb'
original=asset.read_bytes()
sha='dbf205e91812874d8dc560f9039bfcb4aeb401dcd1358e0239c623d97e8290a7'
assert len(original)==432064 and hashlib.sha256(original).hexdigest()==sha
magic,version,total,n,jtype=struct.unpack_from('<4sIIII',original)
assert (magic,version,total,jtype)==(b'glTF',2,len(original),0x4e4f534a)
j=json.loads(original[20:20+n])
bn,bt=struct.unpack_from('<II',original,20+n);assert bt==0x004e4942
buf=original[28+n:28+n+bn]
assert j['nodes']==[{'name':'geometry_0','mesh':0}]
assert len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1 and len(j['materials'])==1
prim=j['meshes'][0]['primitives'][0]
assert prim['attributes']=={'POSITION':1,'TEXCOORD_0':2,'NORMAL':3} and prim['indices']==0
assert len(j['bufferViews'])==5 and len(j['accessors'])==4 and j['images'][0]['bufferView']==2
def stream(k):
 a=j['accessors'][k];v=j['bufferViews'][a['bufferView']]
 assert not v.get('byteStride') and not a.get('sparse')
 return buf[v.get('byteOffset',0)+a.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
pos=list(struct.iter_unpack('<3f',stream(1)))
nor=list(struct.iter_unpack('<3f',stream(3)))
uv=list(struct.iter_unpack('<2f',stream(2)))
ids=[v[0] for v in struct.iter_unpack('<I',stream(0))]
assert len(pos)==len(nor)==len(uv)==4345 and len(ids)==10878
lo=j['accessors'][1]['min'];hi=j['accessors'][1]['max']
sx=1.209/(hi[0]-lo[0]);sy=1.23/(hi[1]-lo[1]);sz=.7998/(hi[2]-lo[2])
fitted=[(-(x-(lo[0]+hi[0])/2)*sx,(y-lo[1])*sy,-(z-(lo[2]+hi[2])/2)*sz) for x,y,z in pos]
parent=list(range(len(pos)))
def root(i):
 while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
 return i
def union(a,b):parent[root(a)]=root(b)
seen={}
for i,v in enumerate(pos):
 key=tuple(math.floor(x*1e5+.5) for x in v)
 if key in seen:union(i,seen[key])
 else:seen[key]=i
triangles=list(zip(ids[::3],ids[1::3],ids[2::3]))
for a,b,c in triangles:union(a,b);union(a,c)
groups={}
for tri in triangles:groups.setdefault(root(tri[0]),[]).append(tri)
assert len(groups)==106,len(groups)
removed={k for k,g in groups.items() if min(fitted[i][1] for t in g for i in t)>=.84}
keep=[t for t in triangles if root(t[0]) not in removed]
assert len(removed)==69 and len(keep)==1046,(len(removed),len(keep))
used=sorted({i for t in keep for i in t});remap={v:i for i,v in enumerate(used)}
max_y=max(fitted[i][1] for i in used)
assert abs(max_y-.857215293198824)<1e-6,max_y
assert abs(min(fitted[i][1] for i in used))<1e-6
lift=.945/max_y
def normal(i):
 x,y,z=nor[i];v=(-x/sx,y/(sy*lift),-z/sz);l=math.sqrt(sum(t*t for t in v));assert l>0
 return tuple(t/l for t in v)
positions=[(fitted[i][0],fitted[i][1]*lift,fitted[i][2]) for i in used]
normals=[normal(i) for i in used]
uvs=[uv[i] for i in used]
tri=[tuple(remap[i] for i in t) for t in keep]
# Rebuild glTF without discarded vertices. Retain the exact source image bytes.
index=b''.join(struct.pack('<3I',*t) for t in tri)
pos_stream=b''.join(struct.pack('<3f',*p) for p in positions)
normal_stream=b''.join(struct.pack('<3f',*v) for v in normals)
uv_stream=b''.join(struct.pack('<2f',*v) for v in uvs)
image_view=j['bufferViews'][2]
image=buf[image_view['byteOffset']:image_view['byteOffset']+image_view['byteLength']]
streams=[index,pos_stream,image,uv_stream,normal_stream]
out=bytearray()
for view,data in zip(j['bufferViews'],streams):
 while len(out)%4:out.append(0)
 view['byteOffset']=len(out);view['byteLength']=len(data);out.extend(data)
while len(out)%4:out.append(0)
actual=list(struct.iter_unpack('<3f',pos_stream))
bounds={'min':[min(p[k] for p in actual) for k in range(3)],'max':[max(p[k] for p in actual) for k in range(3)]}
assert abs(bounds['min'][1])<1e-6 and abs(bounds['max'][1]-.945)<1e-6
assert bounds['min'][0]>=-.65 and bounds['max'][0]<=.65 and bounds['min'][2]>=-.43 and bounds['max'][2]<=.43
for k,fmt,data in [(1,'<3f',pos_stream),(2,'<2f',uv_stream),(3,'<3f',normal_stream)]:
 values=list(struct.iter_unpack(fmt,data));ac=j['accessors'][k]
 ac['count']=len(used);ac['byteOffset']=0
 ac['min']=[min(v[i] for v in values) for i in range(len(values[0]))]
 ac['max']=[max(v[i] for v in values) for i in range(len(values[0]))]
j['accessors'][0].update(count=3*len(tri),min=[0],max=[len(used)-1])
j['buffers'][0]['byteLength']=len(out)
# Ray grid measures actual re-serialized float32 triangles, not a bounding box.
def top(x,z):
 hit=-math.inf
 for ia,ib,ic in tri:
  a,b,c=actual[ia],actual[ib],actual[ic]
  ux,uz=b[0]-a[0],b[2]-a[2];vx,vz=c[0]-a[0],c[2]-a[2]
  d=ux*vz-uz*vx
  if abs(d)<1e-10:continue
  u=((x-a[0])*vz-(z-a[2])*vx)/d
  v=(ux*(z-a[2])-uz*(x-a[0]))/d
  if u>=-1e-7 and v>=-1e-7 and u+v<=1+1e-7:hit=max(hit,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]))
 return hit
ys=[top(-.5+i*.02,-.34+k*.02) for i in range(51) for k in range(35)]
assert len(ys)==1785 and all(math.isfinite(y) and abs(y-.945)<=.005 for y in ys),(min(ys),max(ys))
js=json.dumps(j,separators=(',',':'),ensure_ascii=True).encode();js+=b' '*(-len(js)%4)
data=struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(out),len(js),0x4e4f534a)+js+struct.pack('<II',len(out),0x004e4942)+out
assert len(data)<650000
digest=hashlib.sha256(data).hexdigest()
(evidence/'prep-oak-b1-candidate.glb').write_bytes(data)
receipt={'sourceSha256':sha,'candidateSha256':digest,'bytes':len(data),'triangles':len(tri),'vertices':len(used),'bounds':bounds,'sourceTextureSha256':hashlib.sha256(image).hexdigest(),'removedComponents':len(removed),'retainedComponents':len(groups)-len(removed),'supportRays':len(ys),'supportMin':min(ys),'supportMax':max(ys)}
(evidence/'prep-oak-candidate.json').write_text(json.dumps(receipt,indent=2))
print('PREP_OAK_CANDIDATE',json.dumps(receipt),flush=True)
# Disposable QA site only. Same exact SKU and canonical placement, native-space fit.
asset.write_bytes(data)
meta=site/'src/meshy-room-v2-data.js';s=meta.read_text()
start=s.index('Object.freeze([')+len('Object.freeze(')
entries,end=json.JSONDecoder().raw_decode(s[start:])
entry=next(x for x in entries if x['sku']=='prep.oak')
assert entry['slug']=='microwave_counter' and entry['sha256']==sha
entry.update(height=bounds['max'][1],rotationY=0,bounds=bounds,bytes=len(data),sha256=digest,authoredSpace='instance-local')
meta.write_text(s[:start]+json.dumps(entries,separators=(',',':'),ensure_ascii=False)+s[start+end:])
# Use the known real saved native preparation stage; no other SKU test replay.
test=P('game/tests/a5-world-browser.py')
t=test.read_text()
def replace_once(a,b):
 global t
 assert t.count(a)==1,(a,t.count(a));t=t.replace(a,b,1)
replace_once("for kind in ['fridge','prep','cook','wash','meal','grill']:","for kind in ['prep']:")
probe="""async ({id,expected})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 const root=app.root.findByName('F2 purchased / '+id);
 const node=root?.findByName('Meshy furniture prep.oak');
 if(!node?.enabled)throw Error('candidate is not ready');
 const meshes=node.findComponents('render').filter(c=>c.enabled&&c.entity.enabled).flatMap(c=>c.meshInstances).filter(m=>m.visible!==false);
 if(meshes.length!==1)throw Error('expected single visible candidate');
 const p=[];if(meshes[0].mesh.getPositions(p)!==expected)throw Error('wrong candidate vertex count');
 let top=-Infinity;for(let i=1;i<p.length;i+=3)top=Math.max(top,p[i]);
 if(Math.abs(top-.945)>1e-5)throw Error('wrong candidate worktop');
 const vec=v=>[v.x,v.y,v.z];
 const props=['F4G chopped ingredients','F4G prep bowl'].map(name=>{const e=root.findByName(name);return {name,enabled:e?.enabled,position:e?vec(e.getLocalPosition()):null,scale:e?vec(e.getLocalScale()):null};});
 return {vertices:p.length/3,top,props,visual:window.__LifeSimFurnitureVisualQA()[id]};
}"""
anchor="     await page.screenshot(path=str(out/('world-motion-kitchen-'+kind+'.png')))"
replace_once(anchor,anchor+"\n     live=await page.evaluate("+repr(probe)+",{'id':furniture_id,'expected':"+str(len(used))+"})\n     assert live['visual']['sku']=='prep.oak' and not live['visual']['fallbackEnabled'],live\n     (out/'prep-oak-live.json').write_text(json.dumps({'live':live,'actor':first,'candidateSha256':"+repr(digest)+"},indent=2))\n     print('PREP_OAK_LIVE',json.dumps(live),flush=True)")
test.write_text(t)
print('PREP_OAK_DIAGNOSTIC_READY',flush=True)


# R4 broad rig test: exact prior geometry and technique. Build actual native
# held prep states for each resident via the same seed's real queue and stages.
seed_script=P('game/tests/a5-world-seed.mjs')
seed_source=seed_script.read_text()
# Legacy queue dispatch and arrival are driven by game.js, not tickHousehold.
# For a held-stage diagnostic use the same domain admission/arrival helpers.
seed_source="import {chooseResidentAction} from '../src/household.js';\nimport {arrive} from '../src/simulation.js';\n"+seed_source
seed_anchor='  motions={standing,carry,reading,watering,swimming,food,care,finalStages,dancer,speaker};'
assert seed_source.count(seed_anchor)==1
extra="""  const prepTrials=[];
  for(const [who,yaw] of [[dancer,0],[speaker,90],['alex',180],['mira',270]]){
   const r=homeKitchen();
   const table=r.world.furniture.instances.find(i=>i.instanceId==='shop-prep-901');
   table.yaw=yaw;
   // Seed canonical arrival points, not full-route evidence. CAS queue dispatch
   // is in tickHousehold; legacy dispatch and arrival are owned by game.js.
   // Use the same native admission/arrival helpers for the legacy held fixture.
   const actor=getActor(r,who);
   const place=goal=>{check(goal&&residentCollisionFree(r,who,goal),'prep trial approach '+who+' '+yaw);actor.position={...goal};};
   place(furnitureActionApproach(r.world,'fridge'));
   const legacy=who==='alex'||who==='mira';
   const detail=()=>JSON.stringify({action:actor.action,event:actor.event,position:actor.position});
   if(legacy){
    check(chooseResidentAction(r,'cook',false,who,'shop-stove-902',null,null,null,null,'cook.soup'),'prep trial legacy admission '+who+' '+detail());
    check(actor.action?.phase==='walking'&&actor.action.cookStage==='toFridge','prep trial legacy fridge '+who+' '+detail());
    // Same arrival transition as game.js at the verified fridge approach.
    arrive(actor);actor.action.cookStage='taking';
    tickHousehold(r,5);
   }else{
    check(enqueueAction(r.actionQueues,who,{type:'object',actionId:'cook',targetInstanceId:'shop-stove-902',recipeId:'cook.soup'}),'prep trial queue '+who);
    tickHousehold(r,.1);tickHousehold(r,.1);tickHousehold(r,2.7);tickHousehold(r,5);
   }
   check(actor.action?.prepInstanceId===table.instanceId,'prep trial reserved '+who+' '+detail());
   if(legacy)check(actor.action.phase==='walking'&&actor.action.cookStage==='toPrep','legacy native toPrep '+who+' '+detail());
   place(furnitureActionApproach(r.world,'prep',table.instanceId));
   if(legacy){arrive(actor);actor.action.cookStage='preparing';}
   else tickHousehold(r,.1);
   tickHousehold(r,1.1);
   check(actor.action?.id==='cook'&&actor.action.phase==='using'&&actor.action.cookStage==='preparing','prep trial native stage '+who+' '+JSON.stringify(actor.action));
   const restored=loadHousehold(copy(r)),held=getActor(restored,who).action;
   check(held?.id==='cook'&&held.phase==='using'&&held.cookStage==='preparing'&&held.prepInstanceId===table.instanceId,'prep trial restore '+who+' '+JSON.stringify(held));
   prepTrials.push({id:who,yaw,root:copy(restored)});
  }
"""
seed_script.write_text(seed_source.replace(seed_anchor,extra+seed_anchor.replace('finalStages,dancer','finalStages,prepTrials,dancer')))
# Generate once with the already-qualified Node fixture code.
import subprocess
subprocess.run(['node','tests/a5-world-seed.mjs','../seed-r4.json'],cwd='game',check=True)
seed_script.write_text(seed_source)

# R2: diagnostic CAS-only trial. The native runtime resets wrapper local
# position before special motion, so no accumulated translation. Do not patch
# saved actor position, routes, other kitchen kinds or original-rig avatar.
motion=site/'src/a5-kitchen-motion.mjs'
m=motion.read_text()
def patch(old,new):
 global m
 assert m.count(old)==1,(old,m.count(old));m=m.replace(old,new,1)
patch("const rightError=reach('R',right);", """let trial=null;
  if(kind==='prep'&&f.targetId==='shop-prep-901'){
   const app=pc.Application.getApplication(),item=app.root.findByName('F2 purchased / '+f.targetId);
   if(!item)throw Error('prep trial fixture absent');
   const world=item.getWorldTransform(),inv=new pc.Mat4().copy(world).invert();
   const local=p=>{const v=inv.transformPoint(p);return {x:v.x,y:v.y,z:v.z};};
   const toWorld=p=>world.transformPoint(new pc.Vec3(p.x,p.y,p.z));
   const readLegs=()=>['R','L'].map(side=>{
    const shoulder=names.get('upperarm01.'+side).getPosition().clone(),elbow=names.get('lowerarm01.'+side).getPosition().clone(),wrist=names.get('wrist.'+side).getPosition().clone();
    return {side,shoulder,elbow,wrist,length:shoulder.distance(elbow)+elbow.distance(wrist)};
   });
   const snapshot=()=>readLegs().map(l=>({side:l.side,shoulder:local(l.shoulder),elbow:local(l.elbow),wrist:local(l.wrist),length:l.length}));
   const initial=snapshot(),legacy=!!a.prepVisualRoot;
   const shoulderDx=initial[1].shoulder.x-initial[0].shoulder.x,shoulderDz=initial[1].shoulder.z-initial[0].shoulder.z;
   // Do not display a cutting stroke while the original avatar is still turning.
   if(legacy&&(shoulderDx<.20||Math.abs(shoulderDz)>.12)){
    window.__PrepTrial={phase:'turning',elapsed:f.elapsed,legacy:true,shoulderDx,shoulderDz};
    window.__PrepTrialSequence=(window.__PrepTrialSequence||0)+1;
    return {prop:null,targetError:null,leftError:null};
   }
   let lean=null;
   if(legacy){
    const spine=a.prepVisualRoot.findByName('mixamorig:Spine');
    const feet=['Left','Right'].map(side=>a.prepVisualRoot.findByName('mixamorig:'+side+'Foot'));
    if(!spine||feet.some(x=>!x))throw Error('legacy prep spine/foot joints absent');
    const footBefore=feet.map(x=>local(x.getPosition())),pivot=local(spine.getPosition());
    const center=k=>(initial[0].shoulder[k]+initial[1].shoulder[k])*.5;
    const angle=Math.atan2(center('z')-pivot.z,center('y')-pivot.y)*180/Math.PI;
    const delta=Math.max(-18,Math.min(18,15-angle));
    const axis=world.transformVector(new pc.Vec3(1,0,0)).normalize();
    const q=new pc.Quat().setFromAxisAngle(axis,delta),rot=new pc.Quat().mul2(q,spine.getRotation());
    spine.setRotation(rot);
    const footAfter=feet.map(x=>local(x.getPosition()));
    lean={angle,delta,footResidual:Math.max(...footBefore.map((p,i)=>Math.hypot(p.x-footAfter[i].x,p.y-footAfter[i].y,p.z-footAfter[i].z)))};
   }
   const before=snapshot();
   const sign=before[0].shoulder.x>=before[1].shoulder.x?1:-1;
   const t=f.elapsed*2*Math.PI/1.5;
   const knifeRoot=prop(kind);
   const facing=world.transformVector(new pc.Vec3(0,0,1));
   yaw=Math.atan2(facing.x,facing.z)*180/Math.PI;
   knifeRoot.setEulerAngles(45,yaw,0);
   // Lower forward edge of the actual blade box, including inherited scale.
   const knifeOffset=knifeRoot.getWorldTransform().transformVector(new pc.Vec3(0,-.0605,.20));
   const tip={x:sign*(.17+.025*Math.sin(t)),y:.951+.065*(1+Math.cos(t))/2,z:legacy?-.38:-.355};
   const grip=toWorld(tip).sub(knifeOffset);
   const targets=[local(grip),{x:-sign*.13,y:legacy?1.19:1.155,z:legacy?-.51:-.47}];
   // Find the least additional visual stance displacement for both arms,
   // keeping a 2.5% reach margin. Bound it to .30m; if unreachable, report.
   const gaps=d=>before.map((l,i)=>Math.hypot(targets[i].x-l.shoulder.x,targets[i].y-l.shoulder.y,targets[i].z-l.shoulder.z-d)-.96*l.length);
   let shift=legacy?.30:0;while(shift<.30-1e-8&&Math.max(...gaps(shift))>0)shift=Math.min(.30,shift+.005);
   const visual=a.prepVisualRoot||a.wrapper;
   const base=visual.getPosition().clone(),delta=world.transformVector(new pc.Vec3(0,0,shift));
   visual.setPosition(base.add(delta));
   right=toWorld(targets[0]);left=toWorld(targets[1]);
   trial={phase:'working',before,initial,lean,shoulderDx,shoulderDz,targets,tip,shift,reachGaps:gaps(shift),sign,stance:local(visual.getPosition()),elapsed:f.elapsed,legacy,rig:a.wrapper.name};
  }
  const rightError=reach('R',right);""")
patch("root.setPosition(wrist);root.setEulerAngles(kind===\'prep\'?15:kind===\'wash\'?12:25,yaw||0,0);root.enabled=true;", "root.setPosition(wrist);root.setEulerAngles(trial?45:kind===\'prep\'?15:kind===\'wash\'?12:25,yaw||0,0);root.enabled=true;")
patch("return {prop:root,targetError:rightError,leftError};","""if(trial){
   const inv=new pc.Mat4().copy(pc.Application.getApplication().root.findByName('F2 purchased / '+f.targetId).getWorldTransform()).invert();
   const local=p=>{const v=inv.transformPoint(p);return {x:v.x,y:v.y,z:v.z};};
   const blade=root.findByName('prep piece'); // exact knife child mesh is the second piece
   const knife=root.children[1],bounds=knife?.render?.meshInstances?.[0]?.aabb;
   trial.wrists=['R','L'].map(side=>local(names.get('wrist.'+side).getPosition()));
   trial.errors=[rightError,leftError];
   trial.actualTip=local(root.getWorldTransform().transformPoint(new pc.Vec3(0,-.0605,.20)));
   trial.tipResidual=Math.hypot(trial.actualTip.x-trial.tip.x,trial.actualTip.y-trial.tip.y,trial.actualTip.z-trial.tip.z);
   trial.bladeCorners=[];
   if(knife)for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])trial.bladeCorners.push(local(knife.getWorldTransform().transformPoint(new pc.Vec3(x,y,z))));
   window.__PrepTrial=trial;
   window.__PrepTrialSequence=(window.__PrepTrialSequence||0)+1;
  }
  return {prop:root,targetError:rightError,leftError};""")
patch("createKitchenOverlay(pc,{wrapper:avatar},names)","createKitchenOverlay(pc,{wrapper:avatar,prepVisualRoot:model},names)")
motion.write_text(m)
# Bring food into the qualified, reachable front region. Use exact original
# overlays; no permanent props or shared runtime changes in this trial.
game=site/'src/game.js'
g=game.read_text()
old="chopped.setLocalPosition(-.17,1.0,-.12);"
new="chopped.setLocalPosition(-.17,.9925,-.27);"
assert g.count(old)==1
# Only this SKU, never affect prep.stone or another fixture.
g=g.replace(old,"if(item.itemDefinitionId==='prep.oak')chopped.setLocalPosition(-.17,.9925,-.27);else "+old)
old="prepBowl.setLocalPosition(.26,1.035,-.21);"
assert g.count(old)==1
g=g.replace(old,"if(item.itemDefinitionId==='prep.oak')prepBowl.setLocalPosition(.26,.995,-.21);else "+old)
game.write_text(g)
# Measure paused and moving phases; retain ordinary native pause/identity
# assertions and evidence. No arbitrary tolerance increase.
t=test.read_text()
anchor="     print('PREP_OAK_LIVE',json.dumps(live),flush=True)"
replace_once(anchor,anchor+"\n     trial=await page.evaluate('()=>window.__PrepTrial')\n     assert trial and len(trial['bladeCorners'])==8,trial\n     (out/'prep-oak-reach-trial.json').write_text(json.dumps(trial,indent=2))\n     print('PREP_OAK_REACH_TRIAL',json.dumps(trial),flush=True)")
anchor="     if furniture_id:\n      actual_visual=await page.evaluate("
replace_once(anchor,"     samples=[]\n     for _ in range(20):\n      await page.wait_for_timeout(100)\n      sample=await page.evaluate('()=>window.__PrepTrial')\n      if sample:samples.append(sample)\n     (out/'prep-oak-reach-samples.json').write_text(json.dumps(samples,indent=2))\n     await page.screenshot(path=str(out/'prep-oak-trial-active.png'))\n"+anchor)
test.write_text(t)
print('PREP_OAK_REACH_TRIAL_READY',flush=True)

# Replace the disposable browser test's kitchen branch with a strict multi-rig
# witness. Existing fresh(), rows(), error collection and timeout retained.
t=test.read_text()
start=t.index("   if scope in ('all','kitchen'):")
end=t.index("   if scope in ('all','care'):",start)
r4="""   if scope=='kitchen':
    cases=json.loads(P('seed-r4.json').read_text())['motions']['prepTrials']
    results=[]
    for case in cases:
     who=case['id'];yaw=case['yaw'];label=who+'-'+str(yaw)
     print('PREP_R4_START',label,flush=True)
     ctx,page=await fresh(case['root'])
     await rows(page,2)
     fixture='shop-prep-901'
     await page.wait_for_function("(id)=>{const s=window.__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='prep.oak'&&s.modelMeshes===1&&!s.fallbackEnabled}",arg=fixture,timeout=30000)
     before=await page.evaluate("(id)=>__LifeSimFurnitureVisualQA()[id]",fixture)
     if who not in ('alex','mira'):await page.evaluate("(id)=>__A5World.focusResident(id)",who)
     else:await page.evaluate("(id)=>__LifeSimFocusObjectQA(id,30)",fixture)
     # Legacy only evaluates its overlay after an active frame. Start via
     # native pause control, not a forced pose or direct controller invocation.
     await page.locator('#pause-btn').tap()
     await page.wait_for_function("(legacy)=>window.__PrepTrial&&__PrepTrial.legacy===legacy",arg=who in ('alex','mira'),timeout=20000)
     samples=[];captured=False
     for i in range(30):
      sample=await page.evaluate("(who)=>{const a=__LifeSimGardenSessionQA().actors[who]?.action;const active=who==='alex'||who==='mira'?a?.cookStage==='preparing'&&a?.phase==='using':__A5World.stats().some(r=>r.id===who&&r.special?.kind==='prep'&&r.special.applied&&!r.specialError);return {sequence:window.__PrepTrialSequence,...window.__PrepTrial,active};}",who)
      if not sample['active']:break
      if not samples or sample['sequence']!=samples[-1]['sequence']:samples.append(sample)
      if not captured and sample.get('phase')=='working' and sample['elapsed']>=2.0:
       await page.screenshot(path=str(out/('prep-r6-'+label+'.png')));captured=True
      await page.wait_for_timeout(50)
     assert captured and len(samples)>=2,label
     actual=await page.evaluate("(id)=>__LifeSimFurnitureVisualQA()[id]",fixture)
     assert actual['modelId']==before['modelId'] and actual['modelMeshes']==1 and not actual['fallbackEnabled'],actual
     assert all(x['legacy']==(who in ('alex','mira')) and x['phase'] in ('working','turning') for x in samples),samples
     working=[x for x in samples if x['phase']=='working']
     turning=[x for x in samples if x['phase']=='turning']
     assert len(working)>=2 and all(len(x['bladeCorners'])==8 for x in working),samples
     span=max(x['elapsed'] for x in working)-min(x['elapsed'] for x in working)
     max_error=max(max(x['errors']) for x in working)
     blade_min=min(p['y'] for x in working for p in x['bladeCorners'])
     max_tip=max(x['tipResidual'] for x in working)
     min_shift=min(x['shift'] for x in working);max_shift=max(x['shift'] for x in working)
     foot_residual=max((x['lean']['footResidual'] for x in working if x['lean']),default=0)
     report={'actor':who,'yaw':yaw,'samples':len(samples),'workingSamples':len(working),'turningSamples':len(turning),'workingSpan':span,'maxWristResidual':max_error,'maxTipResidual':max_tip,'bladeMin':blade_min,'shiftRange':[min_shift,max_shift],'leanFootResidual':foot_residual,'trialPass':span>=1.5 and max_error<=.025 and max_tip<=.025 and blade_min>=.94 and max_shift-min_shift<=.015 and foot_residual<=.001}
     results.append(report)
     (out/('prep-r4-'+label+'.json')).write_text(json.dumps({'report':report,'samples':samples},indent=2))
     print('PREP_R4_RESULT',json.dumps(report),flush=True)
     await ctx.close()
    (out/'prep-r4-summary.json').write_text(json.dumps(results,indent=2))
    assert len(results)==4,results
    # Deliberately report numeric qualification independently; a diagnostic
    # successfully measuring a bad rig is not a release PASS.
    completed.append('kitchen')
"""
test.write_text(t[:start]+r4+t[end:])
print('PREP_R4_MULTIRIG_READY',flush=True)
