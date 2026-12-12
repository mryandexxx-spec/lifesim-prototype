import {isIndependentSoloHousehold,activeResidentActor,residentStorageIdentity,isIndependentIntegratedHousehold} from './resident-registry.js';
import {residentHistoryIds} from './resident-history-ids.js';
import {settleReputationReports,recordAchievementDisclosures} from './reputation.js';
import {bindFamilySocialSession,settleFamilySocialSession,restoreFamilySocialRef,familySocialOptions,familyAutoIntentLive,savedFamilySocialBindingValid} from './family-plans.js';
import {biographyPairBefore,recordBiographySocial} from './life-biography.js';
import {proposeAutonomousSocial} from './social-dynamics.js';
import {rememberAutonomyReason} from './autonomy-reason.js';
import {moodActionPolicy} from './mood-action-policy.js';
/**
 * CAS-01.5-social — headless N-resident social rendezvous.
 * One existing household clock/queue/graph. No visual actors, new wallets,
 * automatic intimacy, private NPC identity inference or free social rewards.
 */
import {residentIdsForSimulation,savedAdditionalActor,residentSegmentClear,advanceExtraPosition} from './resident-activity-runtime.js';
import {pairInvitation,observePartnerWait,enqueueAction,pendingActions,queueHeads,parkInterruptedAction,parkQueuedHead,removeQueuedAction} from './action-queue.js';
import {RESOURCE_WAIT_MINUTES} from './qsk-07-fairness.js';
import {findPath,isWalkable,isClearLine} from './navigation.js';
import {registerPerson,setLifeStage,addFamilyLink,restoreSocialGraph,
  COMMUNICATION_ACTIONS,availableSocialActions,resolveBranchResponse,applySocialEvent,
  getDirectedView,relationSummary} from './social-graph.js';
import {evaluateSocialReaction} from './social-reactions.js';
import {creditCompletedSocialNeed} from './social-need.js';
import {recordSocialTaskOutcome} from './recurring-tasks.js';
import {feelMemory} from './emotion-engine.js';
import {refreshMind} from './psychology.js';
import {residentAtHome} from './city/spatial-context.js';
import {createConversation,restoreConversation,conversationOutcome,CONVERSATION_TOPICS,dialogueSemanticId,conversationSemanticTurns,conversationHasSports,conversationCreditOutcome,conversationIsSportsOnly} from './conversation-engine.js';
import {learnSocialPreference,learnSocialCue,branchDialogueReply,sharedDialogueReply,briefDialogueReply} from './social-graph.js';
import {CONVERSATION_DISCOVERY_TAGS} from './social-compatibility.js';
import {canBeginPoolSwim,requestPoolExit} from './pool-swim-runtime.js';
import {inventoryFor,projectGiftTransfer,evaluateGift,evaluateLeisure,GIFT_CATALOG,LEISURE_CATALOG,GIFT_DURATION} from './gifts-leisure.js';
import {voluntaryMoodEfficiency} from './mood-action-policy.js';
import {resolveActionFurniture} from './furniture-catalog.js';
import {planSharedTv,validSharedTvPlan,liveAddressedTv} from './tv-together.js';
import {ACTIONS,autonomousChoice,createCareContext} from './simulation.js';
import {nextCareerShift} from './career-scheduler.js';
import {pendingWorkIncident} from './career-incidents.js';
import {getPair} from './social-graph.js';
import {NEED_DECAY_PER_MINUTE} from './need-balance.js';
import {planPairedHobby,validPairedHobbyPlan,liveAddressedPairedHobby,creditPairedHobbyMinutes} from './paired-hobby.js';
import {cueFromAnswer} from './social-boundaries.js';
import {dialogueNeedsDecision} from './dialogue-decision.js';
import {observeAddressedSportsWatch} from './sports-shared-watch.js';
import {sportsWatchOpportunity} from './sports-tv.js';
import {sportsConversationReady,recordSportsDiscussion} from './sports-fandom.js';
import {phoneCallEngaged} from './phone-calls.js';

import {PHYSICAL_BRANCHES,physicalBranch,physicalDuration} from './a5-physical-social.mjs';
import {intimacyBedPlan,validIntimacyPlan} from './romantic-intimacy.js';
export const ADDRESSED_SOCIAL_SCHEMA=1;
export const ADDRESSED_SOCIAL_DURATION=18;
// Physical invitations use the existing consent/graph and scene timelines.
export const ADDRESSED_BRANCHES=Object.freeze([
  ...COMMUNICATION_ACTIONS,...PHYSICAL_BRANCHES,
  'acquaint.introduce','acquaint.chat','friend.tease','friend.confide',
  'rival.taunt','rival.truce','romance.flirt','romance.confess',
  'romance.date','romance.breakup','romance.tender','romance.propose',
  'romance.marry','romance.divorce','romance.checkin','romance.repair'
]);
const legacy=id=>id==='alex'||id==='mira';
const actor=(root,id)=>isIndependentSoloHousehold(root)?activeResidentActor(root,id):
 id==='alex'?root:id==='mira'?root.otherSim:savedAdditionalActor(root,id);
const independentSocialRoots=new WeakSet(),independentSessionOwners=new WeakMap();
export const independentSocialEnabled=root=>independentSocialRoots.has(root);
export const independentSocialCommand=(command,root=null)=>isIndependentIntegratedHousehold(root)?['social','branch','conversation','shared'].includes(command?.type)&&validCommand(command):command?.type==='social'&&['talk','argue'].includes(command.actionId);
export function enableIndependentAddressedSocial(root){
 if(!isIndependentSoloHousehold(root))throw new TypeError('Expected independent social qualification');
 if(independentSocialRoots.has(root))return true;
 if(root.socialAction||root.additionalSocial||root.phoneCalls?.active||!isIndependentIntegratedHousehold(root)&&root.familyPlans?.plans?.length||
   !residentIdsForSimulation(root).every(id=>root.socialGraph?.persons?.includes(id)))
  throw new TypeError('Independent social requires canonical local graph and quiescent plans');
 independentSocialRoots.add(root);return true;
}
export function independentSocialStateSupported(root){
 const s=root.additionalSocial;
 return !s||independentSocialEnabled(root)&&independentSessionOwners.get(s)===root&&
  (isIndependentIntegratedHousehold(root)?validAction(s.actionId)&&(!s.shared||validShared(s.shared)):['talk','argue'].includes(s.actionId)&&!s.shared&&!s.conversation&&!s.automatic&&!s.physicalPlan&&!s.familyPlan)&&
  ['walking','using'].includes(s.phase)&&Number.isFinite(s.elapsed)&&s.elapsed>=0&&
  residentIdsForSimulation(root).includes(s.initiator)&&residentIdsForSimulation(root).includes(s.partner)&&residentAtHome(root,s.initiator)&&residentAtHome(root,s.partner)&&s.initiator!==s.partner;
}
const isExtra=id=>typeof id==='string'&&/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/.test(id);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const participating=(s,id)=>s&&(s.initiator===id||s.partner===id);
const validAction=actionId=>['talk','argue',...ADDRESSED_BRANCHES].includes(actionId);
const validTopic=topic=>typeof topic==='string'&&Object.hasOwn(CONVERSATION_TOPICS,topic);
const paired=s=>s?.mode==='leisure'&&['books','music','tv'].includes(s.choiceId);
const stationAction=s=>s.choiceId==='books'?'hobby':s.choiceId==='tv'?'tv':'music';
const validShared=s=>Boolean(s&&Object.keys(s).every(k=>['mode','choiceId','targetInstanceId','sportsMatchId'].includes(k))&&
 (s.sportsMatchId===undefined||s.mode==='leisure'&&s.choiceId==='tv'&&typeof s.sportsMatchId==='string'&&/^\d+-\d+-[0-2]$/.test(s.sportsMatchId))&&
 (s.mode==='gift'&&typeof s.choiceId==='string'&&/^[am][0-9]{1,8}$/.test(s.choiceId)&&s.targetInstanceId===undefined||
  s.mode==='leisure'&&s.choiceId==='games'&&s.targetInstanceId===undefined||
  paired(s)&&typeof s.targetInstanceId==='string'));
const sharedIntent=command=>({mode:command.mode,choiceId:command.choiceId,...(command.targetInstanceId?{targetInstanceId:command.targetInstanceId}:{}),...(command.sportsMatchId?{sportsMatchId:command.sportsMatchId}:{})});
const duration=s=>physicalBranch(s.actionId)?physicalDuration(s):s.shared?(s.shared.mode==='gift'?GIFT_DURATION:LEISURE_CATALOG[s.shared.choiceId].duration):ADDRESSED_SOCIAL_DURATION;
const validCommand=command=>command?.type==='conversation'?validTopic(command.topicId):
 command?.type==='shared'?validShared(sharedIntent(command)):validAction(command?.actionId);
const sharedAvailable=(root,a,b,s)=>validShared(s)&&(paired(s)?Boolean(resolveActionFurniture(root.world,stationAction(s),s.targetInstanceId)):
 s.mode==='leisure'||Boolean(projectGiftTransfer(root,a,b,s.choiceId)));
const validPair=(root,a,b)=>Boolean((isIndependentSoloHousehold(root)?independentSocialEnabled(root)&&root.socialGraph?.persons?.includes(a)&&root.socialGraph?.persons?.includes(b):root?.population&&(isExtra(a)||isExtra(b)))&&a!==b&&
  residentIdsForSimulation(root).includes(a)&&
  residentIdsForSimulation(root).includes(b)&&actor(root,a)?.position&&actor(root,b)?.position);
const available=(root,id)=>residentAtHome(root,id)&&!['departing','working','waiting','returning'].includes(
  root?.careerSystem?.byResident?.[id]?.currentShift?.phase);
const canMeet=(root,a,b)=>validPair(root,a,b)&&available(root,a)&&available(root,b);
const allActors=root=>Object.fromEntries(residentIdsForSimulation(root).filter(id=>residentAtHome(root,id))
  .map(id=>[id,actor(root,id)]).filter(([,p])=>p?.position));

/** Optional population IDs participate in the SAME canonical N-person graph.
 * Explicit kinship (not surname/familyId) is authoritative. Re-restoring
 * once after new family edges strips any now-invalid romantic saved bond.
 */
export function reconcileAdditionalSocialGraph(root){
  if(!root?.population||!root.socialGraph)return;
  const ids=['alex','mira',...Object.keys(root.population.residentsById||{})];
  for(const id of ids)registerPerson(root.socialGraph,id);
  for(const id of ids.slice(2))setLifeStage(root.socialGraph,id,'adult');
  for(const edge of root.population.kinship||[])
    addFamilyLink(root.socialGraph,edge.fromId,edge.toId,edge.type);
  // Only actual archived kinship endpoints need a historical graph identity.
  // Never register the entire dormant catalog or create a live participant.
  for(const edge of root.dormantKinship?.edges||[]){
    for(const id of [edge.fromId,edge.toId])if(!ids.includes(id)){
      registerPerson(root.socialGraph,id);setLifeStage(root.socialGraph,id,'adult');
    }
    const exists=root.socialGraph.familyLinks.some(e=>e.kind===edge.type&&
      (e.from===edge.fromId&&e.to===edge.toId||edge.type==='sibling'&&e.from===edge.toId&&e.to===edge.fromId));
    if(!exists&&!addFamilyLink(root.socialGraph,edge.fromId,edge.toId,edge.type))
      throw new Error('Cannot preserve dormant kinship in social graph');
  }
  root.socialGraph=restoreSocialGraph(root.socialGraph,ids,null,{now:root.minutes,allowed:residentHistoryIds(root)});
}

/** ID-based peer picker for the later CAS-01.7 HUD.
 * Remote dwellings and nonexistent people cannot become phantom targets.
 */
export function addressedSocialPeers(root,initiator){
  if(!(isIndependentSoloHousehold(root)?independentSocialEnabled(root):root?.population)||!residentIdsForSimulation(root).includes(initiator))return [];
  return residentIdsForSimulation(root).filter(id=>id!==initiator).map(id=>{
    const person=actor(root,id);
    return {id,name:isIndependentSoloHousehold(root)?residentStorageIdentity(root,id)?.firstName||id:legacy(id)?id==='alex'?'Алекс':'Мира':
      root.population.residentsById[id].identity.firstName,
      ready:canMeet(root,initiator,id)&&!root.socialAction&&
        !root.additionalSocial&&!phoneCallEngaged(root,initiator)&&!phoneCallEngaged(root,id)&&
        !person.action&&!actor(root,initiator).action&&
        !pendingActions(root.actionQueues,id).length&&
        !pendingActions(root.actionQueues,initiator).length,
      relationship:relationSummary(root.socialGraph,initiator,id)};
  });
}
export function additionalSocialEngaged(root,id){
  return Boolean(participating(root?.additionalSocial,id));
}
/** Manual request goes through the existing validated persistent FIFO.
 * No queue acknowledgement, social graph mutation, memory or need reward yet.
 */
export function queueAddressedSocial(root,initiator,partner,actionId='talk'){
  if(isIndependentSoloHousehold(root)&&!independentSocialCommand({type:'social',actionId},root))return null;
  if(!canMeet(root,initiator,partner)||!validAction(actionId)||
    !root.actionQueues||dialogueNeedsDecision(root)||
    (root.paused&&!COMMUNICATION_ACTIONS.includes(actionId))||
    (ADDRESSED_BRANCHES.includes(actionId)&&
      !actionAllowed(root,initiator,partner,actionId)))return null;
  const command=ADDRESSED_BRANCHES.includes(actionId)
    ?{type:'branch',targetId:partner,actionId}
    :{type:'social',targetId:partner,actionId};
  const receipt=enqueueAction(root.actionQueues,initiator,command);
  // A new explicit invitation outranks either participant's *automatic*
  // routine. Never cancel manual action, another session or somebody else's job.
  if(receipt)for(const id of [initiator,partner]){
    const person=actor(root,id);
    if(person?.action?.automatic){
      if(person.action.id==='swim')requestPoolExit(root,id,'social-invitation');
      else {person.action=null;person.event='Ожидает социального действия';}
    }
  }
  return receipt;
}
export function queueAddressedShared(root,initiator,partner,mode,choiceId,targetInstanceId=null){
 if(isIndependentSoloHousehold(root)&&!isIndependentIntegratedHousehold(root))return null;
 const shared={mode,choiceId};
 if(paired(shared)){
   const target=resolveActionFurniture(root.world,stationAction(shared),targetInstanceId);
   if(!target)return null;
   shared.targetInstanceId=target.instanceId;
 }
 if(root.paused||dialogueNeedsDecision(root)||!canMeet(root,initiator,partner)||
   !sharedAvailable(root,initiator,partner,shared))return null;
 if(mode==='gift'&&(pendingActions(root.actionQueues,initiator).some(c=>c.type==='shared'&&c.mode==='gift'&&c.choiceId===choiceId)||
   root.additionalSocial?.initiator===initiator&&root.additionalSocial.shared?.mode==='gift'&&root.additionalSocial.shared.choiceId===choiceId))return null;
 const receipt=enqueueAction(root.actionQueues,initiator,{type:'shared',targetId:partner,...shared});
 if(receipt)for(const id of [initiator,partner]){
   const person=actor(root,id);
   if(person.action?.automatic){
     if(person.action.id==='swim')requestPoolExit(root,id,'social-invitation');
     else{person.action=null;person.activitySession=null;person.event='Ожидает совместного действия';}
   }
 }
 return receipt;
}
export function queueAddressedConversation(root,initiator,partner,topicId){
  if(isIndependentSoloHousehold(root)&&!isIndependentIntegratedHousehold(root))return null;
  if(!validTopic(topicId)||(topicId==='sports'&&!sportsConversationReady(root,initiator,partner))||!canMeet(root,initiator,partner)||!root.actionQueues||dialogueNeedsDecision(root))return null;
  const receipt=enqueueAction(root.actionQueues,initiator,{type:'conversation',targetId:partner,topicId});
  if(receipt)for(const id of [initiator,partner]){
    const person=actor(root,id);
    if(person?.action?.automatic){
      if(person.action.id==='swim')requestPoolExit(root,id,'social-invitation');
      else {person.action=null;person.event='Ожидает социального действия';}
    }
  }
  return receipt;
}
/** Shared picker: use canonical graph availability, never enable a physical
 * branch whose paired scene has not been integrated into the CAS renderer. */
export function addressedBranchChoices(root,a,b){
  if(isIndependentSoloHousehold(root)&&!isIndependentIntegratedHousehold(root))return [];
  if(!canMeet(root,a,b))return [];
  return availableSocialActions(root.socialGraph,a,b,root.minutes)
    .filter(x=>ADDRESSED_BRANCHES.includes(x.id)).map(x=>x.id==='romance.intimacy'&&!intimacyBedPlan(root,a,b)?{...x,enabled:false,reason:'Нужна свободная двуспальная кровать'}:x);
}
const allowedBranch=(root,a,b,id)=>availableSocialActions(
  root.socialGraph,a,b,root.minutes).some(x=>x.id===id&&x.enabled);
const actionAllowed=(root,a,b,id)=>(!ADDRESSED_BRANCHES.includes(id)||allowedBranch(root,a,b,id))&&
 (id!=='romance.intimacy'||Boolean(intimacyBedPlan(root,a,b)));
function participantBusy(root,id,host){
  return Boolean(actor(root,id)?.action||phoneCallEngaged(root,id)||host?.transition?.(id)||
    [root.socialAction,root.additionalSocial].some(s=>s&&(s.initiator===id||s.partner===id)));
}

// Family plans and admitted sessions have their own owners. Only an explicit
// pair invitation at the front of a resident's own queue can spend this budget.
export function partnerWaitReason(root,id,task,host=null){
  if(!pairInvitation(task)||pendingActions(root.actionQueues,id)[0]!==task)return null;
  const peer=task.targetId;
  const classic=legacy(id)&&legacy(peer)&&!isIndependentSoloHousehold(root);
  if(classic&&task.type==='branch'&&!allowedBranch(root,id,peer,task.actionId))return null;
  if(classic&&task.type==='shared'){
    if(task.mode==='gift'&&!projectGiftTransfer(root,id,peer,task.choiceId))return null;
    if(paired(task)&&!resolveActionFurniture(root.world,stationAction(task),task.targetInstanceId))return null;
  }
  if(!peer||peer===id||!available(root,id)||!available(root,peer)||!actor(root,id)||!actor(root,peer)||
    !classic&&task.type!=='pool'&&!validCommand(task)||!actionAllowed(root,id,peer,task.actionId)||
    task.sportsMatchId&&sportsWatchOpportunity(root)?.matchId!==task.sportsMatchId||
    !classic&&task.type==='shared'&&!sharedAvailable(root,id,peer,sharedIntent(task))||
    task.type==='conversation'&&task.topicId==='sports'&&!sportsConversationReady(root,id,peer))return null;
  if(participantBusy(root,id,host))return 'suspend';
  const older=pendingActions(root.actionQueues,peer)[0];
  return participantBusy(root,peer,host)||older&&older.seq<task.seq?'busy':null;
}

/** One chronological sweep before admission, even with a third-party active
 * session. The live host commits through its v1 / bound save owner. Headless
 * callers use the same tracked in-memory operation as normal dispatch. */
export function stepPartnerWaits(root,host=null){
  if(!root?.actionQueues||root.paused||dialogueNeedsDecision(root))return true;
  for(const {residentId:id,command} of queueHeads(root.actionQueues)){
    // A previous successful owner transaction can replace every queue object.
    const task=pendingActions(root.actionQueues,id)[0];
    if(!pairInvitation(task)||task.seq!==command.seq)continue;
    const reason=partnerWaitReason(root,id,task,host);
    if(!observePartnerWait(root.actionQueues,id,task,reason,root.minutes))continue;
    if(host){
      if(!host.expire(id,task))return false;
    }else removeQueuedAction(root.actionQueues,id,task.seq);
  }
  return true;
}

const canBegin=(root,id,command)=>{
  if(isIndependentSoloHousehold(root)&&!independentSocialCommand(command,root))return false;
  const peer=command?.targetId;
  if(command?.sportsMatchId&&sportsWatchOpportunity(root)?.matchId!==command.sportsMatchId)return false;
  if(!canMeet(root,id,peer)||root.paused||root.socialAction||
    root.additionalSocial||phoneCallEngaged(root,id)||phoneCallEngaged(root,peer)||
    !validCommand(command)||!available(root,id)||
    !available(root,peer)||!actionAllowed(root,id,peer,command.actionId)||
    (command.type==='shared'&&!sharedAvailable(root,id,peer,sharedIntent(command)))||
    (command.type==='conversation'&&command.topicId==='sports'&&!sportsConversationReady(root,id,peer)))return false;
  // Never hijack another person's manual work/queued action or active routine.
  if(actor(root,id).action||actor(root,peer).action||
    (pendingActions(root.actionQueues,peer)[0]?.seq??Infinity)<command.seq)return false;
  return command.type==='shared'&&paired(command)?Boolean(addressedHobbyPlan(root,id,peer,command)):Boolean(approach(root,id,peer));
};
// The partner's personal dispatcher runs before addressed admission. Yield
// only to a pair that the same native dispatcher could actually start now.
// A missing place at the TV, for instance, is not a reservation on a person.
export function earlierReadyInvitation(root,target,seq){
  return queueHeads(root.actionQueues).some(({residentId,command})=>
    command.seq<seq&&command.targetId===target&&pairInvitation(command)&&
    (command.type==='pool'?canBeginPoolSwim(root,residentId,command):canBegin(root,residentId,command)));
}
function stationFree(root,a,b,target){
 return Object.entries(allActors(root)).every(([id,p])=>id===a||id===b||p.action?.targetInstanceId!==target);
}
function addressedSeatFree(root,a,b,seat){
 return Object.entries(allActors(root)).every(([id,p])=>id===a||id===b||
  p.action?.targetInstanceId!==seat&&p.action?.readingSeatInstanceId!==seat&&p.action?.watchSeatInstanceId!==seat&&
  !pendingActions(root.actionQueues,id).some(c=>c.type==='object'&&c.actionId==='sofa'&&(c.targetInstanceId||'home-sofa-1')===seat));
}
function addressedHobbyPlan(root,a,b,s){
 if(!stationFree(root,a,b,s.targetInstanceId))return null;
 const spotAvailable=(_id,point)=>Object.entries(allActors(root)).every(([id,p])=>id===a||id===b||dist(p.position,point)>=.82);
 if(s.choiceId==='tv'){
   const plan=planSharedTv(root,a,s.targetInstanceId,{partner:b,spotAvailable,seatAvailable:seat=>addressedSeatFree(root,a,b,seat)});
   return plan?{choiceId:'tv',instanceId:plan.tvId,places:plan.places}:null;
 }
 return planPairedHobby(root,a,s.choiceId,s.targetInstanceId,{partner:b,spotAvailable});
}
function validAddressedHobby(root,s){
 return paired(s.shared)&&s.pairPlan?.instanceId===s.shared.targetInstanceId&&s.pairPlan.choiceId===s.shared.choiceId&&
  stationFree(root,s.initiator,s.partner,s.shared.targetInstanceId)&&(s.shared.choiceId==='tv'?
    validSharedTvPlan(root,{tvId:s.pairPlan.instanceId,places:s.pairPlan.places},s.initiator,{partner:s.partner})&&Object.values(s.pairPlan.places).every(p=>!p.seatId||addressedSeatFree(root,s.initiator,s.partner,p.seatId)):
    validPairedHobbyPlan(root,s.pairPlan,s.initiator,{partner:s.partner}));
}
const reachable=(root,a,b,point)=>{
  if(!isWalkable(point.x,point.z,root.world)||
    !findPath(a.position,point,root.world))return false;
  // All other people retain their physical collision discs.
  return Object.entries(allActors(root)).every(([id,p])=>
    id===a.id||id===b.id||dist(p.position,point)>=.72);
};
function approach(root,sourceId,targetId){
  const a=actor(root,sourceId),b=actor(root,targetId);
  if(!a?.position||!b?.position)return null;
  const source={...a.position},target=b.position;
  if(!isWalkable(source.x,source.z,root.world)||
    !isWalkable(target.x,target.z,root.world))return null;
  const unobstructed=Object.entries(allActors(root)).every(([id,p])=>
    id===sourceId||id===targetId||
      dist(p.position,source)>=.72&&dist(p.position,target)>=.72);
  if(unobstructed&&dist(source,target)>=.76&&dist(source,target)<=1.5&&
    isClearLine(source,target,root.world))return source;
  const points=[];
  for(let i=0;i<16;i++){
    const angle=i*Math.PI/8;
    points.push({x:target.x+Math.cos(angle)*1.05,
      z:target.z+Math.sin(angle)*1.05});
  }
  return points.filter(p=>reachable(root,{...a,id:sourceId},{...b,id:targetId},p))
    .sort((p,q)=>dist(source,p)-dist(source,q))[0]||null;
}
/** Called after the normal FIFO/need ticks. A blocked HEAD stays put. */
export function dispatchAddressedSocial(root){
  const independent=isIndependentSoloHousehold(root);
  if(!(independent?independentSocialEnabled(root):root?.population)||root.paused||root.additionalSocial)return false;
  for(const {residentId,command} of queueHeads(root.actionQueues)){
    if(independent?!independentSocialCommand(command,root):!['social','branch','conversation','shared'].includes(command.type)||!isExtra(residentId)&&!isExtra(command.targetId))continue;
    if(!residentAtHome(root,residentId)||!residentAtHome(root,command.targetId))continue;
    if(command.type==='shared'&&command.mode==='gift'&&!inventoryFor(root,residentId).some(item=>item.id===command.choiceId)){
      parkQueuedHead(root.actionQueues,residentId,command.seq,'unavailable-gift',root.minutes);continue;
    }
    if(command.type==='shared'&&paired(command)&&!sharedAvailable(root,residentId,command.targetId,sharedIntent(command))){
      parkQueuedHead(root.actionQueues,residentId,command.seq,'missing-target',root.minutes);continue;
    }
    if(!canBegin(root,residentId,command))continue;
    const plan=command.type==='shared'&&paired(command)?addressedHobbyPlan(root,residentId,command.targetId,command):null;
    if(command.type==='shared'&&paired(command)&&!plan)continue;
    const head=pendingActions(root.actionQueues,residentId);
    if(head[0]?.seq!==command.seq)continue;
    // A follow-up already present on admission is not a new interruption.
    // Keep the high-water mark only if either participant has a queued tail.
    const queuedThrough=Math.max(command.seq,head.at(-1)?.seq??0,
      pendingActions(root.actionQueues,command.targetId).at(-1)?.seq??0);
    root.additionalSocial={schema:ADDRESSED_SOCIAL_SCHEMA,seq:command.seq,
      ...(command.type!=='conversation'&&queuedThrough>command.seq?{queuedThrough}:{}),
      initiator:residentId,partner:command.targetId,actionId:['conversation','shared'].includes(command.type)?'talk':command.actionId,
      phase:'walking',elapsed:0,createdAt:root.minutes,
      ...(command.type==='conversation'?{conversation:createConversation(command.topicId)}:{}),
      ...(command.type==='shared'?{shared:sharedIntent(command)}:{}),...(plan?{pairPlan:plan}:{})};
    if(independent)independentSessionOwners.set(root.additionalSocial,root);
    removeQueuedAction(root.actionQueues,residentId,command.seq);
    actor(root,residentId).event='Идёт к собеседнику';
    actor(root,command.targetId).event='Ожидает разговора';
    return true; // only one shared social lock
  }
  return false;
}
/** Native addressed admission for an agreed optional family plan, after
 * manual FIFO has been offered first. The sequence comes from the same
 * command allocator, then is consumed synchronously, never left queued. */
export function startFamilyAddressedSocial(root){
 if(!(isIndependentIntegratedHousehold(root)?independentSocialEnabled(root):root?.population)||root.additionalSocial||root.socialAction||root.paused||!root.autonomy?.enabled||!root.familyPlans?.plans.length)return false;
 const residents=allActors(root);
 for(const id of residentIdsForSimulation(root)){
  if(!residentAtHome(root,id))continue;
  const options=familySocialOptions(root,id).filter(p=>isIndependentIntegratedHousehold(root)||isExtra(id)||isExtra(p.targetId));
  if(!options.length)continue;
  const choice=proposeAutonomousSocial({graph:root.socialGraph,actorId:id,residents,queues:root.actionQueues,minutes:root.minutes,enabled:true,familyOptions:options});
  if(!choice?.familyPlan||choice.kind!=='talk')continue;
  const peer=choice.targetId;
  let command={type:'social',actionId:'talk',targetId:peer};
  if(choice.action?.type==='shared'){
    const c=choice.action.choiceId;
    if(evaluateLeisure(root,id,c,peer)?.accepted!==true)continue;
    const target=paired(choice.action)?resolveActionFurniture(root.world,stationAction(choice.action)):null;
    if(paired(choice.action)&&!target)continue;
    command={type:'shared',targetId:peer,mode:'leisure',choiceId:c,...(target?{targetInstanceId:target.instanceId}:{})};
  }
  if(!moodActionPolicy(residents[id],command,{automatic:true}).willing||!canBegin(root,id,command))continue;
  const plan=paired(command)?addressedHobbyPlan(root,id,peer,command):null;
  if(paired(command)&&!plan)continue;
  const task=enqueueAction(root.actionQueues,id,command);
  if(!task)continue;
  const head=pendingActions(root.actionQueues,id);
  if(head[0]?.seq!==task.seq)continue;
  removeQueuedAction(root.actionQueues,id,task.seq);
  root.additionalSocial={schema:ADDRESSED_SOCIAL_SCHEMA,seq:task.seq,initiator:id,partner:peer,actionId:'talk',phase:'walking',elapsed:0,createdAt:root.minutes,automatic:true,familyIntent:choice.familyPlan,
    ...(command.type==='shared'?{shared:sharedIntent(command)}:{}),...(plan?{pairPlan:plan}:{})};
  if(isIndependentIntegratedHousehold(root))independentSessionOwners.set(root.additionalSocial,root);
  rememberAutonomyReason(root,id,root.additionalSocial,'family-social');
  residents[id].event='Идёт к собеседнику';residents[peer].event='Ожидает разговора';
  return true;
 }
 return false;
}

// C3b2: discretionary addressed company uses the same planner, FIFO
// allocator and physical executor as LS09. No new social effects or urgency.
// Throttle a failed search in game time (not wall clock); never save retries.
const companyRetry=new WeakMap();
function companyReady(root,id,p){
 const now=root.minutes;
 if(!p||p.action||p.paused||p.autonomy?.enabled===false||
   !Number.isFinite(p.autonomy?.nextAt)||now<p.autonomy.nextAt||
   p.workRecovery?.until>now||pendingWorkIncident(root,id)||
   !available(root,id)||phoneCallEngaged(root,id)||
   pendingActions(root.actionQueues,id).length)return false;
 const hour=now%1440/60;
 if(hour<7||hour>=21||!['energy','hunger','hygiene','bladder'].every(k=>Number.isFinite(p.needs?.[k])&&p.needs[k]>=60))return false;
 const contract=root.careerSystem?.byResident?.[id];
 if(contract){
   const next=nextCareerShift(root.calendar,contract,Math.max(0,now-.001));
   if((next&&next.start-now<120)||(contract.currentShift&&contract.currentShift.start-now<120))return false;
 }
 return !autonomousChoice(createCareContext(p,{residentId:id,minutes:now,paused:root.paused,enabled:root.autonomy.enabled}));
}
function companyCommand(root,id,c){
 if(c.kind!=='talk'||c.familyPlan)return null;
 const peer=c.targetId;
 let command={type:'social',actionId:'talk',targetId:peer};
 if(c.action?.type==='branch'){
   if(!['acquaint.chat','friend.tease','friend.confide'].includes(c.action.actionId)||
     resolveBranchResponse(root.socialGraph,id,peer,c.action.actionId,{recipient:actor(root,peer),minutes:root.minutes})?.accepted!==true)return null;
   command={type:'branch',actionId:c.action.actionId,targetId:peer};
 }else if(c.action?.type==='shared'){
   const choiceId=c.action.choiceId;
   if(evaluateLeisure(root,id,choiceId,peer)?.accepted!==true)return null;
   const target=paired(c.action)?resolveActionFurniture(root.world,stationAction(c.action)):null;
   if(paired(c.action)&&!target)return null;
   command={type:'shared',targetId:peer,mode:'leisure',choiceId,...(target?{targetInstanceId:target.instanceId}:{})};
 }
 if(!canBegin(root,id,command)||!moodActionPolicy(actor(root,id),command,{automatic:true}).willing)return null;
 const plan=paired(command)?addressedHobbyPlan(root,id,peer,command):null;
 if(paired(command)&&!plan)return null;
 return {command,plan};
}
export function startDiscretionaryAddressedSocial(root){
 if(!(isIndependentIntegratedHousehold(root)?independentSocialEnabled(root):root?.population)||root.additionalSocial||root.socialAction||root.paused||!root.autonomy?.enabled||root.phoneCalls?.active||!hasTime(root,{createdAt:0}))return false;
 const now=root.minutes,last=companyRetry.get(root);
 if(Number.isFinite(last)&&now>=last&&now-last<7)return false;
 companyRetry.set(root,now);
 // Do not jump ahead of an incoming manual invitation, even when its route
 // currently cannot be admitted. Existing family dispatch has already run.
 const reserved=new Set(queueHeads(root.actionQueues).filter(({residentId,command})=>residentAtHome(root,residentId)&&residentAtHome(root,command.targetId)&&['social','branch','conversation','shared'].includes(command.type)).flatMap(({residentId,command})=>[residentId,command.targetId]));
 const all=allActors(root),residents=Object.fromEntries(Object.entries(all).filter(([id,p])=>!reserved.has(id)&&companyReady(root,id,p)));
 if(!isIndependentIntegratedHousehold(root)&&!Object.keys(residents).some(isExtra))return false;
 for(const id of Object.keys(residents)){
   let reason=null;const plans=new Map();
   const choice=proposeAutonomousSocial({graph:root.socialGraph,actorId:id,residents,queues:root.actionQueues,minutes:now,enabled:true,
     onReason:x=>{reason=x;},optionalCandidate:c=>{
       if(!canMeet(root,id,c.targetId))return false;
       const plan=companyCommand(root,id,c);if(!plan)return false;plans.set(c.targetId,plan);return true;
     }});
   if(!choice)continue;
   const selected=plans.get(choice.targetId);if(!selected)continue;
   const {command,plan}=selected,peer=choice.targetId;
   const task=enqueueAction(root.actionQueues,id,command);if(!task)continue;
   const head=pendingActions(root.actionQueues,id);if(head[0]?.seq!==task.seq)continue;
   removeQueuedAction(root.actionQueues,id,task.seq);
   root.additionalSocial={schema:ADDRESSED_SOCIAL_SCHEMA,seq:task.seq,initiator:id,partner:peer,
     actionId:command.actionId||'talk',phase:'walking',elapsed:0,createdAt:now,automatic:true,companyIntent:true,
     ...(command.type==='shared'?{shared:sharedIntent(command)}:{}),...(plan?{pairPlan:plan}:{})};
   if(isIndependentIntegratedHousehold(root))independentSessionOwners.set(root.additionalSocial,root);
   rememberAutonomyReason(root,id,root.additionalSocial,reason);
   residents[id].event='Идёт к собеседнику';residents[peer].event='Ожидает разговора';return true;
 }
 return false;
}
function companyIntentLive(root,s){
 if(!root.autonomy?.enabled||s.companyIntent!==true)return false;
 const p=getPair(root.socialGraph,s.initiator,s.partner);
 if(!p||p.communication?.space?.[s.initiator]||p.communication?.space?.[s.partner]||p.communication?.agreement)return false;
 return [s.initiator,s.partner].every(id=>{
   const a=actor(root,id);
   return a&&a.autonomy?.enabled!==false&&['energy','hunger','hygiene','bladder'].every(k=>Number.isFinite(a.needs?.[k])&&a.needs[k]>=48);
 });
}

export function cancelAddressedSocial(root,id=null){
  const session=root?.additionalSocial;
  if(!session||(id!==null&&!participating(session,id)))return false;
  const watching=root.sportsSharedWatch?.active?.pairIds;
  if(Array.isArray(watching)&&watching.length===2&&watching.every(who=>participating(session,who)))root.sportsSharedWatch.active=null;
  root.additionalSocial=null;
  return true;
}
export function restoreAddressedSocial(raw,root){
  if(raw==null)return null;
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||
    Object.keys(raw).some(k=>!['schema','seq','initiator','partner','actionId',
      'phase','elapsed','createdAt','queuedThrough','conversation','shared','pairPlan','consent','physicalPlan','familyPlan','automatic','familyIntent','companyIntent'].includes(k))||
    (raw.automatic!==undefined&&(raw.automatic!==true||(raw.companyIntent===true?raw.familyIntent!==undefined||raw.conversation!==undefined||!['talk','acquaint.chat','friend.tease','friend.confide'].includes(raw.actionId)||raw.shared&&raw.shared.mode!=='leisure':!restoreFamilySocialRef(raw.familyIntent))))||
    (raw.companyIntent!==undefined&&(raw.companyIntent!==true||raw.automatic!==true))||
    (raw.familyIntent!==undefined&&raw.automatic!==true)||
    (raw.familyPlan!==undefined&&!restoreFamilySocialRef(raw.familyPlan))||
    raw.schema!==ADDRESSED_SOCIAL_SCHEMA||
    !Number.isSafeInteger(raw.seq)||raw.seq<1||
    raw.seq>=root.actionQueues?.nextSeq||
    (raw.queuedThrough!==undefined&&(raw.automatic||raw.familyPlan||raw.conversation||
      !Number.isSafeInteger(raw.queuedThrough)||raw.queuedThrough<=raw.seq||
      raw.queuedThrough>=root.actionQueues.nextSeq))||
    !['walking','using'].includes(raw.phase)||
    !Number.isFinite(raw.elapsed)||raw.elapsed<0||
    (raw.shared!==undefined&&(!validShared(raw.shared)||raw.conversation!==undefined||raw.actionId!=='talk'||
      !sharedAvailable(root,raw.initiator,raw.partner,raw.shared)))||
    raw.elapsed>=duration(raw)||
    !Number.isFinite(raw.createdAt)||raw.createdAt<0||
    raw.createdAt>root.minutes||raw.elapsed>root.minutes-raw.createdAt+1e-6||
    !validAction(raw.actionId)||!canMeet(root,raw.initiator,raw.partner)||
    phoneCallEngaged(root,raw.initiator)||phoneCallEngaged(root,raw.partner)||
    root.socialAction||actor(root,raw.initiator).action||
    actor(root,raw.partner).action)return null;
  if(paired(raw.shared)?!validAddressedHobby(root,raw):raw.pairPlan!==undefined)return null;
  const physical=physicalBranch(raw.actionId);
  if(physical){
   if(raw.shared||raw.conversation||raw.phase==='using'&&typeof raw.consent!=='boolean'||raw.consent!==undefined&&typeof raw.consent!=='boolean'||!actionAllowed(root,raw.initiator,raw.partner,raw.actionId))return null;
   if(raw.actionId==='romance.intimacy'&&raw.consent===true){
    if(!validIntimacyPlan(root.world,raw.physicalPlan))return null;
    if(raw.phase==='using'&&![['initiator','actor'],['partner','partner']].every(([id,key])=>dist(actor(root,raw[id]).position,raw.physicalPlan[key])<.25))return null;
   }else if(raw.physicalPlan!==undefined)return null;
  }else if(raw.consent!==undefined||raw.physicalPlan!==undefined)return null;
  if(raw.phase==='using'&&paired(raw.shared)&&![raw.initiator,raw.partner].every(id=>dist(actor(root,id).position,raw.pairPlan.places[id])<.35))return null;
  if(raw.phase==='using'&&!paired(raw.shared)&&!raw.physicalPlan){
    const a=actor(root,raw.initiator),b=actor(root,raw.partner);
    if(dist(a.position,b.position)<.76||dist(a.position,b.position)>1.55||
      !isClearLine(a.position,b.position,root.world))return null;
  }
  const conversation=raw.conversation===undefined?null:restoreConversation(raw.conversation);
  if(raw.conversation!==undefined&&(!conversation||!validTopic(conversation.topic)||raw.actionId!=='talk'||raw.elapsed!==0||raw.phase==='walking'&&conversation.phase!=='opening'))return null;
  return {...raw,...(conversation?{conversation}:{})};
}
function stepTowards(root,id,goal,minutes){
  return advanceExtraPosition(root,id,actor(root,id),goal,minutes);
}

/** Bound an accepted invitation's approach, including a reloaded session.
 * The saved creation time is already canonical. No new save fields, clock,
 * rewards or automatic retry; the existing review tray owns manual recovery.
 */
function deferStalledAddressedSocial(root,s){
  if(s.automatic){cancelAddressedSocial(root);return false;}
  const request=s.shared?{type:'shared',targetId:s.partner,...s.shared}:s.conversation?{type:'conversation',targetId:s.partner,topicId:s.conversation.topic}:
    {type:ADDRESSED_BRANCHES.includes(s.actionId)?'branch':'social',targetId:s.partner,actionId:s.actionId};
  const parked=parkInterruptedAction(root.actionQueues,s.initiator,request,'unreachable-route',root.minutes);
  // A full review tray must not trap both actors forever. Explicitly report
  // the failed request, as for an impossible route; do not overwrite tasks.
  actor(root,s.initiator).event=parked?'Маршрут недоступен; задание отложено':
    'Разговор прерван: список отложенных заданий заполнен';
  actor(root,s.partner).event='Разговор прерван: маршрут недоступен';
  cancelAddressedSocial(root);
  return false;
}
const hasTime=(root,s)=>root.minutes>=s.createdAt&&
  Number.isFinite(root.minutes)&&root.minutes<=10000000;
/** Physical arrival and recipient's fresh response are mandatory before
 * writing ONE canonical graph receipt, pair-specific episode and social need.
 */
export function tickAddressedSocial(root,minutes){
  const s=root?.additionalSocial;
  if(!s||root.paused||!Number.isFinite(minutes)||minutes<=0)return false;
  if(isIndependentSoloHousehold(root)&&!independentSocialStateSupported(root))throw new Error('Unsupported independent social session');
  if(s.automatic&&!(s.companyIntent===true?companyIntentLive(root,s):familyAutoIntentLive(root,s.familyIntent,s.initiator,s.partner))){cancelAddressedSocial(root);return false;}
  if(!hasTime(root,s)||!canMeet(root,s.initiator,s.partner)||
    phoneCallEngaged(root,s.initiator)||phoneCallEngaged(root,s.partner)||
    root.socialAction||actor(root,s.initiator).action||actor(root,s.partner).action||
    (!s.conversation&&[s.initiator,s.partner].some(id=>
      pendingActions(root.actionQueues,id).some(c=>c.seq<=s.seq||c.seq>(s.queuedThrough??s.seq))))||
    !actionAllowed(root,s.initiator,s.partner,s.actionId)||
    (s.shared&&!sharedAvailable(root,s.initiator,s.partner,s.shared))){
    cancelAddressedSocial(root);return false;
  }
  const a=actor(root,s.initiator),b=actor(root,s.partner);
  if(paired(s.shared)){
    if(!validAddressedHobby(root,s)){cancelAddressedSocial(root);return false;}
    if(s.phase==='walking'){
      if(s.shared.sportsMatchId&&sportsWatchOpportunity(root)?.matchId!==s.shared.sportsMatchId){cancelAddressedSocial(root);return false;}
      if(root.minutes-s.createdAt>=RESOURCE_WAIT_MINUTES)return deferStalledAddressedSocial(root,s);
      const ids=[s.initiator,s.partner];
      if(ids.every(id=>dist(actor(root,id).position,s.pairPlan.places[id])<.25)){
        if(evaluateLeisure(root,s.initiator,s.shared.choiceId,s.partner)?.accepted!==true){
          a.event='Совместный досуг не состоялся';b.event='Предложение не принято';cancelAddressedSocial(root);return false;
        }
        s.phase='using';s.elapsed=0;bindFamilySocialSession(root,s);a.event=b.event=LEISURE_CATALOG[s.shared.choiceId].label;return false;
      }
      for(const id of ids)if(dist(actor(root,id).position,s.pairPlan.places[id])>=.25)stepTowards(root,id,s.pairPlan.places[id],minutes);
      return false;
    }
    const tv=s.shared.choiceId==='tv';
    if(!(tv?liveAddressedTv(root):liveAddressedPairedHobby(root))){cancelAddressedSocial(root);return false;}
    const credited=Math.min(minutes,Math.max(0,duration(s)-s.elapsed));
    if(tv){
      if(credited>0)observeAddressedSportsWatch(root,credited,Math.max(0,root.minutes-minutes));
      for(const id of [s.initiator,s.partner]){
        const person=actor(root,id),efficiency=voluntaryMoodEfficiency(person,{type:'shared',mode:'leisure'});
        person.needs.fun=Math.min(100,person.needs.fun+ACTIONS.tv.benefitPerMinute*efficiency*credited);
        if(s.pairPlan.places[id].seatId)person.needs.energy=Math.min(100,person.needs.energy+NEED_DECAY_PER_MINUTE.energy*credited);
        refreshMind(person,root.world);
      }
    }else if(credited>0&&!creditPairedHobbyMinutes(root,[s.initiator,s.partner],s.shared.choiceId,credited)){cancelAddressedSocial(root);return false;}
    s.elapsed+=credited;
    if(s.elapsed<duration(s))return false;
    return settleAddressedSocial(root,s,{type:'leisure.accepted',accepted:true,tag:LEISURE_CATALOG[s.shared.choiceId].tag,
      memories:['leisure.'+s.shared.choiceId,'leisure.'+s.shared.choiceId],label:'Хорошо провели время вместе'});
  }
  if(s.physicalPlan){
    if(!validIntimacyPlan(root.world,s.physicalPlan)){cancelAddressedSocial(root);return false;}
    if(s.phase==='walking'){
      if(root.minutes-s.createdAt>=RESOURCE_WAIT_MINUTES)return deferStalledAddressedSocial(root,s);
      const places=[[s.initiator,s.physicalPlan.actor],[s.partner,s.physicalPlan.partner]];
      if(places.every(([id,p])=>dist(actor(root,id).position,p)<.18)){s.phase='using';s.elapsed=0;return false;}
      for(const [id,p] of places)if(dist(actor(root,id).position,p)>=.18)stepTowards(root,id,p,minutes);
      return false;
    }
    if(dist(a.position,s.physicalPlan.actor)>.25||dist(b.position,s.physicalPlan.partner)>.25){cancelAddressedSocial(root);return false;}
  }
  if(s.phase==='walking'){
    if(root.minutes-s.createdAt>=RESOURCE_WAIT_MINUTES)
      return deferStalledAddressedSocial(root,s);
    const goal=approach(root,s.initiator,s.partner);
    if(!goal){cancelAddressedSocial(root);return false;}
    if(dist(a.position,b.position)>=.76&&dist(a.position,b.position)<=1.5&&
      isClearLine(a.position,b.position,root.world)){
      if(physicalBranch(s.actionId)){
        const reply=resolveBranchResponse(root.socialGraph,s.initiator,s.partner,s.actionId,{recipient:b,minutes:root.minutes});
        if(!reply){cancelAddressedSocial(root);return false;}
        s.consent=reply.accepted===true;
        if(s.consent&&s.actionId==='romance.intimacy'){
          const plan=intimacyBedPlan(root,s.initiator,s.partner);if(!plan){cancelAddressedSocial(root);return false;}
          s.physicalPlan=plan;s.createdAt=root.minutes;return false;
        }
      }
      s.phase='using';s.elapsed=0;if(!isIndependentSoloHousehold(root)||isIndependentIntegratedHousehold(root))bindFamilySocialSession(root,s);
      a.event='Общается';b.event='Слушает собеседника';
      return false; // no benefit in the arrival tick
    }
    if(!stepTowards(root,s.initiator,goal,minutes)){
      // Geometry or another actor can change between ticks; do not teleport.
      cancelAddressedSocial(root);
    }
    return false;
  }
  if(!s.physicalPlan&&(dist(a.position,b.position)<.76||dist(a.position,b.position)>1.55||
    !isWalkable(a.position.x,a.position.z,root.world)||
    !isWalkable(b.position.x,b.position.z,root.world)||
    !isClearLine(a.position,b.position,root.world))){
    cancelAddressedSocial(root);return false;
  }
  if(s.conversation)return false; // shared explicit-choice gate; no automatic receipt
  s.elapsed+=minutes;
  if(s.elapsed<duration(s))return false;
  let outcome=null;
  if(s.shared){
    if(s.shared.mode==='gift'){
      const item=inventoryFor(root,s.initiator).find(x=>x.id===s.shared.choiceId);
      const response=evaluateGift(root,s.initiator,item,s.partner);
      if(response){
        const inventory=response.accepted?projectGiftTransfer(root,s.initiator,s.partner,item.id):null;
        if(!response.accepted||inventory)outcome={type:response.accepted?'gift.accepted':'gift.refused',accepted:response.accepted,
          inventory,tag:GIFT_CATALOG[item.type].tag,memories:response.accepted?['gift.given',response.liked?'gift.liked':'gift.neutral']:['gift.rejected','gift.refused'],
          label:response.accepted?(response.liked?'Подарок очень понравился!':'Подарок принят'):'От подарка отказались'};
      }
    }else{
      const response=evaluateLeisure(root,s.initiator,'games',s.partner);
      if(response)outcome={type:response.accepted?'leisure.accepted':'leisure.refused',accepted:response.accepted,
        tag:LEISURE_CATALOG.games.tag,memories:[response.accepted?'leisure.games':'leisure.refused',response.accepted?'leisure.games':'leisure.refused'],
        fun:response.accepted?12:0,label:response.accepted?'Хорошо провели время вместе':'Сегодня не получилось отдохнуть вместе'};
    }
  }else if(physicalBranch(s.actionId)){
    outcome={accepted:s.consent===true,type:s.actionId+(s.consent===true?'':'.refused'),label:s.consent===true?'Провели время вместе':'Приглашение не принято'};
  }else if(ADDRESSED_BRANCHES.includes(s.actionId)){
    outcome=resolveBranchResponse(root.socialGraph,s.initiator,s.partner,s.actionId,
      {recipient:b,minutes:root.minutes});
  }else{
    const response=evaluateSocialReaction({kind:'conversation',recipient:b,
      view:getDirectedView(root.socialGraph,s.partner,s.initiator),
      minutes:root.minutes,tone:s.actionId==='argue'?'harsh':'warm',
      weight:s.actionId==='argue'?-4:3});
    if(response?.accepted)outcome={type:s.actionId,accepted:true,reaction:response};
  }
  return settleAddressedSocial(root,s,outcome);
}
// Aquatic leisure owns its two linked swim actions. Never clear or settle
// a third party's land session when posting this one graph receipt.
export const waterHost={settleWaterLeisure,removeQueuedAction};
function settleWaterLeisure(root,owner,partner,runId){
 const before=biographyPairBefore(root,owner,partner);
 const receipt=applySocialEvent(root.socialGraph,{actorId:owner,targetId:partner,
  type:'leisure.accepted',at:root.minutes,token:'pool:'+runId});
 if(!receipt)return false;
 recordBiographySocial(root,receipt,before);
 recordSocialTaskOutcome(root,receipt);
 creditCompletedSocialNeed(allActors(root),receipt);
 return true;
}
function settleAddressedSocial(root,s,outcome,dialogueTurns=null){
  const a=actor(root,s.initiator),b=actor(root,s.partner);
  const beforeBiography=biographyPairBefore(root,s.initiator,s.partner);
  const spoken=outcome&&(s.shared?sharedDialogueReply(outcome.type,b,{liked:outcome.memories?.[1]==='gift.liked'}):ADDRESSED_BRANCHES.includes(s.actionId)?branchDialogueReply(root.socialGraph,s.initiator,s.partner,s.actionId,outcome,{recipient:b,minutes:root.minutes}):!s.conversation?briefDialogueReply(s.actionId,b,outcome.reaction):null);
  const receipt=outcome&&applySocialEvent(root.socialGraph,{
    actorId:s.initiator,targetId:s.partner,type:outcome.type,at:root.minutes,
    token:'cas-social:'+s.seq,
    ...(dialogueTurns?{dialogueActs:dialogueTurns.map(t=>dialogueSemanticId(t.id))}:{})
  });
  if(!isIndependentSoloHousehold(root)||isIndependentIntegratedHousehold(root))settleFamilySocialSession(root,s,receipt);
  if(receipt){
    if(outcome.inventory)root.inventory=outcome.inventory;
    if(outcome.accepted&&outcome.tag)learnSocialPreference(root.socialGraph,receipt,s.initiator,s.partner,b.personality,outcome.tag);
    if(outcome.fun)for(const person of [a,b])person.needs.fun=Math.min(100,person.needs.fun+outcome.fun*voluntaryMoodEfficiency(person,{type:'shared',mode:'leisure'}));
    if(dialogueTurns){settleReputationReports(root.socialGraph,receipt,dialogueTurns);recordAchievementDisclosures(root,receipt,dialogueTurns);}
    recordBiographySocial(root,receipt,beforeBiography);
    recordSocialTaskOutcome(root,receipt);
    creditCompletedSocialNeed(allActors(root),receipt);
    if(dialogueTurns&&conversationHasSports({turns:dialogueTurns}))recordSportsDiscussion(root,s.initiator,s.partner);
    if(s.conversation)for(const turn of dialogueTurns??conversationSemanticTurns(s.conversation)){
      const semantic=dialogueSemanticId(turn.id),tag=CONVERSATION_DISCOVERY_TAGS[semantic];
      if(turn.accepted&&tag)learnSocialPreference(root.socialGraph,receipt,s.initiator,s.partner,b.personality,tag);
      if(cueFromAnswer(semantic,turn.accepted))learnSocialCue(root.socialGraph,receipt,s.initiator,s.partner,semantic,turn.accepted);
    }
    for(const [id,person] of [[s.initiator,a],[s.partner,b]]){
      const memory={id:outcome.memories?.[id===s.initiator?0:1]??(outcome.type.startsWith('sports.')?'sports.chat':outcome.accepted?
        (s.actionId==='argue'||outcome.type==='conversation.argue')?(id===s.initiator?'regret':'hurt'):'talk':
        'hurt'),at:root.minutes,fulfilled:false};
      if(!COMMUNICATION_ACTIONS.includes(s.actionId)&&Array.isArray(person.mind?.memories)){
        person.mind.memories.push(memory);
        person.mind.memories=person.mind.memories.slice(-12);
        feelMemory(person,memory);
      }
      refreshMind(person,root.world);
      person.autonomy.nextAt=Math.max(person.autonomy.nextAt||0,root.minutes+15);
      person.event=(id===s.partner?spoken:null)||outcome.label||(outcome.accepted?'Состоялось общение':'Собеседник отказался');
    }
  }
  root.additionalSocial=null;
  return Boolean(receipt);
}

/** The addressed physical adapter commits through its existing canonical receipt path. */
export function finishAddressedConversation(root){
  const s=root?.additionalSocial;
  if(root?.paused||s?.phase!=='using'||!s.conversation||!canMeet(root,s.initiator,s.partner))return null;
  const a=actor(root,s.initiator),b=actor(root,s.partner);
  if(a.action||b.action||root.socialAction||!isWalkable(a.position.x,a.position.z,root.world)||
    !isWalkable(b.position.x,b.position.z,root.world)||dist(a.position,b.position)<.76||
    dist(a.position,b.position)>1.55||!isClearLine(a.position,b.position,root.world))return null;
  if(!s.conversation.turns.length)return null;
  const {turns,outcome}=conversationCreditOutcome(root,s);
  if(outcome.repeated){root.additionalSocial=null;return outcome;}
  const type=conversationIsSportsOnly({turns})?(outcome.kind==='talk'?'sports.discuss':'sports.disagree'):'conversation.'+outcome.kind;
  return settleAddressedSocial(root,s,{type,accepted:true},turns)?outcome:null;
}

/** Rebind only an ordinary, already saved native addressed rendezvous.
 * Never infer consent, reconstruct a complex family/hobby session or grant
 * a graph receipt during restoration. The caller checks exact readback. */
export function restoreIndependentOrdinarySocial(root,raw){
 if(!isIndependentIntegratedHousehold(root)||!independentSocialEnabled(root)||
    root.additionalSocial||raw?.automatic||raw?.shared||raw?.conversation||
    raw?.familyPlan||raw?.familyIntent||raw?.physicalPlan||
    !['talk','argue'].includes(raw?.actionId))return false;
 const queues=root.actionQueues;
 if([...Object.values(queues.byResident),...Object.values(queues.blockedByResident)]
    .some(rows=>rows.some(row=>row.seq===raw.seq)))return false;
 const session=restoreAddressedSocial(raw,root);
 if(!session)return false;
 independentSessionOwners.set(session,root);
 root.additionalSocial=session;
 if(independentSocialStateSupported(root))return true;
 root.additionalSocial=null;return false;
}


/** Restore already admitted native manual addressed sessions. Never replay
 * an invitation or infer consent. Automatic/family sessions need their own
 * saved-intent binding; legacy root.socialAction remains a distinct gate. */
export function restoreIndependentManualSocial(root,raw){
 if(!isIndependentIntegratedHousehold(root)||!independentSocialEnabled(root)||
    root.additionalSocial||raw?.automatic||raw?.familyIntent||raw?.familyPlan||raw?.companyIntent)return false;
 const queues=root.actionQueues;
 if([...Object.values(queues.byResident),...Object.values(queues.blockedByResident)]
    .some(rows=>rows.some(row=>row.seq===raw?.seq)))return false;
 if(Object.values(root.socialGraph?.pairs||{}).some(p=>p.events?.some(e=>e.token==='cas-social:'+raw?.seq)))return false;
 const session=restoreAddressedSocial(raw,root);
 if(!session)return false;
 independentSessionOwners.set(session,root);
 root.additionalSocial=session;
 if(independentSocialStateSupported(root))return true;
 root.additionalSocial=null;return false;
}

/** Restore a native integrated addressed session without starting a new intent,
 * consuming another FIFO sequence, synthesizing consent or replaying effects.
 * The active automatic/family authorization and the saved binding are checked
 * against their existing owners; strict checkpoint roundtrip follows. */
export function restoreIndependentSavedSocial(root,raw){
 if(!isIndependentIntegratedHousehold(root)||!independentSocialEnabled(root)||root.additionalSocial)return false;
 const queues=root.actionQueues;
 if([...Object.values(queues.byResident),...Object.values(queues.blockedByResident)]
    .some(rows=>rows.some(row=>row.seq===raw?.seq)))return false;
 if(Object.values(root.socialGraph?.pairs||{}).some(p=>p.events?.some(e=>e.token==='cas-social:'+raw?.seq)))return false;
 const session=restoreAddressedSocial(raw,root);
 if(!session||!savedFamilySocialBindingValid(root,session))return false;
 if(session.automatic){
  if(session.companyIntent===true){if(!companyIntentLive(root,session))return false;}
  else if(Object.keys(session.familyIntent||{}).length!==2||
    !familyAutoIntentLive(root,session.familyIntent,session.initiator,session.partner))return false;
 }
 independentSessionOwners.set(session,root);
 root.additionalSocial=session;
 if(independentSocialStateSupported(root))return true;
 root.additionalSocial=null;return false;
}
