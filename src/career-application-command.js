/** RC01 only: prepare native application + canonical notice effects on a detached
 * candidate. Persistence is owned by the existing game/session writer.
 * No general mutation API, storage key, clock or gameplay policy here. */
import {submitCareerApplication} from './career-recruitment.js';
import {careerDefinition} from './career-catalog.js';
import {residentDisplayName} from './resident-hud.js';
import {activeResidentActor,activeResidenceIds} from './resident-registry.js';
import {biographyFactKeys,BIOGRAPHY_DEFINITIONS} from './life-biography.js';
import {appendNotification} from './notification-history.js';
const reject=reason=>({ok:false,reason});
const own=(o,k)=>Object.hasOwn(o,k);
const plain=o=>o&&typeof o==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const equal=(a,b)=>a===b||(Array.isArray(a)||Array.isArray(b)
 ?Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]))
 :plain(a)&&plain(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k])));
function capture(root){
 const counts=new Map(),stack=new Set();let nodes=0;
 function visit(v,depth){
  if(++nodes>500000||depth>40)throw Error('state-bounds');
  if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return;
  if((!plain(v)&&!Array.isArray(v))||stack.has(v))throw Error('non-json-state');
  if(Array.isArray(v)&&(Object.getPrototypeOf(v)!==Array.prototype||Object.keys(v).length!==v.length||Object.keys(v).some((k,i)=>k!==String(i))))throw Error('non-json-array');
  if('toJSON' in v)throw Error('custom-json');
  counts.set(v,(counts.get(v)||0)+1);stack.add(v);
  for(const k of Object.keys(v)){
   const d=Object.getOwnPropertyDescriptor(v,k);
   if(!d||!own(d,'value')||['__proto__','constructor','prototype'].includes(k))throw Error('non-json-property');
   visit(d.value,depth+1);
  }
  stack.delete(v);
 }
 visit(root,0);
 const bytes=JSON.stringify(root);
 return {bytes,data:JSON.parse(bytes),counts};
}
export function cloneCareerApplicationState(root){
 try{return {ok:true,candidate:capture(root).data};}catch{return reject('application-state-unqualified');}
}
export function prepareCareerApplication(live,candidate,id,careerId,knownBiographyKeys){
 try{
  if(live===candidate||!activeResidentActor(live,id)||!activeResidentActor(candidate,id)||
    !Array.isArray(knownBiographyKeys)||knownBiographyKeys.some(k=>typeof k!=='string')||
    !equal(activeResidenceIds(live),activeResidenceIds(candidate)))return reject('application-state-unqualified');
  const before=capture(live),detached=capture(candidate);
  if(!equal(before.data,detached.data)||[...detached.counts.keys()].some(o=>before.counts.has(o)))return reject('application-state-unqualified');
  const next=live.recruitmentSystem?.nextApplicationId;
  const oldHistory=live.notificationHistory,oldRows=oldHistory?.entries;
  const originalCandidateRows=candidate.notificationHistory?.entries?.slice()??[];
  const result=submitCareerApplication(candidate,id,careerId);
  if(!result.ok)return result;
  const name=residentDisplayName(candidate,id),title=careerDefinition(careerId)?.title;
  if(!name||!title||live.recruitmentSystem.byResident[id]!==null||result.app!==candidate.recruitmentSystem.byResident[id])return reject('application-state-unqualified');
  const nextBiographyKeys=biographyFactKeys(candidate),known=new Set(knownBiographyKeys);
  const added=nextBiographyKeys.filter(k=>!known.has(k)),messages=[];
  if(added.length)messages.push('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)]+(added.length>1?' и ещё '+(added.length-1):''));
  messages.push(name+': отклик отправлен · '+title);
  for(const message of messages)if(!appendNotification(candidate,message))return reject('application-state-unqualified');
  const final=capture(candidate),shadow=before.data;
  shadow.recruitmentSystem.nextApplicationId=next+1;
  shadow.recruitmentSystem.byResident[id]=final.data.recruitmentSystem.byResident[id];
  shadow.notificationHistory=final.data.notificationHistory;
  if(!equal(shadow,final.data))return reject('application-state-unqualified');
  const ops=[],checks=[];
  const unique=obj=>{if(before.counts.get(obj)!==1)throw Error('aliased-target');};
  function field(obj,key,value,allowMissing=false){
   unique(obj);const d=Object.getOwnPropertyDescriptor(obj,key);
   if(!d){if(!allowMissing||!Object.isExtensible(obj))throw Error('missing-target');}
   else if(!own(d,'value')||!d.writable)throw Error('nonwritable-target');
   checks.push(()=>{
    const now=Object.getOwnPropertyDescriptor(obj,key);
    if(!d){if(now||!Object.isExtensible(obj))throw Error('changed-target');}
    else if(!now||!own(now,'value')||now.value!==d.value||now.writable!==d.writable||now.enumerable!==d.enumerable||now.configurable!==d.configurable)throw Error('changed-target');
   });
   ops.push(()=>Object.defineProperty(obj,key,d?{...d,value}:{value,writable:true,enumerable:true,configurable:true}));
  }
  const rs=live.recruitmentSystem,slotsRoot=rs.byResident,priorRows=oldRows?.slice();
  field(rs,'nextApplicationId',next+1);
  field(rs.byResident,id,result.app);
  const history=candidate.notificationHistory;
  if(oldHistory==null){
   field(live,'notificationHistory',history,true);
  }else{
   if(!plain(oldHistory)||!Array.isArray(oldRows)||oldRows.length!==originalCandidateRows.length)throw Error('invalid-history');
   const retained=history.entries.map(row=>{
    const i=originalCandidateRows.indexOf(row);
    if(i<0)return row;
    const original=oldRows[i];
    if(!plain(original)||!equal(Object.keys(original).sort(),Object.keys(row).sort()))throw Error('invalid-notice-row');
    for(const k of Object.keys(row))if(!equal(original[k],row[k])){
     if(!['id','at','repeat','read'].includes(k))throw Error('unexpected-notice-diff');
     field(original,k,row[k]);
    }
    return original;
   });
   if(oldHistory.nextId!==history.nextId)field(oldHistory,'nextId',history.nextId);
   if(retained.length!==oldRows.length||retained.some((row,i)=>row!==oldRows[i])){
    unique(oldRows);
    if(!Object.isExtensible(oldRows)||!Object.getOwnPropertyDescriptor(oldRows,'length').writable)throw Error('nonwritable-notices');
    const slots=oldRows.map((_,i)=>Object.getOwnPropertyDescriptor(oldRows,String(i)));
    if(slots.some(d=>!d||!own(d,'value')||!d.writable||!d.configurable))throw Error('nonwritable-notice-row');
    checks.push(()=>{
     if(live.notificationHistory!==oldHistory||oldHistory.entries!==oldRows||!Object.isExtensible(oldRows)||!Object.getOwnPropertyDescriptor(oldRows,'length').writable||oldRows.length!==slots.length||
      slots.some((d,i)=>{const n=Object.getOwnPropertyDescriptor(oldRows,String(i));return !n||n.value!==d.value||!n.writable||!n.configurable;}))throw Error('changed-notices');
    });
    ops.push(()=>{for(let i=0;i<retained.length;i++)Object.defineProperty(oldRows,String(i),{value:retained[i],writable:true,enumerable:true,configurable:true});oldRows.length=retained.length;});
   }
  }
  let used=false;
  return {ok:true,messages,nextBiographyKeys,adopt(){
   if(used||capture(live).bytes!==before.bytes||live.recruitmentSystem!==rs||live.notificationHistory!==oldHistory||rs.byResident!==slotsRoot||
    (oldHistory&&(oldHistory.entries!==oldRows||oldRows.some((row,i)=>row!==priorRows[i]))))throw Error('application-adoption-stale');
   used=true;
   for(const check of checks)check();
   for(const op of ops)op();
   if(!equal(capture(live).data,final.data))throw Error('application-adoption-mismatch');
  }};
 }catch{return reject('application-state-unqualified');}
}
