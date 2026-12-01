import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation,d2Seed} from './lp-03-d2-fixture.mjs';
import {getActor,tickHousehold,loadHousehold,furnitureAvailable,chooseResidentAction,setHouseholdAutonomy} from '../src/household.js';
import {furnitureActionApproach,resolveActionFurniture} from '../src/furniture-catalog.js';
import {enqueueAction} from '../src/action-queue.js';
import {chooseTvSofa} from '../src/tv-seating.js';
import {tvScreenFrame} from '../src/tv-interaction.js';
import {cancelAdditionalResidentAction,residentCollisionFree} from '../src/resident-activity-runtime.js';
const id='resident_3',sofa='home-sofa-1',tv='home-tv-1';
test('CAS TV selects and reserves a genuine reachable sofa, reloads, completes and releases it',()=>{
 let r=withPopulation(),a=getActor(r,id);
 const goal=furnitureActionApproach(r.world,'sofa',sofa);
 assert.ok(residentCollisionFree(r,id,goal));a.position={...goal};
 assert.equal(chooseTvSofa(r,id,tv)?.sofaId,sofa);
 assert.ok(enqueueAction(r.actionQueues,id,{type:'object',actionId:'tv',targetInstanceId:tv}));
 tickHousehold(r,.1);
 assert.equal(a.action?.watchSeatInstanceId,sofa);
 assert.equal(furnitureAvailable(r,'sofa','alex',sofa),false);
 tickHousehold(r,.1);
 assert.equal(a.action?.phase,'using');
 assert.equal(tvScreenFrame([r,r.otherSim,a],tv).on,true);
 r=loadHousehold(structuredClone(r));a=getActor(r,id);
 assert.equal(a.action?.watchSeatInstanceId,sofa);
 tickHousehold(r,36);
 assert.equal(a.action,null);
 assert.equal(furnitureAvailable(r,'sofa','alex',sofa),true);
 assert.equal(tvScreenFrame([r,r.otherSim,a],tv).on,false);
});
test('CAS TV never steals occupied sofa, standing fallback preserves actual TV target',()=>{
 const r=withPopulation(),a=getActor(r,id);
 assert.ok(chooseResidentAction(r,'sofa',false,'alex',sofa));
 assert.equal(chooseTvSofa(r,id,tv),null);
 assert.ok(enqueueAction(r.actionQueues,id,{type:'object',actionId:'tv',targetInstanceId:tv}));
 tickHousehold(r,.1);
 assert.equal(a.action?.targetInstanceId,tv);
 assert.equal(a.action?.watchSeatInstanceId,undefined);
 assert.ok(cancelAdditionalResidentAction(r,id));
});
test('G2 routes native reading and TV to reserved seat, not bookcase or TV',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(s,/readingIsSeated\(action\)\?action\.readingSeatInstanceId/);
 assert.match(s,/action\.id==='tv'\?action\.watchSeatInstanceId/);
 assert.match(s,/tvScreenFrame\(residentIdsForSimulation\(game\)\.map\(id=>getActor\(game,id\)\)/);
 assert.match(s,/const rendered=travel\|\|pose;/);
 assert.match(s,/a5World\.update\(id,node,rendered,getActor\(game,id\).*casSeatContact\(action\)/);
});

import {inventoryFor,projectGiftTransfer} from '../src/gifts-leisure.js';
import {READING_ACTIVITY_ID,READING_CONTENT_ID,READING_SKILL_ID} from '../src/hobby-reading.js';
import {chooseReadingSeat} from '../src/reading-journey.js';
test('CAS personal gift book preserves ownership through native reading, reload and cancellation',()=>{
 let r=loadHousehold(d2Seed(4)),a=getActor(r,id);
 setHouseholdAutonomy(r,false);
 const gift=inventoryFor(r,'mira').find(x=>x.type==='book');
 assert.ok(gift);
 const target=resolveActionFurniture(r.world,'hobby').instanceId;
 const shelf=furnitureActionApproach(r.world,'hobby',target);
 assert.ok(shelf&&residentCollisionFree(r,id,shelf)&&chooseReadingSeat(r,id,target));
 a.position={...shelf};
 const command={type:'activity',activityId:READING_ACTIVITY_ID,contentId:READING_CONTENT_ID,targetInstanceId:target,inventoryItemId:gift.id};
 assert.ok(enqueueAction(r.actionQueues,id,command));
 tickHousehold(r,.1);
 assert.equal(a.action,null,'cannot read another resident’s owned gift');
 // Start from the exact same physical fixture with actual ownership.
 r=loadHousehold(d2Seed(4));setHouseholdAutonomy(r,false);a=getActor(r,id);
 r.inventory=projectGiftTransfer(r,'mira',id,gift.id);
 assert.ok(r.inventory);assert.ok(residentCollisionFree(r,id,shelf));a.position={...shelf};
 assert.ok(enqueueAction(r.actionQueues,id,command));tickHousehold(r,.1);
 assert.equal(a.action?.inventoryItemId,gift.id);
 r=loadHousehold(structuredClone(r));a=getActor(r,id);
 assert.equal(a.action?.inventoryItemId,gift.id);
 assert.deepEqual(inventoryFor(r,id),[gift]);
 assert.ok(cancelAdditionalResidentAction(r,id));
 assert.deepEqual(inventoryFor(r,id),[gift]);
 assert.ok(!inventoryFor(r,'mira').some(x=>x.id===gift.id));
 assert.ok(enqueueAction(r.actionQueues,id,command));tickHousehold(r,.1);
 assert.equal(a.action?.inventoryItemId,gift.id);
 // Isolate phase transitions at their actual validated approach points.
 // This is not a continuous route witness.
 let sawReading=false;
 for(let i=0;i<400&&a.action;i++){
   const action=a.action,stage=action.readingStage;
   if(['toSeat','returnShelf','toShelf'].includes(stage)){
     const goal=stage==='toSeat'?furnitureActionApproach(r.world,'sofa',action.readingSeatInstanceId):shelf;
     assert.ok(goal&&residentCollisionFree(r,id,goal));a.position={...goal};
   }
   sawReading ||= stage==='reading';
   tickHousehold(r,.3);
 }
 assert.ok(sawReading);assert.equal(a.action,null);
 assert.ok(a.skills.xpById[READING_SKILL_ID]>0);
 assert.deepEqual(inventoryFor(r,id),[gift]);
});
test('CAS own-book UI passes the actual gift ID through the native command',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.ok(s.includes("inventoryFor(game,id).filter(item=>item.type==='book')"));
 assert.ok(s.includes("contentId:READING_CONTENT_ID,inventoryItemId:item.id},id)"));
});
