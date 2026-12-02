import asyncio,json,math,pathlib,subprocess
from playwright.async_api import async_playwright
ROOT=pathlib.Path('artifacts/cas-studio');ROOT.mkdir(parents=True,exist_ok=True)
URL='http://127.0.0.1:8765/cas-studio-r1.html'
async def main():
 async with async_playwright() as p:
  browser=await p.webkit.launch(timeout=30000)
  results=[]
  for sex,w,h in [('female',390,844),('male',320,568)]:
   ctx=await browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
   await ctx.add_init_script("localStorage.setItem('lifesim.room01.v1','studio-test-sentinel')")
   page=await ctx.new_page();errors=[];http=[]
   page.on('pageerror',lambda e: errors.append(str(e)))
   page.on('response',lambda r:http.append(r.url) if r.status>=400 else None)
   try:
    await page.goto(URL+'?sex='+sex,wait_until='domcontentloaded')
    await page.wait_for_function("()=>{const s=window.studioEvidence?.state();return s&&(s.ready||s.failed)}",timeout=155000)
    first=await page.evaluate("()=>studioEvidence.state()")
    assert first['ready'] and not first['failed'],('native host readiness', {k:v for k,v in first.items() if k not in ('rows','frames')})
    assert len(first['hostSlots'])==3 and all(not x['enabled'] and not x['render'] for x in first['hostSlots']),first['hostSlots']
    assert first['bones']==104 and first['bounds'] and first['rows'][0]['visible'] and not first['rows'][0]['fallback'],first
    await page.screenshot(path=str(ROOT/(sex+'-full.png')))
    samples=[]
    for i in range(8):
     samples.append(await page.evaluate("()=>studioEvidence.joints()"));await page.wait_for_timeout(200)
    changed=[k for k in samples[0] if all(k in s for s in samples) and any(sum((a-b)**2 for a,b in zip(samples[0][k],s[k]))>1e-7 for s in samples[1:]) and not any(x in k.lower() for x in ('root','hips','pelvis'))]
    assert len(changed)>=2,('native idle motion',changed,len(samples[0]))
    await page.locator('#zoom').tap();await page.screenshot(path=str(ROOT/(sex+'-face.png')))
    assert (await page.evaluate("()=>studioEvidence.state().focus"))=='face'
    await page.locator('#zoom').tap();await page.locator('#back').tap();await page.screenshot(path=str(ROOT/(sex+'-back.png')))
    assert (await page.evaluate("()=>studioEvidence.state().yaw"))==180
    await page.locator('#front').tap()
    geom=await page.evaluate("""()=>({scroll:document.documentElement.scrollHeight,viewport:innerHeight,width:document.documentElement.scrollWidth,w:innerWidth,stage:document.querySelector('#stage').getBoundingClientRect().height,buttons:[...document.querySelectorAll('header button,#chapters button,#next,.camera-controls button')].map(e=>[e.id||e.textContent,e.getBoundingClientRect().width,e.getBoundingClientRect().height,e.getBoundingClientRect().bottom])})""")
    assert geom['scroll']<=geom['viewport']+1 and geom['width']<=geom['w']+1 and geom['stage']>180,geom
    assert all(x[1]>=44 and x[2]>=44 and x[3]<=h+1 for x in geom['buttons']),geom
    old=first['appearance']['base']['outfitId'];target='female_casualsuit02' if sex=='female' else 'male_worksuit01'
    await page.locator('[data-value="'+target+'"]').tap()
    await page.wait_for_function("(target)=>studioEvidence.state().ready&&studioEvidence.state().appearance.base.outfitId===target",arg=target,timeout=150000)
    assert (await page.evaluate("()=>studioEvidence.state().bones"))==104
    await page.screenshot(path=str(ROOT/(sex+'-outfit.png')))
    await page.get_by_role('button',name='Волосы',exact=True).tap()
    hair='short02' if sex=='female' else 'afro01'
    await page.locator('[data-value="'+hair+'"]').tap()
    await page.wait_for_function("(hair)=>studioEvidence.state().ready&&studioEvidence.state().appearance.slots.hair.model===hair",arg=hair,timeout=150000)
    assert await page.evaluate("()=>studioEvidence.invalid()") is False
    await page.get_by_role('button',name='Основа',exact=True).tap();await page.locator('#firstName').fill('Леон');await page.locator('#lastName').fill('Смирнов');await page.locator('#lastName').evaluate('e=>e.blur()')
    await page.get_by_role('button',name='Характер',exact=True).tap()
    await page.get_by_role('button',name='Обзор',exact=True).tap();await page.locator('#next').tap()
    assert await page.evaluate("()=>localStorage.getItem('lifesim.room01.v1')")=='studio-test-sentinel'
    if sex=='female':
     await page.set_viewport_size({'width':844,'height':390})
     await page.wait_for_timeout(300);await page.screenshot(path=str(ROOT/'landscape.png'))
     assert await page.evaluate("()=>document.documentElement.scrollHeight<=innerHeight+1&&document.querySelector('#next').getBoundingClientRect().bottom<=innerHeight+1")
    assert not errors and not http,(errors,http)
    final=await page.evaluate("()=>studioEvidence.state()");cleanup=await page.evaluate("()=>studioEvidence.dispose()")
    assert cleanup=={'rows':0,'bones':0},cleanup
    results.append({'sex':sex,'first':first,'final':final,'movedJoints':changed,'geometry':geom,'cleanup':cleanup})
    print('STUDIO_PASS',sex,first['readyMs'],len(changed),flush=True)
   except Exception:
    print('STUDIO_FAILURE',sex,errors,http,await page.evaluate("()=>window.studioEvidence?.state()"),flush=True)
    await page.screenshot(path=str(ROOT/(sex+'-failure.png')));raise
   finally:await ctx.close()
  await browser.close()
  (ROOT/'result.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
asyncio.run(main())
