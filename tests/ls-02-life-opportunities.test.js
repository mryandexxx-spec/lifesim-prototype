import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {applySocialEvent} from '../src/social-graph.js';
import {opportunityRows,decideOpportunity,setOpportunitiesEnabled,restoreLifeOpportunities,markNewOpportunity,unreadOpportunityActor,readOpportunityMarker} from '../src/life-opportunities.js';
const copy=x=>JSON.parse(JSON.stringify(x));
function setup(){const r=newHousehold();setHouseholdAutonomy(r,false);r.paused=false;for(const a of [r,r.otherSim]){a.action=null;a.activitySession=null;Object.assign(a.needs,{hunger:95,energy:95,bladder:95,hygiene:95});}return r;}
test('native graph introduction projection, passive read, dismissal and old-save restore',()=>{
 const r=setup();const e=applySocialEvent(r.socialGraph,{type:'introduced',actorId:'alex',targetId:'mira',at:r.minutes});assert.ok(e);
 const before=copy(r),rows=opportunityRows(r,'alex');assert.deepEqual(copy(r),before);
 assert.equal(rows[0]?.kind,'intro');assert.equal(rows[0].target,'mira');assert.equal(opportunityRows(r,'mira').length,0);
 assert.ok(decideOpportunity(r,'alex',rows[0].key,'dismiss'));assert.equal(opportunityRows(r,'alex').length,0);
 const saved=loadHousehold(copy(r));assert.deepEqual(saved.lifeOpportunities,r.lifeOpportunities);
 assert.equal(opportunityRows(saved,'alex').length,0);
 delete before.lifeOpportunities;assert.equal(loadHousehold(before).lifeOpportunities,undefined);
});
test('native talk settles proposal naturally; no completion on mere viewing',()=>{
 const r=setup();applySocialEvent(r.socialGraph,{type:'introduced',actorId:'alex',targetId:'mira',at:r.minutes});
 assert.ok(opportunityRows(r,'alex').length);r.minutes+=1;
 applySocialEvent(r.socialGraph,{type:'talk',actorId:'alex',targetId:'mira',at:r.minutes});
 assert.equal(opportunityRows(r,'alex').length,0);assert.equal(r.lifeOpportunities,undefined);
});
test('disable and malformed optional extension preserve simulation',()=>{
 const r=setup(),before=copy(r);assert.ok(setOpportunitiesEnabled(r,false));const copyWithout=copy(r);delete copyWithout.lifeOpportunities;assert.deepEqual(copyWithout,before);
 assert.equal(loadHousehold(copy(r)).lifeOpportunities.enabled,false);
 restoreLifeOpportunities(r,{schema:999,enabled:false,decisions:[]});assert.equal(r.lifeOpportunities,undefined);assert.deepEqual(copy(r),before);
});
test('UI uses selected actor and existing native action/quote paths',()=>{
 const src=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(src,/function handleOpportunity/);assert.match(src,/scheduleCommand\(\{type:o.kind==='intro'\?'social':'branch'/);
 assert.match(src,/setMindTab\('skills'\)/);assert.match(src,/select\('paint',o.instanceId\)/);
 assert.match(src,/restoreReloadPending/);
});

import {d2Seed} from './lp-03-d2-fixture.mjs';
import {queueAddressedSocial,dispatchAddressedSocial,tickAddressedSocial} from '../src/resident-social-runtime.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
test('four residents: exact addressed proof, queued native interaction and no offer while queued',()=>{
 const r=loadHousehold(d2Seed(4));setHouseholdAutonomy(r,false);r.paused=false;
 for(const id of residentIdsForSimulation(r)){
  const a=id==='alex'?r:id==='mira'?r.otherSim:r.population.residentsById[id].actor;
  a.action=null;a.activitySession=null;Object.assign(a.needs,{hunger:95,energy:95,bladder:95,hygiene:95});
 }
 const id='resident_3',peer='resident_4';
 const receipt=applySocialEvent(r.socialGraph,{type:'introduced',actorId:id,targetId:peer,at:r.minutes});assert.ok(receipt);
 const rows=opportunityRows(r,id);assert.ok(rows.some(x=>x.kind==='intro'&&x.target===peer));
 assert.ok(!opportunityRows(r,'alex').some(x=>x.proof==='social:'+receipt.seq));
 const task=queueAddressedSocial(r,id,peer,'talk');assert.ok(task);
 assert.ok(!opportunityRows(r,id).some(x=>x.proof==='social:'+receipt.seq));
});
test('snooze expires at 24h and stale source expires at seven days',()=>{
 const r=setup();applySocialEvent(r.socialGraph,{type:'introduced',actorId:'alex',targetId:'mira',at:r.minutes});
 const o=opportunityRows(r,'alex')[0];assert.ok(o);
 assert.ok(decideOpportunity(r,'alex',o.key,'later'));assert.equal(opportunityRows(r,'alex').length,0);
 r.minutes+=1440;assert.equal(opportunityRows(r,'alex')[0]?.key,o.key);
 r.minutes+=6*1440+1;assert.equal(opportunityRows(r,'alex').length,0);
});

test('nonmodal marker is once per game day, persisted and acknowledged without gameplay writes',()=>{
 let r=setup();applySocialEvent(r.socialGraph,{type:'introduced',actorId:'alex',targetId:'mira',at:r.minutes});
 const baseline=copy(r);assert.ok(markNewOpportunity(r));assert.equal(unreadOpportunityActor(r),'alex');
 const snap=copy(r);delete snap.lifeOpportunities;assert.deepEqual(snap,baseline);
 assert.equal(markNewOpportunity(r),false);r=loadHousehold(copy(r));assert.equal(unreadOpportunityActor(r),'alex');
 assert.ok(readOpportunityMarker(r,'alex'));assert.equal(unreadOpportunityActor(r),null);
 assert.equal(markNewOpportunity(r),false);r.minutes+=1440;assert.equal(markNewOpportunity(r),false);
});
test('native art work remains a voluntary opportunity while displayed and vanishes on removal',()=>{
 const r=setup();r.createdWorks=[{id:'work:ls02',ownerId:'alex',kind:'artwork',location:'studio',createdAt:r.minutes,quality:50}];
 const row=opportunityRows(r,'alex').find(x=>x.kind==='sale');assert.ok(row);assert.match(row.reason,/инвентарь/);
 assert.equal(opportunityRows(r,'mira').some(x=>x.kind==='sale'),false);
 r.createdWorks=[];assert.equal(opportunityRows(r,'alex').some(x=>x.kind==='sale'),false);
});
