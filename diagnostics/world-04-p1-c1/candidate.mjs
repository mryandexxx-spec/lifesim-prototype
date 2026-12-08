// WORLD-04 P1 candidate qualification. Frozen R6 inputs only. Never merge.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const [baselineDir,summaryDir,developmentDir,heldoutDir,outDir,planFile,freezeFile,workflowFile]=process.argv.slice(2).map(x=>path.resolve(x));
const DT=.30,hash=x=>createHash('sha256').update(x).digest('hex'),copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const read=x=>fs.readFileSync(x);
const json=x=>JSON.parse(read(x));
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
const originalRandom=Math.random,start=performance.now(),cpu=process.cpuUsage();
let forbiddenDraws=0,group='summary',caseEvidence=null,stage='input-verification',inputs=null,completedPairs=0;
const forbid=()=>{forbiddenDraws++;throw Error('p1-unscoped-rng');};
Math.random=forbid;
fs.mkdirSync(outDir,{recursive:true});
for(const k of ['summary','development','heldout','failure'])fs.mkdirSync(path.join(outDir,k));
const write=(name,value)=>{const bytes=typeof value==='string'?value:JSON.stringify(value);const file=path.join(outDir,name);fs.writeFileSync(file,bytes,{flag:'wx'});return {file:name,bytes:Buffer.byteLength(bytes),sha256:hash(bytes)};};
const terminal=x=>{const target=path.join(outDir,'summary','terminal.json'),pending=target+'.pending';fs.writeFileSync(pending,JSON.stringify(x),{flag:'wx'});fs.renameSync(pending,target);};
function canonical(v){
 if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
 if(typeof v==='number'){assert.ok(Number.isFinite(v));return JSON.stringify(v);}
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 assert.ok(v&&Object.getPrototypeOf(v)===Object.prototype,'non-JSON tree');
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
}
function same(a,b,label){
 try{assert.deepEqual(a,b,label);}catch(e){e.message=label+'\n'+e.message;throw e;}
}
function noDraw(fn){const before=forbiddenDraws,old=Math.random;Math.random=forbid;try{const v=fn();assert.equal(forbiddenDraws,before,'caught forbidden draw');return v;}finally{Math.random=old;}}
function stream(stamp){
 let state=stamp.state,draws=stamp.draws;
 return {stamp:()=>({state,draws}),run(fn){const old=Math.random;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;draws++;return state/4294967296;};try{return fn();}finally{Math.random=old;}}};
}
const comparable=rows=>rows.map(({layoutRawSha256,...row})=>row);
const fileMatch=(record,bytes)=>{assert.equal(bytes.length,record.bytes);assert.equal(hash(bytes),record.sha256);};
try{
 assert.equal(process.argv.length,10,'baseline, summary, dev, heldout, out, plan, freeze, workflow');
 const planBytes=read(planFile),freezeBytes=read(freezeFile),jobBytes=read(workflowFile),plan=JSON.parse(planBytes),frozen=JSON.parse(freezeBytes);
 const runnerSha256=hash(read(new URL(import.meta.url))),planSha256=hash(planBytes),workflowSha256=hash(jobBytes);
 same(frozen,{schema:1,id:'WORLD-04-P1-C2',baseline:plan.baseline.commit,baselineTree:plan.baseline.tree,
  implementationCommit:plan.implementation.commit,implementationTree:plan.implementation.tree,runnerSha256,planSha256,workflowSha256},'freeze pins');
 inputs={...frozen,freezeSha256:hash(freezeBytes)};
 assert.equal(process.versions.node,'22.23.5');assert.equal(plan.baseline.node,process.versions.node);
 assert.equal(git(baselineDir,'rev-parse','HEAD'),plan.baseline.commit);
 assert.equal(git(baselineDir,'rev-parse','HEAD^{tree}'),plan.baseline.tree);
 assert.equal(git(baselineDir,'status','--porcelain','--untracked-files=all'),'');
 assert.equal(git(ROOT,'rev-parse','HEAD^'),plan.implementation.commit);
 assert.equal(git(ROOT,'rev-parse',plan.implementation.commit+'^{tree}'),plan.implementation.tree);
 assert.equal(git(ROOT,'status','--porcelain','--untracked-files=all'),'');
 same(git(ROOT,'diff','--name-only',plan.baseline.commit,'HEAD').split('\n').sort(),plan.allowlist.slice().sort(),'exact isolated changes');
 same(git(ROOT,'diff','--name-only',plan.implementation.commit,'HEAD').split('\n').sort(),plan.packetOnly.slice().sort(),'frozen implementation unchanged');
 for(const item of plan.implementation.files)assert.equal(hash(read(path.join(ROOT,item.path))),item.sha256,'candidate file pin '+item.path);
 same([plan.budget.priorReferenceAttempts,plan.budget.maxCandidateAttempts,plan.budget.maxAttemptsTotal,plan.budget.maxRunnerMinutesTotal,plan.budget.maxCostUSD,plan.budget.jobTimeoutMinutes,plan.budget.processTimeoutSeconds],[4,1,5,30,0,10,450],'budget');
 const reference=plan.reference,refTerminal=json(path.join(summaryDir,'terminal.json')),refAttempt=json(path.join(summaryDir,'attempt.json'));
 assert.equal(hash(read(path.join(summaryDir,'terminal.json'))),reference.terminalSha256);
 assert.equal(hash(read(path.join(summaryDir,'attempt.json'))),reference.attemptSha256);
 assert.equal(refTerminal.status,'VALID');assert.equal(refTerminal.completedPairs,14);assert.equal(refTerminal.ownerCount,28);assert.equal(refTerminal.forbiddenDraws,0);
 assert.equal(refAttempt.status,'VALID');assert.equal(refAttempt.exitCode,0);
 for(const [k,v] of Object.entries(reference.pins))assert.equal(refTerminal[k],v,'reference pin '+k);
 const sourceBytes=read(path.join(summaryDir,'source.json')),commonBytes=read(path.join(summaryDir,'common-city.json'));
 fileMatch(refTerminal.source,sourceBytes);fileMatch(refTerminal.commonRecord,commonBytes);
 assert.equal(hash(sourceBytes),reference.sourceSha256);assert.equal(hash(commonBytes),reference.commonSha256);
 const source=JSON.parse(sourceBytes),common=JSON.parse(commonBytes);
 assert.equal(source.manifest.length,349);assert.equal(new Set(source.manifest.map(x=>x.path)).size,349);
 for(const f of source.manifest){
  assert.ok((f.path.startsWith('src/')||['package.json','package-lock.json'].includes(f.path))&&!f.path.split('/').includes('..'));
  const original=read(path.join(baselineDir,f.path));fileMatch(f,original);
  if(!plan.implementation.files.some(x=>x.path===f.path))fileMatch(f,read(path.join(ROOT,f.path)));
 }
 assert.equal(common.catalog.cityId,reference.cityId);assert.equal(common.catalog.revision,reference.catalogRevision);
 same(common.candidateLegacyMapping,[{sourceSchema:1,lotId:common.owners[0].lotId}],'only A legacy mapping');
 same(common.catalog.legacyMappings,common.candidateLegacyMapping,'common catalog legacy scope');
 // Imports occur only after verifying the exact baseline bytes and candidate packet.
 const imp=(dir,f)=>import(pathToFileURL(path.join(dir,f)).href);
 async function api(dir){
  const [m,r,c,o,g,t]=await Promise.all([
   imp(dir,'src/household.js'),imp(dir,'src/resident-registry.js'),imp(dir,'src/city/catalog.js'),
   imp(dir,'src/city/native-effect-owner.js'),imp(dir,'src/independent-migration-stage.js'),imp(dir,'src/resident-activity-runtime.js')]);
  const {createNeighborhoodTopology}=await imp(dir,'src/city/neighborhood-content.js');
  const topA=ok(createNeighborhoodTopology()),bRaw=copy(common.catalog);
  // B's old-compatible mapping is used ONLY to replay the sealed single-root
  // oracle/direct-native differential; never passed to candidate stage authority.
  bRaw.legacyMappings=[{sourceSchema:1,lotId:common.owners[1].lotId}];
  const topB={ok:true,catalog:ok(c.createCityCatalog(bRaw)).catalog,mapping:copy(common.oracleTransport.B.mapping)};
  same(topA.mapping,common.oracleTransport.A.mapping,'baseline A oracle transport');
  assert.equal(topB.catalog.revision,common.oracleTransport.B.revision);
  const {ownedEffectKey}=await imp(dir,'src/city/effect-address.js');
  return {...m,...r,...o,...g,...t,topA,topB,ownedEffectKey};
 }
 const native=await api(baselineDir),candidateNative=await api(ROOT);
 const {createP1Machine}=await imp(ROOT,'src/city/p1-staged-city.js');
 assert.equal(forbiddenDraws,0);
 const spatialByHid={[common.owners[0].householdId]:candidateNative.topA.spatial};
 const hidA=common.owners[0].householdId,hidB=common.owners[1].householdId;
 function verifyGroup(dir,name){
  const manifestBytes=read(path.join(dir,'manifest.json')),manifest=JSON.parse(manifestBytes),sealed=refTerminal.groups[name],pin=reference.groups[name];
  assert.equal(hash(manifestBytes),pin.manifestSha256);assert.equal(hash(manifestBytes),sealed.manifestSha256);assert.equal(manifestBytes.length,sealed.manifestBytes);
  assert.equal(manifest.group,name);assert.equal(manifest.pairCount,7);assert.equal(manifest.ownerCount,14);assert.equal(manifest.files.length,43);
  for(const [k,v] of Object.entries(reference.pins))assert.equal(manifest[k],v,'group pin '+k);
  const names=new Set();
  for(const f of manifest.files){
   assert.ok(f.file.startsWith(name+'/')&&!f.file.slice(name.length+1).includes('/')&&!f.file.includes('..'));
   const local=f.file.slice(name.length+1);assert.ok(!names.has(local));names.add(local);fileMatch(f,read(path.join(dir,local)));
  }
  same(fs.readdirSync(dir).sort(),[...names,'manifest.json'].sort(),'exact group inventory');
  const report=json(path.join(dir,'report.json'));assert.equal(report.results.length,14);assert.equal(report.pairs.length,7);
  for(const [k,v] of Object.entries(reference.pins))assert.equal(report[k],v,'report pin '+k);
  same(report.source,refTerminal.source,'report source');same(report.commonRecord,refTerminal.commonRecord,'report common');
  const cases=plan.cases.flatMap(c=>c.seeds.filter(seed=>pin.seeds.includes(seed)).map(seed=>[c.id,seed]));
  same(report.pairs.map(x=>[x.caseId,x.seed]),cases,'frozen pair order');
  same(report.results.map(x=>[x.caseId,x.seed,x.role]),cases.flatMap(([c,s])=>[[c,s,'A'],[c,s,'B']]),'frozen owner enumeration');
  const load=(record,text=false)=>{
   const known=manifest.files.find(x=>x.file===record.file);same(record,known,'exact file record');
   const b=read(path.join(dir,record.file.slice(name.length+1)));fileMatch(record,b);return text?b.toString('utf8'):JSON.parse(b);
  };
  return {report,load,manifestSha256:hash(manifestBytes)};
 }
 function directObserve(a,r,top,random,i){
  const t=r.minutes,n=r.financialHistory.nextId,home=copy(r.homeMarket.orders),pantry=copy(r.kitchen.pantryDeliveries),leagueBefore=copy(r.sportsWorld);
  const events=random.run(()=>a.advanceHouseholdRuntime(r,DT,null,a.captureNativeEffectOwner(r,top)));
  assert.equal(r.minutes,t+DT);
  const count=r.financialHistory.nextId-n;assert.ok(count>=0&&count<=r.financialHistory.entries.length);
  const receipts=copy(count?r.financialHistory.entries.slice(-count):[]);
  const arrivedHome=home.filter(x=>!r.homeMarket.orders.some(y=>y.id===x.id)),arrivedPantry=pantry.filter(x=>!r.kitchen.pantryDeliveries.some(y=>y.id===x.id));
  const leagueAfter=copy(r.sportsWorld);assert.equal(leagueAfter.seasonId,leagueBefore.seasonId);
  const prior=new Map(leagueBefore.results.map(x=>[x.id,x])),completed=leagueAfter.results.filter(x=>!prior.has(x.id));
  for(const [id,row] of prior)same(leagueAfter.results.find(x=>x.id===id),row,'direct prior league');
  const layout=JSON.stringify(noDraw(()=>a.snapshotIndependentHousehold(r)));
  return {step:i,before:t,after:r.minutes,events:copy(events??[]),receipts,arrivedHome,arrivedPantry,
   layoutCanonicalSha256:hash(canonical(JSON.parse(layout))),layoutRawSha256:hash(layout),
   league:{before:hash(JSON.stringify(leagueBefore)),after:hash(JSON.stringify(leagueAfter)),seasonId:leagueAfter.seasonId,completed},rng:random.stamp()};
 }
 function direct(a,row,initial,steps,controls=null){
  const top=row.role==='A'?a.topA:a.topB,spatial=row.role==='A'?a.topA.spatial:null;
  const r=noDraw(()=>ok(a.restoreIndependentCheckpointBytes(initial,{spatial})).root);
  const random=stream(row.initialRng);
  if(controls)assert.ok(noDraw(()=>a.setIndependentHouseholdControls(r,controls)));
  const before=ok(a.prepareIndependentCheckpointWrite(r)).bytes,trace=[];
  if(controls?.paused){
   for(let i=0;i<2;i++)same(random.run(()=>a.advanceHouseholdRuntime(r,DT,null,a.captureNativeEffectOwner(r,top)))??[],[],'direct pause events');
   assert.equal(ok(a.prepareIndependentCheckpointWrite(r)).bytes,before);same(random.stamp(),row.initialRng,'direct pause RNG');
  }else for(let i=0;i<steps;i++)trace.push(directObserve(a,r,top,random,i));
  const bytes=ok(a.prepareIndependentCheckpointWrite(r)).bytes;
  return {trace,bytes,layout:JSON.parse(bytes).layout,rng:random.stamp()};
 }
 function machine(inputRows,{catalogRaw=common.catalog,controlled=inputRows[0].address.householdId,spatials=spatialByHid,expectedRevision=reference.catalogRevision}={}){
  return noDraw(()=>createP1Machine({catalogRaw,expectedRevision,controlledHouseholdId:controlled,inputs:inputRows,spatials}));
 }
 function toTrace(item,offset=0){
  return {step:item.step+offset,before:item.before,after:item.after,events:item.events,receipts:item.receipts,arrivedHome:item.arrivedHome,arrivedPantry:item.arrivedPantry,
   layoutCanonicalSha256:hash(canonical(JSON.parse(item.layout))),layoutRawSha256:hash(item.layout),
   league:{before:hash(JSON.stringify(item.leagueBefore)),after:hash(JSON.stringify(item.leagueAfter)),seasonId:item.leagueAfter.seasonId,completed:item.completed},rng:item.rng};
 }
 function verifyWindow(m,result,rows,expectedTraces,{offset=0,finals=null}={}){
  assert.equal(result.ok,true,JSON.stringify({reason:result.reason,witness:result.witness,stack:result.stack}));
  assert.equal(result.staleRejected,true);assert.equal(result.trace.length,expectedTraces[0].length);assert.equal(result.counts.length,result.trace.length);
  const ordered=[...rows].sort((a,b)=>a.known.owner.householdId.localeCompare(b.known.owner.householdId));
  const ids=ordered.map(r=>r.known.owner.householdId),out={};
  for(let i=0;i<rows.length;i++){
   const row=rows[i],hid=row.known.owner.householdId;
   const actual=result.trace.map(x=>toTrace(x[hid],offset));same(comparable(actual),comparable(expectedTraces[i]),'exact native trace '+row.role);
   out[hid]=actual;
   if(finals){
    same(m.projection(hid),finals[i],'final full native layout '+row.role);
    same(m.inspect().state.rng[hid],actual.at(-1).rng,'final RNG '+row.role);
   }
  }
  const expectedSink=[],keys=new Set();
  for(let i=0;i<result.trace.length;i++){
   const count=result.counts[i];
   same([count.step,count.clockCalls,count.leagueCalls],[i,1,1],'one clock and one actual league call');
   same(Object.keys(count.actors),ids,'one owner phase per household');
   for(const row of ordered){
    const hid=row.known.owner.householdId,t=result.trace[i][hid];
    same(count.actors[hid].slice().sort(),row.known.active.slice().sort(),'one actual actor advance');
    for(const [kind,values] of [['event',t.events],['finance',t.receipts],['delivery.home',t.arrivedHome],['delivery.pantry',t.arrivedPantry]]){
     for(const value of values){
      const owner={schema:1,cityId:common.catalog.cityId,...row.known.owner};
      if(kind!=='event'){
       same([value.ownedEffect.cityId,value.ownedEffect.householdId,value.ownedEffect.dwellingId,value.ownedEffect.lotId,value.ownedEffect.domain,value.ownedEffect.effectId],
        [owner.cityId,owner.householdId,owner.dwellingId,owner.lotId,kind,value.id],'actual full effect destination');
       const key=candidateNative.ownedEffectKey(value.ownedEffect);assert.ok(!keys.has(key),'duplicate effect emitted');keys.add(key);
      }
      expectedSink.push({step:i,owner,kind,value});
     }
    }
   }
  }
  same(result.sink,expectedSink,'buffered actual outputs');
  return out;
 }
 // Result.sink was already compared to exact reference-backed trace rows.
 // Independently inspect the committed envelope, not just the returned buffer.
 function verifyPublishedWindow(m,result,before){
  const after=m.inspect();
  assert.equal(after.generation,before.generation+1,'one committed generation per successful window');
  same(after.sink,[...before.sink,...result.sink],'actual accumulated committed sink');
  const keys=after.sink.filter(x=>x.kind!=='event').map(x=>candidateNative.ownedEffectKey(x.value.ownedEffect));
  assert.equal(new Set(keys).size,keys.length,'duplicate effect in published accumulated sink');
  return {generationBefore:before.generation,generationAfter:after.generation,publishedRows:after.sink.length,
   publishedSinkSha256:hash(canonical(after.sink)),uniqueEffectKeys:keys.length};
 }
 function expectCreationRefusal(inputRows,reason,options={}){
  let error=null;try{machine(inputRows,options);}catch(e){error=e;}
  assert.ok(error,'unsafe city accepted');if(typeof reason==='string')assert.equal(error.message,reason);else assert.match(error.message,reason);
  return error.message;
 }
 function expectAbort(m,options,reason){
  const before=m.bytes(),failed=m.execute(options);
  assert.equal(failed.ok,false,'unsafe stage accepted');assert.equal(failed.reason,reason,JSON.stringify(failed.witness));
  assert.equal(failed.unchanged,true);assert.equal(failed.staleRejected,true);assert.equal(m.bytes(),before,'aborted stage changed committed bytes or output sink');
  return failed;
 }
 function inputWith(input,edit){
  const envelope=JSON.parse(input.bytes),address=copy(input.address);edit(envelope.layout,address);
  return {address,bytes:JSON.stringify(envelope),rng:copy(input.rng)};
 }
 function negativeControls(rows,items,traces,finals,pair){
  const result={},[a,b]=items,[ar,br]=rows;
  // Duplicated household membership / lot / known identities: actual native
  // B schema1 fixtures with distinct transport addresses, not descriptor-only mocks.
  if(pair.caseId==='bill-midnight'&&pair.seed===101){
   const bAsA=(d,l)=>inputWith(b,(layout,address)=>{
    const old=layout.activeDwellingId;layout.activeDwellingId=d;for(const link of Object.values(layout.linksByResident))if(link.dwellingId===old)link.dwellingId=d;
    address.householdId=hidA;address.dwellingId=d;address.lotId=l;
   });
   const options={spatials:{}};
   result.duplicateDwelling=expectCreationRefusal([bAsA(b.address.dwellingId,a.address.lotId),b],'p1-duplicate-dwelling',options);
   result.duplicateLot=expectCreationRefusal([bAsA(a.address.dwellingId,b.address.lotId),b],'p1-duplicate-lot',options);
   result.duplicateKnownPerson=expectCreationRefusal([bAsA(a.address.dwellingId,a.address.lotId),b],'p1-duplicate-known-person',options);
   const duplicateWaiting=inputWith(a,l=>{
    const library=JSON.parse(b.bytes).layout.shared.characterLibrary;l.nextResidentSerial=library.nextResidentSerial;l.shared.characterLibrary=copy(library);
   });
   result.duplicateWaitingProfile=expectCreationRefusal([duplicateWaiting,b],'p1-duplicate-known-person');
   result.missingResidence=expectCreationRefusal([inputWith(a,l=>{delete l.linksByResident[ar.known.active[0]];}),b],/^(checkpoint-|p1-)/);
   result.staleCatalog=expectCreationRefusal(items,'p1-stale-catalog',{expectedRevision:reference.catalogRevision+1});
   const graphProbe=expectAbort(machine(items),{steps:1,fault:{kind:'graph-readonly'}},'p1-graph-readonly-probe-complete');
   assert.equal(graphProbe.witness.phase,'graph-readonly');assert.equal(graphProbe.witness.nativeReadParity,true);
   assert.ok(graphProbe.witness.inactiveHistoryOnly>0&&graphProbe.witness.activeNotHistoryOnly>0);
   same(graphProbe.witness.denied,['persons','pairs','history-add','history-delete','history-clear','index-set','index-delete','index-clear','index-entry-add','index-entry-clear','index-replace','history-replace','index-callback','history-callback','native-map-set','native-set-add'],'native metadata mutation refusals');
   result.nativeGraphMetadataReadOnly=graphProbe.witness;
   for(const [kind,reason] of [['foreign-token','p1-foreign-or-missing-token'],['missing-token','p1-foreign-or-missing-token'],['duplicate-phase','p1-duplicate-or-out-of-order-phase'],['duplicate-iterator','p1-duplicate-native-iterator'],['duplicate-actor','p1-duplicate-actor'],['duplicate-league','p1-duplicate-global-phase']]){
    assert.equal(traces[0][0].league.completed.length,0,'duplicate phase negative includes no-due step');
    const m=machine(items);expectAbort(m,{steps:1,fault:{kind}},reason);result[kind]=true;
   }
  }
  if(pair.caseId==='sports-due'&&pair.seed===101){
   assert.ok(traces[0][0].league.completed.length>0,'actual due sports witness');
   expectAbort(machine(items),{steps:1,fault:{kind:'omit-league'}},'p1-missing-global-phase');result.omittedDueLeague=true;
  }
  if(pair.caseId==='work-valid'&&pair.seed===101){
   const bad=inputWith(a,l=>{const tag=l.shared.homeMarket.orders[0].ownedEffect;Object.assign(tag,b.address);});
   result.foreignDestination=expectCreationRefusal([bad,b],'p1-foreign-or-untagged-effect');
   const m=machine(items),due=pair.due.step,windowBefore=m.inspect();
   assert.ok(due>0);
   const failed=expectAbort(m,{steps:traces[0].length,fault:{kind:'after-first-due',step:due}},'p1-injected-after-first-due');
   assert.equal(failed.witness.phase,'fault-after-first-due');assert.equal(failed.witness.step,due);assert.ok(failed.witness.secondPostNotStarted);
   assert.equal(failed.witness.stagedSalary.length,1);assert.equal(failed.witness.arrivedHome.length,1);assert.equal(failed.witness.arrivedPantry.length,1);
   const retry=m.execute({steps:traces[0].length});verifyWindow(m,retry,rows,traces,{finals});
   const windowPublished=verifyPublishedWindow(m,retry,windowBefore);
   const whole=m.inspect();
   assert.equal(whole.sink.filter(x=>x.step===due&&x.kind!=='event').length,6,'six real due effects in committed sink');
   result.windowFault={witness:failed.witness,retry:true,published:windowPublished};
   // Separate one-step transaction exactly at the real same-due boundary.
   const one=machine(items),prefixBefore=one.inspect(),prefix=one.execute({steps:due});
   verifyWindow(one,prefix,rows,traces.map(t=>t.slice(0,due)));
   const prefixPublished=verifyPublishedWindow(one,prefix,prefixBefore),oneBefore=one.inspect();
   const oneFailed=expectAbort(one,{steps:1,fault:{kind:'after-first-due',step:0}},'p1-injected-after-first-due');
   assert.equal(oneFailed.witness.phase,'fault-after-first-due');
   assert.equal(oneFailed.witness.stagedSalary.length,1);assert.equal(oneFailed.witness.arrivedHome.length,1);assert.equal(oneFailed.witness.arrivedPantry.length,1);assert.ok(oneFailed.witness.secondPostNotStarted);
   const oneRetry=one.execute({steps:1});verifyWindow(one,oneRetry,rows,traces.map(t=>t.slice(due,due+1)),{offset:due});
   const onePublished=verifyPublishedWindow(one,oneRetry,oneBefore),afterRetry=one.inspect();
   assert.equal(afterRetry.sink.slice(oneBefore.sink.length).filter(x=>x.kind!=='event').length,6,'six real due effects published once on retry');
   const rest=traces[0].length-due-1;assert.ok(rest>0);
   const tail=one.execute({steps:rest});verifyWindow(one,tail,rows,traces.map(t=>t.slice(due+1)),{offset:due+1,finals});
   const tailPublished=verifyPublishedWindow(one,tail,afterRetry),stitched=one.inspect();
   same(stitched.state,whole.state,'split and uninterrupted committed city parity');
   const globalSteps=(rows,offset)=>rows.map(x=>({...x,step:x.step+offset}));
   same([...globalSteps(stitched.sink.slice(0,oneBefore.sink.length),0),
    ...globalSteps(stitched.sink.slice(oneBefore.sink.length,afterRetry.sink.length),due),
    ...globalSteps(stitched.sink.slice(afterRetry.sink.length),due+1)],whole.sink,'actual accumulated journal equals uninterrupted commit after local step normalization');
   result.oneStepFault={witness:oneFailed.witness,retry:true,prefixPublished,onePublished,tailPublished,committedJournalParity:true};
   const altered=copy(retry);altered.trace[due][hidA].receipts=[];
   assert.throws(()=>verifyWindow(m,altered,rows,traces,{finals}));result.missingActualSalaryDetected=true;
  }
  return result;
 }
 const seals={};
 for(const [name,dir] of [['development',developmentDir],['heldout',heldoutDir]]){
  group=name;stage='artifact-verification';caseEvidence=null;
  const {report,load,manifestSha256}=verifyGroup(dir,name),outcomes=[],negativeReceipts={},caseRecords=[];
  for(const pair of report.pairs){
   stage='candidate-case';caseEvidence={caseId:pair.caseId,seed:pair.seed};
   const rows=report.results.filter(x=>x.caseId===pair.caseId&&x.seed===pair.seed);
   same(rows.map(x=>x.role),['A','B'],'pair owner order');same(rows.map(x=>x.known.owner),pair.owners,'pair addresses');
   const initial=rows.map(x=>load(x.initial,true)),traces=rows.map(x=>load(x.trace)),finals=rows.map(x=>load(x.final).layout),steps=traces[0].length;
   const spec=plan.cases.find(c=>c.id===pair.caseId);assert.equal(steps,spec.steps);assert.equal(traces[1].length,steps);
   const items=rows.map((r,i)=>({address:r.known.owner,bytes:initial[i],rng:r.initialRng}));
   const x3Oracle=[],pauseOracle=[],single=[],singleWitnesses=[],directWitnesses=[],measurements=[];
   const caseStarted=performance.now();
   function measured(label,fn){const t=performance.now(),c=process.cpuUsage();const value=fn();measurements.push({label,wallMs:performance.now()-t,cpu:process.cpuUsage(c),rss:process.memoryUsage().rss});return value;}
   // Actual pinned, unmodified native baseline replay + exact native split
   // driver's pass-to-pass differential. These are isolated test oracles.
   for(let j=0;j<2;j++){
    const row=rows[j],baseline=measured('baseline-'+row.role,()=>direct(native,row,initial[j],steps)),patched=measured('ordinary-candidate-'+row.role,()=>direct(candidateNative,row,initial[j],steps));
    same(comparable(baseline.trace),comparable(traces[j]),'sealed baseline replay trace');
    assert.equal(hash(JSON.stringify(baseline.trace)),row.replay.rawTraceSha256,'sealed replay raw trace digest');
    same(baseline.layout,finals[j],'sealed baseline final tree');assert.equal(hash(baseline.bytes),row.replay.rawFinalSha256);
    same(baseline.rng,row.endRng,'sealed baseline RNG');
    same(patched,baseline,'unchanged ordinary native driver exact differential');
    const paused=direct(native,row,initial[j],0,{paused:true}),fast=direct(native,row,initial[j],3,{speed:3});
    assert.equal(hash(JSON.stringify(fast.trace)),row.x3.traceSha256,'sealed speed3 oracle');
    same(fast.rng,row.x3.endRng,'sealed x3 RNG');
    same(direct(candidateNative,row,initial[j],0,{paused:true}),paused,'native paused differential');
    same(direct(candidateNative,row,initial[j],3,{speed:3}),fast,'native x3 differential');
    pauseOracle.push(paused);x3Oracle.push(fast);directWitnesses.push({role:row.role,baseline,patched,paused,fast});
    const one=machine([items[j]]),run=measured('staged-single-'+row.role,()=>one.execute({steps}));
    const compared=verifyWindow(one,run,[row],[traces[j]],{finals:[finals[j]]});
    single.push(compared[row.known.owner.householdId]);singleWitnesses.push({role:row.role,run,final:one.projection(row.known.owner.householdId)});
   }
   if(pair.caseId==='work-collision'){
    for(let j=0;j<2;j++)assert.ok(single[j].flatMap(x=>x.receipts).some(x=>x.kind==='salary'&&x.delta>0));
    const a=rows[0].positive.salary,b=rows[1].positive.salary;assert.equal(a.sourceId,b.sourceId);assert.equal(a.id,b.id);
    const reason=expectCreationRefusal(items,'p1-employment-collision');
    const evidence=write(name+'/'+pair.caseId+'-'+pair.seed+'.json',{caseId:pair.caseId,seed:pair.seed,referenceInputs:pair.inputs,reason,directWitnesses,singleWitnesses,measurements,caseWallMs:performance.now()-caseStarted});caseRecords.push(evidence);
    outcomes.push({caseId:pair.caseId,seed:pair.seed,disposition:'EXPECTED_COLLISION_REFUSAL',reason,actualSingleOwners:2,evidence});
   }else{
    const city=machine(items),result=measured('staged-pair',()=>city.execute({steps})),actual=verifyWindow(city,result,rows,traces,{finals});
    for(let j=0;j<2;j++)same(comparable(actual[items[j].address.householdId]),comparable(single[j]),'adding neighbor changes single-home trajectory');
    const pause=machine(items);pause.controls({paused:true});const pausedBytes=pause.bytes();
    for(let j=0;j<2;j++)same(pause.projection(items[j].address.householdId),pauseOracle[j].layout,'native pause projection');
    for(let j=0;j<2;j++){const v=pause.execute({steps:1});assert.equal(v.paused,true);assert.equal(v.unchanged,true);same([v.trace,v.counts,v.sink],[[],[],[]],'pause no effects');assert.equal(pause.bytes(),pausedBytes);}
    const fast=machine(items),manual=machine(items);fast.controls({speed:3});manual.controls({speed:3});
    const fx=fast.execute({steps:3,driver:'x3'}),mx=manual.execute({steps:3,driver:'explicit'});
    verifyWindow(fast,fx,rows,x3Oracle.map(x=>x.trace),{finals:x3Oracle.map(x=>x.layout)});
    verifyWindow(manual,mx,rows,x3Oracle.map(x=>x.trace),{finals:x3Oracle.map(x=>x.layout)});
    same(fx,mx,'three canonical steps vs explicit steps');assert.equal(fast.bytes(),manual.bytes());
    if(pair.caseId==='work-valid'){
     const x=actual[hidA][pair.due.step],y=actual[hidB][pair.due.step];
     assert.equal(x.receipts.filter(r=>r.kind==='salary').length,1);assert.equal(y.receipts.filter(r=>r.kind==='salary').length,1);
     assert.ok(x.receipts[0].delta>0&&y.receipts[0].delta>0);assert.notEqual(x.receipts[0].sourceId,y.receipts[0].sourceId);
     assert.equal(x.arrivedHome[0].id,y.arrivedHome[0].id);assert.equal(x.arrivedHome[0].instanceId,y.arrivedHome[0].instanceId);assert.equal(x.arrivedPantry[0].id,y.arrivedPantry[0].id);
     const keys=[...x.receipts,...x.arrivedHome,...x.arrivedPantry,...y.receipts,...y.arrivedHome,...y.arrivedPantry].map(r=>candidateNative.ownedEffectKey(r.ownedEffect));assert.equal(new Set(keys).size,6);
    }
    if(name==='development'){
     const negative=negativeControls(rows,items,traces,finals,pair);Object.assign(negativeReceipts,negative);
     if(pair.caseId==='work-valid'&&pair.seed===101){
      const reordered=copy(common.catalog);for(const k of ['lots','districts','edges','portals'])reordered[k].reverse();
      const reverse=machine([...items].reverse(),{catalogRaw:reordered,controlled:hidB});
      const repeated=reverse.execute({steps});verifyWindow(reverse,repeated,rows,traces,{finals});same(repeated,result,'catalog/order/control independence');negativeReceipts.reorderedCatalogAndControl=true;
     }
    }
    const evidence=write(name+'/'+pair.caseId+'-'+pair.seed+'.json',{caseId:pair.caseId,seed:pair.seed,referenceInputs:pair.inputs,directWitnesses,singleWitnesses,
     result,finals:Object.fromEntries(items.map(x=>[x.address.householdId,city.projection(x.address.householdId)])),
     x3:{driver:fx,explicit:mx,finals:Object.fromEntries(items.map(x=>[x.address.householdId,fast.projection(x.address.householdId)]))},
     pause:{unchanged:true,projections:Object.fromEntries(items.map(x=>[x.address.householdId,pause.projection(x.address.householdId)]))},
     measurements,caseWallMs:performance.now()-caseStarted});caseRecords.push(evidence);
    outcomes.push({caseId:pair.caseId,seed:pair.seed,disposition:'EXACT_MULTI_OWNER_PARITY',evidence,
     clockAndLeagueCalls:result.counts.length,actorCount:result.counts.reduce((n,x)=>n+Object.values(x.actors).reduce((a,b)=>a+b.length,0),0),
     traceSha256:Object.fromEntries(Object.entries(actual).map(([hid,t])=>[hid,hash(canonical(comparable(t)))])),
     finalSha256:Object.fromEntries(items.map(x=>[x.address.householdId,hash(canonical(city.projection(x.address.householdId)))])),
     sinkSha256:hash(canonical(result.sink)),x3:true,pause:true,singleHomeDifferential:true});
   }
   completedPairs++;
  }
  assert.equal(outcomes.length,7);assert.equal(outcomes.filter(x=>x.disposition==='EXPECTED_COLLISION_REFUSAL').length,1);
  assert.equal(outcomes.filter(x=>x.disposition==='EXACT_MULTI_OWNER_PARITY').length,6);
  if(name==='development'){
   same(Object.keys(negativeReceipts).sort(),plan.requiredNegativeReceipts.slice().sort(),'every candidate negative actually executed');
  }else same(negativeReceipts,{},'no heldout-specific tuning controls');
  assert.equal(caseRecords.length,7);
  const reportRecord=write(name+'/report.json',{...inputs,referenceManifestSha256:manifestSha256,outcomes,negativeReceipts,caseRecords});
  for(const record of [...caseRecords,reportRecord])fileMatch(record,read(path.join(outDir,record.file)));
  const manifestRecord=write(name+'/manifest.json',{...inputs,group:name,referenceManifestSha256:manifestSha256,files:[...caseRecords,reportRecord],pairCount:7});
  fileMatch(manifestRecord,read(path.join(outDir,manifestRecord.file)));
  same(fs.readdirSync(path.join(outDir,name)).sort(),[...caseRecords,reportRecord,manifestRecord].map(x=>x.file.split('/').at(-1)).sort(),'candidate raw evidence inventory');
  seals[name]={referenceManifestSha256:manifestSha256,report:reportRecord,manifest:manifestRecord,pairCount:outcomes.length};
 }
 assert.equal(completedPairs,14);assert.equal(forbiddenDraws,0);
 group='summary';stage='complete';caseEvidence=null;
 terminal({schema:1,status:'PASS',scope:'CANDIDATE_P1_ONLY',...inputs,completedPairs,exactMultiOwnerPairs:12,expectedCollisionRefusals:2,
  groups:seals,forbiddenDraws,wallMs:performance.now()-start,cpu:process.cpuUsage(cpu),memory:process.memoryUsage()});
 console.log(JSON.stringify({candidateP1:'PASS',completedPairs,exactMultiOwnerPairs:12,expectedCollisionRefusals:2}));
}catch(error){
 const status=['input-verification','artifact-verification'].includes(stage)?'INVALID':'FAIL';
 const detail=write('failure/error.json',{stage,group,caseEvidence,completedPairs,message:String(error?.message??error).slice(0,200000),stack:String(error?.stack??'').slice(0,200000)});
 terminal({schema:1,status,scope:'CANDIDATE_P1_ONLY',inputs,stage,group,completedPairs,forbiddenDraws,errorRecord:detail,wallMs:performance.now()-start,cpu:process.cpuUsage(cpu)});
 // Do not leak raw heldout cases or values in console. Reviewer gets sealed
 // failure artifact; an incomplete run never becomes an admissible PASS.
 console.error(JSON.stringify({candidateP1:status,stage,group,completedPairs}));process.exitCode=1;
}finally{Math.random=originalRandom;}
