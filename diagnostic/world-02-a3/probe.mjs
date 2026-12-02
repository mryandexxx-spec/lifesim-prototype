import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../../src/household.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite} from '../../src/independent-migration-stage.js';
import {setIndependentHouseholdControls} from '../../src/resident-activity-runtime.js';
import {readV1Save,writeV1Save} from '../../src/qsk-09-save-safety.js';
import {createProfile} from '../../src/trait-catalog.js';
import {encode,decode,inspect,exportConflict,commit,V1,BOUND} from './recovery.mjs';
const old='aa783f0a6f02e9b2be21463b7925a524cb7f50a8',base='22e1c26c022694db4bc62d03d8f42c12be163ef7';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:8*1024*1024}).trimEnd();
const hash=s=>createHash('sha256').update(s).digest('hex');
const print=(kind,details)=>console.log(JSON.stringify({kind,...details}));
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.ok(x?.ok,x?.reason);return x;};
assert.equal(git('rev-parse',old+':src/game.js'),'9a14e43049ac178a7dfcbfb69b1917ff0082af20');
assert.equal(git('rev-parse',base+':src/game.js'),'82859678df1ae564d8cec5d9ef56dc009fd8c275');
for(const rev of [old,base])assert.equal(git('rev-parse',rev+':src/qsk-09-save-safety.js'),'81595a92ea5f32b7237fe7e75077f4d019097c87');
const historical=git('show',old+':src/game.js'),current=git('show',base+':src/game.js');
function slice(source,start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a);return source.slice(a,b);
}
const oldSave=slice(historical,'function save(silent = false) {','// GC-04/09: do not retrofit');
const currentWriter=slice(current,'function writeGameCandidate(next=game){','function verifyIndependentStorage(){');
assert.ok(oldSave.includes('writeV1Save(localStorage,SAVE_KEY,game)'));
assert.ok(currentWriter.includes('registry-active-in-another-tab'));
// Execute exact old and current source slices with only unrelated UI/boot
// dependencies stubbed. Underlying qsk module blob is identical in both.
const oldFn=new Function('localStorage','SAVE_KEY','game','writeV1Save',`
 let saveStorageLocked=false,saveFailureNotified=false,savedBiographyKeys=new Set();
 const canWriteGameSave=()=>true,toast=()=>{},biographyFactKeys=()=>[];
 const BIOGRAPHY_DEFINITIONS={};
 ${oldSave}
 return save(true);
`);
const currentFn=new Function('localStorage','SAVE_KEY','registryReleaseKey','game','writeV1Save',`
 let saveStorageLocked=false;const mobR4QA=false,canWriteGameSave=()=>true;
 ${currentWriter}
 return writeGameCandidate(game);
`);
print('historical-functions',{oldSHA256:hash(oldSave),currentSHA256:hash(currentWriter),scope:'exact save writer functions with UI and boot stubs'});
function memory(source,bound=null){
 const data=new Map([[V1,source]]);if(bound!==null)data.set(BOUND,bound);
 return {data,writes:0,hook:null,readHook:null,getItem(k){if(this.readHook)this.readHook(k);return data.get(k)??null;},setItem(k,v){if(this.hook)this.hook(k,v);this.writes++;data.set(k,v);}};
}
const fresh=newHousehold('2026-12-01');setHouseholdAutonomy(fresh,false);
const raw=JSON.stringify(loadHousehold(copy(fresh),'2026-12-01'));
const s=memory(raw),native=openIndependentStorageSession(s,V1,BOUND,{allowPortableBackup:true});
assert.equal(native.status,'ready',native.reason);ok(native.write());
const draft={identity:{firstName:'Test',lastName:'Resident',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
const created=ok(native.profile({type:'create',draft}));ok(native.profile({type:'admit',id:created.id}));
const checkpoint=ok(prepareIndependentCheckpointWrite(native.root)).bytes;
const catalog={districts:['d-z','d-a'],lots:[{id:'lot-z',districtId:'d-z'},{id:'lot-a',districtId:'d-a'}],activeLotId:'lot-z'};
const city=encode({source:raw,checkpoint,catalog,revision:1});
const decodedCity=ok(decode(city));
const serializedAgain=ok(prepareIndependentCheckpointWrite(decodedCity.root)).bytes;
assert.deepEqual(JSON.parse(serializedAgain),JSON.parse(checkpoint));
assert.equal(decodedCity.envelope.checkpoint,checkpoint);
print('native-roundtrip',{valuesExact:true,originalBytesRetained:true,reserializedBytesEqual:serializedAgain===checkpoint,originalSHA256:hash(checkpoint),reserializedSHA256:hash(serializedAgain)});
assert.ok(decode(city).root.people[created.id]);
assert.ok(setIndependentHouseholdControls(native.root,{paused:!native.root.paused}));
const nextCheckpoint=ok(prepareIndependentCheckpointWrite(native.root)).bytes;
const next=encode({source:raw,checkpoint:nextCheckpoint,catalog,revision:2});
assert.ok(decode(next).ok,decode(next).reason);
print('fixtures',{sourceSHA256:hash(raw),citySHA256:hash(city),nextSHA256:hash(next),resident:created.id});
const legacy=copy(readV1Save(s,V1).value);legacy.shop.credits+=77;
// Separate key only remains invisible to historical current bound reader.
const separate=memory(raw,s.getItem(BOUND));separate.data.set(V1+'.city-v2',city);
assert.equal(openIndependentStorageSession(separate,V1,BOUND).status,'ready');
const same=memory(raw,city);
assert.equal(openIndependentStorageSession(same,V1,BOUND).status,'locked');
assert.equal(currentFn(same,V1,BOUND,legacy,writeV1Save).reason,'registry-active-in-another-tab');
assert.equal(same.writes,0);
assert.equal(oldFn(same,V1,legacy,writeV1Save),true);
assert.equal(same.getItem(BOUND),city);
assert.notEqual(same.getItem(V1),raw);
const changed=same.getItem(V1);
const writes=same.writes;
assert.equal(inspect(same).status,'recovery');
const evidence=JSON.parse(ok(exportConflict(same)).text);
assert.equal(evidence.cityBytes,city);assert.equal(evidence.originalV1,raw);assert.equal(evidence.divergentV1,changed);
assert.equal(same.writes,writes);
assert.equal(commit(same,city,next,true).reason,'stale-or-invalid');
assert.equal(same.getItem(V1),changed);assert.equal(same.getItem(BOUND),city);
print('old-writer-recovery',{separateKeyUnsafe:true,sameKeyLocks:true,currentGuard:true,oldWriterMutatedSource:true,exactBothBranches:true,readOnly:true});
// Preflight conflict, no lease, stale generation and invalid data.
const normal=memory(raw,city);
assert.equal(commit(normal,city,next,false).reason,'lease-required');
assert.equal(commit(normal,next,next,true).reason,'stale-or-invalid');
assert.equal(commit(normal,city,city,true).reason,'stale-or-invalid');
assert.equal(normal.writes,0);
for(const mutate of [e=>{e.extra=1;},e=>{e.checkpoint='{}';},e=>{e.source='{}';},e=>{e.catalog.activeLotId='missing';}]){
 const bad=JSON.parse(city);mutate(bad);const bytes=JSON.stringify(bad);
 assert.equal(decode(bytes).ok,false);
 const broken=memory(raw,bytes);
 assert.equal(inspect(broken).status,'locked');assert.equal(exportConflict(broken).ok,false);assert.equal(broken.writes,0);
}
ok(commit(normal,city,next,true));assert.equal(normal.getItem(BOUND),next);assert.equal(normal.getItem(V1),raw);
// Actual old writer interleaves after final comparison, before city setItem.
const raced=memory(raw,city);
raced.hook=(k,v)=>{if(k===BOUND){raced.hook=null;assert.equal(oldFn(raced,V1,legacy,writeV1Save),true);}};
assert.equal(commit(raced,city,next,true).reason,'recovery-required');
assert.equal(raced.getItem(BOUND),next);
assert.equal(inspect(raced).status,'recovery');
const conflict=JSON.parse(ok(exportConflict(raced)).text);
assert.equal(conflict.cityBytes,next);assert.equal(conflict.divergentV1,changed);
const quota=memory(raw,city);quota.hook=()=>{throw Object.assign(Error('quota'),{name:'QuotaExceededError'});};
assert.equal(commit(quota,city,next,true).reason,'quota-unchanged');assert.equal(quota.getItem(BOUND),city);
const unreadable=memory(raw,city);
unreadable.hook=()=>{unreadable.readHook=()=>{throw Error('postcommit readback');};};
assert.equal(commit(unreadable,city,next,true).reason,'recovery-required');
unreadable.readHook=null;assert.equal(unreadable.getItem(BOUND),next);assert.equal(inspect(unreadable).status,'ready');
print('interleaving',{preflightConflict:true,staleGeneration:true,leaseRequired:true,oldWriterDuringCommit:true,committedButAmbiguous:true,quotaUnchanged:true,invalidEnvelopeNegatives:4,automaticMerge:false});
print('result',{scope:'diagnostic Node recovery envelope and exact historical save slices; not full UI or browser qualification',migration:'HOLD'});
