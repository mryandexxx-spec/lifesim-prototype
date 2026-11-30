import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,getActor,setHouseholdAutonomy,tickHousehold} from '../src/household.js';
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
test('3/4 resident agreement is independent and pair receipt cannot claim group',()=>{for(const n of [3,4]){const r=make(),extra=['resident_3','resident_4'].slice(0,n-2);r.population={linksByResident:Object.fromEntries(['alex','mira',...extra].map(id=>[id,{familyId:'family_1',dwellingId:'dwelling_1'}])),residentsById:Object.fromEntries(extra.map(id=>[id,{}])),kinship:[]};const p=proposal(r,{participants:[...ids,...extra]});assert.ok(p);agree(r,p);assert.equal(r.familyPlans.plans[0].status,'proposed');for(const id of extra)assert.ok(respondFamilyPlan(r,p.id,1,id,'accept'));r.minutes=p.start;assert.ok(markFamilyPlanRunning(r,p.id,1));assert.ok(observeFamilySocialReceipt(r,receipt(r),p.id,1));assert.equal(r.familyPlans.plans[0].status,'running');assert.equal(r.familyPlans.history.length,0);r.population.linksByResident[extra[0]].dwellingId='dwelling_2';assert.ok(advanceFamilyPlans(r));assert.equal(r.familyPlans.history[0].status,'cancelled');}});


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
});
