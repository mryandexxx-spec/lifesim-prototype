import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const game=read('../src/game.js');
const homeMenu=read('../src/qsk-11-home-menu.js');
const html=read('../index.html');
const css=read('../styles.css');
const workflow=read('../.github/workflows/pages.yml');
test('F1/F2 mobile UI has real mode enter/exit, 3D picking and accessible shop controls',()=>{
  for(const id of ['furnish-toggle','furnish-exit','furniture-editor','furnish-edit-toggle',
    'furnish-shop-toggle','furnish-warehouse-toggle','furnish-stock','furnish-rotate',
    'furnish-undo','furnish-redo','furnish-feedback'])
    assert.ok(html.includes('id="'+id+'"'),id);
  assert.match(html,/id="furnish-toggle"[^>]+aria-pressed="false"/);
  assert.match(html,/id="home-open"[^>]*aria-controls="home-panel"/);
  assert.match(html,/id="home-furnish"[^>]*aria-controls="furniture-editor"/);
  assert.match(game,/const homeMenu=createHomeMenu\(\{/);
  assert.match(homeMenu,/\$\('home-furnish'\)\.addEventListener\('click',\(\)=>\{setOpen\(false\);\$\('furnish-toggle'\)\.click\(\);\}\)/);
  assert.match(css,/\.life-nav button\{min-height:50px;/);
  assert.match(html,/id="furniture-editor"[^>]+hidden/);
  assert.match(css,/\.furniture-editor\[hidden\]\{display:none!important;/);
  assert.match(css,/\.app-shell\[data-furnish-mode="true"\] #dashboard/);
  assert.match(css,/\.furnish-commands button\{min-width:44px;min-height:44px/);
  assert.match(game,/const editorFurnitureAt=pos=>/);
  assert.doesNotMatch(html,/id="furnish-items"/);
});
test('F1 edit mode freezes sim without overwriting persisted manual pause or queuing actions',()=>{
  assert.match(game,/let furnishMode=false/);
  assert.match(game,/const active=saveWriteLease&&bootReadyToSave&&!restoreReloadPending&&!v1WriteUncertain&&\(!mobR4QA\|\|!saveStorageLocked\)&&!game\.paused&&!casCreation\?\.isOpen\(\)&&!casStartupPending&&!furnishMode&&!dialogueNeedsDecision\(game\)/);
  assert.match(game,/if\(dialogueNeedsDecision\(game\)\)\{\s*toast\('Сначала выбери ответ/);
  assert.match(game,/editSession=createFurnitureEditor\(game\.world\.furniture,game\.shop\)/);
  assert.match(game,/game.world.furniture=result.world/);
  assert.match(game,/editorContext\(\)/);
  assert.match(game,/paths\[id\]=\{points:null,index:0,id:null\}/);
  assert.doesNotMatch(game,/furnishMode=true;\s*game\.paused=true/);
  assert.match(game,/if\(dialogueNeedsDecision\(game\)\|\|careerPhone\.interviewNeedsDecision\(\)\|\|furnishMode\)return/);
});
test('F1 groups real multi-part primitives under saved instance nodes and rewires table occlusion',()=>{
  for(const type of ['nightstand','table','tv','plant','bed','sofa','fridge','shower','toilet']){
    assert.ok(game.includes("withDecor('"+type+"'"),type);
  }
  assert.match(game,/entity\.setLocalPosition\(grouped\?x-decorDrawing\.origin\.x:x,y,/);
  assert.match(game,/node\.setEulerAngles\(0,-\(mounted\?\.yaw\?\?pose\.yaw\),0\)/);
  assert.match(game,/\.filter\(i=>i\.prefabId==='table'&&i\.location==='home'\)/);
  assert.match(game,/kind:'blocker',id:'coffee-table'/);
  assert.match(game,/furnitureFloorPoint\(near,far\)/);
  assert.match(game,/editDrag=\{pointerId:event\.pointerId,instanceId:id/);
  assert.match(game,/if\(furnishMode&&endEditorDrag\(event\)\)return/);
});
test('F1 static deploy includes module and retains critical needs/assets',()=>{
  assert.match(workflow,/node --check src\/furniture-editor\.js/);
  assert.match(workflow,/cp src\/furniture-catalog\.js src\/furniture-layout\.js src\/furniture-editor\.js src\/furniture-transform\.js src\/furniture-hold\.js site\/src\//);
  assert.match(workflow,/cp src\/need-balance\.js site\/src\//);
  const household=read('../src/household.js');
  assert.match(household,/const restoredConstruction=restoreConstructionWorld\(raw\.world\?\.construction\)/);
  assert.match(household,/root\.world=\{furniture:migrateWindowMounts\(restoredConstruction,restoreFurnitureWorld\(raw\.world\?\.furniture\)\)/);
  assert.match(household,/construction:restoredConstruction/);
  assert.ok(read('../src/toilet-interaction.js').includes('TOILET_LAYOUT'));
});
