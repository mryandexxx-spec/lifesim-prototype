import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {dialogueNeedsDecision,applyDialogueDecision} from '../src/dialogue-decision.js';
import {newHousehold,loadHousehold} from '../src/household.js';
import {startConversation,arriveSocial,chooseSocialLine,nextSocialLine,
  finishSocialConversation,cancelSocial} from '../src/relationships.js';
import {conversationOptions} from '../src/conversation-engine.js';

const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const gameSource=read('../src/game.js'),html=read('../index.html'),
  css=read('../styles.css'),workflow=read('../.github/workflows/pages.yml');
const clone=x=>JSON.parse(JSON.stringify(x)),position={x:-.2,z:1.85};
function started(){
  const root=newHousehold();
  assert.equal(startConversation(root,'alex',position,'daily'),true);
  assert.equal(arriveSocial(root),true);
  assert.ok(dialogueNeedsDecision(root));
  return root;
}
const choose=root=>applyDialogueDecision(root,r=>chooseSocialLine(r,
  conversationOptions(r.socialAction.conversation)[0].id));
const proceed=root=>applyDialogueDecision(root,r=>nextSocialLine(r));
const end=root=>applyDialogueDecision(root,r=>r.socialAction?.conversation?.turns?.length
  ?finishSocialConversation(r):cancelSocial(r));
function extract(start,end){
  const a=gameSource.indexOf(start),b=gameSource.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,'UI snippet missing: '+start);
  return gameSource.slice(a,b);
}
function fakeDom(){
  const nodes=new Map();
  const $=id=>{
    if(!nodes.has(id)){
      const classes=new Set(),attrs=new Map();
      nodes.set(id,{hidden:false,textContent:'',children:[],attrs,
        classList:{contains:name=>classes.has(name),toggle:(name,on)=>
          on?classes.add(name):classes.delete(name)},
        setAttribute:(key,value)=>attrs.set(key,value),
        removeAttribute:key=>attrs.delete(key),
        querySelectorAll(){return this.children;},
        replaceChildren(){this.children=[];},
        append(...els){this.children.push(...els);},
        focus(){this.focused=true;},
        addEventListener(key,handler){this.events??={};this.events[key]=handler;}
      });
    }
    return nodes.get(id);
  };
  return $;
}
test('1.0q: mandatory choice applies only to a real using-phase multi-turn social action',()=>{
  const root=newHousehold();
  assert.equal(dialogueNeedsDecision(root),false);
  startConversation(root,'alex',position,'daily');
  assert.equal(dialogueNeedsDecision(root),false);
  arriveSocial(root);
  for(const phase of ['opening','response','followUp']){
    root.socialAction.conversation.phase=phase;
    assert.equal(dialogueNeedsDecision(root),true);
  }
  root.socialAction.conversation.phase='invalid';
  assert.equal(dialogueNeedsDecision(root),false);
});
test('1.0q: simulation time and animation stop while player has decisions',()=>{
  // Evaluate the actual frame gate in isolation, rather than pinning the
  // spelling/order of the conjunction. Every existing blocker remains required.
  const gates=[...gameSource.matchAll(/^\s*const active=([^;]+);/gm)]
    .filter(([,expr])=>expr.includes('dialogueNeedsDecision(game)')&&expr.includes('careerPhone.interviewNeedsDecision()'));
  assert.equal(gates.length,1,'unique actual frame activation gate');
  const expression=gates[0][1];
  const baseline={
    v1WriteUncertain:false,boundWriteUncertain:false,mobR4QA:true,portablePreviewPaused:false,
    bootReadyToSave:true,saveWriteLease:true,saveStorageLocked:false,restoreReloadPending:false,
    game:{paused:false},casCreation:{isOpen:()=>false},casStartupPending:false,furnishMode:false,
    dialogueNeedsDecision:()=>false,careerPhone:{interviewNeedsDecision:()=>false},
    shiftSummary:{isOpen:()=>false},document:{hidden:false}
  };
  const evaluate=overrides=>runInNewContext('('+expression+')',{...baseline,...overrides});
  assert.equal(evaluate({}),true,'healthy native frame advances');
  assert.equal(evaluate({mobR4QA:false}),true,'healthy V1 frame advances with grant');
  for(const key of ['bootReadyToSave','saveWriteLease'])
    assert.equal(evaluate({mobR4QA:false,[key]:false}),false,'V1 requires '+key);
  assert.equal(evaluate({mobR4QA:false,restoreReloadPending:true}),false,'retired V1 cannot advance');
  const blockers={
    v1WriteUncertain:true,boundWriteUncertain:true,bootReadyToSave:false,saveWriteLease:false,portablePreviewPaused:true,
    saveStorageLocked:true,restoreReloadPending:true,game:{paused:true},
    casCreation:{isOpen:()=>true},casStartupPending:true,furnishMode:true,
    dialogueNeedsDecision:()=>true,careerPhone:{interviewNeedsDecision:()=>true},
    shiftSummary:{isOpen:()=>true},document:{hidden:true}
  };
  for(const [key,value] of Object.entries(blockers))
    assert.equal(evaluate({[key]:value}),false,'frame must stop: '+key);
  for(const key of ['v1WriteUncertain','boundWriteUncertain'])
    assert.equal(evaluate({mobR4QA:false,[key]:true}),false,'uncertain save stops V1 frame: '+key);
  assert.ok(gameSource.includes('shiftSummary.flush();'));
  assert.ok(gameSource.includes('const frameActive=active&&!buildMode&&!outdoorMode&&!world03MapPause&&!world03VisualFault;'));
  assert.ok(gameSource.includes('const animDt=active&&!world03MapPause&&!world03VisualFault?dt:0;'));
  assert.ok(gameSource.includes('const frameAnimDt=buildMode||outdoorMode?0:animDt;'));
  // PF-15: decision gates are checked again before every fixed quantum.
  assert.match(gameSource,/if\(frameActive\)\{\s*accumulator\+=dt;/);
  assert.match(gameSource,/while\(accumulator>=\.10\/3\)\{\s*if\(dialogueNeedsDecision\(game\)\|\|careerPhone\.interviewNeedsDecision\(\)\|\|shiftSummary\.isOpen\(\)\|\|world03MapPause\|\|world03VisualFault\|\|saveStorageLocked\)\{\s*accumulator=0;break;\s*\}\s*const speed=householdSpeed\.read\(game\);/);
  assert.ok(gameSource.includes('const careerEvents=advanceWorld03Quantum(automaticMealReceipts);'));
  assert.ok(gameSource.includes('advanceHouseholdRuntime(game,.30,receipts,captureNativeEffectOwner(game,legacyOwnerTopology),partnerWaitHost);'));
  assert.ok(gameSource.includes('if(careerEvents===null){accumulator=0;break;}'));
  assert.ok(gameSource.includes('renderPauseButton();'));
});
test('1.0q: UI choice can be confirmed despite manual pause without lifting saved pause',()=>{
  const root=started(),choice=conversationOptions(root.socialAction.conversation)[0].id;
  root.paused=true;
  assert.equal(chooseSocialLine(root,choice),null,'normal headless pause guard holds');
  const before=root.minutes;
  assert.ok(choose(root));
  assert.equal(root.paused,true);
  assert.equal(root.minutes,before);
  assert.equal(root.socialAction.conversation.phase,'response');
});
test('1.0q: every step remains gated until explicit completion',()=>{
  const root=started(),minutes=root.minutes;
  assert.ok(choose(root));
  assert.equal(dialogueNeedsDecision(root),true);
  assert.equal(proceed(root),true);
  assert.equal(root.socialAction.conversation.phase,'followUp');
  assert.equal(dialogueNeedsDecision(root),true);
  assert.ok(choose(root));
  assert.ok(end(root));
  assert.equal(root.socialAction,null);
  assert.equal(dialogueNeedsDecision(root),false);
  assert.equal(root.minutes,minutes);
});
test('1.0q: end at first dialogue screen adds no friendship, memory or social receipt',()=>{
  const root=started(),affinity=root.relationship.affinity,
    seq=root.socialGraph.nextSeq,memories=root.mind.memories.length;
  assert.equal(end(root),true);
  assert.equal(root.socialAction,null);
  assert.equal(root.relationship.affinity,affinity);
  assert.equal(root.socialGraph.nextSeq,seq);
  assert.equal(root.mind.memories.length,memories);
});
test('1.0q: finished spoken line applies once, cannot be replayed',()=>{
  const root=started(),seq=root.socialGraph.nextSeq;
  assert.ok(choose(root));assert.ok(end(root));
  assert.equal(root.socialGraph.nextSeq,seq+1);
  assert.equal(end(root),null);
  assert.equal(root.socialGraph.nextSeq,seq+1);
});
test('1.0q: mid-dialogue save restores required screen and preserves manual pause',()=>{
  const root=started();assert.ok(choose(root));root.paused=true;
  const loaded=loadHousehold(clone(root));
  // The existing v1 loader intentionally resets manual pause on page reload.
  // The restored active conversation independently reestablishes the gate.
  assert.equal(loaded.paused,false);
  assert.equal(dialogueNeedsDecision(loaded),true);
  loaded.paused=true; // A user pause during this session must be respected.
  assert.equal(loaded.socialAction.conversation.phase,'response');
  assert.equal(proceed(loaded),true);
  assert.equal(loaded.paused,true);
  assert.ok(choose(loaded));assert.ok(end(loaded));
  assert.equal(loaded.paused,true);
  assert.equal(loaded.socialAction,null);
  assert.equal(loaded.version,1);
  assert.equal(loaded.socialGraph.schema,1);
  assert.equal(loaded.actionQueues.schema,1);
});
test('1.0q: exception in decision restores manual pause and session',()=>{
  for(const paused of [false,true]){
    const root=started();root.paused=paused;
    assert.throws(()=>applyDialogueDecision(root,()=>{throw Error('broken UI');}),/broken UI/);
    assert.equal(root.paused,paused);
    assert.ok(dialogueNeedsDecision(root));
  }
  let called=false;
  assert.equal(applyDialogueDecision(newHousehold(),()=>{called=true;}),null);
  assert.equal(called,false);
});
test('LS06C2: long conversation keeps mandatory choice and can end',()=>{
  const root=started();
  for(let n=0;n<40;n++){
    const available=conversationOptions(root.socialAction.conversation,root).find(o=>!o.locked);
    assert.ok(available);assert.ok(applyDialogueDecision(root,r=>chooseSocialLine(r,available.id)));
    assert.ok(dialogueNeedsDecision(root));assert.equal(proceed(root),true);
  }
  assert.ok(end(root));assert.equal(root.socialAction,null);
});
test('1.0s: actual browser panel is compact, modal, unclosable and has end action',()=>{
  const $=fakeDom();
  const scope={
    $,game:{selectedSim:'alex',paused:false,socialAction:{
      phase:'using',initiator:'alex',partner:'mira',
      conversation:{topic:'daily',phase:'opening',turns:[]}}},
    dialogueNeedsDecision:()=>true,conversationTopicPicker:false,
    socialMenuCategory:'conversation',conversationDisplayKey:'',
    CONVERSATION_TOPICS:{daily:{label:'Разговор о дне'}},
    conversationTranscript:()=>[],getActorName:id=>id,residentDisplayName:(_root,id)=>id,
    activeConversationAction:root=>root.socialAction||root.additionalSocial,
    conversationOptions:()=>[{id:'daily.ask',label:'Как прошёл день?'}],
    conversationButton:(label,handler,secondary=false)=>({label,handler,secondary,focus(){this.focused=true;}}),
    document:{createElement:()=>({textContent:'',className:'',children:[],
      replaceChildren(){this.children=[];},append(...items){this.children.push(...items);},
      querySelector(){return this.children.find(x=>!x.disabled)||null;}})},
    endPlayerConversation:()=>{},conversationTopicChoices:()=>[],conversationClosureReason:()=>null,
    requiredChoiceFocus:{activate:required=>{if(required)$('conversation-panel').focus();},focusChoice:()=>{}},
    setViewOpen:()=>{},setHomeOpen:()=>{},closeTour:()=>{},closeInsightPanel:()=>{},
    renderSocialContext:()=>{},renderSocialMenu:()=>{},
    renderSharedPanel:()=>{},renderBranchPanel:()=>{},
    socialContextVisible:false,socialAnchor:null,sharedPicker:false,branchPicker:false
  };
  runInNewContext(extract('function renderConversationPanel(force=true){',
    'renderConversationPanel();\nrenderSharedPanel();'),scope);
  scope.renderConversationPanel(true);
  assert.equal($('conversation-panel').hidden,false);
  assert.equal($('conversation-close').hidden,true);
  assert.equal($('dialogue-backdrop').hidden,false);
  assert.equal($('conversation-panel').classList.contains('dialogue-required'),true);
  assert.equal($('conversation-panel').attrs.get('aria-modal'),'true');
  assert.equal($('conversation-panel').focused,true);
  assert.match($('conversation-subtitle').textContent,/Игровое время остановлено/);
  const flatten=()=>Array.from($('conversation-options').children).flatMap(x=>x.children?Array.from(x.children):[x]);
  assert.deepEqual(flatten().map(x=>x.label),['Как прошёл день?','Завершить разговор']);
  scope.conversationOptions=()=>Array.from({length:7},(_,i)=>({id:'daily.test'+i,label:'Реплика '+i,locked:i===6,lockReason:i===6?'Харизма 9':null}));
  scope.renderConversationPanel(true);
  assert.deepEqual(flatten().map(x=>x.label),['Реплика 0','Реплика 1','Реплика 2','Реплика 3','Реплика 4','Другие реплики','Завершить разговор']);
  flatten().find(x=>x.label==='Другие реплики').handler();
  assert.deepEqual(flatten().map(x=>x.label),['Реплика 5','Реплика 6 · 🔒 Харизма 9','Основные реплики','Завершить разговор']);
  assert.equal(flatten().find(x=>x.label==='Реплика 6 · 🔒 Харизма 9').disabled,true);
  flatten().find(x=>x.label==='Основные реплики').handler();
  assert.equal(flatten()[0].label,'Реплика 0');
});
test('1.0q: even a synthetic click on hidden X cannot dismiss a required prompt',()=>{
  const $=fakeDom(),root=started();let rerender=0;
  const scope={$ ,game:root,dialogueNeedsDecision,conversationTopicPicker:true,
    renderConversationPanel:()=>rerender++};
  runInNewContext(extract("$('conversation-close').addEventListener",
    "$('shared-close').addEventListener"),scope);
  $('conversation-close').events.click();
  assert.equal(scope.conversationTopicPicker,true);
  assert.equal(rerender,0);
  assert.ok(dialogueNeedsDecision(root));
});
test('1.0s: Safari safe-area, compact modal, Pages copy, mood M1 still present',()=>{
  assert.match(html,/сборка \/ 1\.2u/);
  assert.match(html,/styles\.css\?v=1\.2u/);
  assert.match(html,/src\/game\.js\?v=1\.2u/);
  assert.match(html,/id="conversation-panel"[^>]+tabindex="-1"/);
  assert.match(css,/#conversation-panel\.dialogue-required\{/);
  assert.match(css,/width:min\(440px,calc\(100vw - 28px\)\)/);
  assert.match(css,/\.dialogue-backdrop\{position:fixed/);
  assert.ok(!css.includes('width:100vw;height:100vh;height:100dvh'),'required choice must not become a fullscreen sheet');
  assert.match(css,/env\(safe-area-inset-bottom\)/);
  assert.match(css,/#conversation-panel\.dialogue-required #conversation-close\{display:none!important;\}/);
  assert.match(workflow,/node --check src\/dialogue-decision\.js/);
  assert.match(workflow,/node --check src\/world-interactions\.js/);
  assert.match(workflow,/src\/conversation-engine\.js src\/dialogue-decision\.js src\/world-interactions\.js/);
  assert.ok(gameSource.includes("options.append(conversationButton('Завершить разговор',endPlayerConversation,true));"));
  assert.ok(gameSource.includes("import {needPresentation,moodPresentation,moodTone,moodHeadOrbitPoint}"));
  assert.ok(gameSource.includes("moodTone(actor?.mind?.mood?.value)"),'each resident uses own mood');
  assert.ok(gameSource.includes('moodHeadOrbitPoint(projected,crown,'),'native mood follows the projected head');
  assert.match(html,/id="mood-overview"/);
  assert.match(css,/\.mood-orbit/);
  assert.ok(gameSource.includes("stop.textContent='Прервать текущее действие'"));
});
