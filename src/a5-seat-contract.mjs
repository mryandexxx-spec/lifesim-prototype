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

// Nearest point to the authored ankle in the intersection of the leg's
// horizontal reach disk and the furniture's front half-plane. Physical
// displacement and exact two-bone guards are still applied by the caller.
export function floorSupportCandidates({hip,ankle,stock,seat,reach,clearance=.09}){
 const yaw=seat.yaw*Math.PI/180,fx=Math.sin(yaw),fz=Math.cos(yaw),rx=fz,rz=-fx;
 const local=p=>({u:(p.x-seat.front.x)*rx+(p.z-seat.front.z)*rz,v:(p.x-seat.front.x)*fx+(p.z-seat.front.z)*fz});
 const point=(u,v)=>({x:seat.front.x+u*rx+v*fx,y:stock.y,z:seat.front.z+u*rz+v*fz});
 const h=local(hip),a=local(ankle),out=[stock,point(a.u,Math.max(clearance,a.v))];
 const y=stock.y-hip.y,r2=reach*reach-y*y;
 if(r2<=0)return out;
 const radius=Math.sqrt(r2),du=a.u-h.u,dv=a.v-h.v,d=Math.hypot(du,dv),scale=d>radius?radius/d:1;
 const u=h.u+du*scale,v=h.v+dv*scale;
 if(v>=clearance)out.push(point(u,v));
 const edge=clearance-h.v;
 if(Math.abs(edge)<=radius){
  const width=Math.sqrt(Math.max(0,r2-edge*edge));
  out.push(point(Math.min(h.u+width,Math.max(h.u-width,a.u)),clearance));
 }
 return out;
}
export const HOLD_SAMPLES=Object.freeze([.5,.25,.75,.05,.95].map(fraction=>Object.freeze({clip:SEAT_CLIPS.hold,fraction})).concat([
 Object.freeze({clip:SEAT_CLIPS.sit,fraction:.999}),Object.freeze({clip:SEAT_CLIPS.rise,fraction:.001}),
 Object.freeze({clip:SEAT_CLIPS.sit,fraction:.95}),Object.freeze({clip:SEAT_CLIPS.rise,fraction:.05})
]));

// MakeHuman/Anny's 104-joint rig splits both upper and lower leg into
// deform segments. The two-bone solver must use the anatomical endpoints,
// not the last two parent nodes of the foot (both are lower-leg segments).
export function anatomicalLegChain(nodes,side){
 if(!['L','R'].includes(side))throw new Error('invalid leg side');
 const names=['upperleg01','upperleg02','lowerleg01','lowerleg02','foot'].map(n=>n+'.'+side);
 const indices=names.map(name=>nodes.findIndex(n=>n.name===name));
 if(indices.some(i=>i<0)||names.some(name=>nodes.filter(n=>n.name===name).length!==1))throw new Error('missing anatomical leg chain '+side);
 for(let i=1;i<indices.length;i++)if(!(nodes[indices[i-1]].children||[]).includes(indices[i]))throw new Error('invalid anatomical leg hierarchy '+side);
 return {thigh:indices[0],shin:indices[2],ankle:indices[4],segments:indices,names:{thigh:names[0],shin:names[2],ankle:names[4]}};
}
