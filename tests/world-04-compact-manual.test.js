import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {beginCompactManualQualification,validateCompactOwnerCheckpointBytes,prepareCompactDraftJoinLayout,qualifyCompactLocalAction,beginDetachedCompactCareWorkset,advanceCompactCareOwnerAtCityClock,advanceCompactCareerOwnerAtCityClock} from '../src/independent-migration-stage.js';
import {copy,ok,raw,hash,topology,fixtures,WAVES} from './world-04-compact-manual-fixture.mjs';
const inputs=fixtures(),receipts=[],totals={quanta:0,fullBranches:0,shortBranches:0},no=(r,reason)=>{assert.equal(r?.ok,false);if(reason)assert.equal(r.reason,reason);};
const FROZEN_INPUT_HASH='cef4d4e054ae46cedf56b723df8e52f18ebb56681f12127b526ba4b9817c38e0';
assert.equal(hash(inputs),FROZEN_INPUT_HASH,'exact pre-experiment frozen native inputs');
assert.equal(hash(inputs.map(({routes,...physical})=>physical)),'d63e41c3767a8c82763fe671a59cd69af192c3d0a3b5bbcd9a1a6553c2d166d6','original physical data commands and schedule unchanged');
const recoveryOrigin=JSON.parse(readFileSync(new URL('./fixtures/world-04-compact-bed-recovery.json',import.meta.url)));
const guardedFixture=f=>f.lotId==='birch-court'&&f.n===4;
const idle=rows=>rows.every(r=>!r.action&&!r.pending.length&&!r.blocked.length);
const careBlocked=(row,kind)=>row.blocked.filter(t=>t.type==='object'&&t.actionId===kind);
function save(){if(process.env.WORLD_M2_RECEIPTS)writeFileSync(process.env.WORLD_M2_RECEIPTS,JSON.stringify({inputHash:hash(inputs),totals,receipts},null,2));}
function step(w){totals.quanta++;assert.ok(totals.quanta<=29196);const r=w.step();if(!r.ok){const e=new Error(r.reason);e.nativeFailure=r;throw e;}return r;}
function start(f,bytes=f.bytes,max=800){return ok(beginCompactManualQualification(bytes,{topology,address:f.address,maximumSteps:max})).workset;}
function branch(f,kind,{mode='care',queued=null,probes=false}={}){
 totals.fullBranches++;const w=start(f,queued??f.bytes),trace=[],used=new Set(),done=new Set(),slots=new Set(),retry=[],snapshots=[];
 let observed,steps=0,ops=0,phase='staging',cancelled=false,expected=null,maxReservations=0,firstUse=null,last=[],minStoredPoseDistance=Infinity;const sampled=new Set(),crossings=[],completionMemories=[],parkTransitions=[];
 const snapshot=label=>{const s=ok(w.snapshot());snapshots.push({label,steps:s.steps,hash:hash(s.bytes),bytes:s.bytes});return s;};
 const enqueue=(id,c)=>{ops++;const r=ok(w.enqueue(id,c));trace.push({op:'enqueue',id,task:r.task,steps});return r;};
 const probe=label=>{const s=snapshot(label),cold=start(f,s.bytes,1);totals.shortBranches++;try{step(cold);expected=ok(cold.snapshot()).layout;}finally{cold.dispose();}sampled.add(label);};
 try{
  if(queued)observed=snapshot('queued-cold').observed;
  else{
   for(let i=0;i<f.ids.length;i++){
    enqueue(f.ids[i],mode==='door'?f.sites[i]:f.care[kind]);
    if(mode!=='door')enqueue(f.ids[i],f.vacate[i]);
   }
   const s=snapshot('queued');queued=s.bytes;observed=s.observed;
  }
  for(let quantum=1;quantum<=800;quantum++){
   if(mode!=='door'&&WAVES.includes(quantum)){
    for(let i=0;i<f.ids.length;i++)for(const parked of careBlocked(observed[i],kind)){
     assert.ok(!done.has(f.ids[i]),'never retry a completed care');ops++;const r=ok(w.retry(f.ids[i],parked.seq));
     retry.push({stepBefore:quantum,id:f.ids[i],oldSeq:parked.seq,newSeq:r.task.seq});assert.ok(r.task.seq>parked.seq);
     enqueue(f.ids[i],f.vacate[i]);
    }
    observed=ok(w.snapshot()).observed;
   }
   const r=step(w);steps=r.steps;observed=r.observed;last.push(r);if(last.length>10)last.shift();
   for(let i=0;i<observed.length;i++)for(let j=i+1;j<observed.length;j++)minStoredPoseDistance=Math.min(minStoredPoseDistance,Math.hypot(observed[i].position.x-observed[j].position.x,observed[i].position.z-observed[j].position.z));
   if(expected){assert.deepEqual(ok(w.snapshot()).layout,expected,'actual retained live root versus cold next quantum');expected=null;}
   const owners=observed.filter(a=>a.action?.id===kind);maxReservations=Math.max(maxReservations,owners.length);
   assert.ok(owners.length<=(kind==='bed'?2:1)||mode==='door','native reservation capacity');
   if(kind==='bed'){
    const activeSlots=owners.map(a=>a.action.bedSlot);assert.equal(new Set(activeSlots).size,activeSlots.length);
    activeSlots.forEach(s=>slots.add(s));
    if(owners.filter(a=>a.action.phase==='using').length===2&&!sampled.has('both-halves-using')){snapshot('both-halves-using');sampled.add('both-halves-using');}
   }
   for(let i=0;i<observed.length;i++){
    const a=observed[i],b=r.prior[i];
    if(a.action?.id===kind&&a.action.phase==='using'){
     used.add(a.id);if(!firstUse)firstUse={steps,minutes:r.minutes,id:a.id};
    }
    if(b.action?.id===kind&&b.action.phase==='using'&&a.action?.id!==kind){
     assert.ok(!careBlocked(a,kind).length,'parking is not completion');assert.ok(!done.has(a.id),'no duplicate completion');
     const actual=snapshot('completed/'+a.id),memories=actual.layout.people[a.id].actor.mind.memories.filter(m=>m.id===kind);
     assert.equal(memories.length,1,'exactly one actual native rememberAction completion');assert.equal(memories[0].at,r.minutes);
     done.add(a.id);completionMemories.push({id:a.id,memory:memories[0],steps});trace.push({op:'completed',id:a.id,steps,event:a.event});
    }
    if(mode==='door'&&phase==='opposing'){
     const t=f.thresholds[i],from=b.position,to=a.position;
     if((from.z-t.front)*(to.z-t.front)<=0&&to.z!==from.z&&(to.z-from.z)*t.toSide>0){
      const x=from.x+(to.x-from.x)*(t.front-from.z)/(to.z-from.z);
      assert.ok(x>t.minX+.25&&x<t.maxX-.25,'actual crossing through OWN native aperture');
      assert.ok(!crossings.some(c=>c.id===a.id),'no repeated threshold crossing');crossings.push({id:a.id,openingId:t.openingId,x,z:t.front,direction:t.toSide,steps});
     }
    }
   }
   if(mode==='cancel'&&!cancelled&&observed[0].action?.id===kind&&observed[0].action.phase==='using'){
    const before=copy(observed[0].needs);assert.equal(ok(w.cancelActor(f.ids[0])).cancelled,true);cancelled=true;
    const s=snapshot('cancel');assert.deepEqual(s.observed[0].needs,before);assert.ok(!s.layout.people[f.ids[0]].actor.mind.memories.some(m=>m.id===kind));observed=s.observed;
    trace.push({op:'cancel',id:f.ids[0],steps});
    if(probes)probe('cancel-next');
   }else if(probes&&mode!=='cancel'){
    if(observed.some(a=>a.action?.phase==='walking')&&!sampled.has('walking'))probe('walking');
    else if(mode!=='door'&&observed.some(a=>a.action?.phase==='using')&&!sampled.has('using')){assert.ok(steps<100);probe('using');}
    else if(mode==='door'&&phase==='opposing'&&observed.some(a=>a.action?.phase==='walking')&&!sampled.has('opposing'))probe('opposing');
   }
   if(mode==='park'){
    const previous=r.prior.find(a=>a.id==='resident_4'),current=observed.find(a=>a.id==='resident_4');
    if(!previous.blocked.some(t=>t.seq===11)&&current.blocked.some(t=>t.seq===11)){
     assert.equal(steps,239,'actual bounded native guard transition');
     assert.equal(previous.action?.id,'move');assert.equal(previous.action.phase,'walking');
     assert.deepEqual(current.blocked,[recoveryOrigin.expectedParked]);
     assert.deepEqual(current.position,previous.position,'parking cannot invent movement');
     assert.equal(current.action,null);assert.equal(current.pending.length,0);
     assert.equal(current.event,'Маршрут недоступен; задание отложено');
     parkTransitions.push({steps,prior:previous,observed:current});
    }
    if(steps>=239){
     assert.deepEqual(current.blocked,[recoveryOrigin.expectedParked],'exact original parked intent remains in custody');
     assert.equal(current.action,null);assert.equal(current.pending.length,0);
     assert.notEqual(current.event,'Пришёл в выбранное место','parked move is never reported as arrival');
    }
    if(steps===625)assert.equal(snapshot('native-recovery-origin').bytes,recoveryOrigin.bytes,'regenerate the checked-in PUBLIC synthetic native history');
   }
   if(observed.some(a=>a.blocked.length)&&!sampled.has('parked')){snapshot('parked');sampled.add('parked');}
   if(mode==='door'&&phase==='staging'&&idle(observed)){
    for(let i=0;i<f.ids.length;i++){
     assert.ok(Math.hypot(observed[i].position.x-f.sites[i].x,observed[i].position.z-f.sites[i].z)<.12);
     enqueue(f.ids[i],f.opposing[i]);
    }
    phase='opposing';observed=ok(w.snapshot()).observed;trace.push({op:'opposing',steps});continue;
   }
   if(idle(observed)&&!(mode==='door'&&phase!=='opposing'))break;
  }
  if(mode==='park'){
   assert.ok(guardedFixture(f)&&kind==='bed');assert.equal(steps,800);assert.equal(parkTransitions.length,1);
   assert.ok(idle(observed.filter(a=>a.id!=='resident_4')),'other three native vacates complete');
   assert.deepEqual(observed,recoveryOrigin.expectedControlObservedAt800,'exact original guarded terminal outcome');
  }else assert.ok(idle(observed),'all native intents must complete and vacate; parked is not complete');
  if(mode==='door'){
   assert.equal(new Set(crossings.map(c=>c.id)).size,f.ids.length,'every actor actually passed its native door in the opposite direction');
   for(let i=0;i<f.ids.length;i++)assert.ok(Math.hypot(observed[i].position.x-f.opposing[i].x,observed[i].position.z-f.opposing[i].z)<.12);
  }else{
   for(let i=0;i<f.ids.length;i++){
    if(!(mode==='cancel'&&i===0)){assert.ok(used.has(f.ids[i]),'real native use');assert.ok(done.has(f.ids[i]),'real native completion');}
    else assert.ok(!done.has(f.ids[i]),'cancel is not completion');
    if(!(mode==='park'&&f.ids[i]==='resident_4'))assert.ok(Math.hypot(observed[i].position.x-f.vacate[i].x,observed[i].position.z-f.vacate[i].z)<.12,'actual vacate');
   }
   assert.ok(ops<=32);if(kind==='bed'){assert.equal(slots.size,2,'two real distinct native bed halves');assert.ok(sampled.has('both-halves-using'),'actual simultaneous native two-half use');}
  }
  if(probes)assert.equal(sampled.has(mode==='cancel'?'cancel-next':'walking'),true);
  const final=ok(w.close());
  if(mode==='park'){assert.equal(final.layout.shared.actionQueues.nextSeq,15);assert.deepEqual(final.observed.find(a=>a.id==='resident_4').blocked,[recoveryOrigin.expectedParked]);}
  if(mode!=='door')for(let i=0;i<f.ids.length;i++)assert.equal(final.layout.people[f.ids[i]].actor.mind.memories.filter(m=>m.id===kind).length,mode==='cancel'&&i===0?0:1);
  return {ok:true,queued,layout:final.layout,bytes:final.bytes,summary:{nativeOutcome:mode==='park'?'parked':'completed-or-cancelled',allVacatesComplete:mode!=='park',parkTransitions,steps,ops,phase,maxReservations,minStoredPoseDistance,slots:[...slots],used:[...used],done:[...done],completionMemories,crossings,firstUse,retry,snapshots,trace}};
 }catch(e){return {ok:false,queued,error:e.message,summary:{steps,ops,phase,used:[...used],done:[...done],completionMemories,crossings,retry,snapshots,trace,last,nativeFailure:e.nativeFailure}};}
 finally{w.dispose();}
}
function positive(f,kind,mode='care'){
 const name=[mode,f.lotId,f.n,kind].join('/'),a=branch(f,kind,{mode,probes:true});
 const b=a.queued?branch(f,kind,{mode,queued:a.queued}):{ok:false,error:'no valid queued checkpoint; control not started'};
 let equal=false,error;
 if(a.ok&&b.ok)try{assert.deepEqual(a.layout,b.layout);equal=true;}catch(e){error=e.message;}
 receipts.push({name,sourceHash:f.sourceHash,continuous:a.summary,cold:b.summary,continuousBytes:a.bytes,coldBytes:b.bytes,ok:a.ok&&b.ok&&equal,error:a.error??b.error??error});save();
 console.log('WORLD_M2_CASE '+JSON.stringify({name,ok:a.ok&&b.ok&&equal,steps:[a.summary?.steps,b.summary?.steps],error:a.error??b.error??error}));
 return a.ok&&b.ok&&equal;
}
test('WORLD-04 M2 actual double-bed contention on two authored compact lots',()=>{
 const results=inputs.filter(f=>(f.n===2||f.n===4)&&!guardedFixture(f)).map(f=>positive(f,'bed'));assert.ok(results.every(Boolean));
});
test('WORLD-04 M2 native bed conflict preserves the parked manual move and exact cold state',()=>{
 assert.ok(positive(inputs.find(guardedFixture),'bed','park'));
});
test('WORLD-04 M2 actual single-resource contention on two authored compact lots',()=>{
 const results=[];for(const f of inputs.filter(f=>f.n===4))for(const kind of ['fridge','shower','toilet','sofa'])results.push(positive(f,kind));assert.ok(results.every(Boolean));
});
test('WORLD-04 M2 actual opposing doorway passages preserve native physical limits',()=>{
 const results=inputs.filter(f=>f.n===2||f.n===4).map(f=>positive(f,'move','door'));assert.ok(results.every(Boolean));
});
test('WORLD-04 M2 cancellation scope refusals finite budget and explicit unsaved-guard negative',()=>{
 const results=inputs.filter(f=>f.n===2).map(f=>positive(f,'sofa','cancel'));
 const f=inputs.find(f=>f.n===1),w=start(f),original=f.bytes,before=ok(w.snapshot()).bytes,id=f.ids[0];
 try{
  for(const [who,c] of [[id,{type:'social',actionId:'talk',targetId:'alex'}],['resident_999',f.care.sofa],
   [id,{...f.care.shower,showerSinging:true}],[id,{...f.care.sofa,unknown:true}],
   [id,{...f.care.sofa,targetInstanceId:'home-sofa-999'}],[id,{type:'move',x:999,z:999}],
   [id,{type:'object',actionId:'tv'}]])no(w.enqueue(who,c));
  no(w.retry(id,999));no(w.cancelActor('resident_999'));no(w.step(.3));assert.equal(ok(w.snapshot()).bytes,before);
  no(validateCompactOwnerCheckpointBytes(before,{topology,address:{...f.address,lotId:'sun-court'}}));
  no(validateCompactOwnerCheckpointBytes(before,{topology:{...topology,catalog:copy(topology.catalog)},address:f.address}));
  ok(w.enqueue(id,f.care.sofa));const queued=ok(w.snapshot()),l=queued.layout;
  no(prepareCompactDraftJoinLayout(queued.bytes,{topology,address:f.address,profile:f.waitingProfile,nextResidentSerial:l.nextResidentSerial}),'checkpoint-compact-join-scope');
  no(qualifyCompactLocalAction(queued.bytes,{topology,address:f.address,residentId:id,target:{lotId:f.lotId,kind:'furniture',id:f.care.sofa.targetInstanceId,actionId:'sofa',slot:null}}));
  no(beginDetachedCompactCareWorkset(queued.bytes,{topology,address:f.address}));
  for(const [advance,reason] of [[advanceCompactCareOwnerAtCityClock,'checkpoint-compact-step-scope'],[advanceCompactCareerOwnerAtCityClock,'checkpoint-compact-career-scope']])no(advance(queued.bytes,{topology,address:f.address,after:l.clock.minutes+.3,sportsWorld:copy(l.shared.sportsWorld)}),reason);
  const legal=copy(l);legal.shared.world.furniture.instances[0].x+=.1;
  assert.deepEqual(ok(validateCompactOwnerCheckpointBytes(raw(legal),{topology,address:f.address})).layout,legal,'native-valid furniture placement remains valid');
  for(const change of [x=>{x.shared.actionQueues.byResident[id][0].unknown=true;},x=>{x.autonomyEnabled=true;},x=>{x.people[id].actor.autonomy.enabled=true;},x=>{x.shared.world.construction.starterShell.east+=1;},
   x=>{x.shared.actionQueues.byResident[id][0]={...x.shared.actionQueues.byResident[id][0],actionId:'shower',showerSinging:true};}]){
   const bad=copy(l);change(bad);no(validateCompactOwnerCheckpointBytes(raw(bad),{topology,address:f.address}));
  }
  const alias=ok(beginCompactManualQualification(before,{topology,address:f.address,maximumSteps:1})).workset,stepAlias=alias.step;
  try{
   ok(alias.enqueue(id,f.care.bed));totals.shortBranches++;totals.quanta++;ok(stepAlias());no(alias.step());no(stepAlias());
   const active=ok(alias.snapshot());assert.equal(active.steps,1);assert.equal(active.layout.people[id].actor.action.id,'bed');
   no(beginDetachedCompactCareWorkset(active.bytes,{topology,address:f.address}));
   no(advanceCompactCareOwnerAtCityClock(active.bytes,{topology,address:f.address,after:active.layout.clock.minutes+.3,sportsWorld:copy(active.layout.shared.sportsWorld)}),'checkpoint-compact-step-scope');
   for(const change of [x=>{x.people[id].actor.action.unknown=true;},x=>{x.people[id].actor.action.automatic=true;},x=>{x.people[id].actor.action.showerSinging=true;},
    x=>{x.people[id].actor.activitySession={kind:'unsupported'};}]){const bad=copy(active.layout);change(bad);no(validateCompactOwnerCheckpointBytes(raw(bad),{topology,address:f.address}));}
   alias.dispose();no(stepAlias());
  }finally{alias.dispose();}
  assert.equal(f.bytes,original);
 }finally{w.dispose();}
 // Timer negative: fixed cut148, then at most32 matched steps. No retries.
 const timer=inputs.find(f=>f.n===4&&f.lotId==='sage-cottage'),live=start(timer,timer.bytes,180);totals.fullBranches++;
 let cold,firstUse=null,cut,last,difference=null;
 try{
  for(let i=0;i<timer.ids.length;i++){ok(live.enqueue(timer.ids[i],timer.care.sofa));ok(live.enqueue(timer.ids[i],timer.vacate[i]));}
  for(let i=1;i<=148;i++){last=step(live);if(!firstUse&&last.observed.some(a=>a.action?.id==='sofa'&&a.action.phase==='using'))firstUse=i;}
  cut=ok(live.snapshot());assert.ok(firstUse*.3>3.9,'actual first sofa route exceeds frozen negative precondition');
  assert.ok(last.observed[0].action?.id==='sofa'&&last.observed[0].action.phase==='using');
  assert.ok(last.observed.slice(1).every(a=>a.pending.some(t=>t.actionId==='sofa')&&!a.blocked.length));
  cold=start(timer,cut.bytes,32);totals.fullBranches++;assert.deepEqual(ok(cold.snapshot()).layout,cut.layout);
  for(let i=1;i<=32;i++){
   const a=step(live),b=step(cold);
   if(JSON.stringify(a.observed)!==JSON.stringify(b.observed)){
    const ls=ok(live.snapshot()),cs=ok(cold.snapshot());
    const expected=copy(cs.layout.shared.actionQueues),moves=[];
    assert.ok(Object.values(expected.blockedByResident).every(rows=>!rows.length));
    for(const id of timer.ids)for(const parked of ls.layout.shared.actionQueues.blockedByResident[id]){
     assert.equal(parked.blockedReason,'resource-busy');assert.equal(parked.blockedAt,a.minutes);
     const {blockedReason,blockedAt,...intent}=parked,original=cut.layout.shared.actionQueues.byResident[id].find(t=>t.seq===parked.seq);
     assert.deepEqual(intent,original);assert.equal(intent.actionId,'sofa');
     assert.deepEqual(expected.byResident[id][0],intent,'same ORIGINAL pending head, no loss/reallocation');
     expected.byResident[id].shift();expected.blockedByResident[id].push(parked);moves.push({id,seq:parked.seq,blockedAt});
    }
    assert.ok(moves.length>0,'specific pending-to-resource-busy timing difference');
    assert.deepEqual(ls.layout.shared.actionQueues,expected,'ONLY the expected preserved native intents change queue lanes');
    const left=copy(ls.layout),right=copy(cs.layout);delete left.shared.actionQueues;delete right.shared.actionQueues;
    assert.deepEqual(left,right,'all other data, needs, receipts and effects remain EXACT at first divergence');
    difference={afterCut:i,moves,live:a.observed,cold:b.observed,liveBytes:ls.bytes,coldBytes:cs.bytes,liveHash:hash(ls.bytes),coldHash:hash(cs.bytes)};break;
   }
  }
  assert.ok(difference,'native unsaved guard-age must show the predeclared timing negative');
  receipts.push({name:'timer-negative/sage/4/sofa',ok:true,cut:148,firstUse,cutBytes:cut.bytes,cutHash:hash(cut.bytes),difference});
 }catch(e){receipts.push({name:'timer-negative/sage/4/sofa',ok:false,error:e.message,firstUse,cutHash:cut&&hash(cut.bytes),last});results.push(false);}
 finally{live.dispose();cold?.dispose();save();}
 assert.ok(totals.fullBranches<=38&&totals.shortBranches<=36&&totals.quanta<=29196);save();assert.ok(results.every(Boolean));
});
