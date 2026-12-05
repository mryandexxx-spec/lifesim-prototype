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
const full=false,warmMs=2000,windowMs=6000,repeats=1;
const sha=v=>createHash('sha256').update(v).digest('hex');
const copy=v=>JSON.parse(JSON.stringify(v));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const passport=JSON.parse(readFileSync('gfx-site-passport.json','utf8'));
const packageJson=JSON.parse(readFileSync('package.json','utf8'));
const installedEngine=JSON.parse(readFileSync('node_modules/playcanvas/package.json','utf8')).version;
const pinnedEngine=packageJson.devDependencies?.playcanvas;
assert.equal(installedEngine,pinnedEngine,'installed engine must equal pinned devDependency');
assert.equal(pinnedEngine,'2.24.1','pinned baseline engine');
const dir='artifacts/gfx-04/'+engine;
mkdirSync(dir,{recursive:true});
const report={schema:1,qualificationOnly:!full,engine,engineVersion:pinnedEngine,
  head:git('rev-parse','HEAD'),headTree:git('rev-parse','HEAD^{tree}'),
  site:{head:passport.head,tree:passport.tree,fileCount:passport.fileCount,bytes:passport.siteBytes,passportSha256:sha(readFileSync('gfx-site-passport.json'))},
  platform:process.platform,arch:process.arch,runner:process.env.RUNNER_OS??null,
  warmMs,windowMs,repeats,serviceWorkers:'blocked; warm reload is browser-cache-only',
  physicalDevice:false,scope:'candidate JS overlay on verified deployed base; not a new Pages release',measurements:[],errors:[]};
const writeReport=()=>writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
function fixture(n,minutes){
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
  const canonical=loadHousehold(copy(root));
  assert.deepEqual(copy(canonical),copy(root),'synthetic fixture must round-trip exactly');
  const raw=JSON.stringify(root),prepared=prepareIndependentCheckpointMigration(raw);
  assert.ok(prepared.ok,`${n} residents at ${minutes}: ${prepared.reason}`);
  assert.deepEqual(residentIdsForSimulation(prepared.root),['alex','mira',...ids]);
  return {key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY,raw,ids,hash:sha(raw),requestedMinutes:minutes};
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
      intensity:l.intensity,color:rgba(l.color),castShadows:l.castShadows,shadowResolution:l.shadowResolution,shadowDistance:l.shadowDistance,shadowType:l.shadowType,numCascades:l.numCascades}));
    const canvas=app.graphicsDevice.canvas,rect=canvas.getBoundingClientRect();
    const resources=performance.getEntriesByType('resource');
    return {engineVersion:pc.version,userAgent:navigator.userAgent,renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
      glVersion:gl.getParameter(gl.VERSION),contextLost:gl.isContextLost(),viewport:[innerWidth,innerHeight],cssCanvas:[rect.width,rect.height],
      backing:[canvas.width,canvas.height],dpr:devicePixelRatio,maxPixelRatio:app.graphicsDevice.maxPixelRatio,
      cameras,lights,ambient:rgba(app.scene.ambientLight),envAtlas:!!app.scene.envAtlas,skybox:!!app.scene.skybox,
      materialInventory:{scope:'enabled component mesh instances, not camera-visible or total file inventory',components:components.length,
        meshInstances:instances.size,uniqueMaterials:materials.length,standardMaterials:materials.filter(m=>m instanceof pc.StandardMaterial).length,
        mapCounts,shadowCasters:[...instances].filter(m=>m.castShadow===true).length,uniqueMappedTextures:textures.size,textureDimensions:[...textures].map(t=>[t.width,t.height])},
      assets:app.assets.list().filter(a=>a.loaded).map(a=>({type:a.type,name:a.name,url:a.file?.url??null})),
      resources:{count:resources.length,transferBytes:resources.reduce((s,r)=>s+r.transferSize,0),decodedBytes:resources.reduce((s,r)=>s+r.decodedBodySize,0)},
      contact:{status:window.__LifeSimContactShadows?.()??null,
        slots:app.root.findComponents('render').filter(c=>c.entity.name.startsWith('GFX04 contact ')).map(c=>({
          visible:c.enabled&&c.entity.enabled,cast:c.castShadows,receive:c.receiveShadows,
          texture:c.meshInstances[0]?.material?.opacityMap?.name??null,position:vec(c.entity.getPosition())}))},
      furniture:window.__LifeSimMeshyFurnitureStats?.()??null,
      pool:window.__LifeSimPoolVisualStats?.()??null,
      nativeRigs:window.__A5World?.stats?.()??[],
      legacyVisuals:window.__LifeSimMOBR4QA?.status().legacyVisuals??null,
      loadStages:[...document.querySelectorAll('#loading [data-status]')].map(e=>({id:e.dataset.stage,label:e.textContent,status:e.dataset.status}))};
  });
}
async function collect(page){
  const result=await page.evaluate(async({windowMs})=>{
    const pc=await import('playcanvas'),app=pc.Application.getApplication();
    const times=[],samples=[],raf=[],hidden=[];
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
      };
      const tick=t=>{if(done)return;raf.push(t);frameId=requestAnimationFrame(tick);};
      app.on('postrender',onRender);document.addEventListener('visibilitychange',onVisibility);
      frameId=requestAnimationFrame(tick);const start=performance.now();
      timer=setTimeout(()=>{
        const end=performance.now(),contextLost=gl.isContextLost();
        cleanup();
        if(document.hidden||hidden.length||contextLost){reject(Error('sample invalid: background or context loss'));return;}
        resolve({start,end,times,samples,raf});
      },windowMs);
    });
  },{windowMs});
  assert.ok(result.end-result.start>=windowMs-100,'actual sampling window required');
  assert.ok(result.samples.length>=2&&result.samples.some(s=>Number.isFinite(s.drawCallCount)&&s.drawCallCount>0),'nonzero real render stats required');
  const metrics={};
  for(const k of ['frameTimeMs','fps','drawCallCount','cpuUpdateMs','cpuRenderMs','vramBytes','gpuFrameMs'])
    metrics[k]=summarize(result.samples.map(s=>s[k]));
  return {actual:frameReport(result.times),raf:result.raf.length>=3?frameReport(result.raf):null,
    wallMs:result.end-result.start,appStats:metrics,raw:result};
}
async function snapshot(page,label,scene,seed){
  await page.waitForTimeout(warmMs);
  const inv=await liveInventory(page);
  assert.equal(inv.contextLost,false);assert.equal(inv.engineVersion,pinnedEngine,'actual site engine matches pinned version');assert.ok(inv.backing.every(v=>v>100));
  assert.ok(inv.materialInventory.meshInstances>0&&inv.cameras.length>0&&inv.lights.length>0);
  assert.ok(inv.furniture?.failures===0,JSON.stringify(inv.furniture));
  const row={label,scene,fixtureSha256:seed.hash,requestedMinutes:seed.requestedMinutes,inventory:inv,windows:[]};
  report.measurements.push(row);writeReport();
  await page.screenshot({path:dir+'/'+label+'.png',timeout:45000});
  for(let n=0;n<repeats;n++){
    row.windows.push(await collect(page));writeReport();
  }
  console.log('GFX_BASELINE',label,JSON.stringify(row.windows.map(w=>({actual:w.actual,drawCalls:w.appStats.drawCallCount,gpu:w.appStats.gpuFrameMs}))));
  return row;
}
const url='http://127.0.0.1:8765/?mob=qa&furniture=qa&cas-studio=qa&lot-e1=qa&pool=qa&garden-start-paused=1&contact=';
// Qualify every fixture before spending any browser time.
let fixtures;
try{
  fixtures=[[4,720,'day'],[4,60,'night']].flatMap(([count,minutes,phase])=>{const seed=fixture(count,minutes);return ['legacy','qa'].map(mode=>({count,minutes,phase,mode,seed}));});
  report.fixtures=fixtures.map(({count,minutes,phase,mode,seed})=>({count,minutes,phase,mode,sha256:seed.hash}));
  console.log('GFX_FIXTURE_PREFLIGHT_PASS',JSON.stringify(report.fixtures));writeReport();
}catch(e){report.errors.push({phase:'fixture-preflight',message:String(e)});writeReport();throw e;}
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
report.browserVersion=browser.version();
try{
 for(const {count,minutes,phase,mode,seed} of fixtures){
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const page=await ctx.newPage(),errors=[],http=[],warnings=[];
  const prefix=mode+'-'+phase;
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('crash',()=>errors.push('renderer-crash'));
  page.on('response',r=>{if(r.status()>=400)http.push({status:r.status(),path:new URL(r.url()).pathname})});
  page.on('console',m=>{if(m.type()==='warning'&&/Meshy visual unavailable|Meshy Mira visual unavailable|Using procedural furniture fallback|CAS_STARTUP_BLOCKED/.test(m.text()))warnings.push(m.text())});
  await ctx.addInitScript(s=>{performance.setResourceTimingBufferSize(4096);
    if(!localStorage.getItem(s.key))localStorage.setItem(s.key,s.raw);
    localStorage.setItem(s.tour,'done');},seed);
  const tap=id=>page.locator('#'+id).tap();
  const status=()=>page.evaluate(()=>__LifeSimMOBR4QA.status());
  const boot=async reload=>{
    const t=Date.now();
    if(reload)await page.reload({waitUntil:'domcontentloaded'});else await page.goto(url+mode,{waitUntil:'domcontentloaded'});
    await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
    await page.waitForFunction(({count,ids})=>{
      const s=window.__LifeSimMOBR4QA?.status(),rigs=window.__A5World?.stats?.()??[];
      return s?.ready&&s.residents.length===count&&s.scene.length===count&&
        ids.every(id=>rigs.some(r=>r.id===id&&r.status==='ready'&&r.bones===104&&r.visible&&r.fallback===false))&&
        !!window.__LifeSimE1Stats?.()&&window.__LifeSimMeshyFurnitureStats?.().attached>0;
    },{count,ids:seed.ids},{timeout:90000});
    if(!(await status()).paused)await tap('pause-btn');
    const s=await status();assert.ok(s.paused&&s.ready&&!s.locked);
    assert.equal(s.scene.length,count);assert.ok(Math.abs(s.minutes-minutes)<45,JSON.stringify({requested:minutes,actual:s.minutes}));
    // A cache hit is a successful hydration, not a new persistent write.
    // The hydrator reports source=cache with persisted=null by design.
    if(seed.ids.length)await page.waitForFunction(({ids,reload})=>ids.every(id=>__LifeSimMOBR4QA.portraits().some(r=>r.id===id&&(r.source==='cache'||(!reload&&r.source==='captured'&&r.persisted===true)))),{ids:seed.ids,reload},{timeout:45000});
    const portraits=await page.evaluate(()=>__LifeSimMOBR4QA.portraits());
    console.log('GFX_PORTRAIT_READY',prefix,reload?'warm':'cold',JSON.stringify(portraits));
    assert.ok(s.legacyVisuals.alex&&s.legacyVisuals.mira,'legacy actors present');
    const stages=await page.locator('#loading-stages [data-stage]').evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.dataset.stage,n.dataset.status])));
    assert.equal(stages.alex,'ready','actual Alex model loaded');assert.equal(stages.mira,'ready','actual Mira model loaded');
    return {ms:Date.now()-t,status:{residents:s.residents,scene:s.scene,minutes:s.minutes,paused:s.paused,portraits}};
  };
  try{
    const cold=await boot(false);
    const indoor=await snapshot(page,prefix+'-home',{mode:'ordinary home camera, paused idle',...cold.status},seed);
    indoor.coldBootMs=cold.ms;
    const sun=indoor.inventory.lights.find(l=>l.name==='Sun');
    assert.ok(sun&&(phase==='day'?sun.intensity>.5:sun.intensity<.05),JSON.stringify(sun));
    assert.equal(sun.castShadows,false,'default mobile profile must not allocate world shadow maps');
    assert.equal(indoor.inventory.lights.filter(l=>l.castShadows).length,0);
    const shadow=indoor.inventory.contact;
    if(mode==='qa'){
      assert.ok(shadow.status?.enabled,JSON.stringify(shadow));
      assert.equal(shadow.status.textureBytes,21844);
      assert.equal(shadow.slots.length,4);
      assert.ok(shadow.status.active>=2&&shadow.status.active<=4,JSON.stringify(shadow));
      assert.equal(shadow.slots.filter(s=>s.visible).length,shadow.status.active);
      assert.ok(shadow.slots.every(s=>!s.cast&&!s.receive&&s.texture==='LifeSim GFX04 contact alpha'));
      assert.ok(shadow.slots.filter(s=>s.visible).every(s=>Math.abs(s.position[1]-.057)<.001));
      const compare=report.measurements.find(r=>r.label==='legacy-'+phase+'-home');
      assert.ok(compare);assert.equal(indoor.fixtureSha256,compare.fixtureSha256);
      assert.deepEqual(indoor.inventory.cameras,compare.inventory.cameras,'same home camera');
      assert.deepEqual(indoor.inventory.backing,compare.inventory.backing);
      const delta=indoor.windows[0].appStats.drawCallCount.p50-compare.windows[0].appStats.drawCallCount.p50;
      assert.ok(delta>=0&&delta<=4,'bounded contact draw overhead '+delta);
      assert.deepEqual(indoor.inventory.ambient,compare.inventory.ambient,'same lighting');
    }else assert.equal(shadow.slots.length,0,'legacy has no allocated shadow planes');
    if(phase==='day'){
      await tap('view-toggle');await tap('menu-lot-camera-btn');
      const exterior=await snapshot(page,prefix+'-lot',{mode:'ordinary full-lot camera, paused idle',...cold.status},seed);
      assert.ok(exterior.inventory.pool?.hasPool===true,'real pool render required');
      assert.notDeepEqual(exterior.inventory.cameras,indoor.inventory.cameras,'distinct lot camera');
      assert.equal(exterior.inventory.lights.find(l=>l.name==='Sun').castShadows,false,'wide view shadow budget');
      if(mode==='qa'){
        const before=report.measurements.find(r=>r.label==='legacy-day-lot');
        assert.equal(exterior.fixtureSha256,before.fixtureSha256);assert.deepEqual(exterior.inventory.cameras,before.inventory.cameras);
        await tap('view-toggle');await tap('menu-reset-camera-btn');
        assert.equal(exterior.inventory.contact.status.active,0,'wide camera suppresses contact');
        assert.equal(exterior.inventory.contact.slots.filter(s=>s.visible).length,0);
        await page.waitForFunction(()=>__LifeSimContactShadows().active>=2,{},{timeout:20000});
      }
    }
    assert.deepEqual(errors,[],'uncaught errors');assert.deepEqual(http,[],'failed HTTP responses');assert.deepEqual(warnings,[],'model fallback warnings');
  }catch(e){
    const diagnostic=await page.evaluate(()=>({status:window.__LifeSimMOBR4QA?.status(),portraits:window.__LifeSimMOBR4QA?.portraits(),rigs:window.__A5World?.stats?.().map(({id,status,bones,visible,fallback,mode,error})=>({id,status,bones,visible,fallback,mode,error})),furniture:window.__LifeSimMeshyFurnitureStats?.(),loading:document.getElementById('loading')?.innerText})).catch(()=>null);
    console.log('GFX_BASELINE_FAILURE',JSON.stringify({prefix,message:String(e),diagnostic,errors,http,warnings}));
    await page.screenshot({path:dir+'/'+prefix+'-failure.png',timeout:15000}).catch(()=>{});
    report.errors.push({prefix,message:String(e),diagnostic,errors,http,warnings});throw e;}
  finally{await ctx.close();writeReport();}
 }
 assert.equal(report.measurements.length,6);
 console.log('GFX03_AB_PASS',engine,report.measurements.length);
}catch(e){report.errors.push({message:String(e)});throw e;}
finally{await browser.close();writeReport();}
