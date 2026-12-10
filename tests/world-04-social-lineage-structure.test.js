import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {validateCompactOwnerCheckpointBytes} from '../src/independent-migration-stage.js';
import {assembleCityOwnerState,prepareCityOwnerMigration,verifyCityOwnerMigration,projectCityOwnerLayouts,restoreCityOwnerState,qualifyCity3OrdinarySocialPredecessor} from '../src/city/city3-owner-state.js';
import {prepareCity3CurrentEnvelope,parseCity3Envelope} from '../src/city/city3-envelope.js';
import {assertNativeSocialOriginFloor} from '../src/city/social-lineage.js';
import {newSocialGraph,applySocialEvent,restoreSocialGraph,setLifeStage} from '../src/social-graph.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {queueAddressedSocial} from '../src/resident-social-runtime.js';
import {citySocialLineageFixture,initialLineageSource,nativeSocialOracle,copy,ok,raw,hash,topology} from './world-04-social-lineage-fixture.mjs';

// Structural policy only. Graph issues below are actual native graph API
// outputs; they do NOT claim physical conversation or native LS callbacks.
const report={qualification:'STRUCTURAL_SOCIAL_LINEAGE_BANK_S1_ONLY',nativeTicks:0,graphIssues:0,fixtures:[],cases:[]};
const save=()=>{if(process.env.WORLD_L1B_S_RECEIPTS)writeFileSync(process.env.WORLD_L1B_S_RECEIPTS,JSON.stringify(report,null,2));};
const INPUT_SEAL={"highSourceHash":"489351ca257d687d812d4524d945ffd0555de9427dcf31149176222658c5c4eb","highCityStateHash":"d9c4f2872c4f5d31a2548e76d2cfd3d960ad9cea5119f3cedd11cef18ee46d23","owners":[{"lotId":"sage-cottage","inputHash":"379c9c5079b4e9502e8e91e425033096fe9938001e249519ff0563e9bbdbba7b"},{"lotId":"birch-court","inputHash":"b0616ad58b0f4ce86aad73e7a968260edc5cabe886b2b7a1c87adaf6d1314290"}],"initialSourceHash":"57fe04ba8ee321442b9fe81e39ddef168250480bd692e3b7c515c516acae7014","initialCityStateHash":"2ff05674eaf10151c3f5f78e3f4036eb85d4d0378b7511b963d628930181ec00"};
let f,initialSource;
const bytes=()=>JSON.stringify(f.cityState);
const project=layouts=>projectCityOwnerLayouts(f.selected,bytes(),layouts,topology);
const qualify=state=>qualifyCity3OrdinarySocialPredecessor(f.selected,JSON.stringify(state),topology);
function issue(owner,seed,type='gift.accepted'){
 const root=nativeSocialOracle(owner);root.socialGraph.nextSeq=seed;
 const receipt=applySocialEvent(root.socialGraph,{actorId:owner.ids[0],targetId:owner.ids[1],type,at:root.minutes,token:'cas-social:1'});
 assert.ok(receipt);assert.ok(++report.graphIssues<=12);
 const layout=snapshotIndependentHousehold(root);
 assert.deepEqual(ok(validateCompactOwnerCheckpointBytes(raw(layout),{topology,address:owner.address})).layout,layout);
 return layout;
}
before(async()=>{
 const hooks={after:fn=>after(fn)};
 f=await citySocialLineageFixture(hooks,{originCounter:100});
 report.fixtures.push({kind:'GENUINE_RESIDENCE_SYNTHETIC_ORIGIN_COUNTER_100',source:f.source,selected:f.selected,predecessor:f.predecessor,state:f.cityState,owners:f.owners});save();
 const initial=await initialLineageSource(hooks);initialSource=initial.selected;
 report.fixtures.push({kind:'GENUINE_ZERO_CAS_CITY2_INITIAL_ORIGIN',...initial});save();
 const current=JSON.parse(f.predecessor),selected=JSON.parse(f.selected),plain=JSON.parse(initial.selected);
 // Capture all actual inputs and fresh migration identities BEFORE any seal
 // assertion or graph issuance; envelope nonces are never normalized/pinned.
 report.inputSeal={highSourceHash:hash(f.source),highCityStateHash:hash(current.state),owners:f.owners.map(o=>({lotId:o.address.lotId,inputHash:o.inputHash})),initialSourceHash:hash(initial.source),initialCityStateHash:hash(plain.state)};
 report.metadata={current:current.meta,selected:selected.meta,plain:plain.meta};save();
 assert.deepEqual(report.inputSeal,INPUT_SEAL);
 assert.equal(current.meta.lineageId,selected.meta.lineageId);assert.equal(current.meta.epoch,selected.meta.epoch);
 assert.equal(current.meta.generation,7);assert.equal(selected.meta.generation,2);assert.equal(plain.meta.generation,1);
 assert.equal(JSON.parse(f.source).socialGraph.nextSeq,1);assert.equal(selected.state.systems.socialGraph.nextSeq,100);
 assert.equal(plain.state.systems.socialGraph.nextSeq,1);
});
after(()=>{f?.unchanged();save();});

test('WORLD-04 L1b S initial import stays closed while old single-history projection remains exact',()=>{
 const [a,b]=f.owners,ga=issue(a,100),gb=issue(b,101),overlap=issue(b,100);
 const neighbor=(owner,layout)=>({address:owner.address,bytes:raw(layout)});
 for(const pair of [[ga,gb],[ga,overlap]]){
  const r=assembleCityOwnerState(initialSource,topology,{neighbors:[neighbor(a,pair[0]),neighbor(b,pair[1])]});
  assert.equal(r.ok,false);assert.equal(r.reason,'city3-social-history-collision');
 }
 const seedOnly=copy(b.layout);seedOnly.shared.socialGraph.nextSeq=500;
 assert.equal(assembleCityOwnerState(initialSource,topology,{neighbors:[neighbor(a,ga),neighbor(b,seedOnly)]}).reason,'city3-social-history-collision');
 const old=ok(assembleCityOwnerState(initialSource,topology,{neighbors:[neighbor(a,ga),neighbor(b,b.layout)]}));
 const restored=ok(restoreCityOwnerState(initialSource,old.bytes,topology));
 assert.deepEqual(restored.layouts[a.address.householdId],ga);
 assert.deepEqual(ok(projectCityOwnerLayouts(initialSource,old.bytes,restored.layouts,topology)).state,old.state);
 const initial=ok(prepareCityOwnerMigration(initialSource,topology));
 assert.deepEqual(ok(verifyCityOwnerMigration(initialSource,initial.bytes,topology)).state,initial.state);
 report.cases.push({label:'initial-vs-old-single-history',state:old.state,initial:initial.state});save();
});

test('WORLD-04 L1b S canonical current graph cold inverse keeps two unique histories without granting previews',()=>{
 const layouts=copy(f.layouts),[a,b]=f.owners;
 layouts[a.address.householdId]=issue(a,100);layouts[b.address.householdId]=issue(b,101);
 const made=ok(project(layouts)),cold=ok(restoreCityOwnerState(f.selected,made.bytes,topology));
 assert.deepEqual(cold.layouts,layouts);assert.equal(made.state.systems.socialGraph.nextSeq,102);
 const eligibility=ok(qualify(made.state));assert.deepEqual(eligibility,{ok:true,originFloor:100,currentCounter:102});
 const encoded=ok(prepareCity3CurrentEnvelope(f.predecessor,made.bytes,topology));
 assert.deepEqual(ok(parseCity3Envelope(encoded.bytes,topology)).layouts,layouts);
 for(const data of [made,cold,copy(cold),eligibility,encoded,encoded.bytes]){
  const result=f.session.commitEconomy(data);assert.equal(result.ok,false);assert.equal(result.reason,'invalid-city3-command-preview');
 }
 f.unchanged();report.cases.push({label:'current-cold-not-authority',bytes:made.bytes,layouts,encoded:encoded.bytes});save();
});

test('WORLD-04 L1b S one-origin eligibility rejects below-floor native-valid history and cursor metadata',()=>{
 const owner=f.owners[0],hid=owner.address.householdId,controls=[];
 const oldReceipt=issue(owner,1);oldReceipt.shared.socialGraph.nextSeq=100;
 controls.push(['retained-receipt',oldReceipt]);
 const oldCounter=copy(owner.layout);oldCounter.shared.socialGraph.nextSeq=2;controls.push(['allocator',oldCounter]);
 for(const key of ['lifeStories','lifeChains']){
  const l=copy(owner.layout);l.shared.socialGraph.nextSeq=100;
  l.shared[key]=key==='lifeStories'?{schema:1,socialThrough:1,pending:[],completed:[]}:{schema:1,socialThrough:1,active:[],completed:[]};
  controls.push([key,l]);
 }
 const family=copy(owner.layout);family.shared.socialGraph.nextSeq=100;
 family.shared.familyPlans={schema:1,nextId:1,lastSocialSeq:1,nextMealSeq:1,mealTracks:[],plans:[],history:[],traditions:[]};
 controls.push(['family-cursor',family]);
 const annotation=issue(owner,100,'talk');
 Object.values(annotation.shared.socialGraph.pairs)[0].events[0].reputationProof=['gossip.rep.'+owner.ids[1]+'.1.gift.accepted'];
 controls.push(['annotation-only',annotation]);
 for(const [label,layout] of controls){
  const layouts={...f.layouts,[hid]:layout},made=ok(project(layouts));
  assert.deepEqual(ok(restoreCityOwnerState(f.selected,made.bytes,topology)).layouts,layouts);
  const result=qualify(made.state);assert.equal(result.ok,false,label);assert.equal(result.reason,'city3-social-origin-floor',label);
  report.cases.push({label:'below-floor-'+label,bytes:made.bytes,result});save();
 }
 // An annotation with an in-range origin remains valid metadata. This is
 // not proof of an actual gossip exchange or historical authentication.
 annotation.shared.socialGraph.pairs[Object.keys(annotation.shared.socialGraph.pairs)[0]].events[0].reputationProof=[
  'gossip.rep.'+owner.ids[1]+'.100.gift.accepted','family.fulfilled','achievement.artwork'];
 const good=ok(project({...f.layouts,[hid]:annotation}));ok(qualify(good.state));
 ok(qualify(f.cityState));f.unchanged();
});

test('WORLD-04 L1b S retained receipt collisions fail before canonical adoption',()=>{
 const [a,b]=f.owners,layouts=copy(f.layouts);
 layouts[a.address.householdId]=issue(a,100);layouts[b.address.householdId]=issue(b,100);
 const result=project(layouts);assert.equal(result.ok,false);assert.equal(result.reason,'city3-social-receipt-collision');
 f.unchanged();report.cases.push({label:'retained-collision',result});save();
});

test('WORLD-04 L1b S native social reference names and local task numbers are separate from receipt identities',()=>{
 const ids=['seq','causeSeq','lastSeq'],g=newSocialGraph(ids);for(const id of ids)setLifeStage(g,id,'adult');g.nextSeq=100;
 assert.ok(applySocialEvent(g,{actorId:ids[0],targetId:ids[1],type:'talk',at:480}));assert.ok(++report.graphIssues<=12);
 assert.deepEqual(restoreSocialGraph(copy(g),ids,null,{now:480,allowed:ids}),g);
 assertNativeSocialOriginFloor({shared:{socialGraph:g}},100);
 const owner=f.owners[0],root=nativeSocialOracle(owner);root.socialGraph.nextSeq=100;
 const task=queueAddressedSocial(root,...owner.ids,'talk');assert.equal(task.seq,1);
 const queued=snapshotIndependentHousehold(root);
 assert.deepEqual(ok(validateCompactOwnerCheckpointBytes(raw(queued),{topology,address:owner.address})).layout,queued);
 assertNativeSocialOriginFloor(queued,100);
 report.cases.push({label:'native-reference-name-and-local-token',graph:g,queued});save();
});
