import {newHousehold,loadHousehold,getActor,tickHousehold} from '../src/household.js';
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
import {musicListeningSpots} from '../src/music-listening.js';
import {MUSIC_DANCE_ACTIVITY_ID,MUSIC_CONTENT_IDS,READING_ACTIVITY_ID,READING_CONTENT_ID} from '../src/hobby-reading.js';
import {queueAddressedSocial} from '../src/resident-social-runtime.js';
import {isClearLine} from '../src/navigation.js';
import {a5WorldMotion,A5_MOTION_CLIPS} from '../src/a5-world-motion-policy.mjs';
import {writeFileSync} from 'node:fs';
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
const id=ids[0],start=getActor(world,id).position;
let movement=null;
for(const radius of [1.1,1.7,2.2,2.8])for(let k=0;k<16&&!movement;k++){
 const angle=k*Math.PI/8,goal={x:start.x+radius*Math.cos(angle),z:start.z+radius*Math.sin(angle)};
 if(!isWalkable(goal.x,goal.z,world.world)||!residentCollisionFree(world,id,goal)||!findPath(start,goal,world.world))continue;
 const test=loadHousehold(copy(world));if(!enqueueAction(test.actionQueues,id,{type:'move',x:goal.x,z:goal.z}))continue;
 const queue=copy(test.actionQueues.byResident[id]);let walked=false,moved=false,arrived=false;
 for(let j=0;j<180;j++){tickHousehold(test,.3);const a=getActor(test,id);walked ||= a.action?.phase==='walking';moved ||= Math.hypot(a.position.x-start.x,a.position.z-start.z)>.1;arrived ||= !a.action&&!test.actionQueues.byResident[id].length&&Math.hypot(a.position.x-goal.x,a.position.z-goal.z)<.1;if(walked&&moved&&arrived)break}
 if(walked&&moved&&arrived)movement={id,queue,goal};
}
check(movement,'no native reachable move fixture');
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
  x=fixture();a=getActor(x,dancer);
  const books=resolveActionFurniture(x.world,'hobby'),shelf=books&&furnitureActionApproach(x.world,'hobby',books.instanceId);
  check(shelf&&residentCollisionFree(x,dancer,shelf),'reading approach');a.position={...shelf};
  check(enqueueAction(x.actionQueues,dancer,{type:'activity',activityId:READING_ACTIVITY_ID,contentId:READING_CONTENT_ID,targetInstanceId:books.instanceId}),'reading queue');
  for(let i=0;i<150;i++){tickHousehold(x,.1);if(a.action?.phase==='walking'&&a.action.readingStage==='toSeat')break;}
  check(a5WorldMotion(x,dancer,a)?.clip===A5_MOTION_CLIPS.carry,'native carried book');
  motions={standing,carry:copy(x),dancer,speaker};
 }
 writeFileSync(process.argv[2],JSON.stringify({key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY,root,ids,profiles,movement,motions}));
