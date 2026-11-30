/** One native social session, projected into existing physical scene timelines. */
import {hugMotion,hugPairTarget} from './romantic-hug.js';
import {kissMotion,kissPairTarget} from './romantic-kiss.js';
export const PHYSICAL_BRANCHES=Object.freeze(['romance.hug','romance.kiss','romance.intimacy','romance.evening']);
export const physicalBranch=id=>PHYSICAL_BRANCHES.includes(id);
export const physicalDuration=s=>s.consent===false?3:s.actionId==='romance.kiss'?16:['romance.intimacy','romance.evening'].includes(s.actionId)?30:18;
export function physicalSocialView(root){
 if(root?.socialAction)return root.socialAction;
 const s=root?.additionalSocial;if(!s||!physicalBranch(s.actionId))return null;
 const key={'romance.hug':'hugConsent','romance.kiss':'kissConsent','romance.intimacy':'intimacyConsent','romance.evening':'eveningConsent'}[s.actionId];
 return {...s,branchAction:{id:s.actionId,[key]:s.consent===true}};
}
const actor=(r,id)=>id==='alex'?r:id==='mira'?r.otherSim:r.population?.residentsById?.[id]?.actor;
export function physicalPairFrame(root,id){
 const s=physicalSocialView(root);
 if(!s||!physicalBranch(s.branchAction?.id)||s.phase!=='using'||![s.initiator,s.partner].includes(id))return null;
 const mine=actor(root,id)?.position,peer=id===s.initiator?s.partner:s.initiator,theirs=actor(root,peer)?.position;
 if(!mine||!theirs)return null;
 const kiss=s.branchAction.id==='romance.kiss',hug=s.branchAction.id==='romance.hug';
 const frame=kiss?kissMotion(s):hug?hugMotion(s):null;
 if(!frame?.active)return null;
 const pair=(kiss?kissPairTarget:hugPairTarget)(mine,theirs,frame.weight);
 if(!pair)return null;
 const yaw=Math.atan2(theirs.x-mine.x,theirs.z-mine.z)*180/Math.PI;
 return {kind:kiss?'kiss':'hug',frame:{...frame,initiator:id===s.initiator,partnerId:peer,
  partnerPose:{...pair.b,y:0,yaw:yaw+180}},pose:{...pair.a,y:0,yaw}};
}
