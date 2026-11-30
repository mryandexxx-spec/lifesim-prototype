import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('A5 G2 transport reuses native action, actual furniture and existing shared controller',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(s,/import\('\.\.\/a5-preview\/world-g2-runtime-phase\.mjs'\)/);
 assert.match(s,/action\.phase==='using'&&\['sofa','seat'\]\.includes\(action\.id\)\?action\.targetInstanceId:null/);
 assert.match(s,/diningStage==='eating'\?action\.diningSeatInstanceId:null/);
 assert.match(s,/makeSofaSeat\(target\)/);
 assert.match(s,/outdoorBenchSurface\(game\.world,target\)/);
 assert.match(s,/a5World\.update\(id,node,pose,getActor\(game,id\)/);
 assert.match(s,/targetId:target,elapsed:action\.elapsed,duration:ACTIONS\[action\.id\]\?\.duration/);
 const controller=read('src/meshy-seat-runtime.js');
 assert.match(controller,/footIK=true,footPlant=false,groundedTargets=null/);
 assert.match(controller,/groundedTargets\?groundedTargets\(\{seat,scale\}\):seatGroundedAnkleTargets/);
});
test('integrated runtime release is pinned and carries a separate Meshy notice',()=>{
 const s=read('scripts/stage-cas-runtime.py');
 assert.match(s,/cas-runtime-v2\/lifesim-cas-runtime-v2\.zip/);
 assert.match(s,/26ac90b30c690e31baf1dcf2b252d19b1527c99fbf9f8a479beb2ae3e8d8c5e8/);
 assert.match(s,/len\(f\)==159/);
 assert.match(s,/Meshy-Service-Assets-NOTICE\.txt/);
 assert.match(read('licenses/cas-a5/Meshy-Service-Assets-NOTICE.txt'),/no separate redistribution rights are granted/);
});

import {g2SeatSourceTime,G2_SOURCE_DURATION,G2_CONTACT_BOUNDARY,G2_RISE_ANCHOR} from '../src/a5-g2-phase.mjs';
test('G2 playback keeps the whole original track and aligns the existing contact boundary with the authored rise',()=>{
 assert.equal(g2SeatSourceTime(1),0);
 assert.equal(g2SeatSourceTime(0),G2_SOURCE_DURATION);
 assert.equal(g2SeatSourceTime(G2_CONTACT_BOUNDARY),G2_RISE_ANCHOR);
 assert.ok(Math.abs(g2SeatSourceTime(.55-1e-8)-g2SeatSourceTime(.55+1e-8))<1e-6);
 let prev=G2_SOURCE_DURATION;
 for(let i=0;i<=1000;i++){
  const w=i/1000,t=g2SeatSourceTime(w);
  assert.ok(t<=prev+1e-9&&t>=0&&t<=G2_SOURCE_DURATION);
  if(w>.55)assert.ok(t<2);
  prev=t;
 }
 assert.throws(()=>g2SeatSourceTime(NaN),RangeError);
 assert.throws(()=>g2SeatSourceTime(1.1),RangeError);
 const stage=read('scripts/stage-cas-runtime.py');
 assert.match(stage,/time=g2SeatSourceTime\(weight\)/);
 assert.match(stage,/world-g2-seat-phase\.mjs/);
});

test('G2 marker transfer and QA framing use actual configured geometry without replacing the frozen solver',()=>{
 const s=read('scripts/stage-cas-runtime.py');
 assert.match(s,/transferSeatMarker\(referenceBytes,bytes,bank,m.contact\)/);
 assert.match(s,/configureBody\(p.sex,p.sex==='female'\?\[1,-1,0\]:\[-1,1,0\],p.outfit\)/);
 assert.match(s,/candidate.seatSetupError=String\(e\)/);
 assert.match(read('src/game.js'),/focusSeat\(id\).*casSeatContact/);
});
