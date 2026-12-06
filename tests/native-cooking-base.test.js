/** Focused late-writer regression: node --test tests/native-cooking-base.test.js
 * Execute the real adapter update/reset methods with controlled Anim and kitchen
 * writers. Geometry, source clips and the R8 solver stay under their own gates.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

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

function fixture(who,{clip='Listening_Gesture',time=2.7,blending=true,controllerReady=true}={}){
 const idle=who==='alex'?'Idle_3':'Idle_7',events=[];
 const model={position:[0,.03,0],pose:'source-gesture',setLocalPosition(...p){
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
  if(!frame)return;
  events.push(['kitchen-apply',paused,frame.frame.elapsed]);
  assert.equal(layer.activeState,idle,'controller must observe the admitted base clip');
  assert.equal(layer.activeStateCurrentTime,0,'controller must observe the admitted source frame');
  assert.equal(layer.transitioning,false,'zero-speed crossfade must never reach the controller');
  if(!paused||!held)held='cook:'+frame.frame.targetId+':'+frame.frame.elapsed;
  model.pose=held;model.position=[0,.03,.12];
 },restorePaused(){
  events.push(['restore',paused]);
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
  hasFittedCookware,playLegacyClipImmediately,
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
}
