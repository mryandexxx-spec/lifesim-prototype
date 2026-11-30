import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {getActor,tickHousehold,loadHousehold,enableArtMarketPilot} from '../src/household.js';
import {buyMarketItem,findMarketPlacement} from '../src/furniture-shop.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {enqueueAction} from '../src/action-queue.js';
import {artAdmissionQuote,quoteArtSale,projectArtSale} from '../src/art-market.js';
import {transactPainting,availablePaintingWallSlots} from '../src/painting-gallery.js';
import {chooseAspiration,recordAspirationIncome} from '../src/life-aspirations.js';
import {cancelAdditionalResidentAction,residentCollisionFree} from '../src/resident-activity-runtime.js';
const id='resident_3';
function fixture(){
 const r=withPopulation(),pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');
 assert.ok(pose);const buy=buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose);assert.ok(buy.ok);
 r.world.furniture=buy.world;r.shop=buy.shop;
 assert.ok(enableArtMarketPilot(r));
 const goal=furnitureActionApproach(r.world,'paint',buy.instanceId);
 assert.ok(residentCollisionFree(r,id,goal));getActor(r,id).position={...goal};
 return {r,easel:buy.instanceId};
}
function begin(r,easel,mode){
 const q=artAdmissionQuote(r,id,mode,'painting.hills');assert.ok(q.ok,q.reason);
 assert.ok(enqueueAction(r.actionQueues,id,{type:'activity',activityId:'hobby.paint.picture',contentId:'painting.hills',targetInstanceId:easel,paintMode:mode,paintExpectedPrice:q.price}));
 tickHousehold(r,.1);assert.equal(getActor(r,id).action?.id,'paint');
 tickHousehold(r,.1);assert.equal(getActor(r,id).action?.phase,'using');
}
test('CAS paid commission completes once after reload, gallery and shared sale receipt belong to author',()=>{
 let {r,easel}=fixture();assert.ok(chooseAspiration(r,id,'creative'));const balance=r.shop.credits;
 begin(r,easel,'commission');assert.equal(r.shop.credits,balance-20);
 tickHousehold(r,10);
 r=loadHousehold(structuredClone(r));let a=getActor(r,id);assert.equal(a.action?.paintMode,'commission');
 for(let i=0;i<60&&a.action;i++)tickHousehold(r,1);
 assert.equal(a.action,null);assert.equal(a.createdWorks.length,1);const work=a.createdWorks[0];
 assert.equal(work.ownerId,id);assert.equal(r.artMarket.byResident[id].order.status,'ready');
 assert.equal(r.lifeAspirations.byResident[id].created,1);assert.equal(r.shop.credits,balance-20);
 assert.equal(transactPainting(r,'alex',work.id,'store').ok,false);
 a.createdWorks=transactPainting(r,id,work.id,'store').works;
 a.createdWorks=transactPainting(r,id,work.id,'hang',0).works;
 assert.ok(!availablePaintingWallSlots(r).some(s=>s.id===0));
 a.createdWorks=transactPainting(r,id,work.id,'store').works;
 const q=quoteArtSale(r,id,work.id);assert.equal(q.kind,'commission');
 const tx=projectArtSale(r,id,work.id,q);assert.ok(tx.ok,tx.reason);
 Object.assign(r,{artMarket:tx.artMarket,shop:tx.shop,financialHistory:tx.financialHistory});a.createdWorks=tx.works;
 assert.ok(recordAspirationIncome(r,tx.entry,work));assert.equal(r.lifeAspirations.byResident[id].sold,true);
 assert.equal(projectArtSale(r,id,work.id,q).ok,false);
 r=loadHousehold(structuredClone(r));assert.equal(getActor(r,id).createdWorks.length,0);assert.equal(r.artMarket.byResident[id].order.status,'fulfilled');
});
test('CAS cancellation spends materials once without producing a work or replaying an order',()=>{
 let {r,easel}=fixture();const balance=r.shop.credits;
 begin(r,easel,'commission');assert.ok(cancelAdditionalResidentAction(r,id));
 assert.equal(r.artMarket.byResident[id].order.status,'cancelled');
 assert.equal(r.shop.credits,balance-20);
 assert.equal(artAdmissionQuote(r,id,'commission','painting.hills').ok,false);
 r=loadHousehold(structuredClone(r));assert.equal(getActor(r,id).action,null);
 assert.equal(r.shop.credits,balance-20);
});
test('shared portfolio UI and artwork scene use all residents',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.ok(s.includes('renderPaintingPortfolio(portfolio,currentActor,id'));
 assert.ok(s.includes('const allArtwork=()=>residentIdsForSimulation(game).flatMap'));
});
