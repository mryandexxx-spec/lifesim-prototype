/** LS-02: bounded contextual projections, no gameplay writes from discovery. */
import {getPair,availableSocialActions} from './social-graph.js';
import {residentIdsForSimulation} from './resident-activity-runtime.js';
import {addressedSocialPeers} from './resident-social-runtime.js';
import {residentHobbyAffinity} from './hobby-habits.js';
import {pendingActions} from './action-queue.js';
import {resolveActionFurniture} from './furniture-catalog.js';
import {quoteArtSale} from './art-market.js';
import {residentUnavailableForHome} from './career-work.js';
const DAY=1440,AGE=7*DAY,LIMIT=64;
const kinds=new Set(['intro','truce','drawing','sale']);
const person=(r,id)=>id==='alex'?r:id==='mira'?r.otherSim:r.population?.residentsById?.[id]?.actor;
const legacy=id=>id==='alex'||id==='mira';
const validId=id=>typeof id==='string'&&/^(alex|mira|resident_[1-9][0-9]{0,8})$/.test(id);
const token=x=>typeof x==='string'&&/^[a-zA-Z0-9._:@#-]{1,200}$/.test(x);
const time=x=>Number.isFinite(x)&&x>=0;
const fresh=(r,at)=>time(at)&&at<=r.minutes&&r.minutes-at<=AGE;
const key=o=>JSON.stringify([o.kind,o.actor,o.target,o.proof]);
const lane=o=>JSON.stringify([o.kind,o.actor,o.target]);
const blank=()=>({schema:1,enabled:true,decisions:[],notices:[]});
function state(r){return r.lifeOpportunities?.schema===1?r.lifeOpportunities:blank();}
function validDecision(r,d){
 return d&&kinds.has(d.kind)&&validId(d.actor)&&(d.target===null||validId(d.target)&&d.actor!==d.target)&&
 (['intro','truce'].includes(d.kind)===(d.target!==null))&&token(d.proof)&&time(d.at)&&d.at<=r.minutes&&time(d.changed)&&
 (fresh(r,d.at)||r.minutes-d.changed<3*DAY)&&
 d.changed>=d.at&&d.changed<=r.minutes&&['later','dismiss','queued'].includes(d.mode);
}
export function restoreLifeOpportunities(r,raw){
 delete r.lifeOpportunities;
 if(raw?.schema!==1||typeof raw.enabled!=='boolean'||!Array.isArray(raw.decisions)||raw.decisions.length>LIMIT)return;
 const seen=new Set(),decisions=[];
 for(const d of raw.decisions){if(!validDecision(r,d)||seen.has(key(d)))continue;seen.add(key(d));decisions.push({kind:d.kind,actor:d.actor,target:d.target,proof:d.proof,at:d.at,changed:d.changed,mode:d.mode});}
 const notices=Array.isArray(raw.notices)&&raw.notices.length<=LIMIT?raw.notices.filter(n=>validNotice(r,n)).map(n=>({actor:n.actor,key:n.key,at:n.at,read:n.read})):[];
 if(!raw.enabled||decisions.length||notices.length)r.lifeOpportunities={schema:1,enabled:raw.enabled,decisions,...(raw.notices!==undefined?{notices}:{} )};
}
export function opportunitiesEnabled(r){return state(r).enabled;}
export function setOpportunitiesEnabled(r,enabled){
 if(typeof enabled!=='boolean'||enabled===state(r).enabled)return false;
 r.lifeOpportunities={...state(r),enabled};return true;
}
function idle(r,id){
 const a=person(r,id);
 return !!a&&!residentUnavailableForHome(r,id)&&!a.action&&!a.activitySession&&!r.socialAction&&!r.additionalSocial&&
 !pendingActions(r.actionQueues,id).length&&['hunger','energy','bladder','hygiene'].every(k=>Number.isFinite(a.needs?.[k])&&a.needs[k]>20);
}
const conflict=new Set(['argue','conversation.argue','rival.taunt']);
const talk=new Set(['talk','conversation.talk','acquaint.chat']);
const content={
 intro:['Продолжить знакомство','Недавнее знакомство','Поговорить'],
 truce:['Сделать шаг навстречу','Недавний конфликт','Предложить перемирие'],
 drawing:['От интереса к делу','Рисование стало новым увлечением','Открыть рисование'],
 sale:['Первая работа на продажу','Создана собственная картина','Открыть картины']
};
function offer(r,kind,actor,target,proof,at,detail={}){
 if(!token(proof)||!fresh(r,at))return null;
 const [title,reason,action]=content[kind];
 const row={kind,actor,target,proof,at,title,reason,action,...detail};return {...row,key:key(row)};
}
function socialOffers(r,ids,out){
 for(const actor of ids){
  if(!idle(r,actor))continue;
  const peers=addressedSocialPeers(r,actor).filter(p=>p.ready&&ids.includes(p.id)&&idle(r,p.id));
  // The addressed runtime intentionally excludes the legacy pair; keep its native path.
  const other=actor==='alex'?'mira':'alex';
  if(legacy(actor)&&ids.includes(other)&&idle(r,other))peers.push({id:other,name:other==='alex'?'Алекс':'Мира'});
  for(const p of peers){
   const pair=getPair(r.socialGraph,actor,p.id),events=pair?.events||[];
   for(const kind of ['intro','truce']){
    const source=[...events].reverse().find(e=>kind==='intro'?e.type==='introduced':conflict.has(e.type));
    if(!source||source.actorId!==actor||source.targetId!==p.id)continue;
    if(events.some(e=>e.seq>source.seq&&(kind==='intro'?talk.has(e.type):e.type==='rival.truce'||e.type==='rival.truce.refused')))continue;
    if(kind==='truce'&&!availableSocialActions(r.socialGraph,actor,p.id,r.minutes).some(a=>a.id==='rival.truce'&&a.enabled))continue;
    const o=offer(r,kind,actor,p.id,'social:'+source.seq,source.at,{peer:p.name});
    if(o)out.push(o);
   }
  }
 }
}
function personalOffers(r,ids,out){
 for(const actor of ids){
  if(!idle(r,actor))continue;
  const a=person(r,actor),asp=r.lifeAspirations?.byResident?.[actor];
  const stamp=a.hobbyHabits?.experience?.drawing?.acquiredAt;
  const easel=resolveActionFurniture(r.world,'paint');
  if(easel&&Number.isSafeInteger(stamp)&&residentHobbyAffinity(a,actor,'drawing',r.minutes)===.5&&
     asp?.definitionId!=='creative'&&!(a.createdWorks||[]).length&&
     !r.lifeBiography?.byResident?.[actor]?.artwork){
   const o=offer(r,'drawing',actor,null,'interest:'+actor+':'+stamp,stamp/1000,{instanceId:easel.instanceId,action:legacy(actor)?'Открыть рисование':'Практиковаться',reason:legacy(actor)?content.drawing[1]:'Рисование стало новым увлечением · продолжить практику'});
   if(o)out.push(o);
  }
  if(!legacy(actor)||r.lifeBiography?.byResident?.[actor]?.sale)continue;
  const works=(a.createdWorks||[]).filter(w=>w.kind==='artwork'&&w.ownerId===actor&&fresh(r,w.createdAt)).sort((x,y)=>x.createdAt-y.createdAt);
  const w=works[0];if(!w||!['inventory','studio','wall'].includes(w.location)||w.location==='inventory'&&r.artMarket&&!quoteArtSale(r,actor,w.id).ok)continue;
  const o=offer(r,'sale',actor,null,'work:'+w.id,w.createdAt,{workId:w.id,reason:w.location==='inventory'?content.sale[1]:'Создана собственная картина · для продажи убери её в инвентарь'});if(o)out.push(o);
 }
}
function allRows(r){
 if(!opportunitiesEnabled(r))return [];
 const ids=residentIdsForSimulation(r).filter(x=>person(r,x)).slice(0,4);
 const history=state(r).decisions.filter(d=>validDecision(r,d));
 const out=[];socialOffers(r,ids,out);personalOffers(r,ids,out);
 const counts={},picked=[];
 for(const o of out.sort((a,b)=>b.at-a.at||(a.key<b.key?-1:a.key>b.key?1:0))){
  if(history.some(d=>key(d)===o.key&&(d.mode!=='later'||r.minutes-d.changed<DAY))||
     history.some(d=>lane(d)===lane(o)&&key(d)!==o.key&&r.minutes-d.changed<3*DAY)||
     history.length>=LIMIT||picked.length>=4||(counts[o.actor]||0)>=2)continue;
  picked.push(o);counts[o.actor]=(counts[o.actor]||0)+1;
 }
 return picked;
}
export function opportunityRows(r,id){return allRows(r).filter(o=>o.actor===id);}
function validNotice(r,n){return n&&validId(n.actor)&&typeof n.key==='string'&&n.key.length<=500&&typeof n.read==='boolean'&&fresh(r,n.at);}
/** An optional, durable, nonmodal marker. No change to simulation or RNG. */
export function markNewOpportunity(r){
 if(r.paused||!opportunitiesEnabled(r))return false;
 const prior=state(r),notices=(prior.notices||[]).filter(n=>validNotice(r,n));
 if(notices.length>=LIMIT||notices.some(n=>r.minutes-n.at<DAY))return false;
 const o=allRows(r).find(x=>!notices.some(n=>n.key===x.key));if(!o)return false;
 r.lifeOpportunities={...prior,notices:[...notices,{actor:o.actor,key:o.key,at:r.minutes,read:false}]};return true;
}
export function unreadOpportunityActor(r){
 if(!opportunitiesEnabled(r))return null;
 const notices=(state(r).notices||[]).filter(n=>validNotice(r,n)&&!n.read);
 if(!notices.length)return null;
 const visible=new Set(allRows(r).map(o=>o.key));
 return notices.findLast(n=>visible.has(n.key))?.actor??null;
}
export function readOpportunityMarker(r,id){
 const prior=state(r),notices=prior.notices||[];
 if(!notices.some(n=>n.actor===id&&!n.read))return false;
 r.lifeOpportunities={...prior,notices:notices.map(n=>n.actor===id?{...n,read:true}:n)};return true;
}
/** Only explicit user decisions write metadata. No reservation or reward. */
export function decideOpportunity(r,id,offerKey,mode){
 if(!['later','dismiss','queued'].includes(mode))return false;
 const o=opportunityRows(r,id).find(x=>x.key===offerKey);if(!o)return false;
 return rememberOpportunity(r,o,mode);
}
export function rememberOpportunity(r,o,mode){
 const d={kind:o.kind,actor:o.actor,target:o.target,proof:o.proof,at:o.at,changed:r.minutes,mode};
 if(!validDecision(r,d))return false;
 const prior=state(r),decisions=prior.decisions.filter(x=>validDecision(r,x)&&key(x)!==key(d));
 if(decisions.length>=LIMIT)return false;
 r.lifeOpportunities={...prior,decisions:[...decisions,d]};return true;
}
