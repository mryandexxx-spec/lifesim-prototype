import {readFileSync,writeFileSync} from 'node:fs';
import {loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {enqueueAction} from '../src/action-queue.js';
import {buyMarketItem,findMarketPlacement} from '../src/furniture-shop.js';
import {resolveActionFurniture,furnitureActionApproach} from '../src/furniture-catalog.js';
import {findPath,nearestWalkable,isWalkable} from '../src/navigation.js';
import {residentCollisionFree} from '../src/resident-activity-runtime.js';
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
function preflight(root,f,target){
 const approach=furnitureActionApproach(root.world,f.contactTarget?'sofa':f.action,f.contactTarget||target);
 if(!approach||!residentCollisionFree(root,f.id,approach))return null;
 const starts=[[-.8,.7],[.8,.7],[-.8,-.7],[.8,-.7],[1.2,0],[-1.2,0],[0,1.2],[0,-1.2]];
 for(const [dx,dz] of starts){
  const candidate=loadHousehold(copy(root));
  const pos=nearestWalkable({x:approach.x+dx,z:approach.z+dz},candidate.world);
  if(!isWalkable(pos.x,pos.z,candidate.world)||!residentCollisionFree(candidate,f.id,pos)||Math.hypot(pos.x-approach.x,pos.z-approach.z)<.35||!findPath(pos,approach,candidate.world))continue;
  getActor(candidate,f.id).position=pos;
  if(!enqueueAction(candidate.actionQueues,f.id,{type:'object',actionId:f.action,targetInstanceId:target}))continue;
  const probe=loadHousehold(copy(candidate));let using=0,walked=false,done=false,event=null;
  for(let i=0;i<360;i++){
   tickHousehold(probe,.3);const a=getActor(probe,f.id);
   walked ||= a.action?.id===f.action&&a.action.phase==='walking';
   if(a.action?.id===f.action&&a.action.phase==='using'){if(a.action.targetInstanceId!==target||f.contactTarget&&a.action.watchSeatInstanceId!==f.contactTarget)break;using++;}
   if(using&&!a.action&&!probe.actionQueues.byResident[f.id].length){done=true;event=a.event;break;}
  }
  if(walked&&using>=40&&done)return {root:candidate,event,using,walked,done};
 }
 return null;
}
for(const f of fixtures){
 const root=loadHousehold(copy(admitted));root.paused=false;
 for(const id of ids){getActor(root,id).autonomy.enabled=false;root.actionQueues.byResident[id]=[];}
 let witness=null,target=null,placement=null;
 if(f.sku){
  const opts={residents:ids.map(id=>getActor(root,id).position),construction:root.world.construction,outdoors:root.world.outdoors};
  const preferred=findMarketPlacement(root.world.furniture,root.shop,f.sku,opts);
  // Retain a rotated purchased chair: the canonical preview location and a
  // bounded deterministic set of other real room positions are proposals,
  // never forced placements or changes to navigation rules.
  const positions=[[11,2],...(preferred?[[preferred.x,preferred.z]]:[]),[8.4,-2.3],[10.5,-2.3],[12.2,-2.3],[6.4,0],[8.4,0],[10.5,0],[12.2,0],[6.4,2.3],[8.4,2.3],[10.5,2.3],[12.2,2.3],[0,-2.1],[-.7,-2],[3.2,2.95],[3.4,-1.4],[2.8,-1.5],[0,1.5],[2.5,3.5]];
  const rejected={};
  outer:for(const [x,z] of positions)for(const yaw of [180,90,270]){
   const pose={x,z,yaw},p=buyMarketItem(root.world.furniture,root.shop,f.sku,pose,opts);
   if(!p.ok){rejected[p.reason]=(rejected[p.reason]||0)+1;continue;}
   const candidate=loadHousehold(copy(root));
   candidate.world.furniture=p.world;candidate.shop=p.shop;
   const result=preflight(candidate,f,p.instanceId);
   if(!result){rejected.preflight=(rejected.preflight||0)+1;continue;}
   witness=result;target=p.instanceId;placement=pose;break outer;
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
