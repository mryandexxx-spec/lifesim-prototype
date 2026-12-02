/** Per-renderer transient exit, reusing the game's existing care timelines.
 * Never serialize this state or advance a simulation action from rendering.
 */
import {a5CareMotion} from './a5-world-motion-policy.mjs';
import {bedTransitionPose,BED_EXIT_SECONDS} from './bed-transition.js';
import {advanceShowerTransition} from './shower-interaction.js';
import {advanceToiletTransition} from './toilet-interaction.js';
import {furniturePose} from './furniture-transform.js';
export function createA5CarePresentation(){
 let last=null,exit=null;
 return {sample(world,action,dt=0,paused=false){
  const current=a5CareMotion(world,action);
  if(current){last={...current,slot:action.bedSlot};exit=null;return last;}
  if(!last)return null;
  const amount=paused?0:Math.max(0,Math.min(.06,Number.isFinite(dt)?dt:0));
  if(last.kind==='bed'){
   const progress=Math.max(0,last.progress-amount/BED_EXIT_SECONDS);
   if(!progress){last=null;return null;}
   const frame=furniturePose(world,'bed',bedTransitionPose({slot:last.slot,progress}),last.targetId);
   if(!frame){last=null;return null;}
   last={...last,progress,pose:frame,frame,exitFromSleep:last.exiting?last.exitFromSleep:last.sleeping===true,sleeping:false,exiting:true};return last;
  }
  // Reconstruct the original local frame, then retain its existing opaque
  // exit policy through cancellation or successful native completion.
  if(!exit){
   const local=a5CareMotion(world,{id:last.kind,phase:'using',elapsed:0,targetInstanceId:last.targetId});
   if(!local?.pose||!last.frame){last=null;return null;}
   // The retained frame has a local pose already (the world pose is separate).
   exit={active:true,enterYaw:last.frame.pose.yaw,frame:last.frame,exit:null};
  }
  exit=(last.kind==='shower'?advanceShowerTransition:advanceToiletTransition)(exit,false,0,1,amount);
  if(!exit.active){last=null;exit=null;return null;}
  const pose=furniturePose(world,last.kind,exit.frame.pose,last.targetId);
  if(!pose){last=null;exit=null;return null;}
  last={...last,pose,frame:exit.frame,private:exit.frame.privacy,walk:(exit.frame.stepWeight??exit.frame.walkWeight??0)>.015,exiting:true};
  return last;
 }};
}
