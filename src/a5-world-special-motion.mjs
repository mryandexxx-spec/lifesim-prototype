/** Use the original game controllers on the actual configured CAS skeleton.
 * The pinned bank and G2 seat adapter provide a fresh base pose every sample.
 * This module only translates semantic bone names, never simulation state.
 */
import {createOutdoorMotion} from './outdoor-character-motion.js';
import {createMeshyReadingController} from './meshy-reading-runtime.js';
import {createMeshyFridgeController} from './meshy-fridge-runtime.js';
import {createMeshyHugController} from './meshy-hug-runtime.js';
import {createMeshyKissController} from './meshy-kiss-runtime.js';
import {createKitchenOverlay} from './a5-kitchen-motion.mjs';
import {solveTwoBoneTargets} from './interaction-anchors.js';
import {createMeshyPaintingController} from './meshy-painting-runtime.js';
import {createMeshyBedController} from './meshy-bed-runtime.js';
import {createA5BedTransitionCore} from './a5-bed-transition-core.mjs';
import {a5BedSleepWeight,createA5BedSleep} from './a5-bed-sleep.mjs';
export const A5_SPECIAL_BONES=Object.freeze({
 ...Object.fromEntries(['Left','Right'].flatMap((side,i)=>{
  const suffix=i?'R':'L';
  return Object.entries({Arm:'upperarm01',ForeArm:'lowerarm01',Hand:'wrist',
   UpLeg:'upperleg01',Leg:'lowerleg01',Foot:'foot'}).map(([name,bone])=>['mixamorig:'+side+name,bone+'.'+suffix]);
 })),
 'mixamorig:Neck':'neck01','mixamorig:Hips':'root','mixamorig:Head':'head'
});
// Only real complete eyelid morphs; never hide/scale eyeballs or substitute geometry.
export function createA5SleepEyes(instances){
 const candidates=[],names=[];
 for(const m of new Set(instances)){
  if(typeof m?.setWeight!=='function'||typeof m?.getWeight!=='function')continue;
  for(const [index,target] of (m.morph?.targets||[]).entries()){
   const name=String(target.name||''),key=name.toLowerCase().replace(/[^a-z]/g,'');
   names.push(name);
   const side=['blink','eyeblink','eyesclosed','closeeyes'].includes(key)?'both':
    ['blinkl','blinkleft','eyeblinkleft','eyeblinkl','eyeclosedleft'].includes(key)?'left':
    ['blinkr','blinkright','eyeblinkright','eyeblinkr','eyeclosedright'].includes(key)?'right':null;
   if(side)candidates.push({m,index,name,side});
  }
 }
 const both=candidates.filter(c=>c.side==='both'),paired=candidates.filter(c=>c.side!=='both');
 const selected=both.length?both:paired.some(c=>c.side==='left')&&paired.some(c=>c.side==='right')?paired:[];
 let previous=null,lastBaseline=null;
 function inspect(){
  const weights=selected.map(c=>c.m.getWeight(c.index));
  return {available:!!selected.length,closed:!!previous&&weights.every(v=>v>.999),
   targets:selected.map(c=>c.name),morphNames:names,weights,baseline:lastBaseline?.slice()??null,
   restored:!!lastBaseline&&!previous&&weights.every((v,i)=>Math.abs(v-lastBaseline[i])<1e-6)};
 }
 function sample(sleeping){
  if(sleeping&&selected.length){
   if(!previous){previous=selected.map(c=>c.m.getWeight(c.index));lastBaseline=previous.slice();}
   // Rewriting identical weights can dirty the engine morph buffers on every
   // sleeping render. Only restore closure if another animation changed it.
   selected.forEach(c=>{if(c.m.getWeight(c.index)!==1)c.m.setWeight(c.index,1);});
  }else if(previous){selected.forEach((c,i)=>c.m.setWeight(c.index,previous[i]));previous=null;}
  return inspect();
 }
 return {sample,inspect};
}
export function createA5SpecialMotion(pc,a,bodyWeights){
 const names=new Map(a.bones.map(b=>[b.name,b]));
 const model={findByName:name=>names.get(A5_SPECIAL_BONES[name]??name),
  getWorldTransform:()=>a.model.getWorldTransform(),parent:a.wrapper};
 const partnerMatrix=new pc.Mat4(),partnerQ=new pc.Quat();
 const partnerAvatar={getWorldTransform:()=>{const p=partnerPose;partnerQ.setFromEulerAngles(0,p.yaw,0);return partnerMatrix.setTRS(new pc.Vec3(p.x,p.y,p.z),partnerQ,pc.Vec3.ONE);}};
 const selected=Object.values(A5_SPECIAL_BONES).map(n=>names.get(n));
 if(selected.some(b=>!b?.getPosition||!b?.getLocalRotation))throw Error('CAS special semantic bone map');
 let outdoor=null,reading=null,fridge=null,fridgeLayout=null,kitchen=null,bed=null,painting=null,hug=null,kiss=null,partnerPose=null,info=null,sleepEyes=null,authoredSleep=null,transitionCore=null;
 const pose=()=>selected.flatMap(b=>b.getLocalRotation().toArray());
 const find=name=>a.wrapper.findByName(name);
 const from=new pc.Vec3(),to=new pc.Vec3(),swing=new pc.Quat(),rot=new pc.Quat();
 const xyz=v=>({x:v.x,y:v.y,z:v.z});
 function turn(bone,tip,goal){
  from.sub2(tip.getPosition(),bone.getPosition());to.set(goal.x,goal.y,goal.z).sub(bone.getPosition());
  if(from.length()<1e-5||to.length()<1e-5)return;
  swing.setFromDirections(from.normalize(),to.normalize());rot.mul2(swing,bone.getRotation());bone.setRotation(rot);
 }
 function bedContacts(frame){
  const pelvis=names.get('root'),w=Math.min(1,(frame.bedSitWeight||0)+(frame.bedReclineWeight||0)+(frame.bedSwingWeight||0));
  const support=a.wrapper.getRotation().transformVector(new pc.Vec3(0,.72,0)),actual=pelvis.getPosition();
  const goal=new pc.Vec3(frame.x+support.x,frame.y+support.y,frame.z+support.z);
  const shift=new pc.Vec3().sub2(goal,actual).mulScalar(w);
  a.wrapper.setPosition(new pc.Vec3().add2(a.wrapper.getPosition(),shift));
  let error=0;
  for(const [i,side] of ['L','R'].entries()){
   const target=frame.bedAnkles?.[i];if(!target)continue;
   const upper=names.get('upperleg01.'+side),lower=names.get('lowerleg01.'+side),foot=names.get('foot.'+side);
   const hip=xyz(upper.getPosition()),knee=xyz(lower.getPosition()),ankle=xyz(foot.getPosition());
   const forward=a.wrapper.getRotation().transformVector(new pc.Vec3(0,0,1));
   const result=solveTwoBoneTargets({hip,knee,ankle,target,pole:{x:hip.x+forward.x,y:hip.y+.5,z:hip.z+forward.z},maxStretch:.985});
   turn(upper,lower,result.knee);turn(lower,foot,result.ankle);error=Math.max(error,foot.getPosition().distance(new pc.Vec3(target.x,target.y,target.z)));
  }
  return error;
 }
 function clear(){
  outdoor?.setFrame(null);reading?.setFrame(null);fridge?.setFrame(null);painting?.setFrame(null);kitchen?.clear();sleepEyes?.sample(false);info=null;
 }
 function apply(s){
  if(!s){clear();return null;}
  const heldBed=s.kind==='bed'&&s.sleeping===true&&s.progress===1;
  const before=heldBed?null:pose();
  let prop=null,kind=s.kind,targetError=null,leftError=null,eyes=null,authored=null,transition=null,palmGripDistance=null;
  if(kind!=='bed')sleepEyes?.sample(false);
  if(kind!=='fridge')fridge?.setFrame(null);
  if(kind!=='paint')painting?.setFrame(null);
  if(!['prep','cook','grill','wash','meal'].includes(kind))kitchen?.clear();
  if(kind==='hug'||kind==='kiss'){
   outdoor?.setFrame(null);reading?.setFrame(null);partnerPose=s.frame.partnerPose;
   if(!hug){hug=createMeshyHugController({pc,model,avatar:a.wrapper,partnerAvatar});if(!hug.ready)throw Error('CAS embrace unavailable');}
   hug.setFrame(s.frame,false);hug.apply();
   if(kind==='kiss'){if(!kiss)kiss=createMeshyKissController({pc,model});kiss.setFrame(s.frame,false);kiss.apply();}
  }else if(kind==='bed'){
   outdoor?.setFrame(null);reading?.setFrame(null);
   // The original side-entry/exit controller supplies the contact pose
   // during transitions. Do not solve obsolete ankle targets on the hold.
   if(a5BedSleepWeight(s.frame.bedReclineWeight)<1){
    if(!bed){bed=createMeshyBedController({pc,model});if(!bed.ready)throw Error('CAS bed adapter unavailable');}
    bed.setFrame(s.frame,false);bed.apply();targetError=bedContacts(s.frame);
   }
   if(s.progress>.71&&s.progress<.99){
    if(!transitionCore)transitionCore=createA5BedTransitionCore(pc,a,bodyWeights);
    transition=transitionCore.apply(s.frame,s.progress,s.exitFromSleep===true);
   }
   if(!authoredSleep)authoredSleep=createA5BedSleep(pc,a);
   authored=authoredSleep.apply(s.frame,s.sleepSeconds??0);
   if(transition?.supportLift){
    const p=a.wrapper.getPosition().clone();a.wrapper.setPosition(p.x,p.y+transition.supportLift,p.z);
    if(authored)authored.pelvis=names.get('root').getPosition().toArray();
   }
   if(!sleepEyes)sleepEyes=createA5SleepEyes(a.wrapper.findComponents('render').flatMap(r=>(r.meshInstances||[]).map(mi=>mi.morphInstance)).filter(Boolean));
   eyes=sleepEyes.sample(s.sleeping===true);
  }else if(kind==='paint'){
   outdoor?.setFrame(null);reading?.setFrame(null);
   if(!painting){painting=createMeshyPaintingController({pc,model,avatar:a.wrapper});if(!painting.ready)throw Error('CAS painting adapter unavailable');}
   painting.setFrame(s.frame,false);painting.apply();prop=find('H5a hand-held wooden brush');
  }else if(kind==='water'||kind==='garden'||kind==='swim'){
   reading?.setFrame(null);
   if(!outdoor){outdoor=createOutdoorMotion({pc,model,avatar:a.wrapper});if(!outdoor)throw Error('CAS outdoor adapter unavailable');}
   outdoor.setFrame(s.frame);outdoor.apply();
   if(kind==='water')prop=find('Watering can');
  }else if(kind==='reading'){
   outdoor?.setFrame(null);
   if(!reading){reading=createMeshyReadingController({pc,model,avatar:a.wrapper,resident:'CAS'});if(!reading.ready)throw Error('CAS reading adapter unavailable');}
   // The seat adapter has just sampled its exact clip even during pause.
   // Always apply to that fresh base, so the offset cannot accumulate.
   reading.setFrame(s.frame,false);reading.apply();prop=find('Meshy CAS reading book');
  }else if(kind==='fridge'){
   outdoor?.setFrame(null);reading?.setFrame(null);fridgeLayout=s.layout;
   if(!fridge){fridge=createMeshyFridgeController({pc,model,avatar:a.wrapper,layout:()=>fridgeLayout,resident:'CAS'});if(!fridge.ready)throw Error('CAS fridge adapter unavailable');}
   fridge.setFrame(s.frame,false);fridge.apply();prop=fridge.food;
  }else if(['prep','cook','grill','wash','meal'].includes(kind)){
   outdoor?.setFrame(null);reading?.setFrame(null);
   if(!kitchen)kitchen=createKitchenOverlay(pc,a,names);
   ({prop,targetError,leftError,palmGripDistance}=kitchen.apply(s));
  }else throw Error('Unknown CAS special motion');
  const after=pose(),finite=after.every(Number.isFinite);
  const position=prop?.enabled?prop.getPosition():null;
  const wrist=names.get('wrist.R').getPosition();
  const wristDistance=position?Math.hypot(wrist.x-position.x,wrist.y-position.y,wrist.z-position.z):null;
  info={kind,applied:heldBed?authored?.weight===1:after.some((v,i)=>Math.abs(v-before[i])>1e-5),finite,
   propVisible:!!prop?.enabled,spreadVisible:!!prop?.findByName('open green cover')?.enabled,
   wristDistance,palmGripDistance,targetError,leftError,eyes,authored,transition};
  if(!finite||position&&![position.x,position.y,position.z].every(Number.isFinite))throw Error('CAS nonfinite special pose');
  return info;
 }
 function destroy(){
  clear();kitchen?.destroy();
  if(fridge?.food){const material=fridge.food.render?.material;fridge.food.destroy();material?.destroy();}
  for(const name of ['Watering can','Meshy CAS reading book','H5a hand-held wooden brush']){
   const entity=find(name);if(!entity)continue;
   const mats=new Set(entity.findComponents('render').map(r=>r.material));
   entity.destroy();for(const mat of mats)mat?.destroy();
  }
 }
 return {apply,clear,destroy,get info(){return info;},sleepEyeStatus:()=>sleepEyes?.inspect()??null,sleepWork:()=>authoredSleep?.workStatus()??null};
}
