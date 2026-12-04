import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
import {activeResidenceIds,savedResidentActor} from '../src/resident-registry.js';
import {createProfile} from '../src/trait-catalog.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {queueAddressedSocial,dispatchAddressedSocial} from '../src/resident-social-runtime.js';
import {startPhoneCall} from '../src/phone-calls.js';
import {setIndependentHouseholdControls} from '../src/resident-activity-runtime.js';
export const copy=x=>JSON.parse(JSON.stringify(x));
export const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
export function storage(source,key='v1',bound='bound',envelope=null){
 const map=new Map([[key,source]]);if(envelope!==null)map.set(bound,envelope);
 let fault='none',writes=0;
 return {map,arm(f){fault=f;writes=0;},writes:()=>writes,getItem:k=>map.get(k)??null,setItem(k,v){
  assert.equal(k,bound);writes++;
  if(fault==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
  map.set(k,v);if(fault==='after-throw')throw Error('after storage write');
 }};
}
export function admitSocial(root,a,b,others){
 let spot;
 for(let x=14;x<=20&&!spot;x+=.5)for(let z=6;z<=11&&!spot;z+=.5){
  const p={x,z},q={x:x+1.05,z};
  if([p,q].every(v=>isWalkable(v.x,v.z,root.world)&&others.every(who=>{
   const w=savedResidentActor(root,who).position;return Math.hypot(w.x-v.x,w.z-v.z)>1.2;
  }))&&isClearLine(p,q,root.world)&&findPath(p,q,root.world))spot=[p,q];
 }
 assert.ok(spot,'reachable disjoint social pair');
 savedResidentActor(root,a).position=spot[0];savedResidentActor(root,b).position=spot[1];
 assert.ok(queueAddressedSocial(root,a,b,'talk'));
 assert.equal(dispatchAddressedSocial(root),true);
 assert.equal(root.additionalSocial.initiator,a);assert.equal(root.additionalSocial.partner,b);
 return root.additionalSocial;
}
export function boundFixture(order='social-first',key='v1',bound='bound'){
 const seed=loadHousehold(copy(newHousehold('2026-11-21')));setHouseholdAutonomy(seed,false);
 const source=JSON.stringify(seed),st=storage(source,key,bound);
 const s=openIndependentStorageSession(st,key,bound);assert.equal(s.status,'ready',s.reason);ok(s.write());
 const draft={identity:{firstName:'Test',lastName:'Resident',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
 while(activeResidenceIds(s.root).length<4){const created=ok(s.profile({type:'create',draft}));ok(s.profile({type:'admit',id:created.id}));}
 const root=s.root;assert.ok(setIndependentHouseholdControls(root,{paused:false,autonomy:false}));
 const [a,b,c,d]=activeResidenceIds(root);
 if(order==='phone-first'||order==='phone-only')ok(startPhoneCall(root,a,b));
 if(order!=='phone-only')admitSocial(root,c,d,[a,b]);
 if(order==='social-first')ok(startPhoneCall(root,a,b));
 return {s,st,source,root,key,bound};
}
