import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,setHouseholdAutonomy,tickHousehold} from '../src/household.js';
import {newGame} from '../src/simulation.js';
import {getPair,markAcquainted,applySocialEvent,communicationSummary,restoreSocialGraph} from '../src/social-graph.js';
import {queueAddressedSocial,cancelAddressedSocial} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {startPhoneCall,progressPhoneCalls} from '../src/phone-calls.js';
const clone=x=>JSON.parse(JSON.stringify(x));
function household(n){
 let r=newHousehold();const ids=['alex','mira','resident_3','resident_4'].slice(0,n);
 if(n>2){r.population={schema:1,nextResidentSerial:n+1,residentsById:Object.fromEntries(ids.slice(2).map(id=>[id,{id,identity:{firstName:id,lastName:'Тест',lifeStage:'adult'},actor:newGame()}])),linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};r=loadHousehold(clone(r));}
 setHouseholdAutonomy(r,false);r.paused=false;return r;
}
function place(r,a,b){
 for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
 const p={x,z},q={x:x+1.05,z};if(!isWalkable(p.x,p.z,r.world)||!isWalkable(q.x,q.z,r.world)||!isClearLine(p,q,r.world)||!findPath(p,q,r.world)||r.socialGraph.persons.filter(id=>id!==a&&id!==b).some(id=>[p,q].some(v=>Math.hypot(v.x-getActor(r,id).position.x,v.z-getActor(r,id).position.z)<1.2)))continue;
 getActor(r,a).position=p;getActor(r,b).position=q;return;
 }assert.fail('no walkable interaction spot');
}
const event=(r,a,b,type)=>applySocialEvent(r.socialGraph,{actorId:a,targetId:b,type,at:r.minutes});
for(const n of [3,4])test('LS08C4 '+n+' residents: native addressed boundary, agreement, reload and cancel',()=>{
 let r=household(n),a='resident_3',b=n===3?'mira':'resident_4';place(r,a,b);
 markAcquainted(r.socialGraph,a,b,r.minutes);
 const p=getPair(r.socialGraph,a,b);for(const id of [a,b]){p.views[id]={friendship:90,trust:90,tension:0};const person=getActor(r,id);for(const key of ['energy','hunger','hygiene','bladder','fun','social'])person.needs[key]=90;}
 const begin=(actor,target,id)=>{assert.ok(queueAddressedSocial(r,actor,target,id));tickHousehold(r,.1);assert.equal(r.additionalSocial?.phase,'using');};
 const seq=r.socialGraph.nextSeq;
 begin(a,b,'boundary.space');tickHousehold(r,4);
 r=loadHousehold(clone(r));assert.equal(r.additionalSocial?.elapsed,4);
 tickHousehold(r,14);assert.equal(r.additionalSocial,null);assert.equal(r.socialGraph.nextSeq,seq+1);
 assert.equal(communicationSummary(getPair(r.socialGraph,a,b),b).peerSpace,true);
 assert.equal(getPair(r.socialGraph,a,b).views[a].trust,90);
 begin(a,b,'expectation.space');tickHousehold(r,18);assert.equal(r.socialGraph.nextSeq,seq+2);
 assert.equal(communicationSummary(getPair(r.socialGraph,a,b),b).agreement,true);
 begin(b,a,'expectation.release');assert.ok(cancelAddressedSocial(r));tickHousehold(r,18);assert.equal(r.socialGraph.nextSeq,seq+2);
 assert.equal(communicationSummary(getPair(r.socialGraph,a,b),b).agreement,true);
 begin(b,a,'expectation.release');tickHousehold(r,18);assert.equal(r.socialGraph.nextSeq,seq+3);
 assert.equal(communicationSummary(getPair(r.socialGraph,a,b),b).agreement,false);
 r=loadHousehold(clone(r));assert.equal(communicationSummary(getPair(r.socialGraph,a,b),b).peerSpace,true);
 assert.equal(getPair(r.socialGraph,a,b).views[a].trust,90);
 assert.equal(getPair(r.socialGraph,a,'alex'),null);
});
test('LS08C4 phone does not overwrite canonical trust with a stale legacy snapshot',()=>{
 let r=household(2);const p=getPair(r.socialGraph,'alex','mira');p.views.alex.trust=23;p.views.mira.trust=81;
 const start=startPhoneCall(r,'alex','mira');assert.ok(start.ok);r.minutes=start.endAt;r.otherSim.minutes=r.minutes;
 assert.equal(progressPhoneCalls(r).length,1);assert.equal(p.views.alex.trust,23);assert.equal(p.views.mira.trust,81);
 assert.equal(r.relationship.views.alex.trust,23);assert.equal(r.relationship.views.mira.trust,81);
 r=loadHousehold(clone(r));assert.equal(getPair(r.socialGraph,'alex','mira').views.alex.trust,23);
 assert.equal(progressPhoneCalls(r).length,0);
});
test('LS08C4 accepted invitation interrupts refusal streak, not standing space',()=>{
 const r=household(2),a='alex',b='mira';assert.ok(event(r,b,a,'boundary.space'));
 assert.ok(event(r,a,b,'gift.refused'));assert.ok(event(r,a,b,'leisure.accepted'));
 const p=getPair(r.socialGraph,a,b),before=p.views[b].trust;
 assert.ok(event(r,a,b,'gift.refused'));assert.equal(p.views[b].trust,before);assert.equal(communicationSummary(p,a).peerSpace,true);
});

test('LS08C4 paused CAS communication queues without settlement and resumes normally',()=>{
 const r=household(4),a='resident_3',b='resident_4';place(r,a,b);
 markAcquainted(r.socialGraph,a,b,r.minutes);
 assert.ok(event(r,a,b,'expectation.space'));
 const seq=r.socialGraph.nextSeq,at=r.minutes;
 r.paused=true;
 assert.ok(queueAddressedSocial(r,b,a,'expectation.release'));
 assert.ok(r.actionQueues.byResident[b].some(x=>x.type==='branch'&&x.actionId==='expectation.release'&&x.targetId===a));
 tickHousehold(r,20);
 assert.equal(r.minutes,at);assert.equal(r.additionalSocial,null);assert.equal(r.socialGraph.nextSeq,seq);
 assert.equal(communicationSummary(getPair(r.socialGraph,a,b),a).agreement,true);
 const restored=loadHousehold(clone(r));assert.equal(restored.actionQueues.byResident[b][0].actionId,'expectation.release');
 assert.equal(restored.socialGraph.nextSeq,seq);
 restored.paused=false;tickHousehold(restored,.1);assert.equal(restored.additionalSocial?.phase,'using');
 tickHousehold(restored,18);assert.equal(restored.socialGraph.nextSeq,seq+1);
 assert.equal(communicationSummary(getPair(restored.socialGraph,a,b),a).agreement,false);
});
