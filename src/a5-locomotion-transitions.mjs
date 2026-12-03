// Transient presentation state only. PlayCanvas owns all pose interpolation.
import {A5_MOTION_CLIPS} from './a5-world-motion-policy.mjs';
import {A5_MIXAMO_WALK} from './a5-mixamo-walk.mjs';
export const A5_LOCOMOTION_CLIPS=Object.freeze({start:'Mixamo_Start',stop:'Mixamo_Stop',left:'Mixamo_TurnLeft',right:'Mixamo_TurnRight'});
const delta=(a,b)=>((b-a+540)%360+360)%360-180;
// Exclusive authored controllers replace the current evaluator clips. Reset
// before starting their state so an interrupted blend cannot keep stale clips.
export function playA5ExclusivePose(layer,clip){layer.reset();layer.transition(clip,0);}
export function createA5LocomotionTransitions(){
 let phase='idle',clock=0,wasMoving=false,heading=null,turnFrom=0,turnTo=0;
 function reset(){phase='idle';clock=0;wasMoving=false;heading=null;}
 return {reset,sample({moving=false,yaw=0,initialYaw=yaw,dt=0,paused=false,eligible=true,rate=1,idle=A5_MOTION_CLIPS.idle}={}){
  if(!eligible){reset();return null;}
  if(paused)moving=wasMoving;
  const step=paused?0:Math.min(.06,Math.max(0,Number.isFinite(dt)?dt:0));
  const speed=Number.isFinite(rate)&&rate>=0?Math.min(4,rate):1;
  if(heading===null)heading=Number.isFinite(initialYaw)?initialYaw:Number.isFinite(yaw)?yaw:0;
  if(!paused){
   if(moving&&!wasMoving){phase='start';clock=0;}
   else if(!moving&&wasMoving){phase='stop';clock=0;}
   else if(!moving&&phase==='idle'&&Number.isFinite(yaw)&&Math.abs(delta(heading,yaw))>35){
    turnFrom=heading;turnTo=heading+Math.max(-120,Math.min(120,delta(heading,yaw)));
    // Measured native source heading: Left is +Y, Right is -Y.
    phase=turnTo>turnFrom?'left':'right';clock=0;
   }
   else clock+=step*(moving?speed:1);
   wasMoving=moving;
   const duration=phase==='start'?.24:phase==='stop'?.35:.6;
   if(clock>=duration&&phase!=='idle'&&phase!=='walk'){if(phase==='left'||phase==='right')heading=turnTo;phase=moving?'walk':'idle';clock=0;}
  }
  if(moving&&!paused){heading=Number.isFinite(yaw)?yaw:heading;if(phase!=='start')phase='walk';}
  if(!moving&&!paused&&phase==='idle'&&Number.isFinite(yaw))heading+=delta(heading,yaw)*(1-Math.exp(-12*step));
  const turning=phase==='left'||phase==='right';
  const duration=phase==='start'?.24:phase==='stop'?.35:.6;
  const progress=Math.min(1,clock/duration);
  if(turning)heading=turnFrom+(turnTo-turnFrom)*(progress*progress*(3-2*progress));
  return {phase,clip:A5_LOCOMOTION_CLIPS[phase]??(moving?A5_MIXAMO_WALK:idle),
   speed:paused?0:phase==='walk'?speed:phase==='idle'?1:1/duration*(moving?speed:1),
   normalizedSpeed:phase!=='walk'&&phase!=='idle',yaw:heading,progress};
 }};
}
