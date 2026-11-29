import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('A5 G2 transport reuses native action, actual furniture and existing shared controller',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(s,/import\('\.\.\/a5-preview\/world-g2-runtime\.mjs'\)/);
 assert.match(s,/action\?\.phase==='using'&&\['sofa','seat'\]\.includes\(action\.id\)&&action\.targetInstanceId\?makeSofaSeat\(action\.targetInstanceId\):null/);
 assert.match(s,/a5World\.update\(id,node,pose,getActor\(game,id\)/);
 assert.match(s,/targetId:action\.targetInstanceId,elapsed:action\.elapsed,duration:ACTIONS\[action\.id\]\?\.duration/);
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
