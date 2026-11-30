import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withPopulation} from './lp-03-d2-fixture.mjs';
import {warmCouple} from './a5-physical-fixture.mjs';
import {getActor,loadHousehold,tickHousehold,furnitureAvailable} from '../src/household.js';
import {queueAddressedSocial,cancelAddressedSocial,restoreAddressedSocial} from '../src/resident-social-runtime.js';
import {getPair} from '../src/social-graph.js';
import {setRomanceBoundary} from '../src/romance.js';
import {physicalPairFrame,physicalSocialView} from '../src/a5-physical-social.mjs';
import {intimacyFrame,validIntimacyPlan} from '../src/romantic-intimacy.js';
import {a5WorldMotion} from '../src/a5-world-motion-policy.mjs';
const a='resident_3',b='resident_4';
const events=(r,type)=>getPair(r.socialGraph,a,b)?.events.filter(e=>e.type===type)||[];
for(const [kind,duration] of [['hug',18],['kiss',16],['evening',30]])test('CAS physical '+kind+' requires actual consent, freezes, reloads and settles once',()=>{
 let r=warmCouple(withPopulation()),id='romance.'+kind;
 assert.ok(queueAddressedSocial(r,a,b,id));assert.equal(physicalPairFrame(r,a),null);
 tickHousehold(r,.1);assert.equal(r.additionalSocial?.consent,true);
 assert.equal(r.additionalSocial.phase,'using');assert.equal(events(r,id).length,0);
 tickHousehold(r,6);
 if(kind!=='evening'){
  assert.equal(a5WorldMotion(r,a,getActor(r,a)).special.kind,kind);
  assert.ok(physicalPairFrame(r,b).frame.active);assert.equal(physicalPairFrame(r,'alex'),null);
 }
 const saved=structuredClone(r);r=loadHousehold(saved);assert.equal(r.additionalSocial?.consent,true);assert.equal(r.additionalSocial?.elapsed,6);
 r.paused=true;tickHousehold(r,3);assert.equal(r.additionalSocial.elapsed,6);r.paused=false;
 tickHousehold(r,duration-6);assert.equal(events(r,id).length,1);assert.equal(r.additionalSocial,null);
 const seq=r.socialGraph.nextSeq;tickHousehold(r,3);assert.equal(r.socialGraph.nextSeq,seq);
 assert.equal(getPair(r.socialGraph,'alex','mira')?.events.length||0,0);
});
test('CAS physical refusal, withdrawal, forged approval and kinship never produce contact credit',()=>{
 const r=warmCouple(withPopulation());getActor(r,b).needs.energy=10;
 assert.ok(queueAddressedSocial(r,a,b,'romance.hug'));tickHousehold(r,.1);
 assert.equal(r.additionalSocial?.consent,false);assert.equal(physicalPairFrame(r,a),null);tickHousehold(r,3);
 assert.equal(events(r,'romance.hug').length,0);assert.equal(events(r,'romance.hug.refused').length,1);
 const q=warmCouple(withPopulation());queueAddressedSocial(q,a,b,'romance.kiss');tickHousehold(q,.1);tickHousehold(q,5);
 assert.equal(restoreAddressedSocial({...q.additionalSocial,consent:'yes'},q),null);
 setRomanceBoundary(q.socialGraph,b,a,'closed');tickHousehold(q,.1);
 assert.equal(q.additionalSocial,null);assert.equal(events(q,'romance.kiss').length,0);
 const c=warmCouple(withPopulation());queueAddressedSocial(c,a,b,'romance.hug');tickHousehold(c,.1);
 assert.ok(cancelAddressedSocial(c,b));tickHousehold(c,30);assert.equal(events(c,'romance.hug').length,0);
});
test('CAS private scene walks both real actors to distinct reserved bed approaches before blackout and survives reload',()=>{
 let r=warmCouple(withPopulation());assert.ok(queueAddressedSocial(r,a,b,'romance.intimacy'));
 tickHousehold(r,.1);assert.equal(r.additionalSocial?.consent,true);assert.equal(r.additionalSocial.phase,'walking');
 assert.ok(validIntimacyPlan(r.world,r.additionalSocial.physicalPlan));
 const bed=r.additionalSocial.physicalPlan.bedId;
 assert.equal(furnitureAvailable(r,'bed','alex',bed),false);
 assert.equal(intimacyFrame(physicalSocialView(r)).active,false);
 // Continuous native routes: no stage teleport or injected renderer pose.
 for(let i=0;i<900&&r.additionalSocial?.phase==='walking';i++)tickHousehold(r,.05);
 assert.equal(r.additionalSocial?.phase,'using');
 assert.equal(intimacyFrame(physicalSocialView(r)).active,true);
 tickHousehold(r,4);r=loadHousehold(structuredClone(r));assert.equal(r.additionalSocial?.phase,'using');
 assert.equal(intimacyFrame(physicalSocialView(r)).active,true);
 tickHousehold(r,26);assert.equal(events(r,'romance.intimacy').length,1);
 assert.equal(furnitureAvailable(r,'bed','alex',bed),true);
});
test('CAS physical runtime is wired to native UI, privacy, furniture editor and resident identity',()=>{
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.ok(game.includes('intimacyFrame(physicalSocialView(game))'));
 assert.ok(game.includes('intimacyBedPlan(game,id,target)'));
 assert.ok(game.includes('game.additionalSocial.physicalPlan.bedId'));
 assert.ok(game.includes("hugFrame:hugFor('alex')"));
 assert.ok(game.includes("hugFrame:hugFor('mira')"));
});
test('ordinary legacy dialogue and shared sessions never enter the physical scene projection',()=>{
 const r=warmCouple(withPopulation());
 for(const session of [{kind:'talk',conversation:{topic:'daily'}},{kind:'talk',shared:{mode:'leisure',choiceId:'games'}},{kind:'talk'}]){
  r.socialAction={initiator:'alex',partner:'mira',phase:'using',elapsed:0,...session};
  assert.equal(physicalPairFrame(r,'alex'),null);assert.equal(physicalPairFrame(r,'mira'),null);
 }
});
