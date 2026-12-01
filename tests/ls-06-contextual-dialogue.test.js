import {reputationContext} from '../src/reputation.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy,getActor} from '../src/household.js';
import {newGame} from '../src/simulation.js';
import {CONVERSATION_ACTS,CONVERSATION_TOPICS,CONTEXT_DIALOGUE_ACTS,conversationOptions,conversationTranscript,restoreConversation,evaluateResponse,conversationActor,dialogueSemanticId} from '../src/conversation-engine.js';
import {contextDialogueOptions} from '../src/dialogue-context.js';
import {startConversation,arriveSocial,chooseSocialLine,nextSocialLine,finishSocialConversation,cancelSocial} from '../src/relationships.js';
import {hireCareer} from '../src/career-state.js';
import {promoteCareer,careerPromotionRule} from '../src/career-progression.js';
import {recordBiographyCareer,biographyPairBefore,recordBiographySocial} from '../src/life-biography.js';
import {newSocialGraph,applySocialEvent} from '../src/social-graph.js';
import {chooseAspiration} from '../src/life-aspirations.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const begin=(r,topic,id='alex')=>{assert.ok(startConversation(r,id,{x:-.2,z:1.85},topic));assert.ok(arriveSocial(r));};
const four=()=>{let r=newHousehold();const extra=(id)=>({id,identity:{firstName:id,lastName:'Тест',lifeStage:'adult'},actor:newGame()});
const ids=['alex','mira','resident_3','resident_4'];r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3'),resident_4:extra('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};r=loadHousehold(clone(r));r.socialGraph=newSocialGraph(ids);return r;};
const promotion=(r,id)=>{r.careerSystem=hireCareer(r.careerSystem,id,'city-services',r.minutes);assert.ok(recordBiographyCareer(r,id,'hire'));const c=r.careerSystem.byResident[id],rule=careerPromotionRule(c.careerId,c.level);c.rankShifts=rule.shifts;c.workedShifts+=rule.shifts;c.performance=100;r.minutes+=1440;r.otherSim.minutes=r.minutes;assert.ok(promoteCareer(r,id).ok);return r;};
const select=(r,a,b,t,p=null)=>contextDialogueOptions(r,a,b,t,p,new Set(),conversationActor);
test('LS06C1 preserves every old ID, declarative rules cover all topics and reuse same semantic properties',()=>{
 assert.equal(Object.keys(CONVERSATION_ACTS).length,105);assert.equal(Object.keys(CONVERSATION_TOPICS).length,15);
 assert.deepEqual([...new Set(Object.values(CONTEXT_DIALOGUE_ACTS).map(r=>r.topic))].sort(),Object.keys(CONVERSATION_TOPICS).sort());
 for(const [id,r] of Object.entries(CONTEXT_DIALOGUE_ACTS)){assert.ok(!Object.hasOwn(CONVERSATION_ACTS,id));const base=CONVERSATION_ACTS[dialogueSemanticId(id)];assert.equal(r.weight,base.weight);assert.equal(r.tone,base.tone);assert.equal(r.minLevel,base.minLevel);assert.equal(r.branch,base.branch);assert.ok(r.line.length>15&&r.yes.length>5&&r.no.length>5);}
});
test('LS06C1 actual promotion owned by correct resident, stale/future/old/other peer false; pure selectors',()=>{
 let r=promotion(four(),'resident_3'),before=JSON.stringify(r);
 assert.ok(select(r,'resident_3','resident_4','career').includes('career.context.promotion'));
 assert.ok(!select(r,'resident_4','resident_3','career').includes('career.context.promotion'));
 assert.ok(!select(r,'resident_3','resident_3','career').length);
 assert.ok(!select(r,'resident_3','resident_99','career').length);
 assert.ok(!select(r,'resident_3','resident_4','career',{accepted:false}).length);
 assert.equal(JSON.stringify(r),before);
 assert.ok(select(loadHousehold(clone(r)),'resident_3','resident_4','career').includes('career.context.promotion'));
 let aged=clone(r);aged.minutes+=8*1440;assert.ok(!select(aged,'resident_3','resident_4','career').includes('career.context.promotion'));
 let future=clone(r);future.minutes-=2*1440;assert.ok(!select(future,'resident_3','resident_4','career').includes('career.context.promotion'));
 let old=clone(r);delete old.lifeBiography;assert.ok(!select(old,'resident_3','resident_4','career').includes('career.context.promotion'));
});
test('LS06C1 live context prioritizes truthful line and preserves old choices, native reaction and saved transcript',()=>{
 let r=promotion(newHousehold(),'alex');setHouseholdAutonomy(r,false);begin(r,'career');
 const c=r.socialAction.conversation,opts=conversationOptions(c,r);assert.equal(opts[0].id,'career.context.promotion');assert.ok(opts.some(x=>x.id==='career.ask'));
 assert.deepEqual(evaluateResponse(r,'alex','career','career.context.promotion'),evaluateResponse(r,'alex','career','career.share'));
 assert.equal(evaluateResponse(r,'mira','career','career.context.promotion'),null);
 const seq=r.socialGraph.nextSeq;assert.ok(chooseSocialLine(r,'career.context.promotion'));assert.equal(r.socialGraph.nextSeq,seq);
 const transcript=conversationTranscript(c);assert.match(transcript[1].line,/повысили/);assert.deepEqual(restoreConversation(clone(c)),c);
 r=loadHousehold(clone(r));assert.deepEqual(conversationTranscript(r.socialAction.conversation),transcript);
 assert.ok(nextSocialLine(r));assert.ok(!conversationOptions(r.socialAction.conversation,r).some(x=>x.id==='career.context.promotion'));
 assert.ok(finishSocialConversation(r));assert.equal(r.socialGraph.nextSeq,seq+1);
});
test('LS06C1 actual shared disagreement never leaks to third resident; cancel creates no receipt',()=>{
 const r=four(),before=biographyPairBefore(r,'alex','mira'),e=applySocialEvent(r.socialGraph,{actorId:'alex',targetId:'mira',type:'argue',at:r.minutes});
 assert.ok(e);recordBiographySocial(r,e,before);
 assert.ok(select(r,'alex','mira','conflict').includes('conflict.context.shared'));
 assert.ok(select(r,'mira','alex','conflict').includes('conflict.context.shared'));
 assert.ok(!select(r,'alex','resident_3','conflict').length);
 assert.ok(!select(r,'resident_3','mira','conflict').length);
 begin(r,'conflict');assert.ok(chooseSocialLine(r,'conflict.context.shared'));const seq=r.socialGraph.nextSeq;assert.ok(cancelSocial(r));assert.equal(r.socialGraph.nextSeq,seq);
});
test('LS06C1 current own conditions and explicit goal; no partner profile knowledge leak',()=>{
 let r=newHousehold();assert.ok(!select(r,'alex','mira','support').includes('support.context.tired'));r.needs.energy=15;
 assert.ok(select(r,'alex','mira','support').includes('support.context.tired'));assert.ok(!select(r,'mira','alex','support').includes('support.context.tired'));
 assert.ok(select(r,'alex','mira','support',{accepted:false}).includes('support.context.refusal'));
 assert.ok(chooseAspiration(r,'alex','home'));assert.ok(select(r,'alex','mira','plans').includes('plans.context.home'));assert.ok(select(r,'alex','mira','dreams').includes('dreams.context.goal'));assert.ok(!select(r,'mira','alex','dreams').length);
 assert.ok(!select(r,'alex','mira','gossip').length);
 assert.ok(select(r,'alex','mira','family').includes('family.context.home'));
 assert.equal(evaluateResponse(r,'alex','career','daily.context.tired'),null);
});

import {proposeFamilyPlan,respondFamilyPlan} from '../src/family-plans.js';
test('LS09 dialogue references only current actual shared proposal and does not consent or enqueue',()=>{
 const r=four(),a='resident_3',b='resident_4';const p=proposeFamilyPlan(r,{initiator:a,participants:[a,b],activity:'meal',start:Math.ceil(r.minutes)+30,end:Math.ceil(r.minutes)+120});assert.ok(p);
 const snapshot=clone(r);assert.ok(select(r,a,b,'plans').includes('plans.context.ls09proposal'));assert.ok(!select(r,a,'alex','plans').includes('plans.context.ls09proposal'));assert.ok(!select(r,a,b,'plans',{accepted:false}).includes('plans.context.ls09proposal'));assert.deepEqual(clone(r),snapshot);
 assert.ok(respondFamilyPlan(r,p.id,1,b,'accept'));assert.ok(select(r,a,b,'plans').includes('plans.context.ls09agreed'));assert.ok(!select(r,a,b,'plans').includes('plans.context.ls09proposal'));
 assert.ok(respondFamilyPlan(r,p.id,1,b,'withdraw'));assert.ok(!select(r,a,b,'plans').includes('plans.context.ls09agreed'));
});

test('LS14C3b actual promotion disclosure is voluntary, private, accepted and reload-safe',()=>{
 for(const cancel of [true,false]){
 let r=promotion(newHousehold(),'alex');setHouseholdAutonomy(r,false);r.paused=false;
 r.relationship.views.mira.trust=90;r.relationship.views.mira.tension=0;r.otherSim.mind.mood.value=90;
 assert.equal(reputationContext(r.socialGraph,'mira','alex',r.minutes).known,false);
 begin(r,'career');
 assert.ok(conversationOptions(r.socialAction.conversation,r).some(o=>o.id==='career.context.promotion'&&!o.locked));
 assert.ok(chooseSocialLine(r,'career.context.promotion')?.accepted);
 assert.equal(reputationContext(r.socialGraph,'mira','alex',r.minutes).known,false);
 if(cancel){assert.ok(cancelSocial(r));assert.equal(reputationContext(r.socialGraph,'mira','alex',r.minutes).known,false);continue;}
 assert.ok(finishSocialConversation(r));
 let context=reputationContext(r.socialGraph,'mira','alex',r.minutes);
 assert.equal(context.evidence.length,1);assert.equal(context.evidence[0].kind,'achievement.promotion');assert.equal(context.evidence[0].selfDisclosed,true);assert.equal(context.dimensions.competence.directCount,0);
 r=loadHousehold(clone(r));assert.deepEqual(reputationContext(r.socialGraph,'mira','alex',r.minutes),context);
 }
});
