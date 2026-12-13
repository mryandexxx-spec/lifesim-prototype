import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {workPresenceView} from '../src/work-presence-ui.js';
import {planPreview} from '../src/plan-preview.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const html=read('../index.html'),css=read('../styles.css'),gameSrc=read('../src/game.js');
test('1.0t mini-plan is a keyboard-usable, button-based accessible opener',()=>{
  assert.match(html,/<button id="plan-peek"[^>]*type="button"[^>]*aria-controls="queue-panel"/);
  assert.match(html,/id="plan-upcoming"[^>]*aria-hidden="true" hidden/);
  assert.match(css,/\.plan-peek\{[\s\S]*min-height:47px/);
  assert.match(gameSrc,/\$\('plan-peek'\).addEventListener\('click',\(\)=>\{/);
  assert.match(gameSrc,/renderQueuePanel\(true,true\)/);
  assert.ok(!html.includes('<div class="scene-badge"><span class="status-dot"'));
});
test('1.0t preview does not bypass existing social/physiological FIFO queue contract',()=>{
  assert.match(gameSrc,/pending:pendingActions\(game.actionQueues,residentId\)/);
  assert.match(gameSrc,/activeLabel:workView\.statusOverride\|\|active/);
  assert.match(gameSrc,/needsReply:dialogueNeedsDecision\(game\)/);
  assert.match(gameSrc,/paused:game.paused/);
  assert.match(gameSrc,/const key=JSON.stringify\(\[residentId,plan.heading,plan.upcoming,plan.more,queueVisible\]\)/);
  const peek=gameSrc.slice(gameSrc.indexOf('function renderPlanPeek(){'),
    gameSrc.indexOf('function renderQueuePanel(force=true,ownerReadRequested=false){'));
  assert.ok(peek.startsWith('function renderPlanPeek(){')&&peek.includes("$('plan-peek').addEventListener"),'preview slice must contain the actual opener');
  assert.ok(!peek.includes('removeQueuedAction('));
  assert.ok(!peek.includes('enqueueAction('));
  assert.ok(!peek.includes('cancelSocial('));
});
function fakeDom(){
  const nodes=new Map();
  const create=()=>({
    children:[],attrs:{},textContent:'',hidden:false,className:'',
    append(...items){this.children.push(...items);},
    replaceChildren(){this.children=[];},
    setAttribute(k,v){this.attrs[k]=v;},
    handlers:{},addEventListener(k,v){this.handlers[k]=v;}
  });
  const $=id=>{if(!nodes.has(id))nodes.set(id,create());return nodes.get(id);};
  return {$,create};
}
test('live preview re-renders across residents and opens existing queue without touching tasks',()=>{
  const {$,create}=fakeDom();
  const game={
    selectedSim:'alex',paused:false,autonomy:{enabled:true},
    actionQueues:{alex:[{seq:1,type:'object',actionId:'fridge'}],
      mira:[{seq:2,type:'shared',actionId:'books'}]},
    actors:{alex:{event:'Размышляет'},mira:{event:'Гуляет'}}
  };
  const scope={
    $,document:{createElement:create},game,planPeekKey:'',queueVisible:false,r91Hud:null,
    getActor:(g,id)=>g.actors[id],getActorName:id=>id==='alex'?'Алекс':'Мира',
    selectedName:()=>game.selectedSim,
    activeHudResident:()=>game.selectedSim,
    residentDisplayName:(_,id)=>id==='alex'?'Алекс':id==='mira'?'Мира':'Вера',
    activeTaskLabel:()=>null,
    pendingActions:(qs,id)=>qs[id],blockedActions:(qs,id)=>game.blockedByResident?.[id]??[],
    taskLabel:task=>task.actionId,
    workPresenceView,residentWorkPhase:()=>null,residentWorkStatus:()=>null,
    planPreview,planButtonLabel:count=>'План · '+count,
    planTaskIcon:()=> '•',
    dialogueNeedsDecision:()=>false,
    closeInsightPanel:()=>{},setViewOpen:()=>{},setHomeOpen:()=>{},closeSocialContext:()=>{},
    select:()=>{},closeMindPanel:()=>{},
    ACTIONS:{},
    renderQueuePanel:(force,requested)=>{scope.fullOpened=true;scope.ownerReadRequested=requested;}
  };
  const start=gameSrc.indexOf('function waitingForPartner(id){');
  const end=gameSrc.indexOf('function renderQueuePanel(force=true,ownerReadRequested=false){',start);
  assert.ok(start>=0&&end>start);
  runInNewContext(gameSrc.slice(start,end),scope);
  scope.renderPlanPeek();
  assert.match($('status-text').textContent,/Ожидает начала/);
  assert.equal($('plan-upcoming').children.length,1);
  assert.match($('plan-peek').attrs['aria-label'],/Алекс/);
  game.selectedSim='mira';
  scope.renderPlanPeek();
  assert.match($('plan-peek').attrs['aria-label'],/Мира/);
  assert.equal($('plan-upcoming').children.length,1);
  $('plan-peek').handlers.click();
  assert.equal(scope.queueVisible,true);
  assert.equal(scope.fullOpened,true);
  assert.equal(scope.ownerReadRequested,true,'opening the existing plan explicitly requests observation');
  assert.deepEqual(game.actionQueues.alex,[{seq:1,type:'object',actionId:'fridge'}]);
  // Exercise the new adapter through the same actual game.js binding. The
  // compact preview has three entries, but the explicit R9.1 queue shows all.
  const id='resident_4';
  game.selectedSim=id;game.actors[id]={event:'Свободное время'};
  game.actionQueues[id]=Array.from({length:5},(_,i)=>({seq:i+10,type:'object',actionId:'task-'+i}));
  game.blockedByResident={[id]:[{seq:23}]};
  const before=JSON.stringify(game),payload=[];
  scope.r91Hud={renderPlan:value=>payload.push(JSON.parse(JSON.stringify(value)))};
  scope.renderPlanPeek();
  assert.deepEqual(payload[0],{id,name:'Вера',heading:'Ожидает начала действия',pending:game.actionQueues[id].map(t=>({seq:t.seq,label:t.actionId})),blocked:[23]});
  assert.equal($('plan-upcoming').children.length,4); // 3 preview chips + more
  assert.equal(JSON.stringify(game),before,'R9.1 presentation must not mutate tasks or selection');
  game.selectedSim='alex';scope.renderPlanPeek();
  assert.equal(payload.at(-1).id,'alex');
  assert.deepEqual(payload.at(-1).pending,[{seq:1,label:'fridge'}]);
  assert.deepEqual(payload.at(-1).blocked,[]);
});
