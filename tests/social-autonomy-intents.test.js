import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newSocialGraph,markAcquainted,getPair,applySocialEvent,
  observePairViews,availableSocialActions,resolveBranchResponse} from '../src/social-graph.js';
import {newActionQueues,enqueueAction,pendingActions} from '../src/action-queue.js';
import {createProfile,DEMO_PROFILES} from '../src/trait-catalog.js';
import {proposeAutonomousSocial,autonomousLeisureToken,
  AUTONOMOUS_LEISURE,AUTONOMOUS_FRIEND_BRANCHES,
  AUTONOMOUS_PAIR_COOLDOWN,pairSocialHabits,pairDynamic} from '../src/social-dynamics.js';
import {newHousehold,loadHousehold,tickHousehold,
  chooseResidentAction,setHouseholdAutonomy} from '../src/household.js';
import {startSharedSocial,startBranchSocial,autonomousSocialChoice,
  arriveSocial,cancelSocial,tickSocial,startSocial,startConversation,finishSocialConversation} from '../src/relationships.js';
import {conversationOptions,chooseConversationTurn} from '../src/conversation-engine.js';
import {moodActionPolicy} from '../src/mood-action-policy.js';
import {LEISURE_CATALOG,evaluateLeisure,sharedDuration} from '../src/gifts-leisure.js';
import {SAVE_KEY} from '../src/simulation.js';

const ids=['nova','ember','iris','opal','riven'],place={x:-.2,z:1.85};
const copy=x=>JSON.parse(JSON.stringify(x));
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const evt=(g,a,b,type,at,token=null)=>applySocialEvent(g,{
  actorId:a,targetId:b,type,at,...(token?{token}:{})
});
const profile=(likes,dislikes=[])=>createProfile(
  ['temperament.cheerful','social.outgoing'],{likes,dislikes});
const actor=(likes=['books'],fun=22)=>({
  needs:{energy:88,hunger:88,hygiene:87,fun},
  personality:profile(likes),
  mind:{mood:{value:72}},paused:false,autonomy:{enabled:true},
  action:null
});
function generic(own=['books'],other=['books']){
  const graph=newSocialGraph(ids);
  markAcquainted(graph,'nova','ember',480);
  observePairViews(graph,'nova','ember',{
    nova:{friendship:70,trust:72,tension:3},
    ember:{friendship:71,trust:70,tension:5}
  });
  const residents=Object.fromEntries(ids.map(id=>[id,actor([])]));
  residents.nova=actor(own);residents.ember=actor(other);
  return {graph,residents,queues:newActionQueues(ids),
    actorId:'nova',minutes:1000,nextSocialAt:0,enabled:true};
}
function legacy(){
  const s=newHousehold();
  s.minutes=1000;s.otherSim.minutes=1000;
  s.needs.fun=20;s.otherSim.needs.fun=20;
  s.mind.mood.value=75;s.otherSim.mind.mood.value=75;
  s.relationship.nextSocialAt=0;
  s.relationship.views.alex.friendship=75;
  s.relationship.views.alex.trust=75;
  s.relationship.views.mira.friendship=75;
  s.relationship.views.mira.trust=75;
  const pair=getPair(s.socialGraph,'alex','mira');
  pair.views.alex={friendship:75,trust:75,tension:0};
  pair.views.mira={friendship:75,trust:75,tension:0};
  return s;
}
function recordLeisure(g,from,to,mode,at){
  return evt(g,from,to,'leisure.accepted',at,
    autonomousLeisureToken(mode,g.nextSeq));
}

test('1.0i offered spontaneous leisure uses only existing typed catalog',()=>{
  assert.deepEqual(AUTONOMOUS_LEISURE,Object.keys(LEISURE_CATALOG).filter(id=>id!=='tv')); // TV needs a real screen and explicit invitation
  assert.deepEqual(AUTONOMOUS_FRIEND_BRANCHES,
    ['acquaint.chat','friend.tease','friend.confide']);
  const c=generic(['music'],['music']);
  const result=proposeAutonomousSocial(c);
  assert.equal(result?.kind,'talk');
  assert.deepEqual(result?.action,{type:'shared',mode:'leisure',choiceId:'music'});
  assert.equal(c.graph.nextSeq,1);
  assert.deepEqual(pendingActions(c.queues,'nova'),[]);
});

test('hobby suggestion follows a character own taste, not a partners secret taste',()=>{
  const c=generic([],['music']);
  assert.equal(proposeAutonomousSocial(c)?.action,undefined,
    'recipient liking music is not disclosed to an uninformed initiator');
  const first=evt(c.graph,'nova','ember','conversation.talk',580);
  const pair=getPair(c.graph,'nova','ember');
  pair.knowledge.nova=[{tag:'music',stance:'likes',seq:first.seq,at:first.at}];
  c.minutes=580+AUTONOMOUS_PAIR_COOLDOWN;
  assert.deepEqual(proposeAutonomousSocial(c)?.action,
    {type:'shared',mode:'leisure',choiceId:'music'});
  assert.deepEqual(pair.knowledge.ember,[]);
});

test('explicit disliked hobbies and strong mutual tension veto spontaneous leisure',()=>{
  const c=generic(['books'],[]);
  c.residents.ember.personality=profile(['music'],['books']);
  assert.equal(proposeAutonomousSocial(c)?.action,undefined);
  c.residents.ember.personality=profile(['books']);
  c.graph.pairs[JSON.stringify(['ember','nova'])].views.ember.tension=93;
  assert.equal(proposeAutonomousSocial(c)?.action,undefined);
});

test('real last completed leisure token rotates activities instead of grinding one',()=>{
  const c=generic(['books','music'],['books','music']);
  assert.equal(proposeAutonomousSocial(c)?.action.choiceId,'books',
    'deterministic tie resolution');
  const token=autonomousLeisureToken('books',c.graph.nextSeq);
  assert.equal(token,'auto.leisure.books:1');
  assert.equal(autonomousLeisureToken('bad',1),null);
  assert.equal(autonomousLeisureToken('music',-1),null);
  recordLeisure(c.graph,'nova','ember','books',900);
  c.minutes=900+AUTONOMOUS_PAIR_COOLDOWN;
  assert.deepEqual(proposeAutonomousSocial(c)?.action,
    {type:'shared',mode:'leisure',choiceId:'music'});
  assert.deepEqual(getPair(c.graph,'nova','ember').events.at(-1).token,token);
});

test('cancelled, proposed and refused shared leisure never set completed-activity token',()=>{
  const c=generic(['music'],['music']);
  proposeAutonomousSocial(c);
  assert.equal(getPair(c.graph,'nova','ember').events.length,0);
  const r=evt(c.graph,'nova','ember','leisure.refused',800);
  assert.equal(r.token,undefined);
  assert.equal(getPair(c.graph,'nova','ember').events.length,1);
});

test('past talk can evolve into existing acquaintance branch without new graph actions',()=>{
  const c=generic([],[]);
  evt(c.graph,'nova','ember','talk',580);
  c.minutes=580+AUTONOMOUS_PAIR_COOLDOWN;
  assert.deepEqual(proposeAutonomousSocial(c)?.action,
    {type:'branch',actionId:'acquaint.chat'});
});

test('supportive friendship proposes existing confidences and playful friendship teasing',()=>{
  const c=generic([],[]);
  const pair=getPair(c.graph,'nova','ember');
  pair.friendship='friends';
  pair.views.nova.trust=82;pair.views.ember.trust=80;
  pair.views.nova.friendship=84;pair.views.ember.friendship=83;
  evt(c.graph,'nova','ember','conversation.talk',560);
  evt(c.graph,'nova','ember','gift.accepted',1440+560);
  evt(c.graph,'nova','ember','friend.confide',1440+590);
  c.minutes=1440+590+AUTONOMOUS_PAIR_COOLDOWN;
  assert.equal(proposeAutonomousSocial(c)?.action,undefined,
    'do not repeat the same branch immediately');
  // With a different latest confirmed action, supportive bond may confide.
  evt(c.graph,'nova','ember','talk',1440+995);
  c.minutes=1440+995+AUTONOMOUS_PAIR_COOLDOWN;
  assert.deepEqual(proposeAutonomousSocial(c)?.action,
    {type:'branch',actionId:'friend.confide'});
  // Another pair has a playful pattern with different actual history.
  const q=generic([],[]);
  const p=getPair(q.graph,'nova','ember');
  p.friendship='friends';
  p.views.nova.trust=74;p.views.ember.trust=70;
  evt(q.graph,'nova','ember','friend.tease',560);
  evt(q.graph,'ember','nova','leisure.accepted',1440+560);
  evt(q.graph,'nova','ember','talk',1440+590);
  q.minutes=1440+590+AUTONOMOUS_PAIR_COOLDOWN;
  assert.deepEqual(proposeAutonomousSocial(q)?.action,
    {type:'branch',actionId:'friend.tease'});
});

test('physiology, pending FIFO, pause or busy target block every advanced proposal',()=>{
  const c=generic(['books'],['books']);
  enqueueAction(c.queues,'ember',{type:'object',actionId:'fridge'});
  assert.equal(proposeAutonomousSocial(c),null);
  c.queues=newActionQueues(ids);
  c.residents.ember.action={id:'bed',phase:'using'};
  assert.equal(proposeAutonomousSocial(c),null);
  c.residents.ember.action=null;
  c.residents.nova.needs.energy=13;
  assert.equal(proposeAutonomousSocial(c),null);
  c.residents.nova.needs.energy=88;
  assert.equal(proposeAutonomousSocial({...c,paused:true}),null);
  assert.equal(proposeAutonomousSocial({...c,socialBusy:true}),null);
});

test('automatic leisure uses real session and saves/restores midway without rewards',()=>{
  const s=legacy();
  assert.equal(evaluateLeisure(s,'alex','books').accepted,true);
  assert.equal(startSharedSocial(s,'alex',place,'leisure','games',true),true);
  assert.equal(s.socialAction.automatic,true);
  assert.equal(s.socialAction.shared.choiceId,'games');
  const start=copy(s),affinity=s.relationship.affinity,fun=s.needs.fun;
  let restored=loadHousehold(start);
  assert.equal(restored.socialAction.automatic,true);
  assert.equal(restored.socialAction.phase,'walking');
  arriveSocial(restored);
  tickHousehold(restored,10);
  assert.equal(restored.relationship.affinity,affinity);
  assert.equal(restored.needs.fun<fun,true,'needs still decay before completion');
  restored=loadHousehold(copy(restored));
  assert.ok(restored.socialAction?.shared);
  tickHousehold(restored,sharedDuration(restored.socialAction.shared)+1);
  assert.equal(restored.socialAction,null);
  assert.equal(restored.relationship.affinity,affinity+4);
  assert.equal(getPair(restored.socialGraph,'alex','mira').events.at(-1).token,
    'auto.leisure.games:'+String(restored.socialGraph.nextSeq-1));
  assert.equal(SAVE_KEY,'lifesim.room01.v1');
  assert.equal(restored.version,1);
});

test('auto leisure cancellation while walking emits zero rewards or completed event',()=>{
  const s=legacy();
  const initial=copy(s);
  assert.equal(startSharedSocial(s,'alex',place,'leisure','games',true),true);
  assert.equal(cancelSocial(s),true);
  assert.equal(s.relationship.affinity,initial.relationship.affinity);
  assert.equal(s.socialGraph.nextSeq,initial.socialGraph.nextSeq);
  assert.equal(s.mind.memories.length,0);
  assert.equal(getPair(s.socialGraph,'alex','mira').events.length,0);
});

test('automatic gift cannot consume any player goods; manual gift remains possible',()=>{
  const s=legacy(),items=copy(s.inventory);
  assert.equal(startSharedSocial(s,'alex',place,'gift','a1',true),false);
  assert.deepEqual(s.inventory,items);
  assert.equal(s.socialAction,null);
  assert.equal(startSharedSocial(s,'alex',place,'gift','a1'),true);
  assert.equal(s.socialAction.automatic,false);
});

test('automatic branch is allowed only if real existing friendship branch is eligible',()=>{
  const s=legacy();
  assert.equal(startBranchSocial(s,'alex',place,'rival.taunt',true),false);
  assert.equal(startBranchSocial(s,'alex',place,'friend.tease',true),false);
  assert.equal(startBranchSocial(s,'alex',place,'acquaint.chat',true),true);
  assert.equal(s.socialAction.automatic,true);
  assert.deepEqual(s.socialAction.branchAction,{id:'acquaint.chat'});
  let r=loadHousehold(copy(s));
  assert.ok(r.socialAction?.branchAction);
  arriveSocial(r);tickHousehold(r,19);
  assert.equal(r.socialAction,null);
  assert.equal(getPair(r.socialGraph,'alex','mira').events.at(-1).type,'acquaint.chat');
});

test('auto branch restore rejects forbidden conflict branch and auto gift files',()=>{
  const s=legacy();
  startBranchSocial(s,'alex',place,'acquaint.chat',true);
  const bad=copy(s);
  bad.socialAction.branchAction.id='rival.taunt';
  assert.equal(loadHousehold(bad).socialAction,null);
  bad.socialAction=copy(s.socialAction);
  bad.socialAction.branchAction.id='friend.confide';
  assert.equal(loadHousehold(bad).socialAction,null,
    'friend branch requires actual directed trust/friendship');
  const gift=legacy();
  startSharedSocial(gift,'alex',place,'gift','a1');
  const forged=copy(gift);forged.socialAction.automatic=true;
  assert.equal(loadHousehold(forged).socialAction,null);
});

test('autonomous adapter returns structured leisure plan without changing legacy talk/argue',()=>{
  const s=legacy();
  const proposal=autonomousSocialChoice(s,'alex');
  assert.deepEqual(proposal,
    {kind:'talk',type:'shared',mode:'leisure',choiceId:'books'});
  assert.equal(s.socialAction,null);
  assert.deepEqual(s.actionQueues.byResident.alex,[]);
  assert.equal(s.relationship.affinity,50);
  enqueueAction(s.actionQueues,'mira',{type:'object',actionId:'shower'});
  assert.equal(autonomousSocialChoice(s,'alex'),null);
});

test('autonomy switch off drops only existing automatic shared session, not queued work',()=>{
  const s=legacy();
  startSharedSocial(s,'alex',place,'leisure','games',true);
  const task=enqueueAction(s.actionQueues,'alex',
    {type:'object',actionId:'fridge'});
  assert.ok(s.socialAction?.automatic);
  setHouseholdAutonomy(s,false);
  assert.equal(s.socialAction,null);
  assert.equal(s.actionQueues.byResident.alex[0].seq,task.seq);
  assert.deepEqual(getPair(s.socialGraph,'alex','mira').events,[]);
  assert.equal(s.relationship.affinity,50);
});

test('final player-facing and deploy wiring handles structured automation',()=>{
  const game=read('../src/game.js'),rel=read('../src/relationships.js'),
    core=read('../src/social-dynamics.js'),html=read('../index.html'),
    workflow=read('../.github/workflows/pages.yml');
  assert.ok(html.includes('сборка / 1.2'));
  assert.ok(game.includes("plan.type==='shared'"));
  assert.ok(game.includes("plan.type==='branch'"));
  assert.ok(game.includes('shared.mode,shared.choiceId,automatic'));
  assert.ok(rel.includes("mode!=='leisure'"));
  assert.ok(rel.includes('autonomousLeisureToken'));
  assert.ok(core.includes('last=recentLeisureChoice(pair)'));
  assert.ok(workflow.includes('node --check src/social-dynamics.js'));
  assert.ok(workflow.includes('src/social-boundaries.js src/social-dynamics.js src/romance.js src/reaction-badges.js'));
  assert.ok(!/\b(alex|mira|document|localStorage|playcanvas)\b/i.test(core));
});


test('LP-02A: actual legacy adapter distinguishes optional company and settles a genuine talk once',()=>{
  for(const id of ['alex','mira']){
    const s=legacy(),a=id==='alex'?s:s.otherSim,other=id==='alex'?'mira':'alex';
    const recipient=other==='alex'?s:s.otherSim;
    a.needs.fun=40;a.needs.social=60;
    a.mind.mood.value=65;recipient.mind.mood.value=65;
    for(const actor of [a,recipient])Object.assign(actor.needs,{energy:85,hunger:85,hygiene:85,bladder:85});
    for(const who of ['alex','mira']){
      Object.assign(s.relationship.views[who],{friendship:50,trust:45,tension:0});
      Object.assign(getPair(s.socialGraph,'alex','mira').views[who],{friendship:50,trust:45,tension:0});
    }
    recipient.personality=createProfile(['habits.neat','coordination.agile']);
    a.personality=createProfile(['temperament.calm','social.reserved']);
    assert.equal(autonomousSocialChoice(s,id),null);
    a.personality=createProfile(['temperament.calm','social.outgoing']);
    assert.equal(autonomousSocialChoice(s,id),'talk');
    const before=s.socialGraph.nextSeq;
    assert.ok(startSocial(s,'talk',id,place,true));
    assert.equal(s.socialGraph.nextSeq,before);
    assert.ok(arriveSocial(s));
    tickHousehold(s,100);
    assert.equal(s.socialAction,null);
    assert.equal(s.socialGraph.nextSeq,before+1);
    assert.equal(getPair(s.socialGraph,'alex','mira').events.at(-1).type,'talk');
    const restored=loadHousehold(copy(s));
    assert.equal(restored.socialGraph.nextSeq,before+1);
    assert.deepEqual(getPair(restored.socialGraph,'alex','mira').events,getPair(s.socialGraph,'alex','mira').events);
  }
});

/** D2 exploratory adapter qualification. Not a production autonomous policy.
 * Only reconsider an already offered safe friend branch; no new target,
 * invitation, conflict, private preference access or mandatory dialogue.
 */
function styleFixture(id,style){
  const s=legacy(),peer=id==='alex'?'mira':'alex';
  for(const a of [s,s.otherSim]){
    a.personality=createProfile(['habits.neat','coordination.agile']);
    Object.assign(a.needs,{energy:85,hunger:85,hygiene:85,bladder:85,fun:20,social:35});
    a.mind.mood.value=75;
  }
  s.minutes=s.otherSim.minutes=2*1440+1000;
  const g=s.socialGraph;
  const views={alex:{friendship:85,trust:85,tension:0},mira:{friendship:85,trust:85,tension:0}};
  observePairViews(g,id,peer,views);
  for(const [type,at] of (style==='playful'?
    [['friend.tease',560],['leisure.accepted',1440+560],['talk',2*1440+580]]:
    [['conversation.talk',560],['gift.accepted',1440+560],['talk',2*1440+580]]))
    assert.ok(evt(g,id,peer,type,at));
  observePairViews(g,id,peer,views);
  for(const who of ['alex','mira'])Object.assign(s.relationship.views[who],views[who]);
  assert.equal(pairDynamic(getPair(g,id,peer),id,s.minutes).id,style);
  assert.notEqual(getPair(g,id,peer).friendship,'none');
  return s;
}
test('LP-02D3 native tone choices: real voluntary friend branch admission, completion and vetoes',()=>{
 const results=[];
 for(const id of ['alex','mira'])for(const [style,trait,expected] of [
   ['supportive','tone.playful','friend.tease'],['playful','tone.serious','friend.confide']]){
   const s=styleFixture(id,style),peer=id==='alex'?'mira':'alex';
   const a=id==='alex'?s:s.otherSim,b=peer==='alex'?s:s.otherSim;
   const base=autonomousSocialChoice(s,id);
   assert.equal(base?.actionId,style==='supportive'?'friend.confide':'friend.tease');
   a.personality=createProfile(['habits.neat','coordination.agile',trait]);
   const before=JSON.stringify(s),candidate=autonomousSocialChoice(s,id);
   assert.equal(candidate?.actionId,expected);assert.equal(JSON.stringify(s),before);
   const paired=[];
   for(const plan of [base,candidate]){
     let root=copy(s),seq=root.socialGraph.nextSeq;
     const ok=startBranchSocial(root,id,place,plan.actionId,true);
     if(!ok){paired.push({action:plan.actionId,admitted:false});continue;}
     assert.equal(root.socialGraph.nextSeq,seq);
     assert.ok(arriveSocial(root));
     root=loadHousehold(copy(root));
     assert.ok(root.socialAction?.branchAction);
     tickHousehold(root,19);
     assert.equal(root.socialAction,null);
     assert.equal(root.socialGraph.nextSeq,seq+1);
     const receipt=getPair(root.socialGraph,id,peer).events.at(-1);
     assert.equal(receipt.actorId,id);assert.equal(receipt.targetId,peer);
     tickSocial(root,30);assert.equal(root.socialGraph.nextSeq,seq+1);
     paired.push({action:plan.actionId,admitted:true,receipt:receipt.type});
   }
   assert.ok(paired.every(x=>x.admitted&&x.receipt===x.action),JSON.stringify(paired));
   const control=copy(s);control.paused=true;assert.equal(autonomousSocialChoice(control,id),null);
   // Heldout: directed trust is enough for the native base proposal, but
   // too low to switch. A tone must never turn a fragile pair into a joke.
   const restrained=copy(s);
   restrained.relationship.views[peer].trust=64;
   getPair(restrained.socialGraph,id,peer).views[peer].trust=64;
   assert.deepEqual(autonomousSocialChoice(restrained,id),base);
   b.needs.hunger=10;assert.equal(autonomousSocialChoice(s,id),null);b.needs.hunger=85;
   assert.ok(enqueueAction(s.actionQueues,peer,{type:'object',actionId:'bed'}));
   assert.equal(autonomousSocialChoice(s,id),null);
   results.push({id,trait,paired});
 }
 console.log('LP-02D3 native tone branch '+JSON.stringify(results));
});

/** Player-opened dialogue only. Test if actual existing authored alternatives
 * could express initiator style in a later separately qualified mechanism.
 * Do not compare to an imaginary current autonomous line selector.
 */
test('LP-02D2 communication affordances: actual explicit dialogue alternatives and canonical outcomes',()=>{
 const results=[];
 for(const id of ['alex','mira'])for(const [trait,topic,line,alternative] of [
  ['communication.diplomatic','conflict','conflict.apologize','conflict.explain'],
  ['communication.direct','conflict','conflict.explain','conflict.apologize'],
  ['communication.diplomatic','family','family.share','family.ask'],
  ['communication.direct','relationships','relationships.share','relationships.ask']
 ]){
   const initial=legacy(),a=id==='alex'?initial:initial.otherSim;
   a.personality=createProfile(['habits.neat','coordination.agile',trait]);
   const outcomes=[];
   for(const selected of [alternative,line]){
     let s=copy(initial),seq=s.socialGraph.nextSeq;
     assert.ok(startConversation(s,id,place,topic));assert.ok(arriveSocial(s));
     assert.ok(conversationOptions(s.socialAction.conversation,s).some(x=>x.id===selected&&!x.locked));
     const response=chooseConversationTurn(s,selected);assert.ok(response);
     assert.equal(s.socialGraph.nextSeq,seq);
     s=loadHousehold(copy(s));assert.equal(s.socialAction.conversation.turns[0].id,selected);
     assert.ok(finishSocialConversation(s));assert.equal(s.socialGraph.nextSeq,seq+1);
     assert.equal(finishSocialConversation(s),null);
     outcomes.push({line:selected,accepted:response.accepted,receipt:getPair(s.socialGraph,'alex','mira').events.at(-1).type});
   }
   results.push({id,trait,topic,outcomes});
 }
 console.log('LP-02D2 explicit line affordances '+JSON.stringify(results));
});

test('LP06 unfinished chosen company motive can tip a safe marginal conversation, not bypass vetoes',()=>{
 const c=generic([],[]);
 // Controlled same-state sweep around existing threshold; no retuning or new action.
 c.residents.nova.needs.social=75;
 c.residents.ember.needs.social=75;
 let found=false;
 for(let fun=25;fun<=90;fun++){
   c.residents.nova.needs.fun=fun;
   const before=copy(c);
   const base=proposeAutonomousSocial(c);
   const motivated=proposeAutonomousSocial({...c,companyMotive:true});
   assert.deepEqual(c,before);
   if(!base&&motivated?.kind==='talk'){
     found=true;
     assert.equal(proposeAutonomousSocial({...c,companyMotive:true,paused:true}),null);
     const low=copy(c);low.residents.nova.needs.hunger=10;
     assert.equal(proposeAutonomousSocial({...low,companyMotive:true}),null);
     const busy=copy(c);busy.residents.ember.action={id:'bed'};
     assert.equal(proposeAutonomousSocial({...busy,companyMotive:true}),null);
     break;
   }
 }
 assert.ok(found,'same eligible safe context with a marginal conversation');
});

import {chooseAspiration} from '../src/life-aspirations.js';
import {hireCareer} from '../src/career-state.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {createCareContext,autonomousChoice} from '../src/simulation.js';
test('LP06 real legacy adapter applies chosen company only in actual spare time',()=>{
 const s=legacy();
 s.autonomy.enabled=s.otherSim.autonomy.enabled=true;
 s.personality=profile([]);s.otherSim.personality=profile([]);
 for(const a of [s,s.otherSim]){
   Object.assign(a.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:75,social:95});
   a.autonomy.nextAt=0;a.mind.wish={id:'bed',since:s.minutes,until:s.minutes+480};
 }
 const pair=getPair(s.socialGraph,'alex','mira');
 pair.views.alex.tension=pair.views.mira.tension=0;
 s.relationship.views.alex.tension=s.relationship.views.mira.tension=0;
 assert.ok(chooseAspiration(s,'alex','relationships'));
 let found=null;
 for(let social=20;social<=85;social++){
   const a=copy(s);a.needs.social=social;
   const control=copy(a);delete control.lifeAspirations;
   if(autonomousSocialChoice(control,'alex')===null&&autonomousSocialChoice(a,'alex')!==null){found=a;break;}
 }
 assert.ok(found,'a matched real legacy social choice must differ');
 const proposal=autonomousSocialChoice(found,'alex');
 assert.ok(proposal==='talk'||proposal.kind==='talk');
 for(const who of ['alex','mira']){
   const blocked=copy(found),control=copy(found),a=who==='alex'?blocked:blocked.otherSim,
     b=who==='alex'?control:control.otherSim;
   a.needs.hunger=b.needs.hunger=50;delete control.lifeAspirations;
   assert.equal(autonomousChoice(createCareContext(a,{residentId:who,minutes:blocked.minutes,enabled:true,paused:false})),'fridge');
   assert.deepEqual(autonomousSocialChoice(blocked,'alex'),autonomousSocialChoice(control,'alex'));
   const recovering=copy(found),peer=who==='alex'?recovering:recovering.otherSim;
   peer.workRecovery={until:recovering.minutes+30};
   const neutral=copy(recovering);delete neutral.lifeAspirations;
   assert.deepEqual(autonomousSocialChoice(recovering,'alex'),autonomousSocialChoice(neutral,'alex'));
 }
 // A real upcoming shift (not a fabricated work flag) vetoes the new boost.
 const working=copy(found);working.careerSystem=hireCareer(working.careerSystem,'mira','city-services',working.minutes);
 const shift=nextCareerShift(working.calendar,working.careerSystem.byResident.mira,working.minutes);
 assert.ok(shift);
 working.minutes=working.otherSim.minutes=shift.start-60;
 const neutral=copy(working);delete neutral.lifeAspirations;
 assert.deepEqual(autonomousSocialChoice(working,'alex'),autonomousSocialChoice(neutral,'alex'));
});
