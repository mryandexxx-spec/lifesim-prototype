import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor,tickHousehold,loadHousehold} from '../src/household.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {outdoorBenchApproach,outdoorBenchAvailable} from '../src/outdoor-interactions.js';
import {gardenApproach,gardenActionAllowed,GARDEN_DURATION} from '../src/gardening.js';
import {gardenActionSheet} from '../src/garden-presentation.js';
import {enqueueAction} from '../src/action-queue.js';
import {cancelAdditionalResidentAction,residentCollisionFree} from '../src/resident-activity-runtime.js';
const id='resident_3';
function place(itemId){
 const root=withPopulation(),p=previewOutdoorFeatureEdit(root,{operation:'place',itemId,pose:{x:19,z:8,yaw:90}});
 assert.ok(p.ok,p.reason);const r=commitOutdoorFeatureEdit(root,p);assert.ok(r.ok,r.reason);
 return {r:r.root,target:r.root.world.outdoors.features.at(-1).instanceId};
}
test('CAS bench native queue, reservation, reload and timed leisure',()=>{
 let {r,target}=place('garden.bench'),a=getActor(r,id),goal=outdoorBenchApproach(r.world,target);
 assert.ok(residentCollisionFree(r,id,goal));a.position={...goal};
 assert.ok(enqueueAction(r.actionQueues,id,{type:'outdoor',instanceId:target}));
 tickHousehold(r,.1);assert.equal(a.action?.id,'bench');
 assert.equal(outdoorBenchAvailable(r,'alex',target),false);
 assert.equal(previewOutdoorFeatureEdit(r,{operation:'sell',instanceId:target}).reason,'reserved-bench');
 tickHousehold(r,.1);assert.equal(a.action?.phase,'using');
 r=loadHousehold(structuredClone(r));a=getActor(r,id);const fun=a.needs.fun;
 tickHousehold(r,10);assert.ok(a.needs.fun>fun);
 assert.ok(cancelAdditionalResidentAction(r,id));assert.equal(outdoorBenchAvailable(r,'mira',target),true);
});
test('CAS garden settles native water exactly once; real shared crop and own skill/milestone',()=>{
 let {r,target}=place('garden.herb.mint'),a=getActor(r,id),goal=gardenApproach(r.world,target,a.position).goal;
 assert.ok(residentCollisionFree(r,id,goal));a.position={...goal};
 assert.ok(gardenActionSheet(r,id,target).actions.some(x=>x.actionId==='water'&&x.available));
 assert.ok(enqueueAction(r.actionQueues,id,{type:'garden',instanceId:target,actionId:'water'}));
 tickHousehold(r,.1);assert.equal(a.action?.id,'garden');
 assert.equal(gardenActionAllowed(r,'alex',target,'water',{ignoreReservation:true}),false);
 tickHousehold(r,.1);assert.equal(a.action?.phase,'using');
 r=loadHousehold(structuredClone(r));a=getActor(r,id);
 assert.equal(a.action?.id,'garden','restored physical action remains active');
 tickHousehold(r,GARDEN_DURATION.water);
 assert.equal(a.action,null);assert.equal(a.skills.xpById.gardening,7.5);
 assert.equal(r.skills.xpById.gardening,undefined);
 assert.ok(r.world.outdoors.gardens[target].lastWateredAt!==null);
 assert.ok(r.gardenMilestones.byResident[id].plots[0].firstCare);
 r=loadHousehold(structuredClone(r));tickHousehold(r,10);
 assert.equal(getActor(r,id).skills.xpById.gardening,7.5);
 assert.ok(r.gardenMilestones.byResident[id].plots[0].firstCare);
});
test('CAS outdoor controls use native typed commands and G2 physical bench surface',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.ok(s.includes("scheduleCommand({type:'outdoor',instanceId:benchPicker.value},id)"));
 assert.ok(s.includes("scheduleCommand({type:'garden',instanceId:plotPicker.value,actionId:gardenPicker.value},id)"));
 assert.ok(s.includes('outdoorBenchSurface(game.world,target)'));
});
