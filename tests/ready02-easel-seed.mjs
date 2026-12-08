import {readFileSync,writeFileSync} from 'node:fs';
import {loadHousehold,getActor,tickHousehold,chooseResidentAction,enableArtMarketPilot} from '../src/household.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {residentCollisionFree} from '../src/resident-activity-runtime.js';
import {buyMarketItem} from '../src/furniture-shop.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {enqueueAction} from '../src/action-queue.js';
import {findPath,isWalkable} from '../src/navigation.js';
import {PAINT_ACTIVITY_ID} from '../src/painting.js';
const copy=x=>JSON.parse(JSON.stringify(x)),seed=JSON.parse(readFileSync(process.argv[2],'utf8'));
let base=loadHousehold(copy(seed.root));
for(const id of seed.ids.slice(0,2)){const p=proposeResidentAdmission(base,id);if(!p.ok)throw Error(p.reason);base=p.root;}
const ids=['alex','mira',...seed.ids.slice(0,2)],fixtures=[];
for(const id of ids){const a=getActor(base,id);a.autonomy.enabled=false;a.action=null;base.actionQueues.byResident[id]=[];a.activitySession=null;Object.assign(a.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:40,social:95});}
base.paused=false;if(!enableArtMarketPilot(base))throw Error('art market');
for(const id of ids){const points=[[-.8,.5],[0,-1.4],[-1.2,1.3],[2.5,2.9],[-3.2,0],[.5,3.2]].map(([x,z])=>({x,z}));const p=points.find(p=>isWalkable(p.x,p.z,base.world)&&isWalkable(p.x,p.z,{furniture:base.world.furniture,construction:base.world.construction})&&residentCollisionFree(base,id,p));if(!p)throw Error('spawn '+id);getActor(base,id).position=p;}
for(const [index,id] of ids.entries())for(const exit of ['complete','cancel']){
 const yaw=index*90;let chosen=null;
 outer:for(const [x,z] of [[9,0],[10,0],[8,0],[11,1],[9,-1],[9,1],[7,0],[12,0]]){
  let r=loadHousehold(copy(base));const opts={residents:ids.map(w=>getActor(r,w).position),construction:r.world.construction,outdoors:r.world.outdoors};
  const tx=buyMarketItem(r.world.furniture,r.shop,'easel.starter',{x,z,yaw},opts);if(!tx.ok)continue;r.world.furniture=tx.world;r.shop=tx.shop;
  const goal=furnitureActionApproach(r.world,'paint',tx.instanceId);
  for(const [dx,dz] of [[0,1.2],[0,-1.2],[1.2,0],[-1.2,0],[1,1],[-1,-1]]){
   const c=loadHousehold(copy(r)),start={x:goal.x+dx,z:goal.z+dz};if(!isWalkable(start.x,start.z,c.world)||!residentCollisionFree(c,id,start)||!findPath(start,goal,c.world))continue;
   getActor(c,id).position=start;const command={type:'activity',activityId:PAINT_ACTIVITY_ID,contentId:'painting.hills',targetInstanceId:tx.instanceId,paintMode:'speculative',paintExpectedPrice:20};if(!enqueueAction(c.actionQueues,id,command))throw Error('enqueue');
   const probe=loadHousehold(copy(c));let walking=false,using=0,done=false;
   if(index<2){if(!chooseResidentAction(probe,'paint',false,id,tx.instanceId,PAINT_ACTIVITY_ID,command.contentId,null,null,null,false,false,'speculative',20))continue;walking=getActor(probe,id).action?.phase==='walking';}
   else for(let j=0;j<1200;j++){tickHousehold(probe,.1);const a=getActor(probe,id);walking||=a.action?.id==='paint'&&a.action.phase==='walking';using+=a.action?.id==='paint'&&a.action.phase==='using'?1:0;if(a.createdWorks?.length===1&&!a.action){done=true;break;}}
   if(!walking||(index>=2&&(!done||using<20)))continue;
   c.paused=true;chosen={key:id+'-'+exit,id,yaw,easelId:tx.instanceId,exit,width:exit==='complete'?390:320,height:exit==='complete'?844:568,root:c,start,goal,command,preflight:{scope:index<2?'admission-and-path':'native-queue-full-cycle',walking,using,done}};break outer;
  }
 }
 if(!chosen)throw Error('no native easel route '+id+'/'+exit);fixtures.push(chosen);console.log('EASEL_PREFLIGHT',chosen.key,JSON.stringify(chosen.preflight));
}
writeFileSync(process.argv[3],JSON.stringify({key:seed.key,tour:seed.tour,fixtures}));
