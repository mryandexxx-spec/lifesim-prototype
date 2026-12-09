import test from 'node:test';
import assert from 'node:assert/strict';
import {furnitureSnapshotActor} from './furniture-snapshot-actor.mjs';
const actor=()=>({version:1,position:{x:1,z:2},action:{id:'paint',phase:'using',elapsed:8}});
test('furniture observer returns the exact native actor for City and original V1 without mutation',()=>{
 const a=actor(),m=actor(),c=actor();
 const v1={...a,otherSim:m,population:{schema:1,residentsById:{resident_3:{id:'resident_3',actor:c}}}};
 const city={kind:'independent-solo-household-candidate',people:{alex:{id:'alex',actor:a},mira:{id:'mira',actor:m},resident_3:{id:'resident_3',actor:c}}};
 for(const root of [v1,city]){
  const before=JSON.stringify(root);
  for(const id of ['alex','mira','resident_3'])assert.equal(furnitureSnapshotActor(root,id),root===v1&&id==='alex'?v1:id==='alex'?a:id==='mira'?m:c);
  assert.equal(JSON.stringify(root),before);assert.throws(()=>furnitureSnapshotActor(root,'resident_999'));
 }
});
test('malformed City discriminator/owner never falls back to populated V1 aliases',()=>{
 const a=actor();
 for(const root of [
  {kind:'independent-solo-household-candidate',version:1,people:{alex:{id:'alex',actor:a}}},
  {kind:'independent-solo-household-candidate',population:{},people:{alex:{id:'alex',actor:a}}},
  {kind:'independent-solo-household-candidate',people:{alex:{id:'mira',actor:a}}},
  {kind:'unknown',version:1,otherSim:a},
  {version:1,people:{},otherSim:a}
 ])assert.throws(()=>furnitureSnapshotActor(root,'alex'));
});
