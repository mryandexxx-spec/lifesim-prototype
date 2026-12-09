import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {detachLoadedV1Household} from '../src/resident-registry.js';
import {prepareCompactDraftResidenceLayout,prepareCompactDraftJoinLayout,validateCompactOwnerCheckpointBytes} from '../src/independent-migration-stage.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {createProspectiveResidentialGeometry,restoreCompactResidentialWorld,compactNativeLotView} from '../src/city/native-lot.js';
import {sanitizeQueueCommand} from '../src/action-queue.js';
import {isWalkable,findPath} from '../src/navigation.js';
export const copy=x=>JSON.parse(JSON.stringify(x));
export const ok=r=>{assert.equal(r?.ok,true,r?.reason);return r;};
export const raw=l=>JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout:l});
export const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
export const topology=ok(createNeighborhoodTopology());
export const NEEDS=Object.freeze({energy:98,hunger:80,bladder:80,hygiene:80,fun:40,social:80});
export const WAVES=Object.freeze([184,367,550]); // Applied immediately BEFORE this numbered quantum, native actor order.
export function fixtures(){
 let root=loadHousehold(copy(newHousehold('2026-11-23')));setHouseholdAutonomy(root,false);const profiles=[];
 for(let i=0;i<5;i++){
  const c=ok(proposeCharacterCreation(root,{identity:{firstName:'Manual'+i,lastName:'Fixture',lifeStage:'adult'},
   personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'home',
   appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold));
  root=c.root;profiles.push(copy(root.characterLibrary.profilesById[c.id]));
 }
 const all=[];
 for(const lotId of ['sage-cottage','birch-court']){
  const address={householdId:'residence-'+lotId,dwellingId:'home-'+lotId,lotId};
  let l=copy(ok(prepareCompactDraftResidenceLayout({topology,address,profile:profiles[0],clock:detachLoadedV1Household(root).clock,
   nextResidentSerial:root.characterLibrary.nextResidentSerial,globals:{calendar:root.calendar,sportsWorld:root.sportsWorld,...(root.artMarket?{artMarket:root.artMarket}:{})},
   allocators:{nextEmploymentId:root.careerSystem.nextEmploymentId,nextApplicationId:root.recruitmentSystem.nextApplicationId}})).layout);
  for(let n=1;n<=4;n++){
   if(n>1)l=copy(ok(prepareCompactDraftJoinLayout(raw(l),{topology,address,profile:profiles[n-1],nextResidentSerial:root.characterLibrary.nextResidentSerial})).layout);
   if(![1,2,4].includes(n))continue;
   const layout=copy(l),ids=Object.keys(layout.people);
   // Synthetic, disclosed PRE-ingress needs. Never change M1 admission poses.
   for(const id of ids)Object.assign(layout.people[id].actor.needs,NEEDS);
   ok(validateCompactOwnerCheckpointBytes(raw(layout),{topology,address}));
   const geometry=ok(createProspectiveResidentialGeometry(topology,lotId)).geometry;
   const world=ok(restoreCompactResidentialWorld(layout.shared.world,geometry)).world,view=compactNativeLotView(geometry,world);
   const move=p=>{const c=sanitizeQueueCommand(ids[0],{type:'move',x:p.x,z:p.z},ids);assert.ok(c&&isWalkable(c.x,c.z,world));return c;};
   const vacate=ids.map(id=>move(layout.people[id].actor.position));
   const front=geometry.shell.north*geometry.step;
   const openings=world.construction.openings.filter(o=>o.type==='door').map(o=>{
    const cells=o.edgeIds.map(id=>Number(id.split(':').at(-1))),minX=Math.min(...cells)*geometry.step,maxX=(Math.max(...cells)+1)*geometry.step;
    return {openingId:o.id,minX,maxX,center:(minX+maxX)/2,front};
   });
   const thresholds=ids.map((_,i)=>({...openings[Math.floor(i/2)],fromSide:i%2?1:-1,toSide:i%2?-1:1}));
   // Two free parallel lanes .6m apart through the SAME native 1.5m aperture.
   // The measured trip must cross that aperture, not route around the shell.
   const sites=thresholds.map(t=>move({x:t.center+(t.fromSide<0?-.3:.3),z:t.front+t.fromSide}));
   const opposing=thresholds.map(t=>move({x:t.center+(t.fromSide<0?-.3:.3),z:t.front+t.toSide}));
   const routes=ids.map((id,i)=>({stage:findPath(layout.people[id].actor.position,sites[i],world),opposing:findPath(sites[i],opposing[i],world)}));
   assert.ok(routes.every(r=>r.stage&&r.opposing));
   for(let i=0;i<n;i++){
    const t=thresholds[i],points=[sites[i],...routes[i].opposing];
    assert.ok(points.some((p,j)=>j&&((points[j-1].z-t.front)*(p.z-t.front)<=0)&&p.z!==points[j-1].z&&
     (p.z-points[j-1].z)*t.toSide>0&&(()=>{const a=points[j-1],x=a.x+(p.x-a.x)*(t.front-a.z)/(p.z-a.z);return x>t.minX+.25&&x<t.maxX-.25;})()),'frozen native route must cross its actual door');
   }
   const care=Object.fromEntries(['bed','fridge','shower','toilet','sofa'].map(actionId=>[actionId,{type:'object',actionId,targetInstanceId:world.furniture.instances.find(f=>f.prefabId===actionId).instanceId}]));
   all.push({lotId,n,address,ids,bytes:raw(layout),sourceHash:hash(raw(layout)),vacate,sites,opposing,thresholds,routes,care,waitingProfile:profiles[4]});
  }
 }
 return all;
}
