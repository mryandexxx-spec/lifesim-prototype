import test from 'node:test';
import assert from 'node:assert/strict';
import {boundFixture,copy,ok,admitSocial} from './world-02-disjoint-sessions-fixture.mjs';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {snapshotIndependentHousehold,activeResidenceIds} from '../src/resident-registry.js';
import {tickIndependentSoloHousehold} from '../src/resident-activity-runtime.js';
import {loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {startPhoneCall} from '../src/phone-calls.js';
import {writeV1Save} from '../src/qsk-09-save-safety.js';
for(const order of ['social-first','phone-first','social-only','phone-only']){
 test('native bound sessions exact write/reload/continuation '+order,()=>{
  const {s,st,source,root}=boundFixture(order);
  const call=root.phoneCalls.active,social=root.additionalSocial,seq=root.socialGraph.nextSeq;
  const before=snapshotIndependentHousehold(root);
  st.arm('none');ok(s.write());assert.equal(st.writes(),1);
  assert.equal(root.phoneCalls.active,call);assert.equal(root.additionalSocial,social);
  assert.equal(st.getItem('v1'),source);
  const reopened=openIndependentStorageSession(st,'v1','bound');assert.equal(reopened.status,'ready',reopened.reason);
  const restored=reopened.root;assert.deepEqual(snapshotIndependentHousehold(restored),before);
  let finished=false;
  for(let i=0;i<60;i++){
   assert.equal(tickIndependentSoloHousehold(root,1),true);assert.equal(tickIndependentSoloHousehold(restored,1),true);
   assert.deepEqual(snapshotIndependentHousehold(restored),snapshotIndependentHousehold(root));
   if(!root.additionalSocial&&!root.phoneCalls.active){finished=true;break;}
  }
  assert.ok(finished);if(call)assert.equal(root.phoneCalls.receipts.filter(r=>r.id===call.id).length,1);
  assert.equal(root.socialGraph.nextSeq,seq+Number(Boolean(call))+Number(Boolean(social)));
  st.arm('none');ok(reopened.write());assert.equal(st.writes(),1);
  const again=openIndependentStorageSession(st,'v1','bound');assert.equal(again.status,'ready',again.reason);
  assert.deepEqual(snapshotIndependentHousehold(again.root),snapshotIndependentHousehold(restored));
 });
}
test('strict simultaneous checkpoint rejects overlap, duplicate, foreign, malformed and replayed session',()=>{
 const {root,st}=boundFixture();const raw=ok(prepareIndependentCheckpointWrite(root)).bytes;
 const prior=st.getItem('bound'),before=copy(root);
 const [a,b,c,d]=activeResidenceIds(root);
 for(const mutate of [
  s=>s.phoneCalls.active.to=c,s=>s.phoneCalls.active.to=a,s=>s.phoneCalls.active.to='resident_999',
  s=>s.additionalSocial.partner=b,s=>s.additionalSocial.partner=c,s=>s.additionalSocial.initiator='resident_999',
  s=>s.phoneCalls.active.endAt++,s=>s.additionalSocial.seq=s.actionQueues.nextSeq,
  s=>s.phoneCalls.receipts.push({id:s.phoneCalls.active.id,from:a,to:b,at:s.phoneCalls.active.startedAt}),
  s=>s.socialAction={initiator:a,partner:b}
 ]){
  const envelope=JSON.parse(raw);mutate(envelope.layout.shared);
  assert.equal(restoreIndependentCheckpointBytes(JSON.stringify(envelope)).ok,false);
 }
 assert.deepEqual(copy(root),before);assert.equal(st.getItem('bound'),prior);
});
for(const fault of ['quota','after-throw']){
 test('both sessions preserve native save failure semantics '+fault,()=>{
  const {s,st,source,root}=boundFixture();const prior=st.getItem('bound'),before=copy(root);
  st.arm(fault);const result=s.write();assert.equal(result.ok,false);assert.equal(st.writes(),1);
  assert.deepEqual(copy(root),before);assert.equal(st.getItem('v1'),source);
  if(fault==='quota'){assert.equal(result.reason,'quota');assert.equal(s.locked,false);assert.equal(st.getItem('bound'),prior);st.arm('none');ok(s.write());assert.equal(st.writes(),1);}
  else{assert.equal(result.reason,'uncertain-write');assert.equal(s.locked,true);assert.equal(s.uncertain,true);st.arm('none');assert.equal(s.write().ok,false);assert.equal(st.writes(),0);}
  const reopened=openIndependentStorageSession(st,'v1','bound');assert.equal(reopened.status,'ready',reopened.reason);
  assert.deepEqual(snapshotIndependentHousehold(reopened.root),snapshotIndependentHousehold(root));
 });
}
test('V1 native writer and loader preserve simultaneous sessions',()=>{
 const root=withPopulation();setHouseholdAutonomy(root,false);root.paused=false;
 admitSocial(root,'resident_3','resident_4',['alex','mira']);ok(startPhoneCall(root,'alex','mira'));
 let bytes=JSON.stringify(root);const st={getItem:()=>bytes,setItem:(k,v)=>{bytes=v;}};
 ok(writeV1Save(st,'v1',root));const restored=loadHousehold(JSON.parse(bytes));
 assert.deepEqual(restored.additionalSocial,root.additionalSocial);assert.deepEqual(restored.phoneCalls,root.phoneCalls);
});
