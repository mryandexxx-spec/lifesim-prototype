import {readFileSync,writeFileSync} from 'node:fs';
import {loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {enqueueAction} from '../src/action-queue.js';
import {buyMarketItem} from '../src/furniture-shop.js';
import {resolveActionFurniture,furnitureActionApproach} from '../src/furniture-catalog.js';
import {findPath,nearestWalkable} from '../src/navigation.js';
const seed=JSON.parse(readFileSync(process.argv[2],'utf8')),copy=x=>JSON.parse(JSON.stringify(x));
let admitted=copy(seed.root);for(const id of seed.ids.slice(0,2)){const p=proposeResidentAdmission(admitted,id);if(!p.ok)throw Error(p.reason);admitted=p.root;}
const fixtures=[{key:'female-sofa',id:seed.ids[0],action:'sofa'},{key:'male-armchair',id:seed.ids[1],action:'seat',sku:'armchair.shell',pose:{x:11,z:2,yaw:180}}];
for(const f of fixtures){
 const root=loadHousehold(copy(admitted));root.paused=false;
 for(const id of ['alex','mira',...seed.ids.slice(0,2)]){getActor(root,id).autonomy.enabled=false;root.actionQueues.byResident[id]=[];}
 if(f.sku){const p=buyMarketItem(root.world.furniture,root.shop,f.sku,f.pose,{residents:['alex','mira',...seed.ids.slice(0,2)].map(id=>getActor(root,id).position)});if(!p.ok)throw Error(f.key+' purchase '+p.reason);root.world.furniture=p.world;root.shop=p.shop;f.target=p.instanceId;}
 else f.target=resolveActionFurniture(root.world,'sofa').instanceId;
 const approach=furnitureActionApproach(root.world,f.action,f.target),pos=nearestWalkable({x:approach.x-.8,z:approach.z+.7},root.world);
 getActor(root,f.id).position=pos;
 if(!findPath(pos,approach,root.world)||!enqueueAction(root.actionQueues,f.id,{type:'object',actionId:f.action,targetInstanceId:f.target}))throw Error(f.key+' native preflight');
 const probe=loadHousehold(copy(root));let using=0,walked=false,done=false;
 for(let i=0;i<360;i++){tickHousehold(probe,.3);const a=getActor(probe,f.id);walked ||= a.action?.id===f.action&&a.action.phase==='walking';if(a.action?.id===f.action&&a.action.phase==='using'){if(a.action.targetInstanceId!==f.target)throw Error('wrong target');using++;}if(using&&!a.action&&!probe.actionQueues.byResident[f.id].length){done=true;f.event=a.event;break;}}
 if(!walked||using<40||!done)throw Error(f.key+' preflight '+JSON.stringify({walked,using,done,event:f.event}));
 f.root=root;console.log('A5 seat native preflight',f.key,walked,using,done,f.event);
}
writeFileSync(process.argv[3],JSON.stringify({key:seed.key,tour:seed.tour,fixtures}));
