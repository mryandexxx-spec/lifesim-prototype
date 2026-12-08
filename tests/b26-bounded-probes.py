"""Independent QA measurements; no production admission or save edits."""
import json,asyncio

async def performance_probe(page,who,folder):
 result=await page.evaluate("""async who=>{
  const pc=await import('playcanvas'),counts={positions:0,indices:0,digests:0};
  const pos=pc.Mesh.prototype.getPositions,ind=pc.Mesh.prototype.getIndices,digest=crypto.subtle.digest;
  const canonical=JSON.stringify(__A5World.snapshot());
  pc.Mesh.prototype.getPositions=function(...a){counts.positions++;return pos.apply(this,a)};
  pc.Mesh.prototype.getIndices=function(...a){counts.indices++;return ind.apply(this,a)};
  crypto.subtle.digest=function(...a){counts.digests++;return digest.apply(this,a)};
  __LifeSimStorageTimingsQA(true);
  try{
   for(let i=0;i<180;i++)await new Promise(requestAnimationFrame);
   const samples=__LifeSimStorageTimingsQA(true).filter(s=>s.id===who),values=samples.map(s=>s.ms).sort((a,b)=>a-b);
   return {who,frames:180,samples,counts,p95:values[Math.ceil(values.length*.95)-1],max:values.at(-1),canonicalUnchanged:canonical===JSON.stringify(__A5World.snapshot()),scope:'Actual late writer steady CPU in CI WebKit, not physical iPhone or full frame/GPU budget'};
  }finally{pc.Mesh.prototype.getPositions=pos;pc.Mesh.prototype.getIndices=ind;crypto.subtle.digest=digest;}
 }""",who)
 (folder/(who+'-steady-cost.json')).write_text(json.dumps(result,indent=2))
 assert len(result['samples'])>=170 and all(s['status']=='palm-contact-preview' for s in result['samples']),result
 assert result['counts']=={'positions':0,'indices':0,'digests':0} and result['canonicalUnchanged'],result
 assert result['p95']<=8,result
 print('B26_STEADY_COST_PASS',who,result['p95'],result['max'],flush=True)

async def unsupported_probe(*,fresh,rows,case,focus,probe,qualify,folder):
 who=case['who'];target=case['fixture'];ctx,page=await fresh(case['root'],small=True)
 read=lambda:page.evaluate(probe,{'who':who,'fixture':target})
 try:
  await rows(page,2)
  await page.wait_for_function("id=>__LifeSimFurnitureVisualQA?.()[id]?.phase==='ready'",arg=target)
  changed=await page.evaluate("""async who=>{
   const pc=await import('playcanvas'),app=pc.Application.getApplication(),rig=__LifeSimStorageBonesQA(who);
   if(!rig)throw Error('Actual source rig unavailable');
   const expected=new pc.Vec3(...rig.hands.R.wrist),found=new Set();
   for(const render of app.root.findComponents('render'))for(const mi of render.meshInstances||[])for(const b of mi.skinInstance?.bones||[])
    if(b.name==='wrist.R'&&b.getPosition().distance(expected)<1e-5)found.add(b);
   if(found.size!==1)throw Error('Ambiguous native source '+found.size);
   let model=[...found][0];while(model&&!model.anim)model=model.parent;
   const scale=model.getLocalScale().clone();model.setLocalScale(scale.clone().mulScalar(1.01));
   return {before:scale.toArray(),after:model.getLocalScale().toArray(),scope:'Disposable actual visual uniform scale changed before action admission; no domain mutation'};
  }""",who)
  await page.locator('#pick-'+who).tap()
  hit=await focus(page,target,35-case['yaw'],native_tap=True);assert hit['ok'],hit
  tap=hit['after']['nativeHit'];await page.touchscreen.tap(tap['x'],tap['y'])
  await page.locator('#action-sheet').wait_for(state='visible');await page.locator('#action-button').tap()
  if (await read())['paused']:await page.locator('#pause-btn').tap()
  await page.wait_for_function("id=>__LifeSimStorageReachQA?.(id)?.reason==='hand-calibration-unavailable'",arg=who,timeout=30000)
  await page.wait_for_function("id=>{const r=__A5World.stats().find(r=>r.id===id);return r?.mode==='Toyxyz_Action_interact'&&r.animationTime>.05}",arg=who,timeout=10000)
  await page.locator('#pause-btn').tap();rejected=await read();qualify(rejected)
  canonical=await page.evaluate('()=>__A5World.snapshot()');await page.wait_for_timeout(300);stable=await read()
  receipt={'change':changed,'rejected':rejected,'stable':stable,'canonicalUnchanged':canonical==await page.evaluate('()=>__A5World.snapshot()')}
  (folder/'unsupported-source.json').write_text(json.dumps(receipt,indent=2))
  assert rejected['paused'] and rejected['action']['phase']=='using',receipt
  assert all(c['status']=='unsupported-source' for c in rejected['reach']['calibrations'].values()),receipt
  assert stable['reach']['status']=='waiting' and receipt['canonicalUnchanged'],receipt
  assert stable['pose']['casStats']['mode']=='Toyxyz_Action_interact' and stable['pose']['casStats']['animationTime']>.05,receipt
  await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await rows(page,2)
  if (await read())['paused']:await page.locator('#pause-btn').tap()
  await page.wait_for_function("id=>__LifeSimStorageReachQA?.(id)?.status==='palm-contact-preview'",arg=who,timeout=30000)
  await page.locator('#pause-btn').tap()
  recovered=await read();qualify(recovered);receipt['recovered']=recovered
  assert recovered['skinCheck']['ready'],recovered
  (folder/'unsupported-source.json').write_text(json.dumps(receipt,indent=2))
  print('B26_UNSUPPORTED_SOURCE_PASS',who,flush=True)
 finally:await ctx.close()
