import assert from 'node:assert/strict';
import {getActor,setHouseholdAutonomy} from '../src/household.js';
import {applySocialEvent,observePairViews} from '../src/social-graph.js';
import {isWalkable,isClearLine} from '../src/navigation.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
export function warmCouple(root,a='resident_3',b='resident_4'){
 setHouseholdAutonomy(root,false);root.minutes=8000;
 for(const id of residentIdsForSimulation(root)){
  const p=getActor(root,id);p.minutes=8000;Object.assign(p.needs,{energy:95,hunger:95,hygiene:95,bladder:95,fun:95,social:65});p.mind.mood.value=90;
 }
 assert.ok(applySocialEvent(root.socialGraph,{type:'introduced',actorId:a,targetId:b,at:480}));
 assert.ok(observePairViews(root.socialGraph,a,b,{[a]:{friendship:90,trust:92,tension:0},[b]:{friendship:90,trust:92,tension:0}}));
 for(const [actorId,targetId,type,at] of [[a,b,'romance.flirt',900],[b,a,'romance.flirt',2400],[a,b,'romance.flirt',3900],[a,b,'romance.confess',4200],[a,b,'romance.date',4500],[a,b,'romance.tender',5000],[b,a,'romance.tender',5400]])
  assert.ok(applySocialEvent(root.socialGraph,{actorId,targetId,type,at}));
 outer:for(let x=-4;x<4;x+=.5)for(let z=-3;z<3;z+=.5){
  const p={x,z},q={x:x+1.05,z};
  if(![p,q].every(v=>isWalkable(v.x,v.z,root.world))||!isClearLine(p,q,root.world))continue;
  if(residentIdsForSimulation(root).filter(id=>id!==a&&id!==b).some(id=>[p,q].some(v=>Math.hypot(v.x-getActor(root,id).position.x,v.z-getActor(root,id).position.z)<1.1)))continue;
  getActor(root,a).position=p;getActor(root,b).position=q;break outer;
 }
 return root;
}
