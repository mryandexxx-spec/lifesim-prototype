import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,setHouseholdAutonomy,tickHousehold} from '../src/household.js';
import {newGame} from '../src/simulation.js';
import {chooseSocialLine,startConversation,arriveSocial,finishSocialConversation,cancelSocial} from '../src/relationships.js';
import {queueAddressedConversation,finishAddressedConversation,cancelAddressedSocial} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {getPair,applySocialEvent,markAcquainted,observePairViews,restoreSocialGraph} from '../src/social-graph.js';
import {conversationOptions,conversationTranscript,restoreConversation} from '../src/conversation-engine.js';
import {reputationContext,reputationReportChoices,settleReputationReports} from '../src/reputation.js';
const clone=x=>JSON.parse(JSON.stringify(x));
function four(){
 let r=newHousehold();const extra=(id)=>({id,identity:{firstName:id,lastName:'Тест',lifeStage:'adult'},actor:newGame()});
 const ids=['alex','mira','resident_3','resident_4'];r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3'),resident_4:extra('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};r=loadHousehold(clone(r));setHouseholdAutonomy(r,false);r.paused=false;
 for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
 const p={x,z},q={x:x+1.05,z};if(!isWalkable(p.x,p.z,r.world)||!isWalkable(q.x,q.z,r.world)||!isClearLine(p,q,r.world)||!findPath(p,q,r.world)||['alex','mira'].some(id=>[p,q].some(v=>Math.hypot(v.x-getActor(r,id).position.x,v.z-getActor(r,id).position.z)<1.2)))continue;
 getActor(r,'resident_3').position=p;getActor(r,'resident_4').position=q;return r;
 }assert.fail('no physical social spot');
}

const evidence=(r,a,b)=>reputationContext(r.socialGraph,a,b,r.minutes);
const seed=(r,subject,speaker,listener)=>{
 const origin=applySocialEvent(r.socialGraph,{actorId:subject,targetId:speaker,type:'gift.accepted',at:r.minutes});assert.ok(origin);
 markAcquainted(r.socialGraph,listener,subject,r.minutes);
 markAcquainted(r.socialGraph,speaker,listener,r.minutes);
 observePairViews(r.socialGraph,speaker,listener,{[speaker]:{friendship:90,trust:90,tension:0},[listener]:{friendship:90,trust:90,tension:0}});
 return 'gossip.rep.'+subject+'.'+origin.seq+'.gift.accepted';
};
test('LS14C2 actual addressed report choice, accept, cancel, reload, private provenance',()=>{
 for(const cancel of [true,false]){
 let r=four(),a='resident_3',b='resident_4',subject='alex',id=seed(r,subject,a,b);
 assert.ok(queueAddressedConversation(r,a,b,'gossip'));tickHousehold(r,.1);assert.equal(r.additionalSocial?.phase,'using');
 let c=r.additionalSocial.conversation;assert.ok(conversationOptions(c,r).some(o=>o.id===id&&!o.locked&&o.label.includes('Алекс')));
 assert.equal(evidence(r,b,subject).known,false);const seq=r.socialGraph.nextSeq;
 assert.ok(chooseSocialLine(r,id)?.accepted);assert.equal(r.socialGraph.nextSeq,seq);
 const transcript=conversationTranscript(c);assert.match(transcript[1].line,/Алекс/);
 assert.equal(restoreConversation({...c,turns:[{id,accepted:true}]}),null);
 r=loadHousehold(clone(r));assert.deepEqual(conversationTranscript(r.additionalSocial.conversation),transcript);
 if(cancel){assert.ok(cancelAddressedSocial(r));assert.equal(r.socialGraph.nextSeq,seq);assert.equal(evidence(r,b,subject).known,false);continue;}
 assert.ok(finishAddressedConversation(r));assert.equal(r.socialGraph.nextSeq,seq+1);
 const context=evidence(r,b,subject);assert.equal(context.evidence.length,1);assert.equal(context.evidence[0].direct,false);assert.equal(context.evidence[0].source,a);assert.equal(evidence(r,'mira',subject).known,false);
 const receipt=getPair(r.socialGraph,a,b).events.find(e=>e.seq===seq);
 assert.equal(settleReputationReports(r.socialGraph,receipt,[{id,accepted:true}]),false);
 r=loadHousehold(clone(r));assert.deepEqual(evidence(r,b,subject),context);
 assert.ok(!reputationReportChoices(r.socialGraph,b,a,r.minutes).includes(id));
 }
});
test('LS14C2 legacy conversation reports and contrary direct evidence stays authoritative',()=>{
 let r=four(),subject='resident_3',a='alex',b='mira',id=seed(r,subject,a,b);
 r.relationship.views[b].trust=90;r.relationship.views[b].tension=0;
 assert.ok(startConversation(r,a,{x:-.2,z:1.85},'gossip'));assert.ok(arriveSocial(r));assert.ok(conversationOptions(r.socialAction.conversation,r).some(o=>o.id===id));
 assert.ok(chooseSocialLine(r,id)?.accepted);assert.ok(finishSocialConversation(r));
 assert.equal(evidence(r,b,subject).evidence[0].source,a);
 const negative=applySocialEvent(r.socialGraph,{actorId:subject,targetId:b,type:'argue',at:r.minutes});assert.ok(negative);
 assert.equal(evidence(r,b,subject).dimensions.conduct.directCount,1);
});
