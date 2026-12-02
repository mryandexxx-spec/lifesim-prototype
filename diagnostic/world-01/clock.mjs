import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {newHousehold,loadHousehold,tickHousehold,setHouseholdAutonomy,getActor} from '../../src/household.js';
import {newGame,chooseAction,arrive,tick,NEEDS} from '../../src/simulation.js';
import {proposeCharacterCreation} from '../../src/character-library.js';
import {proposeResidentAdmission} from '../../src/a5-admission.mjs';
import {proposeResidentEviction} from '../../src/resident-eviction.mjs';
import {createProfile} from '../../src/trait-catalog.js';
import {createPopulationDirectory} from '../../src/population-directory.js';
import {residentIdsForSimulation} from '../../src/resident-activity-runtime.js';
import {acceptCareerOffer} from '../../src/career-job-board.js';
import {nextCareerShift} from '../../src/career-scheduler.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const out='artifacts/world-01';mkdirSync(out,{recursive:true});
const report={sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'native single-household clock batching only; real multi-dwelling simulation HOLD',physicalIPhone:false,status:'OPEN',runs:[],comparisons:[],sleep:[]};
const flush=()=>writeFileSync(out+'/clock.json',JSON.stringify(report,null,2));
function fixture(){
 let root=loadHousehold(copy(newHousehold('2026-12-01')));root.calendar.anchorConfirmed=true;
 const ids=[];
 for(const name of ['Вера','Илья']){
  const p=proposeCharacterCreation(root,{identity:{firstName:name,lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
  assert.ok(p.ok,p.reason);const a=proposeResidentAdmission(p.root,p.id);assert.ok(a.ok,a.reason);root=a.root;ids.push(p.id);
 }
 setHouseholdAutonomy(root,false);
 const [worker,waiting]=ids;
 const evict=proposeResidentEviction(root,waiting);assert.ok(evict.ok,evict.reason);
 root=loadHousehold(JSON.parse(evict.serialized));setHouseholdAutonomy(root,false);
 const job=acceptCareerOffer(root,worker,'business-center');assert.ok(job.ok,job.reason);root.careerSystem=job.careerSystem;
 root=loadHousehold(copy(root));setHouseholdAutonomy(root,false);
 assert.equal(createPopulationDirectory(root).get(waiting).status,'unhoused');
 assert.ok(root.characterLibrary.profilesById[waiting].lifeArchive);
 assert.equal(getActor(root,waiting),null);
 assert.ok(residentIdsForSimulation(root).includes(worker));
 return {root,worker,waiting};
}
function run(source,worker,waiting,coarse){
 let root=loadHousehold(copy(source));setHouseholdAutonomy(root,false);root.paused=false;
 const origin=root.minutes,archive=copy(root.characterLibrary.profilesById[waiting]),salary=new Map(),initialBalance=root.shop.credits;
 const row={mode:coarse?'boundary-capped-120':'reference-20',steps:0,cpuMs:0,days:[],reloads:0,initialBalance};report.runs.push(row);
 root.paused=true;const stopped=JSON.stringify(root);tickHousehold(root,120);assert.equal(JSON.stringify(root),stopped);root.paused=false;
 const start=performance.now();
 function check(){
  assert.deepEqual(root.characterLibrary.profilesById[waiting],archive,'waiting archive must remain unchanged');
  assert.equal(getActor(root,waiting),null);assert.ok(!residentIdsForSimulation(root).includes(waiting));
  assert.equal(root.otherSim.minutes,root.minutes);
  for(const id of residentIdsForSimulation(root)){
   const a=getActor(root,id);for(const n of NEEDS)assert.ok(Number.isFinite(a.needs[n])&&a.needs[n]>=0&&a.needs[n]<=100,'bounded need '+id+' '+n);
  }
  assert.ok(Number.isSafeInteger(root.shop.credits)&&root.shop.credits>=0);
  assert.equal(new Set(root.careerSystem.settlementIds).size,root.careerSystem.settlementIds.length);
 }
 for(let day=1;day<=365;day++){
  const target=origin+day*1440;
  while(root.minutes<target){
   const before=root.minutes,contract=root.careerSystem.byResident[worker],shift=contract?.currentShift??(contract?nextCareerShift(root.calendar,contract,before):null);
   let end=Math.min(target,before+(coarse?120:20));
   if(shift){
    const cuts=coarse?[shift.start-60,shift.start,shift.end]:[];
    if(!row.reloads)cuts.push(shift.end-1,shift.end);
    for(const c of cuts)if(c>before&&c<end)end=c;
    if(!row.reloads&&contract?.currentShift?.phase==='working'&&before===shift.end-1){
     const old=copy(root),bytes=JSON.stringify(old);
     root=loadHousehold(old);assert.equal(JSON.stringify(old),bytes);assert.equal(root.shop.credits,old.shop.credits);assert.deepEqual(root.careerSystem.settlementIds,old.careerSystem.settlementIds);assert.equal(root.careerSystem.byResident[worker].currentShift.phase,'working');row.reloads++;
    }
   }
   const nextId=root.financialHistory.nextId,previous=new Set(root.financialHistory.entries.map(e=>e.id));
   tickHousehold(root,end-before);assert.equal(root.minutes,end,'one root clock advance');
   if(root.financialHistory.nextId!==nextId){
    const entries=root.financialHistory.entries.filter(e=>!previous.has(e.id));
    assert.equal(entries.length,root.financialHistory.nextId-nextId,'observe every journal receipt before ring truncation');
    for(const e of entries)if(e.kind==='salary'){
     assert.equal(e.actorId,worker,'no salary for waiting or unemployed');assert.ok(!salary.has(e.sourceId),'duplicate lifetime salary '+e.sourceId);salary.set(e.sourceId,e.delta);
    }
   }
   row.steps++;
  }
  check();
  if([7,30,365].includes(day)){
   const contract=copy(root.careerSystem.byResident[worker]??null);
   const needs=Object.fromEntries(residentIdsForSimulation(root).map(id=>[id,copy(getActor(root,id).needs)]));
   row.days.push({day,minutes:root.minutes,balance:root.shop.credits,salaryCount:salary.size,salaryTotal:[...salary.values()].reduce((a,b)=>a+b,0),salary:[...salary],settlements:copy(root.careerSystem.settlementIds),contract,needs});
   console.log('WORLD_CLOCK_DAY '+JSON.stringify({mode:row.mode,day,balance:root.shop.credits,salaryCount:salary.size,steps:row.steps}));flush();
  }
 }
 assert.ok(salary.size>0,'native worker must receive real salary');assert.equal(row.reloads,1,'must reload before native settlement');row.cpuMs=performance.now()-start;row.status='PASS';return row;
}
try{
 const {root,worker,waiting}=fixture(),before=JSON.stringify(root);
 const fine=run(root,worker,waiting,false),coarse=run(root,worker,waiting,true);
 assert.equal(JSON.stringify(root),before,'immutable source fixture');
 for(let i=0;i<fine.days.length;i++){
  const a=fine.days[i],b=coarse.days[i],differences=[];
  for(const k of ['minutes','balance','salary','settlements','contract'])if(!isDeepStrictEqual(a[k],b[k]))differences.push(k);
  let maxNeedDelta=0;for(const id of Object.keys(a.needs))for(const n of NEEDS)maxNeedDelta=Math.max(maxNeedDelta,Math.abs(a.needs[id][n]-b.needs[id][n]));
  if(maxNeedDelta>1e-5)differences.push('needs');
  report.comparisons.push({day:a.day,differences,maxNeedDelta,referenceSalary:a.salaryCount,candidateSalary:b.salaryCount,referenceBalance:a.balance,candidateBalance:b.balance,status:differences.length?'REJECTED':'MATCH'});
 }
 for(const sku of ['bed.platform','bed.canopy'])for(const energy of [10,40,80]){
  const world={furniture:{instances:[{instanceId:'home-bed-1',prefabId:'bed',itemDefinitionId:sku,location:'home'}]}};
  const a=newGame();a.needs.energy=energy;a.autonomy.enabled=false;assert.ok(chooseAction(a,'bed',false));arrive(a);a.action.targetInstanceId='home-bed-1';const b=copy(a);
  for(let i=0;i<600;i++)tick(a,1,world);for(let i=0;i<10;i++)tick(b,60,world);
  const delta=Math.max(...NEEDS.map(n=>Math.abs(a.needs[n]-b.needs[n])));
  report.sleep.push({sku,energy,maxNeedDelta:delta,referenceFinished:!a.action,candidateFinished:!b.action,status:delta<=1e-5&&Boolean(a.action)===Boolean(b.action)?'MATCH':'REJECTED'});
 }
 report.candidate=report.comparisons.every(x=>x.status==='MATCH')&&report.sleep.every(x=>x.status==='MATCH')?'MATCH_NARROW_ONLY':'REJECTED';
 report.status='PASS';console.log('WORLD_CLOCK_RESULT '+JSON.stringify({status:report.status,candidate:report.candidate,runs:report.runs.map(r=>({mode:r.mode,steps:r.steps,cpuMs:r.cpuMs,reloads:r.reloads})),comparisons:report.comparisons,sleep:report.sleep}));
}catch(e){report.status='FAIL';report.error=String(e.stack||e);console.log('WORLD_CLOCK_ERROR '+report.error);throw e;}finally{flush();}
