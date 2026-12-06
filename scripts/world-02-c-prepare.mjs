/** Synthetic WORLD-02 C input preparation. Imports only pinned baseline code.
 * Run this before ANY candidate module/test import. --verify never regenerates.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,existsSync,readdirSync,statSync,chmodSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const PLAN_PATH='tests/fixtures/world-02-c-input-plan.json';
const SELF_PATH='scripts/world-02-c-prepare.mjs';
const arg=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1];};
const output=resolve(arg('--out')||process.env.WORLD02_C_CORPUS_DIR||join(ROOT,'.world02-c-corpus'));
const hash=text=>createHash('sha256').update(text).digest('hex');
const json=value=>JSON.stringify(value,null,2)+'\n';
const copy=value=>JSON.parse(JSON.stringify(value));
const ok=value=>{assert.equal(value?.ok,true,value?.reason||'expected native success');return value;};
const git=(...args)=>execFileSync('git',args,{cwd:ROOT,encoding:'utf8',maxBuffer:64*1024*1024}).trimEnd();
const rawGit=(...args)=>execFileSync('git',args,{cwd:ROOT,encoding:'utf8',maxBuffer:64*1024*1024});
const dimensions=text=>({utf16:text.length,utf8:Buffer.byteLength(text,'utf8'),sha256:hash(text)});
const walk=dir=>readdirSync(dir).sort().flatMap(name=>{const p=join(dir,name);return statSync(p).isDirectory()?walk(p):[p];});
const log=value=>console.log(JSON.stringify(value));
const plan=JSON.parse(readFileSync(join(ROOT,PLAN_PATH),'utf8'));
assert.equal(plan.kind,'world-02-c-synthetic-input-plan');
assert.equal(plan.schema,1);

function verifyCorpus(){
 const manifestText=readFileSync(join(output,'manifest.json'),'utf8');
 const sealed=readFileSync(join(output,'manifest.sha256'),'utf8').trim();
 assert.equal(hash(manifestText),sealed,'immutable corpus manifest hash');
 if(process.env.WORLD02_C_CORPUS_SHA256)assert.equal(sealed,process.env.WORLD02_C_CORPUS_SHA256);
 const manifest=JSON.parse(manifestText);
 assert.equal(manifest.kind,'world-02-c-synthetic-corpus');
 assert.equal(manifest.baseline.commit,plan.baseline.commit);
 assert.equal(manifest.inputPlanSha256,hash(readFileSync(join(ROOT,PLAN_PATH),'utf8')));
 assert.equal(manifest.factorySha256,plan.factory.sha256);
 assert.deepEqual(manifest.fixtureIds,plan.recipes.map(x=>x.id));
 assert.equal(manifest.processClass.platform,process.platform);
 assert.equal(manifest.processClass.arch,process.arch);
 assert.equal(manifest.processClass.nodeMajor,Number(process.versions.node.split('.')[0]));
 for(const file of manifest.files){
  assert.ok(!file.path.startsWith('/')&&!file.path.split('/').includes('..'));
  const bytes=readFileSync(join(output,file.path));
  assert.equal(bytes.length,file.bytes,file.path+' byte length');
  assert.equal(hash(bytes),file.sha256,file.path+' hash');
 }
 const expected=new Set([...manifest.files.map(x=>x.path),'manifest.json','manifest.sha256']);
 for(const path of walk(output))assert.ok(expected.has(relative(output,path).split('\\').join('/')),'unexpected corpus file');
 log({kind:'world-02-c-corpus-verified',manifestSha256:sealed,fixtures:manifest.fixtureIds.length,files:manifest.files.length,baseline:manifest.baseline.commit});
 return manifest;
}

if(process.argv.includes('--verify')){
 verifyCorpus();
}else{
 assert.ok(process.argv.includes('--prepare'),'choose --prepare or --verify');
 assert.ok(process.env.CI==='true','preparation is restricted to the authorized public CI');
 const inputRef=arg('--input-ref');
 assert.match(inputRef||'',/^[0-9a-f]{40}$/,'immutable input seal commit required');
 assert.equal(hash(readFileSync(fileURLToPath(import.meta.url),'utf8')),plan.factory.sha256,'frozen producer source');
 assert.equal(rawGit('show',inputRef+':'+SELF_PATH),readFileSync(fileURLToPath(import.meta.url),'utf8'),'producer equals input seal');
 assert.equal(rawGit('show',inputRef+':'+PLAN_PATH),readFileSync(join(ROOT,PLAN_PATH),'utf8'),'recipe equals input seal');
 for(const fixture of plan.catalogs){
  const text=readFileSync(join(ROOT,fixture.path),'utf8');
  assert.equal(hash(text),fixture.sha256,fixture.path);
  assert.equal(Buffer.byteLength(text),fixture.bytes,fixture.path+' bytes');
  assert.equal(rawGit('show',inputRef+':'+fixture.path),text,fixture.path+' input seal');
 }
 assert.equal(git('rev-parse',plan.baseline.commit+'^{tree}'),plan.baseline.tree,'baseline tree');
 for(const source of plan.sources)assert.equal(git('rev-parse',plan.baseline.commit+':'+source.path),source.blob,source.path);
 assert.ok(!existsSync(output),'never overwrite a prepared corpus');
 mkdirSync(output,{recursive:true});
 const scratch=mkdtempSync(join(tmpdir(),'world02-c-baseline-'));
 function extract(ref,dest,paths){
  mkdirSync(dest,{recursive:true});
  const archive=execFileSync('git',['archive',ref,...paths],{cwd:ROOT,maxBuffer:64*1024*1024});
  execFileSync('tar',['-x','-C',dest],{input:archive,maxBuffer:1024*1024});
 }
 try{
  const baseline=join(scratch,'baseline');
  extract(plan.baseline.commit,baseline,['src','package.json','tests/world-02-disjoint-sessions-fixture.mjs']);
  // Dynamic imports below resolve ONLY into the exact archived baseline.
  const imp=path=>import(pathToFileURL(join(baseline,path)).href);
  const hh=await imp('src/household.js');
  const native=await imp('src/independent-migration-stage.js');
  const registry=await imp('src/resident-registry.js');
  const activity=await imp('src/resident-activity-runtime.js');
  const traits=await imp('src/trait-catalog.js');
  const library=await imp('src/character-library.js');
  const admission=await imp('src/a5-admission.mjs');
  const queues=await imp('src/action-queue.js');
  const disjoint=await imp('tests/world-02-disjoint-sessions-fixture.mjs');
  const calls=await imp('src/phone-calls.js');
  const graph=await imp('src/social-graph.js');
  const jobs=await imp('src/career-job-board.js');
  const scheduler=await imp('src/career-scheduler.js');
  const work=await imp('src/career-work.js');
  const psychology=await imp('src/psychology.js');
  const emotions=await imp('src/emotion-engine.js');
  const biography=await imp('src/life-biography.js');
  const topology=await imp('src/city/live-owner-read.js');
  const owners=await imp('src/city/native-effect-owner.js');
  const economy=await imp('src/city/economy-owner.js');
  const home=await imp('src/marketplace-home.js');
  const pantry=await imp('src/kitchen-market.js');
  const ready=await imp('src/ready-meal-catalog.js');
  const key=plan.storage.sourceKey,bound=plan.storage.key;
  const legacy=topology.createLegacyLocalOwnerTopology();ok(legacy);
  const normalized=root=>hh.loadHousehold(copy(root),plan.date);
  const draft=name=>({identity:{firstName:name,lastName:'C Fixture',lifeStage:'adult'},
   personality:traits.createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
   appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}});
  function v1(count=2){
   let root=normalized(hh.newHousehold(plan.date));const ids=[];
   for(let n=2;n<count;n++){const created=ok(library.proposeCharacterCreation(root,draft('C'+(n+1)),hh.loadHousehold));
    root=ok(admission.proposeResidentAdmission(created.root,created.id)).root;ids.push(created.id);}
   hh.setHouseholdAutonomy(root,false);root.paused=false;
   hh.advanceHouseholdRuntime(root,2);
   return {root:normalized(root),ids};
  }
  function memory(source,outer=null){
   const map=new Map();if(source!==null)map.set(key,source);if(outer!==null)map.set(bound,outer);
   return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  }
  function open(source,outer=null){
   const st=memory(source,outer),s=native.openIndependentStorageSession(st,key,bound,{allowPortableBackup:true});
   assert.equal(s.status,'ready',s.reason);if(outer===null)ok(s.write());return {st,s};
  }
  const pair=f=>({source:f.st.getItem(key),bound:f.st.getItem(bound)});
  const fixtures=new Map();
  function add(id,values,details={}){
   assert.ok(!fixtures.has(id));
   let root;
   if(values.source===null&&values.bound===null){
    root=ok(native.prepareIndependentCheckpointMigration(JSON.stringify(normalized(hh.newHousehold(plan.date))))).root;
   }else if(values.bound!==null){
    const s=native.openIndependentStorageSession(memory(values.source,values.bound),key,bound,{allowPortableBackup:true});
    assert.equal(s.status,'ready',id+': '+s.reason);root=s.root;
   }else root=ok(native.prepareIndependentCheckpointMigration(values.source)).root;
   const checkpoint=ok(native.prepareIndependentCheckpointWrite(root)).bytes;
   assert.deepEqual(registry.snapshotIndependentHousehold(ok(native.restoreIndependentCheckpointBytes(checkpoint)).root),registry.snapshotIndependentHousehold(root));
   fixtures.set(id,{pair:values,root,checkpoint,layout:registry.snapshotIndependentHousehold(root),details});
  }
  const normal2=v1(2),normal3=v1(3),normal4=v1(4);
  // Real pending and parked FIFO entries, using the established queue producer.
  const object=actionId=>({type:'object',actionId,targetInstanceId:'home-'+actionId+'-1'});
  const fifo=normal4.root.actionQueues;
  assert.ok(queues.enqueueAction(fifo,'alex',object('bed')));
  const parked=queues.enqueueAction(fifo,'mira',{type:'social',actionId:'talk',targetId:'alex'});assert.ok(parked);
  assert.ok(queues.parkQueuedHead(fifo,'mira',parked.seq,'resource-busy',normal4.root.minutes));
  assert.ok(queues.enqueueAction(fifo,'mira',object('sofa')));
  add('V1_2',{source:JSON.stringify(normal2.root),bound:null});
  add('V1_3',{source:JSON.stringify(normal3.root),bound:null},{createdIds:normal3.ids});
  add('V1_4',{source:JSON.stringify(normal4.root),bound:null},{createdIds:normal4.ids,parkedSeq:parked.seq});

  // Genuine CAS-only current household: no relabelled original actors.
  const cas=v1(3),waiting=ok(library.proposeCharacterCreation(cas.root,draft('Waiting'),hh.loadHousehold));
  const cf=open(JSON.stringify(normalized(waiting.root)));
  for(const id of ['alex','mira'])ok(cf.s.residence({type:'move-out',id,confirmed:true}));
  assert.deepEqual(registry.activeResidenceIds(cf.s.root),cas.ids);
  add('BCAS',pair(cf),{activeIds:cas.ids,waitingId:waiting.id,unhoused:['alex','mira']});

  const df=disjoint.boundFixture('social-first',key,bound);ok(df.s.write());
  assert.ok(df.s.root.phoneCalls.active&&df.s.root.additionalSocial);
  add('BDISJOINT',pair(df));

  function buy(root,type,session=null,owned=true){
   const actorId=activity.residentIdsForSimulation(root).at(-1);
   const itemId=type==='home'?home.homeMarketListing().filter(x=>x.price<=root.shop.credits).sort((a,b)=>a.price-b.price)[0]?.itemId:
    type==='pantry'?Object.keys(pantry.KITCHEN_RESTOCK_LABELS)[0]:ready.READY_MEAL_IDS[0];
   assert.ok(itemId,'actual affordable native offer');
   const command={type,itemId,...(type==='ready'?{channel:'phone'}:{})};
   const token=owned?owners.captureNativeEffectOwner(root,legacy):undefined;
   const intent=economy.captureEconomyIntent(root,actorId,legacy.mapping,command,token);assert.ok(intent);
   if(session)ok(session.checkoutEconomy(root,intent,legacy.mapping));
   else ok(economy.commitV1EconomyIntent(intent,root,legacy.mapping,()=>({ok:true}),()=>assert.fail('native fixture adoption')));
   return command;
  }
  const paid=disjoint.boundFixture('social-first',key,bound);
  const purchased=[];
  for(const type of ['home','pantry','ready'])purchased.push(buy(paid.s.root,type,paid.s));
  hh.advanceHouseholdRuntime(paid.s.root,.30,null,owners.captureNativeEffectOwner(paid.s.root,legacy));
  // Native phone endpoints cannot carry a pending command. A new manual
  // command on a talk endpoint takes over on the next tick, so capture the
  // genuine pending intent after this bounded advance, without another tick.
  const queuedResidentId=paid.s.root.additionalSocial.initiator,phone=paid.s.root.phoneCalls.active;
  assert.ok(phone&&![phone.from,phone.to].includes(queuedResidentId));
  const queued=queues.enqueueAction(paid.s.root.actionQueues,queuedResidentId,object('bed'));assert.ok(queued);
  assert.equal(queues.pendingActions(paid.s.root.actionQueues,queuedResidentId).length,1);
  assert.equal(queues.pendingActions(paid.s.root.actionQueues,queuedResidentId)[0].seq,queued.seq);
  const busy=copy({phone:paid.s.root.phoneCalls,social:paid.s.root.additionalSocial});
  ok(paid.s.write());
  assert.deepEqual({phone:paid.s.root.phoneCalls,social:paid.s.root.additionalSocial},busy);
  assert.equal(queues.pendingActions(paid.s.root.actionQueues,queuedResidentId)[0].seq,queued.seq);
  assert.equal(paid.s.root.homeMarket.orders.length,1);assert.equal(paid.s.root.kitchen.pantryDeliveries.length,1);
  assert.equal(paid.s.root.kitchen.deliveries.length,1);assert.ok(paid.s.root.phoneCalls.active&&paid.s.root.additionalSocial);
  add('BPAID',pair(paid),{purchased,queuedResidentId,queuedSeq:queued.seq});

  const foreign=open(fixtures.get('V1_2').pair.source);
  const portable=ok(paid.s.exportBound()).text;
  ok(foreign.s.restoreBound(ok(foreign.s.previewBound(portable))));
  assert.equal(foreign.st.getItem(key),fixtures.get('V1_2').pair.source);
  assert.deepEqual(registry.snapshotIndependentHousehold(foreign.s.root),registry.snapshotIndependentHousehold(paid.s.root));
  add('BFOREIGN',pair(foreign),{importedFrom:'BPAID',localSource:'V1_2'});

  const resetBase=v1(4);buy(resetBase.root,'home',null,false);
  const reset=open(JSON.stringify(normalized(resetBase.root)));ok(reset.s.reset({confirmed:true}));
  assert.equal(reset.s.root.calendar.startCivilDate,'2026-01-01');
  assert.equal(registry.activeResidenceIds(reset.s.root).length,2);
  add('BRESET',pair(reset),{canonicalResetDate:'2026-01-01'});

  function clocks(root,at){root.minutes=at;for(const id of activity.residentIdsForSimulation(root))registry.savedResidentActor(root,id).minutes=at;}
  function armShift(root,id){
   const shift=scheduler.nextCareerShift(root.calendar,root.careerSystem.byResident[id],root.minutes);assert.ok(shift);
   clocks(root,shift.start);work.progressCareerWork(root,Math.max(0,shift.start-1),shift.start);
   if(work.residentWorkPhase(root,id)==='departing')assert.ok(work.arriveCareerPortal(root,id,shift.start));
   assert.equal(work.residentWorkPhase(root,id),'working');clocks(root,shift.end-3.15);return shift;
  }
  function settleShift(root,id){
   const shift=armShift(root,id),before=root.financialHistory.entries.filter(x=>x.kind==='salary'&&x.actorId===id).length;
   const token=owners.captureNativeEffectOwner(root,legacy);
   for(let i=0;i<24;i++)hh.advanceHouseholdRuntime(root,.30,null,token);
   assert.equal(root.financialHistory.entries.filter(x=>x.kind==='salary'&&x.actorId===id).length,before+1);
   assert.equal(root.careerSystem.byResident[id].currentShift,null);
   assert.equal(root.financialHistory.entries.filter(x=>x.id==='salary:'+shift.id).length,1);
   assert.ok(root.careerSystem.settlementIds.includes(shift.id));return shift;
  }
  const wf=v1(3),worker=wf.ids[0];
  wf.root.careerSystem=ok(jobs.acceptCareerOffer(wf.root,worker,'editorial')).careerSystem;
  assert.ok(biography.recordBiographyCareer(wf.root,worker,'hire'));
  settleShift(wf.root,worker);const workingShift=armShift(wf.root,worker);
  // A controlled clock jump is not a native temporal tick. Keep the saved
  // memories; let ONE real tick expire their transient reactions before save.
  const inspectWorkingMind=stage=>{
   const actor=registry.savedResidentActor(wf.root,worker),mind=copy(actor.mind),shadow=copy(actor);
   psychology.restoreMind(copy(mind),shadow);
   assert.deepEqual(actor.mind,mind,'diagnostic restoreMind must affect only its copy');
   const contract=wf.root.careerSystem.byResident[worker];
   const diagnostic={kind:'world-02-c-baseline-clock-diagnostic',fixture:'BWORK',stage,
    baseline:plan.baseline.commit,worker,rootMinutes:wf.root.minutes,workerMinutes:actor.minutes,
    residentMinutes:Object.fromEntries(activity.residentIdsForSimulation(wf.root)
     .map(id=>[id,registry.savedResidentActor(wf.root,id).minutes])),
    currentShift:copy(contract.currentShift),lastShift:copy(contract.lastShift),
    lastFeeling:contract.workLife.lastFeeling,mind,
    restoredMind:{memories:shadow.mind.memories,emotions:shadow.mind.emotions,wish:shadow.mind.wish},
    salaryIds:wf.root.financialHistory.entries.filter(row=>row.kind==='salary').map(row=>row.id),
    settlementIds:[...wf.root.careerSystem.settlementIds]};
   log(diagnostic);return diagnostic;
  };
  const beforeWorkingTick=inspectWorkingMind('before-native-tick');
  assert.equal(beforeWorkingTick.workerMinutes,beforeWorkingTick.rootMinutes);
  assert.ok(beforeWorkingTick.mind.emotions.some(row=>
   row.source===beforeWorkingTick.lastFeeling&&row.at===beforeWorkingTick.lastShift.finishedAt&&
   row.until===row.at+emotions.EMOTION_DURATION&&row.until<=beforeWorkingTick.workerMinutes),
   'unticked BWORK clock must retain the now-expired first salary reaction');
  assert.notDeepEqual(beforeWorkingTick.mind.emotions,beforeWorkingTick.restoredMind.emotions,
   'native restoreMind copy must detect the pre-tick noncanonical CAS emotions');
  assert.deepEqual(beforeWorkingTick.mind.memories,beforeWorkingTick.restoredMind.memories,
   'first salary memories remain valid at the later clock');
  const staleWorking=native.prepareIndependentCheckpointMigration(JSON.stringify(normalized(wf.root)));
  log({kind:'world-02-c-baseline-clock-admission',fixture:'BWORK',stage:'before-native-tick',
   ok:staleWorking.ok,reason:staleWorking.reason??null});
  assert.equal(staleWorking.ok,false);
  assert.equal(staleWorking.reason,'checkpoint-invalid-mind-emotions');
  const workingToken=owners.captureNativeEffectOwner(wf.root,legacy);
  hh.advanceHouseholdRuntime(wf.root,.30,null,workingToken);
  const afterWorkingTick=inspectWorkingMind('after-native-tick');
  assert.ok(Math.abs(afterWorkingTick.rootMinutes-(beforeWorkingTick.rootMinutes+.30))<1e-8);
  assert.equal(afterWorkingTick.workerMinutes,afterWorkingTick.rootMinutes);
  assert.ok(Math.abs(workingShift.end-afterWorkingTick.rootMinutes-2.85)<1e-8);
  assert.equal(afterWorkingTick.currentShift.id,workingShift.id);
  assert.equal(afterWorkingTick.currentShift.phase,'working');
  assert.ok(!afterWorkingTick.settlementIds.includes(workingShift.id));
  assert.deepEqual(afterWorkingTick.salaryIds,beforeWorkingTick.salaryIds);
  assert.deepEqual(afterWorkingTick.settlementIds,beforeWorkingTick.settlementIds);
  assert.deepEqual(afterWorkingTick.mind.memories,beforeWorkingTick.mind.memories);
  assert.deepEqual(afterWorkingTick.mind.emotions,afterWorkingTick.restoredMind.emotions);
  const working=open(JSON.stringify(normalized(wf.root)));
  assert.equal(work.residentWorkPhase(working.s.root,worker),'working');
  assert.ok(!working.s.root.careerSystem.settlementIds.includes(workingShift.id));
  add('BWORK',pair(working),{worker,pendingShiftId:workingShift.id,pendingRemainingMinutes:workingShift.end-working.s.root.minutes});

  const mf=v1(4),matureWorker=mf.ids[0],former=mf.ids[1];
  assert.ok(graph.markAcquainted(mf.root.socialGraph,former,'mira',mf.root.minutes));
  ok(calls.startPhoneCall(mf.root,former,'mira'));
  for(let i=0;i<40&&mf.root.phoneCalls.active;i++)hh.advanceHouseholdRuntime(mf.root,.30);
  assert.equal(mf.root.phoneCalls.active,null);assert.equal(mf.root.phoneCalls.receipts.length,1);
  mf.root.careerSystem=ok(jobs.acceptCareerOffer(mf.root,matureWorker,'editorial')).careerSystem;
  assert.ok(biography.recordBiographyCareer(mf.root,matureWorker,'hire'));
  const shifts=[settleShift(mf.root,matureWorker),settleShift(mf.root,matureWorker)];
  const mature=open(JSON.stringify(normalized(mf.root)));
  ok(mature.s.residence({type:'move-out',id:matureWorker,confirmed:true}));
  ok(mature.s.residence({type:'move-out',id:former,confirmed:true}));
  ok(mature.s.profile({type:'delete-former',id:former,confirmed:true}));
  assert.equal(mature.s.root.financialHistory.entries.filter(x=>x.kind==='salary'&&x.actorId===matureWorker).length,2);
  assert.equal(mature.s.root.phoneCalls.receipts.length,1);
  add('BMATURE',pair(mature),{construction:'controlled native shift admission and settlement; not elapsed-time soak',archivedId:matureWorker,deletedId:former,settledShiftIds:shifts.map(x=>x.id)});

  const large=v1(3),created=ok(library.proposeCharacterCreation(large.root,draft('Profile'),hh.loadHousehold));
  const lr=copy(created.root),template=lr.characterLibrary.profilesById[created.id],profiles={};
  for(let i=4;i<504;i++){const id='resident_'+i;profiles[id]={...copy(template),id,identity:{...template.identity,firstName:'Profile '+i}};}
  lr.characterLibrary={schema:1,nextResidentSerial:504,profilesById:profiles};
  const lf=open(JSON.stringify(normalized(lr)));
  assert.equal(Object.keys(lf.s.root.characterLibrary.profilesById).filter(id=>id.startsWith('resident_')).length,500);
  assert.equal(registry.activeResidenceIds(lf.s.root).length,3);
  assert.equal(lf.s.root.socialGraph.persons.length,3);
  add('B500',pair(lf),{dormantDrafts:500,activeResidents:3});

  const af=v1(3),aid=af.ids[0];
  af.root.careerSystem=ok(jobs.acceptCareerOffer(af.root,aid,'editorial')).careerSystem;
  assert.ok(biography.recordBiographyCareer(af.root,aid,'hire'));
  buy(af.root,'pantry',null,false);buy(af.root,'ready',null,false);
  const old=normalized(af.root);
  for(const field of plan.additiveV1Absences)delete old[field];
  add('V1_ADDITIVE',{source:JSON.stringify(old),bound:null},{absentFields:plan.additiveV1Absences,legacyUntaggedPaidDomains:['delivery.pantry','delivery.ready']});
  add('EMPTY',{source:null,bound:null},{factoryDate:plan.date});
  assert.deepEqual([...fixtures.keys()].sort(),plan.recipes.map(x=>x.id).sort());

  const files=[];
  function save(path,text){
   const destination=join(output,path);mkdirSync(dirname(destination),{recursive:true});writeFileSync(destination,text);
   files.push({path,bytes:Buffer.byteLength(text),sha256:hash(text)});
  }
  const fixtureMetadata={};
  for(const id of plan.recipes.map(x=>x.id)){
   const f=fixtures.get(id);
   save('pairs/'+id+'.json',json(f.pair));
   save('expected/'+id+'.json',json(f.layout));
   save('expected/'+id+'.checkpoint',f.checkpoint);
   fixtureMetadata[id]={pair:{source:f.pair.source===null?null:dimensions(f.pair.source),bound:f.pair.bound===null?null:dimensions(f.pair.bound)},
    expectedCheckpoint:dimensions(f.checkpoint),details:f.details,
    storageUtf16:(f.pair.source?.length||0)+(f.pair.bound?.length||0),
    storageUtf8:Buffer.byteLength(f.pair.source||'')+Buffer.byteLength(f.pair.bound||'')};
  }
  const timings={};
  for(const id of plan.performance.inputs){
   const samples=[],f=fixtures.get(id);
   for(let i=0;i<5;i++){
    const start=performance.now(),written=ok(native.prepareIndependentCheckpointWrite(f.root));
    const restored=ok(native.restoreIndependentCheckpointBytes(written.bytes));
    assert.deepEqual(registry.snapshotIndependentHousehold(restored.root),f.layout);
    samples.push(performance.now()-start);
   }
   const p95=[...samples].sort((a,b)=>a-b)[Math.ceil(samples.length*.95)-1];
   timings[id]={nativeStrictRoundtripMs:samples,p95Ms:p95,migrationLimitMs:Math.max(1000,8*p95),ordinaryWriteLimitMs:Math.max(250,5*p95)};
  }
  for(const source of plan.historical){
   for(const pin of source.blobs)assert.equal(git('rev-parse',source.commit+':'+pin.path),pin.blob,source.id+': '+pin.path);
   const dest=join(output,'readers',source.id);
   extract(source.commit,dest,['src','package.json']);
   for(const p of walk(dest)){const content=readFileSync(p);files.push({path:relative(output,p).split('\\').join('/'),bytes:content.length,sha256:hash(content)});}
  }
  for(const catalog of plan.catalogs)save('catalogs/'+catalog.id+'.json',readFileSync(join(ROOT,catalog.path),'utf8'));
  files.sort((a,b)=>a.path.localeCompare(b.path));
  const manifest={kind:'world-02-c-synthetic-corpus',schema:1,baseline:plan.baseline,inputSealCommit:inputRef,
   inputPlanSha256:hash(readFileSync(join(ROOT,PLAN_PATH),'utf8')),factorySha256:plan.factory.sha256,
   processClass:{platform:process.platform,arch:process.arch,nodeMajor:Number(process.versions.node.split('.')[0]),node:process.version},
   fixtureIds:plan.recipes.map(x=>x.id),fixtures:fixtureMetadata,timings,files};
  const text=json(manifest),seal=hash(text);writeFileSync(join(output,'manifest.json'),text);writeFileSync(join(output,'manifest.sha256'),seal+'\n');
  for(const p of walk(output))chmodSync(p,0o444);
  log({kind:'world-02-c-input-seal',manifestSha256:seal,inputSealCommit:inputRef,baseline:plan.baseline,fixtures:fixtureMetadata,timings});
  verifyCorpus();
 }finally{rmSync(scratch,{recursive:true,force:true});}
}
