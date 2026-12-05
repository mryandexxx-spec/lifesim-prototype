/** Graphics baseline runner. Uses the real assembled site, no production module
 * interception, mock renderer, gameplay instrumentation or owner save.
 * Short qualification windows by default; full windows only after qualification.
 */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {webkit,chromium} from 'playwright';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {enqueueAction} from '../src/action-queue.js';
import {findPath,isWalkable} from '../src/navigation.js';
import {residentCollisionFree} from '../src/resident-activity-runtime.js';
import {restoreMind} from '../src/psychology.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {prepareIndependentCheckpointMigration} from '../src/independent-migration-stage.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {summarize,frameReport} from './gfx-01-metrics.mjs';

const engine=process.argv[2]??'webkit';
assert.ok(['webkit','chromium'].includes(engine));
const full=true,warmMs=2000,windowMs=30000,repeats=1;
const sha=v=>createHash('sha256').update(v).digest('hex');
const copy=v=>JSON.parse(JSON.stringify(v));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const passport=JSON.parse(readFileSync('gfx-site-passport.json','utf8'));
const packageJson=JSON.parse(readFileSync('package.json','utf8'));
const installedEngine=JSON.parse(readFileSync('node_modules/playcanvas/package.json','utf8')).version;
const pinnedEngine=packageJson.devDependencies?.playcanvas;
assert.equal(installedEngine,pinnedEngine,'installed engine must equal pinned devDependency');
assert.equal(pinnedEngine,'2.24.1','pinned baseline engine');
const dir='artifacts/gfx-04/dynamic/'+engine;
mkdirSync(dir,{recursive:true});
const report={schema:1,qualificationOnly:!full,engine,engineVersion:pinnedEngine,
  head:git('rev-parse','HEAD'),headTree:git('rev-parse','HEAD^{tree}'),
  site:{head:passport.head,tree:passport.tree,fileCount:passport.fileCount,bytes:passport.siteBytes,passportSha256:sha(readFileSync('gfx-site-passport.json'))},
  platform:process.platform,arch:process.arch,runner:process.env.RUNNER_OS??null,
  warmMs,windowMs,repeats,serviceWorkers:'blocked; warm reload is browser-cache-only',
  physicalDevice:false,measurements:[],errors:[]};
const writeReport=()=>writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
function fixture(n,minutes,phase){
  let root=loadHousehold(copy(newHousehold('2026-11-21')));
  root.minutes=minutes;root.otherSim.minutes=minutes;root.shop.credits=30000;
  setHouseholdAutonomy(root,false);
  const poolStart=outdoorCellAt(18.25,8.25);
  root.world.outdoors={...root.world.outdoors,revision:1,pools:[{poolId:'pool-1',
    cells:Array.from({length:16},(_,i)=>poolStart+Math.floor(i/4)*64+i%4).sort((a,b)=>a-b)}],
    poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:poolStart,side:'west',purchasePriceCredits:120}],
    nextPoolId:2,nextFixtureId:2,poolTxnSeq:1};
  for(const [itemId,x,z] of [['garden.herb.mint',19,11],['garden.bench',18,-8]]){
    const proposal=previewOutdoorFeatureEdit(root,{operation:'place',itemId,pose:{x,z,yaw:0}});
    assert.ok(proposal.ok,proposal.reason);
    const result=commitOutdoorFeatureEdit(root,proposal);assert.ok(result.ok,result.reason);root=result.root;
  }
  const ids=[];
  if(n===4)for(const [sex,outfitId,firstName] of [
    ['female','female_casualsuit02','Вера'],['male','male_worksuit01','Леон']]){
    const created=proposeCharacterCreation(root,{identity:{firstName,lastName:'Тест',lifeStage:'adult'},
      personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
      appearance:{sex,axes:[0,0,0],outfitId}},loadHousehold);
    assert.ok(created.ok,created.reason);
    const admitted=proposeResidentAdmission(created.root,created.id);
    assert.ok(admitted.ok,admitted.reason);root=admitted.root;ids.push(created.id);
  }
  setHouseholdAutonomy(root,false);root=loadHousehold(copy(root));
  // Fresh synthetic residents inherit the default 08:00 wish from newGame.
  // Canonicalize their minds at the chosen scene time, including 01:00.
  // Never apply this to real saves or relax the checkpoint validator.
  for(const id of ids){
    const actor=root.population.residentsById[id].actor;
    assert.equal(actor.minutes,minutes,'fixture resident clock');
    // Preserve all other personal fields (including recall and derived mood).
    // Only the fresh synthetic wish is invalid when the clock precedes 08:00.
    if(actor.mind.wish.since>minutes||actor.mind.wish.until<=minutes){
      const shadow=copy(actor);
      restoreMind(actor.mind,shadow);
      actor.mind.wish=shadow.mind.wish;
    }
    assert.ok(actor.mind.wish.since<=minutes&&actor.mind.wish.until>minutes,'fixture wish must be valid at scene time');
  }
  // Serialize only after the actual canonical loader has recomputed dependent
  // fields. Verify its fixed point before invoking the unchanged strict gate.
  root=loadHousehold(copy(root));
  const actor=root.population.residentsById[ids[0]].actor;
  let command;
  if(phase==='walk'){
    const from=actor.position,options=[];
    for(let x=-4;x<=4;x+=.5)for(let z=-4;z<=4;z+=.5){
      const distance=Math.hypot(x-from.x,z-from.z);
      if(distance>=3&&distance<=5&&isWalkable(x,z,root.world)&&residentCollisionFree(root,ids[0],{x,z}))options.push({x,z,distance});
    }
    options.sort((a,b)=>b.distance-a.distance||a.x-b.x||a.z-b.z);
    const goal=options.find(p=>findPath(from,p,root.world)?.length);
    assert.ok(goal,'reachable synthetic walking goal');
    command={type:'move',x:goal.x,z:goal.z};
  }else if(phase==='talk')command={type:'social',actionId:'talk',targetId:ids[1]};
  else if(phase==='seat')command={type:'object',actionId:'sofa',targetInstanceId:'home-sofa-1'};
  else throw Error('unsupported scenario '+phase);
  const queued=enqueueAction(root.actionQueues,ids[0],command);assert.ok(queued,'native queue preflight '+phase);
  root=loadHousehold(copy(root));
  const canonical=loadHousehold(copy(root));
  assert.deepEqual(copy(canonical),copy(root),'synthetic fixture must round-trip exactly');
  const raw=JSON.stringify(root),prepared=prepareIndependentCheckpointMigration(raw);
  assert.ok(prepared.ok,`${n} residents at ${minutes}: ${prepared.reason}`);
  assert.deepEqual(residentIdsForSimulation(prepared.root),['alex','mira',...ids]);
  return {key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY,raw,ids,hash:sha(raw),requestedMinutes:minutes,command,queued};
}
async function liveInventory(page){
  return page.evaluate(async()=>{
    const pc=await import('playcanvas'),app=pc.Application.getApplication();
    if(!app?.graphicsDevice?.gl)throw Error('real PlayCanvas WebGL required');
    const gl=app.graphicsDevice.gl,debug=gl.getExtension('WEBGL_debug_renderer_info');
    const vec=v=>v?[v.x,v.y,v.z]:null;
    const rgba=v=>v?[v.r,v.g,v.b,v.a]:null;
    const enabled=c=>c.enabled&&c.entity.enabled;
    const components=[...app.root.findComponents('render'),...app.root.findComponents('model')].filter(enabled);
    const instances=new Set();
    for(const c of components)for(const m of c.meshInstances??c.model?.meshInstances??[])if(m.visible!==false)instances.add(m);
    const materials=[...new Set([...instances].map(m=>m.material).filter(Boolean))];
    const maps=['diffuseMap','normalMap','metalnessMap','glossMap','aoMap','emissiveMap','opacityMap','lightMap','sphereMap'];
    const mapCounts=Object.fromEntries(maps.map(k=>[k,materials.filter(m=>!!m[k]).length]));
    const textures=new Set(materials.flatMap(m=>maps.map(k=>m[k]).filter(Boolean)));
    const cameras=app.root.findComponents('camera').filter(enabled).map(c=>({
      name:c.entity.name,position:vec(c.entity.getPosition()),euler:vec(c.entity.getEulerAngles()),fov:c.fov,rect:[c.rect.x,c.rect.y,c.rect.z,c.rect.w],layers:[...c.layers],clearColor:rgba(c.clearColor)}));
    const lights=app.root.findComponents('light').filter(enabled).map(l=>({name:l.entity.name,type:l.type,
      intensity:l.intensity,color:rgba(l.color),castShadows:l.castShadows,shadowResolution:l.shadowResolution}));
    const canvas=app.graphicsDevice.canvas,rect=canvas.getBoundingClientRect();
    const resources=performance.getEntriesByType('resource');
    return {engineVersion:pc.version,userAgent:navigator.userAgent,renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
      glVersion:gl.getParameter(gl.VERSION),contextLost:gl.isContextLost(),viewport:[innerWidth,innerHeight],cssCanvas:[rect.width,rect.height],
      backing:[canvas.width,canvas.height],dpr:devicePixelRatio,maxPixelRatio:app.graphicsDevice.maxPixelRatio,
      cameras,lights,ambient:rgba(app.scene.ambientLight),envAtlas:!!app.scene.envAtlas,skybox:!!app.scene.skybox,
      materialInventory:{scope:'enabled component mesh instances, not camera-visible or total file inventory',components:components.length,
        meshInstances:instances.size,uniqueMaterials:materials.length,standardMaterials:materials.filter(m=>m instanceof pc.StandardMaterial).length,
        mapCounts,uniqueMappedTextures:textures.size,textureDimensions:[...textures].map(t=>[t.width,t.height])},
      assets:app.assets.list().filter(a=>a.loaded).map(a=>({type:a.type,name:a.name,url:a.file?.url??null})),
      resources:{count:resources.length,transferBytes:resources.reduce((s,r)=>s+r.transferSize,0),decodedBytes:resources.reduce((s,r)=>s+r.decodedBodySize,0)},
      furniture:window.__LifeSimMeshyFurnitureStats?.()??null,
      pool:window.__LifeSimPoolVisualStats?.()??null,
      nativeRigs:window.__A5World?.stats?.()??[],
      legacyVisuals:window.__LifeSimMOBR4QA?.status().legacyVisuals??null,
      loadStages:[...document.querySelectorAll('#loading [data-status]')].map(e=>({id:e.dataset.stage,label:e.textContent,status:e.dataset.status}))};
  });
}
async function collect(page,phase,ids,tap){
  const sampling=page.evaluate(async({windowMs,phase,ids})=>{
    const pc=await import('playcanvas'),app=pc.Application.getApplication();
    const times=[],samples=[],raf=[],hidden=[],observations=[];
    let lastObservation=-Infinity;
    window.__gfxDynamicSamplerReady=false;
    let frameId,done=false,lastSample=-Infinity,timer;
    const gl=app?.graphicsDevice?.gl;
    if(!gl||gl.isContextLost()||document.hidden)throw Error('cannot sample a hidden/lost device');
    return new Promise((resolve,reject)=>{
      const cleanup=()=>{done=true;clearTimeout(timer);app.off('postrender',onRender);cancelAnimationFrame(frameId);
        document.removeEventListener('visibilitychange',onVisibility);};
      const fail=reason=>{cleanup();reject(Error(reason));};
      const onVisibility=()=>{if(document.hidden)hidden.push(performance.now());};
      const onRender=()=>{
        if(done)return;
        if(times.length>=100000){fail('render sample capacity exceeded');return;}
        const t=performance.now();times.push(t);
        if(t-lastSample>=250){lastSample=t;samples.push({t,...window.__LifeSimE1Stats()});}
        if(t-lastObservation>=500){
          lastObservation=t;
          try{
            const root=JSON.parse(window.__LifeSimWorldReadQA.rootBytes()),s=window.__LifeSimMOBR4QA.status();
            const actors=ids.map(id=>{
              const a=root.people?.[id]?.actor??root.population?.residentsById?.[id]?.actor??null;
              if(!a)throw Error('missing observed owner '+id);
              return {id,action:a.action?.id??null,phase:a.action?.phase??null,position:a.position,elapsed:a.action?.elapsed??null};
            });
            const rigs=window.__A5World.stats().filter(r=>ids.includes(r.id)).map(r=>({id:r.id,mode:r.mode,visible:r.visible,fallback:r.fallback,status:r.status,bones:r.bones,contact:r.contact??null,contactError:r.contactError??null,animationTime:r.animationTime,position:r.position}));
            const social=root.additionalSocial??root.socialAction??null;
            const contact=window.__LifeSimContactShadows?.();
            if(!contact?.enabled)throw Error('real contact renderer must be active');
            const actual=ids.map(id=>({id,node:window.__A5World.locomotionTrace(id)?.input?.node??null}));
            observations.push({t,minutes:s.minutes,paused:s.paused,actors,rigs,contact,actual,social:social?{initiator:social.initiator,partner:social.partner,actionId:social.actionId,phase:social.phase,elapsed:social.elapsed}:null});
          }catch(e){fail(String(e));}
        }
      };
      const tick=t=>{if(done)return;raf.push(t);frameId=requestAnimationFrame(tick);};
      app.on('postrender',onRender);document.addEventListener('visibilitychange',onVisibility);
      frameId=requestAnimationFrame(tick);const start=performance.now();window.__gfxDynamicSamplerReady=true;
      timer=setTimeout(()=>{
        const end=performance.now(),contextLost=gl.isContextLost();
        cleanup();
        if(document.hidden||hidden.length||contextLost){reject(Error('sample invalid: background or context loss'));return;}
        resolve({start,end,times,samples,raf,observations});
      },windowMs);
    });
  },{windowMs,phase,ids}).then(result=>({result}),error=>({error}));
  // Start the foreground sampler before the real pause-button touch. Observe
  // the complete action window (including dispatch, transition and idle tails).
  await page.waitForFunction(()=>window.__gfxDynamicSamplerReady===true,{},{timeout:20000});
  await tap('pause-btn');
  const outcome=await sampling;
  if(outcome.error)throw outcome.error;
  const result=outcome.result;
  assert.ok(result.end-result.start>=windowMs-100,'actual sampling window required');
  assert.ok(result.samples.length>=2&&result.samples.some(s=>Number.isFinite(s.drawCallCount)&&s.drawCallCount>0),'nonzero real render stats required');
  const metrics={};
  for(const k of ['frameTimeMs','fps','drawCallCount','cpuUpdateMs','cpuRenderMs','vramBytes','gpuFrameMs'])
    metrics[k]=summarize(result.samples.map(s=>s[k]));
  return {actual:frameReport(result.times),raf:result.raf.length>=3?frameReport(result.raf):null,
    wallMs:result.end-result.start,appStats:metrics,raw:result};
}
const url='http://127.0.0.1:8765/?mob=qa&world-read=qa&furniture=qa&lot-e1=qa&pool=qa&garden-start-paused=1&contact=qa';
function phaseEvidence(phase,ids,window){
  const [id,peer]=ids;
  const valid=r=>r?.visible&&r.status==='ready'&&r.bones===104&&r.fallback===false&&!r.contactError;
  const observations=window.raw.observations;
  const matches=observations.filter(o=>{
    if(o.paused)return false;
    const a=o.actors.find(x=>x.id===id),rig=o.rigs.find(x=>x.id===id),other=o.rigs.find(x=>x.id===peer);
    if(!valid(rig))return false;
    if(phase==='walk')return a?.action==='move'&&a.phase==='walking'&&rig.mode==='Toyxyz_Walk_forwards';
    if(phase==='talk')return valid(other)&&o.social?.initiator===id&&o.social?.partner===peer&&o.social.actionId==='talk'&&o.social.phase==='using'&&[rig.mode,other.mode].includes('Toyxyz_Idle_talking');
    return a?.action==='sofa'&&a.phase==='using'&&rig.contact!==null;
  });
  const result={observations:observations.length,matched:matches.length,first:matches[0]??null,last:matches.at(-1)??null,
    // These are sampled witnesses, not continuous exclusive-phase timings.
    observedSpanMs:matches.length>1?matches.at(-1).t-matches[0].t:0};
  if(phase==='walk'&&matches.length>1){
    const from=matches[0].actors[0].position,to=matches.at(-1).actors[0].position;
    result.displacement=Math.hypot(to.x-from.x,to.z-from.z);
  }
  return result;
}
let fixtures;
try{
  fixtures=['walk','seat'].map(phase=>({phase,seed:fixture(4,720,phase)}));
  report.fixtures=fixtures.map(({phase,seed})=>({phase,sha256:seed.hash,command:seed.command,queued:seed.queued}));
  console.log('GFX_DYNAMIC_FIXTURE_PASS',JSON.stringify(report.fixtures));writeReport();
}catch(e){report.errors.push({phase:'fixture-preflight',message:String(e)});writeReport();throw e;}
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
report.browserVersion=browser.version();
report.scope='30s complete native command windows; 500ms sampled actor/rig observations add diagnostic overhead; not exclusive action-phase FPS; separate fresh four-resident fixtures; no active screenshots during timing';
try{
 for(const {phase,seed} of fixtures){
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const page=await ctx.newPage(),errors=[],http=[],warnings=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('crash',()=>errors.push('renderer-crash'));
  page.on('response',r=>{if(r.status()>=400)http.push({status:r.status(),path:new URL(r.url()).pathname})});
  page.on('console',m=>{if(m.type()==='warning'&&/Meshy visual unavailable|Meshy Mira visual unavailable|Using procedural furniture fallback|CAS_STARTUP_BLOCKED/.test(m.text()))warnings.push(m.text())});
  await ctx.addInitScript(s=>{
    if(location.protocol!=='http:'||window.top!==window)return;
    performance.setResourceTimingBufferSize(4096);
    if(!localStorage.getItem(s.key))localStorage.setItem(s.key,s.raw);
    localStorage.setItem(s.tour,'done');
    window.__gfxTouches=0;document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__gfxTouches++;},true);
  },seed);
  const tap=async id=>{const before=await page.evaluate(()=>window.__gfxTouches);await page.locator('#'+id).tap();assert.ok(await page.evaluate(n=>window.__gfxTouches>n,before),'trusted touch required');};
  const status=()=>page.evaluate(()=>__LifeSimMOBR4QA.status());
  const row={label:phase,fixtureSha256:seed.hash,command:seed.command,windows:[]};
  report.measurements.push(row);writeReport();
  try{
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
    await page.waitForFunction(ids=>{
      const s=window.__LifeSimMOBR4QA?.status(),rigs=window.__A5World?.stats?.()??[],q=window.__LifeSimWorldReadQA?.status();
      return s?.ready&&s.residents.length===4&&s.scene.length===4&&s.paused&&!s.locked&&q?.lease&&q.adopted&&!q.locked&&
        ids.every(id=>rigs.some(r=>r.id===id&&r.status==='ready'&&r.bones===104&&r.visible&&r.fallback===false))&&
        !!window.__LifeSimE1Stats?.()&&window.__LifeSimMeshyFurnitureStats?.().attached>0;
    },seed.ids,{timeout:90000});
    await page.waitForFunction(ids=>ids.every(id=>__LifeSimMOBR4QA.portraits().some(r=>r.id===id&&(r.source==='cache'||r.source==='captured'&&r.persisted===true))),seed.ids,{timeout:45000});
    const s=await status();assert.ok(s.paused&&s.ready&&!s.locked&&s.legacyVisuals.alex&&s.legacyVisuals.mira);
    assert.ok(Math.abs(s.minutes-720)<5,'paused scenario clock');
    const stages=await page.locator('#loading-stages [data-stage]').evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.dataset.stage,n.dataset.status])));
    assert.equal(stages.alex,'ready');assert.equal(stages.mira,'ready');
    const pending=await page.evaluate(id=>JSON.parse(__LifeSimWorldReadQA.rootBytes()).actionQueues.byResident[id],seed.ids[0]);
    assert.deepEqual(pending,[seed.queued],'native pending command preserved before resume');
    await page.waitForTimeout(warmMs);
    row.inventory=await liveInventory(page);
    assert.equal(row.inventory.engineVersion,pinnedEngine);assert.equal(row.inventory.contextLost,false);
    assert.equal(row.inventory.furniture?.failures,0);
    await page.screenshot({path:dir+'/'+phase+'-before.png',timeout:45000});
    const w=await collect(page,phase,seed.ids,tap);row.windows.push(w);
    row.evidence=phaseEvidence(phase,seed.ids,w);writeReport();
    console.log('GFX_DYNAMIC_RESULT',phase,JSON.stringify({actual:w.actual,cpuRender:w.appStats.cpuRenderMs,drawCalls:w.appStats.drawCallCount,gpu:w.appStats.gpuFrameMs,observed:row.evidence}));
    assert.ok(row.evidence.matched>=3,phase+' requires >=3 real action+rig witnesses');
    const id=seed.ids[0];
    const active=w.raw.observations.filter(o=>!o.paused&&o.actors[0]?.action===(phase==='walk'?'move':'sofa'));
    assert.ok(active.length>=3,'real action witnesses');
    if(phase==='walk'){
      assert.ok(row.evidence.displacement>.25,'walking changes native position');
      const tracked=active.filter(o=>{
        const slot=o.contact.slots.find(s=>s.id===id&&s.visible),node=o.actual[0].node;
        return o.actors[0].phase==='walking'&&slot&&node&&Math.hypot(slot.position.x-node.x,slot.position.z-node.z)<.025;
      });
      assert.ok(tracked.length>=3,'actual walking shadow tracks projected CAS root');
      const positions=tracked.map(o=>o.contact.slots.find(s=>s.id===id).position);
      assert.ok(Math.max(...positions.map(p=>Math.hypot(p.x-positions[0].x,p.z-positions[0].z)))>.25,'shadow moves with character');
      row.contactEvidence={tracked:tracked.length,first:positions[0],last:positions.at(-1)};
    }else{
      const seated=active.filter(o=>o.actors[0].phase==='using'&&o.rigs.find(r=>r.id===id)?.contact!==null);
      assert.ok(seated.length>=3,'actual seated contact witnesses');
      assert.ok(active.every(o=>!o.contact.slots.some(s=>s.id===id&&s.visible)),'no stale shadow during sofa approach or use');
      row.contactEvidence={seated:seated.length,suppressed:active.length};
    }
    writeReport();
    assert.ok((await status()).minutes>720,'clock advanced');
    if(!(await status()).paused)await tap('pause-btn');
    row.after=await liveInventory(page);
    await page.screenshot({path:dir+'/'+phase+'-after.png',timeout:45000});
    assert.deepEqual(errors,[],'uncaught errors');assert.deepEqual(http,[],'failed HTTP responses');assert.deepEqual(warnings,[],'model fallback warnings');
    row.pass=true;
  }catch(e){
    const diagnostic=await page.evaluate(()=>({status:window.__LifeSimMOBR4QA?.status(),owner:window.__LifeSimWorldReadQA?.status(),rigs:window.__A5World?.stats?.().map(({id,status,bones,visible,fallback,mode,error,contactError})=>({id,status,bones,visible,fallback,mode,error,contactError})),loading:document.getElementById('loading')?.innerText})).catch(()=>null);
    row.pass=false;report.errors.push({phase,message:String(e),diagnostic,errors,http,warnings});
    console.log('GFX_DYNAMIC_FAILURE',JSON.stringify(report.errors.at(-1)));
    await page.screenshot({path:dir+'/'+phase+'-failure.png',timeout:15000}).catch(()=>{});
  }finally{await ctx.close();writeReport();}
 }
 assert.equal(report.measurements.length,2);assert.deepEqual(report.errors,[]);
 assert.ok(report.measurements.every(r=>r.pass));
 console.log('GFX04_DYNAMIC_PASS',engine,2);
}finally{await browser.close();writeReport();}
