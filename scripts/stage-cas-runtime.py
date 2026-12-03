"""Fetch only the pinned public runtime package; verify before extracting."""
import gzip, hashlib, json, pathlib, re, stat, struct, subprocess, sys, tempfile, urllib.request, zipfile
from cas_mobile_optimize import optimize_glb,self_test,parse
from cas_html_modules import insert_before_module,test_html_modules
from PIL import Image
import io
P=pathlib.Path
URL='https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-runtime-v2/lifesim-cas-runtime-v2.zip'
DIGEST='26ac90b30c690e31baf1dcf2b252d19b1527c99fbf9f8a479beb2ae3e8d8c5e8'
MANIFEST='3b4fe93dd8325b7c25c0b2340b522f63a841d3d9661f53e63a4894ba3b5752e3'
SIZE=210146691
LICENSES=('Anny-Apache-2.0.txt','Anny-MPFB-CC0.md','KinemIQ-v1.0-CC0.txt','PlayCanvas-v2.24.1-MIT.txt','THIRD-PARTY-NOTICES.txt','Meshy-Service-Assets-NOTICE.txt')
ROOT={'index.html','body-worker.mjs','browser_lab.mjs','configure-avatar.mjs','profiles.json','recipe.mjs','shared_motion.mjs','textures.json','verified-cache.mjs','world-motion.mjs','world-runtime.mjs','world-g2-runtime.mjs','world-g2-motion.mjs','world-g2-seat.mjs'}
def sha(b):return hashlib.sha256(b).hexdigest()
def require(ok,why):
 if not ok:raise ValueError(why)
def safe(n):
 p=pathlib.PurePosixPath(n)
 return n==p.as_posix() and not p.is_absolute() and '..' not in p.parts and '\\' not in n and (n in ROOT or n=='build/playcanvas.mjs' or n in {'licenses/'+x for x in LICENSES} or (len(p.parts)>1 and p.parts[0] in {'models','textures','runtime','i2'} and p.suffix in {'.png','.glb','.bin','.json','.casgz'}))
def phase_runtime(stage):
 # Original 159 files and manifest stay immutable. Generate only verified
 # application modules, after the release hashes and notices are verified.
 def replace_exact(text,old,new):
  require(text.count(old)==1,'G2 phase patch anchor '+old)
  return text.replace(old,new,1)
 seat=(stage/'world-g2-seat.mjs').read_text()
 seat=replace_exact(seat,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {g2SeatSourceTime} from '../src/a5-g2-phase.mjs';")
 seat=replace_exact(seat,"time=(1-weight)*DURATION,layer=model.anim.baseLayer","time=g2SeatSourceTime(weight),layer=model.anim.baseLayer")
 seat=replace_exact(seat,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {transferCompactSeatMarker} from '../src/a5-g2-marker.mjs?mob=2e';")
 seat=replace_exact(seat,"makeSeatAdapter(a,bytes,receipt){","makeSeatAdapter(a,bytes,receipt,referenceBytes=null,bank=null){")
 seat=replace_exact(seat,"require(qualifiedGrid(p.sex,p.axes),'marker grid unsupported');","require(qualifiedGrid(p.sex,p.axes)||referenceBytes&&bank,'marker reference missing');")
 seat=replace_exact(seat,"const flatRefs=deriveFlatFeet(bytes)","if(referenceBytes)m.contact=transferCompactSeatMarker(referenceBytes,bytes,bank,m.contact);\n const flatRefs=deriveFlatFeet(bytes)")
 (stage/'world-g2-seat-phase.mjs').write_text(seat)
 runtime=(stage/'world-g2-runtime.mjs').read_text()
 runtime=replace_exact(runtime,"'./world-g2-seat.mjs'","'./world-g2-seat-phase.mjs?mob=2e'")
 runtime=replace_exact(runtime,"if(qualifiedGrid(p.sex,p.axes))candidate.seatAdapter=await makeSeatAdapter(candidate,q.bytes,receipt.banks[p.sex]);",'''try{
    if(qualifiedGrid(p.sex,p.axes))candidate.seatAdapter=await makeSeatAdapter(candidate,q.bytes,receipt.banks[p.sex]);
    else{
     const reference=await (await verifiedFetch('./i2/mobile/'+p.outfit+'-seat.json')).json();
     const bank=await bankFor(p.sex,receipt.banks[p.sex]);
     candidate.seatAdapter=await makeSeatAdapter(candidate,q.bytes,receipt.banks[p.sex],reference,bank);
    }
   }catch(e){candidate.seatSetupError=String(e);}''')
 runtime=replace_exact(runtime,"}else if(a&&a.worldMode==='seat'){a.seatAdapter.reset();a.worldMode='Toyxyz_Idle_relaxed';row.failedContact=null;row.contactError=null;}","}else if(a&&a.worldMode==='seat'){a.seatAdapter.reset();a.worldMode='Toyxyz_Idle_relaxed';row.failedContact=null;row.contactError=null;}else if(a&&row.contact&&!a.seatAdapter){show=false;row.contactError=a.seatSetupError||'G2 seat adapter unavailable';}else if(!row.contact){row.contactError=null;}")
 # Connect the existing verified motion bank to native phases; no new
 # clips or change to the G2 seat controller/release hashes.
 runtime=replace_exact(runtime,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {A5_MOTION_CLIPS,a5CarryAnchor,a5TravelPlaybackRate,easeStandingYaw} from '../src/a5-world-motion-policy.mjs';")
 runtime=replace_exact(runtime,"const clips=['Toyxyz_Idle_relaxed','Toyxyz_Walk_forwards',CLIP];","const clips=[...Object.values(A5_MOTION_CLIPS),CLIP];")
 runtime=replace_exact(runtime,"const mode=row.moving?'Toyxyz_Walk_forwards':'Toyxyz_Idle_relaxed';","const mode=row.motion?.clip||(row.moving?A5_MOTION_CLIPS.walk:A5_MOTION_CLIPS.idle);\n  if(row.motion?.care?.pose){if(!(special?.kind==='bed'&&special.sleeping===true&&special.progress===1)){const p=row.motion.care.pose;a.wrapper.setPosition(p.x,p.y,p.z);a.wrapper.setEulerAngles(p.pitch||0,p.yaw||0,p.roll||0);}}else {a.wrapper.setLocalPosition(0,0,0);if(Number.isFinite(row.motion?.yaw))a.wrapper.setLocalEulerAngles(0,row.motion.yaw,0);if(row.motion?.socialFacing){a.socialHeading=easeStandingYaw(a.socialHeading??(row.paused?null:row.yaw),row.motion.yaw,row.frameDt,row.paused);if(Number.isFinite(a.socialHeading))a.wrapper.setLocalEulerAngles(0,a.socialHeading,0);}else a.socialHeading=null;}\n  if(row.motion?.locomotion&&!row.moving)a.model.anim.speed=0;")
 runtime=replace_exact(runtime,"update(id,node,pose,actor,appearance,paused,dt,contact){","update(id,node,pose,actor,appearance,paused,dt,contact,motion=null,travel=null){")
 runtime=replace_exact(runtime,"row.present=!!pose&&node.enabled;row.paused=paused;row.contact=contact;","row.present=!!pose&&node.enabled;row.paused=paused;row.contact=contact;row.motion=motion;row.travel=travel;row.frameDt=dt;")
 runtime=replace_exact(runtime,"row.supported=!!actor&&(!actor.action||actor.action.phase==='walking');","row.supported=!!actor&&(!actor.action||actor.action.phase==='walking'||Boolean(motion?.clip));")
 runtime=replace_exact(runtime,"const rows=new Map();let queue=Promise.resolve();",'''const rows=new Map();let queue=Promise.resolve();
 function carryAnchor(id){
  const row=rows.get(id),a=row?.current;
  if(!a?.wrapper.enabled||!row.motion?.prop||a.worldMode!==A5_MOTION_CLIPS.carry)return null;
  const left=a.bones.find(b=>b.name==='wrist.L'),right=a.bones.find(b=>b.name==='wrist.R');
  if(!left||!right)return null;
  const forward=a.wrapper.getWorldTransform().transformVector(new pc.Vec3(0,0,1));
  const anchor=a5CarryAnchor(left.getPosition(),right.getPosition(),forward);
  return anchor?{...anchor,kind:row.motion.prop}:null;
 }''')
 runtime=replace_exact(runtime,"  remove,\n  distinctBones()","  remove,carryAnchor,\n  distinctBones()")
 runtime=replace_exact(runtime,"mode:row.current?.worldMode||null,animationTime:","mode:row.current?.worldMode||null,carry:carryAnchor(row.id),animationTime:")
 # Apply existing original game controllers to the verified CAS joints.
 runtime=replace_exact(runtime,"import {A5_MOTION_CLIPS,a5CarryAnchor,a5TravelPlaybackRate,easeStandingYaw} from '../src/a5-world-motion-policy.mjs';","import {A5_MOTION_CLIPS,a5CarryAnchor,a5TravelPlaybackRate,easeStandingYaw} from '../src/a5-world-motion-policy.mjs';\nimport {createA5SpecialMotion} from '../src/a5-world-special-motion.mjs';\nimport {weights as bodyWeights} from './editor-configure-avatar.mjs';")
 runtime=replace_exact(runtime,"function dispose(a){\n a.wrapper.destroy();","function dispose(a){\n a.specialAdapter?.destroy();a.wrapper.destroy();")
 runtime=replace_exact(runtime,"  const a=row.current;let show=!!(a&&row.present&&row.supported);","  const a=row.current;let show=!!(a&&row.present&&row.supported);\n  const special=row.motion?.special;\n  if(a?.specialClock&&(!special||row.contact)){if(!row.contact){a.model.anim.baseLayer.playing=true;a.model.anim.baseLayer.play(A5_MOTION_CLIPS.idle);a.worldMode=A5_MOTION_CLIPS.idle;}a.specialClock=false;}")
 runtime=replace_exact(runtime,"  if(!show||row.contact&&a.seatAdapter)return;",'''  row.specialError=null;
  if(!show||!special)a.specialAdapter?.clear();
  function applySpecial(){
   try{
    if(!a.specialAdapter)a.specialAdapter=createA5SpecialMotion(pc,a,bodyWeights);
    a.specialAdapter.apply(special);
   }catch(e){row.specialError=String(e);a.specialAdapter?.clear();a.wrapper.enabled=false;for(const n of row.fallback)n.enabled=true;}
  }
  if(!show)return;
  if(row.contact&&a.seatAdapter){if(['reading','meal'].includes(special?.kind))applySpecial();return;}''')
 runtime=replace_exact(runtime,"  if(a.worldMode!==mode){a.model.anim.baseLayer.transition(mode,.2,0);a.worldMode=mode;}",'''  if(special){
   const layer=a.model.anim.baseLayer;
   if(!a.specialClock||layer.activeState!==A5_MOTION_CLIPS.idle){layer.play(A5_MOTION_CLIPS.idle);a.specialClock=true;}
   // A deterministic fresh authored base for every simulation sample.
   // Paused frames sample the same pose instead of accumulating offsets.
   // A fully authored sleep hold supplies absolute rotations for all bones.
   // Blended entry/exit and the other controllers still need the fresh base.
   layer.playing=false;
   if(!(special.kind==='bed'&&special.sleeping===true&&special.progress===1))layer.activeStateCurrentTime=0;
   a.model.anim.speed=0;
   a.worldMode='special:'+special.kind;applySpecial();return;
  }
  if(a.worldMode!==mode){a.model.anim.baseLayer.transition(mode,.2,0);a.worldMode=mode;}
  if(row.travel&&(mode===A5_MOTION_CLIPS.walk||mode===A5_MOTION_CLIPS.carry))
   a.model.anim.speed=row.paused?0:a5TravelPlaybackRate(row.travel.distance,row.travel.elapsed);''')
 runtime=replace_exact(runtime,"row.moving=row.supported&&row.hold>0;applyRow(row);","row.moving=row.supported&&(travel?travel.moving:row.hold>0);if(travel&&Number.isFinite(travel.yaw))row.yaw=travel.yaw;applyRow(row);")
 runtime=replace_exact(runtime,"carry:carryAnchor(row.id),animationTime:","carry:carryAnchor(row.id),special:row.current?.specialAdapter?.info??null,sleepWork:row.current?.specialAdapter?.sleepWork()??null,specialError:row.specialError??null,animationTime:")
 # Diagnostic reader only: no mutation of the actual playback controller.
 runtime=replace_exact(runtime,"  remove,carryAnchor,\n  distinctBones()",'''  remove,carryAnchor,
  headPosition(id){
   const row=rows.get(id),a=row?.current,visible=!!(a?.wrapper.enabled&&row.present);
   const p=visible?a.bones.find(b=>b.name==='head')?.getPosition():null;
   return {visible,position:p?{x:p.x,y:p.y,z:p.z}:null};
  },
  // Read actual current bone positions after the authored hold was applied.
  // Radius proxies intentionally exclude the head/neck; no skin mutation.
  sleepCoverPoints(id,bed){
   const row=rows.get(id),a=row?.current;
   if(!a?.wrapper.enabled||!row.present||!(a.specialAdapter?.info?.authored?.weight>0))return null;
   const inverse=bed.getWorldTransform().clone().invert(),samples=new Map();
   const radius=n=>n==='root'?.20:/^pelvis/.test(n)?.16:/^spine/.test(n)?.18:/^(clavicle|shoulder)/.test(n)?.14:/^upperleg/.test(n)?.13:/^lowerleg/.test(n)?.10:/^foot/.test(n)?.10:/^toe/.test(n)?.045:/^upperarm/.test(n)?.11:/^lowerarm/.test(n)?.085:/^wrist/.test(n)?.065:/^(finger|metacarpal)/.test(n)?.045:0;
   for(const b of a.bones){
    const r=radius(b.name);if(!r)continue;
    const p=inverse.transformPoint(b.getPosition());samples.set(b,{x:p.x,y:p.y,z:p.z,r});
   }
   const points=[...samples.values()];
   for(const [b,p] of samples){
    const q=samples.get(b.parent);if(!q)continue;
    const d=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z),steps=Math.ceil(d/.08);
    for(let i=1;i<steps;i++){const t=i/steps;points.push({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t,r:p.r+(q.r-p.r)*t});}
   }
   return points;
  },
  sleepEyeStatus(id){return rows.get(id)?.current?.specialAdapter?.sleepEyeStatus()??null;},
  facingYaw(id){const a=rows.get(id)?.current;if(!a?.wrapper.enabled)return null;const f=a.wrapper.getRotation().transformVector(new pc.Vec3(0,0,1));return Math.atan2(f.x,f.z)*180/Math.PI;},
  locomotionTrace(id){
   const row=rows.get(id),a=row?.current;
   if(!a)return null;
   const xyz=p=>[p.x,p.y,p.z],layer=a.model.anim.baseLayer;
   return {moving:!!row.moving,mode:a.worldMode,visible:a.wrapper.enabled,
    root:xyz(a.wrapper.getPosition()),rotation:xyz(a.wrapper.getEulerAngles()),
    speed:a.model.anim.speed,time:layer.activeStateCurrentTime,playing:layer.playing,
    feet:a.bones.filter(b=>/ankle|foot|toe/i.test(b.name)).map(b=>({name:b.name,world:xyz(b.getPosition())}))};
  },
  distinctBones()''')
 # CF-ANIM R1: append qualified standing gestures, retain native support and contact priority.
 runtime=replace_exact(runtime,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {withA5MixamoStanding,A5_MIXAMO_STANDING_NAMES} from '../src/a5-mixamo-standing.mjs';\nimport {a5MixamoIdle} from '../src/a5-mixamo-policy.mjs';")
 runtime=replace_exact(runtime,"const clips=[...Object.values(A5_MOTION_CLIPS),CLIP];","const clips=[...Object.values(A5_MOTION_CLIPS),CLIP,...A5_MIXAMO_STANDING_NAMES];")
 runtime=replace_exact(runtime,"const bank=await bankFor(p.sex,receipt.banks[p.sex]);const mapped={...bank,tracks:bank.tracks.map","const bank=await bankFor(p.sex,receipt.banks[p.sex]);const mixed=withA5MixamoStanding(pc,bank);const mapped={...mixed,tracks:mixed.tracks.map")
 runtime=replace_exact(runtime,"model.anim.assignAnimation(name,track,undefined,1,name!==CLIP)","model.anim.assignAnimation(name,track,undefined,1,name!==CLIP&&name!=='Mixamo_Waving')")
 runtime=replace_exact(runtime,"const mode=row.motion?.clip||(row.moving?A5_MOTION_CLIPS.walk:A5_MOTION_CLIPS.idle);","const mode=row.motion?.gesture||row.motion?.clip||(row.moving?A5_MOTION_CLIPS.walk:a5MixamoIdle(row.id));")
 # CF-ANIM R2: preserve qualified in-place root sway, with the simulation still owning travel.
 motion=(stage/'world-g2-motion.mjs').read_text()
 motion=replace_exact(motion,"for(let i=0;i<raw.length;i+=3){a[i]=root.x;a[i+1]=raw[i+1]+delta;a[i+2]=root.z;}","for(let i=0;i<raw.length;i+=3){const walk=t.name==='Mixamo_Walking_2';a[i]=root.x+(walk?raw[i]-bank.meta.rootRest[0]:0);a[i+1]=raw[i+1]+delta;a[i+2]=root.z+(walk?raw[i+2]-bank.meta.rootRest[2]:0);}")
 (stage/'world-g2-motion-mixamo.mjs').write_text(motion)
 runtime=replace_exact(runtime,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {A5_MIXAMO_WALK,withA5MixamoWalk,a5MixamoWalkQualified,a5MixamoWalkReference,a5MixamoWalkRate} from '../src/a5-mixamo-walk.mjs?v=r2';")
 runtime=replace_exact(runtime,"'./world-g2-motion.mjs'","'./world-g2-motion-mixamo.mjs?v=r2'")
 runtime=replace_exact(runtime,"CLIP,...A5_MIXAMO_STANDING_NAMES];","CLIP,...A5_MIXAMO_STANDING_NAMES,A5_MIXAMO_WALK];")
 runtime=replace_exact(runtime,"const mixed=withA5MixamoStanding(pc,bank);","const mixed=withA5MixamoWalk(pc,withA5MixamoStanding(pc,bank));")
 runtime=replace_exact(runtime,"const mode=row.motion?.gesture||row.motion?.clip||(row.moving?A5_MOTION_CLIPS.walk:a5MixamoIdle(row.id));","let mode=row.motion?.gesture||row.motion?.clip||(row.moving?A5_MOTION_CLIPS.walk:a5MixamoIdle(row.id));\n  if(mode===A5_MOTION_CLIPS.walk&&row.travel&&a.walkQualified&&!special&&!row.contact)mode=A5_MIXAMO_WALK;")
 runtime=replace_exact(runtime,"if(row.travel&&(mode===A5_MOTION_CLIPS.walk||mode===A5_MOTION_CLIPS.carry))\n   a.model.anim.speed=row.paused?0:a5TravelPlaybackRate(row.travel.distance,row.travel.elapsed);","if(row.travel&&mode===A5_MIXAMO_WALK)a.model.anim.speed=row.paused?0:a5MixamoWalkRate(a.p.sex,row.travel.distance,row.travel.elapsed);\n  else if(row.travel&&(mode===A5_MOTION_CLIPS.walk||mode===A5_MOTION_CLIPS.carry))\n   a.model.anim.speed=row.paused?0:a5TravelPlaybackRate(row.travel.distance,row.travel.elapsed);")
 runtime=replace_exact(runtime,"compact([candidate]);","compact([candidate]);\n   candidate.walkQualified=a5MixamoWalkQualified(p.sex,digest);")
 runtime=replace_exact(runtime,"speed:a.model.anim.speed,time:layer.activeStateCurrentTime,playing:layer.playing,","speed:a.model.anim.speed,time:layer.activeStateCurrentTime,playing:layer.playing,\n    walkQualified:!!a.walkQualified,referenceMps:a.worldMode===A5_MIXAMO_WALK?a5MixamoWalkReference(a.p.sex):1.28,")
 # CF-ANIM R3: native additive seated tracks; preserve exact G2 physical support.
 seat=(stage/'world-g2-seat-phase.mjs').read_text()
 seat=replace_exact(seat,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {a5MixamoSeatPlayback,a5MixamoSeatQualified} from '../src/a5-mixamo-seat.mjs?v=r3';")
 seat=replace_exact(seat,"const {model,wrapper,bones,p}=a;require","const {model,wrapper,bones,p}=a;const mixamoQualified=a5MixamoSeatQualified(p.sex,p.body.sha256);require")
 seat=replace_exact(seat,"seat=support.seat;layer.activeStateCurrentTime=Math.min(DURATION-.00001,time);","seat=support.seat;const selected=a5MixamoSeatPlayback(p.sex,contact,time,mixamoQualified),clip=selected?.clip||CLIP,motionTime=selected?.time??time,clipDuration=selected?.duration??DURATION;if(layer.activeState!==clip){layer.play(clip);layer.playing=false;}layer.activeStateCurrentTime=Math.min(clipDuration-.00001,motionTime);")
 seat=replace_exact(seat,"info={targetId:contact.targetId,clip:CLIP,weight,time,","info={targetId:contact.targetId,clip,supportClip:CLIP,mixamoQualified,motionTime,weight,time,")
 (stage/'world-g2-seat-phase.mjs').write_text(seat)
 motion=(stage/'world-g2-motion-mixamo.mjs').read_text()
 motion=replace_exact(motion,"export function adapt(bank,bones){","export function adapt(bank,bones,walkLift=0){\n check(Number.isFinite(walkLift)&&walkLift>=0&&walkLift<=.005,'qualified walk lift');")
 motion=replace_exact(motion,"a[i+1]=raw[i+1]+delta;","a[i+1]=raw[i+1]+delta+(walk?walkLift:0);")
 (stage/'world-g2-motion-mixamo.mjs').write_text(motion)
 runtime=replace_exact(runtime,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {withA5MixamoSeat,A5_MIXAMO_SEAT_NAMES,a5MixamoSeatQualified} from '../src/a5-mixamo-seat.mjs?v=r3';")
 runtime=replace_exact(runtime,"'./world-g2-seat-phase.mjs?mob=2e'","'./world-g2-seat-phase.mjs?mob=2e-mixamo-seat3'")
 runtime=replace_exact(runtime,"import {A5_MIXAMO_WALK,withA5MixamoWalk,a5MixamoWalkQualified,a5MixamoWalkReference,a5MixamoWalkRate} from '../src/a5-mixamo-walk.mjs?v=r2';","import {A5_MIXAMO_WALK,withA5MixamoWalk,a5MixamoWalkQualified,a5MixamoWalkReference,a5MixamoWalkRate,a5MixamoWalkLift} from '../src/a5-mixamo-walk.mjs?v=r3';")
 runtime=replace_exact(runtime,"'./world-g2-motion-mixamo.mjs?v=r2'","'./world-g2-motion-mixamo.mjs?v=r3'")
 runtime=replace_exact(runtime,"const mixed=withA5MixamoWalk(pc,withA5MixamoStanding(pc,bank));const mapped=","const mixedBase=withA5MixamoWalk(pc,withA5MixamoStanding(pc,bank));const seatMixamo=a5MixamoSeatQualified(p.sex,p.body.sha256);const mixed=seatMixamo?withA5MixamoSeat(pc,mixedBase):mixedBase;const mapped=")
 runtime=replace_exact(runtime,"const tracks=adapt(mapped,bones);","const tracks=adapt(mapped,bones,a5MixamoWalkLift(p.sex,p.body.sha256));")
 runtime=replace_exact(runtime,"for(const name of clips){const track=tracks.find","for(const name of (seatMixamo?[...clips,...A5_MIXAMO_SEAT_NAMES]:clips)){const track=tracks.find")
 runtime=replace_exact(runtime,"model.anim.assignAnimation(name,track,undefined,1,name!==CLIP&&name!=='Mixamo_Waving')","model.anim.assignAnimation(name,track,undefined,1,name!==CLIP&&name!=='Mixamo_Waving'&&!A5_MIXAMO_SEAT_NAMES.includes(name))")
 # CF-ANIM R4: additive dance on fresh original support, native action clock.
 runtime=replace_exact(runtime,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {createA5MixamoDance,a5MixamoDancePlayback} from '../src/a5-mixamo-dance.mjs?v=r4';")
 runtime=replace_exact(runtime,"  const special=row.motion?.special;","  const special=row.motion?.special;\n  if(a?.danceClock&&(!row.motion?.dance||special||row.contact||!show)){a.model.anim.baseLayer.playing=true;a.danceClock=false;a.danceAdapter?.clear();}")
 runtime=replace_exact(runtime,"  if(a.worldMode!==mode){a.model.anim.baseLayer.transition(mode,.2,0);a.worldMode=mode;}","""  const dance=mode===A5_MOTION_CLIPS.dance&&!row.contact?a5MixamoDancePlayback(a.p.sex,a.p.body.sha256,row.motion?.dance):null;
  if(dance){
   const layer=a.model.anim.baseLayer;
   if(!a.danceClock||layer.activeState!==dance.supportClip)layer.play(dance.supportClip);
   layer.playing=false;layer.activeStateCurrentTime=dance.supportTime;a.model.anim.speed=0;
   if(!a.danceAdapter)a.danceAdapter=createA5MixamoDance(pc,a);
   a.danceAdapter.apply(dance);a.danceClock=true;a.worldMode=mode;return;
  }
  if(a.worldMode!==mode){a.model.anim.baseLayer.transition(mode,.2,0);a.worldMode=mode;}""")
 runtime=replace_exact(runtime,"special:row.current?.specialAdapter?.info??null,","special:row.current?.specialAdapter?.info??null,dance:row.current?.danceAdapter?.info??null,")
 # R4: stock AnimComponent states/crossfades for native locomotion edges.
 runtime=replace_exact(runtime,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {withA5MixamoTransitions,A5_MIXAMO_TRANSITION_NAMES} from '../src/a5-mixamo-transitions.mjs';\nimport {createA5LocomotionTransitions,playA5ExclusivePose} from '../src/a5-locomotion-transitions.mjs';")
 seat=(stage/'world-g2-seat-phase.mjs').read_text()
 seat=replace_exact(seat,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {playA5ExclusivePose} from '../src/a5-locomotion-transitions.mjs';")
 seat=replace_exact(seat,"model.anim.baseLayer.play('Toyxyz_Idle_relaxed');","playA5ExclusivePose(model.anim.baseLayer,'Toyxyz_Idle_relaxed');")
 seat=replace_exact(seat,"layer.play(CLIP);","playA5ExclusivePose(layer,CLIP);")
 seat=replace_exact(seat,"layer.play(clip);","playA5ExclusivePose(layer,clip);")
 (stage/'world-g2-seat-phase.mjs').write_text(seat)
 runtime=replace_exact(runtime,"a.model.anim.baseLayer.play(A5_MOTION_CLIPS.idle);","playA5ExclusivePose(a.model.anim.baseLayer,A5_MOTION_CLIPS.idle);")
 runtime=replace_exact(runtime,"layer.play(A5_MOTION_CLIPS.idle);","playA5ExclusivePose(layer,A5_MOTION_CLIPS.idle);")
 runtime=replace_exact(runtime,"layer.play(dance.supportClip);","playA5ExclusivePose(layer,dance.supportClip);")
 runtime=replace_exact(runtime,",A5_MIXAMO_WALK];",",A5_MIXAMO_WALK,...A5_MIXAMO_TRANSITION_NAMES];")
 runtime=replace_exact(runtime,"const mixedBase=withA5MixamoWalk(pc,withA5MixamoStanding(pc,bank));","const mixedBase=withA5MixamoTransitions(pc,withA5MixamoWalk(pc,withA5MixamoStanding(pc,bank)));")
 runtime=replace_exact(runtime,"&&!A5_MIXAMO_SEAT_NAMES.includes(name))}","&&!A5_MIXAMO_SEAT_NAMES.includes(name)&&!A5_MIXAMO_TRANSITION_NAMES.includes(name))}")
 runtime=replace_exact(runtime,"  if(!show)return;","  if(!show||special||row.contact||row.motion?.dance||row.motion?.prop||row.motion?.gesture&&!row.motion?.socialFacing||row.motion?.care||row.motion?.sway)a.locomotion?.reset();\n  if(!show)return;")
 runtime=replace_exact(runtime,"  a.wrapper.setLocalEulerAngles(0,row.yaw,0);","  const previousYaw=a.wrapper.getLocalEulerAngles().y;\n  a.wrapper.setLocalEulerAngles(0,row.yaw,0);")
 runtime=replace_exact(runtime,"  if(a.worldMode!==mode){a.model.anim.baseLayer.transition(mode,.2,0);a.worldMode=mode;}","""  if(!a.locomotion)a.locomotion=createA5LocomotionTransitions();
  const eligible=a.walkQualified&&(!!row.travel||Number.isFinite(row.motion?.yaw))&&!special&&!row.contact&&!row.motion?.dance&&!row.motion?.prop&&(!row.motion?.gesture||row.motion?.socialFacing)&&!row.motion?.care&&!row.motion?.sway;
  const edge=a.locomotion.sample({eligible,moving:!!row.travel&&row.moving,yaw:row.motion?.yaw??row.yaw,initialYaw:previousYaw,dt:row.frameDt,paused:row.paused,rate:row.moving?a5MixamoWalkRate(a.p.sex,row.travel?.distance,row.travel?.elapsed):1,idle:mode});
  a.locomotionFrame=edge;
  if(edge){
   mode=edge.clip;
   if(!row.moving||edge.phase==='left'||edge.phase==='right')a.wrapper.setLocalEulerAngles(0,edge.yaw,0);
  }
  if(a.worldMode!==mode){a.model.anim.baseLayer.transition(mode,.12,0);a.worldMode=mode;}
  if(edge?.normalizedSpeed){const duration=a.model.anim.baseLayer.activeStateDuration;a.model.anim.speed=edge.speed*duration;}
""")
 runtime=replace_exact(runtime,"walkQualified:!!a.walkQualified,", "locomotion:a.locomotionFrame??null,walkQualified:!!a.walkQualified,")
 # Observe the existing serialized build queue, not a second runtime.
 runtime=replace_exact(runtime,"  remove,carryAnchor,\n","  remove,carryAnchor,\n  whenIdle(){return queue;},\n")
 (stage/'world-g2-runtime-phase.mjs').write_text(runtime)

def compact_editor_donor(raw):
 # Losslessly keep only the actual donor draws used by attach(): hair, brow,
 # lashes. Preserve node transforms, skin joints and every retained accessor,
 # including sparse morphs. No quantization or changes to vertex values.
 require(raw[:4]==b'glTF','donor GLB')
 magic,version,length=struct.unpack_from('<III',raw)
 require(version==2 and length==len(raw),'donor header')
 jlen,jtype=struct.unpack_from('<II',raw,12)
 require(jtype==0x4e4f534a,'donor JSON')
 j=json.loads(raw[20:20+jlen])
 pos=20+jlen;blen,btype=struct.unpack_from('<II',raw,pos)
 require(btype==0x004e4942 and pos+8+blen==len(raw),'donor BIN')
 binary=raw[pos+8:]
 require(len(j['buffers'])==1 and not j['buffers'][0].get('uri'),'single internal buffer')
 # Conservative: compressed/extension-specific accessor or view references
 # require a separate qualification, not an unsafe generic rewrite.
 if any(not x.startswith(('KHR_materials_','KHR_texture_transform')) for x in j.get('extensionsUsed',[])):return raw,0
 meshes=j.get('meshes',[]);materials=j.get('materials',[])
 def hidden(mesh):
  return all(materials[p['material']].get('name') in ('skin','eyes') for p in mesh['primitives'] if 'material' in p) and all('material' in p for p in mesh['primitives'])
 removed={i for i,m in enumerate(meshes) if hidden(m)}
 if not removed:return raw,0
 keep=[i for i in range(len(meshes)) if i not in removed];remap={n:i for i,n in enumerate(keep)}
 for node in j['nodes']:
  if node.get('mesh') in removed:
   node.pop('mesh');node.pop('skin',None);node.pop('weights',None)
  elif 'mesh' in node:node['mesh']=remap[node['mesh']]
 j['meshes']=[meshes[i] for i in keep]
 # Prune discarded materials and their exclusive embedded textures/images.
 def texture_infos(obj):
  if isinstance(obj,dict):
   for k,v in obj.items():
    if k.endswith('Texture') and isinstance(v,dict) and isinstance(v.get('index'),int):yield v
    else:yield from texture_infos(v)
  elif isinstance(obj,list):
   for v in obj:yield from texture_infos(v)
 primitives=[p for m in j['meshes'] for p in m['primitives']]
 mat_ids=sorted({p['material'] for p in primitives if 'material' in p})
 mat_map={n:i for i,n in enumerate(mat_ids)}
 j['materials']=[materials[i] for i in mat_ids]
 for p in primitives:
  if 'material' in p:p['material']=mat_map[p['material']]
 infos=list(texture_infos(j['materials']))
 tex_ids=sorted({v['index'] for v in infos});tex_map={n:i for i,n in enumerate(tex_ids)}
 old_tex=j.get('textures',[]);j['textures']=[old_tex[i] for i in tex_ids]
 for v in infos:v['index']=tex_map[v['index']]
 img_ids=sorted({t['source'] for t in j['textures'] if 'source' in t});img_map={n:i for i,n in enumerate(img_ids)}
 old_img=j.get('images',[]);j['images']=[old_img[i] for i in img_ids]
 for t in j['textures']:
  if 'source' in t:t['source']=img_map[t['source']]
 # All retained accessor references are core glTF, with morph targets and skins.
 refs=[]
 for p in primitives:
  if 'indices' in p:refs.append((p,'indices'))
  refs.extend((p['attributes'],k) for k in p['attributes'])
  for target in p.get('targets',[]):refs.extend((target,k) for k in target)
 for skin in j.get('skins',[]):
  if 'inverseBindMatrices' in skin:refs.append((skin,'inverseBindMatrices'))
 for anim in j.get('animations',[]):
  for sampler in anim['samplers']:refs.extend((sampler,k) for k in ('input','output'))
 ids=sorted({obj[k] for obj,k in refs});amap={n:i for i,n in enumerate(ids)}
 old_access=j['accessors'];j['accessors']=[old_access[i] for i in ids]
 for obj,k in refs:obj[k]=amap[obj[k]]
 views=[]
 for a in j['accessors']:
  if 'bufferView' in a:views.append(a)
  if 'sparse' in a:views.extend([a['sparse']['indices'],a['sparse']['values']])
 views.extend(i for i in j['images'] if 'bufferView' in i)
 ids=sorted({obj['bufferView'] for obj in views});vmap={n:i for i,n in enumerate(ids)}
 old_views=j['bufferViews'];new_bin=bytearray();new_views=[]
 for i in ids:
  v=old_views[i].copy();off=v.get('byteOffset',0);size=v['byteLength']
  require(v['buffer']==0 and off+size<=len(binary),'retained donor view')
  new_bin.extend(b'\0'*((-len(new_bin))%4));v['byteOffset']=len(new_bin);new_bin.extend(binary[off:off+size]);new_views.append(v)
  require(new_bin[v['byteOffset']:v['byteOffset']+size]==binary[off:off+size],'retained bytes parity')
 for obj in views:obj['bufferView']=vmap[obj['bufferView']]
 j['bufferViews']=new_views;j['buffers'][0]['byteLength']=len(new_bin)
 new_bin.extend(b'\0'*((-len(new_bin))%4))
 js=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode();js+=b' '*((-len(js))%4)
 out=struct.pack('<III',magic,2,12+8+len(js)+8+len(new_bin))+struct.pack('<II',len(js),jtype)+js+struct.pack('<II',len(new_bin),btype)+new_bin
 return (out,len(removed)) if len(out)<len(raw) else (raw,0)

def editor_runtime(stage,files):
 # Preserve all pinned bytes. Generate a separate production-editor entry
 # and modules after verification, just like the existing G2 derivatives.
 root_modules=sorted(n for n in ROOT if n.endswith('.mjs') and not n.startswith('world-'))
 mapping={n:'editor-'+n for n in root_modules}
 for n in root_modules:
  source=(stage/n).read_text()
  for old,new in mapping.items():
   source=source.replace("'./"+old+"'","'./"+new+"'").replace('"./'+old+'"','"./'+new+'"')
  if n=='browser_lab.mjs':
   # Resolve the selected semantic profile, never an array position.
   old="await clear();actors.push(await create(specs[sex==='male'?0:1],0));"
   require(source.count(old)==1,'editor semantic profile anchor')
   source=source.replace(old,"await clear();const hair=sex==='male'?'short02':'ponytail01';const p=profiles.find(p=>p.sex===sex&&p.hair===hair);check(p,'requested profile');const spec=specs.find(s=>s[0]===p.name);check(spec,'requested spec');const selected=recipe(p,null,spec[2],null);for(const slot of ['headwear','beard','moustache'])selected.slots[slot]=null;actors.push(await create([spec[0],null,spec[2],null],0,null,selected));")
   old="if(p.hat){"
   require(source.count(old)==1,'lazy hat anchor')
   source=source.replace(old,"if(p.hat&&(selected?selected.slots.headwear:color)){")
   old="(r.slots.beard?.model||'viking')"
   require(source.count(old)==1,'lazy facial anchor')
   source=source.replace(old,"(r.slots.beard?.model||(r.slots.moustache?'viking':null))")
   source=source.replace("fetch('./profiles.json')","fetch('./editor-profiles-mob2.json')")
   source=source.replace("},45000);","},240000);")
   source,count=re.subn(r"(new Worker\(['\"]\./editor-body-worker\.mjs['\"])",r"\1+location.search",source)
   require(count==1,'editor worker session wiring')
   # Capture a real frame synchronously before WebGL discards its buffer.
   source+="""
import * as PortraitPC from 'playcanvas';
import {captureEditorPortraitCanvas,resolveEditorPortraitActor} from '../src/cas-portrait-capture.mjs?v=portrait3';
window.captureRegistryFrame=()=>{
 const actor=actors.length===1?actors[0]:null;
 if(!actor){console.warn('CAS_PORTRAIT_EDITOR invalid-actor-count',actors.length);return null;}
 const owner=resolveEditorPortraitActor(actor,typeof app!=='undefined'?app:null);
 if(!owner){console.warn('CAS_PORTRAIT_EDITOR unresolved-owner',Object.keys(actor).join(','));return null;}
 const result=captureEditorPortraitCanvas({pc:PortraitPC,...owner,document});
 if(!result)console.warn('CAS_PORTRAIT_EDITOR native-frame-unavailable');
 return result;
};
"""
  (stage/mapping[n]).write_text(source)
 html=(stage/'index.html').read_text()
 require('browser_lab.mjs' in html,'editor entry anchor')
 # Capture the failing module URL in the parent, including browsers that
 # only emit a script-element error when a transitive import fails.
 diagnostic=r"""<script>
 (()=>{const session=new URL(location.href).searchParams.get('cas-session');
 const send=message=>{if(session)parent.postMessage({type:'cas-editor-module-error',session,message:String(message).slice(0,240)},location.origin)};
 addEventListener('error',e=>{if(e.target instanceof HTMLScriptElement)send('Module load failed: '+e.target.src);else if(e.message)send(e.message+(e.filename?' · '+e.filename:''))},true);
 addEventListener('unhandledrejection',e=>send(e.reason?.message||e.reason));
 })();
 </script>"""
 html=insert_before_module(html,'browser_lab.mjs',diagnostic)
 (stage/'editor.html').write_text(html.replace('browser_lab.mjs',mapping['browser_lab.mjs']))
 p=stage/mapping['verified-cache.mjs'];s=p.read_text()
 def patch(old,new):
  nonlocal s
  require(s.count(old)==1,'editor cache anchor '+old)
  s=s.replace(old,new,1)
 # Use the same decoded SHA-verified IndexedDB cache as world rendering.
 # Improve only lossless GLB wire sizes where measured improvement warrants
 # extra derived bytes. Never change authored GLB geometry or original hashes.
 match=re.search(r'const transport=(\{[^\n]*\});',s)
 require(match is not None,'transport map')
 transport=json.loads(match.group(1));audit=[];derived={}
 profiles=json.loads((stage/'profiles.json').read_text())
 for profile in profiles:
  n='models/'+profile['name']+'-base.glb'
  if n not in files:continue
  raw=(stage/n).read_bytes();optimized,removed=compact_editor_donor(raw)
  if not removed:continue
  name=n.replace('.glb','.editor.glb');(stage/name).write_bytes(optimized)
  receipt={'bytes':len(optimized),'sha256':sha(optimized)};derived[n]={'path':name,**receipt,'removedMeshes':removed}
  profile['base']={**profile['base'],**receipt}
  packed=gzip.compress(optimized,compresslevel=6,mtime=0);wire=name+'.casgz';(stage/wire).write_bytes(packed)
  transport[n]={'path':wire,'bytes':len(packed),'sha256':sha(packed)}
 # Compare actual pinned and previously compacted GLBs. Only adopt smaller
 # decoded + network candidates; texture quality and exact geometry are gated
 # by the optimizer. Profile hashes follow the selected bytes, not old donors.
 mobile_audit=[]
 for n in sorted(k for k in files if k.endswith('.glb')):
  old=derived.get(n);prior=(stage/(old['path'] if old else n)).read_bytes()
  candidate,detail=optimize_glb(prior)
  previous_wire=transport.get(n,{}).get('bytes',len(prior))
  selected=False
  if len(candidate)<len(prior):
   packed=gzip.compress(candidate,compresslevel=6,mtime=0)
   if len(packed)<previous_wire*.99:
    name=n.replace('.glb','.mob2.glb');(stage/name).write_bytes(candidate)
    wire=name+'.casgz';(stage/wire).write_bytes(packed)
    derived[n]={'path':name,'bytes':len(candidate),'sha256':sha(candidate),'removedMeshes':old.get('removedMeshes',0) if old else 0}
    transport[n]={'path':wire,'bytes':len(packed),'sha256':sha(packed)};selected=True
    # The previously generated derivative is not part of the pinned archive.
    # It is no longer referenced; avoid publishing duplicate optimized files.
    if old:
     old_path=stage/old['path'];old_path.unlink();P(str(old_path)+'.casgz').unlink()
  mobile_audit.append({'asset':n,'selected':selected,'previousDecoded':len(prior),'selectedDecoded':len(candidate) if selected else len(prior),'previousWire':previous_wire,'selectedWire':transport.get(n,{}).get('bytes',len(prior)),'detail':detail})
 for profile in profiles:
  for mode in ('base','body','hat'):
   n='models/'+profile['name']+'-'+mode+'.glb'
   if n in derived and isinstance(profile.get(mode),dict):
    profile[mode]={**profile[mode],**{k:derived[n][k] for k in ('bytes','sha256')}}
  for variant,receipt in (profile.get('facial') or {}).items():
   n='models/facial-'+variant+'.glb'
   if n in derived:profile['facial'][variant]={**receipt,**{k:derived[n][k] for k in ('bytes','sha256')}}
 mobile_report={'files':len(mobile_audit),'selectedFiles':sum(x['selected'] for x in mobile_audit),'decodedBefore':sum(x['previousDecoded'] for x in mobile_audit),'decodedAfter':sum(x['selectedDecoded'] for x in mobile_audit),'wireBefore':sum(x['previousWire'] for x in mobile_audit),'wireAfter':sum(x['selectedWire'] for x in mobile_audit),'pixelReduction':sum(t['pixelsBefore']-t['pixelsAfter'] for x in mobile_audit if x['selected'] for t in x['detail']['textures']),'assets':mobile_audit}
 (stage/'mobile-asset-budget.json').write_text(json.dumps(mobile_report,indent=2))
 print('CAS_MOBILE_ASSET_BUDGET',json.dumps({k:v for k,v in mobile_report.items() if k!='assets'}),flush=True)
 for x in mobile_audit:
  if x['selected']:print('CAS_MOBILE_ASSET',json.dumps({'asset':x['asset'],'decoded':[x['previousDecoded'],x['selectedDecoded']],'wire':[x['previousWire'],x['selectedWire']],'views':x['detail']['geometryViewsChecked'],'duplicates':x['detail']['duplicateViewBytes'],'resized':[t for t in x['detail']['textures'] if t['method']=='opaque-color-resize']}),flush=True)
 require(mobile_report['selectedFiles']>0 and mobile_report['wireAfter']<mobile_report['wireBefore'],'no measured mobile asset improvement')
 (stage/'editor-profiles-mob2.json').write_text(json.dumps(profiles,separators=(',',':')))
 require(derived,'no donor geometry reduction')
 # The exact I2 composer prebuilds missing default/reference outfits and
 # splits the full lattice into only the FLOAT32 fields configure() reads.
 # A byte-for-byte comparison against full-lattice output gates every build.
 subprocess.run(['node',str(P(__file__).with_name('cas-mobile-prebuild.mjs')),str(stage)],check=True)
 build=json.loads((stage/'mobile-body-build.json').read_text())
 extra=0
 for n in build['newPaths']:
  raw=(stage/n).read_bytes();packed=gzip.compress(raw,compresslevel=6,mtime=0)
  require(gzip.decompress(packed)==raw,'mobile body packed parity')
  wire=n+'.casgz';(stage/wire).write_bytes(packed)
  derived[n]={'path':n,'bytes':len(raw),'sha256':sha(raw),'removedMeshes':0}
  transport[n]={'path':wire,'bytes':len(packed),'sha256':sha(packed)}
  extra+=len(raw)+len(packed)
 def wire_size(n):
  return transport.get(n,{}).get('bytes',(stage/n).stat().st_size)
 for item in build['prebuilt']:
  sex=item['sex'];outfit=item['outfit']
  item['wireBytes']=wire_size(item['path'])
  item['oldColdWireBytes']=sum(wire_size('i2/'+n) for n in (sex+'-d1.glb',sex+'-c.glb',outfit+'-opaque.glb',outfit+'-coverage.json','rig.json'))
  require(item['wireBytes']<item['oldColdWireBytes'],'prebuild must reduce cold wardrobe bytes '+outfit)
 for item in build['lattices']:
  sex=item['sex'];fields=[n for n in build['newPaths'] if n.startswith('i2/mobile/'+sex+'-grid_')]
  item['fieldWireBytes']=sum(wire_size(n) for n in fields)
  item['maxSingleFieldWireBytes']=max(wire_size(n) for n in fields)
  item['originalWireBytes']=wire_size('i2/'+sex+'-c.glb')
  require(item['maxSingleFieldWireBytes']<item['originalWireBytes'],'single field transport')
 for item in build['seatReferences']:
  item['wireBytes']=wire_size(item['path'])
  item['oldWireBytes']=wire_size(item['referenceBody'])
  require(item['wireBytes']<4000 and item['wireBytes']<item['oldWireBytes']*.01,'compact seat reference budget')
 textures=[]
 for path in sorted(stage.glob('textures/**/*.png')):
  raw=path.read_bytes()
  with Image.open(io.BytesIO(raw)) as im:
   im.load();textures.append({'path':path.relative_to(stage).as_posix(),'bytes':len(raw),'width':im.width,'height':im.height,'rgbaBytes':im.width*im.height*4,'opaque':im.convert('RGBA').getchannel('A').getextrema()==(255,255),'sha256':sha(raw)})
 bodies=[]
 for item in build['prebuilt']:
  n=item['path'];raw=(stage/n).read_bytes();j,binary=parse(raw);images=[]
  for im in j.get('images',[]):
   if 'bufferView' not in im:continue
   v=j['bufferViews'][im['bufferView']];off=v.get('byteOffset',0);data=binary[off:off+v['byteLength']]
   with Image.open(io.BytesIO(data)) as decoded:
    images.append({'bytes':len(data),'width':decoded.width,'height':decoded.height,'rgbaBytes':decoded.width*decoded.height*4,'sha256':sha(data)})
  bodies.append({'path':n,'decodedBytes':len(raw),'wireBytes':wire_size(n),'embeddedImages':images})
 build['initialAssetAudit']={'externalTextures':textures,'prebuiltBodies':bodies}
 print('CAS_MOB2C_AUDIT',json.dumps({'externalTextures':len(textures),'externalRGBABytes':sum(x['rgbaBytes'] for x in textures),'externalDuplicateBytes':sum(x['bytes'] for i,x in enumerate(textures) if any(y['sha256']==x['sha256'] for y in textures[:i])),'prebuiltBodies':[{**x,'embeddedImages':len(x['embeddedImages'])} for x in bodies],'seatReferences':build['seatReferences'],'seatParity':build['seatParity']}),flush=True)
 build['additionalSiteBytes']=extra
 (stage/'mobile-body-build.json').write_text(json.dumps(build,indent=2))
 print('CAS_MOB2B_BUDGET',json.dumps({k:v for k,v in build.items() if k!='newPaths'}),flush=True)
 assets_match=re.search(r'const assets=(\{[^\n]*\});',s)
 require(assets_match is not None,'asset map');asset_map=json.loads(assets_match.group(1))
 for n,m in derived.items():asset_map[n]={'bytes':m['bytes'],'sha256':m['sha256']}
 s=s[:assets_match.start(1)]+json.dumps(asset_map,separators=(',',':'))+s[assets_match.end(1):]
 match=re.search(r'const transport=(\{[^\n]*\});',s)
 glbs=sorted((n for n in files if n.endswith('.glb')),key=lambda n:files[n]['bytes'],reverse=True)
 for i,n in enumerate(glbs):
  size=files[n]['bytes'];original_wire=(stage/(n+'.casgz')).stat().st_size if (stage/(n+'.casgz')).exists() else size;previous=original_wire;wire=transport.get(n,{}).get('bytes',size)
  if i<4 and size>=65536 and n not in derived:
   raw=(stage/n).read_bytes();packed=gzip.compress(raw,compresslevel=9,mtime=0)
   if previous-len(packed)>=max(65536,previous*.02):
    require(gzip.decompress(packed)==raw,'editor GLB lossless')
    path=n+'.editor.casgz';(stage/path).write_bytes(packed)
    transport[n]={'path':path,'bytes':len(packed),'sha256':sha(packed)};wire=len(packed)
  audit.append({'asset':n,'decodedBytes':size,'editorDecodedBytes':derived.get(n,{}).get('bytes',size),'removedMeshes':derived.get(n,{}).get('removedMeshes',0),'previousWireBytes':previous,'editorWireBytes':wire})
 report={'glbs':len(audit),'decodedBytes':sum(x['decodedBytes'] for x in audit),'editorDecodedBytes':sum(x['editorDecodedBytes'] for x in audit),'removedMeshes':sum(x['removedMeshes'] for x in audit),'previousWireBytes':sum(x['previousWireBytes'] for x in audit),'editorWireBytes':sum(x['editorWireBytes'] for x in audit),'assets':audit}
 (stage/'editor-glb-budget.json').write_text(json.dumps(report,indent=2))
 print('CAS_EDITOR_GLB_BUDGET',json.dumps({k:v for k,v in report.items() if k!='assets'}),flush=True)
 s=s[:match.start(1)]+json.dumps(transport,separators=(',',':'))+s[match.end(1):]
 s=s.replace('export async function fetchOriginal(', 'const editorDerived='+json.dumps(derived,separators=(',',':'))+';\nexport async function fetchOriginal(',1)
 helpers=r"""
const editorSession=new URL(location.href).searchParams.get('cas-session');
const editorSex=editorSession?new URL(location.href).searchParams.get('sex'):null;
const bypassCache=new URL(location.href).searchParams.get('cas-recovery')==='network';
export const worldAssetSession=editorSession?null:(new URL(location.href).searchParams.get('cas-world-session')||(typeof window!=='undefined'?String(Date.now())+'-'+Math.random().toString(36).slice(2):null));
let editorChannel=null,worldChannel=null;
try{
 if(typeof BroadcastChannel==='function'){
  if(editorSession&&typeof window==='undefined')editorChannel=new BroadcastChannel('lifesim-cas-assets-'+editorSession);
  if(worldAssetSession){worldChannel=new BroadcastChannel('lifesim-cas-world-'+worldAssetSession);if(typeof window!=='undefined')worldChannel.onmessage=e=>window.dispatchEvent(new CustomEvent('cas-world-asset-progress',{detail:e.data}));}
 }
}catch{}
export function editorReport(key,state,source='',loaded=0,total=0){
 const data={type:'cas-asset-progress',session:editorSession,key,state,source,loaded,total};
 try{
  if(editorSession){if(typeof window!=='undefined')window.parent.postMessage(data,location.origin);else editorChannel?.postMessage(data)}
  else if(worldAssetSession){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('cas-world-asset-progress',{detail:data}));else worldChannel?.postMessage(data)}
 }catch{}
}
let cacheUnavailable=bypassCache;
export async function optionalCache(operation,ms){
 if(cacheUnavailable)return null;
 try{return await cacheDeadline(Promise.resolve().then(operation),ms)}catch(e){cacheUnavailable=true;console.warn('CAS_CACHE_UNAVAILABLE',String(e));return null}
}
export async function cacheDeadline(promise,ms){
 let timer;
 try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('CAS cache timeout')),ms)})])}
 finally{clearTimeout(timer)}
}
async function editorRead(res,meta,key,controller,arm){
 editorReport(key,'network','network',0,meta.bytes);
 if(!res.body?.getReader){
  const b=await res.arrayBuffer();editorReport(key,'network','network',b.byteLength,meta.bytes);return b;
 }
 const reader=res.body.getReader(),out=new Uint8Array(meta.bytes);let offset=0,last=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;arm();
   if(offset+value.byteLength>out.byteLength)throw Error('asset exceeds receipt '+key);
   out.set(value,offset);offset+=value.byteLength;
   const now=Date.now();if(now-last>=120){editorReport(key,'network','network',offset,meta.bytes);last=now}
  }
 }catch(e){controller.abort();try{await reader.cancel()}catch{}throw e}
 finally{reader.releaseLock()}
 if(offset!==meta.bytes)throw Error('asset length '+key);
 editorReport(key,'network','network',offset,meta.bytes);return out.buffer;
}
async function editorDownload(url,meta,key){
 let last;
 for(let attempt=0;attempt<2;attempt++){
  const controller=new AbortController();let timer;
  const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(),30000)};
  try{arm();const r=await fetch(url,{signal:controller.signal,cache:bypassCache?'reload':'default'});if(!r.ok)throw Error('HTTP '+r.status+' '+key);const bytes=await editorRead(r,meta,key,controller,arm);return {bytes,type:r.headers.get('Content-Type')}}
  catch(e){last=e;if(attempt===0)editorReport(key,'retrying','network',0,meta.bytes)}finally{clearTimeout(timer)}
 }
 throw last;
}
"""
 # Keep actual SHA checks and fallback to independently verified raw bytes
 # if native gzip is unsupported/broken on the device.
 start=s.index('export async function fetchOriginal(');end=s.index('export async function verifiedFetch(',start)
 s=s[:start]+helpers+r"""
export async function fetchOriginal(key,m,url,allowPacked=true){
 const packed=transport[key];
 if(allowPacked&&packed&&typeof DecompressionStream==='function'){
  try{
   const {bytes}=await editorDownload(new URL(packed.path,import.meta.url),packed,key);
   editorReport(key,'verifying','network',packed.bytes,packed.bytes);
   if(!await valid(bytes,packed))throw Error('packed transport integrity '+key);
   editorReport(key,'decoding','network',packed.bytes,packed.bytes);
   const decoded=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   if(!await valid(decoded,m))throw Error('immutable asset integrity '+key);
   const type=key.endsWith('.json')?'application/json':key.endsWith('.png')?'image/png':key.endsWith('.glb')?'model/gltf-binary':'application/octet-stream';
   return {bytes:decoded,type,wireBytes:packed.bytes};
  }catch(e){console.warn('CAS_PACKED_FALLBACK',key,String(e))}
 }
 const {bytes:b,type}=await editorDownload(editorDerived[key]?new URL(editorDerived[key].path,import.meta.url):url,m,key);editorReport(key,'verifying','network',m.bytes,m.bytes);
 if(!await valid(b,m))throw Error('immutable asset integrity '+key);
 return {bytes:b,type,wireBytes:m.bytes};
}
"""+s[end:]
 patch("const hit=await cacheRead(key);","editorReport(key,'checking','',0,m.bytes);\n  const hit=await optionalCache(()=>cacheRead(cacheKey),2500);")
 patch("const url=new URL(key,import.meta.url).href;","const url=new URL(key,import.meta.url).href;\n const sex=key.match(/(?:^|\\/)(female|male)(?=[_-])/i)?.[1];\n if(editorSex&&sex&&sex!==editorSex)throw Error('cross-sex resource blocked '+key);\n const cacheKey=editorDerived[key]?key+'@'+m.sha256:key;")
 patch("counts.hits++;return response(hit.bytes,hit.type)","counts.hits++;editorReport(key,'cached','cache',m.bytes,m.bytes);return response(hit.bytes,hit.type)")
 patch("await cacheDelete(key);","await optionalCache(()=>cacheDelete(cacheKey),2500);")
 patch("const {bytes:b,type}=await fetchOriginal(key,m,url);","let result;try{result=await fetchOriginal(key,m,url)}catch(e){editorReport(key,'error','network');throw e}\n const {bytes:b,type,wireBytes=m.bytes}=result;")
 patch("try{await cacheWrite(key,{bytes:b,type})}","editorReport(key,'saving','network',wireBytes,wireBytes);\n try{await optionalCache(()=>cacheWrite(cacheKey,{bytes:b,type}),3000)}")
 patch("return response(b,type)\n}","editorReport(key,'done','network',wireBytes,wireBytes);\n return response(b,type)\n}")
 p.write_text(s)
 # Use one verified asset namespace and compact donor receipt in editor/world.
 # Original release modules/GLBs remain byte-identical.
 world=stage/'world-g2-runtime-phase.mjs';w=world.read_text()
 def world_patch(old,new):
  nonlocal w
  require(w.count(old)==1,'world shared-cache anchor '+old)
  w=w.replace(old,new,1)
 world_patch("import {verifiedFetch} from './verified-cache.mjs';","import {verifiedFetch,worldAssetSession} from './editor-verified-cache.mjs';")
 world_patch("'./profiles.json'","'./editor-profiles-mob2.json'")
 world_patch("new URL('./body-worker.mjs',import.meta.url)","new URL('./editor-body-worker.mjs?mob=2e&cas-world-session='+encodeURIComponent(worldAssetSession||'')+(new URL(location.href).searchParams.get('cas-recovery')==='network'?'&cas-recovery=network':''),import.meta.url)")
 world_patch("if(p.hat){","if(p.hat&&(selected?selected.slots.headwear:color)){")
 world_patch("(r.slots.beard?.model||'viking')","(r.slots.beard?.model||(r.slots.moustache?'viking':null))")
 # A factory-qualified exact default is already the final body GLB.
 # Avoid re-running the garment composer and fetching all source inputs.
 world_patch("const q=await configureBody(base.sex,base.axes,base.outfitId);", """const exact=profiles.find(p=>p.sex===base.sex&&p.outfit===base.outfitId&&p.axes.every((v,i)=>v===base.axes[i]));
   const q=exact?{bytes:new Uint8Array(await (await verifiedFetch('./models/'+exact.name+'-body.glb')).arrayBuffer()),bodyPaths:exact.bodyPaths,garmentWeights:exact.garmentWeights}:await configureBody(base.sex,base.axes,base.outfitId);""")
 w=w.replace("},45000);","},240000);")
 world.write_text(w)
 # Cache the actual composed body bytes, not a second GPU entity. A bounded
 # pair of entries per outfit separates canonical contact-reference builds
 # from the most recently edited body. Validate the digest on every hit.
 worker=stage/mapping['body-worker.mjs'];w=worker.read_text()
 old="import {verifiedFetch} from './editor-verified-cache.mjs';"
 require(w.count(old)==1,'shared worker import')
 w=w.replace(old,"import {verifiedFetch,cacheRead,cacheWrite,optionalCache,editorReport} from './editor-verified-cache.mjs';\nimport {bodyIndex} from './editor-mobile-body-index.mjs?mob=2e';\nimport {assembleLattice,neededGridKeys} from './editor-mobile-lattice.mjs?mob=2e';")
 # Preserve existing I2 math. Only transport selected grid fields.
 w=w.replace('self.onmessage=async',"""async function mobileLattice(sex,axes){
 const meta=bodyIndex.lattice[sex],keys=neededGridKeys(weights(axes));
 const fields=await Promise.all(keys.map(async k=>{
  const path=meta.paths[k];if(!path)throw Error('missing lattice field '+k);
  return [k,new Uint8Array(await (await verifiedFetch('./'+path)).arrayBuffer())];
 }));
 return assembleLattice(meta,new Map(fields));
}
self.onmessage=async""",1)
 old="  const [body,lattice,garment,coverage,rig]=await Promise.all([input(sex+'-d1.glb'),input(sex+'-c.glb'),input(outfit+'-opaque.glb'),input(outfit+'-coverage.json',true),input('rig.json',true)]);\n  const bytes=configure({body,lattice,garment,coverage,rig,sex,axes}),g=parseGlb(bytes),j=g.j,gm=j.meshes[1];"
 require(w.count(old)==1,'shared worker composition anchor')
 w=w.replace(old,"""  const ref=sex==='female'?[1,-1,0]:[-1,1,0],isRef=axes.every((v,i)=>v===ref[i]);
  const key='composed-mob2-'+sex+'-'+outfit+'-'+(isRef?'reference':'latest'),label='generated/'+outfit+'.glb',axisKey=JSON.stringify(axes);
  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
  let bytes=null,hit=null;
  editorReport(label,'checking');
  try{hit=await optionalCache(()=>cacheRead(key),2500);if(hit?.axes===axisKey&&hit.bytes instanceof ArrayBuffer&&await digest(hit.bytes)===hit.sha256){bytes=new Uint8Array(hit.bytes);editorReport(label,'cached','cache',bytes.byteLength,bytes.byteLength)}}catch{}
  const reused=!!bytes,prebuiltPath=bodyIndex.prebuilt[JSON.stringify([sex,outfit,axes])];
  let prebuilt=false;
  if(!bytes&&prebuiltPath){
   // The immutable verified cache already owns these bytes: do not store
   // another generated-body copy or fetch composer inputs for this variant.
   bytes=new Uint8Array(await (await verifiedFetch('./'+prebuiltPath)).arrayBuffer());prebuilt=true;
   editorReport(label,'done','',bytes.byteLength,bytes.byteLength);
  }
  if(!bytes){
   const [body,lattice,garment,coverage,rig]=await Promise.all([input(sex+'-d1.glb'),mobileLattice(sex,axes),input(outfit+'-opaque.glb'),input(outfit+'-coverage.json',true),input('rig.json',true)]);
   editorReport(label,'generating');
   bytes=configure({body,lattice,garment,coverage,rig,sex,axes});
  }
  const g=parseGlb(bytes),j=g.j,gm=j.meshes[1];""")
 old="  self.postMessage({id,bytes,bodyPaths,garmentWeights},[bytes.buffer])"
 require(w.count(old)==1,'shared worker output anchor')
 w=w.replace(old,"""  if(!reused&&!prebuilt){
   const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
   try{await optionalCache(async()=>cacheWrite(key,{axes:axisKey,bytes:data,sha256:await digest(data)}),3000)}catch{}
   editorReport(label,'done','device',bytes.byteLength,bytes.byteLength);
  }
  self.postMessage({id,bytes,bodyPaths,garmentWeights},[bytes.buffer])""")
 worker.write_text(w)
 # Bump the generated import URLs as a unit: Safari may retain a previous
 # deployment's JS even after fetching a new entry HTML. The actual asset
 # keys remain stable and SHA-versioned in IndexedDB.
 modules=[stage/x for x in mapping.values()]+[world]
 for module in modules:
  source=module.read_text()
  # The editor runs in a newly-created iframe on every retry. Use the same
  # explicit engine URL as the parent game, rather than relying on WebKit's
  # per-document import-map resolution after iframe recreation. The shared
  # editor modules imported by world runtime must use that SAME engine URL.
  if module!=world:
   source=source.replace("'playcanvas'","'../vendor/playcanvas.mjs'").replace('"playcanvas"','"../vendor/playcanvas.mjs"')
   require(not re.search(r'''(?:from\s*|import\s*\(\s*)['"]playcanvas['"]''',source),'bare editor engine import '+module.name)
  for target in mapping.values():
   if target.endswith('body-worker.mjs'):continue
   source=source.replace("'./"+target+"'","'./"+target+"?mob=2e-r12-portrait3'").replace('"./'+target+'"','"./'+target+'?mob=2e-r12-portrait3"')
  module.write_text(source)
 html=stage/'editor.html';html.write_text(html.read_text().replace(mapping['browser_lab.mjs'],mapping['browser_lab.mjs']+'?mob=2e-r12-portrait3'))

def restore(archive,dest,notices):
 require(archive.stat().st_size==SIZE and sha(archive.read_bytes())==DIGEST,'release archive digest')
 with zipfile.ZipFile(archive) as z:
  raw=z.read('RELEASE-MANIFEST.json')
  require(sha(raw)==MANIFEST,'manifest digest')
  f=json.loads(raw)['files']
  require(len(f)==159 and set(z.namelist())==set(f)|{'RELEASE-MANIFEST.json'} and len(z.namelist())==160,'exact member set')
  require(all(safe(n) for n in f),'runtime allowlist')
  for i in z.infolist():require(stat.S_IFMT(i.external_attr>>16)==stat.S_IFREG,'nonregular archive member')
  for n,m in f.items():
   require(z.getinfo(n).file_size==m['bytes'],'member length '+n)
   require(sha(z.read(n))==m['sha256'],'member hash '+n)
  for n in LICENSES:require(z.read('licenses/'+n)==(notices/n).read_bytes(),'license mismatch '+n)
  require(not dest.exists(),'destination exists')
  dest.parent.mkdir(parents=True,exist_ok=True)
  with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
   stage=P(tmp)/'bundle';stage.mkdir()
   for n in sorted(f):
    p=stage/n;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(z.read(n))
   (stage/'RELEASE-MANIFEST.json').write_bytes(raw)
   phase_runtime(stage)
   editor_runtime(stage,f)
   stage.rename(dest)
 print('CAS_RUNTIME_VERIFIED',DIGEST,len(f))
if __name__=='__main__':
 self_test()
 test_html_modules()
 dest=P(sys.argv[1]);notices=P(__file__).resolve().parents[1]/'licenses/cas-a5'
 if len(sys.argv)>2:restore(P(sys.argv[2]),dest,notices)
 else:
  with tempfile.TemporaryDirectory() as t:
   archive=P(t)/'runtime.zip'
   with urllib.request.urlopen(URL,timeout=120) as r,archive.open('wb') as w:
    while True:
     b=r.read(1024*1024)
     if not b:break
     w.write(b);require(w.tell()<=SIZE,'oversized archive')
   restore(archive,dest,notices)
