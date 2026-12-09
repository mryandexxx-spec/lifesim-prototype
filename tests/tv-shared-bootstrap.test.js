import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newHousehold,getActor} from '../src/household.js';
import {planSharedTv,restoredSharedTvSeat,sharedTvStandingPose} from '../src/tv-together.js';
import {startSharedSocial,arriveSocial} from '../src/relationships.js';
import {restoredTvSeat} from '../src/tv-seating.js';
function shared(){const r=newHousehold(),p=planSharedTv(r,'alex','home-tv-1');assert.ok(startSharedSocial(r,'alex',p.places.alex,'leisure','tv',false,p));for(const id of ['alex','mira'])getActor(r,id).position={x:p.places[id].x,z:p.places[id].z};assert.ok(arriveSocial(r));r.paused=true;return r;}
test('actual paused shared TV bootstrap starts the occupied legacy seat at progress one',()=>{
 const game=shared(),id=Object.entries(game.socialAction.shared.tvPlan.places).find(([,p])=>p.seatId)[0];
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8'),body=source.match(/const initialLegacySofaState=id=>\{([\s\S]*?)\n  \};/)?.[1];assert.ok(body);
 const state=vm.runInNewContext('(id=>{'+body+'})',{restoredTvSeat,restoredSharedTvSeat,game,getActor,createSofaTransition:()=>({progress:0})})(id);
 assert.equal(state.progress,1);
});

test('shared bootstrap projection rejects walking, absent consent, missing/stored furniture and standing peer; never writes',()=>{
 const r=shared(),plan=r.socialAction.shared.tvPlan,seat=Object.keys(plan.places).find(id=>plan.places[id].seatId),stand=Object.keys(plan.places).find(id=>!plan.places[id].seatId),before=JSON.stringify(r);
 assert.equal(restoredSharedTvSeat(r,seat).progress,1);assert.equal(restoredSharedTvSeat(r,stand),null);assert.equal(restoredSharedTvSeat(r,'unknown'),null);assert.equal(JSON.stringify(r),before);
 for(const change of [q=>q.socialAction.phase='walking',q=>q.socialAction.shared.tvConsent=false,q=>q.world.furniture.instances.find(i=>i.instanceId===plan.tvId).location='storage',q=>q.world.furniture.instances.find(i=>i.instanceId===plan.places[seat].seatId).location='storage']){const q=structuredClone(r);change(q);assert.equal(restoredSharedTvSeat(q,seat),null);}
});

test('actual legacy bootstrap and CAS adapter face the selected TV for a shared standing watcher',()=>{
 const game=shared(),id=Object.keys(game.socialAction.shared.tvPlan.places).find(id=>!game.socialAction.shared.tvPlan.places[id].seatId),before=JSON.stringify(game),source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const body=source.match(/const legacyRigPose=id=>\{([\s\S]*?)\n  \};\n  const display=/)?.[1];assert.ok(body);
 const context={restoredTvSeat,restoredSharedTvSeat,sharedTvStandingPose,game,getActor};
 const pose=vm.runInNewContext('(id=>{'+body+'})',context)(id);
 assert.equal(pose.yaw,90);assert.equal(pose.x,game.socialAction.shared.tvPlan.places[id].x);
 const adapter=source.match(/let motion=a5WorldMotion\(game,id,actor\);([\s\S]*?)\n      if\(motion&&storageGraspProfile/)?.[1];assert.ok(adapter);
 const motion=vm.runInNewContext('(id=>{let motion={yaw:-90};'+adapter+';return motion})',{...context,A5_MOTION_CLIPS:{idle:'idle'}})(id);
 assert.equal(motion.yaw,90);assert.equal(JSON.stringify(game),before);
 const occupied=Object.keys(game.socialAction.shared.tvPlan.places).find(id=>game.socialAction.shared.tvPlan.places[id].seatId);assert.equal(sharedTvStandingPose(game,occupied),null);
 game.socialAction.shared.tvConsent=false;assert.equal(sharedTvStandingPose(game,id),null);
});
