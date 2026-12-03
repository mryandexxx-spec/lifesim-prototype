import {newHousehold,loadHousehold,getActor,tickHousehold,enableArtMarketPilot} from '../src/household.js';
import {newGame,SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {migrateLegacy,proposeSelection} from '../src/appearance-recipe.mjs';
import {residentCollisionFree} from '../src/resident-activity-runtime.js';
import {isWalkable,findPath} from '../src/navigation.js';
import {enqueueAction} from '../src/action-queue.js';
import {d2Seed} from './lp-03-d2-fixture.mjs';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {resolveActionFurniture,furnitureActionApproach} from '../src/furniture-catalog.js';
import {BED_SLOTS} from '../src/bed-layout.js';
import {buyMarketItem} from '../src/furniture-shop.js';
import {furniturePoint} from '../src/furniture-transform.js';
import {musicListeningSpots} from '../src/music-listening.js';
import {MUSIC_LISTEN_ACTIVITY_ID} from '../src/music-movement.js';
import {PAINT_ACTIVITY_ID,PAINT_CONTENT_IDS} from '../src/painting.js';
import {MUSIC_DANCE_ACTIVITY_ID,MUSIC_CONTENT_IDS,READING_ACTIVITY_ID,READING_CONTENT_ID} from '../src/hobby-reading.js';
import {queueAddressedSocial} from '../src/resident-social-runtime.js';
import {isClearLine} from '../src/navigation.js';
import {a5WorldMotion,A5_MOTION_CLIPS} from '../src/a5-world-motion-policy.mjs';
import {warmCouple} from './a5-physical-fixture.mjs';
import {writeFileSync} from 'node:fs';
import {outdoorCellAt} from '../src/lot-surface.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {gardenApproach} from '../src/gardening.js';
import {poolSwimVisualFrame} from '../src/pool-swim-visual.js';
import {grillApproach} from '../src/grill-r1.js';
import {diningSeatApproach} from '../src/dining.js';
import {finishKitchenRecipe,kitchenRecipe} from '../src/kitchen.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const copy=x=>JSON.parse(JSON.stringify(x));
let root=newHousehold('2026-11-21');root.autonomy.enabled=false;root.otherSim.autonomy.enabled=false;
root=loadHousehold(copy(root));
const ids=[],profiles=[],g2=process.argv.includes('--g2');
for(const [sex,axes,outfitId,hair,iris] of [
 ['female',g2?[1,-1,0]:[.13,-.7,.45],'female_casualsuit02','short02','grey'],
 ['male',g2?[-1,1,0]:[-.35,.55,.2],'male_worksuit01','afro01','green'],
 ['female',[0,0,0],'female_sportsuit01','ponytail01','brown']
]){
 let appearance=migrateLegacy({sex,axes,outfitId});
 const set=(slot,model,color='original')=>{appearance=proposeSelection(appearance,slot,{model,color},{mode:'lab'})};
 set('hair',hair,'copper');set('brows',hair==='short02'?'eyebrow001':'eyebrow005','brown');
 set('lashes',hair==='short02'?'eyelashes01':'eyelashes02');set('skin','reference_skin','tan');set('iris','reference_iris',iris);
 if(sex==='male'){set('beard','faun');set('headwear','cloche','blue')}
 const d={identity:{firstName:'A5F1 '+sex+' '+ids.length,lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance};
 const p=proposeCharacterCreation(root,d,loadHousehold);check(p.ok,p.reason);root=p.root;ids.push(p.id);profiles.push(copy(root.characterLibrary.profilesById[p.id]));
}
let world=copy(root);
for(const id of ids.slice(0,2)){const p=proposeResidentAdmission(world,id);check(p.ok,p.reason);world=p.root;}
check(proposeResidentAdmission(world,ids[2]).reason==='house-full','capacity');
function movementFor(id){
const start=getActor(world,id).position;
let movement=null;
for(const radius of [1.1,1.7,2.2,2.8])for(let k=0;k<16&&!movement;k++){
 const angle=k*Math.PI/8,goal={x:start.x+radius*Math.cos(angle),z:start.z+radius*Math.sin(angle)};
 if(!isWalkable(goal.x,goal.z,world.world)||!residentCollisionFree(world,id,goal)||!findPath(start,goal,world.world))continue;
 const test=loadHousehold(copy(world));if(!enqueueAction(test.actionQueues,id,{type:'move',x:goal.x,z:goal.z}))continue;
 const queue=copy(test.actionQueues.byResident[id]);let walked=false,moved=false,arrived=false;
 for(let j=0;j<180;j++){tickHousehold(test,.3);const a=getActor(test,id);walked ||= a.action?.phase==='walking';moved ||= Math.hypot(a.position.x-start.x,a.position.z-start.z)>.1;arrived ||= !a.action&&!test.actionQueues.byResident[id].length&&Math.hypot(a.position.x-goal.x,a.position.z-goal.z)<.1;if(walked&&moved&&arrived)break}
 if(walked&&moved&&arrived)movement={id,queue,goal};
}
check(movement,'no native reachable move fixture '+id);
return movement;
}
const movement=movementFor(ids[0]),maleMovement=movementFor(ids[1]);
// Start from the existing qualified four-resident three-hobby layout.
 // Carry the actual admitted appearances, identity and save into that layout.
 let motions=null;
 if(!g2){
  const layout=loadHousehold(d2Seed(4));
  const fixture=()=>{let x=copy(world);x.world=copy(layout.world);x.shop=copy(layout.shop);
    for(const who of residentIdsForSimulation(x))getActor(x,who).position={...getActor(layout,who).position};
    return loadHousehold(x);};
  let x=fixture(),dancer=ids[0],speaker=ids[1],a=getActor(x,dancer),b=getActor(x,speaker);
  const target=resolveActionFurniture(x.world,'music');
  check(target,'music fixture');
  const spot=musicListeningSpots(x.world,target.instanceId).find(q=>residentCollisionFree(x,dancer,q)&&findPath(a.position,q,x.world));
  check(spot,'dance approach');a.position={...spot};
  const peer=getActor(x,'alex').position;
  const points=Array.from({length:16},(_,i)=>({x:peer.x+1.05*Math.cos(i*Math.PI/8),z:peer.z+1.05*Math.sin(i*Math.PI/8)}));
  const meeting=points.find(q=>isWalkable(q.x,q.z,x.world)&&residentCollisionFree(x,speaker,q)&&isClearLine(q,peer,x.world));
  check(meeting,'verbal meeting fixture');b.position={...meeting};
  check(enqueueAction(x.actionQueues,dancer,{type:'activity',activityId:MUSIC_DANCE_ACTIVITY_ID,contentId:MUSIC_CONTENT_IDS[0],targetInstanceId:target.instanceId}),'dance queue');
  check(queueAddressedSocial(x,speaker,'alex','talk'),'talk queue');
  for(let i=0;i<80;i++){tickHousehold(x,.1);if(a.action?.phase==='using'&&x.additionalSocial?.phase==='using')break;}
  check(a5WorldMotion(x,dancer,a)?.clip===A5_MOTION_CLIPS.dance,'native dance');
  check(a5WorldMotion(x,speaker,b)?.clip===A5_MOTION_CLIPS.talk,'native verbal gesture');
  const standing=copy(x);
  // R4: derive both dance sessions through the native FIFO, with actor-owned
  // activitySession receipts. Do not copy a female action onto a male speaker.
  const danceR4=[];
  for(const [sex,who,contentId,clip,axes,outfitId] of [
   ['female',dancer,'music.calm','Mixamo_Dancing_Upper',[.5,-.4,.35],'female_sportsuit01'],
   ['male',speaker,'music.rhythmic','Mixamo_Silly_Dancing_Upper',[0,0,0],'male_worksuit01']]){
   const r=fixture(),actor=getActor(r,who);
   r.population.residentsById[who].appearance.base={sex,axes,outfitId};
   const place=musicListeningSpots(r.world,target.instanceId).find(q=>residentCollisionFree(r,who,q)&&findPath(actor.position,q,r.world));
   check(place,'R4 native dance spot '+sex);actor.position={...place};
   check(enqueueAction(r.actionQueues,who,{type:'activity',activityId:MUSIC_DANCE_ACTIVITY_ID,contentId,targetInstanceId:target.instanceId}),'R4 dance queue '+sex);
   for(let i=0;i<80&&actor.action?.phase!=='using';i++)tickHousehold(r,.1);
   check(actor.action?.id==='music'&&actor.action.phase==='using'&&actor.activitySession?.actorId===who&&actor.activitySession.contentId===contentId,'R4 native actor-owned session '+sex);
   danceR4.push({sex,id:who,clip,root:copy(r)});
  }

  x=fixture();a=getActor(x,dancer);a.position={...spot};
  check(enqueueAction(x.actionQueues,dancer,{type:'activity',activityId:MUSIC_LISTEN_ACTIVITY_ID,contentId:MUSIC_CONTENT_IDS[0],targetInstanceId:target.instanceId}),'listen queue');
  for(let i=0;i<80&&a.action?.phase!=='using';i++)tickHousehold(x,.1);
  check(a5WorldMotion(x,dancer,a)?.gesture==='Mixamo_Listening_To_Music','native listening gesture');
  const listening=copy(x);
  x=fixture();a=getActor(x,dancer);
  const books=resolveActionFurniture(x.world,'hobby'),shelf=books&&furnitureActionApproach(x.world,'hobby',books.instanceId);
  check(shelf&&residentCollisionFree(x,dancer,shelf),'reading approach');a.position={...shelf};
  check(enqueueAction(x.actionQueues,dancer,{type:'activity',activityId:READING_ACTIVITY_ID,contentId:READING_CONTENT_ID,targetInstanceId:books.instanceId}),'reading queue');
  for(let i=0;i<150;i++){tickHousehold(x,.1);if(a.action?.phase==='walking'&&a.action.readingStage==='toSeat')break;}
  check(a5WorldMotion(x,dancer,a)?.clip===A5_MOTION_CLIPS.carry,'native carried book');
  const carry=copy(x);
  // Qualify the actual reading substage at its reserved, reachable approach.
  const sit=furnitureActionApproach(x.world,'sofa',a.action.readingSeatInstanceId);
  check(sit&&residentCollisionFree(x,dancer,sit),'native reading seat approach');a.position={...sit};
  for(let i=0;i<180;i++){tickHousehold(x,.1);if(a.action?.readingStage==='reading'&&a.action.elapsed>3)break;}
  check(a5WorldMotion(x,dancer,a)?.special?.kind==='reading','native reading overlay');
  const reading=copy(x);
  // Existing real outdoor purchase and native garden queue.
  x=loadHousehold(copy(world));
  const offer=previewOutdoorFeatureEdit(x,{operation:'place',itemId:'garden.herb.mint',pose:{x:19,z:8,yaw:90}});
  check(offer.ok,offer.reason);const purchase=commitOutdoorFeatureEdit(x,offer);check(purchase.ok,purchase.reason);
  x=purchase.root;a=getActor(x,dancer);
  const plot=x.world.outdoors.features.at(-1).instanceId,goal=gardenApproach(x.world,plot,a.position).goal;
  check(goal&&residentCollisionFree(x,dancer,goal),'native garden approach');a.position={...goal};
  check(enqueueAction(x.actionQueues,dancer,{type:'garden',instanceId:plot,actionId:'water'}),'garden queue');
  for(let i=0;i<100;i++){tickHousehold(x,.1);if(a.action?.phase==='using'&&a.action.elapsed>3)break;}
  check(a5WorldMotion(x,dancer,a)?.special?.kind==='water','native watering overlay');const watering=copy(x);
  // Same valid ladder/lane geometry as a5-f3c-pool.test.js.
  x=loadHousehold(copy(world));a=getActor(x,dancer);
  const cell=outdoorCellAt(18.25,8.25);
  x.world.outdoors={...x.world.outdoors,revision:x.world.outdoors.revision+1,
   pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>cell+Math.floor(i/4)*64+i%4)}],
   poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}]};
  check(enqueueAction(x.actionQueues,dancer,{type:'pool',poolId:'pool-1',actionId:'swim'}),'swim queue');
  tickHousehold(x,.1);check(a.action?.stage==='approaching','swim admission');
  check(residentCollisionFree(x,dancer,a.action.dryApproach),'swim dry approach');a.position={...a.action.dryApproach};
  for(let i=0;i<100&&a.action?.stage!=='swimming';i++)tickHousehold(x,1);
  check(a.action?.stage==='swimming'&&poolSwimVisualFrame(x.world,a.action),'native swim');
  tickHousehold(x,5);check(a5WorldMotion(x,dancer,a)?.special?.kind==='swim','native swim overlay');
  const swimming=copy(x),food={};
  const homeKitchen=()=>{const r=loadHousehold(copy(world));r.world.furniture.instances.push(
   {instanceId:'shop-prep-901',prefabId:'prep',itemDefinitionId:'prep.oak',x:9.2,z:1.5,yaw:0,location:'home'},
   {instanceId:'shop-stove-902',prefabId:'stove',itemDefinitionId:'stove.copper',x:11.3,z:1.5,yaw:0,location:'home'},
   {instanceId:'shop-sink-903',prefabId:'sink',itemDefinitionId:'sink.farm',x:13,z:1.5,yaw:0,location:'home'},
   {instanceId:'shop-diningtable-904',prefabId:'diningtable',itemDefinitionId:'diningtable.farm',x:6.8,z:-1.5,yaw:0,location:'home'},
   {instanceId:'shop-chair-905',prefabId:'chair',itemDefinitionId:'chair.loft',x:6.8,z:.75,yaw:0,location:'home'});
   return r;};
  const at=(r,goal)=>{check(goal&&residentCollisionFree(r,dancer,goal),'qualified kitchen stage approach');getActor(r,dancer).position={...goal};};
  const save=(r,kind)=>{const native=getActor(r,dancer);check(a5WorldMotion(r,dancer,native)?.special?.kind===kind,'native '+kind);food[kind]=copy(r);};
  x=homeKitchen();a=getActor(x,dancer);at(x,furnitureActionApproach(x.world,'fridge'));
  check(enqueueAction(x.actionQueues,dancer,{type:'object',actionId:'cook',targetInstanceId:'shop-stove-902',recipeId:'cook.soup'}),'cook queue');
  tickHousehold(x,.1);tickHousehold(x,.1);tickHousehold(x,2.7);save(x,'fridge');
  tickHousehold(x,5);at(x,furnitureActionApproach(x.world,'prep',a.action.prepInstanceId));tickHousehold(x,.1);tickHousehold(x,2);save(x,'prep');
  tickHousehold(x,8);at(x,furnitureActionApproach(x.world,'cook','shop-stove-902'));tickHousehold(x,.1);tickHousehold(x,3);save(x,'cook');
  x=homeKitchen();x.kitchen.dirtyDishes=7;at(x,furnitureActionApproach(x.world,'wash','shop-sink-903'));
  check(enqueueAction(x.actionQueues,dancer,{type:'object',actionId:'wash',targetInstanceId:'shop-sink-903'}),'wash queue');
  tickHousehold(x,.1);tickHousehold(x,.1);tickHousehold(x,2);save(x,'wash');
  x=homeKitchen();check(finishKitchenRecipe(x.kitchen,'cook.soup',0),'prepared meal');at(x,furnitureActionApproach(x.world,'fridge'));
  check(enqueueAction(x.actionQueues,dancer,{type:'object',actionId:'dining',autoTable:true,recipeId:'cook.soup'}),'meal queue');
  tickHousehold(x,.1);tickHousehold(x,.1);tickHousehold(x,10);
  at(x,diningSeatApproach(x.world,'shop-diningtable-904','shop-chair-905'));tickHousehold(x,.1);tickHousehold(x,3);save(x,'meal');
  x=loadHousehold(copy(world));
  const g=previewOutdoorFeatureEdit(x,{operation:'place',itemId:'garden.grill',pose:{x:19,z:8,yaw:0}});
  check(g.ok,g.reason);const gr=commitOutdoorFeatureEdit(x,g);check(gr.ok,gr.reason);x=gr.root;
  const grill=x.world.outdoors.features.find(o=>o.itemId==='garden.grill').instanceId;at(x,grillApproach(x.world,grill));
  check(enqueueAction(x.actionQueues,dancer,{type:'grill',instanceId:grill,recipeId:'grill.vegetables'}),'grill queue');
  tickHousehold(x,.1);tickHousehold(x,.1);tickHousehold(x,3);save(x,'grill');
  const care={};
  for(const kind of ['bed','shower','toilet']){
   x=loadHousehold(copy(world));a=getActor(x,dancer);
   if(kind==='bed'){
    a.needs.energy=15;getActor(x,speaker).needs.energy=15;
    care.bedUnoccupied=copy(x);
   }
   const target=resolveActionFurniture(x.world,kind);
   check(target,'care target '+kind);
   check(enqueueAction(x.actionQueues,dancer,{type:'object',actionId:kind,targetInstanceId:target.instanceId}),'care queue '+kind);
   tickHousehold(x,.1);check(a.action,'care admission '+kind);
   const goal=kind==='bed'?furniturePoint(x.world,'bed',BED_SLOTS[a.action.bedSlot].approach,target.instanceId):furnitureActionApproach(x.world,kind,target.instanceId);
   check(goal,'care approach '+kind);
   if(kind==='bed'){
    const from={...a.position};let walked=false;
    for(let i=0;i<360;i++){tickHousehold(x,.3);walked ||= Math.hypot(a.position.x-from.x,a.position.z-from.z)>.1;if(a.action?.phase==='using'&&a.action.elapsed>=12)break;}
    check(walked&&a.action?.phase==='using'&&Math.hypot(a.position.x-goal.x,a.position.z-goal.z)<.065,'first native bed route '+JSON.stringify({position:a.position,goal,action:a.action,event:a.event}));
   }else{
    a.position={x:goal.x,z:goal.z};
    for(let i=0;i<150;i++){tickHousehold(x,.1);if(a.action?.phase==='using'&&a.action.elapsed>=12)break;}
   }
   const projected=a5WorldMotion(x,dancer,a)?.care;
   check(projected?.kind===kind&& (kind==='bed'?projected.progress===1:projected.private),'native care '+kind);
   care[kind]=copy(x);
  }
  // Both slots must be owned by distinct actual residents. Start from the
  // qualified female sleep save, then admit the male through the native FIFO.
  x=loadHousehold(copy(care.bed));b=getActor(x,speaker);
  const female=getActor(x,dancer),bedId=female.action.targetInstanceId;
  b.needs.energy=15;
  care.bedBeforePair=copy(x);
  const secondStart={...b.position};
  check(enqueueAction(x.actionQueues,speaker,{type:'object',actionId:'bed',targetInstanceId:bedId}),'second bed queue');
  tickHousehold(x,.1);
  check(b.action?.id==='bed'&&b.action.bedSlot!==female.action.bedSlot,'distinct native bed reservations');
  const secondGoal=furniturePoint(x.world,'bed',BED_SLOTS[b.action.bedSlot].approach,bedId);
  check(secondGoal,'second bed approach');
  let walked=false;
  for(let i=0;i<360;i++){tickHousehold(x,.3);walked ||= Math.hypot(b.position.x-secondStart.x,b.position.z-secondStart.z)>.1;if(b.action?.phase==='using'&&b.action.elapsed>=12)break;}
  check(walked&&b.action?.phase==='using'&&Math.hypot(b.position.x-secondGoal.x,b.position.z-secondGoal.z)<.065,'second resident must walk to bed without teleport: '+JSON.stringify({position:b.position,goal:secondGoal,action:b.action,event:b.event}));
  check([dancer,speaker].every(id=>a5WorldMotion(x,id,getActor(x,id))?.care?.sleeping),'both real sleep phases');
  care.bedPair=copy(x);
  // Paused real native mid-recline fixture: both slots already reserved.
  const entry=loadHousehold(copy(care.bedPair));
  for(const id of [dancer,speaker]){const actor=getActor(entry,id);actor.action.elapsed=4.2;check(a5WorldMotion(entry,id,actor)?.care?.progress>.71,'native mid-recline fixture');}
  care.bedEntry=copy(entry);
  // The purchased-bed extension belongs only to the care lane. A failure
  // preparing this extra fixture must not prevent unrelated browser lanes.
  if(!process.env.SCOPE||['care','all'].includes(process.env.SCOPE)){
   // Preserve all essential starter objects. An empty-world purchase probe
   // is a unit fixture, not a valid complete browser startup household.
   const canopy=loadHousehold(copy(world));
   const occupants=residentIdsForSimulation(canopy);
   // Exact four clear start positions qualified by replay on published main.
   // They are initial fixture positions, never teleport during the action.
   const spawns=[{x:0,z:-2},{x:-1,z:0},{x:5.5,z:2.5},{x:5.5,z:-2.5}];
   check(occupants.length===spawns.length,'canopy four residents');
   const residents=occupants.map((id,i)=>{
    const actor=getActor(canopy,id);actor.autonomy.enabled=false;
    actor.position={...spawns[i]};return {...actor.position};
   });
   for(const id of occupants){
    const p=getActor(canopy,id).position;
    check(isWalkable(p.x,p.z,canopy.world)&&residentCollisionFree(canopy,id,p),'canopy clear spawn '+id);
   }
   const originalIds=canopy.world.furniture.instances.map(i=>i.instanceId);
   const bought=buyMarketItem(canopy.world.furniture,canopy.shop,'bed.canopy',{x:6.4,z:0,yaw:90},
     {residents,construction:canopy.world.construction,outdoors:canopy.world.outdoors});
   check(bought.ok,'native rotated canopy purchase in furnished house: '+bought.reason);
   canopy.world.furniture=bought.world;canopy.shop=bought.shop;
   check(originalIds.every(id=>canopy.world.furniture.instances.some(i=>i.instanceId===id)),'preserve starter furniture');
   for(const id of [dancer,speaker]){
    const actor=getActor(canopy,id),start={...actor.position};actor.needs.energy=15;
    check(enqueueAction(canopy.actionQueues,id,{type:'object',actionId:'bed',targetInstanceId:bought.instanceId}),'canopy queue');
    tickHousehold(canopy,.1);check(actor.action?.id==='bed'&&actor.action.targetInstanceId===bought.instanceId,'canopy reservation');
    const goal=furniturePoint(canopy.world,'bed',BED_SLOTS[actor.action.bedSlot].approach,bought.instanceId);check(goal,'canopy approach');
    let moved=false;
    for(let i=0;i<600;i++){
     tickHousehold(canopy,.3);
     moved ||= Math.hypot(actor.position.x-start.x,actor.position.z-start.z)>.1;
     if(actor.action?.phase==='using'&&actor.action.elapsed>=5.2)break;
    }
    check(moved&&actor.action?.phase==='using'&&Math.hypot(actor.position.x-goal.x,actor.position.z-goal.z)<.065,'canopy native walk/arrival '+id);
   }
   check(getActor(canopy,dancer).action.bedSlot!==getActor(canopy,speaker).action.bedSlot,'canopy distinct slots');
   const canopyEntry=loadHousehold(copy(canopy));
   for(const id of [dancer,speaker]){
    const actor=getActor(canopyEntry,id);
    check(actor.action?.id==='bed'&&actor.action.targetInstanceId===bought.instanceId&&actor.action.phase==='using','canopy restored native reservation '+id);
    actor.action.elapsed=4.2;
    check(a5WorldMotion(canopyEntry,id,actor)?.care?.progress>.71,'canopy native mid-recline '+id);
   }
   care.canopyEntry=copy(canopyEntry);
  }
  const finalStages={};
  x=fixture();a=getActor(x,dancer);
  check(enableArtMarketPilot(x),'art market fixture');
  const easel=resolveActionFurniture(x.world,'paint');
  a.position={...furnitureActionApproach(x.world,'paint',easel.instanceId)};
  check(enqueueAction(x.actionQueues,dancer,{type:'activity',activityId:PAINT_ACTIVITY_ID,contentId:PAINT_CONTENT_IDS[0],targetInstanceId:easel.instanceId,paintMode:'practice',paintExpectedPrice:0}),'paint queue');
  for(let i=0;i<100;i++){tickHousehold(x,.1);if(a.action?.phase==='using'&&a.action.elapsed>3)break;}
  check(a5WorldMotion(x,dancer,a)?.special?.kind==='paint','native painting '+JSON.stringify({action:a.action,queue:x.actionQueues.byResident[dancer],event:a.event,session:a.activitySession}));finalStages.paint=copy(x);
  for(const kind of ['hug','kiss','evening','intimacy']){
   x=warmCouple(loadHousehold(copy(world)),dancer,speaker);
   check(queueAddressedSocial(x,dancer,speaker,'romance.'+kind),'native physical queue '+kind);
   tickHousehold(x,.1);
   if(kind==='intimacy')for(let i=0;i<900&&x.additionalSocial?.phase==='walking';i++)tickHousehold(x,.05);
   check(x.additionalSocial?.phase==='using','native physical arrival '+kind);
   tickHousehold(x,6);
   check(x.additionalSocial?.consent===true,'native physical consent '+kind);finalStages[kind]=copy(x);
  }
  for(const kind of ['inspect','harvest','replant','admire','talk']){
   x=loadHousehold(copy(watering));a=getActor(x,dancer);a.action=null;a.activitySession=null;
   const record=x.world.outdoors.gardens[plot];
   if(kind==='inspect')record.progressWetMinutes=1440;
   if(kind==='admire')record.progressWetMinutes=4320;
   if(kind==='harvest'){record.plantedAt=0;record.evaluatedAt=x.minutes;record.progressWetMinutes=4320;record.hydratedUntil=x.minutes+2160;record.harvestedAt=null;}
   if(kind==='replant'){record.plantedAt=0;record.evaluatedAt=x.minutes;record.progressWetMinutes=4320;record.harvestedAt=x.minutes;}
   check(enqueueAction(x.actionQueues,dancer,{type:'garden',instanceId:plot,actionId:kind}),'native garden queue '+kind);
   for(let i=0;i<100;i++){tickHousehold(x,.1);if(a.action?.phase==='using'&&a.action.elapsed>3)break;}
   check(a5WorldMotion(x,dancer,a)?.special?.kind==='garden','native garden '+kind+' '+JSON.stringify({action:a.action,event:a.event,queue:x.actionQueues.byResident[dancer]}));finalStages['garden-'+kind]=copy(x);
  }
  const turnR4=[];
  for(const [sex,who] of [['female',dancer],['male',speaker]])for(const sign of [-1,1]){
   const r=fixture(),actor=getActor(r,who),peer=getActor(r,'alex');
   r.population.residentsById[who].appearance.base.axes=sex==='male'?[0,0,0]:[.5,-.4,.35];
   const choices=Array.from({length:32},(_,i)=>({x:peer.position.x+1.05*Math.cos(i*Math.PI/16),z:peer.position.z+1.05*Math.sin(i*Math.PI/16)}));
   const meeting=choices.find(q=>{
    const yaw=Math.atan2(peer.position.x-q.x,peer.position.z-q.z)*180/Math.PI;
    return Math.sign(yaw)===sign&&Math.abs(yaw)>=50&&Math.abs(yaw)<=110&&isWalkable(q.x,q.z,r.world)&&residentCollisionFree(r,who,q)&&isClearLine(q,peer.position,r.world);
   });check(meeting,'native turn meeting '+sex+sign);actor.position={...meeting};
   check(queueAddressedSocial(r,who,'alex','talk'),'native turn FIFO '+sex+sign);
   for(let i=0;i<100;i++){tickHousehold(r,.1);if(r.additionalSocial?.phase==='using')break;}
   const motion=a5WorldMotion(r,who,actor);check(motion?.socialFacing&&Math.sign(motion.yaw)===sign,'native turn facing '+sex+sign);
   r.paused=true;turnR4.push({sex,id:who,root:copy(r),clip:sign>0?'Mixamo_TurnLeft':'Mixamo_TurnRight'});
  }
  motions={standing,danceR4,turnR4,listening,carry,reading,watering,swimming,food,care,finalStages,dancer,speaker};
 }
 writeFileSync(process.argv[2],JSON.stringify({key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY,root,admittedRoot:world,ids,profiles,movement,maleMovement,motions}));
