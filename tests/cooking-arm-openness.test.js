import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as pc from 'playcanvas';

// Captured real rig geometry from PR561 kitchen artifact. They are mathematical
// fixtures, not a browser or skin/body collision substitute. Both CAS rigs and
// both native rigs are represented; four original cardinal fixture rotations.
const rigs=[
 {
  "name": "copper-pose-alex-180",
  "shoulder": [
   11.475992202758789,
   1.6378250122070312,
   2.3372340202331543
  ],
  "otherShoulder": [
   11.099133491516113,
   1.6233315467834473,
   2.337232828140259
  ],
  "upper": 0.24720035567956994,
  "lower": 0.2633648575293926,
  "coefficients": [
   -0.5201679520827212,
   -0.09335584847052072,
   -0.02394175276351341
  ],
  "bowlCenter": [
   11.043961652630088,
   1.13,
   1.63538538609
  ],
  "localX": [
   -1.0,
   0.0,
   0.0
  ],
  "localZ": [
   0.0,
   0.0,
   -1.0
  ]
 },
 {
  "name": "copper-pose-mira-270",
  "shoulder": [
   10.436142921447754,
   1.582222580909729,
   1.6506909132003784
  ],
  "otherShoulder": [
   10.43620777130127,
   1.5770158767700195,
   1.3557614088058472
  ],
  "upper": 0.2454451928881178,
  "lower": 0.25385983746161384,
  "coefficients": [
   -0.5201679680176878,
   -0.07546681675108989,
   -0.028532127787932713
  ],
  "bowlCenter": [
   11.164614804644863,
   1.13,
   1.243961461895226
  ],
  "localX": [
   0.0,
   0.0,
   -1.0
  ],
  "localZ": [
   1.0,
   -0.0,
   0.0
  ]
 },
 {
  "name": "copper-pose-resident_3-0",
  "shoulder": [
   11.08725357055664,
   1.5958123207092285,
   0.5440797209739685
  ],
  "otherShoulder": [
   11.51274585723877,
   1.5958095788955688,
   0.5440771579742432
  ],
  "upper": 0.29651316218832785,
  "lower": 0.2725758799378289,
  "coefficients": [
   -0.5201687628086703,
   -0.083521510128342,
   -0.020578895191595517
  ],
  "bowlCenter": [
   11.556038728839638,
   1.13,
   1.36461461391
  ],
  "localX": [
   1.0,
   0.0,
   0.0
  ],
  "localZ": [
   0.0,
   0.0,
   1.0
  ]
 },
 {
  "name": "copper-pose-resident_4-90",
  "shoulder": [
   12.219030380249023,
   1.6287332773208618,
   1.290117621421814
  ],
  "otherShoulder": [
   12.219021797180176,
   1.6287479400634766,
   1.709881067276001
  ],
  "upper": 0.32838058933533804,
  "lower": 0.30268521914533536,
  "coefficients": [
   -0.5201678902574952,
   -0.09156114351272587,
   -0.021945892652017563
  ],
  "bowlCenter": [
   11.435385576824864,
   1.13,
   1.756038538104774
  ],
  "localX": [
   0.0,
   0.0,
   1.0
  ],
  "localZ": [
   -1.0,
   0.0,
   0.0
  ]
 }
];
const source=readFileSync(new URL('../src/a5-kitchen-motion.mjs',import.meta.url),'utf8');
const begin=source.indexOf(' function copperElbowPoseOriginal('),end=source.indexOf('\n function copperCookingPose(',begin);
assert(begin>=0&&end>begin,'extract the actual shared cooking planner');
const {copperElbowPoseOriginal,copperOpennessBlend,copperElbowPose}=new Function('pc',source.slice(begin,end)+'\nreturn {copperElbowPoseOriginal,copperOpennessBlend,copperElbowPose};')(pc);
const V=a=>new pc.Vec3(...a);
function frame(r,elapsed,multiplier){
 const shoulder=V(r.shoulder),other=V(r.otherShoulder),lateral=shoulder.clone().sub(other);lateral.y=0;
 const width=lateral.length();lateral.normalize();const phase=elapsed*2*Math.PI/3.2;
 const bowl=V(r.bowlCenter).add(V(r.localX).mulScalar(.018*Math.sin(phase))).add(V(r.localZ).mulScalar(.018*Math.cos(phase)));
 const aim=Math.max(width*multiplier,.47288*1.1*.8),across=bowl.clone().sub(shoulder).sub(lateral.clone().mulScalar(aim)).normalize();
 const down=new pc.Vec3(0,-1,0);down.sub(across.clone().mulScalar(down.dot(across))).normalize();
 const forward=new pc.Quat().setFromAxisAngle(across,-75).transformVector(down).normalize(),normal=new pc.Vec3().cross(forward,across).normalize();
 const [ca,cf,cn]=r.coefficients,wrist=bowl.clone().add(across.clone().mulScalar(ca)).add(forward.clone().mulScalar(cf)).add(normal.mulScalar(cn));
 return {shoulder,other,lateral,bowl,wrist,forward};
}
for(const r of rigs)test('cooking arm opens without a wrist failure or branch flip: '+r.name,()=>{
 let first=null,previous=null,oldViolations=0,maximumStep=0;
 for(let i=0;i<=512;i++){
  const elapsed=i*3.2/512,original=frame(r,elapsed,1.1);
  const old=copperElbowPoseOriginal(original.shoulder,original.other,original.wrist,original.forward,r.upper,r.lower);
  const openness=copperOpennessBlend(original.shoulder,original.other,old.elbow,r.upper);
  const next=frame(r,elapsed,openness.aimMultiplier),result=copperElbowPose(next.shoulder,next.other,next.wrist,next.forward,r.upper,r.lower,old.elbow,openness.blend);
  assert(result.reachable);assert.equal(result.opennessFailure,null);
  assert(result.wristAngle<=53+1e-8,'retain margin below existing55deg acceptance');
  assert(result.wristSide>.025);assert(result.elbowSide>.03);assert(result.reachMargin>=0);
  assert(result.upperForward>=0&&result.openingAngle<=40+1e-8,'upper-arm openness');
  assert(Math.abs(result.elbow.distance(next.shoulder)-r.upper)<1e-8);assert(Math.abs(result.elbow.distance(next.wrist)-r.lower)<1e-8);
  const bodyForward=new pc.Vec3().cross(original.lateral.clone().mulScalar(-1),new pc.Vec3(0,1,0)),delta=old.elbow.clone().sub(original.shoulder);
  if(Math.atan2(-delta.dot(original.lateral),delta.dot(bodyForward))*180/Math.PI>40+1e-6)oldViolations++;
  if(previous)maximumStep=Math.max(maximumStep,result.elbow.distance(previous));
  first??=result.elbow.clone();previous=result.elbow.clone();
 }
 assert(oldViolations>0,'negative control: the rejected prior pose fails this criterion');
 assert(maximumStep<.01,'bounded neighboring phases must not select opposite elbow arcs');
 assert(first.distance(previous)<1e-9,'the loop is periodic and stateless');
});
test('impossible cooking arm remains explicitly unqualified',()=>{
 const r=rigs[0],f=frame(r,0,1.1),old=copperElbowPoseOriginal(f.shoulder,f.other,f.wrist,f.forward,r.upper,r.lower);
 const result=copperElbowPose(f.shoulder,f.other,f.wrist,f.forward,.01,.01,old.elbow,.5);
 assert.equal(result.reachable,false);assert.equal(typeof result.opennessFailure,'string');
});
