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
import {chainRows,CHAIN_LIMIT,restoreLifeChains} from '../src/life-chains.js';
import {newSocialGraph,getPair} from '../src/social-graph.js';
test('LS03 actual hobby acquisition, artwork and same-item sale are integrated',()=>{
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
 const rows=chainRows(r,'alex');assert.equal(rows.length,1);assert.equal(rows[0].phase,'done');assert.deepEqual(rows[0].steps.map(x=>x.label),['Появилось увлечение рисованием','Создана картина','Картина продана']);assert.deepEqual(loadHousehold(copy(r)).lifeChains,r.lifeChains);assert.equal(chainRows(r,'mira').length,0);
 const old=copy(r);delete old.lifeStories;assert.equal(loadHousehold(old).lifeStories,undefined);
});

test('career uses two real promotions, not duplicated first milestone; exact employment',()=>{
 let r=newHousehold();r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);
 assert.ok(recordBiographyCareer(r,'alex','hire'));const contract=r.careerSystem.byResident.alex.employmentId;
 for(let i=1;i<=2;i++){const c=r.careerSystem.byResident.alex,rule=careerPromotionRule(c.careerId,c.level);assert.equal(promoteCareer(r,'alex').ok,false);
 c.rankShifts=rule.shifts;c.workedShifts+=rule.shifts;c.performance=100;r.minutes+=1440;r.otherSim.minutes=r.minutes;
 assert.ok(promoteCareer(r,'alex').ok);assert.equal(c.employmentId,contract);assert.equal(c.level,i);r=loadHousehold(copy(r));}
 const rows=chainRows(r,'alex');assert.equal(rows.length,1);assert.equal(rows[0].phase,'done');assert.equal(rows[0].steps.length,3);assert.equal(chainRows(r,'mira').length,0);
 const old=copy(r);delete old.lifeChains;assert.equal(loadHousehold(old).lifeChains,undefined);
 const bad=copy(r);bad.lifeChains.completed[0].steps[1].context='other';const restored=loadHousehold(bad);assert.equal(restored.lifeChains,undefined);assert.equal(restored.shop.credits,r.shop.credits);assert.equal(restored.careerSystem.byResident.alex.employmentId,contract);
});
function social(r,type,actor='alex',target='mira',views=null){r.minutes+=1440;r.otherSim.minutes=r.minutes;const before=biographyPairBefore(r,actor,target);const receipt=applySocialEvent(r.socialGraph,{type,actorId:actor,targetId:target,at:r.minutes},views?{observedViews:views}:{});assert.ok(receipt,type);recordBiographySocial(r,receipt,before);return {receipt,before};}
test('real directed graph transition builds one shared friendship; passive and replay-safe',()=>{
 let r=newHousehold();r.socialGraph=newSocialGraph(['alex','mira']);social(r,'introduced');
 for(let i=0;i<15&&getPair(r.socialGraph,'alex','mira').friendship==='none';i++)social(r,i%2?'talk':'conversation.talk',i%2?'alex':'mira',i%2?'mira':'alex');
 assert.notEqual(getPair(r.socialGraph,'alex','mira').friendship,'none');
 const a=chainRows(r,'alex'),b=chainRows(r,'mira');assert.equal(a.length,1);assert.equal(a[0].phase,'done');assert.equal(a[0].id,b[0].id);assert.deepEqual(a[0].steps,b[0].steps);
 const before=copy(r);chainRows(r,'alex');assert.deepEqual(r,before);assert.deepEqual(loadHousehold(copy(r)).lifeChains,r.lifeChains);
});
test('refusal is not reconciliation, later native rivalry transition is required',()=>{
 let r=newHousehold();r.socialGraph=newSocialGraph(['alex','mira']);
 const views=(friendship,trust,tension)=>({alex:{friendship,trust,tension},mira:{friendship,trust,tension}});
 social(r,'argue','alex','mira',views(10,10,90));social(r,'conversation.argue','mira','alex',views(10,10,90));
 assert.notEqual(getPair(r.socialGraph,'alex','mira').rivalry,'none');
 const {receipt,before}=social(r,'rival.truce.refused','alex','mira',views(10,10,90));
 assert.equal(chainRows(r,'alex')[0].phase,'refused');const saved=copy(r.lifeChains);recordBiographySocial(r,receipt,before);assert.deepEqual(r.lifeChains,saved);
 social(r,'rival.truce','mira','alex',views(15,20,70));assert.equal(chainRows(r,'alex')[0].phase,'progress');
 social(r,'talk','alex','mira',views(50,50,20));assert.equal(getPair(r.socialGraph,'alex','mira').rivalry,'none');
 assert.equal(chainRows(r,'alex')[0].phase,'done');assert.deepEqual(loadHousehold(copy(r)).lifeChains,r.lifeChains);
});
test('existing sale rollback and autosave include LS03, archive limits explicit',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.equal((source.match(/chains:game\.lifeChains/g)||[]).length,2);
 assert.equal((source.match(/if\(old\.chains\)game\.lifeChains=old\.chains;else delete game\.lifeChains;/g)||[]).length,2);
 assert.match(source,/game\.lifeChains!==priorChains/);assert.equal(CHAIN_LIMIT,64);
});

import {leaveCareer} from '../src/career-job-board.js';
import {progressCareerWork} from '../src/career-work.js';
import {recordChainTermination} from '../src/life-chains.js';
test('resignation ends only observed contract; rehire starts separate history; repeated proof ignored',()=>{
 let r=newHousehold();r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);recordBiographyCareer(r,'alex','hire');
 const first=r.careerSystem.byResident.alex.employmentId;
 r.minutes+=1440;r.otherSim.minutes=r.minutes;
 const tx=leaveCareer(r,'alex');assert.ok(tx.ok);assert.equal(r.careerSystem.byResident.alex.employmentId,first);
 r.careerSystem=tx.careerSystem;assert.ok(recordChainTermination(r,'alex',tx.archived));
 assert.equal(recordChainTermination(r,'alex',tx.archived),false);assert.equal(chainRows(r,'alex')[0].phase,'changed');
 r.minutes+=1440;r.otherSim.minutes=r.minutes;r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);recordBiographyCareer(r,'alex','hire');
 assert.notEqual(r.careerSystem.byResident.alex.employmentId,first);assert.equal(r.lifeChains.active.length,1);assert.equal(r.lifeChains.completed.length,1);
 assert.deepEqual(loadHousehold(copy(r)).lifeChains,r.lifeChains);
});
test('canonical automatic dismissal captures actual archived employment, no extra reward',()=>{
 const r=newHousehold();r.paused=false;r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);recordBiographyCareer(r,'alex','hire');
 const contract=r.careerSystem.byResident.alex;contract.discipline.pendingDismissal=true;
 const events=progressCareerWork(r,r.minutes,r.minutes+1);assert.ok(events.some(x=>x.type==='dismissed'));
 assert.equal(r.careerSystem.byResident.alex,null);assert.equal(chainRows(r,'alex')[0].phase,'changed');
});
test('archive saturation never deletes completed records and reserve fits 64 slots',()=>{
 const r=newHousehold();for(let i=0;i<70;i++){
  r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);recordBiographyCareer(r,'alex','hire');
  const tx=leaveCareer(r,'alex');assert.ok(tx.ok);r.careerSystem=tx.careerSystem;recordChainTermination(r,'alex',tx.archived);r.minutes+=1440;r.otherSim.minutes=r.minutes;
 }
 assert.equal(r.lifeChains.completed.length,64);assert.equal(r.lifeChains.active.length,0);
 assert.equal(r.lifeChains.completed[0].context,'e1');assert.equal(r.lifeChains.completed.at(-1).context,'e64');assert.deepEqual(loadHousehold(copy(r)).lifeChains,r.lifeChains);
});
test('idle expiry is observation only, date tampering fails closed',()=>{
 const r=newHousehold();r.socialGraph=newSocialGraph(['alex','mira']);social(r,'introduced');social(r,'talk');
 assert.equal(chainRows(r,'alex').length,1);const bad=copy(r);bad.lifeChains.active[0].steps[0].date='2000-01-01';assert.equal(loadHousehold(bad).lifeChains,undefined);
 r.minutes+=31*1440;r.otherSim.minutes=r.minutes;assert.equal(chainRows(r,'alex').length,0);assert.equal(loadHousehold(copy(r)).lifeChains.active.length,0);
});
