/** Frozen synthetic R2 ingress, not a new artist fixture. No live writes. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHousehold,getActor,advanceHouseholdRuntime} from '../src/household.js';
import {restoreMind} from '../src/psychology.js';
import {enqueueAction} from '../src/action-queue.js';
import {findPath} from '../src/navigation.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {SAVE_KEY} from '../src/simulation.js';
const copy=x=>JSON.parse(JSON.stringify(x));
export const R2_SOURCE_SHA256='2a6b8270457ff9ad79b8bd5887d1c6937edd07a882e99026a64f4d3021e1d1d2';
export function crowdFixture(moveBlocker=false){
 const bytes=readFileSync(new URL('./fixtures/furniture-crowd-r2.json',import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),R2_SOURCE_SHA256);
 const original=JSON.parse(bytes),originalText=bytes.toString(),bound=SAVE_KEY+'.population-v1';
 let negativeWrites=0;const refused=openIndependentStorageSession({getItem:k=>k===SAVE_KEY?originalText:null,setItem:()=>negativeWrites++},SAVE_KEY,bound);
 assert.equal(refused.status,'locked');assert.equal(refused.reason,'checkpoint-v1-normalization-required');assert.equal(negativeWrites,0);
 let root=loadHousehold(copy(original));
 const canonicalText=JSON.stringify(root),mindRefused=openIndependentStorageSession({getItem:k=>k===SAVE_KEY?canonicalText:null,setItem:()=>negativeWrites++},SAVE_KEY,bound);
 assert.equal(mindRefused.status,'locked');assert.equal(mindRefused.reason,'checkpoint-invalid-mind-wish');assert.equal(negativeWrites,0);
 for(const id of ['resident_3','resident_4']){const actor=getActor(root,id);assert.ok(actor.mind.wish.until<root.minutes);restoreMind(actor.mind,actor);}
 root=loadHousehold(copy(root)); // normal loader resumes; QA URL pauses boot
 const ids=['alex','mira','resident_3','resident_4'];
 assert.equal(root.minutes,original.minutes);assert.deepEqual(root.world,original.world);assert.deepEqual(root.actionQueues,original.actionQueues);
 for(const id of ids){assert.deepEqual(getActor(root,id).position,getActor(original,id).position);assert.deepEqual(getActor(root,id).personality,getActor(original,id).personality);}
 const deltas=[];
 function diff(a,b,path=''){if(JSON.stringify(a)===JSON.stringify(b))return;if(!a||!b||typeof a!=='object'||typeof b!=='object'){deltas.push(path);return;}for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],path+'/'+k);}
 diff(original,root);
 assert.ok(deltas.every(p=>/^\/(?:paused|otherSim\/paused)$/.test(p)||/^\/population\/residentsById\/resident_[34]\/actor\/mind\/(?:wish\/(?:since|until)|mood\/(?:value|label))$/.test(p)||/^\/gardenMilestones\/byResident\/resident_[34]\/lastOfferSlot$/.test(p)),JSON.stringify(deltas));
 let blockerGoal=null;
 if(moveBlocker){
  blockerGoal=[{x:-3,z:-2},{x:-3,z:2.7},{x:-.8,z:-2.5}].find(p=>findPath(getActor(root,'resident_4').position,p,root.world));assert.ok(blockerGoal);
  assert.ok(enqueueAction(root.actionQueues,'resident_4',{type:'move',...blockerGoal}));
 }
 const source=JSON.stringify(root),values=new Map([[SAVE_KEY,source]]),session=openIndependentStorageSession({getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},SAVE_KEY,bound);
 assert.equal(session.status,'ready',session.reason);assert.ok(session.write().ok);
 return {source,checkpoint:values.get(bound),session,root,ids,blockerGoal,normalizationPaths:deltas,negative:{rawReason:refused.reason,reason:mindRefused.reason,writes:negativeWrites,sourceSHA256:R2_SOURCE_SHA256}};
}
export function advanceCrowdFixture(fixture){
 const root=fixture.session.root;root.paused=false;let walking=false,using=false,steps=0;
 for(;steps<300;steps++){advanceHouseholdRuntime(root,.3);walking ||= root.additionalSocial?.phase==='walking';if(root.additionalSocial?.phase==='using'){using=true;break;}}
 return {walking,using,steps,root};
}
