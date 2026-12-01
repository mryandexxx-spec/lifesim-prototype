import test from 'node:test';
import assert from 'node:assert/strict';
import {createPopulationDirectory,indexPopulationIdentities} from '../src/population-directory.js';
import {newHousehold,loadHousehold} from '../src/household.js';
import {proposeCharacterCreation,normalizeLibrarySchema,proposeCharacterDeletion} from '../src/character-library.js';
import {captureDormantLife} from '../src/resident-population.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {createProfile} from '../src/trait-catalog.js';
import {createPopulationMembership,createResidentMembership} from '../src/resident-membership.js';
import {registerPerson} from '../src/social-graph.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const row=(id,home=null,extra={})=>({id,firstName:'Test',lastName:'',origin:'created',source:'library',familyId:null,dwellingId:home,hasLived:home!==null,...extra});
const options={activeDwellingId:'home_a'};
function add(root,n){const p=proposeCharacterCreation(root,{identity:{firstName:'Житель '+n,lastName:'Семья',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);assert.ok(p.ok,p.reason);return p;}
test('read index: 1000 unassigned, two full dwellings, family independent of residence, reference-only IDs',()=>{
 const rows=Array.from({length:1000},(_,i)=>row('resident_'+(i+20)));
 for(let i=0;i<8;i++)rows.push(row('p'+i,i<4?'home_a':'home_b',{source:'world',origin:'world',familyId:'family_x'}));
 rows.push(row('former',null,{hasLived:true,familyId:'family_x'}));
 const d=indexPopulationIdentities(rows,{...options,referenceIds:['historic','p0','historic']});
 assert.equal(d.ids.length,1009);assert.equal(d.getDwellingResidents('home_a').length,4);assert.equal(d.getDwellingResidents('home_b').length,4);
 assert.equal(d.getFamilyResidents('family_x').length,9);assert.equal(d.get('p0').status,'resident');assert.equal(d.get('p4').status,'neighbor');assert.equal(d.get('former').status,'unhoused');assert.equal(d.get('resident_20').status,'unassigned');
 assert.equal(d.get('historic'),null);assert.deepEqual(d.referenceOnlyIds,['historic']);assert.equal(d.get('unknown'),null);
 rows[0].firstName='changed';assert.equal(d.get('resident_20').firstName,'Test');
 assert.throws(()=>{d.get('resident_20').firstName='changed';});assert.throws(()=>d.ids.push('other'));assert.throws(()=>d.getDwellingResidents('home_a').pop());
 assert.equal(d.getFamilyResidents('none').length,0);
});
test('negative controls: duplicate owner, invalid IDs, malformed linkage, and fifth resident',()=>{
 assert.throws(()=>indexPopulationIdentities([row('a'),row('a')],options),/duplicate/);
 assert.throws(()=>indexPopulationIdentities([row('__proto__')],options),/identity/);
 assert.throws(()=>indexPopulationIdentities([row('a','bad space')],options),/identity/);
 assert.throws(()=>indexPopulationIdentities([row('a','home_a',{hasLived:false})],options),/admission/);
 assert.throws(()=>indexPopulationIdentities(Array.from({length:5},(_,i)=>row('p'+i,'home_a')),options),/capacity/);
});
test('native v1: actual creation and admission preserve identity, immutable snapshot and graph-only references',()=>{
 let root=loadHousehold(clone(newHousehold()));const legacy=createPopulationDirectory(root);assert.deepEqual(legacy.ids,['alex','mira']);assert.equal(legacy.get('alex').displayName,'Алекс');assert.equal(legacy.get('mira').displayName,'Мира');
 const ids=[];for(let i=0;i<3;i++){const p=add(root,i);root=p.root;ids.push(p.id);}
 const old=createPopulationDirectory(root);assert.equal(old.get(ids[0]).status,'unassigned');assert.equal(old.get(ids[0]).familyId,null);
 for(const id of ids.slice(0,2)){const p=proposeResidentAdmission(root,id);assert.ok(p.ok,p.reason);root=loadHousehold(JSON.parse(p.serialized));}
 registerPerson(root.socialGraph,'historical_person');
 const before=JSON.stringify(root),d=createPopulationDirectory(root);
 assert.equal(JSON.stringify(root),before);assert.deepEqual(d.getDwellingResidents(d.activeDwellingId),residentIdsForSimulation(root));
 assert.equal(d.ids.length,5);assert.equal(d.get(ids[0]).displayName,'Житель 0 Семья');assert.equal(d.get(ids[0]).status,'resident');assert.equal(d.get(ids[1]).status,'resident');assert.equal(d.get(ids[2]).status,'unassigned');
 assert.equal(old.get(ids[0]).status,'unassigned');assert.equal(d.get('historical_person'),null);assert.ok(d.referenceOnlyIds.includes('historical_person'));
 const corrupt=clone(root);corrupt.characterLibrary.profilesById[ids[0]]=clone(old.get(ids[0]));assert.throws(()=>createPopulationDirectory(corrupt));
 const split=clone(root);split.population.linksByResident[ids[0]].dwellingId='dwelling_other';
 const projected=createPopulationDirectory(split);assert.equal(projected.get(ids[0]).status,'neighbor');assert.equal(projected.getDwellingResidents('dwelling_other').length,1);assert.equal(projected.getDwellingResidents(projected.activeDwellingId).length,3);
});
test('does not fabricate missing legacy actor or pretend unknown identities are Alex',()=>{
 const root=newHousehold();delete root.otherSim;assert.throws(()=>createPopulationDirectory(root),/loaded household/);
});

test('world membership: explicit nullable links, same family across dwellings, no inferred kinship',()=>{
 const rows=[row('a','home_a',{familyId:'family_x'}),row('b','home_b',{familyId:'family_x'}),row('c',null,{familyId:'family_x',hasLived:true}),row('d')];
 const kinship=[{fromId:'a',toId:'c',type:'parent'},{fromId:'c',toId:'b',type:'sibling'}];
 const d=indexPopulationIdentities(rows,{...options,kinship,referenceIds:['historic']});
 assert.deepEqual(d.getFamilyResidents('family_x'),['a','b','c']);assert.deepEqual(d.getDwellingResidents('home_a'),['a']);
 assert.equal(d.kinshipBetween('a','c'),'parent');assert.equal(d.kinshipBetween('c','a'),'child');assert.equal(d.kinshipBetween('b','c'),'sibling');assert.equal(d.kinshipBetween('a','b'),null);
 assert.deepEqual(d.getFamilyResidents(null),[]);assert.deepEqual(d.getDwellingResidents(null),[]);assert.equal(d.get('d').dwellingId,null);
 assert.throws(()=>{d.kinship[0].type='sibling';});kinship[0].type='sibling';assert.equal(d.kinshipBetween('a','c'),'parent');
 assert.throws(()=>indexPopulationIdentities(rows,{...options,referenceIds:['historic'],kinship:[{fromId:'a',toId:'historic',type:'parent'}]}),/kinship/);
 assert.throws(()=>indexPopulationIdentities(rows,{...options,kinship:[{fromId:'a',toId:'b',type:'parent'},{fromId:'b',toId:'c',type:'parent'},{fromId:'c',toId:'a',type:'parent'}]}),/Cyclic/);
 assert.throws(()=>createPopulationMembership(['a'],{}),/explicit/);
 assert.throws(()=>createPopulationMembership(['a'],{a:{familyId:null,dwellingId:null},ghost:{familyId:null,dwellingId:null}}),/Unknown/);
 // Legacy behavior remains strict and defaulted; only new API supports nullable links and more than four identities.
 assert.equal(createResidentMembership(['alex']).getDwellingId('alex'),'dwelling_1');
 assert.throws(()=>createResidentMembership(['a','b','c','d','e']),/Invalid/);
 assert.throws(()=>createResidentMembership(['a'],{a:{familyId:null,dwellingId:null}}),/family or dwelling/);
});
test('kinship validation scales without recursion; reject a long indirect cycle',()=>{
 const ids=Array.from({length:2000},(_,i)=>'p'+i),links=Object.fromEntries(ids.map(id=>[id,{familyId:null,dwellingId:null}]));
 const edges=ids.slice(1).map((id,i)=>({fromId:ids[i],toId:id,type:'parent'}));
 const m=createPopulationMembership(ids,links,edges);
 assert.equal(m.kinship.length,1999);assert.equal(m.kinshipBetween('p1999','p1998'),'child');
 assert.throws(()=>createPopulationMembership(ids,links,[...edges,{fromId:'p1999',toId:'p0',type:'parent'}]),/Cyclic/);
});
test('real loaded native kinship preserved across split dwellings, no graph-only promotion',()=>{
 let root=loadHousehold(clone(newHousehold()));const p=add(root,1);const q=proposeResidentAdmission(p.root,p.id);assert.ok(q.ok,q.reason);root=q.root;
 root.population.linksByResident[p.id].dwellingId='dwelling_other';
 root.population.kinship=[{fromId:'alex',toId:p.id,type:'parent'}];
 const before=JSON.stringify(root),d=createPopulationDirectory(root);
 assert.equal(d.kinshipBetween('alex',p.id),'parent');assert.equal(d.get(p.id).status,'neighbor');assert.equal(JSON.stringify(root),before);
});

test('native archived profile projects as unhoused, keeps family but no old dwelling, remains blocked from fresh admission',()=>{
 let root=loadHousehold(clone(newHousehold()));const p=add(root,1);const admitted=proposeResidentAdmission(p.root,p.id);assert.ok(admitted.ok,admitted.reason);root=admitted.root;
 const profile=captureDormantLife(root,p.id);const active=createPopulationDirectory(root);const family=active.get(p.id).familyId;
 // Loader fixture only, not a production move-out transaction.
 const next=clone(root);delete next.population.residentsById[p.id];delete next.population.linksByResident[p.id];
 next.characterLibrary.profilesById[p.id]=profile;normalizeLibrarySchema(next.characterLibrary);
 const loaded=loadHousehold(next),before=JSON.stringify(loaded),d=createPopulationDirectory(loaded);
 assert.equal(loaded.characterLibrary.schema,3);assert.equal(d.get(p.id).status,'unhoused');assert.equal(d.get(p.id).familyId,family);assert.equal(d.get(p.id).dwellingId,null);assert.equal(d.get(p.id).hasLived,true);
 assert.equal(d.get(p.id).origin,'unknown');assert.ok(d.getFamilyResidents(family).includes(p.id));assert.ok(!d.getDwellingResidents(d.activeDwellingId).includes(p.id));assert.ok(!residentIdsForSimulation(loaded).includes(p.id));assert.ok(!d.referenceOnlyIds.includes(p.id));
 assert.equal(proposeResidentAdmission(loaded,p.id).reason,'archived-life-requires-lifecycle');assert.equal(proposeCharacterDeletion(loaded,p.id,loadHousehold).reason,'archived-life-requires-lifecycle');
 assert.equal(JSON.stringify(loaded),before);assert.equal(active.get(p.id).status,'resident');
 const other=add(loaded,2);assert.equal(other.root.characterLibrary.schema,3);assert.equal(createPopulationDirectory(other.root).get(other.id).status,'unassigned');
 assert.equal(createPopulationDirectory(other.root).get(p.id).status,'unhoused');
});
