/** Use the original game controllers on the actual configured CAS skeleton.
 * The pinned bank and G2 seat adapter provide a fresh base pose every sample.
 * This module only translates semantic bone names, never simulation state.
 */
import {createOutdoorMotion} from './outdoor-character-motion.js';
import {createMeshyReadingController} from './meshy-reading-runtime.js';
import {createMeshyFridgeController} from './meshy-fridge-runtime.js';
import {createKitchenOverlay} from './a5-kitchen-motion.mjs';
import {createMeshyBedController} from './meshy-bed-runtime.js';
export const A5_SPECIAL_BONES=Object.freeze({
 ...Object.fromEntries(['Left','Right'].flatMap((side,i)=>{
  const suffix=i?'R':'L';
  return Object.entries({Arm:'upperarm01',ForeArm:'lowerarm01',Hand:'wrist',
   UpLeg:'upperleg01',Leg:'lowerleg01',Foot:'foot'}).map(([name,bone])=>['mixamorig:'+side+name,bone+'.'+suffix]);
 })),
 'mixamorig:Neck':'neck01','mixamorig:Hips':'root','mixamorig:Head':'head'
});
export function createA5SpecialMotion(pc,a){
 const names=new Map(a.bones.map(b=>[b.name,b]));
 const model={findByName:name=>names.get(A5_SPECIAL_BONES[name]??name),
  getWorldTransform:()=>a.model.getWorldTransform(),parent:a.wrapper};
 const selected=Object.values(A5_SPECIAL_BONES).map(n=>names.get(n));
 if(selected.some(b=>!b?.getPosition||!b?.getLocalRotation))throw Error('CAS special semantic bone map');
 let outdoor=null,reading=null,fridge=null,fridgeLayout=null,kitchen=null,bed=null,info=null;
 const pose=()=>selected.flatMap(b=>b.getLocalRotation().toArray());
 const find=name=>a.wrapper.findByName(name);
 function clear(){
  outdoor?.setFrame(null);reading?.setFrame(null);fridge?.setFrame(null);kitchen?.clear();info=null;
 }
 function apply(s){
  if(!s){clear();return null;}
  const before=pose();
  let prop=null,kind=s.kind,targetError=null,leftError=null;
  if(kind!=='fridge')fridge?.setFrame(null);
  if(!['prep','cook','grill','wash','meal'].includes(kind))kitchen?.clear();
  if(kind==='bed'){
   outdoor?.setFrame(null);reading?.setFrame(null);
   if(!bed){bed=createMeshyBedController({pc,model});if(!bed.ready)throw Error('CAS bed adapter unavailable');}
   bed.setFrame(s.frame,false);bed.apply();
  }else if(kind==='water'||kind==='swim'){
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
   ({prop,targetError,leftError}=kitchen.apply(s));
  }else throw Error('Unknown CAS special motion');
  const after=pose(),finite=after.every(Number.isFinite);
  const position=prop?.enabled?prop.getPosition():null;
  const wrist=names.get('wrist.R').getPosition();
  const wristDistance=position?Math.hypot(wrist.x-position.x,wrist.y-position.y,wrist.z-position.z):null;
  info={kind,applied:after.some((v,i)=>Math.abs(v-before[i])>1e-5),finite,
   propVisible:!!prop?.enabled,spreadVisible:!!prop?.findByName('open green cover')?.enabled,
   wristDistance,targetError,leftError};
  if(!finite||position&&![position.x,position.y,position.z].every(Number.isFinite))throw Error('CAS nonfinite special pose');
  return info;
 }
 function destroy(){
  clear();kitchen?.destroy();
  if(fridge?.food){const material=fridge.food.render?.material;fridge.food.destroy();material?.destroy();}
  for(const name of ['Watering can','Meshy CAS reading book']){
   const entity=find(name);if(!entity)continue;
   const mats=new Set(entity.findComponents('render').map(r=>r.material));
   entity.destroy();for(const mat of mats)mat?.destroy();
  }
 }
 return {apply,clear,destroy,get info(){return info;}};
}
