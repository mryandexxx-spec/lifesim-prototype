import test from 'node:test';
import assert from 'node:assert/strict';
import {WASH_WORKSPACE as P,WASH_ASSETS,washProfileForSpec,washProfileForSku,washPalmTarget,washReachBudget,washHandKnuckles,washCenterAllowed,chooseWashCenter} from '../src/wash-workspace.mjs';
test('wash workspace has no production geometry admission until exact compatible data',()=>{
 assert.deepEqual(Object.keys(WASH_ASSETS),[]);
 for(const sku of ['sink.farm','sink.steel','sink.future',null])assert.equal(washProfileForSku(sku),null);
 const sha='a'.repeat(64),assets={[sha]:{assetFile:'control.glb',bytes:100}};
 const s={sku:'sink.arbitrary',prefabId:'sink',authoredSpace:'instance-local',mount:'floor',orientation:'upright',rotationY:0,sha256:sha,assetFile:'control.glb',bytes:100};
 assert.equal(washProfileForSpec(s,assets),P);
 assert.equal(washProfileForSpec({...s,sku:'other'},assets),P);
 for(const patch of [{sha256:'b'.repeat(64)},{prefabId:'prep'},{bytes:101},{assetFile:'other.glb'},{rotationY:90},{authoredSpace:undefined}])
  assert.equal(washProfileForSpec({...s,...patch},assets),null);
});
test('both hands target distinct real faces of the same horizontal plate, bounded and periodic',()=>{
 for(let i=0;i<=96;i++){
  const t=P.period*i/96,r=washPalmTarget('R',t,.08,.115),l=washPalmTarget('L',t,.08,.115);
  for(const p of [r,l]){
   assert.ok(Math.hypot(p.anchor[0]-P.center[0],p.anchor[2]-P.center[2])<P.radius);
   assert.ok(Math.abs(Math.hypot(...p.forward)-1)<1e-12);
   assert.ok(Math.abs(p.forward.reduce((s,v,k)=>s+v*p.across[k],0))<1e-12);
   assert.ok(Math.abs(p.anchor[1]-p.wrist[1]-(p.side==='R'?1:-1)*.08*.16)<1e-12);
  }
  assert.equal(r.anchor[1],P.center[1]-P.thickness/2);
  assert.equal(l.anchor[1],P.center[1]+P.thickness/2);
  assert.ok(l.anchor[0]-r.anchor[0]>=.09);
 }
 const a=washPalmTarget('L',0,.08,.115),b=washPalmTarget('L',P.period,.08,.115);
 assert.ok(Math.hypot(...a.anchor.map((v,i)=>v-b.anchor[i]))<1e-12);
 assert.equal(washPalmTarget('X',0,.08,.115),null);
 assert.equal(washPalmTarget('R',0,.001,.115),null);
});
test('whole-stroke reach admits plausible short arms and rejects unreachable without stretch',()=>{
 const arms=[{side:'R',shoulder:[-.18,1.50,-.59],length:.499,width:.08,palmLength:.115},
 {side:'L',shoulder:[.18,1.50,-.59],length:.508,width:.08,palmLength:.115}];
 const good=washReachBudget(arms);assert.ok(good.reachable,good);
 const bad=washReachBudget(arms.map(a=>({...a,shoulder:[a.shoulder[0],1.6,-1.05]})));
 assert.equal(bad.reachable,false);
 assert.equal(washReachBudget([null,null]),null);
});

test('actual wash knuckle resolver uses exact bilateral Mixamo Hand names and preserves CAS naming',()=>{
 const nativeNames=['mixamorig:RightHandIndex1','mixamorig:RightHandMiddle1','mixamorig:RightHandRing1','mixamorig:RightHandPinky1',
  'mixamorig:LeftHandIndex1','mixamorig:LeftHandMiddle1','mixamorig:LeftHandRing1','mixamorig:LeftHandPinky1'];
 const actualBones=new Map(nativeNames.map(name=>[name,{name}]));
 const calls=[],model={findByName(name){calls.push(name);return actualBones.get(name)||null;}};
 for(const [side,expected] of [['R',nativeNames.slice(0,4)],['L',nativeNames.slice(4)]]){
  assert.deepEqual(washHandKnuckles(model,new Map(),side).map(b=>b.name),expected);
 }
 assert.deepEqual(calls,nativeNames,'no missing Hand segment or wrong-side lookup');
 actualBones.delete('mixamorig:LeftHandRing1');
 assert.equal(washHandKnuckles(model,new Map(),'L'),null,'missing actual bone fails closed');
 const casNames=['finger2-1.R','finger3-1.R','finger4-1.R','finger5-1.R','finger2-1.L','finger3-1.L','finger4-1.L','finger5-1.L'];
 const cas=new Map(casNames.map(name=>[name,{name}]));
 assert.deepEqual(washHandKnuckles(null,cas,'R').map(b=>b.name),casNames.slice(0,4));
 assert.deepEqual(washHandKnuckles(null,cas,'L').map(b=>b.name),casNames.slice(4));
 assert.equal(washHandKnuckles(null,cas,'X'),null);
});

test('measured failed native workspace admits a bounded common center without extending limbs or reducing margin',()=>{
 // Real R2 trace, Alex at elapsed 1.2, after the 35-degree candidate.
 // Numeric fixture is an independent regression, not a per-actor tuning table.
 const arms=[
  {side:'R',shoulder:[-.14461517333984375,1.5404651165008545,-.6715321540832535],length:.5105649900361433,width:.08087474526731034,palmLength:.1296612307520283},
  {side:'L',shoulder:[.24762439727783203,1.555611252784729,-.6716973781585711],length:.5204916741922474,width:.08087489794292019,palmLength:.11928569134293267}
 ];
 assert.ok(washReachBudget(arms).margin<-.06);
 const plan=chooseWashCenter(arms);assert.ok(plan);
 assert.ok(washCenterAllowed(plan.center));assert.ok(plan.budget.margin>=P.planningMargin-1e-8);
 assert.deepEqual(chooseWashCenter(structuredClone(arms)),plan);
 assert.equal(chooseWashCenter(arms.map(a=>({...a,shoulder:[a.shoulder[0],1.6,-1.05]}))),null);
 const nominal=[{side:'R',shoulder:[-.20,1.50,-.54],length:.569,width:.075,palmLength:.11},
  {side:'L',shoulder:[.20,1.50,-.54],length:.569,width:.075,palmLength:.11}];
 assert.deepEqual(chooseWashCenter(nominal).center,[...P.center]);
 assert.equal(washCenterAllowed([0,1.31,-.17]),false);
 assert.equal(washCenterAllowed([0,1.18,-.21]),false);
});
