/** Shared exact LP03-D2/D3 starting world. No new runtime or save fields. */
import assert from 'node:assert/strict';
import {newGame} from '../src/simulation.js';
import {newHousehold,loadHousehold,getActor,enableArtMarketPilot} from '../src/household.js';
import {nearestWalkable,findPath,isWalkable,ACTOR_RADIUS} from '../src/navigation.js';
import {residentIdsForSimulation,residentCollisionFree} from '../src/resident-activity-runtime.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {chooseReadingSeat} from '../src/reading-journey.js';
import {chooseMusicListeningSpot} from '../src/music-listening.js';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {bothHobbies,profile as matchedProfile} from './lp-03-b3-fixture.mjs';
const clone=x=>JSON.parse(JSON.stringify(x));
function resident(id,name,position){
  const actor=newGame();
  actor.personality.name=name;
  actor.position={...position};
  return {id,identity:{firstName:name,lastName:'Ладный',lifeStage:'adult'},actor};
}
export function withPopulation({fourthAtHome=true}={}){
  const root=newHousehold();
  root.autonomy.enabled=false;root.otherSim.autonomy.enabled=false;
  const three=nearestWalkable({x:-3.2,z:2.6},root.world);
  const four=nearestWalkable({x:3.5,z:2.6},root.world);
  root.population={
    schema:1,nextResidentSerial:5,
    residentsById:{
      resident_3:resident('resident_3','Вера',three),
      resident_4:resident('resident_4','Игорь',four)
    },
    linksByResident:{
      alex:{familyId:'family_1',dwellingId:'dwelling_1'},
      mira:{familyId:'family_2',dwellingId:'dwelling_1'},
      resident_3:{familyId:'family_1',dwellingId:'dwelling_1'},
      resident_4:{familyId:'family_1',dwellingId:fourthAtHome?'dwelling_1':'dwelling_2'}
    },
    kinship:[]
  };
  return loadHousehold(clone(root));
}

export function d2Seed(n,{historicInvalidSpawn=false}={}){
 const {root,items}=bothHobbies();
 if(n===4)root.population=clone(withPopulation().population);
 const ids=residentIdsForSimulation(root);
 const first=findMarketPlacement(root.world.furniture,root.shop,'easel.starter');
 const poses=[first,...[6.4,8.4,10.5,12.2,0,-1.5,2.8].flatMap(x=>
   [-2.3,0,2.3,3.5].flatMap(z=>[0,90,180,270].map(yaw=>({x,z,yaw}))))].filter(Boolean);
 let placed=null;
 for(const pose of poses){
   const tx=buyMarketItem(root.world.furniture,root.shop,'easel.starter',pose);
   if(!tx.ok)continue;
   const trial=loadHousehold(clone({...root,world:{...root.world,furniture:tx.world},shop:tx.shop}));
   const shelf=furnitureActionApproach(trial.world,'hobby',items.books);
   const easel=furnitureActionApproach(trial.world,'paint',tx.instanceId);
   if(ids.every(id=>{
     const a=getActor(trial,id);
     return shelf&&easel&&findPath(a.position,shelf,trial.world)&&
       findPath(a.position,easel,trial.world)&&chooseReadingSeat(trial,id,items.books)&&
       chooseMusicListeningSpot(trial.world,a.position,items.music);
   })){placed=tx;break;}
 }
 assert.ok(placed,'three-hobby common layout '+n);
 root.world.furniture=placed.world;root.shop=placed.shop;
 assert.ok(enableArtMarketPilot(root));
 let seed=loadHousehold(clone(root));
 // Qualify spawn points against the FINAL purchased world, not the
 // unfurnished starting room. Preserve the historic invalid fixture only
 // for the explicit D4/D5 causal regression, never for qualification.
 if(!historicInvalidSpawn){
   const shelf=furnitureActionApproach(seed.world,'hobby',items.books);
   const easel=furnitureActionApproach(seed.world,'paint',placed.instanceId);
   assert.ok(shelf&&easel);
   const approaches=[shelf,easel];
   const clearance=p=>approaches.every(q=>Math.hypot(p.x-q.x,p.z-q.z)>ACTOR_RADIUS*2+.3);
   for(const id of ids){
     const a=getActor(seed,id),from={...a.position};
     const valid=p=>isWalkable(p.x,p.z,seed.world)&&residentCollisionFree(seed,id,p)&&clearance(p)&&
       Boolean(findPath(p,shelf,seed.world)&&findPath(p,easel,seed.world)&&chooseMusicListeningSpot(seed.world,p,items.music));
     if(valid(from))continue;
     const origin=nearestWalkable(from,seed.world),candidates=[origin];
     for(let radius=.55;radius<=3.3;radius+=.55)for(let k=0;k<16;k++){
       const angle=k*Math.PI/8;candidates.push({x:origin.x+radius*Math.cos(angle),z:origin.z+radius*Math.sin(angle)});
     }
     const to=candidates.find(p=>valid(p)&&findPath(origin,p,seed.world));
     assert.ok(to,'final-world valid spawn '+id);
     a.position={...to};
   }
   for(const id of ids){
     const a=getActor(seed,id);
     assert.ok(isWalkable(a.position.x,a.position.z,seed.world)&&residentCollisionFree(seed,id,a.position)&&clearance(a.position),'qualified spawn '+id);
   }
 }
 seed.calendar.anchorConfirmed=true;
 seed.autonomy.enabled=true;seed.otherSim.autonomy.enabled=true;
 for(const id of ids){
   const a=getActor(seed,id);a.autonomy.enabled=true;a.autonomy.nextAt=0;a.mind.wish=null;
   a.personality=matchedProfile([]);a.skills={schema:1,xpById:{}};
   Object.assign(a.needs,{energy:90,hunger:90,bladder:90,hygiene:90,social:90,fun:65});
   a.mind.mood.value=80;
 }
 // One day worker in both populations; an additional night worker in four.
 for(const [id,job] of [['alex','business-center'],...(n===4?[['resident_4','civic-service']]:[])]){
   const offer=acceptCareerOffer(seed,id,job);assert.ok(offer.ok,offer.reason);seed.careerSystem=offer.careerSystem;
 }
 return clone(seed);
}

export function assignD2Tastes(root,tastes){
 const ids=residentIdsForSimulation(root);
 assert.equal(ids.length,tastes.length);
 for(const [i,id] of ids.entries()){
   const taste=tastes[i];
   getActor(root,id).personality=matchedProfile(taste?[taste]:[],
     taste?['books','music','drawing'].filter(x=>x!==taste):['books','music','drawing']);
 }
 return root;
}
