/** Render-only kitchen choreography. Real native actions and installed
 * furniture geometry own all targets; the shared two-bone solver owns reach.
 * No kitchen stock, time, XP, movement or persisted fields are changed.
 */
import {ACTIONS} from './simulation.js';
import {resolveActionFurniture,rotateLocal} from './furniture-catalog.js';
import {fixtureContactLayout} from './furniture-transform.js';
import {FRIDGE_LAYOUT,fridgeActionFrame} from './fridge-interaction.js';
import {outdoorGrill} from './grill-r1.js';
import {diningPlatePosition} from './dining.js';
import {solveTwoBoneTargets} from './interaction-anchors.js';
const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const point=(item,x,y,z)=>{const v=rotateLocal(x,z,item.yaw);return {x:item.x+v.x,y,z:item.z+v.z}};
const angle=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z)*180/Math.PI;
export function kitchenMotionFrame(world,actor){
 const a=actor?.action;
 if(a?.phase!=='using'||!Number.isFinite(a.elapsed)||a.elapsed<0||!actor.position)return null;
 const fridge=a.id==='fridge'||a.id==='cook'&&['taking','storing'].includes(a.cookStage)||
 a.id==='grill'&&a.grillStage==='storing'||a.id==='dining'&&a.diningStage==='taking';
 if(fridge){
  if(!resolveActionFurniture(world,'fridge'))return null;
  const layout=fixtureContactLayout(world,'fridge',FRIDGE_LAYOUT);
  if(!layout?.handle||!valid(layout.shelfTarget))return null;
  return {kind:'fridge',yaw:angle(actor.position,layout.handle),frame:fridgeActionFrame(a,ACTIONS.fridge.duration),layout};
 }
 if(a.id==='dining'&&a.diningStage==='eating'&&a.portionTaken){
  const plate=diningPlatePosition(world,a.targetInstanceId,a.diningSeatInstanceId);
  return valid(plate)?{kind:'meal',frame:{elapsed:a.elapsed,plate}}:null;
 }
 const kind=a.id==='cook'&&a.cookStage==='preparing'?'prep':a.id==='cook'&&a.cookStage==='cooking'?'cook':
 a.id==='grill'&&a.grillStage==='cooking'?'grill':a.id==='wash'?'wash':a.id==='prep'?'prep':null;
 if(!kind)return null;
 const item=kind==='grill'?outdoorGrill(world,a.targetInstanceId):
 resolveActionFurniture(world,kind,kind==='prep'&&a.id==='cook'?a.prepInstanceId:a.targetInstanceId);
 if(!item||!Number.isFinite(item.x)||!Number.isFinite(item.z))return null;
 const t=a.elapsed*2*Math.PI/(kind==='prep'?1.5:kind==='cook'?3.2:kind==='grill'?3.8:2.4);
 // Markers correspond to the existing front rim/work surface; utensils extend
 // from the grip into the worktop rather than forcing unreachable wrists.
 const y=kind==='grill'?-.53+1.115:kind==='prep'?.98:kind==='wash'?1.00:1.04;
 const right=point(item,.13+(kind==='prep'?.045:.085)*Math.sin(t),y+.11+(kind==='prep'?.075:.03)*Math.cos(t),-.49+.045*Math.cos(t));
 const left=point(item,-.19,y+.09,-.48+.025*Math.sin(t));
 return {kind,yaw:angle(actor.position,item),frame:{elapsed:a.elapsed,right,left,targetId:item.instanceId,yaw:angle(actor.position,item)}};
}
export function createKitchenOverlay(pc,a,names){
 const from=new pc.Vec3(),to=new pc.Vec3(),swing=new pc.Quat(),rotation=new pc.Quat();
 const mat=new pc.StandardMaterial();mat.diffuse=new pc.Color(.32,.23,.14);mat.update();
 const metal=new pc.StandardMaterial();metal.diffuse=new pc.Color(.67,.70,.70);metal.update();
 const ceramic=new pc.StandardMaterial();ceramic.diffuse=new pc.Color(.93,.92,.84);ceramic.update();
 const tools=new Map();
 function prop(kind){
  if(tools.has(kind))return tools.get(kind);
  const root=new pc.Entity('CAS kitchen '+kind);a.wrapper.addChild(root);
  function piece(type,material,pos,scale){const e=new pc.Entity(kind+' piece');root.addChild(e);e.addComponent('render',{type,material});e.setLocalPosition(...pos);e.setLocalScale(...scale);}
  if(kind==='wash'){piece('cylinder',ceramic,[0,0,0],[.25,.025,.25]);}
  else if(kind==='meal'){piece('box',metal,[0,0,.07],[.022,.025,.19]);piece('sphere',ceramic,[0,0,.18],[.065,.026,.10]);}
  else if(kind==='prep'){piece('box',mat,[0,0,-.045],[.035,.035,.12]);piece('box',metal,[0,-.028,.105],[.028,.065,.19]);}
  else{piece('box',mat,[0,0,.07],[.035,.035,.24]);piece('box',metal,[0,-.025,.22],[.055,.035,.13]);}
  root.enabled=false;tools.set(kind,root);return root;
 }
 const vec=v=>({x:v.x,y:v.y,z:v.z});
 function turn(bone,tip,goal){
  from.sub2(tip.getPosition(),bone.getPosition());to.set(goal.x,goal.y,goal.z).sub(bone.getPosition());
  if(from.length()<1e-5||to.length()<1e-5)return;
  swing.setFromDirections(from.normalize(),to.normalize());rotation.mul2(swing,bone.getRotation());bone.setRotation(rotation);
 }
 function reach(side,target){
  const upper=names.get('upperarm01.'+side),fore=names.get('lowerarm01.'+side),hand=names.get('wrist.'+side);
  if(!valid(target)||!upper||!fore||!hand)throw Error('CAS kitchen target/joints');
  const shoulder=vec(upper.getPosition()),elbow=vec(fore.getPosition()),wrist=vec(hand.getPosition());
  const pole=a.wrapper.getWorldTransform().transformVector(new pc.Vec3(side==='L'?.5:-.5,-.4,.15));
  const result=solveTwoBoneTargets({hip:shoulder,knee:elbow,ankle:wrist,target,pole:{x:shoulder.x+pole.x,y:shoulder.y+pole.y,z:shoulder.z+pole.z},maxStretch:.985});
  turn(upper,fore,result.knee);turn(fore,hand,result.ankle);
  const pos=hand.getPosition();return Math.hypot(pos.x-target.x,pos.y-target.y,pos.z-target.z);
 }
 function clear(){for(const root of tools.values())root.enabled=false;}
 function apply(s){
  clear();const kind=s.kind,f=s.frame;let right=f.right,left=f.left,yaw=f.yaw;
  if(kind==='meal'){
   const head=names.get('head').getPosition();
   const front=a.wrapper.getWorldTransform().transformVector(new pc.Vec3(0,0,.13));
   const mouth={x:head.x+front.x,y:head.y-.15,z:head.z+front.z};
   const hip=names.get('root').getPosition();
   const near=a.wrapper.getWorldTransform().transformVector(new pc.Vec3(-.14,.20,.27));
   const lap={x:hip.x+near.x,y:hip.y+near.y,z:hip.z+near.z};
   // A far legacy chair can be legally paired with the table; do not
   // overextend the arm. Lift the spoon from a reachable lap/rest point.
   const shoulder=names.get('upperarm01.R').getPosition(),fore=names.get('lowerarm01.R').getPosition(),hand=names.get('wrist.R').getPosition();
   const reachMax=shoulder.distance(fore)+fore.distance(hand)-.035;
   const source={...f.plate,y:f.plate.y+.07};
   const rest=Math.hypot(source.x-shoulder.x,source.y-shoulder.y,source.z-shoulder.z)<=reachMax?source:lap;
   const bite=(1-Math.cos(f.elapsed*Math.PI*2/3.1))*.5;
   right={x:rest.x+(mouth.x-rest.x)*bite,y:rest.y+(mouth.y-rest.y)*bite,z:rest.z+(mouth.z-rest.z)*bite};
   yaw=Math.atan2(front.x,front.z)*180/Math.PI;
  }
  const rightError=reach('R',right);
  const leftError=left?reach('L',left):null;
  const root=prop(kind),wrist=names.get('wrist.R').getPosition();
  root.setPosition(wrist);root.setEulerAngles(kind==='prep'?15:kind==='wash'?12:25,yaw||0,0);root.enabled=true;
  return {prop:root,targetError:rightError,leftError};
 }
 function destroy(){clear();for(const root of tools.values())root.destroy();tools.clear();mat.destroy();metal.destroy();ceramic.destroy();}
 return {apply,clear,destroy};
}

/** The same choreography on the immutable Alex/Mira Mixamo skins. */
export function createNativeKitchenMotion(pc,model,avatar){
 const names=new Map();
 for(const [side,suffix] of [['Left','L'],['Right','R']])for(const [part,key] of [['Arm','upperarm01'],['ForeArm','lowerarm01'],['Hand','wrist']])
  names.set(key+'.'+suffix,model.findByName('mixamorig:'+side+part));
 names.set('head',model.findByName('mixamorig:Head'));names.set('root',model.findByName('mixamorig:Hips'));
 if([...names.values()].some(b=>!b))return {ready:false,setFrame(){},apply(){}};
 const overlay=createKitchenOverlay(pc,{wrapper:avatar},names);let frame=null,paused=false;
 return {ready:true,setFrame(s,freeze=false){frame=s&&['prep','cook','grill','wash','meal'].includes(s.kind)?s:null;paused=freeze;if(!frame)overlay.clear();},
 apply(){if(frame&&!paused)overlay.apply(frame);},destroy(){overlay.destroy();}};
}
