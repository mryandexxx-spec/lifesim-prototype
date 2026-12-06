/** WORLD-03 P1: actual paused native home/CAS plus scoped resource probes.
 * Diagnostic only. No production source edits, canonical travel or publication.
 */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,statSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {webkit} from 'playwright';

const dir='artifacts/world-03-p1';mkdirSync(dir,{recursive:true});
const fixture=JSON.parse(readFileSync('diagnostic/world-03/fixture.json','utf8'));
const plan=JSON.parse(readFileSync('diagnostic/world-03/config.json','utf8'));
const hash=s=>createHash('sha256').update(s).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const head=git('rev-parse','HEAD'),tree=git('rev-parse','HEAD^{tree}');
assert.equal(head,process.env.WORLD03_HEAD_SHA);
assert.equal(fixture.baseline,plan.baseline.commit);
assert.equal(hash(readFileSync('diagnostic/world-03/fixture.json')),process.env.WORLD03_FIXTURE_SHA256);
assert.equal(hash(readFileSync('diagnostic/world-03/config.json')),process.env.WORLD03_CONFIG_SHA256);
const changes=git('diff','--name-only',fixture.baseline,head).split('\n').filter(Boolean);
assert.ok(changes.every(p=>p.startsWith('diagnostic/world-03/')||p==='.github/workflows/world-03-resource-p1.yml'),changes.join('\n'));
for(const a of fixture.assets){assert.equal(git('rev-parse',head+':'+a.path),a.gitBlob);assert.equal(statSync(a.path).size,a.bytes);}
assert.equal(git('rev-parse',head+':tests/mob-r4-browser-seed.mjs'),plan.baseline.nativeSeedBlob);
execFileSync(process.execPath,['tests/mob-r4-browser-seed.mjs',dir+'/seed.json'],{stdio:'inherit'});
const seed=JSON.parse(readFileSync(dir+'/seed.json','utf8'));
const started=performance.now(),results=[],errors=[],network=[],requestIds=new Map();
let phase='boot',browser,context,page,releaseSlow=()=>{},missing=true;
const evidence=(status,error=null)=>{
 const out={id:'WORLD-03-P1',status,head,tree,baseline:fixture.baseline,
 protocolSha256:plan.privateProtocolSha256,configSha256:process.env.WORLD03_CONFIG_SHA256,fixtureSha256:process.env.WORLD03_FIXTURE_SHA256,
 elapsedMs:performance.now()-started,budgetMs:plan.budget.browserWallMs,engine:'Playwright WebKit 1.56.1',
 physicalIPhone:false,canonicalTravel:false,results,errors,network,...(error?{error:String(error.stack||error)}:{})};
 writeFileSync(dir+'/result.json',JSON.stringify(out,null,2)+'\n');return out;
};
const record=(stage,data={})=>{results.push({stage,...data,elapsedMs:performance.now()-started});evidence('running');console.log('WORLD03_P1',stage,JSON.stringify(data));};
const timeout=setTimeout(()=>{evidence('FAIL',Error('browser wall budget exhausted'));process.exit(1);},plan.budget.browserWallMs);
try{
 browser=await webkit.launch();
 context=await browser.newContext({viewport:plan.execution.viewport,isMobile:true,hasTouch:true,serviceWorkers:'block'});
 context.setDefaultTimeout(20000);
 await context.addInitScript(s=>{if(location.protocol==='http:'&&window.top===window){if(localStorage.getItem(s.key)===null)localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done');}},seed);
 page=await context.newPage();
 page.on('pageerror',e=>errors.push({kind:'pageerror',phase,message:e.message}));
 page.on('crash',()=>errors.push({kind:'crash',phase,message:'page crashed'}));
 page.on('console',m=>{if(m.type()==='error')errors.push({kind:'console',phase,message:m.text(),location:m.location()});});
 page.on('request',r=>{if(r.url().includes('world03-')||(phase==='foreign'&&r.url()==='http://127.0.0.1:8765/'+fixture.assets[0].path)){const requestId=requestIds.size+1;requestIds.set(r,requestId);network.push({event:'start',requestId,url:r.url(),phase,elapsedMs:performance.now()-started});}});
 page.on('response',r=>{if(r.url().includes('world03-'))network.push({event:'response',requestId:requestIds.get(r.request()),url:r.url(),status:r.status(),phase,elapsedMs:performance.now()-started});});
 page.on('requestfinished',r=>{if(r.url().includes('world03-'))network.push({event:'finished',requestId:requestIds.get(r),url:r.url(),phase,elapsedMs:performance.now()-started});});
 page.on('requestfailed',r=>{if(r.url().includes('world03-'))network.push({event:'failed',requestId:requestIds.get(r),url:r.url(),failure:r.failure(),phase,elapsedMs:performance.now()-started});});
 const slowGate=new Promise(resolve=>{releaseSlow=resolve;});
 let observedSlow;const slowObserved=new Promise(resolve=>{observedSlow=resolve;});
 await page.route('**/*world03-slow*',async route=>{observedSlow(route.request().url());await slowGate;await route.continue();});
 await page.route('**/*world03-missing*',async route=>{if(missing)await route.fulfill({status:404,contentType:'text/plain',body:'WORLD03 intentional missing resource'});else await route.continue();});
 await page.goto('http://127.0.0.1:8765/?world-read=qa&furniture=qa&garden-start-paused=1&lot-e1=qa',{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>window.__LifeSimWorldReadQA?.status().ready===true&&document.querySelector('#loading')?.hidden===true,null,{timeout:90000});
 await page.waitForFunction(ids=>{const r=window.__A5World?.stats();return r?.length===ids.length&&ids.every(id=>r.some(x=>x.id===id&&x.status==='ready'&&x.bones===104&&x.visible&&!x.fallback));},seed.ids,{timeout:90000});
 await page.evaluate(async({fixture,ids,transport})=>{
  const pc=await import('playcanvas'),{createCityCatalog,localToCity,cityToLocal}=await import('/src/city/catalog.js');
  const {createResourceCache,createSceneProbe}=await import('/diagnostic/world-03/resource-controller.mjs');
  const app=pc.Application.getApplication();if(!app)throw Error('native app missing');
  const check=(v,m)=>{if(!v)throw Error(m);};
  const nativeContainerMaxRetries=app.loader.getHandler('container').maxRetries;
  check(nativeContainerMaxRetries===transport.nativeContainerMaxRetries,'native container retry policy differs from frozen primary source');
  const frame=()=>new Promise(resolve=>app.once('postrender',()=>requestAnimationFrame(resolve)));
  for(let i=0;i<180&&app.assets.list().some(a=>a.loading);i++)await frame();
  check(!app.assets.list().some(a=>a.loading),'native resources did not settle');
  for(let i=0;i<5;i++)await frame();
  const rootBytes=window.__LifeSimWorldReadQA.rootBytes(),nativeRoot=JSON.parse(rootBytes);
  check(nativeRoot.paused===true,'native not paused');
  const people=window.__LifeSimWorldReadQA.read();
  check(people.ok&&people.view.localIds.length===4,'four native residents required');
  check(ids.every(id=>people.view.localIds.includes(id)),'CAS IDs not native members');
  const roots=app.root.children.map(node=>({node,enabled:node.enabled,parent:node.parent}));
  const resources=app.assets.list().map(asset=>({asset,resource:asset.resource,resources:[...asset.resources],url:asset.file?.url,urlOwner:asset.file?.url?app.assets.getByUrl(asset.file.url):null}));
  const cas=window.__A5World.stats().map(x=>({id:x.id,status:x.status,bones:x.bones,visible:x.visible,fallback:x.fallback}));
  const originalCameras=app.root.findComponents('camera').map(camera=>({camera,enabled:camera.enabled}));
  function captureRender(root){
   const components=[...root.findComponents('render'),...root.findComponents('model')];
   const instances=[...new Set(components.flatMap(c=>c.meshInstances??c.model?.meshInstances??[]))];
   check(instances.length>0,'render witness is empty');
   return instances.map(mi=>({mi,node:mi.node,parent:mi.node.parent,mesh:mi.mesh,vb:mi.mesh?.vertexBuffer,ibs:[...(mi.mesh?.indexBuffer??[])],material:mi.material,skin:mi.skinInstance,skinResource:mi.skinInstance?.skin,bones:[...(mi.skinInstance?.bones??[])],boneTexture:mi.skinInstance?.boneTexture,morph:mi.morphInstance}));
  }
  function assertRender(rows){
   for(const r of rows){
    check(r.mi.node===r.node&&r.node.parent===r.parent,'render node lost');
    check(r.mi.mesh===r.mesh&&r.mesh?.vertexBuffer===r.vb&&r.vb&&app.graphicsDevice.buffers.has(r.vb),'vertex buffer lost');
    check(r.mesh.indexBuffer.length===r.ibs.length&&r.ibs.every((ib,i)=>r.mesh.indexBuffer[i]===ib&&(!ib||app.graphicsDevice.buffers.has(ib))),'index buffer lost');
    check(r.mi.material===r.material&&r.material?.meshInstances.has(r.mi),'material binding lost');
    check(r.mi.skinInstance===r.skin&&r.mi.morphInstance===r.morph,'skin/morph instance lost');
    if(r.skin){check(r.skin.skin===r.skinResource&&(r.skin.bones??[]).length===r.bones.length&&r.bones.every((b,i)=>r.skin.bones[i]===b),'skin bones lost');if(r.boneTexture)check(r.skin.boneTexture===r.boneTexture&&r.boneTexture.device===app.graphicsDevice,'bone texture lost');}
   }
   return {meshInstances:rows.length,vertexBuffers:new Set(rows.map(r=>r.vb)).size,indexBuffers:new Set(rows.flatMap(r=>r.ibs).filter(Boolean)).size,skins:rows.filter(r=>r.skin).length};
  }
  const nativeRender=captureRender(app.root);assertRender(nativeRender);
  const cameraState=camera=>{const p=camera.entity.getPosition(),q=camera.entity.getRotation(),c=camera.clearColor;return {entity:camera.entity.name,enabled:camera.enabled,fov:camera.fov,nearClip:camera.nearClip,farClip:camera.farClip,projection:camera.projection,clearColor:{r:c.r,g:c.g,b:c.b,a:c.a},position:{x:p.x,y:p.y,z:p.z},rotation:{x:q.x,y:q.y,z:q.z,w:q.w}};};
  const renderSettings=()=>({device:app.graphicsDevice.deviceType,width:app.graphicsDevice.width,height:app.graphicsDevice.height,clientWidth:app.graphicsDevice.canvas.clientWidth,clientHeight:app.graphicsDevice.canvas.clientHeight,dpr:devicePixelRatio,exposure:app.scene.exposure,toneMapping:app.scene.toneMapping,cameras:app.root.findComponents('camera').map(cameraState)});
  const cache=createResourceCache({app,pc,assets:fixture.assets,urlFor:a=>'/'+a.path+'?world03-owned='+a.gitBlob});
  const checked=createCityCatalog(fixture.catalog);check(checked.ok,checked.reason);
  const probe=createSceneProbe({app,pc,cache,catalog:checked.catalog,manifests:fixture.manifests});
  const allCatalog={...fixture.catalog,districts:[...fixture.catalog.districts,fixture.heldOut.district],lots:[...fixture.catalog.lots,...fixture.heldOut.lots],portals:[...fixture.catalog.portals,...fixture.heldOut.portals],edges:[...fixture.catalog.edges,...fixture.heldOut.edges]};
  const extended=createCityCatalog(allCatalog);check(extended.ok,extended.reason);
  const probe3=createSceneProbe({app,pc,cache,catalog:extended.catalog,manifests:fixture.manifests});
  let cameraNode=null;
  function assertNative(){
   check(app.loader.getHandler('container').maxRetries===nativeContainerMaxRetries,'native retry policy mutated');
   check(window.__LifeSimWorldReadQA.rootBytes()===rootBytes,'native root changed');
   for(const r of roots)check(r.node.parent===r.parent,'native root reparented/destroyed '+r.node.name);
   for(const r of resources){check(app.assets.get(r.asset.id)===r.asset&&r.asset.resource===r.resource&&r.asset.resources.length===r.resources.length&&r.resources.every((v,i)=>r.asset.resources[i]===v),'native asset changed '+r.asset.name);if(r.url)check(r.asset.file?.url===r.url&&app.assets.getByUrl(r.url)===r.urlOwner,'native URL index changed '+r.asset.name);for(const resource of r.resources)if(resource instanceof pc.Texture)check(resource.device===app.graphicsDevice,'native texture destroyed '+r.asset.name);}
   const now=window.__A5World.stats();check(cas.every(x=>now.some(y=>y.id===x.id&&y.status===x.status&&y.bones===x.bones&&y.visible===x.visible&&!y.fallback)),'CAS representation lost');
   return {nativeAssets:resources.length,nativeRoots:roots.length,actorIds:people.view.localIds,cas,renderWitness:assertRender(nativeRender)};
  }
  const rawPoint=(c,lotId,p)=>{const l=c.lots.find(x=>x.id===lotId),d=c.districts.find(x=>x.id===l.districtId);const step=(t,p)=>({x:t.x+Math.cos(t.yaw)*p.x-Math.sin(t.yaw)*p.z,z:t.z+Math.sin(t.yaw)*p.x+Math.cos(t.yaw)*p.z});return step(d.transform,step(l.transform,p));};
  function assertTransform(token,raw=allCatalog,compiled=extended.catalog,oracleLotId=token.lotId){
   const errors=[];
   const points=fixture.expected.cityPointsByLot[oracleLotId];
   check(points?.length===fixture.expected.pointSamples.length,'frozen transform oracle missing');
   for(const [i,p] of fixture.expected.pointSamples.entries()){
    const expected=points[i],analytic=rawPoint(raw,token.lotId,p),mapped=token.root.getWorldTransform().transformPoint(new pc.Vec3(p.x,0,p.z));
    const cpu=localToCity(compiled,token.lotId,p),back=cityToLocal(compiled,token.lotId,cpu.point);
    check(cpu.ok&&back.ok,'transform API rejected');
    const cpuError=Math.max(Math.abs(expected.x-cpu.point.x),Math.abs(expected.z-cpu.point.z),Math.abs(analytic.x-expected.x),Math.abs(analytic.z-expected.z),Math.abs(back.point.x-p.x),Math.abs(back.point.z-p.z));
    const renderError=Math.max(Math.abs(expected.x-mapped.x),Math.abs(expected.z-mapped.z));
    check(cpuError<=fixture.expected.transformTolerance,'CPU transform mismatch');
    check(renderError<=fixture.expected.renderTransformTolerance,'render transform mismatch');errors.push({local:p,expected,cpu:cpu.point,render:{x:mapped.x,z:mapped.z},cpuError,renderError});
   }
   const orientation=fixture.expected.orientationByLot[oracleLotId],axis=token.root.getWorldTransform().transformVector(new pc.Vec3(1,0,0));
   check(orientation&&Math.max(Math.abs(axis.x-orientation.positiveXCityAxis.x),Math.abs(axis.z-orientation.positiveXCityAxis.z))<=fixture.expected.renderTransformTolerance,'render transform mismatch: orientation');
   return {samples:errors,orientation:{expected:orientation.positiveXCityAxis,render:{x:axis.x,z:axis.z}}};
  }
  async function focus(token){
   if(!cameraNode){cameraNode=new pc.Entity('World03ProbeCamera');cameraNode.addComponent('camera',{clearColor:new pc.Color(.72,.80,.85),fov:48,nearClip:.1,farClip:300});app.root.addChild(cameraNode);}
   for(const x of originalCameras)x.camera.enabled=false;
   const renderers=token.root.findComponents('render'),bounds=new pc.BoundingBox();let first=true;
   for(const r of renderers)for(const m of r.meshInstances){if(first){bounds.copy(m.aabb);first=false;}else bounds.add(m.aabb);}
   check(!first&&renderers.length>0,'empty probe geometry');
   const center=bounds.center,extent=Math.max(bounds.halfExtents.x,bounds.halfExtents.y,bounds.halfExtents.z,1);
   cameraNode.setPosition(center.x+extent*3,center.y+extent*2.7,center.z+extent*4.2);cameraNode.lookAt(center);
   await frame();await frame();
   const screen=cameraNode.camera.worldToScreen(center),draws=app.stats.drawCalls?.total;
   check(screen.x>=0&&screen.y>=0&&screen.x<=app.graphicsDevice.width&&screen.y<=app.graphicsDevice.height,'probe outside viewport');
   check(Number.isFinite(draws)&&draws>0,'draw-call metric unavailable');
   return {meshComponents:renderers.length,drawCalls:draws,center:{x:center.x,y:center.y,z:center.z},extent,screen:{x:screen.x,y:screen.y,z:screen.z},settings:renderSettings()};
  }
  async function restoreCamera(){if(cameraNode){cameraNode.destroy();cameraNode=null;}for(const x of originalCameras)x.camera.enabled=x.enabled;await frame();await frame();for(const r of roots)check(r.node.enabled===r.enabled,'native enable changed '+r.node.name);}
  async function samples(){const series=[];for(let j=0;j<3;j++){const ms=[];let before=performance.now();for(let i=0;i<24;i++){await frame();const now=performance.now();ms.push(now-before);before=now;}const sorted=[...ms].sort((a,b)=>a-b);series.push({ms,p50:sorted[12],p95:sorted[22],drawCalls:app.stats.drawCalls?.total??null});}return series;}
  window.__W03={pc,app,check,frame,cache,probe,probe3,fixture,nativeContainerMaxRetries,catalog:checked.catalog,extended:extended.catalog,createCityCatalog,createResourceCache,createSceneProbe,assertNative,assertTransform,captureRender,assertRender,renderSettings,rawPoint,allCatalog,focus,restoreCamera,samples,tokens:[],timings:[],baselineAssetCount:resources.length,baselineRootCount:roots.length};
  return {...assertNative(),nativeContainerMaxRetries,settings:renderSettings()};
 },{fixture,ids:seed.ids,transport:plan.transport}).then(v=>record('native-baseline',v));
 assert.equal(network.length,0,'diagnostic assets loaded before request');
 const before=await page.evaluate(()=>__W03.samples());record('home-frames-before',{series:before});
 await page.screenshot({path:dir+'/01-home-before.png'});

 phase='shared';
 const shared=await page.evaluate(async()=>{
  const w=__W03,key=w.fixture.assets[0].key,one=w.cache.acquire(key),two=w.cache.acquire(key);
  const pending=w.cache.stats();w.check(pending.pending===1&&pending.consumers===2,'shared in-flight acquisition not deduplicated');
  const [first,second]=await Promise.all([one,two]);w.check(first.resource===second.resource,'shared request resources differ');
  const a=await w.probe.stage(w.fixture.catalog.lots[0].id);w.check(a.ready&&w.probe.commit(a),'activate A');
  const b=await w.probe.stage(w.fixture.catalog.lots[1].id);w.check(b.ready,'stage shared B');
  w.check(a.leases[0].resource===b.leases[0].resource,'container not shared');
  w.check(a.root!==b.root,'render roots aliased');
  const bRender=w.captureRender(b.root),beforeRelease=w.assertRender(bRender);
  first.release();second.release();
  const sharedStats=w.cache.stats();
  w.check(sharedStats.consumers===2,'stage consumers are not exact');
  w.check(w.probe.commit(b),'commit B');await w.frame();
  w.check(b.leases[0].asset.resource===b.leases[0].resource&&b.root.findComponents('render').length>0,'B broken by release A');
  const afterRelease=w.assertRender(bRender),transforms=w.assertTransform(b),visible=await w.focus(b);w.tokens=[a,b];
  return {pending,sharedStats,after:w.cache.stats(),probe:w.probe.stats(),beforeRelease,afterRelease,transforms,visible,native:w.assertNative()};
 });record('shared-release-survives',shared);
 await page.screenshot({path:dir+'/02-shared-active.png'});
 const initialOwnedRequests=network.filter(x=>x.event==='start'&&x.url.includes('world03-owned'));
 assert.equal(initialOwnedRequests.length,1,'shared acquisition dedup required');

 phase='foreign';
 record('foreign-resource-denied',await page.evaluate(async()=>{
  const w=__W03,nativeUrl=new URL('/'+w.fixture.assets[0].path,location.href).href;
  const foreign=w.app.assets.list().find(a=>a.type==='container'&&a.file?.url&&new URL(a.file.url,location.href).href===nativeUrl);
  w.check(foreign,'exact native sofa URL missing');const resource=foreign.resource,count=w.app.assets.list().length,mapping=w.app.assets.getByUrl(foreign.file.url);
  w.check(mapping===foreign,'native URL index mismatch before probe');
  const c=w.createResourceCache({app:w.app,pc:w.pc,assets:[{key:'foreign',type:foreign.type,path:foreign.file.url}],urlFor:a=>a.path});let reason;
  try{const lease=await c.acquire('foreign');lease.release();throw Error('foreign adoption accepted');}catch(e){reason=String(e);w.check(!reason.includes('foreign adoption accepted'),'foreign adoption accepted');}
  await c.clear();w.check(w.app.assets.get(foreign.id)===foreign&&foreign.resource===resource&&w.app.assets.list().length===count&&w.app.assets.getByUrl(foreign.file.url)===mapping,'foreign resource mutated');
  const denied=c.stats();w.check(denied.starts===0&&denied.refused===1,'foreign refusal occurred after transport');
  return {reason,nativeUrl,registryUrl:foreign.file.url,assetId:foreign.id,denied,native:w.assertNative()};
 }));
 assert.equal(network.filter(x=>x.event==='start'&&x.phase==='foreign').length,0,'foreign denial started transport');

 phase='missing-setup';
 await page.evaluate(async()=>{
  const w=__W03;w.probe.clear();await w.cache.clear();
  const c=w.createResourceCache({app:w.app,pc:w.pc,assets:w.fixture.assets,urlFor:a=>'/'+a.path+(a.key===w.fixture.assets[0].key?'?world03-missing=':'?world03-retained=')+a.gitBlob});
  const p=w.createSceneProbe({app:w.app,pc:w.pc,cache:c,catalog:w.catalog,manifests:w.fixture.manifests});
  const old=await p.stage(w.fixture.catalog.lots[2].id);w.check(old.ready&&p.commit(old),'missing-case source scene failed');await w.frame();
  const render=w.captureRender(old.root);w.assertRender(render);w.extra={c,p,old,render,beforeFailure:c.stats()};
 });
 phase='missing';
 record('missing-preserves-active',await page.evaluate(async()=>{
  const w=__W03,{c,p,old,render,beforeFailure}=w.extra;
  const failed=await p.stage(w.fixture.catalog.lots[0].id);w.check(!failed.ready&&failed.status==='failed','missing resource accepted');
  w.check(p.stats().activeLotId===old.lotId&&old.root?.enabled&&old.leases[0].asset.resource===old.leases[0].resource,'old active scene lost');
  const afterFailure=c.stats();w.check(afterFailure.starts-beforeFailure.starts===1&&afterFailure.failures-beforeFailure.failures===1&&afterFailure.completions-beforeFailure.completions===0,'missing case must exhaust exactly one logical load');w.extra.afterFailure=afterFailure;
  return {status:failed.status,error:String(failed.error),beforeFailure,afterFailure,active:p.stats(),retainedRender:w.assertRender(render),native:w.assertNative()};
 }));
 missing=false;phase='retry';
 record('manual-retry-start',{logicalRetryNumber:1,nativeContainerMaxRetries:plan.transport.nativeContainerMaxRetries});
 record('retry-after-404',await page.evaluate(async()=>{const w=__W03,{c,p,afterFailure}=w.extra;const t=await p.stage(w.fixture.catalog.lots[0].id);w.check(t.ready&&p.commit(t),'retry did not recover');await w.frame();const afterRetry=c.stats();w.check(afterRetry.starts-afterFailure.starts===1&&afterRetry.completions-afterFailure.completions===1&&afterRetry.failures-afterFailure.failures===0,'manual retry must be exactly one successful logical load');p.clear();await c.clear();await c.settled();w.extra=null;return {status:t.status,afterRetry,cache:c.stats(),native:w.assertNative()};}));

 phase='delayed';
 await page.evaluate(()=>{
  const w=__W03,c=w.createResourceCache({app:w.app,pc:w.pc,assets:w.fixture.assets,urlFor:a=>'/'+a.path+(a.key===w.fixture.assets[0].key?'?world03-slow=':'?world03-fast=')+a.gitBlob});
  const p=w.createSceneProbe({app:w.app,pc:w.pc,cache:c,catalog:w.catalog,manifests:w.fixture.manifests});
  const pending=p.stage(w.fixture.catalog.lots[0].id);w.late={c,p,pending};return {pending:!!p.pending()};
 });
 await page.waitForFunction(()=>__W03.late.p.pending()!==null);
 const slowUrl=await slowObserved;record('slow-response-held',{url:slowUrl,observedRequests:network.filter(x=>x.event==='start'&&x.url===slowUrl)});
 assert.ok(network.some(x=>x.event==='start'&&x.url===slowUrl),'delayed request must start before new stage');
 // New valid stage supersedes the pending old stage before its real HTTP response.
 record('superseding-ready-before-old-response',await page.evaluate(async()=>{const w=__W03,{p}=w.late;const b=await p.stage(w.fixture.catalog.lots[2].id);w.check(b.ready&&p.commit(b),'new stage failed');await w.frame();w.late.current=b;w.late.render=w.captureRender(b.root);return {probe:p.stats(),render:w.assertRender(w.late.render),native:w.assertNative()};}));
 assert.ok(!network.some(x=>x.event==='response'&&x.url===slowUrl),'old response arrived before new commit');
 record('release-slow-after-new-commit',{url:slowUrl});releaseSlow();
 record('late-result-cannot-activate',await page.evaluate(async()=>{const w=__W03,{p,c,pending,current,render}=w.late;const a=await pending;await c.settled();w.check(!p.commit(a),'stale activation accepted');w.check(current.root&&current.leases[0].asset.resource===current.leases[0].resource,'late result disposed current');await w.frame();const retainedRender=w.assertRender(render),stats=p.stats();p.clear();await c.clear();await c.settled();w.late=null;return {staleStatus:a.status,stats,retainedRender,cleared:c.stats(),native:w.assertNative()};}));

 phase='explicit-cancel';
 record('cancel-pending-and-ready',await page.evaluate(async()=>{
  const w=__W03,p=w.probe;const pending=p.stage(w.fixture.catalog.lots[0].id);
  w.check(p.pending()?.status==='loading','pending cancellation not exercised');w.check(p.cancel(),'pending cancel rejected');
  const cancelled=await pending;await w.cache.settled();w.check(cancelled.status==='cancelled'&&!p.commit(cancelled),'cancelled stage activated');
  const ready=await p.stage(w.fixture.catalog.lots[1].id);w.check(ready.ready&&p.cancel(ready),'ready cancel rejected');w.check(!p.commit(ready),'ready cancel activated');
  p.clear();await w.cache.clear();return {cancelled:cancelled.status,ready:ready.status,cache:w.cache.stats(),native:w.assertNative()};
 }));

 phase='cycles';
 record('twenty-cycles-and-heldout',await page.evaluate(async()=>{
  const w=__W03,rows=[];w.probe.clear();
  const lotIds=w.allCatalog.lots.map(l=>l.id);
  for(let i=0;i<w.fixture.expected.cycleCount;i++){
   const at=performance.now(),token=await w.probe3.stage(lotIds[i%lotIds.length]);w.check(token.ready,'cycle stage');
   const staged=w.probe3.stats(),engineRoots=w.app.root.children.filter(n=>n.name.startsWith('World03Probe:')).length;
   w.check(staged.activeRoots<=1&&staged.stagedRoots<=1&&engineRoots<=2,'staging root bound');
   w.check(w.probe3.commit(token),'cycle commit');await w.frame();
   const transform=w.assertTransform(token);rows.push({i,lotId:token.lotId,ms:performance.now()-at,staged,engineRoots,cache:w.cache.stats(),probe:w.probe3.stats(),transform});w.last=token;
   const st=w.probe3.stats();w.check(st.activeRoots<=1&&st.stagedRoots<=1,'scene root bound');
  }
  const visible=await w.focus(w.last);return {rows,visible,native:w.assertNative()};
 }));
 await page.screenshot({path:dir+'/03-heldout-district.png'});

 phase='renamed-reordered';
 record('renamed-reordered-data-only',await page.evaluate(async()=>{
  const w=__W03;w.probe3.clear();await w.cache.clear();const clone=JSON.parse(JSON.stringify(w.allCatalog)),names=new Map();
  for(const rows of [clone.districts,clone.lots,clone.portals,clone.edges])for(const x of rows)names.set(x.id,'renamed-'+x.id);
  for(const rows of [clone.districts,clone.lots,clone.portals,clone.edges]){for(const x of rows){x.id=names.get(x.id);for(const key of ['districtId','lotId','from','to'])if(x[key])x[key]=names.get(x[key]);}rows.reverse();}
  clone.cityId='renamed-p1-city';const made=w.createCityCatalog(clone);w.check(made.ok,made.reason);
  const p=w.createSceneProbe({app:w.app,pc:w.pc,cache:w.cache,catalog:made.catalog,manifests:w.fixture.manifests}),rows=[];
  for(const old of w.allCatalog.lots){const id=names.get(old.id),token=await p.stage(id);w.check(token.ready&&p.commit(token),'renamed stage failed');await w.frame();rows.push({id,transform:w.assertTransform(token,clone,made.catalog,old.id)});}
  p.clear();await w.cache.clear();return {rows,native:w.assertNative()};
 }));

 phase='negative-controls';
 record('actual-shared-unload-negative',await page.evaluate(async()=>{
  const w=__W03;w.probe3.clear();await w.cache.clear();
  const a=await w.cache.acquire(w.fixture.assets[0].key),b=await w.cache.acquire(w.fixture.assets[0].key);
  w.check(a.resource===b.resource,'negative source not shared');
  const root=b.resource.instantiateRenderEntity();root.name='World03ProbeNegativeSurvivor';w.app.root.addChild(root);await w.frame();
  const render=w.captureRender(root),before=w.assertRender(render);
  a.asset.unload();let reason=null;try{w.assertRender(render);}catch(error){reason=String(error);}
  const wrapperChanged=b.asset.resource!==b.resource;root.destroy();
  w.check(wrapperChanged&&reason,'broken consumer accounting escaped the live render witness');
  a.release();b.release();await w.cache.clear();return {caught:true,reason,wrapperChanged,before,cache:w.cache.stats(),native:w.assertNative()};
 }));
 record('stale-and-transform-negative',await page.evaluate(async()=>{
  const w=__W03,a=await w.probe3.stage(w.fixture.catalog.lots[0].id),b=await w.probe3.stage(w.fixture.heldOut.lots[0].id);
  w.check(b.ready&&w.probe3.commit(b),'negative setup');w.check(!w.probe3.commit(a),'stale token admitted');
  const fake={...a,generation:b.generation};w.check(!w.probe3.commit(fake),'forged current generation admitted');
  const caught=[];
  const expectRejected=(name,token,mutate)=>{
   const position=token.root.getPosition().clone(),rotation=token.root.getRotation().clone();
   w.assertTransform(token);mutate();let reason=null;
   try{w.assertTransform(token);}catch(error){reason=String(error);}
   token.root.setPosition(position);token.root.setRotation(rotation);w.assertTransform(token);
   w.check(reason?.includes('render transform mismatch'),name+' escaped the independent transform collector');caught.push({name,reason});
  };
  const first=w.fixture.catalog.lots[0],firstDistrict=w.allCatalog.districts.find(d=>d.id===first.districtId),firstOrigin=w.fixture.expected.cityPointsByLot[first.id][0];
  expectRejected('first-lot-substitution',b,()=>{b.root.setPosition(firstOrigin.x,0,firstOrigin.z);b.root.setEulerAngles(0,-(first.transform.yaw+firstDistrict.transform.yaw)*180/Math.PI,0);});
  const c=await w.probe3.stage(w.fixture.catalog.lots[1].id);w.check(c.ready&&w.probe3.commit(c),'rotation negative setup');
  const lot=w.allCatalog.lots.find(l=>l.id===c.lotId),district=w.allCatalog.districts.find(d=>d.id===lot.districtId),yaw=lot.transform.yaw+district.transform.yaw;
  expectRejected('radians-treated-as-degrees',c,()=>c.root.setEulerAngles(0,-yaw,0));
  expectRejected('opposite-xz-sign',c,()=>c.root.setEulerAngles(0,yaw*180/Math.PI,0));
  w.probe3.clear();await w.cache.clear();return {staleRejected:true,forgedRejected:true,geometryControls:caught};
 }));

 phase='restore';
 record('native-home-restored',await page.evaluate(async()=>{const w=__W03;w.probe.clear();w.probe3.clear();await w.cache.clear();await w.cache.settled();await w.restoreCamera();w.check(w.app.assets.list().length===w.baselineAssetCount,'owned asset/subasset leak');w.check(w.app.root.children.length===w.baselineRootCount,'owned root leak');return {cache:w.cache.stats(),native:w.assertNative()};}));
 const after=await page.evaluate(()=>__W03.samples());record('home-frames-after',{series:after});
 await page.screenshot({path:dir+'/04-home-after.png'});
 // Preserve every error; only the declared missing-resource HTTP console event is allowed.
 const unexpected=errors.filter(e=>!(e.kind==='console'&&e.phase==='missing'&&/404|WORLD03 intentional missing resource|Error loading.*world03-missing/.test(e.message)));
 assert.deepEqual(unexpected,[],'unexpected browser/engine errors');
 assert.ok(network.some(x=>x.event==='response'&&x.status===404&&x.url.includes('world03-missing')),'actual 404 response absent');
 assert.ok(network.some(x=>x.event==='response'&&x.status===200&&x.url.includes('world03-missing')),'successful retry response absent');
 const missingEvents=network.filter(x=>x.url.includes('world03-missing')),starts=missingEvents.filter(x=>x.event==='start');
 const failedStarts=starts.filter(x=>x.phase==='missing'),retryStarts=starts.filter(x=>x.phase==='retry');
 const failedStage=results.find(x=>x.stage==='missing-preserves-active'),manualRetry=results.find(x=>x.stage==='manual-retry-start');
 assert.equal(plan.transport.failedHttpAttempts,1+plan.transport.nativeContainerMaxRetries,'transport expectation must come from the frozen native retry policy');
 assert.equal(failedStarts.length,plan.transport.failedHttpAttempts,'one failed logical load must exhaust the exact native HTTP retry policy');
 assert.equal(retryStarts.length,plan.transport.explicitRetryLoads,'one explicit successful logical retry required');
 assert.equal(starts.length,failedStarts.length+retryStarts.length,'unexpected missing-resource transport phase');
 assert.ok(failedStage.elapsedMs<manualRetry.elapsedMs,'manual retry before logical failure');
 for(const start of starts){
  const responses=missingEvents.filter(x=>x.event==='response'&&x.requestId===start.requestId);assert.equal(responses.length,1,'each missing-case request needs one actual response');
  assert.equal(missingEvents.filter(x=>x.event==='finished'&&x.requestId===start.requestId).length,1,'each HTTP response must complete under the same request ID');
  const response=responses[0],expectedStatus=start.phase==='missing'?404:200;assert.equal(response.status,expectedStatus);
  if(start.phase==='missing'){assert.ok(start.elapsedMs<failedStage.elapsedMs&&response.elapsedMs<failedStage.elapsedMs,'failed transport crossed the logical failure barrier');}
  else assert.ok(start.elapsedMs>manualRetry.elapsedMs&&response.elapsedMs>manualRetry.elapsedMs,'retry transport preceded the explicit retry marker');
 }
 assert.equal(missingEvents.filter(x=>x.event==='failed').length,0,'HTTP errors must be completed responses, not transport failures');
 assert.equal(missingEvents.filter(x=>x.event==='response').length,starts.length,'unmatched missing-case response');
 record('native-retry-transport-proof',{nativeContainerMaxRetries:plan.transport.nativeContainerMaxRetries,failedLogicalLoads:1,failedHttpAttempts:failedStarts.length,explicitLogicalRetries:1,retryHttpAttempts:retryStarts.length,requestIds:starts.map(x=>x.requestId)});
 assert.ok(network.some(x=>x.event==='response'&&x.status===200&&x.url.includes('world03-slow')),'actual delayed response absent');
 assert.ok(performance.now()-started<plan.budget.browserWallMs);
 const bytes=readdirSync(dir).reduce((n,f)=>n+statSync(dir+'/'+f).size,0);assert.ok(bytes<plan.budget.artifactMaximumBytes,'artifact size gate');
 console.log('WORLD03_P1_RESULT',JSON.stringify(evidence('PASS')));
}catch(error){
 evidence('FAIL',error);if(page)await page.screenshot({path:dir+'/failure.png'}).catch(()=>{});console.error(error);process.exitCode=1;
}finally{
 clearTimeout(timeout);releaseSlow();await context?.close().catch(()=>{});await browser?.close().catch(()=>{});
}
