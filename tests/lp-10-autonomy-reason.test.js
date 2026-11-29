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
