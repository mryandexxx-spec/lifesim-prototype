import {newSocialGraph,getPair,applySocialEvent,restoreSocialGraph} from '../src/social-graph.js';
const DAY=1440,TTL=30*DAY,CAP=64,GLOBAL=2048;
const assert=(x,msg)=>{if(!x)throw Error(msg);};
const clone=x=>JSON.parse(JSON.stringify(x));
const key=(viewer,subject)=>viewer+'|'+subject;
const signs={'gift.accepted':1,'friend.confide':1,'argue':-1,'conversation.argue':-1};
const has=(g,r)=>r&&getPair(g,r.actorId,r.targetId)?.events.some(e=>e.seq===r.seq&&e.type===r.type&&e.at===r.at&&e.actorId===r.actorId&&e.targetId===r.targetId);
const valid=(g,r,now)=>has(g,r)&&Number.isFinite(r.at)&&r.at>=0&&r.at<=now&&Object.hasOwn(signs,r.type);
const active=(e,now)=>e.at<=now&&now-e.at<TTL;
const score=(rows,now,decay)=>rows.filter(e=>active(e,now)).reduce((n,e)=>n+e.sign*(e.direct?1:.35)*(decay==='linear'?1-(now-e.at)/TTL:2**(-(now-e.at)/(14*DAY))),0);
// Prototype only. Independent origin identity; transfer must be explicitly opted in,
// and tied to a real conversation receipt. A native gossip line is not yet a transfer API.
export class Sparse{
 constructor(){this.rows=new Map();}
 put(e,now){const k=key(e.viewer,e.subject),rows=(this.rows.get(k)||[]).filter(r=>active(r,now));const prior=rows.find(r=>r.origin===e.origin);
 if(prior&&(!e.direct||prior.direct))return false;
 const next=rows.filter(r=>r.origin!==e.origin);next.push(e);next.sort((a,b)=>a.at-b.at||a.origin-b.origin);this.rows.set(k,next.slice(-CAP));
 for(const [k,v] of this.rows){if(v.every(r=>!active(r,now)))this.rows.delete(k);}
 while([...this.rows.values()].reduce((n,v)=>n+v.length,0)>GLOBAL){let oldest=null;for(const [k,v] of this.rows){if(!oldest||v[0].at<oldest[1].at)oldest=[k,v[0]];}const v=this.rows.get(oldest[0]).slice(1);v.length?this.rows.set(oldest[0],v):this.rows.delete(oldest[0]);}return true;}
 direct(g,r,now){if(!valid(g,r,now))return false;return this.put({viewer:r.targetId,subject:r.actorId,origin:r.seq,at:r.at,sign:signs[r.type],direct:true,source:r.actorId,kind:r.type,originTarget:r.targetId,via:0,reportAt:r.at},now);}
 transfer(g,r,speaker,listener,subject,origin,accepted,now){if(!accepted||!has(g,r)||r.type!=='conversation.talk'||r.actorId!==speaker||r.targetId!==listener||r.at>now||listener===subject||speaker===subject)return false;
 const e=(this.rows.get(key(speaker,subject))||[]).find(e=>e.origin===origin&&active(e,now)&&e.at<=r.at);if(!e)return false;
 return this.put({...e,viewer:listener,direct:false,source:speaker,via:r.seq,reportAt:r.at},now);}
 query(viewer,subject,now,decay='exp'){return score(this.rows.get(key(viewer,subject))||[],now,decay);}
 save(){return JSON.stringify([...this.rows.values()].flatMap(rows=>rows.map(e=>[e.viewer,e.subject,e.origin,e.at,e.kind,e.originTarget,e.direct?1:0,e.source,e.via,e.reportAt])));}
}

// Prototype restore: old/malformed data is empty; retained origins must match
// canonical receipts while available. Expired native receipt snapshots are
// structurally validated, not cryptographic proof against save tampering.
export function restoreSparse(raw,g,now,allowed=g.persons){
 const s=new Sparse();if(!Array.isArray(raw)||!Number.isFinite(now)||!Array.isArray(allowed))return s;
 const known=new Set(allowed.filter(id=>g.persons.includes(id))),live=new Map();
 for(const p of Object.values(g.pairs))for(const r of p.events)live.set(r.seq,r);
 const exact=(seq,a,b,type,at)=>{const r=live.get(seq);return r?r.actorId===a&&r.targetId===b&&r.type===type&&r.at===at:!!getPair(g,a,b);};
 for(const row of raw.slice(0,GLOBAL*2)){
  if(!Array.isArray(row)||row.length!==10)continue;
  const [viewer,subject,origin,at,kind,originTarget,direct,source,via,reportAt]=row;
  if(![viewer,subject,originTarget,source].every(id=>known.has(id))||viewer===subject||subject===originTarget||!Object.hasOwn(signs,kind)||!Number.isSafeInteger(origin)||origin<1||origin>=g.nextSeq||!Number.isFinite(at)||at<0||!active({at},now)||![0,1].includes(direct)||!exact(origin,subject,originTarget,kind,at))continue;
  if(direct===1){if(viewer!==originTarget||source!==subject||via!==0||reportAt!==at)continue;}
  else if(source===subject||source===viewer||!Number.isSafeInteger(via)||via<=origin||via>=g.nextSeq||!Number.isFinite(reportAt)||reportAt<at||reportAt>now||!exact(via,source,viewer,'conversation.talk',reportAt))continue;
  s.put({viewer,subject,origin,at,kind,originTarget,direct:direct===1,source,via,reportAt,sign:signs[kind]},now);
 }return s;
}

// Independent chronological replay over only the native receipts still available.
// Disclosure tokens are experimental (no native reputation report act in current game).
function replay(g,disclosures,now){const rows=[];const receipts=Object.values(g.pairs).flatMap(p=>p.events).sort((a,b)=>a.seq-b.seq);
 for(const r of receipts){if(valid(g,r,now))rows.push({viewer:r.targetId,subject:r.actorId,origin:r.seq,at:r.at,sign:signs[r.type],direct:true});
 for(const d of disclosures.filter(d=>d.seq===r.seq&&d.accepted&&r.type==='conversation.talk'&&r.actorId===d.speaker&&r.targetId===d.listener&&d.subject!==d.listener&&d.subject!==d.speaker)){
 const e=rows.find(e=>e.viewer===d.speaker&&e.subject===d.subject&&e.origin===d.origin&&active(e,r.at));if(e&&!rows.some(v=>v.viewer===d.listener&&v.subject===d.subject&&v.origin===d.origin))rows.push({...e,viewer:d.listener,direct:false});}}
 return rows;}
function oracle(origins,reports,viewer,subject,now,decay){let total=0;for(const o of origins){if(o.actorId!==subject||!active(o,now))continue;let reachable=new Set([o.targetId]);for(const r of reports){if(r.origin===o.seq&&r.accepted&&r.subject===subject&&r.at>=o.at&&r.at<=now&&r.at-o.at<TTL&&r.speaker!==subject&&r.listener!==subject&&reachable.has(r.speaker))reachable.add(r.listener);}
 if(reachable.has(viewer)){let age=now-o.at;total+=signs[o.type]*(viewer===o.targetId?1:.35)*(decay==='linear'?1-age/TTL:2**(-age/(14*DAY)));}}return total;}
const near=(a,b)=>Math.abs(a-b)<1e-10;
const quant=(v,p)=>[...v].sort((a,b)=>a-b)[Math.min(v.length-1,Math.floor(v.length*p))];
export function compare(){
 const ids=['alex','mira','resident_3','resident_4'];const g=newSocialGraph(ids),s=new Sparse(),origins=[],reports=[];
 let at=480;
 const issue=(a,b,type)=>{const r=applySocialEvent(g,{actorId:a,targetId:b,type,at});assert(r,'native receipt '+type);return r;};
 const give=issue(ids[0],ids[1],'gift.accepted');origins.push(give);assert(s.direct(g,give,at),'direct');assert(!s.direct(g,give,at),'duplicate');
 assert(!s.direct(g,{...give,seq:999999},at),'forged');
 const refusal=issue(ids[0],ids[1],'gift.refused');assert(!s.direct(g,refusal,at),'ordinary refusal not scored');
 const disclose=(a,b,accepted=true)=>{at+=200;const r=issue(a,b,'conversation.talk'),d={seq:r.seq,speaker:a,listener:b,subject:ids[0],origin:give.seq,accepted,at};reports.push(d);return s.transfer(g,r,a,b,d.subject,d.origin,accepted,at);};
 assert(!disclose(ids[1],ids[2],false),'refused disclosure');assert(s.query(ids[2],ids[0],at)===0,'privacy');
 assert(disclose(ids[1],ids[2]),'explicit transfer');assert(!disclose(ids[2],ids[1]),'circle');assert(!disclose(ids[1],ids[2]),'repeat');
 assert(s.query(ids[3],ids[0],at)===0,'no omniscience');
 const conflict=issue(ids[0],ids[2],'argue');origins.push(conflict);assert(s.direct(g,conflict,at),'contrary direct');
 assert(s.query(ids[2],ids[0],at)<0,'direct dominates');
 for(const d of ['linear','exp'])for(const v of ids)assert(near(s.query(v,ids[0],at,d),oracle(origins,reports,v,ids[0],at,d)),'oracle parity');
 const replayBefore=replay(g,reports,at);assert(near(score(replayBefore.filter(e=>e.viewer===ids[2]&&e.subject===ids[0]),at,'exp'),s.query(ids[2],ids[0],at)),'replay before eviction');
 const restored=restoreSocialGraph(clone(g),ids);assert(has(restored,give),'native reload');
 // Push the original evidence out of the existing bounded pair receipt history.
 for(let i=0;i<40;i++){at+=10;issue(ids[0],ids[1],'talk');}
 assert(!has(g,give),'native receipt evicted');
 const replayAfter=score(replay(g,reports,at).filter(e=>e.viewer===ids[1]&&e.subject===ids[0]),at,'exp');
 assert(replayAfter===0&&s.query(ids[1],ids[0],at)>0,'bounded replay loses fact');
 assert(s.query(ids[1],ids[0],give.at+TTL)===0,'expiry');
 const stored=JSON.parse(s.save()),reload=restoreSparse(stored,restoreSocialGraph(clone(g),ids),at);
 for(const v of ids)assert(near(s.query(v,ids[0],at),reload.query(v,ids[0],at)),'restore after eviction '+v);
 assert(restoreSparse(undefined,g,at).save()==='[]','old save');
 const directRow=stored.find(r=>r[0]===ids[1]&&r[1]===ids[0]);
 const forged=[...directRow];forged[2]=g.nextSeq;
 const future=[...directRow];future[3]=at+1;
 const wrong=[...directRow];wrong[0]=ids[3];
 assert(restoreSparse([forged,future,wrong],g,at).save()==='[]','corrupt restore');
 assert(restoreSparse(stored,g,at,ids.filter(id=>id!==ids[1])).query(ids[1],ids[0],at)===0,'deleted identity');
 assert(restoreSparse([...stored,...stored],g,at).save()===reload.save(),'restore dedup');
 const timing=[];for(const days of [7,30,365]){
 const t=new Sparse(),gg=newSocialGraph(Array.from({length:512},(_,i)=>'person_'+i)),seen=[];
 for(let i=0;i<days*8;i++){const a='person_'+(i%48),b='person_'+(48+i%4),now=i*180;let r=applySocialEvent(gg,{actorId:a,targetId:b,type:i%5?'gift.accepted':'argue',at:now});assert(r,'stress native');let start=performance.now();t.direct(gg,r,now);let settle=performance.now()-start;start=performance.now();t.query(b,a,now);seen.push([settle,performance.now()-start]);}
 const now=(days*8-1)*180;let n=0;for(const v of t.rows.values())n+=v.length;assert(n<=GLOBAL,'global cap');
 timing.push({days,rows:n,bytes:new TextEncoder().encode(t.save()).length,settleP95:quant(seen.map(x=>x[0]),.95),queryP50:quant(seen.map(x=>x[1]),.5),queryP95:quant(seen.map(x=>x[1]),.95)});
 }
 // Typical four-person 30-day fixture, eight native receipts/day.
 const tg=newSocialGraph(ids),ts=new Sparse();for(let i=0;i<240;i++){const a=ids[i%4],b=ids[(i%4+1+Math.floor(i/4)%3)%4],now=i*180;const r=applySocialEvent(tg,{actorId:a,targetId:b,type:'gift.accepted',at:now});assert(r,'typical receipt');ts.direct(tg,r,now);}
 const bytes=new TextEncoder().encode(ts.save()).length;assert(bytes<=32768,'typical state budget '+bytes);
 return {nativeReceiptEviction:true,globalScalarNegativeControl:s.query(ids[3],ids[0],at)===0&&s.query(ids[1],ids[0],at)>0,oracleParity:true,typicalBytes:bytes,timing,limitations:'prototype only; explicit disclosure token is not a native dialogue act; save restoration and full witness/privacy integration not qualified'};
}
