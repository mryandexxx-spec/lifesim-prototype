"""Native FIFO -> adaptive skin contact -> completion on published runtime."""
import asyncio,json,pathlib,threading,functools,http.server,math
from urllib.parse import urlsplit
from playwright.async_api import async_playwright
P=pathlib.Path;game=P('game/site').resolve();out=P('evidence');seed=json.loads(P('seat-seed.json').read_text());morph=json.loads(P('seat-morph-seed.json').read_text());assert seed['key']==morph['key'] and seed['tour']==morph['tour'];seed['fixtures']+=morph['fixtures']
# Additional exact native chair runs preserve the original four complete
# lifecycle cases. Reboot while the actual saved action is held, not a forged
# post-load action. Keep the two recovery reports separate from normal cases.
recovery_modes={'female-chair-b1':'cancel','male-chair-b1-dining':'complete'}
extra=[dict(f,key=f['key']+'-reload-'+recovery_modes[f['key']],recovery=recovery_modes[f['key']]) for f in seed['fixtures'] if f['key'] in recovery_modes]
if any(f.get('sku')=='chair.cross' for f in seed['fixtures']):assert len(extra)==2,'missing required chair recovery fixture'
seed['fixtures']+=extra
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(game)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/?cas=preview&furniture=qa&garden-start-paused=1'
 reports=[];failures=[];recoveries=[]
 try:
  async with async_playwright() as pw:
   browser=await pw.webkit.launch()
   try:
    for f in seed['fixtures']:
     print('CAS_SEAT_START',f['key'],flush=True)
     record=f.get('sku') in ('sofa.classic','chair.cross')
     errors=[];ctx=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True,service_workers='block',**({'record_video_dir':str(out/'a2-video-temp'),'record_video_size':{'width':390,'height':844}} if record else {}))
     await ctx.add_init_script(script="const s="+json.dumps({'root':f['root'],'key':seed['key'],'tour':seed['tour']})+";if(!localStorage.getItem(s.key))localStorage.setItem(s.key,JSON.stringify(s.root));localStorage.setItem(s.tour,'done');")
     page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
     # Record network responses from before navigation: WebKit's bounded resource
     # timing buffer can omit an early GLB after the CAS asset fan-out.
     a2_responses=[]
     asset_path={'sofa.classic':'/assets/furniture/meshy-room-v3/sofa.classic.a2-7593093b.glb','chair.cross':'/assets/furniture/meshy-room-v3/chair.cross.b1-eaf8d0a9.glb'}.get(f.get('sku'))
     def observe_a2(response):
      if asset_path and urlsplit(response.url).path==asset_path:
       a2_responses.append({'path':urlsplit(response.url).path,'status':response.status})
     page.on('response',observe_a2)
     await page.goto(url,wait_until='domcontentloaded',timeout=60000);await page.locator('#loading').wait_for(state='hidden',timeout=90000)
     await page.wait_for_function("()=>window.__A5World?.stats().length===2&&__A5World.stats().every(r=>r.status==='ready')&&__A5World.distinctBones()===208",timeout=150000)
     async def row():return await page.evaluate("(id)=>__A5World.stats().find(r=>r.id===id)",f['id'])
     initial=await row();assert not initial['contactError'],initial['contactError']
     visual_ids=[f.get('contactTarget',f['target'])]
     if f['action']=='tv':visual_ids.append(f['target'])
     await page.wait_for_function("(ids)=>ids.every(id=>{const s=window.__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.modelMeshes>0&&!s.fallbackEnabled})",arg=visual_ids,timeout=30000)
     initial_visual=await page.evaluate("(ids)=>Object.fromEntries(ids.map(id=>[id,__LifeSimFurnitureVisualQA()[id]]))",visual_ids)
     if record:
      assert f['placement']['yaw'] in ((0,90,180,270) if f.get('leisure') or f['action']=='dining' else (90,180,270)),f['placement']
      a2_id=f.get('contactTarget',f['target'])
      assert initial_visual[a2_id]['sku']==f['sku'] and initial_visual[a2_id]['modelMeshes']==(4 if f['sku']=='sofa.classic' else 1),initial_visual
      assert any(r['status']==200 for r in a2_responses),('missing exact A2 network response',a2_responses)
      print('FURNITURE_EXACT_NETWORK',f['key'],json.dumps(a2_responses),flush=True)
     await page.evaluate("""(ids)=>{const first=__LifeSimFurnitureVisualQA();window.__furnitureViolations=[];function check(){const now=__LifeSimFurnitureVisualQA();for(const id of ids){const s=now[id];if(!s||s.modelId!==first[id].modelId||s.modelMeshes<1||s.fallbackEnabled){if(window.__furnitureViolations.length<8)window.__furnitureViolations.push({id,s});}}requestAnimationFrame(check);}requestAnimationFrame(check);}""",visual_ids)
     await page.evaluate("""(id)=>{const trace={errors:[],entered:false,held:false,exited:false,clips:[],walk:false,heldMotion:false,firstHoldPose:null};window.__seatPhaseTrace=trace;function sample(){const r=__A5World.stats().find(x=>x.id===id);if(r?.contactError&&!trace.errors.includes(r.contactError))trace.errors.push(r.contactError);const w=r?.contact?.weight;const travel=__A5World.locomotionTrace(id);if(r?.mode==='Toyxyz_Walk_forwards'&&r.visible&&!r.fallback&&travel?.input?.travel?.distance>1e-6)trace.walk=true;if(Number.isFinite(w)){const clip=r.contact.clip;if(!trace.clips.includes(clip))trace.clips.push(clip);if(w<1&&!trace.held)trace.entered=true;if(w===1){trace.held=true;if(clip?.startsWith('Mixamo_G2_Sitting_')){if(!trace.firstHoldPose)trace.firstHoldPose=r.pose;else if(r.pose?.some((v,i)=>Math.abs(v-trace.firstHoldPose[i])>.001))trace.heldMotion=true;}}if(w<1&&trace.held)trace.exited=true;}requestAnimationFrame(sample);}requestAnimationFrame(sample);}""",f['id'])
     await page.locator('#pick-'+f['id']).tap()
     async def chair_projection():
      return await page.evaluate("""async id=>{const pc=await import('playcanvas'),app=pc.Application.getApplication(),node=app.root.findByName('F2 purchased / '+id),camera=app.root.findByName('Camera')?.camera;if(!node||!camera)return null;const p=node.getPosition().clone();p.y+=.615;const s=camera.worldToScreen(p);return {x:s.x,y:s.y,viewZ:camera.viewMatrix.transformPoint(p).z,width:app.graphicsDevice.canvas.clientWidth,height:app.graphicsDevice.canvas.clientHeight};}""",f.get('contactTarget',f['target']))
     def chair_in_view(p):
      return p and 15<p['x']<p['width']-15 and 15<p['y']<p['height']-15 and p['viewZ']<0
     if f.get('sku')=='chair.cross':
      # Existing QA framing only: actual gameplay Camera, unchanged HUD,
      # fixed on the purchased chair from before action start through exit.
      # This is not a test of resident double-tap or camera gesture UX.
      assert await page.evaluate("({id,yaw})=>__LifeSimFocusObjectQA(id,yaw)",{'id':f.get('contactTarget',f['target']),'yaw':205-f['placement']['yaw']})
      await page.wait_for_timeout(300)
      projected=await chair_projection()
      assert chair_in_view(projected),('chair outside gameplay camera before action',projected)
      print('CHAIR_CAMERA_VISIBLE_START',f['key'],json.dumps(projected),flush=True)
     await page.locator('#pause-btn').tap()
     await page.wait_for_function("(f)=>{const a=__A5World.snapshot().people[f.id].actor.action,r=__A5World.stats().find(x=>x.id===f.id);return a?.id===f.action&&a.phase==='using'&&(f.action!=='dining'||a.diningStage==='eating')&&(r.contactError||r.contact?.weight===1)}",arg=f,timeout=100000 if (f.get('leisure') or f['action']=='dining') else 65000)
     # Wait for the authoritative paused render input, not just the UI flag.
     before_pause=await page.evaluate('(id)=>__A5World.careFrame(id).input.sequence',f['id'])
     await page.locator('#pause-btn').tap()
     await page.wait_for_function("(x)=>{const f=__A5World.careFrame(x.id);return f?.paused&&f.input.paused&&f.input.sequence>x.sequence&&f.input.minutes===__A5World.snapshot().minutes&&f.rig.contact?.weight===1}",arg={'id':f['id'],'sequence':before_pause},timeout=15000)
     held=await page.evaluate('(id)=>__A5World.careFrame(id)',f['id']);seated=held['rig'];c=seated['contact'];print('A5 seat contact',f['key'],json.dumps(c),seated['contactError'],flush=True)
     active_visual=await page.evaluate("(ids)=>Object.fromEntries(ids.map(id=>[id,__LifeSimFurnitureVisualQA()[id]]))",visual_ids)
     assert all(active_visual[id]['modelId']==initial_visual[id]['modelId'] and active_visual[id]['modelMeshes']>0 and not active_visual[id]['fallbackEnabled'] for id in visual_ids),active_visual
     if f['action']=='tv':assert any(o['role']=='tv-screen' and o['visible'] for o in active_visual[f['target']]['overlays']),active_visual
     if f.get('sku')=='chair.cross':
      projected=await chair_projection()
      assert chair_in_view(projected),('chair outside gameplay camera while seated',projected)
      print('CHAIR_CAMERA_VISIBLE',f['key'],json.dumps(projected),flush=True)
     if record:
      # Keep the actual gameplay camera and HUD; chair uses explicit QA framing.
      # Contact is still independently checked from actual G2 bone samples.
      await page.screenshot(path=str(out/(f['key']+'-normal-camera.png')))
     else:
      assert await page.evaluate('(id)=>__A5World.focusSeat(id)',f['id']);await page.wait_for_timeout(200)
      await page.screenshot(path=str(out/(f['key']+'-seated.png')),style='#cas-resident-details,#dashboard {visibility:hidden!important}')
     (out/(f['key']+'-contact.json')).write_text(json.dumps(seated,indent=2))
     if not (c and seated['visible'] and not seated['fallback'] and not seated['contactError'] and c['targetId']==f.get('contactTarget',f['target']) and c['finite']):
      failures.append({'key':f['key'],'error':seated['contactError'],'mode':seated['mode']});await ctx.close();continue
     assert c['clip']=='Toyxyz_Sit_to_Stand_Transition_M' and c['support']['feasible'],c
     assert 0<=c['support']['shift']<=c['support']['limit']<=.12
     assert math.dist(c['contact'],c['target'])<.035,c
     assert c['footChains']==2 and len(c['feet'])==2 and all(x['residual']<.035 for x in c['feet']),c
     assert len(c['soles'])==2 and all(x['finite'] and -.01<=x['heelMin']<=.03 and -.01<=x['toeMin']<=.03 and abs(x['heelMin']-x['toeMin'])<.025 for x in c['soles']),c
     if f['action']=='dining':
      a=await page.evaluate('(id)=>__A5World.snapshot().people[id].actor.action',f['id']);assert a['diningStage']=='eating' and a['diningSeatInstanceId']==f['contactTarget'] and a['portionTaken'] is True,a
     # Inspect the canonical City envelope, not its frozen V1 lineage.
     # Capture the live snapshot and both storage strings in the same browser turn.
     async def durable_snapshot():
      return await page.evaluate("""async key=>{
       const [state,owners]=await Promise.all([import('/src/city/persisted-state.js'),import('/src/city/live-owner-read.js')]);
       const topology=owners.createLegacyLocalOwnerTopology();
       if(!topology.ok)throw Error('City topology: '+topology.reason);
       const pair={source:localStorage.getItem(key),bound:localStorage.getItem(key+'.population-v1')};
       if(typeof pair.source!=='string'||typeof pair.bound!=='string')throw Error('Expected migrated City storage pair');
       const live=JSON.stringify(__A5World.snapshot()),decoded=state.parseCityEnvelope(pair.bound,topology.catalog,topology.mapping);
       if(!decoded.ok)throw Error('City read: '+decoded.reason);
       const fence=state.readCitySourceFence(decoded.envelope);
       if(!fence.ok||fence.source!==pair.source)throw Error('City source fence mismatch');
       return {live,root:JSON.parse(JSON.stringify(decoded.root)),pair};
     }""",seed['key'])
     durable=await durable_snapshot()
     before,saved=durable['live'],durable['pair']
     # Report differing field names, not save contents.
     live_root,saved_root=json.loads(before),durable['root']
     assert live_root['kind']==saved_root['kind']=='independent-solo-household-candidate'
     differing=sorted(k for k in live_root.keys()|saved_root.keys() if live_root.get(k)!=saved_root.get(k))
     assert not differing, ('paused live state must already be persisted',f['key'],differing)
     await page.wait_for_timeout(350)
     await page.wait_for_function("(x)=>{const f=__A5World.careFrame(x.id);return f?.paused&&f.input.paused&&f.input.sequence>x.sequence&&f.input.minutes===x.minutes}",arg={'id':f['id'],'sequence':held['input']['sequence'],'minutes':held['input']['minutes']},timeout=15000)
     still=await page.evaluate('(id)=>__A5World.careFrame(id)',f['id']);again_row=still['rig'];again=again_row['contact']
     assert c['clip']==again['clip'] and c['weight']==again['weight'] and abs(c['time']-again['time'])<1e-8,('paused seat source clock drift',c,again)
     assert len(seated['pose'])==len(again_row['pose'])==416
     delta=max(abs(x-y) for x,y in zip(seated['pose'],again_row['pose']))
     print('CAS_SEAT_PAUSED_SAMPLE',f['key'],json.dumps({'sequences':[held['input']['sequence'],still['input']['sequence']],'minutes':[held['input']['minutes'],still['input']['minutes']],'clip':c['clip'],'motionTime':[c['time'],again['time']],'maxPoseDelta':delta}),flush=True)
     assert delta<.0001,'paused seated motion must not drift'
     assert math.dist(c['contact'],again['contact'])<.005 and all(abs(x[k]-y[k])<.005 for x,y in zip(c['soles'],again['soles']) for k in ('heelMin','toeMin'))
     assert await page.evaluate("()=>JSON.stringify(__A5World.snapshot())")==before
     assert await page.evaluate("(key)=>({source:localStorage.getItem(key),bound:localStorage.getItem(key+'.population-v1')})",seed['key'])==saved
     if f.get('recovery'):
      # This exact localStorage value came from the live paused action above.
      # The init script only seeds missing storage, so a reload must recover it.
      await page.reload(wait_until='domcontentloaded',timeout=60000)
      await page.locator('#loading').wait_for(state='hidden',timeout=90000)
      await page.wait_for_function("()=>window.__A5World?.stats().length===2&&__A5World.stats().every(r=>r.status==='ready')&&__A5World.distinctBones()===208",timeout=150000)
      await page.wait_for_function("(ids)=>ids.every(id=>{const s=window.__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='chair.cross'&&s.modelMeshes===1&&!s.fallbackEnabled})",arg=visual_ids,timeout=30000)
      await page.wait_for_function("(f)=>{const a=__A5World.snapshot().people[f.id].actor.action,r=__A5World.careFrame(f.id);return __A5World.snapshot().paused&&a?.id===f.action&&a.phase==='using'&&r?.paused&&r.input.paused&&r.rig.contact?.weight===1}",arg=f,timeout=30000)
      restored=await page.evaluate("()=>__A5World.snapshot()")
      old_action=live_root['people'][f['id']]['actor']['action']
      new_action=restored['people'][f['id']]['actor']['action']
      for key in ('id','phase','elapsed','targetInstanceId','diningStage','diningSeatInstanceId','portionTaken'):
       assert new_action.get(key)==old_action.get(key),(f['key'],key,old_action,new_action)
      assert restored['minutes']==live_root['minutes'] and restored['paused']
      assert restored['kitchen']==live_root['kitchen'],'reload consumed another meal or altered kitchen'
      item=lambda root:next(i for i in root['world']['furniture']['instances'] if i['instanceId']==f.get('contactTarget',f['target']))
      assert item(restored)==item(live_root)
      restored_rig=await row();rc=restored_rig['contact']
      assert restored_rig['visible'] and not restored_rig['fallback'] and not restored_rig['contactError'] and restored_rig['recipe']==initial['recipe'],restored_rig
      assert rc['targetId']==c['targetId'] and rc['clip']==c['clip'] and rc['weight']==1 and rc['finite'] and rc['support']['feasible'] and rc['footChains']==2,rc
      assert math.dist(rc['contact'],rc['target'])<.035 and all(x['residual']<.035 for x in rc['feet']),rc
      assert len(rc['soles'])==2 and all(x['finite'] and -.01<=x['heelMin']<=.03 and -.01<=x['toeMin']<=.03 and abs(x['heelMin']-x['toeMin'])<.025 for x in rc['soles']),rc
      await page.locator('#pick-'+f['id']).tap()
      assert await page.evaluate("({id,yaw})=>__LifeSimFocusObjectQA(id,yaw)",{'id':f.get('contactTarget',f['target']),'yaw':205-f['placement']['yaw']})
      await page.wait_for_timeout(300)
      assert chair_in_view(await chair_projection())
      await page.screenshot(path=str(out/(f['key']+'-restored-camera.png')))
      # A new document has a new model ID. Check stability within this document.
      await page.evaluate("""(ids)=>{const first=__LifeSimFurnitureVisualQA();window.__furnitureViolations=[];function check(){const now=__LifeSimFurnitureVisualQA();for(const id of ids){const s=now[id];if(!s||s.modelId!==first[id].modelId||s.modelMeshes!==1||s.fallbackEnabled){if(window.__furnitureViolations.length<8)window.__furnitureViolations.push({id,s});}}requestAnimationFrame(check);}requestAnimationFrame(check);}""",visual_ids)
      if f['recovery']=='cancel':
       await page.locator('#plan-peek').tap()
       async def accept_dialog(dialog):await dialog.accept()
       page.once('dialog',accept_dialog)
       await page.locator('#queue-active button[aria-label^="Прервать текущее действие:"]').tap()
       await page.wait_for_function("(id)=>!__A5World.snapshot().people[id].actor.action",arg=f['id'],timeout=15000)
       after_stop=await durable_snapshot();assert after_stop['root']==json.loads(after_stop['live']) and not after_stop['root']['people'][f['id']]['actor']['action']
       if await page.locator('#queue-panel').is_visible():await page.locator('#queue-close').tap()
      await page.locator('#speed-btn').tap();await page.locator('#pause-btn').tap()
      await page.wait_for_function("(id)=>{const a=__A5World.snapshot().people[id].actor,r=__A5World.stats().find(x=>x.id===id);return !a.action&&!__A5World.snapshot().actionQueues.byResident[id].length&&r.visible&&!r.fallback&&!r.contact}",arg=f['id'],timeout=150000)
      await page.locator('#pause-btn').tap()
      await page.wait_for_function("(id)=>{const s=__A5World.snapshot();return s.paused&&!s.people[id].actor.action}",arg=f['id'],timeout=15000)
      persisted_end=await durable_snapshot();end=persisted_end['root']
      assert end==json.loads(persisted_end['live'])
      assert item(end)==item(live_root)
      assert end['kitchen']['prepared']==live_root['kitchen']['prepared'],'meal portion consumed again'
      assert end['kitchen']['dirtyDishes']==live_root['kitchen']['dirtyDishes']+(1 if f['recovery']=='complete' else 0)
      assert not await page.evaluate("()=>window.__furnitureViolations")
      assert not errors,errors
      recoveries.append({'key':f['key'],'activeReload':True,'sameAction':True,'contactRestored':True,'mode':f['recovery'],'clearedAction':True,'stableModel':True,'sameFurniture':True,'noDuplicateMeal':True})
      (out/'chair-recovery.json').write_text(json.dumps(recoveries,indent=2))
      print('CHAIR_ACTIVE_RECOVERY',json.dumps(recoveries[-1]),flush=True)
      await page.screenshot(path=str(out/(f['key']+'-recovered-end-camera.png')))
      video=page.video;await ctx.close();clip=out/(f['key']+'-normal-camera.webm');await video.save_as(str(clip))
      assert clip.stat().st_size>10000,('empty recovery camera recording',f['key'])
      continue
     await page.locator('#speed-btn').tap();await page.locator('#pause-btn').tap()
     await page.wait_for_function("(id)=>{const a=__A5World.snapshot().people[id].actor,r=__A5World.stats().find(x=>x.id===id);return !a.action&&!__A5World.snapshot().actionQueues.byResident[id].length&&r.visible&&!r.fallback&&!r.contact}",arg=f['id'],timeout=150000 if (f.get('leisure') or f['action']=='dining') else 100000)
     after=await row();assert after['bones']==104 and after['recipe']==initial['recipe'] and not errors,(after,errors)
     final_visual=await page.evaluate("(ids)=>Object.fromEntries(ids.map(id=>[id,__LifeSimFurnitureVisualQA()[id]]))",visual_ids)
     violations=await page.evaluate("()=>window.__furnitureViolations")
     assert not violations,violations
     if f['action']=='dining':
      final_root=await page.evaluate('()=>__A5World.snapshot()');assert final_root['kitchen']['dirtyDishes']==live_root['kitchen']['dirtyDishes']+1,(f['key'],final_root['kitchen'])
      assert next(i for i in final_root['world']['furniture']['instances'] if i['instanceId']==f['contactTarget'])==next(i for i in live_root['world']['furniture']['instances'] if i['instanceId']==f['contactTarget']),'dining chair persisted transform changed'
     assert all(final_visual[id]['modelId']==initial_visual[id]['modelId'] and final_visual[id]['modelMeshes']>0 and not final_visual[id]['fallbackEnabled'] for id in visual_ids),final_visual
     print('FURNITURE_LIFECYCLE',f['key'],json.dumps({'before':initial_visual,'during':active_visual,'after':final_visual}),flush=True)
     trace=await page.evaluate('()=>{const {firstHoldPose,...e}=window.__seatPhaseTrace;return e}');print('G2 phase trace',f['key'],json.dumps(trace),flush=True)
     assert not trace['errors'],trace
     assert trace['entered'] and trace['held'] and trace['exited'],trace
     assert trace['clips']==[c['clip']],trace
     if not f['key'].startswith('morph-'):assert trace['walk'],trace
     reports.append({'key':f['key'],'clip':c['clip'],'phaseTrace':trace,'native':True,'contact':True,'twoFeet':True,'pausedStable':True,'saveStable':True,'sameRecipeRecovered':True})
     (out/'a5f2-seat.json').write_text(json.dumps(reports,indent=2))
     if record:
      await page.screenshot(path=str(out/(f['key']+'-completed-camera.png')))
      video=page.video;await ctx.close();clip=out/(f['key']+'-normal-camera.webm');await video.save_as(str(clip))
      assert clip.stat().st_size>10000,('empty native camera recording',f['key'])
      print('FURNITURE_NATIVE_CAMERA_VIDEO',f['key'],clip.stat().st_size,flush=True)
     else:await ctx.close()
    if failures:raise AssertionError(json.dumps(failures))
    assert len(recoveries)==len(extra),('missing completed chair recovery cases',recoveries)
   finally:await browser.close()
 finally:server.shutdown()
asyncio.run(asyncio.wait_for(main(),timeout=540))
