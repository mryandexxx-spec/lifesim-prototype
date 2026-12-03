import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {prepareIndependentCheckpointMigration} from '../src/independent-migration-stage.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
const copy=x=>JSON.parse(JSON.stringify(x));
let root=loadHousehold(copy(newHousehold('2026-11-21')));
const ids=[],cold=process.argv.includes('--cold-studio');
for(const [sex,outfitId,firstName] of (cold?[]:[
 ['female','female_casualsuit02','Вера'],
 ['male','male_worksuit01','Леон']
])){
 const created=proposeCharacterCreation(root,{identity:{firstName,lastName:'Тест',lifeStage:'adult'},
  personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
  appearance:{sex,axes:[0,0,0],outfitId}},loadHousehold);
 assert.ok(created.ok,created.reason);
 const admitted=proposeResidentAdmission(created.root,created.id);
 assert.ok(admitted.ok,admitted.reason);
 root=admitted.root;ids.push(created.id);
}
const drafts=[];
for(let n=1;n<=(cold?0:22);n++){
 const p=proposeCharacterCreation(root,{identity:{firstName:'Библиотека '+String(n).padStart(2,'0'),lastName:'Тест',lifeStage:'adult'},
 personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
 assert.ok(p.ok,p.reason);root=p.root;drafts.push(p.id);
}
setHouseholdAutonomy(root,false);
root=loadHousehold(copy(root));
const raw=JSON.stringify(root),prepared=prepareIndependentCheckpointMigration(raw);
assert.ok(prepared.ok,prepared.reason);
assert.deepEqual(residentIdsForSimulation(prepared.root),['alex','mira',...ids]);
writeFileSync(process.argv[2],JSON.stringify({key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY,raw,ids,drafts}));
console.log('MOB_R4_NATIVE_SEED',ids,Buffer.byteLength(raw));
