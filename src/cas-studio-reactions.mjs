/** Cosmetic studio-only clip selection. Native animation clock owns completion. */
export const STUDIO_REACTION_CLIPS=Object.freeze(['Mixamo_Idle_2','Mixamo_Waving']);
export const STUDIO_WAVE_DURATION=16/30;
const IDLE='Toyxyz_Idle_relaxed';
export function createStudioReactionController(now=()=>performance.now()){
 let active=null,settling=false,last=null,cooldownUntil=0;
 function stop(reason,settle=true){
  if(active){last={clip:active.clip,reason,time:active.time};active=null;settling=settle}
 }
 function begin(kind,allowed){
  if(!allowed||active||settling||!['outfit','wave'].includes(kind))return false;
  const start=now();
  if(kind==='outfit'&&start<cooldownUntil)return false;
  if(kind==='outfit')cooldownUntil=start+8000;
  active={clip:STUDIO_REACTION_CLIPS[kind==='outfit'?0:1],limit:kind==='outfit'?2.4:STUDIO_WAVE_DURATION,start,time:0};
  return true;
 }
 function select(trace,allowed){
  if(!allowed){stop('suppressed',false);settling=false;return null}
  if(settling){if(trace?.mode===IDLE&&trace.time>=.21)settling=false;return null}
  if(!active)return null;
  if(trace?.mode===active.clip&&Number.isFinite(trace.time)){
   active.time=Math.max(active.time,trace.time);
   if(active.time>=active.limit-.012){stop('completed');return null}
  }
  if(now()-active.start>15000){stop('clock-timeout');return null}
  return active.clip;
 }
 return Object.freeze({begin,select,interrupt:()=>stop('interrupted'),state:()=>({clip:active?.clip??null,busy:!!active||settling,settling,last:last?{...last}:null})});
}
