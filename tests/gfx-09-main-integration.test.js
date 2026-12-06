import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Literal shared-hub ownership is intentional: R4 routes this feature suite,
// rather than every historical consumer of src/game.js.
const game=readFileSync('src/game.js','utf8');
const html=readFileSync('index.html','utf8');
const read=path=>readFileSync(path,'utf8');
function region(source,start,end){
 const at=source.indexOf(start);assert.ok(at>=0,start);
 const stop=source.indexOf(end,at+start.length);assert.ok(stop>at,end);
 return source.slice(at+start.length,stop);
}
test('renderer choice is a settings-only control with explicit fallback and touch surfaces',()=>{
 const settings=region(html,'<dialog id="graphics-settings"','</dialog>');
 assert.match(settings,/id="graphics-renderer"/);
 assert.match(settings,/<option value="webgl2"/);assert.match(settings,/<option value="webgpu"/);
 assert.match(settings,/id="graphics-current"[^>]*role="status"/);
 assert.match(settings,/id="graphics-settings-message"[^>]*aria-live="polite"/);
 assert.equal((html.match(/id="graphics-renderer"/g)||[]).length,1);
 assert.match(html,/id="menu-settings-btn"[^>]*aria-controls="graphics-settings"/);
 const recovery=region(html,'<dialog id="graphics-recovery"','</dialog>');
 assert.match(recovery,/id="graphics-recovery-restart"/);
 assert.match(recovery,/Новая запись прогресса не выполняется/);
 const css=read('src/graphics-settings.css');
 assert.match(css,/#menu-settings-btn\[hidden\]\{display:none!important;\}/,'scoped lab hidden control cannot be revived by ordinary menu display rules');
 assert.match(css,/min-height:44px/);assert.match(css,/safe-area-inset-top/);assert.match(css,/max-width:350px/);
});
test('all main GPU consumers share the same importmap identity and compatible engine',()=>{
 const match=html.match(/<script type="importmap">\s*([\s\S]*?)<\/script>/);assert.ok(match);
 const imports=JSON.parse(match[1]).imports;
 assert.match(imports.playcanvas,/playcanvas\.mjs\?v=2\.24\.1-/);
 for(const name of ['graphics-runtime.mjs','graphics-settings.mjs','cas-portrait-capture.mjs','cas-studio-host.mjs','cas-studio-preview.mjs']){
  const path='./src/'+name;
  assert.ok(imports[path]?.startsWith(path+'?v='),'versioned '+path);
 }
 assert.equal(imports['./src/cas-portrait-capture.mjs?v=portrait3'],imports['./src/cas-portrait-capture.mjs']);
 for(const path of ['src/game.js','src/cas-portrait-capture.mjs','src/cas-studio-host.mjs','src/cas-studio-preview.mjs'])
  assert.match(read(path),/from '\.\/graphics-runtime\.mjs'/,'same runtime owner '+path);
 assert.doesNotMatch(game,/from ['"][^'"]*(?:experiments\/gfx-09|\/gfx09\/)/);
 assert.match(game,/new graphicsBinding\.Application\(canvas/);
 assert.doesNotMatch(game,/new pc\.Application\(canvas/);
 assert.doesNotMatch(game,/window\.__gfxMain|window\.__GFX09/,'browser inspector is not shipped to players');
 assert.match(html,/src\/graphics-settings\.css\?v=/);
});
test('actual canonical writer gate closes immediately on graphics loss and every existing authority fence',()=>{
 const expression=game.match(/const canWriteGameSave=\(\)=>([^;]+);/)?.[1];assert.ok(expression);
 const names=['bootReadyToSave','graphicsRestartRequired','saveStorageLocked','restoreReloadPending','saveWriteLease','portablePreviewPaused'];
 const evaluate=new Function(...names,'return ('+expression+');');
 const ready=[true,false,false,false,true,false];assert.equal(evaluate(...ready),true);
 for(let i=0;i<ready.length;i++){const blocked=[...ready];blocked[i]=!blocked[i];assert.equal(evaluate(...blocked),false,names[i]);}
});
test('real loss callback retires readiness before its recovery UI and has no household write or premature lease release',()=>{
 const body=region(game,'  const fenceGraphicsLoss=()=>{','\n  };');
 const run=new Function('already',[
  'let graphicsRestartRequired=already,loadingAborted=false,bootReadyToSave=true,pendingCityMigration={};',
  'let restoreReloadPending=false,retired=0,saves=0,released=0,shown=0;',
  'let sleepPerfFrame={};const app={autoRender:true,renderNextFrame:true},viewportPanel={hidden:false};',
  'const sleepPerf={discontinuity(){}};',
  'function retireOwnerReadForReload(){restoreReloadPending=true;}',
  'function retireSaveLease(){released++;}function save(){saves++;}',
  'const independentStorageSession={retire(){retired++;}};',
  'const graphicsSettings={showRecovery(){',
  ' if(!graphicsRestartRequired||!loadingAborted||bootReadyToSave||pendingCityMigration!==null||!restoreReloadPending)throw Error("recovery preceded fence");shown++;}};',
  'function fence(){'+body+'}',
  'fence();fence();return {graphicsRestartRequired,loadingAborted,bootReadyToSave,pendingCityMigration,restoreReloadPending,retired,saves,released,shown,app,hidden:viewportPanel.hidden};'
 ].join('\n'));
 const r=run(false);
 assert.equal(r.graphicsRestartRequired,true);assert.equal(r.loadingAborted,true);assert.equal(r.bootReadyToSave,false);
 assert.equal(r.pendingCityMigration,null);assert.equal(r.restoreReloadPending,true);
 assert.equal(r.retired,1);assert.equal(r.shown,1);assert.equal(r.saves,0);assert.equal(r.released,0);
 assert.deepEqual(r.app,{autoRender:false,renderNextFrame:false});assert.equal(r.hidden,true);
 const again=run(true);assert.equal(again.retired,0);assert.equal(again.shown,0);
 assert.match(game,/onLost:[\s\S]*?if\(app\.graphicsDevice\.isWebGPU\)fenceGraphicsLoss\(\)/);
 assert.match(game,/app\.on\('framerender',\(\)=>\{\s*if\(graphicsRestartRequired\)\{app\.autoRender=false;app\.renderNextFrame=false;\}/);
 assert.match(game,/window\.addEventListener\('resize', \(\) => \{if\(!graphicsRestartRequired\)app\.resizeCanvas\(\);\}\)/);
});
test('pending device allocation has a no-write escape and late completion cannot construct a retired world',()=>{
 const boot=region(game,'async function boot() {','  app.graphicsDevice.maxPixelRatio');
 const escape=boot.indexOf("graphicsStartupEscape.id='graphics-startup-webgl2'");
 const allocation=boot.indexOf('await prepareGraphicsApplication(');
 const disposal=boot.indexOf('graphicsBinding.disposeUnclaimed();return;');
 const construction=boot.indexOf('new graphicsBinding.Application(');
 assert.ok(escape>=0&&allocation>escape&&disposal>allocation&&construction>disposal);
 const early=boot.slice(escape,allocation);
 assert.match(early,/recoverGraphicsMode/);assert.match(early,/retireSaveLease\(\)/);
 assert.match(early,/loadingAborted=true;pendingCityMigration=null/);
 assert.doesNotMatch(early,/\bsave\(/);
 assert.match(early,/restartGraphicsPage\(location,href\)/);
 assert.match(boot,/if\(!saveWriteLease\|\|loadingAborted\|\|restoreReloadPending\)/);
 const completion=region(game,'  void loadingProgress.wait().then(async()=>{','    casStartupPending=false;');
 assert.match(completion,/await awaitCasStartup\(\);[\s\S]*?if\(graphicsRestartRequired\|\|restoreReloadPending\|\|loadingAborted\|\|!saveWriteLease\)return;/);
 assert.match(completion,/activePortraits\.pump\(casStartupIds\)[\s\S]*?if\(graphicsRestartRequired\|\|restoreReloadPending\|\|loadingAborted\|\|!saveWriteLease\)return;/);
});
test('ordinary original-resident WebGPU portraits use native offscreen capture and recheck authority after await',()=>{
 const capture=region(game,'      captureActivePortrait:mobR4QA?async id=>{','      onResidence:');
 assert.match(capture,/if\(studioSuspended\|\|graphicsRestartRequired\)return null/);
 assert.match(capture,/if\(app\.graphicsDevice\.isWebGPU\)\{\s*const portrait=await captureCasPortraitCanvas/);
 assert.match(capture,/await captureCasPortraitCanvas[\s\S]*?if\(graphicsRestartRequired\|\|!canWriteGameSave\(\)\)return null;\s*return captureRegistryCanvas\(document,portrait\)/);
});

