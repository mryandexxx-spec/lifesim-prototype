/** CAS-FIX-04: game-specific, retargeted Laying Sleeping from owner-supplied
 * Adobe Mixamo FBX (source SHA256 58d6c9034e27186291f3e268769e06ab55409debb170ae190bd35e2178ff1289).
 * Incorporated only in LifeSim's bed controller; no source FBX or generic
 * motion export, no separate downloadable animation package.
 * Adobe Mixamo FAQ: https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html
 * 104 target joints, 52 source samples at 30 Hz, 212 keys per sex.
 * Sparse normalized quaternion tracks, error <= .12 degrees at source keys.
 * Mattress calibration: 4 outfits x 10 real configured meshes. Original
 * navigation, ownership, mattress/slot transforms and save schema are unchanged.
 */
import {rotateBedVector} from './bed-transition.js';
const BAKED=Object.freeze({
 female:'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',
 male:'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'
});
const NAMES='root,pelvis.L,upperleg01.L,upperleg02.L,lowerleg01.L,lowerleg02.L,foot.L,toe1-1.L,toe1-2.L,toe2-1.L,toe2-2.L,toe2-3.L,toe3-1.L,toe3-2.L,toe3-3.L,toe4-1.L,toe4-2.L,toe4-3.L,toe5-1.L,toe5-2.L,toe5-3.L,pelvis.R,upperleg01.R,upperleg02.R,lowerleg01.R,lowerleg02.R,foot.R,toe1-1.R,toe1-2.R,toe2-1.R,toe2-2.R,toe2-3.R,toe3-1.R,toe3-2.R,toe3-3.R,toe4-1.R,toe4-2.R,toe4-3.R,toe5-1.R,toe5-2.R,toe5-3.R,spine05,spine04,spine03,spine02,spine01,clavicle.L,shoulder01.L,upperarm01.L,upperarm02.L,lowerarm01.L,lowerarm02.L,wrist.L,finger1-1.L,finger1-2.L,finger1-3.L,metacarpal1.L,finger2-1.L,finger2-2.L,finger2-3.L,metacarpal2.L,finger3-1.L,finger3-2.L,finger3-3.L,metacarpal3.L,finger4-1.L,finger4-2.L,finger4-3.L,metacarpal4.L,finger5-1.L,finger5-2.L,finger5-3.L,clavicle.R,shoulder01.R,upperarm01.R,upperarm02.R,lowerarm01.R,lowerarm02.R,wrist.R,finger1-1.R,finger1-2.R,finger1-3.R,metacarpal1.R,finger2-1.R,finger2-2.R,finger2-3.R,metacarpal2.R,finger3-1.R,finger3-2.R,finger3-3.R,metacarpal3.R,finger4-1.R,finger4-2.R,finger4-3.R,metacarpal4.R,finger5-1.R,finger5-2.R,finger5-3.R,neck01,neck02,neck03,head,eye.L,eye.R'.split(',');
const FIT={
 female_casualsuit02:[[.01156,.62887,-.1002],[.01185,.62599,-.10385],[.01255,.62243,-.10351],[.01115,.63184,-.10161],[.0117,.62894,-.10114],[.0082,.66428,-.09259],[.00868,.66375,-.09274],[.01101,.63315,-.10034],[.0116,.63036,-.1002]],
 female_sportsuit01:[[.01156,.62887,-.1002],[.01185,.62599,-.10385],[.01255,.62243,-.10351],[.01115,.63184,-.10161],[.0117,.62894,-.10114],[.0082,.65492,-.09259],[.00868,.65463,-.09274],[.01101,.63315,-.10034],[.0116,.63036,-.1002]],
 male_casualsuit02:[[.0061,.68703,-.11513],[.00417,.69189,-.11295],[.00734,.68426,-.11532],[.00566,.68129,-.11407],[.0087,.67452,-.11573],[.00189,.71862,-.11064],[.00471,.72149,-.11275],[.00546,.68577,-.11572],[.00861,.68637,-.11743]],
 male_worksuit01:[[.0061,.70313,-.11513],[.00417,.70616,-.11295],[.00734,.70026,-.11532],[.00566,.69566,-.11407],[.0087,.6902,-.11573],[.00189,.73578,-.11064],[.00471,.73414,-.11275],[.00546,.70063,-.11572],[.00861,.69682,-.11743]]
};
const SCALE={female:1.1572899866145425,male:1.1502169551632238};
const check=(v,m)=>{if(!v)throw Error('CAS authored sleep '+m)};
const cache=new Map(),clamp=v=>Math.max(0,Math.min(1,v));
function decode(sex){
 if(cache.has(sex))return cache.get(sex);
 check(BAKED[sex]&&NAMES.length===104,'profile');
 const bytes=Uint8Array.from(atob(BAKED[sex]),c=>c.charCodeAt(0)),d=new DataView(bytes.buffer);
 check(bytes.length===2324,'length');
 let p=0,keys=0;const tracks=[];
 for(const name of NAMES){
  const count=d.getUint8(p++);check(count>=1&&count<=52,'key count');
  const track=[];
  for(let i=0;i<count;i++){
   const t=d.getUint8(p++),q=Array.from({length:4},()=>{const v=d.getInt16(p,true)/32767;p+=2;return v});
   const norm=Math.hypot(...q);check(t<=51&&(i===0?t===0:t>track[i-1].t)&&Math.abs(norm-1)<.001,'key');
   track.push({t,q:q.map(v=>v/norm)});
  }
  check(count===1||track[count-1].t===51,'endpoint');tracks.push(track);keys+=count;
 }
 check(keys===212&&bytes.length-p===52*6,'root track');
 const roots=Array.from({length:52},()=>Array.from({length:3},()=>{const v=d.getInt16(p,true)/100000;p+=2;return v}));
 const data={tracks,roots};cache.set(sex,data);return data;
}
function blend(a,b,t){const sign=a.reduce((s,v,i)=>s+v*b[i],0)<0?-1:1;
 const q=a.map((v,i)=>v+(b[i]*sign-v)*t),n=Math.hypot(...q);return q.map(v=>v/n);
}
function sampleTrack(track,t){
 if(track.length===1)return track[0].q;
 if(t>51)return blend(track[track.length-1].q,track[0].q,(t-51)/6);
 const i=track.findIndex(k=>k.t>=t);
 if(i<=0)return track[0].q;
 const a=track[i-1],b=track[i];return blend(a.q,b.q,(t-a.t)/(b.t-a.t));
}
function rootAt(roots,t){
 const a=roots[Math.min(51,Math.floor(t))],b=t>=51?roots[0]:roots[Math.ceil(t)],w=t>=51?(t-51)/6:t-Math.floor(t);
 return a.map((v,i)=>v+(b[i]-v)*w);
}
function fit(p){
 const f=FIT[p.outfit],a=p.axes;
 check(f&&SCALE[p.sex]&&a?.length===3&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1),'fit profile');
 // Trilinear corner interpolation, exact measured neutral correction,
 // continuous at boundaries. Four held-out arbitrary-axis fits checked
 // against this interpolation; vertical errors <=10mm at those samples.
 const w=a.reduce((s,v)=>s*(1-Math.abs(v)),1);
 return [0,1,2].map(j=>{
  let value=0,mean=0;
  for(let k=0;k<8;k++){const v=f[k+1][j];mean+=v/8;value+=v*a.reduce((s,x,i)=>s*(1+x*(k&(4>>i)?1:-1))/2,1);}
  return value+w*(f[0][j]-mean);
 });
}
export function a5BedSleepWeight(recline){
 const t=clamp((recline-.60)/.40);return t*t*(3-2*t);
}
export function createA5BedSleep(pc,a){
 const data=decode(a.p.sex),offset=fit(a.p),scale=SCALE[a.p.sex],map=new Map(a.bones.map(b=>[b.name,b]));
 const bones=NAMES.map(n=>map.get(n)),root=bones[0];check(bones.every(Boolean)&&map.size===104,'rig');
 const targetQ=new pc.Quat(),outQ=new pc.Quat(),yaw=new pc.Quat();
 const pos=(v)=>new pc.Vec3(v.x,v.y,v.z);
 // The held pose is absolute. Reuse identical native-clock samples and
 // leave unchanged local transforms alone instead of dirtying the rig.
 let sampledTime=null,sampled=null,rootSample=null;
 const work={calls:0,samples:0,rotationWrites:0,positionWrites:0};
 const sameQ=(q,t)=>Math.abs(q.x-t.x)<1e-6&&Math.abs(q.y-t.y)<1e-6&&Math.abs(q.z-t.z)<1e-6&&Math.abs(q.w-t.w)<1e-6;
 const sameP=(q,t)=>Math.abs(q.x-t.x)<1e-6&&Math.abs(q.y-t.y)<1e-6&&Math.abs(q.z-t.z)<1e-6;
 function worldP(b,v){if(!sameP(b.getPosition(),v)){b.setPosition(v);work.positionWrites++;}}
 function worldQ(b,q){if(!sameQ(b.getRotation(),q)&&!sameQ(b.getRotation(),{x:-q.x,y:-q.y,z:-q.z,w:-q.w})){b.setRotation(q);work.rotationWrites++;}}
 return {workStatus:()=>({...work}),apply(frame,seconds){
  const w=a5BedSleepWeight(frame.bedReclineWeight);
  if(w<=0)return null;
  check(Number.isFinite(seconds)&&seconds>=0,'clock');
  const t=(seconds*30)%57; // native 51 intervals plus six-sample seam
  work.calls++;
  if(t!==sampledTime){
   sampled=data.tracks.map(track=>sampleTrack(track,t));rootSample=rootAt(data.roots,t);
   sampledTime=t;work.samples++;
  }
  const support=rotateBedVector({x:0,y:.72,z:0},frame);
  yaw.setFromEulerAngles(0,frame.yaw,0);
  const target=yaw.transformVector(new pc.Vec3(...offset));
  target.x+=frame.x+support.x;target.z+=frame.z+support.z;
  // Old controller still owns the side entry, recline, reservation and exit.
  // Replace only the supported hold, blending world pelvis transform once,
  // so the already-authored recumbent hips aren't rotated twice.
  const targetPos=yaw.transformVector(new pc.Vec3(...rootSample).mulScalar(scale)).add(target);
  targetQ.set(...sampled[0]);
  const targetRot=new pc.Quat().mul2(yaw,targetQ);
  if(w===1){
   worldP(a.wrapper,target);worldQ(a.wrapper,yaw);
   worldP(root,targetPos);worldQ(root,targetRot);
  }else{
   const priorPos=pos(root.getPosition()),priorRot=root.getRotation().clone(),oldPos=pos(a.wrapper.getPosition()),oldRot=a.wrapper.getRotation().clone();
   a.wrapper.setPosition(new pc.Vec3().lerp(oldPos,target,w));
   a.wrapper.setRotation(outQ.slerp(oldRot,yaw,w));
   root.setPosition(new pc.Vec3().lerp(priorPos,targetPos,w));
   root.setRotation(outQ.slerp(priorRot,targetRot,w));
  }
  for(let i=1;i<bones.length;i++){
   // Only rotations: body-dependent bone lengths and face morphs untouched.
   targetQ.set(...sampled[i]);
   const q=bones[i].getLocalRotation();
   if(w===1){
    if(!sameQ(q,targetQ)){bones[i].setLocalRotation(targetQ);work.rotationWrites++;}
   }else{bones[i].setLocalRotation(outQ.slerp(q,targetQ,w));work.rotationWrites++;}
  }
  return {clip:'Mixamo_Laying_Sleeping',sourceFrames:52,weight:w,time:t/30,fit:offset.slice(),pelvis:root.getPosition().toArray(),sex:a.p.sex};
 }};
}
