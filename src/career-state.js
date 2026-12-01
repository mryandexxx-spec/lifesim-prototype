import {isIndependentSoloHousehold,admittedResidentIds} from './resident-registry.js';
/** W1-B.3a: additive root-v1 career save contract and sanitized work receipts. */
import {careerDefinition} from './career-catalog.js';
import {restoreWorkIncident,restoreIncidentPlan,restoreIncidentProofWait,workScenario,INCIDENT_HISTORY_LIMIT} from './career-incidents.js';
import {newProfessionalGoals,restoreProfessionalGoals} from './career-goals.js';
import {careerRankForContract,restoreCareerSpecialization} from './career-specializations.js';
import {restoreSeniorProof} from './career-seniority.js';
import {restoreCareerTimeOff} from './career-timeoff.js';
import {cleanWorkMode,restoreWorkNeeds} from './career-work-needs.js';
import {newCareerDiscipline,restoreCareerDiscipline,disciplineRisk} from './career-discipline.js';
import {newWorkLife,restoreWorkLife} from './career-worklife.js';
import {specializationDefinition} from './career-specializations.js';
import {resetSeniorProof} from './career-seniority.js';
import {restoreShiftSchedule,newShiftSchedule} from './career-rank-schedules.js';
export const CAREER_SCHEMA=1;
export const CAREER_RESIDENT_IDS=Object.freeze(['alex','mira']);
const EXTRA_ID=/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/;
// In-memory qualification only. No raw JSON or arbitrary array confers a new owner scope.
const independentCareerOwners=new WeakMap();
/** Only explicitly saved additional resident IDs can join the v1 career map.
 * Loading from disk always passes the population whitelist. In-memory
 * transitions preserve exactly that validated map without extra clocks.
 */
export function careerResidentIds(system,additionalIds=null){
  if(additionalIds===null&&independentCareerOwners.has(system))return [...independentCareerOwners.get(system)];
  const entries=additionalIds===null?Object.keys(system?.byResident||{}):additionalIds;
  const extras=[...new Set(entries.filter(id=>EXTRA_ID.test(id)))].slice(0,2);
  return [...CAREER_RESIDENT_IDS,...extras];
}
const validTime=n=>Number.isFinite(n)&&n>=0&&n<=5256000000;
const validEmployeeId=id=>typeof id==='string'&&/^e[1-9]\d{0,8}$/.test(id);
function cleanWorkShift(raw,contract){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const {id,start,end,phase,departedAt,hourlyCredits}=raw;
  const expectedRate=careerRankForContract(contract)?.hourlyCredits;
  if(!Number.isSafeInteger(start)||start<contract.hiredAt||start<(contract.residenceResumedAt??0)||start<0||
    !Number.isSafeInteger(end)||end-start<60||end-start>720||
    id!==contract.employmentId+'@'+Math.floor(start/1440)+'@'+start||
    !['pending','departing','waiting','working','returning'].includes(phase)||
    raw.employmentId!==contract.employmentId||
    raw.careerId!==contract.careerId||hourlyCredits!==expectedRate||
    (['working','returning'].includes(phase)&&
      (!validTime(departedAt)||departedAt<start||departedAt>end))||
    (phase==='waiting'&&(!validTime(departedAt)||departedAt>start||
      departedAt<start-60)))return null;
  const shift={id,employmentId:contract.employmentId,careerId:contract.careerId,
    start,end,hourlyCredits,phase,warn60:raw.warn60===true,warn15:raw.warn15===true,
    departedAt:['waiting','working','returning'].includes(phase)?departedAt:null,
    readiness:Number.isFinite(raw.readiness)?Math.max(0,Math.min(100,Math.round(raw.readiness))):null};
  shift.workMode=cleanWorkMode(raw.workMode??contract.workMode);
  if(phase==='working'||phase==='returning')shift.workNeeds=restoreWorkNeeds(raw.workNeeds,shift);
  shift.incident=restoreWorkIncident(shift,raw.incident);
  const plan=restoreIncidentPlan(raw.incidentPlan,shift,contract);
  if(plan)shift.incidentPlan=plan;
  return shift;
}
function cleanLastShift(raw,contract){
  if(!raw||typeof raw!=='object'||typeof raw.id!=='string')return null;
  const parts=raw.id.split('@');
  if(parts.length!==3||parts[0]!==contract.employmentId||
    !parts.slice(1).every(part=>/^\d+$/.test(part))||
    !validTime(raw.start)||!validTime(raw.end)||raw.end<=raw.start||
    !['missed','worked'].includes(raw.outcome)||
    !Number.isSafeInteger(raw.salary)||raw.salary<0||raw.salary>1000000000||
    !Number.isFinite(raw.workedMinutes)||raw.workedMinutes<0||
    !Number.isFinite(raw.lateMinutes)||raw.lateMinutes<0||
    !validTime(raw.finishedAt))return null;
  return {id:raw.id,start:raw.start,end:raw.end,outcome:raw.outcome,
    salary:raw.salary,workedMinutes:raw.workedMinutes,
    lateMinutes:raw.lateMinutes,finishedAt:raw.finishedAt,
    grade:['удачный день','обычная смена','сложный день','пропуск'].includes(raw.grade)?raw.grade:null,
    performanceDelta:Number.isInteger(raw.performanceDelta)&&raw.performanceDelta>=-10&&raw.performanceDelta<=12
      ?raw.performanceDelta:null,
    workMode:cleanWorkMode(raw.workMode),
    workReport:raw.workReport&&typeof raw.workReport==='object'?{
      meal:raw.workReport.meal===true,
      toilet:Number.isInteger(raw.workReport.toilet)&&raw.workReport.toilet>=0&&raw.workReport.toilet<=2?raw.workReport.toilet:0,
      socialMinutes:Number.isInteger(raw.workReport.socialMinutes)&&raw.workReport.socialMinutes>=0&&raw.workReport.socialMinutes<=720?raw.workReport.socialMinutes:0,
      strain:Number.isInteger(raw.workReport.strain)&&raw.workReport.strain>=0&&raw.workReport.strain<=100?raw.workReport.strain:0}:null,
    incident:raw.incident&&workScenario(contract.careerId,raw.incident.scenarioId===undefined?'legacy':raw.incident.scenarioId)?.options.some(x=>x.id===raw.incident.choiceId)&&
      Number.isInteger(raw.incident.performanceDelta)&&raw.incident.performanceDelta>=-5&&raw.incident.performanceDelta<=10
        ?{scenarioId:raw.incident.scenarioId===undefined?'legacy':raw.incident.scenarioId,
          choiceId:raw.incident.choiceId,auto:raw.incident.auto===true,
          performanceDelta:raw.incident.performanceDelta}:null};
}
function cleanContract(raw,id){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.residentId!==id||
    !validEmployeeId(raw.employmentId)||!validTime(raw.hiredAt)||
    raw.status!=='employed'||!Number.isInteger(raw.level))return null;
  const career=careerDefinition(raw.careerId);
  if(!career||raw.level<0||raw.level>7)return null;
  const validCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000?n:0;
  const specialization=restoreCareerSpecialization(raw.specialization,career.id,
    raw.employmentId,raw.level,validCount(raw.workedShifts));
  // A malformed new extension must not destroy an existing contract.
  // Level 5 with missing branch falls back to its original level-4 title/rate.
  const level=raw.level>=5&&!specialization?4:raw.level;
  const contract={residentId:id,employmentId:raw.employmentId,careerId:career.id,level,
    workedShifts:validCount(raw.workedShifts),rankShifts:validCount(raw.rankShifts),
    missedShifts:validCount(raw.missedShifts),lateShifts:validCount(raw.lateShifts),
    hiredAt:raw.hiredAt,status:'employed',performance:Number.isFinite(raw.performance)?
      Math.max(0,Math.min(100,Math.round(raw.performance))):50,
    currentShift:null,workMode:cleanWorkMode(raw.workMode)};
  // A residency gap is not a new job. Keep original hiring date and all
  // earned receipts, but the scheduler must not reopen an elapsed shift.
  if(Object.hasOwn(raw,'residenceResumedAt')&&validTime(raw.residenceResumedAt)&&raw.residenceResumedAt>=raw.hiredAt)
    contract.residenceResumedAt=raw.residenceResumedAt;
  if(specialization)contract.specialization=specialization;
  const shiftSchedule=restoreShiftSchedule(raw.shiftSchedule);
  if(shiftSchedule)contract.shiftSchedule=shiftSchedule;
  const seniorProof=restoreSeniorProof(raw.seniorProofs,contract);
  if(seniorProof)contract.seniorProofs=seniorProof;
  contract.timeOff=restoreCareerTimeOff(raw.timeOff,contract.employmentId);
  contract.discipline=restoreCareerDiscipline(raw.discipline,contract.employmentId);
  const proofWait=restoreIncidentProofWait(raw.incidentProofWait,contract);
  if(proofWait)contract.incidentProofWait=proofWait;
  contract.currentShift=cleanWorkShift(raw.currentShift,contract);
  const last=cleanLastShift(raw.lastShift,contract);
  if(last)contract.lastShift=last;
  contract.workLife=restoreWorkLife(raw.workLife,contract.employmentId,last);
  return contract;
}
/** Only authored decisions enter per-resident work memory; no arbitrary save text. */
function cleanWorkHistory(raw){
  if(!Array.isArray(raw))return [];
  const entries=[];
  for(const item of raw.slice(-128)){
    if(!item||typeof item!=='object'||Array.isArray(item)||
      typeof item.id!=='string'||item.id.length>102||
      !/^e[1-9]\d{0,8}@[0-9]+@[0-9]+#work$/.test(item.id)||
      !careerDefinition(item.careerId)||typeof item.scenarioId!=='string')continue;
    const scene=workScenario(item.careerId,item.scenarioId);
    if(!scene?.options.some(o=>o.id===item.choiceId)||
      !validTime(item.shiftStart)||!validTime(item.at)||item.at<item.shiftStart||
      !Number.isInteger(item.rank)||item.rank<0||
      item.rank>7||
      !Number.isInteger(item.performanceDelta)||item.performanceDelta< -5||
        item.performanceDelta>10||
      !Number.isInteger(item.performanceAfter)||item.performanceAfter<0||
        item.performanceAfter>100||
      !Number.isInteger(item.energyDelta)||item.energyDelta< -20||item.energyDelta>5||
      !Number.isInteger(item.funDelta)||item.funDelta< -10||item.funDelta>10||
      !item.id.endsWith('@'+item.shiftStart+'#work')||
      entries.some(x=>x.id===item.id))continue;
    entries.push({id:item.id,careerId:item.careerId,scenarioId:item.scenarioId,
      shiftStart:item.shiftStart,at:item.at,rank:item.rank,choiceId:item.choiceId,
      auto:item.auto===true,performanceDelta:item.performanceDelta,
      performanceAfter:item.performanceAfter,energyDelta:item.energyDelta,
      funDelta:item.funDelta});
  }
  return entries.slice(-INCIDENT_HISTORY_LIMIT);
}
const validArchiveTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=5256000000;
function cleanEndedContracts(raw,id){
  if(!Array.isArray(raw))return [];
  const seen=new Set(),entries=[];
  for(const item of raw.slice(-8)){
    if(!item||!validEmployeeId(item.employmentId)||seen.has(item.employmentId)||
      !careerDefinition(item.careerId)||!Number.isInteger(item.level)||
      item.level<0||item.level>7||!validArchiveTime(item.at)||
      !['resigned','dismissed'].includes(item.reason)||
      !Number.isInteger(item.risk)||item.risk<0||item.risk>20)continue;
    const branch=typeof item.branchId==='string'&&
      specializationDefinition(item.careerId,item.branchId)?item.branchId:null;
    if(item.level>=5&&!branch)continue;
    seen.add(item.employmentId);
    entries.push({employmentId:item.employmentId,careerId:item.careerId,
      level:item.level,branchId:branch,at:item.at,reason:item.reason,
      risk:item.risk});
  }
  return entries;
}
export function newCareerSystem(additionalIds=[]){
  return createCareerState(careerResidentIds(null,additionalIds));
}
function createCareerState(ids){
  return {schema:CAREER_SCHEMA,nextEmploymentId:1,
    byResident:Object.fromEntries(ids.map(id=>[id,null])),
    settlementIds:[],incidentIds:[],
    incidentHistory:Object.fromEntries(ids.map(id=>[id,[]])),
    professionalGoals:newProfessionalGoals(),
    endedContracts:Object.fromEntries(ids.map(id=>[id,[]])),
    portableLeave:Object.fromEntries(ids.map(id=>[id,0]))};
}
export function restoreCareerSystem(raw,additionalIds=null){
  const residentIds=careerResidentIds(raw,additionalIds);
  return restoreCareerState(raw,residentIds,additionalIds===null&&independentCareerOwners.has(raw));
}
function restoreCareerState(raw,residentIds,independent){
  const state=createCareerState(residentIds);
  if(independent){
    independentCareerOwners.set(state,Object.freeze([...residentIds]));
    state.professionalGoals=newProfessionalGoals(residentIds);
  }
  if(!raw||raw.schema!==CAREER_SCHEMA||typeof raw.byResident!=='object'||!raw.byResident)return state;
  const ids=new Set();
  for(const id of residentIds){
    const entry=cleanContract(raw.byResident[id],id);
    if(entry&&!ids.has(entry.employmentId)){
      state.byResident[id]=entry;ids.add(entry.employmentId);
    }
  }
  for(const id of residentIds){
    state.endedContracts[id]=cleanEndedContracts(raw.endedContracts?.[id],id);
    const portable=raw.portableLeave?.[id];
    state.portableLeave[id]=Number.isSafeInteger(portable)&&portable>=0&&portable<=64?portable:0;
  }
  const max=Math.max(0,...[...ids].map(x=>Number(x.slice(1))),
    ...residentIds.flatMap(id=>
      state.endedContracts[id].map(x=>Number(x.employmentId.slice(1)))));
  const next=raw.nextEmploymentId;
  state.nextEmploymentId=Number.isSafeInteger(next)&&next>max&&next<=999999999
    ?next:max+1;
  if(Array.isArray(raw.settlementIds)){
    state.settlementIds=[...new Set(raw.settlementIds.filter(x=>
      typeof x==='string'&&x.length<=96&&/^e[1-9]\d{0,8}@[0-9]+@[0-9]+$/.test(x)))].slice(-256);
  }
  if(Array.isArray(raw.incidentIds))state.incidentIds=[...new Set(raw.incidentIds.filter(x=>
    typeof x==='string'&&x.length<=102&&/^e[1-9]\d{0,8}@[0-9]+@[0-9]+#work$/.test(x)))].slice(-256);
  for(const id of residentIds)state.incidentHistory[id]=cleanWorkHistory(raw.incidentHistory?.[id]);
  state.professionalGoals=restoreProfessionalGoals(raw.professionalGoals,state);
  return state;
}
/** Pure hire transition. Gameplay/UI and attendance will call this adapter in W1-B.2. */
export function hireCareer(system,residentId,careerId,atMinute,{rankSchedules=false}={}){
  if(!careerResidentIds(system).includes(residentId)||!careerDefinition(careerId)||
    !validTime(atMinute))throw new RangeError('Invalid career hire');
  const state=restoreCareerSystem(system);
  if(state.byResident[residentId])throw new Error('Resident already employed');
  if(state.nextEmploymentId>999999999)throw new RangeError('Employment limit');
  const id='e'+state.nextEmploymentId++;
  const latest=[...state.endedContracts[residentId]].reverse()
    .find(entry=>entry.careerId===careerId);
  const level=latest?Math.max(0,latest.level-1):0;
  const timeOff=restoreCareerTimeOff(null,id);
  const transferred=Math.min(3,state.portableLeave[residentId]||0);
  timeOff.balance=transferred;
  state.portableLeave[residentId]-=transferred;
  const contract={residentId,employmentId:id,careerId,level,
    hiredAt:atMinute,status:'employed',performance:latest?60:50,currentShift:null,
    workedShifts:0,rankShifts:0,missedShifts:0,lateShifts:0,
    timeOff,workMode:'normal',discipline:newCareerDiscipline(),workLife:newWorkLife()};
  // Explicit real-offer opt-in. Legacy programmatic fixtures keep the historical
  // catalog schedule; only genuine new hiring gets the approved F schedule.
  if(rankSchedules)contract.shiftSchedule=newShiftSchedule(atMinute,level);
  if(latest?.branchId&&specializationDefinition(careerId,latest.branchId)){
    contract.specialization={schema:1,id:latest.branchId,chosenAt:atMinute,
      workedShiftsAtChoice:0,focusReceiptId:null,focusScenarioId:null,focusAt:null};
    if(level>=5)contract.seniorProofs=resetSeniorProof(contract,atMinute);
  }
  state.byResident[residentId]=contract;
  return state;
}
export function resignCareer(system,residentId){
  if(!careerResidentIds(system).includes(residentId))throw new RangeError('Invalid resident');
  const state=restoreCareerSystem(system);
  state.byResident[residentId]=null;
  return state;
}

/** Archive only after all salary/shift-summary receipts are written and actor is home.
 * Handles resignation and employer dismissal identically for earned career/leave.
 */
export function separateCareer(system,residentId,reason,atMinute){
  if(!careerResidentIds(system).includes(residentId)||!validArchiveTime(Math.floor(atMinute))||
    !['resigned','dismissed'].includes(reason))throw new RangeError('Invalid separation');
  const state=restoreCareerSystem(system);
  const contract=state.byResident[residentId];
  if(!contract||contract.currentShift&&contract.currentShift.phase!=='pending')
    return {ok:false,reason:'Сначала завершите смену'};
  // Resigning before departure is legal even when a 60-minute reminder created
  // a pending shift; that shift must never later settle as an absence.
  contract.currentShift=null;
  if(contract.discipline?.pendingDismissal)reason='dismissed';
  const risk=disciplineRisk(contract.discipline);
  const branchId=contract.specialization?.id||null;
  const archived={employmentId:contract.employmentId,careerId:contract.careerId,
    level:contract.level,branchId,at:Math.floor(atMinute),reason,risk};
  const history=state.endedContracts[residentId];
  if(!history.some(e=>e.employmentId===archived.employmentId))history.push(archived);
  if(history.length>8)history.splice(0,history.length-8);
  const leave=contract.timeOff||{};
  const booked=(leave.bookings||[]).filter(b=>b.type==='paid'&&!b.settled).length;
  state.portableLeave[residentId]=Math.min(64,state.portableLeave[residentId]+
    Math.max(0,leave.balance||0)+booked);
  state.byResident[residentId]=null;
  return {ok:true,careerSystem:state,archived};
}

/** Bind only the explicitly admitted owners of a branded independent candidate.
 * Blank legacy rows can be discarded; meaningful unmatched rows must first be
 * transferred by the future lifecycle migration, never silently normalized away.
 * Existing native sanitizers and global sequence/receipt watermarks are reused. */
export function bindIndependentCareerScope(root){
 if(!isIndependentSoloHousehold(root))throw new TypeError('Expected independent career qualification');
 const ids=admittedResidentIds(root),raw=root.careerSystem;
 if(raw?.schema!==CAREER_SCHEMA||!raw.byResident)throw new TypeError('Invalid independent career state');
 const nonempty=v=>v!==null&&v!==undefined&&v!==0&&(typeof v!=='object'||Object.keys(v).length>0);
 const maps=[raw.byResident,raw.incidentHistory,raw.endedContracts,raw.portableLeave,raw.professionalGoals?.byResident,
  root.recruitmentSystem?.byResident,root.recruitmentSystem?.history,root.recruitmentSystem?.cooldowns];
 for(const map of maps){
  if(!map||typeof map!=='object'||Array.isArray(map))throw new TypeError('Invalid independent career owner map');
  if(Object.entries(map).some(([id,row])=>!ids.includes(id)&&nonempty(row)))throw new TypeError('Untransferred career owner');
 }
 return restoreCareerState(raw,ids,true);
}
export function independentCareerScopeMatches(root){
 if(!isIndependentSoloHousehold(root)||!independentCareerOwners.has(root.careerSystem))return false;
 const ids=admittedResidentIds(root),scope=independentCareerOwners.get(root.careerSystem);
 return ids.length===scope.length&&ids.every(id=>scope.includes(id))&&
 [root.careerSystem.byResident,root.careerSystem.incidentHistory,root.careerSystem.endedContracts,
  root.careerSystem.portableLeave,root.careerSystem.professionalGoals?.byResident,
  root.recruitmentSystem?.byResident,root.recruitmentSystem?.history,root.recruitmentSystem?.cooldowns]
 .every(map=>map&&Object.keys(map).length===ids.length&&ids.every(id=>Object.hasOwn(map,id)));
}
