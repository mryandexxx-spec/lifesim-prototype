/** LS07: read-only relationship projection. The social graph remains the
 * sole authority for receipts, statuses, consent and effects. No saved data. */
import {getPair,relationSummary,availableSocialActions,socialKnowledgeNotes,socialCommunicationNotes} from './social-graph.js';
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
  episodes:latestEpisodes(pair,a,now,3),unresolved:wound.unresolved,
  known:facts.met?socialKnowledgeNotes(graph,a,b,4):[],
  cues:facts.met?socialCommunicationNotes(graph,a,b,3):[],
  habits:pairSocialHabits(pair,a,now),
  // Eligibility remains native and must be rechecked at execution.
  actions:availableSocialActions(graph,a,b,now).map(x=>({...x}))};
}
