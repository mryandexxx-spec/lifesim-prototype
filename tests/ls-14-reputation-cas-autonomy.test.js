import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,setHouseholdAutonomy,tickHousehold} from '../src/household.js';
import {newGame} from '../src/simulation.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {newSocialGraph,markAcquainted,applySocialEvent,observePairViews,getPair} from '../src/social-graph.js';
import {startDiscretionaryAddressedSocial,tickAddressedSocial} from '../src/resident-social-runtime.js';
import {settleReputationReports} from '../src/reputation.js';
import {currentAutonomyReason} from '../src/autonomy-reason.js';
import {enqueueAction} from '../src/action-queue.js';
const clone=x=>JSON.parse(JSON.stringify(x));
function four(){
 let r=newHousehold();const extra=(id)=>({id,identity:{firstName:id,lastName:'Тест',lifeStage:'adult'},actor:newGame()});
 const ids=['alex','mira','resident_3','resident_4'];r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3'),resident_4:extra('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};r=loadHousehold(clone(r));setHouseholdAutonomy(r,false);r.paused=false;
 for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
 const p={x,z},q={x:x+1.05,z};if(!isWalkable(p.x,p.z,r.world)||!isWalkable(q.x,q.z,r.world)||!isClearLine(p,q,r.world)||!findPath(p,q,r.world)||['alex','mira'].some(id=>[p,q].some(v=>Math.hypot(v.x-getActor(r,id).position.x,v.z-getActor(r,id).position.z)<1.2)))continue;
 getActor(r,'resident_3').position=p;getActor(r,'resident_4').position=q;return r;
 }assert.fail('no physical social spot');
}


function fixture(){
 const r=four(),ids=['alex','mira','resident_3','resident_4'];r.minutes=900;r.otherSim.minutes=900;r.socialGraph=newSocialGraph(ids);
 const a='resident_3',b='resident_4',c='mira',w='alex';
 for(const id of ids){const p=getActor(r,id);p.action=null;p.paused=false;p.autonomy.nextAt=0;p.mind.wish=null;p.mind.mood.value=80;Object.assign(p.needs,{energy:95,hunger:95,hygiene:95,bladder:95,fun:55,social:45});p.personality={schema:1,traitIds:['temperament.cheerful','social.outgoing'],preferences:{likes:['socializing'],dislikes:[]}};}
 // Witness cannot initiate a new action. Other candidates may meet the
 // CAS initiator; give earlier legacy candidate a lower urge.
 getActor(r,w).action={id:'bed'};getActor(r,c).needs.fun=95;getActor(r,c).needs.social=100;
 for(const peer of [b,c]){markAcquainted(r.socialGraph,a,peer,400);observePairViews(r.socialGraph,a,peer,{[a]:{friendship:50,trust:50,tension:0},[peer]:{friendship:50,trust:50,tension:0}});}
 const o=applySocialEvent(r.socialGraph,{actorId:b,targetId:w,type:'gift.accepted',at:401});
 const via=applySocialEvent(r.socialGraph,{actorId:w,targetId:a,type:'conversation.talk',at:402});
 assert.ok(settleReputationReports(r.socialGraph,via,[{id:'gossip.rep.'+b+'.'+o.seq+'.gift.accepted',accepted:true}]));
 setHouseholdAutonomy(r,true);return r;
}
test('LS14C3b2 actual addressed discretionary admission, reason and restore',()=>{
 const r=fixture(),a='resident_3',b='resident_4',c='mira';
 const plain=loadHousehold(clone(r));delete plain.socialGraph.reputation;
 // Restore may normalize the deliberately occupied witness; keep it busy.
 getActor(plain,'alex').action={id:'bed'};for(const id of [a,b,c]){const p=getActor(plain,id);p.mind.wish=null;p.mind.mood.value=80;p.autonomy.nextAt=0;}
 assert.ok(startDiscretionaryAddressedSocial(plain));assert.equal(plain.additionalSocial.initiator,a);assert.equal(plain.additionalSocial.partner,c);
 assert.ok(startDiscretionaryAddressedSocial(r));assert.equal(r.additionalSocial.initiator,a);assert.equal(r.additionalSocial.partner,b);assert.equal(r.additionalSocial.companyIntent,true);
 assert.match(currentAutonomyReason(r,a,getActor(r,a)),/поступки/);assert.equal(currentAutonomyReason(r,b,getActor(r,b)),null);
 const saved=loadHousehold(clone(r));assert.equal(saved.additionalSocial?.companyIntent,true);assert.equal(currentAutonomyReason(saved,a,getActor(saved,a)),null);
 const before=r.socialGraph.nextSeq;setHouseholdAutonomy(r,false);tickAddressedSocial(r,.1);assert.equal(r.additionalSocial,null);assert.equal(r.socialGraph.nextSeq,before);
});
test('LS14C3b2 queued manual action and physical urgency veto optional company',()=>{
 const r=fixture();assert.ok(enqueueAction(r.actionQueues,'resident_3',{type:'object',actionId:'bed'}));
 assert.equal(startDiscretionaryAddressedSocial(r),false);
 const x=fixture();getActor(x,'resident_3').needs.hunger=20;
 assert.equal(startDiscretionaryAddressedSocial(x),false);
});
