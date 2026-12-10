import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {beginCompactSocialQualification,validateCompactOwnerCheckpointBytes,beginCompactManualQualification,
 beginDetachedCompactCareWorkset,prepareCompactDraftJoinLayout,qualifyCompactLocalAction,
 advanceCompactCareOwnerAtCityClock,advanceCompactCareerOwnerAtCityClock} from '../src/independent-migration-stage.js';
import {tickIndependentSoloHousehold} from '../src/resident-activity-runtime.js';
import {queueAddressedSocial,cancelAddressedSocial,restoreIndependentSavedSocial} from '../src/resident-social-runtime.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {parkQueuedHead} from '../src/action-queue.js';
import {compactSocialFixture,nativeSocialOracle,copy,ok,raw,hash,topology} from './world-04-compact-social-fixture.mjs';

const report={qualification:'LOCAL_COMPACT_ORDINARY_SOCIAL_ONLY',quanta:0,branches:0,probes:0,fixtures:[],cases:[]};
const INPUT_SEAL={originalHash:'489351ca257d687d812d4524d945ffd0555de9427dcf31149176222658c5c4eb',
 cityStateHash:'89f9fd26de42899e703cf4130b7b2fc8ef16982ad7ed8149c777ac2b886b5428',owners:[
  {lotId:'sage-cottage',inputHash:'379c9c5079b4e9502e8e91e425033096fe9938001e249519ff0563e9bbdbba7b'},
  {lotId:'birch-court',inputHash:'b0616ad58b0f4ce86aad73e7a968260edc5cabe886b2b7a1c87adaf6d1314290'}]};
const save=()=>{if(process.env.WORLD_M3_RECEIPTS)writeFileSync(process.env.WORLD_M3_RECEIPTS,JSON.stringify(report,null,2));};
const no=(r,label)=>assert.equal(r?.ok,false,label);
const events=layout=>Object.values(layout.shared.socialGraph.pairs).flatMap(p=>p.events).sort((a,b)=>a.seq-b.seq);
const count=()=>{assert.ok(++report.quanta<=5274,'frozen total native quantum ceiling');};
function open(f,bytes=f.bytes,maximumSteps=500){
 report.branches++;return ok(beginCompactSocialQualification(bytes,{topology,address:f.address,maximumSteps})).workset;
}
function pair(f,{maximumSteps=500,label='native-pair'}={}){
 const workset=open(f,f.bytes,maximumSteps);report.branches++;
 let oracle=nativeSocialOracle(f),steps=0,expected=null;
 const record={label,lotId:f.address.lotId,inputHash:f.inputHash,operations:[],steps:[],snapshots:[],probes:[],comparisons:[]};report.cases.push(record);
 function snapshot(label,retain=true){
  const s=ok(workset.snapshot());
  if(retain)record.snapshots.push({label,steps,bytes:s.bytes,hash:hash(s.bytes),oracleBytes:raw(snapshotIndependentHousehold(oracle))});
  return s;
 }
 function compare(){
  const actual=snapshot('native-output',false),native=snapshotIndependentHousehold(oracle);
  record.comparisons.push({steps,actualHash:hash(actual.bytes),oracleHash:hash(raw(native))});
  try{assert.deepEqual(actual.layout,native,'complete retained native oracle');}
  catch(e){record.failure={steps,actualBytes:actual.bytes,oracleBytes:raw(native),error:e.message};save();throw e;}
  return actual;
 }
 return {workset,record,get oracle(){return oracle;},get steps(){return steps;},snapshot,
  enqueue(a,b,kind){
   const task=ok(workset.enqueue(a,b,kind)).task,native=queueAddressedSocial(oracle,a,b,kind);
   record.operations.push({op:'explicit-invitation',before:steps,a,b,kind,task,native});save();assert.deepEqual(task,native);
   compare();return task;
  },
  cancel(id){
   const before=snapshot('before-cancel'),result=workset.cancel(id),native=cancelAddressedSocial(oracle,id);
   record.operations.push({op:'explicit-cancel',before:steps,id,result,native});save();assert.equal(ok(result).cancelled,native);assert.equal(native,true);
   const after=compare(),expected=copy(before.layout);expected.shared.additionalSocial=null;
   assert.deepEqual(after.layout,expected,'native cancellation itself only removes the social session');return after;
  },
  probe(label){
   assert.equal(expected,null,'a prior cold next-step probe must be consumed before another input');
   const s=snapshot(label),cold=open(f,s.bytes,1);report.probes++;
   try{
    count();const result=cold.step(),row={label,before:steps,result};record.probes.push(row);save();ok(result);
    const after=ok(cold.close());row.afterBytes=after.bytes;expected={layout:after.layout,events:result.events};
   }finally{cold.dispose();}
  },
  step(){
   assert.ok(steps<maximumSteps);count();const result=workset.step();record.steps.push(result);if(!result.ok||report.quanta%25===0)save();ok(result);
   const native=[];
   try{
    count();assert.equal(tickIndependentSoloHousehold(oracle,.3,native),true);steps++;
    assert.deepEqual(result.events,native,'ordered actual native event outputs');
    const s=compare();if(expected){assert.deepEqual(s.layout,expected.layout,'retained live versus actual cold next native step');assert.deepEqual(result.events,expected.events);expected=null;}
    return s;
   }catch(e){record.failure??={steps,result,nativeEvents:native,oracleBytes:raw(snapshotIndependentHousehold(oracle)),error:e.message};save();throw e;}
  },
  close(){assert.equal(expected,null);const s=ok(workset.close());assert.deepEqual(s.layout,snapshotIndependentHousehold(oracle));record.finalBytes=s.bytes;save();oracle=null;return s;},
  dispose(){workset.dispose();oracle=null;save();}
 };
}
async function fixture(t){
 const f=await compactSocialFixture(t),current=JSON.parse(f.predecessor),selected=JSON.parse(f.selected);
 const seal={originalHash:hash(f.source),cityStateHash:hash(current.state),owners:f.owners.map(x=>({lotId:x.address.lotId,inputHash:x.inputHash}))};
 // Each actual migration creates fresh lineage/epoch identities. Preserve
 // their real bytes and binding, while freezing all native simulation data.
 report.fixtures.push({predecessor:f.predecessor,predecessorHash:hash(f.predecessor),source:f.source,owners:f.owners,waitingId:f.ids[4],seal,
  metadata:{current:current.meta,selected:selected.meta}});save();
 assert.equal(current.meta.lineageId,selected.meta.lineageId);assert.equal(current.meta.epoch,selected.meta.epoch);
 assert.equal(current.meta.generation,6);assert.equal(selected.meta.generation,1);
 assert.deepEqual(seal,INPUT_SEAL,'exact native inputs captured before any social quantum');return f;
}

test('WORLD-04 M3 actual durable compact pairs complete native talk and reverse argue with full cold outputs',async t=>{
 const input=await fixture(t);
 try{for(const f of input.owners){
  const p=pair(f),[a,b]=f.ids;
  try{
   for(const [kind,from,to] of [['talk',a,b],['argue',b,a]]){
    const before=p.snapshot('before-'+kind),previous=events(before.layout).length;
    const task=p.enqueue(from,to,kind);p.probe('queued-'+kind);
    let walked=false,using=false,completed=false;
    while(!completed){
     const prior=p.snapshot('pre-step-'+kind,false),s=p.step(),session=s.layout.shared.additionalSocial;
     if(kind==='argue'&&!using){
      assert.equal(session?.phase,'using','retained native meeting distance needs no invented reverse walk');assert.equal(session.elapsed,0);
      for(const id of f.ids)assert.deepEqual(s.layout.people[id].actor.position,prior.layout.people[id].actor.position);
     }
     if(session?.phase==='walking'&&!walked){
      assert.equal(kind,'talk');assert.notDeepEqual(s.layout.people[from].actor.position,before.layout.people[from].actor.position);
      walked=true;p.probe('walking-'+kind);
     }
     if(session?.phase==='using'&&!using){
      assert.equal(session.elapsed,0,'arrival quantum has no social benefit');assert.equal(events(s.layout).length,previous);
      using=true;p.probe('using-'+kind);
     }
     if(!session){
      const receipts=events(s.layout);assert.equal(receipts.length,previous+1,'a real refusal is not an accepted receipt');
      assert.deepEqual({type:receipts.at(-1).type,actorId:receipts.at(-1).actorId,targetId:receipts.at(-1).targetId,token:receipts.at(-1).token},
       {type:kind,actorId:from,targetId:to,token:'cas-social:'+task.seq});
      assert.ok(using);if(kind==='talk')assert.ok(walked);completed=true;
      p.probe('settled-'+kind);p.step();
     }
    }
   }
   const final=p.close();assert.deepEqual(events(final.layout).map(e=>e.type),['talk','argue']);
   assert.deepEqual(events(final.layout).map(e=>e.seq),[1,2]);
  }finally{p.dispose();}
 }}finally{input.unchanged();save();}
});

test('WORLD-04 M3 ordinary transport rejects foreign intents and keeps older executors closed',async t=>{
 const input=await fixture(t);
 try{for(const f of input.owners){
  const w=open(f,f.bytes,25),stepAlias=w.step,[a,b]=f.ids,record={label:'strict-ordinary-table',lotId:f.address.lotId,steps:[],refusals:[]};report.cases.push(record);
  const snapshot=()=>ok(w.snapshot());
  const advance=()=>{count();const result=stepAlias();record.steps.push(result);save();return ok(result);};
  const older=bytes=>{
   no(beginCompactManualQualification(bytes,{topology,address:f.address}),'manual kernel stays no-social');
   no(beginDetachedCompactCareWorkset(bytes,{topology,address:f.address}),'care workset stays no-social at ingress');
   no(prepareCompactDraftJoinLayout(bytes,{topology,address:f.address,profile:input.cityState.registry.characterLibrary.profilesById[input.ids[4]],nextResidentSerial:input.cityState.registry.nextResidentSerial}));
   const layout=JSON.parse(bytes).layout;
   no(qualifyCompactLocalAction(bytes,{topology,address:f.address,residentId:a,target:{lotId:f.address.lotId,kind:'furniture',id:'compact-toilet-1',actionId:'toilet',slot:null}}));
   for(const call of [advanceCompactCareOwnerAtCityClock,advanceCompactCareerOwnerAtCityClock])no(call(bytes,{topology,address:f.address,after:layout.clock.minutes+.3,sportsWorld:copy(layout.shared.sportsWorld)}));
  };
  try{
   const before=snapshot().bytes;
   for(const args of [[a,a,'talk'],[a,input.ids[4],'talk'],[a,'alex','talk'],[a,b,'romance.flirt'],[a,b,'talk','unknown']])no(w.enqueue(...args));
   no(w.cancel(input.ids[4]));no(w.step(.3));assert.equal(snapshot().bytes,before);
   ok(w.enqueue(a,b,'talk'));const queued=snapshot();older(queued.bytes);
   const parked=copy(queued.layout),head=parked.shared.actionQueues.byResident[a][0];
   assert.equal(parkQueuedHead(parked.shared.actionQueues,a,head.seq,'unreachable-route',parked.clock.minutes),true);
   assert.deepEqual(ok(validateCompactOwnerCheckpointBytes(raw(parked),{topology,address:f.address})).layout,parked);
   record.nativeQueueParkingPrimitiveBytes=raw(parked); // Structural custody, not an actual timeout claim.
   older(raw(parked));
   no(w.enqueue(b,a,'argue'));assert.equal(snapshot().bytes,queued.bytes);
   let active;while(!(active=snapshot()).layout.shared.additionalSocial||active.layout.shared.additionalSocial.phase!=='using'){
    assert.ok(active.steps<25,'fixed initial native using bound');advance();
   }
   older(active.bytes);assert.deepEqual(ok(validateCompactOwnerCheckpointBytes(active.bytes,{topology,address:f.address})).layout,active.layout);
   const mutations=[
    ['unknown-session',l=>{l.shared.additionalSocial.unknown=true;}],
    ...['automatic','familyIntent','familyPlan','companyIntent','physicalPlan','shared','conversation'].map(key=>[key,l=>{l.shared.additionalSocial[key]=key==='automatic'||key==='companyIntent'?true:{};}]),
    ['root-autonomy',l=>{l.autonomyEnabled=true;}],['actor-autonomy',l=>{l.people[a].actor.autonomy.enabled=true;}],
    ['branch-action',l=>{l.shared.additionalSocial.actionId='friend.confide';}],
    ['foreign-partner',l=>{l.shared.additionalSocial.partner=input.ids[4];}],['self-partner',l=>{l.shared.additionalSocial.partner=a;}],
    ['elapsed',l=>{l.shared.additionalSocial.elapsed=1000000;}],['future-created',l=>{l.shared.additionalSocial.createdAt=l.clock.minutes+1;}],
    ['out-of-world',l=>{l.people[a].actor.position={x:999,z:999};}],
    ['simultaneous-personal',l=>{l.people[a].actor.action={id:'move',phase:'walking',elapsed:0,automatic:false,x:0,z:1.5};}],
    ['duplicate-active-queue-seq',l=>{l.shared.actionQueues.byResident[a].push({seq:l.shared.additionalSocial.seq,type:'social',actionId:'talk',targetId:b});}]
   ];
   const cohortRefusals=new Set(['unknown-session','automatic','familyIntent','familyPlan','companyIntent','physicalPlan','shared','conversation','root-autonomy','actor-autonomy','branch-action','foreign-partner','self-partner','simultaneous-personal','duplicate-active-queue-seq']);
   for(const [name,edit] of mutations){
    const l=copy(active.layout);edit(l);const result=validateCompactOwnerCheckpointBytes(raw(l),{topology,address:f.address});
    record.refusals.push({name,result});save();no(result,name);
    if(cohortRefusals.has(name))assert.equal(result.reason,'checkpoint-compact-social-scope',name);
   }
   for(const [name,edit] of [
    ['unknown-command',l=>{l.shared.actionQueues.byResident[a][0].unknown=true;}],
    ['mixed-manual',l=>{l.shared.actionQueues.byResident[a][0]={seq:1,type:'move',x:0,z:1.5};l.shared.actionQueues.byResident[b].push({seq:2,type:'social',actionId:'talk',targetId:a});l.shared.actionQueues.nextSeq=3;}],
    ['branch-command',l=>{l.shared.actionQueues.byResident[a][0].type='branch';l.shared.actionQueues.byResident[a][0].actionId='friend.confide';}]
   ]){
    const l=copy(queued.layout);edit(l);const result=validateCompactOwnerCheckpointBytes(raw(l),{topology,address:f.address});
    record.refusals.push({name,result});save();no(result,name);
    assert.equal(result.reason,name==='branch-command'?'checkpoint-compact-manual-scope':'checkpoint-compact-social-scope',name);
   }
   while(snapshot().steps<25)advance();
   const end=snapshot();no(stepAlias());no(stepAlias());assert.equal(snapshot().bytes,end.bytes);
   ok(w.close());no(stepAlias());no(w.snapshot());assert.equal(w.dispose(),false);
  }finally{w.dispose();save();}
 }}finally{input.unchanged();save();}
});

test('WORLD-04 M3 real walking and using cancellation retain native effects and next explicit FIFO progress',async t=>{
 const input=await fixture(t);
 try{for(const f of input.owners)for(const phase of ['walking','using']){
  const p=pair(f,{maximumSteps:250,label:'cancel-'+phase}),[a,b]=f.ids;
  try{
   p.enqueue(a,b,'talk');let s;
   do{s=p.step();}while(s.layout.shared.additionalSocial?.phase!==phase||phase==='using'&&s.layout.shared.additionalSocial.elapsed<3);
   assert.equal(events(s.layout).length,0);p.cancel(b);const cancelled=p.snapshot('cancelled');
   no(p.workset.cancel(a));assert.equal(p.snapshot('duplicate-cancel-refused').bytes,cancelled.bytes);
   p.probe('cancel-next');p.step();
   const task=p.enqueue(b,a,'talk');assert.equal(task.seq,2);
   do{s=p.step();}while(s.layout.shared.additionalSocial||s.layout.shared.actionQueues.byResident[b].length);
   assert.equal(events(s.layout).length,1);assert.equal(events(s.layout)[0].token,'cas-social:2');
   p.probe('followup-settled');p.step();p.close();
  }finally{p.dispose();}
 }}finally{input.unchanged();save();}
});

function savedNativeProbe(f,layout){
 // Exact native inverse bootstrap for an isolated replay negative. No tick,
 // time/position/need/history edit or adoption; the live oracle is untouched.
 const detached=copy(layout),session=detached.shared.additionalSocial;detached.shared.additionalSocial=null;
 const root=nativeSocialOracle({...f,layout:detached});
 if(session)assert.equal(restoreIndependentSavedSocial(root,copy(session)),true);
 assert.deepEqual(snapshotIndependentHousehold(root),layout);return root;
}
test('WORLD-04 M3 same local social token stays owner scoped through actual compact cold completion',async t=>{
 const input=await fixture(t),[fa,fb]=input.owners,a=pair(fa,{maximumSteps:300,label:'local-token-A'}),b=pair(fb,{maximumSteps:300,label:'local-token-B'});
 let savedB=null,started=false,checked=false,sa,sb;
 try{
  a.enqueue(...fa.ids,'talk');
  while(!checked||events(sb.layout).length===0){
   sa=a.step();sb=b.step();assert.equal(sa.layout.clock.minutes,sb.layout.clock.minutes);
   if(!started&&sa.layout.shared.additionalSocial?.phase==='using'&&sa.layout.shared.additionalSocial.elapsed>=9){b.enqueue(...fb.ids,'talk');started=true;}
   if(events(sa.layout).length===1&&!checked){
    assert.ok(started);assert.equal(events(sb.layout).length,0);assert.equal(sb.layout.shared.additionalSocial?.phase,'using');
    assert.equal(sb.layout.shared.additionalSocial.seq,1);assert.equal(events(sa.layout)[0].token,'cas-social:1');
    savedB=copy(sb.layout.shared.additionalSocial);
    const own=savedNativeProbe(fb,sb.layout);own.additionalSocial=null;
    assert.equal(restoreIndependentSavedSocial(own,copy(savedB)),true);
    const leak=savedNativeProbe(fb,sb.layout);leak.additionalSocial=null;
    Object.assign(leak.socialGraph.pairs,copy(sa.layout.shared.socialGraph.pairs));
    assert.equal(restoreIndependentSavedSocial(leak,copy(savedB)),false,'isolated foreign token receipt must expose the graph-scope error');
    b.probe('B-active-after-A-settled');checked=true;
   }
  }
  assert.equal(events(sb.layout)[0].token,'cas-social:1');assert.deepEqual([events(sa.layout)[0].seq,events(sb.layout)[0].seq],[1,1],'independent local graphs, never a canonical multi-history adoption');
  const replay=savedNativeProbe(fb,sb.layout),before=raw(snapshotIndependentHousehold(replay));
  assert.equal(restoreIndependentSavedSocial(replay,copy(savedB)),false);assert.equal(raw(snapshotIndependentHousehold(replay)),before);
  b.probe('B-settled-next');a.step();b.step();assert.equal(events(b.snapshot('no-replay').layout).length,1);
  a.close();b.close();
 }finally{a.dispose();b.dispose();input.unchanged();save();}
 assert.ok(report.quanta<=5274&&report.probes<=24&&report.branches<=42);save();
});
