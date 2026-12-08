import {readFileSync,writeFileSync} from 'node:fs';
import {loadHousehold,getActor,tickHousehold,chooseResidentAction} from '../src/household.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {residentIdsForSimulation,residentCollisionFree} from '../src/resident-activity-runtime.js';
import {buyMarketItem,storeMarketItem} from '../src/furniture-shop.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {chooseTvSofa} from '../src/tv-seating.js';
import {enqueueAction} from '../src/action-queue.js';
import {findPath,isWalkable} from '../src/navigation.js';
import {sportsFixtures} from '../src/sports-league.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const seed=JSON.parse(readFileSync(process.argv[2],'utf8'));
let base=loadHousehold(copy(seed.root));
for(const id of seed.ids.slice(0,2)){const p=proposeResidentAdmission(base,id);if(!p.ok)throw Error(p.reason);base=p.root;}
const actors=['alex','mira',...seed.ids.slice(0,2)];
for(const id of actors){getActor(base,id).autonomy.enabled=false;base.actionQueues.byResident[id]=[];}
base.paused=false;
const match=sportsFixtures(base.sportsWorld)[0];base.minutes=match.kickoff+35;
for(const id of actors){const a=getActor(base,id);a.minutes=base.minutes;Object.assign(a.needs,{energy:95,hunger:95,bladder:95,hygiene:95,social:95,fun:40});}
// Qualified fixture spawns must also satisfy the placement API's legacy nav view.
for(const id of actors){
 const points=[[-.8,.5],[0,-1.4],[-1.2,1.3],[2.5,2.9],[-3.2,0],[.5,3.2]];
 const p=points.map(([x,z])=>({x,z})).find(p=>isWalkable(p.x,p.z,base.world)&&isWalkable(p.x,p.z,{furniture:base.world.furniture,construction:base.world.construction})&&residentCollisionFree(base,id,p));
 if(!p)throw Error('valid spawn '+id);getActor(base,id).position=p;
}
const opts=r=>({residents:actors.map(id=>getActor(r,id).position),construction:r.world.construction,outdoors:r.world.outdoors});
const fixtures=[];
for(const [index,id] of actors.entries())for(const seated of [false,true]){
 const yaw=index*90;let chosen=null;const errors={};
 outer:for(const [x,z] of [[9,0],[10,0],[8,0],[11,1],[9,-1],[9,1],[7,0],[12,0]]){
  let r=loadHousehold(copy(base));
  // Standing deliberately has no eligible sofa. This uses the real store proposal.
  const stored=storeMarketItem(r.world.furniture,r.shop,'home-sofa-1',opts(r));
  if(!stored.ok)throw Error(stored.reason);r.world.furniture=stored.world;r.shop=stored.shop;
  const tv=buyMarketItem(r.world.furniture,r.shop,'legacy.tv',{x,z,yaw},opts(r));
  if(!tv.ok){errors[tv.reason]=(errors[tv.reason]||0)+1;continue;}r.world.furniture=tv.world;r.shop=tv.shop;
  let seatId=null;
  if(seated){
   const a=yaw*Math.PI/180,dx=-2.51,dz=1.245;
   const sofa=buyMarketItem(r.world.furniture,r.shop,'sofa.classic',{x:x+dx*Math.cos(a)-dz*Math.sin(a),z:z+dx*Math.sin(a)+dz*Math.cos(a),yaw},opts(r));
   if(!sofa.ok){errors[sofa.reason]=(errors[sofa.reason]||0)+1;continue;}r.world.furniture=sofa.world;r.shop=sofa.shop;seatId=sofa.instanceId;
   if(chooseTvSofa(r,id,tv.instanceId)?.sofaId!==seatId){errors.view=(errors.view||0)+1;continue;}
  }
  const approach=furnitureActionApproach(r.world,seated?'sofa':'tv',seatId||tv.instanceId);
  for(const [dx,dz] of [[0,1.1],[0,-1.1],[1.1,0],[-1.1,0],[1,1],[-1,-1]]){
   const c=loadHousehold(copy(r)),start={x:approach.x+dx,z:approach.z+dz};
   if(!isWalkable(start.x,start.z,c.world)||!residentCollisionFree(c,id,start)||!findPath(start,approach,c.world))continue;
   getActor(c,id).position=start;c.paused=false;
   if(!enqueueAction(c.actionQueues,id,{type:'object',actionId:'tv',targetInstanceId:tv.instanceId}))throw Error('enqueue');
   const probe=loadHousehold(copy(c));let walking=false,using=0,done=false;
   const legacy=['alex','mira'].includes(id);
   if(legacy){if(!chooseResidentAction(probe,'tv',false,id,tv.instanceId))continue;walking=getActor(probe,id).action?.phase==='walking';if((getActor(probe,id).action?.watchSeatInstanceId||null)!==seatId)continue;}
   else for(let i=0;i<1200;i++){tickHousehold(probe,.1);const a=getActor(probe,id).action;walking||=a?.id==='tv'&&a.phase==='walking';if(a?.id==='tv'&&a.phase==='using'){if((a.watchSeatInstanceId||null)!==seatId)throw Error('wrong native seat');using++;}if(using&&!a&&!probe.actionQueues.byResident[id].length){done=true;break;}}
   if(!walking||(!legacy&&(using<20||!done)))continue;
   if(!seated){c.minutes=seed.root.minutes;for(const who of actors)getActor(c,who).minutes=c.minutes;}
   c.paused=true;chosen={key:id+'-'+(seated?'seated':'standing'),id,seated,yaw,tvId:tv.instanceId,seatId,root:c,matchId:seated?match.id:null,preflight:{scope:legacy?'native-admission-and-path':'native-queue-full-cycle',walking,using,done},width:seated?390:320,height:seated?844:568,exit:seated?'complete':'cancel'};break outer;
  }
 }
 if(!chosen)throw Error('No real TV route '+id+'/'+seated+' '+JSON.stringify(errors));fixtures.push(chosen);
 console.log('TV_PREFLIGHT',chosen.key,chosen.yaw,JSON.stringify(chosen.preflight));
}
writeFileSync(process.argv[3],JSON.stringify({key:seed.key,tour:seed.tour,fixtures}));
