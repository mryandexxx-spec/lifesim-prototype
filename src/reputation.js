/** LS14: sparse directional factual impressions, owned by the native social graph.
 * No relationship mutation, autonomy, public gossip, or historical backfill.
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
 'argue':Object.freeze({dimension:'conduct',sign:-1})
});
const own=(o,k)=>Object.hasOwn(o??{},k);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const key=(a,b)=>JSON.stringify([a,b]);
const pair=(g,a,b)=>g?.pairs?.[key(...[a,b].sort())];
const time=x=>Number.isFinite(x)&&x>=0&&x<=1e7;
const active=(r,now)=>time(now)&&time(r[1])&&r[1]<=now&&now-r[1]<REPUTATION_TTL;
const same=(e,r,a,b)=>e.seq===r[0]&&e.at===r[1]&&e.type===r[2]&&e.actorId===b&&e.targetId===a;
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
 if(rows.some(r=>r[0]===row[0]))return false;
 // Repeated same behavior on a single game day is evidence, not a way to farm reputation.
 if(rows.some(r=>r[2]===row[2]&&Math.floor(r[1]/1440)===Math.floor(row[1]/1440)))return false;
 store.byPair[k]=[...rows,row].sort(compare).slice(-REPUTATION_PAIR_LIMIT);return true;
}
export function recordReputationReceipt(graph,receipt){
 if(!receipt||!own(kinds,receipt.type)||!time(receipt.at)||!Number.isSafeInteger(receipt.seq)||receipt.seq<1||receipt.seq>=graph?.nextSeq)return false;
 const a=receipt.targetId,b=receipt.actorId,origin=[receipt.seq,receipt.at,receipt.type];
 const p=pair(graph,a,b);
 if(a===b||!graph.persons.includes(a)||!graph.persons.includes(b)||!p?.events?.some(e=>same(e,origin,a,b)))return false;
 const store=graph.reputation??{schema:1,byPair:{}};
 if(!insert(store,a,b,origin))return false;
 trim(store,receipt.at);if(Object.keys(store.byPair).length)graph.reputation=store;return true;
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
 trim(store,actualNow);return Object.keys(store.byPair).length?store:null;
}
export function reputationEvidence(graph,viewer,subject,now){
 if(viewer===subject||!graph?.persons?.includes(viewer)||!graph.persons.includes(subject)||!time(now))return [];
 return (graph.reputation?.byPair?.[key(viewer,subject)]??[]).filter(r=>active(r,now)).map(r=>({origin:r[0],at:r[1],kind:r[2],dimension:kinds[r[2]].dimension,sign:kinds[r[2]].sign,source:subject,direct:true}));
}
export function reputationContext(graph,viewer,subject,now){
 const evidence=reputationEvidence(graph,viewer,subject,now),dimensions={};
 for(const e of evidence){const d=dimensions[e.dimension]??{count:0,weight:0};d.count++;d.weight+=e.sign*2**(-(now-e.at)/REPUTATION_HALF_LIFE);dimensions[e.dimension]=d;}
 for(const d of Object.values(dimensions))d.weight=Math.max(-3,Math.min(3,d.weight));
 return {known:evidence.length>0,dimensions,evidence};
}
