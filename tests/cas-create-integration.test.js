import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {newHousehold,loadHousehold} from '../src/household.js';
import {characterDirectory,proposeCharacterCreation,commitCharacterCreation,proposeCharacterDeletion} from '../src/character-library.js';
import {createProfile} from '../src/trait-catalog.js';
import {writeV1Save} from '../src/qsk-09-save-safety.js';
import {casCreationEnabled} from '../src/cas-release.mjs';
import {registryPortraitKey} from '../src/cas-create-ui.js';
import {SAVE_KEY} from '../src/simulation.js';
// Execute the actual live integration block, not a separately recreated adapter.
const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
const start=source.indexOf("  if(casCreationEnabled(location.search)){");
const end=source.indexOf("  $('menu-find-resident-btn').addEventListener",start);
assert.ok(start>=0&&end>start,'live CAS integration block');
const block=source.slice(start,end);
const active=source.match(/const active=(saveWriteLease&&bootReadyToSave&&!restoreReloadPending&&!v1WriteUncertain&&\(!mobR4QA\|\|!saveStorageLocked\)&&!game\.paused&&!casCreation\?\.isOpen\(\)[\s\S]*?&&!document\.hidden);/)?.[1];
assert.ok(active,'live simulation gate');
const draft=()=>({identity:{firstName:'Вера',lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}});
function harness(search='?cas=preview'){
 const game=newHousehold('2026-11-21');
 const flags={write:true,dialogue:false,interview:false,shift:false,parcel:false,fail:false,open:false};
 let options,trigger,stored=JSON.stringify(game),writes=0,closedMenu=0,release=null;
 let revoked=0,adopted=0;const warning={hidden:true},ownerEvents=[],authorityEvents=[];
 const ctx={game,careerApplicationWriting:false,queueEditWriting:false,careerApplicationWriteToken:Object.freeze({}),queueEditWriteToken:Object.freeze({}),queueGate:{clear(){authorityEvents.push('queue-clear');}},queueStopGate:{clear(){authorityEvents.push('queue-stop-clear');}},profileStopGate:{clear(){authorityEvents.push('profile-stop-clear');}},ownerReader:{revoke(){revoked++;ownerEvents.push('revoke');authorityEvents.push('revoke');},adopt(){adopted++;ownerEvents.push('adopt');authorityEvents.push('adopt');return true;}},toast(){},r91Candidate:new URLSearchParams(search).get('ux3')!=='legacy',mobR4QA:false,mobDiagnostic:false,legacyDiagnostic:true,registryReleaseKey:SAVE_KEY+'.population-v1',bootReadyToSave:true,saveWriteLease:true,saveStorageLocked:false,v1WriteUncertain:false,boundWriteUncertain:false,restoreReloadPending:false,URLSearchParams,casCreationEnabled,location:{search},casCreation:null,studioHost:null,studioQA:false,studioSuspended:false,casStartupPending:false,buildMode:false,furnishMode:false,outdoorMode:false,cameraFocus:{},SAVE_KEY,
  document:{hidden:false,createElement:()=>({addEventListener(){}}),querySelector:()=>({dataset:flags.parcel?{parcel:'home'}:{}})},
  $:id=>id==='menu-find-resident-btn'?{after:e=>{trigger=e}}:id==='save-uncertainty'?warning:{},
  canWriteGameSave:()=>flags.write&&ctx.saveWriteLease&&!ctx.saveStorageLocked&&!ctx.restoreReloadPending,dialogueNeedsDecision:()=>flags.dialogue,
  careerPhone:{interviewNeedsDecision:()=>flags.interview},shiftSummary:{isOpen:()=>flags.shift},
  setViewOpen:v=>{assert.equal(v,false);closedMenu++},residentDoubleTap:{clear(){}},
  mountCharacterCreation:o=>{options=o;return {isOpen:()=>flags.open}},
  characterDirectory,proposeCharacterCreation,commitCharacterCreation,proposeCharacterDeletion,loadHousehold,writeV1Save,
  localStorage:{getItem:k=>{if(k===SAVE_KEY+'.population-v1')return release;assert.equal(k,SAVE_KEY);return stored},setItem:(k,v)=>{assert.equal(k,SAVE_KEY);if(flags.fail)throw new Error('quota');writes++;stored=v;if(flags.afterWrite)throw Error('post-write wrapper');}}
 };
 const writerStart=source.indexOf('function writeGameCandidate('),writerEnd=source.indexOf('function verifyIndependentStorage(',writerStart);
 assert.ok(writerStart>=0&&writerEnd>writerStart);
 const helpersStart=source.indexOf('function retireOwnerReadForReload()'),helpersEnd=source.indexOf('if(ownerReadQA)window.__LifeSimWorldReadQA=',helpersStart);
 assert.ok(helpersStart>=0&&helpersEnd>helpersStart);
 const stopClear=source.match(/function clearStopGates\(\)\{[^}]+\}/)?.[0];assert.ok(stopClear,'live stop token retirement helper');
 runInNewContext(stopClear,ctx);
 runInNewContext(source.slice(helpersStart,helpersEnd),ctx);
 runInNewContext(source.slice(writerStart,writerEnd),ctx);
 runInNewContext(block,ctx);
 return {ctx,game,flags,options,trigger,warning,ownerEvents,authorityEvents,revoked:()=>revoked,adopted:()=>adopted,setRelease:v=>{release=v},stored:()=>stored,writes:()=>writes,closedMenu:()=>closedMenu,active:()=>runInNewContext(active,ctx)};
}
test('real game entry is gated, modal open respects existing editor and save blockers',()=>{
 const normal=harness('');assert.equal(normal.trigger.id,'menu-cas-create-btn');assert.equal(normal.options.onStudioPreview,null);assert.equal(normal.options.onStudioCreate,null); // VM fixture deliberately has no graphics host; actual normal entry is browser-qualified.
 const off=harness('?cas=off');assert.equal(off.trigger,undefined);assert.equal(off.ctx.casCreation,null);assert.equal(off.game.characterLibrary,undefined);
 const h=harness();assert.equal(h.trigger.id,'menu-cas-create-btn');assert.ok(h.options.mayOpen());
 for(const key of ['dialogue','interview','shift','parcel']){h.flags[key]=true;assert.equal(h.options.mayOpen(),false,key);h.flags[key]=false}
 for(const key of ['buildMode','furnishMode','outdoorMode']){h.ctx[key]=true;assert.equal(h.options.mayOpen(),false,key);h.ctx[key]=false}
 h.flags.write=false;assert.equal(h.options.mayOpen(),false);h.flags.write=true;
 h.options.beforeOpen();assert.equal(h.closedMenu(),1);assert.equal(h.ctx.cameraFocus,null);
});
test('real onCreate writes once then updates only live library, preserves household and dormant status',()=>{
 const h=harness();const before=JSON.stringify(h.game);const expected=JSON.parse(before);
 const result=h.options.onCreate(draft());assert.equal(result.ok,true,result.reason);assert.equal(result.id,'resident_3');assert.equal(h.writes(),1);
 assert.equal(h.ctx.game,h.game);const {characterLibrary,...rest}=h.game;assert.equal(JSON.stringify(rest),before);
 const saved=JSON.parse(h.stored());assert.deepEqual(saved.population,expected.population);
 assert.deepEqual(saved.characterLibrary,characterLibrary);assert.deepEqual(h.options.directory().getUnassignedProfile(result.id).appearance,draft().appearance);
 assert.equal(characterLibrary.nextResidentSerial,4);assert.deepEqual(h.ownerEvents,['revoke','adopt']);assert.deepEqual(h.authorityEvents,['queue-clear','queue-stop-clear','profile-stop-clear','revoke','adopt']);
});
test('actual live adapter fails closed for locked or failed writes and retries without consuming serial',()=>{
 const h=harness(),before=JSON.stringify(h.game),stored=h.stored();
 h.flags.write=false;assert.equal(h.options.onCreate(draft()).ok,false);
 h.flags.write=true;h.flags.fail=true;assert.equal(h.options.onCreate(draft()).ok,false);
 assert.equal(JSON.stringify(h.game),before);assert.equal(h.stored(),stored);assert.equal(h.writes(),0);assert.deepEqual(h.ownerEvents,[]);
 h.flags.fail=false;assert.equal(h.options.onCreate(draft()).id,'resident_3');assert.equal(h.writes(),1);
});
test('real frame gate suspends simulation only while CAS is open, without altering saved pause',()=>{
 const h=harness();h.game.paused=false;assert.equal(h.active(),true);
 h.flags.open=true;assert.equal(h.active(),false);assert.equal(h.game.paused,false);
 h.flags.open=false;assert.equal(h.active(),true);h.game.paused=true;assert.equal(h.active(),false);
});

// The production editor is cache-versioned and owns cancellation/progress;
// the live game keeps its existing persistence and modal frame gate.
test('CAS production wiring exposes the versioned cancellable asset editor',()=>{
 const ui=readFileSync(new URL('../src/cas-create-ui.js',import.meta.url),'utf8');
 const staged=readFileSync(new URL('../scripts/stage-cas-runtime.py',import.meta.url),'utf8');
 assert.match(source,/from '\.\/cas-create-ui\.js\?v=registry-9-ux3-r92-portrait3-save-p2c-r3-studio9'/);
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const canonical='./src/cas-create-ui.js?v=registry-9-ux3-r92-portrait3-save-p2c-r3-studio9-axislabels1',direct='./src/cas-create-ui.js?v=registry-9-ux3-r92-portrait3-save-p2c-r3-studio9';
 assert.ok(html.includes(JSON.stringify('./src/cas-create-ui.js')+':'+JSON.stringify(canonical)),'unversioned module resolves to current editor');
 assert.ok(html.includes(JSON.stringify(direct)+':'+JSON.stringify(canonical)),'actual direct game import resolves to the same current editor');
 assert.match(ui,/beforeOpen\(\);if\(!mayOpen\(\)\)return;draft=null;/);
 assert.ok(ui.includes('editor.html?cas-session=')&&ui.includes('session.controller.abort()')&&ui.includes('close.disabled=false;back.disabled=false'));
 assert.ok(ui.includes('data.type')&&ui.includes('cas-asset-list')&&ui.includes('cas-load-status'));
 assert.ok(staged.includes('editor_runtime(stage,f)')&&staged.includes('optionalCache(()=>cacheRead(cacheKey),2500)')&&staged.includes('editor-glb-budget.json'));
 assert.ok(staged.includes('compact_editor_donor')&&staged.includes('cross-sex resource blocked')&&ui.includes('preview sex mismatch')&&ui.includes('idle timeout'));
});

test('dormant deletion is atomic and never reuses IDs',()=>{
 const h=harness();h.options.onCreate(draft());h.options.onCreate(draft());const before=h.stored();h.flags.fail=true;assert.equal(h.options.onDelete('resident_3').ok,false);assert.equal(h.stored(),before);h.flags.fail=false;assert.equal(h.options.onDelete('alex').ok,false);assert.equal(h.options.onDelete('resident_3').ok,true);assert.equal(h.options.directory().getUnassignedProfile('resident_3'),null);assert.ok(h.options.directory().getUnassignedProfile('resident_4'));assert.equal(h.options.onCreate(draft()).id,'resident_5');
});
test('startup keeps simulation paused for CAS without changing manual pause',()=>{const h=harness();h.game.paused=false;h.ctx.casStartupPending=true;assert.equal(h.active(),false);h.ctx.casStartupPending=false;assert.equal(h.active(),true);assert.ok(source.includes('await awaitCasStartup()')&&source.includes("r.status==='ready'&&r.bones===104"))});

test('mobile GLB derivation retains shared verified source identities and versioned composition',()=>{
 const s=readFileSync(new URL('../scripts/stage-cas-runtime.py',import.meta.url),'utf8');
 const optimizer=readFileSync(new URL('../scripts/cas_mobile_optimize.py',import.meta.url),'utf8');
 assert.ok(s.includes('mobile-asset-budget.json')&&s.includes('editor-profiles-mob2.json')&&s.includes('composed-mob2-'));
 assert.ok(optimizer.includes('retained view changed')&&optimizer.includes('psnr>=38')&&optimizer.includes('p99<=24')&&optimizer.includes('getchannel(\'A\')'));
 assert.ok(source.includes('world-g2-runtime-phase.mjs?mob=2e'));
});

test('MOB-02B prebuild and split lattice share the verified composer pipeline',()=>{
 const s=readFileSync(new URL('../scripts/stage-cas-runtime.py',import.meta.url),'utf8');
 const prebuild=readFileSync(new URL('../scripts/cas-mobile-prebuild.mjs',import.meta.url),'utf8');
 const lattice=readFileSync(new URL('../scripts/cas-mobile-lattice.mjs',import.meta.url),'utf8');
 assert.ok(s.includes('cas-mobile-prebuild.mjs')&&s.includes('mobileLattice(sex,axes)')&&s.includes('prebuiltPath')&&s.includes('mobile-body-build.json'));
 assert.ok(prebuild.includes('Buffer.compare')&&prebuild.includes('all nonneutral grid fields')&&prebuild.includes('j.skins[0].joints.length,104'));
 assert.ok(lattice.includes('grid_111')&&lattice.includes('componentType:5126')&&lattice.includes('bufferView'));
});

test('CAS startup recovery separates accessible controls and never treats cache failure as asset failure',()=>{
 const s=readFileSync(new URL('../scripts/stage-cas-runtime.py',import.meta.url),'utf8');
 assert.ok(source.includes("panel.id='cas-startup-recovery'")&&source.includes("list.hidden=true")&&source.includes("url.searchParams.set('cas-recovery','network')"));
 assert.ok(s.includes('optionalCache(()=>cacheRead(cacheKey),2500)')&&s.includes('optionalCache(()=>cacheDelete(cacheKey),2500)')&&s.includes("cache:bypassCache?'reload':'default'"));
 assert.ok(s.includes("if(!await valid(b,m))throw Error('immutable asset integrity '+key)"));
});

test('pre-activation tab refuses to write once a production registry exists',()=>{
 const h=harness(),before=h.stored();h.setRelease('new registry');
 assert.equal(h.options.onCreate(draft()).ok,false);
 assert.equal(h.ctx.saveStorageLocked,true);assert.equal(h.stored(),before);assert.equal(h.writes(),0);assert.deepEqual(h.ownerEvents,['revoke']);assert.deepEqual(h.authorityEvents,['queue-clear','queue-stop-clear','profile-stop-clear','revoke']);
 assert.equal(h.options.onCreate(draft()).ok,false);assert.equal(h.writes(),0);assert.deepEqual(h.ownerEvents,['revoke']);assert.deepEqual(h.authorityEvents,['queue-clear','queue-stop-clear','profile-stop-clear','revoke']);
});
test('Registry portrait identity follows exact visual owner and canonical recipe, never another character',()=>{
 const a={kind:'cas',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
 const b={appearance:{outfitId:'female_casualsuit02',axes:[0,0,0],sex:'female'},kind:'cas'};
 assert.equal(registryPortraitKey('resident_3',a),registryPortraitKey('resident_3',b));
 assert.notEqual(registryPortraitKey('resident_3',a),registryPortraitKey('resident_4',a));
 assert.notEqual(registryPortraitKey('resident_3',a),registryPortraitKey('resident_3',{...a,appearance:{...a.appearance,axes:[1,0,0]}}));
 assert.equal(registryPortraitKey('resident_3',null),null);
});

test('R9.1 registry is presentation-only and preserves native locked-write behavior',()=>{
 const h=harness('?ux3=r91');assert.equal(h.options.r91Registry,true);assert.equal(harness('').options.r91Registry,true);assert.equal(harness('?ux3=legacy').options.r91Registry,false);
 const before=h.stored();h.flags.write=false;assert.equal(h.options.onCreate(draft()).ok,false);assert.equal(h.stored(),before);assert.equal(h.writes(),0);
 h.flags.write=true;assert.equal(h.options.onCreate(draft()).ok,true);assert.equal(h.writes(),1);
});

test('actual CAS writer fences ambiguous commit, retains live library and prevents another candidate write',()=>{
 const h=harness(),before=JSON.stringify(h.game);h.game.paused=false;
 assert.equal(h.active(),true);
 const original=JSON.stringify(h.game);h.flags.afterWrite=true;
 const result=h.options.onCreate(draft());assert.equal(result.ok,false);
 assert.equal(JSON.stringify(h.game),original,'candidate-first memory rollback is not durable rollback');
 assert.notEqual(h.stored(),before);assert.equal(JSON.parse(h.stored()).characterLibrary.profilesById.resident_3.identity.firstName,'Вера');
 assert.equal(h.writes(),1);assert.equal(result.writeState,'uncertain');assert.equal(h.ctx.v1WriteUncertain,true);assert.equal(h.ctx.saveStorageLocked,true);
 assert.equal(h.revoked(),1);assert.equal(h.adopted(),0);assert.deepEqual(h.authorityEvents,['queue-clear','queue-stop-clear','profile-stop-clear','revoke']);assert.equal(h.warning.hidden,false);assert.equal(h.active(),false);assert.equal(h.game.paused,false);
 h.flags.afterWrite=false;const blocked=h.options.onCreate(draft());assert.equal(blocked.ok,false);assert.equal(blocked.writeState,'blocked');assert.equal(h.writes(),1);
});

test('common lease retirement stops the real simulation gate for V1',()=>{const h=harness();h.game.paused=false;assert.equal(h.active(),true);h.ctx.saveWriteLease=false;assert.equal(h.active(),false);h.ctx.saveWriteLease=true;h.ctx.restoreReloadPending=true;assert.equal(h.active(),false);});

// The live writer now also fences unrelated in-flight career/queue edits.
test('CAS writer respects the existing career and queue write ownership gates',()=>{
 for(const field of ['careerApplicationWriting','queueEditWriting']){
  const h=harness(),before=h.stored();h.ctx[field]=true;
  const result=h.options.onCreate(draft());assert.equal(result.ok,false);assert.equal(result.reason,'storage-busy');
  assert.equal(h.stored(),before);assert.equal(h.writes(),0);assert.deepEqual(h.ownerEvents,[]);
  h.ctx[field]=false;assert.equal(h.options.onCreate(draft()).id,'resident_3');assert.equal(h.writes(),1);
 }
});
