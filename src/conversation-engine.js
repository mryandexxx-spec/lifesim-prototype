/** Original, headless 0.9a conversation engine. Saves only validated IDs, no player text. */
import {getPerspective} from './social-perspective.js';
import {charismaSocialBonus,HOBBY_SKILLS,CHARISMA_SKILL_ID} from './hobby-reading.js';
import {currentSkillLevel} from './skills-engine.js';
import {isWalkable,isClearLine} from './navigation.js';
import {episodeContext,getPair,getDirectedView} from './social-graph.js';
import {boundaryDisposition,cueConversationBias} from './social-boundaries.js';
import {socialCompatibility,CONVERSATION_DISCOVERY_TAGS,knownPreferences} from './social-compatibility.js';
import {evaluateSocialReaction} from './social-reactions.js';
import {emitSocialReaction,socialOutcome} from './social-feedback.js';

import {CONVERSATION_TOPICS,CONVERSATION_ACTS,pilotActs} from './dialogue-catalog.js';
import {CONTEXT_DIALOGUE_ACTS,contextDialogueAllowed,contextDialogueOptions,dialogueSemanticId} from './dialogue-context.js';
export {CONVERSATION_TOPICS,CONVERSATION_ACTS} from './dialogue-catalog.js';
export {CONTEXT_DIALOGUE_ACTS,dialogueSemanticId} from './dialogue-context.js';

export const CONVERSATION_MAX_TURNS=3;
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const knownTopic=x=>typeof x==='string'&&Object.hasOwn(CONVERSATION_TOPICS,x);
const inTopic=(topic,id)=>knownTopic(topic)&&(CONVERSATION_TOPICS[topic].lines.includes(id)||(topic==='daily'&&Object.hasOwn(pilotActs,id))||(Object.hasOwn(CONTEXT_DIALOGUE_ACTS,id)&&CONTEXT_DIALOGUE_ACTS[id].topic===topic));
const act=id=>Object.hasOwn(CONTEXT_DIALOGUE_ACTS,id)?CONTEXT_DIALOGUE_ACTS[id]:CONVERSATION_ACTS[id];
const contribution=(id,accepted)=>accepted?Math.max(1,act(id).weight):-4;
export const activeConversationAction=root=>root?.socialAction?.conversation?root.socialAction:
  root?.additionalSocial?.conversation?root.additionalSocial:null;
export function conversationActor(root,id){
  if(id==='alex')return root;
  if(id==='mira')return root?.otherSim;
  if(typeof id!=='string'||!/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/.test(id))return null;
  const p=root?.population,home=p?.linksByResident?.alex?.dwellingId;
  return home&&p?.linksByResident?.[id]?.dwellingId===home
    ?p.residentsById?.[id]?.actor||null:null;
}
/** Gossip may cite only a real preference already learned by the speaker
 * about a third co-resident acquainted with both participants. No profile
 * peek, fabricated rumor, or new relationship/knowledge reward. The static
 * historical utterance ID is sufficient to restore the transcript. */
function hasConversationEvidence(root,initiator,partner,evidence){
  if(!evidence)return true;
  if(!root||!initiator||!partner)return false;
  const graph=root.socialGraph;
  return (graph?.persons||[]).some(id=>{
    if(id===initiator||id===partner||!conversationActor(root,id))return false;
    const a=getPair(graph,initiator,id),b=getPair(graph,partner,id);
    if(!Number.isFinite(a?.metAt)||!Number.isFinite(b?.metAt))return false;
    return knownPreferences(a,initiator).some(k=>k.tag===evidence.tag&&
      k.stance===evidence.stance&&k.at<=root.minutes);
  });
}
const extraPair=(a,b)=>!['alex','mira'].includes(a)||!['alex','mira'].includes(b);
const tier=(root,id)=>currentSkillLevel(conversationActor(root,id)?.skills,HOBBY_SKILLS,CHARISMA_SKILL_ID);
const atHome=(root,id)=>!['departing','working','waiting','returning'].includes(root?.careerSystem?.byResident?.[id]?.currentShift?.phase);
function validLiveSession(root,s){
  if(!s||s.initiator===s.partner||!atHome(root,s.initiator)||!atHome(root,s.partner))return false;
  const a=conversationActor(root,s.initiator),b=conversationActor(root,s.partner);
  if(!a||!b||a.action||b.action)return false;
  if(s===root.additionalSocial){
    if(root.socialAction||!a.position||!b.position)return false;
    const d=Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z);
    if(d<.76||d>1.55||!isWalkable(a.position.x,a.position.z,root.world)||
      !isWalkable(b.position.x,b.position.z,root.world)||!isClearLine(a.position,b.position,root.world))return false;
  }
  return true;
}
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));

export function createConversation(topic){
  return knownTopic(topic)?{topic,phase:'opening',turns:[],score:0}:null;
}
export function restoreConversation(raw){
  if(!isRecord(raw)||!knownTopic(raw.topic)||!['opening','response','followUp'].includes(raw.phase)||
    !Array.isArray(raw.turns)||raw.turns.length>CONVERSATION_MAX_TURNS||
    !Number.isInteger(raw.score)||Math.abs(raw.score)>30)return null;
  const turns=[],seen=new Set();
  for(const turn of raw.turns){
    if(!isRecord(turn)||!inTopic(raw.topic,turn.id)||seen.has(turn.id)||
      typeof turn.accepted!=='boolean')return null;
    const branch=act(turn.id).branch;
    if(branch&&branch!=='any'&&(!turns.length||(branch==='accepted')!==turns.at(-1).accepted))return null;
    turns.push({id:turn.id,accepted:turn.accepted});seen.add(turn.id);
  }
  if((raw.phase==='opening'&&turns.length!==0)||
    (raw.phase==='response'&&turns.length===0)||
    (raw.phase==='followUp'&&(turns.length===0||turns.length>=CONVERSATION_MAX_TURNS)))return null;
  if(turns.reduce((sum,x)=>sum+contribution(x.id,x.accepted),0)!==raw.score)return null;
  return {topic:raw.topic,phase:raw.phase,turns,score:raw.score};
}
export function conversationOptions(session,root=null){
  if(!isRecord(session)||!knownTopic(session.topic)||
    !['opening','followUp'].includes(session.phase))return [];
  const used=new Set((session.turns||[]).map(x=>x.id));
  const action=activeConversationAction(root);
  let ids=[...CONVERSATION_TOPICS[session.topic].lines,
    ...(root&&session.topic==='daily'?Object.keys(pilotActs):[])].filter(id=>!used.has(id));
  const previous=session.turns?.at(-1);
  if(action?.conversation===session)ids=[...contextDialogueOptions(root,action.initiator,action.partner,session.topic,previous,used,conversationActor),...ids];
  ids=ids.filter(id=>(!act(id).branch||act(id).branch==='any'||(previous&&(act(id).branch==='accepted')===previous.accepted))&&
    hasConversationEvidence(root,action?.initiator,action?.partner,act(id).evidence));
  if(previous){
    ids.sort((a,b)=>Number(Object.hasOwn(CONTEXT_DIALOGUE_ACTS,b))-Number(Object.hasOwn(CONTEXT_DIALOGUE_ACTS,a))||Number(act(b).branch&&act(b).branch!=='any')-Number(act(a).branch&&act(a).branch!=='any')||
      (!previous.accepted?Number(act(b).tone==='warm')-Number(act(a).tone==='warm'):0));
  }else if(session.topic==='daily'&&root){
    const priority=['daily.listen','daily.news','daily.tact','daily.reframe','daily.inspire'];
    ids.sort((a,b)=>Number(Object.hasOwn(CONTEXT_DIALOGUE_ACTS,b))-Number(Object.hasOwn(CONTEXT_DIALOGUE_ACTS,a))||(priority.includes(a)?priority.indexOf(a):99)-(priority.includes(b)?priority.indexOf(b):99));
  }
  return ids.map(id=>{
    const a=act(id),minLevel=a.minLevel||0;
    const skillLocked=tier(root,action?.initiator)<minLevel;
    const contextLocked=Boolean(previous&&!previous.accepted&&(['daily.tact','daily.inspire'].includes(id)||a.minLevel>=9));
    return {id,label:a.label,tone:a.tone,...(root?{minLevel,locked:skillLocked||contextLocked,
      lockReason:skillLocked?'Харизма '+minLevel:contextLocked?'Собеседник пока не готов':null}:{})};

  });
}
export function evaluateResponse(root,initiator,topic,id,partnerId=initiator==='alex'?'mira':initiator==='mira'?'alex':null,previous=null){
  if(!inTopic(topic,id)||initiator===partnerId)return null;
  const self=conversationActor(root,initiator),partner=conversationActor(root,partnerId);
  if(!self||!partner||!Number.isFinite(root?.minutes))return null;
  const a=act(id);
  if(!hasConversationEvidence(root,initiator,partnerId,a.evidence)||!contextDialogueAllowed(root,initiator,partnerId,id,previous,conversationActor))return null;
  const semantic=dialogueSemanticId(id);
  const reaction=evaluateSocialReaction({
    kind:'conversation',recipient:partner,view:extraPair(initiator,partnerId)
      ?getDirectedView(root.socialGraph,partnerId,initiator):getPerspective(root,partnerId),
    minutes:root.minutes,tag:CONVERSATION_DISCOVERY_TAGS[semantic]||CONVERSATION_TOPICS[topic].tag,
    tone:a.tone,weight:a.weight,
    historyBias:episodeContext(root.socialGraph,partnerId,initiator,root.minutes).bias,
    compatibilityBias:socialCompatibility(partner.personality,self.personality).bias,
    styleBias:boundaryDisposition(partner.personality,semantic)+
      cueConversationBias(getPair(root.socialGraph,initiator,partnerId),initiator,semantic)+
      (a.tone==='sharp'?0:charismaSocialBonus(self.skills))+
      (previous&&!previous.accepted&&a.tone==='sharp'?-2:0)+
      (a.branch==='refused'&&previous&&!previous.accepted?3:0)-(a.minLevel>=9&&a.branch==='any'?6:0)
  });
  return reaction?{accepted:reaction.accepted,confidence:reaction.confidence}:null;
}
/** No social event is applied before explicit completion of the conversation. */
export function chooseConversationTurn(root,id){
  const s=activeConversationAction(root),c=s?.conversation;
  if(root?.paused||s?.phase!=='using'||!c||!validLiveSession(root,s)||c.turns.length>=CONVERSATION_MAX_TURNS||!conversationOptions(c,root).some(x=>x.id===id&&!x.locked))return null;
  const reaction=evaluateResponse(root,s.initiator,c.topic,id,s.partner,c.turns.at(-1));
  if(!reaction)return null;
  c.turns.push({id,accepted:reaction.accepted});
  c.score+=contribution(id,reaction.accepted);
  c.phase='response';
  // A spoken reply really happened now; a queued invitation does not.
  emitSocialReaction(root,{
    actorId:s.initiator,responderId:s.partner,eventType:'conversation.line',
    outcome:socialOutcome({kind:'conversation',accepted:reaction.accepted,
      score:reaction.confidence,tone:act(id).tone}),
    intensity:Math.min(100,Math.max(30,Math.abs(reaction.confidence-50)*2))
  });
  return reaction;
}
export function continueConversation(root){
  const s=activeConversationAction(root),c=s?.conversation;
  if(root?.paused||s?.phase!=='using'||c?.phase!=='response'||!validLiveSession(root,s)||
    c.turns.length>=CONVERSATION_MAX_TURNS)return false;
  c.phase='followUp';
  return true;
}
export function conversationTranscript(c){
  if(!isRecord(c)||!knownTopic(c.topic)||!Array.isArray(c.turns))return [];
  const out=[{speaker:'initiator',line:CONVERSATION_TOPICS[c.topic].opener}];
  for(const t of c.turns.slice(0,CONVERSATION_MAX_TURNS)){
    if(!inTopic(c.topic,t.id)||typeof t.accepted!=='boolean')continue;
    const a=act(t.id);
    out.push({speaker:'initiator',line:a.line},{speaker:'partner',line:t.accepted?a.yes:a.no});
  }
  return out;
}
export function conversationOutcome(c){
  if(!isRecord(c)||!Array.isArray(c.turns)||!c.turns.length)return null;
  const score=clamp(c.score,-12,12);
  return {kind:score<0?'argue':'talk',score,label:score<0?'Разошлись во мнениях':
    score>=6?'Нашли общий язык':'Поговорили и узнали друг друга лучше'};
}
