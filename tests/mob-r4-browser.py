"""Exact assembled game, opt-in independent runtime. No mocks of simulation or 3D.
Lifecycle commands use the real CAS registry touch controls and guarded persistence.
QA-only read observations verify scene, clock and durable storage.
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
  cancel_dialog=False
  async def answer_dialog(d):
   if cancel_dialog: await d.dismiss()
   else: await d.accept()
  page.on('dialog',answer_dialog)
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('console',lambda m:notes.append(m.text[:1000]) if m.type in ('error','warning') and len(notes)<100 else None)
  async def storage():
   return await page.evaluate("(keys)=>keys.map(k=>localStorage.getItem(k))",[key,bound])
  async def ready(expected,label,reset=False,neighbors=()):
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
   target_cas=[i for i in expected if i not in ('alex','mira')]
   if target_cas: await page.wait_for_function("""ids=>{const r=window.__A5World?.stats();return r?.length===ids.length&&ids.every(id=>r.some(x=>x.id===id&&x.status==='ready'&&x.bones===104&&x.visible&&!x.fallback))&&__A5World.distinctBones()===104*ids.length}""",arg=target_cas,timeout=60000)
   statuses={r['id']:r['status'] for r in state['directory']}
   for i in (expected if reset else ['alex','mira',*cas]):
    assert statuses[i]==('resident' if i in expected else 'neighbor' if i in neighbors else 'unhoused'),statuses
   if reset: assert set(statuses)==set(expected),statuses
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
  async def registry():
   await page.locator('#view-toggle').tap()
   await page.locator('#menu-cas-create-btn').tap()
   await page.locator('#cas-create-dialog[open]').wait_for()
  async def close_registry():
   await page.locator('#cas-create-dialog .cas-head button').tap()
   await page.locator('#cas-create-dialog').wait_for(state='hidden')
  async def transfer(kind,id,expected,label):
   await registry()
   await page.locator('#cas-registry-filter').select_option('resident' if kind=='move-out' else 'unhoused')
   control=page.locator(('#cas-evict-' if kind=='move-out' else '#cas-readmit-')+id)
   assert await control.is_enabled()
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    await control.tap()
   await ready(expected,label)
  try:
   await page.goto(url,wait_until='domcontentloaded',timeout=60000)
   await ready(['alex','mira',*cas],'four')
   await registry()
   assert await page.locator('.cas-registry-list .cas-list-row').count()==20
   await page.locator('#cas-registry-next').tap()
   assert await page.locator('.cas-registry-list .cas-list-row').count()==6
   await page.locator('#cas-registry-filter').select_option('unassigned')
   assert await page.locator('.cas-registry-list .cas-list-row').count()==20
   assert await page.locator('#cas-admit-'+seed['drafts'][0]).is_disabled()
   await page.locator('#cas-registry-search').fill('Библиотека 22')
   assert await page.locator('.cas-registry-list .cas-list-row').count()==1
   source,before=await storage();cancel_dialog=True
   await page.locator('#cas-delete-'+seed['drafts'][-1]).tap();cancel_dialog=False
   assert await storage()==[source,before]
   await page.locator('#cas-delete-'+seed['drafts'][-1]).tap()
   assert await page.locator('.cas-registry-list .cas-list-row').count()==0
   assert seed['drafts'][-1] not in await page.evaluate('()=>__LifeSimMOBR4QA.status().directory.map(r=>r.id)')
   await page.screenshot(path=str(out/'mob-r4-registry-filter.png'))
   await close_registry()
   await transfer('move-out','alex',['mira',*cas],'three')
   await transfer('move-out','mira',cas,'two-no-originals')
   await transfer('move-out',cas[1],[cas[0]],'one-no-originals')
   await registry()
   await page.locator('#cas-registry-filter').select_option('resident')
   assert await page.locator('#cas-evict-'+cas[0]).is_disabled()
   await close_registry()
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
   _,backup=await storage()
   await transfer('readmit',cas[1],cas,'two-returned')
   await transfer('readmit','mira',['mira',*cas],'three-returned')
   await transfer('readmit','alex',['alex','mira',*cas],'four-returned')
   await page.locator('#view-toggle').tap()
   await page.locator('#backup-file').set_input_files({'name':'mob-r4-backup.json','mimeType':'application/json','buffer':backup.encode()})
   await page.locator('#backup-review[open]').wait_for()
   assert 'Жителей: 1' in await page.locator('#backup-incoming').inner_text()
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    await page.locator('#backup-apply').tap()
   await ready([cas[0]],'backup-restored')
   await registry()
   await page.locator('#cas-registry-filter').select_option('unassigned')
   draft_id=seed['drafts'][0]
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    await page.locator('#cas-admit-'+draft_id).tap()
   await ready([cas[0],draft_id],'first-admission')
   assert await page.evaluate('id=>__LifeSimMOBR4QA.status().directory.find(r=>r.id===id).status',draft_id)=='resident'
   await registry()
   await page.locator('#cas-registry-filter').select_option('resident')
   await page.locator('#cas-registry-group').select_option('family')
   assert await page.locator('.cas-registry-group').count()>=1
   await page.locator('#cas-profile-'+draft_id).tap()
   assert 'Личность' in await page.locator('.cas-registry-profile').inner_text()
   assert 'Цель:' in await page.locator('.cas-registry-profile').inner_text()
   await page.locator('#cas-back').tap()
   assert await page.locator('#cas-registry-filter').input_value()=='resident'
   assert await page.locator('#cas-registry-group').input_value()=='family'
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    await page.locator('#cas-separate-'+draft_id).tap()
   await ready([cas[0]],'new-cas-neighbor')
   neighbor=await page.evaluate('id=>__LifeSimMOBR4QA.status().directory.find(r=>r.id===id)',draft_id)
   assert neighbor['status']=='neighbor' and neighbor['dwellingId']
   await registry()
   await page.locator('#cas-registry-filter').select_option('neighbor')
   await page.locator('#cas-profile-'+draft_id).tap()
   assert 'Ограниченная фоновая жизнь' in await page.locator('.cas-registry-profile').inner_text()
   await page.locator('#cas-back').tap()
   await page.screenshot(path=str(out/'mob-r5-neighbor.png'))
   await page.locator('#cas-registry-filter').select_option('unhoused')
   await page.locator('#cas-destination-mira').select_option(neighbor['dwellingId'])
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    await page.locator('#cas-join-mira').tap()
   await ready([cas[0]],'neighbor-joined',neighbors=['mira'])
   # Wait for an actual game-hour boundary through the native touch clock.
   remote_before=await page.evaluate('id=>__A5World.snapshot().people[id].actor',draft_id)
   dormant_before=await page.evaluate('()=>__A5World.snapshot().people.alex.actor')
   target=(int((await page.evaluate('()=>__LifeSimMOBR4QA.status().minutes'))//60)+1)*60
   await page.locator('#pause-btn').tap()
   await page.wait_for_function('t=>__LifeSimMOBR4QA.status().minutes>=t+0.3',arg=target,timeout=45000)
   await page.locator('#pause-btn').tap()
   await page.wait_for_function('()=>__LifeSimMOBR4QA.status().paused')
   remote_after=await page.evaluate('id=>__A5World.snapshot().people[id].actor',draft_id)
   assert remote_after['minutes']==target and remote_after['minutes']>remote_before['minutes'],remote_after
   assert remote_after['needs']==remote_before['needs'] and remote_after['mind']['memories']==remote_before['mind']['memories']
   assert await page.evaluate('()=>__A5World.snapshot().people.alex.actor')==dormant_before
   assert await page.evaluate('()=>__LifeSimMOBR4QA.save()') is True
   await page.reload(wait_until='domcontentloaded')
   await ready([cas[0]],'neighbor-background-reloaded',neighbors=['mira'])
   assert await page.evaluate('id=>__A5World.snapshot().people[id].actor',draft_id)==remote_after
   await registry()
   await page.locator('#cas-registry-filter').select_option('neighbor')
   assert await page.locator('.cas-registry-list .cas-list-row').count()==2
   original,before=await storage();cancel_dialog=True
   await page.locator('#cas-readmit-'+draft_id).tap();cancel_dialog=False
   assert await storage()==[original,before],'cancelled neighbor return changed storage'
   assert await page.evaluate('id=>__LifeSimMOBR4QA.status().directory.find(r=>r.id===id).status',draft_id)=='neighbor'
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    await page.locator('#cas-readmit-'+draft_id).tap()
   await ready([cas[0],draft_id],'neighbor-returned',neighbors=['mira'])
   await registry()
   await page.locator('#cas-registry-filter').select_option('neighbor')
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    await page.locator('#cas-evict-mira').tap()
   await ready([cas[0],draft_id],'neighbor-moved-out')
   await transfer('move-out',draft_id,[cas[0]],'new-cas-evicted')
   await registry()
   await page.locator('#cas-registry-filter').select_option('unhoused')
   assert await page.locator('#cas-delete-former-alex').count()==0
   assert await page.locator('#cas-delete-former-mira').count()==0
   original,before=await storage();cancel_dialog=True
   await page.locator('#cas-delete-former-'+draft_id).tap();cancel_dialog=False
   assert await storage()==[original,before]
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    await page.locator('#cas-delete-former-'+draft_id).tap()
   await ready([cas[0]],'former-deleted')
   await registry()
   await page.locator('#cas-registry-filter').select_option('deleted')
   row=page.locator('.cas-registry-list [data-profile="'+draft_id+'"]')
   assert await row.count()==1 and await row.locator('button').count()==1
   await row.locator('#cas-profile-'+draft_id).tap()
   assert 'Историческая запись' in await page.locator('.cas-registry-profile').inner_text()
   await page.locator('#cas-back').tap()
   await page.screenshot(path=str(out/'mob-r4-former-deleted.png'))
   await close_registry()
   await page.locator('#view-toggle').tap()
   async with page.expect_navigation(wait_until='domcontentloaded',timeout=90000):
    await page.locator('#reset-btn').tap()
   await ready(['alex','mira'],'reset',reset=True)
   assert not errors,errors
   result={'status':'PASS','engine':'webkit','physicalDevice':False,'sourceUnchanged':True,'lastResidentRefused':True,'nativeTickAndReload':True,'registryTouch':True,'paginatedSearch':True,'backupRestore':True,'firstAdmission':True,'formerDeletion':True,'neighborTransfer':True,'offsiteClock':True,'familyGrouping':True,'registryProfile':True,'newGame':True,'cases':evidence}
   (out/'mob-r4-result.json').write_text(json.dumps(result,indent=2))
   print('MOB_R4_PASS',flush=True)
  except Exception:
   print('MOB_R4_FAILURE '+json.dumps({'cases':evidence,'pageErrors':errors,'console':notes}),flush=True)
   try:
    print('MOB_R4_DIAGNOSTIC',await page.locator('#loading').inner_text(timeout=3000),flush=True)
    print('MOB_R4_REGISTRY_DIAGNOSTIC',await page.locator('#cas-create-dialog').inner_text(timeout=3000),flush=True)
    await page.screenshot(path=str(out/'mob-r4-failure.png'),timeout=5000)
   except Exception: pass
   (out/'mob-r4-failure.json').write_text(json.dumps({'cases':evidence,'pageErrors':errors,'console':notes},indent=2))
   raise
  finally:
   await ctx.close();await browser.close();server.shutdown()

asyncio.run(asyncio.wait_for(main(),timeout=420))
