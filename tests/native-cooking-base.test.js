/** Focused late-writer regression: node --test tests/native-cooking-base.test.js
 * Execute the real adapter update/reset methods with controlled Anim and kitchen
 * writers. Geometry, source clips and the R8 solver stay under their own gates.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newHousehold} from '../src/household.js';
import {activeResidentActor} from '../src/resident-registry.js';
import {hasFittedPrep} from '../src/prep-board-visual.mjs';
import {kitchenMotionFrame,nativeStandingKitchenPrefab} from '../src/a5-kitchen-motion.mjs';
import {WASH_WORKSPACE,washProfileForSku} from '../src/wash-workspace.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sources={
 alex:read('src/meshy-visual.js'),mira:read('src/meshy-mira-visual.js')
};
function pureFunction(path,name){
 const match=read(path).match(new RegExp('export (function '+name+'\\([^]*?\\n\\})'));
 assert.ok(match,'missing actual helper '+name);
 return vm.runInNewContext('('+match[1]+')');
}
const hasFittedCookware=pureFunction('src/a5-kitchen-motion.mjs','hasFittedCookware');
const playLegacyClipImmediately=pureFunction('src/meshy-visual-policy.js','playLegacyClipImmediately');
const frames=(sku='stove.copper',targetId='stove-a',elapsed=3)=>({kind:'cook',frame:{sku,targetId,elapsed}});

function pausedPrepInput(who,sku,reserved,paused=true){
 const game=newHousehold();game.paused=paused;
 const prep={instanceId:'shop-prep-selected',prefabId:'prep',itemDefinitionId:sku,x:9.2,z:1.5,yaw:180,location:'home'};
 const decoy={...prep,instanceId:'shop-prep-decoy',itemDefinitionId:sku==='prep.stone'?'prep.oak':'prep.stone',x:12};
 const stove={instanceId:'shop-stove-selected',prefabId:'stove',itemDefinitionId:'stove.copper',x:11.3,z:1.5,yaw:0,location:'home'};
 game.world.furniture.instances.push(decoy,prep,stove);
 const actor=activeResidentActor(game,who);actor.position={x:9.2,z:2.54};
 actor.action=reserved?{id:'cook',phase:'using',elapsed:3.6,cookStage:'preparing',targetInstanceId:stove.instanceId,prepInstanceId:prep.instanceId}:
  {id:'prep',phase:'using',elapsed:3.6,targetInstanceId:prep.instanceId,prepInstanceId:decoy.instanceId};
 const saved=JSON.stringify(game),loaded=JSON.parse(saved),native=activeResidentActor(loaded,who);
 const kitchenFrame=kitchenMotionFrame(loaded.world,native);
 assert.equal(kitchenFrame.kind,'prep');assert.equal(kitchenFrame.frame.sku,sku);
 assert.equal(kitchenFrame.frame.targetId,prep.instanceId);
 assert.equal(JSON.stringify(loaded),saved,'reading the loaded native frame must preserve the save');
 return {loaded,saved,input:{preferred:true,actionId:native.action.id,paused,dt:paused?0:.03,kitchenFrame}};
}

function fixture(who,{clip='Listening_Gesture',time=2.7,blending=true,controllerReady=true,prepController=false,admittedWash=false}={}){
 const idle=who==='alex'?'Idle_3':'Idle_7',events=[];
 const model={position:[0,.03,0],pose:prepController?'base:'+clip+':'+time:'source-gesture',setLocalPosition(...p){
  this.position=p;events.push(['base-position',...p]);
 }};
 const layer={activeState:clip,activeStateCurrentTime:time,transitioning:blending,
  reset(){events.push(['reset']);this.activeState='START';this.activeStateCurrentTime=0;this.transitioning=false;},
  play(name){events.push(['play',name]);this.activeState=name;},
  transition(name,seconds){events.push(['transition',name,seconds]);this.activeState=name;this.transitioning=true;},
  update(dt){this.activeStateCurrentTime+=dt;model.pose='base:'+this.activeState+':'+this.activeStateCurrentTime;
   events.push(['base-joints',this.activeState,this.activeStateCurrentTime]);}
 };
 model.anim={baseLayer:layer,speed:1,playing:true};
 let frame=null,paused=false,held=null;
 const kitchen={ready:controllerReady,setFrame(next,freeze=false){
  if(!next||next.kind!==frame?.kind||next.frame?.targetId!==frame?.frame?.targetId)held=null;
  frame=next;paused=freeze;
  if(!next){model.pose='released';events.push(['release']);}
 },apply(){
  if(!frame||nativeStandingKitchenPrefab(frame)!==null)return;
  events.push(['kitchen-apply',paused,frame.frame.elapsed]);
  assert.equal(layer.activeState,idle,'controller must observe the admitted base clip');
  assert.equal(layer.activeStateCurrentTime,0,'controller must observe the admitted source frame');
  assert.equal(layer.transitioning,false,'zero-speed crossfade must never reach the controller');
  if(!paused||!held)held='cook:'+frame.frame.targetId+':'+frame.frame.elapsed;
  model.pose=held;model.position=[0,.03,.12];
 },restorePaused(){
  events.push(['restore',paused]);
  if(prepController&&controllerReady&&nativeStandingKitchenPrefab(frame)!==null){
   // The controlled late consumer admits only an evaluated source pose.
   // Merely changing the layer's state label does not evaluate its joints.
   if(paused&&held){model.pose=held;model.position=[0,.03,.30];return;}
   if(layer.transitioning){events.push(['prep-settling']);return;}
   const stable=admittedWash&&frame.kind==='wash';
   const expectedClip=stable?idle:'Listening_Gesture';
   assert.equal(layer.activeState,expectedClip);
   if(stable)assert.equal(layer.activeStateCurrentTime,0,'fixed wash source may not advance');
   if(paused){
    assert.equal(layer.activeStateCurrentTime,0,'cold entry must evaluate the selected first source frame');
    assert.equal(model.pose,'base:'+expectedClip+':0','an unevaluated source pose cannot be admitted');
   }
   events.push(['prep-solve',paused,frame.frame.elapsed]);
   held='prep:'+frame.frame.targetId+':'+frame.frame.elapsed+':'+layer.activeStateCurrentTime;
   model.pose=held;model.position=[0,.03,.30];return;
  }
  if(!frame||!held)return;
  if(paused)model.pose=held;
  // The actual R8 hook restores the owned model translation after the
  // adapter's late base-position writer; it does not rerun active IK.
  model.position=[0,.03,.12];
 }};
 const state={ready:true,visible:true,root:{enabled:true},model,base:{x:0,y:.03,z:0,scale:1},
  clip,scale:1,sofaOffset:{x:0,y:0,z:0},sofaRelease:null,cookBaseTargetId:null,
  kitchenRuntime:kitchen,alternateIdleAvailable:false};
 const source=sources[who],start=source.indexOf('    update({preferred='),end=source.lastIndexOf('\n  };');
 assert.ok(start>=0&&end>start,'missing actual adapter methods');
 const visual=vm.runInNewContext('({'+source.slice(start,end)+'})',{
  state,requested:false,legacyRenderers:[{enabled:false}],
  canShowMeshy:o=>Boolean(o.preferred&&o.ready),canShowMiraMeshy:o=>Boolean(o.preferred&&o.ready),
  hasFittedCookware,hasFittedPrep,nativeStandingKitchenPrefab,playLegacyClipImmediately,
  washProfileForSku:sku=>admittedWash&&sku==='sink.qa.control'?WASH_WORKSPACE:washProfileForSku(sku),
  MESHY_SOFA_CLIP:'Sit_to_Stand_Transition_M',MIRA_SOFA_CLIP:'Look_Back_and_Sit',
  ALEX_GREETING_CLIP:'Wave_One_Hand',ALEX_ALTERNATE_IDLE_CLIP:'Idle_4',
  alexGreetingClipTime:()=>null,alexIdleClipFor:()=>idle,
  meshClipFor:({walking,social})=>walking?'Walking':social==='talk'?'Listening_Gesture':idle,
  miraClipFor:({walking,social})=>walking?'Walking_Woman':social==='talk'?'Listening_Gesture':idle
 });
 const input=(kitchenFrame=frames(),isPaused=false)=>({preferred:true,actionId:'cook',paused:isPaused,dt:isPaused?0:.03,kitchenFrame});
 function update(options){
  const before=JSON.stringify(options);const result=visual.update(options);
  assert.equal(JSON.stringify(options),before,'adapter must not mutate native action input');return result;
 }
 function engineFrame(options,dt=.03){
  // PlayCanvas 2.24.1 runs animationUpdate, script postUpdate, then app.update.
  if(model.anim.playing)layer.update(dt*model.anim.speed);
  kitchen.apply();update(options);
 }
 const counts=type=>events.filter(e=>e[0]===type).length;
 function assertWorking(){
  assert.equal(state.clip,idle);assert.equal(layer.activeState,idle);
  assert.equal(layer.activeStateCurrentTime,0);assert.equal(layer.transitioning,false);
  assert.equal(model.anim.speed,0);assert.equal(model.anim.playing,true);
  assert.deepEqual(model.position,[0,.03,.12]);assert.match(model.pose,/^cook:/);
 }
 return {idle,events,state,model,layer,kitchen,visual,input,update,engineFrame,counts,assertWorking};
}

for(const who of ['alex','mira']){
 test(who+': qualified cook settles an interrupted gesture before the same-frame R8 solve',()=>{
  for(const sku of ['stove.copper','stove.modern']){
   const f=fixture(who);f.update(f.input(frames(sku)));
   f.assertWorking();assert.equal(f.counts('reset'),1);assert.equal(f.counts('kitchen-apply'),1);
   assert.equal(f.counts('transition'),0);
   const apply=f.events.findIndex(e=>e[0]==='kitchen-apply');
   const base=f.events.map(e=>e[0]).lastIndexOf('base-joints');
   assert.ok(base>=0&&base<apply,'immediate base evaluation must precede the late kitchen solve');
  }
 });

 test(who+': cold pause, live stirring, hold, resume and reset keep one stable base',()=>{
  const idle=who==='alex'?'Idle_3':'Idle_7';
  const f=fixture(who,{clip:idle,time:0,blending:false});
  f.update(f.input(frames(),true));f.assertWorking();
  assert.equal(f.counts('kitchen-apply'),1,'cold first frame cannot remain unposed');
  for(let i=0;i<120;i++)f.engineFrame(f.input(frames('stove.copper','stove-a',3+i*.05)));
  f.assertWorking();assert.equal(f.counts('reset'),1,'steady cooking must not restart the layer');
  assert.equal(f.counts('kitchen-apply'),121,'steady frames solve only at script postUpdate');
  f.engineFrame(f.input(frames('stove.copper','stove-a',9),true));
  const held=f.model.pose;
  for(let i=0;i<12;i++)f.engineFrame(f.input(frames('stove.copper','stove-a',9),true),.2);
  assert.equal(f.model.pose,held);f.assertWorking();
  f.engineFrame(f.input(frames('stove.copper','stove-a',9.2)));
  f.engineFrame(f.input(frames('stove.copper','stove-a',9.4)));
  assert.notEqual(f.model.pose,held,'resume retains native elapsed-driven stirring');
  f.visual.reset();assert.equal(f.state.cookBaseTargetId,null);assert.deepEqual(f.model.position,[0,.03,0]);
  f.update(f.input(frames('stove.copper','stove-a',9.4),true));f.assertWorking();
 });

 test(who+': target switch, paused exit and hidden/re-admitted actor release ownership',()=>{
  const f=fixture(who);f.update(f.input());
  f.update(f.input(frames('stove.modern','stove-b',6),true));f.assertWorking();
  assert.equal(f.model.pose,'cook:stove-b:6');assert.equal(f.counts('reset'),2);
  f.update({preferred:true,paused:true,actionId:null,kitchenFrame:null});
  assert.equal(f.state.cookBaseTargetId,null);assert.deepEqual(f.model.position,[0,.03,0]);
  assert.equal(f.model.anim.speed,1);assert.equal(f.model.anim.playing,false);
  f.update(f.input(frames('stove.modern','stove-b',6),true));f.assertWorking();
  f.update({...f.input(frames('stove.modern','stove-b',6),true),preferred:false});
  assert.equal(f.state.cookBaseTargetId,null);assert.equal(f.state.root.enabled,false);
  f.update(f.input(frames('stove.modern','stove-b',6),true));f.assertWorking();
  assert.equal(f.state.root.enabled,true);
 });

 test(who+': unrelated preparation, cookers and missing controllers retain their clip path',()=>{
  const alternatives=[frames('stove.future'),{kind:'prep',frame:{sku:'prep.oak',targetId:'prep-a',elapsed:2}},
   {kind:'wash',frame:{sku:'sink.farm',targetId:'sink-a',elapsed:2}}];
  for(const frame of alternatives){
   const f=fixture(who);f.update({...f.input(frame),actionId:frame.kind});
   assert.equal(f.state.cookBaseTargetId,null);assert.equal(f.counts('reset'),0);
   assert.equal(f.counts('kitchen-apply'),0);assert.equal(f.model.anim.speed,1);
   assert.equal(f.model.anim.playing,true);assert.equal(f.layer.activeState,'Listening_Gesture');
  }
  const f=fixture(who,{controllerReady:false});f.update(f.input());
  assert.equal(f.counts('reset'),0);assert.equal(f.model.anim.speed,1);
  assert.equal(f.layer.activeState,'Listening_Gesture');
 });

 test(who+': cold paused direct and reserved fitted prep evaluate the selected clip before late admission',()=>{
  for(const sku of ['prep.oak','prep.stone'])for(const reserved of [false,true]){
   const native=pausedPrepInput(who,sku,reserved),idle=who==='alex'?'Idle_3':'Idle_7';
   const f=fixture(who,{clip:idle,time:0,blending:false,prepController:true});
   assert.equal(f.model.pose,'base:'+idle+':0');
   f.update(native.input);
   assert.equal(f.counts('reset'),1);assert.equal(f.counts('transition'),0);
   assert.equal(f.counts('prep-solve'),1,'cold paused entry must not remain in unevaluated idle/settling');
   assert.equal(f.state.clip,'Listening_Gesture');assert.equal(f.layer.activeStateCurrentTime,0);
   assert.equal(f.layer.transitioning,false);assert.equal(f.model.anim.playing,false);
   assert.equal(f.model.anim.speed,1,'ordinary prep retains its existing playback speed');
   assert.deepEqual(f.model.position,[0,.03,.30]);assert.match(f.model.pose,/^prep:shop-prep-selected:3\.6:/);
   const evaluated=f.events.findIndex(e=>e[0]==='base-joints'&&e[1]==='Listening_Gesture'&&e[2]===0);
   const solved=f.events.findIndex(e=>e[0]==='prep-solve');
   assert.ok(evaluated>=0&&evaluated<solved,'the exact first clip frame must precede the same-frame late solve');
   const held=f.model.pose;
   for(let i=0;i<6;i++)f.engineFrame(native.input,.2);
   assert.equal(f.model.pose,held);assert.equal(f.counts('reset'),1);assert.equal(f.counts('prep-solve'),1);
   assert.equal(f.layer.activeStateCurrentTime,0);
   assert.equal(JSON.stringify(native.loaded),native.saved,'clip entry and hold must preserve native elapsed and save data');
  }
 });

 test(who+': active direct and reserved fitted prep retain the existing crossfade',()=>{
  for(const sku of ['prep.oak','prep.stone'])for(const reserved of [false,true]){
   const native=pausedPrepInput(who,sku,reserved,false),idle=who==='alex'?'Idle_3':'Idle_7';
   const f=fixture(who,{clip:idle,time:0,blending:false,prepController:true});
   f.update(native.input);
   assert.equal(f.counts('reset'),0);assert.equal(f.counts('transition'),1);
   assert.deepEqual(f.events.find(e=>e[0]==='transition'),['transition','Listening_Gesture',.20]);
   assert.equal(f.counts('base-joints'),0,'ordinary active entry must retain the engine-owned crossfade');
   assert.equal(f.layer.transitioning,true);assert.equal(f.model.anim.playing,true);assert.equal(f.model.anim.speed,1);
   assert.equal(f.counts('prep-solve'),0,'the controlled late consumer must not confuse state label with evaluated pose');
   assert.equal(JSON.stringify(native.loaded),native.saved);
  }
 });

 test(who+': warm fitted prep hold and resume never restart the existing gesture',()=>{
  for(const sku of ['prep.oak','prep.stone']){
   const native=pausedPrepInput(who,sku,false,false);
   const f=fixture(who,{clip:'Listening_Gesture',time:2.7,blending:false,prepController:true});
   f.update(native.input);const held=f.model.pose;
   assert.equal(f.counts('prep-solve'),1);assert.equal(f.counts('reset'),0);
   const paused={...native.input,paused:true,dt:0};
   // The final active Anim evaluation may occur before the adapter sees pause.
   f.engineFrame(paused,.03);
   for(let i=0;i<8;i++)f.engineFrame(paused,.2);
   assert.equal(f.model.pose,held);assert.equal(f.counts('prep-solve'),1);
   assert.equal(f.counts('reset'),0);assert.equal(f.counts('transition'),0);
   assert.ok(f.layer.activeStateCurrentTime>2.7,'warm hold must not be reset to a cold source frame');
   assert.equal(f.model.anim.playing,false);
   f.engineFrame(native.input,.03);f.engineFrame(native.input,.03);
   assert.equal(f.model.anim.playing,true);assert.notEqual(f.model.pose,held);
   assert.equal(f.counts('reset'),0);assert.equal(f.counts('transition'),0);
   assert.equal(JSON.stringify(native.loaded),native.saved);
  }
 });

 test(who+': paused unfitted prep, other actions, travel and missing controllers keep their original entry',()=>{
  const prep={kind:'prep',frame:{sku:'prep.stone',targetId:'prep-a',elapsed:3.6}};
  const alternatives=[
   {frame:{...prep,frame:{...prep.frame,sku:'prep.future'}},actionId:'prep'},
   {frame:{kind:'wash',frame:{sku:'sink.farm',elapsed:3}},actionId:'wash'},
   {frame:frames('stove.future'),actionId:'cook'},
   {frame:null,actionId:'lamp'},
   {frame:null,actionId:'prep',walking:true},
   {frame:prep,actionId:'prep',controllerReady:false}
  ];
  for(const item of alternatives){
   const idle=who==='alex'?'Idle_3':'Idle_7';
   const f=fixture(who,{clip:idle,time:0,blending:false,prepController:true,controllerReady:item.controllerReady!==false});
   f.update({...f.input(item.frame,true),actionId:item.actionId,walking:!!item.walking});
   assert.equal(f.counts('reset'),0);assert.equal(f.counts('transition'),1);
   assert.equal(f.counts('base-joints'),0);assert.equal(f.counts('prep-solve'),0);
   assert.equal(f.layer.transitioning,true);assert.equal(f.model.anim.speed,1);assert.equal(f.model.anim.playing,false);
  }
 });
}

for(const who of ['alex','mira'])test(who+': cold paused wash evaluates the selected clip before the common late hold',()=>{
 for(const sku of ['sink.farm','sink.steel','sink.third']){
  const idle=who==='alex'?'Idle_3':'Idle_7',f=fixture(who,{clip:idle,time:0,blending:false,prepController:true});
  const state={kind:'wash',frame:{sku,targetId:'wash-a',elapsed:3}};
  const input={...f.input(state,true),actionId:'wash'};
  f.update(input);
  assert.equal(f.counts('reset'),1);assert.equal(f.counts('transition'),0);
  assert.equal(f.counts('prep-solve'),1);assert.equal(f.layer.activeState,'Listening_Gesture');
  assert.equal(f.layer.activeStateCurrentTime,0);assert.equal(f.layer.transitioning,false);
  const held=f.model.pose;
  for(let i=0;i<6;i++)f.engineFrame(input,.2);
  assert.equal(f.model.pose,held);assert.equal(f.counts('prep-solve'),1);assert.equal(f.counts('reset'),1);
 }
});

for(const who of ['alex','mira'])test(who+': admitted wash uses common stable base from first active frame, pause, reload and exit',()=>{
 const state={kind:'wash',frame:{sku:'sink.qa.control',targetId:'wash-a',elapsed:0}};
 const f=fixture(who,{prepController:true,admittedWash:true});
 const input=(elapsed,paused=false)=>({...f.input({...state,frame:{...state.frame,elapsed}},paused),actionId:'wash'});
 f.update(input(0));
 assert.equal(f.layer.activeState,f.idle);assert.equal(f.layer.activeStateCurrentTime,0);
 assert.equal(f.model.anim.speed,0);assert.equal(f.counts('reset'),1);assert.equal(f.counts('transition'),0);
 assert.equal(f.counts('prep-solve'),1);assert.equal(f.counts('kitchen-apply'),0);
 for(let i=1;i<=16;i++)f.engineFrame(input(i*.3),.2);
 assert.equal(f.layer.activeStateCurrentTime,0);assert.equal(f.counts('reset'),1);
 assert.equal(f.counts('prep-solve'),17);const pose=f.model.pose;
 for(let i=0;i<4;i++)f.engineFrame(input(4.8,true),.2);
 assert.equal(f.model.pose,pose);assert.equal(f.counts('prep-solve'),17);
 const cold=fixture(who,{clip:f.idle,time:0,blending:false,prepController:true,admittedWash:true});
 cold.update({...cold.input({...state,frame:{...state.frame,elapsed:4.8}},true),actionId:'wash'});
 assert.equal(cold.layer.activeState,cold.idle);assert.equal(cold.layer.activeStateCurrentTime,0);
 assert.equal(cold.counts('reset'),1);assert.equal(cold.counts('prep-solve'),1);
 f.update({preferred:true,paused:true,actionId:null,kitchenFrame:null});
 assert.equal(f.state.cookBaseTargetId,null);assert.equal(f.model.anim.speed,1);
});
