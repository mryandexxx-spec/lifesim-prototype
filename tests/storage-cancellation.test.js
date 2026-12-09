import test from 'node:test';
import assert from 'node:assert/strict';
import {storageExitElapsed,storageInspectionState} from '../src/storage-contact.mjs';
test('safe exit preserves actual part/hand timing across every entry phase without rewinding or adding save fields',()=>{
 for(const [id,duration,capability] of [['dresser',16,'storage.inspect'],['wardrobe',22,'clothing.organize']]){
  const profile={contactCycle:'storage.contact.v1',capability,parts:[{handles:[{status:'grasp-preview'}]}]};
  for(let i=0;i<10000;i++){
   const action={id,phase:'using',targetInstanceId:'owned',elapsed:duration*i/10000},before=structuredClone(action);
   const exit=storageExitElapsed(action,'owned',profile),old=storageInspectionState(action,'owned',profile);
   assert.deepEqual(action,before);assert.ok(exit>=action.elapsed&&exit<duration);
   const next={...action,elapsed:exit},state=storageInspectionState(next,'owned',profile);
   assert.ok(['closing','release'].includes(state.phase));
   assert.ok(Math.abs(old.amount-state.amount)<1e-10&&Math.abs(old.reachWeight-state.reachWeight)<1e-10);
   assert.equal(storageExitElapsed(next,'owned',profile),exit);
  }
  assert.equal(storageExitElapsed({id,phase:'walking',targetInstanceId:'owned',elapsed:0},'owned',profile),null);
  assert.equal(storageExitElapsed({id,phase:'using',targetInstanceId:'other',elapsed:3},'owned',profile),null);
  assert.equal(storageExitElapsed({id,phase:'using',targetInstanceId:'owned',elapsed:3},'owned',{...profile,parts:[]}),null);
 }
});
