import asyncio,json,math,pathlib,subprocess,io,time,hashlib
from PIL import Image,ImageChops,ImageStat,ImageOps
from playwright.async_api import async_playwright
ROOT=pathlib.Path('artifacts/cas-studio');ROOT.mkdir(parents=True,exist_ok=True)
URL='http://127.0.0.1:8765/cas-studio-r1.html'
async def rendered(page,focus=None,yaw=None):
 # Use the same plain receipt for every check, avoiding nullable argument
 # serialization and a separate evaluate() that could observe a later view.
 async def receipt():
  return await page.evaluate("()=>{const s=studioEvidence.state();return {ready:s.ready,failed:s.failed,revision:s.viewRevision,view:s.renderedView}}")
 initial=await receipt()
 before=(initial['view'] or {}).get('frame',0)
 deadline=time.monotonic()+10
 while time.monotonic()<deadline:
  state=await receipt();v=state['view']
  if state['failed']:raise AssertionError(('render failed',state))
  if (state['ready'] and v and v['frame']>=before+2 and v['revision']==state['revision']
      and (focus is None or v['focus']==focus) and (yaw is None or v['yaw']==yaw)):
   print('STUDIO_RENDERED',json.dumps({'before':before,'expectedFocus':focus,'expectedYaw':yaw,'receipt':v}),flush=True)
   return v
  await asyncio.sleep(.075)
 raise AssertionError(('render receipt timeout',before,focus,yaw,state))
def body_fits(v):
 w,h=v['viewport'];l,t,r,b=v['box']
 assert all(math.isfinite(x) for x in v['box']) and l>=-2 and t>=-2 and r<=w+2 and b<=h+2,('body frame',v)
 assert b-t>=h*.54,('small body',v)
async def capture(page,name):
 # Keep full UX evidence, then separately capture the actual canvas region.
 # Do not use page-relative coordinates for a canvas-relative crop.
 await page.screenshot(path=str(ROOT/name))
 return await page.locator('#portrait').screenshot()
def image_content(im,box):
 # The centre of the model projection excludes the chrome/controls and the
 # backdrop edge. A solid black or blank canvas cannot satisfy both gates.
 w,h=im.size
 l,t,r,b=box
 l=max(0,int(l+(r-l)*.24));r=min(w,int(r-(r-l)*.24))
 t=max(0,int(t+(b-t)*.18));b=min(h,int(b-(b-t)*.12))
 assert r>l and b>t,('invalid image region',box,im.size)
 region=im.crop((l,t,r,b));stats=ImageStat.Stat(region)
 return {'mean':sum(stats.mean)/3,'spread':sum(stats.stddev)/3}
async def visible_capture(page,name,focus='body',yaw=None,viewport=None):
 deadline=time.monotonic()+12
 while time.monotonic()<deadline:
  v=await rendered(page,focus,yaw)
  assert not v['contextLost'],v
  # The same composited PNG is the evidence and the subject of validation.
  rect=await page.locator('#portrait').bounding_box()
  raw=await page.screenshot()
  image=Image.open(io.BytesIO(raw)).convert('RGB')
  x,y,w,h=[round(rect[k]) for k in ('x','y','width','height')]
  if not w or not h:continue
  if viewport and image.size!=tuple(viewport):continue
  if any(abs(a-b)>1 for a,b in zip(v['viewport'],[w,h])):continue
  if any(abs(a-b)>1 for a,b in zip(v['canvas'],[w,h])):continue
  if any(abs(a-b)>1 for a,b in zip(v['buffer'],[w,h])):continue # DPR=1
  crop=image.crop((x,y,x+w,y+h))
  stats=image_content(crop,v['box']) if focus=='body' else image_content(crop,[w*.25,h*.22,w*.75,h*.8])
  (ROOT/name).write_bytes(raw)
  if stats['mean']>20 and stats['spread']>8:
   print('STUDIO_VISIBLE',name,stats,v['buffer'],flush=True)
   return v,stats
  await asyncio.sleep(.2)
 raise AssertionError(('blank or invalid composited canvas',name,v,stats if 'stats' in locals() else None))
def pixel_delta(a,b):
 x=Image.open(io.BytesIO(a)).convert('RGB');y=Image.open(io.BytesIO(b)).convert('RGB')
 assert x.size==y.size,('canvas changed size',x.size,y.size)
 w,h=x.size
 crop=(int(w*.22),int(h*.12),int(w*.76),int(h*.92))
 d=ImageChops.difference(x.crop(crop),y.crop(crop))
 return sum(ImageStat.Stat(d).mean)/3
async def wait_ready(page):
 await page.wait_for_function("()=>{const s=window.studioEvidence?.state();return s&&(s.ready||s.failed)}",timeout=155000)
 s=await page.evaluate("()=>studioEvidence.state()")
 assert s['ready'] and not s['failed'] and s['bones']==104,s
 return s
async def generate_catalog(browser):
 # Capture the actual native character using the same studio and recipe
 # as the selectable tile. All capture happens offline in the CI runner.
 target=pathlib.Path('a5-preview/studio-thumbnails');target.mkdir(exist_ok=True)
 evidence=ROOT/'thumbnails';evidence.mkdir(exist_ok=True)
 manifest=[]
 for sex,outfits,hairs in [('female',['female_sportsuit01','female_casualsuit02'],['ponytail01','short02']),('male',['male_casualsuit02','male_worksuit01'],['short02','afro01'])]:
  ctx=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True)
  page=await ctx.new_page();errors=[];http=[]
  page.on('pageerror',lambda e: errors.append(str(e)))
  page.on('response',lambda r:http.append(r.url) if r.status>=400 else None)
  try:
   await page.goto(URL+'?sex='+sex+'&catalog-capture=1',wait_until='domcontentloaded');await wait_ready(page)
   for kind,choices,focus in [('outfit',outfits,'body'),('hair',hairs,'face')]:
    if kind=='hair':await page.get_by_role('button',name='Волосы',exact=True).tap()
    for item in choices:
     current=await page.evaluate("()=>studioEvidence.state().appearance")
     current_id=current['base']['outfitId'] if kind=='outfit' else current['slots']['hair']['model']
     if item!=current_id:
      await page.locator('[data-value="'+item+'"]').tap()
     state=await wait_ready(page)
     assert (state['appearance']['base']['outfitId'] if kind=='outfit' else state['appearance']['slots']['hair']['model'])==item,state
     key=sex+'-'+kind+'-'+item
     source='source-'+key+'.png'
     view,_=await visible_capture(page,source,focus=focus,viewport=(390,844))
     rect=await page.locator('#portrait').bounding_box();x,y,w,h=[round(rect[k]) for k in ('x','y','width','height')]
     raw=(ROOT/source).read_bytes();im=Image.open(io.BytesIO(raw)).convert('RGB').crop((x,y,x+w,y+h))
     if kind=='outfit':
      l,t,r,b=view['box'];crop=(max(0,int(l-8)),max(0,int(t-8)),min(w,math.ceil(r+8)),min(h,math.ceil(b+8)));size=(112,144)
     else:
      hx,hy,_=view['head'];span=min(w,h)*.70
      crop=(max(0,int(hx-span/2)),max(0,int(hy-span/2)),min(w,math.ceil(hx+span/2)),min(h,math.ceil(hy+span/2)));size=(112,112)
     tile=ImageOps.contain(im.crop(crop),size,Image.Resampling.LANCZOS)
     frame=Image.new('RGB',size,'#e6e1d6');frame.paste(tile,((size[0]-tile.width)//2,(size[1]-tile.height)//2))
     dst=target/(key+'.webp');frame.save(dst,'WEBP',quality=84,method=6)
     data=dst.read_bytes();assert 0<len(data)<=24000,(key,len(data))
     assert sum(ImageStat.Stat(frame).stddev)/3>8,key
     (evidence/dst.name).write_bytes(data)
     manifest.append({'key':key,'recipe':state['appearance'],'sha256':hashlib.sha256(data).hexdigest(),'sourceSha256':hashlib.sha256(raw).hexdigest(),'bytes':len(data),'size':size})
     (ROOT/source).unlink()
   assert not errors and not http,(errors,http)
   assert await page.evaluate("()=>studioEvidence.dispose()")=={'rows':0,'bones':0}
  finally:await ctx.close()
 assert len(manifest)==8 and len({m['sha256'] for m in manifest})==8 and sum(m['bytes'] for m in manifest)<=150000,manifest
 (evidence/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
 print('STUDIO_CATALOG',json.dumps([{'key':m['key'],'bytes':m['bytes']} for m in manifest]),flush=True)
async def assert_tiles(page,sex,kind):
 await page.wait_for_function("(x)=>{const a=[...document.querySelectorAll('.catalog-preview')];return a.length===2&&a.every(i=>i.complete&&i.naturalWidth>0&&i.dataset.preview.startsWith(x))}",arg=sex+'-'+kind+'-',timeout=10000)
async def load_probe(browser,sex,w,h,policy):
 # Same runner, same scene, same recipes and DPR. Fresh context for each
 # policy; reopen within it for the warm, persisted-cache scenario.
 ctx=await browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
 records=[]
 try:
  for temperature in ('cold','warm'):
   page=await ctx.new_page();errors=[];http=[]
   page.on('pageerror',lambda e: errors.append(str(e)))
   page.on('response',lambda r:http.append(r.url) if r.status>=400 else None)
   try:
    started=time.monotonic()
    await page.goto(URL+'?sex='+sex+'&cas-load='+policy,wait_until='domcontentloaded')
    await page.wait_for_function("()=>{const s=window.studioEvidence?.state();return s&&(s.failed||(s.ready&&s.loading?.firstRenderedMs!==null))}",timeout=155000)
    s=await page.evaluate("()=>studioEvidence.state()")
    assert s['ready'] and not s['failed'] and s['bones']==104 and not s['rows'][0]['fallback'],s
    load=s['loading'];v=await rendered(page,'body');body_fits(v)
    load['navigationToVerifiedFrameMs']=round((time.monotonic()-started)*1000)
    assert load['firstRenderedMs'] is not None and load['firstRenderedMs']>=load['readyMs'],load
    assert not load['otherSex'],load
    if policy=='optimized':assert load['pendingFrames']<=4,load
    if temperature=='cold':assert len(load['network'])>0,load
    else:assert len(load['cached'])>0 and len(load['network'])<=len(records[0]['network']),load
    assert not errors and not http,(errors,http)
    assert await page.evaluate("()=>studioEvidence.dispose()")=={'rows':0,'bones':0}
    assert not errors and not http,(errors,http)
    records.append(load)
    print('STUDIO_LOAD',sex,policy,temperature,json.dumps(load,ensure_ascii=False),flush=True)
   finally:await page.close()
 finally:await ctx.close()
 return records
async def main():
 async with async_playwright() as p:
  browser=await p.webkit.launch(timeout=30000)
  await generate_catalog(browser)
  results=[];loading=[]
  for sex,w,h in [('female',390,844),('male',320,568)]:
   # Alternate the order between sexes to reduce runner warm-up bias.
   order=('baseline','optimized') if sex=='female' else ('optimized','baseline')
   probes={}
   for policy in order:probes[policy]=await load_probe(browser,sex,w,h,policy)
   loading.append({'sex':sex,'probes':probes})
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
    room=first['room']
    assert room['variant']=='boutique-v2' and 7<=len(room['batches'])<=10 and room['textureCount']==4,room
    assert all(0<b['triangles']<2000 for b in room['batches']),room
    assert len(room['contacts'])==2 and all(c['visible'] and abs(c['position'][0])<1 and abs(c['position'][2])<1 for c in room['contacts']),room
    print('STUDIO_ROOM',sex,room,flush=True)
    body=await rendered(page,'body');body_fits(body)
    body,body_stats=await visible_capture(page,sex+'-room-full.png',viewport=(w,h));body_fits(body)
    await assert_tiles(page,sex,'outfit')
    body_pixels=await capture(page,sex+'-full.png')
    samples=[]
    for i in range(8):
     samples.append(await page.evaluate("()=>studioEvidence.joints()"));await page.wait_for_timeout(200)
    changed=[k for k in samples[0] if all(k in s for s in samples) and any(sum((a-b)**2 for a,b in zip(samples[0][k],s[k]))>1e-7 for s in samples[1:]) and not any(x in k.lower() for x in ('root','hips','pelvis'))]
    assert len(changed)>=2,('native idle motion',changed,len(samples[0]))
    await page.locator('#zoom').tap();face=await rendered(page,'face')
    face_pixels=await capture(page,sex+'-face.png')
    assert face['box'][3]-face['box'][1]>1.45*(body['box'][3]-body['box'][1]),('face camera did not zoom',face,body)
    assert abs(face['head'][1]-face['viewport'][1]/2)<face['viewport'][1]*.2,('head off centre',face)
    await page.locator('#zoom').tap();await page.locator('#back').tap();back=await rendered(page,'body',180);body_fits(back)
    back_pixels=await capture(page,sex+'-back.png')
    assert back['position'][2]<0<body['position'][2],('camera not rotated',body,back)
    deltaFace=pixel_delta(body_pixels,face_pixels)
    deltaBack=pixel_delta(body_pixels,back_pixels)
    print('STUDIO_PIXEL_DELTA',sex,deltaFace,deltaBack,flush=True)
    assert deltaFace>5 and deltaBack>2,('stale or identical rendered screenshots',deltaFace,deltaBack)
    await page.locator('#front').tap();await rendered(page,'body',0)
    geom=await page.evaluate("""()=>({scroll:document.documentElement.scrollHeight,viewport:innerHeight,width:document.documentElement.scrollWidth,w:innerWidth,stage:document.querySelector('#stage').getBoundingClientRect().height,buttons:[...document.querySelectorAll('header button,#chapters button,#next,.camera-controls button')].map(e=>[e.id||e.textContent,e.getBoundingClientRect().width,e.getBoundingClientRect().height,e.getBoundingClientRect().bottom])})""")
    assert geom['scroll']<=geom['viewport']+1 and geom['width']<=geom['w']+1 and geom['stage']>180,geom
    assert all(x[1]>=44 and x[2]>=44 and x[3]<=h+1 for x in geom['buttons']),geom
    old=first['appearance']['base']['outfitId'];target='female_casualsuit02' if sex=='female' else 'male_worksuit01'
    before_noop=await page.evaluate("()=>{const s=studioEvidence.state();return {id:s.id,appearance:s.appearance,noOp:s.loading.noOpSelections}}")
    await page.locator('[data-value="'+old+'"]').tap()
    await rendered(page,'body',0)
    after_noop=await page.evaluate("()=>{const s=studioEvidence.state();return {id:s.id,appearance:s.appearance,noOp:s.loading.noOpSelections}}")
    assert after_noop['id']==before_noop['id'] and after_noop['appearance']==before_noop['appearance'] and after_noop['noOp']==before_noop['noOp']+1,(before_noop,after_noop)
    print('STUDIO_NOOP',sex,after_noop['id'],flush=True)
    # Build a real candidate, hold it before commit, and inject one failure.
    await page.evaluate("()=>studioEvidence.holdNext(true)")
    await page.locator('[data-value="'+target+'"]').tap()
    await page.wait_for_function("()=>studioEvidence.state().preview.staged?.ready",timeout=150000)
    held=await page.evaluate("()=>studioEvidence.state()")
    assert held['busy'] and held['preview']['active']==before_noop['id'] and not held['preview']['staged']['enabled'],held
    assert held['appearance']==before_noop['appearance'] and sum(r['visible'] for r in held['rows'])==1,held
    assert any(r['id']==held['id'] and r['visible'] and r['bones']==104 for r in held['rows']),held
    await page.screenshot(path=str(ROOT/(sex+'-pending.png')))
    await page.evaluate("()=>studioEvidence.releaseCandidate()")
    await page.wait_for_function("()=>studioEvidence.state().ready&&studioEvidence.state().preview.retry",timeout=10000)
    rolled=await page.evaluate("()=>studioEvidence.state()")
    assert rolled['id']==held['id'] and rolled['appearance']==held['appearance'] and rolled['bones']==104 and len(rolled['rows'])==1 and rolled['preview']['rollbacks']==1,rolled
    await page.locator('#retry').tap()
    await page.wait_for_function("(target)=>studioEvidence.state().ready&&studioEvidence.state().appearance.base.outfitId===target",arg=target,timeout=150000)
    swapped=await page.evaluate("()=>studioEvidence.state()")
    assert swapped['id']!=held['id'] and len(swapped['rows'])==1 and swapped['preview']['swaps']==1,swapped
    print('STUDIO_ATOMIC',sex,held['id'],swapped['id'],flush=True)
    assert (await page.evaluate("()=>studioEvidence.state().bones"))==104
    await rendered(page,'body',0)
    outfit_load=await page.evaluate("()=>studioEvidence.state().loading")
    assert outfit_load['pendingFrames']<=4 and not outfit_load['otherSex'],outfit_load
    await page.screenshot(path=str(ROOT/(sex+'-outfit.png')))
    await page.get_by_role('button',name='Волосы',exact=True).tap()
    await assert_tiles(page,sex,'hair')
    hair='short02' if sex=='female' else 'afro01'
    await page.locator('[data-value="'+hair+'"]').tap()
    await page.wait_for_function("(hair)=>studioEvidence.state().ready&&studioEvidence.state().appearance.slots.hair.model===hair",arg=hair,timeout=150000)
    await rendered(page,'face')
    hair_load=await page.evaluate("()=>studioEvidence.state().loading")
    assert hair_load['pendingFrames']<=4 and not hair_load['otherSex'],hair_load
    await page.screenshot(path=str(ROOT/(sex+'-hair-catalog.png')))
    await page.locator('#undo').tap()
    undone=await wait_ready(page)
    assert undone['appearance']['slots']['hair']['model']==first['appearance']['slots']['hair']['model'] and undone['appearance']['base']['outfitId']==target,undone
    await page.locator('[data-value="'+hair+'"]').tap()
    await wait_ready(page)
    assert await page.evaluate("()=>studioEvidence.invalid()") is False
    await page.get_by_role('button',name='Основа',exact=True).tap();await page.locator('#firstName').fill('Ася' if sex=='female' else 'Леон');await page.locator('#lastName').fill('Смирнов');await page.locator('#lastName').evaluate('e=>e.blur()')
    await page.get_by_role('button',name='Характер',exact=True).tap()
    await page.get_by_role('button',name='Обзор',exact=True).tap();await page.locator('#next').tap()
    assert await page.evaluate("()=>localStorage.getItem('lifesim.room01.v1')")=='studio-test-sentinel'
    # Both sexes must survive actual portrait -> landscape -> portrait.
    before_rotate=await page.evaluate("()=>{const s=studioEvidence.state();return {id:s.id,appearance:s.appearance,bones:s.bones}}")
    await page.set_viewport_size({'width':844,'height':390})
    landscape,landscape_pixels=await visible_capture(page,sex+'-landscape.png',viewport=(844,390));body_fits(landscape)
    assert await page.evaluate("()=>document.documentElement.scrollHeight<=innerHeight+1&&document.querySelector('#next').getBoundingClientRect().bottom<=innerHeight+1")
    await page.set_viewport_size({'width':w,'height':h})
    portrait,portrait_pixels=await visible_capture(page,sex+'-rotated-back.png',viewport=(w,h));body_fits(portrait)
    after_rotate=await page.evaluate("()=>{const s=studioEvidence.state();return {id:s.id,appearance:s.appearance,bones:s.bones}}")
    assert before_rotate==after_rotate,('rotation rebuilt character or lost appearance',before_rotate,after_rotate)
    assert not errors and not http,(errors,http)
    final=await page.evaluate("()=>studioEvidence.state()");cleanup=await page.evaluate("()=>studioEvidence.dispose()")
    assert cleanup=={'rows':0,'bones':0},cleanup
    assert await page.evaluate("()=>studioEvidence.state().closed") is True
    await page.evaluate("()=>studioEvidence.dispose()") # idempotent close
    assert not errors and not http,(errors,http)
    results.append({'sex':sex,'first':first,'final':final,'movedJoints':changed,'geometry':geom,'camera':{'body':body,'face':face,'back':back,'deltaFace':deltaFace,'deltaBack':deltaBack,'landscape':landscape,'landscapePixels':landscape_pixels,'rotatedBack':portrait,'rotatedBackPixels':portrait_pixels},'cleanup':cleanup,'outfitLoad':outfit_load,'hairLoad':hair_load,'atomic':{'held':held['preview'],'rollback':rolled['preview'],'swap':swapped['preview']}})
    print('STUDIO_PASS',sex,first['readyMs'],len(changed),flush=True)
   except Exception:
    state=await page.evaluate("()=>window.studioEvidence?.state()")
    if state:
     state.pop('frames',None)
     for row in state.get('rows',[]):row.pop('pose',None)
    print('STUDIO_FAILURE',sex,errors,http,state,flush=True)
    await page.screenshot(path=str(ROOT/(sex+'-failure.png')));raise
   finally:await ctx.close()
  await browser.close()
  (ROOT/'result.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
  (ROOT/'loading-comparison.json').write_text(json.dumps(loading,ensure_ascii=False,indent=2))
asyncio.run(main())
