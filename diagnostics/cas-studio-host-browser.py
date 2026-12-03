"""Bounded matched A/B actual-host screen; no profile commit or physical claim."""
import asyncio,importlib.util,io,json,math,pathlib,time,statistics
from PIL import Image,ImageChops,ImageStat
from playwright.async_api import async_playwright
ROOT=pathlib.Path('artifacts/cas-studio-host');ROOT.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('studio_screen',pathlib.Path(__file__).with_name('cas-studio-r1-browser.py'))
screen=importlib.util.module_from_spec(spec);spec.loader.exec_module(screen)
SEED=json.loads(pathlib.Path('seed.json').read_text())
URL='http://127.0.0.1:8765/'
async def shot(page,frame,label,focus='body',yaw=None):
 v=await screen.rendered(frame,focus,yaw)
 if focus=='body':screen.body_fits(v)
 assert not v['contextLost'],v
 rect=await frame.locator('#portrait').bounding_box();x,y,w,h=[round(rect[k]) for k in ('x','y','width','height')]
 assert all(abs(a-b)<=1 for a,b in zip(v['buffer'],[w,h])),v
 raw=await page.screenshot(path=str(ROOT/(label+'.png')))
 im=Image.open(io.BytesIO(raw)).convert('RGB').crop((x,y,x+w,y+h))
 box=v['box'] if focus=='body' else [w*.25,h*.22,w*.75,h*.8]
 stats=screen.image_content(im,box)
 assert stats['mean']>20 and stats['spread']>8,(label,stats,v)
 return v,stats,im
def room_regions(im):
 # Fixed, unobstructed wall and rug patches in initial body view.
 # H1 A evidence: mean RGB ~194/184/164 (wall) and 247-251/225-234/195-203 (rug).
 # H1 B negative control: both patches are black (0,0,0) on both viewports.
 w,h=im.size
 return [ImageStat.Stat(im.crop((int(w*a),int(h*b),int(w*c),int(h*d)))).mean
         for a,b,c,d in [(.74,.12,.87,.23),(.07,.84,.18,.91)]]
async def host_state(page):
 return await page.evaluate("()=>window.__CASStudioHost.state()")
async def main():
 async with async_playwright() as p:
  browser=await p.webkit.launch(timeout=30000)
  # Existing R3A real renderer generates all eight small image tiles once.
  await screen.generate_catalog(browser)
  results=[]
  for sex,w,h in [('female',390,844),('male',320,568)]:
   for mode in (('A','B') if sex=='female' else ('B','A')):
    ctx=await browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True,service_workers='block')
    await ctx.add_init_script(script="if(window===top){const s="+json.dumps(SEED,ensure_ascii=False)+";if(localStorage.getItem(s.key)===null)localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done')}")
    page=await ctx.new_page();errors=[];http=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response',lambda r:http.append([r.status,r.url]) if r.status>=400 else None)
    label=sex+'-'+mode
    case={'sex':sex,'mode':mode,'viewport':[w,h],'cycles':[]}
    results.append(case)
    try:
     await page.goto(URL+'?mob=qa&furniture=qa&studio-host='+mode+'&studio-sex='+sex,wait_until='domcontentloaded')
     await page.locator('#loading').wait_for(state='hidden',timeout=120000)
     await page.wait_for_function("()=>window.__LifeSimMOBR4QA?.status().ready&&window.__LifeSimMOBR4QA.status().residents.length===4&&window.__CASStudioHost?.state().rigs.length===2",timeout=60000)
     await page.wait_for_function("(ids)=>ids.every(id=>window.__LifeSimMOBR4QA.portraits().some(r=>r.id===id&&r.persisted===true))",arg=SEED['ids'],timeout=45000)
     if not (await host_state(page))['clock']['paused']:
      await page.locator('#pause-btn').tap()
     assert (await host_state(page))['clock']['paused']
     for n in range(2):
      if n==1 and (await host_state(page))['clock']['paused']:
       await page.locator('#pause-btn').tap()
      await page.locator('#view-toggle').tap();await page.locator('#menu-cas-create-btn').tap()
      await page.locator('#cas-create-dialog[open]').wait_for()
      before=await host_state(page)
      assert len(before['rigs'])==2 and all(r['bones']==104 for r in before['rigs']),before
      started=time.monotonic();await page.locator('#cas-new').tap()
      fh=await page.locator('#studio-host-frame').element_handle();frame=await fh.content_frame()
      assert frame
      state=await screen.wait_ready(frame)
      assert state['hostMode']==mode and state['bones']==104,state
      await screen.assert_tiles(frame,sex,'outfit')
      body,pixels,im=await shot(page,frame,label+'-'+str(n)+'-full')
      ready_ms=round((time.monotonic()-started)*1000)
      regions=room_regions(im)
      assert all(min(rgb)>110 for rgb in regions),('missing textured room',label,regions)
      joints=[]
      for i in range(6):
       joints.append(await frame.evaluate("()=>studioEvidence.joints()"));await asyncio.sleep(.2)
      changed=[k for k in joints[0] if not any(x in k.lower() for x in ('root','hips','pelvis')) and all(k in j for j in joints) and any(sum((a-b)**2 for a,b in zip(joints[0][k],j[k]))>1e-7 for j in joints[1:])]
      assert len(changed)>=2,changed
      await frame.locator('#zoom').tap();face,fp,fim=await shot(page,frame,label+'-'+str(n)+'-face','face')
      assert face['box'][3]-face['box'][1]>1.45*(body['box'][3]-body['box'][1])
      assert sum(ImageStat.Stat(ImageChops.difference(im,fim)).mean)/3>5
      await frame.locator('#zoom').tap();await frame.locator('#back').tap()
      back,bp,bim=await shot(page,frame,label+'-'+str(n)+'-back','body',180)
      assert sum(ImageStat.Stat(ImageChops.difference(im,bim)).mean)/3>2
      await frame.locator('#front').tap()
      target='female_casualsuit02' if sex=='female' else 'male_worksuit01'
      t=time.monotonic();await frame.locator('[data-value="'+target+'"]').tap()
      swapped=await screen.wait_ready(frame)
      assert swapped['appearance']['base']['outfitId']==target and swapped['id']!=state['id'],swapped
      swap_ms=round((time.monotonic()-t)*1000)
      await screen.rendered(frame,'body',0)
      # Match rotation and return in the first cycle, before exact canvas restore.
      if n==0:
       await page.set_viewport_size({'width':844,'height':390})
       await shot(page,frame,label+'-landscape','body',0)
       await page.set_viewport_size({'width':w,'height':h})
       await shot(page,frame,label+'-return','body',0)
      during=await host_state(page)
      assert during['sameGame'] and during['clock']==before['clock'] and during['rigs']==before['rigs'],during
      assert during['counts']['worldUpdates']==during['entryCounts']['worldUpdates'],during
      assert during['counts']['worldFrames']==during['entryCounts']['worldFrames'],during
      if mode=='A':assert not during['appAutoRender'] and during['counts']['studioFrames']==during['entryCounts']['studioFrames'],during
      else:assert during['counts']['studioFrames']>during['entryCounts']['studioFrames'],during
      final=await frame.evaluate("()=>studioEvidence.state()")
      # Actual close buttons and normal disposal, not direct renderer destroy.
      await frame.locator('#close').tap();await frame.locator('#leave').tap()
      await page.locator('#studio-host-modal').wait_for(state='detached',timeout=120000)
      after=await host_state(page);exit=after['last']
      assert exit['receipt']=={'rows':0,'bones':0} and exit['sameGame'] and exit['exactRoots'] and exit['sameCanvas'] and not exit['unexpected'],exit
      assert exit['initialRigs']==exit['exitRigs']==before['rigs'] and exit['registryOpen'],exit
      assert exit['initialClock']==exit['exitClock']==before['clock'],exit
      await page.wait_for_function("()=>{const s=__CASStudioHost.state();return s.counts.worldFrames>s.last.framesAtExit.worldFrames&&s.counts.worldUpdates>s.last.framesAtExit.worldUpdates}",timeout=15000)
      assert await page.locator('#cas-create-dialog').is_visible()
      await page.screenshot(path=str(ROOT/(label+'-'+str(n)+'-registry-return.png')))
      await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap()
      await page.locator('#cas-create-dialog').wait_for(state='hidden')
      if not before['clock']['paused']:
       await page.wait_for_function("(m)=>__CASStudioHost.state().clock.minutes>m",arg=before['clock']['minutes'],timeout=15000)
      else:assert (await host_state(page))['clock']==before['clock']
      assert not errors and not http,(errors,http)
      record={'cycle':n,'readyToVerifiedFrameMs':ready_ms,'swapReadyMs':swap_ms,'nativeLoad':state['loading'],'frameMedianMs':statistics.median(final['frames']) if final['frames'] else None,'drawCalls':final['drawCalls'],'movingJoints':len(changed),'exit':exit,'pixels':pixels,'roomRegions':regions}
      case['cycles'].append(record);print('STUDIO_HOST_CYCLE',label,json.dumps({k:v for k,v in record.items() if k!='exit'},ensure_ascii=False),flush=True)
     case['pass']=True
    except Exception as e:
     case['failure']=str(e);case['errors']=errors;case['http']=http
     try:case['state']=await host_state(page);await page.screenshot(path=str(ROOT/(label+'-failure.png')))
     except Exception:pass
     print('STUDIO_HOST_FAILURE',label,str(e)[:1500],flush=True)
    finally:
     await ctx.close();(ROOT/'report.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
  await browser.close()
 # Compare matched actual pixels per sex/cycle, not a generic nonblack test.
 # Allow minor lighting/raster variation but reject large color discrepancies.
 pairs=[]
 for sex in ('female','male'):
  a=next(c for c in results if c['sex']==sex and c['mode']=='A')
  b=next(c for c in results if c['sex']==sex and c['mode']=='B')
  if not a.get('pass') or not b.get('pass'):continue
  for ca,cb in zip(a['cycles'],b['cycles']):
   delta=max(abs(x-y) for ra,rb in zip(ca['roomRegions'],cb['roomRegions']) for x,y in zip(ra,rb))
   mean_delta=abs(ca['pixels']['mean']-cb['pixels']['mean'])
   pairs.append({'sex':sex,'cycle':ca['cycle'],'roomMaxChannelDelta':delta,'bodyMeanDelta':mean_delta})
 print('STUDIO_HOST_PIXEL_PARITY',json.dumps(pairs),flush=True)
 (ROOT/'pixel-parity.json').write_text(json.dumps(pairs,indent=2))
 assert len(pairs)==4 and all(r['roomMaxChannelDelta']<=20 and r['bodyMeanDelta']<=25 for r in pairs),pairs
 assert len(results)==4 and all(c.get('pass') for c in results),[(c['sex'],c['mode'],c.get('pass'),c.get('failure','')[:500]) for c in results]
 print('STUDIO_HOST_H1_PASS',flush=True)
asyncio.run(main())
