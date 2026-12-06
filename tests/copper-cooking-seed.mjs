/** B2.1: native held cooking states; no renderer-only or fabricated actions. */
import {readFileSync,writeFileSync} from 'node:fs';
import {loadHousehold,getActor,tickHousehold,chooseResidentAction} from '../src/household.js';
import {arrive} from '../src/simulation.js';
import {enqueueAction} from '../src/action-queue.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {residentCollisionFree,residentIdsForSimulation} from '../src/resident-activity-runtime.js';
const source=JSON.parse(readFileSync(process.argv[2]||'../seed.json','utf8'));
const copy=x=>JSON.parse(JSON.stringify(x));
const check=(x,message)=>{if(!x)throw Error(message);};
const stove='shop-stove-902',prep='shop-prep-901',cases=[];
// Preserve the four admitted copper cases; modern covers both CAS fixtures
// plus the constrained native adapter against the same cookware/hand pose.
for(const [id,yaw,sku] of [
 [source.ids[0],0,'stove.copper'],[source.ids[1],90,'stove.copper'],['alex',180,'stove.copper'],['mira',270,'stove.copper'],
 [source.ids[0],0,'stove.modern'],[source.ids[1],90,'stove.modern'],['mira',270,'stove.modern']]){
 const root=loadHousehold(copy(source.admittedRoot));
 root.world.furniture.instances.push(
  {instanceId:prep,prefabId:'prep',itemDefinitionId:'prep.oak',x:9.2,z:1.5,yaw:0,location:'home'},
  {instanceId:stove,prefabId:'stove',itemDefinitionId:sku,x:11.3,z:1.5,yaw,location:'home'});
 for(const who of residentIdsForSimulation(root))getActor(root,who).autonomy.enabled=false;
 const actor=getActor(root,id),legacy=id==='alex'||id==='mira';
 const place=(kind,target)=>{
  const goal=furnitureActionApproach(root.world,kind,target);
  check(goal&&residentCollisionFree(root,id,goal),'cooking held fixture approach '+id+' '+yaw+' '+kind);
  actor.position={...goal};
 };
 const detail=()=>JSON.stringify({id,yaw,action:actor.action,position:actor.position,event:actor.event});
 place('fridge');
 if(legacy){
  check(chooseResidentAction(root,'cook',false,id,stove,null,null,null,null,'cook.soup'),'native legacy admission '+detail());
  check(actor.action?.cookStage==='toFridge'&&actor.action.phase==='walking','native legacy fridge '+detail());
  arrive(actor);actor.action.cookStage='taking';
  tickHousehold(root,5);
 }else{
  check(enqueueAction(root.actionQueues,id,{type:'object',actionId:'cook',targetInstanceId:stove,recipeId:'cook.soup'}),'native cooking queue '+detail());
  tickHousehold(root,.1);tickHousehold(root,.1);tickHousehold(root,2.7);tickHousehold(root,5);
 }
 check(actor.action?.prepInstanceId===prep&&actor.action.cookStage==='toPrep','native prep reservation '+detail());
 place('prep',prep);
 if(legacy){arrive(actor);actor.action.cookStage='preparing';}else tickHousehold(root,.1);
 tickHousehold(root,8);
 check(actor.action?.cookStage==='toStove'&&actor.action.phase==='walking','native toStove '+detail());
 place('cook',stove);
 if(legacy){arrive(actor);actor.action.cookStage='cooking';}else tickHousehold(root,.1);
 tickHousehold(root,3);
 check(actor.action?.id==='cook'&&actor.action.cookStage==='cooking'&&actor.action.phase==='using','native cooking stage '+detail());
 const restored=loadHousehold(copy(root)),held=getActor(restored,id);
 check(held.action?.id==='cook'&&held.action.cookStage==='cooking'&&held.action.phase==='using'&&held.action.targetInstanceId===stove,'native cooking restore '+detail());
 cases.push({id,yaw,legacy,stove,sku,root:copy(restored)});
}
writeFileSync(process.argv[3]||'../seed-copper.json',JSON.stringify({key:source.key,tour:source.tour,cases}));
for(const [sku,prefix] of [['stove.copper','COPPER'],['stove.modern','MODERN']])console.log(prefix+'_NATIVE_SEED',JSON.stringify(cases.filter(c=>c.sku===sku).map(({id,yaw,legacy})=>({id,yaw,legacy}))));
