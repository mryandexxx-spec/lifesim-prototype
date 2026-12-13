"""Targeted real game: two library admissions, native save and actual world rendering.
No asset regeneration or full regression. WebKit is primary.
"""
import asyncio, json, pathlib, threading, functools, http.server, hashlib, sys, time, math
from playwright.async_api import async_playwright
P=pathlib.Path;game=P('game/site').resolve();out=P('evidence');seed=json.loads(P('seed.json').read_text());engine=sys.argv[1]
scope=sys.argv[2] if len(sys.argv)>2 else 'all'
assert scope in ('all','admission','locomotion','overlays','kitchen','care','final'),scope
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(game)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/?furniture=qa&garden-start-paused=1'
 errors=[];budgets=[]
 async with async_playwright() as pw:
  browser=await (pw.webkit.launch() if engine=='webkit' else pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']))
  try:
   async def fresh(root,small=False,record=False,pair=None):
    print('CAS_BOOT_START',scope,'small',small,flush=True)
    ctx=await browser.new_context(viewport={'width':320 if small else 390,'height':568 if small else 844},device_scale_factor=1,has_touch=True,is_mobile=True,service_workers='block',**({'record_video_dir':str(out/'recovery-video'),'record_video_size':{'width':390,'height':844}} if record else {}))
    if pair is None:
     assert root.get('version')==1,'fresh V1 fixtures must not contain a runtime snapshot'
     script="const s="+json.dumps({'root':root,'key':seed['key'],'tour':seed['tour']})+";if(!localStorage.getItem(s.key))localStorage.setItem(s.key,JSON.stringify(s.root));localStorage.setItem(s.tour,'done');"
    else:
     assert set(pair)=={'source','bound'} and all(isinstance(v,str) for v in pair.values()),'exact City storage pair required'
     script="const s="+json.dumps({'pair':pair,'key':seed['key'],'tour':seed['tour']})+";if(localStorage.getItem(s.key)===null&&localStorage.getItem(s.key+'.population-v1')===null){localStorage.setItem(s.key,s.pair.source);localStorage.setItem(s.key+'.population-v1',s.pair.bound);}localStorage.setItem(s.tour,'done');"
    await ctx.add_init_script(script=script)
    page=await ctx.new_page();boot_errors=[];boot_warnings=[]
    def record_error(e):
     errors.append(str(e));boot_errors.append(str(e));print('CAS_PAGE_ERROR',str(e),flush=True)
    page.on('pageerror',record_error);page.on('dialog',lambda d:d.accept())
    page.on('console',lambda msg:boot_warnings.append(msg.text) if msg.type in ('warning','error') else None)
    started=time.monotonic()
    try:
     await page.goto(url,wait_until='domcontentloaded',timeout=60000);await page.locator('#loading').wait_for(state='hidden',timeout=90000)
    except Exception:
     try:
      state=await asyncio.wait_for(page.evaluate("()=>({loading:document.querySelector('#loading')?.innerText,rows:window.__A5World?.stats().map(r=>({id:r.id,status:r.status,error:r.error,visible:r.visible,specialError:r.specialError}))})"),timeout=5)
     except Exception as diagnostic_error: state={'diagnosticError':str(diagnostic_error)}
     print('CAS_BOOT_FAILURE '+json.dumps({'state':state,'errors':boot_errors[-12:],'warnings':boot_warnings[-12:]}),flush=True)
     try: await page.screenshot(path=str(out/'world-motion-boot-failure.png'),timeout=5000)
     except Exception: pass
     raise
    page.boot_ms=(time.monotonic()-started)*1000
    print('CAS_BOOT_READY',scope,round(page.boot_ms),flush=True)
    return ctx,page
   async def editor(page):
    await page.locator('#view-toggle').tap();await page.locator('#menu-cas-create-btn').tap();await page.locator('#cas-create-dialog[open]').wait_for()
   async def qualify_motion_snapshot(page,id):
    # A queued V1 ingress can remain on the supported V1 path when its native
    # migration refuses normalization. Select by the durable discriminator;
    # a present malformed City envelope never falls back to the V1 reader.
    observed=await page.evaluate("""async ({key,id})=>{
      const [state,owners,safety,household,registry]=await Promise.all([
        import('/src/city/persisted-state.js'),import('/src/city/live-owner-read.js'),
        import('/src/qsk-09-save-safety.js'),import('/src/household.js'),import('/src/resident-registry.js')]);
      const pair={source:localStorage.getItem(key),bound:localStorage.getItem(key+'.population-v1')};
      if(typeof pair.source!=='string')throw Error('Missing motion source');
      let durable,format;
      if(pair.bound===null){
        const source=JSON.parse(pair.source),checked=safety.inspectV1Save(source);
        if(!checked.ok||Object.hasOwn(source,'kind')||Object.hasOwn(source,'people'))throw Error('Invalid V1 motion source');
        durable=household.loadHousehold(source);format='v1';
      }else{
        if(JSON.parse(pair.bound).kind!=='lifesim-city-save')throw Error('Unexpected motion bound discriminator');
        const topology=owners.createLegacyLocalOwnerTopology();
        if(!topology.ok)throw Error('Motion topology: '+topology.reason);
        const decoded=state.parseCityEnvelope(pair.bound,topology.catalog,topology.mapping);
        if(!decoded.ok)throw Error('Motion City read: '+decoded.reason);
        const fence=state.readCitySourceFence(decoded.envelope);
        if(!fence.ok||fence.source!==pair.source)throw Error('Motion City source fork');
        durable=decoded.root;format='city';
      }
      const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
      const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
      const ids=registry.admittedResidentIds(durable).sort(),expected={id,identity:registry.residentStorageIdentity(durable,id),visual:registry.residentVisualOwner(durable,id)};
      if(!registry.savedResidentActor(durable,id)||expected.visual?.kind!=='cas')throw Error('Missing canonical motion owner');
      function actor(snapshot){
        let row,actualIds,visual;
        if(format==='v1'){
          if(snapshot.version!==1||Object.hasOwn(snapshot,'kind')||Object.hasOwn(snapshot,'people')||snapshot.population?.schema!==1)throw Error('V1 motion runtime mismatch');
          row=snapshot.population.residentsById[id];actualIds=['alex','mira',...Object.keys(snapshot.population.residentsById)].sort();visual=row&&{kind:'cas',appearance:row.appearance};
        }else{
          if(snapshot.kind!=='independent-solo-household-candidate'||Object.hasOwn(snapshot,'version')||Object.hasOwn(snapshot,'population'))throw Error('City motion runtime mismatch');
          row=snapshot.people[id];actualIds=Object.keys(snapshot.people).sort();visual=row?.visual;
        }
        if(!row||row.id!==id||row.actor?.version!==1||!same(actualIds,ids)||!same({id:row.id,identity:row.identity,visual},expected))throw Error('Motion owner identity changed');
        return row.actor;
      }
      const live=__A5World.snapshot();actor(live);
      if(!same(live.actionQueues,durable.actionQueues))throw Error('Motion queue differs from canonical durable reader');
      // This test-only accessor returns the actual clone's actor unchanged.
      window.__A5MotionActor=()=>actor(__A5World.snapshot());
      return {format,pair,ids,nextSeq:live.actionQueues.nextSeq};
    }""",{'key':seed['key'],'id':id})
    print('CAS_MOTION_STORAGE '+json.dumps({'format':observed['format'],'ids':observed['ids'],'nextSeq':observed['nextSeq'],'pairSha256':{k:hashlib.sha256(v.encode()).hexdigest() if v is not None else None for k,v in observed['pair'].items()}}),flush=True)
   async def read_city(page):
    # The live renderer snapshot is the independent native adapter. Durable
    # authority is the City envelope plus its exact, immutable source fence.
    value=await page.evaluate("""async key=>{
      const [state,owners]=await Promise.all([import('/src/city/persisted-state.js'),import('/src/city/live-owner-read.js')]);
      const topology=owners.createLegacyLocalOwnerTopology();
      if(!topology.ok)throw Error('City topology: '+topology.reason);
      const pair={source:localStorage.getItem(key),bound:localStorage.getItem(key+'.population-v1')};
      if(typeof pair.source!=='string'||typeof pair.bound!=='string')throw Error('Expected migrated City storage pair');
      const live=__A5World.snapshot(),decoded=state.parseCityEnvelope(pair.bound,topology.catalog,topology.mapping);
      if(!decoded.ok)throw Error('City read: '+decoded.reason);
      const fence=state.readCitySourceFence(decoded.envelope);
      if(!fence.ok||fence.source!==pair.source)throw Error('City source fence mismatch');
      return {live,root:JSON.parse(JSON.stringify(decoded.root)),pair};
    }""",seed['key'])
    assert value['root']['kind']==value['live']['kind']=='independent-solo-household-candidate'
    assert value['root']==value['live'],'paused live admissions must already be durably persisted'
    return value
   async def movement_pair(page,pair,movement):
    # Retain the former isolated movement fixture: change only its queue.
    # Decode/encode a detached copy; never edit the running game or its storage.
    value=await page.evaluate("""async ({pair,movement,key})=>{
      const [state,owners,navigation,residents]=await Promise.all([import('/src/city/persisted-state.js'),import('/src/city/live-owner-read.js'),import('/src/navigation.js'),import('/src/resident-activity-runtime.js')]);
      const topology=owners.createLegacyLocalOwnerTopology();
      if(!topology.ok)throw Error('City topology: '+topology.reason);
      const decoded=state.parseCityEnvelope(pair.bound,topology.catalog,topology.mapping);
      if(!decoded.ok)throw Error('Movement fixture read: '+decoded.reason);
      const fence=state.readCitySourceFence(decoded.envelope);
      if(!fence.ok||fence.source!==pair.source)throw Error('Movement fixture source fence');
      const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
      const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
      const clone=x=>JSON.parse(JSON.stringify(x));
      const liveBefore=JSON.stringify(__A5World.snapshot());
      const storageBefore=[localStorage.getItem(key),localStorage.getItem(key+'.population-v1')];
      const expected=clone(decoded.root),id=movement.id;
      if(!expected.people[id]||!Object.hasOwn(expected.actionQueues.byResident,id)||
         !Array.isArray(movement.queue)||movement.queue.length!==1||movement.queue[0].type!=='move')
        throw Error('Expected one addressed native move queue');
      const actor=expected.people[id].actor,command=movement.queue[0],goal={x:command.x,z:command.z};
      const path=navigation.findPath(actor.position,goal,decoded.root.world);
      const diagnostic={id,selected:expected.selectedSim,paused:expected.paused,speed:expected.speed,minutes:expected.minutes,
        sourceGoal:movement.goal,goal,actor,queues:expected.actionQueues,
        socialAction:expected.socialAction,additionalSocial:expected.additionalSocial,phoneCall:expected.phoneCalls?.active??null,
        owners:Object.fromEntries(Object.entries(expected.people).map(([who,row])=>[who,{position:row.actor.position,action:row.actor.action}])),
        walkable:navigation.isWalkable(goal.x,goal.z,decoded.root.world),unoccupied:residents.residentCollisionFree(decoded.root,id,goal),path};
      if(!expected.paused||expected.speed!==1||actor.action!==null||actor.activitySession||actor.autonomy.enabled||
         expected.actionQueues.byResident[id].length||expected.actionQueues.blockedByResident[id].length||
         !Number.isSafeInteger(command.seq)||command.seq>=expected.actionQueues.nextSeq||
         !diagnostic.walkable||!diagnostic.unoccupied||!Array.isArray(path)||!path.length||
         Math.hypot(actor.position.x-goal.x,actor.position.z-goal.z)<=.1)
        throw Error('Movement fixture precondition: '+JSON.stringify(diagnostic));
      expected.actionQueues.byResident[id]=clone(movement.queue);
      decoded.root.actionQueues.byResident[id]=clone(movement.queue);
      const envelope=decoded.envelope;
      const encoded=state.encodeCityEnvelope({root:decoded.root,binding:decoded.binding,meta:envelope.meta,
        recovery:envelope.recovery,sourceFence:envelope.sourceFence,intake:decoded.intake,previousState:envelope.state});
      if(!encoded.ok)throw Error('Movement fixture encode: '+encoded.reason);
      const checked=state.parseCityEnvelope(encoded.bytes,topology.catalog,topology.mapping);
      if(!checked.ok)throw Error('Movement fixture inverse: '+checked.reason);
      if(!same(checked.root,expected))throw Error('Movement fixture changed more than its queue');
      for(const field of ['meta','binding','recovery','sourceFence'])
        if(!same(checked.envelope[field],envelope[field]))throw Error('Movement fixture owner changed: '+field);
      const nextFence=state.readCitySourceFence(checked.envelope);
      if(!nextFence.ok||nextFence.source!==pair.source)throw Error('Movement fixture lineage changed');
      if(JSON.stringify(__A5World.snapshot())!==liveBefore||
         !same([localStorage.getItem(key),localStorage.getItem(key+'.population-v1')],storageBefore))
        throw Error('Fixture preparation mutated the running game');
      return {pair:{source:pair.source,bound:encoded.bytes},diagnostic};
    }""",{'pair':pair,'movement':movement,'key':seed['key']})
    print('CAS_ADMISSION_MOVEMENT_PRECONDITION '+json.dumps(value['diagnostic']),flush=True)
    return value['pair']
   async def admission_motion_state(page,id):
    return await page.evaluate("""id=>{
      const s=__A5World.snapshot(),actor=s.people[id].actor,row=__A5World.stats().find(r=>r.id===id);
      return {id,selected:s.selectedSim,paused:s.paused,speed:s.speed,minutes:s.minutes,actor,
        queues:s.actionQueues,socialAction:s.socialAction,additionalSocial:s.additionalSocial,phoneCall:s.phoneCalls?.active??null,
        rig:{mode:row.mode,position:row.position,visible:row.visible,fallback:row.fallback},frame:__A5World.locomotionTrace(id)?.input};
    }""",id)
   async def rows(page,n):
    await page.wait_for_function("(n)=>window.__A5World?.stats().length===n&&__A5World.stats().every(r=>r.status==='ready'&&r.bones===104&&r.visible&&!r.fallback)&&__A5World.distinctBones()===104*n",arg=n,timeout=150000)
    return await page.evaluate("()=>__A5World.stats()")
   async def budget(page,label):
    value=await asyncio.wait_for(page.evaluate("""async()=>{const {Application}=await import('playcanvas'),app=Application.getApplication();const samples=[];let last=performance.now();for(let i=0;i<32;i++){await new Promise(requestAnimationFrame);const now=performance.now();samples.push(now-last);last=now;}samples.sort((a,b)=>a-b);return {frameMedianMs:samples[16],frameP95Ms:samples[30],drawCalls:app.stats.drawCalls.total,gpuBytes:app.stats.vram.totalUsed,textureBytes:app.stats.vram.tex,geometryBytes:app.stats.vram.geom,jsHeapBytes:performance.memory?.usedJSHeapSize??null,bodyScroll:document.documentElement.scrollWidth>innerWidth+1||document.documentElement.scrollHeight>innerHeight+1};}"""),timeout=60)
    assert not value['bodyScroll'],value
    assert all(isinstance(value[k],(int,float)) and value[k]>=0 for k in ['frameMedianMs','frameP95Ms','drawCalls','gpuBytes']),value
    budgets.append({'label':label,'bootMs':page.boot_ms,**value})
   async def visible_mood(page,id,yaw=30,distance=7):
    assert await page.evaluate("(x)=>__A5World.focusMood(x.id,x.yaw,x.distance)",{'id':id,'yaw':yaw,'distance':distance})
    try:
     await page.wait_for_function("(x)=>{const f=__A5World.moodFrame(x.id);return f?.point&&!f.hidden&&f.camera?.yaw===x.yaw&&f.camera?.distance===x.distance&&Math.abs(f.viewZ+x.distance)<.02}",arg={'id':id,'yaw':yaw,'distance':distance},timeout=10000)
     marker=await page.evaluate("""(id)=>{const f=__A5World.moodFrame(id),t=document.querySelector('.cas-scene-tag[data-resident-id="'+id+'"]');return {...f,dom:{hidden:t.hidden,x:parseFloat(t.style.left),y:parseFloat(t.style.top)}}}""",id)
     assert not marker['dom']['hidden'] and marker['dom']['x']==marker['point']['x'] and marker['dom']['y']==marker['point']['y'],marker
     assert abs(marker['point']['x']-marker['screen']['x'])<=1 and marker['point']['y']+22<=marker['crown']['y']-5,marker
     assert marker['viewZ']<0,marker
     return marker
    except Exception:
     print('CAS_HEAD_MARKER_FAILURE '+json.dumps({'id':id,'yaw':yaw,'distance':distance,'marker':await page.evaluate("(id)=>__A5World.moodFrame(id)",id)}),flush=True)
     raise
   m=seed['motions'];snapshot=seed['admittedRoot'];admitted_moves=None;lic=[];completed=[]
   if scope in ('all','admission'):
    stage_started=time.monotonic();print('CAS_PHASE_START admission',flush=True)
    ctx,page=await fresh(seed['root'])
    await budget(page,'2-residents-cold')
    admission_source=await page.evaluate("(key)=>localStorage.getItem(key)",seed['key'])
    assert json.loads(admission_source)==seed['root'],'original V1 ingress must remain the lineage'
    assert await page.locator('#dashboard .resident-switch button').count()==2
    for i,id in enumerate(seed['ids'][:2]):
     print('CAS_ADMISSION_START',id,flush=True)
     # Keep the original fixture's admission anchor through a real HUD action.
     # Native admission uses the selected owner; V1 always used Alex's position.
     await page.locator('#pick-alex').tap()
     await editor(page)
     await page.locator('#cas-profile-'+id).tap()
     started=time.monotonic()
     async with page.expect_navigation(wait_until='domcontentloaded',timeout=120000):
      await page.locator('#cas-admit-'+id).tap()
     await page.locator('#loading').wait_for(state='hidden',timeout=90000)
     actual=await page.evaluate('()=>__A5World.stats()')
     assert len(actual)==i+1 and all(r['status']=='ready' and r['bones']==104 and r['visible'] and not r['fallback'] for r in actual),actual
     page.boot_ms=(time.monotonic()-started)*1000
     durable=await read_city(page);root=durable['root']
     assert root['selectedSim']=='alex','native admission retains the explicitly selected fixture anchor'
     assert durable['pair']['source']==admission_source,'admission must not rewrite V1 lineage'
     assert set(root['people'])=={'alex','mira',*seed['ids'][:i+1]},'exact admitted owners'
     profile=seed['profiles'][i];entry=root['people'][id]
     assert entry['id']==id and entry['identity']==profile['identity'] and entry['visual']['kind']=='cas' and entry['visual']['appearance']==profile['appearance'] and entry['actor']['personality']==profile['personality'],entry
     assert id not in root['characterLibrary']['profilesById']
     assert root['lifeAspirations']['byResident'][id]['definitionId']==profile['aspirationId']
     assert id in root['socialGraph']['persons'] and id in root['careerSystem']['byResident'] and id in root['actionQueues']['byResident']
     assert next(r for r in actual if r['id']==id)['recipe']==profile['appearance']
     await budget(page,str(i+3)+'-residents-admitted')
     await page.locator('#pick-'+id).tap()
     # Real per-resident DOM: no visible name, same original SVG, own mood
     # rather than the selected HUD actor's tone, even after selection changes.
     await page.wait_for_function("""async (ids)=>{
       const {moodTone}=await import('/src/mood-presentation.js');
       const root=__A5World.snapshot(),original=document.querySelector('#mood-orbit svg');
       const tags=[...document.querySelectorAll('.cas-scene-tag')];
       return tags.length===ids.length&&ids.every(id=>{
         const tag=tags.find(t=>t.dataset.residentId===id),actor=root.people[id].actor;
         const tone=moodTone(actor.mind.mood.value);
         return tag?.classList.contains('mood-orbit')&&tag.textContent.trim()===''&&
           tag.querySelector('svg')?.isEqualNode(original)&&tag.dataset.mood===tone.id&&
           tag.style.getPropertyValue('--mood-tone')===tone.color&&
           tag.getAttribute('aria-label').includes(root.people[id].identity.firstName);
       });
     }""",arg=seed['ids'][:i+1])
     await page.screenshot(path=str(out/('admitted-'+id+'.png')))
     assert await page.locator('#cas-resident-details').is_hidden()
     await page.locator('#view-toggle').tap();await page.locator('#r91-profile-entry').tap();await page.locator('#cas-resident-details').wait_for(state='visible')
     await page.locator('#cas-details-close').tap();await page.locator('#cas-resident-details').wait_for(state='hidden');await page.wait_for_timeout(500);assert await page.locator('#cas-resident-details').is_hidden()
     await page.locator('#plan-peek').tap();await page.locator('#queue-panel').wait_for(state='visible')
     assert await page.locator('#queue-'+id).get_attribute('aria-pressed')=='true'
     await page.locator('#queue-close').tap()
     # The physical 3D route must work with optional object labels disabled.
     # Choose a ray-confirmed unobstructed pixel before sending one trusted tap.
     if await page.locator('#hotspots').is_visible(): await page.locator('#item-labels-btn').evaluate("e=>e.click()")
     assert await page.locator('#hotspots').is_hidden()
     bed=next(x['instanceId'] for x in root['world']['furniture']['instances'] if x['prefabId']=='bed' and x['location']=='home')
     point=None
     for yaw in [30,120,210,300]:
      assert await page.evaluate("(x)=>__LifeSimFocusObjectQA(x.id,x.yaw)",{'id':bed,'yaw':yaw})
      await page.evaluate("()=>new Promise(requestAnimationFrame)")
      point=await page.evaluate("(id)=>__LifeSimObjectTapQA(id)",bed)
      if point:break
     assert point,('no unobstructed bed canvas pixel',bed)
     await page.touchscreen.tap(point['x'],point['y'])
     await page.locator('#action-sheet').wait_for(state='visible')
     assert profile['identity']['firstName'] in await page.locator('#action-recipient').inner_text()
     before=await page.evaluate("()=>__A5World.snapshot().actionQueues.byResident")
     await page.locator('#action-button').tap()
     after=await page.evaluate("()=>__A5World.snapshot().actionQueues.byResident")
     assert len(after[id])==len(before[id])+1 and after[id][-1]['actionId']=='bed' and after[id][-1]['targetInstanceId']==bed
     assert all(before[k]==after[k] for k in before if k!=id)
     await page.locator('#plan-peek').tap();await page.locator('#queue-items button').first.tap();await page.locator('#queue-close').tap()
     assert await page.locator('#cas-resident-details').is_hidden()
     assert await page.locator('#dashboard .resident-switch button').count()==i+3
    await editor(page);await page.locator('#cas-profile-'+seed['ids'][2]).tap()
    assert await page.locator('#cas-admit-'+seed['ids'][2]).is_disabled()
    admitted=await read_city(page);admitted_pair=admitted['pair'];admitted_root=admitted['root']
    assert admitted_pair['source']==admission_source
    assert seed['ids'][2] in admitted_root['characterLibrary']['profilesById']
    assert set(admitted_root['people'])=={'alex','mira',*seed['ids'][:2]}
    admitted_moves={}
    moves=[seed['movement'],seed['maleMovement']] if scope=='all' else [seed['movement']]
    for movement in moves:
     admitted_moves[movement['id']]=await movement_pair(page,admitted_pair,movement)
    move_pair=admitted_moves[seed['movement']['id']]
    # Notices are required in served output; read actual bytes and compare release manifest.
    manifest=json.loads((game/'a5-preview/RELEASE-MANIFEST.json').read_text())['files']
    lic=[n for n in manifest if n.startswith('licenses/')]
    assert len(lic)==6 and 'licenses/Meshy-Service-Assets-NOTICE.txt' in lic
    for name in lic:
     res=await page.request.get(url.split('/?')[0]+'/a5-preview/'+name);raw=await res.body()
     assert res.ok and hashlib.sha256(raw).hexdigest()==manifest[name]['sha256'],name
    await ctx.close()
    # Physical-device recovery regression: block the real runtime module,
    # keep the original save unchanged and both controls reachable at 320px.
    print('CAS_RECOVERY_START',flush=True)
    faultctx=await browser.new_context(viewport={'width':320,'height':568},device_scale_factor=1,has_touch=True,is_mobile=True,service_workers='block')
    await faultctx.add_init_script(script="const s="+json.dumps({'pair':admitted_pair,'key':seed['key'],'tour':seed['tour']})+";if(localStorage.getItem(s.key)===null&&localStorage.getItem(s.key+'.population-v1')===null){localStorage.setItem(s.key,s.pair.source);localStorage.setItem(s.key+'.population-v1',s.pair.bound);}localStorage.setItem(s.tour,'done');")
    fault=await faultctx.new_page()
    route='**/a5-preview/world-g2-runtime-phase.mjs*'
    await fault.route(route,lambda r:r.abort())
    await fault.goto(url,wait_until='domcontentloaded',timeout=60000)
    await fault.locator('#cas-startup-recovery').wait_for(state='visible',timeout=90000)
    assert await fault.locator('#cas-startup-diagnostic').inner_text()
    for selector in ['#cas-startup-retry','#cas-startup-recovery-open']:
     rect=await fault.locator(selector).bounding_box()
     assert rect and rect['x']>=0 and rect['x']+rect['width']<=321 and rect['y']>=0 and rect['y']+rect['height']<=569,rect
    actual=await fault.evaluate("(key)=>({source:localStorage.getItem(key),bound:localStorage.getItem(key+'.population-v1')})",seed['key'])
    assert actual==admitted_pair,'failed 3D startup must not write either storage string'
    await fault.screenshot(path=str(out/'world-motion-startup-recovery.png'))
    await fault.unroute(route)
    async with fault.expect_navigation(wait_until='domcontentloaded',timeout=120000):
     await fault.locator('#cas-startup-retry').tap()
    await fault.locator('#loading').wait_for(state='hidden',timeout=150000)
    await rows(fault,2)
    assert 'cas-recovery' not in fault.url
    await faultctx.close()
    # Isolated fresh browser context with the actual saved admissions and exact native move queue.
    id=seed['movement']['id']
    ctx,page=await fresh(None,pair=move_pair);initial=await rows(page,2);start=next(r for r in initial if r['id']==id)
    moved_save=await read_city(page)
    assert moved_save['pair']['source']==admitted_pair['source']
    assert moved_save['root']['actionQueues']['byResident'][id]==seed['movement']['queue']
    await page.locator('#pick-'+id).tap();await page.locator('#pause-btn').tap()
    motion_before=await admission_motion_state(page,id)
    print('CAS_ADMISSION_MOVEMENT_START '+json.dumps(motion_before),flush=True)
    assert motion_before['selected']==id and not motion_before['paused'] and motion_before['speed']==1,motion_before
    moved=animated=walking=False
    for i in range(160):
     r=await page.evaluate("(id)=>__A5World.stats().find(r=>r.id===id)",id)
     moved |= abs(r['position'][0]-start['position'][0])+abs(r['position'][2]-start['position'][2])>.03
     walking |= r['mode']=='Toyxyz_Walk_forwards' and r['visible'] and not r['fallback']
     animated |= r['pose']!=start['pose']
     if moved and walking and animated:break
     await page.wait_for_timeout(150)
    motion_after=await admission_motion_state(page,id)
    print('CAS_ADMISSION_MOVEMENT_END '+json.dumps({'moved':moved,'walking':walking,'animated':animated,'state':motion_after}),flush=True)
    assert moved and walking and animated,(moved,walking,animated,motion_after)
    await budget(page,'4-residents-active')
    await page.screenshot(path=str(out/'world-walking.png'))
    await ctx.close()
    completed.append('admission');print('CAS_PHASE_PASS admission',round(time.monotonic()-stage_started,2),flush=True)
   if scope in ('all','locomotion'):
    stage_started=time.monotonic();print('CAS_PHASE_START locomotion',flush=True)
    from legacy_dry_walk import check_dry_walk
    await check_dry_walk(fresh,rows,snapshot,out)
    # Baseline locomotion trace of the shipped controller, not a contact qualification.
    import copy
    traces=[]
    id=seed['movement']['id']
    source=(game/'a5-preview/world-g2-runtime-phase.mjs').read_text().splitlines()
    print('CAS_LOCOMOTION_SOURCE '+json.dumps([s for s in source if any(k in s for k in ['row.moving','anim.speed','row.last','setLocalEulerAngles','transition(mode'])]),flush=True)
    for movement,speed in [(seed['movement'],1),(seed['movement'],3),(seed['maleMovement'],1)]:
     id=movement['id']
     if admitted_moves is None:
      walking_root=copy.deepcopy(snapshot)
      walking_root['speed']=1
      for other in seed['ids'][:2]:
       walking_root['actionQueues']['byResident'][other]=[]
      walking_root['actionQueues']['byResident'][id]=movement['queue']
      ctx,page=await fresh(walking_root,record=True)
     else:
      # The combined scope keeps the same actual admitted owners and lineage.
      ctx,page=await fresh(None,record=True,pair=admitted_moves[id])
      durable=await read_city(page)
      assert durable['root']['speed']==1
      assert all(not q for who,q in durable['root']['actionQueues']['byResident'].items() if who!=id)
      assert durable['root']['actionQueues']['byResident'][id]==movement['queue']
     await rows(page,2)
     await qualify_motion_snapshot(page,id)
     assert await page.evaluate("(id)=>__A5World.focusResident(id)",id)
     assert await page.evaluate("(id)=>Number.isFinite(__A5World.locomotionTrace(id).rig.speed)",id)
     for yaw,distance in [(30,7),(120,5.5),(210,12)]:
      marker=await visible_mood(page,id,yaw,distance)
      root_pos=(await page.evaluate("(id)=>__A5World.locomotionTrace(id).rig.root",id))
      assert ((marker['head']['x']-root_pos[0])**2+(marker['head']['z']-root_pos[2])**2)**.5<.7,('head not attached to body',marker,root_pos)
      assert .9<=marker['head']['y']-root_pos[1]<=2.6,('head height',marker,root_pos)
      print('CAS_HEAD_MARKER '+json.dumps({'id':id,'speed':speed,'yaw':yaw,'distance':distance,**marker}),flush=True)
     # Loading a v1 save initializes runtime speed; exercise the actual player control.
     assert await page.evaluate("(id)=>__A5World.locomotionTrace(id).paused",id)
     if await page.evaluate("(id)=>__A5World.locomotionTrace(id).speed",id)!=speed:
      await page.locator('#speed-btn').tap()
     await page.wait_for_function("(x)=>__A5World.locomotionTrace(x.id).speed===x.speed",arg={'id':id,'speed':speed},timeout=10000)
     assert await page.evaluate("(id)=>__A5World.focusMood(id,30,12,32)",id)
     await page.evaluate("""(id)=>{
       window.__walkSamples=[];window.__walkTraceOn=true;
       const sample=()=>{if(!window.__walkTraceOn)return;
         const x=__A5World.locomotionTrace(id),last=__walkSamples.at(-1);
         if(x&&(!last||last.input.sequence!==x.input.sequence))
           __walkSamples.push({...x,wall:performance.now()});
         requestAnimationFrame(sample);
       };requestAnimationFrame(sample);
     }""",id)
     await page.locator('#pause-btn').tap()
     await page.wait_for_function("(id)=>{const t=__A5World.locomotionTrace(id);return t?.rig.mode==='Toyxyz_Walk_forwards'&&t.rig.visible}",arg=id,timeout=30000)
     if speed==1 and id==seed['movement']['id']:
      await page.locator('#pause-btn').tap()
      await page.wait_for_timeout(350)
      await page.locator('#pause-btn').tap()
     await page.wait_for_function("""(x)=>{const a=__A5MotionActor();
       return !a.action&&Math.hypot(a.position.x-x.goal.x,a.position.z-x.goal.z)<.11;
     }""",arg={'id':id,'goal':movement['goal']},timeout=30000)
     await page.wait_for_timeout(350)
     samples=await page.evaluate("()=>{window.__walkTraceOn=false;return __walkSamples}")
     assert len(samples)>4 and any(s['rig']['mode']=='Toyxyz_Walk_forwards' for s in samples),samples[:2]
     traces.append({'speed':speed,'id':id,'goal':movement['goal'],'samples':samples})
     (out/'world-motion-locomotion-baseline.json').write_text(json.dumps(traces))
     assert all(s['speed']==speed for s in samples),('unexpected household speed',speed,sorted(set(s['speed'] for s in samples)))
     land=[s for s in samples if s['input']['travel']]
     assert land and any(s['input']['travel']['distance']>.001 for s in land),('no displayed travel',speed)
     for s in land:
      tr=s['input']['travel'];rig=s['rig']
      if s['paused']:
       assert tr['distance']==0 and rig['speed']==0,('pause advanced',speed,s)
      elif rig['mode']=='Toyxyz_Walk_forwards':
       expected=tr['distance']/(tr['elapsed']*1.28) if tr['elapsed']>0 else 0
       assert abs(rig['speed']-expected)<.001,('gait rate',speed,tr,rig['speed'])
      assert ((rig['root'][0]-tr['x'])**2+(rig['root'][2]-tr['z'])**2)**.5<.002,('display root mismatch',speed,s)
     # World travel alone is insufficient: require actual local foot movement.
     active=[s['rig'] for s in land if not s['paused'] and s['rig']['mode']=='Toyxyz_Walk_forwards' and s['rig']['speed']>0]
     assert len(active)>2,('no sustained animated walk',speed,id)
     def local_feet(r):return [v-r['root'][i] for f in r['feet'] if f['name'] in ('foot.L','foot.R') for i,v in enumerate(f['world'])]
     first=local_feet(active[0]);assert len(first)==6 and any(math.dist(first,local_feet(r))>.005 for r in active[1:]),('feet frozen relative to body',speed,id)
     final=land[-1]
     assert final['rig']['mode']=='Toyxyz_Idle_relaxed' and final['input']['travel']['remaining']==0,('did not settle',speed,final)
     assert ((final['rig']['root'][0]-movement['goal']['x'])**2+(final['rig']['root'][2]-movement['goal']['z'])**2)**.5<.11,('not at destination',speed,final)
     print('CAS_LOCOMOTION_QUALIFIED '+json.dumps({'id':id,'speed':speed,'frames':len(samples),'moving':sum(s['rig']['moving'] for s in samples),'modes':sorted(set(s['rig']['mode'] for s in samples if s['rig']['mode'])),'feet':sorted(set(f['name'] for s in samples for f in s['rig']['feet']))}),flush=True)
     # Full foot-bone trace lives in the artifact; keep enough exact samples
     # in the log for independent analysis without megabyte-sized single lines.
     for i in range(0,len(samples),10):
      batch=[]
      for s in samples[i:i+10]:
       rig={**s['rig'],'feet':[f for f in s['rig']['feet'] if f['name'] in ['foot.L','foot.R','toe2-3.L','toe2-3.R']]}
       batch.append({**s,'rig':rig})
      print('CAS_LOCOMOTION_TRACE '+json.dumps({'id':id,'speed':speed,'samples':batch},separators=(',',':')),flush=True)
     # Verify idle advances actual skeletal poses after arriving, not just its label.
     idle=await page.evaluate("(id)=>({rig:__A5World.locomotionTrace(id).rig,pose:__A5World.stats().find(r=>r.id===id).pose})",id)
     assert idle['rig']['mode']=='Toyxyz_Idle_relaxed' and idle['rig']['visible'] and len(idle['pose'])==416,idle['rig']['mode']
     await page.wait_for_function("(x)=>{const t=__A5World.locomotionTrace(x.id),r=__A5World.stats().find(q=>q.id===x.id);return !t.paused&&t.rig.mode==='Toyxyz_Idle_relaxed'&&t.rig.visible&&!r.fallback&&t.rig.time!==x.time&&r.pose.some((v,i)=>Math.abs(v-x.pose[i])>.001)}",arg={'id':id,'time':idle['rig']['time'],'pose':idle['pose']},timeout=10000)
     print('CAS_RECOVERY_ACTIVE_IDLE',id,speed,flush=True)
     video=page.video;await ctx.close();await video.save_as(str(out/('world-motion-r4-recovery-'+id+'-x'+str(speed)+'.webm')))
    # Actual native dance and verbal session in two independent configured rigs.
    m=seed['motions'];ctx,page=await fresh(m['standing']);initial=await rows(page,2)
    await page.wait_for_function("(m)=>__A5World.stats().some(r=>r.id===m.dancer&&r.mode==='Toyxyz_Action_dance')&&__A5World.stats().some(r=>r.id===m.speaker&&r.mode==='Toyxyz_Idle_talking')",arg=m,timeout=30000)
    await page.locator('#pause-btn').tap()
    danced=gestured=False
    for i in range(50):
     actual=await page.evaluate("()=>__A5World.stats()")
     for r in actual:
      old=next(q for q in initial if q['id']==r['id'])
      if r['id']==m['dancer']:danced |= r['mode']=='Toyxyz_Action_dance' and r['visible'] and not r['fallback'] and r['pose']!=old['pose']
      if r['id']==m['speaker']:gestured |= r['mode']=='Toyxyz_Idle_talking' and r['visible'] and not r['fallback'] and r['pose']!=old['pose']
     if danced and gestured:break
     await page.wait_for_timeout(120)
    assert danced and gestured,(danced,gestured)
    await page.wait_for_function("""(id)=>['alex',id].every(who=>{const f=__A5World.facingFrame(who);return Number.isFinite(f.yaw)&&Number.isFinite(f.target)&&Math.abs(((f.yaw-f.target+540)%360+360)%360-180)<12})""",arg=m['speaker'],timeout=15000)
    print('CAS_SOCIAL_FACING '+json.dumps(await page.evaluate("(id)=>['alex',id].map(who=>({who,...__A5World.facingFrame(who)}))",m['speaker'])),flush=True)
    await page.locator('#pause-btn').tap()
    await page.wait_for_timeout(250)
    paused=await page.evaluate("()=>__A5World.stats()")
    await page.wait_for_timeout(250)
    after=await page.evaluate("()=>__A5World.stats()")
    assert all(r['pose']==next(q for q in after if q['id']==r['id'])['pose'] for r in paused),'pause freezes both skinned poses'
    await page.screenshot(path=str(out/'world-motion-pair.png'));await ctx.close()
    # The native book journey, not a synthetic renderer-only pose.
    ctx,page=await fresh(m['carry'])
    await rows(page,2)
    await page.locator('#pause-btn').tap()
    await page.wait_for_function("(id)=>__A5World.stats().some(r=>r.id===id&&r.mode==='Toyxyz_Walk_carrying'&&r.visible&&!r.fallback&&r.carry?.kind==='book'&&Number.isFinite(r.carry.span))",arg=m['dancer'],timeout=30000)
    carried=await page.evaluate("(id)=>__A5World.stats().find(r=>r.id===id)",m['dancer'])
    assert .06<=carried['carry']['span']<=.72,carried['carry']
    # Sample the actual carrying clip on a moving frame, not just its name.
    carry=await page.wait_for_function("(id)=>{const t=__A5World.locomotionTrace(id);return t?.rig.mode==='Toyxyz_Walk_carrying'&&t.input.travel?.distance>0.001?t:null}",arg=m['dancer'],timeout=15000)
    trace=await carry.json_value()
    tr=trace['input']['travel']
    assert abs(trace['rig']['speed']-tr['distance']/(tr['elapsed']*1.28))<.001,trace
    print('CAS_CARRY_RATE '+json.dumps({'id':m['dancer'],'distance':tr['distance'],'elapsed':tr['elapsed'],'rate':trace['rig']['speed']}),flush=True)
    await page.screenshot(path=str(out/'world-motion-carry.png'))
    await ctx.close()
    completed.append('locomotion');print('CAS_PHASE_PASS locomotion',round(time.monotonic()-stage_started,2),flush=True)
   if scope in ('all','overlays'):
    from meal_contacts import meal_contacts
    await meal_contacts(fresh, rows, m, out)
    stage_started=time.monotonic();print('CAS_PHASE_START overlays',flush=True)
    # Actual saved, admitted CAS rigs at native reading, water and swim phases.
    for name,kind,has_prop in [('reading','reading',True),('watering','water',True),('swimming','swim',False)]:
     ctx,page=await fresh(m[name])
     await rows(page,2)
     await page.wait_for_function("(x)=>__A5World.stats().some(r=>r.id===x.id&&r.visible&&!r.fallback&&r.special?.kind===x.kind&&r.special.finite&&r.special.applied&&!r.specialError)",arg={'id':m['dancer'],'kind':kind},timeout=30000)
     if kind=='reading':await page.evaluate("(id)=>__A5World.focusSeat(id)",m['dancer'])
     else:await page.evaluate("(id)=>__A5World.focusResident(id)",m['dancer'])
     stat=lambda:page.evaluate("(id)=>__A5World.stats().find(r=>r.id===id)",m['dancer'])
     first=await stat()
     assert first['special']['propVisible']==has_prop,first['special']
     if kind=='reading':
      assert first['special']['spreadVisible'] and first['contact']['weight']>.99,first
      assert first['special']['wristDistance']<.45,first['special']
     if kind=='water':assert first['special']['wristDistance']<.02,first['special']
     await page.wait_for_timeout(300)
     again=await stat()
     assert max(abs(a-b) for a,b in zip(first['pose'],again['pose']))<.0001,'special pose accumulates at pause '+kind
     await page.screenshot(path=str(out/('world-motion-'+name+'.png')))
     await page.locator('#pause-btn').tap()
     await page.wait_for_function("(x)=>{const r=__A5World.stats().find(r=>r.id===x.id);return r?.special?.kind===x.kind&&r.special.applied&&r.pose.some((v,i)=>Math.abs(v-x.pose[i])>.001)}",arg={'id':m['dancer'],'kind':kind,'pose':again['pose']},timeout=15000)
     await ctx.close()
    completed.append('overlays');print('CAS_PHASE_PASS overlays',round(time.monotonic()-stage_started,2),flush=True)
   if scope in ('all','kitchen'):
    stage_started=time.monotonic();print('CAS_PHASE_START kitchen',flush=True)
    # Each real saved kitchen phase uses the configured skeleton, not a stand-in.
    for kind in ['fridge','prep','cook','wash','meal','grill']:
     ctx,page=await fresh(m['food'][kind]);await rows(page,2)
     await page.wait_for_function("(x)=>__A5World.stats().some(r=>r.id===x.id&&r.visible&&!r.fallback&&r.special?.kind===x.kind&&r.special.finite&&r.special.applied&&!r.specialError)",arg={'id':m['dancer'],'kind':kind},timeout=30000)
     furniture_id={'fridge':'home-fridge-1','prep':'shop-prep-901','cook':'shop-stove-902','wash':'shop-sink-903','meal':'shop-diningtable-904'}.get(kind)
     if furniture_id:
      await page.wait_for_function("(id)=>{const s=window.__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.modelMeshes>0&&!s.fallbackEnabled}",arg=furniture_id,timeout=30000)
      visual_before=await page.evaluate("(id)=>__LifeSimFurnitureVisualQA()[id]",furniture_id)
     if kind=='meal':await page.evaluate("(id)=>__A5World.focusSeat(id)",m['dancer'])
     else:await page.evaluate("(id)=>__A5World.focusResident(id)",m['dancer'])
     stat=lambda:page.evaluate("(id)=>__A5World.stats().find(r=>r.id===id)",m['dancer'])
     first=await stat()
     assert first['special']['propVisible'],first['special']
     # A fitted plate is positioned at the basin, not parented to the wrist.
     # Select the actual geometry admission, never an optional metric fallback.
     fitted_wash=kind=='wash' and await page.evaluate(
      "async sku=>Boolean((await import('/src/wash-workspace.mjs')).washProfileForSku(sku))",visual_before['sku'])
     if fitted_wash:
      import runpy
      witness=runpy.run_path('game/tests/wash-retail-browser.py')
      wash_samples=[]
      assert first['special']['palmGripDistance'] is not None and first['special']['palmGripDistance']<=.002,first['special']
      assert first['special']['targetError']<=.025 and first['special']['leftError']<=.025,first['special']
      async def observe_wash(label,paused):
       s=await page.evaluate(witness['PROBE'],{'who':m['dancer'],'fixture':furniture_id})
       assert s['paused']==paused and s['action']['id']=='wash' and s['action']['phase']=='using' and s['action']['targetInstanceId']==furniture_id,s
       assert s['model']['modelId']==visual_before['modelId'] and s['model']['sku']==visual_before['sku'],s
       residuals=witness['qualify'](s,furniture_id)
       wash_samples.append({'label':label,'residuals':residuals,'frame':s})
       (out/'world-motion-wash-contact.json').write_text(json.dumps(wash_samples,indent=2))
       return s
      held_wash=await observe_wash('held',True)
     elif kind!='fridge':
      # Preserve every existing unfitted/other kitchen prop predicate.
      assert (first['special']['palmGripDistance'] if kind=='prep' and first['special'].get('palmGripDistance') is not None else first['special']['wristDistance'])<.02,first['special']
      assert first['special']['targetError']<.45,first['special']
     await page.wait_for_timeout(250);again=await stat()
     assert max(abs(a-b) for a,b in zip(first['pose'],again['pose']))<.0001,'kitchen pause '+kind
     if fitted_wash:
      still_wash=await observe_wash('still',True)
      assert held_wash['action']==still_wash['action'] and held_wash['minutes']==still_wash['minutes'] and held_wash['dirtyDishes']==still_wash['dirtyDishes'],wash_samples
      assert math.dist(held_wash['plate']['center'],still_wash['plate']['center'])<=.002,wash_samples
     await page.screenshot(path=str(out/('world-motion-kitchen-'+kind+'.png')))
     await page.locator('#pause-btn').tap()
     await page.wait_for_function("(x)=>{const r=__A5World.stats().find(r=>r.id===x.id);return r?.special?.kind===x.kind&&r.special.applied&&r.pose.some((v,i)=>Math.abs(v-x.pose[i])>.001)}",arg={'id':m['dancer'],'kind':kind,'pose':again['pose']},timeout=15000)
     if fitted_wash:
      resumed_wash=await observe_wash('resumed',False)
      assert resumed_wash['trial']['elapsed']>still_wash['trial']['elapsed'],wash_samples
      assert math.dist(held_wash['plate']['center'],resumed_wash['plate']['center'])<=.002,wash_samples
      print('CAS_FITTED_WASH_CONTACT_PASS',json.dumps({'sku':visual_before['sku'],'samples':len(wash_samples),'maxPalmResidual':max(v for s in wash_samples for v in s['residuals'].values())}),flush=True)
     if kind=='cook':
      # Wait for the real admitted cookware, never qualify the primitive fallback.
      await page.wait_for_function("""async(id)=>{
        const pc=await import('playcanvas'),app=pc.Application.getApplication(),fixture=app.root.findByName('F2 purchased / '+id);
        const pot=fixture?.findByName('LifeSim copper cooking pot');
        const visible=n=>{if(!n)return false;for(let p=n;p;p=p.parent)if(!p.enabled)return false;return true};
        const spoons=[];function scan(n){if(n.name==='LifeSim copper cooking spoon'&&visible(n))spoons.push(n);for(const c of n.children||[])scan(c);}scan(app.root);
        return visible(pot)&&pot.findComponents('render').some(c=>c.enabled)&&spoons.length===1;
      }""",arg=furniture_id,timeout=30000)
      # QA only: actual indexed stove, cookware and utensil meshes, and real joints.
      # Sample a whole native cooking cycle; do not infer contact from IK target error.
      await page.evaluate("""async(id)=>{
        const pc=await import('playcanvas'),app=pc.Application.getApplication();
        const fixture=app.root.findByName('F2 purchased / '+id);
        const model=fixture?.findByName('Meshy furniture stove.copper');
        if(!model?.enabled)throw Error('Missing admitted copper stove');
        const inv=new pc.Mat4().copy(fixture.getWorldTransform()).invert();
        const local=(node,x,y,z)=>inv.transformPoint(node.getWorldTransform().transformPoint(new pc.Vec3(x,y,z)));
        const geometry=root=>root.findComponents('render').filter(c=>c.enabled&&c.entity.enabled).flatMap(c=>c.meshInstances||[]).flatMap(mi=>{
          const p=[],indices=[];mi.mesh.getPositions(p);mi.mesh.getIndices(indices);
          if(!p.length||!indices.length||indices.length%3)throw Error('Missing real indexed mesh '+mi.node.name);
          const points=[];for(let i=0;i<p.length;i+=3)points.push(local(mi.node,p[i],p[i+1],p[i+2]));
          const triangles=[];for(let i=0;i<indices.length;i+=3)triangles.push(indices.slice(i,i+3).map(k=>points[k]));
          return triangles;
        });
        const triangles=geometry(model);
        if(triangles.length!==2852||!model.findByName('oven_door'))throw Error('Unexpected A2 stove mesh/door '+triangles.length);
        const top=(x,z,mesh=triangles)=>{let y=-Infinity;for(const [a,b,c] of mesh){
          const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z,det=dx*ez-ex*dz;
          if(Math.abs(det)<1e-10)continue;
          const u=((x-a.x)*ez-(z-a.z)*ex)/det,v=(dx*(z-a.z)-dz*(x-a.x))/det;
          if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)y=Math.max(y,a.y+u*(b.y-a.y)+v*(c.y-a.y));
        }return y;};
        const visible=n=>{for(let p=n;p;p=p.parent)if(!p.enabled)return false;return true;};
        const xyz=p=>[p.x,p.y,p.z];
        const {furnitureSnapshotActor}=await import('/qa/furniture-snapshot-actor.mjs');
        window.__CopperStoveQA=(actorId)=>{
          const a=furnitureSnapshotActor(__A5World.snapshot(),actorId).action;
          if(a?.id!=='cook'||a.cookStage!=='cooking'||a.phase!=='using')return {stage:a?.cookStage??null};
          const props=[];function scan(n){if(n.name==='CAS kitchen cook'&&visible(n))props.push(n);for(const c of n.children||[])scan(c);}scan(app.root);
          if(props.length!==1)throw Error('Expected one visible cooking tool '+props.length);
          const prop=props[0],spoonModel=prop.findByName('LifeSim copper cooking spoon'),points=[];
          if(!visible(spoonModel))throw Error('Missing admitted spoon');
          const faces=geometry(spoonModel);
          if(faces.length!==56||geometry(prop).length!==56)throw Error('Wrong utensil mesh or duplicate representation');
          for(const [a,b,c] of faces)for(let i=0;i<=4;i++)for(let j=0;j<=4-i;j++){
            points.push(a.clone().add(b.clone().sub(a).mulScalar(i/4)).add(c.clone().sub(a).mulScalar(j/4)));
          }
          const hits=points.map(p=>({p:xyz(p),surface:top(p.x,p.z)})).filter(p=>Number.isFinite(p.surface));
          const gaps=hits.map(p=>p.p[1]-p.surface);
          const pot=fixture.findByName('LifeSim copper cooking pot'),oldPot=fixture.findByName('F4G cooking pot'),spoon=fixture.findByName('F4G stirring spoon');
          if(!pot||!visible(pot)||!pot.findComponents('render').some(c=>c.enabled&&c.meshInstances.length))throw Error('Actual cookware missing');
          if(oldPot&&visible(oldPot)||spoon&&visible(spoon))throw Error('Duplicate fixture cookware');
          const potFaces=geometry(pot);
          if(potFaces.length!==228)throw Error('Wrong actual cookware geometry');
          const center=inv.transformPoint(pot.getPosition()),scale=pot.getLocalScale();
          if(Math.hypot(center.x-.256038538104774,center.y-.985,center.z+.10038538609)>.0001||
            Math.hypot(scale.x-.60,scale.y-.50,scale.z-.60)>.0001)throw Error('Wrong live pot transform');
          const potVertices=potFaces.flat(),rim=Math.max(...potVertices.map(p=>p.y));
          const cavity=top(center.x,center.z,potFaces);
          if(rim-cavity<.12||Math.abs(rim-1.1654)>.0002)throw Error('Pot is not hollow or has wrong scale');
          // Match the independently qualified 2048-ray support grid and
          // barycentric edge convention. Keep the actual clearance limits.
          // Measure once per unchanged rigid fixture/pot pose, QA only.
          const supportKey=JSON.stringify([xyz(center),xyz(scale)]);
          if(window.__CopperSupport?.key!==supportKey){
            const samples=[];
            for(let r=0;r<=15;r++)for(let i=0;i<128;i++){
              const t=i*Math.PI/64,x=center.x+.162*r/15*Math.cos(t),z=center.z+.162*r/15*Math.sin(t);
              const y=top(x,z);samples.push({x,z,y:Number.isFinite(y)?y:null});
            }
            const bottom=Math.min(...potVertices.map(p=>p.y)),finite=samples.filter(p=>p.y!==null);
            const min=finite.length?Math.min(...finite.map(p=>p.y)):null,max=finite.length?Math.max(...finite.map(p=>p.y)):null;
            const failures=samples.filter(p=>p.y===null||bottom-p.y>.0023||p.y-bottom>.0002);
            const verts=triangles.flat();
            window.__CopperSupport={key:supportKey,center:xyz(center),scale:xyz(scale),bottom,min,max,rays:samples.length,failures:failures.length,examples:failures.slice(0,12),bounds:[['x','y','z'].map(k=>Math.min(...verts.map(p=>p[k]))),['x','y','z'].map(k=>Math.max(...verts.map(p=>p[k])))]};
          }
          const support=window.__CopperSupport,bottom=support.bottom,minSupport=support.min;
          const potGaps=points.map(p=>p.y-top(p.x,p.z,potFaces)).filter(Number.isFinite);
          const minPotGap=potGaps.length?Math.min(...potGaps):null;
          const sm=spoonModel.findComponents('render').flatMap(c=>c.meshInstances||[])[0];
          const raw=[];sm.mesh.getPositions(raw);
          const bowl=[];for(let i=0;i<raw.length;i+=3)if(raw[i]<=-.11804)bowl.push(local(sm.node,raw[i],raw[i+1],raw[i+2]));
          const bowlCenter=local(sm.node,-.19288,.0144,0);
          const floorAt=p=>top(p.x,p.z,potFaces);
          const inside=p=>Number.isFinite(floorAt(p))&&floorAt(p)<rim-.10;
          const dipped=bowl.filter(p=>inside(p)&&p.y<rim-.005&&p.y>=floorAt(p)-.001);
          const bowlInside=bowl.filter(inside).length;
          const handle=sm.node.getWorldTransform().transformPoint(new pc.Vec3(.28,.0144,0));
          const hand=prop.parent.findByName('wrist.R'),knuckles=[2,3,4,5].map(i=>prop.parent.findByName('finger'+i+'-1.R')?.getPosition().clone());
          if(!hand||knuckles.some(p=>!p))throw Error('Missing actual palm joints');
          const wrist=hand.getPosition().clone(),across=knuckles[0].clone().sub(knuckles[3]),width=across.length();across.normalize();
          const forward=knuckles.reduce((p,k)=>p.add(k),new pc.Vec3()).mulScalar(.25).sub(wrist);
          forward.sub(across.clone().mulScalar(forward.dot(across)));const length=forward.length();forward.normalize();
          const normal=new pc.Vec3().cross(forward,across).normalize();
          const palm=wrist.clone().add(forward.mulScalar(length*.72)).add(normal.mulScalar(width*.16+.008));
          const gripGap=handle.distance(palm),toolScale=sm.node.getWorldTransform().getScale();
          const toolProjectedIntoPot=dipped.length;
          const toolToPot=bowlCenter.y-rim;
          const joints=['wrist.R','lowerarm01.R','wrist.L','lowerarm01.L'].map(name=>{
            const bone=prop.parent.findByName(name);if(!bone)throw Error('Missing live joint '+name);
            const p=inv.transformPoint(bone.getPosition()),y=top(p.x,p.z);return {name,p:xyz(p),surface:Number.isFinite(y)?y:null};
          });
          return {stage:a.cookStage,elapsed:a.elapsed,toolTriangles:faces.length,projected: hits.length,
            minGap:gaps.length?Math.min(...gaps):null,maxGap:gaps.length?Math.max(...gaps):null,joints,pot:{center:xyz(center),scale:xyz(scale),minSupport,bottom,rim,cavity,toolToPot,toolProjectedIntoPot,support,minPotGap,bowlInside,bowlCount:bowl.length,bowlCenter:xyz(bowlCenter),centerInside:inside(bowlCenter),gripGap,toolScale:xyz(toolScale),palm:xyz(inv.transformPoint(palm)),handle:xyz(inv.transformPoint(handle))}};
        };
      }""",furniture_id)
      samples=[];started=time.monotonic()
      while time.monotonic()-started<40:
       s=await page.evaluate("(id)=>window.__CopperStoveQA(id)",m['dancer'])
       assert s['stage']=='cooking',s
       v=s['pot']
       if v['support']['failures'] or not v['centerInside'] or not v['toolProjectedIntoPot'] or v['minPotGap'] is None or v['minPotGap']<-.002 or v['gripGap']>.004 or max(abs(a-b) for a,b in zip(v['toolScale'],[1.10,.70,.55]))>.003:
        (out/'world-motion-stove-copper-support-failure.json').write_text(json.dumps(s,indent=2))
        await page.screenshot(path=str(out/'world-motion-stove-copper-support-failure.png'))
        print('COPPER_COOKWARE_FAILURE',json.dumps(s),flush=True)
        raise AssertionError('Actual cookware contact failed: '+json.dumps(s))
       if not samples or s['elapsed']>samples[-1]['elapsed']:
        samples.append(s)
       if len(samples)>=8 and samples[-1]['elapsed']-samples[0]['elapsed']>=3.2:break
       await page.wait_for_timeout(80)
      report={'sku':'stove.copper','samples':samples,'minGap':min((s['minGap'] for s in samples if s['minGap'] is not None),default=None)}
      (out/'world-motion-stove-copper-contact.json').write_text(json.dumps(report,indent=2))
      await page.screenshot(path=str(out/'world-motion-stove-copper-active.png'))
      print('COPPER_COOKWARE_CONTACT',json.dumps({'samples':len(samples),'minStoveGap':report['minGap'],'minPotGap':min(s['pot']['minPotGap'] for s in samples),'maxGripGap':max(s['pot']['gripGap'] for s in samples),'dippedSamples':sum(s['pot']['toolProjectedIntoPot']>0 for s in samples)}),flush=True)
      assert len(samples)>=8 and samples[-1]['elapsed']-samples[0]['elapsed']>=3.2,report
      assert report['minGap'] is not None,'No actual tool projection over stove'
      assert report['minGap']>=-.01,report
     if furniture_id:
      actual_visual=await page.evaluate("(id)=>__LifeSimFurnitureVisualQA()[id]",furniture_id)
      assert actual_visual['modelId']==visual_before['modelId'] and actual_visual['modelMeshes']>0 and not actual_visual['fallbackEnabled'],actual_visual
      print('FURNITURE_ACTIVE_KITCHEN',kind,json.dumps(actual_visual),flush=True)
     await ctx.close()
    completed.append('kitchen');print('CAS_PHASE_PASS kitchen',round(time.monotonic()-stage_started,2),flush=True)
   if scope in ('all','care'):
    stage_started=time.monotonic();print('CAS_PHASE_START care',flush=True)
    # Native care saves: skinned sleep and fail-closed private bodies.
    for kind in ['bed','shower','toilet']:
     ctx,page=await fresh(m['care'][kind])
     stat=lambda:page.evaluate("(id)=>__A5World.stats().find(r=>r.id===id)",m['dancer'])
     await page.wait_for_function("(id)=>window.__A5World?.stats().some(r=>r.id===id&&r.status==='ready')",arg=m['speaker'],timeout=150000)
     if kind=='bed':
      await page.wait_for_function("(id)=>__A5World.stats().some(r=>r.id===id&&r.visible&&!r.fallback&&r.special?.kind==='bed'&&r.special.finite&&r.special.applied&&!r.specialError)",arg=m['dancer'],timeout=30000)
      first=await stat();await page.wait_for_timeout(250);second=await stat()
      assert max(abs(a-b) for a,b in zip(first['pose'],second['pose']))<.0001,'bed pause'
      eyes=second['special']['eyes']
      assert isinstance(eyes['available'],bool) and isinstance(eyes['morphNames'],list),eyes
      assert eyes['available'] and eyes['closed'] and eyes['targets'] and all(abs(v-1)<1e-6 for v in eyes['weights']),eyes
      authored=second['special']['authored']
      assert authored['clip']=='Mixamo_Laying_Sleeping' and authored['weight']==1 and authored['sourceFrames']==52 and authored['sex']=='female',authored
      assert first['special']['authored']==authored,('paused authored clip',first['special'],second['special'])
      print('CAS_SLEEP_EYE_CAPABILITY '+json.dumps(eyes),flush=True)
      print('CAS_SLEEP_AUTHORED '+json.dumps(authored),flush=True)
      await page.wait_for_function("(id)=>__A5World.sleepQuilt(id)?.active",arg=m['dancer'],timeout=15000)
      cover=await page.evaluate("(id)=>__A5World.sleepQuilt(id)",m['dancer'])
      assert cover['inside']>20 and cover['minClearance']>=.02 and cover['maxHeight']<1.25,cover
      print('CAS_SLEEP_QUILT '+json.dumps(cover),flush=True)
      # Exercise the actual native sleep clock at x1 and x3; verify sampled
      # poses change, and the next pause freezes both pose and authored clock.
      for speed in [1,3]:
       if await page.evaluate("(id)=>__A5World.locomotionTrace(id).speed",m['dancer'])!=speed:
        await page.locator('#speed-btn').tap()
       await page.wait_for_function("(x)=>__A5World.locomotionTrace(x.id).speed===x.speed",arg={'id':m['dancer'],'speed':speed},timeout=10000)
       previous=await stat()
       await page.locator('#pause-btn').tap()
       await page.wait_for_function("""(x)=>{const r=__A5World.stats().find(v=>v.id===x.id);return r?.special?.authored?.weight===1&&r.special.authored.time!==x.time&&r.pose.some((v,i)=>Math.abs(v-x.pose[i])>1e-5)}""",arg={'id':m['dancer'],'time':previous['special']['authored']['time'],'pose':previous['pose']},timeout=15000)
       before_pause=await page.evaluate("(id)=>__A5World.careFrame(id).input.sequence",m['dancer'])
       await page.locator('#pause-btn').tap()
       # game.paused changes in the touch handler; the next render must
       # actually consume that state and the last completed native tick.
       await page.wait_for_function("""(x)=>{const f=__A5World.careFrame(x.id),a=f?.rig.special?.authored;return f?.paused&&f.input.paused&&f.input.sequence>x.sequence&&f.input.minutes===__A5World.snapshot().minutes&&a?.weight===1&&Math.abs(a.time-(f.input.care.sleepSeconds*30%57)/30)<1e-8}""",arg={'id':m['dancer'],'sequence':before_pause},timeout=10000)
       held=await page.evaluate("(id)=>__A5World.careFrame(id)",m['dancer'])
       held_cover=await page.evaluate("(id)=>__A5World.sleepQuilt(id)",m['dancer'])
       await page.wait_for_timeout(250)
       await page.wait_for_function("(x)=>__A5World.careFrame(x.id).input.sequence>x.sequence",arg={'id':m['dancer'],'sequence':held['input']['sequence']},timeout=10000)
       still=await page.evaluate("(id)=>__A5World.careFrame(id)",m['dancer'])
       assert still['paused'] and still['input']['paused'] and held['input']['minutes']==still['input']['minutes'] and held['input']['care']['sleepSeconds']==still['input']['care']['sleepSeconds'],('native pause',speed,held['input'],still['input'])
       assert held['rig']['special']['authored']==still['rig']['special']['authored'] and max(abs(a-b) for a,b in zip(held['rig']['pose'],still['rig']['pose']))<.0001,('sleep pause',speed,held['rig']['special'],still['rig']['special'])
       still_cover=await page.evaluate("(id)=>__A5World.sleepQuilt(id)",m['dancer'])
       assert held_cover==still_cover and still_cover['active'] and still_cover['minClearance']>=.02,('quilt pause',held_cover,still_cover)
       print('CAS_SLEEP_AUTHORED_SPEED '+json.dumps({'speed':speed,'sample':still['rig']['special']['authored'],'pausedFrames':[held['input']['sequence'],still['input']['sequence']],'minutes':still['input']['minutes']}),flush=True)
      # Restore x1 before the existing care exit timing check.
      if await page.evaluate("(id)=>__A5World.locomotionTrace(id).speed",m['dancer'])!=1:
       await page.locator('#speed-btn').tap()
     else:
      await page.wait_for_function("(x)=>{const r=__A5World.stats().find(r=>r.id===x.id),p=__A5World.carePrivacy(x.id);return r&&!r.visible&&!p.node&&p.tagHidden&&p[x.kind]}",arg={'id':m['dancer'],'kind':kind},timeout=30000)
      await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000)
      await page.wait_for_function("(x)=>{const r=window.__A5World?.stats().find(r=>r.id===x.id),p=window.__A5World?.carePrivacy(x.id);return r&&!r.visible&&!p.node&&p.tagHidden&&p[x.kind]}",arg={'id':m['dancer'],'kind':kind},timeout=150000)
     await page.screenshot(path=str(out/('world-motion-care-'+kind+'.png')))
     await page.locator('#pick-'+m['dancer']).tap()
     await page.locator('#plan-peek').tap()
     await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap()
     await page.locator('#queue-close').tap()
     await page.wait_for_function("(id)=>__A5World.snapshot().people[id].actor.action===null",arg=m['dancer'])
     if kind!='bed':
      assert (await page.evaluate("(id)=>__A5World.carePrivacy(id)",m['dancer']))[kind],'privacy retained through paused cancellation'
     # Mood markers are camera-clipped independently of privacy. Put the real
     # actor's approach in view before requiring its post-exit visible label.
     assert await page.evaluate("(id)=>__A5World.focusResident(id)",m['dancer'])
     await page.locator('#pause-btn').tap()
     # The privacy mask can clear before the transient exit finishes. Require
     # the actual controller to release its frame, independently of camera/rig.
     try:
      if kind=='bed':
       await page.wait_for_function("(id)=>{const f=__A5World.careFrame(id),t=f?.rig.special?.transition;return f?.input.care?.exitFromSleep===true&&t?.clip==='Mixamo_Getting_Up'&&t.weight>.1}",arg=m['dancer'],timeout=15000)
       wake=await page.evaluate("(id)=>__A5World.careFrame(id).rig.special.transition",m['dancer'])
       assert 0<=wake['supportLift']<=.045 and 80<wake['sourceFrame']<130,wake
       print('CAS_SLEEP_TRANSITION_WAKE_FEMALE '+json.dumps(wake),flush=True)
       await page.screenshot(path=str(out/'world-motion-bed-wake-female.png'))
      await page.wait_for_function("(id)=>{const f=__A5World.careFrame(id);return f&&f.input.care===null&&f.rig.visible&&!f.rig.fallback&&!f.privacy.shower&&!f.privacy.toilet&&f.privacy.node&&f.rig.mode!=='special:bed'}",arg=m['dancer'],timeout=60000)
      # Capture the source pose actually consumed by the renderer, not a
      # separate simulation snapshot that could belong to the next tick.
      # Do not poll until the coordinates happen to agree: mismatch must fail.
      await page.wait_for_timeout(350)
      await page.locator('#pause-btn').tap()
      frame=await page.evaluate("(id)=>__A5World.careFrame(id)",m['dancer'])
      await page.wait_for_function("(x)=>{const f=__A5World.careFrame(x.id);return f&&f.input.sequence>x.sequence&&f.paused}",arg={'id':m['dancer'],'sequence':frame['input']['sequence']},timeout=15000)
      restored=await page.evaluate("(id)=>__A5World.careFrame(id)",m['dancer'])
      print('CARE_EXIT_SAMPLE '+json.dumps({'kind':kind,**restored}),flush=True)
      source=restored['input'];rig=restored['rig'];expected=source['position']
      assert restored['paused'] and source['care'] is None and source['action'] is None and restored['currentAction'] is None,restored
      assert rig['visible'] and not rig['fallback'] and not rig.get('specialError') and not rig.get('special'),restored
      if kind=='bed':
       opened=await page.evaluate("(id)=>__A5World.sleepEyeStatus(id)",m['dancer'])
       assert opened['available'] and not opened['closed'] and opened['restored'] and opened['weights']==opened['baseline'],opened
       print('CAS_SLEEP_EYE_RESTORED '+json.dumps(opened),flush=True)
      assert restored['privacy']['node'] and not restored['privacy']['shower'] and not restored['privacy']['toilet'],restored
      # Real restored body, with the head-centered camera inside the HUD
      # safe area. Require the actual DOM to become visible after exit.
      marker=await visible_mood(page,m['dancer'])
      assert not (await page.evaluate("(id)=>__A5World.carePrivacy(id)",m['dancer']))['tagHidden'],marker
      print('CAS_CARE_EXIT_MARKER '+json.dumps({'kind':kind,**marker}),flush=True)
      assert expected==restored['currentPosition']==source['projected'],('authoritative frame',restored)
      assert abs(source['node']['x']-expected['x'])<.02 and abs(source['node']['z']-expected['z'])<.02,('scene root',restored)
      assert abs(rig['position'][0]-expected['x'])<.02 and abs(rig['position'][2]-expected['z'])<.02,('exit returns to authoritative position',restored)
     except Exception:
      debug=await page.evaluate("(id)=>__A5World.careFrame(id)",m['dancer'])
      print('CARE_EXIT_FAILURE '+json.dumps({'kind':kind,'frame':debug,'marker':await page.evaluate("(id)=>__A5World.moodFrame(id)",m['dancer'])}),flush=True)
      raise
     await page.screenshot(path=str(out/('world-motion-care-exit-'+kind+'.png')))
     await ctx.close()
    # Real configured mid-entry, including a cancellation before sleep.
    ctx,page=await fresh(m['care']['bedEntry']);await rows(page,2)
    ids=[m['dancer'],m['speaker']]
    await page.wait_for_function("(ids)=>ids.every(id=>{const f=__A5World.careFrame(id),t=f?.rig.special?.transition;return f?.input.paused&&t?.clip==='Mixamo_Lying_Down'&&t.weight>0&&t.progress>.71&&t.progress<.99})",arg=ids,timeout=15000)
    entry=await page.evaluate("(ids)=>ids.map(id=>__A5World.careFrame(id))",ids)
    platform=entry[0]['input']['care']['targetId']
    await page.wait_for_function("(id)=>{const f=__A5World.bedBeddingFit(id);return f?.visible&&f.sku==='bed.platform'&&f.changed===396}",arg=platform,timeout=15000)
    print('CAS_BED_BEDDING_PLATFORM '+json.dumps(await page.evaluate('(id)=>__A5World.bedBeddingFit(id)',platform)),flush=True)
    for f in entry:
     t=f['rig']['special']['transition'];assert 0<=t['supportLift']<=.045 and 80<t['sourceFrame']<125 and f['rig']['visible'] and not f['rig']['fallback'],f
    print('CAS_SLEEP_TRANSITION_ENTRY '+json.dumps([f['rig']['special']['transition'] for f in entry]),flush=True)
    await page.screenshot(path=str(out/'world-motion-bed-entry.png'))
    await page.locator('#pick-'+m['speaker']).tap();await page.locator('#plan-peek').tap()
    await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap();await page.locator('#queue-close').tap()
    await page.wait_for_function("(id)=>{const f=__A5World.careFrame(id);return f?.input.care?.exiting&&f.input.care.exitFromSleep===false&&f.rig.special?.transition?.clip==='Mixamo_Lying_Down'&&f.currentAction===null&&f.input.paused}",arg=m['speaker'],timeout=15000)
    early=await page.evaluate("(id)=>__A5World.careFrame(id)",m['speaker'])
    assert early['rig']['special']['transition']==entry[1]['rig']['special']['transition'],(entry[1],early)
    assert max(abs(a-b) for a,b in zip(early['rig']['pose'],entry[1]['rig']['pose']))<.0001,early
    print('CAS_SLEEP_TRANSITION_EARLY_CANCEL '+json.dumps(early['rig']['special']['transition']),flush=True)
    await ctx.close()
    # Real mixed-sex double-bed reload; both distinct slots and all eyelid
    # targets closed, then cancel male only and verify female is unaffected.
    ctx,page=await fresh(m['care']['bedUnoccupied'])
    await rows(page,2)
    bed=m['care']['bedBeforePair']['population']['residentsById'][m['dancer']]['actor']['action']['targetInstanceId']
    async def tap_bed(id):
     await page.locator('#pick-'+id).tap()
     if await page.locator('#hotspots').is_visible(): await page.locator('#item-labels-btn').evaluate("e=>e.click()")
     point=None
     for yaw in [30,120,210,300]:
      assert await page.evaluate("(x)=>__LifeSimFocusObjectQA(x.id,x.yaw)",{'id':bed,'yaw':yaw})
      await page.evaluate("()=>new Promise(requestAnimationFrame)")
      point=await page.evaluate("(id)=>__LifeSimObjectTapQA(id)",bed)
      if point:break
     assert point,('occupied bed canvas pixel',bed,id)
     await page.touchscreen.tap(point['x'],point['y'])
     await page.locator('#action-sheet').wait_for(state='visible')
     await page.locator('#action-button').tap()
     await page.wait_for_function("(x)=>{const s=__A5World.snapshot(),a=s.people[x.id].actor;return a.action?.id==='bed'&&a.action.targetInstanceId===x.bed||s.actionQueues.byResident[x.id].some(c=>c.actionId==='bed'&&c.targetInstanceId===x.bed)}",arg={'id':id,'bed':bed},timeout=10000)
    await budget(page,'sleep-awake-baseline-paused')
    start=await page.evaluate("(id)=>__A5World.snapshot().people[id].actor.position",m['dancer'])
    await tap_bed(m['dancer'])
    await page.locator('#pause-btn').tap()
    await page.wait_for_function("(x)=>{const a=__A5World.snapshot().people[x.id].actor;return a.action?.id==='bed'&&Math.hypot(a.position.x-x.start.x,a.position.z-x.start.z)>.1}",arg={'id':m['dancer'],'start':start},timeout=60000)
    await page.wait_for_function("(id)=>__A5World.careFrame(id)?.input.care?.progress===1&&__A5World.sleepQuilt(id)?.active",arg=m['dancer'],timeout=60000)
    await budget(page,'sleep-first-active')
    start=await page.evaluate("(id)=>__A5World.snapshot().people[id].actor.position",m['speaker'])
    await tap_bed(m['speaker'])
    await page.wait_for_function("(x)=>{const a=__A5World.snapshot().people[x.id].actor;return a.action?.id==='bed'&&Math.hypot(a.position.x-x.start.x,a.position.z-x.start.z)>.1}",arg={'id':m['speaker'],'start':start},timeout=60000)
    async def both_sleep():
     await page.wait_for_function("""(ids)=>ids.every(id=>{const r=__A5World.stats().find(v=>v.id===id),e=__A5World.sleepEyeStatus(id);return r?.visible&&!r.fallback&&r.special?.kind==='bed'&&r.special.authored?.clip==='Mixamo_Laying_Sleeping'&&r.special.authored.weight===1&&e?.available&&e.closed&&e.weights.every(v=>Math.abs(v-1)<1e-6)})""",arg=[m['dancer'],m['speaker']],timeout=30000)
     await page.wait_for_function("(ids)=>ids.every(id=>__A5World.sleepQuilt(id)?.active)",arg=[m['dancer'],m['speaker']],timeout=15000)
     data=await page.evaluate("""(ids)=>ids.map(id=>({id,slot:__A5World.snapshot().people[id].actor.action.bedSlot,eyes:__A5World.sleepEyeStatus(id),authored:__A5World.stats().find(v=>v.id===id).special.authored,quilt:__A5World.sleepQuilt(id)}))""",[m['dancer'],m['speaker']])
     for q in data:
      c=q['quilt'];assert c['slot']==q['slot'] and c['inside']>20 and c['minClearance']>=.02 and c['maxHeight']<1.25,c
     return data
    initial=await both_sleep()
    # Both entered by ordinary touch and walked without reload/teleport.
    work0=await page.evaluate("(ids)=>ids.map(id=>__A5World.stats().find(r=>r.id===id).sleepWork)",[m['dancer'],m['speaker']])
    # Measure real active render cadence and enforce the stable-hold work cap.
    active_budget=await page.evaluate("""async ids=>{const start=performance.now(),before=ids.map(id=>__A5World.sleepQuilt(id).samples),frames=[];let last=start;while(performance.now()-start<1800){await new Promise(requestAnimationFrame);const now=performance.now();frames.push(now-last);last=now;}const duration=performance.now()-start;frames.sort((a,b)=>a-b);return {duration,frames:frames.length,p95:frames[Math.floor((frames.length-1)*.95)],updates:ids.map((id,i)=>__A5World.sleepQuilt(id).samples-before[i])};}""",[m['dancer'],m['speaker']])
    assert active_budget['frames']>0 and all(0<=n<=active_budget['duration']/200+1 for n in active_budget['updates']),active_budget
    work1=await page.evaluate("(ids)=>ids.map(id=>__A5World.stats().find(r=>r.id===id).sleepWork)",[m['dancer'],m['speaker']])
    work_delta=[{k:b[k]-a[k] for k in a} for a,b in zip(work0,work1)]
    assert all(w['calls']>0 and 0<w['samples']<=w['calls'] and w['rotationWrites']<w['calls']*104 for w in work_delta),work_delta
    print('CAS_SLEEP_PAIR_ACTIVE_BUDGET '+json.dumps({**active_budget,'poseWork':work_delta}),flush=True)
    await budget(page,'sleep-pair-active')
    # Reproduce the owner's overhead-camera scenario, not just a wide view.
    assert await page.evaluate("(id)=>__A5World.focusMood(id,30,7,70)",m['dancer'])
    await page.wait_for_function("(id)=>{const z=document.getElementById('sleep-zzz-'+id),t=document.querySelector('.cas-scene-tag[data-resident-id='+id+']');return z&&!z.hidden&&z.textContent==='Zzz'&&t?.hidden}",arg=m['dancer'],timeout=15000)
    await budget(page,'sleep-pair-overhead')
    await page.locator('#view-toggle').tap()
    await page.locator('#viewport-health-open').tap()
    report=await page.locator('#viewport-health-details').inner_text()
    assert 'CAS perf v1' in report and '/near/75/6' in report,report
    print('CAS_SLEEP_CAMERA_DIAGNOSTIC '+report.replace('\n',' | '),flush=True)
    await page.locator('#viewport-health-close').tap()
    await page.locator('#pause-btn').tap()
    await page.wait_for_function("(id)=>__A5World.careFrame(id)?.input.paused",arg=m['dancer'],timeout=10000)
    initial=await both_sleep()
    assert {q['slot'] for q in initial}=={'left','right'} and {q['authored']['sex'] for q in initial}=={'female','male'},initial
    assert abs(initial[0]['authored']['pelvis'][0]-initial[1]['authored']['pelvis'][0])>1.0,initial
    print('CAS_SLEEP_PAIR_AUTHORED '+json.dumps(initial),flush=True)
    await page.screenshot(path=str(out/'world-motion-sleep-pair.png'))
    await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await rows(page,2)
    restored_pair=await both_sleep()
    assert [q['slot'] for q in restored_pair]==[q['slot'] for q in initial],restored_pair
    await page.locator('#pick-'+m['speaker']).tap()
    await page.locator('#plan-peek').tap()
    await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap()
    await page.locator('#queue-close').tap()
    await page.wait_for_function("""(m)=>{const f=__A5World.sleepEyeStatus(m.speaker),p=__A5World.sleepEyeStatus(m.dancer);return f?.restored&&!f.closed&&p?.closed&&__A5World.snapshot().people[m.speaker].actor.action===null}""",arg=m,timeout=15000)
    assert await page.locator('#sleep-zzz-'+m['speaker']).is_hidden()
    print('CAS_SLEEP_PAIR_RELOAD_CANCEL '+json.dumps(await page.evaluate("""(ids)=>ids.map(id=>({id,eyes:__A5World.sleepEyeStatus(id)}))""",[m['dancer'],m['speaker']])),flush=True)
    if await page.evaluate("(id)=>__A5World.careFrame(id).paused",m['dancer']):
     await page.locator('#pause-btn').tap()
    await page.wait_for_function("(id)=>{const f=__A5World.careFrame(id),t=f?.rig.special?.transition;return f?.input.care?.exitFromSleep===true&&t?.clip==='Mixamo_Getting_Up'&&t.weight>.1}",arg=m['speaker'],timeout=15000)
    wake=await page.evaluate("(id)=>__A5World.careFrame(id).rig.special.transition",m['speaker'])
    assert 0<=wake['supportLift']<=.045 and 80<wake['sourceFrame']<130,wake
    print('CAS_SLEEP_TRANSITION_WAKE_MALE '+json.dumps(wake),flush=True)
    await page.screenshot(path=str(out/'world-motion-bed-wake-male.png'))
    await page.wait_for_function("(x)=>{const a=__A5World.bedQuilt(x.bed,x.slot),b=__A5World.sleepQuilt(x.other);return a&&!a.active&&b?.active}",arg={'bed':initial[1]['quilt']['targetId'],'slot':initial[1]['slot'],'other':m['dancer']},timeout=15000)
    print('CAS_SLEEP_QUILT_PAIR_CANCEL '+json.dumps(await page.evaluate("(x)=>({cancelled:__A5World.bedQuilt(x.bed,x.slot),sleeping:__A5World.sleepQuilt(x.other)})",{'bed':initial[1]['quilt']['targetId'],'slot':initial[1]['slot'],'other':m['dancer']})),flush=True)
    await page.screenshot(path=str(out/'world-motion-sleep-pair-cancel.png'))
    await ctx.close()
    # Real purchased canopy at 90 degrees, same native slot and care pipeline.
    canopy_root=m['care']['canopyEntry']
    canopy_actions=[canopy_root['population']['residentsById'][id]['actor']['action'] for id in [m['dancer'],m['speaker']]]
    canopy_id=canopy_actions[0]['targetInstanceId']
    assert all(a['id']=='bed' and a['targetInstanceId']==canopy_id for a in canopy_actions),canopy_actions
    assert {a['bedSlot'] for a in canopy_actions}=={'left','right'},canopy_actions
    # Legacy starter furniture has no mandatory itemDefinitionId. Resolve
    # the exact native action target first, then verify its purchased SKU.
    canopy=next(i for i in canopy_root['world']['furniture']['instances'] if i['instanceId']==canopy_id)
    assert canopy.get('itemDefinitionId')=='bed.canopy' and canopy['yaw']==90 and canopy_id.startswith('shop-bed-'),canopy
    ctx,page=await fresh(canopy_root);await rows(page,2)
    await page.wait_for_function("(id)=>{const f=__A5World.bedBeddingFit(id);return f?.visible&&f.sku==='bed.canopy'&&f.changed===1027}",arg=canopy['instanceId'],timeout=15000)
    await page.wait_for_function("(ids)=>ids.every(id=>{const f=__A5World.careFrame(id),t=f?.rig.special?.transition;return f?.input.paused&&t?.clip==='Mixamo_Lying_Down'&&t.weight>0})",arg=[m['dancer'],m['speaker']],timeout=15000)
    print('CAS_BED_BEDDING_CANOPY '+json.dumps(await page.evaluate('(id)=>__A5World.bedBeddingFit(id)',canopy['instanceId'])),flush=True)
    assert await page.evaluate("(id)=>__LifeSimFocusObjectQA(id,30)",canopy['instanceId'])
    await page.evaluate("()=>new Promise(requestAnimationFrame)")
    await page.screenshot(path=str(out/'world-motion-bed-canopy-entry.png'))
    await page.locator('#pause-btn').tap()
    covered=await both_sleep()
    assert all(q['quilt']['targetId']==canopy['instanceId'] for q in covered),covered
    print('CAS_BED_CANOPY_SLEEP '+json.dumps(covered),flush=True)
    await page.screenshot(path=str(out/'world-motion-bed-canopy-sleep.png'))
    await ctx.close()
    completed.append('care');print('CAS_PHASE_PASS care',round(time.monotonic()-stage_started,2),flush=True)
   if scope in ('all','final'):
    stage_started=time.monotonic();print('CAS_PHASE_START final',flush=True)
    # Remaining native actions: actual configured rigs, native phase clocks,
    # independent bones, paused stability and visible non-root motion.
    for name,saved in m['finalStages'].items():
     kind='garden' if name.startswith('garden-') else name
     ctx,page=await fresh(saved,small=True);await rows(page,2)
     if kind=='intimacy':
      await page.wait_for_function("()=>document.querySelector('#intimacy-veil').classList.contains('visible')",timeout=30000)
      await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000)
      assert await page.locator('#intimacy-veil').evaluate("e=>e.classList.contains('visible')")
      await page.screenshot(path=str(out/'world-motion-final-intimacy.png'));await ctx.close();continue
     if kind=='evening':
      await page.wait_for_function("(id)=>__A5World.stats().some(r=>r.id===id&&r.visible&&!r.fallback&&r.mode==='Toyxyz_Idle_talking')",arg=m['dancer'],timeout=30000)
     else:
      await page.wait_for_function("(x)=>__A5World.stats().some(r=>r.id===x.id&&r.visible&&!r.fallback&&r.special?.kind===x.kind&&r.special.finite&&r.special.applied&&!r.specialError)",arg={'id':m['dancer'],'kind':kind},timeout=30000)
     first=await page.evaluate("(id)=>__A5World.stats().find(r=>r.id===id)",m['dancer'])
     await page.evaluate("(id)=>__A5World.focusResident(id)",m['dancer'])
     await page.wait_for_timeout(250)
     second=await page.evaluate("(id)=>__A5World.stats().find(r=>r.id===id)",m['dancer'])
     assert max(abs(a-b) for a,b in zip(first['pose'],second['pose']))<.0001,'final pause '+name
     if kind=='paint':
      assert first['special']['propVisible'],first
      target=await page.evaluate("async id=>(await import('/qa/furniture-snapshot-actor.mjs')).furnitureSnapshotActor(__A5World.snapshot(),id).action.targetInstanceId",m['dancer'])
      await page.wait_for_function("(id)=>{const s=window.__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.modelMeshes>0&&!s.fallbackEnabled&&s.overlays.some(o=>o.role==='paint-canvas'&&o.visible)}",arg=target,timeout=30000)
      print('FURNITURE_ACTIVE_PAINT',json.dumps(await page.evaluate("(id)=>__LifeSimFurnitureVisualQA()[id]",target)),flush=True)
     await page.screenshot(path=str(out/('world-motion-final-'+name+'.png')))
     await page.locator('#pause-btn').tap()
     await page.wait_for_function("(x)=>{const r=__A5World.stats().find(r=>r.id===x.id);return r?.visible&&!r.fallback&&r.pose.some((v,i)=>Math.abs(v-x.pose[i])>.001)}",arg={'id':m['dancer'],'pose':second['pose']},timeout=15000)
     await ctx.close()
    completed.append('final');print('CAS_PHASE_PASS final',round(time.monotonic()-stage_started,2),flush=True)
   assert not errors,errors
   expected=['admission','locomotion','overlays','kitchen','care','final'] if scope=='all' else [scope]
   assert completed==expected,(completed,expected)
   if scope=='all':
    result={'status':'PASS','engine':engine,'ids':seed['ids'][:2],'distinctBones':208,'admissionReloadExact':True,'fullHouseBlocked':True,'notices':lic,'nativeMove':True,'nativeDance':True,'nativeVerbalGesture':True,'nativeBookCarry':True,'pauseFreezesMotion':True,'nativeReadingOverlay':True,'nativeWateringOverlay':True,'nativeSwimOverlay':True,'nativeKitchenOverlays':['fridge','prep','cook','wash','meal','grill'],'nativeCare':['bed','shower','toilet'],'nativeFinalStages':list(m['finalStages']),'browserBudgets':budgets}
    (out/'a5f1-world.json').write_text(json.dumps(result,indent=2));print(json.dumps(result),flush=True)
   else:
    result={'status':'PASS','engine':engine,'scope':scope,'completed':completed,'browserBudgets':budgets}
    (out/('a5f1-world-'+scope+'.json')).write_text(json.dumps(result,indent=2));print(json.dumps(result),flush=True)
  finally:await browser.close();server.shutdown()
asyncio.run(asyncio.wait_for(main(),timeout=780 if scope=='all' else 420))

