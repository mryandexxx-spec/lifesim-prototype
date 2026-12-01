/** LS14: sparse directional factual impressions, owned by the native social graph.
 * No relationship mutation, autonomy, public broadcast, or historical backfill.
 * v1 optional field; rows carry canonical origin receipt identity and game time.
 */
export const REPUTATION_TTL=30*1440;
export const REPUTATION_HALF_LIFE=14*1440;
export const REPUTATION_PAIR_LIMIT=64;
export const REPUTATION_VIEWER_LIMIT=256;
export const REPUTATION_GLOBAL_LIMIT=2048;
const kinds=Object.freeze({
 'gift.accepted':Object.freeze({dimension:'consideration',sign:1}),
 'rival.truce':Object.freeze({dimension:'conduct',sign:1}),
 'rival.taunt':Object.freeze({dimension:'conduct',sign:-1}),
 'argue':Object.freeze({dimension:'conduct',sign:-1}),
 'family.fulfilled':Object.freeze({dimension:'reliability',sign:1}),
 'achievement.promotion':Object.freeze({dimension:'competence',sign:1}),
 'achievement.artwork':Object.freeze({dimension:'competence',sign:1}),
 'achievement.sale':Object.freeze({dimension:'competence',sign:1})
});
const own=(o,k)=>Object.hasOwn(o??{},k);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const key=(a,b)=>JSON.stringify([a,b]);
const pair=(g,a,b)=>g?.pairs?.[key(...[a,b].sort())];
const time=x=>Number.isFinite(x)&&x>=0&&x<=1e7;
const active=(r,now)=>time(now)&&time(r[1])&&r[1]<=now&&now-r[1]<REPUTATION_TTL;
const achievement=k=>typeof k==='string'&&k.startsWith('achievement.')&&own(kinds,k);
const conversation=e=>['conversation.talk','conversation.argue'].includes(e?.type);
const planReceipt=e=>['talk','conversation.talk','leisure.accepted'].includes(e?.type);
const directKind=k=>own(kinds,k)&&k!=='family.fulfilled'&&!achievement(k);
const same=(e,r,a,b)=>e.seq===r[0]&&e.at===r[1]&&(
 r[2]==='family.fulfilled'?planReceipt(e)&&e.reputationProof?.includes(r[2])&&
   ((e.actorId===b&&e.targetId===a)||(e.actorId===a&&e.targetId===b)):
 achievement(r[2])?conversation(e)&&e.actorId===b&&e.targetId===a&&e.reputationProof?.includes(r[2]):
 e.type===r[2]&&e.actorId===b&&e.targetId===a);
const canonical=(g,receipt)=>pair(g,receipt?.actorId,receipt?.targetId)?.events?.find(e=>e.seq===receipt?.seq&&e.at===receipt?.at&&e.type===receipt?.type&&e.actorId===receipt?.actorId&&e.targetId===receipt?.targetId);
export function restoreReputationProof(raw){
 return Array.isArray(raw)?[...new Set(raw.filter(x=>x==='family.fulfilled'||achievement(x)||Boolean(parseReputationAct(x))))].slice(0,8):[];
}
const annotate=(receipt,proof)=>{receipt.reputationProof=restoreReputationProof([...(receipt.reputationProof??[]),proof]);return receipt.reputationProof.includes(proof);};
const sameOrigin=(a,b)=>a[0]===b[0]&&a[2]===b[2];
const compare=(a,b)=>a[1]-b[1]||a[0]-b[0];
function decode(k){
 try{const a=JSON.parse(k);return Array.isArray(a)&&a.length===2&&a.every(x=>typeof x==='string')&&a[0]!==a[1]&&key(...a)===k?a:null;}catch{return null;}
}
function trim(store,now){
 const byViewer=new Map();let total=0;
 for(const [k,v] of Object.entries(store.byPair)){
  const ids=decode(k);if(!ids){delete store.byPair[k];continue;}
  const rows=v.filter(r=>active(r,now)).sort(compare).slice(-REPUTATION_PAIR_LIMIT);
  if(!rows.length){delete store.byPair[k];continue;}store.byPair[k]=rows;
  const list=byViewer.get(ids[0])??[];for(const row of rows)list.push({k,row});byViewer.set(ids[0],list);
 }
 const drop=({k,row})=>{const rows=store.byPair[k];if(!rows)return;const next=rows.filter(x=>x!==row);if(next.length)store.byPair[k]=next;else delete store.byPair[k];};
 const all=[];for(const list of byViewer.values()){list.sort((a,b)=>compare(a.row,b.row)||a.k.localeCompare(b.k));for(const e of list.slice(0,Math.max(0,list.length-REPUTATION_VIEWER_LIMIT)))drop(e);all.push(...list.slice(-REPUTATION_VIEWER_LIMIT));}
 total=all.length;if(total>REPUTATION_GLOBAL_LIMIT){all.sort((a,b)=>compare(a.row,b.row)||a.k.localeCompare(b.k));for(const e of all.slice(0,total-REPUTATION_GLOBAL_LIMIT))drop(e);}
}
function insert(store,viewer,subject,row){
 const k=key(viewer,subject),rows=store.byPair[k]??[];
 const previous=rows.find(r=>sameOrigin(r,row));
 if(previous&&!(previous.length>3&&row.length===3))return false;
 // Repeated same behavior on a single game day is evidence, not a way to farm reputation.
 if(rows.some(r=>!sameOrigin(r,row)&&r[2]===row[2]&&
   (achievement(row[2])||r.length===row.length&&Math.floor(r[1]/1440)===Math.floor(row[1]/1440))))return false;
 store.byPair[k]=[...rows.filter(r=>!sameOrigin(r,row)),row].sort(compare).slice(-REPUTATION_PAIR_LIMIT);return true;
}
export function recordReputationReceipt(graph,receipt){
 if(!receipt||!directKind(receipt.type)||!time(receipt.at)||!Number.isSafeInteger(receipt.seq)||receipt.seq<1||receipt.seq>=graph?.nextSeq)return false;
 const a=receipt.targetId,b=receipt.actorId,origin=[receipt.seq,receipt.at,receipt.type];
 const p=pair(graph,a,b);
 if(a===b||!graph.persons.includes(a)||!graph.persons.includes(b)||!p?.events?.some(e=>same(e,origin,a,b)))return false;
 const store=graph.reputation??{schema:1,byPair:{}};
 if(!insert(store,a,b,origin))return false;
 trim(store,receipt.at);if(Object.keys(store.byPair).length)graph.reputation=store;return true;
}
/** Observe an actually archived LS09 pair plan, never proposals, cancellations
 * or unattributed absence. Exact native receipt + accepted attendance required.
 */
export function recordFulfilledPlanReputation(root,receipt,planId,revision){
 const g=root?.socialGraph,e=canonical(g,receipt);
 if(!e||!planReceipt(e)||e.at>root.minutes||root.minutes-e.at>1)return false;
 const ids=[e.actorId,e.targetId].sort(),p=root.familyPlans?.history?.find(p=>p.id===planId&&p.revision===revision&&p.status==='fulfilled'&&p.proof==='social:'+e.seq&&p.closedAt===e.at);
 if(!p||JSON.stringify(p.participants)!==JSON.stringify(ids)||JSON.stringify(p.attended)!==JSON.stringify(ids)||!ids.every(id=>p.accepted.includes(id)))return false;
 const store=g.reputation??{schema:1,byPair:{}};
 if(!annotate(e,'family.fulfilled'))return false;
 let changed=false;
 for(const [a,b] of [ids,[...ids].reverse()])changed=insert(store,a,b,[e.seq,e.at,'family.fulfilled'])||changed;
 if(changed){trim(store,e.at);g.reputation=store;}return changed;
}
const disclosures=Object.freeze({'career.context.promotion':'promotion','hobbies.context.art':'artwork','hobbies.context.sale':'sale'});
/** Actual voluntary self-disclosure of an existing first biography milestone.
 * The underlying fact is not publicly visible. A refusal/cancel/preview writes
 * nothing. Distinct tellers of the same first milestone never stack credit.
 */
export function recordAchievementDisclosures(root,receipt,turns){
 const g=root?.socialGraph,e=canonical(g,receipt);
 if(!e||!conversation(e)||e.at!==root.minutes)return false;
 const store=g.reputation??{schema:1,byPair:{}};let changed=false;
 for(const t of turns??[]){
  if(t?.accepted!==true||!own(disclosures,t.id))continue;
  const k=disclosures[t.id],fact=root.lifeBiography?.byResident?.[e.actorId]?.[k],kind='achievement.'+k;
  if(!fact||!time(fact.at)||fact.at>e.at||e.at-fact.at>7*1440||typeof fact.proof!=='string'||!fact.proof)continue;
  if(!annotate(e,kind))continue;
  changed=insert(store,e.targetId,e.actorId,[e.seq,e.at,kind])||changed;
 }
 if(changed){trim(store,e.at);g.reputation=store;}return changed;
}
/** Old saves have no field. Never reconstruct impressions from prior events.
 * For an evicted origin, enforce pair ownership and sequence/time bounds.
 * localStorage is not authenticated: this is corruption protection, not anti-tamper.
 */
export function restoreReputation(graph,raw,now=null,allowed=null){
 if(raw?.schema!==1||!record(raw.byPair))return null;
 const people=new Set(Array.isArray(allowed)?allowed.filter(id=>graph.persons.includes(id)):graph.persons);
 const actualNow=time(now)?now:Object.values(graph.pairs).reduce((max,p)=>time(p.lastAt)?Math.max(max,p.lastAt):max,0);
 const retained=new Map();for(const p of Object.values(graph.pairs))for(const e of p.events??[])retained.set(e.seq,e);
 const store={schema:1,byPair:{}};
 let scanned=0;
 for(const [k,rows] of Object.entries(raw.byPair)){
  if(scanned++>=REPUTATION_GLOBAL_LIMIT*2)break;
  const ids=decode(k);if(!ids||!ids.every(id=>people.has(id))||!Array.isArray(rows))continue;
  const [a,b]=ids,p=pair(graph,a,b);if(!p||!time(p.lastAt)||!time(p.metAt))continue;
  const oldest=p.events?.[0]?.seq;
  for(const row of rows.slice(-REPUTATION_PAIR_LIMIT*2)){
   if(!Array.isArray(row)||row.length!==3||!Number.isSafeInteger(row[0])||row[0]<1||row[0]>=graph.nextSeq||!active(row,actualNow)||row[1]<p.metAt||row[1]>p.lastAt||!own(kinds,row[2]))continue;
   const live=retained.get(row[0]);
   // Missing proof is allowed only after the canonical pair's full ring evicted it.
   if(live?!same(live,row,a,b):!(p.events.length===32&&Number.isSafeInteger(oldest)&&row[0]<oldest&&row[1]<=p.events[0].at))continue;
   insert(store,a,b,[...row]);
  }
 }
 // Second pass: reports carry original witness, immediate teller and delivery receipt.
 // No reconstruction from conversations in old saves.
 scanned=0;
 for(const [k,rows] of Object.entries(raw.byPair)){
  if(scanned++>=REPUTATION_GLOBAL_LIMIT*2)break;
  const ids=decode(k);if(!ids||!ids.every(id=>people.has(id))||!Array.isArray(rows))continue;
  const [a,b]=ids;
  for(const row of rows.slice(-REPUTATION_PAIR_LIMIT*2)){
   if(!Array.isArray(row)||row.length!==7||!Number.isSafeInteger(row[0])||row[0]<1||row[0]>=graph.nextSeq||!active(row,actualNow)||!own(kinds,row[2]))continue;
   const [origin,at,kind,witness,source,via,reportedAt]=row;
   if(!people.has(witness)||!people.has(source)||witness===b||witness===a||source===b||source===a||!Number.isSafeInteger(via)||via<=origin||via>=graph.nextSeq||!time(reportedAt)||reportedAt<at||reportedAt>actualNow)continue;
   const op=pair(graph,witness,b),dp=pair(graph,a,source);
   const proof=(p,seq,when,match)=>{if(!p||!time(p.metAt)||!time(p.lastAt)||when<p.metAt||when>p.lastAt)return false;const live=retained.get(seq);return live?match(live):p.events.length===32&&seq<p.events[0].seq&&when<=p.events[0].at;};
   if(!proof(op,origin,at,e=>same(e,row,witness,b))||!proof(dp,via,reportedAt,e=>e.actorId===source&&e.targetId===a&&e.at===reportedAt&&conversation(e)&&e.reputationProof?.includes('gossip.rep.'+b+'.'+origin+'.'+kind)))continue;
   insert(store,a,b,[...row]);
  }
 }
 trim(store,actualNow);return Object.keys(store.byPair).length?store:null;
}
export function reputationEvidence(graph,viewer,subject,now){
 if(viewer===subject||!graph?.persons?.includes(viewer)||!graph.persons.includes(subject)||!time(now))return [];
 return (graph.reputation?.byPair?.[key(viewer,subject)]??[]).filter(r=>active(r,now)).map(r=>({origin:r[0],at:r[1],kind:r[2],dimension:kinds[r[2]].dimension,sign:kinds[r[2]].sign,source:r.length===3?subject:r[4],witness:r.length===3?viewer:r[3],direct:r.length===3&&!achievement(r[2]),...(r.length===3&&achievement(r[2])?{selfDisclosed:true}:{}),reportedAt:r.length===3?r[1]:r[6]}));
}
export function reputationContext(graph,viewer,subject,now){
 const evidence=reputationEvidence(graph,viewer,subject,now),dimensions={};
 for(const e of evidence){const d=dimensions[e.dimension]??{count:0,directCount:0,directWeight:0,reportedWeight:0,weight:0};d.count++;const w=e.sign*2**(-(now-e.at)/REPUTATION_HALF_LIFE);if(e.direct){d.directCount++;d.directWeight+=w;}else d.reportedWeight+=w*.35;dimensions[e.dimension]=d;}
 for(const d of Object.values(dimensions)){d.directWeight=Math.max(-3,Math.min(3,d.directWeight));d.reportedWeight=Math.max(-1,Math.min(1,d.reportedWeight));d.weight=d.directCount?d.directWeight:d.reportedWeight;}
 return {known:evidence.length>0,dimensions,evidence};
}

const reportId=(subject,e)=>'gossip.rep.'+subject+'.'+e.origin+'.'+e.kind;
export function parseReputationAct(id){
 const m=typeof id==='string'&&/^gossip\.rep\.([a-zA-Z][a-zA-Z0-9_-]{0,47})\.([1-9][0-9]{0,8})\.(gift\.accepted|rival\.truce|rival\.taunt|argue|family\.fulfilled|achievement\.(?:promotion|artwork|sale))$/.exec(id);
 return m?{subject:m[1],origin:Number(m[2]),kind:m[3]}:null;
}
export function reputationReportEvidence(graph,speaker,listener,id,now){
 const p=parseReputationAct(id);if(!p||speaker===listener||p.subject===speaker||p.subject===listener||!graph?.persons?.includes(listener)||!graph.persons.includes(speaker))return null;
 const familiar=pair(graph,listener,p.subject);
 if(!time(familiar?.metAt)||familiar.metAt>now)return null;
 const e=reputationEvidence(graph,speaker,p.subject,now).find(e=>e.origin===p.origin&&e.kind===p.kind);
 if(!e||e.witness===listener||reputationEvidence(graph,listener,p.subject,now).some(x=>x.origin===e.origin&&x.kind===e.kind||achievement(e.kind)&&x.kind===e.kind))return null;
 return {...e,subject:p.subject};
}
export function reputationReportChoices(graph,speaker,listener,now){
 if(!graph?.reputation?.byPair)return [];
 const out=[];
 for(const k of Object.keys(graph.reputation.byPair)){
  const ids=decode(k);if(!ids||ids[0]!==speaker)continue;
  for(const e of reputationEvidence(graph,speaker,ids[1],now)){
   const id=reportId(ids[1],e);if(reputationReportEvidence(graph,speaker,listener,id,now))out.push({id,at:e.at});
  }
 }
 return out.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,4).map(x=>x.id);
}
const phrases=Object.freeze({
 'gift.accepted':'подарил подарок, который был принят',
 'rival.truce':'предложил примирение, и оно состоялось',
 'rival.taunt':'насмехался над собеседником',
 'argue':'вступил в спор',
 'family.fulfilled':'выполнил согласованный совместный план',
 'achievement.promotion':'рассказал о повышении на работе',
 'achievement.artwork':'рассказал о своей картине',
 'achievement.sale':'рассказал о продаже своей картины'
});
export function reputationAct(id,name='Этот знакомый',indirect=false){
 const p=parseReputationAct(id);if(!p)return null;
 return {label:'Рассказать о поступке: '+name+' — '+phrases[p.kind],line:(indirect?'Мне рассказывали, что ':'По собственному опыту знаю: ')+name+' '+phrases[p.kind]+'.',yes:'Спасибо, учту. Но лучше составлю собственное мнение.',no:'Я не хочу обсуждать чужие поступки.',tone:'neutral',weight:2,minLevel:0,branch:'any'};
}
// Only accepted, explicitly selected report acts in a committed native conversation.
// The caller passes the credited turns from the existing settlement path.
export function settleReputationReports(graph,receipt,turns){
 if(!receipt||!['conversation.talk','conversation.argue'].includes(receipt.type)||!pair(graph,receipt.actorId,receipt.targetId)?.events.some(e=>e.seq===receipt.seq&&e.at===receipt.at&&e.type===receipt.type&&e.actorId===receipt.actorId&&e.targetId===receipt.targetId))return false;
 let changed=false;
 for(const t of turns??[]){
  if(t?.accepted!==true)continue;
  const e=reputationReportEvidence(graph,receipt.actorId,receipt.targetId,t.id,receipt.at);if(!e)continue;
  const store=graph.reputation, row=[e.origin,e.at,e.kind,e.witness,receipt.actorId,receipt.seq,receipt.at];
  if(!annotate(canonical(graph,receipt),t.id))continue;
  if(insert(store,receipt.targetId,e.subject,row)){trim(store,receipt.at);changed=true;}
 }
 return changed;
}

/** Stable, factual card rows; no numeric reputation bar or live score in UI. */
export function reputationNotes(graph,viewer,subject,now){
 const rows=reputationEvidence(graph,viewer,subject,now).sort((a,b)=>b.at-a.at||b.origin-a.origin);
 const selected=[];
 for(const e of rows)if(!selected.some(x=>x.dimension===e.dimension&&x.direct===e.direct))selected.push(e);
 return selected.slice(0,4).map(e=>({
  direct:e.direct,source:e.source,at:e.at,...(e.selfDisclosed?{selfDisclosed:true}:{}),
  text:({'gift.accepted':'Подарок был принят','rival.truce':'Состоялось примирение','rival.taunt':'Была насмешка','argue':'Был спор','family.fulfilled':'Выполнен согласованный план','achievement.promotion':'Повышение на работе','achievement.artwork':'Создание картины','achievement.sale':'Продажа картины'})[e.kind]
 }));
}
/** Only ranks already eligible discretionary company. Personal experience
 * dominates hearsay per dimension; personality changes weight, not facts. */
export function reputationCompanyBias(graph,viewer,subject,now,axes){
 const {dimensions}=reputationContext(graph,viewer,subject,now);
 const conduct=dimensions.conduct?.weight??0,care=dimensions.consideration?.weight??0;
 const empathy=Number.isFinite(axes?.empathy)?axes.empathy:.5;
 return Math.max(-2,Math.min(2,(conduct+care*.65+(dimensions.reliability?.weight??0)*.5+(dimensions.competence?.weight??0)*.2)*(.6+empathy)));
}
