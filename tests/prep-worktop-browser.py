"""Bounded prep-oak/stone witness; invoked by the disposable a5-world driver.
All action changes use existing touch UI. The observer only reads rendered state.
The inherited oak contact predicates are retained verbatim in the common journey.
"""
import asyncio, json, math, os, time
from pathlib import Path as P

PROFILES={
 'prep.oak':{'meshes':1,'vertices':1289,'top':.945,'bytes':303324,'sha256':'81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac'},
 'prep.stone':{'meshes':5,'vertices':608,'triangles':408,'top':.9444169998168945,'bytes':21392,'sha256':'6d5ea218a12e407cdc1ca0d272eb110db89d25a6313e10a86c330fa47b903e33'},
}
PROBE="async ({who,fixture})=>{\n      const pc=await import('playcanvas'),app=pc.Application.getApplication();\n      const root=__A5World.snapshot(),legacy=who==='alex'||who==='mira';\n      const a=legacy?__LifeSimGardenSessionQA().actors[who]:root.population.residentsById[who].actor;\n      const item=app.root.findByName('F2 purchased / '+fixture),model=__LifeSimFurnitureVisualQA()[fixture];\n      const board=window.__LifeSimPrepBoardQA?.(fixture)||null;\n      const bowl=window.__LifeSimPrepBowlQA?.(fixture)||null;\n      const ingredients=window.__LifeSimPrepIngredientsQA?.(fixture)||null;\n      const props=['F4G chopped ingredients','F4G prep bowl','F4G cutting board','LifeSim prep bowl A1','LifeSim prep ingredients'].map(name=>!!item?.findByName(name)?.enabled);\n      const knives=[];function scan(n){if(n.name==='CAS kitchen prep'&&n.enabled)knives.push(n.name);for(const child of n.children||[])scan(child);}scan(app.root);\n      return {minutes:root.minutes,paused:root.paused,action:a.action,position:a.position,model,props,board,bowl,ingredients,knives:knives.length,trial:window.__PrepTrial||null,live:window.__PrepLiveContact?.()||null,sequence:window.__PrepTrialSequence||0,kitchen:root.kitchen};\n    }"
PROP_PINS=[{'key': 'board', 'url': '/assets/props/cutting-board-a2-528c764a.glb', 'bytes': 261868, 'sha256': '528c764a6e68ce6cb8cb6228f5ce2d96ffd6e9df7e69532a512fb7d4250a80eb'}, {'key': 'bowl', 'url': '/assets/props/prep-bowl-a1-0062fdf0.glb', 'bytes': 138536, 'sha256': '0062fdf0b5a4796bb3e7868e3e0217f1fbeded5b90cb9a0870024fff2066b485'}, {'key': 'vegetables', 'url': '/assets/props/prep-vegetables-00d650fe.glb', 'bytes': 87028, 'sha256': '00d650fe49f50fd26ceb773dc376a0975480d1ad79a9744109534380c1f4f45d'}, {'key': 'flour', 'url': '/assets/props/prep-grain-flour-ad45a511.glb', 'bytes': 110896, 'sha256': 'ad45a511dfd3408ed086f8d24c37721ef51359dd405eaaf247479b8fbac5a0b7'}, {'key': 'rice', 'url': '/assets/props/prep-grain-rice-93bd1826.glb', 'bytes': 122840, 'sha256': '93bd18261a99d24fa9983fa3a317ac3dcfa3137e673f99dde78031ba83dd6b07'}, {'key': 'spaghetti', 'url': '/assets/props/prep-grain-spaghetti-045bfb28.glb', 'bytes': 147604, 'sha256': '045bfb28740d42f3c3352416835da0dc5ce2ffe266c83a5b12844de34327c990'}, {'key': 'milk', 'url': '/assets/props/prep-milk-354f087d.glb', 'bytes': 21052, 'sha256': '354f087d7b1480d88c1e14e3c983d31914894e32a96d13871b219bba531fb6a0'}, {'key': 'cream', 'url': '/assets/props/prep-cream-be1d6ae4.glb', 'bytes': 42564, 'sha256': 'be1d6ae4f3eacef196297fc1845d0b722877940283b19e599f91dcf07a77f05e'}, {'key': 'herbs', 'url': '/assets/props/prep-herbs-096892e9.glb', 'bytes': 137604, 'sha256': '096892e9b39120f809af793969bb27c3ff99efabcb36f1761a33786b4bc1989f'}]

async def ready(page,fixture,sku):
 await page.wait_for_function("(a)=>{const s=window.__LifeSimFurnitureVisualQA?.()[a.id];return s?.phase==='ready'&&s.sku===a.sku&&s.modelMeshes===a.meshes&&!s.fallbackEnabled}",arg={'id':fixture,'sku':sku,'meshes':PROFILES[sku]['meshes']},timeout=30000)
 for method in ['__LifeSimPrepBoardQA','__LifeSimPrepBowlQA','__LifeSimPrepIngredientsQA']:
  await page.wait_for_function('(a)=>window[a.method]?.(a.id)?.ready===true',arg={'method':method,'id':fixture},timeout=30000)

async def install_observer(page,args):
 await page.evaluate("async a=>{const m=await import('/qa/prep-worktop-observer.mjs');await m.install(a);return true}",args)

# Keep the ordinary probe intact; the frame callback receives the observer's already-loaded pc/app.
FRAME_SYNC_PROBE=PROBE.replace('async ({who,fixture})=>{','({who,fixture},pc,app)=>{',1).replace("      const pc=await import('playcanvas'),app=pc.Application.getApplication();\n",'',1)
FRAME_PROBE="o=>__PrepWorktopObserver.readFrame((pc,app)=>("+FRAME_SYNC_PROBE+")(o.args,pc,app),o)"

def retain_contact(record,out,label,admission):
 # Persist the original failing frame before any numerical assertion; never recapture it later.
 (out/(label+'-current-contact.json')).write_text(json.dumps({'admission':admission,**record},indent=2))

async def read_frame(page,args,out,label,after_sequence,*,direct=False,first_pose=False,admission=None,force_pose=False):
 record=await page.evaluate(FRAME_PROBE,{'args':args,'label':label+('-recovery' if force_pose else '-working'),'afterSequence':after_sequence,'direct':direct,'firstPose':first_pose,'forcePose':force_pose})
 r=record['receipt']
 if not r['sameFrame'] or not r['completedFrameEnd']:retain_contact(record,out,label,admission)
 assert r['completedFrameEnd'] and r['sameFrame'],('inconsistent completed-frame read',record)
 return record

def contact_frame_qualify(record,fixture):
 r=record['receipt'];s=record['state']
 assert r['freshWorking'] and r['trialPhase']=='working' and s['trial']['phase']=='working',record
 assert r['sequenceBefore']==s['sequence']==r['sequenceAtRead']==r['sequenceAfter'],record
 assert r['actionTarget']==fixture and r['liveTarget']==fixture,record
 assert not record['poseError'] and record['pose'] and not record['pose']['ownerUnavailable'],record

def first_frame_pose(record):
 p=record['pose'];samples=p['skin']['samples']
 assert samples and all(len(s['world'])==3 and all(math.isfinite(v) for v in s['world']) for s in samples),p
 pending=[s['meshIndex'] for s in p['skin'].get('sources',[]) if s['morph'].get('rendererUpdatePending')]
 assert not pending,('first working frame still has pending morph update',record)
 p['morphUpdateReadiness']={'frameEnds':1,'initialPendingMeshes':pending,'finalPendingMeshes':pending,'ownerUnavailable':False,
  'scope':'same completed frame as current trial/live; CPU reconstruction is not GPU readback or a visibility proof'}
 return {**p,'label':'first-working'}

async def paused_frame(page,args,out,label,kind,*,direct=False,admission=None,pose_label=None):
 context={'kind':kind,'context':admission}
 record=await read_frame(page,args,out,label,-1,direct=direct,first_pose=True,force_pose=True,admission=context)
 retain_contact(record,out,label,context) # Preserve the first actual held/still frame before any pose/contact qualifier.
 contact_frame_qualify(record,args['fixture'])
 return record,{**first_frame_pose(record),'label':pose_label or label}

async def geometry(page,sku):
 g=await page.evaluate('()=>__PrepWorktopObserver.geometry()');p=PROFILES[sku]
 assert g['sku']==sku and g['meshCount']==p['meshes'] and g['vertices']==p['vertices'] and ('triangles' not in p or g['triangles']==p['triangles']),g
 assert abs(g['top']-p['top'])<1e-5 and abs(g['bounds']['lo'][1])<1e-5,g
 assert g['asset']['bytes']==p['bytes'] and g['asset']['sha256']==p['sha256'],g
 return g

async def pin_props(page):
 pins=await page.evaluate("""async pins=>Promise.all(pins.map(async p=>{
  const r=await fetch(p.url);if(!r.ok)throw Error('prop HTTP '+r.status);const b=await r.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
  return {key:p.key,url:r.url,bytes:b.byteLength,sha256:hash};}))""",PROP_PINS)
 for expected,actual in zip(PROP_PINS,pins):
  assert all(expected[k]==actual[k] for k in ('key','bytes','sha256')),(expected,actual)
 return pins

def live_qualify(s,fixture,expected,*,direct=False):
 """The accepted prep numbers, applied again after reload and direct admission."""
 live=s['live'];board=s['board'];bowl=s['bowl'];ing=s['ingredients']
 assert s['knives']==1 and live and live['knifeModel']=='A1' and live['knifeVertices']==123 and live['targetId']==fixture,s
 assert live['wristError']<=.025 and live['tipError']<=.025 and live['gripDistance']<=.002 and live['bladeMin']>=.94,live
 assert board['ready'] and board['visible'] and board['vertices']==2313 and abs(board['top']-.96235048)<1e-5,board
 assert live['board']['visible'] and live['board']['vertices']==2313 and abs(live['board']['top']-.96235048)<1e-5 and live['bladeMin']>=live['board']['top']-.001,live
 grip=live['grip'];assert grip['wristSeparation']>.025 and grip['palmAlignment']>.98 and min(grip['fingerCurls'])>.45,grip
 assert ing and ing['ready'] and not ing['failed'] and not ing['fallbackVisible'] and set(ing['plan'])==expected and {p['key'] for p in ing['props']}==expected,ing
 trial=s['trial'];assert trial and trial['phase']=='working',trial
 def xyz(p):return [p['x'],p['y'],p['z']] if isinstance(p,dict) else p
 def gap(p,b):return math.sqrt(sum(max(l-v,0,v-h)**2 for v,l,h in zip(xyz(p),b['lo'],b['hi'])))
 if direct:
  assert not bowl['visible'] and not bowl['fallbackVisible'],bowl
 else:
  assert bowl['ready'] and bowl['visible'] and not bowl['fallbackVisible'] and bowl['vertices']>100,bowl
  assert abs(bowl['lo'][1]-.944700394)<.001 and abs(bowl['hi'][1]-1.045169361)<.001 and bowl['lo'][0]-.04>=.08,bowl
  assert all(gap(p,bowl)>=.025 for p in trial['wrists']) and all(gap(p,bowl)>=.005 for p in trial['bladeCorners']),(bowl,trial)
 for prop in ing['props']:
  assert prop['vertices']>0 and all(math.isfinite(x) for x in prop['lo']+prop['hi']),prop
  assert all(gap(p,prop)>=.003 for p in trial['bladeCorners']) and all(gap(p,prop)>=.015 for p in trial['wrists']),(prop,trial)
 assert max(trial['errors'])<=.025 and trial['tipResidual']<=.025 and min(v['y'] for v in trial['bladeCorners'])>=.94,trial
 assert min(v['y']-trial['boardTop'] for v in trial['bladeCorners'])>=-.001,trial
 if trial['lean']:assert trial['lean']['footResidual']<=.001,trial
 return live

async def pose(page,label,*,required=True):
 deadline=time.monotonic()+2;attempts=0;initial_pending=None;pending=[]
 while True:
  remaining=deadline-time.monotonic();assert remaining>0,('morph update still pending after frameend',label,pending)
  p=await asyncio.wait_for(page.evaluate('(label)=>__PrepWorktopObserver.pose(label)',label),timeout=remaining);attempts+=1
  pending=[s['meshIndex'] for s in p['skin'].get('sources',[]) if s['morph'].get('rendererUpdatePending')]
  if initial_pending is None:initial_pending=pending
  if not pending:break
 if required:
  samples=p['skin']['samples'];assert samples,p
  assert all(len(s['world'])==3 and all(math.isfinite(v) for v in s['world']) for s in samples),p
 p['morphUpdateReadiness']={'frameEnds':attempts,'initialPendingMeshes':initial_pending,'finalPendingMeshes':pending,
  'ownerUnavailable':p.get('ownerUnavailable',False),'scope':'actual frameend and morph dirty-state observation; CPU reconstruction remains neither GPU readback nor a visibility proof'}
 return p

async def focus_ready(page,fixture,yaw,*,native_tap=False):
 # PlayCanvas 2.24.1 invalidates the cached camera view matrix at prerender.
 # The existing FocusObject QA moves the entity synchronously; never force a render or dirty bit.
 return await page.evaluate("""async ({fixture,yaw,nativeTap})=>{
  const pc=await import('playcanvas'),app=pc.Application.getApplication(),camera=app.root.findByName('Camera'),canvas=app.graphicsDevice.canvas;
  const item=__A5World.snapshot().world.furniture.instances.find(i=>i.instanceId===fixture&&i.location==='home');
  const xyz=p=>[p.x,p.y,p.z],node=e=>e?{tag:e.tagName,id:e.id||null,isCanvas:e===canvas}:null;
  const inspect=()=>{
   const rect=canvas.getBoundingClientRect(),p=item?camera.camera.worldToScreen(new pc.Vec3(item.x,.65,item.z)):null;
   const projected=p?{x:rect.left+p.x,y:rect.top+p.y,z:p.z}:null,hit=nativeTap?__LifeSimObjectTapQA(fixture):null;
   const q=camera.getRotation();return {position:xyz(camera.getPosition()),rotation:[q.x,q.y,q.z,q.w],fov:camera.camera.fov,
    canvas:{left:rect.left,top:rect.top,width:rect.width,height:rect.height},targetProjected:projected,
    centerElement:projected?node(document.elementFromPoint(projected.x,projected.y)):null,nativeHit:hit,
    hitElement:hit?node(document.elementFromPoint(hit.x,hit.y)):null};
  };
  const started=performance.now(),before=inspect(),focused=__LifeSimFocusObjectQA(fixture,yaw),immediate=inspect();
  const receipt={fixture,yaw,nativeTap,focused,before,immediate,frames:0,firstFrame:null,after:immediate,ok:false};
  if(!focused)return {...receipt,reason:'fixture focus rejected',elapsedMilliseconds:performance.now()-started};
  return await new Promise(resolve=>{
   const finish=reason=>{clearTimeout(timer);app.off('frameend',onFrame);resolve({...receipt,reason,elapsedMilliseconds:performance.now()-started});};
   const onFrame=()=>{try{
    receipt.frames++;receipt.after=inspect();if(!receipt.firstFrame)receipt.firstFrame=receipt.after;
    receipt.cameraStable=['position','rotation'].every(k=>receipt.after[k].every((v,i)=>v===immediate[k][i]))&&receipt.after.fov===immediate.fov;
    if(receipt.cameraStable&&(!nativeTap||receipt.after.nativeHit)){receipt.ok=true;finish('actual frameend and target readiness');}
   }catch(error){finish(String(error));}};
   const timer=setTimeout(()=>finish('camera/native target readiness timeout'),2000);app.on('frameend',onFrame);
  });
 }""",{'fixture':fixture,'yaw':yaw,'nativeTap':native_tap})

def frozen_skin(a,b):
 left={s['id']:s['world'] for s in a['skin']['samples']};right={s['id']:s['world'] for s in b['skin']['samples']}
 assert left and left.keys()==right.keys(),(a,b)
 drift=max(math.dist(left[k],right[k]) for k in left)
 assert drift<=.002,('paused actual sampled skin drift',drift)
 return {'samples':len(left),'maxDrift':drift,'scope':'deterministic hand/arm/torso samples, not full skin collision'}

async def set_pause(page,read,value):
 if (await read())['paused']!=value:await page.locator('#pause-btn').tap()
 assert (await read())['paused']==value

async def cancel(page,who,read):
 await page.locator('#pick-'+who).tap();await page.locator('#plan-peek').tap()
 await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap()
 await page.locator('#queue-close').tap()
 for _ in range(60):
  if not (await read())['action']:break
  await page.wait_for_timeout(35)
 else:raise AssertionError(('native cancel did not clear action',who,await read()))
 await set_pause(page,read,False);await page.wait_for_timeout(350)
 done=await read();assert not done['action'] and not any(done['props']) and not done['knives'],done
 return done

async def reload_held(page,rows,args,read,expected,before,*,out,label,yaw,direct=False):
 await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await rows(page,2)
 await ready(page,args['fixture'],args['sku']);await install_observer(page,args)
 await page.wait_for_function("a=>{const b=window.__LifeSimPrepBoardQA?.(a.id),i=window.__LifeSimPrepIngredientsQA?.(a.id);return b?.visible&&i?.ready&&!i.fallbackVisible&&i.props.map(p=>p.key).sort().join(',')===a.keys}",arg={'id':args['fixture'],'keys':','.join(sorted(expected))},timeout=30000)
 camera=await focus_ready(page,args['fixture'],yaw)
 await page.wait_for_timeout(250)
 admission={'kind':'paused reload','before':before,'cameraReadiness':camera,'direct':direct}
 frame=await read_frame(page,args,out,label,-1,direct=direct,first_pose=True,force_pose=True,admission=admission)
 retain_contact(frame,out,label,admission) # Retain this actual frame, including a nonworking/turning pose, before any recovery qualifier.
 recovered=frame['state'];a=recovered['action'] or {}
 assert camera['ok'],('reload camera readiness',camera)
 assert recovered['paused'] and recovered['position']==before['position'],(before,recovered)
 assert (a.get('id')=='prep' and a.get('phase')=='using' and a.get('targetInstanceId')==args['fixture']) if direct else (a.get('cookStage')=='preparing' and a.get('prepInstanceId')==args['fixture']),a
 live_qualify(recovered,args['fixture'],expected,direct=direct)
 contact_frame_qualify(frame,args['fixture'])
 recovered_pose={**first_frame_pose(frame),'label':'reloaded-direct' if direct else 'reloaded-cook'}
 return {'state':recovered,'geometry':await geometry(page,args['sku']),'cameraReadiness':camera,'frameReceipt':frame['receipt'],'capturePath':label+'-current-contact.json','pose':recovered_pose}

async def direct_prep(page,rows,case,fixture,out,label,*,reload=False,old_fixture=None):
 who=case['id'];args={'who':who,'fixture':fixture,'sku':case['sku']};read=lambda:page.evaluate(PROBE,args)
 await install_observer(page,args);await ready(page,fixture,case['sku'])
 identity=(await read())['model']['modelId'];actual_geometry=await geometry(page,case['sku'])
 await page.locator('#pick-'+who).tap()
 target=await focus_ready(page,fixture,210-case['yaw'],native_tap=True)
 (out/(label+'-target.json')).write_text(json.dumps(target,indent=2));assert target['ok'],('no ready native target tap',target)
 tap=target['after']['nativeHit']
 await page.touchscreen.tap(tap['x'],tap['y']);await page.locator('#action-sheet').wait_for(state='visible')
 admission=await read();admission_sequence=admission['sequence']
 target['admissionEpoch']={'sequence':admission_sequence,'priorAction':admission['action'],
  'priorTrialPhase':(admission['trial'] or {}).get('phase'),'priorTrialElapsed':(admission['trial'] or {}).get('elapsed')}
 (out/(label+'-target.json')).write_text(json.dumps(target,indent=2))
 await page.locator('#action-button').tap()
 await set_pause(page,read,False)
 contacts=[];last=admission_sequence;trace=[];live_contacts=[]
 while True:
  frame=await read_frame(page,args,out,label,last,direct=True,admission=target);s=frame['state'];a=s['action'] or {}
  assert s['model']['modelId']==identity and s['model']['modelMeshes']==PROFILES[case['sku']]['meshes'] and not s['model']['fallbackEnabled'],s
  trace.append({'action':a,'position':s['position'],'knives':s['knives'],'minutes':s['minutes'],
   'sequence':s['sequence'],'freshTrial':s['sequence']>admission_sequence,'trialElapsed':(s['trial'] or {}).get('elapsed')})
  if a.get('id')=='prep' and a.get('phase')=='using':
   assert a.get('targetInstanceId')==fixture,a
   # reportPrep retains its last record across clear/cancel; accept this admission's new records only.
   t=s['trial'] if s['sequence']>admission_sequence else None
   if t and t.get('phase')=='working' and s['sequence']!=last:
    live_contacts.append(frame);retain_contact(frame,out,label,target);contact_frame_qualify(frame,fixture)
    last=s['sequence'];live_qualify(s,fixture,{'vegetables'},direct=True);contacts.append(t)
    if len(contacts)>=2 and contacts[-1]['elapsed']-contacts[0]['elapsed']>=1.5:break
   elif t and t.get('phase') in ('turning','settling'):assert not contacts and s['knives']==0,s
  # read_frame waits for the next real frame; no additional polling sleep.
 assert contacts[0]['elapsed']<=3.0,contacts
 await set_pause(page,read,True);await page.wait_for_timeout(200)
 held_frame,pheld=await paused_frame(page,args,out,label+'-held','paused-held',direct=True,admission={'targetReadiness':target,'lastActiveSequence':last})
 held=held_frame['state'];live_qualify(held,fixture,{'vegetables'},direct=True)
 await page.wait_for_timeout(250)
 still_frame,pstill=await paused_frame(page,args,out,label+'-still','paused-still',direct=True,admission={'targetReadiness':target,'lastActiveSequence':last})
 still=still_frame['state'];live_qualify(still,fixture,{'vegetables'},direct=True)
 assert still['minutes']==held['minutes'] and still['position']==held['position'],(held,still)
 assert max(math.dist(a,b) for a,b in zip(held['live']['wrists'],still['live']['wrists']))<=.002 and math.dist(held['live']['tip'],still['live']['tip'])<=.002,(held,still)
 skin=frozen_skin(pheld,pstill)
 if old_fixture:
  old=await page.evaluate(PROBE,{'who':who,'fixture':old_fixture})
  assert old_fixture!=fixture and not any(old['props']),old
 await page.screenshot(path=str(out/(label+'-normal.png')))
 diagnostic_views=[];normal_restore=None
 if old_fixture is None:
  for angle in [30,110]:
   assert await page.evaluate('(yaw)=>__LifeSimFocusKnifeQA(yaw)',angle)
   await page.wait_for_timeout(180)
   name=label+'-grip-'+str(angle)+'.png';await page.screenshot(path=str(out/name));diagnostic_views.append({'yaw':angle,'png':name})
  normal_restore=await focus_ready(page,fixture,210-case['yaw']);assert normal_restore['ok'],('post-closeup camera readiness',normal_restore)
 recovery=await reload_held(page,rows,args,read,{'vegetables'},held,out=out,label='reloaded-'+label,yaw=210-case['yaw'],direct=True) if reload else None
 done=await cancel(page,who,read)
 assert done['model']['modelId']==(recovery['state']['model']['modelId'] if recovery else identity) and not done['model']['fallbackEnabled'],done
 result={'fixture':fixture,'geometry':actual_geometry,'modelIdBefore':identity,'admission':'native canvas touch + action button','targetReadiness':target,'trace':trace,'contacts':contacts,'liveContacts':live_contacts,'held':held,'still':still,'heldPose':pheld,'stillPose':pstill,'heldFrameReceipt':held_frame['receipt'],'stillFrameReceipt':still_frame['receipt'],'pausedCapturePaths':[label+'-'+part+'-current-contact.json' for part in ('held','still')],'skinFreeze':skin,'diagnosticViews':diagnostic_views,'normalCameraRestore':normal_restore,'reload':recovery,'done':done,'exitPose':await pose(page,label+'-exit',required=False),'oldTargetClean':old_fixture}
 (out/(label+'.json')).write_text(json.dumps(result,indent=2));return result

async def floor_purchase(page):
 before=await page.evaluate('()=>__A5World.snapshot()');ids={i['instanceId'] for i in before['world']['furniture']['instances']}
 await page.locator('#home-open').tap();await page.locator('#home-furnish').tap()
 action=lambda s:page.locator('[data-parcel-action="'+s+'"]')
 await action('group:shop').tap();product=page.locator('[data-item-id="prep.stone"]');await product.scroll_into_view_if_needed();await product.tap();await action('try').tap()
 if not await action('apply').is_enabled():await action('auto').tap()
 assert await action('apply').is_enabled(),await page.locator('#parcel-editor').inner_text()
 await action('apply').tap()
 after=await page.evaluate('()=>__A5World.snapshot()');added=[i for i in after['world']['furniture']['instances'] if i['instanceId'] not in ids]
 assert len(added)==1,added
 item=added[0];assert item['itemDefinitionId']=='prep.stone' and item['purchasePriceCredits']==280 and item['location']=='home' and not item.get('support'),item
 assert before['shop']['credits']-after['shop']['credits']==280,(before['shop'],after['shop'])
 await action('exit').tap()
 return {'item':item,'creditsBefore':before['shop']['credits'],'creditsAfter':after['shop']['credits']}

async def floor_lifecycle(page,rows,case,purchase,out):
 item=purchase['item'];id=item['instanceId'];action=lambda s:page.locator('[data-parcel-action="'+s+'"]')
 state=lambda:page.evaluate("async id=>{const {SAVE_KEY}=await import('/src/simulation.js');const r=JSON.parse(localStorage.getItem(SAVE_KEY));return {item:r.world.furniture.instances.find(x=>x.instanceId===id),credits:r.shop.credits,version:r.version,model:__LifeSimFurnitureVisualQA()[id]}}",id)
 await ready(page,id,'prep.stone');initial=await state();identity=initial['model']['modelId']
 await install_observer(page,{'who':case['id'],'fixture':id,'sku':'prep.stone'})
 async def placed_geometry(snapshot):
  g=await geometry(page,'prep.stone');item=snapshot['item'];f=g['fixtureFrame']
  assert abs(f['world'][0]-item['x'])<1e-5 and abs(f['world'][2]-item['z'])<1e-5,(snapshot,g)
  target=[0,math.sin(-item['yaw']*math.pi/360),0,math.cos(item['yaw']*math.pi/360)]
  assert min(math.dist(f['worldRotation'],target),math.dist(f['worldRotation'],[-v for v in target]))<1e-5,(snapshot,g)
  return g
 initial['actualGeometry']=await placed_geometry(initial)
 await page.locator('#home-open').tap();await page.locator('#home-furnish').tap()
 await action('group:owned').tap();await action('select:'+id).tap();await action('move').tap();await action('auto').tap();assert await action('apply').is_enabled();await action('apply').tap()
 moved=await state();moved['actualGeometry']=await placed_geometry(moved);assert (moved['item']['x'],moved['item']['z'])!=(item['x'],item['z']),moved
 await action('group:owned').tap();await action('select:'+id).tap();await action('rotate').tap()
 if not await action('apply').is_enabled():await action('auto').tap()
 assert await action('apply').is_enabled();await action('apply').tap()
 rotated=await state();rotated['actualGeometry']=await placed_geometry(rotated);assert rotated['item']['yaw']==(moved['item']['yaw']+90)%360,rotated
 await action('group:owned').tap();await action('select:'+id).tap();await action('store').tap()
 stored=await state();assert stored['item']['location']=='storage' and stored['model']['modelMeshes']==0,stored
 await action('group:storage').tap()
 card=page.locator('.furnish-storage-card').filter(has_text=id);assert await card.count()==1
 await card.get_by_role('button',name='↩ Разместить',exact=True).tap()
 assert await action('apply').is_enabled(),await page.locator('#parcel-editor').inner_text()
 await action('apply').tap();await ready(page,id,'prep.stone');restored=await state();restored['actualGeometry']=await placed_geometry(restored)
 assert restored['item']['location']=='home' and restored['model']['modelId']==identity,restored
 for s in [initial,moved,rotated,stored,restored]:
  assert s['item']['itemDefinitionId']=='prep.stone' and s['item']['purchasePriceCredits']==280 and s['credits']==purchase['creditsAfter'] and s['version']==1,s
 for s in [moved,rotated,restored]:assert s['model']['modelMeshes']==5 and s['model']['modelId']==identity and not s['model']['fallbackEnabled'],s
 await action('exit').tap();await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await rows(page,2);await ready(page,id,'prep.stone')
 reloaded=await state();assert reloaded['item']==restored['item'] and reloaded['credits']==restored['credits'] and reloaded['version']==1,(restored,reloaded)
 await install_observer(page,{'who':case['id'],'fixture':id,'sku':'prep.stone'})
 result={'purchase':purchase,'initial':initial,'moved':moved,'rotated':rotated,'stored':stored,'inventoryRestore':restored,'reloaded':reloaded,'geometry':await geometry(page,'prep.stone'),'restorePath':'native storage card → Разместить → apply; no journal undo'}
 (out/'floor-ownership.json').write_text(json.dumps(result,indent=2));return result

def normal_window(receipt):
 """Mark the visible approach segment; projection is not a pixel/occlusion test."""
 required={'head','R-shoulder','L-shoulder','R-hand','L-hand','R-foot','L-foot','fixture'}
 def visible(s,working=False):
  markers={m['name']:m for m in s['markers']};need=required|({'knife-root'} if working else set())
  return need<=markers.keys() and all(markers[k]['inViewport'] for k in need)
 samples=receipt['samples'];candidates=[i for i,s in enumerate(samples) if s['stage']=='toPrep' and s['phase']=='walking' and visible(s)]
 assert candidates,('no observed visible ordinary prep approach',receipt)
 start=candidates[0];segment=samples[start:]
 assert any(s['stage']=='preparing' and s['phase']=='using' and s['visiblePrepTools']==1 for s in segment),receipt
 relevant=[s for s in segment if s['stage'] in ('toPrep','preparing','toStove','cooking')]
 checks=[visible(s,s['stage']=='preparing' and s['visiblePrepTools']==1) for s in relevant]
 assert relevant and all(checks),('normal view projected marker continuity',list(zip([s['atMs'] for s in relevant],checks)))
 assert relevant[-1]['stage'] in ('toStove','cooking'),relevant[-1]
 return {'fromSample':start,'fromMs':samples[start]['atMs'],'toMs':samples[-1]['atMs'],'samples':len(relevant),'requiredMarkers':sorted(required),'allRequiredProjectedInside':True,'scope':'uninterrupted fixed normal camera from visible ordinary approach through work to physical departure; projection is not pixel occlusion/full surface proof'}

async def run(*,fresh,rows,out):
 sku=os.environ.get('PREP_WORKTOP_SKU','prep.oak')
 assert sku in PROFILES,sku
 out=out/'prep-worktop'/sku.replace('.','-');out.mkdir(parents=True,exist_ok=True)
 all_cases=json.loads(P('seed-r4.json').read_text())['motions']['prepTrials']
 assert len(all_cases)==8 and {x['sku'] for x in all_cases}==set(PROFILES),all_cases
 cases=[x for x in all_cases if x['sku']==sku]
 assert len(cases)==4 and [x['yaw'] for x in cases]==[0,90,180,270],cases
 results=[];run_started=time.monotonic()
 async def one(case):
  who=case['id'];legacy=who in ('alex','mira');label=who+'-'+str(case['yaw']);sku=case['sku'];stone=sku=='prep.stone';profile=PROFILES[sku];fixture='shop-prep-901';probe=PROBE
  normal_yaw=210-case['yaw'] if stone else 30
  supplement={'case':{'id':who,'yaw':case['yaw'],'sku':sku},'phases':[],'captures':[]}
  ctx,page=await fresh(case['journey'],record=stone)
  video=page.video if stone else None;boot_started=time.monotonic()
  await rows(page,2)
  await ready(page,fixture,sku)
  expected={'cook.soup':{'vegetables'},'cook.herb-soup':{'vegetables','herbs'},'cook.pancakes':{'flour','milk'}}[case['recipeId']]
  args={'who':who,'fixture':fixture,'sku':sku}
  await install_observer(page,args)
  if stone:
   supplement['coldGeometry']=await geometry(page,sku)
   supplement['propPins']=await pin_props(page)
   supplement['coldPose']=await pose(page,'cold',required=False)
  else:
   actual_vertices=await page.evaluate('''async id=>{const pc=await import('playcanvas'),node=pc.Application.getApplication().root.findByName('F2 purchased / '+id)?.findByName('Meshy furniture prep.oak');const meshes=node.findComponents('render').filter(c=>c.enabled&&c.entity.enabled).flatMap(c=>c.meshInstances);const p=[];if(meshes.length!==1)throw Error('wrong prep mesh');meshes[0].mesh.getPositions(p);return {vertices:p.length/3,top:Math.max(...p.filter((_,i)=>i%3===1))};}''',fixture)
   assert actual_vertices['vertices']==1289 and abs(actual_vertices['top']-.945)<1e-5,actual_vertices
  await page.evaluate('(a)=>__LifeSimFocusObjectQA(a.id,a.yaw)',{'id':fixture,'yaw':normal_yaw})
  await page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
  args={'who':who,'fixture':fixture,'sku':sku}
  read=lambda:page.evaluate(probe,args)
  first=await read()
  assert first['paused'] and first['model']['modelMeshes']==profile['meshes'] and not first['action'],first
  assert not any(first['props']) and not first['knives'],first
  case_started=time.monotonic()
  async def bounded():
   stages=[];trace=[];last_seq=-1;contacts=[];transitions=[];prepared=False;live_contacts=[]
   supplement["mainTrace"]=trace;supplement["mainContacts"]=contacts;supplement["mainTransitions"]=transitions
   supplement['mainLiveContacts']=live_contacts
   def observe(s,identity):
    assert s['model']['modelId']==identity and s['model']['modelMeshes']==profile['meshes'] and not s['model']['fallbackEnabled'],s
    a=s['action'] or {};stage=a.get('cookStage')
    if stage and (not stages or stages[-1]!=stage):stages.append(stage)
    trace.append({'stage':stage,'phase':a.get('phase'),'position':s['position'],'minutes':s['minutes'],'props':s['props'],'knives':s['knives']})
    return a
   identity=first['model']['modelId']
   if stone and who=='alex':await page.evaluate('()=>__PrepWorktopObserver.startNormal()')
   await page.locator('#pause-btn').tap()
   deadline=time.monotonic()+80
   while time.monotonic()<deadline:
    frame=await read_frame(page,args,out,'main-'+label,last_seq,first_pose=stone and not contacts,admission={'kind':'seeded cook journey','who':who,'fixture':fixture});s=frame['state'];a=observe(s,identity)
    if stone and who=='alex' and a.get('cookStage')=='preparing':supplement['normalWorkPosition']=s['position']
    if stone and who=='alex' and a.get('cookStage') in ('toStove','cooking') and 'normal' not in supplement and 'normalWorkPosition' in supplement:
     work=supplement['normalWorkPosition'];distance=math.hypot(s['position']['x']-work['x'],s['position']['z']-work['z'])
     if distance>=.2 and not any(s['props']) and not s['knives']:
      supplement['normal']=await page.evaluate('()=>__PrepWorktopObserver.stopNormal()')
      supplement['normalExit']={'workPosition':work,'exitPosition':s['position'],'displacement':distance,'stage':a.get('cookStage'),'props':s['props'],'knives':s['knives']}
      supplement['prepExitPose']=await pose(page,'prep-exit',required=False)
    if a.get('cookStage')=='preparing' and a.get('phase')=='using':
     assert a.get('prepInstanceId')==fixture,a
     trial=s['trial']
     if trial and s['sequence']!=last_seq:
      last_seq=s['sequence']
      if trial.get('phase')=='working':
       live_contacts.append(frame);retain_contact(frame,out,'main-'+label,{'kind':'seeded cook journey','who':who,'fixture':fixture})
       contact_frame_qualify(frame,fixture);live_qualify(s,fixture,expected)
       assert s['knives']==1 and trial['knifeModel']=='A1' and trial['knifeVertices']==123,(who,trial,s['knives'])
       g=trial['grip'];assert g['palmGripDistance']<=.002 and g['wristSeparation']>.025 and g['palmAlignment']>.98 and min(g['fingerCurls'])>.45,(who,g)
       assert s['board']['ready'] and s['board']['visible'] and s['board']['vertices']==2313 and abs(s['board']['top']-.96235048)<1e-5,(who,s['board'])
       assert trial['boardTop'] is not None and abs(trial['boardTop']-s['board']['top'])<1e-5,(who,trial)
       b=s['bowl'];assert b['ready'] and b['visible'] and not b['fallbackVisible'] and b['vertices']>100,(who,b)
       assert abs(b['lo'][1]-.944700394)<.001 and abs(b['hi'][1]-1.045169361)<.001 and b['lo'][0]-.04>=.08,(who,b)
       # Conservative bowl AABB clearance for actual wrists, knife and all grip joints.
       def boxgap(p):return math.sqrt(sum(max(l-v,0,v-h)**2 for v,l,h in zip(p,b['lo'],b['hi'])))
       assert all(boxgap([p['x'],p['y'],p['z']])>=.025 for p in trial['wrists']), (who,trial,b)
       assert all(boxgap([p['x'],p['y'],p['z']])>=.005 for p in trial['bladeCorners']), (who,trial,b)
       ing=s['ingredients'];assert ing and ing['ready'] and not ing['failed'] and not ing['fallbackVisible'] and set(ing['plan'])==expected and {v['key'] for v in ing['props']}==expected,(who,ing,expected)
       for prop in ing['props']:
        assert prop['vertices']>0 and all(math.isfinite(x) for x in prop['lo']+prop['hi']),prop
        assert all(math.sqrt(sum(max(l-v,0,v-h)**2 for v,l,h in zip([point['x'],point['y'],point['z']],prop['lo'],prop['hi'])))>=.003 for point in trial['bladeCorners']),(who,prop,trial)
        assert all(math.sqrt(sum(max(l-v,0,v-h)**2 for v,l,h in zip([point['x'],point['y'],point['z']],prop['lo'],prop['hi'])))>=.015 for point in trial['wrists']),(who,prop,trial)
       contacts.append({**trial,'ingredients':ing})
       if stone and len(contacts)==1:supplement['firstWorkingPose']=first_frame_pose(frame)
      elif trial.get('phase') in ('turning','settling'):
       assert not contacts,('tool lost after work began',who,trial)
       assert s['knives']==0,(who,trial,s['knives'])
       transitions.append(trial)
     if len(contacts)>=2 and contacts[-1]['elapsed']-contacts[0]['elapsed']>=1.5 and not prepared:
      prepared=True
      await page.locator('#pause-btn').tap()
      # Assert live world-space transforms after multiple paused render frames.
      await page.wait_for_timeout(200)
      if stone:
       held_frame,held_pose=await paused_frame(page,args,out,'main-'+label+'-held','paused-held',admission={'lastActiveSequence':last_seq},pose_label='cook-held')
       held=held_frame['state']
      else:held=await read()
      assert held['paused'] and (held['action'] or {}).get('cookStage')=='preparing',held
      await page.wait_for_timeout(250)
      if stone:
       still_frame,still_pose=await paused_frame(page,args,out,'main-'+label+'-still','paused-still',admission={'lastActiveSequence':last_seq},pose_label='cook-still')
       still=still_frame['state']
       supplement['captures'].append({'held':held_pose,'still':still_pose,'heldFrameReceipt':held_frame['receipt'],'stillFrameReceipt':still_frame['receipt'],'pausedCapturePaths':['main-'+label+'-'+part+'-current-contact.json' for part in ('held','still')],'skinFreeze':frozen_skin(held_pose,still_pose)})
      else:still=await read()
      assert still['minutes']==held['minutes'] and still['position']==held['position'],(held,still)
      assert any(still['props']) and still['knives']==1,still
      for snap in [held,still]:
       assert snap['bowl']['visible'] and not snap['bowl']['fallbackVisible'],snap
       assert {p['key'] for p in snap['ingredients']['props']}==expected and not snap['ingredients']['fallbackVisible'],snap
      for snap in [held,still]:
       live=snap['live']
       assert live and live['knifeModel']=='A1' and live['knifeVertices']==123 and live['targetId']==fixture and live['wristError']<=.025 and live['tipError']<=.025 and live['gripDistance']<=.002 and live['bladeMin']>=.94,(who,live)
       assert live['board']['visible'] and live['board']['vertices']==2313 and abs(live['board']['top']-.96235048)<1e-5 and live['bladeMin']>=live['board']['top']-.001,(who,live)
       g=live['grip'];assert g['wristSeparation']>.025 and g['palmAlignment']>.98 and min(g['fingerCurls'])>.45,(who,g)
      assert max(math.dist(a,b) for a,b in zip(held['live']['wrists'],still['live']['wrists']))<=.002,(held['live'],still['live'])
      assert math.dist(held['live']['tip'],still['live']['tip'])<=.002,(held['live'],still['live'])
      (out/('prep-pause-'+label+'.json')).write_text(json.dumps({'held':held['live'],'still':still['live']},indent=2))
      print('PREP_PAUSE_LIVE_PASS',who,json.dumps(still['live']),flush=True)
      await page.screenshot(path=str(out/('prep-integrated-held-'+label+'.png')))
      if not stone:
       for angle in [30,110]:
        assert await page.evaluate('(yaw)=>__LifeSimFocusKnifeQA(yaw)',angle)
        await page.wait_for_timeout(180)
        await page.screenshot(path=str(out/('prep-grip-'+label+'-'+str(angle)+'.png')))
       await page.evaluate('(id)=>__LifeSimFocusObjectQA(id,30)',fixture)
      if not legacy:
       if stone:
        recovered_receipt=await reload_held(page,rows,args,read,expected,held,out=out,label='reloaded-cook-'+label,yaw=normal_yaw)
        recovered=recovered_receipt['state'];supplement['reloadedCook']=recovered_receipt
        identity=recovered['model']['modelId']
       else:
        await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await rows(page,2)
        await page.wait_for_function("(id)=>{const s=window.__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='prep.oak'&&s.modelMeshes===1&&!s.fallbackEnabled}",arg=fixture,timeout=30000)
        recovered=await read()
        assert recovered['paused'] and (recovered['action'] or {}).get('cookStage')=='preparing' and recovered['position']==held['position'],recovered
        await page.wait_for_function("(id)=>window.__LifeSimPrepBoardQA?.(id)?.visible===true",arg=fixture,timeout=30000)
        await page.wait_for_function("(id)=>window.__LifeSimPrepBowlQA?.(id)?.visible===true",arg=fixture,timeout=30000)
        await page.wait_for_function("(a)=>{const s=window.__LifeSimPrepIngredientsQA?.(a.id);return s?.ready&&!s.fallbackVisible&&s.props.map(p=>p.key).sort().join(',')===a.keys}",arg={'id':fixture,'keys':','.join(sorted(expected))},timeout=30000)
        identity=recovered['model']['modelId']
       await page.locator('#pick-'+who).tap();await page.locator('#plan-peek').tap()
       await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap()
       await page.locator('#queue-close').tap()
       await page.wait_for_function("(id)=>__A5World.snapshot().population.residentsById[id].actor.action===null",arg=who)
       await page.locator('#pause-btn').tap()
       await page.wait_for_timeout(350)
       done=await read();observe(done,identity)
       assert not done['action'] and not any(done['props']) and not done['knives'],done
       assert done['kitchen']['prepared']==first['kitchen']['prepared'] and done['kitchen']['pantry']==first['kitchen']['pantry'],(first['kitchen'],done['kitchen'])
       break
      if stone and who=='mira':
       recovered_receipt=await reload_held(page,rows,args,read,expected,held,out=out,label='reloaded-cook-'+label,yaw=normal_yaw)
       supplement['reloadedCook']=recovered_receipt;identity=recovered_receipt['state']['model']['modelId']
       last_seq=-1 # A page reload starts a new diagnostic sequence realm.
      await page.locator('#pause-btn').tap()
    if legacy and prepared and not a and 'storing' in stages:
     done=s
     break
    # read_frame already waits for the next completed frame; no extra polling sleep.
   else:raise AssertionError(('journey deadline',who,stages,trace[-8:]))
   assert prepared and 'taking' in stages and 'toPrep' in stages and 'preparing' in stages,(who,stages)
   assert max(math.dist([x['position']['x'],x['position']['z']],[first['position']['x'],first['position']['z']]) for x in trace)>.2,trace
   assert len(contacts)>=2 and contacts[-1]['elapsed']-contacts[0]['elapsed']>=1.5,contacts
   assert max((x['lean']['footResidual'] for x in contacts if x['lean']),default=0)<=.001,contacts
   assert contacts[0]['elapsed']<=3.0,('excessive entry delay',who,contacts[0],transitions)
   assert max(max(x['errors']) for x in contacts)<=.025 and max(x['tipResidual'] for x in contacts)<=.025 and min(v['y'] for x in contacts for v in x['bladeCorners'])>=.94,contacts
   assert min(v['y']-x['boardTop'] for x in contacts for v in x['bladeCorners'])>=-.001,contacts
   if legacy:
    assert all(x in stages for x in ['toStove','cooking','toFridgeStore','storing']),stages
    assert not done['action'] and not any(done['props']) and not done['knives'],done
    recipe=await page.evaluate("async()=>{const {kitchenRecipe}=await import('/src/kitchen.js');return kitchenRecipe('cook.soup')}")
    for k,n in recipe['requires'].items():assert first['kitchen']['pantry'][k]-done['kitchen']['pantry'][k]==n,(first['kitchen'],done['kitchen'],recipe)
    total=lambda k:sum(x['portions'] for x in k['prepared'] if x['recipeId']=='cook.soup')
    assert total(done['kitchen'])-total(first['kitchen'])==recipe['portions'],(first['kitchen'],done['kitchen'],recipe)
   report={'actor':who,'yaw':case['yaw'],'recipeId':case['recipeId'],'ingredientKeys':sorted(expected),'stages':stages,'samples':len(trace),'contactSamples':len(contacts),'entryTransitions':len(transitions),'firstContact':contacts[0]['elapsed'],'maxWristResidual':max(max(x['errors']) for x in contacts),'completion':legacy,'reloadCancel':not legacy,'stockBefore':first['kitchen'],'stockAfter':done['kitchen']}
   report['sku']=sku
   supplement['mainCompletedAtSeconds']=time.monotonic()-case_started
   if stone and who=='alex':
    assert 'normal' in supplement and supplement['normal']['cameraStable'] and supplement['normal']['workingFrames']>0 and not supplement['normal']['errors'],supplement.get('normal')
    assert all(stage in supplement['normal']['observedStages'] for stage in ('toPrep','preparing','toStove')) and supplement['normalExit']['displacement']>=.2,supplement
    assert not supplement['normal']['sampleLimitReached'] and not supplement['normal']['captureLimitReached'],supplement['normal']
    supplement['normalVisibleInterval']=normal_window(supplement['normal'])
   if stone:
    supplement['mainExitPose']=await pose(page,'natural-exit' if legacy else 'cancel-exit',required=False)
    supplement['phases'].append({'name':'direct-prep','atSeconds':time.monotonic()-case_started})
    supplement['direct']=await direct_prep(page,rows,case,fixture,out,'direct-'+label,reload=who=='alex')
    if who==cases[0]['id']:
     supplement['phases'].append({'name':'ownership-and-target-switch','atSeconds':time.monotonic()-case_started})
     purchase=await floor_purchase(page)
     supplement['targetSwitch']=await direct_prep(page,rows,case,purchase['item']['instanceId'],out,'switch-'+label,old_fixture=fixture)
     supplement['ownership']=await floor_lifecycle(page,rows,case,purchase,out)
    if legacy:
     before=supplement['coldPose']['rootLocal'];after=supplement['direct']['exitPose']['rootLocal']
     assert before is not None and after is not None and math.dist(before,after)<=.001,('native prep stance restoration',before,after)
    report['directPrep']=True;report['nativeReload']=legacy;report['nativeCancel']=legacy
    supplement['elapsedAfterReadySeconds']=time.monotonic()-case_started
    assert supplement['elapsedAfterReadySeconds']<=80,supplement['elapsedAfterReadySeconds']
    (out/('prep-actual-'+label+'.json')).write_text(json.dumps(supplement,indent=2))
   results.append(report)
   (out/('prep-integrated-'+label+'.json')).write_text(json.dumps({'report':report,'trace':trace,'contacts':contacts,'liveContacts':live_contacts,'transitions':transitions},indent=2))
   print('PREP_INTEGRATED_RESULT',json.dumps(report),flush=True)
   return report
  try:
   return await asyncio.wait_for(bounded(),timeout=80)
  except Exception as error:
   supplement['failure']={'type':type(error).__name__,'message':str(error),'elapsedAfterReadySeconds':time.monotonic()-case_started}
   (out/('failure-'+label+'.json')).write_text(json.dumps(supplement,indent=2))
   raise
  finally:
   await ctx.close()
   if video:await video.save_as(str(out/('prep-normal-'+label+'.webm')))
 for case in cases:await one(case)
 assert len(results)==4,results
 (out/'prep-integrated-summary.json').write_text(json.dumps(results,indent=2))
 (out/'runtime-budget.json').write_text(json.dumps({'sku':sku,'cases':4,'caseDeadlineSeconds':80,'commandDeadlineSeconds':430,'elapsedSeconds':time.monotonic()-run_started,'deadlineStarts':'after existing cold/props readiness; includes all journey and lifecycle tails'},indent=2))
