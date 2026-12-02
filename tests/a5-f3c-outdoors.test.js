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
 // CAS uses the same scene-targeted world offer as the original residents.
 const menu=s.slice(s.indexOf('const openOutdoorActionMenu='),s.indexOf("$('ground-walk-action').addEventListener"));
 const confirm=s.slice(s.indexOf('const confirmWorldOffer='),s.indexOf('const offerWorldAction='));
 const offer=s.slice(s.indexOf('const offerWorldAction='),s.indexOf('const openPoolActionMenu='));
 for(const fragment of ["item=>item.instanceId===target.instanceId","const id=activeHudResident(),actor=getActor(game,id)","{type:'outdoor',instanceId:feature.instanceId},feature.instanceId","gardenActionSheet(game,id,feature.instanceId)","offerWorldAction(point,sheet.name,first.label,first.command,feature.instanceId,{","choices:sheet.actions.slice(1)","plantedAt:sheet.plantedAt"])assert.ok(menu.includes(fragment),fragment);
 const garden=readFileSync(new URL('../src/garden-presentation.js',import.meta.url),'utf8');
 assert.ok(garden.includes("command:{type:'garden',instanceId,actionId}"));
 for(const fragment of ["if(offer.residentId!==activeHudResident())","item=>item.instanceId===offer.instanceId","gardenView(game.world.outdoors,offer.instanceId,game.minutes)?.plantedAt!==offer.plantedAt","scheduleCommand(command,offer.residentId)"])assert.ok(confirm.includes(fragment),fragment);
 assert.ok(offer.includes("groundWalkOffer={residentId:activeHudResident(),command,instanceId,"));
 assert.ok(offer.includes("confirmWorldOffer(groundWalkOffer,choice.command)"));
 assert.ok(s.includes("confirmWorldOffer(groundWalkOffer,groundWalkOffer?.command)"));
 assert.ok(s.includes("openOutdoorActionMenu(pos,target)"));
 assert.ok(s.includes("playerMayClaimGarden(game,residentId,command.instanceId,command.actionId)"));
 assert.ok(s.includes('outdoorBenchSurface(game.world,target)'));
});

import {gardenAutoChance,gardenAutoDraw,autonomousGardenQuota,playerMayClaimGarden} from '../src/garden-autonomy.js';
import {setHouseholdAutonomy} from '../src/household.js';
import {startAdditionalResidentAutonomy} from '../src/resident-activity-runtime.js';
test('CAS garden autonomous water shares bounded opportunity and survives v1 without manual XP',()=>{
 let {r,target}=place('garden.herb.mint'),a=getActor(r,id);
 const goal=gardenApproach(r.world,target,a.position).goal;
 a.position={...goal};setHouseholdAutonomy(r,true);
 // Choose an actual eligible deterministic daylight draw, not a random override.
 let selected=null;
 for(let d=0;d<40&&selected===null;d++)for(let hour=9;hour<19;hour+=3){
   const now=d*1440+hour*60;
   if(gardenAutoDraw(id,Math.floor(now/180),target)<gardenAutoChance(a.personality)){selected=now;break;}
 }
 assert.notEqual(selected,null);
 r.minutes=selected;r.world.outdoors.gardens[target].plantedAt=selected;
 for(const who of ['alex','mira','resident_4'])getActor(r,who).autonomy.nextAt=selected+999;
 Object.assign(a.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:95,social:95});
 a.mind.wish=null;a.mind.mood.value=90;a.autonomy.nextAt=0;
 assert.ok(startAdditionalResidentAutonomy(r,id));assert.equal(a.action?.id,'garden');assert.equal(a.action.automatic,true);
 assert.equal(r.gardenRoutine.byResident[id].count,1);assert.equal(r.gardenRoutine.householdCount,1);
 assert.equal(autonomousGardenQuota(r,id),false);
 assert.equal(playerMayClaimGarden(r,'alex',target,'water'),true);
 tickHousehold(r,.1);r=loadHousehold(structuredClone(r));a=getActor(r,id);
 assert.equal(a.action?.automatic,true);assert.equal(r.gardenRoutine.byResident[id].count,1);
 tickHousehold(r,GARDEN_DURATION.water);
 assert.ok(r.world.outdoors.gardens[target].lastWateredAt!==null);
 assert.equal(a.skills?.xpById?.gardening??0,0,'automatic watering must not grant manual practice XP');
 assert.equal(r.gardenRoutine.householdCount,1);
});

import {preemptAutomaticForManual} from '../src/household.js';
test('CAS manual plot claim preempts an additional automatic gardener only after accepted FIFO',()=>{
 const {r,target}=place('garden.herb.mint'),a=getActor(r,id);
 const goal=gardenApproach(r.world,target,a.position).goal;
 a.position={...goal};a.action={id:'garden',phase:'using',automatic:true,elapsed:1,targetInstanceId:target,
   gardenActionId:'water',gardenGoal:{...goal},gardenPlantedAt:r.world.outdoors.gardens[target].plantedAt};
 assert.equal(playerMayClaimGarden(r,'alex',target,'water'),true);
 assert.ok(enqueueAction(r.actionQueues,'alex',{type:'garden',instanceId:target,actionId:'water'}));
 const receipt=preemptAutomaticForManual(r,id);
 assert.equal(receipt.objectId,'garden');assert.equal(a.action,null);
 assert.equal(r.world.outdoors.gardens[target].lastWateredAt,null);
 assert.equal(r.actionQueues.byResident.alex.length,1);
});


import {refreshGardenWishes,gardenWishCommand,gardenWishEligible} from '../src/garden-psychology.js';
test('CAS garden wish uses own eligible planting, native FIFO, reload and physical fulfillment',()=>{
 let {r,target}=place('garden.herb.mint'),a=getActor(r,id);
 // The population/placement restore has already evaluated the initial 480-minute slot.
 // Exercise the next real daylight opportunity, not a second offer in that slot.
 r.minutes=960;
 assert.ok((r.gardenMilestones.byResident[id]?.lastOfferSlot??-1)<Math.floor(r.minutes/480));
 for(const who of ['alex','mira','resident_3','resident_4']){
   const actor=getActor(r,who);actor.minutes=r.minutes;
   Object.assign(actor.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:95,social:95});
   actor.mind.wish={id:'sofa',since:r.minutes-(who===id?0:1),until:r.minutes+479};
 }
 refreshGardenWishes(r);
 assert.equal(a.mind.wish.id,'garden.care');assert.equal(a.mind.wish.targetInstanceId,target);
 assert.equal(getActor(r,'resident_4').mind.wish.id,'sofa');
 const wish=structuredClone(a.mind.wish),snapshot=JSON.stringify(r);
 const cmd=gardenWishCommand(r,id);
 assert.deepEqual(cmd,{type:'garden',instanceId:target,actionId:'water'});
 assert.equal(JSON.stringify(r),snapshot,'wish projection must not write');
 r=loadHousehold(structuredClone(r));a=getActor(r,id);
 assert.deepEqual(a.mind.wish,wish);assert.deepEqual(gardenWishCommand(r,id),cmd);
 const goal=gardenApproach(r.world,target,a.position).goal;assert.ok(residentCollisionFree(r,id,goal));a.position={...goal};
 assert.ok(enqueueAction(r.actionQueues,id,cmd));assert.equal(a.mind.wish.id,'garden.care');
 tickHousehold(r,.1);tickHousehold(r,.1);assert.equal(a.action?.phase,'using');
 tickHousehold(r,GARDEN_DURATION.water);assert.notEqual(a.mind.wish.id,'garden.care');
 assert.equal(r.gardenMilestones.byResident[id].wishHistory.length,1);
 assert.ok(r.gardenMilestones.byResident[id].plots[0].firstCare);
 assert.equal(r.skills.xpById.gardening,undefined);assert.equal(a.skills.xpById.gardening,7.5);
 assert.equal(gardenWishEligible(r,id,wish),false);
});
test('CAS garden wish rejects stale planting and nonresident; panel uses current typed command',()=>{
 const {r,target}=place('garden.herb.mint'),a=getActor(r,id);
 const wish={id:'garden.care',since:r.minutes,until:r.minutes+480,targetInstanceId:target,plantedAt:r.world.outdoors.gardens[target].plantedAt};
 a.mind.wish=wish;assert.ok(gardenWishCommand(r,id));
 r.population.linksByResident[id].dwellingId='dwelling_2';assert.equal(gardenWishCommand(r,id),null);
 r.population.linksByResident[id].dwellingId='dwelling_1';r.world.outdoors.gardens[target].plantedAt+=1;
 assert.equal(gardenWishCommand(r,id),null);
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.ok(s.includes('const live=gardenWishCommand(game,id)'));
 assert.ok(s.includes('if(scheduleCommand(live,id))renderCasDetails(true)'));
 assert.ok(s.includes('currentActor?.mind?.wish,currentActor?.action?.id'));
});
