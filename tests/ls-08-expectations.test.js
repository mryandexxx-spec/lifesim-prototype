import test from 'node:test';
import assert from 'node:assert/strict';
import {newSocialGraph,markAcquainted,getPair,applySocialEvent,restoreSocialGraph,communicationSummary,availableSocialActions,resolveBranchResponse} from '../src/social-graph.js';
import {newHousehold,setHouseholdAutonomy,loadHousehold} from '../src/household.js';
import {startBranchSocial,arriveSocial,tickSocial} from '../src/relationships.js';
import {ADDRESSED_BRANCHES} from '../src/resident-social-runtime.js';
const A='resident_a',B='resident_b',C='resident_c';
const clone=x=>JSON.parse(JSON.stringify(x));
const init=()=>{const g=newSocialGraph([A,B,C]);markAcquainted(g,A,B,480);return g;};
const ev=(g,type,at,actorId=A,targetId=B)=>applySocialEvent(g,{type,at,actorId,targetId});
test('LS08C2 communicated own space is directional and repeated completed refusal is pressure only after a stated limit',()=>{
 let g=init();assert.ok(ev(g,'boundary.space',500,B,A));
 assert.deepEqual(communicationSummary(getPair(g,A,B),A),{ownSpace:false,peerSpace:true,agreement:false});
 assert.ok(ev(g,'gift.refused',510));assert.equal(getPair(g,A,B).views[B].trust,45);
 assert.ok(ev(g,'leisure.refused',520));assert.equal(getPair(g,A,B).views[B].trust,39);
 g=restoreSocialGraph(clone(g),[A,B,C]);assert.ok(ev(g,'gift.refused',530));
 assert.equal(getPair(g,A,B).views[B].trust,39);assert.equal(getPair(g,A,B).views[A].trust,45);
 assert.ok(ev(g,'boundary.open',540,B,A));assert.ok(ev(g,'gift.refused',550));assert.equal(getPair(g,A,B).views[B].trust,39);
 assert.equal(getPair(g,A,C),null);
});
test('LS08C2 agreement requires actual accepted response, retains state after receipt eviction, either person can revoke',()=>{
 let g=init();assert.equal(resolveBranchResponse(g,A,B,'expectation.space',{minutes:500}).accepted,false);
 assert.ok(ev(g,'expectation.space.refused',500));assert.equal(communicationSummary(getPair(g,A,B),A).agreement,false);
 const p=getPair(g,A,B);p.views[B]={friendship:90,trust:90,tension:0};
 const recipient={needs:{energy:90,hunger:90,hygiene:90},mind:{mood:{value:90}}};
 const response=resolveBranchResponse(g,A,B,'expectation.space',{minutes:510,recipient});
 assert.equal(response.accepted,true);assert.ok(ev(g,response.type,510));
 for(let i=0;i<40;i++)assert.ok(ev(g,'talk',520+i));
 g=restoreSocialGraph(clone(g),[A,B,C]);assert.equal(communicationSummary(getPair(g,A,B),A).agreement,true);
 assert.equal(availableSocialActions(g,B,A,600).find(x=>x.id==='expectation.release').enabled,true);
 assert.ok(ev(g,'expectation.release',600,B,A));assert.equal(communicationSummary(getPair(g,A,B),A).agreement,false);
 assert.equal(ev(g,'expectation.release',601),null);
});
test('LS08C2 native legacy branch communicates own boundary with no affinity reward; addressed route supports identical actions',()=>{
 let r=newHousehold();setHouseholdAutonomy(r,false);r.paused=false;
 const before=r.relationship.affinity;
 assert.ok(startBranchSocial(r,'alex',{x:-.2,z:1.85},'boundary.space'));assert.ok(arriveSocial(r));assert.ok(tickSocial(r,20));
 assert.equal(r.relationship.affinity,before);
 assert.equal(communicationSummary(getPair(r.socialGraph,'alex','mira'),'mira').peerSpace,true);
 r=loadHousehold(clone(r));assert.equal(communicationSummary(getPair(r.socialGraph,'alex','mira'),'alex').ownSpace,true);
 for(const id of ['boundary.space','boundary.open','expectation.space','expectation.release'])assert.ok(ADDRESSED_BRANCHES.includes(id));
});
test('LS08C2 invalid restored communication entries discarded, no fabricated trust changes',()=>{
 const g=init(),p=getPair(g,A,B);p.lastAt=500;p.communication={space:{[B]:{at:900,seq:1},[C]:{at:480,seq:1}},agreement:{at:480,seq:999,proposedBy:A}};
 const h=restoreSocialGraph(clone(g),[A,B,C]);assert.deepEqual(communicationSummary(getPair(h,A,B),A),{ownSpace:false,peerSpace:false,agreement:false});assert.equal(getPair(h,A,B).views[A].trust,45);
});