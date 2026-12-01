import test from 'node:test';
import assert from 'node:assert/strict';
import {newSocialGraph,markAcquainted,applySocialEvent} from '../src/social-graph.js';
import {relationshipPanelModel} from '../src/relationship-context.js';
import {proposeAutonomousSocial} from '../src/social-dynamics.js';
import {newActionQueues} from '../src/action-queue.js';
import {settleReputationReports} from '../src/reputation.js';
import {rememberAutonomyReason,currentAutonomyReason} from '../src/autonomy-reason.js';
const ids=['nova','ember','iris','opal'],now=1440;
const resident=()=>({needs:{energy:85,hunger:83,hygiene:85,fun:20,social:55},mind:{mood:{value:65}},autonomy:{enabled:true,nextAt:0},paused:false,action:null,personality:{schema:1,traitIds:['temperament.cheerful','social.outgoing'],preferences:{likes:['socializing'],dislikes:[]}}});
function fixture(){
 const g=newSocialGraph(ids);for(const id of ids.slice(1))markAcquainted(g,'nova',id,480);
 const origin=applySocialEvent(g,{actorId:'opal',targetId:'ember',type:'gift.accepted',at:480});
 const receipt=applySocialEvent(g,{actorId:'ember',targetId:'nova',type:'conversation.talk',at:500});
 assert.ok(settleReputationReports(g,receipt,[{id:'gossip.rep.opal.'+origin.seq+'.gift.accepted',accepted:true}]));
 return g;
}
test('LS14C3 card has factual attributed directional notes, no public score, no mutation',()=>{
 const g=fixture(),before=JSON.stringify(g),v=relationshipPanelModel(g,'nova','opal',now);
 assert.deepEqual(v.reputation,[{direct:false,source:'ember',at:480,text:'Подарок был принят'}]);
 assert.equal(relationshipPanelModel(g,'iris','opal',now).reputation.length,0);
 assert.equal(relationshipPanelModel(g,'opal','nova',now).reputation.length,0);
 assert.equal(JSON.stringify(g),before);
});
test('LS14C3 evidence only changes ranking of eligible optional peers, LP10 reason only on changed decision',()=>{
 const g=fixture(),residents=Object.fromEntries(ids.map(id=>[id,resident()]));residents.ember.action={id:'bed'};
 const context={graph:g,actorId:'nova',minutes:now,residents,queues:newActionQueues(ids),enabled:true};
 const base=structuredClone(g);delete base.reputation;
 assert.equal(proposeAutonomousSocial({...context,graph:base})?.targetId,'iris');
 let reason;const choice=proposeAutonomousSocial({...context,onReason:x=>reason=x});
 assert.equal(choice?.targetId,'opal');assert.equal(reason,'social-reputation');
 const action={automatic:true};const root={socialAction:{...action,initiator:'nova'}};
 assert.ok(rememberAutonomyReason(root,'nova',root.socialAction,reason));assert.match(currentAutonomyReason(root,'nova',residents.nova),/поступки/);
 residents.opal.action={id:'bed'};assert.equal(proposeAutonomousSocial(context)?.targetId,'iris');
});
