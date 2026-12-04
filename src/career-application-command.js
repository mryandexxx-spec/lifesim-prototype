/** RC01 and WK01: prepare bounded native career commands + notice effects on a detached
 * candidate. Persistence is owned by the existing game/session writer.
 * No general mutation API, storage key, clock or gameplay policy here. */
import {submitCareerApplication,startCareerInterview,answerCareerInterview,markRecruitmentRead} from './career-recruitment.js';
import {careerDefinition} from './career-catalog.js';
import {residentDisplayName} from './resident-hud.js';
import {activeResidentActor,activeResidenceIds,savedResidentActor,isIndependentSoloHousehold} from './resident-registry.js';
import {biographyFactKeys,BIOGRAPHY_DEFINITIONS} from './life-biography.js';
import {appendNotification} from './notification-history.js';
import {requestCareerDeparture,socialCommandBlockedByWork,residentUnavailableForHome} from './career-work.js';
import {removeQueuedAction,queueMutationRevision} from './action-queue.js';
const reject=reason=>({ok:false,reason});
const own=(o,k)=>Object.hasOwn(o,k);
const plain=o=>o&&typeof o==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const equal=(a,b)=>a===b||(Array.isArray(a)||Array.isArray(b)
 ?Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]))
 :plain(a)&&plain(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k])));
function capture(root){
 const counts=new Map(),stack=new Set();let nodes=0;
 function visit(v,depth){
  if(++nodes>500000||depth>40)throw Error('state-bounds');
  if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return;
  if((!plain(v)&&!Array.isArray(v))||stack.has(v))throw Error('non-json-state');
  if(Array.isArray(v)&&(Object.getPrototypeOf(v)!==Array.prototype||Object.keys(v).length!==v.length||Object.keys(v).some((k,i)=>k!==String(i))))throw Error('non-json-array');
  if('toJSON' in v)throw Error('custom-json');
  counts.set(v,(counts.get(v)||0)+1);stack.add(v);
  for(const k of Object.keys(v)){
   const d=Object.getOwnPropertyDescriptor(v,k);
   if(!d||!own(d,'value')||['__proto__','constructor','prototype'].includes(k))throw Error('non-json-property');
   visit(d.value,depth+1);
  }
  stack.delete(v);
 }
 visit(root,0);
 const bytes=JSON.stringify(root);
 return {bytes,data:JSON.parse(bytes),counts};
}
function adoptionFields(before){
  const ops=[],checks=[];
  const unique=obj=>{if(before.counts.get(obj)!==1)throw Error('aliased-target');};
  function field(obj,key,value,allowMissing=false){
   unique(obj);const d=Object.getOwnPropertyDescriptor(obj,key);
   if(!d){if(!allowMissing||!Object.isExtensible(obj))throw Error('missing-target');}
   else if(!own(d,'value')||!d.writable)throw Error('nonwritable-target');
   checks.push(()=>{
    const now=Object.getOwnPropertyDescriptor(obj,key);
    if(!d){if(now||!Object.isExtensible(obj))throw Error('changed-target');}
    else if(!now||!own(now,'value')||now.value!==d.value||now.writable!==d.writable||now.enumerable!==d.enumerable||now.configurable!==d.configurable)throw Error('changed-target');
   });
   ops.push(()=>Object.defineProperty(obj,key,d?{...d,value}:{value,writable:true,enumerable:true,configurable:true}));
  }

 return {ops,checks,unique,field};
}
function planCareerNotices(live,candidate,oldHistory,oldRows,originalCandidateRows,{ops,checks,unique,field}){
  const history=candidate.notificationHistory;
  if(oldHistory==null){
   field(live,'notificationHistory',history,true);
  }else{
   if(!plain(oldHistory)||!Array.isArray(oldRows)||oldRows.length!==originalCandidateRows.length)throw Error('invalid-history');
   const retained=history.entries.map(row=>{
    const i=originalCandidateRows.indexOf(row);
    if(i<0)return row;
    const original=oldRows[i];
    if(!plain(original)||!equal(Object.keys(original).sort(),Object.keys(row).sort()))throw Error('invalid-notice-row');
    for(const k of Object.keys(row))if(!equal(original[k],row[k])){
     if(!['id','at','repeat','read'].includes(k))throw Error('unexpected-notice-diff');
     field(original,k,row[k]);
    }
    return original;
   });
   if(oldHistory.nextId!==history.nextId)field(oldHistory,'nextId',history.nextId);
   if(retained.length!==oldRows.length||retained.some((row,i)=>row!==oldRows[i])){
    unique(oldRows);
    if(!Object.isExtensible(oldRows)||!Object.getOwnPropertyDescriptor(oldRows,'length').writable)throw Error('nonwritable-notices');
    const slots=oldRows.map((_,i)=>Object.getOwnPropertyDescriptor(oldRows,String(i)));
    if(slots.some(d=>!d||!own(d,'value')||!d.writable||!d.configurable))throw Error('nonwritable-notice-row');
    checks.push(()=>{
     if(live.notificationHistory!==oldHistory||oldHistory.entries!==oldRows||!Object.isExtensible(oldRows)||!Object.getOwnPropertyDescriptor(oldRows,'length').writable||oldRows.length!==slots.length||
      slots.some((d,i)=>{const n=Object.getOwnPropertyDescriptor(oldRows,String(i));return !n||n.value!==d.value||!n.writable||!n.configurable;}))throw Error('changed-notices');
    });
    ops.push(()=>{for(let i=0;i<retained.length;i++)Object.defineProperty(oldRows,String(i),{value:retained[i],writable:true,enumerable:true,configurable:true});oldRows.length=retained.length;});
   }
  }
}
export function cloneCareerApplicationState(root){
 try{return {ok:true,candidate:capture(root).data};}catch{return reject('application-state-unqualified');}
}
export function prepareCareerApplication(live,candidate,id,careerId,knownBiographyKeys){
 try{
  if(live===candidate||!activeResidentActor(live,id)||!activeResidentActor(candidate,id)||
    !Array.isArray(knownBiographyKeys)||knownBiographyKeys.some(k=>typeof k!=='string')||
    !equal(activeResidenceIds(live),activeResidenceIds(candidate)))return reject('application-state-unqualified');
  const before=capture(live),detached=capture(candidate);
  if(!equal(before.data,detached.data)||[...detached.counts.keys()].some(o=>before.counts.has(o)))return reject('application-state-unqualified');
  const next=live.recruitmentSystem?.nextApplicationId;
  const oldHistory=live.notificationHistory,oldRows=oldHistory?.entries;
  const originalCandidateRows=candidate.notificationHistory?.entries?.slice()??[];
  const result=submitCareerApplication(candidate,id,careerId);
  if(!result.ok)return result;
  const name=residentDisplayName(candidate,id),title=careerDefinition(careerId)?.title;
  if(!name||!title||live.recruitmentSystem.byResident[id]!==null||result.app!==candidate.recruitmentSystem.byResident[id])return reject('application-state-unqualified');
  const nextBiographyKeys=biographyFactKeys(candidate),known=new Set(knownBiographyKeys);
  const added=nextBiographyKeys.filter(k=>!known.has(k)),messages=[];
  if(added.length)messages.push('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)]+(added.length>1?' и ещё '+(added.length-1):''));
  messages.push(name+': отклик отправлен · '+title);
  for(const message of messages)if(!appendNotification(candidate,message))return reject('application-state-unqualified');
  const final=capture(candidate),shadow=before.data;
  shadow.recruitmentSystem.nextApplicationId=next+1;
  shadow.recruitmentSystem.byResident[id]=final.data.recruitmentSystem.byResident[id];
  shadow.notificationHistory=final.data.notificationHistory;
  if(!equal(shadow,final.data))return reject('application-state-unqualified');
  const {ops,checks,unique,field}=adoptionFields(before);
  const rs=live.recruitmentSystem,slotsRoot=rs.byResident,priorRows=oldRows?.slice();
  field(rs,'nextApplicationId',next+1);
  field(rs.byResident,id,result.app);
  planCareerNotices(live,candidate,oldHistory,oldRows,originalCandidateRows,{ops,checks,unique,field});
  let used=false;
  return {ok:true,messages,nextBiographyKeys,adopt(){
   if(used||capture(live).bytes!==before.bytes||live.recruitmentSystem!==rs||live.notificationHistory!==oldHistory||rs.byResident!==slotsRoot||
    (oldHistory&&(oldHistory.entries!==oldRows||oldRows.some((row,i)=>row!==priorRows[i]))))throw Error('application-adoption-stale');
   used=true;
   for(const check of checks)check();
   for(const op of ops)op();
   if(!equal(capture(live).data,final.data))throw Error('application-adoption-mismatch');
  }};
 }catch{return reject('application-state-unqualified');}
}

/** WK01: same native eligibility and global pending-social sweep as the
 * established manual departure. The only postcommit queue mutation is
 * removeQueuedAction, so live owner revisions and surviving rows stay native. */
export function prepareCareerDeparture(live,candidate,id,employmentId,shiftId,knownBiographyKeys){
 const invalid=()=>reject('departure-state-unqualified');
 try{
  if(live===candidate||!activeResidentActor(live,id)||!activeResidentActor(candidate,id)||
    !Array.isArray(knownBiographyKeys)||knownBiographyKeys.some(k=>typeof k!=='string')||
    !equal(activeResidenceIds(live),activeResidenceIds(candidate)))return invalid();
  const contract=live.careerSystem?.byResident?.[id],shift=contract?.currentShift;
  if(!contract||!shift||typeof employmentId!=='string'||typeof shiftId!=='string'||
     contract.employmentId!==employmentId||shift.id!==shiftId)return reject('stale-departure');
  const before=capture(live),detached=capture(candidate);
  if(!equal(before.data,detached.data)||[...detached.counts.keys()].some(o=>before.counts.has(o)))return invalid();
  const oldHistory=live.notificationHistory,oldRows=oldHistory?.entries,priorRows=oldRows?.slice();
  const originalCandidateRows=candidate.notificationHistory?.entries?.slice()??[];
  const result=requestCareerDeparture(candidate,id,candidate.minutes);
  if(!result.ok)return result;
  const name=residentDisplayName(candidate,id);
  if(!name)return invalid();
  const nextBiographyKeys=biographyFactKeys(candidate),known=new Set(knownBiographyKeys);
  const added=nextBiographyKeys.filter(k=>!known.has(k)),messages=[];
  if(added.length)messages.push('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)]+(added.length>1?' и ещё '+(added.length-1):''));
  messages.push(name+' идёт к выходу'+(result.canceledSocial?' · общение отменено ('+result.canceledSocial+')':''));
  for(const message of messages)if(!appendNotification(candidate,message))return invalid();
  const final=capture(candidate),shadow=before.data,fields=adoptionFields(before),{ops,checks,unique,field}=fields;
  const system=live.careerSystem,by=system.byResident,queues=live.actionQueues,pending=queues.byResident;
  unique(system);unique(by);unique(contract);unique(queues);unique(pending);
  field(shift,'phase','departing');shadow.careerSystem.byResident[id].currentShift.phase='departing';
  const actorFor=(root,who)=>isIndependentSoloHousehold(root)?activeResidentActor(root,who):savedResidentActor(root,who);
  const shadowActor=who=>isIndependentSoloHousehold(live)?shadow.people[who]?.actor:
    who==='alex'?shadow:who==='mira'?shadow.otherSim:shadow.population?.residentsById?.[who]?.actor;
  const actors=new Map();
  function event(who,value){
   const actor=actorFor(live,who),copy=shadowActor(who);
   if(!actor||!copy)throw Error('missing-actor');
   actors.set(who,actor);field(actor,'event',value);copy.event=value;
  }
  event(id,'Идёт к выходу на работу');
  const witnesses=[],seqs=new Set();let canceled=0;
  for(const [who,rows] of Object.entries(pending)){
   if(!Array.isArray(rows))return invalid();
   const removed=rows.filter(row=>socialCommandBlockedByWork(candidate,who,row));
   if(!removed.length)continue;
   unique(rows);
   if(!Object.isExtensible(rows)||Object.getOwnPropertyDescriptor(rows,'length')?.writable!==true)throw Error('nonwritable-queue');
   const slots=rows.map((row,i)=>{
    const d=Object.getOwnPropertyDescriptor(rows,String(i));
    if(!d||!own(d,'value')||!d.writable||!d.configurable)throw Error('nonwritable-queue-row');
    return d;
   });
   for(const row of removed){
    unique(row);
    if(!Number.isSafeInteger(row.seq)||row.seq<1||seqs.has(row.seq)||rows.filter(v=>v.seq===row.seq).length!==1)throw Error('ambiguous-queue-row');
    seqs.add(row.seq);
   }
   const revision=queueMutationRevision(queues,who),retained=rows.filter(row=>!removed.includes(row));
   witnesses.push({who,rows,revision,slots,removed,retained});
   shadow.actionQueues.byResident[who]=shadow.actionQueues.byResident[who].filter(row=>!removed.some(v=>v.seq===row.seq));
   canceled+=removed.length;
   const actor=actorFor(candidate,who);
   if(actor&&!actor.action&&!residentUnavailableForHome(candidate,who)&&!candidate.socialAction&&
      ![candidate.additionalSocial?.initiator,candidate.additionalSocial?.partner].includes(who)){
    event(who,'Общение отменено: участник на работе или в дороге ('+removed.length+')');
   }
  }
  if((result.canceledSocial??0)!==canceled)return invalid();
  shadow.notificationHistory=final.data.notificationHistory;
  if(!equal(shadow,final.data))return invalid();
  planCareerNotices(live,candidate,oldHistory,oldRows,originalCandidateRows,fields);
  const allRevisions=Object.keys(pending).map(who=>[who,pending[who],queueMutationRevision(queues,who)]);
  function checkLive(){
   if(capture(live).bytes!==before.bytes||live.careerSystem!==system||system.byResident!==by||by[id]!==contract||contract.currentShift!==shift||
    live.actionQueues!==queues||queues.byResident!==pending||live.notificationHistory!==oldHistory||
    (oldHistory&&(oldHistory.entries!==oldRows||oldRows.some((row,i)=>row!==priorRows[i])))||
    [...actors].some(([who,actor])=>actorFor(live,who)!==actor))throw Error('departure-adoption-stale');
   for(const [who,rows,revision] of allRevisions)if(pending[who]!==rows||queueMutationRevision(queues,who)!==revision)throw Error('departure-queue-stale');
   for(const {rows,slots} of witnesses){
    if(!Object.isExtensible(rows)||!Object.getOwnPropertyDescriptor(rows,'length').writable||rows.length!==slots.length||
      slots.some((d,i)=>{const n=Object.getOwnPropertyDescriptor(rows,String(i));return !n||!own(n,'value')||n.value!==d.value||!n.writable||!n.configurable;}))throw Error('departure-queue-stale');
   }
   for(const check of checks)check();
  }
  checkLive();let used=false;
  return {ok:true,messages,nextBiographyKeys,canceledSocial:canceled,validate:checkLive,adopt(){
   if(used)throw Error('departure-adoption-stale');checkLive();used=true;
   for(const op of ops)op();
   for(const {who,rows,revision,removed,retained} of witnesses){
    for(const row of removed)if(!rows.includes(row)||!removeQueuedAction(queues,who,row.seq))throw Error('departure-remove-failed');
    if(queueMutationRevision(queues,who)!==revision+removed.length||
       rows.length!==retained.length||rows.some((row,i)=>row!==retained[i]))throw Error('departure-queue-mismatch');
   }
   if(!equal(capture(live).data,final.data))throw Error('departure-adoption-mismatch');
  }};
 }catch{return invalid();}
}


/** RC02/03/07: fixed native recruitment operations, never arbitrary patches. */
export function prepareRecruitmentStep(live,candidate,id,expectedApp,command,knownBiographyKeys){
 const invalid=()=>reject('recruitment-state-unqualified');
 try{
  if(live===candidate||!activeResidentActor(live,id)||!activeResidentActor(candidate,id)||
     !Array.isArray(knownBiographyKeys)||knownBiographyKeys.some(k=>typeof k!=='string')||
     !equal(activeResidenceIds(live),activeResidenceIds(candidate)))return invalid();
  const rs=live.recruitmentSystem,by=rs?.byResident,app=by?.[id];
  const type=command?.type,interview=app?.interview,answers=interview?.answers;
  if(!app||app!==expectedApp||app.id!==command?.appId||app.phase!==command.phase||
     !['start','answer','read'].includes(type))return reject('stale-recruitment');
  if(type==='answer'&&(!Array.isArray(answers)||!Number.isInteger(command.index)||
     command.index<0||command.index>2||answers.length!==command.index||typeof command.choiceId!=='string'))
   return reject('stale-question');
  const before=capture(live),detached=capture(candidate);
  if(!equal(before.data,detached.data)||[...detached.counts.keys()].some(o=>before.counts.has(o)))return invalid();
  const oldHistory=live.notificationHistory,oldRows=oldHistory?.entries,priorRows=oldRows?.slice();
  const originalCandidateRows=candidate.notificationHistory?.entries?.slice()??[];
  const result=type==='start'?startCareerInterview(candidate,id):
   type==='answer'?answerCareerInterview(candidate,id,command.choiceId):
   markRecruitmentRead(candidate,id)?{ok:true}:reject('already-read');
  if(!result.ok)return result;
  const next=candidate.recruitmentSystem.byResident[id],shadow=before.data,shadowApp=shadow.recruitmentSystem.byResident[id];
  const fields=adoptionFields(before),{ops,checks,unique,field}=fields;
  unique(rs);unique(by);unique(app);
  if(type==='start'){
   field(app,'interview',next.interview);field(app,'phase','interview_active');field(app,'unread',false);
   shadowApp.interview=next.interview;shadowApp.phase='interview_active';shadowApp.unread=false;
  }else if(type==='answer'){
   unique(interview);unique(answers);
   if(!Object.isExtensible(answers)||!Object.getOwnPropertyDescriptor(answers,'length')?.writable||
      answers.some((v,i)=>{const d=Object.getOwnPropertyDescriptor(answers,String(i));return !d||!d.writable||!d.configurable;}))return invalid();
   const index=command.index,slots=answers.map((_,i)=>Object.getOwnPropertyDescriptor(answers,String(i)));
   checks.push(()=>{
    if(answers.length!==index||!Object.isExtensible(answers)||!Object.getOwnPropertyDescriptor(answers,'length')?.writable||
       slots.some((d,i)=>{const n=Object.getOwnPropertyDescriptor(answers,String(i));return !n||n.value!==d.value||!n.writable||!n.configurable;}))throw Error('changed-answers');
   });
   field(answers,String(index),command.choiceId,true);shadowApp.interview.answers.push(command.choiceId);
   if(index===2){
    field(app,'phase','waiting_decision');field(app,'decisionDueAt',Math.ceil(candidate.minutes+120));
    shadowApp.phase='waiting_decision';shadowApp.decisionDueAt=Math.ceil(candidate.minutes+120);
   }
  }else{
   field(app,'unread',false);shadowApp.unread=false;
  }
  const nextBiographyKeys=biographyFactKeys(candidate),known=new Set(knownBiographyKeys);
  const added=nextBiographyKeys.filter(k=>!known.has(k)),messages=[];
  if(added.length)messages.push('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)]+(added.length>1?' и ещё '+(added.length-1):''));
  for(const message of messages)if(!appendNotification(candidate,message))return invalid();
  const final=capture(candidate);shadow.notificationHistory=final.data.notificationHistory;
  if(!equal(shadow,final.data))return invalid();
  planCareerNotices(live,candidate,oldHistory,oldRows,originalCandidateRows,fields);
  function validate(){
   if(capture(live).bytes!==before.bytes||live.recruitmentSystem!==rs||rs.byResident!==by||by[id]!==app||
      app.interview!==interview||interview?.answers!==answers||live.notificationHistory!==oldHistory||
      (oldHistory&&(oldHistory.entries!==oldRows||oldRows.some((row,i)=>row!==priorRows[i]))))throw Error('recruitment-adoption-stale');
   for(const check of checks)check();
  }
  validate();let used=false;
  return {ok:true,messages,nextBiographyKeys,feedback:result.feedback,validate,adopt(){
   if(used)throw Error('recruitment-adoption-stale');validate();used=true;
   for(const op of ops)op();
   if(!equal(capture(live).data,final.data))throw Error('recruitment-adoption-mismatch');
  }};
 }catch{return invalid();}
}
