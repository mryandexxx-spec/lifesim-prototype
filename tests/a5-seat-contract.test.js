import test from 'node:test';
import assert from 'node:assert/strict';
import {seatPhase,nativeSeatContact,SEAT_CLIPS,supportCandidates} from '../src/a5-seat-contract.mjs';
const seat={contact:{x:1,y:.6,z:2},front:{x:1,y:.6,z:3},floorY:0,yaw:90};
test('real game elapsed selects sit, hold, rise; no visual clock',()=>{
 assert.deepEqual(seatPhase(0,42),{clip:SEAT_CLIPS.sit,fraction:0,weight:0});
 assert.deepEqual(seatPhase(3,42),{clip:SEAT_CLIPS.hold,fraction:.5,weight:1});
 assert.deepEqual(seatPhase(40.5,42),{clip:SEAT_CLIPS.rise,fraction:.5,weight:.5});
 assert.equal(seatPhase(42,42).weight,0);for(const x of [-1,43,NaN])assert.equal(seatPhase(x,42),null);
});
test('native using action and real furniture only; no simulation mutation',()=>{
 const a={id:'seat',phase:'using',elapsed:10,targetInstanceId:'shop-chair-1'},before=JSON.stringify(a);let target=null;
 assert.deepEqual(nativeSeatContact(a,id=>{target=id;return seat},()=>42),{targetId:a.targetInstanceId,seat,elapsed:10,duration:42});
 assert.equal(target,a.targetInstanceId);assert.equal(JSON.stringify(a),before);
 for(const patch of [{phase:'walking'},{id:'bed'},{targetInstanceId:null},{elapsed:NaN}])assert.equal(nativeSeatContact({...a,...patch},()=>seat,()=>42),null);
 assert.equal(nativeSeatContact(a,()=>null,()=>42),null);
});
test('G2 support envelope remains bounded',()=>{
 for(const span of [-.1,0,.2,.3,.9]){const {limit,candidates}=supportCandidates(span);assert.equal(candidates[0],0);assert.ok(limit<=.12&&candidates.every(x=>x<=limit+1e-8));}
 assert.ok(supportCandidates(.3).candidates.some(x=>Math.abs(x-.06)<1e-8));
});
