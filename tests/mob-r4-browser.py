"""Exact assembled game, opt-in independent runtime. No mocks of simulation or 3D.
Lifecycle commands use the QA-only real persistence/reload hook; not public registry UI.
"""
import asyncio, json, pathlib, threading, functools, http.server, time
from playwright.async_api import async_playwright
P=pathlib.Path
seed=json.loads(P('seed.json').read_text())
out=P('evidence')
out.mkdir(exist_ok=True)
game=P('game/site').resolve()

async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(game)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/?mob=qa&furniture=qa&garden-start-paused=1'
 errors=[];notes=[];evidence=[]
 key=seed['key'];bound=key+'.mob-r4-qa';raw=seed['raw'];cas=seed['ids']
 async with async_playwright() as pw:
  browser=await pw.webkit.launch()
  ctx=await browser.new_context(viewport={'width':320,'height':568},device_scale_factor=1,has_touch=True,is_mobile=True,service_workers='block')
  await ctx.add_init_script(script="const s="+json.dumps(seed)+";if(localStorage.getItem(s.key)===null)localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done');")
  page=await ctx.new_page()
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('console',lambda m:notes.append(m.text[:1000]) if m.type in ('error','warning') and len(notes)<100 else None)
  async def storage():
   return await page.evaluate("(keys)=>keys.map(k=>localStorage.getItem(k))",[key,bound])
  async def ready(expected,label):
   started=time.monotonic()
   await page.locator('#loading').wait_for(state='hidden',timeout=90000)
   await page.wait_for_function("()=>window.__LifeSimMOBR4QA?.status().ready===true",timeout=15000)
   state=await page.evaluate("()=>__LifeSimMOBR4QA.status()")
   assert state['ready'] and not state['locked'] and state['paused'],state
   assert sorted(state['residents'])==sorted(expected),state
   assert sorted(r['id'] for r in state['scene'])==sorted(expected),state
   assert state['legacyVisuals']=={'alex':'alex' in expected,'mira':'mira' in expected},state
   assert state['selected'] in expected,state
   await page.wait_for_function("""ids=>{const b=[...document.querySelectorAll('#dashboard .resident-switch button')].filter(e=>e.getClientRects().length>0);return b.length===ids.length&&ids.every(id=>b.some(e=>e.id==='pick-'+id))}""",arg=expected)
   target_cas=[i for i in cas if i in expected]
   assert target_cas,expected
   await page.wait_for_function("""ids=>{const r=window.__A5World?.stats();return r?.length===ids.length&&ids.every(id=>r.some(x=>x.id===id&&x.status==='ready'&&x.bones===104&&x.visible&&!x.fallback))&&__A5World.distinctBones()===104*ids.length}""",arg=target_cas,timeout=60000)
   statuses={r['id']:r['status'] for r in state['directory']}
   for i in ['alex','mira',*cas]:
    assert statuses[i]==('resident' if i in expected else 'unhoused'),statuses
   for i in expected:
    await page.locator('#pick-'+i).tap()
    await page.wait_for_function("id=>__LifeSimMOBR4QA.status().selected===id",arg=i)
   assert await page.evaluate("()=>__LifeSimMOBR4QA.save()") is True
   source,candidate=await storage()
   assert source==raw and candidate, 'source altered or candidate missing'
   assert await page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"),'horizontal overflow'
   row={'label':label,'residents':expected,'scene':state['scene'],'originalVisuals':state['legacyVisuals'],'casRigs':target_cas,'minutes':state['minutes'],'candidateBytes':len(candidate.encode()),'elapsedMs':round((time.monotonic()-started)*1000)}
   evidence.append(row);print('MOB_R4_READY '+json.dumps(row),flush=True)
   await page.screenshot(path=str(out/('mob-r4-'+label+'.png')))
  async def transfer(kind,id,expected,label):
   # Real hook commits and reloads; observe actual new document rather than
   # assuming returned root is installed. No synthetic entity or fixture edit.
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    result=await page.evaluate("cmd=>__LifeSimMOBR4QA.residence(cmd)",{'type':kind,'id':id,'confirmed':True})
    assert result.get('ok'),result
   await ready(expected,label)
  try:
   await page.goto(url,wait_until='domcontentloaded',timeout=60000)
   await ready(['alex','mira',*cas],'four')
   await transfer('move-out','alex',['mira',*cas],'three')
   await transfer('move-out','mira',cas,'two-no-originals')
   await transfer('move-out',cas[1],[cas[0]],'one-no-originals')
   original,before=await storage()
   denied=await page.evaluate("id=>__LifeSimMOBR4QA.residence({type:'move-out',id,confirmed:true})",cas[0])
   assert denied=={'ok':False,'reason':'last-resident'} or (not denied.get('ok') and denied.get('reason')=='last-resident'),denied
   assert await storage()==[original,before],'refused transaction changed storage'
   # Native frame loop really advances time with no Alex or Mira and returns
   # to pause through the existing touch controls.
   t=await page.evaluate("()=>__LifeSimMOBR4QA.status().minutes")
   await page.locator('#pause-btn').tap()
   await page.wait_for_function("t=>__LifeSimMOBR4QA.status().minutes>t",arg=t,timeout=15000)
   await page.locator('#pause-btn').tap()
   await page.wait_for_function("()=>__LifeSimMOBR4QA.status().paused")
   stopped=await page.evaluate("()=>__LifeSimMOBR4QA.status().minutes")
   await page.wait_for_timeout(600)
   assert await page.evaluate("()=>__LifeSimMOBR4QA.status().minutes")==stopped
   assert await page.evaluate("()=>__LifeSimMOBR4QA.save()") is True
   await page.reload(wait_until='domcontentloaded')
   await ready([cas[0]],'one-reloaded')
   assert await page.evaluate("()=>__LifeSimMOBR4QA.status().minutes")==stopped
   await transfer('readmit',cas[1],cas,'two-returned')
   await transfer('readmit','mira',['mira',*cas],'three-returned')
   await transfer('readmit','alex',['alex','mira',*cas],'four-returned')
   assert not errors,errors
   result={'status':'PASS','engine':'webkit','physicalDevice':False,'sourceUnchanged':True,'lastResidentRefused':True,'nativeTickAndReload':True,'cases':evidence}
   (out/'mob-r4-result.json').write_text(json.dumps(result,indent=2))
   print('MOB_R4_PASS',flush=True)
  except Exception:
   print('MOB_R4_FAILURE '+json.dumps({'cases':evidence,'pageErrors':errors,'console':notes}),flush=True)
   try:
    print('MOB_R4_DIAGNOSTIC',await page.locator('#loading').inner_text(timeout=3000),flush=True)
    await page.screenshot(path=str(out/'mob-r4-failure.png'),timeout=5000)
   except Exception: pass
   (out/'mob-r4-failure.json').write_text(json.dumps({'cases':evidence,'pageErrors':errors,'console':notes},indent=2))
   raise
  finally:
   await ctx.close();await browser.close();server.shutdown()

asyncio.run(asyncio.wait_for(main(),timeout=420))
