import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {CONTEXT_DIALOGUE_ACTS,dialogueContextFacts} from '../src/dialogue-context.js';
import {CONVERSATION_TOPICS,conversationActor} from '../src/conversation-engine.js';
import {branchDialogueReply,sharedDialogueReply,briefDialogueReply,newSocialGraph,applySocialEvent,learnSocialPreference,getPair,observePairViews} from '../src/social-graph.js';
import {INTERVIEW_QUESTIONS_BY_CAREER,interviewDialogueQuestion} from '../src/career-recruitment.js';
import {hireCareer} from '../src/career-state.js';
import {recordBiographyCareer} from '../src/life-biography.js';
import {workIncidentDialogue,workScenario} from '../src/career-incidents.js';
test('LS06C3 more than one context for every theme, all stable semantic IDs',()=>{
 assert.equal(Object.keys(CONTEXT_DIALOGUE_ACTS).length,52);
 for(const topic of Object.keys(CONVERSATION_TOPICS))assert.ok(Object.values(CONTEXT_DIALOGUE_ACTS).filter(x=>x.topic===topic).length>=2,topic);
});
test('LS06C3 factual conditions are owner scoped and read-only; absent proof not invented',()=>{
 const r=newHousehold();r.needs.hunger=10;r.needs.social=15;r.personality.traitIds=['novelty.curious'];r.personality.preferences.likes=['cooking'];
 r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);assert.ok(recordBiographyCareer(r,'alex','hire'));
 const before=JSON.stringify(r),f=dialogueContextFacts(r,'alex','mira',null,conversationActor),peer=dialogueContextFacts(r,'mira','alex',null,conversationActor);
 for(const key of ['own-hungry','own-lonely','own-curious','own-cooking','own-hire'])assert.equal(f[key],true,key);
 for(const key of ['own-sale','shared-bond','known-books','shared-improvement'])assert.equal(f[key],false,key);
 assert.equal(peer['own-hire'],false);assert.equal(peer['own-hungry'],false);assert.equal(dialogueContextFacts(r,'alex','resident_99',null,conversationActor),null);
 assert.equal(JSON.stringify(r),before);
});
test('LS06C3 interview question preserves native question and refers only to actual preceding saved answer',()=>{
 for(const [careerId,bank] of Object.entries(INTERVIEW_QUESTIONS_BY_CAREER)){
   const app={careerId,phase:'interview_active',interview:{mood:30,answers:[]}};
   assert.ok(interviewDialogueQuestion(app).endsWith(bank[0].text));
   const high=bank[0].answers.reduce((a,b)=>a.score>b.score?a:b),low=bank[0].answers.reduce((a,b)=>a.score<b.score?a:b);
   app.interview.answers=[high.id];const before=JSON.stringify(app),good=interviewDialogueQuestion(app);assert.ok(good.endsWith(bank[1].text));assert.equal(JSON.stringify(app),before);
   app.interview.answers=[low.id];assert.notEqual(interviewDialogueQuestion(app),good);
   app.interview.answers=['invalid'];assert.equal(interviewDialogueQuestion(app),bank[1].text);
   app.phase='waiting_decision';assert.equal(interviewDialogueQuestion(app),null);
 }
});
test('LS06C3 branch reply never changes consent or graph, negative history is pair-scoped',()=>{
 const graph=newSocialGraph(['alex','mira','resident_3']),recipient={needs:{energy:12,hunger:80}};
 const r={accepted:false};const before=JSON.stringify(graph);
 assert.match(branchDialogueReply(graph,'alex','mira','romance.date',r,{recipient}),/отдохнуть/);
 assert.match(branchDialogueReply(graph,'alex','mira','romance.propose',r),/не хочу/);
 assert.equal(branchDialogueReply(graph,'alex','mira','romance.kiss',{accepted:true}),null);
 assert.match(branchDialogueReply(graph,'alex','mira','romance.breakup',{accepted:true}),/решение/);
 assert.equal(JSON.stringify(graph),before);assert.equal(branchDialogueReply(graph,'alex','alex','romance.date',r),null);
 assert.ok(applySocialEvent(graph,{actorId:'alex',targetId:'mira',type:'argue',at:10}));
 const shared=branchDialogueReply(graph,'alex','mira','romance.repair',{accepted:true},{minutes:10});
 const other=branchDialogueReply(graph,'alex','resident_3','romance.repair',{accepted:true},{minutes:10});assert.notEqual(shared,other);
});
test('LS06C3 work dialogue only describes actual current incident, no fabricated work history',()=>{
 const r=newHousehold();r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);
 const scene=workScenario('city-services','legacy');assert.ok(scene);assert.equal(workIncidentDialogue(r,'alex',scene),null);
 const c=r.careerSystem.byResident.alex;c.currentShift={phase:'working',readiness:20,incident:{scenarioId:'legacy'}};
 const before=JSON.stringify(r);assert.ok(workIncidentDialogue(r,'alex',scene).endsWith(scene.text));assert.equal(workIncidentDialogue(r,'mira',scene),null);assert.equal(JSON.stringify(r),before);
});

test('LS06C3 shared reply follows actual outcome, not assumed liking or successful transfer',()=>{
 assert.match(sharedDialogueReply('gift.accepted',null,{liked:true}),/нравится/);
 assert.doesNotMatch(sharedDialogueReply('gift.accepted',null),/нравится/);
 assert.match(sharedDialogueReply('gift.refused',null),/не хочу/);
 assert.match(sharedDialogueReply('leisure.refused',{needs:{energy:10}}),/отдохнуть/);
 assert.equal(sharedDialogueReply('introduced',null),null);
});

test('LS06C3 CAS picker uses the complete topic catalogue and native queue admission',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const picker=source.slice(source.indexOf('function appendAddressedTopicPicker('),source.indexOf('function renderCasDetails('));
 assert.match(picker,/Object\.entries\(CONVERSATION_TOPICS\)/);
 assert.match(picker,/queueLocalConversation\(id,peer\.value,topic\.value\)/);
 const admission=source.slice(source.indexOf('function queueLocalConversation('),source.indexOf('function queueLocalShared('));
 assert.match(admission,/qualifiedLocalCommand\(id,\{type:'conversation',targetId:target,topicId\}\)\.ok\?\s*queueAddressedConversation\(game,id,target,topicId\):null/);
 assert.doesNotMatch(picker,/if\(key==='sports'\)continue/);
});

import {restoreLifeBiography} from '../src/life-biography.js';
import {chooseAspiration} from '../src/life-aspirations.js';
import {newSportsFan,hasCompletedSportsResult} from '../src/sports-fandom.js';
import {sportsFixtures,advanceSportsWorld} from '../src/sports-league.js';
import {progressPhoneCalls,startPhoneCall} from '../src/phone-calls.js';
import {contextDialogueOptions} from '../src/dialogue-context.js';
import {proposeFamilyPlan,respondFamilyPlan,observeFamilySocialReceipt} from '../src/family-plans.js';
const fresh=()=>{const r=newHousehold('2026-11-30');r.minutes=8*1440+480;r.otherSim.minutes=r.minutes;return r;};
const facts=(r,prev=null)=>dialogueContextFacts(r,'alex','mira',prev,conversationActor);
test('LS06C3 every declared predicate has positive and negative fixture coverage without selector writes',()=>{
 const cases={
 'worked-shift':r=>{r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes-1000);r.careerSystem.byResident.alex.lastShift={outcome:'worked',finishedAt:r.minutes-10};},
 'own-tired':r=>{r.needs.energy=15;},
 'own-art':r=>bio(r,'artwork'),'own-sale':r=>bio(r,'sale'),'own-hire':r=>bio(r,'hire'),'own-promotion':r=>bio(r,'promotion'),
 'own-hungry':r=>{r.needs.hunger=10;},'own-lonely':r=>{r.needs.social=10;},
 'own-cooking':r=>{r.personality.preferences={likes:['cooking'],dislikes:[]};},
 'own-curious':r=>{r.personality.traitIds=['novelty.curious'];},
 'own-creative-goal':r=>{assert.ok(chooseAspiration(r,'alex','creative'));},
 'own-company-goal':r=>{assert.ok(chooseAspiration(r,'alex','relationships'));},
 'shared-improvement':r=>bio(r,'home'),
 'shared-bond':r=>{const p=getPair(r.socialGraph,'alex','mira');p.romance.bond={status:'dating',since:r.minutes,ex:false,lastEndedAt:null};},
 'known-books':r=>learn(r,'books'),
 'own-learned':r=>{r.personality.preferences={likes:[],dislikes:[]};const d=Math.floor(r.minutes/1440),days=[d-4,d-3,d-2,d-1,d];r.hobbyHabits={schema:1,residentId:'alex',evidence:{books:days},lastStartByTag:{books:r.minutes*1000},experience:{books:{days,earnedDays:days,acquiredAt:r.minutes*1000}}};},
 'own-playful':r=>{r.personality.traitIds=['tone.playful'];},
 'previous-refused':()=>({accepted:false}),
 'own-home-goal':r=>{assert.ok(chooseAspiration(r,'alex','home'));},
 'shared-conflict':r=>{assert.ok(applySocialEvent(r.socialGraph,{actorId:'alex',targetId:'mira',type:'argue',at:r.minutes}));},
 'own-club':r=>{r.sportsFan={...newSportsFan(),favoriteTeamId:'moon-foxes',followSince:0};advanceSportsWorld(r);assert.ok(hasCompletedSportsResult(r));},
 'own-swim':r=>{r.poolFirstSwimAt=r.minutes-100;},
 'own-goal':r=>{assert.ok(chooseAspiration(r,'alex','career'));},
 'household-bill':r=>{r.householdBills.activatedDayIndex=0;},
 'shared-home':()=>null,
 'shared-close':r=>{const p=getPair(r.socialGraph,'alex','mira');p.friendship='close';p.metAt=r.minutes-1;},
 'own-practical':r=>{r.personality.traitIds=['approach.pragmatic'];},
 'known-music':r=>learn(r,'music'),
 'ls07-friend':r=>friends(r),
 'ls07-reconnect':r=>friends(r,{old:true}),
 'ls07-supportive':r=>friends(r),
 'ls07-playful':r=>friends(r,{playful:true}),
 'ls07-leisure':r=>friends(r),
 'ls07-disagreement':r=>{friends(r);write(r,'argue',r.minutes);},
 'ls07-own-achievement':r=>{friends(r);bio(r,'promotion');},
 'ls07-steady':r=>couple(r,r.minutes-100),
 'ls07-romance-distant':r=>{r.minutes+=4*1440;r.otherSim.minutes=r.minutes;couple(r,r.minutes-6*1440);},
 'ls07-romance-strained':r=>{couple(r,r.minutes-500);write(r,'argue',r.minutes-100);},
 'ls07-romance-recovering':r=>{couple(r,r.minutes-500);write(r,'argue',r.minutes-100);write(r,'romance.repair',r.minutes-50);},
 'ls07-former':r=>{couple(r,r.minutes-500);write(r,'romance.breakup',r.minutes-100);},
 'ls08-peer-space':r=>{write(r,'boundary.space',r.minutes,'mira','alex');},
 'ls08-own-space':r=>{write(r,'boundary.space',r.minutes,'alex','mira');},
 'ls08-agreement':r=>{write(r,'expectation.space',r.minutes,'alex','mira');},
 'ls09-proposal':r=>{assert.ok(familyProposal(r));},
 'ls09-agreed':r=>{const p=familyProposal(r);assert.ok(p);assert.ok(respondFamilyPlan(r,p.id,1,'mira','accept'));},
 'ls09-tradition':r=>{for(let i=0;i<3;i++){r.minutes+=1440;r.otherSim.minutes=r.minutes;const e=applySocialEvent(r.socialGraph,{actorId:'alex',targetId:'mira',type:'leisure.accepted',at:r.minutes});assert.ok(e);assert.ok(observeFamilySocialReceipt(r,e));}}
 };
 function familyProposal(r){return proposeFamilyPlan(r,{initiator:'alex',participants:['alex','mira'],activity:'meal',start:Math.ceil(r.minutes)+30,end:Math.ceil(r.minutes)+120});}
 function write(r,type,at,actorId='alex',targetId='mira',observedViews=null){
  const receipt=applySocialEvent(r.socialGraph,{actorId,targetId,type,at},{observedViews});
  assert.ok(receipt,type);
 }
 const friendlyViews=()=>Object.fromEntries(['alex','mira'].map(id=>[id,{friendship:88,trust:90,tension:0}]));
 function friends(r,{old=false,playful=false}={}){
  const end=r.minutes-(old?6*1440:100),views=friendlyViews();
  for(const [type,at] of [['talk',end-2*1440],[playful?'friend.tease':'gift.accepted',end-1440],['leisure.accepted',end]])
   write(r,type,at,'alex','mira',views);
  assert.notEqual(getPair(r.socialGraph,'alex','mira').friendship,'none');
 }
 function couple(r,end){
  const views=friendlyViews();
  observePairViews(r.socialGraph,'alex','mira',views);
  // Courtship is completed through canonical receipts. For an older bond,
  // use the same known-valid spacing within the available simulation time.
  const start=Math.max(0,end-3600);
  for(const [a,b,type,at] of [['alex','mira','romance.flirt',start],['mira','alex','romance.flirt',start+1440],['alex','mira','romance.flirt',start+2880],['alex','mira','romance.confess',start+3180],['alex','mira','romance.date',end]])
   write(r,type,at,a,b);
  assert.equal(getPair(r.socialGraph,'alex','mira').romance.bond.status,'dating');
 }
 function bio(r,key){const fact={at:r.minutes,date:'2026-11-30',proof:'fixture-'+key,context:'fixture',detail:null};restoreLifeBiography(r,{schema:1,byResident:key==='home'?{}:{alex:{[key]:fact}},household:key==='home'?{home:fact}:{}});}
 function learn(r,tag){r.otherSim.personality.preferences={likes:[tag],dislikes:[]};const receipt=applySocialEvent(r.socialGraph,{actorId:'alex',targetId:'mira',type:'conversation.talk',at:r.minutes});assert.ok(learnSocialPreference(r.socialGraph,receipt,'alex','mira',r.otherSim.personality,tag));}
 const declared=[...new Set(Object.values(CONTEXT_DIALOGUE_ACTS).map(r=>r.when))].sort();
 assert.deepEqual(Object.keys(cases).sort(),declared);
 for(const key of declared){
  const r=fresh();r.personality.traitIds=['pace.patient','habits.neat'];r.personality.preferences={likes:[],dislikes:[]};r.needs.energy=r.needs.hunger=r.needs.social=80;r.householdBills.activatedDayIndex=8;
  const negative=facts(r)[key];if(key!=='shared-home')assert.equal(Boolean(negative),false,key+' negative');
  const prev=cases[key](r)||null,before=JSON.stringify(r);
  assert.equal(Boolean(facts(r,prev)[key]),true,key+' positive');
  for(const rule of Object.values(CONTEXT_DIALOGUE_ACTS).filter(x=>x.when===key)){
   const previous=prev??(rule.branch==='accepted'?{accepted:true}:rule.branch==='refused'?{accepted:false}:null);
   assert.ok(contextDialogueOptions(r,'alex','mira',rule.topic,previous,new Set(),conversationActor).includes(rule.id),rule.id);
  }
  assert.equal(JSON.stringify(r),before,key+' read only');
 }
});
test('LS06C3 direct and remote replies retain actual event and no extra reward',()=>{
 assert.match(briefDialogueReply('argue',null),/неприятен/);
 assert.match(briefDialogueReply('talk',{needs:{energy:90}},{outcome:'awkward'}),/удобнее/);
 assert.match(briefDialogueReply('phone.call',{needs:{energy:10}}),/отдохнуть/);
 const r=newHousehold();setHouseholdAutonomy(r,false);r.otherSim.needs.energy=20;
 const before=r.socialGraph.nextSeq,started=startPhoneCall(r,'alex','mira');assert.ok(started.ok);
 r.minutes=started.endAt;r.otherSim.minutes=r.minutes;assert.equal(progressPhoneCalls(r).length,1);
 assert.equal(r.socialGraph.nextSeq,before+1);assert.match(r.otherSim.event,/отдохнуть/);
 assert.equal(progressPhoneCalls(r).length,0);assert.equal(r.socialGraph.nextSeq,before+1);
});
