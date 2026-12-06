/** B2.3 fitted-prep routing and native hold state; no renderer qualification.
 * Execute the actual overlay/controller functions with controlled render writers.
 * Geometry, skin, grip, reach and browser lifecycle remain under their own gates.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newHousehold} from '../src/household.js';
import {hasFittedPrep} from '../src/prep-board-visual.mjs';
import {hasFittedCookware,kitchenMotionFrame} from '../src/a5-kitchen-motion.mjs';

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
  hasFittedPrep,hasFittedCookware,chefKnifeAsset:()=>({}),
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

const value=(...data)=>({data,clone(){return value(...this.data);}});
function node(name){
 let position=value(0,0,0),rotation=value(0,0,0,1);
 return {name,enabled:true,parent:{},getLocalPosition:()=>position,setLocalPosition(v){position=v.clone();},
  getLocalRotation:()=>rotation,setLocalRotation(v){rotation=v.clone();}};
}
function nativeFixture(){
 const model=node('native model'),avatar={},bones=new Map(),prop=node('knife'),events=[];
 for(const name of ['LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','Head','Hips','Spine','RightHandIndex1'])
  bones.set('mixamorig:'+name,node(name));
 model.findByName=name=>bones.get(name)||null;
 let solves=0,admitted=true,cookCalls=0;
 const overlay={gripBones:[bones.get('mixamorig:RightHandIndex1')],
  apply(s){
   events.push(['solve',s.frame.sku,s.frame.targetId]);solves++;
   if(!admitted){prop.enabled=false;return {prop:null};}
   model.setLocalPosition(value(solves,.03,.2));
   [...bones.values()].forEach((bone,i)=>bone.setLocalRotation(value(solves,i,0,1)));
   prop.setLocalPosition(value(0,solves,0));prop.setLocalRotation(value(solves,0,0,1));prop.enabled=true;
   return {prop,cookingReady:false};
  },clear(){prop.enabled=false;events.push(['clear']);},destroy(){this.clear();},
  refreshCookProps(){cookCalls++;},restoreCookStance(){cookCalls++;}
 };
 const create=actualFunction('createNativeKitchenMotion',{
  hasFittedPrep,hasFittedCookware,createKitchenOverlay:(_pc,actor)=>{
   assert.equal(actor.prepVisualRoot,model);assert.equal(actor.wrapper,avatar);return overlay;
  }
 });
 const controller=create({},model,avatar);assert.equal(controller.ready,true);
 function stomp(){
  model.setLocalPosition(value(0,.03,0));
  for(const bone of bones.values())bone.setLocalRotation(value(0,0,0,1));
  prop.setLocalPosition(value(0,0,0));prop.setLocalRotation(value(0,0,0,1));prop.enabled=false;
 }
 const snapshot=()=>JSON.stringify([model.getLocalPosition().data,
  [...bones.values()].filter(b=>!['Head','Hips'].includes(b.name)).map(b=>b.getLocalRotation().data),
  prop.getLocalPosition().data,prop.getLocalRotation().data,prop.enabled]);
 return {controller,model,prop,events,stomp,snapshot,solves:()=>solves,cookCalls:()=>cookCalls,
  admit:next=>{admitted=next;}};
}

for(const sku of ['prep.oak','prep.stone'])test(sku+': cold native pause captures once and survives late base writers without advancing IK',()=>{
 const f=nativeFixture(),s=frame(sku),input=JSON.stringify(s);
 f.controller.setFrame(s,true);f.controller.apply();
 const held=f.snapshot();assert.equal(f.solves(),1);assert.equal(f.prop.enabled,true);
 for(let i=0;i<3;i++){
  f.stomp();f.controller.restorePaused();assert.equal(f.snapshot(),held);
  f.stomp();f.controller.apply();assert.equal(f.snapshot(),held);
 }
 assert.equal(f.solves(),1,'paused restore must not rerun overlay/IK');
 f.controller.setFrame(frame(sku,'prep-a',3.2),false);f.controller.apply();
 assert.equal(f.solves(),2);assert.notEqual(f.snapshot(),held,'resume uses a fresh solve');
 assert.equal(f.cookCalls(),0,'prep must not invoke fitted cookware stance/prop restore');
 assert.equal(JSON.stringify(s),input,'native frame input remains unchanged');
 f.controller.destroy();
});

for(const firstSku of ['prep.oak','prep.stone'])test(firstSku+': paused switch to a second stone waits for fresh admission and cancel releases the held tool',()=>{
 const f=nativeFixture();f.controller.setFrame(frame(firstSku,'prep-a'));f.controller.apply();
 f.stomp();const base=f.snapshot();f.admit(false);
 f.controller.setFrame(frame('prep.stone','prep-b'),true);f.controller.restorePaused();
 assert.equal(f.snapshot(),base,'old target hold must not be replayed onto the new instance');
 f.controller.apply();f.stomp();f.controller.restorePaused();
 assert.equal(f.snapshot(),base,'waiting/failed admission cannot create a stale hold');
 f.admit(true);f.controller.apply();const second=f.snapshot();
 assert.equal(f.prop.enabled,true);assert.deepEqual(f.events.at(-1),['solve','prep.stone','prep-b']);
 f.stomp();f.controller.restorePaused();assert.equal(f.snapshot(),second);
 f.controller.setFrame(null,true);assert.equal(f.prop.enabled,false);
 f.stomp();f.controller.restorePaused();assert.equal(f.snapshot(),base,'cancel must drop held ownership');
 f.controller.destroy();
});
