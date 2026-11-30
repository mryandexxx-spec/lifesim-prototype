import test from 'node:test';
import assert from 'node:assert/strict';
import {newSocialGraph,markAcquainted,getPair,applySocialEvent,restoreSocialGraph} from '../src/social-graph.js';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {startSocial,arriveSocial,tickSocial} from '../src/relationships.js';
const A='resident_a',B='resident_b',C='resident_c';
const clone=x=>JSON.parse(JSON.stringify(x));
const graph=()=>{const g=newSocialGraph([A,B,C]);markAcquainted(g,A,B,480);return g;};
const event=(g,type,at,token)=>applySocialEvent(g,{actorId:A,targetId:B,type,at,token});
const trust=g=>[A,B].map(id=>getPair(g,A,B).views[id].trust);
test('LS08 ordinary refusals do not change trust or count as hostility',()=>{
 const g=graph();
 for(const [i,t] of ['gift.refused','leisure.refused','friend.confide.refused','acquaint.chat.refused','rival.truce.refused'].entries())assert.ok(event(g,t,500+i));
 assert.deepEqual(trust(g),[45,45]);assert.equal(getPair(g,A,B).counts.negative,0);
 assert.equal(getPair(g,A,C),null);
});
test('LS08 trust is bounded per category/day, survives eviction/reload, no retroactive replay',()=>{
 let g=graph();
 for(let i=0;i<50;i++)assert.ok(event(g,'gift.accepted',500+i,'gift'+i));
 assert.deepEqual(trust(g),[49,49]);
 for(let i=0;i<40;i++)assert.ok(event(g,'gift.refused',600+i,'refuse'+i));
 g=restoreSocialGraph(clone(g),[A,B,C]);
 assert.ok(event(g,'gift.accepted',700));assert.deepEqual(trust(g),[49,49]);
 assert.ok(event(g,'talk',701));assert.ok(event(g,'conversation.talk',702));
 assert.deepEqual(trust(g),[52,52]);
 assert.ok(event(g,'gift.accepted',1500));assert.deepEqual(trust(g),[56,56]);
});
test('LS08 actual insult produces directed trust loss; wound moderates recovery',()=>{
 const g=graph();assert.ok(event(g,'argue',500));assert.deepEqual(trust(g),[40,36]);
 assert.ok(event(g,'gift.accepted',501));assert.deepEqual(trust(g),[44,38]);
 assert.ok(event(g,'gift.accepted',502));assert.deepEqual(trust(g),[44,38]);
});
test('LS08 legacy native completion and canonical view remain synchronized on repeat and restore',()=>{
 let r=newHousehold();setHouseholdAutonomy(r,false);r.paused=false;
 const run=()=>{assert.ok(startSocial(r,'talk','alex',{x:-.2,z:1.85}));assert.ok(arriveSocial(r));assert.ok(tickSocial(r,100));};
 const check=()=>['alex','mira'].map(id=>{assert.equal(r.relationship.views[id].trust,getPair(r.socialGraph,'alex','mira').views[id].trust);return r.relationship.views[id].trust;});
 run();const first=check();r.minutes+=180;r.otherSim.minutes=r.minutes;
 r=loadHousehold(clone(r));setHouseholdAutonomy(r,false);r.paused=false;
 run();assert.deepEqual(check(),first);
});
test('LS08 old or malformed optional credits do not rewrite existing trust',()=>{
 const g=graph();const p=getPair(g,A,B);p.views[A].trust=73;p.trustCredit={conversation:999,forged:0};p.lastAt=480;
 const next=restoreSocialGraph(clone(g),[A,B,C]);
 assert.deepEqual(trust(next),[73,45]);assert.equal(getPair(next,A,B).trustCredit,undefined);
});
