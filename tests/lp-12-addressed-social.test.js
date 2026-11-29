import test from 'node:test';
import assert from 'node:assert/strict';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor,loadHousehold} from '../src/household.js';
import {queueAddressedSocial,queueAddressedConversation,dispatchAddressedSocial,tickAddressedSocial,additionalSocialEngaged} from '../src/resident-social-runtime.js';
import {blockedActions,parkInterruptedAction,MAX_BLOCKED_QUEUE,retryBlockedAction,pendingActions} from '../src/action-queue.js';
import {RESOURCE_WAIT_MINUTES} from '../src/qsk-07-fairness.js';
import {CONVERSATION_TOPICS} from '../src/conversation-engine.js';

const clone=x=>JSON.parse(JSON.stringify(x));
const a='resident_3',b='resident_4';
function started({dialogue=false}={}){
 const root=withPopulation();
 root.paused=false;
 // A real, validated manual queue admission; no fabricated social receipt.
 const topic=Object.keys(CONVERSATION_TOPICS).find(t=>t!=='sports');
 assert.ok(dialogue?queueAddressedConversation(root,a,b,topic):queueAddressedSocial(root,a,b,'talk'));
 assert.ok(dispatchAddressedSocial(root),'physical rendezvous admitted');
 assert.equal(root.additionalSocial.phase,'walking');
 return {root,topic};
}
function atDeadline(root){
 root.minutes=root.additionalSocial.createdAt+RESOURCE_WAIT_MINUTES;
 for(const id of ['alex','mira',a,b])getActor(root,id).minutes=root.minutes;
}
test('addressed walking deadline releases both actors, preserves manual intent and awards nothing',()=>{
 const {root}=started();
 atDeadline(root);
 const graph=clone(root.socialGraph),before=[a,b].map(id=>clone(getActor(root,id).needs));
 assert.equal(tickAddressedSocial(root,.3),false);
 assert.equal(root.additionalSocial,null);
 for(const id of [a,b])assert.equal(additionalSocialEngaged(root,id),false);
 assert.deepEqual(root.socialGraph,graph);
 assert.deepEqual([a,b].map(id=>getActor(root,id).needs),before);
 const parked=blockedActions(root.actionQueues,a);
 assert.equal(parked.length,1);
 assert.equal(parked[0].type,'social');
 assert.equal(parked[0].targetId,b);
 assert.equal(parked[0].actionId,'talk');
 assert.equal(parked[0].blockedReason,'unreachable-route');
 assert.equal(pendingActions(root.actionQueues,a).length,0);
 const restored=loadHousehold(clone(root));
 assert.deepEqual(blockedActions(restored.actionQueues,a),parked);
 assert.ok(retryBlockedAction(restored.actionQueues,a,parked[0].seq,restored.minutes));
 assert.equal(pendingActions(restored.actionQueues,a)[0].actionId,'talk');
});
test('reloading a walking dialogue does not restart its deadline; topic is retained',()=>{
 const {root,topic}=started({dialogue:true});
 atDeadline(root);
 const restored=loadHousehold(clone(root));
 assert.equal(restored.additionalSocial?.phase,'walking');
 assert.equal(restored.additionalSocial.createdAt,root.additionalSocial.createdAt);
 assert.equal(tickAddressedSocial(restored,.3),false);
 assert.equal(restored.additionalSocial,null);
 const [p]=blockedActions(restored.actionQueues,a);
 assert.equal(p.type,'conversation');assert.equal(p.topicId,topic);assert.equal(p.targetId,b);
});
test('full review tray releases the social lock without overwriting existing commands',()=>{
 const {root}=started();
 for(let i=0;i<MAX_BLOCKED_QUEUE;i++)
   assert.ok(parkInterruptedAction(root.actionQueues,a,{type:'social',targetId:b,actionId:'talk'},'unreachable-route',root.minutes));
 const saved=clone(blockedActions(root.actionQueues,a));
 atDeadline(root);
 assert.equal(tickAddressedSocial(root,.3),false);
 assert.equal(root.additionalSocial,null);
 assert.deepEqual(blockedActions(root.actionQueues,a),saved);
 assert.match(getActor(root,a).event,/заполнен/);
});
test('paused or zero-minute ticks do not expire an addressed walk',()=>{
 const {root}=started();
 atDeadline(root);
 root.paused=true;assert.equal(tickAddressedSocial(root,.3),false);assert.ok(root.additionalSocial);
 root.paused=false;assert.equal(tickAddressedSocial(root,0),false);assert.ok(root.additionalSocial);
 assert.equal(blockedActions(root.actionQueues,a).length,0);
});
