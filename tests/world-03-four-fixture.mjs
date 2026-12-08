/** Test-only, admitted four-person household using the existing CAS APIs. */
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
export function fourResidentFixture(){
 const clone=x=>JSON.parse(JSON.stringify(x));
 let root=loadHousehold(clone(newHousehold('2026-11-21')));
 setHouseholdAutonomy(root,false);
 const extras=[];
 for(const [sex,outfitId,firstName] of [
  ['female','female_casualsuit02','Вера'],
  ['male','male_casualsuit02','Леон']
 ]){
  const created=proposeCharacterCreation(root,{identity:{firstName,lastName:'Тест',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
   appearance:{sex,axes:[0,0,0],outfitId}},loadHousehold);
  assert.ok(created.ok,created.reason);
  const admitted=proposeResidentAdmission(created.root,created.id);
  assert.ok(admitted.ok,admitted.reason);root=admitted.root;extras.push(created.id);
 }
 setHouseholdAutonomy(root,false);
 root=loadHousehold(clone(root));
 const ids=residentIdsForSimulation(root);
 assert.deepEqual(ids,['alex','mira',...extras]);
 assert.equal(new Set(ids).size,4);
 return {root,ids,extras};
}
