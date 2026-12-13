import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {beginAggregateZeroObservation} from './world-04-zero-phase-observer.mjs';

const read=name=>JSON.parse(readFileSync(new URL('./fixtures/world-04-native-social-'+name+'-recorded.json',import.meta.url),'utf8')).packet;
const late=read('late'),base=read('default'),path=process.env.WORLD_BANK_REPORT,r={cases:[]};
function save(){
 if(path){writeFileSync(path+'.tmp',JSON.stringify(r));renameSync(path+'.tmp',path);}
}
test('WORLD-04 day boundary guards refuse wrong days and preserve paused bytes',async t=>{
 const observer=await beginAggregateZeroObservation(true);r.observer=observer.evidence;save();
 try{
  const owner=await import('../src/city/city3-owner-state.js');
  const envelope=await import('../src/city/city3-envelope.js');
  const session=await import('../src/city/persistence-session.js');
  const {applySocialEvent}=await import('../src/social-graph.js');
  const {topology,ok,copy}=await import('./world-04-social-lineage-fixture.mjs');
  const {memory,lockProvider,SOURCE_KEY,BOUND_KEY}=await import('./world-02-c-storage-fixture.mjs');
  await observer.compile();save();
  function check(name,value,reason){
   r.cases.push({name,value});save();assert.equal(value.ok,false);assert.equal(value.reason,reason);
  }
  check('ordinary-cross',owner.projectCity3OrdinarySocialStep(late.selected,JSON.stringify(late.state),topology),'city3-social-step-scope');
  check('day-ordinary',owner.projectCity3OrdinarySocialDayRollover(base.selected,JSON.stringify(base.state),topology),'city3-social-step-scope');
  const layouts=copy(late.layouts);
  for(const l of Object.values(layouts)){
   l.clock.paused=true;
   for(const [id,clock] of Object.entries(l.runtimeClockByResident??{}))
    if(Object.hasOwn(l.people,id)&&l.linksByResident[id]?.dwellingId===l.activeDwellingId)clock.paused=true;
  }
  const paused=ok(owner.projectCityOwnerLayouts(late.selected,JSON.stringify(late.state),layouts,topology));
  const inner=' \n'+paused.bytes+'\n';
  const p=ok(owner.projectCity3OrdinarySocialDayRollover(late.selected,inner,topology));
  assert.equal(p.bytes,inner);assert.deepEqual(p.layouts,layouts);assert.equal(p.summary.steps,0);
  const wrap=ok(envelope.prepareCity3CurrentEnvelope(late.predecessor,paused.bytes,topology));
  const bound=' \n'+wrap.bytes+'\n';
  const outer=ok(envelope.prepareCity3SocialDayRollover(bound,topology));
  assert.equal(outer.bytes,bound);assert.equal(outer.changed,false);assert.deepEqual(outer.parsed.layouts,layouts);
  r.paused={inner,p,bound,outer};save();
  const storage=memory({source:late.source,bound}),grant=await session.acquireSaveLease(lockProvider(),BOUND_KEY);
  assert.equal(grant.status,'held');const lease=grant.lease;t.after(()=>session.releaseSaveLease(lease));
  const s=session.openCity3StorageSession(storage,{...topology,key:BOUND_KEY,sourceKey:SOURCE_KEY,lease});
  assert.equal(s.status,'ready',s.reason);
  try{
   const state=s.state,meta=s.meta;
   const reply=ok(s.prepareSocialDayRollover(state));
   assert.equal(reply.preview,null);assert.equal(reply.changed,false);assert.equal(reply.summary.steps,0);
   assert.equal(reply.writeState,'not-attempted');assert.equal(state,s.state);assert.equal(meta,s.meta);
   r.paused.session={reply,pair:storage.pair(),calls:storage.calls};save();
   assert.deepEqual(storage.pair(),{source:late.source,bound});assert.equal(storage.calls.length,0);
  }finally{s.retire();}
  const f=late.owners[0],local=layouts[f.address.householdId];
  const receipt=applySocialEvent(local.shared.socialGraph,{actorId:f.ids[0],targetId:f.ids[1],type:'gift.accepted',at:1439.9});
  assert.equal(receipt.seq,1);
  const floor=ok(owner.projectCityOwnerLayouts(late.selected,paused.bytes,layouts,topology));
  r.floor={receipt,bytes:floor.bytes};save();
  assert.deepEqual(ok(owner.restoreCityOwnerState(late.selected,floor.bytes,topology)).layouts,layouts);
  check('paused-floor',owner.projectCity3OrdinarySocialDayRollover(late.selected,floor.bytes,topology),'city3-social-origin-floor');
  await observer.finish();assert.equal(r.observer.observed.length,6);
  r.result='DAY_GUARDS';save();
 }catch(e){r.failure=e.stack;await observer.failureSnapshot();save();throw e;}
 finally{await observer.close();save();}
});
