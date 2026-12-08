// Addressed diagnosis of one synthetic native career/save inverse failure.
// No production mutation, no new city, no complete WORLD reference replay.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {newHousehold,loadHousehold,setHouseholdAutonomy,advanceHouseholdRuntime} from '../src/household.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes,upgradeIndependentCheckpointForTravel} from '../src/independent-migration-stage.js';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {bindIndependentCareerScope} from '../src/career-state.js';
import {nextCareerShift} from '../src/career-scheduler.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {captureNativeEffectOwner} from '../src/city/native-effect-owner.js';
import {captureEconomyIntent,projectEconomyIntent,adoptEconomyIntent} from '../src/city/economy-owner.js';
const BASE='632e5c43c427fc9900bdeed7dd7529be947093cd',DT=.30;
assert.equal(process.versions.node,'22.23.5');
assert.equal(execFileSync('git',['rev-parse','HEAD^'],{encoding:'utf8'}).trim(),BASE);
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
function differences(a,b,path=[],out=[]){
 if(a===b||out.length>=16)return out;
 if(a===null||b===null||typeof a!==typeof b||typeof a!=='object'||Array.isArray(a)!==Array.isArray(b)){
  out.push({path,kind:'value',live:a,restored:b});return out;
 }
 if(Array.isArray(a)){
  if(a.length!==b.length){out.push({path,kind:'array-length',live:a.length,restored:b.length});return out;}
  for(let i=0;i<a.length;i++)differences(a[i],b[i],[...path,i],out);
 }else for(const k of [...new Set([...Object.keys(a),...Object.keys(b)])].sort()){
  if(out.length>=16)break;
  if(!Object.hasOwn(a,k))out.push({path:[...path,k],kind:'extra-on-restore',restored:b[k]});
  else if(!Object.hasOwn(b,k))out.push({path:[...path,k],kind:'missing-on-restore',live:a[k]});
  else differences(a[k],b[k],[...path,k],out);
 }
 return out;
}
let state=(101^0xa51ce101)>>>0,draws=0;
const originalRandom=Math.random;
Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;draws++;return state/4294967296;};
try{
 // Exact setup of previously rejected synthetic work-valid / seed101 / A.
 const date='2026-11-23',top=ok(createNeighborhoodTopology());
 let r=loadHousehold(copy(newHousehold(date)),date);
 setHouseholdAutonomy(r,false);r.shop.credits=5000;r.kitchen.pantry.grains=3;
 r.minutes=900;r.otherSim.minutes=900;r=loadHousehold(copy(r),date);
 const source=JSON.stringify(r),map=new Map([['source',source]]);
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>{assert.equal(k,'candidate');map.set(k,v);}};
 const session=openIndependentStorageSession(storage,'source','candidate');
 assert.equal(session.status,'ready',session.reason);ok(session.write());
 r=ok(upgradeIndependentCheckpointForTravel(session.root,top.spatial)).root;
 assert.equal(map.get('source'),source);
 r.careerSystem.nextEmploymentId=1;
 r.careerSystem=ok(acceptCareerOffer(r,'alex','editorial')).careerSystem;
 const shift=nextCareerShift(r.calendar,r.careerSystem.byResident.alex,r.minutes);
 assert.equal(shift.id,'e1@0@960');assert.equal(shift.end,1500);
 const tick=()=>advanceHouseholdRuntime(r,DT,null,captureNativeEffectOwner(r,top));
 let prep=0;
 while(Math.floor(r.minutes)<shift.end-18&&prep<4000){const t=r.minutes;tick();assert.equal(r.minutes,t+DT);prep++;}
 assert.equal(Math.floor(r.minutes),shift.end-18);
 assert.equal(r.careerSystem.byResident.alex.currentShift?.phase,'working');
 for(const [type,itemId] of [['home','legacy.plant'],['pantry','grains']]){
  const owner=captureNativeEffectOwner(r,top),token=captureEconomyIntent(r,'alex',top.mapping,{type,itemId},owner);
  assert.ok(token);const proposal=ok(projectEconomyIntent(token,r,top.mapping));
  assert.ok(adoptEconomyIntent(token,r,top.mapping,proposal));assert.equal(proposal.tx.order.dueAt,shift.end);
 }
 const initial=ok(prepareIndependentCheckpointWrite(r));
 const restored=ok(restoreIndependentCheckpointBytes(initial.bytes,{spatial:top.spatial})).root;
 assert.deepEqual(snapshotIndependentHousehold(restored),snapshotIndependentHousehold(r));
 assert.deepEqual(bindIndependentCareerScope(r),r.careerSystem);
 const beforeCredits=r.shop.credits;
 let first=null;
 for(let step=0;step<80;step++){
  const before=r.minutes,phaseBefore=r.careerSystem.byResident.alex.currentShift?.phase,events=tick();
  assert.equal(r.minutes,before+DT);
  const bytes=JSON.stringify(snapshotIndependentHousehold(r)),careerBefore=JSON.stringify(r.careerSystem);
  const rebound=bindIndependentCareerScope(r);
  assert.equal(JSON.stringify(snapshotIndependentHousehold(r)),bytes,'read-only inverse changed live state');
  assert.equal(JSON.stringify(r.careerSystem),careerBefore);
  assert.equal(map.get('source'),source);
  const diff=differences(r.careerSystem,rebound);
  if(diff.length){
   const checkpoint=prepareIndependentCheckpointWrite(r);
   first={kind:'CAREER_INVERSE_DIVERGENCE',base:BASE,seed:101,step,before,after:r.minutes,phaseBefore,
    phaseAfter:r.careerSystem.byResident.alex.currentShift?.phase??null,shiftId:shift.id,events,
    checkpoint:{ok:checkpoint.ok,reason:checkpoint.reason},differences:diff,
    salary:r.financialHistory.entries.filter(x=>x.kind==='salary'&&x.actorId==='alex'),
    lastShift:r.careerSystem.byResident.alex.lastShift??null,incidentHistory:r.careerSystem.incidentHistory.alex,
    creditsBefore:beforeCredits,creditsAfter:r.shop.credits,draws};
   console.log(JSON.stringify(first));assert.equal(checkpoint.ok,false);assert.equal(checkpoint.reason,'checkpoint-invalid-career');break;
  }
 }
 assert.ok(first,'expected exact native career inverse rejection was not reproduced');
 console.log(JSON.stringify({diagnosis:'REPRODUCED',step:first.step,paths:first.differences.map(x=>x.path.join('.')),sourceUnchanged:true}));
}finally{Math.random=originalRandom;}
