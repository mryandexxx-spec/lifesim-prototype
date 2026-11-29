import test from 'node:test';
import assert from 'node:assert/strict';
import {careReason,rememberAutonomyReason,currentAutonomyReason} from '../src/autonomy-reason.js';
import {evaluateAutonomy} from '../src/simulation.js';
import {readFileSync} from 'node:fs';

test('LP10 maps actual Utility candidate, not an independently selected need',()=>{
  const state={minutes:720,paused:false,action:null,autonomy:{enabled:true,nextAt:0},needs:{hunger:90,energy:90,hygiene:90,bladder:12,fun:90,social:90}};
  const result=evaluateAutonomy(state);
  assert.equal(result.selected,'toilet');
  assert.equal(careReason(result.candidates[0]),'need-bladder');
  assert.equal(careReason({id:'sofa',reason:'need-deficit'}),'need-fun');
  assert.equal(careReason({id:'bed',reason:'night-rest'}),'night-rest');
  assert.equal(careReason({id:'mirror',reason:'low-social-real-mirror'}),'mirror');
  assert.equal(careReason({id:'bed',reason:'need-satisfied'}),null);
});
test('LP10 receipts attach only to admitted automatic action identity and owner',()=>{
  const root={},action={id:'bed',automatic:true,phase:'walking'},actor={action};
  assert.equal(currentAutonomyReason(root,'alex',actor),null);
  assert.equal(rememberAutonomyReason(root,'alex',action,'night-rest'),true);
  assert.equal(currentAutonomyReason(root,'alex',actor),'Пора отдохнуть ночью.');
  action.phase='using';actor.needs={energy:100};
  assert.equal(currentAutonomyReason(root,'alex',actor),'Пора отдохнуть ночью.');
  assert.equal(currentAutonomyReason(root,'mira',actor),null);
  assert.equal(currentAutonomyReason({},'alex',actor),null);
  assert.equal(currentAutonomyReason(root,'alex',{action:{...action}}),null);
  actor.action=null;
  assert.equal(currentAutonomyReason(root,'alex',actor),null);
  assert.equal(rememberAutonomyReason(root,'alex',{automatic:false},'night-rest'),false);
  assert.equal(rememberAutonomyReason(root,'alex',action,'unknown'),false);
  assert.deepEqual(Object.keys(action),['id','automatic','phase']);
});
test('LP10 social reason belongs only to initiator, not partner or manual interaction',()=>{
  const root={socialAction:{automatic:true,initiator:'mira',partner:'alex'}};
  assert.equal(rememberAutonomyReason(root,'mira',root.socialAction,'social-repair'),true);
  assert.match(currentAutonomyReason(root,'mira',{}),/помириться/);
  assert.equal(currentAutonomyReason(root,'alex',{}),null);
  root.socialAction={automatic:false,initiator:'mira'};
  assert.equal(currentAutonomyReason(root,'mira',{}),null);
});
test('LP10 reuses existing panel and updates cache for all production adapters',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  assert.match(html,/id="insight-action-reason"[^>]*hidden/);
  assert.match(game,/currentAutonomyReason\(game,game.selectedSim,selectedActor\(\)\)/);
  assert.match(game,/reasonEl.hidden=!reason/);
  assert.match(game,/JSON.stringify\(\[game.selectedSim,info,reason\]\)/);
  assert.match(html,/autonomy-reason\.js\?v=lp10/);
});

import {newGame} from '../src/simulation.js';
import {newHousehold,loadHousehold,getActor,residentAutonomousChoice} from '../src/household.js';
import {resolveActionFurniture,furnitureActionApproach} from '../src/furniture-catalog.js';
import {enqueueAction} from '../src/action-queue.js';
import {explainAdditionalResidentAutonomy,proposeAdditionalCare,admitAdditionalCareProposal} from '../src/resident-activity-runtime.js';
import {newSocialGraph,markAcquainted,observePairViews} from '../src/social-graph.js';
import {newActionQueues} from '../src/action-queue.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeAutonomousSocial} from '../src/social-dynamics.js';
const healthy=a=>{for(const key of ['hunger','energy','hygiene','fun','bladder','social'])a.needs[key]=95;};
test('LP10 legacy reason comes from feasible fallback, not unavailable highest score',()=>{
  const root=newHousehold(),a=getActor(root,'alex'),b=getActor(root,'mira');
  root.minutes=800;a.minutes=800;healthy(a);healthy(b);
  a.autonomy.nextAt=0;a.needs.hunger=2;a.needs.bladder=13;
  const fridge=resolveActionFurniture(root.world,'fridge');
  b.action={id:'fridge',phase:'using',elapsed:0,automatic:false,targetInstanceId:fridge.instanceId};
  let code=null;
  assert.equal(evaluateAutonomy(a).selected,'fridge');
  assert.equal(residentAutonomousChoice(root,'alex',x=>{code=x;}),'toilet');
  assert.equal(code,'need-bladder');
  assert.equal(currentAutonomyReason(root,'alex',a),null);
  enqueueAction(root.actionQueues,'alex',{type:'object',actionId:'fridge',targetInstanceId:fridge.instanceId});
  code=null;
  assert.equal(residentAutonomousChoice(root,'alex',x=>{code=x;}),null);
  assert.equal(code,null);
});
test('LP10 additional resident native admission records receipt; proposal and reload do not',()=>{
  const root=newHousehold(),actor=newGame();
  actor.personality.name='Вера';
  actor.position={...furnitureActionApproach(root.world,'toilet')};
  root.population={schema:1,nextResidentSerial:4,
    residentsById:{resident_3:{id:'resident_3',identity:{firstName:'Вера',lastName:'Тестовая',lifeStage:'adult'},actor}},
    linksByResident:Object.fromEntries(['alex','mira','resident_3'].map(id=>[id,{familyId:'family_1',dwellingId:'dwelling_1'}])),kinship:[]};
  const game=loadHousehold(JSON.parse(JSON.stringify(root))),a=getActor(game,'resident_3');
  game.minutes=800;a.minutes=800;a.autonomy.nextAt=0;healthy(a);
  a.needs.bladder=8;
  const decision=explainAdditionalResidentAutonomy(game,'resident_3');
  assert.equal(decision.selected,'toilet');
  const proposal=proposeAdditionalCare(game,'resident_3');
  assert.ok(proposal);
  assert.equal(currentAutonomyReason(game,'resident_3',a),null);
  assert.equal(admitAdditionalCareProposal(game,'resident_3',proposal).status,'admitted');
  assert.equal(currentAutonomyReason(game,'resident_3',a),'Нужно в туалет.');
  const restored=loadHousehold(JSON.parse(JSON.stringify(game)));
  assert.equal(currentAutonomyReason(restored,'resident_3',getActor(restored,'resident_3')),null);
});
test('LP10 actual social proposal supplies shared interest motive without altering proposal shape',()=>{
  const ids=['nova','ember'],graph=newSocialGraph(ids);
  markAcquainted(graph,'nova','ember',480);
  observePairViews(graph,'nova','ember',{nova:{friendship:70,trust:72,tension:3},ember:{friendship:71,trust:70,tension:5}});
  const actor=()=>({needs:{energy:88,hunger:88,hygiene:87,fun:22},personality:createProfile(['temperament.cheerful','social.outgoing'],{likes:['music'],dislikes:[]}),mind:{mood:{value:72}},paused:false,autonomy:{enabled:true},action:null});
  const args={graph,residents:{nova:actor(),ember:actor()},queues:newActionQueues(ids),actorId:'nova',minutes:1000,nextSocialAt:0,enabled:true};
  let reason=null;
  const selected=proposeAutonomousSocial({...args,onReason:x=>{reason=x;}});
  assert.deepEqual(selected,proposeAutonomousSocial(args));
  assert.deepEqual(selected?.action,{type:'shared',mode:'leisure',choiceId:'music'});
  assert.equal(reason,'social-shared');
});
