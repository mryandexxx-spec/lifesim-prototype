/** WORLD-02 C: frozen native corpus, real command/session APIs, finite C-F01..12. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {SOURCE_KEY,BOUND_KEY,copy,ok,sha256,fixture,catalogFixture,historical,historicalText,
 loadVerifiedCorpus,mutationSeal,memory,lockProvider} from './world-02-c-storage-fixture.mjs';

// No candidate modules are imported until the sealed baseline corpus is verified.
const corpus=loadVerifiedCorpus();
const [city,transport,native,registry,household,activity,topology,owners,economy,market,catalog,finance,outdoor,poolEditor]=await Promise.all([
 import('../src/city/persisted-state.js'),import('../src/city/persistence-session.js'),
 import('../src/independent-migration-stage.js'),import('../src/resident-registry.js'),
 import('../src/household.js'),import('../src/resident-activity-runtime.js'),
 import('../src/city/live-owner-read.js'),import('../src/city/native-effect-owner.js'),
 import('../src/city/economy-owner.js'),import('../src/marketplace-home.js'),import('../src/city/catalog.js'),import('../src/finance-ledger.js'),
 import('../src/outdoor-proposals.js'),import('../src/pool-editor.js')
]);
const top=ok(topology.createLegacyLocalOwnerTopology());
const options=(lease,selected=top)=>({allowPortableBackup:true,lease,catalog:selected.catalog,mapping:selected.mapping});
const snap=root=>registry.snapshotIndependentHousehold(root);
const equalNative=(root,expected,message)=>assert.deepEqual(snap(root),expected,message);
const sourcePair=f=>({source:f.pair.source,bound:f.pair.bound});
const strings=value=>typeof value==='string'?[value]:Array.isArray(value)?value.flatMap(strings):value&&typeof value==='object'?Object.values(value).flatMap(strings):[];
const noWrite=(st,before)=>{assert.deepEqual(st.pair(),before);assert.equal(st.boundWrites(),0);assert.equal(st.sourceWrites(),0);};
const refused=result=>{assert.equal(result?.ok,false);assert.equal(typeof result.reason,'string');return result;};

async function context(t,id,selected=top,storage=null){
 const f=fixture(id),st=storage??memory(f.pair),locks=lockProvider();
 const granted=await transport.acquireSaveLease(locks,BOUND_KEY);
 const lease=granted.lease;assert.ok(lease,'actual branded exclusive lease');assert.equal(transport.saveLeaseHeld(lease),true);
 assert.equal(locks.requests[0].name,'lifesim:'+BOUND_KEY);
 t.after(()=>transport.releaseSaveLease(lease));
 let root,newGameSeed;
 if(st.pair().source===null&&st.pair().bound===null){const seed=transport.createCityNewGameSeed('2026-11-21');root=seed.root;newGameSeed=seed.seed;}
 else{
  const s=native.openIndependentStorageSession(st,SOURCE_KEY,BOUND_KEY,{allowPortableBackup:true});
  assert.equal(s.status,'ready',s.reason);root=s.root;
 }
 const capture=()=>ok(transport.captureCityMigration(st,{sourceKey:SOURCE_KEY,key:BOUND_KEY,lease,catalog:selected.catalog,mapping:selected.mapping,expectedRuntimeRoot:root,newGameSeed})).capture;
 return {f,st,locks,lease,root,newGameSeed,top:selected,capture};
}
function prepare(c){return ok(transport.prepareCityMigration(c.capture())).proposal;}
function commit(c,proposal=prepare(c)){return transport.commitCityMigration(proposal,{expectedRuntimeRoot:c.root});}
function readCity(c){
 const raw=c.st.pair().bound,read=ok(city.parseCityEnvelope(raw,c.top.catalog,c.top.mapping));
 assert.equal(ok(city.readCitySourceFence(read.envelope)).source,c.st.pair().source);
 return read;
}
function session(c){
 const s=native.openIndependentStorageSession(c.st,SOURCE_KEY,BOUND_KEY,options(c.lease,c.top));
 assert.equal(s.status,'ready',s.reason);assert.equal(s.format,'city');return s;
}
async function activated(t,id='V1_2',selected=top){
 const c=await context(t,id,selected),before=c.st.pair();
 const proposal=prepare(c);noWrite(c.st,before);
 const result=ok(commit(c,proposal));assert.equal(result.writeState,'confirmed');assert.equal(result.reloadRequired,true);
 assert.equal(c.st.boundWrites(),1);assert.equal(c.st.sourceWrites(),0);assert.equal(c.st.pair().source,before.source);
 equalNative(readCity(c).root,c.f.expected,id+' exact baseline native inverse');
 c.st.arm();return {...c,s:session(c)};
}
function orderCommand(root){
 const item=market.homeMarketListing().filter(x=>x.price<=root.shop.credits).sort((a,b)=>a.price-b.price)[0];
 assert.ok(item);return {type:'home',itemId:item.itemId};
}
function checkoutIntent(root,selected=top){
 const owner=owners.captureNativeEffectOwner(root,selected);
 return economy.captureEconomyIntent(root,activity.residentIdsForSimulation(root).at(-1),selected.mapping,orderCommand(root),owner);
}
function exactSlice(source,start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,'pinned historical source anchors');
 const text=source.slice(a,b);console.log(JSON.stringify({kind:'world-02-c-historical-slice',sha256:sha256(text)}));return text;
}
async function preMobWriter(){
 const text=exactSlice(historicalText('pre-mob','src/game.js'),'function save(silent = false) {','// GC-04/09: do not retrofit');
 assert.ok(text.includes('writeV1Save(localStorage,SAVE_KEY,game)'));
 const qsk=await historical('pre-mob','src/qsk-09-save-safety.js');
 const call=new Function('localStorage','SAVE_KEY','game','writeV1Save',
  'let saveStorageLocked=false,saveFailureNotified=false,savedBiographyKeys=new Set();'+
  'const canWriteGameSave=()=>true,toast=()=>{},biographyFactKeys=()=>[],BIOGRAPHY_DEFINITIONS={};'+text+'return save(true);');
 return (storage,raw)=>call(storage,SOURCE_KEY,JSON.parse(raw),qsk.writeV1Save);
}
async function guardedHistoricalWriter(id){
 const text=exactSlice(historicalText(id,'src/game.js'),'function writeGameCandidate(','function verifyIndependentStorage(){');
 assert.ok(text.includes('registry-active-in-another-tab'));
 const qsk=await historical(id,'src/qsk-09-save-safety.js');
 const call=new Function('localStorage','SAVE_KEY','registryReleaseKey','game','writeV1Save',
  'let saveStorageLocked=false,careerApplicationWriting=false,queueEditWriting=false;'+
  'const mobR4QA=false,canWriteGameSave=()=>true,markOwnerStorageLocked=()=>{saveStorageLocked=true;};'+
  text+'return writeGameCandidate(game);');
 return (storage,raw)=>call(storage,SOURCE_KEY,BOUND_KEY,JSON.parse(raw),qsk.writeV1Save);
}

test('C-F01 exact currently selected authority, including portable foreign/reset, all thirteen fixed inputs and data-only D2/D3',async t=>{
 for(const id of corpus.manifest.fixtureIds){
  const c=await activated(t,id),decoded=readCity(c);
  const recovery=ok(city.nativeRecoveryMaterial(decoded.envelope.recovery));
  if(id!=='EMPTY'){
   assert.equal(decoded.envelope.recovery.bytes,c.f.pair.bound??c.f.pair.source,'exact selected pre-cutover bytes');
   assert.equal(recovery.source,c.f.pair.source);
  }
  assert.equal(decoded.envelope.meta.generation,1);
  assert.match(decoded.envelope.meta.lineageId,/^[0-9a-f]{32}$/);assert.match(decoded.envelope.meta.epoch,/^[0-9a-f]{32}$/);
  if(['BFOREIGN','BRESET'].includes(id)){
   const old=ok(native.prepareIndependentCheckpointMigration(c.f.pair.source)).root;
   assert.notDeepEqual(snap(old),c.f.expected,'negative V1 fallback has different actual state');
   equalNative(c.s.root,c.f.expected);
  }
 }
 for(const [name,id] of [['D2','V1_4'],['D3','BCAS']]){
  const data=catalogFixture(name),selected={ok:true,catalog:ok(catalog.createCityCatalog(data.catalog)).catalog,mapping:data.mapping};
  const c=await activated(t,id,selected);
  assert.equal(readCity(c).envelope.binding.mapping.lotId,data.mapping.lotId);
  equalNative(c.s.root,c.f.expected,'arbitrary catalog never readdresses local native state');
 }
});

test('C-F02 capture/session provenance rejects valid foreign root, changed authority, copied and forged proposals before write',async t=>{
 const c=await context(t,'BFOREIGN'),proposal=prepare(c),before=c.st.pair();
 const other=ok(native.restoreIndependentCheckpointBytes(fixture('BRESET').checkpoint)).root;
 refused(transport.commitCityMigration(proposal,{expectedRuntimeRoot:other}));noWrite(c.st,before);
 refused(transport.commitCityMigration({...proposal},{expectedRuntimeRoot:c.root}));noWrite(c.st,before);
 refused(transport.prepareCityMigration({...c.capture()}));noWrite(c.st,before);
 const forged=copy(ok(city.createCityBinding(top.catalog,top.mapping)).binding);
 refused(transport.commitCityMigration({root:other,binding:forged,checkpoint:fixture('BRESET').checkpoint},{expectedRuntimeRoot:c.root}));noWrite(c.st,before);
 const once=await context(t,'V1_3'),capturedOnce=once.capture();
 ok(transport.prepareCityMigration(capturedOnce));refused(transport.prepareCityMigration(capturedOnce));assert.equal(once.st.boundWrites(),0);
 const drift=await context(t,'BFOREIGN'),pending=prepare(drift),replacement=fixture('BRESET').pair;
 drift.st.values.set(SOURCE_KEY,replacement.source);drift.st.values.set(BOUND_KEY,replacement.bound);
 const changed=drift.st.pair();refused(commit(drift,pending));noWrite(drift.st,changed);
});

test('C-F03 canonical owner/root/session/catalog/mapping refusal does not execute or write caller-selected valid state',async t=>{
 for(const id of ['BCAS','V1_3']){
  const c=await activated(t,id),root=c.s.root,before=c.st.pair(),beforeNative=copy(snap(root));
  assert.equal(Object.hasOwn(root,'version'),false,'city adapter is not a fabricated V1 root');
  assert.ok(poolEditor.poolEditorSnapshot(root),'actual branded city root is admitted by pool editor');
  const clone={...root};
  assert.equal(poolEditor.poolEditorSnapshot(clone),null,'unbranded spread cannot claim the native editor context');
  let chosen=null;
  search:for(let x=15;x<=23;x+=2)for(let z=-9;z<=9;z+=2){
   const intent={operation:'place',itemId:'garden.flower.calendula',pose:{x,z,yaw:0}};
   const candidate=outdoor.previewOutdoorFeatureEdit(root,intent);
   if(candidate.ok){chosen=intent;break search;}
  }
  assert.ok(chosen,'actual native editor finds a valid flower pose');
  assert.equal(refused(outdoor.previewOutdoorFeatureEdit(clone,chosen)).reason,'invalid-state');
  const resident=registry.activeResidentEntries(root).find(([who])=>!['alex','mira'].includes(who));
  assert.ok(resident,'genuine active CAS resident beyond the two original IDs');
  const actor=resident[1],position=actor.position;
  try{
   actor.position={x:chosen.pose.x,z:chosen.pose.z};
   assert.equal(refused(outdoor.previewOutdoorFeatureEdit(root,chosen)).reason,'resident-blocked',
    'native editor includes the active CAS resident when testing placement');
  }finally{actor.position=position;}
  equalNative(root,beforeNative,'pure editor checks leave the full native state unchanged');
  noWrite(c.st,before);
 }
 {
  const c=await activated(t,'V1_3'),foreign=ok(native.restoreIndependentCheckpointBytes(fixture('V1_4').checkpoint)).root;
  const before=c.st.pair(),prior=JSON.stringify(snap(c.s.root));
  refused(c.s.checkoutEconomy(foreign,checkoutIntent(foreign),top.mapping));
  noWrite(c.st,before);assert.equal(JSON.stringify(snap(c.s.root)),prior);
 }
 {
  const c=await activated(t,'V1_3'),intent=checkoutIntent(c.s.root),root=c.s.root;
  root.shop={...root.shop,credits:root.shop.credits-1};
  const before=c.st.pair(),snapshot=copy(snap(root));refused(c.s.checkoutEconomy(root,intent,top.mapping));
  noWrite(c.st,before);equalNative(root,snapshot);
 }
 {
  const c=await activated(t,'V1_3'),foreignTop={ok:true,catalog:top.catalog,mapping:{...top.mapping,householdId:'foreign-wallet-owner'}};
  const before=c.st.pair(),snapshot=copy(snap(c.s.root));
  refused(c.s.checkoutEconomy(c.s.root,checkoutIntent(c.s.root,foreignTop),foreignTop.mapping));
  noWrite(c.st,before);equalNative(c.s.root,snapshot);
 }
 {
  const c=await activated(t,'V1_3'),before=c.st.pair(),prior=copy(snap(c.s.root));
  const callerChosen={...c.s.root,shop:{...c.s.root.shop,credits:c.s.root.shop.credits+1}};
  refused(c.s.writeSharedEdit(c.s.root,callerChosen));
  noWrite(c.st,before);equalNative(c.s.root,prior,'arbitrary valid detached wallet is not a trusted editor command');
 }
 {
  const c=await activated(t,'V1_2'),raw=c.st.pair().bound;
  const changed=copy(ok(catalog.catalogSnapshot(top.catalog)).value);
  changed.districts[0].transform.x+=1;
  const otherCatalog=ok(catalog.createCityCatalog(changed)).catalog;
  refused(city.parseCityEnvelope(mutationSeal('same-id-revision-foreign-catalog',raw),otherCatalog,top.mapping));
  refused(city.parseCityEnvelope(raw,top.catalog,{...top.mapping,householdId:'other-household'}));
  refused(city.parseCityEnvelope(raw,top.catalog,{...top.mapping,lotId:'unknown-lot'}));
  const before=c.st.pair(),intent=checkoutIntent(c.s.root);c.s.retire();
  refused(c.s.checkoutEconomy(c.s.root,intent,top.mapping));noWrite(c.st,before);
 }
});

test('C-F04 exact historical bound readers, already-open save/autosave and import paths cannot downgrade current city',async t=>{
 for(const id of ['old-bound','pre-c']){
  const old=await historical(id,'src/independent-migration-stage.js'),backup=await historical(id,'src/qsk-09-backup.js');
  const st=memory(fixture('V1_2').pair);
  const oldOpen=old.openIndependentStorageSession(st,SOURCE_KEY,BOUND_KEY,{allowPortableBackup:true});
  assert.equal(oldOpen.status,'ready',id+': '+oldOpen.reason);ok(oldOpen.write());
  const oldPortable=ok(oldOpen.exportBound()).text,oldPreview=ok(oldOpen.previewBound(oldPortable));st.arm();
  const c=await context(t,'V1_2',top,st);ok(commit(c));st.arm();const durable=st.pair();
  assert.equal(old.openIndependentStorageSession(st,SOURCE_KEY,BOUND_KEY,{allowPortableBackup:true}).status,'locked');
  refused(oldOpen.write());refused(oldOpen.restoreBound(oldPreview));refused(oldOpen.previewBound(durable.bound));
  const guarded=await guardedHistoricalWriter(id);refused(guarded(st,durable.source));
  const validated=ok(backup.validateV1BackupText(durable.source));
  refused(backup.commitV1Backup(st,SOURCE_KEY,validated,{blockedByKey:BOUND_KEY}));
  noWrite(st,durable);
 }
 // No assertion that a noncooperating pre-MOB writer can be prevented.
});

test('C-F05 actual pinned pre-MOB writer races cutover and later changes V1: retain city plus raw fork, no retry/merge',async t=>{
 const writeOld=await preMobWriter();
 for(const timing of ['inside-set','after-confirm']){
  const c=await context(t,'BPAID'),proposal=prepare(c),original=c.st.pair();
  const legacy=JSON.parse(original.source);legacy.shop.credits+=77;
  const oldBytes=mutationSeal('pre-mob-fork-'+timing,legacy);
  if(timing==='inside-set')c.st.onWrite(key=>{if(key===BOUND_KEY){c.st.onWrite(null);assert.equal(writeOld(c.st,oldBytes),true);}});
  const result=commit(c,proposal);
  if(timing==='inside-set'){refused(result);assert.equal(result.writeState,'uncertain');}
  else {ok(result);assert.equal(writeOld(c.st,oldBytes),true);}
  const durable=c.st.pair();assert.notEqual(durable.bound,original.bound);assert.notEqual(durable.source,original.source);
  assert.equal(c.st.boundWrites(),1);assert.equal(c.st.sourceWrites(),1,'only the historical writer changed V1');
  const parsed=ok(city.parseCityEnvelope(durable.bound,top.catalog,top.mapping));
  assert.equal(ok(city.nativeRecoveryMaterial(parsed.envelope.recovery)).source,original.source);
  const blocked=native.openIndependentStorageSession(c.st,SOURCE_KEY,BOUND_KEY,options(c.lease));
  assert.equal(blocked.status,'locked');
  c.st.arm();const raw=ok(transport.captureRecovery(c.st,{sourceKey:SOURCE_KEY,key:BOUND_KEY,catalog:top.catalog,mapping:top.mapping}));
  assert.equal(raw.stable,true);assert.equal(raw.readable,true);
  const exported=JSON.parse(raw.text);assert.ok(strings(exported).includes(durable.source));assert.ok(strings(exported).includes(durable.bound));
  const branch=raw.summary.branches.find(x=>x.format==='city');assert.ok(branch);
  assert.equal(ok(transport.exportRecoveryBranch(raw.capture,branch.id)).text,durable.bound);
  refused(transport.exportRecoveryBranch(raw.capture,'unvalidated-branch'));
  ok(transport.recordRecoveryExport(raw.capture));noWrite(c.st,durable);
  refused(commit(c,proposal));noWrite(c.st,durable);
 }
});

test('C-F06 city ownership cannot be stripped or disguised; only genuine native untagged intake remains absent in the inverse',async t=>{
 const c=await activated(t,'BPAID'),valid=c.st.pair().bound,paidIntake=readCity(c).intake;
 for(const field of ['address','nativeTag']){
  const e=JSON.parse(valid);delete e.state.households[top.mapping.householdId].homeMarket.orders[0][field];
  const bytes=mutationSeal('strip-'+field,e);
  refused(city.parseCityEnvelope(bytes,top.catalog,top.mapping));
  refused(city.parseCityEnvelope(bytes,top.catalog,top.mapping,paidIntake));
 }
 const e=JSON.parse(valid);e.kind='mob-independent-bound-save';
 const st=memory({source:c.st.pair().source,bound:mutationSeal('spoof-native-discriminator',e)});
 const fail=transport.captureCityMigration(st,{sourceKey:SOURCE_KEY,key:BOUND_KEY,lease:c.lease,catalog:top.catalog,mapping:top.mapping,expectedRuntimeRoot:c.s.root});
 refused(fail);assert.equal(st.boundWrites(),0);
 const old=await activated(t,'V1_ADDITIVE'),decoded=readCity(old);
 equalNative(decoded.root,old.f.expected);
 const h=decoded.envelope.state.households[top.mapping.householdId];
 for(const row of [...h.kitchen.deliveries,...h.kitchen.pantryDeliveries])assert.equal(row.nativeTag,'legacy-intake');
 for(const row of [...decoded.root.kitchen.deliveries,...decoded.root.kitchen.pantryDeliveries])assert.equal(Object.hasOwn(row,'ownedEffect'),false);
 const forged=JSON.parse(old.st.pair().bound);forged.state.households[top.mapping.householdId].kitchen.deliveries[0].payload.dueAt+=1;
 const forgedBytes=mutationSeal('forged-legacy-intake-payload',forged);
 refused(city.parseCityEnvelope(forgedBytes,top.catalog,top.mapping));
 refused(city.parseCityEnvelope(forgedBytes,top.catalog,top.mapping,decoded.intake));

 // Reusing recovery proof never supplies authority for a different state,
 // catalog, owner or semantically equal recovery with different raw bytes.
 const bytes=old.st.pair().bound,before=old.st.pair();
 const cached=ok(city.parseCityEnvelope(bytes,top.catalog,top.mapping,decoded.intake));
 assert.equal(cached.intake,decoded.intake);equalNative(cached.root,old.f.expected);
 for(const unbranded of [{...decoded.intake},null])
  assert.equal(refused(city.parseCityEnvelope(bytes,top.catalog,top.mapping,unbranded)).reason,'city-unbranded-intake');
 const changedCatalog=copy(ok(catalog.catalogSnapshot(top.catalog)).value);
 changedCatalog.districts[0].transform.x+=1;
 const foreignCatalog=ok(catalog.createCityCatalog(changedCatalog)).catalog;
 for(const foreignBinding of [
  ok(city.createCityBinding(top.catalog,{...top.mapping,householdId:'foreign-household'})).binding,
  ok(city.createCityBinding(foreignCatalog,top.mapping)).binding
 ]){
  const foreignIntake=ok(city.createCityLegacyIntake(decoded.envelope.recovery,foreignBinding)).intake;
  assert.equal(refused(city.parseCityEnvelope(bytes,top.catalog,top.mapping,foreignIntake)).reason,'city-unbranded-intake');
 }
 assert.equal(decoded.envelope.recovery.kind,'native-v1');
 const selectedRecovery={...decoded.envelope.recovery};
 const fixedIntake=ok(city.createCityLegacyIntake(selectedRecovery,decoded.binding)).intake;
 selectedRecovery.bytes+='\n';
 const changedEnvelope=JSON.parse(bytes);changedEnvelope.recovery=selectedRecovery;
 const changedBytes=mutationSeal('same-native-value-different-recovery-bytes',changedEnvelope);
 equalNative(ok(city.parseCityEnvelope(changedBytes,top.catalog,top.mapping)).root,old.f.expected);
 assert.equal(refused(city.parseCityEnvelope(changedBytes,top.catalog,top.mapping,fixedIntake)).reason,'city-intake-recovery-mismatch');
 equalNative(ok(city.parseCityEnvelope(bytes,top.catalog,top.mapping,fixedIntake)).root,old.f.expected,
  'mutating caller recovery cannot change the captured proof');
 let recoveryReads=0;
 const unstableRecovery={kind:'native-v1',get bytes(){return ++recoveryReads===1?'{':decoded.envelope.recovery.bytes;}};
 refused(city.createCityLegacyIntake(unstableRecovery,decoded.binding));
 assert.equal(recoveryReads,1,'capture precedes validation; later valid bytes cannot replace captured malformed bytes');
 noWrite(old.st,before);

 // A native checkpoint proof is one-use and carries only its own immutable
 // exact snapshot. It does not grant another root or changed state authority.
 const encode=(root,nativeCheckpoint)=>city.encodeCityEnvelope({root,binding:decoded.binding,
  meta:decoded.envelope.meta,recovery:decoded.envelope.recovery,sourceFence:decoded.envelope.sourceFence,
  intake:decoded.intake,previousState:decoded.envelope.state,nativeCheckpoint});
 const ordinary=ok(encode(decoded.root));
 const genuine=ok(native.prepareIndependentCheckpointWrite(decoded.root));
 for(const forgedProof of [{...genuine},Object.freeze({}),null])
  assert.equal(refused(encode(decoded.root,forgedProof)).reason,'checkpoint-unbranded-city-encoding');
 const encoded=ok(encode(decoded.root,genuine));
 assert.equal(encoded.bytes,ordinary.bytes,'exact proof preserves the complete strict encoding');
 equalNative(ok(city.parseCityEnvelope(encoded.bytes,top.catalog,top.mapping)).root,old.f.expected);
 assert.equal(refused(encode(decoded.root,genuine)).reason,'checkpoint-unbranded-city-encoding','encoding proof cannot be reused');
 const foreignProof=ok(native.prepareIndependentCheckpointWrite(decoded.root));
 const foreignRoot=ok(native.restoreIndependentCheckpointBytes(foreignProof.bytes)).root;
 equalNative(foreignRoot,old.f.expected);
 assert.equal(refused(encode(foreignRoot,foreignProof)).reason,'checkpoint-city-encoding-root',
  'an equally valued but different root cannot borrow the prepared identity');
 assert.equal(refused(encode(decoded.root,foreignProof)).reason,'checkpoint-unbranded-city-encoding');

 const aliasProof=ok(native.prepareIndependentCheckpointWrite(decoded.root)),callerLayout=snap(decoded.root);
 const sealed=ok(native.takeIndependentCheckpointEncodingProof(aliasProof,decoded.root,callerLayout)).layout;
 assert.ok(sealed);assert.equal(JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout:sealed}),aliasProof.bytes);
 const deeplyFrozen=value=>value===null||typeof value!=='object'||
  Object.isFrozen(value)&&Object.values(value).every(deeplyFrozen);
 assert.equal(deeplyFrozen(sealed),true);
 assert.throws(()=>{sealed.shared.shop.credits+=1;},TypeError);
 const credits=decoded.root.shop.credits;
 callerLayout.shared.shop.credits+=1;decoded.root.shop.credits+=2;
 assert.equal(sealed.shared.shop.credits,credits,'caller layout and live root never alias the proof');
 decoded.root.shop.credits=credits;

 const changedProof=ok(native.prepareIndependentCheckpointWrite(decoded.root)),paused=decoded.root.paused;
 assert.ok(activity.setIndependentHouseholdControls(decoded.root,{paused:!paused}));
 const changed=ok(encode(decoded.root,changedProof)),strictChanged=ok(encode(decoded.root));
 assert.equal(changed.bytes,strictChanged.bytes,'changed valid state takes the complete current-state encoding');
 assert.equal(ok(city.parseCityEnvelope(changed.bytes,top.catalog,top.mapping)).root.paused,!paused);
 assert.equal(refused(encode(decoded.root,changedProof)).reason,'checkpoint-unbranded-city-encoding');
 assert.ok(activity.setIndependentHouseholdControls(decoded.root,{paused}));
 const malformedProof=ok(native.prepareIndependentCheckpointWrite(decoded.root));
 const actor=decoded.root.people[decoded.root.selectedSim].actor,energy=actor.needs.energy;
 actor.needs.energy=200;
 refused(encode(decoded.root));refused(encode(decoded.root,malformedProof));
 actor.needs.energy=energy;
 // The registry snapshot guard rejects invalid needs before the proof is
 // consumed. Its first valid use must still encode the original exact state.
 assert.equal(ok(encode(decoded.root,malformedProof)).bytes,ok(encode(decoded.root)).bytes);
 assert.equal(refused(encode(decoded.root,malformedProof)).reason,'checkpoint-unbranded-city-encoding');

 // This malformed value passes snapshot shape validation but fails the full
 // native inverse. The supplied proof is consumed before that strict fallback.
 const lateMalformedProof=ok(native.prepareIndependentCheckpointWrite(decoded.root));
 const hadWorkMood=Object.hasOwn(actor,'workMoodContext'),workMood=actor.workMoodContext;
 actor.workMoodContext=6;
 assert.equal(snap(decoded.root).people[decoded.root.selectedSim].actor.workMoodContext,6);
 assert.equal(refused(encode(decoded.root)).reason,'checkpoint-work-mood');
 assert.equal(refused(encode(decoded.root,lateMalformedProof)).reason,'checkpoint-work-mood');
 if(hadWorkMood)actor.workMoodContext=workMood;else delete actor.workMoodContext;
 assert.equal(refused(encode(decoded.root,lateMalformedProof)).reason,'checkpoint-unbranded-city-encoding');
 noWrite(old.st,before);

 // Ordinary City preparation is private. A live change at the next storage
 // observation must invalidate it before setItem, then a fresh attempt works.
 const drift=await activated(t,'V1_2'),driftBefore=drift.st.pair();let boundReads=0;
 drift.st.onRead(key=>{
  if(key===BOUND_KEY&&++boundReads===2)
   assert.ok(activity.setIndependentHouseholdControls(drift.s.root,{paused:!drift.s.root.paused}));
 });
 assert.equal(refused(drift.s.write()).reason,'stale-runtime');noWrite(drift.st,driftBefore);
 drift.st.clear();const intended=snap(drift.s.root);ok(drift.s.write());
 assert.equal(drift.st.boundWrites(),1);assert.equal(drift.st.sourceWrites(),0);
 equalNative(readCity(drift).root,intended,'fresh retry cannot reuse the stale prepared snapshot');
});

test('C-F07 interruption boundaries reopen one durable authority without duplicate migration, command or tick',async t=>{
 const before=await context(t,'BPAID'),prepared=prepare(before),oldPair=before.st.pair();
 noWrite(before.st,oldPair);
 const oldSession=native.openIndependentStorageSession(before.st,SOURCE_KEY,BOUND_KEY,{allowPortableBackup:true});
 assert.equal(oldSession.status,'ready');equalNative(oldSession.root,before.f.expected);
 const interrupted=await context(t,'BPAID'),pending=prepare(interrupted);interrupted.st.arm('after-throw');
 const interruptedResult=refused(commit(interrupted,pending));assert.equal(interruptedResult.writeState,'uncertain');
 interrupted.st.clear();const complete=readCity(interrupted);equalNative(complete.root,interrupted.f.expected);
 assert.equal(interrupted.st.boundWrites(),1);
 for(const boundary of ['confirmed-before-reload','adopted-then-reloaded']){
  const c=await context(t,'BPAID');ok(commit(c));const durable=c.st.pair(),generation=readCity(c).envelope.meta.generation;
  if(boundary==='adopted-then-reloaded'){const first=session(c);equalNative(first.root,c.f.expected);first.retire();}
  c.st.arm();const reopened=session(c);equalNative(reopened.root,c.f.expected);
  assert.equal(readCity(c).envelope.meta.generation,generation);noWrite(c.st,durable);
 }
 // Actual readiness/asset failure is exercised in the assembled browser probe.
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.ok(game.includes('commitCityMigration')&&game.includes('bootReadyToSave'),'production readiness composition is part of affected scope');
 assert.ok(prepared,'pre-write proposal was prepared without adopting it');
});

test('C-F08 unchanged quota/security and uncertain returned/partial writes are distinct, one-attempt outcomes',async t=>{
 for(const fault of ['quota','security','after-throw','noop','unreadable-after','mismatch-after']){
  const c=await context(t,'BPAID'),pending=prepare(c),alternative=prepare(c),before=c.st.pair();c.st.arm(fault);
  const result=refused(commit(c,pending));
  assert.equal(c.st.boundWrites(),1);assert.equal(c.st.sourceWrites(),0);
  if(fault==='quota'||fault==='security'){
   assert.equal(result.writeState,'unchanged');assert.deepEqual(c.st.pair(),before);
  }else{
   assert.equal(result.writeState,'uncertain');assert.equal(result.recoveryRequired,true);
   const writes=c.st.boundWrites();refused(commit(c,pending));assert.equal(c.st.boundWrites(),writes,'no automatic or reused-proposal retry');
   refused(commit(c,alternative));assert.equal(c.st.boundWrites(),writes,'another previously prepared capability cannot retry uncertainty');
   refused(transport.captureCityMigration(c.st,{sourceKey:SOURCE_KEY,key:BOUND_KEY,lease:c.lease,catalog:top.catalog,mapping:top.mapping,expectedRuntimeRoot:c.root}));
   assert.equal(c.st.boundWrites(),writes,'uncertainty retires the captured runtime root');
   c.st.clear();
   if(fault!=='noop')equalNative(readCity(c).root,c.f.expected,'actual durable city survives uncertain acknowledgement');
   else assert.deepEqual(c.st.pair(),before);
  }
 }
 const c=await activated(t,'V1_3');
 for(const fault of ['quota','after-throw']){
  const local=fault==='quota'?c:await activated(t,'V1_3');
  const before=local.st.pair(),root=local.s.root;
  assert.ok(activity.setIndependentHouseholdControls(root,{paused:!root.paused}));
  local.st.arm(fault);const result=refused(local.s.write());assert.equal(local.st.boundWrites(),1);
  if(fault==='quota'){
   assert.deepEqual(local.st.pair(),before);assert.equal(local.s.uncertain,false);
   const intended=snap(root);local.st.clear();ok(local.s.write());
   assert.equal(local.st.boundWrites(),2);assert.equal(local.st.sourceWrites(),0);
   equalNative(readCity(local).root,intended,'quota retry keeps native command and fresh City proof semantics');
  }else {assert.equal(local.s.uncertain,true);local.st.clear();const n=local.st.boundWrites();refused(local.s.write());assert.equal(local.st.boundWrites(),n);}
 }
 const nativeFixture=fixture('BPAID'),legacyStore=memory(nativeFixture.pair);
 const legacy=native.openIndependentStorageSession(legacyStore,SOURCE_KEY,BOUND_KEY,{allowPortableBackup:true});
 assert.equal(legacy.status,'ready');assert.equal(legacy.format,'native');
 assert.ok(activity.setIndependentHouseholdControls(legacy.root,{paused:!legacy.root.paused}));
 const intended=snap(legacy.root),nativeBefore=legacyStore.pair();
 legacyStore.arm('quota');assert.equal(refused(legacy.write()).writeState,'unchanged');
 assert.deepEqual(legacyStore.pair(),nativeBefore);assert.equal(legacy.uncertain,false);
 legacyStore.clear();ok(legacy.write());assert.equal(legacyStore.boundWrites(),2);assert.equal(legacyStore.sourceWrites(),0);
 const reopened=native.openIndependentStorageSession(legacyStore,SOURCE_KEY,BOUND_KEY,{allowPortableBackup:true});
 assert.equal(reopened.status,'ready');equalNative(reopened.root,intended,'ordinary native quota retry is unchanged');
});

test('C-F09 malformed/future/unreadable/changing observations never fall back, raw recovery works without playable root or lease',async t=>{
 const valid=await activated(t,'V1_2'),future=JSON.parse(valid.st.pair().bound);future.schema++;
 for(const [label,bytes] of [['malformed','{'],['future',JSON.stringify(future)],['fake-bound','{"kind":"mob-independent-bound-save","schema":1,"checkpoint":"{}"}']]){
  const st=memory({source:valid.f.pair.source,bound:mutationSeal(label,bytes)}),before=st.pair();
  refused(transport.captureCityMigration(st,{sourceKey:SOURCE_KEY,key:BOUND_KEY,lease:valid.lease,catalog:top.catalog,mapping:top.mapping,expectedRuntimeRoot:valid.s.root}));
  const recovery=ok(transport.captureRecovery(st,{sourceKey:SOURCE_KEY,key:BOUND_KEY}));
  assert.equal(recovery.stable,true);assert.equal(recovery.readable,true);
  assert.ok(strings(JSON.parse(recovery.text)).includes(bytes));ok(transport.recordRecoveryExport(recovery.capture));noWrite(st,before);
 }
 const unreadable=memory(valid.f.pair);unreadable.onRead(key=>{if(key===SOURCE_KEY)throw Error('synthetic source denied');});
 const raw=ok(transport.captureRecovery(unreadable,{sourceKey:SOURCE_KEY,key:BOUND_KEY}));
 assert.equal(raw.readable,false);assert.ok(raw.text.includes('"unreadable"'));assert.equal(unreadable.calls.length,0);
 const changing=memory(valid.f.pair);let reads=0;
 changing.onRead(key=>{if(key===SOURCE_KEY&&++reads===2)changing.values.set(SOURCE_KEY,fixture('V1_3').pair.source);});
 const torn=ok(transport.captureRecovery(changing,{sourceKey:SOURCE_KEY,key:BOUND_KEY}));
 assert.equal(torn.stable,false);assert.equal(changing.calls.length,0);
 const noLease=await transport.acquireSaveLease(valid.locks,BOUND_KEY);
 assert.equal(Boolean(noLease.lease&&transport.saveLeaseHeld(noLease.lease)),false,'second document cannot obtain this held common lease');
});

test('C-F10 one-shot portable/recovery previews bind exact predecessor and lease; drift/cancel/retire/reset invalidate them',async t=>{
 {
  const c=await activated(t,'BPAID'),backup=ok(c.s.exportBound()).text,before=c.st.pair(),rootBefore=copy(snap(c.s.root));
  const p=ok(c.s.previewBound(backup));assert.equal(c.s.backupPreviewPending,true);noWrite(c.st,before);
  refused(c.s.write());noWrite(c.st,before);equalNative(c.s.root,rootBefore);
  c.s.cancelBackupPreview(p);assert.equal(c.s.backupPreviewPending,false);refused(c.s.restoreBound(p));noWrite(c.st,before);
  const p2=ok(c.s.previewBound(backup));c.s.retire();refused(c.s.restoreBound(p2));noWrite(c.st,before);
 }
 {
  const c=await activated(t,'BPAID'),backup=ok(c.s.exportBound()).text,p=ok(c.s.previewBound(backup));
  c.st.values.set(SOURCE_KEY,fixture('V1_3').pair.source);const changed=c.st.pair();
  refused(c.s.restoreBound(p));noWrite(c.st,changed);
 }
 {
  const c=await activated(t,'BPAID'),backup=ok(c.s.exportBound()).text,oldEpoch=readCity(c).envelope.meta.epoch;
  const p=ok(c.s.previewBound(backup));ok(c.s.restoreBound(p));assert.equal(c.st.boundWrites(),1);
  const restored=c.st.pair();refused(c.s.restoreBound(p));assert.deepEqual(c.st.pair(),restored);assert.equal(c.st.boundWrites(),1);
  assert.notEqual(readCity(c).envelope.meta.epoch,oldEpoch);equalNative(readCity(c).root,c.f.expected);
 }
 {
  const c=await activated(t,'V1_3'),oldRoot=c.s.root,intent=checkoutIntent(oldRoot);
  ok(c.s.reset({confirmed:true}));const reset=c.st.pair();c.st.arm();
  refused(c.s.checkoutEconomy(oldRoot,intent,top.mapping));noWrite(c.st,reset);
 }
 {
  const good=await activated(t,'BPAID'),chosen=ok(good.s.exportBound()).text;
  const broken=memory({source:fixture('V1_2').pair.source,bound:'{'});
  const locks=lockProvider(),grant=await transport.acquireSaveLease(locks,BOUND_KEY),lease=grant.lease;assert.ok(lease);t.after(()=>transport.releaseSaveLease(lease));
  const capture=ok(transport.captureRecovery(broken,{sourceKey:SOURCE_KEY,key:BOUND_KEY,catalog:top.catalog,mapping:top.mapping}));
  const receipt=ok(transport.recordRecoveryExport(capture.capture)).receipt;
  refused(transport.previewRecoveryRestore(broken,{sourceKey:SOURCE_KEY,key:BOUND_KEY,lease:{},catalog:top.catalog,mapping:top.mapping,exportReceipt:receipt,text:chosen}));
  assert.equal(broken.boundWrites(),0,'read-only export does not manufacture an exclusive lease');
  const preview=ok(transport.previewRecoveryRestore(broken,{sourceKey:SOURCE_KEY,key:BOUND_KEY,lease,catalog:top.catalog,mapping:top.mapping,exportReceipt:receipt,text:chosen})).preview;
  const before=broken.pair();refused(transport.commitRecoveryRestore(preview,{savedExportConfirmed:false}));noWrite(broken,before);
  const preview2=ok(transport.previewRecoveryRestore(broken,{sourceKey:SOURCE_KEY,key:BOUND_KEY,lease,catalog:top.catalog,mapping:top.mapping,exportReceipt:receipt,text:chosen})).preview;
  broken.values.set(BOUND_KEY,'{"changed":true}');const drift=broken.pair();
  refused(transport.commitRecoveryRestore(preview2,{savedExportConfirmed:true}));noWrite(broken,drift);
  const fresh=ok(transport.captureRecovery(broken,{sourceKey:SOURCE_KEY,key:BOUND_KEY,catalog:top.catalog,mapping:top.mapping}));
  const selected=ok(transport.previewRecoveryRestore(broken,{sourceKey:SOURCE_KEY,key:BOUND_KEY,lease,catalog:top.catalog,mapping:top.mapping,exportReceipt:ok(transport.recordRecoveryExport(fresh.capture)).receipt,text:chosen})).preview;
  const result=ok(transport.commitRecoveryRestore(selected,{savedExportConfirmed:true}));
  assert.equal(result.reloadRequired,true);assert.equal(broken.boundWrites(),1);assert.equal(broken.sourceWrites(),0);
  equalNative(ok(city.parseCityEnvelope(broken.pair().bound,top.catalog,top.mapping)).root,good.f.expected);
  const durable=broken.pair();refused(transport.commitRecoveryRestore(selected,{savedExportConfirmed:true}));assert.deepEqual(broken.pair(),durable);assert.equal(broken.boundWrites(),1);
 }
});

test('C-F11 native to city to portable clean-profile import/reload preserves busy paid intent and continues native effects once',async t=>{
 const original=await activated(t,'BPAID'),exported=ok(original.s.exportBound()).text,baseline=copy(snap(original.s.root));
 const clean=await activated(t,'EMPTY'),preview=ok(clean.s.previewBound(exported)),before=clean.st.pair();
 noWrite(clean.st,before);ok(clean.s.restoreBound(preview));assert.equal(clean.st.boundWrites(),1);assert.equal(clean.st.sourceWrites(),0);
 assert.equal(clean.st.pair().source,null,'clean device retains missing V1');
 const decoded=readCity(clean);equalNative(decoded.root,baseline,'import has no tick/payment/settlement');
 const reopened=session(clean),root=reopened.root;
 equalNative(root,baseline,'fresh city reload preserves native busy and queue state');
 const pending={home:copy(root.homeMarket.orders[0]),pantry:copy(root.kitchen.pantryDeliveries[0]),ready:copy(root.kitchen.deliveries[0])};
 const money=copy(root.shop),history=copy(root.financialHistory),due=Math.max(...Object.values(pending).map(x=>x.dueAt));
 const start=root.minutes,steps=Math.ceil((due-start)/.30)+10;assert.ok(steps>0&&steps<=1200,'bounded actual delivery continuation');
 const token=owners.captureNativeEffectOwner(root,top);
 for(let i=0;i<steps;i++)household.advanceHouseholdRuntime(root,.30,null,token);
 assert.ok(Math.abs(root.minutes-(start+steps*.30))<1e-7,'one shared native clock');
 assert.equal(root.homeMarket.orders.length,0);assert.equal(root.kitchen.pantryDeliveries.length,0);assert.equal(root.kitchen.deliveries.length,0);
 assert.deepEqual(root.shop,money);assert.deepEqual(root.financialHistory,history,'arrival never debits or adds duplicate purchase receipts');
 assert.equal(root.world.furniture.instances.filter(x=>x.instanceId===pending.home.instanceId).length,1);
 ok(reopened.write());const after=readCity(clean).root;
 const arrived={money:copy(after.shop),history:copy(after.financialHistory),pantry:copy(after.kitchen.pantry),
  items:copy(after.world.furniture.instances),prepared:copy(after.kitchen.prepared)};
 const again=session(clean),next=again.root,nextToken=owners.captureNativeEffectOwner(next,top);
 for(let i=0;i<3;i++)household.advanceHouseholdRuntime(next,.30,null,nextToken);
 assert.deepEqual(next.shop,arrived.money);assert.deepEqual(next.financialHistory,arrived.history);
 assert.deepEqual(next.kitchen.pantry,arrived.pantry);assert.deepEqual(next.world.furniture.instances,arrived.items);assert.deepEqual(next.kitchen.prepared,arrived.prepared);
 const working=await activated(t,'BWORK'),r=working.s.root,id=working.f.meta.details.worker,shift=working.f.meta.details.pendingShiftId;
 const owner=owners.captureNativeEffectOwner(r,top);for(let i=0;i<24;i++)household.advanceHouseholdRuntime(r,.30,null,owner);
 assert.equal(r.financialHistory.entries.filter(x=>x.id==='salary:'+shift&&x.actorId===id).length,1);
 assert.equal(r.careerSystem.settlementIds.filter(x=>x===shift).length,1);ok(working.s.write());
 const paidAgain=session(working),token2=owners.captureNativeEffectOwner(paidAgain.root,top);
 for(let i=0;i<3;i++)household.advanceHouseholdRuntime(paidAgain.root,.30,null,token2);
 assert.equal(paidAgain.root.financialHistory.entries.filter(x=>x.id==='salary:'+shift).length,1);
 // Source-review finding: object insertion order is not native semantics.
 // Exercise both an imported city and a currently stored native bound record.
 for(const format of ['city','native-bound']){
  const reverse=row=>Object.fromEntries(Object.entries(row).reverse());
  let reordered;
  if(format==='city'){
   const value=JSON.parse(exported),rows=value.state.households[top.mapping.householdId].financialHistory.entries;
   rows.forEach(row=>{row.payload=reverse(row.payload);row.address=reverse(row.address);});
   reordered=mutationSeal('city-reordered-finance-row-keys',value);
  }else{
   const value=JSON.parse(fixture('BPAID').pair.bound),checkpoint=JSON.parse(value.checkpoint);
   checkpoint.layout.shared.financialHistory.entries=checkpoint.layout.shared.financialHistory.entries.map(reverse);
   value.checkpoint=JSON.stringify(checkpoint);reordered=mutationSeal('native-bound-reordered-finance-row-keys',value);
  }
  let target;
  if(format==='city'){
   target=await activated(t,'EMPTY');ok(target.s.restoreBound(ok(target.s.previewBound(reordered))));
  }else{
   target=await context(t,'BPAID',top,memory({source:fixture('BPAID').pair.source,bound:reordered}));
   ok(commit(target));
  }
  const first=session(target);
  equalNative(first.root,baseline,'row key order changes no imported values');
  household.advanceHouseholdRuntime(first.root,.30,null,owners.captureNativeEffectOwner(first.root,top));
  ok(first.write());
  const live=session(target),r=live.root;ok(live.write());
  household.advanceHouseholdRuntime(r,.30,null,owners.captureNativeEffectOwner(r,top));
  const retained=copy(r.financialHistory.entries),wallet=r.shop.credits;
  const actorId=activity.residentIdsForSimulation(r).at(-1);
  const added=ok(finance.recordFinanceChange(r,{...r.shop,credits:wallet-1},{
   kind:'purchase',sourceId:'world-c-key-order',actorId,atGameMinute:Math.floor(r.minutes),receiptId:'c-order-'+format
  }));
  r.shop=added.shop;r.financialHistory=added.financialHistory;
  ok(live.write());const durable=readCity(target).root;
  assert.deepEqual(durable.financialHistory.entries.slice(0,retained.length),retained,'retained native rows stay semantically exact');
  const appended=durable.financialHistory.entries.at(-1);
  assert.equal(appended.id,'c-order-'+format);assert.equal(appended.ownedEffect?.householdId,top.mapping.householdId);
  assert.equal(durable.shop.credits,wallet-1);assert.deepEqual(r.financialHistory,durable.financialHistory,'confirmed finance annotation reaches the live root');
 }
});

test('C-F12 mature/dormant identities, native limits, unknown owners, encoded occupancy and frozen baseline CPU ceilings',{timeout:120000},async t=>{
 console.log(JSON.stringify({kind:'world-02-c-process-class',manifestSha256:corpus.seal,
  actual:{platform:process.platform,arch:process.arch,node:process.version},frozen:corpus.manifest.processClass,
  timingPolicy:'unchanged frozen wall-time ceilings; process CPU is diagnostic only'}));
 for(const id of ['V1_4','BPAID','BMATURE','B500']){
  const limit=corpus.manifest.timings[id];assert.equal(limit.nativeStrictRoundtripMs.length,5);
  const migrations=[],writes=[];
  for(let n=0;n<5;n++){
   const c=await context(t,id),measured={setItemMs:0,readbackGetMs:0},originalGet=c.st.getItem.bind(c.st),originalSet=c.st.setItem.bind(c.st);
   let afterSet=false,ordinary=null;
   c.st.getItem=k=>{const at=performance.now();try{return originalGet(k);}finally{if(afterSet)measured.readbackGetMs+=performance.now()-at;}};
   c.st.setItem=(k,v)=>{
    const at=performance.now();afterSet=true;if(ordinary)ordinary.setStart=at;
    try{return originalSet(k,v);}finally{
     const end=performance.now();measured.setItemMs+=end-at;if(ordinary)ordinary.setEnd=end;
    }
   };
   const started=performance.now(),capture=c.capture(),capturedAt=performance.now();
   const proposal=ok(transport.prepareCityMigration(capture)).proposal,preparedAt=performance.now();
   ok(commit(c,proposal));const committedAt=performance.now(),migration=committedAt-started;
   const stages={captureMs:capturedAt-started,prepareAndVerifyMs:preparedAt-capturedAt,guardedCommitMs:committedAt-preparedAt,
    syntheticSetItemMs:measured.setItemMs,syntheticReadbackGetMs:measured.readbackGetMs};
   migrations.push(migration);assert.ok(migration<=limit.migrationLimitMs,id+' migration '+migration+' ms exceeded frozen '+limit.migrationLimitMs+' ms ceiling');
   const s=session(c);equalNative(s.root,c.f.expected);
   assert.ok(activity.setIndependentHouseholdControls(s.root,{paused:!s.root.paused}));
   ordinary={setStart:null,setEnd:null};
   const storageAt={...measured},cpuAt=process.cpuUsage();
   const at=performance.now();ok(s.write());const ended=performance.now(),write=ended-at;
   const cpu=process.cpuUsage(cpuAt);writes.push(write);
   console.log(JSON.stringify({kind:'world-02-c-ordinary-write-observation',fixture:id,iteration:n+1,
    wallMs:write,frozenLimitMs:limit.ordinaryWriteLimitMs,
    processCpuMs:{user:cpu.user/1000,system:cpu.system/1000,total:(cpu.user+cpu.system)/1000},
    phases:{beforeSetMs:ordinary.setStart===null?null:ordinary.setStart-at,
     syntheticSetItemMs:measured.setItemMs-storageAt.setItemMs,
     afterSetMs:ordinary.setEnd===null?null:ended-ordinary.setEnd,
     syntheticGetMs:measured.readbackGetMs-storageAt.readbackGetMs},
    scope:'Map storage; before/after set include validation and adoption. Whole-process CPU can include GC/background work; it neither replaces the wall-time gate nor proves scheduler delay.'}));
   ordinary=null;
   assert.ok(write<=limit.ordinaryWriteLimitMs,id+' ordinary write '+write+' ms exceeded frozen '+limit.ordinaryWriteLimitMs+' ms ceiling');
   const pair=c.st.pair(),strictStart=performance.now(),r=readCity(c);stages.strictRestoreMs=performance.now()-strictStart;
   const encodeStart=performance.now();
   ok(city.encodeCityEnvelope({root:r.root,binding:r.binding,meta:r.envelope.meta,recovery:r.envelope.recovery,sourceFence:r.envelope.sourceFence,intake:r.intake,previousState:r.envelope.state}));
   stages.pureEncodeMs=performance.now()-encodeStart;
   if(n===0)console.log(JSON.stringify({kind:'world-02-c-operation-stages',fixture:id,stages,storageTimingScope:'actual intercepted operations on injected Map storage; browser storage is reported separately',phaseNote:'capture/prepare/commit partition the aggregate; pure encode and strict-restore probes overlap its responsibilities and must not be added to it'}));
   assert.ok(pair.bound.length<=32000000);assert.ok(JSON.stringify(r.envelope.state).length<=8000000);
   assert.ok(JSON.stringify(r.envelope.binding.catalog).length<=1000000);
   if(n===0)console.log(JSON.stringify({kind:'world-02-c-occupancy',fixture:id,
    sourceUtf16:pair.source?.length||0,cityUtf16:pair.bound.length,
    durableUtf16:(pair.source?.length||0)+pair.bound.length,
    durableUtf8:Buffer.byteLength(pair.source||'')+Buffer.byteLength(pair.bound),
    maxInitialCurrentUtf16:Math.max(c.f.meta.storageUtf16,(pair.source?.length||0)+pair.bound.length),
    maxInitialCurrentUtf8:Math.max(c.f.meta.storageUtf8,Buffer.byteLength(pair.source||'')+Buffer.byteLength(pair.bound)),
    immutableRecoveryUtf8:Buffer.byteLength(JSON.stringify(r.envelope.recovery)),
    portableUtf8:Buffer.byteLength(ok(s.exportBound()).text)}));
  }
  console.log(JSON.stringify({kind:'world-02-c-frozen-timing',fixture:id,baseline:limit,migrationMs:migrations,ordinaryWriteMs:writes}));
 }
 const c=await activated(t,'V1_2'),valid=c.st.pair().bound;
 for(const mutate of [e=>{e.state.unknownOwner={credits:1};},e=>{e.state.people[Object.keys(e.state.people)[0]].actor.unknownIntent={};},
  e=>{e.meta.generation=1000000001;},e=>{e.state.households['unbound-household']=copy(e.state.households[top.mapping.householdId]);}]){
  const e=JSON.parse(valid);mutate(e);refused(city.parseCityEnvelope(mutationSeal('unknown-owner-or-limit',e),top.catalog,top.mapping));
 }
 const excessive=mutationSeal('encoded-city-over-limit',valid+' '.repeat(32000001-valid.length));
 refused(city.parseCityEnvelope(excessive,top.catalog,top.mapping));
 const f=fixture('V1_2'),atLimit=f.pair.source+' '.repeat(8000000-f.pair.source.length);
 assert.equal(atLimit.length,8000000);mutationSeal('native-source-at-limit',atLimit);
 const accepted=await context(t,'V1_2',top,memory({source:atLimit,bound:null}));
 const before=accepted.st.pair();ok(commit(accepted));assert.equal(accepted.st.pair().source,before.source);equalNative(readCity(accepted).root,f.expected);
 const tooLarge=memory({source:mutationSeal('native-source-over-limit',atLimit+' '),bound:null}),prior=tooLarge.pair();
 refused(transport.captureCityMigration(tooLarge,{sourceKey:SOURCE_KEY,key:BOUND_KEY,lease:c.lease,catalog:top.catalog,mapping:top.mapping,expectedRuntimeRoot:c.s.root}));
 noWrite(tooLarge,prior);const raw=ok(transport.captureRecovery(tooLarge,{sourceKey:SOURCE_KEY,key:BOUND_KEY}));
 assert.ok(strings(JSON.parse(raw.text)).includes(prior.source));noWrite(tooLarge,prior);
});

test('C compatibility: heavy restore keeps native owners detached and recovery proof exact',async t=>{
 const c=await activated(t,'B500'),valid=c.st.pair().bound,source=c.st.pair().source;
 const cold=readCity(c),warm=ok(city.parseCityEnvelope(valid,top.catalog,top.mapping,cold.intake));
 equalNative(cold.root,c.f.expected,'cold heavy inverse');
 equalNative(warm.root,c.f.expected,'warm heavy inverse');
 assert.equal(warm.envelope.recovery,cold.envelope.recovery,'only the frozen recovery record is shared');
 assert.equal(ok(city.readCitySourceFence(warm.envelope)).source,source);
 assert.equal(cold.envelope.recovery.kind,'native-bound');
 const forged=JSON.parse(valid),material=JSON.parse(forged.recovery.bytes);
 material.checkpoint+=' ';
 forged.recovery.bytes=JSON.stringify(material);
 assert.equal(refused(city.parseCityEnvelope(JSON.stringify(forged),top.catalog,top.mapping,cold.intake)).reason,'city-intake-recovery-mismatch');
 const encode=recovery=>city.encodeCityEnvelope({root:warm.root,binding:warm.binding,
  meta:warm.envelope.meta,recovery,sourceFence:warm.envelope.sourceFence,intake:warm.intake,previousState:warm.envelope.state});
 assert.equal(refused(encode(forged.recovery)).reason,'city-intake-recovery-mismatch');
 let reads=0;
 const unstable={kind:'native-bound',get bytes(){return ++reads===1?warm.envelope.recovery.bytes:'{';}};
 assert.equal(ok(encode(unstable)).bytes,ok(encode(warm.envelope.recovery)).bytes,'encode uses only the validated recovery value');
 assert.equal(reads,1,'never re-read mutable recovery bytes after qualification');
 const id=activity.residentIdsForSimulation(cold.root)[0];
 const a=cold.root.people[id].actor,b=warm.root.people[id].actor;
 assert.notEqual(a,b);assert.notEqual(a.needs,b.needs);
 a.needs.hunger=a.needs.hunger===0?1:0;
 equalNative(warm.root,c.f.expected,'runtime roots and shared owners remain detached');
 assert.equal(c.st.pair().bound,valid);assert.equal(c.st.pair().source,source);
});

test('C compatibility: classic trousers keep exact recipes through city create, save, admission and fresh reopen',async t=>{
 const [{initialRecipe,editStudioRecipe},{createProfile}]=await Promise.all([
  import('../src/cas-studio-creator-model.mjs'),import('../src/trait-catalog.js')
 ]);
 for(const upper of ['male_elegantsuit01','male_casualsuit02']){
  const c=await activated(t,'V1_2'),source=c.f.pair.source,origin=copy(readCity(c).envelope.recovery);
  let s=c.s,appearance=initialRecipe('male');
  const priorVisuals=Object.fromEntries(Object.entries(s.root.people).map(([id,row])=>[id,copy(row.visual)]));
  for(const [field,value] of [['axis0',.5],['axis1',-.4],['axis2',.35],['axis3',-.8],
    ['lower','male_elegantsuit01'],['upper',upper]])appearance=editStudioRecipe(appearance,field,value);
  assert.equal(appearance.base.outfitId,'male_elegantsuit01');
  assert.deepEqual(appearance.slots.upper,{model:upper,color:'original'});
  assert.deepEqual(appearance.slots.lower,{model:'male_elegantsuit01',color:'original'});
  const created=ok(s.profile({type:'create',draft:{
   identity:{firstName:'Проверка',lastName:upper==='male_elegantsuit01'?'Пиджак':'Свитер',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance
  }})),id=created.id;
  assert.equal(typeof id,'string');assert.equal(Object.hasOwn(priorVisuals,id),false);
  assert.equal(c.st.boundWrites(),1);assert.equal(c.st.sourceWrites(),0);
  assert.deepEqual(s.root.characterLibrary.profilesById[id].appearance,appearance);
  equalNative(readCity(c).root,snap(s.root),'created profile has an exact native inverse');
  assert.equal(c.st.pair().source,source);

  // Exercise an actual changed ordinary save without manufacturing a root.
  c.st.arm();assert.ok(activity.setIndependentHouseholdControls(s.root,{paused:!s.root.paused}));
  const saved=ok(s.write());assert.equal(saved.changed,true);
  assert.equal(c.st.boundWrites(),1);assert.equal(c.st.sourceWrites(),0);
  equalNative(readCity(c).root,snap(s.root),'ordinary city save keeps the exact native state');
  const beforeAdmission=c.st.pair();s.retire();c.st.arm();s=session(c);
  noWrite(c.st,beforeAdmission);
  assert.deepEqual(s.root.characterLibrary.profilesById[id].appearance,appearance);

  const admitted=ok(s.profile({type:'admit',id}));assert.equal(admitted.id,id);
  assert.equal(c.st.boundWrites(),1);assert.equal(c.st.sourceWrites(),0);
  assert.equal(Object.hasOwn(s.root.characterLibrary.profilesById,id),false);
  assert.ok(activity.residentIdsForSimulation(s.root).includes(id));
  assert.deepEqual(s.root.people[id].visual.appearance,appearance);
  const expected=copy(snap(s.root)),oldRoot=s.root,durable=c.st.pair();
  equalNative(readCity(c).root,expected,'admission has an exact native inverse');
  s.retire();c.st.arm();const reopened=session(c);
  noWrite(c.st,durable);assert.notEqual(reopened.root,oldRoot);
  equalNative(reopened.root,expected,'fresh city reopen preserves the entire admitted native state');
  assert.deepEqual(reopened.root.people[id].visual.appearance,appearance);
  for(const [priorId,visual] of Object.entries(priorVisuals))assert.deepEqual(reopened.root.people[priorId].visual,visual);
  const checkpoint=ok(native.prepareIndependentCheckpointWrite(reopened.root));
  equalNative(ok(native.restoreIndependentCheckpointBytes(checkpoint.bytes)).root,expected,'strict native checkpoint inverse');
  assert.equal(c.st.pair().source,source,'original V1 bytes remain untouched through every city operation');
  assert.deepEqual(readCity(c).envelope.recovery,origin,'wardrobe commands retain immutable origin recovery');
 }
});


// R14: a separate bounded diagnostic after the frozen C-F12 gate. The
// inspector is never active in the actual timed acceptance samples.
// Each of the three samples uses a fresh migrated B500 authority and
// changes the same pause field as C-F12, then checks real durable adoption.
test('C diagnostic: B500 bounded CPU profile of ordinary write',{timeout:30000},async t=>{
 const {Session}=await import('node:inspector/promises');
 const limit=corpus.manifest.timings.B500.ordinaryWriteLimitMs;
 const report=[];
 for(let iteration=1;iteration<=3;iteration++){
  const c=await context(t,'B500');
  ok(commit(c));
  const s=session(c);equalNative(s.root,c.f.expected);
  const old=c.st.pair();
  assert.ok(activity.setIndependentHouseholdControls(s.root,{paused:!s.root.paused}));
  c.st.arm();
  const originalSet=c.st.setItem.bind(c.st);
  let setStart=null,setEnd=null;
  c.st.setItem=(key,value)=>{
   if(key===BOUND_KEY)setStart=performance.now();
   try{return originalSet(key,value);}
   finally{if(key===BOUND_KEY)setEnd=performance.now();}
  };
  const profiler=new Session();
  profiler.connect();
  let profile,saved,wallMs,cpu,beforeSetMs,afterSetMs,setItemMs;
  try{
   await profiler.post('Profiler.enable');
   await profiler.post('Profiler.setSamplingInterval',{interval:500});
   await profiler.post('Profiler.start');
   try{
    const cpuAt=process.cpuUsage(),at=performance.now();
    saved=s.write();
    const ended=performance.now();cpu=process.cpuUsage(cpuAt);wallMs=ended-at;
    beforeSetMs=setStart===null?null:setStart-at;
    afterSetMs=setEnd===null?null:ended-setEnd;
    setItemMs=setStart===null||setEnd===null?null:setEnd-setStart;
   }finally{
    ({profile}=await profiler.post('Profiler.stop'));
   }
  }finally{profiler.disconnect();}
  ok(saved);assert.equal(saved.writeState,'confirmed');assert.equal(saved.changed,true);
  assert.equal(c.st.boundWrites(),1);assert.equal(c.st.sourceWrites(),0);
  assert.equal(c.st.pair().source,old.source);assert.notEqual(c.st.pair().bound,old.bound);
  equalNative(readCity(c).root,snap(s.root),'profiled write retains exact durable native inverse');

  // CDP time deltas are sampling intervals, not a second wall-time gate.
  // Aggregate each frame once per sampled stack for inclusive weight,
  // and the leaf for self weight; recursive calls cannot inflate inclusive.
  const nodes=new Map(profile.nodes.map(node=>[node.id,node])),parents=new Map();
  for(const node of profile.nodes)for(const child of node.children??[])parents.set(child,node.id);
  const frameKey=node=>{
   const f=node.callFrame;
   const url=f.url.replace(/^file:\/\//,'').replace(/^.*\/lifesim-prototype\//,'');
   return (f.functionName||'(anonymous)')+' @ '+(url||'(native)')+':'+(f.lineNumber+1);
  };
  const self=new Map(),inclusive=new Map();
  const inc=(map,key,weight)=>map.set(key,(map.get(key)||0)+weight);
  const samples=profile.samples??[],deltas=profile.timeDeltas??[];
  assert.ok(samples.length>0&&samples.length===deltas.length,'actual CPU sampling witness');
  for(let i=0;i<samples.length;i++){
   const node=nodes.get(samples[i]);if(!node)continue;
   const weight=deltas[i]/1000;
   inc(self,frameKey(node),weight);
   const seen=new Set(),keys=new Set();
   let id=node.id;
   while(nodes.has(id)&&!seen.has(id)){
    seen.add(id);keys.add(frameKey(nodes.get(id)));id=parents.get(id);
   }
   for(const key of keys)inc(inclusive,key,weight);
  }
  const topRows=map=>[...map.entries()].sort((a,b)=>b[1]-a[1]).slice(0,20)
   .map(([frame,sampleWeightMs])=>({frame,sampleWeightMs:Math.round(sampleWeightMs*100)/100}));
  const row={kind:'world-02-c-b500-profile',fixture:'B500',iteration,wallMs,
   frozenLimitMs:limit,processCpuMs:(cpu.user+cpu.system)/1000,
   phases:{beforeSetMs,setItemMs,afterSetMs},sampleCount:samples.length,
   samplingIntervalUs:500,profileElapsedMs:(profile.endTime-profile.startTime)/1000,
   gcSampleWeightMs:[...self].filter(([key])=>key.startsWith('(garbage collector)')).reduce((n,[,ms])=>n+ms,0),
   topSelf:topRows(self),topInclusive:topRows(inclusive),
   scope:'Node inspector on separately migrated synthetic Map B500 write only; sample weights are approximate and inclusive overlaps. Profiled timing cannot replace C-F12, excuse a failure, or measure physical iPhone performance.'};
  console.log(JSON.stringify(row));
  report.push({iteration,wallMs,sampleCount:samples.length});
  s.retire();
 }
 console.log(JSON.stringify({kind:'world-02-c-b500-profile-complete',samples:report,frozenLimitMs:limit}));
});
