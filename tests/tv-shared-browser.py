"""Four native shared FIFO journeys; no arrival/state/render injection."""
import asyncio,base64,functools,hashlib,http.server,json,math,os,pathlib,threading
from playwright.async_api import async_playwright
P=pathlib.Path;game=P('game/site').resolve();out=P('evidence');out.mkdir(exist_ok=True)
seed=json.loads(P('tv-shared-seed.json').read_text());f=next(f for f in seed['fixtures'] if f['id']==os.environ['TV_ACTOR'])
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(game)));threading.Thread(target=server.serve_forever,daemon=True).start()
 async with async_playwright() as pw:
  browser=await pw.webkit.launch();ctx=await browser.new_context(viewport={'width':f['width'],'height':f['height']},has_touch=True,is_mobile=True,device_scale_factor=1,service_workers='block',record_video_dir=str(out/'video'),record_video_size={'width':f['width'],'height':f['height']});errors=[]
  await ctx.add_init_script(script='const s='+json.dumps({'root':f['root'],'key':seed['key'],'tour':seed['tour']})+';if(!localStorage.getItem(s.key))localStorage.setItem(s.key,JSON.stringify(s.root));localStorage.setItem(s.tour,"done");')
  page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
  async def boot(reload=False):
   if reload:await page.reload(wait_until='domcontentloaded',timeout=60000)
   else:await page.goto(f'http://127.0.0.1:{server.server_port}/?furniture=qa&fandom-r1-c=qa&garden-start-paused=1',wait_until='domcontentloaded',timeout=60000)
   await page.locator('#loading').wait_for(state='hidden',timeout=90000)
   await page.wait_for_function("()=>__A5World.stats().length===2&&__A5World.stats().every(r=>r.status==='ready'&&r.visible&&!r.fallback)",timeout=90000)
   await page.wait_for_function("id=>__LifeSimFurnitureVisualQA()[id]?.phase==='ready'",arg=f['tvId'],timeout=30000)
   await page.evaluate("async f=>{window.sharedFixture=f;window.tvObserve=(await import('/qa/tv-shared-observer.js')).observe}",f)
   assert await page.evaluate("f=>__LifeSimFocusObjectQA(f.tvId,245)",f)
   await page.wait_for_timeout(250)
  async def observe(label):
   r=await page.evaluate("""async f=>{const r=__A5World.snapshot(),s=r.socialAction||r.additionalSocial,p=s?.shared?.tvPlan||s?.pairPlan,rows=[];for(const id of f.ids)rows.push({id,...await tvObserve({...f,id}),other:__LifeSimFurnitureVisualQA()[f.otherTvId]??null});const {getPair}=await import('/src/social-graph.js');return {session:s,plan:p,rows,minutes:r.minutes,paused:r.paused,seq:r.socialGraph.nextSeq,events:getPair(r.socialGraph,...f.ids)?.events||[],saved:localStorage.getItem('lifesim.room01.v1')}}""",f)
   for row in r['rows']:
    if row['texture']:
     raw=base64.b64decode(row['texture'].pop('url').split(',')[1]);(out/(f['key']+'-'+label+'-texture.png')).write_bytes(raw);row['texture']['sha256']=hashlib.sha256(raw).hexdigest()
   (out/(f['key']+'-'+label+'.json')).write_text(json.dumps(r,indent=2));return r
  async def trace():
   await page.evaluate("""f=>{window.sharedTrace={samples:0,walking:false,using:false,positions:{},moved:{},violations:[]};let live=true;window.stopSharedTrace=()=>{live=false};const first=__LifeSimFurnitureVisualQA()[f.tvId];function frame(){if(!live)return;const t=sharedTrace,r=__A5World.snapshot(),s=r.socialAction||r.additionalSocial,v=__LifeSimFurnitureVisualQA()[f.tvId],on=v?.overlays?.find(o=>o.role==='tv-screen')?.visible;t.samples++;t.walking||=s?.phase==='walking';t.using||=s?.phase==='using';for(const id of f.ids){const a=id==='alex'?r:id==='mira'?r.otherSim:r.population.residentsById[id].actor,p=a.position;t.positions[id]??={...p};t.moved[id]||=Math.hypot(p.x-t.positions[id].x,p.z-t.positions[id].z)>.3;}if(!v||v.modelId!==first.modelId||v.modelMeshes!==1||v.fallbackEnabled||Boolean(on)!==(s?.phase==='using')){if(t.violations.length<8)t.violations.push({s,v});}requestAnimationFrame(frame);}requestAnimationFrame(frame);}""",f)
  async def wait_using():
   await page.wait_for_function("""f=>{const r=__A5World.snapshot(),s=r.socialAction||r.additionalSocial,p=s?.shared?.tvPlan||s?.pairPlan;if(s?.phase!=='using')return false;return f.ids.every(id=>!p.places[id].seatId||(['alex','mira'].includes(id)?__LifeSimOutdoorSeatQA(id).progress>=.999:__A5World.stats().find(x=>x.id===id)?.contact?.weight===1));}""",arg=f,timeout=90000)
  def validate(r):
   assert r['session']['phase']=='using' and r['paused'],r
   assert len([p for p in r['plan']['places'].values() if p['seatId']])==1
   places=list(r['plan']['places'].values());assert math.dist([places[0]['x'],places[0]['z']],[places[1]['x'],places[1]['z']])>=.82
   for row in r['rows']:
    assert row['engine']=='2.24.1' and row['enabled'] and row['visual']['modelMeshes']==1 and not row['visual']['fallbackEnabled'],row
    seated=bool(r['plan']['places'][row['id']]['seatId'])
    if row['rig']:
     assert row['rig']['visible'] and not row['rig']['fallback'] and not row['rig'].get('contactError'),row['rig']
     if seated:
      c=row['rig']['contact'];assert c['weight']==1 and c['targetId']==f['seatId'] and c['finite'] and c['support']['feasible'] and c['footChains']==2 and math.dist(c['contact'],c['target'])<.035,c
      assert all(x['residual']<.035 for x in c['feet']),c
    else:
     assert row['legacy']['meshes']>0 and len(row['legacy']['pose'])>=240,row
     if seated:assert row['legacySeat']['progress']>=.999,row
    if not seated:
     delta=abs(((row['facingFrame']['yaw']-90+540)%360)-180);assert delta<5,('shared standing facing',row['id'],delta,row['facingFrame'])
   assert r['rows'][0]['facing']>.3
   other= r['rows'][0]['other']
   assert other is None or all(not x['visible'] for x in other['overlays'] if x['role']=='tv-screen')
   corners=r['rows'][0]['corners'];assert all(0<x<f['width'] and 0<y<f['height'] and z>0 for x,y,z in corners),corners
  try:
   await boot();await trace();before=await observe('off');assert all(not row['enabled'] for row in before['rows'])
   await page.locator('#pick-'+f['id']).tap();await page.locator('#pause-btn').tap();await wait_using();await page.wait_for_timeout(500)
   await page.locator('#pause-btn').tap();await page.wait_for_function('()=>__A5World.snapshot().paused');await page.wait_for_timeout(150)
   active=await observe('active');validate(active);await page.screenshot(path=str(out/(f['key']+'-active.png')))
   assert await page.evaluate('f=>__LifeSimFocusObjectQA(f.seatId,270)',f);await page.wait_for_timeout(300);await page.screenshot(path=str(out/(f['key']+'-viewing.png')))
   assert await page.evaluate('f=>__LifeSimFocusObjectQA(f.tvId,245)',f);await page.wait_for_timeout(150)
   saved=await page.evaluate('key=>localStorage.getItem(key)',seed['key']);assert json.loads(saved)==await page.evaluate('()=>__A5World.snapshot()')
   await page.wait_for_timeout(400);still=await observe('paused');assert still['session']==active['session'] and still['minutes']==active['minutes'] and still['seq']==active['seq']
   for p,q in zip(active['rows'],still['rows']):
    poses=lambda row:row['rig']['pose'] if row['rig'] else row['legacy']['pose']
    assert max(abs(x-y) for x,y in zip(poses(p),poses(q)))<.0001,'paused rig drift'
   assert await page.evaluate('key=>localStorage.getItem(key)',seed['key'])==saved
   t1=await page.evaluate('()=>{stopSharedTrace();return sharedTrace}');assert t1['walking'] and t1['using'] and all(t1['moved'].values()) and len(t1['moved'])==2 and not t1['violations'],t1
   await boot(True);await wait_using();await page.wait_for_timeout(200);restored=await observe('restored');validate(restored)
   assert restored['session']==active['session'] and restored['minutes']==active['minutes'] and restored['seq']==active['seq'] and restored['events']==active['events']
   await page.screenshot(path=str(out/(f['key']+'-restored.png')));await trace()
   if f['exit']=='cancel':
    await page.locator('#pick-'+f['id']).tap();await page.locator('#plan-peek').tap();await page.locator('#queue-active button[aria-label^="Прервать текущее действие:"]').tap()
    if await page.locator('#queue-panel').is_visible():await page.locator('#queue-close').tap()
   await page.locator('#speed-btn').tap();await page.locator('#pause-btn').tap()
   await page.wait_for_function("()=>{const r=__A5World.snapshot();return !r.socialAction&&!r.additionalSocial}",timeout=90000)
   await page.wait_for_timeout(400);await page.locator('#pause-btn').tap();await page.wait_for_timeout(150);end=await observe('end')
   assert all(not row['enabled'] for row in end['rows']);receipt=lambda r:len([e for e in r['events'] if e['type']=='leisure.accepted'])
   assert receipt(end)-receipt(before)==(1 if f['exit']=='complete' else 0),(before['events'],end['events'])
   assert not errors,errors;t2=await page.evaluate('()=>{stopSharedTrace();return sharedTrace}');assert not t2['violations'],t2
   await page.screenshot(path=str(out/(f['key']+'-end.png')))
   report={'case':f['key'],'exit':f['exit'],'nativeWalkBoth':True,'pause':True,'reload':True,'receiptDelta':receipt(end)-receipt(before),'traceBefore':t1,'traceAfter':t2,'errors':errors};(out/'tv-shared-report.json').write_text(json.dumps(report,indent=2))
  except Exception as e:
   (out/'failure.json').write_text(json.dumps({'error':str(e),'root':await page.evaluate('()=>window.__A5World?.snapshot()'),'trace':await page.evaluate('()=>window.sharedTrace??null')},indent=2))
   await page.screenshot(path=str(out/'failure.png'))
   raise
  finally:
   video=page.video;await ctx.close();await video.save_as(str(out/(f['key']+'.webm')));await browser.close();server.shutdown()
  print('SHARED_PASS',f['key'],flush=True)
asyncio.run(asyncio.wait_for(main(),timeout=275))
