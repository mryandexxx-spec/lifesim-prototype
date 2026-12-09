import {residentAtHome} from '../src/city/spatial-context.js';
import {residentRenderPoint} from '../src/resident-hud.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Quat,Vec3} from 'playcanvas';
import {FURNITURE_CATALOG,rotateLocal} from '../src/furniture-catalog.js';
import {furnitureOverlayPose} from '../src/meshy-furniture-visual.js';
import {meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureSpec} from '../src/meshy-furniture-policy.js';
import vm from 'node:vm';
import * as pc from 'playcanvas';
import {newHousehold,getActor} from '../src/household.js';
import {easelPaintingPose} from '../src/painting-visual.js';
import {createMeshyPaintingController} from '../src/meshy-painting-runtime.js';
test('READY02 existing easel is the exact original single mesh, with actor-side canvas in every saved yaw',()=>{
 const bytes=readFileSync(meshyFurnitureUrl('easel.starter')),spec=meshyFurnitureSpec('easel.starter');
 assert.equal(bytes.length,433324);assert.equal(createHash('sha256').update(bytes).digest('hex'),'c7bfcbbb3c66602dcf0a02ae8b3f98a512cddce587faf2a70ea39dd831a273a4');assert.equal(spec.bytes,bytes.length);
 const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));assert.equal(doc.nodes.length,1);assert.equal(doc.meshes[0].primitives.length,1);assert.equal(doc.accessors[doc.meshes[0].primitives[0].indices].count/3,4357);
 const pose=furnitureOverlayPose('easel.starter',meshyFurnitureFit('easel.starter'),'paint-canvas');
 for(const yaw of [0,90,180,270]){
  const normal=new Quat().setFromEulerAngles(0,pose.yaw-yaw,0).transformVector(new Vec3(0,0,-1)),a=rotateLocal(FURNITURE_CATALOG.easel.approach.x,FURNITURE_CATALOG.easel.approach.z,yaw);
  assert.ok(normal.dot(new Vec3(a.x,0,a.z).normalize())>.999999);assert.ok(normal.clone().mulScalar(-1).dot(new Vec3(a.x,0,a.z))<0,'reversed-face negative');
 }
 assert.equal(furnitureOverlayPose('easel.starter',meshyFurnitureFit('easel.starter'),'tv-screen'),null);
});
test('READY02 real legacy bootstrap restores using painter facing without changing a paused save',()=>{
 const game=newHousehold();game.paused=true;const item={instanceId:'shop-easel-1',itemDefinitionId:'easel.starter',prefabId:'easel',location:'home',x:8,z:0,yaw:90};game.world.furniture.instances.push(item);
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8'),body=source.match(/const legacyRigPose=id=>\{([\s\S]*?)\n  \};\n  const display=/)?.[1];assert.ok(body);
 const context={game,getActor,residentAtHome,residentRenderPoint,easelPaintingPose,restoredTvSeat:()=>null,restoredSharedTvSeat:()=>null,sharedTvStandingPose:()=>null,sceneActor:id=>getActor(game,id),poolSwimVisualFrame:()=>null,kitchenMotionFrame:()=>null,nativeStandingKitchenPrefab:()=>null,lotActorHeight:()=>0};
 const project=vm.runInNewContext('(id=>{'+body+'})',context);
 for(const id of ['alex','mira']){
  const a=getActor(game,id);a.position={x:9,z:0};a.action={id:'paint',phase:'using',elapsed:9,targetInstanceId:item.instanceId};const before=JSON.stringify(game),p=project(id);
  assert.ok(Math.abs(p.yaw+90)<.0001);assert.equal(JSON.stringify(game),before);
  for(const patch of [{phase:'walking'},{id:'tv'},{targetInstanceId:'missing'}]){a.action={id:'paint',phase:'using',elapsed:9,targetInstanceId:item.instanceId,...patch};assert.equal(project(id).yaw,0);}
  a.action=null;
 }
});
test('READY02 cold paused controller builds one finite hand-held brush and freezes it until resume',()=>{
 // Real PlayCanvas transforms/quaternions, with a renderless component shim.
 class Entity extends pc.Entity{addComponent(type,data){if(type==='render')this.render={...data};else super.addComponent(type,data);}}
 const avatar=new Entity('avatar'),model=new Entity('model');avatar.addChild(model);
 const upper=new Entity('mixamorig:RightArm'),fore=new Entity('mixamorig:RightForeArm'),hand=new Entity('mixamorig:RightHand'),neck=new Entity('mixamorig:Neck');model.addChild(upper);upper.addChild(fore);fore.addChild(hand);model.addChild(neck);upper.setLocalPosition(-.15,1.5,0);fore.setLocalPosition(-.3,0,0);hand.setLocalPosition(-.3,0,0);
 const controller=createMeshyPaintingController({pc:{...pc,Entity},model,avatar});assert.equal(controller.ready,true);
 const frame={phase:'using',elapsed:8};controller.setFrame(frame,true);assert.equal(controller.apply(),true,'a fresh paused controller needs an owned pose');
 const brush=avatar.findByName('H5a hand-held wooden brush');assert.equal(brush._enabled,true);assert.ok(brush.getPosition().distance(hand.getPosition())<1e-6);assert.ok(brush.getPosition().length()>.1);
 const snapshot=()=>[...upper.getLocalRotation().toArray(),...fore.getLocalRotation().toArray(),...brush.getWorldTransform().data];const held=snapshot();for(let i=0;i<8;i++){assert.equal(controller.apply(),false);assert.deepEqual(snapshot(),held);}
 controller.setFrame(null,true);assert.equal(brush._enabled,false);assert.equal(controller.apply(),false);
 controller.setFrame(frame,true);assert.equal(controller.apply(),true,'a later action gets its own paused pose');controller.setFrame({phase:'using',elapsed:8.6},false);assert.equal(controller.apply(),true);assert.notDeepEqual(snapshot(),held);
});
