import test from 'node:test';
import assert from 'node:assert/strict';
import {CAS_RUNTIME_OUTFITS,CAS_RUNTIME_HAIR,qualifiedRuntimeAppearance} from '../src/cas-runtime-catalog.mjs';
import {migrateLegacy,proposeSelection} from '../src/appearance-recipe.mjs';
import {newHousehold,loadHousehold} from '../src/household.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {createProfile} from '../src/trait-catalog.js';
const base=(sex,outfitId)=>({sex,axes:[.13,-.7,.45],outfitId});
const draft=appearance=>({identity:{firstName:'Вера',lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance});
test('release catalog admits only actual four outfits and four sex/head profiles, retains held sources',()=>{
 for(const sex of ['male','female'])for(const outfit of CAS_RUNTIME_OUTFITS[sex])for(const hair of CAS_RUNTIME_HAIR[sex]){
  const r=proposeSelection(migrateLegacy(base(sex,outfit)),'hair',{model:hair,color:'original'},{mode:'lab'});
  assert.ok(qualifiedRuntimeAppearance(r));assert.ok(proposeCharacterCreation(newHousehold(),draft(r),loadHousehold).ok);
 }
 for(const appearance of [base('female','female_future'),{...migrateLegacy(base('female','female_casualsuit02')),slots:{hair:{model:'afro01',color:'original'}}},
  {...migrateLegacy(base('female','female_casualsuit02')),slots:{footwear:{model:'heels',color:'original'}}}]){
  assert.equal(qualifiedRuntimeAppearance(appearance),false);const root=newHousehold(),before=JSON.stringify(root);
  assert.equal(proposeCharacterCreation(root,draft(appearance),loadHousehold).ok,false);assert.equal(JSON.stringify(root),before);
 }
});
test('future saved appearance survives restore and rejected admission without deleting profile or replacing slots',()=>{
 const p=proposeCharacterCreation(newHousehold(),draft(migrateLegacy(base('female','female_casualsuit02'))),loadHousehold);assert.ok(p.ok);
 const raw=structuredClone(p.root);raw.characterLibrary.profilesById[p.id].appearance.slots.hair={model:'future_hair',color:'original'};
 const r=loadHousehold(raw),before=JSON.stringify(r),appearance=structuredClone(r.characterLibrary.profilesById[p.id].appearance);
 assert.equal(proposeResidentAdmission(r,p.id).reason,'unsupported-appearance');assert.equal(JSON.stringify(r),before);
 assert.deepEqual(loadHousehold(structuredClone(r)).characterLibrary.profilesById[p.id].appearance,appearance);
});
