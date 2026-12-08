// WORLD-04 P1 R6: frozen synthetic reference-only preparation; no candidate or production save.
// Localized late-clock fixture correction and native CAS admission repair; exact frozen bytes and owner scope required.
// node reference.mjs CLEAN_BASE OUT PLAN FREEZE WORKFLOW
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,existsSync,mkdtempSync,rmSync,readdirSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';

const BASE='26e6bca2c1f53eeb6ceb906aef1445115b1604c7',TREE='7121ea9ead5fd564db7266a1fec489fb787e7ad3',NODE='22.23.5';
assert.equal(process.argv.length,7,'checkout, out, plan, freeze, workflow required');
const checkout=resolve(process.argv[2]),out=resolve(process.argv[3]);
assert.ok(!existsSync(out),'new output directory required');
mkdirSync(out,{recursive:true});
for(const group of ['summary','development','heldout','failure'])mkdirSync(join(out,group));
const started=performance.now(),startCPU=process.cpuUsage();
const hash=x=>createHash('sha256').update(x).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
function canonicalJson(v){
 if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
 if(typeof v==='number'){if(!Number.isFinite(v))throw Error('nonfinite JSON value');return JSON.stringify(v);}
 if(Array.isArray(v))return '['+v.map(canonicalJson).join(',')+']';
 if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonicalJson(v[k])).join(',')+'}';
 throw Error('non-JSON value');
}
function jsonDifference(a,b,path=[]){
 if(a===b)return null;
 const diff=kind=>({path,kind});
 if(a===null||b===null||typeof a!==typeof b)return diff('type-or-null');
 if(Array.isArray(a)||Array.isArray(b)){
  if(!Array.isArray(a)||!Array.isArray(b))return diff('array-type');
  if(a.length!==b.length)return diff('array-length');
  for(let i=0;i<a.length;i++){const d=jsonDifference(a[i],b[i],[...path,i]);if(d)return d;}
  return null;
 }
 if(typeof a!=='object')return diff('value');
 for(const k of Object.keys(a).sort())if(!Object.hasOwn(b,k))return {path:[...path,k],kind:'missing-key'};
 for(const k of Object.keys(b).sort())if(!Object.hasOwn(a,k))return {path:[...path,k],kind:'extra-key'};
 for(const k of Object.keys(a).sort()){const d=jsonDifference(a[k],b[k],[...path,k]);if(d)return d;}
 return null;
}
function firstKeyOrderDifference(a,b,path=[]){
 if(a===null||typeof a!=='object')return null;
 if(Array.isArray(a)){
  for(let i=0;i<a.length;i++){const d=firstKeyOrderDifference(a[i],b[i],[...path,i]);if(d)return d;}
  return null;
 }
 const keys=Object.keys(a),other=Object.keys(b);
 if(keys.some((k,i)=>k!==other[i]))return {path,expectedKeys:keys,actualKeys:other};
 for(const k of [...keys].sort()){const d=firstKeyOrderDifference(a[k],b[k],[...path,k]);if(d)return d;}
 return null;
}
// Only compare native-produced JSON transport bytes; do not canonicalize a runtime root or storage file.
function compareNativeJson(expected,actual,label){
 const a=JSON.parse(expected),b=JSON.parse(actual);
 assert.ok(JSON.stringify(a)===expected&&JSON.stringify(b)===actual,label+': native JSON encoding roundtrip');
 const difference=jsonDifference(a,b);
 if(difference)throw Error(label+': semantic mismatch '+JSON.stringify(difference));
 const ca=canonicalJson(a),cb=canonicalJson(b);
 assert.ok(ca===cb,label+': canonical comparison disagrees');
 const rawEqual=expected===actual;
 const order=firstKeyOrderDifference(a,b);
 assert.ok(rawEqual===(order===null),label+': unaccounted serialization difference');
 return {rawEqual,expectedRawSha256:hash(expected),actualRawSha256:hash(actual),canonicalSha256:hash(ca),firstKeyOrderDifference:order};
}
function verifyRawRecord(bytes,record){
 assert.equal(bytes.length,record.bytes,'raw byte length mismatch');
 assert.equal(hash(bytes),record.sha256,'raw SHA256 mismatch');
}
function comparatorControls(){
 const a={x:{b:2,a:1},arr:[1,2],z:'test'},b={z:'test',arr:[1,2],x:{a:1,b:2}};
 const sa=JSON.stringify(a),sb=JSON.stringify(b),witness=compareNativeJson(sa,sb,'key permutation');
 assert.equal(witness.rawEqual,false);assert.ok(witness.firstKeyOrderDifference);
 const rejected=[
  ['changed-value',{...a,x:{...a.x,b:3}}],
  ['missing-key',{x:a.x,arr:a.arr}],
  ['extra-key',{...a,extra:null}],
  ['array-order',{...a,arr:[2,1]}],
  ['type-change',{...a,z:3}]
 ];
 for(const [label,value] of rejected)assert.throws(()=>compareNativeJson(sa,JSON.stringify(value),label),/semantic mismatch/);
 const raw=Buffer.from(sa),record={bytes:raw.length,sha256:hash(raw)};
 verifyRawRecord(raw,record);
 assert.throws(()=>verifyRawRecord(Buffer.from(sb),record),/raw SHA256 mismatch/);
 assert.throws(()=>verifyRawRecord(Buffer.concat([raw,Buffer.from(' ')]),record),/raw byte length mismatch/);
 return {objectKeyPermutation:'accepted-exact-tree',rejected:rejected.map(x=>x[0]),rawTampering:'rejected',rawLengthTampering:'rejected'};
}
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const git=(...args)=>execFileSync('git',args,{cwd:checkout,encoding:'utf8'}).trim();
const originalRandom=Math.random;
let forbiddenDraws=0,stage='input-verification',group='summary',temp=null,inputs=null,completedPairs=0,caseEvidence=null;
const forbid=()=>{forbiddenDraws++;throw new Error('unscoped native RNG');};
Math.random=forbid;
function noDraw(fn){
 const old=Math.random,before=forbiddenDraws;Math.random=forbid;
 try{const result=fn();assert.equal(forbiddenDraws,before,'caught forbidden RNG');return result;}finally{Math.random=old;}
}
function rng(seed,role,resume=null){
 let state=resume?.state??((seed^(role==='A'?0xa51ce101:0xb51ce202))>>>0),draws=resume?.draws??0;
 assert.ok(Number.isInteger(state)&&state>=0&&state<=0xffffffff&&Number.isSafeInteger(draws)&&draws>=0);
 if(resume)assert.deepEqual(resume,{state,draws});
 return {stamp:()=>({state,draws}),run(fn){const old=Math.random;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;draws++;return state/4294967296;};try{return fn();}finally{Math.random=old;}}};
}
const write=(name,value)=>{
 const bytes=typeof value==='string'?value:JSON.stringify(value);
 writeFileSync(join(out,name),bytes,{flag:'wx'});
 return {file:name,bytes:Buffer.byteLength(bytes),sha256:hash(bytes)};
};
function read(record){
 const bytes=readFileSync(join(out,record.file));verifyRawRecord(bytes,record);return bytes.toString('utf8');
}
function terminal(value){
 const target=join(out,'summary','terminal.json'),pending=target+'.pending';
 writeFileSync(pending,JSON.stringify(value),{flag:'wx'});renameSync(pending,target);
}
const date='2026-11-23',DAY=1440;
try{
 assert.equal(process.versions.node,NODE);
 assert.equal(git('rev-parse','HEAD'),BASE);
 assert.equal(git('rev-parse','HEAD^{tree}'),TREE);
 assert.equal(git('status','--porcelain','--untracked-files=all'),'','entire checkout clean');
 const planBytes=readFileSync(process.argv[4]),freezeBytes=readFileSync(process.argv[5]),jobBytes=readFileSync(process.argv[6]);
 const runnerSha256=hash(readFileSync(new URL(import.meta.url))),planSha256=hash(planBytes),workflowSha256=hash(jobBytes);
 const freeze=JSON.parse(freezeBytes),plan=JSON.parse(planBytes);
 assert.deepEqual(freeze,{schema:1,id:'WORLD-04-P1-R6-reference',baseline:BASE,tree:TREE,node:NODE,runnerSha256,planSha256,workflowSha256});
 inputs={...freeze,freezeSha256:hash(freezeBytes)};
 assert.equal(plan.id,freeze.id);assert.equal(plan.stage,'REFERENCE_ONLY_FROZEN_LATE_FIXTURE_REQUALIFICATION');
 assert.deepEqual([plan.baseline.commit,plan.baseline.tree,plan.baseline.node],[BASE,TREE,NODE]);
 assert.deepEqual(plan.budget.referencePreparation,{maxAttempts:1,timeoutMinutes:8,processTimeoutSeconds:330,killGraceSeconds:5,previousConsumed:3,totalAllocated:4});
 assert.deepEqual(plan.budget.candidate,{maxAttempts:1,timeoutMinutes:10});
 assert.deepEqual(plan.budget.priorAttempts,[{runId:48011868557,attempt:1,status:'INVALID',jobElapsedSeconds:17,conservativeRunnerMinutes:1},{runId:48026189971,attempt:1,status:'INVALID',jobElapsedSeconds:16,conservativeRunnerMinutes:1},{runId:48032617008,attempt:1,status:'INVALID',jobElapsedSeconds:13,conservativeRunnerMinutes:1}]);
 const comparatorControlResults=noDraw(comparatorControls);
 assert.deepEqual([plan.budget.maxAttemptsTotal,plan.budget.maxRunnerMinutesTotal,plan.budget.maxCostUSD],[5,30,0]);
 const protocol=plan.referenceProtocol,dt=plan.tick.gameMinutes;
 assert.equal(dt,.30);assert.equal(plan.tick.pausedSteps,2);
 const {A:ownerA,B:ownerB}=plan.owners;
 const ownerAddress=({householdId,dwellingId,lotId})=>({householdId,dwellingId,lotId});
 const A=ownerAddress(ownerA),B=ownerAddress(ownerB);
 assert.deepEqual([ownerA.active,ownerB.active,ownerB.unhoused,ownerB.waiting],[['alex','mira'],['resident_3'],['resident_4'],['resident_5']]);
 const cases=plan.cases;
 assert.deepEqual(cases.map(c=>[c.id,c.seeds,c.steps,c.employmentIds??null]),[
  ['work-valid',[101,202,701,907],80,['e1','e2']],['work-collision',[101,701],80,['e1','e1']],
  ['bill-midnight',[101,202,701,907],5,null],['sports-due',[101,202,701,907],5,null]
 ]);
 assert.deepEqual(plan.developmentSeeds,[101,202]);assert.deepEqual(plan.heldOutSeeds,[701,907]);
 assert.equal(cases.reduce((n,c)=>n+c.seeds.length,0),protocol.expectedPairs);assert.equal(protocol.expectedOwners,2*protocol.expectedPairs);
 assert.deepEqual(protocol.artifactGroups,{development:{seeds:[101,202],pairs:7,owners:14},heldout:{seeds:[701,907],pairs:7,owners:14}});
 assert.equal(protocol.expectedFilesPerGroup,43);
 temp=mkdtempSync(join(tmpdir(),'w04-native-oracle-'));
 stage='native-import';
 // Imports are isolated from candidate/test modifications and ignored node_modules.
 execFileSync('tar',['-xf','-','-C',temp],{input:execFileSync('git',['archive',BASE,'src','package.json','package-lock.json'],{cwd:checkout,maxBuffer:64*1024*1024})});
 const manifest=git('ls-tree','-r','--name-only',BASE,'src','package.json','package-lock.json').split('\n').map(path=>{const bytes=readFileSync(join(temp,path));return {path,bytes:bytes.length,sha256:hash(bytes)};});
 function walk(dir,prefix=''){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{assert.ok(e.isFile()||e.isDirectory(),'nonregular archived input');return e.isDirectory()?walk(join(dir,e.name),prefix+e.name+'/'):[prefix+e.name];});}
 assert.deepEqual(walk(temp).sort(),manifest.map(x=>x.path).sort());
 const source=write('summary/source.json',{...inputs,manifest});
 const imp=x=>import(new URL(x,pathToFileURL(temp+sep)).href);
 const [
 {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime},
 {createProfile},{proposeCharacterCreation},{proposeResidentAdmission},
 {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes,upgradeIndependentCheckpointForTravel},
 {residentIdsForSimulation},{savedResidentActor,snapshotIndependentHousehold},
 {acceptCareerOffer},{nextCareerShift},{createNeighborhoodTopology},{createLegacyLocalOwnerTopology},
 {catalogSnapshot,createCityCatalog,getLot},{captureNativeEffectOwner},
 {captureEconomyIntent,projectEconomyIntent,adoptEconomyIntent},{ownedEffectKey},
 {sportsFixtures,advanceSportsWorld},{selectSportsClub},{chooseAction,arrive},
 {furnitureActionApproach},{DELIVERY_GAME_MINUTES},{createPopulationDirectory}
 ]=await Promise.all([
 'src/household.js','src/trait-catalog.js','src/character-library.js','src/a5-admission.mjs',
 'src/independent-migration-stage.js','src/resident-activity-runtime.js','src/resident-registry.js',
 'src/career-job-board.js','src/career-scheduler.js','src/city/neighborhood-content.js',
 'src/city/live-owner-read.js','src/city/catalog.js','src/city/native-effect-owner.js',
 'src/city/economy-owner.js','src/city/effect-address.js','src/sports-league.js',
 'src/sports-fandom.js','src/simulation.js','src/furniture-catalog.js','src/ready-food.js','src/population-directory.js'
 ].map(imp));
 assert.equal(forbiddenDraws,0,'native import RNG');
 assert.equal(DELIVERY_GAME_MINUTES,18);
 const {restoreMind,refreshMind}=await imp('src/psychology.js');
 assert.equal(forbiddenDraws,0,'native psychology import RNG');
 const topA=ok(createNeighborhoodTopology()),legacy=ok(createLegacyLocalOwnerTopology());
 assert.deepEqual(topA.mapping,{sourceSchema:1,...A});
 const commonRaw=copy(ok(catalogSnapshot(topA.catalog)).value);
 const nativeHome=copy(ok(catalogSnapshot(legacy.catalog)).value.lots[0]);
 commonRaw.revision=topA.catalog.revision+1;
 commonRaw.districts.push({id:'ref-district-b',nameKey:'ref-district-b',transform:{x:120,z:45,yaw:Math.PI/2},available:true});
 commonRaw.lots.push({...nativeHome,id:B.lotId,districtId:'ref-district-b',addressKey:'ref-address-b',manifestId:'ref-native-house-b'});
 const common=ok(createCityCatalog(commonRaw)).catalog;
 assert.ok(getLot(common,A.lotId)&&getLot(common,B.lotId));
 // Only the standalone native oracle B has a compatibility mapping to B.
 const bRaw=copy(commonRaw);bRaw.legacyMappings=[{sourceSchema:1,lotId:B.lotId}];
 const topB={ok:true,catalog:ok(createCityCatalog(bRaw)).catalog,mapping:{sourceSchema:1,...B}};
 assert.deepEqual(commonRaw.legacyMappings,[{sourceSchema:1,lotId:A.lotId}]);
 const commonRecord=write('summary/common-city.json',{catalog:ok(catalogSnapshot(common)).value,owners:[ownerA,ownerB],controlled:A.householdId,oracleTransport:{A:{revision:topA.catalog.revision,mapping:topA.mapping},B:{revision:topB.catalog.revision,mapping:topB.mapping}},candidateLegacyMapping:commonRaw.legacyMappings});
 function clocks(r,at){r.minutes=at;r.otherSim.minutes=at;for(const x of Object.values(r.population?.residentsById??{}))x.actor.minutes=at;}
 // Exact helper from released tests/cas-late-admission.test.js; only a fresh synthetic fixture.
function wishProjection(a){const shadow=copy(a);restoreMind(a.mind,shadow);return shadow.mind.wish;}
function refreshFreshCasForFixture(root){
 const evidence=[];
 for(const [id,row] of Object.entries(root.population?.residentsById??{})){
  const a=row.actor,before=copy(a),projected=wishProjection(a);
  assert.equal(a.minutes,root.minutes);assert.equal(a.action,null);
  assert.deepEqual(a.mind.memories,[]);assert.deepEqual(a.mind.emotions,[]);
  const expired=before.mind.wish.until<=a.minutes;
  if(expired){
   assert.notDeepEqual(before.mind.wish,projected);
   refreshMind(a,root.world);
   const expected=copy(before);expected.mind.wish=copy(a.mind.wish);expected.mind.mood=copy(a.mind.mood);
   assert.deepEqual(a,expected,'fixture may change only derived wish and mood');
   assert.equal(a.mind.wish.since,a.minutes);assert.equal(a.mind.wish.until,a.minutes+480);
  }
  assert.deepEqual(a.mind.wish,wishProjection(a));
  evidence.push({id,expired,before:before.mind.wish,after:copy(a.mind.wish)});
 }
 return evidence;
}
 function prepareLateFixture(r,role,scenario){
  const before=copy(r),evidence=noDraw(()=>refreshFreshCasForFixture(r));
  assert.equal(evidence.length,role==='B'?2:0);
  for(const entry of evidence){
   assert.ok(entry.expired,'expected expired wish in synthetic late fixture');
   const a=r.population.residentsById[entry.id].actor;
   before.population.residentsById[entry.id].actor.mind.wish=copy(a.mind.wish);
   before.population.residentsById[entry.id].actor.mind.mood=copy(a.mind.mood);
  }
  assert.deepEqual(r,before,'no other fixture fields may change');
  caseEvidence.fixtureInitialization={scenario,clock:r.minutes,actors:evidence};
  const normalized=loadHousehold(copy(r),date);
  if(scenario==='bill-midnight'){advanceSportsWorld(normalized);return loadHousehold(copy(normalized),date);}
  return normalized;
 }
 function restore(bytes,spatial){return noDraw(()=>ok(restoreIndependentCheckpointBytes(bytes,{spatial})).root);}
 function nativeBytes(r,spatial=null){return noDraw(()=>{
  const b=ok(prepareIndependentCheckpointWrite(r)).bytes;
  const restored=ok(restoreIndependentCheckpointBytes(b,{spatial})).root;
  assert.deepEqual(snapshotIndependentHousehold(restored),snapshotIndependentHousehold(r));
  return b;
 });}
 function cleanSyntheticB(r){
  // This is a new synthetic oracle only: remove freshly constructed demo scaffolding
  // before any simulation or hire/paid order. Not a migration or user-data deletion.
  const l=copy(snapshotIndependentHousehold(r)),s=l.shared;
  assert.deepEqual(Object.keys(l.people).sort(),['alex','mira','resident_3','resident_4']);
  assert.ok(l.linksByResident.alex.dwellingId===null&&l.linksByResident.mira.dwellingId===null);
  assert.equal(s.financialHistory.entries.length,0);
  assert.equal(s.homeMarket.orders.length,0);
  assert.equal(s.careerSystem.settlementIds.length,0);
  assert.equal(s.careerSystem.incidentIds.length,0);
  assert.ok(!s.careerSystem.byResident.alex&&!s.careerSystem.byResident.mira);
  assert.ok(!s.recruitmentSystem.byResident.alex&&!s.recruitmentSystem.byResident.mira);
  const old=['alex','mira'],remove=m=>{if(m)for(const id of old)delete m[id];};
  for(const id of old){delete l.people[id];delete l.linksByResident[id];delete l.runtimeClockByResident[id];}
  l.activeDwellingId=B.dwellingId;
  l.linksByResident.resident_3={familyId:'ref-family-b',dwellingId:B.dwellingId};
  l.linksByResident.resident_4={familyId:'ref-family-b',dwellingId:null};
  assert.equal(l.kinship.length,0);
  for(const map of [s.careerSystem.byResident,s.careerSystem.incidentHistory,s.careerSystem.endedContracts,s.careerSystem.portableLeave,s.careerSystem.professionalGoals?.byResident,s.recruitmentSystem.byResident,s.recruitmentSystem.history,s.recruitmentSystem.cooldowns,s.inventory,s.gardenRoutine?.byResident,s.gardenMilestones?.byResident,s.poolAutoRoutine?.byResident,s.recurringTasks?.byResident,s.lifeAspirations?.byResident,s.lifeBiography?.byResident,s.artMarket?.byResident])remove(map);
  const g=s.socialGraph;
  assert.ok(g.familyLinks.every(e=>!old.includes(e.from)&&!old.includes(e.to)),'unexpected synthetic kinship');
  for(const [k,v] of Object.entries(g.pairs)){
   if(v.ids.some(id=>old.includes(id))){assert.ok(v.ids.every(id=>old.includes(id)),'mixed reference; do not strip');delete g.pairs[k];}
  }
  g.persons=g.persons.filter(id=>!old.includes(id));remove(g.lifeStages);
  delete s.relationship; // native optional legacy transport; no genuine B history
  for(const id of old){
   for(const kind of ['Admire','Talk']){const k=id+'Last'+kind+'At';if(Object.hasOwn(s.gardenRewards??{},k))assert.equal(s.gardenRewards[k],null,'unexpected demo reward');}
  }
  // No blanket recursive deletion. Refuse all residual old identity references,
  // except existing codec's null garden markers, before strict native restoration.
  function inspect(value,path=[]){
   if(typeof value==='string')assert.ok(!old.includes(value),'residual demo identity '+path.join('.'));
   if(value&&typeof value==='object')for(const [k,v] of Object.entries(value)){
    assert.ok(!old.includes(k),'residual demo key '+[...path,k].join('.'));inspect(v,[...path,k]);
   }
  }
  inspect(l);
  const b=JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout:l});
  const clean=restore(b,null);
  assert.deepEqual(Object.keys(clean.people).sort(),['resident_3','resident_4']);
  assert.deepEqual(residentIdsForSimulation(clean),['resident_3']);
  assert.ok(clean.characterLibrary.profilesById.resident_5);
  assert.equal(clean.linksByResident.resident_4.dwellingId,null);
  return clean;
 }
 function make(role,scenario,collision,stream){
  return stream.run(()=>{
   let r=loadHousehold(copy(newHousehold(date)),date);
   if(role==='B'){
    for(const [name,sex,outfit,admit] of [['Iona','female','female_casualsuit02',true],['Leon','male','male_worksuit01',true],['Waiting','female','female_casualsuit02',false]]){
     const x=ok(proposeCharacterCreation(r,{identity:{firstName:name,lastName:'Fixture',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex,axes:[0,0,0],outfitId:outfit}},loadHousehold));
     r=x.root;if(admit)r=ok(proposeResidentAdmission(r,x.id)).root;else assert.equal(x.id,'resident_5');
    }
   }
   setHouseholdAutonomy(r,false);
   r.shop.credits=role==='A'?5000:4300;r.kitchen.pantry.grains=role==='A'?3:7;
   const worker=role==='A'?'alex':'resident_3';
   if(scenario==='bill-midnight'){
    clocks(r,7*DAY-.15);r.kitchen.lastPantryDay=6;
    r=prepareLateFixture(r,role,scenario);
   }else if(scenario==='sports-due'){
    const match=sportsFixtures(r.sportsWorld).find(m=>m.kickoff>=r.minutes);assert.ok(match);
    ok(selectSportsClub(r,worker,match.home));
    if(role==='A')ok(selectSportsClub(r,'mira',match.home));
    clocks(r,match.end-.15);r=prepareLateFixture(r,role,scenario);
   }else{
    clocks(r,900);r=loadHousehold(copy(r),date);
   }
   if(scenario==='bill-midnight'||scenario==='sports-due'){
    const normalized=loadHousehold(copy(r),date);
    assert.deepEqual(normalized,r,'synthetic boundary must be canonical before opening native storage');
   }
   const raw=JSON.stringify(r),map=new Map([['source',raw]]);
   const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>{assert.equal(k,'candidate');map.set(k,v);}};
   const session=openIndependentStorageSession(store,'source','candidate');
   assert.equal(session.status,'ready',session.reason);ok(session.write());
   if(role==='B'){
    for(const id of ['alex','mira','resident_4'])ok(session.residence({type:'move-out',id,confirmed:true}));
    r=cleanSyntheticB(session.root);
   }else r=ok(upgradeIndependentCheckpointForTravel(session.root,topA.spatial)).root;
   assert.equal(map.get('source'),raw);
   const top=role==='A'?topA:topB,spatial=role==='A'?topA.spatial:null;
   const snapshot=()=>nativeBytes(r,spatial);
   const tick=()=>advanceHouseholdRuntime(r,dt,null,captureNativeEffectOwner(r,top));
   let meta={};
   if(scenario.startsWith('work')){
    const employment=role==='A'||collision?1:2;
    r.careerSystem.nextEmploymentId=employment;
    r.careerSystem=ok(acceptCareerOffer(r,worker,'editorial')).careerSystem;
    assert.equal(r.careerSystem.byResident[worker].employmentId,'e'+employment);
    const shift=nextCareerShift(r.calendar,r.careerSystem.byResident[worker],r.minutes);
    assert.ok(shift&&shift.end>r.minutes);
    let prep=0;
    while(Math.floor(r.minutes)<shift.end-18&&prep<4000){const t=r.minutes;tick();assert.equal(r.minutes,t+dt);prep++;}
    assert.equal(Math.floor(r.minutes),shift.end-18);
    assert.equal(r.careerSystem.byResident[worker].currentShift?.phase,'working','actual native work');
    const order=(type,itemId)=>{const owner=captureNativeEffectOwner(r,top),token=captureEconomyIntent(r,worker,top.mapping,{type,itemId},owner);assert.ok(token);const plan=ok(projectEconomyIntent(token,r,top.mapping));assert.ok(adoptEconomyIntent(token,r,top.mapping,plan));return plan.tx.order;};
    const home=order('home','legacy.plant'),pantry=order('pantry','grains');
    assert.equal(home.dueAt,shift.end);assert.equal(pantry.dueAt,shift.end);
    meta={shift,home,pantry,prep,grains:r.kitchen.pantry.grains,credits:r.shop.credits};
   }else if(scenario==='sports-due'){
    const match=sportsFixtures(r.sportsWorld).find(m=>m.end>r.minutes&&m.end<=r.minutes+dt);assert.ok(match);
    const a=savedResidentActor(r,worker),point=furnitureActionApproach(r.world,'tv','home-tv-1');assert.ok(point);
    a.position=copy(point);assert.ok(chooseAction(a,'tv',false));a.action.targetInstanceId='home-tv-1';arrive(a);
    assert.equal(a.action.phase,'using');meta={match,watcher:worker,idle:role==='A'?'mira':null};
   }else{assert.equal(r.householdBills.lastIssuedCycle,0);assert.equal(r.kitchen.lastPantryDay,6);meta={credits:r.shop.credits};}
   if(caseEvidence.fixtureInitialization)meta.fixtureInitialization=copy(caseEvidence.fixtureInitialization);
   return {r,top,spatial,snapshot,tick,meta,worker,sourceSha256:hash(raw)};
  });
 }

 function inactive(r){return noDraw(()=>{
  const l=snapshotIndependentHousehold(r),id='resident_4';
  if(!Object.hasOwn(l.people,id))return null;
  const s=l.shared;
  const personMaps={career:s.careerSystem.byResident,incidents:s.careerSystem.incidentHistory,ended:s.careerSystem.endedContracts,
   leave:s.careerSystem.portableLeave,goals:s.careerSystem.professionalGoals?.byResident,
   recruitment:s.recruitmentSystem.byResident,recruitmentHistory:s.recruitmentSystem.history,cooldowns:s.recruitmentSystem.cooldowns,
   inventory:s.inventory,garden:s.gardenRoutine?.byResident,milestones:s.gardenMilestones?.byResident,pool:s.poolAutoRoutine?.byResident,
   tasks:s.recurringTasks?.byResident,aspirations:s.lifeAspirations?.byResident,biography:s.lifeBiography?.byResident,art:s.artMarket?.byResident,
   fifo:s.actionQueues.byResident,blocked:s.actionQueues.blockedByResident};
  return {person:l.people[id],clock:l.runtimeClockByResident[id],link:l.linksByResident[id],
   rows:Object.fromEntries(Object.entries(personMaps).map(([k,v])=>[k,v&&Object.hasOwn(v,id)?{present:true,row:v[id]}:{present:false}])),
   pairs:Object.fromEntries(Object.entries(s.socialGraph.pairs).filter(([,v])=>v.ids.includes(id))),
   waiting:s.characterLibrary.profilesById.resident_5};
 });}
 function fullDestination(row,top,domain){
  const tag=row.ownedEffect;
  assert.ok(tag,'required native owner tag');assert.equal(tag.cityId,common.cityId);assert.equal(tag.domain,domain);assert.equal(tag.effectId,row.id);
  for(const key of ['householdId','dwellingId','lotId'])assert.equal(tag[key],top.mapping[key]);
  return ownedEffectKey(tag);
 }
 function observeStep(r,top,stream,i,layoutCapture=null){
  const t=r.minutes,n=r.financialHistory.nextId,home=copy(r.homeMarket.orders),pantry=copy(r.kitchen.pantryDeliveries),leagueBefore=copy(r.sportsWorld);
  const events=stream.run(()=>advanceHouseholdRuntime(r,dt,null,captureNativeEffectOwner(r,top)));
  assert.equal(r.minutes,t+dt);
  const count=r.financialHistory.nextId-n;assert.ok(count>=0&&count<=r.financialHistory.entries.length);
  const receipts=copy(count?r.financialHistory.entries.slice(-count):[]);
  for(const x of receipts)fullDestination(x,top,'finance');
  const arrivedHome=home.filter(x=>!r.homeMarket.orders.some(y=>y.id===x.id)),arrivedPantry=pantry.filter(x=>!r.kitchen.pantryDeliveries.some(y=>y.id===x.id));
  for(const x of arrivedHome)fullDestination(x,top,'delivery.home');
  for(const x of arrivedPantry)fullDestination(x,top,'delivery.pantry');
  const leagueAfter=copy(r.sportsWorld);
  assert.equal(leagueAfter.seasonId,leagueBefore.seasonId,'rollover outside this P1');
  const prior=new Map(leagueBefore.results.map(x=>[x.id,x]));
  for(const [id,row] of prior)assert.deepEqual(leagueAfter.results.find(x=>x.id===id),row,'native prior match immutable');
  const completed=leagueAfter.results.filter(x=>!prior.has(x.id));
  assert.ok(completed.every(x=>x.at>t&&x.at<=r.minutes),'actual native due interval');
  const rawLayout=noDraw(()=>JSON.stringify(snapshotIndependentHousehold(r)));
  if(layoutCapture)layoutCapture.push(rawLayout);
  return {step:i,before:t,after:r.minutes,events:copy(events??[]),receipts,arrivedHome,arrivedPantry,
   layoutCanonicalSha256:hash(canonicalJson(JSON.parse(rawLayout))),layoutRawSha256:hash(rawLayout),
   league:{before:hash(JSON.stringify(leagueBefore)),after:hash(JSON.stringify(leagueAfter)),seasonId:leagueAfter.seasonId,completed},
   rng:stream.stamp()};
 }
 function walkWindow(r,f,stream,steps){
  const frozen=inactive(r),trace=[],layouts=[];
  for(let i=0;i<steps;i++)trace.push(observeStep(r,f.top,stream,i,layouts));
  assert.deepEqual(inactive(r),frozen,'inactive/waiting exact scoped rows');
  return {trace,layouts,final:nativeBytes(r,f.spatial),rng:stream.stamp()};
 }
 function verifyPositive(caseId,f,r,trace){
  const {meta}=f,emitted=trace.flatMap(x=>x.receipts);
  if(caseId.startsWith('work')){
   const salary=emitted.filter(x=>x.kind==='salary'&&x.actorId===f.worker);
   assert.equal(salary.length,1);assert.ok(salary[0].delta>0);assert.equal(salary[0].sourceId,meta.shift.id);
   assert.equal(r.world.furniture.instances.filter(x=>x.instanceId===meta.home.instanceId&&x.location==='storage').length,1);
   assert.equal(r.homeMarket.orders.length,0);assert.equal(r.kitchen.pantryDeliveries.length,0);
   assert.equal(r.kitchen.pantry.grains,meta.grains+meta.pantry.units);assert.equal(r.shop.credits,meta.credits+salary[0].delta);
   const salarySteps=trace.filter(x=>x.receipts.some(y=>y.id===salary[0].id));
   const homeSteps=trace.filter(x=>x.arrivedHome.some(y=>y.id===meta.home.id));
   const pantrySteps=trace.filter(x=>x.arrivedPantry.some(y=>y.id===meta.pantry.id));
   assert.equal(salarySteps.length,1);assert.equal(homeSteps.length,1);assert.equal(pantrySteps.length,1);
   assert.equal(salarySteps[0].step,homeSteps[0].step);assert.equal(salarySteps[0].step,pantrySteps[0].step);
   assert.deepEqual(homeSteps[0].arrivedHome,[meta.home]);assert.deepEqual(pantrySteps[0].arrivedPantry,[meta.pantry]);
   return {step:salarySteps[0].step,before:salarySteps[0].before,after:salarySteps[0].after,salary:salary[0],home:meta.home,pantry:meta.pantry,
    keys:[fullDestination(salary[0],f.top,'finance'),fullDestination(meta.home,f.top,'delivery.home'),fullDestination(meta.pantry,f.top,'delivery.pantry')]};
  }
  if(caseId==='bill-midnight'){
   assert.equal(r.householdBills.lastIssuedCycle,1);assert.equal(r.householdBills.lastPaidCycle,0);assert.equal(r.shop.credits,meta.credits);
   assert.equal(r.kitchen.lastPantryDay,7);
   const bill=trace.filter(x=>x.events.some(y=>y.type==='bill-issued'));assert.equal(bill.length,1);
   assert.equal(trace.flatMap(x=>x.events).filter(x=>x.type==='bill-issued').length,1);
   assert.equal(Math.floor(bill[0].before/DAY),6);assert.equal(Math.floor(bill[0].after/DAY),7);assert.equal(emitted.length,0);
   return {step:bill[0].step,before:bill[0].before,after:bill[0].after,bill:true};
  }
  assert.equal(caseId,'sports-due');
  assert.equal(r.sportsWorld.results.filter(x=>x.id===meta.match.id).length,1);
  assert.deepEqual(savedResidentActor(r,meta.watcher).sportsFan.lastReactedMatchIds,[meta.match.id]);
  if(meta.idle)assert.deepEqual(savedResidentActor(r,meta.idle).sportsFan.lastReactedMatchIds,[]);
  const due=trace.filter(x=>x.league.completed.some(y=>y.id===meta.match.id));
  assert.equal(due.length,1);assert.equal(trace.flatMap(x=>x.league.completed).length,1);
  assert.ok(trace.some(x=>x.league.completed.length===0&&x.league.before===x.league.after),'actual no-due step');
  return {step:due[0].step,before:due[0].before,after:due[0].after,match:due[0].league.completed[0]};
 }
 const nativeControls=await imp('src/resident-activity-runtime.js');
 function run(caseId,seed,role,steps,collision){
  stage='setup';caseEvidence={caseId,seed,role};const stream=rng(seed,role),start=stream.stamp(),timer=performance.now(),cpu=process.cpuUsage();
  const f=make(role,caseId,collision,stream),{r,meta}=f;
  stage='initial-seal';const initialRng=stream.stamp(),before=f.snapshot(),prefix=group+'/'+caseId+'-'+seed+'-'+role;
  assert.deepEqual(stream.stamp(),initialRng);
  const initial=write(prefix+'.initial.json',before),sealed=read(initial);
  assert.equal(sealed,before);
  const recovered=restore(sealed,f.spatial);
  const initialInverse=compareNativeJson(sealed,nativeBytes(recovered,f.spatial),'strict sealed initial tree');
  caseEvidence.initialInverse=initialInverse;
  const initialLayout=JSON.parse(sealed).layout;
  const directory=noDraw(()=>createPopulationDirectory(recovered));
  const owner=role==='A'?ownerA:ownerB,expected=[...owner.active,...(owner.unhoused??[]),...(owner.waiting??[])].sort();
  assert.deepEqual([...directory.ids].sort(),expected);
  assert.deepEqual(directory.referenceOnlyIds,[]);
  assert.deepEqual([...residentIdsForSimulation(recovered)].sort(),[...owner.active].sort());
  assert.equal(directory.activeDwellingId,owner.dwellingId);
  for(const id of owner.active)assert.equal(directory.get(id).dwellingId,owner.dwellingId);
  for(const id of owner.unhoused??[]){assert.equal(directory.get(id).status,'unhoused');assert.equal(directory.get(id).dwellingId,null);assert.ok(initialLayout.people[id]);}
  for(const id of owner.waiting??[]){assert.equal(directory.get(id).status,'unassigned');assert.equal(directory.get(id).dwellingId,null);assert.ok(!initialLayout.people[id]);}
  const known={rows:copy(directory.list()),referenceOnly:copy(directory.referenceOnlyIds),links:initialLayout.linksByResident,
   people:Object.keys(initialLayout.people).sort(),library:Object.keys(initialLayout.shared.characterLibrary?.profilesById??{}).sort(),deleted:Object.keys(initialLayout.shared.deletedCharacters?.byId??{}).sort(),
   active:owner.active,clock:initialLayout.clock,league:initialLayout.shared.sportsWorld,owner:ownerAddress(owner)};
  for(const x of r.homeMarket.orders)fullDestination(x,f.top,'delivery.home');
  for(const x of r.kitchen.pantryDeliveries)fullDestination(x,f.top,'delivery.pantry');
  for(const x of r.financialHistory.entries)fullDestination(x,f.top,'finance');
  stage='pause';
  const pause=restore(sealed,f.spatial),ps=rng(seed,role,initialRng);
  assert.ok(noDraw(()=>nativeControls.setIndependentHouseholdControls(pause,{paused:true})));
  const pausedBefore=nativeBytes(pause,f.spatial);
  for(let i=0;i<plan.tick.pausedSteps;i++){
   const ev=ps.run(()=>advanceHouseholdRuntime(pause,dt,null,captureNativeEffectOwner(pause,f.top)));
   assert.deepEqual(ev??[],[]);
  }
  assert.equal(nativeBytes(pause,f.spatial),pausedBefore);assert.deepEqual(ps.stamp(),initialRng);
  stage='x3';
  const fast=restore(sealed,f.spatial),manual=restore(sealed,f.spatial),fs=rng(seed,role,initialRng),ms=rng(seed,role,initialRng);
  for(const x of [fast,manual])assert.ok(noDraw(()=>nativeControls.setIndependentHouseholdControls(x,{speed:3})));
  const driveFrame=(root,random)=>{const rows=[];for(let i=0;i<3;i++)rows.push(observeStep(root,f.top,random,i));return rows;};
  const driven=driveFrame(fast,fs);
  const explicit=[observeStep(manual,f.top,ms,0),observeStep(manual,f.top,ms,1),observeStep(manual,f.top,ms,2)];
  assert.deepEqual(driven,explicit);assert.equal(nativeBytes(fast,f.spatial),nativeBytes(manual,f.spatial));assert.deepEqual(fs.stamp(),ms.stamp());
  assert.equal(driven.length,3);let cursor=initialLayout.clock.minutes;for(const row of driven){assert.equal(row.before,cursor);cursor+=dt;assert.equal(row.after,cursor);}
  stage='native-window';
  const original=walkWindow(r,f,stream,steps),replayed=walkWindow(recovered,f,rng(seed,role,initialRng),steps);
  assert.equal(replayed.layouts.length,steps);assert.equal(original.layouts.length,steps);
  const perStepOrderDifferences=[];
  for(let i=0;i<steps;i++){
   const comparison=compareNativeJson(original.layouts[i],replayed.layouts[i],'replay step '+i);
   assert.equal(original.trace[i].layoutRawSha256,comparison.expectedRawSha256);
   assert.equal(replayed.trace[i].layoutRawSha256,comparison.actualRawSha256);
   assert.equal(original.trace[i].layoutCanonicalSha256,comparison.canonicalSha256);
   assert.equal(replayed.trace[i].layoutCanonicalSha256,comparison.canonicalSha256);
   if(!comparison.rawEqual)perStepOrderDifferences.push({step:i,...comparison});
  }
  // The separately verified raw layout SHA is the only excluded trace field.
  // Ordered events, receipts, arrivals, league witness, time and RNG remain exact.
  const comparable=rows=>rows.map(({layoutRawSha256,...row})=>row);
  assert.deepEqual(comparable(replayed.trace),comparable(original.trace),'restored native replay exact semantic trace');
  const finalInverse=compareNativeJson(original.final,replayed.final,'restored native replay final tree');
  caseEvidence.replay={finalInverse,orderDifferenceSteps:perStepOrderDifferences.length};
  assert.deepEqual(replayed.rng,original.rng);
  const positive=verifyPositive(caseId,f,r,original.trace);
  assert.deepEqual(verifyPositive(caseId,f,recovered,replayed.trace),positive);
  const final=write(prefix+'.final.json',original.final),trace=write(prefix+'.trace.json',original.trace);
  read(final);read(trace);
  return {caseId,seed,role,meta,initialRng,start,endRng:original.rng,sourceSha256:f.sourceSha256,
   initial,initialInverse,final,trace,known,positive,replay:{exactSemantic:true,finalInverse,perStepOrderDifferences,rawFinalSha256:hash(replayed.final),rawTraceSha256:hash(JSON.stringify(replayed.trace)),semanticTraceSha256:hash(canonicalJson(comparable(replayed.trace))),endRng:replayed.rng},
   pause:{steps:plan.tick.pausedSteps,unchanged:true,rng:ps.stamp()},x3:{calls:3,traceSha256:hash(JSON.stringify(driven)),endRng:fs.stamp()},
   wallMs:performance.now()-timer,cpu:process.cpuUsage(cpu),memory:process.memoryUsage()};
 }
 function paired(a,b){
  stage='paired-validation';
  const ka=a.known,kb=b.known,ids=ka.rows.concat(kb.rows).map(x=>x.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.deepEqual([...ids].sort(),['alex','mira','resident_3','resident_4','resident_5']);
  assert.notEqual(ka.owner.householdId,kb.owner.householdId);assert.notEqual(ka.owner.dwellingId,kb.owner.dwellingId);assert.notEqual(ka.owner.lotId,kb.owner.lotId);
  for(const k of [ka,kb]){
   assert.ok(getLot(common,k.owner.lotId)?.available);
   for(const id of k.active)assert.equal(k.links[id].dwellingId,k.owner.dwellingId);
   assert.deepEqual(k.deleted,[]);
  }
  assert.deepEqual(ka.clock,kb.clock);assert.deepEqual(ka.league,kb.league);
  const ta=JSON.parse(read(a.trace)),tb=JSON.parse(read(b.trace));
  assert.deepEqual(ta.map(x=>[x.step,x.before,x.after,x.league]),tb.map(x=>[x.step,x.before,x.after,x.league]));
  assert.deepEqual([a.positive.step,a.positive.before,a.positive.after],[b.positive.step,b.positive.before,b.positive.after]);
  if(a.caseId.startsWith('work')){
   const x=a.positive,y=b.positive,collision=a.caseId==='work-collision';
   assert.equal(x.home.id,y.home.id);assert.equal(x.home.instanceId,y.home.instanceId);assert.equal(x.pantry.id,y.pantry.id);
   assert.equal(x.salary.sourceId===y.salary.sourceId,collision);assert.equal(x.salary.id===y.salary.id,collision);
   assert.ok(x.salary.delta>0&&y.salary.delta>0);assert.equal(new Set([...x.keys,...y.keys]).size,6);
  }else if(a.caseId==='sports-due'){assert.deepEqual(a.positive.match,b.positive.match);}
  return {caseId:a.caseId,seed:a.seed,commonCatalog:commonRecord.sha256,cityId:common.cityId,revision:common.revision,
   owners:[ka.owner,kb.owner],known:ids.sort(),inputs:[a.initial,b.initial],initialClock:ka.clock,initialLeagueSha256:hash(JSON.stringify(ka.league)),
   intervalTraceSha256:hash(JSON.stringify(ta.map(x=>[x.step,x.before,x.after,x.league]))),due:{step:a.positive.step,before:a.positive.before,after:a.positive.after},
   referenceTransports:{A:{revision:topA.catalog.revision,mapping:topA.mapping},B:{revision:topB.catalog.revision,mapping:topB.mapping}},
   actualLinks:[ka.links,kb.links]};
 }
 const groups={development:{results:[],pairs:[]},heldout:{results:[],pairs:[]}};
 for(const c of cases)for(const seed of c.seeds){
  group=plan.developmentSeeds.includes(seed)?'development':'heldout';
  assert.ok(protocol.artifactGroups[group].seeds.includes(seed));
  const a=run(c.id,seed,'A',c.steps,c.id==='work-collision'),b=run(c.id,seed,'B',c.steps,c.id==='work-collision');
  groups[group].pairs.push(paired(a,b));groups[group].results.push(a,b);completedPairs++;
 }
 assert.equal(completedPairs,protocol.expectedPairs);assert.equal(forbiddenDraws,0);
 stage='seal';group='summary';caseEvidence=null;
 const seals={};
 for(const [name,g] of Object.entries(groups)){
  const expected=protocol.artifactGroups[name];
  assert.equal(g.pairs.length,expected.pairs);assert.equal(g.results.length,expected.owners);
  const raw=g.results.flatMap(x=>[x.initial,x.final,x.trace]);
  const report=write(name+'/report.json',{kind:'WORLD04_NATIVE_REFERENCE_ONLY',...inputs,source,commonRecord,results:g.results,pairs:g.pairs});
  const inventory=[...raw,report].sort((a,b)=>a.file.localeCompare(b.file));
  assert.equal(inventory.length,protocol.expectedFilesPerGroup);assert.equal(new Set(inventory.map(x=>x.file)).size,inventory.length);
  assert.deepEqual(readdirSync(join(out,name)).sort(),inventory.map(x=>x.file.split('/').at(-1)).sort());
  for(const record of inventory)read(record);
  const manifest=write(name+'/manifest.json',{schema:1,group:name,...inputs,pairCount:g.pairs.length,ownerCount:g.results.length,files:inventory});
  read(manifest);
  seals[name]={manifestSha256:manifest.sha256,manifestBytes:manifest.bytes,fileCount:inventory.length,pairCount:g.pairs.length,ownerCount:g.results.length};
 }
 read(source);read(commonRecord);
 assert.deepEqual(readdirSync(join(out,'summary')).sort(),['common-city.json','source.json']);
 const finalSeal={schema:1,status:'VALID',scope:'REFERENCE_ONLY',...inputs,source,commonRecord,groups:seals,completedPairs,
  ownerCount:protocol.expectedOwners,forbiddenDraws,comparatorControls:comparatorControlResults,wallMs:performance.now()-started,cpu:process.cpuUsage(startCPU),memory:process.memoryUsage()};
 terminal(finalSeal);
 console.log(JSON.stringify({referencePreparation:'VALID',completedPairs,groups:seals,wallMs:finalSeal.wallMs}));
}catch(error){
 // Keep raw diagnostics separate; never print held-out case data or partial evidence.
 const errorRecord=write('failure/error.json',{stage,group,completedPairs,caseEvidence,message:String(error?.message??error),stack:String(error?.stack??'')});
 terminal({schema:1,status:'INVALID',scope:'REFERENCE_ONLY',inputs,stage,group,completedPairs,forbiddenDraws,errorRecord,wallMs:performance.now()-started,cpu:process.cpuUsage(startCPU)});
 console.error(JSON.stringify({referencePreparation:'INVALID',stage,group,completedPairs}));process.exitCode=1;
}finally{Math.random=originalRandom;if(temp)rmSync(temp,{recursive:true,force:true});}
