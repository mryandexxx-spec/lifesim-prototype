import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {purchasedSeatSurface,CAS_CHAIR_CONTACT_FORWARD} from '../src/seat-furniture.js';
import {seatGroundedAnkleTargets} from '../src/interaction-anchors.js';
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
  assert.match(household,/root\.world=\{furniture:migrateWindowMounts\(restoredConstruction,restoreFurnitureWorld\(raw\.world\?\.furniture,\{\s*ceilingY:BUILD_WALL_HEIGHTS\[restoredConstruction.wallHeightClass\|\|\x27normal\x27\]\.value\s*\}\)\)/);
  assert.match(household,/construction:restoredConstruction/);
  assert.ok(read('../src/toilet-interaction.js').includes('TOILET_LAYOUT'));
});

test('B1 chair CAS depth preserves edge, approach and legacy targets at every rotation',()=>{
  assert.equal(CAS_CHAIR_CONTACT_FORWARD,.28);
  for(const yaw of [0,90,180,270]){
    const item={instanceId:'shop-chair-test',itemDefinitionId:'chair.cross',prefabId:'chair',location:'home',x:8,z:2,yaw};
    const world={instances:[item]},before=JSON.stringify(world);
    const legacy=purchasedSeatSurface(world,item.instanceId),cas=purchasedSeatSurface(world,item.instanceId,{casContact:true});
    assert.ok(legacy&&cas);assert.equal(cas.contact.y,legacy.contact.y);
    assert.deepEqual(cas.front,legacy.front);assert.deepEqual(cas.approach,legacy.approach);
    assert.equal(cas.yaw,legacy.yaw);assert.equal(cas.floorY,legacy.floorY);
    const a=legacy.yaw*Math.PI/180,dx=cas.contact.x-legacy.contact.x,dz=cas.contact.z-legacy.contact.z;
    assert.ok(Math.abs(dx-Math.sin(a)*.28)<1e-9);assert.ok(Math.abs(dz-Math.cos(a)*.28)<1e-9);
    assert.ok(Math.abs((cas.front.x-cas.contact.x)*Math.sin(a)+(cas.front.z-cas.contact.z)*Math.cos(a)-.205)<1e-9);
    assert.deepEqual(seatGroundedAnkleTargets({seat:cas,scale:1}),seatGroundedAnkleTargets({seat:legacy,scale:1}));
    assert.equal(JSON.stringify(world),before);
    const other={instances:[{...item,itemDefinitionId:'other-chair'}]};assert.deepEqual(purchasedSeatSurface(other,item.instanceId,{casContact:true}),purchasedSeatSurface(other,item.instanceId));
    const arm={instances:[{...item,itemDefinitionId:'armchair',prefabId:'armchair'}]};assert.deepEqual(purchasedSeatSurface(arm,item.instanceId,{casContact:true}),purchasedSeatSurface(arm,item.instanceId));
    assert.ok(Object.isFrozen(cas)&&Object.isFrozen(cas.contact));
  }
  assert.match(game,/makeSofaSeat\(target,null,\{casContact:true\}\)/);
});
