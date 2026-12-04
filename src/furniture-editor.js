/** F1b: data-first household editor with scene/contact-safe functional fixtures.
 * The built-in kitchen counter is immovable until kitchen/wall construction;
 * all other authored fixtures are grouped and transformed by one world adapter.
 */
import {FURNITURE_CATALOG,restoreFurnitureWorld} from './furniture-catalog.js';
import {proposeFurnitureMove} from './furniture-layout.js';
import {restoreFurnitureShop} from './furniture-shop.js';

export const F1_MOVEABLE_PREFABS=Object.freeze([
  'nightstand','table','tv','plant','bed','sofa','fridge','shower','toilet','bookcase','music',
  'armchair','chair','diningtable','floorlamp','walllight','ceilinglight','rug','dresser','mirror','sculpture','wardrobe','easel',
  'stove','prep','sink','fanflag','fanstand','meshsmall','meshmedium','meshlarge','meshtall','meshwall'
]);
export const F1_GRID_STEP=.25;
export function canMoveFurniture(instance){
  return !!instance&&instance.location==='home'&&
    F1_MOVEABLE_PREFABS.includes(instance.prefabId);
}
export function snapFurnitureCoordinate(n,step=F1_GRID_STEP){
  if(!Number.isFinite(n)||!Number.isFinite(step)||step<=0)return null;
  return Math.round(n/step)*step;
}
export function createFurnitureEditor(initial,initialShop=null,validateCandidate=null){
  let validator=validateCandidate;
  const valid=restoreFurnitureWorld(initial);
  const copy=world=>restoreFurnitureWorld(world);
  let shop=initialShop?restoreFurnitureShop(initialShop):null;
  let timeline=[{world:valid,shop}],index=0,revision=valid.revision,current=valid;
  const results=()=>({world:copy(current),shop:shop?restoreFurnitureShop(shop):null,
    canUndo:index>0,canRedo:index<timeline.length-1});
  const remember=(nextWorld,nextShop=shop)=>{
    revision+=1;
    current=copy({...nextWorld,revision});
    shop=nextShop?restoreFurnitureShop(nextShop):null;
    timeline=timeline.slice(0,index+1);
    timeline.push({world:current,shop});index++;
    if(timeline.length>50){timeline.shift();index--;}
  };
  function commit(instanceId,pose,context={}){
    const source=current.instances.find(i=>i.instanceId===instanceId);
    if(!canMoveFurniture(source))return {ok:false,reason:'fixed-or-missing',...results()};
    if(!pose||!Number.isFinite(pose.x)||!Number.isFinite(pose.z)||
       ![0,90,180,270].includes(pose.yaw))return {ok:false,reason:'invalid-pose',...results()};
    if(source.x===pose.x&&source.z===pose.z&&source.yaw===pose.yaw)
      return {ok:false,reason:'unchanged',...results()};
    const changed=proposeFurnitureMove(current,instanceId,pose,context);
    if(!changed.ok)return {...changed,...results()};
    const safe=validator?.(changed.world);
    if(safe&&!safe.ok)return {...safe,...results()};
    remember(changed.world);
    return {ok:true,...results()};
  }
  function matches(world,wallet){
    return world?.revision===current.revision&&wallet?.schema===shop?.schema&&
      wallet?.credits===shop?.credits&&wallet?.nextId===shop?.nextId;
  }
  function traverse(direction,persist=null){
    const target=index+direction;
    if(target<0||target>=timeline.length)return {ok:false,reason:'empty-history',...results()};
    const safe=validateCandidate?.(timeline[target].world);
    if(safe&&!safe.ok)return {...safe,...results()};
    const candidate={world:copy({...timeline[target].world,revision:revision+1}),
      shop:timeline[target].shop?restoreFurnitureShop(timeline[target].shop):null};
    if(persist&&!persist(candidate))return {ok:false,reason:'save-failed',...results()};
    index=target;revision++;
    current=copy({...timeline[index].world,revision});
    shop=timeline[index].shop?restoreFurnitureShop(timeline[index].shop):null;
    return {ok:true,...results()};
  }
  function transactMarket(transaction,persist=null){
    if(!shop||!transaction?.ok||!transaction?.world||!transaction?.shop)
      return {ok:false,reason:'invalid-transaction',...results()};
    const safe=validateCandidate?.(transaction.world);
    if(safe&&!safe.ok)return {...safe,...results()};
    const candidate={world:copy({...transaction.world,revision:revision+1}),shop:restoreFurnitureShop(transaction.shop),
      instanceId:transaction.instanceId,amount:transaction.amount};
    if(persist&&!persist(candidate))return {ok:false,reason:'save-failed',...results()};
    remember(transaction.world,transaction.shop);
    return {ok:true,instanceId:transaction.instanceId,amount:transaction.amount,...results()};
  }
  return {state:results,commit,transactMarket,matches,
    setValidator(fn){validator=typeof fn==='function'?fn:null;},
    undo:persist=>traverse(-1,persist),redo:persist=>traverse(1,persist)};
}
/** Pure ray vs floor for drag gestures; CSS pixels are interpreted in game adapter. */
export function furnitureFloorPoint(near,far){
  if(!near||!far||![near.x,near.y,near.z,far.x,far.y,far.z].every(Number.isFinite))
    return null;
  const delta=far.y-near.y;
  if(Math.abs(delta)<1e-8)return null;
  const t=-near.y/delta;
  if(t<0||t>1)return null;
  return {x:near.x+(far.x-near.x)*t,z:near.z+(far.z-near.z)*t};
}
