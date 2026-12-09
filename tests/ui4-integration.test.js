import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const html=read('../index.html'),css=read('../styles.css'),src=read('../src/game.js');
const viewPopover=read('../src/qsk-11-view-popover.js');
const pages=read('../.github/workflows/pages.yml');
test('UI4: View exposes old controls in a single optional popover, not permanently on the tray',()=>{
 const nav=html.slice(html.indexOf('<nav class="life-nav"'),html.indexOf('</nav>')+6);
 assert.match(nav,/id="view-toggle"[^>]*aria-controls="view-panel"[^>]*aria-expanded="false"/);
 assert.doesNotMatch(nav,/id="item-labels-btn"/);
 assert.doesNotMatch(nav,/id="mesh-model-btn"/);
 assert.match(css,/\.app-shell:not\(\[data-build-mode="true"\]\):not\(\[data-furnish-mode="true"\]\) \.control-tray\{display:none!important\}/);
 assert.match(html,/<section id="view-panel" class="view-panel" hidden /);
 assert.match(html,/id="item-labels-btn"[^>]*aria-pressed="false"/);
 assert.match(html,/id="mesh-model-btn"[^>]*aria-pressed="true"/);
 assert.match(src,/const viewPopover=createViewPopover\(\{/);
 assert.match(src,/const setViewOpen=viewPopover\.setOpen/);
 assert.match(viewPopover,/toggle\.addEventListener\('click',\(\)=>setOpen\(!open\)\)/);
 assert.match(viewPopover,/close\.addEventListener\('click',\(\)=>setOpen\(false,\{restoreFocus:true\}\)\)/);
 assert.match(src,/canOpen:\(\)=>!\(dialogueNeedsDecision\(game\)\|\|furnishMode\|\|buildMode\|\|outdoorMode\)/);
 assert.match(src,/setViewOpen\(false,\{restoreFocus:true\}\)/);
});
test('UI4: social categories anchor to clicked world resident and reuse placement for submenu',()=>{
 assert.match(src,/function openSocialContext\(pos\)/);
 assert.match(src,/if\(target\?\.kind==='resident'\)\{\s*if\(!independentRuntime\(\)&&HOUSEHOLD_IDS.includes\(activeHudResident\(\)\)&&HOUSEHOLD_IDS.includes\(target.id\)\)openSocialContext\(pos\);\s*else openRelationshipCard\(target.id\);/);
 assert.match(src,/socialAnchor=pos\?\{x:pos.x-rect.left,y:pos.y-rect.top\}:null/);
 assert.match(src,/function placeSocialPopover\(panel\)/);
 assert.match(src,/const pos=contextualPlacement\(/);
 assert.match(src,/scheduleSocialPosition\(\);/);
 assert.match(css,/#social-context\.context-popover,/);
 assert.match(css,/right:auto!important;bottom:auto!important/);
 assert.match(css,/max-height:var\(--context-max-height,50dvh\)/);
});
test('UI4: no silent switch of selected sim when a social category is tapped',()=>{
 assert.ok(!src.includes("game.selectedSim='alex'?'mira':'alex'"));
 assert.match(src,/const peer=game.selectedSim==='alex'\?'mira':'alex';/);
 const start=src.indexOf('function showSocialCategory(category){');
 const end=src.indexOf('for(const [id,category] of [',start);
 assert.ok(start>=0&&end>start);
 for(const actorId of ['alex','mira']){
   const game={selectedSim:actorId};
   const seen=[];
   const scope={game,relationSummary:(graph,actor,peer)=>{
     seen.push([actor,peer]);return {friendship:'none'};
   },toast:()=>{},};
   runInNewContext(src.slice(start,end),scope);
   scope.showSocialCategory('friendship');
   assert.equal(game.selectedSim,actorId);
   assert.equal(seen[0][0],actorId);
   assert.equal(seen[0][1],actorId==='alex'?'mira':'alex');
 }
});
test('UI4: a mandatory dialogue is a genuine modal with no keyboard/scene bypass',()=>{
 assert.match(src,/const requiredChoiceFocus=createRequiredChoiceFocus\(/);
 assert.match(src,/requiredChoiceFocus.activate\(required\)/);
 assert.match(src,/requiredChoiceFocus.focusChoice\(enteringRequired\?0:formerFocusIndex\)/);
 assert.match(src,/panel.setAttribute\('aria-describedby','conversation-subtitle'\)/);
 assert.match(src,/if\(dialogueNeedsDecision\(game\)\)return; \/\/ Mandatory decisions have no close path/);
 assert.match(css,/#conversation-panel\.dialogue-required\{/);
 assert.match(css,/#conversation-panel\.dialogue-required #conversation-close\{display:none!important;\}/);
});
test('UI4: visible touch controls have accessible minimum hit areas',()=>{
 assert.match(css,/\.view-panel-head button\{width:44px;height:44px;min-width:44px/);
 assert.match(css,/#social-context \.social-dismiss,[\s\S]*min-width:44px;min-height:44px/);
 assert.match(css,/#social-context \.social-controls button\{min-height:46px/);
});
test('UI4: authoritative save reads preserve legacy bytes and Pages packages required modules',()=>{
 assert.match(pages,/node --check src\/ui-layout\.js/);
 assert.match(pages,/node --check src\/required-choice-focus\.js/);
 const packaged=pages.split('\n').filter(line=>line.trim().startsWith('cp ')&&line.trim().endsWith(' site/src/')).flatMap(line=>line.trim().split(/\s+/).slice(1,-1));
 for(const file of ['plan-preview','ui-layout','required-choice-focus'])assert.ok(packaged.includes('src/'+file+'.js'),file);
  const section=(begin,end)=>{
    const start=src.indexOf(begin),finish=src.indexOf(end,start+begin.length);
    assert.ok(start>=0&&finish>start,'missing authoritative read boundary: '+begin);
    return src.slice(start,finish);
  };
  const handle=section('const saveStorage=','\nlet game;');
  assert.match(handle,/try\{return localStorage;\}catch\{return Object.freeze\(\{getItem\(\)\{throw new Error\('storage-unavailable'\);\},setItem\(\)\{throw new Error\('storage-unavailable'\);\}\}\);\}/,
    'an inaccessible storage handle throws instead of pretending that the profile is empty');
  const authority=section('let mobR4QA=mobDiagnostic;','\n} catch (error) {');
  assert.match(authority,/if\(saveWriteLease&&!mobDiagnostic\)\{try\{mobR4QA=saveStorage.getItem\(registryReleaseKey\)!==null;\}catch\{saveStorageLocked=true;\}\}/,
    'any present production bound value selects the strict bound reader before V1');
  assert.match(authority,/if\(!saveWriteLease\)throw new Error\('save-lease-'\+saveLeaseAdmission\);\s*if\(saveStorageLocked\)throw new Error\('storage-unreadable'\);/);
  const boundStart=authority.indexOf('  if(mobR4QA){'),v1Start=authority.indexOf('  }else{',boundStart);
  const prepareStart=authority.indexOf('  if(!mobDiagnostic&&independentStorageSession');
  assert.ok(boundStart>=0&&v1Start>boundStart&&prepareStart>v1Start);
  const boundRead=authority.slice(boundStart,v1Start),v1Read=authority.slice(v1Start,prepareStart);
  const selection=authority.slice(0,boundStart);
  assert.match(selection,/if\(saveWriteLease&&mobR4QA&&!mobDiagnostic\)\{\s*try\{\s*const header=JSON\.parse\(saveStorage\.getItem\(mobR4Key\)\);\s*if\(header\?\.kind==='lifesim-city-save'&&header\.schema===2\)\{\s*if\(!neighborhoodTopology\.ok\)saveStorageLocked=true;\s*else legacyOwnerTopology=neighborhoodTopology;/,
    'selected city2 must bind its exact topology before the strict reader; invalid geometry locks instead of using the old catalog');
  assert.match(boundRead,/const opened=openIndependentStorageSession\(saveStorage,SAVE_KEY,mobR4Key,\{allowPortableBackup:!mobDiagnostic,\.\.\.\(!mobDiagnostic\?\{lease:citySaveLease,catalog:legacyOwnerTopology.catalog,mapping:legacyOwnerTopology.mapping,spatial:legacyOwnerTopology.spatial,legacyCatalog:legacyOwnerTopology.legacyCatalog\}:\{\}\)\}\);/);
  assert.match(boundRead,/if\(opened.status!=='ready'\)\{mobStartupError=opened.reason;throw new Error\(opened.reason\);\}\s*independentStorageSession=opened;game=opened.root;/,
    'invalid/future/conflicting bound data stops boot instead of falling back to retained V1');
  assert.doesNotMatch(boundRead,/\b(?:readV1Save|loadHousehold|newHousehold|createCityNewGameSeed)\s*\(/);
  assert.match(v1Read,/const storedSnapshot=readV1Save\(saveStorage,SAVE_KEY\);\s*if\(storedSnapshot.status==='locked'\)\s*throw new Error\('Unsupported or damaged saved game'\);\s*const stored=storedSnapshot.value;/,
    'V1 still uses the protected reader before its value enters the native loader');
  assert.match(v1Read,/if\(storedSnapshot.status==='missing'&&!mobDiagnostic\)\{\s*const fresh=createCityNewGameSeed\(calendarSuggestion\);game=fresh.root;cityNewGameSeed=fresh.seed;\s*\}else game=loadHousehold\(stored,calendarSuggestion\);/,
    'only a genuinely missing profile may create a trusted new-city seed');
  assert.match(authority,/sourceKey:SAVE_KEY,key:registryReleaseKey,lease:citySaveLease,\s*catalog:legacyOwnerTopology.catalog,mapping:legacyOwnerTopology.mapping,\s*expectedRuntimeRoot:game,newGameSeed:cityNewGameSeed/);
  assert.match(authority,/const prepared=prepareCityMigration\(captured.capture\);\s*if\(prepared.ok\)pendingCityMigration=prepared.proposal;/);
  assert.doesNotMatch(authority,/\.(?:setItem|removeItem|clear)\s*\(|\b(?:writeV1Save|commitCityMigration)\s*\(/,
    'authority selection and pure migration preparation preserve both raw storage branches');
  assert.ok(packaged.includes('src/qsk-09-save-safety.js'),
    'QSK-09 protected storage boundary must ship with game ESM');
  const cityPackaged=pages.split('\n').filter(line=>line.trim().startsWith('cp ')&&line.trim().endsWith(' site/src/city/')).flatMap(line=>line.trim().split(/\s+/).slice(1,-1));
  for(const file of ['persisted-state','persistence-session','recovery-ui']){
    assert.ok(cityPackaged.includes('src/city/'+file+'.js'),file+' must ship at its real relative import path');
    assert.ok(pages.includes('node --check src/city/'+file+'.js'),file+' must be syntax checked');
  }
 assert.match(html,/сборка \/ 1\.2u/);
 assert.match(html,/styles\.css\?v=1\.2u/);
 assert.match(html,/src\/game\.js\?v=1\.2u/);
});
