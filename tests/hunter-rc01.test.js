import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {cloneCareerApplicationState,prepareCareerApplication,prepareCareerDeparture,prepareRecruitmentStep} from '../src/career-application-command.js';
import {submitCareerApplication,RECRUITMENT_CAREERS,FAST_OFFER_CAREERS,startCareerInterview,answerCareerInterview,markRecruitmentRead,progressCareerRecruitment} from '../src/career-recruitment.js';
import {careerDefinition} from '../src/career-catalog.js';
import {residentDisplayName} from '../src/resident-hud.js';
import {activeResidenceIds,savedResidentActor,snapshotIndependentHousehold} from '../src/resident-registry.js';
import {appendNotification} from '../src/notification-history.js';
import {biographyFactKeys,BIOGRAPHY_DEFINITIONS} from '../src/life-biography.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {writeV1Save} from '../src/qsk-09-save-safety.js';
import {createProfile} from '../src/trait-catalog.js';
import {enqueueAction,queueMutationRevision,createQueueEditGate,parkQueuedHead} from '../src/action-queue.js';
import {hireCareer,separateCareer} from '../src/career-state.js';
import {startPhoneCall} from '../src/phone-calls.js';
import {queueAddressedSocial,dispatchAddressedSocial} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {withPopulation} from './lp-03-d2-fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=r=>{assert.equal(r?.ok,true,r?.reason);return r;};
const sha=x=>createHash('sha256').update(x).digest('hex');
function fresh(date='2026-11-21'){const root=loadHousehold(copy(newHousehold(date)));setHouseholdAutonomy(root,false);return root;}
function storage(source){
 const map=new Map([['v1',source]]);
 let fault='none',writes=0,attempted=false,hook=null;
 return {map,arm(f,h=null){fault=f;writes=0;attempted=false;hook=h;},writes:()=>writes,
  getItem(k){if(attempted&&fault==='denied'&&k==='bound')throw Error('readback denied');return map.get(k)??null;},
  setItem(k,v){writes++;attempted=true;if(hook)hook();
   if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
   if(fault==='noop')return;
   map.set(k,v);
   if(fault==='after-throw')throw Error('after storage write');
  }};
}
function bound(count,fixture=fresh()){
 const source=JSON.stringify(fixture),st=storage(source);
 const s=openIndependentStorageSession(st,'v1','bound');
 assert.equal(s.status,'ready',s.reason);ok(s.write());
 const draft={identity:{firstName:'Test',lastName:'Resident',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
 while(activeResidenceIds(s.root).length<count){const created=ok(s.profile({type:'create',draft}));ok(s.profile({type:'admit',id:created.id}));}
 return {s,st,source};
}
function dirty(root,id){
 assert.ok(appendNotification(root,'Uncommitted test notice'));
 const a=savedResidentActor(root,id);assert.ok(enqueueAction(root.actionQueues,id,{type:'move',x:a.position.x,z:a.position.z}));
}
function oracle(root,id,careerId,known=[]){
 const prior=root.recruitmentSystem.nextApplicationId,at=root.minutes;
 const app=ok(submitCareerApplication(root,id,careerId)).app;
 assert.deepEqual(app,{id:'a'+prior,residentId:id,careerId,appliedAt:at,
  replyDueAt:Math.ceil(at+(FAST_OFFER_CAREERS.includes(careerId)?180:360)),
  phase:'waiting_reply',unread:false,interview:null,decisionDueAt:null,
  ...(careerId==='kitchen-studio'?{kitchenSkill:3}:{})});
 if(careerId==='kitchen-studio')assert.ok(Number.isInteger(app.kitchenSkill)&&app.kitchenSkill>=0&&app.kitchenSkill<=10);
 const keys=biographyFactKeys(root),added=keys.filter(k=>!known.includes(k)),messages=[];
 if(added.length)messages.push('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)]+(added.length>1?' и ещё '+(added.length-1):''));
 messages.push(residentDisplayName(root,id)+': отклик отправлен · '+careerDefinition(careerId).title);
 for(const m of messages)assert.ok(appendNotification(root,m));
 return {messages,nextBiographyKeys:keys};
}
for(const careerId of RECRUITMENT_CAREERS)test('RC01 V1 native oracle '+careerId,()=>{
 const live=fresh();if(careerId==='kitchen-studio')live.skills.xpById.cooking=100;
 const st=storage(JSON.stringify(live)),peer=savedResidentActor(live,'mira'),q=live.actionQueues;
 dirty(live,'mira');const before=JSON.stringify(live),known=biographyFactKeys(live),expected=copy(live);
 const feedback=oracle(expected,'alex',careerId,known);
 const candidate=ok(cloneCareerApplicationState(live)).candidate;
 const plan=ok(prepareCareerApplication(live,candidate,'alex',careerId,known));
 assert.equal(JSON.stringify(live),before);assert.deepEqual(candidate,expected);
 assert.deepEqual(plan.messages,feedback.messages);
 st.arm('none');ok(writeV1Save(st,'v1',candidate));plan.adopt();
 assert.equal(st.writes(),1);assert.deepEqual(live,expected);assert.equal(st.map.get('v1'),JSON.stringify(candidate));
 assert.equal(savedResidentActor(live,'mira'),peer);assert.equal(live.actionQueues,q);
 assert.deepEqual(loadHousehold(JSON.parse(st.map.get('v1'))).recruitmentSystem,expected.recruitmentSystem);
 assert.throws(()=>plan.adopt(),/stale/);
});
for(const count of [2,4])for(const fault of ['none','quota','noop','after-throw','denied'])test('RC01 bound '+count+' '+fault,()=>{
 const {s,st,source}=bound(count),root=s.root,ids=activeResidenceIds(root),owner=ids.at(-1),peer=savedResidentActor(root,ids[0]);
 dirty(root,ids[0]);
 const before=JSON.stringify(root),prior=st.map.get('bound'),q=root.actionQueues,history=root.notificationHistory,rows=history.entries,notice=rows.at(-1);
 const expected=ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(root)).bytes)).root;
 const known=biographyFactKeys(root),feedback=oracle(expected,owner,'editorial',known);
 console.log('RC01_FIXTURE',count,fault,sha(before),sha(prior));
 st.arm(fault);const result=s.submitCareerApplication(root,owner,'editorial',known);
 assert.equal(st.writes(),1);assert.equal(st.map.get('v1'),source);assert.equal(s.root,root);
 assert.equal(savedResidentActor(root,ids[0]),peer);assert.equal(root.actionQueues,q);assert.equal(root.notificationHistory,history);assert.equal(history.entries,rows);assert.ok(rows.includes(notice));
 if(fault==='none'){
  ok(result);assert.deepEqual(result.messages,feedback.messages);assert.deepEqual(result.nextBiographyKeys,feedback.nextBiographyKeys);
  assert.deepEqual(snapshotIndependentHousehold(root),snapshotIndependentHousehold(expected));
  assert.equal(JSON.parse(st.map.get('bound')).checkpoint,ok(prepareIndependentCheckpointWrite(expected)).bytes);
  st.arm('none');assert.equal(s.submitCareerApplication(root,owner,'editorial',known).ok,false);assert.equal(st.writes(),0);
  st.arm('none');ok(s.write());assert.deepEqual(snapshotIndependentHousehold(root),snapshotIndependentHousehold(expected));
  // The native writer may canonicalize property order once, but it never
  // needs to write identical bytes. A new real notice must be saved once.
  const settled=st.map.get('bound');st.arm('none');ok(s.write());assert.equal(st.writes(),0);assert.equal(st.map.get('bound'),settled);
  assert.ok(appendNotification(root,'New notice after successful submission'));
  st.arm('none');ok(s.write());assert.equal(st.writes(),1);
 }else{
  assert.equal(result.ok,false);assert.equal(result.reason,fault==='quota'?'quota':'uncertain-write');
  assert.equal(JSON.stringify(root),before);assert.equal(s.locked,fault!=='quota');assert.equal(s.uncertain,fault!=='quota');
  if(['quota','noop'].includes(fault))assert.equal(st.map.get('bound'),prior);
  else assert.equal(JSON.parse(st.map.get('bound')).checkpoint,ok(prepareIndependentCheckpointWrite(expected)).bytes);
 }
 st.arm('none');const reopened=openIndependentStorageSession(st,'v1','bound');assert.equal(reopened.status,'ready',reopened.reason);
 assert.equal(reopened.root.recruitmentSystem.byResident[owner]?.careerId??null,['none','after-throw','denied'].includes(fault)?'editorial':null);
});
for(const kind of ['invalid-career','duplicate','limit','frozen','alias'])test('RC01 preflight '+kind,()=>{
 const live=fresh();
 if(kind==='duplicate')ok(submitCareerApplication(live,'alex','editorial'));
 if(kind==='limit')live.recruitmentSystem.nextApplicationId=1000000000;
 if(kind==='frozen')Object.freeze(live.recruitmentSystem.byResident);
 if(kind==='alias')live.extraAlias=live.recruitmentSystem.byResident;
 const before=JSON.stringify(live),candidate=ok(cloneCareerApplicationState(live)).candidate;
 const result=prepareCareerApplication(live,candidate,'alex',kind==='invalid-career'?'missing':'editorial',[]);
 assert.equal(result.ok,false);assert.equal(JSON.stringify(live),before);
});
test('RC01 V1 history cap and rollover preserve surviving row identities',()=>{
 const live=fresh();
 for(let i=0;i<100;i++)assert.ok(appendNotification(live,'Notice '+i));
 live.notificationHistory.nextId=Number.MAX_SAFE_INTEGER-1;
 const history=live.notificationHistory,rows=history.entries,old=rows.slice(),expected=copy(live);
 oracle(expected,'alex','editorial',[]);
 const candidate=ok(cloneCareerApplicationState(live)).candidate,plan=ok(prepareCareerApplication(live,candidate,'alex','editorial',[]));
 assert.equal(history.nextId,Number.MAX_SAFE_INTEGER-1);
 plan.adopt();assert.equal(live.notificationHistory,history);assert.equal(history.entries,rows);
 assert.equal(rows.length,100);assert.equal(rows[0],old[1]);assert.equal(rows[0].id,2);assert.deepEqual(live,expected);
});
test('RC01 coalesces native matching notice and keeps its identity',()=>{
 const live=fresh(),message=residentDisplayName(live,'alex')+': отклик отправлен · '+careerDefinition('editorial').title;
 assert.ok(appendNotification(live,message));const row=live.notificationHistory.entries.at(-1);row.read=true;
 const candidate=ok(cloneCareerApplicationState(live)).candidate,plan=ok(prepareCareerApplication(live,candidate,'alex','editorial',[]));
 plan.adopt();assert.equal(live.notificationHistory.entries.at(-1),row);assert.equal(row.read,false);assert.equal(row.repeat,2);
});
test('RC01 initial or stale bound session does not write',()=>{
 const st=storage(JSON.stringify(fresh())),s=openIndependentStorageSession(st,'v1','bound');
 assert.equal(s.status,'ready',s.reason);st.arm('none');
 assert.equal(s.submitCareerApplication(s.root,'alex','editorial',[]).ok,false);assert.equal(st.writes(),0);
 ok(s.write());st.arm('none');assert.equal(s.submitCareerApplication(copy(s.root),'alex','editorial',[]).ok,false);assert.equal(st.writes(),0);
});
test('RC01 reentrant bound writer is refused during commit',()=>{
 const {s,st}=bound(2),root=s.root;
 st.arm('none',()=>{assert.equal(s.write().ok,false);assert.equal(s.submitCareerApplication(root,'mira','editorial',[]).ok,false);});
 ok(s.submitCareerApplication(root,'alex','editorial',[]));assert.equal(st.writes(),1);assert.equal(root.recruitmentSystem.byResident.mira,null);
});
test('RC01 and native queue edits exclude reentrant commands in both directions',()=>{
 for(const careerFirst of [true,false]){
  const {s,st}=bound(2),root=s.root,peer=savedResidentActor(root,'mira');
  const row=enqueueAction(root.actionQueues,'mira',{type:'move',x:peer.position.x,z:peer.position.z});
  assert.ok(row);
  const command={type:'remove-pending',residentId:'mira',seq:row.seq};
  let nested;
  st.arm('none',()=>{nested=careerFirst?s.editQueue(root,command):s.submitCareerApplication(root,'alex','editorial',[]);assert.equal(nested.ok,false);});
  ok(careerFirst?s.submitCareerApplication(root,'alex','editorial',[]):s.editQueue(root,command));
  assert.equal(st.writes(),1);assert.equal(nested.ok,false);
  assert.equal(!!root.recruitmentSystem.byResident.alex,careerFirst);
  st.arm('none');
  ok(careerFirst?s.editQueue(root,command):s.submitCareerApplication(root,'alex','editorial',[]));
  assert.equal(st.writes(),1);
  assert.equal(root.recruitmentSystem.byResident.alex.careerId,'editorial');
 }
});
test('RC01 after-write identity change fences instead of retrying',()=>{
 const {s,st}=bound(2),root=s.root;
 st.arm('none',()=>{root.recruitmentSystem.byResident={...root.recruitmentSystem.byResident};});
 const result=s.submitCareerApplication(root,'alex','editorial',[]);
 assert.equal(result.reason,'uncertain-write');assert.equal(s.locked,true);assert.equal(s.uncertain,true);assert.equal(st.writes(),1);assert.equal(root.recruitmentSystem.byResident.alex,null);
 st.arm('none');assert.equal(s.write().ok,false);assert.equal(st.writes(),0);
 const reopened=openIndependentStorageSession(st,'v1','bound');assert.equal(reopened.status,'ready',reopened.reason);assert.equal(reopened.root.recruitmentSystem.byResident.alex.careerId,'editorial');
});

test('RC01 production bridge is the only submit route and uses transient presentation',()=>{
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const phone=readFileSync(new URL('../src/career-phone-ui.js',import.meta.url),'utf8');
 const start=game.indexOf('function executeCareerApplication('),end=game.indexOf('const careerPhone=createCareerPhoneUI',start);
 assert.ok(start>=0&&end>start);
 const bridge=game.slice(start,end);
 for(const s of ['expectedRoot!==game','canWriteGameSave()','activeHudResident()!==id','independentStorageSession.submitCareerApplication','writeGameCandidate(candidate,careerApplicationWriteToken)','plan.adopt()','fenceUncertainV1Write()','savedBiographyKeys=new Set(result.nextBiographyKeys)','toast(message,{record:false})'])assert.ok(bridge.includes(s),s);
 assert.ok(game.includes('onSubmitCareerApplication:executeCareerApplication'));
 const begin=phone.indexOf("const submit=action('Отправить отклик'"),finish=phone.indexOf('submit.dataset.careerSubmit',begin);
 assert.ok(begin>=0&&finish>begin);
 const offer=phone.slice(begin,finish);
 for(const s of ['consumed','submit.isConnected','activeRoot!==root','getSelectedResident(root)!==owner','onSubmitCareerApplication(root,owner,careerId)','notify(message,{record:false})'])assert.ok(offer.includes(s),s);
 assert.ok(!offer.includes('save(true)'));
 assert.ok(!phone.includes('submitCareerApplication(live'));
});

/** RC8-01: actual native denial reasons, persistence attempts, and eligible retry. */
for(const mode of ['v1','bound'])for(const kind of ['employed','dismissed','recruitment-cooldown'])test('RC01 '+mode+' native denial '+kind,()=>{
 const fixture=fresh();let reason;
 if(kind==='employed'||kind==='dismissed'){
  fixture.careerSystem=hireCareer(fixture.careerSystem,'alex','editorial',fixture.minutes);
  if(kind==='dismissed'){
   fixture.careerSystem=ok(separateCareer(fixture.careerSystem,'alex','dismissed',fixture.minutes)).careerSystem;
   reason='После увольнения повторный отклик через 4320 игровых мин.';
  }else reason='У персонажа уже есть работа';
 }else{
  fixture.recruitmentSystem.cooldowns.alex.editorial=fixture.minutes+1440;
  reason='Повторный отклик доступен через 1440 игровых мин.';
 }
 const canonical=loadHousehold(copy(fixture)),session=mode==='bound'?bound(2,canonical):null;
 const root=session?.s.root??canonical,st=session?.st??storage(JSON.stringify(canonical));
 const submit=(id,careerId)=>{
  if(session)return session.s.submitCareerApplication(root,id,careerId,biographyFactKeys(root));
  const candidate=ok(cloneCareerApplicationState(root)).candidate,plan=prepareCareerApplication(root,candidate,id,careerId,biographyFactKeys(root));
  if(!plan.ok)return plan;const saved=writeV1Save(st,'v1',candidate);if(saved.ok)plan.adopt();return saved;
 };
 const nativeOracle=()=>session?ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(root)).bytes)).root:copy(root);
 const before=JSON.stringify(root),disk=[...st.map];
 const native=nativeOracle();assert.notEqual(native,root);assert.ok(activeResidenceIds(native).includes('alex'));
 assert.deepEqual(submitCareerApplication(native,'alex','editorial'),{ok:false,reason});
 st.arm('none');assert.deepEqual(submit('alex','editorial'),{ok:false,reason});assert.equal(st.writes(),0);
 assert.equal(JSON.stringify(root),before);assert.deepEqual([...st.map],disk);
 if(session)assert.equal(session.s.locked,false);
 const owner=kind==='employed'?'mira':'alex',expected=nativeOracle();
 oracle(expected,owner,'city-services',biographyFactKeys(root));
 st.arm('none');ok(submit(owner,'city-services'));assert.equal(st.writes(),1);
 assert.deepEqual(root.recruitmentSystem,expected.recruitmentSystem);assert.deepEqual(root.notificationHistory,expected.notificationHistory);
});
test('RC01 bound kitchen skill is independently pinned at level 3',()=>{
 const fixture=fresh();fixture.skills.xpById.cooking=100;
 const {s,st,source}=bound(2,loadHousehold(copy(fixture))),root=s.root;
 const expected=ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(root)).bytes)).root;
 assert.notEqual(expected,root);assert.ok(activeResidenceIds(expected).includes('alex'));
 oracle(expected,'alex','kitchen-studio',biographyFactKeys(root));
 st.arm('none');ok(s.submitCareerApplication(root,'alex','kitchen-studio',biographyFactKeys(root)));
 assert.equal(st.writes(),1);assert.equal(root.recruitmentSystem.byResident.alex.kitchenSkill,3);
 assert.deepEqual(root.recruitmentSystem,expected.recruitmentSystem);assert.equal(st.map.get('v1'),source);
 assert.deepEqual(ok(restoreIndependentCheckpointBytes(JSON.parse(st.map.get('bound')).checkpoint)).root.recruitmentSystem,expected.recruitmentSystem);
});

/** GQ-STAGES prototype residual: production RC01 against actual concurrent
 * native sessions. Reuse F1-E admission geometry; no diagnostic writer. */
function startSocialPair(root,a,b,others){
 let spot;
 for(let x=14;x<=20&&!spot;x+=.5)for(let z=6;z<=11&&!spot;z+=.5){
  const p={x,z},q={x:x+1.05,z};
  if([p,q].every(v=>isWalkable(v.x,v.z,root.world)&&others.every(who=>{
   const w=savedResidentActor(root,who).position;return Math.hypot(w.x-v.x,w.z-v.z)>1.2;
  }))&&isClearLine(p,q,root.world)&&findPath(p,q,root.world))spot=[p,q];
 }
 assert.ok(spot,'reachable disjoint pair');
 savedResidentActor(root,a).position=spot[0];savedResidentActor(root,b).position=spot[1];
 assert.ok(queueAddressedSocial(root,a,b,'talk'));
 assert.equal(dispatchAddressedSocial(root),true);
 assert.equal(root.additionalSocial.initiator,a);assert.equal(root.additionalSocial.partner,b);
 return root.additionalSocial;
}
function finishSessions(root,receiptSeq,call){
 for(let i=0;i<60&&(root.additionalSocial||root.phoneCalls.active);i++)advanceHouseholdRuntime(root,1);
 assert.equal(root.additionalSocial,null);assert.equal(root.phoneCalls.active,null);
 assert.equal(root.socialGraph.nextSeq,receiptSeq+(call?2:1));
 if(call)assert.equal(root.phoneCalls.receipts.filter(row=>row.id===call.id).length,1);
}
for(const mode of ['v1','bound'])test('RC01 '+mode+' native social session survives submission and completion',()=>{
 const session=mode==='bound'?bound(4):null,root=session?.s.root??withPopulation();
 setHouseholdAutonomy(root,false);root.paused=false;
 const st=session?.st??storage(JSON.stringify(root)),[a,b,c,d]=activeResidenceIds(root);
 const social=startSocialPair(root,c,d,[a,b]),peer=savedResidentActor(root,c),other=savedResidentActor(root,d),seq=root.socialGraph.nextSeq;
 const before=JSON.stringify(root),known=biographyFactKeys(root);
 const expected=session?ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(root)).bytes)).root:copy(root);
 oracle(expected,a,'editorial',known);
 st.arm('none');
 if(session)ok(session.s.submitCareerApplication(root,a,'editorial',known));
 else{
  const candidate=ok(cloneCareerApplicationState(root)).candidate,plan=ok(prepareCareerApplication(root,candidate,a,'editorial',known));
  assert.equal(JSON.stringify(root),before);ok(writeV1Save(st,'v1',candidate));plan.adopt();
 }
 assert.equal(st.writes(),1);assert.equal(root.additionalSocial,social);
 assert.equal(savedResidentActor(root,c),peer);assert.equal(savedResidentActor(root,d),other);
 if(session){
  assert.deepEqual(snapshotIndependentHousehold(root),snapshotIndependentHousehold(expected));
  assert.equal(st.map.get('v1'),session.source);
 }else assert.deepEqual(root,expected);
 const restored=session?openIndependentStorageSession(st,'v1','bound').root:loadHousehold(JSON.parse(st.map.get('v1')));
 assert.ok(restored);assert.deepEqual(restored.additionalSocial,root.additionalSocial);
 assert.deepEqual(restored.recruitmentSystem,expected.recruitmentSystem);
 finishSessions(root,seq,null);finishSessions(restored,seq,null);
 assert.deepEqual(root.recruitmentSystem,restored.recruitmentSystem);
});
// WORLD #516 now supports disjoint native sessions in bound storage.
// Retain the old negative evidence in Git history; test the changed contract.
for(const order of ['social-first','phone-first'])test('RC01 bound WORLD68 disjoint sessions survive typed write '+order,()=>{
 const {s,st,source}=bound(4),root=s.root,[a,b,c,d]=activeResidenceIds(root);
 root.paused=false;
 if(order==='phone-first')ok(startPhoneCall(root,a,b));
 const social=startSocialPair(root,c,d,[a,b]);
 if(order==='social-first')ok(startPhoneCall(root,a,b));
 const call=root.phoneCalls.active,seq=root.socialGraph.nextSeq,known=biographyFactKeys(root);
 assert.equal(new Set([call.from,call.to,social.initiator,social.partner]).size,4);
 const actors=activeResidenceIds(root).map(id=>[id,savedResidentActor(root,id)]);
 const before=snapshotIndependentHousehold(root);
 const expected=ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(root)).bytes)).root;
 assert.deepEqual(snapshotIndependentHousehold(expected),before);
 oracle(expected,a,'editorial',known);
 st.arm('none');ok(s.submitCareerApplication(root,a,'editorial',known));assert.equal(st.writes(),1);
 assert.equal(root.additionalSocial,social);assert.equal(root.phoneCalls.active,call);
 for(const [id,actor] of actors)assert.equal(savedResidentActor(root,id),actor);
 assert.deepEqual(snapshotIndependentHousehold(root),snapshotIndependentHousehold(expected));
 assert.equal(st.map.get('v1'),source);assert.equal(s.locked,false);assert.equal(s.uncertain,false);
 const restored=openIndependentStorageSession(st,'v1','bound');assert.equal(restored.status,'ready',restored.reason);
 assert.deepEqual(snapshotIndependentHousehold(restored.root),snapshotIndependentHousehold(expected));
 finishSessions(root,seq,call);finishSessions(restored.root,seq,call);
 assert.deepEqual(snapshotIndependentHousehold(restored.root),snapshotIndependentHousehold(root));
 assert.equal(restored.root.recruitmentSystem.byResident[a].careerId,'editorial');
 st.arm('none');ok(restored.write());assert.equal(st.writes(),1);
 assert.equal(st.map.get('v1'),source);
 const again=openIndependentStorageSession(st,'v1','bound');assert.equal(again.status,'ready',again.reason);
 assert.deepEqual(snapshotIndependentHousehold(again.root),snapshotIndependentHousehold(restored.root));
});
test('RC01 V1 supports both disjoint sessions without partial adoption',()=>{
 const root=withPopulation();setHouseholdAutonomy(root,false);root.paused=false;
 const social=startSocialPair(root,'resident_3','resident_4',['alex','mira']);ok(startPhoneCall(root,'alex','mira'));
 const call=root.phoneCalls.active,seq=root.socialGraph.nextSeq,st=storage(JSON.stringify(root));
 const candidate=ok(cloneCareerApplicationState(root)).candidate,expected=copy(root),known=biographyFactKeys(root);
 oracle(expected,'alex','editorial',known);
 const plan=ok(prepareCareerApplication(root,candidate,'alex','editorial',known));
 st.arm('none');ok(writeV1Save(st,'v1',candidate));plan.adopt();
 assert.equal(st.writes(),1);assert.equal(root.additionalSocial,social);assert.equal(root.phoneCalls.active,call);assert.deepEqual(root,expected);
 const restored=loadHousehold(JSON.parse(st.map.get('v1')));
 assert.deepEqual(restored.additionalSocial,root.additionalSocial);assert.deepEqual(restored.phoneCalls,root.phoneCalls);
 finishSessions(restored,seq,call);assert.equal(restored.recruitmentSystem.byResident.alex.careerId,'editorial');
});
test('RC01 same resident ID after actual bound reset never revives old root',()=>{
 const {s,st}=bound(2),old=s.root;st.arm('none');ok(s.reset({confirmed:true}));
 assert.notEqual(s.root,old);assert.deepEqual(activeResidenceIds(s.root),activeResidenceIds(old));
 const root=s.root,before=JSON.stringify(root),disk=[...st.map],oldBytes=JSON.stringify(old);
 st.arm('none');assert.equal(s.submitCareerApplication(old,'alex','editorial',[]).reason,'stale-bound-save');
 assert.equal(st.writes(),0);assert.deepEqual([...st.map],disk);assert.equal(JSON.stringify(root),before);assert.equal(JSON.stringify(old),oldBytes);
 st.arm('none');ok(s.submitCareerApplication(root,'alex','editorial',biographyFactKeys(root)));assert.equal(st.writes(),1);
 assert.equal(root.recruitmentSystem.byResident.alex.careerId,'editorial');
});
test('RC01 rollover reuses numeric notice ID, not row identity; native journal checks both',()=>{
 const root=fresh();assert.ok(appendNotification(root,'Old row'));assert.ok(appendNotification(root,'Other row'));
 const h=root.notificationHistory,old=h.entries[0],other=h.entries[1];
 old.id=2;other.id=3;h.nextId=Number.MAX_SAFE_INTEGER-1;
 const capturedId=old.id,expected=copy(root),known=biographyFactKeys(root);oracle(expected,'alex','editorial',known);
 const candidate=ok(cloneCareerApplicationState(root)).candidate,plan=ok(prepareCareerApplication(root,candidate,'alex','editorial',known));
 plan.adopt();assert.equal(h.entries[0],old);assert.equal(old.id,1);assert.equal(h.entries[1],other);assert.equal(other.id,capturedId);
 assert.equal(old.read,false);assert.equal(other.read,false);assert.deepEqual(root,expected);
 const phone=readFileSync(new URL('../src/career-phone-ui.js',import.meta.url),'utf8');
 const code=phone.slice(phone.indexOf('function renderNotifications('),phone.indexOf('function renderNotifications(')+3500);
 for(const check of ['getRoot()===root','root.notificationHistory===history','entry.id===id','history.entries.includes(entry)','if(current(read,entry,entryId))mark(entryId)'])assert.ok(code.includes(check),check);
});

// Combined WORLD STOP / queue / career authority: no nested owner writer can
// change the confirmed candidate while another synchronous commit is pending.
import {dispatchAdditionalResidentQueues,setIndependentHouseholdControls} from '../src/resident-activity-runtime.js';
test('RC01 and WORLD ordinary stop/queue writers exclude nested owner commands',()=>{
 for(const [first,second] of [['career','stop'],['stop','career'],['queue','stop'],['stop','queue']]){
  const {s,st}=bound(2),r=s.root;
  assert.ok(setIndependentHouseholdControls(r,{paused:false,autonomy:false}));
  assert.ok(enqueueAction(r.actionQueues,'mira',{type:'object',actionId:'bed',targetInstanceId:'home-bed-1'}));
  dispatchAdditionalResidentQueues(r);
  const a=savedResidentActor(r,'mira').action;assert.equal(a?.id,'bed');
  const row=enqueueAction(r.actionQueues,'alex',{type:'object',actionId:'shower',targetInstanceId:'home-shower-1'});assert.ok(row);
  assert.ok(setIndependentHouseholdControls(r,{paused:true}));
  const commands={career:()=>s.submitCareerApplication(r,'alex','editorial',biographyFactKeys(r)),
   queue:()=>s.editQueue(r,{type:'remove-pending',residentId:'alex',seq:row.seq}),
   stop:()=>s.stopOrdinaryPersonalAction(r,'mira',a)};
  let nested;
  st.arm('none',()=>{nested=commands[second]();assert.equal(nested.ok,false);});
  ok(commands[first]());assert.equal(st.writes(),1);assert.equal(nested.ok,false);
  st.arm('none');ok(commands[second]());assert.equal(st.writes(),1);
  assert.equal(s.locked,false);assert.equal(s.uncertain,false);
 }
});

import {requestCareerDeparture} from '../src/career-work.js';
import {nextCareerShift} from '../src/career-scheduler.js';
function pendingWork(root,id){
 root.careerSystem=hireCareer(root.careerSystem,id,'editorial',root.minutes);
 const c=root.careerSystem.byResident[id],p=nextCareerShift(root.calendar,c,root.minutes);
 assert.ok(p&&root.minutes>=p.start-60&&root.minutes<p.start,'pending time window');
 c.currentShift={id:p.id,employmentId:p.employmentId,careerId:p.careerId,start:p.start,end:p.end,hourlyCredits:p.hourlyCredits,
  phase:'pending',warn60:false,warn15:false,departedAt:null,readiness:null,workMode:c.workMode,incident:null};
 return c;
}
function wkFixture(mode,count){
 const seed=fresh('2026-11-16'),f=mode==='bound'?bound(count,seed):null;
 const root=f?.s.root??(count===2?seed:loadHousehold({...seed,population:withPopulation().population}));
 setHouseholdAutonomy(root,false);
 const ids=activeResidenceIds(root);assert.equal(ids.length,count);
 const [owner,peer,other,extra]=ids,c=pendingWork(root,owner),q=root.actionQueues;
 const append=(who,command)=>{const row=enqueueAction(q,who,command);assert.ok(row);return row;};
 const blocked=append(peer,{type:'object',actionId:'shower',targetInstanceId:'home-shower-1'});
 assert.ok(parkQueuedHead(q,peer,blocked.seq,'resource-busy',root.minutes));
 append(peer,{type:'conversation',targetId:owner,topicId:'daily'});
 append(peer,{type:'social',targetId:owner,actionId:'talk'});
 const retained=append(peer,{type:'object',actionId:'fridge',targetInstanceId:'home-fridge-1'});
 append(owner,{type:'conversation',targetId:peer,topicId:'daily'});
 const personal=append(owner,{type:'object',actionId:'shower',targetInstanceId:'home-shower-1'});
 let unaffected=null;
 if(count===4){
  unaffected=append(other,{type:'move',x:savedResidentActor(root,other).position.x,z:savedResidentActor(root,other).position.z});
  append(extra,{type:'conversation',targetId:owner,topicId:'daily'});
 }
 assert.ok(appendNotification(root,'Dirty pre-departure notice'));
 return {root,ids,c,q,owner,peer,other,extra,retained,personal,unaffected,st:f?.st??storage(JSON.stringify(root)),s:f?.s,source:f?.source};
}
function wkOracle(root,id,known){
 const result=ok(requestCareerDeparture(root,id,root.minutes)),keys=biographyFactKeys(root),added=keys.filter(k=>!known.includes(k)),messages=[];
 if(added.length)messages.push('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)]+(added.length>1?' и ещё '+(added.length-1):''));
 messages.push(residentDisplayName(root,id)+' идёт к выходу'+(result.canceledSocial?' · общение отменено ('+result.canceledSocial+')':''));
 for(const m of messages)assert.ok(appendNotification(root,m));
 return {messages,keys,canceled:result.canceledSocial??0};
}
function wkDetach(f){return f.s?ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(f.root)).bytes)).root:copy(f.root);}
function wkCall(f,known,employment=f.c.employmentId,shift=f.c.currentShift.id){
 if(f.s)return f.s.requestCareerDeparture(f.root,f.owner,employment,shift,known);
 const candidate=ok(cloneCareerApplicationState(f.root)).candidate;
 const plan=prepareCareerDeparture(f.root,candidate,f.owner,employment,shift,known);
 if(!plan.ok)return plan;
 plan.validate();const saved=writeV1Save(f.st,'v1',candidate);if(!saved.ok)return saved;
 plan.adopt();return {ok:true,messages:plan.messages,nextBiographyKeys:plan.nextBiographyKeys,canceledSocial:plan.canceledSocial};
}
for(const mode of ['v1','bound'])for(const count of [2,4])test('WK01 native departure preserves exact owner queue and revision '+mode+' '+count,()=>{
 const f=wkFixture(mode,count),{root,st,q,ids,owner,peer,other,c}=f,known=[],expected=wkDetach(f),feedback=wkOracle(expected,owner,known);
 const refs=ids.map(id=>({id,actor:savedResidentActor(root,id),rows:q.byResident[id],rev:queueMutationRevision(q,id)}));
 const shift=c.currentShift,h=root.notificationHistory,oldRows=h.entries,notice=oldRows.at(-1),nextSeq=q.nextSeq;
 const gate=id=>createQueueEditGate(()=>({ready:true,root,residentId:id,actor:savedResidentActor(root,id)}),()=>0);
 const changedGate=gate(peer),oldToken=changedGate.issue('remove-pending',f.retained);assert.ok(oldToken);
 const freeGate=other?gate(other):null,freeToken=freeGate?.issue('remove-pending',f.unaffected);
 const before=JSON.stringify(root);st.arm('none');const result=ok(wkCall(f,known));
 assert.equal(st.writes(),1);assert.notEqual(JSON.stringify(root),before);assert.equal(q.nextSeq,nextSeq);
 assert.equal(root.careerSystem.byResident[owner],c);assert.equal(c.currentShift,shift);assert.equal(shift.phase,'departing');
 assert.equal(root.actionQueues,q);assert.equal(root.notificationHistory,h);assert.equal(h.entries,oldRows);assert.ok(oldRows.includes(notice));
 assert.equal(result.canceledSocial,count===4?4:3);assert.equal(result.canceledSocial,feedback.canceled);
 assert.deepEqual(result.messages,feedback.messages);assert.deepEqual(result.nextBiographyKeys,feedback.keys);
 for(const {id,actor,rows,rev} of refs){
  assert.equal(savedResidentActor(root,id),actor);assert.equal(q.byResident[id],rows);
  assert.equal(queueMutationRevision(q,id),rev+(id===owner?1:id===peer?2:id===f.extra?1:0));
 }
 assert.ok(q.byResident[peer].includes(f.retained));assert.ok(q.byResident[owner].includes(f.personal));
 assert.equal(changedGate.take(oldToken).ok,false);
 if(freeGate){assert.ok(freeToken);ok(freeGate.take(freeToken));}
 assert.deepEqual(root,expected);
 const restored=f.s?openIndependentStorageSession(st,'v1','bound').root:loadHousehold(JSON.parse(st.map.get('v1')));
 assert.ok(restored);
 // V1 fixture deliberately hires with the legacy catalog schedule. The native
 // loader adds the next-Monday epoch once, without changing the saved shift.
 // Keep the exact pre-load byte/state oracle as well as an explicit load oracle.
 const expectedCareer=copy(expected.careerSystem);
 if(!f.s){
  assert.deepEqual(JSON.parse(st.map.get('v1')),expected);
  assert.equal(expectedCareer.byResident[owner].shiftSchedule,undefined);
  expectedCareer.byResident[owner].shiftSchedule={schema:1,effectiveDayIndex:7,levels:[{dayIndex:7,rank:0}]};
 }
 assert.deepEqual(restored.careerSystem,expectedCareer);assert.deepEqual(restored.actionQueues,q);
 assert.deepEqual(restored.notificationHistory,h);
 st.arm('none');assert.equal(wkCall(f,feedback.keys).ok,false);assert.equal(st.writes(),0);
});
for(const fault of ['quota','noop','after-throw','denied'])test('WK01 bound write refusal/fence '+fault,()=>{
 const f=wkFixture('bound',2),{root,st,s,q,ids,owner}=f,known=biographyFactKeys(root);
 const expected=wkDetach(f);wkOracle(expected,owner,known);
 const before=JSON.stringify(root),old=st.map.get('bound'),revs=ids.map(id=>queueMutationRevision(q,id));
 st.arm(fault);const result=wkCall(f,known);assert.equal(st.writes(),1);
 assert.equal(result.reason,fault==='quota'?'quota':'uncertain-write');
 assert.equal(JSON.stringify(root),before);assert.deepEqual(ids.map(id=>queueMutationRevision(q,id)),revs);
 assert.equal(s.locked,fault!=='quota');assert.equal(s.uncertain,fault!=='quota');
 if(['quota','noop'].includes(fault))assert.equal(st.map.get('bound'),old);
 else assert.equal(JSON.parse(st.map.get('bound')).checkpoint,ok(prepareIndependentCheckpointWrite(expected)).bytes);
 st.arm('none');if(fault==='quota'){ok(wkCall(f,known));assert.equal(st.writes(),1);}
 else{assert.equal(wkCall(f,known).ok,false);assert.equal(st.writes(),0);}
});
test('WK01 stale shift, frozen queue and reentrant bound save reject without adoption',()=>{
 const f=wkFixture('bound',2),{s,st,root,q,peer,c}=f,known=biographyFactKeys(root);
 const before=JSON.stringify(root),disk=[...st.map];st.arm('none');
 assert.equal(wkCall(f,known,c.employmentId,'stale-shift').ok,false);
 assert.equal(st.writes(),0);assert.deepEqual([...st.map],disk);assert.equal(JSON.stringify(root),before);
 Object.freeze(q.byResident[peer]);assert.equal(wkCall(f,known).ok,false);assert.equal(st.writes(),0);
 const fresh=wkFixture('bound',2),keys=biographyFactKeys(fresh.root);
 fresh.st.arm('none',()=>{assert.equal(fresh.s.write().ok,false);assert.equal(fresh.s.submitCareerApplication(fresh.root,fresh.peer,'editorial',keys).ok,false);});
 ok(wkCall(fresh,keys));assert.equal(fresh.st.writes(),1);
});

test('WK01 native global sweep includes pre-existing unrelated work-invalid pending command',()=>{
 const f=wkFixture('v1',4),{root,owner,other,extra,q,st}=f;
 const away=pendingWork(root,other);ok(requestCareerDeparture(root,other,root.minutes));
 assert.equal(away.currentShift.phase,'departing');
 f.c=root.careerSystem.byResident[owner];
 const stale=enqueueAction(q,extra,{type:'social',targetId:other,actionId:'talk'});assert.ok(stale);
 const refs=q.byResident[extra],rev=queueMutationRevision(q,extra),before=JSON.stringify(root);
 const expected=copy(root),feedback=wkOracle(expected,owner,[]);assert.equal(feedback.canceled,5);
 st.arm('none');const result=ok(wkCall(f,[]));assert.equal(result.canceledSocial,5);
 assert.equal(st.writes(),1);assert.notEqual(JSON.stringify(root),before);assert.deepEqual(root,expected);
 assert.equal(q.byResident[extra],refs);assert.equal(queueMutationRevision(q,extra),rev+2);
 assert.ok(!refs.includes(stale));assert.equal(root.careerSystem.byResident[other].currentShift.phase,'departing');
});
test('WK01 aliased affected queue and non-writable shift are rejected before V1 write',()=>{
 for(const fault of ['alias','frozen-shift']){
  const f=wkFixture('v1',2),{root,q,peer,st,c}=f;
  if(fault==='alias')root.extraAlias=q.byResident[peer];
  else Object.freeze(c.currentShift);
  const old=JSON.stringify(root),disk=[...st.map],rev=queueMutationRevision(q,peer);
  st.arm('none');assert.equal(wkCall(f,[]).ok,false);assert.equal(st.writes(),0);
  assert.equal(JSON.stringify(root),old);assert.deepEqual([...st.map],disk);assert.equal(queueMutationRevision(q,peer),rev);
 }
});

test('WK01 both phone departure controls use the typed owner command and shared writer',()=>{
 const phone=readFileSync(new URL('../src/career-phone-ui.js',import.meta.url),'utf8'),game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.equal((phone.match(/departureButton\(root,current,active,/g)||[]).length,2);
 assert.ok(phone.includes('onRequestCareerDeparture(root,owner,employmentId,shiftId)'));
 assert.ok(!phone.includes('requestCareerDeparture(live,who'));
 assert.ok(phone.includes('current?.currentShift!==shift'));
 assert.ok(phone.includes('section!==renderedSection||view!==renderedView'));
 assert.ok(game.includes('onRequestCareerDeparture:executeCareerDeparture'));
 const bridge=game.slice(game.indexOf('function executeCareerDeparture('),game.indexOf('const careerPhone=createCareerPhoneUI'));
 assert.ok(bridge.includes('independentStorageSession.requestCareerDeparture(game,id,employmentId,shiftId,known)'));
 assert.ok(bridge.includes('plan.validate()'));
 assert.ok(bridge.includes('writeGameCandidate(candidate,careerApplicationWriteToken)'));
 assert.ok(bridge.includes('catch{fenceUncertainV1Write();return rejected(\'uncertain-write\');}'));
 assert.ok(bridge.includes('toast(message,{record:false})'));
});


// T1-B1 actual native invite, three questions and read in the existing writer.
function invited(root,id,session=null){
 if(session)assert.ok(setIndependentHouseholdControls(root,{paused:false,autonomy:false}));
 else{root.paused=false;root.otherSim.paused=false;}
 ok(submitCareerApplication(root,id,'editorial'));
 const app=root.recruitmentSystem.byResident[id],due=app.replyDueAt;
 // Advance the actual shared runtime so every actor and time-dependent
 // domain agrees with the clock. Never hand-edit the source checkpoint.
 while(root.minutes<due)advanceHouseholdRuntime(root,Math.min(15,due-root.minutes));
 assert.equal(app.phase,'interview_invited');assert.equal(app.unread,true);
 if(session)assert.ok(setIndependentHouseholdControls(root,{paused:true}));
 else{root.paused=true;root.otherSim.paused=true;}
 return app;
}
function stepOracle(root,id,cmd,known){
 const result=cmd.type==='start'?startCareerInterview(root,id):cmd.type==='answer'?answerCareerInterview(root,id,cmd.choiceId):{ok:markRecruitmentRead(root,id)};
 ok(result);
 const keys=biographyFactKeys(root),added=keys.filter(k=>!known.includes(k)),messages=[];
 if(added.length)messages.push('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)]+(added.length>1?' и ещё '+(added.length-1):''));
 for(const m of messages)assert.ok(appendNotification(root,m));
 return {feedback:result.feedback,messages,keys};
}
for(const mode of ['v1','bound'])for(const count of [2,4])test('T1-B1 native read/start/answers '+mode+' '+count,()=>{
 const initial=count===2?fresh():withPopulation();setHouseholdAutonomy(initial,false);
 const session=mode==='bound'?bound(count):null,root=session?.s.root??initial,st=session?.st??storage(JSON.stringify(initial));
 const owner=activeResidenceIds(root).at(-1);
 invited(root,owner,session);
 if(session)ok(session.s.write());else st.map.set('v1',JSON.stringify(root));
 const app=root.recruitmentSystem.byResident[owner],peer=activeResidenceIds(root)[0],peerActor=savedResidentActor(root,peer),q=root.actionQueues;
 assert.ok(app);let known=biographyFactKeys(root);
 dirty(root,peer);
 function step(type,index,choiceId){
  const cmd={type,appId:app.id,phase:app.phase,index,choiceId};
  const expected=session?ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(root)).bytes)).root:copy(root);
  const oracle=stepOracle(expected,owner,cmd,known);
  const before=JSON.stringify(root),priorInterview=app.interview,priorAnswers=priorInterview?.answers;
  st.arm('none');let result;
  if(session)result=ok(session.s.recruitmentStep(root,owner,app,cmd,known));
  else{
   const candidate=ok(cloneCareerApplicationState(root)).candidate,plan=ok(prepareRecruitmentStep(root,candidate,owner,app,cmd,known));
   assert.equal(JSON.stringify(root),before);plan.validate();ok(writeV1Save(st,'v1',candidate));plan.adopt();result=plan;
  }
  assert.equal(st.writes(),1);assert.equal(root.recruitmentSystem.byResident[owner],app);
  assert.equal(savedResidentActor(root,peer),peerActor);assert.equal(root.actionQueues,q);
  if(type==='answer'){assert.equal(app.interview,priorInterview);assert.equal(app.interview.answers,priorAnswers);}
  assert.deepEqual(result.messages,oracle.messages);assert.equal(result.feedback,oracle.feedback);
  known=result.nextBiographyKeys;
  if(session){assert.equal(st.map.get('v1'),session.source);assert.deepEqual(snapshotIndependentHousehold(root),snapshotIndependentHousehold(expected));}
  else assert.deepEqual(root,expected);
  const restored=session?openIndependentStorageSession(st,'v1','bound').root:loadHousehold(JSON.parse(st.map.get('v1')));
  assert.ok(restored);assert.deepEqual(restored.recruitmentSystem,expected.recruitmentSystem);
  assert.deepEqual(restored.notificationHistory,expected.notificationHistory);
 }
 step('read');assert.equal(app.unread,false);
 const rejectStep=cmd=>session?session.s.recruitmentStep(root,owner,app,cmd,known):prepareRecruitmentStep(root,ok(cloneCareerApplicationState(root)).candidate,owner,app,cmd,known);
 st.arm('none');const before=JSON.stringify(root);assert.equal(rejectStep({type:'read',appId:app.id,phase:app.phase}).ok,false);assert.equal(st.writes(),0);assert.equal(JSON.stringify(root),before);
 step('start');assert.equal(app.phase,'interview_active');
 step('answer',0,'verify');
 st.arm('none');const at=JSON.stringify(root);assert.equal(rejectStep({type:'answer',appId:app.id,phase:app.phase,index:0,choiceId:'research'}).ok,false);assert.equal(st.writes(),0);assert.equal(JSON.stringify(root),at);
 step('answer',1,'research');step('answer',2,'correct');
 assert.equal(app.phase,'waiting_decision');assert.equal(app.decisionDueAt,Math.ceil(root.minutes+120));
 const restored=session?openIndependentStorageSession(st,'v1','bound').root:loadHousehold(JSON.parse(st.map.get('v1')));
 const prior=restored.minutes;restored.paused=false;
 progressCareerRecruitment(restored,prior,app.decisionDueAt);
 assert.ok(['offer_ready','rejected'].includes(restored.recruitmentSystem.byResident[owner].phase));
});
for(const fault of ['quota','noop','after-throw','denied'])test('T1-B1 bound answer fault '+fault,()=>{
 const {s,st,source}=bound(2),root=s.root;
 const app=invited(root,'alex',s);ok(startCareerInterview(root,'alex'));ok(s.write());
 const cmd={type:'answer',appId:app.id,phase:app.phase,index:0,choiceId:'verify'},before=JSON.stringify(root),prior=st.map.get('bound');
 st.arm(fault);const result=s.recruitmentStep(root,'alex',app,cmd,biographyFactKeys(root));
 assert.equal(result.ok,false);assert.equal(st.writes(),1);assert.equal(JSON.stringify(root),before);assert.equal(st.map.get('v1'),source);
 assert.equal(s.locked,fault!=='quota');assert.equal(s.uncertain,fault!=='quota');
 if(['quota','noop'].includes(fault))assert.equal(st.map.get('bound'),prior);
 st.arm('none');const reopened=openIndependentStorageSession(st,'v1','bound');assert.equal(reopened.status,'ready',reopened.reason);
 assert.deepEqual(reopened.root.recruitmentSystem.byResident.alex.interview.answers,['after-throw','denied'].includes(fault)?['verify']:[]);
});
test('T1-B1 frozen answers and stale app refuse before write; reentry blocked',()=>{
 const {s,st}=bound(2),root=s.root;
 const app=invited(root,'alex',s);ok(startCareerInterview(root,'alex'));ok(s.write());
 const cmd={type:'answer',appId:app.id,phase:app.phase,index:0,choiceId:'verify'},known=biographyFactKeys(root);
 st.arm('none');assert.equal(s.recruitmentStep(root,'alex',copy(app),cmd,known).ok,false);assert.equal(st.writes(),0);
 st.arm('none',()=>{assert.equal(s.recruitmentStep(root,'alex',app,cmd,known).ok,false);assert.equal(s.write().ok,false);});
 ok(s.recruitmentStep(root,'alex',app,cmd,known));assert.equal(st.writes(),1);
 Object.freeze(app.interview.answers);st.arm('none');assert.equal(s.recruitmentStep(root,'alex',app,{...cmd,index:1,choiceId:'research'},known).ok,false);assert.equal(st.writes(),0);
});
