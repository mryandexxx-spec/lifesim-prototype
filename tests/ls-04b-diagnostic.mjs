import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import MiniSearch from 'minisearch';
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
const actors=['alex','mira','resident_3','resident_4'];
const score=(r,now,policy='exp')=>r.salience*(policy==='power'?Math.pow(1+Math.max(0,now-r.at)/(14*D),-1):Math.pow(.5,Math.max(0,now-r.at)/(14*D)));
const key=(owner,domain,context)=>[owner,domain,context].join('|');
const cmp=(now,p)=>(a,b)=>score(b,now,p)-score(a,now,p)||b.at-a.at||a.id.localeCompare(b.id);
const select=(rows,q,now,p='exp')=>rows.filter(r=>r.key===q&&r.at<=now).sort(cmp(now,p)).slice(0,3).map(r=>r.id);
function index(rows){const map=new Map();for(const r of rows){const a=map.get(r.key)||[];a.push(r);map.set(r.key,a);}return (q,now,p)=>select(map.get(q)||[],q,now,p);}
function searchIndex(rows){const m=new MiniSearch({fields:['key'],storeFields:['key','at','salience'],tokenize:s=>[s],processTerm:s=>s,searchOptions:{prefix:false,fuzzy:false}});m.addAll(rows);return(q,now,p)=>select(m.search(q),q,now,p);}
function socialRows(graph,ids,now){const rows=[];for(const a of ids)for(const b of ids){if(a===b)continue;for(const e of episodesFor(getPair(graph,a,b),a)){if(e.at<=now)rows.push({id:'s:'+a+':'+b+':'+e.seq,key:key(a,'social',b),at:e.at,salience:e.salience});}}return rows;}
function personRows(root,id){const a=id==='alex'?root:id==='mira'?root.otherSim:null;const out=biographyRows(root,id).filter(x=>x.owner===id&&x.at<=root.minutes).map(x=>({id:'b:'+id+':'+x.key+':'+x.proof,key:key(id,'biography',x.context),at:x.at,salience:75}));if(a&&Number.isFinite(a.poolFirstSwimAt)&&a.poolFirstSwimAt>=0&&a.poolFirstSwimAt<=root.minutes)out.push({id:'p:'+id+':'+a.poolFirstSwimAt,key:key(id,'leisure','pool'),at:a.poolFirstSwimAt,salience:65});return out;}
function event(g,a,b,type,at){const e=applySocialEvent(g,{actorId:a,targetId:b,type,at});assert.ok(e,type);return e;}
function poolHome(){const r=newHousehold();const cell=outdoorCellAt(18.25,8.25);r.world.outdoors={...r.world.outdoors,revision:r.world.outdoors.revision+1,pools:[{poolId:'pool-1',cells:Array.from({length:16},(_,i)=>cell+Math.floor(i/4)*64+i%4)}],poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west',purchasePriceCredits:120}]};return r;}
function swim(r,cancel=false){const p=beginPoolSwim(r,'alex',{poolId:'pool-1',actionId:'swim'});assert.ok(p);r.position={...p.action.dryApproach};assert.ok(arrivePoolApproach(r,'alex'));if(cancel)assert.ok(requestPoolExit(r,'alex','player'));for(let i=0;i<180&&r.action;i++)tickHousehold(r,1);assert.equal(r.action,null);return r;}
test('native first swim: completed fact persists, cancellation gives no proof; no duplicate journal',()=>{let r=poolHome();setHouseholdAutonomy(r,false);swim(r);assert.ok(Number.isFinite(r.poolFirstSwimAt));assert.equal(personRows(r,'alex').filter(x=>x.key===key('alex','leisure','pool')).length,1);assert.equal(personRows(r,'mira').filter(x=>x.key===key('mira','leisure','pool')).length,0);const before=JSON.stringify(r);personRows(r,'alex');assert.equal(JSON.stringify(r),before);const saved=loadHousehold(copy(r));assert.deepEqual(personRows(saved,'alex'),personRows(r,'alex'));let c=poolHome();setHouseholdAutonomy(c,false);swim(c,true);assert.equal(personRows(c,'alex').filter(x=>x.key===key('alex','leisure','pool')).length,0);});
test('native directed social memory: owner/target, refusal, repair, reload, no new bias',()=>{const g=newSocialGraph(actors);event(g,'alex','mira','argue',480);event(g,'resident_3','resident_4','leisure.refused',481);const q=key('mira','social','alex'),rows=socialRows(g,actors,482);assert.equal(select(rows,q,482).length,1);assert.equal(select(rows,key('mira','social','resident_3'),482).length,0);assert.equal(episodeContext(g,'resident_4','resident_3',482).bias,0);const old=episodeContext(g,'mira','alex',482);event(g,'alex','mira','conversation.talk',D+480);event(g,'alex','mira','gift.accepted',2*D+480);event(g,'alex','mira','leisure.accepted',3*D+480);assert.ok(episodeContext(g,'mira','alex',3*D+481).bias>old.bias);const snap=JSON.stringify(g);const restored=restoreSocialGraph(copy(g),actors);assert.deepEqual(socialRows(restored,actors,3*D+481),socialRows(g,actors,3*D+481));assert.equal(JSON.stringify(g),snap);});
test('native hire and promotion: owner-local original biography, no extra reward or replay',()=>{let r=newHousehold();r.careerSystem=hireCareer(r.careerSystem,'alex','city-services',r.minutes);assert.ok(recordBiographyCareer(r,'alex','hire'));const c=r.careerSystem.byResident.alex,rule=careerPromotionRule(c.careerId,c.level);assert.equal(promoteCareer(r,'alex').ok,false);c.rankShifts=rule.shifts;c.workedShifts+=rule.shifts;c.performance=100;r.minutes+=D;r.otherSim.minutes=r.minutes;assert.ok(promoteCareer(r,'alex').ok);const rows=personRows(r,'alex');assert.equal(rows.length,2);assert.equal(personRows(r,'mira').length,0);assert.deepEqual(personRows(loadHousehold(copy(r)),'alex'),rows);});
function p95(a){a.sort((x,y)=>x-y);return +a[Math.floor(.95*(a.length-1))].toFixed(6);}
test('7/30/365d exact-context retrieval: real graph settlements, independent exhaustive key oracle, same ranking',()=>{for(const n of [2,4])for(const days of [7,30,365]){const ids=actors.slice(0,n),g=newSocialGraph(ids);let count=0;for(let day=0;day<days;day++)for(let i=0;i<n;i++){const a=ids[i],b=ids[(i+1+day%(n-1))%n];event(g,a,b,['argue','conversation.talk','gift.accepted','leisure.accepted'][day%4],day*D+480+i);count++;}const now=days*D,rows=socialRows(g,ids,now);assert.ok(rows.length>0&&rows.length<=n*(n-1)*18);const s=performance.now(),native=index(rows),mid=performance.now(),mini=searchIndex(rows),end=performance.now();const t=[[],[],[]];let checks=0;for(let pass=0;pass<150;pass++)for(const a of ids){const b=ids[(ids.indexOf(a)+1)%n],q=key(a,'social',b),when=now-(pass%5)*D;for(const p of ['exp','power']){let start=performance.now();const direct=select(rows,q,when,p);t[0].push(performance.now()-start);start=performance.now();const ix=native(q,when,p);t[1].push(performance.now()-start);start=performance.now();const ms=mini(q,when,p);t[2].push(performance.now()-start);assert.deepEqual(ix,direct);assert.deepEqual(ms,direct);const expected=episodesFor(getPair(g,a,b),a).filter(e=>e.at<=when);assert.equal(direct.length,Math.min(3,expected.length));assert.ok(direct.every(x=>expected.some(e=>x==='s:'+a+':'+b+':'+e.seq)));checks++;}}assert.deepEqual(mini(key('unknown','social','alex'),now,'exp'),[]);console.log('LS04_BENCH '+JSON.stringify({n,days,events:count,rows:rows.length,checks,sourceBytes:Buffer.byteLength(JSON.stringify(g)),additionalSavedBytes:0,projectionBytes:Buffer.byteLength(JSON.stringify(rows)),indexBuildMs:mid-s,miniBuildMs:end-mid,p95Ms:t.map(p95)}));}});
test('decay candidates: monotonic and context-specific; power tail vs exponential (not calibrated balance)',()=>{const r={at:480,salience:65};for(const p of ['exp','power']){let last=Infinity;for(const day of [0,3,7,14,30,60,365]){const value=score(r,480+day*D,p);assert.ok(value<=last);last=value;console.log('LS04_DECAY '+JSON.stringify({p,day,value}));}assert.equal(score(r,480+14*D,p),32.5);}assert.ok(score(r,480+365*D,'power')>score(r,480+365*D,'exp'));});

import {chooseAction,arrive,newGame} from '../src/simulation.js';
import {recordResidentGardenStart,recordResidentPoolStart} from '../src/household.js';
import {gardenActionAllowed} from '../src/gardening.js';
import {enqueueAction} from '../src/action-queue.js';

test('R2: post-upgrade manual evidence, matched native completions, bounded priority and LP10 receipt',async()=>{
 const files=['ls04b-scratch-household.js','ls04b-scratch-reason.js'].map(x=>new URL('../src/'+x,import.meta.url));
 const original=readFileSync(new URL('../src/household.js',import.meta.url),'utf8');
 const reasons=readFileSync(new URL('../src/autonomy-reason.js',import.meta.url),'utf8');
 function replaceOnce(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
 // This scratch candidate is deliberately never merged: only a manual, safely
 // completed swim admits one timestamp per actor/day. No old first-swim backfill.
 let source=replaceOnce(original,"const actor=getActor(root,id),wasSwimming=actor.action?.id==='swim';","const actor=getActor(root,id),wasSwimming=actor.action?.id==='swim',wasManual=wasSwimming&&actor.action.automatic===false;");
 source=replaceOnce(source,"if(wasSwimming&&!actor.action&&actor.event==='Завершил плавание')\n        completePoolSwimMind(actor,root.world);","if(wasSwimming&&!actor.action&&actor.event==='Завершил плавание'){\n        completePoolSwimMind(actor,root.world);\n        if(wasManual&&(!Number.isFinite(actor.mind.poolRecallAt)||Math.floor(actor.mind.poolRecallAt/1440)<Math.floor(root.minutes/1440)))actor.mind.poolRecallAt=root.minutes;\n      }");
 source=replaceOnce(source,"restorePoolFirstSwimAt(raw.otherSim,mira);","restorePoolFirstSwimAt(raw.otherSim,mira);\n  for(const [a,old] of [[root,raw],[mira,raw.otherSim]]){const t=old?.mind?.poolRecallAt;if(Number.isFinite(t)&&t>=0&&t<=root.minutes&&Number.isFinite(a.poolFirstSwimAt)&&t>=a.poolFirstSwimAt)a.mind.poolRecallAt=t;}");
 const policy="function memoryOrder(actor,now){const order=residentOptionalDomainOrder(actor.personality),t=actor.mind?.poolRecallAt;return Number.isFinite(t)&&t>=0&&t<=now&&Number.isFinite(actor.poolFirstSwimAt)&&t>=actor.poolFirstSwimAt&&Math.pow(.5,(now-t)/(14*1440))>=.5&&preferenceAffinity(actor.personality,'games')===0&&preferenceAffinity(actor.personality,'gardening')===0&&order[0]==='garden'?['pool','garden','hobby']:order;}\n";
 source=replaceOnce(source,"export function tryResidentOptionalActivity(root,id,admit){",policy+"export function tryResidentOptionalActivity(root,id,admit){");
 source=replaceOnce(source,"for(const domain of residentOptionalDomainOrder(actor.personality)){","const order=memoryOrder(actor,root.minutes),memoryFirst=order[0]==='pool'&&residentOptionalDomainOrder(actor.personality)[0]==='garden';\n  for(const domain of order){");
 source=replaceOnce(source,"if(plan&&admit(domain,plan))return domain;","if(plan&&admit(domain,plan,domain==='pool'&&memoryFirst?'memory-pool':null))return domain;");
 writeFileSync(files[0],source);
 writeFileSync(files[1],replaceOnce(reasons,"  'pool':'Есть свободное время и возможность поплавать.',","  'pool':'Есть свободное время и возможность поплавать.',\n  'memory-pool':'Приятный опыт плавания повлиял на выбор досуга.',"));
 try{
  for(const f of files)execFileSync(process.execPath,['--check',fileURLToPath(f)],{stdio:'inherit'});
  const c=await import(files[0].href),reason=await import(files[1].href);
  function train(r,automatic=false,cancel=false,tick=c.tickHousehold){
   const p=beginPoolSwim(r,'alex',{poolId:'pool-1',actionId:'swim'});assert.ok(p);
   p.action.automatic=automatic;r.position={...p.action.dryApproach};assert.ok(arrivePoolApproach(r,'alex'));
   if(cancel)assert.ok(requestPoolExit(r,'alex','player'));
   for(let i=0;i<180&&r.action;i++)tick(r,1);assert.equal(r.action,null);
   return r;
  }
  let r=poolHome();setHouseholdAutonomy(r,false);train(r);
  const stamp=r.mind.poolRecallAt;assert.ok(Number.isFinite(stamp));assert.ok(stamp>=r.poolFirstSwimAt);
  let old=poolHome();setHouseholdAutonomy(old,false);train(old,false,false,tickHousehold);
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
   const control=copy(base),trial=copy(base);const a=tryResidentOptionalActivity(control,'alex',(d,p)=>admit(control,d,p));if(a!=='garden')continue;
   const result=c.tryResidentOptionalActivity(trial,'alex',(d,p,code)=>admit(trial,d,p,code));assert.equal(result,'pool');
   assert.equal(reason.currentAutonomyReason(trial,'alex',trial),'Приятный опыт плавания повлиял на выбор досуга.');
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
 }finally{for(const f of files)unlinkSync(f);}
});
test('R2: extra-resident actual career milestone remains owner-local after root v1 restore',()=>{
 let r=newHousehold();const extra=(id,firstName)=>{const a=newGame();a.personality.name=firstName;return{id,identity:{firstName,lastName:'Ладный',lifeStage:'adult'},actor:a};};
 r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3','Вера'),resident_4:extra('resident_4','Игорь')},linksByResident:Object.fromEntries(actors.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};
 r=loadHousehold(copy(r));r.careerSystem=hireCareer(r.careerSystem,'resident_3','city-services',r.minutes);assert.ok(recordBiographyCareer(r,'resident_3','hire'));
 const a=r.careerSystem.byResident.resident_3,rule=careerPromotionRule(a.careerId,a.level);a.rankShifts=rule.shifts;a.workedShifts+=rule.shifts;a.performance=100;r.minutes+=D;r.otherSim.minutes=r.minutes;assert.ok(promoteCareer(r,'resident_3').ok);
 assert.equal(personRows(r,'resident_3').length,2);assert.equal(personRows(r,'resident_4').length,0);assert.equal(personRows(r,'alex').length,0);
 assert.deepEqual(personRows(loadHousehold(copy(r)),'resident_3'),personRows(r,'resident_3'));
});
