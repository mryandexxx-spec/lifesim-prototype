import {reputationNotes} from './reputation.js';
/** LS07: read-only relationship projection. The social graph remains the
 * sole authority for receipts, statuses, consent and effects. No saved data. */
import {getPair,relationSummary,availableSocialActions,socialKnowledgeNotes,socialCommunicationNotes,communicationSummary} from './social-graph.js';
import {pairDynamic,pairSocialHabits} from './social-dynamics.js';
import {latestEpisodes,episodeAppraisal} from './social-episodes.js';
import {romanceClimate,romanceLoveDescription} from './romance.js';
const at=(t,now)=>Number.isFinite(t)&&t>=0&&t<=now;
const valid=(graph,a,b,now)=>a!==b&&graph?.persons?.includes(a)&&graph.persons.includes(b)&&Number.isFinite(now)&&now>=0;
const committed=new Set(['dating','engaged','married']);
export function relationshipFacts(graph,a,b,now){
 if(!valid(graph,a,b,now))return null;
 const pair=getPair(graph,a,b),bond=pair?.romance?.bond;
 const met=at(pair?.metAt,now);
 return {met,close:met&&pair.friendship==='close',
  committed:committed.has(bond?.status)&&at(bond.since,now)};
}
// Ordered display rules describe existing dynamics; they do not assign
// personality types, modify scores or authorize social actions.
const toneRules=Object.freeze([
 {id:'strained',when:c=>c.dynamic.id==='strained'||c.wound.unresolved},
 {id:'distant',when:c=>c.dynamic.id==='distant'},
 {id:'playful',when:c=>c.dynamic.id==='playful'},
 {id:'supportive',when:c=>c.dynamic.id==='supportive'}
]);
export function relationshipContext(graph,a,b,now){
 const facts=relationshipFacts(graph,a,b,now);if(!facts)return null;
 const pair=facts.met?getPair(graph,a,b):null;
 const dynamic=pairDynamic(pair,a,now),wound=episodeAppraisal(pair,a,now);
 const tone=toneRules.find(r=>r.when({dynamic,wound}))?.id??'forming';
 const bond=pair?.romance?.bond, own=pair?.romance?.views?.[a];
 const summary=facts.met?relationSummary(graph,a,b):{label:'Незнакомы',friendship:'none',rivalry:'none'};
 return {actorId:a,targetId:b,...facts,
  friendship:{status:summary.friendship,label:summary.label,rivalry:summary.rivalry,tone,dynamic:{...dynamic}},
  romance:{status:facts.committed?bond.status:bond?.ex&&at(bond.lastEndedAt,now)?'former':'none',
   ownInterest:own?.boundary==='closed'?'closed':own?.attraction>=18?'interested':'unclear',
   climate:facts.committed?romanceClimate(graph,a,b,now):{state:'none',label:''},
   depth:facts.committed?romanceLoveDescription(graph,a,b):''},
  trust:pair?{label:pair.views[a].trust>=75?'Высокое':pair.views[a].trust>=50?'Укрепляется':pair.views[a].trust>=30?'Осторожное':'Низкое',
   reason:wound.unresolved?'После пережитой обиды нужно время':pair.communication?.pressureDay?.[a]===Math.floor(now/1440)?'Недавно пришлось повторно обозначать отказ':''}:null,
  communication:pair?communicationSummary(pair,a,now):null,
  episodes:latestEpisodes(pair,a,now,3),unresolved:wound.unresolved,
  known:facts.met?socialKnowledgeNotes(graph,a,b,4):[],
  cues:facts.met?socialCommunicationNotes(graph,a,b,3):[],
  reputation:facts.met?reputationNotes(graph,a,b,now):[],
  habits:pairSocialHabits(pair,a,now),
  // Eligibility remains native and must be rechecked at execution.
  actions:availableSocialActions(graph,a,b,now).map(x=>({...x}))};
}

/** Contextual opportunities: descriptive, not a second progression system.
 * Only actual completed receipts and the viewer's own feelings are used.
 * A recommendation is not a command, acceptance or a new saved event. */
export function relationshipSituations(graph,a,b,now){
 const facts=relationshipFacts(graph,a,b,now);
 if(!facts?.met)return null;
 const pair=getPair(graph,a,b),own=pair.romance?.views?.[a];
 const events=pair.events.filter(e=>at(e.at,now)&&e.type!=='introduced');
 const last=events.at(-1),dynamic=pairDynamic(pair,a,now);
 const friend=['friends','close'].includes(pair.friendship);
 const recent=events.filter(e=>now-e.at<=7*1440);
 const lastConflict=recent.filter(e=>['argue','conversation.argue','rival.taunt'].includes(e.type)).at(-1);
 const laterTruce=recent.some(e=>['rival.truce','romance.repair'].includes(e.type)&&e.seq>lastConflict?.seq);
 const climate=facts.committed?romanceClimate(graph,a,b,now).state:'none';
 const enabled=new Set(availableSocialActions(graph,a,b,now).filter(x=>x.enabled).map(x=>x.id));
 return {friend,playful:friend&&dynamic.id==='playful',
  supportive:friend&&dynamic.id==='supportive',
  reconnect:friend&&Boolean(last&&now-last.at>=5*1440),
  sharedLeisure:friend&&recent.some(e=>e.type==='leisure.accepted'),
  disagreement:friend&&Boolean(lastConflict&&!laterTruce),
  ownInterest:own?.attraction>=18&&own.boundary!=='closed',
  committed:facts.committed,former:!facts.committed&&pair.romance?.bond?.ex===true&&at(pair.romance.bond.lastEndedAt,now),
  climate,enabled};
}
const opportunities=Object.freeze([
 {id:'friend.reconnect',when:s=>s.reconnect,topic:'relationships',reason:'Давно не проводили время вместе'},
 {id:'friend.repair',when:s=>s.disagreement,topic:'conflict',reason:'После недавнего разногласия'},
 {id:'friend.support',when:s=>s.supportive,topic:'support',reason:'Уже есть опыт взаимной поддержки'},
 {id:'friend.playful',when:s=>s.playful,actionId:'friend.tease',reason:'Есть опыт дружеского юмора'},
 {id:'friend.leisure',when:s=>s.sharedLeisure,topic:'hobbies',reason:'Недавно занимались чем-то вместе'},
 {id:'romance.repair',when:s=>s.committed&&s.climate==='strained',actionId:'romance.repair',reason:'После ссоры можно попробовать поговорить'},
 {id:'romance.reconnect',when:s=>s.committed&&s.climate==='distant',actionId:'romance.checkin',reason:'Давно не уделяли друг другу внимания'},
 {id:'romance.care',when:s=>s.committed&&s.climate==='steady',actionId:'romance.tender',reason:'Можно выразить заботу без смены статуса'},
 {id:'romance.courting',when:s=>!s.committed&&!s.former&&s.ownInterest,actionId:'romance.flirt',reason:'Есть собственная симпатия; ответ неизвестен'}
]);
export function relationshipSuggestions(graph,a,b,now){
 const s=relationshipSituations(graph,a,b,now);
 if(!s)return [];
 return opportunities.filter(r=>r.when(s)&&(!r.actionId||s.enabled.has(r.actionId)))
  .map(({when,...r})=>({...r}));
}

/** Stable selection and truthful availability for the common relationship card.
 * The caller supplies adapter-specific actions, so physical CAS gaps cannot
 * accidentally become executable just because the graph permits them. */
export function relationshipPanelModel(graph,a,b,now,choices){
 const context=relationshipContext(graph,a,b,now);if(!context)return null;
 const actions=Array.isArray(choices)?choices:context.actions;
 const suggestions=relationshipSuggestions(graph,a,b,now)
  .filter(s=>!s.actionId||actions.some(x=>x.id===s.actionId&&x.enabled));
 return {...context,actions:actions.map(x=>({...x})),suggestions};
}
