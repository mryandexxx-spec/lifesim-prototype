/** Блин’С — typed, persistent action queues for any resident identity.
 * Renderer-agnostic: commands only identify intent; execution happens in an
 * adapter after both participants and scene resources become available.
 */
import {validPersonId} from './social-graph.js';
import {ACTIONS} from './simulation.js';
import {CONVERSATION_TOPICS} from './conversation-engine.js';
import {GIFT_CATALOG,LEISURE_CATALOG} from './gifts-leisure.js';
import {BRANCH_ACTIONS} from './social-graph.js';
import {validFurnitureInstanceId} from './furniture-catalog.js';
import {getActivityDefinition} from './activity-registry.js';
import {getHobbyContent} from './hobby-content.js';
import {HOBBY_ACTIVITIES,HOBBY_CONTENT} from './hobby-reading.js';
import {kitchenRecipe,KITCHEN_RECIPES} from './kitchen.js';
import {insideLot} from './lot-surface.js';
import {validPoolId} from './pool-topology.js';
import {validPoolFixtureId} from './pool-equipment.js';
import {validOutdoorId} from './outdoor-catalog.js';
import {grillRecipe} from './grill-catalog.js';

// Ephemeral per-resident mutation witness; never serialized or retained beyond
// the actual queue object. Every native in-place edit marks the affected owner.
const queueMutations=new WeakMap();
export function queueMutationRevision(queues,residentId){
 return queueMutations.get(queues)?.get(residentId)||0;
}
function markQueueMutation(queues,residentId){
 let revisions=queueMutations.get(queues);
 if(!revisions){revisions=new Map();queueMutations.set(queues,revisions);}
 revisions.set(residentId,queueMutationRevision(queues,residentId)+1);
}
export const ACTION_QUEUE_SCHEMA=1;
export const MAX_ACTION_QUEUE=12;
export const MAX_BLOCKED_QUEUE=12;
export const BLOCKED_REASONS=Object.freeze(['missing-target','unreachable-route','invalid-destination','unavailable-gift','resource-busy']);
export const ACTION_QUEUE_TYPES=Object.freeze(['object','social','conversation','branch','shared','activity','move','outdoor','garden','pool','grill']);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const count=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000000;
const known=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const pair=(id,targetId)=>validPersonId(id)&&validPersonId(targetId)&&id!==targetId;
export const PARTNER_WAIT_MINUTES=10;
export const pairInvitation=task=>task?.type==='pool'&&task.actionId==='chat'||['social','conversation','branch','shared'].includes(task?.type);
function restoredWait(id,task,wait){
  if(!pairInvitation(task)||!record(wait)||Object.keys(wait).length!==4||
    wait.owner!==id||wait.seq!==task.seq||!Number.isFinite(wait.left)||
    wait.left<0||wait.left>PARTNER_WAIT_MINUTES||
    !(wait.since===null||Number.isFinite(wait.since)&&wait.since>=0&&wait.since<=1e7))return null;
  return {owner:id,seq:task.seq,left:wait.left,since:wait.since};
}

/** Observe only the exact pending head. No mutation on ordinary running ticks.
 * A null start is a suspended budget while the sender is occupied. Removal
 * belongs to the caller's existing queue transaction, never to the clock. */
export function observePartnerWait(queues,id,task,reason,now){
  if(!pairInvitation(task)||queues?.byResident?.[id]?.[0]!==task||
    !Number.isFinite(now)||now<0||now>1e7)return false;
  const prior=task.partnerWait;
  const wait=restoredWait(id,task,prior);
  const started=wait?.since!=null&&wait.since<=now;
  const left=started?Math.max(0,wait.left-(now-wait.since)):wait?.left??PARTNER_WAIT_MINUTES;
  if(reason==='busy'){
    if(left<=1e-8)return true;
    if(started)return false;
    task.partnerWait={owner:id,seq:task.seq,left,since:now};
  }else if(reason==='suspend'&&wait){
    if(wait.since===null)return false;
    task.partnerWait={owner:id,seq:task.seq,left,since:null};
  }else{
    if(!prior)return false;
    delete task.partnerWait;
  }
  markQueueMutation(queues,id);
  return false;
}

export function sanitizeQueueCommand(id,raw,persons){
  if(!record(raw)||!Array.isArray(persons)||!persons.includes(id))return null;
  const type=raw.type;
  if(!ACTION_QUEUE_TYPES.includes(type))return null;
  if(type==='grill')return validOutdoorId(raw.instanceId)&&grillRecipe(raw.recipeId)
    ?{type:'grill',instanceId:raw.instanceId,recipeId:raw.recipeId}:null;
  if(type==='outdoor')return validOutdoorId(raw.instanceId)
    ?{type:'outdoor',instanceId:raw.instanceId}:null;
  if(type==='garden')return validOutdoorId(raw.instanceId)&&
    ['water','admire','inspect','harvest','replant','talk'].includes(raw.actionId)
    ?{type:'garden',instanceId:raw.instanceId,actionId:raw.actionId}:null;
  if(type==='pool'){
    if(!validPoolId(raw.poolId)||!['swim','jump','train','float','rest','chat'].includes(raw.actionId)||
      (raw.actionId==='chat'?(!pair(id,raw.targetId)||!persons.includes(raw.targetId)):raw.targetId!==undefined)||
      (raw.fixtureId!==undefined&&!['swim','jump'].includes(raw.actionId))||
      (raw.fixtureId!==undefined&&!validPoolFixtureId(raw.fixtureId))||
      (raw.actionId==='jump'&&!raw.fixtureId))return null;
    return {type:'pool',poolId:raw.poolId,actionId:raw.actionId,
      ...(raw.fixtureId?{fixtureId:raw.fixtureId}:{}),
      ...(raw.actionId==='chat'?{targetId:raw.targetId}:{}),
      ...(Number.isFinite(raw.queuedAt)&&raw.queuedAt>=0&&raw.queuedAt<=10000000
        ?{queuedAt:raw.queuedAt}:{})};
  }
  if(type==='move'){
    if(!insideLot(raw.x,raw.z))return null;
    const x=Math.round(raw.x*20)/20,z=Math.round(raw.z*20)/20;
    return insideLot(x,z)?{type:'move',x,z}:null;
  }
  if(type==='object'&&raw.actionId!=='swim'&&known(ACTIONS,raw.actionId)){
    // Optional v1 queue intent: fridge chooses a table when action starts.
    if(raw.autoTable!==undefined&&
      (raw.actionId!=='dining'||raw.autoTable!==true||raw.targetInstanceId!==undefined))
      return null;
    if(raw.autoTable===true){
      if(raw.recipeId!==undefined&&!kitchenRecipe(raw.recipeId))return null;
      return {type,actionId:'dining',autoTable:true,
        ...(raw.recipeId?{recipeId:raw.recipeId}:{})};
    }
    if(raw.targetInstanceId!==undefined&&!validFurnitureInstanceId(raw.targetInstanceId))
      return null;
    if(raw.actionId==='cook'){
      if(!Object.hasOwn(KITCHEN_RECIPES,raw.recipeId)||!raw.targetInstanceId)return null;
      return {type,actionId:'cook',targetInstanceId:raw.targetInstanceId,recipeId:raw.recipeId};
    }
    if(raw.actionId==='dining'&&raw.recipeId!==undefined){
      if(!kitchenRecipe(raw.recipeId))return null;
      return {type,actionId:'dining',recipeId:raw.recipeId,
        ...(raw.targetInstanceId?{targetInstanceId:raw.targetInstanceId}:{})};
    }
    // Whitelist one manual variation; other object tasks reject forged flags.
    if(raw.recipeId!==undefined||
      (raw.mirrorPractice!==undefined&&
        (raw.actionId!=='mirror'||raw.mirrorPractice!==true))||
      (raw.tvTalk!==undefined&&
        (raw.actionId!=='tv'||raw.tvTalk!==true))||
      (raw.showerSinging!==undefined&&
        (raw.actionId!=='shower'||raw.showerSinging!==true)))return null;
    return {type,actionId:raw.actionId,
      ...(raw.targetInstanceId?{targetInstanceId:raw.targetInstanceId}:{}),
      ...(raw.mirrorPractice===true?{mirrorPractice:true}:{}),
      ...(raw.tvTalk===true?{tvTalk:true}:{}),
      ...(raw.showerSinging===true?{showerSinging:true}:{})};
  }
  // Solo physical hobby queue commands do not have a social target.
  if(type==='activity'){
    const definition=getActivityDefinition(HOBBY_ACTIVITIES,raw.activityId);
    const content=getHobbyContent(HOBBY_CONTENT,raw.contentId);
    if(!definition||definition.source!=='item'||definition.participation!=='solo'||
      !validFurnitureInstanceId(raw.targetInstanceId)||
      (definition.contentKind&&(content?.kind!==definition.contentKind)))return null;
    if(raw.inventoryItemId!==undefined&&(
      definition.id!=='hobby.read.fiction'||
      typeof raw.inventoryItemId!=='string'||
      !/^[am][0-9]{1,8}$/.test(raw.inventoryItemId)))return null;
    const marketIntent=raw.paintMode!==undefined||raw.paintExpectedPrice!==undefined;
    if(marketIntent&&(definition.id!=='hobby.paint.picture'||
      !['practice','speculative','commission'].includes(raw.paintMode)||
      !Number.isSafeInteger(raw.paintExpectedPrice)||raw.paintExpectedPrice<0||
      raw.paintExpectedPrice>1000000||
      (raw.paintMode==='practice'?raw.paintExpectedPrice!==0:raw.paintExpectedPrice===0)))return null;
    return {type,activityId:definition.id,targetInstanceId:raw.targetInstanceId,
      contentId:content?.id||null,
      ...(marketIntent?{paintMode:raw.paintMode,paintExpectedPrice:raw.paintExpectedPrice}:{}),
      ...(raw.inventoryItemId?{inventoryItemId:raw.inventoryItemId}:{})};
  }
  if(type==='object'||!pair(id,raw.targetId)||!persons.includes(raw.targetId))return null;
  const targetId=raw.targetId;
  if(type==='social'&&['talk','argue'].includes(raw.actionId))
    return {type,targetId,actionId:raw.actionId};
  if(type==='conversation'&&known(CONVERSATION_TOPICS,raw.topicId))
    return {type,targetId,topicId:raw.topicId};
  if(type==='branch'&&known(BRANCH_ACTIONS,raw.actionId))
    return {type,targetId,actionId:raw.actionId};
  if(type==='shared'&&raw.mode==='gift'&&
    typeof raw.choiceId==='string'&&/^[a-z][0-9]{1,8}$/.test(raw.choiceId))
    return {type,targetId,mode:'gift',choiceId:raw.choiceId};
  if(type==='shared'&&raw.mode==='leisure'&&known(LEISURE_CATALOG,raw.choiceId)){
    if(raw.choiceId==='tv'){
      if(raw.targetInstanceId!==undefined&&!validFurnitureInstanceId(raw.targetInstanceId))
        return null;
      if(raw.sportsMatchId!==undefined&&(
        typeof raw.sportsMatchId!=='string'||
        !/^(?:[a-z0-9-]+:)?\d+-\d+-\d+$/.test(raw.sportsMatchId)))return null;
      return {type,targetId,mode:'leisure',choiceId:'tv',
        targetInstanceId:raw.targetInstanceId||'home-tv-1',
        ...(raw.sportsMatchId?{sportsMatchId:raw.sportsMatchId}:{})};
    }
    if(['books','music'].includes(raw.choiceId)){
      if(raw.targetInstanceId!==undefined&&(
        !validFurnitureInstanceId(raw.targetInstanceId)||
        !(raw.choiceId==='books'?/^shop-bookcase-[0-9]+$/:/^shop-music-[0-9]+$/)
          .test(raw.targetInstanceId)))return null;
      return {type,targetId,mode:'leisure',choiceId:raw.choiceId,
        ...(raw.targetInstanceId?{targetInstanceId:raw.targetInstanceId}:{})};
    }
    if(raw.targetInstanceId!==undefined)return null;
    return {type,targetId,mode:'leisure',choiceId:raw.choiceId};
  }
  return null;
}
export function newActionQueues(personIds=[]){
  if(!Array.isArray(personIds)||personIds.some(id=>!validPersonId(id))||
    new Set(personIds).size!==personIds.length)throw new TypeError('Invalid queue residents');
  const byResident={},blockedByResident={};
  for(const id of personIds){
    Object.defineProperty(byResident,id,
      {value:[],writable:true,configurable:true,enumerable:true});
    Object.defineProperty(blockedByResident,id,
      {value:[],writable:true,configurable:true,enumerable:true});
  }
  return {schema:ACTION_QUEUE_SCHEMA,nextSeq:1,byResident,blockedByResident};
}
export function restoreActionQueues(raw,personIds=[]){
  const q=newActionQueues(personIds);
  if(!record(raw)||raw.schema!==ACTION_QUEUE_SCHEMA||!record(raw.byResident))return q;
  const seen=new Set();
  let largest=0;
  for(const id of personIds){
    if(!Array.isArray(raw.byResident[id]))continue;
    for(const item of raw.byResident[id]){
      if(q.byResident[id].length>=MAX_ACTION_QUEUE)break;
      const sanitized=sanitizeQueueCommand(id,item,personIds);
      if(!count(item?.seq)||seen.has(item.seq)||!sanitized)continue;
      seen.add(item.seq);largest=Math.max(largest,item.seq);
      q.byResident[id].push({seq:item.seq,...sanitized});
    }
    q.byResident[id].sort((a,b)=>a.seq-b.seq);
    const head=q.byResident[id][0],first=raw.byResident[id][0];
    if(head&&first?.seq===head.seq&&first.partnerWait){
      const wait=restoredWait(id,head,first.partnerWait);
      if(wait)head.partnerWait=wait;
    }
  }
  // Optional schema-1 extension: retired-but-recoverable commands remain in
  // the user's saved plan, outside active FIFO. Legacy saves simply have none.
  for(const id of personIds){
    if(!Array.isArray(raw.blockedByResident?.[id]))continue;
    for(const item of raw.blockedByResident[id]){
      if(q.blockedByResident[id].length>=MAX_BLOCKED_QUEUE)break;
      const command=sanitizeQueueCommand(id,item,personIds);
      if(!count(item?.seq)||seen.has(item.seq)||!command||
        !BLOCKED_REASONS.includes(item.blockedReason))continue;
      seen.add(item.seq);largest=Math.max(largest,item.seq);
      q.blockedByResident[id].push({
        seq:item.seq,...command,blockedReason:item.blockedReason,
        blockedAt:Number.isFinite(item.blockedAt)&&item.blockedAt>=0
          ?Math.min(item.blockedAt,1000000000):0
      });
    }
    q.blockedByResident[id].sort((a,b)=>a.seq-b.seq);
  }
  if(count(raw.nextSeq)&&raw.nextSeq>largest)q.nextSeq=raw.nextSeq;
  else q.nextSeq=largest+1;
  return q;
}
export function pendingActions(queues,residentId){
  return Object.hasOwn(queues?.byResident||{},residentId)
    ?queues.byResident[residentId]:[];
}
export function blockedActions(queues,residentId){
  return Object.hasOwn(queues?.blockedByResident||{},residentId)
    ?queues.blockedByResident[residentId]:[];
}
/** A persistently impossible HEAD cannot monopolize subsequent manual plans.
 * Keep its original command, sequence and human-readable reason in a saved
 * review tray. Never touch currently running actions or another resident.
 */
export function parkQueuedHead(queues,residentId,seq,reason,at=0){
  const active=pendingActions(queues,residentId),parked=blockedActions(queues,residentId);
  if(!count(seq)||!BLOCKED_REASONS.includes(reason)||
    !Array.isArray(active)||!Array.isArray(parked)||
    !active.length||active[0].seq!==seq||active[0].type==='travel'||parked.length>=MAX_BLOCKED_QUEUE)return false;
  markQueueMutation(queues,residentId);
  const task=active.shift();
  delete task.partnerWait;
  parked.push({...task,blockedReason:reason,
    blockedAt:Number.isFinite(at)&&at>=0?Math.min(at,1000000000):0});
  if(queues.schema===2)parked.sort((a,b)=>a.seq-b.seq);
  return true;
}
/** Rescue of an already accepted active manual invitation when its future
 * FIFO is full. This keeps the plan in the saved review tray and releases the
 * shared social lock without erasing or jumping ahead of existing entries.
 */
export function parkInterruptedAction(queues,residentId,request,reason,at=0){
  const parked=blockedActions(queues,residentId),persons=Object.keys(queues?.byResident||{});
  if(!Array.isArray(parked)||parked.length>=MAX_BLOCKED_QUEUE||
    !count(queues?.nextSeq)||queues.schema===2&&queues.nextSeq>=1000000000||!BLOCKED_REASONS.includes(reason))return null;
  const command=sanitizeQueueCommand(residentId,request,persons);
  if(!command)return null;
  const task={seq:queues.nextSeq++,...command,blockedReason:reason,
    blockedAt:Number.isFinite(at)&&at>=0?Math.min(at,1000000000):0};
  markQueueMutation(queues,residentId);
  parked.push(task);
  return task;
}
/** Explicit user retry only: re-enter at FIFO tail with a fresh unique seq. */
export function retryBlockedAction(queues,residentId,seq,at=0){
  const parked=blockedActions(queues,residentId),active=pendingActions(queues,residentId);
  if(!count(seq)||!Array.isArray(parked)||!Array.isArray(active)||
    active.length>=MAX_ACTION_QUEUE||!count(queues?.nextSeq)||queues.schema===2&&queues.nextSeq>=1000000000)return null;
  const index=parked.findIndex(task=>task.seq===seq);
  if(index<0)return null;
  const command=sanitizeQueueCommand(residentId,parked[index],
    Object.keys(queues.byResident));
  if(!command)return null;
  if(command.type==='pool')command.queuedAt=Number.isFinite(at)&&at>=0?at:0;
  const task={seq:queues.nextSeq++,...command};
  markQueueMutation(queues,residentId);
  active.push(task);parked.splice(index,1);
  return task;
}
export function removeBlockedAction(queues,residentId,seq){
  const items=blockedActions(queues,residentId);
  if(!count(seq)||!Array.isArray(items))return false;
  const index=items.findIndex(task=>task.seq===seq);
  if(index<0)return false;
  markQueueMutation(queues,residentId);
  items.splice(index,1);return true;
}
export function enqueueAction(queues,residentId,request){
  if(!record(queues)||!count(queues.nextSeq)||queues.schema===2&&queues.nextSeq>=1000000000||
    !Object.hasOwn(queues.byResident||{},residentId))return null;
  const persons=Object.keys(queues.byResident);
  const task=sanitizeQueueCommand(residentId,request,persons);
  if(!task||pendingActions(queues,residentId).length>=MAX_ACTION_QUEUE)return null;
  const result={seq:queues.nextSeq++,...task};
  markQueueMutation(queues,residentId);
  queues.byResident[residentId].push(result);
  return result;
}
export function removeQueuedAction(queues,residentId,seq){
  if(!count(seq)||!Object.hasOwn(queues?.byResident||{},residentId))return false;
  const items=queues.byResident[residentId],index=items.findIndex(x=>x.seq===seq);
  if(index<0||items[index].type==='travel')return false;
  markQueueMutation(queues,residentId);
  items.splice(index,1);return true;
}
export function queueHeads(queues){
  if(!record(queues?.byResident))return [];
  return Object.entries(queues.byResident).filter(([,v])=>Array.isArray(v)&&v.length)
    .map(([residentId,items])=>({residentId,command:items[0]}))
    .sort((a,b)=>a.command.seq-b.command.seq);
}
/** Explicitly acknowledged dispatch: never remove a pending task until
 * execution accepts it, or the same resident explicitly refuses OPTIONAL
 * work at the dispatch boundary. A refusal is not an action-completion event,
 * and a later queue entry must wait for a later dispatch pass (strict FIFO).
 */
export function dispatchActionQueues(queues,{canStart,start,beforeStart,onRefused}={}){
  if(typeof canStart!=='function'||typeof start!=='function')return [];
  const started=[];
  for(const {residentId,command} of queueHeads(queues)){
    // Travel refs are consumed only by the atomic group admission.
    if(command.type==='travel')continue;
    if(!canStart(residentId,command))continue;
    // Keep the "resource busy" retry semantics separate from an actual
    // initiator refusal, evaluated only when the head could start.
    const refusal=typeof beforeStart==='function'
      ?beforeStart(residentId,command):null;
    if(typeof refusal==='string'&&refusal.length>0){
      const current=pendingActions(queues,residentId);
      if(current[0]?.seq===command.seq){
        markQueueMutation(queues,residentId);current.shift();
        if(typeof onRefused==='function')onRefused(residentId,command,refusal);
      }
      continue;
    }
    if(start(residentId,command)===true){
      const current=pendingActions(queues,residentId);
      if(current[0]?.seq===command.seq){markQueueMutation(queues,residentId);current.shift();}
      started.push({residentId,command});
    }
  }
  return started;
}

/** A UI edit is only one of these three existing synchronous operations.
 * Stage the native operation on bounded detached queue data; never mutate the
 * live root before its existing storage boundary confirms the write. */
const editLane=type=>type==='remove-pending'?'pending':
 ['remove-blocked','retry-blocked'].includes(type)?'blocked':null;
const editRows=(q,id,lane)=>lane==='pending'?q?.byResident?.[id]:q?.blockedByResident?.[id];
export function prepareQueueEdit(queues,command,minutes){
 const lane=editLane(command?.type),id=command?.residentId,seq=command?.seq;
 if(!lane||!record(command)||Object.keys(command).length!==3||
    !validPersonId(id)||!count(seq)||!Object.hasOwn(queues?.byResident||{},id)||
    !Object.hasOwn(queues?.blockedByResident||{},id)||
    !Array.isArray(editRows(queues,id,lane))||!editRows(queues,id,lane).some(x=>x.seq===seq))
  return {ok:false,reason:'stale-queue-command'};
 const next=JSON.parse(JSON.stringify(queues));
 const task=command.type==='retry-blocked'?retryBlockedAction(next,id,seq,minutes):
  command.type==='remove-pending'?removeQueuedAction(next,id,seq):removeBlockedAction(next,id,seq);
 return task?{ok:true,queues:next,task}: {ok:false,reason:'queue-edit-rejected'};
}
/** Trusted render host; tokens are opaque, single-use, bounded to one visible
 * panel and one actual native row/revision. No callback or root in a token.
 * The current closure is owned by the game, not a public command input. */
export function createQueueEditGate(current,now=()=>performance.now()){
 const pending=new Map(),limit=MAX_ACTION_QUEUE+2*MAX_BLOCKED_QUEUE;
 const clear=()=>pending.clear();
 function issue(type,row){
  const c=current(),lane=editLane(type),id=c?.residentId,q=c?.root?.actionQueues;
  if(!c?.ready||!lane||!row||pending.size>=limit||
     !Array.isArray(editRows(q,id,lane))||!editRows(q,id,lane).includes(row))return null;
  const token=Object.freeze({});
  pending.set(token,{type,id,root:c.root,actor:c.actor,q,lane,row,payload:JSON.stringify(row),
   revision:queueMutationRevision(q,id),at:now()});
  return token;
 }
 function take(token){
  const r=pending.get(token);pending.delete(token);
  if(!r)return {ok:false,reason:'stale-queue-command'};
  const c=current(),q=c?.root?.actionQueues,rows=editRows(q,r.id,r.lane);
  if(!c?.ready||c.root!==r.root||c.residentId!==r.id||c.actor!==r.actor||q!==r.q||
     now()-r.at>30000||queueMutationRevision(q,r.id)!==r.revision||
     !Array.isArray(rows)||!rows.includes(r.row)||JSON.stringify(r.row)!==r.payload)
   return {ok:false,reason:'stale-queue-command'};
  return {ok:true,command:Object.freeze({type:r.type,residentId:r.id,seq:r.row.seq})};
 }
 return Object.freeze({issue,take,clear});
}

/** WORLD-03: explicitly versioned native FIFO. All non-travel entries remain
 * home-local by the required homeLotId. Never admit v2 through restoreActionQueues. */
const travelLotId=id=>typeof id==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(id)&&!['constructor','prototype'].includes(id);
const exactTravelKeys=(v,ks)=>record(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const sameQueue=(a,b)=>a===b||(Array.isArray(a)||Array.isArray(b)
  ?Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>sameQueue(x,b[i]))
  :record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&sameQueue(a[k],b[k])));
const validTravelMembers=ids=>Array.isArray(ids)&&ids.length>=1&&ids.length<=4&&
  ids.every(validPersonId)&&new Set(ids).size===ids.length;
const validTravelRef=r=>exactTravelKeys(r,['seq','type','travelId'])&&r.type==='travel'&&count(r.seq)&&count(r.travelId)&&r.travelId<=r.seq;
export function upgradeActionQueuesForTravel(raw,personIds,homeLotId){
  if(!validTravelMembers(personIds)||!travelLotId(homeLotId))return null;
  const ordinary=restoreActionQueues(raw,personIds);
  if(!sameQueue(raw,ordinary))return null;
  return {schema:2,homeLotId,nextSeq:ordinary.nextSeq,byResident:ordinary.byResident,blockedByResident:ordinary.blockedByResident};
}
/** A strict reader, not normalization. The old sanitizer validates all ordinary
 * rows, while refs participate in the SAME global seq namespace. */
export function restoreTravelActionQueues(raw,personIds,homeLotId){
  if(!validTravelMembers(personIds)||!travelLotId(homeLotId)||
    !exactTravelKeys(raw,['schema','homeLotId','nextSeq','byResident','blockedByResident'])||
    raw.schema!==2||raw.homeLotId!==homeLotId||!count(raw.nextSeq)||
    !exactTravelKeys(raw.byResident,personIds)||!exactTravelKeys(raw.blockedByResident,personIds))return null;
  const plain=newActionQueues(personIds),seen=new Set();
  plain.nextSeq=raw.nextSeq;
  for(const id of personIds){
    const pending=raw.byResident[id],blocked=raw.blockedByResident[id];
    if(!Array.isArray(pending)||!Array.isArray(blocked)||pending.length>MAX_ACTION_QUEUE||
      blocked.length>MAX_BLOCKED_QUEUE)return null;
    let prev=0;
    for(const row of pending){
      if(!count(row?.seq)||row.seq<=prev||row.seq>=raw.nextSeq||seen.has(row.seq))return null;
      prev=row.seq;seen.add(row.seq);
      if(row!==pending[0]&&Object.hasOwn(row,'partnerWait'))return null;
      if(row.type==='travel'){if(!validTravelRef(row))return null;}
      else plain.byResident[id].push(row);
    }
    prev=0;
    for(const row of blocked){
      if(!count(row?.seq)||row.seq<=prev||row.seq>=raw.nextSeq||seen.has(row.seq)||row.type==='travel')return null;
      prev=row.seq;seen.add(row.seq);plain.blockedByResident[id].push(row);
    }
  }
  if(!sameQueue(plain,restoreActionQueues(plain,personIds)))return null;
  return JSON.parse(JSON.stringify(raw));
}
/** Only the group transaction uses these operations on a detached queue.
 * Capacity, all references and seqs are checked before the first mutation. */
export function appendTravelGroupReferences(queues,residentIds){
  const persons=Object.keys(queues?.byResident||{});
  if(!restoreTravelActionQueues(queues,persons,queues?.homeLotId)||
    !validTravelMembers(residentIds)||residentIds.some(id=>!persons.includes(id)||
      pendingActions(queues,id).length>=MAX_ACTION_QUEUE)||
    queues.nextSeq+residentIds.length>1000000000)return null;
  const travelId=queues.nextSeq,refs=residentIds.map((residentId,i)=>({residentId,seq:travelId+i}));
  for(const {residentId,seq} of refs){
    queues.byResident[residentId].push({seq,type:'travel',travelId});
    markQueueMutation(queues,residentId);
  }
  queues.nextSeq+=refs.length;
  return {travelId,refs};
}
export function consumeTravelGroupReferences(queues,travelId,refs,{requireHeads=true}={}){
  const persons=Object.keys(queues?.byResident||{});
  if(!count(travelId)||!Array.isArray(refs)||!validTravelMembers(refs.map(r=>r?.residentId))||
    !refs.every((r,i)=>exactTravelKeys(r,['residentId','seq'])&&r.seq===travelId+i&&count(r.seq)&&persons.includes(r.residentId))||
    !restoreTravelActionQueues(queues,persons,queues?.homeLotId))return false;
  const actual=[];
  for(const id of persons)for(const [index,row] of queues.byResident[id].entries()){
    if(row.type==='travel'&&row.travelId===travelId)actual.push({residentId:id,seq:row.seq,index});
  }
  if(actual.length!==refs.length||!refs.every(r=>actual.some(a=>a.residentId===r.residentId&&a.seq===r.seq&&(!requireHeads||a.index===0))))return false;
  for(const a of actual){queues.byResident[a.residentId].splice(a.index,1);markQueueMutation(queues,a.residentId);}
  return true;
}
