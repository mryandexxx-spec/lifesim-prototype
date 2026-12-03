// Diagnostic only. Cooperative documents, native writers, no new persisted keys.
import '../../src/household.js';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../../src/household.js';
import {SAVE_KEY} from '../../src/simulation.js';
import {createProfile} from '../../src/trait-catalog.js';
import {proposeCharacterCreation} from '../../src/character-library.js';
import {proposeResidentAdmission} from '../../src/a5-admission.mjs';
import {readV1Save,writeV1Save} from '../../src/qsk-09-save-safety.js';
import {validateV1BackupText,commitV1Backup} from '../../src/qsk-09-backup.js';
import {openIndependentStorageSession} from '../../src/independent-migration-stage.js';
import {findMarketPlacement,buyMarketItem} from '../../src/furniture-shop.js';
import {recordFinanceChange} from '../../src/finance-ledger.js';
import {activeResidentActor,snapshotIndependentHousehold} from '../../src/resident-registry.js';
import {residentIdsForSimulation} from '../../src/resident-activity-runtime.js';
import {enqueueAction,pendingActions,parkQueuedHead,retryBlockedAction,removeQueuedAction} from '../../src/action-queue.js';
import {previewOutdoorPaint,commitOutdoorPreview} from '../../src/outdoor-proposals.js';
export const SOURCE=SAVE_KEY,BOUND=SOURCE+'.population-v1',LEASE='lifesim:'+SOURCE;
const json=JSON.stringify,copy=x=>JSON.parse(json(x)),good=x=>({ok:true,...x}),bad=reason=>({ok:false,reason});
const profile=(name='Вера',sex='female',outfitId='female_casualsuit02')=>({identity:{firstName:name,lastName:'Тест',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex,axes:[0,0,0],outfitId}});
function ok(r){if(!r?.ok)throw Error(r?.reason??'expected ok');return r;}
export function fixture(){
 let state=loadHousehold(copy(newHousehold('2026-11-21'))),ids=[];
 for(const p of [profile(),profile('Леон','male','male_worksuit01')]){
  const made=ok(proposeCharacterCreation(state,p,loadHousehold));state=ok(proposeResidentAdmission(made.root,made.id)).root;ids.push(made.id);
 }
 setHouseholdAutonomy(state,false);state=loadHousehold(copy(state));
 return {raw:json(state),ids};
}
export function legacyWrite(credits){
 const r=readV1Save(localStorage,SOURCE);if(r.status!=='valid')return bad(r.status);
 const root=loadHousehold(r.value);root.shop.credits=credits;return writeV1Save(localStorage,SOURCE,root);
}
let owned=false;
export async function openHost({noLock=false}={}){
 if(owned)return bad('already-owned-document');
 if(noLock||!navigator.locks?.request)return bad('lock-unavailable');
 owned=true;
 let release,done,alive=false;
 const acquired=await new Promise(resolve=>{
  done=navigator.locks.request(LEASE,{mode:'exclusive',ifAvailable:true},lock=>{
   if(!lock){resolve(false);return;}
   alive=true;resolve(true);
   return new Promise(r=>{release=r;});
  }).catch(()=>resolve(false));
 });
 if(!acquired){owned=false;return bad('lease-denied');}
 const close=async()=>{alive=false;release?.();await done;owned=false;};
 let root,session=null,mode,ready=false,locked=false,reload=false,busy=false,generation=1,fault=null,attempts=0,writes=0,after=false;
 let expectedSource,expectedBound;
 const raw=()=>[localStorage.getItem(SOURCE),localStorage.getItem(BOUND)];
 const adapter={
  getItem(key){
   const value=localStorage.getItem(key);
   if(after&&(fault==='read-error'||fault==='readback-mismatch')&&key===(mode==='bound'||mode==='activating'?BOUND:SOURCE)){
    if(fault==='read-error')throw Error('injected read error');
    return value===null?'unexpected':value+'!';
   }
   return value;
  },
  setItem(key,value){
   if(!alive||locked||![SOURCE,BOUND].includes(key))throw Error('writer gate');
   attempts++;
   if(fault==='quota')throw new DOMException('injected quota','QuotaExceededError');
   localStorage.setItem(key,value);writes++;after=true;
   if(fault==='after-write')throw Error('injected wrapper failure after native setItem');
  }
 };
 const snap=()=>session?json(snapshotIndependentHousehold(session.root)):json(root);
 const state=()=>({mode,ready,locked,reload,alive,generation,attempts,writes,snapshot:snap(),source:raw()[0],bound:raw()[1],
  credits:root.shop.credits,minutes:root.minutes,items:root.world.furniture.instances.length,receipts:root.financialHistory.nextId,ids:residentIdsForSimulation(root)});
 function fence(reason='unknown-outcome'){locked=true;generation++;session?.lock();return bad(reason);}
 function verify(){
  if(locked||reload||!alive)return false;
  try{const [s,b]=raw();if(s!==expectedSource||b!==expectedBound||session&&!session.verify()){fence('stale-durable');return false;}return true;}
  catch{fence('stale-durable');return false;}
 }
 try{
  [expectedSource,expectedBound]=raw();
  if(expectedBound!==null){
   mode='bound';session=openIndependentStorageSession(adapter,SOURCE,BOUND,{allowPortableBackup:true});
   if(session.status!=='ready'||session.initial){await close();return bad('invalid-bound');}root=session.root;
  }else{
   mode='v1';const r=readV1Save(adapter,SOURCE);
   if(r.status==='locked'){await close();return bad('invalid-source');}
   root=r.status==='valid'?loadHousehold(r.value):newHousehold('2026-11-21');
  }
 }catch{await close();return bad('invalid-source');}
 const storageEvent=e=>{if(e.key===null||e.key===SOURCE||e.key===BOUND)verify();};
 const pageShow=()=>verify();
 window.addEventListener('storage',storageEvent);window.addEventListener('pageshow',pageShow);
 function finish(result,beforeMemory,beforeAttempts,{v1Expected=null,replace=false,requiresReload=false,wasActivation=false}={}){
  // Readback after the native operation, not a second serializer.
  if(!result?.ok){
   if(attempts!==beforeAttempts||snap()!==beforeMemory||!verify())return fence();
   return bad('rejected-before-effects');
  }
  try{
   if(mode==='v1'){
    if(v1Expected===null||adapter.getItem(SOURCE)!==v1Expected||adapter.getItem(BOUND)!==expectedBound)return fence();
    expectedSource=v1Expected;
   }else{
    const exported=session.exportBound();
    if(!exported.ok||adapter.getItem(BOUND)!==exported.text||adapter.getItem(SOURCE)!==expectedSource)return fence();
    expectedBound=exported.text;root=session.root;
   }
   if(replace||wasActivation)generation++;
   if(requiresReload){reload=true;generation++;}
   return good({outcome:'confirmed',generation,reload});
  }catch{return fence();}
 }
 function call(kind,args={},captured=generation){
  if(locked||reload||!alive||!ready||busy||captured!==generation)return bad('blocked');
  if(!verify())return bad('stale-durable');
  busy=true;after=false;
  try{
   const before=snap(),a=attempts;
   const persist=()=>{
    if(mode==='bound')return finish(session.write(root),before,a);
    const expected=json(root);return finish(writeV1Save(adapter,SOURCE,root),before,a,{v1Expected:expected});
   };
   if(kind==='autosave')return persist();
   if(kind==='enqueue'){
    const task=enqueueAction(root.actionQueues,args.actor,{type:'object',actionId:'bed'});
    if(!task)return bad('rejected-before-effects');
    if(args.park&&!parkQueuedHead(root.actionQueues,args.actor,task.seq,'unreachable-route',root.minutes))return fence();
    return {...persist(),seq:task.seq};
   }
   if(kind==='remove'||kind==='retry'){
    const r=kind==='remove'?removeQueuedAction(root.actionQueues,args.actor,args.seq):retryBlockedAction(root.actionQueues,args.actor,args.seq,root.minutes);
    return r?persist():bad('rejected-before-effects');
   }
   if(kind==='tick'){advanceHouseholdRuntime(root,.30);return persist();}
   if(kind==='activate'&&mode==='v1'){
    // Existing source must be persisted first; no additional storage key.
    if(expectedSource===null||json(root)!==expectedSource)return bad('rejected-before-effects');
    mode='activating';const opened=openIndependentStorageSession(adapter,SOURCE,BOUND,{allowPortableBackup:true});
    if(opened.status!=='ready'){mode='v1';return bad('rejected-before-effects');}
    session=opened;root=session.root;
    const r=session.write(root);mode='bound';
    if(!r.ok)return fence();
    return finish(r,before,a,{wasActivation:true,requiresReload:true});
   }
   if(kind==='paint'){
    const p=previewOutdoorPaint(root,{from:{x:21,z:5},to:{x:21,z:5},kind:args.kind??'stone'});
    const r=p.ok?commitOutdoorPreview(root,p):p;
    if(!r.ok)return {...bad('rejected-before-effects'),nativeReason:r.reason};
    if(mode==='bound')return finish(session.writeSharedEdit(root,r.root),before,a);
    const expected=json(r.root),saved=writeV1Save(adapter,SOURCE,r.root);
    const result=finish(saved,before,a,{v1Expected:expected});if(result.ok)root=r.root;return result;
   }
   if(kind==='shared-edit'&&mode==='bound'){
    // Native furniture proposal and ledger, not the legacy-only outdoor editor.
    // Qualifies the existing shared writer; not production editor/biography parity.
    const options={construction:root.world.construction,outdoors:root.world.outdoors,
      residents:residentIdsForSimulation(root).map(id=>activeResidentActor(root,id).position)};
    const pose=findMarketPlacement(root.world.furniture,root.shop,'plant',options);
    if(!pose)return {...bad('rejected-before-effects'),nativeReason:'no-plant-placement'};
    const purchase=buyMarketItem(root.world.furniture,root.shop,'plant',pose,options);
    if(!purchase.ok)return {...bad('rejected-before-effects'),nativeReason:purchase.reason};
    const finance=recordFinanceChange(root,purchase.shop,{kind:'purchase',sourceId:purchase.instanceId,atGameMinute:Math.floor(root.minutes)});
    if(!finance.ok)return {...bad('rejected-before-effects'),nativeReason:finance.reason};
    const next={...root,world:{...root.world,furniture:purchase.world},shop:finance.shop,financialHistory:finance.financialHistory};
    return {...finish(session.writeSharedEdit(root,next),before,a),amount:purchase.amount};
   }
   if(kind==='residence'&&mode==='bound')return finish(session.residence(args),before,a,{replace:true});
   if(kind==='profile'&&mode==='bound')return finish(session.profile(args),before,a,{replace:true});
   if(kind==='backup'){
    if(mode==='bound'){
     const p=session.previewBound(args.text);if(!p.ok)return bad('rejected-before-effects');
     return finish(session.restoreBound(p),before,a,{replace:true,requiresReload:true});
    }
    const p=validateV1BackupText(args.text);if(!p.ok)return bad('rejected-before-effects');
    return finish(commitV1Backup(adapter,SOURCE,p,{blockedByKey:BOUND}),before,a,{v1Expected:json(p.value),requiresReload:true});
   }
   if(kind==='reset'){
    if(mode==='bound')return finish(session.reset({confirmed:args.confirmed}),before,a,{replace:true,requiresReload:true});
    if(args.confirmed!==true)return bad('rejected-before-effects');
    const next=newHousehold('2026-11-21');setHouseholdAutonomy(next,root.autonomy.enabled);
    return finish(writeV1Save(adapter,SOURCE,next),before,a,{v1Expected:json(next),requiresReload:true});
   }
   return bad('rejected-before-effects');
  }catch{return fence();}finally{busy=false;after=false;}
 }
 const port=Object.freeze({
  state,verify,call,boot(){if(!alive||locked||reload||!verify())return bad('blocked');ready=true;return good({});},
  export(){return mode==='bound'?session.exportBound():good({text:expectedSource});},
  inject(value){fault=value;after=false;},
  queued(actor){return pendingActions(root.actionQueues,actor).map(x=>({...x}));},
  async close(){window.removeEventListener('storage',storageEvent);window.removeEventListener('pageshow',pageShow);generation++;locked=true;session?.lock();await close();},
 });
 return good({port});
}
