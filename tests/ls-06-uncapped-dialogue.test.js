import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,setHouseholdAutonomy,tickHousehold} from '../src/household.js';
import {newGame,SAVE_KEY} from '../src/simulation.js';
import {startConversation,arriveSocial,chooseSocialLine,nextSocialLine,finishSocialConversation,cancelSocial} from '../src/relationships.js';
import {conversationOptions,conversationTranscript,restoreConversation,conversationSemanticTurns,conversationTopicChoices,switchConversationTopic,conversationClosureReason,conversationOutcome} from '../src/conversation-engine.js';
import {queueAddressedConversation,finishAddressedConversation,cancelAddressedSocial} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {getPair,applySocialEvent,SOCIAL_DIALOGUE_REPEAT_MINUTES} from '../src/social-graph.js';
import {sportsFixtures,advanceSportsWorld} from '../src/sports-league.js';
import {sportsConversationReady} from '../src/sports-fandom.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const begin=(r,t='daily')=>{setHouseholdAutonomy(r,false);assert.ok(startConversation(r,'alex',{x:-.2,z:1.85},t));assert.ok(arriveSocial(r));};
function four(){
 let r=newHousehold();const extra=(id)=>({id,identity:{firstName:id,lastName:'Тест',lifeStage:'adult'},actor:newGame()});
 const ids=['alex','mira','resident_3','resident_4'];r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3'),resident_4:extra('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};r=loadHousehold(clone(r));setHouseholdAutonomy(r,false);r.paused=false;
 for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
 const p={x,z},q={x:x+1.05,z};if(!isWalkable(p.x,p.z,r.world)||!isWalkable(q.x,q.z,r.world)||!isClearLine(p,q,r.world)||!findPath(p,q,r.world)||['alex','mira'].some(id=>[p,q].some(v=>Math.hypot(v.x-getActor(r,id).position.x,v.z-getActor(r,id).position.z)<1.2)))continue;
 getActor(r,'resident_3').position=p;getActor(r,'resident_4').position=q;return r;
 }assert.fail('no physical social spot');
}
function speak(root,topic,id){
 const c=(root.socialAction||root.additionalSocial).conversation;
 if(c.topic!==topic)assert.ok(switchConversationTopic(root,topic));
 else if(c.phase==='response')assert.ok(nextSocialLine(root));
 const choices=conversationOptions(c,root).filter(o=>!o.locked);
 assert.ok(choices.length);const selected=id??choices[0].id;
 assert.ok(chooseSocialLine(root,selected),selected);
}
test('LS06C2 1000 real legacy turns, repeat and switch, full reload transcript, one native settlement',()=>{
 let r=newHousehold();begin(r);const seq=r.socialGraph.nextSeq,at=r.minutes;
 for(let i=0;i<1000;i++){
   speak(r,i%25<12?'daily':'hobbies');
   if(i===499){const before=conversationTranscript(r.socialAction.conversation);r=loadHousehold(clone(r));assert.deepEqual(conversationTranscript(r.socialAction.conversation),before);}
 }
 const c=r.socialAction.conversation;assert.equal(c.turns.length,1000);assert.equal(conversationTranscript(c).length,2001);assert.ok(conversationSemanticTurns(c).length<1000);
 assert.equal(r.minutes,at);assert.equal(r.socialGraph.nextSeq,seq);assert.equal(r.version,1);assert.equal(SAVE_KEY,'lifesim.room01.v1');
 assert.ok(finishSocialConversation(r));assert.equal(r.socialGraph.nextSeq,seq+1);assert.equal(finishSocialConversation(r),null);
});
test('LS06C2 real addressed pair long conversation, reload and cancellation or settlement',()=>{
 for(const cancel of [false,true]){
 let r=four();assert.ok(queueAddressedConversation(r,'resident_3','resident_4','support'));tickHousehold(r,.1);
 assert.equal(r.additionalSocial?.phase,'using');const seq=r.socialGraph.nextSeq;
 for(let i=0;i<60;i++)speak(r,i%20<10?'support':'career');
 assert.equal(conversationTopicChoices(r).includes('sports'),false);
 assert.equal(switchConversationTopic(r,'sports'),false);
 const before=conversationTranscript(r.additionalSocial.conversation);r=loadHousehold(clone(r));assert.deepEqual(conversationTranscript(r.additionalSocial.conversation),before);
 if(cancel){assert.ok(cancelAddressedSocial(r));assert.equal(r.socialGraph.nextSeq,seq);}
 else{assert.ok(finishAddressedConversation(r));assert.equal(r.socialGraph.nextSeq,seq+1);assert.equal(getPair(r.socialGraph,'resident_3','resident_4').events.length,1);assert.equal(finishAddressedConversation(r),null);}
 }
});
test('LS06C2 switch resets branch, previous subject can return, old saves and score checked',()=>{
 let r=newHousehold();begin(r);speak(r,'daily','daily.listen');
 assert.ok(switchConversationTopic(r,'career'));
 assert.equal(chooseSocialLine(r,'career.yes'),null);
 assert.ok(chooseSocialLine(r,'career.ask'));assert.ok(switchConversationTopic(r,'daily'));
 assert.ok(!conversationOptions(r.socialAction.conversation,r).some(o=>o.id==='daily.yes'));
 const c=r.socialAction.conversation;assert.deepEqual(restoreConversation(clone(c)),c);
 let bad=clone(c);bad.score+=1;assert.equal(restoreConversation(bad),null);
 bad=clone(c);bad.turns[1].id='career.yes';assert.equal(restoreConversation(bad),null);
 assert.deepEqual(restoreConversation({topic:'support',phase:'response',turns:[{id:'support.listen',accepted:true}],score:4}),{topic:'support',phase:'response',turns:[{id:'support.listen',accepted:true}],score:4});
 assert.ok(cancelSocial(r));
});
test('LS06C2 no additional reward for semantic repeats; negative first response cannot be overwritten',()=>{
 const c={topic:'daily',phase:'response',turns:[{id:'daily.listen',accepted:false},{id:'daily.listen',accepted:true}],score:-4};
 assert.deepEqual(restoreConversation(c),c);assert.equal(conversationSemanticTurns(c).length,1);assert.equal(conversationOutcome(c).score,-4);
 const long={...c,turns:Array.from({length:1000},(_,i)=>({id:'daily.listen',accepted:i!==0}))};
 assert.equal(restoreConversation(long).turns.length,1000);assert.deepEqual(conversationOutcome(long),conversationOutcome(c));
});
test('LS06C2 natural closure requires actual critical need and refused response, not length',()=>{
 const r=newHousehold();begin(r,'conflict');r.otherSim.needs.energy=5;r.relationship.views.mira.trust=0;r.relationship.views.mira.tension=100;
 assert.equal(chooseSocialLine(r,'conflict.blame').accepted,false);
 assert.match(conversationClosureReason(r),/отдохнуть/);assert.equal(nextSocialLine(r),false);assert.equal(switchConversationTopic(r,'daily'),false);
 assert.ok(finishSocialConversation(r));
});

const snapshot=(r,a='alex',b='mira')=>{
 const aa=getActor(r,a),bb=getActor(r,b);
 return clone({seq:r.socialGraph.nextSeq,rel:r.relationship,pair:getPair(r.socialGraph,a,b),
 needs:[aa.needs,bb.needs],skills:[aa.skills,bb.skills],mind:[aa.mind,bb.mind]});
};
test('LS06C2 repeated cross-session semantic acts remain playable but yield no reward, even after reload and reversing roles',()=>{
 let r=newHousehold();begin(r);speak(r,'daily','daily.listen');assert.ok(finishSocialConversation(r));
 const initial=snapshot(r);
 for(let i=0;i<8;i++){
   if(i===3)r=loadHousehold(clone(r));
   assert.ok(startConversation(r,i%2?'mira':'alex',{x:-.2,z:1.85},'daily'));assert.ok(arriveSocial(r));
   speak(r,'daily','daily.listen');
   const before=snapshot(r);const result=finishSocialConversation(r);assert.equal(result?.repeated,true);assert.deepEqual(snapshot(r),before);
 }
 assert.equal(r.socialGraph.nextSeq,initial.seq);
 // A different meaningful act is not blocked by the same pair interval.
 begin(r);speak(r,'daily','daily.news');assert.ok(!finishSocialConversation(r).repeated);
 assert.equal(r.socialGraph.nextSeq,initial.seq+1);
 // Existing 32-event receipt ring cannot erase the bounded semantic watermark.
 for(let i=0;i<40;i++)assert.ok(applySocialEvent(r.socialGraph,{actorId:'alex',targetId:'mira',type:'talk',at:r.minutes}));
 r=loadHousehold(clone(r));begin(r);speak(r,'daily','daily.listen');const before=snapshot(r);assert.equal(finishSocialConversation(r).repeated,true);assert.deepEqual(snapshot(r),before);
 r.minutes+=SOCIAL_DIALOGUE_REPEAT_MINUTES;r.otherSim.minutes=r.minutes;
 begin(r);speak(r,'daily','daily.listen');assert.ok(!finishSocialConversation(r).repeated);
});
test('LS06C2 addressed same semantic repeat does not change needs, skills, memories or graph after reload',()=>{
 let r=four();
 const start=()=>{assert.ok(queueAddressedConversation(r,'resident_3','resident_4','support'));tickHousehold(r,.1);assert.equal(r.additionalSocial?.phase,'using');speak(r,'support','support.listen');};
 start();assert.ok(finishAddressedConversation(r));r=loadHousehold(clone(r));start();
 const before=snapshot(r,'resident_3','resident_4');assert.equal(finishAddressedConversation(r).repeated,true);
 assert.deepEqual(snapshot(r,'resident_3','resident_4'),before);
});
test('LS06C2 contextual alias and underlying generic share the same credit',()=>{
 let r=newHousehold();r.needs.energy=15;begin(r);speak(r,'daily','daily.context.tired');
 assert.ok(finishSocialConversation(r));begin(r);speak(r,'daily','daily.listen');
 const before=snapshot(r);assert.equal(finishSocialConversation(r).repeated,true);assert.deepEqual(snapshot(r),before);
});

test('LS06C3 sports real completed match permits addressed dialogue; receipt and cooldown belong only to that pair',()=>{
 let r=four();
 assert.equal(sportsConversationReady(r,'resident_3','resident_4'),false);
 assert.equal(queueAddressedConversation(r,'resident_3','resident_4','sports'),null);
 const match=sportsFixtures(r.sportsWorld)[0];assert.ok(match);
 r.minutes=match.end+1;r.otherSim.minutes=r.minutes;
 for(const id of ['resident_3','resident_4'])getActor(r,id).minutes=r.minutes;
 advanceSportsWorld(r);assert.ok(r.sportsWorld.results.length);
 assert.ok(sportsConversationReady(r,'resident_3','resident_4'));
 setHouseholdAutonomy(r,false);assert.ok(queueAddressedConversation(r,'resident_3','resident_4','sports'));tickHousehold(r,.1);
 assert.equal(r.additionalSocial?.phase,'using');speak(r,'sports','sports.result');
 const seq=r.socialGraph.nextSeq;assert.ok(finishAddressedConversation(r));
 const receipt=getPair(r.socialGraph,'resident_3','resident_4').events.at(-1);
 assert.ok(['sports.discuss','sports.disagree'].includes(receipt.type));assert.equal(r.socialGraph.nextSeq,seq+1);
 assert.equal(sportsConversationReady(r,'resident_3','resident_4'),false);assert.equal(sportsConversationReady(r),true);
 r=loadHousehold(clone(r));assert.equal(sportsConversationReady(r,'resident_3','resident_4'),false);
});
