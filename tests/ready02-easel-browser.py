"""Bounded native painting journey, actual canvas, cold load and atomic result."""
import asyncio,base64,functools,hashlib,http.server,json,math,os,pathlib,threading
from playwright.async_api import async_playwright
P=pathlib.Path;game=P('game/site').resolve();out=P('evidence');out.mkdir(exist_ok=True)
seed=json.loads(P('easel-seed.json').read_text());actor=os.environ['EASEL_ACTOR'];fixtures=[f for f in seed['fixtures'] if f['id']==actor];assert len(fixtures)==2
def pose(r):return r['rig']['pose'] if r['rig'] else r['legacy']['pose']
def delta(a,b):return max(abs(x-y) for x,y in zip(a,b)) if len(a)==len(b) and a else 999
def standing(r):
 if r['feet']:
  points=[f['position'] for f in r['feet']];assert len(points)==2 and all(p and all(math.isfinite(v) for v in p) for p in points),points
  assert abs(points[0][1]-points[1][1])<.04 and max(p[1] for p in points)<.20,'painting retained a lifted walking foot: '+str(points)
def oriented(plane):
 assert plane['facing']>.2,plane
 face=plane['face'];assert len(face)==4,face
 corners=[min(face,key=lambda p:(p['uv'][0]-u)**2+(p['uv'][1]-v)**2)['screen'] for u,v in [(0,1),(1,1),(1,0),(0,0)]]
 assert corners[0][0]<corners[1][0] and corners[3][0]<corners[2][0] and corners[3][1]<corners[0][1] and corners[2][1]<corners[1][1],corners
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(game)));threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/?furniture=qa&garden-start-paused=1';reports=[]
 async with async_playwright() as pw:
  browser=await (pw.chromium.launch(executable_path=os.environ['LOCAL_CHROMIUM'],args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']) if os.environ.get('LOCAL_CHROMIUM') else pw.webkit.launch())
  try:
   for f in fixtures:
    print('EASEL_START',f['key'],flush=True);errors=[];ctx=await browser.new_context(viewport={'width':f['width'],'height':f['height']},has_touch=True,is_mobile=True,device_scale_factor=1,service_workers='block',record_video_dir=str(out/'video'),record_video_size={'width':f['width'],'height':f['height']})
    await ctx.add_init_script(script='const s='+json.dumps({'root':f['root'],'key':seed['key'],'tour':seed['tour']})+';if(location.protocol==="http:"){if(!localStorage.getItem(s.key))localStorage.setItem(s.key,JSON.stringify(s.root));localStorage.setItem(s.tour,"done");}')
    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    async def boot(cold=False):
     if cold:await page.goto('about:blank');await page.goto(url,wait_until='domcontentloaded',timeout=60000)
     else:await page.goto(url,wait_until='domcontentloaded',timeout=60000)
     await page.locator('#loading').wait_for(state='hidden',timeout=90000)
     await page.wait_for_function("()=>window.__A5World?.stats().length===2&&__A5World.stats().every(r=>r.status==='ready'&&r.visible&&!r.fallback)",timeout=90000)
     await page.wait_for_function("f=>__LifeSimFurnitureVisualQA()[f.easelId]?.phase==='ready'",arg=f,timeout=30000)
     await page.evaluate("async f=>{window.easelObserve=(await import('/qa/ready02-easel-observer.js')).observe}",f)
     assert await page.evaluate('f=>__LifeSimFocusObjectQA(f.easelId,205-f.yaw)',f)
     await page.wait_for_timeout(300)
    async def observe(label):
     r=await page.evaluate('f=>easelObserve(f)',f)
     for key,t in [('canvas',r['surface']['texture'])]+[(str(i),a['texture']) for i,a in enumerate(r['art'])]:
      if t:
       raw=base64.b64decode(t.pop('url').split(',')[1]);(out/(f['key']+'-'+label+'-'+key+'.png')).write_bytes(raw);t['sha256']=hashlib.sha256(raw).hexdigest()
     (out/(f['key']+'-'+label+'.json')).write_text(json.dumps(r,indent=2));return r
    async def trace():
     await page.evaluate("""f=>{const initial=__LifeSimFurnitureVisualQA()[f.easelId];window.easelTrace={samples:0,walking:0,using:0,moved:0,violations:[]};let live=true;window.stopEaselTrace=()=>live=false;function sample(){if(!live)return;const t=easelTrace,r=__A5World.snapshot(),a=f.id==='alex'?r:f.id==='mira'?r.otherSim:r.population.residentsById[f.id].actor,s=__LifeSimFurnitureVisualQA()[f.easelId];t.samples++;t.walking+=a.action?.id==='paint'&&a.action.phase==='walking'?1:0;t.using+=a.action?.id==='paint'&&a.action.phase==='using'?1:0;t.moved+=Math.hypot(a.position.x-f.start.x,a.position.z-f.start.z)>.1?1:0;const on=s?.overlays.find(o=>o.role==='paint-canvas')?.visible;if(!s||s.modelId!==initial.modelId||s.modelMeshes!==1||s.fallbackEnabled||Boolean(on)!==(a.action?.id==='paint'&&a.action.phase==='using')){if(t.violations.length<8)t.violations.push({action:a.action,visual:s});}requestAnimationFrame(sample);}requestAnimationFrame(sample);}""",f)
    try:
     await boot();await trace();before=await observe('blank');assert not before['surface']['enabled'] and not before['works']
     await page.screenshot(path=str(out/(f['key']+'-blank.png')))
     await page.locator('#pick-'+f['id']).tap();await page.locator('#pause-btn').tap()
     await page.wait_for_function("f=>{const r=__A5World.snapshot(),a=f.id==='alex'?r:f.id==='mira'?r.otherSim:r.population.residentsById[f.id].actor;return a.action?.id==='paint'&&a.action.phase==='using'&&a.action.elapsed>3}",arg=f,timeout=90000)
     await page.wait_for_timeout(600);moving=await observe('moving');await page.wait_for_timeout(650);moved=await observe('moved');assert delta(pose(moving),pose(moved))>.001,'painting skeleton does not move'
     await page.locator('#pause-btn').tap();await page.wait_for_timeout(200);active=await observe('active');await page.screenshot(path=str(out/(f['key']+'-active.png')))
     assert active['engine']=='2.24.1' and active['surface']['enabled'] and active['surface']['texture']['colors']>90 and len(active['brushes'])==1,active
     assert active['credits']==before['credits']-20 and not active['works'] and not any(w for _,w in active['otherWorks'])
     oriented(active['surface']['plane']);assert active['action']['targetInstanceId']==f['easelId']
     standing(active)
     saved=await page.evaluate('key=>localStorage.getItem(key)',seed['key']);assert json.loads(saved)==await page.evaluate('()=>__A5World.snapshot()')
     await page.wait_for_timeout(400);still=await observe('paused');assert still['action']==active['action'] and still['session']==active['session'] and still['minutes']==active['minutes'] and still['surface']['texture']==active['surface']['texture'] and delta(pose(still),pose(active))<.0001 and still['brushes']==active['brushes'],'paused painting drift'
     first=await page.evaluate('()=>{stopEaselTrace();return easelTrace}');assert not first['violations'] and first['walking'] and first['using'] and first['moved'],first
     await boot(True);restored=await observe('unfinished-cold');await page.screenshot(path=str(out/(f['key']+'-unfinished-cold.png')))
     assert restored['paused'] and restored['action']==active['action'] and restored['session']==active['session'] and restored['item']==active['item'] and restored['credits']==active['credits'] and restored['surface']['texture']==active['surface']['texture']
     # Base idle clip phase is not a save field. Restore the owned painting
     # gesture/prop and native facing, then prove this cold pose stays frozen.
     assert len(restored['brushes'])==1 and restored['brushes'][0]['position'][1]>1 and all(math.isfinite(x) for x in pose(restored)),'cold paused brush/pose not restored'
     standing(restored)
     assert math.cos(math.radians(restored['facingFrame']['yaw']+f['yaw']))>.999,'cold painter faces away'
     await page.wait_for_timeout(350);cold_still=await observe('unfinished-cold-still');assert delta(pose(cold_still),pose(restored))<.0001 and cold_still['brushes']==restored['brushes'] and cold_still['action']==restored['action'],'cold paused pose drift'
     oriented(restored['surface']['plane']);await trace()
     if f['exit']=='cancel':
      await page.locator('#pick-'+f['id']).tap();await page.locator('#plan-peek').tap();await page.locator('#queue-active button[aria-label^="Прервать текущее действие:"]').tap()
      if await page.locator('#queue-panel').is_visible():await page.locator('#queue-close').tap()
     await page.locator('#speed-btn').tap();await page.locator('#pause-btn').tap()
     await page.wait_for_function("f=>{const r=__A5World.snapshot(),a=f.id==='alex'?r:f.id==='mira'?r.otherSim:r.population.residentsById[f.id].actor;return !a.action&&!r.actionQueues.byResident[f.id].length&&!__LifeSimFurnitureVisualQA()[f.easelId].overlays.find(o=>o.role==='paint-canvas').visible}",arg=f,timeout=90000)
     await page.locator('#pause-btn').tap();await page.wait_for_timeout(200)
     # Widen the existing gameplay camera so the separate finished framed
     # canvas and its source easel fit together. Synthetic camera framing only;
     # mobile WebKit has no mouse.wheel API. Native action taps stay trusted.
     if f['exit']=='complete':
      await page.evaluate("()=>document.querySelector('#game-canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:320,cancelable:true}))");await page.wait_for_timeout(200)
     end=await observe('end');await page.screenshot(path=str(out/(f['key']+'-end.png')))
     assert end['market']['byResident'][f['id']]['active'] is None
     assert end['item']==active['item'] and end['credits']==active['credits'] and not end['surface']['enabled'] and not end['brushes'] and len(end['works'])==(1 if f['exit']=='complete' else 0) and not any(w for _,w in end['otherWorks'])
     if end['works']:
      w=end['works'][0];assert w['ownerId']==f['id'] and w['easelInstanceId']==f['easelId'] and w['contentId']==active['action']['contentId'] and w['id']=='work:'+active['session']['sessionId'] and w['seed']==active['expectedSeed']
      assert end['art'][0]['visible'] and end['art'][0]['texture']['colors']>90;oriented(end['art'][0]['plane'])
     second=await page.evaluate('()=>{stopEaselTrace();return easelTrace}');assert not second['violations'],second
     await boot(True);cold=await observe('finished-cold');assert cold['works']==end['works'] and cold['item']==end['item'] and cold['credits']==end['credits'] and cold['market']==end['market'] and not cold['surface']['enabled'] and not cold['brushes']
     if end['art']:assert cold['art'][0]['texture']==end['art'][0]['texture'] and cold['art'][0]['visible']
     if f['exit']=='complete':
      await page.evaluate("()=>document.querySelector('#game-canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:320,cancelable:true}))");await page.wait_for_timeout(200);await page.screenshot(path=str(out/(f['key']+'-finished-cold.png')))
     assert not errors,errors;reports.append({'key':f['key'],'yaw':f['yaw'],'exit':f['exit'],'first':first,'second':second,'works':len(cold['works']),'errors':errors});(out/'easel-report.json').write_text(json.dumps(reports,indent=2));print('EASEL_PASS',f['key'],flush=True)
    except Exception:
     (out/'failure.json').write_text(json.dumps({'fixture':f['key'],'errors':errors,'snapshot':await page.evaluate('()=>window.__A5World?.snapshot()')},indent=2));await page.screenshot(path=str(out/'failure.png'));raise
    finally:
     video=page.video;await ctx.close();await video.save_as(str(out/(f['key']+'.webm')))
  finally:await browser.close();server.shutdown()
 assert len(reports)==2
asyncio.run(asyncio.wait_for(main(),timeout=275))
