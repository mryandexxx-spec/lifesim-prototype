import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold} from '../src/household.js';
import {CONTEXT_DIALOGUE_ACTS,dialogueContextFacts} from '../src/dialogue-context.js';
import {CONVERSATION_TOPICS,conversationActor} from '../src/conversation-engine.js';
import {branchDialogueReply,sharedDialogueReply,newSocialGraph,applySocialEvent} from '../src/social-graph.js';
import {INTERVIEW_QUESTIONS_BY_CAREER,interviewDialogueQuestion} from '../src/career-recruitment.js';
import {hireCareer} from '../src/career-state.js';
import {recordBiographyCareer} from '../src/life-biography.js';
import {workIncidentDialogue,workScenario} from '../src/career-incidents.js';
test('LS06C3 more than one context for every theme, all stable semantic IDs',()=>{
 assert.equal(Object.keys(CONTEXT_DIALOGUE_ACTS).length,34);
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
 assert.match(picker,/queueAddressedConversation\(game,id,peer\.value,topic\.value\)/);
 assert.doesNotMatch(picker,/if\(key==='sports'\)continue/);
});
