import {isIndependentSoloHousehold,activeResidentActor} from './resident-registry.js';
/** Блин’С 0.9b — inventory, accepted gifts and shared leisure.
 * Pure simulation with an optional saved session; no renderer or wall clock.
 */
import {evaluateSocialReaction} from './social-reactions.js';
import {episodeContext,getDirectedView} from './social-graph.js';
import {socialCompatibility} from './social-compatibility.js';
import {feelMemory} from './emotion-engine.js';
import {getPerspective,applySocialPerspective} from './social-perspective.js';
import {refreshMind} from './psychology.js';
import {voluntaryMoodEfficiency} from './mood-action-policy.js';
import {validSharedTvPlan} from './tv-together.js';
import {validPairedHobbyPlan} from './paired-hobby.js';

export const GIFT_CATALOG=Object.freeze({
  book:Object.freeze({label:'Книга историй',symbol:'📖',tag:'books'}),
  postcard:Object.freeze({label:'Музыкальная открытка',symbol:'♫',tag:'music'}),
  sketch:Object.freeze({label:'Акварельный набросок',symbol:'✧',tag:'drawing'}),
  boardgame:Object.freeze({label:'Настольная игра',symbol:'♟',tag:'games'})
});
export const LEISURE_CATALOG=Object.freeze({
  music:Object.freeze({label:'Вместе слушать музыку',symbol:'♫',tag:'music',duration:28}),
  books:Object.freeze({label:'Читать и обсуждать истории',symbol:'📖',tag:'books',duration:30}),
  games:Object.freeze({label:'Играть вместе',symbol:'♟',tag:'games',duration:36}),
  tv:Object.freeze({label:'Смотреть телевизор вместе',symbol:'▣',tag:'socializing',duration:32})
});
export const GIFT_DURATION=12;
export const INVENTORY_LIMIT=12;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const isRecord=v=>Boolean(v)&&typeof v==='object'&&!Array.isArray(v);
const validId=id=>typeof id==='string'&&/^[am][0-9]{1,8}$/.test(id);
const resident=id=>id==='alex'||id==='mira';
const other=id=>id==='alex'?'mira':'alex';
const extraId=id=>typeof id==='string'&&/^resident_(?:[3-9]|[1-9][0-9]{1,7})$/.test(id);
const actor=(root,id)=>isIndependentSoloHousehold(root)?activeResidentActor(root,id):id==='mira'?root?.otherSim:id==='alex'?root:extraId(id)&&root?.population?.residentsById?.[id]?.id===id?root.population.residentsById[id].actor:null;
const has=(catalog,id)=>typeof id==='string'&&Object.hasOwn(catalog,id);
export function starterInventory(){
  // Each person starts with a thoughtful gift matching the OTHER's interests.
  return {alex:[{id:'a1',type:'postcard'},{id:'a2',type:'sketch'}],
    mira:[{id:'m1',type:'book'},{id:'m2',type:'boardgame'}]};
}
/** Missing inventory is an OLD v1 save; a present empty inventory stays empty.
 * Strict whitelist, de-duplication across both owners and bounded arrays.
 */
export function restoreInventory(raw,additionalIds=[],ownerIds=null){
  // The explicit independent scope has no implicit starter gift owners.
  // The original two-argument v1 contract remains byte-compatible.
  const scoped=ownerIds!==null;
  if(scoped&&(!Array.isArray(ownerIds)||ownerIds.some(id=>!resident(id)&&!extraId(id))||
    new Set(ownerIds).size!==ownerIds.length))throw new TypeError('Invalid inventory owner scope');
  if(raw===undefined&&!scoped)return starterInventory();
  const inventory=scoped?{}:{alex:[],mira:[]},seen=new Set();
  if(!isRecord(raw))return inventory;
  for(const id of scoped?ownerIds:['alex','mira',...new Set(additionalIds.filter(extraId))]){
    const entries=Array.isArray(raw[id])?raw[id]:[];
    if((scoped||extraId(id))&&!Object.hasOwn(raw,id))continue;
    inventory[id]=[];
    for(const item of entries){
      if(!isRecord(item)||!validId(item.id)||!has(GIFT_CATALOG,item.type)||
        seen.has(item.id))continue;
      seen.add(item.id);inventory[id].push({id:item.id,type:item.type});
      if(inventory[id].length>=INVENTORY_LIMIT)break;
    }
  }
  return inventory;
}
export function inventoryFor(root,id){
  return actor(root,id)&&Array.isArray(root?.inventory?.[id])?root.inventory[id]:[];
}
export function createSharedSession(root,initiator,mode,choiceId,physicalPlan=null){
  if(!resident(initiator)||!root?.otherSim)return null;
  if(mode==='gift'){
    if(!inventoryFor(root,initiator).some(item=>item.id===choiceId))return null;
    return {mode:'gift',choiceId};
  }
  if(mode==='leisure'&&has(LEISURE_CATALOG,choiceId)){
    if(choiceId==='tv'){
      if(!validSharedTvPlan(root,physicalPlan,initiator))return null;
      const places={};
      for(const id of ['alex','mira']){
        const p=physicalPlan.places[id];
        places[id]={x:p.x,z:p.z,seatId:p.seatId};
      }
      return {mode:'leisure',choiceId,tvPlan:{tvId:physicalPlan.tvId,places}};
    }
    if(choiceId==='books'||choiceId==='music'){
      if(!validPairedHobbyPlan(root,physicalPlan,initiator)||
        physicalPlan.choiceId!==choiceId)return null;
      const places={};
      for(const id of ['alex','mira']){
        const p=physicalPlan.places[id];places[id]={x:p.x,z:p.z};
      }
      return {mode:'leisure',choiceId,pairPlan:{choiceId,
        instanceId:physicalPlan.instanceId,places},creditedMinutes:0};
    }
    return {mode:'leisure',choiceId}; // H6 games remain legacy.
  }
  return null;
}
export function sharedDuration(session){
  if(!isRecord(session))return null;
  if(session.mode==='gift')return GIFT_DURATION;
  if(session.mode==='leisure'&&has(LEISURE_CATALOG,session.choiceId))
    return LEISURE_CATALOG[session.choiceId].duration;
  return null;
}
export function restoreSharedSession(raw,root,initiator){
  if(!isRecord(raw))return null;
  const tv=raw.mode==='leisure'&&raw.choiceId==='tv';
  const pair=raw.mode==='leisure'&&['books','music'].includes(raw.choiceId);
  const allowed=tv?['mode','choiceId','tvPlan','tvConsent']:
    pair?['mode','choiceId','pairPlan','pairConsent','creditedMinutes']:
      ['mode','choiceId'];
  if(Object.keys(raw).some(key=>!allowed.includes(key)))return null;
  if(tv&&raw.tvConsent!==undefined&&typeof raw.tvConsent!=='boolean')return null;
  if(pair&&((raw.pairConsent!==undefined&&typeof raw.pairConsent!=='boolean')||
    !Number.isFinite(raw.creditedMinutes)||raw.creditedMinutes<0||
    raw.creditedMinutes>LEISURE_CATALOG[raw.choiceId].duration))return null;
  const session=createSharedSession(root,initiator,raw.mode,raw.choiceId,
    tv?raw.tvPlan:pair?raw.pairPlan:null);
  if(!session)return null;
  if(tv&&raw.tvConsent!==undefined)session.tvConsent=raw.tvConsent;
  if(pair){session.creditedMinutes=raw.creditedMinutes;
    if(raw.pairConsent!==undefined)session.pairConsent=raw.pairConsent;}
  return session;
}
/** After the item was offered, the recipient decides deterministically.
 * A dislike can lead to refusal; a neutral gift can be accepted politely.
 */
export function evaluateGift(root,initiator,item,receiverId=other(initiator)){
  if(!actor(root,initiator)||receiverId===initiator||!has(GIFT_CATALOG,item?.type))return null;
  const receiver=actor(root,receiverId);
  if(!receiver)return null;
  const reaction=evaluateSocialReaction({
    kind:'gift',recipient:receiver,view:!isIndependentSoloHousehold(root)&&resident(initiator)&&resident(receiverId)?getPerspective(root,receiverId):getDirectedView(root.socialGraph,receiverId,initiator),
    minutes:root.minutes,tag:GIFT_CATALOG[item.type].tag,
    historyBias:episodeContext(root.socialGraph,receiverId,initiator,root.minutes).bias,
    compatibilityBias:socialCompatibility(receiver.personality,actor(root,initiator)?.personality).bias
  });
  return reaction?{accepted:reaction.accepted,liked:reaction.liked,score:reaction.score}:null;
}
export function evaluateLeisure(root,initiator,id,peerId=other(initiator)){
  if(!actor(root,initiator)||peerId===initiator||!has(LEISURE_CATALOG,id))return null;
  return leisureResponse(root,initiator,peerId,LEISURE_CATALOG[id].tag);
}
export const evaluatePoolLeisure=(root,id,peer)=>leisureResponse(root,id,peer,'socializing');
function leisureResponse(root,initiator,peerId,tag){
  const peer=actor(root,peerId);
  if(!peer||peerId===initiator||!actor(root,initiator))return null;
  const reaction=evaluateSocialReaction({
    kind:'leisure',recipient:peer,view:!isIndependentSoloHousehold(root)&&resident(initiator)&&resident(peerId)?getPerspective(root,peerId):getDirectedView(root.socialGraph,peerId,initiator),
    minutes:root.minutes,tag,
    historyBias:episodeContext(root.socialGraph,peerId,initiator,root.minutes).bias,
    compatibilityBias:socialCompatibility(peer.personality,actor(root,initiator)?.personality).bias
  });
  return reaction?{accepted:reaction.accepted,score:reaction.score}:null;
}
const remember=(root,id,memoryId)=>{
  const person=actor(root,id);
  const memory={id:memoryId,at:root.minutes,fulfilled:false};
  person.mind.memories=[...(person.mind.memories||[]),memory].slice(-12);
  feelMemory(person,memory);
  applySocialPerspective(getPerspective(root,id),memory,person,root.minutes);
  person.autonomy.nextAt=root.minutes+15;
  refreshMind(person);
};
/** A transfer projection preserves identity and fails closed before any receipt.
 * Additional residents start empty; no extra copies of starter gifts. */
export function projectGiftTransfer(root,owner,recipient,id){
  if(owner===recipient||!actor(root,owner)||!actor(root,recipient))return null;
  const from=inventoryFor(root,owner),to=inventoryFor(root,recipient);
  const gift=from.find(x=>x.id===id);
  if(!gift||to.length>=INVENTORY_LIMIT||to.some(x=>x.id===id))return null;
  return {...root.inventory,[owner]:from.filter(x=>x.id!==id),[recipient]:[...to,gift]};
}
const transfer=(root,owner,id)=>{
  const projected=projectGiftTransfer(root,owner,other(owner),id);
  if(!projected)return false;
  root.inventory=projected;return true;
};
/** Called by relationships.tickSocial once, only when the shared session ended.
 * Full action receipt: needs / inventory / each person's memory+emotion /
 * directed relationships / shared affinity. No partial completion rewards.
 */
export function completeSharedSession(root){
  const action=root?.socialAction,session=action?.shared;
  if(!action||action.phase!=='using'||!session||root.paused)return null;
  const from=action.initiator,to=other(from),giver=actor(root,from),receiver=actor(root,to);
  if(!giver||!receiver)return null;
  let delta=0,message='',kind='';
  if(session.mode==='gift'){
    const item=inventoryFor(root,from).find(x=>x.id===session.choiceId);
    if(!item)return null;
    const assessment=evaluateGift(root,from,item);
    if(!assessment)return null;
    if(assessment.accepted&&!transfer(root,from,item.id))return null;
    if(assessment.accepted){
      kind=assessment.liked?'liked':'accepted';
      remember(root,from,'gift.given');
      remember(root,to,assessment.liked?'gift.liked':'gift.neutral');
      delta=assessment.liked?5:1;
      message=assessment.liked?'Подарок очень понравился!':'Подарок принят';
    }else{
      kind='refused';
      remember(root,from,'gift.rejected');remember(root,to,'gift.refused');
      delta=-2;message='От подарка отказались';
    }
  }else if(session.mode==='leisure'){
    const evaluation=session.choiceId==='tv'
      ?{accepted:session.tvConsent===true&&
        validSharedTvPlan(root,session.tvPlan,from)}
      :['books','music'].includes(session.choiceId)
        ?{accepted:session.pairConsent===true&&
          validPairedHobbyPlan(root,session.pairPlan,from,{requireRoutes:false})}
        :evaluateLeisure(root,from,session.choiceId);
    if(!evaluation)return null;
    if(evaluation.accepted){
      kind='completed';
      // Snapshot productivity BEFORE the success memory/emotion is recorded;
      // that new positive receipt must not retroactively amplify its own fun.
      const pastime={type:'shared',mode:'leisure'};
      // TV pleasure was gained gradually while physically watching, not
      // fabricated again at the final canonical completion receipt.
      const finalFun=['tv','books','music'].includes(session.choiceId)?0:12;
      const giverGain=finalFun*voluntaryMoodEfficiency(giver,pastime);
      const receiverGain=finalFun*voluntaryMoodEfficiency(receiver,pastime);
      const mem='leisure.'+session.choiceId;
      remember(root,from,mem);remember(root,to,mem);
      giver.needs.fun=clamp(giver.needs.fun+giverGain,0,100);
      receiver.needs.fun=clamp(receiver.needs.fun+receiverGain,0,100);
      delta=4;message='Хорошо провели время вместе';
    }else{
      kind='refused';
      remember(root,from,'leisure.refused');remember(root,to,'leisure.refused');
      delta=-1;message='Сегодня не получилось отдохнуть вместе';
    }
  }else return null;
  root.relationship.affinity=clamp(root.relationship.affinity+delta,0,100);
  giver.event=message;receiver.event=message;
  refreshMind(giver);refreshMind(receiver);
  // Caller clears the action immediately so ticks and reload never duplicate it.
  return {kind,delta,label:message};
}
