/** Standing-only visual selections; never change social actions or clocks. */
export const a5MixamoIdle=id=>[...String(id??'')].reduce((n,c)=>n+c.charCodeAt(0),0)%2?'Mixamo_Idle_2':'Mixamo_Idle';
export function a5MixamoVerbal(s,id,speaker){
 if(!s||s.phase!=='using'||![s.initiator,s.partner].includes(id)||s.shared||s.physicalPlan||s.pairPlan||!Number.isFinite(s.elapsed)||s.elapsed<0)return null;
 if(!['talk','acquaint.introduce','acquaint.chat','friend.tease','friend.confide'].includes(s.actionId))return null;
 if(s.conversation||id!==speaker)return a5MixamoIdle(id);
 if(s.actionId==='acquaint.introduce'&&id===s.initiator&&s.elapsed<1.8)return 'Mixamo_Waving';
 if(s.actionId==='friend.tease'&&id===s.initiator)return 'Mixamo_Laughing';
 return ((Number.isInteger(s.seq)?s.seq:0)+Math.floor(s.elapsed/3))%2?'Mixamo_Talking_2':'Mixamo_Talking';
}
