import test from 'node:test';
import assert from 'node:assert/strict';
import {Session} from 'node:inspector';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {acquireSaveLease,releaseSaveLease,openCity3StorageSession} from '../src/city/persistence-session.js';
import {prepareCity3CurrentEnvelope,parseCity3Envelope} from '../src/city/city3-envelope.js';
import {ok,topology,hash} from './world-04-social-lineage-fixture.mjs';
import {memory,lockProvider,SOURCE_KEY,BOUND_KEY} from './world-02-c-storage-fixture.mjs';
const read=name=>JSON.parse(readFileSync(new URL('./fixtures/world-04-native-social-'+name+'.json',import.meta.url),'utf8'));
const base=read('default-recorded').packet,pre=read('continuation-recorded').preCompletion;
const gold=read('writer-recorded').settlement;
const {targets}=read('phase-targets');
test('WORLD-04 integrated selected settlement uses the common clock once',async t=>{
 const path=process.env.WORLD_BANK_REPORT,r={observed:[]};
 function save(){
  if(!path)return;
  writeFileSync(path+'.tmp',JSON.stringify(r));renameSync(path+'.tmp',path);
 }
 const debuggerSession=new Session();
 const send=(name,params={})=>new Promise((resolve,reject)=>debuggerSession.post(name,params,(e,x)=>e?reject(e):resolve(x)));
 let session;
 try{
  const previous=ok(prepareCity3CurrentEnvelope(base.predecessor,pre.stateBytes,topology));
  assert.deepEqual(previous.parsed.layouts,pre.layouts);
  r.start=previous.bytes;save();
  const storage=memory({source:base.source,bound:r.start});
  const grant=await acquireSaveLease(lockProvider(),BOUND_KEY);assert.equal(grant.status,'held');
  const lease=grant.lease;t.after(()=>releaseSaveLease(lease));
  session=openCity3StorageSession(storage,{...topology,key:BOUND_KEY,sourceKey:SOURCE_KEY,lease});
  assert.equal(session.status,'ready',session.reason);
  const old=session.state,g=session.meta.generation;
  debuggerSession.connect();await send('Profiler.enable');
  await send('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
  r.prepared=session.prepareSocialStep(old);
  r.coverage=await send('Profiler.takePreciseCoverage');await send('Profiler.stopPreciseCoverage');
  await send('Profiler.disable');save();
  assert.equal(session.state,old);assert.equal(storage.calls.length,0);
  assert.deepEqual(ok(r.prepared).summary,gold.summary);
  const counts={advanceSportsWorld:1,settleHouseholdSportsTime:1,tickIndependentSoloHousehold:1,
   tickDetachedCompactOrdinarySocialAtClock:2,runDetachedCompactPhases:2};
  assert.deepEqual(targets.map(t=>t.name),Object.keys(counts));
  for(const t of targets){
   const url=new URL('../'+t.file,import.meta.url),src=readFileSync(url,'utf8');
   assert.equal(hash(src),t.sourceSha256);
   const scripts=r.coverage.result.filter(s=>s.url===url.href);assert.equal(scripts.length,1);
   const entries=scripts[0].functions.filter(f=>f.functionName===t.name);assert.equal(entries.length,1,t.name);
   const entry=entries[0].ranges[0];r.observed.push({name:t.name,entry});save();
   assert.deepEqual(entry,{...t.entry,count:counts[t.name]});
  }
  r.commit=session.commitSocialStep(r.prepared.preview);r.calls=storage.calls;r.pair=storage.pair();save();
  assert.equal(ok(r.commit).writeState,'confirmed');assert.equal(session.meta.generation,g+1);
  assert.deepEqual(r.calls,[{key:BOUND_KEY,value:r.pair.bound}]);assert.equal(r.pair.source,base.source);
  r.cold=ok(parseCity3Envelope(r.pair.bound,topology));save();
  assert.equal(r.cold.source,base.source);assert.equal(r.cold.envelope.recovery.bytes,base.selected);
  assert.deepEqual(r.cold.envelope.state,session.state);assert.deepEqual(session.state,gold.state);
  assert.deepEqual(r.cold.layouts,gold.layouts);
  assert.ok(session.retire());session=null;r.result='INTEGRATED_SETTLEMENT';save();
 }catch(e){r.failure=e.stack;save();throw e;}
 finally{debuggerSession.disconnect();session?.retire();}
});
