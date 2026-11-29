import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {applySocialEvent} from '../src/social-graph.js';
import {opportunityRows,decideOpportunity,setOpportunitiesEnabled,restoreLifeOpportunities} from '../src/life-opportunities.js';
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
