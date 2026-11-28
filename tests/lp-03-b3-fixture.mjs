import assert from 'node:assert/strict';
import {newHousehold,getActor,loadHousehold} from '../src/household.js';
import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';
import {createProfile} from '../src/trait-catalog.js';

export function profile(likes,dislikes=[]){
  return createProfile(['habits.neat','coordination.agile'],{likes,dislikes});
}
export function bothHobbies(){
  const root=newHousehold('2026-11-16'),items={};
  for(const [key,sku] of [['books','bookcase.starter'],['music','music.starter']]){
    const pose=findMarketPlacement(root.world.furniture,root.shop,sku);
    assert.ok(pose,sku+' placement');
    const bought=buyMarketItem(root.world.furniture,root.shop,sku,pose);
    assert.ok(bought.ok,sku+' purchase');
    root.world.furniture=bought.world;root.shop=bought.shop;items[key]=bought.instanceId;
  }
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
