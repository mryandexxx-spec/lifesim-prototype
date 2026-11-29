import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,tickHousehold,chooseResidentAction,enableArtMarketPilot,getActor,setHouseholdAutonomy} from '../src/household.js';
import {storyRows,STORY_LIMIT,restoreLifeStories,recordStorySocial,recordStoryDrawing} from '../src/life-stories.js';
import {createProfile} from '../src/trait-catalog.js';
import {residentHobbyAffinity,removeAcquiredHobby} from '../src/hobby-habits.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {PAINT_ACTIVITY_ID} from '../src/painting.js';
import {arrive} from '../src/simulation.js';
import {transactPainting} from '../src/painting-gallery.js';
import {recordFinanceChange} from '../src/finance-ledger.js';
import {recordBiographySale,recordBiographyCareer,recordBiographySocial,biographyPairBefore} from '../src/life-biography.js';
import {hireCareer} from '../src/career-state.js';
import {promoteCareer,careerPromotionRule} from '../src/career-progression.js';
import {applySocialEvent} from '../src/social-graph.js';
import {readFileSync} from 'node:fs';
const copy=x=>JSON.parse(JSON.stringify(x));
test('native five painting practices then real work and sale are recorded by production hooks',()=>{
 let r=newHousehold('2026-11-23');setHouseholdAutonomy(r,false);
 r.personality=createProfile(['temperament.calm','habits.neat']);r.paused=false;
 const pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');assert.ok(pose);
 const b=buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose);assert.ok(b.ok);r.world.furniture=b.world;r.shop=b.shop;assert.ok(enableArtMarketPilot(r));
 function paint(day,mode){
  r.minutes=day*1440+480;r.otherSim.minutes=r.minutes;
  for(const id of ['alex','mira'])Object.assign(getActor(r,id).needs,{energy:95,hunger:95,bladder:95,hygiene:95,social:95,fun:65});
  assert.ok(chooseResidentAction(r,'paint',false,'alex',b.instanceId,PAINT_ACTIVITY_ID,'painting.hills',null,null,null,false,false,mode,mode==='practice'?0:20));
  r.position=furnitureActionApproach(r.world,'paint',b.instanceId);arrive(r);
  for(let i=0;i<45&&r.action;i++)tickHousehold(r,1);
  assert.equal(r.action,null);assert.equal(r.activitySession,null);
 }
 for(let d=0;d<5;d++){paint(d,'practice');assert.equal(r.createdWorks.length,0);assert.equal(storyRows(r,'alex').length,0);assert.equal(residentHobbyAffinity(r,'alex','drawing',r.minutes),d===4?.5:0);r=loadHousehold(copy(r));setHouseholdAutonomy(r,false);}
 assert.equal(r.lifeStories.pending.length,1);paint(5,'speculative');assert.equal(storyRows(r,'alex')[0]?.key,'story-drawing');
 let w=r.createdWorks[0];if(w.location!=='inventory'){const stored=transactPainting(r,'alex',w.id,'store');assert.ok(stored.ok);r.createdWorks=stored.works;w=r.createdWorks[0];}
 const tx=transactPainting(r,'alex',w.id,'sell');assert.ok(tx.ok);const finance=recordFinanceChange(r,tx.shop,{kind:'art-sale',sourceId:w.id,actorId:'alex',atGameMinute:Math.floor(r.minutes),receiptId:'art:alex:'+w.id});assert.ok(finance.ok&&finance.recorded);
 r.createdWorks=tx.works;r.shop=finance.shop;r.financialHistory=finance.financialHistory;assert.ok(recordBiographySale(r,finance.entry,w));
 assert.equal(recordBiographySale(r,finance.entry,w),false);assert.equal(storyRows(r,'alex').length,2);assert.equal(storyRows(r,'mira').length,0);
 assert.ok(removeAcquiredHobby(r,'alex','drawing',r.minutes));assert.deepEqual(loadHousehold(copy(r)).lifeStories,r.lifeStories);
 const old=copy(r);delete old.lifeStories;assert.equal(loadHousehold(old).lifeStories,undefined);
});
test('career story uses matching native employment and survives root v1 reload without backfill',()=>{
 const r=newHousehold();r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);assert.ok(recordBiographyCareer(r,'alex','hire'));
 const c=r.careerSystem.byResident.alex,rule=careerPromotionRule(c.careerId,c.level);c.rankShifts=c.workedShifts=rule.shifts;c.performance=100;r.minutes+=1440;r.otherSim.minutes=r.minutes;assert.ok(promoteCareer(r,'alex').ok);
 assert.equal(storyRows(r,'alex')[0]?.key,'story-career');assert.deepEqual(loadHousehold(copy(r)).lifeStories,r.lifeStories);
 const old=copy(r);delete old.lifeStories;assert.equal(storyRows(loadHousehold(old),'alex').length,0);
});
test('social settlement refuses duplicate, refusal and ordinary talk are not truce',()=>{
 const r=newHousehold();function event(type){r.minutes+=60;const b=biographyPairBefore(r,'alex','mira'),e=applySocialEvent(r.socialGraph,{type,actorId:'alex',targetId:'mira',at:r.minutes});assert.ok(e);recordBiographySocial(r,e,b);return e;}
 event('argue');event('rival.truce.refused');event('talk');assert.equal(storyRows(r,'alex').length,0);
 const accepted=event('rival.truce');assert.equal(storyRows(r,'alex')[0]?.key,'story-truce');assert.equal(storyRows(r,'mira').length,1);assert.equal(recordStorySocial(r,accepted),false);
 assert.deepEqual(loadHousehold(copy(r)).lifeStories,r.lifeStories);
});
test('corrupt optional story state does not affect old gameplay and completed stories survive pending expiry',()=>{
 const r=newHousehold(),e=type=>{r.minutes+=1;const receipt=applySocialEvent(r.socialGraph,{type,actorId:'alex',targetId:'mira',at:r.minutes});recordStorySocial(r,receipt);};
 e('argue');e('rival.truce');r.minutes+=31*1440;const state=copy(r.lifeStories);restoreLifeStories(r,state);assert.equal(storyRows(r,'alex').length,1);
 const before=r.shop.credits;const bad=copy(state);bad.completed[0].to.context='other';restoreLifeStories(r,bad);assert.equal(storyRows(r,'alex').length,0);assert.equal(r.shop.credits,before);
 assert.equal(STORY_LIMIT,64);
});
test('sale rollback and autosave include optional immutable story state',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.equal((source.match(/stories:game\.lifeStories/g)||[]).length,2);
 assert.equal((source.match(/if\(old\.stories\)game\.lifeStories=old\.stories;else delete game\.lifeStories;/g)||[]).length,2);
 assert.match(source,/game\.lifeStories!==priorStories/);
});

import {residentIdsForSimulation,dispatchAdditionalResidentQueues} from '../src/resident-activity-runtime.js';
import {withPopulation,d2Seed} from './lp-03-d2-fixture.mjs';
import {enqueueAction} from '../src/action-queue.js';
test('four-resident production runtime uses native extra practice without creating artworks',()=>{
 const r=loadHousehold(d2Seed(4));setHouseholdAutonomy(r,false);
 r.careerSystem=newHousehold().careerSystem;
 assert.deepEqual(residentIdsForSimulation(r),['alex','mira','resident_3','resident_4']);
 const id='resident_3',a=getActor(r,id),item=r.world.furniture.instances.find(x=>x.itemDefinitionId==='easel.starter');
 assert.ok(item);a.personality=createProfile(['temperament.calm','habits.neat']);
 for(const who of residentIdsForSimulation(r)){const actor=getActor(r,who);actor.action=null;actor.activitySession=null;Object.assign(actor.needs,{energy:95,hunger:95,bladder:95,hygiene:95,social:95,fun:65});}
 assert.ok(enqueueAction(r.actionQueues,id,{type:'activity',activityId:PAINT_ACTIVITY_ID,contentId:'painting.hills',targetInstanceId:item.instanceId,paintMode:'practice',paintExpectedPrice:0}));
 dispatchAdditionalResidentQueues(r);
 assert.equal(a.action?.id,'paint');
 for(let i=0;i<180&&a.action;i++)tickHousehold(r,.5);
 assert.equal(a.action,null);assert.ok(a.hobbyHabits?.experience?.drawing?.days?.length===1,'native practice settled');
 assert.equal(storyRows(r,id).length,0);assert.equal(a.createdWorks?.length||0,0);
});
