import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {seatPhase,nativeSeatContact,SEAT_CLIPS,supportCandidates,floorSupportCandidates,HOLD_SAMPLES} from '../src/a5-seat-contract.mjs';
const seat={contact:{x:1,y:.6,z:2},front:{x:1,y:.6,z:3},floorY:0,yaw:90};
test('real game elapsed selects sit, hold, rise; no visual clock',()=>{
 assert.deepEqual(seatPhase(0,42),{clip:SEAT_CLIPS.sit,fraction:0,weight:0});
 assert.deepEqual(seatPhase(3,42),{clip:SEAT_CLIPS.hold,fraction:.5,weight:1});
 assert.deepEqual(seatPhase(40.5,42),{clip:SEAT_CLIPS.rise,fraction:.5,weight:.5});
 assert.equal(seatPhase(42,42).weight,0);for(const x of [-1,43,NaN])assert.equal(seatPhase(x,42),null);
});
test('native using action and real furniture only; no simulation mutation',()=>{
 const a={id:'seat',phase:'using',elapsed:10,targetInstanceId:'shop-chair-1'},before=JSON.stringify(a);let target=null;
 assert.deepEqual(nativeSeatContact(a,id=>{target=id;return seat},()=>42),{targetId:a.targetInstanceId,seat,elapsed:10,duration:42});
 assert.equal(target,a.targetInstanceId);assert.equal(JSON.stringify(a),before);
 for(const patch of [{phase:'walking'},{id:'bed'},{targetInstanceId:null},{elapsed:NaN}])assert.equal(nativeSeatContact({...a,...patch},()=>seat,()=>42),null);
 assert.equal(nativeSeatContact(a,()=>null,()=>42),null);
});
test('G2 support envelope remains bounded',()=>{
 for(const span of [-.1,0,.2,.3,.9]){const {limit,candidates}=supportCandidates(span);assert.equal(candidates[0],0);assert.ok(limit<=.12&&candidates.every(x=>x<=limit+1e-8));}
 assert.ok(supportCandidates(.3).candidates.some(x=>Math.abs(x-.06)<1e-8));
});

test('world integration feeds native action, furniture and game duration to the renderer',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(source,/import\s*\{nativeSeatContact\}\s*from\s*['"]\.\/a5-seat-contract\.mjs['"]/);
 assert.match(source,/import\(['"]\.\.\/a5-preview\/world-runtime-f2\.mjs['"]\)/);
 assert.match(source,/a5World\.update\(id,node,pose,getActor\(game,id\),game\.population\?\.residentsById\[id\]\?\.appearance,game\.paused,dt,nativeSeatContact\(getActor\(game,id\)\?\.action,makeSofaSeat,id=>ACTIONS\[id\]\?\.duration\)\)/);
});

test('reachable floor intersection retains physical front and reach limits',()=>{
 const s={front:{x:0,y:.5,z:0},yaw:0},hip={x:0,y:.6,z:-.15},ankle={x:.4,y:.1,z:.2},stock={x:.5,y:.1,z:.09},reach=.62;
 const goals=floorSupportCandidates({hip,ankle,stock,seat:s,reach});
 assert.ok(goals.length>=3);assert.ok(goals.slice(2).every(t=>t.z>=.09-1e-8&&Math.hypot(t.x-hip.x,t.y-hip.y,t.z-hip.z)<=reach+1e-8));
 assert.equal(floorSupportCandidates({hip,ankle,stock,seat:s,reach:.2}).length,2);
 const rotated=floorSupportCandidates({hip:{x:-.15,y:.6,z:0},ankle:{x:.2,y:.1,z:-.4},stock:{x:.09,y:.1,z:-.5},seat:{...s,yaw:90},reach});
 assert.ok(rotated.slice(2).every(t=>t.x>=.09-1e-8));
 assert.equal(HOLD_SAMPLES[0].clip,SEAT_CLIPS.hold);assert.equal(HOLD_SAMPLES[0].fraction,.5);assert.ok(HOLD_SAMPLES.every(s=>s.fraction>0&&s.fraction<1));
});
