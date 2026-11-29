"""Targeted real game: two library admissions, native save and actual world rendering.
No asset regeneration or full regression. WebKit is primary.
"""
import asyncio, json, pathlib, threading, functools, http.server, hashlib, sys
from playwright.async_api import async_playwright
P=pathlib.Path;game=P('game').resolve();out=P('evidence');seed=json.loads(P('seed.json').read_text());engine=sys.argv[1]
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(game)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/?cas=preview&furniture=qa&garden-start-paused=1'
 errors=[]
 async with async_playwright() as pw:
  browser=await (pw.webkit.launch() if engine=='webkit' else pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']))
  try:
   async def fresh(root):
    ctx=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True,service_workers='block')
    await ctx.add_init_script(script="const s="+json.dumps({'root':root,'key':seed['key'],'tour':seed['tour']})+";if(!localStorage.getItem(s.key))localStorage.setItem(s.key,JSON.stringify(s.root));localStorage.setItem(s.tour,'done');")
    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    await page.goto(url,wait_until='domcontentloaded',timeout=60000);await page.locator('#loading').wait_for(state='hidden',timeout=90000)
    return ctx,page
   async def editor(page):
    await page.locator('#view-toggle').tap();await page.locator('#menu-cas-create-btn').tap();await page.locator('#cas-create-dialog[open]').wait_for()
   async def rows(page,n):
    await page.wait_for_function("(n)=>window.__A5World?.stats().length===n&&__A5World.stats().every(r=>r.status==='ready'&&r.bones===104&&r.visible&&!r.fallback)&&__A5World.distinctBones()===104*n",arg=n,timeout=150000)
    return await page.evaluate("()=>__A5World.stats()")
   ctx,page=await fresh(seed['root'])
   assert await page.locator('#dashboard .resident-switch button').count()==2
   for i,id in enumerate(seed['ids'][:2]):
    await editor(page)
    async with page.expect_navigation(wait_until='domcontentloaded',timeout=120000):
     await page.locator('#cas-admit-'+id).tap()
    await page.locator('#loading').wait_for(state='hidden',timeout=90000)
    actual=await rows(page,i+1)
    root=await page.evaluate("()=>__A5World.snapshot()")
    profile=seed['profiles'][i];entry=root['population']['residentsById'][id]
    assert entry['id']==id and entry['identity']==profile['identity'] and entry['appearance']==profile['appearance'] and entry['actor']['personality']==profile['personality'],entry
    assert id not in root['characterLibrary']['profilesById']
    assert root['lifeAspirations']['byResident'][id]['definitionId']==profile['aspirationId']
    assert id in root['socialGraph']['persons'] and id in root['careerSystem']['byResident'] and id in root['actionQueues']['byResident']
    assert next(r for r in actual if r['id']==id)['recipe']==profile['appearance']
    await page.locator('#pick-'+id).tap();await page.screenshot(path=str(out/('admitted-'+id+'.png')))
    assert await page.locator('#dashboard .resident-switch button').count()==i+3
   await editor(page);assert await page.locator('#cas-admit-'+seed['ids'][2]).is_disabled()
   snapshot=await page.evaluate("()=>__A5World.snapshot()")
   assert seed['ids'][2] in snapshot['characterLibrary']['profilesById']
   assert len(snapshot['population']['residentsById'])==2
   # Notices are required in served output; read actual bytes and compare release manifest.
   manifest=json.loads((game/'a5-preview/RELEASE-MANIFEST.json').read_text())['files']
   lic=[n for n in manifest if n.startswith('licenses/')]
   assert len(lic)==6 and 'licenses/Meshy-Service-Assets-NOTICE.txt' in lic
   for name in lic:
    res=await page.request.get(url.split('/?')[0]+'/a5-preview/'+name);raw=await res.body()
    assert res.ok and hashlib.sha256(raw).hexdigest()==manifest[name]['sha256'],name
   await ctx.close()
   # Isolated fresh browser context with the actual saved admissions and exact native move queue.
   id=seed['movement']['id'];snapshot['actionQueues']['byResident'][id]=seed['movement']['queue']
   ctx,page=await fresh(snapshot);initial=await rows(page,2);start=next(r for r in initial if r['id']==id)
   await page.locator('#pick-'+id).tap();await page.locator('#pause-btn').tap()
   moved=animated=walking=False
   for i in range(160):
    r=await page.evaluate("(id)=>__A5World.stats().find(r=>r.id===id)",id)
    moved |= abs(r['position'][0]-start['position'][0])+abs(r['position'][2]-start['position'][2])>.03
    walking |= r['mode']=='Toyxyz_Walk_forwards' and r['visible'] and not r['fallback']
    animated |= r['pose']!=start['pose']
    if moved and walking and animated:break
    await page.wait_for_timeout(150)
   assert moved and walking and animated,(moved,walking,animated)
   await page.screenshot(path=str(out/'world-walking.png'))
   assert not errors,errors
   result={'status':'PASS','engine':engine,'ids':seed['ids'][:2],'distinctBones':208,'admissionReloadExact':True,'fullHouseBlocked':True,'notices':lic,'nativeMove':True}
   (out/'a5f1-world.json').write_text(json.dumps(result,indent=2));print(json.dumps(result),flush=True)
   await ctx.close()
  finally:await browser.close();server.shutdown()
asyncio.run(asyncio.wait_for(main(),timeout=480))
