import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHudPanel,HUD_COMPACT_KEY} from '../src/hud-panel.js';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const html=read('../index.html'),css=read('../styles.css'),game=read('../src/game.js');
const homeMenu=read('../src/qsk-11-home-menu.js');
test('C2 keeps one real handler per major action and six authentic needs',()=>{
 for(const id of ['pause-btn','speed-btn','career-phone-toggle','view-toggle',
  'home-open','home-furnish','home-build','furnish-toggle','build-toggle',
  'auto-btn','rotate-camera-btn','reset-camera-btn','save-btn','reset-btn',
  'hud-toggle','pick-alex','pick-mira','plan-peek','queue-panel',
  'home-panel','view-panel','urgent-needs','mind-toggle','insight-toggle',
  'music-audio-toggle','tour-replay','item-labels-btn','mesh-model-btn']){
   assert.equal(html.split('id="'+id+'"').length-1,1,id+' must be unique');
 }
 for(const name of ['hunger','energy','hygiene','fun','social','bladder'])
   assert.equal(html.split('id="bar-'+name+'"').length-1,1,name);
 assert.match(html,/id="dashboard" class="dashboard" data-collapsed="true"/);
 assert.match(html,/id="hud-toggle"[^>]*aria-expanded="false"/);
 assert.match(game,/for\(const need of NEEDS\)/);
 assert.match(game,/\$\('urgent-needs'\)\.textContent/);
 assert.match(css,/\.life-clock-controls button\{min-width:44px;min-height:44px/);
 assert.match(css,/\.life-nav button\{min-height:50px/);
 assert.match(css,/#dashboard \.resident-switch button\{min-height:44px/);
 assert.match(css,/\.home-panel\[hidden\]\{display:none!important\}/);
});
test('C2 defers secondary navigation and retains protected gameplay/save flow',()=>{
 assert.match(game,/const homeMenu=createHomeMenu\(\{/);
 assert.match(game,/const setHomeOpen=homeMenu\.setOpen/);
 assert.match(homeMenu,/function setOpen\(/);
 assert.match(homeMenu,/setOpen\(false\);\$\('furnish-toggle'\)\.click\(\)/);
 assert.match(homeMenu,/setOpen\(false\);\$\('build-toggle'\)\.click\(\)/);
 assert.match(game,/dialogueNeedsDecision\(game\)/);
 assert.match(game,/if \(!window\.confirm\('Начать новую жизнь\?/);
 // MOB-03 moved all writes to the guarded shared transaction boundary.
 // Assert the entire call chain rather than the obsolete direct v1 call.
 const save=game.slice(game.indexOf('function save(silent = false)'),game.indexOf("$('save-btn').addEventListener"));
 const boundary=game.slice(game.indexOf('function writeGameCandidate('),game.indexOf('function verifyIndependentStorage('));
 assert.match(game,/\$\('save-btn'\)\.addEventListener\('click', \(\) => \{\s*if\(save\(\)\)/);
 assert.match(save,/if\(!canWriteGameSave\(\)\)/);
 assert.match(save,/result=writeGameCandidate\(game\)/);
 assert.match(boundary,/if\(!canWriteGameSave\(\)\)return \{ok:false,reason:'storage-locked'\}/);
 assert.match(boundary,/localStorage\.getItem\(registryReleaseKey\)!==null/);
 assert.match(boundary,/const result=writeV1Save\(localStorage,SAVE_KEY,next\);\s*if\(result.reason==='uncertain-write'\)fenceUncertainV1Write\(\);\s*return result;/);
 assert.match(boundary,/independentStorageSession\.write\(game\)/);
 assert.match(boundary,/independentStorageSession\.writeSharedEdit\(game,next\)/);
 assert.match(game,/readPreference:\(\)=>localStorage\.getItem\(HUD_COMPACT_KEY\)/);
 assert.match(game,/from '\.\/camera-gestures\.js'/);
 assert.match(game,/from '\.\/hud-panel\.js\?v=ux3-r92-portrait1'/);
 assert.match(html,/id="view-panel"[^>]*hidden/);
 assert.match(html,/id="home-panel"[^>]*hidden/);
 assert.equal(HUD_COMPACT_KEY,'blins.ui.hud.compact.v1');
});
test('C2 legacy HUD preference full/compact, new first visit and storage denial',()=>{
 for(const [pref,expected] of [[null,true],['compact',true],['full',false]]){
  const attrs={},listeners={};
  const panel={dataset:{}};
  const toggle={setAttribute:(key,value)=>{attrs[key]=value;},addEventListener:(key,fn)=>{listeners[key]=fn;},textContent:''};
  createHudPanel({panel,toggle,readPreference:()=>pref});
  assert.equal(panel.dataset.collapsed,String(expected));
  assert.equal(attrs['aria-expanded'],String(!expected));
  listeners.click();
  assert.equal(panel.dataset.collapsed,String(!expected));
 }
 const panel={dataset:{}};
 createHudPanel({panel,toggle:{setAttribute(){},addEventListener(){},textContent:''},
  readPreference:()=>{throw Error('Safari private mode');}});
 assert.equal(panel.dataset.collapsed,'true');
});
