import {reputationContext} from '../src/reputation.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,setHouseholdAutonomy,tickHousehold,residentMealSequence} from '../src/household.js';
import {newGame} from '../src/simulation.js';
import {startSocial,arriveSocial,cancelSocial} from '../src/relationships.js';
import {queueAddressedSocial,cancelAddressedSocial} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {markAcquainted,getPair} from '../src/social-graph.js';
import {applySocialEvent} from '../src/social-graph.js';
import {proposeFamilyPlan,respondFamilyPlan,reviseFamilyPlan,markFamilyPlanRunning,observeFamilySocialReceipt,advanceFamilyPlans,familyPlanView,restoreFamilyPlans,traditionStatus,commonFamilyInterval,FAMILY_PLAN_LIMIT} from '../src/family-plans.js';
const clone=x=>JSON.parse(JSON.stringify(x));
const make=()=>{const r=newHousehold();r.paused=false;return r;};
const ids=['alex','mira'];
const proposal=(r,patch={})=>proposeFamilyPlan(r,{initiator:'alex',participants:ids,activity:'leisure',start:Math.ceil(r.minutes)+20,end:Math.ceil(r.minutes)+100,...patch});
const agree=(r,p)=>respondFamilyPlan(r,p.id,p.revision,'mira','accept');
function receipt(r,type='leisure.accepted'){return applySocialEvent(r.socialGraph,{type,actorId:'alex',targetId:'mira',at:r.minutes,token:'ls09-test:'+r.socialGraph.nextSeq});}
test('old v1 and read model do not allocate family state',()=>{const r=make();assert.equal(r.familyPlans,undefined);assert.deepEqual(familyPlanView(r).plans,[]);assert.equal(loadHousehold(clone(r)).familyPlans,undefined);});
test('proposal validates participant membership and window',()=>{const r=make();assert.equal(proposal(r,{participants:['alex','resident_99']}),null);assert.equal(proposal(r,{participants:['alex','alex']}),null);assert.equal(proposal(r,{start:0,end:1}),null);assert.equal(proposal(r,{activity:'unknown'}),null);const p=proposal(r);assert.ok(p);assert.equal(proposal(r),null);assert.equal(p.status,'proposed');assert.deepEqual(p.accepted,['alex']);assert.equal(markFamilyPlanRunning(r,p.id,1),false);});
test('accept, revision, stale response, refusal and no side effects',()=>{const r=make();const graph=clone(r.socialGraph),queue=clone(r.actionQueues);const p=proposal(r);assert.ok(agree(r,p));assert.ok(reviseFamilyPlan(r,p.id,1,'mira',p.start+10,p.end+10));assert.equal(respondFamilyPlan(r,p.id,1,'alex','accept'),false);assert.ok(respondFamilyPlan(r,p.id,2,'alex','accept'));assert.ok(respondFamilyPlan(r,p.id,2,'mira','withdraw'));assert.equal(r.familyPlans.history[0].status,'cancelled');assert.deepEqual(r.socialGraph,graph);assert.deepEqual(r.actionQueues,queue);});
test('time jump expires; active snapshot survives root v1 reload; no duplicate IDs',()=>{let r=make();const p=proposal(r);assert.ok(agree(r,p));r=loadHousehold(clone(r));assert.equal(r.familyPlans.plans[0].status,'agreed');r.minutes=p.end+10;assert.ok(advanceFamilyPlans(r));assert.equal(r.familyPlans.history[0].status,'expired');assert.equal(proposal(r).id,p.id+1);});
test('bounded active plans never evicted',()=>{const r=make(),now=Math.ceil(r.minutes);for(let i=0;i<FAMILY_PLAN_LIMIT;i++)assert.ok(proposal(r,{start:now+20+i,end:now+100+i}));assert.equal(proposal(r,{start:now+200,end:now+300}),null);assert.equal(r.familyPlans.plans.length,FAMILY_PLAN_LIMIT);});
test('native graph receipt is required; only exact bound pair plan fulfilled once',()=>{const r=make(),p=proposal(r);assert.ok(agree(r,p));r.minutes=p.start;assert.ok(markFamilyPlanRunning(r,p.id,1));assert.equal(observeFamilySocialReceipt(r,{seq:1,type:'leisure.accepted',at:r.minutes,actorId:'alex',targetId:'mira'},p.id,1),false);const e=receipt(r);assert.ok(e);assert.ok(observeFamilySocialReceipt(r,e,p.id,1));assert.equal(r.familyPlans.history[0].status,'fulfilled');assert.deepEqual(r.familyPlans.history[0].attended,ids);assert.equal(observeFamilySocialReceipt(r,e,p.id,1),false);const restored=loadHousehold(clone(r));assert.deepEqual(restored.familyPlans,r.familyPlans);});
test('three distinct days form a tradition; dormant and revival are projections',()=>{const r=make();for(let i=0;i<3;i++){r.minutes+=1440;assert.ok(observeFamilySocialReceipt(r,receipt(r)));}const t=r.familyPlans.traditions[0];assert.equal(traditionStatus(t,r.minutes),'active');r.minutes+=8*1440;assert.equal(traditionStatus(t,r.minutes),'dormant');assert.ok(observeFamilySocialReceipt(r,receipt(r)));assert.equal(traditionStatus(t,r.minutes),'active');assert.equal(r.familyPlans.traditions.length,1);});
test('same-day duplicates do not form traditions; rejected receipt types ignored',()=>{const r=make();for(let i=0;i<4;i++){r.minutes+=2;assert.ok(observeFamilySocialReceipt(r,receipt(r)));}assert.equal(r.familyPlans.traditions[0].days.length,1);assert.equal(traditionStatus(r.familyPlans.traditions[0],r.minutes),'forming');r.minutes+=2;assert.equal(observeFamilySocialReceipt(r,receipt(r,'leisure.refused')),false);});
test('invalid saved fields fail closed, running without native binding cancelled on load',()=>{let r=make();const p=proposal(r);agree(r,p);r.minutes=p.start;markFamilyPlanRunning(r,p.id,1);const raw=clone(r);assert.equal(loadHousehold(raw).familyPlans.history[0].status,'cancelled');raw.familyPlans.nextId=1;assert.throws(()=>loadHousehold(raw),/Invalid family plan/);});
test('interval intersection and input bounds',()=>{assert.equal(commonFamilyInterval([[0,15],[20,30],[25,40]],0,60,15),40);assert.equal(commonFamilyInterval([[0,50]],0,60,15),null);assert.equal(commonFamilyInterval([[20,10]],0,60,15),null);assert.equal(commonFamilyInterval([],1430,1500,30),1430);});
test('3/4 resident agreement is independent and pair receipt cannot claim group',()=>{for(const n of [3,4]){const r=realHousehold(n),extra=['resident_3','resident_4'].slice(0,n-2);const p=proposal(r,{participants:[...ids,...extra]});assert.ok(p);agree(r,p);assert.equal(r.familyPlans.plans[0].status,'proposed');for(const id of extra)assert.ok(respondFamilyPlan(r,p.id,1,id,'accept'));r.minutes=p.start;assert.ok(markFamilyPlanRunning(r,p.id,1));assert.ok(observeFamilySocialReceipt(r,receipt(r),p.id,1));assert.equal(r.familyPlans.plans[0].status,'running');assert.equal(r.familyPlans.history.length,0);r.population.linksByResident[extra[0]].dwellingId='dwelling_2';assert.ok(advanceFamilyPlans(r));assert.equal(r.familyPlans.history[0].status,'cancelled');}});

test('membership links cannot promote an unowned CAS record into a family plan',()=>{const r=make();r.population={linksByResident:{resident_3:{familyId:'family_1',dwellingId:'dwelling_1'}},residentsById:{resident_3:{}},kinship:[]};assert.throws(()=>proposal(r,{participants:['alex','resident_3']}),/Unknown CAS membership resident/);assert.equal(r.familyPlans,undefined);});

function realHousehold(n){
 let r=newHousehold();const all=['alex','mira','resident_3','resident_4'].slice(0,n);
 if(n>2){r.population={schema:1,nextResidentSerial:n+1,residentsById:Object.fromEntries(all.slice(2).map(id=>[id,{id,identity:{firstName:id,lastName:'Тест',lifeStage:'adult'},actor:newGame()}])),linksByResident:Object.fromEntries(all.map(id=>[id,{familyId:'family_1',dwellingId:'dwelling_1'}])),kinship:[]};r=loadHousehold(clone(r));}
 setHouseholdAutonomy(r,false);r.paused=false;return r;
}
function placePair(r,a,b){
 for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
 const p={x,z},q={x:x+1.05,z};if(!isWalkable(p.x,p.z,r.world)||!isWalkable(q.x,q.z,r.world)||!isClearLine(p,q,r.world)||!findPath(p,q,r.world)||r.socialGraph.persons.filter(id=>id!==a&&id!==b).some(id=>[p,q].some(v=>Math.hypot(v.x-getActor(r,id).position.x,v.z-getActor(r,id).position.z)<1.2)))continue;
 getActor(r,a).position=p;getActor(r,b).position=q;return;
 }assert.fail('no walkable interaction spot');
}
function readyPair(r,a,b){
 placePair(r,a,b);markAcquainted(r.socialGraph,a,b,r.minutes);
 for(const id of [a,b]){const p=getActor(r,id);for(const key of ['energy','hunger','hygiene','bladder','fun','social'])p.needs[key]=90;getPair(r.socialGraph,a,b).views[id]={friendship:90,trust:90,tension:0};}
}
for(const n of [2,3,4])test('C2 native pair session binds exact plan, survives reload and settles once: '+n+' residents',()=>{
 let r=realHousehold(n),a=n===2?'alex':'resident_3',b=n===4?'resident_4':'mira';readyPair(r,a,b);
 const p=proposeFamilyPlan(r,{initiator:a,participants:[a,b],activity:'conversation',start:Math.ceil(r.minutes)+1,end:Math.ceil(r.minutes)+100});
 assert.ok(respondFamilyPlan(r,p.id,1,b,'accept'));r.minutes=p.start;r.otherSim.minutes=r.minutes;
 if(n===2){assert.ok(startSocial(r,'talk',a,getActor(r,a).position));assert.ok(arriveSocial(r));}else{assert.ok(queueAddressedSocial(r,a,b,'talk'));tickHousehold(r,.1);}
 assert.equal(r.familyPlans.plans[0].status,'running');const seq=r.socialGraph.nextSeq;
 tickHousehold(r,4);r=loadHousehold(clone(r));r.paused=false;
 assert.equal(r.familyPlans.plans[0].status,'running');tickHousehold(r,30);
 assert.equal(r.familyPlans.history[0].status,'fulfilled');assert.deepEqual(r.familyPlans.history[0].attended,[a,b].sort());assert.equal(r.socialGraph.nextSeq,seq+1);
 assert.equal(reputationContext(r.socialGraph,a,b,r.minutes).dimensions.reliability?.directCount,1);
 assert.equal(reputationContext(r.socialGraph,b,a,r.minutes).dimensions.reliability?.directCount,1);
 for(const c of r.socialGraph.persons.filter(id=>id!==a&&id!==b))assert.equal(reputationContext(r.socialGraph,c,a,r.minutes).known,false);
 r=loadHousehold(clone(r));assert.equal(reputationContext(r.socialGraph,a,b,r.minutes).dimensions.reliability?.directCount,1);
 assert.equal(r.familyPlans.traditions.length,1);const saved=clone(r.familyPlans);tickHousehold(r,10);assert.deepEqual(r.familyPlans,saved);
});
test('C2 actual cancelled legacy action cannot complete plan; unrelated talk does not bind expired plan',()=>{
 const r=realHousehold(2);readyPair(r,'alex','mira');const p=proposal(r,{activity:'conversation'});agree(r,p);r.minutes=p.start;r.otherSim.minutes=r.minutes;
 assert.ok(startSocial(r,'talk','alex',r.position));assert.ok(arriveSocial(r));assert.ok(cancelSocial(r));tickHousehold(r,1);
 assert.equal(r.familyPlans.history[0].status,'cancelled');assert.equal(r.familyPlans.traditions.length,0);
});
test('C2 ordinary native social completions create tradition evidence without plan',()=>{
 const r=realHousehold(2);readyPair(r,'alex','mira');
 for(let i=0;i<3;i++){r.minutes+=1440;r.otherSim.minutes=r.minutes;assert.ok(startSocial(r,'talk','alex',r.position));assert.ok(arriveSocial(r));tickHousehold(r,30);}
 assert.equal(r.familyPlans.traditions.length,1);assert.equal(traditionStatus(r.familyPlans.traditions[0],r.minutes),'active');
 const fact=familyBiographyFacts(r,'alex')[0];assert.equal(fact.activity,'conversation');assert.deepEqual(fact.participants,['alex','mira']);assert.equal(fact.at,r.familyPlans.traditions[0].formedAt);assert.deepEqual(familyBiographyFacts(loadHousehold(clone(r)),'alex'),[fact]);assert.equal(familyPairFacts(r,'alex','mira').traditions[0].status,'active');
});

import {diningSeatApproach} from '../src/dining.js';
import {residentIdsForSimulation,tickAdditionalResidents,validAdditionalAction,residentCollisionFree} from '../src/resident-activity-runtime.js';
const mealTable='shop-dining-ls09';
function diningHome(n){
 const r=realHousehold(n),all=residentIdsForSimulation(r);assert.equal(all.length,n);
 r.world.furniture.instances.push({instanceId:mealTable,prefabId:'diningtable',itemDefinitionId:'diningtable.farm',x:8,z:0,yaw:0,location:'home'});
 const points=[[-.95,2.25,0],[.95,-2.25,180],[.95,2.25,0],[-.95,-2.25,180]];
 for(let i=0;i<n;i++){const [x,z,yaw]=points[i],seat='shop-chair-ls09-'+i;r.world.furniture.instances.push({instanceId:seat,prefabId:'chair',itemDefinitionId:'chair.loft',x:8+x,z,yaw,location:'home'});}
 for(let i=0;i<n;i++){const actor=getActor(r,all[i]),seat='shop-chair-ls09-'+i,point=diningSeatApproach(r.world,mealTable,seat);assert.ok(point,'physical seat '+seat);actor.position={x:point.x,z:point.z};actor.action={id:'dining',phase:'using',elapsed:0,automatic:false,targetInstanceId:mealTable,diningSeatInstanceId:seat,diningStage:'eating'};assert.ok(validAdditionalAction(actor.action),'native dining shape '+all[i]);}
 for(const id of all)assert.ok(residentCollisionFree(r,id,getActor(r,id).position),'separate physical chair '+id);
 return {r,all};
}
for(const n of [2,3,4])test('C2B real overlapping dining ticks '+n+' residents, full plan proof',()=>{
 let {r,all}=diningHome(n);
 const now=Math.ceil(r.minutes)+1,p=proposeFamilyPlan(r,{initiator:'alex',participants:all,activity:'meal',start:now,end:now+90});
 for(const id of all.slice(1))assert.ok(respondFamilyPlan(r,p.id,1,id,'accept'));
 r.minutes=now;r.otherSim.minutes=now;
 tickHousehold(r,4);assert.equal(r.familyPlans.plans[0].status,'running');assert.equal(r.familyPlans.history.length,0);
 tickHousehold(r,5);assert.equal(r.familyPlans.mealTracks[0].bestIds.length,n);
 tickHousehold(r,30);assert.equal(r.familyPlans.history[0].status,'fulfilled');assert.deepEqual(r.familyPlans.history[0].attended,all.slice().sort());
 assert.equal(r.familyPlans.traditions[0].activity,'meal');assert.deepEqual(r.familyPlans.traditions[0].participants,all.slice().sort());assert.equal(r.familyPlans.mealTracks.length,0);
 const proof=r.familyPlans.history[0].proof;tickHousehold(r,30);assert.equal(r.familyPlans.history.length,1);assert.equal(r.familyPlans.history[0].proof,proof);
});
test('C2B four-person plan with only three real diners records partial, not absent resident',()=>{
 const {r,all}=diningHome(4);getActor(r,all[3]).action=null;
 const now=Math.ceil(r.minutes)+1,p=proposeFamilyPlan(r,{initiator:'alex',participants:all,activity:'meal',start:now,end:now+90});for(const id of all.slice(1))respondFamilyPlan(r,p.id,1,id,'accept');
 r.minutes=now;r.otherSim.minutes=now;tickHousehold(r,10);tickHousehold(r,30);
 assert.equal(r.familyPlans.history[0].status,'partial');assert.deepEqual(r.familyPlans.history[0].attended,all.slice(0,3).sort());
});
test('C2B short overlap and invalidated chair never qualify',()=>{
 const {r,all}=diningHome(3);tickHousehold(r,3);for(const id of all.slice(1))getActor(r,id).action=null;
 tickHousehold(r,30);assert.equal(r.familyPlans?.traditions.length??0,0);
});

test('C2B additional native adapter emits only actual elapsed eating intervals',()=>{
 const {r,all}=diningHome(3);const samples=[];r.minutes+=4;tickAdditionalResidents(r,4,null,null,samples);assert.equal(samples.length,1);assert.equal(samples[0].id,all[2]);assert.equal(samples[0].end-samples[0].at,4);
});
test('C2B deadline crossed in long tick settles once within window',()=>{
 const {r,all}=diningHome(2);const now=Math.ceil(r.minutes)+1,p=proposeFamilyPlan(r,{initiator:'alex',participants:all,activity:'meal',start:now,end:now+12});assert.ok(p);respondFamilyPlan(r,p.id,1,'mira','accept');r.minutes=now;r.otherSim.minutes=now;tickHousehold(r,15);assert.equal(r.familyPlans.history[0].status,'fulfilled');assert.equal(r.familyPlans.history[0].closedAt,p.end);const seq=r.familyPlans.nextMealSeq;tickHousehold(r,30);assert.equal(r.familyPlans.nextMealSeq,seq);
});
test('C2B shared eating survives paused save and reload',()=>{
 let {r,all}=diningHome(2);const now=Math.ceil(r.minutes)+1,p=proposeFamilyPlan(r,{initiator:'alex',participants:all,activity:'meal',start:now,end:now+90});respondFamilyPlan(r,p.id,1,'mira','accept');r.minutes=now;r.otherSim.minutes=now;tickHousehold(r,5);const saved=clone(r.familyPlans);r.paused=true;tickHousehold(r,15);assert.deepEqual(r.familyPlans,saved);r=loadHousehold(clone(r));r.paused=false;assert.equal(r.familyPlans.mealTracks[0].duration,5);tickHousehold(r,30);assert.equal(r.familyPlans.history[0].status,'fulfilled');assert.equal(r.familyPlans.nextMealSeq,2);
});

import {readFileSync} from 'node:fs';
import {currentAutonomyReason,rememberAutonomyReason} from '../src/autonomy-reason.js';
import {finishKitchenRecipe} from '../src/kitchen.js';
import {enqueueAction} from '../src/action-queue.js';
function willingMealHome(n){
 const {r,all}=diningHome(n);setHouseholdAutonomy(r,true);r.minutes=12*60;r.otherSim.minutes=r.minutes;
 for(const id of all){const p=getActor(r,id);p.action=null;p.autonomy.nextAt=0;p.needs.hunger=65;for(const k of ['energy','bladder','hygiene','fun','social'])p.needs[k]=90;}
 assert.ok(finishKitchenRecipe(r.kitchen,'cook.soup',0));if(n===4)assert.ok(finishKitchenRecipe(r.kitchen,'cook.soup',0));
 const plan=proposeFamilyPlan(r,{initiator:'alex',participants:all,activity:'meal',start:r.minutes,end:r.minutes+90});return {r,all,plan};
}
for(const n of [2,3,4])test('C2C agreed family meal is optional native intent for '+n+' residents',()=>{
 const {r,all,plan}=willingMealHome(n);assert.equal(residentMealSequence(r,'alex',null),null);
 for(const id of all.slice(1))assert.ok(respondFamilyPlan(r,plan.id,1,id,'accept'));
 const saved=clone(r);for(const id of all){const intent=residentMealSequence(r,id,null);assert.equal(intent?.reason,'family-meal');assert.equal(intent.targetInstanceId,mealTable);}
 assert.deepEqual(clone(r),saved,'read-only intent, no reservations/queue/stock mutations');
 const last=all.at(-1);assert.ok(enqueueAction(r.actionQueues,last,{type:'object',actionId:'fridge'}));assert.equal(residentMealSequence(r,'alex',null),null);
});
test('C2C competing care and withdrawn agreement veto discretionary meal',()=>{
 const {r,all,plan}=willingMealHome(2);respondFamilyPlan(r,plan.id,1,'mira','accept');assert.equal(residentMealSequence(r,'alex','bed'),null);
 getActor(r,'mira').needs.energy=20;assert.equal(residentMealSequence(r,'alex',null),null);getActor(r,'mira').needs.energy=90;
 respondFamilyPlan(r,plan.id,1,'mira','withdraw');assert.equal(residentMealSequence(r,'alex',null),null);
});
test('C2C LP10 explanation is attached only to admitted action; live scene forwards reason',()=>{
 const r=realHousehold(2),action={id:'dining',automatic:true};r.action=action;assert.equal(currentAutonomyReason(r,'alex',r),null);assert.ok(rememberAutonomyReason(r,'alex',action,'family-meal'));assert.match(currentAutonomyReason(r,'alex',r),/семейный план/);r.action={...action};assert.equal(currentAutonomyReason(r,'alex',r),null);
 assert.match(readFileSync(new URL('../src/game.js',import.meta.url),'utf8'),/remember\(meal\.reason\|\|/);
});

// Shared fractional clock: CAS reconstructs the previous tick from the root clock.
test('C4 fractional native clock samples retain exact cohort',()=>{const {r,all}=diningHome(2);const start=r.minutes;for(let i=0;i<100;i++)tickHousehold(r,.3);tickHousehold(r,2);assert.equal(r.familyPlans.traditions[0].participants.length,2);assert.equal(r.familyPlans.nextMealSeq,2);});

import {familyPairFacts,familyBiographyFacts} from '../src/family-plans.js';
test('C4B read-only pair summary and formed biography use actual cohort, not promises',()=>{
 const {r,all}=willingMealHome(4),p=r.familyPlans.plans[0];assert.equal(familyPairFacts(r,'alex','mira').plans[0].id,p.id);assert.equal(familyBiographyFacts(r,'alex').length,0);
 const at=r.minutes;for(const id of all.slice(1))assert.ok(respondFamilyPlan(r,p.id,1,id,'accept'));
 assert.equal(familyPairFacts(r,'resident_3','resident_4').plans[0].status,'agreed');assert.equal(familyPairFacts(r,'alex','resident_99').plans.length,0);assert.equal(r.minutes,at);
 const snapshot=clone(r);familyPairFacts(r,'alex','mira');familyBiographyFacts(r,'alex');assert.deepEqual(clone(r),snapshot);
});
test('C4B live pair and biography reuse family evidence, not duplicate storage',()=>{
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8'),bio=readFileSync(new URL('../src/life-biography-ui.js',import.meta.url),'utf8');assert.match(game,/familyPairFacts\(game,id,target\)/);assert.match(bio,/familyBiographyFacts\(root,id\)/);
});

test('C4B slot selection returns canonical integer game minutes after fractional busy interval',()=>assert.equal(commonFamilyInterval([[0,15.2]],0,60,15),16));

import {startSharedSocial} from '../src/relationships.js';
import {planPairedHobby} from '../src/paired-hobby.js';
import {planSharedTv} from '../src/tv-together.js';
import {sportsFixtures} from '../src/sports-league.js';
function startFamilyShared(r,activity,choice,plan){
 assert.ok(plan,'native two-person station');const p=proposeFamilyPlan(r,{initiator:'alex',participants:['alex','mira'],activity,start:Math.ceil(r.minutes),end:Math.ceil(r.minutes)+100});assert.ok(p);assert.ok(agree(r,p));r.minutes=p.start;r.otherSim.minutes=p.start;
 assert.ok(startSharedSocial(r,'alex',plan.places.alex,'leisure',choice,false,plan));for(const id of ['alex','mira'])getActor(r,id).position={x:plan.places[id].x,z:plan.places[id].z};assert.ok(arriveSocial(r));assert.equal(r.familyPlans.plans[0].status,'running');return p;
}
test('C4C native paired music establishes specific evidence and fulfills exact music plan',()=>{
 const r=realHousehold(2);readyPair(r,'alex','mira');const ctx={residents:[r.position,r.otherSim.position]};const first=findMarketPlacement(r.world.furniture,r.shop,'music.starter',ctx);const poses=[first,...[6.4,8.4,10.5,12.2,0,-1.5,2.8].flatMap(x=>[-2.3,0,2.3,3.5].flatMap(z=>[0,90,180,270].map(yaw=>({x,z,yaw}))))].filter(Boolean);let plan=null;for(const pose of poses){const tx=buyMarketItem(r.world.furniture,r.shop,'music.starter',pose,ctx);if(!tx.ok)continue;const trial={...r,world:{...r.world,furniture:tx.world},shop:tx.shop};const candidate=planPairedHobby(trial,'alex','music',tx.instanceId);if(candidate){r.world.furniture=tx.world;r.shop=tx.shop;plan=candidate;break;}}assert.ok(plan,'legal purchase with two actual reachable positions');startFamilyShared(r,'music','music',plan);for(let i=0;i<8;i++)tickHousehold(r,4);
 assert.equal(r.familyPlans.history[0].status,'fulfilled');assert.equal(r.familyPlans.traditions[0].activity,'music');assert.deepEqual(loadHousehold(clone(r)).familyPlans,r.familyPlans);
});
test('C4C actual live match versus ordinary TV: only native sports memory fulfills sport plan',()=>{
 for(const live of [true,false]){const r=realHousehold(2);readyPair(r,'alex','mira');const match=sportsFixtures(r.sportsWorld)[0];r.minutes=live?match.kickoff+7:Math.max(0,match.kickoff-100);r.otherSim.minutes=r.minutes;const plan=planSharedTv(r,'alex','home-tv-1');startFamilyShared(r,'sports','tv',plan);for(let i=0;i<8;i++)tickHousehold(r,4);
 assert.equal(r.familyPlans.history[0].status,live?'fulfilled':'cancelled');assert.equal(r.familyPlans.traditions[0].activity,live?'sports':'leisure');}
});

import {findMarketPlacement,buyMarketItem} from '../src/furniture-shop.js';

import {familySocialOptions} from '../src/family-plans.js';
import {autonomousSocialChoice} from '../src/relationships.js';
import {startFamilyAddressedSocial} from '../src/resident-social-runtime.js';
function plannedTalkHome(n){const r=realHousehold(n),a=n===2?'alex':'resident_3',b=n===2?'mira':'resident_4';readyPair(r,a,b);setHouseholdAutonomy(r,true);r.minutes=2*1440+12*60;r.otherSim.minutes=r.minutes;for(const id of [a,b]){const p=getActor(r,id);p.autonomy.nextAt=0;p.mind.mood.value=80;p.needs.social=25;p.needs.fun=45;}const p=proposeFamilyPlan(r,{initiator:a,participants:[a,b],activity:'conversation',start:r.minutes,end:r.minutes+90});assert.ok(p);return {r,a,b,p};}
for(const n of [2,4])test('C4D family social motive requires fresh consent and respects work/care/manual gates '+n,()=>{const {r,a,b,p}=plannedTalkHome(n);assert.deepEqual(familySocialOptions(r,a),[]);assert.ok(respondFamilyPlan(r,p.id,1,b,'accept'));assert.equal(familySocialOptions(r,a)[0].id,p.id);getActor(r,b).needs.energy=20;assert.deepEqual(familySocialOptions(r,a),[]);getActor(r,b).needs.energy=90;assert.ok(enqueueAction(r.actionQueues,b,{type:'object',actionId:'fridge'}));assert.deepEqual(familySocialOptions(r,a),[]);});
test('C4D addressed native voluntary talk admits exact pair without persistent queue and withdraw cancels',()=>{const {r,a,b,p}=plannedTalkHome(4);assert.ok(respondFamilyPlan(r,p.id,1,b,'accept'));assert.ok(startFamilyAddressedSocial(r));assert.equal(r.additionalSocial.automatic,true);assert.deepEqual([r.additionalSocial.initiator,r.additionalSocial.partner],[a,b]);assert.equal(r.actionQueues.byResident[a].length,0);assert.ok(respondFamilyPlan(r,p.id,1,b,'withdraw'));tickHousehold(r,.3);assert.equal(r.additionalSocial,null);assert.equal(r.actionQueues.byResident[a].length,0);assert.equal(r.familyPlans.history[0].status,'cancelled');});
