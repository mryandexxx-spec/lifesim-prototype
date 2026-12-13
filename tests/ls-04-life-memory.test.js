import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold,tickHousehold,setHouseholdAutonomy,residentOptionalDomainOrder,tryResidentOptionalActivity,residentGardenOpportunity,residentPoolOpportunity} from '../src/household.js';
import {newSocialGraph,applySocialEvent,getPair,episodeContext,restoreSocialGraph} from '../src/social-graph.js';
import {episodesFor} from '../src/social-episodes.js';
import {biographyRows,recordBiographyCareer} from '../src/life-biography.js';
import {hireCareer} from '../src/career-state.js';
import {promoteCareer,careerPromotionRule} from '../src/career-progression.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {beginPoolSwim,arrivePoolApproach,requestPoolExit} from '../src/pool-swim-runtime.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {gardenApproach} from '../src/gardening.js';
import {createProfile,preferenceAffinity} from '../src/trait-catalog.js';
const copy=x=>JSON.parse(JSON.stringify(x)),D=1440;
import {rememberAutonomyReason,currentAutonomyReason} from '../src/autonomy-reason.js';
import {recallContext,memoryProfile,poolRecallStrength,recordManualPoolRecall} from '../src/life-memory.js';
function poolHome(){const r=newHousehold();const cell=outdoorCellAt(18.25,8.25);r.world.outdoors={...r.world.outdoors,revision:r.world.outdoors.revision+1,pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>cell+Math.floor(i/4)*64+i%4)}],poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}]};return r;}
import {chooseAction,arrive,newGame} from '../src/simulation.js';
import {recordResidentGardenStart,recordResidentPoolStart} from '../src/household.js';
import {gardenActionAllowed} from '../src/gardening.js';
import {enqueueAction} from '../src/action-queue.js';

test('LS04: post-upgrade manual evidence, matched native completions, bounded priority and LP10 receipt',async()=>{
 const c={tickHousehold,loadHousehold,tryResidentOptionalActivity},reason={rememberAutonomyReason,currentAutonomyReason};
  function train(r,automatic=false,cancel=false,tick=c.tickHousehold){
   const p=beginPoolSwim(r,'alex',{poolId:'pool-1',actionId:'swim'});assert.ok(p);
   p.action.automatic=automatic;r.position={...p.action.dryApproach};assert.ok(arrivePoolApproach(r,'alex'));
   if(cancel)assert.ok(requestPoolExit(r,'alex','player'));
   for(let i=0;i<180&&r.action;i++)tick(r,1);assert.equal(r.action,null);
   return r;
  }
  let r=poolHome();setHouseholdAutonomy(r,false);train(r);
  const stamp=r.mind.poolRecallAt;assert.ok(Number.isFinite(stamp));assert.ok(stamp>=r.poolFirstSwimAt);
  let old=poolHome();setHouseholdAutonomy(old,false);train(old);delete old.mind.poolRecallAt;
  assert.ok(Number.isFinite(old.poolFirstSwimAt));assert.equal(c.loadHousehold(copy(old)).mind.poolRecallAt,undefined);
  for(const [automatic,cancel] of [[true,false],[false,true]]){
   const x=poolHome();setHouseholdAutonomy(x,false);train(x,automatic,cancel);assert.equal(x.mind.poolRecallAt,undefined);
  }
  assert.equal(c.loadHousehold(copy(r)).mind.poolRecallAt,stamp);
  const invalid=copy(r);invalid.mind.poolRecallAt=r.minutes+D;assert.equal(c.loadHousehold(invalid).mind.poolRecallAt,undefined);
  let placed=null;for(const [x,z] of [[21,8],[19,5],[22,9],[19,11]]){const p=previewOutdoorFeatureEdit(r,{operation:'place',itemId:'garden.herb.mint',pose:{x,z,yaw:0}});if(p.ok){const tx=commitOutdoorFeatureEdit(r,p);if(tx.ok){placed=tx.root;break;}}}assert.ok(placed);r=placed;
  const id=r.world.outdoors.features.find(f=>f.itemId==='garden.herb.mint').instanceId;
  const approach=gardenApproach(r.world,id,r.position);assert.ok(approach);r.position={...approach.goal};r.personality=createProfile(['temperament.calm','habits.neat']);setHouseholdAutonomy(r,true);
  function ready(at){const x=copy(r);x.minutes=at;x.otherSim.minutes=at;x.paused=false;x.autonomy.enabled=true;for(const a of [x,x.otherSim]){for(const k of Object.keys(a.needs))a.needs[k]=96;a.mind.mood={value:85,label:'Доволен'};a.mind.wish={id:'sofa',since:at,until:at+480};a.autonomy.nextAt=at;a.action=null;}const g=x.world.outdoors.gardens[id];g.hydratedUntil=at;g.evaluatedAt=at;g.progressWetMinutes=0;return x;}
  function admit(x,domain,plan,code){
   if(domain==='garden'){
    if(x.action||!gardenActionAllowed(x,'alex',plan.instanceId,'water'))return false;
    const a=gardenApproach(x.world,plan.instanceId,x.position);if(!a||!chooseAction(x,'garden',true))return false;
    Object.assign(x.action,{targetInstanceId:plan.instanceId,gardenActionId:'water',gardenGoal:a.goal,gardenPlantedAt:x.world.outdoors.gardens[plan.instanceId].plantedAt});
    assert.ok(recordResidentGardenStart(x,'alex',plan.instanceId));x.position={...a.goal};arrive(x);
   }else if(domain==='pool'){
    const p=beginPoolSwim(x,'alex',plan);if(!p)return false;p.action.automatic=true;assert.ok(recordResidentPoolStart(x,'alex'));x.position={...p.action.dryApproach};assert.ok(arrivePoolApproach(x,'alex'));
   }else return false;
   assert.ok(reason.rememberAutonomyReason(x,'alex',x.action,code||domain));return true;
  }
  let matched=null;
  for(let day=1;day<=13&&!matched;day++)for(const minute of [540,720,900,1080]){
   const base=ready(day*D+minute);
   if(!residentGardenOpportunity(copy(base),'alex')||!residentPoolOpportunity(copy(base),'alex'))continue;
   const control=copy(base),trial=copy(base);delete control.mind.poolRecallAt;
   assert.equal(poolRecallStrength(control,control.minutes),0);assert.ok(poolRecallStrength(trial,trial.minutes)>=.5);
   const a=tryResidentOptionalActivity(control,'alex',(d,p)=>admit(control,d,p));if(a!=='garden')continue;
   const result=c.tryResidentOptionalActivity(trial,'alex',(d,p,code)=>admit(trial,d,p,code));assert.equal(result,'pool');
   assert.equal(reason.currentAutonomyReason(trial,'alex',trial),'Удачное плавание в прошлом повлияло на выбор досуга.');
   assert.equal(reason.currentAutonomyReason(trial,'mira',trial.otherSim),null);
   const reloaded=c.loadHousehold(copy(trial));assert.equal(reason.currentAutonomyReason(reloaded,'alex',reloaded),null);
   const wallet=trial.shop.credits;for(let i=0;i<180&&(control.action||trial.action);i++){if(control.action)tickHousehold(control,1);if(trial.action)c.tickHousehold(trial,1);}
   assert.equal(control.action,null);assert.equal(trial.action,null);assert.ok(control.world.outdoors.gardens[id].lastWateredAt>base.minutes);
   assert.equal(trial.event,'Завершил плавание');assert.equal(trial.mind.poolRecallAt,stamp,'auto completion cannot reinforce memory');
   assert.equal(reason.currentAutonomyReason(trial,'alex',trial),null);assert.equal(trial.shop.credits,wallet);assert.equal(control.shop.credits,wallet);
   matched={at:base.minutes,stamp,control:a,candidate:result,gardenCompleted:control.world.outdoors.gardens[id].lastWateredAt,swimCompleted:trial.minutes};
   for(const mode of ['urgent','pause','fifo','no-proof','future','dislike','liked-garden']){
    const x=copy(base);if(mode==='urgent')x.needs.hunger=5;if(mode==='pause')x.paused=true;if(mode==='fifo')assert.ok(enqueueAction(x.actionQueues,'alex',{type:'move',x:19,z:7}));if(mode==='no-proof')delete x.mind.poolRecallAt;if(mode==='future')x.mind.poolRecallAt=x.minutes+D;if(mode==='dislike')x.personality=createProfile(['temperament.calm','habits.neat'],{likes:[],dislikes:['games']});if(mode==='liked-garden')x.personality=createProfile(['temperament.calm','habits.neat'],{likes:['gardening'],dislikes:[]});
    const calls=[];c.tryResidentOptionalActivity(x,'alex',(d,p,code)=>{calls.push([d,code]);return false;});assert.ok(calls.every(([,code])=>code!=='memory-pool'),mode);if(['urgent','pause','fifo'].includes(mode))assert.equal(calls.length,0,mode);
   }
   break;
  }
  assert.ok(matched,'no matched legal pair');console.log('LS04_R2_MATCH '+JSON.stringify(matched));
  const later=ready(stamp+30*D);const codes=[];c.tryResidentOptionalActivity(later,'alex',(d,p,code)=>{codes.push(code);return false;});assert.ok(!codes.includes('memory-pool'));
});

test('native read-only contexts, directed graph and four-person career proof',()=>{
 let r=newHousehold();const extra=(id,firstName)=>{const a=newGame();a.personality.name=firstName;return{id,identity:{firstName,lastName:'Ладный',lifeStage:'adult'},actor:a};};
 const ids=['alex','mira','resident_3','resident_4'];
 r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3','Вера'),resident_4:extra('resident_4','Игорь')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};
 r=loadHousehold(copy(r));r.socialGraph=newSocialGraph(ids);
 assert.ok(applySocialEvent(r.socialGraph,{actorId:'alex',targetId:'mira',type:'argue',at:r.minutes}));
 assert.ok(recallContext(r,'mira','social','alex').length);assert.deepEqual(recallContext(r,'resident_3','social','alex'),[]);
 r.careerSystem=hireCareer(r.careerSystem,'resident_3','city-services',r.minutes);assert.ok(recordBiographyCareer(r,'resident_3','hire'));
 const a=r.careerSystem.byResident.resident_3,rule=careerPromotionRule(a.careerId,a.level);a.rankShifts=rule.shifts;a.workedShifts+=rule.shifts;a.performance=100;r.minutes+=D;r.otherSim.minutes=r.minutes;assert.ok(promoteCareer(r,'resident_3').ok);
 const rows=recallContext(r,'resident_3','biography','city-services');assert.equal(rows.length,2);
 assert.deepEqual(recallContext(r,'resident_4','biography','city-services'),[]);
 const snap=JSON.stringify(r);memoryProfile(r,'alex');memoryProfile(r,'resident_3');recallContext(r,'mira','social','alex');assert.equal(JSON.stringify(r),snap);
 assert.deepEqual(recallContext(loadHousehold(copy(r)),'resident_3','biography','city-services'),rows);
});
test('one optional number per resident; no new archive, no repeated same-day reinforcement',()=>{
 const r=newHousehold();r.poolFirstSwimAt=r.minutes;
 assert.equal(recordManualPoolRecall(r,r.minutes,true),true);
 assert.equal(recordManualPoolRecall(r,r.minutes,true),false);
 assert.equal(poolRecallStrength(r,r.minutes),1);assert.equal(poolRecallStrength(r,r.minutes+14*D),.5);
 assert.equal(memoryProfile(r,'alex').active,true);assert.equal(memoryProfile(r,'mira').active,false);
 assert.equal(recallContext(r,'alex','leisure','pool').length,1);assert.equal(recallContext(r,'mira','leisure','pool').length,0);
 assert.ok(Buffer.byteLength(JSON.stringify({poolRecallAt:r.mind.poolRecallAt}))<64);
});

test('LS04 scene integration passes memory reason only after actual native pool admission',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const start=source.indexOf('tryResidentOptionalActivity(game,residentId,(domain,opportunity,memoryReason)=>{');
 assert.ok(start>=0);
 const end=source.indexOf('return startSoloHobby(opportunity);',start);
 assert.ok(end>start);
 const dispatch=source.slice(start,end);
 assert.match(dispatch,/beginGardenAction\(residentId,opportunity\.instanceId,'water',false,true\)/);
 assert.match(dispatch,/if\(started\)\{remember\('garden'\);save\(true\);\}/);
 assert.match(dispatch,/const plan=beginPoolSwim\(game,residentId,opportunity\);\s*if\(!plan\?\.action\)return false;\s*plan\.action\.automatic=true;/);
 assert.match(dispatch,/recordResidentPoolStart\(game,residentId\);\s*remember\(memoryReason\|\|'pool'\);\s*restartAutonomyWait\(residentId\);save\(true\);/);
});
