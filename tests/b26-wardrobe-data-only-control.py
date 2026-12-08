"""Disposable data-only Q-W2 admission. Runtime consumers stay byte-identical.
The inherited native checks keep their physical thresholds; observers adapt to
actual hinged geometry, count and local hardware frames, never to actor IDs.
"""
import hashlib,json,pathlib,shutil,subprocess,sys
P=pathlib.Path;game=P('game');blob=lambda b:hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
source=game/'tests/b26-drawer-browser.py';original=source.read_text();assert blob(source.read_bytes())=='3920131f924033cf0c4e57bb92b113f02cdcc9bd'
assert blob((game/'tests/b26-body-surface-block.js').read_bytes())=='3fbd88ea383fa3f274581144cdae18ea035e1681'
frozen={str(p.relative_to(game)):blob(p.read_bytes()) for p in (game/'src').rglob('*') if p.suffix in ('.js','.mjs')}
profile=json.loads((game/'tests/b26-wardrobe-control-profile.json').read_text());sku=profile['sku'];assert sku=='wardrobe.qa.control' and profile['sha256']=='06500d1e582b3d6221b3db1a8e6bc2f31b2eed3f34ed8f91b4ce317e47d24d0b'
thumb=profile['assetFile'].replace('.glb','.png');profile['thumbnailFile']=thumb
dest=game/'assets/furniture/meshy-room-v1';shutil.copyfile(game/'assets/qa/b26-q-w2'/profile['assetFile'],dest/profile['assetFile']);shutil.copyfile('evidence/q-w1-closed.png',dest/'thumbnails'/thumb)
policy=game/'src/meshy-furniture-policy.js';text=policy.read_text();anchor='const AUTHORED_V1_SPECS=Object.freeze({';assert text.count(anchor)==1
policy.write_text(text.replace(anchor,anchor+'\n  '+json.dumps(sku)+':Object.freeze('+json.dumps(profile)+'),',1))
products=game/'src/furniture-products.js';text=products.read_text();anchor='const offered=[';assert text.count(anchor)==1
entry={'itemId':sku,'prefabId':'wardrobe','price':510,'name':'Q-W2 контрольный шкаф','typeCategoryId':'type.storage.wardrobes','modelKey':sku,'description':'Диагностический двухдверный шкаф'}
products.write_text(text.replace(anchor,anchor+'\n  '+json.dumps(entry,ensure_ascii=False)+',',1))
changed=[n for n,h in frozen.items() if blob((game/n).read_bytes())!=h];assert sorted(changed)==['src/furniture-products.js','src/meshy-furniture-policy.js'],changed
def once(text,old,new):
 assert text.count(old)==1,('observer anchor',old[:80],text.count(old));return text.replace(old,new,1)
# Transform the test-only domain/identity constants; original control source,
# figures, rig, animation, planner and renderer files are never modified.
t=original.replace('dresser.reed.q-d2-5f6d0817.glb',profile['assetFile']).replace('dresser.reed',sku)
t=t.replace("'dresser'","'wardrobe'").replace('dresserCases','wardrobeCases').replace('===305','===510').replace('==305','==510')
t=t.replace('5f6d08177ed9fb5ffc824806a9bdd65692389c77334fafcf89a859d2d4be2cd3',profile['sha256']).replace('47412','24148')
t=t.replace("['carcass','drawer-0','drawer-1','drawer-2']","['carcass','door-left','door-right']")
t=t.replace('s.modelMeshes===14','s.modelMeshes===6').replace('s.nativeParts.length===3','s.nativeParts.length===2')
t=t.replace("game/tests/b26-drawer-browser.py","game/tests/b26-wardrobe-active.py").replace("game/tests/b26-body-surface-block.js","game/tests/b26-wardrobe-body-block.js")
start=t.index('def qualify(s,identity=None):');end=t.index('\nasync def run(',start)
qualify='''def qualify(s,identity=None):
 m=s['model'];assert m['phase']=='ready' and m['sku']=='wardrobe.qa.control' and m['modelMeshes']==6 and not m['fallbackEnabled'] and not m['missingParts'],s
 if identity is not None:assert m['modelId']==identity,s
 assert len(m['nativeParts'])==2 and len(s['parts'])==3,s
 assert s['parts'][0]['name']=='carcass' and s['parts'][0]['meshes']==2 and math.dist(s['parts'][0]['position'],[0,0,0])<=1e-5,s
 for i,p in enumerate(s['parts'][1:]):
  sign=1 if i==0 else -1
  assert p['name']==['door-left','door-right'][i] and p['meshes']==2,s
  assert math.dist(p['position'],[-sign*.785,0,-.40])<=.001 and math.dist(p['rotation'],[0,sign*35*s['weight'],0])<=.001,s
 contact=s['contactLocal'];assert contact and contact['modelId']==m['modelId'] and abs(contact['amount']-s['weight'])<=.001,s
 assert len(contact['handles'])==2,s
 for i,h in enumerate(contact['handles']):
  sign=1 if i==0 else -1;angle=sign*35*s['weight']*math.pi/180;c=math.cos(angle);q=math.sin(angle);x=sign*.625
  assert h['part']==['door-left','door-right'][i] and h['status']=='grasp-preview',s
  assert math.dist(h['point'],[-sign*.785+c*x-q*.099,1.22,-.40-q*x-c*.099])<=.001,s
  assert math.dist(h['axis'],[c,0,-q])<=.001 and math.dist(h['outward'],[-q,0,-c])<=.001,s
 phase=s['storagePhase'];assert phase and 0<=phase['amount']<=1 and 0<=phase['reachWeight']<=1,s
 if phase['phase']=='reach':assert phase['amount']==0,s
 if phase['phase'] in ('opening','inspect','closing'):assert phase['reachWeight']==1,s
 if phase['phase']=='release':assert phase['amount']==0,s
 assert s['version']==1 and s['item']['itemDefinitionId']=='wardrobe.qa.control' and s['item']['purchasePriceCredits']==510,s
'''
t=t[:start]+qualify+t[end:]

# Test camera correction through the ordinary wheel handler, preserving the
# original 41-degree lens. The taller fixture needs the normal 8.9m view;
# only camera distance changes. No actor, model or action is edited.
t=once(t,"helper=runpy.run_path('game/tests/prep-worktop-browser.py');focus=helper['focus_ready']","""helper=runpy.run_path('game/tests/prep-worktop-browser.py');original_focus=helper['focus_ready']
 async def focus(page,fixture,yaw,*,native_tap=False):
  first=await original_focus(page,fixture,yaw,native_tap=native_tap)
  assert first['ok'],first
  canvas=await page.locator('#game-canvas').bounding_box();assert canvas,first
  # Mobile WebKit cannot inject a native mouse wheel. This synthetic event
  # changes the test camera only; gameplay commands still use trusted touch.
  await page.locator('#game-canvas').dispatch_event('wheel',{'deltaY':200,'deltaX':0,'bubbles':True,'cancelable':True})
  observation=await page.evaluate('''async()=>{const pc=await import('playcanvas'),app=pc.Application.getApplication();await new Promise(r=>{let n=0;const done=()=>{if(++n===3){app.off('frameend',done);r();}};app.on('frameend',done)});const c=app.root.findByName('Camera');return {position:[c.getPosition().x,c.getPosition().y,c.getPosition().z],fov:c.camera.fov};}''')
  assert observation['fov']==first['after']['fov']==41,observation
  first['ordinaryWheelCamera']=observation
  return first""")
for expression in ["assert await page.evaluate('(a)=>__LifeSimFocusObjectQA(a.id,a.yaw)',{'id':target,'yaw':125-case['yaw']})"]:
 assert t.count(expression)==2,t.count(expression)
 t=t.replace(expression,"camera=await focus(page,target,125-case['yaw']);assert camera['ok'],camera")

# Real oriented-box skin witness. Each leaf has a separate three-cuboid metal
# primitive. Reconstruct in its own loaded mesh frame; never use the inflated
# fixture AABB of a rotated bar as a substitute for its real metal volume.
start=t.index("  const upper=glb?.findByName('drawer-2');");end=t.index("  const bar=bars[0],digits=",start)
hardware='''  const metal=glb.findComponents('render').filter(r=>r.enabled&&effective(r.entity)).flatMap(r=>r.meshInstances||[]).filter(mi=>mi.visible!==false).map(mi=>({mi,g:geometry(mi.mesh)})).filter(({g})=>g.ids.length===108);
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
    b.kind=Math.abs(b.size[0]-.18)<1e-5&&Math.abs(b.size[1]-.02)<1e-5&&Math.abs(b.size[2]-.02)<1e-5?'bar':Math.abs(b.size[0]-.022)<1e-5&&Math.abs(b.size[1]-.024)<1e-5&&Math.abs(b.size[2]-.074)<1e-5?'support':'unknown';
    require(b.kind!=='unknown','unexpected physical hardware dimensions');boxes.push(b);
   }
  }
  require(boxes.length===6&&boxes.filter(b=>b.kind==='bar').length===2,'incomplete two-door hardware');
  const bars=boxes.filter(b=>b.kind==='bar'&&distance(b.centre,frame.point)<1e-5);require(bars.length===1,'actual moving bar does not match chosen handle');
'''
t=t[:start]+hardware+t[end:]
t=once(t,'const s=stats[name],d=gap(q,bar);','const s=stats[name],d=gap(bar.toBox(q),bar);')
t=once(t,'const depth=Math.min(...q.flatMap((v,k)=>[v-b.min[k],b.max[k]-v]));','const inBox=b.toBox(q),depth=Math.min(...inBox.flatMap((v,k)=>[v-b.min[k],b.max[k]-v]));')
t=once(t,"    const tri=source.faces[i].map(id=>actual.get(id));\n    for(let j=0;j<boxes.length;j++){\n     const b=boxes[j];","    const fixtureTriangle=source.faces[i].map(id=>actual.get(id));\n    for(let j=0;j<boxes.length;j++){\n     const b=boxes[j],tri=fixtureTriangle.map(b.toBox);")
# Paused cold transforms now include both actual door angles; translation
# equality alone does not qualify restoration of a hinged representation.
t=once(t,"for p,q in zip(held['parts'],cold['parts']):assert math.dist(p['position'],q['position'])<=.00001,(p,q)","for p,q in zip(held['parts'],cold['parts']):assert math.dist(p['position'],q['position'])<=.00001 and math.dist(p['rotation'],q['rotation'])<=.001,(p,q)")
assert "g.ids.length===108" in t and "fixtureTriangle.map(b.toBox)" in t and "'wardrobe.qa.control'" in t
(game/'tests/b26-wardrobe-active.py').write_text(t)
body=(game/'tests/b26-body-surface-block.js').read_text();assert body.count('solids.length!==556')==1
(game/'tests/b26-wardrobe-body-block.js').write_text(body.replace('solids.length!==556','solids.length!==284'))
subprocess.run([sys.executable,'game/tests/b26-wardrobe-active.py','--prepare'],check=True)
after={n:blob((game/n).read_bytes()) for n in frozen};assert sorted(n for n in frozen if frozen[n]!=after[n])==['src/furniture-products.js','src/meshy-furniture-policy.js']
receipt={'status':'TWO_TABLE_DATA_ONLY_PREPARATION_PASS','baseline':'common-oriented-envelope-candidate','asset':profile,'changedSourceModules':['src/furniture-products.js','src/meshy-furniture-policy.js'],'unchangedSourceModules':len(frozen)-2,'before':frozen,'after':after,'scope':'preparation only; actual new native journeys must pass separately; existing drawer observer thresholds retained with exact hinge/OBB geometry interpretation'}
P('evidence/wardrobe-data-only-receipt.json').write_text(json.dumps(receipt,indent=2));print('B26_WARDROBE_DATA_ONLY_PREPARED',len(frozen)-2,flush=True)
