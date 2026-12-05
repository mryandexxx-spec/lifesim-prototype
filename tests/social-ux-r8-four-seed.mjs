/** Existing approved CAS recipes admitted through the production library API. */
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {migrateLegacy} from '../src/appearance-recipe.mjs';
import {markAcquainted} from '../src/social-graph.js';
export function fourResidentSocialSeed(){
 let root=newHousehold('2026-12-04');const ids=[];
 for(const [sex,name,outfitId] of [['female','Вера','female_casualsuit02'],['male','Илья','male_casualsuit02']]){
  const made=proposeCharacterCreation(root,{identity:{firstName:name,lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:migrateLegacy({sex,axes:[0,0,0],outfitId})},loadHousehold);
  assert.ok(made.ok,made.reason);root=made.root;ids.push(made.id);
  const admitted=proposeResidentAdmission(root,made.id);assert.ok(admitted.ok,admitted.reason);root=admitted.root;
 }
 setHouseholdAutonomy(root,false);markAcquainted(root.socialGraph,ids[0],ids[1],root.minutes);
 return {root,ids};
}
