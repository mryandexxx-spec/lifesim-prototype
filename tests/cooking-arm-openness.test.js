import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as pc from 'playcanvas';
import {solveTwoBoneTargets} from '../src/interaction-anchors.js';
// Captured real rig lengths/hand geometry; the CAS shoulders are transformed
// through the same existing owned spine pivot to the common25deg working lean.
// This mathematical preflight does not certify rendered skin or artistic quality.
const rigs=[
 {
  "name": "copper-pose-alex-180",
  "shoulder": [
   -0.17599201202392578,
   1.6378250122070312,
   -0.8372340202331556
  ],
  "otherShoulder": [
   0.20086669921875,
   1.6233315467834473,
   -0.8372328281402601
  ],
  "upper": 0.24720035567956994,
  "lower": 0.2633648575293926,
  "coefficients": [
   -0.5201680513339844,
   -0.093355948370755,
   -0.0239416709899617
  ],
  "bowlCenter": [
   0.256038538104774,
   1.13,
   -0.13538538609
  ]
 },
 {
  "name": "copper-pose-mira-270",
  "shoulder": [
   -0.15069091320038064,
   1.582222580909729,
   -0.8638572692871094
  ],
  "otherShoulder": [
   0.1442385911941506,
   1.5770158767700195,
   -0.8637924194335938
  ],
  "upper": 0.2454451928881178,
  "lower": 0.25385983746161384,
  "coefficients": [
   -0.5201675140444566,
   -0.07546648261389123,
   -0.028532100933493686
  ],
  "bowlCenter": [
   0.256038538104774,
   1.13,
   -0.13538538609
  ]
 },
 {
  "name": "copper-pose-resident_3-0",
  "shoulder": [
   -0.21274662017822266,
   1.5666815640283143,
   -0.8780069218002527
  ],
  "otherShoulder": [
   0.21274566650390625,
   1.5666792569122199,
   -0.8780098821591945
  ],
  "upper": 0.29651316218832785,
  "lower": 0.2725758799378289,
  "coefficients": [
   -0.5201684780952487,
   -0.08352221522311479,
   -0.02057877385960549
  ],
  "bowlCenter": [
   0.256038538104774,
   1.13,
   -0.13538538609
  ]
 },
 {
  "name": "copper-pose-resident_4-90",
  "shoulder": [
   -0.20988237857818337,
   1.5987402107522488,
   -0.8388093100353625
  ],
  "otherShoulder": [
   0.20988106727600364,
   1.598753350298832,
   -0.8387985388976595
  ],
  "upper": 0.32838058933533804,
  "lower": 0.30268521914533536,
  "coefficients": [
   -0.5201675311638304,
   -0.0915643143366432,
   -0.02194844663361219
  ],
  "bowlCenter": [
   0.256038538104774,
   1.13,
   -0.13538538609
  ]
 }
];
const source=readFileSync(new URL('../src/a5-kitchen-motion.mjs',import.meta.url),'utf8');
const begin=source.indexOf(' function copperArmWorkspace('),end=source.indexOf('\n function copperCookingPose(',begin);
assert(begin>=0&&end>begin);
const {copperArmWorkspace}=new Function('pc',source.slice(begin,end)+'\nreturn {copperArmWorkspace};')(pc);
const V=a=>new pc.Vec3(...a);
for(const rig of rigs)test('whole cooking arm stays outside shoulder and remains continuous: '+rig.name,()=>{
 let first=null,previous=null,maxElbowStep=0,maxWristStep=0,maxFrameStep=0;
 for(let i=0;i<=512;i++){
  const phase=i*2*Math.PI/512,bowl=V(rig.bowlCenter).add(new pc.Vec3(.018*Math.sin(phase),0,.018*Math.cos(phase)));
  const shoulder=V(rig.shoulder),other=V(rig.otherShoulder);
  const result=copperArmWorkspace(shoulder,other,bowl,rig.upper,rig.lower,rig.coefficients);
  assert(result.reachable,result.opennessFailure);assert.equal(result.opennessFailure,null);
  assert(result.upperInward<=0,'elbow must not fold medially across torso');
  assert(result.upperForward>0&&result.elbow.y<shoulder.y,'forward/downward working elbow');
  assert(result.wristAngle<=53+1e-8,'leave margin under existing55deg gate');
  assert(result.reachMargin>=0&&result.wristSide>.025);
  assert(Math.abs(result.elbow.distance(shoulder)-rig.upper)<1e-8);
  assert(Math.abs(result.elbow.distance(result.wrist)-rig.lower)<1e-8);
  const rigid=bowl.clone().add(result.across.clone().mulScalar(rig.coefficients[0]))
   .add(result.forward.clone().mulScalar(rig.coefficients[1])).add(result.normal.clone().mulScalar(rig.coefficients[2]));
  assert(rigid.distance(result.wrist)<1e-8,'accepted relative hand/tool offset is rigid');
  assert(Math.abs(new pc.Vec3().cross(result.forward,result.across).dot(result.normal)-1)<1e-8,'never mirror the grip frame');
  if(previous){
   maxElbowStep=Math.max(maxElbowStep,result.elbow.distance(previous.elbow));
   maxWristStep=Math.max(maxWristStep,result.wrist.distance(previous.wrist));
   maxFrameStep=Math.max(maxFrameStep,result.across.distance(previous.across),result.forward.distance(previous.forward));
  }
  first??=result;previous=result;
  // Cardinal furniture rotations must preserve the same measured workspace.
  if(i%128===0)for(const yaw of [90,180,270]){
   const q=new pc.Quat().setFromEulerAngles(0,yaw,0),rotate=v=>q.transformVector(v);
   const turned=copperArmWorkspace(rotate(shoulder),rotate(other),rotate(bowl),rig.upper,rig.lower,rig.coefficients);
   assert(turned.reachable);assert(turned.elbow.distance(rotate(result.elbow))<1e-8);assert(turned.wrist.distance(rotate(result.wrist))<1e-8);
  }
 }
 assert(maxElbowStep<.005&&maxWristStep<.005&&maxFrameStep<.02,'no branch flip across the stirring orbit');
 assert(first.elbow.distance(previous.elbow)<1e-9&&first.wrist.distance(previous.wrist)<1e-9,'stateless periodic motion');
});
test('impossible whole-arm workspace is explicitly unqualified',()=>{
 const r=rigs[0],result=copperArmWorkspace(V(r.shoulder),V(r.otherShoulder),V(r.bowlCenter),.01,.01,r.coefficients);
 assert.equal(result.reachable,false);assert.equal(typeof result.opennessFailure,'string');
});
test('cooking upper arm transports the source elbow hinge plane without arbitrary roll',()=>{
 const root=new pc.Entity(),upper=new pc.Entity(),fore=new pc.Entity(),hand=new pc.Entity();root.addChild(upper);upper.addChild(fore);fore.addChild(hand);
 upper.setEulerAngles(20,35,-10);fore.setLocalPosition(0,-.3,0);hand.setLocalPosition(0,-.24,.14);
 const names=new Map([['upperarm01.R',upper],['lowerarm01.R',fore],['wrist.R',hand]]);
 const s=upper.getPosition().clone(),e=fore.getPosition().clone(),w=hand.getPosition().clone(),sourceQ=upper.getRotation().clone();
 const sourceNormal=new pc.Vec3().cross(e.clone().sub(s),w.clone().sub(e)).normalize();
 const a={wrapper:root};
 const start=source.indexOf(' function turn('),finish=source.indexOf('\n // Cooking is',start);
 assert(start>=0&&finish>start);
 const api=new Function('pc','solveTwoBoneTargets','names','a',`
  const from=new pc.Vec3(),to=new pc.Vec3(),swing=new pc.Quat(),rotation=new pc.Quat();
  const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite),vec=v=>({x:v.x,y:v.y,z:v.z});
  let cookPose={};
  ${source.slice(start,finish)}
  return {reach,pose:()=>cookPose};
 `)(pc,solveTwoBoneTargets,names,a);
 const error=api.reach('R',{x:.15,y:-.25,z:.35},new pc.Vec3(.15,-.15,.2));assert(error<1e-6);
 const afterE=fore.getPosition().clone(),afterW=hand.getPosition().clone();
 const actualNormal=new pc.Vec3().cross(afterE.clone().sub(s),afterW.clone().sub(afterE)).normalize();
 const delta=new pc.Quat().mul2(upper.getRotation(),sourceQ.clone().invert());
 assert(delta.transformVector(sourceNormal).distance(actualNormal)<1e-5,'source hinge normal must follow the actual upper rotation');
 assert.equal(api.pose().armSource.hingeFallback,null);
 const oldSwing=new pc.Quat().setFromDirections(e.clone().sub(s).normalize(),afterE.clone().sub(s).normalize());
 assert(oldSwing.transformVector(sourceNormal).distance(actualNormal)>.1,'negative control: shortest swing alone loses hinge alignment');
 root.destroy();
});
