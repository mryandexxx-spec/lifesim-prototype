import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SAVE_KEY,newGame} from '../src/simulation.js';
import {newHousehold,loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {PopulationSaveError,restorePopulation,savedPopulationMembership,
  proposePopulationSave,commitPopulationSave} from '../src/resident-population.js';

const clone=x=>JSON.parse(JSON.stringify(x));
const extra=(id,firstName,energy)=>{
  const actor=newGame();
  actor.needs.energy=energy;
  actor.personality.name=firstName;
  return {id,identity:{firstName,lastName:'Ладный',lifeStage:'adult'},actor};
};
const fixture=()=>({
  schema:1,nextResidentSerial:5,
  residentsById:{
    resident_3:extra('resident_3','Вера',24),
    resident_4:extra('resident_4','Игорь',83)
  },
  linksByResident:{
    alex:{familyId:'family_1',dwellingId:'dwelling_1'},
    mira:{familyId:'family_2',dwellingId:'dwelling_1'},
    resident_3:{familyId:'family_1',dwellingId:'dwelling_1'},
    resident_4:{familyId:'family_1',dwellingId:'dwelling_2'}
  },
  kinship:[{fromId:'alex',toId:'resident_3',type:'parent'}]
});

test('CAS-01.3 old one-person and advanced two-person saves never acquire phantom population',()=>{
  const one=newGame();one.minutes=770;one.needs.energy=23;
  const legacy=loadHousehold(clone(one));
  assert.equal(legacy.minutes,770);
  assert.equal(legacy.needs.energy,23);
  assert.equal(Object.hasOwn(legacy,'population'),false);
  assert.equal(legacy.otherSim.version,1);
  const current=newHousehold();
  current.shop.credits=143;
  current.needs.hunger=17;
  current.otherSim.needs.energy=28;
  current.relationship.affinity=72;
  const original=clone(current);
  const recovered=loadHousehold(original);
  assert.equal(recovered.shop.credits,143);
  assert.equal(recovered.needs.hunger,17);
  assert.equal(recovered.otherSim.needs.energy,28);
  assert.equal(recovered.relationship.affinity,72);
  assert.equal(Object.hasOwn(recovered,'population'),false);
  assert.deepEqual(original,clone(current));
  assert.equal(SAVE_KEY,'lifesim.room01.v1');
});

test('CAS-01.3 optional population remains v1-safe; CAS-01.4 activates same-dwelling residents on tick',()=>{
  const state=newHousehold();
  state.shop.credits=189;
  state.otherSim.needs.energy=39;
  state.population=fixture();
  const raw=clone(state);
  const recovered=loadHousehold(raw);
  const again=loadHousehold(clone(recovered));
  assert.equal(recovered.version,1);
  assert.deepEqual(recovered.population,raw.population);
  assert.deepEqual(again.population,raw.population);
  assert.equal(recovered.population.residentsById.resident_3.actor.needs.energy,24);
  assert.equal(recovered.population.residentsById.resident_4.actor.needs.energy,83);
  assert.equal(recovered.population.nextResidentSerial,5);
  assert.equal(recovered.shop.credits,189);
  assert.equal(recovered.otherSim.needs.energy,39);
  const clockBeforeTick=recovered.minutes;
  tickHousehold(recovered,0.25);
  assert.equal(recovered.minutes,clockBeforeTick+0.25);
  assert.ok(recovered.population.residentsById.resident_3.actor.needs.energy<24,
    'same-dwelling extra adult receives the household need tick');
  assert.equal(recovered.population.residentsById.resident_4.actor.needs.energy,83,
    'remote-dwelling record does not consume home resources');
  assert.equal(getActor(recovered,'resident_3'),
    recovered.population.residentsById.resident_3.actor,'stable extra actor identity');
  const m=savedPopulationMembership(recovered);
  assert.deepEqual(m.getDwellingResidents('dwelling_1'),['alex','mira','resident_3']);
  assert.deepEqual(m.getFamilyResidents('family_1'),['alex','resident_3','resident_4']);
  assert.equal(m.kinshipBetween('alex','mira'),null);
  assert.equal(m.kinshipBetween('alex','resident_3'),'parent');
  assert.equal(m.kinshipBetween('resident_4','resident_3'),null);
  recovered.population.residentsById.resident_3.actor.needs.energy=10;
  assert.equal(raw.population.residentsById.resident_3.actor.needs.energy,24,'no alias');
});

test('CAS-01.3 damaged, oversubscribed or incompatible population refuses restoration',()=>{
  const base=newHousehold(),valid=fixture();
  const invalids=[
    {...valid,schema:2},
    {...valid,nextResidentSerial:4},
    {...valid,kinship:[{fromId:'alex',toId:'ghost',type:'parent'}]},
    {...valid,residentsById:{...valid.residentsById,resident_5:extra('resident_5','Тим',22)}},
    {...valid,residentsById:{resident_3:{...valid.residentsById.resident_3,id:'alex'}}},
    {...valid,linksByResident:{alex:{familyId:'family_1',dwellingId:'dwelling_1'}}},
    {...valid,residentsById:{resident_3:{...valid.residentsById.resident_3,
      actor:{...valid.residentsById.resident_3.actor,shop:{credits:999999}}}}},
    {...valid,residentsById:{resident_3:{...valid.residentsById.resident_3,
      actor:{...valid.residentsById.resident_3.actor,needs:{energy:10}}}}},
    {...valid,residentsById:{resident_3:{...valid.residentsById.resident_3,
      actor:{...valid.residentsById.resident_3.actor,action:{id:'move'}}}}},
    {...valid,unknownFutureField:7},
    null,
    {}
  ];
  for(const population of invalids){
    assert.throws(()=>loadHousehold({...clone(base),population}),PopulationSaveError);
  }
  assert.equal(Object.hasOwn(base,'population'),false);
  assert.throws(()=>restorePopulation({...valid,nextResidentSerial:NaN}),PopulationSaveError);
});

test('CAS-01.3 proposal commits one full-v1 snapshot, with quota failure rollback and stale-state check',()=>{
  const root=newHousehold();
  root.shop.credits=271;
  root.otherSim.needs.hunger=44;
  const original=JSON.stringify(root),population=fixture();
  const proposal=proposePopulationSave(root,population,loadHousehold);
  assert.equal(proposal.ok,true,proposal.reason);
  assert.equal(JSON.stringify(root),original,'proposal never mutates active state');
  let stored=original,writes=0;
  const unavailable=commitPopulationSave(root,proposal,()=>{
    writes++;throw new Error('QuotaExceededError');
  });
  assert.deepEqual(unavailable,{ok:false,reason:'storage-failed'});
  assert.equal(writes,1);
  assert.equal(stored,original);
  assert.equal(JSON.stringify(root),original);
  root.minutes++;
  const stale=commitPopulationSave(root,proposal,()=>{writes++;return true;});
  assert.deepEqual(stale,{ok:false,reason:'stale-state'});
  assert.equal(writes,1);
  root.minutes--;
  const success=commitPopulationSave(root,proposal,text=>{
    writes++;stored=text;
  });
  assert.equal(success.ok,true);
  assert.equal(writes,2,'one atomic setItem for successful proposal');
  assert.equal(JSON.stringify(root),original,'caller swaps root only after commit success');
  const reloaded=loadHousehold(JSON.parse(stored));
  assert.equal(reloaded.shop.credits,271);
  assert.equal(reloaded.otherSim.needs.hunger,44);
  assert.deepEqual(reloaded.population,population);
  assert.equal(success.root.population.residentsById.resident_4.actor.needs.energy,83);
});

test('CAS-01.3 invalid proposal never writes, null storage return is not an acknowledgement failure',()=>{
  const root=newHousehold(),pop=fixture();
  pop.kinship=[{fromId:'ghost',toId:'alex',type:'parent'}];
  const invalid=proposePopulationSave(root,pop,loadHousehold);
  assert.equal(invalid.ok,false);
  let called=0;
  const result=commitPopulationSave(root,invalid,()=>{called++;});
  assert.deepEqual(result,{ok:false,reason:'invalid-proposal'});
  assert.equal(called,0);
  const valid=proposePopulationSave(root,fixture(),loadHousehold);
  assert.equal(valid.ok,true);
  assert.deepEqual(commitPopulationSave(root,valid,()=>false),
    {ok:false,reason:'storage-failed'});
});

test('CAS-01.3 game boot/write paths are fail-closed on load errors',()=>{
  const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  const section=(begin,end)=>{
    const start=source.indexOf(begin),finish=source.indexOf(end,start+begin.length);
    assert.ok(start>=0&&finish>start,'missing protected source boundary: '+begin);
    return source.slice(start,finish);
  };
  const compact=text=>text.replace(/\s+/g,'');
  assert.match(source,/let saveStorageLocked=false/);
  const startup=section('let game;','\n// OF-C deterministic browser evidence:');
  const failedLoad=section('} catch (error) {','\n// Never initialize a substitute world');
  assert.equal(compact(failedLoad),"}catch(error){mobStartupError=mobStartupError||error?.message||'storage-failed';saveStorageLocked=true;}",
    'a failed authority read records the error and locks; it never creates a replacement household');
  const recovery=section('if(saveStorageLocked){','\n// OF-C deterministic browser evidence:');
  assert.match(recovery,/^if\(saveStorageLocked\)\{\s*saveRecoveryUI\.mount\(\$\('loading'\),\{/);
  assert.match(recovery,/\}\);\s*\}else\{\s*runtimeInitialised=true;\s*$/,
    'only the successful authority branch may initialize game runtime');
  assert.doesNotMatch(failedLoad+recovery,/\bgame\s*=|\b(?:newHousehold|loadHousehold|createCityNewGameSeed|boot|writeV1Save|commitCityMigration)\s*\(/);
  const leaseAt=startup.indexOf('await acquireSaveLease('),readAt=startup.indexOf('saveStorage.getItem(registryReleaseKey)');
  assert.ok(leaseAt>=0&&readAt>leaseAt,'exclusive production lease precedes the first authority read');
  assert.doesNotMatch(startup,/\b(?:writeV1Save|commitCityMigration)\s*\(/,
    'early boot prepares from captured bytes and never performs a durable cutover');
  const canWrite=source.match(/^const canWriteGameSave=\(\)=>([^;]+);$/m);
  assert.ok(canWrite,'shared write admission is explicit');
  assert.equal(compact(canWrite[1]),'bootReadyToSave&&!graphicsRestartRequired&&!saveStorageLocked&&!restoreReloadPending&&saveWriteLease&&!portablePreviewPaused');
  assert.match(source,/if\(!canWriteGameSave\(\)\)/);
  assert.match(startup,/readV1Save\(saveStorage,SAVE_KEY\)/,
    'root-v1 loads must use the protected storage boundary through the safe storage handle');
  const writes=[...source.matchAll(/writeV1Save\(localStorage,SAVE_KEY,/g)];
  assert.equal(writes.length,1,'only the shared writer may reach the atomic v1 boundary');
  const boundary=section('function writeGameCandidate(','\nfunction verifyIndependentStorage(');
  assert.match(boundary,/if\(!canWriteGameSave\(\)\)return \{ok:false,reason:'storage-locked'\};\s*if\(!mobR4QA\)\{/);
  assert.match(boundary,/if\(localStorage.getItem\(registryReleaseKey\)!==null\)\{markOwnerStorageLocked\(\);return \{ok:false,reason:'registry-active-in-another-tab'\};\}/);
  assert.match(source,/function markOwnerStorageLocked\(\)\{saveStorageLocked=true;queueGate\.clear\(\);clearStopGates\(\);ownerReader\.revoke\(\);\}/);
  assert.match(boundary,/catch\{markOwnerStorageLocked\(\);return \{ok:false,reason:'storage-locked'\};\}/);
  assert.match(source,/function retireOwnerReadForReload\(\)\{restoreReloadPending=true;queueGate\.clear\(\);clearStopGates\(\);ownerReader\.revoke\(\);\}/);
  assert.match(source,/function replaceOwnerReadLibrary\(next\)\{queueGate\.clear\(\);clearStopGates\(\);ownerReader\.revoke\(\);game\.characterLibrary=next;ownerReader\.adopt\(\);\}/);
  assert.match(boundary,/const result=writeV1Save\(localStorage,SAVE_KEY,next\);\s*if\(result.reason==='uncertain-write'\)fenceUncertainV1Write\(\);\s*return result;/);
  assert.match(boundary,/if\(!independentStorageSession\|\|!isIndependentIntegratedHousehold\(game\)\)return \{ok:false,reason:'storage-locked'\};/);
  const routeStart=boundary.indexOf('const result=next===game?');
  const routeEnd=boundary.indexOf('\n if(!result.ok&&!independentStorageSession.verify())',routeStart);
  assert.ok(routeStart>=0&&routeEnd>routeStart,'explicit writer dispatch must end before its verification guard');
  const route=boundary.slice(routeStart,routeEnd);
  assert.equal(compact(route),"constresult=next===game?independentStorageSession.write(game):independentStorageSession.format==='city'?writeLiveEditorCandidate?.(next)??{ok:false,reason:'editor-unavailable'}:independentStorageSession.writeSharedEdit(game,next);",
    'city detached editor previews use the private admitted path; native diagnostics retain their native editor API');
  const liveEditor=section('  writeLiveEditorCandidate=next=>{','\n  let buildSession=');
  assert.match(source,/let writeLiveEditorCandidate=null;/);
  assert.match(source,/const lotEditCurrent=token=>matchesNativeLotEdit\(token,game,legacyOwnerTopology\);/);
  assert.match(liveEditor,/if\(!canWriteGameSave\(\)\|\|independentStorageSession\?\.format!=='city'\|\|\s*independentStorageSession.root!==game\|\|\s*!\[furnitureLotEdit,buildLotEdit,outdoorLotEdit,parcel\?\.lotEdit\]\.some\(lotEditCurrent\)\)\s*return reject\('stale-editor-owner'\);/);
  assert.match(liveEditor,/const fields=\['world','shop','financialHistory'\],keys=Object.keys\(game\);/);
  assert.match(liveEditor,/if\(!next\|\|typeof next!=='object'\|\|Array.isArray\(next\)\|\|Object.keys\(next\).length!==keys.length\|\|\s*keys.some\(key=>!Object.hasOwn\(next,key\)\|\|!fields.includes\(key\)&&next\[key\]!==game\[key\]\)\|\|\s*fields.some\(key=>Object.getOwnPropertyDescriptor\(next,key\)\?\.writable!==true\)\)\s*return reject\('invalid-editor-candidate'\);/);
  assert.match(liveEditor,/const before=\{world:game.world,shop:game.shop,financialHistory:game.financialHistory\};\s*const restore=\(\)=>\{for\(const key of fields\)game\[key\]=before\[key\];\};/);
  assert.match(liveEditor,/for\(const key of fields\)game\[key\]=next\[key\];\s*const saved=independentStorageSession.write\(game\);\s*if\(!saved.ok\)\{restore\(\);return saved;\}\s*confirmed=true;/);
  assert.match(liveEditor,/next.financialHistory=game.financialHistory;\s*return saved;/,
    'later native handler adoption preserves the confirmed city finance annotations');
  assert.match(liveEditor,/catch\{\s*if\(!confirmed\)restore\(\);\s*fenceUncertainBoundWrite\(\);\s*return \{ok:false,reason:'uncertain-write',writeState:'uncertain',recoveryRequired:true\};/);
  assert.doesNotMatch(liveEditor,/writeSharedEdit\s*\(/);
  assert.match(boundary,/if\(!result.ok&&!independentStorageSession.verify\(\)\)propagateIndependentStorageLock\(\)/);
  assert.match(source,/if\(independentStorageSession\.uncertain\)fenceUncertainBoundWrite\(\);else lockIndependentStorage\(\);/);
  const ready=section('  void loadingProgress.wait().then(async()=>{','\n    bootReadyToSave=true;');
  assert.match(ready,/if\(graphicsRestartRequired\|\|restoreReloadPending\|\|!saveWriteLease\|\|loadingAborted\|\|!loadingProgress.requiredReady\(\)\)return;\s*const casReady=await awaitCasStartup\(\);\s*if\(!casReady\)\{pendingCityMigration=null;loadingAborted=true;return;\}\s*if\(graphicsRestartRequired\|\|restoreReloadPending\|\|loadingAborted\|\|!saveWriteLease\)return;/,
    'GPU loss and reload fences retain every existing readiness/lease guard before and after CAS loading');
  assert.match(ready,/if\(graphicsRestartRequired\|\|restoreReloadPending\|\|loadingAborted\|\|!saveWriteLease\)return;\s*casStartupPending=false;/,
    'the portrait await must recheck the same authority before enabling migration or save readiness');
  assert.match(ready,/if\(casReady&&pendingCityMigration\)\{\s*const proposal=pendingCityMigration;pendingCityMigration=null;\s*const migrated=commitCityMigration\(proposal,\{expectedRuntimeRoot:game\}\);/);
  assert.match(ready,/if\(migrated.ok\)\{\s*independentStorageSession\?\.retire\?\.\(\);retireOwnerReadForReload\(\);\s*retireSaveLease\(\);window.location.reload\(\);return;/,
    'confirmed cutover retires old authority and reloads before enabling ordinary saves');
  assert.match(ready,/if\(migrated.recoveryRequired\|\|!\['unchanged','not-attempted'\].includes\(migrated.writeState\)\)\{\s*markOwnerStorageLocked\(\);independentStorageSession\?\.lock\(\);[\s\S]*?saveRecoveryUI.open\(\{reason:migrated.reason\|\|'migration-unconfirmed'\}\);\s*return;/);
  // WORLD-03 admits a separate city1 -> city2 upgrade only after the same
  // required-3D readiness and shared save authority. Neither call is early boot.
  assert.match(startup,/const world03Activation=!mobDiagnostic&&\(world03QA\|\|!legacyDiagnostic\);/,
    'ordinary boot enables spatial activation while explicit legacy and isolated MOB diagnostics retain their control');
  assert.match(startup,/const recoveryTopology=world03Activation&&neighborhoodTopology\.ok\?neighborhoodTopology:legacyOwnerTopology;/,
    'recovery receives the trusted spatial binding for an enabled upgrade');
  const upgrade=section('    if(world03Activation&&casReady&&canWriteGameSave()','    if(saveStorageLocked)toast(');
  assert.match(upgrade,/^    if\(world03Activation&&casReady&&canWriteGameSave\(\)&&!boundWriteUncertain&&!spatialContext\(game\)&&neighborhoodTopology\.ok&&mobR4QA&&!mobDiagnostic&&independentStorageSession\?\.format==='city'\)\{/,
    'upgrade requires ready 3D, writable authority, no uncertain write and a selected old city session');
  assert.match(upgrade,/candidateScene=createNeighborhoodScene\(\{pc,app,topology:neighborhoodTopology\}\);[\s\S]*?if\(!staged\.ok\)throw Error\(staged\.reason\);\s*candidateScene\.cancel\(staged\.token\);\s*const captured=captureCityMigration\(saveStorage,\{/);
  assert.match(upgrade,/sourceKey:SAVE_KEY,key:registryReleaseKey,lease:citySaveLease,catalog:neighborhoodTopology\.catalog,mapping:neighborhoodTopology\.mapping,\s*spatial:neighborhoodTopology\.spatial,legacyCatalog:neighborhoodTopology\.legacyCatalog,expectedRuntimeRoot:game/);
  assert.match(upgrade,/const prepared=captured\.ok\?prepareCityMigration\(captured\.capture\):captured;\s*cutoverStarted=prepared\.ok;\s*const migrated=prepared\.ok\?commitCityMigration\(prepared\.proposal,\{expectedRuntimeRoot:game\}\):prepared;/);
  assert.match(upgrade,/if\(migrated\.ok\)\{\s*independentStorageSession\.retire\(\);retireOwnerReadForReload\(\);retireSaveLease\(\);window\.location\.reload\(\);return;/);
  assert.match(upgrade,/if\(migrated\.recoveryRequired\|\|!\['unchanged','not-attempted'\]\.includes\(migrated\.writeState\)\)\{markOwnerStorageLocked\(\);independentStorageSession\.lock\(\);\$\('loading'\)\.hidden=true;saveRecoveryUI\.open\(\{reason:migrated\.reason\|\|'migration-unconfirmed'\}\);return;\}/);
  assert.match(upgrade,/catch\(error\)\{\s*if\(cutoverStarted\)\{fenceUncertainBoundWrite\(\);\$\('loading'\)\.hidden=true;return;\}/,
    'unexpected exception after entering the durable cutover must fence the old writer');
  assert.ok(source.indexOf(upgrade)>source.indexOf('    bootReadyToSave=true;'));
  assert.equal((ready.match(/commitCityMigration\(/g)||[]).length,1,'one original post-required-3D cutover');
  assert.equal((upgrade.match(/commitCityMigration\(/g)||[]).length,1,'one protected spatial upgrade');
  assert.equal((source.match(/commitCityMigration\(/g)||[]).length,2,'no third or unguarded cutover call');
  assert.equal((source.match(/writeGameCandidate\(/g)||[]).length,19,'existing protected writers plus local economy checkout and editor money commits');
  assert.match(source,/commitV1EconomyIntent\(token,game,mapping,next=>writeGameCandidate\(next\),fenceUncertainV1Write\)/);
  assert.match(source,/commitV1LocalSpecialStop\(owner,game,mapping,expected,next=>writeGameCandidate\(next\),fenceUncertainV1Write\)/,'special stop must use the existing protected writer and fence');
  assert.match(source,/commitV1PlayerPoolStop\(game,id,action,next=>writeGameCandidate\(next\),fenceUncertainV1Write\)/,'pool stop must use the existing protected writer and post-confirmation fence');
  const rc01=source.slice(source.indexOf('function executeCareerApplication('),source.indexOf('const careerPhone=createCareerPhoneUI'));
  assert.match(rc01,/if\(expectedRoot!==game\|\|activeHudResident\(\)!==id\|\|!canWriteGameSave\(\)\)return rejected\('application-unavailable'\);\s*const saved=writeGameCandidate\(candidate,careerApplicationWriteToken\);\s*if\(!saved.ok\)return saved;\s*try\{plan.adopt\(\);\}/);
  assert.match(boundary,/if\(careerApplicationWriting&&permit!==careerApplicationWriteToken\)return \{ok:false,reason:'storage-busy'\};/);
  // CAS creation and admission are additional guarded writers, not bypasses of the original five.
  const cas=source.slice(source.indexOf("  if(casCreationEnabled(location.search)){"),source.indexOf("  $('menu-find-resident-btn').addEventListener",source.indexOf("  if(casCreationEnabled(location.search)){")));
  const create=cas.slice(cas.indexOf('onCreate:draft=>{'));
  assert.match(create,/onCreate:draft=>\{\s*if\(!canWriteGameSave\(\)\)return \{ok:false,reason:'storage-failed',writeState:'blocked'\};\s*try\{\s*if\(mobR4QA\)\{/);
  assert.match(create,/const result=independentStorageSession\.profile\(\{type:'create',draft\}\);\s*if\(result.ok\)\{replaceOwnerReadRoot\(result.root\);return result;\}\s*verifyIndependentStorage\(\);[\s\S]*?return \{\.\.\.result,writeState:boundWriteUncertain\|\|independentStorageSession\.uncertain\|\|result\.reason==='uncertain-write'\?'uncertain':!canWriteGameSave\(\)\?'blocked':'rejected'\};/);
  assert.match(create,/const proposal=proposeCharacterCreation\(game,draft,loadHousehold\);\s*let writeResult=null;\s*const result=commitCharacterCreation\(game,proposal,bytes=>\{\s*if\(!canWriteGameSave\(\)\)\{writeResult=\{ok:false,reason:'storage-locked'\};return false;\}\s*writeResult=writeGameCandidate\(JSON.parse\(bytes\)\);return writeResult.ok;\s*\}\);/,
    'CAS creation must guard both proposal and persistence before changing live state');
  assert.match(create,/if\(!result.ok\)return \{\.\.\.result,reason:writeResult\?\.reason\?\?result.reason,\s*writeState:v1WriteUncertain\?'uncertain':!canWriteGameSave\(\)\?'blocked':writeResult\?\.ok\?'uncertain':'rejected'\};\s*\/\/[^\n]*\n\s*replaceOwnerReadLibrary\(result\.root\.characterLibrary\);/,
    'only successful persistence may publish the created profile');
  assert.match(create,/catch\(e\)\{[\s\S]*?if\(mobR4QA\)fenceUncertainBoundWrite\(\);else fenceUncertainV1Write\(\);\s*return \{ok:false,reason:'storage-failed',writeState:'uncertain'\};/);
  assert.match(cas,/onAdmit:id=>\{\s*if\(!canWriteGameSave\(\)\)return \{ok:false,reason:'storage-failed'\};\s*const admission=qualifyNativePopulationIntent\(game,legacyOwnerTopology,\{type:'admit',id\}\);\s*if\(!admission.ok\)return admission;\s*if\(mobR4QA\)\{const result=independentStorageSession\.profile\([^\n]+return result;\}\s*const proposal=proposeResidentAdmission\(game,id\);\s*const result=commitResidentAdmission\(game,proposal,bytes=>canWriteGameSave\(\)&&writeGameCandidate\(JSON.parse\(bytes\)\).ok\);\s*if\(result.ok\)\{retireOwnerReadForReload\(\);window.location.reload\(\)\}\s*return result;\s*\}/,
    'CAS admission guards proposal and atomic persistence; only success locks autosave and reloads');
  assert.match(cas,/onDelete:id=>\{\s*if\(!canWriteGameSave\(\)\)return \{ok:false,reason:'storage-failed'\};\s*if\(mobR4QA\)\{const result=independentStorageSession\.profile\([^\n]+return result;\}\s*const proposal=proposeCharacterDeletion\(game,id,loadHousehold\);\s*const result=commitCharacterCreation\(game,proposal,bytes=>canWriteGameSave\(\)&&writeGameCandidate\(JSON.parse\(bytes\)\)\.ok\);\s*if\(result.ok\)replaceOwnerReadLibrary\(result\.root\.characterLibrary\);\s*return result;/,
    'dormant deletion guards proposal and atomic persistence; publish only after success');
  // PF-13: the fifth writer is short-circuit guarded and must persist before
  // the live world, wallet, history or placement progress can be advanced.
  const flower=source.slice(source.indexOf('// PF-13: persist each confirmed flower'),source.indexOf('outdoorTimeline=outdoorTimeline.slice',source.indexOf('// PF-13: persist each confirmed flower')));
  assert.match(flower,/if\(quote\)\{[\s\S]*?let persisted=false;\s*try\{persisted=canWriteGameSave\(\)&&writeGameCandidate\(result\.root\)\.ok;\}catch\{\}\s*if\(!persisted\)\{[^\n]*return;\}\s*\}\s*game\.world\.outdoors=result\.root\.world\.outdoors;\s*game\.shop=result\.root\.shop;game\.financialHistory=result\.root\.financialHistory;/,
    'flower payment and placement must be fail-closed before publishing the committed root');
  assert.doesNotMatch(source,/\b(?:localStorage|saveStorage)\s*\.\s*(?:setItem|removeItem)\s*\(\s*SAVE_KEY\s*[,)]/,
    'neither storage handle may bypass the protected source-key writer');
  assert.equal((source.match(/if\(!canWriteGameSave\(\)\)/g)||[]).length,10,
    'original guards plus common writer and activation recheck; short-circuit persistence guards separately checked');
  assert.match(cas,/profile\(\{type:'create',draft\}\)/);
  assert.match(cas,/profile\(\{type:'admit',id\}\)/);
  assert.match(cas,/profile\(\{type:'delete-draft',id,confirmed:true\}\)/);
});

