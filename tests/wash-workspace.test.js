import test from 'node:test';
import assert from 'node:assert/strict';
import {WASH_WORKSPACE as P,WASH_ASSETS,washProfileForSpec,washProfileForSku,washPalmTarget,washReachBudget} from '../src/wash-workspace.mjs';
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
