/** Ordinary entry on the production URL; no diagnostic globals or query flags. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {webkit,chromium} from 'playwright';
import {createNativeStorageReader} from './world-02-c-storage-fixture.mjs';
import {inspectV1Save} from '../src/qsk-09-save-safety.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {getActor} from '../src/household.js';
import {ACTIONS} from '../src/simulation.js';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {wardrobeCase,SOURCE_GOLDEN,FOOTWEAR_GOLDEN,STANDING_ENDPOINTS,SUPPORTED_PAIR_GOLDEN} from '../experiments/cas-template-w06-r4/cases.mjs';
const flags=process.argv.slice(3);
assert.ok(flags.length<=1&&flags.every(v=>v.startsWith('--wardrobe-case=')),'one declared wardrobe case or the unchanged baseline');
const wardrobe=flags.length?wardrobeCase(flags[0].slice('--wardrobe-case='.length)):null;
const {readStoredPair}=await createNativeStorageReader();
const seed=JSON.parse(readFileSync('studio-cold-seed.json','utf8')),engine=process.argv[2];
assert.ok(['webkit','chromium'].includes(engine),'unknown browser engine');
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
// The seed producer already proved this exact native V1 input; do not make it ineligible for City cutover.
const url='http://127.0.0.1:8765/',key=seed.key,bound=key+'.population-v1',raw=seed.raw;
const dir='artifacts/cas-studio-host';mkdirSync(dir,{recursive:true});
const results=[],maleScenario=wardrobe?.sex==='male',modes=wardrobe?['activation']:['activation','legacy-quota'];
const scenarioSuffix=wardrobe?'-wardrobe-'+wardrobe.id:'';
const wardrobeAxes=wardrobe?.bodyAxes??null;
try{
 for(const mode of modes){
  const ctx=await browser.newContext({viewport:mode==='activation'?{width:390,height:844}:{width:320,height:568},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const errors=[],http=[],engineRequests=[],seatResponses=[],worldEvidence=[],page=await ctx.newPage();
  let wardrobeLandscape=null,wardrobeNetworkEvidence=null,wardrobeRecovery=null;
  const garmentRequests=[],garmentNetwork=[],networkReads=[],networkErrors=[],injectedRequests=new Set();
  const engineURL='./vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';
  const expectedEngine=new URL(engineURL,url).href;
  page.on('request',r=>{if(new URL(r.url()).pathname.endsWith('/vendor/playcanvas.mjs'))engineRequests.push(r.url())});
  ctx.on('request',r=>{
   const pathname=new URL(r.url()).pathname;
   if(wardrobe){
    const legacy=SUPPORTED_PAIR_GOLDEN.some(v=>v.legacy&&pathname.startsWith('/a5-preview/i2/'+v.legacy+'-'));
    const source=Object.keys(SOURCE_GOLDEN).find(id=>[id+'-opaque.glb',id+'-opaque.glb.casgz'].some(n=>pathname==='/a5-preview/i2/'+n));
    if(legacy||source||pathname==='/a5-preview/wardrobe-items.json')garmentRequests.push({url:r.url(),path:pathname,legacy,source:source??null});
   }
  });
  page.on('pageerror',e=>errors.push(String(e)));ctx.on('response',r=>{
   if(r.status()>=400)http.push(r.url());
   const pathname=new URL(r.url()).pathname;
   if(wardrobe&&[wardrobe.seatSource+'-seat.json',wardrobe.seatSource+'-seat.json.casgz'].some(v=>pathname==='/a5-preview/i2/mobile/'+v))seatResponses.push({url:r.url(),status:r.status()});
   if(wardrobe){
    const source=Object.keys(SOURCE_GOLDEN).find(id=>[id+'-opaque.glb',id+'-opaque.glb.casgz'].some(n=>pathname==='/a5-preview/i2/'+n));
    const legacy=SUPPORTED_PAIR_GOLDEN.some(v=>v.legacy&&pathname.startsWith('/a5-preview/i2/'+v.legacy+'-'));
    const descriptor=pathname==='/a5-preview/wardrobe-items.json';
    if(source||legacy||descriptor){
     const record={url:r.url(),path:pathname,status:r.status(),source:source??null,legacy,descriptor,injected:injectedRequests.has(r.request())};
     garmentNetwork.push(record);
     if(r.status()===200&&!legacy)networkReads.push((async()=>{
      const encoded=await r.body();record.encodedBytes=encoded.length;
      if(record.injected){record.injectedSha256=createHash('sha256').update(encoded).digest('hex');return;}
      const decoded=pathname.endsWith('.casgz')?gunzipSync(encoded):encoded;
      record.decodedBytes=decoded.length;record.sha256=createHash('sha256').update(decoded).digest('hex');
      if(source)assert.equal(record.sha256,SOURCE_GOLDEN[source].sha256,'independent original source digest '+source);
      else assert.equal(JSON.parse(decoded.toString('utf8')).schema,1,'modular descriptor schema');
     })().catch(error=>{record.error=String(error.stack||error);networkErrors.push(record.error)}));
    }
   }
  });
  const lifecycle=[];
  page.on('console',m=>{const message=m.text();if(message.includes('W06_R4_STUDIO_')){const row={type:m.type(),message};lifecycle.push(row);console.log('W06_R4_BROWSER_TRACE',JSON.stringify(row));}});
  page.on('dialog',d=>{const row={type:'dialog',dialogType:d.type(),message:d.message()};lifecycle.push(row);console.log('W06_R4_BROWSER_TRACE',JSON.stringify(row));void d.accept()});
  await page.route('**/src/cas-studio-native-scope.mjs*',async route=>{
   const response=await route.fetch(),source=await response.text();
   const anchor='for(const handle of rows.keys())remove(handle);';
   assert.equal(source.split(anchor).length,2);
   await route.fulfill({response,body:source.replace(anchor,"if(window.__ordinaryCleanupFault){window.__ordinaryCleanupThrows++;throw Error('QA native cleanup rejection')}"+anchor)});
  });
  await ctx.addInitScript(({key,bound,raw,tour,mode})=>{
   performance.setResourceTimingBufferSize(2048);
   if(!localStorage.getItem(key))localStorage.setItem(key,raw);
   localStorage.setItem(tour,'done');
   window.__ordinaryQuotaAttempts=0;window.__ordinaryV1Quota=false;window.__ordinaryV1AfterWrite=false;window.__ordinaryV1Writes=0;window.__ordinaryV1Attempts=0;window.__ordinaryCleanupFault=false;window.__ordinaryCleanupThrows=0;
   const set=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){
    if(mode==='legacy-quota'&&k===bound&&this===localStorage){window.__ordinaryQuotaAttempts++;throw new DOMException('QA activation quota','QuotaExceededError');}
    if(k===key&&this===localStorage){
     window.__ordinaryV1Attempts++;
     if(window.__ordinaryV1Quota)throw new DOMException('QA V1 quota','QuotaExceededError');
     const result=set.call(this,k,v);window.__ordinaryV1Writes++;
     if(window.__ordinaryV1AfterWrite)throw Error('QA V1 post-write exception');
     return result;
    }
    return set.call(this,k,v);
   };
  },{key,bound,raw,tour:seed.tour,mode});
  const tap=id=>page.locator('#'+id).tap();
  let boots=0;
  const boot=async()=>{
   await page.waitForFunction(()=>document.getElementById('loading')?.hidden===true,null,{timeout:120000});
   const receipt=await page.evaluate(async()=>{
    const bare=await import('playcanvas'),direct=await import('./vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b');
    const map=JSON.parse(document.querySelector('script[type="importmap"]').textContent);
    return {sameModule:bare===direct,app:!!bare.Application.getApplication(),alias:new URL(map.imports.playcanvas,document.baseURI).href,urls:performance.getEntriesByType('resource').map(e=>e.name).filter(u=>new URL(u).pathname.endsWith('/vendor/playcanvas.mjs'))};
   });
   assert.equal(receipt.sameModule,true);assert.equal(receipt.app,true);
   assert.equal(receipt.alias,expectedEngine);
   // WebKit can omit ResourceTiming entries on a warm reload. Require a
   // positive request/timing witness on the cold boot, reject every observed
   // unexpected engine URL throughout this context, and retain exact live
   // module identity + application ownership on every boot.
   const observed=[...engineRequests,...receipt.urls];
   assert.ok(observed.length>0&&observed.every(u=>u===expectedEngine),JSON.stringify({receipt,engineRequests}));
   console.log('STUDIO_PRODUCTION_ENGINE_BOOT_PASS',engine,JSON.stringify({mode,boot:++boots,alias:receipt.alias,sameModule:receipt.sameModule,app:receipt.app,timingEntries:receipt.urls.length,requestWitnesses:engineRequests.length}));
  };
  const bytes=()=>page.evaluate(({key,bound})=>[localStorage.getItem(key),localStorage.getItem(bound)],{key,bound});
  const read=async()=>{
   const pair=await bytes();
   if(mode==='legacy-quota'){
    assert.equal(pair[1],null,'quota fallback remains native V1');
    const root=JSON.parse(pair[0]),checked=inspectV1Save(root);
    assert.equal(checked.ok,true,checked.reason);return root;
   }
   const observed=readStoredPair(...pair);
   assert.equal(observed.format,'city');return observed.root;
  };
  const globals=()=>page.evaluate(()=>({studio:typeof window.__CASStudioQA,mob:typeof window.__LifeSimMOBR4QA,world:typeof window.__A5World,read:typeof window.__LifeSimWorldReadQA,search:location.search}));
  const noDiagnostics=async()=>assert.deepEqual(await globals(),{studio:'undefined',mob:'undefined',world:'undefined',read:'undefined',search:''});
  const menu=async()=>{if(!await page.locator('#menu-cas-create-btn').isVisible())await tap('view-toggle');};
  const registry=async()=>{await menu();await tap('menu-cas-create-btn');await page.locator('#cas-create-dialog[open]').waitFor({timeout:30000});assert.equal(await page.locator('#cas-studio-qa-open').count(),0);};
  const ready=async()=>{await page.locator('#cas-studio-native[open]').waitFor({timeout:120000});await page.waitForFunction(()=>{const n=document.getElementById('studio-creator-next'),s=document.querySelector('#cas-studio-native .studio-status');return n&&s?.textContent==='Модель готова'&&!document.getElementById('studio-first-name')?.disabled},{},{timeout:120000});};
  const layout=async()=>{const v=await page.evaluate(()=>{const d=document.getElementById('cas-studio-native'),s=document.getElementById('studio-native-stage'),c=document.getElementById('game-canvas'),n=document.getElementById('studio-creator-next'),b=document.getElementById('studio-native-close'),r=e=>{if(!e)throw Error('Studio layout missing required node; see W06_R4_STUDIO trace');return e.getBoundingClientRect().toJSON()};return {dialog:r(d),stage:r(s),canvas:r(c),next:r(n),close:r(b),w:innerWidth,h:innerHeight}});assert.ok(v.stage.width>80&&v.stage.height>80,JSON.stringify(v));for(const r of [v.dialog,v.next,v.close])assert.ok(r.left>=-1&&r.top>=-1&&r.right<=v.w+1&&r.bottom<=v.h+1,JSON.stringify(v));assert.ok(v.next.height>=44&&v.close.height>=44);return {width:v.w,height:v.h,stage:[v.stage.width,v.stage.height]};};
  const findCreated=async id=>{
   const search=page.locator('#cas-registry-search');
   if(mode==='activation'){await search.fill('Обычная студия');}
   else assert.equal(await search.count(),0,'legacy fallback has no population search');
   const row=page.locator('[data-profile="'+id+'"]');
   await row.waitFor({state:'visible',timeout:20000});
   assert.match(await row.innerText(),/Обычная студия/);
   await row.locator('img.cas-portrait').waitFor({state:'visible',timeout:20000});
   await row.locator('img.cas-portrait').evaluate(img=>img.decode());
   assert.ok(await row.locator('img.cas-portrait').evaluate(img=>img.complete&&img.naturalWidth===96&&img.naturalHeight===96&&img.src.startsWith('data:image/jpeg;base64,')));
  };
  const recoveryHitTargets=async()=>{
   const result=await page.evaluate(()=>{
    const ids=['studio-native-recover','studio-native-reload'];
    const rows=ids.map(id=>{const n=document.getElementById(id),r=n.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);return {id,disabled:n.disabled,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,hit:hit?.closest('button')?.id??null}});
    return {rows,w:innerWidth,h:innerHeight};
   });
   for(const r of result.rows){
    assert.ok(r.width>=44&&r.height>=44&&r.left>=0&&r.right<=result.w+1&&r.top>=0&&r.bottom<=result.h+1,JSON.stringify(result));
    assert.equal(r.hit,r.id,JSON.stringify(result));
   }
   assert.ok(result.rows[0].bottom<=result.rows[1].top||result.rows[1].bottom<=result.rows[0].top,JSON.stringify(result));
   return result;
  };
  const shot=label=>page.screenshot({path:dir+'/'+engine+'-production-'+mode+scenarioSuffix+'-'+label+'.png'});
  const networkSnapshot=async label=>{
   await Promise.all(networkReads);assert.deepEqual(networkErrors,[]);
   const rows=garmentNetwork.map(r=>({...r}));
   assert.equal(garmentRequests.filter(r=>r.legacy).length,0,'new modular path must not request historical pair assets');
   assert.equal(rows.filter(r=>r.legacy).length,0,'historical pair response forbidden');
   return {label,requests:garmentRequests.map(r=>({...r})),rows,sourceCounts:Object.fromEntries(Object.keys(SOURCE_GOLDEN).map(id=>[id,rows.filter(r=>r.source===id&&r.status===200&&!r.injected).length]))};
  };
  const previewWitness=async()=>{
   return page.evaluate(async()=>{
    const pc=await import('playcanvas'),app=pc.Application.getApplication();
    const draws=app.root.findComponents('render').flatMap(c=>(c.meshInstances??[]).map(m=>({c,m}))).filter(({c,m})=>c.enabled===true&&c.entity.enabled===true&&m.visible===true&&m.node?.enabled===true&&m.morphInstance);
    const expected={jaw_neg:.8,jaw_pos:0,cheeks_neg:0,cheeks_pos:.45,nose_neg:0,nose_pos:.75};
    const skin=draws.filter(({m})=>m.material?.name==='skin'&&Object.entries(expected).every(([name,v])=>{const i=m.morphInstance.morph.targets.findIndex(t=>t.name===name);return i>=0&&Math.abs(m.morphInstance.getWeight(i)-v)<1e-5}));
    const bones=skin[0]?.m.skinInstance?.bones;
    const same=bones?.length===104?draws.filter(({m})=>m.skinInstance?.bones?.length===104&&m.skinInstance.bones.every((b,i)=>b===bones[i])):[];
    return {skinMatches:skin.length,bones:bones?.length??0,draws:same.map(({c,m})=>({meshId:m.mesh.id,entity:c.entity.name,count:m.mesh.primitive[0]?.count??0,material:m.material?.name,targets:m.morphInstance.morph.targets.length})).sort((a,b)=>a.meshId-b.meshId)};
   });
  };
  try{
   await page.goto(url,{waitUntil:'domcontentloaded'});await boot();await noDiagnostics();
   if(mode==='activation'){
    // The automatic ready-gated cutover has already reloaded before the
    // loading screen disappears. Opening Characters must use that session.
    assert.equal(readStoredPair(...await bytes()).format,'city');
    assert.equal((await bytes())[0],raw,'automatic cutover preserves exact V1 bytes');
    await noDiagnostics();
   }
   await registry();
   if(mode==='legacy-quota'){assert.ok(await page.evaluate(()=>__ordinaryQuotaAttempts>0));assert.equal((await bytes())[1],null);}
   const before=await read(),idsBefore=mode==='activation'?residentIdsForSimulation(before):['alex','mira'];
   const sourceBefore=(await bytes())[0],prior=before.characterLibrary?.profilesById??{};
   await tap('cas-new');await ready();await noDiagnostics();
   const portrait=await layout();await page.locator('#studio-first-name').fill('Обычная студия');
   if(mode==='legacy-quota'||maleScenario){await page.locator('#studio-sex').selectOption('male');await ready();}
   await tap('studio-creator-next');assert.equal(await page.locator('#studio-native-stage button').count(),0);await tap('studio-category-face');
   await page.setViewportSize({width:844,height:390});await page.waitForTimeout(600);const landscape=await layout();await shot('landscape');
   await page.setViewportSize(mode==='activation'?{width:390,height:844}:{width:320,height:568});await page.waitForTimeout(600);await layout();
   await tap('studio-category-face');
   const faceValues=[-.8,.45,.75];
   for(const [i,v] of faceValues.entries()){
    const slider=page.locator('#studio-field-axis'+(i+3));
    await slider.evaluate((n,value)=>{n.value=String(value);n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}))},v);
    await page.waitForFunction(({i,v})=>{const n=document.getElementById('studio-field-axis'+(i+3)),next=document.getElementById('studio-creator-next'),status=document.querySelector('#cas-studio-native .studio-status');return n&&Number(n.value)===v&&next&&!next.disabled&&status?.textContent==='Модель готова'},{i,v},{timeout:120000});
   }
   await shot('custom-face');
   await tap('studio-creator-next');assert.equal(await page.locator('#studio-chapter-4').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('[id^="studio-tile-outfit-"]').count(),2);assert.equal(await page.locator('#studio-native-stage button').count(),0);
   const shoes=mode==='activation'&&!maleScenario?['ballet','mary_jane']:['sneakers','sneakers'];
   for(const shoe of [...shoes,'none',shoes[1]]){await page.locator('#studio-field-footwear').selectOption(shoe);await ready();assert.equal(await page.locator('#studio-field-footwear').inputValue(),shoe);}
   const outfits=mode==='activation'&&!maleScenario?['female_casualsuit02','female_sportsuit01']:['male_worksuit01','male_casualsuit02'];
   for(const outfit of outfits){await tap('studio-tile-outfit-'+outfit);await ready();assert.equal(await page.locator('#studio-field-footwear').inputValue(),shoes[1]);}
   await shot('independent-footwear');
   if(wardrobe){
    const selectGarment=async(field,value)=>{
     const other=field==='upper'?'lower':'upper',beforeOther=await page.locator('#studio-field-'+other).inputValue();
     await page.locator('#studio-field-'+field).selectOption(value);await ready();
     assert.equal(await page.locator('#studio-field-'+field).inputValue(),value);
     if(beforeOther!=='none')assert.equal(await page.locator('#studio-field-'+other).inputValue(),beforeOther,'changing one slot must retain its selected partner');
    };
    const pairIs=async(upper,lower)=>{assert.equal(await page.locator('#studio-field-upper').inputValue(),upper);assert.equal(await page.locator('#studio-field-lower').inputValue(),lower);assert.equal(await page.locator('#studio-field-footwear').inputValue(),wardrobe.footwear);};
    await selectGarment('upper',wardrobe.initial);await pairIs(wardrobe.initial,wardrobe.initial);
    if(wardrobe.failureSource){
     const stored=await bytes(),previous=await previewWitness();
     assert.equal(previous.skinMatches,1);assert.equal(previous.bones,104);
     assert.ok(previous.draws.length>0&&previous.draws.every(r=>Number.isInteger(r.meshId)),'positive previous GPU mesh identities');
     assert.ok(previous.draws.some(r=>r.count===SOURCE_GOLDEN[wardrobe.initial].upperIndices+SOURCE_GOLDEN[wardrobe.initial].lowerIndices),'complete original outfit before fault');
     const sourcePath='/a5-preview/i2/'+wardrobe.failureSource+'-opaque.glb';
     assert.equal(garmentNetwork.filter(r=>r.source===wardrobe.failureSource&&r.status===200&&!r.injected).length,0,'second input must be cold, not eagerly downloaded');
     const matcher=u=>[sourcePath,sourcePath+'.casgz'].includes(new URL(u).pathname);
     const corrupt=async route=>{injectedRequests.add(route.request());await route.fulfill({status:200,contentType:'application/octet-stream',body:Buffer.from('WARDROBE_SECOND_INPUT_CORRUPT')});};
     await ctx.route(matcher,corrupt);
     try{
      await page.locator('#studio-field-upper').selectOption(wardrobe.upper);
      await page.waitForFunction(()=>document.querySelector('#cas-studio-native .studio-status')?.textContent.startsWith('Не удалось примерить образ:'),null,{timeout:120000});
      assert.ok(injectedRequests.size>0,'real second source request was corrupted');
      assert.equal(await page.locator('#studio-creator-next').isDisabled(),true);
      assert.deepEqual(await bytes(),stored,'failed modular input must not write committed storage');
      assert.deepEqual(await previewWitness(),previous,'failed modular input must retain the previous complete visible rig');
      await shot('modular-source-rejected');
      await tap('studio-creator-cancel');await ready();await pairIs(wardrobe.initial,wardrobe.initial);
      assert.deepEqual(await previewWitness(),previous);assert.deepEqual(await bytes(),stored);
      wardrobeRecovery={source:wardrobe.failureSource,injectedRequests:injectedRequests.size,previous,recovered:true,storageUnchanged:true};
     }finally{await ctx.unroute(matcher,corrupt);}
    }
    const chooseTarget=async()=>{
     // These declared transitions never cross the held female reverse pair.
     if(wardrobe.upper!==wardrobe.initial)await selectGarment('upper',wardrobe.upper);
     if(wardrobe.lower!==wardrobe.initial)await selectGarment('lower',wardrobe.lower);
     await pairIs(wardrobe.upper,wardrobe.lower);
    };
    await chooseTarget();await shot('wardrobe-first');
    for(const shoe of ['none',wardrobe.footwear]){
     await page.locator('#studio-field-footwear').selectOption(shoe);await ready();
     assert.equal(await page.locator('#studio-field-footwear').inputValue(),shoe);
     assert.equal(await page.locator('#studio-field-upper').inputValue(),wardrobe.upper);
     assert.equal(await page.locator('#studio-field-lower').inputValue(),wardrobe.lower);
    }
    const firstInputs=await networkSnapshot('first modular choice after ordinary outfit controls');
    assert.ok(firstInputs.rows.some(r=>r.descriptor&&r.status===200&&r.sha256),'positive modular descriptor receipt');
    for(const source of [wardrobe.upper,wardrobe.lower])assert.ok(firstInputs.rows.some(r=>r.source===source&&r.status===200&&!r.injected&&r.sha256===SOURCE_GOLDEN[source].sha256),'positive original input '+source);
    if(wardrobe.upper!==wardrobe.initial)await selectGarment('upper',wardrobe.initial);
    if(wardrobe.lower!==wardrobe.initial)await selectGarment('lower',wardrobe.initial);
    await pairIs(wardrobe.initial,wardrobe.initial);await shot('original-source-return');
    await chooseTarget();
    const repeatedInputs=await networkSnapshot('repeat modular choice after original source return');
    for(const source of [wardrobe.upper,wardrobe.lower])assert.equal(repeatedInputs.sourceCounts[source],firstInputs.sourceCounts[source],'warm switch must reuse verified original input '+source);
    wardrobeNetworkEvidence={first:firstInputs,repeated:repeatedInputs,expectedSources:[wardrobe.upper,wardrobe.lower],legacyPairRequests:0};
    for(const [label,axes] of [['000',STANDING_ENDPOINTS[0]],['222',STANDING_ENDPOINTS[1]],['mixed',wardrobeAxes]]){
     await tap('studio-chapter-1');await tap('studio-category-body');
     for(const [i,v] of axes.entries()){
      await page.locator('#studio-field-axis'+i).evaluate((n,value)=>{n.value=String(value);n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}))},v);
      await ready();assert.equal(Number(await page.locator('#studio-field-axis'+i).inputValue()),v);
     }
     await tap('studio-chapter-4');await ready();await pairIs(wardrobe.upper,wardrobe.lower);await shot('wardrobe-body-'+label);
    }
    await page.setViewportSize({width:844,height:390});await page.waitForTimeout(600);wardrobeLandscape=await layout();await pairIs(wardrobe.upper,wardrobe.lower);await shot('wardrobe-landscape');
    await page.setViewportSize({width:390,height:844});await page.waitForTimeout(600);await layout();await pairIs(wardrobe.upper,wardrobe.lower);
   }else if(mode==='activation'){
    for(const [field,value,label] of [['lower','female_casualsuit02','sport-casual'],['upper','female_casualsuit02','same-casual'],['upper','female_sportsuit01','sport-casual-again'],['lower','female_sportsuit01','same-sport'],['lower','female_casualsuit02','final-mixed']]){
     await page.locator('#studio-field-'+field).selectOption(value);await ready();assert.equal(await page.locator('#studio-field-'+field).inputValue(),value);assert.equal(await page.locator('#studio-field-footwear').inputValue(),shoes[1]);await shot(label);
    }
   }else{await page.locator('#studio-field-upper').selectOption('male_casualsuit02');await ready();assert.equal(await page.locator('#studio-field-lower').inputValue(),'male_casualsuit02');}
   await tap('studio-creator-next');
   await page.locator('[data-trait="temperament.calm"]').tap();await page.locator('[data-trait="habits.neat"]').tap();
   await page.locator('#studio-aspiration').selectOption('career');await tap('studio-creator-next');await shot('review');
   await tap('studio-creator-next');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
   await page.locator('#cas-create-dialog[open]').waitFor();await noDiagnostics();
   const after=await read(),added=Object.keys(after.characterLibrary?.profilesById??{}).filter(id=>!Object.hasOwn(prior,id));
   assert.equal(added.length,1);const id=added[0],created=after.characterLibrary.profilesById[id];
   assert.equal(created.identity.firstName,'Обычная студия');assert.deepEqual(created.appearance.slots.footwear,{model:shoes[1],color:'original'});assert.deepEqual(created.appearance.base.face,{version:1,axes:faceValues});assert.deepEqual(created.appearance.slots.upper,{model:wardrobe?.upper??(mode==='activation'?'female_sportsuit01':'male_casualsuit02'),color:'original'});assert.deepEqual(created.appearance.slots.lower,{model:wardrobe?.lower??(mode==='activation'?'female_casualsuit02':'male_casualsuit02'),color:'original'});
   if(wardrobe){assert.deepEqual(created.appearance.base.axes,wardrobeAxes);assert.equal(created.appearance.base.outfitId,wardrobe.lower);}
   if(mode==='activation'){assert.deepEqual(residentIdsForSimulation(after),idsBefore);assert.equal((await bytes())[0],sourceBefore);}else assert.equal((await bytes())[1],null);
   await findCreated(id);
   await shot('registry');
   await page.locator('#cas-create-dialog button[aria-label="Закрыть редактор"]').tap();await page.locator('#cas-create-dialog').waitFor({state:'hidden'});
   assert.equal(await page.locator('#cas-studio-native').count(),0);
   await page.reload({waitUntil:'domcontentloaded'});await boot();await noDiagnostics();
   assert.deepEqual((await read()).characterLibrary.profilesById[id],created);
   await registry();await findCreated(id);
   if(mode==='activation'){
    await tap('cas-profile-'+id);await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:120000}),tap('cas-admit-'+id)]);await boot();
    const admitted=await read();assert.deepEqual(residentIdsForSimulation(admitted),[...idsBefore,id]);assert.equal(Object.hasOwn(admitted.characterLibrary?.profilesById??{},id),false);
    assert.deepEqual(admitted.people[id].visual.appearance,created.appearance);await noDiagnostics();
    // Read actual visible GPU morph weights, not a recipe echo or QA endpoint.
    const expected={jaw_neg:.8,jaw_pos:0,cheeks_neg:0,cheeks_pos:.45,nose_neg:0,nose_pos:.75,eyes_neg:.65};
    const garmentCounts=wardrobe?.indices??[1724*3,2964*3];
    // Pinned footwear GLBs: sneakers has three primitives; mary_jane has one.
    const footwearCounts=wardrobe?FOOTWEAR_GOLDEN[wardrobe.footwear].indices:[3012];
    const rendered=async()=>{
     const handle=await page.waitForFunction(async expected=>{
      const pc=await import('playcanvas'),app=pc.Application.getApplication();
      const draws=app.root.findComponents('render').flatMap(c=>c.meshInstances??[]).filter(m=>m.visible&&m.node?.enabled!==false&&m.morphInstance);
      const matching=draws.filter(m=>{const t=m.morphInstance.morph.targets;return Object.entries(expected).every(([name,v])=>{const i=t.findIndex(x=>x.name===name);return i>=0&&Math.abs(m.morphInstance.getWeight(i)-v)<1e-5})});
      return matching.some(m=>m.material.name==='skin')?matching.map(m=>m.material.name):false;
     },expected,{timeout:120000});
     const materials=await handle.jsonValue();await handle.dispose();
     assert.ok(materials.includes('skin'));assert.ok(materials.some(m=>/brow/i.test(m)));assert.ok(materials.some(m=>/lash/i.test(m)));return materials;
    };
    const footwearDraws=async()=>{
     const deadline=Date.now()+120000;let witness=null;
     do{
      witness=await page.evaluate(async({id,expected,footwearCounts})=>{
       const pc=await import('playcanvas'),app=pc.Application.getApplication(),root=app.root.findByName('CAS resident '+id);
       const draws=(root?.findComponents('render')??[]).flatMap(c=>(c.meshInstances??[]).map(m=>({c,m})));
       const visible=({c,m})=>root?.enabled===true&&c.enabled&&c.entity.enabled===true&&m.visible&&m.node?.enabled===true;
       const skin=draws.filter(({m})=>m.material?.name==='skin');
       const matches=skin.filter(v=>visible(v)&&v.m.morphInstance&&Object.entries(expected).every(([name,value])=>{const i=v.m.morphInstance.morph.targets.findIndex(t=>t.name===name);return i>=0&&Math.abs(v.m.morphInstance.getWeight(i)-value)<1e-5}));
       const bones=matches[0]?.m.skinInstance?.bones;
       const details=({c,m})=>({entity:c.entity.name,node:m.node?.name??null,renderEnabled:c.enabled,entityEnabled:c.entity.enabled,nodeEnabled:m.node?.enabled??null,visible:m.visible,material:m.material?.name??null,count:m.mesh.primitive[0]?.count??0,bones:m.skinInstance?.bones?.length??0,targets:m.morphInstance?.morph.targets.length??0,grid:m.morphInstance?.morph.targets.filter(t=>/^grid_[012]{3}$/.test(t.name)).length??0,sameSkeleton:bones?.length===104&&m.skinInstance?.bones?.length===104&&m.skinInstance.bones.every((b,i)=>b===bones[i])});
       const allShoes=draws.filter(({c})=>c.entity.name==='Ready_footwear'),shoe=allShoes.filter(visible),rows=shoe.map(details),counts=rows.map(v=>v.count).sort((a,b)=>a-b);
       const positive=root?.enabled===true&&matches.length===1&&allShoes.length===footwearCounts.length&&rows.length===footwearCounts.length&&counts.every((n,i)=>n===footwearCounts[i])&&rows.every(v=>v.sameSkeleton&&v.targets===26&&v.grid===26);
       return {positive,actorId:id,actorNode:root?.name??null,rootEnabled:root?.enabled??null,skinMatches:matches.length,skin:skin.map(details),expectedIndices:footwearCounts,actualIndices:counts,all:allShoes.map(details),shoes:rows};
      },{id,expected,footwearCounts});
      if(witness.positive){const r=witness.shoes.map(({material,count,bones,targets,grid})=>({material,count,bones,targets,grid}));assert.ok(Array.isArray(r)&&r.length===footwearCounts.length,'positive footwear primitive array required');return r;}
      await page.waitForTimeout(250);
     }while(Date.now()<deadline);
     writeFileSync(dir+'/'+engine+'-production-'+mode+scenarioSuffix+'-footwear-failure.json',JSON.stringify(witness,null,2));
     assert.fail('missing positive footwear witness on admitted resident: '+JSON.stringify(witness));
    };
    // Identify the exact admitted resident by its nondefault face weights,
    // then require both actual visible garment meshes on that very skeleton.
    // Runtime scene entities can be reparented/renamed; don't rely on GLB node names.
    const mixDraws=async()=>{
     const deadline=Date.now()+120000;let witness=null;
     do{
      witness=await page.evaluate(async({expected,actorId})=>{
       const pc=await import('playcanvas'),app=pc.Application.getApplication();
       const root=actorId?app.root.findByName('CAS resident '+actorId):app.root;
       const draws=(root?.findComponents('render')??[]).flatMap(c=>(c.meshInstances??[]).map(m=>({m,entity:c.entity}))).filter(({m,entity})=>m.visible&&m.node?.enabled!==false&&m.morphInstance&&(!actorId||root.enabled===true&&entity.enabled===true&&m.node?.enabled===true));
       const matches=draws.filter(({m})=>m.material.name==='skin'&&Object.entries(expected).every(([name,v])=>{
        const i=m.morphInstance.morph.targets.findIndex(t=>t.name===name);return i>=0&&Math.abs(m.morphInstance.getWeight(i)-v)<1e-5;
       }));
       const bones=matches[0]?.m.skinInstance?.bones;
       const details=({m,entity})=>({entity:entity.name,node:m.node?.name??null,material:m.material.name,count:m.mesh.primitive[0]?.count??0,bones:m.skinInstance?.bones?.length??0,targets:m.morphInstance.morph.targets.length,grid:m.morphInstance.morph.targets.map(t=>t.name).filter(n=>/^grid_[012]{3}$/.test(n)).length});
       const same=bones?.length===104?draws.filter(({m})=>m.skinInstance?.bones?.length===104&&m.skinInstance.bones.every((b,i)=>b===bones[i])):[];
       return {skinMatches:matches.length,actor:same.map(details),all:draws.map(details)};
      },{expected,actorId:id});
      const remaining=witness.actor.slice();
       const garments=garmentCounts.map(count=>{const i=remaining.findIndex(m=>m.count===count&&m.targets===26&&m.grid===26);return i<0?null:remaining.splice(i,1)[0]});
      if(witness.skinMatches===1&&garments.every(Boolean)){
       const stable=({material,count,bones,targets,grid})=>({material,count,bones,targets,grid});
       return garments.map(stable);
      }
      await page.waitForTimeout(250);
     }while(Date.now()<deadline);
     assert.fail('missing positive mixed geometry witness on admitted resident: '+JSON.stringify(witness));
    };
    const mixFirst=await mixDraws();assert.equal(mixFirst.length,garmentCounts.length);const first=await rendered(),shoeFirst=await footwearDraws();await shot('admitted');
    await page.reload({waitUntil:'domcontentloaded'});await boot();await noDiagnostics();
    assert.deepEqual((await read()).people[id].visual.appearance,created.appearance);
    const reloaded=await rendered(),shoeReloaded=await footwearDraws();assert.deepEqual(shoeReloaded,shoeFirst);assert.deepEqual(await mixDraws(),mixFirst);console.log('STUDIO_WARDROBE_WORLD_PASS',engine,JSON.stringify({id,upper:created.appearance.slots.upper,lower:created.appearance.slots.lower,draws:mixFirst}));await shot('admitted-reload');
    if(wardrobe){
     const seatFrontQa=true;
     assert.ok(['w06r3_long','w06r3_short'].includes(wardrobe.upper),'exact corrected W06 garment');
     let entryFront=null;
     // Read-only by default. An explicit walk capture may click the ordinary pause button after its live witness.
     // No runtime QA endpoint, pose write, clock write or direct save write.
     const scene=(walkPause=null)=>page.evaluate(async({id,expected,garmentCounts,footwearCounts,seatFrontQa,walkPause})=>{
      const pc=await import('playcanvas'),app=pc.Application.getApplication(),root=app.root.findByName('CAS resident '+id);
      // PlayCanvas 2.24.1 enabled includes the inherited hierarchy state.
      const visible=root?.enabled===true;
      const allAnims=root?.findComponents('anim')??[],anims=allAnims.filter(a=>a.enabled&&a.entity.enabled===true);
      const animCandidates=allAnims.map(a=>({entity:a.entity.name,componentEnabled:a.enabled,entityEnabled:a.entity.enabled,parent:a.entity.parent?.name??null,parentEnabled:a.entity.parent?.enabled??null,clip:a.baseLayer?.activeState??null,time:a.baseLayer?.activeStateCurrentTime??null,playing:a.baseLayer?.playing??null,speed:a.speed}));
      const draws=(root?.findComponents('render')??[]).filter(c=>c.enabled&&c.entity.enabled===true).flatMap(c=>(c.meshInstances??[]).map(m=>({m,entity:c.entity}))).filter(({m})=>m.visible&&m.node?.enabled===true&&m.morphInstance);
      const skins=draws.filter(({m})=>m.material.name==='skin'&&Object.entries(expected).every(([name,v])=>{const i=m.morphInstance.morph.targets.findIndex(t=>t.name===name);return i>=0&&Math.abs(m.morphInstance.getWeight(i)-v)<1e-5}));
      const bones=skins[0]?.m.skinInstance?.bones;
      const same=bones?.length===104?draws.filter(({m})=>m.skinInstance?.bones?.length===104&&m.skinInstance.bones.every((b,i)=>b===bones[i])):[];
      const remaining=same.slice();
      const garments=garmentCounts.map(count=>{const i=remaining.findIndex(({m})=>m.mesh.primitive[0]?.count===count&&m.morphInstance.morph.targets.length===26&&m.morphInstance.morph.targets.filter(t=>/^grid_[012]{3}$/.test(t.name)).length===26);return i<0?null:remaining.splice(i,1)[0]});
      const shoes=same.filter(({entity,m})=>entity.name==='Ready_footwear'&&m.morphInstance.morph.targets.length===26&&m.morphInstance.morph.targets.filter(t=>/^grid_[012]{3}$/.test(t.name)).length===26);
      const shoeIndices=shoes.map(({m})=>m.mesh.primitive[0]?.count??0).sort((a,b)=>a-b),shoesMatch=shoeIndices.length===footwearCounts.length&&shoeIndices.every((n,i)=>n===footwearCounts[i]);
      const layer=anims[0]?.baseLayer,position=root?.getPosition(),camera=app.root.findByName('Camera')?.camera,box=skins[0]?.m.aabb;
      let bounds=null;
      if(camera&&box){const points=[];for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){const p=camera.worldToScreen(new pc.Vec3(box.center.x+x*box.halfExtents.x,box.center.y+y*box.halfExtents.y,box.center.z+z*box.halfExtents.z));points.push(p)}const xs=points.map(p=>p.x),ys=points.map(p=>p.y);bounds={left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};}
      let seatView=null;
      if(seatFrontQa&&camera&&bones){
       const wrapper=anims[0]?.entity.parent,names=['upperleg01.L','upperleg01.R','lowerleg01.L','lowerleg01.R'],joints=names.map(n=>bones.find(b=>b.name===n));
       if(wrapper?.parent===root&&wrapper.name.startsWith('Actor ')&&joints.every(Boolean)){
        // Same +Z native-wrapper convention as production facingYaw; verify the bent knees independently below.
        const forward=wrapper.getRotation().transformVector(new pc.Vec3(0,0,1)),points=joints.map(b=>b.getPosition().clone());
        const pelvis=points[0].clone().add(points[1]).mulScalar(.5),knees=points[2].clone().add(points[3]).mulScalar(.5),kneeRay=knees.clone().sub(pelvis);
        const eye=camera.entity.getPosition().clone(),ray=eye.clone().sub(pelvis),look=camera.entity.forward,rad=180/Math.PI;
        const yaw=Math.atan2(ray.x,ray.z)*rad,facing=Math.atan2(forward.x,forward.z)*rad,horizontal=Math.hypot(ray.x,ray.z),kneeLength=Math.hypot(kneeRay.x,kneeRay.z);
        const projected=[pelvis,...points.slice(0,2)].map(p=>{const s=camera.worldToScreen(p);return {x:s.x,y:s.y,z:s.z,canvas:document.elementFromPoint(s.x,s.y)===document.getElementById('game-canvas')};});
        seatView={wrapper:wrapper.name,owner:wrapper.parent.name,forward:forward.toArray(),camera:eye.toArray(),cameraLook:look.toArray(),pelvis:pelvis.toArray(),knees:knees.toArray(),
         relativeYaw:((yaw-facing+540)%360)-180,cameraPitch:Math.atan2(-look.y,Math.hypot(look.x,look.z))*rad,elevation:Math.atan2(ray.y,horizontal)*rad,
         frontCos:(forward.x*ray.x+forward.z*ray.z)/(Math.hypot(forward.x,forward.z)*horizontal),
         kneeAdvance:(kneeRay.x*forward.x+kneeRay.z*forward.z)/Math.hypot(forward.x,forward.z),
         kneeCameraCos:kneeLength>1e-8?(kneeRay.x*ray.x+kneeRay.z*ray.z)/(kneeLength*horizontal):null,
         pelvisScreen:projected,hipSpanPixels:Math.hypot(projected[1].x-projected[2].x,projected[1].y-projected[2].y)};
       }
      }
      const observed={actorNode:root?.name??null,rootEnabled:visible,skinMatches:skins.length,animCandidates,positive:visible&&anims.length===1&&skins.length===1&&garments.every(Boolean)&&shoesMatch,clip:layer?.activeState??null,time:layer?.activeStateCurrentTime??null,playing:layer?.playing??null,speed:anims[0]?.speed??null,position:position?[position.x,position.y,position.z]:null,bones:bones?.length??0,garmentIndices:garments.map(v=>v?.m.mesh.primitive[0]?.count??null),footwearDraws:shoes.length,footwearIndices:shoeIndices,finite:!!bones&&bones.every(b=>Array.from(b.getWorldTransform().data).every(Number.isFinite)),pose:bones?.flatMap(b=>Array.from(b.getLocalRotation().toArray()))??[],bounds,...(seatFrontQa?{seatView}:{}),viewport:{width:innerWidth,height:innerHeight}};
      const previous=walkPause?.previous;
      if(previous?.positive&&previous.finite&&previous.clip==='Toyxyz_Walk_forwards'&&previous.speed>0&&observed.positive&&observed.finite&&observed.clip==='Toyxyz_Walk_forwards'&&observed.speed>0&&
       Math.hypot(observed.position[0]-walkPause.start[0],observed.position[2]-walkPause.start[2])>.05&&
       Math.abs(observed.time-previous.time)>1e-5&&Math.hypot(observed.position[0]-previous.position[0],observed.position[2]-previous.position[2])>1e-5){
       // Final advancing sample and UI pause share this browser task: no Node IPC/actionability gap.
       const button=document.getElementById('pause-btn'),rect=button?.getBoundingClientRect(),style=button&&getComputedStyle(button);
       const hit=rect?document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)?.closest('button'):null;
       const before={label:button?.getAttribute('aria-label')??null,disabled:button?.disabled??true,rect:rect?.toJSON()??null,hit:hit?.id??null,
        display:style?.display??null,visibility:style?.visibility??null,opacity:style?.opacity??null};
       const actionable=button instanceof HTMLButtonElement&&!button.disabled&&!button.closest('[inert]')&&before.label==='Пауза'&&hit===button&&
        rect.width>=44&&rect.height>=44&&rect.left>=0&&rect.top>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight&&style.display!=='none'&&style.visibility==='visible'&&Number(style.opacity)>0;
       observed.uiPause={method:'HTMLElement.click through registered pause UI handler',before,clicked:false,ok:false,previous};
       if(actionable){
        const eventReceipt=e=>{observed.uiPause.event={type:e.type,isTrusted:e.isTrusted,target:e.target?.id??null};};
        button.addEventListener('click',eventReceipt,{once:true,capture:true});
        try{button.click();observed.uiPause.clicked=true;}finally{button.removeEventListener('click',eventReceipt,{capture:true});}
        observed.uiPause.after={label:button.getAttribute('aria-label')};
        observed.uiPause.ok=observed.uiPause.event?.type==='click'&&observed.uiPause.after.label==='Продолжить';
       }
      }
      return observed;
     },{id,expected,garmentCounts,footwearCounts,seatFrontQa,walkPause});
     const waitScene=async(predicate,label,timeout=30000,sampleScene=scene)=>{
      const started=Date.now(),end=started+timeout,history=[];let r,lastSignature=null,lastSample=-Infinity,droppedSamples=0;
      do{
       r=await sampleScene();const now=Date.now(),{pose,...sample}=r;
       const signature=JSON.stringify([r.positive,r.clip,r.playing,r.speed,r.garmentIndices,r.footwearIndices,r.animCandidates.map(a=>[a.componentEnabled,a.entityEnabled,a.parentEnabled,a.clip,a.playing,a.speed])]);
       if(signature!==lastSignature||now-lastSample>=250){history.push({elapsedMs:now-started,...sample});if(history.length>256){history.splice(1,1);droppedSamples++;}lastSignature=signature;lastSample=now;}
       if(r.positive&&r.finite&&predicate(r))return r;
       await page.waitForTimeout(50);
      }while(Date.now()<end);
      let saved=null,savedReadError=null;
      try{const checkpoint=await read(),actor=getActor(checkpoint,id);saved={source:'last persisted snapshot; may lag live UI',minutes:checkpoint.minutes,paused:checkpoint.paused,actorFound:!!actor,action:actor?.action?JSON.parse(JSON.stringify(actor.action)):null,position:actor?.position?{...actor.position}:null,event:actor?.event??null,appearance:checkpoint.people?.[id]?.visual?.appearance??null};}catch(error){savedReadError=String(error.stack||error);}
      const receipt={id,label,timeout,elapsedMs:Date.now()-started,expectedAppearance:created.appearance,garmentCounts,footwearCounts,worldEvidence,seatResponses:[...seatResponses],errors:[...errors],http:[...http],history,droppedSamples,last:r,saved,savedReadError};
      const path=dir+'/'+engine+'-production-'+mode+scenarioSuffix+'-'+label.replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'-failure.json';
      writeFileSync(path,JSON.stringify(receipt,null,2));
      assert.fail(label+': '+JSON.stringify({receipt:path,last:r,saved,savedReadError}));
     };
     const pause=async()=>{assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'Пауза');await tap('pause-btn');const saved=await read();assert.equal(saved.paused,true);const actor=getActor(saved,id);assert.ok(actor,'decoded bound actor');return {minutes:saved.minutes,action:actor.action?JSON.parse(JSON.stringify(actor.action)):null,position:{...actor.position},appearance:saved.people[id].visual.appearance};};
     const resume=async()=>{assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'Продолжить');await tap('pause-btn');assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'Пауза');};
     // DOM touch PointerEvents enter the production handlers; WebKit mobile has no mouse wheel.
     const touchCamera=(kind,delta)=>page.evaluate(async({kind,delta})=>{
      const canvas=document.getElementById('game-canvas'),rect=canvas.getBoundingClientRect(),steps=12,anchors=[[.5,.5],[.5,.4],[.5,.6],[.4,.5],[.6,.5]];
      let plan=null;const rejected=[];
      for(const [fx,fy] of anchors){
       const x=rect.left+rect.width*fx,y=rect.top+rect.height*fy;
       const from=kind==='pinch'?[{x:x-30,y},{x:x+30,y}]:[{x,y}],to=kind==='pinch'?[{x:x-30*delta.ratio,y},{x:x+30*delta.ratio,y}]:[{x:x+delta.dx,y:y+delta.dy}];
       const frames=Array.from({length:steps+1},(_,n)=>from.map((p,i)=>({x:p.x+(to[i].x-p.x)*n/steps,y:p.y+(to[i].y-p.y)*n/steps})));
       const blocked=frames.flat().find(p=>p.x<rect.left+8||p.x>rect.right-8||p.y<rect.top+8||p.y>rect.bottom-8||document.elementFromPoint(p.x,p.y)!==canvas);
       if(!blocked){plan={from,to,frames};break;}rejected.push({anchor:[x,y],blocked});
      }
      if(!plan)return {ok:false,kind,delta,reason:'no unobstructed canvas gesture',rejected};
      const events=[],send=(type,p,i)=>{
       const event=new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'touch',pointerId:801+i,isPrimary:i===0,clientX:p.x,clientY:p.y,button:0,buttons:type==='pointerup'?0:1,pressure:type==='pointerup'?0:.5,width:1,height:1});
       canvas.dispatchEvent(event);events.push({type,pointerId:801+i,x:p.x,y:p.y,isTrusted:event.isTrusted,defaultPrevented:event.defaultPrevented});
      };
      // The production handler catches unsupported capture; do not replace any input API.
      try{plan.from.forEach((p,i)=>send('pointerdown',p,i));for(const points of plan.frames.slice(1)){points.forEach((p,i)=>send('pointermove',p,i));await new Promise(resolve=>requestAnimationFrame(resolve));}}
      finally{plan.to.forEach((p,i)=>send('pointerup',p,i));}
      return {ok:true,kind,delta,pointerType:'touch',from:plan.from,to:plan.to,steps,events};
     },{kind,delta});
     const pausedSeatSnapshot=async()=>{const saved=await read(),actor=getActor(saved,id);assert.equal(saved.paused,true);assert.ok(actor);return {minutes:saved.minutes,action:actor.action?JSON.parse(JSON.stringify(actor.action)):null,position:{...actor.position},appearance:saved.people[id].visual.appearance};};
     const frame=async(label,requestedSeatView=null)=>{
      await menu();if(await page.locator('#item-labels-btn').getAttribute('aria-pressed')==='true')await tap('item-labels-btn');await tap('menu-find-resident-btn');await page.waitForTimeout(1500);
      assert.equal(await page.locator('#rotate-camera-btn').getAttribute('aria-pressed'),'false','ordinary one-finger pan mode');
      let r=await scene();assert.ok(r.positive&&r.bounds,JSON.stringify(r));
      const framing={method:'DOM touch PointerEvents through production camera handlers',before:r.bounds,inputs:[],...(requestedSeatView?{requestedSeatView}: {})};
      const saveFraming=()=>writeFileSync(dir+'/'+engine+'-production-'+mode+scenarioSuffix+'-wardrobe-world-'+label+'-framing.json',JSON.stringify({id,label,...framing,observed:r.bounds,...(requestedSeatView?{seatView:r.seatView}: {}),viewport:r.viewport},null,2));
      const gesture=async(kind,delta)=>{const receipt=await touchCamera(kind,delta);framing.inputs.push(receipt);await page.waitForTimeout(250);r=await scene();saveFraming();assert.ok(receipt.ok&&receipt.events.filter(e=>e.type==='pointerdown').every(e=>e.defaultPrevented)&&receipt.events.some(e=>e.type==='pointermove'&&e.defaultPrevented),JSON.stringify(receipt));assert.ok(r.positive&&r.bounds,JSON.stringify(r));};
      const alignSeatView=async()=>{
       assert.ok(seatFrontQa&&r.seatView,'actual native wrapper and camera required');
       await menu();await tap('menu-rotate-btn');assert.equal(await page.locator('#rotate-camera-btn').getAttribute('aria-pressed'),'true');await tap('view-close');
       for(let n=0;n<6;n++){
        const yawError=((requestedSeatView.yaw-r.seatView.relativeYaw+540)%360)-180,pitchError=28-r.seatView.cameraPitch;
        if(Math.abs(yawError)<=6&&Math.abs(pitchError)<=4)break;
        // Existing one-finger orbit: -0.52 degrees/px yaw, +0.38 degrees/px pitch.
        await gesture('orbit',{dx:Math.max(-120,Math.min(120,-yawError/.52)),dy:Math.max(-80,Math.min(80,pitchError/.38))});
       }
       await menu();await tap('menu-rotate-btn');assert.equal(await page.locator('#rotate-camera-btn').getAttribute('aria-pressed'),'false');await tap('view-close');
       r=await scene();
      };
      if(requestedSeatView)await alignSeatView();
      const height=r.bounds.bottom-r.bounds.top;assert.ok(Number.isFinite(height)&&height>0);
      const ratio=Math.max(.65,Math.min(2.5,(requestedSeatView?320:220)/height));
      if(Math.abs(ratio-1)>.05)await gesture('pinch',{ratio});
      framing.afterPinch=r.bounds;
      const center=async()=>{const dx=r.viewport.width/2-(r.bounds.left+r.bounds.right)/2,dy=(85+r.viewport.height-115)/2-(r.bounds.top+r.bounds.bottom)/2;
       if(Math.abs(dx)>12||Math.abs(dy)>12)await gesture('pan',{dx:Math.max(-110,Math.min(110,dx)),dy:Math.max(-150,Math.min(150,dy))});};
      await center();
      // Pan also moves the eye in world space. Allow one bounded UI correction, then fail closed.
      if(requestedSeatView&&Math.abs(r.seatView.relativeYaw-requestedSeatView.yaw)>8){await alignSeatView();await center();}
      framing.afterPan=r.bounds;saveFraming();
      assert.ok(r.positive&&r.finite&&r.bounds&&r.bounds.bottom-r.bounds.top>=160,JSON.stringify(r));
      assert.ok(r.bounds.left>=0&&r.bounds.right<=r.viewport.width&&r.bounds.top>=55&&r.bounds.bottom<=r.viewport.height-70,'actual resident must fit visible WORLD frame: '+JSON.stringify(r.bounds));
      if(requestedSeatView){
       const checkView=s=>{
        const v=s.seatView;assert.ok(s.positive&&s.finite&&v,JSON.stringify(s));
        assert.equal(s.clip,'Toyxyz_Sit_to_Stand_Transition_M');assert.equal(s.playing,false);
        assert.ok(requestedSeatView.phase!=='hold'?s.time>.05&&s.time<185/30-.05:Math.abs(s.time)<1e-6,'actual requested seat phase');
        assert.ok(Math.abs(v.relativeYaw-requestedSeatView.yaw)<=12&&v.frontCos>.5,'front-facing native rig required: '+JSON.stringify(v));
        assert.ok(v.cameraPitch>=24-1e-4&&v.cameraPitch<=33&&v.elevation>=5&&v.elevation<=38,'ordinary low front camera required: '+JSON.stringify(v));
        assert.ok(s.bounds.bottom-s.bounds.top>=260&&v.hipSpanPixels>=12,'pelvis region must be large enough to inspect');
        assert.ok(s.bounds.left>=0&&s.bounds.right<=s.viewport.width&&s.bounds.top>=55&&s.bounds.bottom<=s.viewport.height-70,'actual full resident must remain inside the visible WORLD frame');
        assert.ok(v.pelvisScreen.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.z>0&&p.x>=20&&p.x<=s.viewport.width-20&&p.y>=100&&p.y<=s.viewport.height-120&&p.canvas),'pelvis region must remain inside unobstructed canvas');
        if(requestedSeatView.phase==='hold')assert.ok(v.kneeAdvance>.12&&v.kneeCameraCos>(requestedSeatView.yaw===0?.85:.45),'actual bent knees must face the camera: '+JSON.stringify(v));
       };
       // Observe after every framing/menu operation and immediately around the actual PNG.
       await noDiagnostics();framing.savedBefore=await pausedSeatSnapshot();assert.deepEqual(framing.savedBefore,requestedSeatView.saved);
       const beforeCapture=await scene();checkView(beforeCapture);
       await shot('wardrobe-world-'+label);
       const afterCapture=await scene();checkView(afterCapture);framing.savedAfter=await pausedSeatSnapshot();assert.deepEqual(framing.savedAfter,requestedSeatView.saved);
       assert.equal(beforeCapture.pose.length,416);assert.equal(afterCapture.pose.length,416);
       framing.capturePoseMaxDelta=Math.max(...afterCapture.pose.map((v,i)=>Math.abs(v-beforeCapture.pose[i])));assert.ok(framing.capturePoseMaxDelta<.0001);
       assert.ok(Math.abs(afterCapture.time-beforeCapture.time)<1e-8);assert.ok(Math.hypot(...afterCapture.seatView.camera.map((v,i)=>v-beforeCapture.seatView.camera[i]))<1e-5,'camera must remain stationary during capture');
       assert.ok(Math.hypot(...afterCapture.seatView.cameraLook.map((v,i)=>v-beforeCapture.seatView.cameraLook[i]))<1e-5,'camera aim must remain stationary during capture');
       const {pose:beforePose,...before}=beforeCapture,{pose:afterPose,...after}=afterCapture;
       framing.beforeCapture=before;framing.afterCapture=after;r=afterCapture;saveFraming();return {...r,framing};
      }
      await noDiagnostics();await shot('wardrobe-world-'+label);return {...r,framing};
     };
     const compact=({pose,...rest})=>rest;
     await tap('pick-'+id);assert.equal(await page.locator('#pick-'+id).getAttribute('aria-pressed'),'true');
     await menu();if(await page.locator('#auto-btn').getAttribute('aria-pressed')==='true')await tap('auto-btn');
     if(await page.locator('#item-labels-btn').getAttribute('aria-pressed')!=='true')await tap('item-labels-btn');
     await tap('view-close');assert.equal(await page.locator('#speed-btn').innerText(),'1×');
     // Admission/reload need not preserve the seed pause; establish it through the real UI.
     if(await page.locator('#pause-btn').getAttribute('aria-label')==='Пауза')await pause();
     assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'Продолжить');assert.equal((await read()).paused,true);
     const idle=await waitScene(r=>r.clip==='Toyxyz_Idle_relaxed','ordinary idle');
     const idleFrame=await frame('idle');assert.equal(idleFrame.clip,'Toyxyz_Idle_relaxed');
     worldEvidence.push({state:'idle',scene:compact(idleFrame)});
     // Restore the ordinary room view to choose a real installed sofa label.
     await menu();await tap('menu-reset-camera-btn');if(await page.locator('#item-labels-btn').getAttribute('aria-pressed')!=='true')await tap('item-labels-btn');await tap('view-close');await page.waitForTimeout(250);
     const sofa=page.locator('.hotspot[data-action-id="sofa"]:visible').first();await sofa.waitFor({state:'visible',timeout:10000});
     const targetId=await sofa.getAttribute('data-instance-id');assert.ok(targetId);
     await sofa.tap();await page.locator('#action-sheet').waitFor({state:'visible'});await tap('action-button');
     const start=await scene();let previousWalk=null,walkFirst=null;
     await resume();
     const moving=await waitScene(r=>{
      if(r.clip!=='Toyxyz_Walk_forwards'||!(r.speed>0)||Math.hypot(r.position[0]-start.position[0],r.position[2]-start.position[2])<=.05)return false;
      const ok=previousWalk&&Math.abs(r.time-previousWalk.time)>1e-5&&Math.hypot(r.position[0]-previousWalk.position[0],r.position[2]-previousWalk.position[2])>1e-5;
      if(ok)assert.equal(r.uiPause?.ok,true,'live advancing witness must synchronously activate the visible pause control: '+JSON.stringify(r.uiPause));
      if(!walkFirst)walkFirst=r;previousWalk=r;return !!ok;
     },'real sofa approach with advancing walk and position',30000,()=>scene({start:start.position,previous:previousWalk?{positive:previousWalk.positive,finite:previousWalk.finite,clip:previousWalk.clip,speed:previousWalk.speed,time:previousWalk.time,position:previousWalk.position}:null}));
     assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'Продолжить');
     // A rendered walk may lag logical arrival. Keep the actual saved phase strict and fail closed.
     const walkingSave=await pausedSeatSnapshot();assert.equal(walkingSave.action?.id,'sofa');assert.equal(walkingSave.action?.phase,'walking');assert.equal(walkingSave.action?.targetInstanceId,targetId);
     assert.deepEqual(walkingSave.appearance,created.appearance);
     const walkFrame=await frame('walk');assert.equal(walkFrame.clip,'Toyxyz_Walk_forwards');
     worldEvidence.push({state:'walk',source:'UI sofa approach',targetId,saved:walkingSave,first:compact(walkFirst),moving:compact(moving),scene:compact(walkFrame)});
     await resume();
     if(seatFrontQa){
      const entering=await waitScene(r=>r.clip==='Toyxyz_Sit_to_Stand_Transition_M'&&r.playing===false&&r.time>.05&&r.time<185/30-.05,'real seat entry before hold');
      const entrySave=await pause();assert.equal(entrySave.action?.id,'sofa');assert.equal(entrySave.action?.phase,'using');assert.equal(entrySave.action?.targetInstanceId,targetId);
      assert.ok(entrySave.action.elapsed>0&&entrySave.action.elapsed<3,'UI pause must catch actual entry, never substitute a held pose');assert.deepEqual(entrySave.appearance,created.appearance);
      const entry=await waitScene(r=>r.clip==='Toyxyz_Sit_to_Stand_Transition_M'&&r.playing===false&&r.time>.05&&r.time<185/30-.05,'paused real seat entry');
      const entryFrame=await frame('sit-entry-front',{yaw:0,phase:'entry',saved:entrySave});
      assert.ok(Math.abs(entryFrame.time-entry.time)<1e-8);assert.equal(entryFrame.pose.length,entry.pose.length);assert.ok(Math.max(...entryFrame.pose.map((v,i)=>Math.abs(v-entry.pose[i])))<.0001,'camera input must not change the entry pose');
      entryFront={source:'UI sofa entry and pause; no pose or clock writes',targetId,saved:entrySave,entering:compact(entering),scene:compact(entryFrame)};
      await resume();
     }
     await waitScene(r=>r.clip==='Toyxyz_Sit_to_Stand_Transition_M'&&r.playing===false&&Math.abs(r.time)<1e-6,'real seated hold');
     const seatedSave=await pause();assert.equal(seatedSave.action?.id,'sofa');assert.equal(seatedSave.action?.phase,'using');assert.equal(seatedSave.action?.targetInstanceId,targetId);
     assert.ok(seatedSave.action.elapsed>=3&&seatedSave.action.elapsed<=ACTIONS.sofa.duration-3,JSON.stringify(seatedSave.action));assert.deepEqual(seatedSave.appearance,created.appearance);
     const seated=await waitScene(r=>r.clip==='Toyxyz_Sit_to_Stand_Transition_M'&&Math.abs(r.time)<1e-6,'paused seat draw');
     await page.waitForTimeout(300);const still=await scene();assert.ok(still.positive&&still.finite);assert.equal(still.clip,seated.clip);assert.ok(Math.abs(still.time-seated.time)<1e-8);assert.equal(still.pose.length,416);assert.equal(seated.pose.length,416);
     const poseDelta=Math.max(...still.pose.map((v,i)=>Math.abs(v-seated.pose[i])));assert.ok(poseDelta<.0001,'paused seated pose drift '+poseDelta);
     assert.ok(seatResponses.some(r=>r.status===200),'actual '+wardrobe.seatSource+' compact seat reference response missing');
     const seatFrame=await frame('sit');assert.equal(seatFrame.clip,seated.clip);assert.ok(Math.abs(seatFrame.time)<1e-6);
     let additionalSeatViews=null;
     if(seatFrontQa){
      assert.ok(entryFront);const front=await frame('sit-front',{yaw:0,phase:'hold',saved:seatedSave}),side=await frame('sit-front-side',{yaw:45,phase:'hold',saved:seatedSave});
      for(const capture of [front,side]){assert.equal(capture.pose.length,seated.pose.length);assert.ok(Math.max(...capture.pose.map((v,i)=>Math.abs(v-seated.pose[i])))<.0001,'camera input must preserve the real held seat');}
      assert.ok(entryFront.scene.time>front.time+.05,'actual entry must progress to the existing held endpoint');
      additionalSeatViews={entryFront,front:compact(front),frontSide:compact(side),scope:'additional inspection evidence; visual ART decision remains separate'};
     }
     worldEvidence.push({state:'sit',source:'UI sofa action; persisted using phase; visible native rig',targetId,saved:seatedSave,scene:compact(seatFrame),pausedPoseMaxDelta:poseDelta,seatResponses:[...seatResponses],...(additionalSeatViews?{additionalSeatViews}: {})});
     // Complete the same real sofa command through the existing UI and native
     // source time. Exit is observed after hold, not a manually set animation.
     await resume();
     const exiting=await waitScene(r=>r.clip==='Toyxyz_Sit_to_Stand_Transition_M'&&r.playing===false&&r.time>.05&&r.time<185/30-.05,'native seat exit',30000);
     const exitSave=await pause();assert.equal(exitSave.action?.id,'sofa');assert.equal(exitSave.action?.phase,'using');assert.equal(exitSave.action?.targetInstanceId,targetId);
     assert.ok(exitSave.action.elapsed>ACTIONS.sofa.duration-3&&exitSave.action.elapsed<ACTIONS.sofa.duration,'actual exit elapsed '+JSON.stringify(exitSave.action));assert.deepEqual(exitSave.appearance,created.appearance);
     const exitFrame=await frame('sit-exit-front-side',{yaw:45,phase:'exit',saved:exitSave});
     assert.ok(exitFrame.time>.05&&exitFrame.time<185/30-.05);
     await resume();
     const returned=await waitScene(r=>r.clip==='Toyxyz_Idle_relaxed','native completed seat returns idle',30000);
     const returnedSave=await pause();assert.equal(returnedSave.action,null,'ordinary sofa command fully complete');assert.deepEqual(returnedSave.appearance,created.appearance);
     const returnFrame=await frame('after-seat');
     assert.equal(returnFrame.clip,'Toyxyz_Idle_relaxed');
     worldEvidence[worldEvidence.length-1].exit={source:'same native UI command after hold',witness:compact(exiting),saved:exitSave,scene:compact(exitFrame)};
     worldEvidence[worldEvidence.length-1].completed={saved:returnedSave,witness:compact(returned),scene:compact(returnFrame)};
     assert.deepEqual(await mixDraws(),mixFirst);assert.deepEqual(await footwearDraws(),shoeFirst);await noDiagnostics();
     console.log('STUDIO_WARDROBE_MOTION_PASS',engine,JSON.stringify({caseId:wardrobe.id,id,bodyAxes:wardrobeAxes,garmentIndices:garmentCounts,ordinaryURL:page.url(),worldEvidence}));
    }
    console.log('STUDIO_FACE_WORLD_PASS',engine,JSON.stringify({id,faceValues,first,reloaded}));
   }
   if(mode==='legacy-quota'){
    const draftToReview=async name=>{
     await tap('cas-new');await ready();await page.locator('#studio-first-name').fill(name);
     await tap('studio-creator-next');await tap('studio-creator-next');await tap('studio-creator-next');
     await page.locator('[data-trait="temperament.calm"]').tap();await page.locator('[data-trait="habits.neat"]').tap();
     await page.locator('#studio-aspiration').selectOption('career');await tap('studio-creator-next');
    };
    const count=()=>page.evaluate(()=>({writes:__ordinaryV1Writes,attempts:__ordinaryV1Attempts}));
    await draftToReview('Отказ записи');
    const beforeQuota=await bytes(),quotaCount=await count();
    await page.evaluate(()=>{window.__ordinaryV1Quota=true});
    await tap('studio-creator-next');
    await page.waitForFunction(()=>document.getElementById('studio-creator-hint')?.textContent.includes('Не удалось сохранить'),{},{timeout:30000});
    assert.equal((await count()).writes,quotaCount.writes);assert.ok((await count()).attempts>quotaCount.attempts);
    assert.deepEqual(await bytes(),beforeQuota);assert.equal(await page.locator('#studio-creator-next').isDisabled(),false);
    await page.evaluate(()=>{window.__ordinaryCleanupFault=true});
    await tap('studio-native-close');
    await page.waitForFunction(()=>document.getElementById('studio-native-close')?.disabled&&window.__ordinaryCleanupThrows===1,{},{timeout:20000});
    assert.equal(await page.locator('#studio-native-recover').isVisible(),true);
    const recoveryBefore=await recoveryHitTargets();await shot('terminal-recovery');
    await tap('studio-native-recover');
    await page.waitForFunction(()=>document.getElementById('studio-native-recover')?.disabled,{},{timeout:10000});
    const recoveryAfter=await recoveryHitTargets();await shot('recovery-save-rejected');
    console.log('STUDIO_RECOVERY_HIT_TARGETS_PASS',engine,JSON.stringify({before:recoveryBefore,after:recoveryAfter}));
    assert.equal((await count()).writes,quotaCount.writes);assert.deepEqual(await bytes(),beforeQuota);
    await page.evaluate(()=>window.addEventListener('pagehide',()=>sessionStorage.setItem('v1-quota-exit-writes',String(__ordinaryV1Writes)),{once:true}));
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),tap('studio-native-reload')]);await boot();await noDiagnostics();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('v1-quota-exit-writes')),String(quotaCount.writes));
    assert.deepEqual((await read()).characterLibrary.profilesById[id],created);
    await registry();await draftToReview('Неясная запись V1');
    const priorUnknown=await read(),unknownCount=await count();
    await page.evaluate(()=>{window.__ordinaryV1AfterWrite=true});
    await tap('studio-creator-next');
    await page.waitForFunction(()=>document.getElementById('studio-creator-hint')?.textContent.includes('Результат сохранения не подтверждён'),{},{timeout:30000});
    const uncertain=await bytes(),unknownRoot=await read();
    const addedUnknown=Object.keys(unknownRoot.characterLibrary.profilesById).filter(x=>!Object.hasOwn(priorUnknown.characterLibrary.profilesById,x));
    assert.equal(addedUnknown.length,1);const unknownId=addedUnknown[0];assert.equal(unknownRoot.characterLibrary.profilesById[unknownId].identity.firstName,'Неясная запись V1');
    assert.equal((await count()).writes,unknownCount.writes+1);assert.equal(await page.locator('#studio-creator-next').isDisabled(),true);
    assert.equal(await page.locator('[data-profile="'+unknownId+'"]').count(),0,'unconfirmed profile not published in current library');
    await page.evaluate(()=>window.addEventListener('pagehide',()=>sessionStorage.setItem('v1-unknown-exit-writes',String(__ordinaryV1Writes)),{once:true}));
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),tap('studio-native-reload')]);await boot();await noDiagnostics();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('v1-unknown-exit-writes')),String(unknownCount.writes+1));
    assert.deepEqual((await read()).characterLibrary.profilesById,unknownRoot.characterLibrary.profilesById);
    await registry();
    const row=page.locator('[data-profile="'+unknownId+'"]');await row.waitFor({state:'visible'});
    assert.equal(await row.locator('img.cas-portrait').isVisible(),false,'no portrait for unconfirmed write');
    assert.equal((await bytes())[1],null);
    console.log('STUDIO_R2_01_02_LEGACY_FAULT_PASS',engine,JSON.stringify({quotaRejected:true,terminalCleanup:true,recoverySaveFailed:true,noExtraWrites:true,uncertainRecovered:1,noUnconfirmedPortrait:true}));
   }
   assert.ok(engineRequests.every(u=>u===expectedEngine),JSON.stringify(engineRequests));
   if(wardrobe){wardrobeNetworkEvidence.final=await networkSnapshot('completed create admit reload and motion');assert.equal(worldEvidence.length,3);if(wardrobe.failureSource)assert.equal(wardrobeRecovery?.recovered,true);}
   assert.deepEqual(errors,[]);assert.deepEqual(http,[]);const result={mode,id,portrait,landscape,created:true,reload:true,admitted:mode==='activation',noDiagnostics:true,...(wardrobe?{wardrobeCase:wardrobe.id,upper:wardrobe.upper,lower:wardrobe.lower,bodyAxes:wardrobeAxes,standingEndpoints:STANDING_ENDPOINTS,wardrobeLandscape,worldEvidence,inputs:wardrobeNetworkEvidence,recovery:wardrobeRecovery}: {})};results.push(result);console.log('STUDIO_PRODUCTION_ENTRY_PASS',engine,JSON.stringify(result));
  }catch(e){try{await shot('failure')}catch{};console.error('STUDIO_PRODUCTION_ENTRY_FAILURE',engine,mode,String(e.stack||e));throw e}finally{writeFileSync(dir+'/'+engine+'-production-'+mode+scenarioSuffix+'-studio-lifecycle.json',JSON.stringify(lifecycle,null,2));await ctx.close();}
 }
}finally{await browser.close();writeFileSync(dir+'/report-production-'+engine+scenarioSuffix+'.json',JSON.stringify(results,null,2));}
assert.equal(results.length,modes.length);
