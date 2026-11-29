import {recordChainInterest} from './life-chains.js';
/** LS-01: first factual life stories; passive, bounded and root-v1 optional. */
import {calendarAt,parseCivilDate} from './calendar-core.js';
export const STORY_LIMIT=64,STORY_PENDING_LIMIT=64;
const AGE=30*1440;
const defs=Object.freeze({
 introduction:['introduced','talk','Знакомство продолжилось'],
 truce:['conflict','truce','Первый шаг к примирению'],
 career:['hire','promotion','От трудоустройства до повышения'],
 drawing:['interest','first-artwork','От увлечения к первой картине'],
 artSale:['artwork','sale','Первая картина нашла покупателя']
});
const id=x=>typeof x==='string'&&/^(alex|mira|resident_[1-9][0-9]{0,8})$/.test(x);
const token=x=>typeof x==='string'&&x.length>0&&x.length<=200&&/^[a-zA-Z0-9._:@#-]+$/.test(x);
const current=r=>r?.lifeStories?.schema===1?r.lifeStories:null;
const blank=()=>({schema:1,socialThrough:0,pending:[],completed:[]});
const pairTypes=new Set(['introduction','truce']);
const has=(x,k)=>Object.hasOwn(x||{},k);
function owners(root){const d=root?.population?.linksByResident?.alex?.dwellingId;return ['alex','mira',...Object.keys(root?.population?.residentsById||{}).filter(x=>id(x)&&root.population.residentsById[x]?.id===x&&root.population.linksByResident?.[x]?.dwellingId===d)].filter(x=>x==='alex'||(x==='mira'?root?.otherSim:root?.population?.residentsById?.[x]?.actor)).slice(0,4);}
const key=e=>JSON.stringify([e.story,e.owners]);
const same=(a,b)=>a.story===b.story&&a.context===b.context&&key(a)===key(b);
const eventValid=(e,root)=>e&&has(defs,e.story)&&Array.isArray(e.owners)&&e.owners.length===(pairTypes.has(e.story)?2:1)&&e.owners.every(id)&&new Set(e.owners).size===e.owners.length&&e.owners.join(',')===[...e.owners].sort().join(',')&&defs[e.story].slice(0,2).includes(e.kind)&&token(e.context)&&token(e.proof)&&Number.isFinite(e.at)&&e.at>=0&&e.at<=root.minutes&&typeof e.date==='string'&&!!parseCivilDate(e.date);
const copy=e=>({story:e.story,owners:[...e.owners],kind:e.kind,context:e.context,proof:e.proof,at:e.at,date:e.date});
const match=(a,b,root)=>eventValid(a,root)&&eventValid(b,root)&&same(a,b)&&a.kind===defs[a.story][0]&&b.kind===defs[b.story][1]&&a.at<=b.at&&b.at-a.at<=AGE&&a.proof!==b.proof;
export function restoreLifeStories(root,raw){
 delete root.lifeStories;
 if(raw?.schema!==1||!Number.isSafeInteger(raw.socialThrough)||raw.socialThrough<0||raw.socialThrough>=(root.socialGraph?.nextSeq??1)||!Array.isArray(raw.pending)||raw.pending.length>STORY_PENDING_LIMIT||!Array.isArray(raw.completed)||raw.completed.length>STORY_LIMIT)return;
 const keys=new Set(),pending=[],completed=[];
 for(const s of raw.completed){if(!match(s?.from,s?.to,root)||keys.has(key(s.to)))continue;keys.add(key(s.to));completed.push({from:copy(s.from),to:copy(s.to)});}
 for(const e of raw.pending){if(!eventValid(e,root)||e.kind!==defs[e.story][0]||root.minutes-e.at>AGE||keys.has(key(e)))continue;keys.add(key(e));pending.push(copy(e));}
 if(pending.length||completed.length||raw.socialThrough)root.lifeStories={schema:1,socialThrough:raw.socialThrough,pending,completed};
}
function observe(root,story,kind,ids,context,proof,socialSeq=null){
 if(!has(defs,story)||!ids.every(x=>owners(root).includes(x)))return false;
 const s=current(root)||blank();
 if(socialSeq!==null&&(!Number.isSafeInteger(socialSeq)||socialSeq<=s.socialThrough))return false;
 let date;try{date=calendarAt(root.calendar,root.minutes).iso;}catch{return false;}
 const e={story,kind,owners:[...ids].sort(),context,proof,at:root.minutes,date};
 if(!eventValid(e,root))return false;
 const k=key(e);
 let pending=s.pending.filter(x=>root.minutes-x.at<=AGE),completed=s.completed;
 const a=pending.find(x=>key(x)===k);
 if(!completed.some(x=>key(x.to)===k)&&completed.length<STORY_LIMIT){
  if(kind===defs[story][0]){
   if(!a||a.proof!==proof){pending=pending.filter(x=>key(x)!==k);pending=[...pending,e].slice(-STORY_PENDING_LIMIT);}
  }else if(a&&match(a,e,root)){completed=[...completed,{from:a,to:e}];pending=pending.filter(x=>key(x)!==k);}
 }
 if(socialSeq===null&&completed===s.completed&&pending.length===s.pending.length&&pending.every((x,i)=>x===s.pending[i]))return false;
 root.lifeStories={schema:1,socialThrough:socialSeq??s.socialThrough,pending,completed};return true;
}
export function recordStorySocial(root,receipt){
 const a=receipt?.actorId,b=receipt?.targetId;
 if(!id(a)||!id(b)||a===b||receipt.at!==root.minutes)return false;
 const p=root.socialGraph?.pairs?.[JSON.stringify([a,b].sort())],e=p?.events?.at(-1);
 if(!e||e.seq!==receipt.seq||e.actorId!==a||e.targetId!==b||e.type!==receipt.type||e.at!==receipt.at)return false;
 const map={introduced:['introduction','introduced'],talk:['introduction','talk'],argue:['truce','conflict'],'conversation.argue':['truce','conflict'],'rival.taunt':['truce','conflict'],'rival.truce':['truce','truce']};
 const t=has(map,e.type)?map[e.type]:null;
 return t?observe(root,...t,[a,b],'social','social:'+e.seq,e.seq):false;
}
// All non-social calls originate at native, once-only GC08/LP11 settlement.
export function recordStoryDrawing(root,id,tag,stamp){
 if(tag!=='drawing'||stamp!==Math.round(root.minutes*1000))return false;
 recordChainInterest(root,id,stamp);
 return observe(root,'drawing','interest',[id],'drawing','interest:'+id+':'+stamp);
}
export function recordStoryArtwork(root,id,work){
 observe(root,'drawing','first-artwork',[id],'drawing','first-work:'+work.id);
 return observe(root,'artSale','artwork',[id],work.id,'work:'+work.id);
}
export function recordStorySale(root,id,work,entry){return observe(root,'artSale','sale',[id],work.id,'sale:'+entry.id);}
export function recordStoryCareer(root,id,key,c){
 if(!['hire','promotion'].includes(key))return false;
 return observe(root,'career',key,[id],c.employmentId,key+':'+c.employmentId+(key==='promotion'?':'+c.level:''));
}
export function storyRows(root,id){
 if(!owners(root).includes(id))return [];
 return (current(root)?.completed||[]).filter(s=>s.to.owners.includes(id)).map(s=>({key:'story-'+s.to.story,owner:id,title:defs[s.to.story][2],date:s.to.date,at:s.to.at,fromDate:s.from.date,peer:s.to.owners.find(x=>x!==id)||null})).sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key));
}
export function storyArchiveFull(root){return (current(root)?.completed.length||0)>=STORY_LIMIT;}
