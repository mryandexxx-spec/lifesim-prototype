/** Actual reusable CAS component and canonical save admission in mobile browser;
 * harness is not the future live CAS screen or physical iPhone acceptance. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {chromium,webkit} from 'playwright';
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.LP_EXPECTED_SHA)assert.equal(sha,process.env.LP_EXPECTED_SHA);
const out='artifacts/lp02c-picker';mkdirSync(out,{recursive:true});
const report={sha,cases:[],limitations:['isolated actual reusable component; live CAS integration still open','mobile emulation only']};
for(const [engine,launcher] of [['chromium',chromium],['webkit',webkit]]){
 for(const [width,height] of [[320,568],[390,844]]){
  const row={engine,width,height,status:'OPEN',errors:[]};report.cases.push(row);
  let browser;
  try{
   browser=await launcher.launch({headless:true});
   const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1});
   const page=await context.newPage();page.on('pageerror',e=>row.errors.push(e.message));
   await page.goto('http://127.0.0.1:8765/package.json');
   await page.setContent('<!doctype html><html lang="ru"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;font:16px system-ui}#host{height:100%;width:100%}</style></head><body><main id="host"></main></body></html>');
   await page.evaluate(async()=>{
    const {mountTraitPicker}=await import('/src/trait-picker.js');
    const {newHousehold,loadHousehold}=await import('/src/household.js');
    const {newGame,SAVE_KEY}=await import('/src/simulation.js');
    const {proposePopulationSave,commitPopulationSave}=await import('/src/resident-population.js');
    const root=newHousehold(),id='resident_3';window.__base=JSON.stringify(root);window.__touches=0;window.__writes=0;
    localStorage.setItem(SAVE_KEY,window.__base);
    document.addEventListener('touchstart',e=>{if(e.isTrusted)window.__touches++;},{passive:true});
    mountTraitPicker(document.querySelector('#host'),{onConfirm:profile=>{
     const actor=newGame();actor.personality=profile;
     const pop={schema:1,nextResidentSerial:4,residentsById:{[id]:{id,identity:{firstName:'Вера',lastName:'Тест',lifeStage:'adult'},actor}},
      linksByResident:Object.fromEntries(['alex','mira',id].map(x=>[x,{familyId:'family_1',dwellingId:'dwelling_1'}])),kinship:[]};
     const result=commitPopulationSave(root,proposePopulationSave(root,pop,loadHousehold),text=>{window.__writes++;localStorage.setItem(SAVE_KEY,text);});
     window.__confirmed=result.ok;window.__unchanged=JSON.stringify(root)===window.__base;
    }});
   });
   const choose=id=>page.locator('[data-trait="'+id+'"]'),confirm=page.locator('.trait-confirm');
   async function tap(el){await el.scrollIntoViewIfNeeded();const box=await el.boundingBox();assert.ok(box&&box.height>=44&&box.width>=44);await el.tap();}
   assert.equal(await page.locator('.trait-choice').count(),24);assert.equal(await confirm.isDisabled(),true);
   await tap(choose('pace.patient'));assert.equal(await choose('pace.impatient').isDisabled(),true);
   assert.match(await choose('pace.impatient').innerText(),/Несовместимо/);assert.equal(await confirm.isDisabled(),true);
   await tap(choose('communication.direct'));assert.equal(await confirm.isEnabled(),true);
   await tap(choose('communication.diplomatic'));assert.equal(await choose('tone.serious').isDisabled(),true);
   await tap(page.locator('[data-remove-trait="pace.patient"]'));assert.equal(await choose('pace.impatient').isEnabled(),true);
   await tap(choose('tone.serious'));assert.equal(await choose('tone.playful').isDisabled(),true);
   assert.deepEqual(await page.locator('.trait-selected button').evaluateAll(nodes=>nodes.map(x=>x.dataset.removeTrait)),['communication.direct','communication.diplomatic','tone.serious']);
   assert.equal(await page.evaluate(()=>window.__writes),0);
   const layout=await page.evaluate(()=>{const l=document.querySelector('.trait-list'),f=document.querySelector('.trait-confirm').getBoundingClientRect();return {w:innerWidth,h:innerHeight,sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,scroll:l.scrollHeight>l.clientHeight,footer:f.bottom<=innerHeight+1};});
   assert.ok(layout.sw<=layout.w+1&&layout.sh<=layout.h+1&&layout.scroll&&layout.footer,JSON.stringify(layout));
   await page.screenshot({path:out+'/'+engine+'-'+width+'.png'});
   await tap(confirm);
   assert.deepEqual(await page.evaluate(()=>[window.__confirmed,window.__unchanged,window.__writes]),[true,true,1]);
   assert.ok(await page.evaluate(()=>window.__touches>=6));
   await page.reload({waitUntil:'domcontentloaded'});
   const persisted=await page.evaluate(async()=>{
    const {loadHousehold}=await import('/src/household.js');const {SAVE_KEY}=await import('/src/simulation.js');
    const root=loadHousehold(JSON.parse(localStorage.getItem(SAVE_KEY)));
    return root.population.residentsById.resident_3.actor.personality.traitIds;
   });
   assert.deepEqual(persisted,['communication.direct','communication.diplomatic','tone.serious']);
   // Combined baseline: same actual picker now creates a separate profile while
   // four existing residents remain active. No residence/admission UI is added.
   await page.setContent('<!doctype html><html lang="ru"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;font:16px system-ui}#host{height:100%;width:100%}</style></head><body><main id="host"></main></body></html>');
   await page.evaluate(async()=>{
    const {mountTraitPicker}=await import('/src/trait-picker.js');
    const {loadHousehold}=await import('/src/household.js');
    const {newGame,SAVE_KEY}=await import('/src/simulation.js');
    const {proposeCharacterCreation,commitCharacterCreation}=await import('/src/character-library.js');
    const {residentIdsForSimulation}=await import('/src/resident-activity-runtime.js');
    const {writeV1Save}=await import('/src/qsk-09-save-safety.js');
    const three=loadHousehold(JSON.parse(localStorage.getItem(SAVE_KEY))),pop=three.population;
    pop.residentsById.resident_4={id:'resident_4',identity:{firstName:'Тест',lastName:'',lifeStage:'adult'},actor:newGame()};
    pop.linksByResident.resident_4={familyId:'family_1',dwellingId:'dwelling_1'};pop.nextResidentSerial=5;
    const root=loadHousehold(three);window.__registryBase=JSON.stringify(root);
    window.__registryPopulation=JSON.stringify(root.population);
    window.__registryActive=residentIdsForSimulation(root);window.__registryWrites=0;
    localStorage.setItem(SAVE_KEY,window.__registryBase);
    mountTraitPicker(document.querySelector('#host'),{preferences:{likes:['books'],dislikes:['parties']},onConfirm:personality=>{
     const draft={identity:{firstName:'Новый',lastName:'',lifeStage:'adult'},personality,aspirationId:'career',appearance:{sex:'female',axes:[.13,-.7,.45],outfitId:'female_casualsuit02'}};
     const p=proposeCharacterCreation(root,draft,loadHousehold);
     const result=commitCharacterCreation(root,p,text=>{window.__registryWrites++;return writeV1Save(localStorage,SAVE_KEY,JSON.parse(text)).ok;});
     window.__registryResult={ok:result.ok,id:p.id,unchanged:JSON.stringify(root)===window.__registryBase,reason:result.reason};
    }});
   });
   assert.deepEqual(await page.evaluate(()=>window.__registryActive),['alex','mira','resident_3','resident_4']);
   await tap(choose('novelty.curious'));assert.equal(await choose('novelty.familiar').isDisabled(),true);
   await tap(choose('pace.patient'));assert.equal(await confirm.isEnabled(),true);
   assert.equal(await choose('pace.impatient').isDisabled(),true);
   assert.equal(await page.evaluate(()=>window.__registryWrites),0);
   await tap(confirm);
   const registry=await page.evaluate(()=>({result:window.__registryResult,writes:window.__registryWrites,population:window.__registryPopulation}));
   assert.equal(registry.result.ok,true,registry.result.reason);assert.equal(registry.result.id,'resident_5');assert.equal(registry.result.unchanged,true);assert.equal(registry.writes,1);
   await page.reload({waitUntil:'domcontentloaded'});
   const restored=await page.evaluate(async()=>{
    const {loadHousehold,getActor}=await import('/src/household.js');
    const {SAVE_KEY}=await import('/src/simulation.js');
    const {characterDirectory}=await import('/src/character-library.js');
    const {residentIdsForSimulation}=await import('/src/resident-activity-runtime.js');
    const root=loadHousehold(JSON.parse(localStorage.getItem(SAVE_KEY)));
    return {profile:characterDirectory(root).getUnassignedProfile('resident_5'),ids:characterDirectory(root).ids,active:residentIdsForSimulation(root),population:JSON.stringify(root.population),actor:getActor(root,'resident_5')};
   });
   assert.deepEqual(restored.profile.personality,{schema:1,traitIds:['novelty.curious','pace.patient'],preferences:{likes:['books'],dislikes:['parties']}});
   assert.deepEqual(restored.ids,['alex','mira','resident_3','resident_4','resident_5']);
   assert.deepEqual(restored.active,['alex','mira','resident_3','resident_4']);
   assert.equal(restored.population,registry.population);assert.equal(restored.actor,null);
   assert.deepEqual(row.errors,[]);row.status='PASS';row.layout=layout;row.persisted=persisted;row.registry=restored.profile.personality;
  }catch(e){row.status='FAIL';row.error=String(e.stack||e);throw e;}
  finally{writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser?.close();}
 }
}
console.log('LP-02C reusable CAS picker trusted touch and canonical v1 admission PASS',JSON.stringify(report));
