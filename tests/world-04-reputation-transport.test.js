import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {reputationTransportFixture} from './world-04-reputation-transport-fixture.mjs';
import {copy,hash,ok,topology} from './world-04-social-lineage-fixture.mjs';
import {restoreCityOwnerState,projectCityOwnerLayouts,qualifyCity3OrdinarySocialPredecessor} from '../src/city/city3-owner-state.js';
import {parseCity3Envelope,prepareCity3CurrentEnvelope} from '../src/city/city3-envelope.js';
import {restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {residentHistoryIds} from '../src/resident-history-ids.js';
import {registerPerson,setLifeStage,applySocialEvent} from '../src/social-graph.js';
import {assertCanonicalSocialGraph} from '../src/city/social-graph-inverse.js';
const INPUT_SEAL={"sourceHash":"8cd5e27c8690d8c3b379b9c200d1c97b009e35b7d3414d4788980cd28b487c80","selectedStateHash":"ee40dab196b38f1ae6e4a6370b37edc5c1e2edd01c232ba176bd55af985fdcf4","currentStateHash":"cc20644fc27b595e4cf911b69f0b0eed0849136a0a29a235a33baedc754cf8d2","originLayoutHash":"4915221f60d34e3ebcadb97ef7b2d9534f1ec337faecc4853ae784542eb5e8ee","neighborLayoutHash":"f98ddcc880ea5337b6f9f3c5f4dd3f4290df4b4bdba49a10f039d0c8958c0ef3"};
const report={qualification:'GENUINE_ORIGIN_REPUTATION_TRANSPORT_ONLY',nativeTicks:0,graphIssues:0,cases:[]};
const save=()=>{if(process.env.WORLD_L1B_S2B_RECEIPTS)writeFileSync(process.env.WORLD_L1B_S2B_RECEIPTS,JSON.stringify(report,null,2));};
const packet={stages:[],operations:[]},cleanup=[];let f;
const origin=topology.mapping.householdId;
const previous=()=>JSON.stringify(f.state);
function run(label,body){try{body();save();}catch(e){report.failure??={stage:label,message:e.message};save();throw e;}}
before(async()=>{
 report.packet=packet;
 try{
  f=await reputationTransportFixture({after:fn=>cleanup.push(fn)},packet);
  const selected=JSON.parse(f.selected),current=JSON.parse(f.predecessor);
  report.graphIssues=packet.operations.filter(o=>o.stage==='graph-issue').length;
  report.inputSeal={sourceHash:hash(f.source),selectedStateHash:hash(selected.state),currentStateHash:hash(f.state),
   originLayoutHash:hash(f.layouts[origin]),neighborLayoutHash:hash(f.layouts[f.address.householdId])};
  report.metadata={selected:selected.meta,current:current.meta};save();
  assert.deepEqual(report.inputSeal,INPUT_SEAL);assert.equal(report.graphIssues,3);
  assert.equal(selected.meta.generation,1);assert.equal(current.meta.generation,3);
  assert.equal(current.meta.lineageId,selected.meta.lineageId);assert.equal(current.meta.epoch,selected.meta.epoch);
  assert.equal(JSON.parse(f.source).socialGraph.nextSeq,1);assert.equal(selected.state.systems.socialGraph.nextSeq,4);
  assert.equal(selected.recovery.kind,'native-bound');assert.equal(current.recovery.bytes,f.selected);
 }catch(e){report.failure??={stage:'genuine-fixture-input',message:e.message};save();throw e;}
});
after(()=>{try{f?.unchanged();f?.session.retire();save();}finally{for(const fn of cleanup.reverse())fn();}});

function exactReputation(g){
 assert.deepEqual(g.reputation,{schema:1,byPair:{
  '["mira","alex"]':[[1,480,'gift.accepted']],
  '["alex","mira"]':[[3,480,'gift.accepted']],
  '["resident_3","alex"]':[[1,480,'gift.accepted','mira','mira',2,480]]
 }});
 const receipts=Object.values(g.pairs).flatMap(p=>p.events).sort((a,b)=>a.seq-b.seq);
 assert.deepEqual(receipts.map(e=>[e.seq,e.type,e.actorId,e.targetId]),[
  [1,'gift.accepted','alex','mira'],[2,'conversation.talk','mira','resident_3'],[3,'gift.accepted','mira','alex']]);
 assert.deepEqual(receipts[1].reputationProof,['gossip.rep.alex.1.gift.accepted']);
}
test('WORLD-04 S2b genuine unhoused history keeps directional direct and reported evidence through all-owner cold inverse',()=>run('whole-native-cold',()=>{
 assert.equal(f.session.verify(),true);
 const read=ok(restoreCityOwnerState(f.selected,previous(),topology));assert.deepEqual(read.layouts,f.layouts);assert.deepEqual(read.state,f.state);
 exactReputation(read.layouts[origin].shared.socialGraph);exactReputation(read.state.systems.socialGraph);
 assert.equal(read.layouts[f.address.householdId].shared.socialGraph.reputation,undefined);
 assert.equal(read.state.people.resident_3.clock.kind,'frozen');assert.equal(read.state.registry.linksByResident.resident_3.dwellingId,null);
 assert.deepEqual(read.layouts[origin].people.resident_3,packet.unhoused.people.resident_3);
 assert.deepEqual(read.layouts[origin].runtimeClockByResident.resident_3,packet.unhoused.runtimeClockByResident.resident_3);
 const expected=copy(packet.selectedLayout);delete expected.shared.characterLibrary.profilesById.resident_4;
 assert.deepEqual(read.layouts[origin],expected);
 assert.deepEqual(read.state.registry.characterLibrary.profilesById.resident_5,JSON.parse(f.source).characterLibrary.profilesById.resident_5);
 assert.deepEqual(packet.nativeHistoryIds,['alex','mira','resident_3']);
 assert.deepEqual(packet.preparationStorage.calls.map(x=>x.key),Array(7).fill(f.options.key));
 report.cases.push({label:'genuine-whole-native-cold',state:read.state,layouts:read.layouts});f.unchanged();
}));

test('WORLD-04 S2b current encoding preserves old origin proofs under a disclosed allocator-only continuation',()=>run('current-envelope',()=>{
 assert.deepEqual(ok(qualifyCity3OrdinarySocialPredecessor(f.selected,previous(),topology)),{ok:true,originFloor:4,currentCounter:4});
 const layouts=copy(f.layouts);layouts[origin].shared.socialGraph.nextSeq=5;
 const made=ok(projectCityOwnerLayouts(f.selected,previous(),layouts,topology));assert.deepEqual(made.layouts,layouts);
 assert.deepEqual(ok(qualifyCity3OrdinarySocialPredecessor(f.selected,made.bytes,topology)),{ok:true,originFloor:4,currentCounter:5});
 const encoded=ok(prepareCity3CurrentEnvelope(f.predecessor,made.bytes,topology));assert.equal(encoded.changed,true);
 const cold=ok(parseCity3Envelope(encoded.bytes,topology));assert.deepEqual(cold.layouts,layouts);assert.deepEqual(cold.envelope.state,made.state);
 assert.equal(cold.envelope.meta.generation,4);assert.equal(cold.envelope.recovery.bytes,f.selected);assert.equal(cold.source,f.source);
 exactReputation(cold.layouts[origin].shared.socialGraph);exactReputation(cold.envelope.state.systems.socialGraph);
 assert.deepEqual(cold.layouts[origin].people.resident_3,f.layouts[origin].people.resident_3);
 report.cases.push({label:'allocator-only-pure-encoding',bytes:encoded.bytes,layouts:cold.layouts,scope:'Pure structural data, not a native allocation or write preview'});f.unchanged();
}));

test('WORLD-04 S2b native dictionary order changes preserve report meaning and optional neighbor absence',()=>run('dictionary-order',()=>{
 const layouts=copy(f.layouts),g=layouts[origin].shared.socialGraph;
 g.pairs=Object.fromEntries(Object.entries(g.pairs).reverse());g.reputation.byPair=Object.fromEntries(Object.entries(g.reputation.byPair).reverse());
 const made=ok(projectCityOwnerLayouts(f.selected,previous(),layouts,topology));assert.deepEqual(made.layouts,f.layouts);
 const encoded=ok(prepareCity3CurrentEnvelope(f.predecessor,made.bytes,topology)),cold=ok(parseCity3Envelope(encoded.bytes,topology));
 assert.deepEqual(cold.layouts,f.layouts);assert.equal(cold.envelope.recovery.bytes,f.selected);exactReputation(cold.envelope.state.systems.socialGraph);
 assert.equal(cold.layouts[f.address.householdId].shared.socialGraph.reputation,undefined);
 report.cases.push({label:'whole-dictionary-order',bytes:encoded.bytes,layouts:cold.layouts,encodedChanged:encoded.changed});f.unchanged();
}));

test('WORLD-04 S2b waiting and graph-only impressions fail the local native inverse before city composition',()=>run('visibility-refusals',()=>{
 const attempts=[];
 for(const id of ['resident_5','reference_only']){
  const initial=JSON.stringify({kind:'mob-independent-checkpoint',schema:2,layout:f.layouts[origin]});
  const root=ok(restoreIndependentCheckpointBytes(initial,{spatial:topology.spatial})).root;
  assert.deepEqual(snapshotIndependentHousehold(root),f.layouts[origin]);
  assert.equal(registerPerson(root.socialGraph,id),true);assert.equal(setLifeStage(root.socialGraph,id,'adult'),true);
  const event={actorId:'alex',targetId:id,type:'gift.accepted',at:root.minutes},receipt=applySocialEvent(root.socialGraph,event);report.graphIssues++;
  const layout=snapshotIndependentHousehold(root),known=residentHistoryIds(root);
  const attempt={id,event,receipt:copy(receipt),layout,known};attempts.push(attempt);report.visibilityAttempts=attempts;save();
  assert.ok(receipt);assert.equal(receipt.seq,4);assert.equal(known.includes(id),false);assert.equal(known.includes('resident_3'),true);
  // This counterfactual broad graph scope is NOT household admission. The
  // actual native-known set rejects the new viewer's impression.
  assertCanonicalSocialGraph(layout.shared.socialGraph,480,layout.shared.socialGraph.persons);
  assert.throws(()=>assertCanonicalSocialGraph(layout.shared.socialGraph,480,known),/city3-social-combined-inverse/);
  const local=restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:2,layout}),{spatial:topology.spatial});
  attempt.local={ok:local.ok,reason:local.reason};save();assert.equal(local.ok,false);assert.equal(local.reason,'checkpoint-invalid-socialGraph');
  const refused=projectCityOwnerLayouts(f.selected,previous(),{...f.layouts,[origin]:layout},topology);attempt.city=refused;save();
  assert.equal(refused.ok,false);assert.equal(refused.reason,'checkpoint-invalid-socialGraph');f.unchanged();
 }
 assert.equal(report.graphIssues,5);report.cases.push({label:'local-native-known-scope',attempts,scope:'Both household negatives reject LOCALLY; no claim they reached combined composition'});
}));
