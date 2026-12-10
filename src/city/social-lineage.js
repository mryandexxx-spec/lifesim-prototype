/** Social sequence namespace policy over an already strictly restored native
 * layout. No parser, simulation, renumbering, provenance or write capability.
 * Local queue/session token numbers deliberately do not participate. */
import {parseReputationAct} from '../reputation.js';
const need=v=>{if(!v)throw Error('city3-social-origin-floor');};
export function assertNativeSocialOriginFloor(layout,floor){
 const sequence=n=>need(Number.isSafeInteger(n)&&n>=floor);
 const cursor=n=>{if(n!==undefined&&n!==0)sequence(n);};
 const proof=s=>{if(typeof s==='string'&&/^social:[1-9][0-9]*$/.test(s))sequence(Number(s.slice(7)));};
 const shared=layout.shared,graph=shared.socialGraph;
 // Native graph inventory: events/cause, communication/dialogue/episodes/
 // knowledge use seq; directional social cues use lastSeq. Reputation has
 // tuple origin[0] and, for reports only, delivery[5]. No token is scanned.
 for(const pair of Object.values(graph.pairs)){
  for(const event of pair.events){
   sequence(event.seq);if(event.causeSeq!==undefined)sequence(event.causeSeq);
   for(const annotation of event.reputationProof??[]){const report=parseReputationAct(annotation);if(report)sequence(report.origin);}
  }
  for(const rows of [pair.episodes,pair.knowledge])for(const entries of Object.values(rows??{}))for(const e of entries)sequence(e.seq);
  for(const entries of Object.values(pair.cues??{}))for(const e of entries)sequence(e.lastSeq);
  for(const e of Object.values(pair.dialogueRecent??{}))sequence(e.seq);
  const c=pair.communication;
  for(const rows of [c?.space,c?.refusals])for(const e of Object.values(rows??{}))sequence(e.seq);
  if(c?.agreement)sequence(c.agreement.seq);
 }
 for(const rows of Object.values(graph.reputation?.byPair??{}))for(const row of rows){sequence(row[0]);if(row.length===7)sequence(row[5]);}
 const stories=shared.lifeStories,chains=shared.lifeChains,plans=shared.familyPlans;
 cursor(stories?.socialThrough);cursor(chains?.socialThrough);cursor(plans?.lastSocialSeq);
 for(const e of stories?.pending??[])proof(e.proof);
 for(const e of stories?.completed??[]){proof(e.from.proof);proof(e.to.proof);}
 for(const chain of [...(chains?.active??[]),...(chains?.completed??[])])for(const e of chain.steps)proof(e.proof);
 for(const e of plans?.history??[])proof(e.proof);
 for(const e of plans?.traditions??[])if(e.source!=='meal')sequence(e.lastSeq);
 for(const e of shared.lifeOpportunities?.decisions??[])proof(e.proof);
 // Notice keys encode the same [kind,actor,target,proof] identity as decisions.
 for(const e of shared.lifeOpportunities?.notices??[]){
  let key;try{key=JSON.parse(e.key);}catch{continue;}
  if(Array.isArray(key)&&key.length===4)proof(key[3]);
 }
 const biography=row=>{for(const fact of Object.values(row??{}))proof(fact?.proof);};
 const recurring=row=>{for(const slot of Object.values(row??{}))if(slot?.kind==='social')for(const p of slot.proofs??[])proof(p.id);};
 for(const row of Object.values(shared.lifeBiography?.byResident??{}))biography(row);
 for(const row of Object.values(shared.recurringTasks?.byResident??{}))recurring(row);
 for(const profile of Object.values(shared.characterLibrary?.profilesById??{})){
  const rows=profile.lifeArchive?.rows;biography(rows?.biography);recurring(rows?.recurringTasks);
 }
}
