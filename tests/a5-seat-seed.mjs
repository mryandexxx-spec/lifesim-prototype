import {readFileSync,writeFileSync} from 'node:fs';
import {loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {enqueueAction} from '../src/action-queue.js';
import {buyMarketItem,findMarketPlacement,storeMarketItem} from '../src/furniture-shop.js';
import {resolveActionFurniture,furnitureActionApproach} from '../src/furniture-catalog.js';
import {findPath,nearestWalkable,isWalkable} from '../src/navigation.js';
import {residentCollisionFree} from '../src/resident-activity-runtime.js';
import {diningSeatApproach,chooseDiningSeat} from '../src/dining.js';
import {finishKitchenRecipe,kitchenSummary} from '../src/kitchen.js';
import {chooseTvSofa} from '../src/tv-seating.js';
import {chooseReadingSeat} from '../src/reading-journey.js';
import {READING_ACTIVITY_ID,READING_CONTENT_ID} from '../src/hobby-reading.js';
const seed=JSON.parse(readFileSync(process.argv[2],'utf8')),copy=x=>JSON.parse(JSON.stringify(x));
let admitted=copy(seed.root);for(const id of seed.ids.slice(0,2)){const p=proposeResidentAdmission(admitted,id);if(!p.ok)throw Error(p.reason);admitted=p.root;}
const ids=['alex','mira',...seed.ids.slice(0,2)];
const prefix=process.argv.includes('--morph')?'morph-':'';
const fixtures=[{key:prefix+'female-sofa',id:seed.ids[0],action:'sofa'},{key:prefix+'male-armchair',id:seed.ids[1],action:'seat',sku:'armchair.shell'}];
// One additional real WebKit case, not a second exhaustive morph matrix.
if(!prefix)fixtures.push({key:'female-tv',id:seed.ids[0],action:'tv',contactTarget:'home-sofa-1'});
// Real purchased and rotated A2, not the default starter sofa.
fixtures.push(prefix?{key:'morph-male-classic-a2',id:seed.ids[1],action:'sofa',sku:'sofa.classic'}:
 {key:'female-classic-a2',id:seed.ids[0],action:'sofa',sku:'sofa.classic'});
fixtures.push(prefix?{key:'morph-female-classic-a2-reading',id:seed.ids[0],action:'hobby',sku:'sofa.classic',leisure:true}:
 {key:'male-classic-a2-tv',id:seed.ids[1],action:'tv',sku:'sofa.classic',leisure:true});
if(process.argv.includes('--chair'))fixtures.splice(0,fixtures.length,
 {key:prefix+(prefix?'male':'female')+'-chair-b1',id:seed.ids[prefix?1:0],action:'seat',sku:'chair.cross'},
 {key:prefix+(prefix?'female':'male')+'-chair-b1-dining',id:seed.ids[prefix?0:1],action:'dining',sku:'chair.cross'});
function preflight(root,f,target){
 const approach=f.action==='dining'?furnitureActionApproach(root.world,'fridge'):furnitureActionApproach(root.world,f.action==='hobby'?'hobby':f.contactTarget?'sofa':f.action,f.action==='hobby'?target:f.contactTarget||target);
 if(!approach||!residentCollisionFree(root,f.id,approach))return null;
 const starts=[[-.8,.7],[.8,.7],[-.8,-.7],[.8,-.7],[1.2,0],[-1.2,0],[0,1.2],[0,-1.2]];
 for(const [dx,dz] of starts){
  const candidate=loadHousehold(copy(root));
  const pos=nearestWalkable({x:approach.x+dx,z:approach.z+dz},candidate.world);
  if(!isWalkable(pos.x,pos.z,candidate.world)||!residentCollisionFree(candidate,f.id,pos)||Math.hypot(pos.x-approach.x,pos.z-approach.z)<.35||!findPath(pos,approach,candidate.world))continue;
  getActor(candidate,f.id).position=pos;
  const task=f.action==='dining'?{type:'object',actionId:'dining',targetInstanceId:target,recipeId:'cook.soup'}:f.action==='hobby'?{type:'activity',activityId:READING_ACTIVITY_ID,contentId:READING_CONTENT_ID,targetInstanceId:target}:{type:'object',actionId:f.action,targetInstanceId:target};
  if(!enqueueAction(candidate.actionQueues,f.id,task))continue;
  const probe=loadHousehold(copy(candidate));let using=0,walked=false,done=false,event=null;
  for(let i=0;i<(['hobby','dining'].includes(f.action)?1200:360);i++){
   tickHousehold(probe,.3);const a=getActor(probe,f.id);
   walked ||= a.action?.id===f.action&&a.action.phase==='walking';
   if(a.action?.id===f.action&&a.action.phase==='using'&&(f.action!=='dining'||a.action.diningStage==='eating')){if(a.action.targetInstanceId!==target||f.contactTarget&&(f.action==='dining'?a.action.diningSeatInstanceId:f.action==='hobby'?a.action.readingSeatInstanceId:a.action.watchSeatInstanceId)!==f.contactTarget)break;using++;}
   if(using&&!a.action&&!probe.actionQueues.byResident[f.id].length){done=true;event=a.event;break;}
  }
  if(walked&&using>=40&&done){if(f.action==='dining'&&(kitchenSummary(probe.kitchen).prepared!==kitchenSummary(candidate.kitchen).prepared-1||probe.kitchen.dirtyDishes!==candidate.kitchen.dirtyDishes+1))continue;return {root:candidate,event,using,walked,done};}
 }
 return null;
}
for(const f of fixtures){
 const root=loadHousehold(copy(admitted));root.paused=false;
 for(const id of ids){getActor(root,id).autonomy.enabled=false;root.actionQueues.byResident[id]=[];}
 let witness=null,target=null,placement=null;
 if(f.action==='dining'){
  const opts={residents:ids.map(id=>getActor(root,id).position),construction:root.world.construction,outdoors:root.world.outdoors};
  if(!finishKitchenRecipe(root.kitchen,'cook.soup',root.minutes))throw Error('dining food fixture');
  const preferred=findMarketPlacement(root.world.furniture,root.shop,'diningtable.farm',opts);
  const tables=[[8,0],[6.8,-1.5],[10.5,0],[11,1],[9,0],[8.4,-1.5],[10.5,1.5],...(preferred?[[preferred.x,preferred.z]]:[])];
  outerDining:for(const [x,z] of tables){
   const t=buyMarketItem(root.world.furniture,root.shop,'diningtable.farm',{x,z,yaw:0},opts);if(!t.ok)continue;
   const table=t.world.instances.find(i=>i.instanceId===t.instanceId);
   for(const d of [1.25,1.5,1.75,2,2.25])for(const [dx,dz,yaw] of [[0,d,0],[0,-d,180],[d,0,90],[-d,0,270]]){
    const pose={x:table.x+dx,z:table.z+dz,yaw},p=buyMarketItem(t.world,t.shop,f.sku,pose,opts);if(!p.ok)continue;
    const candidate=loadHousehold(copy(root));candidate.world.furniture=p.world;candidate.shop=p.shop;
    if(!diningSeatApproach(candidate.world,t.instanceId,p.instanceId))continue;
    const result=preflight(candidate,{...f,contactTarget:p.instanceId},t.instanceId);
    if(!result)continue;witness=result;target=t.instanceId;placement=pose;f.contactTarget=p.instanceId;break outerDining;
   }
  }
  if(!witness)throw Error(f.key+' no actual purchased dining chair and full native lifecycle');
 }else if(f.sku){
  const opts={residents:ids.map(id=>getActor(root,id).position),construction:root.world.construction,outdoors:root.world.outdoors};
  let activityTarget=null;
  if(f.leisure){
   const starter=storeMarketItem(root.world.furniture,root.shop,'home-sofa-1',opts);
   if(!starter.ok)throw Error(f.key+' store starter '+starter.reason);
   root.world.furniture=starter.world;root.shop=starter.shop;
   if(f.action==='tv')activityTarget='home-tv-1';
   else{
    const shelfPose=findMarketPlacement(root.world.furniture,root.shop,'bookcase.starter',opts);
    const shelf=shelfPose&&buyMarketItem(root.world.furniture,root.shop,'bookcase.starter',shelfPose,opts);
    if(!shelf?.ok)throw Error(f.key+' shelf purchase '+shelf?.reason);
    root.world.furniture=shelf.world;root.shop=shelf.shop;activityTarget=shelf.instanceId;
   }
  }
  const preferred=findMarketPlacement(root.world.furniture,root.shop,f.sku,opts);
  // Retain a rotated purchased chair: the canonical preview location and a
  // bounded deterministic set of other real room positions are proposals,
  // never forced placements or changes to navigation rules.
  const positions=[...(f.leisure?[[1.355,1.59]]:[]),[11,2],...(preferred?[[preferred.x,preferred.z]]:[]),[8.4,-2.3],[10.5,-2.3],[12.2,-2.3],[6.4,0],[8.4,0],[10.5,0],[12.2,0],[6.4,2.3],[8.4,2.3],[10.5,2.3],[12.2,2.3],[0,-2.1],[-.7,-2],[3.2,2.95],[3.4,-1.4],[2.8,-1.5],[0,1.5],[2.5,3.5]];
  const rejected={};
  outer:for(const [x,z] of positions)for(const yaw of (f.leisure?[0,180,90,270]:[180,90,270])){
   const pose={x,z,yaw},p=buyMarketItem(root.world.furniture,root.shop,f.sku,pose,opts);
   if(!p.ok){rejected[p.reason]=(rejected[p.reason]||0)+1;continue;}
   const candidate=loadHousehold(copy(root));
   candidate.world.furniture=p.world;candidate.shop=p.shop;
   const actualTarget=activityTarget||p.instanceId;
   const fixture=f.leisure?{...f,contactTarget:p.instanceId}:f;
   const result=preflight(candidate,fixture,actualTarget);
   if(!result){rejected.preflight=(rejected.preflight||0)+1;continue;}
   witness=result;target=actualTarget;placement=pose;if(f.leisure)f.contactTarget=p.instanceId;break outer;
  }
  if(!witness)throw Error(f.key+' no rotated purchase + native route witness '+JSON.stringify(rejected));
 }else{
  target=resolveActionFurniture(root.world,f.action).instanceId;
  witness=preflight(root,f,target);
  if(!witness)throw Error(f.key+' no native route witness');
 }
 Object.assign(f,{root:witness.root,target,event:witness.event,placement});
 console.log('A5 seat native preflight',JSON.stringify({key:f.key,target,placement,walked:witness.walked,using:witness.using,done:witness.done,event:witness.event}));
}
writeFileSync(process.argv[3],JSON.stringify({key:seed.key,tour:seed.tour,fixtures}));
