import test from 'node:test';
import assert from 'node:assert/strict';
import {crowdFixture,advanceCrowdFixture} from './furniture-crowd-fixture.mjs';
import {getActor} from '../src/household.js';
import {upgradeIndependentCheckpointForTravel} from '../src/independent-migration-stage.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {outsidePeersClearForHome} from '../src/city/spatial-runtime.js';
for(const spatial of [false,true])for(const moves of [false,true])test('current native counterpart of historical crowd: '+(spatial?'city2':'city1')+' blocker '+(moves?'walks away':'stays'),()=>{
 const f=crowdFixture(moves),positions=Object.fromEntries(f.ids.map(id=>[id,{...getActor(f.root,id).position}]));
 if(spatial){
  const upgraded=upgradeIndependentCheckpointForTravel(f.session.root,createNeighborhoodTopology().spatial);
  assert.ok(upgraded.ok,upgraded.reason);f.session={root:upgraded.root};
 }
 const result=advanceCrowdFixture(f);assert.ok(result.walking);assert.ok(result.using,'current independent native dispatcher must reach using within90 game minutes');assert.equal(result.root.socialAction,null);assert.equal(result.root.additionalSocial.initiator,'mira');assert.equal(result.root.additionalSocial.partner,'alex');
 assert.equal(f.negative.reason,'checkpoint-invalid-mind-wish');assert.equal(f.negative.writes,0);
 const blocker=getActor(result.root,'resident_4').position;
 if(moves)assert.ok(Math.hypot(blocker.x-positions.resident_4.x,blocker.z-positions.resident_4.z)>.5);
 else assert.deepEqual(blocker,positions.resident_4,'stationary counterexample participant must not be relocated');
 assert.deepEqual(getActor(result.root,'resident_3').position,positions.resident_3);assert.equal(result.root.additionalSocial.elapsed,0,'arrival is not a completion reward');
 console.log('CURRENT_CROWD_NATIVE',JSON.stringify({spatial,moves,steps:result.steps,minutes:result.root.minutes,normalizationPaths:f.normalizationPaths,blocked:f.negative}));
});
test('home route projection accepts native seat metadata while retaining finite and outside-peer fences',()=>{
 const f=crowdFixture(false),top=createNeighborhoodTopology(),upgraded=upgradeIndependentCheckpointForTravel(f.session.root,top.spatial);
 assert.ok(upgraded.ok,upgraded.reason);const r=upgraded.root,from=getActor(r,'mira').position;
 const to={x:1.35,z:.52,seatId:'home-sofa-1'},before=JSON.stringify(r);
 assert.equal(outsidePeersClearForHome(r,'mira',from,to),true);
 assert.equal(outsidePeersClearForHome(r,'mira',from,{...to,x:NaN}),false);
 assert.equal(outsidePeersClearForHome(r,'mira',from,{...to,z:Infinity}),false);
 assert.equal(outsidePeersClearForHome(r,'mira',null,to),false);
 assert.equal(JSON.stringify(r),before,'navigation projection is read-only');
 // A resident at the home portal's adjacent street endpoint must still
 // block the same swept segment, even when its destination carries metadata.
 const gate=top.spatial.corridors.find(c=>c.edgeId==='walk-home-out-home-join');
 assert.ok(gate);const blocker=getActor(r,'resident_4');
 blocker.place={kind:'street',edgeId:gate.edgeId,segmentIndex:0};blocker.position={...gate.points[0]};
 const start={x:gate.points[0].x,z:gate.points[0].z-.4};
 assert.equal(outsidePeersClearForHome(r,'mira',start,{...gate.points[0],seatId:null}),false);
});
