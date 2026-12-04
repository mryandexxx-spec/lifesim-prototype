import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {cloneCareerApplicationState,prepareCareerApplication} from '../src/career-application-command.js';
import {submitCareerApplication,RECRUITMENT_CAREERS,FAST_OFFER_CAREERS} from '../src/career-recruitment.js';
import {careerDefinition} from '../src/career-catalog.js';
import {residentDisplayName} from '../src/resident-hud.js';
import {activeResidenceIds,savedResidentActor,snapshotIndependentHousehold} from '../src/resident-registry.js';
import {appendNotification} from '../src/notification-history.js';
import {biographyFactKeys,BIOGRAPHY_DEFINITIONS} from '../src/life-biography.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {writeV1Save} from '../src/qsk-09-save-safety.js';
import {createProfile} from '../src/trait-catalog.js';
import {enqueueAction} from '../src/action-queue.js';
import {hireCareer,separateCareer} from '../src/career-state.js';
import {startPhoneCall} from '../src/phone-calls.js';
import {queueAddressedSocial,dispatchAddressedSocial} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {withPopulation} from './lp-03-d2-fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=r=>{assert.equal(r?.ok,true,r?.reason);return r;};
const sha=x=>createHash('sha256').update(x).digest('hex');
function fresh(){const root=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(root,false);return root;}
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
for(const order of ['social-first','phone-first'])test('RC01 bound WORLD68 negative baseline '+order,()=>{
 const {s,st,source}=bound(4),root=s.root,[a,b,c,d]=activeResidenceIds(root);
 root.paused=false;
 if(order==='phone-first')ok(startPhoneCall(root,a,b));
 const social=startSocialPair(root,c,d,[a,b]);
 if(order==='social-first')ok(startPhoneCall(root,a,b));
 const call=root.phoneCalls.active,seq=root.socialGraph.nextSeq;
 assert.equal(new Set([call.from,call.to,social.initiator,social.partner]).size,4);
 const before=JSON.stringify(root),disk=[...st.map];
 const prepared=prepareIndependentCheckpointWrite(root);
 assert.deepEqual({ok:prepared.ok,reason:prepared.reason},{ok:false,reason:'checkpoint-unsupported-session'});
 st.arm('none');const ordinary=s.write();assert.equal(ordinary.ok,false);assert.equal(ordinary.reason,prepared.reason);assert.equal(st.writes(),0);
 st.arm('none');const typed=s.submitCareerApplication(root,a,'editorial',biographyFactKeys(root));
 assert.equal(typed.ok,false);assert.equal(typed.reason,ordinary.reason);assert.equal(st.writes(),0);
 assert.equal(root.additionalSocial,social);assert.equal(root.phoneCalls.active,call);
 assert.equal(JSON.stringify(root),before);assert.deepEqual([...st.map],disk);
 assert.equal(s.locked,false);assert.equal(s.uncertain,false);
 finishSessions(root,seq,call);
 st.arm('none');ok(s.submitCareerApplication(root,a,'editorial',biographyFactKeys(root)));assert.equal(st.writes(),1);
 assert.equal(st.map.get('v1'),source);
 const restored=openIndependentStorageSession(st,'v1','bound');assert.equal(restored.status,'ready',restored.reason);
 assert.equal(restored.root.socialGraph.nextSeq,seq+2);assert.equal(restored.root.phoneCalls.receipts.filter(row=>row.id===call.id).length,1);
 assert.equal(restored.root.recruitmentSystem.byResident[a].careerId,'editorial');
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
