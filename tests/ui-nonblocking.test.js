import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {enqueueAction,newActionQueues,pendingActions} from '../src/action-queue.js';
import {HOUSEHOLD_IDS,newHousehold,loadHousehold} from '../src/household.js';
import {createLegacyLocalOwnerTopology} from '../src/city/live-owner-read.js';
import {captureLocalCommandOwner,qualifyLocalInteraction,applyLocalSpecialStop} from '../src/city/command-owner.js';
import {createProfile} from '../src/trait-catalog.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {activeConversationAction} from '../src/conversation-engine.js';
import {labelQueuedTask} from '../src/qsk-11-task-labels.js';
import {residentAtHome} from '../src/city/spatial-context.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const game=read('../src/game.js');
const html=read('../index.html');
const css=read('../styles.css');

function extract(start,end){
  const from=game.indexOf(start);
  const to=game.indexOf(end,from+start.length);
  assert.ok(from>=0&&to>from,'expected game UI section: '+start);
  return game.slice(from,to);
}
function elements(){
  const nodes=new Map();
  const $=id=>{
    if(!nodes.has(id)){
      const names=new Set();
      nodes.set(id,{
        hidden:false,textContent:'',handlers:{},setAttribute(){},
        removeAttribute(){},focus(){},
        classList:{contains:cls=>names.has(cls),toggle:(cls,on)=>{
          if(on)names.add(cls);else names.delete(cls);
        }},
        addEventListener(type,callback){this.handlers[type]=callback;}
      });
    }
    return nodes.get(id);
  };
  return $;
}
test('1.0o: successful enqueue is acknowledged in queue counter and never makes a large toast',()=>{
  const $=elements();
  const seed=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));
  const created=proposeCharacterCreation(seed,{identity:{firstName:'Test',lastName:'Resident',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
  assert.ok(created.ok,created.reason);assert.equal(created.id,'resident_3');
  const admitted=proposeResidentAdmission(created.root,created.id);
  assert.ok(admitted.ok,admitted.reason);
  const root=admitted.root,queues=root.actionQueues;
  const calls={queue:0,saves:0,toasts:[],priority:0};
  const scope={
    mobR4QA:false,independentRuntime:()=>false,
    $,ACTIONS:{bed:{label:'Спать'}},labelQueuedTask,getActorName:()=> 'Алекс',
    HOUSEHOLD_IDS,activeHudResident:()=>scope.game.selectedSim,
    residentIdsForSimulation:()=>['alex','mira','resident_3'],dialogueNeedsDecision:()=>false,
    buildMode:false,furnishMode:false,outdoorMode:false,
    residentDisplayName:()=> 'Алекс',
    game:root,enqueueAction,pendingActions,residentAtHome,
    legacyOwnerTopology:createLegacyLocalOwnerTopology(),canWriteGameSave:()=>true,
    captureLocalCommandOwner,qualifyLocalInteraction,
    preemptAutomaticForManual:()=>{calls.priority++;return null;},
    onManualCommandQueued:()=>{},
    resolveActionFurniture:()=>({instanceId:'home-bed-1'}),
    renderQueuePanel:()=>calls.queue++,
    commandReceipt:(name,label,n)=>name+' · в плане №'+n+': '+label,
    queueReceiptTimer:null,setTimeout:()=>1,clearTimeout:()=>{},
    save:()=>calls.saves++,toast:msg=>calls.toasts.push(msg)
  };
  runInNewContext(extract('const taskLabel=task=>labelQueuedTask(game,task);','function queuedSocial('),scope);
  assert.equal(scope.scheduleCommand({type:'object',actionId:'bed'}),true);
  assert.equal(pendingActions(queues,'alex').length,1);
  assert.equal(calls.queue,1);
  assert.equal(calls.saves,1);
  assert.equal(calls.priority,1,'manual priority is triggered after successful enqueue');
  assert.deepEqual(calls.toasts,[],'success does not create a toast over social controls');
  assert.match($('queue-feedback').textContent,/Алекс.*Поспать/);
  // The exact same common handler queues to an addressed extra resident.
  scope.activeHudResident=()=> 'resident_3';
  assert.equal(scope.scheduleCommand({type:'object',actionId:'bed'}),true);
  assert.equal(pendingActions(queues,'resident_3').length,1);
  assert.equal(pendingActions(queues,'alex').length,1);
  assert.equal(pendingActions(queues,'mira').length,0);
  assert.equal(scope.scheduleCommand({type:'object',actionId:'bed'},'alex'),false);
  assert.equal(pendingActions(queues,'alex').length,1);
  assert.match(calls.toasts.at(-1),/другой житель/);
  scope.activeHudResident=()=> 'resident_999';
  assert.equal(scope.scheduleCommand({type:'object',actionId:'bed'}),false);
  scope.activeHudResident=()=> 'resident_3';scope.buildMode=true;
  assert.equal(scope.scheduleCommand({type:'object',actionId:'bed'}),false);
  assert.equal(pendingActions(queues,'resident_3').length,1);
});
test('1.0o: active relationship diagnostics are not displayed without explicit debug action',()=>{
  const $=elements();
  const scope={
    $,game:{selectedSim:'alex',socialAction:{
      branchAction:{id:'acquaint.chat'},phase:'using'
    },socialGraph:{pairs:{}},paused:false},
    branchPicker:false,branchDisplayKey:'',
    relationSummary:()=>({label:'Друзья'})
  };
  runInNewContext(extract('function renderBranchPanel(force=true){',
    '/** Browser-safe, stable controls:'),scope);
  scope.renderBranchPanel(true);
  assert.equal($('branch-panel').hidden,true,
    'an ordinary friendship conversation should not show the debug overlay');
});
test('1.0o: running gift/leisure interaction does not automatically open its panel',()=>{
  const $=elements(),scope={
    $,game:{selectedSim:'alex',socialAction:{
      phase:'using',shared:{mode:'leisure',choiceId:'books'}
    },paused:false},
    sharedPicker:false,sharedDisplayKey:'',socialMenuCategory:null
  };
  runInNewContext(extract('function renderSharedPanel(force=true){',
    'function conversationButton('),scope);
  scope.renderSharedPanel(true);
  assert.equal($('shared-panel').hidden,true);
});
test('1.0q: a walking conversation stays nonblocking until choices are actually required',()=>{
  const $=elements(),scope={
    $,game:{selectedSim:'alex',socialAction:{
      phase:'walking',conversation:{topic:'daily',phase:'opening',turns:[]}
    },paused:false},
    dialogueNeedsDecision:()=>false,activeConversationAction,conversationTopicPicker:false,
    conversationDisplayKey:'',socialMenuCategory:null,
    requiredChoiceFocus:{activate:()=>{},focusChoice:()=>{}}
  };
  runInNewContext(extract('function renderConversationPanel(force=true){',
    'renderConversationPanel();\nrenderSharedPanel();'),scope);
  scope.renderConversationPanel(true);
  assert.equal($('conversation-panel').hidden,true);
  assert.equal($('conversation-btn').textContent,'Продолжить беседу');
});
test('1.0o: all three close buttons only dismiss presentation and preserve active tasks and FIFOs',()=>{
  const $=elements(),queues=newActionQueues(['alex','mira']);
  const task=enqueueAction(queues,'alex',{type:'branch',targetId:'mira',
    actionId:'acquaint.chat'});
  assert.ok(task);
  const running={branchAction:{id:'acquaint.chat'},phase:'using',initiator:'alex',partner:'mira'};
  let canceled=0;
  const rendered=[];
  const scope={
    $,game:{socialAction:running,actionQueues:queues},conversationTopicPicker:true,
    sharedPicker:true,branchPicker:true,
    renderConversationPanel:()=>rendered.push('conversation'),
    renderSharedPanel:()=>rendered.push('shared'),
    renderBranchPanel:()=>rendered.push('branch'),
    dialogueNeedsDecision:()=>false,
    cancelSocial:()=>{canceled++;}
  };
  runInNewContext(extract("$('conversation-close').addEventListener",
    '// An unobtrusive seven-tap gesture'),scope);
  $('conversation-close').handlers.click();
  $('shared-close').handlers.click();
  $('branch-close').handlers.click();
  assert.equal(canceled,0,'close buttons may not cancel actions');
  assert.equal(scope.game.socialAction,running);
  assert.equal(pendingActions(queues,'alex')[0].seq,task.seq);
  assert.equal(scope.conversationTopicPicker,false);
  assert.equal(scope.sharedPicker,false);
  assert.equal(scope.branchPicker,false);
  assert.deepEqual(rendered,['conversation','shared','branch']);
  // The deliberate queue control still has the sole user-facing stop command.
  assert.ok(game.includes("stop.textContent='Прервать текущее действие'"));
  assert.ok(game.includes("executeLocalSpecialStop(specialOwner,specialTarget,'queue',stop)"));
  assert.ok(game.includes('const specialTarget=renderedSocial||renderedAction'));
  // Exact live session and participant, not whatever interaction is current.
  const native=loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-21'))));
  const mapping=createLegacyLocalOwnerTopology().mapping;
  native.socialAction=running;
  const owner=captureLocalCommandOwner(native,'alex',mapping);
  assert.equal(applyLocalSpecialStop(owner,native,mapping,{...running}).ok,false);
  assert.equal(native.socialAction,running);
  assert.equal(applyLocalSpecialStop(owner,native,mapping,running).ok,true);
  assert.equal(native.socialAction,null);
});
test('1.0o: tapping Беседа reopens an active multi-turn conversation on demand',()=>{
  const scope={
    game:{selectedSim:'alex',socialAction:{
      conversation:{topic:'daily',phase:'choice',turns:[]}
    }},
    activeConversationAction,conversationTopicPicker:false,selected:'bed',
    closeSocialPickers:()=>{},select:()=>{},closeMindPanel:()=>{},
    renderConversationPanel:()=>{scope.wasShown=true;},
    renderSocialContext:()=>{},
    wasShown:false
  };
  runInNewContext(extract('function showSocialCategory(category){',
    'for(const [id,category] of ['),scope);
  scope.showSocialCategory('conversation');
  assert.equal(scope.conversationTopicPicker,true);
  assert.equal(scope.wasShown,true,'the player can continue a dialog after closing its window');
});
test('1.0o: a toast is compact, tap-through and cannot occlude lower mobile conversation',()=>{
  const block=css.match(/\.toast\{([^}]+)\}/)?.[1]||'';
  assert.match(block,/top:calc\(env\(safe-area-inset-top\) \+ 155px\)/);
  assert.match(block,/bottom:auto/);
  assert.match(block,/pointer-events:none/);
  assert.ok(!css.includes('.toast{bottom:calc(env(safe-area-inset-bottom) + 255px)'),
    'old mobile centered toast position must be gone');
  assert.ok(!game.includes("toast(getActorName(residentId)+': запланировано"));
});
test('1.0o: closure semantics and browser cache-busting are discoverable on iPhone',()=>{
  assert.match(html,/сборка \/ 1\.2u/);
  assert.match(html,/styles\.css\?v=1\.2u/);
  assert.match(html,/src\/game\.js\?v=1\.2u/);
  assert.match(html,/id="queue-feedback"[^>]+aria-live="polite"/);
  assert.match(html,/id="branch-close"[^>]+aria-label="Закрыть окно, не прерывая действие"/);
  assert.match(html,/id="conversation-close"[^>]+aria-label="Свернуть беседу, не прерывая действие"/);
  assert.ok(!game.includes('if(game.socialAction?.branchAction)cancelSocial(game);'));
  assert.ok(!game.includes('if(game.socialAction?.conversation)cancelSocial(game);'));
  assert.ok(!game.includes('if(game.socialAction?.shared)cancelSocial(game);'));
});
