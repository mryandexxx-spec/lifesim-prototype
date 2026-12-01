import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {createProfile} from '../src/trait-catalog.js';
import {residentIdsForSimulation,residentCollisionFree} from '../src/resident-activity-runtime.js';
import {proposeResidentAdmission,commitResidentAdmission} from '../src/a5-admission.mjs';
import {migrateLegacy,proposeSelection} from '../src/appearance-recipe.mjs';
const clone=x=>JSON.parse(JSON.stringify(x));
const appearance=proposeSelection(migrateLegacy({sex:'female',axes:[.13,-.7,.45],outfitId:'female_casualsuit02'}),'hair',{model:'short02',color:'copper'},{mode:'lab'});
function add(root,n,aspirationId='career'){
 const d={identity:{firstName:'Житель '+n,lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId,appearance:clone(appearance)};
 const p=proposeCharacterCreation(root,d,loadHousehold);assert.equal(p.ok,true,p.reason);return [p.root,p.id];
}
test('real save transfer: same IDs, exact appearance, personality, aspiration, native queues/social/career; house cap independent of library',()=>{
 let root=loadHousehold(clone(newHousehold()));let id1,id2,id3;[root,id1]=add(root,1);[root,id2]=add(root,2);[root,id3]=add(root,3);
 const original=JSON.stringify(root),prior=clone(root.characterLibrary.profilesById[id1]);let writes=0,bytes;
 const proposal=proposeResidentAdmission(root,id1);assert.equal(proposal.ok,true,proposal.reason);
 const written=JSON.parse(proposal.serialized);for(const k of Object.keys(root))if(!['population','characterLibrary','actionQueues','careerSystem','socialGraph','lifeAspirations'].includes(k))assert.deepEqual(written[k],root[k],k);
 assert.equal(JSON.stringify(root),original);
 assert.equal(commitResidentAdmission(root,proposal,()=>false).ok,false);assert.equal(JSON.stringify(root),original);
 const c=commitResidentAdmission(root,proposal,v=>{writes++;bytes=v});assert.equal(c.ok,true);assert.equal(writes,1);
 root=loadHousehold(JSON.parse(bytes));assert.deepEqual(root.population.residentsById[id1].appearance,prior.appearance);
 assert.deepEqual(getActor(root,id1).personality,prior.personality);assert.equal(root.lifeAspirations.byResident[id1].definitionId,'career');
 assert.equal(root.characterLibrary.profilesById[id1],undefined);assert.equal(root.socialGraph.persons.includes(id1),true);
 assert.equal(residentCollisionFree(root,id1,getActor(root,id1).position),true);
 const p2=proposeResidentAdmission(root,id2);assert.equal(p2.ok,true,p2.reason);root=p2.root;
 assert.deepEqual(residentIdsForSimulation(root),['alex','mira',id1,id2]);
 assert.equal(proposeResidentAdmission(root,id3).reason,'house-full');
 assert.ok(root.characterLibrary.profilesById[id3]);let id4;[root,id4]=add(root,4);assert.ok(root.characterLibrary.profilesById[id4]);
 const saved=clone(root.population.residentsById[id1].appearance);tickHousehold(root,.25);
 assert.deepEqual(root.population.residentsById[id1].appearance,saved);
});
test('last expanded creative profile transfers exact aspiration; invalid profile and failed persistence cannot consume it',()=>{
 let root=loadHousehold(clone(newHousehold())),id;[root,id]=add(root,1,'creative');
 const before=JSON.stringify(root);
 const invalid=clone(root);invalid.characterLibrary.profilesById[id].aspirationId='invalid-goal';
 const invalidBefore=JSON.stringify(invalid);
 assert.equal(proposeResidentAdmission(invalid,id).ok,false);
 assert.equal(JSON.stringify(invalid),invalidBefore);
 const p=proposeResidentAdmission(root,id);assert.equal(p.ok,true,p.reason);
 assert.equal(JSON.stringify(root),before);
 assert.equal(commitResidentAdmission(root,p,()=>false).ok,false);
 assert.equal(JSON.stringify(root),before);
 assert.equal(p.root.characterLibrary.schema,1);
 assert.deepEqual(p.root.characterLibrary.profilesById,{});
 const restored=loadHousehold(JSON.parse(p.serialized));
 assert.equal(restored.lifeAspirations.byResident[id].definitionId,'creative');
 assert.equal(proposeResidentAdmission(restored,id).reason,'unknown-profile');
});

import {readFileSync} from 'node:fs';
test('game integrates the native admission boundary and guarded renderer',()=>{const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');assert.match(s,/proposeResidentAdmission\(game,id\)/);assert.match(s,/commitResidentAdmission\(game,proposal,/);assert.match(s,/restoreReloadPending=true;window.location.reload\(\)/);assert.match(s,/const rendered=travel\|\|pose;/);assert.match(s,/a5World\.update\(id,node,rendered,getActor\(game,id\)/);});
