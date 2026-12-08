import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Vec3,Quat} from 'playcanvas';
import {FURNITURE_CATALOG,rotateLocal} from '../src/furniture-catalog.js';
import {meshyFurnitureSpec,meshyFurnitureUrl,meshyFurnitureFit} from '../src/meshy-furniture-policy.js';
import {furnitureOverlayPose} from '../src/meshy-furniture-visual.js';
import {tvScreenFrame} from '../src/tv-interaction.js';
import {canShowMeshy} from '../src/meshy-visual-policy.js';
import {canShowMiraMeshy} from '../src/meshy-mira-policy.js';
test('real legacy skins remain admitted in standing and seated TV, with readiness and privacy guards',()=>{
 for(const canShow of [canShowMeshy,canShowMiraMeshy]){
  const tv={preferred:true,ready:true,actionId:'tv',sofaReady:true};
  assert.equal(canShow(tv),true);assert.equal(canShow({...tv,sofaBusy:true}),true);
  for(const guard of [{ready:false},{preferred:false},{showerBusy:true},{bedBusy:true},{fridgeBusy:true},{toiletBusy:true}])assert.equal(canShow({...tv,...guard}),false);
 }
 assert.equal(canShowMiraMeshy({preferred:true,ready:true,actionId:'tv',sofaBusy:true,sofaReady:false}),false);
});
test('TV qualification retains exact single-mesh original and canonical interaction geometry',()=>{
 const b=readFileSync(meshyFurnitureUrl('legacy.tv')),spec=meshyFurnitureSpec('legacy.tv');
 assert.equal(b.length,452836);assert.equal(createHash('sha256').update(b).digest('hex'),'8a834c7370db07ad88720a1cde69da58da59a4c63868c8596e1198ae55b44b6f');
 assert.equal(spec.bytes,b.length);const d=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
 assert.equal(d.nodes.length,1);assert.equal(d.meshes[0].primitives.length,1);assert.equal(d.accessors[d.meshes[0].primitives[0].indices].count/3,3891);
 const fit=meshyFurnitureFit('legacy.tv'),pose=furnitureOverlayPose('legacy.tv',fit,'tv-screen');
 for(const yaw of [0,90,180,270]){
  const normal=new Quat().setFromEulerAngles(0,pose.yaw-yaw,0).transformVector(new Vec3(0,0,1));
  const viewer=rotateLocal(FURNITURE_CATALOG.tv.approach.x,FURNITURE_CATALOG.tv.approach.z,yaw);
  assert.ok(normal.dot(new Vec3(viewer.x,0,viewer.z).normalize())>.999999,'actual visible face must point to native approach');
  assert.ok(normal.clone().mulScalar(-1).dot(new Vec3(viewer.x,0,viewer.z))<0,'reversed face negative');
 }
});
test('last watcher exit powers down own screen while independent native viewer stays on',()=>{
 const a={action:{id:'tv',phase:'using',targetInstanceId:'shop-tv-1'}},b={action:{id:'tv',phase:'using',targetInstanceId:'shop-tv-2'}};
 assert.ok(tvScreenFrame([a,b],'shop-tv-1').on);a.action=null;
 assert.equal(tvScreenFrame([a,b],'shop-tv-1').on,false);assert.equal(tvScreenFrame([a,b],'shop-tv-2').on,true);
 b.action.phase='walking';assert.equal(tvScreenFrame([a,b],'shop-tv-2').on,false);
});
