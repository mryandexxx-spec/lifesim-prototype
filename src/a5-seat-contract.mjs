// Presentation only; native action and furniture remain authoritative.
export const SEAT_CLIPS=Object.freeze({sit:'Toyxyz_Action_sit_down',hold:'Toyxyz_Idle_sitting',rise:'Toyxyz_Action_stand_up_from_sitting'});
export function seatPhase(elapsed,duration){
 if(!Number.isFinite(elapsed)||!Number.isFinite(duration)||duration<=6||elapsed<0||elapsed>duration)return null;
 if(elapsed<3)return {clip:SEAT_CLIPS.sit,fraction:elapsed/3,weight:elapsed/3};
 if(duration-elapsed<3)return {clip:SEAT_CLIPS.rise,fraction:1-(duration-elapsed)/3,weight:(duration-elapsed)/3};
 return {clip:SEAT_CLIPS.hold,fraction:.5,weight:1};
}
export function nativeSeatContact(action,seatFor,durationFor){
 if(action?.phase!=='using'||!['sofa','seat'].includes(action.id)||!action.targetInstanceId)return null;
 const duration=durationFor(action.id);
 if(!seatPhase(action.elapsed,duration))return null;
 const seat=seatFor(action.targetInstanceId);
 if(!seat?.contact||!seat?.front||!Number.isFinite(seat.floorY)||!Number.isFinite(seat.yaw)||![seat.contact,seat.front].every(v=>['x','y','z'].every(k=>Number.isFinite(v[k]))))return null;
 return {targetId:action.targetInstanceId,seat,elapsed:action.elapsed,duration};
}
export function supportCandidates(span){
 const limit=Math.max(0,Math.min(.12,span*.2)),candidates=[0];
 for(let i=1;i<=Math.floor(limit/.005+1e-8);i++)candidates.push(i*.005);
 return {limit,candidates};
}
