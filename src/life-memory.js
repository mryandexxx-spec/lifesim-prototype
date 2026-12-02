import {isIndependentSoloHousehold,activeResidentActor} from './resident-registry.js';
/** LS04: bounded personal evidence, read-only context over native sources.
 * No global history, new rewards, needs, traits, social modifiers or planner. */
import {preferenceAffinity} from './trait-catalog.js';
import {getPair} from './social-graph.js';
import {latestEpisodes} from './social-episodes.js';
import {biographyRows} from './life-biography.js';
export const MEMORY_HALF_LIFE=14*1440;
const time=(t,now)=>Number.isFinite(t)&&t>=0&&t<=now;
function actor(root,id){
 if(isIndependentSoloHousehold(root))return activeResidentActor(root,id);
 if(id==='alex')return root;
 if(id==='mira')return root?.otherSim;
 return /^resident_[1-9][0-9]{0,8}$/.test(id)&&root?.population?.linksByResident?.alex?.dwellingId&&
 root.population.linksByResident[id]?.dwellingId===root.population.linksByResident.alex.dwellingId?
 root.population.residentsById?.[id]?.actor:null;
}
export function poolRecallAt(a,now){
 const t=a?.mind?.poolRecallAt;
 return time(t,now)&&time(a?.poolFirstSwimAt,now)&&t>=a.poolFirstSwimAt?t:null;
}
export function restorePoolRecall(a,raw,now){
 if(!a?.mind)return;
 delete a.mind.poolRecallAt;
 const t=raw?.mind?.poolRecallAt;
 if(time(t,now)&&time(a.poolFirstSwimAt,now)&&t>=a.poolFirstSwimAt)a.mind.poolRecallAt=t;
}
/** Only call from canonical successful dry exit, with original manual flag. */
export function recordManualPoolRecall(a,now,manual){
 if(manual!==true||!a?.mind||!time(a.poolFirstSwimAt,now)||a.minutes!==now)return false;
 const old=poolRecallAt(a,now);
 if(old!==null&&Math.floor(old/1440)>=Math.floor(now/1440))return false;
 a.mind.poolRecallAt=now;return true;
}
export function poolRecallStrength(a,now){
 const t=poolRecallAt(a,now);
 return t===null?0:Math.pow(.5,(now-t)/MEMORY_HALF_LIFE);
}
/** Only reorder tied neutral leisure domains; all native gates still run. */
export function memoryOptionalOrder(a,now,order){
 if(order[0]!=='garden'||order[1]!=='pool'||poolRecallStrength(a,now)<.5||
 preferenceAffinity(a.personality,'games')!==0||preferenceAffinity(a.personality,'gardening')!==0)return order;
 return ['pool','garden',...order.slice(2)];
}
/** Exact owner and context, no secondary persistence or replay of effects. */
export function recallContext(root,id,domain,context){
 const a=actor(root,id);if(!a||!Number.isFinite(root.minutes))return [];
 if(domain==='social'){
  if(id===context||!root.socialGraph?.persons?.includes(context))return [];
  return latestEpisodes(getPair(root.socialGraph,id,context),id,root.minutes,3);
 }
 if(domain==='biography')return biographyRows(root,id).filter(r=>r.owner===id&&r.context===context);
 if(domain==='leisure'&&context==='pool'&&time(a.poolFirstSwimAt,root.minutes))
  return [{kind:'first-swim',at:a.poolFirstSwimAt}];
 return [];
}
/** Profile projection. Garden flags lack individual timestamps: do not invent dates.
 * Career/creative facts and relationship episodes remain in existing UI sections. */
export function memoryProfile(root,id){
 const a=actor(root,id);if(!a)return null;
 const first=time(a.poolFirstSwimAt,root.minutes)?a.poolFirstSwimAt:null;
 const last=poolRecallAt(a,root.minutes);
 const plots=root.gardenMilestones?.byResident?.[id]?.plots||[];
 return {first,last,active:last!==null&&poolRecallStrength(a,root.minutes)>=.5,
  cared:plots.filter(p=>p.firstCare===true).length,bloom:plots.filter(p=>p.firstBloomSeen===true).length};
}
