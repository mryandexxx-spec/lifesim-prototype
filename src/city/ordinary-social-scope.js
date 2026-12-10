/** Pure unchanged ordinary-social cohort predicate shared by strict transport
 * and the detached native phase. No root, geometry or writer authority. */
const own=(x,k)=>Object.hasOwn(x||{},k);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(value,keys)=>record(value)&&Object.keys(value).length===keys.length&&keys.every(k=>own(value,k));
function compactOrdinarySocialCommand(command,parked=false){
 return record(command)&&exact(command,['seq','type','targetId','actionId',...(parked?['blockedReason','blockedAt']:[])])&&
  command.type==='social'&&['talk','argue'].includes(command.actionId);
}
export function compactOrdinarySocialScope(layout){
 const ids=Object.keys(layout.people),s=layout.shared,q=s.actionQueues;
 if(ids.length!==2||layout.autonomyEnabled||!ids.every(id=>{
  const row=layout.people[id],a=row.actor;
  return row.visual.kind==='cas'&&row.identity.lifeStage==='adult'&&layout.linksByResident[id].dwellingId===layout.activeDwellingId&&
   a.action===null&&!a.activitySession&&a.autonomy?.enabled===false&&s.careerSystem?.byResident?.[id]===null&&!s.recruitmentSystem?.byResident?.[id];
 })||s.socialAction||s.phoneCalls?.active||s.sportsSharedWatch?.active||s.familyPlans?.plans?.length||s.familyPlans?.mealTracks?.length||
  s.homeMarket?.orders?.length!==0||s.kitchen?.deliveries?.length!==0||s.kitchen?.pantryDeliveries?.length!==0||
  !record(q?.byResident)||!record(q?.blockedByResident)||!exact(q.byResident,ids)||!exact(q.blockedByResident,ids))return false;
 let queued=0;
 for(const [lane,parked] of [[q.byResident,false],[q.blockedByResident,true]])for(const [id,rows] of Object.entries(lane)){
  if(!Array.isArray(rows)||!rows.every(c=>compactOrdinarySocialCommand(c,parked)&&ids.includes(c.targetId)&&c.targetId!==id))return false;
  queued+=rows.length;
 }
 if(queued>1)return false;
 const session=s.additionalSocial;
 return session===null||queued===0&&record(session)&&
  exact(session,['schema','seq','initiator','partner','actionId','phase','elapsed','createdAt'])&&
  ids.includes(session.initiator)&&ids.includes(session.partner)&&session.initiator!==session.partner&&
  ['talk','argue'].includes(session.actionId);
}
