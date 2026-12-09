import test from 'node:test';
import assert from 'node:assert/strict';
import {crowdFixture,advanceCrowdFixture} from './furniture-crowd-fixture.mjs';
import {getActor} from '../src/household.js';
for(const moves of [false,true])test('current native counterpart of historical crowd: blocker '+(moves?'walks away':'stays'),()=>{
 const f=crowdFixture(moves),positions=Object.fromEntries(f.ids.map(id=>[id,{...getActor(f.root,id).position}]));
 const result=advanceCrowdFixture(f);assert.ok(result.walking);assert.ok(result.using,'current independent native dispatcher must reach using within90 game minutes');assert.equal(result.root.socialAction,null);assert.equal(result.root.additionalSocial.initiator,'mira');assert.equal(result.root.additionalSocial.partner,'alex');
 assert.equal(f.negative.reason,'checkpoint-invalid-mind-wish');assert.equal(f.negative.writes,0);
 const blocker=getActor(result.root,'resident_4').position;
 if(moves)assert.ok(Math.hypot(blocker.x-positions.resident_4.x,blocker.z-positions.resident_4.z)>.5);
 else assert.deepEqual(blocker,positions.resident_4,'stationary counterexample participant must not be relocated');
 assert.deepEqual(getActor(result.root,'resident_3').position,positions.resident_3);assert.equal(result.root.additionalSocial.elapsed,0,'arrival is not a completion reward');
 console.log('CURRENT_CROWD_NATIVE',JSON.stringify({moves,steps:result.steps,minutes:result.root.minutes,normalizationPaths:f.normalizationPaths,blocked:f.negative}));
});
