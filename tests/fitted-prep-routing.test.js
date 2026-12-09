import {residentAtHome} from '../src/city/spatial-context.js';
import {residentRenderPoint} from '../src/resident-hud.js';
/** B2.3 fitted-prep routing and native hold state; no renderer qualification.
 * Execute the actual overlay/controller functions with controlled render writers.
 * Geometry, skin, grip, reach and browser lifecycle remain under their own gates.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newHousehold,getActor} from '../src/household.js';
import {restoredTvSeat} from '../src/tv-seating.js';
import {easelPaintingPose} from '../src/painting-visual.js';
import {restoredSharedTvSeat,sharedTvStandingPose} from '../src/tv-together.js';
import {activeResidentActor} from '../src/resident-registry.js';
import {furniturePose} from '../src/furniture-transform.js';
import {lotActorHeight} from '../src/lot-surface.js';
import {poolSwimVisualFrame} from '../src/pool-swim-visual.js';
import {hasFittedPrep} from '../src/prep-board-visual.mjs';
import {hasFittedCookware,kitchenMotionFrame,nativeStandingKitchenPrefab} from '../src/a5-kitchen-motion.mjs';

const motion=readFileSync(new URL('../src/a5-kitchen-motion.mjs',import.meta.url),'utf8');
function actualFunction(name,bindings){
 const match=motion.match(new RegExp('^export (function '+name+'\\([^]*?\\n\\})','m'));
 assert.ok(match,'missing actual function '+name);
 return vm.runInNewContext('('+match[1]+')',bindings);
}
const frame=(sku,targetId='prep-a',elapsed=3)=>({kind:'prep',frame:{sku,targetId,elapsed}});

test('fitted prep is limited to the two qualified exact SKUs',()=>{
 for(const sku of ['prep.oak','prep.stone'])assert.equal(hasFittedPrep(sku),true);
 for(const sku of [undefined,null,'','prep','prep.future','prep.stone.extra','PREP.STONE','stove.modern',
  {toString:()=> 'prep.stone'}])assert.equal(hasFittedPrep(sku),false);
});

test('prep frames retain the reserved or directly addressed instance when both fitted SKUs exist',()=>{
 const h=newHousehold(),world=h.world;
 const oak={instanceId:'shop-prep-901',prefabId:'prep',itemDefinitionId:'prep.oak',x:9.2,z:1.5,yaw:0,location:'home'};
 const stone={instanceId:'shop-prep-902',prefabId:'prep',itemDefinitionId:'prep.stone',x:12,z:2.5,yaw:90,location:'home'};
 const stove={instanceId:'shop-stove-903',prefabId:'stove',itemDefinitionId:'stove.copper',x:11.3,z:1.5,yaw:0,location:'home'};
 world.furniture.instances.push(oak,stone,stove);
 const before=JSON.stringify(world),actor={position:{x:8,z:3}};
 for(const selected of [stone,oak]){
  const other=selected===stone?oak:stone;
  actor.action={id:'cook',phase:'using',elapsed:3,cookStage:'preparing',targetInstanceId:stove.instanceId,prepInstanceId:selected.instanceId};
  let state=kitchenMotionFrame(world,actor);
  assert.equal(state.kind,'prep');assert.equal(state.frame.targetId,selected.instanceId);assert.equal(state.frame.sku,selected.itemDefinitionId);
  assert.equal(hasFittedPrep(state.frame.sku),true);
  actor.action={id:'prep',phase:'using',elapsed:3,targetInstanceId:selected.instanceId,prepInstanceId:other.instanceId};
  state=kitchenMotionFrame(world,actor);
  assert.equal(state.kind,'prep');assert.equal(state.frame.targetId,selected.instanceId);assert.equal(state.frame.sku,selected.itemDefinitionId);
 }
 actor.action={id:'cook',phase:'using',elapsed:3,cookStage:'cooking',targetInstanceId:stove.instanceId,prepInstanceId:stone.instanceId};
 const cooking=kitchenMotionFrame(world,actor);
 assert.equal(cooking.kind,'cook');assert.equal(cooking.frame.targetId,stove.instanceId);assert.equal(cooking.frame.sku,'stove.copper');
 actor.action.phase='walking';assert.equal(kitchenMotionFrame(world,actor),null);
 assert.equal(JSON.stringify(world),before,'presentation must not mutate furniture or native state');
});

// Execute the actual cold/reset presentation seam with real domain lookups.
// Pose numbers and the paused easing function come from game.js; no renderer
// or duplicate restoration branch is substituted by this fixture.
const gameSource=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
const actorPoseSource=gameSource.match(/const ACTOR_POSES = \{([^]*?)\n  \};/);
assert.ok(actorPoseSource,'missing actual actor pose table');
const actorPoses=Object.fromEntries(['prep','cook','wash'].map(kind=>{
 const match=actorPoseSource[1].match(new RegExp('^    '+kind+':\\s*(\\{[^}\\n]*\\})','m'));
 assert.ok(match,'missing actual '+kind+' pose');
 return [kind,{...vm.runInNewContext('('+match[1]+')')}];
}));
const legacyPoseSource=gameSource.match(/^  const legacyRigPose=(id=>\{[^]*?\n  \});/m);
assert.ok(legacyPoseSource,'missing actual legacy presentation initializer');
const angleSource=gameSource.match(/^  const approachAngle=(.+);$/m);
assert.ok(angleSource,'missing actual presentation angle easing');
const pausedAngle=vm.runInNewContext('('+angleSource[1]+')');
function actualLegacyRigPose(game){
 return vm.runInNewContext('('+legacyPoseSource[1]+')',{
  game,getActor,residentAtHome,residentRenderPoint,restoredTvSeat,restoredSharedTvSeat,sharedTvStandingPose,easelPaintingPose,
  sceneActor:id=>activeResidentActor(game,id),poolSwimVisualFrame,
  kitchenMotionFrame,hasFittedPrep,hasFittedCookware,nativeStandingKitchenPrefab,furniturePose,
  ACTOR_POSES:actorPoses,lotActorHeight
 });
}
function restorationHousehold(sku='prep.stone',yaw=180){
 const game=newHousehold();game.paused=true;
 const decoy={instanceId:'shop-prep-decoy',prefabId:'prep',itemDefinitionId:sku==='prep.stone'?'prep.oak':'prep.stone',
  x:-3,z:2,yaw:90,location:'home'};
 const prep={instanceId:'shop-prep-selected',prefabId:'prep',itemDefinitionId:sku,x:9.2,z:1.5,yaw,location:'home'};
 const stove={instanceId:'shop-stove-selected',prefabId:'stove',itemDefinitionId:'stove.copper',x:11.3,z:1.5,yaw:0,location:'home'};
 game.world.furniture.instances.push(decoy,prep,stove);
 return {game,decoy,prep,stove};
}

for(const sku of ['prep.oak','prep.stone'])test(sku+': actual native initializer restores paused direct and reserved prep before zero-dt easing',()=>{
 for(const who of ['alex','mira'])for(const yaw of [0,90,180,270])for(const reserved of [false,true]){
  const {game,decoy,prep,stove}=restorationHousehold(sku,yaw),actor=activeResidentActor(game,who);
  const expected=furniturePose(game.world,'prep',actorPoses.prep,prep.instanceId);
  assert.ok(expected);actor.position={x:expected.x,z:expected.z};
  actor.action=reserved?{id:'cook',phase:'using',elapsed:3,cookStage:'preparing',targetInstanceId:stove.instanceId,prepInstanceId:prep.instanceId}:
   {id:'prep',phase:'using',elapsed:3,targetInstanceId:prep.instanceId,prepInstanceId:decoy.instanceId};
  // A fresh object realm represents a loaded save, with no previous display
  // heading or held render state available to seed the new native avatar.
  const saved=JSON.stringify(game),loaded=JSON.parse(saved),restore=actualLegacyRigPose(loaded);
  const inputActor=activeResidentActor(loaded,who),kitchen=kitchenMotionFrame(loaded.world,inputActor);
  assert.equal(kitchen.kind,'prep');assert.equal(kitchen.frame.targetId,prep.instanceId);
  assert.equal(kitchen.frame.sku,sku);
  const initial=restore(who);
  assert.deepEqual({...initial},{...expected,roll:0},who+' must restore the addressed prep pose, not the first prep or the reserved cooker');
  assert.equal(pausedAngle(initial.yaw,expected.yaw,10,0),expected.yaw,'a paused frame must start aligned without waiting for animation time');
  if(yaw!==0)assert.notEqual(initial.yaw,pausedAngle(0,expected.yaw,10,0),'the old zero-heading seed remains wrong forever at dt=0');
  assert.deepEqual({...restore(who)},{...initial},'reset/scene reentry is deterministic');
  assert.equal(JSON.stringify(loaded),saved,'presentation restoration must not mutate saved action, route, position, clock, furniture or queues');
 }
});

test('native initializer leaves walking, unrelated, invalid or unavailable prep targets at the saved actor fallback',()=>{
 const cases=[
  {label:'idle',action:()=>null},
  {label:'walking direct',action:p=>({id:'prep',phase:'walking',elapsed:3,targetInstanceId:p.instanceId})},
  {label:'walking reserved',action:(p,s)=>({id:'cook',phase:'walking',elapsed:3,cookStage:'toPrep',targetInstanceId:s.instanceId,prepInstanceId:p.instanceId})},
  {label:'unrelated action',action:p=>({id:'lamp',phase:'using',elapsed:3,targetInstanceId:p.instanceId})},
  {label:'missing direct',action:()=>({id:'prep',phase:'using',elapsed:3,targetInstanceId:'shop-prep-missing'})},
  {label:'missing reservation',action:(_p,s)=>({id:'cook',phase:'using',elapsed:3,cookStage:'preparing',targetInstanceId:s.instanceId,prepInstanceId:'shop-prep-missing'})},
  {label:'stored target',change:p=>{p.location='storage';},action:p=>({id:'prep',phase:'using',elapsed:3,targetInstanceId:p.instanceId})},
  {label:'unqualified SKU',change:p=>{p.itemDefinitionId='prep.future';},action:p=>({id:'prep',phase:'using',elapsed:3,targetInstanceId:p.instanceId})},
  {label:'wrong prefab target',action:(_p,s)=>({id:'prep',phase:'using',elapsed:3,targetInstanceId:s.instanceId})}
 ];
 for(const who of ['alex','mira'])for(const c of cases){
  const {game,prep,stove}=restorationHousehold(),actor=activeResidentActor(game,who);
  c.change?.(prep);actor.position={x:2.7,z:-1.6};actor.action=c.action(prep,stove);
  const before=JSON.stringify(game),actual=actualLegacyRigPose(game)(who);
  assert.deepEqual({...actual},{...actor.position,y:lotActorHeight(game.world,actor.position),yaw:0,pitch:0,roll:0},c.label);
  assert.equal(JSON.stringify(game),before,c.label+' must not repair or redirect saved state');
 }
 const {game}=restorationHousehold(),before=JSON.stringify(game);
 assert.equal(activeResidentActor(game,'resident-absent'),null);
 assert.deepEqual({...actualLegacyRigPose(game)('resident-absent')},{x:0,y:0,z:0,yaw:0,pitch:0,roll:0});
 assert.equal(JSON.stringify(game),before,'absent actor does not synthesize a resident');
});

test('native prep restoration preserves the existing fitted cooking and swimming initializers',()=>{
 for(const who of ['alex','mira'])for(const sku of ['stove.copper','stove.modern']){
  const {game,prep,stove}=restorationHousehold(),actor=activeResidentActor(game,who);
  stove.itemDefinitionId=sku;stove.yaw=180;
  actor.action={id:'cook',phase:'using',elapsed:3,cookStage:'cooking',targetInstanceId:stove.instanceId,prepInstanceId:prep.instanceId};
  const expected=furniturePose(game.world,'stove',actorPoses.cook,stove.instanceId);
  actor.position={x:expected.x,z:expected.z};
  const before=JSON.stringify(game),kitchen=kitchenMotionFrame(game.world,actor);
  assert.equal(kitchen.kind,'cook');assert.equal(kitchen.frame.sku,sku);
  assert.deepEqual({...actualLegacyRigPose(game)(who)},{...expected,roll:0});
  assert.equal(JSON.stringify(game),before);
 }
 for(const who of ['alex','mira']){
  const {game}=restorationHousehold(),actor=activeResidentActor(game,who);
  game.world.outdoors.pools=[{poolId:'pool-1',cells:[100,101,164,165]}];
  actor.action={id:'swim',stage:'entering',poolId:'pool-1',waterCell:100,dryApproach:{x:-9,z:-9},
   entryWetPath:[100],entryKind:'ladder',elapsed:.4};
  const expected=poolSwimVisualFrame(game.world,actor.action);assert.ok(expected);
  const before=JSON.stringify(game);
  assert.deepEqual({...actualLegacyRigPose(game)(who)},{...expected,roll:0});
  assert.equal(JSON.stringify(game),before);
 }
});

function admissionFixture(){
 const rootQueries=[],modelQueries=[],boards=[],fixtures=new Map();
 const root={findByName(name){rootQueries.push(name);return fixtures.get(name)||null;}};
 function item(id,sku){
  const result={id,parent:root,enabled:true,modelName:'Meshy furniture '+sku,model:{enabled:true},
   findByName(name){modelQueries.push([id,name]);return name===this.modelName?this.model:null;}};
  fixtures.set('F2 purchased / '+id,result);return result;
 }
 class Material{update(){}destroy(){}}
 const pc={Vec3:class{},Quat:class{},Color:class{},StandardMaterial:Material,
  Application:{getApplication:()=>({root})}};
 const create=actualFunction('createKitchenOverlay',{
  hasFittedPrep,hasFittedCookware,nativeStandingKitchenPrefab,chefKnifeAsset:()=>({}),
  beginPrepBoardStroke:fixture=>{boards.push(fixture);return {waiting:true,layout:null};}
 });
 const overlay=create(pc,{wrapper:{}},new Map());
 return {root,rootQueries,modelQueries,boards,fixtures,item,overlay};
}

test('fitted prep admission reads the selected SKU model inside its exact purchased fixture',()=>{
 const f=admissionFixture(),oak=f.item('prep-a','prep.oak'),stone=f.item('prep-b','prep.stone');
 f.item('unrelated-stone','prep.stone');
 for(const [fixture,sku] of [[oak,'prep.oak'],[stone,'prep.stone']]){
  const result=f.overlay.apply(frame(sku,fixture.id));
  assert.equal(result.prop,null,'cold board admission keeps the tool hidden');
  assert.equal(f.boards.at(-1),fixture);
  assert.deepEqual(f.modelQueries.at(-1),[fixture.id,'Meshy furniture '+sku]);
 }
 assert.deepEqual(f.rootQueries,['F2 purchased / prep-a','F2 purchased / prep-b']);
 const admitted=f.boards.length;
 stone.modelName='Meshy furniture prep.oak';
 f.overlay.apply(frame('prep.stone',stone.id));
 assert.equal(f.boards.length,admitted,'another SKU or another fixture cannot satisfy admission');
 stone.modelName='Meshy furniture prep.stone';stone.model.enabled=false;
 f.overlay.apply(frame('prep.stone',stone.id));
 assert.equal(f.boards.length,admitted,'disabled imported model is not admitted');
 stone.parent=null;
 const replacement=f.item('prep-b','prep.stone');
 f.overlay.apply(frame('prep.stone',replacement.id));
 assert.equal(f.boards.at(-1),replacement,'detached fixture cache must be replaced');
 assert.equal(f.rootQueries.at(-1),'F2 purchased / prep-b');
 const replaced=f.boards.length;replacement.enabled=false;
 f.overlay.apply(frame('prep.stone',replacement.id));
 assert.equal(f.boards.length,replaced,'disabled fixture cannot retain admission');
 replacement.parent=null;f.fixtures.delete('F2 purchased / prep-b');
 f.overlay.apply(frame('prep.stone','prep-b'));
 assert.equal(f.boards.length,replaced,'removed instance cannot borrow another stone model');
 f.overlay.destroy();
});

const value=(...data)=>({data,clone(){return value(...this.data);},
 add(other){this.data=this.data.map((v,i)=>v+other.data[i]);return this;},
 distance(other){return Math.hypot(...this.data.map((v,i)=>v-other.data[i]));}});
function node(name,parent={}){
 let position=value(0,0,0),rotation=value(0,0,0,1),scale=value(1,1,1);
 return {name,enabled:true,parent,getLocalPosition:()=>position,setLocalPosition(v){position=v.clone();},
  getPosition(){return this.parent?.toWorld?this.parent.toWorld(position):position.clone();},
  setPosition(v){position=this.parent?.toLocal?this.parent.toLocal(v):v.clone();},
  getLocalRotation:()=>rotation,setLocalRotation(v){rotation=v.clone();},
  getLocalScale:()=>scale,setLocalScale(v){scale=v.clone();}};
}
function actualPrepStance(){
 // Execute the two actual ownership helpers, without importing an engine or
 // replacing their cleanup decisions with a test implementation.
 const source=['releasePrepStance','applyPrepStance'].map(name=>{
  const found=motion.match(new RegExp('^ function '+name+'\\([^]*?\\n }','m'));
  assert.ok(found,'missing actual ownership helper '+name);return found[0];
 }).join('\n');
 return vm.runInNewContext('(function(){let prepStance=null;\n'+source+
  '\nreturn {apply:applyPrepStance,release:releasePrepStance};})()');
}
function parentFrame(){
 return {position:value(0,0,0),yaw:0,
  toWorld(v){const r=this.yaw*Math.PI/180,c=Math.cos(r),s=Math.sin(r),[x,y,z]=v.data;
   return value(this.position.data[0]+c*x+s*z,this.position.data[1]+y,this.position.data[2]-s*x+c*z);},
  toLocal(v){const r=this.yaw*Math.PI/180,c=Math.cos(r),s=Math.sin(r),[x,y,z]=v.data.map((n,i)=>n-this.position.data[i]);
   return value(c*x-s*z,y,s*x+c*z);}
 };
}
function nativeFixture(){
 const avatar=parentFrame(),model=node('native model',avatar),bones=new Map(),prop=node('knife',avatar),events=[];
 const owned=actualPrepStance(),base=value(0,.03,0);
 model.setLocalPosition(base);prop.enabled=false;
 for(const name of ['LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','Head','Hips','Spine','RightHandIndex1'])
  bones.set('mixamorig:'+name,node(name,model));
 model.findByName=name=>bones.get(name)||null;
 let solves=0,admitted=true,cookProps=0,cookStance=0;
 let fixture={parent:{}},imported={parent:fixture};
 const target=elapsed=>value(5+elapsed*.01,1.05,7);
 const overlay={gripBones:[bones.get('mixamorig:RightHandIndex1')],
  apply(s){
   this.clear();
   events.push(['solve',s.frame.sku,s.frame.targetId,s.frame.elapsed,
    model.getPosition().data.slice(),avatar.yaw]);solves++;
   if(!admitted){prop.enabled=false;return {prop:null};}
   if(s.kind==='prep')owned.apply(model,fixture,value(0,0,.30));
   else model.setLocalPosition(value(0,.03,.12));
   [...bones.values()].forEach((bone,i)=>bone.setLocalRotation(value(solves,i,0,1)));
   // The controlled solve writes a fixed world-space tool target. A later
   // avatar writer would move it, reproducing the ordering risk independently
   // of the production solver, geometry or thresholds.
   prop.setPosition(target(s.frame.elapsed));prop.setLocalRotation(value(solves,0,0,1));prop.enabled=true;
   return {prop,cookingReady:s.kind==='cook'};
  },clear(){owned.release();prop.enabled=false;events.push(['clear']);},destroy(){this.clear();events.push(['destroy']);},
  refreshCookProps(){cookProps++;},restoreCookStance(){cookStance++;},
  prepHoldIdentity(){return fixture.parent&&imported.parent===fixture?
   {fixture,fixtureParent:fixture.parent,model:imported,modelParent:imported.parent}:null;},
  washHoldIdentity(){return this.prepHoldIdentity();}
 };
 const create=actualFunction('createNativeKitchenMotion',{
  hasFittedPrep,hasFittedCookware,nativeStandingKitchenPrefab,createKitchenOverlay:(_pc,actor)=>{
   assert.equal(actor.prepVisualRoot,model);assert.equal(actor.wrapper,avatar);return overlay;
  }
 });
 const controller=create({},model,avatar);assert.equal(controller.ready,true);
 function lateBase(position=avatar.position,yaw=avatar.yaw){
  avatar.position=position.clone();avatar.yaw=yaw;model.setLocalPosition(base);
  events.push(['late-base',position.data.slice(),yaw]);
 }
 function stomp(){
  lateBase();
  for(const bone of bones.values())bone.setLocalRotation(value(0,0,0,1));
  prop.setLocalPosition(value(0,0,0));prop.setLocalRotation(value(0,0,0,1));prop.enabled=false;
 }
 const snapshot=()=>JSON.stringify([model.getLocalPosition().data,
  [...bones.values()].filter(b=>!['Head','Hips'].includes(b.name)).map(b=>b.getLocalRotation().data),
  prop.getLocalPosition().data,prop.getLocalRotation().data,prop.enabled]);
 return {controller,model,avatar,prop,events,stomp,lateBase,snapshot,target,base,solves:()=>solves,
  cookCalls:()=>({props:cookProps,stance:cookStance}),admit:next=>{admitted=next;},
  replaceFixture(){fixture.parent=null;fixture={parent:{}};imported={parent:fixture};},
  replaceImported(){imported.parent=null;imported={parent:fixture};}};
}

const yawRotation=degrees=>value(0,Math.sin(degrees*Math.PI/360),0,Math.cos(degrees*Math.PI/360));
function hierarchyNode(name,parent,position=value(0,0,0)){
 const n=node(name,parent);n.setLocalPosition(position);
 // Independent affine oracle for the controlled render hierarchy. The actual
 // controller owns capture/restore; this only observes resulting world points.
 n.toWorld=v=>{
  const q=n.getLocalRotation().data,size=n.getLocalScale().data,p=n.getLocalPosition().data;
  const xyz=v.data.map((x,i)=>x*size[i]),u=q.slice(0,3),w=q[3],uu=u.reduce((s,x)=>s+x*x,0),norm=uu+w*w;
  const dot=u.reduce((s,x,i)=>s+x*xyz[i],0),cross=[u[1]*xyz[2]-u[2]*xyz[1],u[2]*xyz[0]-u[0]*xyz[2],u[0]*xyz[1]-u[1]*xyz[0]];
  const transformed=value(...xyz.map((x,i)=>p[i]+(2*dot*u[i]+(w*w-uu)*x+2*w*cross[i])/norm));
  return n.parent?.toWorld?n.parent.toWorld(transformed):transformed;
 };
 return n;
}
function nativeHierarchyFixture(){
 const avatar=parentFrame();avatar.position=value(8,0,-2);avatar.yaw=137;
 const base=value(0,.03,0),model=hierarchyNode('native model',avatar,base),bones=new Map();
 const add=(name,parent,position)=>{const n=hierarchyNode('mixamorig:'+name,parent,position);bones.set(n.name,n);return n;};
 const armature=hierarchyNode('SmartRigArmature',model),hips=add('Hips',armature,value(0,1,0));
 const spine=add('Spine',hips,value(0,.15,.02)),spine1=add('Spine1',spine,value(0,.10,.02)),spine2=add('Spine2',spine1,value(0,.10,.01));
 add('Head',spine2,value(0,.25,0));
 const shoulders={};
 for(const [side,sign] of [['Right',1],['Left',-1]]){
  const shoulder=add(side+'Shoulder',spine2,value(sign*.18,.10,0));shoulders[side]=shoulder;
  const arm=add(side+'Arm',shoulder,value(sign*.10,0,0));
  const fore=add(side+'ForeArm',arm,value(sign*.20,-.12,.05));
  const hand=add(side+'Hand',fore,value(sign*.15,-.10,.04));
  add(side+'HandIndex1',hand,value(0,0,.04));
 }
 const unrelated=add('RightFoot',hips,value(.12,-1,.1));
 model.findByName=name=>bones.get(name)||null;
 const hand=bones.get('mixamorig:RightHand'),prop=node('knife',avatar),owned=actualPrepStance();prop.enabled=false;
 const fixture={parent:{}},imported={parent:fixture};let solves=0;
 const overlay={gripBones:[bones.get('mixamorig:RightHandIndex1')],
  apply(s){
   this.clear();solves++;
   if(s.kind==='prep')owned.apply(model,fixture,value(0,0,.30));
   else model.setLocalPosition(value(0,.03,.12));
   bones.get('mixamorig:RightArm').setLocalRotation(yawRotation(24+s.frame.elapsed));
   bones.get('mixamorig:LeftArm').setLocalRotation(yawRotation(-18-s.frame.elapsed));
   prop.setPosition(hand.getPosition());prop.setLocalRotation(yawRotation(32));prop.enabled=true;
   return {prop,cookingReady:s.kind==='cook'};
  },clear(){owned.release();prop.enabled=false;},destroy(){this.clear();},
  refreshCookProps(){},restoreCookStance(){},
  prepHoldIdentity(){return {fixture,fixtureParent:fixture.parent,model:imported,modelParent:fixture};},
  washHoldIdentity(){return this.prepHoldIdentity();}
 };
 const create=actualFunction('createNativeKitchenMotion',{hasFittedPrep,hasFittedCookware,nativeStandingKitchenPrefab,createKitchenOverlay:()=>overlay});
 const controller=create({},model,avatar);assert.equal(controller.ready,true);
 const heldNodes=[armature,hips,spine,spine1,spine2,shoulders.Right,shoulders.Left,
  ...['Right','Left'].flatMap(side=>['Arm','ForeArm','Hand'].map(part=>bones.get('mixamorig:'+side+part))),bones.get('mixamorig:RightHandIndex1')];
 const snapshot=()=>JSON.stringify(heldNodes.map(n=>[n.name,n.getLocalPosition().data,n.getLocalRotation().data,n.getLocalScale().data]));
 function earlyAnim(){
  hips.setLocalPosition(value(.017,1.006,-.013));hips.setLocalRotation(yawRotation(6));
  spine1.setLocalRotation(yawRotation(17));shoulders.Right.setLocalRotation(yawRotation(-12));shoulders.Left.setLocalRotation(yawRotation(9));
  armature.setLocalScale(value(1.01,.99,1.02));
 }
 return {controller,model,avatar,base,hand,prop,hips,spine1,shoulders,unrelated,snapshot,earlyAnim,solves:()=>solves,
  lateBase:()=>model.setLocalPosition(base)};
}

for(const sku of ['prep.oak','prep.stone'])test(sku+': first paused native frame restores the entire last-solved ancestor TRS without another IK solve',()=>{
 const f=nativeHierarchyFixture(),s=frame(sku,'prep-a',3),input=JSON.stringify(s);
 f.controller.setFrame(s);f.lateBase();f.controller.restorePaused();
 const solved=f.snapshot(),hand=f.hand.getPosition(),tool=f.prop.getPosition();
 assert.ok(hand.distance(tool)<1e-10);assert.equal(f.solves(),1);
 f.earlyAnim();
 assert.ok(f.hand.getPosition().distance(f.prop.getPosition())>.002,'independent ancestor animation must expose the old incomplete hold defect');
 f.unrelated.setLocalRotation(yawRotation(23));const foreign=f.unrelated.getLocalRotation().data.slice();
 f.controller.setFrame(s,true);f.controller.apply();f.lateBase();f.controller.restorePaused();
 assert.equal(f.solves(),1,'first pause must restore the accepted solve rather than recalculating IK');
 assert.equal(f.snapshot(),solved);
 assert.ok(f.hand.getPosition().distance(hand)<1e-10);assert.ok(f.prop.getPosition().distance(tool)<1e-10);
 assert.deepEqual(f.unrelated.getLocalRotation().data,foreign,'unrelated descendant local writers are not captured by the arm ancestor closure');
 for(let i=0;i<3;i++){
  f.earlyAnim();f.controller.apply();f.lateBase();f.controller.restorePaused();
  assert.equal(f.snapshot(),solved);assert.equal(f.solves(),1);
  assert.ok(f.hand.getPosition().distance(f.prop.getPosition())<1e-10);
 }
 assert.equal(JSON.stringify(s),input,'pause does not advance the domain frame');
 f.earlyAnim();f.controller.setFrame(frame(sku,'prep-a',4),false);f.lateBase();f.controller.restorePaused();
 assert.equal(f.solves(),2);assert.notEqual(f.snapshot(),solved,'resume captures the current animated hierarchy');
 assert.ok(f.hand.getPosition().distance(f.prop.getPosition())<1e-10);
 f.controller.setFrame(frame(sku,'prep-b',1),true);assert.equal(f.prop.enabled,false);
 f.lateBase();f.controller.restorePaused();assert.equal(f.solves(),3,'new target cannot replay the previous ancestor snapshot');
 assert.ok(f.hand.getPosition().distance(f.prop.getPosition())<1e-10);
 f.controller.setFrame(null,true);f.earlyAnim();const released=f.snapshot();f.controller.restorePaused();
 assert.equal(f.snapshot(),released);assert.equal(f.solves(),3);assert.equal(f.prop.enabled,false);
 f.controller.destroy();
});

test('native prep rejects a reparented ancestor without restoring into its foreign parent',()=>{
 const f=nativeHierarchyFixture(),s=frame('prep.stone');f.controller.setFrame(s);f.lateBase();f.controller.restorePaused();
 const originalParent=f.spine1.parent;f.spine1.parent=hierarchyNode('foreign parent',null,value(2,3,4));
 f.spine1.setLocalPosition(value(.4,.5,.6));f.spine1.setLocalRotation(yawRotation(37));f.spine1.setLocalScale(value(.9,1.1,1.2));
 const foreign=JSON.stringify([f.spine1.getLocalPosition().data,f.spine1.getLocalRotation().data,f.spine1.getLocalScale().data]);
 f.controller.setFrame(s,true);
 for(let i=0;i<2;i++){
  f.lateBase();f.controller.restorePaused();assert.equal(f.solves(),1);assert.equal(f.prop.enabled,false);
  assert.equal(JSON.stringify([f.spine1.getLocalPosition().data,f.spine1.getLocalRotation().data,f.spine1.getLocalScale().data]),foreign);
 }
 f.spine1.parent=originalParent;f.lateBase();f.controller.restorePaused();
 assert.equal(f.solves(),2,'restored ownership requires fresh admission, not replay of the discarded held pose');
 assert.ok(f.hand.getPosition().distance(f.prop.getPosition())<1e-10);
 f.controller.destroy();
});

test('fitted cooking keeps its previous rotation-only hold instead of acquiring prep ancestor TRS',()=>{
 const f=nativeHierarchyFixture(),s={kind:'cook',frame:{sku:'stove.copper',targetId:'stove-a',elapsed:3}};
 f.controller.setFrame(s);f.controller.apply();assert.equal(f.solves(),1);
 f.earlyAnim();const hips=f.hips.getLocalPosition().data.slice(),spine=f.spine1.getLocalRotation().data.slice();
 f.controller.setFrame(s,true);f.lateBase();f.controller.restorePaused();
 assert.equal(f.solves(),1);assert.deepEqual(f.hips.getLocalPosition().data,hips);assert.deepEqual(f.spine1.getLocalRotation().data,spine);
 f.controller.destroy();
});

for(const sku of ['prep.oak','prep.stone'])test(sku+': native prep solves once after late avatar and base writers, using the current frame',()=>{
 const f=nativeFixture(),old=frame(sku,'prep-a',3);
 f.controller.setFrame(old);f.controller.apply();
 assert.equal(f.solves(),0,'early script postUpdate must not solve native prep');
 assert.equal(f.prop.enabled,false);
 const position=value(8,0,-2),yaw=137,current=frame(sku,'prep-a',3.3),input=JSON.stringify(current);
 f.lateBase(position,yaw);f.controller.setFrame(current);f.controller.restorePaused();
 assert.equal(f.solves(),1);
 const firstSolve=f.events.find(e=>e[0]==='solve');
 assert.equal(firstSolve[3],3.3,'late solve uses this adapter frame, not the previous postUpdate frame');
 assert.deepEqual(firstSolve[4],f.avatar.toWorld(f.base).data);
 assert.equal(firstSolve[5],yaw);
 assert.ok(f.prop.getPosition().distance(f.target(3.3))<1e-10,'late avatar turn must not move a previously solved tool away from its target');
 assert.ok(f.model.getPosition().distance(f.avatar.toWorld(f.base).clone().add(value(0,0,.30)))<1e-10);
 f.controller.apply();assert.equal(f.solves(),1,'next early postUpdate cannot add a second solve');
 f.lateBase(value(-3,0,4),-72);f.controller.setFrame(frame(sku,'prep-a',3.6));f.controller.restorePaused();
 assert.equal(f.solves(),2);
 assert.ok(f.prop.getPosition().distance(f.target(3.6))<1e-10);
 assert.ok(f.model.getPosition().distance(f.avatar.toWorld(f.base).clone().add(value(0,0,.30)))<1e-10,'late base reset prevents stance accumulation');
 assert.deepEqual(f.cookCalls(),{props:0,stance:0});
 assert.equal(JSON.stringify(current),input);
 f.controller.destroy();
});

for(const sku of ['prep.oak','prep.stone'])test(sku+': cold native pause captures once and survives late base writers without advancing IK',()=>{
 const f=nativeFixture(),s=frame(sku),input=JSON.stringify(s);
 f.controller.setFrame(s,true);f.controller.apply();assert.equal(f.solves(),0);
 f.lateBase();f.controller.restorePaused();
 const held=f.snapshot();assert.equal(f.solves(),1);assert.equal(f.prop.enabled,true);
 for(let i=0;i<3;i++){
  f.stomp();f.controller.apply();assert.equal(f.solves(),1);
  f.controller.restorePaused();assert.equal(f.snapshot(),held);
 }
 assert.equal(f.solves(),1,'paused restore must not rerun overlay/IK');
 f.controller.setFrame(frame(sku,'prep-a',3.2),false);f.controller.apply();
 assert.equal(f.solves(),1);f.lateBase();f.controller.restorePaused();
 assert.equal(f.solves(),2);assert.notEqual(f.snapshot(),held,'resume uses a fresh solve');
 assert.deepEqual(f.cookCalls(),{props:0,stance:0},'prep must not invoke fitted cookware stance/prop restore');
 assert.equal(JSON.stringify(s),input,'native frame input remains unchanged');
 f.controller.destroy();
});

for(const firstSku of ['prep.oak','prep.stone'])test(firstSku+': paused switch to a second stone waits for fresh admission and cancel releases the held tool',()=>{
 const f=nativeFixture();f.controller.setFrame(frame(firstSku,'prep-a'));f.lateBase();f.controller.restorePaused();
 f.stomp();const base=f.snapshot();f.admit(false);
 f.controller.setFrame(frame('prep.stone','prep-b'),true);f.controller.restorePaused();
 assert.equal(f.snapshot(),base,'old target hold must not be replayed onto the new instance');
 f.controller.apply();f.stomp();f.controller.restorePaused();
 assert.equal(f.snapshot(),base,'waiting/failed admission cannot create a stale hold');
 f.admit(true);f.lateBase();f.controller.restorePaused();const second=f.snapshot();
 assert.equal(f.prop.enabled,true);assert.deepEqual(f.events.at(-1).slice(0,3),['solve','prep.stone','prep-b']);
 f.stomp();f.controller.restorePaused();assert.equal(f.snapshot(),second);
 f.controller.setFrame(null,true);assert.equal(f.prop.enabled,false);
 f.stomp();f.controller.restorePaused();assert.equal(f.snapshot(),base,'cancel must drop held ownership');
 f.controller.destroy();
});

test('native paused prep drops a detached owner or replaced fixture instead of replaying its old hold',()=>{
 for(const replacement of ['replaceFixture','replaceImported']){
  const f=nativeFixture();f.controller.setFrame(frame('prep.stone'),true);f.lateBase();f.controller.restorePaused();
  const count=f.solves();f[replacement]();f.admit(false);f.stomp();const base=f.snapshot();
  f.controller.restorePaused();
  assert.equal(f.solves(),count+1,'replacement must attempt fresh admission');
  assert.equal(f.snapshot(),base,'old fixture pose cannot survive failed new admission');
  f.admit(true);f.lateBase();f.controller.restorePaused();const fresh=f.snapshot();
  f.stomp();f.controller.restorePaused();assert.equal(f.snapshot(),fresh);
  f.controller.destroy();
 }
 for(const ownedNode of ['model','prop']){
  const f=nativeFixture();f.controller.setFrame(frame('prep.stone'),true);f.lateBase();f.controller.restorePaused();
  const count=f.solves(),n=f[ownedNode],position=value(9,8,7);
  n.parent={};n.setLocalPosition(position);
  f.controller.restorePaused();
  assert.equal(f.solves(),count,'reparented native owner cannot be solved or restored by the old controller');
  assert.deepEqual(n.getLocalPosition().data,position.data,'do not overwrite the new parent local space');
  assert.equal(f.prop.enabled,false);
  n.parent=null;f.controller.restorePaused();assert.equal(f.solves(),count);
  assert.deepEqual(n.getLocalPosition().data,position.data);
  f.controller.destroy();
 }
});

test('native prep releases its position and tool on non-null kind change, cancel/reset and destroy',()=>{
 for(const next of [null,{kind:'wash',frame:{sku:'sink.farm',targetId:'sink-a',elapsed:0}},
  {kind:'meal',frame:{targetId:'table-a',elapsed:0}},frame('prep.oak','prep-a',0)]){
  const f=nativeFixture();f.controller.setFrame(frame('prep.stone'));f.lateBase();f.controller.restorePaused();
  assert.ok(f.model.getLocalPosition().distance(f.base)>.29);
  f.controller.setFrame(next,true);
  assert.equal(f.prop.enabled,false,'leaving kind/target SKU must hide the old tool immediately');
  assert.ok(f.model.getLocalPosition().distance(f.base)<1e-10,'release only the old owned stance');
  const count=f.solves();f.admit(false);f.controller.restorePaused();
  if(next?.kind==='prep'||next?.kind==='wash'){
   assert.equal(f.solves(),count+1,'new standing action must attempt fresh admission, even while paused');
   assert.deepEqual(f.events.filter(e=>e[0]==='solve').at(-1).slice(1,4),
    [next.frame.sku,next.frame.targetId,next.frame.elapsed],'only the newly addressed action may be solved');
  }else assert.equal(f.solves(),count,'cancel/reset/non-standing pause cannot replay prep');
  assert.equal(f.prop.enabled,false,'failed new admission must never restore the old tool');
  assert.ok(f.model.getLocalPosition().distance(f.base)<1e-10,'failed new admission must never restore the old stance');
  f.controller.destroy();
 }
 const f=nativeFixture();f.controller.setFrame(frame('prep.stone'));f.lateBase();f.controller.restorePaused();
 const count=f.solves();f.controller.destroy();
 assert.ok(f.model.getLocalPosition().distance(f.base)<1e-10);assert.equal(f.prop.enabled,false);
 f.controller.apply();f.controller.restorePaused();assert.equal(f.solves(),count,'destroy cannot resurrect a late prep solve');
});

test('actual prep stance ownership is idempotent and preserves unrelated position or parent writers',()=>{
 const own=actualPrepStance(),parent=parentFrame(),model=node('native model',parent),fixture={parent:{}};
 const base=value(.02,.03,-.01),delta=value(0,0,.30);model.setLocalPosition(base);
 own.apply(model,fixture,delta);own.apply(model,fixture,delta);
 assert.ok(model.getLocalPosition().distance(base.clone().add(delta))<1e-10,'repeated owned application must not accumulate .60 m');
 model.setLocalPosition(base);own.apply(model,fixture,delta);
 assert.ok(model.getLocalPosition().distance(base.clone().add(delta))<1e-10,'a late base reset must not be subtracted twice');
 fixture.parent=null;own.release();
 assert.deepEqual(model.getLocalPosition().data,base.data,'deleted fixture must not block release of our remaining model write');
 own.apply(model,fixture,delta);const external=value(4,5,6);model.setLocalPosition(external);own.release();
 assert.deepEqual(model.getLocalPosition().data,external.data,'an unrelated position writer keeps ownership');
 model.setLocalPosition(base);own.apply(model,fixture,delta);
 const moved=model.getLocalPosition().clone();model.parent={};own.release();
 assert.deepEqual(model.getLocalPosition().data,moved.data,'old local coordinates cannot be restored under another parent');
 own.release();assert.deepEqual(model.getLocalPosition().data,moved.data,'release is idempotent');
});

test('fitted cooking retains the early solve and existing late stance/paused prop restore path',()=>{
 for(const sku of ['stove.copper','stove.modern']){
  const f=nativeFixture(),s={kind:'cook',frame:{sku,targetId:'stove-a',elapsed:3}};
  f.controller.setFrame(s);f.controller.apply();assert.equal(f.solves(),1);
  f.lateBase();f.controller.restorePaused();
  assert.equal(f.solves(),1);assert.deepEqual(f.cookCalls(),{props:0,stance:1});
  f.controller.setFrame(s,true);const before=f.solves();f.stomp();f.controller.apply();
  assert.equal(f.solves(),before);assert.equal(f.prop.enabled,true);
  f.stomp();f.controller.restorePaused();
  assert.equal(f.solves(),before);assert.deepEqual(f.cookCalls(),{props:2,stance:1});
  f.controller.destroy();
 }
});

test('actual fitted overlay never solves or exposes a fallback knife before real tool admission',()=>{
 class Material{update(){}destroy(){}}
 class Entity{
  constructor(name){this.name=name;this.parent=null;this.children=[];this.enabled=true;}
  addChild(child){child.parent=this;this.children.push(child);}
  addComponent(){}setLocalPosition(){}setLocalScale(){}once(){}
  destroy(){this.parent=null;this.enabled=false;}
 }
 for(const sku of ['prep.oak','prep.stone']){
  for(const failure of [false,true]){
   let callback=null,reads=0;
   const avatar=new Entity('actor'),fixture=new Entity('fixture'),imported=new Entity('Meshy furniture '+sku);
   fixture.parent={};fixture.addChild(imported);
   fixture.findByName=name=>name===imported.name?imported:null;
   fixture.getWorldTransform=()=>{reads++;throw Error('reached solver seam after actual admission');};
   const actual=new Entity('actual knife');
   actual.findComponents=()=>[{meshInstances:[{node:actual,mesh:{getPositions(p){
    for(let i=0;i<(failure?1:123);i++)p.push(0,0,i*.001);
   }}}]}];
   const resource={failed:false,asset:{ready(fn){callback=fn;},resource:{instantiateRenderEntity:()=>actual}}};
   const pc={Entity,Vec3:class{},Quat:class{},Color:class{},StandardMaterial:Material,
    Application:{getApplication:()=>({root:{findByName:()=>fixture}})}};
   const create=actualFunction('createKitchenOverlay',{
    hasFittedPrep,hasFittedCookware,nativeStandingKitchenPrefab,chefKnifeAsset:()=>resource,
    beginPrepBoardStroke:()=>({waiting:false,layout:{}})
   });
   const overlay=create(pc,{wrapper:avatar},new Map()),s=frame(sku);
   for(let i=0;i<3;i++)assert.equal(overlay.apply(s).prop,null);
   assert.equal(reads,0,'no geometry/IK solve while tool is pending');
   assert.equal(avatar.children.length,1,'one hidden owned tool root');
   assert.equal(avatar.children[0].enabled,false);
   assert.equal(typeof callback,'function');
   callback();
   if(failure){
    assert.equal(overlay.apply(s).prop,null);
    assert.equal(reads,0,'invalid geometry fails closed, no fallback hold');
    assert.equal(avatar.children[0].enabled,false);
   }else{
    assert.equal(avatar.children[0].children.filter(x=>x.enabled).length,1,'only real admitted model remains locally enabled');
    assert.throws(()=>overlay.apply(s),/reached solver seam after actual admission/);
    assert.equal(reads,1);
   }
   overlay.destroy();
  }
 }
});

// Generic standing hold: the wash lifecycle is independent of SKU and shares
// the actual prep ancestor closure, not a second skeletal writer.
test('native wash uses the same addressed cold pose for both sink products and every cardinal yaw',()=>{
 for(const sku of ['sink.farm','sink.steel'])for(const who of ['alex','mira'])for(const yaw of [0,90,180,270]){
  const game=newHousehold();game.paused=true;
  const selected={instanceId:'wash-selected',prefabId:'sink',itemDefinitionId:sku,x:9,z:1,yaw,location:'home'};
  game.world.furniture.instances.push({...selected,instanceId:'wash-decoy',x:12,yaw:90},selected);
  const actor=activeResidentActor(game,who),expected=furniturePose(game.world,'sink',actorPoses.wash,selected.instanceId);
  actor.position={x:expected.x,z:expected.z};
  actor.action={id:'wash',phase:'using',elapsed:3,targetInstanceId:selected.instanceId};
  const save=JSON.stringify(game),loaded=JSON.parse(save),state=kitchenMotionFrame(loaded.world,activeResidentActor(loaded,who));
  assert.equal(state.kind,'wash');assert.equal(state.frame.targetId,selected.instanceId);
  assert.equal(nativeStandingKitchenPrefab(state),'sink');
  assert.deepEqual({...actualLegacyRigPose(loaded)(who)},{...expected,roll:0});
  assert.equal(JSON.stringify(loaded),save);
 }
 assert.equal(nativeStandingKitchenPrefab({kind:'wash',frame:{sku:'sink.third',targetId:'a'}}),'sink');
 assert.equal(nativeStandingKitchenPrefab({kind:'wash',frame:{sku:'sink.farm'}}),null);
 assert.equal(nativeStandingKitchenPrefab({kind:'prep',frame:{sku:'prep.future',targetId:'a'}}),null);
});
for(const sku of ['sink.farm','sink.steel','sink.third'])test(sku+': common standing hold restores actual ancestor transforms and addressed tool without another solve',()=>{
 const f=nativeHierarchyFixture(),state={kind:'wash',frame:{sku,targetId:'wash-a',elapsed:3}};
 f.controller.setFrame(state);f.controller.apply();assert.equal(f.solves(),0);
 f.lateBase();f.controller.restorePaused();assert.equal(f.solves(),1);
 const solved=f.snapshot(),hand=f.hand.getPosition(),tool=f.prop.getPosition();
 assert.ok(hand.distance(tool)<1e-10);
 f.earlyAnim();assert.ok(f.hand.getPosition().distance(tool)>.002);
 f.controller.setFrame(state,true);f.controller.apply();f.lateBase();f.controller.restorePaused();
 assert.equal(f.solves(),1);assert.equal(f.snapshot(),solved);
 assert.ok(f.hand.getPosition().distance(hand)<1e-10);assert.ok(f.prop.getPosition().distance(tool)<1e-10);
 for(let i=0;i<3;i++){f.earlyAnim();f.lateBase();f.controller.restorePaused();assert.equal(f.solves(),1);assert.equal(f.snapshot(),solved);}
 f.controller.setFrame({...state,frame:{...state.frame,elapsed:4}},false);f.lateBase();f.controller.restorePaused();
 assert.equal(f.solves(),2);assert.notEqual(f.snapshot(),solved);
 f.controller.setFrame({...state,frame:{...state.frame,targetId:'wash-b'}},true);assert.equal(f.prop.enabled,false);
 f.lateBase();f.controller.restorePaused();assert.equal(f.solves(),3);
 f.controller.setFrame(frame('prep.stone','wash-b'),true);assert.equal(f.prop.enabled,false,'cross-kind same target may not replay old hold');
 f.lateBase();f.controller.restorePaused();assert.equal(f.solves(),4);
 f.controller.setFrame(null,true);assert.equal(f.prop.enabled,false);
 f.controller.restorePaused();assert.equal(f.solves(),4);f.controller.destroy();
});
