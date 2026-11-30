import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,setHouseholdAutonomy,tickHousehold} from '../src/household.js';
import {newGame} from '../src/simulation.js';
import {startConversation,arriveSocial,chooseSocialLine,nextSocialLine,finishSocialConversation,cancelSocial} from '../src/relationships.js';
import {conversationOptions,conversationTranscript,switchConversationTopic,conversationActor,dialogueSemanticId} from '../src/conversation-engine.js';
import {contextDialogueOptions} from '../src/dialogue-context.js';
import {queueAddressedConversation,finishAddressedConversation,cancelAddressedSocial} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {getPair,markAcquainted,applySocialEvent,observePairViews,availableSocialActions} from '../src/social-graph.js';
import {setRomanceBoundary} from '../src/romance.js';
import {relationshipSuggestions,relationshipSituations} from '../src/relationship-context.js';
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

const seed=(r,a,b)=>{
 markAcquainted(r.socialGraph,a,b,480);
 const views={[a]:{friendship:85,trust:85,tension:0},[b]:{friendship:85,trust:85,tension:0}};
 for(const [type,at] of [['talk',480],['gift.accepted',1920],['leisure.accepted',3360]])assert.ok(applySocialEvent(r.socialGraph,{actorId:a,targetId:b,type,at},{observedViews:views}));
 if(a==='alex')for(const id of [a,b])Object.assign(r.relationship.views[id],views[id]);
 r.minutes=4800;for(const id of ['alex','mira','resident_3','resident_4']){const actor=getActor(r,id);if(actor)actor.minutes=r.minutes;}
 return r;
};
const options=(r,a,b,topic)=>contextDialogueOptions(r,a,b,topic,null,new Set(),conversationActor);
test('LS07 friendship context is based on actual pair history, distinct days and no third-party leakage',()=>{
 let r=seed(four(),'resident_3','resident_4'),a='resident_3',b='resident_4';
 const before=JSON.stringify(r);
 assert.ok(options(r,a,b,'support').includes('support.context.friendlisten'));
 assert.ok(options(r,a,b,'hobbies').includes('hobbies.context.sharedtime'));
 assert.ok(!options(r,a,'alex','support').includes('support.context.friendlisten'));
 assert.equal(JSON.stringify(r),before);
 r.minutes+=7*1440;assert.ok(options(r,a,b,'relationships').includes('relationships.context.reconnect'));
 assert.ok(!options(r,a,b,'hobbies').includes('hobbies.context.sharedtime'));
 assert.deepEqual(relationshipSuggestions(loadHousehold(clone(r)).socialGraph,a,b,r.minutes),relationshipSuggestions(r.socialGraph,a,b,r.minutes));
});
test('LS07 new friendship speech uses same native credit and cancel/reload on both execution paths',()=>{
 for(const addressed of [false,true]){
 let r=seed(addressed?four():newHousehold(),addressed?'resident_3':'alex',addressed?'resident_4':'mira');
 const [a,b]=addressed?['resident_3','resident_4']:['alex','mira'];
 const start=()=>{if(addressed){assert.ok(queueAddressedConversation(r,a,b,'support'));tickHousehold(r,.1);assert.equal(r.additionalSocial?.phase,'using');}else begin(r,'support');};
 const finish=()=>addressed?finishAddressedConversation(r):finishSocialConversation(r);
 const cancel=()=>addressed?cancelAddressedSocial(r):cancelSocial(r);
 const seq=r.socialGraph.nextSeq;
 start();speak(r,'support','support.context.friendlisten');assert.equal(r.socialGraph.nextSeq,seq);
 assert.ok(cancel());assert.equal(r.socialGraph.nextSeq,seq);
 start();speak(r,'support','support.context.friendlisten');
 const transcript=conversationTranscript((r.socialAction||r.additionalSocial).conversation);
 r=loadHousehold(clone(r));assert.deepEqual(conversationTranscript((r.socialAction||r.additionalSocial).conversation),transcript);
 assert.ok(finish());assert.equal(r.socialGraph.nextSeq,seq+1);
 start();speak(r,'support','support.listen');assert.equal(finish().repeated,true);assert.equal(r.socialGraph.nextSeq,seq+1);
 }
});
test('LS07 romantic opportunities respect native eligibility, no automatic milestones or inferred reciprocation',()=>{
 const r=seed(newHousehold(),'alex','mira'),g=r.socialGraph,p=getPair(g,'alex','mira');
 p.romance.views.alex.attraction=40;p.romance.views.mira.attraction=0;
 const before=JSON.stringify(g),s=relationshipSuggestions(g,'alex','mira',r.minutes);
 assert.ok(s.some(x=>x.actionId==='romance.flirt'));assert.ok(!s.some(x=>['romance.date','romance.propose','romance.marry'].includes(x.actionId)));
 assert.equal(JSON.stringify(g),before);assert.equal(p.romance.bond.status,'none');
 assert.ok(!relationshipSuggestions(g,'mira','alex',r.minutes).some(x=>x.actionId==='romance.flirt'));
 setRomanceBoundary(g,'mira','alex','closed');assert.ok(!relationshipSuggestions(g,'alex','mira',r.minutes).some(x=>x.actionId==='romance.flirt'));
 setRomanceBoundary(g,'mira','alex','open');
 for(const [actorId,targetId,type,at] of [['alex','mira','romance.flirt',5000],['mira','alex','romance.flirt',6500],['alex','mira','romance.flirt',8000],['alex','mira','romance.confess',8300],['alex','mira','romance.date',8600]])assert.ok(applySocialEvent(g,{actorId,targetId,type,at}));
 assert.equal(p.romance.bond.status,'dating');
 r.minutes=8600;assert.ok(options(r,'alex','mira','relationships').includes('relationships.context.caredaily'));
 r.minutes+=6*1440;assert.ok(options(r,'alex','mira','relationships').includes('relationships.context.caredistance'));
 assert.ok(relationshipSuggestions(g,'alex','mira',r.minutes).some(x=>x.actionId==='romance.checkin'));
 assert.ok(applySocialEvent(g,{actorId:'alex',targetId:'mira',type:'argue',at:r.minutes}));
 assert.ok(options(r,'alex','mira','conflict').includes('conflict.context.couple'));
 assert.ok(relationshipSuggestions(g,'alex','mira',r.minutes).some(x=>x.actionId==='romance.repair'));
 assert.ok(applySocialEvent(g,{actorId:'alex',targetId:'mira',type:'romance.breakup',at:r.minutes+1}));
 r.minutes++;assert.ok(options(r,'alex','mira','relationships').includes('relationships.context.former'));
 assert.ok(!options(r,'alex','mira','relationships').includes('relationships.context.caredaily'));
 assert.equal(dialogueSemanticId('relationships.context.caredaily'),'relationships.ask');
});
