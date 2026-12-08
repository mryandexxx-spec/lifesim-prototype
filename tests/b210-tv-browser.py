"""Bounded real TV/FIFO/power/screen/save qualification; no production writes."""
import asyncio,base64,functools,hashlib,http.server,json,math,os,pathlib,threading
from playwright.async_api import async_playwright
from PIL import Image,ImageStat
P=pathlib.Path;game=P('game/site').resolve();out=P('evidence');out.mkdir(exist_ok=True)
seed=json.loads(P('tv-seed.json').read_text());actor=os.environ['TV_ACTOR']
fixtures=[f for f in seed['fixtures'] if f['id']==actor];assert len(fixtures)==2
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(game)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/?furniture=qa&fandom-r1-c=qa&garden-start-paused=1'
 reports=[]
 async with async_playwright() as pw:
  browser=await pw.webkit.launch()
  try:
   for f in fixtures:
    print('TV_START',f['key'],flush=True);errors=[]
    ctx=await browser.new_context(viewport={'width':f['width'],'height':f['height']},has_touch=True,is_mobile=True,device_scale_factor=1,service_workers='block',record_video_dir=str(out/'video'),record_video_size={'width':f['width'],'height':f['height']})
    await ctx.add_init_script(script='const s='+json.dumps({'root':f['root'],'key':seed['key'],'tour':seed['tour']})+';if(!localStorage.getItem(s.key))localStorage.setItem(s.key,JSON.stringify(s.root));localStorage.setItem(s.tour,"done");')
    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    async def boot(reload=False):
     if reload:await page.reload(wait_until='domcontentloaded',timeout=60000)
     else:await page.goto(url,wait_until='domcontentloaded',timeout=60000)
     await page.locator('#loading').wait_for(state='hidden',timeout=90000)
     await page.wait_for_function("()=>window.__A5World?.stats().length===2&&__A5World.stats().every(r=>r.status==='ready'&&r.visible&&!r.fallback)",timeout=90000)
     await page.wait_for_function("f=>{const s=__LifeSimFurnitureVisualQA()[f.tvId];return s?.phase==='ready'&&s.modelMeshes===1&&!s.fallbackEnabled}",arg=f,timeout=30000)
     await page.evaluate("async f=>{window.tvFixture=f;window.tvObserve=(await import('/qa/b210-tv-observer.js')).observe}",f)
     assert await page.evaluate("f=>__LifeSimFocusObjectQA(f.tvId,270-f.yaw)",f)
     await page.wait_for_timeout(200)
    async def observe(label):
     r=await page.evaluate('f=>tvObserve(f)',f)
     if r['texture']:
      raw=base64.b64decode(r['texture'].pop('url').split(',')[1]);(out/(f['key']+'-'+label+'-texture.png')).write_bytes(raw);r['texture']['sha256']=hashlib.sha256(raw).hexdigest()
     (out/(f['key']+'-'+label+'.json')).write_text(json.dumps(r,indent=2));return r
    async def wait_using():
     await page.wait_for_function("f=>{const r=__A5World.snapshot(),a=f.id==='alex'?r:f.id==='mira'?r.otherSim:r.population.residentsById[f.id].actor;const row=__A5World.stats().find(x=>x.id===f.id);return a.action?.id==='tv'&&a.action.phase==='using'&&(!f.seated||(row?row.contact?.weight===1:__LifeSimOutdoorSeatQA(f.id).progress>=.999))}",arg=f,timeout=90000)
    async def trace():
     await page.evaluate("""f=>{const initial=__LifeSimFurnitureVisualQA()[f.tvId];window.tvTrace={samples:0,walking:false,using:false,off:false,violations:[]};let live=true;window.stopTvTrace=()=>{live=false};function sample(){if(!live)return;const t=tvTrace,r=__A5World.snapshot(),a=f.id==='alex'?r:f.id==='mira'?r.otherSim:r.population.residentsById[f.id].actor,s=__LifeSimFurnitureVisualQA()[f.tvId];t.samples++;t.walking ||=a.action?.id==='tv'&&a.action.phase==='walking';t.using ||=a.action?.id==='tv'&&a.action.phase==='using';t.off ||=t.using&&!a.action;const on=s?.overlays?.find(o=>o.role==='tv-screen')?.visible;if(!s||s.modelId!==initial.modelId||s.modelMeshes!==1||s.fallbackEnabled||Boolean(on)!==(a.action?.id==='tv'&&a.action.phase==='using')){if(t.violations.length<8)t.violations.push({action:a.action,visual:s});}requestAnimationFrame(sample);}requestAnimationFrame(sample);}""",f)
    await boot();await trace();before=await observe('off');assert not before['enabled']
    await page.screenshot(path=str(out/(f['key']+'-off.png')))
    await page.locator('#pick-'+f['id']).tap();await page.locator('#pause-btn').tap();await wait_using()
    if not f['seated']:
     first_colour=(await observe('ordinary-first'))['colour'];await page.wait_for_timeout(3300)
     assert (await observe('ordinary-next'))['colour']!=first_colour,'ordinary broadcast colour did not advance'
    await page.locator('#pause-btn').tap();await page.wait_for_function('()=>__A5World.snapshot().paused')
    await page.wait_for_timeout(150);active=await observe('active')
    assert active['engine']=='2.24.1' and active['enabled'],active
    if f['seated']:assert active['texture'] and active['texture']['width']==512 and active['texture']['height']==312,active
    else:assert active['texture'] is None,active
    assert active['action']['targetInstanceId']==f['tvId'] and active['action'].get('watchSeatInstanceId')==f['seatId']
    assert active['facing']>.3 and len(active['front'])==4,active
    corners=active['corners'];assert corners[0][0]<corners[1][0] and corners[3][0]<corners[2][0] and corners[3][1]<corners[0][1] and corners[2][1]<corners[1][1],corners
    assert all(0<x<f['width'] and 0<y<f['height'] and z>0 for x,y,z in corners),corners
    assert not any(o['visible'] for o in active['other']['overlays'] if o['role']=='tv-screen')
    if active['rig']:
     assert active['rig']['visible'] and not active['rig']['fallback'] and not active['rig'].get('contactError'),active['rig']
     if f['seated']:
      c=active['rig']['contact'];assert c['targetId']==f['seatId'] and c['finite'] and c['support']['feasible'] and c['footChains']==2 and math.dist(c['contact'],c['target'])<.035,c
      assert all(x['residual']<.035 for x in c['feet']),c
      assert len(c['soles'])==2 and all(x['finite'] and -.01<=x['heelMin']<=.03 and -.01<=x['toeMin']<=.03 and abs(x['heelMin']-x['toeMin'])<.025 for x in c['soles']),c
    else:assert active['legacy'] and active['legacy']['meshes']>0 and len(active['legacy']['pose'])>=240,active['legacy']
    await page.screenshot(path=str(out/(f['key']+'-active.png')))
    if f['seated']:
     # The same gameplay Camera, framed on the occupied sofa, shows the real
     # viewer and television together; the preceding TV close view proves image.
     # The north-edge 90-degree fixture needs an interior side view;
     # its frontal sofa camera sits outside the house behind an opaque wall.
     view_yaw=270 if f['yaw']==90 else 270-f['yaw']
     assert await page.evaluate('x=>__LifeSimFocusObjectQA(x.id,x.yaw)',{'id':f['seatId'],'yaw':view_yaw})
     await page.wait_for_timeout(300);view_path=out/(f['key']+'-viewing.png');await page.screenshot(path=str(view_path))
     im=Image.open(view_path).convert('RGB');patch=im.crop((int(f['width']*.15),int(f['height']*.35),int(f['width']*.70),int(f['height']*.75)))
     assert sum(ImageStat.Stat(patch).var)>150,'viewer view is occluded or blank'
     await page.wait_for_timeout(700)
     assert await page.evaluate('f=>__LifeSimFocusObjectQA(f.tvId,270-f.yaw)',f)
     await page.wait_for_timeout(200)
    saved=await page.evaluate('key=>localStorage.getItem(key)',seed['key']);live=await page.evaluate('()=>JSON.stringify(__A5World.snapshot())');assert json.loads(saved)==json.loads(live)
    await page.wait_for_timeout(400);still=await observe('paused')
    assert still['action']==active['action'] and still['minutes']==active['minutes'] and still['texture']==active['texture'] and still['colour']==active['colour']
    poses=lambda r:r['rig']['pose'] if r['rig'] else r['legacy']['pose']
    p,q=poses(active),poses(still);assert len(p)==len(q) and max(abs(x-y) for x,y in zip(p,q))<.0001,'paused actual rig drift'
    assert await page.evaluate('key=>localStorage.getItem(key)',seed['key'])==saved
    first_trace=await page.evaluate('()=>{stopTvTrace();return tvTrace}');assert not first_trace['violations'] and first_trace['walking'] and first_trace['using'],first_trace
    await boot(True);await wait_using();await page.wait_for_timeout(150);restored=await observe('restored')
    assert restored['paused'] and restored['action']==active['action'] and restored['minutes']==active['minutes'] and restored['enabled'] and restored['item']==active['item'] and restored['credits']==active['credits']
    await page.screenshot(path=str(out/(f['key']+'-restored.png')));await trace()
    if f['exit']=='cancel':
     await page.locator('#pick-'+f['id']).tap();await page.locator('#plan-peek').tap()
     await page.locator('#queue-active button[aria-label^="Прервать текущее действие:"]').tap()
     if await page.locator('#queue-panel').is_visible():await page.locator('#queue-close').tap()
    await page.locator('#speed-btn').tap();await page.locator('#pause-btn').tap()
    await page.wait_for_function("f=>{const r=__A5World.snapshot(),a=f.id==='alex'?r:f.id==='mira'?r.otherSim:r.population.residentsById[f.id].actor;return !a.action&&!r.actionQueues.byResident[f.id].length&&!__LifeSimFurnitureVisualQA()[f.tvId].overlays.find(o=>o.role==='tv-screen').visible}",arg=f,timeout=90000)
    await page.locator('#pause-btn').tap();await page.wait_for_timeout(200);end=await observe('end');assert not end['enabled'] and end['item']==active['item'] and end['credits']==active['credits']
    second_trace=await page.evaluate('()=>{stopTvTrace();return tvTrace}');assert not second_trace['violations'],second_trace
    assert not errors,errors;await page.screenshot(path=str(out/(f['key']+'-end.png')))
    retail=None
    if f['seated'] and f['id']=='resident_3':
     button=lambda name:page.locator('[data-parcel-action="'+name+'"]')
     await page.locator('#home-open').tap();await page.locator('#home-furnish').tap()
     await button('group:owned').tap();await button('select:'+f['tvId']).tap();await button('move').tap();await button('auto').tap()
     pose=await page.evaluate("""async id=>{const {proposeFurnitureMove}=await import('/src/furniture-layout.js'),{getActor}=await import('/src/household.js'),{residentIdsForSimulation}=await import('/src/resident-activity-runtime.js');const r=__A5World.snapshot(),i=r.world.furniture.instances.find(i=>i.instanceId===id),opts={residents:residentIdsForSimulation(r).map(w=>getActor(r,w).position),construction:r.world.construction,outdoors:r.world.outdoors};return [[8.5,-2.5],[10.5,-2.5],[12,-2.5],[8.5,0],[10.5,0],[12,0],[8.5,2.5]].map(([x,z])=>({x,z,yaw:i.yaw})).find(p=>(p.x!==i.x||p.z!==i.z)&&[0,90].every(turn=>proposeFurnitureMove(r.world.furniture,id,{...p,yaw:(p.yaw+turn)%360},opts).ok))??null}""",f['tvId'])
     assert pose,'no legal native move/turn proposal'
     point=None
     for _ in range(12):
      point=await page.evaluate("""async p=>{const pc=await import('playcanvas'),app=pc.Application.getApplication(),c=app.root.findComponents('camera').find(c=>c.enabled&&c.entity.enabled),canvas=document.querySelector('#game-canvas'),rect=canvas.getBoundingClientRect(),s=c.worldToScreen(new pc.Vec3(p.x,0,p.z)),x=Math.round(rect.left+s.x),y=Math.round(rect.top+s.y);return {x,y,canvas:document.elementFromPoint(x,y)===canvas}}""",pose)
      if point['canvas']:break
      await button('zoom-out').tap();await page.evaluate('()=>new Promise(requestAnimationFrame)')
     assert point and point['canvas'],point
     await page.touchscreen.tap(point['x'],point['y']);assert await button('apply').is_enabled();await button('apply').tap()
     moved=await observe('retail-move');assert moved['visual']['modelId']==end['visual']['modelId'] and moved['credits']==end['credits'] and abs(moved['item']['x']-pose['x'])<.001 and abs(moved['item']['z']-pose['z'])<.001
     await button('group:owned').tap();await button('select:'+f['tvId']).tap();await button('rotate').tap();assert await button('apply').is_enabled();await button('apply').tap()
     rotated=await observe('retail-rotate');assert rotated['item']['yaw']==(moved['item']['yaw']+90)%360 and rotated['visual']['modelId']==end['visual']['modelId'] and rotated['credits']==end['credits']
     await button('group:owned').tap();await button('select:'+f['tvId']).tap();await button('store').tap()
     await page.wait_for_function("id=>__A5World.snapshot().world.furniture.instances.find(i=>i.instanceId===id).location==='storage'",arg=f['tvId'])
     stored=await page.evaluate('()=>__A5World.snapshot()');v=await page.evaluate('id=>__LifeSimFurnitureVisualQA()[id]??null',f['tvId']);assert not v or v['modelMeshes']==0
     assert stored['shop']['credits']==end['credits'] and len([i for i in stored['world']['furniture']['instances'] if i['instanceId']==f['tvId']])==1
     await button('group:storage').tap();card=page.locator('.furnish-storage-card').filter(has_text='№'+f['tvId']);await card.get_by_role('button',name='↩ Разместить',exact=True).tap();assert await button('apply').is_enabled();await button('apply').tap()
     await page.wait_for_function("id=>__LifeSimFurnitureVisualQA()[id]?.phase==='ready'",arg=f['tvId']);restored_item=await observe('retail-restore')
     assert restored_item['item']['purchasePriceCredits']==650 and restored_item['item']['itemDefinitionId']=='legacy.tv' and restored_item['credits']==end['credits']
     await button('exit').tap();await boot(True);cold=await observe('retail-cold');assert cold['item']==restored_item['item'] and cold['credits']==end['credits'] and not cold['enabled']
     await page.screenshot(path=str(out/(f['key']+'-retail-cold.png')));retail={'move':moved['item'],'rotated':rotated['item'],'restored':cold['item'],'credits':cold['credits'],'cold':True}
    reports.append({'key':f['key'],'yaw':f['yaw'],'exit':f['exit'],'reload':True,'pause':True,'screen':True,'retail':retail,'firstTrace':first_trace,'secondTrace':second_trace,'errors':errors})
    (out/'tv-report.json').write_text(json.dumps(reports,indent=2));video=page.video;await ctx.close();await video.save_as(str(out/(f['key']+'.webm')))
    print('TV_PASS',f['key'],flush=True)
  finally:await browser.close();server.shutdown()
 assert len(reports)==2
asyncio.run(asyncio.wait_for(main(),timeout=275))
