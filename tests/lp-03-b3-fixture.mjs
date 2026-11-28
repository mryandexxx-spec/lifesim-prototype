import assert from 'node:assert/strict';
import {newHousehold,getActor,loadHousehold} from '../src/household.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {createProfile} from '../src/trait-catalog.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {chooseReadingSeat} from '../src/reading-journey.js';
import {chooseMusicListeningSpot} from '../src/music-listening.js';
import {findPath,isWalkable} from '../src/navigation.js';

export function profile(likes,dislikes=[]){
  return createProfile(['habits.neat','coordination.agile'],{likes,dislikes});
}
export function bothHobbies(){
  const root=newHousehold('2026-11-16'),items={};
  const bookPose=findMarketPlacement(root.world.furniture,root.shop,'bookcase.starter');
  assert.ok(bookPose,'bookcase placement');
  const book=buyMarketItem(root.world.furniture,root.shop,'bookcase.starter',bookPose);
  assert.ok(book.ok);root.world.furniture=book.world;root.shop=book.shop;items.books=book.instanceId;
  // A legal second purchase can still obstruct another object's approach.
  // Qualify both complete physical routes in the FINAL restored world,
  // independently of the hobby selector under test.
  const first=findMarketPlacement(root.world.furniture,root.shop,'music.starter');
  const positions=[[6.4,-2.3],[8.4,-2.3],[10.5,-2.3],[12.2,-2.3],
    [6.4,0],[8.4,0],[10.5,0],[12.2,0],[6.4,2.3],[8.4,2.3],[10.5,2.3],[12.2,2.3],
    [0,-2.1],[-.7,-2.0],[.1,-1.45],[-1.0,-.8],[3.2,2.95],[-.8,3.65],
    [.3,3.5],[3.4,-1.4],[.5,2.6],[-1.5,1.1],[2.8,-1.5],[0,1.5],[-2.0,.2],[2.5,3.5]];
  const candidates=[first,...positions.flatMap(([x,z])=>[0,90,180,270].map(yaw=>({x,z,yaw})))].filter(Boolean);
  const diagnostics=[];let selected=null;
  for(const pose of candidates){
    const bought=buyMarketItem(root.world.furniture,root.shop,'music.starter',pose);
    if(!bought.ok)continue;
    const trial=restored({...root,world:{...root.world,furniture:bought.world},shop:bought.shop});
    const shelf=furnitureActionApproach(trial.world,'hobby',items.books);
    const routes=['alex','mira'].map(id=>{
      const actor=getActor(trial,id);
      return {id,start:isWalkable(actor.position.x,actor.position.z,trial.world),
        shelf:Boolean(shelf&&findPath(actor.position,shelf,trial.world)),
        seat:Boolean(chooseReadingSeat(trial,id,items.books)),
        music:Boolean(chooseMusicListeningSpot(trial.world,actor.position,bought.instanceId))};
    });
    diagnostics.push({pose,routes});
    if(routes.every(row=>row.start&&row.shelf&&row.seat&&row.music)){selected=bought;break;}
  }
  assert.ok(selected,'no legal two-hobby layout with all routes: '+JSON.stringify(diagnostics));
  console.log('LP-03B3 layout qualification '+JSON.stringify(diagnostics));
  root.world.furniture=selected.world;root.shop=selected.shop;items.music=selected.instanceId;
  root.autonomy.enabled=true;root.relationship.nextSocialAt=root.minutes+1440;
  for(const id of ['alex','mira']){
    const actor=getActor(root,id);
    Object.assign(actor.needs,{energy:95,hunger:95,bladder:95,hygiene:95,social:95,fun:70});
    actor.mind.mood.value=80;actor.autonomy.enabled=true;actor.autonomy.nextAt=0;
    actor.personality=profile([]);
  }
  return {root,items};
}
export function restored(root){return loadHousehold(JSON.parse(JSON.stringify(root)));}
